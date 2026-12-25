import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { checkAccess, SESSION_COOKIE } from './lib/session';

/** Everything needs a sign-in except these. The scan endpoint checks its own secret. */
const PUBLIC = new Set(['/login', '/api/login', '/api/cron/scan', '/icon.svg',
  // Installing the app, its offline page and notifications. Browsers fetch these without the session cookie.
  '/manifest.webmanifest', '/apple-icon.png', '/icon-192.png', '/icon-512.png', '/icon-maskable.png', '/badge.png', '/sw.js', '/offline.html']);

export async function proxy(request: NextRequest) {
  if (PUBLIC.has(request.nextUrl.pathname)) return NextResponse.next();
  const access = await checkAccess(request.cookies.get(SESSION_COOKIE)?.value);
  if (access === 'allowed') return NextResponse.next();
  if (access === 'not-set-up') return new NextResponse('Sign-in is not set up. Set CRON_SECRET and a DASHBOARD_PASSWORD of at least 12 characters.', { status: 503 });
  return NextResponse.redirect(new URL('/login', request.url));
}

export const config = { matcher: '/((?!_next/static|_next/image).*)' };
