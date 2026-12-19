/* BizFlow Admin — Dashboard (KPIs + statistics, SVG charts without libraries) */
(function () {
  'use strict';
  const BF = window.BF;
  const esc = BF.utils.escape;
  const money = BF.utils.money;
  const S = BF.storage;

  const active = (o) => o.status !== 'cancelled';

  function lastMonths(n) {
    const out = [];
    const d = new Date();
    d.setDate(1);
    for (let i = n - 1; i >= 0; i--) {
      const m = new Date(d.getFullYear(), d.getMonth() - i, 1);
      out.push({
        key: `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}`,
        label: m.toLocaleDateString(BF.utils.LOCALE, { month: 'short' }).replace('.', ''),
        long: m.toLocaleDateString(BF.utils.LOCALE, { month: 'long', year: 'numeric' }),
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

  /** Vertical bars, rounded data-end (top), anchored to the baseline. */
  function barChart(data) {
    const W = 640, H = 260, m = { t: 12, r: 8, b: 30, l: 56 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b;
    const max = niceMax(Math.max(...data.map((d) => d.value)));
    const step = iw / data.length;
    const bw = Math.min(44, step * 0.55);
    const y = (v) => m.t + ih - (v / max) * ih;
    const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * max);

    const bar = (x, top, w, base) => {
      const h = base - top;
      const r = Math.min(4, h, w / 2);
      if (h <= 0) return '';
      return `M${x},${base} V${top + r} Q${x},${top} ${x + r},${top} H${x + w - r} Q${x + w},${top} ${x + w},${top + r} V${base} Z`;
    };

    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Chiffre d'affaires des ${data.length} derniers mois">
      ${ticks.map((t) => `<line class="grid" x1="${m.l}" x2="${W - m.r}" y1="${y(t)}" y2="${y(t)}"/>
        <text x="${m.l - 10}" y="${y(t) + 4}" text-anchor="end">${esc(BF.utils.compact(t))}</text>`).join('')}
      ${data.map((d, i) => {
        const x = m.l + i * step + (step - bw) / 2;
        const tip = `${d.long} : ${money(d.value)} · ${d.count} commande(s)`;
        return `<g data-tip="${esc(tip)}">
          <rect x="${m.l + i * step}" y="${m.t}" width="${step}" height="${ih}" fill="transparent"/>
          <path class="bar" d="${bar(x, y(d.value), bw, y(0))}"/>
          <text x="${x + bw / 2}" y="${H - 8}" text-anchor="middle">${esc(d.label)}</text>
        </g>`;
      }).join('')}
    </svg>`;
  }

  function attachTooltips(root) {
    let tip = null;
    root.addEventListener('mousemove', (e) => {
      const g = e.target.closest('[data-tip]');
      if (!g) { if (tip) { tip.remove(); tip = null; } return; }
      if (!tip) { tip = document.createElement('div'); tip.className = 'chart-tooltip'; document.body.appendChild(tip); }
      tip.textContent = g.dataset.tip;
      tip.style.left = `${Math.min(e.clientX + 12, window.innerWidth - tip.offsetWidth - 8)}px`;
      tip.style.top = `${e.clientY - 36}px`;
    });
    root.addEventListener('mouseleave', () => { if (tip) { tip.remove(); tip = null; } });
    // Remove a stray tooltip when navigating away.
    window.addEventListener('hashchange', () => { if (tip) { tip.remove(); tip = null; } }, { once: true });
  }

  function kpi(iconName, label, value, meta) {
    return `<div class="col-sm-6 col-xl-3"><div class="card kpi">
      <div class="kpi__icon">${BF.icon(iconName)}</div>
      <div class="min-w-0"><p class="kpi__label">${esc(label)}</p><p class="kpi__value">${value}</p><p class="kpi__meta">${meta}</p></div>
    </div></div>`;
  }

  function render(root) {
    const orders = S.all('orders');
    const products = S.all('products');
    const customers = S.all('customers');
    const activeOrders = orders.filter(active);

    // Revenue
    const revenue = activeOrders.reduce((s, o) => s + o.total, 0);
    const months = lastMonths(6);
    activeOrders.forEach((o) => {
      const mo = months.find((x) => x.key === BF.orders.dateOf(o).slice(0, 7));
      if (mo) { mo.value += o.total; mo.count += 1; }
    });
    const thisMonth = months[months.length - 1].value;
    const prevMonth = months[months.length - 2].value;
    const trend = prevMonth ? Math.round(((thisMonth - prevMonth) / prevMonth) * 100) : null;

    // Status breakdown
    const statusCounts = Object.keys(BF.orders.STATUS).map((k) => ({ key: k, ...BF.orders.STATUS[k], n: orders.filter((o) => (BF.orders.STATUS[o.status] ? o.status : ({ processing: 'pending', confirmed: 'pending', delivered: 'completed' })[o.status]) === k).length }));

    // Stock
    const lowStock = products.filter((p) => p.stock <= p.minStock).sort((a, b) => a.stock - b.stock);
    const outOfStock = products.filter((p) => p.stock <= 0).length;
    const stockValue = products.reduce((s, p) => s + p.stock * p.price, 0);

    // Top products (quantity sold, non-cancelled)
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

    const recent = orders.slice().sort((a, b) => (BF.orders.dateOf(b) + b.id).localeCompare(BF.orders.dateOf(a) + a.id)).slice(0, 5);
    const customerName = (id) => (S.get('customers', id) || {}).name || '—';
    const pending = statusCounts.find((s) => s.key === 'pending').n;

    const toneColor = { success: 'var(--color-success)', warning: 'var(--color-warning)', danger: 'var(--color-danger)' };

    const el = document.createElement('div');
    el.innerHTML = `
      <header class="page-header">
        <div>
          <h1 class="page-title">Tableau de bord</h1>
          <p class="page-subtitle">Vue d’ensemble de l’activité · ${new Date().toLocaleDateString(BF.utils.LOCALE, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
        </div>
        <div class="page-actions">
          <a class="btn btn-primary" href="#orders" data-quick="new-order">${BF.icon('plus')} Nouvelle commande</a>
        </div>
      </header>

      <div class="row g-3 mb-4">
        ${kpi('revenue', "Chiffre d'affaires", money(revenue),
          `Ce mois : <strong class="text-body">${money(thisMonth)}</strong>${trend === null ? '' : ` <span class="${trend >= 0 ? 'text-success' : 'text-danger'}">${trend >= 0 ? '▲' : '▼'} ${Math.abs(trend)} %</span>`}`)}
        ${kpi('orders', 'Commandes', BF.utils.number(orders.length), `<strong class="text-body">${pending}</strong> en attente`)}
        ${kpi('customers', 'Clients', BF.utils.number(customers.length), `${customers.filter((c) => c.type === 'Entreprise').length} entreprises`)}
        ${kpi('products', 'Produits', BF.utils.number(products.length),
          lowStock.length ? `<span class="text-danger fw-semibold">${lowStock.length} en alerte</span> · valeur ${money(stockValue)}` : `Valeur du stock ${money(stockValue)}`)}
      </div>

      <div class="row g-3 mb-4">
        <div class="col-xl-8">
          <div class="card h-100">
            <div class="card-header border-0 pt-3 d-flex justify-content-between align-items-start">
              <div><h2 class="card-title">Chiffre d'affaires</h2><p class="small text-secondary mb-0">6 derniers mois · hors commandes annulées</p></div>
            </div>
            <div class="card-body pt-0" data-chart>${barChart(months)}</div>
          </div>
        </div>
        <div class="col-xl-4">
          <div class="card h-100">
            <div class="card-header border-0 pt-3"><h2 class="card-title">Commandes par statut</h2><p class="small text-secondary mb-0">${orders.length} commande(s) au total</p></div>
            <div class="card-body">
              <div class="d-flex rounded-pill overflow-hidden mb-4" style="height:12px;gap:2px" role="img" aria-label="Répartition des commandes par statut">
                ${statusCounts.filter((s) => s.n).map((s) => `<span style="flex:${s.n};background:${toneColor[s.tone]}" title="${esc(s.label)} : ${s.n}"></span>`).join('')}
              </div>
              <ul class="list-unstyled mb-0 d-grid gap-3">
                ${statusCounts.map((s) => `<li class="d-flex align-items-center gap-2">
                  <span class="legend-dot" style="background:${toneColor[s.tone]}"></span>
                  <span>${esc(s.label)}</span>
                  <span class="ms-auto fw-semibold">${s.n}</span>
                  <span class="text-secondary small" style="width:44px;text-align:right">${orders.length ? Math.round((s.n / orders.length) * 100) : 0} %</span>
                </li>`).join('')}
              </ul>
            </div>
          </div>
        </div>
      </div>

      <div class="row g-3 mb-4">
        <div class="col-xl-6">
          <div class="card h-100">
            <div class="card-header border-0 pt-3"><h2 class="card-title">Meilleures ventes</h2><p class="small text-secondary mb-0">Top 5 produits par chiffre d'affaires</p></div>
            <div class="card-body">
              ${top.length ? `<ul class="list-unstyled mb-0 d-grid gap-3">${top.map((p) => `
                <li>
                  <div class="d-flex justify-content-between small mb-1"><span class="fw-semibold text-truncate me-2">${esc(p.name)}</span><span class="text-nowrap">${money(p.amount)} <span class="text-secondary">· ${p.qty} u.</span></span></div>
                  <div class="hbar"><span style="width:${Math.max(2, (p.amount / topMax) * 100)}%"></span></div>
                </li>`).join('')}</ul>` : '<p class="text-secondary mb-0">Aucune vente pour le moment.</p>'}
            </div>
          </div>
        </div>
        <div class="col-xl-6">
          <div class="card h-100">
            <div class="card-header border-0 pt-3 d-flex justify-content-between align-items-start">
              <div><h2 class="card-title">Alertes de stock</h2><p class="small text-secondary mb-0">${outOfStock} en rupture · ${lowStock.length - outOfStock} sous le seuil</p></div>
              <a href="#products" class="small text-decoration-none">Voir les produits</a>
            </div>
            <div class="card-body pt-2">
              ${lowStock.length ? `<ul class="list-group list-group-flush">${lowStock.slice(0, 6).map((p) => `
                <li class="list-group-item px-0 d-flex align-items-center gap-2">
                  <span class="text-${p.stock <= 0 ? 'danger' : 'warning'}">${BF.icon('alert')}</span>
                  <span class="text-truncate">${esc(p.name)}</span>
                  <span class="ms-auto small text-secondary text-nowrap">${p.stock} / seuil ${p.minStock}</span>
                  ${BF.ui.badge(p.stock <= 0 ? 'Rupture' : 'Faible', p.stock <= 0 ? 'danger' : 'warning')}
                </li>`).join('')}</ul>` : `<p class="text-secondary mb-0">${BF.icon('check')} Tous les stocks sont au-dessus du seuil.</p>`}
            </div>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header border-0 pt-3 d-flex justify-content-between align-items-center">
          <h2 class="card-title">Dernières commandes</h2>
          <a href="#orders" class="small text-decoration-none">Toutes les commandes</a>
        </div>
        <div class="table-responsive">
          <table class="table table-hover align-middle">
            <thead><tr><th>N°</th><th>Date</th><th>Client</th><th class="text-end">Total</th><th>Statut</th></tr></thead>
            <tbody>${recent.map((o) => `<tr>
              <td class="cell-id">${esc(o.orderNumber || o.id)}</td>
              <td>${BF.utils.date(BF.orders.dateOf(o))}</td>
              <td class="cell-main">${esc(customerName(o.customerId))}</td>
              <td class="text-end fw-semibold">${money(o.total)}</td>
              <td>${BF.ui.badge(BF.orders.statusOf(o.status).label, BF.orders.statusOf(o.status).tone)}</td>
            </tr>`).join('') || '<tr><td colspan="5" class="text-center text-secondary py-4">Aucune commande.</td></tr>'}</tbody>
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
