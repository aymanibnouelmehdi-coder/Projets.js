const storageMap = new Map();
const originalSharedStorage = window.BF?.storage ?? null;

window.localStorage = {
  getItem(key) {
    return storageMap.has(key) ? storageMap.get(key) : null;
  },
  setItem(key, value) {
    storageMap.set(key, String(value));
  },
  removeItem(key) {
    storageMap.delete(key);
  },
};
globalThis.localStorage = window.localStorage;
if (window.BF) window.BF.storage = null;

const {
  initializeUserData,
  getAllRecords,
  saveDataset,
  resetInitialData,
  isEntityInitialized,
} = await import("../services/data.service.js");

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

export async function runPersistenceTests() {
  storageMap.clear();
  const loginAt = new Date().toISOString();
  window.localStorage.setItem("bizflow_session", JSON.stringify({
    username: "admin",
    role: "admin",
    name: "Administrateur",
    loginAt,
    expiresAt: new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString(),
  }));
  let report = await initializeUserData();
  assert(report.initialized.length === 5, "First launch must initialize five entities");

  const originalCustomers = getAllRecords("customers");
  assert(originalCustomers.success, "Customers must be readable");

  const modifiedCustomers = [{ id: "CUSTOM-TEST", firstName: "Test" }];
  assert(saveDataset("customers", modifiedCustomers).success, "Customer test data must be writable");

  report = await initializeUserData();
  assert(report.preserved.includes("customers"), "Existing customers must be preserved");
  assert(getAllRecords("customers").records[0].id === "CUSTOM-TEST", "Reload must preserve modified customer data");

  storageMap.set("bizflow_db_v1", "{invalid-json");
  report = await initializeUserData();
  assert(report.failures.includes("MalformedJson"), "Malformed shared database must be reported");
  assert(storageMap.get("bizflow_db_v1") === "{invalid-json", "Malformed shared database must not be overwritten");

  storageMap.set("unrelated-key", "keep-me");
  const resetReport = await resetInitialData();
  assert(resetReport.reset.length === 5, "Reset must restore five entities");
  assert(storageMap.get("unrelated-key") === "keep-me", "Reset must preserve unrelated storage keys");

  assert(saveDataset("employees", []).success, "Empty employee datasets must be writable");
  assert(getAllRecords("employees").records.length === 0, "Empty employee datasets must remain readable");

  assert(isEntityInitialized("orders"), "Orders must be recognized as initialized");

  for (const key of [
    "bizflow_db_v1",
  ]) {
    assert(storageMap.has(key), `Missing initialized key: ${key}`);
  }

  console.info("[BizFlow] Persistence test suite passed.", {
    firstLaunch: originalCustomers.success,
    reloadPreserved: true,
    missingKeyInitialized: true,
    malformedPreserved: true,
    reset: true,
    emptyDataset: true,
  });
}

try {
  await runPersistenceTests();
} finally {
  if (window.BF) window.BF.storage = originalSharedStorage;
}
