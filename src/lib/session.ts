/** Signed session cookie. Runs in middleware too, so it uses only Web Crypto. */
export const SESSION_COOKIE = 'jobradar_session';
export const SESSION_DAYS = 30;
const MIN_PASSWORD_LENGTH = 12;

const encoder = new TextEncoder();
const toHex = (bytes: ArrayBuffer) => [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('');

/** Null when sign-in is not set up safely. Callers must then refuse access. */
export function sessionSecret(env: Record<string, string | undefined> = process.env): string | null {
  const { DASHBOARD_PASSWORD: password, CRON_SECRET: secret } = env;
  // Including the password signs everyone out when it changes.
  return password && password.length >= MIN_PASSWORD_LENGTH && secret ? `${secret}:${password}` : null;
}

const hmacKey = (secret: string) => crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);

export async function createSession(secret: string, now = Date.now()): Promise<string> {
  const expires = String(now + SESSION_DAYS * 86_400_000);
  return `${expires}.${toHex(await crypto.subtle.sign('HMAC', await hmacKey(secret), encoder.encode(expires)))}`;
}

export type Access = 'allowed' | 'sign-in' | 'not-set-up';

/** The one rule for who may see or change anything. */
export async function checkAccess(token: string | undefined): Promise<Access> {
  const secret = sessionSecret();
  if (secret) return await isValidSession(token, secret) ? 'allowed' : 'sign-in';
  // Convenient on your own machine, but never open to the internet.
  return process.env.NODE_ENV === 'development' && !process.env.DASHBOARD_PASSWORD ? 'allowed' : 'not-set-up';
}

export async function isValidSession(token: string | undefined, secret: string, now = Date.now()): Promise<boolean> {
  const [, expires, signature] = /^(\d{1,15})\.([0-9a-f]{64})$/.exec(token ?? '') ?? [];
  if (!expires || Number(expires) <= now) return false;
  const bytes = Uint8Array.from(signature.match(/../g)!, pair => parseInt(pair, 16));
  return crypto.subtle.verify('HMAC', await hmacKey(secret), bytes, encoder.encode(expires));
}
