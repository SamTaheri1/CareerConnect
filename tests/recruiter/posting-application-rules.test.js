const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createTestDatabase } = require("../helpers/postgres-helper");

test("archived, closed and expired postings reject new applications while preserving existing submissions", async t => {
  const db = await createTestDatabase();
  t.after(() => db.close());
  const now = new Date("2026-11-19T12:00:00Z").getTime();
  t.mock.timers.enable({ apis: ["Date"], now });
  const recruiter = { id: "posting-owner", role: "recruiter", name: "Recruiter", email: "owner@posting.test" };
  const first = { id: "first-seeker", role: "seeker", name: "First", email: "first@posting.test" };
  const next = { id: "next-seeker", role: "seeker", name: "Next", email: "next@posting.test" };
  for (const user of [recruiter, first, next]) await db.add({ user, salt: "salt", passwordHash: "hash" });
  const job = { ...(await db.state(first)).jobs[0], id: "lifecycle-job", ownerId: recruiter.id, status: "Open", deadline: "2026-11-19" };
  await db.save(recruiter, { jobs: [job] });
  function application(person) {
    return { id: "application-" + person.id, jobId: job.id, userId: person.id,
      resumeId: "resume-" + person.id, name: person.name, email: person.email, note: "Interested in this role." };
  }
  for (const person of [first, next]) await db.file(person, "put", application(person).resumeId,
    { name: "resume.pdf", content: Buffer.from("%PDF-1.4 fixture").toString("base64") });
  await db.save(first, { applications: [application(first)] });
  const snapshot = async () => ({
    applications: await db.sql.prepare("SELECT * FROM applications ORDER BY id").all(),
    notifications: await db.sql.prepare("SELECT * FROM notifications ORDER BY id").all(),
    resume: await db.file(next, "get", application(next).resumeId),
  });
  for (const status of ["Archived", "Closed", "Open"]) {
    await db.save(recruiter, { jobs: [{ ...job, status }] });
    if (status === "Open") t.mock.timers.setTime(now + 86400000);
    const before = await snapshot();
    // A stale page or forged direct submission must not bypass the database rule.
    await assert.rejects(db.save(next, { applications: [application(next)] }), error =>
      error.status === 400 && error.message === "This job is no longer accepting applications.");
    assert.deepEqual(await snapshot(), before);
    assert.equal((await db.state(first)).applications.length, 1);
    assert.equal((await db.state(next)).applications.length, 0);
  }
  t.mock.timers.setTime(now);
  await db.save(recruiter, { jobs: [{ ...job, status: "Open", deadline: "2026-11-20" }] });
  await db.save(next, { applications: [application(next)] });
  assert.equal((await db.state(next)).applications[0].jobId, job.id);
  assert.equal((await db.state(first)).applications.length, 1);
});
