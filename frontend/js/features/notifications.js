window.createCareerConnectNotifications = (() => {
  function createNotifications({ user, shell, requestData, acceptState, getJobs, e, applicationStatusSections }) {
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
                ${n.jobId ? `<p class="notification-job-title"><a href="#job/${e(n.jobId)}">${e(getJobs().find(job => job.id === n.jobId)?.title || "View job")}</a>${!n.readAt ? '<span class="application-update-dot" role="img" aria-label="Unread job update"></span>' : ""}</p>` : ""}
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

    function startNotificationListeners() {
      // Keep submenu history separate from the bell and scoped to the account.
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
      document.addEventListener("click", event => {
        if (event.target.closest("#notification-bell")) updateNotificationBell([]);
      });
      window.addEventListener("focus", refreshNotificationBell);
      setInterval(() => {
        if (!document.hidden) refreshNotificationBell();
      }, 15000);
    }

    return { renderNotifications, startNotificationListeners, notificationHistoryKey, seenNotifications, updateNotificationBell, acknowledgeNotificationBell, refreshNotificationBell };
  }

  return createNotifications;
})();
