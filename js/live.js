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
  // Dashboard link: on XAMPP every staff member goes to the real dashboard in admin/
  $("#admNav").href = SRV.on ? "admin/" : "#admin";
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
