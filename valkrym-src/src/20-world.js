// VALKRYM — 20-world.js
// The island: analytic terrain, fjord water, instanced vegetation / resource nodes, landmarks (ruined dock, runestones,
// standing stones), sky dome with day-night cycle, fog and the three world lights.
// TAG for private top-level helpers: WLD_

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Layout constants
// ─────────────────────────────────────────────────────────────────────────────────────────────
const WLD_HALF = WORLD_SIZE * 0.5;
const WLD_COAST_R = 425;                  // mean coast radius (m)
const WLD_BEACH_X = 10;                   // centre of the gentle southern beach
const WLD_BEACH_Z = 420;
const WLD_CELL = 8;                       // spatial hash cell size (m)
const WLD_GRID_N = Math.ceil(WORLD_SIZE / WLD_CELL) + 2;
const WLD_TREE_RESPAWN = 240;             // s (trees, rocks, iron)
const WLD_BUSH_RESPAWN = 120;             // s (bushes, plants, pickups)
const WLD_SPRING_BIAS = 1.4;             // m added to a spring's interaction distance (things at hand win E)
const WLD_SEA_DIST = 3.15;                // interaction "distance" of sea scooping: just inside the player's reach
const WLD_TAU = Math.PI * 2;
const WLD_CHEST_RUNE_BIAS = 0.9;           // m added to a treasure chest's interaction distance while its unread runestone is in reach

// ── Day / night pacing ───────────────────────────────────────────────────────────────────────────────────────────
// `time` keeps its meaning (0 midnight, 0.25 sunrise, 0.5 noon, 0.75 sunset; sun angle (time − 0.25)·2π), but it no
// longer advances linearly. Let el(t) = sin((t − 0.25)·2π) and w(t) = smoothstep(−0.05, 0.3, el) – the very daylight
// weight `d` of _updateSky. The clock spends
//     s(t) = Sn + (Sd − Sn) · w(t)            real seconds per unit of `time`        (rate dt/dτ = 1 / s(t))
// i.e. Sd while the sun is high, Sn through the night, blended smoothly (C¹) in between – no jump of the sun's speed.
// "Bright day" is w ≥ 0.5 ⇔ el ≥ 0.125 (the set D); "night" is isNight() ⇔ el < −0.14. Sn and Sd solve the 2×2 system
//     ∫₀¹ s dt = DAY_LENGTH                      (Sn·(1 − I₁) + Sd·I₁ = DAY_LENGTH)
//     ∫_D s dt = WLD_DAY_SHARE · DAY_LENGTH      (Sn·(|D| − I₂) + Sd·I₂ = share·DAY_LENGTH)
// with I₁ = ∫₀¹ w, I₂ = ∫_D w, |D| = measure of D, all integrated numerically once at load (midpoint rule, 8192
// samples, < 1 ms). For DAY_LENGTH = 1320 s, share 0.70: Sn ≈ 707 s, Sd ≈ 2039 s (the sun moves ≈ 2.9× faster at
// night than at noon) → bright day ≈ 924 s (15.4 min), twilight ≈ 74 s, night ≈ 322 s (5.4 min).
// update() → _advanceClock() integrates dτ/dt = 1/s(τ) with the midpoint rule (RK2): exact to < 0.01 % per cycle for
// steps ≤ 0.5 s; larger dt is skipped by whole cycles and sub-stepped, so time always stays in [0, 1).
const WLD_CLOCK_SUBSTEP = 0.5;            // s, largest midpoint step of the world clock
const WLD_DAY_SHARE = 0.70;               // share of the real cycle that is bright day (w ≥ 0.5)
const WLD_DAY_EL = 0.125;                 // el at w = 0.5 (centre of smoothstep(−0.05, 0.3))
const WLD_NIGHT_EL = -0.14;               // el at _nightNow() = 0.5 (centre of smoothstep(0.02, −0.3))
const WLD_dayW = (t) => smoothstep(-0.05, 0.3, Math.sin((t - 0.25) * WLD_TAU));
const WLD_cycle = (() => {
  const N = 8192, L = DAY_LENGTH > 0 ? DAY_LENGTH : 1320, share = WLD_DAY_SHARE;
  let i1 = 0, dl = 0, i2 = 0;
  for (let i = 0; i < N; i++) {
    const t = (i + 0.5) / N, el = Math.sin((t - 0.25) * WLD_TAU), w = smoothstep(-0.05, 0.3, el);
    i1 += w;
    if (el >= WLD_DAY_EL) { dl += 1; i2 += w; }
  }
  i1 /= N; dl /= N; i2 /= N;
  const a = 1 - i1, b = i1, c = dl - i2, d = i2, det = a * d - b * c;
  let sn = (L * d - b * share * L) / det, sd = (a * share * L - c * L) / det;
  if (!(sn > 0) || !(sd > 0)) { sn = L; sd = L; }             // degenerate constants: fall back to a linear clock
  // measured shares (same quadrature) for cycleStats()
  let day = 0, tw = 0, night = 0;
  for (let i = 0; i < N; i++) {
    const t = (i + 0.5) / N, el = Math.sin((t - 0.25) * WLD_TAU);
    const s = (sn + (sd - sn) * smoothstep(-0.05, 0.3, el)) / N;
    if (el >= WLD_DAY_EL) day += s; else if (el < WLD_NIGHT_EL) night += s; else tw += s;
  }
  const len = day + tw + night;
  return {
    sn, sd, len,
    stats: Object.freeze({
      length: len, daySeconds: day, twilightSeconds: tw, nightSeconds: night,
      dayShare: day / len, twilightShare: tw / len, nightShare: (tw + night) / len, darkNightShare: night / len,
      rateDay: 1 / sd, rateNight: 1 / sn
    })
  };
})();
// real seconds per unit of `time` at time of day t (always > 0)
const WLD_secPerDay = (t) => WLD_cycle.sn + (WLD_cycle.sd - WLD_cycle.sn) * WLD_dayW(t);

// Fjord axes: flat triples (x, z, half-width) from the open sea towards the head of the fjord.
const WLD_FJORDS = [
  [-540, -75, 62, -390, -48, 46, -275, -8, 34, -190, 48, 24, -140, 96, 13],        // west fjord
  [440, -410, 62, 325, -300, 46, 248, -200, 33, 208, -112, 23, 186, -52, 12],     // north-east fjord
  [550, 196, 56, 405, 178, 40, 302, 140, 28, 236, 96, 14]                          // east fjord
];
const WLD_FJORD_BB = [];
(function WLD_initFjords() {
  for (const p of WLD_FJORDS) {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < p.length; i += 3) {
      x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]);
      z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]);
    }
    WLD_FJORD_BB.push(x0 - 190, x1 + 190, z0 - 190, z1 + 190);
  }
})();

// Rocky peaks: flat quadruples (x, z, amplitude, sigma).
const WLD_PEAKS = [
  -165, -268, 46, 58,
  22, -322, 38, 50,
  118, -222, 44, 48,
  -48, 28, 30, 52,
  268, -6, 26, 44
];

// Spring basins (x, z, water level, basin radius) — filled by the WorldGenerator constructor (pure math).
const WLD_basins = [];
// The walkable pier of the ruined dock (axis-aligned, runs south). Filled by the constructor.
const WLD_pier = { on: false, x0: 0, x1: 0, z0: 0, z1: 0, zb: 0, deck: 1.28, cx: 0, zr: 0 };

// ── Kattegat outpost (CONTRACT §19.6): site constants. Bearings: 0 = south (+Z), π/2 = east (+X) — a prop turned by
// `rotation.y = bearing` looks along (sin, cos), which is also how the curved palisade runs are laid out.
const WLD_VX = -100, WLD_VZ = 369;        // centre of the village square
const WLD_VY = 2.8;                       // plateau height (m above the sea)
const WLD_VR = 32;                        // palisade radius
const WLD_VFLAT = 38.5;                   // the plateau is exactly flat up to this radius
const WLD_VSAFE = WLD_VR + 14;            // safe zone radius
const WLD_VDECK = 1.5;                    // deck of the harbour pier above the sea
const WLD_VPIER_L = 48, WLD_VPIER_HW = 2.6;   // pier length / half width of the walkable planks
const WLD_VLAND = 1.745;                  // bearing of the land gate: east, a touch north (towards the landing beach)
const WLD_VGAP = 0.139;                   // half opening of the ring at a gate (the palisade ends 4.4 m off the gate axis)
// v4 (CONTRACT §21.5): the rune altar of the outpost, relative to the square (west of the road to the harbour gate,
// its front towards the quest stone), its interaction reach (from the centre) and the flare time after a ritual.
const WLD_ALTAR = { lx: -4.5, lz: 14.5, rot: 2.84, r: 2.2, reach2: 12.6, flare: 3, near2: 144 };
// v4 (CONTRACT §21.4): fast-travel spot on the main road inside the land gate (relative to the square).
const WLD_VTRAVEL = { lx: 16, lz: -3.2 };
// v5 (CONTRACT §22.13): the sealed rune portal and the Runen-Gelehrter in the NE yard between the bench, the smithy and the
// road from the land gate (relative to the square). Portal front (+Z local) faces the quest stone; the scholar stands
// BESIDE the arch (portal-local (+3.0, +1.2)) and faces the stone too. `reach2`/`dy`: scholar prompt (like a villager);
// `lz0/lz1/lx`: portal prompt box in portal-local metres; `bias`: dist = d − bias; `near2`: animation „near“ (14 m).
const WLD_PORTAL = { lx: 12, lz: -8, yaw: -0.983, r: 2.6, w: 4.0, lz0: 0.3, lz1: 4.2, lxMax: 2.2, dy: 2, bias: 1.8, near2: 196 };
const WLD_PORTAL_SOLIDS = [{ x: -2.0, z: 0, r: 0.6 }, { x: 2.0, z: 0, r: 0.6 }, { x: 0, z: 0, r: 1.3 }];
const WLD_SCHOLAR = { lx: 12.7, lz: -4.8, yaw: -1.206, r: 0.45, reach2: 9.3, dy: 1.6, plateY: 2.45, plateNear: 24, plateFar: 30 };
// v5 treasure chests: refill after 2 days, rune guards rise when the player comes within 30 m of an unopened chest
const WLD_CHEST_REFILL = 2;
const WLD_CHEST_GUARD_R2 = 900;
const WLD_CHEST_LOCK_R = 30;              // final fix: living guards within 30 m of their chest keep it shut (lure them away or slay them)
const WLD_SOCKET_RUNES = ['rune_thunder', 'rune_frost', 'rune_soul'];
// v6 (CONTRACT §23.12): ore veins, loot bags, treasure loot. The ore table lives in core (`ORES`, §23.6); WLD_ORE_DEF is
// a verbatim copy used only while core does not provide it yet (placement must stay deterministic either way).
const WLD_ORE_TYPES = ['ore_copper', 'ore_tin', 'ore_silver', 'ore_rune'];
const WLD_ORE_SEED = 9173;
const WLD_ORE_DEF = {
  rock:       { tier: 1, name: 'Felsen', ore: null },
  iron:       { tier: 1, name: 'Eisenader', ore: 'iron_ore' },
  ore_copper: { tier: 1, name: 'Kupferader', ore: 'copper_ore', hp: 100, rate: 0.10, kill: 3, stone: 0.04, gem: null,
                count: 45, s: [0.9, 1.4], band: 0xc8733a, patina: 0x4f9a7a, xp: [2, 8], skill: [3, 10] },
  ore_tin:    { tier: 1, name: 'Zinnader', ore: 'tin_ore', hp: 100, rate: 0.10, kill: 3, stone: 0.04, gem: null,
                count: 35, s: [0.9, 1.4], band: 0xb9c0c4, patina: 0x8a8f94, xp: [2, 8], skill: [3, 10] },
  ore_silver: { tier: 2, name: 'Silberader', ore: 'silver_ore', hp: 150, rate: 0.07, kill: 2, stone: 0.03, gem: { hit: 0.03, kill: 0.25 },
                count: 30, s: [0.95, 1.5], band: 0xe8f0ff, patina: 0x9aa6b8, xp: [3, 12], skill: [3, 14] },
  ore_rune:   { tier: 3, name: 'Runenerzader', ore: 'rune_ore', hp: 220, rate: 0.05, kill: 2, stone: 0.02, gem: { hit: 0.05, kill: 0.40 },
                count: 18, s: [1.0, 1.6], band: 0x5a8cff, patina: 0x1d2a55, glow: 0x6fa8ff, xp: [4, 16], skill: [4, 18] }
};
const WLD_GEM_IDS = ['gem_ruby', 'gem_sapphire', 'gem_emerald'];
const WLD_LEGENDARY = ['helm_jarl', 'cloak_valkyrie', 'shield_yggdrasil', 'talisman_odin'];
const WLD_RARITY_COL = { common: '#c9ccd1', rare: '#4aa3ff', epic: '#b06cff', legendary: '#ff9d2e' };
const WLD_RARITY_RANK = { common: 0, rare: 1, epic: 2, legendary: 3 };
// loot bags: cap, slots per bag, despawn days, merge radius, E reach, spacing of split bags, show / update radii (m)
const WLD_BAG = { max: 48, slots: 16, days: 3, merge2: 6.25, reach2: 3.24, bias: 0.3, dy: 2, spread: 0.7, show2: 8100, upd2: 22500,
  bob: 0.04, bobT: 2.4, near2: 16 };
// Terrain shaping switch: off while the v1 placement code runs (node ids / rng sequences stay bit-identical).
const WLD_vil = { on: false };
// Walkable decks of the harbour: bounding box + flat septuples (x0, x1, z0, z1, yA, yB, axis) — axis 0: yA at z0 → yB at
// z1, axis 1: yA at x0 → yB at x1 — and the two ship decks (x, z, y, z half length, half-width table of 33 samples).
const WLD_harbor = { x0: 0, x1: 0, z0: 0, z1: 0 };
const WLD_decks = [];
const WLD_shipDecks = [];

// Side outputs of the last WLD_terrain() call (no allocation): coast distance, north factor, peak mask.
let WLD_oS = 0, WLD_oNf = 0, WLD_oPm = 0;

// Sea swell: dirX, dirZ, k (rad/m), amplitude (m), omega (rad/s), phase. Shared by the water shader and waveHeight().
const WLD_WAVES = [
  [0.80, 0.60, WLD_TAU / 23, 0.20, 1.05, 0.0],
  [-0.35, 0.937, WLD_TAU / 13.5, 0.12, 1.45, 1.7],
  [0.96, -0.28, WLD_TAU / 7.6, 0.07, 2.0, 4.1],
  [0.20, 0.98, WLD_TAU / 4.4, 0.035, 2.7, 2.6]
];

const WLD_LORE = [
  'Hier strandete Hrafn Einauge, als das Meer sein Langschiff fraß. Was der Fjord nimmt, gibt er nicht zurück.',
  'Neun Nächte hing der Allvater am Weltenbaum. Wer Wissen sucht, muss frieren lernen.',
  'Wo das graue Wasser sich teilt, schläft der Wurm unter den Wurzeln der Insel. Weckt ihn nicht mit Eisen.',
  'Jarl Sigvald zähmte den Bären mit Geduld und rohem Fleisch, nicht mit der Klinge. So sei es jedem geraten.',
  'Im Norden gehen die alten Riesen durch den Schnee. Ihr Schritt ist Donner, ihr Fell ist Winter.',
  'Trinke von der Quelle, nicht vom Fjord. Das Meer stillt nur den Durst der Toten.',
  'Wenn die Schattenwölfe singen, lege Holz ins Feuer. Die Nacht gehört ihnen – die Glut gehört dir.',
  'Wer ein Schiff baut, trägt die Heimat im Kiel. Achtzig Stämme, zehn Barren und der Mut, wieder hinauszufahren.',
  'Diese Steine setzten die Ersten, als das Land noch keinen Namen trug. Valkrym nannten sie es: das Reich hinter dem Sturm.',
  'Rot wie Blut liegt das Erz im Berg, schwarz wie Reue die Schlacke. Der Ofen fragt nicht, wem die Axt einst dient.'
];

const WLD_LABELS = {
  bush: '[E] Beeren sammeln',
  narco_bush: '[E] Narkosebeeren sammeln',
  apple_tree: '[E] Äpfel pflücken',
  pickup_stone: '[E] Stein aufheben',
  pickup_flint: '[E] Feuerstein aufheben',
  pickup_branch: '[E] Ast aufheben',
  fiber_plant: '[E] Fasern sammeln'
};

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Scratch objects (never allocate in hot paths)
// ─────────────────────────────────────────────────────────────────────────────────────────────
const WLD_v1 = new THREE.Vector3();
const WLD_v2 = new THREE.Vector3();
const WLD_v3 = new THREE.Vector3();
const WLD_v4 = new THREE.Vector3();
const WLD_c1 = new THREE.Color();
const WLD_c2 = new THREE.Color();
const WLD_m4 = new THREE.Matrix4();
const WLD_m4b = new THREE.Matrix4();
const WLD_m3 = new THREE.Matrix3();
const WLD_q1 = new THREE.Quaternion();
const WLD_q2 = new THREE.Quaternion();
const WLD_e1 = new THREE.Euler();
const WLD_p1 = new THREE.Vector3();
const WLD_s1 = new THREE.Vector3();
const WLD_ZERO_M = new THREE.Matrix4().makeScale(0, 0, 0);

// v6: ore row of a node type — core's ORES (§23.6) when present, else the verbatim fallback copy above.
function WLD_ore(type) {
  const O = typeof ORES !== 'undefined' && ORES ? ORES[type] : null;
  return O || WLD_ORE_DEF[type] || null;
}
function WLD_isOre(type) { return typeof type === 'string' && type.charCodeAt(0) === 111 && type.startsWith('ore_'); }
// v6: per-ore mining strike (10-audio mine_<ore>; iron boulders and rock keep 'mine')
const WLD_ORE_SND = { ore_copper: 'mine_copper', ore_tin: 'mine_tin', ore_silver: 'mine_silver', ore_rune: 'mine_rune' };
function WLD_gemIds() { return typeof GEAR !== 'undefined' && GEAR && Array.isArray(GEAR.GEM_IDS) && GEAR.GEM_IDS.length ? GEAR.GEM_IDS : WLD_GEM_IDS; }
function WLD_legendary() { return typeof GEAR !== 'undefined' && GEAR && Array.isArray(GEAR.LEGENDARY) && GEAR.LEGENDARY.length ? GEAR.LEGENDARY : WLD_LEGENDARY; }
function WLD_hasInst(s) {
  if (typeof GEAR !== 'undefined' && GEAR && typeof GEAR.hasInst === 'function') return GEAR.hasInst(s);
  return !!s && ((s.up | 0) > 0 || !!s.gem);
}
function WLD_rarity(id) {
  if (typeof GEAR !== 'undefined' && GEAR && typeof GEAR.rarity === 'function') return GEAR.rarity(id);
  const d = ITEMS[id];
  return d && d.rarity ? d.rarity : 'common';
}
function WLD_rarityColor(r) {
  const T = typeof GEAR !== 'undefined' && GEAR && GEAR.RARITY_COLOR ? GEAR.RARITY_COLOR : WLD_RARITY_COL;
  return T[r] || WLD_RARITY_COL[r] || WLD_RARITY_COL.common;
}
// Copy of a slot with `count` (instance data kept; validated through core when available).
function WLD_slotCopy(s, count) {
  if (typeof GEAR !== 'undefined' && GEAR && typeof GEAR.slotCopy === 'function') return GEAR.slotCopy(s, count);
  const o = { id: s.id, count };
  if ((s.up | 0) > 0) o.up = s.up | 0;
  if (s.gem) o.gem = s.gem;
  return o;
}
// Adds slot s (count n) to inv keeping instance data where the core supports it → leftover.
function WLD_invAdd(inv, s, n) {
  if (typeof inv.addSlot === 'function') return inv.addSlot(n === s.count ? s : WLD_slotCopy(s, n));
  return inv.add(s.id, n);
}
// onUpload callback of every world instance-matrix attribute (called by three with `this` = the attribute)
function WLD_onMatrixUpload() { this._wldFull = false; }

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Terrain: one analytic height function (used for the mesh, physics and everything else)
// ─────────────────────────────────────────────────────────────────────────────────────────────
function WLD_ss(t) { return t <= 0 ? 0 : (t >= 1 ? 1 : t * t * (3 - 2 * t)); }

// Forest density field (0..1): > 0.5 = forest, below = meadow.
function WLD_forest(x, z) { return fbm2(x * 0.0062 + 50.3, z * 0.0062 + 80.1, 3, 71) - 0.03; }

// Pure terrain height (without the piers). Also writes WLD_oS / WLD_oNf / WLD_oPm (always those of the natural island).
function WLD_terrain(x, z) {
  const h = WLD_terrain0(x, z);
  if (!WLD_vil.on) return h;
  const dx = x - WLD_VX, dz = z - WLD_VZ;
  if (dx > 70 || dx < -70 || dz > 104 || dz < -66) return h;      // everything else on the island stays bit-identical
  return WLD_vilShape(dx, dz, h);
}

// The outpost's ground, blended into the natural height h (dx, dz relative to the village centre): a flat plateau for
// the ring wall and the square, two low sandy headlands that shelter the harbour, a berth for the longships.
// Smooth everywhere (features ≥ 15 m wide, slopes < 0.65), so the 3.75 m terrain mesh and the physics agree.
function WLD_vilShape(dx, dz, h) {
  const d2 = dx * dx + dz * dz;
  let out = h;
  if (d2 < 3970) {                                                // plateau: flat to WLD_VFLAT, 24 m skirt (20 m towards the beach)
    const d = Math.sqrt(d2);
    if (d <= WLD_VFLAT) out = WLD_VY;
    else {
      let fall = 24;
      const c = dz / d;
      if (c > 0.3) fall -= 4 * WLD_ss((c - 0.3) * 2);
      const t = (d - WLD_VFLAT) / fall;
      if (t < 1) out = h + (WLD_VY - h) * (1 - t * t * (3 - 2 * t));
    }
  }
  const v = dz - WLD_VR;                                          // metres south of the harbour gate
  if (v > 2) {
    const au = dx < 0 ? -dx : dx;
    // headlands: two spits either side of the harbour, bending slightly inwards at their tips
    if (au > 16 && au < 54 && v < 68) {
      const du = (au - (38 - 6 * WLD_ss((v - 20) / 28))) / 15;
      if (du > -1 && du < 1) {
        const g = (1 - du * du) * (1 - du * du);
        const k = g * WLD_ss((v - 2) / 14) * (1 - WLD_ss((v - 44) / 24));
        const top = 2.3 - 0.6 * WLD_ss((v - 8) / 30);
        const t = out + (top - out) * k;
        if (t > out) out = t;
      }
    }
    // berth: at least 2.6 m of water beside the outer pier (the natural floor is deeper almost everywhere already)
    if (au < 22 && v > 24 && out > -2.6) {
      const w = (1 - WLD_ss((au - 13) / 9)) * WLD_ss((v - 24) / 10);
      out += (-2.6 - out) * w;
    }
  }
  return out;
}

// The natural island (v1 terrain). Also writes WLD_oS / WLD_oNf / WLD_oPm.
function WLD_terrain0(x, z) {
  const cn = fbm2(x * 0.0052 + 31.7, z * 0.0052 - 12.3, 3, 11);        // coast shape (λ ≈ 190 m)
  const cv = valueNoise2(x * 0.015 + 7.1, z * 0.015 + 3.3, 23);        // coves and headlands (λ ≈ 67 m)

  // gentle, regular shoreline at the southern landing beach
  let bz = 0;
  const bx = (x - WLD_BEACH_X) * 0.7, bzz = z - WLD_BEACH_Z;
  const bd = (bx * bx + bzz * bzz) * (1 / 22500);
  if (bd < 1) { const t = 1 - bd; bz = t * t * (3 - 2 * t); }

  // signed distance to the coast in metres (positive inland)
  let s = WLD_COAST_R - Math.sqrt(x * x + z * z) - (cn - 0.5) * 200 * (1 - 0.65 * bz) - (cv - 0.5) * 38 * (1 - 0.85 * bz)
    + 26 * Math.sin(x * 0.0113 + 1.3) * Math.sin(z * 0.0097 - 0.4) * (1 - bz);

  // north factor: 0 = temperate south, 1 = highland / tundra
  const nz = z + (cn - 0.5) * 140;
  let nf = 0;
  if (nz < -105) {
    if (nz <= -215) nf = 1;
    else { const t = (-105 - nz) / 110; nf = t * t * (3 - 2 * t); }
  }

  // cliff factor: steep rocky shores in the north, on headlands and along the fjords
  let cfs = nf * 0.7;                                                   // sea side (smooth fields only)
  let cf = cfs + (cv > 0.55 ? Math.min(1, (cv - 0.55) * 5) * 0.6 : 0);

  // fjords cut the coast line inland
  for (let f = 0; f < WLD_FJORDS.length; f++) {
    const bb = f * 4;
    if (x < WLD_FJORD_BB[bb] || x > WLD_FJORD_BB[bb + 1] || z < WLD_FJORD_BB[bb + 2] || z > WLD_FJORD_BB[bb + 3]) continue;
    const p = WLD_FJORDS[f];
    let best = 1e9;
    for (let i = 0; i + 5 < p.length; i += 3) {
      const ax = p[i], az = p[i + 1], dx = p[i + 3] - ax, dz = p[i + 4] - az;
      let t = ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz);
      t = t < 0 ? 0 : (t > 1 ? 1 : t);
      const ex = x - ax - dx * t, ez = z - az - dz * t;
      const d = Math.sqrt(ex * ex + ez * ez) - (p[i + 2] + (p[i + 5] - p[i + 2]) * t);
      if (d < best) best = d;
    }
    if (best < s + 60) {
      const rag = best + (cv - 0.5) * 12;                       // ragged fjord shores
      let hh = 0.5 + (rag - s) * (0.5 / 22);
      hh = hh < 0 ? 0 : (hh > 1 ? 1 : hh);
      s = rag + (s - rag) * hh - 22 * hh * (1 - hh);            // smooth minimum
      let near = 1 - rag / 80;
      if (near > 0) {
        if (near > 1) near = 1;
        let gap = (cn - 0.36) * 8;                              // stretches of cliff alternate with landings
        gap = gap < 0.15 ? 0.15 : (gap > 1 ? 1 : gap);
        const fc = near * gap;
        if (fc > cf) cf = fc;
        if (fc > cfs) cfs = fc;
      }
    }
  }
  cf *= 1 - bz; cfs *= 1 - bz;
  if (cf > 1) cf = 1;
  if (cfs > 1) cfs = 1;

  // shore profile parameters
  let L = 30 - 21 * cf, A = 5.5 + 5.5 * cf, Ls = 150 - 110 * cfs;
  if (bz > 0) { L += (85 - L) * bz; A += (5 - A) * bz; Ls += (230 - Ls) * bz; }

  WLD_oS = s; WLD_oNf = nf;
  if (s <= 0) { WLD_oPm = 0; return -30 * (1 - Math.exp(s / Ls)); }     // sea floor

  let h = A * (1 - Math.exp(-s / L)) + s * 0.016;
  const im = s >= 120 ? 1 : (s <= 6 ? 0 : WLD_ss((s - 6) / 114));       // inland mask
  const n1 = fbm2(x * 0.0038 + 5.5, z * 0.0038 + 1.7, 2, 37);           // broad swells
  const hl = fbm2(x * 0.0085 - 3.1, z * 0.0085 + 8.2, 3, 53);           // rolling hills
  let v = (n1 - 0.32) * 26 + (hl - 0.5) * 17;
  if (v < -4) v = -4 + (v + 4) * 0.25;
  h += v * im * (1 - 0.55 * bz);

  // northern highland plateau
  if (nf > 0) {
    const im2 = s >= 150 ? 1 : (s <= 10 ? 0 : WLD_ss((s - 10) / 140));
    h += nf * im2 * (13 + (hl - 0.5) * 10 + n1 * 9);
  }

  // peaks
  let pm = 0;
  const P = WLD_PEAKS;
  for (let i = 0; i < P.length; i += 4) {
    const dx = x - P[i] + (hl - 0.5) * 70, dz = z - P[i + 1] + (n1 - 0.5) * 90, sg = P[i + 3], d2 = dx * dx + dz * dz, s2 = sg * sg;
    if (d2 < 6.25 * s2) {
      const g = Math.exp(-d2 / (2 * s2)) - 0.0439;
      pm += g;
      h += P[i + 2] * g * (0.72 + 0.56 * hl) * (s < 70 ? s / 70 : 1);
    }
  }
  if (pm > 0) {
    const rd = 1 - Math.abs(2 * valueNoise2(x * 0.021 + 9.3, z * 0.021 - 4.1, 91) - 1);   // creased rock
    h += (pm > 1 ? 1 : pm) * rd * 5 * im;
  }
  WLD_oPm = pm;

  // spring basins: flatten a shelf and scoop a bowl below the pond level
  const B = WLD_basins;
  for (let i = 0; i < B.length; i += 4) {
    const dx = x - B[i], dz = z - B[i + 1], R = B[i + 3], d2 = dx * dx + dz * dz;
    if (d2 < R * R) {
      const d = Math.sqrt(d2) / R;
      let tgt = B[i + 2] + 0.35;
      if (d < 0.62) { const q = 1 - d / 0.62; tgt -= 1.75 * q * q * (3 - 2 * q); }
      const w = d <= 0.62 ? 1 : 1 - WLD_ss((d - 0.62) / 0.38);
      h += (tgt - h) * w;
    }
  }
  return h;
}

// Deck height of the pier at z (intact part, then the collapsed ramp sliding into the sea).
function WLD_pierH(z) {
  const P = WLD_pier;
  return z <= P.zb ? P.deck : P.deck - ((z - P.zb) / (P.z1 - P.zb)) * 1.9;
}

function WLD_slope(x, z) {
  const h = WLD_terrain(x, z);
  const dx = (WLD_terrain(x + 1.5, z) - h) / 1.5, dz = (WLD_terrain(x, z + 1.5) - h) / 1.5;
  return Math.sqrt(dx * dx + dz * dz);
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Kattegat outpost: pure helpers (footprint, harbour decks, longship lines)
// ─────────────────────────────────────────────────────────────────────────────────────────────
// Trodden path from the land gate towards the landing beach (world x, z pairs).
const WLD_VPATH = [-68.5, 363.45, -60.5, 362.2, -50, 363.4, -38, 367.5, -27.5, 372.5];
// Stair flight + low landing of the pier prop (pier-local; replaced by the prop's own `stairs` when it is built).
const WLD_VSTAIRS = { x0: 2.5, x1: 3.86, z0: 11.52, z1: 16.22, zLanding: 14.52, yLanding: -1.5 };
const WLD_NOSTATE = Object.freeze({});
const WLD_OPEN = Object.freeze({ open: true });
const WLD_SHUT = Object.freeze({ open: false });
const WLD_noop = () => {};
const WLD_NPC_ROLE = { smith: 'Waffenschmied', stable: 'Stallmeister', inn: 'Tavernenwirt', captain: 'Kapitän' };
// What a villager says while his menu is not available (UI module missing / not ready).
const WLD_NPC_LINES = {
  smith: 'Die Esse braucht noch Glut. Komm wieder, wenn der Amboss singt.',
  stable: 'Die Tiere sind unruhig heute. Lass uns später handeln.',
  inn: 'Das Fass ist noch nicht angestochen – hab einen Augenblick Geduld.',
  captain: 'Noch liegt Nebel über dem Fjord. Die Schiffe laufen aus, wenn die Götter es wollen.'
};

// Prop-local (lx, lz) of something standing at (s.x, s.z) and turned by s.rot → world. Result in the shared WLD_v4 (x, z).
function WLD_toWorld(s, lx, lz) {
  const c = Math.cos(s.rot), sn = Math.sin(s.rot);
  return WLD_v4.set(s.x + lx * c + lz * sn, 0, s.z - lx * sn + lz * c);
}

// Is (x, z) built-up ground of the outpost (inside the ring wall, the harbour apron and beach ramp, the trodden path
// outside the land gate)? `pad` widens all of it (crown radius of a tree, size of a boulder …).
function WLD_vilKeep(x, z, pad) {
  const dx = x - WLD_VX, dz = z - WLD_VZ;
  if (dx > 82 || dx < -45 || dz > 62 || dz < -45) return false;
  const r = WLD_VR + 1.2 + pad;
  if (dx * dx + dz * dz < r * r) return true;
  if (dz > 0 && dz < WLD_VR + 20 && dx > -6 - pad && dx < 6 + pad) return true;
  const P = WLD_VPATH, w = 2.3 + pad, w2 = w * w;
  for (let i = 0; i + 3 < P.length; i += 2) {
    const ax = P[i], az = P[i + 1], bx = P[i + 2] - ax, bz = P[i + 3] - az;
    let t = ((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz);
    t = t < 0 ? 0 : (t > 1 ? 1 : t);
    const ex = x - ax - bx * t, ez = z - az - bz * t;
    if (ex * ex + ez * ez < w2) return true;
  }
  return false;
}

// Highest walkable deck of the harbour at (x, z) — pier, stair, landing, gangplanks, ship decks — or h if none is higher.
function WLD_deckH(x, z, h) {
  const D = WLD_decks;
  for (let i = 0; i < D.length; i += 7) {
    if (x < D[i] || x > D[i + 1] || z < D[i + 2] || z > D[i + 3]) continue;
    const ya = D[i + 4], yb = D[i + 5];
    let y = ya;
    if (ya !== yb) y = D[i + 6] ? ya + (yb - ya) * (x - D[i]) / (D[i + 1] - D[i]) : ya + (yb - ya) * (z - D[i + 2]) / (D[i + 3] - D[i + 2]);
    if (y > h) h = y;
  }
  const SD = WLD_shipDecks;
  for (let i = 0; i < SD.length; i++) {
    const s = SD[i], lz = z - s.z;
    if (lz <= -s.hl || lz >= s.hl) continue;
    const f = (lz + s.hl) / (2 * s.hl) * 32, k = f | 0, w = s.hw[k] + (s.hw[k + 1] - s.hw[k]) * (f - k), lx = x - s.x;
    if ((lx < 0 ? -lx : lx) < w && s.y > h) h = s.y;
  }
  return h;
}

// Lines of the moored longships (same curves as Models.createLongship): half beam at the gunwale, height of the
// gunwale and half width of the deck, lz metres from amidships.
function WLD_shipBeam(lz) { const a = Math.abs(lz / 11.2); return a >= 1 ? 0 : 2.5 * Math.pow(1 - Math.pow(a, 2.3), 0.72); }
function WLD_shipSheer(lz) { return 1.2 + 1.7 * Math.pow(Math.abs(lz / 11.2), 3.2); }
function WLD_shipDeckHalf(lz) {
  const t = lz / 11.2, keel = -0.95 + 2.2 * t * t * t * t, sheer = WLD_shipSheer(lz);
  const q = clamp((0.5 - keel) / (sheer - keel), 0, 1), c = 1 - Math.pow(q, 1 / 1.15);
  return Math.max(0, WLD_shipBeam(lz) * Math.pow(Math.max(0, 1 - c * c), 0.375) - 0.06);
}

// Trampled earth of the outpost as one RGBA map (yard inside the ring, paths, worn spots), drawn in world metres:
// the texture spans the square of half size `half` around (pcx, pcz); u → +x, v → +z (flipY off).
function WLD_vilGroundTexture(S, pcx, pcz, half) {
  const tex = makeCanvasTexture(1024, 1024, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const k = w / (2 * half), X = (x) => (x - pcx) * k + w / 2, Z = (z) => (z - pcz) * k + h / 2;
    const rng = new SeededRNG(3391);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    // the whole yard is worn, darker towards the middle
    const cxp = X(WLD_VX), czp = Z(WLD_VZ), R = WLD_VR * k;
    const yard = ctx.createRadialGradient(cxp, czp, R * 0.1, cxp, czp, R * 1.12);
    yard.addColorStop(0, 'rgba(112,94,66,0.5)'); yard.addColorStop(0.7, 'rgba(112,96,68,0.36)');
    yard.addColorStop(0.93, 'rgba(110,96,70,0.26)'); yard.addColorStop(1, 'rgba(110,96,70,0)');
    ctx.fillStyle = yard;
    ctx.beginPath(); ctx.arc(cxp, czp, R * 1.12, 0, WLD_TAU); ctx.fill();
    // a path = the same polyline stroked several times, wide and faint to narrow and dense (soft, uneven edge)
    const path = (pts, width, dens) => {
      const pass = [1.7, 0.1, 1.3, 0.16, 1.0, 0.3, 0.66, 0.34];
      for (let p = 0; p < pass.length; p += 2) {
        ctx.strokeStyle = 'rgba(104,86,60,' + (pass[p + 1] * dens).toFixed(3) + ')';
        ctx.lineWidth = width * pass[p] * k;
        ctx.beginPath();
        ctx.moveTo(X(pts[0]), Z(pts[1]));
        for (let i = 2; i + 3 < pts.length; i += 2) {
          const mx = (pts[i] + pts[i + 2]) / 2, mz = (pts[i + 1] + pts[i + 3]) / 2;
          ctx.quadraticCurveTo(X(pts[i]), Z(pts[i + 1]), X(mx), Z(mz));
        }
        ctx.lineTo(X(pts[pts.length - 2]), Z(pts[pts.length - 1]));
        ctx.stroke();
      }
    };
    const blob = (x, z, r, dens) => {
      const g = ctx.createRadialGradient(X(x), Z(z), 0, X(x), Z(z), r * k);
      g.addColorStop(0, 'rgba(98,82,58,' + dens + ')'); g.addColorStop(0.6, 'rgba(100,84,60,' + (dens * 0.7).toFixed(3) + ')'); g.addColorStop(1, 'rgba(104,88,62,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(X(x), Z(z), r * k, 0, WLD_TAU); ctx.fill();
    };
    const L = (s, lx, lz) => { const p = WLD_toWorld(s, lx, lz); return [p.x, p.z]; };
    const cx = WLD_VX, cz = WLD_VZ, gl = S.gateLand, gs = S.gateSea;
    // main road: landing beach → land gate → around the quest stone → harbour gate → pier
    const road = [];
    for (let i = WLD_VPATH.length - 2; i >= 0; i -= 2) road.push(WLD_VPATH[i], WLD_VPATH[i + 1]);
    road.push(...L(gl, 0, -5), cx + 16, cz - 3.2, cx + 8.2, cz + 2.6, cx + 4.6, cz + 8.5, cx + 1.2, cz + 16, cx, cz + 24, gs.x, gs.z, cx, gs.z + 7, cx, S.pier.z + 1.5);
    path(road, 3.4, 1);
    // ring around the quest stone, branches to the tavern door, the smithy and the pen gate
    ctx.strokeStyle = 'rgba(104,86,60,0.34)'; ctx.lineWidth = 3.4 * k;
    ctx.beginPath(); ctx.arc(cxp, czp, 5.6 * k, 0, WLD_TAU); ctx.stroke();
    ctx.strokeStyle = 'rgba(104,86,60,0.2)'; ctx.lineWidth = 6 * k;
    ctx.beginPath(); ctx.arc(cxp, czp, 5.6 * k, 0, WLD_TAU); ctx.stroke();
    path([cx - 4.8, cz - 0.4, ...L(S.tavern, 0, 13), ...L(S.tavern, 0, 9)], 3.0, 0.9);
    path([cx + 2.4, cz - 5, ...L(S.smithy, 0.4, 9), ...L(S.smithy, 0.5, 3.4)], 2.4, 0.85);
    path([cx - 2.2, cz - 5.2, ...L(S.stable, 0.6, 13), ...L(S.stable, 0.3, 7.4)], 2.4, 0.85);
    // worn spots: forge floor, pen (mud), tavern front, gates, market, pier head on the beach
    blob(...L(S.smithy, 0.3, 0.8), 4.6, 0.62);
    blob(...L(S.stable, 0, 2.6), 6.2, 0.6); blob(...L(S.stable, 1.4, 4.2), 3.4, 0.4);
    blob(...L(S.tavern, 0, 10.5), 4.6, 0.5);
    blob(...L(gl, 0, 0.5), 4.4, 0.5); blob(...L(gs, 0, 0.5), 4.4, 0.5);
    blob(cx + 14, cz + 11, 6.5, 0.34); blob(cx - 13, cz + 15, 5.5, 0.3); blob(cx - 9, cz + 9, 3.6, 0.3);
    blob(cx, S.pier.z + 0.5, 4.2, 0.45);
    // v4: the rune altar — a worn spot around its platform and a footpath from the stone ring to its front
    if (S.altar) {
      blob(S.altar.x, S.altar.z, 3.6, 0.42);
      path([...L(S.altar, 0, 9.8), ...L(S.altar, 0, 6.2), ...L(S.altar, 0, 2.6)], 1.9, 0.62);
    }
    // v5: the rune portal — a worn blob under its dais, a footpath from its front to the stone ring, a trodden spot
    // where the Runen-Gelehrter stands
    if (S.portal) {
      blob(S.portal.x, S.portal.z, 4.2, 0.4);
      path([...L(S.portal, 0, 3.2), ...L(S.portal, -0.3, 6.0), ...L(S.portal, 0, 8.9)], 1.8, 0.6);
      if (S.scholar) blob(S.scholar.x, S.scholar.z, 1.6, 0.32);
    }
    // grass creeping back in, pebbles and darker damp patches
    ctx.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 5200; i++) {
      const a = rng.range(0, WLD_TAU), d = Math.sqrt(rng.next()) * (WLD_VR + 4);
      const x = i % 5 === 0 ? rng.range(pcx - half, pcx + half) : cx + Math.cos(a) * d, z = i % 5 === 0 ? rng.range(pcz - half, pcz + half) : cz + Math.sin(a) * d;
      ctx.fillStyle = 'rgba(0,0,0,' + rng.range(0.1, 0.34).toFixed(2) + ')';
      ctx.beginPath(); ctx.ellipse(X(x), Z(z), rng.range(1.2, 5.5), rng.range(1, 3.2), rng.range(0, 3.1), 0, WLD_TAU); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-atop';
    for (let i = 0; i < 2600; i++) {
      const a = rng.range(0, WLD_TAU), d = Math.sqrt(rng.next()) * (WLD_VR + 2);
      ctx.fillStyle = rng.next() < 0.55 ? 'rgba(58,46,32,' + rng.range(0.1, 0.3).toFixed(2) + ')' : 'rgba(150,132,100,' + rng.range(0.08, 0.26).toFixed(2) + ')';
      ctx.beginPath(); ctx.ellipse(X(cx + Math.cos(a) * d), Z(cz + Math.sin(a) * d), rng.range(0.8, 4.5), rng.range(0.7, 2.4), rng.range(0, 3.1), 0, WLD_TAU); ctx.fill();
    }
    // nothing under the tavern's plank floor (it lies at the same height)
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = '#000';
    ctx.save();
    ctx.translate(X(S.tavern.x), Z(S.tavern.z)); ctx.rotate(-S.tavern.rot);
    ctx.fillRect(-4.3 * k, -7.8 * k, 8.6 * k, 15.6 * k);
    ctx.restore();
    ctx.globalCompositeOperation = 'source-over';
  }, { anisotropy: 8 });
  tex.flipY = false;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Geometry helpers
// ─────────────────────────────────────────────────────────────────────────────────────────────
// Returns a shared scratch matrix (consume immediately).
function WLD_mat(x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  WLD_e1.set(rx, ry, rz, 'YXZ');
  WLD_q1.setFromEuler(WLD_e1);
  return WLD_m4.compose(WLD_p1.set(x, y, z), WLD_q1, WLD_s1.set(sx, sy, sz));
}

// Moves coincident vertices identically (hash of the position), so closed shapes stay closed.
function WLD_jitter(geo, amt, seed, ax = 1, ay = 1, az = 1) {
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const kx = Math.round(x * 53), ky = Math.round(y * 53), kz = Math.round(z * 53);
    const a = hash2(kx + ky * 131, kz - ky * 71, seed) - 0.5;
    const b = hash2(kx * 3 - kz * 17, ky + 9, seed + 31) - 0.5;
    const c = hash2(kz + kx * 57, ky * 5 - kx, seed + 67) - 0.5;
    pos.setXYZ(i, x + a * 2 * amt * ax, y + b * 2 * amt * ay, z + c * 2 * amt * az);
  }
  geo.computeVertexNormals();
  return geo;
}

// Merges many small transformed geometries into one non-indexed BufferGeometry with vertex colours.
class WLD_GeoBuilder {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.base = null; }

  // geo is consumed (disposed). m: Matrix4|null, color: THREE.Color, shade(x, y, z, col): optional per-vertex tint (local coords).
  add(geo, m, color, shade) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv;
    let mm = m || null;
    if (this.base) mm = mm ? WLD_m4b.multiplyMatrices(this.base, mm) : this.base;
    if (mm) WLD_m3.getNormalMatrix(mm);
    const P = this.p, N = this.n, U = this.u, C = this.c;
    const a = WLD_v1, b = WLD_v2, c = WLD_v3, nv = WLD_v4;
    for (let i = 0; i + 2 < pos.count; i += 3) {
      a.fromBufferAttribute(pos, i); b.fromBufferAttribute(pos, i + 1); c.fromBufferAttribute(pos, i + 2);
      const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z, vx = c.x - a.x, vy = c.y - a.y, vz = c.z - a.z;
      const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
      if (cx * cx + cy * cy + cz * cz < 1e-12) continue;               // degenerate (cone apex etc.)
      for (let k = 0; k < 3; k++) {
        const v = k === 0 ? a : (k === 1 ? b : c);
        const col = WLD_c1.copy(color);
        if (shade) shade(v.x, v.y, v.z, col);
        if (nor) nv.fromBufferAttribute(nor, i + k); else nv.set(0, 1, 0);
        if (mm) { v.applyMatrix4(mm); nv.applyMatrix3(WLD_m3).normalize(); }
        P.push(v.x, v.y, v.z);
        N.push(nv.x, nv.y, nv.z);
        if (uv) U.push(uv.getX(i + k), uv.getY(i + k)); else U.push(0.5, 0.5);
        C.push(col.r, col.g, col.b);
      }
    }
    if (g !== geo) g.dispose();
    geo.dispose();
    return this;
  }

  // One free triangle with per-vertex colours (no base matrix).
  tri(ax, ay, az, bx, by, bz, cx, cy, cz, ca, cb, cc) {
    const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (l < 1e-9) return this;
    nx /= l; ny /= l; nz /= l;
    this.p.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    this.n.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    this.u.push(0.2, 0, 0.8, 0, 0.5, 1);
    this.c.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b, cc.r, cc.g, cc.b);
    return this;
  }

  // A bent grass blade / reed rooted at (ox, 0, oz) leaning towards angle `ang`.
  blade(ox, oz, ang, lean, height, width, baseCol, tipCol) {
    const dx = Math.cos(ang), dz = Math.sin(ang), px = -dz * width * 0.5, pz = dx * width * 0.5;
    const mx = ox + dx * lean * 0.3, mz = oz + dz * lean * 0.3, my = height * 0.55;
    const tx = ox + dx * lean, tz = oz + dz * lean;
    const mid = WLD_c2.copy(baseCol).lerp(tipCol, 0.55);
    const mc = new THREE.Color().copy(mid);
    this.tri(ox - px, 0, oz - pz, ox + px, 0, oz + pz, mx + px * 0.7, my, mz + pz * 0.7, baseCol, baseCol, mc);
    this.tri(ox - px, 0, oz - pz, mx + px * 0.7, my, mz + pz * 0.7, mx - px * 0.7, my, mz - pz * 0.7, baseCol, mc, mc);
    this.tri(mx - px * 0.7, my, mz - pz * 0.7, mx + px * 0.7, my, mz + pz * 0.7, tx, height, tz, mc, mc, tipCol);
    return this;
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.computeBoundingSphere();
    this.p = this.n = this.u = this.c = null;
    return g;
  }
}

