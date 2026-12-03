window.createCareerConnectAiFeedback = (() => {
  function createAiFeedback({ user, shell, icon, e, requestData, toast, modal, openModal, uid }) {
    function renderResumeFeedback() {
      const resumes = user().resumes || [];
      const options = resumes.map(resume =>
        `<option value="${e(resume.id)}">${e(resume.name)}</option>`
      ).join("");
      shell(`
    <a class="back-link" href="#profile">${icon("back")} Back to profile</a>
    <div class="page-title"><div><h1>AI resume feedback</h1></div></div>
    <section class="panel">
      ${resumes.length ? `
        <form id="resume-feedback-form">
          <label>Resume
            <select name="resumeId" required>
              <option value="">Choose an uploaded resume</option>
              ${options}
            </select>
          </label>
          <label>Target role <span class="hint">(optional)</span>
            <input name="targetRole" maxlength="120" placeholder="e.g. Junior software developer">
          </label>
          <p class="hint">Get feedback sends the selected file to OpenAI for review.</p>
          <p class="error" role="alert"></p>
          <div class="form-actions"><button class="btn btn-primary">Get feedback ${icon("arrow")}</button></div>
        </form>
      ` : '<p>Upload a resume in <a href="#profile">My profile</a> to get feedback.</p>'}
      <div id="resume-feedback-result" class="resume-feedback-result" aria-live="polite"></div>
      <div id="saved-resume-feedback"></div>
    </section>
  `);
      renderSavedResumeFeedback();
      restoreAiProgress();
    }

    const aiRequests = new Map();

    function aiRequestKey(accountId, kind, id) {
      return JSON.stringify([accountId, kind, id]);
    }

    async function generateAiResult(kind, id, input, title = "") {
      const accountId = user().id;
      const key = aiRequestKey(accountId, kind, id);
      if (aiRequests.get(key)?.pending) return aiRequests.get(key).promise;
      const state = { pending: true, input, title, result: null, error: "" };
      aiRequests.set(key, state);
      state.promise = (async () => {
        try {
          state.result = await requestData(kind === "resume" ? "/resume-feedback" : "/application-advice", input);
        } catch {
          state.error = kind === "resume"
            ? "Could not get resume feedback. Please try again."
            : "Could not get next-step advice. Please try again later.";
        } finally {
          state.pending = false;
          if (user()?.id === accountId) {
            restoreAiProgress();
            toast(state.error || (kind === "resume" ? "Resume feedback is ready." : "Next-step advice is ready."));
          }
        }
      })();
      restoreAiProgress();
      return state.promise;
    }

    function restoreAiProgress() {
      const accountId = user()?.id;
      if (!accountId) return;
      const resumeState = aiRequests.get(aiRequestKey(accountId, "resume", "current"));
      const form = document.querySelector("#resume-feedback-form");
      if (form && resumeState) {
        form.elements.resumeId.value = resumeState.input.resumeId;
        form.elements.targetRole.value = resumeState.input.targetRole;
        form.querySelector("button").disabled = resumeState.pending;
        const output = document.querySelector("#resume-feedback-result");
        output.setAttribute("aria-busy", String(resumeState.pending));
        if (resumeState.pending) output.textContent = "Reviewing your resume… You can switch pages while it finishes.";
        else if (resumeState.error) output.textContent = resumeState.error;
        else if (resumeState.result) showResumeFeedback(output, resumeState.result, accountId);
      }
      for (const button of document.querySelectorAll('[data-action="application-advice"]')) {
        const id = button.dataset.id;
        const state = aiRequests.get(aiRequestKey(accountId, "advice", id));
        if (!state) continue;
        const output = button.closest(".application").querySelector("[data-application-advice]");
        button.disabled = false;
        output.setAttribute("aria-busy", String(state.pending));
        if (state.pending) output.textContent = "Preparing next-step advice… You can switch pages while it finishes.";
        else if (state.error) output.textContent = state.error;
        else if (state.result) output.textContent = "Advice is ready. Open next-step advice to view it.";
      }
      const adviceOutput = document.querySelector("#application-advice-dialog-result");
      if (modal.open && adviceOutput?.dataset.accountId === accountId) {
        const id = adviceOutput.dataset.applicationId;
        const state = aiRequests.get(aiRequestKey(accountId, "advice", id));
        if (!state) return;
        adviceOutput.setAttribute("aria-busy", String(state.pending));
        if (state.result) showApplicationAdvice(adviceOutput, state.result.advice, id, state.result.context?.title || state.title, accountId, state.result.context);
        else adviceOutput.innerHTML = `<p role="status">${e(state.error || "Preparing next-step advice. You can close this popup while it finishes.")}</p><div class="form-actions">${state.error ? `<button type="button" class="btn btn-primary" data-action="regenerate-application-advice" data-id="${e(id)}">Try again</button>` : ""}<button type="button" class="btn btn-secondary" data-action="close-modal">Close</button></div>`;
      }
    }

    function openApplicationAdvice(id, title) {
      openModal(`<p class="eyebrow">Next-step advice</p><h2 id="modal-title">${e(title)}</h2><div id="application-advice-dialog-result" class="resume-feedback-result" aria-live="polite"></div>`);
      modal.classList.add("saved-advice-modal");
      const output = document.querySelector("#application-advice-dialog-result");
      output.dataset.applicationId = id;
      output.dataset.accountId = user().id;
    }

    function showApplicationAdvice(output, advice, id, title, accountId, context) {
      output.innerHTML = `<p class="muted">AI suggestions${context?.status ? ` for ${e(context.status)}` : ""}. Review before using. Generate again if the job or status changes.</p>` + formatApplicationAdvice(advice);
      const save = document.createElement("button");
      save.type = "button";
      save.className = "btn btn-secondary advice-result-action";
      save.dataset.adviceSave = "";
      const saved = readSavedAdvice(savedApplicationAdviceKey()).some(entry => entry.applicationId === id && entry.advice === advice && entry.context?.generatedAt === context?.generatedAt);
      save.dataset.saved = String(saved);
      save.setAttribute("aria-pressed", String(saved));
      save.textContent = saved ? "Unsave advice" : "Save advice";
      save.addEventListener("click", () => {
        if (user()?.id !== accountId) return;
        try {
          const key = savedApplicationAdviceKey();
          const entries = readSavedAdvice(key).filter(entry => entry.applicationId !== id);
          const removing = save.dataset.saved === "true";
          localStorage.setItem(key, JSON.stringify(removing ? entries : [{ applicationId: id, title, advice, context }, ...entries]));
          renderSavedApplicationAdvice();
          save.dataset.saved = String(!removing);
          save.textContent = removing ? "Save advice" : "Unsave advice";
          save.setAttribute("aria-pressed", String(!removing));
          toast(removing ? "Advice removed from saved." : "Advice saved.");
        } catch {
          toast("Could not save advice in this browser.");
        }
      });
      const close = document.createElement("button");
      close.type = "button";
      close.className = "btn btn-secondary advice-result-action";
      close.dataset.action = "close-modal";
      close.textContent = "Close";
      const regenerate = document.createElement("button");
      regenerate.type = "button";
      regenerate.className = "btn btn-secondary advice-result-action";
      regenerate.dataset.action = "regenerate-application-advice";
      regenerate.dataset.id = id;
      regenerate.textContent = "Generate again";
      output.append(save, regenerate, close);
    }

    function renderSavedResumeFeedback() {
      const list = document.querySelector("#saved-resume-feedback");
      if (!list) return;
      const entries = readSavedAdvice("careerconnect:resume-feedback:" + user().id);
      list.innerHTML = `<h2>Saved feedback</h2>${entries.length ? entries.map((entry, index) => `
    <h3 class="saved-advice">
      <button type="button" class="btn btn-secondary" data-action="open-saved-feedback" data-id="${index}" title="${e(entry.resumeName)}">${e(entry.targetRole || entry.resumeName)}</button>
      <button type="button" class="save-btn saved" data-action="unsave-feedback" data-id="${index}" aria-label="Unsave feedback for ${e(entry.targetRole || entry.resumeName)}" aria-pressed="true">${icon("bookmark")}</button>
    </h3>`).join("") : '<p class="hint">No saved feedback yet.</p>'}`;
    }

    function showResumeFeedback(output, result, accountId) {
      output.innerHTML = `<h2>Feedback for ${e(result.resumeName)}</h2>
    ${result.targetRole ? `<p class="hint">Target role: ${e(result.targetRole)}</p>` : ""}
    <p class="hint">AI suggestions. Check every claim against your resume before using it.</p>
    ${formatApplicationAdvice(result.feedback)}`;
      if (!accountId) return;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "btn btn-secondary";
      button.textContent = "Save feedback";
      button.addEventListener("click", () => {
        if (user()?.id !== accountId) return;
        try {
          const key = "careerconnect:resume-feedback:" + accountId;
          const entries = readSavedAdvice(key);
          localStorage.setItem(key, JSON.stringify([{ ...result, id: uid() }, ...entries.filter(entry =>
            (entry.resumeId && result.resumeId ? entry.resumeId !== result.resumeId : entry.resumeName !== result.resumeName) || entry.targetRole !== result.targetRole)]));
          aiRequests.delete(aiRequestKey(accountId, "resume", "current"));
          output.replaceChildren();
          renderSavedResumeFeedback();
          toast("Feedback saved.");
        } catch {
          toast("Could not save feedback in this browser.");
        }
      });
      output.append(button);
    }

    function readSavedAdvice(key) {
      try {
        const entries = JSON.parse(localStorage.getItem(key) || "[]");
        return Array.isArray(entries) ? entries : [];
      } catch {
        return [];
      }
    }

    function formatApplicationAdvice(feedback) {
      const emphasize = text => e(text).replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
      const blocks = [];
      let bullets = [];
      function finishList() {
        if (!bullets.length) return;
        blocks.push(`<ul>${bullets.join("")}</ul>`);
        bullets = [];
      }
      for (const line of feedback.split(/\r?\n/)) {
        const text = line.trim();
        const item = text.match(/^[-*]\s+(.+)$/);
        if (item) {
          bullets.push(`<li>${emphasize(item[1])}</li>`);
          continue;
        }
        finishList();
        const heading = text.match(/^#{1,6}\s+(.+)$/);
        if (heading) blocks.push(`<h3>${emphasize(heading[1])}</h3>`);
        else if (text) blocks.push(`<p>${emphasize(text)}</p>`);
      }
      finishList();
      return blocks.join("");
    }

    function savedApplicationAdviceKey() {
      return "careerconnect:application-advice:" + user().id;
    }

    function renderSavedApplicationAdvice() {
      const panel = document.querySelector("#saved-application-advice");
      if (!panel) return;
      const entries = readSavedAdvice(savedApplicationAdviceKey());
      panel.innerHTML = `<h2>Saved Advices</h2>${entries.length ? entries.map(entry => `
    <h3 class="saved-advice"><button type="button" class="btn btn-secondary" data-action="open-saved-advice" data-id="${e(entry.applicationId)}">${e(entry.title)}</button> <button type="button" class="save-btn saved" data-action="unsave-advice" data-id="${e(entry.applicationId)}" aria-label="Unsave advice for ${e(entry.title)}" aria-pressed="true">${icon("bookmark")}</button></h3>
  `).join("") : '<p class="hint">No saved advice yet.</p>'}`;
    }

    function savedFeedbackAction(action, id) {
      if (user()?.role !== "seeker") return;
      const key = "careerconnect:resume-feedback:" + user().id;
      const entries = readSavedAdvice(key);
      const index = Number(id);
      const entry = entries[index];
      if (!entry || !Number.isInteger(index)) return;
      if (action === "open-saved-feedback") {
        openModal(`<p class="eyebrow">Saved feedback</p><h2 id="modal-title">${e(entry.targetRole || entry.resumeName)}</h2>
        <p>${e(entry.resumeName)}</p><p class="hint">Saved AI suggestions. Review against your current resume before using.</p><div class="resume-feedback-result">${formatApplicationAdvice(entry.feedback)}</div>`);
        modal.classList.add("saved-advice-modal");
      } else {
        try {
          localStorage.setItem(key, JSON.stringify(entries.filter((item, position) => position !== index)));
          renderSavedResumeFeedback();
          toast("Feedback removed from saved.");
        } catch {
          toast("Could not unsave feedback in this browser.");
        }
      }
    }

    function unsaveAdvice(id) {
      if (user()?.role !== "seeker") return;
      try {
        const key = savedApplicationAdviceKey();
        localStorage.setItem(key, JSON.stringify(readSavedAdvice(key).filter(entry => entry.applicationId !== id)));
        renderSavedApplicationAdvice();
        const card = [...document.querySelectorAll('[data-action="application-advice"]')].find(item => item.dataset.id === id)?.closest(".application");
        const save = card?.querySelector("[data-advice-save]");
        if (save) {
          save.dataset.saved = "false";
          save.textContent = "Save advice";
          save.setAttribute("aria-pressed", "false");
        }
        toast("Advice removed from saved.");
      } catch {
        toast("Could not unsave advice in this browser.");
      }
    }

    function openSavedAdvice(id) {
      if (user()?.role !== "seeker") return;
      const entry = readSavedAdvice(savedApplicationAdviceKey()).find(item => item.applicationId === id);
      if (!entry) return;
      openModal(`<p class="eyebrow">Saved advice</p><h2 id="modal-title">${e(entry.title)}</h2>
      <p class="muted">AI suggestions saved${entry.context?.status ? ` for ${e(entry.context.status)}` : ""}. This is a saved snapshot, not a live application update. Review before using.</p>
      <div class="resume-feedback-result">${formatApplicationAdvice(entry.advice)}</div>`);
      modal.classList.add("saved-advice-modal");
    }

    async function requestAdvice(action, id, button) {
      if (user()?.role !== "seeker" || button.disabled) return;
      const state = aiRequests.get(aiRequestKey(user().id, "advice", id));
      const title = action === "application-advice" ? button.closest(".application").querySelector("h3").textContent : state?.title || "Application";
      openApplicationAdvice(id, title);
      if (state && (state.pending || (action === "application-advice" && !state.error))) {
        restoreAiProgress();
        return;
      }
      await generateAiResult("advice", id, { applicationId: id }, title);
    }

    const aiActions = new Map([
      ["open-saved-feedback", id => savedFeedbackAction("open-saved-feedback", id)],
      ["unsave-feedback", id => savedFeedbackAction("unsave-feedback", id)],
      ["unsave-advice", unsaveAdvice],
      ["open-saved-advice", openSavedAdvice],
      ["application-advice", (id, button) => requestAdvice("application-advice", id, button)],
      ["regenerate-application-advice", (id, button) => requestAdvice("regenerate-application-advice", id, button)],
    ]);

    return { renderResumeFeedback, generateAiResult, restoreAiProgress, openApplicationAdvice, showApplicationAdvice, showResumeFeedback, renderSavedResumeFeedback, renderSavedApplicationAdvice, aiActions };
  }

  return createAiFeedback;
})();
