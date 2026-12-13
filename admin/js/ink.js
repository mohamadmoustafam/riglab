/*
 * ink.js - the same "poured ink" light / dark switch as the shop (js/theme.js),
 * for the dashboard. The new background colour pours out of the theme button,
 * drips down from the top, covers the screen, then the dashboard underneath is
 * switched and the ink shrinks away back into the button.
 *
 * inkSwap(next, ox, oy, apply)
 *   next   = "dark" or "light"
 *   ox, oy = where the ink starts (the centre of the theme button)
 *   apply  = function that really changes the theme (setTheme in main.js)
 */

// true while the ink animation is running, so a double click does not start two
let inking = false;
function inkSwap(next, ox, oy, apply) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    apply(next);
    return;
  }
  if (inking) return;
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
  const col = next === "dark" ? "#071029" : "#eef5ff",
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
      apply(next);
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
