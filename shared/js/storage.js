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
  // Shared data is persisted as JSON; clone at API boundaries using the same
  // value semantics as persistence, while preserving absent optional values.
  const clone = (o) => o === undefined ? undefined : JSON.parse(JSON.stringify(o));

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

  function userSession() {
    const session = BF.auth?.current?.();
    return session?.role === 'user' ? session : null;
  }

  function currentSession() {
    return BF.auth?.current?.() || null;
  }

  function assertAction(entity, action) {
    if (!BF.permissions) throw new Error('Permission policy unavailable.');
    BF.permissions.assert(entity, action);
  }

  function denyDirectUserOrderWrite() {
    const session = currentSession();
    if (session?.role === 'user') {
      throw new BF.permissions.PermissionError('orders', 'create directly');
    }
  }

  function createValidatedUserOrder(draft) {
    const session = currentSession();
    if (!session || session.role !== 'user' || !BF.permissions?.can('orders', 'create', session.role)) {
      return { success: false, record: null, error: 'PERMISSION_DENIED' };
    }
    if (!session.employeeId || draft?.employeeId !== session.employeeId) {
      return { success: false, record: null, error: session.employeeId ? 'EMPLOYEE_ID_MISMATCH' : 'EMPLOYEE_ID_UNAVAILABLE' };
    }
    if (!draft || typeof draft !== 'object' || !Array.isArray(draft.items) || draft.items.length === 0) {
      return { success: false, record: null, error: 'INVALID_ORDER' };
    }
    if (!list('customers').some((customer) => customer.id === draft.customerId)) {
      return { success: false, record: null, error: 'INVALID_CUSTOMER' };
    }

    const employeeMatches = list('employees').filter((employee) => employee.id === session.employeeId);
    if (employeeMatches.length === 0) return { success: false, record: null, error: 'EMPLOYEE_NOT_FOUND' };
    if (employeeMatches.length > 1) return { success: false, record: null, error: 'AMBIGUOUS_EMPLOYEE_ID' };

    const orderDate = draft.orderDate || new Date().toISOString();
    if (Number.isNaN(Date.parse(orderDate))) return { success: false, record: null, error: 'INVALID_DATE' };
    const paymentStatuses = ['pending', 'paid', 'partially-paid'];
    const paymentStatus = draft.paymentStatus || 'pending';
    if (!paymentStatuses.includes(paymentStatus)) return { success: false, record: null, error: 'INVALID_PAYMENT_STATUS' };

    const products = list('products');
    const quantities = new Map();
    const items = [];
    for (const item of draft.items) {
      const product = products.find((candidate) => candidate.id === item?.productId);
      if (!product) return { success: false, record: null, error: 'INVALID_PRODUCT' };
      const quantity = Number(item.quantity);
      if (!Number.isInteger(quantity) || quantity < 1) {
        return { success: false, record: null, error: 'INVALID_QUANTITY' };
      }
      quantities.set(product.id, (quantities.get(product.id) || 0) + quantity);
      const unitPrice = Number(product.price);
      if (!Number.isFinite(unitPrice) || unitPrice < 0) {
        return { success: false, record: null, error: 'INVALID_PRODUCT_PRICE' };
      }
      items.push({
        productId: product.id,
        productName: product.name,
        quantity,
        unitPrice,
        subtotal: quantity * unitPrice,
      });
    }
    for (const [productId, quantity] of quantities) {
      const product = products.find((candidate) => candidate.id === productId);
      if (!Number.isInteger(Number(product.stock)) || Number(product.stock) < quantity) {
        return { success: false, record: null, error: 'INSUFFICIENT_STOCK' };
      }
    }

    const total = Math.round(items.reduce((sum, item) => sum + item.subtotal, 0) * 100) / 100;
    const orderNumber = String(draft.orderNumber || '');
    const orderId = String(draft.id || '');
    if (!orderNumber || !orderId
      || list('orders').some((order) => order.id === orderId || order.orderNumber === orderNumber)) {
      return { success: false, record: null, error: 'DUPLICATE_OR_MISSING_ORDER_ID' };
    }

    const record = {
      id: orderId,
      orderNumber,
      customerId: draft.customerId,
      employeeId: session.employeeId,
      items,
      orderDate,
      status: 'pending',
      paymentStatus,
      total,
      notes: typeof draft.notes === 'string' ? draft.notes : '',
    };

    if (malformedSharedDatabase) return { success: false, record: null, error: 'MalformedSharedDatabasePreserved' };
    const snapshot = clone(load());
    try {
      for (const [productId, quantity] of quantities) {
        const product = products.find((candidate) => candidate.id === productId);
        product.stock = Number(product.stock) - quantity;
      }
      list('orders').push(record);
      persist();
      return { success: true, record: clone(record), error: null };
    } catch (error) {
      db = snapshot;
      return { success: false, record: null, error: 'STORAGE_WRITE_ERROR' };
    }
  }

  BF.storage = {
    ENTITIES: Object.keys(PREFIX),

    migrateLegacyUserData() {
      Object.keys(PREFIX).forEach((entity) => assertAction(entity, 'update'));
      return migrateLegacyUserData();
    },

    /** Returns detached JSON-compatible records (mutate only through insert/update/remove). */
    all(entity) {
      assertAction(entity, 'read');
      return list(entity).map(clone);
    },

    get(entity, id) {
      const result = this.findByIdResult(entity, id);
      return result.success ? result.record : null;
    },

    /** Targeted lookup that never returns an employee list to User accounts. */
    findByIdResult(entity, id) {
      const session = userSession();
      if (entity === 'employees' && session) {
        if (!session.employeeId) return { success: false, record: null, error: 'EMPLOYEE_ID_UNAVAILABLE' };
        if (id !== session.employeeId) return { success: false, record: null, error: 'PERMISSION_DENIED' };
        const matches = list(entity).filter((record) => record.id === id);
        if (matches.length > 1) return { success: false, record: null, error: 'AMBIGUOUS_EMPLOYEE_ID' };
        if (matches.length === 0) return { success: false, record: null, error: 'EMPLOYEE_NOT_FOUND' };
        if (!BF.permissions.canAccess(entity, 'read', matches[0], session)) {
          return { success: false, record: null, error: 'PERMISSION_DENIED' };
        }
        return { success: true, record: clone(matches[0]), error: null };
      }
      assertAction(entity, 'read');
      const matches = list(entity).filter((record) => record.id === id);
      if (matches.length > 1) return { success: false, record: null, error: 'AMBIGUOUS_ID' };
      if (matches.length === 0) return { success: false, record: null, error: 'RecordNotFound' };
      return { success: true, record: clone(matches[0]), error: null };
    },

    insert(entity, data) {
      assertAction(entity, 'create');
      denyDirectUserOrderWrite();
      const record = { ...clone(data), id: nextId(entity), createdAt: new Date().toISOString() };
      list(entity).push(record);
      persist();
      return clone(record);
    },

    update(entity, id, patch) {
      assertAction(entity, 'update');
      const items = list(entity);
      const i = items.findIndex((r) => r.id === id);
      if (i < 0) throw new Error('Enregistrement introuvable.');
      items[i] = { ...clone(items[i]), ...clone(patch), id, updatedAt: new Date().toISOString() };
      persist();
      return clone(items[i]);
    },

    remove(entity, id) {
      assertAction(entity, 'delete');
      const items = list(entity);
      const i = items.findIndex((r) => r.id === id);
      if (i < 0) return false;
      items.splice(i, 1);
      persist();
      return true;
    },

    /** Run several writes atomically: if fn throws, everything is rolled back. */
    transaction(fn) {
      if (userSession()) {
        throw new BF.permissions.PermissionError('storage', 'transaction');
      }
      Object.keys(PREFIX).forEach((entity) => assertAction(entity, 'update'));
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
    reset() {
      Object.keys(PREFIX).forEach((entity) => assertAction(entity, 'update'));
      db = seed();
      persist();
    },

    replace(entity, records) {
      assertAction(entity, 'update');
      if (!PREFIX[entity]) throw new Error(`Entité inconnue : ${entity}`);
      if (!Array.isArray(records)) throw new Error('Dataset invalide : tableau attendu.');
      db[entity] = clone(records);
      persist();
      return clone(db[entity]);
    },

    createValidatedUserOrder,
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
