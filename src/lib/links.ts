import type { Job, Prisma, SourceJob } from '../generated/prisma/client';
import { sourceName } from './sources';

export type Listing = Pick<SourceJob, 'listingUrl' | 'applyUrl' | 'applyMethod' | 'expiresAt' | 'closedAt'> & { source: { provider: string } };
export const withListings = { listings: { include: { source: { select: { provider: true } } }, orderBy: { firstSeenAt: 'asc' } } } satisfies Prisma.JobInclude;

/** Direct application links first, then every listing. Says only what the sources say. */
export function jobLinks(job: Pick<Job, 'canonicalUrl' | 'applyUrl' | 'source'> & { listings: Listing[] }, now = new Date()): { label: string; url: string }[] {
  // Several searches on one site can find the same listing.
  const current = job.listings.filter(l => !l.closedAt && (!l.expiresAt || l.expiresAt > now)).filter((l, i, all) => all.findIndex(o => o.listingUrl === l.listingUrl) === i);
  if (!current.length) return [{ label: `View on ${sourceName(job.source)}`, url: job.applyUrl ?? job.canonicalUrl }];
  const apply = current.flatMap(l => (l.applyUrl && l.applyUrl !== l.listingUrl ? [{ label: `Apply (${sourceName(l.source.provider)})`, url: l.applyUrl }] : []));
  const view = current.map(l => {
    const site = sourceName(l.source.provider);
    const label = l.applyMethod === 'UNKNOWN' ? `View on ${site} (see listing for how to apply)` : l.applyUrl && l.applyUrl !== l.listingUrl ? `View on ${site}` : `View and apply on ${site}`;
    return { label, url: l.listingUrl };
  });
  return [...apply, ...view];
}
