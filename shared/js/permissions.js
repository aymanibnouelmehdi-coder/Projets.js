/* =========================================================
   BizFlow — Central permission policy
   This policy is shared by both application spaces. Browser-side
   checks are application controls, not server-side security.
   ========================================================= */
(function () {
  'use strict';
  const BF = (window.BF = window.BF || {});
  const CRUD = Object.freeze(['create', 'read', 'update', 'delete']);
  const MATRIX = Object.freeze({
    admin: Object.freeze({
      customers: CRUD,
      products: CRUD,
      suppliers: CRUD,
      orders: CRUD,
      employees: CRUD,
      data: Object.freeze(['reset']),              // Admin: "Réinitialiser les données"
      accounts: Object.freeze(['read', 'update']), // Admin: link accounts ↔ employees
    }),
    user: Object.freeze({
      customers: Object.freeze(['read']),
      products: Object.freeze(['read']),
      suppliers: Object.freeze(['read']),
      orders: Object.freeze(['read', 'create']),
      employees: Object.freeze(['readOwn']),
    }),
  });

  class PermissionError extends Error {
    constructor(resource, action) {
      super(BF.i18n ? BF.i18n.t('Action non autorisée : {action} sur {resource}.', { action, resource })
        : `Action non autorisée : ${action} sur ${resource}.`);
      this.name = 'PermissionError';
      this.code = 'PERMISSION_DENIED';
      this.resource = resource;
      this.action = action;
    }
  }

  function currentSession() {
    return BF.auth?.current?.() || null;
  }

  const permissions = {
    MATRIX,
    CRUD,
    PermissionError,

    can(resource, action, role) {
      const resolvedRole = role || currentSession()?.role;
      return Boolean(MATRIX[resolvedRole]?.[resource]?.includes(action));
    },

    canAccess(resource, action, record, session = currentSession()) {
      if (!session || !record || typeof record !== 'object') return false;
      if (this.can(resource, action, session.role)) return true;
      return resource === 'employees'
        && action === 'read'
        && session.role === 'user'
        && MATRIX.user.employees.includes('readOwn')
        && typeof session.employeeId === 'string'
        && session.employeeId.trim() !== ''
        && record.id === session.employeeId;
    },

    assert(resource, action, role) {
      if (!this.can(resource, action, role)) throw new PermissionError(resource, action);
    },

    assertAccess(resource, action, record, session = currentSession()) {
      if (!this.canAccess(resource, action, record, session)) {
        throw new PermissionError(resource, action);
      }
    },
  };

  BF.permissions = permissions;
})();
