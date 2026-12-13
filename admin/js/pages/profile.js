/*
 * profile.js - every staff member's own page: name, picture, and password change.
 * (Their role and permissions are shown but can only be changed by the Main Admin.)
 */
PAGES.profile = {
  async render(el) {
    let d;
    try {
      d = await api("profile.get");
    } catch (e) {
      el.innerHTML = emptyHtml(e.message, "alert");
      return;
    }
    const p = d.profile;
    el.innerHTML = `
      <div class="pagehead"><div><h1>My profile</h1><p>${esc(p.role)} · last sign-in ${p.last_login ? fmtDate(p.last_login, true) : "—"}</p></div></div>
      <div class="grid g2">
        <div class="card form"><h2>Profile</h2>
          <label class="field"><span>Full name</span><input type="text" id="pName" value="${esc(p.name)}"></label>
          <label class="field"><span>Email</span><input type="email" value="${esc(p.email)}" disabled></label>
          <label class="field"><span>Username</span><input type="text" value="${esc(p.username || "")}" disabled></label>
          <div class="field"><span>Profile picture</span><div id="pPic"></div></div>
          <button class="btn" id="pSave">Save profile</button>
        </div>
        <div class="card form"><h2>Change password</h2>
          <label class="field"><span>Current password</span><input type="password" id="pw0" autocomplete="current-password"></label>
          <label class="field"><span>New password (at least ${d.min} characters)</span><input type="password" id="pw1" autocomplete="new-password"></label>
          <label class="field"><span>Type the new password again</span><input type="password" id="pw2" autocomplete="new-password"></label>
          <p class="small" id="pwErr" style="color:var(--bad);margin:0"></p>
          <button class="btn" id="pwSave">Change password</button>
          <h2 style="margin-top:10px">My permissions</h2>
          <p class="small mute" style="margin:0">${isOwner() ? "As Main Admin you have every permission." : ME.perms.length ? esc(ME.perms.join(", ")) : "None"}</p>
        </div>
      </div>`;
    const pic = imagePicker($("#pPic", el), { images: p.avatar ? [p.avatar] : [], max: 1, label: "Add photo" });
    $("#pSave", el).onclick = (e) =>
      busy(e.currentTarget, async () => {
        const r = await api("profile.save", { name: $("#pName", el).value, avatar: pic.get()[0] || "" });
        ME.user.name = $("#pName", el).value;
        ME.user.avatar = r.avatar;
        drawMe();
        toast("Profile saved");
      });
    $("#pwSave", el).onclick = (e) =>
      busy(e.currentTarget, async () => {
        $("#pwErr", el).textContent = "";
        if ($("#pw1", el).value !== $("#pw2", el).value) return ($("#pwErr", el).textContent = "The two new passwords are different.");
        try {
          await api("profile.password", { current: $("#pw0", el).value, new: $("#pw1", el).value });
        } catch (err) {
          $("#pwErr", el).textContent = err.message;
          return;
        }
        $$("input[type=password]", el).forEach((i) => (i.value = ""));
        toast("Password changed");
      });
  },
};
