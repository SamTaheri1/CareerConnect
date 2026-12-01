const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const source = fs.readFileSync(path.join(__dirname, "../../app.js"), "utf8").replace(/\r\n/g, "\n");

function between(start, end) {
  const first = source.indexOf(start);
  const last = source.indexOf(end, first + start.length);
  assert.ok(first >= 0 && last > first);
  return source.slice(first, last);
}

function fixture(storage = new Map(), request = async () => ({ advice: "## Next steps\n- **Prepare** examples." })) {
  let account = { id: "one", role: "seeker" };
  const elements = new Map();
  const messages = [];
  function element() {
    return { children: [], dataset: {}, innerHTML: "", textContent: "", isConnected: true,
      append(...items) { this.children.push(...items); },
      replaceChildren() { this.children = []; this.innerHTML = ""; },
      setAttribute(name, value) { this[name] = value; },
      addEventListener(event, listener) { this[event] = listener; },
    };
  }
  for (const id of ["#saved-resume-feedback", "#saved-application-advice"]) elements.set(id, element());
  const dot = {};
  const bell = { querySelector: () => dot, setAttribute() {} };
  elements.set("#notification-bell", bell);
  let modal = "";
  const scope = vm.createContext({
    user: () => account, uid: () => "feedback-id", icon: () => "", toast: text => messages.push(text),
    localStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) },
    document: { createElement: element, querySelector: key => elements.get(key), querySelectorAll: () => elements.get("adviceButtons") || [], addEventListener() {} },
    modal: { open: false, classList: { add() {} } }, openModal: html => {
      modal = html;
      scope.modal.open = true;
      if (html.includes('id="application-advice-dialog-result"')) elements.set("#application-advice-dialog-result", element());
      else elements.delete("#application-advice-dialog-result");
    },
    requestData: request,
  });
  vm.runInContext(
    between("function e(", "const uid") +
    between("const aiRequests = new Map()", "function renderSavedResumeFeedback") +
    between("function renderSavedResumeFeedback", "function renderSaved()") +
    between("function readSavedAdvice", "function renderApplications") +
    "const seenNotificationIds = new Map();\n" +
    between("function notificationHistoryKey", "async function refreshNotificationBell") +
    'async function click(action, id, button) {' +
    between('  if (action === "open-saved-feedback"', '\n  try {\n    if (action === "application-notes")') + "}", scope);
  return { scope, storage, elements, messages, dot, element, modal: () => modal, switchAccount: id => { account = { id, role: "seeker" }; } };
}

test("saved resume feedback survives reload, opens formatted content and can be unsaved", async () => {
  const f = fixture();
  const output = f.element();
  const result = { resumeName: "resume.pdf", targetRole: "Developer", feedback: "## Skills\n- **SQL**" };
  f.scope.showResumeFeedback(output, result, "one");
  output.children[0].click();
  assert.ok(f.messages.includes("Feedback saved."));
  const reloaded = fixture(f.storage);
  reloaded.scope.renderSavedResumeFeedback();
  assert.match(reloaded.elements.get("#saved-resume-feedback").innerHTML, /Developer/);
  await reloaded.scope.click("open-saved-feedback", "0");
  assert.match(reloaded.modal(), /<strong>SQL<\/strong>/);
  await reloaded.scope.click("unsave-feedback", "0");
  assert.match(reloaded.elements.get("#saved-resume-feedback").innerHTML, /No saved feedback yet/);
  assert.ok(reloaded.messages.includes("Feedback removed from saved."));
});

test("resume feedback replaces duplicate role entries and isolates accounts", () => {
  const f = fixture();
  for (const feedback of ["Old", "New"]) {
    const output = f.element();
    f.scope.showResumeFeedback(output, { resumeName: "resume.pdf", targetRole: "Developer", feedback }, "one");
    output.children[0].click();
  }
  assert.equal(JSON.parse(f.storage.get("careerconnect:resume-feedback:one")).length, 1);
  f.switchAccount("two");
  f.scope.renderSavedResumeFeedback();
  assert.doesNotMatch(f.elements.get("#saved-resume-feedback").innerHTML, /Developer/);
});

