/*
 * state.js - the data the whole site shares while it is open, and saving it.
 *
 *   build  the PC currently in the builder: { cpu: "r5", board: "b650", ... }
 *   look   how the case looks: colour, RGB colour, clear or smoked glass
 *   tab    which category tab is open in the builder
 *   cart   lines in the cart: { type: "part", id, q } or { type: "build", b: {...}, q }
 *          (q = quantity)
 *   user   who is signed in: { name, email, admin } or null
 *   orders all orders this browser knows about (admin: everyone's)
 *   done   the order just placed (to show the "Order placed" screen once)
 *   draft  lines of the order the admin is creating for a customer
 */

// Start with the "Balanced 1440p" ready build in the builder.
let build = { ...BUILDS[1].parts },
  look = { color: "black", rgb: "blue", glass: "clear" },
  tab = "gpu",
  cart = [],
  user = null,
  orders = [],
  done = null,
  draft = [];
/*
 * sampleOrders(): 12 fake orders so the admin dashboard and its chart are not empty
 * in the offline demo. (With XAMPP the real orders from MySQL replace them.)
 */
const sampleOrders = () => {
  const names = [
      ["Karim H.", "03 214 876", "Hamra, Beirut"],
      ["Lea M.", "71 552 109", "Jounieh"],
      ["Omar S.", "76 330 482", "Saida"],
      ["Maya K.", "03 908 115", "Achrafieh, Beirut"],
      ["Rami D.", "70 145 662", "Zahle"],
      ["Nour A.", "81 776 204", "Tripoli"],
      ["Hadi F.", "03 441 590", "Baabda"],
      ["Sara T.", "71 690 337", "Jbeil"],
      ["Ziad R.", "76 512 908", "Tyre"],
      ["Rita B.", "03 287 451", "Dbayeh"],
      ["Ali N.", "70 833 126", "Nabatieh"],
      ["Yara J.", "81 204 775", "Aley"],
    ],
    st = ["Delivered", "Delivered", "Shipped", "Pending"];
  return names.map(([n, ph, ad], i) => {
    const b = BUILDS[i % 4],
      t = total(b.parts);
    return {
      no: 1040 + i,
      name: n,
      phone: ph,
      addr: ad,
      email: "",
      date: today(Math.round((11 - i) * 1.2)),
      items: [{ label: b.name + " build", price: t, q: 1 }],
      total: t,
      status: st[Math.min(3, Math.floor(i / 3))],
      pay: PAY[i % 6].id,
      paid: i < 8,
    };
  });
};
// On load: read everything we saved last time in the browser (key "riglab-v4").
try {
  const s = JSON.parse(store.get("riglab-v4") || "null");
  if (s) {
    cart = s.cart || [];
    user = s.user || null;
    orders = s.orders || [];
    if (s.build) build = s.build;
    if (s.look) look = s.look;
    // saved prices/stock are stored as [id, stock, price] and copied back into the products
    (s.stock || []).forEach(([id, st, pr]) => {
      const o = byId(id);
      if (o) {
        o.stock = st;
        o.price = pr;
      }
    });
  }
} catch (e) {}
// no orders yet -> use the sample ones
if (!orders.length) orders = sampleOrders();
// save(): stores the current state in the browser. Called after every change.
const save = () =>
  store.set(
    "riglab-v4",
    JSON.stringify({
      cart,
      user,
      orders,
      build,
      look,
      stock: ITEMS.map((o) => [o.id, o.stock, o.price]),
    }),
  );
