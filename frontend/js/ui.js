window.CareerConnectUi = (() => {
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

  const day = 86400000;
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

  return { icon, themeButton, e, toast, date, posted, salary, badge, logo, empty };
})();
