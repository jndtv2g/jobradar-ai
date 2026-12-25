'use server';
import { z } from 'zod';
import { guarded } from '@/lib/guarded';
import type { Result } from '@/lib/guarded';
import { prisma } from '@/lib/prisma';
import { pushConfigured, sendPush } from '@/lib/push';

const key = z.string().max(200).regex(/^[\w-]+=*$/);
const SubscriptionSchema = z.object({ endpoint: z.url({ protocol: /^https$/ }).max(2000), keys: z.object({ p256dh: key, auth: key }) });

/** Saving the same device again only refreshes its keys. */
export async function saveSubscription(input: unknown): Promise<Result> {
  return guarded(async () => {
    const parsed = SubscriptionSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: 'This browser gave an unusable address.' };
    const { endpoint, keys } = parsed.data;
    await prisma.pushSubscription.upsert({ where: { endpoint }, create: { endpoint, ...keys }, update: keys });
    return { ok: true };
  });
}

export async function deleteSubscription(endpoint: string): Promise<Result> {
  return guarded(async () => {
    if (typeof endpoint !== 'string') return { ok: false, error: 'Unknown device.' };
    await prisma.pushSubscription.deleteMany({ where: { endpoint } });
    return { ok: true };
  });
}

export async function sendTest(endpoint: string): Promise<Result> {
  return guarded(async () => {
    if (typeof endpoint !== 'string' || !pushConfigured()) return { ok: false, error: 'Notifications are not set up.' };
    const failed = { ok: false, error: 'The test could not be sent. Turn notifications off and on, then try again.' } as const;
    try { return await sendPush({ title: 'Notifications are on', body: 'JobRadar will tell you about strong matches here.', url: '/', tag: 'test' }, endpoint) ? { ok: true } : failed; }
    catch { return failed; }
  });
}
