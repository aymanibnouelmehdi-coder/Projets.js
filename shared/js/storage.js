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
  let malformedSharedDatabase = false;

  function seed() {
    const s = window.BF_SEED ? clone(window.BF_SEED) : {};
    Object.keys(PREFIX).forEach((k) => { if (!Array.isArray(s[k])) s[k] = []; });
    return s;
  }

  function load() {
    if (db) return db;

    const raw = localStorage.getItem(KEY);
    if (raw !== null) {
      try {
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          throw new Error('Unexpected shared database structure');
        }
        db = parsed;
      } catch (error) {
        malformedSharedDatabase = true;
        db = seed();
      }
    } else {
      db = seed();
      persist();
    }

    Object.keys(PREFIX).forEach((k) => { if (!Array.isArray(db[k])) db[k] = []; });
    return db;
  }

  function persist() {
    if (malformedSharedDatabase) return;
    localStorage.setItem(KEY, JSON.stringify(db));
  }

  const LEGACY_KEYS = {
    customers: 'bizflow_user_customers',
    products: 'bizflow_user_products',
    suppliers: 'bizflow_user_suppliers',
    employees: 'bizflow_user_employees',
    orders: 'bizflow_user_orders',
  };

  function normalizeLegacyRecord(entity, record) {
    if (!record || typeof record !== 'object') return null;

    if (entity === 'customers') {
      return {
        ...record,
        name: record.name || [record.firstName, record.lastName].filter(Boolean).join(' ').trim() || record.company,
      };
    }

    if (entity === 'suppliers') {
      return {
        ...record,
        name: record.name || record.companyName,
        contact: record.contact || record.contactName,
      };
    }

    if (entity === 'employees') {
      return {
        ...record,
        name: record.name || [record.firstName, record.lastName].filter(Boolean).join(' ').trim(),
        role: record.role || record.position,
      };
    }

    if (entity === 'orders') {
      const statusMap = {
        delivered: 'completed',
        confirmed: 'pending',
        processing: 'pending',
      };
      const items = Array.isArray(record.items)
        ? record.items.map((item) => ({
            ...item,
            quantity: Number(item.quantity),
            unitPrice: Number(item.unitPrice ?? item.price),
          }))
        : [];

      return {
        ...record,
        date: record.date || record.orderDate,
        status: statusMap[record.status] || record.status || 'pending',
        items,
        total: Number(record.total),
      };
    }

    return { ...record };
  }

  function migrationNaturalKey(entity, record) {
    if (entity === 'customers' || entity === 'suppliers' || entity === 'employees') {
      const email = typeof record.email === 'string' ? record.email.trim().toLowerCase() : '';
      return email ? `email:${email}` : '';
    }
    if (entity === 'products') {
      const sku = typeof record.sku === 'string' ? record.sku.trim().toLowerCase() : '';
      return sku ? `sku:${sku}` : '';
    }
    if (entity === 'orders') {
      const number = typeof record.orderNumber === 'string' ? record.orderNumber.trim() : '';
      return number ? `orderNumber:${number}` : '';
    }
    return '';
  }

  function migrateLegacyUserData() {
    const report = { migrated: [], preserved: [], malformed: [], failures: [], unchanged: [] };

    if (malformedSharedDatabase) {
      return { ...report, failures: ['MalformedSharedDatabasePreserved'] };
    }

    if (!db || typeof db !== 'object') {
      return { ...report, failures: ['Shared database unavailable'] };
    }

    let changed = false;

    Object.entries(LEGACY_KEYS).forEach(([entity, key]) => {
      const raw = localStorage.getItem(key);
      if (raw === null) {
        report.unchanged.push(entity);
        return;
      }

      let legacyRecords;
      try {
        legacyRecords = JSON.parse(raw);
      } catch (error) {
        report.malformed.push(entity);
        report.preserved.push(key);
        return;
      }

      if (!Array.isArray(legacyRecords)) {
        report.malformed.push(entity);
        report.preserved.push(key);
        return;
      }

      if (!Array.isArray(db[entity])) db[entity] = [];

      legacyRecords.forEach((legacyRecord) => {
        const record = normalizeLegacyRecord(entity, legacyRecord);
        if (!record) return;

        const existingById = db[entity].some((existing) => existing.id === record.id);
        if (existingById) return;

        const naturalKey = migrationNaturalKey(entity, record);
        if (naturalKey) {
          const existingByNaturalKey = db[entity].some((existing) =>
            migrationNaturalKey(entity, existing) === naturalKey
          );
          if (existingByNaturalKey) return;
        }

        db[entity].push(record);
        changed = true;
        report.migrated.push({ entity, id: record.id ?? null });
      });
    });

    if (changed) persist();
    return report;
  }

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

    migrateLegacyUserData,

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

    replace(entity, records) {
      if (!PREFIX[entity]) throw new Error(`Entité inconnue : ${entity}`);
      if (!Array.isArray(records)) throw new Error('Dataset invalide : tableau attendu.');
      db[entity] = records;
      persist();
      return records;
    },
  };

  load();
  migrateLegacyUserData();

  // Another tab (e.g. the User space) changed the data → reload on next read.
  window.addEventListener('storage', (e) => {
    if (e.key === KEY) {
      db = null;
      window.dispatchEvent(new CustomEvent('bizflow:data-changed'));
    }
  });

  // Migration from legacy keys to the shared database
  setTimeout(() => {
    try {
      const report = migrateLegacyUserData();
      if (report.migrated.length || report.malformed.length || report.failures.length) {
        console.log('Migration report:', report);
      }
    } catch (error) {
      console.error('Migration error:', error);
    }
  }, 100);
})();