function WLD_col(hex) { return new THREE.Color(hex); }

// Spruce / fir / old pine / snow-dusted spruce. Reference size ≈ 10–13 m, feet at y = 0.
function WLD_treeGeo(variant) {
  const rng = new SeededRNG(900 + variant * 17);
  const b = new WLD_GeoBuilder();
  const cfg = [
    { H: 11.5, tiers: 5, r0: 2.55, y0: 1.9, base: 0x2b4c36, tip: 0x4f7a56, trunk: 0.34, snow: false },
    { H: 9.6, tiers: 4, r0: 3.05, y0: 1.4, base: 0x30554a, tip: 0x5a866e, trunk: 0.36, snow: false },
    { H: 13.2, tiers: 3, r0: 2.9, y0: 6.6, base: 0x34542f, tip: 0x61804a, trunk: 0.4, snow: false },
    { H: 10.6, tiers: 5, r0: 2.3, y0: 1.7, base: 0x2e5046, tip: 0xe6eef4, trunk: 0.32, snow: true }
  ][variant];
  const bark = WLD_col(variant === 2 ? 0x7a614a : 0x5e4b3a);
  const baseCol = WLD_col(cfg.base), tipCol = WLD_col(cfg.tip);
  const H = cfg.H, trunkH = H * 0.93;
  b.add(new THREE.CylinderGeometry(0.07, cfg.trunk, trunkH, 5, 1, true), WLD_mat(0, trunkH / 2 - 0.35, 0), bark,
    (x, y, z, c) => { c.multiplyScalar(0.72 + 0.4 * hash2(Math.round(x * 40), Math.round(y * 10 + z * 40), 5)); });
  if (variant === 2) {
    for (let i = 0; i < 4; i++) {                       // dead branch stubs on the bare trunk
      const a = rng.range(0, WLD_TAU), y = rng.range(2.6, 6.0), len = rng.range(0.7, 1.5);
      b.add(new THREE.CylinderGeometry(0.02, 0.07, len, 4, 1, true),
        WLD_mat(Math.sin(a) * len * 0.42, y, Math.cos(a) * len * 0.42, 1.25, a, 0), bark);
    }
  }
  for (let i = 0; i < cfg.tiers; i++) {
    const t = cfg.tiers > 1 ? i / (cfg.tiers - 1) : 0;
    const rad = lerp(cfg.r0, cfg.r0 * (variant === 2 ? 0.5 : 0.3), t) * rng.range(0.93, 1.08);
    const th = variant === 2 ? lerp(H * 0.24, H * 0.2, t) : lerp(H * 0.36, H * 0.25, t);
    const yb = lerp(cfg.y0, H - th, t);
    const cone = new THREE.ConeGeometry(rad, th, 7, 1, false);
    const cp = cone.attributes.position;
    const ph = rng.range(0, 6);
    for (let j = 0; j < cp.count; j++) {
      const y = cp.getY(j);
      if (y < 0) {
        const x = cp.getX(j), z = cp.getZ(j);
        if (x * x + z * z < 1e-6) continue;
        const a = Math.atan2(z, x);
        const k = 1 + 0.17 * Math.sin(a * 3 + ph);
        cp.setXYZ(j, x * k, y - 0.1 * th * Math.cos(a * 2 + ph * 1.7) - 0.05 * th, z * k);
      }
    }
    cone.computeVertexNormals();
    // Foliage normals: bend everything outward/upward so the skirts and undersides catch sky light
    // instead of going pitch black (the caps would otherwise only see the hemisphere ground colour).
    const cn = cone.attributes.normal;
    for (let j = 0; j < cp.count; j++) {
      const x = cp.getX(j), z = cp.getZ(j), rl = Math.hypot(x, z);
      let nx = cn.getX(j), ny = cn.getY(j), nz = cn.getZ(j);
      if (rl < 1e-4) { if (ny < 0) { nx = 0; ny = -1; nz = 0; } }
      else if (ny < -0.5) { nx = x / rl; ny = 0.2; nz = z / rl; }
      else { nx = nx * 0.7 + (x / rl) * 0.3; ny = ny * 0.7 + 0.3; nz = nz * 0.7 + (z / rl) * 0.3; }
      const nl = Math.hypot(nx, ny, nz) || 1;
      cn.setXYZ(j, nx / nl, ny / nl, nz / nl);
    }
    const shadeDark = 0.72 + 0.28 * t;
    b.add(cone, WLD_mat(rng.range(-0.12, 0.12), yb + th / 2, rng.range(-0.12, 0.12), rng.range(-0.05, 0.05), rng.range(0, WLD_TAU), rng.range(-0.05, 0.05)), baseCol,
      (x, y, z, c) => {
        if (x * x + z * z < 1e-6 && y < 0) { c.lerp(tipCol, cfg.snow ? 0.1 : 0.4).multiplyScalar(0.95); return; }    // underside centre
        const k = clamp((y + th / 2) / th, 0, 1);
        if (cfg.snow) c.multiplyScalar(shadeDark).lerp(tipCol, smoothstep(0.18, 0.62, k) * 0.92);
        else c.lerp(tipCol, Math.pow(k, 1.4)).multiplyScalar(shadeDark);
      });
  }
  return b.build();
}

function WLD_stumpGeo() {
  const b = new WLD_GeoBuilder();
  const bark = WLD_col(0x4d3d30), cut = WLD_col(0xb39a6e);
  b.add(new THREE.CylinderGeometry(0.3, 0.4, 0.75, 6, 1, false), WLD_mat(0, 0.3, 0), bark,
    (x, y, z, c) => { if (y > 0.3) c.copy(cut).multiplyScalar(x * x + z * z < 0.01 ? 0.8 : 1); });
  return b.build();
}

function WLD_rockGeo(variant) {
  let g;
  if (variant === 0) g = new THREE.DodecahedronGeometry(1, 0);
  else if (variant === 1) g = new THREE.IcosahedronGeometry(1, 0);
  else g = new THREE.BoxGeometry(1.7, 1.15, 1.25, 2, 2, 2);
  WLD_jitter(g, variant === 2 ? 0.2 : 0.23, 300 + variant * 7);
  if (variant === 0) g.scale(1, 0.72, 0.92);
  else if (variant === 1) g.scale(0.85, 1.05, 0.78);
  g.translate(0, variant === 1 ? 0.6 : 0.4, 0);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

// Iron vein: grey ore boulder with thick rusty-orange metallic bands and nuggets.
function WLD_ironGeo() {
  const b = new WLD_GeoBuilder();
  const rng = new SeededRNG(417);
  const stone = WLD_col(0xffffff);
  const body = WLD_jitter(new THREE.DodecahedronGeometry(1, 0), 0.2, 331);
  body.scale(1.05, 0.82, 0.95);
  b.add(body, WLD_mat(0, 0.5, 0), stone);
  const rust = new THREE.Color(2.6, 0.95, 0.28), bright = new THREE.Color(3.0, 1.75, 0.8);
  for (let i = 0; i < 4; i++) {                         // diagonal ore bands wrapped around the boulder
    const ry = i * 1.6 + 0.4, rz = rng.range(0.5, 1.0) * (i % 2 ? 1 : -1);
    b.add(new THREE.BoxGeometry(1.95, 0.2, 0.34), WLD_mat(0, 0.52 + (i - 1.5) * 0.12, 0, 0, ry, rz), rust,
      (x, y, z, c) => { if (hash2(Math.round(x * 9), Math.round(z * 9 + y * 5), 77 + i) > 0.55) c.copy(bright); });
  }
  for (let i = 0; i < 9; i++) {                         // nuggets
    const a = rng.range(0, WLD_TAU), e = rng.range(0.1, 1.25), r = 0.86;
    const g = new THREE.TetrahedronGeometry(rng.range(0.12, 0.22), 0);
    b.add(g, WLD_mat(Math.cos(a) * Math.cos(e) * r * 1.02, 0.5 + Math.sin(e) * r * 0.78, Math.sin(a) * Math.cos(e) * r * 0.92,
      rng.range(0, 3), rng.range(0, 3), rng.range(0, 3)), i % 3 ? rust : bright);
  }
  return b.build();
}

// v6 (§23.12): linear vertex colour of a hex scaled so its brightest channel is `peak` (the ore texture is dark; > 1 = lit metal).
function WLD_oreCol(hex, peak) {
  const c = new THREE.Color(hex);
  const m = Math.max(c.r, c.g, c.b, 1e-4);
  return c.multiplyScalar(peak / m);
}

// v6 ore veins (generalised WLD_ironGeo): the same jittered boulder, a patina on the stone (vertex-colour patches), ore bands
// in `band`, nuggets; each ore type has its own boulder shape and vein style. `ore_rune` also returns a crystal layer (shards
// rendered with an unlit material by the caller). → { body, crystal|null }
const WLD_ORE_LOOK = {
  //           seed  body shape        scale (x, y, z)     band peak, patina peak, coverage, bands, band w/h, nuggets
  ore_copper: { seed: 501, shape: 'dodeca', sc: [1.08, 0.78, 0.98], bandPk: 2.4, patPk: 1.25, cover: 0.34, bands: 5, bw: 0.15, bh: 0.3, nug: 12, nugR: [0.1, 0.2] },
  ore_tin:    { seed: 523, shape: 'box',    sc: [0.82, 0.9, 0.78],  bandPk: 1.55, patPk: 1.05, cover: 0.55, bands: 3, bw: 0.26, bh: 0.36, nug: 7, nugR: [0.1, 0.18] },
  ore_silver: { seed: 547, shape: 'icosa',  sc: [0.98, 0.95, 0.9],  bandPk: 3.0, patPk: 1.2, cover: 0.4, bands: 5, bw: 0.13, bh: 0.34, bl: 2.12, nug: 16, nugR: [0.07, 0.15] },
  ore_rune:   { seed: 571, shape: 'dodeca', sc: [0.98, 1.0, 0.92],  bandPk: 2.6, patPk: 1.05, cover: 0.42, bands: 4, bw: 0.1, bh: 0.24, nug: 6, nugR: [0.08, 0.14] }
};
function WLD_oreGeo(type) {
  const O = WLD_ore(type) || WLD_ORE_DEF.ore_copper, L = WLD_ORE_LOOK[type] || WLD_ORE_LOOK.ore_copper;
  const b = new WLD_GeoBuilder();
  const rng = new SeededRNG(L.seed);
  const white = WLD_col(0xffffff);
  const band = WLD_oreCol(O.band != null ? O.band : 0xc8733a, L.bandPk);
  const bright = band.clone().lerp(new THREE.Color(L.bandPk, L.bandPk, L.bandPk), 0.35).multiplyScalar(1.12);
  const patina = WLD_oreCol(O.patina != null ? O.patina : 0x777777, L.patPk);
  const stoneBase = type === 'ore_rune' ? 0.82 : (type === 'ore_silver' ? 1.0 : 0.92);
  let body;
  // subdivided once (unlike iron) so the patina can form patches instead of whole faces
  if (L.shape === 'icosa') body = new THREE.IcosahedronGeometry(1, 1);
  else if (L.shape === 'box') body = new THREE.BoxGeometry(1.5, 1.2, 1.35, 3, 3, 3);
  else body = new THREE.DodecahedronGeometry(1, 1);
  WLD_jitter(body, L.shape === 'box' ? 0.15 : 0.17, L.seed + 13);
  body.scale(L.sc[0], L.sc[1], L.sc[2]);
  const top = L.sc[1] * (L.shape === 'box' ? 0.6 : 1);
  // patina: blotchy patches (hash of the rounded vertex position, so shared corners agree), darker towards the ground
  b.add(body, WLD_mat(0, 0.5, 0), white, (x, y, z, c) => {
    const hsh = hash2(Math.round(x * 3.1 + 7), Math.round(z * 3.1 + y * 2.3), L.seed);
    const k = smoothstep(1 - L.cover - 0.12, 1 - L.cover + 0.12, hsh);
    c.setScalar(stoneBase).lerp(patina, k);
    c.multiplyScalar(0.8 + 0.2 * smoothstep(-0.6, 0.6, y / top));
  });
  // ore bands wrapped around the boulder (glinting spots by hash)
  for (let i = 0; i < L.bands; i++) {
    const ry = i * (WLD_TAU / L.bands) + rng.range(0.1, 0.6), rz = rng.range(0.45, 1.05) * (i % 2 ? 1 : -1);
    const y = 0.5 + (i - (L.bands - 1) / 2) * (0.5 / L.bands) * L.sc[1];
    b.add(new THREE.BoxGeometry((L.bl || 1.9) * L.sc[0], L.bw, L.bh), WLD_mat(0, y, 0, rng.range(-0.15, 0.15), ry, rz), band,
      (x, yy, z, c) => { if (hash2(Math.round(x * 9), Math.round(z * 9 + yy * 5), L.seed + 77 + i) > 0.55) c.copy(bright); });
  }
  // nuggets on the surface
  for (let i = 0; i < L.nug; i++) {
    const a = rng.range(0, WLD_TAU), e = rng.range(0.05, 1.25), r = 0.84;
    const g = type === 'ore_silver' ? new THREE.OctahedronGeometry(rng.range(L.nugR[0], L.nugR[1]), 0)
      : new THREE.TetrahedronGeometry(rng.range(L.nugR[0], L.nugR[1]), 0);
    b.add(g, WLD_mat(Math.cos(a) * Math.cos(e) * r * L.sc[0], 0.5 + Math.sin(e) * r * L.sc[1] * 0.92, Math.sin(a) * Math.cos(e) * r * L.sc[2],
      rng.range(0, 3), rng.range(0, 3), rng.range(0, 3)), i % 3 ? band : bright);
  }
  let crystal = null;
  if (type === 'ore_rune') {
    // glowing mithril shards breaking out of the top and the flanks (base dim, tip bright; drawn with an unlit material)
    const cb = new WLD_GeoBuilder(), base = new THREE.Color(0.42, 0.5, 0.62), tip = new THREE.Color(1.15, 1.15, 1.15);
    const crng = new SeededRNG(L.seed + 5);
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9 + crng.range(-0.25, 0.25), up = i === 0 ? 0 : crng.range(0.35, 0.95);
      const len = i === 0 ? 0.75 : crng.range(0.32, 0.58), w = i === 0 ? 0.15 : crng.range(0.07, 0.12);
      const g = new THREE.OctahedronGeometry(1, 0);
      g.scale(w, len, w * 0.85);
      g.translate(0, len * 0.55, 0);
      const r = i === 0 ? 0 : 0.6;
      const px = Math.cos(a) * r * L.sc[0], pz = Math.sin(a) * r * L.sc[2], py = 0.5 + (i === 0 ? 0.62 : 0.42 - up * 0.25) * L.sc[1];
      // tilt outwards from the boulder's centre
      cb.add(g, WLD_mat(px, py, pz, Math.sin(a) * up, 0, -Math.cos(a) * up), base,
        (x, y, z, c) => { c.lerp(tip, smoothstep(0.1, 1.0, y / (len * 1.1))); });
    }
    crystal = cb.build();
  }
  return { body: b.build(), crystal };
}

// Berry bush body (leafy lumps) and its berries (separate geometry so they can be hidden when picked).
function WLD_bushGeo(narco) {
  const rng = new SeededRNG(narco ? 612 : 511);
  const body = new WLD_GeoBuilder(), fruit = new WLD_GeoBuilder();
  const cols = narco ? [0x2c2342, 0x3a2a55, 0x25303a, 0x33244a] : [0x3a5a2c, 0x4a6c32, 0x31502a, 0x567a3a];
  const fruitCol = narco ? new THREE.Color(0.75, 0.22, 1.9) : new THREE.Color(1.9, 0.1, 0.16);
  const lumps = [];
  const n = narco ? 4 : 5;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * WLD_TAU + rng.range(-0.3, 0.3), d = i === 0 ? 0 : rng.range(0.28, 0.5);
    const r = i === 0 ? 0.62 : rng.range(0.4, 0.55);
    const x = Math.cos(a) * d, z = Math.sin(a) * d, y = i === 0 ? 0.62 : rng.range(0.36, 0.5);
    lumps.push(x, y, z, r);
    const g = WLD_jitter(new THREE.IcosahedronGeometry(r, 0), r * 0.2, 520 + i * 3 + (narco ? 50 : 0));
    const col = WLD_col(cols[i % cols.length]);
    body.add(g, WLD_mat(x, y, z, 0, rng.range(0, 6), 0, 1, narco ? 1.05 : 0.86, 1), col,
      (px, py, pz, c) => { c.multiplyScalar(0.7 + 0.45 * clamp((py + r) / (2 * r), 0, 1)); });
  }
  if (narco) {                                          // thorny spikes
    const spike = WLD_col(0x4a3568);
    for (let i = 0; i < 7; i++) {
      const a = rng.range(0, WLD_TAU), e = rng.range(0.3, 1.2);
      body.add(new THREE.ConeGeometry(0.09, 0.62, 4, 1, true),
        WLD_mat(Math.cos(a) * Math.cos(e) * 0.55, 0.6 + Math.sin(e) * 0.5, Math.sin(a) * Math.cos(e) * 0.55, Math.PI / 2 - e, -a + Math.PI / 2, 0), spike);
    }
  }
  const berries = narco ? 14 : 20;
  for (let i = 0; i < berries; i++) {
    const li = (i % n) * 4;
    const a = rng.range(0, WLD_TAU), e = rng.range(-0.1, 1.2), r = lumps[li + 3] * 1.0;
    fruit.add(new THREE.OctahedronGeometry(narco ? 0.075 : 0.07, 0),
      WLD_mat(lumps[li] + Math.cos(a) * Math.cos(e) * r, lumps[li + 1] + Math.sin(e) * r * (narco ? 1.05 : 0.86), lumps[li + 2] + Math.sin(a) * Math.cos(e) * r,
        rng.range(0, 3), rng.range(0, 3), 0), fruitCol);
  }
  return { body: body.build(), fruit: fruit.build() };
}

function WLD_appleGeo() {
  const rng = new SeededRNG(733);
  const body = new WLD_GeoBuilder(), fruit = new WLD_GeoBuilder();
  const bark = WLD_col(0x5a4332);
  body.add(new THREE.CylinderGeometry(0.2, 0.3, 1.7, 6, 1, true), WLD_mat(0.05, 0.75, 0, 0, 0, -0.08), bark);
  body.add(new THREE.CylinderGeometry(0.14, 0.2, 1.5, 5, 1, true), WLD_mat(0.2, 2.2, 0.05, 0.12, 0, -0.22), bark);
  body.add(new THREE.CylinderGeometry(0.06, 0.12, 1.5, 4, 1, true), WLD_mat(-0.45, 2.5, 0.2, 0.3, 0, 0.75), bark);
  body.add(new THREE.CylinderGeometry(0.06, 0.11, 1.4, 4, 1, true), WLD_mat(0.75, 2.75, -0.3, -0.4, 0, -0.8), bark);
  const cols = [0x4f7034, 0x5e7e3a, 0x466a30, 0x6a8a42];
  const lumps = [0.2, 3.9, 0, 1.55, -1.1, 3.3, 0.4, 1.15, 1.35, 3.4, -0.5, 1.2, 0.3, 3.2, 1.2, 1.1, -0.2, 3.3, -1.2, 1.1, 0.4, 4.7, -0.1, 0.95];
  for (let i = 0; i < lumps.length; i += 4) {
    const r = lumps[i + 3];
    const g = WLD_jitter(new THREE.IcosahedronGeometry(r, 1), r * 0.13, 740 + i);
    body.add(g, WLD_mat(lumps[i], lumps[i + 1], lumps[i + 2], 0, rng.range(0, 6), 0, 1, 0.8, 1), WLD_col(cols[(i / 4) % cols.length]),
      (px, py, pz, c) => { c.multiplyScalar(0.66 + 0.5 * clamp((py + r) / (2 * r), 0, 1)); });
  }
  const red = new THREE.Color(1.9, 0.16, 0.1), red2 = new THREE.Color(1.7, 0.5, 0.12);
  for (let i = 0; i < 20; i++) {
    const li = (i % 5) * 4;
    const a = rng.range(0, WLD_TAU), e = rng.range(-0.55, 0.5), r = lumps[li + 3] * 1.01;
    fruit.add(new THREE.OctahedronGeometry(0.13, 1),
      WLD_mat(lumps[li] + Math.cos(a) * Math.cos(e) * r, lumps[li + 1] + Math.sin(e) * r * 0.8, lumps[li + 2] + Math.sin(a) * Math.cos(e) * r), i % 4 ? red : red2);
  }
  return { body: body.build(), fruit: fruit.build() };
}

function WLD_pickupGeo(kind) {
  const b = new WLD_GeoBuilder();
  const white = WLD_col(0xffffff);
  if (kind === 'stone') {
    const spots = [0, 0, 0.2, 0.24, 0.1, 0.15, -0.2, -0.12, 0.13];
    for (let i = 0; i < spots.length; i += 3) {
      const g = WLD_jitter(new THREE.DodecahedronGeometry(spots[i + 2], 0), spots[i + 2] * 0.22, 800 + i);
      b.add(g, WLD_mat(spots[i], spots[i + 2] * 0.5, spots[i + 1], 0, i, 0, 1, 0.68, 1), white);
    }
  } else if (kind === 'flint') {
    const spots = [0, 0, 0.2, 0.4, 0.22, 0.1, 0.15, 2.1, -0.16, -0.14, 0.13, 4.0];
    for (let i = 0; i < spots.length; i += 4) {
      b.add(new THREE.TetrahedronGeometry(spots[i + 2], 0), WLD_mat(spots[i], spots[i + 2] * 0.34, spots[i + 1], 0.5, spots[i + 3], 0.3, 0.75, 0.5, 1.9), white);
    }
  } else {
    b.add(new THREE.CylinderGeometry(0.045, 0.065, 1.25, 5, 1, false), WLD_mat(0, 0.07, 0, Math.PI / 2, 0, 0), white);
    b.add(new THREE.CylinderGeometry(0.02, 0.035, 0.5, 4, 1, false), WLD_mat(0.14, 0.13, 0.2, Math.PI / 2 - 0.3, 0.9, 0), white);
    b.add(new THREE.CylinderGeometry(0.018, 0.03, 0.36, 4, 1, false), WLD_mat(-0.1, 0.1, -0.25, Math.PI / 2 - 0.2, -0.8, 0), white);
  }
  return b.build();
}

// Reeds / tall grass (fiber plant), small grass tuft and fern rosette.
function WLD_plantGeo(kind) {
  const rng = new SeededRNG(kind === 'reed' ? 911 : (kind === 'tuft' ? 913 : 917));
  const b = new WLD_GeoBuilder();
  if (kind === 'reed') {
    const base = WLD_col(0x4c5a33), tip = WLD_col(0xb3a765), head = WLD_col(0x6e4f2c);
    for (let i = 0; i < 11; i++) {
      const a = rng.range(0, WLD_TAU), d = rng.range(0, 0.22);
      b.blade(Math.cos(a) * d, Math.sin(a) * d, a + rng.range(-0.6, 0.6), rng.range(0.1, 0.5), rng.range(0.85, 1.5), rng.range(0.045, 0.075), base, tip);
    }
    for (let i = 0; i < 3; i++) {                        // seed heads
      const a = rng.range(0, WLD_TAU), d = rng.range(0.05, 0.2), h = rng.range(1.25, 1.6);
      b.add(new THREE.CylinderGeometry(0.012, 0.016, h, 3, 1, true), WLD_mat(Math.cos(a) * d, h / 2, Math.sin(a) * d, 0.06, a, 0), base);
      b.add(new THREE.CylinderGeometry(0.02, 0.045, 0.26, 4, 1, false), WLD_mat(Math.cos(a) * d, h + 0.08, Math.sin(a) * d, 0.06, a, 0), head);
    }
  } else if (kind === 'tuft') {
    const base = WLD_col(0x445530), tip = WLD_col(0x8a9458);
    for (let i = 0; i < 7; i++) {
      const a = rng.range(0, WLD_TAU), d = rng.range(0, 0.16);
      b.blade(Math.cos(a) * d, Math.sin(a) * d, a + rng.range(-0.5, 0.5), rng.range(0.1, 0.36), rng.range(0.32, 0.7), rng.range(0.05, 0.085), base, tip);
    }
  } else {
    const base = WLD_col(0x2a4026), tip = WLD_col(0x4d6a3a);
    for (let i = 0; i < 6; i++) {                        // arching fronds
      const a = (i / 6) * WLD_TAU + rng.range(-0.25, 0.25), len = rng.range(0.6, 0.95);
      const dx = Math.cos(a), dz = Math.sin(a), px = -dz, pz = dx;
      const w0 = 0.07, w1 = 0.2, w2 = 0.12;
      const x1 = dx * len * 0.45, z1 = dz * len * 0.45, y1 = 0.42, x2 = dx * len, z2 = dz * len, y2 = 0.24;
      const mc = new THREE.Color().copy(base).lerp(tip, 0.5);
      b.tri(-px * w0, 0.02, -pz * w0, px * w0, 0.02, pz * w0, x1 + px * w1, y1, z1 + pz * w1, base, base, mc);
      b.tri(-px * w0, 0.02, -pz * w0, x1 + px * w1, y1, z1 + pz * w1, x1 - px * w1, y1, z1 - pz * w1, base, mc, mc);
      b.tri(x1 - px * w1, y1, z1 - pz * w1, x1 + px * w1, y1, z1 + pz * w1, x2 + px * w2 * 0.3, y2, z2 + pz * w2 * 0.3, mc, mc, tip);
      b.tri(x1 - px * w1, y1, z1 - pz * w1, x2 + px * w2 * 0.3, y2, z2 + pz * w2 * 0.3, x2 - px * w2 * 0.3, y2, z2 - pz * w2 * 0.3, mc, tip, tip);
    }
  }
  return b.build();
}

function WLD_driftwoodGeo() {
  const b = new WLD_GeoBuilder();
  const c = WLD_col(0xffffff);
  const trunk = WLD_jitter(new THREE.CylinderGeometry(0.12, 0.2, 3.4, 6, 3, false), 0.035, 950);
  b.add(trunk, WLD_mat(0, 0.14, 0, Math.PI / 2, 0, 0), c);
  b.add(new THREE.CylinderGeometry(0.03, 0.08, 0.9, 4, 1, false), WLD_mat(0.3, 0.32, 0.6, 1.1, 1.2, 0), c);
  b.add(new THREE.CylinderGeometry(0.025, 0.06, 0.6, 4, 1, false), WLD_mat(-0.2, 0.3, -0.7, 0.9, -1.4, 0), c);
  return b.build();
}

// Tall carved monolith (runestones and standing stones): tapered slab, chipped rounded top, base sunk into the ground.
function WLD_monolithGeo() {
  const g = new THREE.BoxGeometry(1.15, 3.9, 0.44, 4, 7, 1);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i) + 1.95 - 0.5, z = pos.getZ(i);      // base 0.5 m below ground
    const t = clamp(y / 3.4, 0, 1);
    x *= 1 - 0.3 * t * t;                                                    // taper
    z *= 1 - 0.25 * t;
    if (y > 3.0) y -= Math.pow(Math.abs(x) / 0.45, 2) * 0.38;                // rounded shoulders
    pos.setXYZ(i, x, y, z);
  }
  WLD_jitter(g, 0.035, 1203, 1, 1, 0.3);
  g.computeBoundingSphere();
  return g;
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Procedural textures
// ─────────────────────────────────────────────────────────────────────────────────────────────
// Tileable value noise on a `period` lattice (u, v in lattice units).
function WLD_tileNoise(u, v, period, seed) {
  const xi = Math.floor(u), yi = Math.floor(v);
  const tx = u - xi, ty = v - yi;
  const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
  const x0 = ((xi % period) + period) % period, x1 = (x0 + 1) % period;
  const y0 = ((yi % period) + period) % period, y1 = (y0 + 1) % period;
  const a = hash2(x0, y0, seed), b = hash2(x1, y0, seed), c = hash2(x0, y1, seed), d = hash2(x1, y1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

// Subtle, almost neutral ground detail (multiplies the terrain vertex colours).
function WLD_groundTexture() {
  return makeCanvasTexture(256, 256, (ctx, w, h) => {
    const img = ctx.createImageData(w, h), d = img.data;
    const rng = new SeededRNG(4411);
    let k = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const u = x / w, v = y / h;
        const n = WLD_tileNoise(u * 6, v * 6, 6, 3) * 0.45 + WLD_tileNoise(u * 14, v * 14, 14, 5) * 0.3 + WLD_tileNoise(u * 40, v * 40, 40, 9) * 0.25;
        const g = 255 * clamp(0.7 + n * 0.36 + (rng.next() - 0.5) * 0.12, 0, 1);
        d[k++] = g; d[k++] = g * 0.995; d[k++] = g * 0.98; d[k++] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    ctx.lineCap = 'round';
    for (let i = 0; i < 520; i++) {                      // blades / needles / pebbles
      const x = rng.next() * w, y = rng.next() * h, a = rng.next() * Math.PI, l = rng.range(2, 6);
      ctx.strokeStyle = rng.next() < 0.5 ? 'rgba(0,0,0,0.16)' : 'rgba(255,255,255,0.14)';
      ctx.lineWidth = rng.range(0.6, 1.4);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke();
    }
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = rng.next() < 0.6 ? 'rgba(0,0,0,0.15)' : 'rgba(255,255,255,0.16)';
      ctx.beginPath(); ctx.arc(rng.next() * w, rng.next() * h, rng.range(0.8, 2.2), 0, WLD_TAU); ctx.fill();
    }
  }, { anisotropy: 8 });
}

// Greyscale streaks shared by needles, bark and leaves (multiplies vertex colours).
function WLD_foliageTexture() {
  return makeCanvasTexture(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#d6d6d6'; ctx.fillRect(0, 0, w, h);
    const rng = new SeededRNG(4517);
    ctx.lineCap = 'round';
    for (let i = 0; i < 700; i++) {
      const x = rng.next() * w, y = rng.next() * h, l = rng.range(5, 18), a = Math.PI / 2 + rng.range(-0.45, 0.45);
      const g = rng.next() < 0.55 ? Math.floor(rng.range(120, 175)) : Math.floor(rng.range(225, 255));
      ctx.strokeStyle = 'rgba(' + g + ',' + g + ',' + g + ',0.55)';
      ctx.lineWidth = rng.range(0.8, 2.2);
      for (let oy = -h; oy <= h; oy += h) {
        for (let ox = -w; ox <= w; ox += w) {
          ctx.beginPath(); ctx.moveTo(x + ox, y + oy); ctx.lineTo(x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l); ctx.stroke();
        }
      }
    }
  });
}

