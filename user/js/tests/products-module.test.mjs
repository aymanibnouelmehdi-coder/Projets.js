import assert from "node:assert/strict";
import fs from "node:fs/promises";

const sourceProducts = [
  { id: "P1", name: "Écran, 24 pouces", sku: "REF-" + '"A"', category: "Électronique", description: "Dalle Full HD, finition \"pro\"\nformat 24 pouces", price: 199.9, stock: 5, minStock: 5, supplierId: "SUP-1", status: "active", brand: "ÉcranCo", barcode: "12345", createdAt: "2026-02-01" },
  { id: "P2", productName: "Clavier mécanique", reference: "KB-2", categoryName: "Accessoires", details: "Switches silencieux", sellingPrice: "80", availableStock: 0, supplierId: "SUP-2" },
  { id: "P3", title: "Souris ergonomique", productCode: "MS-3", productCategory: "Accessoires", summary: "Confort bureau", unitPrice: 50, quantityInStock: "2", minimumStock: "4", supplier: { name: "Direct Supply" } },
  { id: "P4", name: "Produit incomplet", code: "UNK-4", category: "Divers", stock: "indisponible", minStock: "bad", supplierName: "Fournisseur Libre" },
  { id: "P5", name: "Routeur Wi-Fi", sku: "RTR-5", category: "Réseau", price: 125, stock: 20, minStock: 3, supplierId: "SUP-1" },
  ...Array.from({ length: 7 }, (_, index) => ({
    id: `P${index + 6}`,
    name: `Produit ${String(index + 6).padStart(2, "0")}`,
    sku: `REF-${index + 6}`,
    category: index % 2 ? "Réseau" : "Bureau",
    price: index + 1,
    stock: index + 2,
    minStock: 1,
    supplierId: index % 2 ? "SUP-2" : "SUP-1",
  })),
];
const suppliers = [
  { id: "SUP-1", companyName: "Atlas Bureau" },
  { id: "SUP-2", name: "MobiPro" },
];
const reads = [];
const writes = [];
const session = {
  username: "user", role: "user", name: "Utilisateur",
  loginAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 3600000).toISOString(),
};
const localStorage = {
  getItem(key) { return key === "bizflow_session" ? JSON.stringify(session) : null; },
  setItem() { throw new Error("User product tests must not write localStorage"); },
  removeItem() { throw new Error("User product tests must not remove localStorage"); },
};
globalThis.window = {
  localStorage,
  BF: {
    auth: { current: () => session },
    permissions: {
      can(entity, action, role) { return role === "user" && ["products", "suppliers"].includes(entity) && action === "read"; },
      canAccess() { return false; },
    },
    storage: {
      all(entity) {
        reads.push(entity);
        if (entity === "products") return sourceProducts;
        if (entity === "suppliers") return suppliers;
        throw new Error(`Unexpected collection access: ${entity}`);
      },
      insert(...args) { writes.push(["insert", ...args]); },
      update(...args) { writes.push(["update", ...args]); },
      remove(...args) { writes.push(["remove", ...args]); },
    },
  },
};

const [module, productService] = await Promise.all([
  import("../modules/products.js"),
  import("../services/product.service.js"),
]);

const loaded = productService.getProducts();
assert.equal(loaded.success, true, "User can load products through the authorized product service");
assert.equal(loaded.records.length, sourceProducts.length);
assert.deepEqual(reads, ["products"]);

const normalized = module.normalizeProducts(loaded.records, suppliers);
assert.equal(normalized[0].name, "Écran, 24 pouces");
assert.equal(normalized[0].sku, 'REF-"A"');
assert.equal(normalized[0].supplierName, "Atlas Bureau");
assert.equal(normalized[0].stockStatus, "low-stock");
assert.equal(normalized[1].price, 80);
assert.equal(normalized[1].stockStatus, "out-of-stock");
assert.equal(normalized[2].supplierName, "Direct Supply");
assert.equal(normalized[2].stockStatus, "low-stock");
assert.equal(normalized[3].stockStatus, "unavailable");
assert.equal(normalized[4].stockStatus, "in-stock");