test("different resumes with the same filename keep separate feedback and each can reopen", async () => {
  const f = fixture();
  for (const resumeId of ["first", "second", "first"]) {
    const output = f.element();
    f.scope.showResumeFeedback(output, { resumeId, resumeName: "resume.pdf", targetRole: "Developer", feedback: "## Strengths\n- " + resumeId }, "one");
    output.children[0].click();
  }
  const entries = JSON.parse(f.storage.get("careerconnect:resume-feedback:one"));
  assert.equal(entries.length, 2);
  assert.deepEqual(entries.map(entry => entry.resumeId), ["first", "second"]);
  const reloaded = fixture(f.storage);
  await reloaded.scope.click("open-saved-feedback", "1");
  assert.match(reloaded.modal(), /second/);
  await reloaded.scope.click("unsave-feedback", "1");
  assert.equal(JSON.parse(f.storage.get("careerconnect:resume-feedback:one")).length, 1);
});

test("failed resume generation and storage errors preserve saved feedback", async () => {
  const f = fixture(new Map(), async () => { throw new Error("provider failed"); });
  const output = f.element();
  const result = { resumeId: "r", resumeName: "resume.pdf", targetRole: "", feedback: "Original" };
  f.scope.showResumeFeedback(output, result, "one");
  output.children[0].click();
  const before = f.storage.get("careerconnect:resume-feedback:one");
  await f.scope.generateAiResult("resume", "current", { resumeId: "r" });
  assert.equal(f.storage.get("careerconnect:resume-feedback:one"), before);
  f.scope.showResumeFeedback(output, result, "one");
  f.scope.localStorage.setItem = () => { throw new Error("Quota exceeded"); };
  output.children.at(-1).click();
  assert.ok(f.messages.includes("Could not save feedback in this browser."));
  assert.equal(f.storage.get("careerconnect:resume-feedback:one"), before);
});

test("generated advice saves, reopens and unsaves with confirmation", async () => {
  const f = fixture(), output = f.element();
  const card = { querySelector: selector => selector === "h3" ? { textContent: "Developer" } : output };
  const adviceButton = { dataset: { id: "app" }, closest: () => card };
  f.elements.set("adviceButtons", [adviceButton]);
  await f.scope.click("application-advice", "app", adviceButton);
  const save = f.elements.get("#application-advice-dialog-result").children[0];
  save.click();
  assert.match(f.elements.get("#saved-application-advice").innerHTML, /Developer/);
  await f.scope.click("open-saved-advice", "app");
  assert.match(f.modal(), /<strong>Prepare<\/strong>/);
  save.click();
  assert.match(f.elements.get("#saved-application-advice").innerHTML, /No saved advice yet/);
  assert.ok(f.messages.includes("Advice removed from saved."));
  save.click();
  await f.scope.click("unsave-advice", "app");
  assert.equal(JSON.parse(f.storage.get("careerconnect:application-advice:one")).length, 0);
});

test("saved advice reloads as a status snapshot and stays isolated from other accounts", async () => {
  const f = fixture(), output = f.element();
  const context = { title: "Current developer job", status: "Applied", generatedAt: "2026-11-29T12:00:00.000Z" };
  const advice = "## Follow up\n- **Review** this draft. <script>alert(1)</script>";
  f.scope.showApplicationAdvice(output, advice, "app", context.title, "one", context);
  output.children[0].click();
  const reloaded = fixture(f.storage);
  await reloaded.scope.click("open-saved-advice", "app");
  assert.match(reloaded.modal(), /saved for Applied/);
  assert.match(reloaded.modal(), /saved snapshot/);
  assert.match(reloaded.modal(), /&lt;script&gt;/);
  assert.doesNotMatch(reloaded.modal(), /<script>/);
  const restoredOutput = reloaded.element();
  reloaded.scope.showApplicationAdvice(restoredOutput, advice, "app", context.title, "one", context);
  assert.equal(restoredOutput.children[0].textContent, "Unsave advice");
  reloaded.switchAccount("two");
  reloaded.scope.renderSavedApplicationAdvice();
  assert.doesNotMatch(reloaded.elements.get("#saved-application-advice").innerHTML, /Current developer job/);
  restoredOutput.children[0].click();
  assert.equal(JSON.parse(f.storage.get("careerconnect:application-advice:one")).length, 1);
  reloaded.switchAccount("one");
  await reloaded.scope.click("unsave-advice", "app");
  assert.equal(JSON.parse(f.storage.get("careerconnect:application-advice:one")).length, 0);
});

