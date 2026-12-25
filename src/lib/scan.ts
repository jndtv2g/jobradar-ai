import { randomUUID } from 'node:crypto';
import type { JobSource as SourceRow } from '../generated/prisma/client';
import { z } from 'zod';
import { emailConfigured, sendDigest } from './email';
import { closeFinishedJobs, closeMissingListings } from './closing';
import { matchVersion } from './matching';
import { ingest } from './ingest';
import { withListings } from './links';
import { prisma } from './prisma';
import { loadProfile } from './profile';
import { loadRates, refreshRates } from './rates';
import { fetchBoard } from './providers';
import { linkedinConfigured } from './providers/linkedin';
import { pushConfigured, renderPush, sendPush } from './push';
import { isDue, SourceSchema, toRow } from './sources';
import type { JobSource } from './types';

const SOURCE_CONCURRENCY = 4;
const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Adds JOB_SOURCES_JSON entries to the registry. Existing rows are untouched, so a disabled source stays disabled. */
async function importEnvSources() {
  const sources = z.array(SourceSchema).parse(JSON.parse(process.env.JOB_SOURCES_JSON || '[]'));
  // Added by itself once you set up forwarding. Turn it off on the command line like any other source.
  if (linkedinConfigured()) sources.push(SourceSchema.parse({ provider: 'linkedin', board: 'job alerts' }));
  if (sources.length) await prisma.jobSource.createMany({ data: sources.map(toRow), skipDuplicates: true });
}

/** Sources are fetched in parallel but stored one at a time, so two of them cannot both create the same job. */
let ingestQueue: Promise<unknown> = Promise.resolve();
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const result = ingestQueue.then(work);
  ingestQueue = result.catch(() => {});
  return result;
}

/** Emails are re-read a little, in case one arrived while the last scan ran. */
const OVERLAP_MS = 60 * 60_000;

async function scanSource(source: SourceRow, scanRunId: string, now: Date, startOver: boolean) {
  let found = 0, added = 0, invalid = 0, complete = false, error: string | null = null;
  try {
    const result = await fetchBoard(source as JobSource, startOver || !source.lastSuccessAt ? undefined : new Date(source.lastSuccessAt.getTime() - OVERLAP_MS));
    ({ invalid, complete } = result);
    found = result.jobs.length;
    added = await inTurn(() => ingest(source, result.jobs, now));
    if (complete) await closeMissingListings(source, now);
  } catch (e) { error = message(e); complete = false; }
  await prisma.$transaction([
    prisma.sourceScanRun.create({ data: { scanRunId, sourceId: source.id, startedAt: now, finishedAt: new Date(), status: error ? 'FAILED' : 'SUCCESS', complete, jobsFound: found, jobsNew: added, jobsInvalid: invalid, errorMessage: error } }),
    prisma.jobSource.update({ where: { id: source.id }, data: { lastCheckedAt: now, lastError: error, ...(error ? {} : { lastSuccessAt: now }) } })
  ]);
  return { found, added, error: error && `${source.provider}/${source.board}: ${error}` };
}

/** Keeps the email under Gmail's clipping limit. The rest go out when their source is next checked. */
const MAX_PER_EMAIL = 40;

/** Current matches from this scan that you have not decided on. */
const alertable = (now: Date) => ({ isActive: true, applicationStatus: null, lastSeenAt: { gte: now }, matchScore: { gte: Number(process.env.MIN_ALERT_SCORE || 70) }, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] });
const bestFirst = [{ matchScore: 'desc' as const }, { discoveredAt: 'asc' as const }];

/**
 * Sends one notification about every match not yet sent to your devices. Separate from email, so neither depends on the other.
 * With no devices, matches still count as handled; otherwise turning notifications on would announce every old one.
 */
async function sendNotifications(now: Date, errors: string[]) {
  if (!pushConfigured()) return;
  try {
    const pending = await prisma.job.findMany({ where: { ...alertable(now), pushedAt: null }, orderBy: bestFirst, select: { id: true, title: true, company: true, matchScore: true } });
    if (!pending.length) return;
    await sendPush(renderPush(pending));
    await prisma.job.updateMany({ where: { id: { in: pending.map(job => job.id) } }, data: { pushedAt: new Date() } });
  } catch (error) { errors.push(`notifications: ${message(error)}`); }
}

