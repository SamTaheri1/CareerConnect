const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

test("every shared dialog dismisses on outside clicks while inside clicks stay open", () => {
  const source = fs.readFileSync(path.join(__dirname, "../../app.js"), "utf8");
  const start = source.indexOf('modal.addEventListener("click"');
  const end = source.indexOf('modal.addEventListener("close"', start);
  let click, closed = 0;
  const modal = { addEventListener: (event, handler) => { click = handler; },
    getBoundingClientRect: () => ({ left: 100, right: 500, top: 100, bottom: 500 }),
    close: () => { closed++; } };
  vm.runInNewContext(source.slice(start, end), { modal });
  click({ target: {}, clientX: 50, clientY: 50 });
  click({ target: modal, clientX: 200, clientY: 200 });
  assert.equal(closed, 0);
  for (const [clientX, clientY] of [[50, 200], [550, 200], [200, 50], [200, 550]]) click({ target: modal, clientX, clientY });
  assert.equal(closed, 4);
});
