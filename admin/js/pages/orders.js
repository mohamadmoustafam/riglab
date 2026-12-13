/*
 * orders.js - all orders with search and filters (date, status, payment),
 * the order details window (customer, products, money, status, notes),
 * and the "New order" form for orders taken by phone or in the shop.
 */
PAGES.orders = {
  state: { q: "", status: "", from: "", to: "", paid: "", sort: "newest", page: 1 },
  statuses: ["Pending", "Confirmed", "Processing", "Shipped", "Delivered", "Cancelled", "Returned"],

  async render(el, params) {
    const s = this.state;
    if (params.status) s.status = params.status;
    el.innerHTML = `
      <div class="pagehead"><div><h1>Orders</h1><p>Follow every order from Pending to Delivered.</p></div>
        ${can("orders.create") ? `<button class="btn" id="newBtn">${icon("plus")}New order</button>` : ""}</div>
      <div class="card">
        <div class="filters">
          <input type="search" id="q" placeholder="Order number, customer, phone or email" value="${esc(s.q)}">
          <select id="fStatus"><option value="">All statuses</option>${this.statuses.map((x) => `<option ${x === s.status ? "selected" : ""}>${x}</option>`).join("")}</select>
          <select id="fPaid"><option value="">Paid and unpaid</option><option value="yes">Paid</option><option value="no">Unpaid</option></select>
          <label class="row small mute">From <input type="date" id="fFrom" value="${esc(s.from)}"></label>
          <label class="row small mute">To <input type="date" id="fTo" value="${esc(s.to)}"></label>
          <select id="fSort"><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="total">Highest total</option></select>
        </div>
        <div id="list"></div>
      </div>`;
    $("#fPaid", el).value = s.paid;
    $("#fSort", el).value = s.sort;
    const list = $("#list", el);
    const load = () => this.load(list);
    $("#q", el).addEventListener("input", debounce((e) => { s.q = e.target.value; s.page = 1; load(); }));
    [["#fStatus", "status"], ["#fPaid", "paid"], ["#fFrom", "from"], ["#fTo", "to"], ["#fSort", "sort"]].forEach(([id, k]) =>
      $(id, el).addEventListener("change", (e) => { s[k] = e.target.value; s.page = 1; load(); }));
    bindTable(list, s, load);
    list.addEventListener("click", (e) => {
      const b = e.target.closest("[data-view]");
      if (b) this.view(b.dataset.view, load);
    });
    if ($("#newBtn", el)) $("#newBtn", el).onclick = () => this.create(load);
    await load();
    if (params.no) this.view(params.no, load);
    if (params.new && can("orders.create")) this.create(load);
  },

  async load(list) {
    list.innerHTML = loadingHtml(8);
    let r;
    try {
      r = await api("orders.list", this.state);
    } catch (e) {
      list.innerHTML = emptyHtml(e.message, "alert");
      return;
    }
    list.innerHTML =
      tableHtml({
        empty: "No orders match these filters.",
        columns: [
          { key: "no", label: "Order", render: (o) => `<b>#${o.no}</b>${o.created_by ? '<div class="mute small">by staff</div>' : ""}` },
          { key: "name", label: "Customer", render: (o) => `${esc(o.name)}<div class="mute small">${esc(o.phone)}</div>` },
          { key: "d", label: "Date", render: (o) => `${fmtDate(o.created_at)}<div class="mute small">${ago(o.created_at)}</div>` },
          { key: "pay", label: "Payment", render: (o) => `${esc(PAY_NAMES[o.pay] || o.pay)}<div>${o.paid ? '<span class="badge ok">Paid</span>' : '<span class="badge">Unpaid</span>'}</div>` },
          { key: "total", label: "Total", cls: "n", render: (o) => `<b>${money(o.total)}</b>${o.coupon ? `<div class="mute small">${esc(o.coupon)}</div>` : ""}` },
          { key: "status", label: "Status", render: (o) => statusBadge(o.status) },
          { key: "x", label: "", cls: "n", render: (o) => `<button class="btn ghost sm" data-view="${o.no}">${icon("eye")}View</button>` },
        ],
        rows: r.rows,
      }) + pagerHtml(r);
  },

  // The order details window
  async view(no, reload) {
    let d;
    try {
      d = await api("orders.get", { no });
    } catch (e) {
      return toast(e.message, "error");
    }
    const o = d.order;
    const step = this.statuses.indexOf(o.status);
    const flow = ["Pending", "Confirmed", "Processing", "Shipped", "Delivered"];
    const canEdit = can("orders.edit"), canCancel = can("orders.cancel");
    // statuses this user may choose: Cancelled needs "Cancel Orders", the others "Edit Orders"
    const options = this.statuses.filter((x) => x === o.status || (x === "Cancelled" ? canCancel : canEdit));
    const m = openModal({
      title: `Order #${o.no}`,
      size: "wide",
      body: `
        <div class="timeline" style="margin-bottom:16px">${flow.map((x, i) => `<span class="${i <= step && step < 5 ? "done" : ""}">${x}</span>`).join("")}
          ${step >= 5 ? statusBadge(o.status) : ""}</div>
        <div class="grid g2">
          <div class="card" style="box-shadow:none"><h3>Customer</h3><dl class="kv" style="margin-top:10px">
            <dt>Name</dt><dd>${esc(o.name)}</dd><dt>Phone</dt><dd><a href="tel:${esc(o.phone)}">${esc(o.phone)}</a></dd>
            <dt>Email</dt><dd>${esc(o.email || "—")}</dd><dt>Shipping address</dt><dd>${esc(o.addr)}</dd>
            ${o.user_id && d.order.canSeeCustomer ? `<dt>Account</dt><dd><a href="#/customers?id=${o.user_id}">Open customer profile</a></dd>` : ""}
            ${o.created_by ? `<dt>Created by</dt><dd>${esc(o.created_by)}</dd>` : ""}</dl></div>
          <div class="card" style="box-shadow:none"><h3>Payment</h3><dl class="kv" style="margin-top:10px">
            <dt>Order date</dt><dd>${fmtDate(o.created_at, true)}</dd>
            <dt>Method</dt><dd>${esc(PAY_NAMES[o.pay] || o.pay)}${o.card_last4 ? ` · ${esc(o.brand)} ···· ${esc(o.card_last4)}` : ""}</dd>
            <dt>Paid</dt><dd>${canEdit ? sw("oPaid", Number(o.paid), Number(o.paid) ? "Paid" : "Unpaid") : Number(o.paid) ? "Paid" : "Unpaid"}</dd>
            <dt>Assembly</dt><dd>${Number(o.assembly) ? "Assemble and test" : "No"}</dd></dl></div>
        </div>
        <div class="card" style="box-shadow:none;margin-top:16px"><h3>Ordered products</h3>
          ${tableHtml({
            columns: [
              { key: "label", label: "Item", render: (l) => esc(l.label) },
              { key: "q", label: "Qty", cls: "n", render: (l) => num(l.q) },
              { key: "p", label: "Price", cls: "n", render: (l) => money(l.price) },
              { key: "t", label: "Total", cls: "n", render: (l) => money(l.price * l.q) },
            ],
            rows: o.lines,
            empty: "No items",
          })}
          ${o.products.length > o.lines.length ? `<details style="margin-top:10px"><summary class="small mute">Each part separately (${o.products.length})</summary>
            ${tableHtml({ columns: [{ key: "name", label: "Part" }, { key: "qty", label: "Qty", cls: "n" }, { key: "u", label: "Unit price", cls: "n", render: (p) => money(p.unit_price) }], rows: o.products })}</details>` : ""}
          <dl class="kv" style="margin:14px 0 0 auto;max-width:320px">
            <dt>Subtotal</dt><dd class="right">${money(o.subtotal || o.total)}</dd>
            <dt>Shipping</dt><dd class="right">${Number(o.shipping) ? money(o.shipping) : "Free"}</dd>
            ${Number(o.discount) ? `<dt>Discount</dt><dd class="right">− ${money(o.discount)} ${o.coupon ? `(${esc(o.coupon)})` : ""}</dd>` : ""}
            <dt><b>Total</b></dt><dd class="right"><b>${money(o.total)}</b></dd>
            ${Number(o.refunded) ? `<dt>Refunded</dt><dd class="right" style="color:var(--bad)">${money(o.refunded)}</dd>` : ""}</dl>
        </div>
        <div class="grid g2" style="margin-top:16px">
          <label class="field"><span>Status</span><select id="oStatus" ${options.length > 1 ? "" : "disabled"}>${options.map((x) => `<option ${x === o.status ? "selected" : ""}>${x}</option>`).join("")}</select>
            <small>Cancelling or returning puts the products back in stock.</small></label>
          <label class="field"><span>Order notes</span><textarea id="oNotes" ${canEdit ? "" : "disabled"} placeholder="Notes for the team">${esc(o.notes || "")}</textarea></label>
        </div>`,
      footer: `${can("orders.delete") ? `<button class="btn danger" id="oDel" style="margin-right:auto">${icon("trash")}Delete</button>` : ""}
        <button class="btn ghost" data-close>Close</button>${canEdit || canCancel ? '<button class="btn" id="oSave">Save changes</button>' : ""}`,
    });
    const el = m.el;
    if ($("#oPaid", el))
      $("#oPaid", el).onchange = async (e) => {
        try {
          await api("orders.paid", { no: o.no, paid: e.target.checked });
          e.target.parentElement.lastChild.textContent = e.target.checked ? "Paid" : "Unpaid";
          toast("Payment status saved");
          reload();
        } catch (err) {
          e.target.checked = !e.target.checked;
          toast(err.message, "error");
        }
      };
    if ($("#oSave", el))
      $("#oSave", el).onclick = () =>
        busy($("#oSave", el), async () => {
          const st = $("#oStatus", el).value;
          if (st !== o.status) {
            if ((st === "Cancelled" || st === "Returned") && !(await confirmBox(`Mark order #${o.no} as ${st}? The products go back in stock.`, { okText: st === "Cancelled" ? "Cancel order" : "Mark returned" }))) return;
            await api("orders.status", { no: o.no, status: st });
          }
          if (canEdit && $("#oNotes", el).value !== (o.notes || "")) await api("orders.notes", { no: o.no, notes: $("#oNotes", el).value });
          toast("Order saved");
          m.close();
          reload();
        });
    if ($("#oDel", el))
      $("#oDel", el).onclick = async () => {
        if (!(await confirmBox(`Delete order #${o.no} for ${o.name}? This cannot be undone.`))) return;
        await busy($("#oDel", el), async () => {
          await api("orders.delete", { no: o.no });
          toast("Order deleted");
          m.close();
          reload();
        });
      };
  },

  // New order for a customer
  async create(reload) {
    let products = [];
    try {
      products = (await api("products.list", { per: 100, status: "active", sort: "category" })).rows.filter((p) => p.stock > 0);
    } catch (e) {
      // without "View products" the staff member can still not pick products
      return toast("You also need the View Products permission to create orders.", "error");
    }
    const lines = []; // [{id, qty}]
    const m = openModal({
      title: "New order",
      size: "wide",
      body: `<div class="form">
        <div class="cols3"><label class="field"><span>Customer name *</span><input type="text" id="nName"></label>
          <label class="field"><span>Phone *</span><input type="text" id="nPhone" placeholder="03 123 456"></label>
          <label class="field"><span>Shipping address *</span><input type="text" id="nAddr"></label></div>
        <div class="row"><select id="nProd" class="grow">${products.map((p) => `<option value="${esc(p.id)}">${esc(p.name)} · ${money(p.sale_price || p.price)} (${p.stock} left)</option>`).join("")}</select>
          <input type="number" id="nQty" min="1" value="1" style="width:90px"><button class="btn ghost" id="nAdd" type="button">${icon("plus")}Add</button></div>
        <div id="nLines"></div>
        <div class="cols3"><label class="field"><span>Payment method</span><select id="nPay">${Object.entries(PAY_NAMES).map(([k, v]) => `<option value="${k}" ${k === "cod" ? "selected" : ""}>${v}</option>`).join("")}</select></label>
          <label class="field"><span>Status</span><select id="nStatus">${["Pending", "Confirmed", "Processing"].map((x) => `<option>${x}</option>`).join("")}</select></label>
          <label class="field"><span>Coupon code</span><input type="text" id="nCoupon" placeholder="Optional"></label></div>
        ${sw("nPaid", false, "The customer already paid")}
        <label class="field"><span>Order notes</span><textarea id="nNotes"></textarea></label>
        <p class="small" id="nErr" style="color:var(--bad);margin:0"></p></div>`,
      footer: `<button class="btn ghost" data-close>Cancel</button><button class="btn" id="nSave">Create order</button>`,
    });
    const el = m.el;
    const draw = () => {
      let sum = 0;
      $("#nLines", el).innerHTML = lines.length
        ? tableHtml({
            columns: [
              { key: "n", label: "Product", render: (l) => esc(products.find((p) => p.id === l.id).name) },
              { key: "q", label: "Qty", cls: "n", render: (l) => l.qty },
              { key: "t", label: "Total", cls: "n", render: (l) => { const p = products.find((x) => x.id === l.id); const t = (p.sale_price || p.price) * l.qty; sum += t; return money(t); } },
              { key: "x", label: "", cls: "n", render: (l, i) => `<button class="link danger" data-rm="${l.id}">Remove</button>` },
            ],
            rows: lines,
          }) + `<p class="right"><b>Subtotal ${money(sum)}</b> <span class="mute small">(delivery and coupon are added by the server)</span></p>`
        : '<p class="mute small">No products yet.</p>';
    };
    draw();
    $("#nAdd", el).onclick = () => {
      const id = $("#nProd", el).value, qty = Math.max(1, Number($("#nQty", el).value) || 1);
      if (!id) return;
      const l = lines.find((x) => x.id === id);
      if (l) l.qty += qty;
      else lines.push({ id, qty });
      draw();
    };
    $("#nLines", el).onclick = (e) => {
      const b = e.target.closest("[data-rm]");
      if (b) {
        lines.splice(lines.findIndex((l) => l.id === b.dataset.rm), 1);
        draw();
      }
    };
    $("#nSave", el).onclick = () =>
      busy($("#nSave", el), async () => {
        try {
          const r = await api("orders.create", {
            name: $("#nName", el).value, phone: $("#nPhone", el).value, addr: $("#nAddr", el).value, lines,
            pay: $("#nPay", el).value, status: $("#nStatus", el).value, coupon: $("#nCoupon", el).value,
            paid: $("#nPaid", el).checked, notes: $("#nNotes", el).value,
          });
          toast(`Order #${r.no} created`);
          m.close();
          reload();
        } catch (e) {
          $("#nErr", el).textContent = e.message;
        }
      });
  },
};
