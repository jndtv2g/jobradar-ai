import { describe, expect, it } from 'vitest';
import { filledRings, initials, jobFilter, parseSearch, searchHref } from '../src/lib/display';

describe('dashboard helpers', () => {
  it('fills rings by score', () => { expect([0, 55, 65, 90, 100].map(filledRings)).toEqual([0, 2, 3, 4, 5]); });
  it('makes initials for any company name', () => { expect(['Banco Plata, S.A.', 'Binance', '🥥', 'X'].map(initials)).toEqual(['BP', 'BI', '?', 'X']); });
  it('ignores invalid URL parameters', () => {
    expect(parseSearch({ view: 'constructor', page: '-3', q: ['a', 'b'], contract: 'yes', shift: 'toString' })).toEqual({ view: 'matches', q: 'a', contract: false, shift: 'any', page: 1 });
  });
  it('keeps the search when switching lists, and returns to page 1', () => {
    expect(searchHref({ view: 'matches', q: 'qa & test', contract: true, shift: 'mid', page: 3 }, { view: 'all' })).toBe('/?view=all&q=qa+%26+test&contract=1&shift=mid');
    expect(searchHref({ view: 'all', q: '', contract: false, shift: 'any', page: 1 }, { view: 'matches' })).toBe('/');
  });
  it('always hides inactive and expired jobs', () => {
    const now = new Date();
    for (const view of ['matches', 'check', 'all'] as const) expect(jobFilter({ view, q: '', contract: false, shift: 'any' }, now)).toMatchObject({ isActive: true, AND: expect.arrayContaining([{ OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] }]) });
  });
});
