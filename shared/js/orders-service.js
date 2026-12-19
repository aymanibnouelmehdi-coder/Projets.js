/* =========================================================
   BizFlow — Orders business rules (shared by User & Admin)
   - Stock is checked and reserved when an order is created.
   - A cancelled order releases its stock.
   - Editing / deleting an order restores the previous stock first.
   - The unit price is frozen at order time.
   The User service calls the validated storage order operation;
   Admin uses create / update / remove here. Permissions are checked
   in the shared policy and storage API.
   ========================================================= */
(function () {
  'use strict';
  const BF = (window.BF = window.BF || {});
  const S = () => BF.storage;
  // Translated when shared/js/i18n.js is loaded (Admin, login); French otherwise (User space).
  const tr = (key, values) => (BF.i18n ? BF.i18n.t(key, values)
    : key.replace(/\{(\w+)\}/g, (m, k) => (values && k in values ? values[k] : m)));

  const STATUS = {
    pending:   { label: 'En attente', tone: 'warning' },
    completed: { label: 'Livrée',     tone: 'success' },
    cancelled: { label: 'Annulée',    tone: 'danger' },
  };

  class ValidationError extends Error {
    constructor(errors) {
      super(Object.values(errors)[0] || tr('Données invalides.'));
      this.name = 'ValidationError';
      this.errors = errors;
    }
  }

  const reservesStock = (status) => status !== 'cancelled';
  const round2 = (n) => Math.round(n * 100) / 100;

  /** Merge duplicate product lines, keep positive quantities. */
  function mergeItems(items) {
    const map = new Map();
    (items || []).forEach((it) => {
      if (!it || !it.productId) return;
      const q = Number(it.quantity);
      map.set(it.productId, (map.get(it.productId) || 0) + q);
    });
    return [...map].map(([productId, quantity]) => ({ productId, quantity }));
  }

  /** sign = -1 to take from stock, +1 to give back. Throws if stock would go negative. */
  function applyStock(items, sign) {
    items.forEach((it) => {
      const p = S().get('products', it.productId);
      if (!p) throw new Error(tr('Produit introuvable ({id}).', { id: it.productId }));
      const next = p.stock + sign * it.quantity;
      if (next < 0) {
        throw new ValidationError({ items: tr('Stock insuffisant pour « {name} » : {stock} disponible(s), {quantity} demandé(s).', { name: p.name, stock: p.stock, quantity: it.quantity }) });
      }
      S().update('products', p.id, { stock: next });
    });
  }

  function validate(data) {
    const e = {};
    if (!data.customerId || !S().get('customers', data.customerId)) e.customerId = tr('Sélectionnez un client.');
    if (!data.employeeId || !S().get('employees', data.employeeId)) e.employeeId = tr('Sélectionnez un employé.');
    if (!data.date || isNaN(new Date(data.date))) e.date = tr('Date invalide.');
    if (data.status && !STATUS[data.status]) e.status = tr('Statut invalide.');
    const items = data.items || [];
    if (!items.length) e.items = tr('Ajoutez au moins un produit.');
    else if (items.some((it) => !it.productId)) e.items = tr('Chaque ligne doit avoir un produit.');
    else if (items.some((it) => !Number.isInteger(Number(it.quantity)) || Number(it.quantity) < 1)) e.items = tr('Les quantités doivent être des entiers ≥ 1.');
    return e;
  }

  function total(items) {
    return round2((items || []).reduce((sum, it) => sum + it.quantity * it.unitPrice, 0));
  }

  // Older/User-side statuses mapped onto the three official ones.
  const STATUS_ALIASES = { processing: 'pending', confirmed: 'pending', delivered: 'completed' };

  BF.orders = {
    STATUS,

    /** YYYY-MM-DD for orders from either space (Admin: date · User: orderDate). */
    dateOf(o) { return String((o && (o.date || o.orderDate || o.createdAt)) || '').slice(0, 10); },

    /** { label, tone } for any status value, never undefined. */
    statusOf(status) {
      return STATUS[status] || STATUS[STATUS_ALIASES[status]] || { label: status || '—', tone: 'neutral' };
    },
    ValidationError,
    total,
    validate,

    /** Stock available for a product, adding back what `order` already reserves (edit mode). */
    available(productId, order) {
      const p = S().get('products', productId);
      if (!p) return 0;
      let qty = p.stock;
      if (order && reservesStock(order.status)) {
        order.items.forEach((it) => { if (it.productId === productId) qty += it.quantity; });
      }
      return qty;
    },

    create(data) {
      BF.permissions.assert('orders', 'create');
      const session = BF.auth.current();
      if (session?.role === 'user') {
        if (!session.employeeId) throw new ValidationError({ employeeId: tr('Le compte User n’est associé à aucun employé.') });
        if (data.employeeId !== session.employeeId) throw new ValidationError({ employeeId: tr('Une commande User doit utiliser l’employé du compte courant.') });
      }
      // Only roles allowed to update orders may choose a status other than "pending".
      const status = BF.permissions.can('orders', 'update') && data.status ? data.status : 'pending';
      const input = { ...data, status, items: mergeItems(data.items) };
      const errors = validate(input);
      if (Object.keys(errors).length) throw new ValidationError(errors);

      return S().transaction(() => {
        const items = input.items.map((it) => ({
          productId: it.productId,
          quantity: Number(it.quantity),
          unitPrice: S().get('products', it.productId).price,
        }));
        if (reservesStock(status)) applyStock(items, -1);
        return S().insert('orders', {
          customerId: input.customerId,
          employeeId: input.employeeId,
          date: input.date,
          status,
          notes: (input.notes || '').trim(),
          items,
          total: total(items),
        });
      });
    },

    update(id, data) {
      BF.permissions.assert('orders', 'update');
      const old = S().get('orders', id);
      if (!old) throw new Error(tr('Commande introuvable.'));
      const input = { ...data, status: data.status || old.status, items: mergeItems(data.items) };
      const errors = validate(input);
      if (Object.keys(errors).length) throw new ValidationError(errors);

      return S().transaction(() => {
        if (reservesStock(old.status)) applyStock(old.items, +1);
        const items = input.items.map((it) => {
          const previous = old.items.find((o) => o.productId === it.productId);
          return {
            productId: it.productId,
            quantity: Number(it.quantity),
            unitPrice: previous ? previous.unitPrice : S().get('products', it.productId).price,
          };
        });
        if (reservesStock(input.status)) applyStock(items, -1);
        return S().update('orders', id, {
          customerId: input.customerId,
          employeeId: input.employeeId,
          date: input.date,
          status: input.status,
          notes: (input.notes || '').trim(),
          items,
          total: total(items),
        });
      });
    },

    remove(id) {
      BF.permissions.assert('orders', 'delete');
      const old = S().get('orders', id);
      if (!old) return false;
      return S().transaction(() => {
        if (reservesStock(old.status)) applyStock(old.items, +1);
        return S().remove('orders', id);
      });
    },
  };
})();
