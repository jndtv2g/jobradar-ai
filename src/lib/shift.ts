import type { NormalizedJob, Schedule, Shift } from './types';

/** Works out the shift in Philippine time (UTC+8) from what a listing says. Never guesses from the employer's country. */

const PH_OFFSET = 8;
/**
 * Standard-time UTC offsets. Summer time moves some of these by an hour, which is shown as "about".
 * Order matters: "Australian Eastern" must be found before "Eastern".
 */
const ZONES: { pattern: RegExp; offset: number; exact?: boolean }[] = [
  { pattern: /\b(?:PHT|PHST|SGT|HKT|MYT|AWST)\b|\b(?:[Pp]hilippines?|PH|[Mm]anila|[Ss]ingapore|[Hh]ong [Kk]ong)(?: [Ss]tandard| [Ll]ocal)?,? (?:[Tt]ime|[Bb]usiness|[Ww]orking|[Oo]ffice|[Hh]ours)/, offset: 8, exact: true },
  { pattern: /\b(?:AEST|AEDT|ACST)\b|\b(?:[Aa]ustralian?|[Ss]ydney|[Mm]elbourne|[Bb]risbane)\b/, offset: 10 },
  { pattern: /\b(?:NZST|NZDT)\b|\bNew Zealand\b/, offset: 12 },
  { pattern: /\b(?:EST|EDT|ET)\b|(?<!Middle )\b[Ee]astern\b/, offset: -5 },
  { pattern: /\b(?:CST|CDT|CT)\b|\b[Cc]entral (?:[Ss]tandard |[Dd]aylight )?[Tt]ime\b/, offset: -6 },
  { pattern: /\b(?:MST|MDT)\b|\b[Mm]ountain (?:[Ss]tandard |[Dd]aylight )?[Tt]ime\b/, offset: -7 },
  { pattern: /\b(?:PST|PDT|PT)\b|\b[Pp]acific (?:[Ss]tandard |[Dd]aylight )?(?:[Tt]ime|[Hh]ours)\b/, offset: -8 },
  { pattern: /\b(?:CET|CEST)\b|\b[Cc]entral [Ee]uropean\b|\b(?:European|EU)\b/, offset: 1 },
  { pattern: /\b(?:GMT|UTC|BST|UK|U\.K\.|British|London)(?![\w+-])/, offset: 0 },
  { pattern: /\b(?:US|USA|American|North American)\b|\bU\.S\./, offset: -5 }
];
const AMBIGUOUS_PST = /\bPST\b/;
const US_CONTEXT = /\b(?:PDT|EST|CST|MST|US|USA|American|[Pp]acific)\b|\bU\.S\./;

function findZone(text: string): { offset: number; exact?: boolean } | undefined {
  const utc = /\b(?:GMT|UTC)\s*([+\-−])\s*(\d{1,2})\b/.exec(text);
  if (utc && Number(utc[2]) <= 14) return { offset: Number(utc[2]) * (utc[1] === '+' ? 1 : -1), exact: true };
  return ZONES.find(zone => zone.pattern.test(text));
}

/** By start time in the Philippines: morning from 4 AM, mid from 11 AM, night from 7 PM. */
export function shiftAt(startHour: number): Shift {
  const hour = ((startHour % 24) + 24) % 24;
  return hour >= 4 && hour < 11 ? 'MORNING' : hour >= 11 && hour < 19 ? 'MID' : 'NIGHT';
}

