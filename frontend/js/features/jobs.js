window.CareerConnectJobs = (() => {
  function today() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  }
  function isOpen(job) {
    return job.status === "Open" && job.deadline >= today();
  }

  function normalizeText(text) {
    return String(text)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();
  }

  function normalizeJobKeyword(text) {
    return normalizeText(text).replace(/\bq\s*&\s*a\b/g, "qa");
  }
  function filteredJobs(jobs, filters) {
    const query = normalizeJobKeyword(filters.query);
    const place = normalizeText(filters.location);

    return jobs
      .filter((job) =>
        isOpen(job) &&
        normalizeJobKeyword(
          `${job.title} ${job.company} ${job.description} ${job.tags.join(" ")}`
        ).includes(query) &&
        normalizeText(job.location).includes(place) &&
        (!filters.types.length || filters.types.includes(job.type)) &&
        (!filters.arrangements.length ||
          filters.arrangements.includes(job.arrangement)) &&
        (!filters.levels.length || filters.levels.includes(job.level)) &&
        (!filters.category || job.category === filters.category)
      )
      .sort((a, b) =>
        filters.sort === "salary"
          ? b.max - a.max
          : filters.sort === "deadline"
            ? a.deadline.localeCompare(b.deadline)
            : new Date(b.createdAt) - new Date(a.createdAt)
      );
  }

  function activateJobCard(event, renderDetail) {
    const card = event.target.closest("[data-job-card]");
    if (!card) return;
    if (event.type === "keydown") {
      if (event.target !== card || !["Enter", " "].includes(event.key)) return;
    } else {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      if (event.target.closest("button, input, select, textarea, label, summary, [data-action]")) return;
      const link = event.target.closest("a");
      if (link && link.getAttribute("href") !== `#job/${card.dataset.jobCard}`) return;
      if (window.getSelection()?.toString()) return;
    }
    event.preventDefault();
    renderDetail(card.dataset.jobCard, true);
  }

  function createJobViews({ user, getJobs, getApplications, getFilters, shell, openModal, modal, icon, e, empty, date, logo, posted, salary }) {
    const preparationSteps = [
      ["resume", "Tailor your resume to this role"],
      ["profile", "Check that your profile and contact details are current"],
      ["requirements", "Review the role requirements"],
      ["note", "Write a short note for the hiring team"],
    ];
    function preparationChecklist(jobId) {
      const person = user();
      if (!person || person.role !== "seeker") return "";
      const completed = person.preparationChecklists?.[jobId] || [];
      return `<section class="preparation-checklist" aria-labelledby="checklist-title"><div><p class="eyebrow">Application preparation</p><h2 id="checklist-title">Before you apply</h2><p class="hint">${completed.length} of ${preparationSteps.length} complete. This list is saved to your account for this job.</p></div><fieldset>${preparationSteps.map(([key, label]) => `<label class="check"><input type="checkbox" data-action="toggle-checklist" data-id="${jobId}" data-step="${key}" ${completed.includes(key) ? "checked" : ""}><span>${e(label)}</span></label>`).join("")}</fieldset></section>`;
    }

    function checkGroup(title, key, values) {
      const filters = getFilters();
      return `<div class="filter-section"><fieldset><legend>${title}</legend>${values.map((value) => `<label class="check"><input type="checkbox" name="${key}" value="${value}" ${filters[key].includes(value) ? "checked" : ""}>${value}<span>${getJobs().filter((job) => isOpen(job) && job[{ types: "type", arrangements: "arrangement", levels: "level" }[key]] === value).length}</span></label>`).join("")}</fieldset></div>`;
    }
    function renderJobs() {
      const filters = getFilters();
      shell(`<section class="intro"><div class="eyebrow">Your next chapter</div><h1>Good work. <em>Great possibilities.</em></h1><p>Find a role that feels right. Take the next step at your own pace.</p></section>
    <form id="search-form" class="search-form"><div class="search-field">${icon("search")}<input name="query" aria-label="Job title, keyword, or company" placeholder="Job title, keyword, or company" value="${e(filters.query)}"></div><div class="search-field">${icon("pin")}<input name="location" aria-label="City or province" placeholder="City or province" value="${e(filters.location)}"></div><button class="btn btn-primary">Search jobs ${icon("arrow")}</button></form>
    <div class="popular">Popular searches: ${["Developer", "Design", "Marketing", "Intern"].map((term) => `<button data-action="popular" data-term="${term}">${term}</button>`).join("")}</div>
    <div class="jobs-layout"><button class="btn btn-secondary filter-toggle" data-action="filters" aria-expanded="false" aria-controls="filters">${icon("filter")} Filters</button><aside id="filters" class="filters" aria-label="Job filters"><div class="filter-heading"><h2>Filters</h2><button data-action="clear-filters">Clear all</button></div>${checkGroup("Job type", "types", ["Full-time", "Part-time", "Internship", "Contract"])}${checkGroup("Workplace", "arrangements", ["On-site", "Hybrid", "Remote"])}${checkGroup("Experience level", "levels", ["Entry level", "Mid level", "Senior level"])}<label>Field of work<select id="category" class="filter-select"><option value="">All fields</option>${["Technology", "Design", "Marketing", "Business", "Other"].map((v) => `<option ${filters.category === v ? "selected" : ""}>${v}</option>`).join("")}</select></label></aside>
    <section aria-label="Job results"><div class="results-heading"><h2 id="results-count" aria-live="polite"></h2><label class="sort-label">Sort by <select id="sort"><option value="newest" ${filters.sort === "newest" ? "selected" : ""}>Newest first</option><option value="salary" ${filters.sort === "salary" ? "selected" : ""}>Highest salary</option><option value="deadline" ${filters.sort === "deadline" ? "selected" : ""}>Closing soon</option></select></label></div><div id="job-results"></div></section>
    <aside class="right-rail"><div class="aside-card feature"><div class="feature-symbol">↗</div><h2>Your next move,<br>all in one place.</h2><p>Keep your resume ready and your applications organized.</p><a class="btn" href="#${user() ? "profile" : "register"}">${user() ? "Update your profile" : "Create your profile"} ${icon("arrow")}</a></div><div class="aside-card"><div class="section-label">A SMALL HEAD START</div><h3>Make your application count.</h3><ul><li>Keep your resume up to date.</li><li>Show work you’re proud of.</li><li>Make each application personal.</li></ul></div></aside></div>`);
      updateResults();
    }

    function updateResults() {
      const jobs = filteredJobs(getJobs(), getFilters());
      document.querySelector("#results-count").innerHTML =
        `${jobs.length} ${jobs.length === 1 ? "job" : "jobs"} available <span>Find your fit.</span>`;
      document.querySelector("#job-results").innerHTML = jobs.length
        ? jobs.map(jobCard).join("")
        : empty(
          "No jobs found",
          "Try a different keyword or broaden your filters.",
          '<button class="btn btn-secondary" data-action="clear-filters">Clear all filters</button>',
        );
    }
    function jobCard(job) {
      const saved = user()?.saved?.includes(job.id);
      return `<article class="job-card" data-job-card="${e(job.id)}" tabindex="0" aria-label="View details for ${e(job.title)}"><div class="job-top">${logo(job)}<div><div class="company-name">${e(job.company)}</div><div class="posted">${posted(job.createdAt)}</div></div>${user()?.role !== "recruiter" ? `<button class="save-btn ${saved ? "saved" : ""}" data-action="save" data-id="${job.id}" aria-label="${saved ? "Unsave" : "Save"} ${e(job.title)}" aria-pressed="${!!saved}">${icon("bookmark")}</button>` : ""}</div><a class="job-title" href="#job/${job.id}">${e(job.title)}</a><div class="job-meta"><span>${icon("pin")}${e(job.location)}</span><span>${icon("briefcase")}${e(job.type)}</span><span>• ${e(job.arrangement)}</span></div><div class="tags">${job.tags.map((tag) => `<span class="tag">${e(tag)}</span>`).join("")}${!isOpen(job) ? '<span class="tag">Closed</span>' : ""}</div><div class="card-bottom"><span class="salary">${salary(job)} <small>/ year</small></span><a class="details-link" href="#job/${job.id}">View job ${icon("arrow")}</a></div></article>`;
    }
    function renderDetail(id, inModal = false) {
      const show = inModal ? content => {
        openModal(content);
        modal.classList.add("job-detail-modal");
      } : shell;
      const job = getJobs().find((item) => item.id === id);
      if (!job)
        return show(
          empty(
            "Job not found",
            "This listing is no longer available.",
            '<a class="btn btn-primary" href="#jobs">Find jobs</a>',
          ),
        );
      const person = user();
      const applied = getApplications().some(
        (app) => app.jobId === id && app.userId === person?.id,
      );
      show(
        `${inModal ? "" : `<a class="back-link" href="#jobs">${icon("back")} Back to jobs</a>`}<div class="detail-layout"><article class="panel detail-copy"><div class="detail-header"><div class="job-top">${logo(job)}<div><strong>${e(job.company)}</strong><div class="posted">${posted(job.createdAt)}</div></div></div><h1 ${inModal ? 'id="modal-title"' : ""}>${e(job.title)}</h1><div class="job-meta"><span>${icon("pin")}${e(job.location)}</span><span>${e(job.arrangement)}</span><span>${e(job.type)}</span></div><div class="tags">${job.tags.map((tag) => `<span class="tag">${e(tag)}</span>`).join("")}</div></div><h2>About the role</h2><p class="application-note">${e(job.description)}</p><h2>What you’ll do</h2><ul>${job.responsibilities.map((item) => `<li>${e(item)}</li>`).join("")}</ul><h2>What you’ll bring</h2><ul>${job.requirements.map((item) => `<li>${e(item)}</li>`).join("")}</ul>${isOpen(job) ? preparationChecklist(job.id) : ""}</article><aside><div class="panel"><h2>At a glance</h2><dl class="facts"><div><dt>Annual salary · CAD</dt><dd>${salary(job)}</dd></div><div><dt>Experience</dt><dd>${e(job.level)}</dd></div><div><dt>Field of work</dt><dd>${e(job.category)}</dd></div><div><dt>Apply by</dt><dd>${date(job.deadline)}</dd></div></dl><div class="form-actions">${person?.role === "recruiter" ? (job.ownerId === person.id ? `<a class="btn btn-primary wide" href="#edit-job/${job.id}">Edit posting</a>` : '<span class="hint">Sign in as a job seeker to apply.</span>') : `<button class="btn btn-primary wide" data-action="apply" data-id="${id}" ${applied || !isOpen(job) ? "disabled" : ""}>${applied ? "Application submitted" : !isOpen(job) ? "Applications closed" : "Apply for this job " + icon("arrow")}</button>`}</div>${person?.role !== "recruiter" ? `<button class="btn btn-text wide" data-action="save" data-id="${id}">${icon("bookmark")}${person?.saved?.includes(id) ? "Remove from saved" : "Save for later"}</button>` : ""}${applied ? '<a href="#applications" class="btn btn-text wide">Track your application</a>' : ""}</div></aside></div>`,
      );
    }

    const isPreparationStep = step => preparationSteps.some(([key]) => key === step);
    return { renderJobs, updateResults, jobCard, renderDetail, isPreparationStep };
  }

  return { today, isOpen, filteredJobs, activateJobCard, createJobViews };
})();
