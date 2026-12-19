/*
 * catalogue.js - everything we sell, and the compatibility rules.
 *
 * P (short for "Parts") holds the 8 categories. Every product is an object:
 *   id     short unique code, also the photo file name: img/<id>.webp
 *   name   what the customer sees
 *   spec   one-line description shown under the name
 *   price  in US dollars
 *   stock  how many are left (the admin can change it)
 * Extra fields depend on the category and are used by the checks below:
 *   cpu    socket ("AM5" / "LGA1700"), w = power use in watts, tier = 1..4 speed level
 *   board  socket, mem = memory type it accepts ("DDR4" / "DDR5")
 *   cooler type ("air" / "aio" = water cooling), cap = watts it can cool,
 *          h = height in mm (air), rad = radiator size in mm (aio), fans
 *   ram    mem type, gb, sticks (1 or 2), rgb (lights or not)
 *   gpu    w = watts, len = card length in mm
 *   ssd    tier
 *   psu    watts = what the power supply can give
 *   case   max = longest graphics card it fits (mm), rad = biggest radiator (mm),
 *          cool = tallest air cooler (mm), style = which 3D shape to draw,
 *          dual = dual-chamber case, vgpu = graphics card mounted vertically
 */

// The product catalogue. The specs are the real ones for these real products.
const P = {
  cpu: [
    {
      id: "r5",
      name: "AMD Ryzen 5 7600",
      spec: "6 cores / 12 threads · up to 5.1 GHz · AM5 · 65 W",
      socket: "AM5",
      w: 65,
      tier: 2,
      price: 199,
      stock: 14,
      brand: "AMD",
    },
    {
      id: "r7",
      name: "AMD Ryzen 7 7800X3D",
      spec: "8 cores / 16 threads · 96 MB L3 (3D V-Cache) · AM5 · 120 W",
      socket: "AM5",
      w: 120,
      tier: 4,
      price: 449,
      stock: 6,
      brand: "AMD",
    },
    {
      id: "i5",
      name: "Intel Core i5-14400F",
      spec: "10 cores (6P + 4E) · up to 4.7 GHz · LGA1700 · 65 W",
      socket: "LGA1700",
      w: 65,
      tier: 2,
      price: 199,
      stock: 11,
      brand: "Intel",
    },
    {
      id: "i7",
      name: "Intel Core i7-14700K",
      spec: "20 cores (8P + 12E) · up to 5.6 GHz · LGA1700 · 125 W",
      socket: "LGA1700",
      w: 125,
      tier: 4,
      price: 389,
      stock: 3,
      brand: "Intel",
    },
  ],
  board: [
    {
      id: "b650",
      name: "MSI MAG B650 TOMAHAWK WIFI",
      spec: "AM5 · DDR5 · ATX · Wi-Fi 6E",
      socket: "AM5",
      mem: "DDR5",
      tier: 2,
      price: 219,
      stock: 9,
    },
    {
      id: "x670",
      name: "ASUS ROG STRIX X670E-E GAMING WIFI",
      spec: "AM5 · DDR5 · ATX · PCIe 5.0 · Wi-Fi 6E",
      socket: "AM5",
      mem: "DDR5",
      tier: 3,
      price: 449,
      stock: 4,
    },
    {
      id: "b760",
      name: "MSI PRO B760M-A DDR4",
      spec: "LGA1700 · DDR4 · Micro-ATX",
      socket: "LGA1700",
      mem: "DDR4",
      tier: 1,
      price: 129,
      stock: 12,
    },
    {
      id: "z790",
      name: "ASUS TUF GAMING Z790-PLUS WIFI",
      spec: "LGA1700 · DDR5 · ATX · Wi-Fi 6",
      socket: "LGA1700",
      mem: "DDR5",
      tier: 3,
      price: 239,
      stock: 5,
    },
  ],
  cooler: [
    {
      id: "ak400",
      name: "DeepCool AK400",
      spec: "Air · single tower · 4 heat pipes · 120 mm fan · 155 mm tall",
      type: "air",
      cap: 180,
      dual: false,
      h: 155,
      price: 35,
      stock: 20,
    },
    {
      id: "pa120",
      name: "Thermalright Peerless Assassin 120 SE",
      spec: "Air · dual tower · 6 heat pipes · 2 × 120 mm fans · 155 mm tall",
      type: "air",
      cap: 245,
      dual: true,
      h: 155,
      price: 39,
      stock: 7,
    },
    {
      id: "h100i",
      name: "Corsair iCUE H100i RGB ELITE",
      spec: "Water cooling · 240 mm AIO · 2 × AF120 RGB ELITE · RGB pump head",
      type: "aio",
      rad: 240,
      fans: 2,
      cap: 250,
      price: 129,
      stock: 8,
    },
    {
      id: "kraken",
      name: "NZXT Kraken Elite 360 RGB",
      spec: 'Water cooling · 360 mm AIO · 2.72" LCD pump · 3 × F120 RGB Core',
      type: "aio",
      rad: 360,
      fans: 3,
      lcd: true,
      cap: 300,
      price: 299,
      stock: 4,
    },
  ],
  ram: [
    {
      id: "lpx8",
      name: "Corsair Vengeance LPX 8GB DDR4-3200",
      spec: "1 × 8 GB · CL16 · 1.35 V",
      mem: "DDR4",
      gb: 8,
      tier: 0,
      sticks: 1,
      rgb: false,
      price: 22,
      stock: 30,
    },
    {
      id: "fury8",
      name: "Kingston FURY Beast RGB 8GB DDR5-5600",
      spec: "1 × 8 GB · CL40 · RGB",
      mem: "DDR5",
      gb: 8,
      tier: 0,
      sticks: 1,
      rgb: true,
      price: 32,
      stock: 22,
    },
    {
      id: "lpx16",
      name: "Corsair Vengeance LPX 16GB DDR4-3200",
      spec: "2 × 8 GB · CL16 · dual channel",
      mem: "DDR4",
      gb: 16,
      tier: 1,
      sticks: 2,
      rgb: false,
      price: 39,
      stock: 25,
    },
    {
      id: "z5",
      name: "G.Skill Trident Z5 RGB 32GB DDR5-6000",
      spec: "2 × 16 GB · CL30 · RGB",
      mem: "DDR5",
      gb: 32,
      tier: 2,
      sticks: 2,
      rgb: true,
      price: 115,
      stock: 16,
    },
    {
      id: "vrgb64",
      name: "Corsair Vengeance RGB 64GB DDR5-6000",
      spec: "2 × 32 GB · CL30 · RGB",
      mem: "DDR5",
      gb: 64,
      tier: 3,
      sticks: 2,
      rgb: true,
      price: 189,
      stock: 3,
    },
  ],
  gpu: [
    {
      id: "g4060",
      name: "ASUS Dual GeForce RTX 4060 OC",
      spec: "8 GB GDDR6 · 115 W · 227 mm · 2 fans",
      w: 115,
      len: 227,
      tier: 1,
      price: 299,
      stock: 10,
      brand: "NVIDIA",
    },
    {
      id: "g7800",
      name: "Sapphire PULSE Radeon RX 7800 XT",
      spec: "16 GB GDDR6 · 266 W · 280 mm · 2 fans",
      w: 266,
      len: 280,
      tier: 2,
      price: 499,
      stock: 5,
      brand: "AMD",
    },
    {
      id: "g4070s",
      name: "NVIDIA GeForce RTX 4070 SUPER Founders Edition",
      spec: "12 GB GDDR6X · 220 W · 240 mm",
      w: 220,
      len: 240,
      tier: 3,
      fe: true,
      price: 599,
      stock: 8,
      brand: "NVIDIA",
    },
    {
      id: "g4090",
      name: "NVIDIA GeForce RTX 4090 Founders Edition",
      spec: "24 GB GDDR6X · 450 W · 304 mm · 3 slots",
      w: 450,
      len: 304,
      tier: 4,
      fe: true,
      price: 1799,
      stock: 1,
      brand: "NVIDIA",
    },
  ],
  ssd: [
    {
      id: "s980",
      name: "Samsung 980 1TB",
      spec: "M.2 NVMe PCIe 3.0 · up to 3,500 MB/s",
      tier: 1,
      price: 69,
      stock: 30,
    },
    {
      id: "s990",
      name: "Samsung 990 PRO 2TB",
      spec: "M.2 NVMe PCIe 4.0 · up to 7,450 MB/s",
      tier: 2,
      price: 169,
      stock: 18,
    },
    {
      id: "sn850",
      name: "WD_BLACK SN850X 4TB",
      spec: "M.2 NVMe PCIe 4.0 · up to 7,300 MB/s",
      tier: 3,
      price: 279,
      stock: 2,
    },
  ],
  psu: [
    {
      id: "cx550",
      name: "Corsair CX550",
      spec: "550 W · 80 PLUS Bronze · non-modular",
      watts: 550,
      price: 59,
      stock: 15,
    },
    {
      id: "rm750e",
      name: "Corsair RM750e",
      spec: "750 W · 80 PLUS Gold · fully modular · ATX 3.0",
      watts: 750,
      price: 99,
      stock: 13,
    },
    {
      id: "rm1000x",
      name: "Corsair RM1000x",
      spec: "1000 W · 80 PLUS Gold · fully modular",
      watts: 1000,
      price: 179,
      stock: 4,
    },
  ],
  case: [
    {
      id: "h5",
      name: "NZXT H5 Flow RGB (2024)",
      spec: "Mid tower · perforated front · 3 × F120 RGB Core front + rear fan · GPU up to 410 mm",
      max: 410,
      rad: 360,
      cool: 165,
      style: "h5",
      price: 119,
      stock: 9,
    },
    {
      id: "c4000d",
      name: "Corsair 4000D Airflow",
      spec: "Mid tower · triangular mesh front · 2 × AF120 fans · GPU up to 360 mm",
      max: 360,
      rad: 360,
      cool: 170,
      style: "c4000d",
      price: 104,
      stock: 11,
    },
    {
      id: "l216",
      name: "Lian Li Lancool 216 RGB",
      spec: "Mid tower · mesh front · 2 × 160 mm ARGB + 140 mm rear · GPU up to 392 mm",
      max: 392,
      rad: 360,
      cool: 180,
      style: "l216",
      price: 109,
      stock: 7,
    },
    {
      id: "x5000",
      name: "Corsair iCUE 5000X RGB",
      spec: "Mid tower · glass on 4 sides · 3 × SP120 RGB ELITE · GPU up to 420 mm",
      max: 420,
      rad: 360,
      cool: 170,
      style: "x5000",
      price: 199,
      stock: 5,
    },
    {
      id: "o11",
      name: "Lian Li O11 Dynamic EVO",
      spec: "Dual chamber · seamless glass corner · ARGB edge strip · fans sold separately · GPU up to 426 mm",
      max: 426,
      rad: 360,
      cool: 167,
      style: "o11",
      dual: true,
      price: 159,
      stock: 6,
    },
    {
      id: "y60",
      name: "HYTE Y60",
      spec: "Dual chamber · panoramic 3-piece glass · vertical GPU riser · 3 × 120 mm fans · GPU up to 375 mm",
      max: 375,
      rad: 360,
      cool: 160,
      style: "y60",
      dual: true,
      vgpu: true,
      price: 199,
      stock: 4,
    },
    {
      id: "h9",
      name: "NZXT H9 Flow",
      spec: "Dual chamber · glass front and side · 4 × F120Q fans · GPU up to 435 mm",
      max: 435,
      rad: 360,
      cool: 165,
      style: "h9",
      dual: true,
      price: 159,
      stock: 5,
    },
  ],
};
// The optional "RGB fan upgrade" the customer can add to a build in the builder.
const KIT = {
  name: "RGB fan upgrade",
  price: 69,
  spec: "Fills every free fan mount with ARGB fans, synced to your lighting colour",
};
// ORDER = the category keys, in the order the builder shows them.
const ORDER = ["cpu", "board", "cooler", "ram", "gpu", "ssd", "psu", "case"];
// LABEL = singular name of each category (for tags and the shop filter)
const LABEL = {
  cpu: "CPU",
  board: "Motherboard",
  cooler: "Cooler",
  ram: "Memory",
  gpu: "Graphics",
  ssd: "Storage",
  psu: "Power",
  case: "Case",
};
// PLUR = plural name of each category (for headings and the admin order form)
const PLUR = {
  cpu: "Processors",
  board: "Motherboards",
  cooler: "Coolers",
  ram: "Memory",
  gpu: "Graphics cards",
  ssd: "Storage",
  psu: "Power supplies",
  case: "Cases",
};
// Write the category key into every product (o.k = "cpu" ...) so a product always knows its category.
ORDER.forEach((k) =>
  P[k].forEach((o) => {
    o.k = k;
  }),
);
// "acc" = Accessories: a category used only for products the admin adds himself.
LABEL.acc = "Accessories";
PLUR.acc = "Accessories";
/*
 * ITEMS = one flat list of every product (all categories together).
 * byId("g4090") -> finds any product by its id.
 */