const seededProducts = JSON.parse(await fs.readFile(new URL("../../data/products.json", import.meta.url), "utf8"));
const seededSuppliers = JSON.parse(await fs.readFile(new URL("../../data/suppliers.json", import.meta.url), "utf8"));
const seededModel = module.normalizeProducts(seededProducts, seededSuppliers);
assert.equal(seededModel.length, 10, "Existing seed product records load without modification");
assert.equal(seededModel.filter((product) => product.stockStatus === "low-stock").length, 1);
assert.ok(seededModel.every((product) => product.supplierName), "Existing supplier relationships resolve by ID");

assert.equal(module.classifyProductStock(0, "bad"), "out-of-stock");
assert.equal(module.classifyProductStock(-2, 3), "out-of-stock");
assert.equal(module.classifyProductStock("bad", 3), "unavailable");
assert.equal(module.classifyProductStock(2, null), "unavailable");
assert.equal(module.classifyProductStock(4, -1), "unavailable");
assert.equal(module.classifyProductStock(3, 3), "low-stock");
assert.equal(module.classifyProductStock(4, 3), "in-stock");
assert.equal(module.classifyProductStock(true, 3), "unavailable");

assert.deepEqual(module.filterProducts(normalized, { search: "ÉCRAN" }).map((product) => product.id), ["P1"]);
assert.deepEqual(module.filterProducts(normalized, { search: "KB-2" }).map((product) => product.id), ["P2"]);
assert.deepEqual(module.filterProducts(normalized, { search: "ACCESSOIRES" }).map((product) => product.id), ["P2", "P3"]);
assert.deepEqual(module.filterProducts(normalized, { search: "switches SILENCIEUX" }).map((product) => product.id), ["P2"]);
assert.deepEqual(module.filterProducts(normalized, { search: "atlas bureau" }).map((product) => product.id).slice(0, 2), ["P1", "P5"]);
assert.ok(module.filterProducts(normalized, { category: "accessoires" }).length >= 2);
assert.deepEqual(module.filterProducts(normalized, { supplier: "id:sup-2" }).map((product) => product.id).slice(0, 3), ["P2", "P7", "P9"]);
assert.deepEqual(module.filterProducts(normalized, { stockStatus: "low-stock" }).map((product) => product.id), ["P1", "P3"]);
assert.deepEqual(module.filterProducts(normalized, { stockStatus: "out-of-stock" }).map((product) => product.id), ["P2"]);
assert.deepEqual(module.filterProducts(normalized, { stockStatus: "in-stock" }).map((product) => product.id).slice(0, 2), ["P5", "P6"]);
assert.deepEqual(module.filterProducts(normalized, { stockStatus: "all" }).filter((product) => product.stockStatus === "unavailable").map((product) => product.id), ["P4"]);
assert.deepEqual(module.filterProducts(normalized, { search: "silencieux", category: "accessoires", supplier: "id:sup-2", stockStatus: "out-of-stock" }).map((product) => product.id), ["P2"]);
assert.deepEqual(module.filterProducts(normalized, { search: "does not exist" }), []);

