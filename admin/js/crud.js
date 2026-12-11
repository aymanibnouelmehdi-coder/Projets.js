/* =========================================================
   BizFlow Admin — Generic CRUD page
   One engine, configured per entity (customers.js, products.js…):
   table + search + filters + sort + pagination + CSV/PDF export
   + view / create / edit / delete with validation.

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

  /* ---------- Form helpers (also used by orders.js) ---------- */
  function fieldHTML(f, value) {
    const id = `f-${f.name}`;
    const v = value ?? '';
    const req = f.required ? ' <span class="text-danger">*</span>' : '';
    let control;

    if (f.type === 'select') {
      const opts = typeof f.options === 'function' ? f.options() : f.options || [];
      control = `<select class="form-select" id="${id}" name="${f.name}">
        <option value="">${esc(f.placeholder || 'Sélectionner…')}</option>
        ${opts.map((o) => `<option value="${esc(o.value)}" ${String(o.value) === String(v) ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}
      </select>`;
    } else if (f.type === 'textarea') {
      control = `<textarea class="form-control" id="${id}" name="${f.name}" rows="3" placeholder="${esc(f.placeholder || '')}">${esc(v)}</textarea>`;
    } else {
      control = `<input class="form-control" id="${id}" name="${f.name}" type="${f.type || 'text'}" value="${esc(v)}"
        ${f.min != null ? `min="${f.min}"` : ''} ${f.step ? `step="${f.step}"` : ''}
        placeholder="${esc(f.placeholder || '')}">`;
    }

    return `<div class="${f.full ? 'col-12' : 'col-md-6'}" data-field="${f.name}">
      <label class="form-label" for="${id}">${esc(f.label)}${req}</label>
      ${control}
      <div class="invalid-feedback"></div>
      ${f.hint ? `<div class="form-text">${esc(f.hint)}</div>` : ''}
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
      if (f.required && empty) { e[f.name] = 'Ce champ est obligatoire.'; return; }
      if (empty) return;
      if (f.type === 'email' && !BF.utils.isEmail(v)) e[f.name] = 'Adresse email invalide.';
      if (f.type === 'tel' && !BF.utils.isPhone(v)) e[f.name] = 'Numéro de téléphone invalide.';
      if (f.type === 'number') {
        if (Number.isNaN(v)) e[f.name] = 'Nombre invalide.';
        else if (f.min != null && v < f.min) e[f.name] = `La valeur minimale est ${f.min}.`;
        else if (f.integer && !Number.isInteger(v)) e[f.name] = 'Un nombre entier est attendu.';
      }
      if (f.type === 'text' || !f.type) {
        if (String(v).length > (f.maxLength || 120)) e[f.name] = `${f.maxLength || 120} caractères maximum.`;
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
      if (fb) fb.textContent = msg || '';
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
            : String(x ?? '').localeCompare(String(y ?? ''), 'fr', { numeric: true, sensitivity: 'base' });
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
            <h1 class="page-title">${esc(cfg.title)}</h1>
            <p class="page-subtitle">${esc(cfg.subtitle)}</p>
          </div>
          <div class="page-actions">
            <button class="btn btn-outline-secondary" data-act="csv">${icon('download')} CSV</button>
            <button class="btn btn-outline-secondary" data-act="pdf">${icon('file')} PDF</button>
            ${can('create') ? `<button class="btn btn-primary" data-act="create">${icon('plus')} ${esc(cfg.createLabel)}</button>` : ''}
          </div>
        </header>

        <section class="card">
          <div class="toolbar">
            <div class="search">
              ${icon('search')}
              <input type="search" class="form-control" placeholder="Rechercher…" aria-label="Rechercher" data-role="search" value="${esc(state.search)}">
            </div>
            ${(cfg.filters || []).map((f) => `
              <select class="form-select" data-filter="${f.key}" aria-label="${esc(f.label)}">
                <option value="">${esc(f.label)} : tous</option>
                ${f.options().map((o) => `<option value="${esc(o.value)}" ${state.filters[f.key] === String(o.value) ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}
              </select>`).join('')}
            <button class="btn btn-link btn-sm text-decoration-none d-none" data-act="clear">Effacer les filtres</button>
            <span class="ms-auto small text-secondary" data-role="count"></span>
          </div>

          <div class="table-responsive">
            <table class="table table-hover align-middle">
              <thead><tr>
                ${cfg.columns.map((c) => `<th class="${c.sortable === false ? '' : 'sortable'} ${c.className || ''}" ${c.sortable === false ? '' : `data-sort="${c.key}"`} scope="col">${esc(c.label)}<span class="sort-indicator" data-indicator="${c.key}"></span></th>`).join('')}
                <th class="actions-col" scope="col"><span class="visually-hidden">Actions</span></th>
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
              <button class="btn btn-icon" data-row="view" title="Voir" aria-label="Voir">${icon('eye')}</button>
              ${can('update') ? `<button class="btn btn-icon" data-row="edit" title="Modifier" aria-label="Modifier">${icon('edit')}</button>` : ''}
              ${can('delete') ? `<button class="btn btn-icon text-danger-hover" data-row="delete" title="Supprimer" aria-label="Supprimer">${icon('trash')}</button>` : ''}
            </td>
          </tr>`).join('')
        : `<tr><td colspan="${colspan}" class="text-center text-secondary py-5">Aucun résultat${state.search ? ` pour « ${esc(state.search)} »` : ''}.</td></tr>`;

      // Sort indicators
      el.querySelectorAll('[data-indicator]').forEach((s) => {
        s.textContent = s.dataset.indicator === state.sort.key ? (state.sort.dir === 'asc' ? '▲' : '▼') : '';
      });
      el.querySelectorAll('th[data-sort]').forEach((th) => {
        th.setAttribute('aria-sort', th.dataset.sort === state.sort.key ? (state.sort.dir === 'asc' ? 'ascending' : 'descending') : 'none');
      });

      const total = BF.storage.all(cfg.key).length;
      el.querySelector('[data-role="count"]').textContent =
        list.length === total ? `${total} au total` : `${list.length} sur ${total}`;
      const hasFilters = state.search || Object.values(state.filters).some(Boolean);
      el.querySelector('[data-act="clear"]').classList.toggle('d-none', !hasFilters);

      drawPager(list.length, pages, start, slice.length);
    }

    function drawPager(count, pages, start, shown) {
      const p = state.page;
      const nums = [];
      for (let i = 1; i <= pages; i++) {
        if (i === 1 || i === pages || Math.abs(i - p) <= 1) nums.push(i);
        else if (nums[nums.length - 1] !== '…') nums.push('…');
      }
      el.querySelector('[data-role="pager"]').innerHTML = `
        <span>${count ? `Affichage ${start + 1}–${start + shown} sur ${count}` : 'Aucun enregistrement'}</span>
        <nav aria-label="Pagination"><ul class="pagination pagination-sm">
          <li class="page-item ${p === 1 ? 'disabled' : ''}"><button class="page-link" data-page="${p - 1}" aria-label="Précédent">‹</button></li>
          ${nums.map((n) => n === '…'
            ? '<li class="page-item disabled"><span class="page-link">…</span></li>'
            : `<li class="page-item ${n === p ? 'active' : ''}"><button class="page-link" data-page="${n}" ${n === p ? 'aria-current="page"' : ''}>${n}</button></li>`).join('')}
          <li class="page-item ${p === pages ? 'disabled' : ''}"><button class="page-link" data-page="${p + 1}" aria-label="Suivant">›</button></li>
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
      const cols = cfg.exportColumns;
      if (action === 'csv') {
        BF.utils.downloadCSV(`bizflow-${cfg.key}-${BF.utils.today()}.csv`, cols, rows);
        BF.ui.toast(`${rows.length} ligne(s) exportée(s) en CSV.`);
      }
      if (action === 'pdf' && !BF.utils.printTable(cfg.title, cols, rows)) {
        BF.ui.toast('Autorisez les fenêtres pop-up pour exporter en PDF.', 'warning');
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
            return `<div class="${f.full ? 'col-12' : 'col-sm-6'}"><dt>${esc(f.label)}</dt><dd>${value === '' ? '—' : value}</dd></div>`;
          }).join('')}</dl>`;
      const m = BF.ui.modal({
        title: `${cfg.singular} · ${row.id}`,
        body,
        size: cfg.detailsSize || null,
        cancelText: 'Fermer',
        footerStart: can('update') ? `<button type="button" class="btn btn-outline-secondary" data-edit>${icon('edit')} Modifier</button>` : '',
      });
      const editBtn = m.el.querySelector('[data-edit]');
      if (editBtn) editBtn.addEventListener('click', () => { m.close(); openForm(row); });
    }

    function openForm(row) {
      if (cfg.openForm) return cfg.openForm(row, refresh);
      const isEdit = !!row;
      const values = row || (cfg.defaults ? cfg.defaults() : {});
      BF.ui.modal({
        title: isEdit ? `Modifier ${cfg.singular.toLowerCase()} · ${row.id}` : cfg.createLabel,
        size: 'lg',
        body: `<div class="row g-3">${cfg.fields.map((f) => fieldHTML(f, values[f.name])).join('')}</div>`,
        submitText: isEdit ? 'Enregistrer' : 'Créer',
        onSubmit(form) {
          const data = collect(form, cfg.fields);
          const errors = { ...(cfg.validate ? cfg.validate(data, row) : {}), ...baseValidate(cfg.fields, data) };
          showErrors(form, errors);
          if (Object.keys(errors).length) return false;
          try {
            BF.permissions.assert(cfg.key, isEdit ? 'update' : 'create');
            const saved = isEdit ? BF.storage.update(cfg.key, row.id, data) : BF.storage.insert(cfg.key, data);
            BF.ui.toast(isEdit ? `${cfg.singular} ${saved.id} mis à jour.` : `${cfg.singular} ${saved.id} créé.`);
            refresh();
            return true;
          } catch (err) {
            BF.ui.toast(err.message, 'danger');
            return false;
          }
        },
      });
    }

    async function remove(row) {
      const blocker = cfg.deleteBlocker && cfg.deleteBlocker(row);
      if (blocker) {
        BF.ui.modal({ title: 'Suppression impossible', size: 'sm', cancelText: 'Compris', body: `<p class="mb-0 text-secondary">${esc(blocker)}</p>` });
        return;
      }
      const label = cfg.label ? cfg.label(row) : row.name || row.id;
      const ok = await BF.ui.confirm({
        title: `Supprimer ${cfg.singular.toLowerCase()}`,
        message: `Voulez-vous vraiment supprimer <strong>${esc(label)}</strong> (${esc(row.id)}) ? Cette action est irréversible.`,
        confirmText: 'Supprimer',
      });
      if (!ok) return;
      try {
        if (cfg.remove) cfg.remove(row);
        else {
          BF.permissions.assert(cfg.key, 'delete');
          BF.storage.remove(cfg.key, row.id);
        }
        BF.ui.toast(`${cfg.singular} ${row.id} supprimé.`);
        refresh();
      } catch (err) {
        BF.ui.toast(err.message, 'danger');
      }
    }

    build();
    return { refresh, create: () => can('create') && openForm(null) };
  }

  BF.crud = { render, fieldHTML, collect, baseValidate, showErrors, isDuplicate };
})();
