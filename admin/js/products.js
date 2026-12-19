/* BizFlow Admin — Products (CRUD complet + stock) */
(function () {
  'use strict';
  const BF = window.BF;
  const esc = BF.utils.escape;
  const t = (key, values) => BF.i18n.t(key, values);
  const CATEGORIES = ['Informatique', 'Accessoires', 'Bureautique', 'Mobilier', 'Réseau'];
  const supplierName = (id) => (BF.storage.get('suppliers', id) || {}).name || '—';
  const inOrders = (id) => BF.storage.all('orders').filter((o) => o.items.some((it) => it.productId === id));

  function stockState(p) {
    if (p.stock <= 0) return { label: 'Rupture', tone: 'danger', key: 'out' };
    if (p.stock <= p.minStock) return { label: 'Stock faible', tone: 'warning', key: 'low' };
    return { label: 'En stock', tone: 'success', key: 'ok' };
  }

  BF.adminPages = BF.adminPages || {};
  BF.adminPages.products = {
    key: 'products',
    title: 'Produits',
    subtitle: 'Catalogue, prix et niveaux de stock.',
    singular: 'Produit',
    createLabel: 'Nouveau produit',
    defaultSort: { key: 'name', dir: 'asc' },
    label: (r) => r.name,
    stockState,

    columns: [
      { key: 'sku', label: 'Réf.', render: (r) => `<span class="cell-id">${esc(r.sku)}</span>` },
      { key: 'name', label: 'Produit', render: (r) => `<div class="cell-main">${esc(r.name)}</div><div class="cell-sub">${esc(t(r.category))}</div>` },
      { key: 'supplierId', label: 'Fournisseur', sortValue: (r) => supplierName(r.supplierId), render: (r) => esc(supplierName(r.supplierId)) },
      { key: 'price', label: 'Prix', className: 'text-end', render: (r) => BF.utils.money(r.price) },
      { key: 'stock', label: 'Stock', className: 'text-end', render: (r) => `<span class="fw-semibold">${BF.utils.number(r.stock)}</span><div class="cell-sub">${esc(t('seuil {n}', { n: BF.utils.number(r.minStock) }))}</div>` },
      { key: 'state', label: 'État', sortValue: (r) => r.stock - r.minStock, render: (r) => { const s = stockState(r); return BF.ui.badge(t(s.label), s.tone); } },
    ],

    exportColumns: [
      { label: 'ID', value: (r) => r.id },
      { label: 'Référence', value: (r) => r.sku },
      { label: 'Nom', value: (r) => r.name },
      { label: 'Catégorie', value: (r) => t(r.category) },
      { label: 'Fournisseur', value: (r) => supplierName(r.supplierId) },
      { label: 'Prix', value: (r) => r.price },
      { label: 'Stock', value: (r) => r.stock },
      { label: "Seuil d'alerte", value: (r) => r.minStock },
      { label: 'État', value: (r) => t(stockState(r).label) },
    ],

    searchText: (r) => [r.id, r.sku, r.name, r.category, supplierName(r.supplierId)].join(' '),

    filters: [
      { key: 'category', label: 'Catégorie', options: () => CATEGORIES.map((c) => ({ value: c, label: t(c) })) },
      {
        key: 'supplierId', label: 'Fournisseur',
        options: () => BF.storage.all('suppliers').map((s) => ({ value: s.id, label: s.name })),
      },
      {
        key: 'state', label: 'Stock',
        options: () => [{ value: 'ok', label: t('En stock') }, { value: 'low', label: t('Stock faible') }, { value: 'out', label: t('Rupture') }],
        match: (r, v) => stockState(r).key === v,
      },
    ],

    fields: [
      { name: 'name', label: 'Nom du produit', required: true, full: true },
      { name: 'sku', label: 'Référence (SKU)', required: true, placeholder: 'ex. NT-LAP-14' },
      { name: 'category', label: 'Catégorie', type: 'select', required: true, options: () => CATEGORIES.map((c) => ({ value: c, label: t(c) })) },
      {
        name: 'supplierId', label: 'Fournisseur', type: 'select', required: true,
        options: () => BF.storage.all('suppliers').map((s) => ({ value: s.id, label: s.name })),
        display: (r) => esc(supplierName(r.supplierId)),
      },
      { name: 'price', label: 'Prix unitaire', type: 'number', min: 0.01, step: '0.01', required: true, display: (r) => BF.utils.money(r.price) },
      { name: 'stock', label: 'Quantité en stock', type: 'number', min: 0, step: '1', integer: true, required: true },
      { name: 'minStock', label: "Seuil d'alerte", type: 'number', min: 0, step: '1', integer: true, required: true, hint: 'Alerte « stock faible » à partir de ce niveau.' },
    ],

    defaults: () => ({ stock: 0, minStock: 5 }),

    validate(data, current) {
      const e = {};
      if (data.sku) {
        data.sku = data.sku.toUpperCase();
        if (BF.crud.isDuplicate('products', 'sku', data.sku, current && current.id)) e.sku = t('Cette référence existe déjà.');
      }
      if (data.supplierId && !BF.storage.get('suppliers', data.supplierId)) e.supplierId = t('Fournisseur introuvable.');
      return e;
    },

    deleteBlocker(r) {
      const n = inOrders(r.id).length;
      return n ? t('« {name} » figure dans {count} commande(s). Il ne peut pas être supprimé tant qu’elles existent.', { name: r.name, count: n }) : null;
    },
  };
})();
