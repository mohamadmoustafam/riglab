/*
 * dashboard.js - the overview: 8 number cards, sales chart (daily / weekly /
 * monthly / yearly), orders chart, best sellers, sales by category, recent orders,
 * new customers, recent staff activity and alerts. All numbers come from MySQL.
 */
PAGES.dashboard = {
  period: "daily",

  async render(el) {
    let d;
    try {
      d = await api("dashboard.overview", { period: this.period });
    } catch (e) {
      el.innerHTML = emptyHtml(e.message, "alert");
      return;
    }
    const c = d.cards;
    // [icon, label, value, colour class, link]
    const cards = [
      ["cart", "Total sales (items sold)", num(c.sales), "", "reports"],
      ["money", "Total revenue", money(c.revenue), "ok", "reports"],
      ["orders", "Total orders", num(c.orders), "", "orders"],
      ["products", "Total products", num(c.products), "", "products"],
      ["customers", "Total customers", num(c.customers), "", "customers"],
      ["clock", "Pending orders", num(c.pending), c.pending ? "warn" : "", "orders?status=Pending"],
      ["alert", "Low stock products", num(c.low_stock), c.low_stock ? "warn" : "", "inventory?level=low"],
      ["out", "Out of stock", num(c.out_stock), c.out_stock ? "bad" : "", "inventory?level=out"],
    ];
    const maxBest = Math.max(1, ...d.best.map((b) => Number(b.qty)));

    el.innerHTML = `
      <div class="pagehead"><div><h1>Dashboard</h1><p>Welcome back, ${esc(ME.user.name.split(" ")[0])}. Here is how ${esc(ME.store)} is doing.</p></div>
        ${can("orders.create") ? `<a class="btn" href="#/orders?new=1">${icon("plus")}New order</a>` : ""}</div>

      ${d.alerts.length ? `<div class="card" style="margin-bottom:16px"><header><h2>Alerts</h2><a href="#/notifications" class="small">All notifications</a></header>
        ${d.alerts.map((a) => `<a class="alert ${a.type === "bad" ? "bad" : ""}" href="#/${a.link}">${icon("alert")}<span>${esc(a.text)}</span></a>`).join("")}</div>` : ""}

      <div class="grid g4">${cards
        .map(([ic, label, value, cls, link]) => `<a class="card stat ${cls}" href="#/${link}"><span class="ic">${icon(ic)}</span><div><b>${value}</b><span>${label}</span></div></a>`)
        .join("")}</div>

      <div class="grid g3" style="margin-top:16px">
        <div class="card span2"><header><h2>Revenue overview</h2>
          <div class="tabsSeg" id="periods">${["daily", "weekly", "monthly", "yearly"].map((p) => `<button aria-pressed="${p === this.period}" data-p="${p}">${p[0].toUpperCase() + p.slice(1)}</button>`).join("")}</div></header>
          <div class="chartBox"><canvas id="revChart"></canvas></div></div>
        <div class="card"><header><h2>Sales by category</h2><span class="mute small">last 12 months</span></header>
          <div class="chartBox"><canvas id="catChart"></canvas></div></div>
      </div>

      <div class="grid g3" style="margin-top:16px">
        <div class="card span2"><header><h2>Orders overview</h2><span class="mute small">number of orders</span></header>
          <div class="chartBox sm"><canvas id="ordChart"></canvas></div></div>
        <div class="card"><header><h2>Best-selling products</h2><a class="small" href="#/reports">Reports</a></header>
          ${d.best.filter((b) => Number(b.qty) > 0).length
            ? `<div class="list">${d.best.filter((b) => Number(b.qty) > 0).map((b) => `<div style="display:block"><div class="row"><span class="grow">${esc(b.name)}</span><b>${num(b.qty)}</b></div><div class="bar"><i style="width:${(b.qty / maxBest) * 100}%"></i></div></div>`).join("")}</div>`
            : emptyHtml("No sales yet", "cart")}</div>
      </div>

      <div class="grid g3" style="margin-top:16px">
        <div class="card"><header><h2>Recent orders</h2><a class="small" href="#/orders">All orders</a></header>
          ${d.recentOrders.length ? `<div class="list">${d.recentOrders.map((o) => `<a href="#/orders?no=${o.no}"><span>#${o.no} · ${esc(o.name)}<br><span class="mute small">${ago(o.created_at)}</span></span><span class="right">${money(o.total)}<br>${statusBadge(o.status)}</span></a>`).join("")}</div>` : emptyHtml("No orders yet", "orders")}</div>
        <div class="card"><header><h2>New customers</h2>${can("customers.view") ? '<a class="small" href="#/customers">All customers</a>' : ""}</header>
          ${d.recentCustomers.length ? `<div class="list">${d.recentCustomers.map((u) => `<div><span class="row"><span class="avatar">${esc(initials(u.name))}</span><span>${esc(u.name)}<br><span class="mute small">${esc(u.email)}</span></span></span><span class="mute small">${ago(u.created_at)}</span></div>`).join("")}</div>` : emptyHtml("No customers yet", "customers")}</div>
        <div class="card"><header><h2>Recent admin activity</h2>${d.activity ? '<a class="small" href="#/activity">Activity log</a>' : ""}</header>
          ${d.activity === null ? `<p class="mute">You do not have permission to see the activity log.</p>`
            : d.activity.length ? `<div class="list">${d.activity.map((a) => `<div><span><b>${esc(a.user_name)}</b> ${esc(a.action.toLowerCase())}<br><span class="mute small">${esc(a.item)}</span></span><span class="mute small nowrap">${ago(a.created_at)}</span></div>`).join("")}</div>`
            : emptyHtml("No activity yet", "activity")}</div>
      </div>`;

    // charts
    const labels = d.series.map((s) => s.label);
    makeChart($("#revChart", el), "line", labels, [{ label: "Revenue", data: d.series.map((s) => s.revenue) }], {
      plugins: { legend: { display: false }, tooltip: { callbacks: { label: (ctx) => " " + money(ctx.raw) } } },
    });
    makeChart($("#ordChart", el), "bar", labels, [{ label: "Orders", data: d.series.map((s) => s.orders) }], { plugins: { legend: { display: false } } });
    const cats = d.byCategory.filter((x) => Number(x.revenue) > 0);
    if (cats.length)
      makeChart($("#catChart", el), "doughnut", cats.map((x) => x.name), [{ data: cats.map((x) => Number(x.revenue)) }], {
        plugins: { legend: { position: "bottom", labels: { color: themeColor("--mute"), boxWidth: 10 } }, tooltip: { callbacks: { label: (ctx) => ` ${ctx.label}: ${money(ctx.raw)}` } } },
        cutout: "62%",
      });
    else $("#catChart", el).parentElement.innerHTML = emptyHtml("No sales yet", "reports");

    $("#periods", el).onclick = (e) => {
      const b = e.target.closest("[data-p]");
      if (!b) return;
      this.period = b.dataset.p;
      destroyCharts();
      this.render(el);
    };
  },
};
