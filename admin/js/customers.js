/* BizFlow Admin — Customers (CRUD complet) */
(function () {
  'use strict';
  const BF = window.BF;
  const esc = BF.utils.escape;
  const t = (key, values) => BF.i18n.t(key, values);
  const TYPES = ['Entreprise', 'Particulier'];
  const ordersOf = (id) => BF.storage.all('orders').filter((o) => o.customerId === id);

  BF.adminPages = BF.adminPages || {};
  BF.adminPages.customers = {
    key: 'customers',
    title: 'Clients',
    subtitle: 'Gérez le portefeuille clients de l’entreprise.',
    singular: 'Client',
    createLabel: 'Nouveau client',
    defaultSort: { key: 'name', dir: 'asc' },
    label: (r) => r.name,

    columns: [
      { key: 'id', label: 'ID', render: (r) => `<span class="cell-id">${esc(r.id)}</span>` },
      { key: 'name', label: 'Client', render: (r) => `<div class="cell-main">${esc(r.name)}</div><div class="cell-sub">${esc(r.email)}</div>` },
      { key: 'type', label: 'Type', render: (r) => BF.ui.badge(t(r.type), r.type === 'Entreprise' ? 'primary' : 'neutral') },
      { key: 'phone', label: 'Téléphone' },
      { key: 'city', label: 'Ville' },
      {
        key: 'orders', label: 'Commandes', className: 'text-end',
        sortValue: (r) => ordersOf(r.id).length,
        render: (r) => String(ordersOf(r.id).length),
      },
    ],

    exportColumns: [
      { label: 'ID', value: (r) => r.id },
      { label: 'Nom', value: (r) => r.name },
      { label: 'Type', value: (r) => t(r.type) },
      { label: 'Email', value: (r) => r.email },
      { label: 'Téléphone', value: (r) => r.phone },
      { label: 'Ville', value: (r) => r.city },
      { label: 'Commandes', value: (r) => ordersOf(r.id).length },
    ],

    searchText: (r) => [r.id, r.name, r.email, r.phone, r.city].join(' '),

    filters: [
      { key: 'type', label: 'Type', options: () => TYPES.map((x) => ({ value: x, label: t(x) })) },
      {
        key: 'city', label: 'Ville',
        options: () => [...new Set(BF.storage.all('customers').map((c) => c.city))].sort().map((c) => ({ value: c, label: c })),
      },
    ],

    fields: [
      { name: 'name', label: 'Nom / Raison sociale', required: true, full: true },
      { name: 'type', label: 'Type', type: 'select', required: true, options: () => TYPES.map((x) => ({ value: x, label: t(x) })) },
      { name: 'email', label: 'Email', type: 'email', required: true },
      { name: 'phone', label: 'Téléphone', type: 'tel', required: true, placeholder: '+33 6 12 34 56 78' },
      { name: 'city', label: 'Ville', required: true },
    ],

    defaults: () => ({ type: 'Entreprise' }),

    validate(data, current) {
      const e = {};
      if (data.email && BF.crud.isDuplicate('customers', 'email', data.email, current && current.id)) {
        e.email = t('Un client utilise déjà cet email.');
      }
      return e;
    },

    deleteBlocker(r) {
      const n = ordersOf(r.id).length;
      return n ? t('« {name} » est lié à {count} commande(s). Supprimez ou réattribuez ces commandes d’abord.', { name: r.name, count: n }) : null;
    },
  };
})();
