/*
 * notifications.js - the notification center: new orders, cancelled orders, low and
 * out of stock, new customers, staff actions. Mark as read; delete (with permission).
 */
PAGES.notifications = {
  filter: "",

  async render(el) {
    el.innerHTML = `
      <div class="pagehead"><div><h1>Notifications</h1><p>Store events for the whole team. "Read" is remembered for each staff member.</p></div>
        <div class="row"><div class="tabsSeg" id="nf"><button data-f="" aria-pressed="${!this.filter}">All</button><button data-f="unread" aria-pressed="${this.filter === "unread"}">Unread</button></div>
          <button class="btn ghost" id="readAll">${icon("check")}Mark all as read</button><span id="clearWrap"></span></div></div>
      <div class="card"><div id="list">${loadingHtml(6)}</div></div>`;
    const list = $("#list", el);
    const typeIcon = { new_order: "cart", order_cancelled: "out", low_stock: "alert", out_of_stock: "out", new_customer: "customers", staff: "staff" };
    const load = async () => {
      let r;
      try {
        r = await api("notifications.list", { filter: this.filter, limit: 200 });
      } catch (e) {
        list.innerHTML = emptyHtml(e.message, "alert");
        return;
      }
      $("#clearWrap", el).innerHTML = r.canManage && r.rows.length ? `<button class="btn ghost" id="clearAll">${icon("trash")}Delete all</button>` : "";
      list.innerHTML = r.rows.length
        ? `<div class="list">${r.rows.map((n) => `<div style="${n.is_read ? "" : "font-weight:600"}">
            <span class="row" style="flex-wrap:nowrap">${icon(typeIcon[n.type] || "notifications")}<span>${esc(n.message)}<br><span class="mute small" style="font-weight:400">${fmtDate(n.created_at, true)} · ${ago(n.created_at)}</span></span></span>
            <span class="row nowrap">${n.link ? `<a class="btn ghost sm" href="#/${esc(n.link)}" data-open="${n.id}">Open</a>` : ""}
              ${n.is_read ? "" : `<button class="btn ghost sm" data-read="${n.id}">Mark read</button>`}
              ${r.canManage ? `<button class="btn ghost sm" data-del="${n.id}" aria-label="Delete">${icon("trash")}</button>` : ""}</span></div>`).join("")}</div>`
        : emptyHtml(this.filter ? "No unread notifications." : "No notifications yet.", "notifications");
      if ($("#clearAll", el))
        $("#clearAll", el).onclick = async () => {
          if (await confirmBox("Delete every notification for the whole team?")) {
            await api("notifications.delete", { all: true });
            toast("Notifications deleted");
            load();
            refreshBell();
          }
        };
    };
    $("#nf", el).onclick = (e) => {
      const b = e.target.closest("[data-f]");
      if (!b) return;
      this.filter = b.dataset.f;
      $$("#nf button", el).forEach((x) => x.setAttribute("aria-pressed", x === b));
      load();
    };
    $("#readAll", el).onclick = async () => {
      await api("notifications.read", { all: true });
      toast("All marked as read");
      load();
      refreshBell();
    };
    list.addEventListener("click", async (e) => {
      const r = e.target.closest("[data-read],[data-open]");
      if (r) {
        await api("notifications.read", { id: r.dataset.read || r.dataset.open });
        refreshBell();
        if (r.dataset.read) load();
      }
      const d = e.target.closest("[data-del]");
      if (d) {
        await api("notifications.delete", { id: d.dataset.del });
        load();
        refreshBell();
      }
    });
    load();
  },
};
