/*
 * inventory.js - stock levels with low / out of stock alerts, quick stock updates
 * (set a quantity or add/remove some, with a reason), and the stock history log.
 */
PAGES.inventory = {
  state: { q: "", level: "", category: "", page: 1 },
  logState: { q: "", page: 1 },

  async render(el, params) {
    const s = this.state;
    if (params.level) s.level = params.level;
    el.innerHTML = `
      <div class="pagehead"><div><h1>Inventory</h1><p>Stock is taken automatically by orders and put back when an order is cancelled or returned.</p></div></div>
      <div class="grid g3" id="counts">${loadingHtml(1)}</div>
      <div class="card" style="margin-top:16px">
        <header><h2>Current stock</h2></header>
        <div class="filters">
          <input type="search" id="q" placeholder="Search by name or SKU" value="${esc(s.q)}">
          <select id="fLevel"><option value="">All stock levels</option><option value="low">Low stock</option><option value="out">Out of stock</option></select>
        </div>
        <div id="list"></div>
      </div>
      <div class="card">
        <header><h2>Stock history</h2><input type="search" id="lq" placeholder="Search the history" style="max-width:260px"></header>
        <div id="log"></div>
      </div>`;
    $("#fLevel", el).value = s.level;
    const list = $("#list", el), log = $("#log", el);
    const load = () => this.load(el);
    const loadLog = () => this.loadLog(log);
    $("#q", el).addEventListener("input", debounce((e) => { s.q = e.target.value; s.page = 1; load(); }));
    $("#fLevel", el).addEventListener("change", (e) => { s.level = e.target.value; s.page = 1; load(); });
    $("#lq", el).addEventListener("input", debounce((e) => { this.logState.q = e.target.value; this.logState.page = 1; loadLog(); }));
    bindTable(list, s, load);
    bindTable(log, this.logState, loadLog);
    list.addEventListener("click", (e) => {
      const b = e.target.closest("[data-upd]");
      if (b) this.update(b.dataset, () => { load(); loadLog(); });
    });
    load();
    loadLog();
  },

  async load(el) {
    const list = $("#list", el);
    list.innerHTML = loadingHtml(8);
    let r;
    try {
      r = await api("inventory.list", this.state);
    } catch (e) {
      list.innerHTML = emptyHtml(e.message, "alert");
      return;
    }
    $("#counts", el).innerHTML = `
      <div class="card stat"><span class="ic">${icon("box")}</span><div><b>${num(r.counts.units)}</b><span>Units in stock</span></div></div>
      <a class="card stat warn" href="#/inventory?level=low"><span class="ic">${icon("alert")}</span><div><b>${num(r.counts.low)}</b><span>Low stock (≤ ${r.low})</span></div></a>
      <a class="card stat bad" href="#/inventory?level=out"><span class="ic">${icon("out")}</span><div><b>${num(r.counts.out)}</b><span>Out of stock</span></div></a>`;
    list.innerHTML =
      tableHtml({
        empty: "No products match.",
        columns: [
          { key: "name", label: "Product", render: (p) => `<b>${esc(p.name)}</b><div class="mute small">${esc(p.sku || "")}</div>` },
          { key: "k", label: "Category", render: (p) => esc(p.k) },
          { key: "stock", label: "Stock", cls: "n", render: (p) => `<span class="badge ${p.stock <= 0 ? "bad" : p.stock <= r.low ? "warn" : "ok"}">${num(p.stock)}</span>` },
          { key: "a", label: "Alert", render: (p) => (p.stock <= 0 ? '<span class="badge bad">Out of stock</span>' : p.stock <= r.low ? '<span class="badge warn">Low stock</span>' : "—") },
          { key: "x", label: "", cls: "n", render: (p) => `<button class="btn ghost sm" data-upd="${esc(p.id)}" data-name="${esc(p.name)}" data-stock="${p.stock}">${icon("edit")}Update stock</button>` },
        ],
        rows: r.rows,
      }) + pagerHtml(r);
  },

  async loadLog(log) {
    log.innerHTML = loadingHtml(5);
    let r;
    try {
      r = await api("inventory.log", this.logState);
    } catch (e) {
      log.innerHTML = emptyHtml(e.message, "alert");
      return;
    }
    log.innerHTML =
      tableHtml({
        empty: "No stock changes yet.",
        columns: [
          { key: "d", label: "When", render: (l) => `${fmtDate(l.created_at, true)}` },
          { key: "product_name", label: "Product" },
          { key: "c", label: "Change", cls: "n", render: (l) => `<b style="color:${l.change_qty < 0 ? "var(--bad)" : "var(--ok)"}">${l.change_qty > 0 ? "+" : ""}${l.change_qty}</b>` },
          { key: "s", label: "Stock", cls: "n", render: (l) => `${l.old_stock} → <b>${l.new_stock}</b>` },
          { key: "reason", label: "Reason" },
          { key: "user_name", label: "By" },
        ],
        rows: r.rows,
      }) + pagerHtml(r);
  },

  update(p, reload) {
    const m = openModal({
      title: "Update stock",
      size: "small",
      body: `<div class="form"><p style="margin:0"><b>${esc(p.name)}</b><br><span class="mute">Now in stock: ${p.stock}</span></p>
        <div class="tabsSeg" id="mode"><button type="button" aria-pressed="true" data-m="set">Set quantity</button><button type="button" aria-pressed="false" data-m="add">Add / remove</button></div>
        <label class="field"><span id="qLabel">New quantity</span><input type="number" id="qty" value="${p.stock}"></label>
        <label class="field"><span>Reason</span><input type="text" id="why" placeholder="e.g. New delivery, damaged, stock count"></label>
        <p class="small" id="uErr" style="color:var(--bad);margin:0"></p></div>`,
      footer: `<button class="btn ghost" data-close>Cancel</button><button class="btn" id="uSave">Save</button>`,
    });
    let mode = "set";
    $("#mode", m.el).onclick = (e) => {
      const b = e.target.closest("[data-m]");
      if (!b) return;
      mode = b.dataset.m;
      $$("#mode button", m.el).forEach((x) => x.setAttribute("aria-pressed", x === b));
      $("#qLabel", m.el).textContent = mode === "set" ? "New quantity" : "Amount to add (use a minus to remove)";
      $("#qty", m.el).value = mode === "set" ? p.stock : 0;
    };
    $("#uSave", m.el).onclick = () =>
      busy($("#uSave", m.el), async () => {
        try {
          await api("inventory.update", { id: p.upd, mode, qty: Number($("#qty", m.el).value), reason: $("#why", m.el).value });
        } catch (e) {
          $("#uErr", m.el).textContent = e.message;
          return;
        }
        toast("Stock updated");
        m.close();
        reload();
      });
  },
};
