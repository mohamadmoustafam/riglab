/*
 * shop.js - the shop page (#shop): filters, sorting, product cards,
 * and adding a single part to the cart.
 */

// fcat = the category filter selected ("all", "gpu", ...)
let fcat = "all";
// stockTag(product) -> "Out of stock" / "Only 2 left" / "In stock" label
const stockTag = (o) =>
  o.stock <= 0
    ? '<span class="stock out">Out of stock</span>'
    : o.stock <= 3
      ? `<span class="stock low">Only ${o.stock} left</span>`
      : '<span class="stock">In stock</span>';
// renderShop(): redraws the filter buttons and the product grid
function renderShop() {
  // categories switched off in the dashboard are not offered as a filter
  const catOn = (k) => !SITE.cats.some((c) => c.slug === k && !c.active);
  $("#fcat").innerHTML = ["all", ...ORDER.filter(catOn), ...(ITEMS.some((o) => o.k === "acc" && shown(o)) ? ["acc"] : [])]
    .map(
      (k) =>
        `<button aria-pressed="${fcat === k}" data-c="${k}">${k === "all" ? "All" : LABEL[k]}</button>`,
    )
    .join("");
  // read the filters: q = search text, mx = max price, ins = in-stock only, so = sort order
  const q = $("#q").value.trim().toLowerCase(),
    mx = +$("#fmax").value,
    ins = $("#instock").checked,
    so = $("#sort").value;
  $("#fmaxo").textContent = $$(mx);
  // L = the products that pass every filter (search looks in name + spec + category)
  const V = ITEMS.filter(shown); // products switched off in the dashboard are hidden
  let L = V.filter(
    (o) =>
      (fcat === "all" || o.k === fcat) &&
      o.price <= mx &&
      (!ins || o.stock > 0) &&
      (!q || (o.name + " " + o.spec + " " + LABEL[o.k]).toLowerCase().includes(q)),
  );
  if (so === "lo") L.sort((a, b) => a.price - b.price);
  if (so === "hi") L.sort((a, b) => b.price - a.price);
  if (so === "az") L.sort((a, b) => a.name.localeCompare(b.name));
  $("#count").textContent = `${L.length} of ${V.length} products`;
  $("#prods").innerHTML = L.length
    ? L.map(
        (
          o,
          i,
        ) => `<article class="prod" style="animation-delay:${Math.min(i, 12) * 40}ms"><a class="ph" href="#product-${o.id}" aria-label="${esc(o.name)}">${pic(o)}</a>${badgesHtml(o)}
  <small>${LABEL[o.k]}</small><a href="#product-${o.id}"><b>${esc(o.name)}</b></a><small>${esc(o.spec)}</small>${stockTag(o)}
  <div class="row"><strong>${priceHtml(o)}</strong><button class="addb" data-add="${o.id}" ${o.stock <= 0 ? "disabled" : ""} ${isAdm() ? 'title="Add to customer order"' : ""}>${isAdm() ? "+ Order" : "Add"}</button></div></article>`,
      ).join("")
    : '<div class="empty">No parts match these filters. <button class="ghost" id="clr" style="margin-top:12px">Clear filters</button></div>';
}
// category filter buttons
$("#fcat").addEventListener("click", (e) => {
  const b = e.target.closest("[data-c]");
  if (b) {
    fcat = b.dataset.c;
    renderShop();
  }
});
// any change in search / price / sort / in-stock -> redraw immediately
["#q", "#fmax", "#sort", "#instock"].forEach((s) => $(s).addEventListener("input", renderShop));
// "Add" button on a card, and "Clear filters" when nothing matches
$("#prods").addEventListener("click", (e) => {
  const b = e.target.closest("[data-add]");
  if (b) addPart(b.dataset.add, 1);
  if (e.target.id === "clr") {
    fcat = "all";
    $("#q").value = "";
    $("#fmax").value = 1800;
    $("#instock").checked = false;
    renderShop();
  }
});
// isAdm() -> true when the signed-in user is the admin
const isAdm = () => !!(user && user.admin);
/*
 * addPart(id, quantity): adds a part to the cart.
 * The admin cannot shop: for him the part goes into the customer order he is preparing (draft).
 * For customers we refuse to add more than what is in stock.
 */
function addPart(id, q) {
  if (isAdm() && (SRV.php || SRV.cloud)) {
    toast("Create customer orders from the Dashboard");
    return;
  }
  if (isAdm()) {
    const o = byId(id),
      l = draft.find((c) => c.type === "part" && c.id === id);
    if (l) l.q += q;
    else draft.push({ type: "part", id, q });
    toast(`${o.name} added to the customer order`);
    return;
  }
  const o = byId(id),
    inCart = cart.filter((c) => c.type === "part" && c.id === id).reduce((s, c) => s + c.q, 0);
  if (inCart + q > o.stock) {
    toast(`Only ${o.stock} in stock`);
    return;
  }
  const l = cart.find((c) => c.type === "part" && c.id === id);
  if (l) l.q += q;
  else cart.push({ type: "part", id, q });
  saved(`${o.name} added to cart`);
}
