const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createServer, closeStores, stores } = require("../helpers/postgres-helper");

let server;
let base;
let dataDirectory;
let dataFile;
const valid = { name: "Alex Candidate", email: "alex@example.com", password: "test-password-123", role: "seeker" };

before(async () => {
  dataDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "careerconnect-test-"));
  dataFile = path.join(dataDirectory, "users.sqlite");
  server = await createServer({ dataFile });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  await new Promise(resolve => server.close(resolve));
  await closeStores();
  fs.rmSync(dataDirectory, { recursive: true, force: true });
});

async function post(data, endpoint = "/api/register", origin = base, cookie) {
  const response = await fetch(origin + endpoint, {
    method: "POST", headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}) }, body: JSON.stringify(data),
  });
  return { status: response.status, body: await response.json(), cookie: response.headers.get("set-cookie")?.split(";")[0] };
}

test("1.7: registers a seeker and returns public account details", async () => {
  const result = await post(valid);
  assert.equal(result.status, 201);
  assert.equal(result.body.user.email, valid.email);
  assert.equal(result.body.user.name, valid.name);
  assert.equal(result.body.user.role, "seeker");
  assert.match(result.body.user.id, /^[a-f0-9-]{36}$/);
  assert.deepEqual(Object.keys(result.body.user).sort(), ["email", "id", "name", "role"]);
});

test("1.7: registers a recruiter and normalizes email and name", async () => {
  const result = await post({ ...valid, name: "  Taylor  ", email: " HIRE@EXAMPLE.COM ", role: "recruiter" });
  assert.equal(result.status, 201);
  assert.equal(result.body.user.name, "Taylor");
  assert.equal(result.body.user.email, "hire@example.com");
  assert.equal(result.body.user.role, "recruiter");
});

const invalidCases = [
  ["missing name", { name: undefined }],
  ["blank name", { name: "   " }],
  ["long name", { name: "a".repeat(81) }],
  ["non-string name", { name: 42 }],
  ["missing email", { email: undefined }],
  ["invalid email", { email: "not-an-email" }],
  ["long email", { email: "a".repeat(121) + "@example.com" }],
  ["non-string email", { email: [] }],
  ["missing password", { password: undefined }],
  ["short password", { password: "short" }],
  ["blank password", { password: "        " }],
  ["long password", { password: "a".repeat(129) }],
  ["non-string password", { password: 12345678 }],
  ["missing role", { role: undefined }],
  ["invalid role", { role: "admin" }],
];
for (const [label, fields] of invalidCases) {
  test(`1.8: rejects ${label}`, async () => {
    const result = await post({ ...valid, email: "invalid-case@example.com", ...fields });
    assert.equal(result.status, 400);
    assert.equal(typeof result.body.message, "string");
    assert.equal(result.body.user, undefined);
  });
}

test("1.8: rejects duplicate email regardless of case or whitespace", async () => {
  await post({ ...valid, email: "duplicate@example.com" });
  const result = await post({ ...valid, email: " DUPLICATE@EXAMPLE.COM " });
  assert.equal(result.status, 409);
});

test("invalid attempts do not reserve an email address", async () => {
  const result = await post({ ...valid, email: "invalid-case@example.com" });
  assert.equal(result.status, 201);
});

