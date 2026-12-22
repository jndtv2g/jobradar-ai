import { assessEligibility } from './eligibility';
import { findEmployer } from './employer';
import type { Profile } from './profile';
import { findSchedule, isNightShift } from './shift';
import type { Eligibility, MatchResult, NormalizedJob } from './types';

/** Bump when scoring behavior changes, so stored scores can be traced to the rules that made them. */
export const SCORING_VERSION = 'rules-10';

const MAX = { title: 30, skills: 30, eligibility: 20, workplace: 10, experience: 10 };
/** Combined skill weight that earns full marks. A listing never names the whole profile. */
const FULL_SKILL_WEIGHT = 6;
const INELIGIBLE_CAP = 30;
const NOT_QA_CAP = 50;
/** Remote work is a hard requirement. */
const NOT_REMOTE_CAP = 40;
/** The listing does not say whether the job is remote: visible on the dashboard, below the alert cutoff. */
const REMOTE_UNCONFIRMED_CAP = 60;
const NIGHT_SHIFT_CAP = 40;
/** "QA" also names call-center, manufacturing and content-review work, which mentions no testing skills. */
const NO_SKILLS_CAP = 60;
/** Base to senior individual-contributor roles only. */
const WRONG_LEVEL_CAP = 40;
/** Skill points when the listing's text is not available: no evidence for or against. */
const UNKNOWN_SKILLS = 12;
const CONTRACTOR_BONUS = 5;
const EMPLOYER_COUNTRY_BONUS = 5;

export type Workplace = 'remote' | 'hybrid' | 'onsite' | 'unknown';
export function scoreCap(isRelevantTitle: boolean, eligibility: Eligibility['status'], workplace: Workplace, hasSkills: boolean, wrongLevel: boolean, nightShift: boolean): number {
  if (eligibility === 'INELIGIBLE') return INELIGIBLE_CAP;
  if (wrongLevel) return WRONG_LEVEL_CAP;
  if (nightShift) return NIGHT_SHIFT_CAP;
  if (workplace === 'hybrid' || workplace === 'onsite') return NOT_REMOTE_CAP;
  if (!isRelevantTitle) return NOT_QA_CAP;
  if (!hasSkills) return NO_SKILLS_CAP;
  return workplace === 'unknown' ? REMOTE_UNCONFIRMED_CAP : 100;
}

const QA_TITLE = /\b(qa|q\.a\.|sdet|quality assurance|quality engineer(?:ing)?|test automation|automation test(?:er|ing)?|(?:software )?test(?:ing)? engineer|software test(?:er|ing)|test (?:analyst|lead)|(?:engineer|development) in test(?:ing)?|tester)\b/i;
const DATA_QUALITY_TITLE = /\bdata quality\b/i;
const OUTSIDE_LEVEL = 'junior|jr|intern(?:ship)?|entry[- ]level|graduate|trainee|associate|lead|leader|principal|(?<!technical )staff|manager|supervisor|director|head|vp|vice president|chief';
const IN_LEVEL = 'senior|sr\\.?|mid(?:dle)?(?:[- ]level)?|intermediate';
const WRONG_LEVEL = new RegExp(`\\b(?:${OUTSIDE_LEVEL})\\b`, 'i');
/** "Senior/Lead" and "Junior to Mid" are also open to the levels you want. */
const LEVEL_RANGE = new RegExp(`\\b(?:${IN_LEVEL})\\s*(?:/|\\bor\\b|\\bto\\b)\\s*(?:${OUTSIDE_LEVEL})\\b|\\b(?:${OUTSIDE_LEVEL})\\s*(?:/|\\bor\\b|\\bto\\b)\\s*(?:${IN_LEVEL})(?![a-z])`, 'i');

/** The level word that puts a title outside base to senior, or null. A title with no level counts as base. */
export const wrongLevel = (title: string) => (LEVEL_RANGE.test(title) ? null : WRONG_LEVEL.exec(title)?.[0] ?? null);
const SENIOR_TITLE = /\b(senior|sr)\b/i;
const US_HOURS = /\b(?:EST|EDT|PST|PDT|MST|MDT|CST|CDT)\b|\b(?:ET|PT)\b (?:hours|time ?zone)|\b(?:Eastern|Pacific|Mountain|Central)(?: or \w+)? (?:[Ss]tandard )?(?:[Tt]ime ?[Zz]?one|[Tt]ime|[Hh]ours)\b|\b(?:US|U\.S\.|USA|American) (?:[Bb]usiness |[Ww]orking )?[Hh]ours\b/;

