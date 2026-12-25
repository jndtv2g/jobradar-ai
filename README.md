# JobRadar AI - MVP v0.1

A personal job-discovery system that polls public job-board endpoints, normalizes and deduplicates listings, scores them against a candidate profile, stores them in PostgreSQL, and sends email alerts for strong matches.

## Architecture

- **Next.js + TypeScript**: dashboard and authenticated-by-secret scan endpoint.
- **Greenhouse / Lever / Ashby**: public company job-board endpoints. Each configured board is a source; this is not a global search API.
- **Himalayas**: public search API for remote jobs.
- **Prisma + PostgreSQL**: job records, first-seen/discovery timestamps, scan history, scores and notification state.
- **OpenAI Responses API**: optional structured job evaluation. Deterministic scoring remains available without an API key.
- **Resend**: transactional email alerts.
- **External scheduler**: call `POST /api/cron/scan` every 15 minutes with `Authorization: Bearer $CRON_SECRET`.

## Prerequisites

- Node.js 20.19+
- PostgreSQL 15+: either Docker (a Compose file is included) or any local/hosted instance
- Resend account and a verified sender domain for production delivery
- Optional OpenAI API key

## Local setup

```bash
cp .env.example .env
# Edit DATABASE_URL, CRON_SECRET and email settings
docker compose up -d   # skip if DATABASE_URL points at another PostgreSQL
npm install
npm run db:migrate   # with Neon, switches from the pooled to the direct address by itself
npm run sources -- seed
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

Open http://localhost:3000 for the dashboard: **Jobs** (matches, near misses worth checking, jobs you are tracking, and everything found), **Sources** and **Scans**.

## Job sources

Sources live in the database. JobRadar sees only the boards and searches listed there, not the whole job market.

```bash
npm run sources -- seed                          # add the starter list
npm run sources -- list
npm run sources -- check greenhouse canonical    # preview a board without saving it
npm run sources -- add greenhouse canonical hires-global
npm run sources -- disable greenhouse canonical  # stops scanning, keeps history
```

| Provider | What the second value means | Checked every |
|---|---|---|
| `greenhouse`, `lever`, `ashby` | An employer's board identifier | 15 minutes |
| `himalayas` | A search term, limited to remote jobs open to the Philippines | 60 minutes |
| `linkedin` | Only a label. Reads forwarded job-alert emails; added by itself when set up | 15 minutes |

**Finding an employer's board:** open its careers page and follow a job link. The identifier is the part after the domain in `job-boards.greenhouse.io/<board>`, `jobs.lever.co/<board>` or `jobs.ashbyhq.com/<board>`. Then run `check`, which fails if the board does not exist and shows how many of its jobs are remote and open to the Philippines.

The starter list in `prisma/sources.json` was chosen on 2026-12-22 by checking live listings, so it will age.

**Himalayas terms:** credit Himalayas, keep its apply links unchanged, hide expired jobs, and do not republish its listings. The dashboard and emails follow this. Check the [API terms](https://himalayas.app/api) before making the dashboard public.

`JOB_SOURCES_JSON` still works: its entries are added to the database on the next scan.

### LinkedIn job alerts

JobRadar never contacts LinkedIn. It reads the job-alert emails LinkedIn sends you, which Gmail forwards to a private Resend address.

1. **LinkedIn:** create alerts for your searches (up to 20). Choose **Daily** and email. Leave the experience filter off, because employers often mislabel it.
2. **Resend:** under **Emails > Receiving**, open the menu and copy the **Receiving address**. Use any hard-to-guess name before the `@`, and keep it private.
3. **Resend:** create a second API key with **Full access**, and set it as `RESEND_INBOUND_API_KEY`. The sending key cannot read email.
4. **Gmail:** in **Settings > Forwarding and POP/IMAP**, add that address. Open Gmail's confirmation message in Resend's Receiving list and follow its link.
5. **Gmail:** leave forwarding of all mail **disabled**. Search for `from:jobalerts-noreply@linkedin.com`, create a filter, and choose **Forward it to** that address.

**What to know**

- LinkedIn sends alerts daily or weekly, so these jobs arrive up to a day late.
- Alerts contain only a title, company and location. Shift, pay and skills stay unknown until you open the listing. If another site has the same job in full, that version is used.
- Remote, level and location rules still apply. LinkedIn jobs are shown for 14 days, since alerts never say when a job closes.
- Only emails from LinkedIn's alert address that pass their signature check are opened. The links in them carry personal sign-in tokens, so JobRadar keeps only the job number.
- Received emails count toward Resend's free limit of 100 a day, together with sent ones.

## Email

Each scan sends at most one email, listing every new match with the best first. A job found on several sources appears once, with a link to each. If sending fails, the matches are retried when their source is next checked. An email lists up to 40 jobs, and the rest follow later.

Set these in `.env`:

| Setting | Value |
|---|---|
| `RESEND_API_KEY` | From your [Resend](https://resend.com) account |
| `ALERT_EMAIL_TO` | Where alerts go |
| `ALERT_EMAIL_FROM` | `JobRadar AI <onboarding@resend.dev>`, or an address on a domain you verified |

**Without your own domain:** `onboarding@resend.dev` can only send to the address you signed up to Resend with, so sign up with the inbox that should receive alerts. Resend describes this as [for testing](https://resend.com/docs/knowledge-base/403-error-resend-dev-domain); verify a domain if delivery becomes unreliable.

**Sorting in Gmail:** search for `subject:"[JobRadar]"`, choose **Show search options**, then **Create filter**, and apply a label. Skip "archive" if you still want alerts in your inbox.

Until email is configured, matches are stored but not sent, and the first email will include them if they are still listed.

## Notifications

Each scan can also send one notification to your phone or computer, using the same `MIN_ALERT_SCORE` as email. Email and notifications do not depend on each other.

1. Run `npm run db:migrate` against the production database **before** deploying this version. Without it, the dashboard stops working.
2. Make a key pair with `npx web-push generate-vapid-keys`. Set `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` in Vercel under Production, then redeploy. Keep the private key secret, and keep the same pair: a new one turns notifications off on every device.
3. On each device, open **Profile**, choose **Turn on for this device**, then **Send a test**. An iPhone or iPad needs iOS 16.4 or later and JobRadar [installed](#install-as-an-app).

Tapping a notification opens the job, or the list if there are several. Job titles and companies pass through Apple, Google or Mozilla encrypted, so only your device can read them. Failures are listed on the **Scans** page.

## Deploy with scans every 15 minutes

Both services are free. Vercel hosts the app, and [cron-job.org](https://cron-job.org) triggers the scans, because Vercel's free scheduler runs only once a day.

1. **Database:** run `npm run db:migrate` whenever a release adds a migration. Vercel does not do this.
2. **Vercel:** import the GitHub repository and add these **Production** environment variables before deploying: `DATABASE_URL`, `CRON_SECRET`, `DASHBOARD_PASSWORD`, `RESEND_API_KEY`, `ALERT_EMAIL_TO`, `ALERT_EMAIL_FROM`. Add `RESEND_INBOUND_API_KEY` for LinkedIn alerts, `ANTHROPIC_API_KEY` for application kits, the `VAPID_*` keys for notifications, and any `PROFILE_*` or `MIN_ALERT_SCORE` values you changed.
3. **cron-job.org:** create a job for `https://<your-app>.vercel.app/api/cron/scan`, every 15 minutes, method `POST`, with the header `Authorization: Bearer <CRON_SECRET>`.

