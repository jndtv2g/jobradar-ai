import { createHash } from 'node:crypto';
import type { Job } from '../generated/prisma/client';
import { Resend } from 'resend';
import { jobLinks } from './links';
import type { Listing } from './links';
import { comparePay, describePay, payOf } from './pay';
import type { Rates, Target } from './pay';
import { shiftLabel } from './display';
import { sourceName } from './sources';
import type { MatchResult } from './types';

export type AlertJob = Pick<Job, 'id' | 'title' | 'company' | 'location' | 'employmentType' | 'canonicalUrl' | 'applyUrl' | 'source' | 'publishedAt' | 'discoveredAt' | 'matchReasons' | 'salaryMin' | 'salaryMax' | 'salaryCurrency' | 'salaryPeriod'> & { listings: Listing[] };

/** The same set of jobs always gives the same key, so Resend drops a repeat after a crash. */
export const digestKey = (jobs: Pick<Job, 'id'>[]) => `jobradar-${createHash('sha256').update(jobs.map(j => j.id).sort().join()).digest('hex')}`;

const safe = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const manila = (date: Date) => date.toLocaleString('en-PH', { timeZone: 'Asia/Manila', dateStyle: 'medium', timeStyle: 'short' });
const matchOf = (job: AlertJob) => job.matchReasons as unknown as MatchResult;

function facts(job: AlertJob, rates: Rates | null, target: Target): [string, string][] {
  const { eligibility, employer, schedule } = matchOf(job);
  return [
    ['Location', job.location ?? 'Not stated'],
    ['Employment', job.employmentType ?? 'Not stated'],
    ['Pay', describePay(payOf(job), comparePay(payOf(job), rates, target))],
    ['Shift in PH time', schedule?.hours ? `${shiftLabel(matchOf(job))}, ${schedule.hours}` : shiftLabel(matchOf(job))],
    ['Employer based in', employer ? `${employer.country} ("${employer.evidence}")` : 'Not stated'],
    ['Open to the Philippines', `${{ ELIGIBLE: 'Yes', UNKNOWN: 'Unconfirmed', INELIGIBLE: 'No' }[eligibility.status]}. ${eligibility.reason}${eligibility.evidence ? ` ("${eligibility.evidence}")` : ''}`],
    ['Found', `${manila(job.discoveredAt)} PHT`],
    ...(job.publishedAt ? [['Published', `${manila(job.publishedAt)} PHT, according to ${sourceName(job.source)}`] as [string, string]] : [])
  ];
}

/** One email for a whole scan, with every known link for each job. */
export function renderDigest(jobs: AlertJob[], rates: Rates | null, target: Target) {
  const [top] = jobs, count = jobs.length;
  // The fixed prefix lets one mail filter catch every alert.
  const subject = (count === 1 ? `[JobRadar] ${matchOf(top).score}/100: ${top.title} at ${top.company}` : `[JobRadar] ${count} new matches, top: ${top.title} at ${top.company}`).replace(/\s+/g, ' ');
  const html = jobs.map(job => {
    const match = matchOf(job);
    const list = (title: string, items: string[]) => (items.length ? `<p style="margin:12px 0 4px"><strong>${title}</strong></p><ul style="margin:0;padding-left:20px">${items.map(i => `<li>${safe(i)}</li>`).join('')}</ul>` : '');
    return `<div style="border:1px solid #ddd;border-radius:8px;padding:16px;margin:0 0 16px"><h2 style="margin:0;font-size:18px">${match.score}/100: ${safe(job.title)}</h2><p style="margin:4px 0 12px">${safe(job.company)}</p>${facts(job, rates, target).map(([k, v]) => `<div style="font-size:14px"><strong>${k}:</strong> ${safe(v)}</div>`).join('')}${list('Why it matched', match.reasons)}${list('Check before applying', match.concerns)}<p style="margin:12px 0 0">${jobLinks(job).map(l => `<a href="${safe(l.url)}">${safe(l.label)}</a>`).join(' · ')}</p></div>`;
  }).join('');
  const text = jobs.map(job => {
    const match = matchOf(job);
    const list = (title: string, items: string[]) => (items.length ? [`${title}:`, ...items.map(i => `- ${i}`)] : []);
    return [`${match.score}/100: ${job.title}`, job.company, ...facts(job, rates, target).map(([k, v]) => `${k}: ${v}`), ...list('Why it matched', match.reasons), ...list('Check before applying', match.concerns), ...jobLinks(job).map(l => `${l.label}: ${l.url}`)].join('\n');
  }).join('\n\n----------\n\n');
  return { subject, html: `<div style="font-family:Arial,sans-serif;max-width:640px">${html}</div>`, text };
}

export const emailConfigured = () => Boolean(process.env.RESEND_API_KEY && process.env.ALERT_EMAIL_TO && process.env.ALERT_EMAIL_FROM);

export async function sendDigest(jobs: AlertJob[], rates: Rates | null, target: Target) {
  const { error } = await new Resend(process.env.RESEND_API_KEY).emails.send(
    { from: process.env.ALERT_EMAIL_FROM!, to: [process.env.ALERT_EMAIL_TO!], ...renderDigest(jobs, rates, target) },
    { idempotencyKey: digestKey(jobs) }
  );
  if (error) throw new Error(error.message);
}
