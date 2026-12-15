import { getOrders, createOrder } from "../services/order.service.js";
import { getCustomers } from "../services/customer.service.js";
import { getProducts } from "../services/product.service.js";
import { getCurrentSession } from "../services/auth.service.js";
import { formatCurrency, formatDate, formatNumber, t } from "../i18n/i18n.js";

const PAGE_SIZES = new Set([10, 25, 50]);
const SORT_FIELDS = new Set(["orderNumber", "customer", "employee", "date", "total", "paymentStatus", "status"]);
const money = Object.freeze({ format: (value) => formatCurrency(value, "MAD", { maximumFractionDigits: 2 }) });
const dateFormat = Object.freeze({ format: (value) => formatDate(value, { year: "numeric", month: "short", day: "numeric" }) });
const text = (value) => typeof value === "string" || typeof value === "number" ? String(value).trim() : "";

export function orderDate(order) {
  return order?.orderDate ?? order?.date ?? order?.createdAt ?? "";
}

export function normalizeOrder(order, customers = [], session = null) {
  const customer = customers.find((record) => record?.id === order?.customerId);
  const customerName = customer
    ? [text(customer.firstName), text(customer.lastName)].filter(Boolean).join(" ") || text(customer.name) || text(customer.company) || text(customer.companyName)
    : "";
  const rawDate = orderDate(order);
  const parsed = rawDate ? new Date(rawDate) : null;
  const date = parsed && !Number.isNaN(parsed.getTime()) ? parsed : null;
  const total = typeof order?.total === "number" || (typeof order?.total === "string" && order.total.trim())
    ? Number(order.total) : NaN;
  return {
    source: order,
    id: text(order?.id),
    orderNumber: text(order?.orderNumber) || text(order?.id) || "Commande sans numéro",
    customerId: text(order?.customerId),
    customerName: customerName || "Client indisponible",
    employeeName: session?.employeeId && order?.employeeId === session.employeeId ? "Mon profil" : "—",
    employeeId: session?.employeeId && order?.employeeId === session.employeeId ? session.employeeId : "",
    date, dateKey: date ? date.toISOString().slice(0, 10) : "",
    total: Number.isFinite(total) && total >= 0 ? total : null,
    paymentStatus: text(order?.paymentStatus),
    status: text(order?.status),
    items: Array.isArray(order?.items) ? order.items : [],
  };
}

export function filterOrders(records, { search = "", status = "", paymentStatus = "", dateFrom = "", dateTo = "" } = {}) {
  const query = text(search).toLocaleLowerCase("fr");
  return records.filter((order) => {
    if (status && order.status !== status) return false;
    if (paymentStatus && order.paymentStatus !== paymentStatus) return false;
    if (dateFrom && (!order.dateKey || order.dateKey < dateFrom)) return false;
    if (dateTo && (!order.dateKey || order.dateKey > dateTo)) return false;
    return !query || [order.orderNumber, order.customerName].some((value) => text(value).toLocaleLowerCase("fr").includes(query));
  });
}

export function sortOrders(records, key = "date", direction = "desc") {
  if (!SORT_FIELDS.has(key)) return [...records];
  const sign = direction === "desc" ? -1 : 1;
  const value = (record) => key === "customer" ? record.customerName
    : key === "employee" ? record.employeeName
      : key === "date" ? record.date?.getTime() ?? null
        : key === "total" ? record.total : text(record[key]);
  return records.map((record, index) => ({ record, index, value: value(record) })).sort((a, b) => {
    const blankA = a.value === null || a.value === "";
    const blankB = b.value === null || b.value === "";
    if (blankA !== blankB) return blankA ? 1 : -1;
    if (blankA) return a.index - b.index;
    const compared = typeof a.value === "number" && typeof b.value === "number"
      ? a.value - b.value
      : String(a.value).localeCompare(String(b.value), "fr", { sensitivity: "base", numeric: true });
    return compared ? compared * sign : a.index - b.index;
  }).map(({ record }) => record);
}

