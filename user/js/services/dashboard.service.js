import { getAllRecords } from "./data.service.js";
import { formatDate } from "../i18n/i18n.js";

const isRecord = (value) => Boolean(value && typeof value === "object" && !Array.isArray(value));
const finiteNonNegative = (value) => value !== null && value !== undefined && value !== ""
  && Number.isFinite(Number(value)) && Number(value) >= 0;

function parseDate(value) {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value !== "string" || !value.trim()) return null;
  const dateOnly = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  const parsed = dateOnly
    ? new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]))
    : new Date(value);
  if (dateOnly && (parsed.getFullYear() !== Number(dateOnly[1])
    || parsed.getMonth() !== Number(dateOnly[2]) - 1
    || parsed.getDate() !== Number(dateOnly[3]))) return null;
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function orderDate(order) {
  return parseDate(order.date ?? order.orderDate ?? order.createdAt);
}

function normalizeStatus(value) {
  const status = typeof value === "string" ? value.trim().toLowerCase() : "";
  const aliases = {
    delivered: "completed",
    confirmed: "pending",
    processing: "pending",
    canceled: "cancelled",
    annulee: "cancelled",
  };
  const normalized = aliases[status] ?? status;
  return ["pending", "completed", "cancelled"].includes(normalized) ? normalized : "other";
}

function orderTotal(order) {
  if (finiteNonNegative(order.total)) return Number(order.total);
  if (!Array.isArray(order.items) || order.items.length === 0) return null;
  let total = 0;
  for (const item of order.items) {
    if (!isRecord(item) || !finiteNonNegative(item.quantity) || Number(item.quantity) <= 0
      || !finiteNonNegative(item.unitPrice ?? item.price)) return null;
    total += Number(item.quantity) * Number(item.unitPrice ?? item.price);
  }
  return Number.isFinite(total) ? Math.round(total * 100) / 100 : null;
}

function monthKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function monthSeries(now, count = 6) {
  const first = new Date(now.getFullYear(), now.getMonth() - count + 1, 1);
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(first.getFullYear(), first.getMonth() + index, 1);
    return {
      key: monthKey(date),
      label: formatDate(date, { month: "short" }),
      orders: 0,
      revenue: 0,
      orderValueTotal: 0,
      orderValueCount: 0,
    };
  });
}

function customerName(customer) {
  return customer.name
    || [customer.firstName, customer.lastName].filter((part) => typeof part === "string" && part.trim()).join(" ")
    || customer.companyName
    || customer.company
    || "Client sans nom";
}

export function buildDashboardModel(datasets, now = new Date()) {
  const validRecords = (items) => Array.isArray(items)
    ? items.filter((item) => isRecord(item) && typeof item.id === "string" && item.id.trim())
    : [];
  const customers = validRecords(datasets?.customers);
  const products = validRecords(datasets?.products);
  const suppliers = validRecords(datasets?.suppliers);
  const orders = validRecords(datasets?.orders);
  const customerById = new Map(customers.filter((customer) => customer.id).map((customer) => [customer.id, customer]));

  const lowStockProducts = products
    .filter((product) => finiteNonNegative(product.stock) && finiteNonNegative(product.minStock)
      && Number(product.stock) <= Number(product.minStock))
    .sort((a, b) => Number(a.stock) - Number(b.stock));

  const statusCounts = new Map();
  const monthly = new Map(monthSeries(now).map((month) => [month.key, month]));
  const revenueByCustomer = new Map();
  let revenue = 0;

  for (const order of orders) {
    const status = normalizeStatus(order.status);
    statusCounts.set(status, (statusCounts.get(status) || 0) + 1);
    const total = orderTotal(order);
    const isRevenueOrder = status !== "cancelled" && total !== null;
    const date = orderDate(order);
    if (date) {
      const month = monthly.get(monthKey(date));
      if (month) {
        month.orders += 1;
        if (isRevenueOrder) {
          month.revenue += total;
          month.orderValueTotal += total;
          month.orderValueCount += 1;
        }
      }
    }
    if (!isRevenueOrder) continue;
    revenue += total;
    const customer = customerById.get(order.customerId);
    const key = order.customerId || "unknown-customer";
    const current = revenueByCustomer.get(key) || { label: customer ? customerName(customer) : "Client inconnu", value: 0 };
    current.value += total;
    revenueByCustomer.set(key, current);
  }

  const categoryCounts = new Map();
  for (const product of products) {
    const category = typeof product.category === "string" && product.category.trim()
      ? product.category.trim()
      : "Non catégorisé";
    categoryCounts.set(category, (categoryCounts.get(category) || 0) + 1);
  }

  const months = [...monthly.values()].map((month) => ({
    ...month,
    revenue: Math.round(month.revenue * 100) / 100,
    averageOrderValue: month.orderValueCount ? month.orderValueTotal / month.orderValueCount : 0,
  }));
  const displayOrders = [...orders]
    .sort((a, b) => (orderDate(b)?.getTime() ?? -Infinity) - (orderDate(a)?.getTime() ?? -Infinity))
    .map((order) => ({
      ...order,
      displayDate: orderDate(order),
      displayTotal: orderTotal(order),
      customerName: customerById.has(order.customerId) ? customerName(customerById.get(order.customerId)) : "Client inconnu",
      normalizedStatus: normalizeStatus(order.status),
    }));
  const recentOrders = displayOrders.slice(0, 8);

  return {
    kpis: {
      customers: customers.length,
      products: products.length,
      suppliers: suppliers.length,
      orders: orders.length,
      revenue: Math.round(revenue * 100) / 100,
      lowStock: lowStockProducts.length,
    },
    recentOrders,
    displayOrders,
    records: { customers, products, suppliers },
    lowStockProducts,
    ordersByStatus: [...statusCounts].map(([status, value]) => ({ status, value })),
    productsByCategory: [...categoryCounts].map(([label, value]) => ({ label, value })),
    revenueByCustomer: [...revenueByCustomer.values()].sort((a, b) => b.value - a.value).slice(0, 6),
    months,
  };
}

export function getDashboardModel(now = new Date()) {
  const entities = ["customers", "products", "suppliers", "orders"];
  const datasets = {};
  for (const entity of entities) {
    const result = getAllRecords(entity);
    if (!result.success) return { success: false, error: result.error, model: null };
    datasets[entity] = result.records;
  }
  return { success: true, error: null, model: buildDashboardModel(datasets, now) };
}
