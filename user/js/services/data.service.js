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
    const migration = shared.migrateLegacyUserData();
    return {
      initialized: [],
      preserved: entityNames,
      malformed: migration.malformed,
      failures: migration.failures,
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

  const sharedDatabase = readSharedDatabase();
  if (!sharedDatabase.success) {
    return { success: false, records: [], error: sharedDatabase.error };
  }

  const records = sharedDatabase.recordsByEntity[entityName];
  if (!isValidDataset(records)) {
    return { success: false, records: [], error: "UnexpectedStructure" };
  }

  return { success: true, records, error: null };
}

export function getRecordById(entityName, recordId) {
  const result = getAllRecords(entityName);
  if (!result.success) {
    return { success: false, record: null, error: result.error };
  }

  const record = result.records.find((item) => item.id === recordId);
  if (!record) {
    return { success: false, record: null, error: "RecordNotFound" };
  }

  return { success: true, record, error: null };
}

export function saveDataset(entityName, records) {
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

      const sharedDatabase = readSharedDatabase();
      if (!sharedDatabase.success) {
        return { success: false, error: sharedDatabase.error };
      }

      const database = sharedDatabase.recordsByEntity;
      database[entityName] = records;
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

export function isEntityInitialized(entityName) {
  if (!entityNames.includes(entityName)) {
    return false;
  }

  const result = getAllRecords(entityName);
  return result.success;
}

export async function resetInitialData() {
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
