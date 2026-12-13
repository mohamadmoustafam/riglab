/*
 * cloud.js - the ONLINE database (Supabase) for the site on GitHub Pages.
 *
 * The site can run in 3 ways:
 *   1. XAMPP (PHP + MySQL on your laptop): api.php answers, everything is saved in MySQL.
 *   2. ONLINE (GitHub Pages): there is no PHP, so the site talks to Supabase, a free
 *      online PostgreSQL database. Accounts, orders, products, prices and stock are
 *      saved there and are the SAME for everybody: a friend creates an account or an
 *      order on his phone and the admin sees it straight away (live updates).
 *   3. Offline demo (no server at all): data/store.json + the browser's storage.
 *
 * cloudApi(action, data) answers the same "actions" as api.php (state, login,
 * register, logout, order_create, ...), so the rest of the site does not need to
 * know which one it is talking to: api() in api.js sends the call to the right place.
 *
 * SECURITY: the key below is the PUBLIC key (made to be used in a browser). It cannot
 * do anything on its own: the database rules (supabase/schema.sql, "Row Level
 * Security") decide who may read or change what. Customers see only their own
 * orders, only staff can change prices or stock, and orders are created by the
 * place_order() function inside the database, which checks the real prices and stock.
 */
const SB_URL = "https://lmjjoewzzjexffuusijb.supabase.co";
const SB_KEY = "sb_publishable_JXNQ0IvnXrBzpQMGCJ6S_Q_8lw-Jq_4";
let sb = null; // the Supabase client, made on first use

function sbClient() {
  if (!sb && window.supabase) sb = window.supabase.createClient(SB_URL, SB_KEY);
  return sb;
}

// ---- turning database rows into the shapes the site already uses ----
const mapUser = (p) =>
  p ? { id: p.id, name: p.name, email: p.email, admin: p.role !== "customer", role: p.role, phone: p.phone, address: p.address } : null;
const mapItem = (p) => {
  const sale = p.sale_price > 0 && p.sale_price < p.price;
  return {
    id: p.id,
    k: p.k,
    name: p.name,
    spec: p.spec,
    description: p.description,
    price: sale ? p.sale_price : p.price, // the price the customer pays
    regular: p.price,
    onSale: sale,
    stock: p.stock,
    img: p.img,
    images: p.images || [],
    custom: p.custom,
    active: p.active,
    featured: p.featured,
    best: p.best_seller,
    isNew: p.new_arrival,
  };
};
const mapOrder = (o) => ({
  no: o.no,
  name: o.name,
  phone: o.phone,
  addr: o.addr,
  email: o.email,
  date: String(o.created_at).slice(0, 10),
  items: o.items || [],
  total: o.total,
  subtotal: o.subtotal,
  shipping: o.shipping,
  discount: o.discount,
  coupon: o.coupon,
  status: o.status,
  pay: o.pay,
  paid: o.paid,
  card: o.card_last4,
  brand: o.brand,
  assembly: o.assembly,
  by: o.created_by,
});

// friendly(message): turns Supabase's error messages into plain sentences
const friendly = (m) =>
  /Invalid login credentials/i.test(m)
    ? "Wrong email or password. Check them and try again."
    : /Email not confirmed/i.test(m)
      ? "Confirm your email first: open the link we sent you, then sign in."
      : /already registered/i.test(m)
        ? "An account with this email already exists. Sign in instead."
        : /rate limit/i.test(m)
          ? "Too many tries. Wait a few minutes and try again."
          : m;
// ok(result): returns the data, or throws the error as a normal Error for try/catch
const ok = ({ data, error }) => {
  if (error) throw new Error(friendly(error.message || String(error)));
  return data;
};

// the signed-in person's profile row (name, role...), or null
async function myProfile() {
  const {
    data: { session },
  } = await sb.auth.getSession();
  if (!session) return null;
  return ok(await sb.from("profiles").select("*").eq("id", session.user.id).maybeSingle());
}

