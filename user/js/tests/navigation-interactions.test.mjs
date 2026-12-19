import assert from "node:assert/strict";
import { USER_VIEWS, activeNavigationView, initializeUserNavigation, resolveUserView } from "../modules/navigation.js";
import { initializeSharedInteractions, resetFilterForm } from "../modules/interactions.js";
import { buildOrdersCsv, normalizeOrder, filterOrders } from "../modules/orders.js";

class Node {
  constructor(id = "") { this.id = id; this.attributes = new Map(); this.dataset = {}; this.hidden = false; this.textContent = ""; this.focusCount = 0; this.scrollCount = 0; this.listeners = new Map(); }
  addEventListener(type, listener) { if (!this.listeners.has(type)) this.listeners.set(type, []); this.listeners.get(type).push(listener); }
  getAttribute(name) { return this.attributes.get(name) ?? null; }
  setAttribute(name, value) { this.attributes.set(name, String(value)); }
  removeAttribute(name) { this.attributes.delete(name); }
  hasAttribute(name) { return this.attributes.has(name); }
  focus() { this.focusCount += 1; }
  scrollIntoView() { this.scrollCount += 1; }
  contains(target) { return target === this; }
  close() { this.closeCount = (this.closeCount || 0) + 1; }
}
function clickEvent(target) { return { target, prevented: false, preventDefault() { this.prevented = true; } }; }

assert.deepEqual(USER_VIEWS, ["dashboard", "customers", "products", "suppliers", "employees", "orders", "create-order-section"]);
for (const view of USER_VIEWS) assert.equal(resolveUserView(view), view);
assert.equal(resolveUserView("invalid"), "dashboard");
assert.equal(activeNavigationView("create-order-section"), "orders");

const anchors = ["dashboard", "customers", "products", "suppliers", "employees", "orders"].map((view) => {
  const anchor = new Node();
  anchor.setAttribute("href", "#" + view);
  return anchor;
});
const sections = USER_VIEWS.map((view) => Object.assign(new Node(view), { id: view }));
const dashboardSections = [".welcome-section", ".kpi-section", ".charts-section", ".recent-orders-section", ".low-stock-section", ".quick-actions-section"]
  .map((name) => Object.assign(new Node(name), { id: name }));
const title = new Node("page-title");
const breadcrumb = new Node("breadcrumb");
const main = new Node("main");
const mobileToggle = new Node("mobile-navigation-toggle");
mobileToggle.setAttribute("aria-expanded", "false");
const sidebar = new Node("sidebar");
const sidebarNavigation = new Node("sidebar-navigation");
const headings = new Map(USER_VIEWS.map((view) => [
  view === "dashboard" ? "welcome-title" : view === "create-order-section" ? "create-order-title" : view + "-title",
  new Node(view),
]));
const documentListeners = new Map();
const windowListeners = new Map();
const dialog = new Node("record-details-dialog");
const documentRef = {
  addEventListener(type, listener) { if (!documentListeners.has(type)) documentListeners.set(type, []); documentListeners.get(type).push(listener); },
  getElementById(id) {
    if (id === "page-title") return title;
    if (id === "mobile-navigation-toggle") return mobileToggle;
    if (id === "sidebar-navigation") return sidebarNavigation;
    if (id === "record-details-dialog") return dialog;
    return headings.get(id) || sections.find((section) => section.id === id) || null;
  },
  querySelector(selector) {
    if (selector === ".user-sidebar") return sidebar;
    if (selector === ".user-main") return main;
    if (selector === '.breadcrumb li[aria-current="page"]') return breadcrumb;
    return null;
  },
  querySelectorAll(selector) {
    if (selector === "[data-module]") return sections;
    if (selector.startsWith(".welcome-section")) return dashboardSections;
    if (selector === ".sidebar-navigation a") return anchors;
    return [];
  },
};
const location = { hash: "" };
const historyCalls = [];
const windowRef = {
  location,
  history: {
    pushState(_state, _title, hash) { location.hash = hash; historyCalls.push(["push", hash]); },
    replaceState(_state, _title, hash) { location.hash = hash; historyCalls.push(["replace", hash]); },
  },
  addEventListener(type, listener) { if (!windowListeners.has(type)) windowListeners.set(type, []); windowListeners.get(type).push(listener); },
};
const navigation = initializeUserNavigation(documentRef, windowRef);
const listenerCounts = {
  document: documentListeners.get("click").length,
  sidebar: sidebar.listeners.get("click").length,
  window: [...windowListeners.values()].reduce((sum, list) => sum + list.length, 0),
};
assert.equal(navigation.currentView(), "dashboard");
assert.equal(location.hash, "#dashboard", "Empty initial hash selects the Dashboard");

