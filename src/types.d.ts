// Adds the types for <ViewTransition>, which Next.js includes.
/// <reference types="react/canary" />

// Version 4 ships no types. Only what JobRadar uses.
declare module 'web-push' {
  export class WebPushError extends Error { statusCode: number }
  export function sendNotification(
    subscription: { endpoint: string; keys: { p256dh: string; auth: string } }, payload: string,
    options: { vapidDetails: { subject: string; publicKey: string; privateKey: string }; TTL: number; urgency: 'very-low' | 'low' | 'normal' | 'high'; timeout: number }
  ): Promise<unknown>;
}
