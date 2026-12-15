import { getDashboardModel } from "../services/dashboard.service.js";
import { initializeUserNavigation } from "./navigation.js";
import { formatDate, formatNumber, formatCurrency, t } from "../i18n/i18n.js";

const SVG_NS = "http://www.w3.org/2000/svg";
const COLORS = ["#0f766e", "#14b8a6", "#0ea5a4", "#2dd4bf", "#0f4c5c", "#64748b", "#d97706"];
let currentModel = null;
let dashboardInitialized = false;

const numberFormat = Object.freeze({ format: (value) => formatNumber(value, { maximumFractionDigits: 0 }) });

function text(value, fallback = "—") {
  if (value === null || value === undefined || (typeof value === "string" && !value.trim())) return fallback;
  return String(value);
}

function currency(value) {
  return Number.isFinite(Number(value)) ? formatCurrency(Number(value), "MAD", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "—";
}

function dateLabel(value) {
  if (!(value instanceof Date) || Number.isNaN(value.getTime())) return "—";
  return formatDate(value, { year: "numeric", month: "short", day: "numeric" });
}

function statusLabel(status) {
  return t(({
    pending: "En attente",
    completed: "Terminée",
    cancelled: "Annulée",
    other: "Autre",
    paid: "Payée",
    "partially-paid": "Partiellement payée",
  })[status] || text(status, "Non renseigné"));
}

function setStatusCell(cell, status) {
  const badge = document.createElement("span");
  badge.className = "status-badge";
  badge.dataset.status = status || "unknown";
  badge.textContent = statusLabel(status);
  cell.append(badge);
}

function addCell(row, value, className = "") {
  const cell = document.createElement("td");
  if (className) cell.className = className;
  cell.textContent = text(value);
  row.append(cell);
  return cell;
}

function setEmptyRow(body, columns, message) {
  const row = document.createElement("tr");
  row.className = "table-placeholder-row";
  const cell = document.createElement("td");
  cell.colSpan = columns;
  cell.className = "dashboard-empty-cell";
  cell.textContent = t(message);
  row.append(cell);
  body.replaceChildren(row);
}

function viewButton(type, id, label) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "table-action";
  button.dataset.viewRecord = type;
  button.dataset.recordId = id || "";
  button.textContent = t("Afficher");
  button.setAttribute("aria-label", `${label} — ${t("Afficher")}`);
  button.disabled = !id;
  return button;
}

function renderKpis(model) {
  const values = {
    "total-customers": numberFormat.format(model.kpis.customers),
    "total-products": numberFormat.format(model.kpis.products),
    "total-suppliers": numberFormat.format(model.kpis.suppliers),
    "total-orders": numberFormat.format(model.kpis.orders),
    "total-revenue": currency(model.kpis.revenue),
    "total-low-stock": numberFormat.format(model.kpis.lowStock),
  };
  for (const [id, value] of Object.entries(values)) {
    const element = document.getElementById(id);
    if (element) element.textContent = value;
  }
}

function createSvg(container, label) {
  container.replaceChildren();
  container.setAttribute("role", "group");
  container.setAttribute("aria-label", t(label));
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 420 230");
  svg.setAttribute("class", "dashboard-chart-svg");
  svg.setAttribute("aria-hidden", "true");
  container.append(svg);
  return svg;
}

function svgElement(name, attrs = {}) {
  const node = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  return node;
}

function emptyChart(container, message) {
  container.replaceChildren();
  container.setAttribute("role", "group");
  const empty = document.createElement("p");
  empty.className = "dashboard-chart-empty";
  empty.textContent = t(message);
  container.append(empty);
  container.setAttribute("aria-label", t(message));
}

function addLegend(container, entries, valueFormatter = numberFormat.format.bind(numberFormat)) {
  const legend = document.createElement("ul");
  legend.className = "chart-legend";
  for (const [index, entry] of entries.entries()) {
    const item = document.createElement("li");
    const swatch = document.createElement("span");
    swatch.className = "chart-legend-swatch";
    swatch.style.backgroundColor = COLORS[index % COLORS.length];
    swatch.setAttribute("aria-hidden", "true");
    const label = document.createElement("span");
    label.textContent = `${entry.label} · ${valueFormatter(entry.value)}`;
    item.append(swatch, label);
    legend.append(item);
  }
  container.append(legend);
}

