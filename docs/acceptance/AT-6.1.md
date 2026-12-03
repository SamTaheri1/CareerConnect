# AT-6.1 — Verify Input Validation and Rejected Submissions

## Related Tasks

- Technical Task 6 — Finalize Acceptance and Unit Tests (#128).

## Objective

Verify through the website that invalid inputs are rejected with clear validation messages and do not create or change saved records.

## Preconditions

- CareerConnect is running.
- A disposable registration email is available.
- A job seeker test account and a recruiter test account are available.
- The job seeker has existing applications.
- An unsupported file, such as a plain-text .txt file, is available for résumé upload.

## Test Steps

### Registration Validation

1. Open the registration page.
2. Leave the required fields empty and attempt to register.
3. Verify that registration is prevented and required-field feedback appears.
4. Enter a name, an invalid email address such as invalid-email, and otherwise valid details.
5. Attempt to register.
6. Verify that registration is prevented and email validation feedback appears.

### Résumé Upload Validation

7. Log in using the job seeker test account.
8. Open the résumé upload section.
9. Note the existing résumé list.
10. Attempt to upload the unsupported .txt file.
11. Verify that the file is rejected with a clear message.
12. Refresh the page and verify that the rejected file was not added.

### Job Posting Validation

13. Log out and log in using the recruiter test account.
14. Open the job posting creation form.
15. Leave a required field, such as the job title, empty.
16. Complete the other required fields with valid test information.
17. Attempt to publish the posting.
18. Verify that publishing is prevented and validation feedback appears.
19. Return to My postings.
20. Verify that the rejected posting was not created.

### Date Range Validation

21. Log out and log in using the job seeker test account.
22. Open My applications and clear the filters.
23. Note the displayed application total.
24. Enter a From date later than the To date.
25. Select Apply dates.
26. Verify that a clear validation message appears.
27. Verify that the invalid range is not applied and the previous application total remains unchanged.

## Expected Result

- Empty required registration fields prevent account creation.
- An invalid email address prevents registration.
- Unsupported résumé files are rejected and are not saved.
- An incomplete job posting cannot be published and does not appear in My postings.
- A reversed date range is rejected without changing the previously displayed results.
- Validation feedback identifies the input that needs correction.

## Actual Result

- Empty registration fields prevented account creation and displayed required-field feedback.
- The invalid email address was rejected with email validation feedback.
- The unsupported .txt résumé was rejected with “Choose a PDF, DOC, or DOCX file.”
- After refreshing, the résumé list remained unchanged and the rejected file was absent.
- The missing job title prevented publishing and displayed required-field feedback.
- Returning to My postings confirmed that the posting count remained at 2.
- The reversed date range displayed “The start date must be on or before the end date.”
- The application total remained at 5.

## Issues Found and Fixes Applied

- No issues were identified in the tested scenarios.
- No product code changes were required.

## Test Status

- Passed — All five black-box validation scenarios passed.

## Evidence

### Screenshots

#### Screenshot 1 — Required Registration Fields Rejected

<img width="1231" height="900" alt="download" src="https://github.com/user-attachments/assets/a9415479-879c-4480-96c0-ff2d2491f96f" />

#### Screenshot 2 — Invalid Email Address Rejected

<img width="1231" height="900" alt="download" src="https://github.com/user-attachments/assets/eec0d2ef-5f9f-4f2d-bcda-19e036391ddd" />

#### Screenshot 3 — Unsupported Résumé File Rejected

<img width="340" height="700" alt="download" src="https://github.com/user-attachments/assets/96610f6c-3ce0-4659-873f-c1a95c32c6b2" />

#### Screenshot 4 — Incomplete Job Posting Rejected

<img width="1231" height="900" alt="download" src="https://github.com/user-attachments/assets/1880f576-4d66-4ae7-8a65-83cf363c0110" />

#### Screenshot 5 — Reversed Date Range Rejected

<img width="1231" height="900" alt="download" src="https://github.com/user-attachments/assets/81c9c144-0f45-4775-b498-43c8a26c94e8" />

### Supporting Automated Evidence

- A separate validation suite previously passed 76 automated tests.
- Those results support this acceptance test but do not replace its website execution.

### Test Environment

- Execution date: November 29, 2026.
- Browser: ChatGPT in-app browser.
- Application URL: http://127.0.0.1:3000/
- Test accounts: Existing authorized job seeker and recruiter accounts.
- No successful registrations, résumé uploads, or job postings were created during testing.

### GitHub Evidence

- Related task: https://github.com/SamTaheri1/CareerConnect/issues/128
- No fixes or pull requests were required for these scenarios.
