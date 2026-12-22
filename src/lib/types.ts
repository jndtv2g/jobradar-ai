export const PROVIDERS = ['greenhouse', 'lever', 'ashby', 'himalayas'] as const;
/** `board` is an employer's board identifier, or a search term for Himalayas. */
export type JobSource = { provider: (typeof PROVIDERS)[number]; board: string };
/** `complete` is false when listings may be missing, so absence does not mean a job closed. */
export type FetchResult = { jobs: NormalizedJob[]; complete: boolean; invalid: number };
export type NormalizedJob = {
  source: string; sourceJobId?: string; /** Identifies the job. */ url: string; /** Link to show people, if it must differ from `url`. */ applyUrl?: string; title: string; company: string;
  location?: string; /** Additional locations or countries, beyond `location`. */ locations?: string[]; workplaceType?: string; employmentType?: string;
  description: string; publishedAt?: Date; expiresAt?: Date;
};
export type Eligibility = { status: 'ELIGIBLE' | 'INELIGIBLE' | 'UNKNOWN'; reason: string; /** Text from the listing. */ evidence: string | null };
export type MatchResult = {
  score: number; summary: string; reasons: string[]; concerns: string[]; skillsFound: string[]; missingSkills: string[];
  eligibility: Eligibility;
  /** Rule-based points per component, and the maximum total allowed. */
  breakdown: { title: number; skills: number; eligibility: number; workplace: number; experience: number; employment: number; schedule: number; cap: number };
  version: string; /** 'rules' or the AI model name. */ evaluatedBy: string;
};
