/*
 * builder.js - the PC builder page (#builder): category tabs, part choices,
 * case customiser and the list of compatibility checks.
 *
 * How every page in this site works: a render function builds the page's HTML
 * from the data (here renderBuilder() from build/look/tab) and puts it into the
 * page with .innerHTML. When the user clicks something we change the data,
 * call save(), and call the render function again.
 *
 * Clicks are handled with "event delegation": ONE listener on the container
 * (#tabs, #opts, #custBox) instead of one per button. e.target.closest("button")
 * finds which button inside was clicked, and its data-* attributes (dataset) tell
 * us what it means, e.g. <button data-id="g4090"> -> b.dataset.id === "g4090".
 */

// renderBuilder(): redraws the whole builder panel
function renderBuilder() {
  // 1. the 8 category tabs, each showing the part currently chosen
  $("#tabs").innerHTML = ORDER.map(
    (k) =>
      `<button role="tab" aria-selected="${k === tab}" data-k="${k}"><span>${LABEL[k]}</span><small>${esc(find(k, build[k]).name)}</small></button>`,
  ).join("");
  // base = the checks of the current build
  const base = checks(build);
  /*
   * 2. the choices for the open tab. For each option we test "what if the user picks this?"
   * and if that creates a NEW red check, the option is marked with a small warning.
   */
  $("#opts").innerHTML = P[tab]
    .map((o, i) => {
      const bad =
        o.id !== build[tab] &&
        checks({ ...build, [tab]: o.id }).find(
          (c) => c.s === "bad" && !base.some((d) => d.t === c.t),
        );
      return `<button class="opt" style="animation-delay:${i * 40}ms" aria-pressed="${o.id === build[tab]}" data-id="${o.id}"><span class="ph">${pic(o)}</span><b>${esc(o.name)}</b><span class="pr">${$$(o.price)}</span><small>${esc(o.spec)}</small>${o.stock <= 0 ? "<em>Out of stock</em>" : bad ? `<em>${esc(bad.t)}</em>` : ""}</button>`;
    })
    .join("");
  // 3. only on the Case tab: colour, RGB colour, fans and glass options
  $("#custBox").innerHTML =
    tab === "case"
      ? `<div class="cust"><h4>Case colour</h4><div class="sw" id="swC">${COLORS.map((c) => `<button style="--c:${c[3]}" aria-pressed="${look.color === c[0]}" data-c="${c[0]}" aria-label="${c[1]}" title="${c[1]}"></button>`).join("")}</div>
  <h4>RGB lighting</h4><div class="sw" id="swR">${RGBS.map((c) => `<button style="--c:${c[2]}" aria-pressed="${look.rgb === c[0]}" data-r="${c[0]}" aria-label="${c[0]} lighting" title="${c[0]}"></button>`).join("")}</div>
  <h4>Fans</h4><div class="sw txt" id="swK"><button aria-pressed="${!build.kit}" data-k="0">Stock fans</button><button aria-pressed="${!!build.kit}" data-k="1">${KIT.name} · +${$$(KIT.price)}</button></div><p class="note" style="margin:6px 0 0">${KIT.spec}.</p>
  <h4>Side glass</h4><div class="sw txt" id="swG">${[
    ["clear", "Clear"],
    ["smoked", "Smoked"],
  ]
    .map((g) => `<button aria-pressed="${look.glass === g[0]}" data-g="${g[0]}">${g[1]}</button>`)
    .join("")}</div></div>`
      : "";
  // 4. the compatibility checks (green / orange / red)
  $("#checks").innerHTML = base
    .map((c, i) => `<li class="${c.s}" style="animation-delay:${i * 50}ms">${esc(c.t)}</li>`)
    .join("");
  // 5. the build total price (shown in two places)
  $a(".liveTot").forEach((e) => (e.textContent = $$(total(build))));
  // 6. the big button: disabled while a check is red. For the admin it creates a customer order instead of adding to his cart.
  const ok = base.every((c) => c.s !== "bad");
  $("#add").disabled = !ok;
  $("#add").textContent = !ok
    ? "Fix the red checks first"
    : isAdm()
      ? `Create an order for a customer · ${$$(total(build))}`
      : `Add this build to cart · ${$$(total(build))}`;
}
// click on a tab -> show that category, and wiggle that part in 3D
$("#tabs").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  tab = b.dataset.k;
  renderBuilder();
  bump(tab);
  $(`#tabs [data-k="${tab}"]`).scrollIntoView({ block: "nearest", inline: "nearest" });
});
/*
 * click on a choice -> change the build, save, swap the part in 3D.
 * Changing the case also re-places the power supply and graphics card (dual-chamber
 * and vertical-GPU cases move them). Changing the cooler redraws the case
 * (a water cooler's radiator replaces the top fans).
 */
$("#opts").addEventListener("click", (e) => {
  const b = e.target.closest(".opt");
  if (!b || b.dataset.id === build[tab]) return;
  build[tab] = b.dataset.id;
  save();
  place(tab);
  if (tab === "case") {
    place("psu", 0, true);
    place("gpu", 0, true);
  }
  if (tab === "cooler") place("case", 0, true);
  renderBuilder();
});
// case options: d.k = fan kit, d.c = colour, d.g = glass, d.r = RGB colour
$("#custBox").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  const d = b.dataset;
  if (d.k != null) {
    build.kit = d.k === "1";
    save();
    place("case", 0, true);
    bump("case");
  }
  if (d.c) {
    look.color = d.c;
    save();
    place("case", 0, true);
    bump("case");
  }
  if (d.g) {
    look.glass = d.g;
    save();
    place("case", 0, true);
  }
  if (d.r) setRGB(d.r);
  renderBuilder();
});
// Add to cart (customer) / create a customer order (admin)
$("#add").onclick = () => {
  if (isAdm()) {
    draft.push({ type: "build", b: { ...build }, name: "Custom", q: 1 });
    save();
    toast("Build added to a new customer order");
    location.hash = "admin";
    setTimeout(() => {
      const b = $("#neworderBox");
      if (b) b.scrollIntoView({ block: "start" });
    }, 120);
    return;
  }
  // every part of the build must be in stock (together with what is already in the cart)
  const short = shortOf([...cart, { type: "build", b: { ...build }, q: 1 }]);
  if (short) {
    toast(short.stock > 0 ? `Only ${short.stock} × ${short.name} left. Pick another part.` : `${short.name} is out of stock. Pick another part.`);
    return;
  }
  cart.push({ type: "build", b: { ...build }, look: { ...look }, q: 1 });
  saved(`Build added to cart · ${$$(total(build))}`);
};
