import { afterEach, describe, expect, it, vi } from 'vitest';
import { lookUpHimalayas } from '../src/lib/closing';
import { filledRings, initials, isClosed, jobFilter, parseSearch, searchHref } from '../src/lib/display';

describe('dashboard helpers', () => {
  it('fills rings by score', () => { expect([0, 55, 65, 90, 100].map(filledRings)).toEqual([0, 2, 3, 4, 5]); });
  it('makes initials for any company name', () => { expect(['Banco Plata, S.A.', 'Binance', '🥥', 'X'].map(initials)).toEqual(['BP', 'BI', '?', 'X']); });
  it('ignores invalid URL parameters', () => {
    expect(parseSearch({ view: 'constructor', page: '-3', q: ['a', 'b'], contract: 'yes', shift: 'toString' })).toEqual({ view: 'matches', q: 'a', contract: false, shift: 'any', status: null, page: 1 });
  });
  it('keeps the search when switching lists, and returns to page 1', () => {
    expect(searchHref({ view: 'matches', q: 'qa & test', contract: true, shift: 'mid', status: null, page: 3 }, { view: 'all' })).toBe('/?view=all&q=qa+%26+test&contract=1&shift=mid');
    expect(searchHref({ view: 'all', q: '', contract: false, shift: 'any', status: null, page: 1 }, { view: 'matches' })).toBe('/');
  });
  it('hides closed and expired jobs everywhere except My jobs', () => {
    const now = new Date(), base = { q: '', contract: false, shift: 'any', status: null } as const;
    const open = [{ isActive: true }, { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] }];
    for (const view of ['matches', 'check', 'all'] as const) expect(jobFilter({ ...base, view }, now).AND).toEqual(expect.arrayContaining(open));
    expect(jobFilter({ ...base, view: 'mine' }, now).AND).toEqual([{ applicationStatus: { not: null, notIn: ['NOT_INTERESTED'] } }]);
    expect(jobFilter({ ...base, view: 'mine', status: 'NOT_INTERESTED' }, now).AND).toEqual([{ applicationStatus: { equals: 'NOT_INTERESTED' } }]);
  });
  it('drops jobs you have dealt with from Matches and Worth checking', () => {
    const base = { q: '', contract: false, shift: 'any', status: null } as const;
    for (const view of ['matches', 'check'] as const) expect(jobFilter({ ...base, view }, new Date()).AND).toEqual(expect.arrayContaining([{ applicationStatus: null }]));
  });
  it('accepts only known statuses, and keeps them to My jobs', () => {
    expect(parseSearch({ status: 'toString' }).status).toBeNull();
    const mine = parseSearch({ view: 'mine', status: 'APPLIED' });
    expect(searchHref(mine, {})).toBe('/?view=mine&status=APPLIED');
    expect(searchHref(mine, { view: 'all' })).toBe('/?view=all');
  });
  it('knows when a tracked job has closed', () => {
    expect(isClosed({ isActive: false, expiresAt: null })).toBe(true);
    expect(isClosed({ isActive: true, expiresAt: new Date(0) })).toBe(true);
    expect(isClosed({ isActive: true, expiresAt: null })).toBe(false);
  });
});

describe('lookUpHimalayas', () => {
  afterEach(() => vi.unstubAllGlobals());
  const id = 'https://himalayas.app/companies/x/jobs/qa';
  it.each([[200, 'open'], [410, 'closed'], [404, 'closed'], [500, 'unknown'], [429, 'unknown']])('reads %i as %s', async (status, expected) => {
    const fetch = vi.fn(async () => new Response('{}', { status }));
    vi.stubGlobal('fetch', fetch);
    expect(await lookUpHimalayas(id)).toBe(expected);
    expect(fetch).toHaveBeenCalledWith('https://himalayas.app/jobs/api/companies/x/jobs/qa', expect.anything());
  });
  it('never fetches an address that is not a Himalayas job', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    for (const bad of ['https://evil.test/companies/x/jobs/qa', 'https://himalayas.app/companies/../../x', '123']) expect(await lookUpHimalayas(bad)).toBe('unknown');
    expect(fetch).not.toHaveBeenCalled();
  });
});
