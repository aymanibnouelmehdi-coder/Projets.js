import { create, update, remove } from "./crud.service.js";
import { getAllRecords } from "./data.service.js";
import {
  validateRequired,
  validateEmail,
  validatePhone,
  validateUniqueValue,
} from "./validation.service.js";

function validateCustomer(customer, customers, excludedId = null) {
  const errors = {};
  const checks = [
    ["firstName", validateRequired(customer.firstName, "Prénom")],
    ["lastName", validateRequired(customer.lastName, "Nom")],
    ["email", validateEmail(customer.email)],
  ];

  if (customer.phone) {
    checks.push(["phone", validatePhone(customer.phone)]);
  }

  for (const [field, result] of checks) {
    if (!result.valid) {
      errors[field] = result.message;
    }
  }

  if (customer.email) {
    const uniqueEmail = validateUniqueValue(customers, "email", customer.email.trim(), excludedId, true);
    if (!uniqueEmail.valid) {
      errors.email = uniqueEmail.message;
    }
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function createCustomer(customerData) {
  const customers = getAllRecords("customers");
  if (!customers.success) {
    return { success: false, error: customers.error, message: "Impossible de lire les clients." };
  }

  const validation = validateCustomer(customerData ?? {}, customers.records);
  if (!validation.valid) {
    return { success: false, error: "VALIDATION_ERROR", errors: validation.errors };
  }

  return create("customers", {
    ...customerData,
    email: customerData.email.trim().toLowerCase(),
  });
}

export function updateCustomer(id, changes) {
  const customers = getAllRecords("customers");
  if (!customers.success) {
    return { success: false, error: customers.error, message: "Impossible de lire les clients." };
  }

  const existing = customers.records.find((customer) => customer.id === id);
  if (!existing) {
    return { success: false, error: "RECORD_NOT_FOUND", message: "Client introuvable." };
  }

  const merged = {
    ...existing,
    ...changes,
    id,
    email: changes.email ? changes.email.trim().toLowerCase() : existing.email,
  };
  const validation = validateCustomer(merged, customers.records, id);
  if (!validation.valid) {
    return { success: false, error: "VALIDATION_ERROR", errors: validation.errors };
  }

  return update("customers", id, merged);
}

export function deleteCustomer(id) {
  const orders = getAllRecords("orders");
  if (!orders.success) {
    return { success: false, error: orders.error, message: "Impossible de vérifier les commandes." };
  }

  const isReferenced = orders.records.some((order) => order.customerId === id);
  if (isReferenced) {
    return {
      success: false,
      error: "RELATED_RECORD",
      message: "Ce client ne peut pas être supprimé car des commandes lui sont associées.",
    };
  }

  return remove("customers", id);
}
