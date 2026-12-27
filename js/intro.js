/*
 * intro.js - the RigLab logo, drawn in code (SVG), and the opening animation.
 * Runs FIRST, before everything else.
 *
 * THE LOGO is not a picture: logoSvg() writes it as SVG shapes, so it stays sharp
 * at every size and every part can be animated on its own:
 *   .circ    = the 3 circuit lines with their round "pads" on the left
 *   .rFill   = the R (top bar, round bowl, leg) + its lighter top face
 *   .rFoot   = the small wedge at the bottom left
 *   .rSwoosh = the swoosh that goes around the R
 *
 * THE ANIMATION (about 2.5 s, click anywhere to skip):
 *   1. the 3 pads pop in and glow
 *   2. the circuit lines draw themselves from the pads, and a spark of light runs along each one
 *   3. the outline of the R is drawn, then the R fills with colour from left to right
 *   4. the foot slides in, the swoosh sweeps around the R from left to right
 *   5. the whole logo glows, a light passes over it, the name "RigLab" appears letter by letter
 *   6. first visit: the logo breaks into code characters that become a processor and
 *      then the PC of the home page (js/journey.js). Next visits in the same tab:
 *      when the page is loaded, the logo flies and shrinks into its place in the top bar
 *      ("FLIP": measure where it is, measure where it must go, animate the difference)
 *
 * If the user turned animations off in the system, there is no intro.
 */

// The shapes of the logo (SVG path data), in a 900 x 532 drawing area.
// Traced from the original picture: x goes right, y goes down.
const R_BODY = "M150 125 L585 125 C640 125 640 205 585 205 L410 205 L580 505 L820 505 L616 340 C730 312 770 245 770 165 C770 70 702 2 595 2 L250 2 Z";
const R_TOP = "M250 2 L595 2 C702 2 770 70 770 165 C770 200 760 232 742 262 C752 225 748 165 712 132 C680 106 640 100 592 100 L170 100 Z";
const R_SHADE = "M140 112 L585 112 C655 112 655 218 585 218 L400 218"; // dark edge around the hole (depth)
const R_RIM = "M595 2 C702 2 770 70 770 165 C770 245 730 312 616 340"; // light edge on the round side
const R_LEG = "M490 365 L580 505 L820 505 L650 368 Z";
const R_FOOT = "M285 305 L366 385 L126 490 Z";
const R_SWOOSH = "M0 532 C33 524 133 500 200 482 C267 464 333 447 400 427 C467 407 541 383 600 361 C659 339 710 319 752 296 C794 273 826 246 850 222 C874 198 888 169 893 150 C898 131 888 118 878 108 C868 98 853 94 835 90 C817 86 779 86 768 85 L768 85 C775 89 802 98 812 108 C822 118 829 132 828 148 C827 164 822 184 808 203 C794 222 777 241 742 262 C707 283 657 307 600 330 C543 353 467 378 400 401 C333 424 267 443 200 465 C133 487 33 521 0 532 Z";
const R_SWOOSH_MID = "M-20 540 C17 529 130 494 200 474 C270 452 333 435 400 414 C467 393 542 368 600 346 C658 323 709 301 747 279 C785 257 810 234 829 212 C848 191 858 166 860 149 C863 132 857 118 845 108 C833 98 799 91 790 88"; // the middle line of the swoosh (for the gap and the drawing)
const R_TRACES = ["M110 170 H316 L440 291 H468 L512 336", "M182 222 H300 L406 324 H448 L482 358", "M105 277 H300 L380 354 H440 L466 380"];
const R_PADS = [[86, 170], [158, 222], [81, 277]];

/*
 * logoSvg(p) -> the logo as SVG text. p = a prefix for the ids (gradients, masks),
 * because several copies on the same page need different ids.
 */
