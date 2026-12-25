import { z } from 'zod';
import { getJson } from '../http';
import { makePay } from '../pay';
import { fetchLinkedInAlerts } from './linkedin';
import type { FetchResult, JobSource, NormalizedJob } from '../types';

// Only the fields we read. Unknown fields are ignored, so providers can add more.
const text = z.string().min(1);
// Shown as a clickable link, so never accept schemes such as javascript:.
const link = z.url({ protocol: /^https?$/ });
const optional = z.string().nullish().transform(v => v ?? undefined);
const money = z.number().nullish().catch(null);
const GreenhouseJob = z.object({ id: z.number(), absolute_url: link, title: text, company_name: optional, location: z.object({ name: optional }).nullish(), content: optional, first_published: optional });
const LeverJob = z.object({
  id: text, hostedUrl: link.optional(), applyUrl: link, text, country: optional, workplaceType: optional, description: optional, additional: optional, salaryRange: z.object({ min: money, max: money, currency: optional, interval: optional }).nullish().catch(null), createdAt: z.number().optional(),
  categories: z.object({ location: optional, commitment: optional, allLocations: z.array(z.string()).nullish() }).nullish(),
  lists: z.array(z.object({ text: optional, content: optional })).nullish()
});
const AshbyAddress = z.object({ postalAddress: z.object({ addressCountry: optional }).nullish() }).nullish();
const AshbyPlace = z.object({ location: optional, address: AshbyAddress });
const AshbyJob = AshbyPlace.extend({ id: text, jobUrl: link.optional(), applyUrl: link, title: text, secondaryLocations: z.array(AshbyPlace).nullish(), workplaceType: optional, employmentType: optional, descriptionHtml: optional, descriptionPlain: optional, publishedAt: optional, isListed: z.boolean().optional(),
  // Pay is a bonus: if its format changes, keep the job.
  compensation: z.object({ summaryComponents: z.array(z.object({ compensationType: optional, interval: optional, currencyCode: optional, minValue: money, maxValue: money })).nullish() }).nullish().catch(null) });
const HimalayasJob = z.object({ guid: link, applicationLink: link, title: text, companyName: text, employmentType: optional, minSalary: money, maxSalary: money, salaryPeriod: optional, currency: optional, locationRestrictions: z.array(z.string()).nullish(), timezoneRestrictions: z.array(z.number()).nullish(), description: optional, expiryDate: z.number().nullish() });

/** Validates each listing on its own, so one malformed job does not hide the rest of the board. */
function normalize<T>(items: unknown[], schema: z.ZodType<T>, toJob: (item: T) => NormalizedJob): FetchResult {
  const parsed = items.map(item => schema.safeParse(item));
  const jobs = parsed.flatMap(result => (result.success ? [toJob(result.data)] : []));
  const invalid = items.length - jobs.length;
  if (items.length && !jobs.length) throw new Error(`None of the ${items.length} listings had the expected format`);
  return { jobs, invalid, complete: invalid === 0 };
}

