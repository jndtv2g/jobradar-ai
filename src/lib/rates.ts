import { prisma } from './prisma';
import { getJson } from './http';
import { RatesResponse } from './pay';
import type { Rates } from './pay';

/** European Central Bank reference rates, published each working day. Free, no key. */
const RATES_URL = 'https://api.frankfurter.dev/v1/latest?base=USD';
const REFRESH_MS = 20 * 3_600_000;
const RATES_ID = 1;

/** Updates the rates about once a day. A failure only means yesterday's rates are used. */
export async function refreshRates(now: Date) {
  try {
    const saved = await prisma.exchangeRates.findUnique({ where: { id: RATES_ID }, select: { fetchedAt: true } });
    if (saved && now.getTime() - saved.fetchedAt.getTime() < REFRESH_MS) return;
    const { date, rates } = RatesResponse.parse(await getJson(RATES_URL));
    const data = { rates: { ...rates, USD: 1 }, date: new Date(date), fetchedAt: now };
    await prisma.exchangeRates.upsert({ where: { id: RATES_ID }, create: { id: RATES_ID, ...data }, update: data });
  } catch (error) { console.warn('Exchange rates not updated:', error instanceof Error ? error.message : error); }
}

export async function loadRates(): Promise<{ rates: Rates; date: Date } | null> {
  const saved = await prisma.exchangeRates.findUnique({ where: { id: RATES_ID } });
  return saved && { rates: saved.rates as Rates, date: saved.date };
}
