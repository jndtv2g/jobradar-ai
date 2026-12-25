import type { Job } from '../generated/prisma/client';
import { sendNotification, WebPushError } from 'web-push';
import { digestKey } from './email';
import { prisma } from './prisma';

type PushJob = Pick<Job, 'id' | 'title' | 'company' | 'matchScore'>;
export type PushMessage = { title: string; body: string; /** A path in JobRadar. */ url: string; /** A repeat with the same tag replaces the first. */ tag: string };

/** Push services require a contact for the sender. The repository is public, unlike an email address. */
const CONTACT = 'https://github.com/jndtv2g/jobradar-ai';
/** After a day offline, an alert is old news. */
const TTL_SECONDS = 86_400;
const TIMEOUT_MS = 10_000;
/** The device is gone or turned notifications off, so its address will never work again. */
const GONE = new Set([404, 410]);
const NAMED = 3;

export const pushConfigured = () => Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);

/** Push messages have a small size limit. */
const short = (text: string) => { const line = text.replace(/\s+/g, ' ').trim(); return line.length > 120 ? `${line.slice(0, 119)}…` : line; };

/** One notification for a whole scan. Jobs come best first. */
export function renderPush(jobs: PushJob[]): PushMessage {
  const [top] = jobs, more = jobs.length - NAMED;
  const tag = digestKey(jobs);
  if (jobs.length === 1) return { title: `${top.matchScore}/100: ${short(top.title)}`, body: short(top.company), url: `/jobs/${top.id}`, tag };
  return { title: `${jobs.length} new matches`, body: [...jobs.slice(0, NAMED).map(job => `${job.matchScore}: ${short(job.title)} at ${short(job.company)}`), ...(more > 0 ? [`and ${more} more`] : [])].join('\n'), url: '/', tag };
}

/**
 * Sends to every device, or to one, and forgets devices that no longer exist.
 * Throws only if a device should have received it and none did, so the caller can retry.
 */
export async function sendPush(message: PushMessage, endpoint?: string): Promise<number> {
  const devices = await prisma.pushSubscription.findMany({ where: { endpoint } });
  const vapidDetails = { subject: CONTACT, publicKey: process.env.VAPID_PUBLIC_KEY!, privateKey: process.env.VAPID_PRIVATE_KEY! };
  const results = await Promise.all(devices.map(async ({ endpoint, p256dh, auth }) => {
    try {
      await sendNotification({ endpoint, keys: { p256dh, auth } }, JSON.stringify(message), { vapidDetails, TTL: TTL_SECONDS, urgency: 'high', timeout: TIMEOUT_MS });
      return 'sent';
    } catch (error) {
      if (error instanceof WebPushError && GONE.has(error.statusCode)) { await prisma.pushSubscription.deleteMany({ where: { endpoint } }); return 'gone'; }
      // The address is a secret of the device, so only the service's name is reported.
      return `${new URL(endpoint).hostname}: ${error instanceof WebPushError ? `status ${error.statusCode}` : error instanceof Error ? error.message : String(error)}`;
    }
  }));
  const sent = results.filter(result => result === 'sent').length;
  const failures = results.filter(result => result !== 'sent' && result !== 'gone');
  if (failures.length) console.error('Notifications failed:', failures);
  if (!sent && failures.length) throw new Error(failures.join(', '));
  return sent;
}
