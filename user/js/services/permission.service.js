import { getCurrentSession } from "./auth.service.js";

const userPermissions = Object.freeze({
  customers: Object.freeze({ view: true, create: false, edit: false, delete: false }),
  products: Object.freeze({ view: true, create: false, edit: false, delete: false }),
  suppliers: Object.freeze({ view: true, create: false, edit: false, delete: false }),
  employees: Object.freeze({ view: false, create: false, edit: false, delete: false }),
  orders: Object.freeze({ view: true, create: true, edit: false, delete: false }),
});

export function getUserPermissions() {
  return userPermissions;
}

export function canPerform(entityName, action) {
  const session = getCurrentSession();
  if (!session || session.role !== "user") {
    return false;
  }

  const permissionSet = userPermissions[entityName];
  if (!permissionSet) {
    return false;
  }

  return permissionSet[action] === true;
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
