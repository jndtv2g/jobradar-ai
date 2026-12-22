import type { JobSource as SourceRow } from '@prisma/client';
import { z } from 'zod';
import { alreadySent, groupDuplicates } from './alerts';
import { emailConfigured, sendDigest } from './email';
import { scoreJob } from './matching';
import { prisma } from './prisma';
import { fetchBoard } from './providers';
import { isDue, SourceSchema, toRow } from './sources';
import type { JobSource, NormalizedJob } from './types';
import { canonicalizeUrl } from './url';

const SOURCE_CONCURRENCY = 4;
const BATCH = 500;
const message = (error: unknown) => (error instanceof Error ? error.message : String(error));
const chunks = <T>(items: T[]) => Array.from({ length: Math.ceil(items.length / BATCH) }, (_, i) => items.slice(i * BATCH, (i + 1) * BATCH));

/** Adds JOB_SOURCES_JSON entries to the registry. Existing rows are untouched, so a disabled source stays disabled. */
async function importEnvSources() {
  const sources = z.array(SourceSchema).parse(JSON.parse(process.env.JOB_SOURCES_JSON || '[]'));
  if (sources.length) await prisma.jobSource.createMany({ data: sources.map(toRow), skipDuplicates: true });
}

/** Stores new jobs and marks known ones as seen. Returns how many were new. */
async function ingest(jobs: NormalizedJob[], now: Date): Promise<number> {
  const byUrl = new Map(jobs.map(job => [canonicalizeUrl(job.url), job]));
  let added = 0;
  for (const urls of chunks([...byUrl.keys()])) {
    const existing = await prisma.job.findMany({ where: { canonicalUrl: { in: urls } }, select: { canonicalUrl: true, expiresAt: true } });
    const known = new Set(existing.map(j => j.canonicalUrl));
    for (const { canonicalUrl, expiresAt } of existing) {
      const latest = byUrl.get(canonicalUrl)?.expiresAt;
      if (latest && latest.getTime() !== expiresAt?.getTime()) await prisma.job.update({ where: { canonicalUrl }, data: { expiresAt: latest } });
    }
    if (known.size) await prisma.job.updateMany({ where: { canonicalUrl: { in: [...known] } }, data: { lastSeenAt: now, isActive: true } });
    const data = [];
    for (const canonicalUrl of urls.filter(url => !known.has(url))) {
      const job = byUrl.get(canonicalUrl)!;
      const match = await scoreJob(job);
      data.push({
        source: job.source, sourceJobId: job.sourceJobId, canonicalUrl, applyUrl: job.applyUrl, title: job.title, company: job.company,
        location: job.location, workplaceType: job.workplaceType, employmentType: job.employmentType, description: job.description,
        publishedAt: job.publishedAt, expiresAt: job.expiresAt, discoveredAt: now, firstSeenAt: now, lastSeenAt: now,
        matchScore: match.score, matchSummary: match.summary, matchReasons: match
      });
    }
    // Another source in this scan may have just added the same URL.
    if (data.length) added += (await prisma.job.createMany({ data, skipDuplicates: true })).count;
  }
  return added;
}

async function scanSource(source: SourceRow, scanRunId: string, now: Date) {
  let found = 0, added = 0, invalid = 0, complete = false, error: string | null = null;
  try {
    const result = await fetchBoard(source as JobSource);
    ({ invalid, complete } = result);
    found = result.jobs.length;
    added = await ingest(result.jobs, now);
  } catch (e) { error = message(e); complete = false; }
  await prisma.$transaction([
    prisma.sourceScanRun.create({ data: { scanRunId, sourceId: source.id, startedAt: now, finishedAt: new Date(), status: error ? 'FAILED' : 'SUCCESS', complete, jobsFound: found, jobsNew: added, jobsInvalid: invalid, errorMessage: error } }),
    prisma.jobSource.update({ where: { id: source.id }, data: { lastCheckedAt: now, lastError: error, ...(error ? {} : { lastSuccessAt: now }) } })
  ]);
  return { found, added, error: error && `${source.provider}/${source.board}: ${error}` };
}

/** Keeps the email under Gmail's clipping limit. The rest go out when their source is next checked. */
const MAX_PER_EMAIL = 40;

/**
 * Sends one email with every unsent match seen in this scan, and returns how many jobs it listed.
 * If sending fails, jobs stay unsent and are retried when their source is next checked.
 */
async function sendAlerts(now: Date, errors: string[]): Promise<number> {
  if (!emailConfigured()) { console.warn('Email not configured; skipping alerts.'); return 0; }
  const pending = await prisma.job.findMany({
    where: { notifiedAt: null, lastSeenAt: { gte: now }, matchScore: { gte: Number(process.env.MIN_ALERT_SCORE || 70) }, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
    orderBy: [{ matchScore: 'desc' }, { discoveredAt: 'asc' }]
  });
  if (!pending.length) return 0;
  const sent = await prisma.job.findMany({ where: { notifiedAt: { not: null } }, select: { title: true, company: true, source: true } });
  const groups = groupDuplicates(pending.filter(job => !alreadySent(job, sent))).slice(0, MAX_PER_EMAIL);
  if (!groups.length) return 0;
  try { await sendDigest(groups); }
  catch (error) { errors.push(`alert email: ${message(error)}`); return 0; }
  await prisma.job.updateMany({ where: { id: { in: groups.flat().map(job => job.id) } }, data: { notifiedAt: new Date() } });
  return groups.length;
}

export async function runScan() {
  const now = new Date();
  const run = await prisma.scanRun.create({ data: { startedAt: now } });
  const errors: string[] = [];
  try {
    await importEnvSources();
    const queue = (await prisma.jobSource.findMany({ where: { enabled: true } })).filter(source => isDue(source, now));
    const totals = { sourcesChecked: queue.length, jobsFound: 0, jobsNew: 0, alertsSent: 0 };
    await Promise.all(Array.from({ length: SOURCE_CONCURRENCY }, async () => {
      for (let source = queue.shift(); source; source = queue.shift()) {
        const result = await scanSource(source, run.id, now);
        totals.jobsFound += result.found;
        totals.jobsNew += result.added;
        if (result.error) errors.push(result.error);
      }
    }));
    totals.alertsSent = await sendAlerts(now, errors);
    await prisma.scanRun.update({ where: { id: run.id }, data: { finishedAt: new Date(), status: errors.length ? 'PARTIAL' : 'SUCCESS', ...totals, errorMessage: errors.join('\n') || null } });
    return { runId: run.id, ...totals, errors };
  } catch (error) {
    await prisma.scanRun.update({ where: { id: run.id }, data: { finishedAt: new Date(), status: 'FAILED', errorMessage: message(error) } });
    throw error;
  }
}