const ITEMS = ORDER.flatMap((k) => P[k]),
  byId = (id) => ITEMS.find((o) => o.id === id);
/*
 * CUSTOM = products the admin added (only used when the site runs WITHOUT the PHP server;
 * with XAMPP they come from the MySQL "products" table instead - see api.js).
 */
let CUSTOM = [];
try {
  CUSTOM = JSON.parse(localStorage.getItem("riglab-custom") || "[]");
} catch (e) {}
CUSTOM.forEach((o) => ITEMS.push(o));
// saveCustom(): remembers the admin-added products in the browser. Returns false if the browser storage is full.
const saveCustom = () => {
  try {
    localStorage.setItem("riglab-custom", JSON.stringify(ITEMS.filter((o) => o.custom)));
    return true;
  } catch (e) {
    return false;
  }
};
// BUILDS = the 4 ready-made PCs shown on the home page. parts = the id chosen for each category.
const BUILDS = [
  {
    name: "Starter 1080p",
    tag: "Smooth esports and school work",
    parts: {
      cpu: "i5",
      board: "b760",
      cooler: "ak400",
      ram: "lpx16",
      gpu: "g4060",
      ssd: "s980",
      psu: "cx550",
      case: "c4000d",
    },
  },
  {
    name: "Balanced 1440p",
    tag: "The sweet spot for most gamers",
    parts: {
      cpu: "r5",
      board: "b650",
      cooler: "pa120",
      ram: "z5",
      gpu: "g4070s",
      ssd: "s990",
      psu: "rm750e",
      case: "h5",
    },
  },
  {
    name: "Creator workstation",
    tag: "Video editing and 3D renders, water cooled",
    parts: {
      cpu: "i7",
      board: "z790",
      cooler: "h100i",
      ram: "vrgb64",
      gpu: "g7800",
      ssd: "s990",
      psu: "rm750e",
      case: "l216",
    },
  },
  {
    name: "Flagship 4K",
    tag: "No compromises, panoramic glass",
    parts: {
      cpu: "r7",
      board: "x670",
      cooler: "kraken",
      ram: "vrgb64",
      gpu: "g4090",
      ssd: "sn850",
      psu: "rm1000x",
      case: "o11",
      kit: true,
    },
  },
];
// PAY = the payment methods shown at checkout. "card" opens the Visa/Mastercard steps (payment.js).
const PAY = [
  { id: "card", name: "Visa / Mastercard", note: "Pay now online. Secured with 3-D Secure." },
  { id: "cod", name: "Cash on delivery", note: "Pay the driver in cash when the order arrives." },
  { id: "pos", name: "Card on delivery", note: "The driver brings a card machine." },
  { id: "whish", name: "Whish Money", note: "We send a payment request to your Whish number." },
  { id: "omt", name: "OMT", note: "Pay at any OMT branch using your order number." },
  {
    id: "bank",
    name: "Bank transfer",
    note: "Transfer details arrive by SMS; we ship once it clears.",
  },
];
// payName("omt") -> "OMT"
const payName = (id) => (PAY.find((p) => p.id === id) || PAY[0]).name;
/*
 * COLORS = case colours in the builder: [key, name shown, colour for the 3D model, colour for the CSS swatch].
 * The 3D colour is a bit darker for white/sand because the 3D lights make them look brighter.
 */