export function paginateOrders(records, page = 1, pageSize = 10) {
  const size = PAGE_SIZES.has(Number(pageSize)) ? Number(pageSize) : 10;
  const totalPages = Math.ceil(records.length / size);
  const currentPage = totalPages ? Math.min(Math.max(1, Math.trunc(Number(page) || 1)), totalPages) : 0;
  const start = currentPage ? (currentPage - 1) * size : 0;
  return { records: records.slice(start, start + size), currentPage, totalPages, pageSize: size };
}

export function orderDetailFields(order) {
  const fields = [["N° de commande", order.orderNumber], ["Client", order.customerName],
    ["Date", order.date ? dateFormat.format(order.date) : ""], ["Total", order.total === null ? "" : money.format(order.total)],
    ["Paiement", statusLabel(order.paymentStatus)], ["Statut", statusLabel(order.status)]];
  if (order.employeeName === "Mon profil") fields.push(["Employé", "Mon profil"]);
  return fields.filter(([, value]) => value);
}

export function statusLabel(value) {
  const key = text(value).toLocaleLowerCase("fr");
  return t(({ pending: "En attente", confirmed: "Confirmée", processing: "En traitement", delivered: "Livrée",
    completed: "Terminée", cancelled: "Annulée", paid: "Payée", "partially-paid": "Partiellement payée" })[key] || text(value) || "—");
}

export function canCreateOrders(session = getCurrentSession()) {
  return Boolean(session?.role === "user" && text(session.employeeId));
}

export function calculateDraftLine(product, quantity) {
  const count = Number(quantity);
  const price = Number(product?.price);
  const stock = Number(product?.stock ?? product?.availableStock ?? product?.quantityInStock);
  return {
    valid: Number.isInteger(count) && count > 0 && Number.isFinite(price) && price >= 0
      && (!Number.isFinite(stock) || stock >= count),
    price: Number.isFinite(price) && price >= 0 ? price : null,
    subtotal: Number.isInteger(count) && count > 0 && Number.isFinite(price) && price >= 0 ? count * price : null,
    stock: Number.isFinite(stock) && stock >= 0 ? stock : null,
  };
}

let initialized = false;
let records = [];
let customers = [];
let products = [];
let model = [];
let filteredOrders = [];
let page = 1;
let sortKey = "date";
let sortDirection = "desc";
let selectedOrder = null;
let submitting = false;

function el(id) { return document.getElementById(id); }
function setText(node, value) { if (node) node.textContent = value; }
function selected(id) { return el(id)?.value || ""; }

function setOptions(select, values, emptyLabel, labels = (value) => value) {
  if (!select) return;
  const previous = select.value;
  const options = [new Option(emptyLabel, ""), ...values.map((value) => new Option(labels(value), value))];
  select.replaceChildren(...options);
  if (values.includes(previous)) select.value = previous;
}

function populateFilters() {
  setOptions(el("orders-status"), [...new Set(model.map((order) => order.status).filter(Boolean))].sort(), t("Tous les statuts"), statusLabel);
  setOptions(el("orders-payment-status"), [...new Set(model.map((order) => order.paymentStatus).filter(Boolean))].sort(), t("Tous les paiements"), statusLabel);
  const customerSelect = el("order-customer");
  if (customerSelect) {
    const available = customers.map((customer) => ({ id: text(customer?.id), name: [text(customer?.firstName), text(customer?.lastName)].filter(Boolean).join(" ") || text(customer?.name) || text(customer?.company) || text(customer?.companyName) || text(customer?.id) })).filter((customer) => customer.id);
    const selectedCustomer = customerSelect.value;
    customerSelect.replaceChildren(new Option(t("Sélectionner un client"), ""), ...available.map((customer) => new Option(customer.name, customer.id)));
    customerSelect.value = selectedCustomer;
  }
}

function emptyRow(message) {
  const row = document.createElement("tr"); row.className = "table-placeholder-row";
  const cell = document.createElement("td"); cell.colSpan = 8; cell.textContent = message; row.append(cell); return row;
}

