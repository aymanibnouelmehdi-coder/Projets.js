import fs from "node:fs/promises";

const storageMap = new Map();
let failSharedWrite = false;
const localStorage = {
  getItem(key) { return storageMap.has(key) ? storageMap.get(key) : null; },
  setItem(key, value) {
    if (failSharedWrite && key === "bizflow_db_v1") throw new Error("Simulated storage failure");
    storageMap.set(key, String(value));
  },
  removeItem(key) { storageMap.delete(key); },
};
globalThis.window = { localStorage, addEventListener() {}, dispatchEvent() {} };
globalThis.localStorage = localStorage;
globalThis.CustomEvent = class CustomEvent { constructor(type) { this.type = type; } };

for (const path of ["../../../data/seed.js", "../../../shared/js/auth.js", "../../../shared/js/permissions.js", "../../../shared/js/storage.js"]) {
  const source = await fs.readFile(new URL(path, import.meta.url), "utf8");
  new Function("window", source)(globalThis.window);
}

const now = Date.now();
function setSession(role, employeeId) {
  storageMap.set("bizflow_session", JSON.stringify({
    username: role,
    role,
    name: role === "admin" ? "Administrateur" : "Utilisateur",
    loginAt: new Date(now).toISOString(),
    expiresAt: new Date(now + 8 * 60 * 60 * 1000).toISOString(),
    ...(employeeId ? { employeeId } : {}),
  }));
}
function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const crud = await import("../services/crud.service.js");
const data = await import("../services/data.service.js");
const customer = await import("../services/customer.service.js");
const product = await import("../services/product.service.js");
const supplier = await import("../services/supplier.service.js");
const employee = await import("../services/employee.service.js");
const order = await import("../services/order.service.js");
const permissions = window.BF.permissions;
const entities = ["customers", "products", "suppliers", "employees", "orders"];

setSession("admin");
for (const entity of entities) {
  assert(permissions.can(entity, "read", "admin"), `Admin can read ${entity}`);
  assert(permissions.can(entity, "create", "admin"), `Admin can create ${entity}`);
  assert(permissions.can(entity, "update", "admin"), `Admin can update ${entity}`);
  assert(permissions.can(entity, "delete", "admin"), `Admin can delete ${entity}`);
  assert(crud.getAll(entity).success, `Admin service can list ${entity}`);
  const created = crud.create(entity, { name: `${entity} test` });
  assert(created.success, `Admin service can create ${entity}`);
  assert(crud.getById(entity, created.record.id).success, `Admin service can read ${entity} by ID`);
  assert(crud.update(entity, created.record.id, { name: `${entity} updated` }).success, `Admin service can update ${entity}`);
  assert(crud.remove(entity, created.record.id).success, `Admin service can delete ${entity}`);
  const direct = window.BF.storage.insert(entity, { name: `${entity} direct storage record` });
  assert(window.BF.storage.get(entity, direct.id), `Admin direct storage can read ${entity}`);
  assert(window.BF.storage.update(entity, direct.id, { name: `${entity} direct update` }).name === `${entity} direct update`, `Admin direct storage can update ${entity}`);
  assert(window.BF.storage.remove(entity, direct.id), `Admin direct storage can delete ${entity}`);
}

const seed = {
  customers: [{ id: "CUS-1", name: "Customer" }],
  products: [{ id: "PRD-1", name: "Product", price: 25, stock: 8, supplierId: "SUP-1" }],
  suppliers: [{ id: "SUP-1", name: "Supplier" }],
  employees: [{ id: "EMP-1", firstName: "User", lastName: "Employee", email: "user@example.ma" }, { id: "EMP-2", name: "Other employee" }],
  orders: [],
};
for (const entity of entities) assert(data.saveDataset(entity, seed[entity]).success, `Admin can seed ${entity}`);
const beforeDirectUserCalls = Object.fromEntries(entities.map((entity) => [entity, JSON.stringify(window.BF.storage.all(entity))]));