const firstFive = normalized.slice(0, 5);
for (const key of ["name", "sku", "category", "price", "stock", "supplier"]) {
  const ascending = module.sortProducts(firstFive, key, "asc");
  const descending = module.sortProducts(firstFive, key, "desc");
  assert.equal(ascending.length, firstFive.length, `${key} ascending retains all records`);
  assert.equal(descending.length, firstFive.length, `${key} descending retains all records`);
  const value = (product) => key === "supplier" ? product.supplierName : product[key];
  const compare = (left, right) => typeof left === "number" && typeof right === "number"
    ? left - right
    : String(left).localeCompare(String(right), "fr", { sensitivity: "base", numeric: true });
  const presentAscending = ascending.map(value).filter((entry) => entry !== null && entry !== "");
  const presentDescending = descending.map(value).filter((entry) => entry !== null && entry !== "");
  for (let index = 1; index < presentAscending.length; index += 1) {
    assert.ok(compare(presentAscending[index - 1], presentAscending[index]) <= 0, `${key} sorts ascending`);
    assert.ok(compare(presentDescending[index - 1], presentDescending[index]) >= 0, `${key} sorts descending`);
  }
}
assert.equal(module.sortProducts(firstFive, "price", "asc").at(-1).id, "P4", "Missing prices sort last");
assert.equal(module.sortProducts(firstFive, "stock", "asc").at(-1).id, "P4", "Malformed stock sorts last");
assert.deepEqual(module.sortProducts(firstFive, "price", "asc").map((product) => product.id), ["P3", "P2", "P5", "P1", "P4"]);
assert.deepEqual(module.sortProducts(firstFive, "price", "desc").map((product) => product.id), ["P1", "P5", "P2", "P3", "P4"]);

const pageOne = module.paginateProducts(normalized, 1, 10);
assert.equal(pageOne.records.length, 10);
assert.equal(pageOne.currentPage, 1);
assert.equal(pageOne.totalPages, 2);
const finalPage = module.paginateProducts(normalized, 99, 10);
assert.equal(finalPage.currentPage, 2);
assert.equal(finalPage.records.length, 2);
const largerPage = module.paginateProducts(normalized, 2, 25);
assert.equal(largerPage.currentPage, 1);
assert.equal(largerPage.pageSize, 25);
assert.deepEqual(module.paginateProducts([], 5, 10), {
  records: [], currentPage: 0, totalPages: 0, pageSize: 10, start: 0, end: 0,
});

const details = module.productDetailFields(normalized[0]);
assert.ok(details.some(([label, value]) => label === "Description" && value.includes("\n")));
assert.ok(details.some(([label]) => label === "Fournisseur"));
assert.ok(details.some(([label]) => label === "Marque"));
assert.ok(details.some(([label]) => label === "Statut du stock"));
assert.deepEqual(module.productDetailFields(module.normalizeProduct({ id: "P-EMPTY" })), [
  ["Référence interne", "P-EMPTY"], ["Statut du stock", "Informations de stock indisponibles"],
]);

const exportRows = module.filterProducts(normalized, { category: "Électronique" });
const csv = module.buildProductsCsv(exportRows);
assert.ok(csv.startsWith("\uFEFF"), "CSV includes a UTF-8 BOM");
assert.ok(csv.includes('"Produit","SKU / Référence","Catégorie","Description","Prix","Stock disponible","Stock minimum","Fournisseur","Statut du stock"'));
assert.ok(csv.includes('"Écran, 24 pouces"'));
assert.ok(csv.includes('"REF-""A"""'));
assert.ok(csv.includes('"Dalle Full HD, finition ""pro""\nformat 24 pouces"'));
assert.ok(csv.includes('"Atlas Bureau"'));
assert.ok(!csv.includes("Clavier mécanique"), "CSV exports filtered products across all pages only");
const pdf = module.buildProductsPdf(exportRows);
assert.equal(pdf.filename, "produits");
assert.equal(pdf.rows.length, 1, "PDF rows use the same filtered product set as CSV");
assert.equal(pdf.rows[0][0], "Écran, 24 pouces");
assert.match(String(pdf.rows[0][4]), /MAD/);

assert.equal(productService.createProduct({ name: "New", sku: "NEW", price: 1, stock: 1, minStock: 1, supplierId: "SUP-1" }).error, "PERMISSION_DENIED");
assert.equal(productService.updateProduct("P1", { price: 0 }).error, "PERMISSION_DENIED");
assert.equal(productService.deleteProduct("P1").error, "PERMISSION_DENIED");
assert.deepEqual(writes, [], "User product operations remain read-only");

console.info("[BizFlow] Products loading, normalization, filters, sorting, pagination, details, CSV and read-only permissions passed.");
