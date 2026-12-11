// VALKRYM — 70-building.js
// Hybrid building: snapping structure pieces (foundations / walls / roofs) + freely placed pieces (palisades, stations,
// fires, chest, bed) + the karve shipyard. Owns the pool of 6 fire PointLights, flame / ember / smoke effects, structure
// collision and floor heights.
// TAG for private top-level helpers: BLD_

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────────────────────────────────────────────────────
const BLD_CELL = 4;                      // foundation edge (m)
const BLD_HALF = 2;
const BLD_DECK_T = 0.4;                  // deck thickness (planks + log frame)
const BLD_WALL_H = 3;                    // wall height
const BLD_ROOF_RISE = 2.8;               // 4 m × tan(35°)
const BLD_ROOF_ANG = Math.atan2(BLD_ROOF_RISE, BLD_CELL);
const BLD_REACH = 9;                     // ghost follows the aim point up to this distance from the player
const BLD_SNAP = 2.5;                    // max distance aim point → snap point (edge midpoint)
const BLD_ROOF_SNAP = 3.0;               // max distance aim point → cell centre for roofs
const BLD_STEP = 0.6;                    // normal step height onto a deck
const BLD_ASSIST = 1.3;                  // generous step height: decks up to this high are climbed in small increments
const BLD_ASSIST_INC = 0.38;
const BLD_MAX_POST = 3.0;                // a deck may float this high above the lowest terrain point under it
const BLD_FOUND_LIFT = 0.5;              // a free (first) deck sits this high above the highest terrain point under it (< BLD_STEP)
const BLD_GROUND_GAP = 0.03;             // terrain has to stay this far below the planks of a snapped deck
const BLD_CYCLE_CD = 0.1;                // min. time between two piece changes by single wheel notches
const BLD_CYCLE_CD_STREAM = 0.24;        // … while wheel events arrive without a pause (trackpad swipe, free-spinning wheel)
const BLD_ROT = Math.PI / 8;             // 22.5°
const BLD_TAU = Math.PI * 2;
const BLD_HPI = Math.PI / 2;
const BLD_HASH = 8;                      // spatial hash cell (m)
const BLD_HASH_MARGIN = 3.4;
const BLD_LIGHTS = 6;
const BLD_STATIC_MAX = 16;               // village fires taken from G.world.village.fires (the contract promises ≤ 10)
const BLD_BODY_H = 1.85;                 // height of a walking body for vertical collision tests
// cutaway view (roofs hidden, walls shown knee-high while the player is inside one of his buildings)
const BLD_CUT_H = 0.45;                  // visual wall height while cut (m above the deck)
const BLD_CUT_T = 0.35;                  // duration of the fold down / back up (s)
const BLD_CUT_LEAVE = 0.4;               // grace time outside the building before the view closes again (door threshold)
const BLD_CUT_OUT = 2;                   // … but at once when the player is farther than this from the building
const BLD_CUT_NEAR = 15;                 // V outside: opens the nearest own building within this distance
const BLD_CUT_FAR = 30;                  // … until V again or the player is farther away than this
const BLD_CUT_S = BLD_CUT_H / BLD_WALL_H; // wall height factor of a cut wall
const BLD_CUT_ROOF_T = 0.22;             // a roof settles back onto the rising walls in this time (s) …
const BLD_CUT_ROOF_LIFT = 0.6;           // … dropping from this far above its place (m) …
const BLD_CUT_ROOF_K = 0.3;              // … starting when the walls are this close to full height (fold progress k)
const BLD_CUT_ARM_PAD = 0.35;            // clearance of the camera arm when testing whether a building would block it
const BLD_CUT_KNEE_PAD = 0.15;           // camera clearance above a cut knee wall (view raycast; the lens near plane is 0.25 m)
// v4 (CONTRACT §21.5 / §21.10)
const BLD_REFUND = 0.8;                  // share of the building cost handed back on demolish (floored per item)
const BLD_ALTAR_RANGE = 60;              // rune altars animate within this distance of the player
const BLD_ALTAR_NEAR = 12;               // … and glow brighter ("near") within this distance
const BLD_ALTAR_FLARE_R = 3;             // a 'ritualDone' within this distance of an altar makes it flare …
const BLD_ALTAR_FLARE_T = 3;             // … decaying over this many seconds
const BLD_HL_RED = 0xff4a3a;             // demolish highlight: outline / fill colours
const BLD_HL_FILL = 0xff3a2a;
const BLD_HL_FILL_OP = 0.31;            // fill opacity pulses 0.24–0.38 (0.12–0.22 was barely visible on dark wood in daylight)
const BLD_HL_FILL_PULSE = 0.07;
const BLD_HL_BLOCK = 0xffb040;           // … amber when the aimed piece cannot be torn down right now

// Per-material texture tile size in metres (default 1.3)
const BLD_UV_TILE = { thatch: 1.7, stone: 0.9, rock: 1.1, hide: 1.1, fur: 0.9, leather: 0.8, iron: 0.6, ironDark: 0.6,
  rope: 0.35, ember: 0.7, cloth: 0.7, bark: 1.25 };

// Fire definitions (all positions piece-local). flames: [x, y, z, radius, height, colourIndex, spin] relative to `flame`.
const BLD_FIRE = {
  campfire: {
    flame: [0, 0.06, 0], light: [0, 0.8, 0], smoke: [0, 0.86, 0], spark: [0, 0.4, 0],
    intensity: 70, color: 0xff8a3a, dist: 30, decay: 1.55, warm: 8,
    flames: [[0.02, 0, 0.02, 0.2, 1.0, 0, 1.3], [0.17, 0, 0.08, 0.13, 0.66, 0, -2.1], [-0.15, 0, -0.1, 0.14, 0.74, 0, 2.6], [-0.05, 0, 0.17, 0.12, 0.56, 0, -1.7],
      [0.06, 0, -0.16, 0.12, 0.6, 0, 1.9], [0.03, 0.01, -0.02, 0.15, 0.7, 1, 2.2], [-0.02, 0.02, 0.03, 0.1, 0.45, 2, -3.4]],
    smokeRate: 7, smokeSize: 0.32, smokeGrow: 1.5, smokeAlpha: 0.3, smokeGrey: 0.42, smokeLife: 3.2, smokeUp: 1.1, smokeWarm: 0.7,
    sparkRate: 9, sparkR: 0.22, sparkUp: 1.9
  },
  torch_stand: {
    flame: [0, 2.06, 0], light: [0, 2.3, 0], smoke: [0, 2.48, 0], spark: [0, 2.26, 0],
    intensity: 27, color: 0xffb064, dist: 20, decay: 1.6, warm: 3.5,
    flames: [[0, 0, 0, 0.115, 0.44, 0, 2.2], [0, 0.01, 0, 0.065, 0.29, 2, -3.1]],
    smokeRate: 2.6, smokeSize: 0.12, smokeGrow: 0.5, smokeAlpha: 0.2, smokeGrey: 0.36, smokeLife: 1.6, smokeUp: 0.9, smokeWarm: 0.6,
    sparkRate: 1.6, sparkR: 0.05, sparkUp: 1.1
  },
  furnace: {
    flame: [0, 0.16, 0.96], light: [0, 0.62, 1.4], smoke: [0, 2.5, -0.27], spark: [0, 2.5, -0.27],
    intensity: 26, color: 0xff6a26, dist: 14, decay: 1.6, warm: 6,
    flames: [[0, 0, 0, 0.17, 0.4, 1, 2.4], [0.05, 0, 0.02, 0.09, 0.27, 2, -3]],
    smokeRate: 6, smokeSize: 0.3, smokeGrow: 1.7, smokeAlpha: 0.36, smokeGrey: 0.24, smokeLife: 4.2, smokeUp: 1.25, smokeWarm: 0.25,
    sparkRate: 1.2, sparkR: 0.08, sparkUp: 1.4
  }
};

// Per-piece placement / collision data. Local frame: +Z = front, origin on the ground (walls: bottom centre on the
// foundation edge; foundation: centre of the deck TOP; roof: cell centre at wall-top height, eave towards +Z).
// boxes: [cx, cz, hx, hz] local oriented boxes; circle: collision radius; ir: "interaction radius" (distance is
// measured to that circle); y0/y1: vertical extent relative to pos.y.
const BLD_DEFS = {
  foundation:  { kind: 'foundation', hx: 2, hz: 2, y0: -BLD_DECK_T, y1: 0, br: 2.9 },
  wall:        { kind: 'wall', hx: 2, hz: 0.12, y0: 0, y1: BLD_WALL_H, br: 2.1, boxes: [[0, 0, 2, 0.12]] },
  wall_window: { kind: 'wall', hx: 2, hz: 0.12, y0: 0, y1: BLD_WALL_H, br: 2.1, boxes: [[0, 0, 2, 0.12]] },
  doorframe:   { kind: 'wall', hx: 2, hz: 0.12, y0: 0, y1: BLD_WALL_H, br: 2.1, boxes: [[-1.325, 0, 0.675, 0.12], [1.325, 0, 0.675, 0.12]],
                 door: [0, 0, 0.65, 0.09], interact: 'door', ir: 0.45 },
  roof:        { kind: 'roof', hx: 2, hz: 2, y0: 0, y1: BLD_ROOF_RISE + 0.2, br: 2.9 },
  palisade:    { kind: 'free', hx: 2, hz: 0.27, y0: -0.6, y1: 3.2, br: 2.1, boxes: [[0, 0, 2, 0.27]], maxSlope: 1.0, solid: true },
  campfire:    { kind: 'free', hx: 0.66, hz: 0.66, y0: -0.4, y1: 0.7, br: 0.95, circle: 0.55, maxSlope: 0.55, solid: true,
                 interact: 'campfire', ir: 0.6, station: 'campfire', fire: 'campfire' },
  workbench:   { kind: 'free', hx: 1.16, hz: 0.6, y0: -0.4, y1: 1.05, br: 1.35, boxes: [[0, -0.04, 1.15, 0.56]], maxSlope: 0.5, solid: true,
                 interact: 'workbench', ir: 0.85, station: 'workbench' },
  furnace:     { kind: 'free', hx: 1.0, hz: 1.2, y0: -0.4, y1: 2.5, br: 1.6, circle: 0.98, maxSlope: 0.45, solid: true,
                 interact: 'furnace', ir: 1.0, station: 'furnace', fire: 'furnace' },
  torch_stand: { kind: 'free', hx: 0.24, hz: 0.24, y0: -0.4, y1: 2.1, br: 0.5, circle: 0.16, maxSlope: 0.8, solid: true,
                 interact: 'torch', ir: 0.2, fire: 'torch_stand' },
  chest:       { kind: 'free', hx: 0.62, hz: 0.37, y0: -0.4, y1: 0.85, br: 0.75, boxes: [[0, 0, 0.6, 0.34]], maxSlope: 0.5, solid: true,
                 interact: 'chest', ir: 0.5 },
  bed:         { kind: 'free', hx: 0.66, hz: 1.16, y0: -0.4, y1: 0.75, br: 1.35, boxes: [[0, 0, 0.62, 1.12]], maxSlope: 0.45, solid: true,
                 interact: 'bed', ir: 0.8 },
  rune_altar:  { kind: 'free', hx: 1.3, hz: 1.3, y0: -0.4, y1: 2.4, br: 1.85, circle: 1.15, maxSlope: 0.45, solid: true,
                 interact: 'altar', ir: 1.2 },
  karve:       { kind: 'ship', hx: 1.2, hz: 3.4, y0: -0.5, y1: 2, br: 3.6 }
};

const BLD_LABELS = {
  campfire: '[E] Lagerfeuer (Kochen)',
  workbench: '[E] Werkbank benutzen',
  furnace: '[E] Schmelzofen benutzen',
  chest: '[E] Vorratstruhe öffnen',
  bed: '[E] Schlafen / Spawnpunkt setzen',
  doorOpen: '[E] Tür öffnen',
  doorClose: '[E] Tür schließen',
  torchOn: '[E] Fackel entzünden',
  torchOff: '[E] Fackel löschen',
  altar: '[E] Runen-Opferaltar – Seelen-Ritual'
};

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Small helpers
// ─────────────────────────────────────────────────────────────────────────────────────────────
const BLD_E = new THREE.Euler(0, 0, 0, 'YXZ');
const BLD_M = new THREE.Matrix4();
const BLD_C = new THREE.Color();

// Shared, lazily built resources (geometries, cloned vertex-colour materials, flame materials, particle texture).
const BLD_S = { ready: false, geo: {}, mats: new Map(), flameGeo: null, flameMat: null, dotTex: null };

function BLD_trig(v) { const r = Math.round(v); return Math.abs(v - r) < 1e-9 ? r : v; }
function BLD_sin(a) { return BLD_trig(Math.sin(a)); }
function BLD_cos(a) { return BLD_trig(Math.cos(a)); }
function BLD_normAngle(a) {
  if (!Number.isFinite(a)) return 0;
  a = a % BLD_TAU;
  if (a < 0) a += BLD_TAU;
  if (BLD_TAU - a < 1e-9) a = 0;
  return a;
}
function BLD_num(v, def) { return typeof v === 'number' && v === v && v !== Infinity && v !== -Infinity ? v : def; }

// ── v6 (CONTRACT §23.3 / §23.16): instance-safe slot helpers (GEAR / Inventory.addSlot of core, guarded) ──
const BLD_REFUND_BAG_TXT = 'Ein Teil der Rückerstattung liegt im Beutebeutel.';
function BLD_hasInst(s) {
  if (!s) return false;
  if (typeof GEAR !== 'undefined' && GEAR && typeof GEAR.hasInst === 'function') return !!GEAR.hasInst(s);
  return (s.up | 0) > 0 || !!s.gem;
}
// a validated copy { id, count, up?, gem? } (GEAR.slotCopy) — fallback: plain { id, count }
function BLD_slotCopy(s, n) {
  if (!s || typeof s.id !== 'string') return null;
  const count = n === undefined ? s.count : n;
  if (typeof GEAR !== 'undefined' && GEAR && typeof GEAR.slotCopy === 'function') {
    try { return GEAR.slotCopy(s, count); } catch (e) { /* fall through */ }
  }
  return { id: s.id, count };
}
// saved slot data ({ id, count, up?, gem? } or [id, count]) → a slot-like object | null
function BLD_savedSlot(e) {
  if (!e) return null;
  if (Array.isArray(e)) {
    const n = Math.floor(BLD_num(e[1], 0));
    return typeof e[0] === 'string' && ITEMS[e[0]] && n > 0 ? { id: e[0], count: n } : null;
  }
  if (typeof e !== 'object' || typeof e.id !== 'string' || !ITEMS[e.id]) return null;
  const n = Math.floor(BLD_num(e.count, 0));
  if (!(n > 0)) return null;
  return BLD_slotCopy(e.up !== undefined || e.gem !== undefined ? { id: e.id, count: n, up: e.up, gem: e.gem } : { id: e.id, count: n }, n);
}
// adds slot s (instance data kept) to inv → leftover count
function BLD_addSlot(inv, s) {
  if (!inv || !s || !(s.count > 0)) return s ? Math.max(0, s.count | 0) : 0;
  let left = s.count;
  try {
    if (typeof inv.addSlot === 'function') left = inv.addSlot(s);
    else left = BLD_hasInst(s) ? inv.add(s.id, s.count, s) : inv.add(s.id, s.count);
  } catch (e) { left = s.count; }
  return BLD_num(left, s.count);
}
// what does not fit → a loot bag of 20-world (§23.12) → true when the world took it
function BLD_dropRefund(x, y, z, items) {
  if (!items || !items.length) return true;
  const w = G.world;
  if (!w || typeof w.dropBag !== 'function') return false;
  let bag = null;
  try { bag = w.dropBag(x, y, z, items); } catch (e) { bag = null; }
  return !!bag;
}
function BLD_round(v) { return Math.round(v * 10000) / 10000; }

function BLD_notify(text, kind) {
  const ui = G.ui;
  if (ui && typeof ui.notify === 'function') ui.notify(text, kind || 'info');
}

function BLD_key(x, z) {
  return (Math.floor(x / BLD_HASH) + 4096) * 8192 + (Math.floor(z / BLD_HASH) + 4096);
}

// 2D oriented-box overlap (separating axes). s/c = sin/cos of each box's yaw.
function BLD_obb(ax, az, ahx, ahz, as, ac, bx, bz, bhx, bhz, bs, bc) {
  const dx = bx - ax, dz = bz - az;
  // axes of A: X = (ac, -as), Z = (as, ac); axes of B likewise
  const xx = Math.abs(ac * bc + as * bs), xz = Math.abs(ac * bs - as * bc);     // |AX·BX|, |AX·BZ|
  // AZ·BX = as*bc - ac*bs → same magnitude as xz; AZ·BZ = as*bs + ac*bc → same magnitude as xx
  let d = Math.abs(dx * ac - dz * as);
  if (d > ahx + bhx * xx + bhz * xz) return false;
  d = Math.abs(dx * as + dz * ac);
  if (d > ahz + bhx * xz + bhz * xx) return false;
  d = Math.abs(dx * bc - dz * bs);
  if (d > bhx + ahx * xx + ahz * xz) return false;
  d = Math.abs(dx * bs + dz * bc);
  if (d > bhz + ahx * xz + ahz * xx) return false;
  return true;
}

// Pushes pos (xz) with radius r out of a piece-local box. Returns true if moved.
function BLD_pushBox(pos, r, p, cx, cz, hx, hz) {
  const s = p._s, c = p._c;
  const dx = pos.x - p.pos.x, dz = pos.z - p.pos.z;
  const lx = dx * c - dz * s - cx, lz = dx * s + dz * c - cz;
  const ox = Math.abs(lx) - hx, oz = Math.abs(lz) - hz;
  if (ox >= r || oz >= r) return false;
  let px = 0, pz = 0;
  if (ox <= 0 && oz <= 0) {
    if (ox > oz) px = (lx >= 0 ? 1 : -1) * (r - ox); else pz = (lz >= 0 ? 1 : -1) * (r - oz);
  } else if (ox > 0 && oz > 0) {
    const d = Math.sqrt(ox * ox + oz * oz);
    if (d >= r || d < 1e-9) return false;
    const k = (r - d) / d;
    px = (lx >= 0 ? 1 : -1) * ox * k; pz = (lz >= 0 ? 1 : -1) * oz * k;
  } else if (ox > 0) px = (lx >= 0 ? 1 : -1) * (r - ox);
  else pz = (lz >= 0 ? 1 : -1) * (r - oz);
  pos.x += px * c + pz * s;
  pos.z += -px * s + pz * c;
  return true;
}

// Ray (piece-local origin l*, unit direction a*) against a piece-local box [cx ± hx] × [y0, y1] × [cz ± hz] grown by
// `pad` on every side. Returns the entry distance (0 = the origin is inside the real box) or Infinity. An origin that
// only lies inside the padding is tested against the real box, so a ray can always leave a surface it starts next to.
function BLD_rayBox(lx, ly, lz, ax, ay, az, cx, cz, hx, hz, y0, y1, pad, maxT) {
  for (let e = pad > 0 ? pad : 0; ; e = 0) {
    let tn = -Infinity, tf = Infinity, o = lx - cx, h = hx + e, t1, t2;
    if (ax > -1e-9 && ax < 1e-9) { if (o < -h || o > h) return Infinity; }
    else { t1 = (-h - o) / ax; t2 = (h - o) / ax; if (t1 > t2) { const q = t1; t1 = t2; t2 = q; } tn = t1; tf = t2; }
    o = lz - cz; h = hz + e;
    if (az > -1e-9 && az < 1e-9) { if (o < -h || o > h) return Infinity; }
    else { t1 = (-h - o) / az; t2 = (h - o) / az; if (t1 > t2) { const q = t1; t1 = t2; t2 = q; } if (t1 > tn) tn = t1; if (t2 < tf) tf = t2; }
    if (ay > -1e-9 && ay < 1e-9) { if (ly < y0 - e || ly > y1 + e) return Infinity; }
    else { t1 = (y0 - e - ly) / ay; t2 = (y1 + e - ly) / ay; if (t1 > t2) { const q = t1; t1 = t2; t2 = q; } if (t1 > tn) tn = t1; if (t2 < tf) tf = t2; }
    if (tn > tf || tf < 0 || tn > maxT) return Infinity;
    if (tn >= 0) return tn;
    if (e === 0) return 0;
  }
}

// Vertex-colour clone of a shared material (never mutates the Mats originals).
function BLD_mat(name) {
  let m = BLD_S.mats.get(name);
  if (!m) {
    m = Mats.get(name).clone();
    m.vertexColors = true;
    m.name = 'bld:' + name;
    BLD_S.mats.set(name, m);
  }
  return m;
}

function BLD_paint(geo, tint, hex) {
  const n = geo.attributes.position.count, arr = new Float32Array(n * 3);
  BLD_C.set(hex === undefined ? 0xffffff : hex);
  const t = tint === undefined ? 1 : tint;
  const r = BLD_C.r * t, g = BLD_C.g * t, b = BLD_C.b * t;
  for (let i = 0; i < n; i++) { arr[i * 3] = r; arr[i * 3 + 1] = g; arr[i * 3 + 2] = b; }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
}

// Concatenates geometries (position / normal / uv / color, indexed or not) into one indexed BufferGeometry.
function BLD_merge(list) {
  let nv = 0, ni = 0;
  for (let k = 0; k < list.length; k++) {
    const g = list[k];
    nv += g.attributes.position.count;
    ni += g.index ? g.index.count : g.attributes.position.count;
  }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), col = new Float32Array(nv * 3);
  const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let vo = 0, io = 0;
  for (let k = 0; k < list.length; k++) {
    const g = list[k], a = g.attributes, n = a.position.count;
    pos.set(a.position.array.subarray(0, n * 3), vo * 3);
    if (a.normal) nor.set(a.normal.array.subarray(0, n * 3), vo * 3);
    if (a.uv) uv.set(a.uv.array.subarray(0, n * 2), vo * 2);
    if (a.color) col.set(a.color.array.subarray(0, n * 3), vo * 3); else col.fill(1, vo * 3, (vo + n) * 3);
    if (g.index) { const src = g.index.array, m = g.index.count; for (let i = 0; i < m; i++) idx[io++] = src[i] + vo; }
    else for (let i = 0; i < n; i++) idx[io++] = vo + i;
    vo += n;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

// Vertical plank with a sloped top (gable infill): spans z0..z1, bottom at y=0, top h0 (at z0) → h1 (at z1), thickness t along x.
function BLD_prism(z0, z1, h0, h1, t, tile) {
  const x0 = -t / 2, x1 = t / 2;
  const P = [], N = [], U = [];
  const quad = (ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, nx, ny, nz, ua, va, ub, vb, uc, vc, ud, vd) => {
    P.push(ax, ay, az, bx, by, bz, cx, cy, cz, ax, ay, az, cx, cy, cz, dx, dy, dz);
    for (let i = 0; i < 6; i++) N.push(nx, ny, nz);
    U.push(ua, va, ub, vb, uc, vc, ua, va, uc, vc, ud, vd);
  };
  const u0 = z0 / tile, u1 = z1 / tile;
  // +x side (counter-clockwise seen from +x)
  quad(x1, 0, z1, x1, 0, z0, x1, h0, z0, x1, h1, z1, 1, 0, 0, u1, 0, u0, 0, u0, h0 / tile, u1, h1 / tile);
  // -x side
  quad(x0, 0, z0, x0, 0, z1, x0, h1, z1, x0, h0, z0, -1, 0, 0, u0, 0, u1, 0, u1, h1 / tile, u0, h0 / tile);
  // sloped top
  const sl = Math.hypot(z1 - z0, h1 - h0) || 1, ny = (z1 - z0) / sl, nz = -(h1 - h0) / sl;
  quad(x0, h0, z0, x0, h1, z1, x1, h1, z1, x1, h0, z0, 0, ny, nz, 0, u0, 0, u1, t / tile, u1, t / tile, u0);
  // ends
  if (h0 > 1e-4) quad(x1, 0, z0, x0, 0, z0, x0, h0, z0, x1, h0, z0, 0, 0, -1, 0, 0, t / tile, 0, t / tile, h0 / tile, 0, h0 / tile);
  if (h1 > 1e-4) quad(x0, 0, z1, x1, 0, z1, x1, h1, z1, x0, h1, z1, 0, 0, 1, 0, 0, t / tile, 0, t / tile, h1 / tile, 0, h1 / tile);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(U), 2));
  return g;
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Geometry builder: collects transformed, vertex-tinted primitives per material name and merges them.
// Boxes always run their wood grain along the longest edge.
// ─────────────────────────────────────────────────────────────────────────────────────────────
class BLD_Builder {
  constructor(seed) {
    this.rng = new SeededRNG(seed);
    this.parts = {};
    this.order = [];
  }

  r(a, b) { return this.rng.range(a, b); }

  // tint jitter: mid ± spread
  t(spread = 0.13, mid = 0.92) { return mid + (this.rng.next() * 2 - 1) * spread; }

