/*
 * cart.js - the cart page (#cart), stock checks and the checkout form.
 *
 * A cart line is either
 *   { type: "part",  id: "g4090", q: 2 }                       one product
 *   { type: "build", b: { cpu: "r5", ... , kit: true }, q: 1 } a whole PC
 * q = quantity.
 */

// lineInfo(line) -> { name, sub (description), price (of ONE), o (product used for the picture) }
const lineInfo = (c) =>
  c.type === "build"
    ? {
        name: "Custom build",
        sub: `${find("cpu", c.b.cpu).name} · ${find("gpu", c.b.gpu).name} · ${find("case", c.b.case).name}${c.b.kit ? " · " + KIT.name : ""}`,
        price: total(c.b),
        o: find("case", c.b.case),
      }
    : ((o) => ({ name: o.name, sub: o.spec, price: o.price, o }))(byId(c.id));
// sub() -> cart subtotal (before delivery)
const sub = () => cart.reduce((s, c) => s + lineInfo(c).price * c.q, 0);
// lineIds(line) -> the product ids in a line (8 ids for a build, 1 for a part)
const lineIds = (c) => (c.type === "build" ? ORDER.map((k) => c.b[k]) : [c.id]);
// stockOk(lines) -> true if there is enough stock for ALL the lines together (need = total needed per product)
function stockOk(lines) {
  const need = {};
  lines.forEach((c) =>
    lineIds(c).forEach((id) => {
      need[id] = (need[id] || 0) + c.q;
    }),
  );
  return Object.entries(need).every(([id, n]) => byId(id).stock >= n);
}
// shortOf(lines) -> the first product there is not enough stock of for these lines, or null
function shortOf(lines) {
  const need = {};
  lines.forEach((c) =>
    lineIds(c).forEach((id) => {
      need[id] = (need[id] || 0) + c.q;
    }),
  );
  const id = Object.keys(need).find((id) => !byId(id) || byId(id).stock < need[id]);
  return id ? byId(id) || { name: "A part" } : null;
}
// takeStock(lines): reduces the stock after an order is placed
function takeStock(lines) {
  lines.forEach((c) =>
    lineIds(c).forEach((id) => {
      byId(id).stock -= c.q;
    }),
  );
}
// payHtml(selected) -> the radio buttons for the payment methods
// only the methods switched on in the dashboard settings are offered
const payHtml = (sel) => {
  const L = PAY.filter((p) => SITE.settings.payment_methods.includes(p.id));
  if (!L.some((p) => p.id === sel)) sel = L.length ? L[0].id : "";
  return L.length
    ? `<div class="pays">${L.map((p) => `<label><input type="radio" name="pay" value="${p.id}" ${p.id === sel ? "checked" : ""}><b>${p.name}</b><small>${p.note}</small></label>`).join("")}</div>`
    : '<p class="err">No payment method is available right now.</p>';
};
// kitsIn(lines) -> how many RGB fan upgrades are in the cart (the server adds their price)
const kitsIn = (lines) => lines.reduce((n, c) => n + (c.type === "build" && c.b.kit ? c.q : 0), 0);
// discount of the applied coupon (0 when there is none)
const disc = () => (SITE.coupon ? SITE.coupon.discount : 0);
/*
 * renderCart(): draws the cart page. Three possible screens:
 *   1. "Order placed" (right after checkout, done is set)
 *   2. empty cart
 *   3. the cart lines + the checkout box
 */
