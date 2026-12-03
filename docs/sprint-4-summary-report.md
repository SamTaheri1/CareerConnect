# CareerConnect Sprint 4 Summary Report

- **Project** — CareerConnect
- **Course** — SOEN 341, Software Process
- **Team** — SRS
- **Report date** — December 1, 2026
- **Reference** — [Technical Task 11 (#133)](https://github.com/SamTaheri1/CareerConnect/issues/133)
- **Repository** — [SamTaheri1/CareerConnect](https://github.com/SamTaheri1/CareerConnect)

## Sprint objectives

Finish CareerConnect for final evaluation by finalizing seeker and recruiter workflows, validating the two AI features, completing regression testing and teammate reviews, improving repository organization, and assembling the final documentation and demonstration. [Sprint 4 plan](Sprint4-planning.pdf) · [Meeting minutes](../Meeting_Minutes/CareerConnect_Sprint4_Meeting_Minutes.pdf)

## Completed and finalized features

| Feature | Sprint 4 outcome |
| --- | --- |
| Application analytics (#126, #135) | Finalized totals, status counts, charts, and combined date and status filtering. Added PDF export for empty, small, and larger histories. |
| Recruiter application updates (#125) | Finalized recruiter messages, dated status history, and applicant notifications. Regression checks covered persistence, visibility, and read state. |
| Dark and light mode (#147) | Added the theme toggle and restored the saved preference on reload. |
| AI résumé feedback and next-step advice (#123, #124) | Finalized feedback and status-specific advice, including saved results, progress across navigation, permissions, and failure handling. |

[Team contribution log](team-contribution-sprint-4.md) · [Quality and regression report](sprint-4-quality-and-regression-report.md) · [AI feature validation](AI-Validation-Sprint4.md)

## Quality, maintenance, and code review

- **Regression and acceptance testing (#127, #128).** Checked seeker and recruiter workflows, including job search, posting changes, application updates, validation, privacy, and persistence after rejected uploads. [Regression report](sprint-4-quality-and-regression-report.md) · [Acceptance records](acceptance/) · [TT6 evidence](evidence/sprint4/task-128/review.md)
- **Static analysis (#129).** Added ESLint to GitHub Actions and recorded fixes for the initial findings. CI checks JavaScript syntax, runs lint, and executes the automated suite on pushes and pull requests. [Static-analysis findings](sprint-4-quality-and-regression-report.md#static-analysis-and-maintenance-129) · [CI workflow](../.github/workflows/main.yml)
- **Code review (#131).** The team recorded teammate reviews and Sam’s merge work. The review process covers correctness, security, tests, and documentation. Git history records the integration of the Sprint 4 finalization, AI documentation, and refactoring PRs. [Review process](team-process.md#pull-requests-and-review) · [Meeting minutes](../Meeting_Minutes/CareerConnect_Sprint4_Meeting_Minutes.pdf) · [PR #160](https://github.com/SamTaheri1/CareerConnect/pull/160) · [PR #161](https://github.com/SamTaheri1/CareerConnect/pull/161) · [PR #165](https://github.com/SamTaheri1/CareerConnect/pull/165)

## Repository reorganization and refactoring (#130)

TT8 grouped tests by function and separated frontend and backend responsibilities into dedicated modules. The main frontend `app.js` fell from **2,111 to 1,226 lines**, a reduction of approximately **41.9%**. [Frontend entry point](../frontend/js/app.js) · [Repository layout](../README.md#repository-layout)

| Acceptance test | Confirmed result |
| --- | --- |
| TT8.1 — Repository structure and code organization | Completed. All 29 automated test files were preserved. |
| TT8.2 — Application functionality after refactoring | Completed. Manual browser checks on the team’s configured Supabase database verified job search and filtering, application submission and history, analytics and PDF export, theme switching, recruiter job posting, application status updates, and notification persistence. The AI interfaces loaded and their error handling was verified. Isolated browser and API smoke checks also exercised the relocated modules. |
| TT8.3 — Automated testing and CI/CD | Completed. All 176 tests passed before and after refactoring. The final post-merge run took 63.11 seconds. ESLint reported zero errors and warnings, all tracked JavaScript passed syntax verification, and GitHub Actions push and pull request checks passed. |

[Test reorganization `7b51d52`](https://github.com/SamTaheri1/CareerConnect/commit/7b51d52) and [frontend and backend refactoring `7f33c51`](https://github.com/SamTaheri1/CareerConnect/commit/7f33c51) were merged into `main` in [PR #165](https://github.com/SamTaheri1/CareerConnect/pull/165) at [merge commit `c8acb29`](https://github.com/SamTaheri1/CareerConnect/commit/c8acb29).

## AI and team innovation

Résumé feedback uses the selected résumé and optional target role. Application advice uses the saved application status and job context. The team documented AI-assisted requirements mapping, test design, and review in its usage logs. Automated regression tests used isolated PGlite databases and simulated AI responses for repeatable permission, timeout, and recovery checks. Manual browser checks used the team’s configured Supabase database. The local OpenAI API key was unavailable, so live AI generation remains unverified. Numerical code coverage and Supabase Preview deployment also remain unverified. [AI validation](AI-Validation-Sprint4.md) · [Team AI usage logs](../AI_Log/)

## Challenges and resolutions

| Challenge | Resolution |
| --- | --- |
| Clearing analytics filters left the status filter active. | Reset it with the other filters and added a regression check. [PR #152](https://github.com/SamTaheri1/CareerConnect/pull/152) |
| Earlier testing missed recruiter posting and applicant-update cases. | Added or reran checks for posting edits, status updates, and archived postings. [Regression report](sprint-4-quality-and-regression-report.md) |
| Test discovery and browser wiring depended on the original file layout. | Used recursive discovery, updated affected test harnesses and static paths, then ran regression and smoke checks. [PR #165](https://github.com/SamTaheri1/CareerConnect/pull/165) |
| Windows PowerShell blocked `npm.ps1`. | Used `npm.cmd` and kept the system security settings in place. |
| Manual browser verification required local database configuration. | Used the existing `npm run setup`, `npm run doctor`, and `npm run db:check` commands to prepare and diagnose the connection. [Team setup](../TEAM_SETUP.md) · [Database guide](database.md) |
| The missing local OpenAI API key prevented live generation checks. | Verified AI interface loading and error handling manually and exercised provider responses in automated tests using simulation. [AI validation](AI-Validation-Sprint4.md) |

## Individual contributions

| Team member | Evidence-backed contribution |
| --- | --- |
| **Reza Ahsan** | Verified analytics, fixed the filter reset, documented acceptance and regression checks, and prepared Sprint 4 planning, AI documentation, and the team contribution record. [PR #152](https://github.com/SamTaheri1/CareerConnect/pull/152) · [PR #157](https://github.com/SamTaheri1/CareerConnect/pull/157) · [PR #161](https://github.com/SamTaheri1/CareerConnect/pull/161) |
| **Sami Fares** | Finalized recruiter-update verification, added regression coverage and ESLint to CI, documented quality evidence, completed assigned PR review work, and updated meeting minutes. [Individual contribution log](Sprint-4-contribution-log.md) · [Meeting minutes](../Meeting_Minutes/CareerConnect_Sprint4_Meeting_Minutes.pdf) |
| **Sam Taheri** | Finalized both AI features, implemented PDF export and theme switching, and reviewed and merged teammate PRs. [Team contribution log](team-contribution-sprint-4.md) · [PR #165](https://github.com/SamTaheri1/CareerConnect/pull/165) |
| **Matvei Cladcov** | Completed TT8 test reorganization and the frontend/backend refactor, including acceptance and regression verification. Prepared this TT11 summary. [PR #165](https://github.com/SamTaheri1/CareerConnect/pull/165) · [Meeting minutes](../Meeting_Minutes/CareerConnect_Sprint4_Meeting_Minutes.pdf) |

## Final demonstration preparation

1. Prepare fictional seeker and recruiter accounts, a sample posting, a fictional résumé, and application history. Confirm the test environment before presenting.
2. Show the seeker workflow from job search and résumé upload through application submission. Switch to the recruiter account to review the application, update its status, and send a message. Return to the seeker account to show the notification and history.
3. Show analytics filtering and PDF export, then toggle the theme and reload. Show résumé feedback and next-step advice with a clearly labeled simulated response if live service verification is unavailable.
4. Close with the reorganized repository, TT8 acceptance results, and the merged PR and CI evidence.

This is the proposed run of show. A final rehearsal or demonstration execution is not evidenced here. [Sprint plan](Sprint4-planning.pdf) · [Testing checklist](testing.md#manual-regression-checklist)
