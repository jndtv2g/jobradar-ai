import OpenAI from 'openai';
import type { MatchResult, NormalizedJob } from './types';
import { z } from 'zod';

const ResultSchema = z.object({ score: z.number().int().min(0).max(100), summary: z.string(), reasons: z.array(z.string()), skillsFound: z.array(z.string()), concerns: z.array(z.string()) });
const profile = () => ({
  title: process.env.PROFILE_TITLE ?? 'Senior QA Engineer / QA Automation Engineer / SDET',
  years: Number(process.env.PROFILE_YEARS_EXPERIENCE ?? 7), location: process.env.PROFILE_LOCATION ?? 'Philippines',
  workMode: process.env.PROFILE_WORK_MODE ?? 'Remote preferred',
  skills: (process.env.PROFILE_SKILLS ?? 'Katalon,Cypress,Playwright,API testing,SQL,Salesforce SFCC').split(',').map(s => s.trim()).filter(Boolean),
  minSalary: Number(process.env.PROFILE_MIN_SALARY_PHP ?? 135000), maxSalary: Number(process.env.PROFILE_MAX_SALARY_PHP ?? 185000)
});

export async function scoreJob(job: NormalizedJob): Promise<MatchResult> {
  const p = profile();
  const text = `${job.title} ${job.description}`.toLowerCase();
  const skillsFound = p.skills.filter(skill => text.includes(skill.toLowerCase()));
  const titleFit = /qa|quality assurance|test automation|sdet|software tester/i.test(job.title) ? 30 : 0;
  const skillFit = Math.round((skillsFound.length / Math.max(p.skills.length, 1)) * 45);
  const remoteFit = /remote|anywhere|work from home/i.test(`${job.location ?? ''} ${job.workplaceType ?? ''} ${job.description.slice(0, 1500)}`) ? 15 : 0;
  const experienceFit = /senior|lead|staff|5\+|6\+|7\+|8\+/i.test(`${job.title} ${job.description.slice(0, 3000)}`) ? 10 : 5;
  const fallback: MatchResult = { score: Math.min(100, titleFit + skillFit + remoteFit + experienceFit), summary: 'Deterministic preliminary match based on title, skills, seniority and remote-work signals.', reasons: [`${skillsFound.length} profile skills found`, titleFit ? 'QA-related title' : 'Title is not an obvious QA match', remoteFit ? 'Remote-work signal found' : 'Remote eligibility needs verification'], skillsFound, concerns: job.location && !/philippines|remote|anywhere/i.test(job.location) ? [`Location may not support Philippines-based applicants: ${job.location}`] : [] };

  if (!process.env.OPENAI_API_KEY) return fallback;
  try {
    const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    const response = await client.responses.create({
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
      instructions: 'Evaluate this job against the candidate profile. Be conservative. Do not assume remote work, salary, visa eligibility, or required skills unless explicitly stated. Score role fit, skill overlap, seniority, location eligibility and compensation evidence. Return only the requested structured result.',
      input: JSON.stringify({ candidate: p, job: { title: job.title, company: job.company, location: job.location, workplaceType: job.workplaceType, description: job.description.slice(0, 12000) } }),
      text: { format: { type: 'json_schema', name: 'job_match', strict: true, schema: { type: 'object', additionalProperties: false, properties: { score: { type: 'integer' }, summary: { type: 'string' }, reasons: { type: 'array', items: { type: 'string' } }, skillsFound: { type: 'array', items: { type: 'string' } }, concerns: { type: 'array', items: { type: 'string' } } }, required: ['score','summary','reasons','skillsFound','concerns'] } } }
    });
    const parsed = ResultSchema.safeParse(JSON.parse(response.output_text));
    return parsed.success ? parsed.data : fallback;
  } catch (error) {
    console.error('AI scoring failed; using deterministic score:', error);
    return fallback;
  }
}
