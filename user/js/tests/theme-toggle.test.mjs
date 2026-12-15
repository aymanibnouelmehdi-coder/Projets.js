import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { initializeI18n } from "../i18n/i18n.js";
import { translations } from "../i18n/translations.js";
import { initializeThemeToggle } from "../modules/theme-toggle.js";

function makeEnvironment(initialTheme = null, language = "fr") {
  const listeners = new Map();
  const windowListeners = new Map();
  const values = new Map();
  if (initialTheme) values.set("bizflow_user_theme", initialTheme);
  values.set("bizflow_language", language);
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
  };
  const button = {
    attributes: {},
    setAttribute(name, value) { this.attributes[name] = value; },
    addEventListener(name, handler) { listeners.set(name, handler); },
  };
  const selector = {
    value: language,
    addEventListener(name, handler) { this[`on${name}`] = handler; },
  };
  const documentRef = {
    documentElement: { dataset: {}, lang: "fr", dir: "ltr" },
    body: {},
    getElementById(id) { return id === "theme-toggle" ? button : id === "workspace-language" ? selector : null; },
    createTreeWalker() { return { nextNode: () => false }; },
    querySelectorAll() { return []; },
  };
  const windowRef = {
    localStorage: storage,
    addEventListener(name, handler) { windowListeners.set(name, handler); },
    dispatchEvent(event) { windowListeners.get(event.type)?.(event); },
  };
  return { documentRef, windowRef, button, selector, listeners, values };
}

const env = makeEnvironment();
initializeI18n(env.documentRef, env.windowRef);
const controller = initializeThemeToggle(env.documentRef, env.windowRef);
assert.equal(controller.currentTheme(), "light", "light is the default without a saved preference");
assert.equal(env.documentRef.documentElement.dataset.theme, undefined, "default light theme leaves the existing CSS cascade intact");
assert.equal(env.button.attributes["aria-label"], "Activer le mode sombre");
assert.equal(env.button.attributes["aria-pressed"], "false");

env.listeners.get("click")();
assert.equal(controller.currentTheme(), "dark");
assert.equal(env.documentRef.documentElement.dataset.theme, "dark");
assert.equal(env.values.get("bizflow_user_theme"), "dark", "dark preference persists");
assert.equal(env.button.attributes["aria-label"], "Activer le mode clair");
assert.equal(env.button.attributes["aria-pressed"], "true");

const refreshed = makeEnvironment(env.values.get("bizflow_user_theme"));
initializeI18n(refreshed.documentRef, refreshed.windowRef);
assert.equal(initializeThemeToggle(refreshed.documentRef, refreshed.windowRef).currentTheme(), "dark", "saved preference restores after reload or reconnection");
assert.equal(refreshed.documentRef.documentElement.dataset.theme, "dark");

env.selector.value = "en";
env.selector.onchange();
assert.equal(env.button.attributes["aria-label"], "Enable light mode", "accessible label updates when language changes after render");
env.selector.value = "ar";
env.selector.onchange();
assert.equal(env.documentRef.documentElement.dir, "rtl");
assert.equal(env.button.attributes["aria-label"], "تفعيل الوضع الفاتح");

env.listeners.get("click")();
assert.equal(controller.currentTheme(), "light");
assert.equal(env.values.get("bizflow_user_theme"), "light");

for (const language of ["fr", "en", "ar"]) {
  assert.ok(translations[language]["Activer le mode sombre"]);
  assert.ok(translations[language]["Activer le mode clair"]);
}

const html = await readFile(new URL("../../user.html", import.meta.url), "utf8");
assert.ok(html.indexOf("bizflow_user_theme") < html.indexOf("variables.css"), "saved theme is applied before stylesheets to avoid a light flash");
assert.ok(html.indexOf('id="workspace-language"') < html.indexOf('id="theme-toggle"'), "theme button follows the language selector in the header");

console.info("[BizFlow] Theme preference, persistence, accessibility, i18n, RTL, and early theme application passed.");
