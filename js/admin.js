/*
 * admin.js - the admin dashboard (#admin). Only for the admin account.
 *
 * Sections of the page (top to bottom):
 *   1. numbers: revenue, orders, average order, low stock
 *   2. sales chart for the last 14 days (an SVG bar chart drawn by hand)
 *   3. orders table: change status, mark paid / unpaid
 *   4. "New customer order": the admin orders for a customer (phone / WhatsApp / shop)
 *   5. "Add a product to the shop": name, category, description, price, quantity, photo
 *   6. inventory: change any price or stock, delete products he added
 *
 * Every change is saved in the browser, and also sent to PHP when on XAMPP (SRV.on).
 */

// renderAdmin(): draws the dashboard (or an "Admin only" message for anyone else)
function renderAdmin() {
  if (!user || !user.admin) {
    $("#adview").innerHTML =
      `<div class="auth" style="text-align:center;margin:0 auto"><h1>Admin only</h1><p class="mute">Sign in with an admin account to manage orders, stock and prices.</p><a class="cta" href="#login" id="adl" style="margin-top:16px">Sign in as admin</a></div>`;
    $("#adl").onclick = () => {
      back = "admin";
    };
    return;
  }
  // rev = total of all orders, pend = orders still Pending, low = products with 3 or fewer left
  const rev = orders.reduce((s, o) => s + o.total, 0),
    pend = orders.filter((o) => o.status === "Pending").length,
    low = ITEMS.filter((o) => o.stock <= 3);
  // dsum = total of the customer order being prepared (draft)
  const dsum = draft.reduce((s, c) => s + lineInfo(c).price * c.q, 0);
  // the whole dashboard HTML (each section is one template string below)
  $("#adview").innerHTML =
    `<div class="rowhead"><div><h1>Admin dashboard</h1><p>${pend} orders waiting to ship · ${low.length} parts running low</p></div><div class="btns"><button class="ghost" id="expData" title="Download store.json with the products, prices, stock and settings, to upload to the data folder on GitHub">Save data file</button><a class="cta" href="#neworder" id="jumpNew">+ New customer order</a></div></div>
 <div class="kpis">${[
   ["Revenue", $$(rev)],
   ["Orders", orders.length],
   ["Average order", $$(orders.length ? rev / orders.length : 0)],
   ["Low stock", low.length],
 ]
   .map(
     (k, i) =>
       `<div class="kpi" style="animation-delay:${i * 70}ms"><span>${k[0]}</span><b>${k[1]}</b></div>`,
   )
   .join("")}</div>
 <div class="agrid"><div class="box"><h3>Sales, last 14 days</h3><p>Daily revenue from orders</p><div class="fig" id="chart"><svg></svg></div></div>
  <div class="box"><h3>Orders</h3><p>Change a status to update the customer's account</p><div style="max-height:330px;overflow:auto"><table class="t"><tr><th>#</th><th>Customer</th><th class="n">Total</th><th>Paid</th><th>Status</th></tr>
   ${orders.map((o, i) => `<tr><td>${o.no}</td><td>${esc(o.name)}<br><small class="mute">${esc(o.phone || "")} · ${payName(o.pay)}</small></td><td class="n">${$$(o.total)}</td><td><label class="pill ${o.paid ? "on" : ""}"><input type="checkbox" data-paid="${i}" ${o.paid ? "checked" : ""} aria-label="Order ${o.no} paid">${o.paid ? "Paid" : "Unpaid"}</label></td><td><select class="ss" data-o="${i}" aria-label="Status of order ${o.no}">${["Pending", "Shipped", "Delivered", "Cancelled"].map((s) => `<option ${s === o.status ? "selected" : ""}>${s}</option>`).join("")}</select></td></tr>`).join("")}</table></div></div></div>
 ${
   SRV.cloud && SITE.accounts && SITE.accounts.length
     ? `<div class="box" style="margin-top:16px"><h3>Accounts</h3><p>Everyone who signed up. New accounts appear here by themselves (live).</p><div style="max-height:300px;overflow:auto"><table class="t"><tr><th>Name</th><th>Email</th><th>Role</th><th>Phone</th><th>Joined</th></tr>${SITE.accounts
         .map(
           (a) =>
             `<tr><td>${esc(a.name || "—")}</td><td>${esc(a.email)}</td><td>${a.role === "customer" ? "Customer" : a.role === "admin" ? "<b>Main Admin</b>" : esc(a.role)}</td><td>${esc(a.phone || "")}</td><td>${esc(String(a.created_at).slice(0, 10))}</td></tr>`,
         )
         .join("")}</table></div></div>`
     : ""
 }
 <div class="box" style="margin-top:16px" id="neworderBox"><h3>New customer order</h3><p>For orders taken by phone, WhatsApp or in the shop</p>
  <form class="f" id="nof" novalidate><div class="nform">
   <div class="field"><label for="nn">Customer name</label><input id="nn" autocomplete="off"></div>
   <div class="field"><label for="np">Phone</label><input id="np" type="tel" autocomplete="off" placeholder="03 123 456"></div>
   <div class="field"><label for="na">Delivery address</label><input id="na" autocomplete="off" placeholder="Street, building, area"></div>
   <div class="full addl"><div class="field"><label for="ni">Add item</label><select id="ni"><optgroup label="Ready builds">${BUILDS.map((b, i) => `<option value="b${i}">${esc(b.name)} build · ${$$(total(b.parts))}</option>`).join("")}</optgroup>${ORDER.map((k) => `<optgroup label="${PLUR[k]}">${P[k].map((o) => `<option value="p${o.id}" ${o.stock <= 0 ? "disabled" : ""}>${esc(o.name)} · ${$$(o.price)}${o.stock <= 0 ? " (out)" : ""}</option>`).join("")}</optgroup>`).join("")}${
     ITEMS.some((o) => o.custom)
       ? `<optgroup label="Added by admin">${ITEMS.filter((o) => o.custom)
           .map(
             (o) =>
               `<option value="p${o.id}" ${o.stock <= 0 ? "disabled" : ""}>${esc(o.name)} · ${$$(o.price)}</option>`,
           )
           .join("")}</optgroup>`
       : ""
   }</select></div>
    <div class="field"><label for="nq">Qty</label><input id="nq" type="number" min="1" value="1"></div><button type="button" class="ghost" id="nadd">Add item</button></div>
   <div class="full">${
     draft.length
       ? `<table class="t">${draft
           .map((c, i) => {
             const L = lineInfo(c);
             return `<tr><td>${esc(c.type === "build" ? (c.name === "Custom" ? "Custom build · " + L.sub : c.name + " build") : L.name)}</td><td class="n">× ${c.q}</td><td class="n">${$$(L.price * c.q)}</td><td class="n"><button type="button" class="link" data-dr="${i}">Remove</button></td></tr>`;
           })
           .join(
             "",
           )}<tr><th>Total</th><td></td><th class="n">${$$(dsum + (dsum >= 1000 ? 0 : 15))}</th><td class="mute">incl. delivery</td></tr></table>`
       : '<p class="mute" style="margin:0">No items yet.</p>'
   }</div>
   <div class="full"><b>Payment method</b>${payHtml("cod")}</div>
   <div class="field"><label for="ns">Status</label><select id="ns"><option>Pending</option><option>Shipped</option><option>Delivered</option></select></div>
   <label class="paidchk"><input type="checkbox" id="npaid"> <span><b>Paid</b><small>The customer already paid</small></span></label>
  </div><p class="err" id="nerr"></p><button class="cta">Create order</button></form></div>
 <div class="box" style="margin-top:16px" id="newProdBox"><h3>Add a product to the shop</h3><p>New products show in the shop right away. The 3D builder keeps using its tested parts.</p>
  <form class="f" id="npf" novalidate><div class="nform">
   <div class="field"><label for="pn">Product name</label><input id="pn" autocomplete="off" placeholder="e.g. Logitech G Pro X Superlight 2"></div>
   <div class="field"><label for="pk">Category</label><select id="pk">${[...ORDER, "acc"].map((k) => `<option value="${k}" ${k === "acc" ? "selected" : ""}>${LABEL[k]}</option>`).join("")}</select></div>
   <div class="field full"><label for="psd">Short description</label><input id="psd" autocomplete="off" placeholder="Key specs, e.g. Wireless · 60 g · 2.4 GHz"></div>
   <div class="field"><label for="ppr">Price ($)</label><input id="ppr" type="number" min="1" step="1" placeholder="99"></div>
   <div class="field"><label for="pst">Quantity in stock</label><input id="pst" type="number" min="0" step="1" placeholder="10"></div>
   <div class="full"><b>Photo</b><div class="seg2" id="imgMode"><button type="button" aria-pressed="true" data-im="up">Upload</button><button type="button" aria-pressed="false" data-im="url">Image link</button></div>
    <div class="imgrow"><div class="imgprev" id="imgPrev">${glyph("acc")}</div><div style="flex:1">
     <label class="drop" id="dropZ"><input type="file" id="pfile" accept="image/*" hidden><b>Choose a photo</b><small>or drop it here · JPG, PNG or WebP</small></label>
     <div class="field" id="urlF" hidden><label for="purl">Image link</label><input id="purl" type="url" placeholder="https://…/photo.jpg" autocomplete="off"><small class="mute">If the link doesn't show a preview, the site blocks it: upload the photo instead.</small></div></div></div></div>
  </div><p class="err" id="perr"></p><button class="cta">Add to shop</button></form></div>
 <div class="box" style="margin-top:16px"><h3>Inventory</h3><p>Rows in orange have 3 or fewer left</p><div class="scroll"><table class="t"><tr><th></th><th>Part</th><th>Category</th><th class="n">Price</th><th class="n">Stock</th></tr>
  ${ITEMS.map(
    (
      o,
    ) => `<tr class="${o.stock <= 3 ? "lowr" : ""}"><td style="width:64px"><span class="ph" style="display:block;width:56px;height:40px;border-radius:8px;background:var(--panel)">${pic(o)}</span></td><td>${esc(o.name)}</td><td class="mute">${LABEL[o.k]}</td><td class="n">$<input class="pi" type="number" min="1" value="${o.price}" data-pr="${o.id}" aria-label="Price of ${esc(o.name)}"></td>
   <td><div class="stk"><button data-sm="${o.id}" aria-label="Less stock">−</button><b>${o.stock}</b><button data-sp="${o.id}" aria-label="More stock">+</button></div>${o.custom ? `<button class="link" data-del="${o.id}" style="margin-top:4px">Delete</button>` : ""}</td></tr>`,
  ).join("")}</table></div></div>
 <p class="note">Sample orders and stock for the demo; changes are kept in this browser.</p>`;
  $a("#adview .ph img,#adview .ph svg").forEach((i) => {
    i.style.width = "100%";
    i.style.height = "100%";
    i.style.objectFit = "contain";
  });
  /*
   * THE CHART: days = the last 14 dates, vals = money taken on each day (cancelled orders
   * not counted), mx = the best day (the tallest bar). Each bar height = value / mx.
   */
  const s = $("#chart svg"),
    days = [...Array(14)].map((_, i) => today(13 - i)),
    vals = days.map((d) =>
      orders
        .filter((o) => o.date === d && o.status !== "Cancelled")
        .reduce((a, o) => a + o.total, 0),
    ),
    mx = Math.max(...vals, 1);
  // draw(): builds the bars as SVG <rect>s; called again when the chart changes size
  const draw = () => {
    const W = s.clientWidth,
      H = s.clientHeight;
    if (!W) return;
    const pb = 24,
      bw = W / 14;
    s.innerHTML =
      vals
        .map((v, i) => {
          const h = ((H - pb - 18) * v) / mx;
          return (
            `<rect style="animation-delay:${i * 40}ms" x="${i * bw + bw * 0.18}" y="${H - pb - h}" width="${bw * 0.64}" height="${Math.max(h, 1)}" rx="4" fill="${v ? "var(--acc)" : "var(--line)"}"><title>${days[i]}: ${$$(v)}</title></rect>` +
            (i % (W < 520 ? 4 : 2) === 0
              ? `<text x="${i * bw + bw / 2}" y="${H - 6}" font-size="11" text-anchor="middle" fill="var(--mute)">${days[i].slice(5)}</text>`
              : "")
          );
        })
        .join("") +
      `<text x="0" y="12" font-size="11" fill="var(--mute)">Best day ${$$(mx)}</text>`;
  };
  // ResizeObserver = "call draw() whenever this element changes size"
  if (window.chartRO) window.chartRO.disconnect();
  window.chartRO = new ResizeObserver(draw);
  window.chartRO.observe(s);
  /*
   * ADD A PRODUCT. nimg = the photo for the new product: either the picture uploaded
   * from the computer (as a data URL), or an image link (https://...).
   */
  let nimg = "";
  const prev = $("#imgPrev"),
    showPrev = (src) => {
      prev.innerHTML = src ? `<img src="${esc(src)}" alt="Preview">` : glyph($("#pk").value);
      if (src) {
        const im = prev.querySelector("img");
        im.onerror = () => {
          prev.innerHTML = glyph($("#pk").value) + '<small class="bad">Blocked</small>';
        };
      }
    };
  // switch between "Upload" and "Image link"
  $("#imgMode").onclick = (e) => {
    const b = e.target.closest("[data-im]");
    if (!b) return;
    $a("#imgMode button").forEach((x) => x.setAttribute("aria-pressed", x === b));
    const url = b.dataset.im === "url";
    $("#urlF").hidden = !url;
    $("#dropZ").hidden = url;
    nimg = "";
    showPrev("");
  };
  /*
   * readFile(file): reads the chosen picture, shrinks it to max 600 px on a white
   * background (canvas), and keeps it as a JPEG data URL - small enough to save.
   */
  const readFile = (f) => {
    if (!f || !f.type.startsWith("image/")) {
      $("#perr").textContent = "Choose an image file.";
      return;
    }
    const fr = new FileReader();
    fr.onload = () => {
      const im = new Image();
      im.onload = () => {
        const k = Math.min(1, 600 / Math.max(im.width, im.height)),
          c = document.createElement("canvas");
        c.width = Math.round(im.width * k);
        c.height = Math.round(im.height * k);
        const x = c.getContext("2d");
        x.fillStyle = "#fff";
        x.fillRect(0, 0, c.width, c.height);
        x.drawImage(im, 0, 0, c.width, c.height);
        nimg = c.toDataURL("image/jpeg", 0.82);
        showPrev(nimg);
        $("#perr").textContent = "";
      };
      im.src = fr.result;
    };
    fr.readAsDataURL(f);
  };
  $("#pfile").onchange = (e) => readFile(e.target.files[0]);
  // the drop zone: you can also drag a picture onto it
  const dz = $("#dropZ");
  ["dragenter", "dragover"].forEach((t) =>
    dz.addEventListener(t, (e) => {
      e.preventDefault();
      dz.classList.add("over");
    }),
  );
  ["dragleave", "drop"].forEach((t) =>
    dz.addEventListener(t, (e) => {
      e.preventDefault();
      dz.classList.remove("over");
    }),
  );
  dz.addEventListener("drop", (e) => readFile(e.dataTransfer.files[0]));
  // image link: only accepted if it starts with http:// or https://
  $("#purl").oninput = (e) => {
    const v = e.target.value.trim();
    nimg = /^https?:\/\/\S+$/.test(v) ? v : "";
    showPrev(nimg);
  };
  $("#pk").onchange = () => {
    if (!nimg) showPrev("");
  };
  // "Add to shop": check the fields, then create the product
  $("#npf").addEventListener("submit", (e) => {
    e.preventDefault();
    const f = $("#npf"),
      nm = $("#pn").value.trim(),
      pr = Math.round(+$("#ppr").value),
      st = Math.floor(+$("#pst").value),
      fail = (m) => {
        $("#perr").textContent = m;
        f.classList.remove("shake");
        void f.offsetWidth;
        f.classList.add("shake");
      };
    if (nm.length < 2) return fail("Enter the product name.");
    if (!(pr >= 1)) return fail("Enter a price of at least $1.");
    if ($("#pst").value === "" || !(st >= 0)) return fail("Enter how many are in stock.");
    // the new product. Its id is "c" + the current time in base 36 (unique, e.g. "cm4x9k2")
    const o = {
      id: "c" + Date.now().toString(36),
      k: $("#pk").value,
      name: nm,
      spec: $("#psd").value.trim() || LABEL[$("#pk").value],
      price: pr,
      stock: st,
      img: nimg,
      custom: true,
    };
    const done2 = () => {
      toast(`${nm} added to the shop`);
      const y = scrollY;
      renderAdmin();
      scrollTo(0, y);
    };
    // on XAMPP: PHP saves it in MySQL (and the photo in the uploads folder)
    if (SRV.on) {
      api("product_add", o)
        .then((j) => {
          ITEMS.push(srvItem(j.product));
          save();
          done2();
        })
        .catch((err) => fail(err.message));
      return;
    }
    ITEMS.push(o);
    if (!saveCustom()) {
      ITEMS.pop();
      return fail("That photo is too large to keep in this browser. Try a smaller one.");
    }
    save();
    done2();
  });
  // "Save data file": downloads data/store.json for GitHub (exportDataFile() is in live.js)
  $("#expData").onclick = exportDataFile;
  // the "+ New customer order" button scrolls down to the form
  $("#jumpNew").onclick = (e) => {
    e.preventDefault();
    $("#neworderBox").scrollIntoView({ behavior: RM ? "auto" : "smooth" });
  };
  // "Add item": puts the chosen ready build or part (with its quantity) into the draft order
  $("#nadd").onclick = () => {
    const v = $("#ni").value,
      q = Math.max(1, parseInt($("#nq").value) || 1);
    keepForm();
    if (v[0] === "b") {
      const b = BUILDS[+v.slice(1)];
      draft.push({ type: "build", b: { ...b.parts }, name: b.name, q });
    } else {
      const id = v.slice(1),
        l = draft.find((c) => c.type === "part" && c.id === id);
      if (l) l.q += q;
      else draft.push({ type: "part", id, q });
    }
    renderAdmin();
    restoreForm();
  };
  // "Create order": the customer's name, phone, address, at least one item, enough stock
  $("#nof").addEventListener("submit", (e) => {
    e.preventDefault();
    const n = $("#nn").value.trim(),
      p = $("#np").value.trim(),
      a = $("#na").value.trim(),
      f = $("#nof");
    const fail = (m) => {
      $("#nerr").textContent = m;
      f.classList.remove("shake");
      void f.offsetWidth;
      f.classList.add("shake");
    };
    if (!n) return fail("Enter the customer's name.");
    if (p.replace(/\D/g, "").length < 7) return fail("Enter a valid phone number.");
    if (a.length < 5) return fail("Enter the delivery address.");
    if (!draft.length) return fail("Add at least one item.");
    if (!stockOk(draft)) return fail("Not enough stock for these items.");
    const sm = draft.reduce((x, c) => x + lineInfo(c).price * c.q, 0);
    const o = {
      no: Math.max(1051, ...orders.map((x) => x.no)) + 1,
      name: n,
      phone: p,
      addr: a,
      email: "",
      by: user.email,
      date: today(),
      items: draft.map((c) => {
        const L = lineInfo(c);
        return {
          label:
            c.type === "build"
              ? c.name === "Custom"
                ? "Custom build (" + L.sub + ")"
                : c.name + " build"
              : L.name,
          price: L.price,
          q: c.q,
        };
      }),
      total: sm + (sm >= 1000 ? 0 : 15),
      status: $("#ns").value,
      pay: $("[name=pay]:checked").value,
      paid: $("#npaid").checked,
    };
    // commit(): reduce stock, add the order to the list, empty the draft, redraw
    const commit = () => {
      takeStock(draft);
      orders.unshift(o);
      draft = [];
      formMem = null;
      save();
      renderAdmin();
      toast(`Order #${o.no} created for ${n}`);
    };
    if (SRV.on)
      api("order_create", { order: o, parts: partsOf(draft) })
        .then((j) => {
          Object.assign(o, j.order);
          commit();
        })
        .catch((err) => fail(err.message));
    else commit();
  });
}
/*
 * keepForm() / restoreForm(): renderAdmin() rebuilds the whole page, which would erase what
 * the admin typed in the order form. So we remember the fields before and put them back after.
 */
