/* =========================================================
   BizFlow — Role-Based Access Control
   Official matrix validated by both developers:
     ADMIN → full CRUD on the 5 entities + data management
     USER  → read everything, create orders only
   Every function that writes data must call BF.permissions.assert()
   (hiding buttons is not enough).
   ========================================================= */
(function () {
  'use strict';
  const BF = (window.BF = window.BF || {});

  const CRUD = ['read', 'create', 'update', 'delete'];

  const MATRIX = {
    admin: {
      dashboard: ['read'],
      customers: CRUD,
      products: CRUD,
      suppliers: CRUD,
      employees: CRUD,
      orders: CRUD,
      data: ['export', 'reset'],
      accounts: ['read', 'update'],
    },
    user: {
      dashboard: ['read'],
      customers: ['read'],
      products: ['read'],
      suppliers: ['read'],
      employees: ['read'],
      orders: ['read', 'create'],
      data: ['export'],
    },
  };

  class PermissionError extends Error {
    constructor(module, action) {
      super(`Action non autorisée : ${action} sur ${module}.`);
      this.name = 'PermissionError';
    }
  }

  BF.permissions = {
    MATRIX,
    PermissionError,

    can(module, action, role) {
      const r = role || (BF.auth.current() || {}).role;
      return !!(MATRIX[r] && MATRIX[r][module] && MATRIX[r][module].includes(action));
    },

    assert(module, action) {
      if (!this.can(module, action)) throw new PermissionError(module, action);
    },
  };
})();
