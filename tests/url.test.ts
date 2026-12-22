import { describe, expect, it } from 'vitest';
import { canonicalizeUrl } from '../src/lib/url';

describe('canonicalizeUrl', () => {
  it('keeps distinct jobs distinct when identity is in the query string', () => {
    const a = canonicalizeUrl('https://example.com/careers/?gh_jid=1&gh_src=abc');
    const b = canonicalizeUrl('https://example.com/careers/?gh_jid=2&gh_src=abc');
    expect(a).toBe('https://example.com/careers?gh_jid=1');
    expect(b).not.toBe(a);
  });
  it('treats tracking, host casing, fragment, parameter order and trailing slash variants as one URL', () => {
    expect(canonicalizeUrl('https://EXAMPLE.com/jobs/1/?utm_source=x&b=2&a=1#apply')).toBe(canonicalizeUrl('https://example.com/jobs/1?a=1&b=2'));
    expect(canonicalizeUrl('https://example.com/jobs/1/')).toBe('https://example.com/jobs/1');
  });
});
