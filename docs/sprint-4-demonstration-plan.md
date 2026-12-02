# CareerConnect — Sprint 4 Final Presentation and Demonstration Plan

- **Project** — CareerConnect, SOEN 341, Team SRS
- **Presentation** — Thursday, December 3, 2026, in class with the professor and teaching assistants
- **Submission deadline** — Friday morning, December 4, 2026, without penalty
- **Reference** — [Technical Task 11 (#133)](https://github.com/SamTaheri1/CareerConnect/issues/133)

## 1. Presentation objectives

Demonstrate the complete seeker and recruiter workflows built across Sprints 1–4, explain how the two AI features support users, and show how the team tested, reviewed, and maintained the application. Each member should explain their own work and connect it to the running application or repository evidence.

The professor’s in-class GitHub review presentation and recorded demonstration replace the Sprint 4 lab evaluation. Emphasize the quality, completeness, and originality of the implemented functionality and the practical value of AI. [Sprint 4 plan](Sprint4-planning.pdf) · [Sprint 4 summary](sprint-4-summary-report.md)

## 2. Pre-presentation preparation

- Have laptops, applications, and browser tabs ready before the team is called. Test the classroom LCD connection, confirm the required adapters, and check sound for video playback.
- Start CareerConnect and verify the configured database connection. Prepare fictional seeker and recruiter accounts, a searchable posting, a sample résumé, and an application history with enough entries to demonstrate analytics filters. Use separate browser profiles for the two roles.
- Open the repository, project board, milestones, issues, PRs, documentation, and CI results. Keep the narrated video accessible locally and test its playback.
- Be ready to start as soon as called. Groups that are unprepared may be moved to the end of the presentations. [Team setup](../TEAM_SETUP.md) · [Testing checklist](testing.md#manual-regression-checklist)

## 3. Complete application demonstration

| Step | Show in the application |
| --- | --- |
| 1. Introduce CareerConnect | Explain how the application connects seekers and recruiters and keeps application activity in one place. |
| 2. Register and sign in | Register a demonstration user, sign out and back in, and show the different seeker and recruiter workspaces. Switch to the prepared accounts for the remaining steps. |
| 3. Find and prepare for a job | Search by keyword, combine filters, and save a matching job. Open Saved jobs and show résumé upload, preview or download, and management from the profile. |
| 4. Manage a posting | As recruiter, create a posting, edit a field, and explain the available close, reopen, and archive actions. Keep the posting open for the seeker demonstration. |
| 5. Submit and track an application | As seeker, apply with the sample résumé and open application history. As recruiter, review the submission, change its status, and send a message. Return to the seeker view to show the notification, message, and dated history. Refresh to show persistence. |
| 6. Review analytics and display preferences | Compare totals and charts while applying date and status filters. Export and open the PDF. Toggle dark and light mode, then reload to show that the preference is saved. |
| 7. Explain the AI features | Show résumé feedback for an optional target role and next-step advice based on an application’s status. Explain how the results can help users prepare and what users should check before acting on them. Identify the examples as live, recorded, or simulated. |

[Requirements and user stories](requirements.md) · [Sprint 1 plan](sprint-1-planning.md) · [Sprint 2 plan](Sprint-2-Planning.md) · [Sprint 3 plan](Sprint-3-Planning.pdf) · [AI validation](AI-Validation-Sprint4.md)

## 4. GitHub repository review

1. Open `main` and walk through `frontend/`, `backend/`, `tests/`, and `docs/`. [Repository](https://github.com/SamTaheri1/CareerConnect) · [Repository layout](../README.md#repository-layout)
2. Show sprint milestones and open the team’s project board from the repository’s Projects area. Follow representative stories and technical tasks to their acceptance criteria and evidence. [Milestones](https://github.com/SamTaheri1/CareerConnect/milestones) · [Projects](https://github.com/SamTaheri1/CareerConnect/projects) · [Issues](https://github.com/SamTaheri1/CareerConnect/issues) · [TT8 #130](https://github.com/SamTaheri1/CareerConnect/issues/130) · [Acceptance records](acceptance/) · [TT6 evidence](evidence/sprint4/task-128/review.md)
3. Match individual contributions to commits and PRs. Open the review discussion, changed files, and checks on representative PRs. [Commit history](https://github.com/SamTaheri1/CareerConnect/commits/main/) · [PR #160](https://github.com/SamTaheri1/CareerConnect/pull/160) · [PR #165](https://github.com/SamTaheri1/CareerConnect/pull/165) · [Team contribution log](team-contribution-sprint-4.md)
4. Show GitHub Actions and explain syntax verification, ESLint, and automated regression tests. Close with the Sprint 4 summary, meeting minutes, and available AI usage logs. [Actions](https://github.com/SamTaheri1/CareerConnect/actions) · [CI workflow](../.github/workflows/main.yml) · [Summary report](sprint-4-summary-report.md) · [Meeting minutes](../Meeting_Minutes/CareerConnect_Sprint4_Meeting_Minutes.pdf) · [AI usage logs](../AI_Log/)

## 5. Technical quality and refactoring

TT8 preserved **29 automated test files**, with **176/176 tests passing**, zero ESLint errors or warnings, and successful syntax verification for all tracked JavaScript. Frontend and backend responsibilities moved into functional modules. The main frontend `app.js` fell from **2,111 to 1,226 lines**. Show merged PR #165 for the refactor and merged PR #166 for the Sprint 4 Summary Report. [Refactor PR #165](https://github.com/SamTaheri1/CareerConnect/pull/165) · [Summary PR #166](https://github.com/SamTaheri1/CareerConnect/pull/166) · [Quality and regression report](sprint-4-quality-and-regression-report.md)

## 6. Proposed team presentation responsibilities

These assignments are proposed and subject to team agreement. Each member should also be ready to demonstrate and explain their own contributions from earlier sprints.

| Presenter | Proposed focus |
| --- | --- |
| Sam Taheri | AI résumé feedback, next-step advice, PDF export, and theme switching |
| Reza Ahsan | Application analytics, acceptance testing, and validation |
| Sami Fares | Recruiter functionality, notifications, regression testing, and CI |
| Matvei Cladcov | Repository refactoring, modular architecture, automated test evidence, and Sprint 4 documentation |

[Sprint 4 contribution log](team-contribution-sprint-4.md) · [Sprint 3 contribution log](Sprint-3-contribution-log.md)

## 7. Recorded demonstration

The team has prepared the narrated `careerconnect_finalvideo.mp4`, approximately **9 minutes and 22 seconds** long. It complements the live presentation with a recorded overview of the application’s functionality and value. Keep a local copy available for playback and confirm submission separately.

## 8. Contingency plan

| If this happens | Fallback |
| --- | --- |
| Database connectivity fails | Run the existing read-only database diagnostic. If the connection remains unavailable, show recorded seeker and recruiter workflows and the applicable acceptance evidence. [Database guide](database.md) |
| AI provider or API key is unavailable | Show the live interface and error handling if the app is reachable. Use recorded examples or simulated-provider test evidence for the expected output and label it accordingly. [AI validation](AI-Validation-Sprint4.md) |
| Internet connectivity fails | Switch to the local video, prepared screenshots, a local repository checkout, and saved CI and regression evidence. |
| Classroom display or adapter fails | Switch to a tested spare adapter or backup laptop. Keep the video and presentation materials available on the backup device. |

## 9. Final readiness checklist

- [ ] Test the presenter and backup laptops, LCD connection, adapters, and audio.
- [ ] Start the application, verify database access, and check both demonstration accounts and fictional data.
- [ ] Rehearse the role handoffs and confirm each member’s earlier-sprint contribution example.
- [ ] Open the GitHub board, milestones, issues, reviewed PRs, Actions, and supporting documentation.
- [ ] Prepare offline screenshots, test evidence, and fallback materials. Label recorded and simulated examples.
- [ ] Open `careerconnect_finalvideo.mp4` locally and verify playback and narration.
- [ ] Confirm the final submission package and submit by Friday morning, December 4, 2026.
