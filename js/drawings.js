/*
 * drawings.js - the pictures of the products.
 *
 * Priority for each product picture:
 *   1. the real photo: img/<id>.webp
 *   2. if the photo fails: a picture rendered from the 3D model (THUMB, made in scene3d.js)
 *   3. if neither exists: a simple line drawing of the category (glyph)
 */

/*
 * glyph("gpu") -> a small SVG line drawing for a category.
 * A = the accent colour, S = common stroke settings. x collects the SVG shapes.
 */
function glyph(k) {
  const A = "var(--acc)",
    S = 'stroke="currentColor" stroke-width="3" fill="none" stroke-linecap="round"';
  let x = "";
  // cpu: a square chip with pins (the loop draws the pins on the 4 sides)
  if (k === "cpu") {
    for (let i = 0; i < 5; i++) {
      const p = 36 + i * 12;
      x += `<path d="M${p} 10v-6M${p} 76v-6M30 ${p - 6}h-6M96 ${p - 6}h-6" ${S}/>`;
    }
    x += `<rect x="30" y="10" width="60" height="60" rx="6" ${S}/><rect x="44" y="24" width="32" height="32" rx="4" fill="${A}"/>`;
  }
  if (k === "board")
    x = `<rect x="18" y="6" width="84" height="68" rx="4" ${S}/><rect x="32" y="16" width="22" height="22" rx="2" fill="${A}"/><path d="M64 14v28M70 14v28M76 14v28M82 14v28M28 52h60M28 62h60" ${S}/>`;
  if (k === "cooler")
    x = `<path d="M14 12h44M14 20h44M14 28h44M14 36h44M14 44h44M14 52h44M14 60h44" ${S}/><circle cx="84" cy="40" r="26" ${S}/><circle cx="84" cy="40" r="7" fill="${A}"/>`;
  if (k === "ram")
    x = `<rect x="6" y="24" width="108" height="30" rx="3" ${S}/><rect x="6" y="18" width="108" height="6" rx="2" fill="${A}"/>`;
  if (k === "gpu")
    x = `<rect x="6" y="18" width="104" height="44" rx="8" ${S}/><circle cx="38" cy="40" r="15" ${S}/><circle cx="78" cy="40" r="15" ${S}/><path d="M6 14h104" stroke="${A}" stroke-width="4"/>`;
  if (k === "ssd")
    x = `<rect x="8" y="30" width="104" height="20" rx="3" ${S}/><rect x="14" y="34" width="20" height="12" fill="${A}"/>`;
  if (k === "psu")
    x = `<rect x="20" y="10" width="80" height="60" rx="5" ${S}/><circle cx="60" cy="40" r="20" ${S}/><rect x="26" y="16" width="16" height="6" fill="${A}"/>`;
  if (k === "case")
    x = `<rect x="34" y="4" width="52" height="72" rx="4" ${S}/><circle cx="60" cy="24" r="9" stroke="${A}" stroke-width="3" fill="none"/><circle cx="60" cy="48" r="9" stroke="${A}" stroke-width="3" fill="none"/>`;
  if (k === "acc")
    x = `<rect x="14" y="30" width="92" height="30" rx="8" ${S}/><path d="M26 40h8M30 36v8" ${S}/><circle cx="84" cy="42" r="4" fill="${A}"/><circle cx="94" cy="48" r="4" fill="${A}"/>`;
  return `<svg class="gly" viewBox="0 0 120 80" aria-hidden="true">${x}</svg>`;
}
// THUMB[id] = picture rendered from the 3D model, filled by renderThumbs() in scene3d.js
const THUMB = {};
let thumbsAsked = false; // true once renderThumbs() has been asked for
/*
 * pic(product) -> the <img> HTML for a product.
 * Admin-added products use the photo he uploaded (o.img), catalogue products
 * use img/<id>.webp. data-id and data-k tell the error handler below which
 * product the picture belongs to.
 */
const pic = (o) => {
  if (o.custom && !o.img) return glyph(o.k); // added product without a photo
  // a photo uploaded in the dashboard wins over the built-in one
  const src = o.img ? esc(o.img) : `img/${o.id}.webp`;
  return `<img class="photo" src="${src}" alt="${esc(o.name)}" loading="lazy" data-id="${o.id}" data-k="${o.k}">`;
};

/*
 * When a product photo cannot be loaded (missing file, blocked link), the
 * browser fires an "error" event on the <img>. We listen for it once for the
 * whole page (the "true" at the end catches it on its way down, because error
 * events do not bubble up). Then:
 *   1. if a 3D-rendered picture exists for that product, show it instead
 *   2. otherwise replace the <img> with the simple line drawing (glyph)
 */
document.addEventListener(
  "error",
  (e) => {
    const img = e.target;
    if (!(img instanceof HTMLImageElement) || !img.classList.contains("photo")) return;
    const id = img.dataset.id;
    // first missing photo: make the 3D pictures once, when the browser is idle
    if (!thumbsAsked && window.THREE && typeof renderThumbs === "function") {
      thumbsAsked = true;
      (window.requestIdleCallback || setTimeout)(() => {
        renderThumbs();
        route(true);
      }, { timeout: 4000 });
    }
    if (!img.dataset.fallback && THUMB[id]) {
      img.dataset.fallback = "1"; // remember we already tried, to avoid a loop
      img.src = THUMB[id];
      return;
    }
    const holder = document.createElement("span");
    holder.innerHTML = glyph(img.dataset.k);
    img.replaceWith(holder.firstElementChild);
  },
  true,
);