  geo(mat, g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, tint = 1, hex = 0xffffff) {
    BLD_E.set(rx, ry, rz, 'YXZ');
    BLD_M.makeRotationFromEuler(BLD_E).setPosition(x, y, z);
    g.applyMatrix4(BLD_M);
    if (!g.attributes.color) BLD_paint(g, tint, hex);
    let list = this.parts[mat];
    if (!list) { list = this.parts[mat] = []; this.order.push(mat); }
    list.push(g);
    return this;
  }

  box(mat, sx, sy, sz, x, y, z, rx = 0, ry = 0, rz = 0, tint = 1, hex = 0xffffff, sym = false) {
    const T = BLD_UV_TILE[mat] || 1.3;
    const ou = sym ? 0 : this.rng.next(), ov = sym ? 0 : this.rng.next();
    let g, bx, by, bz;
    if (sy >= sx && sy >= sz) { bx = sx; by = sy; bz = sz; g = new THREE.BoxGeometry(bx, by, bz); }
    else if (sx >= sz) { bx = sy; by = sx; bz = sz; g = new THREE.BoxGeometry(bx, by, bz); }
    else { bx = sx; by = sz; bz = sy; g = new THREE.BoxGeometry(bx, by, bz); }
    const uv = g.attributes.uv.array;
    for (let f = 0; f < 6; f++) {
      const su = (f < 2 ? bz : bx) / T, sv = (f === 2 || f === 3 ? bz : by) / T;
      for (let k = 0; k < 4; k++) { const i = (f * 4 + k) * 2; uv[i] = uv[i] * su + ou; uv[i + 1] = uv[i + 1] * sv + ov; }
    }
    if (!(sy >= sx && sy >= sz)) { if (sx >= sz) g.rotateZ(-BLD_HPI); else g.rotateX(BLD_HPI); }
    return this.geo(mat, g, x, y, z, rx, ry, rz, tint, hex);
  }

  // Cylinder / cone along local Y. opts: { open, urep, sym, cap (tint factor for the end caps) }
  cyl(mat, rT, rB, len, seg, x, y, z, rx = 0, ry = 0, rz = 0, tint = 1, hex = 0xffffff, opts = null) {
    const o = opts || {};
    const T = BLD_UV_TILE[mat] || 1.3;
    const g = new THREE.CylinderGeometry(rT, rB, len, seg, 1, !!o.open);
    const ur = o.urep || Math.max(1, Math.round(BLD_TAU * Math.max(rT, rB) / T)), vr = len / T;
    const ou = o.sym ? 0 : this.rng.next(), ov = o.sym ? 0 : this.rng.next();
    const uv = g.attributes.uv.array, side = (seg + 1) * 2, n = g.attributes.position.count;
    for (let i = 0; i < n; i++) {
      if (i < side) { uv[i * 2] = uv[i * 2] * ur + ou; uv[i * 2 + 1] = uv[i * 2 + 1] * vr + ov; }
      else { uv[i * 2] = 0.5 + (uv[i * 2] - 0.5) * 0.3; uv[i * 2 + 1] = 0.5 + (uv[i * 2 + 1] - 0.5) * 0.3; }
    }
    BLD_paint(g, tint, hex);
    const cap = o.cap !== undefined ? o.cap : (mat === 'bark' ? 1.7 : 1);
    if (cap !== 1) { const col = g.attributes.color.array; for (let i = side * 3; i < n * 3; i++) col[i] *= cap; }
    return this.geo(mat, g, x, y, z, rx, ry, rz, tint, hex);
  }

  // Round log between two points.
  log(mat, r, x0, y0, z0, x1, y1, z1, seg = 6, tint = 1, hex = 0xffffff, opts = null) {
    const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, L = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
    return this.cyl(mat, r, r, L, seg, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, Math.acos(clamp(dy / L, -1, 1)), Math.atan2(dx, dz), 0, tint, hex, opts);
  }

  // Squared timber (w × d cross-section) between two points.
  beam(mat, w, d, x0, y0, z0, x1, y1, z1, tint = 1, hex = 0xffffff) {
    const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, L = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
    return this.box(mat, w, L, d, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, Math.acos(clamp(dy / L, -1, 1)), Math.atan2(dx, dz), 0, tint, hex);
  }

  ico(mat, r, sx, sy, sz, x, y, z, rx = 0, ry = 0, rz = 0, tint = 1, hex = 0xffffff) {
    const g = new THREE.IcosahedronGeometry(r, 0);
    g.scale(sx, sy, sz);
    return this.geo(mat, g, x, y, z, rx, ry, rz, tint, hex);
  }

  build() {
    const out = [];
    for (let i = 0; i < this.order.length; i++) out.push({ mat: this.order[i], geo: BLD_merge(this.parts[this.order[i]]) });
    this.parts = {}; this.order = [];
    return out;
  }
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Piece geometry
// ─────────────────────────────────────────────────────────────────────────────────────────────
function BLD_geoFoundation() {
  const b = new BLD_Builder(7001);
  // deck: 13 planks running along X, slightly uneven
  const n = 13, w = BLD_CELL / n;
  for (let i = 0; i < n; i++) {
    const dy = b.r(0, 0.012);
    b.box('wood', 3.985, 0.1, w - 0.014, b.r(-0.004, 0.004), -0.05 - dy, -BLD_HALF + w * (i + 0.5), 0, 0, 0, b.t(0.14, 0.9));
  }
  // log frame under the deck
  for (let s = -1; s <= 1; s += 2) b.cyl('bark', 0.15, 0.15, 3.96, 7, 0, -0.25, s * 1.82, 0, 0, BLD_HPI, b.t(0.06, 0.92));
  const jx = [-1.82, -0.61, 0.61, 1.82];
  for (let i = 0; i < 4; i++) b.cyl('bark', 0.14, 0.14, 3.46, 7, jx[i], -0.26, 0, BLD_HPI, 0, 0, b.t(0.07, 0.86));
  // posts reaching (far) down into the ground: corners, edge centres, middle
  const L = BLD_MAX_POST + 0.6;
  for (let ix = -1; ix <= 1; ix++) {
    for (let iz = -1; iz <= 1; iz++) {
      const corner = ix !== 0 && iz !== 0, r = corner ? 0.18 : 0.13;
      if (!corner && (ix !== 0 || iz !== 0) && ix !== 0) continue;         // edge posts only on the ±Z edges + the centre
      b.cyl('bark', r, r * 1.12, L, 7, ix * 1.76, -0.14 - L / 2, iz * 1.76, 0, b.r(0, 3), 0, b.t(0.07, 0.84), 0xffffff, { open: true });
    }
  }
  return b.build();
}

function BLD_wallFrame(b, gap0, gap1) {
  // corner posts sit exactly on the foundation corners; they coincide with the neighbours' posts, therefore
  // they are rotation-symmetric (8 sides, UV repeats 4× around, no random offsets)
  for (let s = -1; s <= 1; s += 2) b.cyl('bark', 0.145, 0.16, 3.06, 8, s * 2, 1.53, 0, 0, 0, 0, 0.9, 0xffffff, { urep: 4, sym: true });
  b.box('wood', 3.7, 0.13, 0.2, 0, 2.955, 0, 0, 0, 0, 0.55);                      // top plate
  if (gap1 > gap0) {
    b.box('wood', gap0 + 1.85, 0.16, 0.2, (gap0 - 1.85) / 2, 0.08, 0, 0, 0, 0, 0.5);
    b.box('wood', 1.85 - gap1, 0.16, 0.2, (gap1 + 1.85) / 2, 0.08, 0, 0, 0, 0, 0.5);
  } else {
    b.box('wood', 3.7, 0.16, 0.2, 0, 0.08, 0, 0, 0, 0, 0.5);                       // sill
  }
}

function BLD_planksV(b, x0, x1, y0, y1, n) {
  const w = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    b.box('wood', w - 0.012, y1 - y0, b.r(0.07, 0.09), x0 + w * (i + 0.5), (y0 + y1) / 2, b.r(-0.006, 0.006), 0, 0, 0, b.t(0.15, 0.9));
  }
}

function BLD_rail(b, x0, x1, y, tint) {
  for (let s = -1; s <= 1; s += 2) b.box('wood', x1 - x0, 0.15, 0.055, (x0 + x1) / 2, y, s * 0.088, 0, 0, 0, tint * b.t(0.05, 1));
}

function BLD_geoWall() {
  const b = new BLD_Builder(7002);
  BLD_wallFrame(b, 0, 0);
  BLD_planksV(b, -1.86, 1.86, 0.02, 2.99, 12);
  BLD_rail(b, -1.86, 1.86, 0.58, 0.58);
  BLD_rail(b, -1.86, 1.86, 2.42, 0.58);
  b.beam('wood', 0.13, 0.05, -1.72, 0.66, -0.088, 1.72, 2.34, -0.088, 0.6);       // diagonal brace (inside)
  return b.build();
}

function BLD_geoWindow() {
  const b = new BLD_Builder(7003);
  BLD_wallFrame(b, 0, 0);
  BLD_planksV(b, -1.86, -0.62, 0.02, 2.99, 4);
  BLD_planksV(b, 0.62, 1.86, 0.02, 2.99, 4);
  BLD_planksV(b, -0.62, 0.62, 0.02, 1.15, 4);
  BLD_planksV(b, -0.62, 0.62, 2.2, 2.99, 4);
  BLD_rail(b, -1.86, 1.86, 0.58, 0.58);
  BLD_rail(b, -1.86, 1.86, 2.56, 0.58);
  // window frame + cross
  b.box('wood', 1.52, 0.07, 0.3, 0, 1.13, 0.03, 0, 0, 0, 0.62);
  b.box('wood', 1.46, 0.1, 0.2, 0, 2.25, 0, 0, 0, 0, 0.55);
  for (let s = -1; s <= 1; s += 2) b.box('wood', 0.1, 1.06, 0.2, s * 0.67, 1.69, 0, 0, 0, 0, 0.55);
  b.box('wood', 0.05, 1.04, 0.05, 0, 1.68, 0, 0, 0, 0, 0.5);
  b.box('wood', 1.24, 0.05, 0.05, 0, 1.7, 0, 0, 0, 0, 0.5);
  // shutters, swung open against the outside of the wall
  const ang = 112 * Math.PI / 180;
  for (let s = -1; s <= 1; s += 2) {
    const dirX = s * Math.abs(Math.cos(ang)), dirZ = Math.sin(ang);    // leaf direction from the hinge: outwards, away from the opening
    const ry = -Math.atan2(dirZ, dirX);
    const hx = s * 0.66, hz = 0.125;
    const nx = -s * dirZ, nz = s * dirX;                               // normal of the face that looks away from the wall
    for (let k = 0; k < 3; k++) {
      const dist = 0.01 + 0.193 * (k + 0.5);
      b.box('wood', 0.185, 1.0, 0.035, hx + dirX * dist, 1.69, hz + dirZ * dist, 0, ry, 0, b.t(0.12, 0.82));
    }
    for (let k = -1; k <= 1; k += 2) {
      b.box('wood', 0.56, 0.07, 0.03, hx + dirX * 0.3 + nx * 0.03, 1.69 + k * 0.32, hz + dirZ * 0.3 + nz * 0.03, 0, ry, 0, 0.52);
    }
  }
  return b.build();
}

function BLD_geoDoorframe() {
  const b = new BLD_Builder(7004);
  BLD_wallFrame(b, -0.78, 0.78);
  BLD_planksV(b, -1.86, -0.65, 0.02, 2.99, 4);
  BLD_planksV(b, 0.65, 1.86, 0.02, 2.99, 4);
  BLD_planksV(b, -0.65, 0.65, 2.2, 2.99, 4);
  BLD_rail(b, -1.86, -0.78, 0.58, 0.58);
  BLD_rail(b, 0.78, 1.86, 0.58, 0.58);
  BLD_rail(b, -1.86, 1.86, 2.6, 0.58);
  for (let s = -1; s <= 1; s += 2) b.box('wood', 0.13, 2.22, 0.24, s * 0.715, 1.11, 0, 0, 0, 0, 0.52);   // jambs
  b.box('wood', 1.62, 0.17, 0.26, 0, 2.285, 0, 0, 0, 0, 0.5);                                           // lintel
  b.box('wood', 1.3, 0.05, 0.22, 0, 0.025, 0, 0, 0, 0, 0.45);                                           // threshold
  return b.build();
}

// Door leaf: hinge axis at local x = 0, leaf extends towards +X; outside face = +Z.
function BLD_geoDoor() {
  const b = new BLD_Builder(7014);
  const w = 1.22 / 4;
  for (let i = 0; i < 4; i++) b.box('wood', w - 0.01, 2.14, 0.06, 0.02 + w * (i + 0.5), 1.1, 0, 0, 0, 0, b.t(0.12, 0.8));
  for (let k = 0; k < 2; k++) b.box('wood', 1.16, 0.13, 0.035, 0.63, 0.5 + k * 1.2, -0.045, 0, 0, 0, 0.55);
  b.beam('wood', 0.11, 0.035, 0.12, 0.6, -0.045, 1.14, 1.6, -0.045, 0.55);
  // iron strap hinges, ring handle, studs (dark metal tint)
  for (let k = 0; k < 2; k++) {
    b.box('wood', 0.62, 0.06, 0.02, 0.33, 0.5 + k * 1.2, 0.04, 0, 0, 0, 0.5, 0x4a4e58);
    b.box('wood', 0.07, 0.16, 0.03, 0.035, 0.5 + k * 1.2, 0.04, 0, 0, 0, 0.5, 0x4a4e58);
  }
  const ring = new THREE.TorusGeometry(0.07, 0.014, 5, 10);
  b.geo('wood', ring, 1.04, 1.1, 0.055, 0, 0, 0, 0.5, 0x5a5e68);
  b.box('wood', 0.07, 0.07, 0.03, 1.04, 1.18, 0.04, 0, 0, 0, 0.5, 0x4a4e58);
  const ring2 = new THREE.TorusGeometry(0.07, 0.014, 5, 10);
  b.geo('wood', ring2, 1.04, 1.1, -0.075, 0, 0, 0, 0.5, 0x5a5e68);
  return b.build();
}

function BLD_geoRoof() {
  const b = new BLD_Builder(7005);
  const A = BLD_ROOF_ANG, sa = Math.sin(A), ca = Math.cos(A);
  const L = Math.hypot(BLD_CELL, BLD_ROOF_RISE), over = 0.5;
  // point on the roof plane: s metres down the slope from the ridge, lifted n metres along the plane normal → [y, z]
  const py = (s, n) => BLD_ROOF_RISE - s * sa + n * ca;
  const pz = (s, n) => -BLD_HALF + s * ca + n * sa;
  // rafters with tails showing under the eave
  const rx = [-1.5, 0, 1.5];
  for (let i = 0; i < 3; i++) b.log('bark', 0.085, rx[i], py(0.02, -0.11), pz(0.02, -0.11), rx[i], py(L + over - 0.12, -0.11), pz(L + over - 0.12, -0.11), 6, b.t(0.05, 0.86));
  // purlins
  const ps = [0.75, 2.45, 4.15];
  for (let i = 0; i < 3; i++) b.box('wood', 3.98, 0.07, 0.11, 0, py(ps[i], -0.012), pz(ps[i], -0.012), A, 0, 0, 0.52);
  // dark underlay so that no daylight leaks between the thatch courses
  b.box('wood', 3.99, 0.03, L + over - 0.16, 0, py((L + over) / 2 - 0.02, 0.012), pz((L + over) / 2 - 0.02, 0.012), A, 0, 0, 0.42);
  // overlapping thatch courses, each made of ragged bundles
  const N = 7, expo = (L + over) / N, len = expo + 0.3, tilt = 0.07, cols = 6, w = BLD_CELL / cols;
  for (let i = 0; i < N; i++) {
    for (let k = 0; k < cols; k++) {
      const l = len + b.r(0, 0.12);
      const sMid = i * expo + l / 2 - 0.03;
      const lift = 0.07 + b.r(0, 0.014);
      b.box('thatch', w + 0.004, 0.1, l, -BLD_HALF + w * (k + 0.5), py(sMid, lift), pz(sMid, lift), A - tilt, 0, 0, b.t(0.13, 0.96));
    }
  }
  // ridge log (shifted to this side so that two opposing slopes do not share one surface)
  b.cyl('bark', 0.125, 0.125, 3.98, 7, 0, BLD_ROOF_RISE + 0.14, -1.9, 0, 0, BLD_HPI, 0.8);
  // lashings over the ridge
  for (let i = -1; i <= 1; i++) b.box('rope', 0.07, 0.035, 0.42, i * 1.3, py(0.2, 0.135), pz(0.2, 0.135), A, 0, 0, 0.9);
  return b.build();
}

// Gable infill for one side (centred on x = 0; placed at x = ±1.94): triangle under the slope.
function BLD_geoGable() {
  const b = new BLD_Builder(7015);
  const n = 13, w = BLD_CELL / n, k = BLD_ROOF_RISE / BLD_CELL;
  for (let i = 0; i < n; i++) {
    const z0 = -BLD_HALF + w * i + 0.006, z1 = -BLD_HALF + w * (i + 1) - 0.006;
    const h0 = Math.max(0, (BLD_HALF - z0) * k - 0.03), h1 = Math.max(0, (BLD_HALF - z1) * k - 0.03);
    const g = BLD_prism(z0, z1, h0, h1, b.r(0.06, 0.075), 1.3);
    b.geo('wood', g, b.r(-0.004, 0.004), 0, 0, 0, 0, 0, b.t(0.15, 0.88));
  }
  return b.build();
}

// Back panel closing the high side of a lone slope (centred on z = 0; placed at z = -1.94).
function BLD_geoRoofBack() {
  const b = new BLD_Builder(7016);
  BLD_planksV(b, -1.99, 1.99, 0, 2.7, 13);
  b.box('wood', 3.9, 0.13, 0.05, 0, 0.75, 0.07, 0, 0, 0, 0.56);
  b.box('wood', 3.9, 0.13, 0.05, 0, 2.05, 0.07, 0, 0, 0, 0.56);
  return b.build();
}

function BLD_geoPalisade() {
  const b = new BLD_Builder(7006);
  const n = 9, w = BLD_CELL / n;
  for (let i = 0; i < n; i++) {
    const x = -BLD_HALF + w * (i + 0.5), r = b.r(0.19, 0.225), h = b.r(2.45, 2.75), tip = b.r(0.36, 0.47);
    const lean = b.r(-0.02, 0.02), z = b.r(-0.03, 0.03), tint = b.t(0.13, 0.9);
    b.cyl('bark', r * 0.9, r, h + 1.3, 7, x, (h - 1.3) / 2, z, lean, b.r(0, 3), 0, tint, 0xffffff, { open: true });
    b.cyl('wood', 0, r * 0.9, tip, 7, x, h + tip / 2 - 0.005, z + lean * h * 0.5, lean, b.r(0, 3), 0, b.t(0.08, 1.12));
  }
  b.cyl('bark', 0.075, 0.075, 3.9, 6, 0, 1.5, -0.27, 0, 0, BLD_HPI, 0.8);                // backing rail
  // rope lashings: two bands front + back, cross wraps in every second gap
  const bands = [0.95, 2.1];
  for (let k = 0; k < 2; k++) {
    for (let s = -1; s <= 1; s += 2) b.box('rope', 3.98, 0.075, 0.05, 0, bands[k] + s * 0.012, s * 0.225, 0, 0, 0, b.t(0.06, 0.95));
    for (let i = 1; i < n; i += 2) {
      const x = -BLD_HALF + w * i;
      b.box('rope', 0.05, 0.34, 0.05, x, bands[k], 0.215, 0, 0, 0.5, 0.9);
      b.box('rope', 0.05, 0.34, 0.05, x, bands[k], 0.215, 0, 0, -0.5, 0.82);
    }
  }
  return b.build();
}

function BLD_geoCampfire() {
  const b = new BLD_Builder(7007);
  // ring of field stones
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * BLD_TAU + b.r(-0.1, 0.1), rad = 0.6 + b.r(-0.04, 0.04);
    b.ico('stone', b.r(0.14, 0.19), 1.25, 0.78, 1, Math.cos(a) * rad, 0.07, Math.sin(a) * rad, b.r(0, 3), b.r(0, 3), b.r(0, 3), b.t(0.16, 0.9));
  }
  b.cyl('stone', 0.5, 0.53, 0.04, 10, 0, 0.02, 0, 0, 0, 0, 0.2);                    // ash bed
  b.cyl('ember', 0.36, 0.4, 0.07, 9, 0, 0.055, 0, 0, 0, 0, 1);                      // glowing coals
  // charred logs leaning together
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * BLD_TAU + 0.3;
    b.log('bark', 0.06, Math.cos(a) * 0.45, 0.07, Math.sin(a) * 0.45, -Math.cos(a) * 0.07, 0.6, -Math.sin(a) * 0.07, 6, b.t(0.08, 0.42), 0xffffff, { cap: 1.2 });
  }
  b.log('bark', 0.055, -0.3, 0.1, 0.22, 0.32, 0.11, -0.12, 6, 0.36, 0xffffff, { cap: 1.2 });
  // roasting spit on two forked sticks
  for (let s = -1; s <= 1; s += 2) {
    b.log('wood', 0.034, s * 0.96, -0.1, 0, s * 0.94, 1.08, 0, 5, 0.6);
    b.log('wood', 0.024, s * 0.94, 1.02, 0, s * 0.94, 1.2, 0.09, 5, 0.6);
    b.log('wood', 0.024, s * 0.94, 1.02, 0, s * 0.94, 1.2, -0.09, 5, 0.6);
  }
  b.log('wood', 0.022, -1.1, 1.1, 0, 1.1, 1.1, 0, 5, 0.48);
  b.ico('wood', 0.11, 1.7, 1, 1, 0.08, 1.1, 0, 0.4, 0, 0, 0.9, 0xa8503a);            // a haunch of meat
  return b.build();
}

function BLD_geoWorkbench() {
  const b = new BLD_Builder(7008);
  // heavy top
  for (let i = 0; i < 3; i++) b.box('wood', 2.2 + b.r(-0.03, 0.03), 0.11, 0.3, 0, 0.865, -0.31 + i * 0.31, 0, 0, 0, b.t(0.1, 0.9));
  // legs, stretchers, shelf
  for (let sx = -1; sx <= 1; sx += 2) {
    for (let sz = -1; sz <= 1; sz += 2) b.box('wood', 0.17, 0.81, 0.17, sx * 0.93, 0.405, sz * 0.33, 0, 0, 0, 0.58);
    b.box('wood', 0.08, 0.11, 0.6, sx * 0.93, 0.3, 0, 0, 0, 0, 0.54);
  }
  for (let sz = -1; sz <= 1; sz += 2) b.box('wood', 1.78, 0.11, 0.08, 0, 0.3, sz * 0.33, 0, 0, 0, 0.54);
  b.box('wood', 1.8, 0.04, 0.6, 0, 0.375, 0, 0, 0, 0, 0.7);
  for (let i = 0; i < 4; i++) b.cyl('wood', 0.085, 0.085, 0.52, 6, -0.55 + i * 0.19, 0.48 + (i % 2) * 0.012, 0.02, BLD_HPI, 0, 0, b.t(0.1, 0.7), 0xffffff, { cap: 1.5 });
  b.cyl('wood', 0.085, 0.085, 0.52, 6, -0.36, 0.63, 0.02, BLD_HPI, 0, 0, 0.66, 0xffffff, { cap: 1.5 });
  // vise (front left)
  b.box('iron', 0.22, 0.07, 0.3, -0.76, 0.955, 0.36, 0, 0, 0, 0.8);
  b.box('iron', 0.26, 0.2, 0.06, -0.76, 1.06, 0.3, 0, 0, 0, 0.9);
  b.box('iron', 0.26, 0.2, 0.06, -0.76, 1.06, 0.45, 0, 0, 0, 0.9);
  b.cyl('iron', 0.026, 0.026, 0.4, 6, -0.76, 1.05, 0.5, BLD_HPI, 0, 0, 1);
  b.cyl('iron', 0.013, 0.013, 0.28, 5, -0.76, 1.05, 0.69, 0, 0, 0.5, 1);
  // hammer
  b.log('wood', 0.02, 0.18, 0.945, 0.2, 0.56, 0.945, 0.3, 5, 1.05);
  b.box('iron', 0.15, 0.075, 0.075, 0.58, 0.96, 0.305, 0, 1.31, 0, 0.75);
  // hand axe driven into the top
  b.log('wood', 0.022, 0.86, 0.94, -0.18, 0.66, 1.34, -0.3, 5, 0.9);
  b.box('iron', 0.03, 0.17, 0.2, 0.84, 0.99, -0.19, 0.3, 0.45, 0.45, 0.85);
  // draw knife + chisel + a board in progress
  b.box('iron', 0.34, 0.012, 0.05, -0.2, 0.93, 0.33, 0, 0.3, 0, 1);
  b.cyl('wood', 0.022, 0.022, 0.13, 5, -0.4, 0.94, 0.38, BLD_HPI, 0.3 + BLD_HPI, 0, 0.8);
  b.cyl('wood', 0.022, 0.022, 0.13, 5, -0.02, 0.94, 0.27, BLD_HPI, 0.3 + BLD_HPI, 0, 0.8);
  b.box('wood', 1.15, 0.04, 0.2, 0.15, 0.94, -0.16, 0, 0.12, 0, 1.15);
  b.box('wood', 0.5, 0.035, 0.12, -0.5, 0.94, -0.3, 0, -0.4, 0, 1.05);
  // drying frame with a stretched hide behind the bench
  for (let s = -1; s <= 1; s += 2) b.log('wood', 0.045, s * 0.82, -0.1, -0.52, s * 0.82, 2.32, -0.66, 6, 0.6);
  b.log('wood', 0.04, -0.95, 1.16, -0.59, 0.95, 1.16, -0.59, 6, 0.58);
  b.log('wood', 0.04, -0.95, 2.2, -0.652, 0.95, 2.2, -0.652, 6, 0.58);
  const sh = new THREE.Shape();
  const pts = [[-0.56, 0.42], [-0.3, 0.3], [0, 0.34], [0.3, 0.3], [0.56, 0.42], [0.47, 0.14], [0.5, -0.1], [0.58, -0.4], [0.3, -0.3], [0, -0.36], [-0.3, -0.3], [-0.58, -0.4], [-0.5, -0.1], [-0.47, 0.14]];
  sh.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) sh.lineTo(pts[i][0], pts[i][1]);
  sh.closePath();
  const tiltH = -0.06;
  b.geo('hide', new THREE.ShapeGeometry(sh), 0, 1.68, -0.618, tiltH, 0, 0, 1);
  b.geo('hide', new THREE.ShapeGeometry(sh), 0, 1.68, -0.622, -tiltH, Math.PI, 0, 0.8);
  // laces from the pelt's corners to the frame
  const lace = [[-0.56, 0.42, -0.82, 0.52], [0.56, 0.42, 0.82, 0.52], [-0.58, -0.4, -0.82, -0.5], [0.58, -0.4, 0.82, -0.5], [0, 0.34, 0, 0.52], [0, -0.36, 0, -0.52]];
  for (let i = 0; i < lace.length; i++) {
    const l = lace[i];
    b.log('hide', 0.009, l[0], 1.68 + l[1], -0.62 - l[1] * 0.06, l[2], 1.68 + l[3], -0.62 - l[3] * 0.06, 4, 0.7);
  }
  return b.build();
}

