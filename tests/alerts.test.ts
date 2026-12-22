import { describe, expect, it } from 'vitest';
import { alreadySent, digestKey, groupDuplicates } from '../src/lib/alerts';
import { renderDigest } from '../src/lib/email';
import type { AlertJob } from '../src/lib/email';
import { loadProfile } from '../src/lib/profile';
import { scoreDeterministically } from '../src/lib/scoring';

const alert = (over: Partial<AlertJob> = {}): AlertJob => {
  const job = { id: '1', title: 'QA Engineer', company: 'Binance', source: 'lever', location: 'Remote', employmentType: 'Contractor', canonicalUrl: 'https://jobs.lever.co/binance/1', applyUrl: null, publishedAt: null, discoveredAt: new Date('2026-12-22T04:00:00Z'), ...over };
  return { ...job, matchReasons: scoreDeterministically({ source: job.source, url: job.canonicalUrl, title: job.title, company: job.company, location: 'Remote', description: 'Cypress' }, loadProfile()) };
};
const onHimalayas = alert({ id: '2', company: 'binance', source: 'himalayas', applyUrl: 'https://himalayas.app/x?utm_source=api' });

describe('duplicates', () => {
  it('groups one job across sources, but not two openings on the same source', () => {
    expect(groupDuplicates([alert(), onHimalayas, alert({ id: '3' })]).map(g => g.map(j => j.id))).toEqual([['1', '2'], ['3']]);
  });
  it('recognizes a job already emailed from another source only', () => {
    expect(alreadySent(onHimalayas, [alert()])).toBe(true);
    expect(alreadySent(alert({ id: '3' }), [alert()])).toBe(false);
  });
  it('gives the same key for the same jobs in any order', () => {
    expect(digestKey([{ id: 'a' }, { id: 'b' }])).toBe(digestKey([{ id: 'b' }, { id: 'a' }]));
    expect(digestKey([{ id: 'a' }])).not.toBe(digestKey([{ id: 'b' }]));
  });
});

describe('alert email', () => {
  it('puts every job in one email, linking each source with its exact apply link', () => {
    const { subject, html, text } = renderDigest([[alert(), onHimalayas], [alert({ id: '3', title: 'SDET' })]]);
    expect(subject).toBe('[JobRadar] 2 new matches, top: QA Engineer at Binance');
    for (const body of [html, text]) {
      expect(body).toContain('https://jobs.lever.co/binance/1');
      expect(body).toContain('https://himalayas.app/x?utm_source=api');
      expect(body).toContain('SDET');
    }
    expect(text).toContain('Employer based in: Not stated');
  });
  it('escapes listing text and keeps the subject on one line', () => {
    const { subject, html } = renderDigest([[alert({ title: 'QA <script>alert(1)</script>\nBcc: x' })]]);
    expect(html).not.toContain('<script>');
    expect(subject).not.toContain('\n');
    expect(subject.startsWith('[JobRadar] ')).toBe(true);
  });
});
