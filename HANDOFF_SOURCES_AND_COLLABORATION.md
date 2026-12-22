# JobRadar AI --- Handoff Extension

**Version:** 0.1\
**Date:** 2026-12-22\
**Purpose:** Add the latest decisions about job-source integrations,
application routing, and the ChatGPT--Claude Code--user development
workflow to the original `HANDOFF.md`.

Read this file together with `HANDOFF.md`. This addendum extends, rather
than replaces, the original project handoff.

------------------------------------------------------------------------

## 1. New product direction: unified multi-source discovery

JobRadar should discover relevant jobs across multiple permitted sources
and normalize them into one inventory. It must not depend on LinkedIn's
feed, alerts, or manual search ranking.

The objective is broad, reliable coverage, not a claim that every job on
the internet can be found. Every source must be explicitly configured,
documented, monitored, and evaluated for coverage and freshness.

### Target source priorities

  ---------------------------------------------------------------------------
  Priority          Source            Intended integration  Important
                                                            constraint
  ----------------- ----------------- --------------------- -----------------
  P0                Hiring.cafe       Verify and integrate  Confirm current
                                      its official public   docs, terms,
                                      job-search            authentication,
                                      connector/API/MCP if  pagination, rate
                                      suitable              limits, and
                                                            server-side use
                                                            before coding

  P0                Greenhouse        Public employer       Requires board
                                      job-board endpoints   identifiers; not
                                                            universal search

  P0                Lever             Public employer       Requires employer
                                      postings endpoints    site/slug; not
                                                            universal search

  P0                Ashby             Public employer       Requires employer
                                      job-board endpoints   board identifier;
                                                            not universal
                                                            search

  P1                LinkedIn Jobs     Authorized/licensed   No unrestricted
                                      integration,          general-purpose
                                      permitted feed, or    public job-search
                                      user-provided listing API; do not
                                      import                scrape logged-in
                                                            pages

  P1                Indeed            Approved partner      Employer/ATS APIs
                                      integration or        are not
                                      licensed job-data     automatically
                                      provider              job-seeker search
                                                            APIs

  P2                Other aggregators Evaluate individually Verify rights,
                                                            quality,
                                                            freshness, costs,
                                                            and terms
  ---------------------------------------------------------------------------

### Source verification checklist

Before implementing a provider, Claude Code must document: 1. Official
documentation URL and date checked. 2. Whether access is public,
partner-only, licensed, or user-provided. 3. Authentication
requirements. 4. Terms and usage restrictions. 5. Rate limits,
pagination, and retry behavior. 6. Stable job identifiers, if available.
7. Timestamp fields and their actual semantics. 8. Whether full
descriptions are returned. 9. Whether source listing and direct
application URLs are returned. 10. Geographic coverage, freshness, cost,
and known gaps.

Never invent endpoints, board identifiers, capabilities, or access
rights. Prefer official documentation and real response fixtures. Treat
provider data as untrusted input.

### Hiring.cafe

Hiring.cafe was identified in the prior discussion as a promising
candidate because a public read-only MCP/job-search connector may be
available. Re-verify its current official documentation and availability
before implementation.

In particular, confirm: - Whether the connector is currently supported
and intended for programmatic use. - Whether it can be called from a
deployed server-side worker or only from MCP clients. - Authentication,
query limits, pagination, rate limits, and acceptable-use terms. -
Actual returned fields for descriptions, locations, timestamps, and
application links. - Whether results can be used for persistent storage
and email notifications.

If it is MCP-only, evaluate a supported server-side MCP client. Do not
reverse engineer undocumented private endpoints. Hiring.cafe is one
source, not a guarantee of universal coverage.

------------------------------------------------------------------------

## 2. Separate discovery URLs from application destinations

A job's listing page and its actual application destination are often
different. The normalized job model and UI must represent both.

### Required fields/concepts

-   `source`: provider/platform that supplied the listing.
-   `sourceUrl`: original listing URL on the discovery platform or
    employer board.
-   `applyUrl`: direct application destination, when known.
-   `applicationMethod`: how the candidate applies.
-   `applicationDestinationType`: native platform flow or external
    destination.
-   `applicationUrlStatus`: whether the destination is verified,
    source-provided, inferred, missing, or stale.

Suggested initial types (adapt after inspecting the existing code and
actual provider payloads):

