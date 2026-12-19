import { getCurrentSession } from "./auth.service.js";

const ACTION_ALIASES = Object.freeze({ view: "read", edit: "update" });

function policy() {
  return globalThis.window?.BF?.permissions ?? null;
}

export function getUserPermissions() {
  return policy()?.MATRIX?.user ?? Object.freeze({});
}

export function canPerform(entityName, action, record = null) {
  const permissions = policy();
  const session = getCurrentSession();
  if (!permissions || !session) return false;
  const canonicalAction = ACTION_ALIASES[action] ?? action;
  return record
    ? permissions.canAccess(entityName, canonicalAction, record, session)
    : permissions.can(entityName, canonicalAction, session.role);
}

export function requirePermission(entityName, action) {
  if (canPerform(entityName, action)) {
    return { allowed: true, error: null };
  }

  return {
    allowed: false,
    error: "PERMISSION_DENIED",
    message: `Cette action n'est pas autorisée pour l'entité ${entityName}.`,
  };
}

export function requireResourcePermission(entityName, action, record) {
  if (canPerform(entityName, action, record)) {
    return { allowed: true, error: null };
  }
  return {
    allowed: false,
    error: "PERMISSION_DENIED",
    message: `Cette action n'est pas autorisée pour cette ressource ${entityName}.`,
  };
}
