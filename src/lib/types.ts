export const PROVIDERS = ['greenhouse', 'lever', 'ashby', 'himalayas', 'linkedin'] as const;
/** `board` is an employer's board identifier, a search term for Himalayas, or just a label for LinkedIn alerts. */
export type JobSource = { provider: (typeof PROVIDERS)[number]; board: string };
/** `complete` is false when listings may be missing, so absence does not mean a job closed. */
export type FetchResult = { jobs: NormalizedJob[]; complete: boolean; invalid: number };
export type PayPeriod = 'HOUR' | 'MONTH' | 'YEAR';
/** Pay exactly as listed, before any conversion. */
export type Pay = { min: number; max: number; currency: string; period: PayPeriod };
export type NormalizedJob = {
  /** From the source's own pay fields. Otherwise the description is searched. */
  pay?: Pay;
  source: string; /** The source's own ID. */ sourceJobId?: string; /** Identifies the job. */ url: string;
  /** Listing link to show people, if it must differ from `url`. */ listingUrl?: string;
  /** Direct application link, only if the source gives one. */ applyUrl?: string; applyMethod?: 'EMPLOYER_SITE' | 'PLATFORM' | 'UNKNOWN';
  title: string; company: string;
  location?: string; /** Additional locations or countries, beyond `location`. */ locations?: string[]; workplaceType?: string; employmentType?: string;
  description: string; publishedAt?: Date; expiresAt?: Date;
};
export type Eligibility = { status: 'ELIGIBLE' | 'INELIGIBLE' | 'UNKNOWN'; reason: string; /** Text from the listing. */ evidence: string | null };
/** Where the listing says the employer or its client is based. */
export type Employer = { country: string; preferred: boolean; evidence: string };
export type Shift = 'MORNING' | 'MID' | 'NIGHT' | 'FLEXIBLE';
/** Working hours in Philippine time. `hours` is null when only a shift name was given. */
export type Schedule = { shifts: Shift[]; hours: string | null; /** Only part of those hours is required. */ overlapOnly: boolean; evidence: string };
export type MatchResult = {
  score: number; summary: string; reasons: string[]; concerns: string[]; skillsFound: string[]; missingSkills: string[];
  eligibility: Eligibility;
  /** Null when not stated, which is usual. */
  employer: Employer | null;
  /** Null when not stated, which is usual. */
  schedule: Schedule | null;
  /** Copy of schedule.shifts, always present so it can be filtered. Empty when not stated. */
  shifts: Shift[];
  /** True when only the title, company and location are known. */
  limited: boolean;
  /** Rule-based points per component, and the maximum total allowed. */
  breakdown: { title: number; skills: number; eligibility: number; workplace: number; experience: number; employment: number; employer: number; schedule: number; cap: number };
  version: string; /** 'rules' or the AI model name. */ evaluatedBy: string;
};
