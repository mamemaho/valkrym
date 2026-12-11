// VALKRYM — 99-loop.js
// SaveSystem (localStorage persistence + autosave), GameLoop (renderer / scene / camera, system init, the frame loop),
// the G.debug test helpers and the bootstrap that constructs every system and starts the game.
// TAG for private top-level helpers: LOOP_

// ─────────────────────────────────────────────────────────────────────────────────────────────
// constants
// ─────────────────────────────────────────────────────────────────────────────────────────────
const LOOP_MAX_DT = 0.05;                 // every update(dt) gets at most this (contract §0.7)
const LOOP_MAX_SUBSTEPS = 4;              // simulation steps per rendered frame when the frame rate is low
const LOOP_AUTOSAVE_S = 60;               // autosave interval (seconds of running game)
const LOOP_MAX_PIXEL_RATIO = 1.75;
const LOOP_EXPOSURE = 0.96;               // ACES exposure: a touch under 1 → heavy, overcast Nordic light
const LOOP_FOV = 62, LOOP_NEAR = 0.25, LOOP_FAR = 950;

// init order (contract §3) with the line shown on the start screen while the system is being built
const LOOP_INIT_STEPS = [
  ['world', 'Die Nornen heben die Insel aus dem Nebel …'],
  ['craft', 'Die Runen des Handwerks werden geritzt …'],
  ['player', 'Ein Wikinger erwacht am Strand …'],
  ['creatures', 'Wölfe, Bären und Mammuts ziehen ins Land …'],
  ['boats', 'Die Karven werden kalfatert …'],
  ['combat', 'Klingen und Pfeilspitzen werden geschärft …'],
  ['magic', 'Die Runen der Magie erwachen …'],                       // v5 (§22.18)
  ['building', 'Balken und Planken werden behauen …'],
  ['minimap', 'Die Karte wird auf Pergament gezeichnet …'],
  ['ui', 'Das Langhaus wird eingerichtet …'],
  ['audio', 'Die Hörner werden gestimmt …']
];
const LOOP_INIT_LABEL = {
  renderer: 'Grafik', scene: 'Szene', world: 'Welt', craft: 'Handwerk', player: 'Spieler', creatures: 'Kreaturen', boats: 'Boote',
  combat: 'Kampf', magic: 'Runenmagie', building: 'Bauen', minimap: 'Karte', ui: 'Oberfläche', audio: 'Ton', loop: 'Spielschleife',
  systems: 'Systeme'
};
// v5: systems a build may lack (a missing class / a failing constructor or init() is logged and skipped instead of
// stopping the start — every other module guards `G.magic` before using it).
const LOOP_OPTIONAL = { magic: true };

// Frame order (contract §3 + §19.10). `craft` runs right after the player: its update() only ticks the buff timers and
// re-checks the quests (v2 economy), so everything behind it — combat, UI, minimap — reads fresh values in the same step.
// A system without an update() method is simply left out of the list (see init()).
// v5 (§22.18): `magic` right after combat (spells read the fresh creature / combat state; UI and minimap see the result).
const LOOP_FRAME_ORDER = ['player', 'craft', 'creatures', 'boats', 'combat', 'magic', 'building', 'world', 'audio', 'ui', 'minimap'];

// save sections; 'inv' is the player inventory G.inv, everything else is G[key]
// v4 (§21.13): 'minimap' (fog of war) at the end; v5 (§22.18): 'magic' (talents, ranks, bar, staff) after it
const LOOP_SAVE_KEYS = ['player', 'inv', 'craft', 'world', 'creatures', 'building', 'boats', 'audio', 'minimap', 'magic'];
// Restore order: settings and world first, then the character sheet and bag, then everything the player stands on or
// sits in (floors, hulls), then the player himself and finally the animals (the wild repopulates around his new position).
// v2 wallet: `craft` MUST stay in front of every Inventory holder (inv, building = chests, creatures = packs).
// craft.deserialize() sets the purse to the saved amount; a currency stack that an inventory still carries (a save
// written without a wallet) is paid in on top by Inventory.deserialize (§19.2). The other way round the purse would be
// overwritten after the sweep and that money would be lost.
// v4: the fog of war ('minimap') comes after the player: its deserialize reveals a disc around the RESTORED player position.
// v5: 'magic' runs last — its consistency check needs the restored craft level (talent points), and the player / the
// creatures it touches (mana cap, spirit wolves, Seelenstärke) already exist.
const LOOP_LOAD_ORDER = ['audio', 'world', 'craft', 'inv', 'building', 'boats', 'player', 'creatures', 'minimap', 'magic'];

const LOOP_SILENT = { silent: true };

// v4 (§21.2): save slots. Fallbacks only matter for a build whose core has no SaveFormat (yet).
const LOOP_SLOT_KEYS = ['valkrym_slot_1', 'valkrym_slot_2', 'valkrym_slot_3'];
const LOOP_SETTINGS_KEY = 'valkrym_settings_v1';
// v4 fix round: the autosave as it was right before a load / import / new saga replaced it (one level of undo;
// offered in the pause slots view as „Stand vor dem letzten Laden“). Never inside a save, never exported.
const LOOP_PREV_KEY = 'valkrym_save_prev';
const LOOP_SENS_MIN = 0.3, LOOP_SENS_MAX = 2.5;

// ─────────────────────────────────────────────────────────────────────────────────────────────
// small helpers
// ─────────────────────────────────────────────────────────────────────────────────────────────
function LOOP_now() {
  return typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now();
}

function LOOP_num(v, def) {
  return typeof v === 'number' && v === v && v !== Infinity && v !== -Infinity ? v : def;
}

function LOOP_notify(text, kind) {
  const ui = G.ui;
  if (!ui || typeof ui.notify !== 'function') return;
  try { ui.notify(text, kind || 'info'); }
  catch (err) { console.error('[Loop] notify failed:', err); }
}

function LOOP_sound(name, volume) {
  const a = G.audio;
  if (!a || typeof a.play !== 'function') return;
  try { a.play(name, { volume: volume === undefined ? 1 : volume }); }
  catch (err) { /* sound is never essential */ }
}

// Line under the start buttons (also the place where a failed start is explained).
function LOOP_status(text, isError) {
  if (typeof document === 'undefined') return;
  const el = document.getElementById('start-status');
  if (!el) return;
  el.textContent = text;
  if (isError) {
    el.style.color = '#ff8f6b';
    el.style.fontStyle = 'normal';
    el.style.animation = 'none';
    el.style.maxWidth = '46em';
  }
}

// Resolves after the browser had a chance to paint (so the status line really changes between the heavy init steps),
// at the latest after maxMs. Never hangs in a hidden tab, where requestAnimationFrame does not fire.
function LOOP_nextPaint(maxMs = 70) {
  return new Promise((resolve) => {
    let done = false;
    const fin = () => { if (!done) { done = true; resolve(); } };
    const visible = typeof document !== 'undefined' && !document.hidden;
    if (visible && typeof requestAnimationFrame === 'function') requestAnimationFrame(() => setTimeout(fin, 0));
    setTimeout(fin, visible ? maxMs : Math.min(maxMs, 40));
  });
}

function LOOP_storage() {
  try { return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null; }
  catch (err) { return null; }
}

function LOOP_system(key) { return key === 'inv' ? G.inv : G[key]; }

// ── v4 – save slots / files / settings (contract §21.2) ──────────────────────────────────────
function LOOP_hasFormat() { return typeof SaveFormat !== 'undefined' && SaveFormat && typeof SaveFormat === 'object'; }

// A slot index (number or numeric string, e.g. a data-slot attribute) in min..3, or -1.
function LOOP_slotIndex(i, min) {
  if (i === undefined || i === null || i === '') return -1;
  const n = +i;
  const max = LOOP_hasFormat() && SaveFormat.SLOTS > 0 ? SaveFormat.SLOTS : LOOP_SLOT_KEYS.length;
  return n === Math.floor(n) && n >= min && n <= max ? n : -1;
}

// Storage key of slot i (0 = the autosave SAVE_KEY, 1..3 = manual slots), or null.
function LOOP_slotKey(i) {
  if (LOOP_hasFormat() && typeof SaveFormat.slotKey === 'function') {
    try { return SaveFormat.slotKey(i) || null; } catch (err) { return null; }
  }
  if (i === 0) return SAVE_KEY;
  return i >= 1 && i <= LOOP_SLOT_KEYS.length ? LOOP_SLOT_KEYS[i - 1] : null;
}

function LOOP_settingsKey() {
  return LOOP_hasFormat() && typeof SaveFormat.SETTINGS_KEY === 'string' ? SaveFormat.SETTINGS_KEY : LOOP_SETTINGS_KEY;
}

function LOOP_getItem(key) {
  if (!key) return null;
  try { const ls = LOOP_storage(); return ls ? ls.getItem(key) : null; }
  catch (err) { return null; }
}

// true when the browser storage took the value
function LOOP_setItem(key, value) {
  if (!key) return false;
  try { const ls = LOOP_storage(); if (!ls) return false; ls.setItem(key, value); return true; }
  catch (err) { return false; }
}

// The lenient storage check (pre-v4 _read): a plain object carrying at least one of the big sections.
function LOOP_parseStored(raw) {
  if (typeof raw !== 'string' || raw.length < 2) return null;
  let data = null;
  try { data = JSON.parse(raw); }
  catch (err) { return null; }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  if (data.player === undefined && data.inv === undefined && data.craft === undefined && data.world === undefined) return null;
  return data;
}

// Strict check of a stored save (SaveFormat.validate, as for a file import) → '' when fine, else the German reason.
// Without SaveFormat (older core) everything the lenient check accepted passes.
function LOOP_strictReason(data) {
  if (!data) return 'Die Datei enthält keinen VALKRYM-Spielstand.';
  if (!LOOP_hasFormat() || typeof SaveFormat.validate !== 'function') return '';
  let r = null;
  try { r = SaveFormat.validate(data); } catch (err) { r = null; }
  return r && r.ok ? '' : String((r && r.reason) || 'Der Spielstand ist beschädigt.');
}

// Display name of a slot in notifications: 'Slot 2'
function LOOP_slotName(i) { return 'Slot ' + i; }

// ── v2 – Kattegat-Außenposten (contract §19) ─────────────────────────────────────────────────
// Everything here tolerates a build in which the village / the wallet does not exist (yet): no village → null.
const LOOP_QUEST_CATS = ['hunt', 'gather', 'tame'];                       // quest slots 0..2 (§19.8)
const LOOP_COMPASS = ['nördlich', 'nordöstlich', 'östlich', 'südöstlich', 'südlich', 'südwestlich', 'westlich', 'nordwestlich'];
const LOOP_NPC_DIST = 1.8;                                                // G.debug.village: metres in front of an NPC
const LOOP_NPC_TRY = [0, 0.7854, -0.7854, 1.5708, -1.5708, 2.3562, -2.3562, 3.1416];   // front first, then around him
const LOOP_PIER_TRY = [0.5, 0.62, 0.38, 0.75, 0.25, 0.88];               // fractions along the deck (inner → outer end)
const LOOP_SPOT = { x: 0, z: 0, tx: 0, tz: 0 };
const LOOP_BLOCK_V = new THREE.Vector3();                               // scratch of LOOP_blocked                           // result of LOOP_villageSpot: stand at, look at

function LOOP_fin(v) { return typeof v === 'number' && v === v && v !== Infinity && v !== -Infinity; }

// A thing with a usable ground position ({ x, z }) or null.
function LOOP_point(p) { return p && typeof p === 'object' && LOOP_fin(p.x) && LOOP_fin(p.z) ? p : null; }

// G.world.village (§19.6) or null.
function LOOP_village() {
  const w = G.world;
  return w ? LOOP_point(w.village) : null;
}

// Walkable height at (x, z) — terrain, pier deck, ship deck — or NaN.
function LOOP_groundY(x, z) {
  const w = G.world;
  if (!w || typeof w.getHeight !== 'function') return NaN;
  const h = w.getHeight(x, z);
  return LOOP_fin(h) ? h : NaN;
}

// "westlich", "nordöstlich" … for an offset in world space (north = −Z, east = +X).
function LOOP_compass(dx, dz) {
  const k = Math.round(Math.atan2(dx, -dz) / (Math.PI / 4));
  return LOOP_COMPASS[((k % 8) + 8) % 8];
}

// Hint filter: true (= drop the line) when this build has no village or the viking already stands in / right at it.
function LOOP_villageKnown() {
  const v = LOOP_village();
  if (!v) return true;
  const p = G.player, w = G.world;
  if (!p || !p.pos) return false;
  if (typeof w.inSafeZone === 'function' && w.inSafeZone(p.pos.x, p.pos.z)) return true;
  const dx = v.x - p.pos.x, dz = v.z - p.pos.z, r = LOOP_num(v.radius, 32) + 20;
  return dx * dx + dz * dz < r * r;
}

