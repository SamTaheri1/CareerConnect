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
const icons = {
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  moon: '<path d="M20.5 13.5A9 9 0 0 1 10.5 3.5a9 9 0 1 0 10 10Z"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  pin: '<path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  briefcase:
    '<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V3h8v4M3 12c6 4 12 4 18 0M12 12v4"/>',
  bookmark: '<path d="M6 3h12v18l-6-4-6 4Z"/>',
  arrow: '<path d="M5 12h14m-5-5 5 5-5 5"/>',
  back: '<path d="M19 12H5m5-5-5 5 5 5"/>',
  filter:
    '<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="2" fill="white"/><circle cx="15" cy="17" r="2" fill="white"/>',
  file: '<path d="M14 3H5v18h14V8Z M14 3v5h5 M8 13h8 M8 17h6"/>',
};
function icon(name) {
  return `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${icons[name] || icons.briefcase}</svg>`;
}
function themeButton() {
  const dark = document.documentElement.dataset.theme === "dark";
  const label = dark ? "Switch to light mode" : "Switch to dark mode";
  return `<button type="button" class="theme-toggle" data-action="toggle-theme" aria-label="${label}" title="${label}">${icon(dark ? "sun" : "moon")}</button>`;
}
function e(value = "") {
  return String(value).replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
      char
      ],
  );
}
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

function toast(message) {
  const element = document.querySelector("#toast");
  element.textContent = message;
  element.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => element.classList.remove("show"), 4500);
}
function date(value) {
  return new Date(
    value.length === 10 ? `${value}T12:00:00` : value,
  ).toLocaleDateString("en-CA", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}
function today() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}
function isOpen(job) {
  return job.status === "Open" && job.deadline >= today();
}
function posted(value) {
  const days = Math.max(0, Math.floor((Date.now() - new Date(value)) / day));
  return days === 0
    ? "Posted today"
    : `Posted ${days} day${days === 1 ? "" : "s"} ago`;
}
function salary(job) {
  return `$${Number(job.min).toLocaleString("en-CA")} – $${Number(job.max).toLocaleString("en-CA")}`;
}
function badge(status) {
  return `<span class="status ${e(status.toLowerCase().replace(/\s+/g, "-"))}">${e(status)}</span>`;
}
function logo(job) {
  return `<span class="company-logo ${["peach", "purple", "pink", "blue", "green", "yellow"].includes(job.color) ? job.color : "green"}" aria-hidden="true">${e(job.initials)}</span>`;
}
function empty(title, message, action = "") {
  return `<div class="empty">${icon("briefcase")}<h3>${title}</h3><p>${message}</p>${action}</div>`;
}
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
let filters = {
  query: "",
  location: "",
  types: [],
  arrangements: [],
  levels: [],
  category: "",
  sort: "newest",
};
let applicationFilter = "All";
let applicationDateRange = { start: "", end: "" };
let applicationChart = "bar";
let candidateFilters = { status: "All", date: "" };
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

