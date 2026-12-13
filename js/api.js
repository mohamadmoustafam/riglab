/*
 * api.js - talking to the PHP server (api.php) when the site runs on XAMPP.
 *
 * The site works in two modes:
 *   1. Opened as a plain file (or as the online demo): there is no PHP, so
 *      everything is saved in the browser (localStorage). SRV.on stays false.
 *   2. Opened from http://localhost/riglab/ with XAMPP: main.js asks api.php for
 *      the data at start-up. If it answers, SRV.on becomes true and from then on
 *      accounts, orders, products, prices and stock are saved in MySQL.
 */

// SRV.on = true once api.php has answered (we are running on the PHP server)
// SRV.php = true on XAMPP (api.php answers); SRV.cloud = true online (Supabase, see cloud.js)
const SRV = { on: false, php: false, cloud: false };
/*
 * api("login", {email, password}) sends a request to api.php?action=login
 * with the data as JSON, waits for the answer and returns it as an object.
 * If PHP answers with an error ({ error: "..." }) we throw it, so the caller can
 * show the message to the user with try/catch or .catch().
 */
async function api(action, data = {}) {
  if (SRV.cloud) return cloudApi(action, data); // online version: Supabase (cloud.js)
  const r = await fetch("api.php?action=" + action, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    // send the PHP session cookie, so the server knows who is signed in
    credentials: "same-origin",
    body: JSON.stringify(data),
  });
  let j;
  try {
    j = await r.json();
  } catch (e) {
    throw new Error("The server sent a bad answer.");
  }
  if (!r.ok || j.error) throw new Error(j.error || "Server error");
  return j;
}
/*
 * partsOf(cartLines) -> { productId: quantity, ... }
 * A cart line can be one part or a whole build (8 parts). The server needs the list
 * of individual parts to reduce the stock correctly. lineIds() is in cart.js.
 */
const partsOf = (lines) => {
  const n = {};
  lines.forEach((c) =>
    lineIds(c).forEach((id) => {
      n[id] = (n[id] || 0) + c.q;
    }),
  );
  return n;
};
// srvItem(row): turns a product row from MySQL into the shape the site uses for admin-added products
const srvItem = (p) => ({ ...p, k: p.k || "acc", custom: true });