function logoSvg(p) {
  const traces = (cls, w) => R_TRACES.map((d) => `<path class="${cls}" pathLength="1" d="${d}" stroke-width="${w}"/>`).join("");
  return `<svg class="rl" viewBox="0 0 900 532" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <defs>
    <linearGradient id="${p}b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1a5ff0"/><stop offset=".55" stop-color="#1c6cff"/><stop offset="1" stop-color="#0c34b8"/></linearGradient>
    <linearGradient id="${p}t" x1="0" y1="0" x2="1" y2=".25"><stop offset="0" stop-color="#1f78ff"/><stop offset=".6" stop-color="#16a6ff"/><stop offset="1" stop-color="#62e8ff"/></linearGradient>
    <linearGradient id="${p}l" x1="0" y1="0" x2="1" y2=".35"><stop offset="0" stop-color="#0a2a8f"/><stop offset=".6" stop-color="#1450e0"/><stop offset="1" stop-color="#2aa0ff"/></linearGradient>
    <linearGradient id="${p}s" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#0a2fb0"/><stop offset=".5" stop-color="#1a7dff"/><stop offset=".85" stop-color="#3fd8ff"/><stop offset="1" stop-color="#1a62e8"/></linearGradient>
    <linearGradient id="${p}f" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0c36c0"/><stop offset=".6" stop-color="#1a7cff"/><stop offset="1" stop-color="#3fd0ff"/></linearGradient>
    <linearGradient id="${p}c" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1e90ff"/><stop offset="1" stop-color="#0d3fd0"/></linearGradient>
    <linearGradient id="${p}shine" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".8"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
    <clipPath id="${p}cb"><path d="${R_BODY}"/></clipPath>
    <clipPath id="${p}all"><path d="${R_BODY} ${R_FOOT} ${R_SWOOSH}"/></clipPath>
    <mask id="${p}gap" maskUnits="userSpaceOnUse" x="-50" y="-50" width="1000" height="650">
      <rect x="-50" y="-50" width="1000" height="650" fill="#fff"/><path d="${R_SWOOSH_MID}" fill="none" stroke="#000" stroke-width="62"/>
    </mask>
    <mask id="${p}sw" maskUnits="userSpaceOnUse" x="-50" y="-50" width="1000" height="650">
      <path class="swPath" pathLength="1" d="${R_SWOOSH_MID}" fill="none" stroke="#fff" stroke-width="90" stroke-linecap="round"/>
    </mask>
  </defs>
  <g class="circ" fill="none" stroke="url(#${p}c)" stroke-linejoin="round" stroke-linecap="round">
    ${traces("trace", 15)}
    ${R_PADS.map(([x, y]) => `<circle class="pad" cx="${x}" cy="${y}" r="22" stroke-width="20"/>`).join("")}
  </g>
  <g class="sparks" fill="none" stroke="#d2f8ff" stroke-linecap="round" opacity="0">${traces("spark", 9)}</g>
  <g mask="url(#${p}gap)">
    <path class="outline" pathLength="1" fill="none" stroke="#3a95ff" stroke-width="5" opacity="0" d="${R_BODY}"/>
    <g class="rFill">
      <path fill="url(#${p}b)" d="${R_BODY}"/>
      <g clip-path="url(#${p}cb)">
        <path d="${R_SHADE}" fill="none" stroke="#071f78" stroke-opacity=".55" stroke-width="34"/>
        <path fill="url(#${p}l)" d="${R_LEG}"/>
        <path d="${R_RIM}" fill="none" stroke="#7ff0ff" stroke-opacity=".7" stroke-width="7"/>
      </g>
      <path fill="url(#${p}t)" d="${R_TOP}"/>
    </g>
    <path class="rFoot" fill="url(#${p}f)" d="${R_FOOT}"/>
  </g>
  <path class="rSwoosh" mask="url(#${p}sw)" fill="url(#${p}s)" d="${R_SWOOSH}"/>
  <g clip-path="url(#${p}all)"><rect class="shine" x="-300" y="-60" width="200" height="660" fill="url(#${p}shine)" opacity="0"/></g>
</svg>`;
}

// Put the logo (still, no animation) in every ".mark" of the page (the top bar)
document.addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll(".logo .mark").forEach((m, i) => (m.innerHTML = logoSvg("nl" + i)));
});

/*
 * window.introDone: a promise that resolves when the logo has landed in the top
 * bar. main.js waits for it before the heavy 3D work (building the PC, rendering the
 * product pictures), so that work does not make the logo animation stutter.
 */
let introDoneResolve;
window.introDone = new Promise((ok) => (introDoneResolve = ok));