function clock(hour: number): string {
  const minutes = Math.round((((hour % 24) + 24) % 24) * 60) % 1440, h = Math.floor(minutes / 60), m = minutes % 60;
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'AM' : 'PM'}`;
}

const MARK = '(a\\.?m\\.?|p\\.?m\\.?|nn|mn|noon|midnight)';
const RANGE = new RegExp(`\\b(\\d{1,2})(?::(\\d{2}))?\\s*${MARK}?\\s*(?:-|–|—|to|until|till)\\s*(\\d{1,2})(?::(\\d{2}))?\\s*${MARK}(?![a-z])`, 'gi');

function toHour(hour: string, minute: string | undefined, mark: string): number | null {
  const h = Number(hour), m = Number(minute ?? 0);
  if (h < 1 || h > 12 || m > 59) return null;
  const afternoon = /^p|^n/i.test(mark);
  return (h % 12) + (afternoon ? 12 : 0) + m / 60;
}

type Found = { shift: Shift; start: number; end: number; exact: boolean; overlapOnly: boolean; evidence: string };

/** "4 hours overlap with EST" is partial. "Full overlap" or "8 hours overlap" is the whole shift. */
const FULL_OVERLAP = /\b(?:full|complete|entire|100%|(?:[6-9]|1[0-2])\+?[- ]hours?)\b[^.!?]{0,30}\boverlap|\boverlap\w*\b[^.!?]{0,15}\b(?:fully|completely|entirely)\b/i;
const isPartialOverlap = (text: string) => /\boverlap/i.test(text) && !FULL_OVERLAP.test(text);

/** A shift worked entirely at night in the Philippines. Rotating shifts and a choice of shifts do not count. */
export const isNightShift = (schedule: Schedule | null) => schedule !== null && !schedule.overlapOnly && schedule.shifts.every(shift => shift === 'NIGHT');

function readRanges(text: string, philippinesOnly: boolean): Found[] {
  return [...text.matchAll(RANGE)].flatMap(match => {
    const [whole, h1, m1, mark1, h2, m2, mark2] = match;
    // "9 to 5pm" starts in the morning; "2-11pm" does not.
    const firstMark = mark1 ?? (Number(h1) % 12 >= Number(h2) % 12 ? 'am' : mark2);
    const start = toHour(h1, m1, firstMark), end = toHour(h2, m2, mark2);
    if (start === null || end === null) return [];
    const length = (end - start + 24) % 24;
    if (length < 4 || length > 13) return [];
    const after = text.slice(match.index + whole.length, match.index + whole.length + 40).split(/[.;]\s/)[0], before = text.slice(Math.max(0, match.index - 40), match.index);
    // On a Philippines job, PST may mean Philippine Standard Time, so do not guess.
    if (philippinesOnly && AMBIGUOUS_PST.test(before + after) && !US_CONTEXT.test(before + after)) return [];
    const zone = findZone(after) ?? findZone(before);
    if (!zone && !philippinesOnly) return [];
    const move = PH_OFFSET - (zone?.offset ?? PH_OFFSET);
    return [{ shift: shiftAt(start + move), start: start + move, end: end + move, exact: zone ? Boolean(zone.exact) : true, overlapOnly: isPartialOverlap(before + whole + after), evidence: (before.slice(-25) + whole + after.slice(0, 20)).trim() }];
  });
}

const HOURS_WORDS = /\b(?:hours|shift|schedule|overlap|dayshift)\b|\b[Tt]ime ?[Zz]one\b/i;
const WORKING_WORDS = /\b(?:work(?:ing)?|hours|shift|dayshift|schedule|overlap|available|availability|align)\b/i;
/** Examples, and descriptions of where a team or its customers are. */
const NOT_YOUR_HOURS = /\b(?:for instance|for example|e\.g\.|such as|may mean|across|multiple|various|different)\b/i;

/** "U.S. business hours", "overlap with EST": taken as 9 to 5 in that zone. */
function readZoneHours(sentences: string[], philippinesOnly: boolean): Found | undefined {
  for (const sentence of sentences) {
    for (const { pattern, offset, exact } of ZONES) {
      const match = pattern.exec(sentence);
      if (!match) continue;
      const near = sentence.slice(Math.max(0, match.index - 45), match.index + match[0].length + 45);
      // Where a client is based says nothing certain about your hours.
      if (/^[- ]based/.test(sentence.slice(match.index + match[0].length))) continue;
      if (!HOURS_WORDS.test(near) || !WORKING_WORDS.test(near) || NOT_YOUR_HOURS.test(near)) continue;
      if (philippinesOnly && match[0] === 'PST' && !US_CONTEXT.test(sentence)) continue;
      const start = 9 + PH_OFFSET - offset;
      return { shift: shiftAt(start), start, end: start + 8, exact: Boolean(exact), overlapOnly: isPartialOverlap(near), evidence: near.trim() };
    }
  }
}

const NAMED: { pattern: RegExp; shifts: Shift[] }[] = [
  { pattern: /\b(?:rotating|shifting) (?:shifts?|schedules?)\b/i, shifts: ['MORNING', 'MID', 'NIGHT'] },
  { pattern: /\b(?:night|graveyard|overnight)[- ]?shift\b/i, shifts: ['NIGHT'] },
  { pattern: /\b(?:mid|afternoon)[- ]?shift\b/i, shifts: ['MID'] },
  { pattern: /\b(?:morning|day)[- ]?shift\b|\b(?:based on|during|within) your (?:own |local |regional )?(?:time ?zone|business hours|working hours)\b/i, shifts: ['MORNING'] },
  { pattern: /\bflexible (?:working |work )?(?:hours|schedules?)\b|\b(?:set|choose|pick|manage) your (?:own |preferred )?(?:working |work )?(?:hours|schedule)\b|\bwork (?:when(?:ever)? you want|on your own schedule|(?:independently and )?asynchronously)\b/i, shifts: ['FLEXIBLE'] }
];

/** Most specific statement wins: clock times, then a zone's hours, then a named shift. Null when not stated. */
export function findSchedule(job: Pick<NormalizedJob, 'location' | 'locations' | 'description'>): Schedule | null {
  const philippinesOnly = !job.locations?.length && /\b(?:philippines|manila)\b/i.test(job.location ?? '') && !/\bother\b|;/.test(job.location ?? '');
  const ranges = readRanges(job.description, philippinesOnly);
  // Keep "U.S." from ending a sentence.
  const sentences = job.description.replace(/\bU\.S\.(?:A\.)?/g, 'US').replace(/\bU\.K\./g, 'UK').split(/(?<=[.!?])\s+|\s*[•\n]\s*/);
  const found = ranges[0] ?? readZoneHours(sentences, philippinesOnly);
  if (found) {
    const stated = ranges.length ? ranges : [found], overlapOnly = stated.every(r => r.overlapOnly);
    return { shifts: [...new Set(stated.map(r => r.shift))], overlapOnly, hours: `${overlapOnly ? 'some overlap with ' : ''}${found.exact ? '' : 'about '}${clock(found.start)} to ${clock(found.end)}`, evidence: found.evidence };
  }
  for (const { pattern, shifts } of NAMED) {
    const match = pattern.exec(job.description);
    if (match) return { shifts, hours: null, overlapOnly: false, evidence: job.description.slice(Math.max(0, match.index - 25), match.index + match[0].length + 25).trim() };
  }
  return null;
}
