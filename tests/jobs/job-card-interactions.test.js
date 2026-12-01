const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const source = fs.readFileSync(path.join(__dirname, "../../app.js"), "utf8");

function fixture() {
  const opened = [];
  let selected = "";
  const scope = vm.createContext({ renderDetail: (...args) => opened.push(args), window: { getSelection: () => ({ toString: () => selected }) } });
  const start = source.indexOf("function activateJobCard(");
  vm.runInContext(source.slice(start, source.indexOf('document.addEventListener("click", activateJobCard)', start)), scope);
  function click({ control = false, href, ...properties } = {}) {
    const card = { dataset: { jobCard: "job" } };
    const target = { closest: selector => selector === "[data-job-card]" ? card : selector === "a" ? (href ? { getAttribute: () => href } : null) : control ? {} : null };
    let prevented = false;
    scope.activateJobCard({ type: "click", button: 0, target, preventDefault: () => { prevented = true; }, ...properties });
    return prevented;
  }
  return { scope, opened, click, selectText: () => { selected = "Developer"; } };
}

test("job card body and job links open details in a popup", () => {
  const f = fixture();
  assert.equal(f.click(), true);
  assert.equal(f.click({ href: "#job/job" }), true);
  assert.deepEqual(f.opened, [["job", true], ["job", true]]);
});

test("job card controls, other links, modified clicks and selected text keep their own actions", () => {
  const f = fixture();
  for (const input of [{ control: true }, { href: "#edit-job/job" }, { href: "#candidates/job" }, { ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { button: 1 }]) assert.equal(f.click(input), false);
  f.selectText();
  assert.equal(f.click(), false);
  assert.equal(f.opened.length, 0);
});

test("focused job cards open with Enter or Space without intercepting child controls", () => {
  const f = fixture();
  const card = { dataset: { jobCard: "job" }, closest: () => card };
  for (const key of ["Enter", " ", "Escape"]) f.scope.activateJobCard({ type: "keydown", target: card, key, preventDefault() {} });
  f.scope.activateJobCard({ type: "keydown", target: { closest: () => card }, key: "Enter", preventDefault() {} });
  assert.deepEqual(f.opened, [["job", true], ["job", true]]);
});
