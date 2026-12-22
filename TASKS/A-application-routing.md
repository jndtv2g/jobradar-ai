# Task A: Sources and application links

**Status: approved and built on 2026-12-22.** Two additions to the plan: each listing keeps its own expiry date, so a job stays visible while any site still lists it, and the better-scoring listing supplies the job's details.

## Goal

Keep every place a job was found, and show clearly where to apply.

## What exists today

- A job is one row, identified by its cleaned-up URL. The same job on two sources is two rows, grouped only in the email.
- `Job.applyUrl` is misnamed. It holds the Himalayas link that must be shown unchanged, which is a listing page, not an employer's application form.
- Lever and Ashby return a separate application link, which is currently dropped.

## Proposed change

Add one table, `SourceJob`, with one row per job per source:

| Field | Purpose |
|---|---|
| `jobId`, `sourceId` | Links the job to where it was found |
| `externalId` | The source's own job ID; unique per source |
| `listingUrl` | The listing page, unchanged |
| `applyUrl` | The application link, only if the source gives one |
| `applyMethod` | `EMPLOYER_SITE`, `PLATFORM` or `UNKNOWN` |
| `firstSeenAt`, `lastSeenAt` | Per source |

| Source | `applyUrl` | `applyMethod` |
|---|---|---|
| Lever, Ashby | Provided | `EMPLOYER_SITE` |
| Greenhouse | None separate; the listing page is used | `EMPLOYER_SITE` |
| Himalayas | Not stated | `UNKNOWN` |

## Differences from the addendum

- **Three methods instead of six.** The source already says which platform it is, so `LINKEDIN_EASY_APPLY` and similar would repeat it. They can be added if those sources ever become available.
- **No URL status field yet.** Nothing checks links today, so `VERIFIED` and `STALE` would never be true. Add it together with a link checker.
- **No separate destination type.** It follows from the method.

## Risks

- The migration only adds a table and copies existing rows. `Job.applyUrl` stays until a later cleanup, so nothing is lost.
- Merging the same job across sources by title and company could join two different openings. Only merge across sources, never within one, and keep both links.

## Acceptance criteria

- A job on two sources is one dashboard entry with both links.
- Repeated scans add no duplicate rows.
- A missing application link is shown as unknown, never guessed.
- Existing jobs keep their first-seen date and are not emailed again.

## Not included

New sources, link checking, automatic applications.
