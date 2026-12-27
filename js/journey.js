/*
 * journey.js - the second half of the opening animation, right after the logo.
 *
 *   logo -> breaks into glowing code characters -> they stream together into a
 *   PROCESSOR -> the camera pulls back and the rest of the PC forms around it ->
 *   that PC flies into the 3D box of the home page, exactly over the real 3D PC.
 *
 * How it works:
 *   - Every glowing character is one "point" (particle). It knows 3 places:
 *       aLogo = a pixel of the logo on the screen      (start)
 *       aCpu  = a place on the processor               (middle)
 *       aPc   = a place on the PC                      (end)
 *     The graphics card moves it between them (the "vertex shader" below), so
 *     thousands of characters stay smooth even on a phone.
 *   - The PC is not a fake one: we take the REAL models of scene3d.js (the build the
 *     visitor has now) and put characters on their surfaces.
 *   - At the end our camera becomes the same as the camera of the real 3D view, so
 *     the blue PC and the real PC are in the same place when the cover fades.
 *
 * intro.js calls prepareJourney() when the logo is finished. It gives back an object:
 *   play(done)  run it, then call done()        skip()  jump to the end
 *   frame(t)    draw one moment (t in seconds)  - also handy for testing
 */

// The moments of the animation, in seconds after the logo is finished
const JT = {
  burst: 0.15, // the logo starts to break into characters
  snap: 3.3, // the layers of the processor close together
  zoom: 4.1, // the camera starts to pull back, the PC starts to form
  land: 6.9, // the PC starts to fly to its place in the page
  end: 8.4,
};

