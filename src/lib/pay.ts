import { z } from 'zod';
import type { Pay, PayPeriod } from './types';

/** 40 hours a week. Contract work may be fewer, so results from hourly pay say "if full-time". */
const HOURS_PER_MONTH = 173;
/** Below any plausible full-time pay, so the stated period is probably wrong, such as a monthly figure marked yearly. */
const LOWEST_PLAUSIBLE_PHP = 12_000;
/** Above this, likewise: 5 million pesos a month. */
const HIGHEST_PLAUSIBLE_PHP = 5_000_000;

/** Units of each currency per US dollar. */
export type Rates = Record<string, number>;
export type Target = { minSalaryPhpMonthly: number; maxSalaryPhpMonthly: number };
export type PayStatus = 'NOT_STATED' | 'UNCLEAR' | 'BELOW' | 'PARTLY' | 'WITHIN' | 'ABOVE';

export const PAY_STATUS: Record<PayStatus, { label: string; tone: 'good' | 'warn' | 'bad' | 'muted' }> = {
  NOT_STATED: { label: 'Not stated', tone: 'muted' }, UNCLEAR: { label: 'Unclear', tone: 'warn' }, BELOW: { label: 'Below your target', tone: 'bad' },
  PARTLY: { label: 'Top end reaches your target', tone: 'warn' }, WITHIN: { label: 'Within your target', tone: 'good' }, ABOVE: { label: 'Above your target', tone: 'good' }
};

/** Builds a pay range from a source's own fields, or nothing if they are incomplete. */
export function makePay(min: number | null | undefined, max: number | null | undefined, currency: string | null | undefined, period: string | null | undefined): Pay | undefined {
  const unit: PayPeriod | undefined = /hour/i.test(period ?? '') ? 'HOUR' : /month/i.test(period ?? '') ? 'MONTH' : /year|annual/i.test(period ?? '') ? 'YEAR' : undefined;
  const low = min || max, high = max || min;
  if (!low || !high || !unit || !currency || !/^[A-Z]{3}$/.test(currency) || low < 0 || high < 0) return undefined;
  return { min: Math.min(low, high), max: Math.max(low, high), currency, period: unit };
}

const CODES = 'PHP|USD|EUR|GBP|AUD|NZD|CAD|SGD';
const SYMBOLS: Record<string, string> = { '₱': 'PHP', '€': 'EUR', '£': 'GBP', 'US$': 'USD', 'A$': 'AUD', 'AU$': 'AUD', 'NZ$': 'NZD', 'C$': 'CAD', 'CA$': 'CAD', 'S$': 'SGD' };
const MARK = `(?:(${CODES})\\s?)?((?:US|AU?|NZ|CA?|S)?\\$|₱|€|£)?`;
const AMOUNT = '(\\d{1,3}(?:,\\d{3})+|\\d+(?:\\.\\d{1,2})?)\\s?([kK]\\b)?';
const MONEY = new RegExp(`(?<![\\w.,$])${MARK}\\s?${AMOUNT}(?:\\s?(?:${CODES})\\b)?(?:\\s*(?:-\\s*to\\s*-|-|–|—|to)\\s*${MARK}\\s?${AMOUNT})?(?:\\s?(${CODES})\\b)?`, 'g');
const PERIODS: [RegExp, PayPeriod][] = [[/\b(?:per|an|\/)\s?(?:hour|hr)\b|\/\s?(?:hour|hr)\b|\bhourly\b/i, 'HOUR'], [/\b(?:per|a)\s?month\b|\/\s?mo(?:nth)?\b|\bmonthly\b/i, 'MONTH'], [/\b(?:per|a)\s?(?:year|annum)\b|\/\s?(?:year|yr)\b|\b(?:annual(?:ly)?|yearly)\b/i, 'YEAR']];
const PAY_WORDS = /\b(?:salary|compensation|pay|paid|rate|wage|earn|offer(?:ing)?|remuneration)\b/i;
const NOT_PAY = /\b(?:stipend|allowance|budget|bonus|funding|raised|revenue|million|billion|reimburs\w*|set-?up|equipment|learning|referral|insurance|coverage|HMO|valued|customers|worth|assets|deals?)\b|\b[mb]n\b/i;
const OTHER_DOLLARS = /\b(?:AUD|NZD|CAD|SGD|Australian?|New Zealand|Canad(?:a|ian)|Singapore)\b/;

const amount = (digits: string, thousands: string | undefined) => Number(digits.replace(/,/g, '')) * (thousands ? 1000 : 1);