let formMem = null;
const keepForm = () => {
  formMem = {
    n: $("#nn").value,
    p: $("#np").value,
    a: $("#na").value,
    pay: $("[name=pay]:checked").value,
    s: $("#ns").value,
    paid: $("#npaid").checked,
  };
};
const restoreForm = () => {
  if (!formMem) return;
  $("#nn").value = formMem.n;
  $("#np").value = formMem.p;
  $("#na").value = formMem.a;
  $("#ns").value = formMem.s;
  $("#npaid").checked = !!formMem.paid;
  const r = $(`[name=pay][value="${formMem.pay}"]`);
  if (r) r.checked = true;
  $("#neworderBox").scrollIntoView({ block: "center" });
};
/*
 * Changes in the tables: data-paid = the Paid checkbox, data-o = the status dropdown,
 * data-pr = a price input.
 */
$("#adview").addEventListener("change", (e) => {
  const t = e.target;
  if (t.dataset.paid != null) {
    const o = orders[+t.dataset.paid];
    o.paid = t.checked;
    save();
    if (SRV.on)
      api("order_update", { no: o.no, paid: o.paid }).catch((err) => toast(err.message));
    const l = t.parentElement;
    l.classList.toggle("on", o.paid);
    l.lastChild.textContent = o.paid ? "Paid" : "Unpaid";
    toast(`Order ${o.no} marked ${o.paid ? "paid" : "unpaid"}`);
    return;
  }
  if (t.dataset.o != null) {
    orders[+t.dataset.o].status = t.value;
    save();
    if (SRV.on)
      api("order_update", { no: orders[+t.dataset.o].no, status: t.value }).catch((err) =>
        toast(err.message),
      );
    toast(`Order ${orders[+t.dataset.o].no} marked ${t.value}`);
  }
  if (t.dataset.pr) {
    const v = Math.max(1, Math.round(+t.value || 1));
    byId(t.dataset.pr).price = v;
    if (byId(t.dataset.pr).custom) saveCustom();
    save();
    if (SRV.on)
      api("item_update", { id: t.dataset.pr, price: v }).catch((err) => toast(err.message));
    toast("Price updated");
    renderBuilder();
  }
});
/*
 * Buttons in the dashboard: data-dr = remove a line from the draft order,
 * data-del = delete an added product, data-sm / data-sp = stock minus / plus.
 */
