/*
 * scene3d.js - the 3D PC (home page hero and the builder), made with Three.js.
 *
 * Three.js basics used here:
 *   Scene    = the 3D world that holds everything
 *   Camera   = where we look from (PerspectiveCamera = like a real camera lens)
 *   Renderer = draws the scene into the <canvas id="c"> 60 times a second
 *   Mesh     = one visible object = a Geometry (its shape) + a Material (its surface)
 *   Group    = a container of meshes that move together (one PC part = one Group)
 *
 * Units: the case is about 1 unit wide (x from -0.5 to 0.5), 2.1 tall (y) and
 * 2 deep (z). x = left/right, y = up/down, z = back(-) / front(+).
 * The motherboard sits on the left wall (x = -0.46) and parts are placed in
 * front of it at fixed positions, so every part lines up with the others.
 *
 * Names used here:
 *   T   = everything about the live 3D view:
 *         T.R renderer, T.S scene, T.C camera, T.O mouse controls,
 *         T.glow the coloured light, T.slots = the Group currently shown for each
 *         category, T.tw = running animations ("tweens")
 *   RGB = the current RGB lighting colour as a number (0x3b82ff)
 */

// T stays null until init3D() runs (main.js calls it once Three.js has loaded).
let T = null,
  RGB = RGBS.find((r) => r[0] === look.rgb)[1];
/*
 * LIN(colour): converts a normal (sRGB) colour to the "linear" colour space Three.js
 * calculates light in. Without it every colour looked washed out / too grey.
 */
const LIN = (h) => new THREE.Color(h).convertSRGBToLinear();
/*
 * Material helpers:
 *   M(colour, options)  normal surface (plastic / painted metal). roughness 0 = mirror, 1 = matte
 *   MET(colour, rough)  shiny metal (heatsinks, brackets)
 *   EM(strength)        glowing RGB surface in the current RGB colour. It is marked
 *                       userData.rgb so setRGB() can find it and recolour it later.
 */
const M = (color, o = {}) => {
  if (o.emissive != null) o.emissive = LIN(o.emissive);
  return new THREE.MeshStandardMaterial({
    roughness: 0.5,
    metalness: 0.3,
    envMapIntensity: 0.55, // how much it reflects the studio around it (lower = more contrast)
    ...o,
    color: LIN(color),
  });
};
const MET = (color, r = 0.28) => M(color, { metalness: 0.9, roughness: r });
const EM = (i = 1) => {
  // the surface itself is dark; all its colour comes from the glow, so the colour stays
  // strong instead of turning white (the bloom then adds the soft halo around it)
  const m = M(0x0b0c0e, { emissive: RGB, emissiveIntensity: i * 1.25, roughness: 0.4 });
  m.userData.rgb = 1;
  return m;
};
/*
 * Shape helpers. Each one creates a mesh, puts it at (x, y, z) and adds it to the group p.
 *   box   = a block, w x h x d
 *   rbox  = a block with rounded corners (radius r)
 *   cyl   = a cylinder (rx/rz rotate it)
 */
function box(w, h, d, m, x, y, z, p) {
  const me = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  me.position.set(x, y, z);
  p.add(me);
  return me;
}
function rbox(w, h, d, r, m, x, y, z, p) {
  const me = new THREE.Mesh(new THREE.RoundedBoxGeometry(w, h, d, 3, r), m);
  me.position.set(x, y, z);
  p.add(me);
  return me;
}
function cyl(r, h, m, x, y, z, p, rx = 0, rz = 0) {
  const me = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 18), m);
  me.position.set(x, y, z);
  me.rotation.set(rx, 0, rz);
  p.add(me);
  return me;
}
/*
 * fan(radius, ring): a PC fan. ring = true -> the outer ring glows in the RGB colour.
 * The blades are in their own group "rot" marked userData.spin, which the render
 * loop rotates every frame so the fans really spin.
 */
function fan(r, ring = true, frame = true) {
  const g = new THREE.Group(),
    rot = new THREE.Group();
  rot.userData.spin = true;
  g.add(rot);
  g.add(new THREE.Mesh(new THREE.TorusGeometry(r, r * 0.06, 12, 64), ring ? EM(1.6) : M(0x2a2c31)));
  const fr = new THREE.Mesh(
    new THREE.TorusGeometry(r * 1.06, r * 0.045, 8, 64),
    M(0x121317, { roughness: 0.55 }),
  );
  fr.position.z = -0.005;
  g.add(fr);
  // the square fan frame with its 4 corner screws, like a real 120 mm fan
  const fm = M(0x15161a, { roughness: 0.6 }),
    s2 = r * 1.12;
  if (frame) for (const [w, h, x, y] of [
    [s2 * 2, r * 0.07, 0, s2],
    [s2 * 2, r * 0.07, 0, -s2],
    [r * 0.07, s2 * 2, s2, 0],
    [r * 0.07, s2 * 2, -s2, 0],
  ])
    box(w, h, r * 0.22, fm, x, y, -0.012, g);
  for (const [x, y] of [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ])
    if (frame) cyl(r * 0.05, r * 0.24, MET(0x8a8e95, 0.3), x * s2 * 0.93, y * s2 * 0.93, -0.012, g, Math.PI / 2);
  /*
   * one blade = a curved "swept" outline (like a real fan blade), extruded very thin,
   * then tilted (pitch) and copied 9 times around the hub.
   * RGB fans have frosted, see-through blades that catch the light; plain fans are dark grey.
   */
  const sh = new THREE.Shape(),
    a = r * 0.26,
    e = r * 0.97;
  sh.moveTo(a, -r * 0.1);
  sh.quadraticCurveTo(r * 0.62, -r * 0.2, e, r * 0.02);
  sh.quadraticCurveTo(r * 0.92, r * 0.28, r * 0.7, r * 0.34);
  sh.quadraticCurveTo(r * 0.45, r * 0.3, a, r * 0.14);
  sh.closePath();
  const bg = new THREE.ExtrudeGeometry(sh, { depth: 0.004, bevelEnabled: false, curveSegments: 10 }),
    bm = ring
      ? M(0xe8ecf3, {
          roughness: 0.35,
          metalness: 0,
          transparent: true,
          opacity: 0.62,
          emissive: RGB,
          emissiveIntensity: 0.35,
        })
      : M(0x2b2e34, { roughness: 0.55, metalness: 0.15 });
  if (ring) bm.userData.rgbE = 1; // only its glow follows the RGB colour, the blade stays white
  for (let i = 0; i < 9; i++) {
    const p = new THREE.Group(),
      b = new THREE.Mesh(bg, bm);
    b.rotation.x = 0.42; // blade pitch
    p.rotation.z = (i / 9) * Math.PI * 2;
    p.add(b);
    rot.add(p);
  }
  rot.add(
    new THREE.Mesh(
      new THREE.CylinderGeometry(r * 0.27, r * 0.29, 0.03, 32).rotateX(Math.PI / 2),
      M(0x18191c, { roughness: 0.4 }),
    ),
  );
  const cap = new THREE.Mesh(new THREE.CircleGeometry(r * 0.17, 32), ring ? EM(0.9) : MET(0x3a3d44, 0.3));
  cap.position.z = 0.017;
  rot.add(cap);
  return g;
}
// cable(points, material, radius, group): a smooth tube through the points (for cables and water-cooling tubes)
function cable(pts, m, r, p) {
  const c = new THREE.CatmullRomCurve3(pts.map((a) => new THREE.Vector3(...a)));
  p.add(new THREE.Mesh(new THREE.TubeGeometry(c, 48, r, 10), m));
}
/*
 * meshTexture("hex" | "tri"): draws a small black-and-white pattern (round or triangle holes)
 * on a canvas. It is used as an "alphaMap": black = see-through, white = solid,
 * which makes a flat panel look like a perforated mesh front.
 */
