import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import manifest from '../src/app/manifest';
import { getJson, retryAfterMs } from '../src/lib/http';
import { createSession, isValidSession, SESSION_COOKIE, SESSION_DAYS, sessionSecret } from '../src/lib/session';
import { proxy } from '../src/proxy';

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe('sign-in', () => {
  beforeEach(() => { vi.stubEnv('NODE_ENV', 'production'); vi.stubEnv('CRON_SECRET', 'secret'); vi.stubEnv('DASHBOARD_PASSWORD', 'a long password'); });
  const visit = (path: string, cookie?: string) => proxy(new NextRequest(`https://x.test${path}`, cookie ? { headers: { cookie: `${SESSION_COOKIE}=${cookie}` } } : undefined));

  it.each(['/', '/jobs/1', '/sources', '/scans', '/api/logout', '/api/new-endpoint', '/login/', '/LOGIN', '/api/cron/scan/x'])('protects %s', async path => {
    const response = await visit(path);
    expect(response.headers.get('location')).toBe('https://x.test/login');
  });
  it.each(['/login', '/api/login', '/api/cron/scan', '/apple-icon.png', '/sw.js', '/badge.png', '/offline.html', '/manifest.webmanifest', ...manifest().icons!.map(icon => icon.src)])('leaves %s reachable', async path => {
    expect((await visit(path)).headers.get('x-middleware-next')).toBe('1');
  });
  it('accepts a valid session only', async () => {
    const token = await createSession(sessionSecret()!);
    expect((await visit('/', token)).headers.get('x-middleware-next')).toBe('1');
    const [expires, signature] = token.split('.');
    for (const bad of [`${Number(expires) + 1}.${signature}`, `${expires}.${'0'.repeat(64)}`, expires, 'x']) expect((await visit('/', bad)).status).toBe(307);
  });
  it('expires, and ends when the password changes', async () => {
    const token = await createSession('one', 0);
    expect(await isValidSession(token, 'one', 1)).toBe(true);
    expect(await isValidSession(token, 'one', SESSION_DAYS * 86_400_000)).toBe(false);
    expect(await isValidSession(token, 'two', 1)).toBe(false);
  });
  it.each(['', 'short'])('stays closed in production when the password is "%s"', async password => {
    vi.stubEnv('DASHBOARD_PASSWORD', password);
    expect((await visit('/')).status).toBe(503);
  });
  it('is open in local development only when no password is set', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    expect((await visit('/')).status).toBe(307);
    vi.stubEnv('DASHBOARD_PASSWORD', '');
    expect((await visit('/')).headers.get('x-middleware-next')).toBe('1');
  });
});

describe('getJson retries', () => {
  const run = async (...responses: (Response | Error)[]) => {
    const fetch = vi.fn(async () => { const next = responses.shift()!; if (next instanceof Error) throw next; return next; });
    vi.stubGlobal('fetch', fetch);
    const waits: number[] = [];
    const result = await getJson('https://x.test', async ms => { waits.push(ms); }).catch((e: Error) => e.message);
    return { result, calls: fetch.mock.calls.length, waits };
  };
  const status = (code: number, headers = {}) => new Response('{}', { status: code, headers });
  const good = () => new Response('{"ok":true}');

  it('recovers from server errors and dropped connections', async () => {
    expect(await run(status(503), new Error('timeout'), good())).toMatchObject({ result: { ok: true }, calls: 3 });
  });
  it('gives up after three tries, and at once on a 404', async () => {
    expect(await run(status(500), status(500), status(500), good())).toMatchObject({ result: expect.stringContaining('500'), calls: 3 });
    expect(await run(status(404), good())).toMatchObject({ result: expect.stringContaining('404'), calls: 1 });
  });
  it('waits as long as the source asks, unless that is too long', async () => {
    const { waits } = await run(status(429, { 'retry-after': '5' }), good());
    expect(waits[0]).toBeGreaterThanOrEqual(5000);
    expect(await run(status(429, { 'retry-after': '600' }), good())).toMatchObject({ calls: 1 });
  });
  it('reads both Retry-After formats', () => {
    expect(retryAfterMs('2')).toBe(2000);
    expect(retryAfterMs(new Date(5000).toUTCString(), 1000)).toBe(4000);
    expect(retryAfterMs('soon')).toBeUndefined();
  });
});
