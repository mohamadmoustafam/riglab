/*
 * main.js - starts the dashboard: loads who is signed in, builds the sidebar,
 * the top bar (search, theme, notifications, profile menu) and the router.
 *
 * Router: the part of the address after # says which section to show, e.g.
 *   #/orders            -> PAGES.orders
 *   #/orders?no=1052    -> PAGES.orders with params { no: "1052" } (opens that order)
 */

// The sidebar: section id, label, icon, permission needed (null = everyone), group title
const NAV = [
  { id: "dashboard", label: "Dashboard", perm: "dashboard.view", group: "Overview" },
  { id: "reports", label: "Reports", perm: "analytics.view", group: "Overview" },
  { id: "orders", label: "Orders", perm: "orders.view", group: "Store" },
  { id: "products", label: "Products", perm: "products.view", group: "Store" },
  { id: "categories", label: "Categories", perm: "categories.manage", group: "Store" },
  { id: "inventory", label: "Inventory", perm: "inventory.manage", group: "Store" },
  { id: "customers", label: "Customers", perm: "customers.view", group: "Store" },
  { id: "coupons", label: "Discounts", perm: "discounts.manage", group: "Marketing" },
  { id: "content", label: "Website content", perm: "content.manage", group: "Marketing" },
  { id: "notifications", label: "Notifications", perm: "notifications.view", group: "Team" },
  { id: "activity", label: "Activity log", perm: "activity.view", group: "Team" },
  { id: "staff", label: "Staff & roles", perm: "staff.manage", group: "Team", owner: true },
  { id: "settings", label: "Settings", perm: "settings.manage", group: "Team", owner: true },
];
const allowed = (n) => (!n.perm || can(n.perm)) && (!n.owner || isOwner());

let current = null; // id of the section on screen

/* ---------- sidebar ---------- */
function buildNav() {
  let html = "", group = "";
  NAV.filter(allowed).forEach((n) => {
    if (n.group !== group) html += `<div class="group">${(group = n.group)}</div>`;
    html += `<a href="#/${n.id}" data-id="${n.id}">${icon(n.id === "coupons" ? "coupons" : n.id)}<span class="label">${n.label}</span>${n.id === "notifications" ? '<span class="count hidden" id="navCount"></span>' : ""}</a>`;
  });
  $("#nav").innerHTML = html;
}
$("#collapseBtn").onclick = () => {
  $("#app").classList.toggle("collapsed");
  localStorage.setItem("riglab-admin-collapsed", $("#app").classList.contains("collapsed") ? "1" : "");
};
/*
 * Phone menu (drawer). While it is open the page behind must NOT scroll.
 * Phones ignore "overflow: hidden" on the page, so we pin the page in place:
 * position: fixed at the current scroll position, and put it back on close.
 */
let lockedY = 0;
function openDrawer() {
  if ($("#app").classList.contains("open")) return;
  lockedY = scrollY;
  Object.assign(document.body.style, { position: "fixed", top: -lockedY + "px", left: "0", right: "0" });
  $("#app").classList.add("open");
}
function closeDrawer() {
  if (!$("#app").classList.contains("open")) return;
  $("#app").classList.remove("open");
  Object.assign(document.body.style, { position: "", top: "", left: "", right: "" });
  scrollTo(0, lockedY);
}
$("#menuBtn").onclick = openDrawer;
// close the drawer when a link is chosen or the dark area is clicked
document.addEventListener("click", (e) => {
  if ($("#app").classList.contains("open") && (e.target.closest("#nav a") || (!e.target.closest("#side") && !e.target.closest("#menuBtn")))) closeDrawer();
});
// the dark area behind the drawer: dragging on it does nothing
document.addEventListener("touchmove", (e) => {
  if ($("#app").classList.contains("open") && !e.target.closest("#side")) e.preventDefault();
}, { passive: false });

