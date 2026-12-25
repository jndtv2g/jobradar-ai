# Decisions

## Product (from the owner, 2026-12-22)

- Remote work is a hard requirement. Independent contractor is preferred.
- Target base to senior roles only. No junior, associate, lead, principal or managerial roles. Staff is also excluded, as it sits above senior.
- No night shifts in PH time, unless the listing only asks for a partial overlap. If a listing says nothing about hours, do not assume a shift.
- Preferred employer or client countries: US, EU, UK, Australia, New Zealand, Canada, Singapore. This is a boost, never a filter, because most listings do not state it.
- The owner works from the Philippines, so jobs limited to residents of other countries are rejected.
- Alerts go to a personal Gmail, as one email per scan.

## Sources (checked 2026-12-22)

| Source | Access | Decision |
|---|---|---|
| Greenhouse, Lever, Ashby | Public endpoints, one employer at a time | In use |
| Himalayas | [Public API](https://himalayas.app/api) with a country filter; credit required, links unchanged, no republishing | In use; most matches come from here |
| HiringCafe | An official MCP server at `https://hiringcafe.com/api/mcp` with `search_jobs` and `get_job_details`; job search needs no account | **On hold** until its terms are confirmed |
| Indeed | [Official MCP server](https://docs.indeed.com/mcp), in beta, that "works only with Claude connectors" and needs an Indeed sign-in | Not usable by an unattended server |
| LinkedIn | No open job-search API found; [Apply Connect](https://learn.microsoft.com/en-us/linkedin/talent/apply-connect) is limited to approved partners | Not available; manual link import is possible later |
| Remotive | [Public API](https://github.com/remotive-com/remote-jobs-api); listings are 24 hours late, at most 4 checks a day | Possible later, low priority |
| Jobicy | [Public API](https://jobicy.com/jobs-rss-feed); credit required, about 3 hours late | Possible later |

**HiringCafe detail:** its [documentation](https://hiringcafe.com/documentation/hiringcafe-claude-connector) and terms pages blocked automated reading, so the row above comes from search excerpts, not the pages themselves. Unconfirmed: whether an unattended server may call it, whether results may be stored and emailed, rate limits, and returned fields. No request was made to its server.

**LinkedIn alerts (decided 2026-12-22):** JobRadar reads the owner's own alert emails, forwarded from Gmail to Resend. It has no access to the inbox and never contacts LinkedIn.

**Third-party scrapers** of LinkedIn, Indeed or HiringCafe are not used.

## Hosting (2026-12-22)

Vercel's free plan plus cron-job.org. Vercel's free scheduler runs once a day, and GitHub Actions' free allowance does not cover a private repository every 15 minutes and would not host the dashboard.

## Applications (2026-12-22)

- JobRadar drafts applications but never submits them. The owner reviews and sends each one.
- Drafts use Claude Opus 5.6, chosen by the owner, called only when a button is pressed.
- The resume is stored as text in the owner's database, never in this repository. The PDF is not kept.
