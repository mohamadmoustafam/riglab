/*
 * activity.js - the activity log (audit trail): who did what, on which item,
 * the value before and after, when, and with which role. Filter by person, role, date.
 */
PAGES.activity = {
  state: { q: "", user: "", role: "", from: "", to: "", page: 1 },

  async render(el) {
    const s = this.state;
    el.innerHTML = `
      <div class="pagehead"><div><h1>Activity log</h1><p>Every action of the Main Admin, Co-Admins and Hosts is recorded here and cannot be edited.</p></div></div>
      <div class="card">
        <div class="filters">
          <input type="search" id="q" placeholder="Search actions or items" value="${esc(s.q)}">
          <select id="fUser"><option value="">Everyone</option></select>
          <select id="fRole"><option value="">All roles</option><option value="admin">Main Admin</option><option value="coadmin">Co-Admin</option><option value="host">Host</option></select>
          <label class="row small mute">From <input type="date" id="fFrom" value="${esc(s.from)}"></label>
          <label class="row small mute">To <input type="date" id="fTo" value="${esc(s.to)}"></label>
        </div>
        <div id="list"></div>
      </div>`;
    $("#fRole", el).value = s.role;
    const list = $("#list", el);
    const roles = { admin: "Main Admin", coadmin: "Co-Admin", host: "Host", customer: "Customer" };
    // old -> new values: JSON objects are shown field by field
    const val = (v) => {
      if (v === null || v === "" || v === undefined) return "";
      try {
        const o = JSON.parse(v);
        if (o && typeof o === "object") return Object.entries(o).map(([k, x]) => `${k}: ${Array.isArray(x) ? x.join(", ") || "none" : x}`).join(" · ");
      } catch (e) {}
      return v;
    };
    const load = async () => {
      list.innerHTML = loadingHtml(8);
      let r;
      try {
        r = await api("activity.list", s);
      } catch (e) {
        list.innerHTML = emptyHtml(e.message, "alert");
        return;
      }
      const sel = $("#fUser", el);
      if (sel.options.length === 1) sel.innerHTML += r.users.map((u) => `<option value="${u.id}">${esc(u.name)} (${roles[u.role]})</option>`).join("");
      sel.value = s.user;
      list.innerHTML =
        tableHtml({
          empty: "No activity found.",
          columns: [
            { key: "d", label: "Date and time", render: (a) => `<span class="nowrap">${fmtDate(a.created_at, true)}</span>` },
            { key: "u", label: "Who", render: (a) => `<b>${esc(a.user_name)}</b><div><span class="badge ${a.role === "admin" ? "acc" : ""}">${roles[a.role] || a.role || "System"}</span></div>` },
            { key: "action", label: "Action", render: (a) => esc(a.action) },
            { key: "item", label: "Item", render: (a) => esc(a.item) },
            {
              key: "c", label: "Previous → new value",
              render: (a) => (a.old_value || a.new_value ? `<div class="diff">${a.old_value ? `<del>${esc(val(a.old_value))}</del>` : ""}${a.old_value && a.new_value ? "<br>→ " : ""}${a.new_value ? `<ins>${esc(val(a.new_value))}</ins>` : ""}</div>` : '<span class="mute">—</span>'),
            },
          ],
          rows: r.rows,
        }) + pagerHtml(r);
    };
    $("#q", el).addEventListener("input", debounce((e) => { s.q = e.target.value; s.page = 1; load(); }));
    [["#fUser", "user"], ["#fRole", "role"], ["#fFrom", "from"], ["#fTo", "to"]].forEach(([id, k]) => $(id, el).addEventListener("change", (e) => { s[k] = e.target.value; s.page = 1; load(); }));
    bindTable(list, s, load);
    load();
  },
};
