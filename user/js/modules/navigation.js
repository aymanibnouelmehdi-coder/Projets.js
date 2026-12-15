
import { t } from "../i18n/i18n.js";

export const USER_VIEWS = Object.freeze([
  "dashboard", "customers", "products", "suppliers", "employees", "orders", "create-order-section",
]);

const viewSet = new Set(USER_VIEWS);
const navigationByDocument = new WeakMap();

export function resolveUserView(target) {
  return viewSet.has(target) ? target : "dashboard";
}

export function activeNavigationView(target) {
  return resolveUserView(target) === "create-order-section" ? "orders" : resolveUserView(target);
}

function getHashTarget(location) {
  return typeof location?.hash === "string" ? location.hash.slice(1) : "";
}

function updateSectionVisibility(document, view) {
  const dashboard = view === "dashboard";
  for (const section of document.querySelectorAll(
    ".welcome-section, .kpi-section, .charts-section, .recent-orders-section, .low-stock-section, .quick-actions-section, .dashboard-data-status",
  )) section.hidden = !dashboard;
  for (const section of document.querySelectorAll("[data-module]")) section.hidden = section.id !== view;
  const title = document.getElementById("page-title");
  if (title) title.textContent = t(({
    dashboard: "Tableau de bord", customers: "Clients", products: "Produits",
    suppliers: "Fournisseurs", employees: "Mon profil employé",
    orders: "Commandes", "create-order-section": "Nouvelle commande",
  })[view] || "Tableau de bord");
  const breadcrumb = document.querySelector('.breadcrumb li[aria-current="page"]');
  if (breadcrumb) breadcrumb.textContent = title?.textContent || "Tableau de bord";
  const active = activeNavigationView(view);
  for (const link of document.querySelectorAll(".sidebar-navigation a")) {
    if (link.getAttribute("href") === `#${active}`) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
}

function focusView(document, view) {
  const headingId = ({
    dashboard: "welcome-title", customers: "customers-title", products: "products-title",
    suppliers: "suppliers-title", employees: "employees-title", orders: "orders-title",
    "create-order-section": "create-order-title",
  })[view];
  const heading = document.getElementById(headingId);
  if (!heading) return;
  if (!heading.hasAttribute?.("tabindex")) heading.setAttribute?.("tabindex", "-1");
  heading.focus?.({ preventScroll: true });
}

export function initializeUserNavigation(documentRef = document, windowRef = window) {
  const existing = navigationByDocument.get(documentRef);
  if (existing) return existing;

  let currentView = null;
  const sidebar = documentRef.querySelector(".user-sidebar");
  const toggle = documentRef.getElementById("mobile-navigation-toggle");
  const nav = documentRef.getElementById("sidebar-navigation");

  function setMobileOpen(open, { restoreFocus = false } = {}) {
    const isOpen = Boolean(open);
    if (nav) nav.dataset.mobileOpen = String(isOpen);
    if (toggle) {
      toggle.setAttribute("aria-expanded", String(isOpen));
      toggle.setAttribute("aria-label", t(isOpen ? "Fermer le menu de navigation" : "Ouvrir le menu de navigation"));
    }
    if (restoreFocus) toggle?.focus?.();
  }

  function show(target, { history = false, replace = false, focus = true } = {}) {
    const view = resolveUserView(target);
    const hash = `#${view}`;
    if (history && windowRef.location?.hash !== hash) {
      if (replace) windowRef.history?.replaceState?.(null, "", hash);
      else windowRef.history?.pushState?.(null, "", hash);
    }
    if (currentView !== view) {
      documentRef.getElementById("record-details-dialog")?.close?.();
      currentView = view;
      updateSectionVisibility(documentRef, view);
      if (focus) focusView(documentRef, view);
    } else {
      updateSectionVisibility(documentRef, view);
    }
    setMobileOpen(false);
    documentRef.querySelector(".user-main")?.scrollIntoView?.({ block: "start" });
    return view;
  }

  function handleClick(event) {
    const target = event.target;
    const mobileToggle = target.closest?.("#mobile-navigation-toggle");
    if (mobileToggle) {
      event.preventDefault();
      setMobileOpen(toggle?.getAttribute("aria-expanded") !== "true");
      return;
    }
    const link = target.closest?.("a[href^='#']");
    if (link) {
      event.preventDefault();
      show(getHashTarget({ hash: link.getAttribute("href") }), { history: true });
      return;
    }
    const action = target.closest?.("[data-action]")?.dataset?.action;
    if (action === "open-create-order") {
      event.preventDefault();
      show("create-order-section", { history: true });
    } else if (action === "back-to-orders" || action === "cancel-create-order") {
      event.preventDefault();
      show("orders", { history: true });
    }
    if (nav?.dataset?.mobileOpen === "true" && !sidebar?.contains?.(target)) setMobileOpen(false);
  }

  function syncFromLocation() {
    const raw = getHashTarget(windowRef.location);
    const view = resolveUserView(raw);
    if (raw === view && currentView === view) return;
    show(view, {
      history: Boolean(raw && raw !== view),
      replace: Boolean(raw && raw !== view),
      focus: true,
    });
  }

  function handleKeydown(event) {
    if (event.key === "Escape" && nav?.dataset?.mobileOpen === "true") setMobileOpen(false, { restoreFocus: true });
  }

  documentRef.addEventListener("click", handleClick);
  windowRef.addEventListener("popstate", syncFromLocation);
  windowRef.addEventListener("hashchange", syncFromLocation);
  windowRef.addEventListener("bizflow:language-changed", () => updateSectionVisibility(documentRef, currentView || "dashboard"));
  windowRef.addEventListener("keydown", handleKeydown);
  sidebar?.addEventListener?.("click", (event) => {
    if (event.target.closest?.(".sidebar-navigation a")) setMobileOpen(false);
  });

  const initial = getHashTarget(windowRef.location);
  const initialView = resolveUserView(initial);
  show(initialView, { focus: false });
  if (initial !== initialView && windowRef.history?.replaceState) {
    windowRef.history.replaceState(null, "", `#${initialView}`);
  }

  const controller = Object.freeze({ show, syncFromLocation, setMobileOpen, currentView: () => currentView });
  navigationByDocument.set(documentRef, controller);
  return controller;
}
