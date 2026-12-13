/*
 * core.js - the shared tools of the dashboard, loaded before every page file.
 *
 *   api()        talk to admin/api.php (adds the CSRF security token)
 *   ME / can()   who is signed in and what they are allowed to do
 *   toast()      small success / error message in the corner
 *   openModal(), confirmBox()   dialogs
 *   money(), fmtDate(), esc()   formatting helpers
 *   ICONS        the little SVG icons
 *   PAGES        each file in js/pages/ adds itself here: PAGES.products = {...}
 *
 * Important: can() only decides what to SHOW. The real protection is on the
 * server: admin/api.php checks the permission again for every request.
 */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

// Make text safe to put inside HTML (stops HTML/script injection)
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// The signed-in user, filled by main.js from api("auth.me")
const ME = { user: null, perms: [], csrf: "", store: "RigLab", currency: "USD", lbp_rate: 89500 };
const can = (perm) => ME.perms.includes(perm);
const isOwner = () => ME.user && ME.user.role === "admin";

// Every page file registers itself in PAGES
const PAGES = {};

/* ---------- talking to the server ---------- */
async function api(action, data = {}) {
  if (typeof CLOUD !== "undefined" && CLOUD) return cloudCall(action, data); // online version (cloud.js)
  const res = await fetch("api.php?action=" + action, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-CSRF": ME.csrf },
    credentials: "same-origin",
    body: JSON.stringify(data),
  });
  let json;
  try {
    json = await res.json();
  } catch (e) {
    throw new Error("The server sent a bad answer. Is XAMPP (Apache + MySQL) running?");
  }
  // session ended or account suspended -> back to the sign-in page
  if (res.status === 401) {
    toast(json.error || "Please sign in again.", "error");
    setTimeout(() => location.reload(), 1200);
  }
  if (!res.ok || json.error) throw new Error(json.error || "Something went wrong.");
  return json;
}

/* ---------- formatting ---------- */
// Money in the store currency. All prices are stored in US dollars; LBP is converted.
function money(n) {
  n = Number(n) || 0;
  if (ME.currency === "LBP") return "LBP " + Math.round(n * ME.lbp_rate).toLocaleString("en-US");
  return "$" + Math.round(n).toLocaleString("en-US");
}
const num = (n) => (Number(n) || 0).toLocaleString("en-US");
// "2026-12-13 19:15:13" -> "Dec 13, 2026" (and the time if asked)
function fmtDate(s, withTime = false) {
  if (!s) return "—";
  const d = new Date(String(s).replace(" ", "T"));
  if (isNaN(d)) return s;
  const opts = { month: "short", day: "numeric", year: "numeric" };
  if (withTime) Object.assign(opts, { hour: "2-digit", minute: "2-digit" });
  return d.toLocaleString("en-US", opts);
}
// "5 min ago", "3 h ago", "2 days ago"
function ago(s) {
  const d = new Date(String(s).replace(" ", "T"));
  const sec = (Date.now() - d) / 1000;
  if (sec < 60) return "just now";
  if (sec < 3600) return Math.floor(sec / 60) + " min ago";
  if (sec < 86400) return Math.floor(sec / 3600) + " h ago";
  if (sec < 86400 * 30) return Math.floor(sec / 86400) + " days ago";
  return fmtDate(s);
}
const initials = (name) => String(name || "?").split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
// Picture paths from MySQL are relative to the shop folder (uploads/..., img/...); we are one folder deeper
const imgUrl = (p) => (!p ? "" : /^(https?:|data:)/.test(p) ? p : "../" + p);
// Wait until the user stops typing before searching
function debounce(fn, ms = 300) {
  let t;
  return (...a) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...a), ms);
  };
}