const COLORS = [
  ["black", "Black", 0x1c1e22, "#1c1e22"],
  ["white", "White", 0x9ea2a9, "#e6e7ea"],
  ["gun", "Gunmetal", 0x4a4f57, "#4a4f57"],
  ["sand", "Sand", 0xa89a83, "#c9bba3"],
  ["red", "Racing red", 0x9b1c1c, "#9b1c1c"],
];
// RGBS = the RGB lighting colours: [key, colour for 3D, colour for CSS]
const RGBS = [
  ["blue", 0x3b82ff, "#3b82ff"],
  ["orange", 0xff4d1a, "#ff4d1a"],
  ["cyan", 0x22d3ee, "#22d3ee"],
  ["violet", 0x8b5cf6, "#8b5cf6"],
  ["green", 0x22c55e, "#22c55e"],
  ["pink", 0xf43f5e, "#f43f5e"],
  ["white", 0xf5f5f5, "#f5f5f5"],
  // rainbow = the colour keeps cycling through every hue (scene3d.js changes it every frame)
  ["rainbow", 0xff3cac, "conic-gradient(#ff3b3b, #ffd23b, #3bff6e, #3bd8ff, #7a3bff, #ff3bd5, #ff3b3b)"],
];
// QUOTES = the quotes that rotate on the home page and the sign-in page
const QUOTES = [
  ["Talk is cheap. Show me the code.", "Linus Torvalds"],
  ["Simplicity is prerequisite for reliability.", "Edsger W. Dijkstra"],
  ["The best way to predict the future is to invent it.", "Alan Kay"],
  ["Any sufficiently advanced technology is indistinguishable from magic.", "Arthur C. Clarke"],
  ["Every great rig starts with one part.", "RigLab"],
];
// find("gpu", "g4090") -> the product object, searching one category only
const find = (k, id) => P[k].find((o) => o.id === id);
// total(build) -> price of a whole build = sum of its 8 parts (+ the fan kit if chosen)
const total = (b) => ORDER.reduce((s, k) => s + find(k, b[k]).price, 0) + (b.kit ? KIT.price : 0);
/*
 * checks(build) -> the list of compatibility checks shown in the builder.
 * Each check is { s: status, t: text }. s is "ok" (green), "warn" (orange) or "bad" (red).
 * A build with any "bad" check cannot be added to the cart.
 */