/**
 * Sends one email with every unsent match seen in this scan, and returns how many jobs it listed.
 * If sending fails, jobs stay unsent and are retried when their source is next checked.
 */
async function sendAlerts(now: Date, errors: string[]): Promise<number> {
  if (!emailConfigured()) { console.warn('Email not configured; skipping alerts.'); return 0; }
  const pending = await prisma.job.findMany({
    where: { ...alertable(now), notifiedAt: null },
    orderBy: bestFirst,
    include: withListings,
    take: MAX_PER_EMAIL
  });
  if (!pending.length) return 0;
  try { await sendDigest(pending, (await loadRates())?.rates ?? null, loadProfile()); }
  catch (error) { errors.push(`alert email: ${message(error)}`); return 0; }
  await prisma.job.updateMany({ where: { id: { in: pending.map(job => job.id) } }, data: { notifiedAt: new Date() } });
  return pending.length;
}

/** Longer than the 5 minutes a scan may run, so a live scan never loses its lock. */
const LOCK_MS = 6 * 60_000;
const LOCK_ID = 1;

/** Takes the lock and records a new scan, or returns null if another scan is running. */
export async function startScan(): Promise<{ id: string; now: Date } | null> {
  const now = new Date(), id = randomUUID();
  await prisma.scanLock.createMany({ data: { id: LOCK_ID, holder: '', expiresAt: new Date(0) }, skipDuplicates: true });
  // One atomic update, so only one of two simultaneous scans can win.
  const { count } = await prisma.scanLock.updateMany({ where: { id: LOCK_ID, expiresAt: { lte: now } }, data: { holder: id, expiresAt: new Date(now.getTime() + LOCK_MS) } });
  if (!count) return null;
  await prisma.scanRun.updateMany({ where: { status: 'RUNNING' }, data: { status: 'FAILED', finishedAt: now, errorMessage: 'Interrupted before it finished' } });
  await prisma.scanRun.create({ data: { id, startedAt: now } });
  return { id, now };
}

export async function finishScan({ id, now }: { id: string; now: Date }) {
  const errors: string[] = [];
  try {
    await importEnvSources();
    await refreshRates(now);
    // When the rules or profile change, check sources now instead of leaving old scores up for an hour.
    // Only listings still up at the last check count: a removed one could never be refreshed.
    const outdated = new Map((await prisma.sourceJob.groupBy({ by: ['sourceId'], where: { OR: [{ matchVersion: null }, { matchVersion: { not: matchVersion() } }] }, _max: { lastSeenAt: true } })).map(g => [g.sourceId, g._max.lastSeenAt]));
    const queue = (await prisma.jobSource.findMany({ where: { enabled: true } })).filter(source => isDue(source, now) || (outdated.get(source.id) ?? 0) >= (source.lastCheckedAt ?? now));
    const totals = { sourcesChecked: queue.length, jobsFound: 0, jobsNew: 0, alertsSent: 0 };
    await Promise.all(Array.from({ length: SOURCE_CONCURRENCY }, async () => {
      for (let source = queue.shift(); source; source = queue.shift()) {
        const result = await scanSource(source, id, now, outdated.has(source.id));
        totals.jobsFound += result.found;
        totals.jobsNew += result.added;
        if (result.error) errors.push(result.error);
      }
    }));
    await closeFinishedJobs(now);
    await sendNotifications(now, errors);
    totals.alertsSent = await sendAlerts(now, errors);
    await prisma.scanRun.update({ where: { id }, data: { finishedAt: new Date(), status: errors.length ? 'PARTIAL' : 'SUCCESS', ...totals, errorMessage: errors.join('\n') || null } });
    return { runId: id, ...totals, errors };
  } catch (error) {
    await prisma.scanRun.update({ where: { id }, data: { finishedAt: new Date(), status: 'FAILED', errorMessage: message(error) } });
    throw error;
  } finally {
    await prisma.scanLock.updateMany({ where: { id: LOCK_ID, holder: id }, data: { expiresAt: new Date(0) } });
  }
}
