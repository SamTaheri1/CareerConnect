const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createTestDatabase } = require("../helpers/postgres-helper");
const { createResumeFeedbackHandler } = require("../../backend/ai/resume-feedback");

test("resume feedback acceptance: stored files, ownership and failures", async t => {
  const db = await createTestDatabase();
  const seeker = { id: "feedback-owner", role: "seeker", name: "Candidate", email: "feedback@example.test" };
  const other = { ...seeker, id: "feedback-other", email: "other-feedback@example.test" };
  const recruiter = { ...seeker, id: "feedback-recruiter", role: "recruiter", email: "feedback-recruiter@example.test" };
  let person = seeker, fail = false, calls = 0;
  const sent = [];
  const handler = createResumeFeedbackHandler({
    config: { openAiApiKey: "fake-key", openAiModel: "test-model", aiRequestTimeoutMs: 1000 },
    limiter: { check() {} },
    store: { session: async () => person, resumeForFeedback: (...args) => db.resumeForFeedback(...args) },
    fetch: async (url, options) => {
      calls++;
      const body = JSON.parse(options.body);
      sent.push(body);
      if (fail) return new Response("provider details", { status: 401 });
      return new Response(JSON.stringify({ status: "completed", output_text: "## Strengths\n- Review the experience shown.\n## Improvements\n- Add evidence only if accurate.\n## Role fit\n- Compare the listed skills with the target role." }));
    },
  });
  const context = { socket: { remoteAddress: "127.0.0.1" } };
  try {
    for (const user of [seeker, other, recruiter]) await db.add({ user, salt: "salt", passwordHash: "hash" });
    // Transport fixtures, not complete Office documents. Actual extraction requires live AI validation.
    const files = [
      { id: "pdf", name: "student.pdf", bytes: Buffer.from("%PDF-1.4 Student: SQL coursework. No work experience.") },
      { id: "doc", name: "changer.doc", bytes: Buffer.concat([Buffer.from("d0cf11e0a1b11ae1", "hex"), Buffer.from("Teacher moving into software development")]) },
      { id: "docx", name: "senior.docx", bytes: Buffer.from("PK Senior developer: ten years JavaScript") },
    ];
    await t.test("PDF, DOC and DOCX are saved and the selected bytes reach the provider", async () => {
      for (const file of files) {
        await db.file(seeker, "put", file.id, { name: file.name, content: file.bytes.toString("base64") });
        const profile = (await db.state(seeker)).users[0];
        await db.save(seeker, { person: { ...profile, resumes: [...profile.resumes, { id: file.id }] } });
        const result = await handler({ resumeId: file.id, targetRole: " Software Developer " }, context);
        assert.equal(result.status, 200);
        assert.equal(result.resumeId, file.id);
        assert.equal(result.resumeName, file.name);
        assert.equal(result.targetRole, "Software Developer");
        assert.equal(sent.at(-1).input[0].content[1].file_data.split(",")[1], file.bytes.toString("base64"));
        assert.match(result.feedback, /## Strengths[\s\S]*## Improvements[\s\S]*## Role fit/);
      }
      await assert.rejects(db.file(seeker, "put", "fake", { name: "fake.pdf", content: Buffer.from("not PDF").toString("base64") }), e => e.status === 400);
    });
    await t.test("signed-out, recruiter, other-owner, missing and unlisted resumes never reach AI", async () => {
      const before = calls;
      for (const [user, id, status] of [[null, "pdf", 401], [recruiter, "pdf", 403], [other, "pdf", 404], [seeker, "missing", 404], [seeker, null, 400]]) {
        person = user;
        await assert.rejects(handler({ resumeId: id }, context), e => e.status === status);
      }
      person = seeker;
      await db.sql.prepare("UPDATE resumes SET listed = 0 WHERE id = ?").run("doc");
      await assert.rejects(handler({ resumeId: "doc" }, context), e => e.status === 404);
      assert.equal(calls, before);
    });
    await t.test("provider failure preserves the resume and a later request can succeed", async () => {
      const before = await db.resumeForFeedback(seeker, "pdf");
      fail = true;
      await assert.rejects(handler({ resumeId: "pdf" }, context), e => e.status === 503 && !e.message.includes("provider details"));
      assert.deepEqual(await db.resumeForFeedback(seeker, "pdf"), before);
      fail = false;
      assert.equal((await handler({ resumeId: "pdf" }, context)).status, 200);
    });
  } finally { await db.close(); }
});
