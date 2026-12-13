/*
 * categories.js - add, edit, delete, switch on/off, and reorder the categories
 * (with the ▲ ▼ buttons; the new order is saved at once).
 */
PAGES.categories = {
  rows: [],

  async render(el) {
    el.innerHTML = `
      <div class="pagehead"><div><h1>Categories</h1><p>The 8 built-in categories belong to the 3D builder: they can be renamed and switched off, not deleted.</p></div>
        <button class="btn" id="addBtn">${icon("plus")}Add category</button></div>
      <div class="card"><div id="list">${loadingHtml(6)}</div></div>`;
    const list = $("#list", el);
    const load = async () => {
      try {
        this.rows = (await api("categories.list")).rows;
      } catch (e) {
        list.innerHTML = emptyHtml(e.message, "alert");
        return;
      }
      list.innerHTML = tableHtml({
        empty: "No categories yet.",
        columns: [
          { key: "o", label: "Order", render: (c) => `<div class="row" style="gap:4px"><button class="btn ghost sm" data-up="${c.id}" aria-label="Move up">▲</button><button class="btn ghost sm" data-down="${c.id}" aria-label="Move down">▼</button></div>` },
          { key: "img", label: "", render: (c) => (c.image ? `<img class="thumb" src="${esc(imgUrl(c.image))}" alt="">` : `<span class="thumb" style="display:grid;place-items:center">${icon("categories")}</span>`) },
          { key: "name", label: "Category", render: (c) => `<b>${esc(c.name)}</b><div class="mute small">${esc(c.slug)}${c.builtin ? " · built-in" : ""}</div>` },
          { key: "d", label: "Description", render: (c) => `<span class="mute small">${esc((c.description || "—").slice(0, 90))}</span>` },
          { key: "p", label: "Products", cls: "n", render: (c) => num(c.products) },
          { key: "a", label: "Active", render: (c) => (c.active ? '<span class="badge ok">Active</span>' : '<span class="badge">Inactive</span>') },
          {
            key: "x", label: "", cls: "n",
            render: (c) => `<button class="btn ghost sm" data-edit="${c.id}">${icon("edit")}Edit</button>${c.builtin ? "" : ` <button class="btn ghost sm" data-del="${c.id}" aria-label="Delete">${icon("trash")}</button>`}`,
          },
        ],
        rows: this.rows,
      });
    };
    $("#addBtn", el).onclick = () => this.edit(null, load);
    list.addEventListener("click", async (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      const d = b.dataset;
      if (d.edit) this.edit(this.rows.find((c) => c.id == d.edit), load);
      if (d.del) {
        const c = this.rows.find((x) => x.id == d.del);
        if (await confirmBox(`Delete the category "${c.name}"?`)) {
          await busy(b, async () => {
            await api("categories.delete", { id: c.id });
            toast("Category deleted");
            load();
          });
        }
      }
      if (d.up || d.down) {
        // swap with the neighbour, then save the whole new order
        const ids = this.rows.map((c) => c.id);
        const i = ids.indexOf(d.up || d.down);
        const j = d.up ? i - 1 : i + 1;
        if (j < 0 || j >= ids.length) return;
        [ids[i], ids[j]] = [ids[j], ids[i]];
        await busy(b, async () => {
          await api("categories.reorder", { ids });
          load();
        });
      }
    });
    load();
  },

  edit(c, reload) {
    c = c || { id: 0, name: "", description: "", image: "", active: true };
    const m = openModal({
      title: c.id ? "Edit category" : "Add category",
      body: `<div class="form">
        <label class="field"><span>Name *</span><input type="text" id="cName" value="${esc(c.name)}"></label>
        <label class="field"><span>Description</span><textarea id="cDesc">${esc(c.description || "")}</textarea></label>
        <div class="field"><span>Picture</span><div id="cPic"></div></div>
        ${sw("cActive", c.active, "Active (shown in the shop)")}
        <p class="small" id="cErr" style="color:var(--bad);margin:0"></p></div>`,
      footer: `<button class="btn ghost" data-close>Cancel</button><button class="btn" id="cSave">Save</button>`,
    });
    const pic = imagePicker($("#cPic", m.el), { images: c.image ? [c.image] : [], max: 1 });
    $("#cSave", m.el).onclick = () =>
      busy($("#cSave", m.el), async () => {
        try {
          await api("categories.save", { id: c.id, name: $("#cName", m.el).value, description: $("#cDesc", m.el).value, image: pic.get()[0] || "", active: $("#cActive", m.el).checked });
        } catch (e) {
          $("#cErr", m.el).textContent = e.message;
          return;
        }
        toast("Category saved");
        m.close();
        reload();
      });
  },
};
