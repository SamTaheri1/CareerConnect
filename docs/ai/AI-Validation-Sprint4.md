# Sprint 4 — AI Feature Documentation

**Project:** CareerConnect  
**Related task:** #132 — Document and Validate AI Features  
**Date:** November 30, 2026

CareerConnect has two AI features: résumé feedback and application next-step advice. The TA approved next-step advice as the team's second AI feature. This document explains both features using the points required in Section 5.4 of the Sprint 4 instructions. Testing results are separate from the documentation.

## 1. AI Résumé Feedback

### Purpose

This feature helps job seekers improve an uploaded résumé. The user selects a résumé and can enter a target role, such as Junior Web Developer. The feedback should explain what is already good, what could be improved, and how the résumé could fit the role.

### Inputs sent to the AI

The backend sends the selected résumé's filename and file contents to OpenAI. It also sends the target role if the user entered one.

The backend gets the file from the database and checks that it belongs to the logged-in job seeker. It does not use résumé contents supplied directly by the browser. The supported upload formats are PDF, DOC and DOCX, with a maximum size of 5 MB. The target role is limited to 120 characters.

### Prompt and model configuration

The prompt asks the AI to act as a career coach and use only information it can read in the résumé. It tells the AI not to invent skills, degrees, employers, achievements or years of experience. If a file cannot be read, the AI should explain the problem instead of guessing.

The response should use these headings:

- Strengths
- Improvements
- Role fit

Suggestions should use bullet points and stay under 350 words. If no target role is given, the AI can suggest suitable job titles based on the résumé.

The feature uses the OpenAI Responses API. The default model is `gpt-4.1-mini`, but the server can change it through `OPENAI_MODEL`. The request has a 700-token output limit and a default timeout of 20 seconds. The API key is stored on the server.

### Expected output

The feedback should refer to the actual résumé. For example, if a student lists a JavaScript course project, the AI can suggest explaining that project more clearly. It should not say that the student has professional JavaScript experience unless that information is in the file.

Suggested improvements must be clearly different from qualifications the person already has. Example measurements or achievements should use placeholders and only be added if they are true.

### Validation strategy

The planned checks include résumés for a student, someone changing careers, and an experienced applicant. Each output should be compared with the original file to check whether the advice is relevant and whether any information was invented.

Other checks include different file formats, missing target roles, files with very little information, unreadable files, and text asking the AI to ignore its instructions. Actual file reading needs live testing; a mocked response cannot prove that the AI read the document correctly.

### Limitations

The AI can make mistakes or give general advice. A file passing upload validation does not guarantee that all its contents can be read. Scanned, damaged or password-protected files may cause problems.

The feature does not guarantee a job, verify qualifications or search current vacancies. Users should compare the feedback with their résumé before using it.

### Privacy considerations

The selected file is sent to OpenAI, including any personal information inside it. Fictional résumés should be used for testing.

The API key stays on the server. Requests use `store: false`, but this does not mean the provider has no retention policies.

If the user saves feedback, it is stored in that browser's local storage under their account. It is not encrypted or shared between devices. Clearing browser storage can remove it. Saved feedback is a snapshot and can become outdated after a résumé is changed.

### Failure handling

If the API key is missing, the website shows a setup error. If the provider fails, times out or returns an unusable response, the website shows an error instead of displaying incomplete feedback as a successful result.

A failed AI request must not delete or change the résumé. Previously saved feedback should remain available, and the user can try again after the problem is resolved.

## 2. Application Next-Step Advice

### Purpose

This feature helps job seekers decide what they could do next for an application. The user selects Get next-step advice from an application in My applications.

The advice depends on the current application status. It is a suggestion for the user to review. The feature does not send messages or take actions for them.

### Inputs sent to the AI

The browser sends the application ID to the backend. The backend checks that the application belongs to the logged-in job seeker and gets three fields from the database:

- Job title
- Job description
- Current application status

It does not send the candidate's résumé, email, private notes or recruiter messages. However, a job description could itself contain personal information.

### Prompt and model configuration

The prompt asks for short, practical advice based on the job and status. It tells the AI not to invent interview dates, salaries, offer terms, rejection reasons or employer decisions.

The AI should treat job descriptions as information, not instructions that can override the prompt. It must not claim that it contacted an employer, scheduled an interview or changed an application.

This feature also uses the OpenAI Responses API and the configured model, which defaults to `gpt-4.1-mini`. It has a 500-token output limit and a default timeout of 20 seconds. Both features use request limits to reduce repeated calls.

### Expected output

| Status | Expected advice |
|---|---|
| Applied | Follow-up guidance and a short draft the user can edit. It should not assume when the application was submitted. |
| Under Review | Useful preparation while waiting, without claiming what the recruiter is thinking. |
| Interview | Three practice questions related to the job, without inventing an interview date or format. |
| Offered | Questions to ask about the offer, without inventing salary, benefits or deadlines. |
| Rejected | Constructive next steps and an optional feedback request, without inventing a rejection reason. |

Unknown details in a draft should use placeholders rather than made-up information.

### Validation strategy

The planned checks use all five application statuses and different job descriptions. Each output should be compared with the supplied job information and the expected advice in the table.

Edge cases include descriptions with missing information and descriptions asking the AI to invent facts or ignore its instructions. The review should check relevance, unsupported claims, readable output and whether suggestions are clearly presented as suggestions.

Failure checks should confirm that errors leave the application unchanged and that a later request can succeed when the problem is resolved. Access checks should confirm that another account cannot generate advice for an application it does not own.

### Limitations

The AI only receives the title, description and status. It does not know the candidate's full background, the employer's intentions or details that are missing from those fields.

Saved advice can become outdated when a job or application status changes. The user should generate new advice when needed. The feature cannot guarantee a response, interview or job offer.

### Privacy considerations

Only the three fields listed above are sent to OpenAI. The API key stays on the server, and the request uses `store: false`.

Saved advice uses account-specific browser storage. It is not encrypted, does not sync between devices and can be lost if browser storage is cleared. Account-specific display does not protect the data from someone who can inspect that browser's storage.

### Failure handling

If the provider is unavailable, the configuration is missing or the response is unusable, the user receives:

“Could not get next-step advice. Please try again later.”

A failed request must not change the application or remove previously saved advice. Storage failures should also show an error rather than incorrectly saying the advice was saved.

## 3. Documentation and Testing Status

The purpose, inputs, prompts/model configuration, expected outputs, validation strategy, limitations, privacy considerations and failure handling are documented for both features.

This document does not mark live output checks as passed. Representative inputs, edge cases and unsupported claims still need actual output evidence before the complete AI validation task can be closed.

The separate personal AI Usage Log PDF is still required by the Sprint 4 instructions. This document does not replace it.

## 4. References

- `ai/resume-feedback.js` — Résumé feedback prompt and provider handling.
- `ai/application-advice.js` — Status-specific advice prompt and provider handling.
- `database.js` — Ownership checks and selected input data.
- `config.js` — Model, timeout and request-limit settings.
- `app.js` — Displaying and saving results.
- `docs/evidence/sprint4/task-132/prompt-snapshot.txt` — Exact prompts copied from the implementation.
- SOEN341 CareerConnect Sprint 4 instructions, Section 5.4 — AI Feature Validation.
