import { getProducts } from "../services/product.service.js";
import { getAllRecords } from "../services/data.service.js";
import { formatCurrency, t } from "../i18n/i18n.js";

const PAGE_SIZES = new Set([10, 25, 50]);
const SORT_LABELS = {
  name: "nom du produit",
  sku: "SKU ou référence",
  category: "catégorie",
  price: "prix",
  stock: "stock disponible",
  supplier: "fournisseur",
};
const currencyFormat = Object.freeze({ format: (value) => formatCurrency(value, "MAD", { maximumFractionDigits: 2 }) });

const cleanText = (value) => typeof value === "string" || typeof value === "number"
  ? String(value).trim()
  : "";

function firstText(record, fields) {
  for (const field of fields) {
    const value = cleanText(record?.[field]);
    if (value) return value;
  }
  return "";
}

export function parseProductNumber(value, { allowNegative = false } = {}) {
  if (value === null || value === undefined || (typeof value === "string" && !value.trim())) return null;
  if (typeof value !== "number" && typeof value !== "string") return null;
  const number = Number(value);
  if (!Number.isFinite(number) || (!allowNegative && number < 0)) return null;
  return number;
}

function supplierDisplayName(supplier) {
  return firstText(supplier, ["companyName", "name", "supplierName", "company"]);
}

export function classifyProductStock(stockValue, minimumValue) {
  const stock = parseProductNumber(stockValue, { allowNegative: true });
  if (stock === null) return "unavailable";
  if (stock <= 0) return "out-of-stock";
  const minimum = parseProductNumber(minimumValue);
  if (minimum === null) return "unavailable";
  return stock <= minimum ? "low-stock" : "in-stock";
}

export function normalizeProduct(record, suppliers = []) {
  const source = record && typeof record === "object" && !Array.isArray(record) ? record : {};
  const id = firstText(source, ["id", "productId"]);
  const sku = firstText(source, ["sku", "reference", "productCode", "code"]);
  const supplierId = firstText(source, ["supplierId", "supplier_id"]);
  const nestedSupplier = source.supplier && typeof source.supplier === "object" && !Array.isArray(source.supplier)
    ? source.supplier
    : null;
  const linkedSupplier = suppliers.find((supplier) => cleanText(supplier?.id) === supplierId);
  const supplierName = supplierDisplayName(linkedSupplier)
    || firstText(nestedSupplier, ["companyName", "name", "supplierName", "company"])
    || firstText(source, ["supplierName", "supplierCompany"]);
  const stock = parseProductNumber(source.stock ?? source.availableStock ?? source.quantityInStock ?? source.quantity, { allowNegative: true });
  const minimumStock = parseProductNumber(source.minStock ?? source.minimumStock ?? source.reorderLevel);
  const price = parseProductNumber(source.price ?? source.sellingPrice ?? source.unitPrice);
  const statusValue = firstText(source, ["status", "productStatus", "state"]);
  return {
    id,
    name: firstText(source, ["name", "productName", "title"]) || "Produit sans nom",
    sku,
    category: firstText(source, ["category", "categoryName", "productCategory"]),
    description: firstText(source, ["description", "details", "summary"]),
    price,
    stock,
    minimumStock,
    supplierId,
    supplierName,
    supplierKey: supplierId ? `id:${supplierId}` : supplierName ? `name:${supplierName.toLocaleLowerCase("fr")}` : "",
    productStatus: statusValue,
    stockStatus: classifyProductStock(
      source.stock ?? source.availableStock ?? source.quantityInStock ?? source.quantity,
      source.minStock ?? source.minimumStock ?? source.reorderLevel,
    ),
    source,
  };
}

export function normalizeProducts(products, suppliers = []) {
  return Array.isArray(products)
    ? products.filter((record) => record && typeof record === "object" && !Array.isArray(record))
      .map((record) => normalizeProduct(record, suppliers))
    : [];
}

function normalizedText(value) {
  return cleanText(value).toLocaleLowerCase("fr");
}

export function filterProducts(products, { search = "", category = "", supplier = "", stockStatus = "all" } = {}) {
  const query = normalizedText(search);
  const wantedCategory = normalizedText(category);
  const wantedSupplier = normalizedText(supplier);
  return products.filter((product) => {
    if (wantedCategory && normalizedText(product.category) !== wantedCategory) return false;
    if (wantedSupplier && normalizedText(product.supplierKey || product.supplierName) !== wantedSupplier) return false;
    if (stockStatus !== "all" && product.stockStatus !== stockStatus) return false;
    if (!query) return true;
    return [product.name, product.sku, product.category, product.description, product.supplierName, product.id]
      .some((value) => normalizedText(value).includes(query));
  });
}