const word = (source: string) => new RegExp(`(?<![a-z0-9])(?:${source})(?![a-z0-9])`, 'gi');
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** `find` locates the skill; `also` must appear somewhere for the skill to count. */
const ALIASES: Record<string, { find: string; also?: string }> = {
  'java selenium': { find: 'selenium', also: 'java' },
  'c# selenium': { find: 'selenium', also: 'c#|\\.net|nunit' },
  'api testing': { find: 'api (?:test(?:s|ing)?|automation)|test(?:ing)? (?:\\w+ ){0,3}apis?|postman|rest[- ]?assured|refit' },
  'manual testing': { find: 'manual(?:ly)? test(?:s|ing|er)?|test (?:cases?|plans?|scenarios?)|(?:regression|exploratory|smoke|functional|integration|end-to-end|e2e|user acceptance) test(?:s|ing)?' },
  'sql': { find: 'sql|postgresql|mysql|t-sql|pl/sql' },
  'javascript': { find: 'javascript|js' },
  'salesforce sfcc': { find: 'sfcc|salesforce commerce(?: cloud)?|demandware' },
  'erp testing': { find: 'erp|peoplesoft' },
  // Not the peso, as in "PHP 80,000" or "80,000 PHP".
  'php': { find: '(?<!\\d[k ]?\\s?)php(?!\\s*[\\d₱])' }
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

/** Direct statements about this role. Boilerplate such as "roles may be on-site, remote, or hybrid" does not match. */
const NOT_REALLY_REMOTE = /\b(?:(?:hybrid|on-?site) (?:work )?(?:set-?up|arrangement|schedule|role|position)|(?:set-?up|arrangement|schedule|location)\s*[:\-]\s*(?:hybrid|on-?site)|\d (?:days?|x|times) (?:a |per )?(?:week |month )?(?:in (?:the |our )?office|on-?site|rto)|must (?:be able to )?report (?:on-?site|to (?:the|our) office))\b/i;
export function assessWorkplace(job: NormalizedJob): Workplace {
  const declared = (job.workplaceType ?? '').toLowerCase().replace(/[^a-z]/g, '');
  if (declared === 'remote' && NOT_REALLY_REMOTE.test(job.description)) return 'unknown';
  if (declared === 'remote' || declared === 'hybrid' || declared === 'onsite') return declared;
  const heading = `${job.title} ${job.location ?? ''}`;
  if (/\bhybrid\b/i.test(heading)) return 'hybrid';
  if (/\b(remote|anywhere|worldwide|distributed|home[- ]based)\b/i.test(heading)) return 'remote';
  // Body text is weaker evidence, so accept only direct statements about this role.
  if (/\b(?:hybrid (?:role|position|work|schedule)|days? (?:a|per) week in (?:the |our )?office)\b/i.test(job.description)) return 'hybrid';
  if (/\b(?:fully|100%|completely) remote\b|\bremote (?:role|position|job|opportunity)\b|\b(?:role|position|job) is remote\b/i.test(job.description)) return 'remote';
  return 'unknown';
}

/** Body text must describe this role: "independent contractor" alone also appears in legal boilerplate. */
const CONTRACTOR_TEXT = /\b(?:as an? (?:independent )?contractor|(?:independent contractor|contractor|(?<!smart )contract|freelance|b2b) (?:role|position|basis|agreement|engagement|opportunity)|b2b contract)\b/i;
const isContractor = (job: NormalizedJob) => /\b(?:(?<!smart )contract(?:or)?|freelance|b2b)\b/i.test(`${job.title} ${job.employmentType ?? ''}`) || CONTRACTOR_TEXT.test(job.description);

function requiredYears(text: string): number | null {
  const years = [...text.matchAll(/\b(\d{1,2})\s*(?:\+|(?:-|–|to)\s*\d{1,2})?\s*\+?\s*(?:years|yrs)\b(?=[^.!?]{0,60}\b(?:experience|qa|testing|automation)\b)/gi)].map(m => Number(m[1])).filter(n => n > 0 && n <= 20);
  return years.length ? Math.max(...years) : null;
}

/** Pure and deterministic: the same job and profile always give the same result. */
export function scoreDeterministically(job: NormalizedJob, profile: Profile): MatchResult {
  const reasons: string[] = [], concerns: string[] = [];
  const text = `${job.title}. ${job.description}`;

  const isQa = QA_TITLE.test(job.title) && !/\bpenetration\b/i.test(job.title), isDataQuality = DATA_QUALITY_TITLE.test(job.title);
  const title = isQa ? MAX.title : isDataQuality ? 20 : 0;
  const level = wrongLevel(job.title);
  if (level) concerns.push(`Level is outside base to senior: "${level}"`);
  if (title) reasons.push(isQa ? 'QA/testing title' : 'Data quality title'); else concerns.push('Title is not a QA role');

  const found = profile.skills.map(skill => ({ ...skill, need: findSkill(text, skill.name) })).filter(s => s.need);
  const required = found.filter(s => s.need === 'required'), preferred = found.filter(s => s.need === 'preferred');
  const weight = required.reduce((n, s) => n + s.weight, 0) + preferred.reduce((n, s) => n + s.weight / 2, 0);
  const limited = !job.description.trim();
  const skills = limited ? UNKNOWN_SKILLS : Math.round(Math.min(1, weight / FULL_SKILL_WEIGHT) * MAX.skills);
  if (required.length) reasons.push(`Your skills it asks for: ${required.map(s => s.name).join(', ')}`);
  if (preferred.length) reasons.push(`Your skills it lists as a plus: ${preferred.map(s => s.name).join(', ')}`);
  if (limited) concerns.push('Only the title, company and location are known. Open the listing to check skills, shift and pay');
  else if (!found.length) concerns.push('None of your listed skills are mentioned');
  const known = new Set(profile.skills.map(s => s.name.toLowerCase()));
  const missingSkills = OTHER_TOOLS.filter(tool => !known.has(tool.toLowerCase()) && findSkill(text, tool) === 'required');
  if (missingSkills.length) concerns.push(`Mentioned but not in your profile: ${missingSkills.join(', ')}`);

  const eligibility = assessEligibility(job);
  const eligibilityPoints = { ELIGIBLE: MAX.eligibility, UNKNOWN: 8, INELIGIBLE: 0 }[eligibility.status];
  (eligibility.status === 'ELIGIBLE' ? reasons : concerns).push(eligibility.reason);

  const place = assessWorkplace(job);
  const workplace = { remote: MAX.workplace, unknown: 4, hybrid: 0, onsite: 0 }[place];
  if (place === 'remote') reasons.push('Remote role');
  else concerns.push({ unknown: 'Remote work is not confirmed', hybrid: 'Hybrid; you require fully remote', onsite: 'On-site; you require fully remote' }[place]);

  const years = requiredYears(job.description);
  let experience = SENIOR_TITLE.test(job.title) || years !== null ? MAX.experience : 7;
  if (level) experience = 0;
  else if (years !== null && years > profile.years) { experience = 3; concerns.push(`Asks for ${years}+ years; you have about ${profile.years}`); }
  else if (years !== null) reasons.push(`Asks for ${years}+ years, within your experience`);

  const employment = isContractor(job) ? CONTRACTOR_BONUS : 0;
  if (employment) reasons.push('Contractor role, which you prefer');

  const employer = findEmployer(job.description, profile.employerCountries);
  const employerPoints = employer?.preferred ? EMPLOYER_COUNTRY_BONUS : 0;
  if (employer?.preferred) reasons.push(`Employer or client in ${employer.country}, which you prefer`);

  const hours = findSchedule(job);
  let schedule = 0;
  if (hours) {
    if (hours.shifts.every(s => s === 'NIGHT')) { schedule = -5; concerns.push(`${hours.overlapOnly ? 'Partly night hours' : 'Night shift'} in the Philippines${hours.hours ? `: ${hours.hours}` : ''}`); }
  } else if (US_HOURS.test(`${job.location ?? ''}. ${job.description}`)) { schedule = -5; concerns.push('Mentions US time zones; check the required overlap'); }
  if (/part[- ]?time|intern|temporary/i.test(job.employmentType ?? '')) concerns.push(`Employment type: ${job.employmentType}`);

  const cap = scoreCap(title > 0, eligibility.status, place, found.length > 0 || limited, level !== null, isNightShift(hours));
  const score = Math.max(0, Math.min(cap, title + skills + eligibilityPoints + workplace + experience + employment + employerPoints + schedule));
  const eligibilityText = { ELIGIBLE: 'open to the Philippines', UNKNOWN: 'Philippines eligibility unconfirmed', INELIGIBLE: 'not open to the Philippines' }[eligibility.status];
  return {
    score, summary: `${title ? 'QA-related role' : 'Not a QA role'}, ${eligibilityText}, ${limited ? 'details not available' : `${found.length} of your skills mentioned`}.`,
    reasons, concerns, skillsFound: found.map(s => s.name), missingSkills, eligibility, employer, schedule: hours, shifts: hours?.shifts ?? [], limited,
    breakdown: { title, skills, eligibility: eligibilityPoints, workplace, experience, employment, employer: employerPoints, schedule, cap },
    version: SCORING_VERSION, evaluatedBy: 'rules'
  };
}
