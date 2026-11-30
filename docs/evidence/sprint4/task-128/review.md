# Task 128 test review

November 29, 2026. Base product commit: 07e7cbc. Test-only branch: codex/sprint4-test-audit.

## Results

171 tests passed; zero failures, skips or cancellations. Full output: full-suite.txt. The previous merged suite contained 167 tests; four new search/theme tests are local and require a PR. No production functionality changed.

## Coverage reviewed

| Area | Test evidence |
|---|---|
| Registration, login, duplicate email, malformed requests, rate limits | registration.test.js |
| Profiles, saved jobs, files and application state across API restart; transaction rollback | database.test.js; frontend-storage.test.js; sprint3-helpers.test.js |
| Resume formats, replacement, deletion, duplicate application, preview errors | resume-application.test.js; resume-preview.test.js |
| Job search normalization, combined filters, unavailable postings, ordering, empty results | search-theme.test.js (new) |
| Recruiter creation/editing, validation, ownership, archive/restore and application restrictions | posting-workflows.test.js; posting-persistence.test.js; recruiter-applications.test.js; posting-application-rules.test.js |
| Candidate review and status history | posting-workflows.test.js; database.test.js |
| Private notes and cross-account access | application-notes.test.js |
| Notifications, deadline boundaries and owner privacy | notifications.test.js; notification-boundaries.test.js |
| Analytics totals, date boundaries, chart modes, clear filters | application-dashboard.test.js; AT-126.1 through AT-126.3 recorded separately |
| Export filters, PDF content, multiple pages, permissions and rendering/network failures | application-export-unit.test.js; application-export-acceptance.test.js; application-export-frontend.test.js |
| AI input validation, ownership, mocked failures, retry and stored results | resume-feedback-unit.test.js; resume-feedback-acceptance.test.js; application-advice.test.js; application-advice-acceptance.test.js; saved-ai-feedback.test.js; registration.test.js |
| Theme reload, invalid settings and unavailable storage | search-theme.test.js (new) |
| Database public-role restrictions, migration atomicity, configuration secrecy | supabase-migration.test.js; team-setup.test.js |

## CI

.github/workflows/main.yml triggers on push and pull_request, installs with npm ci, checks tracked JavaScript syntax and runs npm test with Node.js 24. npm test discovers tests/*.test.js, including the added file. Remote automated checks for base commit 07e7cbc were read from GitHub and succeeded; see ci-checks.json. New branch tests have not yet run remotely.

## Three acceptance records

AT-128.1 covers validation; AT-128.2 covers permissions/private data; AT-128.3 covers persistence and recovery after a rejected upload. These three records now document black-box website execution, including actual application screenshots. The automated suite is separate supporting evidence. Their results do not establish live AI quality or a complete browser walkthrough of every feature.

## Remaining before closing task 128

- Submit the four added tests and these records through a teammate-reviewed PR, then confirm that branch's CI passes.
- Reconcile historical GitHub acceptance issues for every finalized user story with current behavior; this review of repository tests alone does not establish that every historical manual acceptance record is current.
- Repeat relevant regression after any later repository restructuring or product changes.

Live AI output quality belongs to task 132 and requires separate real-provider validation. No percentage code coverage or guarantee of absence of defects is claimed.

## Published acceptance results

- AT-128.1: issue #154, closed with Passed result and five website screenshots.
- AT-128.2: issue #155, closed with Passed result and five website screenshots; issue title needs correction.
- AT-128.3: issue #156, closed with Passed result and six website screenshots.
- Repository copies updated from the published issue bodies.
- Historical records listed in acceptance-inventory.md; review limitations are stated there.
