import { create, update, remove } from "./crud.service.js";
import { getAllRecords, getRecordById } from "./data.service.js";
import {
  validateRequired,
  validateEmail,
  validatePhone,
  validatePositiveNumber,
  validateDate,
  validateUniqueValue,
} from "./validation.service.js";
import { getCurrentSession } from "./auth.service.js";
import { requirePermission } from "./permission.service.js";

function denied() {
  return { success: false, error: "PERMISSION_DENIED", message: "Cette action n'est pas autorisée." };
}

function validateEmployee(employee, employees, excludedId = null) {
  const errors = {};
  const checks = [
    ["firstName", validateRequired(employee.firstName, "Prénom")],
    ["lastName", validateRequired(employee.lastName, "Nom")],
    ["email", validateEmail(employee.email)],
    ["salary", validatePositiveNumber(employee.salary)],
    ["hireDate", validateDate(employee.hireDate)],
  ];

  if (employee.phone) {
    checks.push(["phone", validatePhone(employee.phone)]);
  }

  for (const [field, result] of checks) {
    if (!result.valid) errors[field] = result.message;
  }

  const uniqueEmail = validateUniqueValue(employees, "email", employee.email?.trim(), excludedId, true);
  if (!uniqueEmail.valid) errors.email = uniqueEmail.message;

  return { valid: Object.keys(errors).length === 0, errors };
}

export function createEmployee(employeeData) {
  const permission = requirePermission("employees", "create");
  if (!permission.allowed) return denied();
  const employees = getAllRecords("employees");
  if (!employees.success) {
    return { success: false, error: employees.error, message: "Impossible de lire les employés." };
  }

  const validation = validateEmployee(employeeData ?? {}, employees.records);
  if (!validation.valid) {
    return { success: false, error: "VALIDATION_ERROR", errors: validation.errors };
  }

  return create("employees", { ...employeeData, email: employeeData.email.trim().toLowerCase() });
}

export function updateEmployee(id, changes) {
  const permission = requirePermission("employees", "update");
  if (!permission.allowed) return denied();
  const employees = getAllRecords("employees");
  if (!employees.success) {
    return { success: false, error: employees.error, message: "Impossible de lire les employés." };
  }

  const existing = employees.records.find((employee) => employee.id === id);
  if (!existing) {
    return { success: false, error: "RECORD_NOT_FOUND", message: "Employé introuvable." };
  }

  const merged = {
    ...existing,
    ...changes,
    id,
    email: changes.email ? changes.email.trim().toLowerCase() : existing.email,
  };
  const validation = validateEmployee(merged, employees.records, id);
  if (!validation.valid) {
    return { success: false, error: "VALIDATION_ERROR", errors: validation.errors };
  }

  return update("employees", id, merged);
}

export function deleteEmployee(id) {
  const permission = requirePermission("employees", "delete");
  if (!permission.allowed) return denied();
  const orders = getAllRecords("orders");
  if (!orders.success) {
    return { success: false, error: orders.error, message: "Impossible de vérifier les commandes." };
  }

  if (orders.records.some((order) => order.employeeId === id)) {
    return {
      success: false,
      error: "RELATED_RECORD",
      message: "Cet employé ne peut pas être supprimé car des commandes lui sont associées.",
    };
  }

  return remove("employees", id);
}

export function getOwnEmployeeProfile() {
  const session = getCurrentSession();
  if (!session || session.role !== "user") {
    return { success: false, error: "PERMISSION_DENIED", record: null };
  }

  if (typeof session.employeeId !== "string" || !session.employeeId.trim()) {
    return { success: false, error: "EMPLOYEE_ID_UNAVAILABLE", record: null };
  }

  const profile = getRecordById("employees", session.employeeId);
  if (!profile.success) return { success: false, error: profile.error, record: null };
  return { success: true, error: null, record: profile.record };
}

export function getEmployeeListForUser() {
  const permission = requirePermission("employees", "read");
  if (!permission.allowed) return { success: false, error: "PERMISSION_DENIED", records: [] };
  return getAllRecords("employees");
}