const views = ["dashboard", "customers", "products", "suppliers", "employees", "orders"];
const labels = ["Tableau de bord", "Clients", "Produits", "Fournisseurs", "Mon profil employé", "Commandes"];
for (let index = 0; index < views.length; index += 1) {
  const link = anchors[index];
  const event = clickEvent({ closest(selector) { return selector === "a[href^='#']" ? link : null; } });
  documentListeners.get("click")[0](event);
  assert.equal(event.prevented, true);
  assert.equal(navigation.currentView(), views[index]);
  assert.equal(location.hash, "#" + views[index]);
  assert.equal(sections.find((section) => section.id === views[index]).hidden, false);
  assert.equal(link.getAttribute("aria-current"), "page");
  assert.equal(title.textContent, labels[index]);
}

const createAction = { closest(selector) { return selector === "[data-action]" ? { dataset: { action: "open-create-order" } } : null; } };
documentListeners.get("click")[0](clickEvent(createAction));
assert.equal(navigation.currentView(), "create-order-section");
assert.equal(sections.find((section) => section.id === "create-order-section").hidden, false);
assert.equal(anchors[5].getAttribute("aria-current"), "page", "Create order keeps Orders active");
const backLink = new Node();
backLink.setAttribute("href", "#orders");
documentListeners.get("click")[0](clickEvent({ closest(selector) { return selector === "a[href^='#']" ? backLink : null; } }));
assert.equal(navigation.currentView(), "orders", "Back control returns to Orders");

const toggleEvent = clickEvent({ closest(selector) { return selector === "#mobile-navigation-toggle" ? mobileToggle : null; } });
documentListeners.get("click")[0](toggleEvent);
assert.equal(sidebarNavigation.dataset.mobileOpen, "true");
assert.equal(mobileToggle.getAttribute("aria-expanded"), "true");
windowListeners.get("keydown")[0]({ key: "Escape" });
assert.equal(sidebarNavigation.dataset.mobileOpen, "false");
assert.equal(mobileToggle.getAttribute("aria-expanded"), "false");
assert.equal(mobileToggle.focusCount, 1, "Escape restores focus to the menu control");
documentListeners.get("click")[0](clickEvent(toggleEvent.target));
documentListeners.get("click")[0](clickEvent({ closest() { return null; } }));
assert.equal(sidebarNavigation.dataset.mobileOpen, "false", "Clicking outside the mobile navigation closes it");

location.hash = "#unknown";
windowListeners.get("popstate")[0]();
assert.equal(navigation.currentView(), "dashboard", "Invalid history targets safely fall back to Dashboard");
assert.equal(location.hash, "#dashboard");
assert.ok(historyCalls.some(([kind, hash]) => kind === "replace" && hash === "#dashboard"));
dialog.closeCount = 0;
documentListeners.get("click")[0](clickEvent({ closest(selector) { return selector === "a[href^='#']" ? anchors[1] : null; } }));
assert.equal(dialog.closeCount, 1, "Changing modules closes the Dashboard details dialog");

initializeUserNavigation(documentRef, windowRef);
assert.deepEqual({
  document: documentListeners.get("click").length,
  sidebar: sidebar.listeners.get("click").length,
  window: [...windowListeners.values()].reduce((sum, list) => sum + list.length, 0),
}, listenerCounts, "Repeated navigation initialization does not duplicate listeners");

