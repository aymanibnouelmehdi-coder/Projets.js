import assert from "node:assert/strict";

const customers = [
  { id: "C1", name: "École Horizon", email: "contact@horizon.example", phone: "1, 2", company: "Horizon, SARL", address: "12 Rue \"Verte\"\nBâtiment B", city: "Casablanca", createdAt: "2026-01-02T10:00:00Z" },
  { id: "C2", firstName: "Amine", lastName: "Benali", email: "amine@example.ma", companyName: "Atlas Conseil", city: "Rabat", registrationDate: "2026-02-10" },
  { id: "C3", name: "Sara Ziani", email: "sara@example.ma", phone: "+212", company: "Maghreb Retail", city: "Casablanca", createdAt: "2025-12-01" },
  ...Array.from({ length: 9 }, (_, index) => ({
    id: `C${index + 4}`,
    name: `Client ${String(index + 4).padStart(2, "0")}`,
    email: `client${index + 4}@example.ma`,
    city: index % 2 ? "Rabat" : "Fès",
    createdAt: `2026-03-${String(index + 1).padStart(2, "0")}`,
  })),
  { id: "C-MISSING", firstName: "Noura", lastName: "", city: "" },
];

const reads = [];
const writes = [];
const session = {
  username: "user", role: "user", name: "Utilisateur",
  loginAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 3600000).toISOString(),
};
const storedSession = JSON.stringify(session);
globalThis.localStorage = {
  getItem(key) { return key === "bizflow_session" ? storedSession : null; },
  setItem() { throw new Error("User customer tests must not write storage"); },
  removeItem() { throw new Error("User customer tests must not write storage"); },
};
globalThis.window = {
  localStorage: globalThis.localStorage,
  BF: {
    auth: { current: () => session },
    permissions: {
      can(entity, action, role) { return role === "user" && entity === "customers" && action === "read"; },
      canAccess() { return false; },
    },
    storage: {
      all(entity) {
        reads.push(entity);
        if (entity !== "customers") throw new Error(`Unexpected collection access: ${entity}`);
        return customers;
      },
      insert(...args) { writes.push(["insert", ...args]); },
      update(...args) { writes.push(["update", ...args]); },
      remove(...args) { writes.push(["remove", ...args]); },
    },
  },
};

const [module, customerService] = await Promise.all([
  import("../modules/customers.js"),
  import("../services/customer.service.js"),
]);

const loaded = customerService.getCustomers();
assert.equal(loaded.success, true, "User can load the customer list through the authorized service");
assert.equal(loaded.records.length, customers.length);
assert.deepEqual(reads, ["customers"], "Customer listing must not read unrelated collections");

assert.deepEqual(module.filterCustomers(customers, { search: "ÉCOLE" }).map((record) => record.id), ["C1"]);
assert.deepEqual(module.filterCustomers(customers, { search: "AMINE@EXAMPLE.MA" }).map((record) => record.id), ["C2"]);
assert.deepEqual(module.filterCustomers(customers, { search: "MAGHREB RETAIL" }).map((record) => record.id), ["C3"]);
assert.deepEqual(module.filterCustomers(customers, { city: "casablanca" }).map((record) => record.id), ["C1", "C3"]);
assert.deepEqual(module.filterCustomers(customers, { search: "sara", city: "CASABLANCA" }).map((record) => record.id), ["C3"]);
assert.deepEqual(module.filterCustomers(customers, { search: "no match" }), []);
const combinedSorted = module.sortCustomers(
  module.filterCustomers(customers, { search: "client", city: "rabat" }),
  "customer",
  "desc",
);
assert.ok(combinedSorted.every((record) => record.city === "Rabat"));
assert.ok(combinedSorted[0].name.localeCompare(combinedSorted[1].name, "fr", { sensitivity: "base" }) > 0);

const ascending = module.sortCustomers(customers.slice(0, 3), "customer", "asc").map(module.customerName);
const descending = module.sortCustomers(customers.slice(0, 3), "customer", "desc").map(module.customerName);
assert.deepEqual(ascending, ["Amine Benali", "École Horizon", "Sara Ziani"]);
assert.deepEqual(descending, ["Sara Ziani", "École Horizon", "Amine Benali"]);
assert.deepEqual(module.sortCustomers(customers.slice(0, 3), "email", "asc").map((record) => record.id), ["C2", "C1", "C3"]);
assert.deepEqual(module.sortCustomers(customers.slice(0, 3), "registration-date", "asc").map((record) => record.id), ["C3", "C1", "C2"]);

const pageOne = module.paginateCustomers(customers, 1, 10);
assert.equal(pageOne.records.length, 10);
assert.equal(pageOne.currentPage, 1);
assert.equal(pageOne.totalPages, 2);
const clampedPage = module.paginateCustomers(customers, 99, 10);
assert.equal(clampedPage.currentPage, 2);
assert.equal(clampedPage.records.length, 3);
const pageSizeChange = module.paginateCustomers(customers, 2, 25);
assert.equal(pageSizeChange.currentPage, 1);
assert.equal(pageSizeChange.pageSize, 25);
assert.deepEqual(module.paginateCustomers([], 4, 10), {
  records: [], currentPage: 0, totalPages: 0, pageSize: 10, start: 0, end: 0,
});
assert.equal(module.paginateCustomers(combinedSorted, 1, 10).records.length, combinedSorted.length,
  "Pagination applies after filters and sorting");

const details = module.customerDetailFields(customers[0]);
assert.deepEqual(details.map(([label]) => label), ["Nom", "E-mail", "Téléphone", "Entreprise", "Adresse", "Ville", "Date d'inscription"]);
assert.equal(details.find(([label]) => label === "Adresse")[1], "12 Rue \"Verte\"\nBâtiment B");
assert.equal(module.customerName({ firstName: "Noura" }), "Noura");
assert.equal(module.customerDetailFields({ firstName: "Noura" }).length, 1, "Optional detail fields are safely omitted");

const filteredForExport = module.filterCustomers(customers, { city: "casablanca" });
const csv = module.buildCustomersCsv(filteredForExport);
assert.ok(csv.startsWith("\uFEFF"), "CSV includes a UTF-8 BOM");
assert.ok(csv.includes('"Nom","E-mail","Téléphone","Entreprise","Adresse","Ville","Date d\'inscription"'));
assert.ok(csv.includes('"École Horizon"'));
assert.ok(csv.includes('"Horizon, SARL"'));
assert.ok(csv.includes('"12 Rue ""Verte""\nBâtiment B"'));
assert.ok(!csv.includes("Amine Benali"), "CSV contains only the filtered customer records");
const pdf = module.buildCustomersPdf(filteredForExport);
assert.equal(pdf.filename, "clients");
assert.equal(pdf.rows.length, 2, "PDF rows use the same filtered customer set as CSV");
assert.equal(pdf.rows[0][0], "École Horizon");
assert.ok(!pdf.rows.flat().includes("Amine Benali"));

assert.equal(customerService.createCustomer({ firstName: "N", lastName: "B", email: "n@example.ma" }).error, "PERMISSION_DENIED");
assert.equal(customerService.updateCustomer("C1", { city: "Rabat" }).error, "PERMISSION_DENIED");
assert.equal(customerService.deleteCustomer("C1").error, "PERMISSION_DENIED");
assert.deepEqual(writes, [], "User customer operations remain read-only");

console.info("[BizFlow] Customers list, filters, sorting, pagination, details, CSV and read-only permissions passed.");