const ENTITIES: Record<string, string> = { '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ', '&amp;': '&' };
const decodeEntities = (text: string) => text.replace(/&(?:lt|gt|quot|#39|nbsp|amp);/g, entity => ENTITIES[entity]);
const clean = (html = '') => decodeEntities(html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
/** Adds the country unless the location already names it: "Berlin" alone cannot be judged for eligibility. */
const withCountry = (location?: string, country?: string) => (location && country && !location.toLowerCase().includes(country.toLowerCase()) ? `${location}, ${country}` : location || country || undefined);
const ashbyPlace = (j: z.infer<typeof AshbyPlace>) => withCountry(j.location, j.address?.postalAddress?.addressCountry);
function leverPlaces(j: z.infer<typeof LeverJob>): Pick<NormalizedJob, 'location' | 'locations'> {
  const primary = j.categories?.location, others = (j.categories?.allLocations ?? []).filter(l => l !== primary);
  const country = j.country ? new Intl.DisplayNames(['en'], { type: 'region' }).of(j.country) : undefined;
  // "US" and "UK" already name the country.
  return { location: /^(US|USA|UK)$/.test(primary ?? '') ? primary : withCountry(primary, country), locations: others };
}
function ashbyPay(j: z.infer<typeof AshbyJob>) {
  const salary = j.compensation?.summaryComponents?.find(c => c.compensationType === 'Salary');
  return makePay(salary?.minValue, salary?.maxValue, salary?.currencyCode, salary?.interval);
}
const toDate = (value?: string | number | null) => (value ? new Date(value) : undefined);

const PROFILE_COUNTRY = 'Philippines';
/** Himalayas can list 100+ countries. Lead with the one that matters. */
function himalayasPlaces(countries: string[], timezones: number[]): Pick<NormalizedJob, 'location' | 'locations'> {
  // No country limit. Time zones, when given, must include the Philippines (UTC+8).
  if (!countries.length) return { location: !timezones.length ? 'Worldwide' : timezones.includes(8) ? 'Worldwide (UTC+8 accepted)' : 'Remote' };
  if (countries.length === 1 || !countries.includes(PROFILE_COUNTRY)) return { location: countries.slice(0, 3).join('; '), locations: countries.slice(3) };
  return { location: `${PROFILE_COUNTRY} and ${countries.length - 1} other ${countries.length === 2 ? 'country' : 'countries'}` };
}
const HIMALAYAS_MAX_PAGES = 5;

async function fetchHimalayas(query: string): Promise<FetchResult> {
  const items: unknown[] = [];
  let ended = false;
  for (let page = 1; page <= HIMALAYAS_MAX_PAGES && !ended; page++) {
    const url = `https://himalayas.app/jobs/api/search?${new URLSearchParams({ q: query, country: 'PH', sort: 'recent', page: String(page) })}`;
    const { jobs } = z.object({ jobs: z.array(z.unknown()) }).parse(await getJson(url));
    // Only an empty page marks the end; the docs say short pages do not.
    ended = jobs.length === 0;
    items.push(...jobs);
  }
  const result = normalize(items, HimalayasJob, j => ({
    source: 'himalayas', sourceJobId: j.guid, url: j.guid,
    // Their terms require this link unchanged.
    listingUrl: j.applicationLink, applyMethod: 'UNKNOWN',
    title: j.title, company: j.companyName, ...himalayasPlaces(j.locationRestrictions ?? [], j.timezoneRestrictions ?? []),
    // Himalayas lists only remote jobs.
    workplaceType: 'remote', employmentType: j.employmentType, pay: makePay(j.minSalary, j.maxSalary, j.currency, j.salaryPeriod), description: clean(j.description),
    // pubDate is documented as the last update, so publication time stays unknown.
    expiresAt: j.expiryDate ? new Date(j.expiryDate * 1000) : undefined
  }));
  return { ...result, complete: result.complete && ended };
}

/** `since` limits sources that keep a history, such as emails. Others always return what is open now. */
export async function fetchBoard(source: JobSource, since?: Date): Promise<FetchResult> {
  const board = encodeURIComponent(source.board);
  const jobList = z.object({ jobs: z.array(z.unknown()) });
  switch (source.provider) {
    case 'linkedin': return fetchLinkedInAlerts(since);
    case 'himalayas': return fetchHimalayas(source.board);
    case 'greenhouse': {
      const { jobs } = jobList.parse(await getJson(`https://boards-api.greenhouse.io/v1/boards/${board}/jobs?content=true`));
      return normalize(jobs, GreenhouseJob, j => ({
        source: 'greenhouse', sourceJobId: String(j.id), url: j.absolute_url, applyMethod: 'EMPLOYER_SITE', title: j.title, company: j.company_name ?? source.board, location: j.location?.name,
        // Greenhouse returns the HTML entity-escaped, so decode it before stripping tags.
        description: clean(decodeEntities(j.content ?? '')),
        // first_published is returned by the live API but not documented for this endpoint.
        // updated_at is deliberately not a fallback: it is not a publication time.
        publishedAt: toDate(j.first_published)
      }));
    }
    case 'lever': {
      const jobs = z.array(z.unknown()).parse(await getJson(`https://api.lever.co/v0/postings/${board}?mode=json`));
      return normalize(jobs, LeverJob, j => ({
        source: 'lever', sourceJobId: j.id, url: j.hostedUrl ?? j.applyUrl, applyUrl: j.applyUrl, applyMethod: 'EMPLOYER_SITE', title: j.text, company: source.board, ...leverPlaces(j), workplaceType: j.workplaceType, employmentType: j.categories?.commitment, pay: makePay(j.salaryRange?.min, j.salaryRange?.max, j.salaryRange?.currency, j.salaryRange?.interval),
        description: clean([j.description, ...(j.lists ?? []).flatMap(list => [list.text, list.content]), j.additional].filter(Boolean).join(' ')),
        // createdAt is returned by the live API but undocumented: creation time, which may precede publication.
        publishedAt: toDate(j.createdAt)
      }));
    }
    case 'ashby': {
      const { jobs } = jobList.parse(await getJson(`https://api.ashbyhq.com/posting-api/job-board/${board}?includeCompensation=true`));
      const listed = jobs.filter(j => (j as { isListed?: boolean } | null)?.isListed !== false);
      return normalize(listed, AshbyJob, j => ({
        source: 'ashby', sourceJobId: j.id, url: j.jobUrl ?? j.applyUrl, applyUrl: j.applyUrl, applyMethod: 'EMPLOYER_SITE', title: j.title, company: source.board, location: ashbyPlace(j), locations: (j.secondaryLocations ?? []).map(ashbyPlace).filter(l => l !== undefined), workplaceType: j.workplaceType, employmentType: j.employmentType, pay: ashbyPay(j),
        description: j.descriptionHtml ? clean(j.descriptionHtml) : j.descriptionPlain ?? '',
        // Ashby documents this as the time the job was *last* published.
        publishedAt: toDate(j.publishedAt)
      }));
    }
  }
}
