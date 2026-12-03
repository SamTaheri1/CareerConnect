# Application Next Step Advice

## Purpose and use

Job seekers can generate practical advice from an application card in **My applications**, then save, reopen or unsave it. Advice is a suggestion to review, not a message sent to an employer or an automatic change to an application.

| Current status | Expected advice |
| --- | --- |
| Applied | A suggested follow-up interval and a short editable draft, without assuming the submission date |
| Under Review | Preparation while waiting, without claiming a recruiter has read the application |
| Interview | Three role-specific practice questions, without inventing an interview date or format |
| Offered | Questions to clarify an offer, without inventing compensation or terms |
| Rejected | Constructive next steps and an optional feedback request, without inventing a rejection reason |

## Inputs and current data

`POST /api/application-advice` accepts `{ "applicationId": "..." }` and the existing session cookie. The backend joins the application's current job record and reads only **job title, job description and current application status**. Browser-supplied titles, descriptions and statuses are ignored. It does not send the resume, candidate name, email, submission note, private notes or recruiter messages.

The lookup requires a logged-in seeker who owns the application. Missing sessions return 401, recruiters 403, missing or another seeker's applications 404, and malformed IDs 400. These checks happen before contacting OpenAI. Existing same-origin checks also apply. The backend does not require the job to remain open, because advice is relevant to existing submissions.

Each generation reads the database again. A response describes the records as read before the AI request; an update during generation cannot retroactively change it. The response includes the server's job title, status and generation timestamp in `context`. Displayed advice identifies its source status and asks the user to regenerate after changes. Saved advice remains a snapshot, not a live status update. Older saved entries without context still open without inventing a status.

## Model setup and output

- Uses the existing server-side `OPENAI_API_KEY` and Responses API, with `OPENAI_MODEL` defaulting to `gpt-4.1-mini`.
- Uses `AI_REQUEST_TIMEOUT_MS`, default 20,000 ms, a 500 output-token limit and `store: false`.
- Reuses the existing per-account advice limiter: `AUTH_MAX_ATTEMPTS` defaults to 10 requests per `AUTH_WINDOW_MS` of 900,000 ms. This limiter is in memory and resets when the server restarts.
- Instructions select the current status's guidance. Job text is untrusted reference data, including text that attempts to override the instructions.
- Requests brief Markdown headings, bullets and emphasis. The browser escapes HTML before applying the supported formatting.
- Instructions prohibit invented candidate qualifications, employer intentions, outcomes and completed actions. Drafts should use placeholders for unknown information. The model cannot contact employers, schedule interviews or change records.

## Saving and navigation

Generation continues across internal website navigation and duplicate clicks do not start parallel requests for the same application. Progress, completion and errors are shown when the user returns. This is browser-memory state, so a full reload or closed browser does not preserve a pending request.

Saved advice is stored in this browser's `localStorage` under `careerconnect:application-advice:<userId>`. One saved result per application is kept, with its title and generation context. A new saved generation replaces that application's old saved result. Reopening restores its formatted text in the existing modal; unsaving removes it and shows confirmation. A remounted result correctly shows **Unsave advice** if it is already saved.

## Privacy and limitations

The API key stays on the server. Only the three job/application fields above go to OpenAI, but job descriptions may themselves contain personal information. `store: false` requests no stored Responses object; it is not a promise of zero provider retention. Provider account policies still apply.

Saved advice is browser-local, readable by scripts running on the same origin and not encrypted. Account-specific keys prevent accidental display in another account, but do not protect against someone with access to browser storage. Saved results do not sync between devices and are lost if browser storage is cleared.

AI can still produce inaccurate or unsupported claims despite these instructions. There is no factual verification service or guarantee that prompt injection will never succeed. The UI explicitly says to review suggestions before using them. Missing dates, offer terms and employer decisions must be checked by the user. The model only sees title and description, so it cannot tailor advice to information found only in other job fields or in a resume.

## Validation and failure handling

Unknown application statuses fail safely before calling the provider. Missing configuration, provider rejection, network/timeout errors, malformed JSON, refusal-only, empty, incomplete and excessive responses return a simple 503 message: **Could not get next-step advice. Please try again later.** Rate limiting returns 429. Provider bodies and credentials are not returned to the browser.

Generation never writes application, resume or job records. Failed requests leave existing saved advice untouched and allow retry. Browser storage failures display a separate error and do not falsely mark advice as saved or removed.

Validation on November 29, 2026:

- `npm test`: **133 passed**, zero failed, skipped or cancelled.
- `tests/application-advice.test.js`: all five statuses, model/privacy configuration, grounding and unsupported-claim instructions, provider errors including 429/timeouts, invalid responses, unknown statuses, missing configuration and rate limiting.
- `tests/application-advice-acceptance.test.js`: real HTTP sessions and isolated PostgreSQL queries with simulated AI; updated job data, every status, forged inputs, private-field exclusion, ownership, malformed/missing IDs, cross-site denial, unchanged records on generation/failure and successful retry.
- `tests/saved-ai-feedback.test.js`: save/reopen/unsave, reload, status snapshots, HTML escaping, account isolation, storage failure, background generation and failure recovery.
- Unsupported-claim checks verify the instructions supplied to the model. Simulated outputs demonstrate expected content, not proof of actual model reasoning or factual correctness.
- Live requests using fictional data were attempted for all five statuses. They failed; a diagnostic request confirmed provider HTTP **401**, surfaced as the intended generic 503. Live quality and injection-resistance validation remain blocked until the server has working OpenAI credentials. No shared application records were used or changed.

After restoring API access, manually review real outputs for every status against the table above. Include an untrusted description requesting invented salary or falsely claiming a message was sent. Check that it stays advisory, uses placeholders and makes no unsupported promises before presenting live results as validated.