function sortValue(product, key) {
  if (key === "price" || key === "stock") return product[key];
  return cleanText(key === "supplier" ? product.supplierName : product[key]);
}

export function sortProducts(products, key, direction = "asc") {
  if (!SORT_LABELS[key]) return [...products];
  const factor = direction === "desc" ? -1 : 1;
  return products.map((product, index) => ({ product, index, value: sortValue(product, key) }))
    .sort((left, right) => {
      const leftBlank = left.value === "" || left.value === null;
      const rightBlank = right.value === "" || right.value === null;
      if (leftBlank !== rightBlank) return leftBlank ? 1 : -1;
      if (leftBlank) return left.index - right.index;
      const comparison = typeof left.value === "number" && typeof right.value === "number"
        ? left.value - right.value
        : String(left.value).localeCompare(String(right.value), "fr", { sensitivity: "base", numeric: true });
      return comparison === 0 ? left.index - right.index : comparison * factor;
    })
    .map(({ product }) => product);
}

export function paginateProducts(products, page = 1, pageSize = 10) {
  const safePageSize = PAGE_SIZES.has(Number(pageSize)) ? Number(pageSize) : 10;
  const totalPages = Math.ceil(products.length / safePageSize);
  const currentPage = totalPages ? Math.min(Math.max(1, Math.trunc(Number(page) || 1)), totalPages) : 0;
  const start = currentPage ? (currentPage - 1) * safePageSize : 0;
  return {
    records: products.slice(start, start + safePageSize),
    currentPage,
    totalPages,
    pageSize: safePageSize,
    start,
    end: currentPage ? Math.min(start + safePageSize, products.length) : 0,
  };
}

export function productStockStatusLabel(status) {
  return t(({
    "in-stock": "En stock",
    "low-stock": "Stock faible",
    "out-of-stock": "Rupture de stock",
    unavailable: "Informations de stock indisponibles",
  })[status] || "Informations de stock indisponibles");
}

export function productStatusLabel(status) {
  const value = cleanText(status);
  if (!value) return "";
  return t(({
    active: "Actif",
    inactive: "Inactif",
    discontinued: "Arrêté",
    draft: "Brouillon",
    archived: "Archivé",
  })[value.toLocaleLowerCase("fr")] || value);
}

function displayProductName(product) {
  const sourceName = firstText(product?.source, ["name", "productName", "title"]);
  return sourceName ? product.name : t("Produit sans nom");
}

export function productDetailFields(product) {
  const fields = [
    ["Référence interne", product.id],
    ["SKU / Référence", product.sku],
    ["Catégorie", product.category],
    ["Description", product.description],
    ["Prix de vente", product.price === null ? "" : currencyFormat.format(product.price)],
    ["Stock disponible", product.stock === null ? "" : String(product.stock)],
    ["Stock minimum", product.minimumStock === null ? "" : String(product.minimumStock)],
    ["Fournisseur", product.supplierName],
    ["État du produit", productStatusLabel(product.productStatus)],
    ["Statut du stock", productStockStatusLabel(product.stockStatus)],
  ];
  const extraFields = [
    ["Marque", ["brand", "manufacturer"]],
    ["Code-barres", ["barcode", "ean", "upc"]],
    ["Unité", ["unit", "unitOfMeasure"]],
    ["Poids", ["weight"]],
    ["Dimensions", ["dimensions"]],
    ["Date d'ajout", ["createdAt", "createdDate"]],
    ["Dernière mise à jour", ["updatedAt", "modifiedAt"]],
  ];
  for (const [label, keys] of extraFields) {
    const value = firstText(product.source, keys);
    if (value) fields.push([label, value]);
  }
  return fields.filter(([, value]) => value !== null && value !== undefined && value !== "");
}

