/* =========================================================
   BizFlow — Account ↔ Employee links (shared by User & Admin)
   The Admin links a login account (e.g. "user") to an existing
   employee. At login, shared/js/auth.js copies the verified
   employeeId into the session; the User space uses it to create
   orders on behalf of that employee.

   Stored apart from the business data (key below), so
   "Réinitialiser les données" does not erase the links.
   An id is only trusted if it matches exactly ONE employee.

   Error codes (same as the User space):
     EMPLOYEE_ID_UNAVAILABLE · EMPLOYEE_NOT_FOUND · AMBIGUOUS_EMPLOYEE_ID
   Load order: after storage.js (if present), before auth.js.
   ========================================================= */
(function () {
  'use strict';
  const BF = (window.BF = window.BF || {});

  const KEY = 'bizflow_account_links';
  // Translated when shared/js/i18n.js is loaded (Admin, login); French otherwise (User space).
  const tr = (key, values) => (BF.i18n ? BF.i18n.t(key, values)
    : key.replace(/\{(\w+)\}/g, (m, k) => (values && k in values ? values[k] : m)));
  const DB_KEY = 'bizflow_db_v1';

  const MESSAGES = {
    EMPLOYEE_ID_UNAVAILABLE: 'Aucun employé n’est associé à ce compte.',
    EMPLOYEE_NOT_FOUND: 'L’employé associé n’existe plus dans la base.',
    AMBIGUOUS_EMPLOYEE_ID: 'Cet identifiant correspond à plusieurs employés : association refusée.',
    ALREADY_LINKED: 'Cet employé est déjà associé à un autre compte.',
    ACCOUNT_NOT_FOUND: 'Compte introuvable.',
  };

  function read() {
    try {
      const v = JSON.parse(localStorage.getItem(KEY));
      return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
    } catch (e) {
      return {};
    }
  }

  function write(map) { localStorage.setItem(KEY, JSON.stringify(map)); }

  /** Employees from BF.storage, or straight from localStorage (login page doesn't load storage.js). */
  function employees() {
    if (BF.storage) return BF.storage.all('employees');
    try {
      const db = JSON.parse(localStorage.getItem(DB_KEY));
      return db && Array.isArray(db.employees) ? db.employees : [];
    } catch (e) {
      return [];
    }
  }

  /** { ok, error, employee } */
  function check(employeeId) {
    if (typeof employeeId !== 'string' || !employeeId.trim()) {
      return { ok: false, error: 'EMPLOYEE_ID_UNAVAILABLE', employee: null };
    }
    const matches = employees().filter((e) => e.id === employeeId);
    if (matches.length === 0) return { ok: false, error: 'EMPLOYEE_NOT_FOUND', employee: null };
    if (matches.length > 1) return { ok: false, error: 'AMBIGUOUS_EMPLOYEE_ID', employee: null };
    return { ok: true, error: null, employee: matches[0] };
  }

  function fail(code) {
    const err = new Error(MESSAGES[code] ? tr(MESSAGES[code]) : code);
    err.code = code;
    throw err;
  }

  BF.accountLinks = {
    KEY,
    MESSAGES,
    check,

    /** Raw linked id (may be invalid). */
    get(username) { return read()[username] || null; },

    /** Verified employeeId for the session, or null. */
    resolve(username) {
      const id = this.get(username);
      return id && check(id).ok ? id : null;
    },

    /** Verified employee record linked to this account, or null. */
    employee(username) {
      const id = this.get(username);
      const c = id ? check(id) : null;
      return c && c.ok ? c.employee : null;
    },

    /** Display name of an employee record ("Prénom Nom", or legacy "name"). */
    displayName(employee) {
      if (!employee) return '';
      return [employee.firstName, employee.lastName].filter(Boolean).join(' ') || employee.name || employee.id;
    },

    /** Username linked to this employee, or null. */
    accountOf(employeeId) {
      const map = read();
      return Object.keys(map).find((u) => map[u] === employeeId) || null;
    },

    link(username, employeeId) {
      BF.permissions.assert('accounts', 'update');
      if (!BF.auth.accounts().some((a) => a.username === username)) fail('ACCOUNT_NOT_FOUND');
      const c = check(employeeId);
      if (!c.ok) fail(c.error);
      const owner = this.accountOf(employeeId);
      if (owner && owner !== username) fail('ALREADY_LINKED');
      const map = read();
      map[username] = employeeId;
      write(map);
      window.dispatchEvent(new CustomEvent('bizflow:account-links-changed', { detail: { username } }));
      return c.employee;
    },

    unlink(username) {
      BF.permissions.assert('accounts', 'update');
      const map = read();
      delete map[username];
      write(map);
      window.dispatchEvent(new CustomEvent('bizflow:account-links-changed', { detail: { username } }));
    },
  };
})();
