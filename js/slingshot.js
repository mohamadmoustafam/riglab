/*
 * slingshot.js - the "slingshot" password field on the sign-in page (#login).
 *
 * When someone signs in with a wrong password, or creates an account with a weak one, the field acts
 * like a slingshot: the password dots gather in the middle, the bottom edge of the
 * box stretches down like a rubber band, then it lets go and the dots are thrown
 * up and off the page. The box wobbles back and is left empty.
 *
 * slingshot(input) -> Promise that finishes when the animation is over.
 * It only uses a temporary overlay on top of the page (nothing is changed in the
 * form except the input value, which is cleared at the end).
 */
function slingshot(input) {
  // reduced motion: no animation, just empty the box
  if (RM) {
    input.value = "";
    input.dispatchEvent(new Event("input"));
    return Promise.resolve();
  }
  const r = input.getBoundingClientRect(),
    cs = getComputedStyle(input),
    red = getComputedStyle(document.documentElement).getPropertyValue("--bad").trim() || "#e5484d",
    ink = cs.color,
    // what the user sees in the box: dots for a hidden password, the text if the eye is open
    shown = input.type === "password" ? "•".repeat(input.value.length) : input.value,
    chars = [...shown.slice(0, 28)];

  // overlay: an SVG for the rubber bands + one span per character
  const ov = document.createElement("div");
  ov.className = "sling";
  ov.innerHTML = `<svg width="${innerWidth}" height="${innerHeight}"><path class="band"/><path class="pouch"/></svg>`;
  document.body.append(ov);
  const band = ov.querySelector(".band"),
    pouch = ov.querySelector(".pouch");
  band.style.stroke = red;
  pouch.style.fill = red;

  // the characters start exactly where they are in the input
  const padL = parseFloat(cs.paddingLeft) || 14,
    padT = parseFloat(cs.paddingTop) || 20,
    lineY = r.top + padT + 2,
    spans = chars.map((c) => {
      const s = document.createElement("span");
      s.textContent = c;
      s.style.font = cs.font;
      s.style.color = ink;
      ov.append(s);
      return s;
    });
  let x0 = r.left + padL;
  const P = spans.map((s) => {
    const w = s.getBoundingClientRect().width || 8,
      p = { s, w, sx: x0, sy: lineY, x: x0, y: lineY, vx: 0, vy: 0, rot: 0, vr: 0, sc: 1 };
    x0 += w;
    return p;
  });
  input.style.color = "transparent";
  input.style.caretColor = "transparent";

  // the rubber band is fixed to the two bottom corners of the box
  const L = { x: r.left + 6, y: r.bottom - 2 },
    R = { x: r.right - 6, y: r.bottom - 2 },
    cx = (L.x + R.x) / 2,
    totalW = P.reduce((a, p) => a + p.w, 0),
    pullY = Math.min(90, innerHeight - r.bottom - 20); // how far down it is pulled
  const ease = (t) => 1 - Math.pow(1 - t, 3),
    lerp = (a, b, t) => a + (b - a) * t;

  // draws the two bands from the corners to the pouch at (px, py)
  const drawBand = (px, py, op) => {
    const hw = Math.max(14, Math.min(totalW / 2 + 8, 60));
    band.setAttribute(
      "d",
      `M${L.x},${L.y} Q${lerp(L.x, px - hw, 0.6)},${lerp(L.y, py, 0.75)} ${px - hw},${py} ` +
        `M${R.x},${R.y} Q${lerp(R.x, px + hw, 0.6)},${lerp(R.y, py, 0.75)} ${px + hw},${py}`,
    );
    pouch.setAttribute(
      "d",
      `M${px - hw},${py - 4} Q${px},${py + 16} ${px + hw},${py - 4} Q${px},${py + 8} ${px - hw},${py - 4}z`,
    );
    band.style.opacity = pouch.style.opacity = op;
  };

  const T_GATHER = 220,
    T_PULL = 620,
    T_HOLD = 160,
    T_FLY = 1100,
    tRelease = T_GATHER + T_PULL + T_HOLD;
  let released = false;
  const t0 = performance.now();

  return new Promise((done) => {
    const frame = (now) => {
      const t = now - t0;
      // 1) the dots slide together into the middle of the box
      if (t < T_GATHER + T_PULL + T_HOLD) {
        const g = ease(Math.min(1, t / T_GATHER));
        let gx = cx - totalW / 2;
        const pull = t < T_GATHER ? 0 : ease(Math.min(1, (t - T_GATHER) / T_PULL));
        // 2) pulled down; a little tremble while holding at full tension
        const shake = t > T_GATHER + T_PULL ? Math.sin(t / 9) * 1.6 : 0,
          py = lineY + pull * pullY;
        P.forEach((p) => {
          p.x = lerp(p.sx, gx, g) + shake;
          p.y = py;
          gx += p.w;
        });
        drawBand(cx + shake, py + 12, pull > 0 ? 1 : 0);
        // the box itself is dragged a little toward the pull
        input.style.transform = `translateY(${pull * 6}px) scaleY(${1 + pull * 0.05})`;
      } else {
        // 3) let go: every dot gets thrown upward with its own speed and spin
        if (!released) {
          released = true;
          P.forEach((p, i) => {
            p.vx = (Math.random() - 0.5) * 7 + (i - P.length / 2) * 0.35;
            p.vy = -(30 + Math.random() * 10);
            p.vr = (Math.random() - 0.5) * 40;
          });
          input.animate(
            [
              { transform: "translateY(6px) scaleY(1.05)" },
              { transform: "translateY(-7px) scaleY(.94)" },
              { transform: "translateY(3px) scaleY(1.02)" },
              { transform: "translateY(-1px)" },
              { transform: "none" },
            ],
            { duration: 520, easing: "ease-out" },
          );
          input.style.transform = "";
        }
        const k = t - tRelease;
        P.forEach((p) => {
          p.vy += 0.55; // gravity (light, so they leave the page)
          p.x += p.vx;
          p.y += p.vy;
          p.rot += p.vr;
          p.sc = Math.min(1.8, p.sc + 0.05); // they grow a bit while flying
        });
        // the band springs back and wobbles (damped spring)
        const off = pullY * Math.exp(-k / 110) * Math.cos(k / 38);
        drawBand(cx, lineY + 12 + off, Math.max(0, 1 - k / 420));
      }
      P.forEach((p) => {
        p.s.style.transform = `translate(${p.x}px,${p.y}px) rotate(${p.rot}deg) scale(${p.sc})`;
      });
      if (t < tRelease + T_FLY) requestAnimationFrame(frame);
      else {
        ov.remove();
        input.style.color = input.style.caretColor = input.style.transform = "";
        input.value = "";
        input.dispatchEvent(new Event("input"));
        done();
      }
    };
    requestAnimationFrame(frame);
  });
}
