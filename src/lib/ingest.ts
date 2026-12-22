import type { JobSource, Prisma } from '../generated/prisma/client';
import { matchVersion, scoreJob } from './matching';
import { prisma } from './prisma';
import { findPay } from './pay';
import type { NormalizedJob } from './types';
import { canonicalizeUrl } from './url';

const BATCH = 500;
const WRITE_CONCURRENCY = 10;
/** Only recently seen jobs can absorb a listing, so an old closed role is not mistaken for a new one. */
const MERGE_WINDOW_DAYS = 30;

const nameKey = (job: { title: string; company: string }) => `${job.company}|${job.title}`.toLowerCase().replace(/[^\p{L}\p{N}|]/gu, '');

export type Candidate = { id: string; title: string; company: string; source: string; firstSeenAt: Date; providers: string[] };

/**
 * Finds the same job already stored from a different site, by company and title.
 * Never matches within one site: identical titles there are usually different openings.
 * `than` limits the search to jobs stored earlier, so two duplicates agree on which one to keep.
 */
export function findDuplicate<T extends Candidate>(job: { title: string; company: string }, provider: string, candidates: T[], than?: Pick<Candidate, 'id' | 'firstSeenAt'>): T | undefined {
  const order = (c: Pick<Candidate, 'id' | 'firstSeenAt'>) => `${c.firstSeenAt.toISOString()}|${c.id}`;
  return candidates
    .filter(c => nameKey(c) === nameKey(job) && c.source !== provider && !c.providers.includes(provider) && (!than || order(c) < order(than)))
    .sort((a, b) => order(a).localeCompare(order(b)))[0];
}

async function loadCandidates(now: Date) {
  const rows = await prisma.job.findMany({
    where: { isActive: true, lastSeenAt: { gte: new Date(now.getTime() - MERGE_WINDOW_DAYS * 86_400_000) } },
    select: { id: true, title: true, company: true, source: true, firstSeenAt: true, matchScore: true, matchVersion: true, hasDetails: true, notifiedAt: true, expiresAt: true, applicationStatus: true, statusChangedAt: true, salaryCurrency: true, listings: { select: { source: { select: { provider: true } } } } }
  });
  return rows.map(({ listings, ...row }) => ({ ...row, providers: listings.map(l => l.source.provider) }));
}

/** A job expires only once every listing has. A listing without an expiry never does. */
const laterExpiry = (a: Date | null, b: Date | null) => (a && b ? (a > b ? a : b) : null);

/** Left out when not stated, so a site without pay never erases what another site gave. */
function payFields(job: NormalizedJob) {
  const pay = job.pay ?? findPay(job.description);
  return pay ? { salaryMin: pay.min, salaryMax: pay.max, salaryCurrency: pay.currency, salaryPeriod: pay.period } : {};
}

/** Fields that describe the job itself, taken from the listing that scored best. */
async function describe(job: NormalizedJob) {
  const match = await scoreJob(job);
  return {
    ...payFields(job),
    title: job.title, company: job.company, location: job.location ?? null, workplaceType: job.workplaceType ?? null, employmentType: job.employmentType ?? null,
    description: job.description, matchScore: match.score, matchSummary: match.summary, matchReasons: match, matchVersion: matchVersion(), hasDetails: !match.limited
  };
}
type Details = Awaited<ReturnType<typeof describe>>;
type Scored = { id: string; matchScore: number | null; matchVersion: string | null; hasDetails: boolean };

/** The first listing scored under new rules replaces the old result. After that, only a better one does. */
function replaces(details: Details, job: Omit<Scored, 'id'>): boolean {
  // A full listing always beats a bare title, whichever scores higher.
  if (details.hasDetails !== job.hasDetails) return details.hasDetails;
  return job.matchVersion !== details.matchVersion || (details.matchScore ?? 0) > (job.matchScore ?? 0);
}

