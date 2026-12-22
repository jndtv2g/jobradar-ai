import type { Eligibility, NormalizedJob } from './types';

/**
 * Can someone living in the Philippines take this job? Answers only from what the listing says.
 * Anything ambiguous, including a bare "Remote", is UNKNOWN.
 */

const PHILIPPINES = /\b(philippines|filipinos?|metro manila|manila|makati|taguig|quezon city|pasig|mandaluyong|muntinlupa|alabang|pasay|para[nñ]aque|iloilo|bacolod|cavite|cebu|davao)\b/i;
const ASIA = /\b(apac|asia[- ]pacific|south[- ]?east asia|asia)\b/i;
const WORLDWIDE_LOCATION = /\b(worldwide|global(?:ly)?|anywhere in the world)\b|^\W*(?:remote\W*)?anywhere\W*(?:remote\W*)?$/i;
/** Location values that describe a work style rather than a place. */
const NOT_A_PLACE = /^\W*(?:(?:fully|100%|remote|hybrid|distributed|in[- ]office|on[- ]?site|home[- ]based|flexible|various|multiple locations|location|n\/?a)\W*)+$/i;
const WORLDWIDE_TEXT = /\b(?:work(?:ing)? (?:remotely )?from anywhere in the world|(?:hire|hiring|recruit(?:ing)?) (?:globally|worldwide|anywhere in the world)|(?:candidates|applicants|open to)(?: \w+){0,3} (?:anywhere in the world|worldwide|globally))\b/i;

/** Every English country name the runtime knows, so there is no hand-kept list to go stale. */
function countryNames(): string[] {
  const display = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' });
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const names = [...letters].flatMap(a => [...letters].map(b => display.of(a + b))).filter((n): n is string => Boolean(n));
  return names.filter(n => !/philippines|world|unknown|pseudo|outlying/i.test(n));
}
export const COUNTRY_NAMES = countryNames();
const REGIONS = ['Europe', 'EMEA', 'LATAM', 'Latin America', 'South America', 'North America', 'Americas', 'AMER', 'Hong Kong', 'Macau', 'Bosnia', 'KSA', 'NYC', 'Africa', 'Middle East', 'Nordics', 'DACH', 'Benelux', 'England', 'Scotland', 'Wales', 'Turkey', 'Czech Republic'];
const STATES = ['Alabama', 'Alaska', 'Arizona', 'Arkansas', 'California', 'Colorado', 'Connecticut', 'Delaware', 'Florida', 'Hawaii', 'Idaho', 'Illinois', 'Indiana', 'Iowa', 'Kansas', 'Kentucky', 'Louisiana', 'Maine', 'Maryland', 'Massachusetts', 'Michigan', 'Minnesota', 'Mississippi', 'Missouri', 'Montana', 'Nebraska', 'Nevada', 'New Hampshire', 'New Jersey', 'New Mexico', 'New York', 'North Carolina', 'North Dakota', 'Ohio', 'Oklahoma', 'Oregon', 'Pennsylvania', 'Rhode Island', 'South Carolina', 'South Dakota', 'Tennessee', 'Texas', 'Utah', 'Vermont', 'Virginia', 'Washington', 'West Virginia', 'Wisconsin', 'Wyoming', 'Ontario', 'Quebec', 'British Columbia', 'Alberta', 'Manitoba', 'Saskatchewan', 'Nova Scotia'];
const STATE_CODES = 'AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|DC|ON|QC|BC|AB';
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Case-sensitive: "US" is a country, "us" is a pronoun.
const OTHER_PLACE = `(?:(?:${[...COUNTRY_NAMES, ...REGIONS, ...STATES].sort((a, b) => b.length - a.length).map(escape).join('|')}|USA|US|UK|EU|UAE)\\b|U\\.S\\.(?:A\\.)?|U\\.K\\.|E\\.U\\.)`;
const OTHER_LOCATION = new RegExp(`(?:^|[^A-Za-z])${OTHER_PLACE}|,\\s*(?:${STATE_CODES})\\b`);