``` typescript
export type ApplicationMethod =
  | "LINKEDIN_EASY_APPLY"
  | "INDEED_APPLY"
  | "EXTERNAL_REDIRECT"
  | "EMPLOYER_PORTAL"
  | "HIRINGCAFE_REDIRECT"
  | "UNKNOWN";

export type ApplicationDestinationType =
  | "PLATFORM_NATIVE"
  | "EXTERNAL_EMPLOYER"
  | "EXTERNAL_ATS"
  | "UNKNOWN";

export type ApplicationUrlStatus =
  | "VERIFIED"
  | "SOURCE_PROVIDED"
  | "INFERRED"
  | "MISSING"
  | "STALE";
```

These enums are proposals, not mandates. Avoid provider-specific enum
explosion if a normalized method plus a separate platform/source field
is cleaner.

### URL safety rules

1.  Preserve the original listing URL.
2.  Store a direct application URL separately when the source explicitly
    provides it.
3.  Never guess an apply URL from a URL pattern.
4.  If resolving redirects, defend against SSRF: allow only safe public
    HTTP(S) destinations, block private/local IP ranges, limit
    redirects, and record the final URL and verification time.
5.  Preserve both the original URL and final destination.
6.  If no destination is confirmed, show the source listing link and
    label the destination unknown.
7.  Never claim Easy Apply or Indeed Apply is available unless reliable
    metadata or manual verification supports it.
8.  Do not automatically submit applications in the MVP.

### Dashboard behavior

Every job detail view should display: - Discovered through (LinkedIn,
Indeed, Hiring.cafe, Greenhouse, Lever, Ashby, etc.). - Application
method. - Original listing link. - Direct application link, if
available. - Destination verification status and last-checked time, if
checked. - Clear warning when a link is missing, stale, or unverified.

Suggested action labels: - `Apply on LinkedIn` - `Apply on Indeed` -
`Apply on company website` - `Open employer application` -
`View original listing`

These actions open the destination for the user. They do not submit the
application.

------------------------------------------------------------------------

## 3. LinkedIn behavior and constraints

### External application / redirect jobs

When discovered through an authorized source or a user-provided
listing: - Preserve the LinkedIn listing URL as `sourceUrl`. - Preserve
the employer/ATS destination as `applyUrl` when supplied and verified. -
Classify the method as `EXTERNAL_REDIRECT` or `EMPLOYER_PORTAL`. -
Display both URLs in the dashboard.

### LinkedIn Easy Apply

When reliable metadata confirms Easy Apply: - Set `applicationMethod` to
`LINKEDIN_EASY_APPLY`. - Set destination type to `PLATFORM_NATIVE`. -
Use the LinkedIn listing URL as the application entry point. - Display
`Apply on LinkedIn`. - Do not automate LinkedIn login, form completion,
or submission in the MVP.

If the source cannot reliably identify Easy Apply, use `UNKNOWN`. Do not
infer it from a URL or job title.

Evaluate only compliant routes: - Official LinkedIn integrations
available to approved partners. - Licensed job-data providers with
explicit rights to provide the data. - User-provided LinkedIn job URLs
for manual import. - User-triggered share/export workflows that comply
with platform terms.

Do not scrape logged-in LinkedIn search pages, bypass access controls,
circumvent rate limits, or automate account activity.

------------------------------------------------------------------------

## 4. Indeed behavior and constraints

For external application jobs: - Keep the Indeed listing as
`sourceUrl`. - Store the employer/ATS destination as `applyUrl` only
when explicitly returned and verified. - Classify as `EXTERNAL_REDIRECT`
or `EMPLOYER_PORTAL`.

For Indeed Apply: - Set `applicationMethod` to `INDEED_APPLY` only when
reliable provider metadata confirms it. - Keep the Indeed listing as the
user-facing application entry point. - Do not automate Indeed login,
form completion, or submission in the MVP.

Indeed partner/employer APIs must not be assumed to be general-purpose
job-seeker search APIs. Confirm the exact product, access rights, and
permitted use. If using a licensed data provider, document coverage,
price, freshness, attribution, and redistribution restrictions.

------------------------------------------------------------------------

## 5. Unified source adapter and provenance

Every source must feed the same normalization, deduplication, matching,
and persistence pipeline.

Suggested adapter contract:

``` typescript
export interface JobSourceAdapter {
  readonly name: string;

  search(
    criteria: SearchCriteria,
    cursor?: string
  ): Promise<JobDiscoveryPage>;

  getJobDetails?(
    externalId: string
  ): Promise<NormalizedJob | null>;
}

export interface JobDiscoveryPage {
  jobs: NormalizedJob[];
  nextCursor?: string;
  complete: boolean;
  fetchedAt: Date;
  sourceMetadata?: Record<string, unknown>;
}
```

Suggested normalized fields (first inspect existing types and evolve
them rather than duplicating models):

``` typescript
export interface NormalizedJob {
  externalId?: string;
  source: string;
  sourceUrl: string;
  applyUrl?: string;

  title: string;
  company: string;
  description?: string;
  location?: string;
  countryEligibility?: string[];

  workplaceType?: "REMOTE" | "HYBRID" | "ONSITE" | "UNKNOWN";
  employmentType?: string;

  sourcePublishedAt?: Date;
  sourceUpdatedAt?: Date;
  firstSeenAt?: Date;
  lastSeenAt?: Date;

  applicationMethod: ApplicationMethod;
  applicationDestinationType: ApplicationDestinationType;
  applicationUrlStatus: ApplicationUrlStatus;

  rawPayload?: unknown;
}
```

### Source registry

Add a database-backed registry for employer board connectors and
configurable broad-search providers. Consider: - provider key and source
type - external board/provider identifier - company name and careers
URL - enabled flag, priority, tags, region/category - polling interval -
last checked and last successful scan - last error - timestamps

A broad-search provider configuration is not the same thing as an
employer board identifier; model these appropriately.

### Source provenance

One job may be discovered from several sources. Preserve all useful
source references, preferably through a `SourceJob` relation or
equivalent: - normalized job ID - provider/source ID - provider's job
ID - source listing URL - source-provided apply URL - first-seen and
last-seen timestamps for that source - source timestamp semantics -
evidence for application method - bounded raw source metadata

Deduplication must not discard source links. The UI may show multiple
discovery sources for one canonical job.

------------------------------------------------------------------------

## 6. Revised discovery implementation order

### P0 --- Common ingestion foundation

-   Unified adapter interface.
-   Source registry.
-   Normalization and provenance.
-   Correct timestamp semantics.
-   Deduplication and idempotent upserts.
-   Source health monitoring.

### P0 --- Hiring.cafe proof of concept

-   Verify current official docs and supported access.
-   Test search, pagination, job details, apply URLs, timestamps, and
    location filters.
-   Confirm suitability for unattended server-side execution.
-   Add fixtures and integration tests.
-   Document limitations before productionizing.

### P0 --- Retain ATS integrations

-   Greenhouse
-   Lever
-   Ashby

They remain valuable for direct employer-originated listings and
coverage gaps.

### P1 --- LinkedIn and Indeed feasibility

-   Evaluate approved/licensed data access.
-   Support user-provided listing URL imports.
-   Normalize Easy Apply/Indeed Apply only when explicitly supported.
-   Preserve listing and application URLs separately.

### P2 --- Other sources

Evaluate aggregators individually. Measure incremental unique jobs,
freshness, match quality, cost, and reliability. Do not optimize for
source count alone.

### Source metrics

Track: - scan success rate and last successful scan - scan duration -
jobs fetched, new, updated, and deduplicated - verified application URL
coverage - jobs without trustworthy publication timestamps - errors,
retries, and rate limits

------------------------------------------------------------------------

## 7. Email and UI requirements

Email alerts should show the application route as well as the AI match.

Illustrative email:

``` text
Senior QA Automation Engineer — Example Company
JobRadar match: 92/100

Discovered through: Hiring.cafe
Application method: Employer portal
Location: Remote — Philippines eligibility confirmed
First discovered: 22 Dec 2026, 10:45 PHT

Why it matches:
- Playwright and TypeScript are required.
- API testing experience is relevant.
- Senior individual-contributor role.

Potential gaps:
- PostgreSQL experience is preferred but not confirmed.

[Open employer application]
[View original listing]
```

This is example content, not a real vacancy.

Dashboard additions: - source/platform badge - application-method
badge - direct application action - original listing action - URL
verification status - multiple source references for cross-source
duplicates

------------------------------------------------------------------------

## 8. Collaboration model: ChatGPT plans, Claude Code implements, user oversees

