/*
 * main.js - shared page tools, the router, and START-UP. Loaded LAST,
 * because start-up uses functions from every other file.
 *
 * The site is a "single-page app": index.html contains every page as a
 * <section data-view="...">, and only one is shown at a time. The part of the
 * address after # decides which: #home, #shop, #builder, #product-g4090, #cart,
 * #login, #account, #admin. Changing the # does not reload the page; the browser
 * fires a "hashchange" event and route() shows the right section.
 */

// toast("text"): the small message that pops up at the bottom for 2.2 s
const toast = (m) => {
  const t = $("#toast");
  t.textContent = m;
  t.classList.add("on");
  clearTimeout(toast.h);
  toast.h = setTimeout(() => t.classList.remove("on"), 2200);
};
// updCount(): updates the number on the cart icons, with a small pop animation
function updCount() {
  const n = cart.reduce((s, c) => s + c.q, 0);
  $a(".cartN").forEach((e) => {
    if (e.textContent != String(n)) {
      e.textContent = n;
      e.classList.remove("pop");
      void e.offsetWidth;
      e.classList.add("pop");
    }
  });
}
// updAcc(): top bar shows the user's name (or "Sign in"), and the Dashboard link only for the admin
function updAcc() {
  $("#admNav").hidden = !(user && user.admin);
  // on XAMPP the Dashboard link opens the real dashboard (admin/), for every staff role
  $("#admNav").href = SRV.php || SRV.cloud ? "admin/" : "#admin";
  $("#accBtn").textContent = user ? user.name : "Sign in";
  $("#accBtn").href = user ? "#account" : "#login";
  $("#accTab").href = user ? "#account" : "#login";
}
// saved(message): save + update cart count + toast, used after adding to the cart
function saved(m) {
  save();
  updCount();
  toast(m);
}
// clicking "Sign in to continue" in the cart -> after signing in, come back to the cart
document.addEventListener("click", (e) => {
  if (e.target.id === "goLogin") back = "cart";
});
/*
 * "reveal" animation: elements with class "reveal" fade/slide in the first time they
 * scroll into view. IntersectionObserver tells us when an element becomes visible.
 */
const io = new IntersectionObserver(
  (es) =>
    es.forEach((x) => {
      if (x.isIntersecting) {
        x.target.classList.add("in");
        io.unobserve(x.target);
      }
    }),
  { threshold: 0.12 },
);
function observe() {
  $a(".reveal:not(.in)").forEach((el) => io.observe(el));
}
// countUp(): the numbers on the home page count up from 0 when it opens
function countUp() {
  $a("[data-count]").forEach((el) => {
    const to = +el.dataset.to || +el.textContent.replace(/\D/g, "");
    el.dataset.to = to;
    if (RM) {
      el.textContent = to.toLocaleString("en-US");
      return;
    }
    const t0 = performance.now(),
      tick = (now) => {
        const p = Math.min((now - t0) / 1200, 1);
        el.textContent = Math.round(to * (1 - Math.pow(1 - p, 3))).toLocaleString("en-US");
        if (p < 1) requestAnimationFrame(tick);
      };
    requestAnimationFrame(tick);
  });
}
// home page facts: parts in stock, and how many compatible builds exist (ALL from home.js)
$("#fParts").textContent = ITEMS.reduce((s, o) => s + o.stock, 0);
$("#fCombos").textContent = ALL.length;

/*
 * PAGE TRANSITIONS: the new page slides IN from the side while the old page
 * slides OUT to the other side, at the same time (not "old one leaves, then the
 * new one comes").
 *   - Going "forward" (Home -> Shop -> Builder -> Cart ...) the new page comes from
 *     the right; going back it comes from the left. PAGE_ORDER decides which is which.
 *   - It uses the browser's View Transitions API (Chrome / Edge): the browser takes a
 *     picture of the old page, we switch the page, and the CSS in style.css
 *     ("PAGE TRANSITIONS") animates the two pictures.
 *   - Browsers without it (Firefox) still get the new page sliding in from the
 *     right side (data-dir on <html> picks the CSS animation).
 */
const PAGE_ORDER = ["home", "shop", "product", "builder", "cart", "login", "account", "admin"];
let curView = null; // the page shown now
// tell the CSS whether this browser can do the two-page slide
if (document.startViewTransition && !RM) document.documentElement.classList.add("hasvt");
// pageOf(hash) -> the page name the address points to ("product-g4090" -> "product")
const pageOf = (h) => {
  const v = (h || "#home").slice(1).split("-")[0];
  return PAGE_ORDER.includes(v) ? (v === "login" && user ? "account" : v) : "home";
};
function route(keep) {
  const next = pageOf(location.hash);
  const same = next === curView;
  if (!same && curView)
    document.documentElement.dataset.dir =
      PAGE_ORDER.indexOf(next) >= PAGE_ORDER.indexOf(curView) ? "fwd" : "back";
  // no animation: first load, data refresh, same page, reduced motion, or old browser
  if (keep || same || !curView || RM || !document.startViewTransition) {
    showPage(keep);
    return;
  }
  document.startViewTransition(() => showPage(keep));
}
/*
 * showPage(): shows the page that matches the address (#...).
 *   keep = true -> stay at the same scroll position (used when only refreshing data)
 */
