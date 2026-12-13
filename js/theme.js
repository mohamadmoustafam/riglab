/*
 * theme.js - light / dark theme, the "ink pour" theme animation,
 * and the "hug" effect on the Start building button.
 *
 * Light theme = light blue, dark theme = navy. The colours themselves live in
 * css/style.css as CSS variables (--bg, --ink, --acc ...). Switching theme only
 * changes one attribute: <html data-theme="dark"> and the CSS does the rest.
 *
 * Names used here:
 *   x    = the 2D drawing context of the ink canvas (what we draw with)
 *   W, H = window width / height in pixels
 *   ox, oy = the point the ink starts from (the centre of the theme button)
 *   D    = the distance from that point to the farthest screen corner
 *          (a circle this big covers the whole screen)
 */

/*
 * store = a safe wrapper around localStorage (the browser's small saved storage).
 * localStorage throws errors in some private/blocked modes, so we try/catch it and
 * just do nothing instead of crashing the page.
 */
const store = {
  get(k) {
    try {
      return localStorage.getItem(k);
    } catch (e) {
      return null;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(k, v);
    } catch (e) {}
  },
};
// setTheme("dark" | "light"): applies the theme and remembers it for next visit.
const setTheme = (t) => {
  document.documentElement.dataset.theme = t;
  store.set("riglab-theme", t);
};
/*
 * On page load: use the saved theme, or if there is none, follow the
 * computer's own setting (Windows dark mode -> navy theme).
 */
