import { getCustomers } from "../services/customer.service.js";
import { formatDate, t } from "../i18n/i18n.js";

const PAGE_SIZES = new Set([10, 25, 50]);
const SORT_LABELS = {
  customer: "nom du client",
  email: "e-mail",
  phone: "téléphone",
  company: "entreprise",
  city: "ville",
  "registration-date": "date d'inscription",
};

const cleanText = (value) => typeof value === "string" || typeof value === "number"
  ? String(value).trim()
  : "";

export function customerName(customer) {
  return cleanText(customer?.name)
    || [cleanText(customer?.firstName), cleanText(customer?.lastName)].filter(Boolean).join(" ")
    || cleanText(customer?.companyName)
    || cleanText(customer?.company)
    || "Nom non renseigné";
}

function displayCustomerName(customer) {
  const hasSourceName = [customer?.name, customer?.firstName, customer?.lastName, customer?.companyName, customer?.company]
    .some((value) => cleanText(value));
  return hasSourceName ? customerName(customer) : t("Nom non renseigné");
}

export function customerCompany(customer) {
  return cleanText(customer?.company)
    || cleanText(customer?.companyName)
    || (cleanText(customer?.type).toLocaleLowerCase("fr") === "entreprise" ? cleanText(customer?.name) : "");
}

export function customerAddress(customer) {
  return cleanText(customer?.address)
    || cleanText(customer?.streetAddress)
    || cleanText(customer?.addressLine1);
}

export function customerRegistrationDate(customer) {
  return customer?.createdAt ?? customer?.registrationDate ?? customer?.registeredAt ?? customer?.createdDate ?? null;
}

function parsedDate(value) {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value !== "string" || !value.trim()) return null;
  const dateOnly = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const date = dateOnly
    ? new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]))
    : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  if (dateOnly && (date.getFullYear() !== Number(dateOnly[1])
    || date.getMonth() !== Number(dateOnly[2]) - 1
    || date.getDate() !== Number(dateOnly[3]))) return null;
  return date;
}

export function formatCustomerDate(value) {
  const date = parsedDate(value);
  return date
    ? formatDate(date, { year: "numeric", month: "short", day: "numeric" })
    : "—";
}

export function customerDetailFields(customer) {
  const fields = [
    ["E-mail", cleanText(customer?.email)],
    ["Téléphone", cleanText(customer?.phone)],
    ["Entreprise", customerCompany(customer)],
    ["Adresse", customerAddress(customer)],
    ["Ville", cleanText(customer?.city)],
    ["Date d'inscription", formatCustomerDate(customerRegistrationDate(customer))],
  ];
  return [["Nom", displayCustomerName(customer)], ...fields].filter(([, value]) => value && value !== "—");
}

export function customerCities(records) {
  const unique = new Map();
  for (const record of records) {
    const city = cleanText(record?.city);
    if (city && !unique.has(city.toLocaleLowerCase("fr"))) unique.set(city.toLocaleLowerCase("fr"), city);
  }
  return [...unique.entries()].sort((a, b) => a[1].localeCompare(b[1], "fr", { sensitivity: "base" }));
}

export function filterCustomers(records, { search = "", city = "" } = {}) {
  const query = cleanText(search).toLocaleLowerCase("fr");
  const normalizedCity = cleanText(city).toLocaleLowerCase("fr");
  return records.filter((customer) => {
    if (normalizedCity && cleanText(customer?.city).toLocaleLowerCase("fr") !== normalizedCity) return false;
    if (!query) return true;
    return [customerName(customer), customer?.email, customerCompany(customer)]
      .some((value) => cleanText(value).toLocaleLowerCase("fr").includes(query));
  });
}

function sortValue(customer, key) {
  if (key === "customer") return customerName(customer);
  if (key === "company") return customerCompany(customer);
  if (key === "registration-date") return parsedDate(customerRegistrationDate(customer))?.getTime() ?? null;
  return cleanText(customer?.[key]);
}

export function sortCustomers(records, key, direction = "asc") {
  if (!SORT_LABELS[key]) return [...records];
  const factor = direction === "desc" ? -1 : 1;
  return records.map((record, index) => ({ record, index, value: sortValue(record, key) }))
    .sort((left, right) => {
      const leftBlank = left.value === "" || left.value === null;
      const rightBlank = right.value === "" || right.value === null;
      if (leftBlank !== rightBlank) return leftBlank ? 1 : -1;
      if (leftBlank) return left.index - right.index;
      const result = typeof left.value === "number" && typeof right.value === "number"
        ? left.value - right.value
        : String(left.value).localeCompare(String(right.value), "fr", { sensitivity: "base", numeric: true });
      return result === 0 ? left.index - right.index : result * factor;
    })
    .map(({ record }) => record);
}

