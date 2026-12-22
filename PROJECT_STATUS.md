# Project status

Updated 2026-12-22. Update this after each meaningful task.

## Done

| PR | What | State |
|---|---|---|
| (on `main`) | Working baseline: builds, lints, tested | Merged |
| #2 | Philippines eligibility and weighted scoring; remote required, contractor preferred | Open |
| #3 | Source registry, Himalayas search, 25 starter sources, migrations | Open, builds on #2 |
| #4 | One email per scan, employer-country boost | Open, builds on #3 |

Latest checks on #4: lint, type check, build and 86 tests pass. A full scan ran on temporary Postgres with a fake mail server.

## Not tested yet

Hosted database, real email delivery, live OpenAI calls.

## Waiting on the owner

1. Merge #2, #3 and #4, in that order.
2. Create a hosted Postgres database and a Resend account, and fill in `.env`.
3. Approve or change [Task A](TASKS/A-application-routing.md).
4. Check HiringCafe's terms (see [DECISIONS.md](DECISIONS.md)).

## Next

1. First real scan on the hosted database.
2. Task A, once approved.
3. Scheduled scans every 15 minutes, a lock against overlapping scans, and retries for failed fetches.
4. Sign-in before the dashboard is public.