const meshTex = {};
function meshTexture(kind = "hex") {
  if (meshTex[kind]) return meshTex[kind];
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const x = c.getContext("2d");
  x.fillStyle = "#fff";
  x.fillRect(0, 0, 64, 64);
  x.fillStyle = "#000";
  if (kind === "tri") {
    for (const [a, b, f] of [
      [0, 0, 1],
      [32, 0, 1],
      [16, 32, 0],
      [48, 32, 0],
      [-16, 32, 0],
    ]) {
      x.beginPath();
      if (f) {
        x.moveTo(a + 4, b + 28);
        x.lineTo(a + 16, b + 6);
        x.lineTo(a + 28, b + 28);
      } else {
        x.moveTo(a + 4, b + 6);
        x.lineTo(a + 28, b + 6);
        x.lineTo(a + 16, b + 28);
      }
      x.fill();
    }
  } else
    for (const [a, b] of [
      [16, 16],
      [48, 16],
      [0, 48],
      [32, 48],
      [64, 48],
    ]) {
      x.beginPath();
      x.arc(a, b, 13, 0, 7);
      x.fill();
    }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(14, 28);
  return (meshTex[kind] = t);
}
/*
 * Canvas textures (drawn once with the 2D canvas, then put on 3D surfaces):
 *   pcbTexture()     the motherboard: copper traces, white print, screw holes
 *   sleeveTexture()  braided cable sleeve stripes
 *   labelTexture(t)  white text on transparent, e.g. "RTX 4090" on the side of the card
 */
