const statuses = ["Applied", "Under Review", "Interview", "Offered", "Rejected"];

function applicationSummary(applications, userId) {
  const ownApplications = applications.filter((app) => app.userId === userId);
  const counts = Object.fromEntries(statuses.map((status) => [status, 0]));
  for (const application of ownApplications) {
    if (Object.hasOwn(counts, application.status)) counts[application.status] += 1;
  }
  return { applications: ownApplications, total: ownApplications.length, counts };
}

function applicationAnalytics(applications, userId, range = {}) {
  const filtered = applications.filter(application => {
    if (application.userId !== userId) return false;
    if (!range.start && !range.end) return true;
    const date = new Date(application.createdAt);
    if (!Number.isFinite(date.getTime())) return false;
    const day = [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"),
      String(date.getDate()).padStart(2, "0")].join("-");
    return (!range.start || day >= range.start) && (!range.end || day <= range.end);
  });
  const summary = applicationSummary(filtered, userId);
  const days = new Map();
  for (const application of filtered) {
    const date = new Date(application.createdAt);
    if (!Number.isFinite(date.getTime())) continue;
    const day = [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"),
      String(date.getDate()).padStart(2, "0")].join("-");
    days.set(day, (days.get(day) || 0) + 1);
  }
  let cumulative = 0;
  const trend = [...days].sort(([a], [b]) => a.localeCompare(b)).map(([day, count]) => {
    cumulative += count;
    return { day, count, cumulative };
  });
  return { ...summary, trend };
}

