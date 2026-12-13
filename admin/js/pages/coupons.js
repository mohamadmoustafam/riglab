/*
 * coupons.js - discount codes: create, edit, delete, switch on/off, and see who
 * used each code. Customers type the code at checkout; PHP checks it (db.php checkCoupon).
 */
PAGES.coupons = {
  rows: [],

  async render(el) {
    el.innerHTML = `
      <div class="pagehead"><div><h1>Discounts & coupons</h1><p>Percentage or fixed discounts with a minimum order, an end date and a usage limit.</p></div>
        <button class="btn" id="addBtn">${icon("plus")}New coupon</button></div>
      <div class="card"><div id="list">${loadingHtml(5)}</div></div>`;
    const list = $("#list", el);
    const load = async () => {
      try {
        this.rows = (await api("coupons.list")).rows;
      } catch (e) {
        list.innerHTML = emptyHtml(e.message, "alert");
        return;
      }
      const cls = { Active: "ok", Inactive: "", Expired: "bad", "Used up": "warn" };
      list.innerHTML = tableHtml({
        empty: "No coupons yet. Create one to offer a discount.",
        columns: [
          { key: "code", label: "Code", render: (c) => `<b style="font-family:monospace;font-size:15px">${esc(c.code)}</b>` },
          { key: "v", label: "Discount", render: (c) => (c.type === "percent" ? `${c.value}% off` : `${money(c.value)} off`) },
          { key: "min", label: "Minimum order", render: (c) => (Number(c.min_order) ? money(c.min_order) : "—") },
          { key: "u", label: "Used", render: (c) => `${num(c.used)}${Number(c.max_uses) ? " / " + num(c.max_uses) : ""}` },
          { key: "g", label: "Discount given", cls: "n", render: (c) => money(c.discount_given) },
          { key: "e", label: "Expires", render: (c) => (c.expires ? fmtDate(c.expires) : "Never") },
          { key: "s", label: "Status", render: (c) => `<span class="badge ${cls[c.state]}">${c.state}</span>` },
          {
            key: "x", label: "", cls: "n",
            render: (c) => `<button class="btn ghost sm" data-uses="${c.id}">Usage</button> <button class="btn ghost sm" data-edit="${c.id}">${icon("edit")}Edit</button> <button class="btn ghost sm" data-del="${c.id}" aria-label="Delete">${icon("trash")}</button>`,
          },
        ],
        rows: this.rows,
      });
    };
    $("#addBtn", el).onclick = () => this.edit(null, load);
    list.addEventListener("click", async (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      const c = this.rows.find((x) => x.id == (b.dataset.edit || b.dataset.del || b.dataset.uses));
      if (b.dataset.edit) this.edit(c, load);
      if (b.dataset.uses) this.uses(c);
      if (b.dataset.del && (await confirmBox(`Delete the coupon ${c.code}?`)))
        await busy(b, async () => {
          await api("coupons.delete", { id: c.id });
          toast("Coupon deleted");
          load();
        });
    });
    load();
  },

  edit(c, reload) {
    c = c || { id: 0, code: "", type: "percent", value: 10, min_order: 0, max_uses: 0, expires: "", active: true };
    const m = openModal({
      title: c.id ? "Edit coupon" : "New coupon",
      body: `<div class="form">
        <div class="cols"><label class="field"><span>Code *</span><input type="text" id="kCode" value="${esc(c.code)}" placeholder="e.g. WELCOME10" style="text-transform:uppercase"></label>
          <label class="field"><span>Type</span><select id="kType"><option value="percent">Percentage (%)</option><option value="fixed" ${c.type === "fixed" ? "selected" : ""}>Fixed amount ($)</option></select></label></div>
        <div class="cols"><label class="field"><span>Value *</span><input type="number" id="kVal" min="1" value="${esc(c.value)}"></label>
          <label class="field"><span>Minimum order ($)</span><input type="number" id="kMin" min="0" value="${esc(c.min_order)}"></label></div>
        <div class="cols"><label class="field"><span>Maximum uses</span><input type="number" id="kMax" min="0" value="${esc(c.max_uses)}"><small>0 = unlimited</small></label>
          <label class="field"><span>Expires on</span><input type="date" id="kExp" value="${esc(c.expires || "")}"><small>Empty = never</small></label></div>
        ${sw("kActive", c.active, "Active")}
        <p class="small" id="kErr" style="color:var(--bad);margin:0"></p></div>`,
      footer: `<button class="btn ghost" data-close>Cancel</button><button class="btn" id="kSave">Save coupon</button>`,
    });
    $("#kSave", m.el).onclick = () =>
      busy($("#kSave", m.el), async () => {
        try {
          await api("coupons.save", {
            id: c.id, code: $("#kCode", m.el).value, type: $("#kType", m.el).value, value: $("#kVal", m.el).value,
            min_order: $("#kMin", m.el).value, max_uses: $("#kMax", m.el).value, expires: $("#kExp", m.el).value, active: $("#kActive", m.el).checked,
          });
        } catch (e) {
          $("#kErr", m.el).textContent = e.message;
          return;
        }
        toast("Coupon saved");
        m.close();
        reload();
      });
  },

  async uses(c) {
    const r = await api("coupons.uses", { id: c.id }).catch((e) => toast(e.message, "error"));
    if (!r) return;
    openModal({
      title: `Usage of ${c.code}`,
      body: tableHtml({
        empty: "Nobody used this coupon yet.",
        columns: [
          { key: "order_no", label: "Order", render: (u) => `#${u.order_no}` },
          { key: "name", label: "Customer", render: (u) => esc(u.name || "—") },
          { key: "amount", label: "Discount", cls: "n", render: (u) => money(u.amount) },
          { key: "d", label: "Date", render: (u) => fmtDate(u.created_at, true) },
        ],
        rows: r.rows,
      }),
    });
  },
};
