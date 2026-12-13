/*
 * reports.js - sales reports for a date range (quick buttons: today, 7 days, 30 days,
 * this month, this year), grouped by day / week / month / year. Shows gross sales,
 * discounts, refunds and net revenue separately, best and least selling products,
 * categories and customer statistics. Export to Excel or PDF (needs "Export Reports").
 */
PAGES.reports = {
  state: null,
  data: null,

  iso: (d) => d.toISOString().slice(0, 10),

  async render(el) {
    const today = new Date();
    if (!this.state) this.state = { from: this.iso(new Date(Date.now() - 29 * 864e5)), to: this.iso(today), group: "day" };
    const s = this.state;
    el.innerHTML = `
      <div class="pagehead"><div><h1>Reports & analytics</h1><p>Real numbers from the orders. Cancelled or returned orders that were never paid are not counted.</p></div>
        <div class="row" id="exportBtns"></div></div>
      <div class="card">
        <div class="filters">
          <div class="tabsSeg" id="quick"><button data-q="today">Today</button><button data-q="7">7 days</button><button data-q="30">30 days</button><button data-q="month">This month</button><button data-q="year">This year</button></div>
          <label class="row small mute">From <input type="date" id="rFrom" value="${s.from}"></label>
          <label class="row small mute">To <input type="date" id="rTo" value="${s.to}"></label>
          <select id="rGroup"><option value="day">Daily</option><option value="week">Weekly</option><option value="month">Monthly</option><option value="year">Yearly</option></select>
        </div>
      </div>
      <div id="out" style="margin-top:16px">${loadingHtml(6)}</div>`;
    $("#rGroup", el).value = s.group;
    const load = () => this.load(el);
    $("#rFrom", el).onchange = (e) => { s.from = e.target.value; load(); };
    $("#rTo", el).onchange = (e) => { s.to = e.target.value; load(); };
    $("#rGroup", el).onchange = (e) => { s.group = e.target.value; load(); };
    $("#quick", el).onclick = (e) => {
      const b = e.target.closest("[data-q]");
      if (!b) return;
      const q = b.dataset.q, now = new Date();
      s.to = this.iso(now);
      if (q === "today") (s.from = s.to), (s.group = "day");
      if (q === "7") (s.from = this.iso(new Date(Date.now() - 6 * 864e5))), (s.group = "day");
      if (q === "30") (s.from = this.iso(new Date(Date.now() - 29 * 864e5))), (s.group = "day");
      if (q === "month") (s.from = s.to.slice(0, 8) + "01"), (s.group = "day");
      if (q === "year") (s.from = s.to.slice(0, 4) + "-01-01"), (s.group = "month");
      $("#rFrom", el).value = s.from;
      $("#rTo", el).value = s.to;
      $("#rGroup", el).value = s.group;
      load();
    };
    load();
  },

  async load(el) {
    const out = $("#out", el);
    out.innerHTML = loadingHtml(6);
    destroyCharts();
    let d;
    try {
      d = this.data = await api("reports.summary", this.state);
    } catch (e) {
      out.innerHTML = emptyHtml(e.message, "alert");
      return;
    }
    const t = d.totals;
    $("#exportBtns", el).innerHTML = d.canExport
      ? `<button class="btn ghost" id="xls">${icon("download")}Excel</button><button class="btn ghost" id="pdf">${icon("download")}PDF</button>`
      : "";
    const productTable = (rows) =>
      tableHtml({
        empty: "No products.",
        columns: [
          { key: "name", label: "Product" },
          { key: "qty", label: "Sold", cls: "n", render: (p) => num(p.qty) },
          { key: "revenue", label: "Revenue", cls: "n", render: (p) => money(p.revenue) },
        ],
        rows,
      });
    out.innerHTML = `
      <div class="grid g4">
        ${[["Gross sales", money(t.gross), "money", ""], ["Discounts", "− " + money(t.discounts), "coupons", "warn"], ["Refunds", "− " + money(t.refunds), "out", "bad"], ["Net revenue", money(t.net), "money", "ok"],
          ["Orders", num(t.orders), "orders", ""], ["Items sold", num(t.items), "cart", ""], ["Average order", money(t.average), "reports", ""], ["Shipping charged", money(t.shipping), "box", ""]]
          .map(([l, v, ic, c]) => `<div class="card stat ${c}"><span class="ic">${icon(ic)}</span><div><b>${v}</b><span>${l}</span></div></div>`).join("")}
      </div>
      <div class="card" style="margin-top:16px"><header><h2>Revenue over time</h2><span class="mute small">${fmtDate(d.from)} – ${fmtDate(d.to)}</span></header>
        ${d.rows.length ? '<div class="chartBox"><canvas id="rChart"></canvas></div>' : emptyHtml("No sales in this period.", "reports")}</div>
      <div class="card"><header><h2>${{ day: "Daily", week: "Weekly", month: "Monthly", year: "Yearly" }[d.group]} sales report</h2></header>
        ${tableHtml({
          empty: "No sales in this period.",
          columns: [
            { key: "period", label: "Period" },
            { key: "orders", label: "Orders", cls: "n", render: (r) => num(r.orders) },
            { key: "gross", label: "Gross sales", cls: "n", render: (r) => money(r.gross) },
            { key: "discounts", label: "Discounts", cls: "n", render: (r) => money(r.discounts) },
            { key: "shipping", label: "Shipping", cls: "n", render: (r) => money(r.shipping) },
            { key: "refunds", label: "Refunds", cls: "n", render: (r) => money(r.refunds) },
            { key: "net", label: "Net revenue", cls: "n", render: (r) => `<b>${money(r.net)}</b>` },
          ],
          rows: d.rows,
        })}</div>
      <div class="grid g2" style="margin-top:16px">
        <div class="card"><header><h2>Best-selling products</h2></header>${productTable(d.best)}</div>
        <div class="card"><header><h2>Least-selling products</h2></header>${productTable(d.least)}</div>
      </div>
      <div class="grid g2" style="margin-top:16px">
        <div class="card"><header><h2>Best-selling categories</h2></header>
          ${d.categories.some((c) => Number(c.revenue)) ? '<div class="chartBox sm"><canvas id="cChart"></canvas></div>' : emptyHtml("No sales in this period.", "categories")}</div>
        <div class="card"><header><h2>Customer statistics</h2></header>
          <div class="grid g2" style="margin-bottom:14px">
            <div><b style="font-size:22px">${num(d.customers.total)}</b><div class="mute small">customers in total</div></div>
            <div><b style="font-size:22px">${num(d.customers.new)}</b><div class="mute small">new in this period</div></div>
            <div><b style="font-size:22px">${num(d.customers.buyers)}</b><div class="mute small">customers who ordered</div></div>
            <div><b style="font-size:22px">${num(d.customers.repeat)}</b><div class="mute small">ordered more than once</div></div>
          </div>
          <h3 style="margin-bottom:8px">Top customers</h3>
          ${d.customers.top.length ? `<div class="list">${d.customers.top.map((c) => `<div><span>${esc(c.name)} <span class="mute small">· ${c.orders} order(s)</span></span><b>${money(c.spent)}</b></div>`).join("")}</div>` : '<p class="mute">No orders yet.</p>'}
          ${d.customers.guest_orders ? `<p class="mute small">${d.customers.guest_orders} order(s) were created by staff for customers without an account.</p>` : ""}</div>
      </div>`;
    if ($("#rChart", out))
      makeChart($("#rChart", out), "bar", d.rows.map((r) => r.period), [
        { label: "Gross sales", data: d.rows.map((r) => r.gross) },
        { label: "Net revenue", data: d.rows.map((r) => r.net) },
      ]);
    if ($("#cChart", out)) {
      const cats = d.categories.filter((c) => Number(c.revenue) > 0);
      makeChart($("#cChart", out), "bar", cats.map((c) => c.name), [{ label: "Revenue", data: cats.map((c) => Number(c.revenue)) }], { indexAxis: "y", plugins: { legend: { display: false } } });
    }
    if (d.canExport) {
      $("#xls", el).onclick = (e) => busy(e.currentTarget, () => this.exportAs("excel"));
      $("#pdf", el).onclick = (e) => busy(e.currentTarget, () => this.exportAs("pdf"));
    }
  },

  // Build the same tables for Excel / PDF. The server is asked first (permission + activity log).
  async exportAs(kind) {
    const d = this.data;
    await api("reports.summary", { ...this.state, export: kind });
    const name = `riglab-report-${d.from}-to-${d.to}`;
    const sheets = [
      { name: "Summary", head: ["Measure", "Value"], rows: [["From", d.from], ["To", d.to], ["Orders", d.totals.orders], ["Items sold", d.totals.items], ["Gross sales", d.totals.gross], ["Discounts", d.totals.discounts], ["Shipping", d.totals.shipping], ["Refunds", d.totals.refunds], ["Net revenue", d.totals.net], ["Average order", d.totals.average]] },
      { name: "Sales by period", head: ["Period", "Orders", "Gross", "Discounts", "Shipping", "Refunds", "Net"], rows: d.rows.map((r) => [r.period, r.orders, r.gross, r.discounts, r.shipping, r.refunds, r.net]) },
      { name: "Best sellers", head: ["Product", "Sold", "Revenue"], rows: d.best.map((p) => [p.name, Number(p.qty), Number(p.revenue)]) },
      { name: "Least sellers", head: ["Product", "Sold", "Revenue"], rows: d.least.map((p) => [p.name, Number(p.qty), Number(p.revenue)]) },
      { name: "Categories", head: ["Category", "Items sold", "Revenue"], rows: d.categories.map((c) => [c.name, Number(c.qty), Number(c.revenue)]) },
    ];
    if (kind === "excel") await exportExcel(name, sheets);
    else await exportPdf(name, `${ME.store} sales report`, `${d.from} to ${d.to} · amounts in USD · created ${new Date().toLocaleString()}`, sheets);
    toast("Report downloaded");
  },
};