test("advice storage errors are clear and failed generation does not replace a saved result", async () => {
  const f = fixture(new Map(), async () => { throw new Error("provider failure"); });
  const output = f.element();
  f.scope.showApplicationAdvice(output, "Saved advice", "app", "Developer", "one");
  output.children[0].click();
  const before = f.storage.get("careerconnect:application-advice:one");
  await f.scope.generateAiResult("advice", "app", { applicationId: "app" });
  assert.equal(f.storage.get("careerconnect:application-advice:one"), before);
  f.scope.localStorage.setItem = () => { throw new Error("Quota exceeded"); };
  output.children[0].click();
  assert.ok(f.messages.includes("Could not save advice in this browser."));
  assert.equal(output.children[0].textContent, "Unsave advice");
});

test("bell remembers seen alerts across reload and login and flags only new unread alerts", () => {
  const f = fixture(), alerts = [{ id: "old", readAt: null }];
  f.scope.updateNotificationBell(alerts);
  assert.equal(f.dot.hidden, false);
  f.scope.acknowledgeNotificationBell("one", alerts);
  const reloaded = fixture(f.storage);
  reloaded.scope.updateNotificationBell(alerts);
  assert.equal(reloaded.dot.hidden, true);
  reloaded.scope.updateNotificationBell([...alerts, { id: "new", readAt: null }]);
  assert.equal(reloaded.dot.hidden, false);
  reloaded.scope.updateNotificationBell([...alerts, { id: "read", readAt: "today" }]);
  assert.equal(reloaded.dot.hidden, true);
  reloaded.switchAccount("two");
  reloaded.scope.updateNotificationBell(alerts);
  assert.equal(reloaded.dot.hidden, false);
});


