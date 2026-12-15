import { getSuppliers } from "../services/supplier.service.js";
import { t } from "../i18n/i18n.js";

const PAGE_SIZES = new Set([10, 25, 50]);
const SORT_LABELS = {
  company: "entreprise",
  contact: "personne de contact",
  email: "e-mail",
  phone: "téléphone",
  city: "ville",
  category: "catégorie",
  status: "statut",
};

const cleanText = (value) => typeof value === "string" || typeof value === "number"
  ? String(value).trim()
  : "";

function firstText(record, keys) {
  for (const key of keys) {
    const value = cleanText(record?.[key]);
    if (value) return value;
  }
  return "";
}

export function normalizeSupplier(record) {
  const source = record && typeof record === "object" && !Array.isArray(record) ? record : {};
  return {
    id: firstText(source, ["id", "supplierId"]),
    company: firstText(source, ["companyName", "company", "name", "supplierName"]) || "Entreprise sans nom",
    contact: firstText(source, ["contactName", "contactPerson", "contact", "representative"]),
    email: firstText(source, ["email", "contactEmail"]),
    phone: firstText(source, ["phone", "telephone", "contactPhone"]),
    address: firstText(source, ["address", "streetAddress", "addressLine1"]),
    city: firstText(source, ["city", "town"]),
    category: firstText(source, ["category", "supplierCategory", "type"]),
    status: firstText(source, ["status", "supplierStatus", "state"]),
    source,
  };
}

function displaySupplierName(supplier) {
  const source = supplier?.source || {};
  const hasCompany = [source.companyName, source.company, source.name, source.supplierName]
    .some((value) => cleanText(value));
  return hasCompany ? supplier.company : t("Entreprise sans nom");
}

export function normalizeSuppliers(records) {
  return Array.isArray(records)
    ? records.filter((record) => record && typeof record === "object" && !Array.isArray(record))
      .map(normalizeSupplier)
    : [];
}

function normalizedText(value) {
  return cleanText(value).toLocaleLowerCase("fr");
}

export function supplierStatusLabel(status) {
  const value = cleanText(status);
  if (!value) return t("Statut non renseigné");
  return t(({
    active: "Actif",
    inactive: "Inactif",
    pending: "En attente",
    suspended: "Suspendu",
    archived: "Archivé",
  })[value.toLocaleLowerCase("fr")] || value);
}

export function filterSuppliers(records, { search = "", city = "", status = "", category = "" } = {}) {
  const query = normalizedText(search);
  const wantedCity = normalizedText(city);
  const wantedStatus = normalizedText(status);
  const wantedCategory = normalizedText(category);
  return records.filter((supplier) => {
    if (wantedCity && normalizedText(supplier.city) !== wantedCity) return false;
    if (wantedStatus && normalizedText(supplier.status) !== wantedStatus) return false;
    if (wantedCategory && normalizedText(supplier.category) !== wantedCategory) return false;
    if (!query) return true;
    return [supplier.company, supplier.contact, supplier.email, supplier.phone, supplier.city, supplier.category, supplier.address]
      .some((value) => normalizedText(value).includes(query));
  });
}

function sortValue(supplier, key) {
  return cleanText(supplier[key]);
}

export function sortSuppliers(records, key, direction = "asc") {
  if (!SORT_LABELS[key]) return [...records];
  const factor = direction === "desc" ? -1 : 1;
  return records.map((record, index) => ({ record, index, value: sortValue(record, key) }))
    .sort((left, right) => {
      const leftBlank = !left.value;
      const rightBlank = !right.value;
      if (leftBlank !== rightBlank) return leftBlank ? 1 : -1;
      if (leftBlank) return left.index - right.index;
      const comparison = left.value.localeCompare(right.value, "fr", { sensitivity: "base", numeric: true });
      return comparison === 0 ? left.index - right.index : comparison * factor;
    })
    .map(({ record }) => record);
}

