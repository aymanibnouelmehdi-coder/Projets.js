/* =========================================================
   BizFlow — Utilities (shared by User & Admin)
   Classic script (no modules) so the app also works from file://
   ========================================================= */
(function () {
  'use strict';
  const BF = (window.BF = window.BF || {});

  // Moroccan dirham, formatted exactly like the User space (format.service.js).
  const CURRENCY = 'MAD';

  /** Locale of the selected language (fr-MA / en-MA / ar-MA), see shared/js/i18n.js. */
  const locale = () => (BF.i18n ? BF.i18n.locale() : 'fr-MA');
  const tr = (key, values) => (BF.i18n ? BF.i18n.t(key, values) : key.replace(/\{(\w+)\}/g, (m, k) => (values && k in values ? values[k] : m)));

  const formats = new Map();
  function fmt(kind, options) {
    const key = `${locale()}|${kind}`;
    if (!formats.has(key)) formats.set(key, new Intl.NumberFormat(locale(), options));
    return formats.get(key);
  }

  BF.utils = {
    get LOCALE() { return locale(); },
    CURRENCY,

    escape(value) {
      return String(value ?? '').replace(/[&<>"']/g, (c) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
      })[c]);
    },

    money(n) {
      return fmt('money', { style: 'currency', currency: CURRENCY, minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(n) || 0);
    },
    compact(n) { return fmt('compact', { notation: 'compact', maximumFractionDigits: 1 }).format(Number(n) || 0); },
    number(n) { return fmt('number', {}).format(Number(n) || 0); },

    date(iso, options = { day: '2-digit', month: 'short', year: 'numeric' }) {
      if (!iso) return '—';
      const d = new Date(iso);
      return isNaN(d) ? '—' : d.toLocaleDateString(locale(), options);
    },

    /** Today as YYYY-MM-DD in local time. */
    today() {
      const d = new Date();
      d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
      return d.toISOString().slice(0, 10);
    },

    /** Lower-case and strip accents, for search. */
    normalize(s) {
      return String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    },

    debounce(fn, ms = 200) {
      let t;
      return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
    },

    isEmail(s) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(s)); },
    isPhone(s) { return /^\+?[\d\s().-]{8,20}$/.test(String(s)); },

    initials(name) {
      return String(name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
    },

    
    downloadCSV(filename, columns, rows) {
      const cell = (v) => {
        const s = String(v ?? '');
        return /[";\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
      };
      const lines = [
        columns.map((c) => cell(c.label)).join(';'),
        ...rows.map((r) => columns.map((c) => cell(c.value(r))).join(';')),
      ];
      const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    },

    /** Open a printable table → the browser's "Save as PDF". Returns false if popups are blocked. */
    printTable(title, columns, rows) {
      const esc = BF.utils.escape;
      const w = window.open('', '_blank');
      if (!w) return false;
      const lang = BF.i18n ? BF.i18n.current() : 'fr';
      const dir = lang === 'ar' ? 'rtl' : 'ltr';
      w.document.write(`<!DOCTYPE html><html lang="${lang}" dir="${dir}"><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>
  body{font-family:system-ui,sans-serif;color:#1E293B;margin:32px}
  header{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid #0F766E;padding-bottom:12px;margin-bottom:20px}
  h1{margin:0;font-size:20px;color:#134E4A} .brand{color:#0F766E;font-weight:700;font-size:18px}
  small{color:#64748B} table{width:100%;border-collapse:collapse;font-size:12px}
  th{background:#F0FDFA;color:#134E4A;text-align:start;padding:8px;border-bottom:1px solid #CCFBF1}
  td{padding:8px;border-bottom:1px solid #E2E8F0} tr:nth-child(even) td{background:#F8FAFC}
</style></head><body>
<header><div><div class="brand">BizFlow</div><h1>${esc(title)}</h1></div>
<small>${esc(tr('{count} enregistrement(s)', { count: rows.length }))} · ${new Date().toLocaleString(locale())}</small></header>
<table><thead><tr>${columns.map((c) => `<th>${esc(c.label)}</th>`).join('')}</tr></thead>
<tbody>${rows.map((r) => `<tr>${columns.map((c) => `<td>${esc(c.value(r))}</td>`).join('')}</tr>`).join('')}</tbody></table>
<script>window.onload=function(){window.print()}<\/script></body></html>`);
      w.document.close();
      return true;
    },
  };

  /* ---------- Inline SVG icons (no icon library needed) ---------- */
  const PATHS = {
    logo: '<path d="M3 17l6-6 4 4 8-8"/><path d="M14 7h7v7"/>',
    dashboard: '<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>',
    customers: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    products: '<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
    suppliers: '<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.62l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>',
    employees: '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>',
    orders: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/>',
    revenue: '<path d="M22 7 13.5 15.5 8.5 10.5 2 17"/><path d="M16 7h6v6"/>',
    alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
    plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    eye: '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
    edit: '<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>',
    trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
    file: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
    reset: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
    menu: '<path d="M4 6h16"/><path d="M4 12h16"/><path d="M4 18h16"/>',
    x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    key: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
    'chevron-left': '<path d="m15 18-6-6 6-6"/>',
    'chevron-right': '<path d="m9 18 6-6-6-6"/>',
  };

  BF.icon = function (name, extraClass = '') {
    return `<svg class="icon ${extraClass}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[name] || ''}</svg>`;
  };
})();
