const TRACKING_PARAMS = /^(utm_.+|gh_src|gclid|fbclid|msclkid|lever-source|lever-origin|ashby_.*source|ref|referrer)$/i;

/**
 * Normalizes a listing URL for deduplication. Only known tracking parameters are removed:
 * other parameters can be the job's identity (employer-hosted Greenhouse pages use ?gh_jid=123).
 */
export function canonicalizeUrl(raw: string): string {
  const url = new URL(raw);
  url.hash = '';
  for (const key of [...url.searchParams.keys()]) {
    if (TRACKING_PARAMS.test(key)) url.searchParams.delete(key);
  }
  url.searchParams.sort();
  url.pathname = url.pathname.replace(/\/+$/, '');
  return url.toString().replace(/\/(?=$|\?)/, '');
}
