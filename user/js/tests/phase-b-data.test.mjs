import fs from "node:fs/promises";
import vm from "node:vm";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const storageMap = new Map();
const localStorage = {
  getItem(key) { return storageMap.has(key) ? storageMap.get(key) : null; },
  setItem(key, value) { storageMap.set(key, String(value)); },
  removeItem(key) { storageMap.delete(key); },
};

const context = vm.createContext({
  console,
  Date,
  JSON,
  Map,
  Set,
  Object,
  Number,
  Array,
  Error,
  localStorage,
});
context.window = context;
context.localStorage = localStorage;
context.addEventListener = () => {};
context.dispatchEvent = () => {};
context.CustomEvent = function CustomEvent(type, options) { this.type = type; this.detail = options?.detail; };
context.setTimeout = (callback) => { callback(); return 1; };
context.clearTimeout = () => {};

storageMap.set("bizflow_user_customers", JSON.stringify([
  { id: "CUS-LEGACY-1", firstName: "Legacy", lastName: "Customer", email: "legacy@example.ma", phone: "+212 600 00 00 01" },
]));
storageMap.set("bizflow_user_products", JSON.stringify([
  { id: "PRD-LEGACY-1", name: "Legacy Product", sku: "LEGACY-SKU-1", price: 100, stock: 5, supplierId: "SUP-LEGACY-1" },
]));
storageMap.set("bizflow_user_suppliers", JSON.stringify([
  { id: "SUP-LEGACY-1", companyName: "Legacy Supplier", contactName: "Legacy Contact", email: "supplier@example.ma", phone: "+212 600 00 00 02" },
]));
storageMap.set("bizflow_user_employees", JSON.stringify([
  { id: "EMP-LEGACY-1", firstName: "Legacy", lastName: "Employee", email: "employee@example.ma", position: "Commercial" },
]));
storageMap.set("bizflow_user_orders", JSON.stringify([
  { id: "ORD-LEGACY-1", orderNumber: "ORD-LEGACY-001", customerId: "CUS-LEGACY-1", employeeId: "EMP-LEGACY-1", orderDate: "2026-12-11T10:00:00Z", status: "processing", items: [{ productId: "PRD-LEGACY-1", quantity: 2, unitPrice: 100, subtotal: 200 }], total: 200 },
]));

const seedSource = await fs.readFile(new URL("../../../data/seed.js", import.meta.url), "utf8");
const storageSource = await fs.readFile(new URL("../../../shared/js/storage.js", import.meta.url), "utf8");
vm.runInContext(seedSource, context, { filename: "data/seed.js" });
vm.runInContext(storageSource, context, { filename: "shared/js/storage.js" });

const shared = context.BF?.storage;
assert(shared, "Shared storage must be available");

for (let run = 0; run < 3; run += 1) {
  shared.migrateLegacyUserData();
}

for (const entity of ["customers", "products", "suppliers", "employees", "orders"]) {
  const records = shared.all(entity);
  const ids = records.map((record) => record.id);
  assert(new Set(ids).size === ids.length, `Identifiers must be unique for ${entity}`);
}

assert(shared.all("customers").some((record) => record.id === "CUS-LEGACY-1"), "Legacy customer must be migrated");
assert(shared.all("products").some((record) => record.id === "PRD-LEGACY-1"), "Legacy product must be migrated");
assert(shared.all("suppliers").some((record) => record.id === "SUP-LEGACY-1"), "Legacy supplier must be migrated");
assert(shared.all("employees").some((record) => record.id === "EMP-LEGACY-1"), "Legacy employee must be migrated");
assert(shared.all("orders").some((record) => record.id === "ORD-LEGACY-1"), "Legacy order must be migrated");

const customers = new Set(shared.all("customers").map((record) => record.id));
const employees = new Set(shared.all("employees").map((record) => record.id));
const products = new Map(shared.all("products").map((record) => [record.id, record]));
const suppliers = new Set(shared.all("suppliers").map((record) => record.id));

for (const product of products.values()) {
  if (product.supplierId) assert(suppliers.has(product.supplierId), `Unknown supplier in ${product.id}`);
}
for (const order of shared.all("orders")) {
  assert(customers.has(order.customerId), `Unknown customer in ${order.id}`);
  assert(employees.has(order.employeeId), `Unknown employee in ${order.id}`);
  for (const item of order.items || []) {
    assert(products.has(item.productId), `Unknown product in ${order.id}`);
  }
}

const userSession = {
  username: "user",
  role: "user",
  name: "Utilisateur",
  loginAt: new Date().toISOString(),
  expiresAt: new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString(),
};
storageMap.set("bizflow_session", JSON.stringify(userSession));

const authSource = await fs.readFile(new URL("../../../shared/js/auth.js", import.meta.url), "utf8");
vm.runInContext(authSource, context, { filename: "shared/js/auth.js" });
const session = context.BF.auth.current();
assert(session?.role === "user", "User session must remain valid");
assert(!Object.hasOwn(session, "employeeId"), "Missing employeeId must not be invented");

globalThis.window = { localStorage };
const employeeModule = await import("../services/employee.service.js");
const missingMapping = employeeModule.getOwnEmployeeProfile();
assert(missingMapping.error === "EMPLOYEE_ID_UNAVAILABLE", "User without employeeId must be rejected");
assert(employeeModule.getEmployeeListForUser().error === "PERMISSION_DENIED", "User must not receive the Employee list");

const mappedSession = { ...userSession, employeeId: "EMP-LEGACY-1" };
storageMap.set("bizflow_session", JSON.stringify(mappedSession));
const mappedProfile = employeeModule.getOwnEmployeeProfile();
assert(mappedProfile.success && mappedProfile.record.id === "EMP-LEGACY-1", "Explicit employee mapping must resolve only the matching profile");

console.info("[BizFlow] Phase B shared data and migration test suite passed.");