function BLD_geoFurnace() {
  const b = new BLD_Builder(7009);
  const clay = 0xcdb79c;
  // The kiln body sits behind the mouth: body centre at z = -0.12
  const cz = -0.12;
  b.cyl('stone', 0.8, 0.9, 1.12, 11, 0, 0.56, cz, 0, 0, 0, 0.78, clay);
  const dome = new THREE.SphereGeometry(0.82, 10, 5, 0, BLD_TAU, 0, BLD_HPI);
  dome.scale(1, 0.86, 1);
  b.geo('stone', dome, 0, 1.08, cz, 0, 0, 0, 0.82, clay);
  // masonry courses around the base (left open at the mouth)
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 11; i++) {
      const a = ((i + row * 0.5) / 11) * BLD_TAU;
      const front = Math.abs(angleDiff(a, 0));
      if (front < (row === 2 ? 0.2 : 0.62)) continue;
      const rr = 0.86 - row * 0.03;
      b.box('stone', 0.5, 0.35, 0.3, Math.sin(a) * rr, 0.18 + row * 0.36, cz + Math.cos(a) * rr, 0, a, 0, b.t(0.15, 0.9));
    }
  }
  for (let i = 0; i < 7; i++) {
    const a = b.r(0, BLD_TAU), up = b.r(0.15, 0.5);
    b.ico('stone', b.r(0.1, 0.15), 1.2, 0.8, 1, Math.sin(a) * 0.78 * Math.cos(up), 1.1 + Math.sin(up) * 0.62, cz + Math.cos(a) * 0.78 * Math.cos(up), b.r(0, 3), b.r(0, 3), 0, b.t(0.15, 0.88));
  }
  // chimney at the back of the dome
  const chz = -0.15 + cz;
  b.cyl('stone', 0.2, 0.28, 0.98, 8, 0, 2.0, chz, 0, 0, 0, 0.72, clay, { open: true });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * BLD_TAU;
    b.box('stone', 0.2, 0.13, 0.12, Math.sin(a) * 0.22, 2.46, chz + Math.cos(a) * 0.22, 0, a, 0, b.t(0.14, 0.85));
  }
  b.cyl('stone', 0.17, 0.17, 0.02, 8, 0, 2.45, chz, 0, 0, 0, 0.06);
  // mouth: arch of stones, dark recess, glowing coals
  for (let s = -1; s <= 1; s += 2) b.box('stone', 0.2, 0.44, 0.36, s * 0.4, 0.22, 0.86, 0, 0, 0, b.t(0.12, 0.88));
  for (let i = 0; i < 7; i++) {
    const t = (i / 6) * Math.PI;
    b.box('stone', 0.21, 0.2, 0.36, Math.cos(t) * 0.4, 0.44 + Math.sin(t) * 0.4, 0.86, 0, 0, t - BLD_HPI, b.t(0.14, 0.9));
  }
  b.box('stone', 0.74, 0.86, 0.3, 0, 0.43, 0.76, 0, 0, 0, 0.05);
  b.box('ember', 0.52, 0.5, 0.02, 0, 0.4, 0.918, 0, 0, 0, 1);
  b.cyl('ember', 0.25, 0.29, 0.1, 8, 0, 0.14, 0.96, 0, 0, 0, 1);
  b.box('stone', 1.1, 0.09, 0.5, 0, 0.045, 1.14, 0, 0, 0, 0.7);                      // hearth slab
  // bellows on the right
  b.box('wood', 0.34, 0.035, 0.6, 1.02, 0.5, 0.22, 0.1, 0.5, 0, 0.75);
  b.box('wood', 0.34, 0.035, 0.6, 1.02, 0.3, 0.22, -0.06, 0.5, 0, 0.7);
  b.box('leather', 0.3, 0.17, 0.46, 1.03, 0.4, 0.24, 0.02, 0.5, 0, 1);
  b.cyl('wood', 0.03, 0.045, 0.3, 5, 0.83, 0.38, -0.1, BLD_HPI, 0.5, 0, 0.5, 0x60646c);
  b.log('wood', 0.035, 1.02, -0.1, 0.1, 1.02, 0.28, 0.1, 5, 0.6);
  b.log('wood', 0.035, 1.22, -0.1, 0.42, 1.22, 0.28, 0.42, 5, 0.6);
  b.log('wood', 0.02, 1.2, 0.52, 0.5, 1.36, 0.62, 0.78, 5, 0.75);
  // fuel pile on the left
  for (let i = 0; i < 4; i++) b.cyl('wood', 0.07, 0.07, 0.5, 6, -1.0 - (i % 2) * 0.04, 0.07 + Math.floor(i / 2) * 0.13, 0.42 + (i % 2) * 0.16 - Math.floor(i / 2) * 0.03, 0, 0, BLD_HPI, b.t(0.1, 0.7), 0xffffff, { cap: 1.5 });
  return b.build();
}

function BLD_geoTorchStand() {
  const b = new BLD_Builder(7010);
  b.cyl('wood', 0.05, 0.066, 1.95, 6, 0, 0.87, 0, 0, 0, 0, 0.55);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * BLD_TAU + 0.4;
    b.log('wood', 0.036, Math.cos(a) * 0.46, -0.12, Math.sin(a) * 0.46, Math.cos(a) * 0.03, 0.66, Math.sin(a) * 0.03, 5, 0.5);
  }
  b.cyl('wood', 0.066, 0.066, 0.1, 6, 0, 0.62, 0, 0, 0, 0, 1.25, 0xdcc48e);                 // rope binding
  b.cyl('wood', 0.062, 0.062, 0.09, 6, 0, 1.52, 0, 0, 0, 0, 1.25, 0xdcc48e);
  b.cyl('wood', 0.115, 0.07, 0.17, 6, 0, 1.86, 0, 0, 0, 0, 0.55, 0x565a64, { open: true });  // iron cradle
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * BLD_TAU;
    b.log('wood', 0.012, Math.cos(a) * 0.1, 1.9, Math.sin(a) * 0.1, Math.cos(a) * 0.125, 2.08, Math.sin(a) * 0.125, 4, 0.5, 0x565a64);
  }
  b.cyl('wood', 0.09, 0.075, 0.27, 6, 0, 1.98, 0, 0, 0, 0, 0.22);                           // pitch-soaked head
  return b.build();
}

function BLD_geoChest() {
  const b = new BLD_Builder(7011);
  const W = 1.1, D = 0.6;
  b.box('wood', W - 0.02, 0.05, D - 0.02, 0, 0.065, 0, 0, 0, 0, 0.6);
  for (let i = 0; i < 3; i++) {
    for (let s = -1; s <= 1; s += 2) b.box('wood', W, 0.145, 0.05, 0, 0.115 + 0.15 * i + 0.0, s * (D / 2 - 0.025), 0, 0, 0, b.t(0.1, 0.78));
  }
  for (let s = -1; s <= 1; s += 2) {
    for (let i = 0; i < 3; i++) b.box('wood', 0.05, 0.145, D - 0.1, s * (W / 2 - 0.025), 0.115 + 0.15 * i, 0, 0, 0, 0, b.t(0.1, 0.74));
    for (let k = -1; k <= 1; k += 2) b.box('wood', 0.1, 0.05, 0.1, s * (W / 2 - 0.07), 0.02, k * (D / 2 - 0.07), 0, 0, 0, 0.5);
  }
  // iron bands, corner plates, lock, carrying rings
  const bx = [-0.38, 0, 0.38];
  for (let i = 0; i < 3; i++) {
    for (let s = -1; s <= 1; s += 2) b.box('iron', 0.075, 0.47, 0.014, bx[i], 0.275, s * (D / 2 + 0.005), 0, 0, 0, 0.8);
    b.box('iron', 0.075, 0.014, D + 0.02, bx[i], 0.036, 0, 0, 0, 0, 0.7);
  }
  for (let sx = -1; sx <= 1; sx += 2) {
    for (let sz = -1; sz <= 1; sz += 2) b.box('iron', 0.03, 0.47, 0.03, sx * (W / 2 - 0.005), 0.275, sz * (D / 2 - 0.005), 0, 0, 0, 0.75);
    const ring = new THREE.TorusGeometry(0.06, 0.012, 5, 10);
    b.geo('iron', ring, sx * (W / 2 + 0.012), 0.3, 0, 0, BLD_HPI, 0, 0.9);
  }
  b.box('iron', 0.15, 0.17, 0.02, 0, 0.4, D / 2 + 0.012, 0, 0, 0, 0.95);
  b.box('iron', 0.03, 0.05, 0.03, 0, 0.38, D / 2 + 0.03, 0, 0, 0, 0.5);
  return b.build();
}

// Chest lid, relative to its hinge line (back top edge of the chest body): body top at y = 0, front at z = +0.6.
function BLD_geoChestLid() {
  const b = new BLD_Builder(7017);
  const W = 1.1, R = 0.3;
  const arch = new THREE.CylinderGeometry(R, R, W, 9, 1, false, 0, Math.PI);
  const uv = arch.attributes.uv.array;
  for (let i = 0; i < 20; i++) { uv[i * 2] *= 0.8; uv[i * 2 + 1] *= 0.85; }
  arch.rotateZ(BLD_HPI);
  b.geo('wood', arch, 0, 0.015, R, 0, 0, 0, 0.8);
  b.box('wood', W - 0.03, 0.03, 2 * R - 0.03, 0, 0.015, R, 0, 0, 0, 0.5);
  const bx = [-0.38, 0, 0.38];
  for (let i = 0; i < 3; i++) {
    const band = new THREE.CylinderGeometry(R + 0.008, R + 0.008, 0.075, 9, 1, true, 0, Math.PI);
    band.rotateZ(BLD_HPI);
    b.geo('iron', band, bx[i], 0.015, R, 0, 0, 0, 0.8);
  }
  b.box('iron', 0.1, 0.13, 0.02, 0, 0.0, 2 * R + 0.012, 0, 0, 0, 0.9);              // hasp
  return b.build();
}

function BLD_geoBed() {
  const b = new BLD_Builder(7012);
  // posts (head = -Z, taller, with carved tips)
  for (let s = -1; s <= 1; s += 2) {
    b.box('wood', 0.13, 1.18, 0.13, s * 0.56, 0.59, -1.05, 0, 0, 0, 0.55);
    b.cyl('wood', 0, 0.085, 0.17, 4, s * 0.56, 1.265, -1.05, 0, Math.PI / 4, 0, 0.6);
    b.box('wood', 0.13, 0.7, 0.13, s * 0.56, 0.35, 1.05, 0, 0, 0, 0.55);
    b.cyl('wood', 0, 0.085, 0.13, 4, s * 0.56, 0.765, 1.05, 0, Math.PI / 4, 0, 0.6);
    b.box('wood', 0.07, 0.22, 2.0, s * 0.56, 0.4, 0, 0, 0, 0, 0.62);                 // side rails
  }
  for (let i = 0; i < 2; i++) b.box('wood', 1.02, 0.25, 0.05, 0, 0.6 + i * 0.27, -1.05, 0, 0, 0, b.t(0.08, 0.7));
  b.box('wood', 1.06, 0.1, 0.07, 0, 1.06, -1.05, 0, 0, 0, 0.5);
  b.box('wood', 1.02, 0.26, 0.05, 0, 0.47, 1.05, 0, 0, 0, 0.68);
  b.box('wood', 1.05, 0.05, 2.02, 0, 0.3, 0, 0, 0, 0, 0.6);                          // slats
  b.box('hide', 1.0, 0.17, 1.98, 0, 0.41, 0, 0, 0, 0, 1);                            // straw sack
  // fur blanket with draped sides + a second, greyer pelt thrown over the foot end
  b.box('fur', 1.1, 0.08, 1.3, 0, 0.53, 0.3, 0, 0, 0, 1.05);
  for (let s = -1; s <= 1; s += 2) b.box('fur', 0.05, 0.3, 1.24, s * 0.565, 0.41, 0.3, 0, 0, s * 0.07, 0.95);
  b.box('fur', 0.86, 0.07, 0.6, 0.06, 0.6, 0.68, 0, 0.22, 0, 1.25, 0xb8b4ae);
  b.box('fur', 1.12, 0.1, 0.14, 0, 0.545, -0.36, 0.25, 0, 0, 1.2);                   // rolled edge
  b.box('cloth', 0.74, 0.14, 0.36, 0, 0.56, -0.74, 0.06, 0, 0, 1.3);                 // pillow
  return b.build();
}

// Low-poly flame tongue: unit height, max radius 0.5, twisted, with a vertex-colour gradient (RGBA) from a bright
// base to a transparent tip. variant 0 = outer (deep orange), 1 = middle, 2 = core (yellow-white).
function BLD_geoFlame(variant) {
  const hs = [0, 0.06, 0.17, 0.36, 0.6, 0.82, 1], rs = [0.2, 0.42, 0.5, 0.38, 0.22, 0.09, 0];
  const grad = [
    [0xffa030, 0xff5a10, 0xb81c00, 0.8, 0.66],
    [0xffd060, 0xff9020, 0xff4a10, 0.9, 0.8],
    [0xfff6d0, 0xffe080, 0xffa030, 1, 0.9]
  ][variant];
  const seg = 7, rng = new SeededRNG(7100 + variant);
  const pos = [], col = [], idx = [];
  const c0 = new THREE.Color(grad[0]), c1 = new THREE.Color(grad[1]), c2 = new THREE.Color(grad[2]), c = new THREE.Color();
  for (let j = 0; j < hs.length; j++) {
    const t = hs[j], tw = t * 1.9, lean = t * t * 0.12;
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * BLD_TAU + tw, r = rs[j] * (1 + (rng.next() - 0.5) * 0.26);
      pos.push(Math.cos(a) * r + lean, t, Math.sin(a) * r);
      if (t < 0.4) c.copy(c0).lerp(c1, t / 0.4); else c.copy(c1).lerp(c2, (t - 0.4) / 0.6);
      const al = t < 0.4 ? grad[3] + (grad[4] - grad[3]) * (t / 0.4) : grad[4] * Math.pow(1 - (t - 0.4) / 0.6, 0.8);
      col.push(c.r, c.g, c.b, al);
    }
  }
  for (let j = 0; j < hs.length - 1; j++) {
    for (let i = 0; i < seg; i++) {
      const a = j * seg + i, b = j * seg + (i + 1) % seg, d = a + seg, e = b + seg;
      idx.push(a, d, b, b, d, e);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(col), 4));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

function BLD_initShared() {
  const S = BLD_S;
  if (S.ready) return;
  const g = S.geo;
  g.foundation = BLD_geoFoundation();
  g.wall = BLD_geoWall();
  g.wall_window = BLD_geoWindow();
  g.doorframe = BLD_geoDoorframe();
  g.door = BLD_geoDoor();
  g.roof = BLD_geoRoof();
  g.gable = BLD_geoGable();
  g.roofBack = BLD_geoRoofBack();
  g.palisade = BLD_geoPalisade();
  g.campfire = BLD_geoCampfire();
  g.workbench = BLD_geoWorkbench();
  g.furnace = BLD_geoFurnace();
  g.torch_stand = BLD_geoTorchStand();
  g.chest = BLD_geoChest();
  g.chestLid = BLD_geoChestLid();
  g.bed = BLD_geoBed();
  S.flameGeo = [BLD_geoFlame(0), BLD_geoFlame(1), BLD_geoFlame(2)];
  S.flameMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  S.dotTex = makeCanvasTexture(64, 64, (ctx, w, h) => {
    const gr = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.35, 'rgba(255,255,255,0.62)');
    gr.addColorStop(0.7, 'rgba(255,255,255,0.18)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, w, h);
  });
  S.dotTex.wrapS = S.dotTex.wrapT = THREE.ClampToEdgeWrapping;
  S.ready = true;
}

function BLD_addMeshes(parent, parts, shadow) {
  for (let i = 0; i < parts.length; i++) {
    const m = new THREE.Mesh(parts[i].geo, BLD_mat(parts[i].mat));
    m.castShadow = shadow && parts[i].mat !== 'rope' && parts[i].mat !== 'ember';   // thin lashings / coals: not worth a shadow draw
    m.receiveShadow = true;
    m.matrixAutoUpdate = false;
    parent.add(m);
  }
}

function BLD_addGhostMeshes(parent, parts, mat) {
  for (let i = 0; i < parts.length; i++) {
    const m = new THREE.Mesh(parts[i].geo, mat);
    m.renderOrder = 12;
    m.matrixAutoUpdate = false;
    parent.add(m);
  }
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Rune altar (CONTRACT §21.5). The look comes from Models.createRuneAltar({ variant: 'piece' }); the procedural stand-in
// below (same footprint ≈ 2.6 × 2.6 m, 2.4 m, same `update(dt, t, { flare, near })` interface) is only used when that
// factory is missing or fails, so a placed altar is never invisible.
// ─────────────────────────────────────────────────────────────────────────────────────────────
function BLD_geoAltar() {
  const b = new BLD_Builder(7020), P8 = Math.PI / 8;
  // two octagonal granite steps (the lower one reaches into the ground)
  b.cyl('rock', 1.2, 1.3, 0.62, 8, 0, -0.11, 0, 0, P8, 0, 0.74);
  b.cyl('rock', 0.96, 1.03, 0.2, 8, 0, 0.3, 0, 0, P8, 0, 0.86);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * BLD_TAU + P8;
    b.box('stone', 0.52, 0.1, 0.2, Math.sin(a) * 1.1, 0.24, Math.cos(a) * 1.1, 0, a, 0, b.t(0.12, 0.8));
  }
  // monolith at the back + its weathered cap
  b.box('rock', 0.64, 1.86, 0.3, 0, 1.33, -0.5, 0, 0, 0, 0.7);
  b.box('rock', 0.5, 0.12, 0.26, 0, 2.3, -0.5, 0, 0, 0.06, 0.62);
  b.ico('rock', 0.2, 1.3, 0.5, 0.7, 0.04, 2.36, -0.5, 0, 0.3, 0, 0.66);
  // offering slab on two blocks, ember bowl, a few coins
  for (let s = -1; s <= 1; s += 2) b.box('stone', 0.2, 0.1, 0.4, s * 0.38, 0.45, 0.38, 0, 0, 0, 0.7);
  b.box('stone', 1.1, 0.14, 0.56, 0, 0.57, 0.38, 0, 0, 0, 0.92);
  b.cyl('iron', 0.21, 0.13, 0.13, 8, 0, 0.705, 0.38, 0, 0, 0, 0.7, 0x6a6e76);
  b.cyl('ember', 0.17, 0.17, 0.03, 8, 0, 0.76, 0.38, 0, 0, 0, 1);
  for (let i = 0; i < 4; i++) b.cyl('iron', 0.045, 0.045, 0.012, 7, 0.32 + (i % 2) * 0.09, 0.647 + i * 0.004, 0.26 + i * 0.05, 0, 0, 0, 1.2, 0xd8b04a);
  // four rune posts on the upper step
  for (let sx = -1; sx <= 1; sx += 2) {
    for (let sz = -1; sz <= 1; sz += 2) b.cyl('stone', 0.065, 0.09, 0.84, 6, sx * 0.66, 0.82, sz * 0.66, 0, 0, 0, b.t(0.1, 0.78));
  }
  return b.build();
}

// Glowing parts (rune strokes, post caps): built with placeholder material keys 'runeBlue' / 'runeOrange'.
function BLD_geoAltarGlow() {
  const b = new BLD_Builder(7021);
  const fz = -0.5 + 0.15 + 0.008;                           // front face of the monolith
  const ys = [0.86, 1.3, 1.74, 2.1];
  for (let i = 0; i < ys.length; i++) {
    const y = ys[i], v = i % 2 ? -1 : 1;
    b.box('runeBlue', 0.034, 0.3, 0.012, 0, y, fz, 0, 0, 0, 1, 0xffffff, true);
    b.box('runeBlue', 0.03, 0.17, 0.012, v * 0.06, y + 0.06, fz, 0, 0, v * 0.62, 1, 0xffffff, true);
    b.box('runeBlue', 0.03, 0.17, 0.012, -v * 0.06, y - 0.06, fz, 0, 0, v * 0.62, 1, 0xffffff, true);
  }
  for (let sx = -1; sx <= 1; sx += 2) {
    for (let sz = -1; sz <= 1; sz += 2) b.ico('runeBlue', 0.075, 1, 1.4, 1, sx * 0.66, 1.29, sz * 0.66, 0, 0.4, 0);
  }
  const sz = 0.38 + 0.28 + 0.008;                           // front face of the offering slab
  for (let i = -1; i <= 1; i++) {
    b.box('runeOrange', 0.026, 0.1, 0.012, i * 0.3, 0.57, sz, 0, 0, 0, 1, 0xffffff, true);
    b.box('runeOrange', 0.022, 0.07, 0.012, i * 0.3 + 0.03, 0.59, sz, 0, 0, -0.7, 1, 0xffffff, true);
  }
  return b.build();
}

function BLD_fallbackAltar() {
  const S = BLD_S;
  if (!S.geo.rune_altar) { S.geo.rune_altar = BLD_geoAltar(); S.geo.rune_altarGlow = BLD_geoAltarGlow(); }
  const group = new THREE.Group();
  group.name = 'runeAltar:piece';
  BLD_addMeshes(group, S.geo.rune_altar, true);
  // per-instance glow materials (each altar pulses / flares on its own)
  const blue = new THREE.MeshBasicMaterial({ color: 0x6fc4ff, toneMapped: false });
  const orange = new THREE.MeshBasicMaterial({ color: 0xff8a3a, toneMapped: false });
  const cB = new THREE.Color(0x6fc4ff), cO = new THREE.Color(0xff8a3a);
  const glow = S.geo.rune_altarGlow;
  for (let i = 0; i < glow.length; i++) {
    const m = new THREE.Mesh(glow[i].geo, glow[i].mat === 'runeOrange' ? orange : blue);
    m.matrixAutoUpdate = false;
    group.add(m);
  }
  const fl = new THREE.Group();
  fl.position.set(0, 0.77, 0.38);
  const spec = BLD_FIRE.torch_stand.flames;
  for (let i = 0; i < spec.length; i++) {
    const sp = spec[i], m = new THREE.Mesh(S.flameGeo[sp[5]], S.flameMat);
    m.position.set(sp[0], sp[1], sp[2]);
    m.scale.set(sp[3] * 2.4, sp[4], sp[3] * 2.4);
    m.renderOrder = 13;
    fl.add(m);
  }
  group.add(fl);
  return {
    group, flames: fl, _bld: true,
    update(dt, t, o) {
      const flare = o && o.flare > 0 ? o.flare : 0, near = !!(o && o.near);
      let k = (0.6 + 0.4 * (0.5 + 0.5 * Math.sin(t * 2.1))) * (near ? 1 : 0.85) + flare * 1.5;
      if (k > 2.5) k = 2.5;
      blue.color.copy(cB).multiplyScalar(k);
      orange.color.copy(cO).multiplyScalar(k);
      const fy = (0.85 + 0.2 * Math.sin(t * 13.7) * Math.sin(t * 7.1 + 1)) * (1 + flare * 1.2), fw = 1 + flare * 0.6;
      fl.scale.set(fw, fy, fw);
      fl.rotation.y = t * 1.7;
    },
    dispose() { blue.dispose(); orange.dispose(); }
  };
}

