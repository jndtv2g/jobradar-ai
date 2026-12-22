import type { Prisma } from '@prisma/client';
import type { MatchResult, Shift } from './types';

export const alertScore = () => Number(process.env.MIN_ALERT_SCORE || 70);
export const PAGE_SIZE = 30;

/** Five rings, filled one per full 20 points. */
export const filledRings = (score: number) => Math.max(0, Math.min(5, Math.floor(score / 20)));

/** Up to two letters standing in for a company logo. */
export function initials(company: string): string {
  const words: string[] = company.match(/[\p{L}\p{N}]+/gu) ?? [];
  return (words.length > 1 ? words[0][0] + words[1][0] : words[0]?.slice(0, 2) ?? '?').toUpperCase();
}

export const manilaTime = (date: Date) => date.toLocaleString('en-PH', { timeZone: 'Asia/Manila', dateStyle: 'medium', timeStyle: 'short' });
export const matchOf = (job: { matchReasons: Prisma.JsonValue }) => job.matchReasons as unknown as MatchResult | null;
export const ELIGIBILITY = { ELIGIBLE: { label: 'Open to you', tone: 'good' }, UNKNOWN: { label: 'Unconfirmed', tone: 'warn' }, INELIGIBLE: { label: 'Not open', tone: 'bad' } } as const;

export const SHIFTS: Record<Shift, string> = { MORNING: 'Morning', MID: 'Mid', NIGHT: 'Night', FLEXIBLE: 'Flexible' };
/** URL values for the shift filter. */
export const SHIFT_FILTERS = { any: 'Any', morning: 'Morning', mid: 'Mid', night: 'Night', flexible: 'Flexible', unstated: 'Not stated' } as const;
export type ShiftFilter = keyof typeof SHIFT_FILTERS;

/** Scores saved before shifts existed have no list yet. */
export function shiftLabel(match: MatchResult | null): string {
  const shifts = match?.shifts ?? [];
  if (match?.schedule?.overlapOnly) return `${shifts.map(s => SHIFTS[s]).join(' or ')} overlap only`;
  return shifts.length === 0 ? 'Not stated' : shifts.length >= 3 ? 'Rotating' : shifts.map(s => SHIFTS[s]).join(' or ');
}

export const VIEWS = { matches: 'Matches', check: 'Worth checking', all: 'All jobs' } as const;
export type View = keyof typeof VIEWS;
export type Search = { view: View; q: string; contract: boolean; shift: ShiftFilter; page: number };

/** Reads untrusted URL parameters, falling back to safe defaults. */
export function parseSearch(params: Record<string, string | string[] | undefined>): Search {
  const one = (name: string) => { const value = params[name]; return (Array.isArray(value) ? value[0] : value) ?? ''; };
  const view = one('view'), shift = one('shift'), page = Number(one('page'));
  return { view: Object.hasOwn(VIEWS, view) ? view as View : 'matches', q: one('q').trim().slice(0, 100), contract: one('contract') === '1', shift: Object.hasOwn(SHIFT_FILTERS, shift) ? shift as ShiftFilter : 'any', page: Number.isInteger(page) && page > 0 && page < 10_000 ? page : 1 };
}

export function searchHref(search: Search, change: Partial<Search>): string {
  const next = { ...search, page: 1, ...change }, params = new URLSearchParams();
  if (next.view !== 'matches') params.set('view', next.view);
  if (next.q) params.set('q', next.q);
  if (next.contract) params.set('contract', '1');
  if (next.shift !== 'any') params.set('shift', next.shift);
  if (next.page > 1) params.set('page', String(next.page));
  return params.size ? `/?${params}` : '/';
}

export function jobFilter({ view, q, contract, shift }: Omit<Search, 'page'>, now: Date): Prisma.JobWhereInput {
  const contains = { contains: q, mode: 'insensitive' as const };
  return {
    isActive: true,
    AND: [
      { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
      ...(view === 'matches' ? [{ matchScore: { gte: alertScore() } }] : []),
      // QA titles just below the cutoff. Ruled-out jobs score 40 or less.
      ...(view === 'check' ? [{ matchScore: { gte: 50, lt: alertScore() } }, { matchReasons: { path: ['breakdown', 'title'], gt: 0 } }] : []),
      ...(q ? [{ OR: [{ title: contains }, { company: contains }] }] : []),
      ...(contract ? [{ matchReasons: { path: ['breakdown', 'employment'], gt: 0 } }] : []),
      ...(shift === 'unstated' ? [{ matchReasons: { path: ['shifts'], equals: [] } }] : shift !== 'any' ? [{ matchReasons: { path: ['shifts'], array_contains: [shift.toUpperCase()] } }] : [])
    ]
  };
}
