# AT-6.3 — Verify Persistence and Recovery After a Rejected Upload

## Related Tasks

- Technical Task 6 — Finalize Acceptance and Unit Tests (#128).

## Objective

Verify through the website that private application notes persist after refreshing and logging back in, that a rejected résumé upload preserves saved information, and that a valid note edit can still be saved afterward.

## Preconditions

- The isolated CareerConnect test website is running.
- A disposable job seeker account has one application titled PRIVATE OTHER role 1.
- The account initially has no private notes or uploaded profile résumés.
- An unsupported .txt file is available.
- Only fictional test records are used.

## Test Steps

### Save a Private Note

1. Log in using the disposable job seeker account.
2. Navigate to My applications.
3. Verify that the application total is 1.
4. Open My private notes for PRIVATE OTHER role 1.
5. Enter: AT-6.3 persistence check - saved before refresh and login.
6. Select Add note.
7. Verify that the saved note appears.

### Persistence After Refresh

8. Close the notes dialog.
9. Refresh the page.
10. Reopen My private notes for the same application.
11. Verify that the original note remains unchanged.

### Persistence After Login

12. Close the notes dialog and log out.
13. Log back in using the same account.
14. Navigate to My applications.
15. Open the same application’s private notes.
16. Verify that the original note remains unchanged.

### Rejected Upload

17. Close the notes dialog and open My profile.
18. Verify that no profile résumés are uploaded.
19. Select the unsupported .txt file and attempt to upload it.
20. Verify that the upload is rejected with a clear validation message.
21. Refresh the page.
22. Verify that the rejected file was not added.
23. Return to My applications and reopen the private notes.
24. Verify that the original saved note remains unchanged.

### Valid Save After Rejection

25. Select Edit on the saved note.
26. Replace its text with: AT-128.3 recovery confirmed - valid edit saved after rejected upload.
27. Select Save changes.
28. Close the dialog and refresh the page.
29. Reopen My private notes.
30. Verify that the edited text remains.
31. Close the dialog and verify that the application total remains 1.

## Expected Result

- The original note saves successfully.
- The note remains unchanged after refresh and logout/login.
- The unsupported résumé upload is rejected and is not saved.
- The rejected upload does not erase or change the saved note.
- A subsequent valid note edit saves successfully and remains after refresh.
- The existing application and its total remain unchanged.

## Actual Result

- The original note saved successfully.
- The note remained unchanged after refreshing.
- The note remained unchanged after logging out and logging back in.
- The unsupported upload displayed “Choose a PDF, DOC, or DOCX file.”
- After refreshing, the profile still showed no uploaded résumés.
- The original note remained unchanged after the rejected upload.
- The subsequent valid edit saved successfully and remained after refreshing.
- The application total remained 1.
- Only a disposable account’s test note was added and edited. No real user records were changed.

## Issues Found and Fixes Applied

- No issues were identified in the tested scenarios.
- No product code changes were required.

## Test Status

- Passed — All recorded black-box persistence and rejected-upload recovery scenarios passed.

## Evidence

### Screenshots

#### Screenshot 1 — Private Note Saved

<img width="513" height="989" alt="download" src="https://github.com/user-attachments/assets/39320f58-bd64-4dcd-969b-317b528fc543" />

#### Screenshot 2 — Note Retained After Refresh

<img width="513" height="989" alt="download" src="https://github.com/user-attachments/assets/6f531b11-756e-4d99-b043-7aa2e421f43d" />

#### Screenshot 3 — Note Retained After Logout and Login

<img width="513" height="989" alt="download" src="https://github.com/user-attachments/assets/058612f9-b8e8-4223-a445-0b3f91202bfa" />

#### Screenshot 4 — Unsupported Résumé Upload Rejected

<img width="640" height="435" alt="download" src="https://github.com/user-attachments/assets/d2762d4f-6381-4c96-a2db-136a6b1111a0" />

#### Screenshot 5 — Original Note Preserved After Rejected Upload

<img width="513" height="989" alt="download" src="https://github.com/user-attachments/assets/91a2b023-33a1-409f-ad01-a97babcdf020" />

#### Screenshot 6 — Valid Edited Note Retained After Refresh

<img width="513" height="989" alt="download" src="https://github.com/user-attachments/assets/e76e766d-7769-4d58-a804-2a5ee0f15b48" />

### Test Environment

- Execution date: November 29, 2026.
- Browser: ChatGPT in-app browser.
- Application URL: http://127.0.0.1:3104/
- Test account: Disposable job seeker account.
- Data: Fictional records in an isolated PGlite test database.
- Method: Black-box website testing.
- Scope: Refresh/login persistence and recovery after a rejected upload. Network outages, database outages, and live AI failures were not tested in this acceptance test.

### GitHub Evidence

- Related task: https://github.com/SamTaheri1/CareerConnect/issues/128
- No fixes or pull requests were required for these scenarios.