export function paginateSuppliers(records, page = 1, pageSize = 10) {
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

export function supplierDetailFields(supplier) {
  const fields = [
    ["Référence interne", supplier.id],
    ["Entreprise", supplier.company],
    ["Personne de contact", supplier.contact],
    ["E-mail", supplier.email],
    ["Téléphone", supplier.phone],
    ["Adresse", supplier.address],
    ["Ville", supplier.city],
    ["Catégorie", supplier.category],
    ["Statut", supplierStatusLabel(supplier.status)],
  ];
  const optionalFields = [
    ["Pays", ["country"]],
    ["Site web", ["website", "url"]],
    ["Identifiant fiscal", ["taxId", "taxNumber", "vatNumber"]],
    ["Notes", ["notes", "description"]],
    ["Date d'ajout", ["createdAt", "createdDate"]],
    ["Dernière mise à jour", ["updatedAt", "modifiedAt"]],
  ];
  for (const [label, keys] of optionalFields) {
    const value = firstText(supplier.source, keys);
    if (value) fields.push([label, value]);
  }
  return fields.filter(([, value]) => value !== null && value !== undefined && value !== "");
}

function csvCell(value) {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

export function buildSuppliersCsv(records) {
  const rows = [
    ["Entreprise", "Personne de contact", "E-mail", "Téléphone", "Adresse", "Ville", "Catégorie", "Statut"],
    ...records.map((supplier) => [
      supplier.company, supplier.contact, supplier.email, supplier.phone,
      supplier.address, supplier.city, supplier.category, supplierStatusLabel(supplier.status),
    ]),
  ];
  return `\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
}

function setEmptyRow(message) {
  const body = document.getElementById("suppliers-table-body");
  if (!body) return;
  const row = document.createElement("tr");
  row.className = "table-placeholder-row";
  const cell = document.createElement("td");
  cell.colSpan = 8;
  cell.className = "dashboard-empty-cell";
  cell.textContent = t(message);
  row.append(cell);
  body.replaceChildren(row);
}

function addCell(row, value) {
  const cell = document.createElement("td");
  cell.textContent = cleanText(value) || "—";
  row.append(cell);
  return cell;
}

let suppliers = [];
let filteredSuppliers = [];
let page = 1;
let pageSize = 10;
let sortKey = "company";
let sortDirection = "asc";
let selectedSupplierId = null;
let initialized = false;

function filters() {
  return {
    search: document.getElementById("suppliers-search")?.value || "",
    city: document.getElementById("suppliers-city")?.value || "",
    status: document.getElementById("suppliers-status")?.value || "",
    category: document.getElementById("suppliers-category")?.value || "",
  };
}

function optionList(selectId, key, labelAll) {
  const select = document.getElementById(selectId);
  if (!select) return;
  const current = select.value;
  const values = [...new Map(suppliers.map((supplier) => supplier[key]).filter(Boolean)
    .map((value) => [normalizedText(value), value])).values()]
    .sort((a, b) => a.localeCompare(b, "fr", { sensitivity: "base" }));
  const all = document.createElement("option");
  all.value = "";
  all.textContent = labelAll;
  const options = values.map((value) => {
    const option = document.createElement("option");
    option.value = normalizedText(value);
    option.textContent = key === "status" ? supplierStatusLabel(value) : value;
    return option;
  });
  select.replaceChildren(all, ...options);
  if (options.some((option) => option.value === current)) select.value = current;
}

function updateFilterOptions() {
  optionList("suppliers-city", "city", t("Toutes les villes"));
  optionList("suppliers-status", "status", t("Tous les statuts"));
  optionList("suppliers-category", "category", t("Toutes les catégories"));
}

function updateSortIndicators() {
  document.querySelectorAll("#suppliers thead th[data-sort]").forEach((heading) => {
    const button = heading.querySelector("button[data-sort]");
    const active = heading.dataset.sort === sortKey;
    const direction = active ? sortDirection === "asc" ? "ascending" : "descending" : "none";
    heading.setAttribute("aria-sort", direction);
    if (button) {
      const indicator = button.querySelector(".sort-indicator");
      if (indicator) indicator.textContent = active ? (sortDirection === "asc" ? " ▲" : " ▼") : "";
      button.setAttribute("aria-label", active
        ? t("Trier par {label}, actuellement {direction}", { label: t(SORT_LABELS[sortKey]), direction: t(sortDirection === "asc" ? "croissant" : "décroissant") })
        : t("Trier par {label}", { label: t(SORT_LABELS[heading.dataset.sort]) }));
    }
  });
}

function renderDetails(supplier = null) {
  const panel = document.getElementById("supplier-detail-fields");
  const message = document.getElementById("supplier-detail-message");
  const clearButton = document.getElementById("clear-supplier-detail");
  const title = document.getElementById("supplier-detail-title");
  if (!panel || !message || !title) return;
  if (!supplier) {
    selectedSupplierId = null;
    title.textContent = t("Détails du fournisseur");
    panel.replaceChildren();
    panel.hidden = true;
    message.textContent = t("Sélectionnez un fournisseur pour afficher ses détails.");
    message.hidden = false;
    if (clearButton) clearButton.disabled = true;
    return;
  }
  selectedSupplierId = supplier.id;
  title.textContent = displaySupplierName(supplier);
  const details = document.createElement("dl");
  details.className = "record-detail-list supplier-detail-list";
  for (const [label, value] of supplierDetailFields(supplier)) {
    const term = document.createElement("dt");
    term.textContent = t(label);
    const detail = document.createElement("dd");
    detail.textContent = label === "Entreprise" ? displaySupplierName(supplier) : value;
    details.append(term, detail);
  }
  panel.replaceChildren(details);
  panel.hidden = false;
  message.hidden = true;
  if (clearButton) clearButton.disabled = false;
}

function renderRows(pageRecords) {
  const body = document.getElementById("suppliers-table-body");
  if (!body) return;
  if (!filteredSuppliers.length) {
    setEmptyRow(suppliers.length ? "Aucun fournisseur ne correspond à vos critères." : "Aucun fournisseur enregistré.");
    return;
  }
  body.replaceChildren(...pageRecords.map((supplier) => {
    const row = document.createElement("tr");
    addCell(row, displaySupplierName(supplier));
    addCell(row, supplier.contact);
    addCell(row, supplier.email);
    addCell(row, supplier.phone);
    addCell(row, supplier.city);
    addCell(row, supplier.category);
    const statusCell = addCell(row, "");
    const badge = document.createElement("span");
    badge.className = "supplier-status-badge";
    badge.dataset.supplierStatus = normalizedText(supplier.status) || "unknown";
    badge.textContent = supplierStatusLabel(supplier.status);
    statusCell.append(badge);
    const actionCell = document.createElement("td");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "table-action";
    button.dataset.supplierView = "";
    button.dataset.supplierId = supplier.id;
    button.textContent = t("Afficher");
    button.disabled = !supplier.id;
    button.setAttribute("aria-label", `${t("Afficher")} — ${supplier.company}`);
    actionCell.append(button);
    row.append(actionCell);
    return row;
  }));
}

function render() {
  filteredSuppliers = sortSuppliers(filterSuppliers(suppliers, filters()), sortKey, sortDirection);
  const pagination = paginateSuppliers(filteredSuppliers, page, pageSize);
  page = pagination.currentPage || 1;
  pageSize = pagination.pageSize;
  const count = document.getElementById("suppliers-count");
  if (count) count.textContent = String(filteredSuppliers.length);
  const previous = document.querySelector("#suppliers .pagination-previous");
  const next = document.querySelector("#suppliers .pagination-next");
  const current = document.getElementById("suppliers-current-page");
  const total = document.getElementById("suppliers-total-pages");
  const size = document.getElementById("suppliers-page-size");
  if (previous) previous.disabled = pagination.currentPage <= 1;
  if (next) next.disabled = pagination.currentPage === 0 || pagination.currentPage >= pagination.totalPages;
  if (current) current.textContent = pagination.currentPage ? String(pagination.currentPage) : "—";
  if (total) total.textContent = String(pagination.totalPages);
  if (size) size.value = String(pagination.pageSize);
  renderRows(pagination.records);
  updateSortIndicators();
  if (selectedSupplierId) {
    const selected = suppliers.find((supplier) => supplier.id === selectedSupplierId);
    renderDetails(selected || null);
  }
}

function setStatus(message, isError = false) {
  const status = document.getElementById("suppliers-data-status");
  if (!status) return;
  status.textContent = t(message);
  status.hidden = !message;
  status.setAttribute("role", isError ? "alert" : "status");
}

export function refreshSuppliers() {
  const result = getSuppliers();
  if (!result.success) {
    suppliers = [];
    filteredSuppliers = [];
    setStatus("Les fournisseurs ne peuvent pas être chargés avec cette session.", true);
    render();
    setEmptyRow("Impossible de charger les fournisseurs.");
    const exportButton = document.getElementById("export-suppliers");
    if (exportButton) exportButton.disabled = true;
    return;
  }
  suppliers = normalizeSuppliers(result.records);
  setStatus(suppliers.length ? "" : "Aucun fournisseur enregistré.");
  const exportButton = document.getElementById("export-suppliers");
  if (exportButton) exportButton.disabled = false;
  updateFilterOptions();
  page = Math.min(page, Math.max(1, Math.ceil(suppliers.length / pageSize)));
  render();
}

function exportFilteredSuppliers() {
  const blob = new Blob([buildSuppliersCsv(filteredSuppliers)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const today = new Date();
  const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  link.href = url;
  link.download = `fournisseurs-${date}.csv`;
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

export function initializeSuppliersModule() {
  if (initialized) return;
  initialized = true;
  const search = document.getElementById("suppliers-search");
  search?.addEventListener("input", () => { page = 1; render(); });
  document.getElementById("suppliers-clear-search")?.addEventListener("click", () => {
    if (search) search.value = "";
    page = 1;
    search?.focus();
    render();
  });
  for (const id of ["suppliers-city", "suppliers-status", "suppliers-category"]) {
    document.getElementById(id)?.addEventListener("change", () => { page = 1; render(); });
  }
  document.querySelector("#suppliers .module-filters")?.addEventListener("submit", (event) => event.preventDefault());
  document.querySelector("#suppliers .pagination-previous")?.addEventListener("click", () => { page -= 1; render(); });
  document.querySelector("#suppliers .pagination-next")?.addEventListener("click", () => { page += 1; render(); });
  document.getElementById("suppliers-page-size")?.addEventListener("change", (event) => {
    const value = Number(event.currentTarget.value);
    pageSize = PAGE_SIZES.has(value) ? value : 10;
    page = 1;
    render();
  });
  document.querySelectorAll("#suppliers button[data-sort]").forEach((button) => {
    button.addEventListener("click", () => {
      if (sortKey === button.dataset.sort) sortDirection = sortDirection === "asc" ? "desc" : "asc";
      else { sortKey = button.dataset.sort; sortDirection = "asc"; }
      page = 1;
      render();
    });
  });
  document.getElementById("export-suppliers")?.addEventListener("click", exportFilteredSuppliers);
  document.getElementById("clear-supplier-detail")?.addEventListener("click", () => renderDetails());
  document.addEventListener("click", (event) => {
    const button = event.target.closest("#suppliers [data-supplier-view]");
    if (!button) return;
    const supplier = suppliers.find((item) => item.id === button.dataset.supplierId);
    if (supplier) renderDetails(supplier);
  });
  window.addEventListener("bizflow:data-changed", refreshSuppliers);
  setStatus("Chargement des fournisseurs…");
  refreshSuppliers();
}
