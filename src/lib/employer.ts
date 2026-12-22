import { COUNTRY_NAMES } from './eligibility';
import type { Employer } from './types';

/** Where the employer or its client is based, if the listing says so. Most listings do not. */

const ALIASES: Record<string, string[]> = {
  US: ['United States', 'US', 'USA', 'U\\.S\\.(?:A\\.)?', 'American'],
  UK: ['United Kingdom', 'UK', 'U\\.K\\.', 'British', 'England', 'Scotland', 'London'],
  EU: ['European Union', 'EU', 'Europe', 'European', 'Austrian?', 'Belgi(?:um|an)', 'Bulgarian?', 'Croatian?', 'Cypr(?:us|iot)', 'Czech(?:ia| Republic)?', 'Denmark', 'Danish', 'Estonian?', 'Finland', 'Finnish', 'France', 'French', 'Germany?', 'Greece', 'Greek', 'Hungar(?:y|ian)', 'Ireland', 'Irish', 'Ital(?:y|ian)', 'Latvian?', 'Lithuanian?', 'Luxembourg', 'Malta', 'Maltese', 'Netherlands', 'Dutch', 'Poland', 'Polish', 'Portugal', 'Portuguese', 'Romanian?', 'Slovakian?', 'Slovenian?', 'Spain', 'Spanish', 'Sweden', 'Swedish'],
  AU: ['Australian?', 'Sydney', 'Melbourne', 'Brisbane', 'Perth'],
  NZ: ['New Zealand', 'NZ', 'Auckland'],
  CA: ['Canad(?:a|ian)', 'Toronto', 'Vancouver'],
  SG: ['Singapore(?:an)?']
};
const NAMES: Record<string, string> = { US: 'United States', UK: 'United Kingdom', EU: 'Europe', AU: 'Australia', NZ: 'New Zealand', CA: 'Canada', SG: 'Singapore' };

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const longestFirst = (names: string[]) => [...names].sort((a, b) => b.length - a.length).join('|');
// Case-sensitive: "US" is a country, "us" is a pronoun.
const COUNTRY = `(?:${longestFirst([...Object.values(ALIASES).flat(), ...COUNTRY_NAMES.map(escape), 'Philippines', 'Filipino'])})(?![A-Za-z])`;
// Singular on purpose: "serving US-based clients" describes customers, not the employer.
const ORGANIZATION = '(?:company|client|startup|start-up|firm|employer|agency|organi[sz]ation|corporation|consultancy|provider)\\b';
const PATTERNS = [
  // "an Australia-based client", "our U.S. client", "a well-established UK-based digital retail organization"
  new RegExp(`(?<![A-Za-z])(${COUNTRY})[- ](?:based|headquartered),? (?:[\\w&,/-]+ ){0,6}?${ORGANIZATION}`),
  new RegExp(`(?<![A-Za-z])(${COUNTRY}) (?:[\\w&/-]+ )?${ORGANIZATION}`),
  new RegExp(`(?<![A-Za-z])(${COUNTRY})[- ]headquartered\\b`),
  // "headquartered in Berlin, Germany", "we are based in Singapore", "our client is based in the US"
  new RegExp(`\\b(?:[Hh]eadquarter(?:ed|s)(?: is| are)?|HQ(?: is)?) in (?:the )?(?:[A-Z][\\w.]*,? ){0,3}?(${COUNTRY})`),
  new RegExp(`\\b(?:[Ww]e(?: are|['’]re)|[Cc]ompany(?: is)?|[Cc]lient(?: is)?|[Ss]tartup(?: is)?) (?:based|located) in (?:the )?(?:[A-Z][\\w.]*,? ){0,3}?(${COUNTRY})`)
];

export function findEmployer(description: string, preferred: string[]): Employer | null {
  for (const pattern of PATTERNS) {
    const match = pattern.exec(description);
    if (!match) continue;
    const code = Object.keys(ALIASES).find(key => new RegExp(`^(?:${ALIASES[key].join('|')})$`).test(match[1]));
    return { country: code ? NAMES[code] : match[1], preferred: Boolean(code && preferred.includes(code)), evidence: match[0].trim() };
  }
  return null;
}
