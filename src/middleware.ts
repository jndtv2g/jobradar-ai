import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { isValidSession, SESSION_COOKIE, sessionSecret } from './lib/session';

/** Everything needs a sign-in except these. The scan endpoint checks its own secret. */
const PUBLIC = new Set(['/login', '/api/login', '/api/cron/scan', '/icon.svg']);

export async function middleware(request: NextRequest) {
  if (PUBLIC.has(request.nextUrl.pathname)) return NextResponse.next();
  const secret = sessionSecret();
  if (!secret) {
    // Convenient on your own machine, but never open to the internet.
    if (process.env.NODE_ENV === 'development' && !process.env.DASHBOARD_PASSWORD) return NextResponse.next();
    return new NextResponse('Sign-in is not set up. Set CRON_SECRET and a DASHBOARD_PASSWORD of at least 12 characters.', { status: 503 });
  }
  if (await isValidSession(request.cookies.get(SESSION_COOKIE)?.value, secret)) return NextResponse.next();
  return NextResponse.redirect(new URL('/login', request.url));
}

export const config = { matcher: '/((?!_next/static|_next/image).*)' };