The scan endpoint replies at once and works in the background, since cron-job.org stops waiting after 30 seconds. Check the **Scans** page for results. Only one scan runs at a time; if one is killed, the next can start within 6 minutes.

### Sign-in

The deployed dashboard needs `DASHBOARD_PASSWORD` (at least 12 characters). Without it the site refuses to open. Sessions last 30 days, and changing the password signs everyone out. Failed attempts are slowed down but not locked out, so use a long random password. Local development needs no password unless you set one.

### Install as an app

Open the deployed site and sign in, then:

- **iPhone or iPad (Safari):** Share, then **Add to Home Screen**. The app keeps its own sign-in, so enter the password once more.
- **Android (Chrome):** menu, then **Add to Home screen** or **Install app**.
- **Mac or Windows (Chrome or Edge):** the install icon in the address bar. In Safari on a Mac: **File**, then **Add to Dock**.

It updates with each deployment. Without a connection it shows an offline page; jobs are never stored on the device. Change the version in `public/sw.js` whenever `public/offline.html` changes.

## Matching behavior

1. The scanner fetches each enabled source that is due, retrying timeouts, rate limits and server errors up to twice. One failing source does not stop the others.
2. It normalizes records and removes known tracking parameters, fragments and trailing slashes from URLs for deduplication. Other query parameters are kept because they can identify the job (for example `?gh_jid=123`).
3. New jobs get a rule-based score out of 100: title (30), skills (30), Philippines eligibility (20), workplace (10) and experience (10), plus 5 for contractor roles, plus 5 if the listing says the employer or client is in a country from `PROFILE_EMPLOYER_COUNTRIES`, and minus 5 for a partial night overlap, or if US time zones are mentioned without clear hours. The breakdown, scoring version, reasons and concerns are stored with the job.
4. If `OPENAI_API_KEY` is set, AI refines the score and wording for plausible jobs. It cannot override a rejection, and its eligibility claims must quote the listing. API failures fall back to the rules.
5. Jobs meeting `MIN_ALERT_SCORE` go into one email per scan. A repeat of the same email after a crash is dropped by Resend, unless the list of matches has changed.

