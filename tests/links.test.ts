import { describe, expect, it } from 'vitest';
import { digestKey, renderDigest } from '../src/lib/email';
import type { AlertJob } from '../src/lib/email';
import { findDuplicate } from '../src/lib/ingest';
import type { Candidate } from '../src/lib/ingest';
import { jobLinks } from '../src/lib/links';
import type { Listing } from '../src/lib/links';
import { loadProfile } from '../src/lib/profile';
import { scoreDeterministically } from '../src/lib/scoring';

const lever: Listing = { listingUrl: 'https://jobs.lever.co/x/1', applyUrl: 'https://jobs.lever.co/x/1/apply', applyMethod: 'EMPLOYER_SITE', expiresAt: null, closedAt: null, source: { provider: 'lever' } };
const himalayas: Listing = { listingUrl: 'https://himalayas.app/x?utm_source=api', applyUrl: null, applyMethod: 'UNKNOWN', expiresAt: null, closedAt: null, source: { provider: 'himalayas' } };
const greenhouse: Listing = { listingUrl: 'https://job-boards.greenhouse.io/x/jobs/1', applyUrl: null, applyMethod: 'EMPLOYER_SITE', expiresAt: null, closedAt: null, source: { provider: 'greenhouse' } };
const base = { canonicalUrl: 'https://example.com/1', applyUrl: null, source: 'lever' };

describe('job links', () => {
  it('puts the application link first and keeps every listing', () => {
    expect(jobLinks({ ...base, listings: [himalayas, lever] })).toEqual([
      { label: 'Apply (Lever)', url: lever.applyUrl },
      { label: 'View on Himalayas (see listing for how to apply)', url: himalayas.listingUrl },
      { label: 'View on Lever', url: lever.listingUrl }
    ]);
  });
  it('never presents an unknown application route as an application link', () => {
    expect(jobLinks({ ...base, listings: [himalayas] }).some(l => l.label.startsWith('Apply'))).toBe(false);
    expect(jobLinks({ ...base, listings: [greenhouse] })).toEqual([{ label: 'View and apply on Greenhouse', url: greenhouse.listingUrl }]);
  });
  it('shows one link when several searches found the same listing, and hides expired ones', () => {
    expect(jobLinks({ ...base, listings: [himalayas, himalayas] })).toHaveLength(1);
    expect(jobLinks({ ...base, listings: [{ ...himalayas, expiresAt: new Date(0) }, greenhouse] })).toHaveLength(1);
    expect(jobLinks({ ...base, listings: [{ ...himalayas, closedAt: new Date() }, greenhouse] })).toHaveLength(1);
  });
  it('falls back to the stored link for jobs saved before listings existed', () => {
    expect(jobLinks({ ...base, listings: [] })).toEqual([{ label: 'View on Lever', url: base.canonicalUrl }]);
  });
});

describe('findDuplicate', () => {
  const candidate = (over: Partial<Candidate> = {}): Candidate => ({ id: 'a', title: 'QA Engineer', company: 'Clipboard Health', source: 'lever', firstSeenAt: new Date(1000), providers: ['lever'], ...over });
  const job = { title: 'QA engineer', company: 'clipboardhealth' };

  it('matches company and title across sites, ignoring case and spacing', () => {
    expect(findDuplicate(job, 'himalayas', [candidate()])?.id).toBe('a');
    expect(findDuplicate({ ...job, title: 'Senior QA Engineer' }, 'himalayas', [candidate()])).toBeUndefined();
  });
  it('never merges two listings from the same site', () => {
    expect(findDuplicate(job, 'lever', [candidate()])).toBeUndefined();
    expect(findDuplicate(job, 'himalayas', [candidate({ providers: ['lever', 'himalayas'] })])).toBeUndefined();
  });
  it('keeps the older of two stored duplicates, whichever is checked first', () => {
    const older = candidate(), newer = candidate({ id: 'b', source: 'himalayas', providers: [], firstSeenAt: new Date(2000) });
    expect(findDuplicate(job, 'himalayas', [older, newer], newer)?.id).toBe('a');
    expect(findDuplicate(job, 'lever', [older, newer], older)).toBeUndefined();
  });
});

describe('alert email', () => {
  const alert = (over: Partial<AlertJob> = {}): AlertJob => {
    const job = { ...base, id: '1', title: 'QA Engineer', company: 'Binance', location: 'Remote', employmentType: 'Contractor', salaryMin: 1800, salaryMax: 2150, salaryCurrency: 'USD', salaryPeriod: 'MONTH', publishedAt: null, discoveredAt: new Date('2026-12-22T04:00:00Z'), listings: [lever, himalayas], ...over };
    return { ...job, matchReasons: scoreDeterministically({ source: job.source, url: job.canonicalUrl, title: job.title, company: job.company, location: 'Remote', description: 'Cypress' }, loadProfile()) };
  };
  it('puts every job in one email with exact links', () => {
    const { subject, html, text } = renderDigest([alert(), alert({ id: '3', title: 'SDET' })], { USD: 1, PHP: 60 }, loadProfile());
    expect(subject).toBe('[JobRadar] 2 new matches, top: QA Engineer at Binance');
    for (const body of [html, text]) for (const part of [lever.applyUrl!, lever.listingUrl, himalayas.listingUrl, 'SDET']) expect(body).toContain(part);
    expect(text).toContain('Employer based in: Not stated');
    expect(text).toContain('Pay: USD 1,800 to 2,150 a month, about ₱108K to ₱129K a month. Below your target');
  });
  it('escapes listing text and keeps the subject on one line', () => {
    const { subject, html } = renderDigest([alert({ title: 'QA <script>alert(1)</script>\nBcc: x' })], null, loadProfile());
    expect(html).not.toContain('<script>');
    expect(subject).not.toContain('\n');
    expect(subject.startsWith('[JobRadar] ')).toBe(true);
  });
  it('gives the same key for the same jobs in any order', () => {
    expect(digestKey([{ id: 'a' }, { id: 'b' }])).toBe(digestKey([{ id: 'b' }, { id: 'a' }]));
    expect(digestKey([{ id: 'a' }])).not.toBe(digestKey([{ id: 'b' }]));
  });
});
