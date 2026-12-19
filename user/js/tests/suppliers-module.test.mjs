import assert from "node:assert/strict";
import fs from "node:fs/promises";
import vm from "node:vm";

const sourceSuppliers = [
  { id: "S1", companyName: "Équipement, Maroc", contactName: "Salma \"Soso\" El Amrani", email: "contact@equipement.ma", phone: "+212 522 00 11 22", address: "12 Rue Verte\nBâtiment A", city: "Casablanca", category: "Bureau", status: "active", country: "Maroc" },
  { id: "S2", name: "Tech Nova", contact: "Omar Tazi", email: "omar@technova.ma", phone: "+212 537 00 22 33", address: "Avenue Hassan II", city: "Rabat", category: "Technologie", status: "inactive", website: "https://technova.example" },
  { id: "S3", company: "Atlas Mobilier", contactPerson: "Lina Fassi", contactEmail: "lina@atlas.ma", contactPhone: "+212 535 00 33 44", addressLine1: "Zone Artisanale", town: "Fès", supplierCategory: "Mobilier", supplierStatus: "pending" },
  ...Array.from({ length: 9 }, (_, index) => ({
    id: `S${index + 4}`,
    companyName: `Fournisseur ${String(index + 4).padStart(2, "0")}`,
    contactName: `Contact ${index + 4}`,
    email: `supplier${index + 4}@example.ma`,
    city: index % 2 ? "Rabat" : "Tanger",
    category: index % 2 ? "Technologie" : "Consommables",
    status: index % 2 ? "active" : "inactive",
  })),
  { id: "S-MISSING", companyName: "Fournisseur sans coordonnées", status: "" },
];
const reads = [];
const writes = [];
const session = {
  username: "user", role: "user", name: "Utilisateur",
  loginAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 3600000).toISOString(),
};
const localStorage = {
  getItem(key) { return key === "bizflow_session" ? JSON.stringify(session) : null; },
  setItem() { throw new Error("Supplier User tests must not write localStorage"); },
  removeItem() { throw new Error("Supplier User tests must not remove localStorage"); },
};
globalThis.window = {
  localStorage,
  BF: {
    auth: { current: () => session },
    permissions: {
      can(entity, action, role) { return role === "user" && entity === "suppliers" && action === "read"; },
      canAccess() { return false; },
    },
    storage: {
      all(entity) {
        reads.push(entity);
        if (entity !== "suppliers") throw new Error(`Unexpected collection access: ${entity}`);
        return sourceSuppliers;
      },
      insert(...args) { writes.push(["insert", ...args]); },
      update(...args) { writes.push(["update", ...args]); },
      remove(...args) { writes.push(["remove", ...args]); },
    },
  },
};

const [module, supplierService] = await Promise.all([
  import("../modules/suppliers.js"),
  import("../services/supplier.service.js"),
]);

const loaded = supplierService.getSuppliers();
assert.equal(loaded.success, true, "User can load suppliers through the authorized service");
assert.equal(loaded.records.length, sourceSuppliers.length);
assert.deepEqual(reads, ["suppliers"], "Supplier service reads only the permitted supplier collection");

const normalized = module.normalizeSuppliers(loaded.records);
assert.equal(normalized[0].company, "Équipement, Maroc");
assert.equal(normalized[0].contact, 'Salma "Soso" El Amrani');
assert.equal(normalized[1].company, "Tech Nova");
assert.equal(normalized[1].contact, "Omar Tazi");
assert.equal(normalized[2].email, "lina@atlas.ma");
assert.equal(normalized[2].city, "Fès");

const seededSuppliers = JSON.parse(await fs.readFile(new URL("../../data/suppliers.json", import.meta.url), "utf8"));
const seeded = module.normalizeSuppliers(seededSuppliers);
assert.equal(seeded.length, 5, "Existing supplier records load without modification");
assert.equal(seeded[0].company, "Atlas Office Supplies");
assert.equal(seeded[0].contact, "Karim Rahali");

