import { getAllRecords, getRecordById, saveDataset } from "./data.service.js";
import { getCurrentSession } from "./auth.service.js";
import { requirePermission } from "./permission.service.js";

const allowedEntities = new Set(["customers", "products", "suppliers", "employees", "orders"]);

function resultSuccess(record = null) {
  return { success: true, record, records: record ? undefined : undefined, error: null };
}

function resultError(error, message) {
  return { success: false, record: null, records: null, error, message };
}

function validateEntity(entityName) {
  if (!allowedEntities.has(entityName)) {
    return resultError("UNKNOWN_ENTITY", `Entité inconnue: ${entityName}.`);
  }
  return null;
}

function generateId(entityName) {
  const prefixes = {
    customers: "CUS",
    products: "PRD",
    suppliers: "SUP",
    employees: "EMP",
    orders: "ORD",
  };
  const randomPart = typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID().slice(0, 8).toUpperCase()
    : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`.toUpperCase();
  return `${prefixes[entityName]}-${randomPart}`;
}

export function getAll(entityName) {
  const invalidEntity = validateEntity(entityName);
  if (invalidEntity) {
    return invalidEntity;
  }

  const permission = requirePermission(entityName, "view");
  if (!permission.allowed) {
    return resultError(permission.error, permission.message);
  }

  const records = getAllRecords(entityName);
  if (!records.success) {
    return resultError(records.error, "Impossible de lire les données.");
  }

  return { success: true, records: records.records, record: null, error: null };
}

export function getById(entityName, id) {
  const invalidEntity = validateEntity(entityName);
  if (invalidEntity) {
    return invalidEntity;
  }

  const permission = requirePermission(entityName, "view");
  if (!permission.allowed) {
    return resultError(permission.error, permission.message);
  }

  if (typeof id !== "string" || id.trim() === "") {
    return resultError("INVALID_ID", "Identifiant invalide.");
  }

  const record = getRecordById(entityName, id);
  if (!record.success) {
    return resultError(record.error, "Aucun enregistrement trouvé pour cet identifiant.");
  }

  return resultSuccess(record.record);
}

export function create(entityName, data) {
  const invalidEntity = validateEntity(entityName);
  if (invalidEntity) {
    return invalidEntity;
  }

  const permission = requirePermission(entityName, "create");
  if (!permission.allowed) {
    return resultError(permission.error, permission.message);
  }
  if (entityName === "orders" && getCurrentSession()?.role === "user") {
    return resultError("USE_ORDER_SERVICE", "Les commandes User doivent être créées avec le service de commande afin de valider les relations et le stock.");
  }

  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return resultError("INVALID_DATA", "Les données à créer sont invalides.");
  }

  const existing = getAllRecords(entityName);
  if (!existing.success) {
    return resultError(existing.error, "Impossible de lire les données existantes.");
  }

  const requestedId = typeof data.id === "string" && data.id.trim() ? data.id.trim() : generateId(entityName);
  if (existing.records.some((record) => record.id === requestedId)) {
    return resultError("DUPLICATE_ID", "Cet identifiant existe déjà.");
  }

  const record = { ...data, id: requestedId };
  const records = [...existing.records, record];
  const writeResult = saveDataset(entityName, records);
  if (!writeResult.success) {
    return resultError(writeResult.error, "Impossible d'enregistrer les données.");
  }

  return resultSuccess(record);
}

export function update(entityName, id, changes) {
  const invalidEntity = validateEntity(entityName);
  if (invalidEntity) {
    return invalidEntity;
  }

  const permission = requirePermission(entityName, "edit");
  if (!permission.allowed) {
    return resultError(permission.error, permission.message);
  }

  if (!changes || typeof changes !== "object" || Array.isArray(changes)) {
    return resultError("INVALID_DATA", "Les modifications sont invalides.");
  }

  const existing = getAllRecords(entityName);
  if (!existing.success) {
    return resultError(existing.error, "Impossible de lire les données existantes.");
  }

  const index = existing.records.findIndex((record) => record.id === id);
  if (index === -1) {
    return resultError("RECORD_NOT_FOUND", "Aucun enregistrement trouvé pour cet identifiant.");
  }

  const updatedRecord = { ...existing.records[index], ...changes, id: existing.records[index].id };
  const records = existing.records.map((record, recordIndex) => recordIndex === index ? updatedRecord : record);
  const writeResult = saveDataset(entityName, records);
  if (!writeResult.success) {
    return resultError(writeResult.error, "Impossible d'enregistrer les modifications.");
  }

  return resultSuccess(updatedRecord);
}

export function remove(entityName, id) {
  const invalidEntity = validateEntity(entityName);
  if (invalidEntity) {
    return invalidEntity;
  }

  const permission = requirePermission(entityName, "delete");
  if (!permission.allowed) {
    return resultError(permission.error, permission.message);
  }

  const existing = getAllRecords(entityName);
  if (!existing.success) {
    return resultError(existing.error, "Impossible de lire les données existantes.");
  }

  const recordIndex = existing.records.findIndex((record) => record.id === id);
  if (recordIndex === -1) {
    return resultError("RECORD_NOT_FOUND", "Aucun enregistrement trouvé pour cet identifiant.");
  }

  const records = existing.records.filter((record) => record.id !== id);
  const writeResult = saveDataset(entityName, records);
  if (!writeResult.success) {
    return resultError(writeResult.error, "Impossible de supprimer l'enregistrement.");
  }

  return resultSuccess(existing.records[recordIndex]);
}

export function generateEntityId(entityName) {
  const invalidEntity = validateEntity(entityName);
  if (invalidEntity) {
    return "";
  }
  return generateId(entityName);
}
