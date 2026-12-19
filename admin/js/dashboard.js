/* BizFlow Admin — Dashboard (KPIs + statistics, SVG charts without libraries) */
(function () {
  'use strict';
  const BF = window.BF;
  const esc = BF.utils.escape;
  const money = (n) => BF.utils.money(n);
  const num = (n) => BF.utils.number(n);
  const t = (key, values) => BF.i18n.t(key, values);
  const S = BF.storage;

  const active = (o) => o.status !== 'cancelled';
  const STATUS_ALIASES = { processing: 'pending', confirmed: 'pending', delivered: 'completed' };
  const statusKey = (s) => (BF.orders.STATUS[s] ? s : STATUS_ALIASES[s]);

  function lastMonths(n) {
    const out = [];
    const d = new Date();
    d.setDate(1);
    for (let i = n - 1; i >= 0; i--) {
      const m = new Date(d.getFullYear(), d.getMonth() - i, 1);
      out.push({
        key: `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}`,
        label: m.toLocaleDateString(BF.i18n.locale(), { month: 'short' }).replace('.', ''),
        long: m.toLocaleDateString(BF.i18n.locale(), { month: 'long', year: 'numeric' }),
        value: 0,
        count: 0,
      });
    }
    return out;
  }

  /** "Nice" axis maximum: 1, 2, 2.5 or 5 × 10^k. */
  function niceMax(v) {
    if (v <= 0) return 1;
    const p = Math.pow(10, Math.floor(Math.log10(v)));
    const f = v / p;
    return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
  }

  /** Vertical bars, rounded data-end (top), anchored to the baseline. Months run right-to-left in Arabic. */
  function barChart(data) {
    const rtl = BF.i18n.isRTL();
    const W = 640, H = 260, m = { t: 12, r: rtl ? 56 : 8, b: 30, l: rtl ? 8 : 56 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b;
    const max = niceMax(Math.max(...data.map((d) => d.value)));
    const step = iw / data.length;
    const bw = Math.min(44, step * 0.55);
    const y = (v) => m.t + ih - (v / max) * ih;
    const ticks = [0, 0.25, 0.5, 0.75, 1].map((k) => k * max);
    const slot = (i) => m.l + (rtl ? data.length - 1 - i : i) * step;

    const bar = (x, top, w, base) => {
      const h = base - top;
      const r = Math.min(4, h, w / 2);
      if (h <= 0) return '';
      return `M${x},${base} V${top + r} Q${x},${top} ${x + r},${top} H${x + w - r} Q${x + w},${top} ${x + w},${top + r} V${base} Z`;
    };

    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(t("Chiffre d'affaires des {count} derniers mois", { count: data.length }))}">
      ${ticks.map((v) => `<line class="grid" x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}"/>
        <text x="${rtl ? W - m.r + 10 : m.l - 10}" y="${y(v) + 4}" text-anchor="${rtl ? 'start' : 'end'}">${esc(BF.utils.compact(v))}</text>`).join('')}
      ${data.map((d, i) => {
        const x = slot(i) + (step - bw) / 2;
        const tip = t('{month} : {amount} · {count} commande(s)', { month: d.long, amount: money(d.value), count: num(d.count) });
        return `<g data-tip="${esc(tip)}">
          <rect x="${slot(i)}" y="${m.t}" width="${step}" height="${ih}" fill="transparent"/>
          <path class="bar" d="${bar(x, y(d.value), bw, y(0))}"/>
          <text x="${x + bw / 2}" y="${H - 8}" text-anchor="middle">${esc(d.label)}</text>
        </g>`;
      }).join('')}
    </svg>`;
  }

  function attachTooltips(root) {
    let tip = null;
    const hide = () => { if (tip) { tip.remove(); tip = null; } };
    root.addEventListener('mousemove', (e) => {
      const g = e.target.closest('[data-tip]');
      if (!g) return hide();
      if (!tip) { tip = document.createElement('div'); tip.className = 'chart-tooltip'; document.body.appendChild(tip); }
      tip.textContent = g.dataset.tip;
      tip.style.left = `${Math.max(8, Math.min(e.clientX + 12, window.innerWidth - tip.offsetWidth - 8))}px`;
      tip.style.top = `${e.clientY - 36}px`;
    });
    root.addEventListener('mouseleave', hide);
    window.addEventListener('hashchange', hide, { once: true });
    window.addEventListener('bizflow:language-changed', hide, { once: true });
  }

  function kpi(iconName, label, value, meta) {
    return `<div class="col-sm-6 col-xl-3"><div class="card kpi">
      <div class="kpi__icon">${BF.icon(iconName)}</div>
      <div class="min-w-0"><p class="kpi__label">${esc(t(label))}</p><p class="kpi__value">${value}</p><p class="kpi__meta">${meta}</p></div>
    </div></div>`;
  }

  function render(root) {
    const orders = S.all('orders');
    const products = S.all('products');
    const customers = S.all('customers');
    const activeOrders = orders.filter(active);

    // Revenue
    const revenue = activeOrders.reduce((s, o) => s + (Number(o.total) || 0), 0);
    const months = lastMonths(6);
    activeOrders.forEach((o) => {
      const mo = months.find((x) => x.key === BF.orders.dateOf(o).slice(0, 7));
      if (mo) { mo.value += Number(o.total) || 0; mo.count += 1; }
    });
    const thisMonth = months[months.length - 1].value;
    const prevMonth = months[months.length - 2].value;
    const trend = prevMonth ? Math.round(((thisMonth - prevMonth) / prevMonth) * 100) : null;

    // Status breakdown
    const statusCounts = Object.keys(BF.orders.STATUS).map((k) => ({
      key: k, ...BF.orders.STATUS[k], n: orders.filter((o) => statusKey(o.status) === k).length,
    }));

    // Stock
    const lowStock = products.filter((p) => p.stock <= p.minStock).sort((a, b) => a.stock - b.stock);
    const outOfStock = products.filter((p) => p.stock <= 0).length;
    const stockValue = products.reduce((s, p) => s + p.stock * p.price, 0);

    // Top products (sales amount, non-cancelled)
    const sold = {};
    activeOrders.forEach((o) => o.items.forEach((it) => {
      sold[it.productId] = sold[it.productId] || { qty: 0, amount: 0 };
      sold[it.productId].qty += it.quantity;
      sold[it.productId].amount += it.quantity * it.unitPrice;
    }));
    const top = Object.entries(sold)
      .map(([id, v]) => ({ id, name: (S.get('products', id) || {}).name || id, ...v }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5);
    const topMax = top.length ? top[0].amount : 1;

    const recent = orders.slice()
      .sort((a, b) => (BF.orders.dateOf(b) + b.id).localeCompare(BF.orders.dateOf(a) + a.id))
      .slice(0, 5);
    const customerName = (id) => (S.get('customers', id) || {}).name || '—';
    const pending = statusCounts.find((s) => s.key === 'pending').n;
    const companies = customers.filter((c) => c.type === 'Entreprise').length;
    const today = new Date().toLocaleDateString(BF.i18n.locale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

    const toneColor = { success: 'var(--color-success)', warning: 'var(--color-warning)', danger: 'var(--color-danger)' };

    const el = document.createElement('div');
    el.innerHTML = `
      <header class="page-header">
        <div>
          <h1 class="page-title">${esc(t('Tableau de bord'))}</h1>
          <p class="page-subtitle">${esc(t('Vue d’ensemble de l’activité · {date}', { date: today }))}</p>
        </div>
        <div class="page-actions">
          <a class="btn btn-primary" href="#orders" data-quick="new-order">${BF.icon('plus')} ${esc(t('Nouvelle commande'))}</a>
        </div>
      </header>

      <div class="row g-3 mb-4">
        ${kpi('revenue', "Chiffre d'affaires", money(revenue),
          `${esc(t('Ce mois :'))} <strong class="text-body">${money(thisMonth)}</strong>${trend === null ? '' : ` <span class="${trend >= 0 ? 'text-success' : 'text-danger'}">${trend >= 0 ? '▲' : '▼'} ${num(Math.abs(trend))} %</span>`}`)}
        ${kpi('orders', 'Commandes', num(orders.length), esc(t('{count} en attente', { count: num(pending) })))}
        ${kpi('customers', 'Clients', num(customers.length), esc(t('{count} entreprises', { count: num(companies) })))}
        ${kpi('products', 'Produits', num(products.length),
          lowStock.length
            ? `<span class="text-danger fw-semibold">${esc(t('{count} en alerte', { count: num(lowStock.length) }))}</span> · ${esc(t('valeur {amount}', { amount: money(stockValue) }))}`
            : esc(t('Valeur du stock {amount}', { amount: money(stockValue) })))}
      </div>

      <div class="row g-3 mb-4">
        <div class="col-xl-8">
          <div class="card h-100">
            <div class="card-header border-0 pt-3">
              <h2 class="card-title">${esc(t("Chiffre d'affaires"))}</h2>
              <p class="small text-secondary mb-0">${esc(t('6 derniers mois · hors commandes annulées'))}</p>
            </div>
            <div class="card-body pt-0" data-chart>${barChart(months)}</div>
          </div>
        </div>
        <div class="col-xl-4">
          <div class="card h-100">
            <div class="card-header border-0 pt-3">
              <h2 class="card-title">${esc(t('Commandes par statut'))}</h2>
              <p class="small text-secondary mb-0">${esc(t('{count} commande(s) au total', { count: num(orders.length) }))}</p>
            </div>
            <div class="card-body">
              <div class="d-flex rounded-pill overflow-hidden mb-4" style="height:12px;gap:2px" role="img" aria-label="${esc(t('Répartition des commandes par statut'))}">
                ${statusCounts.filter((s) => s.n).map((s) => `<span style="flex:${s.n};background:${toneColor[s.tone]}" title="${esc(t(s.label))} : ${num(s.n)}"></span>`).join('')}
              </div>
              <ul class="list-unstyled mb-0 d-grid gap-3">
                ${statusCounts.map((s) => `<li class="d-flex align-items-center gap-2">
                  <span class="legend-dot" style="background:${toneColor[s.tone]}"></span>
                  <span>${esc(t(s.label))}</span>
                  <span class="ms-auto fw-semibold">${num(s.n)}</span>
                  <span class="text-secondary small" style="width:48px;text-align:end">${num(orders.length ? Math.round((s.n / orders.length) * 100) : 0)} %</span>
                </li>`).join('')}
              </ul>
            </div>
          </div>
        </div>
      </div>

      <div class="row g-3 mb-4">
        <div class="col-xl-6">
          <div class="card h-100">
            <div class="card-header border-0 pt-3">
              <h2 class="card-title">${esc(t('Meilleures ventes'))}</h2>
              <p class="small text-secondary mb-0">${esc(t("Top 5 produits par chiffre d'affaires"))}</p>
            </div>
            <div class="card-body">
              ${top.length ? `<ul class="list-unstyled mb-0 d-grid gap-3">${top.map((p) => `
                <li>
                  <div class="d-flex justify-content-between small mb-1">
                    <span class="fw-semibold text-truncate me-2">${esc(p.name)}</span>
                    <span class="text-nowrap">${money(p.amount)} <span class="text-secondary">· ${esc(t('{count} u.', { count: num(p.qty) }))}</span></span>
                  </div>
                  <div class="hbar"><span style="width:${Math.max(2, (p.amount / topMax) * 100)}%"></span></div>
                </li>`).join('')}</ul>` : `<p class="text-secondary mb-0">${esc(t('Aucune vente pour le moment.'))}</p>`}
            </div>
          </div>
        </div>
        <div class="col-xl-6">
          <div class="card h-100">
            <div class="card-header border-0 pt-3 d-flex justify-content-between align-items-start">
              <div>
                <h2 class="card-title">${esc(t('Alertes de stock'))}</h2>
                <p class="small text-secondary mb-0">${esc(t('{out} en rupture · {low} sous le seuil', { out: num(outOfStock), low: num(lowStock.length - outOfStock) }))}</p>
              </div>
              <a href="#products" class="small text-decoration-none">${esc(t('Voir les produits'))}</a>
            </div>
            <div class="card-body pt-2">
              ${lowStock.length ? `<ul class="list-group list-group-flush">${lowStock.slice(0, 6).map((p) => `
                <li class="list-group-item px-0 d-flex align-items-center gap-2">
                  <span class="text-${p.stock <= 0 ? 'danger' : 'warning'}">${BF.icon('alert')}</span>
                  <span class="text-truncate">${esc(p.name)}</span>
                  <span class="ms-auto small text-secondary text-nowrap">${esc(t('{stock} / seuil {min}', { stock: num(p.stock), min: num(p.minStock) }))}</span>
                  ${BF.ui.badge(t(p.stock <= 0 ? 'Rupture' : 'Faible'), p.stock <= 0 ? 'danger' : 'warning')}
                </li>`).join('')}</ul>` : `<p class="text-secondary mb-0">${BF.icon('check')} ${esc(t('Tous les stocks sont au-dessus du seuil.'))}</p>`}
            </div>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header border-0 pt-3 d-flex justify-content-between align-items-center">
          <h2 class="card-title">${esc(t('Dernières commandes'))}</h2>
          <a href="#orders" class="small text-decoration-none">${esc(t('Toutes les commandes'))}</a>
        </div>
        <div class="table-responsive">
          <table class="table table-hover align-middle">
            <thead><tr>
              <th>${esc(t('N°'))}</th><th>${esc(t('Date'))}</th><th>${esc(t('Client'))}</th>
              <th class="text-end">${esc(t('Total'))}</th><th>${esc(t('Statut'))}</th>
            </tr></thead>
            <tbody>${recent.map((o) => `<tr>
              <td class="cell-id">${esc(o.orderNumber || o.id)}</td>
              <td>${BF.utils.date(BF.orders.dateOf(o))}</td>
              <td class="cell-main">${esc(customerName(o.customerId))}</td>
              <td class="text-end fw-semibold">${money(o.total)}</td>
              <td>${BF.ui.badge(t(BF.orders.statusOf(o.status).label), BF.orders.statusOf(o.status).tone)}</td>
            </tr>`).join('') || `<tr><td colspan="5" class="text-center text-secondary py-4">${esc(t('Aucune commande.'))}</td></tr>`}</tbody>
          </table>
        </div>
      </div>`;

    root.replaceChildren(el);
    attachTooltips(el.querySelector('[data-chart]'));
    el.querySelector('[data-quick="new-order"]').addEventListener('click', () => {
      sessionStorage.setItem('bizflow_open_create', '1');
    });
  }

  BF.adminDashboard = { render };
})();
