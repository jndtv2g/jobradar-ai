export type JobSource = { provider: 'greenhouse' | 'lever' | 'ashby'; board: string };
export type NormalizedJob = {
  source: string; sourceJobId?: string; url: string; title: string; company: string;
  location?: string; workplaceType?: string; employmentType?: string;
  description: string; publishedAt?: Date;
};
export type MatchResult = { score: number; summary: string; reasons: string[]; skillsFound: string[]; concerns: string[] };
