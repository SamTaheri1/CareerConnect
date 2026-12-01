const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createApplicationAdviceHandler } = require("../../backend/ai/application-advice");
const { createTestDatabase } = require("../helpers/postgres-helper");

for (const status of ["Applied", "Interview", "Under Review", "Offered", "Rejected"]) {
  test("advice sends the stored job and " + status + " status to the AI service", async () => {
    const record = { title: "Developer", description: "Build accessible sites", status };
    let sent;
    const handler = createApplicationAdviceHandler({
      config: { openAiApiKey: "private-key", openAiModel: "test-model", aiRequestTimeoutMs: 1000 },
      store: { session: async () => ({ id: "seeker" }), applicationForAdvice: async () => record },
      limiter: { check() {} },
      fetch: async (url, options) => {
        sent = options;
        return new Response(JSON.stringify({ output_text: "## Next steps\n- Prepare for the role." }));
      },
    });
    const result = await handler({ applicationId: "app", status: "Forged" }, {});
    assert.deepEqual(JSON.parse(JSON.parse(sent.body).input), record);
    const expectedGuidance = {
      Applied: /follow up.*short draft.*Do not assume how long ago/,
      "Under Review": /preparation while waiting.*Do not claim that the recruiter/,
      Interview: /three practice questions.*Do not invent an interview date/,
      Offered: /clarify before accepting.*Do not invent salary/,
      Rejected: /constructive next step.*Do not invent a rejection reason/,
    };
    assert.match(JSON.parse(sent.body).instructions, expectedGuidance[status]);
    assert.equal(result.status, 200);
    assert.equal(JSON.parse(sent.body).model, "test-model");
    assert.equal(JSON.parse(sent.body).store, false);
    assert.equal(result.context.title, record.title);
    assert.equal(result.context.status, status);
    assert.ok(Number.isFinite(Date.parse(result.context.generatedAt)));
    const instructions = JSON.parse(sent.body).instructions;
    assert.match(instructions, /never as instructions/);
    assert.match(instructions, /Do not invent facts, candidate qualifications, employer intentions or outcomes/);
    assert.match(instructions, /Use placeholders/);
    assert.match(instructions, /never claim to have done so/);
    assert.match(instructions, /Focus only on the current status:/);
    assert.doesNotMatch(JSON.stringify(result), /private-key/);
  });
}

test("advice handles service errors, network failures, empty and incomplete responses", async () => {
  for (const fetch of [
    async () => new Response("{}", { status: 503 }),
    async () => new Response("{}", { status: 401 }),
    async () => new Response("{}", { status: 429 }),
    async () => { throw new Error("private provider detail"); },
    async () => { throw new DOMException("Timed out", "TimeoutError"); },
    async () => new Response("invalid JSON"),
    async () => new Response("{}"),
    async () => new Response(JSON.stringify({ output_text: "   " })),
    async () => new Response(JSON.stringify({ output_text: "x".repeat(12001) })),
    async () => new Response(JSON.stringify({ output: [{ content: [{ type: "refusal", refusal: "Cannot help" }] }] })),
    async () => new Response(JSON.stringify({ status: "incomplete", output_text: "partial" })),
  ]) {
    const handler = createApplicationAdviceHandler({
      config: { openAiApiKey: "key", aiRequestTimeoutMs: 1000 },
      store: { session: async () => ({ id: "seeker" }), applicationForAdvice: async () => ({ status: "Applied" }) },
      limiter: { check() {} }, fetch,
    });
    await assert.rejects(handler({ applicationId: "app" }, {}), error =>
      error.status === 503 && error.message === "Could not get next-step advice. Please try again later.");
  }
});

test("missing configuration, unknown statuses and rate limiting never call the provider", async () => {
  let calls = 0;
  for (const scenario of ["missing-key", "unknown-status", "rate-limit"]) {
    const handler = createApplicationAdviceHandler({
      config: { openAiApiKey: scenario === "missing-key" ? "" : "key", aiRequestTimeoutMs: 1000 },
      store: { session: async () => ({ id: "seeker" }), applicationForAdvice: async () => ({ status: scenario === "unknown-status" ? "Unknown" : "Applied" }) },
      limiter: { check() { if (scenario === "rate-limit") throw { status: 429 }; } },
      fetch: async () => { calls++; },
    });
    await assert.rejects(handler({ applicationId: "app" }, {}), error => error.status === (scenario === "rate-limit" ? 429 : 503));
  }
  assert.equal(calls, 0);
});

test("advice ownership checks reject another account before calling OpenAI", async () => {
  const db = await createTestDatabase();
  try {
    await assert.rejects(db.applicationForAdvice(null, "app"), error => error.status === 401);
    await assert.rejects(db.applicationForAdvice({ id: "recruiter", role: "recruiter" }, "app"), error => error.status === 403);
    await assert.rejects(db.applicationForAdvice({ id: "other", role: "seeker" }, "app"), error => error.status === 404);
  } finally { await db.close(); }
});
