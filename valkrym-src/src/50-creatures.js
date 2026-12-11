// VALKRYM — 50-creatures.js
// Creature (one animal: stats, steering, riding) and MountAndTamingSystem (population, AI state machines per
// temperament, torpor taming, companions, mounts + abilities, overhead bars, loot, respawn, save/load).
// TAG for private top-level helpers: CRT_

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Tuning tables
// ─────────────────────────────────────────────────────────────────────────────────────────────
const CRT_NEAR = 160;                   // beyond: AI at ~5 Hz, no animation
const CRT_HIDE = 260;                   // beyond: hidden
const CRT_BAR_RANGE = 35;               // overhead bars only within this distance
const CRT_BAR_POOL = 14;                // max. simultaneously visible bar sets (v6: 10 → 14, §23.14.1)
const CRT_PLATE_R = 30;                 // v6 (§23.14.8): wild, awake, unhurt animals wear a plain nameplate within this range …
const CRT_PLATE_FADE = 26;              // … fading out from here …
const CRT_PLATE_MIN = 4;                // … and only beyond this distance from the player
const CRT_PLAYER_R = 0.45;
const CRT_MAX_SLOPE = 1.25;             // gradient creatures refuse to climb
const CRT_BOUND = WORLD_SIZE / 2 - 12;
const CRT_MAX_LEVEL = 40;
// v6 (§23.14.3): `mode` is movement only; behaviour lives in the orthogonal `stance` (STANCES.ORDER). 'aggressive' as a
// mode is a legacy alias (= mode follow + stance aggressive) accepted by setMode / spawn / restore.
const CRT_MODES = ['follow', 'stay'];
const CRT_MODE_LABEL = { follow: 'Folgen', stay: 'Bleiben' };
const CRT_STANCE_ORDER = ['aggressive', 'neutral', 'passive'];
const CRT_STANCE_FB = {                 // (STANCES of core is read first; this is the fallback while it is missing)
  aggressive: { name: 'Aggressiv', sub: 'Angreifen', color: '#e2574a' },
  neutral: { name: 'Neutral', sub: 'Beschützen', color: '#e8c547' },
  passive: { name: 'Passiv', sub: 'Zurückhalten', color: '#7ecb6b' }
};
const CRT_COMMAND_R = 40;               // m: commandStance reaches companions this close (+ the summoned elemental + the mount)
const CRT_ACTIVE_R = 60;                // m: activeCompanion() candidates
const CRT_TEMPER_COLOR = { aggressive: '#e2574a', neutral: '#e8c547', skittish: '#7ecb6b' };   // nameplate symbol
const CRT_SPAWN_RULE_TRIES = 40;        // §23.14.2 (final fix: 40, was 10 — panther / sabretooth rules have a 5–20 % base rate): after this many failed regionInfo checks the biome alone suffices
const CRT_RIDER_SHARE = 0.5;            // §23.14.5: the ridden mount gets this share of the companion XP of the rider's kills
const CRT_ESCORT_SHARE = 0.25;          // … the summoned elemental (within CRT_ESCORT_R, not the mount) this share
const CRT_ESCORT_R = 30;
const CRT_STOMP_TYPES = ['tree', 'bush', 'narco_bush', 'apple_tree', 'fiber_plant'];
const CRT_FORAGE_TYPES = ['bush', 'narco_bush'];
const CRT_AVOID = [0, 0.7, 1.4, 2.1, 2.8];
const CRT_AVOID_B = [0, 0.18, 0.4, 0.7, 1.05, 1.4, 2.1, 2.8];   // near structures: finer first (line up with a doorway)
const CRT_NARCO_TORPOR = 30;
const CRT_NOOPTS = Object.freeze({});
const CRT_ASSIST_TIME = 12;             // s: a companion that drew blood this recently shares the kill
const CRT_ASSIST_SHARE = 0.6;           // … with this part of the companion XP (the killer gets all of it)

// Alpha beasts (v2): a per-creature flag — the shared CREATURE_DEFS entry is never touched.
const CRT_ALPHA_HP = 2.4;               // × max. hp
const CRT_ALPHA_DMG = 1.5;              // × damage
const CRT_ALPHA_SCALE = 1.25;           // × model size (and body circle / reach inside this module)
const CRT_ALPHA_XP = 3;                 // × kill XP
const CRT_ALPHA_TAG = 60;               // its name tag is readable from this far (ordinary bars: CRT_BAR_RANGE)
// trophy: guaranteed ×2 on a kill · silver: extra Hacksilber ·
// eye: ember eyes, position relative to the model's 'head' pivot (x mirrored), radius — matches 30-models.
const CRT_ALPHA = {
  deer:    { trophy: null,           silver: [60, 80],   eye: [0.092, 0.06, 0.105, 0.03] },
  boar:    { trophy: null,           silver: [60, 85],   eye: [0.135, 0.035, 0.22, 0.026] },
  wolf:    { trophy: 'wolf_pelt',    silver: [60, 95],   eye: [0.064, 0.048, 0.148, 0.028] },
  horse:   { trophy: null,           silver: [60, 90],   eye: [0.103, -0.05, 0.16, 0.032] },
  // v5 (§22.12): rare: extra rolls (Math.random) on an alpha kill — { id, chance, min = 1, max = 1 }
  bear:    { trophy: 'bear_pelt',    silver: [80, 120],  eye: [0.118, 0.08, 0.335, 0.034],
             rare: [{ id: 'rune_tome', chance: 0.5, min: 1, max: 1 }, { id: 'rune_frost', chance: 0.35 }, { id: 'rune_soul', chance: 0.2 }] },
  mammoth: { trophy: 'mammoth_tusk', silver: [100, 140], eye: [0.56, 0.19, 0.86, 0.082],
             rare: [{ id: 'rune_tome', chance: 0.75, min: 1, max: 2 }, { id: 'rune_thunder', chance: 0.4 }, { id: 'rune_soul', chance: 0.25 }] },
  // v6 (§23.14.1): eye = the eye spheres of 32-beasts.js relative to each model's 'head' pivot (eye centre − head pivot)
  elk:        { trophy: null,              silver: [70, 100],  eye: [0.15, 0.09, 0.13, 0.026] },
  sabretooth: { trophy: 'sabre_fang',      silver: [90, 130],  eye: [0.095, 0.06, 0.2, 0.026] },
  panther:    { trophy: null,              silver: [90, 130],  eye: [0.058, 0.055, 0.165, 0.019] },
  griffin:    { trophy: 'griffin_feather', silver: [120, 170], eye: [0.115, 0.09, 0.15, 0.032] },
  iceboar:    { trophy: null,              silver: [80, 110],  eye: [0.19, 0.04, 0.24, 0.022] },
  troll:      { trophy: null,              silver: [200, 300], eye: [0.11, 0.08, 0.35, 0.034] }
};
// v6 (§23.14.1): every alpha kill additionally rolls a gem (0.5) and a legendary piece (0.10) — see _kill
const CRT_ALPHA_GEM = 0.5;
const CRT_ALPHA_LEGEND = 0.10;
const CRT_RUMOR_SPECIES = ['wolf', 'bear', 'mammoth', 'sabretooth', 'troll'];
// rumour weights (relative) by player level: [from level, weight below level 6, below 12, from 12]
const CRT_RUMOR_W = {
  wolf: [0, 70, 45, 30], bear: [0, 30, 40, 40], mammoth: [0, 0, 15, 30],
  sabretooth: [12, 15, 15, 15], troll: [18, 10, 10, 10]
};

// Elemental companions (v4, CONTRACT §21.6). ELEMENTALS (core) is read, never written.
const CRT_RITUAL_R = 12;                // m: an animal must stand this close to the altar
const CRT_RITUAL_LIST = 30;             // m: candidates listed (those beyond CRT_RITUAL_R with the reason „Zu weit …“)
const CRT_SUMMON_CD = 2;                // s: global cooldown between two summons
const CRT_BANISH_REST = 60;             // s a banished elemental needs in the spirit realm
const CRT_BANISH_HP = 0.3;              // … and the share of its max. hp it keeps
const CRT_SPIRIT_REGEN = 0.01;          // spirits regain this share of max. hp per second
const CRT_APPEAR = 0.5;                 // s scale-in after a summon
const CRT_VANISH = 0.4;                 // s scale-out after a dismissal
const CRT_SUMMON_RADII = [2.5, 4.5, 7];
const CRT_elemOpts = { speed: 0, running: false, ridden: false };     // Models.elementalLook update options (reused)
const CRT_sv = new THREE.Vector3();     // summon spot probe

// v5 (§22.12): spirit wolves (transient companions of the rune magic), chest guards
const CRT_SPIRIT_COLOR = 0x9fffe0;      // look, summon / vanish fx
const CRT_SPIRIT_CSS = '#9fffe0';       // name tag
const CRT_SPIRIT_TP = 60;               // m: a spirit wolf further from the player than this is fetched to his side
const CRT_SPIRIT_MAX = 6;               // at most this many at once
const CRT_GUARD_R = [5, 9];             // m: chest guards appear on land this far around the chest
const CRT_GUARD_FAR = 300;              // m: guards of a chest the player left far behind fade away (not population)

// A multiplier from the rune magic (G.magic.elemHpMult / elemDmgMult) — 1 while 65-magic is missing or odd.
function CRT_magicMult(fn) {
  const m = G.magic;
  if (!m || typeof m[fn] !== 'function') return 1;
  let v = 1;
  try { v = m[fn](); } catch (err) { return 1; }
  return typeof v === 'number' && v > 0 && v < 1e3 ? v : 1;
}

// Releases a look handle (Models.spiritLook) of a creature that left the world (cosmetic; never throws).
function CRT_disposeFx(fx) {
  if (!fx || typeof fx.dispose !== 'function') return;
  try { fx.dispose(); } catch (err) { /* cosmetic only */ }
}

// Per-species behaviour / feel. atkDur + impact (fraction of the animation at which the blow lands) match 30-models.
const CRT_AI = {
  deer:    { atkDur: 0.6,  impact: 0.45, voice: 'deer',     voicePitch: 1.0,  group: 0, stride: 1.3, strideRun: 2.6, step: 'hoof',        stepVol: 0.2,  stepPitch: 1.35, wade: 0.55, leash: 70, mass: 1,   accel: 5 },
  boar:    { atkDur: 0.6,  impact: 0.45, voice: 'boar',     voicePitch: 1.0,  group: 0, stride: 1.0, strideRun: 1.8, step: null,          stepVol: 0,    stepPitch: 1,    wade: 0.4,  leash: 55, mass: 1.4, accel: 4 },
  wolf:    { atkDur: 0.55, impact: 0.42, voice: 'growl',    voicePitch: 1.0,  group: 0, stride: 1.2, strideRun: 2.2, step: null,          stepVol: 0,    stepPitch: 1,    wade: 0.45, leash: 90, mass: 1,   accel: 5 },
  horse:   { atkDur: 0.9,  impact: 0.66, voice: 'neigh',    voicePitch: 1.0,  group: 0, stride: 1.7, strideRun: 3.3, step: 'hoof',        stepVol: 0.42, stepPitch: 1,    wade: 0.95, leash: 80, mass: 3,   accel: 4.5 },
  bear:    { atkDur: 0.9,  impact: 0.5,  voice: 'bearRoar', voicePitch: 1.0,  group: 0, stride: 1.5, strideRun: 2.4, step: null,          stepVol: 0,    stepPitch: 1,    wade: 1.0,  leash: 50, mass: 6,   accel: 3.2 },
  mammoth: { atkDur: 1.1,  impact: 0.6,  voice: 'trumpet',  voicePitch: 0.9,  group: 3, stride: 2.4, strideRun: 3.1, step: 'mammothStep', stepVol: 0.75, stepPitch: 1,    wade: 2.3,  leash: 60, mass: 30,  accel: 1.8 },
  // v6 (§23.14.1)
  elk:        { atkDur: 0.9,  impact: 0.55, voice: 'elk',     voicePitch: 1.0,  group: 0, stride: 1.8, strideRun: 3.2, step: 'hoof',      stepVol: 0.4,  stepPitch: 0.9,  wade: 1.1,  leash: 70, mass: 4,   accel: 4 },
  sabretooth: { atkDur: 0.6,  impact: 0.45, voice: 'sabre',   voicePitch: 1.0,  group: 0, stride: 1.4, strideRun: 2.6, step: null,        stepVol: 0,    stepPitch: 1,    wade: 0.6,  leash: 90, mass: 3,   accel: 6 },
  panther:    { atkDur: 0.55, impact: 0.42, voice: 'panther', voicePitch: 1.0,  group: 0, stride: 1.3, strideRun: 2.5, step: null,        stepVol: 0,    stepPitch: 1,    wade: 0.5,  leash: 90, mass: 2,   accel: 6 },
  griffin:    { atkDur: 0.8,  impact: 0.5,  voice: 'griffin', voicePitch: 1.0,  group: 0, stride: 1.6, strideRun: 3.0, step: null,        stepVol: 0,    stepPitch: 1,    wade: 0.8,  leash: 80, mass: 4,   accel: 5 },
  iceboar:    { atkDur: 0.7,  impact: 0.45, voice: 'boar',    voicePitch: 0.75, group: 0, stride: 1.2, strideRun: 2.0, step: 'hoof',      stepVol: 0.3,  stepPitch: 0.8,  wade: 0.6,  leash: 55, mass: 5,   accel: 4 },
  troll:      { atkDur: 1.2,  impact: 0.55, voice: 'troll',   voicePitch: 1.0,  group: 0, stride: 2.0, strideRun: 2.6, step: 'trollStep', stepVol: 0.7,  stepPitch: 1,    wade: 1.6,  leash: 50, mass: 25,  accel: 2.2 }
};

// Riding feel: speeds (m/s), linear accel/decel (m/s²), max turn rate (rad/s) + angular acceleration (rad/s²),
// turn factor at full gallop, speed factor while pivoting hard, stamina drain (gallop) / regen per second,
// camera shake per footfall (walk → gallop), ability cooldown (s) + stamina cost.
const CRT_RIDE = {
  horse:   { walk: 6.2, accel: 11,  decel: 10,  turn: 3.7, angAcc: 17,  gallopTurn: 0.62, pivot: 0.3,  drain: 9,  regen: 17, shake: 0,    shakeRun: 0.02, cd: 0.9, cost: 18 },
  bear:    { walk: 4.2, accel: 5,   decel: 6.5, turn: 2.3, angAcc: 7,   gallopTurn: 0.8,  pivot: 0.3,  drain: 11, regen: 13, shake: 0.03, shakeRun: 0.07, cd: 8,   cost: 35 },
  mammoth: { walk: 3.6, accel: 2.1, decel: 2.8, turn: 1.0, angAcc: 1.9, gallopTurn: 0.8,  pivot: 0.45, drain: 13, regen: 15, shake: 0.16, shakeRun: 0.26, cd: 6,   cost: 60 },
  // v4 (§21.6.1): the Schatten-Fenrir carries a rider. pivot: the contract's 3.2 would clamp the pivot slow-down
  // factor above 1 (= 3.2× speed while turning) — read as 0.32 (see notes, v4 deviations).
  wolf:    { walk: 5.5, accel: 7,   decel: 8,   turn: 3.0, angAcc: 10,  gallopTurn: 1.8,  pivot: 0.32, drain: 10, regen: 14, shake: 0.12, shakeRun: 0.25, cd: 2,   cost: 15 },
  // v6 (§23.14.1): cd / cost come from MOUNT_ABILITIES (these are only the fallback)
  elk:        { walk: 5.0, accel: 7, decel: 7, turn: 2.8, angAcc: 9,  gallopTurn: 0.7, pivot: 0.3, drain: 10, regen: 14, shake: 0.04, shakeRun: 0.1,  cd: 7,   cost: 40 },
  sabretooth: { walk: 5.4, accel: 8, decel: 8, turn: 3.2, angAcc: 12, gallopTurn: 0.9, pivot: 0.3, drain: 11, regen: 14, shake: 0.05, shakeRun: 0.14, cd: 5,   cost: 30 },
  panther:    { walk: 5.6, accel: 9, decel: 9, turn: 3.4, angAcc: 13, gallopTurn: 1.0, pivot: 0.3, drain: 10, regen: 15, shake: 0.04, shakeRun: 0.12, cd: 4,   cost: 25 },
  griffin:    { walk: 5.2, accel: 7, decel: 7, turn: 2.9, angAcc: 10, gallopTurn: 0.8, pivot: 0.3, drain: 11, regen: 14, shake: 0.03, shakeRun: 0.1,  cd: 1.0, cost: 20 },
  iceboar:    { walk: 4.4, accel: 6, decel: 7, turn: 2.6, angAcc: 9,  gallopTurn: 0.8, pivot: 0.3, drain: 12, regen: 13, shake: 0.06, shakeRun: 0.16, cd: 6,   cost: 35 },
  generic:{ walk: 3.5, accel: 6,   decel: 7,   turn: 2.6, angAcc: 9,   gallopTurn: 0.8,  pivot: 0.3,  drain: 10, regen: 12, shake: 0,    shakeRun: 0,    cd: 2,   cost: 15 }
};

const CRT_NAMES = {
  deer: ['Eikthyrnir', 'Dain', 'Dvalin', 'Duneyr'],
  boar: ['Hildisvini', 'Gullinborsti', 'Borki', 'Grimnir', 'Runki', 'Ottar'],
  wolf: ['Fenrir', 'Geri', 'Freki', 'Sköll', 'Hati', 'Garm', 'Vidar'],
  horse: ['Sleipnir', 'Gullfaxi', 'Skinfaxi', 'Hrimfaxi', 'Falhofnir', 'Glad', 'Gyllir'],
  bear: ['Björn', 'Bersi', 'Bjarki', 'Hrammi', 'Bruni', 'Jorek'],
  mammoth: ['Ymir', 'Brimir', 'Aurgelmir', 'Thrym', 'Bergelmir', 'Hrungnir'],
  // v6 (§23.14.1)
  elk: ['Eikþyrnir', 'Hjörtur', 'Mosi', 'Skógr', 'Vali'],
  sabretooth: ['Tanngrisnir', 'Skarpr', 'Raudr', 'Hildr'],
  panther: ['Nótt', 'Myrkr', 'Skuggi', 'Svala'],
  griffin: ['Hræsvelgr', 'Vindr', 'Gustr', 'Sviptir'],
  iceboar: ['Hrímnir', 'Jökull', 'Frosti', 'Bryn'],
  troll: ['Hrungnir', 'Grjót', 'Bergi', 'Útgarðr']
};

// Scratch objects (never hold on to them across calls).
// v6: + air / glide / charge (Models.createCreature update state: airborne legs, spread wings, lowered head)
const CRT_anim = { speed: 0, running: false, unconscious: false, dead: false, tamed: false, air: 0, glide: 0, charge: false };
const CRT_ri = { biome: '', h: 0, nf: 0, pm: 0, slope: 0, forest: 0, coast: 0 };   // G.world.regionInfo result (reused)
const CRT_hv = new THREE.Vector3();     // ability probe point (charge / leap / harvest)
const CRT_barSort = (a, b) => b._barScore - a._barScore;
const CRT_KINDS = ['jump', 'roar', 'stomp', 'leap', 'charge', 'glide'];   // Space abilities mountAbility knows (smash: AI only)
const CRT_NOFLOAT = Object.freeze({ float: false });
const CRT_tmpColor = new THREE.Color();
const CRT_bv = new THREE.Vector3();     // body sample against structures (Creature._bodyCollide)

// Real body against structures (walls, doors, palisades): per-species extents measured once from the model at rest
// (model space, forward +Z, unscaled): front = snout / tusk tip, rear = tail tip, hw = half width (+ a small margin
// for the idle head turn), headY = height of the head pivot, midY = middle of the body. See CRT_bodyExtents().
const CRT_BODY = {};
const CRT_BODY_PAD = 0.04;              // m added to the measured half width
const CRT_BLOCK_GNAW = [2.5, 4];        // s of searching along the timber before a blocked wild animal starts to gnaw at it
const CRT_BLOCK_GIVEUP = [20, 28];      // s blocked (no way to its target) until a wild animal loses interest
const CRT_POP = 0.12;                   // m: a structure push larger than this is checked for "through the timber"
const CRT_door = { half: 0 };           // half width of a door opening (BLD_DEFS.doorframe.door), see CRT_doorHalf()

// The village's safe zone (v2, CONTRACT §19.6 / §19.9), cached by CRT_zoneSetup(): centre, safe radius, and a bounding
// circle (r2) that contains the whole zone incl. pier and ships — everything outside it is answered without calling
// into the world. `fn`: G.world.inSafeZone exists and works; otherwise the plain circle is used. `on` false = no village.
const CRT_zone = { on: false, fn: false, x: 0, z: 0, sr: 0, r2: 0 };

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Small helpers
// ─────────────────────────────────────────────────────────────────────────────────────────────
function CRT_sound(name, pos, volume, pitch) {
  const a = G.audio;
  if (!a || typeof a.play !== 'function') return;
  a.play(name, { volume: volume === undefined ? 1 : volume, pitch: pitch === undefined ? 1 : pitch, pos: pos || null });
}

function CRT_notify(text, kind) {
  const ui = G.ui;
  if (ui && typeof ui.notify === 'function') ui.notify(text, kind || 'info');
}

// Floating combat text above a creature (allocates a fresh vector: the UI may keep the reference while it animates).
function CRT_float(c, text, color, lift) {
  const ui = G.ui;
  if (!ui || typeof ui.floatText !== 'function' || c.pd > 45) return;
  const h = c.state === 'unconscious' || !c.alive ? c.rad * 1.4 : c.hgt * 0.85;
  ui.floatText(new THREE.Vector3(c.pos.x + (Math.random() - 0.5) * c.def.radius, c.pos.y + h + (lift || 0), c.pos.z + (Math.random() - 0.5) * c.def.radius), text, color);
}

function CRT_shake(amount) {
  const p = G.player;
  if (amount > 0.004 && p && typeof p.shake === 'function') p.shake(amount);
}

function CRT_beastBonus() {
  const cr = G.craft;
  const b = cr && typeof cr.skillBonus === 'function' ? cr.skillBonus('beastmaster') : 1;
  return b > 0 ? b : 1;
}

// 42 → "0:42", 75.2 → "1:16" (rest time in the spirit realm)
function CRT_mmss(sec) {
  const s = Math.max(0, Math.ceil(CRT_num(sec, 0))), m = Math.floor(s / 60), r = s - m * 60;
  return m + ':' + (r < 10 ? '0' : '') + r;
}

function CRT_num(v, def) { return typeof v === 'number' && v === v && v !== Infinity && v !== -Infinity ? v : def; }

// ── v6 helpers (§23.14) ──────────────────────────────────────────────────────────────────────
// The Space ability of a species: MOUNT_ABILITIES (core) — or, while core lacks it, a minimal entry from def.ability +
// CRT_RIDE (cd / cost). null: no ability.
const CRT_ABIL_FB = {};
function CRT_ability(species) {
  const T = typeof MOUNT_ABILITIES !== 'undefined' ? MOUNT_ABILITIES : null;
  const A = T ? T[species] : null;
  if (A && typeof A.kind === 'string') return A;
  let f = CRT_ABIL_FB[species];
  if (f === undefined) {
    const def = CREATURE_DEFS[species], R = CRT_RIDE[species] || CRT_RIDE.generic;
    const kind = def && typeof def.ability === 'string' ? def.ability : null;
    f = kind ? { kind, name: '', cd: R.cd, cost: R.cost } : null;
    CRT_ABIL_FB[species] = f;
  }
  return f;
}

function CRT_stanceOk(s) { return s === 'aggressive' || s === 'neutral' || s === 'passive'; }

// STANCES[s] (core) or the local fallback — { name, sub, color }
function CRT_stanceDef(s) {
  const T = typeof STANCES !== 'undefined' ? STANCES : null;
  const e = T && CRT_stanceOk(s) ? T[s] : null;
  return e && typeof e.name === 'string' ? e : (CRT_STANCE_FB[s] || CRT_STANCE_FB.neutral);
}

// Nameplate level colour by the difference to the player's level (§23.14.8)
function CRT_levelColor(L) {
  const cr = G.craft, d = L - (cr ? CRT_num(cr.level, 1) : 1);
  return d >= 5 ? '#ff5a4a' : (d >= 2 ? '#ffb648' : (d >= -2 ? '#e8e2d0' : '#9a9a9a'));
}

// Does (x, z) satisfy the species' numeric spawn rule (def.spawn, answered by G.world.regionInfo)? true without a rule
// or without the world query.
function CRT_spawnOk(def, x, z) {
  const s = def ? def.spawn : null, w = G.world;
  if (!s || typeof s !== 'object' || !w || typeof w.regionInfo !== 'function') return true;
  let r = null;
  try { r = w.regionInfo(x, z, CRT_ri); } catch (err) { return true; }
  if (!r || typeof r !== 'object') return true;
  if (typeof s.minH === 'number' && !(r.h >= s.minH)) return false;
  if (typeof s.maxH === 'number' && !(r.h <= s.maxH)) return false;
  if (typeof s.minNf === 'number' && !(r.nf >= s.minNf)) return false;
  if (typeof s.minPm === 'number' && !(r.pm >= s.minPm)) return false;
  if (typeof s.minForest === 'number' && !(r.forest >= s.minForest)) return false;
  if (typeof s.minSlope === 'number' && !(r.slope >= s.minSlope)) return false;
  if (typeof s.maxSlope === 'number' && !(r.slope <= s.maxSlope)) return false;
  return true;
}

// Slot helpers (§23.3): copies carry instance data (up / gem) through GEAR when core has it.
function CRT_hasInst(s) {
  if (!s) return false;
  if (typeof GEAR !== 'undefined' && typeof GEAR.hasInst === 'function') return GEAR.hasInst(s);
  return (s.up | 0) > 0 || !!s.gem;
}
function CRT_slot(s, n) {
  if (!s || typeof s.id !== 'string') return null;
  const cnt = n === undefined ? s.count : n;
  if (typeof GEAR !== 'undefined' && typeof GEAR.slotCopy === 'function') { try { return GEAR.slotCopy(s, cnt); } catch (err) { /* plain */ } }
  return { id: s.id, count: cnt };
}
// Adds n (default s.count) of slot s to inv; instance data kept (never merged). Returns the leftover.
function CRT_invAdd(inv, s, n) {
  const cnt = n === undefined ? s.count : n;
  if (!inv || typeof inv.add !== 'function') return cnt;
  return inv.add(s.id, cnt, CRT_hasInst(s) ? s : null);
}
// A loot bag in the world (20-world, §23.12) — null if the world cannot take it.
function CRT_dropBag(x, y, z, items) {
  const w = G.world;
  if (!w || typeof w.dropBag !== 'function' || !items || !items.length) return null;
  try { return w.dropBag(x, y, z, items) || null; } catch (err) { return null; }
}

// Nameplate canvas (final fix: 512 × 128, sprite aspect 4 : 1) and the distance factor's cap (constant apparent size to
// ≈ 24 m from the camera)
const CRT_BAR_W = 512, CRT_BAR_ASPECT = CRT_BAR_W / 256, CRT_BAR_KMAX = 2.2;

// v6 final fix: seconds until a body at height `air` with vertical speed airV touches down (gravity 24, the fall
// speed capped at `fall` — spread wings). The ground is taken as flat.
function CRT_airTime(air, airV, fall) {
  const g = 24;
  let a = air > 0 ? air : 0, v = airV, T = 0;
  if (v > 0) { T += v / g; a += v * v / (2 * g); v = 0; }
  const v0 = -v;                                                 // current fall speed (≥ 0)
  if (v0 < fall) {
    const ta = (fall - v0) / g, da = v0 * ta + 0.5 * g * ta * ta;
    if (da >= a) T += (-v0 + Math.sqrt(v0 * v0 + 2 * g * a)) / g;
    else T += ta + (a - da) / fall;
  } else T += a / v0;
  return T;
}

// Is the spot (x, z) off-limits for something standing on ground height curY that takes a step of length `run`?
// Water deeper than `wade` and steep walls block; walking downhill on land never does. An animal that already stands
// too deep may only move to shallower ground (so it can always walk back out, but never further in — no tolerance
// here: on a gently shelving seabed every single step is only centimetres deeper than the last one).
function CRT_blocked(x, z, wade, curY, run) {
  if (x > CRT_BOUND || x < -CRT_BOUND || z > CRT_BOUND || z < -CRT_BOUND) return true;
  const w = G.world, h = w.getHeight(x, z);
  if (!(h === h)) return true;
  if (h < WATER_LEVEL - wade && h <= curY + 1e-4) return true;
  if (h - curY > 0.9 * run && h > curY + 0.04 && w.getSlope(x, z) > CRT_MAX_SLOPE) return true;
  return false;
}

// Body extents of a species, measured once from a freshly built model (rest pose, identity transform).
function CRT_bodyExtents(species, model) {
  let e = CRT_BODY[species];
  if (e) return e;
  const def = CREATURE_DEFS[species] || CREATURE_DEFS.deer, r = def.radius > 0 ? def.radius : 0.6;
  let front = r, rear = r, hw = r * 0.6, headY = Math.min(def.height * 0.8, 1.2), midY = def.height * 0.5;
  try {
    const g = model.group, rots = [];
    // true rest pose: every pivot straight (the factory's first update already turned the head for the idle look)
    g.traverse((o) => { if (!o.isMesh) { rots.push(o, o.rotation.x, o.rotation.y, o.rotation.z); o.rotation.set(0, 0, 0); } });
    g.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(g, true);
    if (box.max.z > 0.1 && box.max.z < 20 && box.min.z < -0.1 && box.min.z > -20) { front = box.max.z; rear = -box.min.z; }
    const w = Math.max(box.max.x, -box.min.x);
    if (w > 0.05 && w < 10) hw = w;
    if (box.max.y > box.min.y) midY = (box.min.y + box.max.y) * 0.5;
    const head = g.getObjectByName('head');
    if (head) { head.getWorldPosition(CRT_bv); if (CRT_bv.y > 0.1 && CRT_bv.y < 10) headY = CRT_bv.y; }
    for (let i = 0; i < rots.length; i += 4) rots[i].rotation.set(rots[i + 1], rots[i + 2], rots[i + 3]);
    g.updateMatrixWorld(true);
  } catch (err) { /* keep the radius-based fallback */ }
  hw += CRT_BODY_PAD;
  front += CRT_BODY_PAD * 0.75; rear += CRT_BODY_PAD * 0.5;          // (gait bob / breathing move the ends a little)
  if (front < hw) front = hw;
  if (rear < hw) rear = hw;
  e = { front, rear, hw, headY, midY };
  CRT_BODY[species] = e;
  return e;
}

// Half width of a door opening (read lazily: 70-building is evaluated after this module). An animal whose real half
// width (CRT_BODY_PAD left out) is wider than this minus 1 cm does not fit through a doorway (alpha bear, mammoth).
function CRT_doorHalf() {
  if (CRT_door.half > 0) return CRT_door.half;
  let h = 0.65;
  try { const d = BLD_DEFS.doorframe.door; if (d && d[2] > 0.2 && d[2] < 3) h = d[2]; } catch (err) { /* default */ }
  CRT_door.half = h;
  return h;
}

// Does a structure cut the horizontal segment (ax, az) → (bx, bz) at height y? (G.building.raycast, default arguments)
function CRT_segHit(b, ax, az, bx, bz, y) {
  const dx = bx - ax, dz = bz - az, L = Math.sqrt(dx * dx + dz * dz);
  if (L < 0.02) return false;
  return b.raycast(ax, y, az, dx / L, 0, dz / L, L) < L;
}

// "+3 Holz, +2 Stein" builder for aggregated loot notifications.
function CRT_lootText(text, id, n) { return text + (text ? ', ' : '') + '+' + n + ' ' + itemName(id); }

// Reads G.world.village once (pure data, available from the world's constructor on). Tolerates a world without a
// village (old world module, harness): the zone is then simply off.
function CRT_zoneSetup() {
  const Z = CRT_zone, w = G.world, v = w ? w.village : null;
  Z.on = false; Z.fn = false;
  if (!v || typeof v !== 'object') return false;
  const x = CRT_num(v.x, NaN), z = CRT_num(v.z, NaN);
  const sr = CRT_num(v.safeRadius, CRT_num(v.radius, 0) > 0 ? v.radius + 14 : 0);
  if (!(x === x) || !(z === z) || !(sr > 0)) return false;
  let r = sr;
  const far = (px, pz, pad) => { const d = Math.hypot(CRT_num(px, x) - x, CRT_num(pz, z) - z) + pad; if (d > r) r = d; };
  const piers = Array.isArray(v.pier) ? v.pier : (v.pier ? [v.pier] : []);
  for (let i = 0; i < piers.length; i++) {
    const p = piers[i];
    if (!p || typeof p !== 'object') continue;
    far(p.x0, p.z0, 14); far(p.x1, p.z0, 14); far(p.x0, p.z1, 14); far(p.x1, p.z1, 14);
  }
  const ships = Array.isArray(v.ships) ? v.ships : [];
  for (let i = 0; i < ships.length; i++) { const sh = ships[i]; if (sh && typeof sh === 'object') far(sh.x, sh.z, CRT_num(sh.length, 26) * 0.5 + 14); }
  if (typeof w.inSafeZone === 'function') {
    try { Z.fn = typeof w.inSafeZone(x, z) === 'boolean'; } catch (err) { Z.fn = false; }
    if (Z.fn && r < sr + 60) r = sr + 60;               // (pier data missing or still on its way: stay generous)
  }
  Z.x = x; Z.z = z; Z.sr = sr; Z.r2 = (r + 2) * (r + 2);
  Z.on = true;
  return true;
}

// Is (x, z) inside the village's safe zone? Analytic and cheap: one squared distance for nearly every caller.
function CRT_inSafe(x, z) {
  const Z = CRT_zone;
  if (!Z.on) return false;
  const dx = x - Z.x, dz = z - Z.z, d2 = dx * dx + dz * dz;
  if (d2 > Z.r2) return false;
  return Z.fn ? G.world.inSafeZone(x, z) === true : d2 < Z.sr * Z.sr;
}

// … or closer than m to it (spawn points, pack homes: a herd scatters and wanders around its point).
function CRT_safeNear(x, z, m) {
  const Z = CRT_zone;
  if (!Z.on) return false;
  const dx = x - Z.x, dz = z - Z.z, lim = Math.sqrt(Z.r2) + m;
  if (dx * dx + dz * dz > lim * lim) return false;
  if (CRT_inSafe(x, z)) return true;
  const k = m * 0.7071;
  return CRT_inSafe(x + m, z) || CRT_inSafe(x - m, z) || CRT_inSafe(x, z + m) || CRT_inSafe(x, z - m) ||
    CRT_inSafe(x + k, z + k) || CRT_inSafe(x - k, z + k) || CRT_inSafe(x + k, z - k) || CRT_inSafe(x - k, z - k);
}

// The border for wild animals: no step from (cx, cz) to (x, z) may lead into the zone. One that already stands inside
// (shoved over the line, woken up there) may only move away from the village centre — so it can always leave, never
// go deeper. Colliders cannot do this job: they only run close to the player.
function CRT_safeStep(x, z, cx, cz) {
  if (!CRT_inSafe(x, z)) return false;
  if (!CRT_inSafe(cx, cz)) return true;
  const Z = CRT_zone, ax = x - Z.x, az = z - Z.z, bx = cx - Z.x, bz = cz - Z.z;
  return ax * ax + az * az <= bx * bx + bz * bz;
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Creature
// ─────────────────────────────────────────────────────────────────────────────────────────────
class Creature {
  constructor(species, id = 0, level = 1) {
    const def = CREATURE_DEFS[species] || CREATURE_DEFS.deer;
    this.id = id;
    this.species = def.id;
    this.def = def;
    this.model = Models.createCreature(def.id);
    this.pos = this.model.group.position;
    this.yaw = 0;
    this.level = 1;
    this.xp = 0;                        // companion XP inside the current level
    this.maxHp = def.hp;
    this.hp = def.hp;
    this.maxStamina = def.stamina;
    this.stamina = def.stamina;
    this.torpor = 0;
    this.state = 'idle';                // 'idle'|'wander'|'flee'|'chase'|'attack'|'unconscious'|'follow'|'stay'|'dead'
    this.tamed = false;
    this.tameProgress = 0;
    this.tameEff = 1;                   // taming effectiveness (drops when the sleeping animal is hit)
    this.name = '';
    this.mode = 'follow';
    this.saddled = false;
    this.rider = false;
    this.inv = new Inventory(def.bags > 0 ? Math.floor(def.bags) : (def.id === 'mammoth' ? 24 : 12), this);   // v6: def.bags = saddlebags
    this.target = null;                 // null | 'player' | Creature
    this.alive = true;
    this.alpha = false;                 // alpha beast (v2): stronger, larger, immune to torpor — set by spawn({ alpha: true })
    this.scl = 1;                       // model scale (alpha: CRT_ALPHA_SCALE)
    this.rad = def.radius;              // body circle / height / bite reach of THIS animal (def.* × scl)
    this.hgt = def.height;
    this.atkR = def.attackRange;
    this.abilityCooldown = 0;           // 0 (ready) .. 1 (just used) — for the HUD
    this.exhausted = false;             // ridden: out of breath, cannot gallop until recovered

    // ── motion ──
    this.speed = 0;                     // current forward speed (m/s)
    this.running = false;
    this.yawVel = 0;
    this.kx = 0; this.kz = 0;           // knockback velocity
    this.air = 0; this.airV = 0;        // jump height above ground / vertical speed
    this.landed = false;
    this.groundY = 0;
    this.blocked = false;
    this.baseYaw = 0; this.avoid = 0; this.avoidSide = Math.random() < 0.5 ? 1 : -1;
    this.wantMove = false;
    this.collR = Math.min(def.radius * 0.6, 1.0);                         // against trees / rocks (forests stay passable)
    this.bldR = def.radius > 1 ? Math.min(def.radius * 0.8, 1.7) : this.collR;  // (legacy: structures now meet the whole body)
    this.bodyE = CRT_bodyExtents(def.id, this.model);                       // snout-to-tail extents (shared, unscaled)
    this._bpiv = this.model.group.getObjectByName('body') || null;           // model's body pivot (attack lunge)
    this._ayaw = NaN;                                                         // yaw at the last structure resolve
    this._sep = false;                                                        // shoved by _separate this frame
    this._bmax = 0;                                                           // _bodyCollide: largest push² of a pass
    this.turnBlk = 0; this.turnBlkT = 0;                                      // a turn barred by timber: direction, time left
    this.wedgeT = 0; this.wedgeDir = 1;                                       // barred both ways: step along the axis (s, ±1)
    this.dwOn = false; this.dwSg = 1; this.dwT = 0;                           // passing an open doorway (_doorway): on, side, stuck time
    this._dwNx = 0; this._dwNz = 1; this._dwLx = 0; this._dwLz = 0; this._dwAz = 1; this._dwX = 0; this._dwZ = 0;   // … its plane (_doorway)
    this.fitsDoor = this._realHalf() <= CRT_doorHalf() - 0.01;               // can pass a doorway (setAlpha: again)
    this.goalD = Infinity;                                                    // distance to where _go is heading (if known)
    this.stepAcc = 0;
    this.pd = 0;                        // distance to the player (refreshed every frame)

    // ── AI ──
    this.sub = '';                      // sub-state: ''|'howl'|'warn'|'windup'|'charge'|'recover'|'forage'|'munch'
    this.subT = 0;
    this.stateT = rand(0.5, 5);
    this.thinkT = Math.random() * 0.3;
    this.lodAcc = Math.random() * 0.2;
    this.pack = null;
    this.ox = 0; this.oz = 0;           // own offset from the pack's home
    this.tx = 0; this.tz = 0;           // wander target
    this.fx = 0; this.fz = 0;           // what it flees from
    this.ax = 0; this.az = 0;           // anchor for 'stay'
    this.gait = 0.75;
    this.attackCd = rand(0, 1);
    this.windup = 0; this.hitDone = true;
    this.chaseT = 0; this.calmT = 0; this.combatT = 0; this.staminaDelay = 0;
    this.chargeCd = 0; this.cyaw = 0;
    this.warnCd = 0; this.warnTarget = null; this.irrit = 0; this.warned = false;
    this.flank = 0; this.circleDir = Math.random() < 0.5 ? 1 : -1;
    this.voiceCd = rand(0, 4);
    this.stuckT = 0; this.stunT = 0;
    this.torporHitT = 99;               // seconds since the player last drugged it (companions hold back meanwhile)
    this.sightBlk = false; this.sightT = 0;   // a structure stands between it and its target / for how long already
    this.hasGap = false; this.gapX = 0; this.gapZ = 0;   // … but from this spot it would see the target (way round / open door)
    this.lx = 0; this.lz = 0; this.pressT = 0; this.pressN = 0;   // … and it is pushing against it (position at the last think)
    this.blkMax = 8; this.blkPh = 0; this.blkPhT = 0;   // blocked: give-up time, phase (0 search along / 1 gnaw), phase timer
    this.gnawing = false; this.gnawCd = 0; this.wallD = 9; this.wallT = 0;   // gnawing at the timber; distance to it (refreshed)
    this.fWay = 0; this.fWayT = 0;      // companion: 0 to its slot, 1 via a gap (door) to its master, 2 straight to its master
    this.slotK = 1;                     // companion: its follow slot pulled in (inside a hut)
    this.exitAt = -1; this.exitOk = false;   // _findExit: next allowed run (system clock), last answer
    this.shy = false;                   // wolf: the target stands in firelight → keep the distance
    this.holdBack = false;              // wolf: two pack mates are already at the prey's throat → wait for an opening
    this.lost = null; this.lostT = 0;   // companion: a target it could not get at (ignored for a while)
    this.eatT = 3.5; this.narcoT = 0;
    this.healT = 4; this.forageT = rand(3, 8); this.forage = null;
    this.slot = 0; this.moving = false;
    this.abilityCd = 0; this.abilityMax = 1; this.stompT = 0; this.tiredMsgT = 0;
    this.deadT = 0;
    this.hitWho = null; this.hitAt = -99;   // companion: whom it last drew blood from, and when (system clock) → kill assists
    this.zoneT = 0;                     // wild: seconds spent inside the village's safe zone (it is being driven out)
    this.told = false;                  // alpha: its challenge has been announced
    this.bar = null; this.barH = def.height + 0.4;
    this._driven = false;

    // ── v4: elemental form + status effects (§21.6.1) ──
    this.elem = null;                   // null | 'fire' | 'frost' | 'thunder' | 'shadow' (ELEMENTALS[species].id)
    this._elemFx = null;                // Models.elementalLook handle
    this.slowT = 0; this.slowK = 1;     // frost: seconds left, speed factor
    this.burnT = 0; this.burnDps = 0; this.burnSrc = null; this.burnAcc = 0;   // embers: seconds left, dps, who lit it
    this._tint = false;                 // frost tint applied (Models.tintCreature)
    this._appearT = 0;                  // summon: scale-in timer
    this._banishQ = 0;                  // leaves during the frame update, right after the creature loop: 1 dismissed, 2 banished, 3 vanishes (spirit wolf)

    // ── v5 (§22.12) ──
    this.chillT = 0;                    // chilled („unterkühlt“, rune frost) — seconds left; does not slow by itself; not saved
    this.transient = false;             // spirit wolf of the rune magic: tamed, but not in _tamed, never saved, vanishes
    this.lifeT = 0;                     // transient: seconds until it vanishes
    this.spiritPower = 1;               // transient: × max. hp and × damage
    this.guard = false;                 // wild rune-chest guard (not population, not saved)
    this._loadHp = 0;                   // elemental restored from a save: its saved hp (Seelenstärke arrives after the load)

    // ── v6 (§23.14) ──
    this.stance = 'neutral';            // companion behaviour (STANCES.ORDER): 'aggressive' | 'neutral' | 'passive'
    this.armor = null;                  // mount armour (barding item id) | null
    this.chargeT = 0; this.chargeAcc = 0; this._chHit = []; this._chLoot = [];   // charge: time left, hit tick, hit once each, harvest
    this.leapA = null;                  // leap in the air: its MOUNT_ABILITIES entry (landing → _leapLand)
    this.gliding = false; this.glideT = 0; this.glideFall = 2.5; this.glideSndT = 0;   // glide: on, s glided this flight, max fall
    this.flight = false;                // wild glide-leap in progress (griffin)
    this.flightT = null;                // … its target (creature | 'player'), steered toward in _flightStep
    this.glideCd = rand(3, 6);          // wild glider: seconds to the next glide-leap
    this.smashCd = rand(2, 4); this.smashHit = true;   // troll: next smash, its blow landed
    this.natureT = 1;                   // Waldgeist-Elch: aura tick
    this._barScore = 0; this._barStamp = 0; this._barPlain = false;   // nameplate assignment (_assignBars)

    this.setLevel(level, true);
  }

  // v6 (§23.14.5): carrying capacity of the pack at the current level (× (1 + 0.02 (L − 1))); 0 = no limit
  carry() {
    const c = CRT_num(this.def.carry, 0);
    return c > 0 ? c * (1 + 0.02 * (this.level - 1)) : 0;
  }

  // ── stats ──────────────────────────────────────────────────────────────────────────────────
  setLevel(level, fill = false) {
    const L = clamp(Math.floor(CRT_num(level, 1)), 1, CRT_MAX_LEVEL), def = this.def;
    const oldMax = this.maxHp;
    this.level = L;
    const F = this.form();
    // v5: Seelenstärke (G.magic.elemHpMult) on elementals; a spirit wolf × its spiritPower
    this.maxHp = Math.max(1, Math.round(def.hp * (1 + 0.06 * (L - 1)) * (this.alpha ? CRT_ALPHA_HP : 1) *
      (F ? CRT_num(F.hpMult, 1) * CRT_magicMult('elemHpMult') : 1) * (this.transient ? CRT_num(this.spiritPower, 1) : 1)));
    this.maxStamina = Math.round(def.stamina * (1 + 0.03 * (L - 1)));
    if (fill) { this.hp = this.maxHp; this.stamina = this.maxStamina; }
    else {
      if (this.maxHp > oldMax && this.alive) this.hp += this.maxHp - oldMax;
      if (this.hp > this.maxHp) this.hp = this.maxHp;
      if (this.stamina > this.maxStamina) this.stamina = this.maxStamina;
    }
  }

  xpToNext() { return 50 + 45 * this.level; }

  displayName() { return this.tamed && this.name ? this.name : (this.alpha ? 'Alpha-' + this.def.name : this.def.name); }

  // Turns this animal into an alpha beast (or back). Stats follow through setLevel() / dmgValue(), so they survive
  // level changes; the look (scale, coat, eyes) is the system's business.
  setAlpha(on, fill = true) {
    const def = this.def;
    this.alpha = !!on;
    this.scl = this.alpha ? CRT_ALPHA_SCALE : 1;
    this.rad = def.radius * this.scl;
    this.hgt = def.height * this.scl;
    this.atkR = def.attackRange + (this.rad - def.radius);
    this.fitsDoor = this._realHalf() <= CRT_doorHalf() - 0.01;
    this.setLevel(this.level, fill);
  }

  // ── v4: elemental form (§21.6.1) ────────────────────────────────────────────────────────────
  // The ELEMENTALS entry of this animal's form, or null.
  form() {
    if (!this.elem || typeof ELEMENTALS === 'undefined') return null;
    const F = ELEMENTALS[this.species];
    return F && F.id === this.elem ? F : null;
  }

  // Binds the animal into its elemental form (id = ELEMENTALS[species].id) — or back to normal (null). Like setAlpha:
  // scale (body circle, height, reach, door fit), hp × hpMult (keepRatio: hp keeps its share of the maximum), look.
  setElem(id, keepRatio = true) {
    const F = id && typeof ELEMENTALS !== 'undefined' ? ELEMENTALS[this.species] : null;
    if (id && (!F || F.id !== id)) return false;
    const ratio = this.maxHp > 0 ? clamp(this.hp / this.maxHp, 0, 1) : 1;
    this.elem = F ? F.id : null;
    const def = this.def;
    this.scl = F ? CRT_num(F.scale, 1) : (this.alpha ? CRT_ALPHA_SCALE : 1);
    if (!(this.scl > 0)) this.scl = 1;
    this.rad = def.radius * this.scl;
    this.hgt = def.height * this.scl;
    this.atkR = def.attackRange + (this.rad - def.radius);
    this.fitsDoor = this._realHalf() <= CRT_doorHalf() - 0.01;
    this.setLevel(this.level, false);
    if (keepRatio) this.hp = Math.max(this.alive ? 1 : 0, Math.round(this.maxHp * ratio * 100) / 100);
    if (this.hp > this.maxHp) this.hp = this.maxHp;
    this.model.group.scale.setScalar(this.scl);
    if (F && !this._elemFx && typeof Models !== 'undefined' && typeof Models.elementalLook === 'function') {
      try { this._elemFx = Models.elementalLook(this.model, F.id) || null; } catch (err) { this._elemFx = null; }
      if (this._elemFx && typeof this._elemFx.update !== 'function') this._elemFx = null;
    }
    return true;
  }

  // Movement speed factor: the form's speedMult × the frost slow (AI _go and the rider's drive).
  speedMult() {
    const F = this.form();
    return (F ? CRT_num(F.speedMult, 1) : 1) * (this.slowT > 0 ? this.slowK : 1);
  }

  // Can the player ride it? Elementals need no saddle (the Schatten-Fenrir included) — v6: unless their form says
  // rideable: false (Runen-Titan); the Fels-Troll is never ridden.
  canRide() {
    if (!this.alive || !this.tamed) return false;
    if (this.elem) { const F = this.form(); return !!F && F.rideable !== false; }
    return !!this.def.rideable && this.saddled;
  }

  // def.dmg scaled by level; tamed creatures additionally by the player's beastmaster skill.
  // v5: × G.magic.elemDmgMult() for an elemental (Seelenstärke), × spiritPower for a spirit wolf.
  dmgValue() {
    let v = this.def.dmg * (1 + 0.05 * (this.level - 1)) * (this.alpha ? CRT_ALPHA_DMG : 1);
    if (this.elem && this.form()) v *= CRT_magicMult('elemDmgMult');
    if (this.transient) v *= CRT_num(this.spiritPower, 1);
    return this.tamed ? v * CRT_beastBonus() : v;
  }

  acceptsFood(itemId) {
    const t = TAME_FOOD[this.def.diet];
    return !!(t && t[itemId] > 0);
  }

  // Slot index of the most valuable accepted food in the inventory (-1 if none).
  bestFoodSlot() {
    const t = TAME_FOOD[this.def.diet], slots = this.inv.slots;
    if (!t) return -1;
    let best = -1, bv = 0;
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i];
      if (s && t[s.id] > bv) { bv = t[s.id]; best = i; }
    }
    return best;
  }

  getSeatPosition(target) {
    const t = target || new THREE.Vector3();
    this.model.group.rotation.y = this.yaw;
    return this.model.seat.getWorldPosition(t);
  }

  conscious() { return this.alive && this.state !== 'unconscious'; }

  // ── steering primitives ────────────────────────────────────────────────────────────────────
  _turnToward(yaw, rate, dt) {
    let d = angleDiff(this.yaw, yaw);
    const m = rate * dt;
    // the short way round is barred by timber (see _structResolve): take the long way
    if (this.turnBlkT > 0) {
      this.turnBlkT -= dt;
      if (d * this.turnBlk > 0 && (d > 0.5 || d < -0.5)) d += d > 0 ? -Math.PI * 2 : Math.PI * 2;
    }
    this.yaw += d > m ? m : (d < -m ? -m : d);
    if (this.yaw > 50 || this.yaw < -50) this.yaw = angleDiff(0, this.yaw);
    return d;
  }

  // Turns on the spot towards a direction; returns the remaining signed angle.
  _face(dx, dz, dt, mul = 1) {
    if (dx === 0 && dz === 0) return 0;
    return this._turnToward(Math.atan2(dx, dz), this.def.turnSpeed * mul, dt);
  }

  // May this animal not go to (x, z)? Terrain rules (CRT_blocked) for everybody; wild animals additionally respect
  // the border of the village's safe zone (tamed ones come and go as they please).
  _noGo(x, z, wade, gy, run) {
    if (CRT_blocked(x, z, wade, gy, run)) return true;
    return !this.tamed && CRT_zone.on && CRT_safeStep(x, z, this.pos.x, this.pos.z);
  }

  // Finds a walkable heading near baseYaw; returns the yaw offset to apply (0 = straight ahead is fine).
  // Near buildings a heading also has to be free of timber for a body length, for the body's full width (three
  // knee-high rays: the centre line and both flanks; never further than the current goal), with finer offsets first:
  // the animal lines itself up with a doorway and steers along a wall towards its end / an open door instead of
  // grinding into it. If every heading meets timber (inside a hut) only the terrain counts — the collider slides it.
  _probe(baseYaw, wade) {
    const p = this.pos, L = this.def.radius + 1.6 + this.speed * 0.4, gy = this.groundY;
    const sb = this._structNear();
    let Ls = this.bodyE.front * this.scl + 0.6 + this.speed * 0.3;
    if (this.goalD < Ls) Ls = this.goalD;
    if (sb && Ls > 0.2) {
      const side = this.avoidSide;
      for (let i = 0; i < CRT_AVOID_B.length; i++) {
        const off = CRT_AVOID_B[i];
        let a = baseYaw + off * side;
        if (!this._noGo(p.x + Math.sin(a) * L, p.z + Math.cos(a) * L, wade, gy, L) && this._bodyRayFree(a, Ls)) return off * side;
        if (off > 0) {
          a = baseYaw - off * side;
          if (!this._noGo(p.x + Math.sin(a) * L, p.z + Math.cos(a) * L, wade, gy, L) && this._bodyRayFree(a, Ls)) { this.avoidSide = -side; return -off * side; }
        }
      }
    }
    const side = this.avoidSide;
    for (let i = 0; i < CRT_AVOID.length; i++) {
      const off = CRT_AVOID[i];
      let a = baseYaw + off * side;
      if (!this._noGo(p.x + Math.sin(a) * L, p.z + Math.cos(a) * L, wade, gy, L)) return off * side;
      if (off > 0) {
        a = baseYaw - off * side;
        if (!this._noGo(p.x + Math.sin(a) * L, p.z + Math.cos(a) * L, wade, gy, L)) { this.avoidSide = -side; return -off * side; }
      }
    }
    return Math.PI;
  }

  // Is heading a free of structures for Ls metres along the centre line and both flanks (knee height)?
  _bodyRayFree(a, Ls) {
    const bl = G.building, p = this.pos, sx = Math.sin(a), sz = Math.cos(a), be = this.bodyE, s = this.scl;
    const hy = p.y + clamp(this.hgt * 0.45, 0.7, 1.6);
    if (bl.raycast(p.x, hy, p.z, sx, 0, sz, Ls) !== Infinity) return false;
    const hw = be.hw * s, cr = Math.max(0.2, hw * 0.5), w = Math.max(hw, Math.max(hw - cr, hw * 0.55) + cr) * 0.95;
    for (let k = -1; k <= 1; k += 2) {
      if (bl.raycast(p.x - sz * w * k, hy, p.z + sx * w * k, sx, 0, sz, Ls) !== Infinity) return false;
    }
    return true;
  }

  // ── the whole body against structures ──────────────────────────────────────────────────────
  // Is any built structure close enough to matter (spatial-hash cells under snout, centre and tail)? Cheap early-out.
  _structNear() {
    const b = G.building;
    if (!b || typeof b.collide !== 'function' || typeof b.raycast !== 'function' || !b.pieces || !b.pieces.length) return false;
    const h = b._hash;
    if (!h || typeof h.get !== 'function' || typeof BLD_key !== 'function') return true;
    const p = this.pos, be = this.bodyE, s = this.scl, fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    const f = be.front * s + 0.5, r = be.rear * s + 0.5;
    return !!(h.get(BLD_key(p.x, p.z)) || h.get(BLD_key(p.x + fx * f, p.z + fz * f)) || h.get(BLD_key(p.x - fx * r, p.z - fz * r)));
  }

  // Pushes the whole body — a row of circles of the body's half width from tail to snout tip — out of walls, window
  // walls, closed doors, door frames, palisades, stations and deck flanks (G.building.collide). Every push moves the
  // whole animal. Returns 0 (nothing touched), 1 (pushed clear) or 2 (still wedged: the last of 6 passes still had to
  // push by more than 3 cm). The two ends get two extra "corner" circles (radius cr, cr ≥ 0.2: smaller probes count as
  // points in collide) whose tips reach the full front / rear extent at a lateral offset cl — a head turned aside
  // (idle look, snout swing) keeps its full reach, so the ends are squared off instead of round.
  // Passing an open doorway (dwOn, see _doorway / _go) the body squeezes to the opening: the safety margin
  // CRT_BODY_PAD may shrink away (never below the real half width) and the corners reach exactly the half width — a
  // bear (real half width 0.62 m) fits the 1.3 m opening.
  _bodyCollide() {
    const be = this.bodyE, s = this.scl;
    let hw = be.hw * s, sq = false;
    if (this.dwOn) { const q = CRT_doorHalf() - 0.012; if (hw > q) { hw = Math.max(q, this._realHalf()); sq = true; } }
    const a0 = hw - be.rear * s, len = be.front * s - hw - a0;
    const cr = Math.max(0.2, hw * 0.5), cl = sq ? hw - cr : Math.max(hw - cr, hw * 0.55);
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    const n = len > 1e-3 ? Math.ceil(len / (hw * 1.2)) : 0, st = n > 0 ? len / n : 0;
    const af = be.front * s - cr, ar = cr - be.rear * s;
    let res = 0;
    for (let pass = 0; pass < 6; pass++) {
      this._bmax = 0;
      // snout corners first, then the row from snout to tail, then the rear corners
      this._bodySample(af, cl, cr, fx, fz);
      this._bodySample(af, -cl, cr, fx, fz);
      for (let i = n; i >= 0; i--) this._bodySample(a0 + st * i, 0, hw, fx, fz);
      this._bodySample(ar, cl, cr, fx, fz);
      this._bodySample(ar, -cl, cr, fx, fz);
      if (this._bmax === 0) return res;
      res = 1;
    }
    return this._bmax > 0.0009 ? 2 : 1;
  }

  // One body circle at axial offset o / lateral offset l: pushed out → the whole animal moves (_bmax: largest push²).
  _bodySample(o, l, r, fx, fz) {
    const p = this.pos, q = CRT_bv, x = p.x + fx * o - fz * l, z = p.z + fz * o + fx * l;
    q.set(x, p.y, z);
    if (!G.building.collide(q, r)) return;
    const dx = q.x - x, dz = q.z - z, m = dx * dx + dz * dz;
    p.x += dx; p.z += dz;
    if (m > this._bmax) this._bmax = m;
  }

  // Real half width of the body (scaled, without the safety margin CRT_BODY_PAD).
  _realHalf() { return Math.max(0.05, this.bodyE.hw - CRT_BODY_PAD) * this.scl; }

  // Full resolve after a move / turn (x0, z0, ya0: the pose at the start of the frame — clear of timber; ex, ez: where
  // the step meant to end). If a turn on the spot wedged the body between two structures, the turn is undone and for a
  // moment the animal turns the long way round instead (_turnToward) — through the room, not the wall.
  // A push of more than CRT_POP that carried the body THROUGH the timber (a turn plus a step put one body circle past
  // the middle of a wall, which then pushes it out on the far side — and every push moves the whole animal) is undone
  // as well: back to the start pose, which was clear; the turn counts as barred.
  _structResolve(x0, z0, ya0, ex, ez) {
    const p = this.pos;
    let r = this._bodyCollide();
    if (r === 2 && ya0 === ya0 && this.yaw !== ya0) {
      this._turnBarred(ya0, this.yaw);
      this.yaw = ya0; this.yawVel = 0;
      r = this._bodyCollide();
    }
    if (r > 0) {
      const qx = p.x - ex, qz = p.z - ez;
      if (qx * qx + qz * qz > CRT_POP * CRT_POP && this._crossed(x0, z0, ya0)) {
        const rx = p.x, rz = p.z, ry = this.yaw;
        p.x = x0; p.z = z0;
        if (ya0 === ya0) this.yaw = ya0;
        this._bodyCollide();
        const mx = p.x - x0, mz = p.z - z0;
        if (mx * mx + mz * mz < 0.01) {
          if (ya0 === ya0 && ry !== ya0) this._turnBarred(ya0, ry);
          this.speed = 0; this.kx = 0; this.kz = 0; this.yawVel = 0;
        } else { p.x = rx; p.z = rz; this.yaw = ry; }     // the start pose was not clear either (a door shut on it …)
      }
    }
    this._ayaw = this.yaw;
    return r > 0;
  }

  // A turn from yaw a to yaw b met timber: for a moment the animal turns the long way round (_turnToward); barred both
  // ways round (body across a corner): a few steps along its own axis first (wedge, see _go).
  _turnBarred(a, b) {
    const sg = angleDiff(a, b) > 0 ? 1 : -1;
    if (this.turnBlkT > 0 && sg !== this.turnBlk) { this.wedgeT = 0.8; this.wedgeDir = this.speed < 0 ? -1 : 1; this.turnBlkT = 0; }
    else { this.turnBlk = sg; this.turnBlkT = 1.2; }
  }

  // Did the body pass through a structure between the pose (x0, z0, ya0) and now? Rays at mid-body height from the old
  // centre to the new one, and along the paths of the snout and of the tail.
  _crossed(x0, z0, ya0) {
    const b = G.building, p = this.pos, be = this.bodyE, s = this.scl;
    const y = p.y + Math.min(be.midY * s, 2.0), hy = p.y + Math.min(be.headY * s, 2.4);
    if (CRT_segHit(b, x0, z0, p.x, p.z, y)) return true;
    const a = ya0 === ya0 ? ya0 : this.yaw, hw = be.hw * s, cr = Math.max(0.2, hw * 0.5);
    const af = be.front * s - cr, ar = be.rear * s - cr;
    const s0 = Math.sin(a), c0 = Math.cos(a), s1 = Math.sin(this.yaw), c1 = Math.cos(this.yaw);
    if (CRT_segHit(b, x0 + s0 * af, z0 + c0 * af, p.x + s1 * af, p.z + c1 * af, hy)) return true;
    return CRT_segHit(b, x0 - s0 * ar, z0 - c0 * ar, p.x - s1 * ar, p.z - c1 * ar, y);
  }

  // The open doorway the body passes through right now, or null: its body line (tail tip to snout tip — and, when
  // `ahead` > 0, that much further on) crosses the plane of an open door frame within the opening (plus a little).
  // Sets _dwNx/_dwNz (unit normal of the door plane), _dwLz (centre's signed distance from the plane along it), _dwLx
  // (centre's lateral offset from the opening's middle), _dwAz (cosine between facing and normal), _dwX/_dwZ (middle).
  _doorway(ahead) {
    const b = G.building, h = b ? b._hash : null;
    if (!h || typeof h.get !== 'function' || typeof BLD_key !== 'function') return null;
    const p = this.pos, list = h.get(BLD_key(p.x, p.z));
    if (!list) return null;
    const be = this.bodyE, s = this.scl, fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), half = CRT_doorHalf();
    for (let i = 0; i < list.length; i++) {
      const q = list[i], def = q._def;
      if (!def || !def.door || !(q._doorT >= 0.5)) continue;               // (a closed door is a wall)
      const dy = p.y - q.pos.y;
      if (dy > 1.2 || dy < -1.2) continue;
      const c = q._c, sn = q._s, dx = p.x - q.pos.x, dz = p.z - q.pos.z;
      const lx = dx * c - dz * sn, lz = dx * sn + dz * c;
      if (lx > 2.2 || lx < -2.2 || lz > 3.5 || lz < -3.5) continue;
      const ax = fx * c - fz * sn, az = fx * sn + fz * c;
      const zf = lz + az * (be.front * s + ahead), zr = lz - az * be.rear * s;
      let cx;
      if ((zf > 0) !== (zr > 0)) {                                          // the body line crosses the plane: where?
        const k = zf - zr;
        const t = k > 1e-6 || k < -1e-6 ? -zr / k : 0.5;
        cx = lx - ax * be.rear * s + ax * (be.front * s + ahead + be.rear * s) * t;
      } else if (lz < 0.15 && lz > -0.15) cx = lx;                           // lying in the opening
      else continue;
      if (cx > half + 0.3 || cx < -half - 0.3) continue;
      this._dwNx = sn; this._dwNz = c; this._dwLx = lx; this._dwLz = lz; this._dwAz = az;
      this._dwX = q.pos.x; this._dwZ = q.pos.z;
      return q;
    }
    return null;
  }

  // After model.update(): the attack lunge (and the flinch of 'hurt') slides the model's body pivot along its axis —
  // with timber in front of the snout (behind the tail) it only goes as far as there is room. Three rays: snout tip
  // at head height, both front corners at mid-body height. Only while the pivot is displaced and a structure is near.
  _clampLunge() {
    const bp = this._bpiv;
    if (!bp) return;
    const z = bp.position.z;
    if (z < 0.004 && z > -0.004) return;
    if (!this._structNear()) return;
    const b = G.building, be = this.bodyE, s = this.scl, p = this.pos;
    const dir = z > 0 ? 1 : -1, ux = Math.sin(this.yaw) * dir, uz = Math.cos(this.yaw) * dir;
    const want = (z > 0 ? z : -z) * s, back = 0.06, maxT = want + back + 0.02;
    const ext = (dir > 0 ? be.front : be.rear) * s, tip = ext - back;
    let t = b.raycast(p.x + ux * tip, p.y + Math.min(dir > 0 ? be.headY * s : be.midY * s, 2.6), p.z + uz * tip, ux, 0, uz, maxT);
    // the corner circles of _bodyCollide reach the full extent at the lateral offset cl
    const hwS = be.hw * s, cr = Math.max(0.2, hwS * 0.5), cl = Math.max(hwS - cr, hwS * 0.55), my = p.y + Math.min(be.midY * s, 2.6);
    for (let k = -1; k <= 1; k += 2) {
      const ox = p.x + ux * tip + uz * cl * k, oz = p.z + uz * tip - ux * cl * k;
      const u = b.raycast(ox, my, oz, ux, 0, uz, maxT);
      if (u < t) t = u;
    }
    if (t === Infinity) return;
    const allow = t - back - 0.01;
    if (allow < want) bp.position.z = allow > 0 ? dir * allow / s : 0;
  }

  // AI locomotion: turn towards a world direction (plus the current avoidance offset) and approach the wanted speed.
  // goalD (optional): how far away the goal is — the structure look-ahead never reaches beyond it.
  _go(dt, dirX, dirZ, want, full, wade, goalD = Infinity) {
    const def = this.def;
    this.goalD = goalD;
    const sm = this.elem || this.slowT > 0 ? this.speedMult() : 1;   // v4: elemental form / frost slow
    if (sm !== 1) want *= sm;
    if ((this.dwOn || want > 0.01) && this._doorGo(dt, dirX, dirZ, want, full, wade)) return;
    if (this.wedgeT > 0) {
      // wedged between structures (see _structResolve): no turning — a few steps along its own axis (forward, or
      // back if that is barred too) until there is room to turn
      this.wedgeT -= dt;
      if (this.blocked) this.wedgeDir = -this.wedgeDir;
      this.wantMove = want > 0.01;
      this.speed = damp(this.speed, this.wantMove ? def.walkSpeed * 0.5 * this.wedgeDir : 0, 6, dt);
      this.running = false;
      this._advance(dt, wade, full);
      if (this.wedgeT <= 0 && this.speed < 0) this.speed = 0;
      return;
    }
    let diff = 0;
    if (want > 0.01 && (dirX !== 0 || dirZ !== 0)) {
      this.baseYaw = Math.atan2(dirX, dirZ);
      this.wantMove = true;
      diff = this._turnToward(this.baseYaw + this.avoid, def.turnSpeed, dt);
    } else {
      want = 0;
      this.wantMove = false;
    }
    const ad = diff < 0 ? -diff : diff;
    const align = ad > 1.7 ? 0.12 : (ad > 0.5 ? 1 - (ad - 0.5) * 0.7 : 1);
    const target = want * align;
    this.speed = damp(this.speed, target, target > this.speed ? CRT_AI[this.species].accel : 7, dt);
    if (target === 0 && this.speed < 0.03) this.speed = 0;
    this.running = this.speed > def.walkSpeed * 1.35 * sm;
    this._advance(dt, wade, full);
  }

  // Through an open doorway: once the body is in the opening (or its snout is about to enter it while the goal lies on
  // the other side) the animal lines itself up with the doorway's axis — the nearer of the two directions, so the
  // turn never sweeps the head or the tail into the frame — and walks straight along it towards the goal's side
  // (backwards, if it faces the other way) until the whole body is through. dwOn also squeezes the collision body
  // to the opening (_bodyCollide). Stuck for 1.5 s (barred, or the turn does not come free): the other way out.
  // Returns true when it moved the animal this frame.
  _doorGo(dt, dirX, dirZ, want, full, wade) {
    const moving = want > 0.01 && (dirX !== 0 || dirZ !== 0);
    if (!this._structNear()) { this.dwOn = false; return false; }
    let q = this._doorway(0);
    if (!q && moving) {
      q = this._doorway(0.8);
      if (q && (dirX * this._dwNx + dirZ * this._dwNz) * this._dwLz >= 0) q = null;   // the goal lies on its own side
    }
    if (!q) { this.dwOn = false; return false; }
    const gs = moving ? (dirX * this._dwNx + dirZ * this._dwNz) / Math.sqrt(dirX * dirX + dirZ * dirZ) : 0;
    if (!this.dwOn) { this.dwOn = true; this.dwT = 0; this.dwSg = moving ? (gs >= 0 ? 1 : -1) : (this._dwLz >= 0 ? 1 : -1); }
    if (!moving) return false;                                  // standing in the doorway: the squeeze stays on
    const def = this.def;
    if (gs * this.dwSg < -0.7) { this.dwSg = -this.dwSg; this.dwT = 0; }   // the goal went over to the other side
    const nx = this._dwNx, nz = this._dwNz, face = this._dwAz >= 0 ? 1 : -1, sp = this.dwSg * face;
    // pure pursuit onto the axis (the door frame centres the body anyway); reversing: the tail leads
    let fx = nx * this.dwSg * 1.5 - nz * this._dwLx * 0.5, fz = nz * this.dwSg * 1.5 + nx * this._dwLx * 0.5;
    if (sp < 0) { fx = -fx; fz = -fz; }
    this.turnBlkT = 0; this.wedgeT = 0; this.avoid = 0;
    this.baseYaw = Math.atan2(fx, fz);
    this.wantMove = true;
    const y0 = this.yaw, diff = this._turnToward(this.baseYaw, def.turnSpeed, dt), ad = diff < 0 ? -diff : diff;
    const top = Math.min(want, def.walkSpeed * (sp > 0 ? 1.1 : 0.6));
    // not lined up yet: turn first (creeping along its own axis only while the turn will not come free)
    const tgt = ad > 0.45 ? (this.dwT > 0.6 ? top * 0.35 : 0) : top * (1 - ad * 1.5);
    this.speed = damp(this.speed, tgt * (sp < 0 ? -1 : 1), 6, dt);
    this.running = false;
    this._advance(dt, wade, full);
    const turned = angleDiff(y0, this.yaw);
    if (this.blocked || (ad > 0.45 && turned < 1e-4 && turned > -1e-4)) {
      this.dwT += dt;
      if (this.dwT > 1.5) { this.dwSg = -this.dwSg; this.dwT = 0; }
    } else if (this.dwT > 0) this.dwT = Math.max(0, this.dwT - dt * 0.5);
    return true;
  }

  // Integrates position (forward speed + knockback), blocks at deep water / cliffs, collides, follows the ground.
  _advance(dt, wade, full) {
    const p = this.pos, w = G.world;
    let vx = this.kx, vz = this.kz;
    if (this.speed !== 0) { vx += Math.sin(this.yaw) * this.speed; vz += Math.cos(this.yaw) * this.speed; }
    this.blocked = false;
    const moving = vx !== 0 || vz !== 0;
    // structures: only when one is near, and only if the body moved / turned (or it is a full update)
    const ya0 = this._ayaw, ya1 = this.yaw;
    const sN = (moving || full || ya1 !== ya0) && this._structNear();
    const x0 = p.x, z0 = p.z;
    let wx = 0, wz = 0, wr = 0;                            // the wanted step (for "blocked by timber")
    let nx = x0, nz = z0;
    if (moving) {
      const sx = vx * dt, sz = vz * dt, run = Math.sqrt(sx * sx + sz * sz);
      wx = sx; wz = sz; wr = run;
      if (run > 1e-6) {
        nx = x0 + sx; nz = z0 + sz;
        // final fix: on the wings (glide, wild glide-leap) the body's own height counts, not the ground below it — deep
        // water under the wings never blocks (a griffin glides off the coast; landing there swims / dismounts as
        // usual) and only terrain rising steeply above the body is a wall. A blocked glide ends (no hovering).
        // (Jumps and leaps keep the ground rules: no horse jumps into the sea.)
        const air = this.air > 0 && (this.gliding || this.flight);
        const gy = air ? p.y : this.groundY, wd = air ? 1e9 : wade;
        if (this._noGo(nx, nz, wd, gy, run)) {
          this.blocked = true;
          if (!this._noGo(nx, z0, wd, gy, run)) nz = z0;
          else if (!this._noGo(x0, nz, wd, gy, run)) nx = x0;
          else { nx = x0; nz = z0; }
          this.speed *= Math.max(0, 1 - 6 * dt);
          this.kx = 0; this.kz = 0;
          if (air && this.gliding && nx === x0 && nz === z0) this.gliding = false;
        }
      }
      if (this.kx !== 0 || this.kz !== 0) {
        const k = Math.exp(-5 * dt);
        this.kx *= k; this.kz *= k;
        if (this.kx * this.kx + this.kz * this.kz < 0.01) { this.kx = 0; this.kz = 0; }
      }
    }
    // A gallop / charge / knock-back covers more than a wall's thickness per frame at low frame rates, and a turn
    // swings snout and tail by up to a metre: go in slices — translation and turn together, no body point moving more
    // than `slice` per slice — and collide after each one, so nothing is skipped (the last slice is resolved below).
    // Near structures always (far LOD steps of 0.3 s included), elsewhere only on full updates (trees and rocks).
    const ex = nx, ez = nz;                                // where the step means to end (before any push)
    {
      const dx = nx - x0, dz = nz - z0, run = Math.sqrt(dx * dx + dz * dz);
      const dyaw = sN && ya0 === ya0 ? angleDiff(ya0, ya1) : 0;
      const be = this.bodyE, ext = (be.front > be.rear ? be.front : be.rear) * this.scl;
      const sweep = run + (dyaw < 0 ? -dyaw : dyaw) * ext, slice = this.collR * 0.6;
      const n = (sN || full) && sweep > slice ? Math.min(32, Math.ceil(sweep / slice)) : 1;
      if (n > 1) {
        const ix = dx / n, iz = dz / n, iy = dyaw / n;
        for (let i = 1; i < n; i++) {
          p.x += ix; p.z += iz;
          if (iy !== 0) this.yaw = ya0 + iy * i;
          if (full) w.collide(p, this.collR);
          if (sN) this._bodyCollide();
        }
        this.yaw = ya1;
        nx = p.x + ix; nz = p.z + iz;
      }
      p.x = nx; p.z = nz;
    }
    if (full) w.collide(p, this.collR);
    if (sN) {
      if (this._structResolve(x0, z0, ya0, ex, ez) && wr > 1e-6) {
        // timber took (nearly) all of the step: blocked — and a knock-back into the wall ends there
        const prog = ((p.x - x0) * wx + (p.z - z0) * wz) / wr;
        if (prog < wr * 0.3) { this.blocked = true; this.kx = 0; this.kz = 0; }
      }
    } else this._ayaw = this.yaw;
    let h = w.getHeight(p.x, p.z);
    // decks count as ground for every animal (wild and sleeping ones included: no wolf wading through the planks)
    const bl = G.building;
    if (bl && typeof bl.getFloorHeight === 'function') { const f = bl.getFloorHeight(p.x, p.z, p.y); if (f > h) h = f; }
    if (!(h === h)) h = this.groundY;
    const g0 = this.groundY;
    this.groundY = h;
    if (this.air > 0 || this.airV > 0) {
      // v6 fix: a glider keeps its absolute altitude — ground falling away below the spread wings lengthens the glide
      // (Sturm-Greif: ≥ 1.5 s down a slope → landing lightning); rising ground meets it sooner. ±4 m/step guards teleports.
      if ((this.gliding || this.flight) && g0 === g0) { const dg = g0 - h; if (dg > -4 && dg < 4) this.air += dg; }
      this.airV -= 24 * dt;
      if (this.gliding && this.airV < -this.glideFall) this.airV = -this.glideFall;   // v6: spread wings
      this.air += this.airV * dt;
      if (this.air <= 0) { this.air = 0; this.airV = 0; this.landed = true; }
      p.y = h + this.air;
    } else {
      const dy = h - p.y;
      p.y = dy > 3 || dy < -3 ? h : damp(p.y, h, 18, dt);
    }
    this.model.group.rotation.y = this.yaw;
  }

  // ── riding ─────────────────────────────────────────────────────────────────────────────────
  // Ridden: move in world direction (dirX, dirZ) (length 0..1) with species-specific speed / turn inertia;
  // sprint = gallop (costs stamina). Deep water and cliffs stop the mount; shallow fords are fine.
  drive(dt, dirX, dirZ, sprint) {
    if (!(dt > 0) || !this.alive || this.state === 'unconscious') return;
    this._driven = true;
    const def = this.def, R = CRT_RIDE[this.species] || CRT_RIDE.generic, A = CRT_AI[this.species];
    // v4: elemental form (speedMult) and frost slow scale walk AND gallop; a freeGallop form gallops for free
    // v6 (§23.14.5): companion levels add 0.4 % ride speed each
    const F = this.form(), sm = this.speedMult(), grow = 1 + 0.004 * (this.level - 1), walk = R.walk * sm * grow, run = def.runSpeed * sm * grow;
    dirX = CRT_num(dirX, 0); dirZ = CRT_num(dirZ, 0);
    let len = Math.sqrt(dirX * dirX + dirZ * dirZ);
    if (len > 1) { dirX /= len; dirZ /= len; len = 1; }
    const airborne = this.air > 0;
    const charging = this.chargeT > 0 && this.stompT <= 0;           // v6: Ernte-Stoß / Eis-Ansturm (straight on, full tilt)
    const steer = len > 0.05 && this.stompT <= 0;
    const moving = steer || charging;

    if (this.exhausted && this.stamina > this.maxStamina * 0.25) this.exhausted = false;
    const gallop = steer && !!sprint && !this.exhausted && this.stamina > 0;

    // v6: gliding (griffin, Space held while falling — see mountAbilityHeld): wings carry the speed, stamina drains
    if (airborne && this.gliding) {
      const GA = CRT_ability(this.species);
      this.glideT += dt;
      this.stamina -= CRT_num(GA && GA.drain, 8) * dt;
      this.staminaDelay = 1.2;
      if (this.stamina <= 0) { this.stamina = 0; this.gliding = false; }
      if (this.speed < run * 0.8) this.speed = run * 0.8;
      this.glideSndT -= dt;
      if (this.glideSndT <= 0) { this.glideSndT = 1; CRT_sound('glide', this.pos, 0.8); }
    }

    // turning with angular inertia (bang-bang with braking → no overshoot)
    let diff = 0, rate = 0;
    if (steer) {
      diff = angleDiff(this.yaw, Math.atan2(dirX, dirZ));
      const ad = diff < 0 ? -diff : diff;
      const speedK = this.speed > walk ? lerp(1, R.gallopTurn, clamp((this.speed - walk) / Math.max(0.1, run - walk), 0, 1)) : 1;
      const maxRate = R.turn * speedK * (airborne ? (this.gliding ? 0.7 : 0.35) : 1);
      rate = Math.min(maxRate, Math.sqrt(2 * R.angAcc * ad)) * (diff < 0 ? -1 : 1);
    }
    const dv = rate - this.yawVel, av = R.angAcc * (moving ? 1 : 1.6) * dt;
    this.yawVel += dv > av ? av : (dv < -av ? -av : dv);
    let dyaw = this.yawVel * dt;
    if (steer && diff !== 0 && dyaw / diff > 1) { dyaw = diff; this.yawVel = 0; }
    this.yaw += dyaw;
    if (this.yaw > 50 || this.yaw < -50) this.yaw = angleDiff(0, this.yaw);

    // speed with linear inertia
    if (!airborne) {
      const ad = diff < 0 ? -diff : diff;
      if (charging) {
        // the charge ignores stamina and the pack's load: run speed × A.speed, reached quickly
        const CA = CRT_ability(this.species);
        let target = run * CRT_num(CA && CA.speed, 1.5);
        if (this.groundY < WATER_LEVEL - 0.35) target *= 0.6;
        if (target > this.speed) this.speed = Math.min(target, this.speed + R.accel * 2.5 * dt);
        else this.speed = Math.max(target, this.speed - R.decel * dt);
      } else {
        const align = steer ? clamp(1.3 - ad / 1.3, Math.min(R.pivot, 1), 1) : 0;
        let top = gallop ? run : walk;
        const cap = this.carry();
        if (cap > 0 && this.inv.weight() > cap) top *= 0.55;                   // overloaded pack animal
        if (this.groundY < WATER_LEVEL - 0.35) top *= 0.6;                     // wading
        const target = top * len * align;
        if (target > this.speed) this.speed = Math.min(target, this.speed + R.accel * dt);
        else this.speed = Math.max(target, this.speed - R.decel * (moving ? 1 : 1.25) * dt);
      }
    }
    if (gallop && !charging && this.speed > walk * 1.05 && !(F && F.freeGallop)) {
      this.stamina -= R.drain / CRT_beastBonus() * dt;         // Bestienmeister: mounts last longer at the gallop
      this.staminaDelay = 1.2;
      if (this.stamina <= 0) { this.stamina = 0; this.exhausted = true; }
    }
    this.running = this.speed > walk * 1.12;
    this.wantMove = moving;
    this.avoid = 0;
    const p = this.pos, x0 = p.x, z0 = p.z;
    this._advance(dt, A.wade, true);
    if (this.blocked) {
      // Deep water / a cliff ahead: sliding along the edge keeps a slow walk, a dead stop is a dead stop
      // (no treading on the spot, no creeping further in).
      const mx = p.x - x0, mz = p.z - z0;
      if (mx * mx + mz * mz > 0.09 * dt * dt) { if (this.speed > 1.2) this.speed = Math.max(1.2, this.speed - R.decel * 3 * dt); }
      else this.speed = Math.max(0, this.speed - R.decel * 4 * dt);
    }
  }
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Overhead bar set: one pooled billboard sprite with its own small canvas (name tag, hp, torpor, taming).
// Redrawn only when a displayed value changes.
// ─────────────────────────────────────────────────────────────────────────────────────────────
class CRT_Bar {
  constructor() {
    const cv = document.createElement('canvas');
    // final fix: 512 wide (was 256) — long v6 names („Gepanzerter Eis-Keiler · St. 12“, „Alpha-Troll · St. 14“) keep a
    // readable font instead of shrinking to 13 px and clipping the level; the gauges stay 184 px in the middle
    cv.width = CRT_BAR_W; cv.height = 128;
    this.canvas = cv;
    this.ctx = cv.getContext('2d');
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    this.tex = tex;
    this.mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, toneMapped: false });
    this.sprite = new THREE.Sprite(this.mat);
    this.sprite.center.set(0.5, 0);
    this.sprite.visible = false;
    this.sprite.renderOrder = 30;
    this.owner = null;
    this.base = 1; this.k = 0;
    this.hp = -1; this.tor = -1; this.tame = -1; this.lv = -1; this.nm = null; this.tm = false; this.md = ''; this.el = null;
    this.st = ''; this.lc = ''; this.tp = '';   // v6: stance, level colour, temperament (redraw signature)
    this.plain = false;                         // v6: shown only because the animal is near (fades 26–30 m)
    this.range = CRT_BAR_RANGE;
    this.fs = 0; this.tx0 = 0; this.tx1 = 0;
  }

  attach(c) {
    this.owner = c;
    c.bar = this;
    this.hp = -1;                       // force a redraw
    this.base = clamp(0.72 + c.def.height * 0.26, 0.95, 1.95) * 1.75 * (c.alpha ? 1.45 : 1);     // an alpha's tag reads from afar
    this.range = c.alpha ? CRT_ALPHA_TAG : CRT_BAR_RANGE;
    this.k = 0;                         // distance factor, applied by the system every frame
    this.sprite.scale.set(this.base * CRT_BAR_ASPECT, this.base * 0.5, 1);
    this.sprite.visible = true;
  }

  detach() {
    if (this.owner) this.owner.bar = null;
    this.owner = null;
    this.sprite.visible = false;
  }

  refresh() {
    const c = this.owner;
    const hp = Math.ceil(clamp(c.hp / c.maxHp, 0, 1) * 100);
    const tor = c.tamed ? 0 : Math.ceil(clamp(c.torpor / c.def.torporMax, 0, 1) * 100);
    const tame = !c.tamed && c.state === 'unconscious' ? 1 + Math.floor(clamp(c.tameProgress, 0, 1) * 100) : 0;
    const nm = c.tamed ? c.name : (c.alpha ? 'Alpha-' + c.def.name : c.def.name);
    const lc = c.tamed ? '' : CRT_levelColor(c.level), tp = c.def.temperament || '';
    if (hp === this.hp && tor === this.tor && tame === this.tame && c.level === this.lv && nm === this.nm && c.tamed === this.tm &&
      c.mode === this.md && c.elem === this.el && c.stance === this.st && lc === this.lc && tp === this.tp) return;
    this.hp = hp; this.tor = tor; this.tame = tame; this.lv = c.level; this.nm = nm; this.tm = c.tamed; this.md = c.mode; this.el = c.elem;
    this.st = c.stance; this.lc = lc; this.tp = tp;
    this._draw(c, hp / 100, tor / 100, tame > 0 ? (tame - 1) / 100 : -1);
  }

  // v6 (§23.14.8): aggression symbol of a wild animal, centred at (x, y), canvas paths only (no font glyphs):
  // aggressive = red downward claw triangle, neutral (territorial) = yellow diamond, skittish = green circle.
  _symbol(g, tp, x, y, u) {
    g.beginPath();
    if (tp === 'aggressive') {
      g.moveTo(x - 8.5 * u, y - 6.5 * u); g.lineTo(x + 8.5 * u, y - 6.5 * u); g.lineTo(x, y + 8.5 * u);
    } else if (tp === 'neutral') {
      g.moveTo(x, y - 8 * u); g.lineTo(x + 7 * u, y); g.lineTo(x, y + 8 * u); g.lineTo(x - 7 * u, y);
    } else g.arc(x, y, 6.5 * u, 0, Math.PI * 2);
    g.closePath();
    g.lineWidth = 3.5;
    g.strokeStyle = 'rgba(8,6,4,0.92)';
    g.stroke();
    g.fillStyle = CRT_TEMPER_COLOR[tp] || CRT_TEMPER_COLOR.skittish;
    g.fill();
    if (tp === 'aggressive') {                            // three claw slashes across the triangle
      g.lineWidth = 1.6;
      g.strokeStyle = 'rgba(40,6,4,0.85)';
      for (let k = -1; k <= 1; k++) {
        g.beginPath();
        g.moveTo(x + (k * 3.2 - 1.4) * u, y - 4.6 * u); g.lineTo(x + (k * 2.2 + 1.2) * u, y + 1.8 * u);
        g.stroke();
      }
    }
  }

  _rr(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.arcTo(x + w, y, x + w, y + r, r);
    g.lineTo(x + w, y + h - r); g.arcTo(x + w, y + h, x + w - r, y + h, r);
    g.lineTo(x + r, y + h); g.arcTo(x, y + h, x, y + h - r, r);
    g.lineTo(x, y + r); g.arcTo(x, y, x + r, y, r);
    g.closePath();
  }

  _gauge(g, x, y, w, h, frac, c0, c1, rim) {
    this._rr(g, x, y, w, h, h * 0.45);
    g.fillStyle = 'rgba(12,9,7,0.86)';
    g.fill();
    g.lineWidth = 1.6;
    g.strokeStyle = rim;
    g.stroke();
    const fw = (w - 4) * clamp(frac, 0, 1);
    if (fw > 0.5) {
      const grad = g.createLinearGradient(0, y + 2, 0, y + h - 2);
      grad.addColorStop(0, c0); grad.addColorStop(1, c1);
      g.fillStyle = grad;
      this._rr(g, x + 2, y + 2, Math.max(fw, h - 4), h - 4, (h - 4) * 0.45);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.22)';
      g.fillRect(x + 4, y + 3, Math.max(0, fw - 5), 1.5);
    }
  }

  _draw(c, hp, tor, tame) {
    const g = this.ctx, W = CRT_BAR_W, H = 128;
    g.clearRect(0, 0, W, H);
    const bw = 184, x0 = (W - bw) / 2;
    let y = H - 6;
    y -= 16;
    const alpha = c.alpha && !c.tamed;
    if (alpha) this._gauge(g, x0, y, bw, 16, hp, '#f0612c', '#7c1408', 'rgba(255,176,84,0.95)');
    else this._gauge(g, x0, y, bw, 16, hp, c.tamed ? '#e0564a' : '#d2473a', '#7a1b16', c.tamed ? 'rgba(232,196,118,0.9)' : 'rgba(190,170,140,0.6)');
    if (tor > 0) { y -= 14; this._gauge(g, x0 + 12, y, bw - 24, 11, tor, '#bd84ee', '#5c2c8e', 'rgba(170,140,200,0.6)'); }
    if (tame >= 0) { y -= 14; this._gauge(g, x0 + 12, y, bw - 24, 11, tame, '#f6d273', '#a9741c', 'rgba(232,196,118,0.85)'); }
    // name tag
    const text = (c.tamed ? c.name : (alpha ? 'Alpha-' + c.def.name : c.def.name)) + ' · St. ' + c.level;
    let size = 30;                                       // (final fix: 30 px, was 25 — ≈ 12 px text on screen at every plate distance)
    g.font = 'bold ' + size + 'px Georgia, "Times New Roman", serif';
    const dot = c.tamed ? 16 : 24;                       // v6: every wild plate carries its temperament symbol (alpha: crown)
    const tw = g.measureText(text).width, room = W - 16 - dot;
    if (tw > room) { size = Math.max(13, Math.floor(size * room / tw)); g.font = 'bold ' + size + 'px Georgia, "Times New Roman", serif'; }
    const w2 = g.measureText(text).width;
    const tx = W / 2 + dot / 2, ty = y - 9;
    this.fs = size; this.tx0 = tx - w2 / 2 - dot; this.tx1 = tx + w2 / 2;   // (read-only: font px and text span, for tests)
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    g.lineJoin = 'round';
    g.lineWidth = Math.max(2.5, size * 0.2);             // (the outline scales with the font: no ink-blot at small sizes)
    g.strokeStyle = 'rgba(8,6,4,0.92)';
    g.strokeText(text, tx, ty);
    const F = c.elem ? c.form() : null;                // v4: an elemental's name glows in its form's colour
    // (v6: a wild animal's name reads in its level colour — red: far above you … grey: no match for you)
    g.fillStyle = F && typeof F.css === 'string' ? F.css : (c.transient ? CRT_SPIRIT_CSS : (c.tamed ? '#f6dfa4' : (alpha ? '#ffb45e' : (this.lc || '#ece5d6'))));
    g.fillText(text, tx, ty);
    if (!c.tamed && !alpha) this._symbol(g, c.def.temperament, tx - w2 / 2 - 14, ty - size * 0.36, Math.max(0.7, size / 25));
    if (alpha) {                         // a small ember crown marks the alpha beast
      const dx = tx - w2 / 2 - 14, dy = ty - size * 0.36, u = Math.max(0.7, size / 25);
      g.beginPath();
      g.moveTo(dx - 9 * u, dy + 7 * u); g.lineTo(dx - 9 * u, dy - 5 * u); g.lineTo(dx - 4.5 * u, dy + 0.5 * u);
      g.lineTo(dx, dy - 8 * u); g.lineTo(dx + 4.5 * u, dy + 0.5 * u); g.lineTo(dx + 9 * u, dy - 5 * u); g.lineTo(dx + 9 * u, dy + 7 * u);
      g.closePath();
      g.lineWidth = 3.5;
      g.strokeStyle = 'rgba(8,6,4,0.92)';
      g.stroke();
      g.fillStyle = '#ff7a2e';
      g.fill();
      g.fillStyle = '#ffd9a0';
      g.fillRect(dx - 9 * u, dy + 3.2 * u, 18 * u, 1.6 * u);
    }
    if (c.tamed) {                       // v6: stance gem (STANCES colour: red aggressive, yellow neutral, green passive)
      const dx = tx - w2 / 2 - 11, dy = ty - size * 0.33;
      g.beginPath();
      g.moveTo(dx, dy - 7); g.lineTo(dx + 6, dy); g.lineTo(dx, dy + 7); g.lineTo(dx - 6, dy);
      g.closePath();
      g.fillStyle = CRT_stanceDef(c.stance).color || '#ffffff';
      g.fill();
      g.lineWidth = 2;
      g.strokeStyle = 'rgba(8,6,4,0.92)';
      g.stroke();
    }
    this.tex.needsUpdate = true;
  }
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// MountAndTamingSystem
// ─────────────────────────────────────────────────────────────────────────────────────────────
class MountAndTamingSystem {
  constructor() {
    this.list = [];                     // all creatures (wild + tamed), incl. fresh corpses
    this.mounted = null;                // the creature the player currently rides
    this.group = null;
    this._ready = false;
    this._tamed = [];
    this._packs = [];
    this._near = [];
    this._nextId = 1;
    this._bars = [];
    this._barT = 0;
    this._slowT = 0;
    this._respawnT = {};
    this._voiceT = 6;
    this._mounting = false;
    this._px = 0; this._py = 0; this._pz = 0; this._pYaw = 0;
    this._pOk = false; this._pBoat = false; this._pRad = CRT_PLAYER_R; this._pMount = null;
    this._pSafe = false;                            // the player stands inside the village's safe zone
    this._rumorC = null; this._rumorT = 0;          // alpha beast the tavern rumour points to / seconds the trail stays warm
    this._exX = 0; this._exZ = 0;                   // result of _safeExit()
    this._alphaMats = null; this._eyeGeo = null; this._eyeMat = null; this._glowMat = null;   // alpha look (built on first use)
    this._pTarget = null; this._pTargetT = 0;       // what the player hit last (companions assist)
    this._pLit = false;                             // the player stands in firelight / carries a burning torch
    this._fireHintT = 0;
    this._huntT = 0;                                // night: seconds until the nearest wolf pack comes looking
    this._clock = 0;                                // running game time (s)
    this._gapDir = new Float32Array(128); this._gapLen = new Float32Array(64); this._gapN = 0; this._gapFor = null; this._gapAt = -1;
    this._gapX = 0; this._gapY = 0; this._gapZ = 0;
    this._thrX = 0; this._thrZ = 0;
    this._gx = 0; this._gz = 0;                     // result of _gapAhead()
    this._dmgOpts = { torpor: 0, source: null, knockback: 0, dirX: 0, dirZ: 0, float: true };
    this._nodeBuf = [];
    this._dropBuf = [];
    this._inter = { dist: 0, label: '', action: null, creature: null };
    this._interC = null;
    this._actMenu = () => { const c = this._interC; if (c && c.alive && G.ui && typeof G.ui.openTameMenu === 'function') G.ui.openTameMenu(c); };
    this._actMount = () => {
      const c = this._interC;
      if (!c || !c.alive) return;
      // Shift+E = menu, but Shift is also the sprint key: running up to the mount and pressing E must mount.
      // So the menu variant only counts while standing (no movement key held, hardly any speed left).
      const inp = G.input, P = G.player;
      const shift = !!inp && (inp.down('ShiftLeft') || inp.down('ShiftRight'));
      const still = !!inp && !inp.down('KeyW') && !inp.down('KeyA') && !inp.down('KeyS') && !inp.down('KeyD') && !(P && P.speed > 1.2);
      if (shift && still) this._actMenu();
      else this.mount(c);
    };
    this._onPlayerDied = () => {
      if (this.mounted) this.dismount();
      for (let i = 0; i < this.list.length; i++) {
        const c = this.list[i];
        if (c.target === 'player') { c.target = null; if (c.alive && c.state !== 'unconscious') this._dropTarget(c); c.calmT = 12; }
      }
      for (let i = 0; i < this._packs.length; i++) if (this._packs[i].target === 'player') this._packs[i].target = null;
      this._endStalk();                               // the night hunt is over for now: no pack waits at the respawn point
      this._huntT = rand(70, 100);
      this.dismissSpiritWolves();                     // v5: the spirit wolves fade with their summoner
    };
    // effects
    this._ring = null; this._ringMat = null; this._ringT = 0; this._ringDur = 1; this._ringR = 1;
    this._puffs = []; this._puffMat = null; this._puffNext = 0;

    // ── v4: elemental companions (§21.6) ──
    this._spirits = [];                             // bound elementals resting in the spirit realm: save records + elem + rest + maxHp
    this._summonCd = 0;                             // global summon cooldown (s)
    this._inUpdate = false;                         // inside the creature loop of update() (list must not be spliced)
    this._banishQ = [];                             // elementals struck down during that loop → banished after it
    this._vanish = [];                              // dismissed models shrinking away: { g, t, s }
    this._fxA = null; this._fxB = null; this._fxC = null;   // Models.createSummonFx instances (summon / ritual + dismiss ×2)
    this._sndQ = '';  this._sndQT = 0; this._sndQX = 0; this._sndQY = 0; this._sndQZ = 0;   // one delayed sound (ritual → summon)
    this._burnOpts = { torpor: 0, source: null, knockback: 0, dirX: 0, dirZ: 0, float: true };
    this._onTeleport = (e) => this._playerTeleported(e);

    // ── v5: rune magic (§22.12) ──
    this._spiritWolves = [];                        // live transient spirit wolves (spiritWolves())
    this._swX = new Float64Array(CRT_SPIRIT_MAX); this._swZ = new Float64Array(CRT_SPIRIT_MAX);   // spots taken by this summon
    this._onTalents = (e) => this._refreshSoul(e);

    // ── v6 (§23.14) ──
    this._barCand = []; this._barStamp = 0;        // nameplate assignment by priority (reused)
    this._activeC = null; this._activeT = 0;       // activeCompanion() cache (recomputed 4×/s)
    this._leftBuf = [];                            // loot that fits nowhere → loot bag (_giveLoot)
    this._abOpts = { torpor: 0, source: null, knockback: 0, dirX: 0, dirZ: 0, float: true };   // ability hits (reused)
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // setup
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  init() {
    if (this._ready) return;
    this.group = new THREE.Group();
    this.group.name = 'creatures';
    G.scene.add(this.group);
    for (let i = 0; i < CRT_BAR_POOL; i++) {
      const b = new CRT_Bar();
      this._bars.push(b);
      this.group.add(b.sprite);
    }
    this._buildFx();
    this._ready = true;
    for (const id in CREATURE_DEFS) this._respawnT[id] = rand(40, 80);
    CRT_zoneSetup();
    this._cachePlayer();
    this._populate();
    G.events.on('playerDied', this._onPlayerDied);
    G.events.on('playerTeleported', this._onTeleport);
    G.events.on('talentsChanged', this._onTalents);
  }

  _buildFx() {
    const ringGeo = new THREE.RingGeometry(0.8, 1, 44, 1);
    ringGeo.rotateX(-Math.PI / 2);
    this._ringMat = new THREE.MeshBasicMaterial({ color: 0xd2c4a4, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
    this._ring = new THREE.Mesh(ringGeo, this._ringMat);
    this._ring.visible = false;
    this._ring.renderOrder = 6;
    this.group.add(this._ring);
    const puffGeo = new THREE.IcosahedronGeometry(0.5, 1);
    puffGeo.scale(1, 0.72, 1);
    this._puffMat = new THREE.MeshLambertMaterial({ color: 0x9d917c, transparent: true, opacity: 0.42, depthWrite: false });
    for (let i = 0; i < 30; i++) {
      const m = new THREE.Mesh(puffGeo, this._puffMat);
      m.visible = false;
      m.renderOrder = 5;
      this.group.add(m);
      this._puffs.push({ mesh: m, vx: 0, vy: 0, vz: 0, t: 0, dur: 1, size: 1, on: false });
    }
    // v4: three summon effects (summon / ritual + dismiss; a ritual with another elemental out plays dismiss, ritual
    // and summon at once) — pure objects from 30-models, no lights
    if (typeof Models !== 'undefined' && typeof Models.createSummonFx === 'function') {
      for (let k = 0; k < 3; k++) {
        let fx = null;
        try { fx = Models.createSummonFx(); } catch (err) { fx = null; }
        if (!fx || !fx.group || typeof fx.play !== 'function' || typeof fx.update !== 'function') continue;
        this.group.add(fx.group);
        if (!this._fxA) this._fxA = fx; else if (!this._fxB) this._fxB = fx; else this._fxC = fx;
      }
    }
  }

  // Plays a summon effect: 'summon' prefers the first instance, 'ritual' / 'dismiss' the second; a busy preferred one
  // gives way to any free instance. Only when all three run is the preferred one restarted (a running 'ritual' is
  // never cut off by another effect while any other instance can be taken).
  _playFx(x, y, z, size, color, variant) {
    const A = this._fxA, B = this._fxB, C = this._fxC;
    let fx = variant === 'summon' ? A : (B || A);
    if (fx && fx.active) {
      const free = A && !A.active ? A : (B && !B.active ? B : (C && !C.active ? C : null));
      if (free) fx = free;
      else {
        // all busy: restart one that does not show the ritual
        const notRit = (f) => f && f._crtVar !== 'ritual';
        if (!notRit(fx)) fx = notRit(A) ? A : (notRit(B) ? B : (notRit(C) ? C : fx));
      }
    }
    if (!fx) return;
    fx._crtVar = variant;
    try { fx.play(x, y, z, size, color, variant); } catch (err) { /* cosmetic only */ }
  }

  // Dust burst: `count` puffs flying outward from a circle of radius r.
  _burst(x, y, z, r, count, power, size) {
    const P = this._puffs;
    for (let i = 0; i < count; i++) {
      const p = P[this._puffNext];
      this._puffNext = (this._puffNext + 1) % P.length;
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.6, rr = r * (0.5 + Math.random() * 0.5);
      p.mesh.position.set(x + Math.cos(a) * rr, y + 0.2, z + Math.sin(a) * rr);
      p.mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      p.vx = Math.cos(a) * power * (0.6 + Math.random() * 0.6);
      p.vz = Math.sin(a) * power * (0.6 + Math.random() * 0.6);
      p.vy = power * (0.25 + Math.random() * 0.35);
      p.t = 0; p.dur = 0.8 + Math.random() * 0.7; p.size = size * (0.7 + Math.random() * 0.7);
      p.on = true;
      p.mesh.scale.setScalar(0.01);
      p.mesh.visible = true;
    }
  }

  _shock(x, y, z, r, dur) {
    this._ring.position.set(x, y + 0.18, z);
    this._ringT = dur; this._ringDur = dur; this._ringR = r;
    this._ring.scale.setScalar(0.5);
    this._ring.visible = true;
  }

  _updateFx(dt) {
    if (this._ringT > 0) {
      this._ringT -= dt;
      const u = 1 - Math.max(0, this._ringT) / this._ringDur, e = 1 - (1 - u) * (1 - u);
      this._ring.scale.setScalar(0.5 + e * this._ringR);
      this._ringMat.opacity = 0.55 * (1 - u);
      if (this._ringT <= 0) this._ring.visible = false;
    }
    const P = this._puffs;
    for (let i = 0; i < P.length; i++) {
      const p = P[i];
      if (!p.on) continue;
      p.t += dt;
      const u = p.t / p.dur;
      if (u >= 1) { p.on = false; p.mesh.visible = false; continue; }
      const m = p.mesh, k = Math.exp(-2.4 * dt);
      p.vx *= k; p.vz *= k; p.vy = p.vy * k + 0.25 * dt;
      m.position.x += p.vx * dt; m.position.y += p.vy * dt; m.position.z += p.vz * dt;
      m.rotation.y += dt * 0.8;
      const s = p.size * (u < 0.25 ? u / 0.25 : 1 + (u - 0.25) * 0.5) * (u > 0.6 ? 1 - (u - 0.6) / 0.4 : 1);
      m.scale.setScalar(Math.max(0.01, s));
    }
    // v4: summon effects, dismissed models shrinking away, the delayed second sound of a ritual
    if (this._fxA && this._fxA.active) this._fxA.update(dt);
    if (this._fxB && this._fxB.active) this._fxB.update(dt);
    if (this._fxC && this._fxC.active) this._fxC.update(dt);
    const V = this._vanish;
    for (let i = V.length - 1; i >= 0; i--) {
      const v = V[i];
      v.t += dt;
      const u = v.t / CRT_VANISH;
      if (u >= 1) { if (v.g.parent) v.g.parent.remove(v.g); CRT_disposeFx(v.fx); V.splice(i, 1); continue; }
      v.g.scale.setScalar(Math.max(0.01, v.s * (1 - u * u)));
      v.g.position.y += dt * 0.6;
    }
    if (this._sndQT > 0) {
      this._sndQT -= dt;
      if (this._sndQT <= 0 && this._sndQ) { CRT_sound(this._sndQ, CRT_sv.set(this._sndQX, this._sndQY, this._sndQZ), 1); this._sndQ = ''; }
    }
  }

  // ── population ─────────────────────────────────────────────────────────────────────────────
  _groupSize(def) { return Math.max(1, CRT_AI[def.id].group || def.packSize || 1); }

  _newPack(species, x, z) {
    const pack = { species, members: [], hx: x, hz: z, target: null, driftT: rand(40, 110), hungerT: rand(40, 120), howlCd: 0,
      stalk: false, sx: x, sz: z, told: false, biteAt: 0,            // night hunt: on the player's trail / own ground to return to
      alpha: false,                                                  // an alpha beast's own ground: nobody joins, it is not population
      guard: false };                                                // v5: rune-chest guards (home = the chest): same rules as alpha
    this._packs.push(pack);
    return pack;
  }

  _populate() {
    for (const id in CREATURE_DEFS) {
      const def = CREATURE_DEFS[id];
      let left = def.count | 0, guard = 0;
      const gs = this._groupSize(def);
      while (left > 0 && guard++ < 60) {
        const pt = this._findSpawnPoint(def, false);
        if (!pt) continue;
        const n = Math.min(left, gs);
        this._spawnGroup(id, pt.x, pt.z, n);
        left -= n;
      }
    }
  }

  // A land point in the species' biomes. hidden = far away from the player (respawn out of sight).
  // v6 (§23.14.2): a species with a numeric spawn rule (def.spawn) also needs G.world.regionInfo to agree — after
  // CRT_SPAWN_RULE_TRIES failed checks the biome alone suffices (never no spawn).
  _findSpawnPoint(def, hidden) {
    const w = G.world, sp = w.spawnPoint;
    const safe = def.temperament === 'aggressive' ? 85 : 28;
    const rule = !!(def.spawn && typeof def.spawn === 'object');
    let fallback = null, ruleFails = 0;
    for (let t = 0; t < (rule ? 14 + CRT_SPAWN_RULE_TRIES : 14); t++) {
      const p = w.randomPointInBiome(def.biomes);
      if (!p) continue;
      if (rule && ruleFails < CRT_SPAWN_RULE_TRIES && !CRT_spawnOk(def, p.x, p.z)) { ruleFails++; continue; }
      if (hidden) {
        const dx = p.x - this._px, dz = p.z - this._pz;
        if (dx * dx + dz * dz < 125 * 125) continue;
      }
      if (sp) {
        const dx = p.x - sp.x, dz = p.z - sp.z;
        if (dx * dx + dz * dz < safe * safe) continue;
      }
      if (!hidden && G.player) {                           // (re)population after a load: not on top of the player
        const dx = p.x - this._px, dz = p.z - this._pz;
        if (dx * dx + dz * dz < safe * safe * 0.6) continue;
      }
      if (this._nearVillage(p.x, p.z, def)) continue;      // (before `fallback`: the village is never a last resort either)
      fallback = p;
      let crowded = false;
      for (let i = 0; i < this._packs.length && !crowded; i++) {
        const k = this._packs[i];
        if (k.species !== def.id) continue;
        const dx = p.x - k.hx, dz = p.z - k.hz;
        if (dx * dx + dz * dz < 40 * 40) crowded = true;
      }
      if (!crowded) return p;
    }
    return fallback;
  }

  // Too close to the village for a wild animal's ground? Nobody lives in or right at the safe zone (a herd scatters
  // up to ~11 m around its point and wanders); predators keep a wider berth, so no pack waits in front of the gate.
  _nearVillage(x, z, def) {
    const Z = CRT_zone;
    if (!Z.on) return false;
    if (CRT_safeNear(x, z, 12)) return true;
    if (def.temperament !== 'aggressive') return false;
    const dx = x - Z.x, dz = z - Z.z, lim = Z.sr + 45;
    return dx * dx + dz * dz < lim * lim;
  }

  // The nearest decent ground outside the safe zone, seen from (x, z) → _exX / _exZ. Walks outward from the village
  // centre through the point (then fans out: the sea lies on one side). Returns false if there is no zone / no way.
  _safeExit(x, z) {
    const Z = CRT_zone, w = G.world;
    this._exX = x; this._exZ = z;
    if (!Z.on) return false;
    let dx = x - Z.x, dz = z - Z.z, d = Math.sqrt(dx * dx + dz * dz);
    if (d < 0.5) {
      const sp = w.spawnPoint;                             // dead centre: head for the land side
      dx = sp ? sp.x - Z.x : 1; dz = sp ? sp.z - Z.z : 0; d = Math.sqrt(dx * dx + dz * dz);
      if (d < 0.5) { dx = 1; dz = 0; d = 1; }
    }
    const a0 = Math.atan2(dx, dz), r0 = Math.max(Math.min(d, Z.sr), 0);
    for (let i = 0; i < 13; i++) {
      const a = a0 + ((i & 1) ? 1 : -1) * Math.ceil(i / 2) * 0.45, ux = Math.sin(a), uz = Math.cos(a);
      for (let r = r0 + 4; r < Z.sr + 150; r += 4) {
        const qx = Z.x + ux * r, qz = Z.z + uz * r;
        if (qx > CRT_BOUND || qx < -CRT_BOUND || qz > CRT_BOUND || qz < -CRT_BOUND) break;
        if (CRT_safeNear(qx, qz, 6)) continue;
        if (!(w.getHeight(qx, qz) >= WATER_LEVEL + 0.3) || w.getSlope(qx, qz) > 0.9) break;    // sea / cliff this way
        this._exX = qx; this._exZ = qz;
        return true;
      }
    }
    return false;
  }

  _spawnGroup(species, x, z, n) {
    const def = CREATURE_DEFS[species], pack = this._newPack(species, x, z), w = G.world;
    for (let i = 0; i < n; i++) {
      let sx = x, sz = z;
      if (i > 0) {
        for (let t = 0; t < 6; t++) {
          const a = Math.random() * Math.PI * 2, r = def.radius * 2 + 2 + Math.random() * 5;
          const cx = x + Math.cos(a) * r, cz = z + Math.sin(a) * r;
          if (!w.isWater(cx, cz) && def.biomes.indexOf(w.getBiome(cx, cz)) >= 0 && !CRT_inSafe(cx, cz)) { sx = cx; sz = cz; break; }
        }
      }
      this.spawn(species, sx, sz, { pack });
    }
    return pack;
  }

  // Creates a creature at (x, z). opts: { level, yaw, pack, tamed, name, mode, saddled, id, hp, alpha }.
  // alpha: true → an alpha beast (wild only): ≈ 2.4× hp, 1.5× damage, 1.25× size, own name tag, immune to torpor.
  // A wild animal asked for inside the village's safe zone appears at the nearest ground outside it.
  spawn(species, x, z, opts = {}) {
    const def = CREATURE_DEFS[species];
    if (!def) { console.warn('[Creatures] unknown species "' + species + '"'); return null; }
    if (!this._ready) { console.warn('[Creatures] spawn() before init()'); return null; }
    const o = opts || CRT_NOOPTS;
    let id = CRT_num(o.id, 0);
    if (!(id > 0)) id = this._nextId;
    if (id >= this._nextId) this._nextId = id + 1;
    const alpha = !!o.alpha && !o.tamed;
    let level = o.level > 0 ? o.level : 0;
    if (!level) {
      // v6 (§23.7): def.levels [min, max] → min + floor(rand^1.8 × (max − min + 1)), clamped to max
      const lv = def.levels;
      if (Array.isArray(lv) && lv.length >= 2 && lv[0] > 0 && lv[1] >= lv[0]) {
        const mn = Math.floor(lv[0]), mx = Math.floor(lv[1]);
        level = Math.min(mx, mn + Math.floor(Math.pow(Math.random(), 1.8) * (mx - mn + 1)));
        if (alpha) level = Math.min(CRT_MAX_LEVEL, level + 2);
      } else level = alpha ? 3 + Math.floor(Math.random() * 4) : 1 + Math.floor(Math.pow(Math.random(), 1.8) * 8);
    }
    const c = new Creature(species, id, level);
    if (alpha) { c.setAlpha(true, true); this._alphaLook(c); }
    x = clamp(CRT_num(x, 0), -CRT_BOUND, CRT_BOUND);
    z = clamp(CRT_num(z, 0), -CRT_BOUND, CRT_BOUND);
    let own = alpha || !o.pack || !!o.pack.alpha;            // gets ground of its own (an alpha never shares a pack)
    if (!o.tamed && CRT_inSafe(x, z)) {
      if (this._safeExit(x, z)) { x = this._exX; z = this._exZ; own = true; }
    }
    const h = CRT_num(G.world.getHeight(x, z), 0);
    c.pos.set(x, h, z);
    c.groundY = h;
    c.yaw = CRT_num(o.yaw, Math.random() * Math.PI * 2);
    c.model.group.rotation.y = c.yaw;
    c.ax = x; c.az = z;
    if (o.tamed) {
      c.tamed = true;
      c.tameProgress = 1;
      // v5: transient (spirit wolf): not a member of _tamed — no slot, no name pick, no 'creaturesChanged'
      c.transient = !!o.transient;
      c.name = this._cleanName(o.name) || (c.transient ? def.name : this._pickName(c));
      // v6 (§23.14.3): mode = movement (follow | stay); legacy mode 'aggressive' = follow + stance aggressive
      let mode = o.mode, stance = CRT_stanceOk(o.stance) ? o.stance : null;
      if (mode === 'aggressive') { mode = 'follow'; if (!stance) stance = 'aggressive'; }
      c.mode = CRT_MODES.indexOf(mode) >= 0 ? mode : 'follow';
      c.stance = c.transient ? 'aggressive' : (stance || 'neutral');      // (spirit wolves stay aggressive)
      c.state = c.mode === 'stay' ? 'stay' : 'follow';
      c.saddled = !c.transient && !!o.saddled && !!def.saddle;
      if (c.saddled) c.model.setSaddle(true);
      if (!c.transient && typeof o.armor === 'string') this._setArmorRaw(c, o.armor);
      if (c.transient) {
        c.lifeT = Math.max(0.1, CRT_num(o.life, 25));
        c.spiritPower = clamp(CRT_num(o.power, 1), 0.1, 10);
        c.setLevel(c.level, true);                              // (max. hp × spiritPower)
      } else {
        this._tamed.push(c);
        this._reslot();
      }
    } else {
      const pack = own ? this._newPack(species, x, z) : o.pack;
      if (alpha) pack.alpha = true;
      c.pack = pack;
      c.flank = (pack.members.length % 2 ? 1 : -1) * Math.ceil(pack.members.length / 2) * 0.9;
      pack.members.push(c);
      c.ox = x - pack.hx; c.oz = z - pack.hz;
      c.state = 'idle';
    }
    if (o.hp > 0) c.hp = Math.min(c.maxHp, o.hp);
    const dx = x - this._px, dz = z - this._pz;
    c.pd = Math.sqrt(dx * dx + dz * dz);
    c.model.group.visible = c.pd < CRT_HIDE;
    c.model.update(0.016, this._animState(c));
    this.group.add(c.model.group);
    this.list.push(c);
    if (o.tamed && !c.transient) G.events.emit('creaturesChanged');
    return c;
  }

  _pickName(c) {
    const names = CRT_NAMES[c.species] || CRT_NAMES.deer;
    for (let t = 0; t < names.length; t++) {
      const n = names[(t + c.id) % names.length];
      let used = false;
      for (let i = 0; i < this._tamed.length && !used; i++) if (this._tamed[i] !== c && this._tamed[i].name === n) used = true;
      if (!used) return n;
    }
    return names[c.id % names.length] + ' ' + (this._tamed.length + 1);
  }

  _cleanName(name) {
    if (typeof name !== 'string') return '';
    return name.replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 22);
  }

  _reslot() { for (let i = 0; i < this._tamed.length; i++) this._tamed[i].slot = i; }

  _animState(c) {
    const a = CRT_anim;
    a.speed = c.speed; a.running = c.running; a.unconscious = c.state === 'unconscious'; a.dead = !c.alive; a.tamed = c.tamed;
    a.air = c.alive && c.air > 0 ? c.air : 0; a.glide = c.alive && c.gliding ? 1 : 0; a.charge = c.alive && c.chargeT > 0;   // v6
    return a;
  }

  _removeAt(i) {
    const c = this.list[i];
    this.list.splice(i, 1);
    if (c.bar) c.bar.detach();
    this.group.remove(c.model.group);       // geometries / materials are shared by all models → nothing to dispose
    c.inv.owner = null;
    c.target = null; c.pack = null; c.forage = null; c.lost = null; c.hitWho = null;
    if (this._rumorC === c) { this._rumorC = null; this._rumorT = 0; }
  }

  _leavePack(c) {
    const pack = c.pack;
    if (!pack) return;
    const i = pack.members.indexOf(c);
    if (i >= 0) pack.members.splice(i, 1);
    c.pack = null;
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // frame update
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  _cachePlayer() {
    const P = G.player;
    if (P && P.pos) {
      this._px = CRT_num(P.pos.x, this._px); this._py = CRT_num(P.pos.y, this._py); this._pz = CRT_num(P.pos.z, this._pz);
      this._pYaw = CRT_num(P.yaw, 0);
      this._pOk = !!G.state.started && !P.dead;
      this._pBoat = !!P.boat;
      const m = P.mount || null;
      this._pMount = m;
      this._pRad = m && m.def ? CRT_num(m.rad, m.def.radius) : CRT_PLAYER_R;
      // keep rider flags in sync even if somebody called player.setMount() directly
      if (m !== this.mounted) {
        if (this.mounted) { this.mounted.rider = false; this._afterDismount(this.mounted); }
        this.mounted = m && m instanceof Creature ? m : null;
        if (this.mounted) { this.mounted.rider = true; this.mounted.target = null; this.mounted.sub = ''; this.mounted.forage = null; }
        G.events.emit('mountChanged', this.mounted);
      }
    } else {
      const cam = G.camera;
      if (cam) { this._px = cam.position.x; this._py = cam.position.y; this._pz = cam.position.z; }
      this._pOk = false; this._pBoat = false; this._pMount = null; this._pRad = CRT_PLAYER_R;
    }
    this._pSafe = CRT_zone.on && CRT_inSafe(this._px, this._pz);
  }

  update(dt) {
    if (!this._ready || !(dt > 0)) return;
    this._cachePlayer();
    if (G.input.gameplay()) {
      if (G.input.pressed('KeyF')) this.cycleMode();
      if (G.input.pressed('KeyJ')) this.cycleStance();               // v6 (§23.14.3)
    }
    if (this._pTargetT > 0) { this._pTargetT -= dt; if (this._pTargetT <= 0) this._pTarget = null; }
    this._clock += dt;
    if (this._rumorT > 0) this._tickRumor(dt);
    if (this._fireHintT > 0) this._fireHintT -= dt;
    const P = G.player, bld = G.building, torch = P ? P.torchLight : null;
    this._pLit = this._pOk && ((!!torch && torch.intensity > 0) || (!!bld && typeof bld.isWarmAt === 'function' && bld.isWarmAt(P.pos)));

    // v4: summon cooldown; spirits rest and heal in the spirit realm
    if (this._summonCd > 0) this._summonCd -= dt;
    const sp = this._spirits;
    for (let i = 0; i < sp.length; i++) {
      const r = sp[i];
      if (r.rest > 0) r.rest = Math.max(0, r.rest - dt);
      if (r._loadHp > 0) { r.hp = clamp(r._loadHp, 1, r.maxHp); r._loadHp = 0; }   // (no 'talentsChanged' load came: magic missing)
      if (r.hp < r.maxHp) r.hp = Math.min(r.maxHp, r.hp + r.maxHp * CRT_SPIRIT_REGEN * dt);
    }

    const list = this.list, near = this._near, px = this._px, pz = this._pz;
    near.length = 0;
    this._inUpdate = true;
    try { this._updateAll(dt, list, near, px, pz); } finally { this._inUpdate = false; }
    // elementals struck down during the loop go to the spirit realm now (the list may be spliced again)
    if (this._banishQ.length) {
      const q = this._banishQ;
      for (let i = 0; i < q.length; i++) {
        const c = q[i], m = c._banishQ;
        c._banishQ = 0;
        if (m === 3 || c.transient) this._vanishSpirit(c, false);      // v5: a spirit wolf fades (life over / struck down)
        else if (this.list.indexOf(c) >= 0) this._dismiss(c, m === 2, false);
      }
      q.length = 0;
    }
    this._separate(dt);
    this._activeT -= dt;                                               // v6: activeCompanion() cache, 4×/s
    if (this._activeT <= 0) { this._activeT = 0.25; this._activeC = this._findActive(); }
    this._updateBars(dt);
    this._updateFx(dt);
    this._slowT -= dt;
    if (this._slowT <= 0) { this._slowT = 1; this._slowTick(); }
    this._voiceT -= dt;
    if (this._voiceT <= 0) { this._voiceT = rand(9, 18); this._ambientVoice(); }
  }

  _updateAll(dt, list, near, px, pz) {
    for (let i = list.length - 1; i >= 0; i--) {
      const c = list[i];
      const dx = c.pos.x - px, dz = c.pos.z - pz, d2 = dx * dx + dz * dz;
      c.pd = Math.sqrt(d2);
      const g = c.model.group, vis = d2 < CRT_HIDE * CRT_HIDE;
      if (g.visible !== vis) g.visible = vis;
      let step = dt, full = true;
      if (d2 > CRT_NEAR * CRT_NEAR && !c.rider) {
        c.lodAcc += dt;
        if (c.lodAcc < 0.2) continue;
        step = c.lodAcc > 0.3 ? 0.3 : c.lodAcc;
        c.lodAcc = 0;
        full = false;
      } else near.push(c);
      if (this._updateCreature(c, step, full)) this._removeAt(i);
    }
  }

  // Returns true when the creature (a sunken corpse) should be removed.
  _updateCreature(c, dt, full) {
    const def = c.def;
    if (!c.alive) {
      c.deadT += dt;
      c.speed = 0;
      if (c.kx !== 0 || c.kz !== 0) c._advance(dt, 99, false);
      if (c.deadT > 7) {                                        // the earth takes the body
        const u = (c.deadT - 7) / 3.5;
        c.pos.y = c.groundY - u * u * (def.radius * 2 + 0.6);
        const s = Math.max(0.05, 1 - u * 0.25);
        c.model.group.scale.setScalar(s * c.scl);
        if (u >= 1) return true;
      } else c.pos.y = damp(c.pos.y, c.groundY, 10, dt);
      if (full && c.deadT < 4) c.model.update(dt, this._animState(c));
      return false;
    }

    // ── timers shared by all living creatures ──
    if (c.attackCd > 0) c.attackCd -= dt;
    if (c.calmT > 0) c.calmT -= dt;
    if (c.combatT > 0) c.combatT -= dt;
    if (c.chargeCd > 0) c.chargeCd -= dt;
    if (c.warnCd > 0) c.warnCd -= dt;
    if (c.voiceCd > 0) c.voiceCd -= dt;
    if (c.tiredMsgT > 0) c.tiredMsgT -= dt;
    if (c.lostT > 0) { c.lostT -= dt; if (c.lostT <= 0) c.lost = null; }
    if (c.torporHitT < 99) c.torporHitT += dt;
    // a conscious animal shakes the drug off again once the darts stop coming
    if (c.torpor > 0 && c.torporHitT > 5 && c.state !== 'unconscious') c.torpor = Math.max(0, c.torpor - def.torporDecay * 2 * dt);
    if (c.abilityCd > 0) {
      c.abilityCd -= dt;
      c.abilityCooldown = c.abilityCd > 0 ? clamp(c.abilityCd / c.abilityMax, 0, 1) : 0;
    }
    if (c.stompT > 0) { c.stompT -= dt; if (c.stompT <= 0) this._stompImpact(c); }
    if (c.chargeT > 0) { this._chargeTick(c, dt); if (!c.alive) return false; }   // v6: Ernte-Stoß / Eis-Ansturm
    if (c.smashCd > 0) c.smashCd -= dt;
    if (c.glideCd > 0) c.glideCd -= dt;
    // v4: status effects (frost slow, embers) and the scale-in of a fresh summon
    if (c.slowT > 0) { c.slowT -= dt; if (c.slowT <= 0) this._endSlow(c); }
    if (c.chillT > 0) { c.chillT -= dt; if (c.chillT <= 0) { c.chillT = 0; if (!(c.slowT > 0)) this._tintFrost(c, false); } }   // v5
    if (c.transient) {                                          // v5: a spirit wolf's time runs out → it fades
      c.lifeT -= dt;
      if (c.lifeT <= 0 && !c._banishQ) { c.lifeT = 0; this._queueVanish(c); return false; }
    }
    if (c.burnT > 0) {
      c.burnT -= dt;
      c.burnAcc += dt;
      while (c.burnAcc >= 0.5 && c.alive) {
        c.burnAcc -= 0.5;
        const o = this._burnOpts, s = c.burnSrc;
        o.source = s === 'player' || (s instanceof Creature && s.alive) ? s : null;
        this.damage(c, c.burnDps * 0.5, o);
      }
      if (!c.alive) return false;
      if (c.burnT <= 0) { c.burnT = 0; c.burnDps = 0; c.burnSrc = null; c.burnAcc = 0; }
    }
    if (c._appearT > 0) {
      c._appearT -= dt;
      const u = clamp(1 - c._appearT / CRT_APPEAR, 0, 1), e = 1 - (1 - u) * (1 - u) * (1 - u);
      c.model.group.scale.setScalar(Math.max(0.01, c.scl * e));
    }

    // stamina: running drains (wild), resting restores
    if (c.staminaDelay > 0) c.staminaDelay -= dt;
    else if (c.stamina < c.maxStamina) {
      const R = CRT_RIDE[c.species] || CRT_RIDE.generic;
      c.stamina = Math.min(c.maxStamina, c.stamina + R.regen * (c.speed < 0.5 ? 1.3 : 1) * dt);
    }
    if (!c.rider && c.running) { c.stamina = Math.max(0, c.stamina - 5 * dt); c.staminaDelay = 1.5; }

    // slow natural healing out of combat
    if (c.combatT <= 0 && c.hp < c.maxHp && c.state !== 'unconscious') {
      c.hp = Math.min(c.maxHp, c.hp + c.maxHp * (c.tamed ? 0.004 : 0.0025) * dt);
    }

    if (c.state === 'unconscious') {
      c.speed = 0; c.running = false;
      this._updateTaming(c, dt);
      if (c.alive && c.state === 'unconscious') {
        c._advance(dt, 99, false);
        if (full) c.model.update(dt, this._animState(c));
      }
      return false;
    }

    if (c.tamed) this._tamedUpkeep(c, dt);

    if (c.rider) {
      if (!c._driven) c.drive(dt, 0, 0, false);
      c._driven = false;
      if (c.landed) {
        c.landed = false;
        const A = CRT_AI[c.species];
        CRT_sound('land', c.pos, 0.8);
        if (A.step) CRT_sound(A.step, c.pos, 0.7, A.stepPitch * 0.8); else CRT_sound('step', c.pos, 0.9, 0.55);
        CRT_shake(0.12);
        this._onLand(c);                                       // v6: leap bite / glide landing (Sturm-Greif: lightning)
        if (!c.alive) return false;
      }
      // Safety net: a mount that somehow stands far out of its depth (restored there, shoved in) lets its rider swim.
      if (c.air <= 0 && c.groundY < WATER_LEVEL - CRT_AI[c.species].wade - 0.7) {
        this.dismount();
        CRT_notify(c.displayName() + ' verliert den Grund unter den Füßen – du musst schwimmen.', 'warn');
      }
    } else {
      c.thinkT -= dt;
      if (c.thinkT <= 0) {
        const tdt = 0.2 + Math.random() * 0.12;
        c.thinkT = tdt;
        if (c.tamed) this._thinkTamed(c, tdt); else this._thinkWild(c, tdt);
        this._thinkFight(c, tdt);
        // obstacle / water look-ahead for whatever direction it currently wants to go
        const wade = this._wade(c);
        c.avoid = c.wantMove && !c.gnawing ? c._probe(c.baseYaw, wade) : 0;
        // stuck? (wants to move but hardly does) → try the other way round / give the leg up
        if (c.wantMove && c.speed < 0.25 && c.blocked) {
          c.stuckT += tdt;
          if (c.stuckT > 1.2) { c.stuckT = 0; c.avoidSide = -c.avoidSide; if (c.state === 'wander') this._toIdle(c, rand(0.5, 2), false); }
        } else c.stuckT = 0;
      }
      if (c.flight) this._flightStep(c, dt, full);              // v6: wild glide-leap (griffin) owns the frame while airborne
      else if (c.stunT > 0) { c.stunT -= dt; c._go(dt, 0, 0, 0, full, this._wade(c)); }
      else if (c.tamed) this._actTamed(c, dt, full);
      else this._actWild(c, dt, full);
      if (c.landed) { c.landed = false; this._onLand(c); if (!c.alive) return false; }
    }

    if (full) {
      this._footsteps(c, dt);
      c.model.update(dt, this._animState(c));
      c._clampLunge();                                        // no bite lunge into timber
      if (c._elemFx) {                                        // v4: flames / frost runes / bolts / shadow smoke
        const o = CRT_elemOpts;
        o.speed = c.speed; o.running = c.running; o.ridden = c.rider;
        c._elemFx.update(dt, this._clock, o);
      }
    }
    return false;
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // v4: status effects (§21.6.1)
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // kind 'slow' { k, t } (frost: speed × k for t s) · 'burn' { dps, t, src } (embers: dps every 0.5 s, src gets the kill).
  // Refreshes: the longer remaining time wins, the stronger effect wins. Wild animals only (never tamed ones / the
  // player). Returns true when applied.
  applyStatus(c, kind, opts) {
    if (!(c instanceof Creature) || !c.alive || c.tamed) return false;
    const o = opts || CRT_NOOPTS;
    const t = CRT_num(o.t, 0);
    if (!(t > 0)) return false;
    if (kind === 'slow') {
      const k = clamp(CRT_num(o.k, 0.6), 0.05, 1);
      const was = c.slowT > 0;
      c.slowK = was ? Math.min(c.slowK, k) : k;
      if (t > c.slowT) c.slowT = t;
      this._tintFrost(c, true);                                  // (idempotent: one _tint flag for slow + chill)
      return true;
    }
    if (kind === 'chill') {                                      // v5: chilled — the Supraleiter mark; no slow of its own
      if (t > c.chillT) c.chillT = t;
      this._tintFrost(c, true);
      return true;
    }
    if (kind === 'burn') {
      const dps = Math.max(0, CRT_num(o.dps, 0));
      if (!(dps > 0)) return false;
      const was = c.burnT > 0;
      c.burnDps = was ? Math.max(c.burnDps, dps) : dps;
      if (t > c.burnT) c.burnT = t;
      if (!was) c.burnAcc = 0;
      const s = o.src !== undefined ? o.src : o.source;
      if (s === 'player' || s instanceof Creature) c.burnSrc = s;
      return true;
    }
    return false;
  }

  _endSlow(c) {
    c.slowT = 0; c.slowK = 1;
    if (!(c.chillT > 0)) this._tintFrost(c, false);             // (v5: a chilled animal stays frosted)
  }

  _clearStatus(c) {
    c.chillT = 0;
    if (c.slowT > 0 || c._tint) this._endSlow(c);
    c.burnT = 0; c.burnDps = 0; c.burnSrc = null; c.burnAcc = 0;
  }

  // v5 (§22.12): is the status 'slow' | 'burn' | 'chill' active on c?
  hasStatus(c, kind) {
    if (!(c instanceof Creature) || !c.alive) return false;
    if (kind === 'chill') return c.chillT > 0;
    if (kind === 'slow') return c.slowT > 0;
    if (kind === 'burn') return c.burnT > 0;
    return false;
  }

  // v5: ends (consumes) one status; the frost tint goes when nothing frosty is left. Returns true when it was active.
  clearStatus(c, kind) {
    if (!(c instanceof Creature)) return false;
    if (kind === 'chill') {
      if (!(c.chillT > 0)) return false;
      c.chillT = 0;
      if (!(c.slowT > 0)) this._tintFrost(c, false);
      return true;
    }
    if (kind === 'slow') {
      if (!(c.slowT > 0)) return false;
      this._endSlow(c);
      return true;
    }
    if (kind === 'burn') {
      if (!(c.burnT > 0)) return false;
      c.burnT = 0; c.burnDps = 0; c.burnSrc = null; c.burnAcc = 0;
      return true;
    }
    return false;
  }

  // v5: heals a companion (tamed or spirit wolf) by n, capped at its max. hp. Green '+n' float unless opts.float === false
  // (only when at least 1 hp was restored). Returns the hp actually restored.
  heal(c, n, opts) {
    if (!(c instanceof Creature) || !c.alive || !c.tamed || c._banishQ) return 0;
    const amt = Math.max(0, CRT_num(n, 0));
    if (!(amt > 0) || c.hp >= c.maxHp) return 0;
    const before = c.hp;
    c.hp = Math.min(c.maxHp, c.hp + amt);
    const healed = c.hp - before;
    if (healed >= 1 && !(opts && opts.float === false)) CRT_float(c, '+' + Math.round(healed), '#8fdc7a');
    return healed;
  }

  // v5 Seelenstärke: talents changed → every live elemental recomputes its max. hp (hp keeps its share). Spirits in the
  // realm take the new maximum on their next summon.
  // On a load (65-magic restores after creatures) the saved hp counts, not the ratio against the pre-load talents.
  _refreshSoul(e) {
    if (!this._ready) return;
    const tl = this._tamed, load = !!(e && e.reason === 'load');
    let changed = false;
    for (let i = 0; i < tl.length; i++) {
      const c = tl[i];
      if (!c.elem || !c.alive || c._banishQ) { c._loadHp = 0; continue; }
      const old = c.maxHp, ratio = old > 0 ? clamp(c.hp / old, 0, 1) : 1;
      c.setLevel(c.level, false);
      if (load && c._loadHp > 0) c.hp = clamp(c._loadHp, 1, c.maxHp);
      else c.hp = clamp(Math.round(c.maxHp * ratio * 100) / 100, 1, c.maxHp);
      c._loadHp = 0;
      if (c.maxHp !== old) changed = true;
    }
    // final fix: bound elementals resting in the spirit realm follow the talents too (their record's maxHp was computed
    // with the talents of the moment it was written — on a load that is BEFORE 65-magic restored, so the saved hp is
    // kept raw in rec._loadHp and only clamped here)
    const sp = this._spirits;
    for (let i = 0; i < sp.length; i++) {
      const r = sp[i], m = this._spiritMaxHp(r);
      if (!(m > 0)) { r._loadHp = 0; continue; }
      const old = CRT_num(r.maxHp, m), ratio = old > 0 ? clamp(CRT_num(r.hp, old) / old, 0, 1) : 1;
      if (load && r._loadHp > 0) r.hp = Math.round(clamp(r._loadHp, 1, m) * 100) / 100;
      else if (m !== old) r.hp = Math.round(clamp(m * ratio, 1, m) * 100) / 100;
      r._loadHp = 0;
      if (m !== old) { r.maxHp = m; changed = true; }
    }
    if (changed) { G.events.emit('elementalsChanged'); G.events.emit('creaturesChanged'); }
  }

  // max. hp of a spirit record with the current talents (= Creature.setLevel for an elemental); 0 for an odd record
  _spiritMaxHp(r) {
    const def = r ? CREATURE_DEFS[r.species] : null, F = def && typeof ELEMENTALS !== 'undefined' ? ELEMENTALS[r.species] : null;
    if (!def || !F) return 0;
    const level = clamp(Math.floor(CRT_num(r.level, 1)), 1, CRT_MAX_LEVEL);
    return Math.max(1, Math.round(def.hp * (1 + 0.06 * (level - 1)) * CRT_num(F.hpMult, 1) * CRT_magicMult('elemHpMult')));
  }

  _tintFrost(c, on) {
    if (c._tint === on) return;
    c._tint = on;
    if (typeof Models === 'undefined' || typeof Models.tintCreature !== 'function') return;
    try { Models.tintCreature(c.model, on ? 'frost' : null); } catch (err) { /* cosmetic only */ }
  }

  _wade(c) {
    const A = CRT_AI[c.species];
    return c.tamed ? A.wade * 0.9 : 0.3;
  }

  _footsteps(c, dt) {
    if (c.speed < 0.7 || c.air > 0) { return; }
    const A = CRT_AI[c.species];
    c.stepAcc += c.speed * dt;
    const stride = c.running ? A.strideRun : A.stride;
    if (c.stepAcc < stride) return;
    c.stepAcc -= stride;
    if (c.stepAcc > stride) c.stepAcc = 0;
    if (c.pd > 48) return;
    const wet = c.groundY < WATER_LEVEL - 0.3;
    if (c.rider) {
      const R = CRT_RIDE[c.species] || CRT_RIDE.generic;
      if (wet) CRT_sound('splash', c.pos, 0.45, 0.9 + Math.random() * 0.3);
      else if (A.step) CRT_sound(A.step, c.pos, c.running ? 0.9 : 0.6, A.stepPitch * (0.94 + Math.random() * 0.12));
      else CRT_sound('step', c.pos, c.running ? 1 : 0.75, 0.6 * (0.94 + Math.random() * 0.12));     // paws: a dull thud, no hoof clatter
      CRT_shake(c.running ? R.shakeRun : R.shake);
    } else if (A.step && (c.running || c.species === 'mammoth' || c.def.biped)) {
      if (wet) { if (c.pd < 25) CRT_sound('splash', c.pos, 0.3); }
      else CRT_sound(A.step, c.pos, A.stepVol, A.stepPitch * (0.94 + Math.random() * 0.12));
      if ((c.species === 'mammoth' || c.def.biped) && c.pd < 16) CRT_shake(0.07 * (1 - c.pd / 16));   // (v6: the troll's tread)
    }
  }

  // Soft separation: creatures push each other (and are pushed by the player) apart, weighted by mass.
  _separate(dt) {
    const a = this._near, n = a.length, k = Math.min(1, 9 * dt);
    for (let i = 0; i < n; i++) {
      const ci = a[i];
      if (!ci.alive || ci.air > 0.3) continue;
      const ri = ci.rad, fi = ci.state === 'unconscious';
      for (let j = i + 1; j < n; j++) {
        const cj = a[j];
        if (!cj.alive || cj.air > 0.3) continue;
        const rr = (ri + cj.rad) * 0.82;
        let dx = cj.pos.x - ci.pos.x, dz = cj.pos.z - ci.pos.z;
        if (dx > rr || dx < -rr || dz > rr || dz < -rr) continue;
        const d2 = dx * dx + dz * dz;
        if (d2 >= rr * rr) continue;
        const fj = cj.state === 'unconscious';
        if (fi && fj) continue;
        let d = Math.sqrt(d2);
        if (d < 1e-3) { dx = 1; dz = 0; d = 1; }
        const mi = CRT_AI[ci.species].mass * (ci.rider ? 3 : 1), mj = CRT_AI[cj.species].mass * (cj.rider ? 3 : 1);
        const wi = fi ? 0 : (fj ? 1 : mj / (mi + mj)), wj = fj ? 0 : (fi ? 1 : mi / (mi + mj));
        const push = (rr - d) * k / d;
        ci.pos.x -= dx * push * wi; ci.pos.z -= dz * push * wi;
        cj.pos.x += dx * push * wj; cj.pos.z += dz * push * wj;
        if (wi > 0) ci._sep = true;
        if (wj > 0) cj._sep = true;
      }
      // the player on foot
      if (this._pOk && !this._pMount && !fi && !ci.rider && ci.pd < ri + CRT_PLAYER_R) {
        let dx = ci.pos.x - this._px, dz = ci.pos.z - this._pz, d = Math.sqrt(dx * dx + dz * dz);
        if (d < 1e-3) { dx = Math.sin(ci.yaw); dz = Math.cos(ci.yaw); d = 1; }
        const push = (ri + CRT_PLAYER_R - d) * Math.min(1, 7 * dt / Math.sqrt(CRT_AI[ci.species].mass)) / d;
        ci.pos.x += dx * push; ci.pos.z += dz * push;
        ci._sep = true;
      }
    }
    // nobody is shoved into a wall by a pack mate or the player
    for (let i = 0; i < n; i++) {
      const c = a[i];
      if (!c._sep) continue;
      c._sep = false;
      if (c.alive && c._structNear()) c._bodyCollide();
    }
  }

  // ── once per second: packs drift, population respawns ──
  _slowTick() {
    const w = G.world, packs = this._packs;
    if (!CRT_zone.on) CRT_zoneSetup();                     // (a world whose village arrives late)
    for (let i = packs.length - 1; i >= 0; i--) {
      const p = packs[i];
      if (!p.members.length) { packs.splice(i, 1); continue; }
      if (p.howlCd > 0) p.howlCd -= 1;
      if (p.hungerT > 0) p.hungerT -= 1;
      if (p.target && !this._valid(p.target)) p.target = null;
      p.driftT -= 1;
      if (p.driftT <= 0 && !p.target && !p.stalk && !p.alpha && !p.guard) {   // (an alpha holds its ground: the rumour stays true; guards: their chest)
        p.driftT = rand(50, 120);
        const def = CREATURE_DEFS[p.species];
        for (let t = 0; t < 6; t++) {                      // the herd / pack moves on to new ground
          const a = Math.random() * Math.PI * 2, r = 25 + Math.random() * 40;
          const x = p.hx + Math.cos(a) * r, z = p.hz + Math.sin(a) * r;
          if (x > CRT_BOUND || x < -CRT_BOUND || z > CRT_BOUND || z < -CRT_BOUND) continue;
          if (w.isWater(x, z) || def.biomes.indexOf(w.getBiome(x, z)) < 0 || w.getSlope(x, z) > 0.6) continue;
          if (this._nearVillage(x, z, def)) continue;      // no herd settles in or at the village
          p.hx = x; p.hz = z;
          break;
        }
      }
    }
    this._nightHunt();
    this._guardTick();
    this._natureAura();                                    // v6: Waldgeist-Elch heals around itself once per second
    // respawn of the wild population (out of sight)
    for (const id in CREATURE_DEFS) {
      const def = CREATURE_DEFS[id];
      let alive = 0;
      for (let i = 0; i < this.list.length; i++) { const c = this.list[i]; if (c.species === id && c.alive && !c.tamed && !c.alpha && !c.guard) alive++; }
      if (alive >= def.count) { if (this._respawnT[id] < 30) this._respawnT[id] = rand(40, 80); continue; }
      this._respawnT[id] -= 1;
      if (this._respawnT[id] > 0) continue;
      this._respawnT[id] = rand(40, 80);
      const gs = this._groupSize(def);
      let joined = false;
      for (let i = 0; i < packs.length && !joined; i++) {
        const p = packs[i];
        if (p.species !== id || p.alpha || p.guard || p.members.length >= gs || p.target) continue;
        const dx = p.hx - this._px, dz = p.hz - this._pz;
        if (dx * dx + dz * dz < 125 * 125) continue;
        if (CRT_safeNear(p.hx, p.hz, 6)) continue;         // (a pack whose ground touches the village gets no recruits there)
        this.spawn(id, p.hx + rand(-4, 4), p.hz + rand(-4, 4), { pack: p });
        joined = true;
      }
      if (!joined) {
        const pt = this._findSpawnPoint(def, true);
        if (pt) this._spawnGroup(id, pt.x, pt.z, 1);
      }
    }
  }

  // Night makes the island dangerous (once per second): when it is dark, the nearest wolf pack (up to ~420 m) comes
  // looking for the player — its ground moves to just inside pouncing distance and the wolves trot there (see
  // _thinkWild). From then on the normal hunt takes over: howl, chase — or pacing around the firelight. At dawn
  // (or when the player has fallen) the pack returns to its own territory.
  _endStalk() {
    const packs = this._packs;
    for (let i = 0; i < packs.length; i++) {
      const p = packs[i];
      if (p.stalk) { p.stalk = false; p.hx = p.sx; p.hz = p.sz; p.driftT = rand(50, 120); }
    }
  }

  _nightHunt() {
    const w = G.world, packs = this._packs, px = this._px, pz = this._pz;
    if (!(CRT_num(w.nightFactor(), 0) > 0.5)) { this._huntT = rand(15, 40); this._endStalk(); return; }
    if (!this._pOk || this._pBoat) return;
    // Behind the palisade the night is safe: a pack on the trail gives up and goes home; it comes looking again
    // some time after the player has left the village.
    if (this._pSafe) { this._endStalk(); if (this._huntT < 20) this._huntT = rand(20, 45); return; }
    if (this._huntT > 0) { this._huntT -= 1; return; }
    let best = null, bd = 420;
    for (let i = 0; i < packs.length; i++) {
      const p = packs[i];
      if (p.species !== 'wolf' || p.alpha || p.guard || !p.members.length) continue;
      const m = p.members[0], d = Math.hypot(m.pos.x - px, m.pos.z - pz);
      if (p.stalk && d < 520) { best = p; bd = d; break; }        // the pack that is already on the trail stays on it
      if (d < bd) { bd = d; best = p; }
    }
    if (!best) return;
    if (!best.stalk) { best.stalk = true; best.sx = best.hx; best.sz = best.hz; best.told = false; }
    if (!best.told && bd < 75) {
      best.told = true;
      if (!this._pLit) CRT_notify('Wölfe streifen durch die Nacht – entzünde eine Fackel oder bleib am Feuer!', 'warn');
    }
    if (best.target) return;
    // new ground: on the pack's side of the player, well inside the range at which wolves take up the hunt at night
    const m = best.members[0], a0 = Math.atan2(m.pos.x - px, m.pos.z - pz);
    for (let i = 0; i < 7; i++) {
      const a = a0 + ((i & 1) ? 1 : -1) * Math.ceil(i / 2) * 0.5;
      const x = px + Math.sin(a) * 20, z = pz + Math.cos(a) * 20;
      if (x > CRT_BOUND || x < -CRT_BOUND || z > CRT_BOUND || z < -CRT_BOUND) continue;
      if (w.getHeight(x, z) < WATER_LEVEL + 0.3 || w.getSlope(x, z) > 0.8) continue;
      if (CRT_safeNear(x, z, 8)) continue;                 // never onto the village's doorstep
      best.hx = x; best.hz = z;
      break;
    }
  }

  _ambientVoice() {
    if (!G.state.started) return;
    const near = this._near;
    if (!near.length) return;
    const c = near[(Math.random() * near.length) | 0];
    if (!c.alive || c.rider || c.state === 'unconscious' || c.pd > 45 || c.voiceCd > 0) return;
    const A = CRT_AI[c.species];
    c.voiceCd = 8;
    if (c.species === 'wolf') {
      if (c.state === 'chase') CRT_sound('growl', c.pos, 0.6);
      else if (!c.tamed && G.world.isNight() && Math.random() < 0.5) CRT_sound('howl', c.pos, 0.5, rand(0.9, 1.1));
    } else if (c.species === 'bear') { if (c.state === 'chase') CRT_sound('growl', c.pos, 0.7, 0.7); }
    else CRT_sound(A.voice, c.pos, c.species === 'mammoth' ? 0.4 : 0.3, A.voicePitch * rand(0.92, 1.08));
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // targets
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  _valid(t) { return t === 'player' ? this._pOk : !!(t && t.alive && t.state !== 'unconscious'); }

  _tpos(t) { return t === 'player' ? G.player.pos : t.pos; }

  _trad(t) { return t === 'player' ? this._pRad : t.rad; }

  // Does a wall, palisade, closed door, deck or roof stand between the animal and its target (see _lineBlocked)?
  // Low furniture (chest, bed, workbench, campfire) does not count. Nothing bites or gores through a structure.
  _sightBlocked(c, t) { return this._lineBlocked(c, t); }

  // Melee gate (bite, claw, gore, charge, tusk — wild and tamed, at the windup and at the impact): blocked when a
  // structure stands chest-to-chest between the two bodies (structureBetween), or on the line from the attacker's
  // head to the target's body (G.building.raycast with the physics view: walls, window walls, door frames, closed
  // doors, palisades, decks, roofs — free-standing pieces only from 2.2 m up, like structureBetween and the gap
  // search: a wolf bites across a chest, a bed or a workbench), or when a static village structure is in the way
  // (G.world.raycastStatic).
  _lineBlocked(c, t) {
    if (!c || !t) return false;
    if (this.structureBetween(c, t)) return true;
    const bl = G.building, w = G.world;
    const hasB = !!bl && typeof bl.raycast === 'function' && !!bl.pieces && bl.pieces.length > 0;
    const hasW = !!w && typeof w.raycastStatic === 'function';
    if (!hasB && !hasW) return false;
    const be = c.bodyE, s = c.scl, p = c.pos, hr = be.front * s * 0.8;
    const ox = p.x + Math.sin(c.yaw) * hr, oy = p.y + Math.min(be.headY * s, 2.4), oz = p.z + Math.cos(c.yaw) * hr;
    const B = t === 'player' ? this._pMount : t, tp = B ? B.pos : G.player.pos;
    if (!tp) return false;
    const dx = tp.x - ox, dy = tp.y + (B ? Math.min(B.hgt * 0.55, 1.2) : 1.0) - oy, dz = tp.z - oz;
    const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (!(len > 0.25) || len > 40) return false;
    const ux = dx / len, uy = dy / len, uz = dz / len;
    if (hasB && bl.raycast(ox, oy, oz, ux, uy, uz, len, 0, 2.2) < len) return true;
    if (hasW && w.raycastStatic(ox, oy, oz, ux, uy, uz, len) < len) return true;
    return false;
  }

  // Public (melee in both directions): is a solid structure between two bodies? a, b: 'player' | Creature.
  structureBetween(a, b) {
    const bl = G.building;
    if (!bl || typeof bl.raycast !== 'function' || !bl.pieces || !bl.pieces.length || !a || !b) return false;
    const A = a === 'player' ? this._pMount : a, B = b === 'player' ? this._pMount : b;     // a rider counts as his mount
    const pa = A ? A.pos : G.player.pos, pb = B ? B.pos : G.player.pos;
    if (!pa || !pb) return false;
    const oy = pa.y + (A ? Math.min(A.def.height * 0.55, 1.2) : 1.0);
    const dx = pb.x - pa.x, dy = pb.y + (B ? Math.min(B.def.height * 0.55, 1.2) : 1.0) - oy, dz = pb.z - pa.z;
    const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (len < 0.3 || len > 20) return false;
    return bl.raycast(pa.x, oy, pa.z, dx / len, dy / len, dz / len, len, 0, 2.2) < len;
  }

  // Ways to a target behind timber: rays from its chest in 64 directions; where one runs free for at least 2.5 m (up to
  // 12 m) there is open space (an open door, a missing wall, the end of a palisade, the room around it) — and every
  // point on such a ray sees the target. Fills _gapDir with the unit directions (x, z interleaved) and _gapLen with
  // their free lengths; cached for ~0.3 s (it is nearly always the player).
  _gaps(t) {
    if (this._gapFor === t && this._clock - this._gapAt < 0.3) return this._gapN;
    const bl = G.building, B = t === 'player' ? this._pMount : t, p = B ? B.pos : G.player.pos, g = this._gapDir;
    const y = p.y + (B ? Math.min(B.def.height * 0.55, 1.2) : 1.0);
    let n = 0;
    for (let i = 0; i < 64; i++) {
      const a = i * (Math.PI / 32), ux = Math.sin(a), uz = Math.cos(a);
      const f = bl.raycast(p.x, y, p.z, ux, 0, uz, 12, 0.25, 2.2);
      if (f >= 2.5) { this._gapLen[n >> 1] = f > 12 ? 12 : f; g[n++] = ux; g[n++] = uz; }
    }
    this._gapFor = t; this._gapAt = this._clock; this._gapN = n;
    this._gapX = p.x; this._gapY = y; this._gapZ = p.z;
    return n;
  }

  // The nearest spot from which c would see its target t and which c can see itself (→ c.gapX / c.gapZ). An animal too
  // wide for a doorway (!c.fitsDoor) only counts openings its whole body fits through.
  _findGap(c, t) {
    const n = this._gaps(t);
    if (!n) return false;
    const bl = G.building, g = this._gapDir, tx = this._gapX, ty = this._gapY, tz = this._gapZ, p = c.pos;
    const oy = p.y + Math.min(c.def.height * 0.55, 1.2), dy = ty - oy;
    let best = Infinity, found = false;
    for (let i = 0; i < n; i += 2) {
      const ux = g[i], uz = g[i + 1], s0 = (p.x - tx) * ux + (p.z - tz) * uz, sm = this._gapLen[i >> 1] - 0.6;
      // the point on the free ray abreast of c, else further out (seen round the corner of the hut from the side)
      for (let k = 0; k < 4; k++) {
        const s = clamp(s0 + k * 2.5, 1.5, sm);
        if (k > 0 && s <= clamp(s0 + (k - 1) * 2.5, 1.5, sm)) break;
        const qx = tx + ux * s, qz = tz + uz * s, dx = qx - p.x, dz = qz - p.z, d2 = dx * dx + dz * dz;
        const cost = Math.sqrt(d2) + s;
        if (cost >= best) break;
        const len = Math.sqrt(d2 + dy * dy);
        if (len > 0.3 && bl.raycast(p.x, oy, p.z, dx / len, dy / len, dz / len, len, 0.1, 2.2) < len) continue;
        // too wide for a doorway (alpha bear, mammoth): the free ray needs room for its whole body
        if (!c.fitsDoor && bl.raycast(tx, ty, tz, ux, 0, uz, s, c._realHalf(), 2.2) < s) break;
        best = cost; c.gapX = qx; c.gapZ = qz; found = true;
        break;
      }
    }
    if (found) return true;
    // (the reverse search costs ~100 rays: at most every 0.8 s per animal, the last answer — and spot — stand meanwhile)
    if (this._clock < c.exitAt) return c.exitOk;
    c.exitAt = this._clock + 0.8;
    c.exitOk = this._findExit(c, tx, ty, tz);
    return c.exitOk;
  }

  // Within 1 m of its gap spot: the next waypoint (→ this._gx / _gz) is 1.5 m further along the free line from the
  // spot towards the target (tx, tz) — pure pursuit onto the line, through the opening. False while still further away.
  _gapAhead(c, tx, tz) {
    const hx = c.gapX - c.pos.x, hz = c.gapZ - c.pos.z;
    if (hx * hx + hz * hz > 1) return false;
    let ux = tx - c.gapX, uz = tz - c.gapZ;
    const L = Math.sqrt(ux * ux + uz * uz);
    if (L < 1e-3) { this._gx = tx; this._gz = tz; return true; }
    const k = Math.min(1.5, L) / L;
    this._gx = c.gapX + ux * k; this._gz = c.gapZ + uz * k;
    return true;
  }

  // The other way round (c is the one shut in, e.g. a companion in a hut whose master stands outside, seen at a slant
  // through the door): rays from c's chest in 32 directions; a spot on one of them from which the target is in sight.
  _findExit(c, tx, ty, tz) {
    const bl = G.building, p = c.pos, oy = p.y + Math.min(c.hgt * 0.55, 1.2), pad = c.fitsDoor ? 0.1 : c._realHalf();
    let best = Infinity, found = false;
    for (let i = 0; i < 32; i++) {
      const a = i * (Math.PI / 16), ux = Math.sin(a), uz = Math.cos(a);
      const f = bl.raycast(p.x, oy, p.z, ux, 0, uz, 10, 0.2, 2.2);
      const fl = (f > 10 ? 10 : f) - 0.5;
      if (fl < 1) continue;
      for (let k = 0; k < 2; k++) {
        const s = k ? fl * 0.55 : fl;
        if (s < 0.8) break;
        const qx = p.x + ux * s, qz = p.z + uz * s, dx = tx - qx, dy = ty - oy, dz = tz - qz;
        const len = Math.sqrt(dx * dx + dy * dy + dz * dz), cost = s + len;
        if (cost >= best) continue;
        if (len > 0.3 && bl.raycast(qx, oy, qz, dx / len, dy / len, dz / len, len, pad, 2.2) < len) continue;
        best = cost; c.gapX = qx; c.gapZ = qz; found = true;
      }
    }
    return found;
  }

  // Firelight: the target stands in the glow of a lit fire, or it is the player with a burning torch in his fist.
  _lit(t) {
    if (t === 'player') return this._pLit;
    const b = G.building;
    return !!b && typeof b.isWarmAt === 'function' && b.isWarmAt(t.pos);
  }

  // Refreshes (at think rate) what the fight code needs to know about the way to the target.
  _thinkFight(c, tdt) {
    const t = c.target;
    // going round an obstacle: is it pushing against the timber instead of getting anywhere?
    const mx = c.pos.x - c.lx, mz = c.pos.z - c.lz, want = c.speed * tdt;
    c.lx = c.pos.x; c.lz = c.pos.z;
    if (c.pressT > 0) c.pressT -= tdt;
    if (c.sightBlk && c.speed > 1) {
      const m2 = mx * mx + mz * mz;
      if (m2 < want * want * 0.25) c.pressT = 1.2;
      if (m2 < want * want * 0.01) { if (++c.pressN >= 3) { c.pressN = 0; c.circleDir = -c.circleDir; } } else c.pressN = 0;
    }
    if (!t || (c.state !== 'chase' && c.state !== 'attack') || !this._valid(t)) { c.sightBlk = false; c.hasGap = false; c.shy = false; c.holdBack = false; return; }
    c.sightBlk = this._sightBlocked(c, t);
    c.hasGap = c.sightBlk && this._findGap(c, t);
    if (c.tamed || c.species !== 'wolf') { c.shy = false; c.holdBack = false; return; }
    // wolves fear fire — unless they have just been hurt
    const was = c.shy;
    c.shy = !c.alpha && c.combatT <= 0 && this._lit(t);
    if (c.shy && !was && t === 'player' && c.pd < 30 && this._fireHintT <= 0) {
      this._fireHintT = 90;
      CRT_notify('Die Wölfe scheuen das Feuer – bleib im Licht.', 'info');
    }
    // at most two of a pack are at the same throat at once; the others wait for an opening
    const pack = c.pack;
    let ahead = 0;
    if (pack && pack.members.length > 2) {
      const tp = this._tpos(t), ex = tp.x - c.pos.x, ez = tp.z - c.pos.z, d2 = ex * ex + ez * ez;
      for (let i = 0; i < pack.members.length; i++) {
        const m = pack.members[i];
        if (m === c || !m.alive || m.target !== t || (m.state !== 'chase' && m.state !== 'attack')) continue;
        const mx = tp.x - m.pos.x, mz = tp.z - m.pos.z, md2 = mx * mx + mz * mz;
        if (md2 < d2 || (md2 === d2 && m.id < c.id)) ahead++;
      }
    }
    c.holdBack = ahead >= 2;
  }

  // A wild animal gives its target up. flee = true: if it was hurt moments ago by something it could not get at,
  // it runs out of range instead of standing there as a pincushion.
  _breakOff(c, t, flee) {
    const pack = c.pack;
    if (pack && pack.target === t) pack.target = null;
    const run = flee && c.combatT > 0 && !!t && this._valid(t);
    let fx = 0, fz = 0;
    if (run) { const tp = this._tpos(t); fx = tp.x; fz = tp.z; }
    this._dropTarget(c);
    c.calmT = rand(6, 10);
    if (run) { this._startFlee(c, fx, fz, rand(8, 10)); c.calmT = rand(12, 16); }
  }

  _dropTarget(c) {
    c.target = null;
    c.sub = '';
    c.gnawing = false;
    c.chaseT = 0;
    if (!c.alive || c.state === 'unconscious') return;
    if (c.tamed) c.state = c.mode === 'stay' ? 'stay' : 'follow';
    else this._toIdle(c, rand(1, 3), false);
  }

  _toIdle(c, pause, graze) {
    c.state = 'idle';
    c.sub = '';
    c.stateT = pause;
    if (graze && c.def.diet === 'herb' && pause > 3.2 && Math.random() < 0.6) c.model.play('eat', Math.min(pause - 0.4, 2.4 + Math.random()));
  }

  _homeX(c) { return c.pack ? c.pack.hx + c.ox : c.ax; }
  _homeZ(c) { return c.pack ? c.pack.hz + c.oz : c.az; }

  _pickWander(c) {
    const def = c.def, w = G.world, hx = this._homeX(c), hz = this._homeZ(c);
    const far = Math.hypot(c.pos.x - hx, c.pos.z - hz) > 30 || !!(c.pack && c.pack.stalk);   // on the trail: stay together
    for (let t = 0; t < 5; t++) {
      const a = Math.random() * Math.PI * 2, r = far ? Math.random() * 6 : 5 + Math.random() * 16;
      const x = hx + Math.cos(a) * r, z = hz + Math.sin(a) * r;
      if (x > CRT_BOUND || x < -CRT_BOUND || z > CRT_BOUND || z < -CRT_BOUND) continue;
      if (w.getHeight(x, z) < WATER_LEVEL + 0.1) continue;
      if (!far && def.biomes.indexOf(w.getBiome(x, z)) < 0) continue;
      if (w.getSlope(x, z) > 0.8) continue;
      if (CRT_safeNear(x, z, 3)) continue;                 // the village is nobody's pasture
      c.tx = x; c.tz = z;
      c.state = 'wander';
      c.sub = '';
      c.gait = far ? 1.15 : rand(0.6, 0.9);
      c.stateT = Math.hypot(x - c.pos.x, z - c.pos.z) / Math.max(0.5, def.walkSpeed * c.gait) * 1.5 + 4;
      return;
    }
    this._toIdle(c, rand(1.5, 4), true);
  }

  _startFlee(c, fromX, fromZ, time) {
    if (!c.alive || c.state === 'unconscious' || c.tamed) return;
    const fresh = c.state !== 'flee';
    c.state = 'flee';
    c.sub = '';
    c.target = null;
    c.fx = fromX; c.fz = fromZ;
    if (time > c.stateT || fresh) c.stateT = time;
    if (fresh && c.voiceCd <= 0 && c.pd < 50) {
      c.voiceCd = 5;
      const A = CRT_AI[c.species];
      if (c.def.temperament === 'skittish' || c.species === 'boar') CRT_sound(A.voice, c.pos, 0.6, A.voicePitch * rand(0.95, 1.1));
    }
  }

  // Nearest danger for a skittish animal within `range`; stores its position in _thrX/_thrZ.
  _threat(c, range) {
    let best = Infinity;
    if (this._pOk && c.pd < range * (this._pMount ? 1.15 : 1)) { best = c.pd; this._thrX = this._px; this._thrZ = this._pz; }
    const list = this.list, pr = range * 0.75;
    for (let i = 0; i < list.length; i++) {
      const o = list[i];
      if (o === c || !o.alive || o.state === 'unconscious') continue;
      const hunting = o.target === c;
      if (!hunting && (o.def.diet !== 'meat' || (o.tamed && o.stance !== 'aggressive'))) continue;   // (v6: stance)
      const dx = o.pos.x - c.pos.x, dz = o.pos.z - c.pos.z;
      if (dx > range || dx < -range || dz > range || dz < -range) continue;
      const d = Math.sqrt(dx * dx + dz * dz);
      if (d < (hunting ? range : pr) && d < best) { best = d; this._thrX = o.pos.x; this._thrZ = o.pos.z; }
    }
    return best;
  }

  // Herd members close by bolt as well.
  _alertHerd(c, fromX, fromZ) {
    const pack = c.pack;
    if (!pack) return;
    for (let i = 0; i < pack.members.length; i++) {
      const m = pack.members[i];
      if (m === c || !m.alive || m.state === 'unconscious' || m.state === 'flee') continue;
      if (Math.hypot(m.pos.x - c.pos.x, m.pos.z - c.pos.z) < 32) this._startFlee(m, fromX, fromZ, rand(3.5, 6));
    }
  }

  // What an aggressive wild creature would go for right now (or null).
  _acquire(c) {
    const def = c.def;
    let range = def.aggroRange;
    if (c.species === 'wolf') range *= 1 + 0.4 * CRT_num(G.world.nightFactor(), 0);
    if (def.nocturnal) range *= CRT_num(G.world.nightFactor(), 0) > 0.5 ? 1.5 : 0.6;   // v6: the panther hunts at night
    let best = null, bd = Infinity;
    // (nothing inside the village's safe zone is prey: not the player, not his animals, not the deer at the fence)
    const zone = CRT_zone.on;
    if (this._pOk && !this._pBoat && !this._pSafe && c.pd < range) { best = 'player'; bd = c.pd; }
    const tl = this._tamed, tr = range * 0.75;
    for (let i = 0; i < tl.length; i++) {
      const o = tl[i];
      if (!o.alive || o.rider) continue;
      const d = Math.hypot(o.pos.x - c.pos.x, o.pos.z - c.pos.z);
      if (d < tr && d < bd && !(zone && CRT_inSafe(o.pos.x, o.pos.z))) { best = o; bd = d; }
    }
    const sw = this._spiritWolves;                         // v5: the player's spirit wolves are fair game as well
    for (let i = 0; i < sw.length; i++) {
      const o = sw[i];
      if (!o.alive || o._banishQ) continue;
      const d = Math.hypot(o.pos.x - c.pos.x, o.pos.z - c.pos.z);
      if (d < tr && d < bd && !(zone && CRT_inSafe(o.pos.x, o.pos.z))) { best = o; bd = d; }
    }
    if (!best && c.species === 'wolf' && c.pack && c.pack.hungerT <= 0) {
      const list = this.list;
      for (let i = 0; i < list.length; i++) {
        const o = list[i];
        if (o.species !== 'deer' || !o.alive || o.tamed) continue;
        const d = Math.hypot(o.pos.x - c.pos.x, o.pos.z - c.pos.z);
        if (d < range && d < bd && !(zone && CRT_inSafe(o.pos.x, o.pos.z))) { best = o; bd = d; }
      }
      if (best) c.pack.hungerT = rand(70, 150);
    }
    return best;
  }

  // The pack goes on the hunt: with howl = true everybody first stops, faces the prey and howls.
  _packHunt(c, target, howl) {
    const pack = c.pack;
    if (!pack) { c.target = target; c.state = 'chase'; c.sub = ''; c.chaseT = 0; return; }
    pack.target = target;
    if (howl && pack.howlCd > 0) howl = false;
    if (howl) pack.howlCd = 30;
    let n = 0;
    for (let i = 0; i < pack.members.length; i++) {
      const m = pack.members[i];
      if (!m.alive || m.state === 'unconscious' || m.state === 'attack') continue;
      if (m !== c && (m.target || Math.hypot(m.pos.x - c.pos.x, m.pos.z - c.pos.z) > 60)) continue;
      m.calmT = 0;
      if (howl) {
        m.state = 'idle'; m.sub = 'howl'; m.stateT = 1.35 + n * 0.25 + Math.random() * 0.3; m.target = null;
        if (n < 2) CRT_sound('howl', m.pos, n === 0 ? 1 : 0.6, n === 0 ? 1 : 1.18);
      } else {
        m.target = target; m.state = 'chase'; m.sub = ''; m.chaseT = 0;
        if (n === 0 && m.voiceCd <= 0) { m.voiceCd = 4; CRT_sound('growl', m.pos, 0.8); }
      }
      n++;
    }
  }

  _endAlert(c) {
    const sub = c.sub;
    c.sub = '';
    if (sub === 'howl') {
      const t = c.pack ? c.pack.target : null;
      if (t && this._valid(t)) { c.target = t; c.state = 'chase'; c.chaseT = 0; }
      else this._toIdle(c, rand(1, 2.5), false);
      return;
    }
    const t = c.warnTarget;
    c.warnTarget = null;
    if (c.species === 'bear' && t && this._valid(t)) {
      const tp = this._tpos(t);
      if (Math.hypot(tp.x - c.pos.x, tp.z - c.pos.z) < c.def.aggroRange * 0.95) { c.target = t; c.state = 'chase'; c.chaseT = 0; return; }
      c.calmT = 4;
    }
    this._toIdle(c, rand(1, 2.5), false);
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // village safe zone, alpha beasts, rumour (v2 — CONTRACT §19.9)
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // A wild animal stands inside the safe zone (shoved over the line, woken up there, …): it drops everything and
  // runs straight out; its ground moves out with it. If something keeps it in (the palisade), it is put outside.
  _evict(c, tdt) {
    const Z = CRT_zone, pack = c.pack;
    if (pack && c.target && pack.target === c.target) pack.target = null;
    if (pack && CRT_safeNear(pack.hx + c.ox, pack.hz + c.oz, 3) && this._safeExit(c.pos.x, c.pos.z)) {
      pack.hx = this._exX - c.ox; pack.hz = this._exZ - c.oz;
    }
    c.zoneT += tdt;
    if (c.zoneT > 10 && this._safeExit(c.pos.x, c.pos.z)) {
      const h = CRT_num(G.world.getHeight(this._exX, this._exZ), c.groundY);
      c.pos.set(this._exX, h, this._exZ);
      c.groundY = h;
      c.speed = 0; c.kx = 0; c.kz = 0; c.zoneT = 0;
      c.target = null;
      this._toIdle(c, rand(1, 3), false);
      c.calmT = 10;
      return;
    }
    this._startFlee(c, Z.x, Z.z, 4);
    c.fx = Z.x; c.fz = Z.z;
    if (c.stateT < 2) c.stateT = 2;
    if (c.calmT < 8) c.calmT = 8;
  }

  // The look of an alpha beast: larger, a dark coat with an ember sheen, glowing eyes. Materials are clones of the
  // shared species materials (cached: all alphas share them); no lights.
  _alphaLook(c) {
    const g = c.model.group;
    g.scale.setScalar(c.scl);
    if (!this._alphaMats) {
      this._alphaMats = new Map();
      this._eyeGeo = new THREE.SphereGeometry(1, 8, 6);
      this._eyeMat = new THREE.MeshBasicMaterial({ color: 0xff5a1e });
      const tex = makeCanvasTexture(64, 64, (ctx, w, h) => {
        const gr = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
        gr.addColorStop(0, 'rgba(255,214,150,1)');
        gr.addColorStop(0.22, 'rgba(255,120,40,0.75)');
        gr.addColorStop(0.55, 'rgba(210,50,10,0.22)');
        gr.addColorStop(1, 'rgba(120,20,0,0)');
        ctx.clearRect(0, 0, w, h);
        ctx.fillStyle = gr;
        ctx.fillRect(0, 0, w, h);
      });
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      // (same program as the overhead bars: no fog, not tone-mapped → no shader compile when the first alpha shows up;
      //  ember eyes that glow through the mist suit the beast anyway)
      this._glowMat = new THREE.SpriteMaterial({ map: tex, color: 0xffffff, transparent: true, depthWrite: false, fog: false, toneMapped: false, blending: THREE.AdditiveBlending });
    }
    const map = this._alphaMats, bone = Mats.get('bone'), eye = Mats.get('eye');
    const conv = (m) => {
      if (!m || m === bone || m === eye || !m.color || !m.emissive) return m;      // tusks / teeth stay ivory; unlit parts as they are
      let a = map.get(m);
      if (!a) {
        a = m.clone();
        a.color.multiplyScalar(0.66).lerp(CRT_tmpColor.setHex(0x4a140a), 0.2);
        a.emissive.setHex(0x2a0904);
        a.emissiveIntensity = 0.4;
        map.set(m, a);
      }
      return a;
    };
    g.traverse((o) => {
      if (!o.isMesh) return;
      const m = o.material;
      if (Array.isArray(m)) {
        let arr = map.get(m);
        if (!arr) { arr = m.map(conv); map.set(m, arr); }
        o.material = arr;
      } else o.material = conv(m);
    });
    const head = g.getObjectByName('head'), E = CRT_ALPHA[c.species].eye;
    if (head) {
      for (let s = -1; s <= 1; s += 2) {
        const ball = new THREE.Mesh(this._eyeGeo, this._eyeMat);
        ball.position.set(s * E[0], E[1], E[2]);
        ball.scale.setScalar(E[3]);
        ball.castShadow = false;
        head.add(ball);
        const glow = new THREE.Sprite(this._glowMat);
        glow.position.set(s * (E[0] + E[3] * 0.7), E[1], E[2] + E[3] * 0.5);
        glow.scale.setScalar(E[3] * 6.5);
        head.add(glow);
      }
    }
  }

  // An alpha has taken up the fight with the player: announce it once.
  _alphaChallenge(c) {
    c.told = true;
    // (the display name is used like a proper name, without an article: "Alpha-Nordischer Bär stellt sich …")
    CRT_notify(c.displayName() + ' stellt sich dir zum Kampf!', 'warn');
    if (c.species === 'wolf') CRT_sound('howl', c.pos, 1, 0.78);
    else if (c.species === 'bear') CRT_sound('bearRoar', c.pos, 1, 0.8);
    else if (c.species === 'mammoth') CRT_sound('trumpet', c.pos, 1, 0.82);
    else CRT_sound(CRT_AI[c.species].voice, c.pos, 1, 0.8);
    if (c.pd < 30) CRT_shake(0.18 * (1 - c.pd / 30));
  }

  // Ground for a new alpha of this kind: its own biome, well away from the village (≥ 140 m), from the player
  // (≥ 90 m) and from the landing beach, not crowding its own kind — and of all such spots one at a decent
  // march from the village rather than at the far end of the island. → _exX / _exZ.
  _findAlphaPoint(def) {
    const w = G.world, Z = CRT_zone, sp = w.spawnPoint;
    const ox = Z.on ? Z.x : (sp ? sp.x : 0), oz = Z.on ? Z.z : (sp ? sp.z : 0);
    const want = rand(190, 340);
    let found = false, bs = Infinity;
    for (let t = 0; t < 36; t++) {
      const p = w.randomPointInBiome(def.biomes);
      if (!p) continue;
      const x = p.x, z = p.z;
      let dx = x - this._px, dz = z - this._pz;
      if (dx * dx + dz * dz < 90 * 90) continue;
      dx = x - ox; dz = z - oz;
      const dv = Math.sqrt(dx * dx + dz * dz);
      if (Z.on && (dv < 140 || CRT_safeNear(x, z, 12))) continue;
      if (sp) { dx = x - sp.x; dz = z - sp.z; if (dx * dx + dz * dz < 95 * 95) continue; }
      if (!(w.getHeight(x, z) >= WATER_LEVEL + 0.5) || w.getSlope(x, z) > 0.5) continue;
      let score = dv > want ? dv - want : (want - dv) * 2;
      for (let i = 0; i < this._packs.length; i++) {
        const k = this._packs[i];
        if (k.species !== def.id) continue;
        dx = x - k.hx; dz = z - k.hz;
        if (dx * dx + dz * dz < 30 * 30) { score += 80; break; }
      }
      if (score < bs) { bs = score; this._exX = x; this._exZ = z; found = true; }
    }
    return found;
  }

  // Spawns an alpha beast somewhere in the wild (species: optional; otherwise wolf / bear / mammoth, the bigger
  // ones more likely for a seasoned player). Returns the Creature or null.
  _spawnAlpha(species) {
    const order = [];
    if (species && CREATURE_DEFS[species]) order.push(species);
    else {
      // weights by player level (CRT_RUMOR_W; v6: + sabretooth from level 12, troll from level 18)
      const cr = G.craft, lv = cr ? CRT_num(cr.level, 1) : 1, sps = CRT_RUMOR_SPECIES;
      const wOf = (sp) => { const W = CRT_RUMOR_W[sp]; return W && CREATURE_DEFS[sp] && lv >= W[0] ? (lv < 6 ? W[1] : (lv < 12 ? W[2] : W[3])) : 0; };
      let sum = 0;
      for (let i = 0; i < sps.length; i++) sum += wOf(sps[i]);
      let r = Math.random() * sum, first = 'wolf';
      for (let i = 0; i < sps.length; i++) {
        const w = wOf(sps[i]);
        if (w <= 0) continue;
        if (r < w) { first = sps[i]; break; }
        r -= w;
      }
      order.push(first);
      for (let i = 0; i < CRT_RUMOR_SPECIES.length; i++) if (CRT_RUMOR_SPECIES[i] !== first) order.push(CRT_RUMOR_SPECIES[i]);
    }
    for (let i = 0; i < order.length; i++) {
      const def = CREATURE_DEFS[order[i]];
      if (!def || !this._findAlphaPoint(def)) continue;
      const c = this.spawn(order[i], this._exX, this._exZ, { alpha: true });
      if (c) return c;
    }
    return null;
  }

  // Tavern rumour: points to a living alpha beast (an existing one, or a new one somewhere in the wild) and keeps
  // its trail warm for `duration` seconds. Returns { creature, species, name, x, z } or null.
  revealAlpha(duration = 300) {
    if (!this._ready) return null;
    this._cachePlayer();
    let c = this._rumorC && this._rumorC.alive && this._rumorC.alpha && !this._rumorC.tamed ? this._rumorC : null;
    if (!c) {
      let bd = Infinity;
      for (let i = 0; i < this.list.length; i++) {
        const o = this.list[i];
        if (!o.alpha || !o.alive || o.tamed) continue;
        const d = Math.hypot(o.pos.x - this._px, o.pos.z - this._pz);
        if (d < bd) { bd = d; c = o; }
      }
    }
    if (!c) c = this._spawnAlpha(null);
    if (!c) return null;
    this._rumorC = c;
    this._rumorT = Math.max(1, CRT_num(duration, 300));
    return { creature: c, species: c.species, name: c.displayName(), x: c.pos.x, z: c.pos.z };
  }

  // The alpha the current rumour is about (alive, trail still warm) — or null. Read its live position from .pos.
  rumorTarget() {
    const c = this._rumorC;
    return c && this._rumorT > 0 && c.alive ? c : null;
  }

  // Seconds the trail stays warm (0 = no rumour).
  rumorLeft() { return this.rumorTarget() ? this._rumorT : 0; }

  _tickRumor(dt) {
    const c = this._rumorC;
    if (!c || !c.alive || !c.alpha) { this._rumorC = null; this._rumorT = 0; return; }
    if (!G.state.started) return;
    this._rumorT -= dt;
    if (this._rumorT > 0) return;
    this._rumorT = 0;
    this._rumorC = null;
    CRT_notify('Die Fährte ist erkaltet – ' + c.displayName() + ' streift wieder unerkannt durch die Wildnis.', 'info');
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // wild AI
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  _thinkWild(c, tdt) {
    const def = c.def, A = CRT_AI[c.species], pack = c.pack, tmp = def.temperament;
    // The village's safe zone is closed to the wild: an animal that ended up inside is driven out before anything else.
    if (CRT_zone.on) {
      if (CRT_inSafe(c.pos.x, c.pos.z)) { this._evict(c, tdt); return; }
      c.zoneT = 0;
    }
    let t = c.target;
    if (t) {
      let ok = this._valid(t) && !(t === 'player' && this._pBoat), flee = false;
      if (ok) {
        const tp = this._tpos(t), d = Math.hypot(tp.x - c.pos.x, tp.z - c.pos.z);
        const home = Math.hypot(c.pos.x - this._homeX(c), c.pos.z - this._homeZ(c));
        const prey = t !== 'player' && !t.tamed;
        const hurt = c.combatT > 0;       // struck moments ago: it comes for the archer from as far as a bow carries (60 m)
        if (d > (hurt ? 75 : def.aggroRange * 2.2 + 14)) ok = false;
        else if (home > A.leash * (c.alpha ? 1.5 : 1) + (hurt ? 30 : 0) || c.chaseT > (prey ? 9 : 16)) { ok = false; flee = true; }
        // whoever reaches the village is safe: the hunt ends at the border (and an archer on the palisade drives
        // the animal off instead of pinning it there — see _breakOff)
        else if (CRT_zone.on && CRT_inSafe(tp.x, tp.z)) { ok = false; flee = true; }
      }
      if (!ok) { this._breakOff(c, t, flee); t = null; }
      else if (c.alpha && !c.told && t === 'player' && c.pd < 60) this._alphaChallenge(c);
    }
    if (c.state === 'attack' || c.sub === 'howl' || c.sub === 'warn') return;

    if (c.state === 'flee') {
      const thr = this._threat(c, def.aggroRange * 2.2);
      if (thr < Infinity) {
        c.fx = this._thrX; c.fz = this._thrZ;
        if (thr < def.aggroRange * 1.5 && c.stateT < 2.5) c.stateT = 2.5;
      }
      if (c.stateT <= 0) {
        // settle where it ended up if that is still its kind of land, otherwise it will wander back
        if (def.biomes.indexOf(G.world.getBiome(c.pos.x, c.pos.z)) >= 0 && !this._nearVillage(c.pos.x - c.ox, c.pos.z - c.oz, def)) {
          if (pack) { pack.hx = c.pos.x - c.ox; pack.hz = c.pos.z - c.oz; } else { c.ax = c.pos.x; c.az = c.pos.z; }
        }
        this._toIdle(c, rand(1.5, 4), false);
      }
      return;
    }

    if (tmp === 'skittish' || def.dmg <= 0) {
      const thr = this._threat(c, c.calmT > 0 ? def.aggroRange * 0.45 : def.aggroRange);
      if (thr < Infinity) {
        const fx = this._thrX, fz = this._thrZ;
        this._startFlee(c, fx, fz, rand(4, 6.5));
        this._alertHerd(c, fx, fz);
      }
      return;
    }

    if (tmp === 'neutral') {
      // v6 (§23.14.2): def.irritable (Eis-Keiler) shares the boar's temper
      if (!t && (c.species === 'boar' || def.irritable) && this._pOk && !this._pSafe && c.calmT <= 0) {
        // a boar tolerates you … for a moment
        if (c.pd < 3.3 + this._pRad) {
          c.irrit += tdt;
          if (c.irrit > 1.2 && !c.warned) {
            c.warned = true;
            c.state = 'idle'; c.sub = 'warn'; c.stateT = 1.1; c.warnTarget = 'player';
            CRT_sound(A.voice, c.pos, 0.8, 0.9 * A.voicePitch);
            return;
          }
          if (c.irrit > 3.6) { c.irrit = 0; c.warned = false; c.target = 'player'; c.state = 'chase'; c.sub = ''; c.chaseT = 0; }
        } else {
          c.irrit = Math.max(0, c.irrit - tdt * 0.5);
          if (c.irrit === 0) c.warned = false;
        }
      }
      return;
    }

    // aggressive
    if (!t && c.calmT <= 0) {
      const nt = this._acquire(c);
      if (nt) {
        if (c.species === 'wolf') this._packHunt(c, nt, true);
        else if (c.species === 'bear') {
          const tp = this._tpos(nt), d = Math.hypot(tp.x - c.pos.x, tp.z - c.pos.z);
          if (c.warnCd <= 0 && d > def.aggroRange * 0.45) {
            // stands its ground: rears up and roars before it comes for you
            c.warnCd = 14;
            c.state = 'idle'; c.sub = 'warn'; c.stateT = 1.9; c.warnTarget = nt;
            c.model.play('stomp', 1.7);
            CRT_sound('bearRoar', c.pos, 1);
            if (c.pd < 18) CRT_shake(0.1);
          } else if (d < def.aggroRange * 0.8) { c.target = nt; c.state = 'chase'; c.sub = ''; c.chaseT = 0; }
        } else { c.target = nt; c.state = 'chase'; c.sub = ''; c.chaseT = 0; }
      } else if (c.species === 'wolf' && pack && pack.target && this._valid(pack.target)) {
        const tp = this._tpos(pack.target);
        if (Math.hypot(tp.x - c.pos.x, tp.z - c.pos.z) < 60) { c.target = pack.target; c.state = 'chase'; c.sub = ''; c.chaseT = 0; }
      } else if (pack && pack.stalk && c.sub === '' && (c.state === 'idle' || c.state === 'wander')) {
        // night hunt: the pack's ground has moved towards the player (see _nightHunt) → trot there with purpose
        const hx = this._homeX(c), hz = this._homeZ(c);
        if (Math.hypot(c.pos.x - hx, c.pos.z - hz) > 9) { c.tx = hx; c.tz = hz; c.state = 'wander'; c.gait = 1.3; c.stateT = 4; }
      }
    } else if (t && c.species === 'wolf' && !c.alpha && c.hp < c.maxHp * 0.28) {
      // a lone, badly hurt wolf loses its nerve
      let mates = 0;
      if (pack) for (let i = 0; i < pack.members.length; i++) { const m = pack.members[i]; if (m !== c && m.alive && m.state !== 'unconscious') mates++; }
      if (mates === 0) {
        const tp = this._tpos(t);
        this._startFlee(c, tp.x, tp.z, 8);
        c.calmT = 25;
      }
    }
  }

  _actWild(c, dt, full) {
    const def = c.def, wade = 0.3;
    switch (c.state) {
      case 'idle': {
        c.stateT -= dt;
        if (c.sub === 'howl' || c.sub === 'warn') {
          const t = c.sub === 'howl' ? (c.pack ? c.pack.target : null) : c.warnTarget;
          if (t && this._valid(t)) { const tp = this._tpos(t); c._face(tp.x - c.pos.x, tp.z - c.pos.z, dt, 1.2); }
          c._go(dt, 0, 0, 0, full, wade);
          if (c.stateT <= 0) this._endAlert(c);
        } else {
          c._go(dt, 0, 0, 0, full, wade);
          if (c.stateT <= 0) {
            // v6: a nocturnal animal mostly rests by day
            if (def.nocturnal && !(CRT_num(G.world.nightFactor(), 0) > 0.5) && Math.random() < 0.7) this._toIdle(c, rand(6, 14), false);
            else this._pickWander(c);
          }
        }
        break;
      }
      case 'wander': {
        const dx = c.tx - c.pos.x, dz = c.tz - c.pos.z, arrive = def.radius + 1.2;
        c.stateT -= dt;
        if (dx * dx + dz * dz < arrive * arrive || c.stateT <= 0) { this._toIdle(c, rand(2, 7.5), true); c._go(dt, 0, 0, 0, full, wade); }
        else c._go(dt, dx, dz, def.walkSpeed * c.gait, full, wade);
        break;
      }
      case 'flee': {
        let dx = c.pos.x - c.fx, dz = c.pos.z - c.fz;
        if (dx * dx + dz * dz < 1e-4) { dx = Math.sin(c.yaw); dz = Math.cos(c.yaw); }
        c.stateT -= dt;
        c._go(dt, dx, dz, def.runSpeed * (c.stamina <= 1 ? 0.62 : 1), full, wade);
        break;
      }
      case 'chase': this._actChase(c, dt, full, wade); break;
      case 'attack': this._actAttack(c, dt, full, wade); break;
      default: this._toIdle(c, 1, false);
    }
  }

  // ── fighting (wild and tamed) ──────────────────────────────────────────────────────────────
  _actChase(c, dt, full, wade) {
    const t = c.target;
    if (!t || !this._valid(t)) { this._dropTarget(c); c._go(dt, 0, 0, 0, full, wade); return; }
    const def = c.def, tp = this._tpos(t);
    const dx = tp.x - c.pos.x, dz = tp.z - c.pos.z, d = Math.sqrt(dx * dx + dz * dz);
    const reach = c.atkR + this._trad(t) * 0.8;
    if (!c.sightBlk) c.chaseT += dt;           // (time spent at a wall is counted by sightT, with its own limit)

    if ((c.species === 'boar' || c.def.irritable) && (c.sub !== '' || !c.sightBlk) && this._boarCharge(c, dt, full, wade, dx, dz, d, reach)) return;
    // v6 (§23.14.7): troll smash (wild and tamed; AI only) — both fists, 0.6 s, everything hostile within A.r
    if (c.sub === 'smash') { this._smashStep(c, dt, full, wade, dx, dz); return; }
    if (c.def.biped && c.smashCd <= 0 && c.air <= 0 && !c.sightBlk) {
      const SA = CRT_ability(c.species);
      if (SA && SA.kind === 'smash' && d - this._trad(t) <= CRT_num(SA.r, 4)) {
        if (this._lineBlocked(c, t)) c.smashCd = 1;
        else { this._startSmash(c, SA); this._smashStep(c, dt, full, wade, dx, dz); return; }
      }
    }
    // v6: a wild glider (griffin) closes the distance with a glide-leap every 6–10 s
    if (c.def.glider && !c.tamed && c.glideCd <= 0 && c.air <= 0 && d > 8 && !c.sightBlk) {
      if (!this._lineBlocked(c, t) && this._startFlight(c, t, dx, dz, d)) { this._flightStep(c, dt, full); return; }
      c.glideCd = rand(1.5, 3);
    }

    // A wall, a palisade or a closed door in the way: it stops at the outside of the timber and goes round — along
    // the obstacle towards an opening (a gap / open door it can see, else along the timber in one direction); a wild
    // animal that finds no way in gnaws and scratches at the wall for a while (cosmetic, no damage) and loses interest
    // after CRT_BLOCK_GIVEUP seconds (a companion after 8 s).
    if (c.sightBlk && d > 0.01) {
      if (c.sightT === 0) this._blkStart(c);
      if (c.sightT > c.blkMax) { this._blkGiveUp(c, t, dt, full, wade); return; }
      if (c.hasGap) {
        // it knows a way: the end of the palisade, an open door … (the clock runs at half rate — at full rate while it
        // makes no headway, pressing against the timber)
        const gx = c.gapX - c.pos.x, gz = c.gapZ - c.pos.z, g2 = gx * gx + gz * gz;
        c.sightT += c.blocked || c.pressT > 0 ? dt : dt * 0.5;
        c.gnawing = false;
        if (this._gapAhead(c, tp.x, tp.z)) { const hx = this._gx - c.pos.x, hz = this._gz - c.pos.z; c._go(dt, hx, hz, def.walkSpeed * 1.2, full, wade, Math.sqrt(hx * hx + hz * hz)); return; }
        c._go(dt, gx, gz, def.runSpeed * 0.8, full, wade, Math.sqrt(g2));
        return;
      }
      c.sightT += dt;
      if (!c.tamed) {
        c.blkPhT -= dt;
        if (c.blkPhT <= 0) {
          c.blkPh = c.blkPh ? 0 : 1;
          c.blkPhT = c.blkPh ? rand(3.5, 5.5) : rand(3.5, 5);
          if (!c.blkPh) c.circleDir = -c.circleDir;            // next search: the other way round
          c.wallT = 0;
        }
        if (c.blkPh === 1) { this._gnaw(c, dt, full, wade, dx, dz, d); return; }
      }
      c.gnawing = false;
      // (pushing against the timber: no pull towards the target, slide along it instead)
      const k = c.pressT > 0 ? -0.2 : clamp((d - reach) * 0.4, 0, 1.2), s = c.circleDir;
      c._go(dt, -dz / d * s + dx / d * k, dx / d * s + dz / d * k, d > 8 ? def.runSpeed * 0.8 : def.walkSpeed * 1.5, full, wade);
      return;
    }
    c.gnawing = false;
    if (c.blocked && c._structNear()) {
      // a free line, but held up by timber all the same (the frame of a door, a corner): the clock runs on
      if (c.sightT === 0) this._blkStart(c);
      c.sightT += dt;
      if (c.sightT > c.blkMax) { this._blkGiveUp(c, t, dt, full, wade); return; }
    } else if (c.sightT > 0) c.sightT = Math.max(0, c.sightT - dt * 0.5);

    if (c.species === 'wolf' && d > 0.01) {
      const s = c.circleDir;
      // firelight keeps wolves at bay: they pace around it and wait for the prey to step into the dark
      if (c.shy) {
        const k = clamp((d - 12) * 0.5, -1.5, 1.5);
        c._go(dt, -dz / d * s + dx / d * k, dx / d * s + dz / d * k, d > 17 ? def.runSpeed * 0.8 : def.walkSpeed * 1.2, full, wade);
        return;
      }
      // wolves circle their prey while they wait for the next opening (the third of a pack further out)
      if ((c.holdBack && d < 9) || (c.attackCd > 0.35 && d < 7.5)) {
        const k = (d - (c.holdBack ? 5.4 : 3.8)) * 0.7;
        c._go(dt, -dz / d * s + dx / d * k, dx / d * s + dz / d * k, def.walkSpeed * 1.7, full, wade);
        return;
      }
    }

    if (d <= reach) {
      const diff = c._face(dx, dz, dt, 1.5);
      c._go(dt, 0, 0, 0, full, wade);
      if (c.attackCd <= 0 && diff < 0.6 && diff > -0.6) {
        // a wolf pack takes turns: one bite at a time, a breath between them (a lone wolf is not slowed down)
        const pk = c.species === 'wolf' && !c.tamed ? c.pack : null;
        if (pk && pk.members.length > 1 && this._clock < pk.biteAt) c.attackCd = 0.45;
        else if (this._lineBlocked(c, t)) { c.sightBlk = true; c.attackCd = 0.3; }   // no windup against timber
        else { if (pk) pk.biteAt = this._clock + 1.25; this._startAttack(c); }
      }
      return;
    }
    let speed = def.runSpeed * (c.stamina <= 1 ? 0.7 : 1);
    if (d < reach + 2.5) speed = Math.min(speed, Math.max(def.walkSpeed, (d - reach * 0.6) * 3.2));
    if (c.flank !== 0 && d > 3) {
      // pack members fan out and close in from the sides
      const a = Math.atan2(dx, dz) + c.flank * 0.55 * clamp((d - 3) / 10, 0, 1);
      c._go(dt, Math.sin(a), Math.cos(a), speed, full, wade);
    } else c._go(dt, dx, dz, speed, full, wade, d);
  }

  // Blocked by timber: the clock starts (give-up time, first search phase before it gnaws).
  _blkStart(c) {
    c.blkMax = c.tamed ? 8 : rand(CRT_BLOCK_GIVEUP[0], CRT_BLOCK_GIVEUP[1]);
    c.blkPh = 0; c.blkPhT = rand(CRT_BLOCK_GNAW[0], CRT_BLOCK_GNAW[1]);
  }

  // Blocked for too long: a companion forgets the target for a while, a wild animal loses interest (calm for 16-26 s).
  _blkGiveUp(c, t, dt, full, wade) {
    c.sightT = 0; c.gnawing = false;
    if (c.tamed) { c.lost = t; c.lostT = 12; this._dropTarget(c); }
    else { this._breakOff(c, t, true); if (c.state !== 'flee') c.calmT = rand(16, 26); }
    c._go(dt, 0, 0, 0, full, wade);
  }

  // Blocked and no way in: walk up to the timber between itself and its target, then scratch / gnaw at it — attack
  // animation towards the wall (the lunge is clamped by Creature._clampLunge), a dull scratching thud, a little dust.
  // Purely cosmetic: structures take no damage.
  _gnaw(c, dt, full, wade, dx, dz, d) {
    const ux = dx / d, uz = dz / d, p = c.pos, be = c.bodyE, s = c.scl;
    c.gnawing = true;
    c.avoid = 0;
    c.wallT -= dt;
    if (c.wallT <= 0) {                                     // distance snout → timber towards the target (~4 Hz)
      c.wallT = 0.25;
      const bl = G.building, w = G.world, tip = be.front * s - 0.06, hy = p.y + Math.min(be.headY * s, 2.4);
      const ox = p.x + ux * tip, oz = p.z + uz * tip;
      let t = bl && typeof bl.raycast === 'function' ? bl.raycast(ox, hy, oz, ux, 0, uz, 4) : Infinity;
      if (t === Infinity && w && typeof w.raycastStatic === 'function') t = w.raycastStatic(ox, hy, oz, ux, 0, uz, 4);
      if (t === Infinity) t = bl && typeof bl.raycast === 'function' ? bl.raycast(ox, p.y + Math.min(be.midY * s, 2.4), oz, ux, 0, uz, 4) : Infinity;
      c.wallD = t === Infinity ? 9 : t - 0.06;
    }
    const facing = Math.sin(c.yaw) * ux + Math.cos(c.yaw) * uz;
    if (c.wallD > 0.16 && !(c.blocked && facing > 0.9)) {
      // up to the wall (straight: no look-ahead deflection while it means to go there)
      c._go(dt, ux, uz, c.def.walkSpeed * 0.9, full, wade);
      return;
    }
    c._face(ux, uz, dt, 0.8);
    c._go(dt, 0, 0, 0, full, wade);
    c.gnawCd -= dt;
    if (c.gnawCd > 0 || facing < 0.85) return;
    const A = CRT_AI[c.species];
    c.gnawCd = rand(0.95, 1.6);
    c.model.play('attack', A.atkDur * 1.1);
    const wd = Math.max(0, c.wallD) + be.front * s;
    if (c.pd < 45) {
      CRT_sound(Math.random() < 0.6 ? 'chop' : 'hit', p, 0.28, rand(0.5, 0.7));
      if (c.voiceCd <= 0 && Math.random() < 0.35) { c.voiceCd = 3; CRT_sound(A.voice === 'deer' ? 'growl' : A.voice, p, 0.5, A.voicePitch * rand(0.95, 1.1)); }
      this._burst(p.x + ux * wd, c.groundY - 0.05, p.z + uz * wd, 0.18, 3, 0.9, 0.2);
    }
  }

  // Boar: paw the ground, then a straight, hard charge. Returns true while the charge logic owns the frame.
  _boarCharge(c, dt, full, wade, dx, dz, d, reach) {
    const def = c.def;
    if (c.sub === 'windup') {
      c.subT -= dt;
      c._face(dx, dz, dt, 1.6);
      c._go(dt, 0, 0, 0, full, wade);
      if (c.subT <= 0) {
        if (this._lineBlocked(c, c.target)) { c.sub = ''; c.sightBlk = true; c.chargeCd = rand(2, 3); return false; }   // timber in the way: no charge
        c.sub = 'charge'; c.subT = 2.3; c.cyaw = Math.atan2(dx, dz); CRT_sound(CRT_AI[c.species].voice, c.pos, 0.9, 0.82 * CRT_AI[c.species].voicePitch);
      }
      return true;
    }
    if (c.sub === 'charge') {
      c.subT -= dt;
      const m = 0.9 * dt, ad = angleDiff(c.cyaw, Math.atan2(dx, dz));
      c.cyaw += ad > m ? m : (ad < -m ? -m : ad);
      c._go(dt, Math.sin(c.cyaw), Math.cos(c.cyaw), def.runSpeed * 1.4, full, wade);
      if (d < reach * 0.85) {
        c.model.play('attack', 0.45);
        this._strike(c, 1.6, 1.7);
        c.sub = 'recover'; c.subT = 1.1; c.chargeCd = rand(4, 6.5); c.attackCd = def.attackCooldown;
      } else if (c.subT <= 0 || c.blocked || (d > 3 && dx * Math.sin(c.yaw) + dz * Math.cos(c.yaw) < 0)) {
        c.sub = 'recover'; c.subT = 0.9; c.chargeCd = rand(3, 5);
      }
      return true;
    }
    if (c.sub === 'recover') {
      c.subT -= dt;
      c._go(dt, 0, 0, 0, full, wade);
      if (c.subT <= 0) c.sub = '';
      return true;
    }
    if (c.chargeCd <= 0 && d > 5 && d < 17) {
      if (this._lineBlocked(c, c.target)) { c.sightBlk = true; c.chargeCd = rand(1.5, 2.5); return false; }
      c.sub = 'windup'; c.subT = 0.75;
      c.model.play('hurt', 0.5);
      if (c.voiceCd <= 0) { c.voiceCd = 2; CRT_sound(CRT_AI[c.species].voice, c.pos, 0.7, 1.1 * CRT_AI[c.species].voicePitch); }
      return true;
    }
    return false;
  }

  _startAttack(c) {
    const A = CRT_AI[c.species];
    c.state = 'attack';
    c.sub = '';
    c.stateT = A.atkDur;
    c.windup = A.atkDur * A.impact;
    c.hitDone = false;
    c.model.play('attack', A.atkDur);
    if (c.voiceCd <= 0 && c.pd < 40) {
      c.voiceCd = 3 + Math.random() * 3;
      if (c.species === 'wolf') CRT_sound('growl', c.pos, 0.8, rand(0.95, 1.15));
      else if (c.species === 'bear') CRT_sound('bearRoar', c.pos, 0.8, 1.1);
      else if (c.species === 'boar') CRT_sound('boar', c.pos, 0.7);
      else if (c.species === 'mammoth') CRT_sound('trumpet', c.pos, 0.7, 1.05);
      else if (c.species !== 'deer' && c.species !== 'horse' && A.voice) CRT_sound(A.voice, c.pos, 0.7, A.voicePitch * rand(0.95, 1.1));   // v6 beasts
    }
  }

  _actAttack(c, dt, full, wade) {
    const t = c.target, ok = !!t && this._valid(t);
    c.stateT -= dt;
    c.windup -= dt;
    if (ok) {
      const tp = this._tpos(t);
      c._face(tp.x - c.pos.x, tp.z - c.pos.z, dt, 0.7);
      if (!c.hitDone && c.windup <= 0) { c.hitDone = true; this._strike(c, 1, 1); }
    }
    c._go(dt, 0, 0, 0, full, wade);
    if (c.stateT <= 0) {
      c.attackCd = c.def.attackCooldown * rand(0.85, 1.2);
      if (c.species === 'wolf' && Math.random() < 0.4) c.circleDir = -c.circleDir;
      if (ok && this._valid(t)) { c.state = 'chase'; c.sub = ''; }
      else this._dropTarget(c);
    }
  }

  // The blow lands (if the target is still in front and in reach). Returns true on a hit.
  _strike(c, dmgMul, kbMul) {
    const t = c.target;
    if (!t || !this._valid(t)) return false;
    const def = c.def, tp = this._tpos(t);
    const dx = tp.x - c.pos.x, dz = tp.z - c.pos.z, d = Math.sqrt(dx * dx + dz * dz);
    if (d > c.atkR + this._trad(t) + 0.9) return false;
    const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
    if (d > 0.4 && (dx * fx + dz * fz) / d < 0.3) return false;
    if (this._lineBlocked(c, t)) { c.sightBlk = true; return false; }    // the blow lands on timber, not on flesh
    const nx = d > 1e-3 ? dx / d : fx, nz = d > 1e-3 ? dz / d : fz;
    const dmg = c.dmgValue() * dmgMul;
    c.chaseT = 0;
    if (t === 'player') {
      const cb = G.combat;
      if (cb && typeof cb.damagePlayer === 'function') cb.damagePlayer(dmg, c);
    } else {
      const o = this._dmgOpts;
      o.torpor = 0; o.source = c; o.knockback = def.knockback * kbMul; o.dirX = nx; o.dirZ = nz;
      // v4: an elemental's bite / claw goes through combat (shadow crits, frost slow + its effects)
      const cb = G.combat;
      if (c.elem && cb && typeof cb.elementalStrike === 'function') cb.elementalStrike(c, t, dmg, o);
      else this.damage(t, dmg, o);
    }
    return true;
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // tamed companions
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  _thinkTamed(c, tdt) {
    const def = c.def;
    let t = c.target;
    if (t) {
      // never finish off what the player is putting to sleep; never stray too far
      let ok = t !== 'player' && t.alive && !t.tamed && t.state !== 'unconscious' && t.torporHitT >= 6;
      if (ok) {
        if (Math.hypot(t.pos.x - c.pos.x, t.pos.z - c.pos.z) > 45) ok = false;
        else if (c.mode === 'stay') { if (Math.hypot(t.pos.x - c.ax, t.pos.z - c.az) > 14) ok = false; }
        else if (c.pd > 60) ok = false;
      }
      if (!ok) { this._dropTarget(c); t = null; }
    }
    if (c.state === 'attack') return;
    if (t && c.stance === 'passive' && !c.transient) { this._dropTarget(c); t = null; }   // v6: a passive companion never fights
    if (!t && def.dmg > 0 && c.sub !== 'munch') {
      const nt = this._companionTarget(c);
      if (nt) { c.target = nt; c.state = 'chase'; c.sub = ''; c.forage = null; c.chaseT = 0; return; }
    }
    // boars root out berry bushes while they follow
    if (c.species === 'boar' && c.mode === 'follow' && c.state === 'follow' && c.sub === '' && !c.moving && !t) {
      c.forageT -= tdt;
      if (c.forageT <= 0 && c.pd < 16) {
        c.forageT = rand(5, 10);
        if (c.inv.spaceFor('berries') > 0) {
          const nodes = G.world.nodesNear(c.pos.x, c.pos.z, 14, this._nodeBuf);
          let best = null, bd = Infinity;
          for (let i = 0; nodes && i < nodes.length; i++) {
            const n = nodes[i];
            if (!n || !n.alive || !n.pos || CRT_FORAGE_TYPES.indexOf(n.type) < 0) continue;
            if (Math.hypot(n.pos.x - this._px, n.pos.z - this._pz) > 22) continue;
            const d = Math.hypot(n.pos.x - c.pos.x, n.pos.z - c.pos.z);
            if (d < bd) { bd = d; best = n; }
          }
          if (best) { c.forage = best; c.sub = 'forage'; c.subT = 14; }
        }
      }
    }
  }

  // Who should this companion fight? (v6, §23.14.3 — by its stance)
  // passive: nobody. neutral: attackers of the player / the mount / a companion (26 m, stay 11 m) and the player's own
  // quarry (24 m, 12 s). aggressive: neutral + every predator around plus neutral animals that fight back (boars), as
  // long as they are not hopelessly out of its league (no wolf picks a fight with a peaceful mammoth). Harmless game is
  // left alone; never what sleeps, what the player is putting to sleep, or a tamed animal. Spirit wolves: aggressive.
  _companionTarget(c) {
    const st = c.transient ? 'aggressive' : c.stance;
    if (st === 'passive') return null;
    const list = this.list, stay = c.mode === 'stay', aggr = st === 'aggressive', fairHp = c.def.hp * 2.5;
    let best = null, bd = Infinity;
    for (let i = 0; i < list.length; i++) {
      const o = list[i];
      // hands off what the player is putting to sleep right now, and what could not be reached a moment ago
      if (o.tamed || !o.alive || o.state === 'unconscious' || o.torporHitT < 6 || o === c.lost) continue;
      const dx = o.pos.x - c.pos.x, dz = o.pos.z - c.pos.z;
      if (dx > 28 || dx < -28 || dz > 28 || dz < -28) continue;
      const d = Math.sqrt(dx * dx + dz * dz);
      if (d >= bd) continue;
      const ot = o.target;
      const threat = (ot === 'player' || ot === c || (ot && ot !== 'player' && ot.tamed)) && (o.state === 'chase' || o.state === 'attack');
      let want = false;
      if (threat) want = d < (stay ? 11 : 26);
      else if (!stay && o === this._pTarget && o.def.dmg > 0) want = d < 24;
      else if (aggr && o.def.dmg > 0 && (o.def.temperament === 'aggressive' || (o.def.temperament === 'neutral' && o.def.hp <= fairHp))) want = d < 25;
      if (stay && want && Math.hypot(o.pos.x - c.ax, o.pos.z - c.az) > 13) want = false;
      if (want) { best = o; bd = d; }
    }
    return best;
  }

  // Regeneration by eating from its own pack when hurt.
  _tamedUpkeep(c, dt) {
    if (c.hp >= c.maxHp * 0.75) return;
    c.healT -= dt;
    if (c.healT > 0) return;
    c.healT = 5;
    const i = c.bestFoodSlot();
    if (i < 0) return;
    const s = c.inv.slots[i], pts = TAME_FOOD[c.def.diet][s.id];
    c.inv.removeAt(i, 1);
    const heal = c.maxHp * 0.05 + pts * 2;
    c.hp = Math.min(c.maxHp, c.hp + heal);
    if (!c.rider && c.state !== 'chase' && c.state !== 'attack') c.model.play('eat', 1.6);
    CRT_sound('eat', c.pos, 0.5, 0.8);
    CRT_float(c, '+' + Math.round(heal), '#8fdc7a');
  }

  _actTamed(c, dt, full) {
    const wade = CRT_AI[c.species].wade * 0.9;
    if (c.state === 'chase') { this._actChase(c, dt, full, wade); return; }
    if (c.state === 'attack') { this._actAttack(c, dt, full, wade); return; }
    const def = c.def;
    if (c.groundY < WATER_LEVEL - wade - 0.3) {
      // out of its depth (shoved or restored there, rider thrown off): wade back towards the shallows first
      const w = G.world, p = c.pos;
      let bx = 0, bz = 0, bh = c.groundY + 0.02;
      for (let i = 0; i < 8; i++) {
        const a = i * 0.7854, x = p.x + Math.sin(a) * 5, z = p.z + Math.cos(a) * 5, h = w.getHeight(x, z);
        if (h > bh) { bh = h; bx = x - p.x; bz = z - p.z; }
      }
      if (bx !== 0 || bz !== 0) { c._go(dt, bx, bz, def.walkSpeed * 1.4, full, wade); return; }
    }
    // v6: a passive companion below 30 % hp leaves its post and comes to the player's heel
    if (c.mode === 'stay' && !(c.stance === 'passive' && c.hp < c.maxHp * 0.3 && this._pOk && !this._pBoat)) {
      c.state = 'stay';
      const dx = c.ax - c.pos.x, dz = c.az - c.pos.z, d2 = dx * dx + dz * dz;
      if (c.moving) { if (d2 < 1) c.moving = false; } else if (d2 > 9) c.moving = true;
      if (c.moving) c._go(dt, dx, dz, def.walkSpeed, full, wade);
      else { c._go(dt, 0, 0, 0, full, wade); this._idleGraze(c, dt); }
      return;
    }
    c.state = 'follow';
    if (c.pd > (c.transient ? CRT_SPIRIT_TP : 120) && this._pOk && !this._pBoat) { if (this._teleportToPlayer(c)) return; }
    if ((c.sub === 'forage' || c.sub === 'munch') && this._actForage(c, dt, full, wade)) return;
    // Own slot at heel: behind-left / behind-right of the player first, then level with him on either side —
    // never straight behind, that is where the third-person camera sits.
    // v5: spirit wolves keep fixed slots of their own, behind-left / behind-right at 2.5 m (further pairs behind).
    const idx = c.slot, j = idx & 3;
    let ang, dist0;
    if (c.transient) {
      ang = this._pYaw + Math.PI + ((idx & 1) ? -0.8 : 0.8);
      dist0 = 2.5 + Math.max(0, this._pRad - CRT_PLAYER_R) + (idx >> 1) * 1.8;
    } else {
      ang = this._pYaw + Math.PI + ((j & 1) ? -1 : 1) * (1.0 + (j >> 1) * 0.5);
      dist0 = 2.4 + def.radius * 1.5 + this._pRad + (idx >> 2) * 2.5;
    }
    // Inside / next to a hut: the slot moves in until it lies on the master's side of the timber (refreshed ~3 Hz).
    if (c.fWayT - dt <= 0) c.slotK = this._slotRoom(c, ang, dist0);
    const dist = dist0 * c.slotK;
    let sx = this._px + Math.sin(ang) * dist, sz = this._pz + Math.cos(ang) * dist;
    // … and wherever the camera is swung to, the slot and the animal keep clear of it
    const cam = G.camera, cx = cam ? cam.position.x : sx + 99, cz = cam ? cam.position.z : sz;
    const clear = cam && cam.position.y < c.pos.y + def.height + 1.2 ? def.radius + 1.6 : 0;
    let ex = sx - cx, ez = sz - cz, e = Math.sqrt(ex * ex + ez * ez);
    if (e < clear) {
      if (e < 1e-3) { ex = Math.sin(ang); ez = Math.cos(ang); e = 1; }
      sx += ex / e * (clear - e); sz += ez / e * (clear - e);
    }
    // Timber between it and its master (he went into / out of a hut): through the door first. fWay 1 = to the spot
    // in front of the opening from which the master can be seen, 2 = the master is in sight but the slot lies behind
    // a wall → straight to him (it stops at his side).
    c.fWayT -= dt;
    if (c.fWayT <= 0) { c.fWayT = 0.3; c.fWay = this._followWay(c, sx, sz); }
    // (spirit wolves keep their close slots tightly: a loose band would let them idle in the camera lens)
    let gx = sx, gz = sz, arrive = c.transient ? 0.5 : 0.9 + def.radius * 0.4, far = c.transient ? 1.4 : 3.4 + def.radius;
    if (c.fWay === 1) {
      gx = c.gapX; gz = c.gapZ; arrive = 0.3; far = 0.4;
      // close to the spot: on along the free line towards the master (a point 1.5 m further on: it steers onto the line)
      if (this._gapAhead(c, this._px, this._pz)) { gx = this._gx; gz = this._gz; arrive = 0.2; far = 0.3; }
    }
    else if (c.fWay === 2) { gx = this._px; gz = this._pz; arrive = c.rad + this._pRad + 0.7; far = arrive + 0.3; }
    else if (c.fWay === 3) { gx = c.pos.x; gz = c.pos.z; c.moving = false; }
    const dx = gx - c.pos.x, dz = gz - c.pos.z, d = Math.sqrt(dx * dx + dz * dz);
    ex = c.pos.x - cx; ez = c.pos.z - cz;
    const crowd = clear > 0 && ex * ex + ez * ez < (def.radius + 0.8) * (def.radius + 0.8);     // standing in the lens
    if (c.moving) { if (d < (crowd && !c.fWay ? 0.3 : arrive)) c.moving = false; }
    else if (d > far || (crowd && !c.fWay && d > 0.3)) c.moving = true;
    // do not wade after a swimming / rowing master
    if (c.moving && G.world.getHeight(gx, gz) < WATER_LEVEL - wade) c.moving = false;
    if (c.moving) c._go(dt, dx, dz, clamp(d * 1.5, def.walkSpeed * 0.8, def.runSpeed), full, wade, d);
    else { c._go(dt, 0, 0, 0, full, wade); this._idleGraze(c, dt); }
  }

  // Shrink factor for a companion's slot at distance dist in direction ang from the player: 1 unless timber stands
  // between the player and the slot (body half width included); then the largest of a few shorter distances (min. a
  // body's breadth beside him) that is clear.
  _slotRoom(c, ang, dist) {
    const bl = G.building;
    if (!bl || typeof bl.raycast !== 'function' || !bl.pieces || !bl.pieces.length || !this._pOk || this._pBoat || c.pd > 40) return 1;
    const P = G.player, ux = Math.sin(ang), uz = Math.cos(ang), y = this._py + 0.8, pad = c.bodyE.hw * c.scl;
    const t = bl.raycast(this._px, y, this._pz, ux, 0, uz, dist + pad);
    if (t === Infinity) return 1;
    const dMin = c.rad + this._pRad + 0.35;
    const d = t - pad - 0.1;
    if (!P || d <= dMin) return dMin / dist;
    return d / dist;
  }

  // Which way a following companion takes (see _actTamed): 0 slot, 1 via a gap (c.gapX/Z), 2 straight to the master,
  // 3 wait (too wide for the doorway between them).
  _followWay(c, sx, sz) {
    const bl = G.building;
    if (!bl || typeof bl.raycast !== 'function' || !bl.pieces || !bl.pieces.length || !this._pOk || this._pBoat || c.pd > 40) return 0;
    // (no way through for an animal too wide for the door: it waits where it is — 3 — instead of pushing at the wall)
    if (this.structureBetween(c, 'player')) return this._findGap(c, 'player') ? 1 : (c.fitsDoor ? 0 : 3);
    const p = c.pos, dx = sx - p.x, dz = sz - p.z, len = Math.sqrt(dx * dx + dz * dz);
    if (len < 0.3) return 0;
    const hy = p.y + clamp(c.hgt * 0.45, 0.7, 1.6);
    return bl.raycast(p.x, hy, p.z, dx / len, 0, dz / len, len + c.bodyE.front * c.scl) < len + c.bodyE.front * c.scl ? 2 : 0;
  }

  _idleGraze(c, dt) {
    c.stateT -= dt;
    if (c.stateT > 0) return;
    c.stateT = rand(7, 16);
    if (c.def.diet === 'herb' && c.speed < 0.2) c.model.play('eat', 2.2);
  }

  _teleportToPlayer(c) {
    const w = G.world, back = this._pYaw + Math.PI;
    for (let t = 0; t < 10; t++) {
      // (v5: a spirit wolf lands on its own slot first — behind-left / behind-right, 2.5 m)
      const sw = c.transient && t < 2;
      const a = sw ? back + ((c.slot & 1) ? -0.8 : 0.8) : back + (t === 0 ? 0 : rand(-1.7, 1.7));
      const r = sw ? 2.5 + Math.max(0, this._pRad - CRT_PLAYER_R) + t * 0.8 : 5 + c.rad + t * 0.8;
      const x = this._px + Math.sin(a) * r, z = this._pz + Math.cos(a) * r;
      if (x > CRT_BOUND || x < -CRT_BOUND || z > CRT_BOUND || z < -CRT_BOUND) continue;
      const h = w.getHeight(x, z);
      if (!(h >= WATER_LEVEL - 0.2)) continue;
      if (t < 9 && typeof w.collide === 'function') {          // (not into a village house / a rock after a fast travel)
        CRT_sv.set(x, h, z); w.collide(CRT_sv, c.collR * c.scl);
        if ((CRT_sv.x - x) * (CRT_sv.x - x) + (CRT_sv.z - z) * (CRT_sv.z - z) > 0.04) continue;
      }
      c.pos.set(x, h, z);
      c.groundY = h;
      c.speed = 0; c.kx = 0; c.kz = 0; c.air = 0; c.airV = 0;
      c.yaw = this._pYaw; c._ayaw = NaN;
      c.moving = false; c.target = null; c.sub = ''; c.forage = null;
      if (c._structNear()) c._bodyCollide();                  // (not into the wall of a hut)
      c.pd = r;
      return true;
    }
    return false;
  }

  // Tamed boar: walk to the chosen bush, munch, carry the berries. Returns true while foraging owns the frame.
  _actForage(c, dt, full, wade) {
    const n = c.forage;
    if (c.sub === 'munch') {
      c.subT -= dt;
      c._go(dt, 0, 0, 0, full, wade);
      if (c.subT <= 0) {
        c.sub = ''; c.forage = null;
        if (n && n.alive && n.pos) {
          const drops = G.world.harvestArea(n.pos, 0.7, CRT_FORAGE_TYPES, 1);
          let text = '';
          for (let i = 0; drops && i < drops.length; i++) {
            const d = drops[i];
            if (!d || !(d.count > 0) || !ITEMS[d.id]) continue;
            const got = d.count - c.inv.add(d.id, d.count);
            if (got > 0) text = CRT_lootText(text, d.id, got);
          }
          if (text) { CRT_float(c, text, '#e8d9a8'); CRT_sound('pickup', c.pos, 0.5); }
        }
      }
      return true;
    }
    if (!n || !n.alive || !n.pos || c.pd > 28 || c.target) { c.sub = ''; c.forage = null; return false; }
    const dx = n.pos.x - c.pos.x, dz = n.pos.z - c.pos.z, d = Math.sqrt(dx * dx + dz * dz);
    c.subT -= dt;
    if (d < c.def.radius + CRT_num(n.radius, 0.5) + 0.55) {
      c.sub = 'munch'; c.subT = 1.5;
      c.model.play('eat', 1.6);
      CRT_sound('eat', c.pos, 0.5, 1.1);
      c._go(dt, 0, 0, 0, full, wade);
    } else if (c.subT <= 0) { c.sub = ''; c.forage = null; return false; }
    else c._go(dt, dx, dz, c.def.walkSpeed * 1.25, full, wade);
    return true;
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // torpor taming
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  _knockOut(c) {
    const def = c.def;
    c.state = 'unconscious';
    c.sub = '';
    c.torpor = def.torporMax;
    c.tameProgress = 0;
    c.tameEff = 1;
    c.eatT = 3.5;
    c.narcoT = 0;
    c.target = null;
    c.speed = 0; c.running = false; c.kx = 0; c.kz = 0;
    if (c.pack && c.pack.target && !this._valid(c.pack.target)) c.pack.target = null;
    if (c.species === 'wolf' && c.pack) {
      // a pack mate goes down: the others shrink back for a moment before they close in again
      for (let i = 0; i < c.pack.members.length; i++) {
        const m = c.pack.members[i];
        if (m !== c && m.alive && m.state !== 'unconscious' && m.attackCd < 2.5) m.attackCd = rand(2.5, 3.5);
      }
    }
    CRT_sound('torporDown', c.pos, 1);
    this._burst(c.pos.x, c.groundY, c.pos.z, def.radius * 0.8, 6, 2.2 + def.radius, 0.5 + def.radius * 0.35);
    if (def.radius > 1 && c.pd < 30) CRT_shake(0.25 * (1 - c.pd / 30));
    CRT_notify(def.name + ' ist bewusstlos! Lege Futter in sein Inventar ([E]).', 'tame');
  }

  _updateTaming(c, dt) {
    const def = c.def;
    c.torpor -= def.torporDecay * dt;
    if (c.narcoT > 0) c.narcoT -= dt;
    else if (c.torpor < def.torporMax * 0.5 && c.inv.count('narco_berries') > 0) {
      c.inv.remove('narco_berries', 1);
      c.torpor = Math.min(def.torporMax, c.torpor + CRT_NARCO_TORPOR);
      c.narcoT = 1.5;
      CRT_float(c, '+' + CRT_NARCO_TORPOR, '#c58cff', 0.3);
    }
    if (c.torpor <= 0) { this._wake(c); return; }
    c.eatT -= dt;
    if (c.eatT > 0) return;
    c.eatT = rand(3, 4);
    const i = c.bestFoodSlot();
    if (i < 0) return;
    const s = c.inv.slots[i], pts = TAME_FOOD[def.diet][s.id];
    c.inv.removeAt(i, 1);
    const gain = pts / Math.max(1, def.tameNeed) * CRT_beastBonus() * c.tameEff;
    c.tameProgress = Math.min(1, c.tameProgress + gain);
    c.model.play('eat', 1.6);
    CRT_sound('eat', c.pos, 0.6, 0.85);
    CRT_float(c, '+' + Math.max(1, Math.round(gain * 100)) + ' %', '#f1c45a');
    const cr = G.craft;
    if (cr && typeof cr.addSkillXP === 'function') cr.addSkillXP('beastmaster', 2);
    if (c.tameProgress >= 1) this._completeTame(c);
  }

  _wake(c) {
    const def = c.def;
    c.torpor = 0;
    c.tameProgress = 0;
    c.tameEff = 1;
    c.state = 'idle';
    c.sub = '';
    c.stateT = 0.5;
    c.calmT = 0;
    CRT_notify(def.name + ' ist wieder aufgewacht!', 'warn');
    CRT_sound(CRT_AI[c.species].voice, c.pos, 0.8);
    if (def.temperament === 'skittish' || def.dmg <= 0) this._startFlee(c, this._px, this._pz, rand(6, 9));
    else if (this._pOk && !this._pBoat && !this._pSafe && c.pd < 30) { c.target = 'player'; c.state = 'chase'; c.chaseT = 0; }
  }

  _completeTame(c) {
    const def = c.def;
    this._leavePack(c);
    this._clearStatus(c);                                       // (companions are never slowed / burning)
    c.guard = false;                                            // (v5: a tamed chest guard is an ordinary companion)
    c.tamed = true;
    c.tameProgress = 1;
    c.torpor = 0;
    c.hp = c.maxHp;
    c.stamina = c.maxStamina;
    c.mode = 'follow';
    c.stance = 'neutral';                                       // v6 (§23.14.3)
    c.state = 'follow';
    c.sub = '';
    c.target = null;
    c.moving = false;
    c.calmT = 0;
    c.xp = 0;
    c.ax = c.pos.x; c.az = c.pos.z;
    c.stateT = rand(4, 8);
    c.name = this._pickName(c);
    this._tamed.push(c);
    this._reslot();
    CRT_sound('horn', null, 1);
    CRT_notify(def.name + ' wurde gezähmt!', 'tame');
    const cr = G.craft;
    if (cr) {
      if (typeof cr.addXP === 'function') cr.addXP(Math.round(def.xp * 2 * (1 + 0.05 * (c.level - 1))));
      if (typeof cr.addSkillXP === 'function') cr.addSkillXP('beastmaster', 20 + def.xp * 0.5);
    }
    G.events.emit('tamed', c);
    G.events.emit('creaturesChanged');
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // damage, death, loot
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // Applies damage + torpor. source: 'player' | Creature | null. Returns { killed, knockedOut }.
  damage(creature, amount, opts) {
    const res = { killed: false, knockedOut: false, amount: 0 };
    const c = creature;
    if (!(c instanceof Creature) || !c.alive || c._banishQ) return res;
    const o = opts || CRT_NOOPTS;
    amount = Math.max(0, CRT_num(amount, 0));
    const torpor = Math.max(0, CRT_num(o.torpor, 0));
    let src = o.source === 'player' || o.source instanceof Creature ? o.source : null;
    if (src === c) src = null;
    const playerSide = src === 'player' || (src !== null && src.tamed);
    if (c.tamed && playerSide) return res;                       // no friendly fire
    const kb = Math.max(0, CRT_num(o.knockback, 0));
    let dirX = CRT_num(o.dirX, 0), dirZ = CRT_num(o.dirZ, 0);
    const ko = c.state === 'unconscious';
    const def = c.def;
    // v4: an elemental form takes less (frost bear × 0.7); res.amount = the damage that really landed
    const F = c.elem ? c.form() : null;
    if (F && amount > 0) amount *= CRT_num(F.dmgTakenMult, 1);
    // v6 (§23.14.6): mount armour (barding) of a tamed animal, after the form
    if (c.tamed && c.armor && amount > 0) { const it = ITEMS[c.armor]; if (it) amount *= 1 - clamp(CRT_num(it.armor, 0), 0, 0.9); }
    res.amount = amount;
    if (F && amount > 0 && c.hp - amount <= 0) {
      // a soul-bound animal does not die: it is banished into the spirit realm (exhausted: 30 % hp, 60 s rest)
      c.hp = Math.max(1, c.maxHp * CRT_BANISH_HP);
      c.combatT = 6;
      if (c.tamed) CRT_float(c, String(Math.max(1, Math.round(amount))), '#ff7a6a');
      res.banished = true;
      if (this._inUpdate) { if (!c._banishQ) this._banishQ.push(c); c._banishQ = 2; }
      else this._dismiss(c, true, false);
      return res;
    }
    if (c.transient && amount > 0 && c.hp - amount <= 0) {
      // v5: a spirit wolf struck down simply fades — no corpse, no loot, no XP, no message
      c.hp = 0;
      CRT_float(c, String(Math.max(1, Math.round(amount))), '#ff7a6a');
      res.vanished = true;
      this._queueVanish(c);
      return res;
    }

    // Numbers: combat shows them for the hits it lands itself; here only for hits this system originates
    // (creature attacks, stomp, roar → opts.float) and for everything that hurts a companion / the mount.
    const show = o.float === true || c.tamed;
    if (amount > 0) {
      c.hp -= amount;
      c.combatT = 6;
      if (show) CRT_float(c, String(Math.max(1, Math.round(amount))), c.tamed ? '#ff7a6a' : '#ffe2b0');
      if (ko) c.tameEff = Math.max(0.3, c.tameEff - 0.08);        // beating a sleeping animal spoils the taming
    }
    if (src === 'player' || (src && src.rider)) { this._pTarget = c; this._pTargetT = 12; }   // (v6: neutral companions help for 12 s)
    if (amount > 0 && src !== null && src !== 'player' && src.tamed && !c.tamed) { src.hitWho = c; src.hitAt = this._clock; }   // → kill assist
    if (c.hp <= 0) {
      c.hp = 0;
      this._kill(c, src);
      res.killed = true;
      return res;
    }
    if (torpor > 0 && def.tameable && !c.tamed && !c.alpha) {             // alpha beasts shrug the drug off: never tameable
      c.torpor = Math.min(def.torporMax, c.torpor + torpor);
      if (playerSide) c.torporHitT = 0;
      if (show) CRT_float(c, '+' + Math.round(torpor), '#c58cff', 0.35);
      if (!ko && c.torpor >= def.torporMax) {
        this._knockOut(c);
        res.knockedOut = true;
        return res;
      }
    }
    if (ko) return res;

    if (kb > 0) {
      const len = Math.sqrt(dirX * dirX + dirZ * dirZ);
      if (len > 1e-4) {
        const v = kb * 1.6 / Math.sqrt(CRT_AI[c.species].mass) * (c.rider ? 0.3 : 1) * (c.alpha ? 0.6 : 1), k = v / len;
        c.kx += dirX * k; c.kz += dirZ * k;
        if (v > 5 && !c.rider) c.stunT = Math.max(c.stunT, Math.min(1.1, v * 0.05));     // hurled off its feet
      }
    }
    if (amount > 0) {
      if (c.state !== 'attack' && c.stompT <= 0) c.model.play('hurt', 0.4);
      if (c.voiceCd <= 0 && c.pd < 45) {
        c.voiceCd = 2.5 + Math.random() * 2;
        const A = CRT_AI[c.species];
        CRT_sound(A.voice, c.pos, 0.7, A.voicePitch * rand(1.05, 1.25));
      }
    }
    if (!c.tamed) this._provoke(c, src);
    else if (src && src !== 'player' && src.alive && !c.rider && !c.target && def.dmg > 0 && (c.transient || c.stance !== 'passive')) {   // (v6: passive never retaliates)
      c.target = src; c.state = 'chase'; c.sub = ''; c.forage = null; c.chaseT = 0;
    }
    return res;
  }

  // A wild creature was hit: skittish ones bolt, everything else fights back (and calls its pack / herd).
  _provoke(c, src) {
    if (!src) return;
    const def = c.def;
    const sp = src === 'player' ? null : src;
    const sx = sp ? sp.pos.x : this._px, sz = sp ? sp.pos.z : this._pz;
    c.calmT = 0;
    if (def.temperament === 'skittish' || def.dmg <= 0) {
      this._startFlee(c, sx, sz, rand(5, 8));
      this._alertHerd(c, sx, sz);
      return;
    }
    const t = sp && !sp.rider ? sp : 'player';
    if (!this._valid(t)) return;
    if (CRT_zone.on && CRT_inSafe(sx, sz)) {
      // struck from inside the village (an archer on the palisade, a companion at the gate): it cannot get at the
      // attacker and will not stand there as a pincushion — it runs out of range, and its pack / herd with it
      if (c.state !== 'attack') {
        if (c.pack && c.pack.target === c.target) c.pack.target = null;
        this._startFlee(c, sx, sz, rand(7, 10));
        this._alertHerd(c, sx, sz);
        c.calmT = rand(12, 16);
      }
      return;
    }
    const had = c.target;
    if (had !== t) {
      let sw = !had || !this._valid(had);
      if (!sw) {
        const hp = this._tpos(had);
        sw = Math.hypot(sx - c.pos.x, sz - c.pos.z) < Math.hypot(hp.x - c.pos.x, hp.z - c.pos.z);
      }
      if (sw) c.target = t;
    }
    // (the chase clock keeps running while it is already after this target: an archer it cannot reach must not be
    // able to hold it in place by shooting again and again — see _thinkWild / _breakOff)
    // Blows at close quarters renew its fury; arrows from afar do not.
    const dsx = sx - c.pos.x, dsz = sz - c.pos.z;
    if (c.state !== 'attack' && c.state !== 'chase') { c.state = 'chase'; c.sub = ''; c.chaseT = 0; }
    else if (had !== c.target || dsx * dsx + dsz * dsz < 25) c.chaseT = 0;
    const pack = c.pack;
    if (c.species === 'wolf') {
      if (pack && (!pack.target || !this._valid(pack.target))) this._packHunt(c, c.target, false);
    } else if (c.species === 'mammoth') {
      if (c.voiceCd <= 1.5) { c.voiceCd = 6; CRT_sound('trumpet', c.pos, 1, 0.95); }
    }
    if (pack && (c.species === 'wolf' || c.species === 'mammoth')) {
      // the pack / the herd stands together: mates close by are as roused as the one that was hit
      // (combatT: they come from as far as it does, and no fire holds them back)
      for (let i = 0; i < pack.members.length; i++) {
        const m = pack.members[i];
        if (m === c || !m.alive || m.state === 'unconscious') continue;
        if (Math.hypot(m.pos.x - c.pos.x, m.pos.z - c.pos.z) > 45) continue;
        if (m.combatT < 6) m.combatT = 6;
        m.calmT = 0;
        if (!m.target && m.state !== 'attack') { m.target = c.target; m.state = 'chase'; m.sub = ''; m.chaseT = 0; }
      }
    }
  }

  _kill(c, src) {
    if (c.transient) { c.hp = 0; this._queueVanish(c); return; }   // v5: spirit wolves never leave a corpse
    const def = c.def, wasTamed = c.tamed;
    c.alive = false;
    c.state = 'dead';
    c.sub = '';
    c.hp = 0;
    c.torpor = 0;
    c.target = null;
    c.forage = null;
    c.speed = 0; c.running = false;
    c.air = 0; c.airV = 0;
    c.deadT = 0;
    c.stompT = 0;
    if (c.rider || this.mounted === c) this.dismount();
    this._leavePack(c);
    if (c.bar) c.bar.detach();
    CRT_sound('death', c.pos, 0.9, clamp(1.25 - def.radius * 0.3, 0.6, 1.2));
    if (def.radius > 1) { this._burst(c.pos.x, c.groundY, c.pos.z, def.radius * 0.8, 6, 2 + def.radius, 0.5 + def.radius * 0.3); if (c.pd < 25) CRT_shake(0.2 * (1 - c.pd / 25)); }

    const killer = src instanceof Creature ? src : null;
    const playerSide = src === 'player' || (killer !== null && killer.tamed);
    const drops = this._dropBuf;
    drops.length = 0;
    if (playerSide && !wasTamed) {
      for (let i = 0; i < def.drops.length; i++) {
        const d = def.drops[i];
        // optional `chance` (0..1, default 1): rare trophies; an alpha always yields everything
        if (!c.alpha && d.chance !== undefined && !(Math.random() < d.chance)) continue;
        const n = randInt(d.min, d.max);
        if (n > 0) drops.push({ id: d.id, count: n });
      }
      if (c.alpha) {
        // the trophy twice over (pelt / tusks) and a hoard of Hacksilber on top
        const AL = CRT_ALPHA[c.species];
        if (AL.trophy && ITEMS[AL.trophy]) this._addDrop(drops, AL.trophy, 2, true);
        if (ITEMS.hacksilver) this._addDrop(drops, 'hacksilver', randInt(AL.silver[0], AL.silver[1]), false);
        // v5 (§22.12): rare rune loot of the great beasts (tomes, socket runes) — own rolls, same notification
        const rare = AL.rare;
        if (rare) {
          for (let k = 0; k < rare.length; k++) {
            const r = rare[k];
            if (!r || !ITEMS[r.id] || !(Math.random() < CRT_num(r.chance, 0))) continue;
            const mn = Math.max(1, Math.floor(CRT_num(r.min, 1))), mx = Math.max(mn, Math.floor(CRT_num(r.max, mn)));
            this._addDrop(drops, r.id, randInt(mn, mx), false);
          }
        }
        // v6 (§23.14.1): every alpha also rolls a raw gem (50 %) and a legendary piece (10 %) — same notification
        if (typeof GEAR !== 'undefined' && GEAR) {
          const gems = GEAR.GEM_IDS, leg = GEAR.LEGENDARY;
          if (Array.isArray(gems) && gems.length && Math.random() < CRT_ALPHA_GEM) {
            const id = gems[Math.min(gems.length - 1, Math.floor(Math.random() * 3))];
            if (ITEMS[id]) this._addDrop(drops, id, 1, false);
          }
          if (Array.isArray(leg) && leg.length && Math.random() < CRT_ALPHA_LEGEND) {
            const id = leg[Math.min(leg.length - 1, Math.floor(Math.random() * 4))];
            if (ITEMS[id]) this._addDrop(drops, id, 1, false);
          }
        }
      }
      // whatever a wild animal carried (taming food) is not lost
      const slots = c.inv.slots;
      for (let i = 0; i < slots.length; i++) if (slots[i]) drops.push(CRT_slot(slots[i]));
    }
    let packLeft = false;
    if (wasTamed && !c.transient) {
      // v6 (§23.14.6): the whole saddlebag (and the mount armour) stays at the corpse in a loot bag — at any distance;
      // the bound saddle is gone with the animal
      const items = [], slots = c.inv.slots;
      for (let i = 0; i < slots.length; i++) if (slots[i]) items.push(CRT_slot(slots[i]));
      if (c.armor && ITEMS[c.armor]) items.push({ id: c.armor, count: 1 });
      if (items.length) {
        if (CRT_dropBag(c.pos.x, c.groundY, c.pos.z, items)) packLeft = true;
        else if (c.pd < 45) for (let i = 0; i < items.length; i++) drops.push(items[i]);   // (no world bags: the old rule)
      }
      if (c.armor) this._setArmorRaw(c, null);
    }
    c.inv.clear();
    if (drops.length) {
      let primary = G.inv, secondary = null;
      if (killer && killer.alive && !killer.transient) {        // (v5: a spirit wolf's quarry goes to the player's bag)
        if (killer.rider || killer.pd < 40) secondary = killer.inv;
        else { primary = killer.inv; secondary = null; }
      } else if (this.mounted && this.mounted.alive) secondary = this.mounted.inv;
      this._giveLoot(drops, primary, secondary, primary === G.inv, killer);
      drops.length = 0;
    }
    if (playerSide && !wasTamed) {
      const xp = def.xp * (1 + 0.05 * (c.level - 1)) * (c.alpha ? CRT_ALPHA_XP : 1);
      const cr = G.craft;
      if (cr && typeof cr.addXP === 'function') cr.addXP(Math.round(killer ? xp * 0.6 : xp));
      if (killer) {
        if (cr && typeof cr.addSkillXP === 'function') cr.addSkillXP('beastmaster', xp * 0.25);
        if (!killer.transient) this._gainXP(killer, xp);         // (a spirit wolf does not grow)
      }
      // Kill assists: every other companion that drew blood from it moments ago shares the experience — the last
      // bite alone does not decide who grows (two companions on one boar: both learn).
      // v6 (§23.14.5): a kill by the player while riding → the mount gets 50 % of the companion kill XP; the summoned
      // elemental (within 30 m, not the mount, not already sharing it as an assist) 25 %
      // final fix: one share per companion and kill — a mount / elemental that also counts as an assist (bit it within
      // CRT_ASSIST_TIME) gets only the assist share below (the larger one), never both
      if (src === 'player') {
        const m = this.mounted, el = this.summonedElemental();
        if (m && m.alive && m.rider && m.tamed && !m.transient && !this._isAssist(m, c, killer)) this._gainXP(m, xp * CRT_RIDER_SHARE);
        if (el && el !== m && !this._isAssist(el, c, killer) && Math.hypot(el.pos.x - this._px, el.pos.z - this._pz) <= CRT_ESCORT_R) this._gainXP(el, xp * CRT_ESCORT_SHARE);
      }
      const tl = this._tamed;
      for (let i = 0; i < tl.length; i++) {
        const a = tl[i];
        if (a.hitWho !== c) continue;
        a.hitWho = null;
        if (a !== killer && a.alive && this._clock - a.hitAt < CRT_ASSIST_TIME) this._gainXP(a, xp * CRT_ASSIST_SHARE);
      }
      if (c.alpha) CRT_float(c, 'Alpha erlegt!', '#ffc45e', 0.6);
      // v2 (§19.5): exactly where loot / XP are granted — kills of untamed animals by the player or his animals
      G.events.emit('creatureKilled', { creature: c, species: c.species, alpha: c.alpha, byPlayer: true, killer, level: c.level });
    } else {
      const tl = this._tamed;
      for (let i = 0; i < tl.length; i++) if (tl[i].hitWho === c) tl[i].hitWho = null;
    }
    const sw = this._spiritWolves;
    for (let i = 0; i < sw.length; i++) if (sw[i].hitWho === c) sw[i].hitWho = null;
    if (this._rumorC === c) { this._rumorC = null; this._rumorT = 0; }
    if (wasTamed && !c.transient) {
      const i = this._tamed.indexOf(c);
      if (i >= 0) this._tamed.splice(i, 1);
      this._reslot();
      CRT_notify(c.displayName() + ' ist gefallen.', 'warn');
      if (packLeft) CRT_notify('Die Satteltaschen von ' + c.displayName() + ' liegen bei seinem Leichnam.', 'warn');
      G.events.emit('creaturesChanged');
    }
    if (this._pTarget === c) { this._pTarget = null; this._pTargetT = 0; }
  }

  // v6 final fix: does companion a get the kill-assist share for c (see _kill)?
  _isAssist(a, c, killer) {
    return !!a && a !== killer && a.alive && a.hitWho === c && this._clock - a.hitAt < CRT_ASSIST_TIME && this._tamed.indexOf(a) >= 0;
  }

  // Merges a drop into the list: at least n of it (atLeast) or n on top of what is already there.
  _addDrop(drops, id, n, atLeast) {
    for (let i = 0; i < drops.length; i++) {
      const d = drops[i];
      if (d.id !== id) continue;
      d.count = atLeast ? Math.max(d.count, n) : d.count + n;
      return;
    }
    if (n > 0) drops.push({ id, count: n });
  }

  // Adds drops to `primary` (overflow → `secondary`), with ONE aggregated notification ("+3 Rohes Fleisch, +2 Leder,
  // +5 Hacksilber"). Currency never needs a slot: core's Inventory.add books it into the wallet and returns 0 left.
  // tell = false: a companion far from the player keeps the loot in its own pack, silently — only the coin, which
  // lands in the wallet whichever pack "takes" it, is reported (named after the hunter `who`).
  // v6 (§23.3 / §23.14.6): drops are slot-like objects (instance data up / gem kept); what fits nowhere goes into a loot
  // bag at the player (G.world.dropBag) — or, for a far companion's silent loot, at that companion.
  _giveLoot(drops, primary, secondary, tell = true, who = null) {
    let text = '', coin = '', lost = false, bagged = false;
    const rest = this._leftBuf;
    rest.length = 0;
    for (let i = 0; i < drops.length; i++) {
      const d = drops[i];
      if (!d || !(d.count > 0) || !ITEMS[d.id]) continue;
      let left = primary ? CRT_invAdd(primary, d) : d.count;
      if (left > 0 && secondary) left = CRT_invAdd(secondary, d, left);
      const got = d.count - left;
      if (got > 0) {
        text = CRT_lootText(text, d.id, got);
        if (!tell && ITEMS[d.id].type === 'currency') coin = CRT_lootText(coin, d.id, got);
      }
      if (left > 0) { lost = true; const sl = CRT_slot(d, left); if (sl) rest.push(sl); }
    }
    if (rest.length) {
      const at = !tell && who instanceof Creature && who.alive ? who.pos : null;
      bagged = !!CRT_dropBag(at ? at.x : this._px, at ? at.y : this._py, at ? at.z : this._pz, rest);
      rest.length = 0;
    }
    if (!tell) {
      if (coin && who && who.tamed && G.craft && typeof G.craft.addCurrency === 'function') {
        CRT_notify(who.displayName() + ' hat Beute gemacht: ' + coin, 'item');
        CRT_sound('coin', null, 0.5);
      }
      return;
    }
    if (text) { CRT_notify(text, 'item'); CRT_sound('pickup', null, 0.6); }
    if (lost) CRT_notify(bagged ? 'Inventar voll – der Rest liegt im Beutebeutel zu deinen Füßen.' : 'Inventar voll', 'warn');
  }

  // Companion XP: kills make tamed creatures grow (hp, stamina, damage).
  _gainXP(c, n) {
    if (!c.tamed || !c.alive || !(n > 0) || c.level >= CRT_MAX_LEVEL) return;
    c.xp += n;
    let ups = 0;
    while (c.xp >= c.xpToNext() && c.level < CRT_MAX_LEVEL) {
      c.xp -= c.xpToNext();
      c.setLevel(c.level + 1, false);
      ups++;
    }
    if (ups) {
      CRT_notify(c.displayName() + ' erreicht Stufe ' + c.level + '!', 'tame');
      CRT_sound('skillup', null, 0.7);
      G.events.emit('creaturesChanged');
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // queries
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // Living creatures whose body overlaps the circle (pos, r). Optional `out` array is reused (cleared).
  creaturesInRadius(pos, r, filterFn = null, out = null) {
    const res = out || [];
    res.length = 0;
    if (!pos) return res;
    const list = this.list;
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if (!c.alive) continue;
      const rr = r + c.rad, dx = c.pos.x - pos.x, dz = c.pos.z - pos.z;
      if (dx > rr || dx < -rr || dz > rr || dz < -rr || dx * dx + dz * dz > rr * rr) continue;
      if (filterFn && !filterFn(c)) continue;
      res.push(c);
    }
    return res;
  }

  // Nearest wild, conscious creature that can hurt you (predators, or anything currently on the attack).
  nearestHostileTo(pos, r) {
    if (!pos) return null;
    const list = this.list;
    let best = null, bd = r;
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if (!c.alive || c.tamed || c.state === 'unconscious' || c.def.dmg <= 0) continue;
      if (c.def.temperament !== 'aggressive' && !c.target) continue;
      const dx = c.pos.x - pos.x, dz = c.pos.z - pos.z;
      if (dx > bd || dx < -bd || dz > bd || dz < -bd) continue;
      const d = Math.sqrt(dx * dx + dz * dz);
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  }

  find(id) {
    for (let i = 0; i < this.list.length; i++) if (this.list[i].id === id) return this.list[i];
    return null;
  }

  tamedList() { return this._tamed; }

  // Nearest thing to talk to: a sleeping tameable animal or a companion. Returns one reused object.
  getInteractable(pos) {
    if (!this._ready || !pos) return null;
    const list = this.list;
    let best = null, bd = 3.0;
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if (!c.alive || c.rider || c.transient) continue;          // (v5: a spirit wolf has no menu and carries nobody)
      if (!c.tamed && !(c.state === 'unconscious' && c.def.tameable)) continue;
      const dx = c.pos.x - pos.x, dz = c.pos.z - pos.z, lim = bd + c.rad;
      if (dx > lim || dx < -lim || dz > lim || dz < -lim) continue;
      const dy = pos.y - c.pos.y;
      if (dy > c.hgt + 2.5 || dy < -3) continue;
      const d = Math.max(0, Math.sqrt(dx * dx + dz * dz) - c.rad);
      if (d < bd) { bd = d; best = c; }
    }
    if (!best) return null;
    const out = this._inter;
    out.dist = bd;
    out.creature = best;
    this._interC = best;
    const kind = !best.tamed ? 0 : (best.canRide() ? 1 : 2);     // v4: elementals ride without a saddle
    if (this._lblC !== best || this._lblKind !== kind || this._lblName !== best.name) {
      this._lblC = best; this._lblKind = kind; this._lblName = best.name;
      this._lbl = kind === 0 ? '[E] ' + best.def.name + ' zähmen' : (kind === 1 ? '[E] Aufsitzen · [Shift+E] Menü' : '[E] ' + best.name + ' (Menü)');
    }
    out.label = this._lbl;
    out.action = kind === 1 ? this._actMount : this._actMenu;
    return out;
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // riding
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  mount(c) {
    if (this._mounting) return true;
    if (!(c instanceof Creature) || !c.alive || !c.tamed || c.state === 'unconscious' || c.transient) return false;
    if (!c.canRide()) {                                          // (v4: an elemental needs no saddle)
      if (!c.def.rideable) { CRT_notify(c.displayName() + ' lässt sich nicht reiten.', 'warn'); return false; }
      CRT_notify('Zum Reiten fehlt der Sattel: ' + itemName(c.def.saddle), 'warn'); CRT_sound('error'); return false;
    }
    const P = G.player;
    if (!P || P.dead) return false;
    if (this.mounted === c && c.rider) return true;
    if (this.mounted) this.dismount();
    this._mounting = true;
    try {
      c.rider = true;
      c.target = null; c.sub = ''; c.forage = null;
      c.state = 'follow';
      c.yawVel = 0; c.moving = false; c.exhausted = false;
      c._driven = true;
      this.mounted = c;
      if (c.bar) c.bar.detach();
      if (typeof P.setMount === 'function') P.setMount(c);
    } finally { this._mounting = false; }
    this._pMount = c;
    const A = CRT_AI[c.species];
    CRT_sound(c.species === 'bear' ? 'growl' : A.voice, c.pos, 0.55, A.voicePitch);
    G.events.emit('mountChanged', c);
    return true;
  }

  dismount() {
    const c = this.mounted;
    if (!c || this._dismounting) return false;
    this._dismounting = true;
    try {
      c.rider = false;
      this.mounted = null;
      this._afterDismount(c);
      const P = G.player;
      if (P && P.mount === c && typeof P.setMount === 'function') P.setMount(null);
    } finally { this._dismounting = false; }
    this._pMount = null;
    G.events.emit('mountChanged', null);
    return true;
  }

  _afterDismount(c) {
    c.yawVel = 0;
    c.moving = false;
    c.running = false;
    c.wantMove = false;
    c._driven = false;
    c.stateT = rand(3, 8);
    c.gliding = false;                                           // v6: no rider, no glide; a charge ends with the ride
    if (c.chargeT > 0) this._endCharge(c);
    if (!c.alive) return;
    c.ax = c.pos.x; c.az = c.pos.z;
    c.state = c.mode === 'stay' ? 'stay' : 'follow';
  }

  // Space while riding (v6, §23.14.7): the species' MOUNT_ABILITIES entry — jump (horse) · roar (bear) · stomp (mammoth) ·
  // leap (Fenrir, sabretooth, panther) · charge (elk, iceboar) · glide (griffin: takeoff; holding Space glides, see
  // mountAbilityHeld). The kind is validated BEFORE stamina / cooldown are paid; unknown kinds and AI-only abilities
  // (troll smash) → false without cost. Success emits 'mountAbility' { creature, kind }. Returns true if it fired.
  mountAbility(c) {
    c = c || this.mounted;
    if (!(c instanceof Creature) || !c.alive || !c.rider) return false;
    if (c.abilityCd > 0 || c.air > 0 || c.stompT > 0 || c.chargeT > 0) return false;
    const A = CRT_ability(c.species);
    const kind = A ? A.kind : null;
    if (!kind || A.ai || CRT_KINDS.indexOf(kind) < 0) return false;
    const cd = Math.max(0.1, CRT_num(A.cd, 2));
    const cost = Math.max(0, CRT_num(A.cost, 15)) / CRT_beastBonus();   // Bestienmeister: abilities tire the mount less
    if (c.stamina < cost) {
      if (c.tiredMsgT <= 0) { c.tiredMsgT = 4; CRT_notify(c.displayName() + ' ist erschöpft.', 'warn'); CRT_sound('error'); }
      return false;
    }
    c.stamina -= cost;
    c.staminaDelay = 1.2;
    c.abilityCd = cd; c.abilityMax = cd; c.abilityCooldown = 1;
    const voice = CRT_AI[c.species];
    if (kind === 'jump') {
      c.airV = CRT_num(A.airV, 8.4) + Math.min(1.6, c.speed * 0.1);
      c.air = 0.001;
      CRT_sound('jump', c.pos, 0.9, 0.8);
      if (Math.random() < 0.3) CRT_sound('neigh', c.pos, 0.5, 1.1);
    } else if (kind === 'roar') this._bearRoar(c);
    else if (kind === 'stomp') {
      c.model.play('stomp', 1.3);
      c.stompT = 0.78;                                         // the forefeet come down at ~60 % of the animation
      CRT_sound('trumpet', c.pos, 1, 0.95);
    } else if (kind === 'leap') {
      // a pounce: up and forward at full push for the air time; the landing bites (_leapLand)
      c.airV = CRT_num(A.airV, 6.5);
      c.air = 0.001;
      c.speed = Math.max(c.speed, CRT_num(A.push, 13));
      c.leapA = A;
      c.model.play('leap', 0.9);
      CRT_sound('leap', c.pos, 1);
      if (voice && Math.random() < 0.4) CRT_sound(voice.voice, c.pos, 0.6, voice.voicePitch * 1.05);
    } else if (kind === 'charge') {
      c.chargeT = Math.max(0.2, CRT_num(A.t, 1.2));
      c.chargeAcc = 0;
      c._chHit.length = 0; c._chLoot.length = 0;
      c.model.play('charge', c.chargeT);
      CRT_sound('charge', c.pos, 1, voice ? voice.stepPitch : 1);
      CRT_shake(0.12);
    } else if (kind === 'glide') {
      // takeoff (grounded): a strong wing beat up; holding Space while falling glides
      c.airV = CRT_num(A.airV, 9.5);
      c.air = 0.001;
      c.glideT = 0; c.gliding = false; c.glideFall = Math.max(0.5, CRT_num(A.fall, 2.5)); c.glideSndT = 0;
      c.model.play('glide', 1.2);
      CRT_sound('jump', c.pos, 0.8, 0.7);
      if (voice && Math.random() < 0.35) CRT_sound(voice.voice, c.pos, 0.55, voice.voicePitch);
    }
    G.events.emit('mountAbility', { creature: c, kind });
    return true;
  }

  // v6 (§23.14.7): called by 40-player every mounted frame with Space held / not held. Griffin: while airborne, falling and
  // held (stamina left) → gliding (fall speed ≤ A.fall, speed kept ≥ 0.8 × run, turning 0.7, stamina − A.drain/s — see drive).
  // Returns true while gliding.
  mountAbilityHeld(c, held) {
    if (!(c instanceof Creature) || !c.alive || !c.rider) return false;
    const A = CRT_ability(c.species);
    if (!A || A.kind !== 'glide') { if (c.gliding) c.gliding = false; return false; }
    const on = !!held && c.air > 0 && c.airV <= 0 && c.stamina > 0;
    if (on && !c.gliding) { c.glideFall = Math.max(0.5, CRT_num(A.fall, 2.5)); c.glideSndT = 0; }
    c.gliding = on;
    return on;
  }

  // Label of the Space ability (UI helper): the form's ability name while elemental, else MOUNT_ABILITIES[sp].name ('' = none).
  abilityLabel(c) {
    if (!(c instanceof Creature)) return '';
    const A = CRT_ability(c.species);
    if (!A || A.ai) return '';
    const F = c.form();
    if (F && typeof F.ability === 'string' && F.ability) return F.ability;
    return typeof A.name === 'string' ? A.name : '';
  }

  // One ability blow of c on the creature t (leap, charge, smash): elementals strike through combat (fire burns, shadow
  // crits, frost slows), everybody else through damage(). source = c (a ridden mount's hits count as its own).
  _abilityHit(c, t, dmg, knock, dx, dz) {
    const o = this._abOpts;
    o.torpor = 0; o.source = c; o.knockback = knock; o.dirX = dx; o.dirZ = dz; o.float = true;
    const cb = G.combat;
    if (c.elem && cb && typeof cb.elementalStrike === 'function') return cb.elementalStrike(c, t, dmg, o);
    return this.damage(t, dmg, o);
  }

  // Leap landing: every alive, conscious, untamed creature whose body edge is within A.r of the point 1.2 m ahead.
  _leapLand(c, A) {
    if (!c.alive) return;
    const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), px = c.pos.x + fx * 1.2, pz = c.pos.z + fz * 1.2;
    const r = CRT_num(A.r, 2.2), dmg = c.dmgValue() * CRT_num(A.dmg, 1.2), knock = CRT_num(A.knock, 5);
    const list = this.list;
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      if (t === c || t.tamed || !t.alive || t.state === 'unconscious') continue;
      const dx = t.pos.x - px, dz = t.pos.z - pz;
      if (dx > r + 4 || dx < -r - 4 || dz > r + 4 || dz < -r - 4) continue;
      if (Math.sqrt(dx * dx + dz * dz) - t.rad > r) continue;
      if (this.structureBetween(c, t)) continue;
      let kx = t.pos.x - c.pos.x, kz = t.pos.z - c.pos.z;
      if (kx * kx + kz * kz < 1e-4) { kx = fx; kz = fz; }
      this._abilityHit(c, t, dmg, knock, kx, kz);
    }
    this._burst(px, c.groundY, pz, 0.6, 6, 2.6, 0.45);
    if (c.rider) CRT_shake(0.18);
  }

  // Charge running (every frame while chargeT > 0): a hit check every 0.15 s, the end.
  _chargeTick(c, dt) {
    c.chargeT -= dt;
    c.chargeAcc += dt;
    if (c.chargeAcc >= 0.15) {
      c.chargeAcc -= 0.15;
      if (c.chargeAcc > 0.15) c.chargeAcc = 0;
      this._chargeHit(c);
    }
    if (c.chargeT <= 0 || !c.alive || !c.rider) this._endCharge(c);
  }

  // Creatures in front (body edge within A.r of the point 2 m ahead, each once per charge) take dmgValue()·A.dmg + knock;
  // A.frost slows them; A.harvest (elk) flattens the trees / bushes there (→ G.inv, overflow → the pack, then a bag).
  _chargeHit(c) {
    const A = CRT_ability(c.species);
    if (!A || !c.alive) return;
    const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), px = c.pos.x + fx * 2.0, pz = c.pos.z + fz * 2.0;
    const r = CRT_num(A.r, 2.6), dmg = c.dmgValue() * CRT_num(A.dmg, 1), knock = CRT_num(A.knock, 8);
    const list = this.list, hit = c._chHit;
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      if (t === c || t.tamed || !t.alive || t.state === 'unconscious' || hit.indexOf(t) >= 0) continue;
      const dx = t.pos.x - px, dz = t.pos.z - pz;
      if (dx > r + 4 || dx < -r - 4 || dz > r + 4 || dz < -r - 4) continue;
      if (Math.sqrt(dx * dx + dz * dz) - t.rad > r) continue;
      if (this.structureBetween(c, t)) continue;
      hit.push(t);
      let kx = t.pos.x - c.pos.x, kz = t.pos.z - c.pos.z;
      const kl = Math.sqrt(kx * kx + kz * kz);
      kx = (kl > 1e-3 ? kx / kl : 0) + fx; kz = (kl > 1e-3 ? kz / kl : 0) + fz;   // away and onward
      this._abilityHit(c, t, dmg, knock, kx, kz);
      if (A.frost && t.alive) this.applyStatus(t, 'slow', A.frost);
    }
    if (A.harvest) {
      const w = G.world;
      if (w && typeof w.harvestArea === 'function') {
        const F = c.form(), ym = F && F.nature ? CRT_num(F.nature.harvest, 1) : 1;
        CRT_hv.set(px, c.pos.y, pz);
        const drops = w.harvestArea(CRT_hv, r, CRT_STOMP_TYPES, ym);
        if (drops && drops.length) {
          this._giveLoot(drops, G.inv, c.inv, false);
          for (let i = 0; i < drops.length; i++) { const d = drops[i]; if (d && d.count > 0 && ITEMS[d.id]) this._addDrop(c._chLoot, d.id, d.count, false); }
          this._burst(px, c.groundY, pz, 1.0, 6, 3, 0.6);
        }
      }
    }
  }

  // The charge is over: one aggregated harvest notification (+ XP like the stomp).
  _endCharge(c) {
    c.chargeT = 0; c.chargeAcc = 0;
    c._chHit.length = 0;
    const L = c._chLoot;
    if (!L.length) return;
    let text = '', total = 0, wood = 0;
    for (let i = 0; i < L.length; i++) { text = CRT_lootText(text, L[i].id, L[i].count); total += L[i].count; if (L[i].id === 'wood') wood += L[i].count; }
    L.length = 0;
    CRT_notify(text, 'item');
    CRT_sound('pickup', null, 0.6);
    const cr = G.craft;
    if (cr && total > 0) {
      if (typeof cr.addXP === 'function') cr.addXP(Math.min(40, Math.round(total * 0.25)));
      if (wood > 0 && typeof cr.addSkillXP === 'function') cr.addSkillXP('woodcutting', Math.min(20, wood * 0.2));
    }
  }

  // Back on the ground (ridden or not): a leap bites, a wild glide-leap ends, a Sturm-Greif that glided ≥ 1.5 s
  // discharges a lightning shockwave (thunder.radius).
  _onLand(c) {
    if (c.leapA) { const A = c.leapA; c.leapA = null; this._leapLand(c, A); }
    if (c.flight) { c.flight = false; c.flightT = null; c.speed *= 0.35; }
    const gt = c.glideT;
    c.gliding = false; c.glideT = 0;
    if (gt >= 1.5 && c.alive && c.tamed) {
      const F = c.form(), cb = G.combat;
      if (F && F.thunder && cb && typeof cb.lightningShockwave === 'function') cb.lightningShockwave(c, c.pos.x, c.groundY, c.pos.z, CRT_num(F.thunder.radius, 8));
    }
  }

  // Wild glider (griffin): a glide-leap toward a target more than 8 m away — up with A.airV, then the clamped glide
  // descent; the forward speed is chosen so it lands about 2 m before the target. Returns true when it took off.
  _startFlight(c, t, dx, dz, d) {
    const A = CRT_ability(c.species);
    const airV = CRT_num(A && A.airV, 9.5), fall = Math.max(0.5, CRT_num(A && A.fall, 2.5)), g = 24;
    const T = airV / g + fall / g + Math.max(0, airV * airV / (2 * g) - fall * fall / (2 * g)) / fall;   // flight time
    const dist = d - this._trad(t) - c.rad - 2;
    if (!(dist > 3) || !(T > 0.1)) return false;
    c.flight = true; c.gliding = true; c.glideFall = fall; c.glideT = 0;
    c.flightT = t;                                               // final fix: steered toward t in _flightStep
    c.airV = airV; c.air = 0.001;
    c.yaw = Math.atan2(dx, dz); c.yawVel = 0;
    c.speed = clamp(dist / T, c.def.walkSpeed, c.def.runSpeed * 1.4);
    c.glideCd = rand(6, 10);
    c.model.play('glide', T);
    if (c.pd < 60) { CRT_sound('glide', c.pos, 0.8); if (c.voiceCd <= 0) { c.voiceCd = 3; CRT_sound(CRT_AI[c.species].voice, c.pos, 0.8); } }
    return true;
  }

  _flightStep(c, dt, full) {
    c.wantMove = true;
    c.running = true;
    // final fix (§23.14.2 „lands ≤ 2 m before the target“): every step the forward speed is set to what the rest of the
    // flight needs (remaining air time from the altitude above the touch-down ground and airV, gravity 24, glide fall cap)
    // to end 2 m before the target's body edge (max runSpeed × 1.4) — the take-off estimate alone overshot by 1–2.8 m
    // down a slope (longer air time) and fell short on level ground
    const t = c.flightT;
    if (t && (t === 'player' || t.alive)) {
      const tp = this._tpos(t);
      if (tp) {
        const ex = tp.x - c.pos.x, ez = tp.z - c.pos.z;
        const ed = Math.sqrt(ex * ex + ez * ez), rem = ed - this._trad(t) - c.rad - 2;
        // remaining fall = altitude above the ground where it should touch down (a glider keeps its absolute height)
        let hl = c.groundY;
        if (ed > 1e-3 && rem > 0) { const k = rem / ed, h = G.world.getHeight(c.pos.x + ex * k, c.pos.z + ez * k); if (h === h) hl = h; }
        const Tr = CRT_airTime(c.pos.y - hl, c.airV, c.glideFall > 0 ? c.glideFall : 2.5);
        const want = rem > 0 ? rem / (Tr > 0.05 ? Tr : 0.05) : 0, top = c.def.runSpeed * 1.4;
        c.speed = want < top ? want : top;
      }
    }
    c._advance(dt, this._wade(c), full);
    if (c.air <= 0 && !c.landed) { c.flight = false; c.gliding = false; c.flightT = null; }
  }

  // Troll smash (AI only, §23.14.7): both fists come down; the blow lands 0.6 s after the start.
  _startSmash(c, A) {
    c.sub = 'smash'; c.subT = 1.1; c.smashHit = false;
    c.smashCd = Math.max(1, CRT_num(A.cd, 8));
    c.model.play('smash', 1.1);
    if (c.pd < 50) CRT_sound(CRT_AI[c.species].voice, c.pos, 0.9, 0.85);
  }

  _smashStep(c, dt, full, wade, dx, dz) {
    c.subT -= dt;
    if (!c.smashHit) c._face(dx, dz, dt, 1.0);
    c._go(dt, 0, 0, 0, full, wade);
    if (!c.smashHit && c.subT <= 0.5) { c.smashHit = true; this._smashImpact(c); }
    if (c.subT <= 0) { c.sub = ''; if (c.attackCd < 0.6) c.attackCd = 0.6; }
  }

  // Every hostile within A.r of the impact: a wild troll hits the player (or his mount) and his companions, a tamed troll
  // the wild hostile creatures; knock A.knock; the Runen-Titan stuns (rune.stun).
  _smashImpact(c) {
    if (!c.alive) return;
    const A = CRT_ability(c.species), p = c.pos, gy = c.groundY;
    const R = CRT_num(A && A.r, 4), dmg = c.dmgValue() * CRT_num(A && A.dmg, 1.5), knock = CRT_num(A && A.knock, 10);
    const F = c.form(), stun = F && F.rune ? CRT_num(F.rune.stun, 0) : 0;
    const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), ix = p.x + fx * 1.0, iz = p.z + fz * 1.0;
    if (c.pd < 70) {
      CRT_sound('smash', p, 1);
      CRT_shake(0.55 * clamp(1 - c.pd / 40, 0, 1));
      this._shock(ix, gy, iz, R, 0.6);
      this._burst(ix, gy, iz, 1.4, 14, 6, 0.8);
    }
    const list = this.list;
    if (!c.tamed) {
      if (this._pOk && !this._pBoat && !this._pSafe) {
        const pp = this._pMount ? this._pMount.pos : G.player.pos, cb = G.combat;
        const ex = pp.x - ix, ez = pp.z - iz;
        if (Math.sqrt(ex * ex + ez * ez) - this._pRad <= R && !this._lineBlocked(c, 'player') && cb && typeof cb.damagePlayer === 'function') cb.damagePlayer(dmg, c);
      }
      const o = this._abOpts;
      for (let i = 0; i < list.length; i++) {
        const t = list[i];
        if (t === c || !t.tamed || t.rider || !t.alive || t.state === 'unconscious') continue;
        const dx = t.pos.x - ix, dz = t.pos.z - iz;
        if (Math.sqrt(dx * dx + dz * dz) - t.rad > R || this.structureBetween(c, t)) continue;
        o.torpor = 0; o.source = c; o.knockback = knock; o.dirX = t.pos.x - p.x; o.dirZ = t.pos.z - p.z; o.float = true;
        this.damage(t, dmg, o);
      }
      return;
    }
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      if (t === c || t.tamed || !t.alive || t.state === 'unconscious' || t.def.dmg <= 0) continue;
      const tt = t.target;
      const hostile = t === c.target || t.def.temperament === 'aggressive' || tt === 'player' || (tt && tt !== 'player' && tt.tamed);
      if (!hostile) continue;
      const dx = t.pos.x - ix, dz = t.pos.z - iz;
      if (Math.sqrt(dx * dx + dz * dz) - t.rad > R || this.structureBetween(c, t)) continue;
      this._abilityHit(c, t, dmg, knock, t.pos.x - p.x, t.pos.z - p.z);
      if (stun > 0 && t.alive) t.stunT = Math.max(t.stunT, stun);
    }
  }

  // Waldgeist-Elch (nature form, summoned or tamed): once per second the player and every companion within r heal.
  _natureAura() {
    const tl = this._tamed, sw = this._spiritWolves, P = G.player;
    for (let i = 0; i < tl.length; i++) {
      const c = tl[i];
      if (!c.alive || c._banishQ || c.state === 'unconscious' || !c.elem) continue;
      const F = c.form(), N = F ? F.nature : null;
      if (!N) continue;
      const r = CRT_num(N.r, 8), h = CRT_num(N.heal, 2), r2 = r * r, x = c.pos.x, z = c.pos.z;
      if (this._pOk && P && typeof P.heal === 'function') {
        const dx = this._px - x, dz = this._pz - z;
        if (dx * dx + dz * dz <= r2) P.heal(h);
      }
      for (let k = 0; k < tl.length + sw.length; k++) {
        const o = k < tl.length ? tl[k] : sw[k - tl.length];
        if (!o.alive || o._banishQ) continue;
        const dx = o.pos.x - x, dz = o.pos.z - z;
        if (dx * dx + dz * dz <= r2) this.heal(o, h, CRT_NOFLOAT);
      }
    }
  }

  _bearRoar(c) {
    const p = c.pos;
    c.model.play('stomp', 1.15);
    CRT_sound('bearRoar', p, 1, 0.85);
    CRT_shake(0.35);
    this._shock(p.x, c.groundY, p.z, 7, 0.55);
    const list = this.list, dmg = c.dmgValue() * 0.4, o = this._dmgOpts;
    const F = c.form(), frost = F && F.frost ? F.frost : null;      // v4: Frostgebrüll — every creature it hurts is slowed
    if (frost) CRT_sound('frost', p, 1);
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      if (t === c || t.tamed || !t.alive || t.state === 'unconscious') continue;
      const dx = t.pos.x - p.x, dz = t.pos.z - p.z, d = Math.sqrt(dx * dx + dz * dz);
      if (d > 14 + t.def.radius) continue;
      if (d < 5.5 + t.def.radius && !this._lineBlocked(c, t)) {      // (the roar is heard through walls, the blow is not)
        o.torpor = 0; o.source = c; o.knockback = 4; o.dirX = dx; o.dirZ = dz;
        this.damage(t, dmg, o);
        if (frost && t.alive) this.applyStatus(t, 'slow', frost);
      }
      if (t.alive && t.state !== 'unconscious' && t.species !== 'bear' && t.species !== 'mammoth' && !t.def.biped && !t.alpha) {
        if (t.pack && t.pack.target) t.pack.target = null;
        this._startFlee(t, p.x, p.z, 6);
        t.calmT = 9;
      }
    }
  }

  // Mammoth stomp lands: shockwave, flattened vegetation (→ inventories), wild creatures hurled away.
  _stompImpact(c) {
    if (!c.alive) return;
    const p = c.pos, R = 9, gy = c.groundY;
    CRT_sound('stomp', p, 1);
    CRT_shake(c.rider ? 1 : clamp(1 - c.pd / 45, 0, 1));
    this._shock(p.x, gy, p.z, R, 0.8);
    this._burst(p.x, gy, p.z, 3.4, 24, 9, 1.25);
    const w = G.world;
    const drops = typeof w.harvestArea === 'function' ? w.harvestArea(p, R, CRT_STOMP_TYPES, 1) : null;
    if (drops && drops.length) {
      let total = 0, wood = 0;
      for (let i = 0; i < drops.length; i++) { const d = drops[i]; if (d && d.count > 0) { total += d.count; if (d.id === 'wood') wood += d.count; } }
      this._giveLoot(drops, G.inv, c.inv, true);
      const cr = G.craft;
      if (cr && total > 0) {
        if (typeof cr.addXP === 'function') cr.addXP(Math.min(60, Math.round(total * 0.25)));
        if (wood > 0 && typeof cr.addSkillXP === 'function') cr.addSkillXP('woodcutting', Math.min(30, wood * 0.2));
      }
    }
    // v4: the Donner-Mammut's blow is a lightning shockwave (combat: damage, knockback, bolts, thunder)
    const F = c.form(), cb = G.combat;
    if (F && F.thunder && cb && typeof cb.lightningShockwave === 'function') {
      cb.lightningShockwave(c, p.x, gy, p.z, CRT_num(F.thunder.radius, 10));
      return;
    }
    const list = this.list, base = c.dmgValue() * 1.3, o = this._dmgOpts;
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      if (t === c || t.tamed || !t.alive || t.state === 'unconscious') continue;
      const dx = t.pos.x - p.x, dz = t.pos.z - p.z, d = Math.sqrt(dx * dx + dz * dz);
      if (d > R + t.def.radius) continue;
      if (this.structureBetween(c, t)) continue;                     // behind a wall / palisade: sheltered from the blast
      const fall = 1 - 0.55 * clamp(d / R, 0, 1);
      o.torpor = 0; o.source = c; o.knockback = 16 * fall;
      if (d > 1e-3) { o.dirX = dx; o.dirZ = dz; } else { o.dirX = Math.sin(c.yaw); o.dirZ = Math.cos(c.yaw); }
      this.damage(t, base * fall, o);
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // companion management
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  equipSaddle(c) {
    if (!(c instanceof Creature) || !c.alive || !c.tamed || c.saddled || c.transient) return false;
    if (c.elem) { CRT_notify('Ein Elementar-Gefährte trägt dich ohne Sattel.', 'info'); return false; }
    const id = c.def.saddle;
    if (!id) return false;
    if (!G.inv.remove(id, 1)) { CRT_notify('Kein passender Sattel im Inventar: ' + itemName(id), 'warn'); CRT_sound('error'); return false; }
    c.saddled = true;
    c.model.setSaddle(true);
    CRT_sound('craft', c.pos, 0.7);
    // v6 (§23.14.4): a saddle is bound to the animal for good
    CRT_notify(itemName(id) + ' angelegt – fest an ' + c.displayName() + ' gebunden.', 'tame');
    G.events.emit('creaturesChanged');
    return true;
  }

  // v6 (§23.14.4): saddles are bound — taking one off is never possible.
  unequipSaddle(c) {
    if (c instanceof Creature && c.saddled) CRT_notify('Der Sattel ist fest an ' + c.displayName() + ' gebunden.', 'info');
    return false;
  }

  // ── v6 (§23.14.6): mount armour ────────────────────────────────────────────────────────────
  // Is id a barding item made for this species?
  _armorOk(species, id) {
    const it = typeof id === 'string' ? ITEMS[id] : null;
    return !!it && it.type === 'barding' && it.species === species;
  }

  // Sets the armour field + model without any inventory work (spawn / restore).
  _setArmorRaw(c, id) {
    c.armor = this._armorOk(c.species, id) ? id : null;
    if (typeof c.model.setArmor === 'function') { try { c.model.setArmor(c.armor); } catch (err) { /* cosmetic only */ } }
  }

  // Puts the barding in G.inv slot invIdx on c (consumes it; a worn one goes back into the bag). → { ok, reason }
  equipArmor(c, invIdx) {
    const fail = (reason) => { CRT_sound('error'); return { ok: false, reason }; };
    if (!(c instanceof Creature) || !c.alive || !c.tamed || c.transient) return fail('Nur gezähmte Tiere tragen Panzerung.');
    const inv = G.inv, i = Math.floor(CRT_num(Number(invIdx), -1));
    const s = inv && inv.slots && i >= 0 && i < inv.slots.length ? inv.slots[i] : null;
    if (!s) return fail('Kein Gegenstand.');
    if (!this._armorOk(c.species, s.id)) return fail('Das passt nicht zu ' + c.displayName() + '.');
    const old = c.armor;
    if (old && ITEMS[old] && s.count > 1 && inv.spaceFor(old) < 1) { CRT_notify('Inventar voll', 'warn'); return fail('Inventar voll'); }
    const taken = inv.removeAt(i, 1);
    if (!taken) return fail('Kein Gegenstand.');
    if (old && ITEMS[old]) {
      const back = { id: old, count: 1 };
      let ok = false;
      if (!inv.slots[i] && typeof inv.putAt === 'function') ok = inv.putAt(i, back);
      if (!ok && inv.add(old, 1) > 0) CRT_dropBag(this._px, this._py, this._pz, [back]);    // (cannot happen: checked above)
    }
    this._setArmorRaw(c, taken.id);
    CRT_sound('craft', c.pos, 0.7);
    CRT_notify(itemName(taken.id) + ' angelegt – ' + c.displayName() + ' ist gepanzert.', 'tame');
    G.events.emit('creaturesChanged');
    return { ok: true, reason: '' };
  }

  // Takes c's armour off into G.inv. → { ok, reason }
  unequipArmor(c) {
    const fail = (reason) => { CRT_sound('error'); return { ok: false, reason }; };
    if (!(c instanceof Creature) || !c.alive || !c.tamed || c.transient) return fail('Nur gezähmte Tiere tragen Panzerung.');
    const id = c.armor;
    if (!id || !ITEMS[id]) { c.armor = null; return fail('Keine Panzerung angelegt.'); }
    if (G.inv.spaceFor(id) < 1) return fail('Inventar voll');
    G.inv.add(id, 1);
    this._setArmorRaw(c, null);
    CRT_sound('pickup', c.pos, 0.6);
    G.events.emit('creaturesChanged');
    return { ok: true, reason: '' };
  }

  _applyMode(c, mode) {
    c.mode = mode;
    c.moving = false;
    if (mode === 'stay') { c.ax = c.pos.x; c.az = c.pos.z; }
    if (c.sub === 'forage') { c.sub = ''; c.forage = null; }
    if (!c.rider && c.alive && c.state !== 'chase' && c.state !== 'attack') c.state = mode === 'stay' ? 'stay' : 'follow';
  }

  // Movement mode follow | stay. v6: 'aggressive' stays accepted as a legacy alias (= follow + stance aggressive).
  setMode(c, mode) {
    if (!(c instanceof Creature) || !c.tamed || !c.alive || c.transient) return false;
    if (mode === 'aggressive') {
      if (c.mode !== 'follow') this._applyMode(c, 'follow');
      this._applyStance(c, 'aggressive');
      G.events.emit('creaturesChanged');
      return true;
    }
    if (CRT_MODES.indexOf(mode) < 0) return false;
    if (c.mode !== mode) {
      this._applyMode(c, mode);
      G.events.emit('creaturesChanged');
    }
    return true;
  }

  // ── v6 (§23.14.3): stances ─────────────────────────────────────────────────────────────────
  _applyStance(c, stance) {
    c.stance = stance;
    // passive: whatever it was fighting is dropped at once (back to follow / stay)
    if (stance === 'passive' && !c.rider && c.alive && (c.target || c.state === 'chase' || c.state === 'attack')) this._dropTarget(c);
  }

  setStance(c, stance) {
    if (!(c instanceof Creature) || !c.tamed || !c.alive || c.transient || c._banishQ || !CRT_stanceOk(stance)) return false;
    if (c.stance !== stance) {
      this._applyStance(c, stance);
      G.events.emit('creaturesChanged');
    }
    return true;
  }

  // Every tamed, non-transient companion within 40 m + the summoned elemental + the mount take the stance. → count
  commandStance(stance) {
    if (!this._ready || !CRT_stanceOk(stance)) return 0;
    this._cachePlayer();
    const tl = this._tamed, px = this._px, pz = this._pz, el = this.summonedElemental(), m = this.mounted;
    let n = 0;
    for (let i = 0; i < tl.length; i++) {
      const c = tl[i];
      if (!c.alive || c.transient || c._banishQ) continue;
      if (c !== el && c !== m) {
        const dx = c.pos.x - px, dz = c.pos.z - pz;
        if (dx * dx + dz * dz > CRT_COMMAND_R * CRT_COMMAND_R) continue;
      }
      this._applyStance(c, stance);
      n++;
    }
    if (!n) { CRT_notify('Keine Gefährten in der Nähe.', 'info'); return 0; }
    const S = CRT_stanceDef(stance);
    CRT_notify('Gefährten: ' + S.name + ' (' + S.sub + ')', 'info');
    CRT_sound('command');
    G.events.emit('stanceChanged', { stance, n });
    G.events.emit('creaturesChanged');
    return n;
  }

  // KeyJ: the next stance after the active companion's (none → 'neutral') for everybody in reach.
  cycleStance() {
    const a = this.activeCompanion();
    let next = 'neutral';
    if (a) {
      const k = CRT_STANCE_ORDER.indexOf(a.stance);
      next = CRT_STANCE_ORDER[(k + 1) % CRT_STANCE_ORDER.length];
    }
    this.commandStance(next);
    return next;
  }

  // The companion the HUD shows (§23.14.3): ridden mount → summoned elemental → nearest tamed companion within 60 m in
  // mode follow → nearest within 60 m → null. Cached, recomputed 4×/s (and at once when the cached one left the world).
  activeCompanion() {
    const m = this.mounted;
    if (m && m.alive && m.rider) return m;
    const a = this._activeC;
    if (a && (!a.alive || a._banishQ || !a.tamed)) { this._activeC = this._findActive(); this._activeT = 0.25; }
    return this._activeC;
  }

  _findActive() {
    const m = this.mounted;
    if (m && m.alive && m.rider) return m;
    const el = this.summonedElemental();
    if (el) return el;
    const tl = this._tamed, px = this._px, pz = this._pz, lim = CRT_ACTIVE_R * CRT_ACTIVE_R;
    let bf = null, bfd = lim, ba = null, bad = lim;
    for (let i = 0; i < tl.length; i++) {
      const c = tl[i];
      if (!c.alive || c.transient || c._banishQ) continue;
      const dx = c.pos.x - px, dz = c.pos.z - pz, d2 = dx * dx + dz * dz;
      if (d2 > lim) continue;
      if (c.mode === 'follow' && d2 < bfd) { bfd = d2; bf = c; }
      if (d2 < bad) { bad = d2; ba = c; }
    }
    return bf || ba;
  }

  // F (v6): toggles Folgen ⇄ Bleiben for every companion within 40 m. Returns the new mode or null.
  cycleMode() {
    const tl = this._tamed, px = this._px, pz = this._pz;
    let first = null, fd = Infinity;
    for (let i = 0; i < tl.length; i++) {
      const c = tl[i];
      if (!c.alive || c.rider) continue;
      const d = Math.hypot(c.pos.x - px, c.pos.z - pz);
      if (d < 40 && d < fd) { fd = d; first = c; }
    }
    if (!first) {
      if (tl.length > (this.mounted ? 1 : 0)) CRT_notify('Keine Gefährten in der Nähe', 'info');
      return null;
    }
    const mode = first.mode === 'stay' ? 'follow' : 'stay';
    for (let i = 0; i < tl.length; i++) {
      const c = tl[i];
      if (!c.alive || c.rider) continue;
      if (Math.hypot(c.pos.x - px, c.pos.z - pz) < 40) this._applyMode(c, mode);
    }
    CRT_notify('Gefährten: ' + CRT_MODE_LABEL[mode], 'info');
    CRT_sound('ui');
    G.events.emit('creaturesChanged');
    return mode;
  }

  rename(c, name) {
    if (!(c instanceof Creature) || !c.tamed || c.transient) return false;
    c.name = this._cleanName(name) || this._pickName(c);
    G.events.emit('creaturesChanged');
    if (c.elem) G.events.emit('elementalsChanged');
    return true;
  }

  // Back into the wild: pack contents (and the mount armour) return to the player — what does not fit is left in a loot
  // bag at the animal. v6 (§23.14.4): the bound saddle is lost (the UI's confirm says so).
  release(c) {
    if (!(c instanceof Creature) || !c.tamed || !c.alive || c.transient) return false;
    if (c.elem) {                                              // v4: bound to the rune talisman for good
      CRT_notify('Ein seelengebundenes Tier lässt sich nicht freilassen.', 'warn');
      CRT_sound('error');
      return false;
    }
    if (CRT_zone.on && CRT_inSafe(c.pos.x, c.pos.z)) {
      // the village is closed to the wild — an animal set free here would have nowhere to go
      CRT_notify('Im Dorf kannst du kein Tier freilassen – führe ' + c.displayName() + ' vor die Tore.', 'warn');
      CRT_sound('error');
      return false;
    }
    if (c.rider) this.dismount();
    const name = c.displayName(), def = c.def;
    const drops = this._dropBuf;
    drops.length = 0;
    const slots = c.inv.slots;
    for (let i = 0; i < slots.length; i++) if (slots[i]) { const sl = CRT_slot(slots[i]); if (sl) drops.push(sl); }
    if (c.armor && ITEMS[c.armor]) drops.push({ id: c.armor, count: 1 });
    c.inv.clear();
    if (c.armor) this._setArmorRaw(c, null);
    if (drops.length) {
      // (_giveLoot's overflow lands at the player; here it stays at the animal)
      let text = '', lost = false;
      const rest = [];
      for (let i = 0; i < drops.length; i++) {
        const d = drops[i];
        if (!d || !(d.count > 0) || !ITEMS[d.id]) continue;
        const left = CRT_invAdd(G.inv, d);
        if (d.count - left > 0) text = CRT_lootText(text, d.id, d.count - left);
        if (left > 0) { lost = true; const sl = CRT_slot(d, left); if (sl) rest.push(sl); }
      }
      drops.length = 0;
      const bag = rest.length ? CRT_dropBag(c.pos.x, c.groundY, c.pos.z, rest) : null;
      if (text) { CRT_notify(text, 'item'); CRT_sound('pickup', null, 0.6); }
      if (lost) CRT_notify(bag ? 'Inventar voll – der Rest liegt im Beutebeutel bei ' + name + '.' : 'Inventar voll', 'warn');
    }
    if (c.saddled) { c.saddled = false; c.model.setSaddle(false); }
    const i = this._tamed.indexOf(c);
    if (i >= 0) this._tamed.splice(i, 1);
    this._reslot();
    c.tamed = false;
    c.name = '';
    c.tameProgress = 0;
    c.torpor = 0;
    c.mode = 'follow';
    c.stance = 'neutral';
    c.target = null; c.sub = ''; c.forage = null;
    c.xp = 0;
    c.pack = this._newPack(c.species, c.pos.x, c.pos.z);
    c.pack.members.push(c);
    c.ox = 0; c.oz = 0; c.flank = 0;
    c.calmT = 90;                                              // remembers you kindly for a while
    this._toIdle(c, rand(1, 3), false);
    if (c.bar) c.bar.hp = -1;
    CRT_notify(name + ' wurde freigelassen.', 'info');
    G.events.emit('creaturesChanged');
    return true;
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // v4: Seelen-Ritual, elemental companions, spirit realm (CONTRACT §21.6.2 / §21.6.3)
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // Tribute of the ritual for a species: a fresh { items: { id: n }, silver } — or null (no elemental form).
  ritualCost(species) {
    const F = typeof ELEMENTALS !== 'undefined' ? ELEMENTALS[species] : null;
    if (!F || !F.tribute) return null;
    const items = {}, src = F.tribute.items || CRT_NOOPTS;
    for (const id in src) if (src[id] > 0) items[id] = Math.floor(src[id]);
    return { items, silver: Math.max(0, Math.floor(CRT_num(F.tribute.silver, 0))) };
  }

  // What the player still lacks for a tribute ('' = nothing): "2× Eisenbarren, 150 Hacksilber".
  _tributeMissing(cost) {
    let out = '';
    const inv = G.inv;
    for (const id in cost.items) {
      const need = cost.items[id], have = inv && typeof inv.count === 'function' ? inv.count(id) : 0;
      if (have < need) out += (out ? ', ' : '') + (need - have) + '× ' + itemName(id);
    }
    const cr = G.craft, silver = cr ? Math.max(0, CRT_num(cr.silver, 0)) : 0;
    if (cost.silver > silver) out += (out ? ', ' : '') + Math.ceil(cost.silver - silver) + ' Hacksilber';
    return out;
  }

  // Why c cannot take part in a ritual at (x, z) right now ('' = it can).
  _ritualReason(c, x, z, free) {
    if (c.elem) return 'Ist bereits ein Elementar-Gefährte';
    if (c.state === 'unconscious') return 'Bewusstlos';
    if (free) return '';
    if (Math.hypot(c.pos.x - x, c.pos.z - z) > CRT_RITUAL_R) return 'Zu weit vom Altar entfernt';
    const cost = this.ritualCost(c.species);
    if (!cost) return 'Dieses Tier kennt kein Seelen-Ritual';
    const miss = this._tributeMissing(cost);
    return miss ? 'Es fehlt: ' + miss : '';
  }

  // Tamed, living animals of an ELEMENTALS species near the altar at (x, z), nearest first:
  // [{ creature, form, ok, reason, dist }]. Within CRT_RITUAL_R they may take part; animals up to CRT_RITUAL_LIST m away
  // are listed too, with the reason „Zu weit vom Altar entfernt“.
  ritualCandidates(x, z) {
    const out = [];
    if (typeof ELEMENTALS === 'undefined') return out;
    x = CRT_num(x, this._px); z = CRT_num(z, this._pz);
    const tl = this._tamed;
    for (let i = 0; i < tl.length; i++) {
      const c = tl[i];
      const F = ELEMENTALS[c.species];
      if (!c.alive || !F || c._banishQ) continue;
      const dist = Math.hypot(c.pos.x - x, c.pos.z - z);
      if (dist > CRT_RITUAL_LIST) continue;
      const reason = this._ritualReason(c, x, z, false);
      out.push({ creature: c, form: F, ok: reason === '', reason, dist: Math.round(dist * 10) / 10 });
    }
    out.sort((a, b) => a.dist - b.dist);
    return out;
  }

  // The Seelen-Ritual at the altar (x, z): re-checks everything, takes the tribute (items + Hacksilber) BEFORE the
  // transformation (nothing is taken on a refusal), binds c into its elemental form for good (healed, summoned at the
  // altar; another summoned elemental goes back to the spirit realm first). opts.free (debug): no tribute, no distance.
  performRitual(c, x, z, opts) {
    const free = !!(opts && opts.free === true);
    const fail = (reason) => { CRT_sound('error'); return { ok: false, reason }; };
    if (!this._ready || !(c instanceof Creature) || !c.alive || !c.tamed || c.transient || this.list.indexOf(c) < 0) return fail('Kein gezähmtes Tier am Altar.');
    const F = typeof ELEMENTALS !== 'undefined' ? ELEMENTALS[c.species] : null;
    if (!F) return fail('Dieses Tier kennt kein Seelen-Ritual.');
    x = CRT_num(x, c.pos.x); z = CRT_num(z, c.pos.z);
    const why = this._ritualReason(c, x, z, free);
    if (why) return fail(why);
    if (!free) {
      const cost = this.ritualCost(c.species), inv = G.inv, cr = G.craft;
      if (!inv || typeof inv.has !== 'function' || typeof inv.consume !== 'function' || !inv.has(cost.items)) return fail('Es fehlt: ' + this._tributeMissing(cost));
      if (cost.silver > 0) {
        if (!cr || typeof cr.spendSilver !== 'function' || !(CRT_num(cr.silver, 0) >= cost.silver)) return fail('Es fehlt: ' + this._tributeMissing(cost));
        if (!cr.spendSilver(cost.silver)) return fail('Es fehlt: ' + this._tributeMissing(cost));
      }
      if (!inv.consume(cost.items)) {
        if (cost.silver > 0 && typeof cr.addSilver === 'function') cr.addSilver(cost.silver);    // (cannot happen: checked above)
        return fail('Es fehlt: ' + this._tributeMissing(cost));
      }
    }
    if (c.rider) this.dismount();
    // v6 (§23.14.4): a saddle is bound to the animal for good — it keeps it through the ritual (no item comes back)
    const cur = this.summonedElemental();
    if (cur && cur !== c) this._dismiss(cur, false, false);          // at most one elemental walks the world
    c.setElem(F.id, false);
    c.hp = c.maxHp; c.stamina = c.maxStamina; c.exhausted = false;
    c.torpor = 0;
    this._clearStatus(c);
    const gy = CRT_num(G.world.getHeight(x, z), c.groundY);
    this._playFx(x, gy, z, 2.8, F.color, 'ritual');
    this._playFx(c.pos.x, c.groundY, c.pos.z, Math.max(1.2, c.rad * 1.6), F.color, 'summon');
    CRT_sound('ritual', CRT_sv.set(x, gy, z), 1);
    this._sndQ = 'summon'; this._sndQT = 1.6; this._sndQX = x; this._sndQY = gy; this._sndQZ = z;
    const cr = G.craft;
    if (cr) {
      if (typeof cr.addXP === 'function') cr.addXP(CRT_num(F.xp, 0));
      if (typeof cr.addSkillXP === 'function') cr.addSkillXP('beastmaster', 40);
    }
    CRT_notify(c.displayName() + ' ist nun ein ' + F.name + ' – für immer an deinen Runen-Talisman gebunden!', 'tame');
    G.events.emit('ritualDone', { creature: c, elem: F.id, x, z });
    G.events.emit('elementalsChanged');
    G.events.emit('creaturesChanged');
    return { ok: true, reason: '' };
  }

  // The one elemental that walks the world right now (at most one), or null.
  summonedElemental() {
    const tl = this._tamed;
    for (let i = 0; i < tl.length; i++) { const c = tl[i]; if (c.elem && c.alive && !c._banishQ) return c; }
    return null;
  }

  // All bound elementals (fresh array): the summoned one first, then those resting in the spirit realm.
  boundElementals() {
    const out = [], tl = this._tamed;
    for (let i = 0; i < tl.length; i++) {
      const c = tl[i];
      if (!c.elem || !c.alive) continue;
      out.push({ id: c.id, species: c.species, elem: c.elem, name: c.displayName(), level: c.level,
        hp: Math.round(c.hp), maxHp: c.maxHp, summoned: true, rest: 0 });
    }
    const sp = this._spirits;
    for (let i = 0; i < sp.length; i++) {
      const r = sp[i], def = CREATURE_DEFS[r.species];
      out.push({ id: r.id, species: r.species, elem: r.elem, name: r.name || (def ? def.name : r.species), level: r.level,
        hp: Math.round(r.hp), maxHp: r.maxHp, summoned: false, rest: Math.round(r.rest * 10) / 10 });
    }
    return out;
  }

  _spiritIndex(id) {
    const sp = this._spirits;
    for (let i = 0; i < sp.length; i++) if (sp[i].id === id) return i;
    return -1;
  }

  // Calls a bound elemental out of the spirit realm to the player's side (the current one goes back first).
  // v6 (§23.14.4): opts.mount → a rideable form is mounted at once (no scale-in; the summon fx still plays) unless the
  // player is in a boat, swimming, dead or building.
  summonElemental(id, opts) {
    const fail = (reason) => { CRT_sound('error'); return { ok: false, reason }; };
    if (!this._ready) return fail('Die Runen schweigen.');
    id = Math.floor(CRT_num(Number(id), 0));
    const cur = this.summonedElemental();
    if (cur && cur.id === id) return { ok: true, reason: '' };
    const k = this._spiritIndex(id);
    if (k < 0) return fail('Dieser Gefährte ist nicht an deinen Runen-Talisman gebunden.');
    const rec = this._spirits[k], F = ELEMENTALS[rec.species], def = CREATURE_DEFS[rec.species];
    if (!F || !def) return fail('Dieser Gefährte ist nicht an deinen Runen-Talisman gebunden.');
    const name = rec.name || def.name;
    const P = G.player;
    this._cachePlayer();
    if (!P || P.dead) return fail('Im Tod kannst du keinen Gefährten rufen.');
    if (P.boat) return fail('Auf dem Wasser kann kein Gefährte erscheinen.');
    if (P.swimming) return fail('Im Wasser kann kein Gefährte gerufen werden.');
    if (rec.rest > 0) return fail(name + ' erholt sich noch im Geisterreich (' + CRT_mmss(rec.rest) + ').');
    if (this._summonCd > 0) return fail('Die Runen sammeln noch Kraft …');
    const rad = def.radius * CRT_num(F.scale, 1);
    if (!this._summonSpot(rad, Math.min(def.radius * 0.6, 1.0) * CRT_num(F.scale, 1))) return fail('Hier ist kein Platz für ' + name + ' – such freies Gelände.');
    const x = this._exX, z = this._exZ;
    if (cur) this._dismiss(cur, false, false);
    const i = this._spiritIndex(id);
    if (i < 0) return fail('Dieser Gefährte ist nicht an deinen Runen-Talisman gebunden.');
    this._spirits.splice(i, 1);
    const e = Object.assign({}, rec, { x, z, ax: x, az: z, yaw: this._pYaw, mode: 'follow' });
    if (rec._loadHp > 0) e.hp = rec._loadHp;                  // (talents not restored yet: the raw saved hp)
    delete e._loadHp;
    const c = this._restore(e, true);
    if (!c || !c.elem) {
      if (c) { const j = this.list.indexOf(c); if (j >= 0) this._removeAt(j); const t = this._tamed.indexOf(c); if (t >= 0) this._tamed.splice(t, 1); this._reslot(); c.alive = false; }
      this._spirits.push(rec);
      return fail('Die Beschwörung ist misslungen.');
    }
    c.state = 'follow'; c.moving = false;
    c._loadHp = 0;
    const bl = G.building;
    const ride = !!(opts && opts.mount) && c.canRide() && !P.boat && !P.swimming && !P.dead && !(bl && bl.active);
    if (ride) { c._appearT = 0; c.model.group.scale.setScalar(c.scl); }
    else { c._appearT = CRT_APPEAR; c.model.group.scale.setScalar(0.01); }
    this._summonCd = CRT_SUMMON_CD;
    this._playFx(x, c.groundY, z, Math.max(1.2, c.rad * 1.6), F.color, 'summon');
    CRT_sound('summon', c.pos, 1);
    CRT_notify(c.displayName() + ' erscheint aus dem Geisterreich.', 'tame');
    if (ride) {
      c.yaw = this._pYaw; c.model.group.rotation.y = c.yaw;
      this.mount(c);                                             // (a current mount is set down first)
    }
    G.events.emit('elementalsChanged');
    G.events.emit('creaturesChanged');
    return { ok: true, reason: '', mounted: ride && this.mounted === c };
  }

  // A free spot beside the player for a body of radius rad (→ _exX / _exZ): 16 directions × 3 rings, land above the
  // water line, moderate slope, nothing solid there (village / trees / own buildings), no timber between.
  // v5: avoidN > 0 skips spots within ~1.6 m + rad of the first avoidN entries of _swX/_swZ (spots already taken by
  // the spirit wolves of the same summon).
  _summonSpot(rad, collR, avoidN = 0, front = false) {
    const w = G.world, bl = G.building, P = G.player;
    const hasB = !!bl && typeof bl.collide === 'function' && !!bl.pieces && bl.pieces.length > 0;
    const hasR = !!bl && typeof bl.raycast === 'function' && !!bl.pieces && bl.pieces.length > 0;
    const hasS = typeof w.raycastStatic === 'function';
    const o = this._pMount ? this._pMount.pos : (P && P.pos ? P.pos : null);
    const ox = o ? o.x : this._px, oz = o ? o.z : this._pz;
    const oy = (o ? CRT_num(o.y, this._py) : CRT_num(w.getHeight(ox, oz), this._py)) + 1.0;
    const base = this._pYaw + Math.PI * 0.5, q = CRT_sv;
    for (let ri = 0; ri < CRT_SUMMON_RADII.length; ri++) {
      const r = CRT_SUMMON_RADII[ri] + rad;
      for (let k = 0; k < 16; k++) {
        // beside the player first (right, left), then fanning out towards front and back; `front` (v5 spirit wolves): front-right /
        // front-left first, fanning out backwards — the summon runes play in view, never right in front of the camera
        const a = front ? this._pYaw + ((k & 1) ? -1 : 1) * (0.65 + (k >> 1) * (Math.PI / 8))
          : base + ((k & 1) ? Math.PI : 0) + ((k >> 1) & 1 ? -1 : 1) * Math.floor((k + 2) / 4) * (Math.PI / 8);
        const x = ox + Math.sin(a) * r, z = oz + Math.cos(a) * r;
        if (x > CRT_BOUND || x < -CRT_BOUND || z > CRT_BOUND || z < -CRT_BOUND) continue;
        if (avoidN > 0) {
          let taken = false;
          const lim = 1.6 + rad * 2;
          for (let s = 0; s < avoidN && s < CRT_SPIRIT_MAX && !taken; s++) {
            const ax = x - this._swX[s], az = z - this._swZ[s];
            if (ax * ax + az * az < lim * lim) taken = true;
          }
          if (taken) continue;
        }
        const h = CRT_num(w.getHeight(x, z), NaN);
        if (!(h >= WATER_LEVEL + 0.1)) continue;
        if (typeof w.getSlope === 'function' && w.getSlope(x, z) > 0.8) continue;
        if (typeof w.isWater === 'function' && w.isWater(x, z)) continue;
        if (typeof w.collide === 'function') {
          q.set(x, h, z); w.collide(q, collR);
          if ((q.x - x) * (q.x - x) + (q.z - z) * (q.z - z) > 1e-4) continue;
        }
        if (hasB) {
          q.set(x, h, z); bl.collide(q, Math.max(0.3, rad * 0.8));
          if ((q.x - x) * (q.x - x) + (q.z - z) * (q.z - z) > 1e-4) continue;
        }
        const dx = x - ox, dz = z - oz, dy = h + 0.8 - oy, len = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (len > 0.3) {
          if (hasR && bl.raycast(ox, oy, oz, dx / len, dy / len, dz / len, len) < len) continue;
          if (hasS && w.raycastStatic(ox, oy, oz, dx / len, dy / len, dz / len, len) < len) continue;
        }
        this._exX = x; this._exZ = z;
        return true;
      }
    }
    return false;
  }

  // Sends the summoned elemental (or c) back into the spirit realm.
  dismissElemental(c) {
    if (c === undefined || c === null) c = this.summonedElemental();
    if (!(c instanceof Creature) || !c.alive || !c.elem || this.list.indexOf(c) < 0) return { ok: false, reason: 'Kein Elementar-Gefährte ist gerufen.' };
    if (this._inUpdate) {                                       // (never during the creature loop: after it)
      if (!c._banishQ) { c._banishQ = 1; this._banishQ.push(c); }
      return { ok: true, reason: '' };
    }
    return this._dismiss(c, false, false);
  }

  // Into the spirit realm: the record (_saveCreature + elem + rest + maxHp) moves to _spirits, the animal leaves the
  // world — every reference to it is cleared and the removed object reads alive = false. banish: struck down
  // (30 % hp, 60 s rest). quiet: no effects / messages / events (load).
  _dismiss(c, banish, quiet) {
    const F = c.form();
    const name = c.displayName(), wasRidden = c.rider || this.mounted === c;
    if (wasRidden) this.dismount();                             // (the player is set down beside it; emits 'mountChanged')
    const rec = this._saveCreature(c);
    rec.elem = c.elem;
    rec.maxHp = c.maxHp;
    rec.hp = Math.round((banish ? Math.max(1, c.maxHp * CRT_BANISH_HP) : clamp(c.hp, 1, c.maxHp)) * 100) / 100;
    rec.rest = banish ? CRT_BANISH_REST : 0;
    if (this._spiritIndex(rec.id) < 0) this._spirits.push(rec);
    c.inv.clear();                                              // (its pack lives in the record now — exactly one place)
    // out of the world (like _removeAt, plus the tame list and every reference)
    const i = this.list.indexOf(c);
    if (i >= 0) this.list.splice(i, 1);
    const ti = this._tamed.indexOf(c);
    if (ti >= 0) this._tamed.splice(ti, 1);
    this._reslot();
    const ni = this._near.indexOf(c);
    if (ni >= 0) this._near.splice(ni, 1);
    if (c.bar) c.bar.detach();
    c.inv.owner = null;
    this._purgeRefs(c);
    c.alive = false; c.state = 'dead'; c.rider = false; c._banishQ = 0;
    c.target = null; c.pack = null; c.forage = null; c.lost = null; c.hitWho = null; c.warnTarget = null; c.burnSrc = null;
    c.speed = 0; c.running = false; c.stompT = 0;
    const g = c.model.group;
    if (quiet || !g.visible) { if (g.parent) g.parent.remove(g); }
    else this._vanish.push({ g, t: 0, s: g.scale.x > 0 ? g.scale.x : c.scl });
    if (quiet) return { ok: true, reason: '' };
    this._playFx(c.pos.x, c.groundY, c.pos.z, Math.max(1.2, c.rad * 1.6), F ? F.color : 0xbfa8ff, 'dismiss');
    CRT_sound('dismiss', c.pos, 1);
    if (banish) CRT_notify(name + ' kehrt erschöpft ins Geisterreich zurück.', 'warn');
    else CRT_notify(name + ' kehrt ins Geisterreich zurück.', 'info');
    G.events.emit('elementalsChanged');
    G.events.emit('creaturesChanged');
    return { ok: true, reason: '' };
  }

  // Nobody may hold on to a creature that left the world.
  _purgeRefs(c) {
    const list = this.list;
    for (let i = 0; i < list.length; i++) {
      const o = list[i];
      if (o === c) continue;
      if (o.target === c) this._dropTarget(o);
      if (o.warnTarget === c) o.warnTarget = null;
      if (o.hitWho === c) o.hitWho = null;
      if (o.lost === c) { o.lost = null; o.lostT = 0; }
      if (o.burnSrc === c) o.burnSrc = c.tamed ? 'player' : null;    // a companion's embers keep burning for its owner
    }
    const packs = this._packs;
    for (let i = 0; i < packs.length; i++) if (packs[i].target === c) packs[i].target = null;
    if (this._pTarget === c) { this._pTarget = null; this._pTargetT = 0; }
    if (this._interC === c) this._interC = null;
    if (this._inter.creature === c) this._inter.creature = null;
    if (this._lblC === c) this._lblC = null;
    if (this._gapFor === c) this._gapFor = null;
    if (this._rumorC === c) { this._rumorC = null; this._rumorT = 0; }
    if (this._pMount === c) this._pMount = null;
    if (this.mounted === c) this.mounted = null;
    for (let i = 0; i < this._bars.length; i++) if (this._bars[i].owner === c) this._bars[i].detach();
  }

  // Fast travel ('playerTeleported' { fromX, fromZ, x, z }): the summoned elemental (unless ridden) and every companion
  // in mode follow / aggressive that was within 150 m of the start come along.
  _playerTeleported(e) {
    if (!this._ready) return;
    this._cachePlayer();
    const fx = CRT_num(e && e.fromX, this._px), fz = CRT_num(e && e.fromZ, this._pz);
    const el = this.summonedElemental(), tl = this._tamed;
    for (let i = 0; i < tl.length; i++) {
      const c = tl[i];
      if (!c.alive || c.rider || c.state === 'unconscious') continue;
      if (c !== el) {
        if (c.mode !== 'follow') continue;                     // (v6: mode = movement; aggressive is a stance)
        if (Math.hypot(c.pos.x - fx, c.pos.z - fz) > 150) continue;
      }
      if (c.state === 'chase' || c.state === 'attack') this._dropTarget(c);
      this._teleportToPlayer(c);
    }
    const sw = this._spiritWolves;                              // v5: the spirit wolves always come along
    for (let i = 0; i < sw.length; i++) {
      const c = sw[i];
      if (!c.alive || c._banishQ) continue;
      if (c.state === 'chase' || c.state === 'attack') this._dropTarget(c);
      this._teleportToPlayer(c);
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // v5: spirit wolves of the rune magic, rune-chest guards (CONTRACT §22.12)
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // The live spirit wolves (internal array — read only).
  spiritWolves() { return this._spiritWolves; }

  // Calls n spirit wolves to the player's side (the live ones fade first). opts { life (s), level, power (× hp and damage) }.
  // Transient companions: tamed, mode 'aggressive', named „Geisterwolf“, never in _tamed / the save. Returns the count.
  summonSpiritWolves(n, opts) {
    if (!this._ready) return 0;
    const o = opts || CRT_NOOPTS, def = CREATURE_DEFS.wolf;
    this.dismissSpiritWolves();
    const P = G.player;
    if (!def || !P || P.dead) return 0;
    this._cachePlayer();
    n = clamp(Math.floor(CRT_num(n, 2)), 0, CRT_SPIRIT_MAX);
    const life = Math.max(0.5, CRT_num(o.life, 25));
    const cr = G.craft, lv = clamp(Math.floor(CRT_num(o.level, cr ? CRT_num(cr.level, 1) : 1)), 1, CRT_MAX_LEVEL);
    const power = clamp(CRT_num(o.power, 1), 0.1, 10);
    const w = G.world, rad = def.radius, collR = Math.min(def.radius * 0.6, 1.0);
    let count = 0;
    for (let k = 0; k < n; k++) {
      let x = NaN, z = NaN;
      if (this._summonSpot(rad, collR, count, true)) { x = this._exX; z = this._exZ; }
      else {
        // no free spot (hut, rocks): right at the player's heels, if that is land
        const a = this._pYaw + Math.PI + (k & 1 ? -0.6 : 0.6), r = 1.6 + rad + (k >> 1);
        const qx = this._px + Math.sin(a) * r, qz = this._pz + Math.cos(a) * r;
        if (CRT_num(w.getHeight(qx, qz), -99) >= WATER_LEVEL - 0.2) { x = qx; z = qz; }
      }
      if (!(x === x) || !(z === z)) continue;
      const c = this.spawn('wolf', x, z, { tamed: true, mode: 'aggressive', name: 'Geisterwolf', level: lv, transient: true, life, power, yaw: this._pYaw });
      if (!c) continue;
      this._swX[count] = x; this._swZ[count] = z;
      c.slot = this._spiritWolves.length;
      c.state = 'follow'; c.moving = false;
      if (typeof Models !== 'undefined' && typeof Models.spiritLook === 'function') {
        try { c._elemFx = Models.spiritLook(c.model, CRT_SPIRIT_COLOR) || null; } catch (err) { c._elemFx = null; }
        if (c._elemFx && typeof c._elemFx.update !== 'function') c._elemFx = null;
      }
      c._appearT = CRT_APPEAR;
      c.model.group.scale.setScalar(0.01);
      this._spiritWolves.push(c);
      this._playFx(x, c.groundY, z, Math.max(1.2, c.rad * 1.6), CRT_SPIRIT_COLOR, 'summon');
      count++;
    }
    if (count) CRT_sound('spell_wolves', CRT_sv.set(this._px, this._py, this._pz), 1);
    return count;
  }

  // Lets every spirit wolf fade (fx, no message). Returns how many there were.
  dismissSpiritWolves() {
    const sw = this._spiritWolves, n = sw.length;
    for (let i = n - 1; i >= 0; i--) this._queueVanish(sw[i]);
    sw.length = 0;
    return n;
  }

  // A spirit wolf leaves the world: right away, or right after the creature loop while it runs (list is never spliced
  // inside the loop).
  _queueVanish(c) {
    if (!c || !c.transient) return;
    if (this._inUpdate) {
      if (!c._banishQ) this._banishQ.push(c);
      c._banishQ = 3;
      const k = this._spiritWolves.indexOf(c);
      if (k >= 0) this._spiritWolves.splice(k, 1);
      return;
    }
    this._vanishSpirit(c, false);
  }

  // Removal like _removeAt + every reference cleared (_purgeRefs); the model shrinks away with a 'dismiss' effect.
  // No corpse, loot, XP, notification or spirit record.
  _vanishSpirit(c, quiet) {
    const k = this._spiritWolves.indexOf(c);
    if (k >= 0) this._spiritWolves.splice(k, 1);
    const i = this.list.indexOf(c);
    if (i < 0) { c.alive = false; c._banishQ = 0; return; }
    if (c.rider || this.mounted === c) this.dismount();
    this.list.splice(i, 1);
    const ni = this._near.indexOf(c);
    if (ni >= 0) this._near.splice(ni, 1);
    if (c.bar) c.bar.detach();
    c.inv.clear();
    c.inv.owner = null;
    this._purgeRefs(c);
    c.alive = false; c.state = 'dead'; c.rider = false; c._banishQ = 0; c.lifeT = 0;
    c.target = null; c.pack = null; c.forage = null; c.lost = null; c.hitWho = null; c.warnTarget = null; c.burnSrc = null;
    c.speed = 0; c.running = false; c.stompT = 0;
    const g = c.model.group, fx = c._elemFx;
    c._elemFx = null;
    if (quiet || !g.visible) { if (g.parent) g.parent.remove(g); CRT_disposeFx(fx); }
    else this._vanish.push({ g, t: 0, s: g.scale.x > 0 ? g.scale.x : c.scl, fx });
    if (quiet) return;
    if (c.pd < 80) {
      // (no rune column right in front of the lens: spirit wolves heel behind the player, where the camera sits)
      const cam = G.camera, ex = cam ? cam.position.x - c.pos.x : 99, ez = cam ? cam.position.z - c.pos.z : 99;
      if (ex * ex + ez * ez > 12.25) this._playFx(c.pos.x, c.groundY, c.pos.z, Math.max(1.2, c.rad * 1.6), CRT_SPIRIT_COLOR, 'dismiss');
      CRT_sound('dismiss', c.pos, 0.45, 1.15);
    }
  }

  // Wild guards of a rune chest at (x, z): opts { kind: 'wolves' | 'bear', n = 2, level }. Aggressive animals of one
  // own pack (home = the chest, holds its ground like an alpha's) on land 5–9 m around it, idle, field guard = true.
  // Not population, never saved (a knocked-out one is saved like any other sleeping animal). Returns the creatures.
  spawnGuards(x, z, opts) {
    const out = [];
    if (!this._ready) return out;
    const o = opts || CRT_NOOPTS;
    const species = o.kind === 'bear' ? 'bear' : 'wolf', def = CREATURE_DEFS[species];
    if (!def) return out;
    x = clamp(CRT_num(x, this._px), -CRT_BOUND, CRT_BOUND); z = clamp(CRT_num(z, this._pz), -CRT_BOUND, CRT_BOUND);
    const n = clamp(Math.floor(CRT_num(o.n, 2)), 1, 6);
    const lv = CRT_num(o.level, 0) > 0 ? clamp(Math.floor(o.level), 1, CRT_MAX_LEVEL) : 0;
    const w = G.world;
    let pack = null;
    for (let k = 0; k < n; k++) {
      let sx = NaN, sz = NaN;
      for (let t = 0; t < 18; t++) {
        const a = (k / n) * Math.PI * 2 + Math.random() * 1.4 + t * 0.9, r = rand(CRT_GUARD_R[0], CRT_GUARD_R[1]);
        const qx = x + Math.sin(a) * r, qz = z + Math.cos(a) * r;
        if (qx > CRT_BOUND || qx < -CRT_BOUND || qz > CRT_BOUND || qz < -CRT_BOUND) continue;
        const h = CRT_num(w.getHeight(qx, qz), NaN);
        if (!(h >= WATER_LEVEL + 0.2)) continue;
        if (typeof w.isWater === 'function' && w.isWater(qx, qz)) continue;
        if (typeof w.getSlope === 'function' && w.getSlope(qx, qz) > 0.9) continue;
        if (CRT_zone.on && CRT_inSafe(qx, qz)) continue;
        if (typeof w.collide === 'function' && t < 14) {           // (not inside a rock / the runestone)
          CRT_sv.set(qx, h, qz); w.collide(CRT_sv, Math.min(def.radius * 0.6, 1.0));
          if ((CRT_sv.x - qx) * (CRT_sv.x - qx) + (CRT_sv.z - qz) * (CRT_sv.z - qz) > 0.04) continue;
        }
        sx = qx; sz = qz;
        break;
      }
      if (!(sx === sx)) continue;
      if (!pack) { pack = this._newPack(species, x, z); pack.guard = true; pack.sx = x; pack.sz = z; }
      const c = this.spawn(species, sx, sz, { pack, level: lv || undefined, yaw: Math.atan2(sx - x, sz - z) });
      if (!c) continue;
      c.guard = true;
      if (c.pack && c.pack !== pack) c.pack.guard = true;          // (moved out of the safe zone onto own ground)
      c.state = 'idle'; c.sub = ''; c.stateT = rand(1.5, 4);
      out.push(c);
    }
    return out;
  }

  // Once per second: guards of a chest the player left far behind fade away (they are no population).
  _guardTick() {
    const list = this.list;
    for (let i = list.length - 1; i >= 0; i--) {
      const c = list[i];
      if (!c.guard || !c.alive || c.tamed || c.state === 'unconscious' || c.pd < CRT_GUARD_FAR) continue;
      this._leavePack(c);
      this._purgeRefs(c);
      this._removeAt(i);
      c.alive = false; c.state = 'dead';
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // overhead bars
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // v6 (§23.14.8): nameplate priority of c (0 = none; sets c._barPlain). extra: metres beyond the normal range for a plate
  // it already wears (hysteresis). Classes: taming / KO / drugged 6 > hunting the player or his animals 5 > hurt 4 >
  // alpha 3 > tamed 2 > a plain wild, awake animal 4–30 m away 1; within a class the nearer one wins.
  _barScore(c, extra) {
    c._barPlain = false;
    if (!c.alive || c.rider || c._banishQ) return 0;
    const pd = c.pd, tamed = c.tamed, alpha = c.alpha && !tamed, t = c.target;
    let cls = 0;
    if (!tamed && (c.state === 'unconscious' || c.torpor > 0)) cls = 6;
    else if (t === 'player' || (t !== null && t.tamed === true)) cls = 5;
    else if (c.hp < c.maxHp - 0.5) cls = 4;
    else if (alpha) cls = 3;
    else if (tamed) cls = 2;
    if (cls > 0 && pd <= (alpha ? CRT_ALPHA_TAG : CRT_BAR_RANGE) + extra) return cls * 1000 - pd + (c.bar ? 3 : 0);
    if (tamed || c.state === 'unconscious' || pd > CRT_PLATE_R + extra || pd < CRT_PLATE_MIN - (extra > 0 ? 0.5 : 0)) return 0;
    c._barPlain = true;
    return 1000 - pd + (c.bar ? 3 : 0);
  }

  // Every 0.2 s: the CRT_BAR_POOL best candidates (by _barScore) wear the plates; reused arrays, no allocation.
  _assignBars() {
    const bars = this._bars, near = this._near, cand = this._barCand;
    cand.length = 0;
    for (let i = 0; i < near.length; i++) {
      const c = near[i], sc = this._barScore(c, c.bar ? 2 : 0);
      c._barScore = sc;
      if (sc > 0) cand.push(c);
    }
    if (cand.length > 1) cand.sort(CRT_barSort);
    const n = Math.min(cand.length, bars.length), stamp = ++this._barStamp;
    for (let i = 0; i < n; i++) cand[i]._barStamp = stamp;
    for (let i = 0; i < bars.length; i++) {
      const b = bars[i];
      if (b.owner && b.owner._barStamp !== stamp) b.detach();
    }
    for (let i = 0; i < n; i++) {
      const c = cand[i];
      if (!c.bar) {
        for (let k = 0; k < bars.length; k++) if (!bars[k].owner) { bars[k].attach(c); break; }
      }
      if (c.bar) c.bar.plain = c._barPlain;
    }
    cand.length = 0;
  }

  _updateBars(dt) {
    this._barT -= dt;
    if (this._barT <= 0) { this._barT = 0.2; this._assignBars(); }
    const bars = this._bars, cam = G.camera;
    for (let i = 0; i < bars.length; i++) {
      const b = bars[i], c = b.owner;
      if (!c) continue;
      if (!c.alive) { b.detach(); continue; }
      const lying = c.state === 'unconscious';
      // (final fix: a biped's raised arms — the troll's overhead smash — reach far above its height: its plate sits higher)
      const want = lying ? c.rad * 1.9 + 0.5 : c.hgt * (c.def.biped ? 1.3 : 1) + 0.35 + (c.saddled && c.species === 'mammoth' ? 1.5 : 0) + (c.alpha ? c.hgt * 0.12 : 0);
      c.barH = damp(c.barH, want, 5, dt);
      b.sprite.position.set(c.pos.x, c.pos.y + c.barH, c.pos.z);
      // constant apparent size between ~4.4 m and CRT_BAR_KMAX·11 m from the camera (final fix: was 11 m — the 30 m plain
      // plates of v6 were 6 px text beyond 15 m), world-sized (shrinking) only beyond that
      let k = 1;
      if (cam) {
        const cx = cam.position.x - c.pos.x, cy = cam.position.y - (c.pos.y + c.barH), cz = cam.position.z - c.pos.z;
        k = clamp(Math.sqrt(cx * cx + cy * cy + cz * cz) / 11, 0.4, CRT_BAR_KMAX);
      }
      if (k - b.k > 0.01 || b.k - k > 0.01) { b.k = k; b.sprite.scale.set(b.base * CRT_BAR_ASPECT * k, b.base * 0.5 * k, 1); }
      // (v6: a plain plate fades out between 26 and 30 m)
      const op = b.plain ? clamp((CRT_PLATE_R - c.pd) / (CRT_PLATE_R - CRT_PLATE_FADE), 0, 1) : clamp((b.range + 1.5 - c.pd) / 5, 0, 1);
      if (b.mat.opacity !== op) b.mat.opacity = op;
      b.refresh();
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // save / load
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  _saveCreature(c) {
    const r2 = (v) => Math.round(v * 100) / 100;
    return {
      id: c.id, species: c.species, x: r2(c.pos.x), z: r2(c.pos.z), yaw: r2(c.yaw),
      hp: r2(c.hp), stamina: r2(c.stamina), level: c.level, xp: r2(c.xp),
      name: c.name, mode: c.mode, saddled: c.saddled, ax: r2(c.ax), az: r2(c.az),
      torpor: r2(c.torpor), tameProgress: r2(c.tameProgress), tameEff: r2(c.tameEff),
      elem: c.elem || null,                                   // v4: elemental form (null = none)
      stance: c.stance, armor: c.armor || null,               // v6: companion behaviour, mount armour (barding id)
      inv: c.inv.serialize()
    };
  }

  // Tamed creatures are saved completely; of the wild ones only animals that are currently being tamed (unconscious)
  // and alpha beasts (v2: they and the rumour that points to one survive a reload — the rest of the wild is regenerated).
  serialize() {
    const tamed = [], ko = [], alphas = [];
    for (let i = 0; i < this.list.length; i++) {
      const c = this.list[i];
      if (!c.alive || c.transient) continue;                  // (v5: spirit wolves are never saved)
      if (c.tamed) tamed.push(this._saveCreature(c));
      else if (c.alpha) {
        const e = this._saveCreature(c);
        e.alpha = true;
        e.told = c.told;
        if (c.pack) { e.hx = Math.round(this._homeX(c) * 100) / 100; e.hz = Math.round(this._homeZ(c) * 100) / 100; }
        alphas.push(e);
      } else if (c.state === 'unconscious') ko.push(this._saveCreature(c));
    }
    // v4: bound elementals resting in the spirit realm (record + elem + rest + maxHp; copies)
    const spirits = [];
    for (let i = 0; i < this._spirits.length; i++) {
      const r = this._spirits[i], e = Object.assign({}, r);
      e.hp = Math.round(CRT_num(r._loadHp > 0 ? r._loadHp : r.hp, 1) * 100) / 100;   // (raw saved hp until the talents arrive)
      delete e._loadHp;
      e.rest = Math.round(CRT_num(r.rest, 0) * 10) / 10;
      e.inv = Array.isArray(r.inv) ? r.inv.map((s) => (s && typeof s === 'object' ? (Array.isArray(s) ? [s[0], s[1]] : CRT_slot(s)) : null)) : [];
      spirits.push(e);
    }
    const out = { v: 1, nextId: this._nextId, tamed, ko, alphas, spirits };
    const rc = this.rumorTarget();
    if (rc) out.rumor = { id: rc.id, left: Math.round(this._rumorT * 10) / 10 };
    return out;
  }

  _clear() {
    const m = this.mounted;
    if (m) {
      m.rider = false;
      this.mounted = null;
      const P = G.player;
      if (P && P.mount === m && typeof P.setMount === 'function') { try { P.setMount(null); } catch (err) { console.error('[Creatures] dismount on load failed:', err); } }
    }
    for (let i = 0; i < this._bars.length; i++) this._bars[i].detach();
    for (let i = this.list.length - 1; i >= 0; i--) {
      const c = this.list[i];
      this.group.remove(c.model.group);
      c.inv.owner = null; c.target = null; c.pack = null; c.forage = null; c.bar = null; c.hitWho = null; c.lost = null;
      if (c.transient) { CRT_disposeFx(c._elemFx); c._elemFx = null; c.alive = false; c._banishQ = 0; }
    }
    this.list.length = 0;
    this._spiritWolves.length = 0;                            // v5: spirit wolves are never restored
    this._tamed.length = 0;
    this._packs.length = 0;
    this._near.length = 0;
    this._pTarget = null; this._pTargetT = 0; this._pMount = null;
    this._rumorC = null; this._rumorT = 0;
    this._interC = null; this._lblC = null; this._gapFor = null;
    this._nextId = 1;
    this._ringT = 0;
    if (this._ring) this._ring.visible = false;
    for (let i = 0; i < this._puffs.length; i++) { this._puffs[i].on = false; this._puffs[i].mesh.visible = false; }
    // v4: spirit realm, summon state, models still shrinking away
    this._spirits.length = 0;
    this._summonCd = 0;
    this._banishQ.length = 0;
    for (let i = 0; i < this._vanish.length; i++) { const v = this._vanish[i], g = v.g; if (g.parent) g.parent.remove(g); CRT_disposeFx(v.fx); }
    this._vanish.length = 0;
    this._sndQ = ''; this._sndQT = 0;
  }

  // alpha = true: a wild alpha beast (awake, on its own ground); otherwise tamed, or wild and unconscious.
  _restore(e, tamed, alpha = false) {
    if (!e || typeof e !== 'object' || !CREATURE_DEFS[e.species]) return null;
    let id = CRT_num(e.id, 0);
    if (!(id > 0) || this.find(id)) id = 0;
    const c = this.spawn(e.species, CRT_num(e.x, this._px), CRT_num(e.z, this._pz), {
      id, tamed, alpha, level: CRT_num(e.level, 1), yaw: CRT_num(e.yaw, 0), name: e.name, mode: e.mode, saddled: !!e.saddled,
      stance: e.stance, armor: typeof e.armor === 'string' ? e.armor : null      // v6 (spawn validates both; legacy mode 'aggressive')
    });
    if (!c) return null;
    // v4: a tamed record may carry an elemental form (before hp: the form changes the maximum)
    if (tamed && typeof e.elem === 'string' && e.elem && typeof ELEMENTALS !== 'undefined') {
      const F = ELEMENTALS[c.species];
      if (F && F.id === e.elem) c.setElem(F.id, false);
    }
    c.hp = clamp(CRT_num(e.hp, c.maxHp), 1, c.maxHp);
    if (c.elem) c._loadHp = Math.max(0, CRT_num(e.hp, 0));       // v5: re-applied when the talents arrive (_refreshSoul, 'load')
    c.stamina = clamp(CRT_num(e.stamina, c.maxStamina), 0, c.maxStamina);
    c.xp = Math.max(0, CRT_num(e.xp, 0));
    c.ax = CRT_num(e.ax, c.pos.x); c.az = CRT_num(e.az, c.pos.z);
    if (Array.isArray(e.inv)) c.inv.deserialize(e.inv);
    if (alpha) {
      c.told = !!e.told;
      const hx = CRT_num(e.hx, c.pos.x), hz = CRT_num(e.hz, c.pos.z), pack = c.pack;
      if (pack && Math.hypot(hx - c.pos.x, hz - c.pos.z) < 200 && !CRT_safeNear(hx, hz, 6)) { pack.hx = hx; pack.hz = hz; pack.sx = hx; pack.sz = hz; c.ox = 0; c.oz = 0; }
    } else if (!tamed) {
      c.state = 'unconscious';
      c.torpor = clamp(CRT_num(e.torpor, c.def.torporMax * 0.5), 1, c.def.torporMax);
      c.tameProgress = clamp(CRT_num(e.tameProgress, 0), 0, 0.99);
      c.tameEff = clamp(CRT_num(e.tameEff, 1), 0.3, 1);
      for (let k = 0; k < 40; k++) c.model.update(0.1, this._animState(c));      // already lying when the game resumes
    }
    return c;
  }

  deserialize(d) {
    if (!this._ready) return;
    this._clear();
    CRT_zoneSetup();
    this._cachePlayer();
    if (d && typeof d === 'object') {
      const nid = CRT_num(d.nextId, 1);
      if (nid > this._nextId) this._nextId = Math.floor(nid);
      if (Array.isArray(d.tamed)) for (let i = 0; i < d.tamed.length; i++) this._restore(d.tamed[i], true);
      // v4: at most one elemental walks the world — any further one (an edited save) rests in the spirit realm
      let live = null;
      for (let i = this._tamed.length - 1; i >= 0; i--) {
        const c = this._tamed[i];
        if (!c.elem) continue;
        if (!live) { live = c; continue; }
        this._dismiss(c, false, true);
      }
      if (Array.isArray(d.spirits)) for (let i = 0; i < d.spirits.length; i++) this._restoreSpirit(d.spirits[i]);
      if (Array.isArray(d.ko)) for (let i = 0; i < d.ko.length; i++) this._restore(d.ko[i], false);
      if (Array.isArray(d.alphas)) for (let i = 0; i < d.alphas.length; i++) this._restore(d.alphas[i], false, true);
      const r = d.rumor;
      if (r && typeof r === 'object') {
        const c = this.find(CRT_num(r.id, 0)), left = CRT_num(r.left, 0);
        if (c && c.alpha && c.alive && left > 0) { this._rumorC = c; this._rumorT = left; }
      }
    }
    this._populate();
    G.events.emit('creaturesChanged');
    G.events.emit('elementalsChanged');
    G.events.emit('mountChanged', null);
  }

  // A dropped duplicate spirit's pack (save format [[id, n] | {id, count}]) → the live animal's pack or the kept
  // spirit record of the same id; currency goes to the wallet. What does not fit is lost (tampered saves only).
  _mergeSpiritPack(id, inv) {
    if (!Array.isArray(inv) || !inv.length) return;
    const live = this.find(id), si = live ? -1 : this._spiritIndex(id);
    const rec = si >= 0 ? this._spirits[si] : null;
    if (!live && !rec) return;
    const cr = G.craft;
    for (let i = 0; i < inv.length && i < 64; i++) {
      const e = inv[i];
      if (!e || typeof e !== 'object') continue;
      const iid = Array.isArray(e) ? e[0] : e.id, n = Math.floor(CRT_num(Array.isArray(e) ? e[1] : e.count, 0));
      const def = typeof iid === 'string' ? ITEMS[iid] : null;
      if (!def || !(n > 0)) continue;
      if (def.type === 'currency') { if (cr && typeof cr.addCurrency === 'function') cr.addCurrency(iid, n); continue; }
      // final fix (§23.3): an object entry keeps its instance data (+N, gem) — CRT_slot / CRT_invAdd, never a plain copy
      const sl = Array.isArray(e) ? null : CRT_slot(e, n);
      if (live && live.inv && typeof live.inv.add === 'function') { if (sl) CRT_invAdd(live.inv, sl); else live.inv.add(iid, n); }
      else if (rec) { if (!Array.isArray(rec.inv)) rec.inv = []; rec.inv.push(sl || [iid, n]); }
    }
  }

  // v4: one spirit record from a save → _spirits (normalized). Skipped: unknown species / form, and an id that
  // already lives in the world or in the realm (the same animal twice: its pack must exist in exactly one place).
  _restoreSpirit(r) {
    if (!r || typeof r !== 'object' || typeof ELEMENTALS === 'undefined') return null;
    const def = CREATURE_DEFS[r.species], F = def ? ELEMENTALS[r.species] : null;
    if (!def || !F || F.id !== r.elem) return null;
    let id = Math.floor(CRT_num(r.id, 0));
    if (id > 0 && (this.find(id) || this._spiritIndex(id) >= 0)) {
      // the same animal twice (edited / imported file): keep the first, but its pack contents are not thrown away
      this._mergeSpiritPack(id, r.inv);
      return null;
    }
    if (!(id > 0)) id = this._nextId;
    if (id >= this._nextId) this._nextId = id + 1;
    const level = clamp(Math.floor(CRT_num(r.level, 1)), 1, CRT_MAX_LEVEL);
    const maxHp = Math.max(1, Math.round(def.hp * (1 + 0.06 * (level - 1)) * CRT_num(F.hpMult, 1) * CRT_magicMult('elemHpMult')));   // (= setLevel, v5 Seelenstärke)
    // v6 (§23.14.9): stance + armour travel with the record; legacy mode 'aggressive' → follow + stance aggressive
    let stance = CRT_stanceOk(r.stance) ? r.stance : null;
    if (r.mode === 'aggressive' && !stance) stance = 'aggressive';
    const rec = {
      id, species: def.id, x: CRT_num(r.x, 0), z: CRT_num(r.z, 0), yaw: CRT_num(r.yaw, 0),
      hp: clamp(CRT_num(r.hp, maxHp), 1, maxHp), stamina: Math.max(0, CRT_num(r.stamina, def.stamina)), level, xp: Math.max(0, CRT_num(r.xp, 0)),
      name: this._cleanName(r.name), mode: CRT_MODES.indexOf(r.mode) >= 0 ? r.mode : 'follow', saddled: !!r.saddled,
      stance: stance || 'neutral', armor: this._armorOk(def.id, r.armor) ? r.armor : null,
      ax: CRT_num(r.ax, 0), az: CRT_num(r.az, 0), torpor: 0, tameProgress: 1, tameEff: 1,
      elem: F.id, inv: Array.isArray(r.inv) ? r.inv : [], maxHp, rest: clamp(CRT_num(r.rest, 0), 0, CRT_BANISH_REST * 10),
      _loadHp: Math.max(0, CRT_num(r.hp, 0))       // final fix: re-clamped by _refreshSoul once 65-magic restored the talents
    };
    this._spirits.push(rec);
    return rec;
  }
}
