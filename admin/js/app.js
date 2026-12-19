/* BizFlow Admin — App shell: auth guard, sidebar, top bar, language, theme, hash router */
(function () {
  'use strict';
  const BF = window.BF;
  const t = (key, values) => BF.i18n.t(key, values);

  const session = BF.auth.guard('admin', '../index.html');
  if (!session) return;

  const ROUTES = ['dashboard', 'customers', 'products', 'suppliers', 'employees', 'orders', 'accounts'];
  const TITLES = {
    dashboard: 'Tableau de bord', customers: 'Clients', products: 'Produits', suppliers: 'Fournisseurs',
    employees: 'Employés', orders: 'Commandes', accounts: 'Comptes utilisateurs',
  };
  const THEME_KEY = 'bizflow_user_theme'; // same key as the User space → one preference for both

  const view = document.getElementById('view');
  const sidebar = document.getElementById('sidebar');
  const backdrop = document.getElementById('sidebar-backdrop');
  const toggle = document.getElementById('sidebar-toggle');
  const themeButton = document.getElementById('theme-toggle');

  /* ---------- Language ---------- */
  BF.i18n.init();
  document.querySelectorAll('[data-icon]').forEach((n) => { n.insertAdjacentHTML('afterbegin', BF.icon(n.dataset.icon)); });

  /* ---------- Profile: linked employee's name (live), else the account label ---------- */
  function renderProfile() {
    const employee = BF.accountLinks.employee(session.username);
    const name = employee ? BF.accountLinks.displayName(employee) : t(session.accountName || session.name);
    const role = employee
      ? `${t('Administrateur')} · ${employee.position || employee.role || ''}`.replace(/ · $/, '')
      : t('Administrateur · accès complet');
    document.querySelectorAll('[data-profile="name"]').forEach((n) => { n.textContent = name; n.title = name; });
    document.querySelectorAll('[data-profile="role"]').forEach((n) => { n.textContent = role; });
    document.querySelectorAll('[data-profile="avatar"]').forEach((n) => { n.textContent = BF.utils.initials(name); });
    document.querySelectorAll('[data-profile="initial"]').forEach((n) => { n.textContent = (Array.from(name.trim())[0] || '').toLocaleUpperCase(); });
  }

  /* ---------- Theme (same behaviour as user/js/modules/theme-toggle.js) ---------- */
  function readTheme() {
    try { return localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light'; } catch (e) { return 'light'; }
  }
  function applyTheme(theme, persist) {
    const root = document.documentElement;
    if (theme === 'dark') { root.dataset.theme = 'dark'; root.dataset.bsTheme = 'dark'; } else { delete root.dataset.theme; delete root.dataset.bsTheme; }
    if (persist) { try { localStorage.setItem(THEME_KEY, theme); } catch (e) { /* ignore */ } }
    const label = t(theme === 'dark' ? 'Activer le mode clair' : 'Activer le mode sombre');
    themeButton.setAttribute('aria-label', label);
    themeButton.setAttribute('title', label);
    themeButton.setAttribute('aria-pressed', String(theme === 'dark'));
  }
  themeButton.addEventListener('click', () => applyTheme(readTheme() === 'dark' ? 'light' : 'dark', true));
  applyTheme(readTheme(), false);

  /* ---------- Sidebar (mobile) ---------- */
  function setSidebar(open) {
    sidebar.classList.toggle('is-open', open);
    backdrop.classList.toggle('is-visible', open);
    toggle.setAttribute('aria-expanded', String(open));
  }
  toggle.addEventListener('click', () => setSidebar(!sidebar.classList.contains('is-open')));
  backdrop.addEventListener('click', () => setSidebar(false));

  function updateCounts() {
    ['customers', 'products', 'suppliers', 'employees', 'orders'].forEach((k) => {
      const badge = document.querySelector(`[data-count="${k}"]`);
      if (badge) badge.textContent = BF.utils.number(BF.storage.all(k).length);
    });
  }

  document.getElementById('logout').addEventListener('click', async () => {
    const ok = await BF.ui.confirm({ title: t('Déconnexion'), message: BF.utils.escape(t('Voulez-vous vous déconnecter de BizFlow ?')), confirmText: t('Se déconnecter'), danger: false });
    if (!ok) return;
    BF.auth.logout();
    location.replace('../index.html');
  });

  document.getElementById('reset-data').addEventListener('click', async () => {
    const ok = await BF.ui.confirm({
      title: t('Réinitialiser les données'),
      message: BF.utils.escape(t('Toutes les modifications (clients, produits, commandes…) seront remplacées par le jeu de données de démonstration. Continuer ?')),
      confirmText: t('Réinitialiser'),
    });
    if (!ok) return;
    try {
      BF.permissions.assert('data', 'reset');
      BF.storage.reset();
      BF.ui.toast(t('Données de démonstration restaurées.'));
      route();
    } catch (err) {
      BF.ui.toast(t(err.message), 'danger');
    }
  });

  /* ---------- Global search (shared component, same as the User space) ---------- */
  BF.globalSearch.mount(document.getElementById('global-search'), {
    onSelect(result) {
      // Open the record's details once its page is shown.
      sessionStorage.setItem('bizflow_open_record', JSON.stringify({ entity: result.entity, id: result.id }));
      if (location.hash === `#${result.entity}`) route();
      else location.hash = result.entity;
    },
  });

  /* ---------- Router ---------- */
  function route() {
    const name = location.hash.replace('#', '');
    const page = ROUTES.includes(name) ? name : 'dashboard';
    if (page !== name) history.replaceState(null, '', '#dashboard');

    document.querySelectorAll('.sidebar__link[data-route]').forEach((a) => {
      const on = a.dataset.route === page;
      a.classList.toggle('is-active', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    document.title = `${t(TITLES[page])} · BizFlow ${t('Admin')}`;
    setSidebar(false);
    updateCounts();
    renderProfile();

    if (page === 'dashboard') {
      BF.adminDashboard.render(view);
    } else if (page === 'accounts') {
      BF.adminAccounts.render(view);
    } else {
      const ctrl = BF.crud.render(view, BF.adminPages[page]);
      if (sessionStorage.getItem('bizflow_open_create')) {
        sessionStorage.removeItem('bizflow_open_create');
        ctrl.create();
      }
      const pending = sessionStorage.getItem('bizflow_open_record');
      if (pending) {
        sessionStorage.removeItem('bizflow_open_record');
        try {
          const { entity, id } = JSON.parse(pending);
          if (entity === page) ctrl.view(id);
        } catch (e) { /* ignore */ }
      }
    }
    view.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }

  window.addEventListener('hashchange', route);
  // Data changed in another tab (e.g. a User created an order) → refresh the current view.
  window.addEventListener('bizflow:data-changed', (e) => {
    if (e.detail && e.detail.reason === 'language-change') return;
    if (!document.querySelector('.modal.d-block')) route();
    else updateCounts();
  });
  // Language switched (here or in the User space) → re-render everything in the new language.
  window.addEventListener('bizflow:language-changed', () => {
    document.querySelectorAll('.modal.d-block').forEach((m) => m.remove());
    document.body.classList.remove('modal-open');
    applyTheme(readTheme(), false);
    route();
  });
  window.addEventListener('bizflow:account-links-changed', renderProfile);
  window.addEventListener('storage', (e) => {
    if (e.key === 'bizflow_account_links') renderProfile();
    if (e.key === THEME_KEY) applyTheme(readTheme(), false);
  });

  window.BFAdmin = { updateCounts, route };
  route();
})();
