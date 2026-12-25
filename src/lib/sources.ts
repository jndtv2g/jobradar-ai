import { z } from 'zod';
import { PROVIDERS } from './types';

export const SourceSchema = z.object({
  provider: z.enum(PROVIDERS),
  board: z.string().trim().min(1),
  tags: z.array(z.string()).default([]),
  pollIntervalMinutes: z.number().int().min(15).optional()
});

/** Himalayas caches results for an hour or more, so polling faster only adds load. */
export const defaultInterval = (provider: string) => (provider === 'himalayas' ? 60 : 15);
export const toRow = (source: z.infer<typeof SourceSchema>) => ({ ...source, pollIntervalMinutes: source.pollIntervalMinutes ?? defaultInterval(source.provider) });

const NAMES: Record<string, string> = { greenhouse: 'Greenhouse', lever: 'Lever', ashby: 'Ashby', himalayas: 'Himalayas', linkedin: 'LinkedIn' };
export const sourceName = (provider: string) => NAMES[provider] ?? provider;

/** The scheduler never fires at an exact interval, so allow a minute of drift. */
export function isDue(source: { lastCheckedAt: Date | null; pollIntervalMinutes: number }, now: Date): boolean {
  return !source.lastCheckedAt || now.getTime() - source.lastCheckedAt.getTime() >= (source.pollIntervalMinutes - 1) * 60_000;
}
