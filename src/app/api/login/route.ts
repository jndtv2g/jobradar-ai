import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { sameSecret } from '@/lib/secrets';
import { createSession, SESSION_COOKIE, SESSION_DAYS, sessionSecret } from '@/lib/session';

const WRONG_PASSWORD_DELAY_MS = 1000;
// A relative Location works behind any proxy.
const goTo = (path: string) => new NextResponse(null, { status: 303, headers: { location: path } });

export async function POST(request: NextRequest) {
  const secret = sessionSecret();
  if (!secret) return new NextResponse('Sign-in is not set up.', { status: 503 });
  const password = (await request.formData().catch(() => null))?.get('password');
  if (typeof password !== 'string' || !sameSecret(password, process.env.DASHBOARD_PASSWORD!)) {
    await new Promise(resolve => setTimeout(resolve, WRONG_PASSWORD_DELAY_MS));
    return goTo('/login?error=1');
  }
  const response = goTo('/');
  response.cookies.set(SESSION_COOKIE, await createSession(secret), { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: SESSION_DAYS * 86_400 });
  return response;
}
