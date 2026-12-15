import assert from "node:assert/strict";
import { buildDashboardModel, getDashboardModel } from "../services/dashboard.service.js";

const now = new Date(2026, 11, 11, 12);
const datasets = {
  customers: [
    { id: "CUS-1", name: "Atlas" },
    { id: "CUS-2", firstName: "Samira", lastName: "Idrissi" },
  ],
  products: [
    { id: "PRD-1", name: "Low", stock: 2, minStock: 3, category: "Tools" },
    { id: "PRD-2", name: "At threshold", stock: 4, minStock: 4, category: "Tools" },
    { id: "PRD-3", name: "No threshold", stock: 1 },
  ],
  suppliers: [{ id: "SUP-1" }],
  orders: [
    { id: "ORD-1", orderNumber: "BF-1", customerId: "CUS-1", date: "2026-12-02", status: "completed", paymentStatus: "paid", total: 120 },
    { id: "ORD-2", customerId: "CUS-2", orderDate: "2026-11-05", status: "processing", items: [{ quantity: 2, unitPrice: 30 }] },
    { id: "ORD-3", customerId: "CUS-1", createdAt: "2026-10-05", status: "cancelled", total: 500 },
    { id: "ORD-4", status: "pending", total: "not-a-number" },
  ],
};

const model = buildDashboardModel(datasets, now);
assert.deepEqual(model.kpis, { customers: 2, products: 3, suppliers: 1, orders: 4, revenue: 180, lowStock: 2 });
assert.equal(model.recentOrders[0].id, "ORD-1");
assert.equal(model.recentOrders[1].displayTotal, 60, "Missing total should fall back to valid item calculations");
assert.equal(model.recentOrders[1].customerName, "Samira Idrissi");
assert.equal(model.productsByCategory.find((entry) => entry.label === "Non catégorisé").value, 1);
assert.equal(model.ordersByStatus.find((entry) => entry.status === "pending").value, 2);
assert.equal(model.months.length, 6);
assert.equal(model.months.find((month) => month.key === "2026-12").orders, 1);
assert.equal(model.months.find((month) => month.key === "2026-12").averageOrderValue, 120);
assert.equal(model.revenueByCustomer.find((entry) => entry.label === "Atlas").value, 120);
assert.equal(Object.hasOwn(model, "employees"), false, "Dashboard model must not include employee records");

const empty = buildDashboardModel({}, now);
assert.deepEqual(empty.kpis, { customers: 0, products: 0, suppliers: 0, orders: 0, revenue: 0, lowStock: 0 });
assert.deepEqual(empty.recentOrders, []);
assert.deepEqual(empty.productsByCategory, []);
assert.equal(empty.months.length, 6);

const malformed = buildDashboardModel({
  customers: [null, {}, { id: "CUS-OK" }],
  products: [null, { id: "PRD-OK", stock: -1, minStock: 2 }, { id: "PRD-2", stock: 2, minStock: "bad" }],
  suppliers: "invalid",
  orders: [null, { id: "ORD-BAD", date: "not a date", total: "bad", items: [{ quantity: -1, price: 50 }] }],
}, now);
assert.equal(malformed.kpis.customers, 1);
assert.equal(malformed.kpis.products, 2);
assert.equal(malformed.kpis.suppliers, 0);
assert.equal(malformed.kpis.orders, 1);
assert.equal(malformed.kpis.revenue, 0);
assert.equal(malformed.recentOrders[0].displayDate, null);
assert.equal(malformed.recentOrders[0].displayTotal, null);

const readCalls = [];
globalThis.window = {
  BF: {
    auth: { current: () => ({ role: "user" }) },
    permissions: { can: (entity, action, role) => role === "user" && action === "read" && entity !== "employees" },
    storage: {
      all(entity) {
        readCalls.push(entity);
        if (entity === "employees") throw new Error("Employee collection must never be requested");
        return datasets[entity];
      },
    },
  },
};
const serviceResult = getDashboardModel(now);
assert.equal(serviceResult.success, true);
assert.deepEqual(readCalls, ["customers", "products", "suppliers", "orders"]);
assert.equal(Object.hasOwn(serviceResult.model, "employees"), false);

console.info("[BizFlow] Dashboard calculations and permitted data access passed.");