function filterRecruiterApplications(applications, ownedJobIds, filters = {}) {
  const owned = new Set(ownedJobIds);
  return applications
    .filter((application) => owned.has(application.jobId))
    .filter((application) => !filters.jobId || application.jobId === filters.jobId)
    .filter((application) => !filters.status || filters.status === "All" || application.status === filters.status)
    .filter((application) => !filters.date || application.createdAt.slice(0, 10) === filters.date)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

function toggleSavedJob(savedJobIds, jobId) {
  return savedJobIds.includes(jobId)
    ? savedJobIds.filter((id) => id !== jobId)
    : [...savedJobIds, jobId];
}

function recruiterOwnsApplication(application, jobs, recruiterId) {
  return Boolean(
    application &&
    jobs.some((job) => job.id === application.jobId && job.ownerId === recruiterId),
  );
}
const main = document.querySelector("#main");
const modal = document.querySelector("#modal");
const { icon, themeButton, e, toast, date, posted, salary, badge, logo, empty } = window.CareerConnectUi;
const uid = () => crypto.randomUUID();
const day = 86400000;
let db = { users: [], jobs: [], applications: [] };
let savedState = structuredClone(db);
let sessionId = null;
function user() {
  return db.users.find((person) => person.id === sessionId);
}
async function requestData(endpoint, body, method = "POST") {
  const apiBasePath = window.CareerConnectConfig?.apiBasePath || "/api";
  const response = await fetch(apiBasePath + endpoint, body === undefined ? {} : {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.message || "Your changes could not be saved.");
  return result;
}
function acceptState(state) {
  sessionId = state.sessionId;
  db = { users: state.users, jobs: state.jobs, applications: state.applications };
  savedState = structuredClone(db);
}
async function refreshData() {
  acceptState(await requestData("/state"));
}
async function persist() {
  const changed = (items, previous) => items.filter(item =>
    JSON.stringify(item) !== JSON.stringify(previous.find(old => old.id === item.id)));
  const person = user();
  const previous = savedState.users.find(item => item.id === sessionId);
  const changes = {
    person: JSON.stringify(person) !== JSON.stringify(previous) ? person : undefined,
    jobs: changed(db.jobs, savedState.jobs),
    applications: changed(db.applications, savedState.applications),
  };
  try {
    acceptState(await requestData("/state", changes));
  } catch (error) {
    db = structuredClone(savedState);
    throw error;
  }
}

let filters = {
  query: "",
  location: "",
  types: [],
  arrangements: [],
  levels: [],
  category: "",
  sort: "newest",
};
const { createResumeFiles, createResumeDialogs, validateResumeFile } = window.CareerConnectResumes;
const { fileOperation, downloadFile } = createResumeFiles({ user, requestData });
const { openModal, previewResume, startDialogListeners } = createResumeDialogs({ user, modal, e, fileOperation });

const { today, isOpen, activateJobCard, createJobViews } = window.CareerConnectJobs;
const { renderJobs, renderDetail, jobCard, updateResults, isPreparationStep } = createJobViews({
  user, getJobs: () => db.jobs, getApplications: () => db.applications, getFilters: () => filters,
  shell, openModal, modal, icon, e, empty, date, logo, posted, salary,
});

const { renderNotifications, refreshNotificationBell, seenNotifications, notificationHistoryKey, startNotificationListeners } =
  window.createCareerConnectNotifications({ user, shell, requestData, acceptState, getJobs: () => db.jobs, e, applicationStatusSections });
const { renderResumeFeedback, generateAiResult, restoreAiProgress, renderSavedApplicationAdvice, aiActions } =
  window.createCareerConnectAiFeedback({ user, shell, icon, e, requestData, toast, modal, openModal, uid });

let applicationFilter = "All";
let applicationDateRange = { start: "", end: "" };
let applicationChart = "bar";
let candidateFilters = { status: "All", date: "" };
const { renderAuth, authenticate, renderProfile } =
  window.createCareerConnectAccount({ user, shell, icon, e, badge, date });
const { renderPostings, renderJobForm, renderCandidates, reviewModal } = window.createCareerConnectRecruiter({
  user, getJobs: () => db.jobs, getApplications: () => db.applications, getFilters: () => candidateFilters,
  shell, openModal, e, icon, badge, date, logo, empty, today, isOpen, statuses,
  filterRecruiterApplications, recruiterOwnsApplication, recruiterMessages,
});

let applicationNotes = {};
let applicationTitleUpdates = new Map();

function applicationStatusSections(items = []) {
  const own = applicationSummary(db.applications, user().id).applications;
  const seen = seenNotifications(user().id + ":application-submenus");
  const seenTitles = seenNotifications(user().id + ":application-titles");
  applicationTitleUpdates = new Map();
  return `<section class="panel notification-statuses" aria-label="Applications by status">
    <h2>Applications by status</h2>
    ${statuses.map(status => {
      const entries = own.filter(application => application.status === status)
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      const updates = items.filter(item => !item.readAt && !seen.has(item.id)
        && entries.some(application => application.id === item.applicationId));
      return `<details data-application-updates="${e(JSON.stringify(updates.map(item => item.id)))}" data-account-id="${e(user().id)}">
        <summary><strong>${e(status)} (${entries.length})</strong>${updates.length ? '<span class="application-update-dot" role="img" aria-label="Unread application updates"></span>' : ""}</summary>
        ${entries.length ? entries.map(application => {
          const job = db.jobs.find(item => item.id === application.jobId);
          const titleUpdates = items.filter(item => !item.readAt && !seenTitles.has(item.id)
            && item.applicationId === application.id).map(item => item.id);
          applicationTitleUpdates.set(application.id, titleUpdates);
          return `<div class="application">
            <div class="grow"><h3><button type="button" class="btn btn-text" data-action="view-submitted-application" data-id="${e(application.id)}">${e(job?.title || "Job posting")}</button>${titleUpdates.length ? `<span class="application-title-dot application-update-dot" data-application-id="${e(application.id)}" role="img" aria-label="Unread update for ${e(job?.title || "Job posting")}"></span>` : ""}</h3><p>${e(job?.company)} · Applied ${date(application.createdAt)}</p></div>
            <button type="button" class="btn btn-secondary" data-action="view-submitted-application" data-id="${e(application.id)}">View application</button>
          </div>`;
        }).join("") : '<p class="hint">No applications with this status.</p>'}
      </details>`;
    }).join("")}
  </section>`;
}

function recruiterMessages(application) {
  const messages = application.history.filter(item => item.message);
  if (!messages.length) return "";
  return `<section class="recruiter-messages" aria-label="Recruiter messages">
    <h3>Messages from the recruiter</h3>
    ${messages.slice().reverse().map(item => `<article>
      <p><strong>${e(item.recruiterName || "Recruiter")}</strong> · ${e(item.status)} · ${date(item.date)}</p>
      <p class="application-note">${e(item.message)}</p>
    </article>`).join("")}
  </section>`;
}

function showSubmittedApplication(id) {
  const person = user();
  const application = db.applications.find(item => item.id === id && item.userId === person?.id);
  if (person?.role !== "seeker" || !application) return;
  const job = db.jobs.find(item => item.id === application.jobId);
  openModal(`<h2 id="modal-title">${e(job?.title || "Submitted application")}</h2>
    <p>${e(job?.company)} · Applied ${date(application.createdAt)}</p>
    ${badge(application.status)}
    <dl class="facts">
      <div><dt>Name</dt><dd>${e(application.name)}</dd></div>
      <div><dt>Email</dt><dd>${e(application.email)}</dd></div>
      <div><dt>Submitted resume</dt><dd>${e(application.resumeName)}</dd></div>
    </dl>
    <h3>Note to the hiring team</h3>
    <p class="application-note">${e(application.note || "No note included.")}</p>
    ${recruiterMessages(application)}
    <h3>Status history</h3>
    <ul>${application.history.map(item => `<li>${e(item.status)} · ${date(item.date)}</li>`).join("")}</ul>
    <div class="form-actions"><button type="button" class="btn btn-secondary" data-action="download-submitted-application" data-id="${e(id)}">Download submitted resume</button></div>`);
  modal.classList.add("submitted-application-modal");
  const updates = applicationTitleUpdates.get(id) || [];
  if (updates.length) {
    const key = person.id + ":application-titles";
    const seen = seenNotifications(key);
    for (const update of updates) seen.add(update);
    try {
      localStorage.setItem(notificationHistoryKey(key), JSON.stringify([...seen]));
    } catch { /* Keep the seen state until the page is closed. */ }
    for (const dot of document.querySelectorAll(".application-title-dot")) {
      if (dot.dataset.applicationId === id) dot.remove();
    }
    applicationTitleUpdates.delete(id);
  }
}

startNotificationListeners();

function header(route) {
  const person = user();
  const links =
    person?.role === "recruiter"
      ? [
        ["jobs", "Find jobs"],
        ["postings", "My postings"],
        ["candidates", "Applications"],
      ]
      : [
        ["jobs", "Find jobs"],
        ["applications", "My applications"],
        ["saved", "Saved jobs"],
        ["resume-feedback", "Resume feedback"],
      ];
  const activeRoute = route === "job" ? "jobs" : ["new-job", "edit-job"].includes(route) ? "postings" : route;
  document.querySelector("#navigation").innerHTML = links
    .map(
      ([path, label]) =>
        `<a href="#${path}" class="${activeRoute === path ? "active" : ""}" ${activeRoute === path ? 'aria-current="page"' : ""}>${label}</a>`,
    )
    .join("");
  document.querySelector("#account-actions").innerHTML = person
    ? `<a href="#notifications" id="notification-bell" class="notification-bell${route === "notifications" ? " active" : ""}" aria-label="Notifications" ${route === "notifications" ? 'aria-current="page"' : ""}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>
      </svg><span class="notification-dot" hidden></span></a>${themeButton()}<a href="#profile" class="avatar" aria-label="My profile">${e(person.name.slice(0, 1).toUpperCase())}</a><a class="account-name" href="#profile">${e(person.name.split(" ")[0])}</a><button class="btn btn-text" data-action="logout">Log out</button>`
    : themeButton() + '<a href="#login" class="btn btn-text">Log in</a><a href="#register" class="btn btn-primary">Get started ' +
    icon("arrow") +
    "</a>";
  void refreshNotificationBell();
}
function shell(content) {
  main.innerHTML = `<div class="page page-enter">${content}</div>`;
}
function navigate(route) {
  if (location.hash === `#${route}`) render();
  else location.hash = route;
}
function render() {
  const [route = "jobs", id] = (location.hash.slice(1) || "jobs").split("/");
  if (modal.open) modal.close();
  header(route);
  const names = {
    jobs: "Find jobs",
    job: "Job details",
    login: "Log in",
    register: "Create an account",
    profile: "My profile",
    applications: "My applications",
    saved: "Saved jobs",
    postings: "My postings",
    candidates: "Applications",
    "new-job": "Post a job",
    "edit-job": "Edit job",
    "resume-feedback": "Resume feedback",
    notifications: "Notifications",
  };
  document.title = `${names[route] || "Page not found"} · CareerConnect`;
  if (
    [
      "profile",
      "applications",
      "saved",
      "resume-feedback",
      "notifications",
      "postings",
      "candidates",
      "new-job",
      "edit-job",
    ].includes(route) &&
    !user()
  ) {
    shell(
      `<div class="auth-wrap">${empty("Your next step starts here", "Log in to manage your profile, saved jobs, and applications.", '<a href="#login" class="btn btn-primary">Log in</a> <a href="#register" class="btn btn-secondary">Create an account</a>')}</div>`,
    );
    return;
  }
  if (
    ["postings", "candidates", "new-job", "edit-job"].includes(route) &&
    user()?.role !== "recruiter"
  ) {
    shell(
      empty(
        "For recruiters",
        "This page is available to recruiter accounts.",
        '<a class="btn btn-primary" href="#jobs">Find jobs</a>',
      ),
    );
    return;
  }
  if (["applications", "saved", "resume-feedback"].includes(route) && user()?.role !== "seeker") {
    shell(
      empty(
        "For job seekers",
        "Use your recruiter workspace to manage jobs and applicants.",
        '<a class="btn btn-primary" href="#postings">My postings</a>',
      ),
    );
    return;
  }
  switch (route) {
    case "jobs":
      renderJobs();
      break;
    case "job":
      renderDetail(id);
      break;
    case "register":
    case "login":
      renderAuth(route);
      break;
    case "profile":
      renderProfile();
      break;
    case "resume-feedback":
      renderResumeFeedback();
      break;
    case "saved":
      renderSaved();
      break;
    case "applications":
      loadApplications();
      break;
    case "notifications":
      renderNotifications();
      break;
    case "postings":
      renderPostings();
      break;
    case "candidates":
      renderCandidates();
      break;
    case "new-job":
    case "edit-job":
      renderJobForm(id);
      break;
    default:
      shell(
        empty(
          "Page not found",
          "This page may have moved.",
          '<a href="#jobs" class="btn btn-primary">Find jobs</a>',
        ),
      );
  }
}
function renderSaved() {
  const jobs = db.jobs.filter((job) => user().saved.includes(job.id));
  shell(
    `<div class="page-title"><div><div class="eyebrow">Worth another look</div><h1>Saved jobs</h1><p>${jobs.length} ${jobs.length === 1 ? "opportunity" : "opportunities"} on your shortlist.</p></div><a href="#jobs" class="btn btn-secondary">Browse jobs ${icon("arrow")}</a></div><div class="profile-layout"><section>${jobs.length ? jobs.map(jobCard).join("") : empty("Keep a few possibilities close", "Use the bookmark on a job to save it here.", '<a href="#jobs" class="btn btn-primary">Find jobs</a>')}</section><aside class="panel"><h2>Upcoming deadlines</h2>${deadlineList(jobs)}</aside></div>`,
  );
}
function deadlineList(jobs) {
  const upcoming = jobs
    .filter(isOpen)
    .sort((a, b) => a.deadline.localeCompare(b.deadline))
    .slice(0, 5);
  return upcoming.length
    ? `<ul class="deadline-list">${upcoming.map((job) => `<li><a href="#job/${job.id}"><strong>${e(job.title)}</strong></a><span>${e(job.company)} · Apply by ${date(job.deadline)}</span>${Math.ceil((new Date(`${job.deadline}T23:59:59`) - Date.now()) / day) <= 7 ? '<div class="hint">Closing this week</div>' : ""}</li>`).join("")}</ul>`
    : '<p class="small">No upcoming deadlines for your saved jobs.</p>';
}
async function loadApplications() {
  const accountId = user().id;
  applicationFilter = "All";
  shell('<p role="status">Loading your applications...</p>');
  try {
    const state = await requestData("/state");
    if (location.hash !== "#applications" || user()?.id !== accountId) return;
    acceptState(state);
    if (user()?.role === "seeker") renderApplications();
    else render();
  } catch (error) {
    if (location.hash !== "#applications" || user()?.id !== accountId) return;
    shell(empty(
      "Could not load your applications",
      e(error.message),
      '<button type="button" class="btn btn-primary" data-action="reload-applications">Try again</button>',
    ));
  }
}
function renderApplicationChart(summary, type) {
  const colors = ["var(--chart-applied)", "var(--chart-review)", "var(--chart-interview)", "var(--chart-offered)", "var(--chart-rejected)"];
  const legend = `<ul class="analytics-legend">${statuses.map((status, i) =>
    `<li><span style="background:${colors[i]}" aria-hidden="true"></span>${e(status)} <strong>${summary.counts[status]}</strong></li>`).join("")}</ul>`;
  if (!summary.total) return '<p class="hint" role="status">No applications in this date range.</p>';
  if (type === "pie") {
    let angle = 0;
    const segments = statuses.map((status, i) => {
      const start = angle;
      angle += summary.counts[status] / summary.total * 360;
      return `${colors[i]} ${start}deg ${angle}deg`;
    });
    return `<div class="analytics-pie-layout"><div class="analytics-pie" role="img" aria-label="Application status proportions" style="background:conic-gradient(${segments.join(",")})"></div>${legend}</div>`;
  }
  if (type === "line") {
    if (!summary.trend.length) return '<p class="hint">No dated submissions to plot.</p>';
    const first = Date.parse(summary.trend[0].day);
    const last = Date.parse(summary.trend.at(-1).day);
    const points = summary.trend.map(item => ({
      ...item,
      x: last === first ? 310 : 40 + (Date.parse(item.day) - first) / (last - first) * 540,
      y: 190 - item.cumulative / summary.total * 150,
    }));
    return `<p class="hint">Cumulative submissions within the selected dates</p>
      <svg class="analytics-line" viewBox="0 0 620 235" role="img" aria-label="Cumulative applications over time">
        <path d="M40 25V190H590" fill="none" stroke="#a9bdb3"/>
        <text x="8" y="40">${summary.total}</text><text x="20" y="194">0</text>
        <polyline points="${points.map(p => `${p.x},${p.y}`).join(" ")}" fill="none" stroke="#225c4b" stroke-width="3"/>
        ${points.map(p => `<circle cx="${p.x}" cy="${p.y}" r="4" fill="#225c4b"><title>${p.day}: ${p.cumulative} total, ${p.count} submitted</title></circle>`).join("")}
        <text x="40" y="220">${summary.trend[0].day}</text><text x="580" y="220" text-anchor="end">${summary.trend.at(-1).day}</text>
      </svg>
      <details><summary>View submission data</summary><table class="analytics-table"><thead><tr><th>Date</th><th>Submitted</th><th>Cumulative</th></tr></thead><tbody>${summary.trend.map(p => `<tr><td>${p.day}</td><td>${p.count}</td><td>${p.cumulative}</td></tr>`).join("")}</tbody></table></details>`;
  }
  const maximum = Math.max(...Object.values(summary.counts), 1);
  return `<div class="analytics-bars">${statuses.map((status, i) =>
    `<div class="analytics-bar-row"><span>${e(status)}</span><div class="analytics-track"><div style="width:${summary.counts[status] / maximum * 100}%;background:${colors[i]}"></div></div><strong>${summary.counts[status]}</strong></div>`).join("")}</div>`;
}

function renderApplications() {
  const filterCard = (status, label, count) =>
    `<button type="button" class="stat application-status-card" data-action="filter-application-status" data-id="${e(status)}" aria-pressed="${applicationFilter === status}"><strong>${count}</strong><span>${e(label)}</span></button>`;
  const summary = applicationAnalytics(db.applications, user().id, applicationDateRange);
  const analytics = `<section class="panel application-analytics">
    <div class="toolbar"><h2>Application analytics</h2><button type="button" class="btn btn-primary" data-action="export-application-analytics">Export to PDF ${icon("file")}</button></div>
    <div class="toolbar"><p class="hint">Export includes the selected dates and application status.</p><div class="chart-options" role="group" aria-label="Chart type">
      ${[["bar", "Bar chart"], ["line", "Line graph"], ["pie", "Pie chart"]].map(([type, label]) =>
        `<button type="button" class="btn btn-secondary" data-action="application-chart" data-id="${type}" aria-pressed="${applicationChart === type}">${label}</button>`).join("")}
    </div></div>${renderApplicationChart(summary, applicationChart)}
  </section>`;
  const dates = `<form id="application-date-form" class="application-date-controls">
    <label>From<input type="date" name="start" value="${e(applicationDateRange.start)}"></label>
    <label>To<input type="date" name="end" value="${e(applicationDateRange.end)}"></label>
    <button class="btn btn-primary" type="submit">Apply dates</button>
    <button class="btn btn-secondary" type="button" data-action="clear-application-dates">Clear filters</button>
    <p class="error" role="alert"></p>
  </form>`;
  const all = summary.applications;
  const shown = all
    .filter(
      (app) => applicationFilter === "All" || app.status === applicationFilter,
    )
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  shell(
    `<div class="page-title"><div><div class="eyebrow">Every step forward</div><h1>My applications</h1><p>Your search, with a little more perspective.</p></div><a class="btn btn-secondary" href="#jobs">Find more jobs ${icon("arrow")}</a></div>${dates}<div class="stats application-stats application-summary" aria-label="Application summary" aria-live="polite">${filterCard("All", "Total applications", summary.total)}${statuses.map(status => filterCard(status, status, summary.counts[status])).join("")}</div>${analytics}<div class="profile-layout"><section><div class="toolbar"><h2>Application history</h2><select id="application-filter" aria-label="Filter applications by status">${["All", ...statuses].map((status) => `<option ${applicationFilter === status ? "selected" : ""}>${status}</option>`).join("")}</select></div>${shown
      .map((app) => {
        const job = db.jobs.find((j) => j.id === app.jobId);
        return `<article class="application">${logo(job)}<div class="grow"><h3><a href="#job/${job.id}">${e(job.title)}</a></h3><p>${e(job.company)} · Applied ${date(app.createdAt)}</p><div class="history">${app.history.map((item) => `${e(item.status)} · ${date(item.date)}`).join(" → ")}</div><button type="button" class="btn btn-secondary" data-action="application-notes" data-id="${e(app.id)}" style="margin-top:12px">My private notes</button> <button type="button" class="btn btn-secondary" style="margin-top:12px" data-action="view-submitted-application" data-id="${e(app.id)}">View application</button>${recruiterMessages(app)}<div class="form-actions"><button type="button" class="btn btn-primary" data-action="application-advice" data-id="${e(app.id)}">Get next-step advice ${icon("arrow")}</button></div><div class="resume-feedback-result" data-application-advice aria-live="polite"></div></div>${badge(app.status)}</article>`;
      })
      .join("") ||
    empty(
      all.length
        ? "No applications with this status"
        : "Your next chapter starts with one application",
      all.length
        ? "Choose another status to see your applications."
        : "Find a role you like and send your first application.",
    )
    } </section><aside class="panel application-radar"><h2>On your radar</h2>${deadlineList(db.jobs.filter((job) => user().saved.includes(job.id) && !all.some((app) => app.jobId === job.id)))}<section id="saved-application-advice"></section></aside></div>`,
  );
  renderSavedApplicationAdvice();
  restoreAiProgress();
}
async function openApplicationNotes(applicationId) {
  const app = db.applications.find(
    item => item.id === applicationId && item.userId === user()?.id
  );

  if (!app || user()?.role !== "seeker") {
    throw new Error("Application not found.");
  }

  const job = db.jobs.find(item => item.id === app.jobId);

  const response = await requestData(
    "/application-notes?applicationId=" + encodeURIComponent(applicationId)
  );

  const notes = Array.isArray(response)
    ? response
    : (response.notes || response.data || []);

  applicationNotes[applicationId] = notes;

  openModal(`
    <h2 id="modal-title">Private application notes</h2>
    <p>${e(job?.title || "Your application")} — Only you can view these notes.</p>

    <div>
      ${notes.length
      ? notes.map(note => `
          <div class="panel" style="margin:12px 0;padding:14px">
            <p style="white-space:pre-wrap">${e(note.content)}</p>

            <div class="form-actions">
              <button type="button" class="btn btn-secondary"
                data-action="edit-application-note"
                data-id="${e(note.id)}"
                data-application-id="${e(applicationId)}">
                Edit
              </button>

              <button type="button" class="btn btn-secondary"
                data-action="delete-application-note"
                data-id="${e(note.id)}"
                data-application-id="${e(applicationId)}">
                Delete
              </button>
            </div>
          </div>
        `).join("")
      : '<p class="hint">No private notes yet.</p>'
    }
    </div>

    <form id="application-note-form" data-id="${e(applicationId)}">
      <label>
        New note
        <textarea name="content" required maxlength="2000"
          rows="4" placeholder="Write your private note..."></textarea>
      </label>

      <p class="error" role="alert"></p>

      <div class="form-actions">
        <button class="btn btn-primary">Add note</button>
        <button type="button" class="btn btn-secondary"
          data-action="close-modal">Close</button>
      </div>
    </form>
  `);
}

function editApplicationNote(applicationId, noteId) {
  const note = (applicationNotes[applicationId] || [])
    .find(item => String(item.id) === String(noteId));

  if (!note) {
    throw new Error("Note not found.");
  }

  openModal(`
    <h2 id="modal-title">Edit private note</h2>

    <form id="edit-application-note-form"
      data-id="${e(applicationId)}"
      data-note-id="${e(noteId)}">

      <label>
        Note
        <textarea name="content" required maxlength="2000"
          rows="5">${e(note.content)}</textarea>
      </label>

      <p class="error" role="alert"></p>

      <div class="form-actions">
        <button class="btn btn-primary">Save changes</button>
        <button type="button" class="btn btn-secondary"
          data-action="application-notes"
          data-id="${e(applicationId)}">Cancel</button>
      </div>
    </form>
  `);
}
startDialogListeners();
function applyModal(id) {
  const person = user();
  if (!person) {
    navigate("login");
    toast("Log in or create an account to apply.");
    return;
  }
  if (person.role !== "seeker") return;
  const job = db.jobs.find((job) => job.id === id);
  if (
    !job ||
    !isOpen(job) ||
    db.applications.some((app) => app.userId === person.id && app.jobId === id)
  )
    return;
  if (!person.resumes.length) {
    navigate("profile");
    toast("Upload a resume before applying.");
    return;
  }
  openModal(
    `<div class="eyebrow">Take the next step</div><h2 id="modal-title">Apply for ${e(job.title)}</h2><p>${e(job.company)} · ${e(job.location)}</p><form id="apply-form" data-id="${id}" class="modal-fields"><label>Your name<input name="name" required maxlength="80" value="${e(person.name)}"></label><label>Contact email<input type="email" name="email" required value="${e(person.email)}"></label><label>Resume<select name="resume" required>${person.resumes.map((resume) => `<option value="${resume.id}">${e(resume.name)}</option>`).join("")}</select></label><label>A note to the hiring team <span class="hint">(optional)</span><textarea name="note" maxlength="2000" placeholder="What interests you about this role?"></textarea></label><p class="hint">Your contact details, profile, and selected resume will be included.</p><p id="form-error" class="error" role="alert"></p><div class="form-actions"><button class="btn btn-primary">Submit application ${icon("arrow")}</button><button type="button" class="btn btn-secondary" data-action="close-modal">Cancel</button></div></form>`,
  );
}
function replaceResumeModal(id) {
  const person = user();
  const resume = person?.resumes.find((item) => item.id === id);
  if (person?.role !== "seeker" || !resume) return;
  openModal(
    `<h2 id="modal-title">Replace resume</h2><p>Choose a new file to replace <strong>${e(resume.name)}</strong>. Applications already submitted will keep their original copy.</p><form id="replace-resume-form" data-id="${e(id)}" class="modal-fields"><label for="replacement-resume">New resume file<input type="file" id="replacement-resume" name="resume" accept=".pdf,.doc,.docx" required></label><p class="hint">PDF, DOC, or DOCX. Up to 5 MB.</p><p class="error" role="alert"></p><div class="form-actions"><button class="btn btn-primary">Replace resume</button><button type="button" class="btn btn-secondary" data-action="close-modal">Cancel</button></div></form>`,
  );
}
async function handleSubmit(form) {
  const values = Object.fromEntries(new FormData(form));
  if (
    form.id === "application-note-form" ||
    form.id === "edit-application-note-form"
  ) {
    const content = String(values.content || "").trim();

    if (!content) {
      throw new Error("Write a note before saving.");
    }

    const applicationId = form.dataset.id;

    if (form.id === "application-note-form") {
      await requestData("/application-notes", {
        applicationId,
        content
      });

      toast("Private note added.");
    } else {
      await requestData("/application-notes", {
        noteId: form.dataset.noteId,
        content
      }, "PUT");

      toast("Private note updated.");
    }

    if (modal.open) modal.close();
    await openApplicationNotes(applicationId);
    return;
  }
  if (form.id === "application-date-form") {
    if (values.start && values.end && values.start > values.end) {
      throw new Error("The start date must be on or before the end date.");
    }
    applicationDateRange = { start: values.start, end: values.end };
    renderApplications();
    return;
  }
  if (form.id === "search-form") {
    filters.query = values.query;
    filters.location = values.location;
    updateResults();
    return;
  }
  if (form.id === "auth-form") {
    const mode = form.dataset.mode;
    if (mode === "register" && !values.name.trim()) throw new Error("Please enter your name.");
    await authenticate(mode, values);
    await refreshData();
    const person = user();
    navigate(mode === "register" ? "profile" : person.role === "recruiter" ? "postings" : "jobs");
    toast(mode === "register" ? "Your account is ready. Make yourself at home." : "Welcome back, " + person.name.split(" ")[0] + ".");
  } else if (form.id === "profile-form") {
    if (form.dataset.editing !== "true") return;
    if (!values.name.trim()) throw new Error("Please enter your name.");
    if (values.website && !/^https?:\/\//i.test(values.website))
      throw new Error(
        "Use a website address starting with https:// or http://.",
      );
    const person = user();
    person.name = values.name.trim();
    person.profile = { ...values, updatedAt: new Date().toISOString() };
    delete person.profile.name;
    await persist();
    render();
    toast("Profile saved.");
  } else if (form.id === "resume-form") {
    const file = values.resume;
    if (user().resumes.length >= 5)
      throw new Error(
        "You can keep up to 5 resumes. Remove one before uploading another.",
      );
    await validateResumeFile(file);
    const id = uid();
    await fileOperation("put", id, file);
    user().resumes.push({
      id,
      name: file.name,
      size: file.size,
      createdAt: new Date().toISOString(),
    });
    try {
      await persist();
    } catch (error) {
      await fileOperation("delete", id);
      throw error;
    }
    render();
    toast("Resume uploaded.");
  } else if (form.id === "replace-resume-form") {
    const person = user();
    const index = person?.resumes.findIndex(
      (resume) => resume.id === form.dataset.id,
    );
    if (person?.role !== "seeker" || index < 0)
      throw new Error("This resume is no longer available.");
    const file = values.resume;
    await validateResumeFile(file);
    const previous = person.resumes[index];
    const previousFile = await fileOperation("get", previous.id);
    await fileOperation("put", previous.id, file);
    person.resumes[index] = {
      id: previous.id,
      name: file.name,
      size: file.size,
      createdAt: new Date().toISOString(),
    };
    try {
      await persist();
    } catch (error) {
      person.resumes[index] = previous;
      try {
        if (previousFile) await fileOperation("put", previous.id, previousFile, previous.name);
        else await fileOperation("delete", previous.id);
      } catch {
        // Best effort: the server already rejected the replacement and the
        // original profile entry was restored above.
      }
      throw error;
    }
    modal.close();
    render();
    toast("Resume replaced.");
  } else if (form.id === "resume-feedback-form") {
    if (user()?.role !== "seeker") throw new Error("Resume feedback is available to job seekers.");
    await generateAiResult("resume", "current", {
      resumeId: values.resumeId,
      targetRole: values.targetRole.trim(),
    });
  } else if (form.id === "job-form") {
    if (user()?.role !== "recruiter") return;
    for (const key of [
      "title",
      "company",
      "location",
      "description",
      "responsibilities",
      "requirements",
    ])
      if (!values[key].trim())
        throw new Error("Please complete all required fields.");
    if (+values.max < +values.min)
      throw new Error(
        "The maximum salary must be at least the minimum salary.",
      );
    if (values.deadline < today())
      throw new Error("Choose today or a future date for the deadline.");
    const fields = {
      ...values,
      min: +values.min,
      max: +values.max,
      tags: values.tags
        .split(",")
        .map((v) => v.trim())
        .filter(Boolean)
        .slice(0, 6),
      responsibilities: values.responsibilities
        .split("\n")
        .map((v) => v.trim())
        .filter(Boolean),
      requirements: values.requirements
        .split("\n")
        .map((v) => v.trim())
        .filter(Boolean),
      initials: values.company.trim().slice(0, 2).toLowerCase(),
    };
    if (form.dataset.id) {
      const job = db.jobs.find(
        (job) => job.id === form.dataset.id && job.ownerId === user().id,
      );
      if (!job) throw new Error("This posting is not available.");
      Object.assign(job, fields);
    } else
      db.jobs.push({
        ...fields,
        id: uid(),
        ownerId: user().id,
        color: "green",
        status: "Open",
        createdAt: new Date().toISOString(),
      });
    await persist();
    navigate("postings");
    toast(
      form.dataset.id
        ? "Job posting updated."
        : "Your job is now open for applications.",
    );
  } else if (form.id === "apply-form") {
    const person = user();
    const job = db.jobs.find((job) => job.id === form.dataset.id);
    if (person?.role !== "seeker" || !job || !isOpen(job))
      throw new Error("This job is no longer accepting applications.");
    if (
      db.applications.some(
        (app) => app.userId === person.id && app.jobId === job.id,
      )
    )
      throw new Error("You have already applied for this job.");
    if (!values.name.trim()) throw new Error("Please enter your name.");
    const resume = person.resumes.find((resume) => resume.id === values.resume);
    if (!resume) throw new Error("Choose a resume.");
    const file = await fileOperation("get", resume.id);
    if (!file)
      throw new Error(
        "The resume file is missing. Upload it again from your profile.",
      );
    const id = uid();
    const fileId = "application-" + id;
    await fileOperation("put", fileId, file, resume.name);
    const now = new Date().toISOString();
    db.applications.push({
      id,
      jobId: job.id,
      userId: person.id,
      name: values.name.trim(),
      email: values.email.trim(),
      note: values.note,
      profile: { ...person.profile },
      resumeName: resume.name,
      resumeId: fileId,
      status: "Applied",
      createdAt: now,
      history: [{ status: "Applied", date: now }],
    });
    try {
      await persist();
    } catch (error) {
      await fileOperation("delete", fileId);
      throw error;
    }
    modal.close();
    navigate("applications");
    toast("Application sent. Good luck!");
  } else if (form.id === "status-form") {
    const app = db.applications.find((app) => app.id === form.dataset.id);
    if (
      !recruiterOwnsApplication(app, db.jobs, user()?.id) ||
      !statuses.includes(values.status)
    )
      throw new Error("You cannot update this application.");
    const recruiterMessage = (values.recruiterMessage || "").trim();
    if (app.status !== values.status || recruiterMessage) {
      app.recruiterMessage = recruiterMessage;
      app.status = values.status;
      app.history.push({
        status: values.status,
        date: new Date().toISOString(),
      });
      await persist();
    }
    modal.close();
    render();
    toast("Application status updated.");
  } else if (form.id === "remove-resume-form") {
    const resume = user().resumes.find(
      (resume) => resume.id === form.dataset.id,
    );
    if (!resume) return;
    user().resumes = user().resumes.filter((item) => item.id !== resume.id);
    await persist();
    await fileOperation("delete", resume.id);
    modal.close();
    render();
    toast("Resume removed. Submitted applications keep their copy.");
  }
}
document.addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.target;
  const error = form.querySelector(".error");
  if (error) error.textContent = "";
  const button = form.querySelector(
    'button[type="submit"], button:not([type])',
  );
  if (button) button.disabled = true;
  try {
    await handleSubmit(form);
  } catch (problem) {
    if (error) error.textContent = problem.message;
    else toast(problem.message);
  } finally {
    if (button) button.disabled = false;
  }
});
const onJobCardInteraction = event => activateJobCard(event, renderDetail);
document.addEventListener("click", onJobCardInteraction);
document.addEventListener("keydown", onJobCardInteraction);

document.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const { action, id } = button.dataset;
  if (action === "toggle-theme") {
    const theme = window.CareerConnectTheme.toggle();
    button.innerHTML = icon(theme === "dark" ? "sun" : "moon");
    const label = theme === "dark" ? "Switch to light mode" : "Switch to dark mode";
    button.setAttribute("aria-label", label);
    button.title = label;
    return;
  }
  if (action === "application-chart") {
    if (!["bar", "line", "pie"].includes(id)) return;
    applicationChart = id;
    renderApplications();
    return;
  }
  if (action === "clear-application-dates") {
    applicationDateRange = { start: "", end: "" };
    applicationFilter = "All";
    renderApplications();
    return;
  }

  if (action === "export-application-analytics") {
    if (user()?.role !== "seeker" || button.disabled) return;
    const accountId = user().id;
    const label = button.innerHTML;
    button.disabled = true;
    button.setAttribute("aria-busy", "true");
    button.textContent = "Creating PDF…";
    try {
      const params = new URLSearchParams({ ...applicationDateRange, status: applicationFilter,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone });
      const base = window.CareerConnectConfig?.apiBasePath || "/api";
      const response = await fetch(`${base}/application-analytics.pdf?${params}`, { cache: "no-store" });
      const contentType = response.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase();
      if (!response.ok || contentType !== "application/pdf") throw new Error("Could not export your applications. Please try again.");
      const pdf = await response.blob();
      if (user()?.id !== accountId) return;
      const url = URL.createObjectURL(pdf);
      const link = document.createElement("a");
      link.href = url;
      link.download = "careerconnect-application-analytics.pdf";
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      toast("Application analytics PDF downloaded.");
    } catch {
      if (user()?.id === accountId) toast("Could not export your applications. Please try again.");
    } finally {
      button.disabled = false;
      button.setAttribute("aria-busy", "false");
      button.innerHTML = label;
    }
    return;
  }
  if (action === "filter-application-status") {
    applicationFilter = id;
    renderApplications();
    document.querySelector('.application-status-card[aria-pressed="true"]')?.focus();
    return;
  }
  const aiAction = aiActions.get(action);
  if (aiAction) return aiAction(id, button);

  try {
    if (action === "application-notes") {
      if (modal.open) modal.close();
      await openApplicationNotes(id);
      return;
    }

    if (action === "edit-application-note") {
      if (modal.open) modal.close();
      editApplicationNote(button.dataset.applicationId, id);
      return;
    }

    if (action === "delete-application-note") {
      if (!confirm("Delete this private note?")) return;

      await requestData("/application-notes", {
        noteId: id
      }, "DELETE");

      toast("Private note deleted.");

      if (modal.open) modal.close();
      await openApplicationNotes(button.dataset.applicationId);
      return;
    }

    if (action === "logout") {
      await requestData("/logout", {});
      await refreshData();
      navigate("login");
      toast("You’re logged out.");

    } else if (action === "view-submitted-application") {
      showSubmittedApplication(id);
    } else if (action === "download-submitted-application") {
      const person = user();
      const application = db.applications.find(item => item.id === id && item.userId === person?.id);
      if (person?.role === "seeker" && application) {
        await downloadFile(application.resumeId, application.resumeName);
      }
    } else if (action === "view-notification-application") {
      if (user()?.role !== "recruiter") {
        throw new Error("Recruiter access required.");
      }

      // Refresh the data to get the latest application.
      await refreshData();

      const application = db.applications.find(
        item => item.id === id
      );

      // Ensure the recruiter owns the related job posting.
      if (!recruiterOwnsApplication(
        application,
        db.jobs,
        user()?.id
      )) {
        throw new Error(
          "This application is no longer available to your account."
        );
      }

      // Clear filters and open the related application.
      candidateFilters = { status: "All", date: "" };

      navigate("candidates/" + application.jobId);

      reviewModal(id);

    } else if (action === "read-notification") {
      const response = await fetch('/api/notifications', {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id })
      });
      if (!response.ok) throw new Error((await response.json()).message || 'Could not mark notification read.');
      await renderNotifications();
    } else if (action === "reload-applications") {
      if (user()?.role === "seeker") await loadApplications();
    } else if (action === "edit-profile") {
      renderProfile(true);
      document.querySelector('#profile-form [name="name"]').focus();
    } else if (action === "cancel-profile-edit") {
      renderProfile();
      document.querySelector('[data-action="edit-profile"]').focus();
    } else if (action === "close-modal") modal.close();
    else if (action === "filters") {
      const open = document.querySelector("#filters").classList.toggle("open");
      button.setAttribute("aria-expanded", open);
    } else if (action === "clear-filters") {
      filters = {
        query: "",
        location: "",
        types: [],
        arrangements: [],
        levels: [],
        category: "",
        sort: "newest",
      };
      renderJobs();
    } else if (action === "clear-candidate-filters") {
      candidateFilters = { status: "All", date: "" };
      navigate("candidates");
    } else if (action === "popular") {
      filters.query = button.dataset.term;
      document.querySelector('[name="query"]').value = filters.query;
      updateResults();
    } else if (action === "save") {
      if (!user()) {
        navigate("login");
        toast("Log in to keep a list of saved jobs.");
        return;
      }
      if (user().role !== "seeker") return;
      const saved = user().saved.includes(id);
      const jobPopup = modal.open && modal.classList.contains("job-detail-modal");
      user().saved = toggleSavedJob(user().saved, id);
      await persist();
      const route = location.hash.slice(1).split("/")[0];
      if (route === "jobs" || !route) updateResults();
      else if (jobPopup && route === "saved") renderSaved();
      else render();
      if (jobPopup) renderDetail(id, true);
      toast(saved ? "Job removed from saved." : "Job saved for later.");
    } else if (action === "apply") applyModal(id);
    else if (action === "review") reviewModal(id);
    else if (action === "preview-resume") await previewResume(id);
    else if (action === "replace-resume") replaceResumeModal(id);
    else if (action === "download-resume") {
      const resume = user()?.resumes.find((resume) => resume.id === id);
      if (resume) await downloadFile(id, resume.name);
    } else if (action === "download-application") {
      const app = db.applications.find((app) => app.id === id);
      if (recruiterOwnsApplication(app, db.jobs, user()?.id))
        await downloadFile(app.resumeId, app.resumeName);
    } else if (action === "delete-resume") {
      const resume = user()?.resumes.find((resume) => resume.id === id);
      if (resume)
        openModal(
          `<h2 id="modal-title">Remove this resume?</h2><p>${e(resume.name)} will be removed from your profile. Applications you already sent will keep their own copy.</p><form id="remove-resume-form" data-id="${id}"><p class="error" role="alert"></p><div class="form-actions"><button class="btn btn-danger">Remove resume</button><button type="button" class="btn btn-secondary" data-action="close-modal">Keep resume</button></div></form>`,
        );
    } else if (action === "toggle-job" || action === "archive-job") {
      if (user()?.role !== "recruiter") return;
      const job = db.jobs.find(
        (job) => job.id === id && job.ownerId === user()?.id,
      );
      if (!job) return;
      if (action === "archive-job") {
        const restoring = job.status === "Archived";
        job.status = restoring ? "Closed" : "Archived";
        await persist();
        render();
        toast(restoring ? "Posting restored as closed." : "Posting archived.");
        return;
      }
      if (job.status === "Archived") return;
      if (job.status === "Closed" && job.deadline < today()) {
        navigate("edit-job/" + id);
        toast("Update the deadline before reopening this job.");
        return;
      }
      job.status = job.status === "Open" ? "Closed" : "Open";
      await persist();
      render();
      toast("Posting " + job.status.toLowerCase() + ".");
    }
  } catch (error) {
    toast(error.message);
  }
});
document.addEventListener("change", async (event) => {
  const input = event.target;
  if (input.dataset.action === "toggle-checklist") {
    const person = user();
    const job = db.jobs.find((item) => item.id === input.dataset.id);
    const step = input.dataset.step;
    if (
      !person ||
      person.role !== "seeker" ||
      !job ||
      !isOpen(job) ||
      !isPreparationStep(step)
    ) {
      input.checked = false;
      toast("This checklist is only available to job seekers for open jobs.");
      return;
    }
    person.preparationChecklists ||= {};
    const completed = person.preparationChecklists[job.id] || [];
    person.preparationChecklists[job.id] = input.checked
      ? [...new Set([...completed, step])]
      : completed.filter((key) => key !== step);
    try {
      await persist();
      renderDetail(job.id, modal.open && modal.classList.contains("job-detail-modal"));
    } catch (error) {
      toast(error.message);
      renderDetail(job.id, modal.open && modal.classList.contains("job-detail-modal"));
    }
    return;
  }
  if (input.closest("#filters") && input.type === "checkbox") {
    filters[input.name] = [
      ...document.querySelectorAll(
        `#filters input[name="${input.name}"]:checked`,
      ),
    ].map((item) => item.value);
    updateResults();
  }
  if (input.id === "category") {
    filters.category = input.value;
    updateResults();
  }
  if (input.id === "sort") {
    filters.sort = input.value;
    updateResults();
  }
  if (input.id === "application-filter") {
    applicationFilter = input.value;
    renderApplications();
  }
  if (input.id === "candidate-job")
    navigate("candidates" + (input.value ? "/" + input.value : ""));
  if (input.id === "candidate-status") {
    candidateFilters.status = input.value;
    renderCandidates();
  }
  if (input.id === "candidate-date") {
    candidateFilters.date = input.value;
    renderCandidates();
  }
});
window.addEventListener("hashchange", () => {
  render();
  window.scrollTo(0, 0);
  main.focus({ preventScroll: true });
});
refreshData().then(render).catch(error => {
  main.textContent = "Could not load CareerConnect. Check that the server is running and reload the page.";
  toast(error.message);
});