async function renderNotifications() {
  const accountId = user()?.id;

  shell('<p role="status">Loading notifications...</p>');

  try {
    const apiBasePath =
      window.CareerConnectConfig?.apiBasePath || "/api";

    const response = await fetch(
      apiBasePath + "/notifications",
      {
        credentials: "same-origin",
        cache: "no-store"
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        data.message || "Could not load notifications."
      );
    }

    const state = await requestData("/state");

    if (
      location.hash !== "#notifications" ||
      user()?.id !== accountId
    ) {
      return;
    }

    if (state?.sessionId === accountId) acceptState(state);
    const items = data.notifications || [];
    acknowledgeNotificationBell(accountId, items);
    const isRecruiter = user()?.role === "recruiter";

    shell(`
      <div class="page-title">
        <div>
          <div class="eyebrow">Stay informed</div>
          <h1>Notifications</h1>
          <p>
            ${isRecruiter
        ? "New applications to your job postings."
        : "View your applications by their current status."}
          </p>
        </div>
      </div>

      ${isRecruiter ? `<section class="panel" style="padding:24px">
        ${items.length
        ? items.map(n => `
            <article class="application"
                     style="margin-bottom:12px">

              <div class="grow">
                <h3>${e(n.title)}</h3>
                ${n.jobId ? `<p class="notification-job-title"><a href="#job/${e(n.jobId)}">${e(db.jobs.find(job => job.id === n.jobId)?.title || "View job")}</a>${!n.readAt ? '<span class="application-update-dot" role="img" aria-label="Unread job update"></span>' : ""}</p>` : ""}
                <p>${e(n.message)}</p>

                <p class="small muted">
                  ${e(new Date(n.createdAt).toLocaleString())}
                </p>

                ${isRecruiter &&
            n.kind === "new_application" &&
            n.applicationId
            ? `
                      <button
                        type="button"
                        class="btn btn-secondary"
                        data-action="view-notification-application"
                        data-id="${e(n.applicationId)}"
                        style="margin-top:12px">
                        View application
                      </button>
                    `
            : ""}
              </div>

              ${n.readAt
            ? '<span class="small muted">Read</span>'
            : `
                  <button
                    type="button"
                    class="btn btn-secondary"
                    data-action="read-notification"
                    data-id="${e(n.id)}">
                    Mark read
                  </button>
                `}
            </article>
          `).join("")
        : "<p>No notifications yet.</p>"}
      </section>` : applicationStatusSections(items)}
    `);

  } catch (error) {
    if (location.hash === "#notifications") {
      shell(`
        <div class="panel" style="padding:24px">
          <h2>Could not load notifications</h2>
          <p>${e(error.message)}</p>
        </div>
      `);
    }
  }
}

const seenNotificationIds = new Map();

// Opening the notifications page clears the bell, but each submenu stays marked
// until it is opened. Keep that history separate and scoped to the account.
document.addEventListener("toggle", event => {
  const section = event.target;
  if (!section.matches?.("details[data-application-updates]") || !section.open
      || section.dataset.accountId !== user()?.id) return;
  const key = section.dataset.accountId + ":application-submenus";
  const seen = seenNotifications(key);
  for (const id of JSON.parse(section.dataset.applicationUpdates)) seen.add(id);
  try {
    localStorage.setItem(notificationHistoryKey(key), JSON.stringify([...seen]));
  } catch { /* Retain the in-memory history if storage is unavailable. */ }
  section.querySelector("summary > .application-update-dot")?.remove();
}, true);

function notificationHistoryKey(accountId) {
  return "careerconnect:seen-notifications:" + accountId;
}

function seenNotifications(accountId) {
  if (!seenNotificationIds.has(accountId)) {
    let ids = [];
    try {
      const saved = JSON.parse(localStorage.getItem(notificationHistoryKey(accountId)) || "[]");
      if (Array.isArray(saved)) ids = saved;
    } catch {
      // The bell can still remember alerts while the page is open.
    }
    seenNotificationIds.set(accountId, new Set(ids));
  }
  return seenNotificationIds.get(accountId);
}

function acknowledgeNotificationBell(accountId, items) {
  const seen = seenNotifications(accountId);
  for (const item of items) seen.add(item.id);
  try {
    localStorage.setItem(notificationHistoryKey(accountId), JSON.stringify([...seen]));
  } catch {
    // Keep the in-memory history if browser storage is unavailable.
  }
  updateNotificationBell([]);
}

document.addEventListener("click", event => {
  if (event.target.closest("#notification-bell")) updateNotificationBell([]);
});

function updateNotificationBell(items) {
  const bell = document.querySelector("#notification-bell");
  if (!bell) return;
  const seen = seenNotifications(user()?.id);
  const unread = items.some(item => !item.readAt && !seen?.has(item.id));
  bell.querySelector(".notification-dot").hidden = !unread;
  bell.setAttribute("aria-label", unread ? "Notifications, unread alerts" : "Notifications");
}

