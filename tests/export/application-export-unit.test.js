const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const PDFDocument = require("pdfkit");
const { exportFilters, applicationExportData, createApplicationPdf, exportApplicationAnalytics } = require("../../backend/application-export");
const { readPdf } = require("../helpers/pdf-helper");
const filters = values => exportFilters(new URLSearchParams(values));

test("PDF filters accept defaults, leap dates, open intervals and every status", () => {
  assert.deepEqual(filters({}), { start: "", end: "", status: "All", timeZone: "UTC" });
  for (const status of ["All", "Applied", "Under Review", "Interview", "Offered", "Rejected"]) {
    assert.equal(filters({ status, start: "2024-02-29" }).status, status);
  }
  assert.equal(filters({ end: "2026-11-29" }).end, "2026-11-29");
});

test("PDF filters reject invalid, reversed, impossible dates, statuses and time zones", () => {
  for (const input of [{ start: "2026-02-29" }, { start: "2026-11-31" }, { start: "not-a-date" },
    { end: "2026-1-1" }, { start: "2026-11-20", end: "2026-11-19" }, { status: "Admin" }, { timeZone: "Made/Up" }]) {
    assert.throws(() => filters(input), error => error.status === 400);
  }
});

test("PDF data uses inclusive local dates, status, ownership and no private fields", () => {
  const state = { jobs: [{ id: "job", title: "Developer", company: "Studio" }], applications: [
    { userId: "one", jobId: "job", createdAt: "2026-11-02T04:59:00Z", status: "Applied", note: "private" },
    { userId: "one", jobId: "job", createdAt: "2026-11-02T05:00:00Z", status: "Interview" },
    { userId: "one", jobId: "job", createdAt: "2026-11-03T04:59:59Z", status: "Interview" },
    { userId: "one", jobId: "job", createdAt: "2026-11-03T05:00:00Z", status: "Interview" },
    { userId: "two", jobId: "job", createdAt: "2026-11-02T12:00:00Z", status: "Interview" },
  ] };
  const before = structuredClone(state);
  const report = applicationExportData(state, "one", filters({ start: "2026-11-02", end: "2026-11-02", status: "Interview", timeZone: "America/Toronto" }));
  assert.equal(report.total, 2);
  assert.equal(report.counts.Interview, 2);
  assert.equal(report.counts.Applied, 0);
  assert.equal(report.applications[0].date, "2026-11-02");
  assert.doesNotMatch(JSON.stringify(report), /private|userId/);
  assert.deepEqual(state, before);
});

test("PDF data sorts history, handles missing jobs and excludes undated rows with date filters", () => {
  const state = { jobs: [], applications: [
    { userId: "one", createdAt: "bad", status: "Applied" },
    { userId: "one", createdAt: "2026-11-29", status: "Applied" },
    { userId: "one", createdAt: "2026-11-01", status: "Rejected" },
  ] };
  const all = applicationExportData(state, "one", filters({}));
  assert.deepEqual(all.applications.map(app => app.date), ["2026-11-29", "2026-11-01", ""]);
  assert.equal(all.applications[0].title, "Unavailable job");
  assert.equal(applicationExportData(state, "one", filters({ end: "2026-11-29" })).total, 2);
  assert.equal(applicationExportData(state, "one", filters({ start: "2026-11-01" })).total, 2);
});

test("empty PDFs parse with zero totals, charts and clear empty states", async () => {
  const pdf = await readPdf(await createApplicationPdf(applicationExportData({ jobs: [], applications: [] }, "one", filters({}))));
  assert.equal(pdf.pages.length, 2);
  assert.match(pdf.text, /TOTAL APPLICATIONS 0/);
  assert.match(pdf.text, /No applications match/);
  assert.match(pdf.text, /No dated applications to plot/);
  assert.doesNotMatch(pdf.text, /NaN|Infinity/);
  assert.ok(pdf.pages[0].paths > 20);
});

test("PDF renderer wraps long labels and creates complete numbered continuation pages", async () => {
  const applications = Array.from({ length: 75 }, (_, i) => ({ userId: "one", jobId: "job", status: "Applied", createdAt: new Date(Date.UTC(2026, 8, i + 1)).toISOString() }));
  const state = { jobs: [{ id: "job", title: "Développeur - ".repeat(7), company: "Montréal Studio ".repeat(5) }], applications };
  const pdf = await readPdf(await createApplicationPdf(applicationExportData(state, "one", filters({}))));
  assert.ok(pdf.pages.length > 3);
  for (const [i, page] of pdf.pages.entries()) {
    assert.match(page.text, new RegExp(`${i + 1} / ${pdf.pages.length}`));
    if (i > 1) assert.match(page.text, /Application history \(continued\)/);
    for (const item of page.items) {
      assert.ok(item.transform[5] >= 20 && item.transform[5] <= page.height - 20, "text stays within vertical margins");
      assert.ok(item.transform[4] >= 35 && item.transform[4] + item.width <= page.width - 30, "text stays within horizontal margins");
    }
  }
  assert.match(pdf.text, /Développeur/);
});

test("PDF authorization stops before loading state", async () => {
  for (const [person, status] of [[null, 401], [{ role: "recruiter" }, 403]]) {
    await assert.rejects(exportApplicationAnalytics({ session: async () => person, state() { assert.fail("private state must not load"); } }, {}, new URLSearchParams()), error => error.status === status);
  }
});

test("PDF stream and synchronous rendering failures reject rather than deliver partial files", async () => {
  class BrokenPDF extends PDFDocument { end() { queueMicrotask(() => this.emit("error", new Error("simulated PDF stream failure"))); } }
  const scope = { require: name => name === "pdfkit" ? BrokenPDF : require(name), __dirname: path.join(__dirname, "../../backend"), module: { exports: {} }, Buffer, Intl, URLSearchParams };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../../backend/application-export.js"), "utf8"), scope);
  const report = applicationExportData({ jobs: [], applications: [] }, "one", filters({}));
  await assert.rejects(scope.module.exports.createApplicationPdf(report), /simulated PDF stream failure/);
  await assert.rejects(createApplicationPdf({ ...report, applications: [{ get title() { throw new Error("render failure"); } }] }), /render failure/);
});
