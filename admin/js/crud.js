/* =========================================================
   BizFlow Admin — Generic CRUD page
   One engine, configured per entity (customers.js, products.js…):
   table + search + filters + sort + pagination + CSV/PDF export
   + view / create / edit / delete with validation.

   All texts in the configs are FRENCH keys: they are translated
   here with BF.i18n.t() (see shared/js/i18n.js + admin/js/translations.js).

   Config:
   {
     key, title, subtitle, singular, createLabel,
     columns: [{ key, label, render?(r), sortValue?(r), className?, sortable? }],
     exportColumns: [{ label, value(r) }],
     searchText(r) → string,
     filters: [{ key, label, options() → [{value,label}], match?(r, value) }],
     fields: [{ name, label, type, required, options?(), min?, step?, integer?, full?, placeholder?, hint? }],
     defaults?() → object,
     validate?(data, current) → { field: message },
     deleteBlocker?(r) → string | null,
     details?(r) → HTML,
     openForm?(row|null, done)  (custom form, e.g. orders)
     remove?(row)               (custom delete, e.g. orders)
   }
   ========================================================= */
(function () {
  'use strict';
  const BF = window.BF;
  const { escape: esc, normalize } = BF.utils;
  const icon = BF.icon;
  const t = (key, values) => BF.i18n.t(key, values);

  /* ---------- Form helpers (also used by orders.js / accounts.js) ---------- */
  function fieldHTML(f, value) {
    const id = `f-${f.name}`;
    const v = value ?? '';
    const req = f.required ? ' <span class="text-danger">*</span>' : '';
    let control;

    if (f.type === 'select') {
      const opts = typeof f.options === 'function' ? f.options() : f.options || [];
      control = `<select class="form-select" id="${id}" name="${f.name}">
        <option value="">${esc(t(f.placeholder || 'Sélectionner…'))}</option>
        ${opts.map((o) => `<option value="${esc(o.value)}" ${String(o.value) === String(v) ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}
      </select>`;
    } else if (f.type === 'textarea') {
      control = `<textarea class="form-control" id="${id}" name="${f.name}" rows="3" placeholder="${esc(f.placeholder ? t(f.placeholder) : '')}">${esc(v)}</textarea>`;
    } else {
      control = `<input class="form-control" id="${id}" name="${f.name}" type="${f.type || 'text'}" value="${esc(v)}"
        ${f.min != null ? `min="${f.min}"` : ''} ${f.step ? `step="${f.step}"` : ''}
        placeholder="${esc(f.placeholder ? t(f.placeholder) : '')}" ${f.type === 'tel' || f.type === 'email' ? 'dir="ltr"' : ''}>`;
    }

    return `<div class="${f.full ? 'col-12' : 'col-md-6'}" data-field="${f.name}">
      <label class="form-label" for="${id}">${esc(t(f.label))}${req}</label>
      ${control}
      <div class="invalid-feedback"></div>
      ${f.hint ? `<div class="form-text">${esc(t(f.hint))}</div>` : ''}
    </div>`;
  }

  function collect(form, fields) {
    const data = {};
    fields.forEach((f) => {
      const raw = String(form.elements[f.name].value).trim();
      data[f.name] = f.type === 'number' ? (raw === '' ? null : Number(raw)) : raw;
    });
    return data;
  }

  function baseValidate(fields, data) {
    const e = {};
    fields.forEach((f) => {
      const v = data[f.name];
      const empty = v === '' || v == null;
      if (f.required && empty) { e[f.name] = t('Ce champ est obligatoire.'); return; }
      if (empty) return;
      if (f.type === 'email' && !BF.utils.isEmail(v)) e[f.name] = t('Adresse email invalide.');
      if (f.type === 'tel' && !BF.utils.isPhone(v)) e[f.name] = t('Numéro de téléphone invalide.');
      if (f.type === 'number') {
        if (Number.isNaN(v)) e[f.name] = t('Nombre invalide.');
        else if (f.min != null && v < f.min) e[f.name] = t('La valeur minimale est {min}.', { min: f.min });
        else if (f.integer && !Number.isInteger(v)) e[f.name] = t('Un nombre entier est attendu.');
      }
      if (f.type === 'text' || !f.type) {
        const max = f.maxLength || 120;
        if (String(v).length > max) e[f.name] = t('{max} caractères maximum.', { max });
      }
    });
    return e;
  }

  function showErrors(form, errors) {
    form.querySelectorAll('[data-field]').forEach((wrap) => {
      const msg = errors[wrap.dataset.field];
      const control = wrap.querySelector('.form-control, .form-select');
      if (control) control.classList.toggle('is-invalid', !!msg);
      const fb = wrap.querySelector('.invalid-feedback');
      if (fb) fb.textContent = msg ? t(msg) : '';
    });
    const first = form.querySelector('.is-invalid');
    if (first) first.focus();
  }

  /** Case/accents-insensitive uniqueness check. */
  function isDuplicate(entity, field, value, currentId) {
    const v = normalize(value);
    return BF.storage.all(entity).some((r) => r.id !== currentId && normalize(r[field]) === v);
  }

  /* ---------- Page ---------- */
  function render(root, cfg) {
    const state = {
      search: '',
      filters: {},
      sort: { ...(cfg.defaultSort || { key: null, dir: 'asc' }) },
      page: 1,
      pageSize: cfg.pageSize || 8,
    };
    const can = (action) => BF.permissions.can(cfg.key, action);
    const singular = () => t(cfg.singular);
    let el;

    function filteredRows() {
      let list = BF.storage.all(cfg.key);
      const q = normalize(state.search.trim());
      if (q) list = list.filter((r) => normalize(cfg.searchText(r)).includes(q));
      (cfg.filters || []).forEach((f) => {
        const v = state.filters[f.key];
        if (v) list = list.filter((r) => (f.match ? f.match(r, v) : String(r[f.key]) === v));
      });
      if (state.sort.key) {
        const col = cfg.columns.find((c) => c.key === state.sort.key);
        const get = (col && col.sortValue) || ((r) => r[state.sort.key]);
        list.sort((a, b) => {
          const x = get(a), y = get(b);
          const res = typeof x === 'number' && typeof y === 'number'
            ? x - y
            : String(x ?? '').localeCompare(String(y ?? ''), BF.i18n.current(), { numeric: true, sensitivity: 'base' });
          return state.sort.dir === 'asc' ? res : -res;
        });
      }
      return list;
    }

    function build() {
      el = document.createElement('div');
      el.innerHTML = `
        <header class="page-header">
          <div>
            <h1 class="page-title">${esc(t(cfg.title))}</h1>
            <p class="page-subtitle">${esc(t(cfg.subtitle))}</p>
          </div>
          <div class="page-actions">
            <button class="btn export-action" data-act="csv" type="button">${esc(t('Exporter en CSV'))}</button>
            <button class="btn export-action" data-act="pdf" type="button" title="${esc(t('Imprimer / Enregistrer en PDF'))}">${esc(t('Exporter en PDF'))}</button>
            ${can('create') ? `<button class="btn btn-primary" data-act="create">${icon('plus')} ${esc(t(cfg.createLabel))}</button>` : ''}
          </div>
        </header>

        <section class="card">
          <div class="toolbar">
            <div class="search">
              ${icon('search')}
              <input type="search" class="form-control" placeholder="${esc(t('Rechercher…'))}" aria-label="${esc(t('Rechercher'))}" data-role="search" value="${esc(state.search)}">
            </div>
            ${(cfg.filters || []).map((f) => `
              <select class="form-select" data-filter="${f.key}" aria-label="${esc(t(f.label))}">
                <option value="">${esc(t('{label} : tous', { label: t(f.label) }))}</option>
                ${f.options().map((o) => `<option value="${esc(o.value)}" ${state.filters[f.key] === String(o.value) ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}
              </select>`).join('')}
            <button class="btn btn-link btn-sm text-decoration-none d-none" data-act="clear">${esc(t('Effacer les filtres'))}</button>
            <span class="ms-auto small text-secondary" data-role="count"></span>
          </div>

          <div class="table-responsive">
            <table class="table table-hover align-middle">
              <thead><tr>
                ${cfg.columns.map((c) => `<th class="${c.sortable === false ? '' : 'sortable'} ${c.className || ''}" ${c.sortable === false ? '' : `data-sort="${c.key}"`} scope="col">${esc(t(c.label))}<span class="sort-indicator" data-indicator="${c.key}"></span></th>`).join('')}
                <th class="actions-col" scope="col"><span class="visually-hidden">${esc(t('Actions'))}</span></th>
              </tr></thead>
              <tbody data-role="tbody"></tbody>
            </table>
          </div>

          <footer class="d-flex flex-wrap justify-content-between align-items-center gap-2 px-3 py-3 border-top small text-secondary" data-role="pager"></footer>
        </section>`;

      root.replaceChildren(el);
      bind();
      drawBody();
    }

    function drawBody() {
      const list = filteredRows();
      const pages = Math.max(1, Math.ceil(list.length / state.pageSize));
      if (state.page > pages) state.page = pages;
      const start = (state.page - 1) * state.pageSize;
      const slice = list.slice(start, start + state.pageSize);
      const colspan = cfg.columns.length + 1;

      el.querySelector('[data-role="tbody"]').innerHTML = slice.length
        ? slice.map((r) => `
          <tr data-id="${esc(r.id)}">
            ${cfg.columns.map((c) => `<td class="${c.className || ''}">${c.render ? c.render(r) : esc(r[c.key])}</td>`).join('')}
            <td class="actions-col">
              <button class="btn btn-icon" data-row="view" title="${esc(t('Voir'))}" aria-label="${esc(t('Voir'))}">${icon('eye')}</button>
              ${can('update') ? `<button class="btn btn-icon" data-row="edit" title="${esc(t('Modifier'))}" aria-label="${esc(t('Modifier'))}">${icon('edit')}</button>` : ''}
              ${can('delete') ? `<button class="btn btn-icon text-danger-hover" data-row="delete" title="${esc(t('Supprimer'))}" aria-label="${esc(t('Supprimer'))}">${icon('trash')}</button>` : ''}
            </td>
          </tr>`).join('')
        : `<tr><td colspan="${colspan}" class="text-center text-secondary py-5">${esc(state.search
          ? t('Aucun résultat pour « {query} ».', { query: state.search })
          : t('Aucun résultat.'))}</td></tr>`;

      // Sort indicators
      el.querySelectorAll('[data-indicator]').forEach((s) => {
        s.textContent = s.dataset.indicator === state.sort.key ? (state.sort.dir === 'asc' ? '▲' : '▼') : '';
      });
      el.querySelectorAll('th[data-sort]').forEach((th) => {
        th.setAttribute('aria-sort', th.dataset.sort === state.sort.key ? (state.sort.dir === 'asc' ? 'ascending' : 'descending') : 'none');
      });

      const total = BF.storage.all(cfg.key).length;
      el.querySelector('[data-role="count"]').textContent = list.length === total
        ? t('{total} au total', { total: BF.utils.number(total) })
        : t('{count} sur {total}', { count: BF.utils.number(list.length), total: BF.utils.number(total) });
      const hasFilters = state.search || Object.values(state.filters).some(Boolean);
      el.querySelector('[data-act="clear"]').classList.toggle('d-none', !hasFilters);

      drawPager(list.length, pages, start, slice.length);
    }

    function drawPager(count, pages, start, shown) {
      const p = state.page;
      const n = BF.utils.number;
      const nums = [];
      for (let i = 1; i <= pages; i++) {
        if (i === 1 || i === pages || Math.abs(i - p) <= 1) nums.push(i);
        else if (nums[nums.length - 1] !== '…') nums.push('…');
      }
      // In RTL the arrows point the other way.
      const prev = BF.i18n.isRTL() ? '›' : '‹';
      const next = BF.i18n.isRTL() ? '‹' : '›';
      el.querySelector('[data-role="pager"]').innerHTML = `
        <span>${esc(count
          ? t('Affichage {from}–{to} sur {total}', { from: n(start + 1), to: n(start + shown), total: n(count) })
          : t('Aucun enregistrement'))}</span>
        <nav aria-label="${esc(t('Pagination'))}"><ul class="pagination pagination-sm">
          <li class="page-item ${p === 1 ? 'disabled' : ''}"><button class="page-link" data-page="${p - 1}" aria-label="${esc(t('Précédent'))}">${prev}</button></li>
          ${nums.map((num) => num === '…'
            ? '<li class="page-item disabled"><span class="page-link">…</span></li>'
            : `<li class="page-item ${num === p ? 'active' : ''}"><button class="page-link" data-page="${num}" ${num === p ? 'aria-current="page"' : ''}>${n(num)}</button></li>`).join('')}
          <li class="page-item ${p === pages ? 'disabled' : ''}"><button class="page-link" data-page="${p + 1}" aria-label="${esc(t('Suivant'))}">${next}</button></li>
        </ul></nav>`;
    }

    function bind() {
      const search = el.querySelector('[data-role="search"]');
      search.addEventListener('input', BF.utils.debounce(() => {
        state.search = search.value;
        state.page = 1;
        drawBody();
      }, 150));

      el.querySelectorAll('[data-filter]').forEach((sel) => sel.addEventListener('change', () => {
        state.filters[sel.dataset.filter] = sel.value;
        state.page = 1;
        drawBody();
      }));

      el.addEventListener('click', (e) => {
        const act = e.target.closest('[data-act]');
        if (act) return onAction(act.dataset.act);

        const th = e.target.closest('th[data-sort]');
        if (th) {
          const k = th.dataset.sort;
          state.sort = { key: k, dir: state.sort.key === k && state.sort.dir === 'asc' ? 'desc' : 'asc' };
          return drawBody();
        }

        const pageBtn = e.target.closest('[data-page]');
        if (pageBtn && !pageBtn.closest('.disabled')) {
          state.page = Number(pageBtn.dataset.page);
          return drawBody();
        }

        const rowBtn = e.target.closest('[data-row]');
        if (rowBtn) {
          const row = BF.storage.get(cfg.key, rowBtn.closest('tr').dataset.id);
          if (!row) return;
          if (rowBtn.dataset.row === 'view') view(row);
          if (rowBtn.dataset.row === 'edit') openForm(row);
          if (rowBtn.dataset.row === 'delete') remove(row);
        }
      });
    }

    function onAction(action) {
      if (action === 'create') return openForm(null);
      if (action === 'clear') {
        state.search = '';
        state.filters = {};
        state.page = 1;
        return build();
      }
      const rows = filteredRows();
      const cols = cfg.exportColumns.map((c) => ({ label: t(c.label), value: c.value }));
      if (action === 'csv') {
        BF.utils.downloadCSV(`bizflow-${cfg.key}-${BF.utils.today()}.csv`, cols, rows);
        BF.ui.toast(t('{count} ligne(s) exportée(s) en CSV.', { count: rows.length }));
      }
      if (action === 'pdf' && !BF.utils.printTable(t(cfg.title), cols, rows)) {
        BF.ui.toast(t('Autorisez les fenêtres pop-up pour exporter en PDF.'), 'warning');
      }
    }

    function refresh() {
      build();
      if (window.BFAdmin) window.BFAdmin.updateCounts();
    }

    function view(row) {
      const body = cfg.details
        ? cfg.details(row)
        : `<dl class="row details mb-0">${cfg.fields.map((f) => {
            const col = cfg.columns.find((c) => c.key === f.name);
            const value = f.display ? f.display(row) : (col && col.render ? col.render(row) : esc(row[f.name] ?? '—'));
            return `<div class="${f.full ? 'col-12' : 'col-sm-6'}"><dt>${esc(t(f.label))}</dt><dd>${value === '' ? '—' : value}</dd></div>`;
          }).join('')}</dl>`;
      const m = BF.ui.modal({
        title: `${singular()} · ${row.orderNumber || row.id}`,
        body,
        size: cfg.detailsSize || null,
        cancelText: t('Fermer'),
        footerStart: can('update') ? `<button type="button" class="btn btn-outline-secondary" data-edit>${icon('edit')} ${esc(t('Modifier'))}</button>` : '',
      });
      const editBtn = m.el.querySelector('[data-edit]');
      if (editBtn) editBtn.addEventListener('click', () => { m.close(); openForm(row); });
    }

    function openForm(row) {
      if (cfg.openForm) return cfg.openForm(row, refresh);
      const isEdit = !!row;
      const values = row || (cfg.defaults ? cfg.defaults() : {});
      BF.ui.modal({
        title: isEdit ? t('Modifier : {name} · {id}', { name: singular(), id: row.id }) : t(cfg.createLabel),
        size: 'lg',
        body: `<div class="row g-3">${cfg.fields.map((f) => fieldHTML(f, values[f.name])).join('')}</div>`,
        submitText: isEdit ? t('Enregistrer') : t('Créer'),
        onSubmit(form) {
          const data = collect(form, cfg.fields);
          const errors = { ...(cfg.validate ? cfg.validate(data, row) : {}), ...baseValidate(cfg.fields, data) };
          showErrors(form, errors);
          if (Object.keys(errors).length) return false;
          try {
            BF.permissions.assert(cfg.key, isEdit ? 'update' : 'create');
            const saved = isEdit ? BF.storage.update(cfg.key, row.id, data) : BF.storage.insert(cfg.key, data);
            BF.ui.toast(isEdit
              ? t('{name} {id} mis à jour.', { name: singular(), id: saved.id })
              : t('{name} {id} créé.', { name: singular(), id: saved.id }));
            refresh();
            return true;
          } catch (err) {
            BF.ui.toast(t(err.message), 'danger');
            return false;
          }
        },
      });
    }

    async function remove(row) {
      const blocker = cfg.deleteBlocker && cfg.deleteBlocker(row);
      if (blocker) {
        BF.ui.modal({ title: t('Suppression impossible'), size: 'sm', cancelText: t('Compris'), body: `<p class="mb-0 text-secondary">${esc(blocker)}</p>` });
        return;
      }
      const label = cfg.label ? cfg.label(row) : row.name || row.id;
      const ok = await BF.ui.confirm({
        title: t('Supprimer : {name}', { name: singular() }),
        message: esc(t('Voulez-vous vraiment supprimer « {label} » ({id}) ? Cette action est irréversible.', { label, id: row.id })),
        confirmText: t('Supprimer'),
      });
      if (!ok) return;
      try {
        if (cfg.remove) cfg.remove(row);
        else {
          BF.permissions.assert(cfg.key, 'delete');
          BF.storage.remove(cfg.key, row.id);
        }
        BF.ui.toast(t('{name} {id} supprimé.', { name: singular(), id: row.id }));
        refresh();
      } catch (err) {
        BF.ui.toast(t(err.message), 'danger');
      }
    }

    build();
    return {
      refresh,
      create: () => can('create') && openForm(null),
      /** Open a record's details (used by the global search). */
      view: (id) => { const row = BF.storage.get(cfg.key, id); if (row) view(row); },
    };
  }

  BF.crud = { render, fieldHTML, collect, baseValidate, showErrors, isDuplicate };
})();