function renderTrend(container, months, valueKey, label, area = false) {
  const values = months.map((month) => Number(month[valueKey]) || 0);
  if (!months.length || values.every((value) => value <= 0)) {
    emptyChart(container, "Aucune donnée disponible sur les six derniers mois.");
    return;
  }
  const svg = createSvg(container, label);
  const title = svgElement("title");
  title.textContent = t(label);
  svg.append(title);
  const plot = { left: 34, right: 404, top: 18, bottom: 174 };
  const max = Math.max(...values, 1);
  for (let index = 0; index <= 3; index += 1) {
    const y = plot.bottom - ((plot.bottom - plot.top) * index) / 3;
    svg.append(svgElement("line", { x1: plot.left, y1: y, x2: plot.right, y2: y, class: "chart-grid-line" }));
  }
  const points = values.map((value, index) => ({
    x: plot.left + ((plot.right - plot.left) * index) / Math.max(values.length - 1, 1),
    y: plot.bottom - (value / max) * (plot.bottom - plot.top),
  }));
  const pointString = points.map((point) => `${point.x},${point.y}`).join(" ");
  if (area) {
    const fillPath = `M ${points[0].x} ${plot.bottom} L ${points.map((point) => `${point.x} ${point.y}`).join(" L ")} L ${points.at(-1).x} ${plot.bottom} Z`;
    svg.append(svgElement("path", { d: fillPath, class: "chart-area-fill" }));
  }
  svg.append(svgElement("polyline", { points: pointString, class: area ? "chart-area-line" : "chart-line" }));
  points.forEach((point, index) => {
    svg.append(svgElement("circle", { cx: point.x, cy: point.y, r: 4, class: "chart-point" }));
    const tick = svgElement("text", { x: point.x, y: 205, class: "chart-axis-label", "text-anchor": "middle" });
    tick.textContent = months[index].label;
    svg.append(tick);
  });
  const maxLabel = svgElement("text", { x: 28, y: 13, class: "chart-axis-label", "text-anchor": "end" });
  maxLabel.textContent = valueKey === "orders" ? numberFormat.format(max) : currency(max);
  svg.append(maxLabel);
  addLegend(container, months.map((month) => ({ label: month.label, value: month[valueKey] })),
    valueKey === "orders" ? numberFormat.format.bind(numberFormat) : currency);
}

function renderBars(container, values) {
  if (!values.length || values.every((entry) => entry.value <= 0)) {
    emptyChart(container, "Aucun chiffre d'affaires disponible pour la comparaison.");
    return;
  }
  const svg = createSvg(container, "Chiffre d'affaires par client, hors commandes annulées");
  const title = svgElement("title");
  title.textContent = t("Chiffre d'affaires par client");
  svg.append(title);
  const plot = { left: 38, right: 405, top: 16, bottom: 176 };
  const max = Math.max(...values.map((entry) => entry.value), 1);
  svg.append(svgElement("line", { x1: plot.left, y1: plot.bottom, x2: plot.right, y2: plot.bottom, class: "chart-grid-line" }));
  const slot = (plot.right - plot.left) / values.length;
  values.forEach((entry, index) => {
    const barHeight = (entry.value / max) * (plot.bottom - plot.top);
    const x = plot.left + index * slot + slot * 0.18;
    svg.append(svgElement("rect", {
      x, y: plot.bottom - barHeight, width: slot * 0.64, height: barHeight,
      rx: 5, class: "chart-bar", fill: COLORS[index % COLORS.length],
    }));
    const label = svgElement("text", { x: x + slot * 0.32, y: 199, class: "chart-axis-label", "text-anchor": "middle" });
    label.textContent = entry.label.length > 12 ? `${entry.label.slice(0, 11)}…` : entry.label;
    svg.append(label);
  });
  addLegend(container, values, currency);
}