setTheme(
  store.get("riglab-theme") ||
    (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"),
);
// true while the ink animation is running, so a double click does not start two.
let inking = false;
/*
 * inkSwap(next, ox, oy): the "poured ink" theme change.
 * How it works:
 *  1. put a full-screen <canvas> on top of the page
 *  2. for ~1 second draw growing blobs + drips in the NEW background colour,
 *     starting from the theme button (ox, oy)
 *  3. when the screen is fully covered, really switch the theme underneath
 *  4. shrink/fade the canvas away so the page in the new theme appears
 */
function inkSwap(next, ox, oy) {
  if (RM || inking) {
    setTheme(next);
    return;
  }
  inking = true;
  const cv = document.createElement("canvas"),
    // dpr = device pixel ratio. On sharp (high-DPI) screens we draw at 2x so the ink is not blurry.
    dpr = Math.min(devicePixelRatio, 2),
    W = innerWidth,
    H = innerHeight;
  cv.className = "ink";
  cv.width = W * dpr;
  cv.height = H * dpr;
  document.body.append(cv);
  const x = cv.getContext("2d");
  x.scale(dpr, dpr);
  // col = colour of the ink (= new background), rim = the blue edge drawn around the main blob
  const col = next === "dark" ? "#081230" : "#e9f3ff",
    rim = next === "dark" ? "#4d8dff" : "#1f6bff",
    D = Math.hypot(Math.max(ox, W - ox), Math.max(oy, H - oy)) * 1.15;
  // sats = 7 small "satellite" blobs splashed around the button. dl = delay before each one starts, k = its size.
  const sats = [...Array(7)].map((_, i) => {
    const a = Math.random() * 6.28,
      d = 60 + Math.random() * 160;
    return {
      x: ox + Math.cos(a) * d,
      y: oy + Math.sin(a) * d,
      dl: 0.05 + i * 0.04,
      k: 0.25 + Math.random() * 0.35,
    };
  });
  // drips = 16 vertical streaks that run down from the top. x = position, w = width, v = speed.
  const drips = [...Array(16)].map(() => ({
    x: Math.random() * W,
    w: 14 + Math.random() * 44,
    v: 0.6 + Math.random() * 0.8,
    dl: Math.random() * 0.35,
  }));
  /*
   * ease(t): makes movement start fast and slow down at the end (t goes 0 -> 1).
   * blob(): draws a wobbly circle. Its radius is changed by two sine waves so the
   * edge looks like liquid instead of a perfect circle.
   */
  const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.pow(1 - t, 3)),
    blob = (cx, cy, r, t, ph) => {
      x.beginPath();
      for (let i = 0; i <= 72; i++) {
        const a = (i / 72) * 6.283,
          rr =
            r * (1 + 0.07 * Math.sin(a * 5 + t * 9 + ph) + 0.045 * Math.sin(a * 11 - t * 7 + ph));
        i
          ? x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr)
          : x.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
      }
      x.closePath();
    };
  // t0 = start time, dur = how long the pour lasts (950 ms)
  const t0 = performance.now(),
    dur = 950;
  let swapped = false;
  // frame() runs once per screen refresh (~60 times a second) and redraws everything.
  const frame = (now) => {
    const t = (now - t0) / dur;
    x.clearRect(0, 0, W, H);
    x.fillStyle = col;
    // each drip: a long rounded rectangle growing downward + a round drop at its end
    for (const d of drips) {
      const p = ease((t - d.dl) / 0.8);
      if (p <= 0) continue;
      const len = H * 1.2 * p * d.v;
      x.beginPath();
      x.roundRect
        ? x.roundRect(d.x - d.w / 2, -20, d.w, len, d.w / 2)
        : x.rect(d.x - d.w / 2, -20, d.w, len);
      x.fill();
      x.beginPath();
      x.arc(d.x, len - 20, d.w * 0.62, 0, 7);
      x.fill();
    }
    // satellite blobs grow after their own small delay
    for (const s2 of sats) {
      const p = ease((t - s2.dl) / 0.75);
      if (p > 0) {
        blob(s2.x, s2.y, D * s2.k * p, t, s2.x);
        x.fill();
      }
    }
    // the main blob grows from the button until its radius D covers the whole screen
    const r = D * ease(t);
    blob(ox, oy, r, t, 0);
    x.fill();
    x.lineWidth = 6;
    x.strokeStyle = rim;
    x.globalAlpha = Math.max(0, 1 - t);
    x.stroke();
    x.globalAlpha = 1;
    // not finished yet -> ask the browser to call frame() again on the next refresh
    if (t < 1) {
      requestAnimationFrame(frame);
      return;
    }
    // finished: fill everything, switch the real theme, then reveal it with a shrinking circle and remove the canvas
    if (!swapped) {
      swapped = true;
      x.fillStyle = col;
      x.fillRect(0, 0, W, H);
      setTheme(next);
      cv.animate(
        [
          { opacity: 1, clipPath: `circle(150% at ${ox}px ${oy}px)` },
          { opacity: 0, clipPath: `circle(0% at ${ox}px ${oy}px)` },
        ],
        { duration: 650, easing: "cubic-bezier(.6,0,.3,1)", fill: "forwards" },
      ).onfinish = () => {
        cv.remove();
        inking = false;
      };
    }
  };
  requestAnimationFrame(frame);
}
// The theme button in the top bar: start the ink from the centre of the button.
$("#themeBtn").onclick = (e) => {
  const r = e.currentTarget.getBoundingClientRect();
  inkSwap(
    document.documentElement.dataset.theme === "dark" ? "light" : "dark",
    r.left + r.width / 2,
    r.top + r.height / 2,
  );
};
/* the Start building button reaches out and hugs the cursor */
/*
 * "HUG" EFFECT on the Start building button (home page).
 * When the mouse comes near, the button leans toward it and two blue "arms"
 * (SVG curves in <svg id="hugsvg">) reach out and wrap around the cursor.
 * Only on computers with a mouse (pointer:fine) and when animations are allowed.
 *   mx, my = mouse position
 *   cur    = how strong the hug is right now, 0 (none) .. 1 (full). It moves
 *            smoothly toward "goal" so the effect eases in and out.
 *   raf    = id of the pending animation frame (0 = none scheduled)
 */
