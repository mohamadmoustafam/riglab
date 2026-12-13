/*
 * home.js - the home page (#home): ready builds, categories, rotating word,
 * quotes, and the "budget finder".
 */

// rail = the horizontal scrolling row of ready builds
const rail = $("#rail");
// renderHome(): draws the ready-build cards and the category cards
function renderHome() {
  rail.innerHTML = BUILDS.map((b, i) => {
    const g = find("gpu", b.parts.gpu);
    return `<article class="card reveal"><span class="ph">${pic(g)}</span><div><h3>${esc(b.name)}</h3><p class="tag">${esc(b.tag)}</p></div><div class="price">${$$(total(b.parts))}</div>
  <dl class="sp"><dt>CPU</dt><dd>${esc(find("cpu", b.parts.cpu).name)}</dd><dt>Graphics</dt><dd>${esc(g.name)}</dd><dt>Memory</dt><dd>${esc(find("ram", b.parts.ram).name)}</dd><dt>Case</dt><dd>${esc(find("case", b.parts.case).name)}</dd></dl>
  <div><small class="tag">Graphics tier</small><div class="bar"><i style="width:${g.tier * 25}%"></i></div></div>
  <button class="ghost" data-i="${i}">Load into builder</button></article>`;
  }).join("");
  // rep = which product picture represents each category card
  const rep = {
    cpu: "r7",
    board: "x670",
    cooler: "kraken",
    ram: "z5",
    gpu: "g4090",
    ssd: "s990",
    psu: "rm1000x",
    case: "o11",
  };
  $("#cats").innerHTML = ORDER.map(
    (k, i) =>
      `<a class="cat reveal" style="transition-delay:${i * 50}ms" href="#shop" data-c="${k}"><span class="ph">${pic(byId(rep[k]))}</span><span><b>${PLUR[k]}</b><small>${P[k].length} products</small></span></a>`,
  ).join("");
  // start the "appear while scrolling" animations (observe() is in main.js)
  observe();
}
// "Load into builder" on a ready build -> go to the builder and animate the build in
rail.addEventListener("click", (e) => {
  const b = e.target.closest("[data-i]");
  if (!b) return;
  location.hash = "builder";
  setTimeout(() => loadBuild(BUILDS[b.dataset.i].parts, true), 80);
});
// the arrow buttons scroll the row by one card (d = -1 left, +1 right)
const step = (d) =>
  rail.scrollBy({
    left: d * (rail.querySelector(".card").offsetWidth + 16),
    behavior: RM ? "auto" : "smooth",
  });
$("#prev").onclick = () => step(-1);
$("#next").onclick = () => step(1);
rail.addEventListener("keydown", (e) => {
  if (e.key === "ArrowRight") step(1);
  if (e.key === "ArrowLeft") step(-1);
});
// clicking a category card opens the shop already filtered to that category
$("#cats").addEventListener("click", (e) => {
  const a = e.target.closest("[data-c]");
  if (a) fcat = a.dataset.c;
});
// the rotating word in the big title: every 2.4 s the next word slides in (ri = current word)
let ri = 0;
setInterval(() => {
  if (RM) return;
  const s = $a("#rot span");
  s[ri].className = "out";
  ri = (ri + 1) % s.length;
  s[ri].className = "on";
  setTimeout(
    () =>
      s.forEach((x, j) => {
        if (j !== ri) x.className = "";
      }),
    500,
  );
}, 2400);
// QUOTES: qi = the quote shown now; qd = the little dots under it
let qi = 0;
const qd = $("#qd");
qd.innerHTML = QUOTES.map(
  (_, i) => `<button aria-label="Quote ${i + 1}" data-q="${i}"></button>`,
).join("");
// showQ(i): fades the quote out, changes the text, fades it in. Also updates the quote on the sign-in page.
function showQ(i) {
  qi = i;
  const q = $("#quote");
  q.classList.add("fade");
  setTimeout(
    () => {
      $("#qt").textContent = "“" + QUOTES[i][0] + "”";
      $("#qa").textContent = "— " + QUOTES[i][1];
      q.classList.remove("fade");
    },
    RM ? 0 : 350,
  );
  $a("#qd button").forEach((b, j) => b.classList.toggle("on", j === i));
  const lq = $("#lq");
  lq.style.opacity = 0;
  setTimeout(
    () => {
      lq.textContent = "“" + QUOTES[i][0] + "”";
      $("#la").textContent = "— " + QUOTES[i][1];
      lq.style.opacity = 1;
    },
    RM ? 0 : 350,
  );
}
qd.addEventListener("click", (e) => {
  const b = e.target.closest("[data-q]");
  if (b) showQ(+b.dataset.q);
});
showQ(0);
// next quote every 6 seconds
setInterval(() => showQ((qi + 1) % QUOTES.length), 6000);