test("1.8: rejects malformed JSON and non-object bodies", async () => {
  const malformed = await fetch(base + "/api/register", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{" });
  assert.equal(malformed.status, 400);
  for (const data of [null, [], "text"]) assert.equal((await post(data)).status, 400);
});

test("1.8: rejects wrong method, content type, and oversized body", async () => {
  assert.equal((await fetch(base + "/api/register")).status, 405);
  assert.equal((await fetch(base + "/api/register", { method: "POST", body: "text" })).status, 415);
  assert.equal((await post({ ...valid, name: "a".repeat(40000) })).status, 413);
});

test("newly registered account can log in; wrong credentials are rejected", async () => {
  await post({ ...valid, email: "login@example.com" });
  assert.equal((await post({ email: "login@example.com", password: valid.password }, "/api/login")).status, 200);
  assert.equal((await post({ email: "login@example.com", password: "incorrect-password" }, "/api/login")).status, 401);
});

test("accounts persist in the shared PostgreSQL database across server instances", async () => {
  await post({ ...valid, email: "persistent@example.com" });
  const fresh = await createServer({ dataFile });
  await new Promise(resolve => fresh.listen(0, "127.0.0.1", resolve));
  try {
    const origin = `http://127.0.0.1:${fresh.address().port}`;
    assert.equal((await post({ email: "persistent@example.com", password: valid.password }, "/api/login", origin)).status, 200);
    assert.equal((await post({ ...valid, email: "persistent@example.com" }, "/api/register", origin)).status, 409);
  } finally { await new Promise(resolve => fresh.close(resolve)); }
});

test("stored accounts contain a salt and hash but never the plaintext password", async () => {
  await post({ ...valid, email: "stored@example.com", password: "stored-password-123" });
  const account = await stores.get(dataFile).findByEmail("stored@example.com");
  assert.equal(typeof account.salt, "string");
  assert.equal(typeof account.passwordHash, "string");
  assert.equal(JSON.stringify(account).includes("stored-password-123"), false);
});

test("uses a configured API base path", async () => {
  const customFile = path.join(dataDirectory, "custom-api-users.sqlite");
  const configured = await createServer({ dataFile: customFile, config: { apiBasePath: "/service/auth" } });
  await new Promise(resolve => configured.listen(0, "127.0.0.1", resolve));
  try {
    const origin = `http://127.0.0.1:${configured.address().port}`;
    const clientConfig = await (await fetch(origin + "/config.js")).text();
    assert.match(clientConfig, /"apiBasePath":"\/service\/auth"/);
    assert.equal((await post(valid, "/service/auth/register", origin)).status, 201);
    assert.equal((await post(valid, "/api/register", origin)).status, 404);
  } finally {
    await new Promise(resolve => configured.close(resolve));
  }
});

test("limits repeated failed login attempts", async () => {
  const throttledFile = path.join(dataDirectory, "throttled-users.sqlite");
  const throttled = await createServer({ dataFile: throttledFile, config: { authMaxAttempts: 2, authWindowMs: 60000 } });
  await new Promise(resolve => throttled.listen(0, "127.0.0.1", resolve));
  try {
    const origin = `http://127.0.0.1:${throttled.address().port}`;
    await post({ ...valid, email: "limited@example.com" }, "/api/register", origin);
    const credentials = { email: "limited@example.com", password: "wrong-password" };
    assert.equal((await post(credentials, "/api/login", origin)).status, 401);
    assert.equal((await post(credentials, "/api/login", origin)).status, 401);
    assert.equal((await post(credentials, "/api/login", origin)).status, 429);
  } finally {
    await new Promise(resolve => throttled.close(resolve));
  }
});

const feedbackResumeContent = Buffer.from("%PDF-1.4 test resume").toString("base64");

async function uploadFeedbackResume(origin) {
  const account = await post(valid, "/api/register", origin);
  assert.equal(account.status, 201);
  const upload = await post({
    action: "put",
    id: "feedback-resume",
    name: "candidate.pdf",
    content: feedbackResumeContent,
  }, "/api/files", origin, account.cookie);
  assert.equal(upload.status, 200);
  const saved = await post({
    person: { id: account.body.user.id, name: valid.name, profile: {}, saved: [], resumes: [{ id: "feedback-resume" }] },
  }, "/api/state", origin, account.cookie);
  assert.equal(saved.status, 200);
  return account.cookie;
}

test("resume feedback reports a clear setup error when OpenAI is not configured", async () => {
  const result = await post({ resumeId: "feedback-resume" }, "/api/resume-feedback");
  assert.equal(result.status, 503);
  assert.match(result.body.message, /not configured/i);
});

test("resume feedback sends the saved resume file to OpenAI without exposing its key", async () => {
  const requests = [];
  const feedbackFile = path.join(dataDirectory, "feedback-users.sqlite");
  const feedbackServer = await createServer({
    dataFile: feedbackFile,
    config: { openAiApiKey: "test-key", openAiModel: "test-model" },
    fetch: async (url, options) => {
      requests.push({ url, options });
      return new Response(JSON.stringify({
        status: "completed",
        output: [{ content: [{ type: "output_text", text: "Strengths\n- Clear skills" }, { type: "output_text", text: "Improvements\n- Add outcomes\n\nTailoring\n- Match keywords" }] }],
      }), { status: 200 });
    },
  });
  await new Promise(resolve => feedbackServer.listen(0, "127.0.0.1", resolve));
  try {
    const origin = `http://127.0.0.1:${feedbackServer.address().port}`;
    const cookie = await uploadFeedbackResume(origin);
    const result = await post({ resumeId: "feedback-resume", targetRole: "Junior developer" }, "/api/resume-feedback", origin, cookie);
    assert.equal(result.status, 200);
    assert.match(result.body.feedback, /Strengths/);
    assert.equal(result.body.resumeName, "candidate.pdf");
    assert.equal(result.body.targetRole, "Junior developer");
    const [role, file] = JSON.parse(requests[0].options.body).input[0].content;
    assert.equal(role.text, "Target role: Junior developer");
    assert.deepEqual(file, {
      type: "input_file",
      filename: "candidate.pdf",
      file_data: "data:application/pdf;base64," + feedbackResumeContent,
    });
    assert.equal(requests.length, 1);
    assert.equal(requests[0].url, "https://api.openai.com/v1/responses");
    assert.equal(requests[0].options.headers.Authorization, "Bearer test-key");
    assert.match(requests[0].options.body, /test-model/);
    assert.match(requests[0].options.body, /"store":false/);
    assert.match(requests[0].options.body, /"max_output_tokens":700/);
    assert.doesNotMatch(JSON.stringify(result.body), /test-key/);
  } finally {
    await new Promise(resolve => feedbackServer.close(resolve));
  }
});

test("resume feedback handles an unavailable OpenAI response without exposing provider details", async () => {
  const feedbackServer = await createServer({
    dataFile: path.join(dataDirectory, "feedback-upstream-users.sqlite"),
    config: { openAiApiKey: "test-key" },
    fetch: async () => new Response(JSON.stringify({ error: { message: "provider detail" } }), { status: 429 }),
  });
  await new Promise(resolve => feedbackServer.listen(0, "127.0.0.1", resolve));
  try {
    const origin = `http://127.0.0.1:${feedbackServer.address().port}`;
    const cookie = await uploadFeedbackResume(origin);
    const result = await post({ resumeId: "feedback-resume" }, "/api/resume-feedback", origin, cookie);
    assert.equal(result.status, 503);
    assert.match(result.body.message, /temporarily unavailable/i);
    assert.doesNotMatch(result.body.message, /provider detail|OpenAI/i);
  } finally {
    await new Promise(resolve => feedbackServer.close(resolve));
  }
});

test("resume feedback handles malformed OpenAI JSON", async () => {
  const feedbackServer = await createServer({
    dataFile: path.join(dataDirectory, "feedback-malformed-users.sqlite"),
    config: { openAiApiKey: "test-key" },
    fetch: async () => new Response("not json", { status: 200, headers: { "Content-Type": "application/json" } }),
  });
  await new Promise(resolve => feedbackServer.listen(0, "127.0.0.1", resolve));
  try {
    const origin = `http://127.0.0.1:${feedbackServer.address().port}`;
    const cookie = await uploadFeedbackResume(origin);
    const result = await post({ resumeId: "feedback-resume" }, "/api/resume-feedback", origin, cookie);
    assert.equal(result.status, 503);
    assert.match(result.body.message, /unreadable response/i);
  } finally {
    await new Promise(resolve => feedbackServer.close(resolve));
  }
});

test("resume feedback handles an OpenAI response with no usable advice", async () => {
  const feedbackServer = await createServer({
    dataFile: path.join(dataDirectory, "feedback-empty-users.sqlite"),
    config: { openAiApiKey: "test-key" },
    fetch: async () => new Response(JSON.stringify({ output: [{ content: [{ type: "refusal", text: "" }] }] }), { status: 200 }),
  });
  await new Promise(resolve => feedbackServer.listen(0, "127.0.0.1", resolve));
  try {
    const origin = `http://127.0.0.1:${feedbackServer.address().port}`;
    const cookie = await uploadFeedbackResume(origin);
    const result = await post({ resumeId: "feedback-resume" }, "/api/resume-feedback", origin, cookie);
    assert.equal(result.status, 503);
    assert.match(result.body.message, /no advice/i);
  } finally {
    await new Promise(resolve => feedbackServer.close(resolve));
  }
});

test("resume feedback rejects an incomplete OpenAI response", async () => {
  const feedbackServer = await createServer({
    dataFile: path.join(dataDirectory, "feedback-incomplete-users.sqlite"),
    config: { openAiApiKey: "test-key" },
    fetch: async () => new Response(JSON.stringify({ status: "incomplete", output: [{ content: [{ type: "output_text", text: "Partial advice" }] }] }), { status: 200 }),
  });
  await new Promise(resolve => feedbackServer.listen(0, "127.0.0.1", resolve));
  try {
    const origin = `http://127.0.0.1:${feedbackServer.address().port}`;
    const cookie = await uploadFeedbackResume(origin);
    const result = await post({ resumeId: "feedback-resume" }, "/api/resume-feedback", origin, cookie);
    assert.equal(result.status, 503);
    assert.match(result.body.message, /temporarily unavailable/i);
  } finally {
    await new Promise(resolve => feedbackServer.close(resolve));
  }
});

test("resume feedback limits repeated requests before calling OpenAI", async () => {
  let calls = 0;
  const feedbackServer = await createServer({
    dataFile: path.join(dataDirectory, "feedback-throttled-users.sqlite"),
    config: { openAiApiKey: "test-key", authMaxAttempts: 2, authWindowMs: 60000 },
    fetch: async () => {
      calls += 1;
      return new Response(JSON.stringify({ output_text: "Strengths\n- Clear skills" }), { status: 200 });
    },
  });
  await new Promise(resolve => feedbackServer.listen(0, "127.0.0.1", resolve));
  try {
    const origin = `http://127.0.0.1:${feedbackServer.address().port}`;
    const cookie = await uploadFeedbackResume(origin);
    const request = { resumeId: "feedback-resume" };
    assert.equal((await post(request, "/api/resume-feedback", origin, cookie)).status, 200);
    assert.equal((await post(request, "/api/resume-feedback", origin, cookie)).status, 200);
    const result = await post(request, "/api/resume-feedback", origin, cookie);
    assert.equal(result.status, 429);
    assert.match(result.body.message, /too many attempts/i);
    assert.equal(calls, 2);
  } finally {
    await new Promise(resolve => feedbackServer.close(resolve));
  }
});

test("resume feedback validates its input before calling OpenAI", async () => {
  let calls = 0;
  const validationServer = await createServer({
    dataFile: path.join(dataDirectory, "feedback-validation-users.sqlite"),
    config: { openAiApiKey: "test-key" },
    fetch: async () => { calls += 1; throw new Error("should not run"); },
  });
  await new Promise(resolve => validationServer.listen(0, "127.0.0.1", resolve));
  try {
    const origin = `http://127.0.0.1:${validationServer.address().port}`;
    const cookie = await uploadFeedbackResume(origin);
    const result = await post({ resumeId: " " }, "/api/resume-feedback", origin, cookie);
    assert.equal(result.status, 400);
    assert.equal(calls, 0);
  } finally {
    await new Promise(resolve => validationServer.close(resolve));
  }
});

test("serves the frontend but never exposes server source", async () => {
  assert.equal((await fetch(base + "/")).status, 200);
  assert.equal((await fetch(base + "/server.js")).status, 404);
});