(() => {
  const btn = $("#startBtn"),
    wrap = $("#hugw"),
    aL = $("#armL"),
    aR = $("#armR"),
    dot = $("#hugdot");
  if (!btn || RM || !matchMedia("(pointer:fine)").matches) return;
  let mx = -999,
    my = -999,
    cur = 0,
    raf = 0;
  // clear(): hide both arms and the glow dot
  const clear = () => {
    aL.setAttribute("d", "");
    aR.setAttribute("d", "");
    dot.setAttribute("r", 0);
  };
  // tick(): recalculates the hug for the current mouse position
  const tick = () => {
    raf = 0;
    const r = wrap.getBoundingClientRect();
    if (!r.width) {
      clear();
      return;
    }
    // cx, cy = centre of the button. ex, ey = how far the mouse is OUTSIDE the button edges. dist = that distance.
    const cx = r.left + r.width / 2,
      cy = r.top + r.height / 2,
      dx = mx - cx,
      dy = my - cy,
      ex = Math.max(0, Math.abs(dx) - r.width / 2),
      ey = Math.max(0, Math.abs(dy) - r.height / 2),
      dist = Math.hypot(ex, ey);
    // closer than 170 px -> hug starts; touching the button -> full hug
    const goal = dist > 170 ? 0 : 1 - dist / 170;
    cur += (goal - cur) * 0.25;
    if (cur < 0.02) {
      btn.style.transform = "";
      btn.classList.remove("hugging");
      clear();
      return;
    }
    // the button slides a bit toward the mouse (tx, ty) and squashes slightly (sq) when touched
    const pull = Math.min(1, cur * 1.3),
      tx = dx * 0.22 * pull,
      ty = dy * 0.28 * pull,
      sq = dist < 8 ? 1 : 0;
    btn.style.transform = `translate(${tx}px,${ty}px) scale(${1 + 0.06 * cur + 0.04 * sq},${1 + 0.06 * cur - 0.06 * sq}) rotate(${dx * 0.02 * pull}deg)`;
    btn.classList.toggle("hugging", cur > 0.5);
    if (dist < 6) {
      clear();
      dot.setAttribute("r", 0);
    } else {
      // L / R = where the left and right arms start (the button sides). reachL/reachR = where they end, beside the cursor.
      const L = [cx + tx - r.width / 2 + 6, cy + ty],
        R = [cx + tx + r.width / 2 - 6, cy + ty],
        k = cur,
        rad = 18;
      const reachL = [L[0] + (mx - rad - L[0]) * k, L[1] + (my - L[1]) * k],
        reachR = [R[0] + (mx + rad - R[0]) * k, R[1] + (my - R[1]) * k];
      /*
       * SVG path: M = move to start, C = a smooth curve, A = an arc that curls around the
       * cursor once the hug is strong (k > 0.6)
       */
      aL.setAttribute(
        "d",
        `M${L[0]},${L[1]} C${L[0] - 50 * k},${L[1] - 70 * k} ${reachL[0] - 40 * k},${reachL[1] - 50 * k} ${reachL[0]},${reachL[1]}` +
          (k > 0.6 ? ` A${rad} ${rad} 0 0 1 ${mx},${my - rad}` : ""),
      );
      aR.setAttribute(
        "d",
        `M${R[0]},${R[1]} C${R[0] + 50 * k},${R[1] + 70 * k} ${reachR[0] + 40 * k},${reachR[1] + 50 * k} ${reachR[0]},${reachR[1]}` +
          (k > 0.6 ? ` A${rad} ${rad} 0 0 1 ${mx},${my + rad}` : ""),
      );
      aL.style.opacity = aR.style.opacity = Math.min(1, k * 1.6);
      dot.setAttribute("cx", mx);
      dot.setAttribute("cy", my);
      dot.setAttribute("r", k > 0.6 ? (k - 0.6) * 40 : 0);
    }
    // keep animating until cur has reached goal
    if (Math.abs(goal - cur) > 0.01) raf = requestAnimationFrame(tick);
  };
  // every mouse move (and scroll) schedules one tick() for the next frame
  addEventListener(
    "pointermove",
    (e) => {
      mx = e.clientX;
      my = e.clientY;
      if (!raf) raf = requestAnimationFrame(tick);
    },
    { passive: true },
  );
  addEventListener(
    "scroll",
    () => {
      if (!raf) raf = requestAnimationFrame(tick);
    },
    { passive: true },
  );
  // changing page -> reset the button
  addEventListener("hashchange", () => {
    cur = 0;
    btn.style.transform = "";
    clear();
  });
})();
