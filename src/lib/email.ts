import type { Job } from '@prisma/client';
import { Resend } from 'resend';
import { digestKey } from './alerts';
import { sourceName } from './sources';
import type { MatchResult } from './types';

export type AlertJob = Pick<Job, 'id' | 'title' | 'company' | 'location' | 'employmentType' | 'canonicalUrl' | 'applyUrl' | 'source' | 'publishedAt' | 'discoveredAt' | 'matchReasons'>;

const safe = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const manila = (date: Date) => date.toLocaleString('en-PH', { timeZone: 'Asia/Manila', dateStyle: 'medium', timeStyle: 'short' });
const matchOf = (job: AlertJob) => job.matchReasons as unknown as MatchResult;
const linkOf = (job: AlertJob) => job.applyUrl ?? job.canonicalUrl;

function facts(job: AlertJob): [string, string][] {
  const { eligibility, employer } = matchOf(job);
  return [
    ['Location', job.location ?? 'Not stated'],
    ['Employment', job.employmentType ?? 'Not stated'],
    ['Employer based in', employer ? `${employer.country} ("${employer.evidence}")` : 'Not stated'],
    ['Open to the Philippines', `${{ ELIGIBLE: 'Yes', UNKNOWN: 'Unconfirmed', INELIGIBLE: 'No' }[eligibility.status]}. ${eligibility.reason}${eligibility.evidence ? ` ("${eligibility.evidence}")` : ''}`],
    ['Found', `${manila(job.discoveredAt)} PHT`],
    ...(job.publishedAt ? [['Published', `${manila(job.publishedAt)} PHT, according to ${sourceName(job.source)}`] as [string, string]] : [])
  ];
}

/** One email for a whole scan. Each group is one job, with a link for every source that lists it. */
export function renderDigest(groups: AlertJob[][]) {
  const [top] = groups[0], count = groups.length;
  // The fixed prefix lets one mail filter catch every alert.
  const subject = (count === 1 ? `[JobRadar] ${matchOf(top).score}/100: ${top.title} at ${top.company}` : `[JobRadar] ${count} new matches, top: ${top.title} at ${top.company}`).replace(/\s+/g, ' ');
  const html = groups.map(group => {
    const [job] = group, match = matchOf(job);
    const list = (title: string, items: string[]) => (items.length ? `<p style="margin:12px 0 4px"><strong>${title}</strong></p><ul style="margin:0;padding-left:20px">${items.map(i => `<li>${safe(i)}</li>`).join('')}</ul>` : '');
    return `<div style="border:1px solid #ddd;border-radius:8px;padding:16px;margin:0 0 16px"><h2 style="margin:0;font-size:18px">${match.score}/100: ${safe(job.title)}</h2><p style="margin:4px 0 12px">${safe(job.company)}</p>${facts(job).map(([k, v]) => `<div style="font-size:14px"><strong>${k}:</strong> ${safe(v)}</div>`).join('')}${list('Why it matched', match.reasons)}${list('Check before applying', match.concerns)}<p style="margin:12px 0 0">${group.map(j => `<a href="${safe(linkOf(j))}">View on ${safe(sourceName(j.source))}</a>`).join(' · ')}</p></div>`;
  }).join('');
  const text = groups.map(group => {
    const [job] = group, match = matchOf(job);
    const list = (title: string, items: string[]) => (items.length ? [`${title}:`, ...items.map(i => `- ${i}`)] : []);
    return [`${match.score}/100: ${job.title}`, job.company, ...facts(job).map(([k, v]) => `${k}: ${v}`), ...list('Why it matched', match.reasons), ...list('Check before applying', match.concerns), ...group.map(j => `${sourceName(j.source)}: ${linkOf(j)}`)].join('\n');
  }).join('\n\n----------\n\n');
  return { subject, html: `<div style="font-family:Arial,sans-serif;max-width:640px">${html}</div>`, text };
}

export const emailConfigured = () => Boolean(process.env.RESEND_API_KEY && process.env.ALERT_EMAIL_TO && process.env.ALERT_EMAIL_FROM);

export async function sendDigest(groups: AlertJob[][]) {
  const { error } = await new Resend(process.env.RESEND_API_KEY).emails.send(
    { from: process.env.ALERT_EMAIL_FROM!, to: [process.env.ALERT_EMAIL_TO!], ...renderDigest(groups) },
    { idempotencyKey: digestKey(groups.flat()) }
  );
  if (error) throw new Error(error.message);
}
