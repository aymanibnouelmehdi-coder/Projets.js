/* BizFlow Admin — Comptes utilisateurs: link a login account to an employee */
(function () {
  'use strict';
  const BF = window.BF;
  const esc = BF.utils.escape;
  const t = (key, values) => BF.i18n.t(key, values);
  const L = () => BF.accountLinks;
  const fullName = (e) => L().displayName(e);

  /** Status of an account's link, for display. */
  function linkState(account) {
    const id = L().get(account.username);
    if (!id) {
      return account.role === 'user'
        ? { tone: 'warning', label: t('À associer'), detail: t('Ne peut pas créer de commandes.'), employee: null, id: null }
        : { tone: 'neutral', label: t('Facultatif'), detail: t('Affiche le nom de l’employé dans l’espace Admin.'), employee: null, id: null };
    }
    const c = L().check(id);
    return c.ok
      ? { tone: 'success', label: t('Associé'), detail: '', employee: c.employee, id }
      : { tone: 'danger', label: c.error, detail: t(L().MESSAGES[c.error]), employee: null, id };
  }

  function openLinkForm(account, refresh) {
    const current = L().get(account.username);
    const options = BF.storage.all('employees')
      .slice()
      .sort((a, b) => fullName(a).localeCompare(fullName(b), BF.i18n.current()))
      .map((e) => {
        const owner = L().accountOf(e.id);
        const taken = owner && owner !== account.username;
        const label = `${fullName(e)} — ${e.position || e.role || ''} (${e.id})${taken ? ` · ${t('déjà lié à « {account} »', { account: owner })}` : ''}`;
        return `<option value="${esc(e.id)}" ${e.id === current ? 'selected' : ''} ${taken ? 'disabled' : ''}>${esc(label)}</option>`;
      }).join('');

    const self = account.username === (BF.auth.current() || {}).username;
    BF.ui.modal({
      title: t('Associer le compte « {account} »', { account: account.username }),
      body: `
        <div class="row g-3">
          <div class="col-12" data-field="employeeId">
            <label class="form-label" for="link-employee">${esc(t('Employé'))} <span class="text-danger">*</span></label>
            <select class="form-select" id="link-employee" name="employeeId">
              <option value="">${esc(t('Sélectionner un employé…'))}</option>${options}
            </select>
            <div class="invalid-feedback"></div>
            <div class="form-text">${esc(t(account.role === 'user'
              ? 'Les commandes créées par ce compte seront enregistrées au nom de cet employé.'
              : 'Le nom de cet employé s’affichera dans l’espace Admin.'))}</div>
          </div>
          <div class="col-12">
            <div class="alert alert-info small mb-0">${esc(t(self
              ? 'Votre nom est mis à jour immédiatement.'
              : 'L’utilisateur doit se déconnecter puis se reconnecter pour que l’association soit prise en compte.'))}</div>
          </div>
        </div>`,
      submitText: t('Enregistrer l’association'),
      onSubmit(form) {
        const employeeId = form.employeeId.value;
        if (!employeeId) {
          BF.crud.showErrors(form, { employeeId: t('Sélectionnez un employé.') });
          return false;
        }
        try {
          const employee = L().link(account.username, employeeId);
          BF.ui.toast(t('Compte « {account} » associé à {name} ({id}).', { account: account.username, name: fullName(employee), id: employee.id }));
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
      title: t('Dissocier le compte'),
      message: esc(account.role === 'user'
        ? t('Le compte « {account} » ne pourra plus créer de commandes après sa prochaine connexion. Continuer ?', { account: account.username })
        : t('Le compte « {account} » n’affichera plus le nom de l’employé. Continuer ?', { account: account.username })),
      confirmText: t('Dissocier'),
    });
    if (!ok) return;
    try {
      L().unlink(account.username);
      BF.ui.toast(t('Compte « {account} » dissocié.', { account: account.username }));
      refresh();
    } catch (err) {
      BF.ui.toast(t(err.message), 'danger');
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
          <h1 class="page-title">${esc(t('Comptes utilisateurs'))}</h1>
          <p class="page-subtitle">${esc(t('Associez chaque compte de connexion à un employé existant.'))}</p>
        </div>
      </header>

      <div class="alert alert-light border small d-flex gap-2 align-items-start mb-4">
        <span class="text-primary">${BF.icon('link')}</span>
        <div>${esc(t('Un compte User doit être associé à un employé pour créer des commandes : la commande est enregistrée au nom de cet employé. Le nom de l’employé associé s’affiche dans l’espace du compte (Admin ou User). L’identifiant est vérifié à l’enregistrement et à chaque connexion.'))}</div>
      </div>

      <section class="card">
        <div class="table-responsive">
          <table class="table table-hover align-middle">
            <thead><tr>
              <th>${esc(t('Compte'))}</th><th>${esc(t('Rôle'))}</th><th>${esc(t('Employé associé'))}</th><th>${esc(t('État'))}</th>
              <th class="actions-col"><span class="visually-hidden">${esc(t('Actions'))}</span></th>
            </tr></thead>
            <tbody>
              ${accounts.map((a) => {
                const s = linkState(a);
                return `<tr data-username="${esc(a.username)}">
                  <td><div class="cell-main">${esc(a.username)}</div><div class="cell-sub">${esc(t(a.name))}</div></td>
                  <td>${BF.ui.badge(a.role === 'admin' ? t('Admin') : t('User'), a.role === 'admin' ? 'primary' : 'info')}</td>
                  <td>${s.employee
                    ? `<div class="cell-main">${esc(fullName(s.employee))}</div><div class="cell-sub">${esc(s.employee.id)} · ${esc(s.employee.position || s.employee.role || '')}</div>`
                    : s.id ? `<span class="cell-id">${esc(s.id)}</span>` : '<span class="text-secondary">—</span>'}</td>
                  <td>${BF.ui.badge(s.label, s.tone)}${s.detail ? `<div class="cell-sub mt-1">${esc(s.detail)}</div>` : ''}</td>
                  <td class="actions-col">
                    ${canEdit ? `
                      <button class="btn btn-outline-secondary btn-sm" data-act="link">${BF.icon('link')} ${esc(t(s.id ? 'Modifier' : 'Associer'))}</button>
                      ${s.id ? `<button class="btn btn-icon text-danger-hover" data-act="unlink" title="${esc(t('Dissocier'))}" aria-label="${esc(t('Dissocier'))}">${BF.icon('x')}</button>` : ''}` : ''}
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