export function paginateCustomers(records, page = 1, pageSize = 10) {
  const safePageSize = PAGE_SIZES.has(Number(pageSize)) ? Number(pageSize) : 10;
  const totalPages = Math.ceil(records.length / safePageSize);
  const currentPage = totalPages ? Math.min(Math.max(1, Math.trunc(Number(page) || 1)), totalPages) : 0;
  const start = currentPage ? (currentPage - 1) * safePageSize : 0;
  return {
    records: records.slice(start, start + safePageSize),
    currentPage,
    totalPages,
    pageSize: safePageSize,
    start,
    end: currentPage ? Math.min(start + safePageSize, records.length) : 0,
  };
}

function csvCell(value) {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

export function buildCustomersCsv(records) {
  const rows = [
    ["Nom", "E-mail", "Téléphone", "Entreprise", "Adresse", "Ville", "Date d'inscription"],
    ...records.map((customer) => [
      customerName(customer), cleanText(customer?.email), cleanText(customer?.phone),
      customerCompany(customer), customerAddress(customer), cleanText(customer?.city),
      cleanText(customerRegistrationDate(customer)),
    ]),
  ];
  return `\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
}

function displayValue(value) {
  return cleanText(value) || "—";
}

function setEmptyRow(message) {
  const body = document.getElementById("customers-table-body");
  if (!body) return;
  const row = document.createElement("tr");
  row.className = "table-placeholder-row";
  const cell = document.createElement("td");
  cell.colSpan = 7;
  cell.className = "dashboard-empty-cell";
  cell.textContent = t(message);
  row.append(cell);
  body.replaceChildren(row);
}

function createCell(row, value) {
  const cell = document.createElement("td");
  cell.textContent = displayValue(value);
  row.append(cell);
  return cell;
}

let records = [];
let filteredRecords = [];
let page = 1;
let pageSize = 10;
let sortKey = "customer";
let sortDirection = "asc";
let selectedCustomerId = null;
let initialized = false;

function selectedCity() {
  return document.getElementById("customers-city")?.value || "";
}

function updateCityOptions() {
  const select = document.getElementById("customers-city");
  if (!select) return;
  const current = select.value;
  const option = document.createElement("option");
  option.value = "";
  option.textContent = t("Toutes les villes");
  const cityOptions = customerCities(records).map(([value, label]) => {
    const cityOption = document.createElement("option");
    cityOption.value = value;
    cityOption.textContent = label;
    return cityOption;
  });
  select.replaceChildren(option, ...cityOptions);
  if (cityOptions.some((cityOption) => cityOption.value === current)) select.value = current;
}

function updateSortIndicators() {
  document.querySelectorAll("#customers thead th[data-sort]").forEach((heading) => {
    const button = heading.querySelector("[data-sort]");
    const active = heading.dataset.sort === sortKey;
    const direction = active ? sortDirection === "asc" ? "ascending" : "descending" : "none";
    heading.setAttribute("aria-sort", direction);
    if (button) {
      const arrow = button.querySelector(".sort-indicator");
      if (arrow) arrow.textContent = active ? (sortDirection === "asc" ? " ▲" : " ▼") : "";
      button.setAttribute("aria-label", active
        ? t("Trier par {label}, actuellement {direction}", { label: t(SORT_LABELS[sortKey]), direction: t(sortDirection === "asc" ? "croissant" : "décroissant") })
        : t("Trier par {label}", { label: t(SORT_LABELS[heading.dataset.sort]) }));
    }
  });
}

function renderDetails(customer = null) {
  const panel = document.getElementById("customer-detail-fields");
  const message = document.getElementById("customer-detail-message");
  const clearButton = document.getElementById("clear-customer-detail");
  if (!panel || !message) return;
  if (!customer) {
    selectedCustomerId = null;
    panel.replaceChildren();
    panel.hidden = true;
    message.hidden = false;
    message.textContent = t("Sélectionnez un client pour afficher ses détails.");
    if (clearButton) clearButton.disabled = true;
    return;
  }
  selectedCustomerId = customer.id;
  const details = document.createElement("dl");
  details.className = "record-detail-list customer-detail-list";
  for (const [label, value] of customerDetailFields(customer)) {
    const term = document.createElement("dt");
    term.textContent = t(label === "Nom" ? "Nom du client" : label);
    const detail = document.createElement("dd");
    detail.textContent = value;
    details.append(term, detail);
  }
  panel.replaceChildren(details);
  panel.hidden = false;
  message.hidden = true;
  if (clearButton) clearButton.disabled = false;
}

function renderRows(pageRecords) {
  const body = document.getElementById("customers-table-body");
  if (!body) return;
  if (!filteredRecords.length) {
    setEmptyRow(records.length ? "Aucun client ne correspond à votre recherche." : "Aucun client enregistré.");
    return;
  }
  const rows = pageRecords.map((customer) => {
    const row = document.createElement("tr");
    createCell(row, displayCustomerName(customer));
    createCell(row, customer?.email);
    createCell(row, customer?.phone);
    createCell(row, customerCompany(customer));
    createCell(row, customer?.city);
    createCell(row, formatCustomerDate(customerRegistrationDate(customer)));
    const actionCell = document.createElement("td");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "table-action";
    button.dataset.customerView = "";
    button.dataset.customerId = cleanText(customer?.id);
    button.textContent = t("Afficher");
    button.disabled = !cleanText(customer?.id);
    button.setAttribute("aria-label", `${t("Afficher")} — ${displayCustomerName(customer)}`);
    actionCell.append(button);
    row.append(actionCell);
    return row;
  });
  body.replaceChildren(...rows);
}

function render() {
  const search = document.getElementById("customers-search")?.value || "";
  filteredRecords = sortCustomers(filterCustomers(records, { search, city: selectedCity() }), sortKey, sortDirection);
  const pagination = paginateCustomers(filteredRecords, page, pageSize);
  page = pagination.currentPage || 1;
  pageSize = pagination.pageSize;
  const count = document.getElementById("customers-count");
  if (count) count.textContent = String(filteredRecords.length);
  const previous = document.querySelector("#customers .pagination-previous");
  const next = document.querySelector("#customers .pagination-next");
  const current = document.getElementById("customers-current-page");
  const total = document.getElementById("customers-total-pages");
  const pageSizeSelect = document.getElementById("customers-page-size");
  if (previous) previous.disabled = pagination.currentPage <= 1;
  if (next) next.disabled = pagination.currentPage === 0 || pagination.currentPage >= pagination.totalPages;
  if (current) current.textContent = String(pagination.currentPage);
  if (total) total.textContent = String(pagination.totalPages);
  if (pageSizeSelect) pageSizeSelect.value = String(pagination.pageSize);
  renderRows(pagination.records);
  updateSortIndicators();
  if (selectedCustomerId && !records.some((record) => record.id === selectedCustomerId)) renderDetails();
}

function setStatus(message, isError = false) {
  const status = document.getElementById("customers-data-status");
  if (!status) return;
  status.textContent = t(message);
  status.hidden = !message;
  status.setAttribute("role", isError ? "alert" : "status");
}

export function refreshCustomers() {
  const result = getCustomers();
  if (!result.success) {
    records = [];
    filteredRecords = [];
    setStatus("Les clients ne peuvent pas être chargés avec cette session.", true);
    render();
    setEmptyRow("Impossible de charger les clients.");
    const exportButton = document.getElementById("export-customers");
    if (exportButton) exportButton.disabled = true;
    return;
  }
  records = result.records.filter((record) => record && typeof record === "object" && !Array.isArray(record));
  const exportButton = document.getElementById("export-customers");
  if (exportButton) exportButton.disabled = false;
  setStatus(records.length ? "" : "Aucun client enregistré.");
  updateCityOptions();
  page = Math.min(page, Math.max(1, Math.ceil(records.length / pageSize)));
  render();
  if (selectedCustomerId) renderDetails(records.find((record) => record.id === selectedCustomerId) || null);
}

function exportFilteredCustomers() {
  const csv = buildCustomersCsv(filteredRecords);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const today = new Date();
  const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  link.href = url;
  link.download = `clients-${date}.csv`;
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

export function initializeCustomersModule() {
  if (initialized) return;
  initialized = true;
  const search = document.getElementById("customers-search");
  const city = document.getElementById("customers-city");
  const pageSizeSelect = document.getElementById("customers-page-size");
  search?.addEventListener("input", () => { page = 1; render(); });
  city?.addEventListener("change", () => { page = 1; render(); });
  pageSizeSelect?.addEventListener("change", () => {
    const parsed = Number(pageSizeSelect.value);
    pageSize = PAGE_SIZES.has(parsed) ? parsed : 10;
    page = 1;
    render();
  });
  document.querySelector("#customers .module-filters")?.addEventListener("submit", (event) => event.preventDefault());
  document.querySelector("#customers .pagination-previous")?.addEventListener("click", () => {
    page -= 1;
    render();
  });
  document.querySelector("#customers .pagination-next")?.addEventListener("click", () => {
    page += 1;
    render();
  });
  document.querySelectorAll("#customers button[data-sort]").forEach((button) => {
    button.addEventListener("click", () => {
      if (sortKey === button.dataset.sort) sortDirection = sortDirection === "asc" ? "desc" : "asc";
      else { sortKey = button.dataset.sort; sortDirection = "asc"; }
      page = 1;
      render();
    });
  });
  document.getElementById("export-customers")?.addEventListener("click", exportFilteredCustomers);
  document.getElementById("clear-customer-detail")?.addEventListener("click", () => renderDetails());
  document.addEventListener("click", (event) => {
    const button = event.target.closest("#customers [data-customer-view]");
    if (!button) return;
    const customer = records.find((record) => cleanText(record.id) === button.dataset.customerId);
    if (customer) renderDetails(customer);
  });
  window.addEventListener("bizflow:data-changed", refreshCustomers);
  setStatus("Chargement des clients…");
  refreshCustomers();
}
