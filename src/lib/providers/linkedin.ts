import { Resend } from 'resend';
import type { FetchResult, NormalizedJob } from '../types';

/**
 * Reads LinkedIn job-alert emails that you forward to Resend. Never contacts LinkedIn.
 * An alert gives only a title, company and location, so everything else stays unknown.
 */

const ALERT_SENDER = /(?:^|<)jobalerts-noreply@linkedin\.com>?$/i;
const MAX_EMAILS = 50;
const FIRST_LOOK_DAYS = 14;
/** Alerts never say when a job closes, so stop showing it after this long. */
const SHOW_DAYS = 14;
const DAY_MS = 86_400_000;

const JOB_LINK = /linkedin\.com\/(?:comm\/)?jobs\/view\/(?:[^/?\s"]*-)?(\d{6,})/i;
/** Labels LinkedIn puts around a job, which are not its title, company or location. */
const BADGE = /^(?:view job|see all jobs|easy apply|apply with\b.*|actively (?:recruiting|hiring)|this company is actively hiring|be an early applicant|promoted|new|fast growing|top applicant|your profile matches this job|medical(?:,|\b).*benefits?.*|[\d,]+\+? (?:connections?|(?:school|company) alum\w*|applicants?|benefits?)\b.*|.*\b(?:alumni|connections?) works? here)[:.]?$/i;
const DIVIDER = /^[-_=*\s]{5,}$/;

export type AlertJob = { id: string; title: string; company: string; location: string };
const tidy = (text: string) => text.replace(/[\u200b-\u200f\u00ad\ufeff\u034f]/g, '').replace(/\s+/g, ' ').trim();

/** Each job is a title, company and location on their own lines, then its link. */
export function parseAlertText(text: string): AlertJob[] {
  const jobs = new Map<string, AlertJob>();
  let block: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = tidy(raw), id = JOB_LINK.exec(line)?.[1];
    if (id) {
      if (block.length >= 3 && !jobs.has(id)) { const [title, company, location] = block.slice(-3); jobs.set(id, { id, title, company, location }); }
      block = [];
    } else if (DIVIDER.test(line)) block = [];
    else if (line && !BADGE.test(line) && !/^https?:\/\//.test(line)) block.push(line);
  }
  return [...jobs.values()];
}

const ENTITIES: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ', '&middot;': '·', '&#183;': '·' };

/** Fallback when an email has no text version: the linked title, then "Company · Location". */
export function parseAlertHtml(html: string): AlertJob[] {
  const jobs = new Map<string, AlertJob>(), clean = html.replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, ' ');
  const plain = (part: string) => tidy(part.replace(/<[^>]+>/g, '\n').replace(/&(?:amp|lt|gt|quot|#39|nbsp|middot|#183);/g, e => ENTITIES[e]).replace(/\n\s*/g, '\u0001')).split('\u0001').map(tidy).filter(Boolean);
  for (const match of clean.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)) {
    const id = JOB_LINK.exec(match[1])?.[1], title = plain(match[2]).find(line => !BADGE.test(line));
    if (!id || !title || jobs.has(id)) continue;
    const details = [...plain(match[2]), ...plain(clean.slice(match.index + match[0].length, match.index + match[0].length + 3000))].find(line => /\s·\s/.test(line));
    const [company, ...location] = details?.split(/\s·\s/) ?? [];
    if (company && location.length) jobs.set(id, { id, title, company: tidy(company), location: tidy(location.join(' · ')) });
  }
  return [...jobs.values()];
}

/** Forged mail must not add jobs. Older messages have no check results, so those rely on the sender alone. */
export function isRealAlert(email: { from: string; authentication?: unknown }): boolean {
  if (!ALERT_SENDER.test(email.from.trim())) return false;
  const checks = email.authentication as { dkim?: unknown; dmarc?: unknown } | null | undefined;
  return !checks || [checks.dkim, checks.dmarc].some(result => /pass/i.test(JSON.stringify(result ?? '')));
}

export const linkedinConfigured = () => Boolean(process.env.RESEND_INBOUND_API_KEY);

export async function fetchLinkedInAlerts(since?: Date): Promise<FetchResult> {
  if (!linkedinConfigured()) throw new Error('Set RESEND_INBOUND_API_KEY to read LinkedIn alerts');
  const resend = new Resend(process.env.RESEND_INBOUND_API_KEY);
  const start = since ?? new Date(Date.now() - FIRST_LOOK_DAYS * DAY_MS);
  const { data: list, error } = await resend.emails.receiving.list({ limit: MAX_EMAILS, startDate: start.toISOString() });
  if (error) throw new Error(`Could not list received emails: ${error.message}`);

  const jobs = new Map<string, NormalizedJob>();
  let unreadable = 0, alerts = 0;
  for (const { id, from } of list.data) {
    if (!ALERT_SENDER.test(from.trim())) continue;
    const { data: email, error: failed } = await resend.emails.receiving.get(id);
    if (failed) throw new Error(`Could not open a received email: ${failed.message}`);
    if (!isRealAlert(email)) continue;
    alerts++;
    const fromText = parseAlertText(email.text ?? ''), found = fromText.length ? fromText : parseAlertHtml(email.html ?? '');
    if (!found.length) unreadable++;
    for (const job of found) if (!jobs.has(job.id)) {
      jobs.set(job.id, {
        source: 'linkedin', sourceJobId: job.id,
        // Rebuilt from the number alone: links in the email carry personal sign-in tokens.
        url: `https://www.linkedin.com/jobs/view/${job.id}/`, applyMethod: 'UNKNOWN',
        title: job.title, company: job.company, location: job.location,
        workplaceType: /\(\s*(remote|hybrid|on-?site)\s*\)/i.exec(job.location)?.[1].toLowerCase(),
        description: '', expiresAt: new Date(new Date(email.created_at).getTime() + SHOW_DAYS * DAY_MS)
      });
    }
  }
  if (alerts && unreadable === alerts) throw new Error(`${alerts} LinkedIn alert ${alerts === 1 ? 'email' : 'emails'} could not be read. LinkedIn may have changed the format`);
  // Alerts only add jobs. One that is missing says nothing about whether it closed.
  return { jobs: [...jobs.values()], complete: false, invalid: unreadable };
}
