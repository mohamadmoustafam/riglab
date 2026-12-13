/*
 * cloud.js - the dashboard's ONLINE mode (the site on GitHub Pages).
 *
 * On XAMPP the dashboard talks to admin/api.php (PHP + MySQL). Online there is no
 * PHP, so every "action" the pages ask for (products.list, orders.status, ...) is
 * answered here, with the online database (Supabase). The answers have exactly the
 * same shape as the PHP ones, so the page files did not need to change.
 *
 * Who may do what is NOT decided here: the database rules (supabase/schema.sql and
 * supabase/admin.sql) check the role and permission switches on every request, and
 * the sensitive work (placing orders, moving stock, order status, transfer of
 * ownership...) runs inside the database as functions.
 *
 * Only used when window.RIGLAB_CLOUD is true (set in admin/index.html).
 */
const CLOUD = !!window.RIGLAB_CLOUD;
const SB = CLOUD && window.supabase
  ? window.supabase.createClient("https://lmjjoewzzjexffuusijb.supabase.co", "sb_publishable_JXNQ0IvnXrBzpQMGCJ6S_Q_8lw-Jq_4")
  : null;

// the permission switches (same list as admin/lib/permissions.php)
const PERMS = {
  "dashboard.view": "View Dashboard", "products.view": "View Products", "products.add": "Add Products",
  "products.edit": "Edit Products", "products.delete": "Delete Products", "categories.manage": "Manage Categories",
  "orders.view": "View Orders", "orders.create": "Create Orders", "orders.edit": "Edit Orders",
  "orders.cancel": "Cancel Orders", "orders.delete": "Delete Orders", "customers.view": "View Customers",
  "customers.edit": "Edit Customers", "inventory.manage": "Manage Inventory", "discounts.manage": "Manage Discounts",
  "analytics.view": "View Analytics", "reports.export": "Export Reports", "content.manage": "Manage Website Content",
  "notifications.view": "View Notifications", "notifications.manage": "Manage Notifications",
  "activity.view": "View Activity Logs", "staff.manage": "Manage Staff (Main Admin only)",
  "settings.manage": "Access Store Settings (Main Admin only)",
};
const OWNER_ONLY = ["staff.manage", "settings.manage"];
const ROLE_LABELS = { admin: "Main Admin", coadmin: "Co-Admin", host: "Host", customer: "Customer" };
const STATUSES = ["Pending", "Confirmed", "Processing", "Shipped", "Delivered", "Cancelled", "Returned"];
const BUILTIN_CATS = ["cpu", "board", "cooler", "ram", "gpu", "ssd", "psu", "case"];
const COUNTED = (o) => o.status !== "Cancelled" && o.status !== "Returned";

let MEP = null; // my profile row

/* ---------- small helpers ---------- */
// q(result): data, or throw the database's error as a normal Error
const q = ({ data, error }) => {
  if (error) throw new Error(error.message.replace(/^.*?: /, "") || "Something went wrong.");
  return data;
};
const all = async (table, cols = "*") => q(await SB.from(table).select(cols).limit(5000));
const permsOfRow = (u) =>
  !u || u.role === "customer" ? [] : u.role === "admin" ? Object.keys(PERMS) : (u.perms || []).filter((p) => PERMS[p] && !OWNER_ONLY.includes(p));
const need = (p) => {
  if (!permsOfRow(MEP).includes(p)) throw new Error(`You do not have permission to do this (${PERMS[p] || p}).`);
};
const needOwner = () => {
  if (!MEP || MEP.role !== "admin") throw new Error("Only the Main Admin can do this.");
};
const log = (action, item = "", oldV = "", newV = "") =>
  SB.rpc("log_activity", {
    p_action: action,
    p_item: String(item),
    p_old: typeof oldV === "string" ? oldV : JSON.stringify(oldV),
    p_new: typeof newV === "string" ? newV : JSON.stringify(newV),
  });
const has = (s, needle) => String(s || "").toLowerCase().includes(String(needle).toLowerCase());
const day = (d) => String(d || "").slice(0, 10);
// page(rows, page, per): one page of a list, like paginate() in PHP
function page(rows, p = 1, per = 20) {
  p = Math.max(1, Number(p) || 1);
  per = Math.min(100, Math.max(5, Number(per) || 20));
  const total = rows.length;
  return { rows: rows.slice((p - 1) * per, p * per), total, page: p, pages: Math.max(1, Math.ceil(total / per)) };
}
const sortBy = (rows, fn, desc) => rows.sort((a, b) => ((fn(a) > fn(b)) - (fn(a) < fn(b))) * (desc ? -1 : 1));
async function settingsMap() {
  const S = {};
  (await all("settings")).forEach((r) => (S[r.k] = r.v));
  return S;
}
const productOut = (p) => ({
  id: p.id, k: p.k, name: p.name, spec: p.spec, description: p.description, price: p.price,
  sale_price: p.sale_price > 0 ? p.sale_price : null, sku: p.sku, stock: p.stock, img: p.img, images: p.images || [],
  featured: p.featured, best_seller: p.best_seller, new_arrival: p.new_arrival, active: p.active, custom: p.custom,
});
const eff = (p) => (p.sale_price > 0 && p.sale_price < p.price ? p.sale_price : p.price);
async function categoriesRows() {
  const S = await settingsMap();
  return (S.categories || []).map((c, i) => ({ ...c, id: c.slug, sort: i, builtin: BUILTIN_CATS.includes(c.slug) }));
}
async function saveCategories(rows) {
  const clean = rows.map((c) => ({ slug: c.slug, name: c.name, description: c.description || "", image: c.image || "", active: c.active !== false }));
  q(await SB.from("settings").upsert({ k: "categories", v: clean }));
}