const resetEvents = [];
const search = { type: "search", tagName: "INPUT", value: "query", dispatchEvent(event) { resetEvents.push(event.type); return true; }, focus() { this.focused = true; } };
const select = { tagName: "SELECT", selectedIndex: 2, value: "City", options: [{ value: "" }, { value: "City" }], dispatchEvent(event) { resetEvents.push(event.type); return true; } };
const date = { type: "date", tagName: "INPUT", value: "2026-01-02", dispatchEvent(event) { resetEvents.push(event.type); return true; } };
const form = { querySelectorAll() { return [search, select, date]; } };
assert.equal(resetFilterForm(form), true);
assert.equal(search.value, "");
assert.equal(select.selectedIndex, 0);
assert.equal(select.value, "");
assert.equal(date.value, "");
assert.deepEqual(resetEvents, ["input", "change", "input"]);
assert.equal(search.focused, true);
assert.equal(resetFilterForm(null), false);
const exportRecords = filterOrders([
  normalizeOrder({ id: "OR-1", orderNumber: 'CMD-"1"', customerId: "C-1", date: "2026-04-03", total: 15, status: "pending", paymentStatus: "paid", items: [{ productName: "Écran, 24 pouces" }] }, [{ id: "C-1", name: "École Horizon" }]),
  normalizeOrder({ id: "OR-2", orderNumber: "CMD-2", customerId: "C-2", status: "cancelled" }, []),
], { status: "pending" });
const ordersCsv = buildOrdersCsv(exportRecords);
assert.ok(ordersCsv.startsWith("\uFEFF"), "Order export includes a UTF-8 BOM");
assert.ok(ordersCsv.includes('"CMD-""1"""'), "Order CSV escapes quotation marks");
assert.ok(ordersCsv.includes('"École Horizon"'));
assert.ok(ordersCsv.includes('"Écran, 24 pouces"'));
assert.ok(!ordersCsv.includes("CMD-2"), "Order CSV exports only filtered records across pages");

const interactionListeners = [];
const resetButton = { dataset: { resetFilters: "customers" }, setAttribute(name, value) { this[name] = value; }, isConnected: true, textContent: "Effacer les filtres" };
const interactionDocument = {
  addEventListener(type, listener) { interactionListeners.push([type, listener]); },
  querySelector(selector) { return selector === "#customers .module-filters" ? form : null; },
};
globalThis.window = { setTimeout(callback) { callback(); } };
initializeSharedInteractions(interactionDocument);
initializeSharedInteractions(interactionDocument);
assert.equal(interactionListeners.length, 1, "Shared interactions initialize only once");
const resetClick = clickEvent({ closest(selector) { return selector === "[data-reset-filters]" ? resetButton : null; } });
interactionListeners[0][1](resetClick);
assert.equal(resetButton.dataset.resetState, "");

const dashboardDocumentListeners = new Map();
const dashboardWindowListeners = new Map();
globalThis.document = {
  addEventListener(type, listener) {
    if (!dashboardDocumentListeners.has(type)) dashboardDocumentListeners.set(type, []);
    dashboardDocumentListeners.get(type).push(listener);
  },
  getElementById() { return null; },
  querySelector() { return null; },
  querySelectorAll() { return []; },
};
globalThis.window = {
  location: { hash: "" },
  history: { replaceState() {}, pushState() {} },
  BF: {
    auth: { current: () => ({ role: "user", name: "Utilisateur" }) },
    permissions: { can: () => false },
    storage: { all: () => [] },
  },
  addEventListener(type, listener) {
    if (!dashboardWindowListeners.has(type)) dashboardWindowListeners.set(type, []);
    dashboardWindowListeners.get(type).push(listener);
  },
};
const { initializeDashboard } = await import("../modules/dashboard.js");
initializeDashboard();
const dashboardHandlerCounts = {
  clicks: dashboardDocumentListeners.get("click").length,
  updates: dashboardWindowListeners.get("bizflow:data-changed").length,
};
initializeDashboard();
assert.deepEqual({
  clicks: dashboardDocumentListeners.get("click").length,
  updates: dashboardWindowListeners.get("bizflow:data-changed").length,
}, dashboardHandlerCounts, "Repeated Dashboard initialization does not duplicate event handlers");

console.info("[BizFlow] User navigation, mobile menu, active state, back controls, idempotency, filter resets and order export passed.");
