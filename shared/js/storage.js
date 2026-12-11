/* =========================================================
   BizFlow — Storage (localStorage, single source of truth)
   Both spaces read/write the same key, so an order created in
   the User space shows up in the Admin space.
   Requires: data/seed.js (window.BF_SEED)
   ========================================================= */
(function () {
  'use strict';
  const BF = (window.BF = window.BF || {});

  const KEY = 'bizflow_db_v1';
  const PREFIX = { customers: 'CUS', products: 'PRD', suppliers: 'SUP', employees: 'EMP', orders: 'ORD' };
  const clone = (o) => JSON.parse(JSON.stringify(o));

  let db = null;

  function seed() {
    const s = window.BF_SEED ? clone(window.BF_SEED) : {};
    Object.keys(PREFIX).forEach((k) => { if (!Array.isArray(s[k])) s[k] = []; });
    return s;
  }

  function load() {
    if (db) return db;
    try { db = JSON.parse(localStorage.getItem(KEY)); } catch (e) { db = null; }
    if (!db || typeof db !== 'object') { db = seed(); persist(); }
    Object.keys(PREFIX).forEach((k) => { if (!Array.isArray(db[k])) db[k] = []; });
    return db;
  }

  function persist() { localStorage.setItem(KEY, JSON.stringify(db)); }

  function nextId(entity) {
    const max = load()[entity].reduce((m, r) => {
      const n = parseInt(String(r.id).split('-')[1], 10);
      return isNaN(n) ? m : Math.max(m, n);
    }, 0);
    return `${PREFIX[entity]}-${String(max + 1).padStart(4, '0')}`;
  }

  function list(entity) {
    if (!PREFIX[entity]) throw new Error(`Entité inconnue : ${entity}`);
    return load()[entity];
  }

  BF.storage = {
    ENTITIES: Object.keys(PREFIX),

    /** Returns a shallow copy of the list (mutate only through insert/update/remove). */
    all(entity) { return list(entity).slice(); },

    get(entity, id) { return list(entity).find((r) => r.id === id) || null; },

    insert(entity, data) {
      const record = { ...data, id: nextId(entity), createdAt: new Date().toISOString() };
      list(entity).push(record);
      persist();
      return record;
    },

    update(entity, id, patch) {
      const items = list(entity);
      const i = items.findIndex((r) => r.id === id);
      if (i < 0) throw new Error('Enregistrement introuvable.');
      items[i] = { ...items[i], ...patch, id, updatedAt: new Date().toISOString() };
      persist();
      return items[i];
    },

    remove(entity, id) {
      const items = list(entity);
      const i = items.findIndex((r) => r.id === id);
      if (i < 0) return false;
      items.splice(i, 1);
      persist();
      return true;
    },

    /** Run several writes atomically: if fn throws, everything is rolled back. */
    transaction(fn) {
      const snapshot = clone(load());
      try {
        return fn();
      } catch (err) {
        db = snapshot;
        persist();
        throw err;
      }
    },

    /** Restore the demo dataset. */
    reset() { db = seed(); persist(); },
  };

  // Another tab (e.g. the User space) changed the data → reload on next read.
  window.addEventListener('storage', (e) => {
    if (e.key === KEY) {
      db = null;
      window.dispatchEvent(new CustomEvent('bizflow:data-changed'));
    }
  });
})();
