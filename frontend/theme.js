// Apply the saved theme before the stylesheet loads to avoid a bright flash.
(() => {
  const key = "careerconnect:theme";
  const root = document.documentElement;
  let saved = "light";
  try { saved = localStorage.getItem(key); } catch { /* Storage may be blocked. */ }
  root.dataset.theme = saved === "dark" ? "dark" : "light";
  window.CareerConnectTheme = {
    toggle() {
      const theme = root.dataset.theme === "dark" ? "light" : "dark";
      root.dataset.theme = theme;
      try { localStorage.setItem(key, theme); } catch { /* The current tab can still switch themes. */ }
      return theme;
    },
  };
})();
