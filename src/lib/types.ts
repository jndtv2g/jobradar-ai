export type JobSource = { provider: 'greenhouse' | 'lever' | 'ashby'; board: string };
export type NormalizedJob = {
  source: string; sourceJobId?: string; url: string; title: string; company: string;
  location?: string; /** Additional locations or countries, beyond `location`. */ locations?: string[]; workplaceType?: string; employmentType?: string;
  description: string; publishedAt?: Date;
};
export type Eligibility = { status: 'ELIGIBLE' | 'INELIGIBLE' | 'UNKNOWN'; reason: string; /** Text from the listing. */ evidence: string | null };
export type MatchResult = {
  score: number; summary: string; reasons: string[]; concerns: string[]; skillsFound: string[]; missingSkills: string[];
  eligibility: Eligibility;
  /** Rule-based points per component, and the maximum total allowed. */
  breakdown: { title: number; skills: number; eligibility: number; workplace: number; experience: number; employment: number; schedule: number; cap: number };
  version: string; /** 'rules' or the AI model name. */ evaluatedBy: string;
};
