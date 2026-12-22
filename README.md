# JobRadar AI — MVP v0.1

A personal job-discovery system that polls public job-board endpoints, normalizes and deduplicates listings, scores them against a candidate profile, stores them in PostgreSQL, and sends email alerts for strong matches.

## Architecture

- **Next.js + TypeScript**: dashboard and authenticated-by-secret scan endpoint.
- **Greenhouse / Lever / Ashby**: public company job-board endpoints. Each configured board is a source; this is not a global search API.
- **Prisma + PostgreSQL**: job records, first-seen/discovery timestamps, scan history, scores and notification state.
- **OpenAI Responses API**: optional structured job evaluation. Deterministic scoring remains available without an API key.
- **Resend**: transactional email alerts.
- **External scheduler**: call `POST /api/cron/scan` every 15 minutes with `Authorization: Bearer $CRON_SECRET`.

## Prerequisites

- Node.js 20.9+
- PostgreSQL 15+: either Docker (a Compose file is included) or any local/hosted instance
- Resend account and a verified sender domain for production delivery
- Optional OpenAI API key

## Local setup

```bash
cp .env.example .env
# Edit DATABASE_URL, CRON_SECRET, JOB_SOURCES_JSON and email settings
docker compose up -d   # skip if DATABASE_URL points at another PostgreSQL
npm install
npx prisma generate
npx prisma db push
npm run dev
```

In PowerShell, use `Copy-Item .env.example .env`.

Trigger a scan:

```bash
curl -X POST http://localhost:3000/api/cron/scan \
  -H "Authorization: Bearer YOUR_CRON_SECRET"
```

```powershell
Invoke-RestMethod -Method Post http://localhost:3000/api/cron/scan -Headers @{ Authorization = "Bearer YOUR_CRON_SECRET" }
```

Open http://localhost:3000 for the dashboard.

## Configure job boards

`JOB_SOURCES_JSON` is a JSON array. Example:

```json
[
  {"provider":"greenhouse","board":"example-board-token"},
  {"provider":"lever","board":"example-company-slug"},
  {"provider":"ashby","board":"example-board-name"}
]
```

These identifiers are **company career-board identifiers**, not arbitrary search keywords. Start with companies that publish jobs on these platforms. Add more boards as you identify target employers.

## Email

Set `RESEND_API_KEY`, `ALERT_EMAIL_TO`, and `ALERT_EMAIL_FROM`. Resend requires a verified sending domain for production use. Until email is configured, the scanner still stores matches and logs that email was skipped.

## Schedule every 15 minutes

Configure your hosting provider's cron scheduler to send a POST request to `/api/cron/scan` every 15 minutes and include the bearer secret. Do not rely on a developer laptop staying awake. The endpoint is intentionally protected by `CRON_SECRET`.

## Matching behavior

1. The scanner fetches each configured board.
2. It normalizes records and removes known tracking parameters, fragments and trailing slashes from URLs for deduplication. Other query parameters are kept because they can identify the job (for example `?gh_jid=123`).
3. New jobs get a rule-based score out of 100: title (30), skills (30), Philippines eligibility (20), workplace (10) and experience (10), plus 5 for contractor roles and minus 5 if US time zones are mentioned. The breakdown, scoring version, reasons and concerns are stored with the job.
4. If `OPENAI_API_KEY` is set, AI refines the score and wording for plausible jobs. It cannot override a rejection, and its eligibility claims must quote the listing. API failures fall back to the rules.
5. Jobs meeting `MIN_ALERT_SCORE` are emailed on first discovery. If email is unconfigured or fails, later scans retry while the job is still listed. A crash between sending and recording can still cause a duplicate.

### Philippines eligibility

| Status | Meaning | Effect |
|---|---|---|
| Eligible | The listing names the Philippines or hires worldwide | Full points |
| Unknown | Not stated, conflicting, or only "Remote" or "APAC" | Partial points and a warning |
| Ineligible | Only other countries are listed, or applicants must be based or authorized elsewhere | Capped at 30 |

Remote work is a hard requirement: hybrid and on-site jobs are capped at 40, and jobs that do not say are capped at 60. Non-QA titles are capped at 50. All of these fall below the default alert cutoff of 70.

 These rules read English text and are specific to the Philippines; changing `PROFILE_LOCATION` does not change them. Salary is not scored yet. Existing jobs are not re-scored when the rules or your profile change.

Set skill strength with an optional weight, for example `PROFILE_SKILLS="Katalon:3,SQL"`.

### Timestamp semantics

`publishedAt` depends on the provider, and is empty when the source gives no usable value:

| Provider | Field used | Meaning |
|---|---|---|
| Greenhouse | `first_published` | First publication. Returned by the live API, but not documented for the list endpoint. `updated_at` is never used. |
| Lever | `createdAt` | Posting creation, which may precede publication. Returned by the live API, but undocumented. |
| Ashby | `publishedAt` | When the job was *last* published, per Ashby's docs. |

JobRadar's own discovery time is stored separately. A 15-minute scan cannot guarantee a job is seen within 15 minutes if a source delays publishing or updates its feed.

## Current MVP limitations / next steps

- Board identifiers must be configured manually; this does not yet crawl the whole internet or search LinkedIn.
- Add pagination, retry/backoff, per-source rate limits, and scan concurrency controls before adding many boards.
- Add status reconciliation so previously active listings can be marked closed when absent from a complete source response.
- Add user authentication before exposing the dashboard publicly.
- Add application tracking, filters and editable candidate profile in the UI.
- Add integration tests with mocked provider responses and email delivery.

## Checks

```bash
npm run lint
npm test
npm run build
```

## Security

Never commit `.env`. Keep `CRON_SECRET` and API keys private. Do not use unauthorized scraping or bypass platform access controls.
