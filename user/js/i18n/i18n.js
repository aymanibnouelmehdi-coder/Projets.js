import { translations } from "./translations.js";

const STORAGE_KEY = "bizflow_language";
let language = "fr";
const boundDocuments = new WeakSet();
const numberFormats = new Map();
const dateFormats = new Map();
const currencyFormats = new Map();
const originalText = new WeakMap();
const originalAttributes = new WeakMap();
const staticContentByDocument = new WeakMap();

export function getLanguage() { return language; }
export function getLocale() { return ({ fr: "fr-MA", en: "en-MA", ar: "ar-MA-u-nu-arab" })[language] || "fr-MA"; }
export function t(key, values = {}) {
  let resolvedKey = key;
  let resolvedValues = values;
  if (!Object.hasOwn(translations.fr, resolvedKey) && typeof key === "string") {
    let match = key.match(/^Stock insuffisant pour (.+)\.$/);
    if (match) { resolvedKey = "Stock insuffisant pour {name}."; resolvedValues = { name: match[1] }; }
    match = key.match(/^Produit introuvable: (.+)\.$/);
    if (match) { resolvedKey = "Produit introuvable: {productId}."; resolvedValues = { productId: match[1] }; }
    match = key.match(/^Cette action n'est pas autorisée pour l'entité (.+)\.$/);
    if (match) { resolvedKey = "Cette action n’est pas autorisée pour l’entité {entityName}."; resolvedValues = { entityName: localizedEntity(match[1]) }; }
    match = key.match(/^Cette action n'est pas autorisée pour cette ressource (.+)\.$/);
    if (match) { resolvedKey = "Cette action n’est pas autorisée pour cette ressource {entityName}."; resolvedValues = { entityName: localizedEntity(match[1]) }; }
    match = key.match(/^Entité inconnue: (.+)\.$/);
    if (match) { resolvedKey = "Entité inconnue: {entityName}."; resolvedValues = { entityName: match[1] }; }
  }
  let result = translations[language]?.[resolvedKey] ?? translations.fr[resolvedKey] ?? resolvedKey;
  for (const [name, value] of Object.entries(resolvedValues)) result = result.replaceAll(`{${name}}`, String(value));
  return result;
}
function localizedEntity(entity) {
  const normalized = String(entity).toLowerCase();
  const labels = { customers: "Clients", customer: "Client", products: "Produits", product: "Produit", suppliers: "Fournisseurs", supplier: "Fournisseur", employees: "Employés", employee: "Employé", orders: "Commandes", order: "Commande" };
  return labels[normalized] ? t(labels[normalized]) : entity;
}
export function formatNumber(value, options = {}) {
  const key = JSON.stringify([getLocale(), options]);
  if (!numberFormats.has(key)) numberFormats.set(key, new Intl.NumberFormat(getLocale(), options));
  return numberFormats.get(key).format(value);
}
export function formatCurrency(value, currency = "MAD", options = {}) {
  const key = JSON.stringify([getLocale(), currency, options]);
  if (!currencyFormats.has(key)) currencyFormats.set(key, new Intl.NumberFormat(getLocale(), { style: "currency", currency, ...options }));
  return currencyFormats.get(key).format(value);
}
export function formatDate(value, options = { year: "numeric", month: "short", day: "numeric" }) {
  const key = JSON.stringify([getLocale(), options]);
  if (!dateFormats.has(key)) dateFormats.set(key, new Intl.DateTimeFormat(getLocale(), options));
  return dateFormats.get(key).format(value);
}

function translateStaticDocument(documentRef) {
  let staticContent = staticContentByDocument.get(documentRef);
  if (!staticContent) {
    const textNodes = [];
    const walker = documentRef.createTreeWalker(documentRef.body, 4);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const source = node.nodeValue.trim();
      if (!source || !Object.hasOwn(translations.fr, source)) continue;
      const position = node.nodeValue.indexOf(source);
      const entry = { source, prefix: node.nodeValue.slice(0, position), suffix: node.nodeValue.slice(position + source.length) };
      originalText.set(node, entry);
      textNodes.push([node, entry]);
    }
    const attributes = [];
    for (const element of documentRef.querySelectorAll("[placeholder], [aria-label], title")) {
      for (const attr of ["placeholder", "aria-label", "title"]) {
        const source = element.getAttribute(attr);
        if (source && Object.hasOwn(translations.fr, source)) attributes.push([element, attr, source]);
      }
    }
    staticContent = { textNodes, attributes };
    staticContentByDocument.set(documentRef, staticContent);
  }
  for (const [node, entry] of staticContent.textNodes) node.nodeValue = `${entry.prefix}${t(entry.source)}${entry.suffix}`;
  for (const [element, attr, source] of staticContent.attributes) {
    originalAttributes.set(element, { ...(originalAttributes.get(element) || {}), [attr]: source });
    element.setAttribute(attr, t(source));
  }
}

export function initializeI18n(documentRef = document, windowRef = window) {
  if (boundDocuments.has(documentRef)) return language;
  boundDocuments.add(documentRef);
  let saved = "fr";
  try { saved = windowRef.localStorage.getItem(STORAGE_KEY) || "fr"; } catch { /* storage may be unavailable */ }
  language = Object.hasOwn(translations, saved) ? saved : "fr";
  const selector = documentRef.getElementById("workspace-language");

  function apply(nextLanguage, persist = false) {
    language = Object.hasOwn(translations, nextLanguage) ? nextLanguage : "fr";
    documentRef.documentElement.lang = language;
    documentRef.documentElement.dir = language === "ar" ? "rtl" : "ltr";
    if (selector) selector.value = language;
    translateStaticDocument(documentRef);
    if (persist) {
      try { windowRef.localStorage.setItem(STORAGE_KEY, language); } catch { /* session still works without persistence */ }
    }
    windowRef.dispatchEvent(new CustomEvent("bizflow:language-changed", { detail: { language } }));
    windowRef.dispatchEvent(new CustomEvent("bizflow:data-changed", { detail: { reason: "language-change" } }));
  }

  selector?.addEventListener("change", () => apply(selector.value, true));
  apply(language);
  return language;
}