async function cloudApi(action, d = {}) {
  if (!sbClient()) throw new Error("The online database could not be loaded.");
  switch (action) {
    // everything the shop needs when it opens
    case "state": {
      const [prof, prods, sets] = await Promise.all([
        myProfile(),
        sb.from("products").select("*").order("id"),
        sb.from("settings").select("*"),
      ]);
      const S = {};
      ok(sets).forEach((r) => (S[r.k] = r.v));
      let orders = [],
        accounts = [];
      if (prof) {
        // the database rules return only this customer's orders, or every order for staff
        orders = ok(await sb.from("orders").select("*").order("no", { ascending: false }).limit(500)).map(mapOrder);
        if (prof.role !== "customer")
          accounts = ok(await sb.from("profiles").select("id,name,email,role,phone,address,created_at").order("created_at", { ascending: false }));
      }
      SITE.accounts = accounts;
      return {
        server: true,
        cloud: true,
        user: mapUser(prof),
        items: ok(prods).map(mapItem),
        categories: S.categories || [],
        orders,
        settings: S,
        content: S.content || {},
      };
    }
    case "seed":
      return { ok: true }; // the products are already in the online database
    case "register": {
      const r = ok(
        await sb.auth.signUp({
          email: d.email,
          password: d.password,
          options: { data: { name: d.name }, emailRedirectTo: location.origin + location.pathname },
        }),
      );
      if (!r.session) throw new Error("Account created! Open the email we sent you and click the link, then sign in.");
      return { user: mapUser(await myProfile()) };
    }
    case "login": {
      ok(await sb.auth.signInWithPassword({ email: d.email, password: d.password }));
      const p = await myProfile();
      if (p && p.status !== "active") {
        await sb.auth.signOut();
        throw new Error("This account is suspended. Contact the store owner.");
      }
      await sb.from("profiles").update({ last_login: new Date().toISOString() }).eq("id", p.id);
      return { user: mapUser(p) };
    }
    case "logout":
      await sb.auth.signOut();
      return { ok: true };
    // the database checks prices and stock and takes the stock (place_order in schema.sql)
    case "order_create": {
      const row = ok(await sb.rpc("place_order", { o: d.order, parts: d.parts, kits: d.kits || 0, coupon: d.coupon || "" }));
      return { order: mapOrder(Array.isArray(row) ? row[0] : row) };
    }
    case "order_update": {
      const ch = { updated_at: new Date().toISOString() };
      if ("paid" in d) ch.paid = !!d.paid;
      if ("status" in d) ch.status = d.status;
      const rows = ok(await sb.from("orders").update(ch).eq("no", d.no).select("no"));
      if (!rows.length) throw new Error("You do not have permission to change this order.");
      return { ok: true };
    }
    case "item_update": {
      const ch = {};
      if ("price" in d) {
        ch.price = Math.round(d.price);
        ch.sale_price = 0; // a new price replaces any sale price
      }
      if ("stock" in d) ch.stock = Math.max(0, Math.round(d.stock));
      const rows = ok(await sb.from("products").update(ch).eq("id", d.id).select("id"));
      if (!rows.length) throw new Error("You do not have permission to change products.");
      return { ok: true };
    }
    case "product_add": {
      const row = ok(
        await sb
          .from("products")
          .insert({
            id: d.id,
            k: d.k,
            name: d.name,
            spec: d.spec || "",
            price: Math.round(d.price),
            stock: Math.round(d.stock),
            img: d.img || "",
            custom: true,
            sku: "RL-" + String(d.k).toUpperCase() + "-" + String(d.id).toUpperCase(),
          })
          .select()
          .single(),
      );
      return { product: mapItem(row) };
    }
    case "product_delete":
      ok(await sb.from("products").delete().eq("id", d.id));
      return { ok: true };
    case "coupon_check":
      return ok(await sb.rpc("check_coupon", { p_code: d.code, parts: d.parts, kits: d.kits || 0 }));
    default:
      throw new Error("This is not available in the online version.");
  }
}

/*
 * goLive(): LIVE UPDATES. Supabase tells the page whenever a row changes in the
 * orders, products or profiles tables (only rows this person is allowed to see).
 * The page then reloads the data, so a new order or account appears by itself.
 */
let liveOn = false,
  liveTimer = 0;
function goLive() {
  if (liveOn || !sb) return;
  liveOn = true;
  const refresh = () => {
    clearTimeout(liveTimer);
    liveTimer = setTimeout(() => syncServer(), 400); // several changes at once = one reload
  };
  sb.channel("riglab-live")
    .on("postgres_changes", { event: "*", schema: "public", table: "orders" }, (e) => {
      if (e.eventType === "INSERT" && isStaff()) toast(`New order #${e.new.no} from ${e.new.name}`);
      refresh();
    })
    .on("postgres_changes", { event: "*", schema: "public", table: "products" }, refresh)
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "profiles" }, (e) => {
      if (isStaff()) toast(`New account: ${e.new.name || e.new.email}`);
      refresh();
    })
    .subscribe();
  // signing in or out in another tab of the same browser
  sb.auth.onAuthStateChange((ev) => {
    if (ev === "SIGNED_IN" || ev === "SIGNED_OUT") refresh();
  });
}
