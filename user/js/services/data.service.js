import { appConfig } from "../config/app.config.js";
import {
  hasStorageKey,
  readStorageJson,
  writeStorageJson,
} from "./storage.service.js";

const SHARED_DATABASE_KEY = "bizflow_db_v1";

const entityNames = Object.freeze([
  "customers",
  "products",
  "suppliers",
  "employees",
  "orders",
]);

function permissionPolicy() {
  return typeof window !== "undefined" ? window.BF?.permissions ?? null : null;
}

function currentSession() {
  return typeof window !== "undefined" ? window.BF?.auth?.current?.() ?? null : null;
}

function canReadCollection(entityName) {
  const session = currentSession();
  return Boolean(session && permissionPolicy()?.can(entityName, "read", session.role));
}

function findById(entityName, recordId) {
  const shared = getSharedStorage();
  if (shared?.findByIdResult) return shared.findByIdResult(entityName, recordId);
  if (shared) {
    const record = shared.get(entityName, recordId);
    return { success: Boolean(record), record: record || null, error: record ? null : "RecordNotFound" };
  }

  const result = readSharedDatabase();
  if (!result.success || !Array.isArray(result.recordsByEntity[entityName])) {
    return { success: false, record: null, error: result.error || "UnexpectedStructure" };
  }
  const matches = result.recordsByEntity[entityName].filter((item) => item?.id === recordId);
  if (matches.length > 1) return { success: false, record: null, error: entityName === "employees" ? "AMBIGUOUS_EMPLOYEE_ID" : "AMBIGUOUS_ID" };
  return matches.length === 1
    ? { success: true, record: matches[0], error: null }
    : { success: false, record: null, error: entityName === "employees" ? "EMPLOYEE_NOT_FOUND" : "RecordNotFound" };
}

function readEntity(entityName) {
  const shared = getSharedStorage();
  if (shared) {
    try {
      return { success: true, records: shared.all(entityName), error: null };
    } catch (error) {
      return { success: false, records: [], error: "SharedStorageReadError" };
    }
  }
  const result = readSharedDatabase();
  if (!result.success) return { success: false, records: [], error: result.error };
  const records = result.recordsByEntity[entityName];
  return isValidDataset(records)
    ? { success: true, records, error: null }
    : { success: false, records: [], error: "UnexpectedStructure" };
}

function getSharedStorage() {
  return typeof window !== "undefined" && window.BF?.storage
    ? window.BF.storage
    : null;
}

function readSharedDatabase() {
  const shared = getSharedStorage();
  if (shared) {
    return {
      success: true,
      recordsByEntity: Object.fromEntries(
        entityNames.map((entityName) => [entityName, shared.all(entityName)]),
      ),
      error: null,
    };
  }

  const result = readStorageJson(SHARED_DATABASE_KEY);
  if (!result.success) {
    return { success: false, recordsByEntity: null, error: result.error };
  }

  if (!result.value || typeof result.value !== "object") {
    return { success: false, recordsByEntity: null, error: "UnexpectedStructure" };
  }

  return { success: true, recordsByEntity: result.value, error: null };
}

function getEntityKey(entityName) {
  if (getSharedStorage()) {
    return SHARED_DATABASE_KEY;
  }
  return appConfig.storageKeys[entityName] ?? null;
}

function isValidDataset(value) {
  return Array.isArray(value);
}

async function fetchInitialDatasets() {
  const entries = await Promise.all(
    entityNames.map(async (entityName) => {
      const path = appConfig.dataPaths[entityName];

      try {
        const response = await fetch(path);
        if (!response.ok) {
          throw new Error(`HTTP ${response.status} while loading ${path}`);
        }

        const value = await response.json();
        if (!isValidDataset(value)) {
          throw new Error(`Invalid dataset structure in ${path}: expected an array`);
        }

        return [entityName, { success: true, value, error: null }];
      } catch (error) {
        console.error(`[BizFlow] Failed to load ${path}.`, error);
        return [entityName, { success: false, value: null, error }];
      }
    }),
  );

  return Object.fromEntries(entries);
}

export async function initializeUserData() {
  const shared = getSharedStorage();

  if (shared?.migrateLegacyUserData) {
    const session = currentSession();
    const migration = session?.role === "admin"
      ? shared.migrateLegacyUserData()
      : null;
    return {
      initialized: [],
      preserved: entityNames,
      malformed: migration?.malformed ?? [],
      failures: migration?.failures ?? [],
      migration,
    };
  }

  const sharedDatabase = readSharedDatabase();
  if (!sharedDatabase.success) {
    if (sharedDatabase.error === "KeyNotFound") {
      const initialDatasets = await fetchInitialDatasets();
      const db = {};

      for (const entityName of entityNames) {
        const loadResult = initialDatasets[entityName];
        db[entityName] = loadResult.success ? loadResult.value : [];
      }

      const writeResult = writeStorageJson(SHARED_DATABASE_KEY, db);
      if (!writeResult.success) {
        return { initialized: [], preserved: [], malformed: [], failures: [writeResult.error], migration: null };
      }

      return { initialized: entityNames, preserved: [], malformed: [], failures: [], migration: null };
    }

    return { initialized: [], preserved: [], malformed: [], failures: [sharedDatabase.error], migration: null };
  }

  return { initialized: [], preserved: entityNames, malformed: [], failures: [], migration: null };
}