/** Stores new jobs, links known ones to this source, and marks both as seen. Returns how many jobs were new. */
export async function ingest(source: JobSource, jobs: NormalizedJob[], now: Date): Promise<number> {
  const unique = [...new Map(jobs.map(job => [canonicalizeUrl(job.url), job]))].map(([canonicalUrl, job]) => ({ canonicalUrl, job, externalId: job.sourceJobId ?? canonicalUrl }));
  const version = matchVersion();
  let added = 0;
  let candidates: Awaited<ReturnType<typeof loadCandidates>> | undefined;

  for (let start = 0; start < unique.length; start += BATCH) {
    const items = unique.slice(start, start + BATCH);
    // Another search on the same site may already have found a listing.
    const listings = await prisma.sourceJob.findMany({
      where: { externalId: { in: items.map(i => i.externalId) }, source: { provider: source.provider } },
      select: { externalId: true, sourceId: true, expiresAt: true, matchVersion: true, job: { select: { id: true, expiresAt: true, matchScore: true, matchVersion: true, hasDetails: true } } }
    });
    const unlinked = items.filter(i => !listings.some(l => l.externalId === i.externalId));
    const stored = new Map((unlinked.length ? await prisma.job.findMany({ where: { canonicalUrl: { in: unlinked.map(i => i.canonicalUrl) } }, select: { id: true, canonicalUrl: true, firstSeenAt: true, notifiedAt: true, matchScore: true, matchVersion: true, hasDetails: true, applicationStatus: true, statusChangedAt: true } }) : []).map(j => [j.canonicalUrl, j]));

    const jobIds = new Map<string, string>();
    const create: Prisma.JobCreateManyInput[] = [];
    const rewrite = new Map<string, Details>();
    const rescored: string[] = [];
    const unchanged: string[] = [];
    const refresh = async (job: Scored, item: (typeof items)[number]) => {
      rescored.push(item.externalId);
      const details = await describe(item.job);
      const pending = rewrite.get(job.id);
      if (!replaces(details, pending ?? job)) {
        // A lower-scoring site can still be the only one that states pay.
        if (pending) rewrite.set(job.id, { ...payFields(item.job), ...pending });
        else if (details.salaryCurrency) await prisma.job.updateMany({ where: { id: job.id, salaryCurrency: null }, data: payFields(item.job) });
        return;
      }
      // Most stored jobs are not QA roles and score the same as before, so skip rewriting them.
      if (!pending && details.matchScore === job.matchScore && details.matchReasons.breakdown.title === 0 && !details.salaryCurrency) unchanged.push(job.id);
      else rewrite.set(job.id, details);
    };
    for (const item of items) {
      const listing = listings.find(l => l.externalId === item.externalId);
      if (listing) {
        jobIds.set(item.externalId, listing.job.id);
        if (listing.matchVersion !== version) await refresh(listing.job, item);
        const latest = item.job.expiresAt ?? null;
        if (latest && latest.getTime() !== listing.expiresAt?.getTime()) {
          await prisma.sourceJob.updateMany({ where: { externalId: item.externalId, source: { provider: source.provider } }, data: { expiresAt: latest } });
          if (listing.job.expiresAt) await prisma.job.update({ where: { id: listing.job.id }, data: { expiresAt: latest } });
        }
        continue;
      }
      const own = stored.get(item.canonicalUrl);
      candidates ??= await loadCandidates(now);
      const duplicate = findDuplicate(item.job, source.provider, candidates, own);
      if (duplicate) {
        const details = await describe(item.job);
        const better = replaces(details, duplicate);
        const notifiedAt = duplicate.notifiedAt ?? own?.notifiedAt ?? null;
        // Never lose what you decided about either copy.
        const { applicationStatus, statusChangedAt } = duplicate.applicationStatus || !own ? duplicate : own;
        await prisma.job.update({ where: { id: duplicate.id }, data: { ...(better ? details : duplicate.salaryCurrency ? {} : payFields(item.job)), notifiedAt, applicationStatus, statusChangedAt, expiresAt: laterExpiry(duplicate.expiresAt, item.job.expiresAt ?? null) } });
        // Stored separately before merging existed. Kept for history, hidden from the dashboard.
        if (own) await prisma.job.update({ where: { id: own.id }, data: { isActive: false } });
        if (better) Object.assign(duplicate, { matchScore: details.matchScore, matchVersion: details.matchVersion, hasDetails: details.hasDetails });
        duplicate.providers.push(source.provider);
        jobIds.set(item.externalId, duplicate.id);
      } else if (own) {
        jobIds.set(item.externalId, own.id);
        await refresh(own, item);
      } else {
        const { job, canonicalUrl } = item;
        create.push({ ...await describe(job), source: job.source, sourceJobId: job.sourceJobId, canonicalUrl, publishedAt: job.publishedAt, expiresAt: job.expiresAt, discoveredAt: now, firstSeenAt: now, lastSeenAt: now });
      }
    }

    const writes = [...rewrite];
    for (let i = 0; i < writes.length; i += WRITE_CONCURRENCY) {
      await Promise.all(writes.slice(i, i + WRITE_CONCURRENCY).map(([id, data]) => prisma.job.update({ where: { id }, data })));
    }

    if (create.length) {
      const created = await prisma.job.createManyAndReturn({ data: create, skipDuplicates: true, select: { id: true, canonicalUrl: true } });
      added += created.length;
      const ids = new Map(created.map(j => [j.canonicalUrl, j.id]));
      for (const { canonicalUrl, externalId } of items) if (ids.has(canonicalUrl)) jobIds.set(externalId, ids.get(canonicalUrl)!);
    }

    const linked = new Set(listings.filter(l => l.sourceId === source.id).map(l => l.externalId));
    await prisma.$transaction([
      prisma.job.updateMany({ where: { id: { in: unchanged } }, data: { matchVersion: version } }),
      prisma.sourceJob.updateMany({ where: { externalId: { in: rescored }, source: { provider: source.provider } }, data: { matchVersion: version } }),
      prisma.job.updateMany({ where: { id: { in: [...new Set(jobIds.values())] } }, data: { lastSeenAt: now, isActive: true, closedAt: null } }),
      prisma.sourceJob.updateMany({ where: { sourceId: source.id, externalId: { in: [...linked] } }, data: { lastSeenAt: now, closedAt: null } }),
      prisma.sourceJob.createMany({
        data: items.filter(i => !linked.has(i.externalId) && jobIds.has(i.externalId)).map(({ job, externalId }) => ({
          jobId: jobIds.get(externalId)!, sourceId: source.id, externalId, listingUrl: job.listingUrl ?? job.url, applyUrl: job.applyUrl, applyMethod: job.applyMethod, expiresAt: job.expiresAt, matchVersion: version, firstSeenAt: now, lastSeenAt: now
        })),
        skipDuplicates: true
      })
    ]);
  }
  return added;
}
