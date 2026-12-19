/* =========================================================
   BizFlow — Authentication (browser-side simulation)
   Educational only: there is no backend, so this is NOT
   production security.
   ========================================================= */
(function () {
  'use strict';
  const BF = (window.BF = window.BF || {});

  const SESSION_KEY = 'bizflow_session';
  const SESSION_LIFETIME_MS = 8 * 60 * 60 * 1000;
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
      const employee = BF.accountLinks ? BF.accountLinks.employee(account.username) : null;
      const employeeId = employee ? employee.id : null;
      const loginAt = new Date();
      const session = {
        username: account.username,
        role: account.role,
        // Linked employee's name when the Admin associated one, else the account's label.
        name: employee ? BF.accountLinks.displayName(employee) : account.name,
        accountName: account.name,
        loginAt: loginAt.toISOString(),
        expiresAt: new Date(loginAt.getTime() + SESSION_LIFETIME_MS).toISOString(),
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
      try {
        const raw = localStorage.getItem(SESSION_KEY);
        if (!raw) return null;

        const session = JSON.parse(raw);
        if (!session || typeof session !== 'object') return null;
        if (!session.username || !session.role || !session.name) return null;
        if (session.role !== 'user' && session.role !== 'admin') return null;

        const loginTime = Date.parse(session.loginAt);
        if (!Number.isFinite(loginTime)) return null;

        let expirationTime = Date.parse(session.expiresAt);
        if (!Number.isFinite(expirationTime)) {
          expirationTime = loginTime + SESSION_LIFETIME_MS;
        } else {
          expirationTime = Math.min(expirationTime, loginTime + SESSION_LIFETIME_MS);
        }

        if (Date.now() >= expirationTime) {
          localStorage.removeItem(SESSION_KEY);
          return null;
        }

        return session;
      } catch (e) { return null; }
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
