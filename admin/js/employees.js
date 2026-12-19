/* BizFlow Admin — Employees (CRUD complet) */
(function () {
  'use strict';
  const BF = window.BF;
  const esc = BF.utils.escape;
  const t = (key, values) => BF.i18n.t(key, values);
  const DEPARTMENTS = ['Ventes', 'Logistique', 'Finance', 'Service client', 'Direction'];
  const fullName = (r) => [r.firstName, r.lastName].filter(Boolean).join(' ') || r.name || r.id;
  const ordersOf = (id) => BF.storage.all('orders').filter((o) => o.employeeId === id);

  BF.adminPages = BF.adminPages || {};
  BF.adminPages.employees = {
    key: 'employees',
    title: 'Employés',
    subtitle: 'Équipe, postes et rattachement aux commandes.',
    singular: 'Employé',
    createLabel: 'Nouvel employé',
    defaultSort: { key: 'name', dir: 'asc' },
    label: fullName,

    columns: [
      { key: 'id', label: 'ID', render: (r) => `<span class="cell-id">${esc(r.id)}</span>` },
      {
        key: 'name', label: 'Employé', sortValue: (r) => r.lastName ? `${r.lastName} ${r.firstName}` : fullName(r),
        render: (r) => `<div class="d-flex align-items-center gap-2">
            <span class="avatar" style="width:32px;height:32px;font-size:12px">${esc(BF.utils.initials(fullName(r)))}</span>
            <div><div class="cell-main">${esc(fullName(r))}</div><div class="cell-sub">${esc(r.email)}</div></div>
          </div>`,
      },
      { key: 'position', label: 'Poste' },
      { key: 'department', label: 'Département', render: (r) => BF.ui.badge(t(r.department), 'primary') },
      { key: 'salary', label: 'Salaire', className: 'text-end', render: (r) => BF.utils.money(r.salary) },
      { key: 'hireDate', label: 'Embauche', render: (r) => BF.utils.date(r.hireDate) },
    ],

    exportColumns: [
      { label: 'ID', value: (r) => r.id },
      { label: 'Prénom', value: (r) => r.firstName },
      { label: 'Nom', value: (r) => r.lastName },
      { label: 'Email', value: (r) => r.email },
      { label: 'Téléphone', value: (r) => r.phone },
      { label: 'Poste', value: (r) => r.position },
      { label: 'Département', value: (r) => t(r.department) },
      { label: 'Salaire', value: (r) => r.salary },
      { label: "Date d'embauche", value: (r) => r.hireDate },
    ],

    searchText: (r) => [r.id, r.firstName, r.lastName, r.email, r.phone, r.position, r.department].join(' '),

    filters: [
      { key: 'department', label: 'Département', options: () => DEPARTMENTS.map((d) => ({ value: d, label: t(d) })) },
    ],

    fields: [
      { name: 'firstName', label: 'Prénom', required: true },
      { name: 'lastName', label: 'Nom', required: true },
      { name: 'email', label: 'Email professionnel', type: 'email', required: true },
      { name: 'phone', label: 'Téléphone', type: 'tel', required: true },
      { name: 'position', label: 'Poste', required: true },
      { name: 'department', label: 'Département', type: 'select', required: true, options: () => DEPARTMENTS.map((d) => ({ value: d, label: t(d) })) },
      { name: 'salary', label: 'Salaire mensuel brut', type: 'number', min: 0, step: '0.01', required: true, display: (r) => BF.utils.money(r.salary) },
      { name: 'hireDate', label: "Date d'embauche", type: 'date', required: true, display: (r) => BF.utils.date(r.hireDate) },
    ],

    defaults: () => ({ department: 'Ventes', hireDate: BF.utils.today() }),

    validate(data, current) {
      const e = {};
      if (data.email && BF.crud.isDuplicate('employees', 'email', data.email, current && current.id)) {
        e.email = t('Un employé utilise déjà cet email.');
      }
      if (data.hireDate && data.hireDate > BF.utils.today()) e.hireDate = t("La date d'embauche ne peut pas être dans le futur.");
      return e;
    },

    deleteBlocker(r) {
      const account = BF.accountLinks.accountOf(r.id);
      if (account) return t('{name} est associé au compte « {account} ». Dissociez-le d’abord (Comptes utilisateurs).', { name: fullName(r), account });
      const n = ordersOf(r.id).length;
      return n ? t('{name} a traité {count} commande(s). Réattribuez-les avant de supprimer cet employé.', { name: fullName(r), count: n }) : null;
    },
  };
})();