function render() {
  const body = el("orders-table-body"); if (!body) return;
  const filtered = filterOrders(model, { search: selected("orders-search"), status: selected("orders-status"), paymentStatus: selected("orders-payment-status"), dateFrom: selected("orders-date-from"), dateTo: selected("orders-date-to") });
  const sorted = sortOrders(filtered, sortKey, sortDirection);
  filteredOrders = sorted;
  const result = paginateOrders(sorted, page, Number(selected("orders-page-size")) || 10);
  page = result.currentPage || 1;
  setText(el("orders-count"), String(filtered.length));
  setText(el("orders-current-page"), String(result.currentPage || 0));
  setText(el("orders-total-pages"), String(result.totalPages));
  const nav = body.closest(".orders-module")?.querySelector(".pagination");
  if (nav) {
    nav.querySelector(".pagination-previous").disabled = result.currentPage <= 1;
    nav.querySelector(".pagination-next").disabled = !result.totalPages || result.currentPage >= result.totalPages;
  }
  const rows = result.records.map((order) => {
    const row = document.createElement("tr");
    const values = [order.orderNumber, order.customerName, order.employeeName, order.date ? dateFormat.format(order.date) : "—", order.total === null ? "—" : money.format(order.total), statusLabel(order.paymentStatus), statusLabel(order.status)];
    for (const value of values) { const cell = document.createElement("td"); cell.textContent = value; row.append(cell); }
    const actions = document.createElement("td"); const button = document.createElement("button");
    button.type = "button"; button.className = "table-action"; button.dataset.orderView = order.id; button.textContent = t("Afficher");
    button.setAttribute("aria-label", t("Afficher les détails de la commande {orderNumber}", { orderNumber: order.orderNumber })); actions.append(button); row.append(actions); return row;
  });
  body.replaceChildren(...(rows.length ? rows : [emptyRow(t(model.length ? "Aucune commande ne correspond aux critères." : "Aucune commande disponible."))]));
  renderDetail();
}

function renderDetail() {
  const fieldsNode = el("order-detail-fields"); const message = el("order-detail-message");
  const panel = el("order-detail"); if (!fieldsNode || !message || !panel) return;
  const clearButton = el("clear-order-detail");
  fieldsNode.replaceChildren();
  if (!selectedOrder) { panel.classList.add("detail-placeholder"); message.hidden = false; message.textContent = t("Sélectionnez une commande pour afficher ses détails."); fieldsNode.hidden = true; if (clearButton) clearButton.disabled = true; return; }
  panel.classList.remove("detail-placeholder"); message.hidden = true;
  if (clearButton) clearButton.disabled = false;
  const fields = orderDetailFields(selectedOrder);
  for (const item of selectedOrder.items) {
    const name = text(item?.productName) || products.find((product) => product.id === item?.productId)?.name || "Produit indisponible";
    fields.push(["Article", `${name} — ${t("Quantité : {quantity}", { quantity: text(item?.quantity) || "—" })} — ${Number.isFinite(Number(item?.unitPrice)) ? money.format(Number(item.unitPrice)) : t("prix indisponible")}`]);
  }
  for (const [label, value] of fields) { const term = document.createElement("dt"); term.textContent = t(label); const description = document.createElement("dd"); description.textContent = value; fieldsNode.append(term, description); }
  if (text(selectedOrder.source?.notes)) { const term = document.createElement("dt"); term.textContent = t("Notes"); const description = document.createElement("dd"); description.textContent = text(selectedOrder.source.notes); fieldsNode.append(term, description); }
  fieldsNode.hidden = false;
}

