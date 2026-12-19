import fs from "node:fs/promises";

const storageMap = new Map();
globalThis.window = {
  localStorage: {
    getItem(key) { return storageMap.has(key) ? storageMap.get(key) : null; },
    setItem(key, value) { storageMap.set(key, String(value)); },
    removeItem(key) { storageMap.delete(key); },
  },
  addEventListener() {},
  dispatchEvent() {},
};
globalThis.localStorage = globalThis.window.localStorage;
globalThis.CustomEvent = class CustomEvent { constructor(type) { this.type = type; } };

for (const path of ["../../../data/seed.js", "../../../shared/js/auth.js", "../../../shared/js/permissions.js", "../../../shared/js/storage.js"]) {
  const source = await fs.readFile(new URL(path, import.meta.url), "utf8");
  new Function("window", source)(globalThis.window);
}

const { login } = await import("../services/auth.service.js");
const crud = await import("../services/crud.service.js");
const customer = await import("../services/customer.service.js");
const product = await import("../services/product.service.js");
const supplier = await import("../services/supplier.service.js");
const employee = await import("../services/employee.service.js");
const order = await import("../services/order.service.js");
const { saveDataset, getAllRecords } = await import("../services/data.service.js");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const now = Date.now();
storageMap.set("bizflow_session", JSON.stringify({
  username: "admin",
  role: "admin",
  name: "Administrateur",
  loginAt: new Date(now).toISOString(),
  expiresAt: new Date(now + 8 * 60 * 60 * 1000).toISOString(),
}));

const customers = [{ id: "CUS-1", firstName: "Amine", lastName: "Benali", email: "amine@example.ma", phone: "+212 600 10 20 30", createdAt: "2026-01-01T00:00:00Z" }];
const suppliers = [{ id: "SUP-1", companyName: "Atlas", contactName: "Karim", email: "karim@atlas.ma", status: "active" }];
const employees = [{ id: "EMP-1", firstName: "Aya", lastName: "Bouazza", email: "aya@bizflow.ma", phone: "+212 661 10 11 12", salary: 8500, hireDate: "2024-02-12", position: "Sales", department: "Sales", status: "active" }];
const products = [{ id: "PRD-1", name: "Laptop", sku: "TEC-1", price: 1000, stock: 5, minStock: 1, supplierId: "SUP-1", createdAt: "2026-01-01T00:00:00Z" }];
const orders = [];

saveDataset("customers", customers);
saveDataset("suppliers", suppliers);
saveDataset("employees", employees);
saveDataset("products", products);
saveDataset("orders", orders);

storageMap.set("bizflow_session", JSON.stringify({
  username: "user",
  role: "user",
  name: "Utilisateur",
  loginAt: new Date(now).toISOString(),
  expiresAt: new Date(now + 8 * 60 * 60 * 1000).toISOString(),
  employeeId: "EMP-1",
}));
login("user@app.com", "user123");

assert(crud.getAll("customers").success, "Read customers must succeed");
assert(crud.getById("customers", "CUS-1").success, "Read customer by ID must succeed");
assert(!crud.getById("customers", "UNKNOWN").success, "Unknown ID must fail");
assert(!crud.getAll("unknown").success, "Unknown entity must fail");
assert(!customer.createCustomer({ firstName: "Sara", lastName: "El Idrissi", email: "amine@example.ma" }).success, "Duplicate customer email must fail");
assert(!product.createProduct({ name: "Keyboard", sku: "KEY-1", price: 0, stock: 2, minStock: 1, supplierId: "SUP-1" }).success, "Non-positive product price must fail");
assert(!product.createProduct({ name: "Keyboard", sku: "KEY-1", price: 300, stock: 2, minStock: 1, supplierId: "SUP-X" }).success, "Unknown supplier must fail");
assert(!employee.createEmployee({ firstName: "Walid", lastName: "Amrani", email: "walid@bizflow.ma", salary: 0, hireDate: "2024-01-01" }).success, "Non-positive salary must fail");
assert(!customer.createCustomer({ firstName: "New", lastName: "Customer", email: "new@example.ma" }).success, "User must not create customers");
assert(!supplier.createSupplier({ companyName: "New", contactName: "Contact", email: "new@supplier.ma" }).success, "User must not create suppliers");
assert(!employee.createEmployee({ firstName: "New", lastName: "Employee", email: "new@bizflow.ma", salary: 5000, hireDate: "2024-01-01" }).success, "User must not create employees");
assert(!product.createProduct({ name: "New", sku: "NEW-1", price: 50, stock: 2, minStock: 1, supplierId: "SUP-1" }).success, "User must not create products");
assert(!product.createProduct({ name: "Mouse", sku: "MOUSE-1", price: 80, stock: 2.5, minStock: 1, supplierId: "SUP-1" }).success, "Fractional stock must fail");
assert(!customer.createCustomer({ firstName: "Duplicate", lastName: "Customer", email: "AMINE@EXAMPLE.MA" }).success, "Customer email uniqueness must be case-insensitive");
assert(!supplier.createSupplier({ companyName: "Duplicate Supplier", contactName: "Contact", email: "KARIM@ATLAS.MA" }).success, "Supplier email uniqueness must be case-insensitive");
assert(!employee.createEmployee({ firstName: "Duplicate", lastName: "Employee", email: "AYA@BIZFLOW.MA", salary: 5000, hireDate: "2024-01-01" }).success, "Employee email uniqueness must be case-insensitive");

const insufficient = order.createOrder({ customerId: "CUS-1", employeeId: "EMP-1", items: [{ productId: "PRD-1", quantity: 6 }] });
assert(!insufficient.success && insufficient.error === "INSUFFICIENT_STOCK", "Insufficient stock must fail");
assert(getAllRecords("products").records[0].stock === 5, "Failed order must not decrease stock");

const validOrder = order.createOrder({ customerId: "CUS-1", employeeId: "EMP-1", items: [{ productId: "PRD-1", quantity: 2 }] });
assert(validOrder.success, "Valid order must succeed");
assert(validOrder.record.total === 2000, "Order total must equal calculated subtotals");
assert(validOrder.record.items[0].subtotal === 2000, "Item subtotal must be correct");
assert(validOrder.record.items[0].unitPrice === 1000, "Historical item unit price must be preserved");
assert(getAllRecords("products").records[0].stock === 3, "Valid order must decrease stock once");

const failedOrder = order.createOrder({ customerId: "CUS-1", employeeId: "EMP-1", items: [{ productId: "UNKNOWN", quantity: 1 }] });
assert(!failedOrder.success, "Unknown order product must fail");
assert(getAllRecords("products").records[0].stock === 3, "Failed order must leave stock unchanged");

const zeroQuantity = order.createOrder({ customerId: "CUS-1", employeeId: "EMP-1", items: [{ productId: "PRD-1", quantity: 0 }] });
assert(!zeroQuantity.success && zeroQuantity.error === "INVALID_QUANTITY", "Zero quantity must fail");

assert(!customer.deleteCustomer("CUS-1").success, "Referenced customer must not be deleted");
assert(!supplier.deleteSupplier("SUP-1").success, "Referenced supplier must not be deleted");
assert(!employee.deleteEmployee("EMP-1").success, "Referenced employee must not be deleted");
assert(!product.deleteProduct("PRD-1").success, "Referenced product must not be deleted");
assert(!order.editOrder().success, "User must not edit orders");
assert(!order.deleteOrder().success, "User must not delete orders");

console.info("[BizFlow] CRUD foundations test suite passed.");