const TEX = {};
function pcbTexture() {
  if (TEX.pcb) return TEX.pcb;
  const c = document.createElement("canvas");
  c.width = c.height = 1024;
  const x = c.getContext("2d");
  x.fillStyle = "#15171b";
  x.fillRect(0, 0, 1024, 1024);
  // fine noise so the board is not one flat colour
  for (let i = 0; i < 9000; i++) {
    x.fillStyle = `rgba(255,255,255,${Math.random() * 0.025})`;
    x.fillRect(Math.random() * 1024, Math.random() * 1024, 2, 2);
  }
  // traces: thin lines that only turn at 45/90 degrees, like a real PCB
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  x.lineCap = "round";
  for (let i = 0; i < 260; i++) {
    let px = rnd() * 1024,
      py = rnd() * 1024;
    x.strokeStyle = `rgba(${rnd() < 0.5 ? "70,78,92" : "52,58,68"},${0.55 + rnd() * 0.4})`;
    x.lineWidth = rnd() < 0.85 ? 1.6 : 3.2;
    x.beginPath();
    x.moveTo(px, py);
    for (let k = 0; k < 4; k++) {
      const d = [[1, 0], [0, 1], [1, 1], [1, -1], [-1, 0], [0, -1]][(rnd() * 6) | 0],
        L = 20 + rnd() * 140;
      px += d[0] * L;
      py += d[1] * L;
      x.lineTo(px, py);
    }
    x.stroke();
    x.fillStyle = "#6b6f78";
    x.beginPath();
    x.arc(px, py, 2.6, 0, 7);
    x.fill();
  }
  // white silkscreen: little component outlines and text
  x.strokeStyle = "rgba(230,232,236,.55)";
  x.fillStyle = "rgba(230,232,236,.6)";
  x.lineWidth = 1.5;
  x.font = "bold 15px sans-serif";
  for (let i = 0; i < 60; i++) {
    const a = rnd() * 980,
      b = rnd() * 980;
    if (rnd() < 0.6) x.strokeRect(a, b, 10 + rnd() * 26, 6 + rnd() * 14);
    else x.fillText(["R12", "C47", "U3", "Q8", "L2", "JP1", "CPU_FAN", "SYS_FAN", "M.2"][(rnd() * 9) | 0], a, b);
  }
  // screw holes with a silver ring
  for (const [a, b] of [[40, 40], [984, 40], [40, 984], [984, 984], [512, 40], [512, 984], [40, 512]]) {
    x.fillStyle = "#b9bdc4";
    x.beginPath();
    x.arc(a, b, 18, 0, 7);
    x.fill();
    x.fillStyle = "#050506";
    x.beginPath();
    x.arc(a, b, 10, 0, 7);
    x.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.encoding = THREE.sRGBEncoding;
  t.anisotropy = 4;
  return (TEX.pcb = t);
}
function sleeveTexture() {
  if (TEX.sleeve) return TEX.sleeve;
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 16;
  const x = c.getContext("2d");
  x.fillStyle = "#0d0e10";
  x.fillRect(0, 0, 64, 16);
  // diagonal braid
  for (let i = -16; i < 80; i += 6) {
    x.strokeStyle = "rgba(120,125,135,.35)";
    x.lineWidth = 2;
    x.beginPath();
    x.moveTo(i, 0);
    x.lineTo(i + 16, 16);
    x.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.encoding = THREE.sRGBEncoding;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(40, 1);
  return (TEX.sleeve = t);
}
function labelTexture(text) {
  const k = "lab" + text;
  if (TEX[k]) return TEX[k];
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 96;
  const x = c.getContext("2d");
  x.fillStyle = "#fff";
  x.font = "bold 64px 'Segoe UI', Arial, sans-serif";
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.fillText(text, 256, 50);
  const t = new THREE.CanvasTexture(c);
  t.encoding = THREE.sRGBEncoding;
  return (TEX[k] = t);
}
/*
 * MAKE.<category>(product) builds the 3D Group for one part.
 * place() (below) calls e.g. MAKE.gpu(theChosenGpu) and puts the result in the scene.
 * The numbers are positions/sizes in the case units described at the top.
 */
const MAKE = {
  /*
   * CASE. Each real case has a "style" (h5, c4000d, l216, x5000, o11, y60, h9) and
   * gets its own shape: mesh or glass front, single or dual chamber, number of fans...
   *   m = case paint material, inner = the dark inside, gl = glass (clear or smoked)
   *   dual = dual-chamber case: a second chamber behind the motherboard (x from X0 to -0.5)
   *   W, XC = total width and its centre
   *   kit = the RGB fan upgrade was chosen; aio = a water cooler was chosen
   */
  case(o) {
    const g = new THREE.Group(),
      col = COLORS.find((c) => c[0] === look.color),
      m = M(col[2], { roughness: 0.55, metalness: 0.25, envMapIntensity: 0.3 }),
      light = look.color === "white" || look.color === "sand",
      inner = M(light ? 0xbfc1c5 : 0x101216, { roughness: 0.85, envMapIntensity: 0.3 }),
      dual = !!o.dual,
      X0 = dual ? -1.04 : -0.52,
      W = 0.52 - X0,
      XC = (X0 + 0.52) / 2,
      kit = !!build.kit,
      cl = find("cooler", build.cooler),
      aio = cl.type === "aio";
    // glass: MeshPhysicalMaterial with clearcoat = real-looking reflective glass. depthWrite false so parts behind it still draw.
    const gl =
      look.glass === "smoked"
        ? new THREE.MeshPhysicalMaterial({
            color: 0x0a0c12,
            transparent: true,
            opacity: 0.45,
            roughness: 0.04,
            metalness: 0.1,
            clearcoat: 1,
            envMapIntensity: 1.8,
            depthWrite: false,
          })
        : new THREE.MeshPhysicalMaterial({
            color: 0xf4f8ff,
            transparent: true,
            opacity: 0.09,
            roughness: 0,
            metalness: 0.1,
            clearcoat: 1,
            envMapIntensity: 1.8, // glass shows the studio reflected in it
            depthWrite: false,
          });
    // mesh(): a perforated panel material (4000D uses triangles, the others round holes)
    const mesh = (w, h, rx, ry) => {
      const t = meshTexture(o.style === "c4000d" ? "tri" : "hex").clone();
      t.needsUpdate = true;
      t.repeat.set(rx, ry);
      return M(col[2], {
        alphaMap: t,
        alphaTest: 0.5,
        side: THREE.DoubleSide,
        metalness: 0.5,
        roughness: 0.5,
      });
    };
    // tray, back, top, bottom
    box(0.03, 2.1, 2, inner, -0.5, 0, 0, g);
    if (dual) {
      box(0.02, 2.1, 2, m, X0, 0, 0, g);
      for (let i = 0; i < 3; i++)
        rbox(0.04, 0.16, 0.06, 0.02, M(0x08090b), -0.5, 0.35 - i * 0.4, 0.55, g);
    }
    rbox(W + 0.04, 0.05, 2.04, 0.02, m, XC, 1.06, 0, g);
    rbox(W + 0.04, 0.05, 2.04, 0.02, m, XC, -1.06, 0, g);
    box(W, 2.1, 0.03, m, XC, 0, -1, g);
    for (let i = 0; i < 7; i++)
      box(0.14, 0.035, 0.012, MET(0x8d9198), -0.36, 0.02 - i * 0.055, -0.99, g);
    for (const [y, z] of [
      [1.03, -1],
      [-1.03, -1],
      [-1.03, 1],
      [1.03, 1],
    ])
      box(W + 0.04, 0.04, 0.04, m, XC, y, z, g);
    box(0.04, 2.1, 0.04, m, 0.5, 0, -1.01, g);
    box(0.04, 2.1, 0.04, m, X0, 0, 1.01, g);
    if (o.style === "x5000") box(0.9, 0.01, 1.9, gl, 0, 1.09, 0, g);
    else rbox(0.9, 0.012, 1.5, 0.004, mesh(0.9, 1.5, 10, 18), 0, 1.09, -0.1, g);
    rbox(0.06, 0.016, 0.06, 0.008, MET(0x2a2d33, 0.3), X0 + 0.12, 1.095, 0.85, g);
    box(0.03, 0.004, 0.03, EM(1.4), X0 + 0.12, 1.105, 0.85, g);
    for (const [x, z] of [
      [X0 + 0.1, -0.85],
      [0.4, -0.85],
      [X0 + 0.1, 0.85],
      [0.4, 0.85],
    ])
      rbox(0.12, 0.05, 0.12, 0.02, M(0x111214), x, -1.11, z, g);
    // side + front
    // O11, H9 and 5000X have glass that meets at the front corner with no metal pillar
    const seamless = o.style === "o11" || o.style === "h9" || o.style === "x5000";
    // HYTE Y60: the front-right corner is cut at 45 degrees and made of glass (its famous look)
    if (o.style === "y60") {
      box(0.01, 2.04, 1.6, gl, 0.5, 0, -0.2, g);
      const ch = box(0.01, 2.04, 0.57, gl, 0.3, 0, 0.8, g);
      ch.rotation.y = Math.PI / 4;
      box(W - 0.4, 2.04, 0.01, gl, (X0 + 0.1) / 2, 0, 1.01, g);
      box(0.03, 2.1, 0.03, m, 0.1, 0, 1.0, g);
      box(0.03, 2.1, 0.03, m, 0.5, 0, 0.6, g);
      if (dual) box(0.012, 2.04, 0.012, M(0x08090b), -0.52, 0, 1.0, g);
    } else {
      box(0.01, 2.04, 1.98, gl, 0.5, 0, 0, g);
      if (o.style === "o11" || o.style === "h9" || o.style === "x5000") {
        box(W - 0.02, 2.04, 0.01, gl, XC, 0, 1.01, g);
      } else {
        const fm = mesh(1, 2, o.style === "c4000d" ? 7 : 16, o.style === "c4000d" ? 14 : 32);
        box(1, 2.04, 0.012, fm, 0, 0, 1.01, g);
        box(0.04, 2.1, 0.04, m, 0.5, 0, 1.01, g);
      }
      if (!seamless) box(0.04, 2.1, 0.04, m, 0.5, 0, 1.01, g);
    }
    if (o.style === "o11") {
      box(0.012, 2.0, 0.012, EM(1.6), X0 + 0.02, 0, 1.02, g);
      box(W - 0.06, 0.012, 0.012, EM(1.6), XC, 1.02, 1.02, g);
    }
    if (o.style === "h9") {
      box(W - 0.1, 0.05, 0.02, M(0x08090b), XC, -0.98, 1.0, g);
    }
    // PSU shroud (single chamber)
    // single-chamber cases have a "shroud": a cover over the power supply at the bottom
    if (!dual) {
      rbox(0.97, 0.37, 1.78, 0.02, m, 0, -0.85, -0.11, g);
      for (let i = 0; i < 9; i++)
        box(0.005, 0.04, 0.12, M(0x050608), 0.487, -0.78, -0.85 + i * 0.08, g);
      box(0.004, 0.03, 0.3, M(light ? 0x9aa0a8 : 0x2a2e35), 0.487, -0.92, 0.4, g);
    }
    // fan slots: [x,y,z,rotX,rotY,r,stock]
    /*
     * Fan positions for each case. Each entry: [x, y, z, rotateX, rotateY, size, included?]
     * included = 1 -> the case ships with this fan. 0 -> only shown with the RGB fan upgrade.
     */
    const F = {
      h5: [
        [0, 0.55, 0.93, 0, 1, 0.2, 1],
        [0, 0, 0.93, 0, 1, 0.2, 1],
        [0, -0.5, 0.93, 0, 1, 0.2, 1],
        [-0.05, 0.6, -0.95, 0, 0, 0.19, 1],
        [0, 1.0, -0.45, -1, 0, 0.19, 0],
        [0, 1.0, 0, -1, 0, 0.19, 0],
      ],
      c4000d: [
        [0, 0.45, 0.93, 0, 1, 0.22, 1],
        [0, -0.05, 0.93, 0, 1, 0.22, 1],
        [0, -0.52, 0.93, 0, 1, 0.2, 0],
        [-0.05, 0.6, -0.95, 0, 0, 0.19, 1],
        [0, 1.0, -0.45, -1, 0, 0.19, 0],
        [0, 1.0, 0, -1, 0, 0.19, 0],
      ],
      l216: [
        [0, 0.4, 0.92, 0, 1, 0.3, 1],
        [0, -0.25, 0.92, 0, 1, 0.3, 1],
        [-0.05, 0.58, -0.95, 0, 0, 0.24, 1],
        [0, 1.0, -0.45, -1, 0, 0.19, 0],
        [0, 1.0, 0, -1, 0, 0.19, 0],
      ],
      x5000: [
        [0, 0.55, 0.93, 0, 1, 0.2, 1],
        [0, 0, 0.93, 0, 1, 0.2, 1],
        [0, -0.5, 0.93, 0, 1, 0.2, 1],
        [-0.05, 0.6, -0.95, 0, 0, 0.19, 0],
        [0, 1.0, -0.45, -1, 0, 0.19, 0],
        [0, 1.0, 0, -1, 0, 0.19, 0],
      ],
      o11: [
        [0, -0.99, -0.5, 1, 0, 0.2, 0],
        [0, -0.99, -0.05, 1, 0, 0.2, 0],
        [0, -0.99, 0.4, 1, 0, 0.2, 0],
        [0, 1.0, -0.55, -1, 0, 0.2, 0],
        [0, 1.0, -0.1, -1, 0, 0.2, 0],
        [0, 1.0, 0.35, -1, 0, 0.2, 0],
      ],
      y60: [
        [0, -0.99, -0.35, 1, 0, 0.2, 1],
        [0, -0.99, 0.1, 1, 0, 0.2, 1],
        [-0.05, 0.6, -0.95, 0, 0, 0.19, 1],
        [0, 1.0, -0.55, -1, 0, 0.2, 0],
        [0, 1.0, -0.1, -1, 0, 0.2, 0],
        [0, 1.0, 0.35, -1, 0, 0.2, 0],
      ],
      h9: [
        [0, 1.0, -0.55, -1, 0, 0.2, 1],
        [0, 1.0, -0.1, -1, 0, 0.2, 1],
        [0, 1.0, 0.35, -1, 0, 0.2, 1],
        [-0.05, 0.6, -0.95, 0, 0, 0.19, 1],
        [0, -0.99, -0.5, 1, 0, 0.2, 0],
        [0, -0.99, -0.05, 1, 0, 0.2, 0],
        [0, -0.99, 0.4, 1, 0, 0.2, 0],
      ],
    }[o.style];
    // these 3 cases come with RGB fans; the others have plain fans
    const rgbStock = ["h5", "l216", "x5000"].includes(o.style);
    // skip top fans when a water cooler is fitted (its radiator sits there), and skip optional fans without the kit
    F.forEach(([x, y, z, rx, ry, r, st]) => {
      if (aio && y > 0.9) return;
      if (!st && !kit) return;
      const f = fan(r, kit || rgbStock);
      f.rotation.set((rx * Math.PI) / 2, ry * Math.PI, 0);
      f.position.set(x, y, z);
      g.add(f);
    });
    return g;
  },
  // MOTHERBOARD: the board itself + heatsinks (hs), CPU socket, RAM slots, PCIe slot, chipset. Better boards (tier 3+) get lit heatsinks.
  board(o) {
    const g = new THREE.Group(),
      hs = MET(o.tier >= 3 ? 0xb9bdc4 : 0x50555c, 0.32),
      blk = M(0x0c0d0f),
      gold = MET(0xc9a44a, 0.3);
    // the board itself: black PCB with the drawn traces (pcbTexture) on it
    box(0.03, 1.25, 1.15, M(0xffffff, { map: pcbTexture(), roughness: 0.55, metalness: 0.2 }), -0.46, 0.28, -0.3, g);
    for (let i = 0; i < 5; i++) box(0.07, 0.1, 0.012, hs, -0.41, 0.85, -0.72 + i * 0.045, g);
    rbox(0.07, 0.04, 0.24, 0.01, hs, -0.41, 0.83, -0.63, g);
    for (let i = 0; i < 5; i++) box(0.07, 0.012, 0.1, hs, -0.41, 0.45 + i * 0.06, -0.79, g);
    rbox(0.12, 0.32, 0.16, 0.02, MET(0x2b2e33, 0.4), -0.38, 0.62, -0.86, g);
    box(0.005, 0.3, 0.02, EM(0.6), -0.318, 0.62, -0.79, g);
    box(0.012, 0.2, 0.2, MET(0x9da1a7), -0.442, 0.6, -0.45, g);
    box(0.014, 0.17, 0.17, blk, -0.441, 0.6, -0.45, g);
    for (let i = 0; i < 4; i++) box(0.025, 0.44, 0.014, blk, -0.432, 0.6, -0.22 + i * 0.055, g);
    box(0.03, 0.03, 0.62, blk, -0.43, 0.15, -0.5, g);
    box(0.032, 0.034, 0.62, MET(0xb4b8be, 0.2), -0.432, 0.15, -0.5, g);
    box(0.02, 0.02, 0.3, blk, -0.435, -0.15, -0.64, g);
    box(0.03, 0.24, 0.04, blk, -0.43, 0.6, 0.2, g);
    for (let i = 0; i < 12; i++) box(0.005, 0.008, 0.03, gold, -0.414, 0.5 + i * 0.018, 0.2, g);
    rbox(0.05, 0.2, 0.2, 0.015, hs, -0.42, -0.12, 0.02, g);
    box(0.051, 0.06, 0.06, o.tier >= 3 ? EM(0.8) : M(0x6a6f76), -0.42, -0.12, 0.02, g);
    rbox(0.02, 0.06, 0.24, 0.008, hs, -0.435, 0.33, -0.08, g);
    for (let i = 0; i < 8; i++)
      cyl(0.012, 0.04, MET(0x2d3137, 0.4), -0.425, 0.72, -0.35 + i * 0.025, g, 0, Math.PI / 2);
    for (let i = 0; i < 4; i++) box(0.025, 0.03, 0.02, blk, -0.432, -0.25, 0.12 + i * 0.035, g);
    if (o.tier >= 3) box(0.035, 0.012, 0.48, EM(), -0.37, 0.9, -0.55, g);
    return g;
  },
  // CPU: a small green chip with a metal lid, sitting in the socket
  cpu() {
    const g = new THREE.Group();
    box(0.012, 0.17, 0.17, M(0x2a5a3a), -0.435, 0.6, -0.45, g);
    rbox(0.02, 0.14, 0.14, 0.006, MET(0xc9ccd1, 0.18), -0.42, 0.6, -0.45, g);
    return g;
  },
  /*
   * COOLER. Two kinds:
   *   water cooling (type "aio"): a round pump on the CPU + a radiator with fans at the top of the case + 2 tubes
   *   air cooler: copper heat pipes going up into a tower of aluminium fins + a fan (2 towers for the dual model)
   * thumb = true while making a product picture (then everything is drawn close together)
   */
  cooler(o, thumb) {
    const g = new THREE.Group();
    if (o.type === "aio") {
      const blk = M(0x111317, { roughness: 0.45, metalness: 0.5 }),
        tube = M(0x15171b, { roughness: 0.7 });
      const pump = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.09, 40), blk);
      pump.rotation.z = Math.PI / 2;
      pump.position.set(-0.38, 0.6, -0.45);
      g.add(pump);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.012, 10, 48), EM(1.5));
      ring.rotation.y = Math.PI / 2;
      ring.position.set(-0.33, 0.6, -0.45);
      g.add(ring);
      const face = new THREE.Mesh(
        new THREE.CircleGeometry(0.09, 40),
        o.lcd
          ? M(0x0a0f1e, { emissive: 0x1a4dff, emissiveIntensity: 0.55, roughness: 0.2 })
          : blk,
      );
      face.rotation.y = Math.PI / 2;
      face.position.set(-0.332, 0.6, -0.45);
      g.add(face);
      if (o.lcd) {
        const t = new THREE.Mesh(new THREE.RingGeometry(0.045, 0.06, 40, 1, 0, 4.2), EM(1.8));
        t.rotation.y = Math.PI / 2;
        t.position.set(-0.331, 0.6, -0.45);
        g.add(t);
      } else box(0.004, 0.05, 0.05, MET(0xd5d8dc, 0.25), -0.331, 0.6, -0.45, g);
      const L = o.rad === 360 ? 1.32 : 0.9,
        zc = o.rad === 360 ? -0.2 : -0.42,
        ry = thumb ? 0.25 : 0.97;
      rbox(0.27, 0.06, L, 0.01, M(0x0d0e11, { roughness: 0.6, metalness: 0.4 }), 0, ry, zc, g);
      for (let i = 0; i < Math.floor(L / 0.022); i++)
        box(
          0.24,
          0.045,
          0.004,
          MET(0x2a2d32, 0.5),
          0,
          ry - 0.005,
          zc - L / 2 + 0.03 + i * 0.022,
          g,
        );
      for (let i = 0; i < o.fans; i++) {
        const f = fan(0.19, true);
        f.rotation.x = Math.PI / 2;
        f.position.set(0, ry - 0.06, zc - L / 2 + 0.22 + i * 0.44);
        g.add(f);
      }
      if (!thumb) {
        cable(
          [
            [-0.37, 0.64, -0.5],
            [-0.3, 0.82, -0.6],
            [-0.1, 0.93, zc - L / 2 + 0.03],
          ],
          tube,
          0.016,
          g,
        );
        cable(
          [
            [-0.37, 0.64, -0.4],
            [-0.28, 0.85, -0.48],
            [-0.08, 0.93, zc - L / 2 + 0.08],
          ],
          tube,
          0.016,
          g,
        );
      }
      return g;
    }
    const fin = MET(0xd8dbdf, 0.22),
      cu = MET(0xc06a3c, 0.22);
    rbox(0.05, 0.12, 0.12, 0.01, cu, -0.395, 0.6, -0.45, g);
    (o.dual ? [-0.55, -0.35] : [-0.47]).forEach((z) => {
      for (let i = 0; i < 22; i++) box(0.3, 0.005, 0.1, fin, -0.22, 0.44 + i * 0.015, z, g);
      rbox(0.31, 0.02, 0.1, 0.008, M(0x1b1d21, { metalness: 0.6 }), -0.22, 0.775, z, g);
      box(0.3, 0.004, 0.02, EM(), -0.22, 0.787, z, g);
    });
    const n = o.dual ? 6 : 4;
    for (let i = 0; i < n; i++) {
      const zz = -0.45 + (i - (n - 1) / 2) * 0.03,
        xx = -0.32 + (i % 2) * 0.06;
      cable(
        [
          [-0.39, 0.6, zz],
          [-0.36, 0.52, zz],
          [xx, 0.48, zz],
          [xx, 0.79, zz],
        ],
        cu,
        0.008,
        g,
      );
    }
    const f = fan(0.15, false);
    f.position.set(-0.22, 0.6, o.dual ? -0.45 : -0.4);
    g.add(f);
    if (o.dual) {
      const f2 = fan(0.15, false);
      f2.position.set(-0.22, 0.6, -0.62);
      g.add(f2);
    }
    return g;
  },
  // RAM: one or two sticks next to the CPU. RGB sticks get a glowing top bar.
  ram(o) {
    const g = new THREE.Group(),
      gold = MET(0xc9a44a, 0.3);
    for (let i = 0; i < o.sticks; i++) {
      const z = -0.22 + (o.sticks === 1 ? 0.055 : i * 0.11);
      box(0.02, 0.4, 0.012, M(0x1f4a2e), -0.415, 0.6, z, g);
      box(0.004, 0.38, 0.013, gold, -0.426, 0.6, z, g);
      rbox(0.11, 0.41, 0.018, 0.006, MET(o.rgb ? 0x2a2d33 : 0x4a4e55, 0.35), -0.35, 0.6, z, g);
      box(0.04, 0.41, 0.02, M(0x17191c), -0.34, 0.6, z, g);
      rbox(0.02, 0.41, 0.02, 0.006, o.rgb ? EM(1.1) : MET(0x7a7e85), -0.285, 0.6, z, g);
    }
    return g;
  },
  /*
   * GRAPHICS CARD: its length L comes from the real length in mm (o.len), so a 304 mm RTX 4090
   * really looks longer than a 227 mm RTX 4060. Long cards get 3 fans, others 2.
   */
  gpu(o) {
    const g = new THREE.Group(),
      L = (o.len / 300) * 0.95,
      zc = -0.95 + L / 2,
      hi = o.tier >= 3,
      body = M(hi ? 0x202328 : 0x3b3f46, { metalness: 0.6, roughness: 0.35 });
    box(0.3, 0.03, L, M(0x1c3a26), -0.29, 0.13, zc, g);
    for (let i = 0; i < Math.floor(L / 0.03); i++)
      box(0.26, 0.06, 0.004, MET(0x9a9ea5, 0.3), -0.29, 0.085, -0.94 + i * 0.03, g);
    rbox(0.31, 0.04, L, 0.015, body, -0.29, 0.035, zc, g);
    rbox(0.31, 0.014, L, 0.006, MET(0x6a6f76, 0.22), -0.29, 0.153, zc, g);
    rbox(0.014, 0.12, L, 0.006, body, -0.145, 0.09, zc, g);
    box(0.006, 0.012, L * 0.86, EM(1.2), -0.137, 0.12, zc, g);
    box(0.006, 0.012, L * 0.3, EM(1.2), -0.137, 0.06, zc + L * 0.25, g);
    rbox(0.02, 0.2, 0.06, 0.005, MET(0xb4b8be, 0.2), -0.43, 0.11, -0.97, g);
    for (let i = 0; i < 3; i++)
      box(0.021, 0.12, 0.008, M(0x111214), -0.43, 0.12, -0.985 + i * 0.015, g);
    box(0.025, 0.012, L * 0.6, MET(0xc9a44a, 0.3), -0.44, 0.15, zc - L * 0.1, g);
    box(0.04, 0.03, 0.06, M(0x111214), -0.2, 0.165, zc + L * 0.15, g);
    // the model name on the side facing the glass, glowing white like real cards
    const nm = ((o.name || "").match(/(RTX|RX|Arc)\s?[A-Z]?\d+\w*(\s?(Ti|XTX|XT|SUPER))?/i) || [""])[0].toUpperCase();
    if (nm) {
      const lab = new THREE.Mesh(
        new THREE.PlaneGeometry(L * 0.42, L * 0.08),
        new THREE.MeshBasicMaterial({ map: labelTexture(nm), transparent: true, color: 0xe8ecf5 }),
      );
      lab.rotation.y = Math.PI / 2;
      lab.position.set(-0.1365, 0.09, zc + L * 0.18);
      g.add(lab);
    }
    // backplate with vent slots (top side), and the metal frame lines around the fans
    rbox(0.3, 0.008, L * 0.98, 0.004, MET(0x2b2e34, 0.35), -0.29, 0.162, zc, g);
    for (let i = 0; i < 6; i++)
      box(0.16, 0.003, 0.012, M(0x050506), -0.3, 0.1665, zc + L * 0.3 + (i - 2.5) * 0.03, g);
    rbox(0.3, 0.012, 0.012, 0.004, MET(0x9a9ea5, 0.25), -0.29, 0.016, zc - L / 2 + 0.01, g);
    rbox(0.3, 0.012, 0.012, 0.004, MET(0x9a9ea5, 0.25), -0.29, 0.016, zc + L / 2 - 0.01, g);
    const n = L > 0.95 ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const w = new THREE.Group(),
        f = fan(0.11, hi, false); // GPU fans have no square frame
      w.rotation.x = Math.PI / 2;
      w.add(f);
      w.position.set(-0.29, 0.012, -0.95 + (L * (i + 0.5)) / n);
      g.add(w);
    }
    return g;
  },
  // SSD: a small M.2 stick on the motherboard
  ssd() {
    const g = new THREE.Group();
    box(0.008, 0.05, 0.2, M(0x1c3a26), -0.44, 0.34, -0.08, g);
    box(0.01, 0.035, 0.05, M(0x101114), -0.435, 0.34, -0.13, g);
    box(0.01, 0.035, 0.05, M(0x101114), -0.435, 0.34, -0.07, g);
    box(0.011, 0.04, 0.04, EM(), -0.434, 0.34, -0.01, g);
    return g;
  },
  // POWER SUPPLY: a box at the bottom back of the case + cables going up to the board
  psu(o, thumb) {
    const g = new THREE.Group();
    rbox(
      0.7,
      0.34,
      0.7,
      0.03,
      M(0x17191c, { roughness: 0.55, metalness: 0.4 }),
      0,
      -0.82,
      -0.6,
      g,
    );
    rbox(0.006, 0.12, 0.44, 0.003, MET(0x2a2d33, 0.4), 0.352, -0.82, -0.6, g);
    box(0.006, 0.03, 0.44, EM(), 0.354, -0.88, -0.6, g);
    for (let i = 0; i < 5; i++)
      for (let j = 0; j < 3; j++)
        box(0.06, 0.04, 0.012, M(0x0a0b0d), -0.25 + i * 0.12, -0.76 - j * 0.06, -0.248, g);
    if (!thumb && !find("case", build.case).dual) {
      const sl = M(0xffffff, { map: sleeveTexture(), roughness: 0.75 }), // braided sleeve
        sa = EM(0.45);
      cable(
        [
          [-0.3, -0.72, -0.26],
          [-0.3, -0.5, -0.05],
          [-0.33, 0.2, 0.22],
          [-0.4, 0.58, 0.23],
        ],
        sl,
        0.03,
        g,
      );
      cable(
        [
          [-0.18, -0.72, -0.26],
          [-0.15, -0.4, -0.15],
          [-0.16, -0.05, 0.0],
          [-0.2, 0.18, 0.05],
        ],
        sa,
        0.014,
        g,
      );
      cable(
        [
          [-0.05, -0.72, -0.26],
          [-0.05, -0.3, -0.4],
          [-0.3, 0.3, -0.75],
          [-0.38, 0.85, -0.75],
        ],
        sl,
        0.012,
        g,
      );
    }
    return g;
  },
};
// envFor(): a built-in "room" reflection map so metal and glass have something to reflect
function envFor(R) {
  const pm = new THREE.PMREMGenerator(R),
    t = pm.fromScene(new THREE.RoomEnvironment(), 0.04).texture;
  pm.dispose();
  return t;
}
/*
 * init3D(): creates the live 3D view once.
 *   R = renderer, S = scene, C = camera, O = OrbitControls (drag to rotate, scroll to zoom)
 */
