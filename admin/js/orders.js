/* BizFlow Admin — Orders (CRUD complet, stock & totals via BF.orders) */
(function () {
  'use strict';
  const BF = window.BF;
  const esc = BF.utils.escape;
  const money = (n) => BF.utils.money(n);
  const num = (n) => BF.utils.number(n);
  const t = (key, values) => BF.i18n.t(key, values);
  const S = BF.storage;

  const customerName = (id) => (S.get('customers', id) || {}).name || t('— (supprimé)');
  const personName = (e) => (e ? [e.firstName, e.lastName].filter(Boolean).join(' ') || e.name || e.id : '');
  const employeeName = (id) => personName(S.get('employees', id)) || t('— (supprimé)');
  const productName = (id) => (S.get('products', id) || {}).name || t('Produit {id}', { id });
  const itemCount = (o) => o.items.reduce((s, it) => s + it.quantity, 0);
  const statusLabel = (s) => t(BF.orders.statusOf(s).label);
  const statusBadge = (s) => BF.ui.badge(statusLabel(s), BF.orders.statusOf(s).tone);
  const STATUS_ALIASES = { processing: 'pending', confirmed: 'pending', delivered: 'completed' };
  const statusKey = (s) => (BF.orders.STATUS[s] ? s : STATUS_ALIASES[s]);
  const byName = (a, b) => a.label.localeCompare(b.label, BF.i18n.current());

  /* ---------- Details ---------- */
  function details(o) {
    const info = (label, value) => `<div class="col-sm-6"><div class="small text-secondary text-uppercase">${esc(t(label))}</div><div class="fw-semibold">${value}</div></div>`;
    return `
      <div class="row g-3 mb-3">
        ${info('Client', esc(customerName(o.customerId)))}
        ${info('Employé', esc(employeeName(o.employeeId)))}
        ${info('Date', BF.utils.date(BF.orders.dateOf(o)))}
        ${info('Statut', statusBadge(o.status))}
        ${o.notes ? `<div class="col-12"><div class="small text-secondary text-uppercase">${esc(t('Notes'))}</div><div>${esc(o.notes)}</div></div>` : ''}
      </div>
      <div class="table-responsive border rounded-3">
        <table class="table align-middle mb-0">
          <thead><tr><th>${esc(t('Produit'))}</th><th class="text-end">${esc(t('Prix unit.'))}</th><th class="text-end">${esc(t('Qté'))}</th><th class="text-end">${esc(t('Sous-total'))}</th></tr></thead>
          <tbody>
            ${o.items.map((it) => `<tr>
              <td>${esc(it.productName || productName(it.productId))}</td>
              <td class="text-end">${money(it.unitPrice)}</td>
              <td class="text-end">${num(it.quantity)}</td>
              <td class="text-end fw-semibold">${money(it.quantity * it.unitPrice)}</td>
            </tr>`).join('')}
          </tbody>
          <tfoot><tr><td colspan="3" class="text-end fw-semibold">${esc(t('Total'))}</td><td class="text-end fw-bold fs-6 text-primary">${money(o.total)}</td></tr></tfoot>
        </table>
      </div>`;
  }

  /* ---------- Form ---------- */
  function openForm(order, done) {
    const isEdit = !!order;
    const products = S.all('products').slice().sort((a, b) => a.name.localeCompare(b.name, BF.i18n.current()));
    const priceOf = (pid) => {
      const prev = order && order.items.find((it) => it.productId === pid);
      return prev ? prev.unitPrice : (S.get('products', pid) || {}).price || 0;
    };
    const available = (pid) => BF.orders.available(pid, order);

    const opt = (list, selected) => list.map((o) => `<option value="${esc(o.value)}" ${o.value === selected ? 'selected' : ''}>${esc(o.label)}</option>`).join('');
    const customers = S.all('customers').map((c) => ({ value: c.id, label: c.name })).sort(byName);
    const employees = S.all('employees').map((e) => ({ value: e.id, label: `${personName(e)} — ${e.position || e.role || ''}` })).sort(byName);
    const statuses = Object.entries(BF.orders.STATUS).map(([value, s]) => ({ value, label: t(s.label) }));

    const lineHTML = (item = {}) => `
      <tr data-line>
        <td style="min-width:220px">
          <select class="form-select form-select-sm" data-l="product" aria-label="${esc(t('Produit'))}">
            <option value="">${esc(t('Choisir un produit…'))}</option>
            ${products.map((p) => {
              const av = available(p.id);
              const selected = p.id === item.productId;
              const stock = av > 0 ? t('{count} dispo', { count: num(av) }) : t('rupture');
              return `<option value="${p.id}" ${selected ? 'selected' : ''} ${av <= 0 && !selected ? 'disabled' : ''}>${esc(p.name)} — ${esc(stock)}</option>`;
            }).join('')}
          </select>
        </td>
        <td class="text-end text-nowrap" data-l="price">—</td>
        <td style="width:110px"><input type="number" class="form-control form-control-sm text-end" min="1" step="1" value="${item.quantity || 1}" data-l="qty" aria-label="${esc(t('Quantité'))}"></td>
        <td class="text-end text-nowrap fw-semibold" data-l="subtotal">—</td>
        <td class="text-end"><button type="button" class="btn btn-icon text-danger-hover" data-l="remove" aria-label="${esc(t('Retirer la ligne'))}">${BF.icon('trash')}</button></td>
      </tr>`;

    const v = order
      ? { ...order, date: BF.orders.dateOf(order) || BF.utils.today(), status: statusKey(order.status) || 'pending' }
      : { date: BF.utils.today(), status: 'pending', items: [] };

    const body = `
      <div class="row g-3">
        <div class="col-md-6" data-field="customerId">
          <label class="form-label" for="o-customer">${esc(t('Client'))} <span class="text-danger">*</span></label>
          <select class="form-select" id="o-customer" name="customerId"><option value="">${esc(t('Sélectionner…'))}</option>${opt(customers, v.customerId)}</select>
          <div class="invalid-feedback"></div>
        </div>
        <div class="col-md-6" data-field="employeeId">
          <label class="form-label" for="o-employee">${esc(t('Employé'))} <span class="text-danger">*</span></label>
          <select class="form-select" id="o-employee" name="employeeId"><option value="">${esc(t('Sélectionner…'))}</option>${opt(employees, v.employeeId)}</select>
          <div class="invalid-feedback"></div>
        </div>
        <div class="col-md-6" data-field="date">
          <label class="form-label" for="o-date">${esc(t('Date'))} <span class="text-danger">*</span></label>
          <input type="date" class="form-control" id="o-date" name="date" value="${esc(v.date)}">
          <div class="invalid-feedback"></div>
        </div>
        <div class="col-md-6" data-field="status">
          <label class="form-label" for="o-status">${esc(t('Statut'))}</label>
          <select class="form-select" id="o-status" name="status">${opt(statuses, v.status)}</select>
          <div class="form-text">${esc(t('« Annulée » libère le stock réservé.'))}</div>
        </div>

        <div class="col-12">
          <div class="d-flex justify-content-between align-items-center mb-2">
            <span class="form-label mb-0">${esc(t('Produits'))} <span class="text-danger">*</span></span>
            <button type="button" class="btn btn-outline-secondary btn-sm" data-add-line>${BF.icon('plus')} ${esc(t('Ajouter un produit'))}</button>
          </div>
          <div class="table-responsive border rounded-3">
            <table class="table align-middle mb-0">
              <thead><tr><th>${esc(t('Produit'))}</th><th class="text-end">${esc(t('Prix unit.'))}</th><th>${esc(t('Qté'))}</th><th class="text-end">${esc(t('Sous-total'))}</th><th></th></tr></thead>
              <tbody data-lines></tbody>
              <tfoot><tr><td colspan="3" class="text-end fw-semibold">${esc(t('Total'))}</td><td class="text-end fw-bold fs-6 text-primary" data-total>—</td><td></td></tr></tfoot>
            </table>
          </div>
          <div class="text-danger small mt-2" data-items-error role="alert"></div>
        </div>

        <div class="col-12">
          <label class="form-label" for="o-notes">${esc(t('Notes'))}</label>
          <textarea class="form-control" id="o-notes" name="notes" rows="2" maxlength="300">${esc(v.notes || '')}</textarea>
        </div>
      </div>`;

    BF.ui.modal({
      title: isEdit ? t('Modifier la commande · {id}', { id: order.orderNumber || order.id }) : t('Nouvelle commande'),
      size: 'xl',
      body,
      submitText: isEdit ? t('Enregistrer') : t('Créer la commande'),
      onOpen(el) {
        const tbody = el.querySelector('[data-lines]');
        const addLine = (item) => { tbody.insertAdjacentHTML('beforeend', lineHTML(item)); recalc(); };

        function recalc() {
          let total = 0;
          const wanted = {};
          let stockMsg = '';
          tbody.querySelectorAll('[data-line]').forEach((tr) => {
            const pid = tr.querySelector('[data-l="product"]').value;
            const qtyInput = tr.querySelector('[data-l="qty"]');
            const qty = Number(qtyInput.value) || 0;
            const price = pid ? priceOf(pid) : 0;
            tr.querySelector('[data-l="price"]').textContent = pid ? money(price) : '—';
            tr.querySelector('[data-l="subtotal"]').textContent = pid ? money(price * qty) : '—';
            total += price * qty;
            if (pid) wanted[pid] = (wanted[pid] || 0) + qty;
            const over = pid && wanted[pid] > available(pid);
            qtyInput.classList.toggle('is-invalid', !!over);
            if (over && !stockMsg) {
              stockMsg = t('Stock insuffisant pour « {name} » : {count} disponible(s).', { name: productName(pid), count: num(available(pid)) });
            }
          });
          el.querySelector('[data-total]').textContent = money(total);
          el.querySelector('[data-items-error]').textContent = stockMsg;
        }

        (v.items.length ? v.items : [{}]).forEach(addLine);
        el.querySelector('[data-add-line]').addEventListener('click', () => {
          addLine({});
          tbody.lastElementChild.querySelector('select').focus();
        });
        tbody.addEventListener('input', recalc);
        tbody.addEventListener('change', recalc);
        tbody.addEventListener('click', (e) => {
          const btn = e.target.closest('[data-l="remove"]');
          if (!btn) return;
          btn.closest('tr').remove();
          if (!tbody.children.length) addLine({});
          recalc();
        });
      },

      onSubmit(form) {
        const data = {
          customerId: form.customerId.value,
          employeeId: form.employeeId.value,
          date: form.date.value,
          status: form.status.value,
          notes: form.notes.value,
          items: [...form.querySelectorAll('[data-line]')].map((tr) => ({
            productId: tr.querySelector('[data-l="product"]').value,
            quantity: Number(tr.querySelector('[data-l="qty"]').value),
          })),
        };
        // Ignore a completely empty trailing line.
        data.items = data.items.filter((it, i, all) => it.productId || all.length === 1);

        const errors = BF.orders.validate(data);
        BF.crud.showErrors(form, errors);
        form.querySelector('[data-items-error]').textContent = errors.items ? t(errors.items) : '';
        if (Object.keys(errors).length) return false;

        try {
          const saved = isEdit ? BF.orders.update(order.id, data) : BF.orders.create(data);
          const ref = saved.orderNumber || saved.id;
          BF.ui.toast(isEdit
            ? t('Commande {id} mise à jour.', { id: ref })
            : t('Commande {id} créée · {total}.', { id: ref, total: money(saved.total) }));
          done();
          return true;
        } catch (err) {
          if (err instanceof BF.orders.ValidationError) {
            BF.crud.showErrors(form, err.errors);
            form.querySelector('[data-items-error]').textContent = err.errors.items ? t(err.errors.items) : '';
          } else {
            BF.ui.toast(t(err.message), 'danger');
          }
          return false;
        }
      },
    });
  }

  BF.adminPages = BF.adminPages || {};
  BF.adminPages.orders = {
    key: 'orders',
    title: 'Commandes',
    subtitle: 'Suivi des ventes. Le stock est mis à jour automatiquement.',
    singular: 'Commande',
    createLabel: 'Nouvelle commande',
    defaultSort: { key: 'date', dir: 'desc' },
    detailsSize: 'lg',
    label: (r) => `${r.orderNumber || r.id} · ${customerName(r.customerId)}`,

    columns: [
      { key: 'id', label: 'N°', sortValue: (r) => r.orderNumber || r.id, render: (r) => `<span class="cell-id">${esc(r.orderNumber || r.id)}</span>` },
      { key: 'date', label: 'Date', sortValue: (r) => BF.orders.dateOf(r), render: (r) => BF.utils.date(BF.orders.dateOf(r)) },
      {
        key: 'customerId', label: 'Client', sortValue: (r) => customerName(r.customerId),
        render: (r) => `<div class="cell-main">${esc(customerName(r.customerId))}</div><div class="cell-sub">${esc(t('par {name}', { name: employeeName(r.employeeId) }))}</div>`,
      },
      {
        key: 'items', label: 'Articles', className: 'text-end', sortValue: itemCount,
        render: (r) => `${num(itemCount(r))}<div class="cell-sub">${esc(t('{count} produit(s)', { count: num(r.items.length) }))}</div>`,
      },
      { key: 'total', label: 'Total', className: 'text-end fw-semibold', render: (r) => money(r.total) },
      { key: 'status', label: 'Statut', sortValue: (r) => statusLabel(r.status), render: (r) => statusBadge(r.status) },
    ],

    exportColumns: [
      { label: 'N°', value: (r) => r.orderNumber || r.id },
      { label: 'Date', value: (r) => BF.orders.dateOf(r) },
      { label: 'Client', value: (r) => customerName(r.customerId) },
      { label: 'Employé', value: (r) => employeeName(r.employeeId) },
      { label: 'Produits', value: (r) => r.items.map((it) => `${it.productName || productName(it.productId)} x${it.quantity}`).join(', ') },
      { label: 'Total', value: (r) => r.total },
      { label: 'Statut', value: (r) => statusLabel(r.status) },
    ],

    searchText: (r) => [r.id, r.orderNumber, customerName(r.customerId), employeeName(r.employeeId), statusLabel(r.status),
      ...r.items.map((it) => it.productName || productName(it.productId))].join(' '),

    filters: [
      { key: 'status', label: 'Statut', options: () => Object.entries(BF.orders.STATUS).map(([value, s]) => ({ value, label: t(s.label) })), match: (r, v) => statusKey(r.status) === v },
      { key: 'customerId', label: 'Client', options: () => S.all('customers').map((c) => ({ value: c.id, label: c.name })).sort(byName) },
      { key: 'employeeId', label: 'Employé', options: () => S.all('employees').map((e) => ({ value: e.id, label: personName(e) })).sort(byName) },
    ],

    details,
    openForm,
    remove: (row) => BF.orders.remove(row.id),
  };
})();
