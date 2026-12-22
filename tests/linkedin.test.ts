import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadProfile } from '../src/lib/profile';
import { fetchLinkedInAlerts, isRealAlert, parseAlertHtml, parseAlertText } from '../src/lib/providers/linkedin';
import { scoreDeterministically } from '../src/lib/scoring';

const LINK = 'https://www.linkedin.com/comm/jobs/view/4503679081/?trackingId=abc&otpToken=SECRET';
const TEXT = `Your job alert for qa automation in Philippines
2 new jobs match your preferences.

Quality Assurance Automation Engineer
Tidewrk
Quezon City (Remote)

This company is actively hiring
Apply with resume & profile
View job: ${LINK}

---------------------------------------------------------

Senior SDET
Acme, Inc.
Philippines (Remote)
3 connections
View job: https://www.linkedin.com/comm/jobs/view/4500000002/?x=1

---------------------------------------------------------

See all jobs on LinkedIn: https://www.linkedin.com/comm/jobs/search?keywords=qa
`;
const HTML = `<html><head><style>a{}</style></head><body><a href="${LINK}"><img src="x"></a><table><tr><td><a href="${LINK}">Quality Assurance Automation Engineer</a><p>Tidewrk &middot; Quezon City (Remote)</p><p>Easy Apply</p></td></tr></table><a href="https://www.linkedin.com/comm/jobs/view/4500000002/">QA &amp; Test Lead</a><p>Acme · Manila</p></body></html>`;

describe('reading alerts', () => {
  it('reads title, company and location from the text version', () => {
    expect(parseAlertText(TEXT)).toEqual([
      { id: '4503679081', title: 'Quality Assurance Automation Engineer', company: 'Tidewrk', location: 'Quezon City (Remote)' },
      { id: '4500000002', title: 'Senior SDET', company: 'Acme, Inc.', location: 'Philippines (Remote)' }
    ]);
    expect(parseAlertText(TEXT.replace(/\n/g, '\r\n'))).toHaveLength(2);
  });
  it('falls back to the HTML version', () => {
    expect(parseAlertHtml(HTML)).toEqual([
      { id: '4503679081', title: 'Quality Assurance Automation Engineer', company: 'Tidewrk', location: 'Quezon City (Remote)' }, { id: '4500000002', title: 'QA & Test Lead', company: 'Acme', location: 'Manila' }
    ]);
  });
  it('invents nothing from other text', () => {
    for (const text of ['', 'Hello', `View job: ${LINK}`, `Title only\nView job: ${LINK}`]) expect(parseAlertText(text)).toEqual([]);
  });
  it('accepts only genuine LinkedIn alert emails', () => {
    const from = 'LinkedIn Job Alerts <jobalerts-noreply@linkedin.com>';
    expect(isRealAlert({ from })).toBe(true);
    expect(isRealAlert({ from, authentication: { dkim: 'pass', spf: 'fail' } })).toBe(true);
    expect(isRealAlert({ from, authentication: { dkim: 'fail', dmarc: null } })).toBe(false);
    for (const other of ['jobalerts-noreply@linkedin.com.evil.test', 'jobalerts-noreply@linkedin.com <a@evil.test>', 'forwarding-noreply@google.com', 'messages-noreply@linkedin.com']) expect(isRealAlert({ from: other })).toBe(false);
  });
});

describe('fetchLinkedInAlerts', () => {
  beforeEach(() => vi.stubEnv('RESEND_INBOUND_API_KEY', 're_test'));
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
  const alert = { id: 'a', from: 'LinkedIn Job Alerts <jobalerts-noreply@linkedin.com>', created_at: '2026-12-22T00:00:00Z', subject: 's' };
  const stub = (emails: object[], text: string) => {
    const calls: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string) => { calls.push(url); return new Response(JSON.stringify(/receiving\/\w/.test(url) ? { ...alert, text, html: null } : { object: 'list', has_more: false, data: emails })); }));
    return calls;
  };
  it('returns clean jobs without the sign-in tokens in LinkedIn links', async () => {
    stub([alert], TEXT);
    const { jobs, complete } = await fetchLinkedInAlerts(new Date('2026-12-21T00:00:00Z'));
    expect(complete).toBe(false);
    expect(jobs[0]).toMatchObject({ url: 'https://www.linkedin.com/jobs/view/4503679081/', workplaceType: 'remote', description: '', expiresAt: new Date('2027-01-05T00:00:00Z') });
    expect(JSON.stringify(jobs)).not.toContain('SECRET');
  });
  it('never opens other emails', async () => {
    const calls = stub([{ ...alert, from: 'friend@example.com' }], TEXT);
    expect((await fetchLinkedInAlerts()).jobs).toEqual([]);
    expect(calls).toHaveLength(1);
  });
  it('says so when no alert can be read', async () => {
    stub([alert], 'A new layout');
    await expect(fetchLinkedInAlerts()).rejects.toThrow('could not be read');
  });
});

describe('scoring without a description', () => {
  const score = (title: string, location: string, workplaceType?: string) => scoreDeterministically({ source: 'linkedin', url: 'https://x.test', title, company: 'X', location, workplaceType, description: '' }, loadProfile());
  it('keeps a promising job, but says what is unknown', () => {
    const result = score('Quality Assurance Automation Engineer', 'Quezon City (Remote)', 'remote');
    expect(result.score).toBeGreaterThanOrEqual(70);
    expect(result.score).toBeLessThan(85);
    expect(result).toMatchObject({ limited: true, shifts: [], skillsFound: [] });
    expect(result.concerns.join()).toContain('Open the listing');
  });
  it('still applies every rule the title and location can answer', () => {
    for (const [title, location, type] of [['QA Engineer', 'Makati (On-site)', 'on-site'], ['QA Engineer', 'Manila (Hybrid)', 'hybrid'], ['QA Engineer', 'Manila', undefined], ['QA Engineer', 'United States (Remote)', 'remote'], ['QA Lead', 'Philippines (Remote)', 'remote'], ['Sales Manager', 'Philippines (Remote)', 'remote']] as const) expect(score(title, location, type).score).toBeLessThan(70);
  });
});
