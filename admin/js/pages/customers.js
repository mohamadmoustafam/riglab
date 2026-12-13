/*
 * customers.js - the customers list (search, filter, sort) and each customer's
 * profile: contact details, addresses, order history, total orders and money spent.
 */
PAGES.customers = {
  state: { q: "", status: "", has: "", sort: "newest", page: 1 },

  async render(el, params) {
    const s = this.state;
    el.innerHTML = `
      <div class="pagehead"><div><h1>Customers</h1><p>Everyone who created an account in the shop.</p></div></div>
      <div class="card">
        <div class="filters">
          <input type="search" id="q" placeholder="Name, email or phone" value="${esc(s.q)}">
          <select id="fHas"><option value="">All customers</option><option value="orders">With orders</option><option value="none">Without orders</option></select>
          <select id="fStatus"><option value="">Any status</option><option value="suspended">Suspended</option></select>
          <select id="fSort"><option value="newest">Newest first</option><option value="name">Name A–Z</option><option value="spent">Spent the most</option><option value="orders">Most orders</option></select>
        </div>
        <div id="list"></div>
      </div>`;
    $("#fHas", el).value = s.has;
    $("#fStatus", el).value = s.status;
    $("#fSort", el).value = s.sort;
    const list = $("#list", el);
    const load = () => this.load(list);
    $("#q", el).addEventListener("input", debounce((e) => { s.q = e.target.value; s.page = 1; load(); }));
    [["#fHas", "has"], ["#fStatus", "status"], ["#fSort", "sort"]].forEach(([id, k]) => $(id, el).addEventListener("change", (e) => { s[k] = e.target.value; s.page = 1; load(); }));
    bindTable(list, s, load);
    list.addEventListener("click", (e) => {
      const b = e.target.closest("[data-view]");
      if (b) this.view(b.dataset.view, load);
    });
    await load();
    if (params.id) this.view(params.id, load);
  },

  async load(list) {
    list.innerHTML = loadingHtml(8);
    let r;
    try {
      r = await api("customers.list", this.state);
    } catch (e) {
      list.innerHTML = emptyHtml(e.message, "alert");
      return;
    }
    list.innerHTML =
      tableHtml({
        empty: "No customers found.",
        columns: [
          { key: "name", label: "Customer", render: (c) => `<div class="row"><span class="avatar">${esc(initials(c.name))}</span><span><b>${esc(c.name)}</b><div class="mute small">${esc(c.email)}</div></span></div>` },
          { key: "phone", label: "Phone", render: (c) => esc(c.phone || "—") },
          { key: "orders", label: "Orders", cls: "n", render: (c) => num(c.orders) },
          { key: "spent", label: "Spent", cls: "n", render: (c) => money(c.spent) },
          { key: "d", label: "Registered", render: (c) => fmtDate(c.created_at) },
          { key: "s", label: "Status", render: (c) => (c.status === "active" ? '<span class="badge ok">Active</span>' : '<span class="badge bad">Suspended</span>') },
          { key: "x", label: "", cls: "n", render: (c) => `<button class="btn ghost sm" data-view="${c.id}">${icon("eye")}Profile</button>` },
        ],
        rows: r.rows,
      }) + pagerHtml(r);
  },

  async view(id, reload) {
    let d;
    try {
      d = await api("customers.get", { id });
    } catch (e) {
      return toast(e.message, "error");
    }
    const c = d.customer, edit = can("customers.edit");
    const dis = edit ? "" : "disabled";
    const m = openModal({
      title: "Customer profile",
      size: "wide",
      body: `<div class="row" style="margin-bottom:16px"><span class="avatar big">${esc(initials(c.name))}</span>
          <div class="grow"><h2>${esc(c.name)}</h2><p class="mute" style="margin:4px 0 0">Customer since ${fmtDate(c.created_at)} · last sign-in ${c.last_login ? ago(c.last_login) : "never"}</p></div></div>
        <div class="grid g3" style="margin-bottom:16px">
          <div class="card stat" style="box-shadow:none"><span class="ic">${icon("orders")}</span><div><b>${num(d.orders.length)}</b><span>Total orders</span></div></div>
          <div class="card stat ok" style="box-shadow:none"><span class="ic">${icon("money")}</span><div><b>${money(d.spent)}</b><span>Total spent</span></div></div>
          <div class="card stat" style="box-shadow:none"><span class="ic">${icon("cart")}</span><div><b>${money(d.orders.length ? d.spent / d.orders.length : 0)}</b><span>Average order</span></div></div>
        </div>
        <div class="grid g2">
          <div class="form">
            <h3>Contact information</h3>
            <label class="field"><span>Name</span><input type="text" id="cuName" value="${esc(c.name)}" ${dis}></label>
            <label class="field"><span>Email</span><input type="email" id="cuEmail" value="${esc(c.email)}" ${dis}></label>
            <label class="field"><span>Phone</span><input type="text" id="cuPhone" value="${esc(c.phone)}" ${dis}></label>
            <label class="field"><span>Main address</span><input type="text" id="cuAddr" value="${esc(c.address)}" ${dis}></label>
            <label class="field"><span>Account status</span><select id="cuStatus" ${dis}><option value="active">Active</option><option value="suspended" ${c.status === "suspended" ? "selected" : ""}>Suspended (cannot sign in)</option></select></label>
            ${d.addresses.length ? `<div class="field"><span>Addresses used</span>${d.addresses.map((a) => `<div class="small">• ${esc(a)}</div>`).join("")}</div>` : ""}
            <p class="small" id="cuErr" style="color:var(--bad);margin:0"></p>
          </div>
          <div><h3 style="margin-bottom:10px">Order history</h3>
            ${tableHtml({
              empty: "No orders yet.",
              columns: [
                { key: "no", label: "Order", render: (o) => (can("orders.view") ? `<a href="#/orders?no=${o.no}">#${o.no}</a>` : "#" + o.no) },
                { key: "d", label: "Date", render: (o) => fmtDate(o.created_at) },
                { key: "t", label: "Total", cls: "n", render: (o) => money(o.total) },
                { key: "s", label: "Status", render: (o) => statusBadge(o.status) },
              ],
              rows: d.orders,
            })}</div>
        </div>`,
      footer: `<button class="btn ghost" data-close>Close</button>${edit ? '<button class="btn" id="cuSave">Save changes</button>' : ""}`,
    });
    $$("a[href^='#/orders']", m.el).forEach((a) => a.addEventListener("click", m.close));
    if (edit)
      $("#cuSave", m.el).onclick = () =>
        busy($("#cuSave", m.el), async () => {
          try {
            await api("customers.save", {
              id: c.id, name: $("#cuName", m.el).value, email: $("#cuEmail", m.el).value,
              phone: $("#cuPhone", m.el).value, address: $("#cuAddr", m.el).value, status: $("#cuStatus", m.el).value,
            });
          } catch (e) {
            $("#cuErr", m.el).textContent = e.message;
            return;
          }
          toast("Customer saved");
          m.close();
          reload();
        });
  },
};
