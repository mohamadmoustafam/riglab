/*
 * staff.js - Main Admin only. Create Co-Admin and Host accounts, choose exactly
 * which permissions each one has (ON/OFF switches), use permission groups,
 * suspend / activate, reset access, delete, and transfer ownership.
 *
 * Reminder: the switches only send a list to the server. admin/modules/staff.php
 * refuses anyone who is not the Owner, and never stores the Owner-only permissions.
 */
PAGES.staff = {
  data: null,

  async render(el) {
    el.innerHTML = `
      <div class="pagehead"><div><h1>Staff & roles</h1><p>Each person has their own login. Never share the Main Admin password.</p></div>
        <div class="row"><button class="btn ghost" id="grpBtn">${icon("plus")}Permission group</button><button class="btn" id="addBtn">${icon("plus")}Add staff member</button></div></div>
      <div id="out">${loadingHtml(6)}</div>`;
    const load = () => this.load(el);
    $("#addBtn", el).onclick = () => this.edit(null, load);
    $("#grpBtn", el).onclick = () => this.group(null, load);
    load();
  },

  async load(el) {
    const out = $("#out", el);
    try {
      this.data = await api("staff.list");
    } catch (e) {
      out.innerHTML = emptyHtml(e.message, "alert");
      return;
    }
    const d = this.data;
    const label = (k) => (d.permissions.find((p) => p.key === k) || {}).label || k;
    out.innerHTML = `
      <div class="card">${tableHtml({
        columns: [
          { key: "n", label: "Person", render: (u) => `<div class="row" style="flex-wrap:nowrap"><span class="avatar">${u.avatar ? `<img src="${esc(imgUrl(u.avatar))}" alt="">` : esc(initials(u.name))}</span><span><b>${esc(u.name)}</b><div class="mute small">${esc(u.email)} · @${esc(u.username || "—")}</div></span></div>` },
          { key: "r", label: "Role", render: (u) => `<span class="badge ${u.role === "admin" ? "acc" : ""}">${esc(u.roleLabel)}</span>${u.group_id ? `<div class="mute small">${esc((d.groups.find((g) => g.id == u.group_id) || {}).name || "")}</div>` : ""}` },
          { key: "p", label: "Permissions", render: (u) => (u.role === "admin" ? '<span class="mute small">Everything</span>' : `<span class="small">${u.perms.length} of ${d.permissions.filter((p) => !p.ownerOnly).length}</span><div class="mute small" style="max-width:260px">${esc(u.perms.slice(0, 3).map(label).join(", "))}${u.perms.length > 3 ? "…" : ""}</div>`) },
          { key: "s", label: "Status", render: (u) => (u.status === "active" ? '<span class="badge ok">Active</span>' : '<span class="badge bad">Suspended</span>') },
          { key: "l", label: "Last login", render: (u) => (u.last_login ? `${fmtDate(u.last_login, true)}` : '<span class="mute">Never</span>') },
          { key: "c", label: "Created", render: (u) => fmtDate(u.created_at) },
          {
            key: "x", label: "", cls: "n",
            render: (u) => (u.role === "admin" ? '<a class="btn ghost sm" href="#/profile">My profile</a>'
              : `<button class="btn ghost sm" data-edit="${u.id}">${icon("edit")}Edit</button>
                 <button class="btn ghost sm" data-more="${u.id}">More ▾</button>`),
          },
        ],
        rows: d.rows,
      })}</div>
      <div class="card"><header><h2>Permission groups</h2><span class="mute small">Ready-made sets of permissions you can apply when creating a staff member</span></header>
        ${tableHtml({
          empty: "No groups yet.",
          columns: [
            { key: "name", label: "Group", render: (g) => `<b>${esc(g.name)}</b>` },
            { key: "p", label: "Permissions", render: (g) => `<span class="small">${esc(g.perms.map(label).join(", "))}</span>` },
            { key: "x", label: "", cls: "n", render: (g) => `<button class="btn ghost sm" data-gedit="${g.id}">${icon("edit")}Edit</button> <button class="btn ghost sm" data-gdel="${g.id}" aria-label="Delete">${icon("trash")}</button>` },
          ],
          rows: d.groups,
        })}</div>`;

    out.onclick = async (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      const reload = () => this.load(el);
      const u = d.rows.find((x) => x.id == (b.dataset.edit || b.dataset.more));
      if (b.dataset.edit) this.edit(u, reload);
      if (b.dataset.more) this.more(u, reload);
      if (b.dataset.gedit) this.group(d.groups.find((g) => g.id == b.dataset.gedit), reload);
      if (b.dataset.gdel) {
        const g = d.groups.find((x) => x.id == b.dataset.gdel);
        if (await confirmBox(`Delete the group "${g.name}"? Staff keep their current permissions.`))
          await busy(b, async () => {
            await api("staff.group_delete", { id: g.id });
            toast("Group deleted");
            reload();
          });
      }
    };
  },

  // The permission switches. The Owner-only ones are shown but can never be switched on.
  permGrid(selected) {
    return `<div class="permGrid">${this.data.permissions
      .map((p) => `<label class="switch"><input type="checkbox" data-perm="${p.key}" ${selected.includes(p.key) && !p.ownerOnly ? "checked" : ""} ${p.ownerOnly ? "disabled" : ""}><i></i>${esc(p.label)}</label>`)
      .join("")}</div>`;
  },
  readPerms: (el) => $$("[data-perm]:checked", el).map((x) => x.dataset.perm),

  edit(u, reload) {
    const isNew = !u;
    u = u || { id: 0, name: "", email: "", username: "", role: "host", perms: ["dashboard.view", "orders.view"], group_id: null, status: "active", avatar: "" };
    const groups = this.data.groups;
    const m = openModal({
      title: isNew ? "Add staff member" : `Edit ${u.name}`,
      size: "wide",
      body: `<div class="form">
        <div class="cols3"><label class="field"><span>Full name *</span><input type="text" id="sName" value="${esc(u.name)}"></label>
          <label class="field"><span>Email *</span><input type="email" id="sEmail" value="${esc(u.email)}"></label>
          <label class="field"><span>Username *</span><input type="text" id="sUser" value="${esc(u.username || "")}" placeholder="letters, numbers, . _ -"></label></div>
        <div class="cols3"><label class="field"><span>Role</span><select id="sRole"><option value="coadmin">Co-Admin</option><option value="host">Host / Staff</option></select>
            <small>Co-Admin = manager, Host = employee. Both only get the switches you turn on.</small></label>
          <label class="field"><span>Permission group</span><select id="sGroup"><option value="">Custom (no group)</option>${groups.map((g) => `<option value="${g.id}">${esc(g.name)}</option>`).join("")}</select>
            <small>Choosing a group sets the switches below.</small></label>
          <label class="field"><span>Account status</span><select id="sStatus"><option value="active">Active</option><option value="suspended">Suspended</option></select></label></div>
        ${isNew ? `<div class="card" style="box-shadow:none"><div class="tabsSeg" id="pwMode"><button type="button" aria-pressed="true" data-m="invite">Send an invitation link</button><button type="button" aria-pressed="false" data-m="password">Set a password</button></div>
          <div id="pwBox" style="margin-top:12px"><p class="mute small" style="margin:0">A secure one-time link (valid 7 days) is created. Send it to the person; they choose their own password.</p></div></div>` : ""}
        <div class="field"><span>Profile picture</span><div id="sPic"></div></div>
        <div class="field"><span>Permissions</span>${this.permGrid(u.perms)}<small>"Manage Staff" and "Store Settings" always stay with the Main Admin.</small></div>
        <p class="small" id="sErr" style="color:var(--bad);margin:0"></p></div>`,
      footer: `<button class="btn ghost" data-close>Cancel</button><button class="btn" id="sSave">${isNew ? "Create account" : "Save changes"}</button>`,
    });
    const el = m.el;
    $("#sRole", el).value = u.role;
    $("#sGroup", el).value = u.group_id || "";
    $("#sStatus", el).value = u.status;
    const pic = imagePicker($("#sPic", el), { images: u.avatar ? [u.avatar] : [], max: 1, label: "Add photo" });
    $("#sGroup", el).onchange = (e) => {
      const g = groups.find((x) => x.id == e.target.value);
      if (g) $$("[data-perm]", el).forEach((x) => (x.checked = g.perms.includes(x.dataset.perm) && !x.disabled));
    };
    // changing a switch by hand means the account no longer follows the group exactly
    el.addEventListener("change", (e) => e.target.dataset.perm && ($("#sGroup", el).value = ""));
    let pwMode = "invite";
    if (isNew)
      $("#pwMode", el).onclick = (e) => {
        const b = e.target.closest("[data-m]");
        if (!b) return;
        pwMode = b.dataset.m;
        $$("#pwMode button", el).forEach((x) => x.setAttribute("aria-pressed", x === b));
        $("#pwBox", el).innerHTML =
          pwMode === "invite"
            ? '<p class="mute small" style="margin:0">A secure one-time link (valid 7 days) is created. Send it to the person; they choose their own password.</p>'
            : '<label class="field"><span>Password</span><input type="password" id="sPw" autocomplete="new-password"><small>Give it to the person privately. They can change it in their profile.</small></label>';
      };
    $("#sSave", el).onclick = () =>
      busy($("#sSave", el), async () => {
        let r;
        try {
          r = await api("staff.save", {
            id: u.id, name: $("#sName", el).value, email: $("#sEmail", el).value, username: $("#sUser", el).value,
            role: $("#sRole", el).value, group_id: $("#sGroup", el).value, status: $("#sStatus", el).value,
            perms: this.readPerms(el), avatar: pic.get()[0] || "",
            invite: isNew && pwMode === "invite", password: isNew && pwMode === "password" ? $("#sPw", el).value : "",
          });
        } catch (e) {
          $("#sErr", el).textContent = e.message;
          return;
        }
        m.close();
        toast(isNew ? "Staff account created" : "Staff account saved");
        reload();
        if (r.invite) this.showInvite(r.invite);
      });
  },

  // Shows an invitation link with a Copy button
  showInvite(link) {
    const m = openModal({
      title: "Invitation link",
      body: `<p style="margin-top:0">Send this link to the new staff member. It works once and expires in 7 days.</p>
        <div class="row"><input type="text" id="invLink" class="grow" value="${esc(link)}" readonly><button class="btn" id="copyInv">Copy</button></div>`,
    });
    $("#copyInv", m.el).onclick = async () => {
      $("#invLink", m.el).select();
      try {
        await navigator.clipboard.writeText(link);
      } catch (e) {
        document.execCommand("copy");
      }
      toast("Link copied");
    };
  },

  // The "More" menu: suspend / activate, reset access, transfer ownership, delete
  more(u, reload) {
    const m = openModal({
      title: u.name,
      size: "small",
      body: `<div class="grid" style="gap:10px">
        <button class="btn ghost" data-a="status">${u.status === "active" ? "Suspend account" : "Activate account"}</button>
        <button class="btn ghost" data-a="invite">Create a new invitation link</button>
        <button class="btn ghost" data-a="password">Set a new password</button>
        ${u.role === "coadmin" && u.status === "active" ? '<button class="btn ghost" data-a="transfer">Transfer ownership to this Co-Admin</button>' : ""}
        <button class="btn danger" data-a="delete">${icon("trash")}Delete account</button></div>`,
    });
    m.el.onclick = async (e) => {
      const b = e.target.closest("[data-a]");
      if (!b) return;
      const a = b.dataset.a;
      m.close();
      try {
        if (a === "status") {
          const next = u.status === "active" ? "suspended" : "active";
          if (next === "suspended" && !(await confirmBox(`Suspend ${u.name}? They are signed out at once and cannot sign in.`, { okText: "Suspend" }))) return;
          await api("staff.status", { id: u.id, status: next });
          toast(next === "active" ? "Account activated" : "Account suspended");
        }
        if (a === "invite") this.showInvite((await api("staff.reset", { id: u.id, invite: true })).invite);
        if (a === "password") {
          const p = openModal({
            title: `New password for ${u.name}`,
            size: "small",
            body: `<label class="field"><span>New password</span><input type="password" id="np" autocomplete="new-password"></label><p class="small" id="npErr" style="color:var(--bad)"></p>`,
            footer: `<button class="btn ghost" data-close>Cancel</button><button class="btn" id="npSave">Save password</button>`,
          });
          $("#npSave", p.el).onclick = () =>
            busy($("#npSave", p.el), async () => {
              try {
                await api("staff.reset", { id: u.id, password: $("#np", p.el).value });
                p.close();
                toast("Password changed");
              } catch (err) {
                $("#npErr", p.el).textContent = err.message;
              }
            });
          return;
        }
        if (a === "transfer") {
          const p = openModal({
            title: "Transfer ownership",
            size: "small",
            body: `<p style="margin-top:0"><b>${esc(u.name)}</b> becomes the Main Admin with full control. You become a Co-Admin. Only the new owner can give it back.</p>
              <label class="field"><span>Type your password to confirm</span><input type="password" id="tp" autocomplete="current-password"></label><p class="small" id="tpErr" style="color:var(--bad)"></p>`,
            footer: `<button class="btn ghost" data-close>Cancel</button><button class="btn danger" id="tpGo">Transfer ownership</button>`,
          });
          $("#tpGo", p.el).onclick = () =>
            busy($("#tpGo", p.el), async () => {
              try {
                await api("staff.transfer", { id: u.id, password: $("#tp", p.el).value });
                toast("Ownership transferred");
                setTimeout(() => location.reload(), 1000);
              } catch (err) {
                $("#tpErr", p.el).textContent = err.message;
              }
            });
          return;
        }
        if (a === "delete") {
          if (!(await confirmBox(`Delete the account of ${u.name}? Their activity log stays.`))) return;
          await api("staff.delete", { id: u.id });
          toast("Account deleted");
        }
        reload();
      } catch (err) {
        toast(err.message, "error");
      }
    };
  },

  group(g, reload) {
    g = g || { id: 0, name: "", perms: [] };
    const m = openModal({
      title: g.id ? "Edit permission group" : "New permission group",
      size: "wide",
      body: `<div class="form"><label class="field"><span>Group name</span><input type="text" id="gName" value="${esc(g.name)}" placeholder="e.g. Order Manager"></label>
        ${this.permGrid(g.perms)}<p class="small" id="gErr" style="color:var(--bad);margin:0"></p></div>`,
      footer: `<button class="btn ghost" data-close>Cancel</button><button class="btn" id="gSave">Save group</button>`,
    });
    $("#gSave", m.el).onclick = () =>
      busy($("#gSave", m.el), async () => {
        try {
          await api("staff.group_save", { id: g.id, name: $("#gName", m.el).value, perms: this.readPerms(m.el) });
        } catch (e) {
          $("#gErr", m.el).textContent = e.message;
          return;
        }
        m.close();
        toast("Group saved");
        reload();
      });
  },
};
