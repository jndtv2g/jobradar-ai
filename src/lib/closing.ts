import type { JobSource } from '../generated/prisma/client';
import { prisma } from './prisma';

/** Long enough to miss at least two checks, so one odd response does not close jobs. */
const BOARD_GRACE_MS = 40 * 60_000;
const SEARCH_GRACE_MS = 150 * 60_000;
const MAX_LOOKUPS = 10;

type Lookup = 'open' | 'closed' | 'unknown';

/** Asks Himalayas about one listing. Its docs: 200 is open, 410 is closed, 404 is not found. */
export async function lookUpHimalayas(listingId: string): Promise<Lookup> {
  const path = /^https:\/\/himalayas\.app\/(companies\/[^/?#]+\/jobs\/[^/?#]+)$/.exec(listingId)?.[1];
  if (!path) return 'unknown';
  try {
    const response = await fetch(`https://himalayas.app/jobs/api/${path}`, { headers: { 'user-agent': 'JobRadarAI/0.1 (+personal job discovery)' }, signal: AbortSignal.timeout(10_000), cache: 'no-store' });
    return response.ok ? 'open' : response.status === 404 || response.status === 410 ? 'closed' : 'unknown';
  } catch { return 'unknown'; }
}

/**
 * Closes listings a source no longer shows. Call only after a complete check.
 * An employer's board lists every open job, so a missing one has closed. A search does not, so ask about each.
 */
export async function closeMissingListings(source: JobSource, now: Date) {
  const isSearch = source.provider === 'himalayas';
  const missing = { closedAt: null, lastSeenAt: { lt: new Date(now.getTime() - (isSearch ? SEARCH_GRACE_MS : BOARD_GRACE_MS)) } };
  if (!isSearch) {
    await prisma.sourceJob.updateMany({ where: { sourceId: source.id, ...missing }, data: { closedAt: now } });
    return;
  }
  const candidates = await prisma.sourceJob.findMany({ where: { sourceId: source.id, ...missing }, select: { externalId: true }, orderBy: { lastSeenAt: 'asc' }, take: MAX_LOOKUPS });
  for (const { externalId } of candidates) {
    const result = await lookUpHimalayas(externalId);
    const everySearch = { externalId, source: { provider: source.provider } };
    if (result === 'closed') await prisma.sourceJob.updateMany({ where: everySearch, data: { closedAt: now } });
    // Seen open just now, so it goes to the back of the queue.
    if (result === 'open') await prisma.sourceJob.updateMany({ where: everySearch, data: { lastSeenAt: now } });
  }
}

/** A job closes once every site that listed it has dropped it. */
export async function closeFinishedJobs(now: Date) {
  await prisma.job.updateMany({ where: { isActive: true, listings: { some: {}, none: { closedAt: null } } }, data: { isActive: false, closedAt: now } });
}
