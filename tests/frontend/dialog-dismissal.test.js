const { test } = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const { loadBrowserScript } = require("../helpers/browser-script");

test("every shared dialog dismisses on outside clicks while inside clicks stay open", () => {
  let click, closed = 0;
  const modal = { addEventListener: (event, handler) => { if (event === "click") click = handler; },
    getBoundingClientRect: () => ({ left: 100, right: 500, top: 100, bottom: 500 }),
    close: () => { closed++; } };
  const scope = vm.createContext({ modal });
  loadBrowserScript(scope, "features/resumes.js", "CareerConnectResumes").createResumeDialogs(scope).startDialogListeners();
  click({ target: {}, clientX: 50, clientY: 50 });
  click({ target: modal, clientX: 200, clientY: 200 });
  assert.equal(closed, 0);
  for (const [clientX, clientY] of [[50, 200], [550, 200], [200, 50], [200, 550]]) click({ target: modal, clientX, clientY });
  assert.equal(closed, 4);
});