The user wants a practical development loop with three roles:

  -----------------------------------------------------------------------
  Role                                Responsibility
  ----------------------------------- -----------------------------------
  ChatGPT                             Planner, architecture advisor, task
                                      designer, reviewer, test-strategy
                                      partner, debugging partner, handoff
                                      author

  Claude Code                         Repository-aware implementer; edits
                                      files, runs commands/tests,
                                      produces diffs and implementation
                                      reports

  User                                Product owner and final approver;
                                      sets priorities, reviews plans,
                                      manages credentials, approves
                                      consequential changes and
                                      deployment
  -----------------------------------------------------------------------

### Important limitation

ChatGPT and Claude Code do not automatically share live conversation
context, a terminal session, or the local repository. Do not assume
ChatGPT can see Claude Code's local changes unless the user supplies
them or a supported repository connector is connected.

Use Git as the source of truth and durable project documents as shared
memory.

### Recommended first workflow: GitHub + feature branches

1.  Keep the project in a private GitHub repository.
2.  Claude Code works on a feature branch, not directly on `main`.
3.  Claude Code reads `HANDOFF.md`, this addendum, `PROJECT_STATUS.md`
    (once created), and relevant code.
4.  Before implementation, Claude Code proposes a bounded plan and waits
    for approval when scope or risk warrants it.
5.  Claude Code implements one focused task and adds/updates tests.
6.  Claude Code runs relevant checks and reports exact results.
7.  Claude Code commits to its feature branch.
8.  User supplies the PR/diff, changed files, and test output to
    ChatGPT.
9.  ChatGPT reviews correctness, requirements, edge cases, security, API
    semantics, architecture drift, and missing tests.
10. ChatGPT returns concrete review findings or approval.
11. Claude Code applies corrections.
12. User approves merge and deployment.

### Branch naming examples

-   `feat/source-registry`
-   `feat/hiringcafe-adapter`
-   `feat/application-routing`
-   `feat/linkedin-import`
-   `feat/indeed-integration`
-   `fix/scan-idempotency`
-   `test/provider-contracts`

Keep PRs small. Do not mix provider integration, schema redesign, UI
redesign, and deployment changes in one PR.

### Standard task packet

ChatGPT should provide implementation tasks in this form:

``` markdown
# Implementation Task

## Goal
One clear outcome.

## Context
Relevant product and architecture background.

## Scope
Expected files/components to change.

## Requirements
Observable behavior and constraints.

## Acceptance criteria
Specific, testable outcomes.

## Tests
Unit, integration, and/or E2E tests required.

## Non-goals
What must not be changed or built.

## Risks / open questions
Decisions requiring user approval.
```

### Claude Code implementation report

Ask Claude Code to return:

``` markdown
# Implementation Report

## Summary
What changed and why.

## Files changed
List with concise descriptions.

## Design decisions
Important choices and tradeoffs.

## Tests executed
Exact commands and actual pass/fail results.

## Manual verification
What was checked manually.

## Known limitations
Anything incomplete or uncertain.

## Follow-up
Recommended next bounded task.

## Git
Branch name and commit SHA, if committed.
```

### Review packet for ChatGPT

For meaningful changes, provide: - task packet - Claude Code
implementation report - `git diff` or PR diff - relevant test output -
failing logs/screenshots, if any

ChatGPT should review the actual diff when correctness matters, not
merely accept Claude Code's summary.

------------------------------------------------------------------------

## 9. Durable project memory files

Keep these files in the repository:

``` text
HANDOFF.md
HANDOFF_SOURCES_AND_COLLABORATION.md
PROJECT_STATUS.md
DECISIONS.md
TASKS/
REVIEW/
```

Suggested purposes: - `HANDOFF.md`: original product and engineering
context. - `HANDOFF_SOURCES_AND_COLLABORATION.md`: this addendum. -
`PROJECT_STATUS.md`: current milestone, completed work, open issues,
next task, latest test status. - `DECISIONS.md`: architecture decision
records and why decisions were made. - `TASKS/`: bounded task packets
prepared by ChatGPT/user. - `REVIEW/`: review reports and relevant
evidence.

Update `PROJECT_STATUS.md` after each meaningful task so either
assistant can recover current state without reconstructing the entire
conversation.

### Optional GitHub connector

If the GitHub connector is available and connected, ChatGPT may be able
to inspect supported repository content and pull requests. The user must
explicitly connect and authorize it. Verify the connector's actual
capabilities. It does not automatically control Claude Code's terminal
or local working tree.

### Future custom MCP bridge