setSession("user", "EMP-1");
for (const entity of ["customers", "products", "suppliers", "orders"]) {
  assert(permissions.can(entity, "read", "user"), `User can read ${entity}`);
  assert(data.getAllRecords(entity).success, `User service can read ${entity}`);
  assert(!permissions.can(entity, "update", "user"), `User cannot update ${entity}`);
  assert(!permissions.can(entity, "delete", "user"), `User cannot delete ${entity}`);
}
assert(permissions.can("orders", "create", "user"), "User can create orders");
assert(!permissions.can("customers", "create", "user"), "User cannot create customers");
assert(!permissions.can("products", "create", "user"), "User cannot create products");
assert(!permissions.can("suppliers", "create", "user"), "User cannot create suppliers");
assert(!permissions.can("employees", "read", "user"), "User has no employee collection read permission");
assert(permissions.canAccess("employees", "read", seed.employees[0]), "User can access their own employee profile");
assert(!permissions.canAccess("employees", "read", seed.employees[1]), "User cannot access another employee profile");

assert(employee.getOwnEmployeeProfile().record.id === "EMP-1", "User can read only their own profile");
assert(data.getAllRecords("employees").error === "PERMISSION_DENIED", "User cannot retrieve the complete employee collection");
assert(data.getRecordById("employees", "EMP-2").error === "PERMISSION_DENIED", "User cannot retrieve another employee by ID");
assert(employee.getEmployeeListForUser().error === "PERMISSION_DENIED", "User employee list endpoint is denied");

function assertStorageDenied(action, label) {
  let denied = false;
  try { action(); } catch (error) { denied = error.code === "PERMISSION_DENIED"; }
  assert(denied, `${label} must be rejected by shared storage`);
}
for (const entity of entities) {
  assertStorageDenied(() => window.BF.storage.insert(entity, { name: "direct User insert" }), `Direct insert for ${entity}`);
  assertStorageDenied(() => window.BF.storage.update(entity, "CUS-1", { stock: 999 }), `Direct update for ${entity}`);
  assertStorageDenied(() => window.BF.storage.remove(entity, "CUS-1"), `Direct delete for ${entity}`);
  assertStorageDenied(() => window.BF.storage.replace(entity, []), `Direct dataset replacement for ${entity}`);
}
assertStorageDenied(() => window.BF.storage.reset(), "Direct database reset");
let transactionCallbackRan = false;
assertStorageDenied(() => window.BF.storage.transaction(() => { transactionCallbackRan = true; }), "Direct transaction");
assert(!transactionCallbackRan, "Denied transaction must not invoke its callback");
assertStorageDenied(() => window.BF.storage.insert("orders", { customerId: "CUS-1" }), "Direct order insert bypass");
assertStorageDenied(() => window.BF.storage.all("employees"), "Employee collection read");
assertStorageDenied(() => window.BF.storage.migrateLegacyUserData(), "Direct legacy migration mutation");
assert(window.BF.storage.get("employees", "EMP-2") === null, "Direct storage get cannot expose another employee");
assert(window.BF.storage.get("employees", "EMP-1")?.id === "EMP-1", "Direct storage get permits only the mapped employee");
assert(window.BF.storage.findByIdResult("employees", "EMP-2").error === "PERMISSION_DENIED", "Direct targeted lookup cannot expose another employee");
setSession("admin");
for (const entity of entities) {
  assert(JSON.stringify(window.BF.storage.all(entity)) === beforeDirectUserCalls[entity], `Denied User calls leave ${entity} unchanged`);
}
setSession("user", "EMP-1");

for (const result of [
  customer.createCustomer({}), product.createProduct({}), supplier.createSupplier({}),
  employee.createEmployee({}), crud.create("employees", { name: "forbidden" }),
]) assert(!result.success && result.error === "PERMISSION_DENIED", "User create mutation is denied before validation");

