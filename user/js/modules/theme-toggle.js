import { t } from "../i18n/i18n.js";

const STORAGE_KEY = "bizflow_user_theme";
const initializedDocuments = new WeakMap();

function readPreference(windowRef) {
  try {
    return windowRef.localStorage.getItem(STORAGE_KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

export function initializeThemeToggle(documentRef = document, windowRef = window) {
  const existing = initializedDocuments.get(documentRef);
  if (existing) return existing;

  const root = documentRef.documentElement;
  const button = documentRef.getElementById("theme-toggle");
  let theme = readPreference(windowRef);

  function renderButton() {
    if (!button) return;
    const label = t(theme === "dark" ? "Activer le mode clair" : "Activer le mode sombre");
    button.setAttribute("aria-label", label);
    button.setAttribute("title", label);
    button.setAttribute("aria-pressed", String(theme === "dark"));
  }

  function setTheme(nextTheme, persist = false) {
    theme = nextTheme === "dark" ? "dark" : "light";
    if (theme === "dark") root.dataset.theme = "dark";
    else delete root.dataset.theme;
    if (persist) {
      try { windowRef.localStorage.setItem(STORAGE_KEY, theme); } catch { /* Keep the current theme for this session. */ }
    }
    renderButton();
  }

  setTheme(theme);
  button?.addEventListener("click", () => setTheme(theme === "dark" ? "light" : "dark", true));
  windowRef.addEventListener("bizflow:language-changed", renderButton);

  const controller = { currentTheme: () => theme, setTheme };
  initializedDocuments.set(documentRef, controller);
  return controller;
}