/* ---------- sales maths (same as admin/lib/stats.php) ---------- */
const isoWeek = (d) => {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const n = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - n);
  const y = t.getUTCFullYear();
  const w = Math.ceil(((t - Date.UTC(y, 0, 1)) / 864e5 + 1) / 7);
  return `${y}-W${String(w).padStart(2, "0")}`;
};
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function salesSeries(orders, period) {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const buckets = new Map();
  let keyOf;
  if (period === "weekly") {
    const start = new Date(now);
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7) - 7 * 11);
    for (let i = 0; i < 12; i++) {
      const d = new Date(start);
      d.setDate(d.getDate() + 7 * i);
      buckets.set(isoWeek(d), { label: `Wk ${MON[d.getMonth()]} ${d.getDate()}`, revenue: 0, orders: 0 });
    }
    keyOf = (d) => isoWeek(d);
  } else if (period === "monthly") {
    for (let i = 11; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      buckets.set(ymd(d).slice(0, 7), { label: `${MON[d.getMonth()]} ${d.getFullYear()}`, revenue: 0, orders: 0 });
    }
    keyOf = (d) => ymd(d).slice(0, 7);
  } else if (period === "yearly") {
    for (let y = now.getFullYear() - 4; y <= now.getFullYear(); y++) buckets.set(String(y), { label: String(y), revenue: 0, orders: 0 });
    keyOf = (d) => String(d.getFullYear());
  } else {
    for (let i = 29; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      buckets.set(ymd(d), { label: `${MON[d.getMonth()]} ${d.getDate()}`, revenue: 0, orders: 0 });
    }
    keyOf = (d) => ymd(d);
  }
  orders.filter(COUNTED).forEach((o) => {
    const b = buckets.get(keyOf(new Date(o.created_at)));
    if (b) {
      b.revenue += o.total;
      b.orders++;
    }
  });
  return [...buckets.values()];
}
const inRange = (o, from, to) => day(o.created_at) >= from && day(o.created_at) <= to;
function productSales(products, orders, from, to, dir, limit) {
  const m = {};
  products.forEach((p) => (m[p.id] = { id: p.id, name: p.name, k: p.k, qty: 0, revenue: 0 }));
  orders.filter((o) => COUNTED(o) && inRange(o, from, to)).forEach((o) =>
    (o.lines || []).forEach((l) => {
      if (m[l.id]) {
        m[l.id].qty += l.qty;
        m[l.id].revenue += l.qty * l.price;
      }
    }),
  );
  const rows = Object.values(m);
  sortBy(rows, (r) => r.qty * 1e9 + r.revenue, dir !== "ASC");
  return rows.slice(0, limit);
}
function categorySales(cats, orders, from, to) {
  const m = {};
  cats.forEach((c) => (m[c.slug] = { slug: c.slug, name: c.name, revenue: 0, qty: 0 }));
  orders.filter((o) => COUNTED(o) && inRange(o, from, to)).forEach((o) =>
    (o.lines || []).forEach((l) => {
      if (m[l.k]) {
        m[l.k].revenue += l.qty * l.price;
        m[l.k].qty += l.qty;
      }
    }),
  );
  return sortBy(Object.values(m), (r) => r.revenue, true);
}
const staffOut = (u) => ({
  id: u.id, name: u.name, email: u.email, username: u.username, role: u.role, roleLabel: ROLE_LABELS[u.role],
  perms: permsOfRow(u), group_id: u.group_id, status: u.status, avatar: u.avatar || "", created_at: u.created_at, last_login: u.last_login,
});