// One altar look: Models first, the stand-in otherwise. Never throws.
function BLD_altarModel() {
  const M = typeof Models !== 'undefined' ? Models : null;
  if (M && typeof M.createRuneAltar === 'function') {
    let m = null;
    try { m = M.createRuneAltar({ variant: 'piece' }); }
    catch (err) { m = null; }
    if (m && m.group && m.group.isObject3D) return m;
  }
  return BLD_fallbackAltar();
}

// Releases what an altar piece owns itself (only the stand-in has per-instance materials; Models' geometry and
// materials are cached and shared → never disposed here).
function BLD_freeAltar(p) {
  const a = p._altar;
  p._altar = null;
  if (a && a._bld && typeof a.dispose === 'function') a.dispose();
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Particle pool (world-space point sprites with per-particle size + alpha): smoke (normal blending) and sparks (additive)
// ─────────────────────────────────────────────────────────────────────────────────────────────
class BLD_Particles {
  constructor(cap, additive) {
    this.cap = cap;
    this.additive = additive;
    this.next = 0;
    this.live = 0;
    this.pos = new Float32Array(cap * 3);
    this.col = new Float32Array(cap * 4);
    this.size = new Float32Array(cap);
    this.vel = new Float32Array(cap * 3);
    this.age = new Float32Array(cap);
    this.life = new Float32Array(cap);          // 0 = free
    this.s0 = new Float32Array(cap);
    this.s1 = new Float32Array(cap);
    this.base = new Float32Array(cap * 4);      // r, g, b, alpha
    this.warm = new Float32Array(cap);          // smoke only: how much the young puff is lit by the fire below
    const geo = new THREE.BufferGeometry();
    this.aPos = new THREE.BufferAttribute(this.pos, 3);
    this.aCol = new THREE.BufferAttribute(this.col, 4);
    this.aSize = new THREE.BufferAttribute(this.size, 1);
    this.aPos.setUsage(THREE.DynamicDrawUsage);
    this.aCol.setUsage(THREE.DynamicDrawUsage);
    this.aSize.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', this.aPos);
    geo.setAttribute('color', this.aCol);
    geo.setAttribute('aSize', this.aSize);
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    const mat = new THREE.PointsMaterial({
      size: 1, map: BLD_S.dotTex, transparent: true, depthWrite: false, vertexColors: true, sizeAttenuation: true,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, toneMapped: !additive
    });
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader = 'attribute float aSize;\n' + shader.vertexShader.replace('gl_PointSize = size;', 'gl_PointSize = size * aSize;');
    };
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = additive ? 15 : 14;
    this.points.name = additive ? 'bld:sparks' : 'bld:smoke';
    this.points.visible = false;
    this.dirty = false;
  }

  spawn(x, y, z, vx, vy, vz, life, s0, s1, r, g, b, a, warm) {
    const i = this.next;
    this.next = (i + 1) % this.cap;
    if (!(this.life[i] > 0)) this.live++;
    const i3 = i * 3, i4 = i * 4;
    this.pos[i3] = x; this.pos[i3 + 1] = y; this.pos[i3 + 2] = z;
    this.vel[i3] = vx; this.vel[i3 + 1] = vy; this.vel[i3 + 2] = vz;
    this.age[i] = 0; this.life[i] = life > 0.05 ? life : 0.05;
    this.s0[i] = s0; this.s1[i] = s1;
    this.base[i4] = r; this.base[i4 + 1] = g; this.base[i4 + 2] = b; this.base[i4 + 3] = a;
    this.warm[i] = warm || 0;
    this.size[i] = 0;
    this.col[i4 + 3] = 0;
    this.points.visible = true;
  }

  clear() {
    this.life.fill(0); this.size.fill(0);
    for (let i = 0; i < this.cap; i++) this.col[i * 4 + 3] = 0;
    this.live = 0;
    this.dirty = true;
  }

  // bright: day/night factor for smoke (1 = day), wind: drift acceleration
  update(dt, bright, windX, windZ) {
    if (this.live <= 0) {
      if (this.dirty) { this.aSize.needsUpdate = true; this.aCol.needsUpdate = true; this.dirty = false; }
      if (this.points.visible) this.points.visible = false;
      return;
    }
    const pos = this.pos, vel = this.vel, col = this.col, base = this.base, add = this.additive;
    const drag = Math.exp(-(add ? 0.9 : 0.55) * dt);
    for (let i = 0; i < this.cap; i++) {
      const life = this.life[i];
      if (!(life > 0)) continue;
      const age = this.age[i] + dt;
      const i3 = i * 3, i4 = i * 4;
      if (age >= life) {
        this.life[i] = 0; this.size[i] = 0; col[i4 + 3] = 0; this.live--;
        continue;
      }
      this.age[i] = age;
      const k = age / life;
      if (add) {
        // sparks: buoyant, jittery, cooling from yellow to dark red
        vel[i3] += Math.sin(age * 9 + i * 1.7) * 2.2 * dt + windX * dt;
        vel[i3 + 2] += Math.cos(age * 7.3 + i * 2.3) * 2.2 * dt + windZ * dt;
        vel[i3 + 1] -= 0.6 * dt;
        const cool = 1 - k;
        col[i4] = base[i4];
        col[i4 + 1] = base[i4 + 1] * (0.35 + 0.65 * cool);
        col[i4 + 2] = base[i4 + 2] * cool * cool;
        col[i4 + 3] = base[i4 + 3] * (k < 0.1 ? k * 10 : cool);
        this.size[i] = this.s0[i] + (this.s1[i] - this.s0[i]) * k;
      } else {
        vel[i3] += windX * dt; vel[i3 + 2] += windZ * dt;
        const e = 1 - (1 - k) * (1 - k);
        this.size[i] = this.s0[i] + (this.s1[i] - this.s0[i]) * e;
        const w = this.warm[i] * (k < 0.3 ? 1 - k / 0.3 : 0);
        const gr = bright * (1 - w);
        col[i4] = base[i4] * gr + w * 1.0;
        col[i4 + 1] = base[i4 + 1] * gr + w * 0.5;
        col[i4 + 2] = base[i4 + 2] * gr + w * 0.2;
        col[i4 + 3] = base[i4 + 3] * (k < 0.12 ? k / 0.12 : Math.pow(1 - k, 1.25));
      }
      vel[i3] *= drag; vel[i3 + 2] *= drag;
      if (!add) vel[i3 + 1] = vel[i3 + 1] * drag + (1 - drag) * 0.55;
      pos[i3] += vel[i3] * dt; pos[i3 + 1] += vel[i3 + 1] * dt; pos[i3 + 2] += vel[i3 + 2] * dt;
    }
    this.aPos.needsUpdate = true; this.aCol.needsUpdate = true; this.aSize.needsUpdate = true;
  }
}

