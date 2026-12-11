/* =========================================================
   BizFlow — Demo dataset (loaded into localStorage on first run
   and by "Réinitialiser les données"). Order dates are relative
   to today so the dashboard always shows recent activity.
   ========================================================= */
(function () {
  'use strict';

  function daysAgo(n) {
    const d = new Date();
    d.setDate(d.getDate() - n);
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 10);
  }
  const created = (n) => new Date(Date.now() - n * 86400000).toISOString();

  const suppliers = [
    { id: 'SUP-0001', name: 'NordTech Distribution', contact: 'Karim Benali', email: 'contact@nordtech.example', phone: '+33 1 45 22 10 10', city: 'Paris', country: 'France' },
    { id: 'SUP-0002', name: 'Atlas Bureau', contact: 'Sophie Martin', email: 'ventes@atlasbureau.example', phone: '+33 4 72 18 30 40', city: 'Lyon', country: 'France' },
    { id: 'SUP-0003', name: 'MobiPro Mobilier', contact: 'Youssef Amrani', email: 'pro@mobipro.example', phone: '+212 5 22 44 55 66', city: 'Casablanca', country: 'Maroc' },
    { id: 'SUP-0004', name: 'NetLink Solutions', contact: 'Julie Petit', email: 'hello@netlink.example', phone: '+32 2 555 12 34', city: 'Bruxelles', country: 'Belgique' },
    { id: 'SUP-0005', name: 'Papeterie Centrale', contact: 'Marc Dubois', email: 'commandes@papcentrale.example', phone: '+33 5 56 00 11 22', city: 'Bordeaux', country: 'France' },
  ].map((s, i) => ({ ...s, createdAt: created(200 - i) }));

  const products = [
    { id: 'PRD-0001', name: 'Ordinateur portable 14"', sku: 'NT-LAP-14', category: 'Informatique', price: 899, stock: 18, minStock: 5, supplierId: 'SUP-0001' },
    { id: 'PRD-0002', name: 'Écran 27" QHD', sku: 'NT-MON-27', category: 'Informatique', price: 329, stock: 24, minStock: 6, supplierId: 'SUP-0001' },
    { id: 'PRD-0003', name: 'Clavier sans fil', sku: 'NT-KEY-WL', category: 'Accessoires', price: 49.9, stock: 4, minStock: 10, supplierId: 'SUP-0001' },
    { id: 'PRD-0004', name: 'Souris ergonomique', sku: 'NT-MOU-ER', category: 'Accessoires', price: 39.5, stock: 52, minStock: 10, supplierId: 'SUP-0001' },
    { id: 'PRD-0005', name: 'Ramette papier A4 (500 f.)', sku: 'PC-A4-500', category: 'Bureautique', price: 5.9, stock: 340, minStock: 50, supplierId: 'SUP-0005' },
    { id: 'PRD-0006', name: 'Imprimante laser', sku: 'AB-PRN-LS', category: 'Bureautique', price: 249, stock: 7, minStock: 3, supplierId: 'SUP-0002' },
    { id: 'PRD-0007', name: 'Bureau assis-debout', sku: 'MP-DSK-SD', category: 'Mobilier', price: 540, stock: 2, minStock: 3, supplierId: 'SUP-0003' },
    { id: 'PRD-0008', name: 'Chaise ergonomique', sku: 'MP-CHR-ER', category: 'Mobilier', price: 289, stock: 15, minStock: 4, supplierId: 'SUP-0003' },
    { id: 'PRD-0009', name: 'Routeur Wi-Fi 6', sku: 'NL-RTR-W6', category: 'Réseau', price: 159, stock: 0, minStock: 4, supplierId: 'SUP-0004' },
    { id: 'PRD-0010', name: 'Switch 24 ports', sku: 'NL-SWT-24', category: 'Réseau', price: 219, stock: 9, minStock: 2, supplierId: 'SUP-0004' },
    { id: 'PRD-0011', name: 'Classeurs (lot de 10)', sku: 'PC-CLS-10', category: 'Bureautique', price: 18, stock: 75, minStock: 20, supplierId: 'SUP-0005' },
    { id: 'PRD-0012', name: 'Casque audio USB', sku: 'AB-HDS-US', category: 'Accessoires', price: 69, stock: 31, minStock: 8, supplierId: 'SUP-0002' },
  ].map((p, i) => ({ ...p, createdAt: created(190 - i) }));

  const customers = [
    { id: 'CUS-0001', name: 'Studio Horizon', type: 'Entreprise', email: 'achats@studiohorizon.example', phone: '+33 1 40 10 20 30', city: 'Paris' },
    { id: 'CUS-0002', name: 'Leïla Haddad', type: 'Particulier', email: 'leila.haddad@mail.example', phone: '+33 6 12 34 56 78', city: 'Marseille' },
    { id: 'CUS-0003', name: 'Cabinet Moreau & Associés', type: 'Entreprise', email: 'contact@moreau-associes.example', phone: '+33 4 91 00 22 33', city: 'Marseille' },
    { id: 'CUS-0004', name: 'Thomas Leroy', type: 'Particulier', email: 't.leroy@mail.example', phone: '+33 7 88 77 66 55', city: 'Lille' },
    { id: 'CUS-0005', name: 'Agence Pixel Vert', type: 'Entreprise', email: 'bonjour@pixelvert.example', phone: '+33 2 99 45 67 89', city: 'Rennes' },
    { id: 'CUS-0006', name: 'Clinique Saint-Roch', type: 'Entreprise', email: 'logistique@stroch.example', phone: '+33 4 67 11 22 33', city: 'Montpellier' },
    { id: 'CUS-0007', name: 'Nadia El Fassi', type: 'Particulier', email: 'nadia.elfassi@mail.example', phone: '+212 6 61 22 33 44', city: 'Rabat' },
    { id: 'CUS-0008', name: 'École Les Tilleuls', type: 'Entreprise', email: 'direction@tilleuls.example', phone: '+33 3 88 12 13 14', city: 'Strasbourg' },
    { id: 'CUS-0009', name: 'Hugo Bernard', type: 'Particulier', email: 'hugo.bernard@mail.example', phone: '+33 6 98 76 54 32', city: 'Lyon' },
  ].map((c, i) => ({ ...c, createdAt: created(180 - i * 7) }));

  const employees = [
    { id: 'EMP-0001', firstName: 'Sarah', lastName: 'Lambert', email: 's.lambert@bizflow.example', phone: '+33 6 10 20 30 40', position: 'Responsable commercial', department: 'Ventes', salary: 3800, hireDate: '2021-03-15' },
    { id: 'EMP-0002', firstName: 'Mehdi', lastName: 'Ziani', email: 'm.ziani@bizflow.example', phone: '+33 6 11 22 33 44', position: 'Commercial', department: 'Ventes', salary: 2600, hireDate: '2022-09-01' },
    { id: 'EMP-0003', firstName: 'Camille', lastName: 'Roux', email: 'c.roux@bizflow.example', phone: '+33 6 55 44 33 22', position: 'Commerciale', department: 'Ventes', salary: 2550, hireDate: '2023-01-09' },
    { id: 'EMP-0004', firstName: 'Antoine', lastName: 'Girard', email: 'a.girard@bizflow.example', phone: '+33 6 77 88 99 00', position: 'Gestionnaire de stock', department: 'Logistique', salary: 2400, hireDate: '2020-06-22' },
    { id: 'EMP-0005', firstName: 'Inès', lastName: 'Benjelloun', email: 'i.benjelloun@bizflow.example', phone: '+33 6 01 02 03 04', position: 'Comptable', department: 'Finance', salary: 3100, hireDate: '2019-11-04' },
    { id: 'EMP-0006', firstName: 'Lucas', lastName: 'Fontaine', email: 'l.fontaine@bizflow.example', phone: '+33 6 45 67 89 01', position: 'Support client', department: 'Service client', salary: 2200, hireDate: '2024-02-12' },
  ].map((e, i) => ({ ...e, createdAt: created(170 - i) }));

  const price = Object.fromEntries(products.map((p) => [p.id, p.price]));
  let n = 0;
  function order(customerId, employeeId, days, status, lines) {
    n += 1;
    const items = lines.map(([productId, quantity]) => ({ productId, quantity, unitPrice: price[productId] }));
    const total = Math.round(items.reduce((s, it) => s + it.quantity * it.unitPrice, 0) * 100) / 100;
    return {
      id: `ORD-${String(n).padStart(4, '0')}`, customerId, employeeId, date: daysAgo(days), status,
      notes: '', items, total, createdAt: created(days),
    };
  }

  const orders = [
    order('CUS-0001', 'EMP-0001', 168, 'completed', [['PRD-0001', 3], ['PRD-0002', 3]]),
    order('CUS-0003', 'EMP-0002', 155, 'completed', [['PRD-0005', 20], ['PRD-0011', 5]]),
    order('CUS-0002', 'EMP-0003', 141, 'completed', [['PRD-0008', 1]]),
    order('CUS-0006', 'EMP-0001', 128, 'completed', [['PRD-0006', 2], ['PRD-0005', 40]]),
    order('CUS-0005', 'EMP-0002', 116, 'cancelled', [['PRD-0007', 2]]),
    order('CUS-0008', 'EMP-0003', 101, 'completed', [['PRD-0001', 5], ['PRD-0004', 5], ['PRD-0003', 5]]),
    order('CUS-0004', 'EMP-0002', 88, 'completed', [['PRD-0012', 2]]),
    order('CUS-0001', 'EMP-0001', 74, 'completed', [['PRD-0010', 1], ['PRD-0009', 2]]),
    order('CUS-0007', 'EMP-0003', 61, 'completed', [['PRD-0007', 1], ['PRD-0008', 1]]),
    order('CUS-0003', 'EMP-0001', 47, 'completed', [['PRD-0002', 4], ['PRD-0004', 4]]),
    order('CUS-0009', 'EMP-0002', 33, 'cancelled', [['PRD-0001', 1]]),
    order('CUS-0006', 'EMP-0003', 21, 'completed', [['PRD-0005', 60], ['PRD-0011', 10]]),
    order('CUS-0005', 'EMP-0001', 12, 'completed', [['PRD-0001', 2], ['PRD-0012', 2]]),
    order('CUS-0002', 'EMP-0002', 6, 'pending', [['PRD-0003', 2], ['PRD-0004', 2]]),
    order('CUS-0008', 'EMP-0003', 3, 'pending', [['PRD-0006', 1], ['PRD-0005', 10]]),
    order('CUS-0004', 'EMP-0001', 1, 'pending', [['PRD-0002', 1]]),
  ];

  window.BF_SEED = { customers, products, suppliers, employees, orders };
})();