// Hint text with the live direction from where the viking stands right now (built when the line is shown).
function LOOP_villageWay(lead) {
  const v = LOOP_village(), p = G.player;
  if (!v || !p || !p.pos) return lead + ' wartet auf dich – folge dem goldenen Symbol auf der Karte';
  return lead + ' liegt ' + LOOP_compass(v.x - p.pos.x, v.z - p.pos.z) + ' von dir – folge dem goldenen Symbol auf der Karte';
}
function LOOP_villageWayShort() { return LOOP_villageWay('Kattegat'); }
function LOOP_villageWayFull() { return LOOP_villageWay('Der Kattegat-Außenposten'); }

// Where G.debug.village(spot) puts the player: fills LOOP_SPOT (stand position + point to face) or returns null for an
// unknown spot / missing data. Pure geometry on G.world.village plus getHeight() for "same floor" checks.
// v6: `npcDist` (optional) = metres in front of an NPC (default LOOP_NPC_DIST; G.debug.smith uses 2.0).
function LOOP_villageSpot(v, spot, index, npcDist) {
  const o = LOOP_SPOT;
  const gates = Array.isArray(v.gates) ? v.gates : null;
  const stone = LOOP_point(v.questStone);
  // unit vector from the square towards the land gate — the trodden path, nothing stands on it (south without a gate)
  let gx = 0, gz = 1;
  const g0 = gates ? LOOP_point(gates[0]) : null;
  if (g0) {
    const from = stone || v, dx = g0.x - from.x, dz = g0.z - from.z, d = Math.sqrt(dx * dx + dz * dz);
    if (d > 0.5) { gx = dx / d; gz = dz / d; }
  }

  if (spot === 'square') {
    // the quest stone stands in the middle of the square: stand on the path a few steps in front of it
    if (stone && Math.abs(stone.x - v.x) < 5 && Math.abs(stone.z - v.z) < 5) {
      o.x = stone.x + gx * 6; o.z = stone.z + gz * 6; o.tx = stone.x; o.tz = stone.z;
    } else {
      o.x = v.x; o.z = v.z;
      o.tx = stone ? stone.x : v.x - gx; o.tz = stone ? stone.z : v.z - gz;
    }
    return o;
  }

  if (spot === 'stone') {
    if (!stone) return null;
    o.x = stone.x + gx * 2.6; o.z = stone.z + gz * 2.6; o.tx = stone.x; o.tz = stone.z;
    return o;
  }

  if (spot === 'gate') {
    // just outside the opening, looking through it into the village
    const n = gates ? gates.length : 0;
    const g = n ? LOOP_point(gates[clamp(Math.floor(LOOP_num(+index, 0)), 0, n - 1)]) : null;
    if (!g) return null;
    let dx = g.x - v.x, dz = g.z - v.z;
    const d = Math.sqrt(dx * dx + dz * dz);
    if (d > 0.5) { dx /= d; dz /= d; } else { dx = 0; dz = 1; }
    o.x = g.x + dx * 3.5; o.z = g.z + dz * 3.5; o.tx = v.x; o.tz = v.z;
    return o;
  }

  if (spot === 'pier') {
    const r = Array.isArray(v.pier) ? v.pier[0] : v.pier;
    if (!r || !LOOP_fin(r.x0) || !LOOP_fin(r.x1) || !LOOP_fin(r.z0) || !LOOP_fin(r.z1)) return null;
    const cx = (r.x0 + r.x1) * 0.5, cz = (r.z0 + r.z1) * 0.5;
    // inner end (towards the village) → outer end (pier head), along the long side of the rectangle
    let ax = cx, az = cz, bx = cx, bz = cz;
    if (Math.abs(r.z1 - r.z0) >= Math.abs(r.x1 - r.x0)) {
      const far = Math.abs(r.z0 - v.z) > Math.abs(r.z1 - v.z) ? r.z0 : r.z1;
      bz = far; az = r.z0 + r.z1 - far;
    } else {
      const far = Math.abs(r.x0 - v.x) > Math.abs(r.x1 - v.x) ? r.x0 : r.x1;
      bx = far; ax = r.x0 + r.x1 - far;
    }
    // the middle of the deck; if the planks are not there (a gap, a stair), the nearest stretch that carries
    const deck = LOOP_num(r.deck, NaN);
    o.x = cx; o.z = cz;
    for (let i = 0; i < LOOP_PIER_TRY.length; i++) {
      const f = LOOP_PIER_TRY[i], x = ax + (bx - ax) * f, z = az + (bz - az) * f;
      if (deck === deck && LOOP_groundY(x, z) < deck - 0.4) continue;
      o.x = x; o.z = z;
      break;
    }
    o.tx = bx; o.tz = bz;
    return o;
  }

  // an NPC by id ('smith' | 'stable' | 'inn' | 'captain'): LOOP_NPC_DIST in front of him, on the floor he stands on
  // (the captain waits at the pier head — a step to the wrong side would be a jump into the fjord)
  const npcs = Array.isArray(v.npcs) ? v.npcs : null;
  let npc = null;
  for (let i = 0; npcs && i < npcs.length; i++) {
    if (npcs[i] && npcs[i].id === spot && LOOP_point(npcs[i])) { npc = npcs[i]; break; }
  }
  if (!npc) return null;
  const yaw = LOOP_num(npc.yaw, 0);
  const nd = LOOP_fin(npcDist) && npcDist > 0.3 ? npcDist : LOOP_NPC_DIST;
  const floor = LOOP_fin(npc.y) ? npc.y : LOOP_groundY(npc.x, npc.z);
  o.x = npc.x + Math.sin(yaw) * nd;
  o.z = npc.z + Math.cos(yaw) * nd;
  for (let i = 0; i < LOOP_NPC_TRY.length; i++) {
    const a = yaw + LOOP_NPC_TRY[i];
    const x = npc.x + Math.sin(a) * nd, z = npc.z + Math.cos(a) * nd;
    const h = LOOP_groundY(x, z);
    if (h === h && floor === floor && Math.abs(h - floor) > 0.7) continue;
    if (LOOP_blocked(x, h === h ? h : floor, z)) continue;          // a hearth, table or rail stands there
    o.x = x; o.z = z;
    break;
  }
  o.tx = npc.x; o.tz = npc.z;
  return o;
}

// true when a player standing at (x, z) would be pushed away by world solids or built pieces (scratch vector, no allocation)
function LOOP_blocked(x, y, z) {
  const v = LOOP_BLOCK_V;
  v.set(x, y, z);
  const w = G.world, b = G.building;
  if (w && typeof w.collide === 'function') w.collide(v, 0.4);
  if (b && typeof b.collide === 'function') b.collide(v, 0.4);
  const dx = v.x - x, dz = v.z - z;
  return dx * dx + dz * dz > 0.01;
}

// v5 (§22.18): teleports `dist` m in front of a placed thing ({ x, z, yaw }; front = (sin yaw, cos yaw)) and turns the
// player + camera to face it. Returns the new position or null.
function LOOP_tpFront(o, dist) {
  const p = G.player, d = G.debug;
  if (!LOOP_point(o) || !p || !p.pos || !d) return null;
  const yaw = LOOP_num(o.yaw, 0);
  const at = d.tp(o.x + Math.sin(yaw) * dist, o.z + Math.cos(yaw) * dist);
  const dx = o.x - p.pos.x, dz = o.z - p.pos.z;
  if (dx * dx + dz * dz > 1e-6) { const f = Math.atan2(dx, dz); p.yaw = f; p.camYaw = f; }
  return at;
}

// v5: G.debug.spellTarget – directions tried around the camera forward (radians, in this order) for a dry, free spot
const LOOP_TARGET_TRY = [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.4, -1.4, 1.9, -1.9, 2.5, -2.5, 3.1416];

// ── v6 – equipment, mining, beasts, loot bags (contract §23.20) ─────────────────────────────
const LOOP_ORE_GAP = 0.9;                  // G.debug.ore: metres between the vein's surface and the viking (pick reach ≥ 1.4)
const LOOP_SMITH_DIST = 2.0;               // G.debug.smith: metres in front of Brokk (nearSmith ≤ 6 m, his [E] prompt reaches)
const LOOP_BAG_FRONT = 1.2;                // G.debug.bag: metres in front of the viking (bag [E] reach 1.8 m)
const LOOP_BEAST_KEYS = ['level', 'alpha', 'yaw', 'name'];               // spawn options G.debug.beast passes through (never tamed)

// true when the v6 core table GEAR (with the helper `fn`) is there
function LOOP_gear(fn) { return typeof GEAR !== 'undefined' && !!GEAR && typeof GEAR === 'object' && (!fn || typeof GEAR[fn] === 'function'); }

// A known creature species (CREATURE_DEFS) — the creature system warns about unknown ones, the debug helpers return null.
function LOOP_species(sp) { return typeof CREATURE_DEFS !== 'undefined' && !!CREATURE_DEFS && typeof sp === 'string' && !!CREATURE_DEFS[sp]; }

// Node type of an ore name: 'ore_silver' | 'silver' (→ 'ore_silver') | 'iron' | 'rock'. Unknown → the string itself.
function LOOP_oreType(type) {
  const t = String(type === undefined || type === null ? 'ore_copper' : type);
  if (typeof ORES !== 'undefined' && ORES && typeof ORES === 'object' && !ORES[t] && ORES['ore_' + t]) return 'ore_' + t;
  return t;
}

// Debug bag contents → slot objects: [{ id, count, up?, gem? } | [id, count] | id, …] or one of them. Unknown ids are dropped.
function LOOP_bagItems(items) {
  if (items === undefined || items === null) items = [{ id: 'stone', count: 5 }];
  if (!Array.isArray(items) || (items.length === 2 && typeof items[0] === 'string' && typeof items[1] === 'number')) items = [items];
  const out = [];
  for (let i = 0; i < items.length; i++) {
    let e = items[i], s = null;
    if (typeof e === 'string') s = { id: e, count: 1 };
    else if (Array.isArray(e) && typeof e[0] === 'string') s = { id: e[0], count: Math.floor(LOOP_num(+e[1], 1)) };
    else if (e && typeof e === 'object' && typeof e.id === 'string') {
      s = { id: e.id, count: Math.floor(LOOP_num(+e.count, 1)) };
      if ((e.up | 0) > 0) s.up = e.up | 0;
      if (typeof e.gem === 'string' && e.gem) s.gem = e.gem;
    }
    if (!s || !ITEMS[s.id] || !(s.count > 0)) continue;
    if (LOOP_gear('slotCopy')) { const c = GEAR.slotCopy(s, s.count); if (c) out.push(c); }
    else out.push(s);
  }
  return out;
}