for (const kind of ["resume", "advice"]) {
  test(kind + " generation keeps progress and result across internal navigation", async () => {
    let resolveRequest, calls = 0;
    const f = fixture(new Map(), () => {
      calls += 1;
      return new Promise(resolve => { resolveRequest = resolve; });
    });
    function mount() {
      const output = f.element();
      if (kind === "resume") {
        const button = {};
        f.elements.set("#resume-feedback-result", output);
        f.elements.set("#resume-feedback-form", {
          elements: { resumeId: {}, targetRole: {} }, querySelector: () => button,
        });
        return { output, button };
      }
      const button = { dataset: { id: "app" }, closest: () => ({ querySelector: () => output }) };
      f.elements.set("adviceButtons", [button]);
      return { output, button };
    }
    function leave() {
      f.elements.delete("#resume-feedback-form");
      f.elements.delete("#resume-feedback-result");
      f.elements.set("adviceButtons", []);
    }
    const input = kind === "resume" ? { resumeId: "resume", targetRole: "Developer" } : { applicationId: "app" };
    const id = kind === "resume" ? "current" : "app";
    mount();
    const pending = f.scope.generateAiResult(kind, id, input, "Developer");
    f.scope.generateAiResult(kind, id, input, "Developer");
    assert.equal(calls, 1);
    leave();
    const during = mount();
    f.scope.restoreAiProgress();
    assert.equal(during.button.disabled, kind === "resume");
    assert.match(during.output.textContent, /switch pages/);
    leave();
    resolveRequest({ feedback: "## Skills\n- **SQL**", advice: "## Prepare\n- **SQL**", resumeName: "resume.pdf", targetRole: "Developer" });
    await pending;
    const after = mount();
    f.scope.restoreAiProgress();
    assert.equal(after.button.disabled, false);
    let resultOutput = after.output;
    if (kind === "advice") {
      assert.equal(after.output.innerHTML, "");
      assert.match(after.output.textContent, /Advice is ready/);
      f.scope.openApplicationAdvice("app", "Developer");
      f.scope.restoreAiProgress();
      resultOutput = f.elements.get("#application-advice-dialog-result");
    }
    assert.match(resultOutput.innerHTML, /<strong>SQL<\/strong>/);
    assert.ok(resultOutput.children.some(button => /Save/.test(button.textContent)));
    f.switchAccount("two");
    const other = mount();
    f.scope.restoreAiProgress();
    assert.equal(other.output.innerHTML, "");
    f.switchAccount("one");
    f.scope.restoreAiProgress();
    if (kind === "resume") assert.match(other.output.innerHTML, /<strong>SQL<\/strong>/);
    else assert.match(other.output.textContent, /Advice is ready/);
  });

  test(kind + " failure survives navigation and allows a new request", async () => {
    let rejectRequest, calls = 0;
    const f = fixture(new Map(), () => {
      calls += 1;
      return new Promise((resolve, reject) => { rejectRequest = reject; });
    });
    const id = kind === "resume" ? "current" : "app";
    const pending = f.scope.generateAiResult(kind, id, { resumeId: "resume", targetRole: "Developer" }, "Developer");
    rejectRequest(new Error("provider error"));
    await pending;
    const output = f.element(), button = { dataset: { id: "app" }, closest: () => ({ querySelector: () => output }) };
    if (kind === "resume") {
      f.elements.set("#resume-feedback-result", output);
      f.elements.set("#resume-feedback-form", { elements: { resumeId: {}, targetRole: {} }, querySelector: () => button });
    } else f.elements.set("adviceButtons", [button]);
    f.scope.restoreAiProgress();
    assert.match(output.textContent, /Could not get/);
    assert.equal(button.disabled, false);
    const retry = f.scope.generateAiResult(kind, id, { resumeId: "resume", targetRole: "Developer" }, "Developer");
    assert.equal(calls, 2);
    rejectRequest(new Error("provider error"));
    await retry;
  });
}

test("resume feedback and next-step advice generate independently at the same time", async () => {
  const resolvers = [];
  const f = fixture(new Map(), () => new Promise(resolve => resolvers.push(resolve)));
  const resume = f.scope.generateAiResult("resume", "current", { resumeId: "r", targetRole: "" });
  const advice = f.scope.generateAiResult("advice", "a", { applicationId: "a" });
  assert.equal(resolvers.length, 2);
  resolvers[0]({ feedback: "Resume ready" });
  resolvers[1]({ advice: "Advice ready" });
  await Promise.all([resume, advice]);
  assert.equal(f.messages.length, 2);
});

test("advice popup can close during generation and reopen without duplicate requests", async () => {
  let resolve, calls = 0;
  const f = fixture(new Map(), () => { calls++; return new Promise(done => { resolve = done; }); });
  const cardOutput = f.element();
  const button = { dataset: { id: "app" }, closest: () => ({ querySelector: selector => selector === "h3" ? { textContent: "Developer" } : cardOutput }) };
  f.elements.set("adviceButtons", [button]);
  const pending = f.scope.click("application-advice", "app", button);
  assert.match(f.elements.get("#application-advice-dialog-result").innerHTML, /Preparing next-step advice/);
  f.scope.modal.open = false;
  resolve({ advice: "## Prepare\n- **Review** examples." });
  await pending;
  assert.equal(f.scope.modal.open, false);
  assert.equal(cardOutput.innerHTML, "");
  await f.scope.click("application-advice", "app", button);
  assert.equal(calls, 1);
  const output = f.elements.get("#application-advice-dialog-result");
  assert.match(output.innerHTML, /<strong>Review<\/strong>/);
  assert.ok(output.children.some(button => button.textContent === "Close" && button.dataset.action === "close-modal"));
  const again = f.scope.click("regenerate-application-advice", "app", { disabled: false });
  assert.equal(calls, 2);
  resolve({ advice: "Fresh advice" });
  await again;
});