$("#adview").addEventListener("click", (e) => {
  const t = e.target.closest("button");
  if (!t) return;
  if (t.dataset.dr != null) {
    keepForm();
    draft.splice(+t.dataset.dr, 1);
    renderAdmin();
    restoreForm();
    return;
  }
  if (t.dataset.del) {
    const o = byId(t.dataset.del);
    if (!confirm(`Delete ${o.name} from the shop?`)) return;
    if (SRV.on) api("product_delete", { id: o.id }).catch((err) => toast(err.message));
    ITEMS.splice(ITEMS.indexOf(o), 1);
    cart = cart.filter((c) => c.id !== o.id);
    draft = draft.filter((c) => c.id !== o.id);
    saveCustom();
    save();
    updCount();
    toast(`${o.name} deleted`);
    const y = scrollY;
    renderAdmin();
    scrollTo(0, y);
    return;
  }
  const id = t.dataset.sm || t.dataset.sp;
  if (!id) return;
  const o = byId(id);
  o.stock = Math.max(0, o.stock + (t.dataset.sp ? 1 : -1));
  if (o.custom) saveCustom();
  save();
  if (SRV.on) api("item_update", { id: o.id, stock: o.stock }).catch((err) => toast(err.message));
  keepForm();
  const y = scrollY;
  renderAdmin();
  restoreForm();
  scrollTo(0, y);
});