/* ---------- light / dark theme ---------- */
function setTheme(t) {
  document.documentElement.dataset.theme = t;
  localStorage.setItem("riglab-admin-theme", t);
  $("#themeBtn").innerHTML = icon(t === "dark" ? "sun" : "moon");
}
// theme button: the ink pours out of the button (ink.js), and when the screen is
// covered the theme changes and the page is redrawn so the charts take the new colours
$("#themeBtn").onclick = (e) => {
  const r = e.currentTarget.getBoundingClientRect();
  inkSwap(
    document.documentElement.dataset.theme === "dark" ? "light" : "dark",
    r.left + r.width / 2,
    r.top + r.height / 2,
    (t) => {
      setTheme(t);
      route();
    },
  );
};

/* ---------- router ---------- */
function route() {
  const [path, query] = (location.hash.slice(2) || "dashboard").split("?");
  const params = Object.fromEntries(new URLSearchParams(query || ""));
  let id = PAGES[path] ? path : "dashboard";
  // first allowed section if the dashboard itself is not allowed
  if (id === "dashboard" && !can("dashboard.view")) {
    const first = NAV.find(allowed);
    id = first ? first.id : "profile";
  }
  const nav = NAV.find((n) => n.id === id);
  current = id;
  destroyCharts();
  $$("#nav a").forEach((a) => a.classList.toggle("cur", a.dataset.id === id));
  const page = $("#page");
  if (nav && !allowed(nav)) {
    page.innerHTML = deniedHtml(nav.label);
    return;
  }
  document.title = `${(nav && nav.label) || "Profile"} · ${ME.store} Admin`;
  page.innerHTML = loadingHtml(6);
  PAGES[id].render(page, params);
}
addEventListener("hashchange", route);

/* ---------- global search ---------- */
const doSearch = debounce(async (q) => {
  const box = $("#searchResults");
  if (q.length < 2) return box.classList.add("hidden");
  box.classList.remove("hidden");
  box.innerHTML = '<div style="padding:12px"><span class="spinner"></span></div>';
  const jobs = [];
  if (can("products.view")) jobs.push(api("products.list", { q, per: 5 }).then((r) => r.rows.map((p) => ({ href: `#/products?id=${p.id}`, title: p.name, sub: "Product · " + money(p.sale_price || p.price) }))));
  if (can("orders.view")) jobs.push(api("orders.list", { q, per: 5 }).then((r) => r.rows.map((o) => ({ href: `#/orders?no=${o.no}`, title: `Order #${o.no} · ${o.name}`, sub: o.status + " · " + money(o.total) }))));
  if (can("customers.view")) jobs.push(api("customers.list", { q, per: 5 }).then((r) => r.rows.map((c) => ({ href: `#/customers?id=${c.id}`, title: c.name, sub: "Customer · " + c.email }))));
  const results = (await Promise.all(jobs.map((j) => j.catch(() => [])))).flat();
  box.innerHTML = results.length
    ? results.map((r) => `<a href="${r.href}"><span>${esc(r.title)}</span><span class="mute small">${esc(r.sub)}</span></a>`).join("")
    : '<div class="empty small">No results</div>';
}, 300);
$("#globalSearch").addEventListener("input", (e) => doSearch(e.target.value.trim()));
document.addEventListener("click", (e) => {
  if (!e.target.closest(".search")) $("#searchResults").classList.add("hidden");
  if (e.target.closest("#searchResults a")) $("#globalSearch").value = "";
});

/* ---------- dropdowns: notifications bell and profile menu ---------- */
function closeDrops() {
  $$(".drop").forEach((d) => d.remove());
}
document.addEventListener("click", (e) => {
  if (!e.target.closest(".wrapRel")) closeDrops();
});

