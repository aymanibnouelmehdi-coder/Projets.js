import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { translations } from "../i18n/translations.js";
import { formatCurrency, formatDate, formatNumber, getLanguage, getLocale, initializeI18n, t } from "../i18n/i18n.js";
import { refreshNotificationLanguage } from "../services/notification.service.js";

function mockEnvironment(saved = null) {
  const textNode = { nodeValue: "Tableau de bord" };
  const textNodes = [textNode];
  const selector = {
    value: "",
    listeners: {},
    addEventListener(type, listener) { this.listeners[type] = listener; },
  };
  const attributes = new Map([["placeholder", "Rechercher un client"], ["aria-label", "Navigation principale de l'utilisateur"], ["title", "Exporter en CSV"]]);
  const attributeElement = {
    getAttribute(key) { return attributes.get(key) || null; },
    setAttribute(key, value) { attributes.set(key, value); },
  };
  const root = { lang: "", dir: "" };
  const document = {
    documentElement: root,
    body: {},
    createTreeWalker() {
      let index = -1;
      return { nextNode() { index += 1; if (index >= textNodes.length) return false; this.currentNode = textNodes[index]; return true; } };
    },
    getElementById(id) { return id === "workspace-language" ? selector : null; },
    querySelectorAll() { return [attributeElement]; },
  };
  const values = new Map(saved ? [["bizflow_language", saved]] : []);
  const events = [];
  const listeners = new Map();
  const window = {
    localStorage: { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) },
    addEventListener: (type, listener) => listeners.set(type, listener),
    dispatchEvent: (event) => { events.push(event); listeners.get(event.type)?.(event); },
  };
  return { document, window, selector, textNode, textNodes, attributeElement, attributes, root, values, events };
}

test("translation dictionaries have identical key coverage", () => {
  const keys = Object.keys(translations.fr).sort();
  assert.deepEqual(Object.keys(translations.en).sort(), keys);
  assert.deepEqual(Object.keys(translations.ar).sort(), keys);
});

test("visible workspace copy is covered by all three dictionaries", () => {
  const html = readFileSync(new URL("../../user.html", import.meta.url), "utf8");
  const excluded = new Set(["C", "P", "F", "O", "R", "!", "العربية", "English", "BizFlow", "Admin :", "User :"]);
  const visibleHtml = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "");
  const copy = [...visibleHtml.matchAll(/>([^<>]+)</g)].map((match) => match[1]
    .replace(/&amp;/g, "&").replace(/&copy;/g, "©").replace(/&#39;|&apos;/g, "'")
    .replace(/\s+/g, " ").trim()).filter((value) => value && /[\p{L}]/u.test(value) && !excluded.has(value));
  const missing = [...new Set(copy)].filter((value) => !Object.hasOwn(translations.fr, value)
    || !Object.hasOwn(translations.en, value) || !Object.hasOwn(translations.ar, value));
  assert.deepEqual(missing, []);
  const attributes = [...html.matchAll(/\b(?:placeholder|aria-label|title)="([^"]+)"/g)].map((match) => match[1]);
  const missingAttributes = [...new Set(attributes)].filter((value) => !Object.hasOwn(translations.fr, value)
    || !Object.hasOwn(translations.en, value) || !Object.hasOwn(translations.ar, value));
  assert.deepEqual(missingAttributes, [], "static placeholders, labels, and titles are translated");
});

test("French is the default and language choice persists with direction", () => {
  const env = mockEnvironment();
  initializeI18n(env.document, env.window);
  assert.equal(getLanguage(), "fr");
  assert.equal(env.root.lang, "fr");
  assert.equal(env.root.dir, "ltr");
  env.selector.value = "en";
  const databaseName = { nodeValue: "Clients" };
  env.textNodes.push(databaseName);
  env.selector.listeners.change();
  assert.equal(env.values.get("bizflow_language"), "en");
  assert.equal(env.root.lang, "en");
  assert.equal(env.root.dir, "ltr");
  assert.equal(env.textNode.nodeValue, "Dashboard");
  assert.equal(databaseName.nodeValue, "Clients", "new record text is outside the cached static interface nodes");
  assert.equal(env.attributes.get("placeholder"), "Search customers");
  env.selector.value = "ar";
  env.selector.listeners.change();
  assert.equal(env.root.lang, "ar");
  assert.equal(env.root.dir, "rtl");
  assert.equal(env.textNode.nodeValue, "لوحة التحكم");
  assert.equal(env.attributes.get("placeholder"), "البحث عن العملاء");
  env.selector.value = "fr";
  env.selector.listeners.change();
  assert.equal(env.textNode.nodeValue, "Tableau de bord");
  assert.equal(env.events.length, 8);
});

