/* BizFlow Admin — Comptes utilisateurs: link a login account to an employee */
(function () {
  'use strict';
  const BF = window.BF;
  const esc = BF.utils.escape;
  const L = () => BF.accountLinks;
  const fullName = (e) => [e.firstName, e.lastName].filter(Boolean).join(' ') || e.name || e.id;

  /** Status of an account's link, for display. */
  function linkState(account) {
    const id = L().get(account.username);
    if (!id) {
      return account.role === 'user'
        ? { tone: 'warning', label: 'À associer', detail: 'Ne peut pas créer de commandes.', employee: null, id: null }
        : { tone: 'neutral', label: 'Facultatif', detail: 'L’Admin choisit l’employé à chaque commande.', employee: null, id: null };
    }
    const c = L().check(id);
    return c.ok
      ? { tone: 'success', label: 'Associé', detail: '', employee: c.employee, id }
      : { tone: 'danger', label: c.error, detail: L().MESSAGES[c.error], employee: null, id };
  }

  function openLinkForm(account, refresh) {
    const current = L().get(account.username);
    const options = BF.storage.all('employees')
      .slice()
      .sort((a, b) => fullName(a).localeCompare(fullName(b), 'fr'))
      .map((e) => {
        const owner = L().accountOf(e.id);
        const taken = owner && owner !== account.username;
        return `<option value="${esc(e.id)}" ${e.id === current ? 'selected' : ''} ${taken ? 'disabled' : ''}>
          ${esc(fullName(e))} — ${esc(e.position)} (${esc(e.id)})${taken ? ` · déjà lié à « ${esc(owner)} »` : ''}
        </option>`;
      }).join('');

    BF.ui.modal({
      title: `Associer le compte « ${account.username} »`,
      body: `
        <div class="row g-3">
          <div class="col-12" data-field="employeeId">
            <label class="form-label" for="link-employee">Employé <span class="text-danger">*</span></label>
            <select class="form-select" id="link-employee" name="employeeId">
              <option value="">Sélectionner un employé…</option>${options}
            </select>
            <div class="invalid-feedback"></div>
            <div class="form-text">Les commandes créées par ce compte seront enregistrées au nom de cet employé.</div>
          </div>
          <div class="col-12">
            <div class="alert alert-info small mb-0">
              L’utilisateur doit <strong>se déconnecter puis se reconnecter</strong> pour que l’association soit prise en compte.
            </div>
          </div>
        </div>`,
      submitText: 'Enregistrer l’association',
      onSubmit(form) {
        const employeeId = form.employeeId.value;
        if (!employeeId) {
          BF.crud.showErrors(form, { employeeId: 'Sélectionnez un employé.' });
          return false;
        }
        try {
          const employee = L().link(account.username, employeeId);
          BF.ui.toast(`Compte « ${account.username} » associé à ${fullName(employee)} (${employee.id}).`);
          refresh();
          return true;
        } catch (err) {
          BF.crud.showErrors(form, { employeeId: err.message });
          return false;
        }
      },
    });
  }

  async function unlink(account, refresh) {
    const ok = await BF.ui.confirm({
      title: 'Dissocier le compte',
      message: `Le compte <strong>${esc(account.username)}</strong> ne pourra plus créer de commandes après sa prochaine connexion. Continuer ?`,
      confirmText: 'Dissocier',
    });
    if (!ok) return;
    try {
      L().unlink(account.username);
      BF.ui.toast(`Compte « ${account.username} » dissocié.`);
      refresh();
    } catch (err) {
      BF.ui.toast(err.message, 'danger');
    }
  }

  function render(root) {
    const refresh = () => render(root);
    const canEdit = BF.permissions.can('accounts', 'update');
    const accounts = BF.auth.accounts();

    const el = document.createElement('div');
    el.innerHTML = `
      <header class="page-header">
        <div>
          <h1 class="page-title">Comptes utilisateurs</h1>
          <p class="page-subtitle">Associez chaque compte de connexion à un employé existant.</p>
        </div>
      </header>

      <div class="alert alert-light border small d-flex gap-2 align-items-start mb-4">
        <span class="text-primary">${BF.icon('link')}</span>
        <div>Un compte <strong>User</strong> doit être associé à un employé pour créer des commandes :
        la commande est enregistrée au nom de cet employé. L’identifiant est vérifié
        (il doit correspondre à un seul employé) à l’enregistrement et à chaque connexion.</div>
      </div>

      <section class="card">
        <div class="table-responsive">
          <table class="table table-hover align-middle">
            <thead><tr>
              <th>Compte</th><th>Rôle</th><th>Employé associé</th><th>État</th>
              <th class="actions-col"><span class="visually-hidden">Actions</span></th>
            </tr></thead>
            <tbody>
              ${accounts.map((a) => {
                const s = linkState(a);
                return `<tr data-username="${esc(a.username)}">
                  <td><div class="cell-main">${esc(a.username)}</div><div class="cell-sub">${esc(a.name)}</div></td>
                  <td>${BF.ui.badge(a.role === 'admin' ? 'Admin' : 'User', a.role === 'admin' ? 'primary' : 'info')}</td>
                  <td>${s.employee
                    ? `<div class="cell-main">${esc(fullName(s.employee))}</div><div class="cell-sub">${esc(s.employee.id)} · ${esc(s.employee.position)}</div>`
                    : s.id ? `<span class="cell-id">${esc(s.id)}</span>` : '<span class="text-secondary">—</span>'}</td>
                  <td>${BF.ui.badge(s.label, s.tone)}${s.detail ? `<div class="cell-sub mt-1">${esc(s.detail)}</div>` : ''}</td>
                  <td class="actions-col">
                    ${canEdit ? `
                      <button class="btn btn-outline-secondary btn-sm" data-act="link">${BF.icon('link')} ${s.id ? 'Modifier' : 'Associer'}</button>
                      ${s.id ? `<button class="btn btn-icon text-danger-hover" data-act="unlink" title="Dissocier" aria-label="Dissocier">${BF.icon('x')}</button>` : ''}` : ''}
                  </td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      </section>`;

    el.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      const account = accounts.find((a) => a.username === btn.closest('tr').dataset.username);
      if (btn.dataset.act === 'link') openLinkForm(account, refresh);
      if (btn.dataset.act === 'unlink') unlink(account, refresh);
    });

    root.replaceChildren(el);
  }

  BF.adminAccounts = { render };
})();