### Where a job was found, and how to apply

A job found on several sites is one entry with a link to each. If the sites disagree, the listing with the better score supplies the details, so a role shown as US-only on one site is not missed when another lists it as open to the Philippines. Identical titles on the *same* site stay separate, since they are usually different openings.

| Source | Application link |
|---|---|
| Lever, Ashby | Provided, shown as "Apply" |
| Greenhouse | The listing page includes the form |
| Himalayas | Not stated, so only the listing is linked |

### Tracking applications

Set a status on any job: Saved, Applied, Interviewing, Offer, Rejected or Not interested. It then moves from **Matches** to **My jobs** and is no longer emailed. Choose **Stop tracking** to undo.

### Application kits

On a job's page, **Prepare application** asks Claude for a draft: which experience to put first, a cover letter, answers to likely questions, gaps to be honest about, and questions for the employer. You review it, edit it and submit it yourself. JobRadar never applies for you.

**Setup**

1. Create an account in the [Claude Console](https://platform.claude.com), add credit and set a monthly spending limit. This is separate from a Claude subscription.
2. Create an API key and set `ANTHROPIC_API_KEY` in `.env`, and in Vercel under Production, then redeploy.
3. On the **Profile** page, upload your resume as a PDF, correct the text, fill in your standard answers and save.

**What to know**

- **Cost:** roughly $0.10 a draft with Claude Opus 5.6, only when you press the button. Each draft shows its estimated cost. There is a limit of 25 drafts a day.
- **Accuracy:** each suggestion must quote your resume. A quote that is not really there is flagged in red. The cover letter and answers are not checked this way, so read them carefully.
- **Privacy:** your resume text, standard answers and the job listing are sent to Anthropic, which keeps data for 30 days for this model. The text and drafts are stored in your database, and the PDF is not. **Delete my data** on the Profile page removes them all.

### Closed jobs

Closed jobs are hidden, except those you track, which are marked **Listing closed**. They reappear if the listing returns.

- **Greenhouse, Lever and Ashby:** a job closes when it is missing from a complete check at least 40 minutes after it was last seen.
- **Himalayas:** a job missing from searches for 2.5 hours is looked up by itself, and closes only if Himalayas says it is gone.
- A job on several sites closes only when all of them drop it. A failed or incomplete check never closes anything.

### Pay

Pay is shown as listed, then converted to pesos a month and compared with `PROFILE_MIN_SALARY_PHP` and `PROFILE_MAX_SALARY_PHP`:

| Result | Meaning |
|---|---|
| Below your target | Even the top of the range is under your minimum |
| Top end reaches your target | The range starts below your minimum but crosses it |
| Within / Above your target | The range starts at or above your minimum |
| Unclear | The figures cannot be right as listed, such as "$1,000 a year" |
| Not stated | Most listings |

Hourly pay assumes 173 hours a month and says "if full-time". Exchange rates come from [Frankfurter](https://frankfurter.dev) (European Central Bank), updated about once a day. Pay is read from the source's own fields, or from the description when it gives an amount, currency and period together. A plain "$" is taken as US dollars unless another dollar country is mentioned. Pay does not affect the match score.

### Shifts in Philippine time

Working hours are converted to PH time and can be filtered on the dashboard:

| Shift | Starts (PH time) | Example |
|---|---|---|
| Morning | 4 AM to 11 AM | Australian business hours |
| Mid | 11 AM to 7 PM | UK and European business hours |
| Night | 7 PM to 4 AM | US business hours: EST, CST, MST, PST |
| Flexible | - | "Flexible working hours" |
| Not stated | - | Most listings |

Night shifts are capped at 40, so they are never matches or emailed, and appear only under **All jobs**. The exception is a listing that asks for some overlap, such as "4 hours overlap with EST". Rotating shifts, or a choice that includes other shifts, also stay.

Hours like "US business hours" are read as 9 to 5 in that zone. Zones with daylight saving are shown as "about", since they move by an hour during the year. On a Philippines-only job, "PST" is left as not stated unless US hours are clear, because it can also mean Philippine Standard Time. Hours are never guessed from the employer's country.

### Philippines eligibility

| Status | Meaning | Effect |
|---|---|---|
| Eligible | The listing names the Philippines or hires worldwide | Full points |
| Unknown | Not stated, conflicting, or only "Remote" or "APAC" | Partial points and a warning |
| Ineligible | Only other countries are listed, or applicants must be based or authorized elsewhere | Capped at 30 |

Remote work is a hard requirement: hybrid and on-site jobs are capped at 40, and jobs that do not say are capped at 60. Non-QA titles are capped at 50, and QA titles that mention none of your skills at 60. Only base to senior roles qualify: titles with junior, associate, lead, principal, staff, manager or similar are capped at 40, unless they also name your level, as in "Senior/Lead". All of these fall below the default alert cutoff of 70.

 These rules read English text and are specific to the Philippines; changing `PROFILE_LOCATION` does not change them. When the rules or your profile change, the next scan checks every source and re-scores stored jobs.

Set skill strength with an optional weight, for example `PROFILE_SKILLS="Katalon:3,SQL"`.

### Timestamp semantics

`publishedAt` depends on the provider, and is empty when the source gives no usable value:

| Provider | Field used | Meaning |
|---|---|---|
| Greenhouse | `first_published` | First publication. Returned by the live API, but not documented for the list endpoint. `updated_at` is never used. |
| Lever | `createdAt` | Posting creation, which may precede publication. Returned by the live API, but undocumented. |
| Himalayas | None | Its `pubDate` is the last update, so it is not used. |
| Ashby | `publishedAt` | When the job was *last* published, per Ashby's docs. |

JobRadar's own discovery time is stored separately. A 15-minute scan cannot guarantee a job is seen within 15 minutes if a source delays publishing or updates its feed.

## Current MVP limitations / next steps

- It does not search LinkedIn itself or the whole internet.
- The same job on two sites is only recognized if the title and company match.
- Application links are not checked, so one may be out of date.
- Most listings do not say where the employer is based, so that boost is rare.
- The profile can only be changed through environment variables.
- Add integration tests with mocked provider responses and email delivery.

## Checks

```bash
npm run lint
npm test
npm run build
```

## Security

Never commit `.env`. Keep `CRON_SECRET` and API keys private. Do not use unauthorized scraping or bypass platform access controls.
