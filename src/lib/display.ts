import type { ApplicationStatus, Prisma } from '../generated/prisma/client';
import type { MatchResult, Shift } from './types';

export const alertScore = () => Number(process.env.MIN_ALERT_SCORE || 70);
export const PAGE_SIZE = 30;

/** A small stable number for a piece of text, so colors and positions never jump around. */
export function hashOf(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  // Mix thoroughly (MurmurHash3's last step): IDs that differ only at the end would otherwise land close together.
  hash = Math.imul(hash ^ (hash >>> 16), 2246822507);
  hash = Math.imul(hash ^ (hash >>> 13), 3266489909);
  return (hash ^ (hash >>> 16)) >>> 0;
}

/** Where a match sits on the radar, in percent. 100 is near the center and 70 near the edge. `turn` runs from 0 to 1, clockwise from the top. */
export function blipPosition(id: string, score: number): { x: number; y: number; turn: number } {
  const hash = hashOf(id), turn = (hash % 3600) / 3600, spread = ((hash >>> 12) % 100) / 100;
  const distance = 9 + ((100 - Math.max(70, Math.min(100, score))) / 30) * 30 + spread * 7, angle = turn * 2 * Math.PI;
  return { x: Math.round((50 + distance * Math.sin(angle)) * 100) / 100, y: Math.round((50 - distance * Math.cos(angle)) * 100) / 100, turn };
}

export function timeAgo(date: Date, now: Date): string {
  const minutes = Math.max(0, Math.round((now.getTime() - date.getTime()) / 60_000));
  if (minutes < 1) return 'just now';
  const [value, unit] = minutes < 60 ? [minutes, 'minute'] : minutes < 1440 ? [Math.round(minutes / 60), 'hour'] : [Math.round(minutes / 1440), 'day'];
  return `${value} ${unit}${value === 1 ? '' : 's'} ago`;
}

/** Up to two letters standing in for a company logo. */
export function initials(company: string): string {
  const words: string[] = company.match(/[\p{L}\p{N}]+/gu) ?? [];
  return (words.length > 1 ? words[0][0] + words[1][0] : words[0]?.slice(0, 2) ?? '?').toUpperCase();
}

export const manilaTime = (date: Date) => date.toLocaleString('en-PH', { timeZone: 'Asia/Manila', dateStyle: 'medium', timeStyle: 'short' });
export const manilaDate = (date: Date) => date.toLocaleDateString('en-PH', { timeZone: 'Asia/Manila', month: 'short', day: 'numeric' });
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

export const STATUSES: Record<ApplicationStatus, string> = { SAVED: 'Saved', APPLIED: 'Applied', INTERVIEWING: 'Interviewing', OFFER: 'Offer', REJECTED: 'Rejected', NOT_INTERESTED: 'Not interested' };
export const isStatus = (value: unknown): value is ApplicationStatus => typeof value === 'string' && Object.hasOwn(STATUSES, value);

/** Closed jobs stay visible only if you are tracking them, so say so there. */
export const isClosed = (job: { isActive: boolean; expiresAt: Date | null }, now = new Date()) => !job.isActive || (job.expiresAt !== null && job.expiresAt <= now);

export const VIEWS = { matches: 'Matches', check: 'Worth checking', mine: 'My jobs', all: 'All jobs' } as const;
export type View = keyof typeof VIEWS;
export type Search = { view: View; q: string; contract: boolean; shift: ShiftFilter; /** Used by My jobs only. */ status: ApplicationStatus | null; page: number };

/** Reads untrusted URL parameters, falling back to safe defaults. */
export function parseSearch(params: Record<string, string | string[] | undefined>): Search {
  const one = (name: string) => { const value = params[name]; return (Array.isArray(value) ? value[0] : value) ?? ''; };
  const view = one('view'), shift = one('shift'), status = one('status'), page = Number(one('page'));
  return { view: Object.hasOwn(VIEWS, view) ? view as View : 'matches', q: one('q').trim().slice(0, 100), contract: one('contract') === '1', shift: Object.hasOwn(SHIFT_FILTERS, shift) ? shift as ShiftFilter : 'any', status: isStatus(status) ? status : null, page: Number.isInteger(page) && page > 0 && page < 10_000 ? page : 1 };
}

export function searchHref(search: Search, change: Partial<Search>): string {
  const next = { ...search, page: 1, ...change }, params = new URLSearchParams();
  if (next.view !== 'matches') params.set('view', next.view);
  if (next.q) params.set('q', next.q);
  if (next.contract) params.set('contract', '1');
  if (next.shift !== 'any') params.set('shift', next.shift);
  if (next.status && next.view === 'mine') params.set('status', next.status);
  if (next.page > 1) params.set('page', String(next.page));
  return params.size ? `/?${params}` : '/';
}

export function jobFilter({ view, q, contract, shift, status }: Omit<Search, 'page'>, now: Date): Prisma.JobWhereInput {
  const contains = { contains: q, mode: 'insensitive' as const };
  return {
    AND: [
      // Jobs you track stay listed after they close.
      ...(view === 'mine' ? [{ applicationStatus: status ? { equals: status } : { not: null, notIn: ['NOT_INTERESTED' as const] } }] : [{ isActive: true }, { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] }]),
      ...(view === 'matches' || view === 'check' ? [{ applicationStatus: null }] : []),
      ...(view === 'matches' ? [{ matchScore: { gte: alertScore() } }] : []),
      // QA titles just below the cutoff. Ruled-out jobs score 40 or less.
      ...(view === 'check' ? [{ matchScore: { gte: 50, lt: alertScore() } }, { matchReasons: { path: ['breakdown', 'title'], gt: 0 } }] : []),
      ...(q ? [{ OR: [{ title: contains }, { company: contains }] }] : []),
      ...(contract ? [{ matchReasons: { path: ['breakdown', 'employment'], gt: 0 } }] : []),
      ...(shift === 'unstated' ? [{ matchReasons: { path: ['shifts'], equals: [] } }] : shift !== 'any' ? [{ matchReasons: { path: ['shifts'], array_contains: [shift.toUpperCase()] } }] : [])
    ]
  };
}