function arcPath(cx, cy, radius, startAngle, endAngle) {
  const start = { x: cx + radius * Math.cos(startAngle), y: cy + radius * Math.sin(startAngle) };
  const end = { x: cx + radius * Math.cos(endAngle), y: cy + radius * Math.sin(endAngle) };
  const largeArc = endAngle - startAngle > Math.PI ? 1 : 0;
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${radius} ${radius} 0 ${largeArc} 1 ${end.x} ${end.y} Z`;
}

function renderPie(container, entries, donut = false) {
  const total = entries.reduce((sum, entry) => sum + entry.value, 0);
  if (!entries.length || total <= 0) {
    emptyChart(container, "Aucune donnée disponible pour cette répartition.");
    return;
  }
  const svg = createSvg(container, donut ? "Produits par catégorie" : "Commandes par statut");
  const title = svgElement("title");
  title.textContent = t(donut ? "Produits par catégorie" : "Commandes par statut");
  svg.append(title);
  const cx = 210;
  const cy = 112;
  const radius = 84;
  if (donut) {
    const circumference = 2 * Math.PI * radius;
    let offset = 0;
    entries.forEach((entry, index) => {
      const length = (entry.value / total) * circumference;
      svg.append(svgElement("circle", {
        cx, cy, r: radius, fill: "none", stroke: COLORS[index % COLORS.length],
        "stroke-width": 34, "stroke-dasharray": `${length} ${circumference - length}`,
        "stroke-dashoffset": -offset, transform: `rotate(-90 ${cx} ${cy})`,
      }));
      offset += length;
    });
    const center = svgElement("text", { x: cx, y: cy + 5, class: "chart-center-label", "text-anchor": "middle" });
    center.textContent = numberFormat.format(total);
    svg.append(center);
  } else {
    if (entries.length === 1) {
      svg.append(svgElement("circle", { cx, cy, r: radius, fill: COLORS[0] }));
    } else {
      let angle = -Math.PI / 2;
      entries.forEach((entry, index) => {
        const endAngle = angle + (entry.value / total) * Math.PI * 2;
        svg.append(svgElement("path", { d: arcPath(cx, cy, radius, angle, endAngle), fill: COLORS[index % COLORS.length] }));
        angle = endAngle;
      });
    }
  }
  addLegend(container, donut ? entries : entries.map((entry) => ({ ...entry, label: statusLabel(entry.label) })));
}

function renderCharts(model) {
  renderTrend(document.getElementById("orders-overview-chart"), model.months, "orders", "Nombre de commandes par mois");
  renderBars(document.getElementById("revenue-analysis-chart"), model.revenueByCustomer);
  renderPie(document.getElementById("orders-status-chart"), model.ordersByStatus.map((entry) => ({
    label: statusLabel(entry.status), value: entry.value,
  })));
  renderPie(document.getElementById("products-category-chart"), model.productsByCategory, true);
  renderTrend(document.getElementById("monthly-performance-chart"), model.months, "averageOrderValue", "Valeur moyenne des commandes par mois", true);
}

function renderRecentOrders(orders) {
  const body = document.getElementById("recent-orders-table-body");
  if (!body) return;
  if (!orders.length) return setEmptyRow(body, 7, "Aucune commande enregistrée pour le moment.");
  const rows = orders.map((order) => {
    const row = document.createElement("tr");
    addCell(row, order.orderNumber || order.id);
    addCell(row, order.customerName);
    const dateCell = addCell(row, dateLabel(order.displayDate));
    if (order.displayDate) {
      const time = document.createElement("time");
      time.dateTime = `${order.displayDate.getFullYear()}-${String(order.displayDate.getMonth() + 1).padStart(2, "0")}-${String(order.displayDate.getDate()).padStart(2, "0")}`;
      time.textContent = dateLabel(order.displayDate);
      dateCell.replaceChildren(time);
    }
    addCell(row, currency(order.displayTotal));
    setStatusCell(addCell(row, ""), order.paymentStatus);
    setStatusCell(addCell(row, ""), order.normalizedStatus);
    const actionCell = addCell(row, "");
    actionCell.append(viewButton("orders", order.id, `Commande ${order.orderNumber || order.id || ""}`));
    return row;
  });
  body.replaceChildren(...rows);
}

function renderLowStock(products) {
  const body = document.getElementById("low-stock-table-body");
  if (!body) return;
  if (!products.length) return setEmptyRow(body, 5, "Aucun produit n'est sous son seuil minimum.");
  body.replaceChildren(...products.map((product) => {
    const row = document.createElement("tr");
    addCell(row, product.name);
    addCell(row, product.sku);
    addCell(row, product.stock);
    addCell(row, product.minStock);
    const statusCell = addCell(row, "");
    setStatusCell(statusCell, Number(product.stock) === 0 ? "cancelled" : "pending");
      statusCell.querySelector(".status-badge").textContent = t(Number(product.stock) === 0 ? "Rupture" : "Stock faible");
    return row;
  }));
}

function renderCustomers(customers) {
  const body = document.getElementById("customers-table-body");
  const count = document.getElementById("customers-count");
  if (count) count.textContent = numberFormat.format(customers.length);
  if (!body) return;
  if (!customers.length) return setEmptyRow(body, 7, "Aucun client enregistré.");
  body.replaceChildren(...customers.map((customer) => {
    const row = document.createElement("tr");
    addCell(row, customer.name || [customer.firstName, customer.lastName].filter(Boolean).join(" ") || customer.companyName);
    addCell(row, customer.email);
    addCell(row, customer.phone);
    addCell(row, customer.company || customer.companyName || customer.type);
    addCell(row, customer.city);
    addCell(row, dateLabel(parseDateValue(customer.createdAt)));
    addCell(row, "").append(viewButton("customers", customer.id, "Client"));
    return row;
  }));
}

function parseDateValue(value) {
  if (!value) return null;
  const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
  const date = match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function renderProducts(products, suppliers) {
  const body = document.getElementById("products-table-body");
  const count = document.getElementById("products-count");
  if (count) count.textContent = numberFormat.format(products.length);
  if (!body) return;
  if (!products.length) return setEmptyRow(body, 8, "Aucun produit enregistré.");
  const supplierById = new Map(suppliers.filter((supplier) => supplier.id).map((supplier) => [supplier.id, supplier]));
  body.replaceChildren(...products.map((product) => {
    const row = document.createElement("tr");
    addCell(row, product.name);
    addCell(row, product.sku);
    addCell(row, product.category);
    addCell(row, currency(product.price));
    addCell(row, product.stock);
    addCell(row, product.minStock);
    const supplier = supplierById.get(product.supplierId);
    addCell(row, supplier?.name || supplier?.companyName);
    addCell(row, "").append(viewButton("products", product.id, "Produit"));
    return row;
  }));
}

function renderSuppliers(suppliers) {
  const body = document.getElementById("suppliers-table-body");
  const count = document.getElementById("suppliers-count");
  if (count) count.textContent = numberFormat.format(suppliers.length);
  if (!body) return;
  if (!suppliers.length) return setEmptyRow(body, 8, "Aucun fournisseur enregistré.");
  body.replaceChildren(...suppliers.map((supplier) => {
    const row = document.createElement("tr");
    addCell(row, supplier.companyName || supplier.name);
    addCell(row, supplier.contactName || supplier.contact);
    addCell(row, supplier.email);
    addCell(row, supplier.phone);
    addCell(row, supplier.city);
    addCell(row, supplier.category);
    setStatusCell(addCell(row, ""), supplier.status);
    addCell(row, "").append(viewButton("suppliers", supplier.id, "Fournisseur"));
    return row;
  }));
}

function renderOrders(orders) {
  const body = document.getElementById("orders-table-body");
  const count = document.getElementById("orders-count");
  if (count) count.textContent = numberFormat.format(orders.length);
  if (!body) return;
  if (!orders.length) return setEmptyRow(body, 8, "Aucune commande enregistrée.");
  body.replaceChildren(...orders.map((order) => {
    const row = document.createElement("tr");
    addCell(row, order.orderNumber || order.id);
    addCell(row, order.customerName);
    addCell(row, order.employeeId === window.BF?.auth?.current?.()?.employeeId ? "Mon profil" : "—");
    addCell(row, dateLabel(order.displayDate));
    addCell(row, currency(order.displayTotal));
    setStatusCell(addCell(row, ""), order.paymentStatus);
    setStatusCell(addCell(row, ""), order.normalizedStatus);
    addCell(row, "").append(viewButton("orders", order.id, `Commande ${order.orderNumber || order.id || ""}`));
    return row;
  }));
}

function openDetails(type, id) {
  if (!currentModel) return;
  const record = type === "orders"
    ? currentModel.displayOrders.find((item) => item.id === id)
    : currentModel.records[type]?.find((item) => item.id === id);
  if (!record) return;
  const dialog = document.getElementById("record-details-dialog");
  const title = document.getElementById("record-details-title");
  const body = document.getElementById("record-details-body");
  if (!dialog || !title || !body) return;
  title.textContent = type === "orders" ? t("Commande {orderNumber}", { orderNumber: record.orderNumber || record.id })
    : type === "customers" ? record.name || t("Détails du client")
      : type === "products" ? record.name || t("Détails du produit")
        : record.companyName || record.name || t("Détails du fournisseur");
  body.replaceChildren();
  const details = document.createElement("dl");
  details.className = "record-detail-list";
  const fields = type === "orders"
    ? [["Client", record.customerName], ["Date", dateLabel(record.displayDate)], ["Total", currency(record.displayTotal)], ["Paiement", statusLabel(record.paymentStatus)], ["Statut", statusLabel(record.normalizedStatus)], ["Notes", record.notes]]
    : type === "customers"
      ? [["E-mail", record.email], ["Téléphone", record.phone], ["Entreprise", record.company || record.companyName || record.type], ["Ville", record.city]]
      : type === "products"
        ? [["SKU", record.sku], ["Catégorie", record.category], ["Prix", currency(record.price)], ["Stock", record.stock], ["Stock minimum", record.minStock]]
        : [["Contact", record.contactName || record.contact], ["E-mail", record.email], ["Téléphone", record.phone], ["Ville", record.city], ["Statut", record.status]];
  fields.forEach(([label, value]) => {
    if (value === undefined || value === null || value === "") return;
    const term = document.createElement("dt");
    term.textContent = t(label);
    const detail = document.createElement("dd");
    detail.textContent = String(value);
    details.append(term, detail);
  });
  body.append(details);
  if (type === "orders") {
    const heading = document.createElement("h3");
    heading.textContent = t("Articles");
    const list = document.createElement("ul");
    list.className = "order-detail-items";
    (Array.isArray(record.items) ? record.items : []).forEach((item) => {
      const line = document.createElement("li");
      const quantity = Number.isFinite(Number(item.quantity)) ? numberFormat.format(Number(item.quantity)) : "—";
      line.textContent = `${text(item.productName || item.productId)} · ${quantity} × ${currency(item.unitPrice ?? item.price)}`;
      list.append(line);
    });
    body.append(heading, list);
  }
  if (typeof dialog.showModal === "function") dialog.showModal();
  else dialog.setAttribute("open", "");
}

function renderModel(model) {
  currentModel = model;
  const status = document.getElementById("dashboard-data-status");
  if (status) status.hidden = true;
  renderKpis(model);
  renderCharts(model);
  renderRecentOrders(model.recentOrders);
  renderLowStock(model.lowStockProducts);
  renderCustomers(model.records.customers);
  renderProducts(model.records.products, model.records.suppliers);
  renderSuppliers(model.records.suppliers);
  renderOrders(model.displayOrders);
}

function setUnavailable(message) {
  currentModel = null;
  const status = document.getElementById("dashboard-data-status");
  if (status) {
    status.textContent = t(message);
    status.hidden = false;
  }
  ["total-customers", "total-products", "total-suppliers", "total-orders", "total-revenue", "total-low-stock"]
    .forEach((id) => { const element = document.getElementById(id); if (element) element.textContent = "—"; });
  ["orders-overview-chart", "revenue-analysis-chart", "orders-status-chart", "products-category-chart", "monthly-performance-chart"]
    .forEach((id) => { const chart = document.getElementById(id); if (chart) emptyChart(chart, message); });
}

function refreshDashboard() {
  const result = getDashboardModel();
  if (!result.success) return setUnavailable("Les données du tableau de bord ne sont pas disponibles avec cette session.");
  renderModel(result.model);
}

export function initializeDashboard() {
  const userName = window.BF?.auth?.current?.()?.name || "Utilisateur";
  const welcome = document.getElementById("welcome-title");
  if (welcome) welcome.textContent = t("Bonjour, {name}", { name: userName });
  const currentDate = document.getElementById("current-date");
  if (currentDate) {
    const today = new Date();
    currentDate.dateTime = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    currentDate.textContent = formatDate(today, { dateStyle: "full" });
  }

  initializeUserNavigation();
  if (!dashboardInitialized) {
    document.addEventListener("click", (event) => {
      const recordButton = event.target.closest("[data-view-record]");
      const moduleDetailHandled = recordButton
        && ["customers", "products", "suppliers", "orders"].includes(recordButton.dataset.viewRecord)
        && recordButton.closest(`#${recordButton.dataset.viewRecord}`);
      if (recordButton && !moduleDetailHandled) {
        openDetails(recordButton.dataset.viewRecord, recordButton.dataset.recordId);
      }
      if (event.target.matches("[data-dialog-close]")) event.target.closest("dialog")?.close?.();
    });
    document.getElementById("record-details-dialog")?.addEventListener("click", (event) => {
      if (event.target === event.currentTarget) event.currentTarget.close?.();
    });
    window.addEventListener("bizflow:data-changed", refreshDashboard);
    window.addEventListener("bizflow:language-changed", updateDashboardHeader);
    dashboardInitialized = true;
  }
  refreshDashboard();
}

function updateDashboardHeader() {
  const userName = window.BF?.auth?.current?.()?.name || "Utilisateur";
  const welcome = document.getElementById("welcome-title");
  if (welcome) welcome.textContent = t("Bonjour, {name}", { name: userName });
  const date = document.getElementById("current-date");
  if (date) date.textContent = formatDate(new Date(), { dateStyle: "full" });
}
