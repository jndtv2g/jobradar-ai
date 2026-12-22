import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isDue, SourceSchema, toRow } from '../src/lib/sources';

describe('sources', () => {
  const now = new Date('2026-12-22T12:00:00Z');
  const checked = (minutesAgo: number) => ({ lastCheckedAt: new Date(now.getTime() - minutesAgo * 60_000), pollIntervalMinutes: 15 });

  it('is due when never checked or once its interval passes, allowing scheduler drift', () => {
    expect(isDue({ lastCheckedAt: null, pollIntervalMinutes: 60 }, now)).toBe(true);
    expect(isDue(checked(14.5), now)).toBe(true);
    expect(isDue(checked(10), now)).toBe(false);
  });
  it('rejects unknown providers and polls Himalayas hourly', () => {
    expect(SourceSchema.safeParse({ provider: 'linkedin', board: 'x' }).success).toBe(false);
    expect(toRow(SourceSchema.parse({ provider: 'himalayas', board: 'qa' })).pollIntervalMinutes).toBe(60);
  });
  it('ships a valid starter list without duplicates', () => {
    const seed = SourceSchema.array().parse(JSON.parse(readFileSync('prisma/sources.json', 'utf8')));
    expect(new Set(seed.map(s => `${s.provider}/${s.board}`)).size).toBe(seed.length);
  });
});
