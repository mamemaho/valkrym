// VALKRYM — 00-core.js
// Shared foundation: constants, math/noise utilities, EventBus, Inventory, InputManager, procedural canvas textures,
// the shared material cache (Mats), all game data tables and the global context G.
// TAG for private top-level helpers: CORE_

// ─────────────────────────────────────────────────────────────────────────────────────────────
// 4.1 Constants
// ─────────────────────────────────────────────────────────────────────────────────────────────
const WORLD_SIZE = 1100;            // terrain mesh edge (m)
const WORLD_RADIUS = 440;           // approx. island radius (m)
const WATER_LEVEL = 0;              // sea level (m)
const DAY_LENGTH = 1320;            // real seconds per full day/night cycle (22 min; the world runs the clock at a
                                    // variable rate: ~70 % bright day, ~30 % twilight + night – see 20-world.js)
const SAVE_KEY = 'valkrym_save_v1';

// ─────────────────────────────────────────────────────────────────────────────────────────────
// 4.2 Math / utils
// ─────────────────────────────────────────────────────────────────────────────────────────────
const CORE_TAU = Math.PI * 2;

function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

function lerp(a, b, t) { return a + (b - a) * t; }

function smoothstep(a, b, x) {
  if (a === b) return x < a ? 0 : 1;
  let t = (x - a) / (b - a);
  t = t < 0 ? 0 : (t > 1 ? 1 : t);
  return t * t * (3 - 2 * t);
}

// Frame-rate independent exponential smoothing: moves cur towards target; lambda = sharpness (1/s).
function damp(cur, target, lambda, dt) {
  if (!(dt > 0) || !(lambda > 0)) return cur;
  return cur + (target - cur) * (1 - Math.exp(-lambda * dt));
}

// Signed shortest angular distance b − a, in −π..π.
function angleDiff(a, b) {
  let d = (b - a) % CORE_TAU;
  if (d > Math.PI) d -= CORE_TAU;
  else if (d < -Math.PI) d += CORE_TAU;
  return d;
}

function angleLerp(a, b, t) { return a + angleDiff(a, b) * t; }

function rand(a = 0, b = 1) { return a + Math.random() * (b - a); }

function randInt(a, b) {
  a = Math.ceil(a); b = Math.floor(b);
  return a + Math.floor(Math.random() * (b - a + 1));
}

function pick(arr) { return arr && arr.length ? arr[(Math.random() * arr.length) | 0] : undefined; }