const WLD_RUNES = [
  [[0.3, 1, 0.3, 0], [0.3, 0.3, 0.8, 0.05], [0.3, 0.55, 0.8, 0.3]],
  [[0.25, 1, 0.25, 0, 0.75, 0.35, 0.75, 1]],
  [[0.3, 1, 0.3, 0], [0.3, 0.25, 0.7, 0.5, 0.3, 0.75]],
  [[0.3, 1, 0.3, 0, 0.75, 0.25], [0.3, 0.3, 0.75, 0.55]],
  [[0.3, 1, 0.3, 0, 0.72, 0.22, 0.3, 0.48, 0.75, 1]],
  [[0.7, 0.15, 0.3, 0.5, 0.7, 0.85]],
  [[0.2, 0.1, 0.8, 0.9], [0.8, 0.1, 0.2, 0.9]],
  [[0.25, 0, 0.25, 1], [0.75, 0, 0.75, 1], [0.25, 0.35, 0.75, 0.65]],
  [[0.5, 0, 0.5, 1], [0.25, 0.35, 0.75, 0.65]],
  [[0.5, 0, 0.5, 1]],
  [[0.5, 1, 0.5, 0], [0.2, 0.3, 0.5, 0, 0.8, 0.3]],
  [[0.3, 1, 0.3, 0, 0.7, 0.25, 0.3, 0.5, 0.7, 0.75, 0.3, 1]],
  [[0.2, 1, 0.2, 0, 0.8, 0.45], [0.8, 1, 0.8, 0, 0.2, 0.45]],
  [[0.35, 1, 0.35, 0, 0.75, 0.3]],
  [[0.2, 1, 0.5, 0.62, 0.8, 1], [0.5, 0.62, 0.22, 0.33, 0.5, 0.04, 0.78, 0.33, 0.5, 0.62]],
  [[0.65, 0, 0.35, 0.3, 0.65, 0.6, 0.35, 1]],
  [[0.5, 1, 0.5, 0], [0.2, 0, 0.5, 0.4, 0.8, 0]]
];

// White-on-transparent runestone carving: serpent band with runes around a knotwork tree.
function WLD_runeTexture(seed) {
  const tex = makeCanvasTexture(256, 512, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const rng = new SeededRNG(seed);
    ctx.strokeStyle = '#ffffff'; ctx.fillStyle = '#ffffff';
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.shadowColor = 'rgba(255,255,255,0.9)'; ctx.shadowBlur = 7;
    const cx = w / 2, top = 120, bot = h - 34;
    const band = (inset, lw) => {
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(inset + 26, bot); ctx.lineTo(inset + 12, top);
      ctx.arc(cx, top, cx - inset - 12, Math.PI, 0);
      ctx.lineTo(w - inset - 26, bot);
      ctx.stroke();
    };
    band(20, 5); band(54, 4);
    // serpent head (bottom left) and curled tail (bottom right)
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(46, bot); ctx.quadraticCurveTo(40, bot + 24, 70, bot + 16); ctx.quadraticCurveTo(92, bot + 8, 80, bot - 6); ctx.stroke();
    ctx.beginPath(); ctx.arc(72, bot + 6, 3, 0, WLD_TAU); ctx.fill();
    ctx.beginPath(); ctx.moveTo(w - 46, bot); ctx.quadraticCurveTo(w - 40, bot + 26, w - 72, bot + 18); ctx.quadraticCurveTo(w - 94, bot + 6, w - 76, bot - 2); ctx.stroke();
    // runes inside the band
    const glyph = (gx, gy, rot, size) => {
      const g = WLD_RUNES[rng.int(0, WLD_RUNES.length - 1)];
      ctx.save();
      ctx.translate(gx, gy); ctx.rotate(rot);
      ctx.lineWidth = 3.2;
      for (const line of g) {
        ctx.beginPath();
        for (let i = 0; i < line.length; i += 2) {
          const px = (line[i] - 0.5) * size * 0.7, py = (line[i + 1] - 0.5) * size;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      ctx.restore();
    };
    const rad = cx - 49;                                 // centre line of the arched band
    for (let y = bot - 22; y > top + 8; y -= 32) {
      const t = (bot - y) / (bot - top);
      glyph(63 - 14 * t, y, 0, 22);
      glyph(w - 63 + 14 * t, y, 0, 22);
    }
    for (let a = 0; a < 6; a++) {
      const ang = Math.PI + (a + 0.5) * (Math.PI / 6);
      glyph(cx + Math.cos(ang) * rad, top + Math.sin(ang) * rad, ang + Math.PI / 2, 22);
    }
    // centre: world tree with knotted branches and a ring
    ctx.lineWidth = 4.5;
    ctx.beginPath(); ctx.moveTo(cx, bot - 14); ctx.lineTo(cx, top + 6); ctx.stroke();
    for (let i = 0; i < 4; i++) {
      const y = bot - 60 - i * 62, s = 34 - i * 4;
      ctx.beginPath(); ctx.moveTo(cx, y); ctx.quadraticCurveTo(cx - s, y - 6, cx - s, y - 34); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx, y); ctx.quadraticCurveTo(cx + s, y - 6, cx + s, y - 34); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx - s, y - 38, 4, 0, WLD_TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + s, y - 38, 4, 0, WLD_TAU); ctx.fill();
    }
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(cx, top - 14, 24, 0, WLD_TAU); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx - 24, top - 14); ctx.lineTo(cx + 24, top - 14); ctx.moveTo(cx, top - 38); ctx.lineTo(cx, top + 10); ctx.stroke();
    // roots
    ctx.beginPath(); ctx.moveTo(cx, bot - 14); ctx.quadraticCurveTo(cx - 18, bot - 4, cx - 30, bot - 22); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx, bot - 14); ctx.quadraticCurveTo(cx + 18, bot - 4, cx + 30, bot - 22); ctx.stroke();
  });
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function WLD_glowTexture() {
  const tex = makeCanvasTexture(64, 64, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.42)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  });
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

// Ground decal geometry: the triangles of the terrain mesh (same vertices, same triangulation) that cover the square
// of half-size `half` around (cx, cz), lifted by `lift`, with UVs spanning that square (texture must clamp to a
// transparent edge). It follows every slope and crease of the rendered ground exactly. World coordinates.
function WLD_terrainPatch(terrainGeo, cx, cz, half, lift) {
  const P = terrainGeo.attributes.position.array, n1 = Math.round(Math.sqrt(P.length / 3)), N = n1 - 1;
  const cellOf = (c, stride, off) => { let i = 0; while (i < N - 1 && P[(i + 1) * stride + off] <= c) i++; return i; };
  const i0 = cellOf(cx - half, 3, 0), i1 = cellOf(cx + half, 3, 0);
  const j0 = cellOf(cz - half, n1 * 3, 2), j1 = cellOf(cz + half, n1 * 3, 2);
  const w = i1 - i0 + 2, h = j1 - j0 + 2;
  const pos = new Float32Array(w * h * 3), uv = new Float32Array(w * h * 2), idx = [];
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const k = ((j0 + j) * n1 + i0 + i) * 3, o = j * w + i;
      pos[o * 3] = P[k]; pos[o * 3 + 1] = P[k + 1] + lift; pos[o * 3 + 2] = P[k + 2];
      uv[o * 2] = (P[k] - cx) / (half * 2) + 0.5; uv[o * 2 + 1] = (P[k + 2] - cz) / (half * 2) + 0.5;
      if (i < w - 1 && j < h - 1) idx.push(o, o + w, o + 1, o + 1, o + w, o + w + 1);   // as in _buildTerrain
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeBoundingSphere();
  return geo;
}

// Tattered war banner: faded red cloth with a pale raven-knot emblem.
function WLD_bannerTexture() {
  const tex = makeCanvasTexture(128, 256, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#6e1f1a'); g.addColorStop(1, '#3f1210');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    const rng = new SeededRNG(77);
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = rng.next() < 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(255,200,170,0.06)';
      ctx.fillRect(rng.next() * w, rng.next() * h, rng.range(1, 3), rng.range(4, 16));
    }
    ctx.strokeStyle = 'rgba(214,190,130,0.85)'; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const cx = w / 2, cy = h * 0.4;
    ctx.beginPath(); ctx.arc(cx, cy, 34, 0, WLD_TAU); ctx.stroke();
    ctx.beginPath();                                    // valknut-like triple triangle
    for (let k = 0; k < 3; k++) {
      const a = -Math.PI / 2 + k * (WLD_TAU / 3);
      const x0 = cx + Math.cos(a) * 26, y0 = cy + Math.sin(a) * 26;
      const x1 = cx + Math.cos(a + 2.2) * 20, y1 = cy + Math.sin(a + 2.2) * 20;
      const x2 = cx + Math.cos(a - 2.2) * 20, y2 = cy + Math.sin(a - 2.2) * 20;
      ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.lineTo(x2, y2); ctx.closePath();
    }
    ctx.lineWidth = 3.5; ctx.stroke();
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(14, 10); ctx.lineTo(w - 14, 10); ctx.moveTo(14, 22); ctx.lineTo(w - 14, 22); ctx.stroke();
    for (let i = 0; i < 6; i++) {                        // stains and tears
      ctx.fillStyle = 'rgba(10,6,4,0.35)';
      ctx.beginPath(); ctx.ellipse(rng.next() * w, h * 0.55 + rng.next() * h * 0.45, rng.range(5, 16), rng.range(8, 26), rng.next(), 0, WLD_TAU); ctx.fill();
    }
  });
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

