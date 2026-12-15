/* =========================================================
   BizFlow — Authentication (browser-side simulation)
   Educational only: there is no backend, so this is NOT
   production security.
   ========================================================= */
(function () {
  'use strict';
  const BF = (window.BF = window.BF || {});

  const SESSION_KEY = 'bizflow_session';
  const ACCOUNTS = [
    { username: 'admin', password: 'admin123', role: 'admin', name: 'Administrateur' },
    { username: 'user', password: 'user123', role: 'user', name: 'Utilisateur' },
  ];

  BF.auth = {
    /** Returns the session or null when the credentials are wrong. */
    login(username, password) {
      const u = String(username || '').trim().toLowerCase();
      const account = ACCOUNTS.find((a) => a.username === u && a.password === password);
      if (!account) return null;
      // Employee linked by the Admin (shared/js/account-links.js), only if it is verified.
      const employeeId = BF.accountLinks ? BF.accountLinks.resolve(account.username) : null;
      const session = {
        username: account.username,
        role: account.role,
        name: account.name,
        loginAt: new Date().toISOString(),
        ...(employeeId ? { employeeId } : {}),
      };
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
      return session;
    },

    /** Public list of accounts (never exposes passwords). */
    accounts() {
      return ACCOUNTS.map(({ username, role, name }) => ({ username, role, name }));
    },

    logout() { localStorage.removeItem(SESSION_KEY); },

    current() {
      try { return JSON.parse(localStorage.getItem(SESSION_KEY)); } catch (e) { return null; }
    },

    /** Path of a role's space, relative to the project root. */
    home(role) { return role === 'admin' ? 'admin/admin.html' : 'user/user.html'; },

    /**
     * Page guard. Redirects to the login page if nobody is logged in
     * or if the logged-in role is not the expected one.
     */
    guard(role, loginUrl) {
      const s = this.current();
      if (!s) { location.replace(loginUrl); return null; }
      if (role && s.role !== role) { location.replace(`${loginUrl}?denied=1`); return null; }
      return s;
    },
  };
})();
