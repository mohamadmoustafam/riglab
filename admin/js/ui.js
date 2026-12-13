/*
 * ui.js - reusable pieces of the dashboard pages: tables with sorting and pages,
 * loading and empty states, picture pickers, charts, and PDF / Excel export.
 */

/* ---------- loading / empty states ---------- */
const loadingHtml = (rows = 5) =>
  `<div class="grid" style="gap:10px">${'<div class="skeleton" style="height:42px"></div>'.repeat(rows)}</div>`;
const emptyHtml = (text, iconName = "box") => `<div class="empty">${icon(iconName)}<p>${esc(text)}</p></div>`;

/*
 * tableHtml({ columns, rows, sort, dir })
 *   columns: [{ key, label, render(row) -> html, sortable, cls }]
 * Returns the HTML of a table. Clicking a sortable header sends a "sort" event
 * that the page listens to (see bindTable).
 */
function tableHtml({ columns, rows, sort = "", dir = "asc", empty = "Nothing here yet." }) {
  if (!rows.length) return emptyHtml(empty);
  const head = columns
    .map((c) => {
      const arrow = c.sortable && sort === c.key ? (dir === "asc" ? " ▲" : " ▼") : "";
      return `<th class="${c.cls || ""} ${c.sortable ? "sortable" : ""}" ${c.sortable ? `data-sort="${c.key}"` : ""}>${esc(c.label)}${arrow}</th>`;
    })
    .join("");
  const body = rows
    .map((r) => `<tr>${columns.map((c) => `<td class="${c.cls || ""}">${c.render ? c.render(r) : esc(r[c.key])}</td>`).join("")}</tr>`)
    .join("");
  return `<div class="tableWrap"><table class="t"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
}

// The "Page 2 of 5" bar under a table. onPage(n) is called with the new page number.
function pagerHtml(res) {
  if (!res || res.pages <= 1) return res ? `<div class="pager"><span class="mute small">${num(res.total)} result(s)</span></div>` : "";
  const p = res.page;
  const btn = (n, label = n, disabled = false) =>
    `<button class="btn ghost sm" data-page="${n}" ${disabled ? "disabled" : ""} ${n === p ? 'aria-current="page"' : ""}>${label}</button>`;
  // show first, last, and 2 pages around the current one
  const pages = [];
  for (let i = 1; i <= res.pages; i++) if (i === 1 || i === res.pages || Math.abs(i - p) <= 2) pages.push(i);
  let html = "";
  pages.forEach((n, i) => {
    if (i && n - pages[i - 1] > 1) html += '<span class="mute">…</span>';
    html += n === p ? `<button class="btn sm" disabled>${n}</button>` : btn(n);
  });
  return `<div class="pager"><span class="mute small">${num(res.total)} result(s) · page ${p} of ${res.pages}</span>
    <div class="pages">${btn(p - 1, "‹ Prev", p <= 1)}${html}${btn(p + 1, "Next ›", p >= res.pages)}</div></div>`;
}

// Connect sorting headers and page buttons inside an element to a "state" object, then reload
function bindTable(el, state, reload) {
  el.addEventListener("click", (e) => {
    const th = e.target.closest("[data-sort]");
    if (th) {
      state.dir = state.sort === th.dataset.sort && state.dir === "asc" ? "desc" : "asc";
      state.sort = th.dataset.sort;
      state.page = 1;
      reload();
    }
    const pg = e.target.closest("[data-page]");
    if (pg && !pg.disabled) {
      state.page = Number(pg.dataset.page);
      reload();
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  });
}

/* ---------- pictures ---------- */
// Read an image file, shrink it to at most `max` pixels, return it as a JPEG/PNG data URL
function readImage(file, max = 1200) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith("image/")) return reject(new Error("Choose a picture file."));
    if (file.size > 15e6) return reject(new Error("The picture is too large (max 15 MB)."));
    const fr = new FileReader();
    fr.onload = () => {
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * k);
        c.height = Math.round(img.height * k);
        const x = c.getContext("2d");
        if (file.type !== "image/png") {
          x.fillStyle = "#fff"; // JPEG has no transparency: use a white background
          x.fillRect(0, 0, c.width, c.height);
        }
        x.drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL(file.type === "image/png" ? "image/png" : "image/jpeg", 0.85));
      };
      img.onerror = () => reject(new Error("This picture cannot be read."));
      img.src = fr.result;
    };
    fr.readAsDataURL(file);
  });
}

/*
 * imagePicker(container, { images, max }) draws picture tiles with an "Add" tile.
 * Pictures can be chosen or dragged in, removed, and the first one is the main picture.
 * Returns { get() } to read the list (new pictures as data URLs, old ones as paths).
 */
function imagePicker(container, { images = [], max = 8, label = "Add picture" } = {}) {
  let list = [...images];
  const input = document.createElement("input");
  input.type = "file";
  input.accept = "image/*";
  input.multiple = max > 1;
  input.hidden = true;
  const draw = () => {
    container.innerHTML =
      `<div class="pics">${list
        .map(
          (src, i) => `<div class="pic"><img src="${esc(imgUrl(src))}" alt="Picture ${i + 1}">${i === 0 && max > 1 ? '<span class="main">Main</span>' : ""}
          <button type="button" data-rm="${i}" aria-label="Remove picture">✕</button></div>`,
        )
        .join("")}${list.length < max ? `<button type="button" class="addPic">${icon("plus")}<br>${esc(label)}</button>` : ""}</div>`;
    container.append(input);
  };
  const add = async (files) => {
    for (const f of [...files].slice(0, max - list.length)) {
      try {
        list.push(await readImage(f));
      } catch (e) {
        toast(e.message, "error");
      }
    }
    draw();
  };
  container.addEventListener("click", (e) => {
    const rm = e.target.closest("[data-rm]");
    if (rm) {
      list.splice(Number(rm.dataset.rm), 1);
      draw();
    }
    if (e.target.closest(".addPic")) input.click();
  });
  input.onchange = () => add(input.files);
  container.addEventListener("dragover", (e) => {
    e.preventDefault();
    $(".addPic", container)?.classList.add("over");
  });
  container.addEventListener("drop", (e) => {
    e.preventDefault();
    add(e.dataTransfer.files);
  });
  draw();
  return { get: () => [...list] };
}

/* ---------- charts (Chart.js) ---------- */
const CHARTS = []; // every chart on the current page, destroyed when the page changes
function themeColor(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}
// makeChart(canvas, type, labels, datasets, options) with colours from the current theme
function makeChart(canvas, type, labels, datasets, extra = {}) {
  if (!window.Chart) {
    canvas.parentElement.innerHTML = emptyHtml("Charts need an internet connection (Chart.js).", "reports");
    return null;
  }
  const ink = themeColor("--mute"), line = themeColor("--line");
  const palette = [themeColor("--acc"), themeColor("--acc2"), "#8b5cf6", "#22c55e", "#f59e0b", "#f43f5e", "#14b8a6", "#64748b", "#ec4899"];
  datasets.forEach((d, i) => {
    const c = palette[i % palette.length];
    if (type === "doughnut" || type === "pie") d.backgroundColor = d.backgroundColor || palette;
    else {
      d.borderColor = d.borderColor || c;
      d.backgroundColor = d.backgroundColor || (type === "line" ? c + "22" : c);
      d.borderRadius = type === "bar" ? 6 : undefined;
      d.tension = 0.35;
      d.fill = type === "line";
      d.pointRadius = 2;
    }
  });
  const chart = new Chart(canvas, {
    type,
    data: { labels, datasets },
    options: Object.assign(
      {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        plugins: { legend: { labels: { color: ink, boxWidth: 12 } } },
        scales:
          type === "doughnut" || type === "pie"
            ? {}
            : { x: { ticks: { color: ink, maxRotation: 0, autoSkipPadding: 12 }, grid: { color: line } },
                y: { ticks: { color: ink }, grid: { color: line }, beginAtZero: true } },
      },
      extra,
    ),
  });
  CHARTS.push(chart);
  return chart;
}
function destroyCharts() {
  while (CHARTS.length) CHARTS.pop().destroy();
}

/* ---------- export to Excel and PDF ---------- */
// Load a script from the internet only when it is needed
const loadScript = (src) =>
  new Promise((ok, fail) => {
    if ($(`script[src="${src}"]`)) return ok();
    const s = document.createElement("script");
    s.src = src;
    s.onload = ok;
    s.onerror = () => fail(new Error("Could not load the export tool. Check the internet connection."));
    document.head.append(s);
  });

// sheets = [{ name, head: [...], rows: [[...], ...] }]
async function exportExcel(filename, sheets) {
  await loadScript("https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js");
  const wb = XLSX.utils.book_new();
  sheets.forEach((s) => XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([s.head, ...s.rows]), s.name.slice(0, 31)));
  XLSX.writeFile(wb, filename + ".xlsx");
}
async function exportPdf(filename, title, subtitle, sheets) {
  await loadScript("https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js");
  await loadScript("https://cdn.jsdelivr.net/npm/jspdf-autotable@3.8.2/dist/jspdf.plugin.autotable.min.js");
  const doc = new window.jspdf.jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
  doc.setFontSize(18);
  doc.text(title, 40, 50);
  doc.setFontSize(10);
  doc.text(subtitle, 40, 68);
  let y = 90;
  sheets.forEach((s) => {
    doc.setFontSize(12);
    doc.text(s.name, 40, y);
    doc.autoTable({ startY: y + 8, head: [s.head], body: s.rows, styles: { fontSize: 9 }, headStyles: { fillColor: [31, 107, 255] }, margin: { left: 40, right: 40 } });
    y = doc.lastAutoTable.finalY + 28;
    if (y > 760) {
      doc.addPage();
      y = 50;
    }
  });
  doc.save(filename + ".pdf");
}

/* ---------- small form helpers ---------- */
const sw = (id, checked, label, disabled = false) =>
  `<label class="switch"><input type="checkbox" id="${id}" ${checked ? "checked" : ""} ${disabled ? "disabled" : ""}><i></i>${esc(label)}</label>`;
const statusBadge = (s) => {
  const cls = { Pending: "warn", Confirmed: "acc", Processing: "acc", Shipped: "acc", Delivered: "ok", Cancelled: "bad", Returned: "bad" }[s] || "";
  return `<span class="badge ${cls}">${esc(s)}</span>`;
};
const PAY_NAMES = { card: "Visa / Mastercard", cod: "Cash on delivery", pos: "Card on delivery", whish: "Whish Money", omt: "OMT", bank: "Bank transfer" };