assert.deepEqual(module.filterSuppliers(normalized, { search: "ÉQUIPEMENT" }).map((supplier) => supplier.id), ["S1"]);
assert.deepEqual(module.filterSuppliers(normalized, { search: "LINA FASSI" }).map((supplier) => supplier.id), ["S3"]);
assert.deepEqual(module.filterSuppliers(normalized, { search: "OMAR@TECHNOVA.MA" }).map((supplier) => supplier.id), ["S2"]);
assert.deepEqual(module.filterSuppliers(normalized, { search: "+212 522" }).map((supplier) => supplier.id), ["S1"]);
assert.deepEqual(module.filterSuppliers(normalized, { search: "CASABLANCA" }).map((supplier) => supplier.id), ["S1"]);
assert.deepEqual(module.filterSuppliers(normalized, { search: "mobilier" }).map((supplier) => supplier.id), ["S3"]);
assert.deepEqual(module.filterSuppliers(normalized, { search: "BÂTIMENT A" }).map((supplier) => supplier.id), ["S1"]);
assert.deepEqual(module.filterSuppliers(normalized, { city: "casablanca" }).map((supplier) => supplier.id), ["S1"]);
assert.deepEqual(module.filterSuppliers(normalized, { status: "INACTIVE" }).map((supplier) => supplier.id), ["S2", "S4", "S6", "S8", "S10", "S12"]);
assert.deepEqual(module.filterSuppliers(normalized, { category: "mobilier" }).map((supplier) => supplier.id), ["S3"]);
assert.deepEqual(module.filterSuppliers(normalized, { search: "technova", city: "rabat", status: "inactive", category: "technologie" }).map((supplier) => supplier.id), ["S2"]);
assert.deepEqual(module.filterSuppliers(normalized, { search: "absent" }), []);

const firstThree = [normalized[0], normalized[1], normalized.at(-1)];
for (const key of ["company", "contact", "email", "phone", "city", "category", "status"]) {
  const ascending = module.sortSuppliers(firstThree, key, "asc");
  const descending = module.sortSuppliers(firstThree, key, "desc");
  const value = (supplier) => supplier[key];
  const compare = (left, right) => String(left).localeCompare(String(right), "fr", { sensitivity: "base", numeric: true });
  const ascValues = ascending.map(value).filter(Boolean);
  const descValues = descending.map(value).filter(Boolean);
  assert.equal(ascending.length, firstThree.length);
  assert.equal(descending.length, firstThree.length);
  for (let index = 1; index < ascValues.length; index += 1) {
    assert.ok(compare(ascValues[index - 1], ascValues[index]) <= 0, `${key} sorts ascending`);
    assert.ok(compare(descValues[index - 1], descValues[index]) >= 0, `${key} sorts descending`);
  }
  if (key !== "company") {
    assert.equal(ascending.at(-1).id, "S-MISSING", `${key} missing values sort last`);
    assert.equal(descending.at(-1).id, "S-MISSING", `${key} missing values remain last when descending`);
  }
}

const firstPage = module.paginateSuppliers(normalized, 1, 10);
assert.equal(firstPage.records.length, 10);
assert.equal(firstPage.totalPages, 2);
const clamped = module.paginateSuppliers(normalized, 99, 10);
assert.equal(clamped.currentPage, 2);
assert.equal(clamped.records.length, 3);
const changedPageSize = module.paginateSuppliers(normalized, 2, 25);
assert.equal(changedPageSize.currentPage, 1);
assert.equal(changedPageSize.pageSize, 25);
assert.deepEqual(module.paginateSuppliers([], 4, 10), {
  records: [], currentPage: 0, totalPages: 0, pageSize: 10, start: 0, end: 0,
});

