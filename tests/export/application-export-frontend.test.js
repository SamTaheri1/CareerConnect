const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const source = fs.readFileSync(path.join(__dirname, "../../frontend/js/app.js"), "utf8");
const start = source.indexOf('  if (action === "export-application-analytics")');
const end = source.indexOf('  if (action === "filter-application-status")', start);

function fixture(request = async () => new Response("%PDF-fixture", { headers: { "content-type": "application/pdf" } })) {
  let person = { id: "one", role: "seeker" };
  const calls = [], messages = [], downloads = [], revoked = [];
  const button = { innerHTML: "Export to PDF", disabled: false, setAttribute(name, value) { this[name] = value; } };
  const scope = vm.createContext({
    user: () => person, applicationDateRange: { start: "2026-11-01", end: "2026-11-29" }, applicationFilter: "Interview",
    window: { CareerConnectConfig: { apiBasePath: "/custom-api" } }, URLSearchParams, Intl,
    fetch: async (...args) => { calls.push(args); return request(...args); },
    URL: { createObjectURL: () => "blob:export", revokeObjectURL: value => revoked.push(value) },
    document: { body: { append() {} }, createElement: () => ({ click() { downloads.push({ href: this.href, name: this.download }); }, remove() {} }) },
    setTimeout: callback => callback(), toast: message => messages.push(message),
  });
  vm.runInContext('async function click(button) { const action = "export-application-analytics";\n' + source.slice(start, end) + "}", scope);
  return { calls, messages, downloads, revoked, button, click: () => scope.click(button), switchAccount: value => { person = value; } };
}

test("export button sends selected filters, downloads a PDF and restores its state", async () => {
  const f = fixture();
  await f.click();
  const url = new URL(f.calls[0][0], "http://example.test");
  assert.equal(url.pathname, "/custom-api/application-analytics.pdf");
  assert.equal(url.searchParams.get("start"), "2026-11-01");
  assert.equal(url.searchParams.get("end"), "2026-11-29");
  assert.equal(url.searchParams.get("status"), "Interview");
  assert.ok(url.searchParams.get("timeZone"));
  assert.equal(f.downloads[0].name, "careerconnect-application-analytics.pdf");
  assert.deepEqual(f.revoked, ["blob:export"]);
  assert.equal(f.button.disabled, false);
  assert.equal(f.button.innerHTML, "Export to PDF");
  assert.equal(f.button["aria-busy"], "false");
});

test("export rejects HTTP errors, network failure and non-PDF successful responses", async () => {
  for (const response of [
    async () => new Response("error", { status: 500 }),
    async () => { throw new Error("network failure"); },
    async () => new Response("<html>Login</html>", { headers: { "content-type": "text/html" } }),
  ]) {
    const f = fixture(response);
    await f.click();
    assert.equal(f.downloads.length, 0);
    assert.match(f.messages[0], /Could not export/);
    assert.equal(f.button.disabled, false);
  }
});

test("export prevents duplicate requests and does not download after account changes", async () => {
  let resolve;
  const f = fixture(() => new Promise(done => { resolve = done; }));
  const pending = f.click();
  await f.click();
  assert.equal(f.calls.length, 1);
  assert.equal(f.button.disabled, true);
  f.switchAccount({ id: "two", role: "seeker" });
  resolve(new Response("%PDF-fixture", { headers: { "content-type": "application/pdf" } }));
  await pending;
  assert.equal(f.downloads.length, 0);
  assert.equal(f.messages.length, 0);
  for (const person of [null, { id: "recruiter", role: "recruiter" }]) {
    f.switchAccount(person);
    await f.click();
  }
  assert.equal(f.calls.length, 1);
});