function init3D() {
  const c = $("#c"),
    R = new THREE.WebGLRenderer({ canvas: c, antialias: true, alpha: true });
  R.setPixelRatio(Math.min(devicePixelRatio, 2));
  R.outputEncoding = THREE.sRGBEncoding;
  // ACES tone mapping = the "film" look of real cameras: bright lights roll off softly instead of clipping
  R.toneMapping = THREE.ACESFilmicToneMapping;
  R.toneMappingExposure = 1;
  // real shadows (soft edges)
  R.shadowMap.enabled = true;
  R.shadowMap.type = THREE.PCFSoftShadowMap;
  const S = new THREE.Scene(),
    C = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  C.position.set(4.3, 1.45, 3.5);
  S.environment = envFor(R);
  // dark photo-studio background: a soft spotlight in the middle fading to almost black,
  // and fog so the floor grid fades away into the distance
  const bgc = document.createElement("canvas");
  bgc.width = bgc.height = 512;
  const bx = bgc.getContext("2d"),
    grd = bx.createRadialGradient(256, 210, 10, 256, 256, 360);
  grd.addColorStop(0, "#2b2f37");
  grd.addColorStop(0.55, "#15171c");
  grd.addColorStop(1, "#08090b");
  bx.fillStyle = grd;
  bx.fillRect(0, 0, 512, 512);
  const bgt = new THREE.CanvasTexture(bgc);
  bgt.encoding = THREE.sRGBEncoding;
  S.background = bgt;
  S.fog = new THREE.Fog(0x0d0e11, 7, 16);
  const O = new THREE.OrbitControls(C, c);
  O.enableDamping = true;
  O.enablePan = false;
  O.minDistance = 2;
  O.maxDistance = 10;
  O.maxPolarAngle = Math.PI / 2 - 0.04; // never look from under the floor
  O.target.set(-0.22, 0, -0.05);
  // the PC turns slowly by itself until the user drags it
  O.autoRotate = !RM;
  O.autoRotateSpeed = 0.6;
  O.addEventListener("start", () => {
    O.autoRotate = false;
  });
  /*
   * LIGHTS (like a product photo studio)
   *   key  = the main soft spotlight from above-front, the only one that casts shadows
   *   rim  = a cool light from behind that outlines the edges of the case
   *   glow, top, low = 3 lights in the RGB colour INSIDE the case, so the RGB colour
   *          spills over the motherboard, the card and the case walls like in a real PC
   *   fill = a weak white light inside so the parts are never pitch black
   */
  S.add(new THREE.HemisphereLight(0xffffff, 0x202226, 0.2));
  const key = new THREE.SpotLight(0xffffff, 1.05, 22, 0.55, 0.85, 1);
  key.position.set(3.2, 6.5, 4.5);
  key.target.position.set(-0.1, -0.6, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  key.shadow.radius = 4;
  S.add(key, key.target);
  const rim = new THREE.DirectionalLight(0xd6e0ff, 0.4);
  rim.position.set(-5, 3, -4);
  S.add(rim);
  const glow = new THREE.PointLight(RGB, 4.5, 2.8, 2);
  glow.position.set(0.1, 0.2, 0);
  const top = new THREE.PointLight(RGB, 3.5, 2.2, 2);
  top.position.set(-0.2, 0.85, -0.3);
  const low = new THREE.PointLight(RGB, 3.2, 2.2, 2);
  low.position.set(-0.05, -0.45, 0.4);
  S.add(glow, top, low);
  const fill = new THREE.PointLight(0xffffff, 0.45, 2.6, 2);
  fill.position.set(0.3, 0.5, 0.4);
  S.add(fill);
  /*
   * FLOOR = 3 layers, like a glossy studio floor:
   *   floor  = flat dark colour far away (lights do not change it)
   *   mirror = a real mirror (THREE.Reflector) near the PC, so the PC is reflected in it
   *   shade  = a dark see-through layer over the mirror: the reflection is faint near the
   *            PC and disappears further away (its alpha comes from a round gradient)
   */
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(40, 40),
    new THREE.MeshBasicMaterial({ color: LIN(0x121317) }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -1.162;
  S.add(floor);
  if (THREE.Reflector) {
    const mirror = new THREE.Reflector(new THREE.CircleGeometry(7, 64), {
      textureWidth: 512,
      textureHeight: 512,
      color: 0x8a8d94,
      multisample: 0,
    });
    mirror.rotation.x = -Math.PI / 2;
    mirror.position.y = -1.159;
    S.add(mirror);
    const gc = document.createElement("canvas");
    gc.width = gc.height = 256;
    const gx = gc.getContext("2d"),
      rg = gx.createRadialGradient(128, 128, 0, 128, 128, 128);
    rg.addColorStop(0, "#a8a8a8"); // grey = partly see-through -> reflection visible
    rg.addColorStop(0.45, "#e6e6e6");
    rg.addColorStop(1, "#fff"); // white = solid -> no reflection
    gx.fillStyle = rg;
    gx.fillRect(0, 0, 256, 256);
    const shade = new THREE.Mesh(
      new THREE.CircleGeometry(7.02, 64),
      new THREE.MeshBasicMaterial({
        color: LIN(0x121317),
        transparent: true,
        alphaMap: new THREE.CanvasTexture(gc),
        depthWrite: false,
      }),
    );
    shade.rotation.x = -Math.PI / 2;
    shade.position.y = -1.157;
    shade.renderOrder = -2;
    S.add(shade);
  }
  const catcher = new THREE.Mesh(
    new THREE.PlaneGeometry(12, 12),
    new THREE.ShadowMaterial({ opacity: 0.7 }),
  );
  catcher.rotation.x = -Math.PI / 2;
  catcher.position.y = -1.152;
  catcher.receiveShadow = true;
  S.add(catcher);
  const grid = new THREE.GridHelper(40, 160, LIN(0x3a3e47), LIN(0x24272e));
  grid.position.y = -1.15;
  grid.renderOrder = -1; // grid first, then the shadows are drawn over it
  grid.material.transparent = true;
  grid.material.opacity = 0.7;
  S.add(grid);
  // a soft dark patch right under the case = contact shadow (makes it sit ON the floor)
  const sh = new THREE.Mesh(
    new THREE.CircleGeometry(1.25, 48),
    new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.5, depthWrite: false }),
  );
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = -1.145;
  sh.scale.set(0.75, 1.1, 1);
  S.add(sh);
  /*
   * POST-PROCESSING (if the add-ons loaded):
   *   RenderPass draws the scene into an image, UnrealBloomPass makes bright things
   *   (RGB strips, fan rings) bleed a soft glow around them, GammaCorrection fixes the colours.
   */
  let FX = null;
  // only on WebGL2 (almost every phone/PC from the last years); older phones simply skip the glow
  if (THREE.EffectComposer && THREE.UnrealBloomPass && R.capabilities.isWebGL2) {
    // HalfFloat = high precision image, so dark colours do not get blocky/banded
    FX = new THREE.EffectComposer(
      R,
      new THREE.WebGLRenderTarget(256, 256, { type: THREE.HalfFloatType }),
    );
    FX.addPass(new THREE.RenderPass(S, C));
    FX.bloom = new THREE.UnrealBloomPass(new THREE.Vector2(256, 256), 1.15, 0.55, 0.88);
    FX.addPass(FX.bloom);
    FX.addPass(new THREE.ShaderPass(THREE.GammaCorrectionShader));
  }
  T = { R, S, C, O, FX, glow, rgbL: [glow, top, low], slots: {}, tw: [] };
  const st = $("#stage"),
    // when the 3D box changes size (window resize, phone), resize the drawing to match
    ro = new ResizeObserver(() => {
      const w = c.clientWidth,
        h = c.clientHeight;
      if (!w || !h) return;
      R.setSize(w, h, false);
      if (FX) {
        FX.setPixelRatio(Math.min(R.getPixelRatio(), 1.5)); // a little lighter on phones
        FX.setSize(w, h);
      }
      C.aspect = w / h;
      C.zoom = w < 520 ? 0.78 : 1;
      C.updateProjectionMatrix();
    });
  ro.observe(st);
  let last = performance.now();
  /*
   * loop(): runs every frame.
   *  1. moves parts that are flying in (T.tw). Each tween has a start time t0, duration d
   *     and a start offset o; the part travels from the offset to its real place.
   *     The formula gives a little "overshoot" so parts snap in like they are clicked in.
   *  2. the RGB glow flashes when a part lands, then fades back
   *  3. spins every fan
   *  4. draws the frame
   */
  const loop = (now) => {
    requestAnimationFrame(loop);
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    // the 3D box is hidden (another page is open) -> skip drawing to save battery,
    // or the intro covers the page -> no need to draw it yet (keeps the intro smooth)
    if (!st.offsetParent || document.body.classList.contains("introing")) return;
    for (const t of T.tw) {
      const p = Math.min(Math.max((now - t.t0) / t.d, 0), 1),
        e = t.bump
          ? Math.sin(p * Math.PI)
          : 1 + 2.2 * Math.pow(p - 1, 3) + 1.2 * Math.pow(p - 1, 2),
        f = t.bump ? e : 1 - e;
      if (!t.bump) t.g.visible = now >= t.t0;
      t.g.position.set(t.o[0] * f, t.o[1] * f, t.o[2] * f);
      if (p > 0 && !t.f) {
        t.f = 1;
        glow.intensity = 9;
      }
    }
    T.tw = T.tw.filter((t) => now < t.t0 + t.d);
    glow.intensity += (4.5 - glow.intensity) * 0.06;
    // rainbow RGB: move the hue a little every frame (one full circle every ~8 s)
    if (look.rgb === "rainbow" && !RM) applyRGB(new THREE.Color().setHSL((now / 8000) % 1, 1, 0.55));
    S.traverse((o) => {
      if (o.userData.spin) o.rotation.z += dt * (RM ? 0 : 7);
    });
    O.update();
    if (T.FX) T.FX.render();
    else R.render(S, C);
  };
  requestAnimationFrame(loop);
  $("#ld").style.opacity = 0;
  setTimeout(() => $("#ld").remove(), 600);
}
// dispose(): frees the memory (GPU) of a part we removed
function dispose(g) {
  g.traverse((o) => {
    o.geometry && o.geometry.dispose();
    o.material && o.material.dispose();
  });
}
/*
 * place("gpu"): removes the old graphics card from the scene and puts in the one
 * currently chosen in build.gpu.
 *   delay   = wait this many ms before it flies in (used to build the PC part by part)
 *   instant = true -> appear immediately, no animation
 */