function renderCart() {
  if (done) {
    $("#cview").innerHTML =
      `<div class="okbox"><svg class="check" viewBox="0 0 84 84" fill="none" stroke-width="5" stroke-linecap="round"><circle cx="42" cy="42" r="37"/><path d="M26 43l11 11 21-23"/></svg><h2>Order #${done.no} placed</h2><p class="mute">Thanks, ${esc(done.name)}. Total ${$$(done.total)} · ${done.paid ? `Paid with ${done.brand} ···· ${done.card}` : payName(done.pay)}. You can follow it under your account.</p><div class="btns" style="justify-content:center;margin-top:18px"><a class="cta" href="#account">See my orders</a><a class="ghost" href="#shop">Keep shopping</a></div></div>`;
    done = null;
    return;
  }
  if (!cart.length) {
    $("#cview").innerHTML =
      '<h1>Your cart</h1><div class="empty" style="margin-top:22px">Your cart is empty.<div class="btns" style="justify-content:center;margin-top:14px"><a class="cta" href="#shop">Shop parts</a><a class="ghost" href="#builder">Build a PC</a></div></div>';
    return;
  }
  // delivery fee and the free-delivery limit come from the dashboard settings ($15, free above $1,000 by default)
  const s = sub(),
    ship = shipFor(s),
    d = disc(),
    tot = Math.max(0, s + ship - d);
  /*
   * the checkout box depends on who is looking:
   *   not signed in -> a "Sign in to continue" button
   *   admin -> a message: admins do not buy for themselves, use the dashboard
   *   customer -> the form: name, phone, address, payment, assembly option
   */
  const form = !user
    ? `<p class="mute">Sign in to check out.</p><a class="cta wide" href="#login" id="goLogin">Sign in to continue</a>`
    : user.admin
      ? `<div class="info"><b>You're signed in as staff.</b><p style="margin:6px 0 12px">Staff don't check out for themselves. Create an order for a customer, with their name, phone and address, from the dashboard.</p><a class="cta wide" href="${SRV.php || SRV.cloud ? "admin/#/orders" : "#admin"}">Open the dashboard</a></div>`
      : `<form class="f" id="cof" novalidate>
     <div class="field"><label for="cn">Full name</label><input id="cn" value="${esc(user.name)}" autocomplete="name"></div>
     <div class="field"><label for="cp">Phone</label><input id="cp" type="tel" autocomplete="tel" placeholder="03 123 456"></div>
     <div class="field"><label for="ca">Delivery address</label><input id="ca" autocomplete="street-address" placeholder="Street, building, area"></div>
     <b>Payment method</b>${payHtml("card")}
     <label style="display:flex;gap:8px;align-items:center;min-height:44px"><input type="checkbox" id="asm" style="width:20px;height:20px;accent-color:var(--acc)"> Assemble and test my builds</label>
     <p class="err" id="cerr"></p><button class="cta wide">Place order · ${$$(tot)}</button></form>`;
  $("#cview").innerHTML = `<h1>Your cart</h1><div class="cgrid"><div>${cart
    .map((c, i) => {
      const L = lineInfo(c);
      return `<div class="line" style="animation-delay:${i * 50}ms"><div class="ph">${pic(L.o)}</div>
   <div><b>${esc(L.name)}</b><small>${esc(L.sub)}</small></div>
   <div class="end"><strong>${$$(L.price * c.q)}</strong><div class="qty"><button data-m="${i}" aria-label="Less">−</button><span>${c.q}</span><button data-p="${i}" aria-label="More">+</button></div><button class="link" data-r="${i}">Remove</button></div></div>`;
    })
    .join("")}</div>
  <div class="box"><h3>Checkout</h3><div class="tots"><div><span>Subtotal</span><span>${$$(s)}</span></div><div><span>Delivery</span><span>${ship ? $$(ship) : "Free"}</span></div>${d ? `<div class="disc"><span>Discount (${esc(SITE.coupon.code)})</span><span>−${$$(d)}</span></div>` : ""}<div class="big"><span>Total</span><span>${$$(tot)}</span></div></div>
   ${SRV.on && user && !user.admin ? `<div class="coupon"><input id="cpn" placeholder="Discount code" value="${esc(SITE.coupon ? SITE.coupon.code : "")}" aria-label="Discount code"><button class="ghost" id="cpnBtn" type="button">${SITE.coupon ? "Remove" : "Apply"}</button></div>` : ""}
   ${form}<p class="note">Free delivery on orders over ${$$(SITE.settings.free_shipping_over)}.</p></div></div>`;
  // coupon: the server checks the code and the minimum order, and returns the discount
  const cb = $("#cpnBtn");
  if (cb)
    cb.onclick = async () => {
      if (SITE.coupon) {
        SITE.coupon = null;
        return renderCart();
      }
      const code = $("#cpn").value.trim();
      if (!code) return;
      cb.disabled = true;
      try {
        const j = await api("coupon_check", { code, parts: partsOf(cart), kits: kitsIn(cart) });
        SITE.coupon = { code: j.code || code.toUpperCase(), discount: j.discount };
        toast(`Code applied: −${$$(j.discount)}`);
      } catch (err) {
        toast(err.message);
      }
      cb.disabled = false;
      renderCart();
    };
  const f = $("#cof");
  if (f)
    /*
     * Place order:
     *  1. check the form; if something is missing, show the error and shake the form
     *     (remove the class, force the browser to notice with offsetWidth, add it again
     *     = the CSS animation plays again)
     *  2. check the stock
     *  3. card payment -> open the card steps first (cardPay in payment.js); the order is
     *     only created when the payment is approved. Other methods -> create it now.
     */
    f.addEventListener("submit", (e) => {
      e.preventDefault();
      const n = $("#cn").value.trim(),
        p = $("#cp").value.trim(),
        a = $("#ca").value.trim();
      if (!n || p.replace(/\D/g, "").length < 7 || a.length < 5) {
        $("#cerr").textContent =
          "Please fill in your name, a valid phone number and the address.";
        f.classList.remove("shake");
        void f.offsetWidth;
        f.classList.add("shake");
        return;
      }
      if (!stockOk(cart)) {
        $("#cerr").textContent = "Some parts just went out of stock. Please update your cart.";
        return;
      }
      if (!$("[name=pay]:checked")) return;
      const pay = $("[name=pay]:checked").value,
        asm = $("#asm").checked;
      // finish(card): creates the order object. card = { last4, brand } after a card payment, or null.
      const finish = async (card) => {
        if (!stockOk(cart)) {
          toast("Some parts just went out of stock.");
          renderCart();
          return;
        }
        const o = {
          no: Math.max(1051, ...orders.map((x) => x.no)) + 1,
          name: n,
          phone: p,
          addr: a,
          email: user.email,
          date: today(),
          items: cart.map((c) => {
            const L = lineInfo(c);
            return {
              label: L.name + (c.type === "build" ? ` (${L.sub})` : ""),
              price: L.price,
              q: c.q,
            };
          }),
          total: tot,
          status: "Pending",
          pay,
          assembly: asm,
          paid: !!card,
          card: card ? card.last4 : "",
          brand: card ? card.brand : "",
        };
        // on XAMPP: send the order to PHP, which saves it in MySQL, reduces the stock and gives back the real order number
        if (SRV.on) {
          try {
            const j = await api("order_create", {
              order: o,
              parts: partsOf(cart),
              kits: kitsIn(cart),
              coupon: SITE.coupon ? SITE.coupon.code : "",
            });
            // the server calculated the real total (prices, delivery, discount) and the order number
            Object.assign(o, j.order);
            SITE.coupon = null;
          } catch (err) {
            toast(err.message);
            return;
          }
        }
        // then update the page: stock, add the order, empty the cart, show "Order placed"
        takeStock(cart);
        orders.unshift(o);
        cart = [];
        done = o;
        save();
        updCount();
        renderCart();
        scrollTo(0, 0);
      };
      if (pay === "card")
        cardPay(tot, p).then((c) => {
          if (c) finish(c);
        });
      else finish(null);
    });
}
/*
 * Buttons on the cart lines: data-r = remove line, data-m = quantity minus,
 * data-p = quantity plus (not above the stock).
 */
$("#cview").addEventListener("click", (e) => {
  const t = e.target.closest("button");
  if (!t) return;
  const d = t.dataset;
  if (d.r != null) cart.splice(+d.r, 1);
  else if (d.m != null) {
    cart[+d.m].q--;
    if (!cart[+d.m].q) cart.splice(+d.m, 1);
  } else if (d.p != null) {
    const c = cart[+d.p];
    // one more of this line: check every part it needs (a build needs 8 parts)
    const short = shortOf(cart.map((x) => (x === c ? { ...x, q: x.q + 1 } : x)));
    if (short) {
      toast(short.stock > 0 ? `Only ${short.stock} × ${short.name} in stock` : `${short.name} is out of stock`);
      return;
    }
    c.q++;
  } else return;
  save();
  updCount();
  renderCart();
});