const CUE = "(?:[Mm]ust|[Aa]pplicants?|[Cc]andidates?|[Yy]ou(?:['’]re| are| will be| need to)|[Oo]nly (?:hire|hiring|considering|accepting|open)|[Rr]equired to|[Nn]eed to|[Oo]pen to)";
const RESTRICTION = new RegExp(`\\b${CUE}\\b[^.!?]{0,70}?\\b(?:resid(?:e|ing|ents?)|liv(?:e|ing)|located|based|work|citizens?|people)\\s+(?:and work\\s+)?(?:in|within|of|from)\\s+(?:the\\s+)?${OTHER_PLACE}`);
const ONLY = new RegExp(`(?:^|[^A-Za-z])${OTHER_PLACE}[- ](?:based )?(?:(?:citizens|residents|candidates|applicants) )?only\\b|(?:US|U\\.S\\.) citizenship (?:is )?required`);
const PH_EXCLUDED = /\b(?:not|cannot|can['’]t|unable to|except|excluding|exclude[sd]?)\b(?! (?:only|limited))[^.!?]{0,80}\bphilippines\b/i;
const PH_INVITED = /\b(?:candidates?|applicants?|must|open to|hiring|you(?:['’]re| are| must| live| reside))\b[^.!?]{0,60}\bphilippines\b/i;
/** Weaker: may describe the applicant or a team. Enough to doubt a rejection, never to approve. */
const PH_HINT = /\b(?:(?:based|located|resid(?:e|ing)|living) (?:in|within)|countr(?:y|ies)\b[^.!?]{0,30}\bsuch as)\b[^.!?]{0,100}\bphilippines\b/i;
// "If you are based in California, read this" and "ideally based in the US" are not requirements.
const NOT_A_REQUIREMENT = /^\W*if\b|\b(?:ideally|preferably|preferred|prioriti[sz]\w*|a plus|nice to have)\b/i;
const ABOUT_SOMEONE_ELSE = /\b(?:teams?|clients?|customers?|offices?|company|companies|colleagues|stakeholders|users)\b/i;

const sentences = (text: string) => text.replace(/\bU\.S\.(?:A\.)?/g, 'US').replace(/\bU\.K\./g, 'UK').split(/(?<=[.!?])\s+|\s*[•\n]\s*/);
const snippet = (s: string) => (s.length > 220 ? `${s.slice(0, 217)}...` : s).trim();

/** Descriptions are flattened, so a "sentence" can be a whole section: quote around the match. */
function quote(sentence: string, pattern: RegExp): string {
  const at = pattern.exec(sentence)?.index ?? 0;
  const start = at > 60 ? sentence.indexOf(' ', at - 60) + 1 : 0;
  return snippet(sentence.slice(start));
}

function findRestriction(text: string): string | undefined {
  for (const sentence of sentences(text)) {
    if (NOT_A_REQUIREMENT.test(sentence) || PHILIPPINES.test(sentence) || ASIA.test(sentence)) continue;
    const match = RESTRICTION.exec(sentence);
    if (match && !ABOUT_SOMEONE_ELSE.test(match[0])) return quote(sentence, RESTRICTION);
    if (ONLY.test(sentence)) return quote(sentence, ONLY);
  }
}

export function assessEligibility(job: Pick<NormalizedJob, 'location' | 'locations' | 'description'>): Eligibility {
  const locations = [...new Set([job.location, ...(job.locations ?? [])].filter((l): l is string => Boolean(l?.trim())))];
  const listed = snippet(locations.join('; '));
  const inPhilippines = locations.find(l => PHILIPPINES.test(l));
  const worldwide = locations.find(l => WORLDWIDE_LOCATION.test(l));
  const elsewhereOnly = locations.length > 0 && locations.every(l => OTHER_LOCATION.test(l) && !PHILIPPINES.test(l) && !ASIA.test(l) && !WORLDWIDE_LOCATION.test(l));
  const namedPlace = locations.find(l => !NOT_A_PLACE.test(l) && !WORLDWIDE_LOCATION.test(l));
  const asia = locations.find(l => ASIA.test(l));

  const all = sentences(job.description);
  const excluded = all.find(s => PH_EXCLUDED.test(s));
  if (excluded) return { status: 'INELIGIBLE', reason: 'Listing excludes the Philippines', evidence: quote(excluded, PH_EXCLUDED) };

  const restriction = findRestriction(job.description);
  const invited = all.find(s => PH_INVITED.test(s));
  const worldwideText = all.find(s => WORLDWIDE_TEXT.test(s));

  if (inPhilippines) return restriction
    ? { status: 'UNKNOWN', reason: 'Listed in the Philippines, but the text restricts applicants elsewhere', evidence: restriction }
    : { status: 'ELIGIBLE', reason: 'Philippines is a listed location', evidence: inPhilippines };
  if (invited) return restriction || elsewhereOnly
    ? { status: 'UNKNOWN', reason: 'Text mentions Philippines applicants, but other details conflict', evidence: quote(invited, PH_INVITED) }
    : { status: 'ELIGIBLE', reason: 'Listing accepts applicants in the Philippines', evidence: quote(invited, PH_INVITED) };
  if (restriction) return { status: 'INELIGIBLE', reason: 'Applicants must be based in or authorized for another country', evidence: restriction };
  if (worldwide) return { status: 'ELIGIBLE', reason: 'Open worldwide', evidence: worldwide };
  if (worldwideText) return namedPlace
    ? { status: 'UNKNOWN', reason: `Accepts worldwide applicants, but lists ${snippet(namedPlace)}; relocation may be required`, evidence: quote(worldwideText, WORLDWIDE_TEXT) }
    : { status: 'ELIGIBLE', reason: 'Listing says it hires worldwide', evidence: quote(worldwideText, WORLDWIDE_TEXT) };
  if (asia) return { status: 'UNKNOWN', reason: 'Open to Asia/APAC; confirm the Philippines is included', evidence: asia };
  const hint = elsewhereOnly && all.find(s => PH_HINT.test(s));
  if (hint) return { status: 'UNKNOWN', reason: `Listed location is ${listed}, but the text mentions the Philippines`, evidence: quote(hint, PH_HINT) };
  if (elsewhereOnly) return { status: 'INELIGIBLE', reason: 'Only locations outside the Philippines are listed', evidence: listed };
  if (namedPlace) return { status: 'UNKNOWN', reason: `Listed location is ${snippet(namedPlace)}; Philippines eligibility is not stated`, evidence: listed };
  return { status: 'UNKNOWN', reason: 'Country eligibility is not stated', evidence: listed || null };
}

/** True when a quote itself supports Philippines eligibility, rather than just saying "remote". */
export const supportsPhilippines = (quote: string) => PHILIPPINES.test(quote) && !PH_EXCLUDED.test(quote) || WORLDWIDE_TEXT.test(quote) || WORLDWIDE_LOCATION.test(quote);