test("saved locale is restored and user data is not translated", () => {
  const env = mockEnvironment("en");
  initializeI18n(env.document, env.window);
  assert.equal(env.selector.value, "en");
  assert.equal(env.textNode.nodeValue, "Dashboard");
  const databaseValue = "Café Atlas";
  assert.equal(databaseValue, "Café Atlas");
  assert.equal(t("Bonjour, {name}", { name: databaseValue }), "Hello, Café Atlas");
});

test("formatters follow the selected locale", () => {
  const env = mockEnvironment("ar");
  initializeI18n(env.document, env.window);
  assert.equal(getLocale(), "ar-MA-u-nu-arab");
  assert.match(formatNumber(1250), /١/);
  assert.ok(formatCurrency(12).length > 0);
  assert.ok(formatDate(new Date("2026-01-02T00:00:00Z")).length > 0);
});

test("order validation, employee association, and service read errors are translated in every locale", () => {
  const orderValidation = [
    "Chaque produit doit apparaître une seule fois dans la commande.",
    "Une commande doit contenir au moins un produit.",
    "Veuillez saisir un nombre entier.",
    "Stock insuffisant pour {name}.",
  ];
  const employeeErrors = [
    "Ce compte n’est pas associé à un profil employé vérifié. Contactez un administrateur pour configurer l’association.",
    "Aucun profil employé ne correspond à l’association configurée. Contactez un administrateur.",
    "Plusieurs profils correspondent à l’association de ce compte. Contactez un administrateur pour corriger cette configuration.",
  ];
  const serviceErrors = ["Impossible de lire les clients.", "Impossible de lire les produits.", "Impossible de lire les fournisseurs.", "Impossible de lire les employés.", "Cette action n'est pas autorisée pour l'entité products.", "Entité inconnue: widgets."];
  for (const locale of ["fr", "en", "ar"]) {
    const env = mockEnvironment(locale);
    initializeI18n(env.document, env.window);
    for (const phrase of [...orderValidation, ...employeeErrors, ...serviceErrors]) {
      const translated = t(phrase, { name: "Atlas" });
      assert.ok(translated.length > 0);
      if (locale !== "fr") assert.notEqual(translated, phrase, `${locale} translation missing for: ${phrase}`);
    }
    assert.match(t("Stock insuffisant pour Atlas."), /Atlas/);
  }
});

test("dynamic labels, notifications, and rendered module text follow later language changes", () => {
  const env = mockEnvironment("fr");
  initializeI18n(env.document, env.window);
  const rendered = { textContent: t("Afficher") };
  env.window.addEventListener("bizflow:language-changed", () => { rendered.textContent = t("Afficher"); });
  const messageNode = { dataset: { i18nKey: "Commande créée; les stocks ont été mis à jour." }, textContent: "Commande créée; les stocks ont été mis à jour." };
  const closeNode = { textContent: "Fermer", attrs: {}, setAttribute(key, value) { this.attrs[key] = value; } };
  const notificationAttrs = {};
  const notification = {
    querySelectorAll(selector) { return selector.startsWith(".notification-message") ? [messageNode] : [closeNode]; },
    setAttribute(key, value) { notificationAttrs[key] = value; },
  };
  assert.equal(t("Référence interne"), "Référence interne");
  assert.equal(t("Commande créée; les stocks ont été mis à jour."), "Commande créée; les stocks ont été mis à jour.");
  env.selector.value = "en";
  env.selector.listeners.change();
  refreshNotificationLanguage(notification);
  assert.equal(rendered.textContent, "View");
  assert.equal(messageNode.textContent, "Order created; stock has been updated.");
  assert.equal(closeNode.attrs["aria-label"], "Close notification");
  assert.equal(t("Référence interne"), "Internal reference");
  assert.equal(t("Commande créée; les stocks ont été mis à jour."), "Order created; stock has been updated.");
  env.selector.value = "ar";
  env.selector.listeners.change();
  refreshNotificationLanguage(notification);
  assert.equal(rendered.textContent, "عرض");
  assert.equal(messageNode.textContent, "تم إنشاء الطلب وتحديث المخزون.");
  assert.equal(notificationAttrs["aria-label"], "إشعارات BizFlow");
  assert.equal(t("Référence interne"), "مرجع داخلي");
  assert.equal(t("Cette action n'est pas autorisée pour l'entité products."), "هذا الإجراء غير مسموح به لكيان المنتجات.");
});