/*
 * BUDGET FINDER. First we generate EVERY possible combination of parts (gen() calls
 * itself once per category - recursion) and keep only the compatible ones in ALL,
 * each with its total price _t. That is the "compatible builds" number on the page.
 */
const ALL = [];
(function gen(i, b) {
  if (i === ORDER.length) {
    if (valid(b)) ALL.push({ ...b, _t: total(b) });
    return;
  }
  for (const o of P[ORDER[i]]) gen(i + 1, { ...b, [ORDER[i]]: o.id });
})(0, {});
/*
 * sc = a score for each use: gaming cares most about the graphics card (x10),
 * editing about the CPU and RAM. tier = how strong a part is (1..4).
 */
const sc = {
  gaming: (b) =>
    find("gpu", b.gpu).tier * 10 +
    find("cpu", b.cpu).tier * 4 +
    find("ram", b.ram).tier * 2 +
    find("ssd", b.ssd).tier,
  editing: (b) =>
    find("cpu", b.cpu).tier * 8 +
    find("ram", b.ram).tier * 6 +
    find("gpu", b.gpu).tier * 4 +
    find("ssd", b.ssd).tier * 3,
  study: () => 0,
};
let pickB = null;
/*
 * finder(): among the builds that fit the budget, pick the one with the best score
 * for the chosen use (if two are equal, the cheaper one) and show it.
 */
function finder() {
  const bud = +$("#bud").value,
    use = $("[name=use]:checked").value;
  $("#budo").textContent = $$(bud);
  const fit = ALL.filter((b) => b._t <= bud);
  if (!fit.length) {
    pickB = null;
    $("#fres").innerHTML =
      `<h3>Nothing fits yet</h3><p>The cheapest compatible build starts at ${$$(Math.min(...ALL.map((b) => b._t)))}.</p>`;
    return;
  }
  pickB = fit.reduce((a, b) => {
    const d = sc[use](b) - sc[use](a);
    return d > 0 || (d === 0 && b._t < a._t) ? b : a;
  });
  $("#fres").innerHTML =
    `<h3>Best match · ${$$(pickB._t)}</h3><p>Chosen from ${fit.length.toLocaleString("en-US")} compatible builds under ${$$(bud)}.</p>
 <table class="t">${ORDER.map((k) => {
   const o = find(k, pickB[k]);
   return `<tr><td class="mute">${LABEL[k]}</td><td>${esc(o.name)}</td><td class="n">${$$(o.price)}</td></tr>`;
 }).join("")}</table>
 <button class="ghost wide" id="loadPick" style="margin-top:14px">Load into builder</button>`;
}
$("#bud").addEventListener("input", finder);
$a("[name=use]").forEach((r) => r.addEventListener("change", finder));
// "Load into builder": open the suggested build in the builder (_t is removed first, it is not a part)
$("#fres").addEventListener("click", (e) => {
  if (e.target.id !== "loadPick" || !pickB) return;
  const { _t, ...p } = pickB;
  location.hash = "builder";
  setTimeout(() => loadBuild(p, true), 80);
});