for (const entity of entities) {
  assert(!crud.update(entity, "CUS-1", { name: "forbidden" }).success, `User cannot update ${entity}`);
  assert(!crud.remove(entity, "CUS-1").success, `User cannot delete ${entity}`);
  assert(data.saveDataset(entity, seed[entity]).error === "PERMISSION_DENIED", `User cannot replace ${entity}`);
}
assert((await data.resetInitialData()).failures.includes("PERMISSION_DENIED"), "User cannot reset shared data");
assert(crud.create("orders", { customerId: "CUS-1" }).error === "USE_ORDER_SERVICE", "User cannot bypass order validation through generic CRUD");
const directInvalidOrder = window.BF.storage.createValidatedUserOrder({
  id: "ORD-DIRECT-1", orderNumber: "ORD-DIRECT-001", customerId: "CUS-1", employeeId: "EMP-2",
  items: [{ productId: "PRD-1", quantity: 1 }],
});
assert(!directInvalidOrder.success && directInvalidOrder.error === "EMPLOYEE_ID_MISMATCH", "Scoped storage order API validates employee ownership itself");
const directInvalidProduct = window.BF.storage.createValidatedUserOrder({
  id: "ORD-DIRECT-2", orderNumber: "ORD-DIRECT-002", customerId: "CUS-1", employeeId: "EMP-1",
  items: [{ productId: "PRD-MISSING", quantity: 1 }],
});
assert(!directInvalidProduct.success && directInvalidProduct.error === "INVALID_PRODUCT", "Scoped storage order API validates product existence itself");
const directInsufficientStock = window.BF.storage.createValidatedUserOrder({
  id: "ORD-DIRECT-3", orderNumber: "ORD-DIRECT-003", customerId: "CUS-1", employeeId: "EMP-1",
  items: [{ productId: "PRD-1", quantity: 999 }],
});
assert(!directInsufficientStock.success && directInsufficientStock.error === "INSUFFICIENT_STOCK", "Scoped storage order API validates stock itself");
assert(!order.createOrder({ customerId: "CUS-MISSING", employeeId: "EMP-1", items: [{ productId: "PRD-1", quantity: 1 }] }).success, "Invalid order relationship must be rejected");
const createdOrder = order.createOrder({ customerId: "CUS-1", employeeId: "EMP-1", items: [{ productId: "PRD-1", quantity: 2, unitPrice: 1, subtotal: 2 }] });
assert(createdOrder.success, "User can create an order with valid relationships");
assert(createdOrder.record.total === 50 && createdOrder.record.items[0].unitPrice === 25, "Order prices and totals are recalculated from stored product prices");
assert(data.getAllRecords("products").records[0].stock === 6, "Valid User order reserves stock");
const ordersBeforeFailedWrite = data.getAllRecords("orders").records.length;
failSharedWrite = true;
const failedWrite = order.createOrder({ customerId: "CUS-1", employeeId: "EMP-1", items: [{ productId: "PRD-1", quantity: 1 }] });
failSharedWrite = false;
assert(!failedWrite.success && failedWrite.error === "STORAGE_WRITE_ERROR", "Failed persistence is reported for User order creation");
assert(data.getAllRecords("products").records[0].stock === 6, "Failed order persistence rolls stock back");
assert(data.getAllRecords("orders").records.length === ordersBeforeFailedWrite, "Failed order persistence does not insert the order");
assert(!order.editOrder("ORD-1", {}).success, "User cannot update orders");
assert(!order.deleteOrder("ORD-1").success, "User cannot delete orders");

setSession("user");
assert(employee.getOwnEmployeeProfile().error === "EMPLOYEE_ID_UNAVAILABLE", "Missing employee mapping is reported");
assert(data.getAllRecords("employees").error === "PERMISSION_DENIED", "Missing mapping does not reveal the employee collection");

console.info("[BizFlow] Phase C centralized permission tests passed.");