A later, optional integration could expose carefully scoped operations
such as: - read project status - retrieve PR diffs - read CI/test
reports - create a task file - trigger CI - publish a review comment
after approval

Start read-only. Do not give an AI unrestricted shell, repository-write,
deployment, or secret access just to make the workflow feel integrated.

------------------------------------------------------------------------

## 10. Approval boundaries

Claude Code may perform routine, reversible development tasks within an
approved scope: - read repository files - edit implementation and
tests - run local tests/builds - update documentation - create feature
branches and commits if authorized

Ask the user before: - destructive migrations or data deletion -
production deployment or rollback - creating paid resources or changing
paid services - adding providers with licensing/cost implications -
sending personal data to a new provider - changing authentication,
secrets, or access control - automatically applying to jobs or
contacting recruiters - bypassing platform restrictions or automating
LinkedIn/Indeed account activity

The user is the final approver for product scope, paid resources,
destructive changes, and production deployment.

------------------------------------------------------------------------

## 11. Immediate next tasks

Do not implement all sources at once.

### Task A --- Review source/application data model

-   Inspect existing Prisma schema, normalized job type, and provider
    adapters.
-   Propose minimal changes for source provenance, `sourceUrl`,
    `applyUrl`, application method, destination type, and URL
    verification status.
-   Identify migration and backward-compatibility risks.
-   Add tests for normalization.
-   Do not perform destructive schema operations.

### Task B --- Hiring.cafe integration proof of concept

-   Verify current official docs and supported access route.
-   Build a read-only proof of concept.
-   Test search, pagination, job details, application links, timestamps,
    and country filters.
-   Document coverage and limitations.
-   Do not productionize until the proof of concept is validated.

### Task C --- Source registry and adapter contract

-   Add database-backed source registry.
-   Standardize provider interfaces and scan metadata.
-   Preserve Greenhouse/Lever/Ashby behavior.

### Task D --- Application-routing UI

-   Add source and application-method badges.
-   Show source and apply URLs separately.
-   Handle unknown/stale destinations safely.
-   Add Playwright coverage.

### Task E --- LinkedIn/Indeed feasibility assessment

-   Research current official and licensed access options.
-   Compare coverage, cost, terms, and available fields.
-   Support user-submitted listing URL import as a compliant fallback.
-   Do not scrape logged-in pages or automate applications.

------------------------------------------------------------------------

## 12. First prompt for Claude Code

Paste this after placing this addendum beside the original handoff:

``` text
Read HANDOFF.md and HANDOFF_SOURCES_AND_COLLABORATION.md completely.

You are the implementation engineer for JobRadar AI. Preserve the existing architecture and requirements. The user is the product owner and final approver. ChatGPT may provide planning and code-review guidance, but you do not have access to its live conversation or assumptions unless they are recorded in repository documents or supplied by the user.

First inspect the repository, git status, current branch, Prisma schema, provider adapters, scan pipeline, and tests.

Do not implement all new integrations immediately.

Start with Task A:
1. Review existing job/source types and Prisma models.
2. Propose the smallest safe schema/type changes for source provenance, sourceUrl, applyUrl, application method, destination type, and URL verification status.
3. Identify migration risks and backward compatibility concerns.
4. Add a task plan and tests.
5. Wait for approval before destructive or consequential database changes.

Then perform a current-documentation feasibility assessment for Hiring.cafe, LinkedIn, and Indeed. Use official documentation and verify actual capabilities. Do not invent APIs or scrape restricted pages.

Report files inspected, assumptions, open questions, and actual test results. Do not claim a feature works unless you have run a meaningful test.
```

------------------------------------------------------------------------

## 13. Definition of success

This extension is implemented successfully when: - One job can be
discovered from multiple sources without losing provenance. - Listing
URL and actual application URL are separate. - Native Easy Apply/Indeed
Apply is distinguished from external portals. - Application method and
destination are never guessed. - Hiring.cafe is integrated only after
its current official access route is verified. - LinkedIn and Indeed use
permitted access methods. - The UI makes the correct application
destination obvious. - ChatGPT can plan/review using Git diffs and
durable documents. - Claude Code can implement bounded tasks and return
verifiable reports. - The user retains approval over scope, paid
resources, destructive changes, and production deployment.

**Operating principle: ChatGPT plans and challenges; Claude Code
implements and tests; the user decides and approves. Git and the handoff
documents keep all three aligned.**
