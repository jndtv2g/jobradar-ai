const TIMEOUT_MS = 15_000;
const ATTEMPTS = 3;
/** Waiting longer would hold up the scan. The next scan tries again anyway. */
const MAX_WAIT_MS = 10_000;

class RetryableError extends Error {
  constructor(message: string, readonly waitMs?: number) { super(message); }
}

/** Retry-After is either seconds or an HTTP date. */
export function retryAfterMs(header: string | null, now = Date.now()): number | undefined {
  if (!header) return undefined;
  const ms = /^\d+$/.test(header.trim()) ? Number(header) * 1000 : Date.parse(header) - now;
  return Number.isFinite(ms) ? Math.max(0, ms) : undefined;
}

async function attempt(url: string): Promise<unknown> {
  let response: Response;
  try { response = await fetch(url, { headers: { 'user-agent': 'JobRadarAI/0.1 (+personal job discovery)' }, signal: AbortSignal.timeout(TIMEOUT_MS), cache: 'no-store' }); }
  catch (error) { throw new RetryableError(`Source did not respond (${error instanceof Error ? error.message : error}): ${url}`); }
  if (response.ok) return response.json();
  const message = `Source request failed (${response.status}): ${url}`;
  if (response.status === 429 || response.status >= 500) throw new RetryableError(message, retryAfterMs(response.headers.get('retry-after')));
  throw new Error(message);
}

/** Retries timeouts, rate limits and server errors. Other errors, such as 404, will not fix themselves. */
export async function getJson(url: string, sleep = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms))): Promise<unknown> {
  for (let tries = 1; ; tries++) {
    try { return await attempt(url); }
    catch (error) {
      if (!(error instanceof RetryableError) || tries === ATTEMPTS) throw error;
      const backoff = 500 * 2 ** (tries - 1), wait = Math.max(error.waitMs ?? 0, backoff + Math.random() * backoff);
      if (wait > MAX_WAIT_MS) throw error;
      await sleep(wait);
    }
  }
}
