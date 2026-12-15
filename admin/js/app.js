/* BizFlow Admin — App shell: auth guard, sidebar, hash router */
(function () {
  'use strict';
  const BF = window.BF;

  const session = BF.auth.guard('admin', '../index.html');
  if (!session) return;

  const ROUTES = ['dashboard', 'customers', 'products', 'suppliers', 'employees', 'orders', 'accounts'];
  const TITLES = { accounts: 'Comptes utilisateurs', dashboard: 'Tableau de bord', customers: 'Clients', products: 'Produits', suppliers: 'Fournisseurs', employees: 'Employés', orders: 'Commandes' };

  const view = document.getElementById('view');
  const sidebar = document.getElementById('sidebar');
  const backdrop = document.getElementById('sidebar-backdrop');
  const toggle = document.getElementById('sidebar-toggle');

  /* ---------- Sidebar ---------- */
  document.querySelectorAll('[data-icon]').forEach((n) => { n.insertAdjacentHTML('afterbegin', BF.icon(n.dataset.icon)); });
  document.getElementById('user-name').textContent = session.name;
  document.getElementById('user-avatar').textContent = BF.utils.initials(session.name);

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
      if (badge) badge.textContent = BF.storage.all(k).length;
    });
  }

  document.getElementById('logout').addEventListener('click', async () => {
    const ok = await BF.ui.confirm({ title: 'Déconnexion', message: 'Voulez-vous vous déconnecter de BizFlow ?', confirmText: 'Se déconnecter', danger: false });
    if (!ok) return;
    BF.auth.logout();
    location.replace('../index.html');
  });

  document.getElementById('reset-data').addEventListener('click', async () => {
    const ok = await BF.ui.confirm({
      title: 'Réinitialiser les données',
      message: 'Toutes les modifications (clients, produits, commandes…) seront remplacées par le jeu de données de démonstration. Continuer ?',
      confirmText: 'Réinitialiser',
    });
    if (!ok) return;
    try {
      BF.permissions.assert('data', 'reset');
      BF.storage.reset();
      BF.ui.toast('Données de démonstration restaurées.');
      route();
    } catch (err) {
      BF.ui.toast(err.message, 'danger');
    }
  });

  /* ---------- Router ---------- */
  function route() {
    const name = location.hash.replace('#', '');
    const page = ROUTES.includes(name) ? name : 'dashboard';
    if (page !== name) { history.replaceState(null, '', '#dashboard'); }

    document.querySelectorAll('.sidebar__link[data-route]').forEach((a) => {
      const on = a.dataset.route === page;
      a.classList.toggle('is-active', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    document.title = `${TITLES[page]} · BizFlow Admin`;
    setSidebar(false);
    updateCounts();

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
    }
    view.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }

  window.addEventListener('hashchange', route);
  // Data changed in another tab (e.g. a User created an order) → refresh the current view.
  window.addEventListener('bizflow:data-changed', () => {
    if (!document.querySelector('.modal.d-block')) route();
    else updateCounts();
  });

  window.BFAdmin = { updateCounts, route };
  route();
})();
