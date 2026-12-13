/*
 * live.js - uses the data the admin dashboard controls, when the site runs on
 * XAMPP (SRV.on). In the offline demo SITE keeps its default values and
 * nothing here changes the page.
 *
 *   SITE.settings  store name, contact, currency, shipping fee, payment methods
 *   SITE.content   announcement bar, homepage banner, homepage sections,
 *                  about text, contact and social links, promotions
 *   SITE.cats      categories with their name and active switch
 *   SITE.coupon    the discount code the customer applied in the cart: { code, discount }
 *
 * syncServer() in main.js fills SITE and then calls applySite().
 */
const SITE = {
  settings: { shipping_fee: 15, free_shipping_over: 1000, payment_methods: PAY.map((p) => p.id) },
  content: {},
  cats: [],
  coupon: null,
};

// isStaff() -> true when the signed-in person works for the store (Main Admin, Co-Admin or Host)
const isStaff = () => !!(user && user.admin);

// shown(product) -> false for products the dashboard switched off (Active = off)
// or whose category was switched off. Hidden products are not shown in the shop.
const shown = (o) => o.active !== false && !SITE.cats.some((c) => c.slug === o.k && !c.active);

// shipFor(subtotal) -> the delivery fee from the dashboard settings (free above a limit)
const shipFor = (s) =>
  s >= SITE.settings.free_shipping_over ? 0 : Number(SITE.settings.shipping_fee) || 0;

// priceHtml(product) -> "$249" or, on sale, "$199 <s>$249</s>"
const priceHtml = (o) =>
  `${$$(o.price)}${o.onSale && o.regular > o.price ? `<span class="was">${$$(o.regular)}</span>` : ""}`;

// badgesHtml(product) -> the small labels on a product card
const badgesHtml = (o) => {
  const b = [];
  if (o.onSale && o.regular > o.price) b.push(`<i class="sale">-${Math.round((1 - o.price / o.regular) * 100)}%</i>`);
  if (o.featured) b.push("<i>Featured</i>");
  if (o.best) b.push("<i>Best seller</i>");
  if (o.isNew) b.push("<i>New</i>");
  return b.length ? `<div class="badges">${b.join("")}</div>` : "";
};

/*
 * applySite(): puts the dashboard data into the page. Called after every
 * syncServer(). Every value goes through esc() before it becomes HTML.
 */