function place(k, delay = 0, instant) {
  if (!T) return;
  const old = T.slots[k];
  if (old) {
    T.S.remove(old);
    dispose(old);
  }
  const cs = find("case", build.case),
    g = new THREE.Group(),
    inner = MAKE[k](find(k, build[k]));
  g.add(inner);
  // dual-chamber case: move the power supply into the hidden back chamber
  if (k === "psu" && cs.dual) {
    inner.scale.setScalar(0.72);
    inner.position.set(-0.78, -0.21, -0.12);
  }
  // HYTE Y60: turn the graphics card so its fans face the glass (vertical mount)
  if (k === "gpu" && cs.vgpu) {
    inner.rotation.z = Math.PI / 2;
    inner.position.set(0.1, -0.05, 0);
  }
  // shadows: every solid part casts and receives them (see-through glass does not)
  g.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = !o.material.transparent;
    o.receiveShadow = true;
  });
  T.S.add(g);
  T.slots[k] = g;
  if (look.rgb === "rainbow") applyRGB(new THREE.Color(RGB)); // new part: give it the current colour
  if (instant) return;
  g.visible = false;
  // start the fly-in: the case rises from below, other parts slide in from the right
  T.tw.push({
    g,
    t0: performance.now() + delay,
    d: RM ? 1 : 800,
    o: k === "case" ? [0, -0.35, 0] : [1.9, 0.55, 0],
  });
}
// bump("case"): a small wiggle so the user sees which part just changed
function bump(k) {
  if (T && T.slots[k] && !RM)
    T.tw.push({ g: T.slots[k], t0: performance.now(), d: 450, o: [0.18, 0.1, 0], bump: 1 });
}
// setRGB("cyan"): changes the RGB colour of every glowing material and the RGB lights
function setRGB(id) {
  look.rgb = id;
  RGB = RGBS.find((r) => r[0] === id)[1];
  save();
  if (T) applyRGB(new THREE.Color(RGB));
}
/*
 * applyRGB(colour): paints the colour on everything marked as RGB:
 *   userData.rgb  = glowing parts (strips, fan rings): colour + glow
 *   userData.rgbE = frosted fan blades: only their glow, the blade itself stays white
 * and on the 3 RGB lights inside the case. Used by setRGB and every frame for "rainbow".
 */
