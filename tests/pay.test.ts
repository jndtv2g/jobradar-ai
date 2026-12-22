import { describe, expect, it } from 'vitest';
import { comparePay, describePay, findPay, makePay, RatesResponse } from '../src/lib/pay';

const target = { minSalaryPhpMonthly: 135_000, maxSalaryPhpMonthly: 185_000 }, rates = { USD: 1, PHP: 60, EUR: 0.9, AUD: 1.5 };
const compare = (min: number, max: number, currency: string, period: string) => comparePay(makePay(min, max, currency, period)!, rates, target);

describe('comparePay', () => {
  it.each<[string, number, number, string, string, string]>([
    ['well under', 90_000, 120_000, 'PHP', 'monthly', 'BELOW'], ['top end reaches it', 90_000, 140_000, 'PHP', 'monthly', 'PARTLY'], ['inside', 140_000, 160_000, 'PHP', 'monthly', 'WITHIN'],
    ['starts inside, ends above', 150_000, 250_000, 'PHP', 'monthly', 'WITHIN'], ['all above', 200_000, 250_000, 'PHP', 'monthly', 'ABOVE'], ['exactly the minimum', 135_000, 135_000, 'PHP', 'monthly', 'WITHIN'],
    ['monthly dollars', 1800, 2150, 'USD', 'monthly', 'BELOW'], ['yearly dollars', 30_000, 36_000, 'USD', 'annual', 'WITHIN'], ['hourly dollars', 6, 65, 'USD', 'hourly', 'PARTLY'], ['euros', 2100, 2400, 'EUR', 'monthly', 'WITHIN']
  ])('%s', (_name, min, max, currency, period, status) => { expect(compare(min, max, currency, period).status).toBe(status); });
  it.each<[number, number, string, string]>([[1000, 1000, 'USD', 'annual'], [70_000, 100_000, 'PHP', 'annual'], [90_000, 120_000, 'USD', 'hourly']])('does not trust %i to %i %s %s', (min, max, currency, period) => {
    expect(compare(min, max, currency, period)).toMatchObject({ status: 'UNCLEAR', monthly: null });
  });
  it('does not compare without an exchange rate, but still handles pesos', () => {
    expect(comparePay(makePay(2000, 3000, 'USD', 'month')!, null, target).status).toBe('UNCLEAR');
    expect(comparePay(makePay(140_000, 150_000, 'PHP', 'month')!, null, target).status).toBe('WITHIN');
    expect(comparePay(null, rates, target).status).toBe('NOT_STATED');
  });
  it('describes pay in one line', () => {
    const say = (...args: Parameters<typeof makePay>) => { const pay = makePay(...args)!; return describePay(pay, comparePay(pay, rates, target)); };
    expect(say(10, 20, 'USD', 'hour')).toBe('USD 10 to 20 an hour, about ₱104K to ₱208K a month if full-time. Top end reaches your target');
    expect(say(90_000, 140_000, 'PHP', 'month')).toBe('₱90,000 to 140,000 a month. Top end reaches your target');
    expect(describePay(null, comparePay(null, rates, target))).toBe('Not stated');
  });
});

describe('makePay', () => {
  it('needs every part, and accepts a single figure', () => {
    expect(makePay(null, null, 'USD', 'annual')).toBeUndefined();
    expect(makePay(5, 6, null, 'hourly')).toBeUndefined();
    expect(makePay(5, 6, 'USD', 'per-project')).toBeUndefined();
    expect(makePay(0, 90, 'USD', 'per-hour-wage')).toEqual({ min: 90, max: 90, currency: 'USD', period: 'HOUR' });
  });
});

describe('findPay', () => {
  it.each<[string, [number, number, string, string]]>([
    ['Starting compensation: $950 – $1,100 USD/month , depending on experience', [950, 1100, 'USD', 'MONTH']], ['Salary : Starts at PHP 50,000 per month', [50_000, 50_000, 'PHP', 'MONTH']],
    ['We offer a pay range of $6-to- $65 per hour', [6, 65, 'USD', 'HOUR']], ['Monthly Rate : $1800-2150 Availability', [1800, 2150, 'USD', 'MONTH']], ['Compensation: $90/hour', [90, 90, 'USD', 'HOUR']],
    ['The annual gross base salary range for this position is €48,800 - €61,000 plus variable', [48_800, 61_000, 'EUR', 'YEAR']],
    ['Salary: ₱80,000 to ₱120,000 monthly', [80_000, 120_000, 'PHP', 'MONTH']], ['The base salary is $150-200k per year', [150_000, 200_000, 'USD', 'YEAR']], ['salary A$90,000 - A$110,000 per annum', [90_000, 110_000, 'AUD', 'YEAR']], ['Annual salary range $120,000—$150,000 USD', [120_000, 150_000, 'USD', 'YEAR']]
  ])('reads "%s"', (text, [min, max, currency, period]) => { expect(findPay(text)).toEqual({ min, max, currency, period }); });
  it.each(['backed by $400 million in funding this year', 'Monthly Stipend: USD $150 per month', 'learning budget of 2,000USD per annum', '₱3,600 monthly de minimis non-taxable allowance', 'Salary for work amounting to 130,000 – 150,000 PHP', '40 hours per month', 'process $5 billion a year', 'Salary: $5,000 per month for our Australian office', '7 to 10 years a month of leave', 'Salary is competitive'])('ignores "%s"', text => {
    expect(findPay(text)).toBeUndefined();
  });
});

it('accepts only usable exchange rates', () => {
  expect(RatesResponse.safeParse({ date: '2026-12-21', rates: { PHP: 64.279, EUR: 0.93 } }).success).toBe(true);
  for (const bad of [{ date: '2026-12-21', rates: { EUR: 0.9 } }, { date: '2026-12-21', rates: { PHP: 0 } }, { error: 'x' }]) expect(RatesResponse.safeParse(bad).success).toBe(false);
});
