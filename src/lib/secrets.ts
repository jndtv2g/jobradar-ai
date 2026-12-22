import { createHash, timingSafeEqual } from 'node:crypto';

/** Compares without revealing, through timing, how much of the value was right. */
export function sameSecret(given: string, expected: string): boolean {
  const digest = (value: string) => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(given), digest(expected));
}