async function refreshNotificationBell() {
  const accountId = user()?.id;
  if (!accountId || location.hash === "#notifications") return;
  try {
    const { notifications } = await requestData("/notifications");
    if (user()?.id === accountId && location.hash !== "#notifications") updateNotificationBell(notifications);
  } catch {
    // Keep the last known badge if the refresh fails.
  }
}

window.addEventListener("focus", refreshNotificationBell);
setInterval(() => {
  if (!document.hidden) refreshNotificationBell();
}, 15000);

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
function checkGroup(title, key, values) {
  return `<div class="filter-section"><fieldset><legend>${title}</legend>${values.map((value) => `<label class="check"><input type="checkbox" name="${key}" value="${value}" ${filters[key].includes(value) ? "checked" : ""}>${value}<span>${db.jobs.filter((job) => isOpen(job) && job[{ types: "type", arrangements: "arrangement", levels: "level" }[key]] === value).length}</span></label>`).join("")}</fieldset></div>`;
}
function renderJobs() {
  shell(`<section class="intro"><div class="eyebrow">Your next chapter</div><h1>Good work. <em>Great possibilities.</em></h1><p>Find a role that feels right. Take the next step at your own pace.</p></section>
    <form id="search-form" class="search-form"><div class="search-field">${icon("search")}<input name="query" aria-label="Job title, keyword, or company" placeholder="Job title, keyword, or company" value="${e(filters.query)}"></div><div class="search-field">${icon("pin")}<input name="location" aria-label="City or province" placeholder="City or province" value="${e(filters.location)}"></div><button class="btn btn-primary">Search jobs ${icon("arrow")}</button></form>
    <div class="popular">Popular searches: ${["Developer", "Design", "Marketing", "Intern"].map((term) => `<button data-action="popular" data-term="${term}">${term}</button>`).join("")}</div>
    <div class="jobs-layout"><button class="btn btn-secondary filter-toggle" data-action="filters" aria-expanded="false" aria-controls="filters">${icon("filter")} Filters</button><aside id="filters" class="filters" aria-label="Job filters"><div class="filter-heading"><h2>Filters</h2><button data-action="clear-filters">Clear all</button></div>${checkGroup("Job type", "types", ["Full-time", "Part-time", "Internship", "Contract"])}${checkGroup("Workplace", "arrangements", ["On-site", "Hybrid", "Remote"])}${checkGroup("Experience level", "levels", ["Entry level", "Mid level", "Senior level"])}<label>Field of work<select id="category" class="filter-select"><option value="">All fields</option>${["Technology", "Design", "Marketing", "Business", "Other"].map((v) => `<option ${filters.category === v ? "selected" : ""}>${v}</option>`).join("")}</select></label></aside>
    <section aria-label="Job results"><div class="results-heading"><h2 id="results-count" aria-live="polite"></h2><label class="sort-label">Sort by <select id="sort"><option value="newest" ${filters.sort === "newest" ? "selected" : ""}>Newest first</option><option value="salary" ${filters.sort === "salary" ? "selected" : ""}>Highest salary</option><option value="deadline" ${filters.sort === "deadline" ? "selected" : ""}>Closing soon</option></select></label></div><div id="job-results"></div></section>
    <aside class="right-rail"><div class="aside-card feature"><div class="feature-symbol">↗</div><h2>Your next move,<br>all in one place.</h2><p>Keep your resume ready and your applications organized.</p><a class="btn" href="#${user() ? "profile" : "register"}">${user() ? "Update your profile" : "Create your profile"} ${icon("arrow")}</a></div><div class="aside-card"><div class="section-label">A SMALL HEAD START</div><h3>Make your application count.</h3><ul><li>Keep your resume up to date.</li><li>Show work you’re proud of.</li><li>Make each application personal.</li></ul></div></aside></div>`);
  updateResults();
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
function filteredJobs() {
  const query = normalizeJobKeyword(filters.query);
  const place = normalizeText(filters.location);

  return db.jobs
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
function updateResults() {
  const jobs = filteredJobs();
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
  const job = db.jobs.find((item) => item.id === id);
  if (!job)
    return show(
      empty(
        "Job not found",
        "This listing is no longer available.",
        '<a class="btn btn-primary" href="#jobs">Find jobs</a>',
      ),
    );
  const person = user();
  const applied = db.applications.some(
    (app) => app.jobId === id && app.userId === person?.id,
  );
  show(
    `${inModal ? "" : `<a class="back-link" href="#jobs">${icon("back")} Back to jobs</a>`}<div class="detail-layout"><article class="panel detail-copy"><div class="detail-header"><div class="job-top">${logo(job)}<div><strong>${e(job.company)}</strong><div class="posted">${posted(job.createdAt)}</div></div></div><h1 ${inModal ? 'id="modal-title"' : ""}>${e(job.title)}</h1><div class="job-meta"><span>${icon("pin")}${e(job.location)}</span><span>${e(job.arrangement)}</span><span>${e(job.type)}</span></div><div class="tags">${job.tags.map((tag) => `<span class="tag">${e(tag)}</span>`).join("")}</div></div><h2>About the role</h2><p class="application-note">${e(job.description)}</p><h2>What you’ll do</h2><ul>${job.responsibilities.map((item) => `<li>${e(item)}</li>`).join("")}</ul><h2>What you’ll bring</h2><ul>${job.requirements.map((item) => `<li>${e(item)}</li>`).join("")}</ul>${isOpen(job) ? preparationChecklist(job.id) : ""}</article><aside><div class="panel"><h2>At a glance</h2><dl class="facts"><div><dt>Annual salary · CAD</dt><dd>${salary(job)}</dd></div><div><dt>Experience</dt><dd>${e(job.level)}</dd></div><div><dt>Field of work</dt><dd>${e(job.category)}</dd></div><div><dt>Apply by</dt><dd>${date(job.deadline)}</dd></div></dl><div class="form-actions">${person?.role === "recruiter" ? (job.ownerId === person.id ? `<a class="btn btn-primary wide" href="#edit-job/${job.id}">Edit posting</a>` : '<span class="hint">Sign in as a job seeker to apply.</span>') : `<button class="btn btn-primary wide" data-action="apply" data-id="${id}" ${applied || !isOpen(job) ? "disabled" : ""}>${applied ? "Application submitted" : !isOpen(job) ? "Applications closed" : "Apply for this job " + icon("arrow")}</button>`}</div>${person?.role !== "recruiter" ? `<button class="btn btn-text wide" data-action="save" data-id="${id}">${icon("bookmark")}${person?.saved?.includes(id) ? "Remove from saved" : "Save for later"}</button>` : ""}${applied ? '<a href="#applications" class="btn btn-text wide">Track your application</a>' : ""}</div></aside></div>`,
  );
}
function renderAuth(mode) {
  const register = mode === "register";
  shell(
    `<div class="auth-wrap"><a class="back-link" href="#jobs">${icon("back")} Back to jobs</a><section class="panel"><div class="eyebrow">${register ? "A fresh start" : "Good to see you"}</div><h1>${register ? "Create your account" : "Welcome back."}</h1><p>${register ? "Keep your next opportunity within reach." : "Pick up where you left off."}</p><form id="auth-form" data-mode="${mode}">${register ? '<label>Full name<input name="name" autocomplete="name" required maxlength="80" placeholder="Your name"></label>' : ""}<label>Email address<input name="email" type="email" autocomplete="email" required maxlength="120" placeholder="you@example.com"></label><label>Password<input name="password" type="password" autocomplete="${register ? "new-password" : "current-password"}" required ${register ? 'minlength="8"' : ""} maxlength="128" placeholder="${register ? "At least 8 characters" : "Your password"}"></label>${register ? '<p class="form-heading">I’m here to</p><div class="role-options"><label><input type="radio" name="role" value="seeker" checked> Find a job</label><label><input type="radio" name="role" value="recruiter"> Hire people</label></div>' : ""}<p class="error" id="form-error" role="alert"></p><button class="btn btn-primary wide">${register ? "Create account" : "Log in"} ${icon("arrow")}</button></form><p class="auth-switch">${register ? 'Already have an account? <a href="#login">Log in</a>' : 'New to CareerConnect? <a href="#register">Create an account</a>'}</p></section><p class="hint">Your account, profile, and documents are saved on the server. Use a password unique to this site.</p></div>`,
  );
}
async function authenticate(mode, values) {
  let response;
  try {
    const apiBasePath = window.CareerConnectConfig?.apiBasePath || "/api";
    response = await fetch(`${apiBasePath}/${mode}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });
  } catch {
    throw new Error("Cannot reach the server. Start it with node server.js and open http://127.0.0.1:3000.");
  }
  if (!response.headers.get("content-type")?.includes("application/json")) {
    throw new Error("Open the website through the Node server at http://127.0.0.1:3000.");
  }
  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error("The server sent an invalid response. Please try again.");
  }
  if (!response.ok) throw new Error(result.message || "Unable to sign in. Please try again.");
  return result.user;
}
function renderProfile(editing = false) {
  const person = user();
  const profile = person.profile || {};
  const isEditing = editing || !profile.updatedAt;
  let actions = '<button type="button" class="btn btn-primary" data-action="edit-profile">Edit profile</button>';
  if (isEditing) {
    actions = `<button type="submit" class="btn btn-primary">${profile.updatedAt ? "Save changes" : "Save profile"}</button>`;
    if (profile.updatedAt) {
      actions += '<button type="button" class="btn btn-secondary" data-action="cancel-profile-edit">Cancel</button>';
    }
  }
  const field = (label, name, type = "text") =>
    `<label>${label}<input name="${name}" type="${type}" value="${e(profile[name])}" maxlength="${name === "skills" ? 300 : 160}"></label>`;
  shell(
    `<div class="page-title"><div><div class="eyebrow">A little about you</div><h1>My profile</h1><p>Keep your details ready for your next move.</p></div>${badge(person.role === "recruiter" ? "Recruiter" : "Job seeker")}</div><div class="profile-layout"><section class="panel"><h2>Your details</h2><form id="profile-form"><div class="form-grid"><label>Full name<input name="name" required maxlength="80" autocomplete="name" value="${e(person.name)}"></label><label>Email address<input type="email" value="${e(person.email)}" disabled><span class="hint">Your account email</span></label>${field("Location", "location")}${field("Phone number", "phone", "tel")}${field(person.role === "recruiter" ? "Company" : "Professional headline", person.role === "recruiter" ? "company" : "headline")}${field("Website or portfolio", "website", "url")}<label class="full">${person.role === "recruiter" ? "About your company" : "About you"}<textarea name="bio" maxlength="2000" placeholder="${person.role === "recruiter" ? "Tell candidates about your team." : "A short introduction to your background and interests."}">${e(profile.bio)}</textarea></label>${person.role === "seeker" ? `<label class="full">Skills<input name="skills" value="${e(profile.skills)}" maxlength="300" placeholder="JavaScript, communication, project management"><span class="hint">Separate skills with commas.</span></label>` : ""}</div><p id="form-error" class="error" role="alert"></p><div class="form-actions">${actions}<span class="hint">${profile.updatedAt ? "Last updated " + date(profile.updatedAt) : "Your profile hasn’t been saved yet."}</span></div></form></section><aside>${person.role === "seeker" ? `<section class="panel"><h2>My resumes</h2><p class="small">Choose the right resume for each application.</p><div>${(person.resumes || []).map((resume) => `<div class="resume-item">${icon("file")} <strong>${e(resume.name)}</strong><div class="hint">${Math.ceil(resume.size / 1024)} KB · ${date(resume.createdAt)}</div><div class="resume-actions"><button type="button" data-action="preview-resume" data-id="${resume.id}">Preview</button><button type="button" data-action="download-resume" data-id="${resume.id}">Download</button><button type="button" data-action="replace-resume" data-id="${resume.id}">Replace</button><button type="button" data-action="delete-resume" data-id="${resume.id}">Remove</button></div></div>`).join("") || '<p class="small">No resumes uploaded yet.</p>'}</div><form id="resume-form" class="upload"><label for="resume-file">Upload a resume</label><input type="file" id="resume-file" name="resume" accept=".pdf,.doc,.docx" required><div class="hint">PDF, DOC, or DOCX. Up to 5 MB.<br>Use PDF for in-page preview.<br>Maximum 5 resumes.</div><p class="error" id="resume-error" role="alert"></p><button class="btn btn-secondary wide" type="submit">Upload resume</button></form></section>` : '<section class="panel"><h2>Ready to hire?</h2><p class="small">Give candidates a clear picture of the role and your team.</p><a href="#new-job" class="btn btn-primary wide">Post a job</a></section>'}</aside></div>`,
  );
  const form = document.querySelector("#profile-form");
  form.dataset.editing = String(isEditing);
  for (const field of form.querySelectorAll("input[name], textarea[name]")) {
    field.readOnly = !isEditing;
  }
}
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
function renderPostings() {
  const jobs = db.jobs
    .filter((job) => job.ownerId === user().id)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  shell(
    `<div class="page-title"><div><div class="eyebrow">Build your team</div><h1>My job postings</h1><p>Give good people a place to do good work.</p></div><a href="#new-job" class="btn btn-primary">+ Post a job</a></div>${jobs.map((job) => `<article class="job-card recruiter-job" data-job-card="${e(job.id)}" tabindex="0" aria-label="View details for ${e(job.title)}"><div class="job-top">${logo(job)}<div class="grow"><h3><a href="#job/${job.id}">${e(job.title)}</a></h3><p>${e(job.company)} · ${e(job.location)} · ${e(job.type)}</p></div></div><div class="card-bottom"><div class="inline-actions">${badge(job.status === "Archived" ? "Archived" : isOpen(job) ? "Open" : "Closed")}<span class="small muted">${db.applications.filter((app) => app.jobId === job.id).length} applicants · Closes ${date(job.deadline)}</span></div><div class="inline-actions"><a class="btn btn-text" href="#candidates/${job.id}">View applicants</a><a class="btn btn-secondary" href="#edit-job/${job.id}">Edit</a>${job.status === "Archived" ? "" : `<button class="btn btn-secondary" data-action="toggle-job" data-id="${job.id}">${job.status === "Open" ? "Close" : "Reopen"}</button>`}<button class="btn btn-secondary" data-action="archive-job" data-id="${job.id}">${job.status === "Archived" ? "Restore" : "Archive"}</button></div></div></article>`).join("") || empty("Your first hire starts here", "Post a role with the details candidates need to apply.", '<a href="#new-job" class="btn btn-primary">Create a job posting</a>')}`,
  );
}
function selectField(label, name, options, value) {
  return `<label>${label}<select name="${name}" required>${options.map((option) => `<option ${value === option ? "selected" : ""}>${option}</option>`).join("")}</select></label>`;
}
function renderJobForm(id) {
  const existing = id
    ? db.jobs.find((job) => job.id === id && job.ownerId === user().id)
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
  const selectedId = location.hash.split("/")[1] || "";
  const jobs = db.jobs.filter((job) => job.ownerId === user().id);
  const apps = filterRecruiterApplications(
    db.applications,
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
let resumePreviewUrl = null;
function clearResumePreview() {
  modal.querySelector(".resume-preview-frame")?.remove();
  if (resumePreviewUrl) URL.revokeObjectURL(resumePreviewUrl);
  resumePreviewUrl = null;
  modal.classList.remove("resume-preview-modal");
}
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
function openModal(content) {
  modal.classList.remove("saved-advice-modal", "submitted-application-modal", "job-detail-modal");
  clearResumePreview();
  document.querySelector("#modal-content").innerHTML =
    '<button type="button" class="modal-close" data-action="close-modal" aria-label="Close dialog"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button>' +
    content;
  modal.showModal();
}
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
function reviewModal(id) {
  const app = db.applications.find((app) => app.id === id);
  if (!recruiterOwnsApplication(app, db.jobs, user()?.id)) return;
  const job = db.jobs.find((job) => job.id === app.jobId);
  openModal(
    `<div class="eyebrow">${e(job.title)}</div><h2 id="modal-title">${e(app.name)}</h2><p>${e(app.email)}</p>${app.profile?.headline ? `<h3>${e(app.profile.headline)}</h3>` : ""}${app.profile?.bio ? `<p class="application-note">${e(app.profile.bio)}</p>` : ""}${app.profile?.skills ? `<p class="small">Skills: ${e(app.profile.skills)}</p>` : ""}${app.profile?.location ? `<p class="small">${e(app.profile.location)}</p>` : ""}<button class="btn btn-secondary" data-action="download-application" data-id="${app.id}">${icon("file")} Download resume</button><h3 style="margin-top:24px">Candidate’s note</h3><p class="application-note">${e(app.note || "No note included.")}</p><form id="status-form" data-id="${id}">${selectField("Application status", "status", statuses, app.status)}<label>Message to applicant <span class="hint">(optional)</span><textarea name="recruiterMessage" maxlength="2000" rows="4" placeholder="Share an update or explain the next steps."></textarea><span class="hint">This message will be visible to the applicant.</span></label>${recruiterMessages(app)}<div class="history">${app.history.map((item) => `${e(item.status)} · ${date(item.date)}`).join("<br>")}</div><p id="form-error" class="error" role="alert"></p><div class="form-actions"><button class="btn btn-primary">Update status</button><button type="button" class="btn btn-secondary" data-action="close-modal">Close</button></div></form>`,
  );
}
// Resume bytes and application copies are stored in SQLite on the server.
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
function activateJobCard(event) {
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
document.addEventListener("click", activateJobCard);
document.addEventListener("keydown", activateJobCard);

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

  if (action === "open-saved-feedback" || action === "unsave-feedback") {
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
  if (action === "unsave-advice") {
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
    return;
  }
  if (action === "open-saved-advice") {
    if (user()?.role !== "seeker") return;
    const entry = readSavedAdvice(savedApplicationAdviceKey()).find(item => item.applicationId === id);
    if (!entry) return;
    openModal(`<p class="eyebrow">Saved advice</p><h2 id="modal-title">${e(entry.title)}</h2>
      <p class="muted">AI suggestions saved${entry.context?.status ? ` for ${e(entry.context.status)}` : ""}. This is a saved snapshot, not a live application update. Review before using.</p>
      <div class="resume-feedback-result">${formatApplicationAdvice(entry.advice)}</div>`);
    modal.classList.add("saved-advice-modal");
    return;
  }
  if (action === "application-advice" || action === "regenerate-application-advice") {
    if (user()?.role !== "seeker" || button.disabled) return;
    const state = aiRequests.get(aiRequestKey(user().id, "advice", id));
    const title = action === "application-advice" ? button.closest(".application").querySelector("h3").textContent : state?.title || "Application";
    openApplicationAdvice(id, title);
    if (state && (state.pending || (action === "application-advice" && !state.error))) {
      restoreAiProgress();
      return;
    }
    await generateAiResult("advice", id, { applicationId: id }, title);
    return;
  }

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
      !preparationSteps.some(([key]) => key === step)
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
