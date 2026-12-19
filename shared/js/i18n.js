/* =========================================================
   BizFlow — Language system for the Admin space and login page
   Same behaviour as the User space (user/js/i18n/i18n.js):
     · languages fr / en / ar (Arabic = right-to-left)
     · saved in localStorage "bizflow_language" → shared by both spaces
     · locales fr-MA / en-MA / ar-MA (Arabic digits), like the User space
   Classic script (no modules) so the Admin space still works from file://

   Usage:
     BF.i18n.t('Nouveau client')                         → translated text
     BF.i18n.t('Affichage {from}–{to} sur {total}', {…})  → with values
     <span data-i18n>Clients</span>                      → static HTML text
     <button data-i18n-attr="title,aria-label" title="…"> → static attributes
     BF.i18n.add({ en: {…}, ar: {…} })                   → register translations
   French is the source language: keys are the French texts.
   ========================================================= */
(function () {
  'use strict';
  const BF = (window.BF = window.BF || {});

  const STORAGE_KEY = 'bizflow_language';
  const LANGUAGES = { fr: 'Français', en: 'English', ar: 'العربية' };
  const LOCALES = { fr: 'fr-MA', en: 'en-MA', ar: 'ar-MA-u-nu-arab' };
  const BOOTSTRAP = {
    ltr: 'https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css',
    rtl: 'https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.rtl.min.css',
  };

  const dict = { en: {}, ar: {} };
  let language = 'fr';

  function saved() {
    try { return localStorage.getItem(STORAGE_KEY) || 'fr'; } catch (e) { return 'fr'; }
  }

  function interpolate(text, values) {
    if (!values) return text;
    return Object.keys(values).reduce((s, k) => s.split(`{${k}}`).join(String(values[k])), text);
  }

  function t(key, values) {
    const text = (language !== 'fr' && dict[language] && dict[language][key]) || key;
    return interpolate(text, values);
  }

  /** Translate static HTML marked with data-i18n / data-i18n-attr (originals kept in data-*). */
  function translateStatic(root) {
    (root || document).querySelectorAll('[data-i18n]').forEach((el) => {
      if (el.dataset.i18nSrc === undefined) el.dataset.i18nSrc = el.textContent.trim();
      el.textContent = t(el.dataset.i18nSrc);
    });
    (root || document).querySelectorAll('[data-i18n-attr]').forEach((el) => {
      el.dataset.i18nAttr.split(',').map((a) => a.trim()).forEach((attr) => {
        const key = `i18nSrc_${attr.replace(/-/g, '_')}`;
        if (el.dataset[key] === undefined) el.dataset[key] = el.getAttribute(attr) || '';
        if (el.dataset[key]) el.setAttribute(attr, t(el.dataset[key]));
      });
    });
  }

  function applyDocument() {
    const html = document.documentElement;
    html.lang = language;
    html.dir = language === 'ar' ? 'rtl' : 'ltr';
    const bs = document.getElementById('bootstrap-css');
    if (bs) {
      const href = BOOTSTRAP[html.dir];
      if (bs.getAttribute('href') !== href) bs.setAttribute('href', href);
    }
    document.querySelectorAll('[data-language-select]').forEach((s) => { s.value = language; });
    translateStatic(document);
  }

  BF.i18n = {
    STORAGE_KEY,
    LANGUAGES,
    t,

    current() { return language; },
    locale() { return LOCALES[language] || LOCALES.fr; },
    isRTL() { return language === 'ar'; },

    add(translations) {
      Object.keys(translations || {}).forEach((lang) => {
        dict[lang] = Object.assign(dict[lang] || {}, translations[lang]);
      });
    },

    /** Change language, save it, update the page and notify listeners. */
    set(next, persist = true) {
      language = LANGUAGES[next] ? next : 'fr';
      if (persist) { try { localStorage.setItem(STORAGE_KEY, language); } catch (e) { /* ignore */ } }
      applyDocument();
      window.dispatchEvent(new CustomEvent('bizflow:language-changed', { detail: { language } }));
    },

    /** Call once the DOM is ready. Wires every <select data-language-select>. */
    init() {
      language = LANGUAGES[saved()] ? saved() : 'fr';
      document.querySelectorAll('[data-language-select]').forEach((select) => {
        if (!select.options.length) {
          Object.keys(LANGUAGES).forEach((code) => select.add(new Option(LANGUAGES[code], code)));
        }
        select.addEventListener('change', () => BF.i18n.set(select.value));
      });
      applyDocument();
      // Language changed in another tab (e.g. the User space) → follow it.
      window.addEventListener('storage', (e) => {
        if (e.key === STORAGE_KEY && e.newValue && e.newValue !== language) BF.i18n.set(e.newValue, false);
      });
      return language;
    },

    translateStatic,
  };

  // Language is known before any page script renders text.
  language = LANGUAGES[saved()] ? saved() : 'fr';

  // The User space switches language with its own module: stay in sync with it.
  window.addEventListener('bizflow:language-changed', (e) => {
    const next = e.detail && e.detail.language;
    if (next && LANGUAGES[next]) language = next;
  });
})();
