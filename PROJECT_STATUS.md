# Project status

Updated 2026-12-22. Update this after each meaningful task.

## Done

| PR | What | State |
|---|---|---|
| #2 to #5 | Scoring, source registry, combined email, docs | Merged |
| #6 | Sources command reads `.env` | Open |
| Task A | One entry per job across sites, with application links | Open, builds on #6 |

The hosted database (Neon, Singapore) is set up with 25 sources. The first real scan stored 1,452 jobs and sent one email with 40 matches through Resend.

Latest checks: lint, type check, build and 91 tests pass. The Task A upgrade was rehearsed on temporary Postgres with live listings.

## Not tested yet

Live OpenAI calls.

## Waiting on the owner

1. Say whether the first email's matches are useful, to tune scoring.
2. Check HiringCafe's terms (see [DECISIONS.md](DECISIONS.md)).

## Next

1. Choose a free host for scans every 15 minutes, with a lock against overlapping scans, retries for failed fetches, and sign-in for the dashboard.
2. Upgrade Next.js 16 and Prisma 7 together, replacing Dependabot's #1.