/** Finds stated pay in a description. Needs an amount, a currency and a period, all close together. */
export function findPay(text: string): Pay | undefined {
  for (const match of text.matchAll(MONEY)) {
    const [whole, code1, symbol1, digits1, k1, code2, symbol2, digits2, k2, code3] = match;
    const symbol = symbol1 ?? symbol2, end = match.index + whole.length;
    const inside = new RegExp(`\\b(${CODES})\\b`).exec(whole)?.[1];
    const before = text.slice(Math.max(0, match.index - 80), match.index).split(/[.!?;]\s/).at(-1)!, after = text.slice(end, end + 30).split(/[.!?;]\s/)[0];
    const trailingCode = new RegExp(`^\\s?(${CODES})\\b`).exec(after)?.[1];
    let currency = code1 ?? code2 ?? code3 ?? inside ?? trailingCode ?? (symbol ? SYMBOLS[symbol] : undefined);
    // A bare "$" is taken as US dollars unless another dollar country appears.
    if (!currency && symbol === '$' && !OTHER_DOLLARS.test(text)) currency = 'USD';
    if (!currency) continue;
    const period = PERIODS.find(([pattern]) => pattern.test(after))?.[1] ?? PERIODS.find(([pattern]) => pattern.test(before))?.[1];
    if (!period || NOT_PAY.test(before) || NOT_PAY.test(after) || !(PAY_WORDS.test(before) || PAY_WORDS.test(after) || digits2)) continue;
    // "$150-200k" means both ends are thousands.
    const low = amount(digits1, k1 ?? (digits2 && k2 && Number(digits1) < 1000 ? k2 : undefined)), high = digits2 ? amount(digits2, k2) : low;
    const pay = makePay(low, high, currency, period);
    if (pay) return pay;
  }
  return undefined;
}

export type Comparison = { status: PayStatus; /** Pesos a month, when it can be worked out. */ monthly: { min: number; max: number } | null; note: string | null };

/** Compares pay with the target. Says "unclear" instead of trusting figures that cannot be right. */
export function comparePay(pay: Pay | null, rates: Rates | null, target: Target): Comparison {
  if (!pay) return { status: 'NOT_STATED', monthly: null, note: null };
  const rate = pay.currency === 'PHP' ? 1 : rates?.PHP && rates[pay.currency] ? rates.PHP / rates[pay.currency] : null;
  if (!rate) return { status: 'UNCLEAR', monthly: null, note: `No exchange rate for ${pay.currency} yet` };
  const factor = rate * { HOUR: HOURS_PER_MONTH, MONTH: 1, YEAR: 1 / 12 }[pay.period];
  const monthly = { min: pay.min * factor, max: pay.max * factor };
  if (monthly.max < LOWEST_PLAUSIBLE_PHP || monthly.min > HIGHEST_PLAUSIBLE_PHP) return { status: 'UNCLEAR', monthly: null, note: `Listed as pay per ${pay.period.toLowerCase()}, which looks like a mistake` };
  const { minSalaryPhpMonthly: low, maxSalaryPhpMonthly: high } = target;
  const status = monthly.max < low ? 'BELOW' : monthly.min > high ? 'ABOVE' : monthly.min < low ? 'PARTLY' : 'WITHIN';
  return { status, monthly, note: pay.period === 'HOUR' ? 'if full-time' : null };
}

const number = (value: number) => value.toLocaleString('en-US', { maximumFractionDigits: 2 });
const range = (min: number, max: number, show: (n: number) => string) => (min === max ? show(min) : `${show(min)} to ${show(max)}`);

/** As listed: "USD 1,800 to 2,150 a month". */
export const listedPay = (pay: Pay) => `${pay.currency === 'PHP' ? '₱' : `${pay.currency} `}${range(pay.min, pay.max, number)} ${pay.period === 'HOUR' ? 'an hour' : `a ${pay.period.toLowerCase()}`}`;

/** "about ₱116K to ₱138K a month", or null when it would only repeat the listing. */
export function pesoPay(pay: Pay, { monthly, note }: Comparison): string | null {
  if (!monthly || (pay.currency === 'PHP' && pay.period === 'MONTH')) return null;
  return `about ${range(monthly.min, monthly.max, n => `₱${Math.round(n / 1000)}K`)} a month${note ? ` ${note}` : ''}`;
}

/** Reads the columns saved with a job. */
export function payOf(job: { salaryMin: number | null; salaryMax: number | null; salaryCurrency: string | null; salaryPeriod: string | null }): Pay | null {
  return makePay(job.salaryMin, job.salaryMax, job.salaryCurrency, job.salaryPeriod) ?? null;
}

/** Everything about pay on one line, for emails and the job page. */
export function describePay(pay: Pay | null, comparison: Comparison): string {
  if (!pay) return PAY_STATUS.NOT_STATED.label;
  const pesos = pesoPay(pay, comparison);
  return `${listedPay(pay)}${pesos ? `, ${pesos}` : ''}. ${comparison.status === 'UNCLEAR' ? comparison.note : PAY_STATUS[comparison.status].label}`;
}

export const RatesResponse = z.object({ date: z.iso.date(), rates: z.record(z.string().regex(/^[A-Z]{3}$/), z.number().positive()) }).refine(r => r.rates.PHP, 'No peso rate');
