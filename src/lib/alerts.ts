import { createHash } from 'node:crypto';
import type { Job } from '@prisma/client';

const key = (job: Pick<Job, 'title' | 'company'>) => `${job.company}|${job.title}`.toLowerCase().replace(/[^\p{L}\p{N}|]/gu, '');

type Listing = Pick<Job, 'id' | 'title' | 'company' | 'source'>;

/**
 * Groups one job found on several sources, best score first.
 * Matching listings on the same source stay separate: they are usually different openings.
 */
export function groupDuplicates<T extends Listing>(jobs: T[]): T[][] {
  const groups: T[][] = [];
  for (const job of jobs) {
    const group = groups.find(g => key(g[0]) === key(job) && g.every(other => other.source !== job.source));
    if (group) group.push(job); else groups.push([job]);
  }
  return groups;
}

/** True if this job was already emailed from a different source. */
export const alreadySent = (job: Listing, sent: Omit<Listing, 'id'>[]) => sent.some(other => other.source !== job.source && key(other) === key(job));

/** The same set of jobs always gives the same key, so Resend drops a repeat after a crash. */
export const digestKey = (jobs: Pick<Job, 'id'>[]) => `jobradar-${createHash('sha256').update(jobs.map(j => j.id).sort().join()).digest('hex')}`;