const details = module.supplierDetailFields(normalized[0]);
assert.ok(details.some(([label, value]) => label === "Adresse" && value.includes("\n")));
assert.ok(details.some(([label]) => label === "Pays"));
assert.ok(details.some(([label]) => label === "Statut"));
assert.deepEqual(module.supplierDetailFields(module.normalizeSupplier({ id: "S-EMPTY", companyName: "Sans détails" })), [
  ["Référence interne", "S-EMPTY"],
  ["Entreprise", "Sans détails"],
  ["Statut", "Statut non renseigné"],
]);

const exportRecords = module.filterSuppliers(normalized, { city: "casablanca" });
const csv = module.buildSuppliersCsv(exportRecords);
assert.ok(csv.startsWith("\uFEFF"), "CSV includes a UTF-8 BOM");
assert.ok(csv.includes('"Entreprise","Personne de contact","E-mail","Téléphone","Adresse","Ville","Catégorie","Statut"'));
assert.ok(csv.includes('"Équipement, Maroc"'));
assert.ok(csv.includes('"Salma ""Soso"" El Amrani"'));
assert.ok(csv.includes('"12 Rue Verte\nBâtiment A"'));
assert.ok(!csv.includes("Tech Nova"), "CSV exports only filtered supplier records");
const pdf = module.buildSuppliersPdf(exportRecords);
assert.equal(pdf.filename, "fournisseurs");
assert.equal(pdf.rows.length, 1, "PDF rows use the same filtered supplier set as CSV");
assert.equal(pdf.rows[0][0], "Équipement, Maroc");

assert.equal(supplierService.createSupplier({ companyName: "X", contactName: "Y" }).error, "PERMISSION_DENIED");
assert.equal(supplierService.updateSupplier("S1", { city: "Rabat" }).error, "PERMISSION_DENIED");
assert.equal(supplierService.deleteSupplier("S1").error, "PERMISSION_DENIED");
assert.deepEqual(writes, [], "User supplier operations remain read-only");

const storage = new Map();
const isolatedLocalStorage = {
  getItem(key) { return storage.has(key) ? storage.get(key) : null; },
  setItem(key, value) { storage.set(key, String(value)); },
  removeItem(key) { storage.delete(key); },
};
const context = vm.createContext({
  console, Date, JSON, Map, Set, Object, Array, Error, localStorage: isolatedLocalStorage,
  addEventListener() {}, dispatchEvent() {}, setTimeout() { return 1; },
  CustomEvent: class CustomEvent { constructor(type) { this.type = type; } },
});
context.window = context;
context.localStorage = isolatedLocalStorage;
for (const path of ["../../../data/seed.js", "../../../shared/js/auth.js", "../../../shared/js/permissions.js", "../../../shared/js/storage.js"]) {
  vm.runInContext(await fs.readFile(new URL(path, import.meta.url), "utf8"), context, { filename: path });
}
const loginAt = new Date().toISOString();
storage.set("bizflow_session", JSON.stringify({ username: "user", role: "user", name: "Utilisateur", loginAt, expiresAt: new Date(Date.now() + 3600000).toISOString() }));
assert.ok(context.BF.storage.all("suppliers").length > 0, "Isolated shared storage loads the supplier seed for the User session");
function assertStorageDenied(action, label) {
  let denied = false;
  try { action(); } catch (error) { denied = error.code === "PERMISSION_DENIED"; }
  assert.ok(denied, `${label} is denied by shared storage`);
}
assertStorageDenied(() => context.BF.storage.insert("suppliers", { companyName: "Unauthorized" }), "Direct supplier insert");
assertStorageDenied(() => context.BF.storage.update("suppliers", "SUP-001", { city: "Unauthorized" }), "Direct supplier update");
assertStorageDenied(() => context.BF.storage.remove("suppliers", "SUP-001"), "Direct supplier delete");
assertStorageDenied(() => context.BF.storage.replace("suppliers", []), "Direct supplier dataset replacement");

console.info("[BizFlow] Suppliers loading, search, filters, sorting, pagination, details, CSV and User access controls passed.");