function csvCell(value) {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

export function buildProductsCsv(products) {
  const rows = [
    ["Produit", "SKU / Référence", "Catégorie", "Description", "Prix", "Stock disponible", "Stock minimum", "Fournisseur", "Statut du stock"],
    ...products.map((product) => [
      product.name, product.sku, product.category, product.description,
      product.price ?? "", product.stock ?? "", product.minimumStock ?? "",
      product.supplierName, productStockStatusLabel(product.stockStatus),
    ]),
  ];
  return `\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
}

function displayValue(value) {
  return cleanText(value) || "—";
}

function setEmptyRow(message) {
  const body = document.getElementById("products-table-body");
  if (!body) return;
  const row = document.createElement("tr");
  row.className = "table-placeholder-row";
  const cell = document.createElement("td");
  cell.colSpan = 11;
  cell.className = "dashboard-empty-cell";
  cell.textContent = t(message);
  row.append(cell);
  body.replaceChildren(row);
}

function addCell(row, value) {
  const cell = document.createElement("td");
  cell.textContent = displayValue(value);
  row.append(cell);
  return cell;
}

function stockBadge(status) {
  const badge = document.createElement("span");
  badge.className = "stock-status-badge";
  badge.dataset.stockStatus = status;
  badge.textContent = productStockStatusLabel(status);
  return badge;
}

let products = [];
let filteredProducts = [];
let page = 1;
let pageSize = 10;
let sortKey = "name";
let sortDirection = "asc";
let selectedProductId = null;
let initialized = false;

function filters() {
  return {
    search: document.getElementById("products-search")?.value || "",
    category: document.getElementById("products-category")?.value || "",
    supplier: document.getElementById("products-supplier")?.value || "",
    stockStatus: document.getElementById("products-stock-status")?.value || "all",
  };
}

function updateFilterOptions() {
  const categories = document.getElementById("products-category");
  const supplierSelect = document.getElementById("products-supplier");
  if (categories) {
    const current = categories.value;
    const options = [...new Map(products.map((product) => product.category).filter(Boolean)
      .map((value) => [normalizedText(value), value])).values()]
      .sort((a, b) => a.localeCompare(b, "fr", { sensitivity: "base" }))
      .map((value) => {
        const option = document.createElement("option");
        option.value = normalizedText(value);
        option.textContent = value;
        return option;
      });
    const all = document.createElement("option");
    all.value = "";
    all.textContent = t("Toutes les catégories");
    categories.replaceChildren(all, ...options);
    if (options.some((option) => option.value === current)) categories.value = current;
  }
  if (supplierSelect) {
    const current = supplierSelect.value;
    const suppliers = [...new Map(products.filter((product) => product.supplierName)
      .map((product) => [normalizedText(product.supplierKey || product.supplierName), product.supplierName])).entries()]
      .sort((a, b) => a[1].localeCompare(b[1], "fr", { sensitivity: "base" }))
      .map(([key, name]) => {
        const option = document.createElement("option");
        option.value = key;
        option.textContent = name;
        return option;
      });
    const all = document.createElement("option");
    all.value = "";
    all.textContent = t("Tous les fournisseurs");
    supplierSelect.replaceChildren(all, ...suppliers);
    if (suppliers.some((option) => option.value === current)) supplierSelect.value = current;
  }
}

function updateSortIndicators() {
  document.querySelectorAll("#products thead th[data-sort]").forEach((heading) => {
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

function renderDetails(product = null) {
  const panel = document.getElementById("product-detail-fields");
  const message = document.getElementById("product-detail-message");
  const clearButton = document.getElementById("clear-product-detail");
  const title = document.getElementById("product-detail-title");
  if (!panel || !message || !title) return;
  if (!product) {
    selectedProductId = null;
    title.textContent = t("Détails du produit");
    panel.replaceChildren();
    panel.hidden = true;
    message.textContent = t("Sélectionnez un produit pour afficher ses détails.");
    message.hidden = false;
    if (clearButton) clearButton.disabled = true;
    return;
  }
  selectedProductId = product.id;
    title.textContent = displayProductName(product);
  const details = document.createElement("dl");
  details.className = "record-detail-list product-detail-list";
  for (const [label, value] of productDetailFields(product)) {
    const term = document.createElement("dt");
    term.textContent = t(label);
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
  const body = document.getElementById("products-table-body");
  if (!body) return;
  if (!filteredProducts.length) {
    setEmptyRow(products.length ? "Aucun produit ne correspond à vos critères." : "Aucun produit enregistré.");
    return;
  }
  const rows = pageRecords.map((product) => {
    const row = document.createElement("tr");
    const nameCell = addCell(row, displayProductName(product));
    nameCell.classList.add("product-name-cell");
    addCell(row, product.sku);
    addCell(row, product.category);
    const descriptionCell = addCell(row, product.description);
    descriptionCell.classList.add("product-description-cell");
    addCell(row, product.price === null ? "" : currencyFormat.format(product.price));
    addCell(row, product.stock === null ? "" : product.stock);
    addCell(row, product.minimumStock === null ? "" : product.minimumStock);
    addCell(row, product.supplierName);
    addCell(row, productStatusLabel(product.productStatus));
    const stockCell = document.createElement("td");
    stockCell.append(stockBadge(product.stockStatus));
    row.append(stockCell);
    const actionCell = document.createElement("td");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "table-action";
    button.dataset.productView = "";
    button.dataset.productId = product.id;
    button.textContent = t("Afficher");
    button.disabled = !product.id;
    button.setAttribute("aria-label", `${t("Afficher")} — ${product.name}`);
    actionCell.append(button);
    row.append(actionCell);
    return row;
  });
  body.replaceChildren(...rows);
}

function render() {
  filteredProducts = sortProducts(filterProducts(products, filters()), sortKey, sortDirection);
  const pagination = paginateProducts(filteredProducts, page, pageSize);
  page = pagination.currentPage || 1;
  pageSize = pagination.pageSize;
  const count = document.getElementById("products-count");
  if (count) count.textContent = String(filteredProducts.length);
  const previous = document.querySelector("#products .pagination-previous");
  const next = document.querySelector("#products .pagination-next");
  const current = document.getElementById("products-current-page");
  const total = document.getElementById("products-total-pages");
  const size = document.getElementById("products-page-size");
  if (previous) previous.disabled = pagination.currentPage <= 1;
  if (next) next.disabled = pagination.currentPage === 0 || pagination.currentPage >= pagination.totalPages;
  if (current) current.textContent = pagination.currentPage ? String(pagination.currentPage) : "—";
  if (total) total.textContent = String(pagination.totalPages);
  if (size) size.value = String(pagination.pageSize);
  renderRows(pagination.records);
  updateSortIndicators();
  if (selectedProductId && !products.some((product) => product.id === selectedProductId)) renderDetails();
}

function setStatus(message, isError = false) {
  const status = document.getElementById("products-data-status");
  if (!status) return;
  status.textContent = t(message);
  status.hidden = !message;
  status.setAttribute("role", isError ? "alert" : "status");
}

export function refreshProducts() {
  const productResult = getProducts();
  if (!productResult.success) {
    products = [];
    filteredProducts = [];
    setStatus("Les produits ne peuvent pas être chargés avec cette session.", true);
    render();
    setEmptyRow("Impossible de charger les produits.");
    const exportButton = document.getElementById("export-products");
    if (exportButton) exportButton.disabled = true;
    return;
  }
  const supplierResult = getAllRecords("suppliers");
  const suppliers = supplierResult.success ? supplierResult.records : [];
  products = normalizeProducts(productResult.records, suppliers);
  if (supplierResult.success) setStatus(products.length ? "" : "Aucun produit enregistré.");
  else setStatus("Les produits sont chargés, mais les noms de fournisseurs sont indisponibles.");
  const exportButton = document.getElementById("export-products");
  if (exportButton) exportButton.disabled = false;
  updateFilterOptions();
  page = Math.min(page, Math.max(1, Math.ceil(products.length / pageSize)));
  render();
  if (selectedProductId) renderDetails(products.find((product) => product.id === selectedProductId) || null);
}

function exportFilteredProducts() {
  const blob = new Blob([buildProductsCsv(filteredProducts)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const today = new Date();
  const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  link.href = url;
  link.download = `produits-${date}.csv`;
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

export function initializeProductsModule() {
  if (initialized) return;
  initialized = true;
  const search = document.getElementById("products-search");
  search?.addEventListener("input", () => { page = 1; render(); });
  document.getElementById("products-clear-search")?.addEventListener("click", () => {
    if (search) search.value = "";
    page = 1;
    search?.focus();
    render();
  });
  for (const id of ["products-category", "products-supplier", "products-stock-status"]) {
    document.getElementById(id)?.addEventListener("change", () => { page = 1; render(); });
  }
  document.querySelector("#products .module-filters")?.addEventListener("submit", (event) => event.preventDefault());
  document.querySelector("#products .pagination-previous")?.addEventListener("click", () => { page -= 1; render(); });
  document.querySelector("#products .pagination-next")?.addEventListener("click", () => { page += 1; render(); });
  document.getElementById("products-page-size")?.addEventListener("change", (event) => {
    const value = Number(event.currentTarget.value);
    pageSize = PAGE_SIZES.has(value) ? value : 10;
    page = 1;
    render();
  });
  document.querySelectorAll("#products button[data-sort]").forEach((button) => {
    button.addEventListener("click", () => {
      if (sortKey === button.dataset.sort) sortDirection = sortDirection === "asc" ? "desc" : "asc";
      else { sortKey = button.dataset.sort; sortDirection = "asc"; }
      page = 1;
      render();
    });
  });
  document.getElementById("export-products")?.addEventListener("click", exportFilteredProducts);
  document.getElementById("clear-product-detail")?.addEventListener("click", () => renderDetails());
  document.addEventListener("click", (event) => {
    const button = event.target.closest("#products [data-product-view]");
    if (!button) return;
    const product = products.find((item) => item.id === button.dataset.productId);
    if (product) renderDetails(product);
  });
  window.addEventListener("bizflow:data-changed", refreshProducts);
  setStatus("Chargement des produits…");
  refreshProducts();
}
