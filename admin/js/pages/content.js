/*
 * content.js - edit the public website without touching code: announcement bar,
 * homepage banner, which homepage sections are shown, promotions, about us,
 * contact information, social links, and the Featured / Best seller / New arrival products.
 */
PAGES.content = {
  async render(el) {
    let d;
    try {
      d = await api("content.get");
    } catch (e) {
      el.innerHTML = emptyHtml(e.message, "alert");
      return;
    }
    const c = d.content;
    c.announcement = c.announcement || {}; c.banner = c.banner || {}; c.sections = c.sections || {};
    c.contact = c.contact || {}; c.social = c.social || {}; c.promos = c.promos || [];
    const sections = { featured: "Featured products", builds: "Ready builds", finder: "Budget build finder", quotes: "Quotes", why: "Why RigLab" };
    el.innerHTML = `
      <div class="pagehead"><div><h1>Website content</h1><p>Changes appear in the shop as soon as you save.</p></div>
        <div class="row"><a class="btn ghost" href="../" target="_blank" rel="noopener">${icon("shop")}Open the shop</a><button class="btn" id="saveBtn">${icon("check")}Save content</button></div></div>
      <div class="grid g2">
        <div class="card form"><h2>Announcement bar</h2>
          ${sw("aOn", c.announcement.on !== false, "Show the bar at the top of the shop")}
          <label class="field"><span>Text</span><input type="text" id="aText" value="${esc(c.announcement.text || "")}" maxlength="200"></label>
          <h2 style="margin-top:8px">Promotional announcements</h2>
          <p class="mute small" style="margin:0">Short messages shown one after another in the bar, until their end date.</p>
          <div id="promos"></div><button class="btn ghost sm" id="addPromo" type="button">${icon("plus")}Add a promotion</button>
        </div>
        <div class="card form"><h2>Homepage banner</h2>
          <label class="field"><span>Title</span><input type="text" id="bTitle" value="${esc(c.banner.title || "")}" placeholder="Empty = the animated default title"></label>
          <label class="field"><span>Subtitle</span><textarea id="bSub" placeholder="Empty = default text">${esc(c.banner.subtitle || "")}</textarea></label>
          <div class="field"><span>Banner picture (optional, shown behind the title)</span><div id="bPic"></div></div>
        </div>
        <div class="card form"><h2>Homepage sections</h2>
          ${Object.entries(sections).map(([k, label]) => sw("sec_" + k, c.sections[k] !== false, label)).join("")}
        </div>
        <div class="card form"><h2>About us</h2>
          <label class="field"><span>Text shown in the shop footer</span><textarea id="about" style="min-height:140px">${esc(c.about || "")}</textarea></label>
        </div>
        <div class="card form"><h2>Contact information</h2>
          <div class="cols"><label class="field"><span>Email</span><input type="email" id="cEmail" value="${esc(c.contact.email || "")}"></label>
            <label class="field"><span>Phone</span><input type="text" id="cPhone" value="${esc(c.contact.phone || "")}"></label></div>
          <label class="field"><span>Address</span><input type="text" id="cAddr" value="${esc(c.contact.address || "")}"></label>
          <label class="field"><span>Opening hours</span><input type="text" id="cHours" value="${esc(c.contact.hours || "")}" placeholder="Mon–Sat 9:00–19:00"></label>
        </div>
        <div class="card form"><h2>Social media links</h2>
          ${["instagram", "facebook", "tiktok", "whatsapp", "youtube"].map((s) => `<label class="field"><span>${s[0].toUpperCase() + s.slice(1)}</span><input type="url" id="so_${s}" value="${esc(c.social[s] || "")}" placeholder="https://"></label>`).join("")}
        </div>
      </div>
      <div class="card" style="margin-top:16px"><header><h2>Featured, best sellers and new arrivals</h2><input type="search" id="fq" placeholder="Search products" style="max-width:260px"></header>
        <div id="flags"></div></div>`;

    // promotions list
    const promos = [...c.promos];
    const drawPromos = () => {
      $("#promos", el).innerHTML = promos.length
        ? promos.map((p, i) => `<div class="row" style="margin-bottom:8px"><input type="text" class="grow" data-pt="${i}" value="${esc(p.text)}" placeholder="e.g. 10% off all coolers with code COOL10">
            <input type="date" data-pu="${i}" value="${esc(p.until || "")}" title="Show until" style="width:160px"><button class="link danger" data-pr="${i}" type="button">Remove</button></div>`).join("")
        : '<p class="mute small">No promotions.</p>';
    };
    drawPromos();
    $("#addPromo", el).onclick = () => { promos.push({ text: "", until: "" }); drawPromos(); };
    $("#promos", el).addEventListener("input", (e) => {
      if (e.target.dataset.pt) promos[e.target.dataset.pt].text = e.target.value;
      if (e.target.dataset.pu) promos[e.target.dataset.pu].until = e.target.value;
    });
    $("#promos", el).addEventListener("click", (e) => {
      const b = e.target.closest("[data-pr]");
      if (b) { promos.splice(Number(b.dataset.pr), 1); drawPromos(); }
    });
    const banner = imagePicker($("#bPic", el), { images: c.banner.image ? [c.banner.image] : [], max: 1 });

    // product switches
    const drawFlags = (q = "") => {
      const rows = d.products.filter((p) => p.name.toLowerCase().includes(q.toLowerCase()));
      const t = (p, f) => `<label class="switch"><input type="checkbox" data-flag="${f}" data-id="${esc(p.id)}" ${Number(p[f]) ? "checked" : ""}><i></i></label>`;
      $("#flags", el).innerHTML = tableHtml({
        empty: "No products.",
        columns: [
          { key: "name", label: "Product", render: (p) => `${esc(p.name)}${Number(p.active) ? "" : ' <span class="badge">Inactive</span>'}` },
          { key: "k", label: "Category" },
          { key: "f", label: "Featured", render: (p) => t(p, "featured") },
          { key: "b", label: "Best seller", render: (p) => t(p, "best_seller") },
          { key: "n", label: "New arrival", render: (p) => t(p, "new_arrival") },
        ],
        rows,
      });
    };
    drawFlags();
    $("#fq", el).addEventListener("input", (e) => drawFlags(e.target.value));
    $("#flags", el).addEventListener("change", async (e) => {
      const t = e.target.closest("[data-flag]");
      if (!t) return;
      try {
        await api("content.flag", { id: t.dataset.id, field: t.dataset.flag, value: t.checked });
        d.products.find((p) => p.id === t.dataset.id)[t.dataset.flag] = t.checked ? 1 : 0;
        toast("Saved");
      } catch (err) {
        t.checked = !t.checked;
        toast(err.message, "error");
      }
    });

    $("#saveBtn", el).onclick = (e) =>
      busy(e.currentTarget, async () => {
        const content = {
          announcement: { on: $("#aOn", el).checked, text: $("#aText", el).value },
          banner: { title: $("#bTitle", el).value, subtitle: $("#bSub", el).value, image: banner.get()[0] || "" },
          sections: Object.fromEntries(Object.keys(sections).map((k) => [k, $("#sec_" + k, el).checked])),
          about: $("#about", el).value,
          contact: { email: $("#cEmail", el).value, phone: $("#cPhone", el).value, address: $("#cAddr", el).value, hours: $("#cHours", el).value },
          social: Object.fromEntries(["instagram", "facebook", "tiktok", "whatsapp", "youtube"].map((s) => [s, $("#so_" + s, el).value.trim()])),
          promos: promos.filter((p) => p.text.trim()),
        };
        await api("content.save", { content });
        toast("Website content saved");
      });
  },
};
