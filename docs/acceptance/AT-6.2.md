# AT-6.2 — Verify Permissions and Private Data Protection

## Related Tasks

- Technical Task 6 — Finalize Acceptance and Unit Tests (#128).

## Objective

Verify through the website that signed-out users cannot view application history, role-specific pages reject the wrong account role, and job seekers see only their own application history.

## Preconditions

- CareerConnect is running at http://127.0.0.1:3000/.
- Authorized job seeker and recruiter accounts are available.
- An isolated test website is running at http://127.0.0.1:3104/.
- Isolated Job Seeker A has 10 fictional applications, with two in each status.
- Isolated Job Seeker B has one fictional application titled PRIVATE OTHER role 1.

## Test Steps

### Signed-Out Access

1. Log out of CareerConnect.
2. Open /#applications directly.
3. Verify that login guidance appears without displaying application records.

### Job Seeker Role Restrictions

4. Log in using the job seeker account.
5. Open the recruiter posting creation route /#new-job directly.
6. Verify that a recruiter-only message appears and the posting form is unavailable.

### Recruiter Role Restrictions

7. Log out and log in using the recruiter account.
8. Open the job seeker history route /#applications directly.
9. Verify that a job-seeker-only message appears without displaying seeker history.

### Account Separation

10. Open the isolated test website and log in as Job Seeker A.
11. Navigate to My applications and clear filters.
12. Verify that the total is 10 and the history contains A’s applications.
13. Verify that PRIVATE OTHER role 1 is absent.
14. Select Applied.
15. Verify that small role 6 and small role 1 appear, while the overall total remains 10.
16. Log out and log in as Job Seeker B.
17. Navigate to My applications and clear filters.
18. Verify that the total is 1 and only PRIVATE OTHER role 1 appears.
19. Verify that none of A’s applications appears.
20. Refresh and verify that B’s separate history remains correct.

## Expected Result

- Signed-out users cannot view application history.
- Job seekers cannot access the recruiter posting form.
- Recruiters cannot access job seeker application history.
- Each job seeker sees only their own application history and counts.
- Switching accounts and refreshing do not expose the previous account’s history.

## Actual Result

- Signed-out access displayed login guidance without application records.
- The job seeker received “For recruiters” and “This page is available to recruiter accounts.”
- The recruiter received “For job seekers” and guidance to use the recruiter workspace.
- Job Seeker A displayed 10 applications belonging to A.
- The Applied filter displayed A’s two expected entries.
- Job Seeker B displayed only PRIVATE OTHER role 1, with a total of 1.
- None of A’s applications appeared in B’s history.
- Refreshing retained B’s separate history.
- No application or posting records were changed.

## Issues Found and Fixes Applied

- No issues were identified in the tested scenarios.
- No product code changes were required.

## Test Status

- Passed — All recorded black-box permission and account-separation scenarios passed.

## Evidence

### Screenshots

#### Screenshot 1 — Signed-Out Application History Protected

<img width="459" height="520" alt="Signed-out application history protected" src="https://github.com/user-attachments/assets/672f8b52-69ea-4240-b56f-a48012eaa4f3" />

#### Screenshot 2 — Job Seeker Blocked From Recruiter Posting Form

<img width="459" height="500" alt="Job seeker role restriction" src="https://github.com/user-attachments/assets/515aec9b-dc5d-4bde-877c-a8ba42c2e819" />

#### Screenshot 3 — Recruiter Blocked From Job Seeker History

<img width="459" height="500" alt="Recruiter role restriction" src="https://github.com/user-attachments/assets/1f5b19fa-4c91-4c2f-b826-1db3eae9852a" />

#### Screenshot 4 — Job Seeker A’s Own History

<img width="640" height="2000" alt="Account A total 10 with two Applied entries" src="https://github.com/user-attachments/assets/d7e838d8-ad8d-4514-8a23-caaf095f60b1" />

#### Screenshot 5 — Job Seeker B’s Separate History After Refresh

<img width="640" height="1700" alt="Account B showing only its own application" src="https://github.com/user-attachments/assets/1a946517-0a88-4288-a652-5516f8b87ec8" />

### Test Environment

- Execution date: November 29, 2026.
- Browser: ChatGPT in-app browser.
- Role restrictions: Existing authorized accounts on http://127.0.0.1:3000/.
- Account separation: Fictional accounts on the isolated test website at http://127.0.0.1:3104/.
- Method: Black-box website testing.

### GitHub Evidence

- Related task: https://github.com/SamTaheri1/CareerConnect/issues/128
- No fixes or pull requests were required for these scenarios.
