/* =========================================================
   BizFlow — UI helpers: modal, confirm, toast
   Uses Bootstrap's CSS classes, driven by vanilla JS
   (bootstrap.bundle.js is NOT required).
   ========================================================= */
(function () {
  'use strict';
  const BF = (window.BF = window.BF || {});
  const esc = (s) => BF.utils.escape(s);
  // Translated when shared/js/i18n.js is loaded (Admin, login); French otherwise (User space).
  const tr = (key, values) => (BF.i18n ? BF.i18n.t(key, values)
    : key.replace(/\{(\w+)\}/g, (m, k) => (values && k in values ? values[k] : m)));

  function toastContainer() {
    let c = document.getElementById('toast-container');
    if (!c) {
      c = document.createElement('div');
      c.id = 'toast-container';
      c.className = 'toast-container position-fixed bottom-0 end-0 p-3';
      document.body.appendChild(c);
    }
    return c;
  }

  BF.ui = {
    /**
     * Open a modal.
     * opts: { title, body (HTML), size: 'sm'|'lg'|'xl', submitText, submitClass,
     *         cancelText, footerStart (HTML), onSubmit(form) → false keeps it open,
     *         onOpen(el, close), onClose() }
     */
    modal(opts) {
      const {
        title, body = '', size, submitText = tr('Enregistrer'), submitClass = 'btn-primary',
        cancelText = tr('Annuler'), footerStart = '', onSubmit, onOpen, onClose,
      } = opts;

      const previousFocus = document.activeElement;
      const el = document.createElement('div');
      el.className = 'modal d-block';
      el.tabIndex = -1;
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-modal', 'true');
      el.innerHTML = `
        <div class="modal-dialog modal-dialog-centered modal-dialog-scrollable ${size ? 'modal-' + size : ''}">
          <form class="modal-content" novalidate>
            <div class="modal-header">
              <h2 class="modal-title">${esc(title)}</h2>
              <button type="button" class="btn-close" data-close aria-label="${esc(tr('Fermer'))}"></button>
            </div>
            <div class="modal-body">${body}</div>
            <div class="modal-footer">
              ${footerStart ? `<div class="me-auto d-flex gap-2">${footerStart}</div>` : ''}
              <button type="button" class="btn btn-outline-secondary" data-close>${esc(cancelText)}</button>
              ${onSubmit ? `<button type="submit" class="btn ${submitClass}">${esc(submitText)}</button>` : ''}
            </div>
          </form>
        </div>`;

      const form = el.querySelector('form');
      let closed = false;

      function close() {
        if (closed) return;
        closed = true;
        document.removeEventListener('keydown', onKey);
        el.remove();
        if (!document.querySelector('.modal.d-block')) document.body.classList.remove('modal-open');
        if (previousFocus && previousFocus.focus) previousFocus.focus();
        if (onClose) onClose();
      }

      function onKey(e) {
        const all = document.querySelectorAll('.modal.d-block');
        if (e.key === 'Escape' && all[all.length - 1] === el) close();
      }

      el.addEventListener('mousedown', (e) => { if (e.target === el) close(); });
      el.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) close(); });
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        if (!onSubmit) return close();
        if (onSubmit(form) !== false) close();
      });
      document.addEventListener('keydown', onKey);

      document.body.appendChild(el);
      document.body.classList.add('modal-open');
      const first = form.querySelector('.modal-body input, .modal-body select, .modal-body textarea');
      (first || form.querySelector('.btn-close')).focus();
      if (onOpen) onOpen(el, close);
      return { el, form, close };
    },

    /** Promise<boolean> */
    confirm({ title = tr('Confirmation'), message, confirmText = tr('Confirmer'), danger = true }) {
      return new Promise((resolve) => {
        let ok = false;
        BF.ui.modal({
          title,
          size: 'sm',
          body: `<p class="mb-0 text-secondary">${message}</p>`,
          submitText: confirmText,
          submitClass: danger ? 'btn-danger' : 'btn-primary',
          onSubmit() { ok = true; },
          onClose() { resolve(ok); },
        });
      });
    },

    /** type: success | danger | warning | info */
    toast(message, type = 'success') {
      const t = document.createElement('div');
      t.className = `toast show ${type} shadow`;
      t.setAttribute('role', type === 'danger' ? 'alert' : 'status');
      t.innerHTML = `<div class="d-flex align-items-center">
          <div class="toast-body">${esc(message)}</div>
          <button type="button" class="btn-close me-2 m-auto" aria-label="${esc(tr('Fermer'))}"></button>
        </div>`;
      t.querySelector('.btn-close').addEventListener('click', () => t.remove());
      toastContainer().appendChild(t);
      setTimeout(() => t.remove(), 3500);
    },

    /** Soft status pill. tone: success | warning | danger | info | primary | neutral */
    badge(label, tone = 'neutral') {
      return `<span class="badge badge-soft ${tone}">${esc(label)}</span>`;
    },
  };
})();
