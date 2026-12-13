/*
 * utils.js - small helpers used by every other file.
 *
 * Load order: this is the FIRST of our scripts. Every file is a normal <script>
 * (not a module), so a const/let/function declared at the top of one file can be
 * used by any file that loads after it. index.html lists them in the right order.
 */

/*
 * $("css selector")  -> the first matching element (like jQuery's $)
 * $a("css selector") -> ALL matching elements, as a real array (so .map/.forEach work)
 */
const $ = (s) => document.querySelector(s),
  $a = (s) => [...document.querySelectorAll(s)];
/*
 * esc(text) makes text safe to put inside HTML.
 * We build a lot of HTML with template strings; if a product name or customer name
 * contained "<script>" it would run. esc() turns < > & " ' into &lt; &gt; ... so the
 * browser shows them as text instead of treating them as HTML.
 */
const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
/*
 * CUR = the currency the shop shows. Prices are always stored in US dollars;
 * when the Main Admin picks "LBP" in the dashboard settings, live.js sets
 * CUR.code = "LBP" and every price is multiplied by the exchange rate.
 */
const CUR = { code: "USD", rate: 89500 };
// $$(1234.5) -> "$1,235"  (or "LBP 110,507,500" when the shop shows Lebanese pounds)
const $$ = (n) =>
  CUR.code === "LBP"
    ? "LBP " + Math.round(n * CUR.rate).toLocaleString("en-US")
    : "$" + Math.round(n).toLocaleString("en-US");
/*
 * RM = "reduced motion". true when the user turned animations off in their system
 * settings. Every animation in the site checks RM and skips itself if it is true.
 */
const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
/*
 * today()  -> today's date as "2026-12-13"
 * today(3) -> the date 3 days ago (used for the sample orders and the sales chart)
 */
const today = (o = 0) => {
  const d = new Date();
  d.setDate(d.getDate() - o);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