(function () {
  const intro = document.getElementById("intro");
  if (!intro) return introDoneResolve();

  // Set the theme now (theme.js loads later), so the intro uses the right colours
  let theme = null;
  try {
    theme = localStorage.getItem("riglab-theme");
  } catch (e) {}
  theme = theme || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  document.documentElement.dataset.theme = theme;

  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    intro.remove();
    return introDoneResolve();
  }
  document.body.classList.add("introing");

  const box = document.getElementById("introLogo");
  const name = document.getElementById("introName");
  // the logo + a blurred copy behind it (the glow). The glow is blurred ONCE by CSS and
  // only its opacity is animated: the graphics card does that, so it costs nothing.
  box.innerHTML = `<div class="introGlow">${logoSvg("ig")}</div>${logoSvg("il")}`;
  // the name, one <span> per letter, so the letters can appear one after another
  name.innerHTML = [..."RigLab"].map((c) => `<span>${c}</span>`).join("");
  const main = box.querySelector(":scope > svg"); // the real logo (not the glow copy)
  const q = (s) => main.querySelectorAll(s);
  let finished = false;
  const anims = []; // every animation, so a click can jump them all to the end

  // a(element, keyframes, options): start one animation and remember it
  const a = (el, kf, o) => anims.push(el.animate(kf, { fill: "both", easing: "cubic-bezier(.2,.8,.2,1)", ...o }));

  /*
   * play(): the whole sequence. It starts only when the browser has finished reading
   * all the page's scripts (DOMContentLoaded) and has drawn two frames: reading
   * Three.js and our scripts blocks the browser for a moment, and an animation that
   * runs during that moment jumps ("lag").
   */
  function play() {
    // 1. the 3 pads pop in (each grows from its own centre)
    q(".pad").forEach((pad, i) => {
      pad.style.transformBox = "fill-box";
      pad.style.transformOrigin = "center";
      a(pad, [{ transform: "scale(0)", opacity: 0 }, { transform: "scale(1.35)", opacity: 1, offset: 0.6 }, { transform: "scale(1)", opacity: 1 }], {
        duration: 480,
        delay: i * 90,
      });
    });
    // 2. the circuit lines draw themselves. Trick: pathLength="1" makes every line
    //    "1 long"; a dash of length 1 shifted by 1 is invisible, shifted by 0 is the full line.
    q(".trace").forEach((t, i) => {
      t.style.strokeDasharray = "1";
      a(t, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 700, delay: 250 + i * 110, easing: "cubic-bezier(.5,0,.3,1)" });
    });
    //    a short spark of light (a small dash) runs along each line
    a(q(".sparks")[0], [{ opacity: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }], { duration: 1100, delay: 350 });
    q(".spark").forEach((sp, i) => {
      sp.style.strokeDasharray = "0.12 2";
      a(sp, [{ strokeDashoffset: 0.12 }, { strokeDashoffset: -1 }], { duration: 900, delay: 400 + i * 110, easing: "ease-in" });
    });
    // 3. the outline of the R draws itself, then the colour fills it from left to right
    const outline = q(".outline")[0];
    outline.style.strokeDasharray = "1";
    a(outline, [{ strokeDashoffset: 1, opacity: 1 }, { strokeDashoffset: 0, opacity: 1, offset: 0.75 }, { strokeDashoffset: 0, opacity: 0 }], {
      duration: 1100,
      delay: 550,
      easing: "ease-in-out",
    });
    a(q(".rFill")[0], [{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0 0 0)" }], { duration: 700, delay: 1050, easing: "cubic-bezier(.6,0,.2,1)" });
    // 4. the foot slides in from the bottom left, the swoosh sweeps around the R
    a(q(".rFoot")[0], [{ transform: "translate(-60px, 50px)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 600, delay: 1250 });
    const sw = q(".swPath")[0];
    sw.style.strokeDasharray = "1";
    a(sw, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 750, delay: 1400, easing: "cubic-bezier(.55,0,.25,1)" });
    // 5. glow, a light passing over the logo, and the name letter by letter
    a(box.querySelector(".introGlow"), [{ opacity: 0 }, { opacity: 0.9, offset: 0.35 }, { opacity: 0.3 }], { duration: 1000, delay: 2050 });
    a(q(".shine")[0], [{ transform: "skewX(-18deg) translateX(0)", opacity: 1 }, { transform: "skewX(-18deg) translateX(1350px)", opacity: 1 }], {
      duration: 900,
      delay: 2050,
      easing: "ease-in-out",
    });
    name.querySelectorAll("span").forEach((sp, i) =>
      a(sp, [{ opacity: 0, transform: "translateY(14px)" }, { opacity: 1, transform: "none" }], { duration: 450, delay: 2100 + i * 70 }),
    );
    // 6. leave once the animation is done and the page is ready (at most 2 s extra wait)
    const built = new Promise((ok) => setTimeout(ok, 2900));
    const loaded = new Promise((ok) => (document.readyState === "complete" ? ok() : addEventListener("load", ok, { once: true })));
    built.then(() => Promise.race([loaded, new Promise((ok) => setTimeout(ok, 2000))])).then(goOn);
  }
  // start after the scripts are read, or after 1.5 s at most (slow internet)
  let started = false;
  const start = () => {
    if (started) return;
    started = true;
    requestAnimationFrame(() => requestAnimationFrame(play));
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
  else start();
  setTimeout(start, 1500);

  /*
   * goOn(): the logo is finished, what now?
   *   - first time in this tab, on the home page -> the journey logo -> processor -> PC
   *   - otherwise (or if this device cannot show it) -> the logo flies to the top bar
   */
  let journey = null;
  function goOn() {
    if (finished) return;
    let seen = null;
    try {
      seen = sessionStorage.getItem("riglab-journey");
    } catch (e) {}
    try {
      if (!seen && typeof prepareJourney === "function") journey = prepareJourney(box, name);
    } catch (e) {
      journey = null;
    }
    if (!journey) return flyHome();
    journey.ready.then(
      () => {
        if (finished) return;
        finished = true;
        try {
          sessionStorage.setItem("riglab-journey", "1");
        } catch (e) {}
        journey.play(() => {
          intro.remove();
          document.body.classList.remove("introing");
          introDoneResolve(true); // true = the 3D PC is already in place
        });
      },
      () => {
        journey = null;
        flyHome();
      },
    );
  }

  function flyHome() {
    if (finished) return;
    finished = true;
    const target = [...document.querySelectorAll(".nav .logo .mark")].find((m) => m.offsetParent !== null);
    const done = () => {
      introDoneResolve(); // the page is visible: main.js can now build the PC in 3D
      intro.remove();
      document.body.classList.remove("introing");
      if (target) target.style.visibility = "";
    };
    // fade the cover away while the logo travels
    intro.animate([{ opacity: 1 }, { opacity: 1, offset: 0.4 }, { opacity: 0 }], { duration: 900, easing: "ease-in", fill: "forwards" });
    name.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: "forwards" });
    if (!target) return setTimeout(done, 900);
    target.style.visibility = "hidden"; // the small logo appears when the flying one arrives
    const r1 = box.getBoundingClientRect(); // where the big logo is
    const r2 = target.getBoundingClientRect(); // where it must go
    const scale = Math.min(r2.width / r1.width, r2.height / r1.height);
    const dx = r2.left + r2.width / 2 - (r1.left + (r1.width * scale) / 2);
    const dy = r2.top + r2.height / 2 - (r1.top + (r1.height * scale) / 2);
    Object.assign(box.style, { position: "fixed", left: r1.left + "px", top: r1.top + "px", width: r1.width + "px", zIndex: 600, transformOrigin: "0 0", willChange: "transform" });
    document.body.append(box); // out of the fading cover, so it stays fully visible
    box.animate([{ transform: "translate(0,0) scale(1)" }, { transform: `translate(${dx}px, ${dy}px) scale(${scale})` }], {
      duration: 850,
      easing: "cubic-bezier(.65,0,.25,1)",
      fill: "forwards",
    }).onfinish = () => {
      box.remove();
      done();
    };
    box.querySelector(".introGlow").animate([{ opacity: 0.3 }, { opacity: 0 }], { duration: 400, fill: "forwards" });
  }

  // Click / tap anywhere: jump every animation to its end, then fly to the top bar
  intro.addEventListener("click", () => {
    if (finished) return journey && journey.skip();
    if (!started) {
      started = true;
      play();
    }
    anims.forEach((x) => x.finish());
    flyHome();
  });
})();
