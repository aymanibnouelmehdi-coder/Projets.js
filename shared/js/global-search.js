/* =========================================================
   BizFlow — Global search (top bar), shared by User & Admin
   Searches customers, products, suppliers, employees and orders,
   only in what the logged-in role is allowed to read
   (BF.permissions). Keyboard: ↑ ↓ Enter Esc, and "/" to focus.

   BF.globalSearch.mount(container, { onSelect(result, query) })
     result = { entity, id, title, subtitle }
   Requires: storage.js, auth.js, permissions.js
   Optional: i18n.js (+ translations.js) for the texts.
   ========================================================= */
(function () {
  'use strict';
  const BF = (window.BF = window.BF || {});

  const t = (key, values) => (BF.i18n ? BF.i18n.t(key, values)
    : key.replace(/\{(\w+)\}/g, (m, k) => (values && k in values ? values[k] : m)));
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const person = (e) => (e ? [e.firstName, e.lastName].filter(Boolean).join(' ') || e.name || e.id : '');

  const MAX_PER_GROUP = 5;

  /** What can be searched, and how each record is displayed. */
  const SOURCES = [
    { entity: 'customers', label: 'Clients', title: (r) => r.name, subtitle: (r) => [r.email, r.city].filter(Boolean).join(' · '), text: (r) => [r.id, r.name, r.email, r.phone, r.city] },
    { entity: 'products', label: 'Produits', title: (r) => r.name, subtitle: (r) => [r.sku, r.category && t(r.category)].filter(Boolean).join(' · '), text: (r) => [r.id, r.name, r.sku, r.category] },
    { entity: 'suppliers', label: 'Fournisseurs', title: (r) => r.name, subtitle: (r) => [r.contact, r.city].filter(Boolean).join(' · '), text: (r) => [r.id, r.name, r.contact, r.email, r.city] },
    { entity: 'employees', label: 'Employés', title: person, subtitle: (r) => [r.position || r.role, r.email].filter(Boolean).join(' · '), text: (r) => [r.id, person(r), r.email, r.position, r.department] },
    {
      entity: 'orders', label: 'Commandes',
      title: (r) => r.orderNumber || r.id,
      subtitle: (r) => { const c = BF.storage.get('customers', r.customerId); return c ? c.name : ''; },
      text: (r) => { const c = BF.storage.get('customers', r.customerId); return [r.id, r.orderNumber, c && c.name]; },
    },
  ];

  function readable(entity) {
    try { return BF.permissions.can(entity, 'read'); } catch (e) { return false; }
  }

  function search(query) {
    const q = norm(query.trim());
    if (q.length < 2) return [];
    const groups = [];
    SOURCES.forEach((src) => {
      if (!readable(src.entity)) return;
      let records;
      try { records = BF.storage.all(src.entity); } catch (e) { return; }
      const hits = records.filter((r) => norm(src.text(r).filter(Boolean).join(' ')).includes(q)).slice(0, MAX_PER_GROUP);
      if (hits.length) {
        groups.push({
          entity: src.entity,
          label: t(src.label),
          items: hits.map((r) => ({ entity: src.entity, id: r.id, title: src.title(r) || r.id, subtitle: src.subtitle(r) })),
        });
      }
    });
    return groups;
  }

  function mount(container, options = {}) {
    if (!container || container.dataset.mounted) return null;
    container.dataset.mounted = '1';
    container.classList.add('global-search');
    container.innerHTML = `
      <svg class="global-search__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
      <input type="search" class="global-search__input" autocomplete="off" spellcheck="false"
             role="combobox" aria-expanded="false" aria-autocomplete="list" aria-controls="global-search-results">
      <kbd class="global-search__kbd" aria-hidden="true">/</kbd>
      <div class="global-search__panel" id="global-search-results" role="listbox" hidden></div>`;

    const input = container.querySelector('input');
    const panel = container.querySelector('.global-search__panel');
    let results = [];
    let active = -1;

    function label() {
      const text = t('Rechercher dans BizFlow…');
      input.placeholder = text;
      input.setAttribute('aria-label', text);
    }

    function close() {
      panel.hidden = true;
      input.setAttribute('aria-expanded', 'false');
      active = -1;
    }

    function highlight(i) {
      const options = panel.querySelectorAll('[role="option"]');
      options.forEach((o, k) => o.setAttribute('aria-selected', String(k === i)));
      active = i;
      if (options[i]) {
        options[i].scrollIntoView({ block: 'nearest' });
        input.setAttribute('aria-activedescendant', options[i].id);
      }
    }

    function draw() {
      const q = input.value.trim();
      if (q.length < 2) { close(); return; }
      const groups = search(q);
      results = groups.flatMap((g) => g.items);
      let n = -1;
      panel.innerHTML = groups.length
        ? groups.map((g) => `
            <div class="global-search__group" role="presentation">${esc(g.label)}</div>
            ${g.items.map((it) => { n += 1; return `
              <div class="global-search__item" role="option" id="gs-opt-${n}" data-index="${n}" aria-selected="false">
                <span class="global-search__title">${esc(it.title)}</span>
                ${it.subtitle ? `<span class="global-search__sub">${esc(it.subtitle)}</span>` : ''}
              </div>`; }).join('')}`).join('')
        : `<div class="global-search__empty">${esc(t('Aucun résultat pour « {query} ».', { query: q }))}</div>`;
      panel.hidden = false;
      input.setAttribute('aria-expanded', 'true');
      active = -1;
    }

    function choose(i) {
      const result = results[i];
      if (!result) return;
      const query = input.value.trim();
      close();
      input.value = '';
      input.blur();
      if (options.onSelect) options.onSelect(result, query);
    }

    let timer;
    input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(draw, 120); });
    input.addEventListener('focus', () => { if (input.value.trim().length >= 2) draw(); });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { close(); input.blur(); return; }
      if (panel.hidden || !results.length) return;
      if (e.key === 'ArrowDown') { e.preventDefault(); highlight((active + 1) % results.length); }
      if (e.key === 'ArrowUp') { e.preventDefault(); highlight((active - 1 + results.length) % results.length); }
      if (e.key === 'Enter') { e.preventDefault(); choose(active < 0 ? 0 : active); }
    });
    panel.addEventListener('mousedown', (e) => {
      const item = e.target.closest('[data-index]');
      if (item) { e.preventDefault(); choose(Number(item.dataset.index)); }
    });
    document.addEventListener('mousedown', (e) => { if (!container.contains(e.target)) close(); });
    document.addEventListener('keydown', (e) => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName) || document.activeElement.isContentEditable;
      if (e.key === '/' && !typing && !document.querySelector('.modal.d-block, dialog[open]')) { e.preventDefault(); input.focus(); }
    });
    window.addEventListener('bizflow:language-changed', () => setTimeout(() => { label(); if (!panel.hidden) draw(); }, 0));

    label();
    return { input, close };
  }

  BF.globalSearch = { mount, search };
})();
