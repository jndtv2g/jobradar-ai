import { assessEligibility } from './eligibility';
import type { Profile } from './profile';
import type { Eligibility, MatchResult, NormalizedJob } from './types';

/** Bump when scoring behavior changes, so stored scores can be traced to the rules that made them. */
export const SCORING_VERSION = 'rules-2';

const MAX = { title: 30, skills: 30, eligibility: 20, workplace: 10, experience: 10 };
/** Combined skill weight that earns full marks. A listing never names the whole profile. */
const FULL_SKILL_WEIGHT = 6;
const INELIGIBLE_CAP = 30;
const NOT_QA_CAP = 50;
/** Neither remote work nor Philippines eligibility is confirmed, e.g. an office job listed only as "London". */
const UNCONFIRMED_CAP = 60;

export type Workplace = 'remote' | 'hybrid' | 'onsite' | 'unknown';
export function scoreCap(isRelevantTitle: boolean, eligibility: Eligibility['status'], workplace: Workplace): number {
  if (eligibility === 'INELIGIBLE') return INELIGIBLE_CAP;
  if (!isRelevantTitle) return NOT_QA_CAP;
  return eligibility === 'UNKNOWN' && workplace !== 'remote' ? UNCONFIRMED_CAP : 100;
}

const QA_TITLE = /\b(qa|q\.a\.|sdet|quality assurance|quality engineer(?:ing)?|test automation|automation test(?:er|ing)?|(?:software )?test(?:ing)? engineer|software test(?:er|ing)|engineer in test|tester)\b/i;
const DATA_QUALITY_TITLE = /\bdata quality\b/i;
const MANAGEMENT_TITLE = /\b(manager|director|head of|vp|vice president)\b/i;
const JUNIOR_TITLE = /\b(junior|jr|intern(?:ship)?|entry[- ]level|graduate|trainee)\b/i;
const SENIOR_TITLE = /\b(senior|sr|lead|staff|principal)\b/i;
const US_HOURS = /\b(?:EST|EDT|PST|PDT|MST|MDT|CST|CDT)\b|\b(?:ET|PT)\b (?:hours|time ?zone)|\b(?:Eastern|Pacific|Mountain|Central)(?: or \w+)? (?:[Ss]tandard )?(?:[Tt]ime ?[Zz]?one|[Tt]ime|[Hh]ours)\b|\bUS (?:business |working )?hours\b/;

const word = (source: string) => new RegExp(`(?<![a-z0-9])(?:${source})(?![a-z0-9])`, 'gi');
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** `find` locates the skill; `also` must appear somewhere for the skill to count. */
const ALIASES: Record<string, { find: string; also?: string }> = {
  'java selenium': { find: 'selenium', also: 'java' },
  'c# selenium': { find: 'selenium', also: 'c#|\\.net|nunit' },
  'api testing': { find: 'api (?:test(?:s|ing)?|automation)|test(?:ing)? (?:\\w+ ){0,3}apis?|postman|rest[- ]?assured|refit' },
  'sql': { find: 'sql|postgresql|mysql|t-sql|pl/sql' },
  'javascript': { find: 'javascript|js' },
  'salesforce sfcc': { find: 'sfcc|salesforce commerce(?: cloud)?|demandware' },
  'erp testing': { find: 'erp|peoplesoft' }
};
/** Common QA-stack tools. Those absent from the profile are reported, never penalized: "Java or Python" is a choice. */
const OTHER_TOOLS = ['Appium', 'Python', 'Ruby', 'Kotlin', 'Swift', 'PHP', 'WebdriverIO', 'TestCafe', 'Robot Framework', 'Tosca', 'Ranorex', 'JMeter', 'k6', 'Gatling', 'LoadRunner', 'Kubernetes', 'AWS', 'Azure', 'GraphQL', 'Cucumber'];