async function refreshBell() {
  if (!can("notifications.view")) return $("#bellWrap").classList.add("hidden");
  try {
    const { unread } = await api("notifications.count");
    $("#bellDot").textContent = unread > 99 ? "99+" : unread;
    $("#bellDot").classList.toggle("hidden", !unread);
    const nc = $("#navCount");
    if (nc) {
      nc.textContent = unread;
      nc.classList.toggle("hidden", !unread);
    }
  } catch (e) {}
}
$("#bellBtn").onclick = async () => {
  if ($("#bellWrap .drop")) return closeDrops();
  closeDrops();
  const d = document.createElement("div");
  d.className = "drop";
  d.innerHTML = `<header><b>Notifications</b><button class="link" id="readAll">Mark all as read</button></header><div class="list">${loadingHtml(3)}</div>
    <div class="menu"><a href="#/notifications">${icon("notifications")}See all notifications</a></div>`;
  $("#bellWrap").append(d);
  const r = await api("notifications.list", { limit: 8 });
  $(".list", d).innerHTML = r.rows.length
    ? r.rows.map((n) => `<a class="item ${n.is_read ? "" : "unread"}" href="#/${esc(n.link || "notifications")}" data-nid="${n.id}">${esc(n.message)}<small>${ago(n.created_at)}</small></a>`).join("")
    : emptyHtml("No notifications", "notifications");
  d.onclick = async (e) => {
    const a = e.target.closest("[data-nid]");
    if (a) await api("notifications.read", { id: a.dataset.nid }).catch(() => {});
    if (e.target.id === "readAll") {
      await api("notifications.read", { all: true });
      $$(".item.unread", d).forEach((i) => i.classList.remove("unread"));
    }
    refreshBell();
    if (a || e.target.closest(".menu a")) closeDrops();
  };
};

$("#profileBtn").onclick = () => {
  if ($("#profileWrap .drop")) return closeDrops();
  closeDrops();
  const d = document.createElement("div");
  d.className = "drop";
  d.style.width = "260px";
  d.innerHTML = `<header><div><b>${esc(ME.user.name)}</b><div class="mute small">${esc(ME.user.email)}</div></div></header>
    <div class="menu">
      <a href="#/profile">${icon("profile")}My profile & password</a>
      ${isOwner() ? `<a href="#/settings">${icon("settings")}Store settings</a>` : ""}
      <a href="../" target="_blank" rel="noopener">${icon("shop")}View the shop</a>
      <button id="logoutBtn">${icon("logout")}Sign out</button>
    </div>`;
  $("#profileWrap").append(d);
  $("#logoutBtn", d).onclick = async () => {
    await api("auth.logout").catch(() => {});
    location.href = "../#login"; // back to the one sign-in page
  };
  d.addEventListener("click", (e) => e.target.closest("a") && closeDrops());
};

// Show the signed-in user in the top bar
function drawMe() {
  $("#meName").textContent = ME.user.name;
  $("#meRole").textContent = ME.user.roleLabel;
  $("#meAvatar").innerHTML = ME.user.avatar ? `<img src="${esc(imgUrl(ME.user.avatar))}" alt="">` : esc(initials(ME.user.name));
  $("#brandName").textContent = ME.store;
}

/* ---------- start ---------- */
(async function start() {
  setTheme(localStorage.getItem("riglab-admin-theme") || "light");
  if (localStorage.getItem("riglab-admin-collapsed")) $("#app").classList.add("collapsed");
  try {
    Object.assign(ME, await api("auth.me"));
  } catch (e) {
    $("#page").innerHTML = emptyHtml(e.message, "alert");
    return;
  }
  // not signed in as staff: XAMPP -> index.php sends to the sign-in page; online -> go there directly
  if (!ME.user) return CLOUD ? (location.href = "../#login") : location.reload();
  drawMe();
  buildNav();
  route();
  refreshBell();
  setInterval(refreshBell, 30000); // check for new notifications every 30 seconds
  if (CLOUD) cloudLive(); // online: new orders and accounts appear by themselves (cloud.js)
})();
