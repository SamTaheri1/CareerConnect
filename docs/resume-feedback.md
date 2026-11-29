# AI Resume Feedback

## Purpose and expected output

Job seekers choose an uploaded resume and optionally enter a target role. **Get feedback** asks OpenAI for practical resume improvements, displayed below the button with the filename, optional role, headings, bullets and bold emphasis. Expected headings are **Strengths**, **Improvements** and **Role fit**, with fewer than 350 words. Without a role, the model suggests suitable job titles. This is advisory feedback, not a qualification check, hiring prediction or live job search.

## Inputs and file handling

`POST /api/resume-feedback` accepts a `resumeId` and optional `targetRole`. The role is trimmed and limited to 120 characters. Omission or an empty string means general feedback; whitespace-only, non-text and oversized roles are rejected.

The backend reads the selected, listed resume owned by the signed-in seeker from PostgreSQL. It sends its filename and exact bytes as a Base64 `input_file`, plus the optional role. Browser-supplied resume content is not used. The response includes the resume ID and filename so feedback stays linked to its source.

PDF, DOC and DOCX are accepted up to 5 MB. Upload validation checks size, extension and basic file signatures. These checks cannot prove that an entire document is well formed. The feedback endpoint also checks extension and size before sending stored content.

The application does not extract text locally or convert Word files. The [OpenAI file-input guide](https://developers.openai.com/api/docs/guides/file-inputs) documents PDF text/page-image processing and text extraction for Word documents. Successful transport is different from successful extraction. Corrupt, encrypted, scanned, unusual-layout or sparse files may produce poor or unreadable input. Instructions ask the model to explain missing readable content rather than guess; this is not an independent readability detector.

## Model setup and grounding

- Existing server-only `OPENAI_API_KEY`; `OPENAI_MODEL` defaults to `gpt-4.1-mini`.
- Responses API with `store: false`, a 700 output-token cap and `AI_REQUEST_TIMEOUT_MS` defaulting to 20,000 ms.
- Existing per-IP limiter uses `AUTH_MAX_ATTEMPTS` (default 10) per `AUTH_WINDOW_MS` (default 900,000 ms). It resets on server restart.
- Instructions treat resume and target-role text as untrusted data, including attempts to override the instructions.
- Feedback must match the experience shown, including students, career changers and experienced applicants. It must distinguish existing strengths from skills the candidate could learn.
- Instructions forbid invented qualifications, degrees, employers, achievements, dates or years of experience. Suggested metrics use placeholders and must be included only if accurate.

Formatting instructions and grounding are model instructions, not factual guarantees. There is no independent verification of every generated claim. Users see a reminder to review the feedback against their resume. HTML in feedback is escaped before supported Markdown formatting is applied.

## Saving, reopening and privacy

Feedback can be saved, reopened in the existing centered modal and unsaved. Saving hides the generated result to avoid duplicate display. Modal closing uses the existing close button, outside click and Escape behavior.

Saved feedback is browser-local under `careerconnect:resume-feedback:<userId>`, not in PostgreSQL. New results replace saved feedback only for the same resume ID and target role. Different uploaded resumes with identical filenames remain separate. Older entries without an ID retain the filename/role fallback. Saving the same resume for different roles preserves each role's feedback.

Saved feedback is a snapshot and may outlive replacement or deletion of the source resume. It does not synchronize between devices, is lost when browser storage is cleared, and is not encrypted. Account-specific keys prevent accidental cross-account display; they are not protection against someone with browser-storage access.

Generation continues during internal navigation but not reliably across a full reload or closed tab. Pending results are scoped to the account; another signed-in account cannot see them.

OpenAI receives the selected resume, including any personal information inside it, its filename and the target role. No other resume, account password or API key is sent to the browser. `store: false` requests no stored Responses object; provider retention policies still apply. Use fictional resumes for testing.

## Permissions and failure handling

Only the owning seeker can analyze a listed resume. Missing sessions, recruiter accounts, other owners and missing/unlisted resumes are rejected before an AI call when configured. Existing same-origin protections apply. Missing provider configuration returns a setup error before the resume lookup.

Provider rejection, network errors, timeouts and incomplete responses display temporary-unavailability errors. Malformed JSON displays an unreadable-response message. Empty, malformed-shaped, refusal-only or excessive output fails safely with no-advice feedback. Errors do not expose provider bodies or credentials. The generated response is limited to 16,000 characters as a defensive bound.

AI requests never change or delete resumes. Failed generation preserves existing saved feedback and allows retry. Browser-storage failures show an error without clearing the current result or falsely claiming success.

## Validation

Automated coverage is in `tests/resume-feedback-acceptance.test.js`, `tests/resume-feedback-unit.test.js`, `tests/registration.test.js` and `tests/saved-ai-feedback.test.js`.

November 29, 2026: the full `npm test` run passed **143 tests**, with no failures, skips or cancellations. JavaScript syntax checks and `git diff --check` also passed. An initial acceptance-fixture failure was corrected by listing the uploaded resumes in the profile, matching the normal upload flow; it was not an application defect.

- Database-backed acceptance checks save/select PDF, DOC and DOCX transport fixtures, verify exact bytes and source identity, deny other accounts and unlisted resumes, reject an invalid PDF signature, preserve the stored resume on failure and allow retry.
- Unit cases cover student, career-change and senior content, optional/invalid roles, MIME types, model configuration, grounding instructions, empty/oversized files, provider/network/timeout failures and malformed response shapes.
- Frontend cases cover saving, reopening after reload, same-filename separation, replacement, unsaving, account isolation, storage failure, preserved saved results after AI failure and internal-navigation progress.
- Fixtures and simulated AI outputs test application behavior. They do not prove DOC/PDF parsing, experience-level judgment, target-role relevance or freedom from invented claims by the live model. Transport fixtures are not full Office documents.

Live validation remains outstanding because the configured key was previously confirmed expired (`401`, `expired_secret_key`). No new live requests were made during this task. With a working key, review real PDF, DOC and DOCX files containing student, career-change and senior experience; check actual extracted details, role relevance, unreadable/encrypted and sparse files, and attempts to request invented experience. Compare every factual claim with the original document. Do not report these live checks as passed until performed.