function prepareJourney(logoBox, nameBox) {
  // no 3D on this device, or another page than home is open -> only the logo animation
  if (!window.THREE || typeof T === "undefined" || !T || curView !== "home") return null;
  const intro = document.getElementById("intro");
  const phone = innerWidth < 700;
  const NA = phone ? 4200 : 7000; // characters that make the processor
  const NB = phone ? 6300 : 11000; // characters that only join for the PC
  const N = NA + NB;
  const clamp = (x) => Math.min(Math.max(x, 0), 1);
  const smooth = (a, b, x) => ((x = clamp((x - a) / (b - a))), x * x * (3 - 2 * x));
  const mix = (a, b, k) => a + (b - a) * k;

  // Put the real PC in place now (hidden behind the cover) and draw it once, so
  // the graphics card has everything ready when we land on it.
  loadBuild(build, false, true);
  T.R.shadowMap.needsUpdate = true;
  T.O.update();
  if (T.FX) T.FX.render();
  else T.R.render(T.S, T.C);

  /* ---------- 1. THE PROCESSOR (built here, bigger detail than the one in the PC) ---------- */
  const cpu = new THREE.Group();
  // part(size, position, colour, lift): lift = how far the layer floats when it is "open"
  const part = (w, h, d, x, y, z, color, lift, geo) => {
    const m = new THREE.Mesh(geo || new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color }));
    m.position.set(x, y, z);
    m.userData.lift = lift;
    cpu.add(m);
  };
  part(1, 1, 0.05, 0, 0, 0.025, 0x0b2a7a, 0); // the board of the processor
  for (let i = 0; i < 18; i++)
    for (let j = 0; j < 18; j++) {
      if (i > 6 && i < 11 && j > 6 && j < 11) continue; // empty middle, like a real one
      part(0.03, 0.03, 0.012, (i - 8.5) * 0.052, (j - 8.5) * 0.052, -0.012, 0x8fdcff, -0.4); // contacts
    }
  part(0.3, 0.42, 0.05, -0.16, 0, 0.08, 0x2ec5ff, 0.42); // two chips
  part(0.22, 0.3, 0.05, 0.2, 0.02, 0.08, 0x2ec5ff, 0.42);
  for (let i = 0; i < 9; i++)
    for (const s of [-1, 1]) {
      part(0.05, 0.028, 0.03, (i - 4) * 0.095, s * 0.455, 0.065, 0x9fc4ff, 0.12); // small capacitors
      part(0.028, 0.05, 0.03, s * 0.455, (i - 4) * 0.095, 0.065, 0x9fc4ff, 0.12);
    }
  // the metal lid: a wide thin plate with a thicker plate on it
  part(0, 0, 0, 0, 0, 0.13, 0x2f62c8, 0.95, new THREE.RoundedBoxGeometry(0.86, 0.86, 0.05, 3, 0.024));
  part(0, 0, 0, 0, 0, 0.18, 0x3f7df0, 0.95, new THREE.RoundedBoxGeometry(0.72, 0.72, 0.09, 4, 0.03));
  // same place and direction as the processor on the motherboard
  const S = 0.17,
    cpuAt = new THREE.Vector3(-0.435, 0.6, -0.45);
  cpu.position.copy(cpuAt);
  cpu.rotation.y = Math.PI / 2;
  cpu.scale.setScalar(S);

  /* ---------- 2. SURFACES: turn 3D models into triangles, then pick places on them ---------- */
  const va = new THREE.Vector3(),
    vb = new THREE.Vector3(),
    vc = new THREE.Vector3(),
    e1 = new THREE.Vector3(),
    e2 = new THREE.Vector3(),
    nn = new THREE.Vector3();
  // tris(group) -> { p: corner positions, n: normals, c: colours, l: lift, area: size of each triangle }
  function tris(group, own) {
    const out = { p: [], n: [], c: [], l: [], area: [] };
    group.updateMatrixWorld(true);
    group.traverse((o) => {
      if (!o.isMesh || !o.geometry.attributes.position) return;
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      if (m.transparent || m.alphaMap) return; // glass and mesh panels: leave them open to see inside
      const col = new THREE.Color(m.color || 0x888888);
      if (!own) {
        // every material becomes a blue: dark parts navy, light parts bright, RGB parts cyan
        if (m.userData.rgb) col.set(0x7fe6ff);
        else {
          const k = m.map ? 0.28 : Math.sqrt(clamp(0.3 * col.r + 0.6 * col.g + 0.1 * col.b));
          col.setRGB(mix(0.03, 0.24, k), mix(0.12, 0.6, k), mix(0.42, 1, k));
        }
      }
      const pos = o.geometry.attributes.position,
        ix = o.geometry.index,
        count = ix ? ix.count : pos.count,
        lift = o.userData.lift || 0;
      for (let i = 0; i + 2 < count; i += 3) {
        const at = (k) => (ix ? ix.getX(i + k) : i + k);
        va.fromBufferAttribute(pos, at(0)).applyMatrix4(o.matrixWorld);
        vb.fromBufferAttribute(pos, at(1)).applyMatrix4(o.matrixWorld);
        vc.fromBufferAttribute(pos, at(2)).applyMatrix4(o.matrixWorld);
        nn.crossVectors(e1.subVectors(vb, va), e2.subVectors(vc, va));
        const len = nn.length();
        if (len < 1e-10) continue;
        nn.divideScalar(len);
        out.area.push(len / 2);
        for (const v of [va, vb, vc]) {
          out.p.push(v.x, v.y, v.z);
          out.n.push(nn.x, nn.y, nn.z);
          out.c.push(col.r, col.g, col.b);
          out.l.push(lift);
        }
      }
    });
    return out;
  }
  // sampler(t) -> a function that gives a random place on the triangles (big triangles more often)
  function sampler(t) {
    const sum = [];
    let s = 0;
    for (const a of t.area) sum.push((s += Math.pow(a, 0.75)));
    return () => {
      const r = Math.random() * s;
      let lo = 0,
        hi = sum.length - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (sum[mid] < r) lo = mid + 1;
        else hi = mid;
      }
      let u = Math.random(),
        v = Math.random();
      if (u + v > 1) (u = 1 - u), (v = 1 - v);
      const i = lo * 9,
        w = 1 - u - v,
        g = (k) => t.p[i + k] * w + t.p[i + 3 + k] * u + t.p[i + 6 + k] * v + t.n[i + k] * 0.004;
      return { p: [g(0), g(1), g(2)], c: [t.c[i], t.c[i + 1], t.c[i + 2]], l: t.l[lo * 3] };
    };
  }
  const cpuT = tris(cpu, true),
    cpuPick = sampler(cpuT);
  // the PC part by part, in the order they arrive; share = how many characters each gets
  const SHARE = { board: 0.13, cooler: 0.16, ram: 0.07, ssd: 0.03, gpu: 0.18, psu: 0.08, case: 0.35 };
  const slots = Object.keys(SHARE).filter((k) => T.slots[k]);
  const pcT = {},
    pcPick = {};
  for (const k of slots) {
    pcT[k] = tris(T.slots[k]);
    if (pcT[k].area.length) pcPick[k] = sampler(pcT[k]);
    else pcPick[k] = cpuPick;
  }
  const pcPlace = () => {
    let r = Math.random(),
      i = 0;
    while (i < slots.length - 1 && r > SHARE[slots[i]]) r -= SHARE[slots[i++]];
    return { ...pcPick[slots[i]](), order: (i + Math.random()) / slots.length };
  };

  /* ---------- 3. THE LOGO: which pixels of it are coloured ---------- */
  const W = innerWidth,
    H = innerHeight;
  const logoPx = []; // [x, y, r, g, b]
  const lidPx = []; // the same logo, small, engraved on the lid of the processor
  function readLogo(img) {
    const c = document.createElement("canvas"),
      r = logoBox.getBoundingClientRect(),
      nr = nameBox.getBoundingClientRect();
    c.width = W;
    c.height = H;
    const x = c.getContext("2d", { willReadFrequently: true });
    x.drawImage(img, r.left, r.top, r.width, r.height);
    const cut = nr.top - 2;
    x.font = getComputedStyle(nameBox).font;
    x.fillStyle = "#8fdcff";
    x.textAlign = "center";
    x.textBaseline = "middle";
    if ("letterSpacing" in x) x.letterSpacing = "0.08em";
    x.fillText("RigLab", nr.left + nr.width / 2, nr.top + nr.height / 2);
    const x0 = Math.max(0, Math.floor(r.left)),
      y0 = Math.max(0, Math.floor(r.top)),
      w = Math.min(W - x0, Math.ceil(r.width)),
      h = Math.min(H - y0, Math.ceil(nr.bottom - r.top)),
      d = x.getImageData(x0, y0, w, h).data;
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const k = (j * w + i) * 4;
        if (d[k + 3] < 130) continue;
        logoPx.push([x0 + i, y0 + j, d[k] / 255, d[k + 1] / 255, d[k + 2] / 255]);
        if (y0 + j < cut) lidPx.push([(i / r.width - 0.5) * 0.56, (0.5 - j / r.height) * 0.33]);
      }
  }

  /* ---------- 4. THE CHARACTERS: one small picture that holds all of them ---------- */
  const atlas = document.createElement("canvas");
  atlas.width = atlas.height = 256;
  {
    const x = atlas.getContext("2d");
    x.font = "700 40px ui-monospace, Consolas, Menlo, monospace";
    x.textAlign = "center";
    x.textBaseline = "middle";
    x.fillStyle = x.shadowColor = "#fff";
    [..."01{}()<>;=+*/#[]"].forEach((ch, i) => {
      const cx = (i % 4) * 64 + 32,
        cy = (i >> 2) * 64 + 34;
      x.shadowBlur = 12; // the soft glow around each character
      x.fillText(ch, cx, cy);
      x.shadowBlur = 0;
      x.fillText(ch, cx, cy);
    });
  }

  /* ---------- 5. WEBGL: the characters + the solid surfaces that appear under them ---------- */
  const canvas = document.createElement("canvas");
  canvas.className = "introGl";
  let R;
  try {
    R = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: !phone, powerPreference: "high-performance" });
  } catch (e) {
    return null;
  }
  const dpr = Math.min(devicePixelRatio || 1, phone ? 2 : 1.5);
  R.setPixelRatio(dpr);
  R.setSize(W, H, false);
  const scene = new THREE.Scene(),
    cam = new THREE.PerspectiveCamera();
  cam.matrixAutoUpdate = false;
  const U = {
    uT: { value: 0 },
    uD: { value: 1 }, // distance of the camera
    uF: { value: 1 }, // zoom of the lens, in pixels
    uR: { value: 300 }, // size of the swirl, in pixels
    uOpen: { value: 1 }, // 1 = the processor layers float apart, 0 = closed
    uFlash: { value: 0 },
    uSize: { value: (phone ? 11 : 14) * dpr },
    uFade: { value: 1 },
    uShift: { value: new THREE.Vector2() }, // from the logo centre to the camera centre
    uMap: { value: new THREE.CanvasTexture(atlas) },
  };
  const ptsMat = new THREE.ShaderMaterial({
    uniforms: U,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending, // light on light = brighter
    vertexShader: `
      attribute vec3 aCpu, aPc, aCol, aCol2;
      attribute vec2 aLogo;
      attribute vec4 aK; // x: start order 1, y: start order 2, z: random, w: which character (+16 = engraved logo)
      attribute vec2 aM; // x: 1 = part of the processor, y: lift of its layer
      attribute float aStay; // 1 = stays on the processor to the end
      uniform float uT, uD, uF, uR, uOpen, uSize;
      uniform vec2 uShift;
      varying vec3 vCol; varying float vA, vRot, vCh;
      float ease(float x){ x = clamp(x, 0., 1.); return x*x*x*(x*(x*6.-15.)+10.); }
      void main(){
        float logo = step(15.5, aK.w);
        float px = uD / uF; // one screen pixel, in 3D units, at the camera distance
        // ---- logo -> processor (or -> the ring around it)
        float a = ease((uT - ${JT.burst} - aK.x * 1.25) / 1.55);
        vec3 p0 = vec3((aLogo + uShift) * px, -uD);
        vec3 cpu = (viewMatrix * vec4(aCpu + vec3(aM.y * uOpen * ${S.toFixed(3)}, 0., 0.), 1.)).xyz;
        float an = aK.x * 6.283 + aK.z * .5 + uT * .55;
        float rr = uR * (.98 + .16 * sin(aK.w * 7. + aK.z * 40.));
        vec3 ring = vec3(cos(an) * rr, sin(an) * rr * .34 + cos(an) * rr * .22, sin(an) * rr * .8) * px + vec3(0., 0., -uD);
        vec3 p1 = mix(ring, cpu, aM.x);
        // the way there is a curve through a point that turns slowly: neighbours follow
        // each other and the characters become a ribbon
        float cn = aK.x * 5.6 - uT * .8 + .6;
        vec3 mid = vec3((vec2(cos(cn) * 1.5, sin(cn) * .95) + (vec2(fract(aK.z*17.), fract(aK.z*53.)) - .5) * .3) * uR * px, -uD + sin(cn) * uR * .5 * px);
        vec3 p = mix(mix(p0, mid, a), mix(mid, p1, a), a);
        // ---- -> the PC
        float b = ease((uT - ${JT.zoom} - .1 - aK.y * 1.3) / 1.25) * (1. - aStay);
        vec3 pc = (viewMatrix * vec4(aPc, 1.)).xyz;
        float dn = aK.y * 7. + uT * .9;
        vec3 mid2 = vec3((vec2(cos(dn) * 1.35, sin(dn) * .8) + (vec2(fract(aK.z*31.), fract(aK.z*71.)) - .5) * .35) * uR * px, -uD + sin(dn) * uR * .6 * px);
        p = mix(mix(p, mid2, b), mix(mid2, pc, b), b);
        gl_Position = projectionMatrix * vec4(p, 1.);
        float fly = max(4. * a * (1. - a), 4. * b * (1. - b)); // 1 in the middle of a flight
        float back = smoothstep(${JT.zoom.toFixed(1)}, ${(JT.zoom + 1.6).toFixed(1)}, uT);
        gl_PointSize = uSize * (.55 + .6 * fract(aK.z * 9.7)) * (1. + .5 * fly) * mix(1., mix(.72, .3, aStay), back)
          * mix(1., .75, step(a, 0.)) * mix(1., .55, logo * a);
        vCol = mix(aCol, aCol2, max(b, a * aM.x * .85));
        vCol = mix(vCol, vec3(.45, .85, 1.), fly * .45);
        float tw = .75 + .25 * sin(uT * 5. + aK.z * 60.);
        vA = mix(.95, mix(.42, .85, aM.x), a) * (1. - .6 * fly) * mix(1., .85, logo * a);
        vA = mix(vA, .8, b) * tw * mix(1., .5, back * aStay);
        vRot = (aK.z - .5) * 9. * fly;
        vCh = mod(aK.w, 16.);
      }`,
    fragmentShader: `
      uniform sampler2D uMap; uniform float uFade, uFlash;
      varying vec3 vCol; varying float vA, vRot, vCh;
      void main(){
        vec2 q = gl_PointCoord - .5;
        float c = cos(vRot), s = sin(vRot);
        q = mat2(c, s, -s, c) * q;
        if (max(abs(q.x), abs(q.y)) > .5) discard;
        q += .5;
        vec2 cell = vec2(mod(vCh, 4.), floor(vCh / 4.));
        float m = texture2D(uMap, vec2((cell.x + q.x) / 4., 1. - (cell.y + q.y) / 4.)).a;
        gl_FragColor = vec4(vCol * (1.15 + uFlash), m * vA * uFade);
      }`,
  });
  // the solid surface: shows up behind a bright line that moves over the object
  const solid = (t, rev) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(t.p, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(t.n, 3));
    g.setAttribute("aC", new THREE.Float32BufferAttribute(t.c, 3));
    g.setAttribute("aL", new THREE.Float32BufferAttribute(t.l, 1));
    g.setAttribute("aV", new THREE.Float32BufferAttribute(rev, 1));
    const m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: { uRev: { value: 0 }, uOpen: U.uOpen, uFlash: U.uFlash, uDim: { value: 1 } },
        side: THREE.DoubleSide,
        vertexShader: `
          attribute vec3 aC; attribute float aL, aV; uniform float uOpen;
          varying vec3 vC, vN, vP; varying float vV;
          void main(){
            vec4 p = viewMatrix * vec4(position + vec3(aL * uOpen * ${S.toFixed(3)}, 0., 0.), 1.);
            vC = aC; vV = aV; vP = p.xyz; vN = (viewMatrix * vec4(normal, 0.)).xyz;
            gl_Position = projectionMatrix * p;
          }`,
        fragmentShader: `
          uniform float uRev, uFlash, uDim; varying vec3 vC, vN, vP; varying float vV;
          void main(){
            if (vV > uRev) discard;
            vec3 n = normalize(vN), v = normalize(-vP);
            float f = abs(dot(n, v)), l = max(dot(n * sign(dot(n, v)), normalize(vec3(-.35, .8, .5))), 0.);
            vec3 c = vC * (.22 + .5 * l + .2 * f) * uDim + vec3(.2, .62, 1.) * pow(1. - f, 3.) * .5;
            c += vec3(.35, .85, 1.) * smoothstep(.07, 0., uRev - vV) * .9; // the bright line
            gl_FragColor = vec4(c * (1. + uFlash * .8), 1.);
          }`,
      }),
    );
    m.frustumCulled = false;
    scene.add(m);
    return m;
  };
  // aV = when each corner appears: the processor from its left side, the PC from the floor up
  const cpuSolid = solid(cpuT, cpuT.l.map((_, i) => clamp(0.5 - (cpuT.p[i * 3 + 2] - cpuAt.z) / S) * 0.9));
  const all = { p: [], n: [], c: [], l: [] };
  for (const k of slots) for (const a in all) for (const v of pcT[k][a]) all[a].push(v);
  const pcSolid = solid(all, all.l.map((_, i) => clamp((all.p[i * 3 + 1] + 1.15) / 2.35) * 0.9));

  let points = null;
  function makePoints() {
    const f = (n) => new Float32Array(N * n);
    const A = { aLogo: f(2), aCpu: f(3), aPc: f(3), aCol: f(3), aCol2: f(3), aK: f(4), aM: f(2), aStay: f(1) };
    const lx = W / 2,
      ly = logoBox.getBoundingClientRect().top + logoBox.getBoundingClientRect().height / 2;
    for (let i = 0; i < N; i++) {
      const isCpu = i < NA,
        px = logoPx[(Math.random() * logoPx.length) | 0],
        pc = pcPlace();
      A.aLogo.set([px[0] - lx, ly - px[1]], i * 2);
      A.aCol.set([px[2], px[3], px[4]], i * 3);
      A.aPc.set(pc.p, i * 3);
      let c2 = pc.c.map((v) => v * 0.75 + 0.18),
        o1 = Math.random(),
        lift = 0,
        stay = 0;
      if (isCpu) {
        let s;
        if (i % 6 === 0 && lidPx.length) {
          // the logo on the lid
          const q = lidPx[(Math.random() * lidPx.length) | 0];
          s = { p: [cpuAt.x + 0.231 * S, cpuAt.y + q[1] * S, cpuAt.z - q[0] * S], c: [0.75, 0.96, 1], l: 0.95 };
        } else s = cpuPick();
        A.aCpu.set(s.p, i * 3);
        lift = s.l;
        // bottom layers first, the lid last
        o1 = clamp((lift + 0.4) / 1.35) * 0.62 + Math.random() * 0.38;
        stay = i % 6 === 0 || Math.random() < 0.35 ? 1 : 0;
        c2 = stay ? s.c.map((v) => v * 0.8 + 0.12) : c2;
      }
      A.aCol2.set(c2, i * 3);
      A.aK.set([o1, pc.order, Math.random(), ((Math.random() * 16) | 0) + (isCpu && i % 6 === 0 ? 16 : 0)], i * 4);
      A.aM.set([isCpu ? 1 : 0, lift], i * 2);
      A.aStay[i] = stay;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(A.aCpu, 3)); // Three.js wants one with this name
    for (const k in A) g.setAttribute(k, new THREE.BufferAttribute(A[k], A[k].length / N));
    points = new THREE.Points(g, ptsMat);
    points.frustumCulled = false;
    points.renderOrder = 2;
    scene.add(points);
    U.logoY = ly;
  }

  /* ---------- 6. THE NIGHT SKY behind the characters, and the "Tap to skip" text ---------- */
  const night = document.createElement("div"),
    skipT = document.createElement("div");
  night.className = "introNight";
  skipT.className = "introSkip";
  skipT.textContent = "Tap to skip";

  /* ---------- 7. ONE FRAME ---------- */
  const eye = new THREE.Vector3(),
    target = new THREE.Vector3(),
    up = new THREE.Vector3(0, 1, 0);
  function frame(t) {
    const free = H * 0.88, // the height we use (a little air above and below)
      box = Math.min(W, free),
      F0 = free / 2 / Math.tan(Math.PI / 12);
    // where the real 3D view is on the page, and its camera
    const st = document.getElementById("c").getBoundingClientRect(),
      rel = eye.subVectors(T.C.position, T.O.target),
      dR = rel.length(),
      azR = Math.atan2(rel.z, rel.x),
      elR = Math.asin(rel.y / dR),
      FR = ((st.height / 2) * T.C.zoom) / Math.tan(Math.PI / 12);
    const pull = smooth(JT.zoom - 0.1, JT.zoom + 2.3, t),
      land = smooth(JT.land, JT.end - 0.6, t);
    // distance: close to the processor -> the whole PC -> the distance of the real camera
    const d1 = (F0 * S * 1.75) / (box * 0.74) + 0.05 * (1 - smooth(0, 4, t)),
      d2 = Math.max((F0 * 3.25) / free, (F0 * 2.75) / W);
    const d = Math.exp(mix(mix(Math.log(d1), Math.log(d2), pull), Math.log(dR), land)),
      az = mix(-0.85 + 0.5 * smooth(0.5, 4.2, t), azR, pull),
      el = mix(0.52 - 0.12 * smooth(1, 4, t), elR, pull),
      F = mix(F0, FR, land),
      cx = mix(W / 2, st.left + st.width / 2, land),
      cy = mix(H / 2, st.top + st.height / 2, land);
    const open = 1 - smooth(JT.snap - 0.55, JT.snap, t);
    target.copy(cpuAt);
    target.x += S * (0.1 + 0.3 * open);
    target.lerp(T.O.target, pull);
    eye.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)).multiplyScalar(d).add(target);
    cam.position.copy(eye);
    cam.matrix.lookAt(eye, target, up);
    cam.matrix.setPosition(eye);
    cam.matrixWorld.copy(cam.matrix);
    cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
    const n = 0.02,
      f = 40;
    cam.projectionMatrix.set((2 * F) / W, 0, 1 - (2 * cx) / W, 0, 0, (2 * F) / H, (2 * cy) / H - 1, 0, 0, 0, (n + f) / (n - f), (2 * n * f) / (n - f), 0, 0, -1, 0);
    U.uT.value = t;
    U.uD.value = d;
    U.uF.value = F;
    U.uR.value = Math.min(W * 0.62, free * 0.6);
    U.uShift.value.set(W / 2 - cx, cy - U.logoY);
    U.uOpen.value = open;
    U.uFlash.value = Math.max(1 - Math.abs(t - JT.snap) / 0.28, 0) * 0.9 + Math.max(1 - Math.abs(t - 6.55) / 0.35, 0) * 0.7;
    U.uFade.value = 1 - 0.75 * smooth(6.3, 7.4, t);
    cpuSolid.material.uniforms.uRev.value = smooth(2.0, 3.2, t) * 1.05;
    pcSolid.material.uniforms.uRev.value = smooth(5.55, 6.75, t) * 1.05;
    cpuSolid.visible = t > 2;
    pcSolid.visible = t > 5.55;
    R.render(scene, cam);
    // the logo itself disappears while its characters leave
    const lo = 1 - smooth(0.05, 0.6, t);
    logoBox.style.opacity = nameBox.style.opacity = lo;
    night.style.clipPath = `circle(${(smooth(0, 0.75, t) * Math.hypot(W, H)) / 1.4}px at 50% 45%)`;
    intro.style.opacity = 1 - smooth(JT.end - 0.65, JT.end, t);
  }

  /* ---------- 8. PLAY / SKIP ---------- */
  let raf = 0,
    over = false,
    onDone = null;
  function finish() {
    if (over) return;
    over = true;
    cancelAnimationFrame(raf);
    // give the memory back
    scene.traverse((o) => {
      o.geometry && o.geometry.dispose();
      o.material && o.material.dispose();
    });
    U.uMap.value.dispose();
    cpu.traverse((o) => o.geometry && o.geometry.dispose());
    R.dispose();
    R.forceContextLoss();
    onDone && onDone();
  }
  const api = {
    // ready: the logo picture is read (it takes a moment, so it is a promise)
    ready: new Promise((ok, no) => {
      const img = new Image();
      img.onload = () => {
        try {
          readLogo(img);
          if (!logoPx.length) throw new Error("empty logo");
          makePoints();
          R.compile(scene, cam);
          intro.append(night, canvas, skipT);
          frame(0);
          ok();
        } catch (e) {
          no(e);
        }
      };
      img.onerror = no;
      img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(logoSvg("jl").replace("<svg ", '<svg width="900" height="532" '));
    }),
    frame,
    play(done) {
      onDone = done;
      let t = 0,
        last = performance.now(),
        frames = 0,
        slow = 0;
      const tick = (now) => {
        if (over) return;
        const dt = (now - last) / 1000;
        last = now;
        t += Math.min(dt, 0.1); // after a hiccup continue from where we were, do not jump
        // a very slow graphics card: do not make the visitor suffer, go to the page
        if (++frames > 5 && frames < 40 && dt > 0.12 && ++slow > 12) return api.skip();
        // the real 3D view starts drawing again just before it becomes visible
        if (t > JT.end - 0.95) document.body.classList.remove("introing");
        frame(t);
        if (t >= JT.end) return finish();
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    },
    skip() {
      if (over) return;
      cancelAnimationFrame(raf);
      document.body.classList.remove("introing");
      intro.animate([{ opacity: getComputedStyle(intro).opacity }, { opacity: 0 }], { duration: 350, fill: "forwards" }).onfinish = finish;
    },
  };
  return api;
}
