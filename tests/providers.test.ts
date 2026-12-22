import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchBoard } from '../src/lib/providers';

const respond = (body: unknown, status = 200) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status })));
afterEach(() => vi.unstubAllGlobals());

describe('fetchBoard', () => {
  const greenhouseJob = { id: 7, absolute_url: 'https://example.com/careers?gh_jid=7', title: 'QA Engineer', location: { name: 'Remote' }, updated_at: '2026-12-11T10:00:00-05:00', content: '&lt;p&gt;API &amp;amp; SQL&lt;/p&gt;&lt;ul&gt;&lt;li&gt;Playwright&lt;/li&gt;&lt;/ul&gt;' };

  it('decodes and strips entity-escaped Greenhouse HTML', async () => {
    respond({ jobs: [greenhouseJob] });
    const [job] = await fetchBoard({ provider: 'greenhouse', board: 'x' });
    expect(job.description).toBe('API & SQL Playwright');
  });
  it('uses first_published and never relabels updated_at as publication time', async () => {
    respond({ jobs: [greenhouseJob, { ...greenhouseJob, first_published: '2026-12-01T00:00:00Z' }] });
    const [without, withDate] = await fetchBoard({ provider: 'greenhouse', board: 'x' });
    expect(without.publishedAt).toBeUndefined();
    expect(withDate.publishedAt?.toISOString()).toBe('2026-12-01T00:00:00.000Z');
  });
  it('normalizes Lever postings including list headings', async () => {
    respond([{ id: 'a', hostedUrl: 'https://jobs.lever.co/x/a', applyUrl: 'https://jobs.lever.co/x/a/apply', text: 'SDET', categories: { location: 'Manila', commitment: 'Contract' }, workplaceType: 'remote', description: '<div>Intro</div>', lists: [{ text: 'Requirements', content: '<li>Cypress</li>' }], additional: '' }]);
    const [job] = await fetchBoard({ provider: 'lever', board: 'x' });
    expect(job).toMatchObject({ title: 'SDET', location: 'Manila', employmentType: 'Contract', workplaceType: 'remote', description: 'Intro Requirements Cypress' });
  });
  it('skips unlisted Ashby jobs', async () => {
    const base = { applyUrl: 'https://jobs.ashbyhq.com/x/1/application', title: 'QA', descriptionHtml: '<p>Hi</p>' };
    respond({ jobs: [{ ...base, id: '1', isListed: true }, { ...base, id: '2', isListed: false }] });
    expect((await fetchBoard({ provider: 'ashby', board: 'x' })).map(j => j.sourceJobId)).toEqual(['1']);
  });
  it('carries every country a listing names, so eligibility can be judged', async () => {
    respond({ jobs: [{ id: '1', applyUrl: 'https://jobs.ashbyhq.com/x/1/application', title: 'QA', location: 'Berlin', address: { postalAddress: { addressCountry: 'Germany' } }, secondaryLocations: [{ location: 'Philippines' }] }] });
    expect((await fetchBoard({ provider: 'ashby', board: 'x' }))[0]).toMatchObject({ location: 'Berlin, Germany', locations: ['Philippines'] });
    respond([{ id: 'a', applyUrl: 'https://jobs.lever.co/x/a/apply', text: 'QA', country: 'US', categories: { location: 'Remote', allLocations: ['Remote'] } }]);
    expect((await fetchBoard({ provider: 'lever', board: 'x' }))[0].location).toBe('Remote, United States');
  });
  it('handles empty boards and rejects HTTP errors', async () => {
    respond({ jobs: [] });
    expect(await fetchBoard({ provider: 'greenhouse', board: 'x' })).toEqual([]);
    respond({}, 404);
    await expect(fetchBoard({ provider: 'greenhouse', board: 'x' })).rejects.toThrow('404');
  });
});
