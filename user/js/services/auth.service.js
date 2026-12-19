import { appConfig } from "../config/app.config.js";
import {
  readStorageJson,
  removeStorageKey,
} from "./storage.service.js";

const SESSION_KEY = "bizflow_session";

function parseTimestamp(value) {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : NaN;
  }

  if (typeof value === "string") {
    const timestamp = Date.parse(value);
    if (Number.isFinite(timestamp)) {
      return timestamp;
    }
  }

  return NaN;
}

function isValidCommonSession(session) {
  if (!session || typeof session !== "object") {
    return false;
  }

  if (typeof session.username !== "string" || !session.username.trim()) {
    return false;
  }

  if (typeof session.name !== "string" || !session.name.trim()) {
    return false;
  }

  if (session.role !== "user" && session.role !== "admin") {
    return false;
  }

  const loginTimestamp = parseTimestamp(session.loginAt);
  if (!Number.isFinite(loginTimestamp)) {
    return false;
  }

  let expirationTimestamp = parseTimestamp(session.expiresAt);
  if (!Number.isFinite(expirationTimestamp)) {
    expirationTimestamp = loginTimestamp
      + appConfig.sessionConfig.lifetimeSeconds * 1000;
  } else {
    expirationTimestamp = Math.min(
      expirationTimestamp,
      loginTimestamp + appConfig.sessionConfig.lifetimeSeconds * 1000,
    );
  }

  return Date.now() >= loginTimestamp
    && Date.now() < expirationTimestamp;
}

function adaptCommonSession(session) {
  return {
    userId: session.username,
    email: `${session.username}@app.com`,
    displayName: session.name,
    role: session.role,
    loginTimestamp: parseTimestamp(session.loginAt),
    ...(typeof session.employeeId === "string" && session.employeeId.trim()
      ? { employeeId: session.employeeId }
      : {}),
  };
}

export function getCurrentSession() {
  const result = readStorageJson(SESSION_KEY);

  if (!result.success) {
    if (result.error === "MalformedJson") {
      console.error("[BizFlow] Malformed session data was detected and preserved.");
    }
    return null;
  }

  if (!isValidCommonSession(result.value)) {
    return null;
  }

  return adaptCommonSession(result.value);
}

export function hasValidSession() {
  return getCurrentSession() !== null;
}

// Legacy compatibility only: this service never creates or stores a session.
// Session creation is exclusively handled by shared/js/auth.js.
export function login(email, password) {
  const normalizedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
  const credential = appConfig.auth.credentials.find((account) =>
    account.email.toLowerCase() === normalizedEmail
    && account.password === password
  );

  if (!credential) {
    return { success: false, error: "INVALID_CREDENTIALS", session: null };
  }

  const current = getCurrentSession();
  if (!current) {
    return { success: false, error: "USE_COMMON_LOGIN", session: null };
  }

  const expectedUsername = credential.role === "user" ? "user" : "admin";
  if (current.role !== credential.role || current.userId !== expectedUsername) {
    return { success: false, error: "USE_COMMON_LOGIN", session: null };
  }

  return { success: true, error: null, session: current };
}

export function logout() {
  return removeStorageKey(SESSION_KEY);
}

export function clearInvalidSession() {
  const result = readStorageJson(SESSION_KEY);

  if (!result.success) {
    if (result.error === "MalformedJson") {
      return { success: false, error: "MALFORMED_SESSION" };
    }
    return { success: true, error: null };
  }

  if (!isValidCommonSession(result.value)) {
    removeStorageKey(SESSION_KEY);
  }

  return { success: true, error: null };
}
