import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchBoard } from '../src/lib/providers';

const respond = (body: unknown, status = 200) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status })));
afterEach(() => vi.unstubAllGlobals());

describe('fetchBoard', () => {
  const greenhouseJob = { id: 7, absolute_url: 'https://example.com/careers?gh_jid=7', title: 'QA Engineer', location: { name: 'Remote' }, updated_at: '2026-12-11T10:00:00-05:00', content: '&lt;p&gt;API &amp;amp; SQL&lt;/p&gt;&lt;ul&gt;&lt;li&gt;Playwright&lt;/li&gt;&lt;/ul&gt;' };

  it('decodes and strips entity-escaped Greenhouse HTML', async () => {
    respond({ jobs: [greenhouseJob] });
    const { jobs: [job] } = await fetchBoard({ provider: 'greenhouse', board: 'x' });
    expect(job.description).toBe('API & SQL Playwright');
  });
  it('uses first_published and never relabels updated_at as publication time', async () => {
    respond({ jobs: [greenhouseJob, { ...greenhouseJob, first_published: '2026-12-01T00:00:00Z' }] });
    const { jobs: [without, withDate] } = await fetchBoard({ provider: 'greenhouse', board: 'x' });
    expect(without.publishedAt).toBeUndefined();
    expect(withDate.publishedAt?.toISOString()).toBe('2026-12-01T00:00:00.000Z');
  });
  it('normalizes Lever postings including list headings', async () => {
    respond([{ id: 'a', hostedUrl: 'https://jobs.lever.co/x/a', applyUrl: 'https://jobs.lever.co/x/a/apply', text: 'SDET', categories: { location: 'Manila', commitment: 'Contract' }, workplaceType: 'remote', description: '<div>Intro</div>', lists: [{ text: 'Requirements', content: '<li>Cypress</li>' }], additional: '' }]);
    const { jobs: [job] } = await fetchBoard({ provider: 'lever', board: 'x' });
    expect(job).toMatchObject({ title: 'SDET', location: 'Manila', employmentType: 'Contract', workplaceType: 'remote', description: 'Intro Requirements Cypress', url: 'https://jobs.lever.co/x/a', applyUrl: 'https://jobs.lever.co/x/a/apply', applyMethod: 'EMPLOYER_SITE' });
  });
  it('skips unlisted Ashby jobs', async () => {
    const base = { applyUrl: 'https://jobs.ashbyhq.com/x/1/application', title: 'QA', descriptionHtml: '<p>Hi</p>' };
    respond({ jobs: [{ ...base, id: '1', isListed: true }, { ...base, id: '2', isListed: false }] });
    expect((await fetchBoard({ provider: 'ashby', board: 'x' })).jobs.map(j => j.sourceJobId)).toEqual(['1']);
  });
  it('carries every country a listing names, so eligibility can be judged', async () => {
    respond({ jobs: [{ id: '1', applyUrl: 'https://jobs.ashbyhq.com/x/1/application', title: 'QA', location: 'Berlin', address: { postalAddress: { addressCountry: 'Germany' } }, secondaryLocations: [{ location: 'Philippines' }] }] });
    expect((await fetchBoard({ provider: 'ashby', board: 'x' })).jobs[0]).toMatchObject({ location: 'Berlin, Germany', locations: ['Philippines'] });
    respond([{ id: 'a', applyUrl: 'https://jobs.lever.co/x/a/apply', text: 'QA', country: 'US', categories: { location: 'Remote', allLocations: ['Remote'] } }]);
    expect((await fetchBoard({ provider: 'lever', board: 'x' })).jobs[0].location).toBe('Remote, United States');
  });
  it('keeps valid listings when another is malformed, and reports the gap', async () => {
    respond({ jobs: [greenhouseJob, { id: 'bad' }, { ...greenhouseJob, absolute_url: 'javascript:alert(1)' }] });
    expect(await fetchBoard({ provider: 'greenhouse', board: 'x' })).toMatchObject({ jobs: [{ sourceJobId: '7' }], complete: false, invalid: 2 });
  });
  it('fails loudly when the whole format changed', async () => {
    respond({ jobs: [{ name: 'renamed field' }] });
    await expect(fetchBoard({ provider: 'greenhouse', board: 'x' })).rejects.toThrow('expected format');
  });

  describe('Himalayas', () => {
    const listing = { guid: 'https://himalayas.app/companies/x/jobs/qa', applicationLink: 'https://himalayas.app/companies/x/jobs/qa?utm_source=api', title: 'QA Engineer', companyName: 'X', employmentType: 'Contractor', locationRestrictions: ['Philippines'], timezoneRestrictions: [8], description: '<p>Hi</p>', pubDate: 1796316615, expiryDate: 1801500615 };
    const pages = (...all: unknown[][]) => vi.stubGlobal('fetch', vi.fn(async (url: string) => new Response(JSON.stringify({ jobs: all[Number(new URL(url).searchParams.get('page')) - 1] ?? [] }))));

    it('reads every page and keeps the required apply link unchanged', async () => {
      pages([listing], [{ ...listing, guid: `${listing.guid}-2`, locationRestrictions: [], timezoneRestrictions: [] }]);
      const { jobs, complete } = await fetchBoard({ provider: 'himalayas', board: 'qa' });
      expect(complete).toBe(true);
      expect(jobs[0]).toMatchObject({ location: 'Philippines', listingUrl: listing.applicationLink, applyMethod: 'UNKNOWN', employmentType: 'Contractor', expiresAt: new Date(1801500615000) });
      expect(jobs[0].publishedAt).toBeUndefined();
      expect(jobs[1].location).toBe('Worldwide');
    });
    it('judges listings without a country limit by time zone', async () => {
      pages([{ ...listing, locationRestrictions: [], timezoneRestrictions: [7, 8] }, { ...listing, locationRestrictions: [], timezoneRestrictions: [-5] }]);
      expect((await fetchBoard({ provider: 'himalayas', board: 'qa' })).jobs.map(j => j.location)).toEqual(['Worldwide (UTC+8 accepted)', 'Remote']);
    });
    it('is incomplete when it stops at the page limit', async () => {
      pages(...Array.from({ length: 9 }, (_, i) => [{ ...listing, guid: `${listing.guid}-${i}` }]));
      expect(await fetchBoard({ provider: 'himalayas', board: 'qa' })).toMatchObject({ complete: false, jobs: { length: 5 } });
    });
  });
  it('handles empty boards and rejects HTTP errors', async () => {
    respond({ jobs: [] });
    expect(await fetchBoard({ provider: 'greenhouse', board: 'x' })).toEqual({ jobs: [], complete: true, invalid: 0 });
    respond({}, 404);
    await expect(fetchBoard({ provider: 'greenhouse', board: 'x' })).rejects.toThrow('404');
  });
});