/* ---------- every action of the dashboard ---------- */
const CLOUD_ACTIONS = {
  /* --- signing in --- */
  "auth.me": async () => {
    const { data: { session } } = await SB.auth.getSession();
    if (!session) return { user: null };
    MEP = q(await SB.from("profiles").select("*").eq("id", session.user.id).maybeSingle());
    if (!MEP || MEP.role === "customer" || MEP.status !== "active") return { user: null };
    const S = await settingsMap();
    return {
      user: { id: MEP.id, name: MEP.name, email: MEP.email, username: MEP.username, role: MEP.role, roleLabel: ROLE_LABELS[MEP.role], avatar: MEP.avatar || "" },
      perms: permsOfRow(MEP), csrf: "", store: S.store_name || "RigLab", currency: S.currency || "USD", lbp_rate: Number(S.lbp_rate) || 89500,
    };
  },
  "auth.logout": async () => {
    await log("Signed out", MEP ? MEP.email : "");
    await SB.auth.signOut();
    return { ok: true };
  },

  /* --- overview --- */
  "dashboard.overview": async (d) => {
    need("dashboard.view");
    const [S, products, orders, people, cats] = await Promise.all([settingsMap(), all("products"), all("orders"), all("profiles", "id,name,email,role,created_at"), categoriesRows()]);
    const low = Number(S.low_stock_level ?? 3);
    const customers = people.filter((p) => p.role === "customer");
    const counted = orders.filter(COUNTED);
    const period = ["daily", "weekly", "monthly", "yearly"].includes(d.period) ? d.period : "daily";
    const to = ymd(new Date()), fromD = new Date();
    fromD.setFullYear(fromD.getFullYear() - 1);
    const from = ymd(fromD);
    const alerts = sortBy(products.filter((p) => p.stock <= low), (p) => p.stock)
      .slice(0, 6)
      .map((p) => ({ type: p.stock <= 0 ? "bad" : "warn", text: p.stock <= 0 ? `${p.name} is out of stock` : `${p.name}: only ${p.stock} left`, link: "inventory" }));
    const late = orders.filter((o) => o.status === "Pending" && Date.now() - new Date(o.created_at) > 2 * 864e5).length;
    if (late) alerts.push({ type: "warn", text: `${late} pending order(s) waiting for more than 2 days`, link: "orders" });
    let activity = null;
    if (permsOfRow(MEP).includes("activity.view"))
      activity = q(await SB.from("activity_log").select("user_name,role,action,item,created_at").order("id", { ascending: false }).limit(8));
    return {
      cards: {
        sales: counted.reduce((s, o) => s + (o.lines || []).reduce((a, l) => a + l.qty, 0), 0),
        revenue: counted.reduce((s, o) => s + o.total, 0),
        orders: orders.length,
        products: products.length,
        customers: customers.length,
        pending: orders.filter((o) => o.status === "Pending").length,
        low_stock: products.filter((p) => p.stock > 0 && p.stock <= low).length,
        out_stock: products.filter((p) => p.stock <= 0).length,
      },
      series: salesSeries(orders, period),
      period,
      best: productSales(products, orders, from, to, "DESC", 5),
      byCategory: categorySales(cats, orders, from, to),
      recentOrders: sortBy([...orders], (o) => o.no, true).slice(0, 6),
      recentCustomers: sortBy([...customers], (c) => c.created_at, true).slice(0, 6),
      activity,
      alerts,
    };
  },

  /* --- products --- */
  "products.list": async (d) => {
    need("products.view");
    const S = await settingsMap();
    const low = Number(S.low_stock_level ?? 3);
    let rows = (await all("products")).filter(
      (p) =>
        (!d.q || has(p.name, d.q) || has(p.sku, d.q) || has(p.spec, d.q)) &&
        (!d.category || p.k === d.category) &&
        (d.status !== "active" || p.active) &&
        (d.status !== "inactive" || !p.active) &&
        (d.stock !== "low" || (p.stock > 0 && p.stock <= low)) &&
        (d.stock !== "out" || p.stock <= 0) &&
        (!["featured", "best_seller", "new_arrival"].includes(d.flag) || p[d.flag]),
    );
    const keys = { name: (p) => p.name.toLowerCase(), price: eff, stock: (p) => p.stock, newest: (p) => p.created_at, category: (p) => p.k };
    sortBy(rows, keys[d.sort] || keys.name, d.dir === "desc");
    const res = page(rows.map(productOut), d.page, d.per);
    res.low = low;
    return res;
  },
  "products.get": async (d) => {
    need("products.view");
    const p = q(await SB.from("products").select("*").eq("id", d.id).maybeSingle());
    if (!p) throw new Error("Product not found.");
    return { product: productOut(p) };
  },
  "products.save": async (d) => {
    const isNew = !d.id;
    need(isNew ? "products.add" : "products.edit");
    const name = String(d.name || "").trim(), price = Math.round(d.price), stock = Math.round(d.stock || 0);
    const sale = d.sale_price === "" || d.sale_price == null ? 0 : Math.round(d.sale_price);
    if (name.length < 2) throw new Error("Enter the product name.");
    if (!(price >= 1)) throw new Error("The regular price must be at least $1.");
    if (sale && (sale < 1 || sale >= price)) throw new Error("The discounted price must be lower than the regular price.");
    if (stock < 0) throw new Error("The stock cannot be negative.");
    if (!(await categoriesRows()).some((c) => c.slug === d.k)) throw new Error("Choose a valid category.");
    const images = (d.images || []).filter(Boolean).slice(0, 8);
    const f = {
      name, k: d.k, spec: d.spec || "", description: d.description || "", price, sale_price: sale, sku: d.sku || "",
      img: images[0] || "", images, featured: !!d.featured, best_seller: !!d.best_seller, new_arrival: !!d.new_arrival, active: !!d.active,
    };
    if (isNew) {
      const id = "c" + Date.now().toString(36);
      if (!f.sku) f.sku = "RL-" + d.k.toUpperCase() + "-" + id.toUpperCase();
      q(await SB.from("products").insert({ id, ...f, stock: 0, custom: true }));
      if (stock > 0) q(await SB.rpc("update_stock", { p_id: id, p_qty: stock, p_mode: "set", p_reason: "New product" }));
      await log("Added product", name, "", { price, stock, category: d.k });
      return { id };
    }
    const old = q(await SB.from("products").select("*").eq("id", d.id).maybeSingle());
    if (!old) throw new Error("Product not found.");
    if (!old.custom && d.k !== old.k) throw new Error("Built-in products cannot change category (the 3D builder uses them).");
    const rows = q(await SB.from("products").update(f).eq("id", d.id).select("id"));
    if (!rows.length) throw new Error("You do not have permission to edit products.");
    if (stock !== old.stock) q(await SB.rpc("update_stock", { p_id: d.id, p_qty: stock, p_mode: "set", p_reason: "Edited in product form" }));
    const was = {}, now = {};
    ["name", "price", "sale_price", "sku", "featured", "best_seller", "new_arrival", "active", "spec", "k"].forEach((k) => {
      if (String(old[k]) !== String(f[k])) {
        was[k] = old[k];
        now[k] = f[k];
      }
    });
    if (Object.keys(now).length) await log("price" in now || "sale_price" in now ? "Changed product price" : "Edited product", name, was, now);
    return { id: d.id };
  },
  "products.toggle": async (d) => {
    need("products.edit");
    if (!["active", "featured", "best_seller", "new_arrival"].includes(d.field)) throw new Error("Unknown switch.");
    const rows = q(await SB.from("products").update({ [d.field]: !!d.value }).eq("id", d.id).select("name"));
    if (rows[0]) await log("Changed product setting", rows[0].name, { [d.field]: !d.value }, { [d.field]: !!d.value });
    return { ok: true };
  },
  "products.delete": async (d) => {
    need("products.delete");
    const p = q(await SB.from("products").select("*").eq("id", d.id).maybeSingle());
    if (!p) throw new Error("Product not found.");
    if (!p.custom) throw new Error("Built-in products are used by the 3D builder and cannot be deleted. Set them to Inactive instead.");
    q(await SB.from("products").delete().eq("id", d.id));
    await log("Deleted product", p.name, { price: p.price, stock: p.stock }, "");
    return { ok: true };
  },

  /* --- categories (kept as one list in settings) --- */
  "categories.list": async () => {
    const perms = permsOfRow(MEP);
    if (!perms.includes("categories.manage") && !perms.includes("products.view")) need("categories.manage");
    const [cats, products] = await Promise.all([categoriesRows(), all("products", "k")]);
    return { rows: cats.map((c) => ({ ...c, active: c.active !== false, products: products.filter((p) => p.k === c.slug).length })) };
  },
  "categories.save": async (d) => {
    need("categories.manage");
    const name = String(d.name || "").trim();
    if (name.length < 2) throw new Error("Enter the category name.");
    const cats = await categoriesRows();
    const row = { name, description: d.description || "", image: d.image || "", active: !!d.active };
    if (!d.id) {
      let slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30) || "category";
      if (cats.some((c) => c.slug === slug)) slug += "-" + Date.now().toString(36).slice(-3);
      cats.push({ slug, ...row });
      await saveCategories(cats);
      await log("Added category", name);
      return { id: slug };
    }
    const c = cats.find((x) => x.slug === d.id);
    if (!c) throw new Error("Category not found.");
    const was = { name: c.name, active: c.active };
    Object.assign(c, row);
    await saveCategories(cats);
    await log("Edited category", name, was, { name, active: row.active });
    return { id: d.id };
  },
  "categories.reorder": async (d) => {
    need("categories.manage");
    const cats = await categoriesRows();
    const order = (d.ids || []).map(String);
    sortBy(cats, (c) => (order.indexOf(c.slug) + 1 || 999));
    await saveCategories(cats);
    await log("Reordered categories");
    return { ok: true };
  },
  "categories.delete": async (d) => {
    need("categories.manage");
    const cats = await categoriesRows();
    const c = cats.find((x) => x.slug === d.id);
    if (!c) throw new Error("Category not found.");
    if (c.builtin) throw new Error("This category is used by the 3D builder and cannot be deleted. You can switch it off instead.");
    const n = (await all("products", "k")).filter((p) => p.k === c.slug).length;
    if (n) throw new Error(`Move or delete the ${n} product(s) in this category first.`);
    await saveCategories(cats.filter((x) => x !== c));
    await log("Deleted category", c.name);
    return { ok: true };
  },

  /* --- orders --- */
  "orders.list": async (d) => {
    need("orders.view");
    const qq = String(d.q || "").trim().replace(/^#/, "");
    let rows = (await all("orders")).filter(
      (o) =>
        (!qq || String(o.no) === qq || has(o.name, qq) || has(o.phone, qq) || has(o.email, qq)) &&
        (!STATUSES.includes(d.status) || o.status === d.status) &&
        (!d.from || day(o.created_at) >= d.from) &&
        (!d.to || day(o.created_at) <= d.to) &&
        (d.paid !== "yes" || o.paid) &&
        (d.paid !== "no" || !o.paid),
    );
    if (d.sort === "oldest") sortBy(rows, (o) => o.no);
    else if (d.sort === "total") sortBy(rows, (o) => o.total, true);
    else sortBy(rows, (o) => o.no, true);
    const res = page(rows, d.page, d.per);
    res.statuses = STATUSES;
    return res;
  },
  "orders.get": async (d) => {
    need("orders.view");
    const o = q(await SB.from("orders").select("*").eq("no", d.no).maybeSingle());
    if (!o) throw new Error("Order not found.");
    return {
      order: {
        ...o,
        lines: o.items || [],
        products: (o.lines || []).map((l) => ({ product_id: l.id, name: l.name, k: l.k, qty: l.qty, unit_price: l.price })),
        canSeeCustomer: permsOfRow(MEP).includes("customers.view"),
      },
      statuses: STATUSES,
    };
  },
  "orders.status": async (d) => {
    q(await SB.rpc("set_order_status", { p_no: d.no, p_status: d.status }));
    return { ok: true };
  },
  "orders.paid": async (d) => {
    need("orders.edit");
    const rows = q(await SB.from("orders").update({ paid: !!d.paid, updated_at: new Date().toISOString() }).eq("no", d.no).select("no"));
    if (!rows.length) throw new Error("Order not found.");
    await log("Changed payment status", `Order #${d.no}`, d.paid ? "Unpaid" : "Paid", d.paid ? "Paid" : "Unpaid");
    return { ok: true };
  },
  "orders.notes": async (d) => {
    need("orders.edit");
    q(await SB.from("orders").update({ notes: String(d.notes || "").slice(0, 2000), updated_at: new Date().toISOString() }).eq("no", d.no));
    await log("Edited order notes", `Order #${d.no}`, "", d.notes || "");
    return { ok: true };
  },
  "orders.delete": async (d) => {
    q(await SB.rpc("delete_order", { p_no: d.no }));
    return { ok: true };
  },
  "orders.create": async (d) => {
    need("orders.create");
    if (!d.name || String(d.phone || "").replace(/\D/g, "").length < 7 || String(d.addr || "").length < 4)
      throw new Error("Enter the customer name, a valid phone number and the address.");
    const parts = {};
    (d.lines || []).forEach((l) => (parts[l.id] = (parts[l.id] || 0) + Math.max(1, Number(l.qty) || 1)));
    if (!Object.keys(parts).length) throw new Error("Add at least one product.");
    const r = q(
      await SB.rpc("place_order", {
        o: { name: d.name, phone: d.phone, addr: d.addr, pay: d.pay || "cod", paid: !!d.paid, status: d.status || "Pending", notes: d.notes || "" },
        parts,
        kits: 0,
        coupon: d.coupon || "",
      }),
    );
    return { no: (Array.isArray(r) ? r[0] : r).no };
  },

  /* --- customers --- */
  "customers.list": async (d) => {
    need("customers.view");
    const [people, orders] = await Promise.all([all("profiles"), all("orders", "user_id,total,status")]);
    let rows = people
      .filter((u) => u.role === "customer")
      .map((u) => {
        const mine = orders.filter((o) => o.user_id === u.id);
        return {
          id: u.id, name: u.name, email: u.email, phone: u.phone, address: u.address, status: u.status, created_at: u.created_at,
          last_login: u.last_login, orders: mine.length, spent: mine.filter(COUNTED).reduce((s, o) => s + o.total, 0),
        };
      })
      .filter(
        (u) =>
          (!d.q || has(u.name, d.q) || has(u.email, d.q) || has(u.phone, d.q)) &&
          (d.status !== "suspended" || u.status === "suspended") &&
          (d.has !== "orders" || u.orders > 0) &&
          (d.has !== "none" || u.orders === 0),
      );
    const keys = { newest: [(u) => u.created_at, true], name: [(u) => u.name.toLowerCase(), false], spent: [(u) => u.spent, true], orders: [(u) => u.orders, true] };
    const [fn, desc] = keys[d.sort] || keys.newest;
    sortBy(rows, fn, desc);
    return page(rows, d.page, d.per);
  },
  "customers.get": async (d) => {
    need("customers.view");
    const u = q(await SB.from("profiles").select("id,name,email,phone,address,status,created_at,last_login,role").eq("id", d.id).maybeSingle());
    if (!u || u.role !== "customer") throw new Error("Customer not found.");
    const orders = q(await SB.from("orders").select("no,total,status,pay,paid,created_at,addr,phone").eq("user_id", d.id).order("no", { ascending: false }));
    const spent = orders.filter(COUNTED).reduce((s, o) => s + o.total, 0);
    const addresses = [...new Set([u.address, ...orders.map((o) => o.addr)].filter(Boolean))];
    return { customer: u, orders, spent, addresses };
  },
  "customers.save": async (d) => {
    need("customers.edit");
    const old = q(await SB.from("profiles").select("name,email,phone,address,status").eq("id", d.id).maybeSingle());
    if (!old) throw new Error("Customer not found.");
    const ch = { name: String(d.name || "").trim(), phone: d.phone || "", address: d.address || "" };
    if (!ch.name) throw new Error("Enter a name.");
    const status = d.status === "suspended" ? "suspended" : "active";
    if (status !== old.status) ch.status = status; // only the Main Admin may change this (database rule)
    q(await SB.from("profiles").update(ch).eq("id", d.id));
    await log("Edited customer", ch.name, old, ch);
    return { ok: true };
  },

  /* --- inventory --- */
  "inventory.list": async (d) => {
    need("inventory.manage");
    const [S, products] = await Promise.all([settingsMap(), all("products", "id,name,sku,k,stock,active")]);
    const low = Number(S.low_stock_level ?? 3);
    let rows = products.filter(
      (p) =>
        (!d.q || has(p.name, d.q) || has(p.sku, d.q)) &&
        (d.level !== "low" || (p.stock > 0 && p.stock <= low)) &&
        (d.level !== "out" || p.stock <= 0) &&
        (!d.category || p.k === d.category),
    );
    if (d.sort === "name") sortBy(rows, (p) => p.name.toLowerCase());
    else sortBy(rows, (p) => p.stock * 1e6 + p.name.charCodeAt(0));
    const res = page(rows, d.page, d.per || 25);
    res.low = low;
    res.counts = {
      low: products.filter((p) => p.stock > 0 && p.stock <= low).length,
      out: products.filter((p) => p.stock <= 0).length,
      units: products.reduce((s, p) => s + p.stock, 0),
    };
    return res;
  },
  "inventory.update": async (d) => {
    const n = q(await SB.rpc("update_stock", { p_id: d.id, p_qty: Math.round(d.qty || 0), p_mode: d.mode === "add" ? "add" : "set", p_reason: d.reason || "" }));
    return { stock: n };
  },
  "inventory.log": async (d) => {
    need("inventory.manage");
    let rows = q(await SB.from("stock_log").select("*").order("id", { ascending: false }).limit(2000));
    rows = rows.filter((r) => (!d.product || r.product_id === d.product) && (!d.q || has(r.product_name, d.q) || has(r.reason, d.q) || has(r.user_name, d.q)));
    return page(rows, d.page, d.per || 25);
  },

  /* --- discount codes --- */
  "coupons.list": async () => {
    need("discounts.manage");
    const [rows, orders] = await Promise.all([q(await SB.from("coupons").select("*").order("id", { ascending: false })), all("orders", "coupon,discount")]);
    const today = ymd(new Date());
    return {
      rows: rows.map((c) => ({
        ...c,
        discount_given: orders.filter((o) => o.coupon === c.code).reduce((s, o) => s + o.discount, 0),
        state: !c.active ? "Inactive" : c.expires && c.expires < today ? "Expired" : c.max_uses && c.used >= c.max_uses ? "Used up" : "Active",
      })),
    };
  },
  "coupons.save": async (d) => {
    need("discounts.manage");
    const code = String(d.code || "").toUpperCase().replace(/[^A-Z0-9_-]/g, "");
    const type = d.type === "fixed" ? "fixed" : "percent";
    const value = Math.round(d.value || 0);
    if (code.length < 3) throw new Error("The code needs at least 3 letters or numbers.");
    if (value < 1 || (type === "percent" && value > 100)) throw new Error(type === "percent" ? "The percentage must be between 1 and 100." : "The amount must be at least $1.");
    const row = { code, type, value, min_order: Math.max(0, Math.round(d.min_order || 0)), max_uses: Math.max(0, Math.round(d.max_uses || 0)), expires: d.expires || null, active: !!d.active };
    if (d.id) {
      q(await SB.from("coupons").update(row).eq("id", d.id));
      await log("Edited coupon", code, "", row);
      return { id: d.id };
    }
    const r = q(await SB.from("coupons").insert(row).select("id").single());
    await log("Created coupon", code, "", (type === "percent" ? value + "%" : "$" + value) + " off");
    return { id: r.id };
  },
  "coupons.delete": async (d) => {
    need("discounts.manage");
    const c = q(await SB.from("coupons").select("code").eq("id", d.id).maybeSingle());
    if (!c) throw new Error("Coupon not found.");
    q(await SB.from("coupons").delete().eq("id", d.id));
    await log("Deleted coupon", c.code);
    return { ok: true };
  },
  "coupons.uses": async (d) => {
    need("discounts.manage");
    const c = q(await SB.from("coupons").select("code").eq("id", d.id).maybeSingle());
    if (!c) return { rows: [] };
    const rows = q(await SB.from("orders").select("no,discount,created_at,name").eq("coupon", c.code).order("no", { ascending: false }));
    return { rows: rows.map((o) => ({ order_no: o.no, amount: o.discount, created_at: o.created_at, name: o.name })) };
  },

  /* --- reports --- */
  "reports.summary": async (d) => {
    need("analytics.view");
    if (d.export) {
      need("reports.export");
      await log("Exported report", `${d.from || ""} to ${d.to || ""}`, "", String(d.export).toUpperCase());
      return { ok: true };
    }
    const iso = /^\d{4}-\d{2}-\d{2}$/;
    const t = new Date(), f = new Date();
    f.setDate(f.getDate() - 29);
    const from = iso.test(d.from || "") ? d.from : ymd(f), to = iso.test(d.to || "") ? d.to : ymd(t);
    const group = ["day", "week", "month", "year"].includes(d.group) ? d.group : "day";
    const [orders, products, people, cats] = await Promise.all([all("orders"), all("products"), all("profiles", "id,role,created_at"), categoriesRows()]);
    const keyOf = (o) => {
      const dt = new Date(o.created_at);
      return group === "week" ? isoWeek(dt) : group === "month" ? ymd(dt).slice(0, 7) : group === "year" ? String(dt.getFullYear()) : ymd(dt);
    };
    const sold = orders.filter((o) => !((o.status === "Cancelled" || o.status === "Returned") && !o.paid) && inRange(o, from, to));
    const g = {};
    sold.forEach((o) => {
      const k = keyOf(o);
      const r = (g[k] = g[k] || { period: k, orders: 0, gross: 0, discounts: 0, shipping: 0, refunds: 0 });
      r.orders++;
      r.gross += o.subtotal;
      r.discounts += o.discount;
      r.shipping += o.shipping;
      r.refunds += o.refunded || 0;
    });
    const rows = sortBy(Object.values(g), (r) => r.period);
    const tot = { orders: 0, gross: 0, discounts: 0, shipping: 0, refunds: 0, net: 0 };
    rows.forEach((r) => {
      r.net = r.gross - r.discounts + r.shipping - r.refunds;
      for (const k in tot) tot[k] += r[k];
    });
    tot.average = tot.orders ? Math.round(tot.net / tot.orders) : 0;
    const counted = orders.filter((o) => COUNTED(o) && inRange(o, from, to));
    tot.items = counted.reduce((s, o) => s + (o.lines || []).reduce((a, l) => a + l.qty, 0), 0);
    const buyers = {};
    counted.filter((o) => o.user_id).forEach((o) => (buyers[o.user_id] = (buyers[o.user_id] || 0) + 1));
    const top = {};
    counted.forEach((o) => {
      const k = o.name + "|" + o.phone;
      top[k] = top[k] || { name: o.name, orders: 0, spent: 0 };
      top[k].orders++;
      top[k].spent += o.total;
    });
    const customers = people.filter((p) => p.role === "customer");
    return {
      from, to, group, rows, totals: tot,
      best: productSales(products, orders, from, to, "DESC", 10),
      least: productSales(products, orders, from, to, "ASC", 10),
      categories: categorySales(cats, orders, from, to),
      customers: {
        total: customers.length,
        new: customers.filter((c) => inRange(c, from, to)).length,
        buyers: Object.keys(buyers).length,
        repeat: Object.values(buyers).filter((n) => n > 1).length,
        guest_orders: counted.filter((o) => !o.user_id).length,
        top: sortBy(Object.values(top), (r) => r.spent, true).slice(0, 5),
      },
      canExport: permsOfRow(MEP).includes("reports.export"),
    };
  },

  /* --- website content --- */
  "content.get": async () => {
    need("content.manage");
    const S = await settingsMap();
    const products = sortBy(await all("products", "id,name,k,featured,best_seller,new_arrival,active"), (p) => p.k + p.name);
    return { content: S.content || {}, products };
  },
  "content.save": async (d) => {
    need("content.manage");
    const c = d.content || {};
    for (const url of Object.values(c.social || {})) if (url && !/^https?:\/\//.test(url)) throw new Error("Social links must start with https://");
    q(await SB.from("settings").upsert({ k: "content", v: c }));
    await log("Edited website content", "Website");
    return { content: c };
  },
  "content.flag": async (d) => {
    need("content.manage");
    if (!["featured", "best_seller", "new_arrival"].includes(d.field)) throw new Error("Unknown switch.");
    q(await SB.from("products").update({ [d.field]: !!d.value }).eq("id", d.id));
    return { ok: true };
  },

  /* --- notifications --- */
  "notifications.list": async (d) => {
    need("notifications.view");
    const rows = q(await SB.from("notifications").select("*").order("id", { ascending: false }).limit(Math.min(200, Math.max(5, d.limit || 50))));
    const me = MEP.id;
    const out = rows.map((n) => ({ ...n, is_read: (n.read_by || []).includes(me) })).filter((n) => d.filter !== "unread" || !n.is_read);
    const unread = (await CLOUD_ACTIONS["notifications.count"]()).unread;
    return { rows: out, unread, canManage: permsOfRow(MEP).includes("notifications.manage") };
  },
  "notifications.count": async () => {
    if (!permsOfRow(MEP).includes("notifications.view")) return { unread: 0 };
    const rows = q(await SB.from("notifications").select("read_by").limit(1000));
    return { unread: rows.filter((n) => !(n.read_by || []).includes(MEP.id)).length };
  },
  "notifications.read": async (d) => {
    q(await SB.rpc("mark_read", { p_id: d.all ? null : d.id }));
    return { ok: true };
  },
  "notifications.delete": async (d) => {
    need("notifications.manage");
    if (d.all) {
      q(await SB.from("notifications").delete().gt("id", 0));
      await log("Cleared all notifications");
    } else q(await SB.from("notifications").delete().eq("id", d.id));
    return { ok: true };
  },

  /* --- activity log --- */
  "activity.list": async (d) => {
    need("activity.view");
    let rows = q(await SB.from("activity_log").select("*").order("id", { ascending: false }).limit(3000));
    rows = rows.filter(
      (r) =>
        (!d.q || has(r.action, d.q) || has(r.item, d.q) || has(r.user_name, d.q)) &&
        (!["admin", "coadmin", "host", "customer"].includes(d.role) || r.role === d.role) &&
        (!d.user || r.user_id === d.user) &&
        (!d.from || day(r.created_at) >= d.from) &&
        (!d.to || day(r.created_at) <= d.to),
    );
    const res = page(rows, d.page, d.per || 30);
    res.users = sortBy((await all("profiles", "id,name,role")).filter((u) => u.role !== "customer"), (u) => u.name);
    return res;
  },

  /* --- store settings (Main Admin) --- */
  "settings.get": async () => {
    needOwner();
    const S = await settingsMap();
    const keys = ["store_name", "store_description", "store_email", "store_phone", "store_address", "store_logo", "currency", "lbp_rate", "shipping_fee",
      "free_shipping_over", "payment_methods", "stock_mode", "low_stock_level", "session_minutes", "min_password", "max_login_attempts"];
    const out = {};
    keys.forEach((k) => (out[k] = S[k] ?? ""));
    out.payment_methods = Array.isArray(S.payment_methods) ? S.payment_methods : [];
    return { settings: out };
  },
  "settings.save": async (d) => {
    needOwner();
    const s = d.settings || {};
    const num = (k, min, max) => Math.max(min, Math.min(max, Math.round(Number(s[k]) || min)));
    const methods = (s.payment_methods || []).filter((m) => ["card", "cod", "pos", "whish", "omt", "bank"].includes(m));
    if (!methods.length) throw new Error("Keep at least one payment method.");
    if (s.store_email && !/^\S+@\S+\.\S+$/.test(s.store_email)) throw new Error("The store email is not valid.");
    const v = {
      store_name: String(s.store_name || "").trim() || "RigLab", store_description: s.store_description || "", store_email: s.store_email || "",
      store_phone: s.store_phone || "", store_address: s.store_address || "", store_logo: s.store_logo || "",
      currency: s.currency === "LBP" ? "LBP" : "USD", lbp_rate: num("lbp_rate", 1, 1e7), shipping_fee: num("shipping_fee", 0, 10000),
      free_shipping_over: num("free_shipping_over", 0, 1e6), payment_methods: methods, stock_mode: s.stock_mode === "confirm" ? "confirm" : "order",
      low_stock_level: num("low_stock_level", 0, 1000), session_minutes: num("session_minutes", 5, 1440), min_password: num("min_password", 6, 64),
      max_login_attempts: num("max_login_attempts", 3, 50),
    };
    q(await SB.from("settings").upsert(Object.entries(v).map(([k, val]) => ({ k, v: val }))));
    await log("Changed store settings", "Settings");
    return { ok: true };
  },

  /* --- my profile --- */
  "profile.get": async () => {
    const S = await settingsMap();
    return {
      profile: { name: MEP.name, email: MEP.email, username: MEP.username, avatar: MEP.avatar || "", role: ROLE_LABELS[MEP.role], last_login: MEP.last_login },
      min: Number(S.min_password) || 8,
    };
  },
  "profile.save": async (d) => {
    const name = String(d.name || "").trim();
    if (name.length < 2) throw new Error("Enter your name.");
    q(await SB.from("profiles").update({ name, avatar: d.avatar || "" }).eq("id", MEP.id));
    await log("Edited own profile", MEP.email, MEP.name, name);
    MEP.name = name;
    return { ok: true, avatar: d.avatar || "" };
  },
  "profile.password": async (d) => {
    const S = await settingsMap();
    const min = Number(S.min_password) || 8;
    const { error } = await SB.auth.signInWithPassword({ email: MEP.email, password: d.current || "" });
    if (error) throw new Error("Your current password is wrong.");
    if (String(d.new || "").length < min) throw new Error(`The new password must have at least ${min} characters.`);
    q(await SB.auth.updateUser({ password: d.new }));
    await log("Changed own password", MEP.email);
    return { ok: true };
  },

  /* --- staff (Main Admin) --- */
  "staff.list": async () => {
    needOwner();
    const order = { admin: 0, coadmin: 1, host: 2 };
    const rows = (await all("profiles")).filter((u) => u.role !== "customer");
    sortBy(rows, (u) => order[u.role] + u.name.toLowerCase());
    const groups = q(await SB.from("perm_groups").select("*").order("name"));
    return {
      rows: rows.map(staffOut),
      groups,
      permissions: Object.entries(PERMS).map(([key, label]) => ({ key, label, ownerOnly: OWNER_ONLY.includes(key) })),
    };
  },
  /*
   * New staff member ONLINE: the person first creates a normal account on the shop
   * (Sign in -> Create account) with their own password. Here the Main Admin types
   * that email, and the account becomes a Co-Admin or Host with the chosen switches.
   */
  "staff.save": async (d) => {
    needOwner();
    const email = String(d.email || "").trim().toLowerCase();
    const name = String(d.name || "").trim();
    const username = String(d.username || "").toLowerCase().replace(/[^a-z0-9_.-]/g, "");
    if (name.length < 2) throw new Error("Enter the full name.");
    if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error("Enter a valid email address.");
    if (username.length < 3) throw new Error("The username needs at least 3 characters (letters, numbers, . _ -).");
    const row = {
      name, username, role: d.role === "coadmin" ? "coadmin" : "host",
      perms: (d.perms || []).filter((p) => PERMS[p] && !OWNER_ONLY.includes(p)),
      group_id: d.group_id ? Number(d.group_id) : null, status: d.status === "suspended" ? "suspended" : "active", avatar: d.avatar || "",
    };
    let target;
    if (d.id) target = q(await SB.from("profiles").select("*").eq("id", d.id).maybeSingle());
    else {
      target = q(await SB.from("profiles").select("*").eq("email", email).maybeSingle());
      if (!target)
        throw new Error(`No account uses ${email} yet. Online, the person first creates an account on the shop (Sign in → Create account), then you add them here.`);
    }
    if (!target) throw new Error("Staff member not found.");
    if (target.role === "admin") throw new Error("The Main Admin account cannot be changed here.");
    q(await SB.from("profiles").update(row).eq("id", target.id));
    await log(d.id ? "Changed staff permissions" : "Created staff account", `${name} (${email})`, { role: ROLE_LABELS[target.role] }, { role: ROLE_LABELS[row.role], permissions: row.perms });
    return { id: target.id, invite: null };
  },
  "staff.status": async (d) => {
    needOwner();
    const status = d.status === "suspended" ? "suspended" : "active";
    const r = q(await SB.from("profiles").update({ status }).eq("id", d.id).neq("role", "admin").select("name"));
    if (!r.length) throw new Error("Staff member not found.");
    await log(status === "suspended" ? "Suspended staff account" : "Activated staff account", r[0].name);
    return { ok: true };
  },
  // online the account itself is kept (it was made by the person); it goes back to being a customer
  "staff.delete": async (d) => {
    needOwner();
    const r = q(await SB.from("profiles").update({ role: "customer", perms: [], group_id: null }).eq("id", d.id).neq("role", "admin").select("name,email"));
    if (!r.length) throw new Error("Staff member not found.");
    await log("Removed staff access", `${r[0].name} (${r[0].email})`);
    return { ok: true };
  },
  "staff.reset": async (d) => {
    needOwner();
    const u = q(await SB.from("profiles").select("email,name").eq("id", d.id).maybeSingle());
    if (!u) throw new Error("Staff member not found.");
    q(await SB.auth.resetPasswordForEmail(u.email, { redirectTo: location.origin + location.pathname.replace(/admin\/.*$/, "") }));
    await log("Sent password reset email", u.name);
    throw new Error(`Online we cannot set someone else's password. A password reset email was sent to ${u.email}.`);
  },
  "staff.group_save": async (d) => {
    needOwner();
    const name = String(d.name || "").trim();
    if (name.length < 2) throw new Error("Enter the group name.");
    const perms = (d.perms || []).filter((p) => PERMS[p] && !OWNER_ONLY.includes(p));
    if (d.id) q(await SB.from("perm_groups").update({ name, perms }).eq("id", d.id));
    else d.id = q(await SB.from("perm_groups").insert({ name, perms }).select("id").single()).id;
    await log(d.id ? "Saved permission group" : "Created permission group", name, "", perms);
    return { id: d.id };
  },
  "staff.group_delete": async (d) => {
    needOwner();
    q(await SB.from("profiles").update({ group_id: null }).eq("group_id", d.id));
    q(await SB.from("perm_groups").delete().eq("id", d.id));
    await log("Deleted permission group", String(d.id));
    return { ok: true };
  },
  "staff.transfer": async (d) => {
    needOwner();
    const { error } = await SB.auth.signInWithPassword({ email: MEP.email, password: d.password || "" });
    if (error) throw new Error("Your password is wrong.");
    q(await SB.rpc("transfer_owner", { p_target: d.id }));
    return { ok: true };
  },
};

async function cloudCall(action, data) {
  const fn = CLOUD_ACTIONS[action];
  if (!fn) throw new Error("This is not available in the online version.");
  if (!MEP && action !== "auth.me") await CLOUD_ACTIONS["auth.me"]();
  if (!MEP && action !== "auth.me") {
    location.href = "../#login";
    throw new Error("Please sign in again.");
  }
  return fn(data || {});
}

/*
 * Live updates in the dashboard: a new order, account or notification refreshes
 * the bell, and the page that is open is redrawn (orders / customers / dashboard).
 */
function cloudLive() {
  if (!SB) return;
  let t = 0;
  const redraw = () => {
    clearTimeout(t);
    t = setTimeout(() => {
      refreshBell();
      if (["dashboard", "orders", "customers", "inventory", "notifications"].includes(current)) route();
    }, 600);
  };
  SB.channel("admin-live")
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "orders" }, (e) => {
      toast(`New order #${e.new.no} from ${e.new.name}`);
      redraw();
    })
    .on("postgres_changes", { event: "UPDATE", schema: "public", table: "orders" }, redraw)
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "profiles" }, (e) => {
      toast(`New account: ${e.new.name || e.new.email}`);
      redraw();
    })
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications" }, redraw)
    .subscribe();
}
