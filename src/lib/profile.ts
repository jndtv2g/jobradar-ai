import { z } from 'zod';

export type ProfileSkill = { name: string; weight: number };

const DEFAULT_SKILLS = 'Katalon:3,Cypress:2,Java Selenium:2,C# Selenium:2,Selenium:1,Playwright:1,API testing:2,Manual testing:2,SQL:1,TypeScript:1,JavaScript:1,Salesforce SFCC:2,ERP testing:2,Magento:1,Shopify:1';

/** "Katalon:3,SQL" becomes Katalon at weight 3 and SQL at the default weight of 1. */
export function parseSkills(value: string): ProfileSkill[] {
  return value.split(',').map(entry => entry.trim()).filter(Boolean).map(entry => {
    const match = /^(.*?)\s*:\s*(\d+(?:\.\d+)?)$/.exec(entry);
    return match ? { name: match[1], weight: Number(match[2]) } : { name: entry, weight: 1 };
  });
}

const number = (value: string | undefined, fallback: number) => z.coerce.number().nonnegative().catch(fallback).parse(value || fallback);

export function loadProfile() {
  const env = process.env;
  return {
    title: env.PROFILE_TITLE || 'Senior QA Engineer / QA Automation Engineer / SDET',
    years: number(env.PROFILE_YEARS_EXPERIENCE, 7),
    location: env.PROFILE_LOCATION || 'Philippines',
    workMode: env.PROFILE_WORK_MODE || 'Remote preferred',
    employerCountries: (env.PROFILE_EMPLOYER_COUNTRIES || 'US,EU,UK,AU,NZ,CA,SG').split(',').map(c => c.trim().toUpperCase()).filter(Boolean),
    skills: parseSkills(env.PROFILE_SKILLS || DEFAULT_SKILLS),
    minSalaryPhpMonthly: number(env.PROFILE_MIN_SALARY_PHP, 135000),
    maxSalaryPhpMonthly: number(env.PROFILE_MAX_SALARY_PHP, 185000)
  };
}
export type Profile = ReturnType<typeof loadProfile>;