function refreshModel() {
  const [ordersResult, customersResult, productsResult] = [getOrders(), getCustomers(), getProducts()];
  if (!ordersResult.success || !customersResult.success || !productsResult.success) {
    const exportButton = el("export-orders"); if (exportButton) exportButton.disabled = true;
    const status = el("orders-data-status"); if (status) status.textContent = t(ordersResult.message || customersResult.message || productsResult.message || "Impossible de charger les commandes.");
    records = []; customers = []; products = []; model = []; render(); return;
  }
  records = ordersResult.records; customers = customersResult.records; products = productsResult.records;
  const exportButton = el("export-orders"); if (exportButton) exportButton.disabled = false;
  model = records.map((order) => normalizeOrder(order, customers, getCurrentSession()));
  if (selectedOrder) selectedOrder = model.find((order) => order.id === selectedOrder.id) || null;
  populateFilters(); render();
  const status = el("orders-data-status"); if (status) status.textContent = t(records.length ? "{count} commande(s) chargée(s)." : "Aucune commande disponible.", { count: records.length });
}

function csvCell(value) {
  return '"' + String(value ?? "").replace(/"/g, '""') + '"';
}

export function buildOrdersCsv(orders) {
  const rows = [
    ["N° de commande", "Client", "Date", "Total", "Paiement", "Statut", "Articles"],
    ...orders.map((order) => [
      order.orderNumber,
      order.customerName,
      order.date ? order.date.toISOString() : "",
      order.total ?? "",
      statusLabel(order.paymentStatus),
      statusLabel(order.status),
      order.items.map((item) => text(item?.productName) || products.find((product) => product.id === item?.productId)?.name || "Produit indisponible")
        .join("; "),
    ]),
  ];
  return "\uFEFF" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
}

function exportFilteredOrders() {
  const blob = new Blob([buildOrdersCsv(filteredOrders)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const today = new Date();
  const date = today.getFullYear() + "-" + String(today.getMonth() + 1).padStart(2, "0") + "-" + String(today.getDate()).padStart(2, "0");
  link.href = url;
  link.download = "commandes-" + date + ".csv";
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

function setupItemForm() {
  const tbody = el("order-items-table-body"); if (!tbody) return;
  const productsSelect = (select) => {
    const selectedValue = select.value;
    select.replaceChildren(new Option(t("Sélectionner un produit"), ""), ...products.map((product) => {
      const option = new Option(`${text(product.name) || text(product.productName) || product.id} — ${formatNumber(Number(product.stock) || 0)} ${t("en stock")}`, product.id);
      return option;
    }));
    select.value = selectedValue;
  };
  const rows = [...tbody.querySelectorAll("[data-order-item-row]")];
  if (!rows.length) addItemRow();
  rows.forEach((row, rowIndex) => {
    const index = rowIndex + 1;
    productsSelect(row.querySelector("select"));
    row.querySelector("select")?.setAttribute("aria-label", t("Produit {index}", { index }));
    row.querySelector("[data-stock]")?.setAttribute("aria-label", t("Stock disponible du produit {index}", { index }));
    row.querySelector("[data-price]")?.setAttribute("aria-label", t("Prix unitaire du produit {index}", { index }));
    row.querySelector('input[type="number"]')?.setAttribute("aria-label", t("Quantité {index}", { index }));
    row.querySelector("[data-subtotal]")?.setAttribute("aria-label", t("Sous-total du produit {index}", { index }));
    row.querySelector("[data-remove-order-item]")?.setAttribute("aria-label", t("Retirer l’article {index}", { index }));
  });
  if (el("order-employee") && getCurrentSession()?.employeeId) el("order-employee").value = getCurrentSession().employeeId;
  const enabled = canCreateOrders();
  const form = el("create-order-form");
  form?.querySelectorAll("input,select,textarea,button").forEach((control) => {
    if (control.id === "cancel-create-order") return;
    if (!enabled) control.disabled = true;
  });
  const hint = el("order-create-availability");
  if (hint) { hint.hidden = enabled; hint.textContent = enabled ? "" : t("La création de commandes est indisponible : votre compte User n'est associé à aucun profil employé. La consultation des commandes reste disponible. Contactez un administrateur pour configurer l'association."); }
  refreshLines();
}

function addItemRow() {
  const tbody = el("order-items-table-body"); if (!tbody) return;
  const index = tbody.querySelectorAll("[data-order-item-row]").length + 1;
  const row = document.createElement("tr"); row.className = "order-item-row"; row.dataset.orderItemRow = "";
  const productCell = document.createElement("td"); const product = document.createElement("select"); product.required = true; product.setAttribute("aria-label", t("Produit {index}", { index })); productCell.append(product);
  const stockCell = document.createElement("td"); const stock = document.createElement("span"); stock.dataset.stock = ""; stock.setAttribute("aria-label", t("Stock disponible du produit {index}", { index })); stock.textContent = "—"; stockCell.append(stock);
  const priceCell = document.createElement("td"); const price = document.createElement("span"); price.dataset.price = ""; price.setAttribute("aria-label", t("Prix unitaire du produit {index}", { index })); price.textContent = "—"; priceCell.append(price);
  const quantityCell = document.createElement("td"); const quantity = document.createElement("input"); quantity.type = "number"; quantity.min = "1"; quantity.step = "1"; quantity.value = "1"; quantity.required = true; quantity.setAttribute("aria-label", t("Quantité {index}", { index })); quantityCell.append(quantity);
  const subtotalCell = document.createElement("td"); const subtotal = document.createElement("span"); subtotal.dataset.subtotal = ""; subtotal.setAttribute("aria-label", t("Sous-total du produit {index}", { index })); subtotal.textContent = "—"; subtotalCell.append(subtotal);
  const actionCell = document.createElement("td"); const remove = document.createElement("button"); remove.type = "button"; remove.className = "remove-order-item"; remove.dataset.removeOrderItem = ""; remove.textContent = t("Retirer"); remove.setAttribute("aria-label", t("Retirer l’article {index}", { index })); actionCell.append(remove);
  row.append(productCell, stockCell, priceCell, quantityCell, subtotalCell, actionCell); tbody.append(row);
  product.replaceChildren(new Option(t("Sélectionner un produit"), ""), ...products.map((item) => new Option(text(item.name) || text(item.productName) || item.id, item.id)));
  if (!canCreateOrders()) row.querySelectorAll("select,input,button").forEach((control) => { control.disabled = true; });
}

function resetDraftForm({ preserveStatus = false } = {}) {
  const form = el("create-order-form");
  const body = el("order-items-table-body");
  form?.reset();
  if (body) body.replaceChildren();
  addItemRow();
  const date = el("order-date");
  if (date) date.value = new Date().toISOString().slice(0, 10);
  const employee = el("order-employee");
  if (employee && getCurrentSession()?.employeeId) employee.value = getCurrentSession().employeeId;
  if (!preserveStatus) setText(el("order-form-status"), "");
  refreshLines();
}

function refreshLines() {
  const tbody = el("order-items-table-body"); if (!tbody) return;
  let total = 0; let complete = true;
  for (const row of tbody.querySelectorAll("[data-order-item-row]")) {
    const id = row.querySelector("select")?.value; const product = products.find((item) => item.id === id);
    const line = calculateDraftLine(product, row.querySelector('input[type="number"]')?.value);
    setText(row.querySelector("[data-stock]"), line.stock === null ? "—" : String(line.stock));
    setText(row.querySelector("[data-price]"), line.price === null ? "—" : money.format(line.price));
    setText(row.querySelector("[data-subtotal]"), line.subtotal === null ? "—" : money.format(line.subtotal));
    if (!product || !line.valid) complete = false; else total += line.subtotal;
  }
  setText(el("order-subtotal"), money.format(total)); setText(el("order-grand-total"), money.format(total));
  const submit = el("create-order-form")?.querySelector('[type="submit"]'); if (submit) submit.disabled = !canCreateOrders() || !complete || submitting;
}

async function submitForm(event) {
  event.preventDefault();
  const form = el("create-order-form"); const status = el("order-form-status");
  if (!canCreateOrders()) { if (status) status.textContent = t("EMPLOYEE_ID_UNAVAILABLE : aucun profil employé n'est associé à ce compte."); return; }
  if (submitting || !form?.reportValidity()) return;
  const items = [...el("order-items-table-body").querySelectorAll("[data-order-item-row]")].map((row) => ({ productId: row.querySelector("select").value, quantity: Number(row.querySelector('input[type="number"]').value) }));
  if (new Set(items.map((item) => item.productId)).size !== items.length) { if (status) status.textContent = t("Chaque produit doit apparaître une seule fois dans la commande."); return; }
  submitting = true; refreshLines(); if (status) status.textContent = t("Enregistrement de la commande…");
  const session = getCurrentSession();
  const result = createOrder({ customerId: selected("order-customer"), employeeId: session.employeeId, orderDate: selected("order-date"), paymentStatus: selected("order-payment-status") || "pending", notes: selected("order-notes"), items });
  submitting = false; refreshLines();
  if (!result.success) { if (status) status.textContent = t(result.message || result.error || "Impossible d'enregistrer la commande."); return; }
  if (status) status.textContent = t("Commande créée; les stocks ont été mis à jour.");
  resetDraftForm({ preserveStatus: true }); refreshModel();
  window.dispatchEvent(new CustomEvent("bizflow:data-changed"));
  document.querySelector('[data-action="back-to-orders"]')?.click();
}

export function initializeOrdersModule() {
  if (initialized) return; initialized = true;
  const today = new Date(); const date = el("order-date"); if (date) date.value = today.toISOString().slice(0, 10);
  document.querySelector(".orders-module .module-filters")?.addEventListener("submit", (event) => event.preventDefault());
  for (const id of ["orders-search", "orders-status", "orders-payment-status", "orders-date-from", "orders-date-to"]) el(id)?.addEventListener("input", () => { page = 1; render(); });
  for (const id of ["orders-status", "orders-payment-status", "orders-date-from", "orders-date-to"]) el(id)?.addEventListener("change", () => { page = 1; render(); });
  el("orders-page-size")?.addEventListener("change", () => { page = 1; render(); });
  document.querySelector(".orders-module .pagination-previous")?.addEventListener("click", () => { page -= 1; render(); });
  document.querySelector(".orders-module .pagination-next")?.addEventListener("click", () => { page += 1; render(); });
  document.querySelector(".orders-table thead")?.addEventListener("click", (event) => {
    const header = event.target.closest("[data-sort]"); if (!header) return;
    const key = header.dataset.sort; sortDirection = sortKey === key && sortDirection === "asc" ? "desc" : "asc"; sortKey = key; render();
    document.querySelectorAll(".orders-table thead [data-sort]").forEach((cell) => cell.setAttribute("aria-sort", cell.dataset.sort === key ? (sortDirection === "asc" ? "ascending" : "descending") : "none"));
  });
  el("orders-table-body")?.addEventListener("click", (event) => { const button = event.target.closest("[data-order-view]"); if (!button) return; selectedOrder = model.find((order) => order.id === button.dataset.orderView) || null; renderDetail(); });
  el("clear-order-detail")?.addEventListener("click", () => { selectedOrder = null; renderDetail(); });
  el("order-items-table-body")?.addEventListener("change", refreshLines);
  el("order-items-table-body")?.addEventListener("input", refreshLines);
  el("order-items-table-body")?.addEventListener("click", (event) => { if (event.target.closest("[data-remove-order-item]")) { event.target.closest("[data-order-item-row]")?.remove(); if (!el("order-items-table-body").querySelector("[data-order-item-row]")) addItemRow(); refreshLines(); } });
  el("add-order-product")?.addEventListener("click", addItemRow);
  el("create-order-form")?.addEventListener("submit", submitForm);
  el("export-orders")?.addEventListener("click", exportFilteredOrders);
  el("cancel-create-order")?.addEventListener("click", () => resetDraftForm());
  document.querySelector('[data-action="back-to-orders"]')?.addEventListener("click", () => resetDraftForm());
  window.addEventListener("bizflow:data-changed", refreshModel);
  window.addEventListener("bizflow:language-changed", setupItemForm);
  refreshModel(); setupItemForm();
}
