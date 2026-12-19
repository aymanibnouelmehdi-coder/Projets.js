import { create, update, remove } from "./crud.service.js";
import { getAllRecords } from "./data.service.js";
import { requirePermission } from "./permission.service.js";
import {
  validateRequired,
  validateEmail,
  validatePhone,
  validateUniqueValue,
} from "./validation.service.js";

function validateSupplier(supplier, suppliers, excludedId = null) {
  const errors = {};
  const checks = [
    ["companyName", validateRequired(supplier.companyName, "Entreprise")],
    ["contactName", validateRequired(supplier.contactName, "Personne de contact")],
  ];

  if (supplier.email) {
    checks.push(["email", validateEmail(supplier.email)]);
  }

  if (supplier.phone) {
    checks.push(["phone", validatePhone(supplier.phone)]);
  }

  for (const [field, result] of checks) {
    if (!result.valid) errors[field] = result.message;
  }

  if (supplier.email) {
    const uniqueEmail = validateUniqueValue(suppliers, "email", supplier.email.trim(), excludedId, true);
    if (!uniqueEmail.valid) errors.email = uniqueEmail.message;
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function getSuppliers() {
  const permission = requirePermission("suppliers", "view");
  if (!permission.allowed) {
    return { success: false, records: [], error: permission.error, message: permission.message };
  }
  const result = getAllRecords("suppliers");
  if (!result.success) {
    return { success: false, records: [], error: result.error, message: "Impossible de lire les fournisseurs." };
  }
  return { success: true, records: result.records, error: null, message: null };
}

export function createSupplier(supplierData) {
  const permission = requirePermission("suppliers", "create");
  if (!permission.allowed) return { success: false, error: permission.error, message: permission.message };
  const suppliers = getAllRecords("suppliers");
  if (!suppliers.success) {
    return { success: false, error: suppliers.error, message: "Impossible de lire les fournisseurs." };
  }

  const validation = validateSupplier(supplierData ?? {}, suppliers.records);
  if (!validation.valid) {
    return { success: false, error: "VALIDATION_ERROR", errors: validation.errors };
  }

  return create("suppliers", {
    ...supplierData,
    email: supplierData.email ? supplierData.email.trim().toLowerCase() : supplierData.email,
  });
}

export function updateSupplier(id, changes) {
  const permission = requirePermission("suppliers", "update");
  if (!permission.allowed) return { success: false, error: permission.error, message: permission.message };
  const suppliers = getAllRecords("suppliers");
  if (!suppliers.success) {
    return { success: false, error: suppliers.error, message: "Impossible de lire les fournisseurs." };
  }

  const existing = suppliers.records.find((supplier) => supplier.id === id);
  if (!existing) {
    return { success: false, error: "RECORD_NOT_FOUND", message: "Fournisseur introuvable." };
  }

  const merged = { ...existing, ...changes, id };
  const validation = validateSupplier(merged, suppliers.records, id);
  if (!validation.valid) {
    return { success: false, error: "VALIDATION_ERROR", errors: validation.errors };
  }

  return update("suppliers", id, {
    ...merged,
    email: merged.email ? merged.email.trim().toLowerCase() : merged.email,
  });
}

export function deleteSupplier(id) {
  const permission = requirePermission("suppliers", "delete");
  if (!permission.allowed) return { success: false, error: permission.error, message: permission.message };
  const products = getAllRecords("products");
  if (!products.success) {
    return { success: false, error: products.error, message: "Impossible de vérifier les produits." };
  }

  if (products.records.some((product) => product.supplierId === id)) {
    return {
      success: false,
      error: "RELATED_RECORD",
      message: "Ce fournisseur ne peut pas être supprimé car des produits lui sont associés.",
    };
  }

  return remove("suppliers", id);
}