// Tileable water ripple map: RGB = tangent-space normal, A = foam noise.
function WLD_rippleTexture() {
  const S = 128, data = new Uint8Array(S * S * 4), hgt = new Float32Array(S * S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = x / S, v = y / S;
      hgt[y * S + x] = WLD_tileNoise(u * 5, v * 5, 5, 21) * 0.55 + WLD_tileNoise(u * 11, v * 11, 11, 22) * 0.3 + WLD_tileNoise(u * 23, v * 23, 23, 23) * 0.15;
    }
  }
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const xl = (x + S - 1) % S, xr = (x + 1) % S, yu = (y + S - 1) % S, yd = (y + 1) % S;
      let nx = (hgt[y * S + xl] - hgt[y * S + xr]) * 9, ny = (hgt[yu * S + x] - hgt[yd * S + x]) * 9, nz = 1;
      const l = Math.sqrt(nx * nx + ny * ny + nz * nz);
      nx /= l; ny /= l; nz /= l;
      const u = x / S, v = y / S;
      const foam = WLD_tileNoise(u * 9, v * 9, 9, 31) * 0.6 + WLD_tileNoise(u * 21, v * 21, 21, 32) * 0.4;
      const k = (y * S + x) * 4;
      data[k] = (nx * 0.5 + 0.5) * 255; data[k + 1] = (ny * 0.5 + 0.5) * 255; data[k + 2] = (nz * 0.5 + 0.5) * 255; data[k + 3] = clamp(foam, 0, 1) * 255;
    }
  }
  const tex = new THREE.DataTexture(data, S, S, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Shaders (sky dome, aurora)
// ─────────────────────────────────────────────────────────────────────────────────────────────
const WLD_SKY_VERT = [
  'varying vec3 vDir;',
  'void main() {',
  '  vDir = position;',
  '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
  '}'
].join('\n');

const WLD_SKY_FRAG = [
  'uniform vec3 uZenith; uniform vec3 uHorizon; uniform vec3 uCloudCol; uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec3 uMoonDir;',
  'uniform float uTime; uniform float uSunAmt; uniform float uMoonAmt; uniform float uCover;',
  'varying vec3 vDir;',
  'float wldHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }',
  'float wldNoise(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);',
  '  return mix(mix(wldHash(i), wldHash(i + vec2(1.0, 0.0)), f.x), mix(wldHash(i + vec2(0.0, 1.0)), wldHash(i + vec2(1.0, 1.0)), f.x), f.y); }',
  'float wldFbm(vec2 p) { float a = 0.5; float s = 0.0; for (int i = 0; i < 4; i++) { s += a * wldNoise(p); p = p * 2.03 + vec2(17.3, 9.1); a *= 0.5; } return s; }',
  'void main() {',
  '  vec3 d = normalize(vDir);',
  '  float y = d.y;',
  '  vec3 col = mix(uHorizon, uZenith, pow(smoothstep(0.0, 0.8, y), 0.65));',
  '  float sd = max(dot(d, uSunDir), 0.0);',
  '  float md = max(dot(d, uMoonDir), 0.0);',
  '  col += uSunCol * (pow(sd, 5.0) * 0.2 + pow(sd, 42.0) * 0.38) * uSunAmt;',
  '  col += vec3(0.30, 0.42, 0.70) * (pow(md, 30.0) * 0.07 + pow(md, 400.0) * 0.2) * uMoonAmt;',
  '  float sunDisc = smoothstep(0.99930, 0.99962, sd) * uSunAmt;',
  '  col = mix(col, uSunCol * 1.6 + vec3(0.35), sunDisc);',
  '  float moonDisc = smoothstep(0.99955, 0.99972, md) * uMoonAmt;',
  '  vec3 mr = d - uMoonDir * dot(d, uMoonDir);',
  '  float crater = wldNoise(mr.xy * 150.0 + mr.zz * 90.0 + 3.0) * 0.6 + wldNoise(mr.xz * 310.0 + 11.0) * 0.4;',
  '  col = mix(col, vec3(0.80, 0.86, 0.96) * (0.62 + 0.5 * crater), moonDisc);',
  '  float cy = max(y, 0.0) + 0.14;',
  '  vec2 cp = d.xz / cy * 0.75 + vec2(uTime * 0.0040, uTime * 0.0017);',
  '  float c = wldFbm(cp);',
  '  float c2 = wldFbm(cp * 2.7 + 5.0);',
  '  float cov = smoothstep(0.80 - uCover * 0.5, 1.04 - uCover * 0.5, c + 0.25 * c2);',
  '  float fade = smoothstep(0.015, 0.30, y);',
  '  vec3 ccol = uCloudCol * (0.70 + 0.45 * c2) + uSunCol * pow(sd, 3.0) * 0.32 * uSunAmt;',
  '  col = mix(col, ccol, cov * fade * 0.88);',
  '  col = mix(uHorizon, col, smoothstep(-0.03, 0.09, y));',
  '  gl_FragColor = vec4(col, 1.0);',
  '  #include <colorspace_fragment>',
  '}'
].join('\n');

const WLD_AURORA_VERT = [
  'varying vec2 vUv;',
  'void main() {',
  '  vUv = uv;',
  '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
  '}'
].join('\n');

const WLD_AURORA_FRAG = [
  'uniform float uT; uniform float uI;',
  'varying vec2 vUv;',
  'void main() {',
  '  float x = vUv.x * 14.0;',
  '  float w = sin(x * 1.3 + uT * 0.21) * 0.9 + sin(x * 2.9 - uT * 0.13) * 0.5 + sin(x * 0.57 + uT * 0.05) * 1.4;',
  '  float rays = 0.5 + 0.5 * sin(x * 21.0 + w * 3.0 + uT * 0.55);',
  '  float curtain = smoothstep(0.15, 0.95, 0.5 + 0.5 * sin(x * 0.9 + w));',
  '  float base = 0.16 + 0.12 * sin(x * 0.7 + uT * 0.08);',
  '  float v = vUv.y;',
  '  float vert = smoothstep(base, base + 0.05, v) * pow(max(0.0, 1.0 - (v - base) / (1.0 - base)), 2.4);',
  '  float edge = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);',
  '  float a = curtain * (0.45 + 0.55 * rays) * vert * edge * uI;',
  '  vec3 col = mix(vec3(0.12, 0.95, 0.5), vec3(0.42, 0.25, 0.9), smoothstep(0.25, 0.9, v));',
  '  gl_FragColor = vec4(col, a);',
  '  #include <colorspace_fragment>',
  '}'
].join('\n');

// ─────────────────────────────────────────────────────────────────────────────────────────────
// WorldGenerator
// ─────────────────────────────────────────────────────────────────────────────────────────────
class WorldGenerator {
  constructor() {
    // public state (contract)
    this.time = 0.30;                     // 0 = midnight, 0.25 sunrise, 0.5 noon, 0.75 sunset
    this.day = 1;
    this.clock = 0;                       // running seconds (respawn timers, animation)
    this.sun = null; this.moon = null; this.hemi = null;
    this.spawnPoint = new THREE.Vector3();
    this.dock = { pos: new THREE.Vector3() };
    this.springs = [];                    // { pos, radius }
    this.runestones = [];                 // { pos, read, id, ... }
    this.nodes = [];
    this.village = null;                  // Kattegat outpost (CONTRACT §19.6), filled by _layout()
    this.treasures = [];                  // { id, pos, opened } — one chest beside every runestone (filled by init())
    this.sunDir = new THREE.Vector3(0.4, 0.7, 0.6).normalize();     // from the ground towards the sun
    this.moonDir = new THREE.Vector3(-0.4, 0.6, -0.5).normalize();
    this.group = null;
    this.ready = false;
    this.initMs = 0;

    // private
    this._night = 0;
    this._el = 0.3;
    this._wn = 0; this._wt = 0; this._wd = 1;
    this._cellNodes = new Array(WLD_GRID_N * WLD_GRID_N).fill(null);
    this._cellSolids = new Array(WLD_GRID_N * WLD_GRID_N).fill(null);
    this._reserved = [];
    this._monoliths = [];
    this._decorRocks = [];
    this._kinds = {};
    this._dead = [];
    this._shakes = [];
    this._falls = [];
    this._stumps = null;
    this._stumpOwner = [];
    this._stumpNext = 0;
    this._qA = []; this._qB = [];
    this._tmpDrops = [];
    this._respawnTimer = 0;
    this._prewarm = 4;
    this._inter = { dist: 0, label: '', action: null };
    this._interNode = null; this._interRune = null; this._interSpring = null;
    this._actNode = () => this._pickNode(this._interNode);
    this._actRune = () => this._readRune(this._interRune);
    this._actSpring = () => this._useSpring(this._interSpring);
    this._actSea = () => this._scoopSea();
    this._interNpc = null; this._interChest = null;
    this._actNpc = () => this._talkNpc(this._interNpc);
    this._actStone = () => this._useQuestStone();
    this._actChest = () => this._openTreasure(this._interChest);
    // v4: village rune altar — pre-bound action, animation state (reused), flare on 'ritualDone' at the altar
    this._actAltar = () => this._useAltar();
    this._altarState = { flare: 0, near: false };
    this._onRitual = (p) => this._ritualFlare(p);
    // v5 (§22.13): scholar + rune portal — pre-bound actions, reused animation state, nameplate fade, chest guards switch
    this._actScholar = () => this._useScholar();
    this._actPortal = () => this._usePortal();
    this._portalState = { near: false, open: false };
    this._portalPos = new THREE.Vector3();
    this._plateA = -1;                    // last nameplate opacity handed to setOpacity (−1 = never)
    this.chestGuards = true;              // runtime flag (tests switch it off); not saved
    this._npcLabel = {};
    this._vsite = null;                   // site table of the outpost (pure layout)
    this._vil = null;                     // its scene objects (init)
    this._blk = null; this._blkN = 0;     // static ray blockers: 9 floats per box
    this._focus = new THREE.Vector3();
    this._cand = {};
    this._waveT = 0;
    this._windU = { value: 0 };
    this._fadeU = null;                   // conifer near-camera fade distance (shared shader uniform)
    this._waterU = null;
    this._skyU = null;
    this._auroraU = null;
    this._pal = null;
    this._banner = null;
    // ground cover buried by buildings (see _applyCover)
    this._coverLayers = [];               // decor instance layers: { mesh, xz, cells, mark, saved }
    this._covered = [];                   // non-solid nodes currently under a foundation
    this._coverStamp = 0;
    this._coverDirty = false;
    this._onStructures = () => this._applyCover();
    // v6 (§23.12): ore veins + loot bags
    this.oreCounts = {};                  // placed veins per ore type (filled by _placeOres)
    this._gemBuf = [];                    // res.gems of damageNode (reused)
    this.bags = [];                       // live loot bags { id, x, y, z, day, inv, model, float } — oldest first
    this._bagSeq = 0;
    this._bagEvictFloor = Infinity;                      // v6 final fix: bags with a higher id are not evicted (see _newBag)
    this._bagPool = [];                   // released bag models
    this._bagByInv = new Map();           // bag inventory → bag (glow refresh on 'invChanged')
    this._bagState = { near: false };     // reused model.update state
    this._bagWarm = null;                 // shader warm-up model (init → pool after a few frames)
    this._bagGeo = null; this._bagMat = null;   // fallback sack (only without Models.createLootBag)
    this._interBag = null;
    this._actBag = () => this._useBag(this._interBag);
    this._onInvChanged = (inv) => { const b = inv ? this._bagByInv.get(inv) : null; if (b) b._dirty = true; };
    this._layout();
  }

  // ── pure layout (no scene access): pier, spawn, spring basins ─────────────────────────────
  _layout() {
    WLD_basins.length = 0;
    WLD_pier.on = false;
    WLD_vil.on = false;                                  // v1 layout on the natural island
    const dx = WLD_BEACH_X + 6;
    let zr = 360;
    while (zr < 520 && WLD_terrain(dx, zr) > 1.05) zr += 0.5;
    const P = WLD_pier;
    P.cx = dx; P.zr = zr;
    P.x0 = dx - 1.7; P.x1 = dx + 1.7; P.z0 = zr - 2.5; P.z1 = zr + 34; P.zb = zr + 25; P.deck = 1.28;
    P.on = true;
    this.dock.pos.set(dx, P.deck, zr + 10);
    const sx = dx - 9, sz = zr - 15;
    this.spawnPoint.set(sx, WLD_terrain(sx, sz), sz);

    this.springs.length = 0;
    const targets = [sx + 34, sz - 96, -215, 205, 178, 252, 58, 72, -255, -72, 305, -62, -30, -212, 118, 150];
    for (let t = 0; t < targets.length; t += 2) {
      let bx = 0, bz = 0, bh = 0, bestScore = 1e9;
      for (let ring = 0; ring <= 70; ring += 7) {
        const steps = ring === 0 ? 1 : 10;
        for (let a = 0; a < steps; a++) {
          const ang = (a / steps) * WLD_TAU + ring * 0.13;
          const x = targets[t] + Math.cos(ang) * ring, z = targets[t + 1] + Math.sin(ang) * ring;
          const h = WLD_terrain(x, z);
          if (WLD_oS < 55 || h < 3.5 || h > 45 || WLD_oPm > 0.3) continue;
          let sl = 0;
          for (let k = 0; k < 6; k++) {
            const ka = k * 1.047;
            sl = Math.max(sl, Math.abs(WLD_terrain(x + Math.cos(ka) * 12, z + Math.sin(ka) * 12) - h) / 12);
          }
          if (sl > 0.2) continue;
          let ok = Math.hypot(x - sx, z - sz) > 45;
          for (let i = 0; i < this.springs.length && ok; i++) {
            if (Math.hypot(x - this.springs[i].pos.x, z - this.springs[i].pos.z) < 70) ok = false;
          }
          if (!ok) continue;
          const score = sl + ring * 0.002;
          if (score < bestScore) { bestScore = score; bx = x; bz = z; bh = h; }
        }
      }
      if (bestScore < 1e8) this.springs.push({ pos: new THREE.Vector3(bx, bh - 0.25, bz), radius: 18 * 0.44 });
    }
    for (const sp of this.springs) WLD_basins.push(sp.pos.x, sp.pos.z, sp.pos.y, 18);
    this._layoutVillage();
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // init
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  init() {
    if (this.ready) return;
    const t0 = performance.now();
    this.group = new THREE.Group();
    this.group.name = 'world';
    this._buildMaterials();
    this._buildTerrain();
    // v1 placement runs on the natural island (identical rng sequences → identical node ids and positions); what
    // ends up on the outpost's ground is removed afterwards, the rest around it is re-seated on the shaped terrain
    WLD_vil.on = false;
    this._planLandmarks();
    this._placeNodes();
    WLD_vil.on = true;
    this._vilClearNodes();
    this._buildNodeMeshes();
    WLD_vil.on = false;
    this._buildDecor();
    WLD_vil.on = true;
    this._vilClearLandmarks();
    this._planTreasures();
    this._buildLandmarks();
    this._buildDock();
    this._buildVillage();
    this._buildWater();
    this._buildSky();
    this._buildCandidates();
    G.scene.add(this.group);
    G.events.on('structuresChanged', this._onStructures);
    G.events.on('ritualDone', this._onRitual);
    G.events.on('invChanged', this._onInvChanged);
    this._warmBag();
    this.ready = true;
    this._updateSky(0);
    this.initMs = performance.now() - t0;
  }

  _buildMaterials() {
    const fol = WLD_foliageTexture();
    this._folTex = fol;
    const windU = this._windU;
    // `fade`: conifers dissolve (ordered dither) where they come between the third-person camera and the viking, so a
    // trunk or a crown right in front of the lens never blocks the view. Shadows are unaffected (depth material).
    const fadeU = this._fadeU = { value: 3.6 };
    const sway = (mat, amp, key, fade) => {
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uWldWind = windU;
        if (fade) {
          shader.uniforms.uWldFade = fadeU;
          shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', '#include <common>\nuniform float uWldFade;')
            .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n{\n' +
              '  float wldD = 1.0 / gl_FragCoord.w;\n' +                 // view depth in metres
              '  float wldN = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));\n' +
              '  if (wldD < uWldFade - 1.5 * wldN) discard;\n}');
        }
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nuniform float uWldWind;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\n{\n' +
            '  float wldPh = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.29;\n' +
            '  float wldSw = (sin(uWldWind * 1.1 + wldPh) + 0.5 * sin(uWldWind * 2.3 + wldPh * 1.7)) * ' + amp + ' * transformed.y * transformed.y;\n' +
            '  transformed.x += wldSw; transformed.z += wldSw * 0.6;\n}\n#endif');
      };
      mat.customProgramCacheKey = () => key;
      return mat;
    };
    this._vegMat = sway(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, map: fol }), '0.0016', 'wld-veg');
    // conifers use their authored (bent) normals so skirts and undersides catch sky light
    this._treeMat = sway(new THREE.MeshLambertMaterial({ vertexColors: true, map: fol }), '0.0016', 'wld-tree', true);
    this._grassMat = sway(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide }), '0.085', 'wld-grass');
    this._fruitMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    this._ironMat = new THREE.MeshStandardMaterial({ map: Mats.texture('ore'), vertexColors: true, flatShading: true, roughness: 0.5, metalness: 0.35 });
  }

  // ── terrain mesh ──────────────────────────────────────────────────────────────────────────
  _buildTerrain() {
    const N = 256, n1 = N + 1, edge = 6, inner = N - edge * 2, innerHalf = 480;
    const cs = new Float32Array(n1);
    for (let i = 0; i <= N; i++) {
      if (i < edge) cs[i] = -WLD_HALF + (i / edge) * (WLD_HALF - innerHalf);
      else if (i <= edge + inner) cs[i] = -innerHalf + ((i - edge) / inner) * innerHalf * 2;
      else cs[i] = innerHalf + ((i - edge - inner) / edge) * (WLD_HALF - innerHalf);
    }
    const count = n1 * n1;
    const pos = new Float32Array(count * 3), col = new Float32Array(count * 3), uv = new Float32Array(count * 2);
    const hs = new Float32Array(count), ss = new Float32Array(count), nfs = new Float32Array(count), pms = new Float32Array(count);
    for (let j = 0; j < n1; j++) {
      for (let i = 0; i < n1; i++) {
        const k = j * n1 + i, x = cs[i], z = cs[j];
        const h = WLD_terrain(x, z);
        hs[k] = h; ss[k] = WLD_oS; nfs[k] = WLD_oNf; pms[k] = WLD_oPm;
        pos[k * 3] = x; pos[k * 3 + 1] = h; pos[k * 3 + 2] = z;
        uv[k * 2] = x / 7; uv[k * 2 + 1] = z / 7;
      }
    }
    const cSandDry = WLD_col(0xb0a280), cSandWet = WLD_col(0x776e5a), cSeaDeep = WLD_col(0x18282b), cSeaShal = WLD_col(0x4c5a4c);
    const cMeadow = WLD_col(0x5c6a41), cMeadow2 = WLD_col(0x7b7b55), cHeather = WLD_col(0x76606b);
    const cForest = WLD_col(0x425235), cForest2 = WLD_col(0x524b33);
    const cRock = WLD_col(0x5d6165), cRock2 = WLD_col(0x474a4e), cTundra = WLD_col(0x8b8a6f), cSnow = WLD_col(0xe6edf3), cSnow2 = WLD_col(0xc3d1de);
    const cMud = WLD_col(0x4a4434), cEarth = WLD_col(0x6c5c42);
    const c = new THREE.Color(), t2 = new THREE.Color();
    for (let j = 0; j < n1; j++) {
      const ju = Math.max(j - 1, 0), jd = Math.min(j + 1, N);
      for (let i = 0; i < n1; i++) {
        const k = j * n1 + i, x = cs[i], z = cs[j], h = hs[k], s = ss[k], nf = nfs[k], pm = pms[k];
        const il = Math.max(i - 1, 0), ir = Math.min(i + 1, N);
        const gx = (hs[j * n1 + ir] - hs[j * n1 + il]) / (cs[ir] - cs[il]);
        const gz = (hs[jd * n1 + i] - hs[ju * n1 + i]) / (cs[jd] - cs[ju]);
        const slope = Math.sqrt(gx * gx + gz * gz);
        const m1 = valueNoise2(x * 0.024 + 3.7, z * 0.024 + 9.1, 131);
        const m2 = valueNoise2(x * 0.071 - 1.2, z * 0.071 + 4.4, 137);
        if (h < 0.15) {
          const d = clamp(-h / 7, 0, 1);
          c.copy(cSeaShal).lerp(cSeaDeep, d);
          if (h > -0.9) c.lerp(cSandWet, (h + 0.9) / 1.05);
        } else {
          const fW = smoothstep(0.46, 0.55, WLD_forest(x, z) + (m2 - 0.5) * 0.04);
          c.copy(cMeadow).lerp(cMeadow2, smoothstep(0.35, 0.8, m1));
          if (m1 < 0.3 && m2 > 0.45) c.lerp(cHeather, smoothstep(0.3, 0.12, m1) * 0.55);
          t2.copy(cForest).lerp(cForest2, m2);
          c.lerp(t2, fW);
          c.lerp(cTundra, smoothstep(0.2, 0.6, nf) * 0.9);
          const rw = Math.max(smoothstep(0.5, 0.9, slope), smoothstep(0.33, 0.8, pm * (0.55 + slope) + (m1 - 0.5) * 0.4 + (m2 - 0.5) * 0.22) * 0.85);
          t2.copy(cRock).lerp(cRock2, m2);
          c.lerp(t2, rw);
          const m3 = valueNoise2(x * 0.0125 + 6.6, z * 0.0125 - 2.2, 139);
          let sw = Math.max(smoothstep(0.52, 0.8, nf * (0.55 + 0.62 * m3) + (m1 - 0.5) * 0.22), smoothstep(40, 54, h + (m1 - 0.5) * 8));
          sw *= 1 - smoothstep(0.75, 1.2, slope) * 0.85;
          t2.copy(cSnow).lerp(cSnow2, m2 * 0.7);
          c.lerp(t2, sw);
          if (s < 70) {
            const sd = 1 - smoothstep(1.5, 3.1, h + (m1 - 0.5) * 0.9);
            t2.copy(cSandDry).lerp(cSandWet, 1 - smoothstep(0.15, 1.0, h));
            c.lerp(t2, sd * (1 - sw * 0.7));
          }
        }
        // muddy pond floors
        for (let b = 0; b < WLD_basins.length; b += 4) {
          const ddx = x - WLD_basins[b], ddz = z - WLD_basins[b + 1];
          const dd = ddx * ddx + ddz * ddz;
          if (dd < 150) c.lerp(cMud, (1 - dd / 150) * 0.85);
        }
        // Kattegat: trampled earth inside the ring wall, fading out just beyond it
        const vx = x - WLD_VX, vz = z - WLD_VZ, vd = vx * vx + vz * vz;
        if (vd < 1700 && h > 0.15) c.lerp(cEarth, (1 - smoothstep(WLD_VR - 4, WLD_VR + 7, Math.sqrt(vd))) * (0.3 + 0.2 * m2));
        const v = 0.92 + 0.16 * hash2(i, j, 5);
        col[k * 3] = c.r * v; col[k * 3 + 1] = c.g * v; col[k * 3 + 2] = c.b * v;
      }
    }
    const idx = new Uint32Array(N * N * 6);
    let q = 0;
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const a = j * n1 + i, b = a + 1, cc = a + n1, d = cc + 1;
        idx[q++] = a; idx[q++] = cc; idx[q++] = b;
        idx[q++] = b; idx[q++] = cc; idx[q++] = d;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, map: WLD_groundTexture() });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'terrain';
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    this.terrain = mesh;
    this.group.add(mesh);
  }

  // ── landmark planning (positions only) ────────────────────────────────────────────────────
  _reserve(x, z, r) { this._reserved.push(x, z, r); }

  _isReserved(x, z, pad) {
    const R = this._reserved;
    for (let i = 0; i < R.length; i += 3) {
      const dx = x - R[i], dz = z - R[i + 1], r = R[i + 2] + pad;
      if (dx * dx + dz * dz < r * r) return true;
    }
    return false;
  }

  // Finds flat dry land near (tx, tz). Returns true and writes WLD_v4 (x, h, z).
  _findSite(tx, tz, maxR, maxSlope, minH = 2.8) {
    for (let ring = 0; ring <= maxR; ring += 6) {
      const steps = ring === 0 ? 1 : 9;
      for (let a = 0; a < steps; a++) {
        const ang = (a / steps) * WLD_TAU + ring * 0.37;
        const x = tx + Math.cos(ang) * ring, z = tz + Math.sin(ang) * ring;
        const h = WLD_terrain(x, z);
        if (h < minH || WLD_oS < 14) continue;
        if (WLD_slope(x, z) > maxSlope) continue;
        if (this._isReserved(x, z, 3)) continue;
        WLD_v4.set(x, h, z);
        return true;
      }
    }
    return false;
  }

  _addSolid(x, z, r) {
    const ci = this._cellIndex(x, z);
    (this._cellSolids[ci] || (this._cellSolids[ci] = [])).push({ x, z, r });
  }

  _decor(x, z, s, sy, sink = 0.12) {
    const y = WLD_terrain(x, z);
    this._decorRocks.push(x, y - sink * s, z, s, sy, hash2(Math.round(x * 10), Math.round(z * 10), 3) * WLD_TAU);
  }

  _planLandmarks() {
    const rng = new SeededRNG(8842);
    const sp = this.spawnPoint, P = WLD_pier;
    this._reserve(sp.x, sp.z, 6);
    this._reserve(P.cx + 4, P.zr + 6, 21);
    for (const s of this.springs) this._reserve(s.pos.x, s.pos.z, 11.5);

    // runestones
    const targets = [sp.x + 28, sp.z - 50, -28, 152, -98, 142, 332, 58, -62, -236, 150, -166, -6, -386, -272, 232];
    const withCircle = [true, false, false, false, true, false, false, true];
    this.runestones.length = 0;
    for (let i = 0; i < targets.length; i += 2) {
      if (!this._findSite(targets[i], targets[i + 1], 70, 0.22)) continue;
      const id = this.runestones.length, circle = withCircle[i / 2];
      const rs = {
        id, pos: new THREE.Vector3(WLD_v4.x, WLD_v4.y, WLD_v4.z), read: false,
        color: id % 2 === 0 ? 0x38a8ff : 0xff7a1e, phase: rng.range(0, 6), rot: rng.range(-0.5, 0.5),
        mat: null, glowMat: null, mesh: null, glow: null
      };
      this.runestones.push(rs);
      this._reserve(rs.pos.x, rs.pos.z, circle ? 9.5 : 5);
      this._monoliths.push(rs.pos.x, rs.pos.y, rs.pos.z, 1, rs.rot, rng.range(-0.05, 0.05), rng.range(-0.06, 0.06));
      this._addSolid(rs.pos.x, rs.pos.z, 0.62);
      if (circle) {
        for (let k = 0; k < 9; k++) {
          const a = (k / 9) * WLD_TAU + 0.2, r = 5.4 + rng.range(-0.3, 0.3);
          const x = rs.pos.x + Math.cos(a) * r, z = rs.pos.z + Math.sin(a) * r, s = rng.range(0.62, 0.95);
          this._decor(x, z, s, s * rng.range(1.0, 1.5));
          this._addSolid(x, z, s * 0.7);
        }
      }
    }

    // standing stones (menhir groups)
    let groups = 0;
    for (let t = 0; t < 400 && groups < 7; t++) {
      const x = rng.range(-380, 380), z = rng.range(-380, 340);
      const h = WLD_terrain(x, z);
      if (h < 4 || WLD_oS < 40 || WLD_oPm > 0.5) continue;
      if (WLD_slope(x, z) > 0.2 || this._isReserved(x, z, 55)) continue;
      const n = rng.int(2, 3), base = rng.range(0, WLD_TAU);
      for (let k = 0; k < n; k++) {
        const a = base + k * (WLD_TAU / n) + rng.range(-0.3, 0.3), r = n === 1 ? 0 : rng.range(1.6, 2.6);
        const mx = x + Math.cos(a) * r, mz = z + Math.sin(a) * r, s = rng.range(0.48, 0.9);
        this._monoliths.push(mx, WLD_terrain(mx, mz), mz, s, rng.range(0, WLD_TAU), rng.range(-0.16, 0.16), rng.range(-0.16, 0.16));
        this._addSolid(mx, mz, 0.35 + 0.3 * s);
      }
      this._reserve(x, z, 5);
      groups++;
    }

    // cairns on hilltops
    let cairns = 0;
    for (let t = 0; t < 300 && cairns < 9; t++) {
      let x = rng.range(-360, 360), z = rng.range(-360, 330);
      for (let k = 0; k < 14; k++) {                    // climb to the local summit
        const h = WLD_terrain(x, z);
        const gx = (WLD_terrain(x + 2, z) - h) / 2, gz = (WLD_terrain(x, z + 2) - h) / 2;
        const gl = Math.sqrt(gx * gx + gz * gz);
        if (gl < 0.03) break;
        x += (gx / gl) * 6; z += (gz / gl) * 6;
      }
      const h = WLD_terrain(x, z);
      if (h < 14 || WLD_oS < 30 || WLD_slope(x, z) > 0.3 || this._isReserved(x, z, 60)) continue;
      let y = h - 0.1;
      for (let k = 0; k < 5; k++) {
        const s = 0.6 - k * 0.095;
        this._decorRocks.push(x + rng.range(-0.08, 0.08), y, z + rng.range(-0.08, 0.08), s, s * 0.62, rng.range(0, WLD_TAU));
        y += s * 0.62 * 0.72;
      }
      this._addSolid(x, z, 0.6);
      this._reserve(x, z, 3);
      cairns++;
    }

    // a stone ship setting in a meadow
    if (this._findSite(-118, 268, 80, 0.14, 4)) {
      const cx = WLD_v4.x, cz = WLD_v4.z, rot = 0.7;
      for (let k = 0; k < 18; k++) {
        const t = (k / 18) * WLD_TAU, co = Math.cos(t), si = Math.sin(t);
        const lz = 7.6 * co, lx = 2.7 * si * (1 - 0.35 * co * co);
        const x = cx + lx * Math.cos(rot) + lz * Math.sin(rot), z = cz - lx * Math.sin(rot) + lz * Math.cos(rot);
        const s = 0.38 + 0.5 * co * co;
        this._decor(x, z, s, s * (1.1 + 0.9 * co * co), 0.1);
        if (s > 0.6) this._addSolid(x, z, s * 0.7);
      }
      this._reserve(cx, cz, 9);
      this.shipSetting = { x: cx, z: cz };
    }

    // stones around the springs
    for (const s of this.springs) {
      const n = rng.int(8, 10);
      for (let k = 0; k < n; k++) {
        const a = (k / n) * WLD_TAU + rng.range(-0.25, 0.25), r = s.radius * rng.range(1.0, 1.22);
        const x = s.pos.x + Math.cos(a) * r, z = s.pos.z + Math.sin(a) * r, sc = rng.range(0.28, 0.8);
        this._decor(x, z, sc, sc * rng.range(0.7, 1.0), 0.18);
        if (sc > 0.58) this._addSolid(x, z, sc * 0.7);
      }
    }
  }

  // ── spatial hash ──────────────────────────────────────────────────────────────────────────
  _cellIndex(x, z) {
    let cx = Math.floor((x + WLD_HALF) / WLD_CELL) + 1, cz = Math.floor((z + WLD_HALF) / WLD_CELL) + 1;
    cx = cx < 0 ? 0 : (cx >= WLD_GRID_N ? WLD_GRID_N - 1 : cx);
    cz = cz < 0 ? 0 : (cz >= WLD_GRID_N ? WLD_GRID_N - 1 : cz);
    return cz * WLD_GRID_N + cx;
  }

  _isFree(x, z, minDist) {
    const N = WLD_GRID_N, reach = minDist + 2;
    let x0 = Math.floor((x - reach + WLD_HALF) / WLD_CELL) + 1, x1 = Math.floor((x + reach + WLD_HALF) / WLD_CELL) + 1;
    let z0 = Math.floor((z - reach + WLD_HALF) / WLD_CELL) + 1, z1 = Math.floor((z + reach + WLD_HALF) / WLD_CELL) + 1;
    if (x0 < 0) x0 = 0; if (z0 < 0) z0 = 0; if (x1 >= N) x1 = N - 1; if (z1 >= N) z1 = N - 1;
    for (let cz = z0; cz <= z1; cz++) {
      for (let cx = x0; cx <= x1; cx++) {
        const ci = cz * N + cx, a = this._cellNodes[ci], b = this._cellSolids[ci];
        if (a) {
          for (let i = 0; i < a.length; i++) {
            const n = a[i], dx = n.pos.x - x, dz = n.pos.z - z, r = minDist + (n.solid ? n.radius * 0.5 : 0);
            if (dx * dx + dz * dz < r * r) return false;
          }
        }
        if (b) {
          for (let i = 0; i < b.length; i++) {
            const o = b[i], dx = o.x - x, dz = o.z - z, r = minDist * 0.6 + o.r;
            if (dx * dx + dz * dz < r * r) return false;
          }
        }
      }
    }
    return true;
  }

  // ── resource nodes ────────────────────────────────────────────────────────────────────────
  _addNode(type, x, z, rng, o1 = 0, o2 = 1) {
    let kind = type, radius = 0.3, hp = 1, s = 1, sy = 1, rx = 0, rz = 0, solid = false, tint = 1;
    switch (type) {
      case 'tree':
        kind = 'tree' + o1;
        s = o1 === 2 ? rng.range(0.85, 1.3) : rng.range(0.72, 1.32);
        sy = s * rng.range(0.92, 1.14);
        radius = 0.3 + 0.2 * s; hp = Math.round(42 + 30 * s);
        rx = rng.range(-0.045, 0.045); rz = rng.range(-0.045, 0.045);
        solid = true; tint = o2;
        break;
      case 'rock':
        kind = 'rock' + rng.int(0, 2);
        s = 0.55 + Math.pow(rng.next(), 1.7) * 1.5; sy = s * rng.range(0.8, 1.2);
        radius = 0.74 * s; hp = Math.round(48 + 30 * s);
        rx = rng.range(-0.22, 0.22); rz = rng.range(-0.22, 0.22);
        solid = true; tint = rng.range(0.8, 1.1);
        break;
      case 'iron':
        s = rng.range(0.95, 1.5); sy = s * rng.range(0.9, 1.1);
        radius = 0.82 * s; hp = 100;
        rx = rng.range(-0.15, 0.15); rz = rng.range(-0.15, 0.15);
        solid = true;
        break;
      case 'bush':
        s = rng.range(0.85, 1.3); sy = s * rng.range(0.9, 1.1); radius = 0.6; hp = 8; tint = rng.range(0.85, 1.12);
        break;
      case 'narco_bush':
        kind = 'narco'; s = rng.range(0.8, 1.2); sy = s * rng.range(0.9, 1.15); radius = 0.6; hp = 8; tint = rng.range(0.9, 1.1);
        break;
      case 'apple_tree':
        kind = 'apple'; s = rng.range(0.85, 1.2); sy = s * rng.range(0.92, 1.1); radius = 0.42 * s; hp = 60; solid = true; tint = rng.range(0.9, 1.1);
        break;
      case 'pickup_stone':
        kind = 'pstone'; s = rng.range(0.9, 1.4); sy = s; tint = rng.range(1.05, 1.3);
        break;
      case 'pickup_flint':
        kind = 'pflint'; s = rng.range(0.9, 1.35); sy = s;
        break;
      case 'pickup_branch':
        kind = 'pbranch'; s = rng.range(0.85, 1.25); sy = s; tint = rng.range(0.9, 1.2);
        break;
      case 'fiber_plant':
        kind = 'fiber'; s = rng.range(0.8, 1.3); sy = s * rng.range(0.9, 1.2); hp = 5; tint = rng.range(0.85, 1.15);
        break;
      case 'ore_copper':
      case 'ore_tin':
      case 'ore_silver':
      case 'ore_rune': {                                  // v6 (§23.12): like iron, sized / hardened from the ORES row
        const O = WLD_ore(type), sr = O && Array.isArray(O.s) ? O.s : [0.95, 1.5];
        s = rng.range(sr[0], sr[1]); sy = s * rng.range(0.9, 1.1);
        radius = 0.82 * s; hp = O && O.hp > 0 ? O.hp : 100;
        rx = rng.range(-0.15, 0.15); rz = rng.range(-0.15, 0.15);
        solid = true; tint = rng.range(0.92, 1.08);
        break;
      }
    }
    const node = {
      id: this.nodes.length, type, pos: new THREE.Vector3(x, WLD_terrain(x, z), z), radius, hp, maxHp: hp,
      alive: true, respawnAt: 0, solid, fruit: true, fruitAt: 0,
      _kind: kind, _i: -1, _s: s, _sy: sy, _ry: rng.range(0, WLD_TAU), _rx: rx, _rz: rz, _tint: tint,
      _acc: 0, _acc2: 0, _stump: -1, _inDead: false, _covered: false, _cover: 0
    };
    this.nodes.push(node);
    const ci = this._cellIndex(x, z);
    (this._cellNodes[ci] || (this._cellNodes[ci] = [])).push(node);
    return node;
  }

  _placeNodes() {
    const rng = new SeededRNG(7331);
    const sp = this.spawnPoint;

    // guaranteed starter resources just inland of the landing site
    const starter = (type, n, d0, d1) => {
      for (let k = 0; k < n; k++) {
        for (let t = 0; t < 40; t++) {
          const a = rng.range(Math.PI * 1.08, Math.PI * 1.92), d = rng.range(d0, d1);
          const x = sp.x + Math.cos(a) * d, z = sp.z + Math.sin(a) * d;
          if (WLD_terrain(x, z) < 1.5 || this._isReserved(x, z, -3) || !this._isFree(x, z, 1.5)) continue;
          this._addNode(type, x, z, rng);
          break;
        }
      }
    };
    starter('pickup_stone', 7, 4, 24);
    starter('pickup_branch', 6, 5, 26);
    starter('pickup_flint', 4, 7, 28);
    starter('fiber_plant', 6, 8, 30);
    starter('bush', 3, 16, 36);

    // reeds at the springs
    for (const s of this.springs) {
      for (let k = 0; k < 4; k++) {
        const a = rng.range(0, WLD_TAU), r = s.radius * rng.range(0.98, 1.2);
        const x = s.pos.x + Math.cos(a) * r, z = s.pos.z + Math.sin(a) * r;
        if (this._isFree(x, z, 1.0)) this._addNode('fiber_plant', x, z, rng);
      }
    }

    // trees
    let trees = 0;
    for (let t = 0; t < 140000 && trees < 2380; t++) {
      const x = rng.range(-475, 475), z = rng.range(-475, 475);
      const h = WLD_terrain(x, z);
      if (h < 2.6) continue;
      const s = WLD_oS, nf = WLD_oNf, pm = WLD_oPm;
      const fd = WLD_forest(x, z);
      const cl = valueNoise2(x * 0.03 + 1.1, z * 0.03 + 7.7, 77);
      let dens;
      if (pm > 0.6 || h > 52) dens = h < 56 ? 0.035 : 0;
      else if (nf > 0.5) dens = 0.03 + 0.2 * smoothstep(0.5, 0.75, cl);
      else if (fd > 0.5) dens = 0.3 + 0.7 * smoothstep(0.25, 0.6, cl);
      else dens = fd > 0.45 ? 0.1 : 0.018;
      if (s < 25) dens *= 0.4;
      if (rng.next() > dens) continue;
      if (WLD_slope(x, z) > 0.85 || this._isReserved(x, z, 1.5) || !this._isFree(x, z, 2.7)) continue;
      let variant;
      const r = rng.next();
      if (nf > 0.42 || h > 44) variant = r < 0.82 ? 3 : 2;
      else if (fd > 0.5) variant = r < 0.5 ? 0 : (r < 0.86 ? 1 : 2);
      else variant = r < 0.4 ? 1 : (r < 0.7 ? 2 : 0);
      const deep = smoothstep(0.52, 0.68, fd);
      const tint = clamp(lerp(1.1, 0.8, deep) + rng.range(-0.08, 0.08), 0.7, 1.2);
      this._addNode('tree', x, z, rng, variant, variant === 3 ? clamp(tint + 0.2, 0.8, 1.15) : tint);
      trees++;
    }

    const scatter = (type, target, maxTries, minDist, accept) => {
      let n = 0;
      for (let t = 0; t < maxTries && n < target; t++) {
        const x = rng.range(-475, 475), z = rng.range(-475, 475);
        const h = WLD_terrain(x, z);
        if (h < 0.45) continue;
        const s = WLD_oS, nf = WLD_oNf, pm = WLD_oPm;
        if (!accept(x, z, h, s, nf, pm)) continue;
        if (this._isReserved(x, z, 1) || !this._isFree(x, z, minDist)) continue;
        this._addNode(type, x, z, rng);
        n++;
      }
      return n;
    };

    scatter('rock', 250, 60000, 2.6, (x, z, h, s, nf, pm) => {
      const sl = WLD_slope(x, z);
      if (sl > 1.0) return false;
      let p = 0.12;
      if (pm > 0.3) p = 0.8; else if (nf > 0.5) p = 0.4; else if (sl > 0.35) p = 0.6; else if (h < 2.3) p = 0.3;
      return rng.next() < p;
    });
    scatter('iron', 70, 80000, 5, (x, z, h, s, nf, pm) => {
      if (h < 12 || s < 30) return false;
      const sl = WLD_slope(x, z);
      if (sl > 0.9) return false;
      let p = 0.01;
      if (pm > 0.15) p = 0.9; else if (nf > 0.5) p = 0.22; else if (sl > 0.3) p = 0.3;
      return rng.next() < p;
    });
    scatter('bush', 220, 60000, 2.2, (x, z, h, s, nf) => {
      if (h < 2.6 || h > 38 || nf > 0.45) return false;
      const fd = WLD_forest(x, z);
      if (fd > 0.6 || WLD_slope(x, z) > 0.5) return false;
      return rng.next() < (fd > 0.44 && fd < 0.54 ? 0.9 : 0.4);
    });
    scatter('narco_bush', 60, 40000, 3, (x, z, h, s, nf, pm) => {
      if (h < 3 || nf > 0.6 || pm > 0.5) return false;
      return WLD_forest(x, z) > 0.52 && WLD_slope(x, z) < 0.5;
    });
    scatter('apple_tree', 40, 40000, 6.5, (x, z, h, s, nf, pm) => {
      if (h < 3 || h > 28 || nf > 0.25 || pm > 0.3 || s < 30) return false;
      return WLD_forest(x, z) < 0.46 && WLD_slope(x, z) < 0.3;
    });
    scatter('pickup_stone', 95, 40000, 1.6, (x, z, h, s, nf, pm) => {
      if (WLD_slope(x, z) > 0.6) return false;
      return rng.next() < (h < 2.4 || pm > 0.2 || nf > 0.5 ? 0.8 : 0.25);
    });
    scatter('pickup_flint', 58, 40000, 1.6, (x, z, h, s, nf, pm) => {
      if (WLD_slope(x, z) > 0.6) return false;
      return rng.next() < (h < 2.6 ? 0.9 : (pm > 0.15 || nf > 0.5 ? 0.5 : 0.07));
    });
    // branches lie under the trees
    const treeNodes = this.nodes.filter((n) => n.type === 'tree');
    let branches = 0;
    for (let t = 0; t < 4000 && branches < 88 && treeNodes.length; t++) {
      const tn = treeNodes[rng.int(0, treeNodes.length - 1)];
      const a = rng.range(0, WLD_TAU), d = rng.range(1.4, 3.2);
      const x = tn.pos.x + Math.cos(a) * d, z = tn.pos.z + Math.sin(a) * d;
      if (WLD_terrain(x, z) < 1 || WLD_oNf > 0.7 || this._isReserved(x, z, 1) || !this._isFree(x, z, 1.2)) continue;
      this._addNode('pickup_branch', x, z, rng);
      branches++;
    }
    scatter('fiber_plant', 150 - this.nodes.filter((n) => n.type === 'fiber_plant').length, 60000, 1.5, (x, z, h, s, nf, pm) => {
      if (h < 1.4 || nf > 0.55 || pm > 0.3 || WLD_slope(x, z) > 0.45) return false;
      const fd = WLD_forest(x, z);
      if (fd > 0.56) return false;
      return rng.next() < (h < 6 || s < 60 ? 0.8 : 0.3);
    });
    // v6: ore veins come strictly after every v1–v5 scatter, from their own rng → old node ids / positions stay identical
    this._placeOres();
  }

  // v6 (CONTRACT §23.12): copper / tin on coast and hills, silver in the rocky highland, rune ore deep in the tundra.
  // Own SeededRNG(9173); count = ORES[t].count, 6000 tries, 6 m apart; ≥ 7 m from every runestone so the chest placement
  // that runs afterwards (_planTreasures → _isFree) finds exactly the spots it found before v6.
  _placeOres() {
    const rng = new SeededRNG(WLD_ORE_SEED);
    const R = this.runestones;
    const counts = this.oreCounts = {};
    const place = (type, accept) => {
      const O = WLD_ore(type), target = O && O.count > 0 ? O.count : 0;
      let n = 0;
      for (let t = 0; t < 6000 && n < target; t++) {
        const x = rng.range(-475, 475), z = rng.range(-475, 475);
        const h = WLD_terrain(x, z);
        if (h < 0.45) continue;
        const s = WLD_oS, nf = WLD_oNf, pm = WLD_oPm;
        if (!accept(x, z, h, s, nf, pm)) continue;
        if (this._isReserved(x, z, 1)) continue;
        // never on Kattegat's ground (it would be cleared right away by _vilClearNodes and the full count is wanted)
        if (this.inSafeZone(x, z) || WLD_vilKeep(x, z, 2)) continue;
        let nearRune = false;
        for (let i = 0; i < R.length && !nearRune; i++) {
          const dx = R[i].pos.x - x, dz = R[i].pos.z - z;
          if (dx * dx + dz * dz < 49) nearRune = true;
        }
        if (nearRune || !this._isFree(x, z, 6)) continue;
        this._addNode(type, x, z, rng);
        n++;
      }
      counts[type] = n;
      return n;
    };
    place('ore_copper', (x, z, h, s, nf, pm) =>
      h >= 2.5 && h <= 24 && nf < 0.4 && pm < 0.35 && (s < 90 || WLD_slope(x, z) > 0.3) && rng.next() < 0.6);
    place('ore_tin', (x, z, h, s, nf, pm) =>
      h >= 2.5 && h <= 24 && nf < 0.4 && pm < 0.35 && (s < 90 || WLD_slope(x, z) > 0.3) && rng.next() < 0.5);
    place('ore_silver', (x, z, h, s, nf, pm) =>
      (pm > 0.15 || h > 38) && h >= 18 && WLD_slope(x, z) <= 0.95 && rng.next() < 0.7);
    place('ore_rune', (x, z, h, s, nf, pm) =>
      nf >= 0.9 && h >= 10 && WLD_slope(x, z) <= 0.95 && rng.next() < (pm > 0.1 ? 0.9 : 0.6));
  }

  _instanced(geo, mat, count, cast, receive) {
    const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, count));
    mesh.count = count;
    mesh.frustumCulled = false;
    mesh.castShadow = !!cast;
    mesh.receiveShadow = !!receive;
    mesh.matrixAutoUpdate = false;
    mesh.instanceMatrix.onUpload(WLD_onMatrixUpload);
    this.group.add(mesh);
    return mesh;
  }

  // Writes the instance matrix of a node into WLD_m4 (k = uniform scale multiplier, tilt = extra lean).
  _nodeMatrix(n, k, tilt = 0) {
    WLD_e1.set(n._rx + tilt, n._ry, n._rz + tilt * 0.6, 'YXZ');
    WLD_q1.setFromEuler(WLD_e1);
    return WLD_m4.compose(n.pos, WLD_q1, WLD_s1.set(n._s * k, n._sy * k, n._s * k));
  }

  // Marks instance i for upload. Few changes go up as sub-ranges; past 48 pending ranges the whole buffer is sent
  // instead, and that decision sticks until the GPU really has it (WLD_onMatrixUpload) — the mesh may not be
  // drawn for a while (culled tree sector, paused game), and ranges added after the switch would otherwise
  // turn the full upload back into a partial one that drops the first 48 changes.
  _touch(mesh, i) {
    const a = mesh.instanceMatrix;
    if (!a._wldFull) {
      if (a.updateRanges.length > 48) { a.clearUpdateRanges(); a._wldFull = true; }
      else a.addUpdateRange(i * 16, 16);
    }
    a.needsUpdate = true;
  }

  _showNode(n, visible, fruit) {
    const k = this._kinds[n._kind];
    if (visible) this._nodeMatrix(n, 1);
    k.mesh.setMatrixAt(n._i, visible ? WLD_m4 : WLD_ZERO_M);
    this._touch(k.mesh, n._i);
    if (k.extra) {
      k.extra.setMatrixAt(n._i, visible && fruit ? WLD_m4 : WLD_ZERO_M);
      this._touch(k.extra, n._i);
    }
  }

  _buildNodeMeshes() {
    const bush = WLD_bushGeo(false), narco = WLD_bushGeo(true), apple = WLD_appleGeo();
    const K = this._kinds;
    const def = (name, geo, mat, cast, extraGeo = null, extraMat = null) => {
      K[name] = { geo, mat, cast, extraGeo, extraMat, mesh: null, extra: null, list: [] };
    };
    // Trees are split into 4 x 4 map sectors per variant: the camera frustum and (above all) the sun's
    // shadow camera then skip most of the forest instead of drawing all of it every frame.
    const treeGeo = [];
    for (let v = 0; v < 4; v++) treeGeo.push(WLD_treeGeo(v));
    this._treeGeo = treeGeo;
    for (const n of this.nodes) {
      if (n.type !== 'tree') continue;
      const v = n._kind.charCodeAt(4) - 48;
      const sx = clamp(Math.floor((n.pos.x + 450) / 225), 0, 3), sz = clamp(Math.floor((n.pos.z + 450) / 225), 0, 3);
      n._kind = 'tree' + v + '_' + (sz * 4 + sx);
      if (!K[n._kind]) def(n._kind, treeGeo[v], this._treeMat, true);
    }
    for (let v = 0; v < 3; v++) def('rock' + v, WLD_rockGeo(v), Mats.get('rock'), true);
    def('iron', WLD_ironGeo(), this._ironMat, true);
    // v6: one InstancedMesh per ore type (shared ore material, casts shadows); rune ore adds its glowing crystal layer
    for (let i = 0; i < WLD_ORE_TYPES.length; i++) {
      const t = WLD_ORE_TYPES[i], g = WLD_oreGeo(t);
      if (g.crystal && !this._runeGlowMat) this._runeGlowMat = new THREE.MeshBasicMaterial({ color: (WLD_ore(t) && WLD_ore(t).glow) || 0x6fa8ff, vertexColors: true, toneMapped: false });
      // copper keeps the rusty ore texture of iron; tin / silver / rune ore get the same material on plain rock (no rust stains)
      if (t !== 'ore_copper' && !this._oreMat) {
        this._oreMat = new THREE.MeshStandardMaterial({ map: Mats.texture('rock'), vertexColors: true, flatShading: true, roughness: 0.45, metalness: 0.3 });
      }
      def(t, g.body, t === 'ore_copper' ? this._ironMat : this._oreMat, true, g.crystal, g.crystal ? this._runeGlowMat : null);
    }
    def('bush', bush.body, this._vegMat, true, bush.fruit, this._fruitMat);
    def('narco', narco.body, this._vegMat, true, narco.fruit, this._fruitMat);
    def('apple', apple.body, this._vegMat, true, apple.fruit, this._fruitMat);
    def('pstone', WLD_pickupGeo('stone'), Mats.get('stone'), false);
    def('pflint', WLD_pickupGeo('flint'), Mats.color(0x2c3038, { rough: 0.35, metal: 0.3 }), false);
    def('pbranch', WLD_pickupGeo('branch'), Mats.get('wood'), false);
    def('fiber', WLD_plantGeo('reed'), this._grassMat, false);
    for (const n of this.nodes) { const k = K[n._kind]; n._i = k.list.length; k.list.push(n); }
    for (const name in K) {
      const k = K[name], count = k.list.length;
      k.mesh = this._instanced(k.geo, k.mat, count, k.cast, name !== 'fiber');
      if (k.extraGeo) k.extra = this._instanced(k.extraGeo, k.extraMat, count, false, false);
      const isTree = name.startsWith('tree');
      for (let i = 0; i < count; i++) {
        const n = k.list[i];
        this._nodeMatrix(n, n._gone ? 0 : 1);            // nodes on the outpost's ground: scale 0 for good
        k.mesh.setMatrixAt(i, WLD_m4);
        if (k.extra) k.extra.setMatrixAt(i, WLD_m4);
        const t = n._tint;
        if (isTree) WLD_c1.setRGB(t * (0.94 + 0.12 * hash2(i, 3, 9)), t, t * (0.94 + 0.12 * hash2(i, 7, 9)));
        else WLD_c1.setRGB(t, t, t);
        k.mesh.setColorAt(i, WLD_c1);
      }
      k.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      k.mesh.instanceMatrix.needsUpdate = true;
      if (k.mesh.instanceColor) k.mesh.instanceColor.needsUpdate = true;
      if (isTree && count > 0) {                         // bounds taken while every instance stands at full size
        k.mesh.computeBoundingSphere();
        k.mesh.boundingSphere.radius += 1.5;
        k.mesh.frustumCulled = true;
      }
      if (k.extra) { k.extra.instanceMatrix.setUsage(THREE.DynamicDrawUsage); k.extra.instanceMatrix.needsUpdate = true; }
    }

    // stumps of felled trees (ring buffer)
    const stumpN = 72;
    this._stumps = this._instanced(WLD_stumpGeo(), this._vegMat, stumpN, false, true);
    for (let i = 0; i < stumpN; i++) { this._stumps.setMatrixAt(i, WLD_ZERO_M); this._stumpOwner.push(null); }
    this._stumps.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this._stumps.instanceMatrix.needsUpdate = true;

    // falling-trunk pool
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.MeshLambertMaterial({ vertexColors: true, map: this._folTex });
      const mesh = new THREE.Mesh(treeGeo[0], mat);
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      mesh.scale.setScalar(0.0001);
      this.group.add(mesh);
      this._falls.push({ mesh, active: false, t: 0, ax: 1, az: 0, yaw: 0, sx: 1, sy: 1 });
    }
  }

  // ── purely decorative instances ───────────────────────────────────────────────────────────
  _buildDecor() {
    const rng = new SeededRNG(2907);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3(), c = new THREE.Color();
    const fill = (mesh, list, stride, fn) => {
      const n = list.length / stride;
      for (let i = 0; i < n; i++) { fn(i * stride); mesh.setMatrixAt(i, m); mesh.setColorAt(i, c); }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    };

    // grass tufts: meadows, forest edges, straw-coloured in the tundra
    const tufts = [];
    for (let t = 0; t < 90000 && tufts.length < 3600 * 6; t++) {
      const x = rng.range(-470, 470), z = rng.range(-470, 470);
      const h = WLD_terrain(x, z);
      if (h < 2.2 || WLD_oPm > 0.5) continue;
      const nf = WLD_oNf, fd = WLD_forest(x, z);
      const pch = valueNoise2(x * 0.05 + 4, z * 0.05 + 2, 211);
      let pr = fd > 0.56 ? 0.12 : 0.75;
      if (nf > 0.5) pr = 0.22;
      if (rng.next() > pr * (0.35 + pch)) continue;
      if (this._isReserved(x, z, -4)) continue;
      const tone = nf > 0.4 ? 2 : (fd > 0.5 ? 1 : 0);
      tufts.push(x, h, z, rng.range(0.8, 1.7), rng.range(0, WLD_TAU), tone);
    }
    this._vilSeat(tufts, 6, 0);
    this._tufts = this._instanced(WLD_plantGeo('tuft'), this._grassMat, tufts.length / 6, false, false);
    fill(this._tufts, tufts, 6, (o) => {
      const s = tufts[o + 3], tone = tufts[o + 5];
      m.compose(p.set(tufts[o], tufts[o + 1] - 0.03, tufts[o + 2]), q.setFromEuler(e.set(0, tufts[o + 4], 0)), sc.set(s, s * (0.8 + 0.5 * hash2(o, 1, 4)), s));
      const v = 0.85 + 0.3 * hash2(o, 2, 4);
      if (tone === 2) c.setRGB(1.5 * v, 1.25 * v, 0.75 * v); else if (tone === 1) c.setRGB(0.7 * v, 0.8 * v, 0.7 * v); else c.setRGB(v, v, v * 0.95);
    });
    this._coverLayer(this._tufts, tufts, 6);

    // ferns on the forest floor
    const ferns = [];
    for (let t = 0; t < 60000 && ferns.length < 850 * 5; t++) {
      const x = rng.range(-470, 470), z = rng.range(-470, 470);
      const h = WLD_terrain(x, z);
      if (h < 3 || WLD_oNf > 0.4 || WLD_oPm > 0.5) continue;
      if (WLD_forest(x, z) < 0.5 || this._isReserved(x, z, -3)) continue;
      ferns.push(x, h, z, rng.range(0.8, 1.6), rng.range(0, WLD_TAU));
    }
    this._vilSeat(ferns, 5, 0);
    this._ferns = this._instanced(WLD_plantGeo('fern'), this._grassMat, ferns.length / 5, false, false);
    fill(this._ferns, ferns, 5, (o) => {
      const s = ferns[o + 3];
      m.compose(p.set(ferns[o], ferns[o + 1] - 0.02, ferns[o + 2]), q.setFromEuler(e.set(0, ferns[o + 4], 0)), sc.set(s, s, s));
      const v = 0.75 + 0.4 * hash2(o, 3, 4);
      c.setRGB(v, v, v);
    });
    this._coverLayer(this._ferns, ferns, 5);

    // driftwood along the beaches
    const drift = [];
    for (let t = 0; t < 40000 && drift.length < 42 * 5; t++) {
      const x = rng.range(-475, 475), z = rng.range(-475, 475);
      const h = WLD_terrain(x, z);
      if (h < 0.35 || h > 1.7 || WLD_oS > 40 || this._isReserved(x, z, 0) || WLD_slope(x, z) > 0.3) continue;
      drift.push(x, h, z, rng.range(0.6, 1.25), rng.range(0, WLD_TAU));
    }
    this._vilSeat(drift, 5, 1);
    this._drift = this._instanced(WLD_driftwoodGeo(), Mats.color(0x8d877a), drift.length / 5, true, true);
    fill(this._drift, drift, 5, (o) => {
      const s = drift[o + 3];
      m.compose(p.set(drift[o], drift[o + 1] - 0.02, drift[o + 2]), q.setFromEuler(e.set(hash2(o, 1, 6) * 0.2 - 0.1, drift[o + 4], 0)), sc.set(s, s, s));
      const v = 0.85 + 0.3 * hash2(o, 5, 4);
      c.setRGB(v, v, v);
    });

    // boulders and pebbles on the shore
    for (let t = 0, n = 0; t < 40000 && n < 110; t++) {
      const x = rng.range(-475, 475), z = rng.range(-475, 475);
      const h = WLD_terrain(x, z);
      if (h < -0.5 || h > 2.4 || WLD_oS > 45 || this._isReserved(x, z, 0)) continue;
      const s = 0.2 + Math.pow(rng.next(), 2.2) * 1.0;
      this._decor(x, z, s, s * rng.range(0.6, 1.0), 0.2);
      if (s > 0.7) this._addSolid(x, z, s * 0.7);
      n++;
    }
  }

  // ── monoliths, decor rocks, rune glyphs ───────────────────────────────────────────────────
  _buildLandmarks() {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3(), c = new THREE.Color();
    const M = this._monoliths, nM = M.length / 7;
    const mono = this._instanced(WLD_monolithGeo(), Mats.get('stone'), nM, true, true);
    for (let i = 0; i < nM; i++) {
      const o = i * 7, s = M[o + 3];
      m.compose(p.set(M[o], M[o + 1], M[o + 2]), q.setFromEuler(e.set(M[o + 5], M[o + 4], M[o + 6], 'YXZ')), sc.set(s, s, s));
      mono.setMatrixAt(i, m);
      const v = 0.72 + 0.2 * hash2(i, 1, 12);
      mono.setColorAt(i, c.setRGB(v, v, v * 1.03));
    }
    mono.instanceMatrix.needsUpdate = true;
    mono.instanceColor.needsUpdate = true;

    const D = this._decorRocks, nD = D.length / 6;
    const rocks = this._instanced(WLD_rockGeo(0), Mats.get('rock'), nD, true, true);
    for (let i = 0; i < nD; i++) {
      const o = i * 6;
      m.compose(p.set(D[o], D[o + 1], D[o + 2]), q.setFromEuler(e.set(0, D[o + 5], 0)), sc.set(D[o + 3], D[o + 4], D[o + 3]));
      rocks.setMatrixAt(i, m);
      const v = 0.8 + 0.3 * hash2(i, 2, 12);
      rocks.setColorAt(i, c.setRGB(v, v, v));
    }
    rocks.instanceMatrix.needsUpdate = true;
    if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;

    // rune carvings (front + back) and a soft ground glow per runestone
    const texA = WLD_runeTexture(101), texB = WLD_runeTexture(202), glowTex = WLD_glowTexture();
    const gb = new WLD_GeoBuilder(), white = WLD_col(0xffffff);
    gb.add(new THREE.PlaneGeometry(0.86, 2.75), WLD_mat(0, 1.72, 0.214, -0.016, 0, 0), white);
    gb.add(new THREE.PlaneGeometry(0.86, 2.75), WLD_mat(0, 1.72, -0.214, -0.016, Math.PI, 0), white);
    const glyphGeo = gb.build();
    for (let i = 0; i < this.runestones.length; i++) {
      const rs = this.runestones[i], o = i * 7;
      rs.mat = new THREE.MeshBasicMaterial({ map: i % 3 === 1 ? texB : texA, color: rs.color, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending });
      rs.mesh = new THREE.Mesh(glyphGeo, rs.mat);
      rs.mesh.position.set(M[o], M[o + 1], M[o + 2]);
      rs.mesh.quaternion.setFromEuler(e.set(M[o + 5], M[o + 4], M[o + 6], 'YXZ'));
      rs.mesh.renderOrder = 1;
      this.group.add(rs.mesh);
      rs.glowMat = new THREE.MeshBasicMaterial({ map: glowTex, color: rs.color, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      // the halo is a decal cut out of the terrain mesh itself, so it lies on every slope instead of slicing into it
      rs.glow = new THREE.Mesh(WLD_terrainPatch(this.terrain.geometry, rs.pos.x, rs.pos.z, 3.75, 0.04), rs.glowMat);
      rs.glow.matrixAutoUpdate = false;
      rs.glow.renderOrder = 1;
      this.group.add(rs.glow);
      rs.baseColor = new THREE.Color(rs.color);
    }
  }

  // ── the ruined Viking dock ────────────────────────────────────────────────────────────────
  _buildDock() {
    const P = WLD_pier, rng = new SeededRNG(5150);
    const bPlank = new WLD_GeoBuilder(), bWood = new WLD_GeoBuilder(), bDark = new WLD_GeoBuilder(), bRope = new WLD_GeoBuilder(),
      bHide = new WLD_GeoBuilder(), bIron = new WLD_GeoBuilder();
    const white = WLD_col(0xffffff);
    const box = (b, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) => b.add(new THREE.BoxGeometry(w, h, d), WLD_mat(x, y, z, rx, ry, rz), white);
    const cyl = (b, rt, rb, h, x, y, z, rx = 0, ry = 0, rz = 0, seg = 6) => b.add(new THREE.CylinderGeometry(rt, rb, h, seg), WLD_mat(x, y, z, rx, ry, rz), white);
    const between = (b, ax, ay, az, bx, by, bz, nx, ny, nz, wdt, thick) => {
      const dir = new THREE.Vector3(bx - ax, by - ay, bz - az);
      const len = dir.length();
      if (len < 1e-4) return;
      dir.multiplyScalar(1 / len);
      const up = new THREE.Vector3(nx, ny, nz);
      const side = new THREE.Vector3().crossVectors(up, dir);
      if (side.lengthSq() < 1e-8) side.set(1, 0, 0);
      side.normalize();
      up.crossVectors(dir, side).normalize();
      const mm = new THREE.Matrix4().makeBasis(side, up, dir);
      mm.setPosition((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
      b.add(new THREE.BoxGeometry(wdt, thick, len), mm, white);
    };
    const rampAng = Math.atan2(1.9, P.z1 - P.zb);

    // deck planks (some missing or snapped)
    for (let z = P.z0 + 0.25; z < P.z1 - 0.2; z += 0.46) {
      const ramp = z > P.zb;
      if (rng.next() < (ramp ? 0.36 : 0.09)) continue;
      const broken = rng.next() < (ramp ? 0.3 : 0.1);
      const wdt = broken ? rng.range(1.2, 2.3) : 3.2 + rng.range(-0.12, 0.12);
      const ox = broken ? (rng.next() < 0.5 ? -1 : 1) * (1.6 - wdt / 2) : rng.range(-0.05, 0.05);
      box(bPlank, wdt, 0.07, 0.41, P.cx + ox, WLD_pierH(z) - 0.035, z, (ramp ? rampAng : 0) + rng.range(-0.03, 0.03), rng.range(-0.035, 0.035),
        rng.range(-0.02, 0.02) + (ramp ? rng.range(-0.09, 0.09) : 0));
    }
    // stringers
    for (const sx of [-1.25, 1.25]) {
      const len = P.zb - P.z0;
      box(bDark, 0.18, 0.24, len, P.cx + sx, P.deck - 0.2, P.z0 + len / 2);
      const rl = Math.hypot(P.z1 - P.zb, 1.9);
      box(bDark, 0.18, 0.24, rl, P.cx + sx, P.deck - 0.2 - 0.95, (P.zb + P.z1) / 2, rampAng, 0, sx > 0 ? 0.05 : -0.04);
    }
    // posts
    for (let z = P.z0 + 1.2; z < P.z1 + 0.5; z += 3.55) {
      const ramp = z > P.zb;
      for (const side of [-1, 1]) {
        if (ramp && rng.next() < 0.25) continue;
        const x = P.cx + side * 1.86, th = WLD_terrain(x, z);
        const bottom = Math.min(th, 0) - 1.1, top = WLD_pierH(z) + (ramp ? rng.range(-0.2, 0.8) : rng.range(0.3, 1.35));
        const lean = ramp ? 0.2 : 0.06;
        cyl(bWood, 0.15, 0.2, top - bottom, x, (top + bottom) / 2, z, rng.range(-lean, lean), rng.range(0, 3), rng.range(-lean, lean) + side * 0.02);
        if (top > WLD_pierH(z) + 0.3) this._addSolid(x, z, 0.27);
        if (!ramp && rng.next() < 0.4) {                 // rope wrapping
          bRope.add(new THREE.TorusGeometry(0.2, 0.045, 5, 10), WLD_mat(x, top - 0.28, z, Math.PI / 2, 0, 0), white);
          bRope.add(new THREE.TorusGeometry(0.2, 0.045, 5, 10), WLD_mat(x, top - 0.38, z, Math.PI / 2 + 0.1, 0, 0), white);
        }
        // cross beam under the deck
        if (side === 1 && !ramp) box(bDark, 3.9, 0.16, 0.18, P.cx, P.deck - 0.4, z);
      }
    }
    // lone piles beyond the collapsed end
    for (let i = 0; i < 4; i++) {
      const x = P.cx + rng.range(-2.4, 2.4), z = P.z1 + 2 + i * 2.6 + rng.range(-0.6, 0.6);
      const th = WLD_terrain(x, z), top = rng.range(0.3, 1.3);
      cyl(bWood, 0.14, 0.2, top - th + 1, x, (top + th - 1) / 2, z, rng.range(-0.25, 0.25), 0, rng.range(-0.25, 0.25));
      this._addSolid(x, z, 0.26);
    }

    // half-sunk wreck of a longship east of the pier
    const wreckBase = new THREE.Matrix4().copy(WLD_mat(P.cx + 12.5, WLD_terrain(P.cx + 12.5, P.zr + 14) + 0.12, P.zr + 14, 0.07, 0.55, 0.36));
    const hullHB = (z) => 1.7 * Math.pow(Math.max(0, 1 - (z / 6.9) * (z / 6.9)), 0.6);
    const hullDP = (z) => 1.25 * Math.sqrt(Math.max(0, 1 - (z / 7.1) * (z / 7.1)));
    const hullPt = (z, phi, sgn, out) => {
      const a = phi * Math.PI / 2, hb = hullHB(z), dp = hullDP(z);
      out.set(sgn * hb * Math.sin(a), dp * (1 - Math.cos(a)) + 0.6 * (z / 6.5) * (z / 6.5) * phi, z);
      return out;
    };
    const pa = new THREE.Vector3(), pb = new THREE.Vector3();
    for (const b of [bWood, bDark, bPlank]) b.base = wreckBase;
    const stations = [];
    for (let z = -6; z <= 6.01; z += 1.5) stations.push(z);
    for (let i = 0; i < stations.length - 1; i++) between(bDark, 0, 0, stations[i], 0, 0, stations[i + 1], 0, 1, 0, 0.18, 0.28);   // keel
    between(bDark, 0, 0, 6, 0, 0.9, 7.2, 0, 1, 0, 0.18, 0.26);            // stem, curving up to a broken dragon neck
    between(bDark, 0, 0.9, 7.2, 0, 2.3, 7.75, 0, 0, -1, 0.17, 0.22);
    between(bDark, 0, 2.3, 7.75, 0, 3.1, 7.5, 0, 0, -1, 0.15, 0.18);
    between(bDark, 0, 0, -6, 0, 0.8, -7.1, 0, 1, 0, 0.18, 0.26);          // stern post (snapped)
    between(bDark, 0, 0.8, -7.1, 0, 1.7, -7.5, 0, 0, 1, 0.16, 0.2);
    for (let i = 0; i < stations.length; i++) {                           // ribs
      const z = stations[i];
      for (const sgn of [-1, 1]) {
        const maxPhi = sgn < 0 ? (rng.next() < 0.55 ? 0.5 : 0.75) : 1;
        for (let k = 0; k < 4; k++) {
          const p0 = k / 4, p1 = (k + 1) / 4;
          if (p1 > maxPhi + 0.01) break;
          hullPt(z, p0, sgn, pa); hullPt(z, p1, sgn, pb);
          between(bWood, pa.x, pa.y, pa.z, pb.x, pb.y, pb.z, 0, 0, 1, 0.1, 0.12);
        }
      }
      if (i % 3 === 1) {                                                  // thwarts
        const hb = hullHB(z), y = hullDP(z) * 0.72;
        between(bPlank, -hb * 0.92, y, z, hb * 0.92, y, z, 0, 1, 0, 0.3, 0.06);
      }
    }
    for (const sgn of [1, -1]) {                                          // strakes: starboard mostly intact, port side torn open
      const rows = sgn > 0 ? [0.22, 0.44, 0.66, 0.9] : [0.22, 0.44];
      for (let r = 0; r < rows.length; r++) {
        for (let i = 0; i < stations.length - 1; i++) {
          const miss = sgn > 0 ? 0.16 + r * 0.06 : 0.45 + r * 0.25;
          if (rng.next() < miss) continue;
          hullPt(stations[i], rows[r], sgn, pa); hullPt(stations[i + 1], rows[r], sgn, pb);
          const a = rows[r] * Math.PI / 2;
          between(bPlank, pa.x, pa.y, pa.z, pb.x, pb.y, pb.z, sgn * Math.sin(a), -Math.cos(a), 0, 0.42, 0.04);
        }
      }
    }
    bWood.add(new THREE.CylinderGeometry(0.13, 0.17, 2.6, 6), WLD_mat(0, 1.5, 0.6, 0.22, 0, -0.1), white);        // mast stump
    bWood.add(new THREE.CylinderGeometry(0.07, 0.09, 5.2, 5), WLD_mat(0.5, 1.25, -1.2, 1.35, 0.5, 0.2), white);   // fallen yard
    for (const b of [bWood, bDark, bPlank]) b.base = null;
    for (const lz of [-4, -1.3, 1.3, 4]) {
      WLD_v1.set(0, 0, lz).applyMatrix4(wreckBase);
      this._addSolid(WLD_v1.x, WLD_v1.z, 1.25);
    }

    // banner pole on the beach head
    const bx = P.cx - 3.6, bzz = P.zr - 3.2, by = WLD_terrain(bx, bzz);
    cyl(bWood, 0.09, 0.14, 7.4, bx, by + 3.3, bzz, 0.02, 0, -0.03);
    cyl(bWood, 0.05, 0.05, 1.7, bx + 0.02, by + 6.55, bzz, 0, 0, Math.PI / 2, 5);
    bWood.add(new THREE.ConeGeometry(0.16, 0.5, 4), WLD_mat(bx - 0.08, by + 7.2, bzz, 0, 0.6, 0), white);
    bRope.add(new THREE.TorusGeometry(0.15, 0.04, 5, 10), WLD_mat(bx, by + 1.2, bzz, Math.PI / 2, 0, 0), white);
    this._addSolid(bx, bzz, 0.3);
    const bg = new THREE.PlaneGeometry(1.35, 2.9, 4, 9);
    const bp = bg.attributes.position;
    for (let i = 0; i < bp.count; i++) {                 // ragged, torn lower edge
      const y = bp.getY(i);
      if (y < -0.9) {
        const k = (-0.9 - y) / 0.55;
        bp.setY(i, y + hash2(Math.round(bp.getX(i) * 10), Math.round(y * 10), 41) * 0.75 * k);
        bp.setX(i, bp.getX(i) * (1 - 0.12 * k * hash2(Math.round(y * 7), 2, 43)));
      }
    }
    const bannerMat = new THREE.MeshLambertMaterial({ map: WLD_bannerTexture(), side: THREE.DoubleSide, flatShading: true });
    const banner = new THREE.Mesh(bg, bannerMat);
    banner.position.set(bx + 0.02, by + 6.5 - 1.45, bzz + 0.07);
    banner.castShadow = true;
    this.group.add(banner);
    this._banner = { mesh: banner, base: new Float32Array(bp.array), x: bx, z: bzz };

    // flotsam of the old landing: crates, a barrel, a drying rack, a rope coil
    const propAt = (dx, dz) => { const x = P.cx + dx, z = P.zr + dz; return new THREE.Vector3(x, WLD_terrain(x, z), z); };
    let q = propAt(5.2, -6.5);
    box(bPlank, 0.95, 0.95, 0.95, q.x, q.y + 0.42, q.z, 0, 0.3, 0); this._addSolid(q.x, q.z, 0.62);
    q = propAt(6.3, -6.0);
    box(bPlank, 0.8, 0.8, 0.8, q.x, q.y + 0.34, q.z, 0.05, 1.1, 0.04); this._addSolid(q.x, q.z, 0.55);
    q = propAt(5.6, -6.2);
    box(bPlank, 0.7, 0.7, 0.7, q.x, q.y + 1.2, q.z, 0.0, 0.7, 0.0);
    q = propAt(7.6, -7.4);
    bWood.add(new THREE.CylinderGeometry(0.36, 0.33, 1.0, 9), WLD_mat(q.x, q.y + 0.46, q.z, 0.05, 0, 0.04), white);
    bIron.add(new THREE.CylinderGeometry(0.385, 0.385, 0.07, 9, 1, true), WLD_mat(q.x, q.y + 0.22, q.z, 0.05, 0, 0.04), white);
    bIron.add(new THREE.CylinderGeometry(0.385, 0.385, 0.07, 9, 1, true), WLD_mat(q.x, q.y + 0.74, q.z, 0.05, 0, 0.04), white);
    this._addSolid(q.x, q.z, 0.46);
    q = propAt(3.2, -8.2);
    bRope.add(new THREE.TorusGeometry(0.34, 0.07, 5, 12), WLD_mat(q.x, q.y + 0.08, q.z, Math.PI / 2, 0, 0), white);
    bRope.add(new THREE.TorusGeometry(0.27, 0.07, 5, 12), WLD_mat(q.x, q.y + 0.2, q.z, Math.PI / 2, 0, 0), white);
    // drying rack with old hides
    const rx0 = P.cx - 8.5, rz0 = P.zr - 6.5, ry0 = WLD_terrain(rx0, rz0);
    for (const sgn of [-1, 1]) {
      const z = rz0 + sgn * 1.4, y = WLD_terrain(rx0, z);
      cyl(bWood, 0.045, 0.06, 2.3, rx0 - 0.42, y + 1.0, z, 0, 0, -0.38, 5);
      cyl(bWood, 0.045, 0.06, 2.3, rx0 + 0.42, y + 1.0, z, 0, 0, 0.38, 5);
    }
    cyl(bWood, 0.045, 0.045, 3.3, rx0, ry0 + 1.98, rz0, Math.PI / 2, 0, 0, 5);
    for (let i = 0; i < 3; i++) box(bHide, 0.03, 0.75 - i * 0.1, 0.5, rx0, ry0 + 1.58 + i * 0.04, rz0 - 0.9 + i * 0.85, 0, 0, 0.06 * (i - 1));
    this._addSolid(rx0, rz0 - 1.4, 0.4); this._addSolid(rx0, rz0 + 1.4, 0.4);

    const add = (b, mat) => {
      if (!b.p.length) return;
      const mesh = new THREE.Mesh(b.build(), mat);
      mesh.castShadow = true; mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      this.group.add(mesh);
    };
    add(bPlank, Mats.get('plank')); add(bWood, Mats.get('wood')); add(bDark, Mats.get('woodDark'));
    add(bRope, Mats.get('rope')); add(bHide, Mats.get('hide')); add(bIron, Mats.get('ironDark'));
  }

  // ── sea, shore map, springs ───────────────────────────────────────────────────────────────
  _buildWater() {
    // shore depth map (sqrt-encoded depth / 16 m) for foam, transparency and wave damping
    const S = 384, data = new Uint8Array(S * S);
    for (let j = 0; j < S; j++) {
      const z = ((j + 0.5) / S - 0.5) * WORLD_SIZE;
      for (let i = 0; i < S; i++) {
        const x = ((i + 0.5) / S - 0.5) * WORLD_SIZE;
        const d = -WLD_terrain(x, z);
        data[j * S + i] = d <= 0 ? 0 : Math.min(255, Math.round(Math.sqrt(Math.min(d, 16) / 16) * 255));
      }
    }
    const shore = new THREE.DataTexture(data, S, S, THREE.RedFormat, THREE.UnsignedByteType);
    shore.magFilter = THREE.LinearFilter; shore.minFilter = THREE.LinearFilter;
    shore.needsUpdate = true;
    const ripple = WLD_rippleTexture();
    this._rippleTex = ripple;

    const N = 150, n1 = N + 1;
    const pos = new Float32Array(n1 * n1 * 3), nor = new Float32Array(n1 * n1 * 3);
    const f = (u) => { const a = Math.abs(u); return Math.sign(u) * (110 * a + 1000 * Math.pow(a, 3.2)); };
    for (let j = 0; j < n1; j++) {
      for (let i = 0; i < n1; i++) {
        const k = (j * n1 + i) * 3;
        pos[k] = f((i / N) * 2 - 1); pos[k + 1] = 0; pos[k + 2] = f((j / N) * 2 - 1);
        nor[k + 1] = 1;
      }
    }
    const idx = new Uint16Array(N * N * 6);
    let q = 0;
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const a = j * n1 + i, b = a + 1, c = a + n1, d = c + 1;
        idx[q++] = a; idx[q++] = c; idx[q++] = b;
        idx[q++] = b; idx[q++] = c; idx[q++] = d;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));

    const U = this._waterU = {
      uWldTime: { value: 0 },
      uWldCam: { value: new THREE.Vector3() },
      uWldShore: { value: shore },
      uWldRipple: { value: ripple },
      uWldShallow: { value: new THREE.Color(0x2f6f73) },
      uWldSky: { value: new THREE.Color(0x8090a0) },
      uWldRippleStr: { value: 0.32 }
    };
    const mat = new THREE.MeshPhongMaterial({ color: 0x0d2a35, specular: 0x8fa3b5, shininess: 70, transparent: true, side: THREE.DoubleSide });
    let waveCode = '';
    for (let i = 0; i < WLD_WAVES.length; i++) {
      const W = WLD_WAVES[i], lam = WLD_TAU / W[2];
      waveCode += '  { float ph = (p.x * ' + W[0].toFixed(4) + ' + p.y * ' + W[1].toFixed(4) + ') * ' + W[2].toFixed(5) + ' + t * ' + W[4].toFixed(4) + ' + ' + W[5].toFixed(4) + ';\n' +
        '    float am = ' + W[3].toFixed(4) + ' * (1.0 - smoothstep(' + (lam * 4).toFixed(1) + ', ' + (lam * 14).toFixed(1) + ', dist));\n' +
        '    r.x += am * sin(ph); float dc = am * ' + W[2].toFixed(5) + ' * cos(ph); r.y += dc * ' + W[0].toFixed(4) + '; r.z += dc * ' + W[1].toFixed(4) + '; }\n';
    }
    const size = WORLD_SIZE.toFixed(1);
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, U);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uWldTime;\nuniform vec3 uWldCam;\nuniform sampler2D uWldShore;\nvarying vec3 vWldPos;\n' +
          'vec3 wldWave(vec2 p, float t, float dist) {\n  vec3 r = vec3(0.0);\n' + waveCode + '  return r;\n}\n')
        .replace('#include <beginnormal_vertex>',
          'vec4 wldWP = modelMatrix * vec4(position, 1.0);\n' +
          'float wldDT = texture2D(uWldShore, wldWP.xz / ' + size + ' + 0.5).r;\n' +
          'float wldAtt = smoothstep(0.05, 3.0, wldDT * wldDT * 16.0);\n' +
          'vec3 wldW = wldWave(wldWP.xz, uWldTime, distance(wldWP.xz, uWldCam.xz)) * wldAtt;\n' +
          'vec3 objectNormal = normalize(vec3(-wldW.y, 1.0, -wldW.z));\n')
        .replace('#include <begin_vertex>', 'vec3 transformed = vec3(position.x, position.y + wldW.x, position.z);\nvWldPos = vec3(wldWP.x, wldW.x, wldWP.z);\n');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uWldTime;\nuniform sampler2D uWldShore;\nuniform sampler2D uWldRipple;\nuniform vec3 uWldShallow;\nuniform vec3 uWldSky;\nuniform float uWldRippleStr;\nvarying vec3 vWldPos;\n')
        .replace('#include <color_fragment>', '#include <color_fragment>\n' +
          'float wldDT = texture2D(uWldShore, vWldPos.xz / ' + size + ' + 0.5).r;\n' +
          'float wldDepth = wldDT * wldDT * 16.0;\n' +
          'float wldShal = 1.0 - smoothstep(0.0, 5.5, wldDepth);\n' +
          'vec4 wldN1 = texture2D(uWldRipple, vWldPos.xz * 0.031 + uWldTime * vec2(0.010, 0.016));\n' +
          'vec2 wldRuv = vec2(vWldPos.x * 0.84 - vWldPos.z * 0.54, vWldPos.x * 0.54 + vWldPos.z * 0.84);\n' +
          'vec4 wldN2 = texture2D(uWldRipple, wldRuv * 0.093 + uWldTime * vec2(-0.027, 0.011) + 0.37);\n' +
          'diffuseColor.rgb = mix(diffuseColor.rgb, uWldShallow, wldShal * 0.8);\n' +
          'float wldFN = wldN1.a * 0.55 + wldN2.a * 0.55;\n' +
          'float wldBand = sin(wldDepth * 4.4 + uWldTime * 1.25) * 0.5 + 0.5;\n' +
          'float wldFoam = (1.0 - smoothstep(0.0, 1.5, wldDepth)) * smoothstep(0.58, 0.95, wldBand * 0.55 + wldFN * 0.62);\n' +
          'wldFoam += (1.0 - smoothstep(0.02, 0.32, wldDepth)) * 0.55;\n' +
          'wldFoam += smoothstep(0.15, 0.33, vWldPos.y) * smoothstep(0.62, 0.9, wldFN) * 0.4;\n' +
          'wldFoam = clamp(wldFoam, 0.0, 1.0);\n' +
          'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.74, 0.80, 0.82), wldFoam);\n' +
          'diffuseColor.a = mix(mix(1.0, 0.38, wldShal * wldShal), 0.92, wldFoam);\n')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' +
          'vec2 wldR = (wldN1.xy - 0.5) * 2.0 + (wldN2.xy - 0.5) * 1.5;\n' +
          'normal = normalize(normal + (viewMatrix * vec4(wldR.x, 0.0, wldR.y, 0.0)).xyz * uWldRippleStr * (1.0 - wldFoam * 0.6));\n' +
          'float wldFres = pow(1.0 - clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0), 3.0);\n' +
          'totalEmissiveRadiance += uWldSky * wldFres * 0.6 * (1.0 - wldFoam);\n');
    };
    mat.customProgramCacheKey = () => 'wld-sea';
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'sea';
    mesh.frustumCulled = false;
    mesh.renderOrder = -1;
    mesh.position.y = WATER_LEVEL;
    this.water = mesh;
    this.group.add(mesh);

    // freshwater ponds: visibly lighter, gently rippling discs
    if (this.springs.length) {
      // each pond: a ringed disc with a wobbly rim; vertex alpha fades the rim out so the coarse terrain
      // triangles never show as a hard polygonal shoreline
      const SEG = 30, RINGS = [0, 0.5, 0.78, 1.0], RA = [1, 1, 0.85, 0];
      const cIn = WLD_col(0x1f4c58), cOut = WLD_col(0x4c838c);
      const pp = [], pc = [], pu = [], pn = [], pi = [];
      let base = 0;
      for (const s of this.springs) {
        const R = s.radius * 1.0;
        for (let r = 0; r < RINGS.length; r++) {
          for (let a = 0; a < SEG; a++) {
            const ang = (a / SEG) * WLD_TAU;
            const wob = 1 + 0.09 * Math.sin(ang * 3 + s.pos.x) + 0.05 * Math.sin(ang * 5 + s.pos.z * 1.7);
            const rr = R * RINGS[r] * (r === 0 ? 0 : wob);
            const x = s.pos.x + Math.cos(ang) * rr, z = s.pos.z + Math.sin(ang) * rr;
            pp.push(x, s.pos.y, z);
            pn.push(0, 1, 0);
            pu.push(x * 0.11, z * 0.11);
            WLD_c1.copy(cIn).lerp(cOut, smoothstep(0.25, 1, RINGS[r]));
            pc.push(WLD_c1.r, WLD_c1.g, WLD_c1.b, RA[r]);
          }
        }
        for (let r = 0; r < RINGS.length - 1; r++) {
          for (let a = 0; a < SEG; a++) {
            const a1 = (a + 1) % SEG;
            const i0 = base + r * SEG + a, i1 = base + r * SEG + a1, i2 = base + (r + 1) * SEG + a, i3 = base + (r + 1) * SEG + a1;
            if (r > 0) pi.push(i0, i1, i2);
            pi.push(i1, i3, i2);
          }
        }
        base += RINGS.length * SEG;
      }
      const sg = new THREE.BufferGeometry();
      sg.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3));
      sg.setAttribute('normal', new THREE.Float32BufferAttribute(pn, 3));
      sg.setAttribute('uv', new THREE.Float32BufferAttribute(pu, 2));
      sg.setAttribute('color', new THREE.Float32BufferAttribute(pc, 4));
      sg.setIndex(pi);
      sg.computeBoundingSphere();
      const pondNormal = ripple.clone();
      pondNormal.needsUpdate = true;
      this._pondTex = pondNormal;
      const pmat = new THREE.MeshPhongMaterial({ color: 0xffffff, emissive: 0x06181c, specular: 0xbfd8e4, shininess: 90, transparent: true, opacity: 0.88,
        vertexColors: true, depthWrite: false, normalMap: pondNormal, normalScale: new THREE.Vector2(0.35, 0.35) });
      const pm = new THREE.Mesh(sg, pmat);
      pm.name = 'springs';
      pm.renderOrder = -1;
      pm.receiveShadow = true;
      pm.matrixAutoUpdate = false;
      this.group.add(pm);
    }
  }

  // ── sky dome, stars, aurora, lights, fog ──────────────────────────────────────────────────
  _buildSky() {
    const C = WLD_col;
    this._pal = {
      zenN: C(0x050915), zenT: C(0x2b3a5e), zenD: C(0x5d7791),
      horN: C(0x0e192b), horT: C(0x8d6a5c), horD: C(0x9aa8b3),
      cloN: C(0x0b101b), cloT: C(0x6f4f58), cloD: C(0xc3cad0),
      hsN: C(0x475c98), hsT: C(0xa398b0), hsD: C(0xb4c4d2),
      hgN: C(0x1a2234), hgT: C(0x4c3f3a), hgD: C(0x7e7a6a),
      sunLow: C(0xff8a48), sunHigh: C(0xf0f2f5), moon: C(0x90a8dc),
      shalDay: C(0x2f6f73)
    };
    const U = this._skyU = {
      uZenith: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uCloudCol: { value: new THREE.Color() },
      uSunDir: { value: this.sunDir }, uSunCol: { value: new THREE.Color() }, uMoonDir: { value: this.moonDir },
      uTime: { value: 0 }, uSunAmt: { value: 1 }, uMoonAmt: { value: 0 }, uCover: { value: 0.6 }
    };
    const dome = new THREE.Mesh(new THREE.SphereGeometry(880, 32, 16),
      new THREE.ShaderMaterial({ uniforms: U, vertexShader: WLD_SKY_VERT, fragmentShader: WLD_SKY_FRAG, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, toneMapped: false }));
    dome.name = 'sky';
    dome.frustumCulled = false;
    dome.renderOrder = -10;
    this._dome = dome;
    this.group.add(dome);

    // stars
    const rng = new SeededRNG(1717), nS = 1100;
    const sp = new Float32Array(nS * 3), scol = new Float32Array(nS * 3);
    for (let i = 0; i < nS; i++) {
      const y = rng.range(-0.25, 1), a = rng.range(0, WLD_TAU), r = Math.sqrt(Math.max(0, 1 - y * y));
      sp[i * 3] = Math.cos(a) * r * 860; sp[i * 3 + 1] = y * 860; sp[i * 3 + 2] = Math.sin(a) * r * 860;
      const b = 0.35 + Math.pow(rng.next(), 3) * 0.65, tint = rng.next();
      scol[i * 3] = b * (tint > 0.8 ? 1 : 0.85); scol[i * 3 + 1] = b * 0.9; scol[i * 3 + 2] = b * (tint < 0.2 ? 0.8 : 1);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    sg.setAttribute('color', new THREE.BufferAttribute(scol, 3));
    const stars = new THREE.Points(sg, new THREE.PointsMaterial({ size: 1.8, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0, fog: false, depthWrite: false }));
    stars.name = 'stars';
    stars.frustumCulled = false;
    stars.renderOrder = -9;
    stars.visible = false;
    this._stars = stars;
    this.group.add(stars);

    // aurora curtain in the northern night sky
    this._auroraU = { uT: { value: 0 }, uI: { value: 0 } };
    const ag = new THREE.CylinderGeometry(740, 740, 300, 48, 1, true, Math.PI - 1.15, 2.3);
    const aurora = new THREE.Mesh(ag, new THREE.ShaderMaterial({ uniforms: this._auroraU, vertexShader: WLD_AURORA_VERT, fragmentShader: WLD_AURORA_FRAG,
      side: THREE.DoubleSide, transparent: true, depthWrite: false, fog: false, toneMapped: false, blending: THREE.AdditiveBlending }));
    aurora.name = 'aurora';
    aurora.frustumCulled = false;
    aurora.renderOrder = -8;
    aurora.visible = false;
    this._aurora = aurora;
    this.group.add(aurora);

    // the three world lights (created once, never removed)
    this.hemi = new THREE.HemisphereLight(0xa9bdd0, 0x56503f, 1.8);
    this.sun = new THREE.DirectionalLight(0xffffff, 2.4);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = -70; sc.right = 70; sc.top = 70; sc.bottom = -70; sc.near = 10; sc.far = 330;
    sc.updateProjectionMatrix();
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.09;
    this.moon = new THREE.DirectionalLight(0x90a8dc, 0);
    G.scene.add(this.hemi, this.sun, this.sun.target, this.moon, this.moon.target);

    G.scene.fog = new THREE.FogExp2(0x9aa8b3, 0.003);
    G.scene.background = new THREE.Color(0x9aa8b3);
  }

  // candidate lattice per biome for randomPointInBiome
  _buildCandidates() {
    const cand = { ocean: [], beach: [], meadow: [], forest: [], tundra: [], mountain: [] };
    for (let z = -525; z <= 525; z += 10) {
      for (let x = -525; x <= 525; x += 10) {
        const b = this.getBiome(x, z);
        if (b === 'ocean') { if (x * x + z * z < 540 * 540) cand.ocean.push(x, z); continue; }
        if (WLD_slope(x, z) > 0.5) continue;
        if (this.inSafeZone(x - 5, z - 5) || this.inSafeZone(x + 5, z - 5) || this.inSafeZone(x - 5, z + 5) || this.inSafeZone(x + 5, z + 5)) continue;
        cand[b].push(x, z);
      }
    }
    this._cand = cand;
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // per-frame update
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  update(dt) {
    if (!this.ready) return;
    if (!(dt > 0)) dt = 0;
    this.clock += dt;
    if (!G.state || G.state.started) {                   // the saga begins in the morning: time stands still on the title screen
      // variable rate (slow by bright day, faster through dusk / night / dawn), midpoint-rule step – see WLD_cycle
      if (dt > 0) this._advanceClock(dt);
      if (this.time >= 1) { const k = Math.floor(this.time); this.time -= k; this.day += k; }   // time written from outside
    }
    this._windU.value = this.clock;
    this._waveT = this.clock;
    // conifers dissolve between the lens and the viking – at most 4.2 m deep, so riders with a long arm keep their forest
    const cam = G.camera, pl = G.player;
    if (this._fadeU && cam && pl && pl.pos) {
      const fx = cam.position.x - pl.pos.x, fy = cam.position.y - pl.pos.y - 1.4, fz = cam.position.z - pl.pos.z;
      const fd = Math.sqrt(fx * fx + fy * fy + fz * fz) - 0.4;
      this._fadeU.value = fd === fd ? clamp(fd, 1.6, 4.2) : 3.6;
    }
    this._updateSky(dt);
    if (this._coverDirty) this._applyCover();
    this._updateNodes(dt);
    this._updateRunes();
    this._updateBanner();
    this._updateVillage(dt);
    this._updateBags(dt);
    if (this._prewarm > 0 && --this._prewarm === 0) {
      for (const f of this._falls) if (!f.active) f.mesh.visible = false;
      this._coolBag();
    }
  }

  // night / twilight / day weighted colour blend (weights set at the top of _updateSky)
  _mix3(out, a, b, c) {
    const n = this._wn, t = this._wt, d = this._wd;
    return out.setRGB(a.r * n + b.r * t + c.r * d, a.g * n + b.g * t + c.g * d, a.b * n + b.b * t + c.b * d);
  }

  _updateSky(dt) {
    const P = this._pal, U = this._skyU;
    const cam = G.camera;
    const focus = this._focus;
    if (G.player && G.player.pos) focus.copy(G.player.pos);
    else if (cam) focus.copy(cam.position);
    else focus.copy(this.spawnPoint);

    const ang = (this.time - 0.25) * WLD_TAU;
    const el = Math.sin(ang);
    this._el = el;
    this.sunDir.set(Math.cos(ang), el * 0.74, el * 0.6 + 0.16).normalize();
    const a2 = ang + Math.PI + 0.3;
    this.moonDir.set(Math.cos(a2), Math.sin(a2) * 0.7, Math.sin(a2) * 0.45 + 0.3).normalize();

    const d = smoothstep(-0.05, 0.3, el), n = smoothstep(0.05, -0.28, el), tw = Math.max(0, 1 - d - n);
    this._night = smoothstep(0.02, -0.3, el);
    this._wn = n; this._wt = tw; this._wd = d;

    const fog = G.scene.fog;
    this._mix3(U.uZenith.value, P.zenN, P.zenT, P.zenD);
    this._mix3(U.uHorizon.value, P.horN, P.horT, P.horD);
    this._mix3(U.uCloudCol.value, P.cloN, P.cloT, P.cloD);
    if (fog) {
      fog.color.copy(U.uHorizon.value);
      fog.density = (0.0068 * n + 0.0043 * tw + 0.0030 * d) * (1 + 0.1 * Math.sin(this.clock * 0.021));
    }
    if (G.scene.background && G.scene.background.isColor) G.scene.background.copy(U.uHorizon.value);

    // sun
    const sunUp = smoothstep(-0.02, 0.25, el);
    const sunCol = U.uSunCol.value.copy(P.sunLow).lerp(P.sunHigh, smoothstep(0.05, 0.55, el));
    this.sun.color.copy(sunCol);
    this.sun.intensity = sunUp * 3.0;
    U.uSunAmt.value = smoothstep(-0.16, 0.04, el);
    U.uMoonAmt.value = n;
    U.uTime.value = this.clock;
    U.uCover.value = 0.62 + 0.14 * Math.sin(this.clock * 0.0052 + 1.3);

    // moon
    this.moon.color.copy(P.moon);
    this.moon.intensity = n * 1.15 * smoothstep(-0.05, 0.25, this.moonDir.y);
    this.moon.position.copy(focus).addScaledVector(this.moonDir, 120);
    this.moon.target.position.copy(focus);

    // hemisphere
    this._mix3(this.hemi.color, P.hsN, P.hsT, P.hsD);
    this._mix3(this.hemi.groundColor, P.hgN, P.hgT, P.hgD);
    this.hemi.intensity = 1.75 * n + 2.9 * tw + 3.0 * d;

    // shadow frustum follows the focus point, snapped to shadow texels
    const sdir = this.sunDir;
    const right = WLD_v1.set(sdir.z, 0, -sdir.x);
    if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
    right.normalize();
    const up = WLD_v2.crossVectors(sdir, right).normalize();
    const texel = 140 / 2048;
    const px = Math.round(focus.dot(right) / texel) * texel, py = Math.round(focus.dot(up) / texel) * texel, pz = focus.dot(sdir);
    const tgt = this.sun.target.position;
    tgt.set(right.x * px + up.x * py + sdir.x * pz, right.y * px + up.y * py + sdir.y * pz, right.z * px + up.z * py + sdir.z * pz);
    this.sun.position.copy(tgt).addScaledVector(sdir, 150);
    this.sun.shadow.autoUpdate = this.sun.intensity > 0.001;

    // camera-centred sky objects
    if (cam) {
      const cp = cam.position;
      this._dome.position.copy(cp);
      const stars = this._stars, so = n * n * 0.95;
      stars.visible = so > 0.01;
      if (stars.visible) {
        stars.position.copy(cp);
        stars.material.opacity = so;
        stars.rotation.set(0.5, 0, (this.day + this.time) * Math.PI, 'XYZ');      // continuous across midnight
      }
      const au = this._aurora;
      const ai = n * n * (0.25 + 0.75 * Math.max(0, Math.sin(this.clock * 0.011 + 0.9)));
      au.visible = ai > 0.01;
      if (au.visible) {
        au.position.set(cp.x, cp.y + 330, cp.z);
        this._auroraU.uI.value = ai * 0.5;
        this._auroraU.uT.value = this.clock;
      }
      // sea follows the camera
      const W = this._waterU;
      this.water.position.set(cp.x, WATER_LEVEL, cp.z);
      W.uWldCam.value.copy(cp);
      W.uWldTime.value = this.clock;
      W.uWldSky.value.copy(U.uHorizon.value).lerp(U.uZenith.value, 0.35);
      W.uWldShallow.value.copy(P.shalDay);
    }
    if (this._pondTex) this._pondTex.offset.set(this.clock * 0.011, this.clock * 0.007);
  }

  _updateNodes(dt) {
    // respawn / regrow
    this._respawnTimer += dt;
    if (this._respawnTimer >= 0.5) {
      this._respawnTimer = 0;
      const dead = this._dead, now = this.clock;
      for (let i = dead.length - 1; i >= 0; i--) {
        const n = dead[i];
        if (!n.alive) {
          if (now < n.respawnAt) continue;
          if (this._respawnBlocked(n)) { n.respawnAt = now + 20; continue; }
          this._respawn(n);
        } else if (!n.fruit) {
          if (now < n.fruitAt) continue;
          n.fruit = true;
          this._showNode(n, true, true);
        }
        n._inDead = false;
        dead[i] = dead[dead.length - 1];
        dead.pop();
      }
      this._tickTreasures();
      this._tickBags();
    }
    // hit wobble
    const sh = this._shakes;
    for (let i = sh.length - 1; i >= 0; i--) {
      const s = sh[i], n = s.node;
      s.t += dt;
      const done = s.t >= 0.32 || !n.alive;
      if (n.alive) {
        const k = this._kinds[n._kind];
        this._nodeMatrix(n, 1, done ? 0 : Math.sin(s.t * 42) * 0.045 * (1 - s.t / 0.32));
        k.mesh.setMatrixAt(n._i, WLD_m4);
        this._touch(k.mesh, n._i);
        if (k.extra) { k.extra.setMatrixAt(n._i, n.fruit ? WLD_m4 : WLD_ZERO_M); this._touch(k.extra, n._i); }
      }
      if (done) { sh[i] = sh[sh.length - 1]; sh.pop(); }
    }
    // falling trunks
    for (let i = 0; i < this._falls.length; i++) {
      const f = this._falls[i];
      if (!f.active) continue;
      f.t += dt;
      const u = f.t / 1.45;
      let a;
      if (u < 1) a = 1.5 * u * u * (0.55 + 0.45 * u);
      else a = 1.5 - 0.06 * Math.sin(Math.min((f.t - 1.45) * 8, Math.PI));
      WLD_q1.setFromAxisAngle(WLD_v1.set(f.ax, 0, f.az), a);
      WLD_q2.setFromAxisAngle(WLD_v2.set(0, 1, 0), f.yaw);
      f.mesh.quaternion.multiplyQuaternions(WLD_q1, WLD_q2);
      let k = 1;
      if (f.t > 2.3) k = Math.max(0.0001, 1 - (f.t - 2.3) / 0.7);
      f.mesh.scale.set(f.sx * k, f.sy * k, f.sx * k);
      if (f.t >= 3.0) { f.active = false; f.mesh.visible = false; }
    }
  }

  _updateRunes() {
    const cam = G.camera;
    const dens = G.scene.fog ? G.scene.fog.density : 0.003;
    const t = this.clock;
    for (let i = 0; i < this.runestones.length; i++) {
      const rs = this.runestones[i];
      if (!rs.mat) continue;
      let fogK = 1;
      if (cam) {
        const dist = cam.position.distanceTo(rs.pos) * dens;
        fogK = Math.exp(-dist * dist);
      }
      const vis = fogK > 0.02;
      rs.mesh.visible = vis; rs.glow.visible = vis;
      if (!vis) continue;
      const pulse = 0.5 + 0.5 * Math.sin(t * 1.5 + rs.phase);
      const day = 1 - this._night;
      const glyph = (rs.read ? 0.3 : 0.75 + 0.55 * pulse) * fogK * (1 + day * 0.5);
      const glow = (rs.read ? 0.08 : 0.2 + 0.25 * pulse) * fogK * (1 - day * 0.6);
      rs.mat.color.copy(rs.baseColor).multiplyScalar(glyph);
      rs.glowMat.color.copy(rs.baseColor).multiplyScalar(glow);
    }
  }

  _updateBanner() {
    const b = this._banner, cam = G.camera;
    if (!b || !cam) return;
    const dx = cam.position.x - b.x, dz = cam.position.z - b.z;
    if (dx * dx + dz * dz > 160 * 160) return;
    const pos = b.mesh.geometry.attributes.position, base = b.base, t = this.clock;
    for (let i = 0; i < pos.count; i++) {
      const x = base[i * 3], y = base[i * 3 + 1];
      const w = clamp((1.45 - y) / 2.9, 0, 1);            // 0 at the yard, 1 at the torn hem
      pos.setZ(i, (Math.sin(t * 2.3 + y * 2.2 + x * 1.4) * 0.2 + Math.sin(t * 3.9 + y * 4.6) * 0.06) * w);
      pos.setX(i, x + Math.sin(t * 1.7 + y * 1.5) * 0.05 * w);
    }
    pos.needsUpdate = true;
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // queries
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  getHeight(x, z) {
    const h = WLD_terrain(x, z);
    const P = WLD_pier;
    if (z > P.z0 && z < P.z1 && x > P.x0 && x < P.x1 && P.on) {
      const d = WLD_pierH(z);
      return d > h ? d : h;
    }
    const H = WLD_harbor;                                // Kattegat: pier, stair, gangplanks, ship decks
    if (z > H.z0 && z < H.z1 && x > H.x0 && x < H.x1 && WLD_vil.on) return WLD_deckH(x, z, h);
    return h;
  }

  // Terrain only (ignores the walkable pier deck).
  terrainHeight(x, z) { return WLD_terrain(x, z); }

  getBiome(x, z) {
    const h = WLD_terrain(x, z);
    if (h < WATER_LEVEL - 0.15) {
      const P = WLD_pier;
      if (z > P.z0 && z < P.z1 && x > P.x0 && x < P.x1 && P.on && WLD_pierH(z) >= WATER_LEVEL - 0.15) return 'beach';
      const H = WLD_harbor;
      if (z > H.z0 && z < H.z1 && x > H.x0 && x < H.x1 && WLD_vil.on && WLD_deckH(x, z, h) >= WATER_LEVEL - 0.15) return 'beach';
      return 'ocean';
    }
    if (WLD_vil.on) {                                    // the outpost's plateau is open meadow whatever the forest field says
      const dx = x - WLD_VX, dz = z - WLD_VZ;
      if (dx * dx + dz * dz < 1640) return 'meadow';
    }
    if (h < 2.3 && WLD_oS < 70) return 'beach';
    if (WLD_oPm > 0.6 || h > 52) return 'mountain';
    if (WLD_oNf > 0.5) return 'tundra';
    return WLD_forest(x, z) > 0.5 ? 'forest' : 'meadow';
  }

  isWater(x, z) { return this.getHeight(x, z) < WATER_LEVEL - 0.15; }

  getSlope(x, z) { return WLD_slope(x, z); }

  // v6 (§23.12): terrain facts of a point for spawn / placement rules → out { biome, h, nf, pm, slope, forest, coast }.
  // h = terrain height (no decks); nf / pm / coast = the WLD_terrain side channel (north factor, peak mask, coast distance m);
  // forest = WLD_forest (> 0.5 = forest). Fills the caller's object (no allocation when `out` is passed).
  regionInfo(x, z, out) {
    const o = out && typeof out === 'object' ? out : {};
    if (!Number.isFinite(x) || !Number.isFinite(z)) {
      o.biome = 'ocean'; o.h = -10; o.nf = 0; o.pm = 0; o.slope = 0; o.forest = 0; o.coast = 0;
      return o;
    }
    const h = WLD_terrain(x, z), coast = WLD_oS, nf = WLD_oNf, pm = WLD_oPm;
    o.forest = WLD_forest(x, z);
    o.slope = WLD_slope(x, z);
    o.biome = this.getBiome(x, z);
    o.h = h; o.nf = nf; o.pm = pm; o.coast = coast;
    return o;
  }

  isNight() { return this._nightNow() > 0.5; }

  nightFactor() { return this._nightNow(); }

  _nightNow() { return smoothstep(0.02, -0.3, Math.sin((this.time - 0.25) * WLD_TAU)); }

  // Speed of the clock: units of `time` per real second at time of day t (default: now). Slowest at noon
  // (≈ 1/2039), fastest at midnight (≈ 1/707) for the 22-minute cycle; continuous everywhere.
  timeRate(t) {
    if (!Number.isFinite(t)) t = this.time;
    return 1 / WLD_secPerDay(((t % 1) + 1) % 1);
  }

  // Pacing of one full cycle (frozen object, computed once at load): { length (real s, = DAY_LENGTH), daySeconds,
  // twilightSeconds, nightSeconds, dayShare (bright day, daylight weight ≥ 0.5), nightShare (twilight + night, the
  // rest), twilightShare, darkNightShare (isNight() true), rateDay, rateNight (time units per real second) }.
  cycleStats() { return WLD_cycle.stats; }

  // Advance the clock by dt real seconds (dt > 0). Whole cycles are skipped exactly (any full cycle lasts
  // WLD_cycle.len s, wherever it starts); the remainder is integrated with midpoint steps of at most WLD_CLOCK_SUBSTEP s,
  // so the result is accurate for any dt – in play dt ≤ LOOP_MAX_DT, i.e. one step. Every midnight passed bumps `day`.
  _advanceClock(dt) {
    if (!(dt > 0) || !Number.isFinite(dt)) return;
    const len = WLD_cycle.len;
    if (dt >= len) { const k = Math.floor(dt / len); this.day += k; dt -= k * len; }
    const n = Math.ceil(dt / WLD_CLOCK_SUBSTEP) || 1, h = dt / n;
    let t = this.time;
    for (let i = 0; i < n; i++) {
      t += h / WLD_secPerDay(t + 0.5 * h / WLD_secPerDay(t));
      if (t >= 1) { t -= 1; this.day++; }
    }
    this.time = t;
  }

  timeString() {
    const mins = Math.floor(((this.time % 1) + 1) % 1 * 288) * 5;          // 5-minute steps
    const hh = Math.floor(mins / 60) % 24, mm = mins % 60;
    return 'Tag ' + this.day + ' · ' + (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm;
  }

  skipToMorning() {
    if (this.time > 0.27) this.day += 1;      // after midnight the clock has already turned the day over
    this.time = 0.27;
    if (this.ready) this._updateSky(0);
  }

  temperatureCold(x, z) {
    if (this._nightNow() > 0.5) return true;
    const h = WLD_terrain(x, z);
    return h > WATER_LEVEL && (WLD_oNf > 0.5 || h > 52);
  }

  // Height of the sea surface (swell) at a point — same waves as the water shader.
  waveHeight(x, z) {
    const t = this._waveT;
    let h = 0;
    for (let i = 0; i < WLD_WAVES.length; i++) {
      const W = WLD_WAVES[i];
      h += W[3] * Math.sin((x * W[0] + z * W[1]) * W[2] + t * W[4] + W[5]);
    }
    return WATER_LEVEL + h * smoothstep(0.05, 3, -WLD_terrain(x, z));
  }

  randomPointInBiome(biomes, rng = Math.random, maxTries = 60) {
    if (typeof biomes === 'string') biomes = [biomes];
    if (!biomes || !biomes.length) return null;
    const r = typeof rng === 'function' ? rng : (rng && typeof rng.next === 'function' ? () => rng.next() : Math.random);
    const cand = this._cand;
    let total = 0;
    for (let i = 0; i < biomes.length; i++) { const c = cand[biomes[i]]; if (c) total += c.length >> 1; }
    if (!total) return null;
    for (let t = 0; t < maxTries; t++) {
      let k = Math.min(total - 1, Math.floor(r() * total)), x = 0, z = 0;
      for (let i = 0; i < biomes.length; i++) {
        const c = cand[biomes[i]];
        if (!c) continue;
        const n = c.length >> 1;
        if (k < n) { x = c[k * 2] + (r() - 0.5) * 10; z = c[k * 2 + 1] + (r() - 0.5) * 10; break; }
        k -= n;
      }
      const b = this.getBiome(x, z);
      if (biomes.indexOf(b) < 0) continue;
      if (b !== 'ocean') {
        if (WLD_slope(x, z) > 0.55) continue;
        if (z > WLD_pier.z0 - 2 && Math.abs(x - WLD_pier.cx) < 4) continue;     // not on the pier
        if (this.inSafeZone(x, z)) continue;             // never inside the Kattegat outpost
      }
      return { x, z };
    }
    return null;
  }

  // Alive nodes within r of (x, z). Pass `out` to reuse an array (it is cleared).
  nodesNear(x, z, r, out) {
    const res = out || [];
    res.length = 0;
    const N = WLD_GRID_N, cells = this._cellNodes, r2 = r * r;
    let x0 = Math.floor((x - r + WLD_HALF) / WLD_CELL) + 1, x1 = Math.floor((x + r + WLD_HALF) / WLD_CELL) + 1;
    let z0 = Math.floor((z - r + WLD_HALF) / WLD_CELL) + 1, z1 = Math.floor((z + r + WLD_HALF) / WLD_CELL) + 1;
    if (x0 < 0) x0 = 0; if (z0 < 0) z0 = 0; if (x1 >= N) x1 = N - 1; if (z1 >= N) z1 = N - 1;
    for (let cz = z0; cz <= z1; cz++) {
      for (let cx = x0; cx <= x1; cx++) {
        const a = cells[cz * N + cx];
        if (!a) continue;
        for (let i = 0; i < a.length; i++) {
          const n = a[i];
          if (!n.alive) continue;
          const dx = n.pos.x - x, dz = n.pos.z - z;
          if (dx * dx + dz * dz <= r2) res.push(n);
        }
      }
    }
    return res;
  }

  // Pushes pos (xz) out of solid nodes and static landmark colliders. Returns true if it was moved.
  collide(pos, radius) {
    if (!pos) return false;
    const N = WLD_GRID_N, reach = radius + 2.4;
    let x0 = Math.floor((pos.x - reach + WLD_HALF) / WLD_CELL) + 1, x1 = Math.floor((pos.x + reach + WLD_HALF) / WLD_CELL) + 1;
    let z0 = Math.floor((pos.z - reach + WLD_HALF) / WLD_CELL) + 1, z1 = Math.floor((pos.z + reach + WLD_HALF) / WLD_CELL) + 1;
    if (x0 < 0) x0 = 0; if (z0 < 0) z0 = 0; if (x1 >= N) x1 = N - 1; if (z1 >= N) z1 = N - 1;
    let pushed = false;
    for (let cz = z0; cz <= z1; cz++) {
      for (let cx = x0; cx <= x1; cx++) {
        const ci = cz * N + cx, a = this._cellNodes[ci], b = this._cellSolids[ci];
        if (a) {
          for (let i = 0; i < a.length; i++) {
            const n = a[i];
            if (!n.solid || !n.alive) continue;
            const dx = pos.x - n.pos.x, dz = pos.z - n.pos.z, rr = radius + n.radius, d2 = dx * dx + dz * dz;
            if (d2 >= rr * rr) continue;
            const d = Math.sqrt(d2);
            if (d < 1e-4) pos.x += rr; else { const k = (rr - d) / d; pos.x += dx * k; pos.z += dz * k; }
            pushed = true;
          }
        }
        if (b) {
          for (let i = 0; i < b.length; i++) {
            const o = b[i];
            const dx = pos.x - o.x, dz = pos.z - o.z, rr = radius + o.r, d2 = dx * dx + dz * dz;
            if (d2 >= rr * rr) continue;
            const d = Math.sqrt(d2);
            if (d < 1e-4) pos.x += rr; else { const k = (rr - d) / d; pos.x += dx * k; pos.z += dz * k; }
            pushed = true;
          }
        }
      }
    }
    return pushed;
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // harvesting
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  _push(drops, id, count) {
    count = Math.round(count);
    if (!(count > 0)) return;
    for (let i = 0; i < drops.length; i++) if (drops[i].id === id) { drops[i].count += count; return; }
    drops.push({ id, count });
  }

  // Everything a pick-type node gives when gathered by hand / knocked loose.
  _gatherDrops(node, ym, drops) {
    const r = Math.random;
    switch (node.type) {
      case 'bush':
        this._push(drops, 'berries', Math.max(1, (3 + r() * 2.5) * ym));
        if (r() < 0.45) this._push(drops, 'fiber', 1);
        break;
      case 'narco_bush': this._push(drops, 'narco_berries', Math.max(1, (2 + r() * 2.4) * ym)); break;
      case 'apple_tree': this._push(drops, 'apple', Math.max(1, (2 + r() * 2.4) * ym)); break;
      case 'pickup_stone': this._push(drops, 'stone', r() < 0.4 ? 2 : 1); break;
      case 'pickup_flint': this._push(drops, 'flint', r() < 0.35 ? 2 : 1); break;
      case 'pickup_branch': this._push(drops, 'wood', r() < 0.5 ? 2 : 1); break;
      case 'fiber_plant': this._push(drops, 'fiber', Math.max(1, (2 + r() * 2.4) * ym)); break;
    }
  }

  _queueDead(n) { if (!n._inDead) { n._inDead = true; this._dead.push(n); } }

  // Picked clean: bushes keep their leaves, pickups and plants vanish, apple trees only lose their fruit.
  _deplete(n) {
    if (n.type === 'apple_tree') {
      n.fruit = false; n.fruitAt = this.clock + WLD_BUSH_RESPAWN;
      this._showNode(n, true, false);
    } else {
      n.alive = false; n.respawnAt = this.clock + WLD_BUSH_RESPAWN;
      const keepBody = n.type === 'bush' || n.type === 'narco_bush';
      this._showNode(n, keepBody, false);
    }
    this._queueDead(n);
  }

  // Felled / shattered: hidden until respawn; trees leave a stump and topple away from (fromX, fromZ).
  _kill(n, fromX, fromZ, animate) {
    const O = typeof ORES !== 'undefined' && ORES[n.type] ? ORES[n.type] : null;     // (final fix: silver / rune veins regrow slower)
    n.alive = false; n.hp = 0; n.respawnAt = this.clock + (O && O.respawn > 0 ? O.respawn : WLD_TREE_RESPAWN);
    this._showNode(n, false, false);
    this._queueDead(n);
    if (n.type === 'tree' || n.type === 'apple_tree') {
      const slot = this._stumpNext;
      this._stumpNext = (slot + 1) % this._stumpOwner.length;
      const prev = this._stumpOwner[slot];
      if (prev) prev._stump = -1;
      this._stumpOwner[slot] = n; n._stump = slot;
      const s = n._s * (n.type === 'tree' ? 1 : 0.7);
      WLD_q1.setFromAxisAngle(WLD_v1.set(0, 1, 0), n._ry);
      this._stumps.setMatrixAt(slot, WLD_m4.compose(n.pos, WLD_q1, WLD_s1.set(s, s, s)));
      this._touch(this._stumps, slot);
      if (animate) this._startFall(n, n.pos.x - fromX, n.pos.z - fromZ);
    }
  }

  _startFall(n, dx, dz) {
    let f = null;
    for (let i = 0; i < this._falls.length; i++) if (!this._falls[i].active) { f = this._falls[i]; break; }
    if (!f) return false;
    const l = Math.sqrt(dx * dx + dz * dz);
    if (l < 1e-3) { dx = Math.sin(n._ry); dz = Math.cos(n._ry); } else { dx /= l; dz /= l; }
    f.mesh.geometry = this._kinds[n._kind].geo;
    f.mesh.material.color.setRGB(n._tint, n._tint, n._tint);
    f.mesh.position.copy(n.pos);
    f.ax = dz; f.az = -dx; f.yaw = n._ry; f.sx = n._s; f.sy = n._sy; f.t = 0;
    f.mesh.scale.set(f.sx, f.sy, f.sx);
    f.mesh.quaternion.setFromAxisAngle(WLD_v1.set(0, 1, 0), f.yaw);
    f.mesh.visible = true;
    f.active = true;
    this._sound('treefall', n.pos);
    return true;
  }

  // ── ground cover vs. buildings ─────────────────────────────────────────────────────────────
  // A foundation buries the small stuff on its footprint: bushes, plants and pick-ups are taken out of the world
  // (hidden, not interactable, no regrowth) and grass / ferns disappear for as long as the deck stands; freely
  // placed pieces (fire, bench, bed …) flatten the grass right under them. Everything comes back after demolition.
  // Re-evaluated on 'structuresChanged' and after loading; state is derived from G.building.pieces, never saved.

  // Registers a decorative InstancedMesh (flat instance list, x at +0 and z at +2 of each stride) as ground cover.
  _coverLayer(mesh, list, stride) {
    const n = list.length / stride, xz = new Float32Array(n * 2), cells = new Map();
    for (let i = 0; i < n; i++) {
      const x = list[i * stride], z = list[i * stride + 2];
      xz[i * 2] = x; xz[i * 2 + 1] = z;
      const ci = this._cellIndex(x, z), a = cells.get(ci);
      if (a) a.push(i); else cells.set(ci, [i]);
    }
    this._coverLayers.push({ mesh, xz, cells, mark: new Uint32Array(n), saved: new Map() });
  }

  _applyCover() {
    this._coverDirty = false;
    if (!this.ready) return;
    const stamp = ++this._coverStamp;
    const pieces = G.building && G.building.pieces;
    if (pieces) {
      for (let i = 0; i < pieces.length; i++) {
        const p = pieces[i], pp = p && p.pos, bp = p && BUILD_PIECES[p.id];
        if (!pp || !bp) continue;
        const rot = Number.isFinite(p.rotY) ? p.rotY : 0;
        if (p.id === 'foundation') this._coverArea(pp.x, pp.z, rot, 2.15, 2.3, stamp);
        else if (bp.category === 'free') this._coverArea(pp.x, pp.z, rot, 1.1, 0, stamp);
      }
    }
    // whatever is no longer under a building returns: plants regrow like harvested ones, grass at once
    const cov = this._covered;
    for (let i = cov.length - 1; i >= 0; i--) {
      const n = cov[i];
      if (n._cover === stamp) continue;
      n._covered = false;
      n.respawnAt = this.clock + WLD_BUSH_RESPAWN;
      cov[i] = cov[cov.length - 1];
      cov.pop();
    }
    for (let l = 0; l < this._coverLayers.length; l++) {
      const L = this._coverLayers[l];
      L.saved.forEach((m, i) => {
        if (L.mark[i] === stamp) return;
        L.mesh.instanceMatrix.array.set(m, i * 16);
        this._touch(L.mesh, i);
        L.saved.delete(i);
      });
    }
  }

  // Buries decor within `halfDecor` and (if halfNodes > 0) non-solid nodes within `halfNodes` of the centre of a
  // piece at (x, z) with yaw `rot` (square footprint in the piece's frame).
  _coverArea(x, z, rot, halfDecor, halfNodes, stamp) {
    const s = Math.sin(rot), c = Math.cos(rot), N = WLD_GRID_N;
    const R = Math.max(halfDecor, halfNodes) * 1.4143;
    let x0 = Math.floor((x - R + WLD_HALF) / WLD_CELL) + 1, x1 = Math.floor((x + R + WLD_HALF) / WLD_CELL) + 1;
    let z0 = Math.floor((z - R + WLD_HALF) / WLD_CELL) + 1, z1 = Math.floor((z + R + WLD_HALF) / WLD_CELL) + 1;
    if (x0 < 0) x0 = 0; if (z0 < 0) z0 = 0; if (x1 >= N) x1 = N - 1; if (z1 >= N) z1 = N - 1;
    for (let cz = z0; cz <= z1; cz++) {
      for (let cx = x0; cx <= x1; cx++) {
        const ci = cz * N + cx;
        const nodes = halfNodes > 0 ? this._cellNodes[ci] : null;
        if (nodes) {
          for (let i = 0; i < nodes.length; i++) {
            const n = nodes[i];
            if (n.solid) continue;
            const dx = n.pos.x - x, dz = n.pos.z - z;
            if (Math.abs(dx * c - dz * s) > halfNodes || Math.abs(dx * s + dz * c) > halfNodes) continue;
            n._cover = stamp;
            if (n._covered) continue;
            n._covered = true;
            this._covered.push(n);
            n.alive = false; n.respawnAt = this.clock + WLD_BUSH_RESPAWN;
            this._showNode(n, false, false);
            this._queueDead(n);
          }
        }
        for (let l = 0; l < this._coverLayers.length; l++) {
          const L = this._coverLayers[l], list = L.cells.get(ci);
          if (!list) continue;
          for (let k = 0; k < list.length; k++) {
            const i = list[k], dx = L.xz[i * 2] - x, dz = L.xz[i * 2 + 1] - z;
            if (Math.abs(dx * c - dz * s) > halfDecor || Math.abs(dx * s + dz * c) > halfDecor) continue;
            L.mark[i] = stamp;
            if (L.saved.has(i)) continue;
            const arr = L.mesh.instanceMatrix.array;
            L.saved.set(i, arr.slice(i * 16, i * 16 + 16));
            L.mesh.setMatrixAt(i, WLD_ZERO_M);
            this._touch(L.mesh, i);
          }
        }
      }
    }
  }

  _respawnBlocked(n) {
    if (n._covered) return true;                         // buried under a foundation
    if (!n.solid) return false;
    const p = G.player && G.player.pos;
    if (p) {
      const dx = p.x - n.pos.x, dz = p.z - n.pos.z, r = n.radius + 3;
      if (dx * dx + dz * dz < r * r) return true;
    }
    const pieces = G.building && G.building.pieces;
    if (pieces && pieces.length) {
      for (let i = 0; i < pieces.length; i++) {
        const pp = pieces[i] && pieces[i].pos;
        if (!pp) continue;
        const dx = pp.x - n.pos.x, dz = pp.z - n.pos.z;
        if (dx * dx + dz * dz < 12.5) return true;       // nothing grows back inside a homestead
      }
    }
    return false;
  }

  _respawn(n) {
    n.alive = true; n.hp = n.maxHp; n.respawnAt = 0; n.fruit = true; n.fruitAt = 0; n._acc = 0; n._acc2 = 0;
    if (n._stump >= 0) {
      if (this._stumpOwner[n._stump] === n) {
        this._stumpOwner[n._stump] = null;
        this._stumps.setMatrixAt(n._stump, WLD_ZERO_M);
        this._touch(this._stumps, n._stump);
      }
      n._stump = -1;
    }
    this._showNode(n, true, true);
  }

  _shake(n) {
    const sh = this._shakes;
    for (let i = 0; i < sh.length; i++) if (sh[i].node === n) { sh[i].t = 0; return; }
    if (sh.length < 12) sh.push({ node: n, t: 0 });
  }

  // v6 (§23.12): `tier` = pickaxe tier of the tool (GEAR.pickTier; 1 stone … 4 steel). Mining nodes (rock / iron / ore_*)
  // above that tier do nothing: `res.effective = false`, `res.tierLow = ORES[type].tier`. `res.gems` = a REUSED array of
  // the gem ids found by this hit (also in `drops`) — read it before the next damageNode call.
  damageNode(node, dmg, toolType, yieldMult = 1, tier = 1) {
    const gems = this._gemBuf || (this._gemBuf = []);
    gems.length = 0;
    const res = { effective: false, destroyed: false, drops: [], sound: 'chop', tierLow: 0, gems };
    if (!node || !node.alive || !this.ready) return res;
    const type = node.type;
    const ore = WLD_isOre(type);
    if (type === 'rock' || type === 'iron' || ore || type === 'pickup_stone' || type === 'pickup_flint') res.sound = (ore && WLD_ORE_SND[type]) || 'mine';
    if (ore || type === 'rock' || type === 'iron') {
      const O = WLD_ore(type), need = O && O.tier > 1 ? O.tier : 1;
      const have = Number.isFinite(tier) && tier > 0 ? tier : 1;
      if (toolType === 'pick' && dmg > 0 && need > have) { res.tierLow = need; return res; }
      if (ore) return this._mineOre(node, O, dmg, toolType, yieldMult > 0 ? +yieldMult : 1, res);
    }
    dmg = dmg > 0 ? +dmg : 0;
    const ym = yieldMult > 0 ? +yieldMult : 1;
    const drops = res.drops;
    const p = G.player && G.player.pos;
    const fx = p ? p.x : node.pos.x, fz = p ? p.z : node.pos.z - 1;
    switch (type) {
      case 'tree':
      case 'apple_tree': {
        if (toolType !== 'axe') {
          if (type === 'apple_tree' && node.fruit) {       // anything shakes the apples loose
            this._gatherDrops(node, ym, drops);
            this._deplete(node);
            this._shake(node);
            res.effective = true;
          }
          return res;
        }
        if (dmg <= 0) return res;
        const applied = Math.min(dmg, node.hp);
        node.hp -= applied;
        node._acc += applied * (type === 'tree' ? 0.13 : 0.1) * ym;
        const n = Math.floor(node._acc);
        node._acc -= n;
        this._push(drops, 'wood', n);
        res.effective = true;
        if (node.hp <= 0.001) {
          this._push(drops, 'wood', Math.max(1, (2 + node._s * 2.5) * ym));
          if (type === 'apple_tree' && node.fruit) this._gatherDrops(node, ym, drops);
          this._kill(node, fx, fz, true);
          res.destroyed = true;
        } else this._shake(node);
        return res;
      }
      case 'rock':
      case 'iron': {
        if (toolType !== 'pick' || dmg <= 0) return res;
        const applied = Math.min(dmg, node.hp);
        node.hp -= applied;
        res.effective = true;
        if (type === 'rock') {
          node._acc += applied * 0.15 * ym;
          if (Math.random() < 0.24) this._push(drops, 'flint', Math.max(1, Math.round(ym)));
        } else {
          node._acc += applied * 0.085 * ym;
          node._acc2 += applied * 0.04 * ym;
          const st = Math.floor(node._acc2);
          node._acc2 -= st;
          this._push(drops, 'stone', st);
        }
        const n = Math.floor(node._acc);
        node._acc -= n;
        this._push(drops, type === 'rock' ? 'stone' : 'iron_ore', n);
        if (node.hp <= 0.001) {
          if (type === 'rock') { this._push(drops, 'stone', Math.max(1, (2 + node._s) * ym)); this._push(drops, 'flint', 1); }
          else { this._push(drops, 'iron_ore', Math.max(1, 2.5 * ym)); this._push(drops, 'stone', 1); }
          this._kill(node, fx, fz, false);
          res.destroyed = true;
        } else this._shake(node);
        return res;
      }
      default:
        this._gatherDrops(node, ym, drops);
        this._deplete(node);
        res.effective = true; res.destroyed = true;
        return res;
    }
  }

  // v6 (§23.6): one pick hit on an ore vein (tier already checked). Yield like iron: `_acc` → whole ore units, `_acc2` → stone;
  // the destroying hit adds `kill × ym` ore + 1 stone. Silver / rune veins: gem roll per effective hit (`gem.hit`) and one more
  // on the destroying hit (`gem.kill`), Math.random so tests can pin it.
  _mineOre(node, O, dmg, toolType, ym, res) {
    if (toolType !== 'pick' || !(dmg > 0)) return res;
    const drops = res.drops, oreId = O.ore || 'stone';
    const p = G.player && G.player.pos;
    const applied = Math.min(+dmg, node.hp);
    node.hp -= applied;
    res.effective = true;
    node._acc += applied * (O.rate > 0 ? O.rate : 0.1) * ym;
    node._acc2 += applied * (O.stone > 0 ? O.stone : 0) * ym;
    const n = Math.floor(node._acc);
    node._acc -= n;
    this._push(drops, oreId, n);
    const st = Math.floor(node._acc2);
    node._acc2 -= st;
    this._push(drops, 'stone', st);
    const gem = O.gem;
    // final fix: the per-hit chance scales with the damage applied (CORE_GEM_REF_DMG = 15) — a stronger pick takes fewer
    // hits per vein but no longer finds fewer gems
    if (gem && Math.random() < gem.hit * applied / (typeof CORE_GEM_REF_DMG === 'number' ? CORE_GEM_REF_DMG : 15)) this._rollGem(drops, res.gems);
    if (node.hp <= 0.001) {
      this._push(drops, oreId, Math.max(1, (O.kill > 0 ? O.kill : 2) * ym));
      this._push(drops, 'stone', 1);
      if (gem && Math.random() < gem.kill) this._rollGem(drops, res.gems);
      this._kill(node, p ? p.x : node.pos.x, p ? p.z : node.pos.z - 1, false);
      res.destroyed = true;
    } else this._shake(node);
    return res;
  }

  _rollGem(drops, gems) {
    const ids = WLD_gemIds();
    const id = ids[Math.min(ids.length - 1, Math.floor(Math.random() * ids.length))];
    gems.push(id);
    this._push(drops, id, 1);
  }

  // Destroys / depletes every matching node in the radius (mammoth stomp). Returns aggregated drops.
  // v6: ore veins are never harvested this way (they need a pick of the right tier).
  harvestArea(pos, radius, types, yieldMult = 1) {
    const drops = [];
    if (!this.ready || !pos || !types) return drops;
    const ym = yieldMult > 0 ? +yieldMult : 1;
    const list = this.nodesNear(pos.x, pos.z, radius, this._qB);
    let anim = 0;
    for (let i = 0; i < list.length; i++) {
      const n = list[i];
      if (WLD_isOre(n.type) || types.indexOf(n.type) < 0) continue;
      switch (n.type) {
        case 'tree':
          this._push(drops, 'wood', Math.max(1, (n.hp * 0.13 + 2 + n._s * 2.5) * ym));
          this._kill(n, pos.x, pos.z, anim++ < 3);
          break;
        case 'apple_tree':
          this._push(drops, 'wood', Math.max(1, (n.hp * 0.1 + 3) * ym));
          if (n.fruit) this._gatherDrops(n, ym, drops);
          this._kill(n, pos.x, pos.z, anim++ < 3);
          break;
        case 'rock':
          this._push(drops, 'stone', Math.max(1, (n.hp * 0.15 + 2 + n._s) * ym));
          this._push(drops, 'flint', 1 + Math.round(ym));
          this._kill(n, pos.x, pos.z, false);
          break;
        case 'iron':
          this._push(drops, 'iron_ore', Math.max(1, (n.hp * 0.085 + 2.5) * ym));
          this._push(drops, 'stone', Math.max(1, n.hp * 0.04 * ym));
          this._kill(n, pos.x, pos.z, false);
          break;
        default:
          this._gatherDrops(n, ym, drops);
          this._deplete(n);
      }
    }
    return drops;
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // interaction
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  _notify(text, kind) { if (G.ui && G.ui.notify) G.ui.notify(text, kind); }

  _sound(name, pos) { if (G.audio && G.audio.play) G.audio.play(name, pos ? { pos } : undefined); }

  getInteractable(pos) {
    if (!this.ready || !pos) return null;
    const px = pos.x, pz = pos.z;
    let bestD = 1e9, kind = 0;
    const list = this.nodesNear(px, pz, 3.6, this._qA);
    for (let i = 0; i < list.length; i++) {
      const n = list[i];
      if (!WLD_LABELS[n.type] || (n.type === 'apple_tree' && !n.fruit)) continue;
      const dx = n.pos.x - px, dz = n.pos.z - pz;
      const d = Math.max(0, Math.sqrt(dx * dx + dz * dz) - (n.type === 'apple_tree' ? 1.3 : 0.35));
      if (d < 2.0 && d < bestD) { bestD = d; kind = 1; this._interNode = n; }
    }
    for (let i = 0; i < this.runestones.length; i++) {
      const rs = this.runestones[i];
      if (rs.read) continue;
      const dx = rs.pos.x - px, dz = rs.pos.z - pz, d2 = dx * dx + dz * dz;
      if (d2 > 12) continue;
      const d = Math.max(0, Math.sqrt(d2) - 0.7);
      if (d < bestD) { bestD = d; kind = 2; this._interRune = rs; }
    }
    // Kattegat: villagers (within 2.6 m they also beat every water prompt below), the quest stone, treasure chests
    const V = this.village, hx = px - V.x, hz = pz - V.z - 31;
    if (hx * hx + hz * hz < 5200) {
      const npcs = V.npcs;
      for (let i = 0; i < npcs.length; i++) {
        const n = npcs[i], dx = n.x - px, dz = n.z - pz, d2 = dx * dx + dz * dz;
        if (d2 > 9.3 || pos.y - n.y > 1.6 || n.y - pos.y > 1.6) continue;
        const d = Math.max(0, Math.sqrt(d2) - 0.45);
        if (d < bestD) { bestD = d; kind = 5; this._interNpc = n; }
      }
      const q = V.questStone, dx = q.x - px, dz = q.z - pz, d2 = dx * dx + dz * dz;
      if (d2 < 17.5) {
        const d = Math.max(0, Math.sqrt(d2) - 1.5);
        if (d < bestD) { bestD = d; kind = 6; }
      }
      // v4 rune altar: within 3.5 m of its centre (a hair more, so a spot placed exactly 3.5 m away still counts)
      const a = V.altar;
      if (a) {
        const ax = a.x - px, az = a.z - pz, a2 = ax * ax + az * az;
        if (a2 < WLD_ALTAR.reach2 && pos.y - a.y < 3 && a.y - pos.y < 2) {
          const d = Math.max(0, Math.sqrt(a2) - WLD_ALTAR.r);
          if (d < bestD) { bestD = d; kind = 8; }
        }
      }
      // v5 Runen-Gelehrter: like a villager (3.05 m, |Δy| ≤ 1.6)
      const sc = V.scholar;
      if (sc) {
        const sx = sc.x - px, sz = sc.z - pz, s2 = sx * sx + sz * sz;
        if (s2 <= WLD_SCHOLAR.reach2 && pos.y - sc.y <= WLD_SCHOLAR.dy && sc.y - pos.y <= WLD_SCHOLAR.dy) {
          // final fix: within 1.6 m Eyvind always wins (the portal's front box reaches past him: E opened the dungeon tab)
          const d = s2 < 2.56 ? 0 : Math.max(0, Math.sqrt(s2) - WLD_SCHOLAR.r);
          if (d < bestD) { bestD = d; kind = 9; }
        }
      }
      // v5 rune portal: only from its front (portal-local box lz ∈ (0.3, 4.2), |lx| ≤ 2.2)
      const po = V.portal;
      if (po) {
        const ox = px - po.x, oz = pz - po.z, c = Math.cos(po.yaw), s = Math.sin(po.yaw);
        const lx = ox * c - oz * s, lz = ox * s + oz * c;
        if (lz > WLD_PORTAL.lz0 && lz < WLD_PORTAL.lz1 && lx <= WLD_PORTAL.lxMax && lx >= -WLD_PORTAL.lxMax &&
            pos.y - po.y <= WLD_PORTAL.dy && po.y - pos.y <= WLD_PORTAL.dy) {
          const d = Math.max(0, Math.sqrt(ox * ox + oz * oz) - WLD_PORTAL.bias);
          if (d < bestD) { bestD = d; kind = 10; }
        }
      }
    }
    // A chest stands right beside its runestone: while that stone is unread and in reach, the chest scores 0.9 m worse,
    // so standing at the stone reads it and only stepping up to the chest itself opens the chest.
    const chests = this.treasures, runeNear = kind === 2;
    for (let i = 0; i < chests.length; i++) {
      const c = chests[i];
      if (c.opened) continue;
      const dx = c.pos.x - px, dz = c.pos.z - pz, d2 = dx * dx + dz * dz;
      if (d2 > 7.3 || pos.y - c.pos.y > 2 || c.pos.y - pos.y > 2) continue;
      const d = Math.max(0, Math.sqrt(d2) - 0.5) + (runeNear ? WLD_CHEST_RUNE_BIAS : 0);
      if (d < bestD) { bestD = d; kind = 7; this._interChest = c; }
    }
    // v6 (§23.12) loot bags: the nearest one within 1.8 m (kind 11)
    const bags = this.bags;
    for (let i = 0; i < bags.length; i++) {
      const b = bags[i], dx = b.x - px, dz = b.z - pz, d2 = dx * dx + dz * dz;
      if (d2 > WLD_BAG.reach2 || pos.y - b.y > WLD_BAG.dy || b.y - pos.y > WLD_BAG.dy) continue;
      const d = Math.max(0, Math.sqrt(d2) - WLD_BAG.bias);
      if (d < bestD) { bestD = d; kind = 11; this._interBag = b; }
    }
    // Water is everywhere around a pond / along the shore, so it must never take E away from a concrete thing:
    // a spring scores as if it were at least WLD_SPRING_BIAS away (plants, pick-ups and stations within arm's
    // reach win; wading in with nothing at hand drinks), and one the viking has no use for right now (not
    // thirsty, no empty skin) is only offered when nothing else is there.
    const skins = G.inv ? G.inv.count('waterskin_empty') : 0;
    for (let i = 0; i < this.springs.length; i++) {
      const s = this.springs[i];
      const dx = s.pos.x - px, dz = s.pos.z - pz, r = s.radius + 1.3;
      if (dx * dx + dz * dz > r * r) continue;
      if (kind && !skins && G.player && G.player.thirst >= 99.5) continue;
      const d = Math.max(0, Math.sqrt(dx * dx + dz * dz) - s.radius) + WLD_SPRING_BIAS;
      if (d < bestD) { bestD = d; kind = 3; this._interSpring = s; }
    }
    // The sea is the last resort: anything else in reach (boat, chest, animal, pick-up) keeps the key.
    if (!kind && skins > 0 && pos.y < 1.7) {
      const near = WLD_terrain(px, pz) < 0.3 || WLD_terrain(px + 1.7, pz) < -0.05 || WLD_terrain(px - 1.7, pz) < -0.05 ||
        WLD_terrain(px, pz + 1.7) < -0.05 || WLD_terrain(px, pz - 1.7) < -0.05;
      if (near) { bestD = WLD_SEA_DIST; kind = 4; }
    }
    if (!kind) return null;
    const out = this._inter;
    out.dist = bestD;
    if (kind === 1) { out.label = WLD_LABELS[this._interNode.type]; out.action = this._actNode; }
    else if (kind === 2) { out.label = '[E] Runen lesen'; out.action = this._actRune; }
    else if (kind === 3) {
      out.label = skins > 0 ? '[E] Trinkschlauch füllen' : '[E] Trinken';
      out.action = this._actSpring;
    } else if (kind === 4) { out.label = '[E] Meerwasser schöpfen'; out.action = this._actSea; }
    else if (kind === 5) { out.label = this._npcLabel[this._interNpc.id]; out.action = this._actNpc; }
    else if (kind === 6) {
      const c = G.craft;
      out.label = c && typeof c.questsReady === 'function' && c.questsReady() > 0 ? '[E] Queststein – Belohnung abholen' : '[E] Queststein';
      out.action = this._actStone;
    } else if (kind === 8) { out.label = '[E] Runen-Opferaltar – Seelen-Ritual'; out.action = this._actAltar; }
    else if (kind === 9) { out.label = '[E] Eyvind Runenseher – Runen-Gelehrter'; out.action = this._actScholar; }
    else if (kind === 10) { out.label = '[E] Runenportal – Runen-Dungeons'; out.action = this._actPortal; }
    else if (kind === 11) { out.label = '[E] Beutebeutel aufheben · [Shift+E] öffnen'; out.action = this._actBag; }
    else { out.label = '[E] Schatztruhe öffnen'; out.action = this._actChest; }
    return out;
  }

  _pickNode(n) {
    if (!n || !n.alive || (n.type === 'apple_tree' && !n.fruit) || !G.inv) return false;
    const drops = this._tmpDrops;
    drops.length = 0;
    this._gatherDrops(n, 1, drops);
    let got = 0, text = '';
    for (let i = 0; i < drops.length; i++) {
      const took = drops[i].count - G.inv.add(drops[i].id, drops[i].count);
      if (took > 0) { got += took; text += (text ? ', ' : '') + '+' + took + ' ' + itemName(drops[i].id); }
    }
    if (!got) {
      this._notify('Inventar voll', 'warn');
      this._sound('error');
      return false;
    }
    this._deplete(n);
    this._notify(text, 'item');
    this._sound('pickup', n.pos);
    if (G.craft && G.craft.addXP) G.craft.addXP(n.type.startsWith('pickup') ? 1 : 2);
    return true;
  }

  _readRune(rs) {
    if (!rs || rs.read) return false;
    rs.read = true;
    this._sound('rune', rs.pos);
    this._notify('„' + WLD_LORE[rs.id % WLD_LORE.length] + '“', 'info');
    let read = 0;
    for (let i = 0; i < this.runestones.length; i++) if (this.runestones[i].read) read++;
    const total = this.runestones.length;
    if (G.craft && G.craft.addXP) G.craft.addXP(45);
    if (G.ui && G.ui.floatText) { WLD_v3.copy(rs.pos); WLD_v3.y += 3.2; G.ui.floatText(WLD_v3, '+45 EP', '#8fd0ff'); }
    if (read >= total) {
      this._notify('Alle ' + total + ' Runensteine gelesen. Die Ahnen kennen nun deinen Namen.', 'level');
      if (G.craft && G.craft.addXP) G.craft.addXP(150);
    } else {
      this._notify('Runenstein entziffert (' + read + '/' + total + ')', 'info');
    }
    return true;
  }

  _useSpring(s) {
    if (!s) return false;
    const inv = G.inv;
    if (inv && inv.count('waterskin_empty') > 0 && inv.remove('waterskin_empty', 1)) {
      if (inv.add('waterskin_full', 1) > 0) { inv.add('waterskin_empty', 1); this._notify('Inventar voll', 'warn'); return false; }
      this._notify('Trinkschlauch mit Quellwasser gefüllt', 'item');
      this._sound('splash', s.pos);
      return true;
    }
    const p = G.player;
    if (p && typeof p.thirst === 'number') {
      if (p.thirst >= 99.5) { this._notify('Du bist nicht durstig.', 'info'); return false; }
      p.thirst = Math.min(100, p.thirst + 45);
    }
    this._sound('drink');
    this._notify('Klares Quellwasser stillt deinen Durst.', 'info');
    return true;
  }

  _scoopSea() {
    const inv = G.inv;
    if (!inv || !inv.remove('waterskin_empty', 1)) return false;
    if (inv.add('waterskin_sea', 1) > 0) { inv.add('waterskin_empty', 1); this._notify('Inventar voll', 'warn'); return false; }
    this._notify('Meerwasser geschöpft – am Lagerfeuer abkochen!', 'item');
    this._sound('splash');
    return true;
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // Kattegat outpost (CONTRACT §19.6)
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // ── pure layout: fills this.village, the site table and the walkable harbour decks ─────────
  _layoutVillage() {
    const cx = WLD_VX, cz = WLD_VZ, R = WLD_VR, Y = WLD_VY, DECK = WLD_VDECK;
    WLD_vil.on = true;
    const S = this._vsite = { fires: [], ships: [] };
    // buildings stand at a bearing / distance from the centre and face the square
    const polar = (b, d) => ({ x: cx + Math.sin(b) * d, z: cz + Math.cos(b) * d, rot: b + Math.PI });
    S.tavern = polar(4.625, 19.5);                       // west: the open gable catches the morning sun
    S.stable = polar(3.49, 20.5);                        // north
    S.smithy = polar(2.583, 21.5);                       // north-east, next to the land gate
    S.gateLand = { x: cx + Math.sin(WLD_VLAND) * R, z: cz + Math.cos(WLD_VLAND) * R, rot: WLD_VLAND };
    S.gateSea = { x: cx, z: cz + R, rot: 0 };
    S.stone = { x: cx, z: cz, rot: 0.87 };               // rune face towards the road between the two gates
    S.altar = { x: cx + WLD_ALTAR.lx, z: cz + WLD_ALTAR.lz, rot: WLD_ALTAR.rot };   // v4 rune altar, front → quest stone
    S.portal = { x: cx + WLD_PORTAL.lx, z: cz + WLD_PORTAL.lz, rot: WLD_PORTAL.yaw };   // v5 rune portal, front → quest stone
    S.scholar = { x: cx + WLD_SCHOLAR.lx, z: cz + WLD_SCHOLAR.lz, rot: WLD_SCHOLAR.yaw };
    // pier: starts where the beach ramp meets the deck height and runs straight south
    let zr = cz + R + 5;
    while (zr < cz + R + 40 && WLD_terrain(cx, zr) > DECK + 0.05) zr += 0.25;
    S.pier = { x: cx, z: Math.round((zr - 1.25) * 2) / 2, rot: 0 };
    const pz0 = S.pier.z;
    // two longships, bows to the open sea, left and right of the outer half (side: where the pier lies, in ship +X)
    S.ships.push({ x: cx - 8.6, z: pz0 + 30, yaw: 0, side: 1, gz: -1.925, walk: true, sail: [0xa8322a, 0xe6dcc0], shields: [0xa8322a, 0xe6dcc0, 0x2e3138] });
    S.ships.push({ x: cx + 8.6, z: pz0 + 33.5, yaw: 0, side: -1, gz: -1.925, walk: true, sail: [0x2c5878, 0xe2d6b4], shields: [0x2c5878, 0xd2a63c, 0xe2d6b4] });
    this._vilDecks(null);

    // villagers stand on anchors of their buildings (Models.createVillageProp: npc / pier head)
    const npc = (id, name, s, lx, lz, y, ry) => {
      const p = WLD_toWorld(s, lx, lz), yaw = s.rot + ry;
      return { id, name, title: WLD_NPC_ROLE[id], x: p.x, y, z: p.z, yaw: Math.atan2(Math.sin(yaw), Math.cos(yaw)) };
    };
    const npcs = [
      npc('smith', 'Brokk Eisenhand', S.smithy, 0.55, -0.5, Y, 0),
      npc('stable', 'Hjalti Rossbändiger', S.stable, 2.6, 7.6, Y, 0),
      npc('inn', 'Gunnar Metbrauer', S.tavern, 0, -4.3, Y + 0.03, 0),
      npc('captain', 'Leif Sturmfahrer', S.pier, 0, WLD_VPIER_L - 2.2, DECK, Math.PI)
    ];
    // fires: gate torches, braziers at the quest stone / tavern door / pier head, the hearth and the forge
    const fire = (prop, s, lx, lz, y, fy, kind) => {
      const p = WLD_toWorld(s, lx, lz);
      S.fires.push({ prop, x: p.x, z: p.z, y, fy, kind, rot: s.rot });
    };
    fire('torch', S.gateLand, 3.55, 1.75, Y, 2.56, 'torch_stand'); fire('torch', S.gateLand, -3.55, 1.75, Y, 2.56, 'torch_stand');
    fire('torch', S.gateSea, 3.55, 1.75, Y, 2.56, 'torch_stand'); fire('torch', S.gateSea, -3.55, 1.75, Y, 2.56, 'torch_stand');
    fire('brazier', S.stone, 4.6, 0, Y, 1.27, 'campfire'); fire('brazier', S.stone, -4.6, 0, Y, 1.27, 'campfire');
    fire(null, S.tavern, 0, -0.2, Y, 0.4, 'campfire');
    fire(null, S.smithy, -1.45, -2.0, Y, 1.1, 'campfire');
    fire('brazier', S.tavern, 4.4, 10.4, Y, 1.27, 'campfire');
    fire('brazier', S.pier, -1.45, WLD_VPIER_L - 1.0, DECK, 1.27, 'campfire');

    this.village = {
      x: cx, z: cz, y: Y, radius: R, safeRadius: WLD_VSAFE, name: 'Kattegat-Außenposten',
      npcs,
      questStone: { x: cx, y: Y, z: cz },
      pier: { x0: cx - 2.5, x1: cx + 2.5, z0: pz0, z1: pz0 + WLD_VPIER_L, deck: DECK },
      ships: S.ships.map((s) => ({ x: s.x, z: s.z, yaw: s.yaw, length: 26.3, beam: 5 })),
      fires: S.fires.map((f) => ({ x: f.x, y: f.y + f.fy, z: f.z, kind: f.kind })),
      gates: [{ x: S.gateLand.x, z: S.gateLand.z }, { x: S.gateSea.x, z: S.gateSea.z }],
      // v4 (§21.5): the rune altar (centre on the plateau, yaw of its front, footprint radius) — not a fire
      altar: { x: S.altar.x, y: Y, z: S.altar.z, yaw: S.altar.rot, r: WLD_ALTAR.r },
      // v4 (§21.4): fast-travel landing on the main road inside the land gate, facing the quest stone
      travel: { x: cx + WLD_VTRAVEL.lx, z: cz + WLD_VTRAVEL.lz, yaw: Math.atan2(-WLD_VTRAVEL.lx, -WLD_VTRAVEL.lz) },
      // v5 (§22.13): the sealed rune portal (front faces the quest stone) and the Runen-Gelehrter beside it — NOT in `npcs`
      portal: { x: S.portal.x, y: Y, z: S.portal.z, yaw: WLD_PORTAL.yaw, r: WLD_PORTAL.r, w: WLD_PORTAL.w },
      scholar: { id: 'scholar', name: 'Eyvind Runenseher', title: 'Runen-Gelehrter', x: S.scholar.x, y: Y, z: S.scholar.z, yaw: WLD_SCHOLAR.yaw }
    };
    this._portalPos.set(S.portal.x, Y + 2.0, S.portal.z);
    this._npcLabel = {};
    for (const n of npcs) this._npcLabel[n.id] = '[E] ' + n.name + ' – ' + n.title;
  }

  // (Re)builds the walkable deck table of the harbour: pier, stair flight + landing, and per walkable ship a
  // gangplank, a boarding step and the deck itself. `stairs`: the pier prop's stair record (pier-local) or null.
  _vilDecks(stairs) {
    const S = this._vsite, cx = S.pier.x, pz0 = S.pier.z, DECK = WLD_VDECK, D = WLD_decks, H = WLD_harbor;
    const st = stairs || WLD_VSTAIRS;
    D.length = 0;
    D.push(cx - WLD_VPIER_HW, cx + WLD_VPIER_HW, pz0 - 0.3, pz0 + WLD_VPIER_L + 0.1, DECK, DECK, 0);
    const sx0 = cx + Math.min(st.x0, st.x1), sx1 = cx + Math.max(st.x0, st.x1), low = DECK + st.yLanding;
    D.push(sx0 - 0.12, sx1 + 0.12, pz0 + st.z0, pz0 + st.zLanding, DECK, low, 0);
    D.push(sx0 - 0.12, sx1 + 0.12, pz0 + st.zLanding, pz0 + st.z1, low, low, 0);
    H.x0 = Math.min(cx - WLD_VPIER_HW, sx0) - 0.5; H.x1 = Math.max(cx + WLD_VPIER_HW, sx1) + 0.5;
    H.z0 = pz0 - 0.5; H.z1 = pz0 + WLD_VPIER_L + 0.5;
    WLD_shipDecks.length = 0;
    for (const sh of S.ships) {
      if (!sh.walk) continue;
      const dir = sh.side, zg = sh.z + sh.gz, deckY = WATER_LEVEL + 0.5;
      // plank: from the pier deck over the gunwale to a boarding step inside the rail (≤ 0.45 m per step)
      const xa = cx - dir * 2.0, ya = DECK + 0.03, gx = sh.x + dir * WLD_shipBeam(sh.gz), gy = WATER_LEVEL + WLD_shipSheer(sh.gz) + 0.18;
      const xb = gx - dir * 0.47, yb = ya + (gy - ya) * (xb - xa) / (gx - xa);
      const xs = xb - dir * 0.56, ys = (yb + deckY) / 2;
      sh.plank = { xa, ya, xb, yb, z: zg };
      sh.step = { x0: Math.min(xb, xs), x1: Math.max(xb, xs), y: ys, z: zg };
      if (dir > 0) D.push(xb, xa, zg - 0.68, zg + 0.68, yb, ya, 1); else D.push(xa, xb, zg - 0.68, zg + 0.68, ya, yb, 1);
      D.push(sh.step.x0, sh.step.x1, zg - 0.68, zg + 0.68, ys, ys, 0);
      if (!sh.hw) {
        sh.hl = 9.85; sh.hw = new Float32Array(33);
        for (let k = 0; k <= 32; k++) sh.hw[k] = WLD_shipDeckHalf(-sh.hl + k * sh.hl / 16);
      }
      WLD_shipDecks.push({ x: sh.x, z: sh.z, y: deckY, hl: sh.hl, hw: sh.hw });
      H.x0 = Math.min(H.x0, sh.x - 3); H.x1 = Math.max(H.x1, sh.x + 3);
      H.z1 = Math.max(H.z1, sh.z + sh.hl + 0.5);
    }
  }

  // ── placement clean-up: v1 nodes / decor that stand on the outpost's ground ─────────────────
  // Nodes keep their ids and positions (old saves); the ones on built-up ground are gone for good: never alive, not
  // solid, invisible, out of the spatial hash (so nodesNear / collide / cover / respawn never see them again).
  _vilClearNodes() {
    const cells = this._cellNodes;
    let gone = 0;
    for (let i = 0; i < this.nodes.length; i++) {
      const n = this.nodes[i], dx = n.pos.x - WLD_VX, dz = n.pos.z - WLD_VZ;
      if (dx > 82 || dx < -70 || dz > 104 || dz < -66) continue;
      const tree = n.type === 'tree' || n.type === 'apple_tree';
      const h = WLD_terrain(n.pos.x, n.pos.z);
      if (h < 0.4 || WLD_vilKeep(n.pos.x, n.pos.z, tree ? 3.4 : (n.solid ? 2 : 1.2))) {
        n._gone = true; n.alive = false; n.solid = false;
        const a = cells[this._cellIndex(n.pos.x, n.pos.z)], k = a ? a.indexOf(n) : -1;
        if (k >= 0) a.splice(k, 1);
        gone++;
      }
      n.pos.y = h;
    }
    return gone;
  }

  // Decor instance lists (x, h, z, scale, …) were laid out on the natural island: what stands on built-up ground gets
  // scale 0 (instance indices stay), the rest is re-seated on the shaped ground.
  _vilSeat(list, stride, pad) {
    for (let o = 0; o < list.length; o += stride) {
      const dx = list[o] - WLD_VX, dz = list[o + 2] - WLD_VZ;
      if (dx > 82 || dx < -70 || dz > 104 || dz < -66) continue;
      if (WLD_vilKeep(list[o], list[o + 2], pad)) { list[o + 3] = 0; continue; }
      if (dx > 70) continue;
      const h = WLD_vilShape(dx, dz, list[o + 1]);
      if (h < 0.3 && list[o + 1] >= 0.3) list[o + 3] = 0; else list[o + 1] = h;
    }
  }

  _dropSolid(x, z) {
    const a = this._cellSolids[this._cellIndex(x, z)];
    if (!a) return;
    for (let i = a.length - 1; i >= 0; i--) if (a[i].x === x && a[i].z === z) a.splice(i, 1);
  }

  // Standing stones and decor boulders (planned on the natural island): removed inside the outpost, re-seated around it.
  _vilClearLandmarks() {
    const fix = (L, stride, pad) => {
      for (let o = 0; o < L.length; o += stride) {
        const x = L[o], z = L[o + 2], dx = x - WLD_VX, dz = z - WLD_VZ;
        if (dx > 82 || dx < -70 || dz > 104 || dz < -66) continue;
        if (WLD_vilKeep(x, z, pad)) {
          L[o + 3] = 0;
          if (stride === 6) L[o + 4] = 0;
          this._dropSolid(x, z);
        } else {
          WLD_vil.on = false;
          const h0 = WLD_terrain(x, z);
          WLD_vil.on = true;
          L[o + 1] += WLD_terrain(x, z) - h0;
        }
      }
    };
    fix(this._monoliths, 7, 2);
    fix(this._decorRocks, 6, 1.5);
    // boulders on the two headlands that shelter the harbour
    const sea = this._vsite.gateSea;
    for (let side = -1; side <= 1; side += 2) {
      for (let i = 0; i < 9; i++) {
        const q = hash2(i * 7 + 3, side * 5 + 11, 77), q2 = hash2(i * 3 + 1, side * 9 + 4, 78);
        const v = 12 + i * 4.4 + q * 2.5, u = 38 - 6 * smoothstep(20, 48, v) + (q2 - 0.5) * 9;
        const x = sea.x + side * u, z = sea.z + v, h = WLD_terrain(x, z);
        if (h < -0.6 || h > 2.6) continue;
        const s = 0.35 + q * q * 1.25;
        this._decor(x, z, s, s * (0.65 + 0.4 * q2), 0.22);
        if (s > 0.7) this._addSolid(x, z, s * 0.7);
      }
    }
  }

  // One iron-bound chest ≈ 2 m beside every runestone (beside the slab, so both carved faces stay free), on dry and
  // level ground clear of nodes, facing the stone.
  _planTreasures() {
    const T = this.treasures;
    T.length = 0;
    const tries = [0, 2.1, Math.PI, 2.1, 0.6, 2.2, Math.PI - 0.6, 2.2, -0.6, 2.2, Math.PI + 0.6, 2.2, 1.15, 2.4, Math.PI + 1.15, 2.4, 0, 2.9, Math.PI, 2.9];
    for (let i = 0; i < this.runestones.length; i++) {
      const rs = this.runestones[i], side = rs.rot + Math.PI / 2;
      let bx = rs.pos.x + Math.sin(side) * 2.1, bz = rs.pos.z + Math.cos(side) * 2.1;
      for (let k = 0; k < tries.length; k += 2) {
        const a = side + tries[k], x = rs.pos.x + Math.sin(a) * tries[k + 1], z = rs.pos.z + Math.cos(a) * tries[k + 1];
        const h = WLD_terrain(x, z);
        if (h < 0.8 || Math.abs(h - rs.pos.y) > 0.7 || WLD_slope(x, z) > 0.45 || !this._isFree(x, z, 1.0)) continue;
        bx = x; bz = z;
        break;
      }
      T.push({
        id: rs.id, pos: new THREE.Vector3(bx, WLD_terrain(bx, bz), bz), opened: false, openedDay: -1, _guarded: false,
        _rot: Math.atan2(rs.pos.x - bx, rs.pos.z - bz), _prop: null, _anim: 0
      });
      this._addSolid(bx, bz, 0.5);
    }
  }

  // v5: the rune portal's collision circles (posts + the sealed surface, §22.13) in world space → count added
  _vilPortalSolids() {
    const sp = this._vsite && this._vsite.portal;
    if (!sp) return 0;
    for (let i = 0; i < WLD_PORTAL_SOLIDS.length; i++) {
      const o = WLD_PORTAL_SOLIDS[i], p = WLD_toWorld(sp, o.x, o.z);
      this._addSolid(p.x, p.z, o.r);
    }
    return WLD_PORTAL_SOLIDS.length;
  }

  // ── construction ───────────────────────────────────────────────────────────────────────────
  _buildVillage() {
    const S = this._vsite, V = this.village, Y = WLD_VY, cx = WLD_VX, cz = WLD_VZ;
    const root = new THREE.Group();
    root.name = 'village';
    this.group.add(root);
    const vil = this._vil = { group: root, anim: [], ships: [], npcs: [], stone: null, stoneState: { ready: false }, altar: null, portal: null, plate: null, poll: 0, stats: {} };
    const M = typeof Models !== 'undefined' && Models && typeof Models.createVillageProp === 'function' ? Models : null;
    if (!M) {
      // isolated harness without the model fragment: the outpost is logic only (villagers and stone stay solid)
      for (const n of V.npcs) this._addSolid(n.x, n.z, 0.45);
      this._addSolid(V.questStone.x, V.questStone.z, 1.5);
      this._addSolid(V.altar.x, V.altar.z, 2.0);
      this._vilPortalSolids();
      this._addSolid(V.scholar.x, V.scholar.z, WLD_SCHOLAR.r);
      for (const sh of S.ships) sh.walk = false;
      this._vilDecks(null);
      return;
    }
    const blk = [], statics = [], extra = [];
    let nSolid = 0;
    const solid = (list, s) => {
      for (let i = 0; i < list.length; i++) { const p = WLD_toWorld(s, list[i].x, list[i].z); this._addSolid(p.x, p.z, Math.min(list[i].r, 2.4)); nSolid++; }
    };
    const block = (list, s, y) => {
      for (let i = 0; i < list.length; i++) {
        const b = list[i];
        if (b.tag === 'sail') continue;                           // cloth stops neither the camera nor an arrow
        const p = WLD_toWorld(s, b.x, b.z);
        blk.push(p.x, y + b.y, p.z, b.hx, b.hy, b.hz, s.rot + (b.ry || 0));
      }
    };
    const put = (kind, s, opts, y) => {
      const p = M.createVillageProp(kind, opts || undefined);
      p.group.position.set(s.x, y === undefined ? Y : y, s.z);
      p.group.rotation.y = s.rot;
      solid(p.solids, s);
      block(p.blockers, s, p.group.position.y);
      statics.push(p);
      return p;
    };
    const at = (s, lx, lz, turn) => { const p = WLD_toWorld(s, lx, lz); return { x: p.x, z: p.z, rot: s.rot + (turn || 0) }; };
    const polar = (deg, d, turn) => { const b = deg * Math.PI / 180; return { x: cx + Math.sin(b) * d, z: cz + Math.cos(b) * d, rot: b + Math.PI + (turn || 0) }; };
    const ring = { x: cx, z: cz, rot: 0 };

    // ring wall: three curved runs between the two gates
    const gap = WLD_VGAP, a1 = WLD_VLAND - 2 * gap, a2 = (WLD_TAU - WLD_VLAND - 2 * gap) / 2;
    ring.rot = gap + a1 / 2; put('palisade', ring, { radius: WLD_VR, arc: a1 });
    ring.rot = WLD_VLAND + gap + a2 / 2; put('palisade', ring, { radius: WLD_VR, arc: a2 });
    ring.rot = WLD_VLAND + gap + a2 * 1.5; put('palisade', ring, { radius: WLD_VR, arc: a2 });
    put('gate', S.gateLand); put('gate', S.gateSea, { color: 0x2c5878 });

    // the three houses; the villagers stand on their anchors
    const tavern = put('tavern', S.tavern), smithy = put('smithy', S.smithy), stable = put('stable', S.stable);
    const pier = put('pier', S.pier, { length: WLD_VPIER_L, width: 5, stairsSide: 1 }, WLD_VDECK);
    const anchor = (id, s, a, y) => {
      if (!a) return;
      const n = V.npcs.find((q) => q.id === id), p = WLD_toWorld(s, a.x, a.z), yaw = s.rot + (a.ry || 0);
      n.x = p.x; n.z = p.z; n.y = y + (a.y || 0); n.yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
    };
    anchor('smith', S.smithy, smithy.anchors.npc, Y); anchor('stable', S.stable, stable.anchors.npc, Y);
    anchor('inn', S.tavern, tavern.anchors.npc, Y + 0.03); anchor('captain', S.pier, pier.anchors.head, WLD_VDECK);

    // quest stone (pulsing rune material: stays its own object)
    const stone = M.createVillageProp('questStone');
    stone.group.position.set(S.stone.x, Y, S.stone.z);
    stone.group.rotation.y = S.stone.rot;
    solid(stone.solids, S.stone);
    root.add(stone.group);
    vil.stone = stone;

    // v4 rune altar (§21.5): glow pulse / flare animated by the world → stays its own object like the quest stone
    {
      let altar = null;
      try {
        altar = M.createVillageProp('altar');
        // (an older model fragment answers an unknown kind with an empty prop)
        if ((!altar || !altar.group || !altar.group.children.length) && typeof M.createRuneAltar === 'function') altar = M.createRuneAltar({ variant: 'village' });
      } catch (e) { altar = null; }
      const sa = S.altar;
      if (altar && altar.group) {
        altar.group.position.set(sa.x, Y, sa.z);
        altar.group.rotation.y = sa.rot;
        root.add(altar.group);
        if (Array.isArray(altar.blockers)) block(altar.blockers, sa, Y);
        vil.altar = altar;
      }
      if (altar && Array.isArray(altar.solids) && altar.solids.length) solid(altar.solids, sa);
      else { this._addSolid(sa.x, sa.z, 2.0); nSolid++; }
    }

    // v5 rune portal (§22.13): rotating rune disc / floating runes animated by the world → its own object, never merged.
    // Solids are the contract's fixed set (posts + the sealed surface), so the no-Models branch collides identically.
    {
      let portal = null;
      try {
        if (typeof M.createRunePortal === 'function') portal = M.createRunePortal();
      } catch (e) { portal = null; }
      const sp = S.portal;
      if (portal && portal.group) {
        portal.group.position.set(sp.x, Y, sp.z);
        portal.group.rotation.y = sp.rot;
        root.add(portal.group);
        if (Array.isArray(portal.blockers)) block(portal.blockers, sp, Y);
        vil.portal = portal;
      }
      nSolid += this._vilPortalSolids();
    }

    // flames that are props of their own (the hearth and the forge belong to their houses)
    for (const f of S.fires) if (f.prop) put(f.prop, f, null, f.y);

    // dressing: market, benches, banners, stores
    put('well', polar(322, 12.5, 0.4));
    put('stall', polar(46, 17.5)); put('stall', polar(69, 19.5), { color: 0x2c5878 }); put('stall', polar(317, 21.5), { color: 0x6b7a35 });
    put('crates', polar(57, 20.5, 0.5), { variant: 0 }); put('barrels', polar(36, 19.5, -0.4), { variant: 1 });
    put('barrels', polar(326, 23.5, 0.7), { variant: 2 }); put('crates', polar(308, 23, -0.3), { variant: 1 });
    put('rack', polar(24, 25.5, 0.15)); put('rack', polar(80, 26, -0.1));
    put('bench', polar(128, 8.8));                    // (the road from the land gate at ≈ 100° stays free) put('bench', polar(188, 8.4)); put('bench', polar(236, 8.8)); put('bench', polar(292, 8.6));
    put('bench', at(S.tavern, -3.3, 10.2, 0)); put('barrels', at(S.tavern, -5.9, 8.6, 0.6), { variant: 0 });
    put('banner', at(S.tavern, -4.6, 10.6, 0)); put('banner', at(S.tavern, 6.2, 9.0, 0), { color: 0xc79a3a });
    put('banner', at(S.gateLand, 6.3, -3.4, Math.PI)); put('banner', at(S.gateLand, -6.3, -3.4, Math.PI));
    put('crates', at(S.gateLand, -7.2, -6.2, 0.8), { variant: 0 }); put('barrels', at(S.smithy, 4.9, 2.6, 0.3), { variant: 2 });
    put('barrels', at(S.gateSea, 6.0, -5.2, 0.5), { variant: 1 }); put('crates', at(S.gateSea, -6.2, -5.4, -0.4), { variant: 1 });
    put('crates', at(S.gateSea, 5.6, 4.4, 0.3), { variant: 0 }); put('barrels', at(S.gateSea, -5.8, 4.0, -0.5), { variant: 0 });
    put('banner', at(S.gateSea, -6.6, 2.6, 0), { color: 0x2c5878 }); put('banner', at(S.gateSea, 6.6, 2.6, 0), { color: 0x2c5878 });
    put('rack', at(S.stable, -6.4, 4.5, Math.PI / 2));

    // signpost at the road outside the land gate: one board towards the landing beach, one back to the gate
    {
      const p = at(S.gateLand, -4.6, 10.2, 0), y = WLD_terrain(p.x, p.z), sp = this.spawnPoint;
      const wood = Mats.get('wood'), plank = Mats.get('plank');
      extra.push({ geo: new THREE.CylinderGeometry(0.075, 0.1, 3.3, 6), mat: wood, m: new THREE.Matrix4().copy(WLD_mat(p.x, y + 1.25, p.z, 0.03, 0.4, -0.04)), cast: true });
      const board = (yaw, hgt, len) => {
        const sh = new THREE.Shape();
        sh.moveTo(-0.25, -0.17); sh.lineTo(len - 0.3, -0.17); sh.lineTo(len, 0); sh.lineTo(len - 0.3, 0.17); sh.lineTo(-0.25, 0.17); sh.closePath();
        const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.05, bevelEnabled: false });
        // board lies in its XY plane, the arrow tip along +X; turn +X towards the bearing `yaw`
        extra.push({ geo, mat: plank, m: new THREE.Matrix4().copy(WLD_mat(p.x, y + hgt, p.z, 0, yaw - Math.PI / 2, 0)).multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.06)), cast: true });
      };
      board(Math.atan2(sp.x - p.x, sp.z - p.z), 2.55, 1.25);
      board(Math.atan2(S.gateLand.x - p.x, S.gateLand.z - p.z), 2.12, 1.05);
      this._addSolid(p.x, p.z, 0.25);
    }

    // longships
    for (let i = 0; i < S.ships.length; i++) {
      const sh = S.ships[i], s = { x: sh.x, z: sh.z, rot: sh.yaw };
      const ship = M.createLongship({ sail: sh.sail, shields: sh.shields });
      ship.group.position.set(sh.x, WATER_LEVEL, sh.z);
      ship.group.rotation.y = sh.yaw;
      root.add(ship.group);
      block(ship.blockers, s, WATER_LEVEL);
      const rails = Array.isArray(ship.deckSolids) && ship.deck && typeof ship.deck.halfWidth === 'function' ? ship.deckSolids : null;
      sh.walk = !!rails;
      if (rails) {
        // walkable deck: rails, mast and cargo are solid and the hull ends close it; a gap in the rail takes the gangplank
        const near = rails.filter((o) => o.kind === 'rail' && o.x * sh.side > 0).sort((a, b) => a.z - b.z);
        let best = 1e9;
        for (let k = 0; k + 1 < near.length; k++) {
          const mid = (near[k].z + near[k + 1].z) / 2;
          if (Math.abs(mid + 1.925) < best) { best = Math.abs(mid + 1.925); sh.gz = mid; }
        }
        sh.hl = Math.min(Math.abs(ship.deck.z0), Math.abs(ship.deck.z1)) - 0.005;
        sh.hw = new Float32Array(33);
        for (let k = 0; k <= 32; k++) sh.hw[k] = Math.max(0, ship.deck.halfWidth(-sh.hl + k * sh.hl / 16));
        solid(rails.filter((o) => !(o.kind === 'rail' && o.x * sh.side > 0 && Math.abs(o.z - sh.gz) < 0.9)), s);
        solid(ship.solids.filter((o) => Math.abs(o.z) > sh.hl), s);
      } else solid(ship.solids, s);
      vil.ships.push({ prop: ship, x: sh.x, z: sh.z, ph: i * 2.3 + 0.7 });
    }
    this._vilDecks(pier.stairs || null);
    for (const sh of S.ships) {
      if (!sh.walk) continue;
      // gangplank (pier deck → over the gunwale) and a boarding step inside the rail
      const pl = sh.plank, len = Math.hypot(pl.xb - pl.xa, pl.yb - pl.ya);
      const gp = M.createVillageProp('gangplank', { length: len + 0.1, width: 1.15 });
      gp.group.rotation.order = 'YXZ';
      gp.group.position.set(pl.xa, pl.ya, pl.z);
      gp.group.rotation.set(Math.atan2(pl.ya - pl.yb, Math.abs(pl.xb - pl.xa)), pl.xb > pl.xa ? Math.PI / 2 : -Math.PI / 2, 0);
      statics.push(gp);
      const st = sh.step, hh = st.y - (WATER_LEVEL + 0.5);
      extra.push({ geo: new THREE.BoxGeometry(st.x1 - st.x0, hh, 1.2), mat: Mats.get('plank'), m: new THREE.Matrix4().makeTranslation((st.x0 + st.x1) / 2, st.y - hh / 2 - 0.01, st.z), cast: false });
      // mooring lines from the pier bollards to the gunwale (bow and stern quarter)
      const rope = Mats.get('rope');
      for (let q = 0; q < 2; q++) {
        const a = pier.anchors[(sh.side > 0 ? 'bollardR' : 'bollardL') + q];
        if (!a) continue;
        const lz = q === 0 ? -6.6 : 6.4;
        const ax = S.pier.x + a.x, ay = WLD_VDECK + a.y - 0.25, az = S.pier.z + a.z;
        const bx = sh.x + sh.side * (WLD_shipBeam(lz) - 0.02), by = WATER_LEVEL + WLD_shipSheer(lz) - 0.02, bz = sh.z + lz;
        let px = ax, py = ay, pz = az;
        for (let k = 1; k <= 6; k++) {
          const t = k / 6, nx = ax + (bx - ax) * t, ny = ay + (by - ay) * t - Math.sin(t * Math.PI) * 0.42, nz = az + (bz - az) * t;
          const dx = nx - px, dy = ny - py, dz = nz - pz, l = Math.hypot(dx, dy, dz);
          WLD_q2.setFromUnitVectors(WLD_v1.set(0, 1, 0), WLD_v2.set(dx / l, dy / l, dz / l));
          extra.push({ geo: new THREE.CylinderGeometry(0.03, 0.03, l + 0.03, 5, 1, true), mat: rope, cast: false,
            m: new THREE.Matrix4().compose(WLD_v3.set((px + nx) / 2, (py + ny) / 2, (pz + nz) / 2), WLD_q2, WLD_s1.set(1, 1, 1)) });
          px = nx; py = ny; pz = nz;
        }
      }
    }

    // villagers
    for (const n of V.npcs) {
      this._addSolid(n.x, n.z, 0.45);
      nSolid++;
      const m = M.createVillager(n.id);
      m.group.position.set(n.x, n.y, n.z);
      m.group.rotation.y = n.yaw;
      root.add(m.group);
      const rec = { data: n, model: m, yaw: n.yaw, state: { talk: false, hammer: 0 }, ham: 0, blows: 0, rest: 1.2, snd: null };
      if (n.id === 'smith') {
        const a = smithy.anchors.anvil, p = a ? WLD_toWorld(S.smithy, a.x, a.z) : null;
        rec.snd = { pos: p ? new THREE.Vector3(p.x, Y + a.y, p.z) : new THREE.Vector3(n.x, n.y + 1, n.z), volume: 0.85 };
        rec.impact = m.hammerImpact > 0 && m.hammerImpact < 1 ? m.hammerImpact : 0.72;
      }
      vil.npcs.push(rec);
    }

    // v5 Runen-Gelehrter (§22.13): a villager record of its own (village.npcs stays the four traders) so the shared
    // turn-to-the-player / talk animation runs; a nameplate floats above him while the player is within 30 m.
    {
      const n = V.scholar;
      this._addSolid(n.x, n.z, WLD_SCHOLAR.r);
      nSolid++;
      let m = null;
      try { m = M.createVillager('scholar'); } catch (e) { m = null; }
      // (a model fragment that cannot build the scholar yet: a plain villager stands there, never an invisible solid)
      if (!m || !m.group) { try { m = M.createVillager('inn'); } catch (e) { m = null; } }
      if (m && m.group) {
        m.group.position.set(n.x, n.y, n.z);
        m.group.rotation.y = n.yaw;
        root.add(m.group);
        if (typeof m.update !== 'function') m.update = WLD_noop;
        vil.npcs.push({ data: n, model: m, yaw: n.yaw, state: { talk: false, hammer: 0 }, ham: 0, blows: 0, rest: 1.2, snd: null });
      }
      let plate = null;
      try {
        if (typeof M.createNameplate === 'function') plate = M.createNameplate('Runen-Gelehrter', 'Eyvind Runenseher');
      } catch (e) { plate = null; }
      if (plate && plate.sprite) {
        plate.sprite.position.set(n.x, n.y + WLD_SCHOLAR.plateY, n.z);
        plate.sprite.visible = false;
        root.add(plate.sprite);
        vil.plate = plate;
        this._plateA = -1;
      }
    }

    // everything that never moves becomes one mesh per material; animated parts stay with their props
    vil.anim = this._vilMerge(statics, extra, root);
    vil.stats.solids = nSolid;

    // static blockers for raycastStatic: centre, half sizes, cos / sin of the yaw, bounding radius
    const nB = blk.length / 7, B = new Float32Array(nB * 9);
    for (let i = 0; i < nB; i++) {
      const o = i * 7, d = i * 9;
      B[d] = blk[o]; B[d + 1] = blk[o + 1]; B[d + 2] = blk[o + 2]; B[d + 3] = blk[o + 3]; B[d + 4] = blk[o + 4]; B[d + 5] = blk[o + 5];
      B[d + 6] = Math.cos(blk[o + 6]); B[d + 7] = Math.sin(blk[o + 6]);
      B[d + 8] = Math.sqrt(blk[o + 3] * blk[o + 3] + blk[o + 4] * blk[o + 4] + blk[o + 5] * blk[o + 5]);
    }
    this._blk = B; this._blkN = nB;
    vil.stats.blockers = nB;

    // trampled ground: a decal cut out of the terrain mesh (follows the beach ramp and the road outside the gate)
    const pcx = cx + 12, pcz = cz + 7, half = 64;
    const ground = new THREE.Mesh(WLD_terrainPatch(this.terrain.geometry, pcx, pcz, half, 0.03),
      new THREE.MeshLambertMaterial({ map: WLD_vilGroundTexture(S, pcx, pcz, half), transparent: true, depthWrite: false,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    ground.name = 'villageGround';
    ground.receiveShadow = true;
    ground.matrixAutoUpdate = false;
    root.add(ground);

    // treasure chests (not part of the village group: they stand all over the island)
    for (const t of this.treasures) {
      const c = M.createVillageProp('treasureChest');
      c.group.position.copy(t.pos);
      c.group.rotation.y = t._rot;
      c.group.visible = false;
      this.group.add(c.group);
      t._prop = c;
    }
  }

  // Merges everything in `props` that never moves into one mesh per material and shadow role (world space): the whole
  // static outpost then costs one draw call per material instead of one per prop and material. Children that a prop's
  // update() animates (flames, banners) stay in their prop group, which is added to `root`. `extra`: loose geometries
  // ({ geo, mat, m: Matrix4, cast }). Returns the props that still need update().
  _vilMerge(props, extra, root) {
    const buckets = new Map(), anim = [];
    const chunk = (geo, mat, start, count, mw, cast) => {
      const key = mat.uuid + (cast ? '|c' : '');
      let b = buckets.get(key);
      if (!b) { b = { mat, cast, list: [] }; buckets.set(key, b); }
      b.list.push({ geo, start, count, mw });
    };
    const takeMesh = (o) => {
      const geo = o.geometry;
      if (!geo || !geo.index || !geo.attributes.position) return false;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      const mw = o.matrixWorld.clone();
      if (geo.groups.length) {
        for (const g of geo.groups) { const m = mats[g.materialIndex] || mats[0]; if (m) chunk(geo, m, g.start, Math.min(g.count, geo.index.count - g.start), mw, o.castShadow); }
      } else chunk(geo, mats[0], 0, geo.index.count, mw, o.castShadow);
      return true;
    };
    const objs = [];
    for (const p of props) {
      const g = p.group;
      objs.length = 0;
      g.traverse((o) => { if (o !== g) objs.push(o); });
      const snap = () => objs.map((o) => { o.updateMatrix(); return o.matrix.clone(); });
      const upd = typeof p.update === 'function';
      const a = snap();
      if (upd) p.update(0.016, 3.7, WLD_NOSTATE);
      const b = snap();
      if (upd) p.update(0.016, 11.3, WLD_NOSTATE);
      const c = snap();
      const moving = new Set();
      for (let i = 0; i < objs.length; i++) {
        if (!a[i].equals(b[i]) || !b[i].equals(c[i]) || (p.flames && p.flames.indexOf(objs[i]) >= 0)) moving.add(objs[i]);
      }
      g.updateMatrixWorld(true);
      let kept = 0;
      for (const ch of g.children.slice()) {
        let dyn = false;
        ch.traverse((o) => { if (moving.has(o) || !o.visible || (o.isMesh && (!o.geometry || !o.geometry.index))) dyn = true; });
        if (dyn) { kept++; continue; }
        ch.traverse((o) => { if (o.isMesh) takeMesh(o); });
        g.remove(ch);
      }
      if (kept) { root.add(g); if (upd) anim.push(p); }
    }
    for (const e of extra) {
      const geo = e.geo;
      if (!geo.index) {                                             // (ExtrudeGeometry is not indexed)
        const n = geo.attributes.position.count, idx = new Uint16Array(n);
        for (let i = 0; i < n; i++) idx[i] = i;
        geo.setIndex(new THREE.BufferAttribute(idx, 1));
      }
      chunk(geo, e.mat, 0, geo.index.count, e.m, !!e.cast);
    }
    let tris = 0;
    buckets.forEach((b) => {
      let nv = 0, ni = 0;
      for (const ck of b.list) {
        const idx = ck.geo.index.array;
        let lo = Infinity, hi = -1;
        for (let i = ck.start, e = ck.start + ck.count; i < e; i++) { const v = idx[i]; if (v < lo) lo = v; if (v > hi) hi = v; }
        ck.lo = lo; ck.n = hi - lo + 1;
        nv += ck.n; ni += ck.count;
      }
      if (!ni) return;
      const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2);
      const index = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
      let vo = 0, io = 0;
      for (const ck of b.list) {
        const P = ck.geo.attributes.position.array, N = ck.geo.attributes.normal ? ck.geo.attributes.normal.array : null;
        const U = ck.geo.attributes.uv ? ck.geo.attributes.uv.array : null;
        const e = ck.mw.elements, ne = WLD_m3.getNormalMatrix(ck.mw).elements;
        for (let i = 0; i < ck.n; i++) {
          const s = (ck.lo + i) * 3, d = (vo + i) * 3, x = P[s], y = P[s + 1], z = P[s + 2];
          pos[d] = e[0] * x + e[4] * y + e[8] * z + e[12];
          pos[d + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
          pos[d + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
          if (N) {
            const nx = N[s], ny = N[s + 1], nz = N[s + 2];
            const ax = ne[0] * nx + ne[3] * ny + ne[6] * nz, ay = ne[1] * nx + ne[4] * ny + ne[7] * nz, az = ne[2] * nx + ne[5] * ny + ne[8] * nz;
            const l = Math.sqrt(ax * ax + ay * ay + az * az) || 1;
            nor[d] = ax / l; nor[d + 1] = ay / l; nor[d + 2] = az / l;
          } else nor[d + 1] = 1;
          if (U) { uv[(vo + i) * 2] = U[(ck.lo + i) * 2]; uv[(vo + i) * 2 + 1] = U[(ck.lo + i) * 2 + 1]; }
        }
        const idx = ck.geo.index.array;
        for (let i = 0; i < ck.count; i++) index[io++] = idx[ck.start + i] - ck.lo + vo;
        vo += ck.n;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      geo.setIndex(new THREE.BufferAttribute(index, 1));
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, b.mat);
      mesh.name = 'village:' + (b.mat.name || 'static');
      mesh.castShadow = b.cast;
      mesh.receiveShadow = b.mat.colorWrite !== false;            // (the shadow stand-ins draw nothing)
      mesh.matrixAutoUpdate = false;
      root.add(mesh);
      tris += ni / 3;
    });
    for (const e of extra) e.geo.dispose();
    this._vil.stats.meshes = buckets.size;
    this._vil.stats.tris = tris;
    return anim;
  }

  // ── life: flames, rune pulse, ships, villagers, chests ─────────────────────────────────────
  _updateVillage(dt) {
    const vil = this._vil;
    if (!vil) return;
    const as = this._altarState;
    if (as.flare > 0) as.flare = Math.max(0, as.flare - dt / WLD_ALTAR.flare);
    const cam = G.camera, t = this.clock;
    const fx = cam ? cam.position.x : this._focus.x, fz = cam ? cam.position.z : this._focus.z;
    const hx = fx - WLD_VX, hz = fz - (WLD_VZ + 31), d2 = hx * hx + hz * hz;       // hub of ring + harbour, ≈ 65 m in radius
    const vis = d2 < 156025;                                       // nearest part within ≈ 330 m
    if (vil.group.visible !== vis) vil.group.visible = vis;
    if (vis && d2 < 46225) {                                       // … within ≈ 150 m: animate
      const anim = vil.anim;
      for (let i = 0; i < anim.length; i++) anim[i].update(dt, t, WLD_NOSTATE);
      if (vil.stone) {
        vil.poll -= dt;
        if (vil.poll <= 0) {
          vil.poll = 0.4;
          const c = G.craft;
          vil.stoneState.ready = !!(c && typeof c.questsReady === 'function' && c.questsReady() > 0);
        }
        vil.stone.update(dt, t, vil.stoneState);
      }
      // v4 rune altar: glow pulse, brighter with the player close by, flare after a ritual here
      if (vil.altar && typeof vil.altar.update === 'function') {
        const a = this.village.altar, pl = G.player, pp = pl && pl.pos;
        if (pp) { const dx = pp.x - a.x, dz = pp.z - a.z; as.near = dx * dx + dz * dz < WLD_ALTAR.near2; } else as.near = false;
        vil.altar.update(dt, t, as);
      }
      // v5 rune portal: swirling sealed disc / floating runes, livelier with the player within 14 m
      if (vil.portal && typeof vil.portal.update === 'function') {
        const po = this.village.portal, pl = G.player, pp = pl && pl.pos, ps = this._portalState;
        if (pp) { const dx = pp.x - po.x, dz = pp.z - po.z; ps.near = dx * dx + dz * dz < WLD_PORTAL.near2; } else ps.near = false;
        ps.open = false;
        vil.portal.update(dt, t, ps);
      }
      // ships ride the swell: a few centimetres only, the walkable deck height stays what getHeight() says
      for (let i = 0; i < vil.ships.length; i++) {
        const s = vil.ships[i], g = s.prop.group;
        s.prop.update(dt, t);
        g.position.y = WATER_LEVEL + clamp(this.waveHeight(s.x, s.z) * 0.14, -0.03, 0.03);
        g.rotation.z = Math.sin(t * 0.83 + s.ph) * 0.011 + Math.sin(t * 0.37 + s.ph * 2) * 0.004;
        g.rotation.x = Math.sin(t * 0.61 + s.ph * 1.7) * 0.004;
      }
      const pl = G.player, pp = pl && pl.pos && !pl.dead ? pl.pos : null;
      for (let i = 0; i < vil.npcs.length; i++) {
        const n = vil.npcs[i], data = n.data, g = n.model.group;
        const cdx = fx - data.x, cdz = fz - data.z, show = cdx * cdx + cdz * cdz < 19600;       // 140 m
        if (g.visible !== show) g.visible = show;
        let near = false, talk = false, pd2 = 1e9;
        if (pp) {
          const dx = pp.x - data.x, dz = pp.z - data.z;
          pd2 = dx * dx + dz * dz;
          near = pd2 < 49 && Math.abs(pp.y - data.y) < 2.5;
          talk = near && pd2 < 9;
          if (n.ham > 0) near = false;                              // the smith finishes his blow before he looks up
          else if (near && pd2 > 0.04) n.yaw += angleDiff(n.yaw, Math.atan2(dx, dz)) * (1 - Math.exp(-5 * dt));
        }
        if (!near) n.yaw += angleDiff(n.yaw, data.yaw) * (1 - Math.exp(-3 * dt));
        g.rotation.y = n.yaw;
        const st = n.state;
        st.talk = talk;
        if (n.snd) {
          // the smith works while nobody is at his elbow: four blows, a breather, four blows …
          const home = Math.abs(angleDiff(n.yaw, data.yaw)) < 0.06;
          if (n.ham > 0) {
            const prev = n.ham;
            n.ham += dt / 1.05;
            if (prev < n.impact && n.ham >= n.impact && pd2 < 1600 && G.audio && typeof G.audio.play === 'function') G.audio.play('anvil', n.snd);
            if (n.ham >= 1) { n.ham = 0; n.blows++; n.rest = n.blows % 4 === 0 ? 2.6 : 0.12; }
          } else if (home && !(pd2 < 30)) {
            n.rest -= dt;
            if (n.rest <= 0) n.ham = 0.0001;
          }
          st.hammer = n.ham;
        }
        if (show) n.model.update(dt, st);
      }
    }
    // v5 nameplate above the Runen-Gelehrter: full within 24 m of the player, fading out to 30 m, hidden beyond
    if (vil.plate) {
      const sc = this.village.scholar, pl = G.player, pp = pl && pl.pos;
      const qx = (pp ? pp.x : fx) - sc.x, qz = (pp ? pp.z : fz) - sc.z, q = Math.sqrt(qx * qx + qz * qz);
      const near = WLD_SCHOLAR.plateNear, far = WLD_SCHOLAR.plateFar;
      let a = !vis || !(q < far) ? 0 : (q <= near ? 1 : (far - q) / (far - near));
      a = Math.round(a * 50) / 50;                                  // DOM-free, but no need to touch the material every frame
      if (a !== this._plateA) {
        this._plateA = a;
        const sp = vil.plate.sprite;
        if (sp) sp.visible = a > 0;
        if (a > 0 && typeof vil.plate.setOpacity === 'function') vil.plate.setOpacity(a);
      }
    }
    // treasure chests: shown near the camera, the lid animates for a few seconds after opening
    const T = this.treasures;
    for (let i = 0; i < T.length; i++) {
      const c = T[i], p = c._prop;
      if (!p) continue;
      const dx = fx - c.pos.x, dz = fz - c.pos.z, show = dx * dx + dz * dz < 16900;             // 130 m
      if (p.group.visible !== show) p.group.visible = show;
      if (c._anim > 0) {
        c._anim -= dt;
        p.update(c._anim > 0 ? dt : 1, t, c.opened ? WLD_OPEN : WLD_SHUT);
      }
    }
  }

  // ── queries of the outpost ─────────────────────────────────────────────────────────────────
  // Inside the safe radius, or on / near the pier and the ships (≤ 12 m from the pier rectangle).
  inSafeZone(x, z) {
    const v = this.village;
    if (!v) return false;
    const dx = x - v.x, dz = z - v.z;
    if (dx * dx + dz * dz < v.safeRadius * v.safeRadius) return true;
    const p = v.pier;
    const ex = x < p.x0 ? p.x0 - x : (x > p.x1 ? x - p.x1 : 0), ez = z < p.z0 ? p.z0 - z : (z > p.z1 ? z - p.z1 : 0);
    return ex * ex + ez * ez <= 144;
  }

  // Nearest hit of the ray (origin, normalised direction) against the outpost's solid boxes (house walls and roofs,
  // ring wall, gate towers, ship hulls and masts) within maxDist → distance, else Infinity. Boxes the origin is
  // inside of are ignored. No allocation.
  raycastStatic(ox, oy, oz, dx, dy, dz, maxDist) {
    const n = this._blkN;
    if (!n || !(maxDist > 0)) return Infinity;
    const qx = ox - WLD_VX, qz = oz - (WLD_VZ + 31), reach = 72 + maxDist;
    if (qx * qx + qz * qz > reach * reach) return Infinity;
    const B = this._blk;
    let best = maxDist, hit = false;
    for (let i = 0, o = 0; i < n; i++, o += 9) {
      const rx = B[o] - ox, ry = B[o + 1] - oy, rz = B[o + 2] - oz, rad = B[o + 8];
      const tc = rx * dx + ry * dy + rz * dz;                      // closest approach to the box centre
      if (tc < -rad || tc > best + rad) continue;
      if (rx * rx + ry * ry + rz * rz - tc * tc > rad * rad) continue;
      const c = B[o + 6], s = B[o + 7];
      const lx = -(rx * c - rz * s), lz = -(rx * s + rz * c);      // origin and direction in the box frame
      const ldx = dx * c - dz * s, ldz = dx * s + dz * c;
      let t0 = -1e9, t1 = 1e9, h = B[o + 3];
      if (ldx > 1e-9 || ldx < -1e-9) {
        const inv = 1 / ldx, a = (-h - lx) * inv, b = (h - lx) * inv;
        if (a < b) { t0 = a; t1 = b; } else { t0 = b; t1 = a; }
      } else if (lx < -h || lx > h) continue;
      h = B[o + 4];
      if (dy > 1e-9 || dy < -1e-9) {
        const inv = 1 / dy, a = (-h + ry) * inv, b = (h + ry) * inv;
        if (a < b) { if (a > t0) t0 = a; if (b < t1) t1 = b; } else { if (b > t0) t0 = b; if (a < t1) t1 = a; }
      } else if (-ry < -h || -ry > h) continue;
      h = B[o + 5];
      if (ldz > 1e-9 || ldz < -1e-9) {
        const inv = 1 / ldz, a = (-h - lz) * inv, b = (h - lz) * inv;
        if (a < b) { if (a > t0) t0 = a; if (b < t1) t1 = b; } else { if (b > t0) t0 = b; if (a < t1) t1 = a; }
      } else if (lz < -h || lz > h) continue;
      if (t0 > t1 || t0 < 0 || t0 >= best) continue;
      best = t0; hit = true;
    }
    return hit ? best : Infinity;
  }

  // ── interactions of the outpost ────────────────────────────────────────────────────────────
  _talkNpc(n) {
    if (!n) return false;
    const ui = G.ui;
    let fn = null;
    if (ui) fn = n.id === 'inn' ? ui.openTavern : (n.id === 'captain' ? ui.openCaptain : ui.openTrader);
    if (typeof fn === 'function') {
      if (n.id === 'smith' || n.id === 'stable') fn.call(ui, n.id); else fn.call(ui);
      return true;
    }
    this._notify(n.name + ': „' + WLD_NPC_LINES[n.id] + '“', 'info');
    return false;
  }

  _useQuestStone() {
    const c = G.craft, ui = G.ui;
    if (c && typeof c.claimQuests === 'function') c.claimQuests();
    if (ui && typeof ui.openQuests === 'function') { ui.openQuests(); return true; }
    this._notify('Die Runen des Queststeins glimmen, doch sie schweigen noch.', 'info');
    return false;
  }

  // v4 (§21.5): the village rune altar opens the Seelen-Ritual dialog
  _useAltar() {
    const a = this.village && this.village.altar, ui = G.ui;
    if (!a) return false;
    if (ui && typeof ui.openRitual === 'function') { ui.openRitual({ x: a.x, y: a.y, z: a.z, kind: 'village' }); return true; }
    this._notify('Die Runen des Altars glimmen, doch das Ritual ruht noch.', 'info');
    return false;
  }

  // v5 (§22.13): the Runen-Gelehrter opens his dialog on the „Umskillen“ tab
  _useScholar() {
    const ui = G.ui;
    if (ui && typeof ui.openScholar === 'function') { ui.openScholar('respec'); return true; }
    this._notify('Eyvind Runenseher: „Die Runen sprechen zu jenen, die zuhören. Komm wieder, wenn sie zu dir sprechen.“', 'info');
    return false;
  }

  // v5 (§22.13): the sealed rune portal opens the scholar dialog on the dungeon tab and hums
  _usePortal() {
    const ui = G.ui;
    this._sound('portal_hum', this._portalPos);
    if (ui && typeof ui.openScholar === 'function') { ui.openScholar('dungeons'); return true; }
    this._notify('Das Runenportal ist versiegelt – Portal-Schlüssel wird geschmiedet.', 'info');
    return false;
  }

  // 'ritualDone' { creature, elem, x, z }: a ritual at (within 3 m of) the village altar makes it flare up for 3 s
  _ritualFlare(p) {
    const a = this.village && this.village.altar;
    if (!a || !p || typeof p !== 'object') return;
    const x = Number.isFinite(p.x) ? p.x : (p.creature && p.creature.pos ? p.creature.pos.x : NaN);
    const z = Number.isFinite(p.z) ? p.z : (p.creature && p.creature.pos ? p.creature.pos.z : NaN);
    if (!Number.isFinite(x) || !Number.isFinite(z)) return;
    const dx = x - a.x, dz = z - a.z;
    if (dx * dx + dz * dz <= 9) this._altarState.flare = 1;
  }

  // v5 (§22.13), slow world tick (every 0.5 s): an opened chest closes again (refilled) two days after it was opened;
  // an unopened chest raises its rune guards (50-creatures spawnGuards) once when the player comes within 30 m.
  _tickTreasures() {
    const T = this.treasures;
    if (!T.length) return;
    const pl = G.player, pp = pl && pl.pos && !pl.dead ? pl.pos : null;
    const CR = G.creatures, started = !G.state || G.state.started;
    const guards = this.chestGuards && started && pp && CR && typeof CR.spawnGuards === 'function';
    for (let i = 0; i < T.length; i++) {
      const c = T[i];
      if (c.opened) {
        if (!(c.openedDay >= 0)) c.openedDay = this.day;           // opened from outside (tests): count from today
        if (this.day >= c.openedDay + WLD_CHEST_REFILL) {
          c.opened = false;
          c._guarded = false;
          c._anim = 4.5;                                             // the lid swings shut (animated in _updateVillage)
        }
        continue;
      }
      if (!guards || c._guarded) continue;
      const dx = pp.x - c.pos.x, dz = pp.z - c.pos.z;
      if (dx * dx + dz * dz > WLD_CHEST_GUARD_R2) continue;
      c._guarded = true;
      // final fix: the guards of the last fill still stand there → no second pack (they used to pile up with each refill)
      if (this._chestGuardsAlive(c, Infinity) > 0) continue;
      const craft = G.craft, lvl = craft && Number.isFinite(craft.level) ? craft.level : 1;
      let got = null;
      try {
        got = CR.spawnGuards(c.pos.x, c.pos.z, { kind: lvl < 6 || i % 2 === 0 ? 'wolves' : 'bear', n: lvl >= 20 ? 3 : 2, level: clamp(lvl, 2, 40) });
      } catch (e) { got = null; }
      c._guards = Array.isArray(got) ? got.slice() : null;
      if (Array.isArray(got) && got.length) this._notify('Runenwächter erheben sich, um die Truhe zu schützen!', 'warn');
    }
  }

  // (v5 helper; since v6 the chest always opens and overflow goes into a loot bag — kept for tools / tests.)
  // Would all non-currency entries of `loot` ([{id, count}]) fit into the player's bag together? (Money goes to the purse.)
  _lootFits(loot) {
    const slots = G.inv && G.inv.slots;
    if (!Array.isArray(slots)) return true;
    let free = 0;
    for (let i = 0; i < slots.length; i++) if (!slots[i]) free++;
    for (let i = 0; i < loot.length; i++) {
      const def = ITEMS[loot[i].id];
      if (!def || def.type === 'currency') continue;
      const stack = Math.max(1, def.stack || 1);
      let rest = loot[i].count;
      for (let k = 0; k < slots.length && rest > 0; k++) {
        const sl = slots[k];
        if (sl && sl.id === loot[i].id) rest -= Math.max(0, stack - sl.count);
      }
      if (rest > 0) free -= Math.ceil(rest / stack);
    }
    return free >= 0;
  }

  // final fix: living, conscious, still wild guards of chest c within `r` m of it (Infinity = anywhere); prunes the list
  _chestGuardsAlive(c, r) {
    const L = c && c._guards;
    if (!Array.isArray(L) || !L.length) return 0;
    const list = G.creatures && Array.isArray(G.creatures.list) ? G.creatures.list : null;
    let n = 0;
    for (let i = L.length - 1; i >= 0; i--) {
      const g = L[i];
      // (removed from the world — despawn, load — counts as gone even if the object still reads alive)
      if (!g || g.alive === false || g.state === 'dead' || g.tamed || !g.pos || (list && list.indexOf(g) < 0)) { L.splice(i, 1); continue; }
      if (g.state === 'unconscious') continue;
      const dx = g.pos.x - c.pos.x, dz = g.pos.z - c.pos.z;
      if (dx * dx + dz * dz <= r * r) n++;
    }
    return n;
  }

  _openTreasure(c) {
    if (!c || c.opened || !G.inv) return false;
    // final fix: „bewachte“ chests — while its rune guards stand within 30 m, the chest stays shut
    if (this._chestGuardsAlive(c, WLD_CHEST_LOCK_R) > 0) {
      this._notify('Die Runenwächter lassen dich nicht an die Truhe!', 'warn');
      this._sound('error');
      return false;
    }
    const r = Math.random, loot = this._tmpDrops;
    loot.length = 0;
    this._push(loot, 'hacksilver', 25 + Math.floor(r() * 46));
    if (r() < 0.4) this._push(loot, 'iron_ingot', 2 + Math.floor(r() * 3));
    if (r() < 0.32) this._push(loot, 'wolf_pelt', r() < 0.35 ? 2 : 1);
    if (r() < 0.12) this._push(loot, 'bear_pelt', 1);
    const mead = r();
    if (mead < 0.2) this._push(loot, 'heal_mead', r() < 0.4 ? 2 : 1);
    else if (mead < 0.3) this._push(loot, 'berserker_mead', 1);
    if (r() < 0.08) this._push(loot, 'gold_coin', 1);
    // v5 (§22.13): rune magic loot — a rank tome, a socket rune, Mana-Met (each roll always taken, the item only if known)
    if (r() < 0.25 && ITEMS.rune_tome) this._push(loot, 'rune_tome', 1);
    if (r() < 0.20) { const id = WLD_SOCKET_RUNES[Math.min(2, Math.floor(r() * 3))]; if (ITEMS[id]) this._push(loot, id, 1); }
    if (r() < 0.15 && ITEMS.mana_mead) this._push(loot, 'mana_mead', 1);
    // v6 (§23.12): a raw gem (30 %), rarely a legendary piece (4 %) — rolls always taken, the item only if core knows it
    if (r() < 0.30) { const ids = WLD_gemIds(), id = ids[Math.min(ids.length - 1, Math.floor(r() * ids.length))]; if (ITEMS[id]) this._push(loot, id, 1); }
    if (r() < 0.04) { const ids = WLD_legendary(), id = ids[Math.min(ids.length - 1, Math.floor(r() * ids.length))]; if (ITEMS[id]) this._push(loot, id, 1); }
    // v6: the chest always opens; whatever does not fit the bag goes into a loot bag at the chest front
    c.opened = true;
    c.openedDay = this.day;
    c._anim = 4.5;
    let text = '', rest = null;
    for (let i = 0; i < loot.length; i++) {
      const id = loot[i].id, n = loot[i].count;
      let took = 0, name = '';
      if (ITEMS[id]) { took = n - G.inv.add(id, n); name = itemName(id); }
      else if (id === 'hacksilver' && G.craft && typeof G.craft.addSilver === 'function') { G.craft.addSilver(n, { silent: true }); took = n; name = 'Hacksilber'; }
      if (took > 0) text += (text ? ', ' : '') + '+' + took + ' ' + name;
      if (took < n && ITEMS[id]) (rest || (rest = [])).push({ id, count: n - took });
    }
    this._sound('chest', c.pos);
    this._notify(text || 'Die Truhe ist leer – nur Staub und alte Runen.', 'item');
    if (rest) {
      const fx = Math.sin(c._rot || 0), fz = Math.cos(c._rot || 0);
      this.dropBag(c.pos.x + fx * 0.95, c.pos.y, c.pos.z + fz * 0.95, rest);
      this._notify('Dein Gepäck ist voll – der Rest liegt im Beutebeutel neben der Truhe.', 'warn');
    }
    if (G.craft && G.craft.addXP) G.craft.addXP(20);
    if (G.ui && G.ui.floatText) { WLD_v3.copy(c.pos); WLD_v3.y += 1.5; G.ui.floatText(WLD_v3, '+20 EP', '#ffd27a'); }
    return true;
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // v6 (CONTRACT §23.12): loot bags — world entities (16-slot Inventory each), max 48, gone after 3 days
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // Drops slot objects (instance data kept; currency skipped) at (x, y, z). A bag within 2.5 m with room for everything takes
  // them; else new bag(s) (more than 16 stacks → several bags 0.7 m apart). y: ground (pier / deck / foundation aware; the
  // given y lets a bag rest on a building floor); over water the bag floats at the sea surface. → the last bag | null
  // (null only for invalid input: bad position, no valid item).
  dropBag(x, y, z, items, opts) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
    if (items && !Array.isArray(items) && typeof items === 'object' && typeof items.id === 'string') items = [items];
    if (!Array.isArray(items)) return null;
    const list = [];
    for (let i = 0; i < items.length; i++) {
      const s = items[i];
      if (!s || typeof s.id !== 'string') continue;
      const def = ITEMS[s.id];
      if (!def || def.type === 'currency') continue;
      const n = Math.floor(s.count);
      if (!(n > 0)) continue;
      list.push(n === s.count ? s : WLD_slotCopy(s, n));
    }
    if (!list.length) return null;
    // ground
    let gy = this.getHeight(x, z);
    const B = G.building;
    if (B && typeof B.getFloorHeight === 'function') {
      let f = -Infinity;
      try { f = B.getFloorHeight(x, z, Number.isFinite(y) ? y + 0.3 : gy + 0.3); } catch (e) { f = -Infinity; }
      if (f > gy) gy = f;
    }
    const float = gy < WATER_LEVEL - 0.15;
    if (float) gy = WATER_LEVEL;
    // merge into a nearby bag that can take everything
    let best = null, bd = WLD_BAG.merge2;
    for (let i = 0; i < this.bags.length; i++) {
      const b = this.bags[i], dx = b.x - x, dz = b.z - z, d2 = dx * dx + dz * dz;
      if (d2 > bd || Math.abs(b.y - gy) > 2.5 || !this._bagFits(b.inv, list)) continue;
      best = b; bd = d2;
    }
    if (best) {
      for (let i = 0; i < list.length; i++) WLD_invAdd(best.inv, list[i], list[i].count);
      best.day = this.day;                               // fresh loot: the 3-day clock starts again
      best._dirty = true;
      if (G.events) G.events.emit('bagsChanged', best);
      return best;
    }
    // new bag(s)
    this._bagEvictFloor = this._bagSeq;                  // bags of this drop are never evicted by it
    let bag = null, idx = 0, rest = list[0].count;
    for (let k = 0; idx < list.length && k < WLD_BAG.max; k++) {
      let bx = x, bz = z;
      if (k > 0) {                                       // golden-angle spiral, ≈ 0.7 m between neighbours
        const a = k * 2.39996, r = WLD_BAG.spread * Math.sqrt(k);
        bx = x + Math.cos(a) * r; bz = z + Math.sin(a) * r;
      }
      let by = gy, bfl = float;
      if (k > 0) {
        const h = this.getHeight(bx, bz);
        if (h < WATER_LEVEL - 0.15) { bfl = true; by = WATER_LEVEL; }
        else if (float || (h >= gy - 0.6 && h <= gy + 0.6)) { bfl = false; by = h; }
        // else: beside a floor edge / step → keep the first bag's level
      }
      bag = this._newBag(bx, by, bz, bfl);
      while (idx < list.length) {
        const s = list[idx];
        const left = WLD_invAdd(bag.inv, s, rest);
        if (left > 0) {
          if (left === rest && bag.inv.isEmpty()) { idx++; rest = idx < list.length ? list[idx].count : 0; continue; }   // unplaceable
          rest = left;
          break;
        }
        idx++;
        rest = idx < list.length ? list[idx].count : 0;
      }
      if (bag.inv.isEmpty()) { this._removeBag(bag, true); bag = null; }
    }
    this._bagEvictFloor = Infinity;
    if (G.events) G.events.emit('bagsChanged', bag);
    return bag || best;
  }

  // Can `inv` take every slot of `list` at once? (plain stacks top up plain stacks of the same id; instance pieces need slots)
  _bagFits(inv, list) {
    if (!inv || !Array.isArray(inv.slots)) return false;
    const slots = inv.slots;
    let free = 0;
    for (let i = 0; i < slots.length; i++) if (!slots[i]) free++;
    const plain = new Map();
    let need = 0;
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      if (WLD_hasInst(s)) need += s.count;
      else plain.set(s.id, (plain.get(s.id) || 0) + s.count);
    }
    plain.forEach((count, id) => {
      const def = ITEMS[id], stack = Math.max(1, (def && def.stack) || 1);
      let rest = count;
      for (let k = 0; k < slots.length && rest > 0; k++) {
        const sl = slots[k];
        if (sl && sl.id === id && !WLD_hasInst(sl)) rest -= Math.max(0, stack - sl.count);
      }
      if (rest > 0) need += Math.ceil(rest / stack);
    });
    return need <= free;
  }

  _newBag(x, y, z, float) {
    if (this.bags.length >= WLD_BAG.max) {               // full: the oldest bag crumbles
      // v6 final fix: oldest by day (a merge refreshes a bag's day), ties → lowest id; never the bag open in the
      // bag modal, never one created by the drop that asks for room
      const ub = G.ui && G.ui.modal === 'bag' ? G.ui.bag : null;
      let old = null;
      for (let i = 0; i < this.bags.length; i++) {
        const b = this.bags[i];
        if (b === ub || b.id > this._bagEvictFloor) continue;
        if (!old || b.day < old.day || (b.day === old.day && b.id < old.id)) old = b;
      }
      if (old) {
        this._removeBag(old, true);
        this._notify('Ein alter Beutebeutel ist zerfallen.', 'warn');
      }
    }
    const inv = new Inventory(WLD_BAG.slots);
    const id = ++this._bagSeq;
    const bag = { id, x, y, z, day: this.day, inv, model: null, float: !!float, _dirty: true, _glow: '', _ph: hash2(id, 17, 5) * WLD_TAU };
    this._bagByInv.set(inv, bag);
    this.bags.push(bag);
    return bag;
  }

  // Removes a bag (model back to the pool). `silent`: no 'bagsChanged' (the caller emits once).
  _removeBag(bag, silent) {
    const i = this.bags.indexOf(bag);
    if (i < 0) return false;
    this.bags.splice(i, 1);
    this._bagByInv.delete(bag.inv);
    if (bag.model) {
      if (bag.model.group) bag.model.group.visible = false;
      this._bagPool.push(bag.model);
      bag.model = null;
    }
    if (this._interBag === bag) this._interBag = null;
    if (!silent && G.events) G.events.emit('bagsChanged', null);
    return true;
  }

  // A bag model from the pool / Models.createLootBag() (fallback: a plain leather sack of this module).
  _bagModel() {
    let m = this._bagPool.pop() || null;
    if (!m) {
      if (typeof Models !== 'undefined' && Models && typeof Models.createLootBag === 'function') {
        try { m = Models.createLootBag(); } catch (e) { m = null; }
      }
      if (!m || !m.group) m = this._bagFallback();
      if (this.group) this.group.add(m.group);
    }
    m.group.visible = false;
    return m;
  }

  _bagFallback() {
    if (!this._bagGeo) {
      const b = new WLD_GeoBuilder(), hide = WLD_col(0x6b4a2c), dark = WLD_col(0x3e2a19), rope = WLD_col(0xb59a68);
      const sack = new THREE.SphereGeometry(0.2, 9, 7);
      sack.scale(1, 0.95, 0.9);
      b.add(sack, WLD_mat(0, 0.19, 0), hide, (x, y, z, c) => { if (y < -0.12) c.copy(dark); });
      b.add(new THREE.CylinderGeometry(0.06, 0.1, 0.12, 8, 1, true), WLD_mat(0, 0.39, 0), hide);
      b.add(new THREE.TorusGeometry(0.075, 0.018, 4, 10), WLD_mat(0, 0.37, 0, Math.PI / 2), rope);
      b.add(new THREE.ConeGeometry(0.09, 0.08, 7, 1, true), WLD_mat(0, 0.48, 0, Math.PI), hide);
      this._bagGeo = b.build();
      this._bagMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    }
    const group = new THREE.Group();
    group.name = 'lootBag';
    const mesh = new THREE.Mesh(this._bagGeo, this._bagMat);
    mesh.castShadow = false; mesh.receiveShadow = true;
    group.add(mesh);
    return { group, setGlow: WLD_noop, update: WLD_noop };
  }

  // Shader warm-up (§21.15): one bag model drawn at a tiny scale for the first frames, then parked in the pool.
  _warmBag() {
    if (!this.group || this._bagWarm) return;
    const m = this._bagModel();
    const culled = [];
    m.group.traverse((o) => { if (o.frustumCulled) { o.frustumCulled = false; culled.push(o); } });
    m._wldCulled = culled;
    if (typeof m.setGlow === 'function') { try { m.setGlow(WLD_RARITY_COL.rare); } catch (e) { /* model without glow */ } }
    const sp = this.spawnPoint;
    m.group.position.set(sp.x, sp.y - 3, sp.z);
    m.group.scale.setScalar(0.001);
    m.group.visible = true;
    this._bagWarm = m;
  }

  _coolBag() {
    const m = this._bagWarm;
    if (!m) return;
    this._bagWarm = null;
    const culled = m._wldCulled || [];
    for (let i = 0; i < culled.length; i++) culled[i].frustumCulled = true;
    m._wldCulled = null;
    m.group.scale.setScalar(1);
    m.group.visible = false;
    this._bagPool.push(m);
  }

  // Best rarity inside → glow colour (GEAR.RARITY_COLOR), set only on change.
  _bagGlow(bag) {
    bag._dirty = false;
    const slots = bag.inv.slots;
    let rank = -1, r = 'common';
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i];
      if (!s) continue;
      const rr = WLD_rarity(s.id), k = WLD_RARITY_RANK[rr] != null ? WLD_RARITY_RANK[rr] : 0;
      if (k > rank) { rank = k; r = rr; }
    }
    const col = WLD_rarityColor(r);
    if (col !== bag._glow) {
      bag._glow = col;
      const m = bag.model;
      if (m && typeof m.setGlow === 'function') { try { m.setGlow(col); } catch (e) { /* ignore */ } }
    }
  }

  // Per frame: models for live bags, visible within 90 m, bob (water: on the swell), model.update within 150 m only.
  _updateBags(dt) {
    const bags = this.bags;
    if (!bags.length || !this.group) return;
    const pl = G.player, cam = G.camera;
    const fp = pl && pl.pos ? pl.pos : (cam ? cam.position : this.spawnPoint);
    const st = this._bagState, w = WLD_TAU / WLD_BAG.bobT, A = WLD_BAG.bob;
    for (let i = 0; i < bags.length; i++) {
      const b = bags[i];
      const dx = b.x - fp.x, dz = b.z - fp.z, d2 = dx * dx + dz * dz;
      if (!b.model) {
        if (d2 > WLD_BAG.upd2) continue;
        b.model = this._bagModel();
        b._glow = ''; b._dirty = true;
      }
      const g = b.model.group, vis = d2 < WLD_BAG.show2;
      if (g.visible !== vis) g.visible = vis;
      if (d2 > WLD_BAG.upd2) continue;
      if (b._dirty) this._bagGlow(b);
      if (!vis) continue;
      const bob = Math.sin(this.clock * w + b._ph);
      const y = b.float ? this.waveHeight(b.x, b.z) - 0.1 + A * bob : b.y + A * 0.5 * (1 + bob);
      g.position.set(b.x, y, b.z);
      g.rotation.set(b.float ? 0.12 * Math.sin(this.clock * 0.9 + b._ph) : 0, b._ph, 0);
      const m = b.model;
      if (typeof m.update === 'function') {
        st.near = d2 < WLD_BAG.near2;
        try { m.update(dt, this.clock, st); } catch (e) { m.update = WLD_noop; }
      }
    }
  }

  // Slow tick (0.5 s): bags older than 3 days crumble (silently); emptied bags go unless the bag modal shows them.
  _tickBags() {
    const bags = this.bags;
    if (!bags.length) return;
    const ui = G.ui;
    let changed = false;
    for (let i = bags.length - 1; i >= 0; i--) {
      const b = bags[i];
      if (this.day >= b.day + WLD_BAG.days || (b.inv.isEmpty() && !(ui && ui.bag === b))) {
        this._removeBag(b, true);
        changed = true;
      }
    }
    if (changed && G.events) G.events.emit('bagsChanged', null);
  }

  // [E] picks everything up, [Shift+E] opens the bag modal (90-ui openBag).
  _useBag(bag) {
    if (!bag || this.bags.indexOf(bag) < 0 || !G.inv) return false;
    const inp = G.input;
    const shift = !!inp && typeof inp.down === 'function' && (inp.down('ShiftLeft') || inp.down('ShiftRight'));
    if (shift && G.ui && typeof G.ui.openBag === 'function') { G.ui.openBag(bag); return true; }
    return this.pickUpBag(bag);
  }

  // Moves every stack of the bag into the player's inventory (instance data kept) → true if anything moved.
  pickUpBag(bag) {
    if (!bag || !bag.inv || !G.inv) return false;
    const inv = bag.inv, keys = [], counts = [], names = [];
    let left = false;
    for (let i = 0; i < inv.size; i++) {
      const s = inv.slots[i];
      if (!s) continue;
      const id = s.id, up = s.up | 0, cnt = s.count;
      const moved = inv.transferTo(G.inv, i);
      if (moved > 0) {
        const key = id + ':' + up, k = keys.indexOf(key);
        if (k >= 0) counts[k] += moved;
        else { keys.push(key); counts.push(moved); names.push(itemName(id) + (up > 0 ? ' +' + up : '')); }
      }
      if (moved < cnt) left = true;
    }
    if (keys.length) {
      let text = '';
      for (let k = 0; k < keys.length; k++) text += (k ? ', ' : '') + (counts[k] > 1 ? counts[k] + '× ' : '') + names[k];
      this._sound('pickup', WLD_v3.set(bag.x, bag.y, bag.z));
      this._notify('Aufgehoben: ' + text, 'item');
    }
    if (left) {
      this._notify('Nicht alles passt ins Gepäck – der Rest bleibt im Beutel.', 'warn');
      if (!keys.length) this._sound('error');
    }
    bag._dirty = true;
    if (inv.isEmpty() && !(G.ui && G.ui.bag === bag)) this._removeBag(bag);
    return keys.length > 0;
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // save / load
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  serialize() {
    const runes = [];
    for (let i = 0; i < this.runestones.length; i++) if (this.runestones[i].read) runes.push(this.runestones[i].id);
    const dead = [], fruit = [];
    for (let i = 0; i < this._dead.length; i++) {
      const n = this._dead[i];
      if (!n.alive) dead.push(n.id, Math.max(0, Math.round(n.respawnAt - this.clock)));
      else if (!n.fruit) fruit.push(n.id, Math.max(0, Math.round(n.fruitAt - this.clock)));
    }
    const treasures = [], treasureDay = [];
    for (let i = 0; i < this.treasures.length; i++) {
      const c = this.treasures[i];
      if (!c.opened) continue;
      treasures.push(c.id);
      treasureDay.push(c.id, c.openedDay >= 0 ? c.openedDay : this.day);    // v5: refill bookkeeping
    }
    // v6 (§23.12): loot bags (≤ 48, oldest first; empty ones are not saved)
    const bags = [];
    for (let i = 0; i < this.bags.length && bags.length < WLD_BAG.max; i++) {
      const b = this.bags[i];
      if (!b.inv || b.inv.isEmpty()) continue;
      bags.push({ x: Math.round(b.x * 100) / 100, y: Math.round(b.y * 100) / 100, z: Math.round(b.z * 100) / 100, day: b.day, inv: b.inv.serialize() });
    }
    return { time: this.time, day: this.day, runes, dead, fruit, treasures, treasureDay, bags };
  }

  // v6: clears every bag (models back to the pool), then restores the saved ones (missing / bad entries → none).
  _restoreBags(list) {
    while (this.bags.length) this._removeBag(this.bags[this.bags.length - 1], true);
    if (!Array.isArray(list)) return;
    for (let i = 0; i < list.length && this.bags.length < WLD_BAG.max; i++) {
      const e = list[i];
      if (!e || typeof e !== 'object' || !Number.isFinite(e.x) || !Number.isFinite(e.z) || !Array.isArray(e.inv)) continue;
      // bags never hold currency (a stray entry would be paid into the wallet before the craft section loads)
      const data = [];
      for (let k = 0; k < e.inv.length && k < WLD_BAG.slots; k++) {
        const s = e.inv[k];
        const id = s && (Array.isArray(s) ? s[0] : s.id);
        const def = typeof id === 'string' ? ITEMS[id] : null;
        data.push(def && def.type !== 'currency' ? s : null);
      }
      let gy = this.getHeight(e.x, e.z);
      const float = gy < WATER_LEVEL - 0.15 && !(Number.isFinite(e.y) && e.y > WATER_LEVEL + 0.3);
      const y = float ? WATER_LEVEL : (Number.isFinite(e.y) ? e.y : gy);
      const bag = this._newBag(e.x, y, e.z, float);
      try { bag.inv.deserialize(data); } catch (err) { /* tolerate a broken entry */ }
      bag.day = Number.isFinite(e.day) ? Math.min(this.day, Math.max(0, Math.floor(e.day))) : this.day;
      if (bag.inv.isEmpty()) this._removeBag(bag, true);
    }
  }

  deserialize(d) {
    // clear dynamic state first (buried ground cover is re-derived from the buildings: at once when the building
    // system reports its restored pieces, at the latest in the next update)
    for (let i = 0; i < this._covered.length; i++) this._covered[i]._covered = false;
    this._covered.length = 0;
    this._coverDirty = true;
    for (let i = this._dead.length - 1; i >= 0; i--) {
      const n = this._dead[i];
      n._inDead = false;
      if (this.ready) this._respawn(n); else { n.alive = true; n.hp = n.maxHp; n.fruit = true; n.respawnAt = 0; }
    }
    this._dead.length = 0;
    this._shakes.length = 0;
    for (let i = 0; i < this._falls.length; i++) { this._falls[i].active = false; this._falls[i].mesh.visible = false; }
    for (let i = 0; i < this.runestones.length; i++) this.runestones[i].read = false;
    for (let i = 0; i < this.treasures.length; i++) { const c = this.treasures[i]; c.opened = false; c.openedDay = -1; c._guarded = false; }
    this._altarState.flare = 0;
    this._plateA = -1;
    for (let i = 0; i < this.nodes.length; i++) { const n = this.nodes[i]; if (n.hp !== n.maxHp) { n.hp = n.maxHp; n._acc = 0; n._acc2 = 0; } }
    this.time = 0.30; this.day = 1;
    if (d && typeof d === 'object') {
      if (Number.isFinite(d.time)) this.time = d.time >= 0 && d.time < 1 ? d.time : ((d.time % 1) + 1) % 1;
      if (Number.isFinite(d.day)) this.day = Math.max(1, Math.floor(d.day));
      if (Array.isArray(d.runes)) {
        for (let i = 0; i < d.runes.length; i++) { const rs = this.runestones[d.runes[i]]; if (rs) rs.read = true; }
      }
      if (Array.isArray(d.treasures)) {
        for (let i = 0; i < d.treasures.length; i++) {
          for (let k = 0; k < this.treasures.length; k++) if (this.treasures[k].id === d.treasures[i]) { this.treasures[k].opened = true; this.treasures[k].openedDay = this.day; }
        }
      }
      // v5: day each chest was opened (flat id, day pairs); a missing / bad day keeps the current day (refill in 2 days)
      if (Array.isArray(d.treasureDay)) {
        for (let i = 0; i + 1 < d.treasureDay.length; i += 2) {
          const day = d.treasureDay[i + 1];
          if (!Number.isFinite(day)) continue;
          for (let k = 0; k < this.treasures.length; k++) {
            const c = this.treasures[k];
            if (c.id === d.treasureDay[i] && c.opened) c.openedDay = Math.min(this.day, Math.max(0, Math.floor(day)));
          }
        }
      }
      if (this.ready && Array.isArray(d.dead)) {
        for (let i = 0; i + 1 < d.dead.length; i += 2) {
          const n = this.nodes[d.dead[i]];
          if (!n || !n.alive) continue;
          const left = Number.isFinite(d.dead[i + 1]) ? Math.max(0, d.dead[i + 1]) : 0;
          if (n.solid) { this._kill(n, n.pos.x, n.pos.z, false); }
          else this._deplete(n);
          n.respawnAt = this.clock + left;
        }
      }
      if (this.ready && Array.isArray(d.fruit)) {
        for (let i = 0; i + 1 < d.fruit.length; i += 2) {
          const n = this.nodes[d.fruit[i]];
          if (!n || !n.alive || n.type !== 'apple_tree' || !n.fruit) continue;
          this._deplete(n);
          n.fruitAt = this.clock + (Number.isFinite(d.fruit[i + 1]) ? Math.max(0, d.fruit[i + 1]) : 0);
        }
      }
    }
    // v6: loot bags (cleared first; a save without `bags` has none)
    this._restoreBags(d && typeof d === 'object' ? d.bags : null);
    if (G.events) G.events.emit('bagsChanged', null);
    // chest lids follow the restored state at once (no opening animation after a load)
    for (let i = 0; i < this.treasures.length; i++) {
      const c = this.treasures[i];
      c._anim = 0;
      if (c._prop) c._prop.update(1, this.clock, c.opened ? WLD_OPEN : WLD_SHUT);
    }
    if (this.ready) this._updateSky(0);
  }
}
