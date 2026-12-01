const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createTestDatabase } = require("../helpers/postgres-helper");
const { createServer } = require("../../server");
const { readPdf } = require("../helpers/pdf-helper");

test("application analytics PDF acceptance", async t => {
  const db = await createTestDatabase();
  const owner = { id: "export-owner", name: "Owner", email: "owner@export.test", role: "seeker" };
  const other = { ...owner, id: "export-other", email: "other@export.test" };
  const recruiter = { ...owner, id: "export-recruiter", email: "recruiter@export.test", role: "recruiter" };
  const statuses = ["Applied", "Under Review", "Interview", "Offered", "Rejected"];
  const cookies = {};
  let server, failRendering = false;
  try {
    for (const person of [owner, other, recruiter]) {
      await db.add({ user: person, salt: "salt", passwordHash: "hash" });
      cookies[person.id] = (await db.startSession(person.id)).split(";")[0];
    }
    const template = (await db.state(owner)).jobs[0];
    async function addApplication(person, number, title) {
      const key = person.id + "-" + number;
      await db.saveJob({ ...template, id: "job-" + key, title, company: "Maple Studio", ownerId: null });
      await db.file(person, "put", "resume-" + key, { name: "resume.pdf", content: Buffer.from("%PDF-1.4 fixture").toString("base64") });
      await db.save(person, { applications: [{ id: "app-" + key, jobId: "job-" + key, userId: person.id,
        resumeId: "resume-" + key, name: person.name, email: person.email, note: "PRIVATE_SUBMISSION_NOTE" }] });
      await db.sql.prepare("UPDATE applications SET status = ?, created_at = ? WHERE id = ?")
        .run(statuses[(number - 1) % 5], `2026-11-${String((number - 1) % 20 + 1).padStart(2, "0")}T12:00:00.000Z`, "app-" + key);
    }
    await addApplication(other, 1, "OTHER_ACCOUNT_SECRET_JOB");
    const store = new Proxy(db, { get(target, key) {
      if (key === "state") return async person => {
        const state = await target.state(person);
        if (failRendering) state.jobs = state.jobs.map(job => ({ ...job, title: { toString() { throw new Error("PRIVATE_PDF_RENDER_FAILURE"); } } }));
        return state;
      };
      return Reflect.get(target, key);
    } });
    server = await createServer({ store, config: { openAiApiKey: "", apiBasePath: "/api" } });
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
    const base = `http://127.0.0.1:${server.address().port}/api/application-analytics.pdf`;
    async function download(params = {}, cookie = cookies[owner.id], method = "GET") {
      return fetch(base + "?" + new URLSearchParams({ timeZone: "America/Toronto", ...params }), { method, headers: { cookie } });
    }
    async function pdfFrom(response) {
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("content-type"), "application/pdf");
      assert.match(response.headers.get("content-disposition"), /attachment; filename="careerconnect-application-analytics.pdf"/);
      assert.equal(response.headers.get("cache-control"), "no-store");
      const bytes = Buffer.from(await response.arrayBuffer());
      assert.equal(Number(response.headers.get("content-length")), bytes.length);
      assert.equal(bytes.subarray(0, 5).toString(), "%PDF-");
      const pdf = await readPdf(bytes);
      assert.doesNotMatch(pdf.text, /OTHER_ACCOUNT_SECRET_JOB|PRIVATE_SUBMISSION_NOTE|owner@export.test/);
      return pdf;
    }

    await t.test("AT-Technical Task 7: export with no applications", async () => {
      const pdf = await pdfFrom(await download());
      assert.match(pdf.text, /TOTAL APPLICATIONS 0/);
      assert.match(pdf.text, /No applications match the selected filters/);
      assert.doesNotMatch(pdf.text, /NaN|Infinity/);
      assert.equal(pdf.pages.length, 2);
    });

    await t.test("AT-Technical Task 8: small history includes totals, statuses, details and charts", async () => {
      for (let i = 1; i <= 5; i++) await addApplication(owner, i, `Export role ${String(i).padStart(3, "0")}`);
      const pdf = await pdfFrom(await download());
      assert.match(pdf.text, /TOTAL APPLICATIONS 5/);
      for (const status of statuses) assert.ok(pdf.pages[0].text.includes("1 " + status));
      for (let i = 1; i <= 5; i++) {
        const row = `Export role ${String(i).padStart(3, "0")} Maple Studio 2026-11-0${i} ${statuses[i - 1]}`;
        assert.ok(pdf.pages[1].text.includes(row), row);
      }
      for (const title of ["Status breakdown", "Share by status", "Applications over time"]) assert.ok(pdf.pages[0].text.includes(title));
      assert.ok(pdf.pages[0].paths > 30, "chart drawing paths exist, not just chart titles");
    });

    await t.test("AT-Technical Task 9: larger history is complete across numbered pages", async () => {
      for (let i = 6; i <= 80; i++) await addApplication(owner, i, `Export role ${String(i).padStart(3, "0")}`);
      const pdf = await pdfFrom(await download());
      assert.match(pdf.text, /TOTAL APPLICATIONS 80/);
      for (const status of statuses) assert.ok(pdf.pages[0].text.includes("16 " + status));
      assert.ok(pdf.pages.length > 3);
      for (let i = 1; i <= 80; i++) assert.equal(pdf.text.split(`Export role ${String(i).padStart(3, "0")}`).length - 1, 1);
      for (const [i, page] of pdf.pages.entries()) {
        assert.ok(page.text.includes(`${i + 1} / ${pdf.pages.length}`));
        if (i > 1) assert.match(page.text, /Application history \(continued\)/);
      }
    });

    await t.test("AT-Technical Task 10: date and status filters affect every exported section", async () => {
      const pdf = await pdfFrom(await download({ start: "2026-11-02", end: "2026-11-03", status: "Interview", userId: other.id }));
      assert.match(pdf.text, /TOTAL APPLICATIONS 4/);
      assert.match(pdf.pages[0].text, /4 Interview/);
      for (const status of statuses.filter(s => s !== "Interview")) assert.ok(pdf.pages[0].text.includes("0 " + status));
      for (const i of [3, 23, 43, 63]) assert.ok(pdf.text.includes(`Export role ${String(i).padStart(3, "0")}`));
      assert.doesNotMatch(pdf.text, /Export role 001|Export role 004/);
      assert.match(pdf.text, /2026-11-02 to 2026-11-03/);
      const empty = await pdfFrom(await download({ start: "2027-01-01" }));
      assert.match(empty.text, /TOTAL APPLICATIONS 0/);
    });

    await t.test("AT-Technical Task 11: permissions, invalid requests and rendering failure are safe", async () => {
      assert.equal((await download({}, "")).status, 401);
      assert.equal((await download({}, cookies[recruiter.id])).status, 403);
      assert.equal((await download({}, cookies[owner.id], "POST")).status, 405);
      for (const params of [{ start: "bad" }, { end: "2026-02-30" }, { start: "2026-11-10", end: "2026-11-01" }, { status: "Unknown" }, { timeZone: "Invalid/Zone" }]) {
        assert.equal((await download(params)).status, 400);
      }
      const before = await db.sql.prepare("SELECT id, status, created_at FROM applications ORDER BY id").all();
      failRendering = true;
      const response = await download();
      assert.equal(response.status, 500);
      assert.match(response.headers.get("content-type"), /application\/json/);
      assert.deepEqual(await response.json(), { message: "Something went wrong. Please try again." });
      assert.deepEqual(await db.sql.prepare("SELECT id, status, created_at FROM applications ORDER BY id").all(), before);
      failRendering = false;
      assert.equal((await download()).status, 200);
      await db.endSession({ headers: { cookie: cookies[owner.id] } });
      assert.equal((await download()).status, 401);
    });
  } finally {
    if (server) await new Promise(resolve => server.close(resolve));
    await db.close();
  }
});