function applySite() {
  const s = SITE.settings,
    c = SITE.content || {};
  // currency
  CUR.code = s.currency === "LBP" ? "LBP" : "USD";
  CUR.rate = Number(s.lbp_rate) || CUR.rate;
  // category names from the dashboard (the shop filter and tags use LABEL / PLUR)
  SITE.cats.forEach((cat) => {
    if (cat.name && LABEL[cat.slug]) {
      LABEL[cat.slug] = cat.name;
      if (PLUR[cat.slug]) PLUR[cat.slug] = cat.name;
    }
  });
  // announcement bar: the announcement text plus promotions that have not ended
  const now = today();
  const msgs = [];
  if (c.announcement && c.announcement.on && c.announcement.text) msgs.push(c.announcement.text);
  (c.promos || []).forEach((p) => {
    if (p.text && (!p.until || p.until >= now)) msgs.push(p.text);
  });
  $("#annc").innerHTML = msgs.map((m) => `<span>${esc(m)}</span>`).join("");
  $("#annc").hidden = !msgs.length;
  // homepage banner text (only if the admin wrote one; otherwise keep the animated title)
  const hero = $(".hero h1"),
    lead = $(".hero .lead");
  if (c.banner && c.banner.title) {
    if (!hero.dataset.orig) hero.dataset.orig = hero.innerHTML;
    hero.textContent = c.banner.title;
  } else if (hero.dataset.orig) hero.innerHTML = hero.dataset.orig;
  if (c.banner && c.banner.subtitle) lead.textContent = c.banner.subtitle;
  // homepage sections switched on / off in the dashboard
  const sec = c.sections || {};
  $a("[data-sec]").forEach((el) => {
    if (el.id !== "featBand") el.hidden = sec[el.dataset.sec] === false;
  });
  // store name and about text in the footer
  if (s.store_name) {
    $("#footName").textContent = s.store_name;
    document.title = s.store_name + " · PC parts & 3D builder";
  }
  if (c.about) $("#footAbout").textContent = c.about;
  // contact details and social links
  const ct = c.contact || {},
    so = c.social || {};
  const email = ct.email || s.store_email,
    phone = ct.phone || s.store_phone,
    addr = ct.address || s.store_address;
  const social = Object.entries(so).filter(([, url]) => /^https?:\/\//.test(url));
  const lines = [
    email ? `<a href="mailto:${esc(email)}">${esc(email)}</a>` : "",
    phone ? `<a href="tel:${esc(phone.replace(/[^\d+]/g, ""))}">${esc(phone)}</a>` : "",
    addr ? `<span>${esc(addr)}</span>` : "",
    ct.hours ? `<span>${esc(ct.hours)}</span>` : "",
    ...social.map(([name, url]) => `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(name[0].toUpperCase() + name.slice(1))}</a>`),
  ].filter(Boolean);
  $("#footContact").innerHTML = lines.length ? `<b>Contact</b>${lines.join("")}` : "";
  $("#footContact").hidden = !lines.length;
  // the "demo accounts" note under the sign-in form is only true in the offline demo
  if ($("#demoNote")) $("#demoNote").hidden = SRV.on;
  // Dashboard link: on XAMPP every staff member goes to the real dashboard in admin/
  $("#admNav").href = SRV.php || SRV.cloud ? "admin/" : "#admin";
}

/*
 * renderFeatured(): the "Picked for you" row on the home page. Shows up to 8
 * products marked Featured, Best seller or New in the dashboard.
 */
function renderFeatured() {
  const band = $("#featBand");
  const sec = (SITE.content && SITE.content.sections) || {};
  const L = ITEMS.filter((o) => shown(o) && (o.featured || o.best || o.isNew)).slice(0, 8);
  band.hidden = !L.length || sec.featured === false;
  if (band.hidden) return;
  $("#featGrid").innerHTML = L.map(
    (o) => `<article class="prod"><a class="ph" href="#product-${o.id}" aria-label="${esc(o.name)}">${pic(o)}</a>${badgesHtml(o)}
  <small>${esc(LABEL[o.k] || "")}</small><a href="#product-${o.id}"><b>${esc(o.name)}</b></a>${stockTag(o)}
  <div class="row"><strong>${priceHtml(o)}</strong><button class="addb" data-add="${o.id}" ${o.stock <= 0 ? "disabled" : ""}>Add</button></div></article>`,
  ).join("");
}
// "Add" on a featured card -> same as in the shop (addPart() in shop.js)
$("#featGrid").addEventListener("click", (e) => {
  const b = e.target.closest("[data-add]");
  if (b) addPart(b.dataset.add, 1);
});

/*
 * ------------------------------------------------------------------
 * THE DATA FILE: data/store.json
 * ------------------------------------------------------------------
 * When there is no PHP server (the site on GitHub Pages, or on Claude), the shop
 * reads its data from the file data/store.json in the project: prices, sale
 * prices, stock, photos, the Featured / Best seller / New labels, categories,
 * store settings and website content. Everyone who opens the site gets this data.
 *
 * Changes made in the browser (the admin dashboard on this site) are saved in that
 * browser. To give them to everybody: Admin dashboard -> "Save data file", then
 * upload the downloaded store.json to the data/ folder on GitHub.
 *
 * "version" in the file: when a NEW file is published, its prices and stock replace
 * what this browser had saved. Until then, this browser keeps its own changes.
 */
async function loadDataFile() {
  let d;
  try {
    const r = await fetch("data/store.json", { cache: "no-store" });
    if (!r.ok) return;
    d = await r.json();
  } catch (e) {
    return; // no file (or opened from the computer without a server): keep the built-in catalogue
  }
  let seen = null;
  try {
    seen = localStorage.getItem("riglab-data-version");
  } catch (e) {}
  const fresh = seen !== String(d.version); // a file this browser has not used yet
  (d.items || []).forEach((p) => {
    let o = byId(p.id);
    if (!o) {
      if (!p.custom) return;
      o = { ...p, custom: true }; // a product added by the admin
      ITEMS.push(o);
    }
    // labels and pictures always come from the file
    Object.assign(o, {
      regular: p.regular,
      onSale: p.onSale,
      active: p.active,
      featured: p.featured,
      best: p.best,
      isNew: p.isNew,
      description: p.description || "",
      img: p.img || o.img || "",
    });
    // price and stock: from the file when it is new, otherwise keep this browser's changes
    if (fresh) {
      o.price = p.price;
      o.stock = p.stock;
    }
  });
  SITE.settings = { ...SITE.settings, ...(d.settings || {}) };
  SITE.content = d.content || {};
  SITE.cats = d.categories || [];
  if (fresh) {
    try {
      localStorage.setItem("riglab-data-version", String(d.version));
    } catch (e) {}
    save();
    saveCustom();
  }
  applySite();
  updCount();
  route(true);
}

/*
 * exportDataFile(): downloads a new store.json with everything the dashboard can
 * change on this site (products, prices, stock, labels, settings, content).
 * Orders are NOT put in the file: the GitHub project is public, and orders hold
 * customers' names, phone numbers and addresses.
 */
function exportDataFile() {
  const data = {
    version: Math.floor(Date.now() / 1000),
    note: "RigLab data file. The site reads it when there is no PHP server (GitHub Pages). Make a new one from the dashboard: Save data file.",
    items: ITEMS.map((o) => ({
      id: o.id,
      k: o.k,
      name: o.name,
      spec: o.spec || "",
      description: o.description || "",
      price: o.price,
      regular: o.regular && o.regular > o.price ? o.regular : o.price,
      onSale: !!(o.regular && o.regular > o.price),
      stock: o.stock,
      img: o.img || "",
      images: o.images || [],
      custom: !!o.custom,
      active: o.active !== false,
      featured: !!o.featured,
      best: !!o.best,
      isNew: !!o.isNew,
    })),
    categories: SITE.cats,
    settings: SITE.settings,
    content: SITE.content,
  };
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: "application/json" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: "store.json" });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  toast("store.json downloaded. Upload it to the data folder on GitHub.");
}
