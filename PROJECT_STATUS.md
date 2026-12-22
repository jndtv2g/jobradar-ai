# Project status

Updated 2026-12-22. Update this after each meaningful task.

## Done

| PR | What | State |
|---|---|---|
| #2 to #5 | Scoring, source registry, combined email, docs | Merged |
| #6, #7 | `.env` fix; Task A: one entry per job across sites, with application links | Merged |
| #8, #9 | Base to senior roles only, re-scoring, new dashboard | Merged |
| #10 | Sign-in, scan lock, retries, background scans | Merged |
| #11, #12 | Light and dark modes; shift in PH time, with night shifts excluded | Merged |
| #13 | Application status, My jobs, closed jobs hidden | Merged |
| #14 | Application drafts written by Claude, from a saved resume | Merged |
| #15 | Next.js 16 and Prisma 7, with no known vulnerabilities | Merged |
| #16 | Pay in pesos compared with the target; ownership footer | Open |
| Redesign | Radar overview, new cards and job page, animations, phone layout | Open, builds on #16 |

Live at https://jobradar-ai-mu.vercel.app, with scans every 15 minutes from cron-job.org.

The hosted database (Neon, Singapore) is set up with 25 sources. The first real scan stored 1,452 jobs and sent one email with 40 matches through Resend.

Latest checks: lint, type check, build and 258 tests pass. Each database upgrade was rehearsed on temporary Postgres with live listings.

## Not tested yet

Live OpenAI calls, and live Claude calls for application kits.

## Waiting on the owner

1. Say whether the first email's matches are useful, to tune scoring.
2. Check HiringCafe's terms (see [DECISIONS.md](DECISIONS.md)).

## Next

1. Read LinkedIn job-alert emails, so jobs posted only on LinkedIn are covered.