function checks(b) {
  const g = (k) => find(k, b[k]),
    cpu = g("cpu"),
    bd = g("board"),
    cl = g("cooler"),
    ram = g("ram"),
    gpu = g("gpu"),
    psu = g("psu"),
    cs = g("case");
  /*
   * est = estimated power draw: CPU watts + graphics card watts + 80 W for everything else.
   * A good power supply should have 25 % spare ("headroom"): watts >= est x 1.25 -> ok,
   * watts >= est -> warn (works but tight), less -> bad.
   */
  const est = cpu.w + gpu.w + 80,
    ps = psu.watts >= est * 1.25 ? "ok" : psu.watts >= est ? "warn" : "bad";
  return [
    {
      // 1. the CPU must fit the motherboard socket
      s: cpu.socket === bd.socket ? "ok" : "bad",
      t:
        cpu.socket === bd.socket
          ? `CPU and board both use ${cpu.socket}`
          : `${cpu.name} needs an ${cpu.socket} board`,
    },
    {
      // 2. the memory type (DDR4/DDR5) must match the motherboard
      s: ram.mem === bd.mem ? "ok" : "bad",
      t:
        ram.mem === bd.mem
          ? `${ram.mem} memory matches the board`
          : `Board takes ${bd.mem}, this memory is ${ram.mem}`,
    },
    {
      // 3. the cooler must handle the CPU heat
      s: cl.cap >= cpu.w ? "ok" : "bad",
      t:
        cl.cap >= cpu.w
          ? `Cooler handles the CPU's ${cpu.w} W`
          : `Cooler is rated ${cl.cap} W, CPU needs ${cpu.w} W`,
    },
    // 4. water cooler: the radiator must fit the case; air cooler: it must not be taller than the case allows
    cl.type === "aio"
      ? {
          s: cl.rad <= cs.rad ? "ok" : "bad",
          t:
            cl.rad <= cs.rad
              ? `${cl.rad} mm radiator fits (case takes ${cs.rad} mm)`
              : `${cl.rad} mm radiator is too big for this case`,
        }
      : {
          s: cl.h <= cs.cool ? "ok" : "bad",
          t:
            cl.h <= cs.cool
              ? `${cl.h} mm cooler fits (case clearance ${cs.cool} mm)`
              : `${cl.h} mm cooler is taller than the case allows (${cs.cool} mm)`,
        },
    {
      // 5. two sticks = dual channel (faster). One stick only gives a warning, not an error.
      s: ram.sticks > 1 ? "ok" : "warn",
      t:
        ram.sticks > 1
          ? `${ram.gb} GB in dual channel`
          : `Single ${ram.gb} GB stick runs in single channel, fine for light use`,
    },
    {
      // 6. the graphics card must not be longer than the case allows
      s: gpu.len <= cs.max ? "ok" : "bad",
      t:
        gpu.len <= cs.max
          ? `${gpu.len} mm card fits (case takes ${cs.max} mm)`
          : `${gpu.len} mm card is too long for this case (${cs.max} mm)`,
    },
    {
      // 7. the power supply must be strong enough (see est above)
      s: ps,
      t:
        `About ${est} W draw on a ${psu.watts} W supply` +
        (ps === "ok" ? "" : ps === "warn" ? ", little headroom" : ", too weak"),
    },
  ];
}
// valid(build) -> true when no check is red
const valid = (b) => checks(b).every((c) => c.s !== "bad");