// Deterministic PRNG (mulberry32). Seed may be a number or a string.
class SeededRNG {
  constructor(seed = 1) {
    let s = 0;
    if (typeof seed === 'string') {
      s = 2166136261;
      for (let i = 0; i < seed.length; i++) s = Math.imul(s ^ seed.charCodeAt(i), 16777619);
    } else {
      s = Number.isFinite(seed) ? Math.floor(seed) : 1;
    }
    this.seed = s >>> 0;
    this.state = (s ^ 0x6d2b79f5) >>> 0;
    // warm-up so that neighbouring seeds decorrelate immediately
    this.next(); this.next();
  }
  next() {
    let t = (this.state = (this.state + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a = 0, b = 1) { return a + this.next() * (b - a); }
  int(a, b) {
    a = Math.ceil(a); b = Math.floor(b);
    return a + Math.floor(this.next() * (b - a + 1));
  }
  pick(arr) { return arr && arr.length ? arr[(this.next() * arr.length) | 0] : undefined; }
  chance(p) { return this.next() < p; }
}

// Integer lattice hash → 0..1 (murmur-style finalizer).
function CORE_hashInt(xi, zi, s) {
  let h = Math.imul(xi, 0x27d4eb2d) ^ Math.imul(zi, 0x165667b1) ^ Math.imul(s + 0x9e3779b9, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

// Deterministic hash of a 2D coordinate → 0..1. Integer inputs hash the lattice point; fractional parts are mixed in too.
function hash2(x, z, seed = 0) {
  const xi = Math.floor(x), zi = Math.floor(z);
  let s = seed | 0;
  const fx = x - xi, fz = z - zi;
  if (fx > 0) s ^= (fx * 4294967296) | 0;
  if (fz > 0) s = Math.imul(s ^ ((fz * 4294967296) | 0), 0x01000193);
  return CORE_hashInt(xi | 0, zi | 0, s);
}

// Smooth value noise → 0..1 (quintic interpolation of lattice hashes).
function valueNoise2(x, z, seed = 0) {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return 0.5;
  const xf = Math.floor(x), zf = Math.floor(z);
  const tx = x - xf, tz = z - zf;
  const xi = xf | 0, zi = zf | 0, s = seed | 0;
  const u = tx * tx * tx * (tx * (tx * 6 - 15) + 10);
  const v = tz * tz * tz * (tz * (tz * 6 - 15) + 10);
  const a = CORE_hashInt(xi, zi, s), b = CORE_hashInt(xi + 1, zi, s);
  const c = CORE_hashInt(xi, zi + 1, s), d = CORE_hashInt(xi + 1, zi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

// Fractal Brownian motion of value noise → ~0..1 (normalised, centred around 0.5).
function fbm2(x, z, octaves = 4, seed = 0) {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return 0.5;
  const n = octaves < 1 ? 1 : (octaves > 10 ? 10 : octaves | 0);
  const s = seed | 0;
  let sum = 0, amp = 0.5, norm = 0, px = x, pz = z;
  for (let i = 0; i < n; i++) {
    sum += amp * valueNoise2(px, pz, s + i * 101);
    norm += amp;
    amp *= 0.5;
    // next octave: rotate (~37°), scale and offset → hides the axis-aligned lattice of value noise
    const nx = (0.8 * px - 0.6 * pz) * 2.03 + 17.31;
    pz = (0.6 * px + 0.8 * pz) * 2.03 - 9.73;
    px = nx;
  }
  return sum / norm;
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// 4.3 EventBus
// ─────────────────────────────────────────────────────────────────────────────────────────────
class EventBus {
  constructor() { this._map = new Map(); }

  // Subscribes fn to an event. Returns an unsubscribe function (convenience).
  on(name, fn) {
    if (typeof fn !== 'function') return CORE_noop;
    const list = this._map.get(name);
    // copy-on-write: an emit that is currently iterating keeps its own (old) array → no per-emit allocation
    this._map.set(name, list ? list.concat(fn) : [fn]);
    return () => this.off(name, fn);
  }

  once(name, fn) {
    const wrap = (payload) => { this.off(name, wrap); fn(payload); };
    return this.on(name, wrap);
  }

  off(name, fn) {
    const list = this._map.get(name);
    if (!list) return;
    const i = list.indexOf(fn);
    if (i < 0) return;
    if (list.length === 1) this._map.delete(name);
    else { const copy = list.slice(); copy.splice(i, 1); this._map.set(name, copy); }
  }

  emit(name, payload) {
    const list = this._map.get(name);
    if (!list) return;
    for (let i = 0; i < list.length; i++) {
      try { list[i](payload); }
      catch (err) { console.error('[EventBus] listener for "' + name + '" failed:', err); }
    }
  }
}

function CORE_noop() {}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// 4.4 Inventory
// ─────────────────────────────────────────────────────────────────────────────────────────────
// v5 (§22.7): staff right after the weapons, runes and tomes between the resources and the currency
const CORE_TYPE_ORDER = { tool: 0, weapon: 1, staff: 1.5, ammo: 2, shield: 3, armor: 4, saddle: 5, food: 6, drink: 7, resource: 8,
  rune: 8.4, tome: 8.6, currency: 9 };

// Sort rank of an item id: known types by CORE_TYPE_ORDER, known items of an unlisted type after them, unknown ids last.
function CORE_typeRank(id) {
  const def = ITEMS[id];
  if (!def) return 99;
  const r = CORE_TYPE_ORDER[def.type];
  return typeof r === 'number' ? r : 50;
}

// The wallet behind the currency redirect (§19.2): G.craft once it offers addCurrency(), else null
// (core alone in the harness, or before the bootstrap) — then currency behaves like any stackable item.
function CORE_wallet() {
  const w = G.craft;
  return w && typeof w.addCurrency === 'function' ? w : null;
}

class Inventory {
  constructor(size, owner = null) {
    this.size = Math.max(1, Math.floor(size) || 1);
    this.owner = owner;
    this.slots = new Array(this.size).fill(null);     // Array<{id, count} | null>
    // If > 0, the first `hotbarSize` slots are a hotbar: new stacks of non-hand items (resources, ammo, armor …)
    // prefer the backpack slots behind it, hand items / food prefer the hotbar. Purely a placement preference.
    this.hotbarSize = 0;
  }

  _changed() { if (G.events) G.events.emit('invChanged', this); }

  _valid(i) { return Number.isInteger(i) && i >= 0 && i < this.size; }

  get(index) { return this._valid(index) ? this.slots[index] : null; }

  // Adds items; returns the leftover that did not fit (0 = everything added).
  add(id, count = 1) {
    const def = ITEMS[id];
    count = Math.floor(count);
    if (!(count > 0)) return 0;
    if (!def) { console.warn('[Inventory] unknown item id "' + id + '"'); return count; }
    // Currency never occupies a slot: it goes straight into the wallet (which emits 'walletChanged' itself).
    if (def.type === 'currency') {
      const wallet = CORE_wallet();
      if (wallet) { wallet.addCurrency(id, count); return 0; }
    }
    const max = def.stack > 0 ? def.stack : 1;
    const slots = this.slots;
    let left = count;
    // 1) top up existing stacks
    if (max > 1) {
      for (let i = 0; i < this.size && left > 0; i++) {
        const s = slots[i];
        if (s && s.id === id && s.count < max) {
          const n = Math.min(max - s.count, left);
          s.count += n; left -= n;
        }
      }
    }
    // 2) new stacks in empty slots (two passes when a hotbar preference applies)
    if (left > 0) {
      const hb = Math.min(this.hotbarSize | 0, this.size);
      const handItem = def.type === 'tool' || def.type === 'weapon' || def.type === 'food' || def.type === 'drink';
      const firstFrom = hb > 0 && !handItem ? hb : 0;
      for (let pass = 0; pass < 2 && left > 0; pass++) {
        const from = pass === 0 ? firstFrom : 0;
        const to = pass === 0 ? this.size : firstFrom;
        for (let i = from; i < to && left > 0; i++) {
          if (!slots[i]) {
            const n = Math.min(max, left);
            slots[i] = { id, count: n }; left -= n;
          }
        }
      }
    }
    if (left !== count) this._changed();
    return left;
  }

  // How many items of this id would still fit (currency: unlimited – the wallet takes it).
  spaceFor(id) {
    const def = ITEMS[id];
    if (!def) return 0;
    if (def.type === 'currency' && CORE_wallet()) return Infinity;
    const max = def.stack > 0 ? def.stack : 1;
    let space = 0;
    for (let i = 0; i < this.size; i++) {
      const s = this.slots[i];
      if (!s) space += max;
      else if (s.id === id && max > 1) space += Math.max(0, max - s.count);
    }
    return space;
  }

  canAdd(id, count = 1) { return this.spaceFor(id) >= count; }

  freeSlots() {
    let n = 0;
    for (let i = 0; i < this.size; i++) if (!this.slots[i]) n++;
    return n;
  }

  _removeRaw(id, count) {
    // take from the back first so hotbar stacks survive longest
    for (let i = this.size - 1; i >= 0 && count > 0; i--) {
      const s = this.slots[i];
      if (s && s.id === id) {
        const n = Math.min(s.count, count);
        s.count -= n; count -= n;
        if (s.count <= 0) this.slots[i] = null;
      }
    }
  }

  // Removes items; returns false (and changes nothing) if there are not enough.
  remove(id, count = 1) {
    count = Math.floor(count);
    if (!(count > 0)) return true;
    if (this.count(id) < count) return false;
    this._removeRaw(id, count);
    this._changed();
    return true;
  }

  count(id) {
    let n = 0;
    for (let i = 0; i < this.size; i++) {
      const s = this.slots[i];
      if (s && s.id === id) n += s.count;
    }
    return n;
  }

  // cost = { itemId: n, ... }
  has(cost) {
    if (!cost) return true;
    for (const id in cost) if (this.count(id) < cost[id]) return false;
    return true;
  }

  consume(cost) {
    if (!cost) return true;
    if (!this.has(cost)) return false;
    let any = false;
    for (const id in cost) {
      const n = Math.floor(cost[id]);
      if (n > 0) { this._removeRaw(id, n); any = true; }
    }
    if (any) this._changed();
    return true;
  }

  // Takes `count` items (default: the whole stack) out of a slot.
  removeAt(index, count = Infinity) {
    if (!this._valid(index)) return null;
    const s = this.slots[index];
    if (!s) return null;
    const n = Math.min(s.count, Math.floor(count));
    if (!(n > 0)) return null;
    s.count -= n;
    if (s.count <= 0) this.slots[index] = null;
    this._changed();
    return { id: s.id, count: n };
  }

  // Swap / merge two slots inside this inventory.
  move(from, to) {
    if (!this._valid(from) || !this._valid(to) || from === to) return false;
    const a = this.slots[from], b = this.slots[to];
    if (!a) return false;
    const def = ITEMS[a.id];
    const max = def && def.stack > 0 ? def.stack : 1;
    if (b && b.id === a.id && max > 1 && b.count < max) {
      const n = Math.min(a.count, max - b.count);
      b.count += n; a.count -= n;
      if (a.count <= 0) this.slots[from] = null;
    } else {
      this.slots[from] = b; this.slots[to] = a;
    }
    this._changed();
    return true;
  }

  // Moves items from slot `index` into another inventory; returns the number moved.
  transferTo(other, index, count = Infinity) {
    if (!other || other === this || !this._valid(index)) return 0;
    const s = this.slots[index];
    if (!s) return 0;
    const n = Math.min(s.count, Math.floor(count));
    if (!(n > 0)) return 0;
    const moved = n - other.add(s.id, n);
    if (moved > 0) {
      s.count -= moved;
      if (s.count <= 0) this.slots[index] = null;
      this._changed();
    }
    return moved;
  }

  firstIndexOf(id) {
    for (let i = 0; i < this.size; i++) {
      const s = this.slots[i];
      if (s && s.id === id) return i;
    }
    return -1;
  }

  weight() {
    let w = 0;
    for (let i = 0; i < this.size; i++) {
      const s = this.slots[i];
      if (s) { const def = ITEMS[s.id]; if (def) w += def.weight * s.count; }
    }
    return w;
  }

  isEmpty() {
    for (let i = 0; i < this.size; i++) if (this.slots[i]) return false;
    return true;
  }

  clear() {
    let any = false;
    for (let i = 0; i < this.size; i++) { if (this.slots[i]) any = true; this.slots[i] = null; }
    if (any) this._changed();
  }

  // Merges equal stacks and sorts slots [from, size) by item type, then name (used by "Sortieren" buttons).
  sort(from = 0) {
    from = clamp(Math.floor(from) || 0, 0, this.size);
    const totals = new Map();
    for (let i = from; i < this.size; i++) {
      const s = this.slots[i];
      if (s) { totals.set(s.id, (totals.get(s.id) || 0) + s.count); this.slots[i] = null; }
    }
    const ids = Array.from(totals.keys()).sort((p, q) => {
      const ta = CORE_typeRank(p), tb = CORE_typeRank(q);
      return ta !== tb ? ta - tb : itemName(p).localeCompare(itemName(q), 'de');
    });
    let i = from;
    for (const id of ids) {
      const max = ITEMS[id] && ITEMS[id].stack > 0 ? ITEMS[id].stack : 1;
      let left = totals.get(id);
      while (left > 0 && i < this.size) {
        const n = Math.min(max, left);
        this.slots[i++] = { id, count: n }; left -= n;
      }
    }
    this._changed();
  }

  serialize() {
    const out = new Array(this.size);
    for (let i = 0; i < this.size; i++) {
      const s = this.slots[i];
      out[i] = s ? { id: s.id, count: s.count } : null;
    }
    return out;
  }

  // Tolerates missing/partial data, unknown item ids, oversized stacks and a different slot count.
  // Saved currency stacks (only possible from a session without a wallet) are paid into the wallet instead of a slot.
  deserialize(data) {
    for (let i = 0; i < this.size; i++) this.slots[i] = null;
    if (Array.isArray(data)) {
      const overflow = [];
      const wallet = CORE_wallet();
      for (let i = 0; i < data.length; i++) {
        const e = data[i];
        if (!e) continue;
        const id = Array.isArray(e) ? e[0] : e.id;
        let n = Math.floor(Array.isArray(e) ? e[1] : e.count);
        const def = ITEMS[id];
        if (!def || !(n > 0)) continue;
        if (wallet && def.type === 'currency') { if (Number.isFinite(n)) wallet.addCurrency(id, n); continue; }
        const max = def.stack > 0 ? def.stack : 1;
        if (i < this.size) {
          const put = Math.min(n, max);
          this.slots[i] = { id, count: put };
          n -= put;
        }
        if (n > 0) overflow.push(id, n);
      }
      for (let i = 0; i < overflow.length; i += 2) {
        const def = ITEMS[overflow[i]], max = def.stack > 0 ? def.stack : 1;
        let left = overflow[i + 1];
        for (let k = 0; k < this.size && left > 0; k++) {
          const s = this.slots[k];
          if (!s) { const n = Math.min(max, left); this.slots[k] = { id: overflow[i], count: n }; left -= n; }
          else if (s.id === overflow[i] && s.count < max) { const n = Math.min(max - s.count, left); s.count += n; left -= n; }
        }
      }
    }
    this._changed();
  }
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// 4.5 InputManager
// ─────────────────────────────────────────────────────────────────────────────────────────────
function CORE_isTypingTarget(t) {
  if (!t || !t.tagName) return false;
  const tag = t.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || t.isContentEditable === true;
}

// v5 (§22.9): layout-aware characters. Physical code → its US-layout character: 'KeyQ' → 'q', 'Digit5' → '5'
// (precomputed, so the lookup never allocates); every other code → null.
const CORE_CODE_CHARS = new Map();
(function CORE_fillCodeChars() {
  const abc = 'abcdefghijklmnopqrstuvwxyz';
  for (let i = 0; i < abc.length; i++) CORE_CODE_CHARS.set('Key' + abc[i].toUpperCase(), abc[i]);
  for (let i = 0; i <= 9; i++) CORE_CODE_CHARS.set('Digit' + i, String(i));
})();
function CORE_codeChar(code) {
  if (typeof code !== 'string') return null;
  const ch = CORE_CODE_CHARS.get(code);
  return ch === undefined ? null : ch;
}
// e.key as a lower-case letter a–z / ä ö ü (Shift / CapsLock 'Z' → 'z'), else null ('Dead', '©', 'Enter', non-Latin …)
function CORE_keyLetter(key) {
  if (typeof key !== 'string' || key.length !== 1) return null;
  const c = key.charCodeAt(0);
  if (c >= 97 && c <= 122) return key;                         // a–z
  if (c >= 65 && c <= 90) return String.fromCharCode(c + 32);  // A–Z
  if (c === 0xE4 || c === 0xF6 || c === 0xFC) return key;      // ä ö ü
  if (c === 0xC4) return 'ä';                             // Ä
  if (c === 0xD6) return 'ö';                             // Ö
  if (c === 0xDC) return 'ü';                             // Ü
  return null;
}
// final fix: physical keys bound to game actions never produce a character edge (layout-aware spell keys, §22.9/§22.20)
const CORE_CHAR_RESERVED = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'KeyF', 'KeyQ', 'KeyC', 'KeyT', 'KeyR', 'KeyV', 'KeyX',
  'KeyK', 'KeyB', 'KeyH', 'KeyM', 'KeyI', 'KeyJ', 'KeyN', 'Tab', 'Space']);
// the spell-bar characters (MAGIC.KEYS); a free key whose own letter is none of them falls back to its code character
const CORE_SPELL_CHARS = 'zugy';
// The character a keydown event stands for: the typed letter if it is one, else the fallback of its physical code.
function CORE_keyChar(e) {
  if (!e) return null;
  return CORE_keyLetter(e.key) || CORE_codeChar(e.code);
}

const CORE_PREVENT_PLAIN = new Set(['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Quote', 'Slash',
  'Backspace', 'PageUp', 'PageDown', 'Home', 'End', 'AltLeft', 'AltRight', 'ContextMenu']);

class InputManager {
  constructor() {
    this.mouseDX = 0;                 // accumulated this frame (px)
    this.mouseDY = 0;
    this.wheel = 0;                   // accumulated sign this frame (+ = wheel down / towards the user)
    this.locked = false;              // pointer lock active
    this.lockRefused = false;         // the last lock request was refused (pointerlockerror / unsupported)
    this.mouseX = 0;                  // last client position (not updated while locked)
    this.mouseY = 0;
    this._down = new Set();
    this._pressed = new Set();
    this._released = new Set();
    this._canvas = null;
    this._escMuteUntil = 0;
    this._selfUnlock = false;         // exitLock() was called and its pointerlockchange event is still on its way
    this._lockSeen = false;           // pointer lock was granted at least once (→ it works in this browser)
    this._lockFails = 0;              // capture clicks in a row whose lock request was refused
    this._capturing = false;          // a capture click is waiting for its lock
    this.fullscreen = false;          // the page is in (API) fullscreen; browser shortcuts are captured there
    // v4 (§21.2): mouse-look multiplier, 0.3..2.5 (default 1). Read by the player camera; the raw mouseDX/DY
    // accumulation (and its spike filter) stays unscaled. Set from the per-machine settings record by G.save.
    this.sensitivity = 1;
    // v5 (§22.9): layout-aware characters. _codeChar remembers which character each physical key produced last
    // (QWERTZ: KeyY → 'z', KeyZ → 'y'); _pressedChar holds the character edges of this frame.
    this._codeChar = new Map();
    this._pressedChar = new Set();
    this._bound = false;
    this._bind();
  }

  // ── queries ────────────────────────────────────────────────────────────────────────────────
  down(code) { return this._down.has(code); }
  pressed(code) { return this._pressed.has(code); }
  released(code) { return this._released.has(code); }
  // Swallows the edge so that later systems in the same frame do not react to it as well. Returns whether it was set.
  consume(code) { return this._pressed.delete(code); }

  gameplay() {
    const s = G.state;
    return s.started && !s.paused && !s.menuOpen;
  }

  // v5 (§22.9): character edges (the key LABELLED with ch went down this frame, whatever its physical code).
  pressedChar(ch) { return this._pressedChar.has(ch); }
  // Swallows the character edge AND the code edges of every key that produced ch, so nobody reacts to the same
  // key press under its code as well. Returns whether the character edge was set. No allocation when not pressed.
  consumeChar(ch) {
    if (!this._pressedChar.delete(ch)) return false;
    if (this._pressed.size) {
      for (const [code, c] of this._codeChar) if (c === ch) this._pressed.delete(code);
    }
    return true;
  }

  // ── programmatic input (tests, on-screen buttons) ──────────────────────────────────────────
  // ch: the character the key stands for (default: the US-layout character of the code, 'KeyZ' → 'z'; null = none).
  press(code, ch = CORE_codeChar(code)) {
    this._pressed.add(code); this._down.add(code);
    if (ch) { this._codeChar.set(code, ch); this._pressedChar.add(ch); }
  }
  release(code) { if (this._down.delete(code)) this._released.add(code); }

  // Releases everything that is held (focus loss etc.).
  reset() {
    this._down.clear(); this._pressed.clear(); this._released.clear(); this._pressedChar.clear();
    this.mouseDX = 0; this.mouseDY = 0; this.wheel = 0;
  }

  // Called by the loop at the very end of each frame.
  endFrame() {
    if (this._pressed.size) this._pressed.clear();
    if (this._released.size) this._released.clear();
    if (this._pressedChar.size) this._pressedChar.clear();
    this.mouseDX = 0; this.mouseDY = 0; this.wheel = 0;
  }

  // ── pointer lock ───────────────────────────────────────────────────────────────────────────
  _getCanvas() {
    if (this._canvas && this._canvas.isConnected) return this._canvas;
    this._canvas = typeof document !== 'undefined' ? document.querySelector('#game canvas') : null;
    return this._canvas;
  }

  // Safe: never throws, never produces unhandled rejections. Returns true if a request was issued (or already locked).
  requestLock() {
    if (typeof document === 'undefined') return false;
    const c = this._getCanvas();
    if (!c || typeof c.requestPointerLock !== 'function') { this.lockRefused = true; return false; }
    if (document.pointerLockElement === c) { this.locked = true; return true; }
    try {
      const p = c.requestPointerLock();
      if (p && typeof p.catch === 'function') p.catch(() => { this.lockRefused = true; });
    } catch (err) {
      this.lockRefused = true;
      return false;
    }
    return true;
  }

  // Fullscreen on / off (pause menu). In fullscreen the browser hands its reserved shortcuts to the game — above all
  // Ctrl+W, which would otherwise close the tab in the middle of a dodge roll (Ctrl) while running forward (W).
  toggleFullscreen() {
    if (typeof document === 'undefined') return false;
    try {
      if (document.fullscreenElement) {
        const p = document.exitFullscreen();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } else {
        const el = document.documentElement;
        if (!el || typeof el.requestFullscreen !== 'function') return false;
        const p = el.requestFullscreen();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
    } catch (err) { return false; }
    return true;
  }

  // Keyboard Lock API (Chromium, only effective in fullscreen): W / T / N with Ctrl and a short Esc reach the game.
  _syncKeyboardLock() {
    this.fullscreen = !!document.fullscreenElement;
    const kb = typeof navigator !== 'undefined' ? navigator.keyboard : null;
    if (!kb || typeof kb.lock !== 'function') return;
    try {
      if (this.fullscreen) {
        const p = kb.lock(['KeyW', 'KeyT', 'KeyN', 'Escape']);
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } else if (typeof kb.unlock === 'function') kb.unlock();
    } catch (err) { /* not available here */ }
  }

  // Gives the pointer back (menus, pause). The unlock arrives asynchronously as a `pointerlockchange` event; it is
  // remembered as self-inflicted so that it can never be mistaken for the browser taking the lock away (→ pause),
  // no matter what the game state is by the time the event is delivered (e.g. a menu opened and closed again at once).
  exitLock() {
    if (typeof document === 'undefined') return;
    try {
      if (document.pointerLockElement && document.exitPointerLock) {
        this._selfUnlock = true;
        document.exitPointerLock();
      }
    } catch (err) { /* ignore */ }
  }

  // ── DOM plumbing ───────────────────────────────────────────────────────────────────────────
  // A mouse event belongs to the game (not to a UI widget) if it hits the canvas / its container / the bare page.
  _onGameSurface(t) {
    if (this.locked) return true;
    if (!t) return false;
    if (t === this._getCanvas()) return true;
    return t.id === 'game' || t === document.body || t === document.documentElement;
  }

  _mouseHeld() {
    const d = this._down;
    return d.size > 0 && (d.has('Mouse0') || d.has('Mouse2') || d.has('Mouse1'));
  }

  _shouldPrevent(e, code) {
    if (code.length <= 3 && code.charCodeAt(0) === 70 && code.length >= 2) return false;   // F1..F12: never blocked
    if (e.ctrlKey || e.metaKey) {
      // keep the dev tools reachable (Ctrl+Shift+I/J/C); block Ctrl+S/D/F/G/R/P/… (WASD + Ctrl = dodge!)
      if (e.shiftKey && (code === 'KeyI' || code === 'KeyJ' || code === 'KeyC')) return false;
      return code.startsWith('Key') || code.startsWith('Digit') || CORE_PREVENT_PLAIN.has(code);
    }
    return CORE_PREVENT_PLAIN.has(code);
  }

  _bind() {
    if (this._bound || typeof window === 'undefined' || typeof document === 'undefined') return;
    this._bound = true;

    window.addEventListener('keydown', (e) => {
      if (CORE_isTypingTarget(e.target)) return;
      const code = e.code;
      if (!code) return;
      if (G.state.started && this._shouldPrevent(e, code)) e.preventDefault();
      if (e.repeat) { this._down.add(code); return; }
      if (code === 'Escape' && performance.now() < this._escMuteUntil) { this._down.add(code); return; }
      this._pressed.add(code);
      this._down.add(code);
      // v5 (§22.9): the character edge (never with Ctrl / Cmd: those are shortcuts, not letters). A key without a
      // letter of its own (Option / AltGr symbol, dead key, non-Latin layout) falls back to the letter this
      // physical key produced before, else to its US-layout character.
      // final fix: a physical key bound to another action (movement, E, F, Tab …) never yields a character — on AZERTY
      // the letter z sits on KeyW (forward), so walking cast spell slot 0. A free key whose letter is no spell key
      // (AZERTY KeyZ = 'w') stands for its US-layout character instead, so slot Z stays on the same physical key.
      if (!e.ctrlKey && !e.metaKey && !CORE_CHAR_RESERVED.has(code)) {
        let ch = CORE_keyLetter(e.key) || this._codeChar.get(code) || CORE_codeChar(code);
        if (ch && CORE_SPELL_CHARS.indexOf(ch) < 0) { const cc = CORE_codeChar(code); if (cc && CORE_SPELL_CHARS.indexOf(cc) >= 0) ch = cc; }
        if (ch) { this._codeChar.set(code, ch); this._pressedChar.add(ch); }
      }
    });

    window.addEventListener('keyup', (e) => {
      const code = e.code;
      if (!code) return;
      if (this._down.delete(code)) this._released.add(code);
      // macOS swallows keyup events of other keys while Cmd is held → release the keyboard when Cmd goes up
      if (code === 'MetaLeft' || code === 'MetaRight') this._releaseKeys();
    });

    window.addEventListener('blur', () => this._releaseAll());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this._releaseAll(); });

    window.addEventListener('mousedown', (e) => {
      if (CORE_isTypingTarget(e.target) || !this._onGameSurface(e.target)) return;
      const code = 'Mouse' + e.button;
      // no middle-click auto-scroll, no history navigation with the thumb buttons
      if (e.button !== 0 && e.button !== 2 && G.state.started) e.preventDefault();
      if (!this.locked && this.gameplay()) {
        // The click that takes the mouse back (after a menu / Alt-Tab) only captures the pointer: it must not
        // swing the axe, eat the held food or place a build piece as well. Where pointer lock does not work at all
        // (never granted, refused again and again, synthetic events) clicks keep playing the game without it.
        const capture = e.isTrusted && this._lockSeen && this._lockFails < 2;
        this.requestLock();
        if (capture) { this._capturing = true; return; }
      }
      this._pressed.add(code);
      this._down.add(code);
    });

    window.addEventListener('mouseup', (e) => {
      const code = 'Mouse' + e.button;
      if (this._down.delete(code)) this._released.add(code);
      if (e.button >= 3 && G.state.started && !CORE_isTypingTarget(e.target)) e.preventDefault();
    });

    window.addEventListener('mousemove', (e) => {
      const dx = e.movementX || 0, dy = e.movementY || 0;
      if (!this.locked) { this.mouseX = e.clientX; this.mouseY = e.clientY; }
      if (this.locked || this._mouseHeld()) {
        // some browsers report a huge bogus delta right after (re)locking → drop spikes
        if (dx > -600 && dx < 600 && dy > -600 && dy < 600) { this.mouseDX += dx; this.mouseDY += dy; }
      }
    });

    window.addEventListener('wheel', (e) => {
      if (!this._onGameSurface(e.target)) return;      // scrolling inside UI panels stays native
      if (e.deltaY !== 0) this.wheel += e.deltaY > 0 ? 1 : -1;
      if (G.state.started && e.cancelable) e.preventDefault();
    }, { passive: false });

    window.addEventListener('contextmenu', (e) => {
      if (CORE_isTypingTarget(e.target)) return;
      if (G.state.started || this._onGameSurface(e.target)) e.preventDefault();
    });

    document.addEventListener('pointerlockchange', () => {
      const was = this.locked;
      this.locked = !!document.pointerLockElement;
      if (this.locked) {
        this.lockRefused = false;
        this._lockSeen = true;
        this._lockFails = 0;
        this._capturing = false;
        this._selfUnlock = false;
        // A lock that was requested just before a menu / the pause screen opened arrives late: hand it back,
        // otherwise the panel could not be clicked.
        if (G.state.started && !this.gameplay()) this.exitLock();
        return;
      }
      if (this._selfUnlock) {
        // our own exitLock(): never a reason to pause. If the panel is already closed again, take the pointer back.
        this._selfUnlock = false;
        if (was && this.gameplay()) this.requestLock();
        return;
      }
      if (was && this.gameplay()) {
        // The browser took the lock away (Esc / Alt-Tab) → pause. The Esc keydown that caused it must not
        // immediately toggle the pause menu closed again.
        this._pressed.delete('Escape');
        this._escMuteUntil = performance.now() + 300;
        const ui = G.ui;
        if (ui && typeof ui.openPause === 'function') {
          try { ui.openPause(); } catch (err) { console.error('[Input] openPause failed:', err); }
        }
      }
    });

    document.addEventListener('pointerlockerror', () => {
      this.locked = !!document.pointerLockElement;
      this.lockRefused = true;
      if (this._capturing) { this._capturing = false; this._lockFails++; }
    });

    document.addEventListener('fullscreenchange', () => this._syncKeyboardLock());
  }

  _releaseKeys() {
    for (const code of this._down) {
      if (!code.startsWith('Mouse')) { this._down.delete(code); this._released.add(code); }
    }
  }

  _releaseAll() {
    for (const code of this._down) this._released.add(code);
    this._down.clear();
    this._pressedChar.clear();
  }
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// 4.6 Textures & materials
// ─────────────────────────────────────────────────────────────────────────────────────────────
function makeCanvasTexture(w, h, drawFn, opts = {}) {
  opts = opts || {};
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, w | 0);
  canvas.height = Math.max(1, h | 0);
  const ctx = canvas.getContext('2d');
  if (ctx && typeof drawFn === 'function') drawFn(ctx, canvas.width, canvas.height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = opts.nearest ? THREE.NearestFilter : THREE.LinearFilter;
  tex.anisotropy = opts.anisotropy || 4;
  const rep = opts.repeat;
  if (rep) tex.repeat.set(rep[0] || 1, rep[1] === undefined ? (rep[0] || 1) : rep[1]);
  tex.needsUpdate = true;
  return tex;
}

// ── procedural painting helpers (all tile seamlessly) ─────────────────────────────────────────
function CORE_css(hex, a = 1) {
  return 'rgba(' + ((hex >> 16) & 255) + ',' + ((hex >> 8) & 255) + ',' + (hex & 255) + ',' + a.toFixed(3) + ')';
}

// Tileable value noise on a px × py lattice; u, v in 0..1.
function CORE_tileNoise(u, v, px, py, seed) {
  const fx = u * px, fy = v * py;
  const xi = Math.floor(fx), yi = Math.floor(fy);
  const tx = fx - xi, ty = fy - yi;
  const su = tx * tx * (3 - 2 * tx), sv = ty * ty * (3 - 2 * ty);
  const x0 = xi % px, x1 = (xi + 1) % px, y0 = yi % py, y1 = (yi + 1) % py;
  const a = CORE_hashInt(x0, y0, seed), b = CORE_hashInt(x1, y0, seed);
  const c = CORE_hashInt(x0, y1, seed), d = CORE_hashInt(x1, y1, seed);
  return a + (b - a) * su + (c - a) * sv + (a - b - c + d) * su * sv;
}

// Mottled two-tone base: blends colA→colB by low-frequency noise (px × py cells; unequal values give streaks),
// modulated by mid-frequency luminance noise (`mid`) and per-pixel grain (`grain`).
function CORE_paintBase(ctx, w, h, colA, colB, o) {
  const px = o.px || 6, py = o.py || 6, seed = o.seed || 1;
  const mid = o.mid === undefined ? 0.2 : o.mid, grain = o.grain === undefined ? 0.08 : o.grain;
  const sharp = o.sharp || 0;
  const ar = (colA >> 16) & 255, ag = (colA >> 8) & 255, ab = colA & 255;
  const br = (colB >> 16) & 255, bg = (colB >> 8) & 255, bb = colB & 255;
  const img = ctx.createImageData(w, h), d = img.data;
  const rng = new SeededRNG(seed * 7919 + 13);
  let i = 0;
  for (let y = 0; y < h; y++) {
    const v = y / h;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      let t = CORE_tileNoise(u, v, px, py, seed) * 0.62 + CORE_tileNoise(u, v, px * 2, py * 2, seed + 11) * 0.38;
      if (sharp > 0) t = smoothstep(0.5 - 0.5 / (1 + sharp), 0.5 + 0.5 / (1 + sharp), t);
      const m = CORE_tileNoise(u, v, px * 5, py * 5, seed + 23);
      const lum = 1 + (m - 0.5) * mid + (rng.next() - 0.5) * grain;
      d[i++] = (ar + (br - ar) * t) * lum;
      d[i++] = (ag + (bg - ag) * t) * lum;
      d[i++] = (ab + (bb - ab) * t) * lum;
      d[i++] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

// Adds a line segment to the current path, repeated across the tile borders.
function CORE_wrapSeg(ctx, w, h, x0, y0, x1, y1) {
  for (let ox = -w; ox <= w; ox += w) {
    const ax = x0 + ox, bx = x1 + ox;
    if ((ax < -3 && bx < -3) || (ax > w + 3 && bx > w + 3)) continue;
    for (let oy = -h; oy <= h; oy += h) {
      const ay = y0 + oy, by = y1 + oy;
      if ((ay < -3 && by < -3) || (ay > h + 3 && by > h + 3)) continue;
      ctx.moveTo(ax, ay); ctx.lineTo(bx, by);
    }
  }
}

// Many short strokes (fur, straw, needles …). ang = main direction (rad, canvas space), spread = ± jitter.
function CORE_strands(ctx, w, h, rng, n, len0, len1, ang, spread, cols, alpha, lw0, lw1) {
  ctx.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const x = rng.next() * w, y = rng.next() * h;
    const len = rng.range(len0, len1), a = ang + rng.range(-spread, spread);
    ctx.strokeStyle = CORE_css(cols[(rng.next() * cols.length) | 0], alpha * rng.range(0.55, 1));
    ctx.lineWidth = rng.range(lw0, lw1);
    ctx.beginPath();
    CORE_wrapSeg(ctx, w, h, x, y, x + Math.cos(a) * len, y + Math.sin(a) * len);
    ctx.stroke();
  }
}

// Filled ellipses (speckles, pebbles, leaves, hammer dimples …).
function CORE_blobs(ctx, w, h, rng, n, r0, r1, cols, alpha, squash = 1) {
  for (let i = 0; i < n; i++) {
    const x = rng.next() * w, y = rng.next() * h;
    const rx = rng.range(r0, r1), ry = rx * (squash >= 1 ? 1 : rng.range(squash, 1));
    const rot = rng.next() * Math.PI;
    ctx.fillStyle = CORE_css(cols[(rng.next() * cols.length) | 0], alpha * rng.range(0.5, 1));
    for (let ox = -w; ox <= w; ox += w) {
      if (x + ox < -rx || x + ox > w + rx) continue;
      for (let oy = -h; oy <= h; oy += h) {
        if (y + oy < -rx || y + oy > h + rx) continue;
        ctx.beginPath();
        ctx.ellipse(x + ox, y + oy, rx, ry, rot, 0, CORE_TAU);
        ctx.fill();
      }
    }
  }
}

// Jagged random-walk polylines (cracks, veins, creases).
function CORE_cracks(ctx, w, h, rng, n, steps, stepLen, col, alpha, lw, wander = 0.7, dir = null) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 0; i < n; i++) {
    let x = rng.next() * w, y = rng.next() * h;
    let a = dir === null ? rng.next() * CORE_TAU : dir + rng.range(-0.3, 0.3);
    ctx.strokeStyle = CORE_css(col, alpha * rng.range(0.6, 1));
    ctx.lineWidth = lw * rng.range(0.6, 1.3);
    ctx.beginPath();
    for (let s = 0; s < steps; s++) {
      a += rng.range(-wander, wander);
      const l = stepLen * rng.range(0.5, 1.3);
      const nx = x + Math.cos(a) * l, ny = y + Math.sin(a) * l;
      CORE_wrapSeg(ctx, w, h, x, y, nx, ny);
      x = nx; y = ny;
      if (x < 0) x += w; else if (x > w) x -= w;
      if (y < 0) y += h; else if (y > h) y -= h;
    }
    ctx.stroke();
  }
}

// Wavy lines running the full height (wood grain, bark fissures, hair); integer wave counts keep them tileable.
function CORE_grainLines(ctx, w, h, rng, n, cols, alpha, lw0, lw1, amp) {
  ctx.lineCap = 'butt';
  for (let i = 0; i < n; i++) {
    const x0 = rng.next() * w, k = rng.int(1, 3), ph = rng.next() * CORE_TAU, A = amp * rng.range(0.3, 1);
    ctx.strokeStyle = CORE_css(cols[(rng.next() * cols.length) | 0], alpha * rng.range(0.4, 1));
    ctx.lineWidth = rng.range(lw0, lw1);
    for (let ox = -w; ox <= w; ox += w) {
      if (x0 + ox < -A * 2 - 4 || x0 + ox > w + A * 2 + 4) continue;
      ctx.beginPath();
      for (let y = -4; y <= h + 4; y += 6) {
        const t = (y / h) * CORE_TAU;
        const x = x0 + ox + A * Math.sin(t * k + ph) + A * 0.35 * Math.sin(t * (k + 2) + ph * 1.7);
        if (y === -4) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }
}

// Interlocking ring rows (chain mail). `cells` rings across; must divide w and h evenly for seamless tiling.
function CORE_rings(ctx, w, h, cells, dark, light, aDark, aLight) {
  const s = w / cells, r = s * 0.47, rowH = s * 0.5, rows = Math.round(h / rowH);
  for (let j = -1; j <= rows; j++) {
    const off = (j & 1) ? s * 0.5 : 0;
    for (let i = -1; i <= cells; i++) {
      const cx = i * s + off + s * 0.5, cy = j * rowH + rowH * 0.5;
      ctx.strokeStyle = CORE_css(dark, aDark);
      ctx.lineWidth = Math.max(1, s * 0.13);
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, CORE_TAU); ctx.stroke();
      ctx.strokeStyle = CORE_css(light, aLight);
      ctx.lineWidth = Math.max(0.75, s * 0.08);
      ctx.beginPath(); ctx.arc(cx, cy - s * 0.04, r, Math.PI * 1.05, Math.PI * 1.75); ctx.stroke();
    }
  }
}

// ── texture painters ─────────────────────────────────────────────────────────────────────────
function CORE_texWood(ctx, w, h, colA, colB, dark, light, seed) {
  const rng = new SeededRNG(seed);
  CORE_paintBase(ctx, w, h, colA, colB, { px: 16, py: 2, mid: 0.2, grain: 0.07, seed });
  CORE_grainLines(ctx, w, h, rng, 34, [dark], 0.42, 0.6, 1.8, 5);
  CORE_grainLines(ctx, w, h, rng, 16, [light], 0.22, 0.6, 1.4, 5);
  // knots
  for (let i = 0; i < 2; i++) {
    const x = rng.range(w * 0.15, w * 0.85), y = rng.range(h * 0.15, h * 0.85), r = rng.range(5, 9) * (w / 256);
    for (let k = 4; k >= 1; k--) {
      ctx.strokeStyle = CORE_css(dark, 0.16 + 0.07 * (4 - k));
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.ellipse(x, y, r * k * 0.5, r * k * 0.85, 0, 0, CORE_TAU); ctx.stroke();
    }
    ctx.fillStyle = CORE_css(dark, 0.6);
    ctx.beginPath(); ctx.ellipse(x, y, r * 0.42, r * 0.7, 0, 0, CORE_TAU); ctx.fill();
  }
  CORE_strands(ctx, w, h, rng, 120, 6, 22, Math.PI / 2, 0.06, [dark], 0.3, 0.6, 1.2);
}

function CORE_texPlank(ctx, w, h, colA, colB, dark, light, seed) {
  CORE_texWood(ctx, w, h, colA, colB, dark, light, seed);
  const rng = new SeededRNG(seed + 5);
  const boards = 4, bw = w / boards;
  for (let b = 0; b < boards; b++) {
    // individual board tint
    const shade = rng.range(-0.13, 0.13);
    ctx.fillStyle = shade < 0 ? CORE_css(0x000000, -shade) : CORE_css(light, shade);
    ctx.fillRect(b * bw, 0, bw, h);
    // staggered butt joint with two nails
    const jy = Math.round(rng.range(0.12, 0.88) * h);
    ctx.fillStyle = CORE_css(0x120b06, 0.75);
    ctx.fillRect(b * bw, jy - 1, bw, 2.2);
    ctx.fillStyle = CORE_css(light, 0.22);
    ctx.fillRect(b * bw, jy + 1.2, bw, 1);
    for (const ny of [jy - 9, jy + 10]) {
      for (const nx of [b * bw + bw * 0.22, b * bw + bw * 0.78]) {
        ctx.fillStyle = CORE_css(0x15100c, 0.85);
        ctx.beginPath(); ctx.arc(nx, ny, 1.9, 0, CORE_TAU); ctx.fill();
        ctx.fillStyle = CORE_css(0x9a9a98, 0.35);
        ctx.beginPath(); ctx.arc(nx - 0.5, ny - 0.5, 0.8, 0, CORE_TAU); ctx.fill();
      }
    }
  }
  // seams between boards (the outermost seam is split across the tile border)
  for (let b = 0; b <= boards; b++) {
    const x = b * bw;
    ctx.fillStyle = CORE_css(0x0e0906, 0.85);
    ctx.fillRect(x - 1.5, 0, 3, h);
    ctx.fillStyle = CORE_css(light, 0.25);
    ctx.fillRect(x + 1.5, 0, 1, h);
    ctx.fillStyle = CORE_css(0x000000, 0.18);
    ctx.fillRect(x - 4, 0, 2.5, h);
  }
}

function CORE_texBark(ctx, w, h, seed) {
  const rng = new SeededRNG(seed);
  CORE_paintBase(ctx, w, h, 0x4a3d32, 0x2e2620, { px: 12, py: 3, mid: 0.34, grain: 0.14, seed });
  CORE_grainLines(ctx, w, h, rng, 22, [0x120d0a, 0x1a1410], 0.75, 2, 5.5, 7);
  CORE_grainLines(ctx, w, h, rng, 20, [0x6a5a4a, 0x7a6a58], 0.34, 1, 2.4, 7);
  CORE_strands(ctx, w, h, rng, 260, 8, 30, Math.PI / 2, 0.14, [0x0f0b08, 0x241c16], 0.5, 1, 2.6);
  CORE_strands(ctx, w, h, rng, 60, 3, 8, 0, 0.3, [0x0f0b08], 0.4, 1, 2);
  CORE_blobs(ctx, w, h, rng, 14, 3, 9, [0x56634a, 0x6a705a], 0.2, 0.5);       // lichen
}

function CORE_texThatch(ctx, w, h, seed) {
  const rng = new SeededRNG(seed);
  CORE_paintBase(ctx, w, h, 0x8a7440, 0x5e4e2a, { px: 18, py: 3, mid: 0.25, grain: 0.1, seed });
  CORE_strands(ctx, w, h, rng, 1500, 18, 64, Math.PI / 2, 0.16, [0xb89e5a, 0x9c8448, 0x6a5a30, 0xcdb46e, 0x4a3e22, 0x82703c], 0.6, 0.8, 1.9);
  // overlapping bundles: soft dark band under each layer edge
  for (let k = 0; k < 4; k++) {
    const y = (k + 0.5) * h / 4;
    const g = ctx.createLinearGradient(0, y - 10, 0, y + 12);
    g.addColorStop(0, 'rgba(20,14,6,0)'); g.addColorStop(0.45, 'rgba(20,14,6,0.5)'); g.addColorStop(1, 'rgba(20,14,6,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, y - 10, w, 22);
  }
  CORE_strands(ctx, w, h, rng, 260, 10, 30, Math.PI / 2, 0.22, [0xd8c07a, 0xbfa660], 0.5, 0.7, 1.3);
}

function CORE_texStone(ctx, w, h, colA, colB, seed, cracks) {
  const rng = new SeededRNG(seed);
  CORE_paintBase(ctx, w, h, colA, colB, { px: 5, py: 5, mid: 0.3, grain: 0.14, seed });
  CORE_blobs(ctx, w, h, rng, 260, 0.6, 2.2, [0x000000, 0x1c1e22], 0.24, 0.6);
  CORE_blobs(ctx, w, h, rng, 200, 0.5, 1.8, [0xffffff, 0xc8ccd2], 0.2, 0.6);
  CORE_blobs(ctx, w, h, rng, 10, 8, 22, [0x000000], 0.1, 0.5);
  if (cracks > 0) {
    CORE_cracks(ctx, w, h, rng, cracks, 14, w * 0.05, 0x0c0d10, 0.7, 1.7, 0.6);
    CORE_cracks(ctx, w, h, rng, cracks, 8, w * 0.035, 0x0c0d10, 0.45, 1, 0.9);
    CORE_cracks(ctx, w, h, rng, cracks, 10, w * 0.04, 0xd0d4da, 0.14, 1, 0.6);
  }
}

function CORE_texOre(ctx, w, h, seed) {
  const rng = new SeededRNG(seed);
  CORE_texStone(ctx, w, h, 0x6a6764, 0x4a4744, seed, 3);
  CORE_blobs(ctx, w, h, rng, 16, 10, 26, [0x7a3e1a, 0x8a4a20], 0.3, 0.45);     // rust stains
  // rusty iron veins: wide dark-red body, bright orange core, metallic glints
  const veins = new SeededRNG(seed + 3);
  CORE_cracks(ctx, w, h, veins, 5, 16, w * 0.06, 0x4a2816, 0.95, 13, 0.5);
  const cores = new SeededRNG(seed + 3);
  CORE_cracks(ctx, w, h, cores, 5, 16, w * 0.06, 0x84502e, 0.95, 7.5, 0.5);
  const glint = new SeededRNG(seed + 3);
  CORE_cracks(ctx, w, h, glint, 5, 16, w * 0.06, 0xb08e6c, 0.6, 2.2, 0.5);
  CORE_blobs(ctx, w, h, rng, 70, 0.8, 2.6, [0xc49a6c, 0xb8bcc4, 0x7a4220], 0.7, 0.6);
}

function CORE_texMetal(ctx, w, h, colA, colB, hi, lo, seed, rings) {
  const rng = new SeededRNG(seed);
  CORE_paintBase(ctx, w, h, colA, colB, { px: 7, py: 7, mid: 0.14, grain: 0.07, seed });
  // hammer marks
  CORE_blobs(ctx, w, h, rng, 90, 5, 13, [lo], 0.16, 0.6);
  CORE_blobs(ctx, w, h, rng, 90, 3, 9, [hi], 0.13, 0.6);
  CORE_strands(ctx, w, h, rng, 70, 6, 30, rng.next() * Math.PI, 0.5, [lo], 0.2, 0.5, 1);   // scratches
  CORE_strands(ctx, w, h, rng, 40, 6, 24, rng.next() * Math.PI, 0.5, [hi], 0.18, 0.5, 1);
  if (rings > 0) CORE_rings(ctx, w, h, 16, lo, hi, rings, rings * 0.8);
}

function CORE_texLeather(ctx, w, h, colA, colB, dark, light, seed) {
  const rng = new SeededRNG(seed);
  CORE_paintBase(ctx, w, h, colA, colB, { px: 6, py: 6, mid: 0.24, grain: 0.1, seed });
  CORE_blobs(ctx, w, h, rng, 700, 0.5, 1.3, [dark], 0.3, 0.7);                 // pores
  CORE_cracks(ctx, w, h, rng, 16, 9, w * 0.05, dark, 0.38, 1.1, 0.5);          // creases
  CORE_cracks(ctx, w, h, rng, 10, 7, w * 0.04, light, 0.2, 1.2, 0.5);          // scuffs
  CORE_blobs(ctx, w, h, rng, 12, 8, 24, [light], 0.09, 0.5);
}

function CORE_texHide(ctx, w, h, seed) {
  const rng = new SeededRNG(seed);
  CORE_paintBase(ctx, w, h, 0xa88d64, 0x86704e, { px: 4, py: 4, mid: 0.2, grain: 0.1, seed });
  CORE_blobs(ctx, w, h, rng, 12, 12, 34, [0x6a5238, 0x5a452e], 0.24, 0.5);
  CORE_strands(ctx, w, h, rng, 900, 3, 8, Math.PI / 2, 0.5, [0xcbb48c, 0x74603f, 0xdcc8a2], 0.34, 0.6, 1.2);
  CORE_cracks(ctx, w, h, rng, 6, 8, w * 0.05, 0x4e3c28, 0.3, 1, 0.5);
}

function CORE_texFur(ctx, w, h, colA, colB, cols, seed, len) {
  const rng = new SeededRNG(seed);
  CORE_paintBase(ctx, w, h, colA, colB, { px: 9, py: 5, mid: 0.3, grain: 0.1, seed });
  const k = w / 256;
  // under-coat first, long guard hairs on top; strands hang "down" (towards +y in canvas space = −v)
  CORE_strands(ctx, w, h, rng, 1500, 8 * k * len, 20 * k * len, Math.PI / 2, 0.38, [cols[1], cols[2]], 0.65, 1.2, 2.4);
  CORE_strands(ctx, w, h, rng, 1700, 10 * k * len, 26 * k * len, Math.PI / 2, 0.3, cols, 0.7, 0.8, 1.7);
  CORE_strands(ctx, w, h, rng, 380, 10 * k * len, 22 * k * len, Math.PI / 2, 0.26, [cols[0], cols[3]], 0.75, 0.7, 1.2);
}

function CORE_texCloth(ctx, w, h, colA, colB, dark, light, seed) {
  const rng = new SeededRNG(seed);
  CORE_paintBase(ctx, w, h, colA, colB, { px: 5, py: 5, mid: 0.16, grain: 0.1, seed });
  // coarse homespun weave
  const step = 4;
  for (let y = 0; y < h; y += step) {
    ctx.fillStyle = CORE_css(dark, 0.2 + 0.1 * rng.next());
    ctx.fillRect(0, y, w, 1);
    ctx.fillStyle = CORE_css(light, 0.07 + 0.07 * rng.next());
    ctx.fillRect(0, y + 2, w, 1);
  }
  for (let x = 0; x < w; x += step) {
    ctx.fillStyle = CORE_css(dark, 0.14 + 0.1 * rng.next());
    ctx.fillRect(x, 0, 1, h);
    ctx.fillStyle = CORE_css(light, 0.05 + 0.06 * rng.next());
    ctx.fillRect(x + 2, 0, 1, h);
  }
  CORE_strands(ctx, w, h, rng, 60, 8, 26, 0, 0.05, [light], 0.22, 1, 1.6);       // slubs
  CORE_strands(ctx, w, h, rng, 40, 8, 26, Math.PI / 2, 0.05, [dark], 0.25, 1, 1.6);
  CORE_blobs(ctx, w, h, rng, 8, 10, 28, [0x000000], 0.1, 0.5);                   // grime
}

function CORE_texBone(ctx, w, h, seed) {
  const rng = new SeededRNG(seed);
  CORE_paintBase(ctx, w, h, 0xdacfb4, 0xbcae8e, { px: 4, py: 9, mid: 0.12, grain: 0.06, seed });
  CORE_grainLines(ctx, w, h, rng, 12, [0x8e8062], 0.25, 0.6, 1.2, 3);
  CORE_cracks(ctx, w, h, rng, 7, 9, w * 0.04, 0x6e6248, 0.5, 0.9, 0.5, Math.PI / 2);
  CORE_blobs(ctx, w, h, rng, 220, 0.5, 1.4, [0x7a6e54], 0.3, 0.7);
  CORE_blobs(ctx, w, h, rng, 8, 10, 26, [0x9a8a62], 0.14, 0.5);
}

function CORE_texRope(ctx, w, h, seed) {
  const rng = new SeededRNG(seed);
  CORE_paintBase(ctx, w, h, 0xa08a5c, 0x7e6a44, { px: 8, py: 8, mid: 0.2, grain: 0.12, seed });
  // twisted strands: 45° bands (period divides the tile → seamless)
  const period = w / 8;
  ctx.lineCap = 'butt';
  for (let k = -h; k < w + h; k += period) {
    ctx.strokeStyle = CORE_css(0x3a2e1a, 0.55); ctx.lineWidth = period * 0.2;
    ctx.beginPath(); ctx.moveTo(k, 0); ctx.lineTo(k + h, h); ctx.stroke();
    ctx.strokeStyle = CORE_css(0xd0ba88, 0.3); ctx.lineWidth = period * 0.16;
    ctx.beginPath(); ctx.moveTo(k + period * 0.5, 0); ctx.lineTo(k + period * 0.5 + h, h); ctx.stroke();
  }
  CORE_strands(ctx, w, h, rng, 500, 4, 12, Math.PI / 4, 0.25, [0xc8b282, 0x5a4a2c, 0xe0cc9a], 0.4, 0.6, 1.1);
}

function CORE_texLeaf(ctx, w, h, colA, colB, cols, seed) {
  const rng = new SeededRNG(seed);
  CORE_paintBase(ctx, w, h, colA, colB, { px: 6, py: 6, mid: 0.34, grain: 0.1, seed, sharp: 0.6 });
  CORE_blobs(ctx, w, h, rng, 520, 3, 8, cols, 0.6, 0.35);
  CORE_blobs(ctx, w, h, rng, 120, 1, 3, [cols[2]], 0.5, 0.5);
  CORE_blobs(ctx, w, h, rng, 26, 4, 12, [0x000000], 0.22, 0.6);                  // gaps of shadow between leaves
}

function CORE_texPine(ctx, w, h, colA, colB, cols, seed) {
  const rng = new SeededRNG(seed);
  CORE_paintBase(ctx, w, h, colA, colB, { px: 7, py: 5, mid: 0.36, grain: 0.12, seed, sharp: 0.5 });
  CORE_blobs(ctx, w, h, rng, 24, 6, 16, [0x000000], 0.25, 0.6);
  CORE_strands(ctx, w, h, rng, 2200, 5, 14, Math.PI / 2, 0.9, cols, 0.62, 0.7, 1.5);
  CORE_strands(ctx, w, h, rng, 380, 5, 12, Math.PI / 2, 0.8, [cols[2]], 0.6, 0.6, 1.1);
}

function CORE_texSnow(ctx, w, h, seed) {
  const rng = new SeededRNG(seed);
  CORE_paintBase(ctx, w, h, 0xe9eff4, 0xcfdbe6, { px: 4, py: 4, mid: 0.05, grain: 0.035, seed });
  CORE_blobs(ctx, w, h, rng, 14, 10, 30, [0x9fb6cc], 0.1, 0.5);
  CORE_blobs(ctx, w, h, rng, 180, 0.5, 1.3, [0xffffff], 0.9, 1);
  CORE_blobs(ctx, w, h, rng, 90, 0.5, 1.2, [0xa9bdd0], 0.45, 1);
}

function CORE_texSand(ctx, w, h, seed) {
  const rng = new SeededRNG(seed);
  CORE_paintBase(ctx, w, h, 0xb9a77c, 0x9c8a62, { px: 3, py: 9, mid: 0.12, grain: 0.16, seed });
  CORE_blobs(ctx, w, h, rng, 800, 0.4, 1.2, [0xd8c89e, 0x847248, 0x6a5c3e, 0xe6d8b0], 0.5, 0.8);
  CORE_blobs(ctx, w, h, rng, 14, 1.5, 3.5, [0x5e5444, 0x7a7468], 0.6, 0.6);      // tiny pebbles
}

function CORE_texDirt(ctx, w, h, seed) {
  const rng = new SeededRNG(seed);
  CORE_paintBase(ctx, w, h, 0x4e3d2c, 0x33271c, { px: 6, py: 6, mid: 0.3, grain: 0.16, seed });
  CORE_blobs(ctx, w, h, rng, 500, 0.5, 1.6, [0x1e160f, 0x6a5844], 0.4, 0.7);
  CORE_blobs(ctx, w, h, rng, 34, 2, 5.5, [0x6e6254, 0x2a2018, 0x7c7266], 0.7, 0.55);   // pebbles
  CORE_cracks(ctx, w, h, rng, 6, 8, w * 0.04, 0x1a120c, 0.4, 1, 0.8);                  // rootlets
}

function CORE_texSkin(ctx, w, h, seed) {
  const rng = new SeededRNG(seed);
  CORE_paintBase(ctx, w, h, 0xcf9f80, 0xbb8568, { px: 4, py: 4, mid: 0.07, grain: 0.04, seed });
  CORE_blobs(ctx, w, h, rng, 60, 0.6, 1.4, [0x8a5a40], 0.2, 0.8);                 // freckles / weathering
  CORE_blobs(ctx, w, h, rng, 6, 12, 28, [0xb0604a], 0.07, 0.6);
}

function CORE_texHair(ctx, w, h, seed) {
  const rng = new SeededRNG(seed);
  CORE_paintBase(ctx, w, h, 0xb88a4c, 0x90622f, { px: 14, py: 2, mid: 0.25, grain: 0.08, seed });
  CORE_grainLines(ctx, w, h, rng, 60, [0x664020, 0x7a4c24], 0.5, 0.8, 2, 6);
  CORE_grainLines(ctx, w, h, rng, 46, [0xe6c080, 0xd0a45e, 0xf0d49a], 0.5, 0.6, 1.5, 6);
  CORE_strands(ctx, w, h, rng, 500, 14, 46, Math.PI / 2, 0.14, [0xdcb26c, 0x74481e, 0xc49248], 0.5, 0.7, 1.4);
}

function CORE_texEmber(ctx, w, h, seed) {
  const rng = new SeededRNG(seed);
  // glowing coal bed: hot orange matrix with darker crusted islands and white-yellow fissures
  CORE_paintBase(ctx, w, h, 0xff8a22, 0x7a1c04, { px: 5, py: 5, mid: 0.3, grain: 0.1, seed, sharp: 1.2 });
  CORE_blobs(ctx, w, h, rng, 26, 5, 14, [0x1e0803, 0x2e0e05], 0.7, 0.5);
  CORE_cracks(ctx, w, h, rng, 9, 9, w * 0.07, 0xffd070, 0.85, 2.2, 0.8);
  CORE_cracks(ctx, w, h, rng, 6, 7, w * 0.06, 0xfff2c0, 0.8, 1, 0.8);
  CORE_blobs(ctx, w, h, rng, 40, 0.6, 1.6, [0xffe9a0], 0.9, 1);
}

// name → painter (textures are created lazily, once, and cached)
const CORE_TEX_DEFS = {
  wood:        (c, w, h) => CORE_texWood(c, w, h, 0x755a40, 0x574230, 0x2a1c12, 0xa48868, 101),
  woodDark:    (c, w, h) => CORE_texWood(c, w, h, 0x45301f, 0x2c1e13, 0x100a06, 0x6a5038, 102),
  plank:       (c, w, h) => CORE_texPlank(c, w, h, 0x7a6248, 0x5e4a34, 0x2a1c12, 0xac9070, 103),
  bark:        (c, w, h) => CORE_texBark(c, w, h, 104),
  thatch:      (c, w, h) => CORE_texThatch(c, w, h, 105),
  stone:       (c, w, h) => CORE_texStone(c, w, h, 0x85878a, 0x66696d, 106, 0),
  rock:        (c, w, h) => {
    CORE_texStone(c, w, h, 0x6e7378, 0x4f5459, 107, 4);
    CORE_blobs(c, w, h, new SeededRNG(1071), 12, 5, 16, [0x74784a, 0x868a5e, 0x5a6248], 0.2, 0.5);   // lichen
  },
  rockDark:    (c, w, h) => CORE_texStone(c, w, h, 0x43474c, 0x2e3136, 108, 4),
  ore:         (c, w, h) => CORE_texOre(c, w, h, 109),
  iron:        (c, w, h) => CORE_texMetal(c, w, h, 0xa2a9b2, 0x848b95, 0xe6ecf2, 0x3a4048, 110, 0.3),
  chainmail:   (c, w, h) => CORE_texMetal(c, w, h, 0x7e858e, 0x5c626b, 0xe6ecf2, 0x16191e, 111, 0.85),
  ironDark:    (c, w, h) => CORE_texMetal(c, w, h, 0x50555d, 0x3a3e45, 0x9aa2ac, 0x121418, 112, 0),
  bronze:      (c, w, h) => {
    CORE_texMetal(c, w, h, 0xb47c40, 0x8e5c2a, 0xf0c080, 0x4a2c10, 113, 0);
    CORE_blobs(c, w, h, new SeededRNG(1131), 26, 2, 7, [0x4f8068, 0x5a8a74], 0.22, 0.5);             // verdigris
  },
  gold:        (c, w, h) => CORE_texMetal(c, w, h, 0xdcae40, 0xb48626, 0xfff0a8, 0x6a4a10, 114, 0),
  leather:     (c, w, h) => CORE_texLeather(c, w, h, 0x745236, 0x583c26, 0x26160c, 0xa8885e, 115),
  leatherDark: (c, w, h) => CORE_texLeather(c, w, h, 0x402d20, 0x2c1e15, 0x0e0805, 0x664c38, 116),
  hide:        (c, w, h) => CORE_texHide(c, w, h, 117),
  fur:         (c, w, h) => CORE_texFur(c, w, h, 0x6c4c30, 0x4c3420, [0x94704a, 0x5a3d24, 0x36240f, 0xaa8458], 118, 1),
  furDark:     (c, w, h) => CORE_texFur(c, w, h, 0x2c2826, 0x1a1817, [0x45413e, 0x1f1c1a, 0x0c0b0a, 0x565250], 119, 1),
  furGrey:     (c, w, h) => CORE_texFur(c, w, h, 0x7e7b77, 0x5c5956, [0xa29f9a, 0x66635f, 0x45423f, 0xbcb9b3], 120, 1),
  furWhite:    (c, w, h) => CORE_texFur(c, w, h, 0xd8d5ca, 0xb8b5a8, [0xf4f2ea, 0xc4c1b4, 0x9c998c, 0xffffff], 121, 1),
  skin:        (c, w, h) => CORE_texSkin(c, w, h, 122),
  hair:        (c, w, h) => CORE_texHair(c, w, h, 123),
  cloth:       (c, w, h) => CORE_texCloth(c, w, h, 0x6e6957, 0x565142, 0x1e1c14, 0xa8a288, 124),
  clothRed:    (c, w, h) => CORE_texCloth(c, w, h, 0x76241f, 0x541813, 0x1c0705, 0xb85a4a, 125),
  bone:        (c, w, h) => CORE_texBone(c, w, h, 126),
  rope:        (c, w, h) => CORE_texRope(c, w, h, 127),
  leaf:        (c, w, h) => CORE_texLeaf(c, w, h, 0x4a5c30, 0x33472a, [0x566a34, 0x384c26, 0x6a7a3e, 0x2a3a20], 128),
  leafDark:    (c, w, h) => CORE_texLeaf(c, w, h, 0x334628, 0x20301e, [0x3e5229, 0x26381e, 0x4e6034, 0x182616], 129),
  pine:        (c, w, h) => CORE_texPine(c, w, h, 0x2c4c38, 0x1c3428, [0x3c6448, 0x183024, 0x4e7858, 0x24402e], 130),
  pineDark:    (c, w, h) => CORE_texPine(c, w, h, 0x1c3228, 0x10201a, [0x284636, 0x0c1a14, 0x345644, 0x162a20], 131),
  snow:        (c, w, h) => CORE_texSnow(c, w, h, 132),
  sand:        (c, w, h) => CORE_texSand(c, w, h, 133),
  dirt:        (c, w, h) => CORE_texDirt(c, w, h, 134),
  ember:       (c, w, h) => CORE_texEmber(c, w, h, 135)
};

const CORE_TEX_SIZE = { skin: 64, snow: 128, sand: 128, stone: 128, ember: 128, dirt: 128, bone: 128, rope: 128 };

// name → material factory (`t` = the cached texture of the same name, or null)
const CORE_MAT_DEFS = {};
(function CORE_defineMats() {
  const lambert = (name) => { CORE_MAT_DEFS[name] = (t) => new THREE.MeshLambertMaterial({ map: t, flatShading: true }); };
  const metal = (name, rough, metalness) => {
    CORE_MAT_DEFS[name] = (t) => new THREE.MeshStandardMaterial({ map: t, flatShading: true, roughness: rough, metalness });
  };
  for (const n of ['wood', 'woodDark', 'plank', 'bark', 'thatch', 'stone', 'rock', 'rockDark', 'ore', 'leather', 'leatherDark',
    'hide', 'fur', 'furDark', 'furGrey', 'furWhite', 'skin', 'hair', 'cloth', 'clothRed', 'bone', 'rope', 'leaf', 'leafDark',
    'pine', 'pineDark', 'snow', 'sand', 'dirt']) lambert(n);
  metal('iron', 0.42, 0.38);
  metal('chainmail', 0.5, 0.32);
  metal('ironDark', 0.5, 0.4);
  metal('bronze', 0.4, 0.42);
  metal('gold', 0.3, 0.45);
  CORE_MAT_DEFS.ember = (t) => new THREE.MeshLambertMaterial({ color: 0x1a0a04, map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 1.15 });
  CORE_MAT_DEFS.runeBlue = () => new THREE.MeshLambertMaterial({ color: 0x0a1e30, emissive: 0x1e9cff, emissiveIntensity: 1.1 });
  CORE_MAT_DEFS.runeOrange = () => new THREE.MeshLambertMaterial({ color: 0x301606, emissive: 0xff6a12, emissiveIntensity: 1.1 });
  CORE_MAT_DEFS.black = () => new THREE.MeshLambertMaterial({ color: 0x0b0b0d, flatShading: true });
  CORE_MAT_DEFS.eye = () => new THREE.MeshStandardMaterial({ color: 0x08080a, roughness: 0.12, metalness: 0.1 });
})();

// tolerant aliases for near-miss names
const CORE_MAT_ALIAS = { planks: 'plank', metal: 'iron', steel: 'iron', chain: 'chainmail', straw: 'thatch', granite: 'rock',
  needle: 'pine', needles: 'pine', leaves: 'leaf', grass: 'leaf', earth: 'dirt', linen: 'cloth', flesh: 'skin', glow: 'ember' };

const CORE_tmpColor = new THREE.Color();

const Mats = {
  _mats: new Map(),
  _tex: new Map(),
  _colors: new Map(),
  _warned: new Set(),

  // All built-in material names.
  names: Object.keys(CORE_MAT_DEFS),

  has(name) { return Object.prototype.hasOwnProperty.call(CORE_MAT_DEFS, name); },

  // Cached shared material. Never mutate the returned material — clone it for a variant.
  get(name) {
    let m = this._mats.get(name);
    if (m) return m;
    let key = name;
    if (!this.has(key) && CORE_MAT_ALIAS[key]) key = CORE_MAT_ALIAS[key];
    if (!this.has(key)) {
      if (!this._warned.has(name)) { this._warned.add(name); console.warn('[Mats] unknown material "' + name + '" – using grey'); }
      m = this.color(0x808080);
    } else {
      m = this._mats.get(key);
      if (!m) {
        m = CORE_MAT_DEFS[key](this.texture(key));
        m.name = key;
        this._mats.set(key, m);
      }
    }
    this._mats.set(name, m);
    return m;
  },

  // Cached procedural texture behind a material name (null if that material has none). Clone to change `repeat`.
  texture(name) {
    if (CORE_MAT_ALIAS[name] && !CORE_TEX_DEFS[name]) name = CORE_MAT_ALIAS[name];
    let t = this._tex.get(name);
    if (t) return t;
    const paint = CORE_TEX_DEFS[name];
    if (!paint) return null;
    const size = CORE_TEX_SIZE[name] || 256;
    t = makeCanvasTexture(size, size, paint);
    t.name = name;
    this._tex.set(name, t);
    return t;
  },

  // Cached flat-shaded Lambert of a colour. `rough` (0..1) switches to a MeshStandardMaterial with that roughness.
  color(hex, opts = {}) {
    opts = opts || {};
    const col = CORE_tmpColor.set(hex).getHex();
    const flat = opts.flat !== false;
    const em = opts.emissive ? CORE_tmpColor.set(opts.emissive).getHex() : 0;
    const emI = opts.emissiveIntensity === undefined ? 1 : opts.emissiveIntensity;
    const rough = opts.rough;
    const metal = opts.metal || 0;
    const opacity = opts.opacity === undefined ? 1 : opts.opacity;
    const dbl = !!opts.doubleSide;
    const key = col + '|' + (flat ? 1 : 0) + '|' + em + '|' + emI + '|' + (rough === undefined ? '-' : rough) + '|' + metal + '|' + opacity + '|' + (dbl ? 1 : 0);
    let m = this._colors.get(key);
    if (m) return m;
    const params = { color: col, flatShading: flat };
    if (em) { params.emissive = em; params.emissiveIntensity = emI; }
    if (opacity < 1) { params.transparent = true; params.opacity = opacity; }
    if (dbl) params.side = THREE.DoubleSide;
    if (rough !== undefined || metal > 0) {
      params.roughness = rough === undefined ? 0.6 : rough;
      params.metalness = metal;
      m = new THREE.MeshStandardMaterial(params);
    } else {
      m = new THREE.MeshLambertMaterial(params);
    }
    this._colors.set(key, m);
    return m;
  },

  // Cached unlit colour (glows, eyes, UI-ish 3D markers).
  basic(hex, opts = {}) {
    opts = opts || {};
    const col = CORE_tmpColor.set(hex).getHex();
    const opacity = opts.opacity === undefined ? 1 : opts.opacity;
    const dbl = !!opts.doubleSide;
    const key = 'b|' + col + '|' + opacity + '|' + (dbl ? 1 : 0) + '|' + (opts.fog === false ? 0 : 1);
    let m = this._colors.get(key);
    if (m) return m;
    const params = { color: col, fog: opts.fog !== false };
    if (opacity < 1) { params.transparent = true; params.opacity = opacity; params.depthWrite = false; }
    if (dbl) params.side = THREE.DoubleSide;
    m = new THREE.MeshBasicMaterial(params);
    this._colors.set(key, m);
    return m;
  }
};

// ─────────────────────────────────────────────────────────────────────────────────────────────
// 4.7 Data tables (ids are FIXED)
// ─────────────────────────────────────────────────────────────────────────────────────────────
const ITEMS = {
  // ── resources ──────────────────────────────────────────────────────────────────────────────
  wood:        { name: 'Holz', type: 'resource', stack: 100, weight: 0.4, color: '#8a6238',
                 desc: 'Zähes Nordholz. Grundlage für Werkzeug, Feuer und jedes Langhaus.' },
  stone:       { name: 'Stein', type: 'resource', stack: 100, weight: 0.5, color: '#8b8d90',
                 desc: 'Grauer Fjordstein. Für Klingen, Feuerstellen und Öfen.' },
  flint:       { name: 'Feuerstein', type: 'resource', stack: 100, weight: 0.2, color: '#4a4f57',
                 desc: 'Scharfkantiger Feuerstein – ergibt Speerspitzen und Pfeilköpfe.' },
  fiber:       { name: 'Pflanzenfaser', type: 'resource', stack: 200, weight: 0.05, color: '#7f9a4a',
                 desc: 'Zähe Fasern aus Gräsern und Sträuchern. Wird zu Schnur und Bindung.' },
  hide:        { name: 'Leder', type: 'resource', stack: 100, weight: 0.2, color: '#a67c52',
                 desc: 'Gegerbte Tierhaut von Hirsch, Wildschwein oder Pferd.' },
  fur:         { name: 'Fell', type: 'resource', stack: 100, weight: 0.3, color: '#6b4a2e',
                 desc: 'Dichter Pelz von Wolf, Bär oder Mammut. Hält die Kälte des Nordens fern.' },
  iron_ore:    { name: 'Eisenerz', type: 'resource', stack: 100, weight: 1.0, color: '#8a5a3c',
                 desc: 'Rostrot geädertes Gestein aus den Hügeln und der Tundra. Im Schmelzofen wird daraus Eisen.' },
  iron_ingot:  { name: 'Eisenbarren', type: 'resource', stack: 100, weight: 0.8, color: '#9aa3ad',
                 desc: 'Geschmolzenes, gehämmertes Eisen – das Metall der Krieger.' },
  // trade goods (v2, §19.2): rare trophies of the hunt, sold to the traders of the Kattegat outpost
  wolf_pelt:    { name: 'Wolfsfell', type: 'resource', stack: 50, weight: 0.6, color: '#737884',
                  desc: 'Das ganze graue Winterfell eines Schattenwolfs, sauber abgezogen. Die Händler von Kattegat zahlen gutes Silber dafür.' },
  bear_pelt:    { name: 'Bärenpelz', type: 'resource', stack: 20, weight: 2.0, color: '#5c3d25',
                  desc: 'Schwerer, zottiger Pelz eines Nordischen Bären. Begehrte Handelsware – und der Beweis eines mutigen Jägers.' },
  mammoth_tusk: { name: 'Mammut-Stoßzahn', type: 'resource', stack: 10, weight: 6.0, color: '#e4d9bd',
                  desc: 'Mannslanges, geschwungenes Elfenbein aus der Tundra. Eine schwere Last, doch in Kattegat wiegt man es mit Silber auf.' },

  // ── food ───────────────────────────────────────────────────────────────────────────────────
  berries:       { name: 'Beeren', type: 'food', stack: 100, weight: 0.05, color: '#b0283c', hunger: 6, thirst: 3, hp: 0,
                   desc: 'Säuerliche Waldbeeren. Stillen etwas Hunger und Durst – Pflanzenfresser lieben sie.' },
  narco_berries: { name: 'Narkosebeeren', type: 'food', stack: 100, weight: 0.05, color: '#5a2a7a', hunger: 2, thirst: 0, hp: 0, torporSelf: 20,
                   desc: 'Dunkelviolette Beeren mit betäubendem Saft. Zutat für Betäubungswaffen; halten bewusstlose Tiere im Schlaf.' },
  apple:         { name: 'Apfel', type: 'food', stack: 50, weight: 0.15, color: '#b83a2a', hunger: 12, thirst: 5, hp: 0,
                   desc: 'Ein knackiger Wildapfel. Bestes Zähmfutter für Pflanzenfresser.' },
  raw_meat:      { name: 'Rohes Fleisch', type: 'food', stack: 40, weight: 0.3, color: '#b0413e', hunger: 14, thirst: 0, hp: -3,
                   desc: 'Blutig und zäh. Roh schlägt es auf den Magen – Raubtiere fressen es am liebsten.' },
  cooked_meat:   { name: 'Gebratenes Fleisch', type: 'food', stack: 40, weight: 0.25, color: '#8a4a24', hunger: 40, thirst: 0, hp: 25,
                   desc: 'Über dem Lagerfeuer gebraten. Macht satt und schließt Wunden.' },
  // tavern fare (v2, §19.2): bought from the innkeeper; optional `buff: { id, duration /* seconds */ }`
  heal_mead:      { name: 'Heil-Met', type: 'food', stack: 10, weight: 0.4, color: '#e0a23a', hunger: 0, thirst: 15, hp: 60,
                    desc: 'Goldener Honigmet, mit Heilkräutern der Völva angesetzt. Ein tiefer Zug schließt selbst klaffende Wunden.' },
  berserker_mead: { name: 'Berserker-Met', type: 'food', stack: 10, weight: 0.4, color: '#a8302a', hunger: 0, thirst: 10, hp: 0,
                    buff: { id: 'berserker', duration: 300 },
                    desc: 'Dunkelroter Met, scharf gewürzt nach altem Kriegerbrauch. Entfacht die Raserei der Berserker: Deine Hiebe im Nahkampf treffen eine Weile deutlich härter.' },
  skald_stew:     { name: 'Skalden-Eintopf', type: 'food', stack: 10, weight: 0.5, color: '#b47a3c', hunger: 55, thirst: 20, hp: 0,
                    buff: { id: 'skald', duration: 600 },
                    desc: 'Dampfender Eintopf aus Wurzeln, Wild und Gerste – dazu ein Lied des Skalden. Wärmt Leib und Seele: Hunger und Durst plagen dich lange Zeit nur halb so schnell.' },

  // ── rune magic (v5, §22.7) ─────────────────────────────────────────────────────────────────
  // staff: equipped through G.magic (Charakter → Runenmagie), never a hand item; `sockets` = RUNE_STAFFS[id].sockets.
  // rune: socketed into a staff at the Runen-Gelehrter (effects in SOCKET_RUNES). tome: raises a spell rank.
  // mana_mead: food with `mana` (restored at once by the player) + the 'mana' buff (+50 % mana regeneration).
  rune_staff_wood: { name: 'Holz-Runenstab', type: 'staff', stack: 1, weight: 2.0, color: '#8a6a42', sockets: 1,
                     desc: 'Ein Eschenstab mit eingebrannten Runen und einem Sockel. Angelegt (Charakter → Runenmagie) wirkst du damit Runenzauber.' },
  rune_staff_iron: { name: 'Eisen-Runenstab', type: 'staff', stack: 1, weight: 3.0, color: '#9aa3ad', sockets: 2,
                     desc: 'Eisenbeschlagener Runenstab mit zwei Sockeln: +5 % Zauberschaden und +20 maximales Mana.' },
  rune_thunder:    { name: 'Donner-Rune', type: 'rune', stack: 10, weight: 0.2, color: '#ffd35a',
                     desc: 'Ein Runenstein, in dem Thors Donner grollt. Gesockelt: +1 Kettenblitz-Sprung, +10 % Blitzschaden.' },
  rune_frost:      { name: 'Frost-Rune', type: 'rune', stack: 10, weight: 0.2, color: '#7fd0ff',
                     desc: 'Eiskalter Runenstein aus Niflheim. Gesockelt: +1 s Verlangsamung und Unterkühlung, +10 % Frostschaden.' },
  rune_soul:       { name: 'Seelen-Rune', type: 'rune', stack: 10, weight: 0.2, color: '#8fdc7a',
                     desc: 'Ein grün schimmernder Runenstein voller Lebenskraft. Gesockelt: +20 % Mana-Regeneration, +10 % Heilung.' },
  rune_tome:       { name: 'Uralter Runen-Foliant', type: 'tome', stack: 10, weight: 1.0, color: '#7a4fb0',
                     desc: 'Ein brüchiges Buch voller vergessener Runenformeln. Damit steigerst du einen Zauber auf einen höheren Rang.' },
  mana_mead:       { name: 'Mana-Met', type: 'food', stack: 10, weight: 0.4, color: '#5a6cff', hunger: 0, thirst: 10, hp: 0, mana: 60,
                     buff: { id: 'mana', duration: 180 },
                     desc: 'Tiefblauer Met mit Runenkräutern. Stellt sofort 60 Mana wieder her; danach fließt dein Mana 3 Minuten lang 50 % schneller.' },

  // ── drink ──────────────────────────────────────────────────────────────────────────────────
  waterskin_empty: { name: 'Leerer Trinkschlauch', type: 'drink', stack: 1, weight: 0.3, color: '#8a6a48', thirst: 0, becomes: null, drinkable: false,
                     desc: 'Ein Schlauch aus Leder. An einer Quelle füllen – oder Meerwasser schöpfen und am Feuer abkochen.' },
  waterskin_sea:   { name: 'Trinkschlauch (Meerwasser)', type: 'drink', stack: 1, weight: 1.2, color: '#3f6a7a', thirst: 0, becomes: null, drinkable: false,
                     desc: 'Salziges Fjordwasser. Ungenießbar – erst am Lagerfeuer abkochen.' },
  waterskin_full:  { name: 'Gefüllter Trinkschlauch', type: 'drink', stack: 1, weight: 1.2, color: '#4f8fb8', thirst: 55, becomes: 'waterskin_empty', drinkable: true,
                     desc: 'Klares Trinkwasser für lange Wege.' },

  // ── tools ──────────────────────────────────────────────────────────────────────────────────
  stone_axe:  { name: 'Steinaxt', type: 'tool', tool: 'axe', stack: 1, weight: 2.0, color: '#8b8d90',
                dmg: 12, torpor: 0, range: 2.4, cooldown: 0.65, woodMult: 1, stoneMult: 0, stamina: 5, knockback: 1.5, anim: 'chop',
                desc: 'Ein behauener Stein an einem Holzstiel. Fällt Bäume und spaltet Schädel.' },
  stone_pick: { name: 'Spitzhacke', type: 'tool', tool: 'pick', stack: 1, weight: 2.0, color: '#7d8085',
                dmg: 9, torpor: 0, range: 2.3, cooldown: 0.7, woodMult: 0, stoneMult: 1, stamina: 5, knockback: 1, anim: 'chop',
                desc: 'Bricht Stein und Feuerstein aus Felsen und Erz aus dem Berg.' },
  iron_axe:   { name: 'Eisenaxt', type: 'tool', tool: 'axe', stack: 1, weight: 3.0, color: '#9aa3ad',
                dmg: 24, torpor: 0, range: 2.5, cooldown: 0.6, woodMult: 2, stoneMult: 0, stamina: 5, knockback: 2, anim: 'chop',
                desc: 'Geschmiedete Bartaxt. Fällt Bäume doppelt so schnell – und beißt tief.' },
  iron_pick:  { name: 'Eisenspitzhacke', type: 'tool', tool: 'pick', stack: 1, weight: 3.0, color: '#8f98a2',
                dmg: 16, torpor: 0, range: 2.4, cooldown: 0.65, woodMult: 0, stoneMult: 2, stamina: 5, knockback: 1.5, anim: 'chop',
                desc: 'Eiserne Hacke. Doppelter Ertrag aus Fels und Erzadern.' },
  torch:      { name: 'Fackel', type: 'tool', tool: 'torch', stack: 1, weight: 0.8, color: '#ff9a3c',
                dmg: 6, torpor: 0, range: 2.0, cooldown: 0.6, woodMult: 0, stoneMult: 0, stamina: 3, knockback: 1, anim: 'swing', light: true,
                desc: 'Spendet Licht in den langen Nächten des Nordens.' },

  // ── weapons ────────────────────────────────────────────────────────────────────────────────
  wood_club:  { name: 'Holzkeule', type: 'weapon', tool: 'club', stack: 1, weight: 2.0, color: '#7a5632',
                dmg: 10, torpor: 0, range: 2.3, cooldown: 0.7, woodMult: 0, stoneMult: 0, stamina: 6, knockback: 3, anim: 'swing',
                desc: 'Ein schwerer Knüppel. Grob, aber besser als bloße Fäuste.' },
  tranq_club: { name: 'Betäubungskeule', type: 'weapon', tool: 'club', stack: 1, weight: 2.5, color: '#6a3f8a',
                dmg: 4, torpor: 30, range: 2.4, cooldown: 0.8, woodMult: 0, stoneMult: 0, stamina: 8, knockback: 2, anim: 'swing',
                desc: 'Mit Narkosebeeren-Sud getränkte Keule. Schlägt Tiere bewusstlos, statt sie zu töten – der erste Schritt zum Zähmen.' },
  spear:      { name: 'Speer', type: 'weapon', tool: 'spear', stack: 1, weight: 2.0, color: '#9a8a6a',
                dmg: 18, torpor: 0, range: 3.2, cooldown: 0.75, woodMult: 0, stoneMult: 0, stamina: 7, knockback: 2.5, anim: 'stab',
                desc: 'Langer Jagdspeer mit Feuersteinspitze. Hält Zähne und Hauer auf Abstand.' },
  iron_sword: { name: 'Wikinger-Schwert', type: 'weapon', tool: 'sword', stack: 1, weight: 3.0, color: '#c0c8d0',
                dmg: 34, torpor: 0, range: 2.7, cooldown: 0.55, woodMult: 0, stoneMult: 0, stamina: 8, knockback: 3, anim: 'swing',
                desc: 'Zweischneidige Klinge aus gefaltetem Eisen. Schnell, tödlich, eines Jarls würdig.' },
  bow:        { name: 'Jagdbogen', type: 'weapon', tool: 'bow', stack: 1, weight: 1.5, color: '#8a5a30',
                dmg: 0, torpor: 0, range: 60, cooldown: 0.9, woodMult: 0, stoneMult: 0, stamina: 6, knockback: 0, anim: 'shoot',
                ammo: ['arrow', 'tranq_arrow'], projectileSpeed: 45,
                desc: 'Eibenbogen für die Jagd aus der Ferne. Verschießt Pfeile und Betäubungspfeile ([Q] wechselt).' },
  // battle axes (v2, §19.2): forged by the smith of the Kattegat outpost; poor at felling trees (woodMult 0.5).
  // `frost` = flat bonus frost damage against creatures (combat).
  war_axe:       { name: 'Kriegsaxt', type: 'weapon', tool: 'axe', stack: 1, weight: 4.0, color: '#8f98a2',
                   dmg: 30, torpor: 0, range: 2.6, cooldown: 0.66, woodMult: 0.5, stoneMult: 0, stamina: 9, knockback: 4.5, anim: 'chop',
                   desc: 'Langstielige Bartaxt, für die Schlacht geschmiedet statt für den Wald. Wuchtige Hiebe, die selbst einen Bären zurückwerfen.' },
  frostbite_axe: { name: 'Frostbiss-Axt', type: 'weapon', tool: 'axe', stack: 1, weight: 3.6, color: '#7cc6f2',
                   dmg: 36, torpor: 0, range: 2.7, cooldown: 0.62, woodMult: 0.5, stoneMult: 0, stamina: 9, knockback: 4, anim: 'chop', frost: 10,
                   desc: 'Runenaxt, im Gletscherwasser des Nordens gehärtet. Ihre eisblaue Schneide beißt mit der Kälte Niflheims: Jeder Treffer fügt Tieren zusätzlichen Frostschaden zu.' },

  // ── ammo ───────────────────────────────────────────────────────────────────────────────────
  arrow:       { name: 'Pfeil', type: 'ammo', stack: 50, weight: 0.1, color: '#b0a080', dmg: 22, torpor: 0,
                 desc: 'Befiederter Pfeil mit Feuersteinspitze.' },
  tranq_arrow: { name: 'Betäubungspfeil', type: 'ammo', stack: 50, weight: 0.1, color: '#8a4fb0', dmg: 3, torpor: 55,
                 desc: 'In Narkosesud getauchter Pfeil. Kaum Schaden, aber starke Betäubung – ideal für scheue und gefährliche Tiere.' },

  // ── shield / armor ─────────────────────────────────────────────────────────────────────────
  round_shield:  { name: 'Rundschild', type: 'shield', stack: 1, weight: 5.0, color: '#8a2a22', block: 0.7, stamina: 8,
                   desc: 'Bemalter Lindenholzschild mit Lederrand. Rechte Maustaste halten: blockt 70 % des Schadens von vorn.' },
  leather_armor: { name: 'Lederrüstung', type: 'armor', slot: 'body', stack: 1, weight: 6.0, color: '#7b5030', armor: 0.15, warm: false,
                   desc: 'Wams aus gehärtetem Leder. Leichter Schutz (15 %).' },
  fur_armor:     { name: 'Fellrüstung', type: 'armor', slot: 'body', stack: 1, weight: 8.0, color: '#6a4a2f', armor: 0.25, warm: true,
                   desc: 'Dicker Pelzmantel mit Schulterfellen. Schützt (25 %) und hält in Tundra und Nacht warm.' },
  iron_armor:    { name: 'Eisenrüstung (Kettenhemd)', type: 'armor', slot: 'body', stack: 1, weight: 14.0, color: '#7d8690', armor: 0.42, warm: false,
                   desc: 'Genietetes Kettenhemd. Schwer, aber kaum zu durchdringen (42 %).' },
  iron_helmet:   { name: 'Eisenhelm', type: 'armor', slot: 'head', stack: 1, weight: 4.0, color: '#8f98a2', armor: 0.14, warm: false,
                   desc: 'Nasalhelm aus Eisen. Zusätzlicher Schutz für den Kopf (14 %).' },

  // ── saddles ────────────────────────────────────────────────────────────────────────────────
  horse_saddle:   { name: 'Pferdesattel', type: 'saddle', species: 'horse', stack: 1, weight: 8.0, color: '#7a4a28',
                    desc: 'Ledersattel mit Steigbügeln. Macht ein gezähmtes Wildpferd reitbar.' },
  bear_saddle:    { name: 'Bärensattel', type: 'saddle', species: 'bear', stack: 1, weight: 14.0, color: '#5a3a22',
                    desc: 'Breiter, fellgepolsterter Sattel für den Rücken eines Nordischen Bären.' },
  mammoth_saddle: { name: 'Mammut-Kriegssattel', type: 'saddle', species: 'mammoth', stack: 1, weight: 25.0, color: '#8a2a22',
                    desc: 'Kriegsplattform mit Bannern für ein Wollmammut. Wer hier oben reitet, dem gehört der Norden.' },

  // ── currency (v2, §19.2) ───────────────────────────────────────────────────────────────────
  // Never sits in an inventory slot in normal play: Inventory.add() pays it into the wallet (G.craft). `value` is in Hacksilber.
  hacksilver: { name: 'Hacksilber', type: 'currency', stack: 9999, weight: 0, color: '#c3ccd6', value: 1,
                desc: 'Zerhackte Armreife, Barrenstücke und fremde Münzen – nach Gewicht gehandelt. Die Währung des Nordens.' },
  gold_coin:  { name: 'Goldmünze', type: 'currency', stack: 9999, weight: 0, color: '#e9b93c', value: 100,
                desc: 'Schwere Goldmünze aus fernen Reichen im Süden. Eine einzige wiegt hundert Stücke Hacksilber auf.' }
};

const RECIPES = {
  // ── by hand ────────────────────────────────────────────────────────────────────────────────
  stone_axe:       { count: 1, cost: { wood: 2, stone: 2, fiber: 1 }, station: null, engram: 'e_basics', xp: 6 },
  stone_pick:      { count: 1, cost: { wood: 2, stone: 3, fiber: 1 }, station: null, engram: 'e_basics', xp: 6 },
  torch:           { count: 1, cost: { wood: 1, fiber: 2 }, station: null, engram: 'e_basics', xp: 3 },
  wood_club:       { count: 1, cost: { wood: 4, fiber: 1 }, station: null, engram: 'e_basics', xp: 4 },
  spear:           { count: 1, cost: { wood: 4, flint: 2, fiber: 3 }, station: null, engram: 'e_spear', xp: 8 },
  waterskin_empty: { count: 1, cost: { hide: 3, fiber: 4 }, station: null, engram: 'e_waterskin', xp: 8 },
  arrow:           { count: 4, cost: { wood: 2, flint: 1, fiber: 1 }, station: null, engram: 'e_bow', xp: 3 },
  // ── campfire ───────────────────────────────────────────────────────────────────────────────
  cooked_meat:     { count: 1, cost: { raw_meat: 1 }, station: 'campfire', engram: 'e_basics', xp: 2 },
  waterskin_full:  { count: 1, cost: { waterskin_sea: 1 }, station: 'campfire', engram: 'e_waterskin', xp: 2 },
  // ── workbench ──────────────────────────────────────────────────────────────────────────────
  tranq_club:      { count: 1, cost: { wood: 6, hide: 2, fiber: 6, narco_berries: 10 }, station: 'workbench', engram: 'e_tranq_club', xp: 12 },
  tranq_arrow:     { count: 4, cost: { arrow: 4, narco_berries: 6 }, station: 'workbench', engram: 'e_tranq_arrow', xp: 5 },
  bow:             { count: 1, cost: { wood: 10, fiber: 14, hide: 2 }, station: 'workbench', engram: 'e_bow', xp: 14 },
  round_shield:    { count: 1, cost: { wood: 14, hide: 4, fiber: 6 }, station: 'workbench', engram: 'e_shield', xp: 14 },
  leather_armor:   { count: 1, cost: { hide: 12, fiber: 10 }, station: 'workbench', engram: 'e_leather', xp: 18 },
  fur_armor:       { count: 1, cost: { fur: 10, hide: 6, fiber: 12 }, station: 'workbench', engram: 'e_fur', xp: 24 },
  iron_axe:        { count: 1, cost: { iron_ingot: 4, wood: 4, hide: 1 }, station: 'workbench', engram: 'e_iron_tools', xp: 22 },
  iron_pick:       { count: 1, cost: { iron_ingot: 4, wood: 4, hide: 1 }, station: 'workbench', engram: 'e_iron_tools', xp: 22 },
  iron_sword:      { count: 1, cost: { iron_ingot: 8, wood: 2, hide: 2 }, station: 'workbench', engram: 'e_sword', xp: 32 },
  iron_armor:      { count: 1, cost: { iron_ingot: 14, hide: 6, fiber: 8 }, station: 'workbench', engram: 'e_iron_armor', xp: 45 },
  iron_helmet:     { count: 1, cost: { iron_ingot: 6, hide: 2 }, station: 'workbench', engram: 'e_iron_armor', xp: 24 },
  horse_saddle:    { count: 1, cost: { hide: 12, fiber: 16, wood: 4 }, station: 'workbench', engram: 'e_horse_saddle', xp: 35 },
  bear_saddle:     { count: 1, cost: { hide: 18, fur: 12, fiber: 24, iron_ingot: 6 }, station: 'workbench', engram: 'e_bear_saddle', xp: 50 },
  mammoth_saddle:  { count: 1, cost: { wood: 20, hide: 30, fur: 24, fiber: 40, iron_ingot: 14 }, station: 'workbench', engram: 'e_mammoth_saddle', xp: 90 },
  // v5 (§22.7): rune staffs
  rune_staff_wood: { count: 1, cost: { wood: 12, fiber: 6, flint: 4, hide: 2 }, station: 'workbench', engram: 'e_rune_staff', xp: 20 },
  rune_staff_iron: { count: 1, cost: { iron_ingot: 6, wood: 8, hide: 3, wolf_pelt: 1 }, station: 'workbench', engram: 'e_rune_staff_iron', xp: 45 },
  // ── furnace ────────────────────────────────────────────────────────────────────────────────
  iron_ingot:      { count: 1, cost: { iron_ore: 2, wood: 1 }, station: 'furnace', engram: 'e_furnace', xp: 3 }
};

const BUILD_PIECES = {
  foundation:  { name: 'Holz-Fundament', category: 'snap', snap: 'foundation', cost: { wood: 10, stone: 4 }, engram: 'e_shelter', needsWorkbench: false, hp: 600,
                 desc: 'Bohlendeck auf Pfählen (4 × 4 m). Gleicht Gelände aus; Wände rasten an seinen Kanten ein.' },
  wall:        { name: 'Holzwand', category: 'snap', snap: 'wall', cost: { wood: 8 }, engram: 'e_shelter', needsWorkbench: false, hp: 400,
                 desc: 'Massive Bohlenwand, 4 m breit und 3 m hoch.' },
  wall_window: { name: 'Wand mit Fenster', category: 'snap', snap: 'wall', cost: { wood: 7, fiber: 2 }, engram: 'e_shelter', needsWorkbench: false, hp: 350,
                 desc: 'Bohlenwand mit Fensterluke und Läden.' },
  doorframe:   { name: 'Türrahmen mit Tür', category: 'snap', snap: 'wall', cost: { wood: 9, fiber: 2 }, engram: 'e_shelter', needsWorkbench: false, hp: 350,
                 desc: 'Wand mit Durchgang und angeschlagener Bohlentür.' },
  roof:        { name: 'Holz-Dachschräge', category: 'snap', snap: 'roof', cost: { wood: 8, fiber: 4 }, engram: 'e_shelter', needsWorkbench: false, hp: 300,
                 desc: 'Schräges Dach für ein 4 × 4-m-Feld. [R] wählt die Neigungsrichtung.' },
  palisade:    { name: 'Palisadenwall', category: 'free', snap: null, cost: { wood: 12 }, engram: 'e_palisade', needsWorkbench: false, hp: 700,
                 desc: 'Reihe angespitzter Stämme. Frei platzierbar – hält Wölfe und Bären draußen.' },
  campfire:    { name: 'Lagerfeuer', category: 'free', snap: null, cost: { wood: 4, stone: 5 }, engram: 'e_basics', needsWorkbench: false, hp: 150,
                 desc: 'Wärme, Licht und Kochstelle: brät Fleisch und kocht Meerwasser ab.' },
  workbench:   { name: 'Wikinger-Werkbank', category: 'free', snap: null, cost: { wood: 20, stone: 8, fiber: 6 }, engram: 'e_workbench', needsWorkbench: false, hp: 300,
                 desc: 'Werkbank für Waffen, Rüstungen und Sättel.' },
  furnace:     { name: 'Schmelzofen', category: 'free', snap: null, cost: { stone: 35, wood: 10, flint: 4 }, engram: 'e_furnace', needsWorkbench: true, hp: 500,
                 desc: 'Gemauerter Ofen. Schmilzt Eisenerz zu Barren. Benötigt eine Werkbank in der Nähe.' },
  torch_stand: { name: 'Fackelständer', category: 'free', snap: null, cost: { wood: 4, fiber: 3 }, engram: 'e_palisade', needsWorkbench: false, hp: 100,
                 desc: 'Stehende Fackel. Erhellt Hof und Wall.' },
  chest:       { name: 'Vorratstruhe', category: 'free', snap: null, cost: { wood: 16, fiber: 4 }, engram: 'e_chest', needsWorkbench: false, hp: 250,
                 desc: 'Eisenbeschlagene Truhe mit 16 Plätzen für Vorräte.' },
  bed:         { name: 'Bett', category: 'free', snap: null, cost: { wood: 14, hide: 4, fiber: 12 }, engram: 'e_bed', needsWorkbench: false, hp: 200,
                 desc: 'Fellbedecktes Lager. Setzt deinen Spawnpunkt und lässt dich die Nacht verschlafen.' },
  karve:       { name: 'Wikinger-Karve', category: 'ship', snap: null, cost: { wood: 80, hide: 12, fiber: 40, iron_ingot: 10 }, engram: 'e_karve', needsWorkbench: true, hp: 800,
                 desc: 'Kleines geklinkertes Langschiff mit Drachensteven. In mindestens knietiefem Wasser dicht am Ufer (höchstens 15 m) und nahe einer Werkbank zu Wasser lassen.' },
  // v4 (§21.5): appended last so the build bar order of all older pieces stays unchanged
  rune_altar:  { name: 'Runen-Opferaltar', category: 'free', snap: null, cost: { stone: 60, iron_ingot: 8, flint: 12 }, engram: 'e_rune_altar', needsWorkbench: false, hp: 900,
                 desc: 'Uralter Opferstein mit glühenden Runen. Im Seelen-Ritual bindest du gezähmte Tiere an deinen Runen-Talisman.' }
};

const ERAS = [
  { id: 1, name: 'Stein-Ära', key: 'era1', desc: 'Stein, Holz und Feuer – das nackte Überleben.' },
  { id: 2, name: 'Fell- & Leder-Ära', key: 'era2', desc: 'Jagd, Bogen und warme Kleidung.' },
  { id: 3, name: 'Bronze- & Eisen-Ära', key: 'era3', desc: 'Schmelzofen, Eisenwerkzeug und Kettenhemd.' },
  { id: 4, name: 'Sättel & Bootsbau', key: 'era4', desc: 'Reittiere und die Karve – der Norden liegt dir zu Füßen.' }
];

const ENGRAMS = {
  // ── era 1 ──────────────────────────────────────────────────────────────────────────────────
  e_basics:         { name: 'Überlebenskunst', era: 1, level: 1, cost: 0, starter: true, requires: [],
                      recipes: ['stone_axe', 'stone_pick', 'torch', 'wood_club', 'cooked_meat'], pieces: ['campfire'],
                      desc: 'Was jeder Schiffbrüchige weiß: Steinwerkzeug, Keule, Fackel und ein wärmendes Lagerfeuer.' },
  e_waterskin:      { name: 'Trinkschlauch', era: 1, level: 2, cost: 2, starter: false, requires: [],
                      recipes: ['waterskin_empty', 'waterskin_full'], pieces: [],
                      desc: 'Wasser für unterwegs: an Quellen füllen oder Meerwasser am Feuer abkochen.' },
  e_spear:          { name: 'Jagdspeer', era: 1, level: 2, cost: 2, starter: false, requires: [],
                      recipes: ['spear'], pieces: [],
                      desc: 'Lange Stoßwaffe mit großer Reichweite.' },
  e_shelter:        { name: 'Holzbau', era: 1, level: 2, cost: 3, starter: false, requires: [],
                      recipes: [], pieces: ['foundation', 'wall', 'wall_window', 'doorframe', 'roof'],
                      desc: 'Fundamente, Wände, Türen und Dächer – ein Langhaus gegen Sturm und Wölfe.' },
  e_workbench:      { name: 'Werkbank', era: 1, level: 3, cost: 3, starter: false, requires: [],
                      recipes: [], pieces: ['workbench'],
                      desc: 'Schaltet die Wikinger-Werkbank frei – Voraussetzung für fast alle fortgeschrittenen Güter.' },
  e_chest:          { name: 'Vorratstruhe', era: 1, level: 3, cost: 2, starter: false, requires: [],
                      recipes: [], pieces: ['chest'],
                      desc: 'Sicherer Stauraum für Beute und Vorräte.' },
  e_tranq_club:     { name: 'Betäubungskeule', era: 1, level: 3, cost: 3, starter: false, requires: ['e_workbench'],
                      recipes: ['tranq_club'], pieces: [],
                      desc: 'Schlägt Tiere bewusstlos – der Beginn jeder Zähmung.' },
  // ── era 2 ──────────────────────────────────────────────────────────────────────────────────
  e_leather:        { name: 'Lederverarbeitung', era: 2, level: 4, cost: 4, starter: false, requires: ['e_workbench'],
                      recipes: ['leather_armor'], pieces: [],
                      desc: 'Gehärtetes Leder wird zur ersten Rüstung.' },
  e_bed:            { name: 'Schlafstatt', era: 2, level: 4, cost: 3, starter: false, requires: ['e_shelter'],
                      recipes: [], pieces: ['bed'],
                      desc: 'Ein Bett setzt deinen Spawnpunkt und überbrückt die Nacht.' },
  e_bow:            { name: 'Bogenbau', era: 2, level: 4, cost: 5, starter: false, requires: ['e_workbench'],
                      recipes: ['bow', 'arrow'], pieces: [],
                      desc: 'Jagdbogen und Pfeile für den Kampf auf Distanz.' },
  e_shield:         { name: 'Schildbau', era: 2, level: 5, cost: 4, starter: false, requires: ['e_workbench'],
                      recipes: ['round_shield'], pieces: [],
                      desc: 'Der Rundschild der Nordmänner blockt Angriffe von vorn.' },
  e_palisade:       { name: 'Befestigung', era: 2, level: 5, cost: 3, starter: false, requires: ['e_shelter'],
                      recipes: [], pieces: ['palisade', 'torch_stand'],
                      desc: 'Palisadenwälle und Fackelständer sichern dein Lager.' },
  e_fur:            { name: 'Kürschnerei', era: 2, level: 6, cost: 5, starter: false, requires: ['e_leather'],
                      recipes: ['fur_armor'], pieces: [],
                      desc: 'Warme Fellrüstung für Tundra und eisige Nächte.' },
  e_tranq_arrow:    { name: 'Betäubungspfeile', era: 2, level: 5, cost: 5, starter: false, requires: ['e_bow', 'e_tranq_club'],
                      recipes: ['tranq_arrow'], pieces: [],
                      desc: 'Betäubung aus sicherer Entfernung – für Pferd, Bär und Mammut.' },
  // the first mount needs no iron: bow → tranq arrows → leather saddle is the way into the saddle around level 5–6
  e_horse_saddle:   { name: 'Pferdesattel', era: 2, level: 5, cost: 4, starter: false, requires: ['e_leather'],
                      recipes: ['horse_saddle'], pieces: [],
                      desc: 'Ein Ledersattel ganz ohne Eisen: Reite ein gezähmtes Wildpferd – das schnellste Tier der Insel.' },
  // v5 (§22.7): the way into rune magic (appended at the end of era 2)
  e_rune_staff:     { name: 'Runenstab', era: 2, level: 3, cost: 2, starter: false, requires: ['e_workbench'],
                      recipes: ['rune_staff_wood'], pieces: [],
                      desc: 'Ein Eschenstab mit Runensockel – der Schlüssel zur Runenmagie.' },
  // ── era 3 ──────────────────────────────────────────────────────────────────────────────────
  e_furnace:        { name: 'Eisenverhüttung', era: 3, level: 7, cost: 6, starter: false, requires: ['e_workbench'],
                      recipes: ['iron_ingot'], pieces: ['furnace'],
                      desc: 'Der Schmelzofen verwandelt Erz und Holz in Eisenbarren.' },
  e_iron_tools:     { name: 'Eisenwerkzeug', era: 3, level: 8, cost: 6, starter: false, requires: ['e_furnace'],
                      recipes: ['iron_axe', 'iron_pick'], pieces: [],
                      desc: 'Axt und Spitzhacke aus Eisen – doppelter Ertrag.' },
  e_sword:          { name: 'Schwertschmiede', era: 3, level: 9, cost: 7, starter: false, requires: ['e_furnace'],
                      recipes: ['iron_sword'], pieces: [],
                      desc: 'Das Wikinger-Schwert: die tödlichste Klinge des Nordens.' },
  e_iron_armor:     { name: 'Plattnerei', era: 3, level: 10, cost: 8, starter: false, requires: ['e_furnace', 'e_leather'],
                      recipes: ['iron_armor', 'iron_helmet'], pieces: [],
                      desc: 'Kettenhemd und Eisenhelm – der beste Schutz, den Eisen bieten kann.' },
  // v4 (§21.5): the buildable rune altar (the village altar in Kattegat needs no engram)
  e_rune_altar:     { name: 'Runenritual', era: 3, level: 9, cost: 6, starter: false, requires: ['e_furnace'],
                      recipes: [], pieces: ['rune_altar'],
                      desc: 'Erbaue einen Runen-Opferaltar: das Seelen-Ritual verwandelt Pferd, Wolf, Bär und Mammut in Elementar-Gefährten.' },
  // v5 (§22.7)
  e_rune_staff_iron: { name: 'Eisen-Runenstab', era: 3, level: 9, cost: 5, starter: false, requires: ['e_furnace', 'e_rune_staff'],
                      recipes: ['rune_staff_iron'], pieces: [],
                      desc: 'Ein eisenbeschlagener Runenstab mit zwei Sockeln für mächtigere Runen.' },
  // ── era 4 ──────────────────────────────────────────────────────────────────────────────────
  e_karve:          { name: 'Bootsbau', era: 4, level: 10, cost: 8, starter: false, requires: ['e_furnace'],
                      recipes: [], pieces: ['karve'],
                      desc: 'Die Wikinger-Karve trägt dich über die Fjorde.' },
  e_bear_saddle:    { name: 'Bärensattel', era: 4, level: 10, cost: 8, starter: false, requires: ['e_horse_saddle'],
                      recipes: ['bear_saddle'], pieces: [],
                      desc: 'Reite einen Nordischen Bären in die Schlacht.' },
  e_mammoth_saddle: { name: 'Mammut-Kriegssattel', era: 4, level: 12, cost: 12, starter: false, requires: ['e_bear_saddle'],
                      recipes: ['mammoth_saddle'], pieces: [],
                      desc: 'Die Krönung: ein Wollmammut als Reittier, das Wälder niederstampft.' }
};

const SKILLS = {
  woodcutting: { name: 'Holzfällen', desc: 'Bäume fallen schneller und geben mehr Holz. Wächst mit jedem Axthieb.' },
  mining:      { name: 'Bergbau', desc: 'Mehr Stein, Feuerstein und Erz pro Schlag mit der Spitzhacke.' },
  weapons:     { name: 'Waffenkunst', desc: 'Mehr Schaden mit allen Waffen. Wächst im Kampf.' },
  athletics:   { name: 'Athletik', desc: 'Sprinten, Springen, Rollen und Schwimmen kosten weniger Ausdauer.' },
  beastmaster: { name: 'Bestienmeister', desc: 'Schnelleres Zähmen, stärkere Gefährten und ausdauerndere Reittiere.' }
};

// drops: [{ id, min, max, chance? }] – `chance` (0..1, default 1) is the probability that the entry drops at all (v2, §19.2).
const CREATURE_DEFS = {
  deer: {
    name: 'Hirsch', desc: 'Scheu und flink. Liefert Fleisch und Leder.',
    hp: 60, stamina: 100, walkSpeed: 2.4, runSpeed: 10, turnSpeed: 5.0,
    dmg: 0, attackRange: 1.4, attackCooldown: 2.0, temperament: 'skittish', aggroRange: 22,
    tameable: false, rideable: false, saddle: null, diet: 'herb',
    torporMax: 60, torporDecay: 1.0, tameNeed: 40,
    drops: [{ id: 'raw_meat', min: 2, max: 4 }, { id: 'hide', min: 2, max: 4 }],
    xp: 18, radius: 0.55, height: 1.55, carry: 0, biomes: ['meadow', 'forest'], count: 12, packSize: 3, knockback: 0,
    ability: null, color: '#9a7248'
  },
  boar: {
    name: 'Wildschwein', desc: 'Friedlich, bis man es reizt – dann stürmt es los. Gezähmt sammelt es Beeren.',
    hp: 110, stamina: 120, walkSpeed: 2.2, runSpeed: 7.5, turnSpeed: 4.0,
    dmg: 9, attackRange: 1.7, attackCooldown: 1.5, temperament: 'neutral', aggroRange: 10,
    tameable: true, rideable: false, saddle: null, diet: 'herb',
    torporMax: 90, torporDecay: 0.9, tameNeed: 60,
    drops: [{ id: 'raw_meat', min: 3, max: 5 }, { id: 'hide', min: 2, max: 3 },
            { id: 'hacksilver', min: 1, max: 4, chance: 0.5 }],
    xp: 30, radius: 0.6, height: 1.0, carry: 60, biomes: ['forest', 'meadow'], count: 9, packSize: 1, knockback: 3,
    ability: null, color: '#5a4636'
  },
  wolf: {
    name: 'Schattenwolf', desc: 'Jagt im Rudel, nachts besonders angriffslustig. Gezähmt ein treuer Kampfgefährte.',
    hp: 130, stamina: 160, walkSpeed: 3.0, runSpeed: 9, turnSpeed: 5.5,
    dmg: 14, attackRange: 1.9, attackCooldown: 1.2, temperament: 'aggressive', aggroRange: 26,
    tameable: true, rideable: false, saddle: null, diet: 'meat',
    torporMax: 120, torporDecay: 1.0, tameNeed: 90,
    drops: [{ id: 'raw_meat', min: 2, max: 4 }, { id: 'fur', min: 2, max: 4 },
            { id: 'wolf_pelt', min: 1, max: 1, chance: 0.7 }, { id: 'hacksilver', min: 3, max: 8 }],
    xp: 45, radius: 0.55, height: 1.1, carry: 50, biomes: ['forest', 'tundra'], count: 9, packSize: 3, knockback: 2.5,
    ability: null, color: '#2b2622'
  },
  horse: {
    name: 'Nordisches Wildpferd', desc: 'Scheu und ausdauernd. Mit Sattel das schnellste Reittier der Insel.',
    hp: 220, stamina: 300, walkSpeed: 4, runSpeed: 15, turnSpeed: 3.2,
    dmg: 12, attackRange: 1.9, attackCooldown: 1.6, temperament: 'skittish', aggroRange: 16,
    tameable: true, rideable: true, saddle: 'horse_saddle', diet: 'herb',
    torporMax: 160, torporDecay: 1.1, tameNeed: 100,
    drops: [{ id: 'raw_meat', min: 4, max: 6 }, { id: 'hide', min: 4, max: 6 }],
    xp: 50, radius: 0.75, height: 1.9, carry: 180, biomes: ['meadow'], count: 8, packSize: 2, knockback: 4,
    ability: 'jump', color: '#7a5a3c'
  },
  bear: {
    name: 'Nordischer Bär', desc: 'Gewaltig und reizbar, wenn man ihm zu nahe kommt. Mit Sattel ein furchterregendes Reittier.',
    hp: 480, stamina: 220, walkSpeed: 2.6, runSpeed: 8.5, turnSpeed: 2.8,
    dmg: 30, attackRange: 2.6, attackCooldown: 1.7, temperament: 'aggressive', aggroRange: 13,
    tameable: true, rideable: true, saddle: 'bear_saddle', diet: 'meat',
    torporMax: 320, torporDecay: 0.8, tameNeed: 180,
    drops: [{ id: 'raw_meat', min: 6, max: 9 }, { id: 'fur', min: 5, max: 8 }, { id: 'hide', min: 2, max: 4 },
            { id: 'bear_pelt', min: 1, max: 1 }, { id: 'hacksilver', min: 10, max: 20 }],
    xp: 110, radius: 1.05, height: 1.9, carry: 260, biomes: ['forest', 'mountain'], count: 5, packSize: 1, knockback: 6,
    ability: 'roar', color: '#4e3826'
  },
  mammoth: {
    name: 'Wollmammut', desc: 'Der sanfte Riese der Tundra – bis man ihn angreift. Trägt gewaltige Lasten und stampft Wälder nieder.',
    hp: 1400, stamina: 400, walkSpeed: 3, runSpeed: 7, turnSpeed: 1.6,
    dmg: 55, attackRange: 4.2, attackCooldown: 2.2, temperament: 'neutral', aggroRange: 14,
    tameable: true, rideable: true, saddle: 'mammoth_saddle', diet: 'herb',
    torporMax: 700, torporDecay: 0.7, tameNeed: 300,
    drops: [{ id: 'raw_meat', min: 14, max: 20 }, { id: 'fur', min: 12, max: 18 }, { id: 'hide', min: 6, max: 10 },
            { id: 'mammoth_tusk', min: 1, max: 2 }, { id: 'hacksilver', min: 25, max: 45 }],
    xp: 320, radius: 2.1, height: 4.6, carry: 700, biomes: ['tundra'], count: 5, packSize: 1, knockback: 10,
    ability: 'stomp', color: '#5e4630'
  }
};

// Taming points per item, by diet.
const TAME_FOOD = {
  herb: { berries: 8, apple: 20 },
  meat: { raw_meat: 20, cooked_meat: 12 }
};

// v4 (§21.6): elemental forms, keyed by species. Read-only by convention (never mutate; not frozen, so a stray
// write can never throw in strict module code). Every entry carries every field: multipliers default to 1,
// crit to 0, the ability blocks (ember / frost / thunder) to null, freeGallop to false.
//   species, id (form id = Creature.elem), name, hpMult, speedMult, dmgTakenMult, scale, crit, critMult,
//   freeGallop, ember { dps, t, r, life }, frost { k, t }, thunder { radius, dmgMult, knock },
//   color (hex number), css ('#rrggbb'), icon (iconSVG id), desc, ability (mount ability label | null),
//   tribute { items: { itemId: n }, silver }, xp
const ELEMENTALS = {
  horse: {
    species: 'horse', id: 'fire', name: 'Feuerross',
    hpMult: 1.25, speedMult: 1.35, dmgTakenMult: 1, scale: 1, crit: 0, critMult: 1,
    freeGallop: true, ember: { dps: 8, t: 3, r: 1.1, life: 2.5 }, frost: null, thunder: null,
    color: 0xff6a1e, css: '#ff6a1e', icon: 'elem_fire', ability: 'Flammensprung',
    desc: 'Glühende Mähne und Hufe: 35 % schneller, Galopp ohne Ausdauer, die Glutspur verbrennt Feinde.',
    tribute: { items: { iron_ingot: 4, fur: 8, hide: 6 }, silver: 300 }, xp: 150
  },
  bear: {
    species: 'bear', id: 'frost', name: 'Frost-Bär',
    hpMult: 1.25, speedMult: 1, dmgTakenMult: 0.7, scale: 1, crit: 0, critMult: 1,
    freeGallop: false, ember: null, frost: { k: 0.6, t: 4 }, thunder: null,
    color: 0x6fd0ff, css: '#6fd0ff', icon: 'elem_frost', ability: 'Frostgebrüll',
    desc: 'Eisiger Pelz: nimmt 30 % weniger Schaden, Prankenhiebe und Gebrüll verlangsamen Feinde 4 s lang um 40 %.',
    tribute: { items: { iron_ingot: 6, bear_pelt: 2, fur: 10 }, silver: 500 }, xp: 250
  },
  mammoth: {
    species: 'mammoth', id: 'thunder', name: 'Donner-Mammut',
    hpMult: 1.25, speedMult: 1, dmgTakenMult: 1, scale: 1, crit: 0, critMult: 1,
    freeGallop: false, ember: null, frost: null, thunder: { radius: 10, dmgMult: 2.2, knock: 18 },
    color: 0xbfe6ff, css: '#bfe6ff', icon: 'elem_thunder', ability: 'Donnerschlag',
    desc: 'Blitzende Stoßzähne: der Donnerschlag trifft alle Feinde im Umkreis von 10 m mit gewaltigem Schaden und schleudert sie zurück.',
    tribute: { items: { iron_ingot: 10, mammoth_tusk: 2, fur: 20 }, silver: 800 }, xp: 400
  },
  wolf: {
    species: 'wolf', id: 'shadow', name: 'Schatten-Fenrir',
    hpMult: 1.25, speedMult: 1.5, dmgTakenMult: 1, scale: 1.35, crit: 0.35, critMult: 2.2,
    freeGallop: false, ember: null, frost: null, thunder: null,
    color: 0x8a5cff, css: '#8a5cff', icon: 'elem_shadow', ability: null,
    desc: 'Riesiger Schattenwolf, auch ohne Sattel reitbar: 50 % schneller, 35 % Chance auf kritische Bisse mit 2,2-fachem Schaden.',
    tribute: { items: { iron_ingot: 4, wolf_pelt: 3 }, silver: 250 }, xp: 150
  }
};

// ─────────────────────────────────────────────────────────────────────────────────────────────
// v5 (§22.2–§22.6): rune magic tables. Shared, read-only by convention (not frozen). Pure data; the rules and
// formulas live in 65-magic (RuneMagicSystem).
// ─────────────────────────────────────────────────────────────────────────────────────────────
const MAGIC = {
  KEYS: ['z', 'u', 'g', 'y'],          // spell-bar slot i ← character KEYS[i] (layout-aware, §22.9)
  LABELS: ['Z', 'U', 'G', 'Y'],        // key caps shown in the HUD / tab
  BAR: 4, GCD: 0.5, AVATAR_LANCE_GAP: 0.4,   // final fix (balance): 0.2 → 0.4
  MANA_BASE: 100, MANA_PER_LEVEL: 2,   // maxMana = 100 + 2·(level−1) + stats.maxMana
  REGEN_OOC: 4, REGEN_COMBAT: 1.5, MANA_BUFF: 1.5,   // per second; in combat = G.combat.inCombat()
  LEVEL_DMG: 0.02,                     // levelMult = 1 + 0.02·(level−1) on spell damage, heals, absorbs
  RANK_FX: [1, 1.2, 1.45, 1.75],       // FX scale per rank I..IV (also particle counts ×)
  RANK_COST: [1, 1.1, 1.2, 1.3],       // mana cost × per rank
  RANK_REQ: [null, null, { tomes: 1, level: 12 }, { tomes: 2, level: 22 }, { tomes: 3, level: 34 }],   // index = target rank
  RANK_NAMES: ['I', 'II', 'III', 'IV'],
  MAX_RANK: 4,
  TIER_POINTS: 5,                      // tier t needs 5·(t−1) points spent in that tree (T7 = the 31st point)
  TIERS: 7,
  RESPEC_GOLD: [1, 3, 5, 10],          // n-th respec (respecs = 0,1,2,≥3) costs gold × 100 Hacksilber
  SCHOLAR_REACH: 6,                    // socket / unsocket / respec only within 6 m of village.scholar (or opts.free)
  CRIT_CAP: 0.6, COST_MIN: 0.4, COST_MAX: 1.5, CD_MIN: 0.5, SLOWK_MIN: 0.2, FALLOFF_MAX: 0.95,
  ELEM_NAMES: { lightning: 'Blitz', frost: 'Frost', nature: 'Natur' },
  BASE: { lightningDmg: 1, frostDmg: 1, natureDmg: 1, healPower: 1, allDmg: 1, crit: 0.05, lightningCrit: 0, frostCrit: 0,
    critMult: 1.5, superMult: 1.0, superRadius: 4, costMult: 1, lightningCost: 0, maxMana: 0, regenMult: 1, combatRegen: 1,
    cdMult: 1, lightningCdMult: 0, frostCdMult: 0, cd_bolt: 0, cd_heal: 0, lightningRange: 0, chainJumps: 3, chainFalloff: 0.8,
    lightningStun: 0, overload: 0, novaRadius: 0, novaKnock: 1, stormT: 0, chillT: 5, slowK: 0.5, armorAdd: 0, chillWeaken: 0,
    shieldMult: 1, shieldExplode: 0, blizzardRadius: 0, blizzardT: 0, avatarT: 0, thornsReflect: 0, thornsMana: 0,
    elemHp: 1, elemDmg: 1, elemRegen: 0, wolfT: 0, wolfPower: 1, ravenT: 0, ravenHeal: 1 },
  // shared UI text of the sealed rune portal (§22.5); set again by the post-pass
  DUNGEON_HINT: 'Portal-Schlüssel wird geschmiedet – bald betretbar',
  DUNGEON_SEALED: 'Versiegelt'
};

// talents: [ids, tier-major] is filled by the post-pass below
const MAGIC_TREES = [
  { id: 'thunder', name: 'Pfad des Donners', god: 'Thor', role: 'Zerstörung', sub: 'Thor · Zerstörung', color: '#ffd35a', hex: 0xffd35a,
    elem: 'lightning', icon: 'tree_thunder', talents: [],
    desc: 'Thors Zorn in deinen Runen: Blitze, die springen, Schockwellen und der Himmelssturm von Ragnarök.' },
  { id: 'frost', name: 'Pfad des Frosts', god: 'Ymir', role: 'Kontrolle & Schutz', sub: 'Ymir · Kontrolle & Schutz', color: '#7fd0ff', hex: 0x7fd0ff,
    elem: 'frost', icon: 'tree_frost', talents: [],
    desc: 'Ymirs Eis bremst jeden Feind: Eislanzen, Frostschild, Blizzard und der Gletscher-Avatar.' },
  { id: 'spirit', name: 'Pfad der Natur & Geister', god: 'Freyja & Odin', role: 'Heilung & Beschwörung', sub: 'Freyja & Odin · Heilung & Beschwörung',
    color: '#8fdc7a', hex: 0x8fdc7a, elem: 'nature', icon: 'tree_spirit', talents: [],
    desc: 'Freyjas Leben und Odins Geister: Heilung, Dornen, Geisterwölfe und Walküren-Raben.' }
];

// TALENTS[id] = { id, tree, tier 1..7, col 0..3, max, name, icon, spell, req (must be maxed), fx: [{ k, v, t, u }], desc }.
// fx values are per rank; u: '%' → +v·100·rank %, 's' seconds, 'm' metres, '' plain. `flip: true` = shown with the
// opposite sign (Raureif lowers the speed factor slowK, which reads as „+5 % Verlangsamung“). Column 1 is the spine of
// the actives (T1, T3, T5, T7) and stays empty on T2 / T4 / T6. `id` / `tree` are stamped by the post-pass too.
const TALENTS = {
  // ── Pfad des Donners (T1–T6: 50 ranks) ─────────────────────────────────────────────────────
  th_wrath:     { tree: 'thunder', tier: 1, col: 0, max: 5, name: 'Donnerzorn', icon: 'tal_power', spell: null, req: null,
                  fx: [{ k: 'lightningDmg', v: 0.04, t: 'Blitzschaden', u: '%' }, { k: 'crit', v: 0.02, t: 'kritische Trefferchance', u: '%' }],
                  desc: '+4 % Blitzschaden und +2 % kritische Trefferchance pro Rang.' },
  th_bolt:      { tree: 'thunder', tier: 1, col: 1, max: 1, name: 'Blitzschlag', icon: 'spell_bolt', spell: 'bolt', req: null, fx: [],
                  desc: 'Erlernt Blitzschlag: ein schneller Blitzstrahl auf dein Ziel.' },
  th_swift:     { tree: 'thunder', tier: 1, col: 2, max: 3, name: 'Mjölnirs Eile', icon: 'tal_cd', spell: null, req: null,
                  fx: [{ k: 'cd_bolt', v: -0.1, t: 'Abklingzeit Blitzschlag', u: 's' }],
                  desc: 'Verkürzt die Abklingzeit von Blitzschlag um 0,1 s pro Rang.' },
  th_focus:     { tree: 'thunder', tier: 2, col: 0, max: 3, name: 'Sturmfokus', icon: 'tal_mana', spell: null, req: null,
                  fx: [{ k: 'lightningCost', v: -0.05, t: 'Manakosten der Blitzzauber', u: '%' }],
                  desc: 'Deine Blitzzauber kosten 5 % weniger Mana pro Rang.' },
  th_reach:     { tree: 'thunder', tier: 2, col: 2, max: 2, name: 'Weitblick der Asen', icon: 'tal_range', spell: null, req: null,
                  fx: [{ k: 'lightningRange', v: 5, t: 'Reichweite der Blitze', u: 'm' }],
                  desc: '+5 m Reichweite für Blitzschlag und Kettenblitz pro Rang.' },
  th_charge:    { tree: 'thunder', tier: 2, col: 3, max: 5, name: 'Gewitterladung', icon: 'tal_mana', spell: null, req: null,
                  fx: [{ k: 'maxMana', v: 6, t: 'maximales Mana', u: '' }],
                  desc: '+6 maximales Mana pro Rang.' },
  th_arc:       { tree: 'thunder', tier: 3, col: 0, max: 3, name: 'Springende Funken', icon: 'tal_range', spell: null, req: null,
                  fx: [{ k: 'chainFalloff', v: 0.05, t: 'Schaden je Sprung', u: '%' }],
                  desc: 'Kettenblitz verliert pro Sprung 5 % weniger Schaden pro Rang.' },
  th_chain:     { tree: 'thunder', tier: 3, col: 1, max: 1, name: 'Kettenblitz', icon: 'spell_chain', spell: 'chain', req: 'th_bolt', fx: [],
                  desc: 'Erlernt Kettenblitz: springt auf bis zu 3 weitere Gegner über.' },
  th_static:    { tree: 'thunder', tier: 3, col: 2, max: 3, name: 'Statische Fessel', icon: 'tal_stun', spell: null, req: null,
                  fx: [{ k: 'lightningStun', v: 0.15, t: 'Betäubung durch Blitze', u: 's' }],
                  desc: 'Blitztreffer lähmen Gegner 0,15 s pro Rang.' },
  th_storm:     { tree: 'thunder', tier: 4, col: 0, max: 5, name: 'Sturmgewalt', icon: 'tal_crit', spell: null, req: null,
                  fx: [{ k: 'critMult', v: 0.1, t: 'kritischer Schaden', u: '%' }],
                  desc: 'Kritische Treffer deiner Runenzauber verursachen 10 % mehr Schaden pro Rang.' },
  th_overload:  { tree: 'thunder', tier: 4, col: 2, max: 3, name: 'Überladung', icon: 'tal_burst', spell: null, req: null,
                  fx: [{ k: 'overload', v: 0.04, t: 'Chance auf Überladung', u: '%' }],
                  desc: '4 % Chance pro Rang, dass ein Blitzzauber sein Mana zurückgibt.' },
  th_conduit:   { tree: 'thunder', tier: 4, col: 3, max: 2, name: 'Leiter des Donners', icon: 'tal_range', spell: null, req: 'th_charge',
                  fx: [{ k: 'chainJumps', v: 1, t: 'Kettenblitz-Sprünge', u: '' }],
                  desc: '+1 Kettenblitz-Sprung pro Rang.' },
  th_rumble:    { tree: 'thunder', tier: 5, col: 0, max: 3, name: 'Grollender Himmel', icon: 'tal_burst', spell: null, req: null,
                  fx: [{ k: 'novaRadius', v: 1, t: 'Radius der Donnernova', u: 'm' }, { k: 'novaKnock', v: 0.15, t: 'Rückstoß', u: '%' }],
                  desc: 'Donnernova: +1 m Radius und 15 % mehr Rückstoß pro Rang.' },
  th_nova:      { tree: 'thunder', tier: 5, col: 1, max: 1, name: 'Donnernova', icon: 'spell_nova', spell: 'nova', req: 'th_chain', fx: [],
                  desc: 'Erlernt Donnernova: eine elektrische Schockwelle um dich, die Feinde zurückstößt.' },
  th_thunderer: { tree: 'thunder', tier: 5, col: 2, max: 2, name: 'Thors Segen', icon: 'tal_burst', spell: null, req: null,
                  fx: [{ k: 'superMult', v: 0.25, t: 'Supraleiter-Bonusschaden', u: '%' }],
                  desc: 'Supraleiter-Explosionen verursachen 25 % mehr kritischen Bonusschaden pro Rang.' },
  th_echo:      { tree: 'thunder', tier: 6, col: 0, max: 3, name: 'Echo des Donners', icon: 'tal_cd', spell: null, req: null,
                  fx: [{ k: 'lightningCdMult', v: -0.08, t: 'Abklingzeit der Blitzzauber', u: '%' }],
                  desc: 'Alle Blitzzauber laden 8 % schneller pro Rang.' },
  th_fury:      { tree: 'thunder', tier: 6, col: 2, max: 5, name: 'Asgards Wut', icon: 'tal_power', spell: null, req: null,
                  fx: [{ k: 'lightningDmg', v: 0.03, t: 'Blitzschaden', u: '%' }, { k: 'stormT', v: 0.4, t: 'Dauer des Himmelssturms', u: 's' }],
                  desc: '+3 % Blitzschaden pro Rang; Ragnarök tobt 0,4 s länger pro Rang.' },
  th_ragnarok:  { tree: 'thunder', tier: 7, col: 1, max: 1, name: 'Ragnarök-Himmelssturm', icon: 'spell_storm', spell: 'storm', req: 'th_nova', fx: [],
                  desc: 'Ultimative Kraft: ein gewaltiges Gewitter über dem Zielgebiet mit massiven Blitzeinschlägen.' },

  // ── Pfad des Frosts (T1–T6: 50 ranks) ──────────────────────────────────────────────────────
  fr_precision: { tree: 'frost', tier: 1, col: 0, max: 5, name: 'Eiskalte Präzision', icon: 'tal_mana', spell: null, req: null,
                  fx: [{ k: 'costMult', v: -0.04, t: 'Manakosten', u: '%' }, { k: 'frostDmg', v: 0.03, t: 'Frostschaden', u: '%' }],
                  desc: '−4 % Manakosten aller Runenzauber und +3 % Frostschaden pro Rang.' },
  fr_lance:     { tree: 'frost', tier: 1, col: 1, max: 1, name: 'Eislanze', icon: 'spell_lance', spell: 'lance', req: null, fx: [],
                  desc: 'Erlernt Eislanze: ein Eissplitter, der das Ziel unterkühlt und 5 s um 50 % verlangsamt.' },
  fr_bite:      { tree: 'frost', tier: 1, col: 2, max: 3, name: 'Frostbiss', icon: 'tal_stun', spell: null, req: null,
                  fx: [{ k: 'chillT', v: 0.5, t: 'Dauer der Unterkühlung', u: 's' }],
                  desc: 'Unterkühlung und Verlangsamung halten 0,5 s länger pro Rang.' },
  fr_rime:      { tree: 'frost', tier: 2, col: 0, max: 3, name: 'Raureif', icon: 'tal_stun', spell: null, req: null,
                  fx: [{ k: 'slowK', v: -0.05, t: 'Verlangsamung', u: '%', flip: true }],
                  desc: 'Deine Verlangsamung wird um 5 % pro Rang stärker.' },
  fr_shards:    { tree: 'frost', tier: 2, col: 2, max: 5, name: 'Splitterndes Eis', icon: 'tal_crit', spell: null, req: null,
                  fx: [{ k: 'frostCrit', v: 0.03, t: 'kritische Trefferchance (Frost)', u: '%' }],
                  desc: '+3 % kritische Trefferchance für Frostzauber pro Rang.' },
  fr_ward:      { tree: 'frost', tier: 2, col: 3, max: 3, name: 'Winterhaut', icon: 'tal_armor', spell: null, req: null,
                  fx: [{ k: 'armorAdd', v: 0.03, t: 'Rüstung', u: '%' }],
                  desc: '+3 % Rüstung pro Rang.' },
  fr_glacier:   { tree: 'frost', tier: 3, col: 0, max: 3, name: 'Gletscherhaut', icon: 'tal_armor', spell: null, req: null,
                  fx: [{ k: 'shieldMult', v: 0.15, t: 'Absorption des Frostschilds', u: '%' }],
                  desc: 'Frostschild absorbiert 15 % mehr Schaden pro Rang.' },
  fr_shield:    { tree: 'frost', tier: 3, col: 1, max: 1, name: 'Frostschild', icon: 'spell_shield', spell: 'shield', req: 'fr_lance', fx: [],
                  desc: 'Erlernt Frostschild: ein Eispanzer, der Schaden absorbiert.' },
  fr_shatter:   { tree: 'frost', tier: 3, col: 2, max: 2, name: 'Berstendes Eis', icon: 'tal_burst', spell: null, req: null,
                  fx: [{ k: 'shieldExplode', v: 0.5, t: 'Explosionsschaden des Schilds', u: '%' }],
                  desc: 'Zerbricht dein Frostschild, explodiert er und trifft Feinde im Umkreis von 6 m mit 50 % seiner Absorption pro Rang als Frostschaden (unterkühlt sie).' },
  fr_cold:      { tree: 'frost', tier: 4, col: 0, max: 5, name: 'Klirrende Kälte', icon: 'tal_power', spell: null, req: null,
                  fx: [{ k: 'frostDmg', v: 0.04, t: 'Frostschaden', u: '%' }],
                  desc: '+4 % Frostschaden pro Rang.' },
  fr_veins:     { tree: 'frost', tier: 4, col: 2, max: 3, name: 'Eisige Adern', icon: 'tal_cd', spell: null, req: null,
                  fx: [{ k: 'frostCdMult', v: -0.06, t: 'Abklingzeit der Frostzauber', u: '%' }],
                  desc: 'Alle Frostzauber laden 6 % schneller pro Rang.' },
  fr_permafrost: { tree: 'frost', tier: 4, col: 3, max: 2, name: 'Permafrost', icon: 'tal_armor', spell: null, req: 'fr_ward',
                  fx: [{ k: 'chillWeaken', v: 0.10, t: 'weniger Schaden von Unterkühlten', u: '%' }],
                  desc: 'Unterkühlte Gegner fügen dir 10 % weniger Schaden zu pro Rang.' },
  fr_hail:      { tree: 'frost', tier: 5, col: 0, max: 3, name: 'Hagelsturm', icon: 'tal_burst', spell: null, req: null,
                  fx: [{ k: 'blizzardRadius', v: 0.5, t: 'Radius des Blizzards', u: 'm' }, { k: 'blizzardT', v: 0.5, t: 'Dauer des Blizzards', u: 's' }],
                  desc: 'Blizzard: +0,5 m Radius und +0,5 s Dauer pro Rang.' },
  fr_blizzard:  { tree: 'frost', tier: 5, col: 1, max: 1, name: 'Blizzard – Zorn von Niflheim', icon: 'spell_blizzard', spell: 'blizzard', req: 'fr_shield', fx: [],
                  desc: 'Erlernt Blizzard: 5 s Eissplitterregen über dem Zielgebiet.' },
  fr_conduct:   { tree: 'frost', tier: 5, col: 2, max: 2, name: 'Kältebrücke', icon: 'tal_burst', spell: null, req: null,
                  fx: [{ k: 'superRadius', v: 1, t: 'Radius der Supraleiter-Explosion', u: 'm' }, { k: 'superMult', v: 0.15, t: 'Supraleiter-Bonusschaden', u: '%' }],
                  desc: 'Supraleiter: +1 m Explosionsradius und +15 % Bonusschaden pro Rang.' },
  fr_heart:     { tree: 'frost', tier: 6, col: 0, max: 3, name: 'Ymirs Herz', icon: 'tal_mana', spell: null, req: null,
                  fx: [{ k: 'avatarT', v: 1, t: 'Dauer des Gletscher-Avatars', u: 's' }, { k: 'maxMana', v: 5, t: 'maximales Mana', u: '' }],
                  desc: 'Gletscher-Avatar hält 1 s länger, +5 maximales Mana pro Rang.' },
  fr_eternal:   { tree: 'frost', tier: 6, col: 2, max: 5, name: 'Ewiges Eis', icon: 'tal_power', spell: null, req: null,
                  fx: [{ k: 'frostDmg', v: 0.02, t: 'Frostschaden', u: '%' }, { k: 'armorAdd', v: 0.02, t: 'Rüstung', u: '%' }],
                  desc: '+2 % Frostschaden und +2 % Rüstung pro Rang.' },
  fr_avatar:    { tree: 'frost', tier: 7, col: 1, max: 1, name: 'Gletscher-Avatar', icon: 'spell_avatar', spell: 'avatar', req: 'fr_blizzard', fx: [],
                  desc: 'Ultimative Kraft: 15 s lang ein eisgepanzerter Runenkrieger – +50 % Rüstung, Eislanzen ohne Abklingzeit.' },

  // ── Pfad der Natur & Geister (T1–T6: 51 ranks) ─────────────────────────────────────────────
  sp_bloom:     { tree: 'spirit', tier: 1, col: 0, max: 5, name: 'Freyjas Gabe', icon: 'tal_heal', spell: null, req: null,
                  fx: [{ k: 'healPower', v: 0.05, t: 'Heilung', u: '%' }],
                  desc: '+5 % Heilung pro Rang.' },
  sp_heal:      { tree: 'spirit', tier: 1, col: 1, max: 1, name: 'Heilende Runen', icon: 'spell_heal', spell: 'heal', req: null, fx: [],
                  desc: 'Erlernt Heilende Runen: stellt sofort Leben und Ausdauer wieder her.' },
  sp_soul:      { tree: 'spirit', tier: 1, col: 2, max: 5, name: 'Seelenstärke', icon: 'tal_soul', spell: null, req: null,
                  fx: [{ k: 'elemHp', v: 0.06, t: 'Leben der Gefährten', u: '%' }, { k: 'elemDmg', v: 0.06, t: 'Schaden der Gefährten', u: '%' }],
                  desc: '+6 % Leben und Schaden für beschworene Elementar-Gefährten und Geisterwölfe pro Rang.' },
  sp_wellspring: { tree: 'spirit', tier: 2, col: 0, max: 3, name: 'Quelle des Mímir', icon: 'tal_regen', spell: null, req: null,
                  fx: [{ k: 'regenMult', v: 0.10, t: 'Mana-Regeneration', u: '%' }],
                  desc: '+10 % Mana-Regeneration pro Rang.' },
  sp_bark:      { tree: 'spirit', tier: 2, col: 2, max: 3, name: 'Rindenhaut', icon: 'tal_thorns', spell: null, req: null,
                  fx: [{ k: 'thornsReflect', v: 0.05, t: 'Reflexion der Dornen-Aura', u: '%' }],
                  desc: 'Die Dornen-Aura reflektiert 5 % mehr Schaden pro Rang.' },
  sp_bond:      { tree: 'spirit', tier: 2, col: 3, max: 3, name: 'Seelenband', icon: 'tal_soul', spell: null, req: null,
                  fx: [{ k: 'elemRegen', v: 0.005, t: 'Regeneration der Gefährten /s', u: '%' }],
                  desc: 'Dein Elementar-Gefährte und deine Geisterwölfe regenerieren 0,5 % ihres Lebens pro Sekunde pro Rang – auch im Kampf.' },
  sp_leech:     { tree: 'spirit', tier: 3, col: 0, max: 3, name: 'Blutrunen', icon: 'tal_regen', spell: null, req: null,
                  fx: [{ k: 'thornsMana', v: 1, t: 'Mana pro erlittenem Treffer', u: '' }],
                  desc: 'Die Dornen-Aura gibt dir 1 Mana mehr pro erlittenem Treffer pro Rang.' },
  sp_thorns:    { tree: 'spirit', tier: 3, col: 1, max: 1, name: 'Lebensentzug – Dornen-Aura', icon: 'spell_thorns', spell: 'thorns', req: 'sp_heal', fx: [],
                  desc: 'Erlernt die Dornen-Aura: reflektiert Nahkampfschaden, entzieht Leben und schenkt dir im Kampf Mana.' },
  sp_renew:     { tree: 'spirit', tier: 3, col: 2, max: 3, name: 'Erneuerung', icon: 'tal_cd', spell: null, req: null,
                  fx: [{ k: 'cd_heal', v: -1, t: 'Abklingzeit Heilende Runen', u: 's' }],
                  desc: 'Verkürzt die Abklingzeit von Heilende Runen um 1 s pro Rang.' },
  sp_grove:     { tree: 'spirit', tier: 4, col: 0, max: 5, name: 'Hain der Vanir', icon: 'tal_power', spell: null, req: null,
                  fx: [{ k: 'healPower', v: 0.03, t: 'Heilung', u: '%' }, { k: 'natureDmg', v: 0.03, t: 'Naturschaden', u: '%' }],
                  desc: '+3 % Heilung und +3 % Naturschaden pro Rang.' },
  sp_pack:      { tree: 'spirit', tier: 4, col: 2, max: 3, name: 'Rudelführer', icon: 'tal_summon', spell: null, req: null,
                  fx: [{ k: 'wolfT', v: 2, t: 'Dauer der Geisterwölfe', u: 's' }, { k: 'wolfPower', v: 0.05, t: 'Stärke der Geisterwölfe', u: '%' }],
                  desc: 'Geisterwölfe bleiben 2 s länger und sind 5 % stärker pro Rang.' },
  sp_ancestors: { tree: 'spirit', tier: 4, col: 3, max: 2, name: 'Ruf der Ahnen', icon: 'tal_soul', spell: null, req: 'sp_bond',
                  fx: [{ k: 'elemHp', v: 0.05, t: 'Leben der Gefährten', u: '%' }, { k: 'elemDmg', v: 0.05, t: 'Schaden der Gefährten', u: '%' }],
                  desc: '+5 % Leben und Schaden für Elementar-Gefährten und Geisterwölfe pro Rang.' },
  sp_moon:      { tree: 'spirit', tier: 5, col: 0, max: 3, name: 'Mondlicht', icon: 'tal_regen', spell: null, req: null,
                  fx: [{ k: 'combatRegen', v: 0.2, t: 'Mana-Regeneration im Kampf', u: '%' }],
                  desc: '+20 % Mana-Regeneration im Kampf pro Rang.' },
  sp_wolves:    { tree: 'spirit', tier: 5, col: 1, max: 1, name: 'Ruf der Geisterwölfe', icon: 'spell_wolves', spell: 'wolves', req: 'sp_thorns', fx: [],
                  desc: 'Erlernt Ruf der Geisterwölfe: zwei leuchtende Geisterwölfe kämpfen 25 s an deiner Seite.' },
  sp_fenrir:    { tree: 'spirit', tier: 5, col: 2, max: 2, name: 'Fenrirs Blut', icon: 'tal_summon', spell: null, req: null,
                  fx: [{ k: 'wolfPower', v: 0.15, t: 'Stärke der Geisterwölfe', u: '%' }],
                  desc: 'Geisterwölfe haben 15 % mehr Leben und Schaden pro Rang.' },
  sp_valkyrie:  { tree: 'spirit', tier: 6, col: 0, max: 3, name: 'Walkürenruf', icon: 'tal_summon', spell: null, req: null,
                  fx: [{ k: 'ravenT', v: 1, t: 'Dauer des Rabenschwarms', u: 's' }, { k: 'ravenHeal', v: 0.1, t: 'Heilung der Raben', u: '%' }],
                  desc: 'Rabenschwarm: +1 s Dauer und +10 % Heilung pro Rang.' },
  sp_odin:      { tree: 'spirit', tier: 6, col: 2, max: 5, name: 'Odins Weisheit', icon: 'tal_mana', spell: null, req: null,
                  fx: [{ k: 'maxMana', v: 5, t: 'maximales Mana', u: '' }, { k: 'healPower', v: 0.02, t: 'Heilung', u: '%' }],
                  desc: '+5 maximales Mana und +2 % Heilung pro Rang.' },
  sp_ravens:    { tree: 'spirit', tier: 7, col: 1, max: 1, name: 'Odins Rabenschwarm & Seelenpakt', icon: 'spell_ravens', spell: 'ravens', req: 'sp_wolves', fx: [],
                  desc: 'Ultimative Kraft: Walküren-Rabengeister greifen deine Feinde an und heilen dich und deine Gefährten unablässig.' }
};

// SPELLS[id] = { id, name, tree, talent, elem, elemName, kind, icon, color, glow, css, cost, cd, range, snd, desc, …values }.
// A value field is either a number (all ranks) or a 4-array indexed by rank − 1 (I..IV). Base values only: talents,
// staff and runes (stats, §22.2) and the formulas of §22.4 are applied by 65-magic (spellValue).
// Field names follow the spellValue keys: dmg, heal, absorb, radius, dur, range, jumps, reflect, count, stamina.
const SPELLS = {
  bolt: {
    name: 'Blitzschlag', tree: 'thunder', talent: 'th_bolt', elem: 'lightning', kind: 'beam', icon: 'spell_bolt',
    color: 0xcfe8ff, glow: 0xffe27a, css: '#ffe27a', cost: 12, cd: 1.2, range: 40,
    dmg: [28, 38, 50, 64], knock: 1, snd: 'spell_bolt',
    desc: 'Ein schneller Blitzstrahl schlägt in dein Ziel ein.'
  },
  chain: {
    name: 'Kettenblitz', tree: 'thunder', talent: 'th_chain', elem: 'lightning', kind: 'chain', icon: 'spell_chain',
    color: 0xcfe8ff, glow: 0xffe27a, css: '#ffe27a', cost: 26, cd: 6, range: 35,
    dmg: [34, 46, 60, 76], jumps: 3, jumpRange: 10, falloff: 0.8, jumpDelay: 0.06, snd: 'spell_chain',
    desc: 'Ein Blitz, der von Feind zu Feind springt.'
  },
  nova: {
    name: 'Donnernova', tree: 'thunder', talent: 'th_nova', elem: 'lightning', kind: 'nova', icon: 'spell_nova',
    color: 0xcfe8ff, glow: 0xffe27a, css: '#ffe27a', cost: 35, cd: 12, range: 0,
    radius: [8, 9, 10, 11], dmg: [40, 55, 72, 92], minFall: 0.5, knock: 14, stun: 0.6, snd: 'spell_nova',
    desc: 'Eine elektrische Schockwelle um dich, die Feinde zurückschleudert und kurz lähmt.'
  },
  storm: {
    name: 'Ragnarök-Himmelssturm', tree: 'thunder', talent: 'th_ragnarok', elem: 'lightning', kind: 'storm', icon: 'spell_storm',
    color: 0xcfe8ff, glow: 0xffe27a, css: '#ffe27a', cost: 80, cd: 90, range: 45,
    radius: [12, 13, 14, 15], dur: [7, 7.5, 8, 9], first: 0.8, interval: 0.45, dmg: [45, 60, 78, 100],
    splashR: 2.5, splash: 0.5, knock: 6, boltHeight: 18.5, memory: 2, shakeR: 25, shake: 0.25,
    snd: 'spell_storm', strikeSnd: 'thunder', strikeSndGap: 0.3,
    desc: 'Ein gewaltiges Gewitter über dem Zielgebiet: Blitz um Blitz schlägt in deine Feinde ein.'
  },
  lance: {
    name: 'Eislanze', tree: 'frost', talent: 'fr_lance', elem: 'frost', kind: 'projectile', icon: 'spell_lance',
    color: 0x8fd8ff, glow: 0x8fd8ff, css: '#8fd8ff', cost: 10, cd: 1.0, range: 45,
    dmg: [24, 33, 44, 56], speed: 38, snd: 'spell_lance', hitSnd: 'ice_hit',
    desc: 'Ein Eissplitter, der unterkühlt und 5 s um 50 % verlangsamt.'
  },
  shield: {
    name: 'Frostschild', tree: 'frost', talent: 'fr_shield', elem: 'frost', kind: 'shield', icon: 'spell_shield',
    color: 0x8fd8ff, glow: 0x8fd8ff, css: '#8fd8ff', cost: 30, cd: 20, range: 0,
    absorb: [60, 90, 125, 165], dur: 20, explodeR: 6, explodeKnock: 4, snd: 'spell_shield', breakSnd: 'shield_break',
    desc: 'Ein Eispanzer, der Schaden absorbiert.'
  },
  blizzard: {
    name: 'Blizzard – Zorn von Niflheim', tree: 'frost', talent: 'fr_blizzard', elem: 'frost', kind: 'zone', icon: 'spell_blizzard',
    color: 0x8fd8ff, glow: 0x8fd8ff, css: '#8fd8ff', cost: 45, cd: 18, range: 40,
    radius: [8, 8.5, 9, 10], dur: 5, tick: 0.5, dmg: [10, 14, 19, 25], snd: 'spell_blizzard',
    desc: 'Niflheims Zorn: 5 s Eissplitterregen über dem Zielgebiet, der alle Feinde unterkühlt.'
  },
  avatar: {
    name: 'Gletscher-Avatar', tree: 'frost', talent: 'fr_avatar', elem: 'frost', kind: 'avatar', icon: 'spell_avatar',
    color: 0x8fd8ff, glow: 0x8fd8ff, css: '#8fd8ff', cost: 70, cd: 120, range: 0,
    dur: [15, 16, 18, 20], armor: [0.5, 0.55, 0.6, 0.7], armorFlat: 0.1, armorCap: 0.85,
    lanceGap: 0.4, lanceCost: 0.75, snd: 'spell_avatar',   // final fix (balance): was 0.2 s / × 0.5 (≈ 655 DPS at level 40)
    desc: 'Du wirst zum eisgepanzerten Runenkrieger: +50 % Rüstung, Eislanzen ohne Abklingzeit.'
  },
  heal: {
    name: 'Heilende Runen', tree: 'spirit', talent: 'sp_heal', elem: 'nature', kind: 'heal', icon: 'spell_heal',
    color: 0x9fffb0, glow: 0x9fffb0, css: '#9fffb0', cost: 30, cd: 8, range: 0,
    heal: [30, 45, 65, 90], stamina: [40, 60, 80, 100], snd: 'spell_heal',   // final fix (balance): was 45/70/100/140
    desc: 'Runen der Freyja heilen dich sofort und schenken Ausdauer.'
  },
  thorns: {
    name: 'Lebensentzug – Dornen-Aura', tree: 'spirit', talent: 'sp_thorns', elem: 'nature', kind: 'thorns', icon: 'spell_thorns',
    color: 0x9fffb0, glow: 0x9fffb0, css: '#9fffb0', cost: 25, cd: 30, range: 0,
    dur: [20, 24, 28, 32], reflect: [0.25, 0.30, 0.40, 0.50], leech: 0.5, manaHit: 4, manaSpell: 2, manaGap: 0.25, snd: 'spell_thorns',
    desc: 'Eine Aura aus Dornen: Angreifer erleiden ihren eigenen Schaden, du trinkst ihr Leben und schöpfst Mana.'
  },
  wolves: {
    name: 'Ruf der Geisterwölfe', tree: 'spirit', talent: 'sp_wolves', elem: 'nature', kind: 'wolves', icon: 'spell_wolves',
    color: 0x9fffb0, glow: 0x9fffe0, css: '#9fffb0', cost: 55, cd: 60, range: 0,
    count: 2, life: [25, 28, 32, 36], dur: [25, 28, 32, 36], power: [1, 1.2, 1.45, 1.75], snd: 'spell_wolves',
    desc: 'Zwei leuchtende Geisterwölfe kämpfen an deiner Seite.'
  },
  ravens: {
    name: 'Odins Rabenschwarm & Seelenpakt', tree: 'spirit', talent: 'sp_ravens', elem: 'nature', kind: 'ravens', icon: 'spell_ravens',
    color: 0xb9a8ff, glow: 0xb9a8ff, css: '#b9a8ff', cost: 85, cd: 100, range: 0,
    dur: [18, 20, 22, 25], count: [5, 6, 7, 8], ravens: [5, 6, 7, 8], dmg: [10, 14, 18, 24], strikeT: 1.2, reach: 14,
    heal: [2, 3, 4, 5], healTick: 0.5,   // final fix (balance): was 4/6/8/11 per s diveT: 0.35, returnT: 0.4, snd: 'spell_ravens',
    desc: 'Odins Walküren-Raben stürzen sich auf deine Feinde und heilen dich und deine Gefährten.'
  }
};

// §22.5: staffs (keyed by item id), socket runes (keyed by item id), the sealed rune dungeons
const RUNE_STAFFS = {
  rune_staff_wood: { sockets: 1, fx: [], color: 0x9fd4ff },
  rune_staff_iron: { sockets: 2, fx: [{ k: 'allDmg', v: 0.05, t: 'Zauberschaden', u: '%' }, { k: 'maxMana', v: 20, t: 'maximales Mana', u: '' }],
                     color: 0xbfe6ff }
};
const SOCKET_RUNES = {
  rune_thunder: { elem: 'lightning', color: 0xffd35a,
                  fx: [{ k: 'chainJumps', v: 1, t: 'Kettenblitz-Sprung', u: '' }, { k: 'lightningDmg', v: 0.10, t: 'Blitzschaden', u: '%' }] },
  rune_frost:   { elem: 'frost', color: 0x7fd0ff,
                  fx: [{ k: 'chillT', v: 1, t: 'Verlangsamung & Unterkühlung', u: 's' }, { k: 'frostDmg', v: 0.10, t: 'Frostschaden', u: '%' }] },
  rune_soul:    { elem: 'nature', color: 0x8fdc7a,
                  fx: [{ k: 'regenMult', v: 0.20, t: 'Mana-Regeneration', u: '%' }, { k: 'healPower', v: 0.10, t: 'Heilung', u: '%' }] }
};
// prepared for the dungeon update; nothing reads `entry / bosses / rewards` yet. Portal keys are not in ITEMS.
// status: 'sealed' | 'open' (reserved). elemName = German element label for the UI.
const RUNE_DUNGEONS = [
  { id: 'draugr_crypt', name: 'Versunkene Draugr-Gruft', elem: 'soul', elemName: 'Seele', icon: 'dungeon_draugr', level: 15,
    keyItem: 'portal_key_draugr_crypt', keyName: 'Schlüssel der Draugr-Gruft', status: 'sealed', entry: null, bosses: [],
    rewards: ['rune_tome', 'rune_soul'],
    desc: 'Tief unter dem Moor ruhen die Draugr eines vergessenen Jarls – und die Runen, die sie bewachen.' },
  { id: 'niflheim_caves', name: 'Niflheim-Eishöhlen', elem: 'frost', elemName: 'Frost', icon: 'dungeon_niflheim', level: 25,
    keyItem: 'portal_key_niflheim_caves', keyName: 'Niflheim-Schlüssel', status: 'sealed', entry: null, bosses: [],
    rewards: ['rune_tome', 'rune_frost'],
    desc: 'Eisige Gänge am Rand der Nebelwelt, in denen Ymirs Kälte niemals schläft.' },
  { id: 'muspelheim_cavern', name: 'Muspelheim-Kaverne', elem: 'fire', elemName: 'Feuer', icon: 'dungeon_muspelheim', level: 35,
    keyItem: 'portal_key_muspelheim_cavern', keyName: 'Muspelheim-Schlüssel', status: 'sealed', entry: null, bosses: [],
    rewards: ['rune_tome', 'rune_thunder'],
    desc: 'Eine glühende Kaverne voller Lava, in der Surtrs Flammen gegen die Runen der Asen anbranden.' }
];

// Stamp ids into every table entry (key = id) and complete derived fields.
(function CORE_finalizeTables() {
  for (const id in ITEMS) ITEMS[id].id = id;
  for (const id in RECIPES) { RECIPES[id].id = id; RECIPES[id].out = id; }
  for (const id in BUILD_PIECES) BUILD_PIECES[id].id = id;
  for (const id in ENGRAMS) ENGRAMS[id].id = id;
  for (const id in SKILLS) SKILLS[id].id = id;
  for (const id in CREATURE_DEFS) CREATURE_DEFS[id].id = id;
})();

// v5 (§22.6): rune-magic post-pass. Stamps ids / names, fills MAGIC_TREES[i].talents (sorted by tier, col) and runs a
// console-free self-check of the tables: every problem is an (English) developer string in MAGIC.CHECK ([] = all fine).
(function CORE_finalizeMagic() {
  const errs = [];
  const treeById = {};
  for (let i = 0; i < MAGIC_TREES.length; i++) { MAGIC_TREES[i].talents = []; treeById[MAGIC_TREES[i].id] = MAGIC_TREES[i]; }
  for (const id in TALENTS) {
    const t = TALENTS[id];
    t.id = id;
    const tree = treeById[t.tree];
    if (!tree) { errs.push('talent ' + id + ': unknown tree ' + t.tree); continue; }
    tree.talents.push(id);
    if (!Array.isArray(t.fx)) t.fx = [];
    if (t.spell === undefined) t.spell = null;
    if (t.req === undefined) t.req = null;
  }
  for (let i = 0; i < MAGIC_TREES.length; i++) {
    MAGIC_TREES[i].talents.sort((a, b) => (TALENTS[a].tier - TALENTS[b].tier) || (TALENTS[a].col - TALENTS[b].col));
  }
  for (const id in SPELLS) {
    const s = SPELLS[id];
    s.id = id;
    if (!s.elemName) s.elemName = MAGIC.ELEM_NAMES[s.elem] || '';
  }
  for (const id in RUNE_STAFFS) {
    const s = RUNE_STAFFS[id];
    s.id = id;
    s.name = ITEMS[id] ? ITEMS[id].name : id;
    if (!ITEMS[id] || ITEMS[id].type !== 'staff') errs.push('staff ' + id + ': no ITEMS entry of type staff');
    else if (ITEMS[id].sockets !== s.sockets) errs.push('staff ' + id + ': socket count differs from ITEMS');
  }
  for (const id in SOCKET_RUNES) {
    const s = SOCKET_RUNES[id];
    s.id = id;
    s.name = ITEMS[id] ? ITEMS[id].name : id;
    if (!ITEMS[id] || ITEMS[id].type !== 'rune') errs.push('rune ' + id + ': no ITEMS entry of type rune');
  }
  if (!MAGIC.DUNGEON_HINT) MAGIC.DUNGEON_HINT = 'Portal-Schlüssel wird geschmiedet – bald betretbar';
  if (!MAGIC.DUNGEON_SEALED) MAGIC.DUNGEON_SEALED = 'Versiegelt';

  // ── self-check ───────────────────────────────────────────────────────────────────────────
  const RANKS_T1_T6 = { thunder: 50, frost: 50, spirit: 51 };
  const fxOk = (list, where) => {
    for (let i = 0; i < list.length; i++) {
      const f = list[i];
      if (!f || !Object.prototype.hasOwnProperty.call(MAGIC.BASE, f.k)) errs.push(where + ': unknown stat ' + (f && f.k));
      else if (!Number.isFinite(f.v)) errs.push(where + ': value of ' + f.k + ' not finite');
    }
  };
  for (let i = 0; i < MAGIC_TREES.length; i++) {
    const tree = MAGIC_TREES[i], ids = tree.talents;
    if (ids.length !== 18) errs.push('tree ' + tree.id + ': ' + ids.length + ' talents (18 expected)');
    const cells = {};
    let ranks = 0, actives = 0;
    for (let j = 0; j < ids.length; j++) {
      const t = TALENTS[ids[j]];
      const where = 'talent ' + t.id;
      if (!(t.tier >= 1 && t.tier <= MAGIC.TIERS && Number.isInteger(t.tier))) errs.push(where + ': bad tier');
      if (!(t.col >= 0 && t.col <= 3 && Number.isInteger(t.col))) errs.push(where + ': bad col');
      if (!(t.max >= 1 && Number.isInteger(t.max))) errs.push(where + ': bad max');
      const cell = t.tier + ':' + t.col;
      if (cells[cell]) errs.push(where + ': cell ' + cell + ' already taken by ' + cells[cell]);
      cells[cell] = t.id;
      if (t.col === 1 && t.tier % 2 === 0) errs.push(where + ': col 1 must stay empty on tier ' + t.tier);
      if (t.tier === MAGIC.TIERS && !t.spell) errs.push(where + ': tier 7 holds only the ultimate');
      if (t.tier <= 6) ranks += t.max;
      if (t.req !== null) {
        const r = TALENTS[t.req];
        if (!r) errs.push(where + ': req ' + t.req + ' does not exist');
        else if (r.tree !== t.tree) errs.push(where + ': req ' + t.req + ' is in another tree');
        else if (!(r.tier < t.tier)) errs.push(where + ': req ' + t.req + ' is not in an earlier tier');
      }
      if (t.spell !== null) {
        actives++;
        const s = SPELLS[t.spell];
        if (!s) errs.push(where + ': spell ' + t.spell + ' does not exist');
        else if (s.talent !== t.id) errs.push(where + ': spell ' + t.spell + ' points to talent ' + s.talent);
        if (t.max !== 1 || t.fx.length) errs.push(where + ': an active talent has max 1 and no fx');
        if (t.col !== 1) errs.push(where + ': actives sit on the spine (col 1)');
      } else {
        if (!t.fx.length) errs.push(where + ': a passive talent needs fx');
        fxOk(t.fx, where);
      }
      if (typeof t.name !== 'string' || !t.name || typeof t.desc !== 'string' || !t.desc || typeof t.icon !== 'string') errs.push(where + ': text / icon missing');
    }
    if (ranks !== RANKS_T1_T6[tree.id]) errs.push('tree ' + tree.id + ': tiers 1..6 hold ' + ranks + ' ranks (' + RANKS_T1_T6[tree.id] + ' expected)');
    if (actives !== 4) errs.push('tree ' + tree.id + ': ' + actives + ' actives (4 expected)');
  }
  for (const id in SPELLS) {
    const s = SPELLS[id], where = 'spell ' + id;
    const t = TALENTS[s.talent];
    if (!t) errs.push(where + ': talent ' + s.talent + ' does not exist');
    else {
      if (t.spell !== id) errs.push(where + ': talent ' + s.talent + ' teaches ' + t.spell);
      if (t.tree !== s.tree) errs.push(where + ': tree differs from its talent');
    }
    if (!MAGIC.ELEM_NAMES[s.elem]) errs.push(where + ': unknown elem ' + s.elem);
    if (!(s.cost > 0) || !(s.cd > 0) || !(s.range >= 0)) errs.push(where + ': cost / cd / range');
    for (const k in s) {
      const v = s[k];
      if (Array.isArray(v) && typeof v[0] === 'number' && v.length !== MAGIC.MAX_RANK) errs.push(where + ': ' + k + ' needs 4 ranks');
    }
  }
  for (const id in RUNE_STAFFS) fxOk(RUNE_STAFFS[id].fx, 'staff ' + id);
  for (const id in SOCKET_RUNES) fxOk(SOCKET_RUNES[id].fx, 'rune ' + id);
  for (let i = 0; i < RUNE_DUNGEONS.length; i++) {
    const d = RUNE_DUNGEONS[i];
    if (!d || !d.id || !d.name || !d.keyName || !d.desc) errs.push('dungeon ' + i + ': fields missing');
  }
  MAGIC.CHECK = errs;
})();

// ── helpers ──────────────────────────────────────────────────────────────────────────────────
function itemName(id) {
  const it = ITEMS[id];
  if (it) return it.name;
  const p = BUILD_PIECES[id];
  if (p) return p.name;
  const c = CREATURE_DEFS[id];
  if (c) return c.name;
  return String(id);
}

// { wood: 5, stone: 2 } → "5× Holz, 2× Stein"
function formatCost(cost) {
  if (!cost) return '';
  let out = '';
  for (const id in cost) {
    if (!(cost[id] > 0)) continue;
    if (out) out += ', ';
    out += cost[id] + '× ' + itemName(id);
  }
  return out;
}

// Silver amount → German plain text in the two coin sizes (§19.2):
// 345 → "3 Goldmünzen 45 Hacksilber", 100 → "1 Goldmünze", 45 → "45 Hacksilber", 0 → "0 Hacksilber".
function formatMoney(silver) {
  let n = Math.floor(Number(silver));
  if (!Number.isFinite(n)) n = 0;
  const neg = n < 0;
  if (neg) n = -n;
  const per = ITEMS.gold_coin.value > 1 ? ITEMS.gold_coin.value : 100;
  const gold = Math.floor(n / per), rest = n - gold * per;
  let out = '';
  if (gold > 0) out = gold + ' ' + (gold === 1 ? ITEMS.gold_coin.name : ITEMS.gold_coin.name + 'n');
  if (rest > 0 || gold === 0) out += (out ? ' ' : '') + rest + ' ' + ITEMS.hacksilver.name;
  return neg ? '-' + out : out;
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// v4 (§21.2): pure save-file helpers (slots, JSON export/import). No G access; never throws.
// ─────────────────────────────────────────────────────────────────────────────────────────────
function CORE_isPlain(o) { return o !== null && typeof o === 'object' && !Array.isArray(o); }
function CORE_isObjOrArr(o) { return o !== null && typeof o === 'object'; }
function CORE_saveFail(reason) { return { ok: false, reason, data: null }; }
// a version field as a number: numbers as they are, numeric strings ('2' from a hand-edited file) parsed, else NaN
function CORE_saveVer(v) {
  if (typeof v === 'number') return v;
  if (typeof v === 'string' && /^\s*\d+(\.\d+)?\s*$/.test(v)) return +v;
  return NaN;
}
// UTF-8 byte length of a string, counting stops as soon as it exceeds max (no allocation)
function CORE_utf8Over(text, max) {
  if (text.length > max) return true;
  if (text.length * 3 <= max) return false;
  let n = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c < 0x80) n += 1;
    else if (c < 0x800) n += 2;
    else if (c >= 0xD800 && c <= 0xDBFF && i + 1 < text.length) { n += 4; i++; }
    else n += 3;
    if (n > max) return true;
  }
  return false;
}

// required sections (null / undefined = missing) and optional ones (null / undefined = absent)
const CORE_SAVE_REQUIRED = [['player', CORE_isPlain], ['inv', Array.isArray], ['craft', CORE_isPlain], ['world', CORE_isPlain]];
const CORE_SAVE_OPTIONAL = [['creatures', CORE_isPlain], ['building', CORE_isObjOrArr], ['boats', CORE_isObjOrArr],
  ['audio', CORE_isPlain], ['minimap', CORE_isPlain], ['magic', CORE_isPlain]];   // v5 (§22.7): + magic

const SaveFormat = {
  FORMAT: 'valkrym-save', VERSION: 1, GAME: 'VALKRYM', FILE_NAME: 'valkrym-save.json', MAX_BYTES: 8 * 1024 * 1024,
  SLOTS: 3, SLOT_KEYS: ['valkrym_slot_1', 'valkrym_slot_2', 'valkrym_slot_3'], SETTINGS_KEY: 'valkrym_settings_v1',

  // 0 → SAVE_KEY (autosave), 1..3 → SLOT_KEYS[i-1], anything else → null
  slotKey(i) {
    if (i === 0) return SAVE_KEY;
    if (typeof i === 'number' && i >= 1 && i <= this.SLOTS && Math.floor(i) === i) return this.SLOT_KEYS[i - 1];
    return null;
  },

  wrap(data) {
    let exported = '';
    try { exported = new Date().toISOString(); } catch (err) { exported = ''; }
    return { format: this.FORMAT, version: this.VERSION, exported, game: this.GAME, data };
  },

  // string → { ok, reason, data } (size check → JSON.parse → validate)
  parse(text) {
    if (typeof text !== 'string' || text.length === 0 || !/\S/.test(text)) return CORE_saveFail('Die Datei ist leer.');
    if (CORE_utf8Over(text, this.MAX_BYTES)) return CORE_saveFail('Die Datei ist zu groß (höchstens 8 MB).');
    if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);           // UTF-8 BOM from some editors
    let obj;
    try { obj = JSON.parse(text); }
    catch (err) { return CORE_saveFail('Die Datei ist kein gültiger Spielstand (JSON fehlerhaft).'); }
    return this.validate(obj);
  },

  // Accepts the export wrapper or a bare save object; on success data = the bare save. First failure wins.
  validate(obj) {
    const noSave = 'Die Datei enthält keinen VALKRYM-Spielstand.';
    if (!CORE_isPlain(obj)) return CORE_saveFail(noSave);
    const newer = 'Dieser Spielstand stammt aus einer neueren VALKRYM-Version.';
    let data = obj;
    if (obj.format !== undefined) {
      if (obj.format !== this.FORMAT) return CORE_saveFail('Unbekanntes Dateiformat – erwartet wird ein VALKRYM-Spielstand (.json).');
      if (CORE_saveVer(obj.version) > this.VERSION) return CORE_saveFail(newer);
      data = obj.data;
      if (!CORE_isPlain(data)) return CORE_saveFail(noSave);
    }
    if (CORE_saveVer(data.v) > this.VERSION) return CORE_saveFail(newer);
    for (let i = 0; i < CORE_SAVE_REQUIRED.length; i++) {
      const k = CORE_SAVE_REQUIRED[i][0];
      if (data[k] === undefined || data[k] === null) return CORE_saveFail('Der Spielstand ist unvollständig: „' + k + '“ fehlt.');
    }
    const bad = (k) => CORE_saveFail('Der Spielstand ist beschädigt: „' + k + '“ hat ein ungültiges Format.');
    for (let i = 0; i < CORE_SAVE_REQUIRED.length; i++) {
      const k = CORE_SAVE_REQUIRED[i][0];
      if (!CORE_SAVE_REQUIRED[i][1](data[k])) return bad(k);
    }
    for (let i = 0; i < CORE_SAVE_OPTIONAL.length; i++) {
      const k = CORE_SAVE_OPTIONAL[i][0], v = data[k];
      if (v !== undefined && v !== null && !CORE_SAVE_OPTIONAL[i][1](v)) return bad(k);
    }
    const pos = data.player.pos;
    if (pos !== undefined && !(Array.isArray(pos) && pos.length === 3 &&
        Number.isFinite(pos[0]) && Number.isFinite(pos[1]) && Number.isFinite(pos[2]))) return bad('player.pos');
    const lvl = data.craft.level;
    if (lvl !== undefined && !Number.isFinite(lvl)) return bad('craft.level');
    return { ok: true, reason: '', data };
  },

  // Bare save (or wrapper) → { day, level, silver, gold, t, play } | null
  summary(data) {
    if (CORE_isPlain(data) && data.format === this.FORMAT && CORE_isPlain(data.data)) data = data.data;
    if (!CORE_isPlain(data)) return null;
    if (data.player === undefined && data.inv === undefined && data.craft === undefined && data.world === undefined) return null;
    const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
    const w = CORE_isPlain(data.world) ? data.world : null, c = CORE_isPlain(data.craft) ? data.craft : null;
    const day = clamp(Math.floor(num(w && w.day, 1)), 1, 999999);
    const level = clamp(Math.floor(num(c && c.level, 1)), 1, 9999);
    const silver = clamp(Math.floor(num(c && c.silver, 0)), 0, 1e12);
    // t: a real date only (a tampered 1e300 would print „Invalid Date“); play capped at 1e8 s (≈ 3 years)
    const t = num(data.t, 0), play = num(data.play, 0);
    return { day, level, silver, gold: Math.floor(silver / 100), t: t > 0 && t <= 8.64e15 ? t : 0, play: clamp(play, 0, 1e8) };
  },

  // summary → 'Tag 4 · Stufe 7 · 3 Goldmünzen 45 Hacksilber' ('' for null)
  describe(sum) {
    if (!sum || typeof sum !== 'object') return '';
    const day = Number.isFinite(sum.day) ? sum.day : 1, level = Number.isFinite(sum.level) ? sum.level : 1;
    return 'Tag ' + day + ' · Stufe ' + level + ' · ' + formatMoney(sum.silver);
  }
};

// ─────────────────────────────────────────────────────────────────────────────────────────────
// 3. The shared context G
// ─────────────────────────────────────────────────────────────────────────────────────────────
const G = {
  scene: null, camera: null, renderer: null,          // created by GameLoop.init() before any system init()
  input: null,                                        // InputManager
  events: null,                                       // EventBus
  inv: null,                                          // player Inventory(32); slots 0..7 = hotbar
  audio: null, world: null, craft: null, player: null, creatures: null, boats: null,
  combat: null, building: null, minimap: null, ui: null, loop: null, save: null,
  magic: null,                                        // v5 (§22): RuneMagicSystem, assigned by the bootstrap
  state: { ready: false, started: false, paused: false, menuOpen: false },
  debug: null                                         // set by loop (test helpers)
};
G.events = new EventBus();
G.input = new InputManager();
G.inv = new Inventory(32);
G.inv.hotbarSize = 8;
if (typeof window !== 'undefined') window.VALKRYM = G;
