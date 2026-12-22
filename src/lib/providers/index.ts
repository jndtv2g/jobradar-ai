import type { JobSource, NormalizedJob } from '../types';

// Only the fields we read. Runtime validation of these payloads is Milestone 1 work.
type GreenhouseJob = { id: number; absolute_url: string; title: string; company_name?: string; location?: { name?: string }; content?: string; first_published?: string | null };
type LeverJob = { id: string; hostedUrl?: string; applyUrl: string; text: string; categories?: { location?: string; commitment?: string; allLocations?: string[] }; country?: string | null; workplaceType?: string; description?: string; lists?: { text?: string; content?: string }[]; additional?: string; createdAt?: number };
type AshbyAddress = { postalAddress?: { addressCountry?: string } };
type AshbyJob = { id: string; jobUrl?: string; applyUrl: string; title: string; location?: string; address?: AshbyAddress | null; secondaryLocations?: { location?: string; address?: AshbyAddress | null }[]; workplaceType?: string; employmentType?: string; descriptionHtml?: string; descriptionPlain?: string; publishedAt?: string; isListed?: boolean };

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { headers: { 'user-agent': 'JobRadarAI/0.1 (+personal job discovery)' }, signal: AbortSignal.timeout(20000), cache: 'no-store' });
  if (!response.ok) throw new Error(`Source request failed (${response.status}): ${url}`);
  return response.json() as Promise<T>;
}

const ENTITIES: Record<string, string> = { '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ', '&amp;': '&' };
const decodeEntities = (text: string) => text.replace(/&(?:lt|gt|quot|#39|nbsp|amp);/g, entity => ENTITIES[entity]);
const clean = (html = '') => decodeEntities(html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
/** Adds the country unless the location already names it: "Berlin" alone cannot be judged for eligibility. */
const withCountry = (location?: string, country?: string) => (location && country && !location.toLowerCase().includes(country.toLowerCase()) ? `${location}, ${country}` : location || country || undefined);
const ashbyPlace = (j: { location?: string; address?: AshbyAddress | null }) => withCountry(j.location, j.address?.postalAddress?.addressCountry);
function leverPlaces(j: LeverJob): Pick<NormalizedJob, 'location' | 'locations'> {
  const primary = j.categories?.location, others = (j.categories?.allLocations ?? []).filter(l => l !== primary);
  const country = j.country ? new Intl.DisplayNames(['en'], { type: 'region' }).of(j.country) : undefined;
  // "US" and "UK" already name the country.
  return { location: /^(US|USA|UK)$/.test(primary ?? '') ? primary : withCountry(primary, country), locations: others };
}
const toDate = (value?: string | number | null) => (value ? new Date(value) : undefined);

export async function fetchBoard(source: JobSource): Promise<NormalizedJob[]> {
  const board = encodeURIComponent(source.board);
  if (source.provider === 'greenhouse') {
    const data = await getJson<{ jobs?: GreenhouseJob[] }>(`https://boards-api.greenhouse.io/v1/boards/${board}/jobs?content=true`);
    return (data.jobs ?? []).map(j => ({
      source: 'greenhouse', sourceJobId: String(j.id), url: j.absolute_url, title: j.title, company: j.company_name ?? source.board, location: j.location?.name,
      // Greenhouse returns the HTML entity-escaped, so decode it before stripping tags.
      description: clean(decodeEntities(j.content ?? '')),
      // first_published is returned by the live API but not documented for this endpoint.
      // updated_at is deliberately not a fallback: it is not a publication time.
      publishedAt: toDate(j.first_published)
    }));
  }
  if (source.provider === 'lever') {
    const data = await getJson<LeverJob[]>(`https://api.lever.co/v0/postings/${board}?mode=json`);
    return (data ?? []).map(j => ({
      source: 'lever', sourceJobId: j.id, url: j.hostedUrl ?? j.applyUrl, title: j.text, company: source.board, ...leverPlaces(j), workplaceType: j.workplaceType, employmentType: j.categories?.commitment,
      description: clean([j.description, ...(j.lists ?? []).flatMap(list => [list.text, list.content]), j.additional].filter(Boolean).join(' ')),
      // createdAt is returned by the live API but undocumented: creation time, which may precede publication.
      publishedAt: toDate(j.createdAt)
    }));
  }
  const data = await getJson<{ jobs?: AshbyJob[] }>(`https://api.ashbyhq.com/posting-api/job-board/${board}?includeCompensation=true`);
  return (data.jobs ?? []).filter(j => j.isListed !== false).map(j => ({
    source: 'ashby', sourceJobId: j.id, url: j.jobUrl ?? j.applyUrl, title: j.title, company: source.board, location: ashbyPlace(j), locations: (j.secondaryLocations ?? []).map(ashbyPlace).filter(l => l !== undefined), workplaceType: j.workplaceType, employmentType: j.employmentType,
    description: j.descriptionHtml ? clean(j.descriptionHtml) : j.descriptionPlain ?? '',
    // Ashby documents this as the time the job was *last* published.
    publishedAt: toDate(j.publishedAt)
  }));
}
