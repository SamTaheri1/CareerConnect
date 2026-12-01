window.createCareerConnectRecruiter = function ({ user, getJobs, getApplications, getFilters, shell, openModal, e, icon, badge, date, logo, empty, today, isOpen,
    statuses, filterRecruiterApplications, recruiterOwnsApplication, recruiterMessages }) {
  function renderPostings() {
    const jobs = getJobs()
      .filter((job) => job.ownerId === user().id)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    shell(
      `<div class="page-title"><div><div class="eyebrow">Build your team</div><h1>My job postings</h1><p>Give good people a place to do good work.</p></div><a href="#new-job" class="btn btn-primary">+ Post a job</a></div>${jobs.map((job) => `<article class="job-card recruiter-job" data-job-card="${e(job.id)}" tabindex="0" aria-label="View details for ${e(job.title)}"><div class="job-top">${logo(job)}<div class="grow"><h3><a href="#job/${job.id}">${e(job.title)}</a></h3><p>${e(job.company)} · ${e(job.location)} · ${e(job.type)}</p></div></div><div class="card-bottom"><div class="inline-actions">${badge(job.status === "Archived" ? "Archived" : isOpen(job) ? "Open" : "Closed")}<span class="small muted">${getApplications().filter((app) => app.jobId === job.id).length} applicants · Closes ${date(job.deadline)}</span></div><div class="inline-actions"><a class="btn btn-text" href="#candidates/${job.id}">View applicants</a><a class="btn btn-secondary" href="#edit-job/${job.id}">Edit</a>${job.status === "Archived" ? "" : `<button class="btn btn-secondary" data-action="toggle-job" data-id="${job.id}">${job.status === "Open" ? "Close" : "Reopen"}</button>`}<button class="btn btn-secondary" data-action="archive-job" data-id="${job.id}">${job.status === "Archived" ? "Restore" : "Archive"}</button></div></div></article>`).join("") || empty("Your first hire starts here", "Post a role with the details candidates need to apply.", '<a href="#new-job" class="btn btn-primary">Create a job posting</a>')}`,
    );
  }
  function selectField(label, name, options, value) {
    return `<label>${label}<select name="${name}" required>${options.map((option) => `<option ${value === option ? "selected" : ""}>${option}</option>`).join("")}</select></label>`;
  }
  function renderJobForm(id) {
    const existing = id
      ? getJobs().find((job) => job.id === id && job.ownerId === user().id)
      : null;
    if (id && !existing)
      return shell(
        empty("Posting not found", "You can only edit your own postings."),
      );
    const job = existing || {
      company: user().profile?.company || "",
      location: user().profile?.location || "",
      tags: [],
      responsibilities: [],
      requirements: [],
    };
    shell(
      `<a class="back-link" href="#postings">${icon("back")} My postings</a><div class="page-title"><div><h1>${existing ? "Edit job posting" : "Make room for someone new."}</h1><p>${existing ? "Keep the details of this opportunity up to date." : "Start with the role. Be specific about what matters."}</p></div></div><section class="panel"><form id="job-form" data-id="${id || ""}"><div class="form-grid"><label>Job title<input name="title" required maxlength="100" value="${e(job.title)}" placeholder="e.g. Junior Frontend Developer"></label><label>Company<input name="company" required maxlength="80" value="${e(job.company)}"></label><label>Location<input name="location" required maxlength="100" value="${e(job.location)}" placeholder="City, province"></label>${selectField("Workplace", "arrangement", ["On-site", "Hybrid", "Remote"], job.arrangement)}${selectField("Job type", "type", ["Full-time", "Part-time", "Internship", "Contract"], job.type)}${selectField("Experience level", "level", ["Entry level", "Mid level", "Senior level"], job.level)}${selectField("Field of work", "category", ["Technology", "Design", "Marketing", "Business", "Other"], job.category)}<label>Application deadline<input type="date" name="deadline" min="${today()}" value="${job.deadline || ""}" required></label><label>Minimum annual salary (CAD)<input type="number" name="min" min="1" max="1000000" required value="${job.min || ""}"></label><label>Maximum annual salary (CAD)<input type="number" name="max" min="1" max="1000000" required value="${job.max || ""}"></label><label class="full">About the role<textarea name="description" required maxlength="5000">${e(job.description)}</textarea></label><label>Responsibilities<textarea name="responsibilities" required maxlength="3000" placeholder="One item per line">${e(job.responsibilities.join("\n"))}</textarea></label><label>Requirements<textarea name="requirements" required maxlength="3000" placeholder="One item per line">${e(job.requirements.join("\n"))}</textarea></label><label class="full">Skills or keywords<input name="tags" maxlength="200" value="${e(job.tags.join(", "))}" placeholder="JavaScript, HTML & CSS, Git"><span class="hint">Separate with commas. Up to 6 tags.</span></label></div><p id="form-error" class="error" role="alert"></p><div class="form-actions"><button class="btn btn-primary">${existing ? "Save changes" : "Publish job"}</button><a class="btn btn-secondary" href="#postings">Cancel</a></div></form></section>`,
    );
  }
  function renderCandidates() {
    const candidateFilters = getFilters();
    const selectedId = location.hash.split("/")[1] || "";
    const jobs = getJobs().filter((job) => job.ownerId === user().id);
    const apps = filterRecruiterApplications(
      getApplications(),
      jobs.map((job) => job.id),
      { ...candidateFilters, jobId: selectedId },
    );
    shell(
      `<div class="page-title"><div><div class="eyebrow">Meet your next teammate</div><h1>Applications</h1><p>Review candidates and keep them in the loop.</p></div></div><div class="candidate-toolbar"><span class="muted" aria-live="polite">${apps.length} ${apps.length === 1 ? "application" : "applications"}</span><div class="candidate-filters"><label>Job posting<select id="candidate-job"><option value="">All postings</option>${jobs.map((job) => `<option value="${job.id}" ${selectedId === job.id ? "selected" : ""}>${e(job.title)}</option>`).join("")}</select></label><label>Status<select id="candidate-status">${["All", ...statuses].map((status) => `<option value="${status}" ${candidateFilters.status === status ? "selected" : ""}>${status === "All" ? "All statuses" : status}</option>`).join("")}</select></label><label>Application date<input id="candidate-date" type="date" value="${e(candidateFilters.date)}"></label><button type="button" class="btn btn-secondary" data-action="clear-candidate-filters">Clear filters</button></div></div>${apps
        .map((app) => {
          const job = jobs.find((job) => job.id === app.jobId);
          return `<article class="application"><span class="avatar">${e(app.name.slice(0, 1))}</span><div class="grow"><h3>${e(app.name)}</h3><p>${e(job.title)} · ${date(app.createdAt)}</p></div>${badge(app.status)}<button class="btn btn-secondary" data-action="review" data-id="${app.id}">Review application</button></article>`;
        })
        .join("") ||
      empty(
        candidateFilters.status !== "All" || candidateFilters.date || selectedId
          ? "No applications match these filters"
          : "No applications yet",
        candidateFilters.status !== "All" || candidateFilters.date || selectedId
          ? "Clear or change a filter to see more applications."
          : "Applications to your postings will appear here.",
      )
      }`,
    );
  }

  function reviewModal(id) {
    const app = getApplications().find((app) => app.id === id);
    if (!recruiterOwnsApplication(app, getJobs(), user()?.id)) return;
    const job = getJobs().find((job) => job.id === app.jobId);
    openModal(
      `<div class="eyebrow">${e(job.title)}</div><h2 id="modal-title">${e(app.name)}</h2><p>${e(app.email)}</p>${app.profile?.headline ? `<h3>${e(app.profile.headline)}</h3>` : ""}${app.profile?.bio ? `<p class="application-note">${e(app.profile.bio)}</p>` : ""}${app.profile?.skills ? `<p class="small">Skills: ${e(app.profile.skills)}</p>` : ""}${app.profile?.location ? `<p class="small">${e(app.profile.location)}</p>` : ""}<button class="btn btn-secondary" data-action="download-application" data-id="${app.id}">${icon("file")} Download resume</button><h3 style="margin-top:24px">Candidate’s note</h3><p class="application-note">${e(app.note || "No note included.")}</p><form id="status-form" data-id="${id}">${selectField("Application status", "status", statuses, app.status)}<label>Message to applicant <span class="hint">(optional)</span><textarea name="recruiterMessage" maxlength="2000" rows="4" placeholder="Share an update or explain the next steps."></textarea><span class="hint">This message will be visible to the applicant.</span></label>${recruiterMessages(app)}<div class="history">${app.history.map((item) => `${e(item.status)} · ${date(item.date)}`).join("<br>")}</div><p id="form-error" class="error" role="alert"></p><div class="form-actions"><button class="btn btn-primary">Update status</button><button type="button" class="btn btn-secondary" data-action="close-modal">Close</button></div></form>`,
    );
  }

  return { renderPostings, renderJobForm, renderCandidates, reviewModal };
};