export function getAllRecords(entityName) {
  if (!entityNames.includes(entityName)) {
    return { success: false, records: [], error: "UnknownEntity" };
  }

  // Employees are intentionally not a readable collection for User accounts.
  if (!canReadCollection(entityName)) {
    return { success: false, records: [], error: "PERMISSION_DENIED" };
  }

  return readEntity(entityName);
}

export function getRecordById(entityName, recordId) {
  if (!entityNames.includes(entityName)) {
    return { success: false, record: null, error: "UnknownEntity" };
  }
  const session = currentSession();
  const permissions = permissionPolicy();
  if (!session || !permissions) {
    return { success: false, record: null, error: "PERMISSION_DENIED" };
  }

  // A User may request only a specific employee ID. This path never returns
  // or exposes the employee collection, including when the mapping is absent.
  if (entityName === "employees" && session.role === "user") {
    if (!session.employeeId) return { success: false, record: null, error: "EMPLOYEE_ID_UNAVAILABLE" };
    if (recordId !== session.employeeId) return { success: false, record: null, error: "PERMISSION_DENIED" };
    const match = findById(entityName, recordId);
    if (!match.success) return { success: false, record: null, error: match.error };
    if (!permissions.canAccess(entityName, "read", match.record, session)) {
      return { success: false, record: null, error: "PERMISSION_DENIED" };
    }
    return match;
  }

  if (!permissions.can(entityName, "read", session.role)) {
    return { success: false, record: null, error: "PERMISSION_DENIED" };
  }
  return findById(entityName, recordId);
}

function writeDataset(entityName, records) {
  if (!entityNames.includes(entityName) || !isValidDataset(records)) {
    return { success: false, error: entityNames.includes(entityName) ? "UnexpectedStructure" : "UnknownEntity" };
  }

  const shared = getSharedStorage();
  if (shared) {
    try {
      const existingIds = new Set(records.map((record) => record?.id).filter(Boolean));
      if (existingIds.size !== records.length) {
        return { success: false, error: "DuplicateOrMissingId" };
      }
      shared.replace(entityName, records);
      return { success: true, error: null };
    } catch (error) {
      return { success: false, error: "SharedStorageWriteError" };
    }
  }

  const storageKey = getEntityKey(entityName);
  if (!storageKey) {
    return { success: false, error: "UnknownEntity" };
  }

  const existing = readSharedDatabase();
  if (existing.success) {
    const database = existing.recordsByEntity;
    database[entityName] = records;
    return writeStorageJson(SHARED_DATABASE_KEY, database);
  }

  if (existing.error === "KeyNotFound") {
    const database = Object.fromEntries(entityNames.map((name) => [name, []]));
    database[entityName] = records;
    return writeStorageJson(SHARED_DATABASE_KEY, database);
  }

  return { success: false, error: existing.error };
}

export function saveDataset(entityName, records) {
  const session = currentSession();
  if (!session || !permissionPolicy()?.can(entityName, "update", session.role)) {
    return { success: false, error: "PERMISSION_DENIED" };
  }
  return writeDataset(entityName, records);
}

export function isEntityInitialized(entityName) {
  if (!entityNames.includes(entityName)) {
    return false;
  }

  const result = getAllRecords(entityName);
  return result.success;
}

export async function resetInitialData() {
  const session = currentSession();
  const permissions = permissionPolicy();
  if (!session || !permissions || !entityNames.every((entityName) => permissions.can(entityName, "update", session.role))) {
    return { reset: [], failures: ["PERMISSION_DENIED"] };
  }
  const initialDatasets = await fetchInitialDatasets();
  const db = {};
  const report = { reset: [], failures: [] };

  for (const entityName of entityNames) {
    const loadResult = initialDatasets[entityName];
    if (!loadResult.success) {
      report.failures.push({ entityName, error: loadResult.error });
      continue;
    }
    db[entityName] = loadResult.value;
    report.reset.push(entityName);
  }

  const writeResult = writeStorageJson(SHARED_DATABASE_KEY, db);
  if (!writeResult.success) {
    report.failures.push({ entityName: "shared_database", error: writeResult.error });
  }

  return report;
}
