window.CareerConnectResumes = (() => {
  async function validateResumeFile(file) {
    if (!file?.size) throw new Error("Choose a non-empty resume file.");
    if (!/\.(pdf|doc|docx)$/i.test(file.name))
      throw new Error("Choose a PDF, DOC, or DOCX file.");
    if (file.size > 5 * 1024 * 1024)
      throw new Error("The file is too large. The limit is 5 MB.");
    const bytes = new Uint8Array(await file.slice(0, 8).arrayBuffer());
    const ext = file.name.split(".").pop().toLowerCase();
    const valid =
      ext === "pdf"
        ? String.fromCharCode(...bytes.slice(0, 5)) === "%PDF-"
        : ext === "docx"
          ? bytes[0] === 0x50 && bytes[1] === 0x4b
          : bytes[0] === 0xd0 &&
          bytes[1] === 0xcf &&
          bytes[2] === 0x11 &&
          bytes[3] === 0xe0;
    if (!valid)
      throw new Error(
        "The file content does not match its extension. Choose a valid document.",
      );
  }

  function createResumeFiles({ user, requestData }) {
    async function fileOperation(action, key, value, filename) {
      if (action === "get") {
        const apiBasePath = window.CareerConnectConfig?.apiBasePath || "/api";
        const response = await fetch(apiBasePath + "/files?id=" + encodeURIComponent(key));
        if (!response.ok) throw new Error((await response.json()).message);
        return response.blob();
      }
      const body = { action, id: key };
      if (action === "put") {
        const bytes = new Uint8Array(await value.arrayBuffer());
        let binary = "";
        for (let offset = 0; offset < bytes.length; offset += 8192) {
          binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
        }
        body.content = btoa(binary);
        body.name = filename || value.name || user()?.resumes.find(resume => resume.id === key)?.name || "resume.pdf";
      }
      return requestData("/files", body);
    }

    async function downloadFile(key, name) {
      const file = await fileOperation("get", key);
      if (!file)
        throw new Error("This resume is no longer available.");
      const url = URL.createObjectURL(file);
      const link = document.createElement("a");
      link.href = url;
      link.download = name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    }

    return { fileOperation, downloadFile };
  }

  function createResumeDialogs({ user, modal, e, fileOperation }) {
    let resumePreviewUrl = null;
    function clearResumePreview() {
      modal.querySelector(".resume-preview-frame")?.remove();
      if (resumePreviewUrl) URL.revokeObjectURL(resumePreviewUrl);
      resumePreviewUrl = null;
      modal.classList.remove("resume-preview-modal");
    }

    function startDialogListeners() {
      modal.addEventListener("click", (event) => {
        if (event.target !== modal) return;
        const bounds = modal.getBoundingClientRect();
        if (event.clientX < bounds.left || event.clientX > bounds.right ||
            event.clientY < bounds.top || event.clientY > bounds.bottom) modal.close();
      });
      modal.addEventListener("close", () => {
        // Keep the dialog's size and colours stable throughout its closing transition.
        // A queued close event must not clear a newly opened dialog.
        if (!modal.open) clearResumePreview();
      });
    }

    function openModal(content) {
      modal.classList.remove("saved-advice-modal", "submitted-application-modal", "job-detail-modal");
      clearResumePreview();
      document.querySelector("#modal-content").innerHTML =
        '<button type="button" class="modal-close" data-action="close-modal" aria-label="Close dialog"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button>' +
        content;
      modal.showModal();
    }

    async function previewResume(id) {
      const person = user();
      const resume = person?.resumes.find((item) => item.id === id);
      if (person?.role !== "seeker" || !resume) return;
      openModal(
        `<h2 id="modal-title">Resume preview</h2><p class="resume-preview-name">${e(resume.name)}</p><div id="resume-preview-body" aria-live="polite"><p role="status">Loading resume…</p></div><div class="form-actions"><button type="button" class="btn btn-secondary" data-action="download-resume" data-id="${e(id)}">Download</button><button type="button" class="btn btn-secondary" data-action="close-modal">Close</button></div>`,
      );
      modal.classList.add("resume-preview-modal");
      const body = document.querySelector("#resume-preview-body");
      try {
        const file = await fileOperation("get", id);
        // Ignore reads that finish after closing, navigating, or switching previews.
        if (!modal.open || !body.isConnected || user()?.id !== person.id) return;
        if (!file) throw new Error("This resume is no longer available. Please upload it again.");
        if (!/\.pdf$/i.test(resume.name)) {
          body.textContent = "Word documents cannot be previewed here. Upload a PDF copy to preview your resume on this page, or download the original below.";
          return;
        }
        if (navigator.pdfViewerEnabled === false) {
          body.textContent = "This browser does not support PDF preview. You can download your resume below.";
          return;
        }
        resumePreviewUrl = URL.createObjectURL(new Blob([file], { type: "application/pdf" }));
        const frame = document.createElement("iframe");
        frame.className = "resume-preview-frame";
        frame.title = `Resume preview: ${resume.name}`;
        frame.src = resumePreviewUrl;
        const hint = document.createElement("p");
        hint.className = "hint";
        hint.textContent = "If the preview does not display, use Download below.";
        body.replaceChildren(frame, hint);
      } catch (error) {
        if (modal.open && body.isConnected) {
          body.textContent = error.message;
          body.setAttribute("role", "alert");
        }
      }
    }

    return { openModal, previewResume, startDialogListeners };
  }

  return { validateResumeFile, createResumeFiles, createResumeDialogs };
})();
