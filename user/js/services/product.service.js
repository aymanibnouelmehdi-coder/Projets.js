import { create, update, remove } from "./crud.service.js";
import { getAllRecords } from "./data.service.js";
import {
  validateRequired,
  validatePositiveNumber,
  validateNonNegativeNumber,
  validateUniqueValue,
} from "./validation.service.js";

function validateProduct(product, products, suppliers, excludedId = null) {
  const errors = {};
  const requiredChecks = [
    ["name", validateRequired(product.name, "Nom du produit")],
    ["sku", validateRequired(product.sku, "SKU")],
  ];

  for (const [field, result] of requiredChecks) {
    if (!result.valid) {
      errors[field] = result.message;
    }
  }

  const price = validatePositiveNumber(product.price);
  if (!price.valid) errors.price = price.message;

  const stock = validateNonNegativeNumber(product.stock);
  if (!stock.valid) errors.stock = stock.message;

  const minStock = validateNonNegativeNumber(product.minStock);
  if (!minStock.valid) errors.minStock = minStock.message;

  if (validateNonNegativeNumber(product.stock).valid && !Number.isInteger(Number(product.stock))) {
    errors.stock = "Le stock doit être un entier non négatif.";
  }

  if (validateNonNegativeNumber(product.minStock).valid && !Number.isInteger(Number(product.minStock))) {
    errors.minStock = "Le stock minimum doit être un entier non négatif.";
  }

  if (product.sku) {
    const uniqueSku = validateUniqueValue(products, "sku", product.sku.trim(), excludedId);
    if (!uniqueSku.valid) errors.sku = uniqueSku.message;
  }

  if (!suppliers.some((supplier) => supplier.id === product.supplierId)) {
    errors.supplierId = "Le fournisseur sélectionné est introuvable.";
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function createProduct(productData) {
  const products = getAllRecords("products");
  const suppliers = getAllRecords("suppliers");
  if (!products.success || !suppliers.success) {
    return { success: false, error: "DATA_READ_ERROR", message: "Impossible de lire les données produits ou fournisseurs." };
  }

  const validation = validateProduct(productData ?? {}, products.records, suppliers.records);
  if (!validation.valid) {
    return { success: false, error: "VALIDATION_ERROR", errors: validation.errors };
  }

  return create("products", { ...productData, sku: productData.sku.trim() });
}

export function updateProduct(id, changes) {
  const products = getAllRecords("products");
  const suppliers = getAllRecords("suppliers");
  if (!products.success || !suppliers.success) {
    return { success: false, error: "DATA_READ_ERROR", message: "Impossible de lire les données produits ou fournisseurs." };
  }

  const existing = products.records.find((product) => product.id === id);
  if (!existing) {
    return { success: false, error: "RECORD_NOT_FOUND", message: "Produit introuvable." };
  }

  const merged = { ...existing, ...changes, id };
  const validation = validateProduct(merged, products.records, suppliers.records, id);
  if (!validation.valid) {
    return { success: false, error: "VALIDATION_ERROR", errors: validation.errors };
  }

  return update("products", id, merged);
}

export function deleteProduct(id) {
  const orders = getAllRecords("orders");
  if (!orders.success) {
    return { success: false, error: orders.error, message: "Impossible de vérifier les commandes." };
  }

  const isReferenced = orders.records.some((order) =>
    order.items?.some((item) => item.productId === id)
  );
  if (isReferenced) {
    return {
      success: false,
      error: "RELATED_RECORD",
      message: "Ce produit ne peut pas être supprimé car il apparaît dans des commandes.",
    };
  }

  return remove("products", id);
}