const SECTION = /(nice[- ]to[- ]haves?|bonus points|good to have|preferred (?:qualifications|skills|experience)|bonus:)|requirements|qualifications|responsibilities|must[- ]haves?|required|what you['’]ll|benefits|about (?:us|you|the)/gi;

/** 'preferred' only if every mention sits in a nice-to-have section or is marked as a plus. */
function findSkill(text: string, name: string): 'required' | 'preferred' | null {
  const alias = ALIASES[name.toLowerCase()] ?? { find: escape(name) };
  if (alias.also && !word(alias.also).test(text)) return null;
  const mentions = [...text.matchAll(word(alias.find))];
  if (!mentions.length) return null;
  const sections = [...text.matchAll(SECTION)];
  const optional = mentions.every(m => {
    const section = sections.filter(s => s.index < m.index).at(-1);
    const rest = text.slice(m.index, m.index + 80).split(/[.;!?]/)[0];
    return Boolean(section?.[1]) || /\b(?:a plus|preferred|nice to have|bonus)\b/i.test(rest);
  });
  return optional ? 'preferred' : 'required';
}

export function assessWorkplace(job: NormalizedJob): Workplace {
  const declared = (job.workplaceType ?? '').toLowerCase().replace(/[^a-z]/g, '');
  if (declared === 'remote' || declared === 'hybrid' || declared === 'onsite') return declared;
  const heading = `${job.title} ${job.location ?? ''}`;
  if (/\bhybrid\b/i.test(heading)) return 'hybrid';
  if (/\b(remote|anywhere|worldwide|distributed|home[- ]based)\b/i.test(heading)) return 'remote';
  // Body text is weaker evidence, so accept only direct statements about this role.
  if (/\b(?:hybrid (?:role|position|work|schedule)|days? (?:a|per) week in (?:the |our )?office)\b/i.test(job.description)) return 'hybrid';
  if (/\b(?:fully|100%|completely) remote\b|\bremote (?:role|position|job|opportunity)\b|\b(?:role|position|job) is remote\b/i.test(job.description)) return 'remote';
  return 'unknown';
}

function requiredYears(text: string): number | null {
  const years = [...text.matchAll(/\b(\d{1,2})\s*(?:\+|(?:-|–|to)\s*\d{1,2})?\s*\+?\s*(?:years|yrs)\b(?=[^.!?]{0,60}\b(?:experience|qa|testing|automation)\b)/gi)].map(m => Number(m[1])).filter(n => n > 0 && n <= 20);
  return years.length ? Math.max(...years) : null;
}

/** Pure and deterministic: the same job and profile always give the same result. */
export function scoreDeterministically(job: NormalizedJob, profile: Profile): MatchResult {
  const reasons: string[] = [], concerns: string[] = [];
  const text = `${job.title}. ${job.description}`;

  const isQa = QA_TITLE.test(job.title) && !/\bpenetration\b/i.test(job.title), isDataQuality = DATA_QUALITY_TITLE.test(job.title);
  let title = isQa ? MAX.title : isDataQuality ? 20 : 0;
  if (title && MANAGEMENT_TITLE.test(job.title)) { title = 10; concerns.push('People-management title; you prefer individual-contributor roles'); }
  if (title) reasons.push(isQa ? 'QA/testing title' : 'Data quality title'); else concerns.push('Title is not a QA role');

  const found = profile.skills.map(skill => ({ ...skill, need: findSkill(text, skill.name) })).filter(s => s.need);
  const required = found.filter(s => s.need === 'required'), preferred = found.filter(s => s.need === 'preferred');
  const weight = required.reduce((n, s) => n + s.weight, 0) + preferred.reduce((n, s) => n + s.weight / 2, 0);
  const skills = Math.round(Math.min(1, weight / FULL_SKILL_WEIGHT) * MAX.skills);
  if (required.length) reasons.push(`Your skills it asks for: ${required.map(s => s.name).join(', ')}`);
  if (preferred.length) reasons.push(`Your skills it lists as a plus: ${preferred.map(s => s.name).join(', ')}`);
  if (!found.length) concerns.push('None of your listed skills are mentioned');
  const known = new Set(profile.skills.map(s => s.name.toLowerCase()));
  const missingSkills = OTHER_TOOLS.filter(tool => !known.has(tool.toLowerCase()) && findSkill(text, tool) === 'required');
  if (missingSkills.length) concerns.push(`Mentioned but not in your profile: ${missingSkills.join(', ')}`);

  const eligibility = assessEligibility(job);
  const eligibilityPoints = { ELIGIBLE: MAX.eligibility, UNKNOWN: 8, INELIGIBLE: 0 }[eligibility.status];
  (eligibility.status === 'ELIGIBLE' ? reasons : concerns).push(eligibility.reason);

  const place = assessWorkplace(job);
  const workplace = { remote: MAX.workplace, unknown: 4, hybrid: 3, onsite: 0 }[place];
  if (place === 'remote') reasons.push('Remote role');
  else concerns.push({ unknown: 'Remote work is not confirmed', hybrid: 'Hybrid, not fully remote', onsite: 'On-site role' }[place]);

  const years = requiredYears(job.description);
  let experience = SENIOR_TITLE.test(job.title) || years !== null ? MAX.experience : 7;
  if (JUNIOR_TITLE.test(job.title)) { experience = 0; concerns.push('Junior-level title'); }
  else if (years !== null && years > profile.years) { experience = 3; concerns.push(`Asks for ${years}+ years; you have about ${profile.years}`); }
  else if (years !== null) reasons.push(`Asks for ${years}+ years, within your experience`);

  let schedule = 0;
  if (US_HOURS.test(`${job.location ?? ''}. ${job.description}`)) { schedule = -5; concerns.push('Mentions US time zones; check the required overlap'); }
  if (/part[- ]?time|intern|temporary/i.test(job.employmentType ?? '')) concerns.push(`Employment type: ${job.employmentType}`);

  const cap = scoreCap(title > 0, eligibility.status, place);
  const score = Math.max(0, Math.min(cap, title + skills + eligibilityPoints + workplace + experience + schedule));
  const eligibilityText = { ELIGIBLE: 'open to the Philippines', UNKNOWN: 'Philippines eligibility unconfirmed', INELIGIBLE: 'not open to the Philippines' }[eligibility.status];
  return {
    score, summary: `${title ? 'QA-related role' : 'Not a QA role'}, ${eligibilityText}, ${found.length} of your skills mentioned.`,
    reasons, concerns, skillsFound: found.map(s => s.name), missingSkills, eligibility,
    breakdown: { title, skills, eligibility: eligibilityPoints, workplace, experience, schedule, cap },
    version: SCORING_VERSION, evaluatedBy: 'rules'
  };
}
