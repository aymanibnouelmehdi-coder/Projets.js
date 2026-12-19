/* BizFlow Admin — Suppliers (CRUD complet) */
(function () {
  'use strict';
  const BF = window.BF;
  const esc = BF.utils.escape;
  const t = (key, values) => BF.i18n.t(key, values);
  const productsOf = (id) => BF.storage.all('products').filter((p) => p.supplierId === id);

  BF.adminPages = BF.adminPages || {};
  BF.adminPages.suppliers = {
    key: 'suppliers',
    title: 'Fournisseurs',
    subtitle: 'Partenaires qui approvisionnent le catalogue produits.',
    singular: 'Fournisseur',
    createLabel: 'Nouveau fournisseur',
    defaultSort: { key: 'name', dir: 'asc' },
    label: (r) => r.name,

    columns: [
      { key: 'id', label: 'ID', render: (r) => `<span class="cell-id">${esc(r.id)}</span>` },
      { key: 'name', label: 'Fournisseur', render: (r) => `<div class="cell-main">${esc(r.name)}</div><div class="cell-sub">${esc(r.email)}</div>` },
      { key: 'contact', label: 'Contact' },
      { key: 'phone', label: 'Téléphone' },
      { key: 'city', label: 'Ville', render: (r) => `${esc(r.city)}<div class="cell-sub">${esc(r.country)}</div>` },
      {
        key: 'products', label: 'Produits', className: 'text-end',
        sortValue: (r) => productsOf(r.id).length,
        render: (r) => String(productsOf(r.id).length),
      },
    ],

    exportColumns: [
      { label: 'ID', value: (r) => r.id },
      { label: 'Nom', value: (r) => r.name },
      { label: 'Contact', value: (r) => r.contact },
      { label: 'Email', value: (r) => r.email },
      { label: 'Téléphone', value: (r) => r.phone },
      { label: 'Ville', value: (r) => r.city },
      { label: 'Pays', value: (r) => r.country },
      { label: 'Produits', value: (r) => productsOf(r.id).length },
    ],

    searchText: (r) => [r.id, r.name, r.contact, r.email, r.phone, r.city, r.country].join(' '),

    filters: [
      {
        key: 'country', label: 'Pays',
        options: () => [...new Set(BF.storage.all('suppliers').map((s) => s.country))].sort().map((c) => ({ value: c, label: c })),
      },
    ],

    fields: [
      { name: 'name', label: 'Raison sociale', required: true, full: true },
      { name: 'contact', label: 'Personne de contact', required: true },
      { name: 'email', label: 'Email', type: 'email', required: true },
      { name: 'phone', label: 'Téléphone', type: 'tel', required: true },
      { name: 'city', label: 'Ville', required: true },
      { name: 'country', label: 'Pays', required: true },
    ],

    defaults: () => ({ country: 'France' }),

    validate(data, current) {
      const e = {};
      if (data.name && BF.crud.isDuplicate('suppliers', 'name', data.name, current && current.id)) {
        e.name = t('Ce fournisseur existe déjà.');
      }
      return e;
    },

    deleteBlocker(r) {
      const n = productsOf(r.id).length;
      return n ? t('« {name} » fournit {count} produit(s). Changez leur fournisseur ou supprimez-les d’abord.', { name: r.name, count: n }) : null;
    },
  };
})();
