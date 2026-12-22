import { prisma } from './prisma';
import { fetchBoard } from './providers';
import { scoreJob } from './matching';
import { sendJobAlert } from './email';
import type { JobSource, MatchResult } from './types';
import { canonicalizeUrl } from './url';
import { z } from 'zod';

const SourcesSchema = z.array(z.object({ provider: z.enum(['greenhouse','lever','ashby']), board: z.string().min(1) }));
export async function runScan() {
  const run = await prisma.scanRun.create({ data: {} });
  let sourcesChecked = 0, jobsFound = 0, jobsNew = 0, alertsSent = 0;
  const errors: string[] = [];
  // An email failure must not abort ingestion. notifiedAt stays null, so the next scan retries.
  const trySend = async (...args: Parameters<typeof sendJobAlert>) => {
    try { return await sendJobAlert(...args); }
    catch (error) { errors.push(`email for ${args[0].canonicalUrl}: ${error instanceof Error ? error.message : String(error)}`); return false; }
  };
  try {
    const sources = SourcesSchema.parse(JSON.parse(process.env.JOB_SOURCES_JSON ?? '[]')) as JobSource[];
    for (const source of sources) {
      sourcesChecked++;
      try {
        const jobs = await fetchBoard(source);
        jobsFound += jobs.length;
        for (const job of jobs) {
          if (!job.url || !job.title || !job.company) continue;
          const canonicalUrl = canonicalizeUrl(job.url);
          const existing = await prisma.job.findUnique({ where: { canonicalUrl } });
          const now = new Date();
          if (existing) {
            const refreshed = await prisma.job.update({ where: { id: existing.id }, data: { lastSeenAt: now, isActive: true } });
            // Retry eligible alerts that were previously skipped or failed before notification was recorded.
            if (!refreshed.notifiedAt && (refreshed.matchScore ?? 0) >= Number(process.env.MIN_ALERT_SCORE ?? 70) && refreshed.matchReasons) {
              const previousMatch = refreshed.matchReasons as unknown as MatchResult;
              const sent = await trySend({ ...refreshed, location: refreshed.location, publishedAt: refreshed.publishedAt }, previousMatch);
              if (sent) { await prisma.job.update({ where: { id: refreshed.id }, data: { notifiedAt: new Date() } }); alertsSent++; }
            }
            continue;
          }
          const match = await scoreJob(job);
          const created = await prisma.job.create({ data: {
            source: job.source, sourceJobId: job.sourceJobId, canonicalUrl, title: job.title, company: job.company,
            location: job.location, workplaceType: job.workplaceType, employmentType: job.employmentType,
            description: job.description, publishedAt: job.publishedAt, discoveredAt: now,
            matchScore: match.score, matchSummary: match.summary, matchReasons: match
          }});
          jobsNew++;
          if (match.score >= Number(process.env.MIN_ALERT_SCORE ?? 70)) {
            const sent = await trySend({ ...created, location: created.location, publishedAt: created.publishedAt }, match);
            if (sent) { await prisma.job.update({ where: { id: created.id }, data: { notifiedAt: new Date() } }); alertsSent++; }
          }
        }
      } catch (error) { errors.push(`${source.provider}/${source.board}: ${error instanceof Error ? error.message : String(error)}`); }
    }
    await prisma.scanRun.update({ where: { id: run.id }, data: { finishedAt: new Date(), status: errors.length ? 'PARTIAL' : 'SUCCESS', sourcesChecked, jobsFound, jobsNew, alertsSent, errorMessage: errors.join('\n') || null } });
    return { runId: run.id, sourcesChecked, jobsFound, jobsNew, alertsSent, errors };
  } catch (error) {
    await prisma.scanRun.update({ where: { id: run.id }, data: { finishedAt: new Date(), status: 'FAILED', errorMessage: error instanceof Error ? error.message : String(error) } });
    throw error;
  }
}
