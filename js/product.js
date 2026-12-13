/*
 * product.js - one product's page (#product-<id>): photo, price, specs,
 * "works with" list, quantity, add to cart.
 */

// pq = the quantity chosen on the product page
let pq = 1;
// renderProduct("g4090"): draws the page of that product
function renderProduct(id) {
  const o = byId(id);
  if (!o) {
    $("#pview").innerHTML =
      '<div class="empty">This part was not found. <a href="#shop">Back to shop</a></div>';
    return;
  }
  // rows = the spec table, different for each category
  const rows = {
    cpu: [
      ["Socket", o.socket],
      ["Power", o.w + " W"],
      ["Brand", o.brand],
    ],
    board: [
      ["Socket", o.socket],
      ["Memory", o.mem],
    ],
    cooler: [
      ["Type", o.type === "aio" ? `Water cooling (${o.rad} mm AIO)` : "Air"],
      ["Rated for", o.cap + " W"],
    ],
    ram: [
      ["Type", o.mem],
      ["Sticks", o.sticks],
      ["Lighting", o.rgb ? "RGB" : "None"],
    ],
    gpu: [
      ["Power", o.w + " W"],
      ["Length", o.len + " mm"],
      ["Brand", o.brand],
    ],
    ssd: [["Interface", "M.2 NVMe"]],
    psu: [["Output", o.watts + " W"]],
    case: [
      ["Max card length", o.max + " mm"],
      ["Max radiator", o.rad + " mm"],
      ["Layout", o.dual ? "Dual chamber" : "Single chamber"],
    ],
  }[o.k];
  // admin-added products only have their stock in the table
  const R2 = o.custom ? [["In stock", o.stock]] : rows;
  /*
   * fits = "Works with": we use the same rules as the checks, e.g. a CPU works with
   * every board of the same socket, a graphics card with every case long enough.
   */
  let fits = [];
  if (o.k === "cpu")
    fits = P.board.filter((b) => b.socket === o.socket).map((b) => b.name + " motherboard");
  if (o.k === "board")
    fits = [
      ...P.cpu.filter((c) => c.socket === o.socket).map((c) => c.name),
      ...P.ram.filter((r) => r.mem === o.mem).map((r) => r.name),
    ];
  if (o.k === "ram")
    fits = P.board.filter((b) => b.mem === o.mem).map((b) => b.name + " motherboard");
  if (o.k === "gpu")
    fits = [
      ...P.case.filter((c) => c.max >= o.len).map((c) => c.name + " case"),
      `Power supply of ${Math.ceil(((o.w + 205) * 1.25) / 50) * 50} W or more`,
    ];
  if (o.k === "cooler") fits = P.cpu.filter((c) => c.w <= o.cap).map((c) => c.name);
  if (o.k === "case") fits = P.gpu.filter((g) => g.len <= o.max).map((g) => g.name);
  if (o.k === "psu")
    fits = P.gpu
      .filter((g) => o.watts >= (g.w + 205) * 1.25)
      .map((g) => g.name + " with any CPU here");
  if (o.k === "ssd") fits = ["Every motherboard in the store (M.2 slot)"];
  pq = 1;
  $("#pview").innerHTML = `<p class="crumb"><a href="#shop">Shop</a> / ${LABEL[o.k]}</p>
 <div class="pgrid"><div class="pimg" id="pimg">${pic(o)}</div>
 <div class="pinfo"><small class="mute">${LABEL[o.k]}</small><h1>${esc(o.name)}</h1><p class="mute">${esc(o.spec)}</p>
  ${badgesHtml(o)}<div class="price">${priceHtml(o)}</div>${stockTag(o)}${o.description ? `<p>${esc(o.description)}</p>` : ""}
  <div class="btns" style="margin-top:18px;align-items:center"><div class="qty"><button id="qm" aria-label="Less">−</button><span id="qv">1</span><button id="qp" aria-label="More">+</button></div>
   <button class="cta" id="padd" ${o.stock <= 0 || !shown(o) ? "disabled" : ""}>${isAdm() ? "Add to customer order" : "Add to cart"}</button>${o.custom ? "" : '<button class="ghost" id="puse">Use in builder</button>'}</div>
  <table class="t" style="margin-top:22px">${[["Price", $$(o.price)], ...R2].map((r) => `<tr><th>${r[0]}</th><td class="n">${esc(r[1])}</td></tr>`).join("")}</table>
  ${fits.length ? `<div class="fits"><b>Works with</b><ul>${fits.map((f) => `<li>${esc(f)}</li>`).join("")}</ul></div>` : ""}</div></div>`;
  const pi = $("#pimg");
  // the photo moves slightly with the mouse (a small 3D-like effect)
  pi.onmousemove = (e) => {
    if (RM) return;
    const r = pi.getBoundingClientRect(),
      x = (e.clientX - r.left) / r.width - 0.5,
      y = (e.clientY - r.top) / r.height - 0.5;
    pi.firstElementChild.style.transform = `scale(1.06) translate(${x * -14}px,${y * -14}px)`;
  };
  pi.onmouseleave = () => {
    pi.firstElementChild.style.transform = "";
  };
  // quantity - and + (never more than what is in stock)
  $("#qm").onclick = () => {
    pq = Math.max(1, pq - 1);
    $("#qv").textContent = pq;
  };
  $("#qp").onclick = () => {
    pq = Math.min(Math.max(o.stock, 1), pq + 1);
    $("#qv").textContent = pq;
  };
  $("#padd").onclick = () => addPart(o.id, pq);
  // "Use in builder": put this part in the current build and open the builder
  if ($("#puse"))
    $("#puse").onclick = () => {
      build[o.k] = o.id;
      tab = o.k;
      save();
      location.hash = "builder";
      setTimeout(() => {
        place(o.k);
        renderBuilder();
      }, 80);
    };
}