function applyRGB(col) {
  RGB = col.getHex();
  const lin = col.clone().convertSRGBToLinear();
  T.rgbL.forEach((l) => l.color.copy(col));
  T.S.traverse((o) => {
    const m = o.material;
    if (!m || !m.userData) return;
    if (m.userData.rgb) {
      m.emissive.copy(lin);
    } else if (m.userData.rgbE) m.emissive.copy(lin);
  });
}
// loadBuild(parts, stagger): loads a whole build (e.g. a ready build) and animates every part in one after another
// instant = true -> all the parts are simply there, no animation (used by js/journey.js)
function loadBuild(parts, stagger, instant) {
  build = { ...parts };
  save();
  renderBuilder();
  ["case", "board", "cpu", "cooler", "ram", "ssd", "gpu", "psu"].forEach((k, i) =>
    place(k, stagger ? i * 170 : 0, instant),
  );
}
/*
 * renderThumbs(): makes a picture of every product from its 3D model, using a
 * second hidden renderer, and stores it in THUMB[id] as an image (data URL).
 * These pictures are only used if a real photo is missing.
 * DIR = the camera direction for each category (so each part is seen from a good angle).
 */
function renderThumbs() {
  try {
    const R = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
    });
    R.setSize(360, 260);
    R.setPixelRatio(1);
    R.outputEncoding = THREE.sRGBEncoding;
    const S = new THREE.Scene(),
      C = new THREE.PerspectiveCamera(26, 360 / 260, 0.01, 50);
    S.environment = envFor(R);
    S.add(new THREE.HemisphereLight(0xffffff, 0x555555, 0.5));
    const d = new THREE.DirectionalLight(0xffffff, 1.1);
    d.position.set(3, 5, 4);
    S.add(d);
    const keep = look;
    look = { color: "black", rgb: look.rgb, glass: "clear" };
    const DIR = {
      gpu: [1, -0.55, 0.55],
      case: [1, 0.4, 1],
      psu: [1, 0.45, 0.9],
      cooler: [1, 0.35, 0.95],
      ram: [1, 0.25, 0.7],
      cpu: [1, 0.5, 0.6],
      board: [1, 0.2, 0.45],
      ssd: [1, 0.4, 0.6],
    };
    const kb = build;
    window.__kb = kb;
    // temporarily change the build so the case pictures show all fans; restored in "finally"
    build = { ...build, kit: true, cooler: "ak400", case: "h5" };
    // for each product: build it, frame the camera around it, take the picture, remove it
    for (const o of ITEMS.filter((p) => !p.custom)) {
      const g = MAKE[o.k](o, true);
      S.add(g);
      g.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(g),
        c = bb.getCenter(new THREE.Vector3()),
        r = bb.getBoundingSphere(new THREE.Sphere()).radius,
        dir = new THREE.Vector3(...DIR[o.k]).normalize();
      d.position.copy(c).add(new THREE.Vector3(2, 4, 3));
      C.position.copy(c).addScaledVector(dir, r / Math.sin(THREE.MathUtils.degToRad(11.5)));
      C.lookAt(c);
      R.render(S, C);
      THUMB[o.id] = R.domElement.toDataURL("image/png");
      S.remove(g);
      dispose(g);
    }
    look = keep;
    R.dispose();
    R.forceContextLoss();
  } catch (e) {
    console.warn(e);
  } finally {
    if (window.__kb) {
      build = window.__kb;
      window.__kb = null;
    }
  }
}
