# Project status

Updated 2026-12-22. Update this after each meaningful task.

## Done

| PR | What | State |
|---|---|---|
| #2 to #5 | Scoring, source registry, combined email, docs | Merged |
| #6, #7 | `.env` fix; Task A: one entry per job across sites, with application links | Merged |
| Level rule | Base to senior roles only; stored jobs re-scored when rules or profile change | Open |
| Dashboard | Dark card layout, job details, search, sources and scan history | Open, builds on the level rule |

The hosted database (Neon, Singapore) is set up with 25 sources. The first real scan stored 1,452 jobs and sent one email with 40 matches through Resend.

Latest checks: lint, type check, build and 123 tests pass. Each database upgrade was rehearsed on temporary Postgres with live listings.

## Not tested yet

Live OpenAI calls.

## Waiting on the owner

1. Say whether the first email's matches are useful, to tune scoring.
2. Check HiringCafe's terms (see [DECISIONS.md](DECISIONS.md)).

## Next

1. Choose a free host for scans every 15 minutes, with a lock against overlapping scans, retries for failed fetches, and sign-in for the dashboard.
2. Upgrade Next.js 16 and Prisma 7 together, replacing Dependabot's #1.