/* ---------- icons (small SVG drawings, stroke = text colour) ---------- */
const ICON_PATHS = {
  dashboard: '<rect x="3" y="3" width="7" height="9" rx="2"/><rect x="14" y="3" width="7" height="5" rx="2"/><rect x="14" y="12" width="7" height="9" rx="2"/><rect x="3" y="16" width="7" height="5" rx="2"/>',
  products: '<path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/>',
  categories: '<path d="M3 7h7l2 3h9v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  orders: '<path d="M6 2h12l2 4v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6z"/><path d="M4 6h16M9 11h6M9 15h6"/>',
  customers: '<circle cx="9" cy="8" r="4"/><path d="M2 21c1-4 4-6 7-6s6 2 7 6"/><path d="M16 4a4 4 0 0 1 0 8M22 21c-.5-2.5-2-4.3-4-5.3"/>',
  inventory: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 4v16"/>',
  coupons: '<path d="M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v3a2 2 0 0 0 0 4v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-3a2 2 0 0 0 0-4z"/><path d="M9 9l6 6M9 15h.01M15 9h.01"/>',
  reports: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  content: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 21V9"/>',
  notifications: '<path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10 21a2 2 0 0 0 4 0"/>',
  staff: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/><path d="M19 3l1.5 1.5L23 2"/>',
  activity: '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3h0a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8v0a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  profile: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
  money: '<circle cx="12" cy="12" r="9"/><path d="M15 9a3 3 0 0 0-3-1.5c-1.7 0-3 .9-3 2.2 0 3 6 1.6 6 4.6 0 1.3-1.3 2.2-3 2.2a3.5 3.5 0 0 1-3-1.5M12 6v1.5M12 16.5V18"/>',
  cart: '<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.7 12.3a2 2 0 0 0 2 1.7h8.6a2 2 0 0 0 2-1.6L22 7H6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  alert: '<path d="M12 3l10 18H2z"/><path d="M12 10v4M12 17h.01"/>',
  out: '<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10z"/>',
  logout: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l-5-5 5-5M5 12h11"/>',
  shop: '<path d="M3 9l1.5-5h15L21 9M3 9v11h18V9M3 9h18M9 20v-6h6v6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>',
  box: '<path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8"/>',
  check: '<path d="M5 12l5 5 9-10"/>',
};
const icon = (name, cls = "svg") =>
  `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATHS[name] || ""}</svg>`;

/* ---------- messages ---------- */
function toast(message, type = "ok") {
  const t = document.createElement("div");
  t.className = "toast" + (type === "error" ? " error" : "");
  t.innerHTML = `${icon(type === "error" ? "alert" : "check")}<span>${esc(message)}</span>`;
  $("#toasts").append(t);
  setTimeout(() => {
    t.classList.add("out");
    setTimeout(() => t.remove(), 350);
  }, type === "error" ? 5000 : 3000);
}

/*
 * openModal({ title, body, wide, footer, onOpen }) shows a dialog and returns
 * { el, close }. body and footer are HTML strings. Escape or a click outside closes it.
 */
function openModal({ title, body, footer = "", size = "", onOpen }) {
  const ov = document.createElement("div");
  ov.className = "overlay";
  ov.innerHTML = `<div class="modal ${size}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <header><h2>${esc(title)}</h2><button class="iconBtn" data-close aria-label="Close">✕</button></header>
    <div class="body">${body}</div>${footer ? `<footer>${footer}</footer>` : ""}</div>`;
  document.body.append(ov);
  const close = () => {
    ov.remove();
    document.removeEventListener("keydown", onKey);
  };
  const onKey = (e) => e.key === "Escape" && close();
  document.addEventListener("keydown", onKey);
  ov.addEventListener("mousedown", (e) => e.target === ov && close());
  $$("[data-close]", ov).forEach((b) => (b.onclick = close));
  const first = $("input, select, textarea", ov);
  if (first) setTimeout(() => first.focus(), 50);
  const m = { el: ov, close };
  if (onOpen) onOpen(m);
  return m;
}

// confirmBox("Delete this?") -> Promise true / false. Used before every destructive action.
function confirmBox(text, { okText = "Delete", danger = true, title = "Are you sure?" } = {}) {
  return new Promise((resolve) => {
    const m = openModal({
      title,
      size: "small",
      body: `<p style="margin:0">${esc(text)}</p>`,
      footer: `<button class="btn ghost" data-close>Cancel</button><button class="btn ${danger ? "danger" : ""}" id="okBtn">${esc(okText)}</button>`,
    });
    const done = (v) => {
      m.close();
      resolve(v);
    };
    $("#okBtn", m.el).onclick = () => done(true);
    $$("[data-close]", m.el).forEach((b) => (b.onclick = () => done(false)));
  });
}

// Run an async action on a button: shows a spinner, shows errors as a toast
async function busy(btn, fn) {
  const label = btn ? btn.innerHTML : "";
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span>';
  }
  try {
    return await fn();
  } catch (e) {
    toast(e.message, "error");
    return undefined;
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = label;
    }
  }
}

// Shown instead of a page the user has no permission for
const deniedHtml = (what) =>
  `<div class="card denied">${icon("lock")}<h2>No access</h2><p class="mute">You do not have permission to open ${esc(what)}. Ask the Main Admin if you need it.</p></div>`;