function BLD_terrain(x, z) {
  const h = G.world.getHeight(x, z);
  return h === h ? h : 0;
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// BuildingSystem
// ─────────────────────────────────────────────────────────────────────────────────────────────
class BuildingSystem {
  constructor() {
    // public state (read by the UI)
    this.active = false;                 // build mode
    this.selected = null;                // piece id
    this.pieces = [];                    // placed pieces
    this.ghostValid = false;
    this.ghostReason = '';               // German reason while the ghost is red ('' when valid)
    this.aimed = null;                   // piece under the crosshair while in build mode (demolish target)
    this.rotStep = 0;                    // 22.5° steps for free pieces / the first foundation / the karve
    this.roofDir = 0;                    // 0..3: slope direction relative to the foundation frame
    this.wallFlip = false;               // walls: front faces the other way

    this._ready = false;
    this._uid = 1;
    this._time = 0;
    this._root = null;
    this._found = [];
    this._walls = [];
    this._roofs = [];
    this._fires = [];
    this._inters = [];
    this._stations = [];
    this._anims = [];                    // doors / lids currently moving or held open
    this._beds = [];
    this._hash = new Map();
    this._ghosts = {};
    this._ghost = null;
    this._ghostMat = null;
    this._ghostMatShip = null;           // double-sided twin (the hull strakes of the boat model are single sheets)
    this._ghostFresh = true;
    this._hl = null;                     // outline around the aimed piece
    this._hlFill = null;                 // translucent box around the aimed piece (v4, 'bld:aimedFill')
    this.aimedBlock = '';                // why the aimed piece cannot be torn down right now ('' = demolishable)
    this._aimedLast = null;              // aimedBlock is cached for this piece …
    this._aimedDirty = true;             // … until a piece is added / removed
    this._altars = [];                   // placed rune altars (animated within BLD_ALTAR_RANGE)
    this._altarOpt = { flare: 0, near: false };
    this._lights = [];
    this._slots = [];
    this._near = [];
    this._nearD = new Float64Array(BLD_LIGHTS);
    this._nearN = 0;
    this._lightTimer = 0;
    this._static = [];                   // village fires (CONTRACT §19.10): light / warmth sources without a piece
    this._staticN = 0;                   // … how many of them are in use
    this._staticSig = 0;                 // … signature of the world's list the records were built from
    this._smoke = null;
    this._sparks = null;
    this._pops = [];
    this._pl = { x: 0, y: 0, z: 0, rot: 0, valid: false, reason: '', snapped: false };
    this._aim = new THREE.Vector3();
    this._o = new THREE.Vector3();
    this._d = new THREE.Vector3(0, 0, 1);
    this._v = new THREE.Vector3();
    this._rayT0 = 0;                     // aim ray parameter just beyond the player (start of every aim search)
    this._cycleCd = 0;                   // time until the next piece change by wheel is accepted
    this._wheelGap = 1;                  // time since the last frame with wheel input
    this._tMin = 0;
    this._tMax = 0;
    this._inter = { dist: 0, label: '', action: null, piece: null };
    this._interAct = () => this._interact(this._inter.piece);
    this._stationSet = new Set();
    this._nodeBuf = [];
    this._stack = [];
    this._failT = -10;
    this._failMsg = '';
    this._promptOn = false;
    // cutaway view (see updateCutaway). Buildings = connected foundations + their walls / roofs, cached in _comps.
    this.cutawayAuto = true;             // automatic cutaway when the player walks into an own building (V still works when false)
    this._comps = [];
    this._compDirty = true;
    this._cutIn = null;                  // a foundation of the building the player is inside (with hysteresis) or null
    this._cutLeave = 0;                  // grace time left before "inside" ends
    this._cutFull = null;                // foundation key: V forced the full view of this building (until the player leaves it)
    this._cutOpen = null;                // foundation key: V opened this building from outside (until V again / > 30 m)
    this._cutHold = null;                // foundation key: the player left this cut building, but it stays open while it would
                                         // block the camera arm (no lens pop, no roof sweeping through the camera)
    this._cutRan = false;                // updateCutaway already ran in this simulation step
    this._cutState = { inside: false, active: false, hold: false, k: 0, pieces: 0 };
    this._armO = new THREE.Vector3();    // scratch: camera arm (see _cutArmBlocked)
    this._armD = new THREE.Vector3();
    for (let i = 0; i < BLD_LIGHTS; i++) this._near.push(null);
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // init
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  init() {
    if (this._ready) return;
    BLD_initShared();
    const root = this._root = new THREE.Group();
    root.name = 'building';
    G.scene.add(root);

    // ghost preview: one shared translucent material, one group per piece (sharing the piece geometries)
    this._ghostMat = new THREE.MeshBasicMaterial({ color: 0x5fe08a, transparent: true, opacity: 0.45, depthWrite: true, fog: false });
    this._ghostMatShip = new THREE.MeshBasicMaterial({ color: 0x5fe08a, transparent: true, opacity: 0.45, depthWrite: true, fog: false, side: THREE.DoubleSide });
    for (const id in BLD_DEFS) {
      if (BLD_DEFS[id].kind !== 'ship' && id !== 'rune_altar') this._ghosts[id] = this._makeGhost(id);   // karve / altar: lazily
    }

    // outline box + translucent fill for the demolish target (red; amber while it cannot be torn down)
    const box = new THREE.BoxGeometry(1, 1, 1);
    const edges = new THREE.EdgesGeometry(box);
    const hl = this._hl = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: BLD_HL_RED, transparent: true, opacity: 0.75, depthWrite: false, fog: false }));
    hl.name = 'bld:aimed';
    hl.visible = false;
    hl.renderOrder = 11;
    root.add(hl);
    const fill = this._hlFill = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: BLD_HL_FILL, transparent: true, opacity: BLD_HL_FILL_OP, depthWrite: false, fog: false }));
    fill.name = 'bld:aimedFill';
    fill.visible = false;
    fill.renderOrder = 11;
    fill.castShadow = false;
    fill.receiveShadow = false;
    root.add(fill);

    // a finished Seelen-Ritual makes the altar it was performed at flare up (CONTRACT §21.5)
    if (G.events && typeof G.events.on === 'function') G.events.on('ritualDone', (e) => this._onRitualDone(e));

    // the fixed pool of fire lights (never added/removed afterwards)
    for (let i = 0; i < BLD_LIGHTS; i++) {
      const L = new THREE.PointLight(0xff7a2e, 0, 24, 1.6);
      L.castShadow = false;
      L.position.set(0, -40, 0);
      G.scene.add(L);
      this._lights.push(L);
      this._slots.push({ piece: null, k: 0, keep: false });
    }

    this._smoke = new BLD_Particles(340, false);
    this._sparks = new BLD_Particles(200, true);
    root.add(this._smoke.points);
    root.add(this._sparks.points);
    this._syncStatic();
    this._ready = true;
  }

  _makeGhost(id) {
    const g = new THREE.Group(), mat = this._ghostMat;
    g.name = 'ghost:' + id;
    g.visible = false;
    BLD_addGhostMeshes(g, BLD_S.geo[id], mat);
    if (id === 'doorframe') {
      const d = new THREE.Group();
      d.position.set(-0.61, 0.03, 0);
      BLD_addGhostMeshes(d, BLD_S.geo.door, mat);
      g.add(d);
    } else if (id === 'chest') {
      const l = new THREE.Group();
      l.position.set(0, 0.49, -0.3);
      BLD_addGhostMeshes(l, BLD_S.geo.chestLid, mat);
      g.add(l);
    }
    this._root.add(g);
    return g;
  }

  // The rune altar ghost is one more altar instance whose meshes all use the ghost material (glow sprites / points /
  // lines hidden), built on first use.
  _makeAltarGhost() {
    const g = new THREE.Group(), mat = this._ghostMat;
    g.name = 'ghost:rune_altar';
    g.visible = false;
    const model = BLD_altarModel();
    model.group.traverse((o) => {
      if (o.isMesh) { o.material = mat; o.castShadow = false; o.receiveShadow = false; o.renderOrder = 12; }
      else if (o.isSprite || o.isPoints || o.isLine) o.visible = false;
    });
    if (model._bld && typeof model.dispose === 'function') model.dispose();   // its glow materials are not used by the ghost
    g.add(model.group);
    this._root.add(g);
    this._ghosts.rune_altar = g;
    return g;
  }

  // The karve ghost reuses the boat model (built lazily on first use).
  _ghostFor(id) {
    let g = this._ghosts[id];
    if (g) return g;
    if (id === 'rune_altar') return this._makeAltarGhost();
    const def = BLD_DEFS[id];
    if (!def || def.kind !== 'ship') return null;
    const mat = this._ghostMatShip;
    g = new THREE.Group();
    g.name = 'ghost:' + id;
    g.visible = false;
    let model = null;
    try { model = Models.createBoat(); }
    catch (err) { model = null; }
    if (model && model.group) {
      model.group.traverse((o) => {
        if (o.isMesh) { o.material = mat; o.castShadow = false; o.receiveShadow = false; o.renderOrder = 12; }
      });
      g.add(model.group);
    } else {
      const hull = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.9, 6.6), mat);
      hull.position.y = 0.25;
      hull.renderOrder = 12;
      g.add(hull);
    }
    this._root.add(g);
    this._ghosts[id] = g;
    return g;
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // piece records
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  _addPiece(id, x, y, z, rotY, data) {
    const def = BLD_DEFS[id], bp = BUILD_PIECES[id];
    if (!def || !bp || def.kind === 'ship' || !this._ready) return null;
    const rot = BLD_normAngle(rotY);
    const d = data || null;
    let uid = d && d.uid > 0 ? Math.floor(d.uid) : this._uid;
    if (uid >= this._uid) this._uid = uid + 1;
    const p = { uid, id, pos: { x, y, z }, rotY: rot, mesh: null, hp: BLD_num(d && d.hp, bp.hp || 100) };
    p._def = def;
    p._s = BLD_sin(rot);
    p._c = BLD_cos(rot);
    p._dead = false;
    p._keys = null;
    p._pop = -1;
    p._comp = null;                      // building (cutaway component) this piece belongs to
    if (def.kind === 'wall' || def.kind === 'roof') {
      p._cut = 0;                        // walls: cutaway progress 0 (full) … 1 (cut); roofs: 1 = hidden, else 0
      p._cs = 1;                         // walls: current visual height factor
      p._ry = 0;                         // roofs: lift while settling back onto the walls (m)
    }
    if (id === 'rune_altar') {
      p._altar = null;                   // the look (Models.createRuneAltar … .update), set by _buildMesh
      p._flare = 0;                      // 1 right after a Seelen-Ritual at this altar, decays over BLD_ALTAR_FLARE_T
    }
    if (id === 'chest') {
      p.inv = new Inventory(16, p);
      p._lid = null; p._lidT = 0; p._lidOpen = false; p._lidHold = 0;
    }
    if (id === 'doorframe') {
      p.open = !!(d && d.open);
      p._door = null;
      p._doorT = p.open ? 1 : 0;
      p._doorDir = d && d.dd === -1 ? -1 : 1;
    }
    if (def.fire) {
      p.lit = id === 'torch_stand' ? !(d && d.lit === false) : true;
      const f = BLD_FIRE[def.fire], s = p._s, c = p._c;
      p._fire = f;
      p._seed = (uid * 1.618) % 6.283;
      p._emS = 0; p._emP = 0;
      p._fl = null;
      p._lx = x + f.light[0] * c + f.light[2] * s; p._ly = y + f.light[1]; p._lz = z - f.light[0] * s + f.light[2] * c;
      p._sx = x + f.smoke[0] * c + f.smoke[2] * s; p._sy = y + f.smoke[1]; p._sz = z - f.smoke[0] * s + f.smoke[2] * c;
      p._px = x + f.spark[0] * c + f.spark[2] * s; p._py = y + f.spark[1]; p._pz = z - f.spark[0] * s + f.spark[2] * c;
    }
    this._buildMesh(p);
    this.pieces.push(p);
    switch (def.kind) {
      case 'foundation': this._found.push(p); break;
      case 'wall': this._walls.push(p); break;
      case 'roof': this._roofs.push(p); break;
      default: break;
    }
    if (def.fire) this._fires.push(p);
    if (def.interact) this._inters.push(p);
    if (def.station) this._stations.push(p);
    if (id === 'bed') this._beds.push({ x, z });
    if (p._altar !== undefined) this._altars.push(p);
    this._aimedDirty = true;
    if (def.kind !== 'roof') this._hashAdd(p);
    if (def.kind === 'foundation' || def.kind === 'wall' || def.kind === 'roof') this._compDirty = true;
    return p;
  }

  _buildMesh(p) {
    const id = p.id, g = new THREE.Group(), geo = BLD_S.geo;
    g.name = 'piece:' + id;
    if (id === 'rune_altar') {
      const alt = BLD_altarModel();
      g.add(alt.group);
      p._altar = alt;
    } else BLD_addMeshes(g, geo[id], true);
    if (id === 'doorframe') {
      const d = new THREE.Group();
      d.position.set(-0.61, 0.03, 0);
      BLD_addMeshes(d, geo.door, true);
      d.rotation.y = -p._doorDir * p._doorT * 1.75;
      g.add(d);
      p._door = d;
    } else if (id === 'chest') {
      const l = new THREE.Group();
      l.position.set(0, 0.49, -0.3);
      BLD_addMeshes(l, geo.chestLid, true);
      g.add(l);
      p._lid = l;
    } else if (id === 'roof') {
      // optional infill panels, shown depending on the neighbouring roofs (see _refreshRoofs)
      const mk = (parts, x, z) => {
        const m = new THREE.Mesh(parts[0].geo, BLD_mat(parts[0].mat));
        m.position.set(x, 0, z);
        m.updateMatrix();
        m.matrixAutoUpdate = false;
        m.castShadow = true; m.receiveShadow = true;
        g.add(m);
        return m;
      };
      p._gR = mk(geo.gable, 1.94, 0);
      p._gL = mk(geo.gable, -1.94, 0);
      p._gB = mk(geo.roofBack, 0, -1.94);
    }
    if (p._fire) {
      const f = p._fire, fl = new THREE.Group();
      fl.position.set(f.flame[0], f.flame[1], f.flame[2]);
      for (let i = 0; i < f.flames.length; i++) {
        const sp = f.flames[i];
        const m = new THREE.Mesh(BLD_S.flameGeo[sp[5]], BLD_S.flameMat);
        m.position.set(sp[0], sp[1], sp[2]);
        m.scale.set(sp[3] * 2, sp[4], sp[3] * 2);
        m.renderOrder = 13;
        fl.add(m);
      }
      fl.visible = !!p.lit;
      g.add(fl);
      p._fl = fl;
    }
    g.position.set(p.pos.x, p.pos.y, p.pos.z);
    g.rotation.y = p.rotY;
    g.updateMatrix();
    g.matrixAutoUpdate = false;          // static: only the placement "pop" touches the transform (see _updatePops)
    this._root.add(g);
    p.mesh = g;
  }

  _removePiece(p) {
    if (!p || p._dead) return;
    p._dead = true;
    if (p._comp) this._compDirty = true;
    p._comp = null;
    const rm = (arr) => { const i = arr.indexOf(p); if (i >= 0) arr.splice(i, 1); };
    rm(this.pieces); rm(this._found); rm(this._walls); rm(this._roofs); rm(this._fires); rm(this._inters); rm(this._stations); rm(this._anims); rm(this._pops);
    rm(this._altars);
    this._aimedDirty = true;
    if (p._altar) BLD_freeAltar(p);
    if (p.id === 'bed') this._rebuildBeds();
    if (p._keys) {
      for (let i = 0; i < p._keys.length; i++) {
        const list = this._hash.get(p._keys[i]);
        if (!list) continue;
        const k = list.indexOf(p);
        if (k >= 0) list.splice(k, 1);
        if (!list.length) this._hash.delete(p._keys[i]);
      }
      p._keys = null;
    }
    for (let i = 0; i < this._slots.length; i++) {
      if (this._slots[i].piece === p) { this._slots[i].piece = null; this._slots[i].k = 0; this._lights[i].intensity = 0; }
    }
    if (this.aimed === p) this.aimed = null;
    if (this._inter.piece === p) { this._inter.piece = null; this._inter.action = null; }
    if (p.mesh) {
      if (p.mesh.parent) p.mesh.parent.remove(p.mesh);       // geometries / materials are shared → nothing to dispose
      p.mesh = null;
    }
  }

  // ── village fires (CONTRACT §19.10) ───────────────────────────────────────────────────────────
  // `G.world.village.fires` ([{ x, y, z, kind }], y = flame base, always lit) join `_fires` as records that carry only
  // what the light pool, `nearestFireDistance` and `isWarmAt` read: no mesh, no flames, no particles (the world draws
  // them), never in `pieces` (not saved, not demolishable, no collision). The list is fixed world layout; it is read in
  // init() and re-checked with the light pool (allocation-free signature), so a list that appears or changes later is
  // picked up as well. Records are reused, nothing is allocated after the first build.
  _syncStatic() {
    const w = G.world, vil = w ? w.village : null;
    const src = vil && Array.isArray(vil.fires) ? vil.fires : null;
    let n = 0, sig = 0;
    if (src) {
      const len = src.length;
      for (let i = 0; i < len && n < BLD_STATIC_MAX; i++) {
        const e = src[i];
        if (!e || typeof e !== 'object' || e.lit === false) continue;
        const x = BLD_num(e.x, NaN), z = BLD_num(e.z, NaN);
        if (!(x === x) || !(z === z)) continue;
        n++;
        sig += (x * 1.31 + BLD_num(e.y, 0.5) * 2.17 + z * 3.73 + (e.kind === 'torch_stand' ? 7.9 : 0)) * (1 + i * 0.37) + 11.3;
      }
    }
    if (n === this._staticN && sig === this._staticSig) return;

    // rebuild: drop the old records from the fire list and free the lights they hold
    const fires = this._fires, st = this._static;
    for (let i = fires.length - 1; i >= 0; i--) if (fires[i]._static) fires.splice(i, 1);
    for (let i = 0; i < this._slots.length; i++) {
      const sl = this._slots[i];
      if (sl.piece && sl.piece._static) { sl.piece = null; sl.k = 0; sl.keep = false; this._lights[i].intensity = 0; }
    }
    let k = 0;
    if (src) {
      const len = src.length;
      for (let i = 0; i < len && k < n; i++) {
        const e = src[i];
        if (!e || typeof e !== 'object' || e.lit === false) continue;
        const x = BLD_num(e.x, NaN), z = BLD_num(e.z, NaN);
        if (!(x === x) || !(z === z)) continue;
        const f = e.kind === 'torch_stand' ? BLD_FIRE.torch_stand : BLD_FIRE.campfire;
        const y = BLD_num(e.y, NaN) === e.y ? e.y : BLD_terrain(x, z) + 0.5;
        let p = st[k];
        if (!p) {
          p = st[k] = { uid: 0, id: 'village_fire', pos: { x: 0, y: 0, z: 0 }, rotY: 0, mesh: null, lit: true,
            _static: true, _dead: false, _fire: f, _fl: null, _seed: 0, _emS: 0, _emP: 0,
            _lx: 0, _ly: 0, _lz: 0, _sx: 0, _sy: 0, _sz: 0, _px: 0, _py: 0, _pz: 0 };
        }
        p.pos.x = x; p.pos.y = y; p.pos.z = z;
        p._fire = f;
        p._seed = (k * 2.399 + 0.71) % 6.283;
        // y is the flame base: the light sits as far above it as above the flame of a built fire of that kind
        p._lx = x; p._ly = y + (f.light[1] - f.flame[1]); p._lz = z;
        p._sx = x; p._sy = y + (f.smoke[1] - f.flame[1]); p._sz = z;
        p._px = x; p._py = y + (f.spark[1] - f.flame[1]); p._pz = z;
        fires.push(p);
        k++;
      }
    }
    this._staticN = k;
    this._staticSig = sig;
    this._lightTimer = 0;
  }

  _rebuildBeds() {
    this._beds.length = 0;
    for (let i = 0; i < this.pieces.length; i++) {
      const q = this.pieces[i];
      if (q.id === 'bed' && !q._dead) this._beds.push({ x: q.pos.x, z: q.pos.z });
    }
  }

  _clearAll() {
    for (let i = this.pieces.length - 1; i >= 0; i--) {
      const p = this.pieces[i];
      p._dead = true;
      if (p.mesh && p.mesh.parent) p.mesh.parent.remove(p.mesh);
      if (p._altar) BLD_freeAltar(p);
      p.mesh = null;
      p._keys = null;
      p._comp = null;
    }
    this.pieces.length = 0;
    this._altars.length = 0;
    this._aimedDirty = true; this._aimedLast = null; this.aimedBlock = '';
    this._comps.length = 0;
    this._compDirty = true;
    this._cutIn = null; this._cutFull = null; this._cutOpen = null; this._cutHold = null; this._cutLeave = 0;
    this._found.length = 0; this._walls.length = 0; this._roofs.length = 0; this._fires.length = 0;
    for (let i = 0; i < this._staticN; i++) this._fires.push(this._static[i]);      // the village fires are not ours to clear
    this._inters.length = 0; this._stations.length = 0; this._anims.length = 0; this._pops.length = 0; this._beds.length = 0;
    this._hash.clear();
    this.aimed = null;
    this._inter.piece = null; this._inter.action = null;
    for (let i = 0; i < this._slots.length; i++) {
      this._slots[i].piece = null; this._slots[i].k = 0; this._slots[i].keep = false;
      this._lights[i].intensity = 0;
    }
    if (this._smoke) this._smoke.clear();
    if (this._sparks) this._sparks.clear();
    if (this._hl) this._hl.visible = false;
    if (this._hlFill) this._hlFill.visible = false;
  }

  _hashAdd(p) {
    const R = p._def.br + BLD_HASH_MARGIN;
    const x0 = Math.floor((p.pos.x - R) / BLD_HASH), x1 = Math.floor((p.pos.x + R) / BLD_HASH);
    const z0 = Math.floor((p.pos.z - R) / BLD_HASH), z1 = Math.floor((p.pos.z + R) / BLD_HASH);
    const keys = [];
    for (let ix = x0; ix <= x1; ix++) {
      for (let iz = z0; iz <= z1; iz++) {
        const key = (ix + 4096) * 8192 + (iz + 4096);
        let list = this._hash.get(key);
        if (!list) { list = []; this._hash.set(key, list); }
        list.push(p);
        keys.push(key);
      }
    }
    p._keys = keys;
  }

  // ── lookups (tolerant to float noise; structure counts are small) ─────────────────────────────
  _foundationAt(x, z, y, ignore) {
    const a = this._found;
    for (let i = 0; i < a.length; i++) {
      const p = a[i];
      if (p === ignore) continue;
      if (Math.abs(p.pos.x - x) < 0.35 && Math.abs(p.pos.z - z) < 0.35 && Math.abs(p.pos.y - y) < 0.6) return p;
    }
    return null;
  }

  _wallAt(x, z, y, ignore) {
    const a = this._walls;
    for (let i = 0; i < a.length; i++) {
      const p = a[i];
      if (p === ignore) continue;
      if (Math.abs(p.pos.x - x) < 0.3 && Math.abs(p.pos.z - z) < 0.3 && Math.abs(p.pos.y - y) < 0.6) return p;
    }
    return null;
  }

  _roofAt(x, z, y, ignore) {
    const a = this._roofs;
    for (let i = 0; i < a.length; i++) {
      const p = a[i];
      if (p === ignore) continue;
      if (Math.abs(p.pos.x - x) < 0.35 && Math.abs(p.pos.z - z) < 0.35 && Math.abs(p.pos.y - y) < 0.6) return p;
    }
    return null;
  }

  // Is there a wall on one of the four edges of the cell centred at (x, z) with deck height fy (frame s/c)?
  _cellHasWall(x, z, fy, s, c, ignore) {
    return !!(this._wallAt(x + 2 * s, z + 2 * c, fy, ignore) || this._wallAt(x + 2 * c, z - 2 * s, fy, ignore) ||
      this._wallAt(x - 2 * s, z - 2 * c, fy, ignore) || this._wallAt(x - 2 * c, z + 2 * s, fy, ignore));
  }

  _cellHasRoofNeighbour(x, z, ry, s, c, ignore) {
    return !!(this._roofAt(x + 4 * s, z + 4 * c, ry, ignore) || this._roofAt(x + 4 * c, z - 4 * s, ry, ignore) ||
      this._roofAt(x - 4 * s, z - 4 * c, ry, ignore) || this._roofAt(x - 4 * c, z + 4 * s, ry, ignore));
  }

  // Would every roof still be carried (by walls of its own cell, or through neighbouring roofs) without `ignore`?
  _roofsStable(ignore) {
    const roofs = this._roofs, n = roofs.length;
    if (!n) return true;
    const stack = this._stack;
    stack.length = 0;
    for (let i = 0; i < n; i++) {
      const r = roofs[i];
      r._ok = false;
      if (r === ignore) continue;
      if (this._cellHasWall(r.pos.x, r.pos.z, r.pos.y - BLD_WALL_H, r._s, r._c, ignore)) { r._ok = true; stack.push(r); }
    }
    while (stack.length) {
      const r = stack.pop();
      for (let i = 0; i < n; i++) {
        const q = roofs[i];
        if (q._ok || q === ignore) continue;
        const dx = q.pos.x - r.pos.x, dz = q.pos.z - r.pos.z;
        if (Math.abs(q.pos.y - r.pos.y) < 0.6 && Math.abs(dx * dx + dz * dz - 16) < 2.5) { q._ok = true; stack.push(q); }
      }
    }
    for (let i = 0; i < n; i++) if (roofs[i] !== ignore && !roofs[i]._ok) return false;
    return true;
  }

  // Shows / hides the gable and back panels of every roof according to its neighbours.
  _refreshRoofs() {
    const roofs = this._roofs;
    for (let i = 0; i < roofs.length; i++) {
      const r = roofs[i], s = r._s, c = r._c, x = r.pos.x, z = r.pos.z, y = r.pos.y;
      const right = this._roofAt(x + 4 * c, z - 4 * s, y, r), left = this._roofAt(x - 4 * c, z + 4 * s, y, r);
      const back = this._roofAt(x - 4 * s, z - 4 * c, y, r);
      const same = (q) => !!q && Math.abs(angleDiff(q.rotY, r.rotY)) < 0.05;
      const opposite = (q) => !!q && Math.abs(Math.abs(angleDiff(q.rotY, r.rotY)) - Math.PI) < 0.05;
      if (r._gR) r._gR.visible = !same(right);
      if (r._gL) r._gL.visible = !same(left);
      if (r._gB) r._gB.visible = !opposite(back);
    }
  }

  // Highest deck covering (x, z), or -Infinity.
  _deckAt(x, z) {
    if (!this._found.length) return -Infinity;
    const list = this._hash.get(BLD_key(x, z));
    if (!list) return -Infinity;
    let best = -Infinity;
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      if (p._def.kind !== 'foundation') continue;
      const dx = x - p.pos.x, dz = z - p.pos.z;
      const lx = dx * p._c - dz * p._s, lz = dx * p._s + dz * p._c;
      if (lx > 2.02 || lx < -2.02 || lz > 2.02 || lz < -2.02) continue;
      if (p.pos.y > best) best = p.pos.y;
    }
    return best;
  }

  _aimSurface(x, z) {
    let h = BLD_terrain(x, z);
    const d = this._deckAt(x, z);
    if (d > h) h = d;
    return h < WATER_LEVEL ? WATER_LEVEL : h;
  }

  // Lowest / highest terrain under a rotated footprint: (2n+1)² samples over ±hx × ±hz → this._tMin / this._tMax.
  _terrainRange(x, z, s, c, hx, hz, n = 1) {
    let mn = Infinity, mx = -Infinity;
    const sx = hx / n, sz = hz / n;
    for (let i = -n; i <= n; i++) {
      for (let k = -n; k <= n; k++) {
        const lx = i * sx, lz = k * sz;
        const h = BLD_terrain(x + lx * c + lz * s, z - lx * s + lz * c);
        if (h < mn) mn = h;
        if (h > mx) mx = h;
      }
    }
    this._tMin = mn; this._tMax = mx;
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // aim
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // Aim point: where the camera ray meets terrain / water / a deck, limited to BLD_REACH around the player.
  _computeAim() {
    const p = G.player, o = this._o, d = this._d, a = this._aim, pp = p.pos;
    p.getAimOrigin(o);
    p.getAimDir(d);
    let dl = d.length();
    if (!(dl > 1e-6) || !(o.x === o.x) || !(o.y === o.y) || !(o.z === o.z)) {
      const yaw = BLD_num(p.yaw, 0);
      o.set(pp.x, pp.y + 1.7, pp.z);
      d.set(Math.sin(yaw), -0.4, Math.cos(yaw));
      dl = d.length();
    }
    d.multiplyScalar(1 / dl);
    // The search starts just beyond the viking (same convention as CombatSystem._aimPoint): whatever lies between
    // the camera and him – the wall behind his back, a deck under the camera – is neither build ground nor a target.
    let t0 = (pp.x - o.x) * d.x + (pp.y + 1.4 - o.y) * d.y + (pp.z - o.z) * d.z;
    t0 = (t0 > 0 ? t0 : 0) + 0.3;
    this._rayT0 = t0;
    const tMax = t0 + BLD_REACH + 4;
    let hit = false, tPrev = t0, t = t0;
    for (; t <= tMax; t += 0.25) {
      const y = o.y + d.y * t;
      if (y <= this._aimSurface(o.x + d.x * t, o.z + d.z * t)) {
        let lo = tPrev, hi = t;
        if (t > t0) {
          for (let i = 0; i < 6; i++) {
            const m = (lo + hi) * 0.5;
            if (o.y + d.y * m <= this._aimSurface(o.x + d.x * m, o.z + d.z * m)) hi = m; else lo = m;
          }
        }
        a.set(o.x + d.x * hi, 0, o.z + d.z * hi);
        hit = true;
        break;
      }
      tPrev = t;
    }
    if (!hit) {
      // looking above the horizon: farthest reach along the view direction
      let fx = d.x, fz = d.z;
      const fl = Math.hypot(fx, fz);
      if (fl > 1e-4) { fx /= fl; fz /= fl; }
      else { const yaw = BLD_num(p.yaw, 0); fx = Math.sin(yaw); fz = Math.cos(yaw); }
      a.set(pp.x + fx * BLD_REACH, 0, pp.z + fz * BLD_REACH);
    }
    const dx = a.x - pp.x, dz = a.z - pp.z, dist = Math.hypot(dx, dz);
    if (dist > BLD_REACH) { const k = BLD_REACH / dist; a.x = pp.x + dx * k; a.z = pp.z + dz * k; }
    a.y = this._aimSurface(a.x, a.z);
    return a;
  }

  // Piece hit by the camera ray (oriented bounding boxes), nearest first.
  _computeAimed() {
    this._computeAim();
    const o = this._o, d = this._d, list = this.pieces;
    const t0 = this._rayT0;
    let best = null, bt = t0 + BLD_REACH + 2;
    for (let i = 0; i < list.length; i++) {
      const p = list[i], def = p._def;
      const dx = o.x - p.pos.x, dz = o.z - p.pos.z;
      const reach = bt + def.br;
      if (dx > reach || dx < -reach || dz > reach || dz < -reach) continue;
      const s = p._s, c = p._c;
      let tn = t0, tf = bt;
      // local x
      let a = dx * c - dz * s, b = d.x * c - d.z * s, h = def.hx < 0.3 ? 0.3 : def.hx;
      if (Math.abs(b) < 1e-9) { if (a < -h || a > h) continue; }
      else { let t1 = (-h - a) / b, t2 = (h - a) / b; if (t1 > t2) { const q = t1; t1 = t2; t2 = q; } if (t1 > tn) tn = t1; if (t2 < tf) tf = t2; if (tn > tf) continue; }
      // local z
      a = dx * s + dz * c; b = d.x * s + d.z * c; h = def.hz < 0.3 ? 0.3 : def.hz;
      if (Math.abs(b) < 1e-9) { if (a < -h || a > h) continue; }
      else { let t1 = (-h - a) / b, t2 = (h - a) / b; if (t1 > t2) { const q = t1; t1 = t2; t2 = q; } if (t1 > tn) tn = t1; if (t2 < tf) tf = t2; if (tn > tf) continue; }
      // y
      a = o.y - p.pos.y; b = d.y;
      const y0 = def.y0 < 0 && def.kind !== 'foundation' ? 0 : def.y0, y1 = def.y1;
      if (Math.abs(b) < 1e-9) { if (a < y0 || a > y1) continue; }
      else { let t1 = (y0 - a) / b, t2 = (y1 - a) / b; if (t1 > t2) { const q = t1; t1 = t2; t2 = q; } if (t1 > tn) tn = t1; if (t2 < tf) tf = t2; if (tn > tf) continue; }
      if (def.kind === 'roof') {
        // refine against the sloped surface: the ray must dip under the roof plane somewhere inside the box
        const k = BLD_ROOF_RISE / BLD_CELL;
        const zn = (dx + d.x * tn) * s + (dz + d.z * tn) * c, zf = (dx + d.x * tf) * s + (dz + d.z * tf) * c;
        const yn = o.y + d.y * tn - p.pos.y, yf = o.y + d.y * tf - p.pos.y;
        if (yn > (BLD_HALF - zn) * k + 0.25 && yf > (BLD_HALF - zf) * k + 0.25) continue;
      }
      best = p; bt = tn;
    }
    return best;
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // placement
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  _computePlacement() {
    const pl = this._pl;
    pl.valid = false; pl.reason = ''; pl.snapped = false;
    const id = this.selected, bp = BUILD_PIECES[id], def = BLD_DEFS[id];
    if (!bp || !def) { pl.reason = 'Kein Bauteil gewählt'; return pl; }
    const a = this._computeAim();
    let reason;
    switch (def.kind) {
      case 'foundation': reason = this._placeFoundation(pl, a, def); break;
      case 'wall': reason = this._placeWall(pl, a, def); break;
      case 'roof': reason = this._placeRoof(pl, a); break;
      case 'ship': reason = this._placeShip(pl, a); break;
      default: reason = this._placeFree(pl, a, id, def); break;
    }
    // Kattegat (CONTRACT §19.10): nothing is built inside the village's safe zone, the karve included. This outranks
    // every other reason, so the ghost says the same thing everywhere in the village (pl.x / pl.z are always set above).
    const w = G.world;
    if (w && typeof w.inSafeZone === 'function' && w.inSafeZone(pl.x, pl.z)) reason = 'Im Dorf darf nicht gebaut werden';
    if (!reason && !G.craft.isPieceUnlocked(id)) reason = 'Noch nicht erlernt';
    if (!reason && bp.needsWorkbench && !this._workbenchNear(pl.x, pl.z)) reason = 'Benötigt Werkbank in der Nähe';
    if (!reason && !G.inv.has(bp.cost)) reason = 'Material fehlt';
    pl.reason = reason || '';
    pl.valid = !reason;
    return pl;
  }

  _workbenchNear(x, z) {
    const st = this._stations, pp = G.player.pos;
    for (let i = 0; i < st.length; i++) {
      const q = st[i];
      if (q.id !== 'workbench') continue;
      let dx = q.pos.x - x, dz = q.pos.z - z;
      if (dx * dx + dz * dz <= 144) return true;
      dx = q.pos.x - pp.x; dz = q.pos.z - pp.z;
      if (dx * dx + dz * dz <= 144) return true;
    }
    return false;
  }

  _placeFoundation(pl, a, def) {
    // snap point = nearest edge midpoint of an existing foundation whose neighbouring cell is still free
    const found = this._found;
    let best = null, bnx = 0, bnz = 0, bd = BLD_SNAP * BLD_SNAP;
    for (let i = 0; i < found.length; i++) {
      const F = found[i];
      if (Math.abs(a.y - F.pos.y) > BLD_MAX_POST + 0.4) continue;
      const s = F._s, c = F._c;
      for (let e = 0; e < 4; e++) {
        const nx = e === 0 ? s : e === 1 ? c : e === 2 ? -s : -c;
        const nz = e === 0 ? c : e === 1 ? -s : e === 2 ? -c : s;
        const mx = F.pos.x + 2 * nx - a.x, mz = F.pos.z + 2 * nz - a.z, d2 = mx * mx + mz * mz;
        if (d2 >= bd) continue;
        if (this._foundationAt(F.pos.x + 4 * nx, F.pos.z + 4 * nz, F.pos.y, null)) continue;
        best = F; bnx = nx; bnz = nz; bd = d2;
      }
    }
    let reason = '';
    if (best) {
      pl.x = best.pos.x + 4 * bnx; pl.z = best.pos.z + 4 * bnz; pl.y = best.pos.y; pl.rot = best.rotY;
      pl.snapped = true;
      // the whole cell is sampled (1 m grid): a deck never sinks into a slope (no grass growing through the planks)
      this._terrainRange(pl.x, pl.z, best._s, best._c, BLD_HALF, BLD_HALF, 2);
      if (pl.y - this._tMin > BLD_MAX_POST) reason = 'Zu hoch über dem Boden';
      else if (this._tMax > pl.y - BLD_GROUND_GAP) reason = 'Gelände im Weg – baue vom höchsten Punkt hangabwärts';
    } else {
      pl.x = a.x; pl.z = a.z; pl.rot = BLD_normAngle(this.rotStep * BLD_ROT);
      const s = BLD_sin(pl.rot), c = BLD_cos(pl.rot);
      this._terrainRange(pl.x, pl.z, s, c, BLD_HALF, BLD_HALF, 2);
      pl.y = this._tMax + BLD_FOUND_LIFT;
      if (this._tMin < WATER_LEVEL - 0.15 || BLD_terrain(pl.x, pl.z) < WATER_LEVEL - 0.15) reason = 'Nicht im Wasser';
      else if (this._tMax - this._tMin > 1.7) reason = 'Zu steil';
    }
    return reason || this._blocked('foundation', def, pl.x, pl.y, pl.z, BLD_sin(pl.rot), BLD_cos(pl.rot));
  }

  _placeWall(pl, a, def) {
    const found = this._found, pp = G.player.pos;
    let free = null, fnx = 0, fnz = 0, fe = 0, fd = BLD_SNAP * BLD_SNAP, fpd = Infinity;
    let occ = null, onx = 0, onz = 0, oe = 0, od = BLD_SNAP * BLD_SNAP;
    for (let i = 0; i < found.length; i++) {
      const F = found[i];
      if (Math.abs(a.y - F.pos.y) > BLD_MAX_POST + 0.4) continue;
      const s = F._s, c = F._c;
      const pdx = F.pos.x - pp.x, pdz = F.pos.z - pp.z, pd = pdx * pdx + pdz * pdz;
      for (let e = 0; e < 4; e++) {
        const nx = e === 0 ? s : e === 1 ? c : e === 2 ? -s : -c;
        const nz = e === 0 ? c : e === 1 ? -s : e === 2 ? -c : s;
        const mx = F.pos.x + 2 * nx, mz = F.pos.z + 2 * nz;
        const dx = mx - a.x, dz = mz - a.z, d2 = dx * dx + dz * dz;
        if (d2 >= BLD_SNAP * BLD_SNAP) continue;
        if (this._wallAt(mx, mz, F.pos.y, null)) {
          if (d2 < od) { occ = F; onx = nx; onz = nz; oe = e; od = d2; }
          continue;
        }
        // a shared edge belongs to two foundations: take the one the player is closer to (front faces away from him)
        if (d2 < fd - 1e-4 || (d2 < fd + 1e-4 && pd < fpd)) { free = F; fnx = nx; fnz = nz; fe = e; fd = d2; fpd = pd; }
      }
    }
    const F = free || occ;
    if (!F) {
      pl.x = a.x; pl.y = a.y; pl.z = a.z; pl.rot = BLD_normAngle(this.rotStep * BLD_ROT);
      return 'Benötigt ein Fundament';
    }
    const nx = free ? fnx : onx, nz = free ? fnz : onz, e = free ? fe : oe;
    pl.x = F.pos.x + 2 * nx; pl.z = F.pos.z + 2 * nz; pl.y = F.pos.y;
    pl.rot = BLD_normAngle(F.rotY + e * BLD_HPI + (this.wallFlip ? Math.PI : 0));
    pl.snapped = true;
    if (!free) return 'Hier steht bereits eine Wand';
    return this._blocked('wall', def, pl.x, pl.y, pl.z, BLD_sin(pl.rot), BLD_cos(pl.rot));
  }

  _placeRoof(pl, a) {
    const found = this._found;
    let free = null, fd = BLD_ROOF_SNAP * BLD_ROOF_SNAP, occ = null, od = fd;
    for (let i = 0; i < found.length; i++) {
      const F = found[i];
      if (Math.abs(a.y - F.pos.y) > BLD_MAX_POST + 0.6) continue;
      const dx = F.pos.x - a.x, dz = F.pos.z - a.z, d2 = dx * dx + dz * dz;
      if (d2 >= BLD_ROOF_SNAP * BLD_ROOF_SNAP) continue;
      if (this._roofAt(F.pos.x, F.pos.z, F.pos.y + BLD_WALL_H, null)) { if (d2 < od) { occ = F; od = d2; } }
      else if (d2 < fd) { free = F; fd = d2; }
    }
    const F = free || occ;
    if (!F) {
      pl.x = a.x; pl.y = a.y + BLD_WALL_H; pl.z = a.z; pl.rot = BLD_normAngle(this.roofDir * BLD_HPI);
      return 'Benötigt ein Fundament mit Wänden';
    }
    pl.x = F.pos.x; pl.z = F.pos.z; pl.y = F.pos.y + BLD_WALL_H;
    pl.rot = BLD_normAngle(F.rotY + this.roofDir * BLD_HPI);
    pl.snapped = true;
    if (!free) return 'Hier ist bereits ein Dach';
    if (!this._cellHasWall(F.pos.x, F.pos.z, F.pos.y, F._s, F._c, null) && !this._cellHasRoofNeighbour(F.pos.x, F.pos.z, pl.y, F._s, F._c, null)) {
      return 'Benötigt Wände als Auflage';
    }
    return '';
  }

  _placeFree(pl, a, id, def) {
    pl.rot = BLD_normAngle(this.rotStep * BLD_ROT);
    const s = BLD_sin(pl.rot), c = BLD_cos(pl.rot);
    pl.x = a.x; pl.z = a.z;
    if (id === 'palisade') {
      // chain palisades: an end of the new section snaps onto a nearby end of an existing one
      let bd = 1.7 * 1.7, ex = 0, ez = 0, host = null;
      const list = this.pieces;
      for (let i = 0; i < list.length; i++) {
        const q = list[i];
        if (q.id !== 'palisade' || Math.abs(q.pos.y - a.y) > 2.5) continue;
        for (let sg = -1; sg <= 1; sg += 2) {
          const qx = q.pos.x + sg * 2 * q._c, qz = q.pos.z - sg * 2 * q._s;
          const dx = qx - a.x, dz = qz - a.z, d2 = dx * dx + dz * dz;
          if (d2 < bd) { bd = d2; ex = qx; ez = qz; host = q; }
        }
      }
      if (host) {
        let x1 = ex + 2 * c, z1 = ez - 2 * s, x2 = ex - 2 * c, z2 = ez + 2 * s;
        const d1 = (x1 - a.x) * (x1 - a.x) + (z1 - a.z) * (z1 - a.z), d2 = (x2 - a.x) * (x2 - a.x) + (z2 - a.z) * (z2 - a.z);
        if (d2 < d1) { x1 = x2; z1 = z2; x2 = ex + 2 * c; z2 = ez - 2 * s; }
        // never fold back onto the section it attaches to
        if ((x1 - host.pos.x) * (x1 - host.pos.x) + (z1 - host.pos.z) * (z1 - host.pos.z) < 1) { x1 = x2; z1 = z2; }
        pl.x = x1; pl.z = z1; pl.snapped = true;
      }
    }
    const ground = BLD_terrain(pl.x, pl.z), deck = this._deckAt(pl.x, pl.z);
    const onDeck = deck > ground && deck - a.y < 1.5;
    pl.y = onDeck ? deck : ground;
    if (!onDeck) {
      if (ground < WATER_LEVEL - 0.15) return 'Nicht im Wasser';
      if (G.world.getSlope(pl.x, pl.z) > def.maxSlope) return 'Zu steil';
      if (id === 'palisade') {
        const h1 = BLD_terrain(pl.x + 2 * c, pl.z - 2 * s), h2 = BLD_terrain(pl.x - 2 * c, pl.z + 2 * s);
        if (ground - h1 > 1.0 || ground - h2 > 1.0 || h1 - ground > 1.6 || h2 - ground > 1.6) return 'Zu steil';
        if (h1 < WATER_LEVEL - 0.4 || h2 < WATER_LEVEL - 0.4) return 'Nicht im Wasser';
      }
    }
    return this._blocked(id, def, pl.x, pl.y, pl.z, s, c);
  }

  _placeShip(pl, a) {
    pl.rot = BLD_normAngle(this.rotStep * BLD_ROT);
    pl.x = a.x; pl.z = a.z; pl.y = WATER_LEVEL;
    const s = BLD_sin(pl.rot), c = BLD_cos(pl.rot);
    const h = BLD_terrain(pl.x, pl.z);
    if (h >= WATER_LEVEL - 0.15 || this._deckAt(pl.x, pl.z) > WATER_LEVEL) return 'Nur auf Wasser';
    if (h > WATER_LEVEL - 0.5 || BLD_terrain(pl.x + s * 2.6, pl.z + c * 2.6) > WATER_LEVEL - 0.35 || BLD_terrain(pl.x - s * 2.6, pl.z - c * 2.6) > WATER_LEVEL - 0.35) {
      return 'Wasser zu flach';
    }
    // within reach of the shore: some land close by
    let land = false;
    for (let r = 5; r <= 15 && !land; r += 5) {
      for (let i = 0; i < 12; i++) {
        const an = (i / 12) * BLD_TAU;
        if (BLD_terrain(pl.x + Math.sin(an) * r, pl.z + Math.cos(an) * r) > WATER_LEVEL + 0.05) { land = true; break; }
      }
    }
    if (!land) return 'Zu weit vom Ufer';
    const boats = G.boats && G.boats.list;
    if (boats) {
      for (let i = 0; i < boats.length; i++) {
        const bp = boats[i] && boats[i].pos;
        if (!bp) continue;
        const dx = bp.x - pl.x, dz = bp.z - pl.z;
        if (dx * dx + dz * dz < 30) return 'Platz belegt';
      }
    }
    return '';
  }

  // Overlap with existing pieces / world obstacles / the player. Returns a reason or ''.
  _blocked(id, def, x, y, z, s, c) {
    const kind = def.kind, list = this.pieces;
    const shrink = kind === 'foundation' ? 0.15 : 0.02;
    const hx = def.hx - shrink, hz = def.hz - (kind === 'foundation' ? 0.15 : 0);
    const a0 = y + def.y0, a1 = y + def.y1;
    for (let i = 0; i < list.length; i++) {
      const q = list[i], qd = q._def, qk = qd.kind;
      if (qk === 'roof') continue;
      if (kind === 'wall' && qk !== 'free') continue;
      if (kind === 'free' && qk === 'foundation') continue;
      const dx = q.pos.x - x, dz = q.pos.z - z, rr = def.br + qd.br;
      if (dx * dx + dz * dz > rr * rr) continue;
      if (kind === 'foundation' && qk === 'foundation') {
        if (Math.abs(q.pos.y - y) > 2.5) continue;
      } else {
        const b0 = q.pos.y + qd.y0, b1 = q.pos.y + qd.y1;
        if (a0 >= b1 - 0.05 || b0 >= a1 - 0.05) continue;
      }
      let ahx = hx, ahz = hz, qhx = qd.hx, qhz = qd.hz;
      if (qk === 'foundation') { qhx -= 0.15; qhz -= 0.15; }
      if (id === 'palisade' && q.id === 'palisade') { ahx = 1.55; ahz = 0.14; qhx = 1.55; qhz = 0.14; }   // angled joints may touch
      if (BLD_obb(x, z, ahx, ahz, s, c, q.pos.x, q.pos.z, qhx, qhz, q._s, q._c)) return 'Platz belegt';
    }
    if (kind === 'foundation' || kind === 'free') {
      // trees, rocks, ore veins
      const w = G.world;
      if (typeof w.nodesNear === 'function') {
        const nodes = w.nodesNear(x, z, def.br + 2.5, this._nodeBuf);
        if (nodes) {
          for (let i = 0; i < nodes.length; i++) {
            const n = nodes[i];
            if (!n || n.alive === false || !n.pos) continue;
            const solid = n.solid === undefined ? (n.type === 'tree' || n.type === 'rock' || n.type === 'iron' || n.type === 'apple_tree') : !!n.solid;
            if (!solid) continue;
            const dx = n.pos.x - x, dz = n.pos.z - z;
            const lx = Math.abs(dx * c - dz * s) - hx, lz = Math.abs(dx * s + dz * c) - hz;
            const r = (n.radius > 0 ? n.radius : 0.4) * 0.75;
            if (lx < r && lz < r && (lx <= 0 || lz <= 0 || lx * lx + lz * lz < r * r)) return 'Hindernis im Weg';
          }
        }
      }
    }
    if (kind === 'free' && def.solid) {
      const pp = G.player.pos;
      if (pp.y < a1 && pp.y + BLD_BODY_H > y) {
        const dx = pp.x - x, dz = pp.z - z;
        if (Math.abs(dx * c - dz * s) < hx + 0.3 && Math.abs(dx * s + dz * c) < hz + 0.3) return 'Du stehst im Weg';
      }
    }
    return '';
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // build mode API
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  unlockedPieces() {
    const out = [], cr = G.craft;
    for (const id in BUILD_PIECES) {
      if (BLD_DEFS[id] && cr && cr.isPieceUnlocked(id)) out.push(id);
    }
    return out;
  }

  toggle() {
    if (this.active) this.exit(); else this.enter();
    return this.active;
  }

  enter() {
    if (this.active || !this._ready) return this.active;
    const p = G.player;
    if (p && (p.dead || p.mount || p.boat)) {
      BLD_notify('Bauen ist nur zu Fuß möglich.', 'warn');
      return false;
    }
    const list = this.unlockedPieces();
    if (!list.length) {
      BLD_notify('Du kennst noch keine Baupläne – erlerne zuerst ein Engramm.', 'warn');
      return false;
    }
    if (!this.selected || list.indexOf(this.selected) < 0) this.selected = list[0];
    // pieces start out facing the player
    if (p && p.pos) {
      const a = this._computeAim();
      const yaw = Math.atan2(p.pos.x - a.x, p.pos.z - a.z);
      if (yaw === yaw) this.rotStep = ((Math.round(yaw / BLD_ROT) % 16) + 16) % 16;
    }
    this.active = true;
    this._ghostFresh = true;
    if (G.audio) G.audio.play('ui', { volume: 0.6 });
    G.events.emit('buildModeChanged', true);
    return true;
  }

  exit() {
    if (!this.active) return;
    this.active = false;
    this.ghostValid = false;
    this.ghostReason = '';
    this.aimed = null;
    this.aimedBlock = '';
    this._aimedLast = null;
    if (this._ghost) this._ghost.visible = false;
    this._ghost = null;
    if (this._hl) this._hl.visible = false;
    if (this._hlFill) this._hlFill.visible = false;
    if (this._promptOn) {
      this._promptOn = false;
      if (G.ui && typeof G.ui.setPrompt === 'function') G.ui.setPrompt(null);
    }
    G.events.emit('buildModeChanged', false);
  }

  select(pieceId) {
    if (!BUILD_PIECES[pieceId] || !BLD_DEFS[pieceId]) return false;
    if (!G.craft.isPieceUnlocked(pieceId)) {
      BLD_notify(BUILD_PIECES[pieceId].name + ': noch nicht erlernt', 'warn');
      return false;
    }
    if (this.selected !== pieceId) {
      this.selected = pieceId;
      this._ghostFresh = true;
      G.events.emit('buildModeChanged', this.active);
    }
    return true;
  }

  cycle(dir) {
    const list = this.unlockedPieces();
    if (!list.length) return null;
    let i = list.indexOf(this.selected);
    const step = dir < 0 ? -1 : 1;
    i = i < 0 ? 0 : (i + step + list.length) % list.length;
    if (this.select(list[i]) && G.audio) G.audio.play('ui', { volume: 0.35, pitch: 1.15 });
    return this.selected;
  }

  // R: roofs turn their slope by 90°, walls flip their front, everything else rotates by 22.5°.
  rotate() {
    const def = BLD_DEFS[this.selected];
    if (!def) return;
    if (def.kind === 'roof') this.roofDir = (this.roofDir + 1) % 4;
    else if (def.kind === 'wall') this.wallFlip = !this.wallFlip;
    else this.rotStep = (this.rotStep + 1) % 16;
    if (G.audio) G.audio.play('ui', { volume: 0.3, pitch: 1.3 });
  }

  tryPlace() {
    if (!this._ready || !this.selected) return false;
    const id = this.selected, bp = BUILD_PIECES[id], def = BLD_DEFS[id];
    if (!bp || !def) return false;
    const pl = this._computePlacement();
    this.ghostValid = pl.valid; this.ghostReason = pl.reason;
    if (!pl.valid) { this._fail(pl.reason); return false; }
    if (!G.inv.consume(bp.cost)) { this._fail('Material fehlt'); return false; }
    const v = this._v.set(pl.x, pl.y + 0.5, pl.z);
    if (def.kind === 'ship') {
      let boat = null;
      try { boat = G.boats.spawn(pl.x, pl.z, pl.rot); }
      catch (err) { console.error('[Building] boat spawn failed:', err); boat = null; }
      if (!boat) {
        for (const it in bp.cost) G.inv.add(it, bp.cost[it]);
        this._fail('Die Karve konnte nicht zu Wasser gelassen werden');
        return false;
      }
      if (G.audio) { G.audio.play('build', { pos: v }); G.audio.play('splash', { pos: v, volume: 0.8 }); }
      BLD_notify('Die Karve liegt im Wasser – möge Njörd dir gewogen sein!', 'info');
    } else {
      const piece = this._addPiece(id, pl.x, pl.y, pl.z, pl.rot, null);
      if (!piece) {
        for (const it in bp.cost) G.inv.add(it, bp.cost[it]);
        return false;
      }
      piece._pop = 0;
      this._pops.push(piece);
      if (def.kind === 'roof') this._refreshRoofs();
      this._dust(pl.x, pl.y + (def.kind === 'roof' ? 0.6 : 0.15), pl.z, def.br, 9);
      if (G.audio) {
        G.audio.play('build', { pos: v, pitch: 0.94 + Math.random() * 0.12 });
        if (def.fire && piece.lit) G.audio.play('fireLight', { pos: v, volume: 0.8 });
      }
    }
    let n = 0;
    for (const it in bp.cost) n += bp.cost[it];
    G.craft.addXP(clamp(Math.round(n / 5), 2, 16));
    G.events.emit('structuresChanged', this);
    return true;
  }

  // Why a piece cannot be torn down right now ('' = fine).
  _demolishBlock(p) {
    const kind = p._def.kind;
    if (kind === 'foundation') {
      const s = p._s, c = p._c, x = p.pos.x, z = p.pos.z, y = p.pos.y;
      for (let e = 0; e < 4; e++) {
        const nx = e === 0 ? s : e === 1 ? c : e === 2 ? -s : -c;
        const nz = e === 0 ? c : e === 1 ? -s : e === 2 ? -c : s;
        if (this._wallAt(x + 2 * nx, z + 2 * nz, y, null) && !this._foundationAt(x + 4 * nx, z + 4 * nz, y, p)) return 'Zuerst die Wände entfernen';
      }
      if (this._roofAt(x, z, y + BLD_WALL_H, null)) return 'Zuerst das Dach entfernen';
      const list = this.pieces;
      for (let i = 0; i < list.length; i++) {
        const q = list[i];
        if (q._def.kind !== 'free' || Math.abs(q.pos.y - y) > 0.3) continue;
        const dx = q.pos.x - x, dz = q.pos.z - z;
        if (Math.abs(dx * c - dz * s) <= 2.02 && Math.abs(dx * s + dz * c) <= 2.02 && this._deckAt(q.pos.x, q.pos.z) <= y + 0.01) return 'Zuerst die Einrichtung entfernen';
      }
    } else if (kind === 'wall' || kind === 'roof') {
      if (!this._roofsStable(p)) return 'Trägt noch ein Dach';
    }
    return '';
  }

  // Whether the chest's contents plus the demolish refund fit into the player's bag together (stacks topped up
  // first, then empty slots; currency goes to the wallet). Reuses one Map (called on X only).
  _chestFits(p, bp) {
    const inv = G.inv, need = this._fitMap || (this._fitMap = new Map());
    need.clear();
    const slots = p.inv.slots;
    for (let i = 0; i < slots.length; i++) { const s = slots[i]; if (s && s.count > 0) need.set(s.id, (need.get(s.id) || 0) + s.count); }
    for (const it in bp.cost) {
      const n = Math.floor(bp.cost[it] * BLD_REFUND + 1e-9);
      if (n > 0) need.set(it, (need.get(it) || 0) + n);
    }
    let slotsNeeded = 0;
    for (const [id, total] of need) {
      const def = ITEMS[id];
      if (!def) continue;
      if (def.type === 'currency') continue;                       // the wallet takes it
      const max = def.stack > 0 ? def.stack : 1;
      let room = 0;
      if (max > 1) for (let i = 0; i < inv.size; i++) { const s = inv.slots[i]; if (s && s.id === id && !BLD_hasInst(s)) room += Math.max(0, max - s.count); }   // v6: core tops up plain stacks only
      const rest = total - room;
      if (rest > 0) slotsNeeded += Math.ceil(rest / max);
    }
    need.clear();
    return slotsNeeded <= inv.freeSlots();
  }

  demolishAimed() {
    if (!this._ready) return false;
    const p = this._computeAimed();
    if (!p) { this._fail('Kein Bauteil im Blick'); return false; }
    const why = this._demolishBlock(p);
    if (why) { this._fail(why); return false; }
    const bp = BUILD_PIECES[p.id];
    // a chest hands its contents back first; if they do not fit, it stays. Contents AND the 80 % refund must fit
    // together (checked before anything moves) — otherwise the refund of a just-emptied chest would be thrown away.
    if (p.inv && !p.inv.isEmpty()) {
      if (!this._chestFits(p, bp)) { this._fail('Inventar voll – Inhalt und Material der Truhe passen nicht ins Gepäck'); return false; }
      for (let i = 0; i < p.inv.size; i++) p.inv.transferTo(G.inv, i);
      if (!p.inv.isEmpty()) { this._fail('Inventar voll – die Truhe ist noch nicht leer'); return false; }
    }
    let text = '', rest = null;
    for (const it in bp.cost) {
      const n = Math.floor(bp.cost[it] * BLD_REFUND + 1e-9);      // 80 % (CONTRACT §21.10); epsilon: 0.8 is not exact in binary
      if (!(n > 0)) continue;
      const left = G.inv.add(it, n);
      if (left > 0) (rest || (rest = [])).push({ id: it, count: left });
      if (n - left > 0) text += (text ? ', ' : '') + '+' + (n - left) + ' ' + itemName(it);
    }
    const px = p.pos.x, py = p.pos.y, pz = p.pos.z;
    const v = this._v.set(px, py + 0.5, pz);
    this._dust(px, py + (p._def.kind === 'roof' ? 0.8 : 0.3), pz, p._def.br, 14);
    const wasRoof = p._def.kind === 'roof';
    this._removePiece(p);
    if (wasRoof) this._refreshRoofs();
    // v6 (§23.16): what does not fit goes into a loot bag where the piece stood (after the removal, so a demolished
    // deck no longer counts as the floor under it)
    const bagged = rest ? BLD_dropRefund(px, py, pz, rest) : false;
    if (G.audio) G.audio.play('demolish', { pos: v });
    BLD_notify(bp.name + ' abgerissen' + (text ? ' · ' + text : ''), 'item');
    if (rest) BLD_notify(bagged ? BLD_REFUND_BAG_TXT : 'Inventar voll – ein Teil des Materials ging verloren', 'warn');
    G.events.emit('structuresChanged', this);
    return true;
  }

  _fail(msg) {
    if (!msg) return;
    if (msg !== this._failMsg || this._time - this._failT > 0.9) {
      BLD_notify(msg, 'warn');
      this._failMsg = msg;
      this._failT = this._time;
    }
    if (G.audio) G.audio.play('error', { volume: 0.5 });
  }

  // A few dust puffs (placing / demolishing).
  _dust(x, y, z, radius, n) {
    const sm = this._smoke;
    if (!sm) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * BLD_TAU, r = Math.random() * radius * 0.8;
      sm.spawn(x + Math.cos(a) * r, y + Math.random() * 0.5, z + Math.sin(a) * r, Math.cos(a) * 0.7, 0.3 + Math.random() * 0.5, Math.sin(a) * 0.7,
        0.7 + Math.random() * 0.6, 0.35, 1.1 + Math.random() * 0.5, 0.62, 0.56, 0.47, 0.34, 0);
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // update
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  update(dt) {
    if (!this._ready) return;
    if (!(dt > 0)) dt = 0;
    this._time += dt;
    // the player normally runs the cutaway right before its camera (same-step view); if it did not, it happens here.
    // Either way the flag is cleared for the next step.
    if (!this._cutRan) this.updateCutaway(dt);
    this._cutRan = false;
    if (this._cycleCd > 0) this._cycleCd -= dt;
    const inp = G.input, pl = G.player;
    if (this.active && pl && (pl.dead || pl.mount || pl.boat)) this.exit();
    const gp = inp.gameplay();
    if (gp) {
      if (inp.pressed('KeyB')) this.toggle();
      if (this.active) {
        // Piece selection: every key press is one step. Wheel input is rate-limited – a trackpad swipe or a
        // free-spinning wheel sends dozens of wheel events (one per frame) and would spin through the whole bar:
        // a single notch steps at once, an uninterrupted stream of events steps slowly.
        let dir = 0;
        if (inp.pressed('ArrowRight') || inp.pressed('BracketRight')) dir = 1;
        else if (inp.pressed('ArrowLeft') || inp.pressed('BracketLeft')) dir = -1;
        else if (inp.wheel !== 0 && this._cycleCd <= 0) {
          dir = inp.wheel > 0 ? 1 : -1;
          this._cycleCd = this._wheelGap < 0.06 ? BLD_CYCLE_CD_STREAM : BLD_CYCLE_CD;
        }
        if (dir) this.cycle(dir);
        if (inp.pressed('KeyR')) this.rotate();
        if (inp.pressed('KeyX')) this.demolishAimed();
        if (inp.pressed('Mouse2')) this.tryPlace();
      }
    }
    this._wheelGap = inp.wheel !== 0 ? 0 : (this._wheelGap < 1 ? this._wheelGap + dt : 1);
    if (this.active && gp) this._updateGhost(dt);
    else {
      if (this._ghost && this._ghost.visible) { this._ghost.visible = false; this._ghostFresh = true; }
      if (this._hl.visible) this._hl.visible = false;
      if (this._hlFill.visible) this._hlFill.visible = false;
      if (this.aimedBlock !== '') { this.aimedBlock = ''; this._aimedLast = null; }
    }
    if (this._pops.length) this._updatePops(dt);
    if (this._anims.length) this._updateAnims(dt);
    this._updateFires(dt);
    if (this._altars.length) this._updateAltars(dt);
  }

  // Rune altars: glow pulse / ember flame of every altar within BLD_ALTAR_RANGE of the player, flare after a ritual.
  _updateAltars(dt) {
    const list = this._altars, pl = G.player;
    const ref = pl && pl.pos ? pl.pos : (G.camera ? G.camera.position : null);
    const o = this._altarOpt, t = this._time, R2 = BLD_ALTAR_RANGE * BLD_ALTAR_RANGE, N2 = BLD_ALTAR_NEAR * BLD_ALTAR_NEAR;
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      if (p._flare > 0) { p._flare -= dt / BLD_ALTAR_FLARE_T; if (p._flare < 0) p._flare = 0; }
      const a = p._altar;
      if (!a || p._altarOff || !ref || typeof a.update !== 'function') continue;
      const dx = p.pos.x - ref.x, dz = p.pos.z - ref.z, d2 = dx * dx + dz * dz;
      if (d2 > R2) continue;
      o.flare = p._flare;
      o.near = d2 <= N2;
      try { a.update(dt, t, o); }
      catch (err) { p._altarOff = true; }                 // a broken look stays static instead of throwing every frame
    }
  }

  // 'ritualDone' { creature, elem, x, z }: every own altar within BLD_ALTAR_FLARE_R of the ritual flares up.
  _onRitualDone(e) {
    if (!e || typeof e !== 'object') return;
    let x = BLD_num(e.x, NaN), z = BLD_num(e.z, NaN);
    if (!(x === x) || !(z === z)) {
      const c = e.creature, cp = c && c.pos;
      if (!cp) return;
      x = BLD_num(cp.x, NaN); z = BLD_num(cp.z, NaN);
      if (!(x === x) || !(z === z)) return;
    }
    const list = this._altars, r2 = BLD_ALTAR_FLARE_R * BLD_ALTAR_FLARE_R;
    for (let i = 0; i < list.length; i++) {
      const p = list[i], dx = p.pos.x - x, dz = p.pos.z - z;
      if (dx * dx + dz * dz <= r2) p._flare = 1;
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // cutaway view: inside an own building its roofs disappear and its walls fold down to knee height (visual only –
  // collide() and the default raycast() keep the full walls). V toggles it manually.
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // Runs once per simulation step (a second call in the same step is a no-op): V key, inside detection, animation.
  // The player calls it right before its camera, so the camera sees this step's wall heights.
  updateCutaway(dt) {
    if (this._cutRan || !this._ready) return;
    this._cutRan = true;
    if (!(dt > 0)) dt = 0;
    if (this._compDirty) this._buildComps();
    const inp = G.input, pl = G.player, st = G.state;
    if (inp && inp.gameplay() && inp.pressed('KeyV')) this.toggleCutaway();

    // where is the player? (riding counts like walking: the animal's feet; in a boat / dead / before the start: nowhere)
    const ok = !!(st.started && pl && pl.pos && !pl.dead && !pl.boat);
    const src = ok ? (pl.mount && pl.mount.pos ? pl.mount.pos : pl.pos) : null;
    const comps = this._comps;
    if (!comps.length) { this._cutIn = null; this._cutFull = null; this._cutOpen = null; this._cutHold = null; return; }
    const f = src ? this._cutProbe(src.x, src.y, src.z) : null;
    let cur = this._cutIn;
    if (cur && (cur._dead || !cur._comp)) cur = this._cutIn = null;
    if (f) {
      // enter at once (also straight from one building into the next)
      if (cur && cur._comp !== f._comp) this._cutLeft(cur);
      this._cutIn = f;
      this._cutLeave = BLD_CUT_LEAVE;
    } else if (cur) {
      this._cutLeave -= dt;
      if (!src || this._cutLeave <= 0 || this._compDist(cur._comp, src.x, src.z) > BLD_CUT_OUT) this._cutLeft(cur);
    }
    // a building opened from outside closes again far away
    const open = this._cutOpen;
    if (open && (open._dead || !open._comp || (src && this._compDist(open._comp, src.x, src.z) > BLD_CUT_FAR))) this._cutOpen = null;
    if (this._cutFull && (this._cutFull._dead || !this._cutFull._comp)) this._cutFull = null;
    // a building the player just left stays open while its full walls / roof would stand in the camera arm
    const hold = this._cutHold;
    if (hold && (hold._dead || !hold._comp || hold._comp === (this._cutIn && this._cutIn._comp) || !this._cutArmBlocked(hold._comp))) this._cutHold = null;

    // targets + animation (only buildings that are moving are touched). Walls fold over BLD_CUT_T; roofs vanish at once
    // when the fold starts (they never sweep through the room / the camera) and settle back from above while the walls
    // finish rising (the roof stays above the wall tops all the way).
    const step = dt / BLD_CUT_T, rstep = dt / BLD_CUT_ROOF_T;
    for (let i = 0; i < comps.length; i++) {
      const c = comps[i], want = this._cutWant(c) ? 1 : 0;
      c.target = want;
      if (want === 1) {
        if (c.k === 1 && c.rv === 0) continue;
        c.rv = 0;
        c.k = Math.min(1, c.k + step);
      } else {
        if (c.k === 0 && c.rv === 1) continue;
        if (c.k > 0) c.k = Math.max(0, c.k - step);
        if (c.k <= BLD_CUT_ROOF_K) c.rv = Math.min(1, c.rv + rstep);
      }
      this._cutApply(c);
    }
  }

  // Would the full-height walls / roofs of building c stand in the camera arm (pivot → desired lens position)?
  _cutArmBlocked(c) {
    const pl = G.player;
    if (!pl || typeof pl.cameraArm !== 'function') return false;
    const len = pl.cameraArm(this._armO, this._armD);
    if (!(len > 0)) return false;
    const o = this._armO, d = this._armD, L = c.walls, R = c.roofs;
    for (let pass = 0; pass < 2; pass++) {
      const list = pass ? R : L;
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        if (p._dead) continue;
        const dx = p.pos.x - o.x, dz = p.pos.z - o.z, r = len + p._def.br + 1;
        if (dx * dx + dz * dz > r * r) continue;
        if (this._rayPiece(p, o.x, o.y, o.z, d.x, d.y, d.z, len, BLD_CUT_ARM_PAD, false) <= len) return true;
      }
    }
    return false;
  }

  // Should this building be cut right now?
  _cutWant(c) {
    if (this.active) return false;                                  // build mode: the player must see what he builds
    const pl = G.player;
    if (!pl || pl.dead || !G.state.started) return false;
    if (this._cutFull && this._cutFull._comp === c) return false;
    if (this._cutOpen && this._cutOpen._comp === c) return true;
    if (this._cutHold && this._cutHold._comp === c) return true;
    return this.cutawayAuto && !!this._cutIn && this._cutIn._comp === c;
  }

  _cutLeft(f) {
    const c = f._comp;
    if (this._cutFull && this._cutFull._comp === c) this._cutFull = null;
    // was it open (or opening)? keep it so while the camera arm still crosses it (checked every step in updateCutaway)
    else if (c && c.target === 1 && !(this._cutOpen && this._cutOpen._comp === c)) this._cutHold = f;
    this._cutIn = null;
    this._cutLeave = 0;
  }

  // Foundation of an enclosed building cell the feet at (x, y, z) stand on (deck top − 0.3 … + 1.5 m), or null.
  // Enclosed = a roof covers the cell or at least 2 of its 4 edges carry walls.
  _cutProbe(x, y, z) {
    if (!this._found.length) return null;
    const list = this._hash.get(BLD_key(x, z));
    if (!list) return null;
    let best = null;
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      if (p._def.kind !== 'foundation' || !p._comp) continue;
      const top = p.pos.y;
      if (y < top - 0.3 || y > top + 1.5) continue;
      const dx = x - p.pos.x, dz = z - p.pos.z;
      const lx = dx * p._c - dz * p._s, lz = dx * p._s + dz * p._c;
      if (lx > 2.02 || lx < -2.02 || lz > 2.02 || lz < -2.02) continue;
      if (!p._roof && p._nw < 2) continue;
      if (!best || top > best.pos.y) best = p;
    }
    return best;
  }

  // Horizontal distance from (x, z) to the nearest deck of a building (0 on a deck).
  _compDist(c, x, z) {
    const F = c.found;
    let best = Infinity;
    for (let i = 0; i < F.length; i++) {
      const p = F[i], dx = x - p.pos.x, dz = z - p.pos.z;
      let lx = dx * p._c - dz * p._s, lz = dx * p._s + dz * p._c;
      lx = (lx < 0 ? -lx : lx) - BLD_HALF; lz = (lz < 0 ? -lz : lz) - BLD_HALF;
      if (lx < 0) lx = 0;
      if (lz < 0) lz = 0;
      const d = lx * lx + lz * lz;
      if (d < best) best = d;
    }
    return Math.sqrt(best);
  }

  // Applies a building's cut progress to its walls (door leaves are children and follow) and roofs.
  // c.k: wall fold 0 (full) … 1 (knee-high); c.rv: roof 0 (hidden) … 1 (in place; between: settling from above).
  _cutApply(c) {
    const k = c.k, e = k * k * (3 - 2 * k);
    const cs = 1 - e * (1 - BLD_CUT_S);
    const W = c.walls, R = c.roofs;
    for (let i = 0; i < W.length; i++) {
      const p = W[i];
      p._cut = k; p._cs = cs;
      if (p._pop < 0) this._xform(p, 1, 1);
    }
    const rv = c.rv, hidden = rv <= 0, u = 1 - rv, ry = hidden ? 0 : BLD_CUT_ROOF_LIFT * u * u;
    for (let i = 0; i < R.length; i++) {
      const p = R[i];
      p._cut = hidden ? 1 : 0; p._ry = ry;
      if (p.mesh) p.mesh.visible = !hidden;                         // hidden: not drawn, no sun shadow
      if (p._pop < 0) this._xform(p, 1, 1);
    }
  }

  // Groups the foundations into buildings (edge neighbours ≈ 4 m apart, decks within 1.5 m) and hangs the walls on their
  // edges and the roofs over / next to their cells on them. Runs after place / demolish / load (allocates; rare).
  _buildComps() {
    this._compDirty = false;
    const F = this._found, W = this._walls, R = this._roofs, comps = this._comps, stack = this._stack;
    comps.length = 0;
    for (let i = 0; i < F.length; i++) { const f = F[i]; f._comp = null; f._roof = null; f._nw = 0; }
    for (let i = 0; i < W.length; i++) W[i]._comp = null;
    for (let i = 0; i < R.length; i++) R[i]._comp = null;
    for (let i = 0; i < F.length; i++) {
      const f0 = F[i];
      if (f0._comp) continue;
      const c = { found: [f0], walls: [], roofs: [], k: 0, rv: 1, target: 0 };
      f0._comp = c;
      comps.push(c);
      stack.length = 0;
      stack.push(f0);
      while (stack.length) {
        const a = stack.pop();
        for (let j = 0; j < F.length; j++) {
          const b = F[j];
          if (b._comp) continue;
          const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, dy = b.pos.y - a.pos.y;
          if (dy > 1.5 || dy < -1.5 || Math.abs(dx * dx + dz * dz - 16) > 2.5) continue;
          b._comp = c; c.found.push(b); stack.push(b);
        }
      }
    }
    // walls on a deck edge (inner walls count for both cells)
    for (let i = 0; i < W.length; i++) {
      const w = W[i];
      for (let j = 0; j < F.length; j++) {
        const f = F[j], dy = w.pos.y - f.pos.y;
        if (dy > 0.6 || dy < -0.6) continue;
        const dx = w.pos.x - f.pos.x, dz = w.pos.z - f.pos.z;
        if (Math.abs(dx * dx + dz * dz - 4) > 0.5) continue;
        f._nw++;
        if (!w._comp) { w._comp = f._comp; f._comp.walls.push(w); }
      }
    }
    // roofs: over a cell of the building, else carried by its walls, else by a neighbouring roof of it
    for (let i = 0; i < R.length; i++) {
      const r = R[i], ry = r.pos.y - BLD_WALL_H;
      for (let j = 0; j < F.length; j++) {
        const f = F[j];
        if (Math.abs(f.pos.x - r.pos.x) < 0.35 && Math.abs(f.pos.z - r.pos.z) < 0.35 && Math.abs(f.pos.y - ry) < 0.6) {
          f._roof = r;
          if (!r._comp) { r._comp = f._comp; f._comp.roofs.push(r); }
        }
      }
    }
    for (let pass = 0; pass < R.length; pass++) {
      let changed = false;
      for (let i = 0; i < R.length; i++) {
        const r = R[i];
        if (r._comp) continue;
        let c = null;
        for (let j = 0; j < W.length && !c; j++) {
          const w = W[j];
          if (!w._comp || Math.abs(w.pos.y - (r.pos.y - BLD_WALL_H)) > 0.6) continue;
          const dx = w.pos.x - r.pos.x, dz = w.pos.z - r.pos.z;
          if (Math.abs(dx * dx + dz * dz - 4) < 0.5) c = w._comp;
        }
        for (let j = 0; j < R.length && !c; j++) {
          const q = R[j];
          if (!q._comp || Math.abs(q.pos.y - r.pos.y) > 0.6) continue;
          const dx = q.pos.x - r.pos.x, dz = q.pos.z - r.pos.z;
          if (Math.abs(dx * dx + dz * dz - 16) < 2.5) c = q._comp;
        }
        if (c) { r._comp = c; c.roofs.push(r); changed = true; }
      }
      if (!changed) break;
    }
    // keep the progress of pieces that were already folded (rebuild while cut) and bring newcomers in line
    for (let i = 0; i < comps.length; i++) {
      const c = comps[i];
      let k = 0, rv = 1;
      for (let j = 0; j < c.walls.length; j++) if (c.walls[j]._cut > k) k = c.walls[j]._cut;
      for (let j = 0; j < c.roofs.length; j++) {
        const r = c.roofs[j];
        if (r._cut > 0) rv = 0;
        else if (r._ry > 0) { const v = 1 - Math.sqrt(r._ry / BLD_CUT_ROOF_LIFT); if (v < rv) rv = v; }
      }
      if (k > BLD_CUT_ROOF_K) rv = 0;                               // walls still folded: roofs stay hidden
      c.k = k; c.rv = rv;
      if (k > 0 || rv < 1) this._cutApply(c);
    }
    // pieces that left every building (orphans) stand at full height
    for (let i = 0; i < W.length; i++) if (!W[i]._comp && W[i]._cut > 0) this._cutReset(W[i]);
    for (let i = 0; i < R.length; i++) if (!R[i]._comp && (R[i]._cut > 0 || R[i]._ry > 0)) this._cutReset(R[i]);
  }

  _cutReset(p) {
    p._cut = 0; p._cs = 1; p._ry = 0;
    if (p.mesh) p.mesh.visible = true;
    if (p._pop < 0) this._xform(p, 1, 1);
  }

  // V: inside a building → full view ⇄ cutaway for it; outside → opens the nearest own building within 15 m / closes it.
  // Returns true when a building is cut afterwards.
  toggleCutaway() {
    if (!this._ready) return false;
    if (this._compDirty) this._buildComps();
    if (this.active) { BLD_notify('Im Baumodus zeigen Gebäude immer Dach und Wände', 'info'); return false; }
    const pl = G.player;
    if (!pl || !pl.pos || pl.dead) return false;
    const held = this._cutHold && this._cutHold._comp ? this._cutHold : null;
    this._cutHold = null;                                          // an explicit choice ends the camera hold
    const in0 = this._cutIn && !this._cutIn._dead ? this._cutIn : null;
    if (held && !(in0 && in0._comp) && !(this._cutOpen && this._cutOpen._comp === held._comp)) {
      // just walked out and the building is still open for the camera: V closes it
      BLD_notify('Schnittansicht aus – volle Ansicht', 'info');
      if (G.audio) G.audio.play('ui', { volume: 0.4, pitch: 0.9 });
      return false;
    }
    if (in0 && in0._comp) {
      const c = in0._comp;
      if (this._cutWant(c)) {
        // opened by V (automatic mode off): closing it is enough; the automatic cut needs the full-view override
        if (this._cutOpen && this._cutOpen._comp === c) {
          this._cutOpen = null;
          if (this.cutawayAuto) this._cutFull = in0;
        } else this._cutFull = in0;
        BLD_notify('Schnittansicht aus – volle Ansicht', 'info');
        if (G.audio) G.audio.play('ui', { volume: 0.4, pitch: 0.9 });
        return false;
      }
      this._cutFull = null;
      if (!this.cutawayAuto) this._cutOpen = in0;
      BLD_notify('Schnittansicht: Dach und Wände ausgeblendet', 'info');
      if (G.audio) G.audio.play('ui', { volume: 0.4, pitch: 1.1 });
      return true;
    }
    if (this._cutOpen) {
      this._cutOpen = null;
      BLD_notify('Schnittansicht aus – volle Ansicht', 'info');
      if (G.audio) G.audio.play('ui', { volume: 0.4, pitch: 0.9 });
      return false;
    }
    const src = pl.mount && pl.mount.pos ? pl.mount.pos : pl.pos;
    let best = null, bd = BLD_CUT_NEAR;
    for (let i = 0; i < this._comps.length; i++) {
      const c = this._comps[i];
      if (!c.walls.length && !c.roofs.length) continue;              // a bare deck has nothing to cut
      const d = this._compDist(c, src.x, src.z);
      if (d <= bd) { bd = d; best = c; }
    }
    if (!best) { BLD_notify('Kein eigenes Gebäude in der Nähe', 'info'); return false; }
    this._cutOpen = best.found[0];
    if (this._cutFull && this._cutFull._comp === best) this._cutFull = null;
    BLD_notify('Schnittansicht: Dach und Wände ausgeblendet', 'info');
    if (G.audio) G.audio.play('ui', { volume: 0.4, pitch: 1.1 });
    return true;
  }

  // Read-only snapshot of the cutaway (one reused object): inside = the player counts as inside a building,
  // active = some building is (being) cut, k = progress of the building the player is in / opened, pieces = its piece count.
  cutawayState() {
    const s = this._cutState, f = this._cutIn && this._cutIn._comp ? this._cutIn : (this._cutOpen && this._cutOpen._comp ? this._cutOpen : null);
    s.inside = !!(this._cutIn && this._cutIn._comp);
    let any = false;
    for (let i = 0; i < this._comps.length; i++) if (this._comps[i].k > 0 || this._comps[i].rv < 1 || this._comps[i].target > 0) { any = true; break; }
    s.active = any;
    s.hold = !!(this._cutHold && this._cutHold._comp);
    s.k = f ? f._comp.k : 0;
    s.pieces = f ? f._comp.found.length + f._comp.walls.length + f._comp.roofs.length : 0;
    return s;
  }

  _updateGhost(dt) {
    const pl = this._computePlacement();
    this.ghostValid = pl.valid;
    this.ghostReason = pl.reason;
    const g = this._ghostFor(this.selected);
    if (g !== this._ghost) {
      if (this._ghost) this._ghost.visible = false;
      this._ghost = g;
      this._ghostFresh = true;
    }
    if (g) {
      if (this._ghostFresh || !g.visible) {
        g.position.set(pl.x, pl.y, pl.z);
        g.rotation.y = pl.rot;
        this._ghostFresh = false;
      } else {
        // magnetic glide towards the snap point
        const k = 1 - Math.exp(-(pl.snapped ? 22 : 40) * dt);
        const gp = g.position;
        gp.x += (pl.x - gp.x) * k; gp.y += (pl.y - gp.y) * k; gp.z += (pl.z - gp.z) * k;
        g.rotation.y += angleDiff(g.rotation.y, pl.rot) * (1 - Math.exp(-26 * dt));
      }
      g.visible = true;
      const m = g === this._ghosts.karve ? this._ghostMatShip : this._ghostMat;
      m.color.setHex(pl.valid ? 0x5fe08a : 0xe8503e);
      m.opacity = 0.43 + 0.13 * Math.sin(this._time * 5.2);
    }
    // demolish target: red outline + pulsing translucent box; amber while it cannot be torn down (aimedBlock = why)
    const aimed = this._computeAimed();
    this.aimed = aimed;
    const hl = this._hl, fill = this._hlFill;
    if (aimed) {
      const d = aimed._def;
      const y0 = d.kind === 'foundation' ? d.y0 : 0;
      hl.position.set(aimed.pos.x, aimed.pos.y + (y0 + d.y1) * 0.5, aimed.pos.z);
      hl.rotation.y = aimed.rotY;
      hl.scale.set(d.hx * 2 + 0.08, d.y1 - y0 + 0.08, Math.max(d.hz, 0.14) * 2 + 0.08);
      fill.position.copy(hl.position);
      fill.rotation.y = hl.rotation.y;
      fill.scale.copy(hl.scale);
      if (aimed !== this._aimedLast || this._aimedDirty) {
        this.aimedBlock = this._demolishBlock(aimed);
        this._aimedLast = aimed;
        this._aimedDirty = false;
      }
      const blocked = this.aimedBlock !== '';
      hl.material.color.setHex(blocked ? BLD_HL_BLOCK : BLD_HL_RED);
      fill.material.color.setHex(blocked ? BLD_HL_BLOCK : BLD_HL_FILL);
      fill.material.opacity = BLD_HL_FILL_OP + BLD_HL_FILL_PULSE * Math.sin(this._time * 6.3);
      hl.visible = true;
      fill.visible = true;
    } else {
      if (hl.visible) hl.visible = false;
      if (fill.visible) fill.visible = false;
      this.aimedBlock = '';
      this._aimedLast = null;
    }
    // reason prompt (the player refreshes its own prompt a few times per second, so ours is re-sent every frame)
    const ui = G.ui;
    if (ui && typeof ui.setPrompt === 'function') {
      if (!pl.valid && pl.reason) {
        ui.setPrompt(pl.reason);
        this._promptOn = true;
      } else if (this._promptOn) {
        this._promptOn = false;
        const it = G.player && G.player.interactTarget;
        ui.setPrompt(it && it.label ? it.label : null);
      }
    }
  }

  _updatePops(dt) {
    const pops = this._pops;
    for (let i = pops.length - 1; i >= 0; i--) {
      const p = pops[i];
      p._pop += dt / 0.24;
      if (p._pop >= 1 || !p.mesh) {
        p._pop = -1;
        this._xform(p, 1, 1);
        pops.splice(i, 1);
        continue;
      }
      const t = p._pop, e = 1 - (1 - t) * (1 - t);
      const sc = 0.9 + 0.1 * e + 0.05 * Math.sin(t * Math.PI);
      this._xform(p, sc, 0.94 + 0.06 * e + 0.04 * Math.sin(t * Math.PI));
    }
  }

  // Writes a piece's transform: placement pop (sx, sy) combined with its cutaway state (walls: vertical scale anchored
  // on the deck; roofs: lift while settling back onto the walls).
  _xform(p, sx, sy) {
    const m = p.mesh;
    if (!m) return;
    if (p._def.kind === 'roof') {
      m.position.y = p.pos.y + (p._ry > 0 ? p._ry : 0);
      m.scale.set(sx, sy, sx);
    } else m.scale.set(sx, sy * (p._cs !== undefined ? p._cs : 1), sx);
    m.updateMatrix();
  }

  _updateAnims(dt) {
    const list = this._anims;
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      let done = true;
      if (p._door) {
        const target = p.open ? 1 : 0;
        if (p._doorT !== target) {
          const step = dt * 2.8;
          p._doorT = p._doorT < target ? Math.min(target, p._doorT + step) : Math.max(target, p._doorT - step);
          done = p._doorT === target;
        }
        const t = p._doorT, e = t * t * (3 - 2 * t);
        p._door.rotation.y = -p._doorDir * e * 1.75;
      } else if (p._lid) {
        if (p._lidOpen) {
          p._lidHold += dt;
          // the lid falls shut again once the chest panel is closed
          if (p._lidHold > 0.5 && !G.state.menuOpen) p._lidOpen = false;
        }
        const target = p._lidOpen ? 1 : 0;
        if (p._lidT !== target) {
          const step = dt * (p._lidOpen ? 3.2 : 2.4);
          p._lidT = p._lidT < target ? Math.min(target, p._lidT + step) : Math.max(target, p._lidT - step);
        }
        done = !p._lidOpen && p._lidT === 0;
        const t = p._lidT, e = t * t * (3 - 2 * t);
        p._lid.rotation.x = -e * 1.2;
      }
      if (done) list.splice(i, 1);
    }
  }

  // Flames, particles and the light pool.
  _updateFires(dt) {
    const fires = this._fires, time = this._time;
    const pl = G.player;
    const ref = pl && pl.pos ? pl.pos : G.camera.position;
    const night = clamp(G.world.nightFactor(), 0, 1);

    // which fires get one of the 6 lights? (re-evaluated a few times per second, with fades)
    this._lightTimer -= dt;
    if (this._lightTimer <= 0) {
      this._syncStatic();
      this._lightTimer = 0.25;
      this._assignLights(ref);
    }

    for (let i = 0; i < fires.length; i++) {
      const p = fires[i], fl = p._fl;
      if (!fl) continue;                       // village fire: light and warmth only, the world draws its flames
      if (!p.lit) { if (fl.visible) fl.visible = false; continue; }
      const dx = p._lx - ref.x, dz = p._lz - ref.z, d2 = dx * dx + dz * dz;
      if (d2 > 22500) { if (fl.visible) fl.visible = false; continue; }      // beyond the fog
      if (!fl.visible) fl.visible = true;
      const f = p._fire, kids = fl.children;
      for (let k = 0; k < kids.length; k++) {
        const m = kids[k], sp = f.flames[k];
        const t = time * (1 + k * 0.17) + p._seed + k * 1.9;
        const a = Math.sin(t * 9.1) * 0.5 + Math.sin(t * 15.7 + 1.3) * 0.3 + Math.sin(t * 4.3 + 0.7) * 0.2;
        const w = sp[3] * 2;
        m.scale.set(w * (1 + a * 0.14), sp[4] * (1 + a * 0.3 + Math.sin(t * 6.3) * 0.12), w * (1 - a * 0.11));
        m.rotation.y = t * sp[6];
        m.rotation.z = Math.sin(t * 7.4) * 0.11;
        m.rotation.x = Math.sin(t * 5.9 + 2) * 0.09;
      }
      if (d2 < 4900 && dt > 0) this._emit(p, f, dt);
    }

    // lights
    const slots = this._slots, lights = this._lights;
    const dayK = 0.25 + 0.75 * night;          // by day a fire barely tints its surroundings
    for (let i = 0; i < slots.length; i++) {
      const sl = slots[i], L = lights[i], p = sl.piece;
      const want = p && sl.keep && p.lit && !p._dead ? 1 : 0;
      sl.k = damp(sl.k, want, want ? 5 : 9, dt);
      if (dt <= 0 && want) sl.k = Math.max(sl.k, 0.001);
      if (!p || sl.k < 0.004) {
        if (!want) { sl.piece = null; sl.k = 0; }
        if (L.intensity !== 0) L.intensity = 0;
        continue;
      }
      const f = p._fire, t = time + p._seed * 3.1;
      const flick = 0.84 + 0.09 * Math.sin(t * 10.7) + 0.05 * Math.sin(t * 23.3 + 1.1) + 0.04 * Math.sin(t * 37.9 + 4) + 0.03 * Math.sin(t * 3.1);
      L.position.set(p._lx + Math.sin(t * 13.1) * 0.05, p._ly + Math.sin(t * 17.7 + 2) * 0.04, p._lz + Math.sin(t * 11.3 + 4) * 0.05);
      L.intensity = f.intensity * sl.k * flick * dayK;
    }

    const bright = 1 - 0.72 * night;
    this._smoke.update(dt, bright, 0.22, 0.1);
    this._sparks.update(dt, 1, 0.22, 0.1);
  }

  _assignLights(ref) {
    const fires = this._fires, near = this._near, nd = this._nearD;
    let n = 0;
    for (let i = 0; i < fires.length; i++) {
      const p = fires[i];
      if (!p.lit) continue;
      const dx = p._lx - ref.x, dy = p._ly - ref.y, dz = p._lz - ref.z;
      // weaker fires give way to stronger ones at similar distances
      const d = (dx * dx + dy * dy + dz * dz) * (p._fire.intensity < 40 ? 1.6 : 1);
      if (d > 32400) continue;
      let k = n < BLD_LIGHTS ? n : BLD_LIGHTS - 1;
      if (n >= BLD_LIGHTS && d >= nd[k]) continue;
      while (k > 0 && nd[k - 1] > d) { nd[k] = nd[k - 1]; near[k] = near[k - 1]; k--; }
      nd[k] = d; near[k] = p;
      if (n < BLD_LIGHTS) n++;
    }
    for (let i = n; i < BLD_LIGHTS; i++) near[i] = null;
    const slots = this._slots;
    // keep lights that are already on one of the nearest fires
    for (let i = 0; i < slots.length; i++) {
      const sl = slots[i];
      sl.keep = false;
      if (!sl.piece) continue;
      for (let k = 0; k < n; k++) {
        if (near[k] === sl.piece) { sl.keep = true; near[k] = null; break; }
      }
    }
    // hand free lights to the remaining fires
    for (let k = 0; k < n; k++) {
      const p = near[k];
      if (!p) continue;
      for (let i = 0; i < slots.length; i++) {
        const sl = slots[i];
        if (sl.piece) continue;
        const L = this._lights[i], f = p._fire;
        sl.piece = p; sl.keep = true; sl.k = 0;
        L.color.setHex(f.color);
        L.distance = f.dist;
        L.decay = f.decay;
        L.position.set(p._lx, p._ly, p._lz);
        break;
      }
      near[k] = null;
    }
  }

  _emit(p, f, dt) {
    p._emS += f.smokeRate * dt;
    while (p._emS >= 1) {
      p._emS -= 1;
      const g = f.smokeGrey * (0.85 + Math.random() * 0.3), sz = f.smokeSize * (0.8 + Math.random() * 0.4);
      this._smoke.spawn(p._sx + (Math.random() - 0.5) * sz * 0.6, p._sy, p._sz + (Math.random() - 0.5) * sz * 0.6,
        (Math.random() - 0.5) * 0.3, f.smokeUp * (0.8 + Math.random() * 0.4), (Math.random() - 0.5) * 0.3,
        f.smokeLife * (0.8 + Math.random() * 0.4), sz, sz + f.smokeGrow * (0.8 + Math.random() * 0.4), g, g, g * 1.04, f.smokeAlpha, f.smokeWarm);
    }
    p._emP += f.sparkRate * dt * (0.4 + Math.random() * 1.2);
    while (p._emP >= 1) {
      p._emP -= 1;
      const a = Math.random() * BLD_TAU, r = Math.random() * f.sparkR, sz = 0.05 + Math.random() * 0.05;
      this._sparks.spawn(p._px + Math.cos(a) * r, p._py + Math.random() * 0.2, p._pz + Math.sin(a) * r,
        Math.cos(a) * 0.5 * Math.random(), f.sparkUp * (0.6 + Math.random() * 0.7), Math.sin(a) * 0.5 * Math.random(),
        0.6 + Math.random() * 1.0, sz, sz * 0.4, 1, 0.62 + Math.random() * 0.25, 0.2, 0.95, 0);
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // queries used by other systems
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // Top of a foundation under (x, z) that a body with its feet at y can stand on / step onto, else -Infinity.
  // Decks up to BLD_STEP above the feet are returned directly; higher ones (up to BLD_ASSIST) are climbed in
  // increments of BLD_ASSIST_INC per call, so walking against a deck edge lifts the walker onto it.
  getFloorHeight(x, z, y) {
    if (!this._found.length) return -Infinity;
    const list = this._hash.get(BLD_key(x, z));
    if (!list) return -Infinity;
    const yy = y === y && y !== undefined && y !== null ? y : Infinity;
    let best = -Infinity;
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      if (p._def.kind !== 'foundation') continue;
      const dx = x - p.pos.x, dz = z - p.pos.z;
      const lx = dx * p._c - dz * p._s, lz = dx * p._s + dz * p._c;
      if (lx > 2.02 || lx < -2.02 || lz > 2.02 || lz < -2.02) continue;
      const top = p.pos.y, d = top - yy;
      let h;
      if (d <= BLD_STEP) h = top;
      else if (d <= BLD_ASSIST) h = yy + BLD_ASSIST_INC;
      else continue;
      if (h > best) best = h;
    }
    return best;
  }

  // Pushes pos (xz) out of walls, palisades, closed doors, stations, chests, beds and the flanks of tall decks.
  collide(pos, radius) {
    if (!pos || !this.pieces.length) return false;
    const list = this._hash.get(BLD_key(pos.x, pos.z));
    if (!list) return false;
    const r = radius > 0 ? radius : 0, py = pos.y === pos.y ? pos.y : 0;
    // tiny probes (arrows) are points, everything else is a standing body
    const point = r < 0.2, bh = point ? 0.1 : BLD_BODY_H;
    let pushed = false;
    for (let pass = 0; pass < 2; pass++) {
      let any = false;
      for (let i = 0; i < list.length; i++) {
        const p = list[i], def = p._def, base = p.pos.y;
        if (def.kind === 'foundation') {
          // only a wall for bodies that can neither step onto the deck nor walk under it; points must hit the slab
          if (point) { if (py >= base || py + bh <= base - BLD_DECK_T) continue; }
          else if (py >= base - BLD_ASSIST || py + bh <= base - BLD_DECK_T) continue;
          if (BLD_pushBox(pos, r, p, 0, 0, BLD_HALF, BLD_HALF)) any = true;
          continue;
        }
        if (py >= base + def.y1 - 0.05 || py + bh <= base + def.y0) continue;
        if (def.circle) {
          const dx = pos.x - p.pos.x, dz = pos.z - p.pos.z, rr = def.circle + r, d2 = dx * dx + dz * dz;
          if (d2 >= rr * rr) continue;
          const d = Math.sqrt(d2);
          if (d > 1e-6) { const k = rr / d; pos.x = p.pos.x + dx * k; pos.z = p.pos.z + dz * k; }
          else pos.x = p.pos.x + rr;
          any = true;
          continue;
        }
        const boxes = def.boxes;
        if (boxes) {
          for (let k = 0; k < boxes.length; k++) {
            const b = boxes[k];
            if (BLD_pushBox(pos, r, p, b[0], b[1], b[2], b[3])) any = true;
          }
        }
        if (def.door && p._doorT < 0.5) {
          const b = def.door;
          if (BLD_pushBox(pos, r, p, b[0], b[1], b[2], b[3])) any = true;
        }
      }
      if (!any) break;
      pushed = true;
    }
    return pushed;
  }

  // First solid structure surface along a ray (third-person camera arm, arrows): walls (window walls count as closed),
  // door frames, closed doors, palisades, deck slabs, roof slopes with their gable / back panels, and free-standing
  // solid pieces that are at least `minH` tall. (ox, oy, oz) = origin, (dx, dy, dz) = unit direction; `pad` keeps
  // that much clearance around every surface. Returns the distance (0 … maxT) or Infinity.
  // view = true (camera only): what is SEEN counts – roofs of a building in cutaway view are ignored, its walls / door
  // frames / door leaves only count up to their current visual height. The default (physics: arrows, line of sight)
  // always tests the full pieces.
  raycast(ox, oy, oz, dx, dy, dz, maxT, pad = 0, minH = 0, view = false) {
    const list = this.pieces;
    if (!list.length || !(maxT > 0)) return Infinity;
    if (!(pad > 0)) pad = 0;
    const mx = ox + dx * maxT * 0.5, mz = oz + dz * maxT * 0.5, half = maxT * 0.5 + pad + 0.6;
    let best = Infinity;
    for (let i = 0; i < list.length; i++) {
      const p = list[i], def = p._def, reach = half + def.br;
      const qx = p.pos.x - mx, qz = p.pos.z - mz;
      if (qx > reach || qx < -reach || qz > reach || qz < -reach) continue;
      if (def.kind === 'free' && (!def.solid || def.y1 < minH)) continue;
      const t = this._rayPiece(p, ox, oy, oz, dx, dy, dz, best < maxT ? best : maxT, pad, view);
      if (t < best) best = t;
    }
    return best <= maxT ? best : Infinity;
  }

  // One piece of raycast(): distance along the ray to its (padded) surfaces, or Infinity beyond lim.
  // view: a hidden roof is skipped; the walls of a building that is (being) cut count at knee height with less clearance
  // (they are folding down anyway – the lens must not be caught by a wall that is on its way down), walls that are
  // rising again at their current height.
  _rayPiece(p, ox, oy, oz, dx, dy, dz, lim, pad, view) {
    const def = p._def, kind = def.kind;
    let ys = 1;
    if (view) {
      if (kind === 'roof') { if (p._cut > 0) return Infinity; }
      else if (kind === 'wall') {
        if (p._comp && p._comp.target === 1) { ys = BLD_CUT_S; if (pad > BLD_CUT_KNEE_PAD) pad = BLD_CUT_KNEE_PAD; }
        else if (p._cut > 0) ys = p._cs;
      }
    }
    const k = BLD_ROOF_RISE / BLD_CELL;
    const s = p._s, c = p._c;
    const qx = ox - p.pos.x, qz = oz - p.pos.z;
    const lx = qx * c - qz * s, lz = qx * s + qz * c, ly = oy - p.pos.y;
    const ax = dx * c - dz * s, az = dx * s + dz * c;
    let t = Infinity, u;
    if (kind === 'foundation') {
      t = BLD_rayBox(lx, ly, lz, ax, dy, az, 0, 0, BLD_HALF, BLD_HALF, -BLD_DECK_T, 0, pad, lim);
    } else if (kind === 'roof') {
      // the slope is the plane y = k · (2 − z) over the cell (+ 0.5 m eave overhang), about 0.16 m of thatch
      const nrm = Math.sqrt(1 + k * k);
      const f0 = ly - k * (BLD_HALF - lz), f1 = dy + k * az, af = f0 < 0 ? -f0 : f0;
      let w = (pad > 0.08 ? pad : 0.08) * nrm;
      if (af <= w) w = 0.08 * nrm;                                  // starts inside the padding: test the real thatch
      if (af <= w) t = 0;
      else if (f0 * f1 < 0) t = (af - w) / (f1 < 0 ? -f1 : f1);
      if (t <= lim) {
        const hx = lx + ax * t, hz = lz + az * t;
        if (hx < -BLD_HALF - pad || hx > BLD_HALF + pad || hz < -BLD_HALF - pad || hz > BLD_HALF + 0.5 + pad) t = Infinity;
      } else t = Infinity;
      // gable triangles and the back panel, where they are shown (see _refreshRoofs)
      for (let g = 0; g < 3; g++) {
        const m = g === 0 ? p._gR : (g === 1 ? p._gL : p._gB);
        if (!m || !m.visible) continue;
        u = g === 2 ? BLD_rayBox(lx, ly, lz, ax, dy, az, 0, -1.94, BLD_HALF, 0.04, 0, BLD_ROOF_RISE, pad, lim)
          : BLD_rayBox(lx, ly, lz, ax, dy, az, g === 0 ? 1.94 : -1.94, 0, 0.04, BLD_HALF, 0, BLD_ROOF_RISE, pad, lim);
        if (u < t && (g === 2 || ly + dy * u <= k * (BLD_HALF - (lz + az * u)) + pad + 0.1)) t = u;
      }
    } else {
      const y0 = def.y0 * ys, y1 = def.y1 * ys, yd = 2.2 * ys;
      if (def.circle) t = BLD_rayBox(lx, ly, lz, ax, dy, az, 0, 0, def.circle * 0.85, def.circle * 0.85, y0, y1, pad, lim);
      const boxes = def.boxes;
      if (boxes) {
        for (let j = 0; j < boxes.length; j++) {
          const b = boxes[j];
          u = BLD_rayBox(lx, ly, lz, ax, dy, az, b[0], b[1], b[2], b[3], y0, y1, pad, lim);
          if (u < t) t = u;
        }
      }
      if (def.door) {
        // the lintel above the 2.2 m opening, and the leaf while it is closed
        const b = def.door;
        u = BLD_rayBox(lx, ly, lz, ax, dy, az, b[0], b[1], b[2], def.hz, yd, y1, pad, lim);
        if (u < t) t = u;
        if (p._doorT < 0.5) {
          u = BLD_rayBox(lx, ly, lz, ax, dy, az, b[0], b[1], b[2], b[3], y0, yd, pad, lim);
          if (u < t) t = u;
        }
      }
    }
    return t <= lim ? t : Infinity;
  }

  // Stations within r of pos. Returns one reused Set (read it immediately).
  stationsNear(pos, r = 8) {
    const set = this._stationSet;
    set.clear();
    if (!pos) return set;
    const st = this._stations, r2 = r * r;
    for (let i = 0; i < st.length; i++) {
      const q = st[i];
      const dx = q.pos.x - pos.x, dz = q.pos.z - pos.z;
      if (dx * dx + dz * dz > r2) continue;
      const dy = q.pos.y - pos.y;
      if (dy > 6 || dy < -6) continue;
      set.add(q._def.station);
    }
    return set;
  }

  // Distance to the nearest lit fire (built or village fire), Infinity if there is none.
  nearestFireDistance(pos) {
    if (!pos) return Infinity;
    const fires = this._fires;
    let best = Infinity;
    for (let i = 0; i < fires.length; i++) {
      const p = fires[i];
      if (!p.lit) continue;
      const dx = p._lx - pos.x, dy = p._ly - pos.y - 1, dz = p._lz - pos.z;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < best) best = d2;
    }
    return best === Infinity ? Infinity : Math.sqrt(best);
  }

  // A lit fire close enough to keep the cold away (campfire 8 m, furnace 6 m, torch stand 3.5 m). The village fires
  // count like built ones of their kind (pos = flame base).
  isWarmAt(pos) {
    if (!pos) return false;
    const fires = this._fires;
    for (let i = 0; i < fires.length; i++) {
      const p = fires[i];
      if (!p.lit) continue;
      const dx = p.pos.x - pos.x, dz = p.pos.z - pos.z, w = p._fire.warm;
      if (dx * dx + dz * dz > w * w) continue;
      const dy = p.pos.y - pos.y;
      if (dy < 5 && dy > -5) return true;
    }
    return false;
  }

  beds() { return this._beds; }

  // Nearest usable piece. Returns one reused object { dist, label, action, piece }.
  getInteractable(pos) {
    if (!pos) return null;
    const list = this._inters;
    let best = null, bd = 3.0;
    for (let i = 0; i < list.length; i++) {
      const p = list[i], def = p._def;
      const dx = p.pos.x - pos.x, dz = p.pos.z - pos.z, lim = bd + def.ir;
      if (dx > lim || dx < -lim || dz > lim || dz < -lim) continue;
      const dy = pos.y - p.pos.y;
      if (dy > 2.4 || dy < -2.6) continue;
      const d = Math.max(0, Math.sqrt(dx * dx + dz * dz) - def.ir);
      if (d < bd) { bd = d; best = p; }
    }
    if (!best) return null;
    const out = this._inter;
    out.dist = bd;
    out.piece = best;
    out.action = this._interAct;
    switch (best._def.interact) {
      case 'door': out.label = best.open ? BLD_LABELS.doorClose : BLD_LABELS.doorOpen; break;
      case 'torch': out.label = best.lit ? BLD_LABELS.torchOff : BLD_LABELS.torchOn; break;
      default: out.label = BLD_LABELS[best._def.interact] || '[E] Benutzen'; break;
    }
    return out;
  }

  _interact(p) {
    if (!p || p._dead) return;
    const ui = G.ui, v = this._v.set(p.pos.x, p.pos.y + 1, p.pos.z);
    switch (p._def.interact) {
      case 'campfire': ui.openStation('campfire', p); break;
      case 'workbench': ui.openStation('workbench', p); break;
      case 'furnace': ui.openStation('furnace', p); break;
      case 'chest':
        p._lidOpen = true; p._lidHold = 0;
        if (this._anims.indexOf(p) < 0) this._anims.push(p);
        if (G.audio) G.audio.play('door', { pos: v, pitch: 1.35, volume: 0.6 });
        ui.openChest(p);
        break;
      case 'bed': this._useBed(p); break;
      case 'door': this._toggleDoor(p); break;
      case 'altar':
        if (ui && typeof ui.openRitual === 'function') ui.openRitual({ x: p.pos.x, y: p.pos.y, z: p.pos.z, kind: 'piece', piece: p });
        else BLD_notify('Das Seelen-Ritual ist hier noch nicht möglich.', 'warn');
        break;
      case 'torch':
        p.lit = !p.lit;
        if (p._fl) p._fl.visible = p.lit;
        this._lightTimer = 0;
        if (G.audio) G.audio.play(p.lit ? 'fireLight' : 'sizzle', { pos: v, volume: 0.7 });
        break;
      default: break;
    }
  }

  _toggleDoor(p) {
    if (!p.open) {
      // swing away from whoever opens it
      const pp = G.player && G.player.pos;
      if (pp && p._doorT <= 0.01) {
        const side = (pp.x - p.pos.x) * p._s + (pp.z - p.pos.z) * p._c;     // > 0: player stands in front (+Z side)
        p._doorDir = side > 0 ? -1 : 1;
      }
      p.open = true;
    } else p.open = false;
    if (this._anims.indexOf(p) < 0) this._anims.push(p);
    if (G.audio) G.audio.play('door', { pos: this._v.set(p.pos.x, p.pos.y + 1, p.pos.z) });
  }

  _useBed(p) {
    const pl = G.player, w = G.world;
    // the spawn point is where the sleeper stands (kept within arm's reach of the bed)
    let sx = pl.pos.x, sz = pl.pos.z;
    const dx = sx - p.pos.x, dz = sz - p.pos.z, d = Math.hypot(dx, dz);
    if (d > 2.2) { sx = p.pos.x + dx / d * 1.5; sz = p.pos.z + dz / d * 1.5; }
    else if (d < 0.2) { sx = p.pos.x + p._c * 1.1; sz = p.pos.z - p._s * 1.1; }
    pl.spawn = { x: sx, z: sz };
    if (w.isNight()) {
      w.skipToMorning();
      BLD_notify('Du hast bis zum Morgengrauen geschlafen. Spawnpunkt gesetzt.', 'info');
    } else {
      BLD_notify('Spawnpunkt gesetzt. Schlafen kannst du erst bei Nacht.', 'info');
    }
    if (G.audio) G.audio.play('ui', { volume: 0.7, pitch: 0.8 });
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // save / load
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  serialize() {
    const out = [];
    for (let i = 0; i < this.pieces.length; i++) {
      const p = this.pieces[i];
      const e = { u: p.uid, id: p.id, x: BLD_round(p.pos.x), y: BLD_round(p.pos.y), z: BLD_round(p.pos.z), r: p.rotY, hp: p.hp };
      if (p.inv) e.inv = p.inv.serialize();
      if (p.open !== undefined) { e.open = !!p.open; e.dd = p._doorDir; }
      if (p.lit !== undefined) e.lit = !!p.lit;
      out.push(e);
    }
    return { v: 1, uid: this._uid, pieces: out };
  }

  deserialize(data) {
    if (!this._ready) return;
    if (this.active) this.exit();
    this._clearAll();
    this._uid = 1;
    const arr = data && Array.isArray(data.pieces) ? data.pieces : (Array.isArray(data) ? data : null);
    const w = G.world, zone = w && typeof w.inSafeZone === 'function' ? w : null;
    let refund = null;                                     // v1 saves: pieces standing where the village is now
    if (arr) {
      for (let i = 0; i < arr.length; i++) {
        const e = arr[i];
        if (!e || !BLD_DEFS[e.id] || !BUILD_PIECES[e.id] || BLD_DEFS[e.id].kind === 'ship') continue;
        const src = e.pos && typeof e.pos === 'object' ? e.pos : e;
        const x = BLD_num(src.x, NaN), y = BLD_num(src.y, NaN), z = BLD_num(src.z, NaN);
        if (!(x === x) || !(z === z)) continue;
        if (zone && zone.inSafeZone(x, z)) { refund = this._refundPiece(e, refund); continue; }
        const yy = y === y ? y : BLD_terrain(x, z);
        const p = this._addPiece(e.id, x, yy, z, BLD_num(e.r !== undefined ? e.r : e.rotY, 0),
          { uid: BLD_num(e.u !== undefined ? e.u : e.uid, 0), hp: e.hp, open: e.open, dd: e.dd, lit: e.lit });
        if (p && p.inv && Array.isArray(e.inv)) p.inv.deserialize(e.inv);
      }
    }
    const next = data ? BLD_num(data.uid, 0) : 0;
    if (next > this._uid) this._uid = Math.floor(next);
    if (refund) this._payRefund(refund);
    this._refreshRoofs();
    this._lightTimer = 0;
    G.events.emit('structuresChanged', this);
  }

  // A saved piece that stands inside the Kattegat outpost (a base built there before the village existed) is not rebuilt:
  // its full building cost and its chest contents are collected into `acc` ({ id: count }) and paid out after loading.
  // v6 (§23.16): `acc` = { items: { id: count } (plain), slots: [slot objects with instance data], n, x, y, z } — chest
  // contents with up/gem stay separate slot objects (GEAR.slotCopy); saved slots may be { id, count, up?, gem? } or [id, count].
  _refundPiece(e, acc) {
    if (!acc) {
      const src = e && e.pos && typeof e.pos === 'object' ? e.pos : e;
      const x = BLD_num(src && src.x, 0), z = BLD_num(src && src.z, 0);
      acc = { items: {}, slots: [], n: 0, x, y: BLD_num(src && src.y, BLD_terrain(x, z)), z };
    }
    const cost = BUILD_PIECES[e.id] && BUILD_PIECES[e.id].cost;
    if (cost) for (const id in cost) if (ITEMS[id]) acc.items[id] = (acc.items[id] || 0) + Math.max(0, Math.floor(cost[id]));
    if (Array.isArray(e.inv)) {
      for (let i = 0; i < e.inv.length; i++) {
        const s = BLD_savedSlot(e.inv[i]);
        if (!s) continue;
        if (BLD_hasInst(s)) acc.slots.push(s);
        else acc.items[s.id] = (acc.items[s.id] || 0) + s.count;
      }
    }
    acc.n++;
    return acc;
  }

  // Refund into the bag; what does not fit goes into storage chests just outside the land gate (outside the safe zone).
  _payRefund(acc) {
    const n = acc.n || 0;
    let chest = null, chests = 0, lost = false;
    const rest = [];                                       // v6: what fits nowhere → loot bag (was lost)
    const v = G.world && G.world.village, g = v && Array.isArray(v.gates) && v.gates[0];
    const newChest = () => {
      if (!g || chests >= 6) return null;
      const dx = g.x - v.x, dz = g.z - v.z, d = Math.hypot(dx, dz) || 1;
      const off = (v.safeRadius || 46) - (v.radius || 32) + 7 + chests * 1.6;
      const cx = g.x + dx / d * off, cz = g.z + dz / d * off + (chests % 2 ? 1.2 : -1.2);
      chests++;
      const p = this._addPiece('chest', cx, BLD_terrain(cx, cz), cz, Math.atan2(-dx, -dz), {});
      return p && p.inv ? p : null;
    };
    // every entry as a slot object: plain stacks first, then the instance pieces (each its own slot, addSlot)
    const list = [];
    for (const id in acc.items) if (acc.items[id] > 0) list.push({ id, count: acc.items[id] });
    for (let i = 0; i < acc.slots.length; i++) list.push(acc.slots[i]);
    let bagX = acc.x, bagZ = acc.z;
    for (let k = 0; k < list.length; k++) {
      const s = list[k];
      let left = G.inv ? BLD_addSlot(G.inv, s) : s.count;
      while (left > 0) {
        const fresh = !chest;
        if (fresh) chest = newChest();
        if (!chest) break;
        bagX = chest.pos.x; bagZ = chest.pos.z;
        const before = left;
        left = BLD_addSlot(chest.inv, BLD_slotCopy(s, left));
        if (left === before) { chest = null; if (fresh) break; }     // full → the next chest (a fresh one refusing: give up)
      }
      if (left > 0) { const r = BLD_slotCopy(s, left); if (r) rest.push(r); }
    }
    // v6 (§23.16): the rest goes into a loot bag — next to the storage chests at the land gate when there are any (outside
    // the village), else where the piece stood
    let bagged = false;
    if (rest.length) {
      bagged = BLD_dropRefund(bagX + (chests ? 1.4 : 0), BLD_terrain(bagX, bagZ), bagZ, rest);
      lost = !bagged;
    }
    BLD_notify((n === 1 ? 'Ein Bauteil deines alten Lagers stand' : n + ' Bauteile deines alten Lagers standen') + ' auf dem Grund des Kattegat-Außenpostens. ' +
      'Die Dorfleute haben ' + (n === 1 ? 'es' : 'sie') + ' abgetragen – die Baustoffe ' +
      (chests ? 'liegen in deinem Gepäck und in einer Truhe vor dem Landtor.' : 'liegen in deinem Gepäck.') + (lost ? ' Nicht alles fand Platz.' : ''), lost ? 'warn' : 'info');
    if (bagged) BLD_notify(BLD_REFUND_BAG_TXT, 'warn');
  }
}
