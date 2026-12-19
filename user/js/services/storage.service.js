function getStorage() {
  try {
    if (typeof window === "undefined" || !window.localStorage) {
      return null;
    }

    return window.localStorage;
  } catch (error) {
    console.error("[BizFlow] localStorage is unavailable.", error);
    return null;
  }
}

export function hasStorageKey(key) {
  const storage = getStorage();
  if (!storage) {
    return false;
  }

  try {
    return storage.getItem(key) !== null;
  } catch (error) {
    console.error(`[BizFlow] Unable to check storage key "${key}".`, error);
    return false;
  }
}

export function readStorage(key) {
  const storage = getStorage();
  if (!storage) {
    return { success: false, value: null, error: "StorageUnavailable" };
  }

  try {
    const value = storage.getItem(key);
    return { success: true, value, error: null };
  } catch (error) {
    console.error(`[BizFlow] Unable to read storage key "${key}".`, error);
    return { success: false, value: null, error: "StorageReadError" };
  }
}

export function readStorageJson(key) {
  const rawResult = readStorage(key);
  if (!rawResult.success) {
    return rawResult;
  }

  if (rawResult.value === null) {
    return { success: false, value: null, error: "KeyNotFound" };
  }

  try {
    return { success: true, value: JSON.parse(rawResult.value), error: null };
  } catch (error) {
    console.error(`[BizFlow] Malformed JSON found under key "${key}".`, error);
    return {
      success: false,
      value: null,
      error: "MalformedJson",
      preservedRawValue: rawResult.value,
    };
  }
}

export function writeStorage(key, value) {
  const storage = getStorage();
  if (!storage) {
    return { success: false, error: "StorageUnavailable" };
  }

  try {
    storage.setItem(key, value);
    return { success: true, error: null };
  } catch (error) {
    console.error(`[BizFlow] Unable to save storage key "${key}".`, error);
    const errorName = typeof DOMException !== "undefined" && error instanceof DOMException
      ? error.name
      : "StorageWriteError";
    return { success: false, error: errorName };
  }
}

export function writeStorageJson(key, value) {
  try {
    return writeStorage(key, JSON.stringify(value));
  } catch (error) {
    console.error(`[BizFlow] Unable to serialize value for key "${key}".`, error);
    return { success: false, error: "SerializationError" };
  }
}

export function removeStorageKey(key) {
  const storage = getStorage();
  if (!storage) {
    return { success: false, error: "StorageUnavailable" };
  }

  try {
    storage.removeItem(key);
    return { success: true, error: null };
  } catch (error) {
    console.error(`[BizFlow] Unable to remove storage key "${key}".`, error);
    return { success: false, error: "StorageRemoveError" };
  }
}