function showPage(keep) {
  let v = (location.hash || "#home").slice(1),
    pid = null;
  if (v === "neworder") return;
  // on XAMPP the dashboard is a separate app in admin/ (with roles and permissions)
  if (v === "admin" && (SRV.php || SRV.cloud)) {
    location.href = "admin/";
    return;
  }
  // #product-g4090 -> page "product" with pid = "g4090"
  if (v.startsWith("product-")) {
    pid = v.slice(8);
    v = "product";
  }
  if (!["home", "builder", "shop", "product", "cart", "login", "account", "admin"].includes(v))
    v = "home";
  if (v === "login" && user) v = "account";
  // show only the matching <section>, and underline the current link in the menus
  $a("[data-view]").forEach((s) => s.classList.toggle("on", s.dataset.view === v));
  $("#foot").hidden = v === "login";
  const nv = v === "product" ? "shop" : v === "account" || v === "login" ? "" : v;
  $a("#topnav a,#tabbar a").forEach((a) =>
    a.classList.toggle(
      "cur",
      a.getAttribute("href") === "#" + nv ||
        (a.id === "accTab" && (v === "login" || v === "account")),
    ),
  );
  /*
   * the 3D box (#stage) is ONE element that moves: into the hero on the home page,
   * into the builder on the builder page, and hidden inside the builder on other pages
   */
  if (v === "home") {
    $("#heroSlot").append($("#stage"));
    renderHome();
    renderFeatured();
    if (!keep) countUp();
  }
  if (v === "builder") {
    $("#buildSlot").append($("#stage"));
    renderBuilder();
  }
  if (v !== "home" && v !== "builder" && $("#stage").parentElement.id !== "buildSlot")
    $("#buildSlot").append($("#stage"));
  // draw the page that is now visible
  if (v === "shop") renderShop();
  if (v === "product") renderProduct(pid);
  if (v === "cart") renderCart();
  if (v === "account") renderAccount();
  if (v === "admin") renderAdmin();
  if (v === "login") renderLogin();
  if (v !== "login" && v !== "admin" && v !== "cart") back = "account";
  if (!keep) scrollTo(0, 0);
  curView = v;
}
// every time the # in the address changes, show the matching page
addEventListener("hashchange", () => route());
/*
 * START-UP
 * 1. start the 3D view (if the computer cannot do WebGL, show a message instead)
 */
try {
  init3D();
} catch (err) {
  $("#fb").hidden = false;
  $(".hint").hidden = true;
  const l = $("#ld");
  if (l) l.remove();
}
// 2. on phones, the shop filters start closed
if (innerWidth < 800) $("#fdet").open = false;
// 3. draw the top bar, the budget finder and the first page, and animate the PC in
updCount();
updAcc();
finder();
route();
// the PC flies together part by part when the intro logo leaves (window.introDone is in intro.js)
// pcReady = true: the opening animation already built it (js/journey.js), so it stays as it is
window.introDone.then((pcReady) => pcReady || loadBuild(build, true));
/*
 * 4. syncServer(): if we are running on XAMPP, load the real data from PHP/MySQL:
 *    the signed-in user, every product's price and stock, the admin-added
 *    products and the orders. On the very first run the MySQL products table is
 *    empty, so we send it our catalogue ("seed").
 *    If api.php does not answer (offline demo), nothing changes.
 */
async function syncServer() {
  let j;
  try {
    j = await api("state");
  } catch (e) {
    if (SRV.on) return toast(e.message);
    // no PHP server (GitHub Pages): use the online database (cloud.js)...
    if (window.supabase) {
      SRV.cloud = true;
      try {
        j = await api("state");
      } catch (e2) {
        SRV.cloud = false;
      }
    }
    // ...or, if that cannot be reached either, the data file data/store.json (live.js)
    if (!SRV.cloud) return loadDataFile();
  }
  if (!j || !j.server) return loadDataFile();
  SRV.on = true;
  SRV.php = !j.cloud;
  // the first time, the MySQL products table is empty: send our catalogue, then ask again
  if (!j.items.some((p) => !p.custom)) {
    await api("seed", {
      items: ITEMS.filter((o) => !o.custom).map((o) => ({
        id: o.id,
        k: o.k,
        name: o.name,
        spec: o.spec,
        price: o.price,
        stock: o.stock,
      })),
    }).catch(() => {});
    j = await api("state").catch(() => j);
  }
  // copy what the dashboard controls into our built-in products: price (sale price
  // if there is one), regular price, stock, photo, active switch and the badges
  j.items.forEach((p) => {
    const o = byId(p.id);
    if (o && !p.custom)
      Object.assign(o, {
        price: p.price,
        regular: p.regular,
        onSale: p.onSale,
        stock: p.stock,
        active: p.active,
        featured: p.featured,
        best: p.best,
        isNew: p.isNew,
        description: p.description,
        img: p.img || "",
      });
  });
  for (let i = ITEMS.length - 1; i >= 0; i--) if (ITEMS[i].custom) ITEMS.splice(i, 1);
  j.items.filter((p) => p.custom).forEach((p) => ITEMS.push(srvItem(p)));
  user = j.user;
  orders = j.orders;
  SITE.settings = { ...SITE.settings, ...j.settings };
  SITE.content = j.content || {};
  SITE.cats = j.categories || [];
  applySite();
  if (SRV.cloud) goLive(); // live updates: new orders, accounts, stock (cloud.js)
  cart = cart.filter((c) => c.type === "build" || byId(c.id));
  save();
  updCount();
  updAcc();
  route(true);
}
syncServer();
// 5. the 3D product pictures (renderThumbs) are only made if a photo is missing:
//    see the "error" listener in drawings.js. Every product has a photo, so normally
//    this heavy work never runs and the 3D PC builds itself smoothly.
