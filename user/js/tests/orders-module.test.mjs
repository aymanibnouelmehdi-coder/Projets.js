import assert from "node:assert/strict";
import {
  normalizeOrder, filterOrders, sortOrders, paginateOrders, orderDetailFields,
  canCreateOrders, calculateDraftLine, buildOrdersPdf,
} from "../modules/orders.js";

const customers = [
  { id: "C1", firstName: "Élodie", lastName: "Martin" },
  { id: "C2", name: "Atlas SARL" },
];
const session = { role: "user", employeeId: "E1" };
const orders = [
  normalizeOrder({ id: "O1", orderNumber: "ORD-002", customerId: "C1", employeeId: "E1", date: "2026-04-03", total: 150, status: "pending", paymentStatus: "paid", items: [{ productId: "P1", productName: "Clavier", quantity: 2, unitPrice: 75 }] }, customers, session),
  normalizeOrder({ id: "O2", orderNumber: "ORD-001", customerId: "C2", employeeId: "E2", orderDate: "2026-03-02", total: "40", status: "completed", paymentStatus: "pending" }, customers, session),
  normalizeOrder({ id: "O3", customerId: "UNKNOWN", status: "pending", total: "malformed", date: "bad" }, customers, session),
];

assert.equal(orders[0].customerName, "Élodie Martin");
assert.equal(orders[0].dateKey, "2026-04-03");
assert.equal(orders[1].customerName, "Atlas SARL");
assert.equal(orders[1].employeeName, "—", "Other employee identity is not revealed");
assert.equal(orders[2].customerName, "Client indisponible");
assert.equal(orders[2].total, null);
assert.equal(orders[2].date, null);
assert.deepEqual(filterOrders(orders, { search: "élODIE" }).map((order) => order.id), ["O1"]);
assert.deepEqual(filterOrders(orders, { search: "ord-001" }).map((order) => order.id), ["O2"]);
assert.deepEqual(filterOrders(orders, { status: "pending", paymentStatus: "paid", dateFrom: "2026-04-01", dateTo: "2026-04-30" }).map((order) => order.id), ["O1"]);
assert.deepEqual(filterOrders(orders, { dateFrom: "2026-04-04" }), []);
assert.deepEqual(sortOrders(orders, "total", "asc").map((order) => order.id), ["O2", "O1", "O3"]);
assert.deepEqual(sortOrders(orders, "orderNumber", "desc").map((order) => order.orderNumber), ["ORD-002", "ORD-001", "O3"]);
assert.equal(paginateOrders(orders, 2, 10).currentPage, 1);
assert.equal(paginateOrders(orders, 10, 10).records.length, 3);
assert.deepEqual(paginateOrders([], 7, 50), { records: [], currentPage: 0, totalPages: 0, pageSize: 50 });
assert.ok(orderDetailFields(orders[0]).some(([label, value]) => label === "N° de commande" && value === "ORD-002"));
assert.ok(!orderDetailFields(orders[1]).some(([label]) => label === "Employé"), "Foreign employee details remain hidden");
const filteredOrders = filterOrders(orders, { search: "élODIE" });
const ordersPdf = buildOrdersPdf(filteredOrders);
assert.equal(ordersPdf.filename, "commandes");
assert.equal(ordersPdf.rows.length, 1, "PDF rows respect the active order filter");
assert.equal(ordersPdf.rows[0][1], "Élodie Martin");
assert.ok(ordersPdf.rows[0][6].includes("Clavier"));

assert.equal(canCreateOrders({ role: "user" }), false);
assert.equal(canCreateOrders({ role: "user", employeeId: "" }), false);
assert.equal(canCreateOrders({ role: "user", employeeId: "E1" }), true);
assert.equal(canCreateOrders({ role: "admin", employeeId: "E1" }), false);
assert.deepEqual(calculateDraftLine({ price: 12.5, stock: 3 }, 2), { valid: true, price: 12.5, subtotal: 25, stock: 3 });
assert.equal(calculateDraftLine({ price: 12.5, stock: 1 }, 2).valid, false);
assert.equal(calculateDraftLine({ price: "bad", stock: 4 }, 1).valid, false);
assert.equal(calculateDraftLine({ price: 12, stock: "unknown" }, 1).valid, true, "Malformed stock is left to the authoritative order service");
assert.equal(calculateDraftLine({ price: 12, stock: 2 }, 1.5).valid, false);

console.info("[BizFlow] Orders module normalization, search, filters, sorting, pagination, details and draft validation passed.");
