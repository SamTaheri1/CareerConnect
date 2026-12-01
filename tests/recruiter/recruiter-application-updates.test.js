const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { loadBrowserScript } = require("../helpers/browser-script");
const { createTestDatabase } = require("../helpers/postgres-helper");

test("AT-125: recruiter messages, status history and notification read state persist for the correct users", async t => {
  const database = await createTestDatabase();
  t.after(() => database.close());
  const recruiter = { id: "owner", role: "recruiter", name: "Recruiter One", email: "owner@example.test" };
  const otherRecruiter = { id: "other-owner", role: "recruiter", name: "Recruiter Two", email: "other-owner@example.test" };
  const candidate = { id: "candidate", role: "seeker", name: "Candidate", email: "candidate@example.test" };
  const otherSeeker = { id: "other-seeker", role: "seeker", name: "Other Seeker", email: "other@example.test" };
  for (const person of [recruiter, otherRecruiter, candidate, otherSeeker]) {
    await database.add({ user: person, salt: "salt", passwordHash: "hash" });
  }

  const job = {
    ...(await database.state(candidate)).jobs[0],
    id: "recruiter-update-job",
    ownerId: recruiter.id,
    deadline: "2099-12-31",
  };
  await database.save(recruiter, { jobs: [job] });
  await database.file(candidate, "put", "candidate-resume", {
    name: "candidate.pdf",
    content: Buffer.from("%PDF-1.4 candidate resume").toString("base64"),
  });
  const application = {
    id: "recruiter-update-application",
    jobId: job.id,
    userId: candidate.id,
    resumeId: "candidate-resume",
    name: candidate.name,
    email: candidate.email,
    note: "Please review my application.",
  };
  await database.save(candidate, { applications: [application] });

  await database.save(recruiter, {
    applications: [{ id: application.id, status: "Under Review", recruiterMessage: "  We are reviewing your application.  " }],
  });
  let saved = (await database.state(candidate)).applications.find(item => item.id === application.id);
  assert.equal(saved.status, "Under Review");
  assert.deepEqual(saved.history.map(item => item.status), ["Applied", "Under Review"]);
  assert.equal(saved.history.at(-1).message, "We are reviewing your application.");
  assert.equal(saved.history.at(-1).recruiterName, recruiter.name);

  let alerts = await database.notifications(candidate);
  const update = alerts.find(item => item.applicationId === application.id && item.kind === "status");
  assert.ok(update);
  assert.equal(update.message, "We are reviewing your application.");
  assert.equal(update.readAt, null);
  assert.equal((await database.notifications(otherSeeker)).length, 0);
  assert.equal((await database.notifications(otherRecruiter)).length, 0);
  await assert.rejects(
    database.markNotificationRead(otherSeeker, update.id),
    error => error.status === 404,
  );
  await database.markNotificationRead(candidate, update.id);
  alerts = await database.notifications(candidate);
  assert.ok(alerts.find(item => item.id === update.id).readAt);

  await database.save(recruiter, {
    applications: [{ id: application.id, status: "Under Review", recruiterMessage: "Please keep your contact details current." }],
  });
  saved = (await database.state(candidate)).applications.find(item => item.id === application.id);
  assert.equal(saved.status, "Under Review");
  assert.equal(saved.history.length, 3);
  assert.equal(saved.history.at(-1).message, "Please keep your contact details current.");
  assert.ok((await database.notifications(candidate)).some(item =>
    item.applicationId === application.id && item.title === "Message from recruiter"));

  const beforeUnauthorizedChanges = structuredClone(saved);
  for (const person of [candidate, otherRecruiter]) {
    await assert.rejects(
      database.save(person, { applications: [{ id: application.id, status: "Offered", recruiterMessage: "Unauthorized" }] }),
      error => error.status === 403,
    );
  }
  assert.deepEqual(
    (await database.state(candidate)).applications.find(item => item.id === application.id),
    beforeUnauthorizedChanges,
  );
});

test("AT-125: a job seeker sees escaped recruiter messages and complete status history in application details", () => {
  const source = fs.readFileSync(path.join(__dirname, "../../frontend/js/app.js"), "utf8");
  const functionSource = source.slice(source.indexOf("function recruiterMessages("), source.indexOf("startNotificationListeners();"));
  const candidate = { id: "candidate", role: "seeker" };
  const application = {
    id: "application",
    jobId: "job",
    userId: candidate.id,
    createdAt: "2026-11-20T10:00:00.000Z",
    name: "Candidate",
    email: "candidate@example.test",
    resumeName: "resume.pdf",
    note: "Submitted note",
    status: "Interview",
    history: [
      { status: "Applied", date: "2026-11-20T10:00:00.000Z" },
      { status: "Under Review", date: "2026-11-21T10:00:00.000Z", message: "First <script>", recruiterName: "Recruiter <One>" },
      { status: "Interview", date: "2026-11-22T10:00:00.000Z", message: "Second & latest", recruiterName: "Recruiter <One>" },
    ],
  };
  const rendered = [];
  const scope = vm.createContext({
    db: { jobs: [{ id: "job", title: "Developer", company: "CareerConnect" }], applications: [application] },
    user: () => candidate,
    date: value => value.slice(0, 10),
    badge: status => `<span>${status}</span>`,
    openModal: html => rendered.push(html),
    modal: { classList: { add() {} } },
    applicationTitleUpdates: new Map(),
  });
  scope.e = loadBrowserScript(scope, "ui.js", "CareerConnectUi").e;
  vm.runInContext(`${functionSource}; globalThis.showApplication = showSubmittedApplication;`, scope);
  scope.showApplication(application.id);

  assert.equal(rendered.length, 1);
  assert.match(rendered[0], /Messages from the recruiter/);
  assert.match(rendered[0], /Recruiter &lt;One&gt;/);
  assert.match(rendered[0], /First &lt;script&gt;/);
  assert.match(rendered[0], /Second &amp; latest/);
  assert.ok(rendered[0].indexOf("Second &amp; latest") < rendered[0].indexOf("First &lt;script&gt;"));
  assert.match(rendered[0], /Status history/);
  for (const status of ["Applied", "Under Review", "Interview"]) assert.match(rendered[0], new RegExp(status));

  scope.user = () => ({ id: "other", role: "seeker" });
  scope.showApplication(application.id);
  assert.equal(rendered.length, 1);
});
