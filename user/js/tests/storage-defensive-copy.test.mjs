import assert from "node:assert/strict";
import fs from "node:fs/promises";

const values = new Map();
const localStorage = {
  getItem(key) { return values.has(key) ? values.get(key) : null; },
  setItem(key, value) { values.set(key, String(value)); },
  removeItem(key) { values.delete(key); },
};
globalThis.localStorage = localStorage;
globalThis.CustomEvent = class CustomEvent { constructor(type) { this.type = type; } };
globalThis.window = { localStorage, addEventListener() {}, dispatchEvent() {} };
for (const path of ["../../../data/seed.js", "../../../shared/js/auth.js", "../../../shared/js/permissions.js", "../../../shared/js/storage.js"]) {
  const source = await fs.readFile(new URL(path, import.meta.url), "utf8");
  new Function("window", source)(window);
}

const storage = window.BF.storage;
const session = (role, employeeId) => values.set("bizflow_session", JSON.stringify({
  username: role, role, name: role === "admin" ? "Admin" : "User",
  loginAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 3600000).toISOString(),
  ...(employeeId ? { employeeId } : {}),
}));
session("admin");

const fixtures = {
  customers: [{ id: "CUS-1", name: "Client" }],
  products: [{ id: "PRD-1", name: "Produit", price: 50, stock: 5, nested: { tags: ["original"] } }],
  suppliers: [{ id: "SUP-1", name: "Fournisseur" }],
  employees: [{ id: "EMP-1", name: "Employé" }],
  orders: [{ id: "ORD-OLD", orderNumber: "ORD-OLD", items: [{ productId: "PRD-1", quantity: 1, meta: { labels: ["original"] } }], metadata: { source: "fixture" } }],
};
for (const [entity, records] of Object.entries(fixtures)) assert.deepEqual(storage.replace(entity, records), records);

const listedProducts = storage.all("products");
listedProducts[0].price = 999;
listedProducts[0].nested.tags.push("tampered");
assert.equal(storage.get("products", "PRD-1").price, 50);
assert.deepEqual(storage.get("products", "PRD-1").nested.tags, ["original"]);

const listedOrders = storage.all("orders");
listedOrders[0].metadata.source = "tampered";
listedOrders[0].items[0].quantity = 99;
listedOrders[0].items[0].meta.labels.push("tampered");
assert.equal(storage.get("orders", "ORD-OLD").items[0].quantity, 1);
assert.deepEqual(storage.get("orders", "ORD-OLD").items[0].meta.labels, ["original"]);
assert.equal(storage.get("orders", "ORD-OLD").metadata.source, "fixture");

const fromGet = storage.get("orders", "ORD-OLD");
fromGet.items[0].meta.labels[0] = "changed";
assert.equal(storage.get("orders", "ORD-OLD").items[0].meta.labels[0], "original");
const fromFind = storage.findByIdResult("orders", "ORD-OLD");
fromFind.record.metadata.source = "changed";
assert.equal(storage.get("orders", "ORD-OLD").metadata.source, "fixture");

const insertedInput = { name: "Inserted", nested: { flags: ["safe"] } };
const inserted = storage.insert("products", insertedInput);
insertedInput.nested.flags.push("input mutation");
inserted.nested.flags.push("return mutation");
assert.deepEqual(storage.get("products", inserted.id).nested.flags, ["safe"]);

const patchInput = { nested: { flags: ["updated"] } };
const updated = storage.update("products", "PRD-1", patchInput);
patchInput.nested.flags.push("input mutation");
updated.nested.flags.push("return mutation");
assert.deepEqual(storage.get("products", "PRD-1").nested.flags, ["updated"]);

const replacement = [{ id: "PRD-REPLACED", nested: { rows: [{ value: "stored" }] } }];
const replaceResult = storage.replace("products", replacement);
replacement[0].nested.rows[0].value = "input changed";
replaceResult[0].nested.rows[0].value = "return changed";
assert.equal(storage.get("products", "PRD-REPLACED").nested.rows[0].value, "stored");

// Restore the valid linked fixture as Admin before exercising the User write boundary.
storage.replace("customers", fixtures.customers);
storage.replace("products", [{ id: "PRD-1", name: "Produit", price: 50, stock: 5 }]);
storage.replace("employees", fixtures.employees);
storage.replace("orders", []);
session("user", "EMP-1");

const exposed = storage.all("products")[0];
exposed.price = 999;
exposed.stock = 500;
assert.equal(storage.get("products", "PRD-1").price, 50, "User read mutation cannot alter stored price");
assert.equal(storage.get("products", "PRD-1").stock, 5, "User read mutation cannot alter stored stock");

const orderService = await import("../services/order.service.js");
const created = orderService.createOrder({
  customerId: "CUS-1", employeeId: "EMP-1",
  items: [{ productId: "PRD-1", quantity: 2, unitPrice: 1, subtotal: 2 }],
});
assert.equal(created.success, true, "Valid User order creation still works");
assert.equal(created.record.items[0].unitPrice, 50, "Persisted order uses the unmodified stored price");
assert.equal(created.record.total, 100);
assert.equal(storage.get("products", "PRD-1").stock, 3, "Valid order decrements the actual stored stock");
created.record.items[0].unitPrice = 0;
created.record.items[0].meta = { nested: ["changed"] };
created.record.items.push({ productId: "PRD-1", quantity: 99 });
created.record.total = 0;
const persisted = storage.get("orders", created.record.id);
assert.equal(persisted.total, 100, "Mutating returned validated order cannot change persisted total");
assert.equal(persisted.items.length, 1);
assert.equal(persisted.items[0].unitPrice, 50, "Nested persisted item remains detached");

session("admin");
const adminRecord = storage.insert("products", { name: "Admin CRUD", nested: { ok: true } });
assert.equal(storage.update("products", adminRecord.id, { name: "Updated" }).name, "Updated");
assert.equal(storage.remove("products", adminRecord.id), true);
assert.equal(storage.get("products", adminRecord.id), null);

console.info("[BizFlow] Shared storage defensive-copy and order price-integrity tests passed.");
