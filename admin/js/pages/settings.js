/*
 * settings.js - Main Admin only: store details, logo, currency (USD / LBP),
 * shipping fees, payment methods, stock workflow and security settings.
 */
PAGES.settings = {
  async render(el) {
    let s;
    try {
      s = (await api("settings.get")).settings;
    } catch (e) {
      el.innerHTML = emptyHtml(e.message, "alert");
      return;
    }
    el.innerHTML = `
      <div class="pagehead"><div><h1>Settings</h1><p>Only the Main Admin can see and change these.</p></div>
        <button class="btn" id="saveBtn">${icon("check")}Save settings</button></div>
      <div class="grid g2">
        <div class="card form"><h2>Store</h2>
          <label class="field"><span>Store name</span><input type="text" id="sName" value="${esc(s.store_name)}"></label>
          <label class="field"><span>Store description</span><textarea id="sDesc">${esc(s.store_description)}</textarea></label>
          <div class="field"><span>Store logo (empty = the RigLab logo)</span><div id="sLogo"></div></div>
        </div>
        <div class="card form"><h2>Contact information</h2>
          <label class="field"><span>Store email</span><input type="email" id="sEmail" value="${esc(s.store_email)}"></label>
          <label class="field"><span>Store phone number</span><input type="text" id="sPhone" value="${esc(s.store_phone)}"></label>
          <label class="field"><span>Address</span><input type="text" id="sAddr" value="${esc(s.store_address)}"></label>
        </div>
        <div class="card form"><h2>Money</h2>
          <div class="cols"><label class="field"><span>Currency shown</span><select id="sCur"><option value="USD">US dollar (USD)</option><option value="LBP">Lebanese pound (LBP)</option></select></label>
            <label class="field"><span>Exchange rate (LBP for 1 USD)</span><input type="number" id="sRate" min="1" value="${esc(s.lbp_rate)}"></label></div>
          <div class="cols"><label class="field"><span>Shipping fee ($)</span><input type="number" id="sShip" min="0" value="${esc(s.shipping_fee)}"></label>
            <label class="field"><span>Free shipping above ($)</span><input type="number" id="sFree" min="0" value="${esc(s.free_shipping_over)}"></label></div>
          <div class="field"><span>Payment methods offered at checkout</span>
            <div class="grid g2">${Object.entries(PAY_NAMES).map(([k, v]) => `<label class="switch"><input type="checkbox" data-pay="${k}" ${s.payment_methods.includes(k) ? "checked" : ""}><i></i>${v}</label>`).join("")}</div></div>
        </div>
        <div class="card form"><h2>Orders and stock</h2>
          <label class="field"><span>When is stock taken?</span><select id="sStock"><option value="order">As soon as the order is placed</option><option value="confirm">Only when a staff member confirms the order</option></select>
            <small>Cancelled and returned orders always put the stock back.</small></label>
          <label class="field"><span>Low stock alert at (units or less)</span><input type="number" id="sLow" min="0" value="${esc(s.low_stock_level)}"></label>
        </div>
        <div class="card form"><h2>Security</h2>
          <label class="field"><span>Sign out after inactivity (minutes)</span><input type="number" id="sSess" min="5" value="${esc(s.session_minutes)}"></label>
          <label class="field"><span>Minimum password length for staff</span><input type="number" id="sMin" min="6" value="${esc(s.min_password)}"></label>
          <label class="field"><span>Wrong passwords before a 15-minute block</span><input type="number" id="sTries" min="3" value="${esc(s.max_login_attempts)}"></label>
          <p class="mute small" style="margin:0">Passwords are stored as hashes (password_hash). Every dashboard request is checked on the server for the user's role and permissions.</p>
        </div>
        <div class="card form"><h2>Staff and your account</h2>
          <p class="mute" style="margin:0">Manage Co-Admins, Hosts and their permissions, or change your own profile and password.</p>
          <div class="row"><a class="btn ghost" href="#/staff">${icon("staff")}Staff management</a><a class="btn ghost" href="#/profile">${icon("profile")}Admin profile & password</a></div>
        </div>
      </div>`;
    $("#sCur", el).value = s.currency;
    $("#sStock", el).value = s.stock_mode;
    const logo = imagePicker($("#sLogo", el), { images: s.store_logo ? [s.store_logo] : [], max: 1, label: "Add logo" });
    $("#saveBtn", el).onclick = (e) =>
      busy(e.currentTarget, async () => {
        await api("settings.save", {
          settings: {
            store_name: $("#sName", el).value, store_description: $("#sDesc", el).value, store_logo: logo.get()[0] || "",
            store_email: $("#sEmail", el).value, store_phone: $("#sPhone", el).value, store_address: $("#sAddr", el).value,
            currency: $("#sCur", el).value, lbp_rate: $("#sRate", el).value, shipping_fee: $("#sShip", el).value, free_shipping_over: $("#sFree", el).value,
            payment_methods: $$("[data-pay]:checked", el).map((x) => x.dataset.pay),
            stock_mode: $("#sStock", el).value, low_stock_level: $("#sLow", el).value,
            session_minutes: $("#sSess", el).value, min_password: $("#sMin", el).value, max_login_attempts: $("#sTries", el).value,
          },
        });
        Object.assign(ME, { store: $("#sName", el).value, currency: $("#sCur", el).value, lbp_rate: Number($("#sRate", el).value) });
        drawMe();
        toast("Settings saved");
      });
  },
};
