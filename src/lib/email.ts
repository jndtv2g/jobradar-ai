import { Resend } from 'resend';
import { sourceName } from './sources';
import type { MatchResult } from './types';

export async function sendJobAlert(job: { title: string; company: string; location: string | null; canonicalUrl: string; applyUrl: string | null; source: string; publishedAt: Date | null; discoveredAt: Date; description: string }, match: MatchResult) {
  if (!process.env.RESEND_API_KEY || !process.env.ALERT_EMAIL_TO || !process.env.ALERT_EMAIL_FROM) {
    console.warn('Email not configured; skipping alert.'); return false;
  }
  const resend = new Resend(process.env.RESEND_API_KEY);
  const safe = (s: string) => s.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
  const reasons = match.reasons.map(x => `<li>${safe(x)}</li>`).join('');
  const concerns = match.concerns.length ? `<h3>Things to verify</h3><ul>${match.concerns.map(x => `<li>${safe(x)}</li>`).join('')}</ul>` : '';
  const { error } = await resend.emails.send({
    from: process.env.ALERT_EMAIL_FROM, to: [process.env.ALERT_EMAIL_TO],
    subject: `[JobRadar ${match.score}/100] ${job.title} at ${job.company}`,
    html: `<div style="font-family:Arial,sans-serif;max-width:640px"><p style="font-size:13px;color:#666">NEW JOB DISCOVERED BY JOBRADAR AI</p><h1>${safe(job.title)}</h1><h2>${safe(job.company)}</h2><p>${safe(job.location ?? 'Location not specified')} · Match score: <strong>${match.score}/100</strong></p><p>${safe(match.summary)}</p><p><strong>Philippines eligibility:</strong> ${match.eligibility.status.toLowerCase()} (${safe(match.eligibility.reason)})${match.eligibility.evidence ? `<br><em>&ldquo;${safe(match.eligibility.evidence)}&rdquo;</em>` : ''}</p><h3>Why it matched</h3><ul>${reasons}</ul>${concerns}<p><a href="${safe(job.applyUrl ?? job.canonicalUrl)}">View original job listing</a> (via ${safe(sourceName(job.source))})</p><p style="font-size:12px;color:#777">First discovered: ${job.discoveredAt.toISOString()} · Published timestamp: ${job.publishedAt?.toISOString() ?? 'Not provided'}</p></div>`
  });
  if (error) throw new Error(error.message);
  return true;
}
