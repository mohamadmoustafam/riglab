/*
 * products.js - the products table (search, filters, sort, pages) and the
 * add / edit form with several pictures, prices, stock and the ON/OFF switches.
 */
PAGES.products = {
  state: { q: "", category: "", status: "", stock: "", flag: "", sort: "name", dir: "asc", page: 1 },
  categories: [],

  async render(el, params) {
    const s = this.state;
    try {
      this.categories = (await api("categories.list")).rows;
    } catch (e) {
      this.categories = [];
    }
    el.innerHTML = `
      <div class="pagehead"><div><h1>Products</h1><p>Everything in the shop. Built-in parts are used by the 3D builder.</p></div>
        ${can("products.add") ? `<button class="btn" id="addBtn">${icon("plus")}Add product</button>` : ""}</div>
      <div class="card">
        <div class="filters">
          <input type="search" id="q" placeholder="Search by name, SKU or spec" value="${esc(s.q)}">
          <select id="fCat"><option value="">All categories</option>${this.categories.map((c) => `<option value="${esc(c.slug)}" ${s.category === c.slug ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select>
          <select id="fStatus"><option value="">Active and inactive</option><option value="active">Active only</option><option value="inactive">Inactive only</option></select>
          <select id="fStock"><option value="">Any stock</option><option value="low">Low stock</option><option value="out">Out of stock</option></select>
          <select id="fFlag"><option value="">All products</option><option value="featured">Featured</option><option value="best_seller">Best sellers</option><option value="new_arrival">New arrivals</option></select>
        </div>
        <div id="list"></div>
      </div>`;
    $("#fStatus", el).value = s.status;
    $("#fStock", el).value = s.stock;
    $("#fFlag", el).value = s.flag;

    const list = $("#list", el);
    const load = () => this.load(list);
    $("#q", el).addEventListener("input", debounce((e) => { s.q = e.target.value; s.page = 1; load(); }));
    [["#fCat", "category"], ["#fStatus", "status"], ["#fStock", "stock"], ["#fFlag", "flag"]].forEach(([id, key]) =>
      $(id, el).addEventListener("change", (e) => { s[key] = e.target.value; s.page = 1; load(); }));
    bindTable(list, s, load);
    if ($("#addBtn", el)) $("#addBtn", el).onclick = () => this.edit(null, load);

    // row buttons and switches
    list.addEventListener("click", async (e) => {
      const ed = e.target.closest("[data-edit]");
      if (ed) this.edit(ed.dataset.edit, load);
      const del = e.target.closest("[data-del]");
      if (del && (await confirmBox(`Delete "${del.dataset.name}"? This cannot be undone.`))) {
        await busy(null, async () => {
          await api("products.delete", { id: del.dataset.del });
          toast("Product deleted");
          load();
        });
      }
    });
    list.addEventListener("change", async (e) => {
      const t = e.target.closest("[data-toggle]");
      if (!t) return;
      try {
        await api("products.toggle", { id: t.dataset.id, field: t.dataset.toggle, value: t.checked });
        toast("Saved");
      } catch (err) {
        t.checked = !t.checked;
        toast(err.message, "error");
      }
    });

    await load();
    if (params.id) this.edit(params.id, load);
    if (params.new && can("products.add")) this.edit(null, load);
  },

  async load(list) {
    list.innerHTML = loadingHtml(8);
    let r;
    try {
      r = await api("products.list", this.state);
    } catch (e) {
      list.innerHTML = emptyHtml(e.message, "alert");
      return;
    }
    const catName = (k) => (this.categories.find((c) => c.slug === k) || {}).name || k;
    const edit = can("products.edit");
    const toggle = (p, f) => `<label class="switch" title="${f}"><input type="checkbox" data-toggle="${f}" data-id="${esc(p.id)}" ${p[f] ? "checked" : ""} ${edit ? "" : "disabled"}><i></i></label>`;
    list.innerHTML =
      tableHtml({
        sort: this.state.sort,
        dir: this.state.dir,
        empty: "No products match these filters.",
        columns: [
          { key: "img", label: "", render: (p) => `<img class="thumb" src="${esc(imgUrl(p.img || (p.custom ? "" : `img/${p.id}.webp`)))}" alt="" onerror="this.style.visibility='hidden'">` },
          { key: "name", label: "Product", sortable: true, render: (p) => `<b>${esc(p.name)}</b><div class="mute small">${esc(p.sku || "—")}${p.custom ? "" : " · built-in"}</div>` },
          { key: "category", label: "Category", sortable: true, render: (p) => esc(catName(p.k)) },
          { key: "price", label: "Price", sortable: true, cls: "n", render: (p) => (p.sale_price ? `<b>${money(p.sale_price)}</b><div class="mute small"><s>${money(p.price)}</s></div>` : money(p.price)) },
          { key: "stock", label: "Stock", sortable: true, cls: "n", render: (p) => `<span class="badge ${p.stock <= 0 ? "bad" : p.stock <= r.low ? "warn" : "ok"}">${p.stock <= 0 ? "Out of stock" : num(p.stock) + " in stock"}</span>` },
          { key: "f", label: "Featured", render: (p) => toggle(p, "featured") },
          { key: "b", label: "Best seller", render: (p) => toggle(p, "best_seller") },
          { key: "n", label: "New", render: (p) => toggle(p, "new_arrival") },
          { key: "a", label: "Active", render: (p) => toggle(p, "active") },
          {
            key: "x", label: "", cls: "n",
            render: (p) => `${edit ? `<button class="btn ghost sm" data-edit="${esc(p.id)}">${icon("edit")}Edit</button>` : `<button class="btn ghost sm" data-edit="${esc(p.id)}">${icon("eye")}View</button>`}
              ${can("products.delete") && p.custom ? `<button class="btn ghost sm" data-del="${esc(p.id)}" data-name="${esc(p.name)}" aria-label="Delete">${icon("trash")}</button>` : ""}`,
          },
        ],
        rows: r.rows,
      }) + pagerHtml(r);
  },

  // The add / edit form. id = null to add a new product.
  async edit(id, reload) {
    let p = { name: "", k: "acc", spec: "", description: "", price: "", sale_price: null, sku: "", stock: 0, images: [], featured: false, best_seller: false, new_arrival: true, active: true, custom: true };
    if (id) {
      try {
        p = (await api("products.get", { id })).product;
      } catch (e) {
        return toast(e.message, "error");
      }
    }
    const readOnly = id ? !can("products.edit") : !can("products.add");
    const dis = readOnly ? "disabled" : "";
    const builtinPhoto = !p.custom && !p.images.length ? `<p class="small mute">This built-in product uses its photo from img/${esc(p.id)}.webp. Add pictures here to replace it.</p>` : "";
    const m = openModal({
      title: id ? (readOnly ? "Product details" : "Edit product") : "Add product",
      size: "wide",
      body: `<form class="form" id="pForm" novalidate>
        <div class="cols">
          <label class="field"><span>Product name *</span><input type="text" id="pName" value="${esc(p.name)}" ${dis} required></label>
          <label class="field"><span>SKU</span><input type="text" id="pSku" value="${esc(p.sku)}" placeholder="Created automatically if empty" ${dis}></label>
        </div>
        <div class="cols">
          <label class="field"><span>Category *</span><select id="pCat" ${dis} ${!p.custom ? "disabled" : ""}>${this.categories.map((c) => `<option value="${esc(c.slug)}" ${c.slug === p.k ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select>
            ${!p.custom ? '<small>Built-in products keep their category (the 3D builder uses it).</small>' : ""}</label>
          <label class="field"><span>Short description (one line under the name)</span><input type="text" id="pSpec" value="${esc(p.spec)}" ${dis}></label>
        </div>
        <label class="field"><span>Full description</span><textarea id="pDesc" ${dis}>${esc(p.description)}</textarea></label>
        <div class="cols3">
          <label class="field"><span>Regular price ($) *</span><input type="number" id="pPrice" min="1" value="${esc(p.price)}" ${dis}></label>
          <label class="field"><span>Discounted price ($)</span><input type="number" id="pSale" min="1" value="${p.sale_price ?? ""}" placeholder="No discount" ${dis}></label>
          <label class="field"><span>Stock quantity</span><input type="number" id="pStock" min="0" value="${p.stock}" ${dis}>
            <small id="avail"></small></label>
        </div>
        <div class="row" style="gap:22px">${sw("pActive", p.active, "Active (visible in the shop)", readOnly)}${sw("pFeat", p.featured, "Featured", readOnly)}${sw("pBest", p.best_seller, "Best seller", readOnly)}${sw("pNew", p.new_arrival, "New arrival", readOnly)}</div>
        <div class="field"><span>Pictures (up to 8, the first one is the main picture)</span><div id="pPics"></div>${builtinPhoto}</div>
        <p class="small" id="pErr" style="color:var(--bad);margin:0"></p>
      </form>`,
      footer: `<button class="btn ghost" data-close>${readOnly ? "Close" : "Cancel"}</button>${readOnly ? "" : `<button class="btn" id="pSave">${id ? "Save changes" : "Add product"}</button>`}`,
    });
    const el = m.el;
    const pics = imagePicker($("#pPics", el), { images: p.images, max: readOnly ? p.images.length : 8 });
    // "Product availability" follows the stock and the Active switch
    const avail = () => {
      const st = Number($("#pStock", el).value), act = $("#pActive", el).checked;
      $("#avail", el).innerHTML = !act ? "Hidden from the shop" : st <= 0 ? '<span style="color:var(--bad)">Out of stock</span>' : `<span style="color:var(--ok)">Available</span>`;
    };
    $("#pStock", el).oninput = avail;
    $("#pActive", el).onchange = avail;
    avail();
    if (readOnly) return;
    $("#pSave", el).onclick = () =>
      busy($("#pSave", el), async () => {
        const data = {
          id: id || "",
          name: $("#pName", el).value,
          sku: $("#pSku", el).value,
          k: $("#pCat", el).value,
          spec: $("#pSpec", el).value,
          description: $("#pDesc", el).value,
          price: $("#pPrice", el).value,
          sale_price: $("#pSale", el).value,
          stock: $("#pStock", el).value,
          active: $("#pActive", el).checked,
          featured: $("#pFeat", el).checked,
          best_seller: $("#pBest", el).checked,
          new_arrival: $("#pNew", el).checked,
          images: pics.get(),
        };
        try {
          await api("products.save", data);
        } catch (e) {
          $("#pErr", el).textContent = e.message;
          return;
        }
        toast(id ? "Product saved" : "Product added");
        m.close();
        reload();
      });
  },
};