function LOOP_errText(err) {
  if (!err) return 'unbekannter Fehler';
  const m = err.message !== undefined ? String(err.message) : String(err);
  return m.length > 180 ? m.slice(0, 177) + '…' : m;
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// SaveSystem
// ─────────────────────────────────────────────────────────────────────────────────────────────
class SaveSystem {
  constructor() {
    this.interval = LOOP_AUTOSAVE_S;      // autosave period (s)
    this.playTime = 0;                    // seconds played in this saga (carried through saves)
    this.lastSaveAt = 0;                  // Date.now() of the last successful save of this session
    this.lastError = null;
    this.persistent = true;               // false once the browser storage refused a write
    this.loading = false;                 // true while deserialize() calls are running
    this.preV2 = false;                   // the saga loaded last was written before the Kattegat update (no wallet in it)
    this._timer = 0;
    this._mem = null;                     // last written JSON (session fallback when localStorage is unavailable)
    this._told = false;                   // "autosave is on" was announced
    this._warned = false;
    this._unloadTimer = 0;                // pending "the player stayed after the leave-page dialog" check
    this._bound = false;
    this._failed = 0;                     // sections whose deserialize threw during the last _apply()
    this._carry = null;                   // final fix: { key: section } of optional systems missing this session (written back)
    // v4 (§21.2): per-machine settings (never inside a save); filled from storage by applySettings()
    this.settings = { v: 1, sens: 1, volume: 0.8, muted: false };
  }

  // Page plumbing (called by GameLoop.init): save when the page goes away, ask before an accidental Ctrl+W.
  init() {
    if (this._bound || typeof window === 'undefined') return;
    this._bound = true;
    window.addEventListener('beforeunload', (e) => {
      // "Neue Saga" sets started = false before it reloads: no save, no question then.
      if (!G.state.started) return;
      this.save(LOOP_SILENT);
      e.preventDefault();
      e.returnValue = '';
      // If the player stays (typically an accidental Ctrl+W: dodge + forward), this runs once the browser's dialog is
      // gone: the keys that were held never got their keyup (Ctrl would stay "down"), and the fight went on behind
      // the dialog → release everything and wait in the pause menu.
      if (!this._unloadTimer) {
        this._unloadTimer = setTimeout(() => {
          this._unloadTimer = 0;
          if (!G.state.started) return;
          if (G.input) G.input.reset();
          if (G.ui && typeof G.ui.openPause === 'function' && !G.state.paused) {
            try { G.ui.openPause(); } catch (err) { console.error('[Save] openPause failed:', err); }
          }
        }, 0);
      }
      return '';
    });
    window.addEventListener('pagehide', () => {
      if (G.state.started && Date.now() - this.lastSaveAt > 1500) this.save(LOOP_SILENT);
    });
  }

  // Raw JSON of slot i (0 = autosave, default). Slot 0 falls back to the in-memory copy `_mem` (session fallback when
  // the browser storage is unavailable); after a refused write `_mem` is the newer one and wins.
  _readRaw(slot) {
    const i = slot === undefined ? 0 : slot;
    const key = LOOP_slotKey(i);
    if (!key) return null;
    let raw = null;
    if (i === 0 && !this.persistent && typeof this._mem === 'string' && this._mem.length >= 2) return this._mem;
    raw = LOOP_getItem(key);
    if (i === 0 && (typeof raw !== 'string' || raw.length < 2)) raw = this._mem;
    return typeof raw === 'string' && raw.length >= 2 ? raw : null;
  }

  // Parsed save of slot i with the lenient check (a plain object carrying at least one of the big sections — otherwise
  // it is something else stored under our key), or null.
  _read(slot) {
    const raw = this._readRaw(slot);
    if (!raw) return null;
    return LOOP_parseStored(raw);
  }

  hasSave() { return this._read(0) !== null; }

  // Short summary of the stored saga (for menus): { t, play, level, day } or null.
  info() {
    const d = this._read();
    if (!d) return null;
    return {
      t: LOOP_num(d.t, 0),
      play: LOOP_num(d.play, 0),
      level: d.craft && typeof d.craft === 'object' ? LOOP_num(d.craft.level, 1) : 1,
      day: d.world && typeof d.world === 'object' ? LOOP_num(d.world.day, 1) : 1
    };
  }

  // Boot (GameLoop.init): sound settings of the autosave first (legacy: they used to live in the save only), then the
  // per-machine settings record overrides the sound and sets the mouse sensitivity. The title screen therefore
  // already respects "mute". Returns true when anything was applied.
  applySettings() {
    const a = G.audio;
    let any = false;
    const d = this._read(0);
    if (d && a && typeof a.deserialize === 'function') {
      try { a.deserialize(d.audio); any = true; }
      catch (err) { console.error('[Save] could not apply the sound settings:', err); }
    }
    const rec = this._readSettings();
    const s = this.settings;
    if (rec) {
      if (LOOP_fin(rec.sens)) s.sens = clamp(rec.sens, LOOP_SENS_MIN, LOOP_SENS_MAX);
      if (LOOP_fin(rec.volume)) s.volume = clamp(rec.volume, 0, 1);
      if (typeof rec.muted === 'boolean') s.muted = rec.muted;
      if (a && typeof a.deserialize === 'function') {
        const snd = {};
        if (LOOP_fin(rec.volume)) snd.volume = s.volume;
        if (typeof rec.muted === 'boolean') snd.muted = s.muted;
        try { a.deserialize(snd); any = true; }
        catch (err) { console.error('[Save] could not apply the sound settings:', err); }
      }
    } else if (a) {
      // no record yet: mirror what the sound engine uses now (autosave values or its defaults)
      if (LOOP_fin(a.volume)) s.volume = clamp(a.volume, 0, 1);
      if (typeof a.muted === 'boolean') s.muted = a.muted;
    }
    if (G.input) { G.input.sensitivity = clamp(LOOP_num(s.sens, 1) || 1, LOOP_SENS_MIN, LOOP_SENS_MAX); any = true; }
    return any;
  }

  // Volume / mute of the stored settings record (if any) over whatever a save's audio section just set.
  _reapplySound() {
    const a = G.audio, rec = this._readSettings();
    if (!rec || !a || typeof a.deserialize !== 'function') return;
    const snd = {};
    let any = false;
    if (LOOP_fin(rec.volume)) { snd.volume = clamp(rec.volume, 0, 1); any = true; }
    if (typeof rec.muted === 'boolean') { snd.muted = rec.muted; any = true; }
    if (!any) return;
    try { a.deserialize(snd); }
    catch (err) { console.error('[Save] could not apply the sound settings:', err); }
  }

  // The stored settings record (plain object) or null.
  _readSettings() {
    const raw = LOOP_getItem(LOOP_settingsKey());
    if (typeof raw !== 'string' || raw.length < 2) return null;
    let rec = null;
    try { rec = JSON.parse(raw); } catch (err) { return null; }
    return rec && typeof rec === 'object' && !Array.isArray(rec) ? rec : null;
  }

  // Writes the per-machine settings record { v:1, sens, volume, muted } (from G.input / G.audio). Returns true when
  // the browser storage took it (the values are kept in this.settings either way).
  storeSettings() {
    const s = this.settings, a = G.audio, inp = G.input;
    if (inp) s.sens = clamp(LOOP_num(inp.sensitivity, 1) || 1, LOOP_SENS_MIN, LOOP_SENS_MAX);
    if (a) {
      if (LOOP_fin(a.volume)) s.volume = clamp(a.volume, 0, 1);
      s.muted = !!a.muted;
    }
    s.v = 1;
    let json = '';
    try { json = JSON.stringify({ v: 1, sens: s.sens, volume: s.volume, muted: s.muted }); }
    catch (err) { return false; }
    return LOOP_setItem(LOOP_settingsKey(), json);
  }

  // The save object { v:1, t, play, [LOOP_SAVE_KEYS]: serialize() } of the running game, or null when a system's
  // serialize() threw (logged).
  _collect() {
    let key = '';
    try {
      const data = { v: 1, t: Date.now(), play: Math.round(this.playTime) };
      for (let i = 0; i < LOOP_SAVE_KEYS.length; i++) {
        key = LOOP_SAVE_KEYS[i];
        const sys = LOOP_system(key);
        if (sys && typeof sys.serialize === 'function') data[key] = sys.serialize();
        // final fix: an optional system that failed to start (G.magic null) must not wipe its section (staff, runes,
        // talents) at the next autosave — the section of the last applied save is written back unchanged
        else data[key] = LOOP_OPTIONAL[key] && this._carry && this._carry[key] !== undefined ? this._carry[key] : null;
      }
      return data;
    } catch (err) {
      this.lastError = err;
      console.error('[Save] could not collect the game state (' + key + '):', err);
      return null;
    }
  }

  // _collect() as JSON, or null (logged).
  _collectJSON() {
    const data = this._collect();
    if (!data) return null;
    try { return JSON.stringify(data); }
    catch (err) {
      this.lastError = err;
      console.error('[Save] could not collect the game state (JSON):', err);
      return null;
    }
  }

  // Collects every system's state and writes it. opts.silent suppresses the "Spiel gespeichert" line.
  save(opts) {
    const silent = !!(opts && opts.silent);
    const st = G.state;
    // Nothing to save before the saga runs — and a fresh title-screen state must never overwrite an existing save.
    if (!st.ready || !st.started || this.loading) return false;
    const json = this._collectJSON();
    if (json === null) {
      if (!silent) LOOP_notify('Speichern fehlgeschlagen', 'warn');
      return false;
    }
    this._mem = json;
    this._timer = 0;
    let ok = false;
    try {
      const ls = LOOP_storage();
      if (ls) { ls.setItem(SAVE_KEY, json); ok = true; }
    } catch (err) {
      this.lastError = err;                       // quota exceeded / storage disabled / private mode
    }
    // the undo copy must never cost the autosave its place: drop it and try once more
    if (!ok && LOOP_getItem(LOOP_PREV_KEY) !== null) {
      try { const ls = LOOP_storage(); if (ls) { ls.removeItem(LOOP_PREV_KEY); ls.setItem(SAVE_KEY, json); ok = true; } }
      catch (err) { this.lastError = err; }
    }
    if (ok) {
      this.persistent = true;
      this.lastSaveAt = Date.now();
      if (!silent) LOOP_notify('Spiel gespeichert', 'info');
    } else {
      if (!silent || !this._warned) {
        LOOP_notify('Speichern fehlgeschlagen – der Browser-Speicher ist nicht verfügbar', 'warn');
      }
      this._warned = true;
      this.persistent = false;
    }
    return ok;
  }

  // Applies a save object to every system (LOOP_LOAD_ORDER; 'audio' left out with opts.skipAudio), then emits
  // 'loaded'. An open modal panel (inventory, chest, map …) is closed FIRST: it may hold references to things the
  // load replaces. Returns true (a section whose deserialize throws is logged and skipped; this._failed counts them).
  _apply(data, opts) {
    const silent = !!(opts && opts.silent), skipAudio = !!(opts && opts.skipAudio);
    const ui = G.ui;
    if (ui && ui.modal && typeof ui.closeMenus === 'function') {
      try { ui.closeMenus(); } catch (err) { console.error('[Save] closing the menus failed:', err); }
    }
    this.loading = true;
    let failed = 0;
    for (let i = 0; i < LOOP_LOAD_ORDER.length; i++) {
      const key = LOOP_LOAD_ORDER[i];
      if (skipAudio && key === 'audio') continue;
      const sys = LOOP_system(key);
      if (!sys || typeof sys.deserialize !== 'function') {
        if (LOOP_OPTIONAL[key]) {                     // kept for _collect (optional system missing this session)
          if (!this._carry) this._carry = {};
          this._carry[key] = data[key] !== undefined && data[key] !== null ? data[key] : undefined;
        }
        continue;
      }
      try { sys.deserialize(data[key]); }
      catch (err) {
        failed++;
        this.lastError = err;
        console.error('[Save] restoring "' + key + '" failed:', err);
      }
    }
    this.loading = false;
    this._failed = failed;
    // v4 (integration): the per-machine settings record stays authoritative for the sound — a mute / volume chosen on
    // the title screen (stored at once) must survive „Saga fortsetzen“, which restores the autosave's audio section.
    if (!skipAudio) this._reapplySound();
    // `v` stays 1 (§19.10): a pre-village save is recognised by its craft section, which has no purse yet
    this.preV2 = !(data.craft && typeof data.craft === 'object' && data.craft.silver !== undefined);
    this.playTime = Math.max(0, LOOP_num(data.play, 0));
    this._timer = 0;
    if (G.input && typeof G.input.reset === 'function' && G.state.started) G.input.reset();
    G.events.emit('loaded', data);
    if (!silent) LOOP_notify(failed ? 'Spielstand geladen (teilweise beschädigt)' : 'Spielstand geladen', failed ? 'warn' : 'info');
    return true;
  }

  // Applies a stored saga (opts.slot 0..3, default 0 = autosave), then emits 'loaded'. Slot 0 restores the sound
  // settings of the save as before; slots 1..3 keep the current ones. Returns false if there is nothing (valid) to load.
  load(opts) {
    const silent = !!(opts && opts.silent);
    if (!G.state.ready || this.loading) return false;
    const slot = opts && opts.slot !== undefined && opts.slot !== null ? LOOP_slotIndex(opts.slot, 0) : 0;
    if (slot < 0) return false;
    const data = this._read(slot);
    if (!data) return false;
    // a manual slot must pass the strict check (a damaged one must not become the autosave as a blank saga)
    if (slot > 0) {
      const why = LOOP_strictReason(data);
      if (why) { if (!silent || G.state.started) LOOP_notify(LOOP_slotName(slot) + ' ist beschädigt: ' + why, 'warn'); return false; }
    }
    if (G.state.started) this.backupAuto();            // the running game (newer than the autosave) can be restored
    return this._apply(data, { silent, skipAudio: slot > 0 });
  }

  // ── v4 fix round: one level of undo for everything that replaces the autosave ───────────────────
  // Copies the current saga to LOOP_PREV_KEY: the running game (it may be newer than the stored autosave) or, on the
  // title screen, the stored autosave. Returns true when the copy was stored. Never throws, never notifies.
  backupAuto() {
    let raw = null;
    if (G.state.ready && G.state.started && !this.loading) raw = this._collectJSON();
    else raw = this._readRaw(0);
    if (typeof raw !== 'string' || !LOOP_parseStored(raw)) return false;
    return LOOP_setItem(LOOP_PREV_KEY, raw);
  }

  // Summary of the undo copy (as slotInfo) or null.
  prevInfo() {
    const d = LOOP_parseStored(LOOP_getItem(LOOP_PREV_KEY));
    if (!d) return null;
    let sum = null;
    if (LOOP_hasFormat() && typeof SaveFormat.summary === 'function') {
      try { sum = SaveFormat.summary(d); } catch (err) { sum = null; }
    }
    if (!sum) return null;
    const why = LOOP_strictReason(d);
    if (why) sum.bad = why;
    return sum;
  }

  // Swaps the running game with the undo copy (only while the saga runs): the copy is applied and becomes the
  // autosave, the state it replaced becomes the new undo copy. Returns true on success.
  restorePrev() {
    const st = G.state;
    if (!st.ready || !st.started || this.loading) return false;
    const data = LOOP_parseStored(LOOP_getItem(LOOP_PREV_KEY));
    if (!data) { LOOP_notify('Kein früherer Stand vorhanden', 'warn'); return false; }
    const why = LOOP_strictReason(data);
    if (why) { LOOP_notify('Der frühere Stand ist beschädigt: ' + why, 'warn'); return false; }
    const cur = this._collectJSON();
    this._apply(data, { silent: true, skipAudio: true });
    this.save(LOOP_SILENT);
    if (cur) LOOP_setItem(LOOP_PREV_KEY, cur);
    if (this._failed) LOOP_notify('Früherer Stand wiederhergestellt (teilweise beschädigt)', 'warn');
    else LOOP_notify('Früherer Stand wiederhergestellt', 'info');
    return true;
  }

  // ── v4: slots 1..3 (manual, never written automatically) + slot 0 (the autosave) ──────────────
  // SaveFormat.summary of the save stored in slot i (0..3): { day, level, silver, gold, t, play } | null
  slotInfo(i) {
    const n = LOOP_slotIndex(i, 0);
    if (n < 0) return null;
    const d = this._read(n);
    if (!d) return null;
    if (LOOP_hasFormat() && typeof SaveFormat.summary === 'function') {
      let sum = null;
      try { sum = SaveFormat.summary(d); } catch (err) { sum = null; }
      // v4 fix round: a slot that fails the strict check is listed as damaged (sum.bad = reason) and cannot be loaded
      if (sum) { const why = LOOP_strictReason(d); if (why) sum.bad = why; }
      return sum;
    }
    const c = d.craft && typeof d.craft === 'object' ? d.craft : null, w = d.world && typeof d.world === 'object' ? d.world : null;
    const silver = Math.max(0, Math.floor(LOOP_num(c && c.silver, 0)));
    return { day: Math.max(1, Math.floor(LOOP_num(w && w.day, 1))), level: Math.max(1, Math.floor(LOOP_num(c && c.level, 1))),
      silver, gold: Math.floor(silver / 100), t: LOOP_num(d.t, 0), play: Math.max(0, LOOP_num(d.play, 0)) };
  }

  // Writes the running game into slot i (1..3). Same guards as save(). Returns true when the storage took it.
  saveSlot(i) {
    const n = LOOP_slotIndex(i, 1);
    if (n < 1) return false;
    const st = G.state;
    if (!st.ready || !st.started || this.loading) return false;
    const json = this._collectJSON();
    const ok = json !== null && LOOP_setItem(LOOP_slotKey(n), json);
    if (ok) LOOP_notify('In ' + LOOP_slotName(n) + ' gespeichert', 'info');
    else LOOP_notify('Speichern fehlgeschlagen', 'warn');
    return ok;
  }

  // Loads slot i (0..3). While the saga runs the autosave is rewritten right away (it now holds the loaded state).
  loadSlot(i) {
    const n = LOOP_slotIndex(i, 0);
    if (n < 0) return false;
    if (!G.state.ready || this.loading) return false;
    const data = this._read(n);
    if (!data) {
      LOOP_notify(n === 0 ? 'Keine automatische Sicherung vorhanden' : LOOP_slotName(n) + ' ist leer', 'warn');
      return false;
    }
    const why = LOOP_strictReason(data);
    if (why) {                                         // refused with the reason, nothing applied, autosave untouched
      LOOP_notify((n === 0 ? 'Die automatische Sicherung' : LOOP_slotName(n)) + ' ist beschädigt: ' + why, 'warn');
      return false;
    }
    if (G.state.started) this.backupAuto();
    this._apply(data, { silent: true, skipAudio: n > 0 });
    if (G.state.started) this.save(LOOP_SILENT);
    const base = n === 0 ? 'Spielstand geladen' : LOOP_slotName(n) + ' geladen';
    if (this._failed) LOOP_notify(base + ' (teilweise beschädigt)', 'warn');
    else LOOP_notify(base, 'info');
    return true;
  }

  // Empties slot i (1..3 only; the autosave is cleared via clear()).
  deleteSlot(i) {
    const n = LOOP_slotIndex(i, 1);
    if (n < 1) return false;
    const key = LOOP_slotKey(n);
    if (LOOP_getItem(key) === null) { LOOP_notify(LOOP_slotName(n) + ' ist leer', 'warn'); return false; }
    let ok = false;
    try { const ls = LOOP_storage(); if (ls) { ls.removeItem(key); ok = true; } }
    catch (err) { this.lastError = err; ok = false; }
    if (ok) LOOP_notify(LOOP_slotName(n) + ' gelöscht', 'info');
    else LOOP_notify('Löschen fehlgeschlagen', 'warn');
    return ok;
  }

  // ── v4: JSON files ───────────────────────────────────────────────────────────────────────────
  // The export file text: the wrapped running game (or, on the title screen, the stored autosave). null = nothing.
  exportText() {
    const st = G.state;
    let data = null;
    if (st.ready && st.started && !this.loading) data = this._collect();
    else if (!st.started) data = this._read(0);
    if (!data) return null;
    try {
      const wrapped = LOOP_hasFormat() && typeof SaveFormat.wrap === 'function' ? SaveFormat.wrap(data)
        : { format: 'valkrym-save', version: 1, exported: new Date().toISOString(), game: 'VALKRYM', data };
      return JSON.stringify(wrapped);
    } catch (err) {
      this.lastError = err;
      console.error('[Save] could not export the game state:', err);
      return null;
    }
  }

  // Imports a save file's text. Invalid → { ok:false, reason } and NOTHING is touched. In the running game the save
  // is applied (sound settings kept) and becomes the autosave → { ok:true }; on the title screen it is written to the
  // autosave → { ok:true, pending:true } (the UI then starts with G.loop.start({ load:true })).
  importText(text) {
    if (!LOOP_hasFormat() || typeof SaveFormat.parse !== 'function') {
      return { ok: false, reason: 'Der Import ist in dieser Version nicht verfügbar.', pending: false };
    }
    let r = null;
    try { r = SaveFormat.parse(text); } catch (err) { r = null; }
    if (!r || !r.ok || !r.data || typeof r.data !== 'object') {
      return { ok: false, reason: r && r.reason ? r.reason : 'Die Datei enthält keinen VALKRYM-Spielstand.', pending: false };
    }
    const st = G.state;
    if (!st.ready || this.loading) return { ok: false, reason: 'Das Spiel lädt noch – bitte einen Moment warten.', pending: false };
    const data = r.data;
    if (st.started) {
      this.backupAuto();
      this._apply(data, { silent: true, skipAudio: true });
      this.save(LOOP_SILENT);
      if (this._failed) LOOP_notify('Spielstand aus Datei geladen (teilweise beschädigt)', 'warn');
      else LOOP_notify('Spielstand aus Datei geladen', 'info');
      return { ok: true, reason: '', pending: false };
    }
    let json = null;
    try { json = JSON.stringify(data); }
    catch (err) { return { ok: false, reason: 'Die Datei ist kein gültiger Spielstand (JSON fehlerhaft).', pending: false }; }
    // the sound is per machine (§21.2): pin this machine's volume / mute in the settings record first, so the file's
    // audio section (applied by the slot-0 load that follows) is overridden now and at every later boot
    this.storeSettings();
    this.backupAuto();                            // the replaced autosave stays restorable
    this._mem = json;
    if (LOOP_setItem(SAVE_KEY, json)) this.persistent = true;
    else this.persistent = false;                 // _readRaw(0) then prefers the in-memory copy → start({load:true}) works
    return { ok: true, reason: '', pending: true };
  }

  clear() {
    this._mem = null;
    this._timer = 0;
    try { const ls = LOOP_storage(); if (ls) ls.removeItem(SAVE_KEY); }
    catch (err) { this.lastError = err; return false; }
    return true;
  }

  // Autosave clock; fed with real frame time by the loop (not by debug.advance → tests do not spam the storage).
  tick(dt) {
    const st = G.state;
    if (!st.started || st.paused) return;
    const p = G.player;
    if (p && p.dead) return;
    this._timer += dt;
    if (this._timer >= this.interval) {
      this._timer = 0;
      this.autosave();
    }
  }

  autosave() {
    const ok = this.save(LOOP_SILENT);
    if (ok && !this._told) {
      this._told = true;
      LOOP_notify('Dein Fortschritt wird automatisch gespeichert', 'info');
    }
    return ok;
  }
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// GameLoop
// ─────────────────────────────────────────────────────────────────────────────────────────────
class GameLoop {
  constructor() {
    this.frameCount = 0;                  // rendered frames
    this.stepCount = 0;                   // simulation steps (frames + debug steps)
    this.fps = 60;                        // smoothed
    this.time = 0;                        // simulated seconds since page load
    this.running = false;                 // rAF loop active
    this.ready = false;
    this.initError = null;
    this.initMs = 0;
    this.warmMs = 0;                      // cost of one warmed-up frame at init (ms)
    this.errors = [];                     // [{ system, message, count }] — one entry per failing system
    this.exposure = LOOP_EXPOSURE;
    this.pixelRatio = 1;

    this._systems = [];                   // [{ name, sys }] in frame order
    this._uiEntry = null;
    this._failed = {};
    this._initing = false;
    this._warming = false;
    this._last = 0;
    this._raf = 0;
    this._tick = (now) => this.frame(now);
    this._hidden = false;
    this._contextLost = false;
    this._resizePending = false;
    this._w = 0; this._h = 0;
    this._drew = false;                   // the previous tick rendered
    this._drawLag = 0;                    // smoothed seconds a rendered frame costs
    this._titleSkip = 0;

    // adaptive resolution (only matters on HiDPI screens)
    this._prMax = 1; this._prMin = 1; this._qDrop = 0;
    this._qT = 0; this._qBad = 0; this._qGood = 0; this._qRaises = 0;

    // first-steps hints (timeline in seconds of running game since start)
    this._hints = null; this._hintI = 0; this._hintT = 0;

    // optional stats overlay (G.debug.showStats)
    this._statsEl = null; this._statsT = 0;
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // init
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // Creates renderer / scene / camera, then initialises every system in contract order. Asynchronous only to let the
  // start screen repaint its status line between the heavy steps. Resolves to true when the game is ready.
  async init() {
    if (this.ready) return true;
    if (this._initing) return false;
    this._initing = true;
    const t0 = LOOP_now();
    let stage = 'renderer';
    try {
      this._createRenderer();
      stage = 'scene';
      this._createScene();
      this._bindWindow();
      if (G.save && typeof G.save.init === 'function') G.save.init();

      for (let i = 0; i < LOOP_INIT_STEPS.length; i++) {
        stage = LOOP_INIT_STEPS[i][0];
        LOOP_status(LOOP_INIT_STEPS[i][1]);
        await LOOP_nextPaint();
        const sys = G[stage];
        if (LOOP_OPTIONAL[stage]) {                        // v5: optional system (rune magic) — never stops the start
          if (!sys) continue;
          if (typeof sys.init === 'function') {
            try { sys.init(); }
            catch (err) {
              console.error('[Loop] init of the optional system "' + stage + '" failed – the game runs without it:', err);
              G[stage] = null;
            }
          }
          continue;
        }
        if (!sys) throw new Error('System "' + stage + '" wurde nicht erzeugt');
        if (typeof sys.init === 'function') sys.init();
      }

      stage = 'loop';
      this._systems.length = 0;
      for (let i = 0; i < LOOP_FRAME_ORDER.length; i++) {
        const name = LOOP_FRAME_ORDER[i], sys = G[name];
        if (!sys || typeof sys.update !== 'function') continue;
        const entry = { name, sys };
        this._systems.push(entry);
        if (name === 'ui') this._uiEntry = entry;
      }
      this._installDebug();
      if (G.save && typeof G.save.applySettings === 'function') G.save.applySettings();

      // Warm-up behind the start screen: one full step and a few rendered frames whose presentation is awaited. The
      // first ones compile the shaders and upload every texture, so "ready" really means ready and the title does
      // not start with a hitch; the last one measures what a frame costs on this machine (it seeds the slow-machine
      // guard of the title screen, see frame()).
      LOOP_status('Die ersten Sonnenstrahlen brechen durch …');
      await LOOP_nextPaint();
      this._applySize();
      this._warming = true;                                // lets step() run although the game is not "ready" yet
      this.step(1 / 60);
      // v6 (§23.22): the gear tier materials (Viking armour families, metal/cloth × map/no map × single/double side) compile
      // here, attached for the warm-up frames only (8 tiny never-culled meshes, removed again below).
      let LOOP_gearWarm = null;
      try { if (typeof Models !== 'undefined' && Models && typeof Models.createGearWarmup === 'function' && G.scene) { LOOP_gearWarm = Models.createGearWarmup(); if (LOOP_gearWarm) G.scene.add(LOOP_gearWarm); } } catch (e) { LOOP_gearWarm = null; }
      let cost = 0;
      for (let i = 0; i < 3; i++) {
        const w0 = LOOP_now();
        this._render();
        await LOOP_nextPaint(3000);
        cost = LOOP_now() - w0;
        if (i > 0 && cost < 50) break;                     // a fast machine needs no third frame
      }
      if (LOOP_gearWarm && LOOP_gearWarm.parent) LOOP_gearWarm.parent.remove(LOOP_gearWarm);
      this.warmMs = Math.round(cost);
      this._drawLag = Math.min(1, cost / 1000);
      this._warming = false;
      G.state.ready = true;
      this.ready = true;
      this._last = LOOP_now();

      this.initMs = Math.round(LOOP_now() - t0);
      stage = 'ui';
      G.ui.setReady();
      this._initing = false;
      return true;
    } catch (err) {
      this._initing = false;
      this._warming = false;
      this.ready = false;
      G.state.ready = false;
      this.initError = err;
      console.error('[Loop] init failed at stage "' + stage + '":', err);
      LOOP_status('Der Start ist fehlgeschlagen (' + (LOOP_INIT_LABEL[stage] || stage) + '): ' + LOOP_errText(err) +
        ' – Details stehen in der Browser-Konsole (F12). Bitte lade die Seite neu.', true);
      return false;
    }
  }

  _createRenderer() {
    const host = document.getElementById('game') || document.body;
    let renderer = null;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', alpha: false, stencil: false });
    } catch (err) {
      throw new Error('WebGL ist nicht verfügbar – bitte einen aktuellen Browser mit aktivierter Hardware-Beschleunigung verwenden');
    }
    const dpr = LOOP_num(window.devicePixelRatio, 1) || 1;
    this._prMax = Math.min(dpr, LOOP_MAX_PIXEL_RATIO);
    this._prMin = Math.min(1, this._prMax);
    this.pixelRatio = this._prMax;
    this._w = Math.max(1, window.innerWidth || host.clientWidth || 1280);
    this._h = Math.max(1, window.innerHeight || host.clientHeight || 720);
    renderer.setPixelRatio(this.pixelRatio);
    renderer.setSize(this._w, this._h, false);            // layout size comes from ui.css (#game canvas: 100 %)
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = this.exposure;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x05070a, 1);

    const canvas = renderer.domElement;
    canvas.setAttribute('aria-label', 'VALKRYM');
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this._contextLost = true; });
    canvas.addEventListener('webglcontextrestored', () => { this._contextLost = false; this._last = LOOP_now(); });
    host.appendChild(canvas);
    G.renderer = renderer;
  }

  _createScene() {
    const scene = new THREE.Scene();
    scene.name = 'valkrym';
    const camera = new THREE.PerspectiveCamera(LOOP_FOV, this._w / this._h, LOOP_NEAR, LOOP_FAR);
    camera.name = 'camera';
    camera.position.set(0, 60, WORLD_RADIUS + 60);        // placeholder view from the south until the player takes over
    camera.lookAt(0, 10, 0);
    scene.add(camera);
    G.scene = scene;
    G.camera = camera;
  }

  _bindWindow() {
    window.addEventListener('resize', () => { this._resizePending = true; });
    window.addEventListener('orientationchange', () => { this._resizePending = true; });
    document.addEventListener('visibilitychange', () => {
      this._hidden = !!document.hidden;
      if (this._hidden) {
        // the tab went to the background: nothing is simulated there; keep the progress safe
        const s = G.save;
        if (s && G.state.started && Date.now() - s.lastSaveAt > 15000) s.save(LOOP_SILENT);
      } else {
        this._last = LOOP_now();                          // no dt accumulated while hidden
        this._resizePending = true;
      }
    });
    this._hidden = !!document.hidden;
  }

  _applySize() {
    this._resizePending = false;
    const r = G.renderer, cam = G.camera;
    if (!r || !cam) return;
    const host = r.domElement.parentNode;
    const w = Math.max(1, Math.floor(window.innerWidth || (host && host.clientWidth) || this._w || 1280));
    const h = Math.max(1, Math.floor(window.innerHeight || (host && host.clientHeight) || this._h || 720));
    const dpr = LOOP_num(window.devicePixelRatio, 1) || 1;
    this._prMax = Math.min(dpr, LOOP_MAX_PIXEL_RATIO);
    this._prMin = Math.min(1, this._prMax);
    const pr = clamp(this._prMax - this._qDrop, this._prMin, this._prMax);
    const sizeChanged = w !== this._w || h !== this._h;
    if (pr !== this.pixelRatio) {
      this.pixelRatio = pr;
      r.setPixelRatio(pr);                                 // (re-applies the size itself)
    }
    if (sizeChanged || r.domElement.width !== Math.floor(w * pr) || r.domElement.height !== Math.floor(h * pr)) {
      this._w = w; this._h = h;
      r.setSize(w, h, false);
    }
    const aspect = w / h;
    if (cam.aspect !== aspect) {
      cam.aspect = aspect;
      cam.updateProjectionMatrix();
    }
  }

  // Drops the render resolution step by step (never below 1 device pixel per CSS pixel) when a HiDPI screen cannot hold
  // ~27 fps, and creeps back up when there is headroom. A display capped at 30 fps is left alone.
  _adaptQuality(raw) {
    if (this._prMax - this._prMin < 0.05) return;
    const st = G.state;
    if (!st.started || st.paused) return;
    this._qT += raw;
    if (this._qT < 2) return;
    this._qT = 0;
    const fps = this.fps;
    if (fps < 27) {
      this._qGood = 0;
      if (++this._qBad >= 2 && this._prMax - this._qDrop > this._prMin + 0.01) {
        this._qBad = 0;
        this._qDrop = Math.min(this._prMax - this._prMin, this._qDrop + 0.25);
        this._resizePending = true;
      }
    } else if (fps > 56) {
      this._qBad = 0;
      // each raise needs a longer calm stretch than the one before (10 s, 20 s, 40 s …) → no oscillation
      if (++this._qGood >= 5 * (1 << Math.min(4, this._qRaises)) && this._qDrop > 0) {
        this._qGood = 0;
        this._qRaises++;
        this._qDrop = Math.max(0, this._qDrop - 0.25);
        this._resizePending = true;
      }
    } else {
      this._qBad = 0; this._qGood = 0;
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // start (button on the start screen → UIManager → here; runs inside the click gesture)
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  start(opts) {
    const st = G.state;
    if (!st.ready || st.started) return false;
    const wantLoad = !!(opts && opts.load);
    // v4 (§21.2): which save to continue — 0 = autosave (default), 1..3 = a manual slot
    let slot = opts && opts.slot !== undefined && opts.slot !== null ? LOOP_slotIndex(opts.slot, 0) : 0;
    if (slot < 0) slot = 0;

    // sound: must happen inside the user gesture
    try { if (G.audio && typeof G.audio.init === 'function') G.audio.init(); }
    catch (err) { console.error('[Loop] audio init failed:', err); }

    let loaded = false;
    // a manual slot replaces the autosave right after the start, a new saga at its first autosave: keep the old one restorable
    if ((!wantLoad || slot > 0) && G.save && typeof G.save.backupAuto === 'function') {
      try { G.save.backupAuto(); } catch (err) { console.error('[Loop] backing up the autosave failed:', err); }
    }
    if (wantLoad && G.save) {
      try { loaded = !!G.save.load({ silent: true, slot }); }
      catch (err) { console.error('[Loop] loading the saga failed:', err); loaded = false; }
    }
    if (!loaded && G.save) G.save.playTime = 0;

    st.paused = false;
    st.menuOpen = false;
    st.started = true;
    // a saga continued from a manual slot becomes the autosave right away
    if (loaded && slot > 0 && G.save && typeof G.save.save === 'function') {
      try { G.save.save(LOOP_SILENT); } catch (err) { console.error('[Loop] saving the loaded slot failed:', err); }
    }
    if (G.input && typeof G.input.reset === 'function') G.input.reset();
    G.ui.hideStartScreen();
    G.input.requestLock();
    this._last = LOOP_now();
    this._queueWelcome(loaded, wantLoad && !loaded);
    return true;
  }

  // First-steps hints: a short, staggered timeline instead of a wall of text. Entries whose `skip()` is true are dropped;
  // `text` may be a function (evaluated when the line is due).
  _queueWelcome(loaded, loadFailed) {
    const h = [];
    if (loaded) {
      const w = G.world;
      let when = '';
      try { when = w && typeof w.timeString === 'function' ? ' · ' + w.timeString() : ''; } catch (err) { when = ''; }
      h.push({ t: 0.5, sound: 'horn', volume: 0.5 });
      h.push({ t: 1.0, text: 'Willkommen zurück, Wikinger' + when, kind: 'level' });
      h.push({ t: 6.5, text: '[Tab] Inventar & Handwerk · [B] Bauen · [M] Karte · [Esc] Pause & Speichern', kind: 'info' });
      // Kattegat: news for a saga from before the village existed; a short reminder while it is still unexplored
      const s = G.save, c = G.craft;
      if (s && s.preV2) {
        h.push({ t: 12.5, text: 'Kunde aus dem Südwesten: Händler haben den Kattegat-Außenposten errichtet', kind: 'info', skip: LOOP_villageKnown });
        h.push({ t: 19.0, text: LOOP_villageWayShort, kind: 'info', skip: LOOP_villageKnown });
      } else if (s && c && c.questsDone === 0 && s.playTime < 1200) {
        h.push({ t: 12.5, text: LOOP_villageWayFull, kind: 'info', skip: LOOP_villageKnown });
      }
    } else {
      if (loadFailed) h.push({ t: 0.3, text: 'Kein Spielstand gefunden – eine neue Saga beginnt', kind: 'warn' });
      h.push({ t: 0.6, sound: 'horn', volume: 0.6 });
      h.push({ t: 1.2, text: 'Du erwachst am Strand von Valkrym. Deine Saga beginnt.', kind: 'level' });
      h.push({ t: 6.0, text: 'Sammle Steine, Äste und Fasern mit [E]', kind: 'info' });
      h.push({ t: 12.5, text: '[Tab] öffnet Inventar & Handwerk – fertige zuerst Steinaxt und Spitzhacke', kind: 'info',
        skip: () => G.inv.count('stone_axe') > 0 && G.inv.count('stone_pick') > 0 });
      h.push({ t: 19.5, text: '[B] öffnet den Baumodus – ein Lagerfeuer wärmt dich und brät Fleisch', kind: 'info',
        skip: () => { const b = G.building; return !!(b && Array.isArray(b.pieces) && b.pieces.length > 0); } });
      h.push({ t: 27.0, text: 'Achte auf Hunger und Durst: Pflücke Beeren, trinke an Süßwasserquellen', kind: 'info' });
      h.push({ t: 36.0, text: 'Nachts jagen Schattenwölfe – bleib nah am Feuer und halte eine Waffe bereit', kind: 'info' });
      h.push({ t: 48.0, text: 'Betäube Tiere mit der Betäubungskeule und füttere sie, um sie zu zähmen', kind: 'info',
        skip: () => { const c = G.creatures; return !!(c && typeof c.tamedList === 'function' && c.tamedList().length > 0); } });
      h.push({ t: 62.0, text: 'Leuchtende Runensteine bergen altes Wissen – halte auf deinen Wegen Ausschau', kind: 'info' });
      // Kattegat (the list must stay sorted by t: _tickHints stops at the first entry that is not due yet)
      h.push({ t: 74.0, text: 'An der Südwestküste liegt der Kattegat-Außenposten: Händler, Taverne und Aufträge', kind: 'info', skip: LOOP_villageKnown });
      h.push({ t: 80.5, text: LOOP_villageWayShort, kind: 'info', skip: LOOP_villageKnown });
    }
    this._hints = h;
    this._hintI = 0;
    this._hintT = 0;
  }

  _tickHints(dt) {
    const h = this._hints;
    this._hintT += dt;
    while (this._hintI < h.length && h[this._hintI].t <= this._hintT) {
      const e = h[this._hintI++];
      let skip = false;
      if (e.skip) { try { skip = !!e.skip(); } catch (err) { skip = false; } }
      if (skip) continue;
      if (e.sound) LOOP_sound(e.sound, e.volume);
      let text = e.text;
      if (typeof text === 'function') { try { text = text(); } catch (err) { text = ''; } }
      if (text) LOOP_notify(text, e.kind);
    }
    if (this._hintI >= h.length) this._hints = null;
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // simulation step / frame
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  _fail(name, err) {
    const f = this._failed[name];
    if (f) { f.count++; return; }
    const rec = { system: name, message: LOOP_errText(err), count: 1 };
    this._failed[name] = rec;
    this.errors.push(rec);
    console.error('[Loop] "' + name + '" failed during a frame (logged once, the loop keeps running):', err);
  }

  // One simulation step without rendering: player → craft → creatures → boats → combat → magic → building → world → audio →
  // ui → minimap (LOOP_FRAME_ORDER).
  // While paused only the UI is updated. endFrame = true also clears the input edges (a standalone step is a whole frame).
  step(dt, endFrame = true) {
    const st = G.state;
    if (!st.ready && !this._warming) return;
    if (!(dt > 0)) dt = 0;
    else if (dt > LOOP_MAX_DT) dt = LOOP_MAX_DT;

    if (st.paused) {
      const e = this._uiEntry;
      if (e) {
        try { e.sys.update(dt); }
        catch (err) { this._fail(e.name, err); }
      }
    } else {
      const list = this._systems;
      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        try { e.sys.update(dt); }
        catch (err) { this._fail(e.name, err); }
      }
      this.time += dt;
      if (st.started) {
        if (G.save) G.save.playTime += dt;
        if (this._hints) this._tickHints(dt);
      }
    }
    this.stepCount++;
    if (endFrame) G.input.endFrame();
  }

  _render() {
    try { G.renderer.render(G.scene, G.camera); }
    catch (err) { this._fail('render', err); }
  }

  // requestAnimationFrame callback.
  frame(now) {
    if (this.running) this._raf = requestAnimationFrame(this._tick);
    if (typeof now !== 'number') now = LOOP_now();
    const raw = (now - this._last) / 1000;
    this._last = now;
    const st = G.state;
    if (!st.ready || this._hidden || this._contextLost) return;
    if (!(raw > 0)) return;

    // time-weighted smoothing: ~0.3 s time constant at any frame rate (a single hitch barely moves it)
    const inst = 1 / raw;
    this.fps += ((inst > 240 ? 240 : inst) - this.fps) * (1 - Math.exp(-raw * 3));
    // what a drawn frame really costs = the time until the next tick arrives (includes GPU back-pressure)
    if (this._drew) this._drawLag += ((raw > 1 ? 1 : raw) - this._drawLag) * 0.4;
    if (this._resizePending) this._applySize();

    // Simulation. Every update gets dt ≤ 0.05 s (contract); below 20 fps the frame is split into up to
    // LOOP_MAX_SUBSTEPS such steps so that the game keeps running in real time down to ~5 fps instead of in slow motion.
    // Input edges and mouse deltas belong to the first sub-step only.
    let n = 1;
    if (raw > LOOP_MAX_DT && !st.paused) {
      n = Math.ceil(raw / LOOP_MAX_DT);
      if (n > LOOP_MAX_SUBSTEPS) n = LOOP_MAX_SUBSTEPS;
    }
    const h = n === 1 ? raw : raw / n;
    this.step(h, false);
    for (let i = 1; i < n; i++) {
      G.input.endFrame();
      this.step(h, false);
    }
    if (G.save) G.save.tick(raw > 0.25 ? 0.25 : raw);

    // Start screen on a machine that needs > 200 ms per frame (software rendering): draw the backdrop on every third
    // tick only, so the page itself (buttons, CSS animations) stays responsive. Gameplay always draws every frame.
    let draw = true;
    if (!st.started && this._drawLag > 0.2) {
      if (++this._titleSkip < 3) draw = false;
      else this._titleSkip = 0;
    }
    if (draw) {
      this._render();
      this.frameCount++;
    }
    this._drew = draw;
    G.input.endFrame();

    this._adaptQuality(raw);
    if (this._statsEl) this._updateStats(raw);
  }

  // Starts the rAF loop.
  run() {
    if (this.running) return;
    this.running = true;
    this._last = LOOP_now();
    this._raf = requestAnimationFrame(this._tick);
  }

  stop() {
    this.running = false;
    if (this._raf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(this._raf);
    this._raf = 0;
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // debug helpers (G.debug) + optional stats overlay
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  showStats(on = true) {
    if (!on) {
      if (this._statsEl && this._statsEl.parentNode) this._statsEl.parentNode.removeChild(this._statsEl);
      this._statsEl = null;
      return false;
    }
    if (this._statsEl) return true;
    const el = document.createElement('div');
    el.id = 'loop-stats';
    el.style.cssText = 'position:fixed;left:8px;top:8px;z-index:9999;padding:4px 8px;font:12px/1.35 monospace;color:#d8c9a0;' +
      'background:rgba(5,7,10,.72);border:1px solid rgba(190,150,80,.4);border-radius:3px;pointer-events:none;white-space:pre';
    document.body.appendChild(el);
    this._statsEl = el;
    this._statsT = 1;
    return true;
  }

  _updateStats(raw) {
    this._statsT += raw;
    if (this._statsT < 0.5) return;
    this._statsT = 0;
    const info = G.renderer.info, p = G.player;
    let text = Math.round(this.fps) + ' fps · ' + info.render.calls + ' calls · ' + Math.round(info.render.triangles / 1000) + 'k tris · pr ' +
      this.pixelRatio.toFixed(2);
    if (p && p.pos) text += '\npos ' + p.pos.x.toFixed(1) + ' / ' + p.pos.y.toFixed(1) + ' / ' + p.pos.z.toFixed(1);
    if (G.creatures && G.creatures.list) text += ' · ' + G.creatures.list.length + ' Tiere';
    if (this.errors.length) text += '\nFehler: ' + this.errors.map((e) => e.system + '×' + e.count).join(', ');
    this._statsEl.textContent = text;
  }

  _installDebug() {
    const loop = this;
    const aimO = new THREE.Vector3(), aimD = new THREE.Vector3();     // scratch of G.debug.spellTarget
    G.debug = {
      // Adds items to the player inventory; returns the number actually added.
      give(id, n = 1) {
        if (!ITEMS[id]) return 0;
        n = Math.floor(LOOP_num(+n, 1));
        if (!(n > 0)) return 0;
        return n - G.inv.add(id, n);
      },

      // Teleports the player (lands on the ground / floats in deep water). Returns the new position.
      tp(x, z) {
        const p = G.player;
        x = LOOP_num(+x, p.pos.x); z = LOOP_num(+z, p.pos.z);
        if (typeof p.teleport === 'function') p.teleport(x, z);
        else {
          if (p.mount && G.creatures) G.creatures.dismount();
          if (p.boat) p.setBoat(null);
          p.pos.set(x, Math.max(G.world.getHeight(x, z), WATER_LEVEL - 1.3), z);
          if (p.vel) p.vel.set(0, 0, 0);
        }
        return { x: p.pos.x, y: p.pos.y, z: p.pos.z };
      },

      // Time of day 0..1 (0 = midnight, 0.25 sunrise, 0.5 noon, 0.75 sunset). Returns the value set.
      setTime(t) {
        const w = G.world;
        t = LOOP_num(+t, w.time);
        t = ((t % 1) + 1) % 1;
        w.time = t;
        return t;
      },

      // Unlocks every engram for free.
      unlockAll() {
        const c = G.craft;
        if (typeof c.unlockAll === 'function') return c.unlockAll();
        let any = false;
        for (const id in ENGRAMS) {
          if (!c.unlocked.has(id)) { c.unlocked.add(id); any = true; G.events.emit('engramUnlocked', id); }
        }
        return any;
      },

      // Grants enough XP for n level-ups. Returns the new level.
      levelUp(n = 1) {
        const c = G.craft;
        n = Math.max(1, Math.floor(LOOP_num(+n, 1)));
        for (let i = 0; i < n; i++) {
          const before = c.level;
          const need = typeof c.xpToNext === 'function' ? c.xpToNext() : c.xpForLevel(c.level) - c.xp;
          c.addXP(Math.max(1, need) + 0.001);
          if (c.level === before) break;                   // level cap
        }
        return c.level;
      },

      // Spawns a wild creature near the player (offset in metres). Returns the Creature (or null).
      spawn(species, dx = 6, dz = 0) {
        if (!LOOP_species(species) || !G.creatures) return null;
        const p = G.player.pos;
        return G.creatures.spawn(species, p.x + LOOP_num(+dx, 6), p.z + LOOP_num(+dz, 0), {});
      },

      // Runs step() repeatedly: same per-system order as a frame, no rendering. Returns the number of steps.
      advance(seconds, stepDt = 1 / 30) {
        seconds = LOOP_num(+seconds, 0);
        if (!(seconds > 0)) return 0;
        stepDt = clamp(LOOP_num(+stepDt, 1 / 30), 0.001, LOOP_MAX_DT);
        const n = Math.min(400000, Math.max(1, Math.round(seconds / stepDt)));
        for (let i = 0; i < n; i++) loop.step(stepDt);
        return n;
      },

      // Full hp / stamina / hunger / thirst (revives a dead player at his spawn first), heals the mount too.
      heal() {
        const p = G.player;
        if (p.dead && typeof p.respawn === 'function') p.respawn();
        p.hp = p.attr.maxHp;
        p.stamina = p.attr.maxStamina;
        p.hunger = 100;
        p.thirst = 100;
        const m = p.mount;
        if (m && m.alive !== false) { m.hp = m.maxHp; m.stamina = m.maxStamina; }
        return p.hp;
      },

      // ── v2 – Kattegat (contract §19.10). All of them return null while the village / wallet is not there. ──
      // Teleports next to a place of the trading village, facing it: 'square' (default) | 'stone' | 'pier' | 'gate'
      // (index = which gate, 0 = land side) | an NPC id ('smith' | 'stable' | 'inn' | 'captain': ≈ 1.8 m in front of him,
      // on the pier deck for the captain). Returns the new position.
      village(spot = 'square', index = 0) {
        const v = LOOP_village(), p = G.player;
        if (!v || !p || !p.pos) return null;
        const s = LOOP_villageSpot(v, spot, index);
        if (!s) return null;
        const at = G.debug.tp(s.x, s.z);
        const dx = s.tx - p.pos.x, dz = s.tz - p.pos.z;
        if (dx * dx + dz * dz > 1e-6) { const a = Math.atan2(dx, dz); p.yaw = a; p.camYaw = a; }
        return at;
      },

      // Puts n Hacksilber into the purse (n < 0 takes it out, never below 0). Returns the new total.
      silver(n = 100) {
        const c = G.craft;
        if (!c || typeof c.silver !== 'number') return null;
        n = Math.trunc(LOOP_num(+n, 0));
        if (n > 0 && typeof c.addSilver === 'function') c.addSilver(n, LOOP_SILENT);
        else if (n < 0 && c.silver > 0 && typeof c.spendSilver === 'function') c.spendSilver(Math.min(-n, c.silver));
        return c.silver;
      },

      // Fulfils the requirement of the quest in a slot (0 hunt, 1 gather, 2 tame — or the category name / the uid):
      // hunt / tame counters jump to the goal, gather quests get the missing goods into the bag. Does not hand it in
      // (that is the quest stone / G.craft.claimQuests()). Returns { slot, uid, cat, target, have, need, ready }.
      quest(slot = 0) {
        const c = G.craft;
        if (!c || !Array.isArray(c.quests)) return null;
        let i = -1;
        if (typeof slot === 'string') {
          i = LOOP_QUEST_CATS.indexOf(slot);
          for (let k = 0; i < 0 && k < c.quests.length; k++) if (c.quests[k] && c.quests[k].uid === slot) i = k;
        } else i = Math.floor(LOOP_num(+slot, -1));
        const q = i >= 0 && i < c.quests.length ? c.quests[i] : null;
        if (!q) return null;
        if (typeof c.completeQuest === 'function') c.completeQuest(i);
        else if (q.cat === 'gather') {
          const miss = q.need - G.inv.count(q.target);
          if (miss > 0 && ITEMS[q.target]) G.inv.add(q.target, miss);
        } else {
          q.have = q.need;
          G.events.emit('questsChanged');
        }
        const pr = typeof c.questProgress === 'function' ? c.questProgress(q) : null;
        return { slot: i, uid: q.uid, cat: q.cat, target: q.target, have: pr ? pr.have : q.have, need: pr ? pr.need : q.need,
          ready: pr ? !!pr.ready : q.have >= q.need };
      },

      // ── extras (not in the contract; handy for tests) ──────────────────────────────────────
      // Starts a mead / stew buff ('berserker' | 'skald') for some seconds. Returns the seconds left (null: no buffs).
      buff(id = 'berserker', seconds = 60) {
        const c = G.craft;
        if (!c || typeof c.applyBuff !== 'function') return null;
        c.applyBuff(id, Math.max(1, LOOP_num(+seconds, 60)));
        return typeof c.buffLeft === 'function' ? c.buffLeft(id) : null;
      },

      // Spawns a wild alpha beast near the player (a plain animal in a build without alphas). Returns the Creature.
      alpha(species = 'wolf', dx = 8, dz = 0) {
        if (!LOOP_species(species) || !G.creatures) return null;
        const p = G.player.pos;
        return G.creatures.spawn(species, p.x + LOOP_num(+dx, 8), p.z + LOOP_num(+dz, 0), { alpha: true });
      },

      // Spawns a tamed (and, if rideable, saddled) companion near the player. v6: every species of CREATURE_DEFS (the
      // creature system saddles only species with a saddle: the Fels-Troll stays unsaddled); unknown species → null.
      tame(species, dx = 5, dz = 0) {
        if (!LOOP_species(species) || !G.creatures) return null;
        const p = G.player.pos;
        return G.creatures.spawn(species, p.x + LOOP_num(+dx, 5), p.z + LOOP_num(+dz, 0), { tamed: true, saddled: true, level: 5 });
      },

      // A JSON-friendly snapshot of the game state.
      state() {
        const p = G.player, w = G.world, st = G.state, out = {
          ready: st.ready, started: st.started, paused: st.paused, menuOpen: st.menuOpen,
          frames: loop.frameCount, steps: loop.stepCount, fps: Math.round(loop.fps * 10) / 10, errors: loop.errors.slice()
        };
        if (w) { out.time = w.time; out.day = w.day; out.clock = w.timeString(); }
        if (p && p.pos) {
          const x = p.pos.x, y = p.pos.y, z = p.pos.z;
          out.player = {
            x, y, z, hp: p.hp, stamina: p.stamina, hunger: p.hunger, thirst: p.thirst, dead: !!p.dead,
            onGround: !!p.onGround, swimming: !!p.swimming, mounted: !!p.mount, inBoat: !!p.boat,
            ground: w ? w.getHeight(x, z) : null, biome: w ? w.getBiome(x, z) : null, water: w ? w.isWater(x, z) : null
          };
        }
        const c = G.craft;
        if (c) {
          out.level = c.level;
          if (typeof c.silver === 'number') out.silver = c.silver;
          if (Array.isArray(c.quests)) {
            out.quests = c.quests.map((q) => {
              if (!q) return null;
              const pr = typeof c.questProgress === 'function' ? c.questProgress(q) : null;
              return { uid: q.uid, cat: q.cat, target: q.target, have: pr ? pr.have : q.have, need: q.need, ready: pr ? !!pr.ready : q.have >= q.need };
            });
          }
          if (typeof c.buffLeft === 'function') out.buffs = { berserker: c.buffLeft('berserker'), skald: c.buffLeft('skald') };
        }
        const v = LOOP_village();
        if (v) {
          out.village = { x: v.x, z: v.z };
          if (p && p.pos && typeof w.inSafeZone === 'function') out.village.safe = !!w.inSafeZone(p.pos.x, p.pos.z);
        }
        if (G.creatures) { out.creatures = G.creatures.list.length; out.tamed = G.creatures.tamedList().length; }
        if (G.building) out.pieces = G.building.pieces.length;
        if (G.boats) out.boats = G.boats.list.length;
        // v5: mana + talent points
        if (p && typeof p.mana === 'number') {
          out.mana = Math.round(p.mana * 10) / 10;
          if (typeof p.maxMana === 'function') out.maxMana = p.maxMana();
        }
        const mg = G.magic;
        if (mg && typeof mg.pointsAvailable === 'function') {
          try { out.talentPoints = mg.pointsAvailable(); } catch (err) { /* magic not ready */ }
        }
        // v6 (§23.20): carried weight (worn gear excluded), capacity, gear armour (before the cap), the active companion
        if (p && p.pos) {
          let wt = typeof p.carryWeight === 'function' ? p.carryWeight() : NaN;            // fresh (P.weight is refreshed lazily)
          if (!LOOP_fin(wt)) wt = LOOP_fin(p.weight) ? p.weight : (G.inv && typeof G.inv.weight === 'function' ? G.inv.weight() : NaN);
          out.weight = LOOP_fin(wt) ? Math.round(wt * 1000) / 1000 : null;
          out.carry = p.attr && LOOP_fin(p.attr.carry) ? p.attr.carry : null;
          out.armor = p.gear && LOOP_fin(p.gear.armor) ? Math.round(p.gear.armor * 10000) / 10000 : null;
        }
        const cr = G.creatures;
        let comp = null;
        if (cr && typeof cr.activeCompanion === 'function') {
          try { comp = cr.activeCompanion(); } catch (err) { comp = null; }
        }
        out.stance = comp && typeof comp.stance === 'string' ? comp.stance : null;
        out.companion = comp ? {
          id: comp.id, species: comp.species, name: typeof comp.displayName === 'function' ? comp.displayName() : comp.name,
          level: comp.level, xp: LOOP_fin(comp.xp) ? comp.xp : null, stance: out.stance, mode: comp.mode || null, elem: comp.elem || null,
          hp: LOOP_fin(comp.hp) ? Math.round(comp.hp * 10) / 10 : null, ridden: !!(p && p.mount === comp), saddled: !!comp.saddled,
          armor: comp.armor || null
        } : null;
        return out;
      },

      // ── v4 (contract §21.13) ──────────────────────────────────────────────────────────────────
      // A tamed level-5 animal of an ELEMENTALS species (horse | bear | mammoth | wolf) near the player, bound into its
      // elemental form without tribute and summoned (another summoned elemental is dismissed first). Returns the
      // Creature or null (unknown species / no elementals in this build).
      elemental(species = 'horse', dx = 4, dz = 0) {
        const cr = G.creatures, p = G.player;
        if (!cr || typeof cr.spawn !== 'function' || !p || !p.pos) return null;
        if (typeof ELEMENTALS === 'undefined' || !ELEMENTALS || typeof CREATURE_DEFS === 'undefined') return null;
        const F = ELEMENTALS[species];
        if (!F || !F.id || !CREATURE_DEFS[species]) return null;
        const c = cr.spawn(species, p.pos.x + LOOP_num(+dx, 4), p.pos.z + LOOP_num(+dz, 0), { tamed: true, level: 5 });
        if (!c) return null;
        if (typeof cr.summonedElemental === 'function' && typeof cr.dismissElemental === 'function') {
          const cur = cr.summonedElemental();
          if (cur && cur !== c) cr.dismissElemental(cur);
        }
        if (typeof c.setElem === 'function') c.setElem(F.id, false);
        else c.elem = F.id;
        if (LOOP_fin(c.maxHp)) c.hp = c.maxHp;
        G.events.emit('elementalsChanged');
        G.events.emit('creaturesChanged');
        return c;
      },

      // Teleports 3.5 m in front of the village rune altar (within its [E] reach), facing it. Returns the position or
      // null (no altar in this build).
      altar() {
        const v = LOOP_village(), p = G.player;
        const a = v ? LOOP_point(v.altar) : null;
        if (!a || !p || !p.pos) return null;
        const yaw = LOOP_num(a.yaw, 0);
        const at = G.debug.tp(a.x + Math.sin(yaw) * 3.5, a.z + Math.cos(yaw) * 3.5);
        const dx = a.x - p.pos.x, dz = a.z - p.pos.z;
        if (dx * dx + dz * dz > 1e-6) { const f = Math.atan2(dx, dz); p.yaw = f; p.camYaw = f; }
        return at;
      },

      // Reveals the whole chart (fog of war). Returns the explored share 0..1 (null: no fog in this build).
      revealAll() {
        const m = G.minimap;
        if (!m) return null;
        if (typeof m.revealAll === 'function') m.revealAll();
        else if (typeof m.revealAt === 'function') m.revealAt(0, 0, WORLD_SIZE);   // a disc that covers the whole ±550 m chart
        else return null;
        return typeof m.exploredShare === 'function' ? m.exploredShare() : 1;
      },

      // [slotInfo(0), slotInfo(1), slotInfo(2), slotInfo(3)] (summary | null each)
      slots() {
        const s = G.save, out = [];
        for (let i = 0; i <= 3; i++) out.push(s && typeof s.slotInfo === 'function' ? s.slotInfo(i) : null);
        return out;
      },

      // ── v5 – rune magic (contract §22.18). All of them return null while G.magic / the village data is missing. ──
      // Levels up to `level` (never down), gives + equips an iron rune staff (unless one is equipped already), 6 rune
      // tomes and 1 of each socket rune, fills the mana. Returns G.magic.
      mage(level = 40) {
        const m = G.magic, c = G.craft;
        if (!m || !c) return null;
        const want = Math.max(1, Math.floor(LOOP_num(+level, 40)));
        if (LOOP_fin(c.level) && c.level < want) G.debug.levelUp(want - c.level);
        if (!(m.staff && m.staff.id === 'rune_staff_iron') && typeof m.equipStaff === 'function' && ITEMS.rune_staff_iron) {
          if (G.debug.give('rune_staff_iron', 1) > 0) {
            const i = G.inv.firstIndexOf('rune_staff_iron');
            if (i >= 0) m.equipStaff(i);
          }
        }
        if (ITEMS.rune_tome) G.debug.give('rune_tome', 6);
        const runes = ['rune_thunder', 'rune_frost', 'rune_soul'];
        for (let i = 0; i < runes.length; i++) if (ITEMS[runes[i]]) G.debug.give(runes[i], 1);
        G.debug.manaFull();
        return m;
      },

      // Learns talents in order through G.magic.learn() — one rank per entry; 'th_wrath:5' (or an object
      // { th_wrath: 5 }) learns up to that rank. Missing talent points are bought with level-ups. Stops at the first
      // refusal. Returns { ok, learned, levels, failed: [{ id, code, reason }] }.
      learn(ids) {
        const m = G.magic, c = G.craft;
        if (!m || typeof m.learn !== 'function' || !c) return null;
        const list = [];
        if (Array.isArray(ids)) { for (let i = 0; i < ids.length; i++) list.push(String(ids[i])); }
        else if (ids && typeof ids === 'object') { for (const k in ids) list.push(k + ':' + ids[k]); }
        else if (ids !== undefined && ids !== null) list.push(String(ids));
        const out = { ok: true, learned: 0, levels: 0, failed: [] };
        const lv0 = c.level;
        for (let i = 0; i < list.length && out.ok; i++) {
          let id = list[i], upto = 0;
          const k = id.indexOf(':');
          if (k > 0) { upto = Math.max(0, Math.floor(LOOP_num(+id.slice(k + 1), 0))); id = id.slice(0, k); }
          const times = upto > 0 && typeof m.rank === 'function' ? Math.max(0, upto - m.rank(id)) : 1;
          for (let n = 0; n < times; n++) {
            let r = m.learn(id);
            for (let g = 0; g < 4 && r && !r.ok && r.code === 'points'; g++) {
              const before = c.level;
              G.debug.levelUp(1);
              if (c.level === before) break;                   // level cap: no more points to get
              r = m.learn(id);
            }
            if (r && r.ok) { out.learned++; continue; }
            out.ok = false;
            out.failed.push({ id, code: r ? r.code : 'unknown', reason: r ? r.reason : '' });
            break;
          }
        }
        out.levels = c.level - lv0;
        return out;
      },

      // Teleports 2.0 m in front of the Runen-Gelehrter (within his [E] reach), facing him. Returns the position | null.
      scholar() {
        const v = LOOP_village();
        return v ? LOOP_tpFront(v.scholar, 2.0) : null;
      },

      // Teleports 3.0 m in front of the sealed rune portal (inside its [E] zone), facing it. Returns the position | null.
      portal() {
        const v = LOOP_village();
        return v ? LOOP_tpFront(v.portal, 3.0) : null;
      },

      // A wild level-1 creature `dist` m along the camera forward (another direction close to it when that spot is
      // water, inside the village or blocked), idle, and the camera aimed at its body centre (crosshair ray through it).
      // Runs a few simulation steps for the camera; the creature is held in place meanwhile. Returns the Creature | null.
      spellTarget(species = 'boar', dist = 12) {
        return front(species, dist, { level: 1 }, true);
      },

      // ── v6 (contract §23.20) ──────────────────────────────────────────────────────────────────
      // Adds n items with instance data (up 1..5 / gem, validated through GEAR.cleanInst: an id that cannot carry it gets
      // a plain stack). Gear never stacks → n separate slots. Returns the number actually added.
      giveInst(id, inst, n = 1) {
        if (!ITEMS[id] || !G.inv) return 0;
        n = Math.floor(LOOP_num(+n, 1));
        if (!(n > 0)) return 0;
        const o = inst && typeof inst === 'object' ? inst : {};
        let up = Math.floor(LOOP_num(+o.up, 0)), gem = typeof o.gem === 'string' && o.gem ? o.gem : null;
        if (LOOP_gear('cleanInst')) { const c = GEAR.cleanInst(id, up, gem); up = c && c.up > 0 ? c.up | 0 : 0; gem = c && c.gem ? c.gem : null; }
        if (!(up > 0) && !gem) return G.debug.give(id, n);
        const s = { id, count: n };
        if (up > 0) s.up = up;
        if (gem) s.gem = gem;
        const left = typeof G.inv.addSlot === 'function' ? G.inv.addSlot(s) : G.inv.add(id, n, s);
        return n - LOOP_num(left, 0);
      },

      // Gives + equips the pieces of a GEAR.SETS set (the rune set's cloak included) and the tier's shield
      // (`<set>_shield` when it exists: iron / steel / rune), each at upgrade level `up` (pieces that cannot be upgraded
      // stay +0). A piece already worn exactly like that is skipped; a worn different piece goes back into the bag.
      // Returns P.gear (current right after the call) or null (no such set / no v6 player).
      gear(set = 'steel', up = 0) {
        const p = G.player;
        if (!LOOP_gear('slotOf') || !GEAR.SETS || !p || typeof p.equipFromInventory !== 'function' || !p.equip || !G.inv) return null;
        const S = GEAR.SETS[set];
        if (!S || !Array.isArray(S.members)) return null;
        const want = clamp(Math.floor(LOOP_num(+up, 0)), 0, LOOP_num(GEAR.UP_MAX, 5));
        const ids = S.members.slice();
        const sh = set + '_shield';
        if (ITEMS[sh] && GEAR.slotOf(sh) === 'shield') ids.push(sh);
        for (let k = 0; k < ids.length; k++) {
          const id = ids[k], slot = ITEMS[id] ? GEAR.slotOf(id) : null;
          if (!slot) continue;
          const u = LOOP_gear('cleanInst') ? (GEAR.cleanInst(id, want, null).up | 0) : 0;
          const m = p.equipMeta ? p.equipMeta[slot] : null;
          if (p.equip[slot] === id && (m ? m.up | 0 : 0) === u && !(m && m.gem)) continue;
          if (G.debug.giveInst(id, u > 0 ? { up: u } : null, 1) < 1) continue;          // bag full
          const sl = G.inv.slots;
          let at = -1;
          for (let i = sl.length - 1; i >= 0; i--) {
            const s = sl[i];
            if (s && s.id === id && (s.up | 0) === u && !s.gem) { at = i; break; }
          }
          if (at >= 0) p.equipFromInventory(at);
        }
        return p.gear || null;                                      // equipFromInventory recomputes P.gear at once (§23.9)
      },

      // Teleports next to the nearest alive node of an ore type ('ore_copper' | 'copper' | 'ore_tin' | 'ore_silver' |
      // 'ore_rune' | 'iron' | 'rock'): LOOP_ORE_GAP m from its surface on the side the viking comes from (another side
      // when that one is water, too steep or blocked), facing it. Returns the node or null.
      ore(type = 'ore_copper') {
        const w = G.world, p = G.player;
        if (!w || !Array.isArray(w.nodes) || !p || !p.pos) return null;
        const t = LOOP_oreType(type);
        let best = null, bd = Infinity;
        for (let i = 0; i < w.nodes.length; i++) {
          const n = w.nodes[i];
          if (!n || n.type !== t || !n.alive || !n.pos) continue;
          const dx = n.pos.x - p.pos.x, dz = n.pos.z - p.pos.z, d2 = dx * dx + dz * dz;
          if (d2 < bd) { bd = d2; best = n; }
        }
        if (!best) return null;
        const nx = best.pos.x, nz = best.pos.z, ny = LOOP_num(best.pos.y, LOOP_groundY(nx, nz));
        const r = LOOP_num(best.radius, 0.6) + LOOP_ORE_GAP;
        let base = Math.atan2(p.pos.x - nx, p.pos.z - nz);
        if (!LOOP_fin(base) || bd < 1e-6) base = 0;
        let sx = nx + Math.sin(base) * r, sz = nz + Math.cos(base) * r;
        for (let i = 0; i < LOOP_TARGET_TRY.length; i++) {
          const a = base + LOOP_TARGET_TRY[i];
          const x = nx + Math.sin(a) * r, z = nz + Math.cos(a) * r;
          const h = LOOP_groundY(x, z);
          if (!(h > WATER_LEVEL + 0.2)) continue;
          if (typeof w.isWater === 'function' && w.isWater(x, z)) continue;
          if (ny === ny && Math.abs(h - ny) > 1.5) continue;                             // pick reach: dy ∈ [−2.6, 2.2]
          if (LOOP_blocked(x, h, z)) continue;                                           // another rock / tree / piece there
          sx = x; sz = z;
          break;
        }
        G.debug.tp(sx, sz);
        const dx = nx - p.pos.x, dz = nz - p.pos.z;
        if (dx * dx + dz * dz > 1e-6) { const f = Math.atan2(dx, dz); p.yaw = f; p.camYaw = f; }
        return best;
      },

      // Teleports LOOP_SMITH_DIST m in front of Brokk Eisenhand (Waffenschmied, npc id 'smith'), facing him. Returns the
      // position or null (no village).
      smith() {
        const v = LOOP_village(), p = G.player;
        if (!v || !p || !p.pos) return null;
        const s = LOOP_villageSpot(v, 'smith', 0, LOOP_SMITH_DIST);
        if (!s) return null;
        const at = G.debug.tp(s.x, s.z);
        const dx = s.tx - p.pos.x, dz = s.tz - p.pos.z;
        if (dx * dx + dz * dz > 1e-6) { const a = Math.atan2(dx, dz); p.yaw = a; p.camYaw = a; }
        return at;
      },

      // A WILD creature of any species `dist` m in front of the camera (spot rules and camera aim as spellTarget). opts:
      // { level, alpha, yaw, name } go to spawn() (no level → the species' own wild level roll); { aim: false } skips the
      // camera aim (no simulation steps). Returns the Creature or null.
      beast(species = 'wolf', dist = 12, opts) {
        const o = opts && typeof opts === 'object' ? opts : null, so = {};
        for (let i = 0; o && i < LOOP_BEAST_KEYS.length; i++) {
          const k = LOOP_BEAST_KEYS[i];
          if (o[k] !== undefined && o[k] !== null) so[k] = o[k];
        }
        return front(species, dist, so, !(o && o.aim === false));
      },

      // Drops a loot bag LOOP_BAG_FRONT m in front of the viking (G.world.dropBag; a bag within 2.5 m with room takes the
      // items). items: [{ id, count, up?, gem? } | [id, count] | id, …] (default 5× Stein). Returns the bag or null.
      bag(items) {
        const w = G.world, p = G.player;
        if (!w || typeof w.dropBag !== 'function' || !p || !p.pos) return null;
        const list = LOOP_bagItems(items);
        if (!list.length) return null;
        const yaw = LOOP_num(p.yaw, 0);
        const x = p.pos.x + Math.sin(yaw) * LOOP_BAG_FRONT, z = p.pos.z + Math.cos(yaw) * LOOP_BAG_FRONT;
        try { return w.dropBag(x, p.pos.y, z, list) || null; } catch (err) { return null; }
      },

      // Fills the mana pool (player.maxMana()). Returns the mana value.
      manaFull() {
        const p = G.player;
        if (!p) return null;
        const max = typeof p.maxMana === 'function' ? p.maxMana() : 100;
        if (typeof p.addMana === 'function') p.addMana(max + 1);
        else p.mana = max;
        return p.mana;
      },

      showStats(on = true) { return loop.showStats(on); }
    };

    // v5 spellTarget / v6 beast: a wild creature `dist` m along the camera forward (another direction close to it when
    // that spot is water, inside the village or blocked), idle, held in place; `aim` → the camera aimed at its body centre.
    function front(species, dist, spawnOpts, aim) {
      const cr = G.creatures, p = G.player, w = G.world;
      if (!cr || typeof cr.spawn !== 'function' || !p || !p.pos || !w) return null;
      if (!LOOP_species(species)) return null;
      dist = clamp(LOOP_num(+dist, 12), 2, 80);
      const base = LOOP_num(p.camYaw, LOOP_num(p.yaw, 0));
      let bx = NaN, bz = NaN;
      for (let i = 0; i < LOOP_TARGET_TRY.length; i++) {
        const a = base + LOOP_TARGET_TRY[i];
        const x = p.pos.x + Math.sin(a) * dist, z = p.pos.z + Math.cos(a) * dist;
        const h = LOOP_groundY(x, z);
        if (!(h > WATER_LEVEL + 0.3)) continue;
        if (typeof w.isWater === 'function' && w.isWater(x, z)) continue;
        if (typeof w.inSafeZone === 'function' && w.inSafeZone(x, z)) continue;
        if (LOOP_blocked(x, h, z)) continue;
        bx = x; bz = z;
        break;
      }
      if (!(bx === bx)) { bx = p.pos.x + Math.sin(base) * dist; bz = p.pos.z + Math.cos(base) * dist; }
      const c = cr.spawn(species, bx, bz, spawnOpts);
      if (!c) return null;
      const cx = c.pos.x, cy = c.pos.y, cz = c.pos.z;     // (spawn may have moved it out of the village)
      const hold = () => {
        c.pos.set(cx, cy, cz);
        c.state = 'idle'; c.sub = ''; c.target = null; c.speed = 0; c.stateT = 10;
        if (typeof c.kx === 'number') { c.kx = 0; c.kz = 0; }
      };
      hold();
      const def = CREATURE_DEFS[species];
      const ty = cy + LOOP_num(c.hgt, LOOP_num(def.height, 1.4)) * 0.55;   // body centre as 60-combat aims at it
      const f = Math.atan2(cx - p.pos.x, cz - p.pos.z);
      p.yaw = f; p.camYaw = f;
      if (!aim || !G.state.ready || G.state.paused || typeof p.getAimOrigin !== 'function' || typeof p.getAimDir !== 'function') return c;
      loop.step(1 / 30); hold();
      loop.step(1 / 30); hold();
      const o = aimO, d = aimD;
      for (let i = 0; i < 40; i++) {
        p.getAimOrigin(o); p.getAimDir(d);
        const tx = cx - o.x, tyy = ty - o.y, tz = cz - o.z, tl = Math.sqrt(tx * tx + tyy * tyy + tz * tz);
        if (!(tl > 0.05)) break;
        let dy = Math.atan2(tx, tz) - Math.atan2(d.x, d.z);
        while (dy > Math.PI) dy -= 2 * Math.PI;
        while (dy < -Math.PI) dy += 2 * Math.PI;
        const de = Math.asin(clamp(tyy / tl, -1, 1)) - Math.asin(clamp(d.y, -1, 1));
        if (Math.sqrt(dy * dy + de * de) < 0.003) break;
        p.camYaw += dy;
        p.camPitch = clamp(LOOP_num(p.camPitch, 0.24) - de, -0.65, 1.25);
        p.yaw = p.camYaw;
        loop.step(1 / 30); hold();
      }
      return c;
    }
  }
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// bootstrap
// ─────────────────────────────────────────────────────────────────────────────────────────────
try {
  G.audio = new AudioEngine();
  G.world = new WorldGenerator();
  G.craft = new CraftingAndSkillSystem();
  G.player = new PlayerController();
  G.creatures = new MountAndTamingSystem();
  G.boats = new BoatSystem();
  G.combat = new CombatSystem();
  // v5 (§22.18): rune magic right after combat. Optional: a build without 65-magic (or a throwing constructor) still
  // starts — G.magic stays null and every caller guards it.
  try { G.magic = typeof RuneMagicSystem === 'function' ? new RuneMagicSystem() : null; }
  catch (LOOP_magicErr) { G.magic = null; console.error('[Loop] constructing the rune magic failed – the game runs without it:', LOOP_magicErr); }
  G.building = new BuildingSystem();
  G.minimap = new MinimapRenderer();
  G.ui = new UIManager();
  G.save = new SaveSystem();
  G.loop = new GameLoop();
} catch (LOOP_bootErr) {
  console.error('[Loop] constructing the systems failed:', LOOP_bootErr);
  LOOP_status('Der Start ist fehlgeschlagen (' + LOOP_INIT_LABEL.systems + '): ' + LOOP_errText(LOOP_bootErr) +
    ' – Details stehen in der Browser-Konsole (F12). Bitte lade die Seite neu.', true);
}

if (G.loop && await G.loop.init()) G.loop.run();
