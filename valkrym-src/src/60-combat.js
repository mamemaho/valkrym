// VALKRYM — 60-combat.js
// Melee with swing timing, harvesting through the world's node rules, bow + pooled arrow projectiles, mount attacks,
// damage intake of the player (i-frames, shield, armor, knockback), pooled hit particles and floating numbers.
// v2 (Kattegat, contract §19.10): berserker multiplier on melee hits, flat frost damage of rune weapons (`item.frost`),
// arrows stopped by the village's static blockers (G.world.raycastStatic), alpha beasts (per-creature size, torpor immunity).
// v5 (Runenmagie, contract §22.10): public hit helpers aimHit / segmentHit / spellHit / shockwave for the rune spells and
// the three G.magic hooks (H1 preHit, H2 armorMod, H3 absorbHit) in damagePlayer.
// TAG for private top-level helpers: CMB_

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Tuning
// ─────────────────────────────────────────────────────────────────────────────────────────────
// Bare hands are not an item (see core notes): weak punch, can pick bushes / ground pickups.
const CMB_FIST = Object.freeze({
  id: null, name: 'Fäuste', type: 'fist', tool: 'fist', dmg: 5, torpor: 0, range: 1.9, cooldown: 0.5,
  woodMult: 0, stoneMult: 0, stamina: 2, knockback: 1, anim: 'swing'
});

const CMB_ARC_HALF = 0.873;             // melee arc ≈ 100° → ±50°
const CMB_NODE_ARC_HALF = 0.96;         // nodes are a bit more forgiving (±55°)
// A request this short before the cooldown ends is accepted. The player's auto-repeat asks again 0.03 s early and has
// already counted the current frame (≤ 0.05 s) which this system has not → 0.085 guarantees a held button never stutters.
const CMB_BUFFER = 0.085;
const CMB_QUEUE = 0.3;                  // a click in the last 0.3 s of the cooldown is remembered and fires when it is over
const CMB_MOUNT_QUEUE_AFTER = 0.5;      // mount attacks: a request after the first 0.5 s of the cooldown is remembered
const CMB_CRIT_CHANCE = 0.07;
const CMB_CRIT_MULT = 1.5;
const CMB_BOW_DRAW = 0.75;              // duration of the 'shoot' overlay; the arrow leaves at Models.actionImpact.shoot
const CMB_ARROW_GRAVITY = 9.0;          // m/s²
const CMB_ARROW_LIFE = 6.0;             // max flight time (s)
const CMB_ARROW_ZERO = 70;              // the aim ray is searched this far for the point the arrow is zeroed on (m)
const CMB_ARROWS_NORMAL = 24;
const CMB_ARROWS_TRANQ = 10;
const CMB_RECOVER_MISS = 0.75;          // chance that a normal arrow that missed stays intact (walk over it to pick it up)
const CMB_RECOVER_HIT = 0.4;            // chance that a normal arrow can be pulled out of a carcass
const CMB_DROP_WINDOW = 0.95;           // item notifications: merge everything that arrives within this window (s)
const CMB_DROP_MAX_HOLD = 2.4;          // … but never hold a line back longer than this
const CMB_ARMOR_CAP = 0.75;
const CMB_BUFF_MAX = 4;                 // sanity cap for G.craft.meleeBuffMult() (berserker = 1.25)
const CMB_FROST_TEXT = '#8fd8ff';       // floating frost damage: icy blue (damage is warm white, torpor purple)
const CMB_IMMUNE_TEXT = '#a99bb8';
const CMB_BLOCK_HALF = 1.3;             // shield covers ±75° in front

// Per-species mount attacks. `reach` is measured beyond the mount's own radius, `arc` = half angle (rad),
// `impact` = fraction of the attack animation at which the blow lands.
const CMB_MOUNT = {
  horse: { dmgMult: 0.6, reach: 1.5, arc: 0.7, maxHits: 1, knock: 4, stamina: 12, cooldown: 1.15, dur: 0.9, impact: 0.64,
    nodeDmg: 0, yieldMult: 1, maxNodes: 0, branches: false, shake: 0.12, voice: 'neigh', voiceP: 0.2, pitch: 1.15 },
  bear: { dmgMult: 1.2, reach: 2.2, arc: 1.15, maxHits: 3, knock: 6, stamina: 18, cooldown: 1.35, dur: 0.9, impact: 0.5,
    nodeDmg: 42, yieldMult: 1.25, maxNodes: 3, branches: false, shake: 0.28, voice: 'growl', voiceP: 0.4, pitch: 0.8 },
  mammoth: { dmgMult: 1.1, reach: 3.6, arc: 1.45, maxHits: 8, knock: 11, stamina: 26, cooldown: 2.0, dur: 1.1, impact: 0.52,
    nodeDmg: 500, yieldMult: 2.6, maxNodes: 10, branches: true, shake: 0.5, voice: 'trumpet', voiceP: 0.22, pitch: 0.55 },
  // v4 (§21.8): wolves are rideable as elementals (Schatten-Fenrir) — a quick single bite; remaining fields = CMB_MOUNT_DEFAULT
  wolf: { dmgMult: 1.6, reach: 1.6, arc: 0.9, maxHits: 1, knock: 4, stamina: 10, cooldown: 0.8, dur: 0, impact: 0.5,
    nodeDmg: 0, yieldMult: 1, maxNodes: 0, branches: false, shake: 0.12, voice: null, voiceP: 0, pitch: 1 },
  // v6 (§23.10): the new rideable beasts (the troll is not rideable → no entry)
  elk: { dmgMult: 1.0, reach: 2.0, arc: 1.0, maxHits: 2, knock: 6, stamina: 14, cooldown: 1.2, dur: 0.9, impact: 0.55,
    nodeDmg: 40, yieldMult: 1.2, maxNodes: 3, branches: false, shake: 0.2, voice: 'elk', voiceP: 0.25, pitch: 1 },
  sabretooth: { dmgMult: 1.3, reach: 1.8, arc: 0.9, maxHits: 2, knock: 5, stamina: 12, cooldown: 0.9, dur: 0.6, impact: 0.45,
    nodeDmg: 0, yieldMult: 1, maxNodes: 0, branches: false, shake: 0.14, voice: 'sabre', voiceP: 0.3, pitch: 1 },
  panther: { dmgMult: 1.4, reach: 1.6, arc: 0.9, maxHits: 1, knock: 4, stamina: 10, cooldown: 0.8, dur: 0.55, impact: 0.42,
    nodeDmg: 0, yieldMult: 1, maxNodes: 0, branches: false, shake: 0.12, voice: 'panther', voiceP: 0.3, pitch: 1 },
  griffin: { dmgMult: 1.2, reach: 2.0, arc: 1.0, maxHits: 2, knock: 6, stamina: 14, cooldown: 1.1, dur: 0.8, impact: 0.5,
    nodeDmg: 0, yieldMult: 1, maxNodes: 0, branches: false, shake: 0.16, voice: 'griffin', voiceP: 0.3, pitch: 1 },
  iceboar: { dmgMult: 1.1, reach: 1.8, arc: 0.9, maxHits: 2, knock: 7, stamina: 14, cooldown: 1.2, dur: 0.7, impact: 0.45,
    nodeDmg: 0, yieldMult: 1, maxNodes: 0, branches: false, shake: 0.18, voice: 'boar', voiceP: 0.3, pitch: 0.75 }
};
const CMB_MOUNT_DEFAULT = { dmgMult: 1, reach: 1.4, arc: 0.8, maxHits: 1, knock: 3, stamina: 10, cooldown: 1.2, dur: 0, impact: 0.5,
  nodeDmg: 0, yieldMult: 1, maxNodes: 0, branches: false, shake: 0.12, voice: null, voiceP: 0, pitch: 1 };

// ── v4 (§21.8): elemental companions ─────────────────────────────────────────────────────────
const CMB_COMBAT_HURT = 8;              // inCombat(): hurt less than this many seconds ago
const CMB_COMBAT_R2 = 40 * 40;          // inCombat(): hunters within 40 m
const CMB_SHADOW_CRIT = 0.35;           // fallbacks when ELEMENTALS / Creature.form() are missing
const CMB_SHADOW_CRIT_MULT = 2.2;
const CMB_CRIT_TEXT = '#b48cff';
const CMB_FROST_K = 0.6;
const CMB_FROST_T = 4;
const CMB_EMBER_N = 24;                 // ring of ember patches
const CMB_EMBER_STEP = 0.6;             // a patch every 0.6 m of the running fire horse
const CMB_EMBER_LIFE = 2.5;
const CMB_EMBER_R = 1.1;                // + the victim's radius
const CMB_EMBER_DPS = 8;
const CMB_EMBER_BURN_T = 3;
const CMB_EMBER_TICK = 0.2;             // burn test interval (s)
const CMB_EMBER_SFX_GAP = 0.8;
const CMB_THUNDER_MULT = 2.2;
const CMB_THUNDER_KNOCK = 18;
const CMB_RING_T = 0.45;                // shockwave ring: 0 → radius in 0.45 s
const CMB_RINGS = 2;
const CMB_BOLTS = 8;
const CMB_BOLT_PTS = 10;
const CMB_BOLT_LIFE = 0.2;
const CMB_PAL_BOLT = [0xcfe8ff, 0xffffff, 0x9fd4ff, 0xe8f4ff];
const CMB_PAL_SHADOW = [0xb48cff, 0x8a5cff, 0xd8c4ff];

// particle palettes
const CMB_PAL_WOOD = [0xb98a54, 0x8a6238, 0xd2a86e, 0x5d4024, 0xa07444];
const CMB_PAL_STONE = [0x8b8d90, 0x6e7074, 0xa8aaad, 0x565a60];
const CMB_PAL_IRON = [0x8a5a3c, 0x6e7074, 0xa0603a, 0x565a60];
const CMB_PAL_LEAF = [0x4d7a34, 0x6a9a44, 0x35602a, 0x7fa650];
const CMB_PAL_NARCO = [0x5a2a7a, 0x7a3fa0, 0x35602a, 0x432060];
const CMB_PAL_FIBER = [0x7f9a4a, 0xa0b860, 0x5f7a38];
const CMB_PAL_DIRT = [0x5a4632, 0x6e5a40, 0x47382a];
const CMB_PAL_SPARK = [0xffc45a, 0xff9a2e, 0xffe6a0];
const CMB_PAL_TORPOR = [0xb070ff, 0x8a4fd0, 0xd0a0ff];
const CMB_PAL_DUST = [0xcfc4ae, 0xb8ad98, 0xe0d8c8];
const CMB_PAL_SPRAY = [0xcfe4f0, 0xa8c8dc, 0xeaf4fa];
const CMB_PAL_FROST = [0x7fd0ff, 0xc4ecff, 0x4faaff, 0x9fe0ff];        // glints of a rune blade (unlit sparks)
const CMB_PAL_RIME = [0xa8d8ff, 0x86c2f6, 0xd2ecff];                   // cold mist + ice splinters
// v5 (§22.10): rune spell hits
const CMB_PAL_NATURE = [0x9fffb0, 0x6fdc7a, 0xd8ffc8, 0x9fe08a];        // nature / life-drain sparks
const CMB_SPELL_TEXT = { lightning: '#ffe27a', frost: '#8fd8ff', nature: '#9fe08a' };
const CMB_SPELL_CRIT_TEXT = '#ffb648';
const CMB_AIM_STEP = 1.5;               // terrain march step of aimHit / segmentHit (m)
const CMB_AIM_NODE_R = 2.4;             // node search radius around each march step (+ half the step)
const CMB_AIM_PAD = 0.03;               // clearance around built pieces for spell rays (as in the contract)
const CMB_WAVE_DY = 6;                  // shockwave: max height difference to a victim
const CMB_WAVE_MINH = 1.0;              // shockwave free line: free-standing pieces lower than this (chests, beds) do not shelter

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Scratch objects + tiny helpers (module private)
// ─────────────────────────────────────────────────────────────────────────────────────────────
const CMB_v1 = new THREE.Vector3();
const CMB_v2 = new THREE.Vector3();
const CMB_v3 = new THREE.Vector3();
const CMB_v4 = new THREE.Vector3();
const CMB_scl = new THREE.Vector3();
const CMB_q1 = new THREE.Quaternion();
const CMB_q2 = new THREE.Quaternion();
const CMB_eul = new THREE.Euler();
const CMB_m4 = new THREE.Matrix4();
const CMB_col = new THREE.Color();
const CMB_Z = new THREE.Vector3(0, 0, 1);
const CMB_Y = new THREE.Vector3(0, 1, 0);
const CMB_sfxOpt = { volume: 1, pitch: 1, pos: null };
const CMB_sfxPos = new THREE.Vector3();
// floating texts get their own small ring of vectors (the UI may keep the reference for a moment)
const CMB_floatRing = [];
let CMB_floatNext = 0;

function CMB_num(v, def) { return typeof v === 'number' && v === v && v !== Infinity && v !== -Infinity ? v : def; }

// One-shot sound; (x, y, z) optional world position.
function CMB_sfx(name, volume, pitch, x, y, z) {
  const a = G.audio;
  if (!a || typeof a.play !== 'function') return;
  CMB_sfxOpt.volume = volume === undefined ? 1 : volume;
  CMB_sfxOpt.pitch = pitch === undefined ? 1 : pitch;
  CMB_sfxOpt.pos = x === undefined ? null : CMB_sfxPos.set(x, y, z);
  a.play(name, CMB_sfxOpt);
}

function CMB_notify(text, kind) {
  const ui = G.ui;
  if (ui && typeof ui.notify === 'function') ui.notify(text, kind);
}

function CMB_float(x, y, z, text, color) {
  const ui = G.ui;
  if (!ui || typeof ui.floatText !== 'function') return;
  if (CMB_floatRing.length < 12) CMB_floatRing.push(new THREE.Vector3());
  CMB_floatNext = (CMB_floatNext + 1) % CMB_floatRing.length;
  ui.floatText(CMB_floatRing[CMB_floatNext].set(x, y, z), text, color);
}

function CMB_shake(amount) {
  const p = G.player;
  if (p && typeof p.shake === 'function' && amount > 0) p.shake(amount);
}

// First intersection of the segment o + d·t (t in 0..1) with a sphere; −1 if none.
function CMB_segSphere(ox, oy, oz, dx, dy, dz, cx, cy, cz, r) {
  const mx = ox - cx, my = oy - cy, mz = oz - cz;
  const c = mx * mx + my * my + mz * mz - r * r;
  if (c <= 0) return 0;
  const a = dx * dx + dy * dy + dz * dz;
  if (a < 1e-10) return -1;
  const b = mx * dx + my * dy + mz * dz;
  if (b >= 0) return -1;
  const disc = b * b - a * c;
  if (disc < 0) return -1;
  const t = (-b - Math.sqrt(disc)) / a;
  return t <= 1 ? t : -1;
}

// Same in the xz plane against a circle (vertical cylinder of infinite height).
function CMB_segCircle(ox, oz, dx, dz, cx, cz, r) {
  const mx = ox - cx, mz = oz - cz;
  const c = mx * mx + mz * mz - r * r;
  if (c <= 0) return 0;
  const a = dx * dx + dz * dz;
  if (a < 1e-10) return -1;
  const b = mx * dx + mz * dz;
  if (b >= 0) return -1;
  const disc = b * b - a * c;
  if (disc < 0) return -1;
  const t = (-b - Math.sqrt(disc)) / a;
  return t <= 1 ? t : -1;
}

// Angle (rad, ≥ 0) between the flat direction (fx, fz) and the offset (dx, dz) of length d, reduced by the angle the
// target's radius subtends → 0 means "the forward ray touches the target".
function CMB_offAngle(dx, dz, d, fx, fz, r) {
  if (d <= r || d < 1e-4) return 0;
  let dot = (dx * fx + dz * fz) / d;
  dot = dot > 1 ? 1 : (dot < -1 ? -1 : dot);
  const a = Math.acos(dot) - Math.asin(r / d);
  return a > 0 ? a : 0;
}

// Body circle / height of THIS animal: creatures publish `rad` / `hgt` (an alpha beast is larger than its species def);
// falls back to the def for anything that does not.
function CMB_rad(c) {
  const r = c.rad > 0 ? c.rad : c.def.radius;
  return r > 0 ? r : 0.6;
}
function CMB_hgt(c, fallback) {
  const h = c.hgt > 0 ? c.hgt : c.def.height;
  return h > 0 ? h : fallback;
}

// Elemental form of a creature (§21.6): Creature.form() when present, else the core table; null for ordinary animals.
function CMB_form(c) {
  if (!c || typeof c !== 'object' || !c.elem) return null;
  if (typeof c.form === 'function') { const f = c.form(); if (f) return f; }
  if (typeof ELEMENTALS !== 'undefined' && ELEMENTALS) {
    const f = ELEMENTALS[c.species];
    if (f && f.id === c.elem) return f;
  }
  return null;
}

// Soft additive glow textures for the v4 effects (created once in init()).
function CMB_glowTexture(ring) {
  return makeCanvasTexture(128, 128, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    if (ring) {
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.7, 'rgba(255,255,255,0)');
      g.addColorStop(0.86, 'rgba(255,255,255,0.55)');
      g.addColorStop(0.93, 'rgba(255,255,255,1)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
    } else {
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.35, 'rgba(255,255,255,0.6)');
      g.addColorStop(0.7, 'rgba(255,255,255,0.15)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}

function CMB_isWoodNode(type) { return type === 'tree' || type === 'apple_tree'; }
// v6 (§23.10): every stone / ore check goes through GEAR.mineNode (rock, iron, ore_copper, ore_tin, ore_silver, ore_rune);
// without the core table (older core) only rock and iron count.
function CMB_isStoneNode(type) {
  if (typeof GEAR !== 'undefined' && GEAR && typeof GEAR.mineNode === 'function') return !!GEAR.mineNode(type);
  return type === 'rock' || type === 'iron';
}
// ORES row of a node type (or null)
function CMB_ore(type) {
  if (typeof GEAR !== 'undefined' && GEAR && typeof GEAR.mineNode === 'function') { const o = GEAR.mineNode(type); return o || null; }
  return null;
}
// Mining tier a node needs (rock / iron / copper / tin 1, silver 2, rune 3)
function CMB_oreTier(type) { const o = CMB_ore(type); return o && o.tier > 1 ? o.tier : 1; }
// Pickaxe tier of a hand item (ITEMS entry or CMB_FIST): 0 for anything that is no pick
function CMB_pickTier(item) {
  if (!item || item.tool !== 'pick') return 0;
  if (typeof item.id === 'string' && typeof GEAR !== 'undefined' && GEAR && typeof GEAR.pickTier === 'function') {
    const t = GEAR.pickTier(item.id);
    if (t > 0) return t;
  }
  return item.pickTier > 0 ? item.pickTier : 1;
}
// Upgrade factor of an instance slot (+8 % per level), 1 without GEAR / without `up`
function CMB_upMult(slot) {
  const up = slot && slot.up > 0 ? slot.up : 0;
  if (!up) return 1;
  if (typeof GEAR !== 'undefined' && GEAR && typeof GEAR.upMult === 'function') return CMB_num(GEAR.upMult(up), 1);
  return 1 + 0.08 * Math.min(5, up | 0);
}
// Chip palette of an ore vein (band + patina + stone), built once per type
const CMB_PAL_ORE = {};
function CMB_orePal(type) {
  let pal = CMB_PAL_ORE[type];
  if (pal) return pal;
  const o = CMB_ore(type);
  if (!o || !(o.band >= 0)) return null;
  pal = CMB_PAL_ORE[type] = [o.band, o.patina >= 0 ? o.patina : 0x6e7074, o.band, 0x6e7074, 0x8b8d90];
  return pal;
}
// „Rubin gefunden!“ — float text of a gem found while mining
const CMB_GEM_TEXT = { gem_ruby: 'Rubin gefunden!', gem_sapphire: 'Saphir gefunden!', gem_emerald: 'Smaragd gefunden!' };

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Pooled particles: one InstancedMesh per look (chips, glowing sparks, soft puffs). No allocation after creation.
// ─────────────────────────────────────────────────────────────────────────────────────────────
const CMB_P_STRIDE = 16;   // px py pz | vx vy vz | life max size | rx ry rz | wx wy wz | ground

class CMB_ParticlePool {
  // mode: 0 = tumbling chip (shrinks at the end), 1 = spark (aligned to its velocity), 2 = puff (swells, then fades by shrinking)
  constructor(max, geometry, material, mode, gravity, drag, bounce) {
    this.max = max;
    this.mode = mode;
    this.gravity = gravity;
    this.drag = drag;
    this.bounce = bounce;
    this.data = new Float32Array(max * CMB_P_STRIDE);
    this.alive = 0;
    this.cursor = 0;
    this.mesh = new THREE.InstancedMesh(geometry, material, max);
    this.mesh.name = 'combatParticles' + mode;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    this.mesh.visible = false;
    CMB_m4.makeScale(0, 0, 0);
    CMB_col.setHex(0xffffff);
    for (let i = 0; i < max; i++) { this.mesh.setMatrixAt(i, CMB_m4); this.mesh.setColorAt(i, CMB_col); }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  spawn(x, y, z, vx, vy, vz, size, life, color, ground) {
    const d = this.data, max = this.max;
    let i = this.cursor, found = -1;
    for (let k = 0; k < max; k++) {
      if (d[i * CMB_P_STRIDE + 6] <= 0) { found = i; break; }
      i = (i + 1) % max;
    }
    if (found < 0) found = this.cursor; else this.alive++;      // pool full → overwrite the slot at the cursor
    this.cursor = (found + 1) % max;
    const o = found * CMB_P_STRIDE;
    d[o] = x; d[o + 1] = y; d[o + 2] = z;
    d[o + 3] = vx; d[o + 4] = vy; d[o + 5] = vz;
    d[o + 6] = life; d[o + 7] = life; d[o + 8] = size;
    d[o + 9] = Math.random() * 6.283; d[o + 10] = Math.random() * 6.283; d[o + 11] = Math.random() * 6.283;
    d[o + 12] = (Math.random() - 0.5) * 22; d[o + 13] = (Math.random() - 0.5) * 22; d[o + 14] = (Math.random() - 0.5) * 22;
    d[o + 15] = ground;
    this.mesh.setColorAt(found, CMB_col.set(color));
    this.mesh.instanceColor.needsUpdate = true;
    this.mesh.visible = true;
  }

  update(dt) {
    if (this.alive <= 0) return;
    const d = this.data, max = this.max, mesh = this.mesh, mode = this.mode;
    const g = this.gravity * dt, keep = Math.exp(-this.drag * dt);
    let alive = 0;
    for (let i = 0; i < max; i++) {
      const o = i * CMB_P_STRIDE;
      let life = d[o + 6];
      if (life <= 0) continue;
      life -= dt;
      if (life <= 0) {
        d[o + 6] = 0;
        mesh.setMatrixAt(i, CMB_m4.makeScale(0, 0, 0));
        continue;
      }
      d[o + 6] = life;
      alive++;
      let vx = d[o + 3] * keep, vy = d[o + 4] * keep - g, vz = d[o + 5] * keep;
      let x = d[o] + vx * dt, y = d[o + 1] + vy * dt, z = d[o + 2] + vz * dt;
      const ground = d[o + 15];
      if (this.bounce && y < ground + 0.02) {
        y = ground + 0.02;
        if (vy < -1.2) { vy = -vy * 0.32; vx *= 0.55; vz *= 0.55; }
        else { vy = 0; vx *= 0.7; vz *= 0.7; d[o + 12] *= 0.6; d[o + 13] *= 0.6; d[o + 14] *= 0.6; }
      }
      d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = vx; d[o + 4] = vy; d[o + 5] = vz;
      const u = 1 - life / d[o + 7];                         // 0 → 1 over the lifetime
      const size = d[o + 8];
      let s;
      if (mode === 2) {                                       // puff: swell quickly, then shrink away
        s = u < 0.35 ? size * (0.35 + 0.65 * (u / 0.35)) * 1.0 : size * (1 + (u - 0.35) * 0.5) * (1 - (u - 0.35) / 0.65);
        if (s < 0.001) s = 0.001;
        CMB_q1.identity();
        CMB_scl.set(s, s * 0.85, s);
      } else if (mode === 1) {                                // spark: streak along its velocity
        s = size * (1 - u);
        const sp = Math.sqrt(vx * vx + vy * vy + vz * vz);
        if (sp > 1e-3) CMB_q1.setFromUnitVectors(CMB_Z, CMB_v4.set(vx / sp, vy / sp, vz / sp)); else CMB_q1.identity();
        CMB_scl.set(s, s, s * (1 + sp * 0.22));
      } else {                                                // chip: tumble
        s = u > 0.7 ? size * (1 - (u - 0.7) / 0.3) : size;
        if (s < 0.001) s = 0.001;
        d[o + 9] += d[o + 12] * dt; d[o + 10] += d[o + 13] * dt; d[o + 11] += d[o + 14] * dt;
        CMB_q1.setFromEuler(CMB_eul.set(d[o + 9], d[o + 10], d[o + 11]));
        CMB_scl.set(s, s, s);
      }
      mesh.setMatrixAt(i, CMB_m4.compose(CMB_v4.set(x, y, z), CMB_q1, CMB_scl));
    }
    this.alive = alive;
    mesh.instanceMatrix.needsUpdate = true;
    if (alive === 0) mesh.visible = false;
  }

  clear() {
    const d = this.data;
    CMB_m4.makeScale(0, 0, 0);
    for (let i = 0; i < this.max; i++) { d[i * CMB_P_STRIDE + 6] = 0; this.mesh.setMatrixAt(i, CMB_m4); }
    this.alive = 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.visible = false;
  }
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// CombatSystem
// ─────────────────────────────────────────────────────────────────────────────────────────────
class CombatSystem {
  constructor() {
    // read-only state other modules (HUD) may look at
    this.cooldown = 0;                 // seconds until the next player attack is accepted
    this.cooldownMax = 0.5;            // length of the running cooldown
    this.drawing = false;              // the bow is being drawn
    this.mountCooldown = 0;
    this.arrows = [];                  // pooled projectiles (see spawnArrow)
    this.lastHit = null;               // last creature the player damaged (for a HUD target frame, optional)
    this._meleeOpts = { aim: null };   // reused options for the melee target search
    this._queuedQuiet = false;         // the buffered request came from a held button (no "exhausted" hint)
    this.refusal = '';                 // why the last playerAttack() / mountAttack() returned false: 'busy' | 'stamina' | 'ammo'
    this.lastHitTime = -100;
    this.time = 0;                     // own running clock (s)

    // pending player action (melee impact / bow release)
    this._pend = 0;                    // 0 none | 1 melee | 2 bow
    this._pendT = 0;
    this._pendItem = null;
    this._pendAmmo = 'arrow';
    this._queued = false;              // buffered attack request (fires when the cooldown ends)
    // pending mount attack
    this._mPend = false;
    this._mPendT = 0;
    this._mMount = null;
    this._mCfg = null;
    this._mQueue = null;               // buffered mount attack request (the mount it was asked for)
    this._mCdMax = 1;
    this._voiceT = -100;

    // aggregated item notifications
    this._drops = [];                  // [{id, count}] (objects are reused)
    this._dropN = 0;
    this._dropTimer = 0;
    this._dropAge = 0;

    // throttled hints: key → time of the last notification
    this._hints = { axe: -100, pick: -100, full: -100, tired: -100, noammo: -100, swap: -100, mtired: -100, dodge: -100, alpha: -100,
      tier: -100 };

    // v6 (§23.10) — reused objects (no allocation per hit)
    this._hOpts = { torpor: 0, source: 'player', knockback: 0, dirX: 0, dirZ: 0 };   // melee → G.creatures.damage
    this._mdOpts = { torpor: 0, source: null, knockback: 0, dirX: 0, dirZ: 0 };      // mount blow (non-elemental)
    this._mhOpts = { source: null };                                                  // a hit on the ridden mount
    this._bagSlot = { id: '', count: 0 };                                             // overflow → G.world.dropBag
    this._bagList = [this._bagSlot];

    // scratch buffers
    this._nodeBuf = [];
    this._hitBuf = [];
    this._scoreBuf = new Float32Array(48);

    // v4 (§21.8) — reused option objects (no allocation per hit)
    this._mOpts = { torpor: 0, source: null, knockback: 0, dirX: 0, dirZ: 0, float: false };
    this._tOpts = { torpor: 0, source: null, knockback: 0, dirX: 0, dirZ: 0, float: false };
    this._slowOpts = { k: CMB_FROST_K, t: CMB_FROST_T };
    this._burnOpts = { dps: CMB_EMBER_DPS, t: CMB_EMBER_BURN_T, src: null };
    this._noRes = { killed: false, knockedOut: false, amount: 0, crit: false };
    this._pRes = { killed: false, knockedOut: false, amount: 0, crit: false };
    // ember trail of the summoned fire horse: ring of patches { x, y, z, t, life, r, em }
    this._emb = [];
    for (let i = 0; i < CMB_EMBER_N; i++) this._emb.push({ x: 0, y: 0, z: 0, t: 0, life: CMB_EMBER_LIFE, r: CMB_EMBER_R, em: 0, vs: 1 });
    this._embNext = 0;
    this._embAlive = 0;
    this._embHas = false;              // a last drop point exists (horse kept running)
    this._embLX = 0; this._embLZ = 0;
    this._embTick = 0;
    this._embSfxT = -100;
    this._embSrc = null;               // the horse that laid the trail (burn source)
    this._embDps = CMB_EMBER_DPS; this._embBurnT = CMB_EMBER_BURN_T; this._embR = CMB_EMBER_R;
    this._burnFxT = 0;                 // ember sparks on burning creatures
    // lightning shockwave fx (pooled; meshes created in init)
    this._rings = [];                  // { mesh, flash, t, r }
    this._bolts = [];                  // { line, pos (Float32Array), attr, mat, t, life, flick, ax..bz, amp }
    this._boltNext = 0;
    this._boltTgt = new Float32Array(CMB_BOLTS * 3);

    // v5 (§22.10) — reused objects of the spell hit helpers (no allocation per call)
    this._spOpts = { torpor: 0, source: 'player', knockback: 0, dirX: 0, dirZ: 0, float: false };   // → G.creatures.damage
    this._sRes = { killed: false, knockedOut: false, amount: 0, banished: false, crit: false };    // spellHit result
    this._wOpts = { elem: 'lightning', crit: false, knockback: 0, dirX: 0, dirZ: 0, stun: 0, float: true };   // shockwave → spellHit
    this._aimOut = { x: 0, y: 0, z: 0, dist: 0, kind: 'sky', creature: null, node: null };   // fallback when no `out` is given
    this._segOut = { x: 0, y: 0, z: 0, dist: 0, kind: 'sky', creature: null, node: null };
    this._castC = null;                // result scratch of _castRay (creature / node hit)
    this._castN = null;
    this._castKind = 0;                // 0 none | 1 creature | 2 node | 3 ground | 4 water | 5 structure

    // created in init()
    this._root = null;
    this._chips = null;
    this._sparks = null;
    this._puffs = null;
    this._embers = null;               // v4: rising ember sparks
    this._embMesh = null;              // v4: glowing ground patches (InstancedMesh)
    this._ready = false;
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // init
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  init() {
    if (this._ready) return;
    const root = new THREE.Group();
    root.name = 'combat';
    this._root = root;

    // arrows
    for (let i = 0; i < CMB_ARROWS_NORMAL + CMB_ARROWS_TRANQ; i++) {
      const tranq = i >= CMB_ARROWS_NORMAL;
      const mesh = Models.createArrow(tranq);
      mesh.visible = false;
      mesh.castShadow = false;
      root.add(mesh);
      this.arrows.push({
        active: false, stuck: false, tranq, mesh, pos: mesh.position, vel: new THREE.Vector3(),
        dmg: 0, torpor: 0, life: 0, age: 0, stuckT: 0, stuckAge: 0, source: 'player', recover: false, canRecover: false,
        creature: null, node: null, offX: 0, offY: 0, offZ: 0, yaw0: 0, q0: new THREE.Quaternion()
      });
    }

    // particles (own materials: instance colours, never touch the shared Mats)
    const chipGeo = new THREE.TetrahedronGeometry(1, 0);
    chipGeo.scale(1, 0.4, 0.7);
    const chipMat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
    this._chips = new CMB_ParticlePool(96, chipGeo, chipMat, 0, 13, 0.6, true);

    const sparkGeo = new THREE.OctahedronGeometry(1, 0);
    sparkGeo.scale(0.24, 0.24, 1);
    const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this._sparks = new CMB_ParticlePool(96, sparkGeo, sparkMat, 1, 9, 1.6, false);

    const puffGeo = new THREE.IcosahedronGeometry(1, 1);
    const puffMat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.42, depthWrite: false });
    this._puffs = new CMB_ParticlePool(40, puffGeo, puffMat, 2, -0.6, 2.6, false);

    // v4: embers rise (negative gravity) from the fire horse's trail and from burning animals
    this._embers = new CMB_ParticlePool(80, sparkGeo, sparkMat, 1, -2.2, 1.3, false);

    root.add(this._chips.mesh, this._sparks.mesh, this._puffs.mesh, this._embers.mesh);
    this._initElementalFx(root);
    G.scene.add(root);

    G.events.on('loaded', () => this.reset());
    G.events.on('playerDied', () => this._cancelPending());
    G.events.on('playerRespawned', () => { this._cancelPending(); this.cooldown = 0.3; });
    this._ready = true;
  }

  // Clears every dynamic thing (arrows, particles, timers). Called after a save was loaded.
  reset() {
    this._cancelPending();
    this.cooldown = 0; this.mountCooldown = 0;
    this._mPend = false; this._mMount = null; this._mCfg = null; this._mQueue = null;
    for (let i = 0; i < this.arrows.length; i++) this._freeArrow(this.arrows[i]);
    if (this._chips) { this._chips.clear(); this._sparks.clear(); this._puffs.clear(); }
    if (this._embers) this._embers.clear();
    this._dropN = 0; this._dropTimer = 0; this._dropAge = 0;
    this.lastHit = null;
    this._clearElementalFx();
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // v4 (§21.8): elemental fx objects — all created once here, pooled, additive (no lights)
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  _initElementalFx(root) {
    const glowTex = CMB_glowTexture(false), ringTex = CMB_glowTexture(true);
    glowTex.wrapS = glowTex.wrapT = THREE.ClampToEdgeWrapping;
    ringTex.wrapS = ringTex.wrapT = THREE.ClampToEdgeWrapping;
    const flat = new THREE.PlaneGeometry(2, 2);
    flat.rotateX(-Math.PI / 2);

    // ember patches: one InstancedMesh, colour per instance fades the glow (additive → black = invisible)
    const embMat = new THREE.MeshBasicMaterial({ map: glowTex, color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending,
      depthWrite: false, fog: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const em = new THREE.InstancedMesh(flat, embMat, CMB_EMBER_N);
    em.name = 'combat:embers';
    em.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    em.frustumCulled = false;
    em.castShadow = false; em.receiveShadow = false;
    em.renderOrder = 3;
    CMB_m4.makeScale(0, 0, 0);
    CMB_col.setHex(0x000000);
    for (let i = 0; i < CMB_EMBER_N; i++) { em.setMatrixAt(i, CMB_m4); em.setColorAt(i, CMB_col); }
    em.instanceMatrix.needsUpdate = true;
    if (em.instanceColor) em.instanceColor.needsUpdate = true;
    em.visible = false;
    root.add(em);
    this._embMesh = em;

    // shockwave rings + ground flash (two of each, in case two blasts overlap)
    for (let i = 0; i < CMB_RINGS; i++) {
      const rm = new THREE.MeshBasicMaterial({ map: ringTex, color: 0xcfe8ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
        depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide });
      const ring = new THREE.Mesh(flat, rm);
      ring.name = 'combat:shockRing';
      ring.visible = false; ring.frustumCulled = false; ring.renderOrder = 4;
      const fm = new THREE.MeshBasicMaterial({ map: glowTex, color: 0x9fd4ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
        depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide });
      const flash = new THREE.Mesh(flat, fm);
      flash.name = 'combat:shockFlash';
      flash.visible = false; flash.frustumCulled = false; flash.renderOrder = 4;
      root.add(ring, flash);
      this._rings.push({ mesh: ring, flash, t: -1, r: 10 });
    }

    // jagged lightning bolts: two strands per bolt (main path + a slightly offset twin) as line segments, so the 1 px
    // WebGL lines read as a bolt even in daylight
    for (let i = 0; i < CMB_BOLTS; i++) {
      const pos = new Float32Array((CMB_BOLT_PTS - 1) * 4 * 3);
      const geo = new THREE.BufferGeometry();
      const attr = new THREE.BufferAttribute(pos, 3);
      attr.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('position', attr);
      const mat = new THREE.LineBasicMaterial({ color: 0xcfe8ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
        depthWrite: false, fog: false, toneMapped: false });
      const line = new THREE.LineSegments(geo, mat);
      line.name = 'combat:bolt';
      line.visible = false; line.frustumCulled = false; line.renderOrder = 5;
      root.add(line);
      this._bolts.push({ line, pos, attr, mat, t: 0, life: CMB_BOLT_LIFE, flick: 0, ax: 0, ay: 0, az: 0, bx: 0, by: 0, bz: 0, amp: 0.3 });
    }
  }

  _clearElementalFx() {
    const e = this._emb;
    for (let i = 0; i < e.length; i++) { e[i].t = 0; e[i].em = 0; }
    this._embAlive = 0; this._embHas = false; this._embSrc = null; this._embTick = 0;
    if (this._embMesh) {
      const m = this._embMesh;
      CMB_m4.makeScale(0, 0, 0);
      for (let i = 0; i < CMB_EMBER_N; i++) m.setMatrixAt(i, CMB_m4);
      m.instanceMatrix.needsUpdate = true;
      m.visible = false;
    }
    for (let i = 0; i < this._rings.length; i++) {
      const r = this._rings[i];
      r.t = -1; r.mesh.visible = false; r.flash.visible = false;
    }
    for (let i = 0; i < this._bolts.length; i++) { const b = this._bolts[i]; b.t = 0; b.line.visible = false; }
  }

  _cancelPending() {
    this._pend = 0; this._pendItem = null; this.drawing = false; this._queued = false; this._mQueue = null;
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // frame
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  update(dt) {
    if (!(dt > 0)) return;
    if (dt > 0.1) dt = 0.1;
    this.time += dt;
    if (this.cooldown > 0) { this.cooldown -= dt; if (this.cooldown < 0) this.cooldown = 0; }
    if (this.mountCooldown > 0) { this.mountCooldown -= dt; if (this.mountCooldown < 0) this.mountCooldown = 0; }

    if (this._pend) {
      this._pendT -= dt;
      if (this._pendT <= 0) {
        const kind = this._pend;
        this._pend = 0;
        this.drawing = false;
        if (kind === 1) this._resolveMelee(); else this._releaseBow();
        this._pendItem = null;
      }
    }
    if (this._mPend) {
      this._mPendT -= dt;
      if (this._mPendT <= 0) { this._mPend = false; this._resolveMount(); this._mMount = null; }
    }
    // buffered requests fire the moment their cooldown is over
    if (this._queued && this.cooldown <= 0 && !this._pend) { this._queued = false; this.playerAttack(this._queuedQuiet); }
    if (this._mQueue && this.mountCooldown <= 0 && !this._mPend) {
      const m = this._mQueue, p = G.player;
      this._mQueue = null;
      if (p && p.mount === m) this.mountAttack(m, this._queuedQuiet);
    }

    if (this._ready) {
      this._updateArrows(dt);
      this._chips.update(dt);
      this._sparks.update(dt);
      this._puffs.update(dt);
      this._updateEmberTrail(dt);
      this._updateBurnFx(dt);
      this._embers.update(dt);
      this._updateThunderFx(dt);
    }

    if (this._dropN > 0) {
      this._dropTimer -= dt;
      this._dropAge += dt;
      if (this._dropTimer <= 0 || this._dropAge >= CMB_DROP_MAX_HOLD) this._flushDrops();
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // small shared helpers
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // Notification that repeats at most every `gap` seconds.
  _hint(key, text, kind, gap) {
    if (this.time - this._hints[key] < gap) return false;
    this._hints[key] = this.time;
    CMB_notify(text, kind);
    return true;
  }

  // What the player strikes with: the held tool / weapon, otherwise bare fists.
  _weapon(p) {
    const it = p.heldItem();
    return it && (it.type === 'tool' || it.type === 'weapon') && it.cooldown > 0 ? it : CMB_FIST;
  }

  // v6: the live slot object of the selected hotbar slot (carries `up` / `gem`), read only
  _heldSlot(p) {
    if (p && typeof p.heldSlot === 'function') return p.heldSlot();
    const inv = G.inv;
    return p && inv && inv.slots ? inv.slots[p.hotbarIndex] || null : null;
  }

  // Camera-flat attack direction into CMB_v1 (falls back to the model's facing).
  _forward(p) {
    const f = p.getForward(CMB_v1);
    let l = Math.sqrt(f.x * f.x + f.z * f.z);
    if (!(l > 1e-4)) { f.set(Math.sin(p.yaw || 0), 0, Math.cos(p.yaw || 0)); l = 1; }
    f.x /= l; f.z /= l; f.y = 0;
    return f;
  }

  _ground(x, z, y) {
    let h = G.world.getHeight(x, z);
    const b = G.building;
    if (b && b.pieces && b.pieces.length && typeof b.getFloorHeight === 'function') {
      const f = b.getFloorHeight(x, z, y);
      if (f > h && f === f) h = f;
    }
    return h;
  }

  // ── items + aggregated notifications ──────────────────────────────────────────────────────
  // Puts items into the player's inventory (overflow into `spill`, e.g. the mount's saddle bags). Returns the count taken.
  _give(id, count, spill) {
    count = Math.floor(count);
    if (!(count > 0)) return 0;
    let left = G.inv.add(id, count);
    if (left > 0 && spill && typeof spill.add === 'function') left = spill.add(id, left);
    const took = count - left;
    if (took > 0) this._queueDrop(id, took);
    if (left > 0) {
      // v6 (§23.10): what fits neither the pack nor the spill lands in a loot bag at the player's feet
      const p = G.player, w = G.world;
      let bag = null;
      if (p && p.pos && w && typeof w.dropBag === 'function') {
        const bs = this._bagSlot;
        bs.id = id; bs.count = left;
        bag = w.dropBag(p.pos.x, p.pos.y, p.pos.z, this._bagList);
        bs.id = ''; bs.count = 0;
      }
      if (bag) { if (this._hint('full', 'Inventar voll – der Rest liegt im Beutebeutel zu deinen Füßen.', 'warn', 3)) CMB_sfx('error', 0.5); }
      else if (this._hint('full', 'Inventar voll', 'warn', 3)) CMB_sfx('error', 0.5);
    }
    return took;
  }

  _giveAll(drops, spill, now) {
    if (!drops) return;
    for (let i = 0; i < drops.length; i++) { const d = drops[i]; if (d) this._give(d.id, d.count, spill); }
    if (now && this._dropN > 0 && this._dropTimer > 0.12) this._dropTimer = 0.12;
  }

  _queueDrop(id, n) {
    const list = this._drops;
    for (let i = 0; i < this._dropN; i++) {
      if (list[i].id === id) { list[i].count += n; this._dropTimer = CMB_DROP_WINDOW; return; }
    }
    if (this._dropN >= list.length) list.push({ id: null, count: 0 });
    const e = list[this._dropN++];
    e.id = id; e.count = n;
    if (this._dropN === 1) this._dropAge = 0;
    this._dropTimer = CMB_DROP_WINDOW;
  }

  _flushDrops() {
    let text = '';
    for (let i = 0; i < this._dropN; i++) {
      const e = this._drops[i];
      if (e.count > 0) text += (text ? ', ' : '') + '+' + e.count + ' ' + itemName(e.id);
      e.count = 0;
    }
    this._dropN = 0; this._dropTimer = 0; this._dropAge = 0;
    if (text) CMB_notify(text, 'item');
  }

  // ── particle bursts ───────────────────────────────────────────────────────────────────────
  // Chips flying off a struck surface: (dx, dz) = unit direction back towards the attacker.
  _burstChips(x, y, z, dx, dz, n, pal, speed, size) {
    const pool = this._chips;
    if (!pool) return;
    const ground = G.world.getHeight(x, z);
    for (let i = 0; i < n; i++) {
      const k = 0.25 + Math.random() * 0.75, side = (Math.random() - 0.5) * 1.5;
      const vx = (dx * k - dz * side) * speed + (Math.random() - 0.5) * 0.8;
      const vz = (dz * k + dx * side) * speed + (Math.random() - 0.5) * 0.8;
      const vy = 1.0 + Math.random() * 2.6;
      pool.spawn(x + (Math.random() - 0.5) * 0.16, y + (Math.random() - 0.5) * 0.2, z + (Math.random() - 0.5) * 0.16,
        vx, vy, vz, size * (0.6 + Math.random() * 0.8), 0.7 + Math.random() * 0.6, pal[(Math.random() * pal.length) | 0], ground);
    }
  }

  _burstSparks(x, y, z, dx, dz, n, pal, speed) {
    const pool = this._sparks;
    if (!pool) return;
    for (let i = 0; i < n; i++) {
      const k = 0.2 + Math.random() * 0.8, side = (Math.random() - 0.5) * 1.8;
      pool.spawn(x, y, z, (dx * k - dz * side) * speed, (Math.random() * 1.1 - 0.15) * speed, (dz * k + dx * side) * speed,
        0.06 + Math.random() * 0.05, 0.22 + Math.random() * 0.3, pal[(Math.random() * pal.length) | 0], 0);
    }
  }

  _burstPuffs(x, y, z, n, pal, size, spread) {
    const pool = this._puffs;
    if (!pool) return;
    for (let i = 0; i < n; i++) {
      pool.spawn(x + (Math.random() - 0.5) * spread, y + (Math.random() - 0.5) * spread * 0.6, z + (Math.random() - 0.5) * spread,
        (Math.random() - 0.5) * 1.6, 0.3 + Math.random() * 0.9, (Math.random() - 0.5) * 1.6,
        size * (0.7 + Math.random() * 0.6), 0.4 + Math.random() * 0.3, pal[(Math.random() * pal.length) | 0], 0);
    }
  }

  // Blood-less hit feedback on a creature: dust puffs + a few tufts in its coat colour (purple shimmer for torpor).
  _burstHit(x, y, z, dx, dz, def, torpor, strength) {
    this._burstPuffs(x, y, z, 2 + (strength > 1 ? 1 : 0), torpor ? CMB_PAL_TORPOR : CMB_PAL_DUST, 0.2 + 0.08 * strength, 0.3);
    const pool = this._chips;
    if (pool) {
      const ground = G.world.getHeight(x, z);
      const col = def && def.color ? def.color : 0x6b4a2e;
      const n = 3 + Math.round(strength * 2);
      for (let i = 0; i < n; i++) {
        const side = (Math.random() - 0.5) * 2;
        pool.spawn(x, y, z, (-dx * 0.5 - dz * side) * 2.2, 1 + Math.random() * 2.4, (-dz * 0.5 + dx * side) * 2.2,
          0.035 + Math.random() * 0.04, 0.5 + Math.random() * 0.4, col, ground);
      }
    }
    if (torpor) this._burstSparks(x, y, z, -dx, -dz, 5, CMB_PAL_TORPOR, 2.2);
  }

  // Frost of a rune weapon biting into a body: ice-blue glints (unlit: they glow at night), a breath of cold mist and
  // a few ice splinters that tinkle to the ground. (dx, dz) = unit direction of the blow.
  _burstFrost(x, y, z, dx, dz, strength) {
    this._burstSparks(x, y, z, -dx, -dz, 8 + (strength > 1 ? 2 : 0), CMB_PAL_FROST, 2.8);
    this._burstPuffs(x, y, z, 2, CMB_PAL_RIME, 0.15, 0.3);
    this._burstChips(x, y, z, -dx, -dz, 3, CMB_PAL_RIME, 1.5, 0.04);
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // target selection
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // Best creature in an arc in front of (x, z): direction (fx, fz) must be unit length. Options:
  // { exclude: Creature, tamed: false (include tamed), unconscious: true (allow knocked-out ones; they need a tighter aim),
  //   aim: Vector3 (crosshair origin: a knocked-out animal is only struck when the flat crosshair ray passes through it,
  //   so chopping the tree next to a sleeping tame-to-be never hurts it) }
  nearestTarget(pos, fx, fz, range, halfArc = CMB_ARC_HALF, opts = null) {
    const cs = G.creatures;
    const list = cs && cs.list;
    if (!list || !pos) return null;
    const exclude = opts && opts.exclude ? opts.exclude : null;
    const withTamed = !!(opts && opts.tamed);
    const withKO = !opts || opts.unconscious !== false;
    const aim = opts && opts.aim ? opts.aim : null;
    const px = pos.x, py = pos.y, pz = pos.z;
    let best = null, bestScore = 1e9;
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if (!c || c === exclude || c.alive === false || c.state === 'dead' || !c.pos || !c.def) continue;
      if (c.tamed && !withTamed) continue;
      const ko = c.state === 'unconscious';
      if (ko && !withKO) continue;
      const r = CMB_rad(c);
      const dx = c.pos.x - px, dz = c.pos.z - pz;
      const d = Math.sqrt(dx * dx + dz * dz);
      const edge = d > r ? d - r : 0;
      if (edge > range) continue;
      const dy = c.pos.y - py;
      if (dy > 2.4 || dy < -(CMB_hgt(c, 1.5) + 1.6)) continue;
      const ang = CMB_offAngle(dx, dz, d, fx, fz, r);
      if (edge > 0.3 && ang > (ko ? Math.min(halfArc, 0.45) : halfArc)) continue;
      if (ko && aim) {
        const ax = c.pos.x - aim.x, az = c.pos.z - aim.z;
        let perp = ax * fz - az * fx; if (perp < 0) perp = -perp;
        if (ax * fx + az * fz <= 0 || perp > r + 0.25) continue;
      }
      const score = edge + ang * 1.5 + (ko ? 0.6 : 0);
      if (score >= bestScore) continue;
      // no blade bites through a wall, a palisade or a closed door (same rule as for the animals' attacks)
      if (pos === G.player.pos && typeof cs.structureBetween === 'function' && cs.structureBetween('player', c)) continue;
      bestScore = score; best = c;
    }
    return best;
  }

  // Best resource node in reach for this hand item; prefers what the crosshair points at and what the tool is made for.
  _pickNode(item, p, fx, fz) {
    const px = p.pos.x, py = p.pos.y, pz = p.pos.z, reach = item.range;
    const list = G.world.nodesNear(px, pz, reach + 2.4, this._nodeBuf);
    if (!list || !list.length) return null;
    const o = p.getAimOrigin(CMB_v2);
    const cox = o.x, coz = o.z;
    const tool = item.tool;
    let best = null, bestScore = 1e9;
    for (let i = 0; i < list.length; i++) {
      const n = list[i];
      if (!n || !n.alive || !n.pos) continue;
      const type = n.type;
      const r = n.radius > 0 ? n.radius : 0.3;
      const dx = n.pos.x - px, dz = n.pos.z - pz;
      const d = Math.sqrt(dx * dx + dz * dz);
      const edge = d > r ? d - r : 0;
      if (edge > reach) continue;
      const dy = n.pos.y - py;
      if (dy > 2.2 || dy < -2.6) continue;
      const ang = CMB_offAngle(dx, dz, d, fx, fz, r);
      if (edge > 0.35 && ang > CMB_NODE_ARC_HALF) continue;
      // does the crosshair ray (flat) pass through it?
      const ax = n.pos.x - cox, az = n.pos.z - coz;
      const along = ax * fx + az * fz;
      let perp = ax * fz - az * fx; if (perp < 0) perp = -perp;
      const aimed = along > 0 && perp < r + 0.3;
      let suited;
      if (CMB_isWoodNode(type)) suited = tool === 'axe' || (type === 'apple_tree' && n.fruit !== false);
      else if (CMB_isStoneNode(type)) suited = tool === 'pick' && CMB_pickTier(item) >= CMB_oreTier(type);   // v6: too weak a pick is not suited
      else suited = true;
      const score = edge + ang * 1.6 - (aimed ? 2.5 : 0) - (suited ? 0.9 : 0);
      if (score < bestScore) { bestScore = score; best = n; }
    }
    return best;
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // player attack
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // `quiet`: no "too exhausted" hint (a held button that keeps asking). After a `false`, `refusal` says why:
  // 'busy' (cooldown / swing in progress / cannot attack now), 'stamina' (comes back by itself) or 'ammo'.
  playerAttack(quiet = false) {
    const p = G.player;
    this.refusal = 'busy';
    if (!p || p.dead || p.boat || p.swimming || p.rolling) return false;
    // v6 (§23.10): from the saddle only the bow works (every other item → the mount attacks, 40-player)
    if (p.mount && this._weapon(p).tool !== 'bow') return false;
    if (this.cooldown > CMB_BUFFER) {
      if (this.cooldown <= CMB_QUEUE) { this._queued = true; this._queuedQuiet = quiet; this.refusal = ''; return true; }   // buffered click: fires when the cooldown ends
      return false;
    }
    if (this._pend) return false;
    this._queued = false;
    const item = this._weapon(p);
    if (item.tool === 'bow') {
      const ok = this._startBow(item, p, quiet);
      if (ok) this.refusal = '';
      return ok;
    }

    const cost = CMB_num(item.stamina, 0) * G.craft.staminaCostMult();
    if (!p.useStamina(cost)) {
      this.refusal = 'stamina';
      if (!quiet && this._hint('tired', 'Du bist zu erschöpft zum Zuschlagen', 'warn', 3)) CMB_sfx('error', 0.35);
      return false;
    }
    const anim = item.anim || (item.tool === 'axe' || item.tool === 'pick' ? 'chop' : (item.tool === 'spear' ? 'stab' : 'swing'));
    const dur = clamp(item.cooldown * 0.85, 0.32, 0.62);
    const frac = Models.actionImpact && Models.actionImpact[anim] > 0 ? Models.actionImpact[anim] : 0.42;
    if (p.model) p.model.play(anim, dur);
    CMB_sfx('swing', item === CMB_FIST ? 0.45 : 0.75, clamp(1.35 - CMB_num(item.weight, 1) * 0.13, 0.8, 1.3) * (0.95 + Math.random() * 0.1));
    this._pend = 1;
    this._pendT = dur * frac;
    this._pendItem = item;
    this.cooldownMax = Math.max(0.12, item.cooldown);
    this.cooldown = this.cooldownMax;
    this.refusal = '';
    return true;
  }

  // The blow lands: creature in the arc first (a knocked-out one only under the crosshair), otherwise the best node in reach.
  _resolveMelee() {
    const p = G.player, item = this._pendItem;
    if (!p || !item || p.dead || p.mount || p.boat) return;
    if (this._weapon(p) !== item) return;                       // switched the hotbar mid-swing → the blow is void
    const f = this._forward(p);
    const fx = f.x, fz = f.z;
    const opts = this._meleeOpts;
    opts.aim = p.getAimOrigin(CMB_v2);
    const c = this.nearestTarget(p.pos, fx, fz, item.range, CMB_ARC_HALF, opts);
    if (c) { this._strikeCreature(c, item, p, fx, fz); return; }
    const n = this._pickNode(item, p, fx, fz);
    if (n) this._strikeNode(n, item, p, fx, fz);
  }

  // Berserker rage and the like: factor on the player's melee damage against creatures (G.craft.meleeBuffMult, §19.8).
  // Tolerates a crafting system without buffs (isolated harness, older build) and nonsense values.
  _meleeBuff() {
    const cr = G.craft;
    const m = cr && typeof cr.meleeBuffMult === 'function' ? cr.meleeBuffMult() : 1;
    return m > 0 && m <= CMB_BUFF_MAX ? m : 1;
  }

  _strikeCreature(c, item, p, fx, fz) {
    const def = c.def, r = CMB_rad(c);
    let dx = c.pos.x - p.pos.x, dz = c.pos.z - p.pos.z;
    const d = Math.sqrt(dx * dx + dz * dz);
    if (d > 1e-4) { dx /= d; dz /= d; } else { dx = fx; dz = fz; }
    const bonus = CMB_num(G.craft.skillBonus('weapons'), 1);
    let dmg = CMB_num(item.dmg, 0) * CMB_num(p.attr && p.attr.melee, 1) * bonus * this._meleeBuff() * (0.94 + Math.random() * 0.12);
    // v6 (§23.10): upgrade level of the held weapon × gear (sets: melee, ruby: dmg); flat frost stays unscaled
    if (item !== CMB_FIST) dmg *= CMB_upMult(this._heldSlot(p));
    const gear = p.gear;
    if (gear) dmg *= Math.max(0, 1 + CMB_num(gear.melee, 0) + CMB_num(gear.dmg, 0));
    const crit = item !== CMB_FIST && Math.random() < CMB_CRIT_CHANCE;
    if (crit) dmg *= CMB_CRIT_MULT;
    // rune weapons: flat frost damage on top (not scaled by attribute, skill, buff or crit — the tooltip number is what bites)
    const frost = item.frost > 0 ? CMB_num(item.frost, 0) : 0;
    const total = dmg + frost;
    const torpor = item.torpor > 0 ? item.torpor * bonus : 0;
    const ko = c.state === 'unconscious';
    const ho = this._hOpts;
    ho.torpor = torpor; ho.source = 'player'; ho.knockback = CMB_num(item.knockback, 0); ho.dirX = dx; ho.dirZ = dz;
    const res = G.creatures.damage(c, total, ho);

    const hx = c.pos.x - dx * r * 0.7, hz = c.pos.z - dz * r * 0.7;
    const hy = c.pos.y + (ko ? r * 0.7 : CMB_hgt(c, 1.4) * 0.6);
    const strength = clamp(total / 25, 0.3, 2);
    CMB_sfx('hit', 0.9, clamp(1.2 - r * 0.22, 0.6, 1.15) * (0.94 + Math.random() * 0.12), hx, hy, hz);
    this._burstHit(hx, hy, hz, dx, dz, def, torpor > 0, strength);
    if (item.tool === 'torch') this._burstSparks(hx, hy, hz, -dx, -dz, 6, CMB_PAL_SPARK, 2.6);   // embers fly off the torch
    if (frost > 0) this._burstFrost(hx, hy, hz, dx, dz, strength);
    this._floatDamage(c, dmg, torpor, crit, res, frost);
    CMB_shake(0.1 + Math.min(0.22, total / 170) + (crit ? 0.1 : 0));
    const killed = !!(res && res.killed);
    G.craft.addSkillXP('weapons', 3 + total * 0.06 + (killed ? (def.xp || 0) * 0.2 : 0));
    this.lastHit = killed ? null : c;
    this.lastHitTime = this.time;
  }

  // Floating numbers above a creature, stacked upwards in 0.42 m slots: damage in warm white (crit: gold), frost of a
  // rune weapon in icy blue, torpor in purple (grey "Immun" for animals that shrug the drug off), knock-out on top.
  _floatDamage(c, dmg, torpor, crit, res, frost = 0) {
    const def = c.def;
    const x = c.pos.x + (Math.random() - 0.5) * 0.4, z = c.pos.z + (Math.random() - 0.5) * 0.4;
    const y = c.pos.y + (c.state === 'unconscious' ? CMB_rad(c) * 1.4 : CMB_hgt(c, 1.4)) + 0.25;
    let slot = 1;
    const shown = Math.round(dmg);
    if (shown >= 1) CMB_float(x, y, z, crit ? shown + '!' : String(shown), crit ? '#ffb648' : '#ffe6c4');
    if (frost > 0) CMB_float(x, y + 0.42 * slot++, z, '+' + Math.max(1, Math.round(frost)) + ' Frost', CMB_FROST_TEXT);
    if (torpor > 0) {
      const ty = y + 0.42 * slot++;
      // animals that cannot be tamed shrug the poison off — and so does every alpha beast, whatever its kind
      if (def.tameable === false) CMB_float(x, ty, z, 'Immun', CMB_IMMUNE_TEXT);
      else if (c.alpha) {
        CMB_float(x, ty, z, 'Immun', CMB_IMMUNE_TEXT);
        this._hint('alpha', 'Alpha-Bestien trotzen jedem Betäubungsgift', 'warn', 20);
      } else CMB_float(x, ty, z, '+' + Math.max(1, Math.round(torpor)) + ' Betäubung', '#c792ff');
    }
    if (res && res.knockedOut) CMB_float(x, y + 0.42 * (slot > 2 ? slot : 2), z, 'Bewusstlos!', '#c792ff');
  }

  _strikeNode(n, item, p, fx, fz) {
    const type = n.type;
    const wood = CMB_isWoodNode(type), stone = CMB_isStoneNode(type);
    let mult = 1;
    if (wood) mult = CMB_num(item.woodMult, 0) * CMB_num(G.craft.skillBonus('woodcutting'), 1);
    else if (stone) mult = CMB_num(item.stoneMult, 0) * CMB_num(G.craft.skillBonus('mining'), 1);
    const r = n.radius > 0 ? n.radius : 0.3;
    // direction from the node back to the player (chips fly this way)
    let ux = p.pos.x - n.pos.x, uz = p.pos.z - n.pos.z;
    const d = Math.sqrt(ux * ux + uz * uz);
    if (d > 1e-4) { ux /= d; uz /= d; } else { ux = -fx; uz = -fz; }
    const solid = wood || stone;
    // where the tool head lands: ~0.85 m in front of the player, but never deep inside / far off the node
    const hd = Math.min(d, clamp(d - 0.85, r * 0.95, r + 0.45));
    const hx = n.pos.x + ux * hd, hz = n.pos.z + uz * hd;
    const hy = solid ? n.pos.y + clamp(p.pos.y + 1.15 - n.pos.y, 0.3, stone ? Math.max(0.4, r * 1.1) : 2.0) : n.pos.y + (type.indexOf('pickup') === 0 ? 0.12 : 0.5);

    // Holzfällen also bites deeper: half of the yield bonus (+3 % per skill level) goes into the axe damage, so trees
    // fall faster. The world pays wood per hit point removed, so this changes the time per tree, not its yield.
    // Battle axes (woodMult below 1: war_axe, frostbite_axe) are forged for flesh, not for timber: their blade glances
    // off the grain, so the tree takes only woodMult of the weapon damage (and yields woodMult of the wood). Without
    // this a 36-dmg rune axe would fell faster than the iron wood axe (24 dmg).
    let dmg = CMB_num(item.dmg, 0);
    if (wood && item.tool === 'axe') {
      dmg *= 1 + 0.5 * (CMB_num(G.craft.skillBonus('woodcutting'), 1) - 1);
      if (item.woodMult > 0 && item.woodMult < 1) dmg *= item.woodMult;
    }
    // v6 (§23.6 / §23.10): pickaxe tiers — a vein of tier T needs a pick of tier ≥ T. Checked here as well, so a world
    // without tier support never yields ore to a too weak pick; the world's own refusal (res.tierLow) gives the same hint.
    const pickTier = CMB_pickTier(item);
    const ore = stone ? CMB_ore(type) : null;
    let tierLow = 0;
    let res = null;
    if (stone && item.tool === 'pick' && CMB_oreTier(type) > pickTier) tierLow = CMB_oreTier(type);
    else {
      res = G.world.damageNode(n, dmg, item.tool, mult > 0 ? mult : 1, pickTier > 0 ? pickTier : 1);
      if (res && !res.effective && res.tierLow > 0) tierLow = res.tierLow;
    }
    if (!res || !res.effective) {
      // wrong tool: dull thud, a little dust, and a hint once in a while
      CMB_sfx('hit', 0.3, 0.65, hx, hy, hz);
      this._burstPuffs(hx, hy, hz, 1, CMB_PAL_DUST, 0.14, 0.1);
      CMB_shake(0.05);
      if (tierLow > 0) {
        const names = typeof GEAR !== 'undefined' && GEAR && GEAR.PICK_NAMES ? GEAR.PICK_NAMES : null;
        const pick = (names && names[tierLow]) || 'stärkere Spitzhacke';
        const what = (ore && ore.name) || itemName(type);
        // the stone ringing off the pick: a few sparks, no chips
        this._burstSparks(hx, hy, hz, ux, uz, 3, CMB_PAL_SPARK, 2.6);
        if (this._hint('tier', 'Zu hart: ' + what + ' braucht mindestens eine ' + pick + '.', 'warn', 2)) CMB_sfx('error', 0.5);
      } else if (wood) this._hint('axe', 'Dafür brauchst du eine Axt', 'warn', 4);
      else if (stone) this._hint('pick', 'Dafür brauchst du eine Spitzhacke', 'warn', 4);
      return;
    }
    const destroyed = !!res.destroyed;
    const gathered = !solid || (type === 'apple_tree' && item.tool !== 'axe');   // picked by hand / shaken loose
    if (gathered) {
      CMB_sfx('pickup', 0.8, 0.95 + Math.random() * 0.12, hx, hy, hz);
      const pal = type === 'narco_bush' ? CMB_PAL_NARCO : (type === 'fiber_plant' ? CMB_PAL_FIBER :
        (type === 'pickup_stone' || type === 'pickup_flint' ? CMB_PAL_STONE : (type === 'pickup_branch' ? CMB_PAL_WOOD : CMB_PAL_LEAF)));
      this._burstChips(hx, type === 'apple_tree' ? n.pos.y + 2.2 : hy, hz, ux, uz, type.indexOf('pickup') === 0 ? 3 : 7, pal, 1.3, 0.07);
      G.craft.addXP(type.indexOf('pickup') === 0 ? 1 : 2);
    } else if (wood) {
      CMB_sfx(res.sound || 'chop', 1, 0.92 + Math.random() * 0.16, hx, hy, hz);
      this._burstChips(hx, hy, hz, ux, uz, destroyed ? 14 : 7, CMB_PAL_WOOD, 2.6, 0.065);
      if (destroyed) this._burstPuffs(hx, n.pos.y + 0.4, hz, 3, CMB_PAL_DUST, 0.35, 0.8);
      G.craft.addXP(destroyed ? 6 : 1);
      G.craft.addSkillXP('woodcutting', destroyed ? 8 : 2);
      CMB_shake(destroyed ? 0.2 : 0.09);
    } else {
      const iron = type === 'iron';
      const vein = !!(ore && ore.ore && !iron);                // v6: copper / tin / silver / rune veins
      const pal = vein ? (CMB_orePal(type) || CMB_PAL_IRON) : (iron ? CMB_PAL_IRON : CMB_PAL_STONE);
      CMB_sfx(res.sound || 'mine', 1, (iron || vein ? 0.86 : 0.96) + Math.random() * 0.14, hx, hy, hz);
      this._burstChips(hx, hy, hz, ux, uz, destroyed ? 14 : 6, pal, 2.8, 0.065);
      this._burstSparks(hx, hy, hz, ux, uz, iron || vein ? 10 : 6, CMB_PAL_SPARK, 4.2);
      if (destroyed) {
        CMB_sfx('mine', 0.9, 0.58, hx, hy, hz);                 // the boulder crumbles
        this._burstPuffs(hx, n.pos.y + 0.4, hz, 4, CMB_PAL_DUST, 0.4, 1.0);
      }
      if (vein && ore.xp && ore.skill) {
        // v6 (§23.6): XP per hit / destroy = xp[0] / xp[1], mining skill XP = skill[0] / skill[1]
        G.craft.addXP(CMB_num(destroyed ? ore.xp[1] : ore.xp[0], destroyed ? 6 : 1));
        G.craft.addSkillXP('mining', CMB_num(destroyed ? ore.skill[1] : ore.skill[0], destroyed ? 8 : 2));
      } else {
        G.craft.addXP(destroyed ? (iron ? 9 : 6) : (iron ? 2 : 1));
        G.craft.addSkillXP('mining', (destroyed ? 8 : 2) + (iron ? 1 : 0));
      }
      CMB_shake(destroyed ? 0.22 : 0.1);
      // v6 (§23.10): gems found by this hit — big float in the gem colour + sound; the item itself comes with res.drops
      const gems = res.gems;
      if (gems && gems.length) {
        for (let i = 0; i < gems.length; i++) {
          const g = gems[i];
          if (typeof g !== 'string' || !ITEMS[g]) continue;
          const gd = typeof GEAR !== 'undefined' && GEAR && GEAR.GEMS ? GEAR.GEMS[g] : null;
          const txt = CMB_GEM_TEXT[g] || (itemName(g) + ' gefunden!');
          CMB_float(n.pos.x + (Math.random() - 0.5) * 0.3, hy + 0.9 + 0.42 * i, n.pos.z + (Math.random() - 0.5) * 0.3, txt,
            (gd && gd.color) || ITEMS[g].color || '#ffffff');
          if (i === 0) CMB_sfx('gem', 0.9, 1, hx, hy, hz);
          this._burstSparks(hx, hy + 0.2, hz, ux, uz, 6, CMB_PAL_SPARK, 2.4);
          // a world that reports the gem only in res.gems (not in drops) → hand it over here
          if (!this._inDrops(res.drops, g)) this._give(g, 1, null);
        }
      }
    }
    this._giveAll(res.drops, null, destroyed);
  }

  // Is `id` among the drop records? (no allocation)
  _inDrops(drops, id) {
    if (!drops) return false;
    for (let i = 0; i < drops.length; i++) { const d = drops[i]; if (d && d.id === id && d.count > 0) return true; }
    return false;
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // bow
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  _startBow(item, p, quiet) {
    const inv = G.inv;
    let ammo = p.ammoType === 'tranq_arrow' ? 'tranq_arrow' : 'arrow';
    if (inv.count(ammo) <= 0) {
      const other = ammo === 'arrow' ? 'tranq_arrow' : 'arrow';
      if (inv.count(other) <= 0) {
        this.refusal = 'ammo';
        if (this._hint('noammo', 'Keine Pfeile im Köcher', 'warn', 2.5)) CMB_sfx('error', 0.5);
        return false;
      }
      this._hint('swap', ammo === 'arrow' ? 'Keine Pfeile mehr – Betäubungspfeile eingelegt' : 'Keine Betäubungspfeile mehr – Pfeile eingelegt', 'warn', 1);
      ammo = other;
      p.ammoType = other;
      G.events.emit('hotbarChanged', p.hotbarIndex);
    }
    const cost = CMB_num(item.stamina, 0) * G.craft.staminaCostMult();
    if (!p.useStamina(cost)) {
      this.refusal = 'stamina';
      if (!quiet && this._hint('tired', 'Du bist zu erschöpft, um den Bogen zu spannen', 'warn', 3)) CMB_sfx('error', 0.35);
      return false;
    }
    const frac = Models.actionImpact && Models.actionImpact.shoot > 0 ? Models.actionImpact.shoot : 0.58;
    if (p.model) p.model.play('shoot', CMB_BOW_DRAW);
    this._pend = 2;
    this._pendT = CMB_BOW_DRAW * frac;
    this._pendItem = item;
    this._pendAmmo = ammo;
    this.drawing = true;
    this.cooldownMax = Math.max(CMB_BOW_DRAW * frac + 0.1, CMB_num(item.cooldown, 0.9));
    this.cooldown = this.cooldownMax;
    return true;
  }

  // The string is loosed: take the arrow out of the quiver and send it to where the crosshair points.
  _releaseBow() {
    const p = G.player, item = this._pendItem;
    if (!p || !item || p.dead || p.boat || p.swimming) return;
    if (this._weapon(p) !== item) return;
    let ammo = this._pendAmmo;
    if (!G.inv.remove(ammo, 1)) {
      ammo = ammo === 'arrow' ? 'tranq_arrow' : 'arrow';
      if (!G.inv.remove(ammo, 1)) return;
    }
    const def = ITEMS[ammo];
    const bonus = CMB_num(G.craft.skillBonus('weapons'), 1);
    const speed = CMB_num(item.projectileSpeed, 45);
    // v6 (§23.10): upgrade level of the held bow and the gear's weapon damage (ruby in the bow)
    const gear = p.gear;
    const gearDmg = gear ? CMB_num(gear.dmg, 0) : 0;
    const gearMult = Math.max(0, 1 + gearDmg) * CMB_upMult(this._heldSlot(p));

    // arrow leaves at chest height, slightly to the right (bow hand side) and in front of the archer
    const f = this._forward(p);
    const fx = f.x, fz = f.z;
    const origin = p.mount
      ? CMB_v2.set(p.pos.x + fx * 0.45 - fz * 0.18, p.pos.y + 1.0, p.pos.z + fz * 0.45 + fx * 0.18)     // v6: from the saddle
      : CMB_v2.set(p.pos.x + fx * 0.55 - fz * 0.18, p.pos.y + 1.42, p.pos.z + fz * 0.55 + fx * 0.18);
    const aim = this._aimPoint(p, CMB_v3);
    const dir = CMB_v1.copy(aim).sub(origin);
    const dist = dir.length();
    const ad = p.getAimDir(CMB_v4);
    if (dist > 1.5 && dir.dot(ad) > dist * 0.25) {
      // ballistic compensation: the arrow is zeroed on the aimed point (fixed launch speed → iterate the flight time)
      const tx = dir.x, ty = dir.y, tz = dir.z;
      let t = dist / speed;
      for (let k = 0; k < 3; k++) {
        const vy = ty / t + 0.5 * CMB_ARROW_GRAVITY * t;
        const v = Math.sqrt((tx * tx + tz * tz) / (t * t) + vy * vy);
        t *= v / speed;
      }
      dir.set(tx / t, ty / t + 0.5 * CMB_ARROW_GRAVITY * t, tz / t);
    } else if (ad.lengthSq() > 1e-6) dir.copy(ad);
    else dir.set(fx, 0, fz);

    this.spawnArrow(origin, dir, {
      tranq: ammo === 'tranq_arrow', dmg: (CMB_num(def.dmg, 0) + CMB_num(item.dmg, 0)) * bonus * gearMult,
      torpor: CMB_num(def.torpor, 0) * bonus, speed, source: 'player', recover: true
    });
    CMB_sfx('bow', 0.9, 0.96 + Math.random() * 0.1);
    CMB_shake(0.04);
  }

  // Point the crosshair ray hits first (creature, terrain or sea), at most CMB_ARROW_ZERO metres out.
  _aimPoint(p, out) {
    const o = p.getAimOrigin(out);
    const ox = o.x, oy = o.y, oz = o.z;
    const d = p.getAimDir(CMB_v4);
    let dx = d.x, dy = d.y, dz = d.z;
    const dl = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (!(dl > 1e-5)) { dx = Math.sin(p.yaw || 0); dy = 0; dz = Math.cos(p.yaw || 0); } else { dx /= dl; dy /= dl; dz /= dl; }
    // start searching just beyond the archer (the camera sits behind him)
    let s0 = (p.pos.x - ox) * dx + (p.pos.y + 1.4 - oy) * dy + (p.pos.z - oz) * dz;
    s0 = (s0 > 0 ? s0 : 0) + 0.8;
    let best = s0 + CMB_ARROW_ZERO;
    const list = G.creatures && G.creatures.list;
    if (list) {
      for (let i = 0; i < list.length; i++) {
        const c = list[i];
        if (!c || c.alive === false || c.state === 'dead' || c.tamed || c === p.mount || !c.pos || !c.def) continue;
        const r = this._bodyRadius(c);
        const mx = c.pos.x - ox, my = c.pos.y + this._bodyCenter(c) - oy, mz = c.pos.z - oz;
        const tc = mx * dx + my * dy + mz * dz;
        if (tc < s0 || tc - r > best) continue;
        const perp2 = mx * mx + my * my + mz * mz - tc * tc;
        if (perp2 > r * r) continue;
        const s = Math.max(s0, tc - Math.sqrt(r * r - perp2) * 0.5);   // aim a little inside the body
        if (s < best) best = s;
      }
    }
    const w = G.world;
    let prev = s0;
    for (let s = s0; s <= best; s += 1.5) {
      // trunks and boulders the crosshair rests on (third-person parallax: the arrow must converge on them, not behind them)
      if (s > s0) {
        const step = s - prev, qx = ox + dx * prev, qy = oy + dy * prev, qz = oz + dz * prev;
        const near = w.nodesNear(qx + dx * step * 0.5, qz + dz * step * 0.5, 2.4, this._nodeBuf);
        for (let i = 0; near && i < near.length; i++) {
          const n = near[i];
          if (!n || !n.alive || !n.pos) continue;
          const type = n.type;
          let t = -1;
          if (CMB_isStoneNode(type)) {
            t = CMB_segSphere(qx, qy, qz, dx * step, dy * step, dz * step, n.pos.x, n.pos.y + n.radius * 0.35, n.pos.z, n.radius * 0.95);
          } else if (type === 'tree' || type === 'apple_tree') {
            t = CMB_segCircle(qx, qz, dx * step, dz * step, n.pos.x, n.pos.z, n.radius * 0.8);
            if (t >= 0) { const y = qy + dy * step * t - n.pos.y; if (y < -0.5 || y > (type === 'tree' ? 7.5 : 2.6)) t = -1; }
          }
          if (t >= 0 && prev + step * t < best) best = prev + step * t;
        }
        if (best < s) {
          const hb = w.getHeight(ox + dx * best, oz + dz * best);
          if (oy + dy * best >= (hb > WATER_LEVEL ? hb : WATER_LEVEL)) break;   // the node is hit before the ground
        }
      }
      const h = w.getHeight(ox + dx * s, oz + dz * s);
      if (oy + dy * s < (h > WATER_LEVEL ? h : WATER_LEVEL)) {
        let a = prev, b = s;
        for (let k = 0; k < 5; k++) {
          const m = (a + b) * 0.5, hm = w.getHeight(ox + dx * m, oz + dz * m);
          if (oy + dy * m < (hm > WATER_LEVEL ? hm : WATER_LEVEL)) b = m; else a = m;
        }
        best = b;
        break;
      }
      prev = s;
    }
    // houses, palisade and ships of the village: the arrow converges on the wall the crosshair rests on
    if (typeof w.raycastStatic === 'function' && best > s0) {
      const t = w.raycastStatic(ox + dx * s0, oy + dy * s0, oz + dz * s0, dx, dy, dz, best - s0);
      if (t >= 0 && s0 + t < best) best = s0 + t;
    }
    return out.set(ox + dx * best, oy + dy * best, oz + dz * best);
  }

  // Bounding sphere used for projectile hits (generous: arrows are hard enough to land).
  _bodyRadius(c) {
    const r = CMB_rad(c);
    if (c.state === 'unconscious') return r * 1.05;
    return Math.max(r * 1.05, CMB_hgt(c, 1.4) * 0.5);
  }

  _bodyCenter(c) {
    if (c.state === 'unconscious') return CMB_rad(c) * 0.7;
    return CMB_hgt(c, 1.4) * 0.55;
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // arrows
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // Launches a pooled arrow. `dir` need not be normalised. Options: { tranq, dmg, torpor, speed = 45, source = 'player',
  // recover = true (normal arrows may be picked up again) }. Returns the projectile record (or null before init()).
  spawnArrow(origin, dir, opts = null) {
    if (!this._ready || !origin || !dir) return null;
    const o = opts || {};
    const tranq = !!o.tranq;
    let dx = dir.x, dy = dir.y, dz = dir.z;
    const l = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (!(l > 1e-6) || !(origin.x === origin.x) || !(origin.y === origin.y) || !(origin.z === origin.z)) return null;
    dx /= l; dy /= l; dz /= l;
    const base = ITEMS[tranq ? 'tranq_arrow' : 'arrow'];
    const speed = clamp(CMB_num(o.speed, 45), 5, 120);
    const a = this._allocArrow(tranq);
    a.active = true; a.stuck = false;
    a.pos.set(origin.x, origin.y, origin.z);
    a.vel.set(dx * speed, dy * speed, dz * speed);
    a.dmg = Math.max(0, CMB_num(o.dmg, base ? base.dmg : 0));
    a.torpor = Math.max(0, CMB_num(o.torpor, base ? base.torpor : 0));
    a.life = CMB_ARROW_LIFE; a.age = 0; a.stuckT = 0; a.stuckAge = 0;
    a.source = o.source === undefined ? 'player' : o.source;
    a.canRecover = !tranq && o.recover !== false && a.source === 'player';
    a.recover = false;
    a.creature = null; a.node = null;
    a.mesh.scale.set(1, 1, 1);
    a.mesh.quaternion.setFromUnitVectors(CMB_Z, CMB_v4.set(dx, dy, dz));
    a.mesh.visible = true;
    return a;
  }

  _allocArrow(tranq) {
    const arr = this.arrows;
    let lost = null, lostT = 1e9, stuck = null, stuckT = 1e9, old = null, oldAge = -1;
    for (let i = 0; i < arr.length; i++) {
      const a = arr[i];
      if (a.tranq !== tranq) continue;
      if (!a.active) return a;
      if (a.stuck) {
        if (!a.recover) { if (a.stuckT < lostT) { lostT = a.stuckT; lost = a; } }
        else if (a.stuckT < stuckT) { stuckT = a.stuckT; stuck = a; }
      } else if (a.age > oldAge) { oldAge = a.age; old = a; }
    }
    // pool exhausted: recycle a broken stuck arrow, then the oldest stuck one, then the oldest in flight
    const a = lost || stuck || old;
    this._freeArrow(a);
    return a;
  }

  _freeArrow(a) {
    a.active = false; a.stuck = false; a.creature = null; a.node = null; a.recover = false;
    a.mesh.visible = false;
  }

  _recoverArrow(a) {
    if (this._give('arrow', 1, null) > 0) CMB_sfx('pickup', 0.5, 1.25);
    this._freeArrow(a);
  }

  _updateArrows(dt) {
    const arr = this.arrows;
    for (let i = 0; i < arr.length; i++) {
      const a = arr[i];
      if (!a.active) continue;
      if (a.stuck) this._updateStuck(a, dt); else this._flyArrow(a, dt);
    }
  }

  _updateStuck(a, dt) {
    a.stuckT -= dt;
    a.stuckAge += dt;
    const c = a.creature;
    if (c) {
      if (c.alive === false || c.state === 'dead' || c.state === 'unconscious') {
        // pulled out of the carcass together with the loot / falls out when the animal drops
        if (a.recover) this._recoverArrow(a); else this._freeArrow(a);
        return;
      }
      const dyaw = (c.yaw || 0) - a.yaw0, cs = Math.cos(dyaw), sn = Math.sin(dyaw);
      a.pos.set(c.pos.x + a.offX * cs + a.offZ * sn, c.pos.y + a.offY, c.pos.z - a.offX * sn + a.offZ * cs);
      a.mesh.quaternion.copy(CMB_q2.setFromAxisAngle(CMB_Y, dyaw)).multiply(a.q0);
    } else {
      if (a.node && !a.node.alive) {                            // the tree it stuck in was felled
        if (a.recover) this._recoverArrow(a); else this._freeArrow(a);
        return;
      }
      if (a.recover && a.stuckAge > 0.6) {
        const p = G.player;
        if (p && !p.dead && p.pos) {
          const dx = p.pos.x - a.pos.x, dz = p.pos.z - a.pos.z, dy = a.pos.y - p.pos.y;
          if (dx * dx + dz * dz < 2.9 && dy > -1.5 && dy < 3.2) { this._recoverArrow(a); return; }
        }
      }
    }
    if (a.stuckT <= 0) { this._freeArrow(a); return; }
    if (a.stuckT < 0.35) { const s = Math.max(0.02, a.stuckT / 0.35); a.mesh.scale.set(s, s, s); }
  }

  _flyArrow(a, dt) {
    a.life -= dt; a.age += dt;
    const pos = a.pos, vel = a.vel, w = G.world;
    const ox = pos.x, oy = pos.y, oz = pos.z;
    vel.y -= CMB_ARROW_GRAVITY * dt;
    const sx = vel.x * dt, sy = vel.y * dt, sz = vel.z * dt;
    const ex = ox + sx, ey = oy + sy, ez = oz + sz;
    const lim = WORLD_SIZE * 0.5 + 60;
    if (a.life <= 0 || !(ex === ex) || !(ey === ey) || !(ez === ez) || ey < -40 || ex > lim || ex < -lim || ez > lim || ez < -lim) {
      this._freeArrow(a);
      return;
    }
    const segXZ = Math.sqrt(sx * sx + sz * sz);
    let tHit = 2, kind = 0, hitC = null, hitN = null;

    // 1) creatures (the archer's own animals are never hit)
    const list = G.creatures && G.creatures.list;
    if (list) {
      const p = G.player, mine = a.source === 'player';
      const mount = p ? p.mount : null;
      for (let i = 0; i < list.length; i++) {
        const c = list[i];
        if (!c || c === a.source || c === mount || c.alive === false || c.state === 'dead' || !c.pos || !c.def) continue;
        if (mine && c.tamed) continue;
        const r = this._bodyRadius(c);
        const qx = c.pos.x - ox, qz = c.pos.z - oz, reach = r + segXZ + 0.5;
        if (qx * qx + qz * qz > reach * reach) continue;
        const t = CMB_segSphere(ox, oy, oz, sx, sy, sz, c.pos.x, c.pos.y + this._bodyCenter(c), c.pos.z, r);
        if (t >= 0 && t < tHit) { tHit = t; kind = 1; hitC = c; }
      }
    }

    // 2) solid resource nodes (trunks, boulders)
    const nodes = w.nodesNear(ox + sx * 0.5, oz + sz * 0.5, segXZ * 0.5 + 2.6, this._nodeBuf);
    if (nodes) {
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        if (!n || !n.alive || !n.pos) continue;
        const type = n.type;
        let t = -1;
        if (CMB_isStoneNode(type)) {
          t = CMB_segSphere(ox, oy, oz, sx, sy, sz, n.pos.x, n.pos.y + n.radius * 0.35, n.pos.z, n.radius * 0.95);
        } else if (type === 'tree' || type === 'apple_tree') {
          t = CMB_segCircle(ox, oz, sx, sz, n.pos.x, n.pos.z, n.radius * 0.8);
          if (t >= 0) {
            const y = oy + sy * t - n.pos.y;
            if (y < -0.5 || y > (type === 'tree' ? 7.5 : 2.6)) t = -1;
          }
        }
        if (t >= 0 && t < tHit) { tHit = t; kind = 2; hitN = n; }
      }
    }

    // 3) the sea
    if (ey < WATER_LEVEL && oy >= WATER_LEVEL && w.getHeight(ex, ez) < WATER_LEVEL - 0.1) {
      const t = (oy - WATER_LEVEL) / (oy - ey);
      if (t < tHit) { tHit = t; kind = 4; }
    }

    // 4) ground / foundation decks
    if (ey <= this._ground(ex, ez, ey + 0.5)) {
      let lo = 0, hi = 1;
      if (oy <= this._ground(ox, oz, oy + 0.5)) hi = 0;
      else {
        for (let k = 0; k < 4; k++) {
          const m = (lo + hi) * 0.5, my = oy + sy * m;
          if (my <= this._ground(ox + sx * m, oz + sz * m, my + 0.5)) hi = m; else lo = m;
        }
      }
      if (hi < tHit) { tHit = hi; kind = 3; }
    }

    // 5) walls, palisades, closed doors, roofs, furniture: the whole step is tested as a segment, so a fast arrow
    //    cannot skip a 0.24 m wall between two frames
    //    The village's houses, palisade and ship hulls (G.world.raycastStatic, §19.6) stop it by the same rule.
    const b = G.building;
    const hasPieces = !!(b && b.pieces && b.pieces.length && typeof b.raycast === 'function');
    const hasStatic = typeof w.raycastStatic === 'function';
    if (hasPieces || hasStatic) {
      const segLen = Math.sqrt(sx * sx + sy * sy + sz * sz);
      if (segLen > 1e-6) {
        const ux = sx / segLen, uy = sy / segLen, uz = sz / segLen;
        if (hasPieces) {
          const t = b.raycast(ox, oy, oz, ux, uy, uz, segLen, 0.03, 0) / segLen;
          if (t < tHit) { tHit = t; kind = 5; }
        }
        if (hasStatic) {
          const t = w.raycastStatic(ox, oy, oz, ux, uy, uz, segLen) / segLen;
          if (t >= 0 && t < tHit) { tHit = t; kind = 5; }
        }
      }
    }

    if (kind === 0) {
      pos.set(ex, ey, ez);
      const sp = Math.sqrt(vel.x * vel.x + vel.y * vel.y + vel.z * vel.z);
      if (sp > 1e-4) a.mesh.quaternion.setFromUnitVectors(CMB_Z, CMB_v4.set(vel.x / sp, vel.y / sp, vel.z / sp));
      return;
    }

    // ── impact ──────────────────────────────────────────────────────────────────────────────
    const hx = ox + sx * tHit, hy = oy + sy * tHit, hz = oz + sz * tHit;
    const sp = Math.sqrt(vel.x * vel.x + vel.y * vel.y + vel.z * vel.z) || 1;
    const dx = vel.x / sp, dy = vel.y / sp, dz = vel.z / sp;
    a.mesh.quaternion.setFromUnitVectors(CMB_Z, CMB_v4.set(dx, dy, dz));
    let fl = Math.sqrt(dx * dx + dz * dz), bx = 0, bz = 0;        // flat direction back along the flight path
    if (fl > 1e-4) { bx = -dx / fl; bz = -dz / fl; } else { fl = 0; bx = 0; bz = 1; }

    if (kind === 1) { this._arrowHitCreature(a, hitC, hx, hy, hz, dx, dy, dz); return; }
    if (kind === 4) {
      CMB_sfx('splash', 0.45, 1.5, hx, WATER_LEVEL, hz);
      this._burstPuffs(hx, WATER_LEVEL + 0.1, hz, 3, CMB_PAL_SPRAY, 0.16, 0.25);
      this._freeArrow(a);
      return;
    }
    // sticks: shaft centre a bit behind the point of impact (the tip is 0.41 m ahead of the origin)
    pos.set(hx - dx * 0.29, hy - dy * 0.29, hz - dz * 0.29);
    a.stuck = true;
    a.creature = null;
    a.node = null;
    a.recover = a.canRecover && Math.random() < CMB_RECOVER_MISS;
    if (kind === 2) {
      const stone = CMB_isStoneNode(hitN.type);
      CMB_sfx('arrowHit', 0.8, stone ? 1.3 : 0.95 + Math.random() * 0.1, hx, hy, hz);
      if (stone) {                                              // shatters on rock
        this._burstSparks(hx, hy, hz, bx, bz, 4, CMB_PAL_SPARK, 3.5);
        this._burstChips(hx, hy, hz, bx, bz, 4, CMB_PAL_WOOD, 2.2, 0.05);
        this._freeArrow(a);
        return;
      }
      a.node = hitN;
      this._burstChips(hx, hy, hz, bx, bz, 4, CMB_PAL_WOOD, 1.8, 0.05);
    } else if (kind === 5) {
      CMB_sfx('arrowHit', 0.8, 0.9 + Math.random() * 0.1, hx, hy, hz);
      this._burstChips(hx, hy, hz, bx, bz, 4, CMB_PAL_WOOD, 1.8, 0.05);
    } else {
      CMB_sfx('arrowHit', 0.5, 0.75 + Math.random() * 0.1, hx, hy, hz);
      this._burstPuffs(hx, hy + 0.08, hz, 2, CMB_PAL_DUST, 0.16, 0.15);
      this._burstChips(hx, hy + 0.05, hz, bx, bz, 3, CMB_PAL_DIRT, 1.6, 0.05);
    }
    a.stuckT = a.recover ? 40 : (a.tranq ? 5 : 3);
  }

  _arrowHitCreature(a, c, hx, hy, hz, dx, dy, dz) {
    const def = c.def, mine = a.source === 'player';
    const dmg = a.dmg * (0.95 + Math.random() * 0.1), torpor = a.torpor;
    let fl = Math.sqrt(dx * dx + dz * dz), kx = 0, kz = 0;
    if (fl > 1e-4) { kx = dx / fl; kz = dz / fl; }
    const yaw0 = c.yaw || 0;
    const res = G.creatures.damage(c, dmg, { torpor, source: a.source, knockback: a.tranq ? 0.3 : 1.2, dirX: kx, dirZ: kz });
    const killed = !!(res && res.killed), down = killed || !!(res && res.knockedOut) || c.alive === false || c.state === 'dead' || c.state === 'unconscious';

    CMB_sfx('arrowHit', 0.95, 1.05 + Math.random() * 0.12, hx, hy, hz);
    this._burstHit(hx, hy, hz, kx, kz, def, torpor > 0, clamp(dmg / 25, 0.3, 1.6));
    this._floatDamage(c, dmg, torpor, false, res);
    if (mine) {
      G.craft.addSkillXP('weapons', 4 + dmg * 0.06 + (killed ? (def.xp || 0) * 0.2 : 0));
      CMB_shake(0.05);
      this.lastHit = killed ? null : c;
      this.lastHitTime = this.time;
    }
    const recover = a.canRecover && Math.random() < CMB_RECOVER_HIT;
    if (down) {
      a.recover = recover;
      if (recover) this._recoverArrow(a); else this._freeArrow(a);
      return;
    }
    // stays in the animal and moves with it
    const depth = Math.min(0.45, this._bodyRadius(c) * 0.4);
    const ax = hx + dx * depth - dx * 0.29, ay = hy + dy * depth - dy * 0.29, az = hz + dz * depth - dz * 0.29;
    a.pos.set(ax, ay, az);
    a.stuck = true;
    a.creature = c;
    a.node = null;
    a.recover = recover;
    a.offX = ax - c.pos.x; a.offY = ay - c.pos.y; a.offZ = az - c.pos.z;
    a.yaw0 = yaw0;
    a.q0.copy(a.mesh.quaternion);
    a.stuckT = recover ? 14 : 5;
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // mount attack
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  mountAttack(mount, quiet = false) {
    this.refusal = 'busy';
    if (!mount || mount.alive === false || mount.state === 'dead' || mount.state === 'unconscious' || !mount.pos) return false;
    if (this.mountCooldown > CMB_BUFFER) {
      // asked again late in the cooldown (held button / impatient click) → strike as soon as it is over
      if (this._mCdMax - this.mountCooldown >= CMB_MOUNT_QUEUE_AFTER) { this._mQueue = mount; this._queuedQuiet = quiet; this.refusal = ''; return true; }
      return false;
    }
    if (this._mPend) return false;
    this._mQueue = null;
    const def = mount.def || CREATURE_DEFS[mount.species];
    if (!def) return false;
    const cfg = CMB_MOUNT[mount.species || def.id] || CMB_MOUNT_DEFAULT;
    const st = CMB_num(mount.stamina, cfg.stamina);
    if (st < cfg.stamina) {
      this.refusal = 'stamina';
      if (!quiet && this._hint('mtired', (mount.name || def.name) + ' ist zu erschöpft', 'warn', 3)) CMB_sfx('error', 0.35);
      return false;
    }
    if (typeof mount.stamina === 'number') mount.stamina = st - cfg.stamina;
    const dur = cfg.dur > 0 ? cfg.dur : clamp(CMB_num(def.attackCooldown, 1.2) * 0.5, 0.5, 1.1);
    if (mount.model && typeof mount.model.play === 'function') mount.model.play('attack', dur);
    CMB_sfx('swing', 0.7, cfg.pitch * (0.95 + Math.random() * 0.1), mount.pos.x, mount.pos.y + 1, mount.pos.z);
    if (cfg.voice && this.time - this._voiceT > 4 && Math.random() < cfg.voiceP) {
      this._voiceT = this.time;
      const roar = cfg.voice === 'growl' && Math.random() < 0.3;
      CMB_sfx(roar ? 'bearRoar' : cfg.voice, roar ? 0.7 : 0.6, 0.95 + Math.random() * 0.1, mount.pos.x, mount.pos.y + 1, mount.pos.z);
    }
    this._mPend = true;
    this._mPendT = dur * cfg.impact;
    this._mMount = mount;
    this._mCfg = cfg;
    this.mountCooldown = cfg.cooldown;
    this._mCdMax = cfg.cooldown;
    this.refusal = '';
    return true;
  }

  _resolveMount() {
    const m = this._mMount, cfg = this._mCfg;
    if (!m || !cfg || m.alive === false || m.state === 'dead' || m.state === 'unconscious' || !m.pos) return;
    const def = m.def || CREATURE_DEFS[m.species];
    if (!def) return;
    const yaw = m.yaw || 0, fx = Math.sin(yaw), fz = Math.cos(yaw);
    const mx = m.pos.x, my = m.pos.y, mz = m.pos.z;
    const mr = m.rad > 0 ? m.rad : (def.radius > 0 ? def.radius : 0.7);     // v4: a Schatten-Fenrir is 1.35× larger
    const range = mr + cfg.reach;
    const base = CMB_num(typeof m.dmgValue === 'function' ? m.dmgValue() : def.dmg, def.dmg || 10) * cfg.dmgMult;
    let hits = 0;

    // ── creatures in the arc (wild, conscious) ───────────────────────────────────────────────
    const list = G.creatures && G.creatures.list;
    const buf = this._hitBuf, score = this._scoreBuf;
    buf.length = 0;
    if (list) {
      for (let i = 0; i < list.length && buf.length < score.length; i++) {
        const c = list[i];
        if (!c || c === m || c.tamed || c.alive === false || c.state === 'dead' || c.state === 'unconscious' || !c.pos || !c.def) continue;
        const r = CMB_rad(c);
        const dx = c.pos.x - mx, dz = c.pos.z - mz;
        const d = Math.sqrt(dx * dx + dz * dz);
        const edge = d > r ? d - r : 0;
        if (edge > range) continue;
        const dy = c.pos.y - my;
        if (dy > (def.height || 2) + 1 || dy < -(CMB_hgt(c, 1.5) + 2)) continue;
        const ang = CMB_offAngle(dx, dz, d, fx, fz, r);
        if (ang > cfg.arc && edge > mr + 0.2) continue;
        if (typeof G.creatures.structureBetween === 'function' && G.creatures.structureBetween(m, c)) continue;   // not through walls
        score[buf.length] = edge + ang * 1.5;
        buf.push(c);
      }
    }
    for (let k = 0; k < cfg.maxHits && buf.length > 0; k++) {
      let bi = -1, bs = 1e9;
      for (let i = 0; i < buf.length; i++) if (buf[i] && score[i] < bs) { bs = score[i]; bi = i; }
      if (bi < 0) break;
      const c = buf[bi];
      buf[bi] = null;
      let dx = c.pos.x - mx, dz = c.pos.z - mz;
      const d = Math.sqrt(dx * dx + dz * dz);
      if (d > 1e-4) { dx /= d; dz /= d; } else { dx = fx; dz = fz; }
      const dmg = base * (0.92 + Math.random() * 0.16);
      const r = CMB_rad(c);
      const hx = c.pos.x - dx * r * 0.7, hy = c.pos.y + CMB_hgt(c, 1.4) * 0.55, hz = c.pos.z - dz * r * 0.7;
      let res;
      if (m.elem) {
        // v4: elemental mounts strike through elementalStrike (shadow crits, frost slows); it shows its own crit number
        const o = this._mOpts;
        o.torpor = 0; o.source = m; o.knockback = cfg.knock; o.dirX = dx; o.dirZ = dz; o.float = false;
        res = this.elementalStrike(m, c, dmg, o);
      } else {
        const o = this._mdOpts;
        o.torpor = 0; o.source = m; o.knockback = cfg.knock; o.dirX = dx; o.dirZ = dz;
        res = G.creatures.damage(c, dmg, o);
      }
      CMB_sfx('hit', 1, clamp(1.05 - mr * 0.2, 0.55, 1) * (0.94 + Math.random() * 0.12), hx, hy, hz);
      this._burstHit(hx, hy, hz, dx, dz, c.def, false, clamp(dmg / 25, 0.5, 2));
      this._floatDamage(c, res && res.crit ? 0 : dmg, 0, false, res);
      hits++;
    }
    buf.length = 0;
    if (hits > 0) G.craft.addSkillXP('beastmaster', 2 * hits);

    // ── nodes: paws and tusks tear through wood and brush ────────────────────────────────────
    let felled = 0, struck = 0;
    if (cfg.maxNodes > 0) {
      const ym = cfg.yieldMult * CMB_num(G.craft.skillBonus('beastmaster'), 1);
      const nodes = G.world.nodesNear(mx, mz, range + 1.5, this._nodeBuf);
      for (let i = 0; nodes && i < nodes.length && struck < cfg.maxNodes; i++) {
        const n = nodes[i];
        if (!n || !n.alive || !n.pos) continue;
        const type = n.type;
        const wood = CMB_isWoodNode(type);
        if (!wood && type !== 'bush' && type !== 'narco_bush' && type !== 'fiber_plant' && !(cfg.branches && type === 'pickup_branch')) continue;
        const r = n.radius > 0 ? n.radius : 0.3;
        const dx = n.pos.x - mx, dz = n.pos.z - mz;
        const d = Math.sqrt(dx * dx + dz * dz);
        const edge = d > r ? d - r : 0;
        if (edge > range) continue;
        const dy = n.pos.y - my;
        if (dy > 3 || dy < -4) continue;
        if (CMB_offAngle(dx, dz, d, fx, fz, r) > cfg.arc && edge > mr + 0.2) continue;
        const res = G.world.damageNode(n, cfg.nodeDmg, 'axe', ym);
        if (!res || !res.effective) continue;
        struck++;
        const ux = d > 1e-4 ? -dx / d : -fx, uz = d > 1e-4 ? -dz / d : -fz;
        const hx = n.pos.x + ux * r, hz = n.pos.z + uz * r, hy = n.pos.y + (wood ? 1.3 : 0.5);
        if (wood) {
          if (res.destroyed) felled++;
          CMB_sfx(res.sound || 'chop', 0.9, 0.7 + Math.random() * 0.12, hx, hy, hz);
          this._burstChips(hx, hy, hz, ux, uz, res.destroyed ? 12 : 7, CMB_PAL_WOOD, 3.2, 0.1);
          G.craft.addXP(res.destroyed ? 3 : 1);
        } else {
          this._burstChips(hx, hy, hz, ux, uz, 6, type === 'narco_bush' ? CMB_PAL_NARCO : (type === 'fiber_plant' ? CMB_PAL_FIBER : CMB_PAL_LEAF), 2, 0.075);
          G.craft.addXP(1);
        }
        this._giveAll(res.drops, m.inv || null, true);
      }
    }

    // ── feel ─────────────────────────────────────────────────────────────────────────────────
    const rider = G.player && G.player.mount === m;
    if (hits > 0 || struck > 0) {
      if (rider) CMB_shake(cfg.shake);
      if (struck > 0 && hits === 0) CMB_sfx('pickup', 0.5, 0.8, mx, my, mz);
      if (cfg === CMB_MOUNT.mammoth) {
        // the sweep ploughs up dirt in front of the tusks
        const cx = mx + fx * (mr + 1.6), cz = mz + fz * (mr + 1.6);
        this._burstPuffs(cx, G.world.getHeight(cx, cz) + 0.4, cz, 4, CMB_PAL_DUST, 0.55, 2.4);
        if (felled > 0) CMB_sfx('stomp', 0.5, 1.1, cx, my, cz);
      }
    } else if (rider) CMB_shake(cfg.shake * 0.25);
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // v4 (§21.4, §21.8): combat state + elemental hit effects
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // True while the player was hurt less than 8 s ago or a wild, conscious creature hunts the player (or the player's
  // mount) within 40 m. Blocks fast travel. No allocation.
  inCombat() {
    const p = G.player;
    if (!p || !p.pos) return false;
    if (typeof p.timeSinceHurt === 'function') {
      const t = p.timeSinceHurt();
      if (typeof t === 'number' && t < CMB_COMBAT_HURT) return true;
    }
    const list = G.creatures && G.creatures.list;
    if (!list) return false;
    const mount = p.mount || null, px = p.pos.x, pz = p.pos.z;
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if (!c || c.alive === false || c.tamed || c.state === 'unconscious' || !c.pos) continue;
      if (c.state !== 'chase' && c.state !== 'attack') continue;
      const t = c.target;
      if (t !== 'player' && (mount === null || t !== mount)) continue;
      const dx = c.pos.x - px, dz = c.pos.z - pz;
      if (dx * dx + dz * dz <= CMB_COMBAT_R2) return true;
    }
    return false;
  }

  // A blow of an elemental (mount attack or creature AI strike). Shadow: 35 % crit × 2.2 (violet „Kritisch! <n>“).
  // Frost: slows a surviving target (k 0.6, 4 s) + ice burst, „Frost“, sound 'frost'. Returns the damage result + `crit`.
  elementalStrike(src, target, dmg, opts) {
    const cs = G.creatures;
    dmg = CMB_num(dmg, 0);
    if (dmg < 0) dmg = 0;
    const elem = src && typeof src === 'object' ? src.elem : null;
    const form = CMB_form(src);
    let crit = false;
    if (elem === 'shadow' || (form && form.crit > 0)) {
      const chance = form && form.crit > 0 ? form.crit : CMB_SHADOW_CRIT;
      const mult = form && form.critMult > 1 ? form.critMult : CMB_SHADOW_CRIT_MULT;
      if (Math.random() < chance) { dmg *= mult; crit = true; }
    }

    // defensive: an elemental never targets the player, but never throw if it does
    if (target === 'player') {
      const r = this._pRes;
      r.killed = false; r.knockedOut = false; r.crit = crit;
      r.amount = this.damagePlayer(dmg, src);
      return r;
    }
    if (!target || typeof target !== 'object' || !target.pos || !cs || typeof cs.damage !== 'function') {
      const r = this._noRes;
      r.killed = false; r.knockedOut = false; r.amount = 0; r.crit = false;
      return r;
    }

    // a crit shows its own big number → keep creatures from printing a second one for this hit
    const muted = crit && opts && opts.float === true;
    if (muted) opts.float = false;
    let res = cs.damage(target, dmg, opts);
    if (muted) opts.float = true;
    if (!res || typeof res !== 'object') { res = this._noRes; res.killed = false; res.knockedOut = false; res.amount = dmg; }
    res.crit = crit;

    // hit point on the target, direction of the blow
    const sp = src && src.pos ? src.pos : null;
    let dx = sp ? target.pos.x - sp.x : 0, dz = sp ? target.pos.z - sp.z : 1;
    const d = Math.sqrt(dx * dx + dz * dz);
    if (d > 1e-4) { dx /= d; dz /= d; } else { dx = 0; dz = 1; }
    const hasDef = !!target.def;
    const r = hasDef ? CMB_rad(target) : 0.6;
    const ko = target.state === 'unconscious';
    const hx = target.pos.x - dx * r * 0.7, hz = target.pos.z - dz * r * 0.7;
    const hy = target.pos.y + (ko ? r * 0.7 : (hasDef ? CMB_hgt(target, 1.4) * 0.55 : 0.8));
    const top = target.pos.y + (ko ? r * 1.4 : (hasDef ? CMB_hgt(target, 1.4) : 1.4)) + 0.25;

    if (crit) {
      const shown = Math.round(typeof res.amount === 'number' && res.amount === res.amount ? res.amount : dmg);
      if (shown >= 1) CMB_float(target.pos.x + (Math.random() - 0.5) * 0.4, top, target.pos.z + (Math.random() - 0.5) * 0.4, 'Kritisch! ' + shown, CMB_CRIT_TEXT);
      if (this._ready) this._burstSparks(hx, hy, hz, -dx, -dz, 9, CMB_PAL_SHADOW, 3.2);
      if (G.player && G.player.mount === src) CMB_shake(0.12);
    }
    if (elem === 'frost' && target.alive !== false && target.state !== 'dead' && !target.tamed) {
      const fr = form && form.frost ? form.frost : null;
      const so = this._slowOpts;
      so.k = fr && fr.k > 0 ? fr.k : CMB_FROST_K;
      so.t = fr && fr.t > 0 ? fr.t : CMB_FROST_T;
      if (typeof cs.applyStatus === 'function') cs.applyStatus(target, 'slow', so);
      if (this._ready) this._burstFrost(hx, hy, hz, dx, dz, clamp(dmg / 25, 0.5, 2));
      CMB_float(target.pos.x, top + 0.42, target.pos.z, 'Frost', CMB_FROST_TEXT);
      CMB_sfx('frost', 0.8, 0.95 + Math.random() * 0.1, hx, hy, hz);
    }
    return res;
  }

  // Thunder mammoth stomp (§21.8): every alive, conscious, wild creature within `radius` and not sheltered by structures
  // takes src.dmgValue() × 2.2 × (1 − 0.5·d/radius) and knockback 18 × the same falloff. Never the player or tamed
  // animals. Ring, bolts, sparks, shake, thunder. Returns the number of creatures hit.
  lightningShockwave(src, x, y, z, radius) {
    const s = src && typeof src === 'object' ? src : null;
    const sp = s && s.pos ? s.pos : null;
    x = CMB_num(x, sp ? sp.x : 0); y = CMB_num(y, sp ? sp.y : 0); z = CMB_num(z, sp ? sp.z : 0);
    const form = CMB_form(s), th = form && form.thunder ? form.thunder : null;
    let R = CMB_num(radius, th && th.radius > 0 ? th.radius : 10);
    if (!(R > 0.5)) R = 10;
    const mult = th && th.dmgMult > 0 ? th.dmgMult : CMB_THUNDER_MULT;
    const knock = th && th.knock > 0 ? th.knock : CMB_THUNDER_KNOCK;
    const dv = s ? (typeof s.dmgValue === 'function' ? s.dmgValue() : (s.def ? s.def.dmg : 0)) : 0;
    const base = Math.max(0, CMB_num(dv, 0)) * mult;
    const cs = G.creatures;
    const list = cs && cs.list;
    const canDmg = !!(cs && typeof cs.damage === 'function');
    const sb = cs && typeof cs.structureBetween === 'function' && s ? cs : null;
    const tgt = this._boltTgt;
    let hits = 0, nb = 0;
    if (list && canDmg) {
      const o = this._tOpts;
      for (let i = 0; i < list.length; i++) {
        const c = list[i];
        if (!c || c === s || c.tamed || c.alive === false || c.state === 'dead' || c.state === 'unconscious' || !c.pos || !c.def) continue;
        let dx = c.pos.x - x, dz = c.pos.z - z;
        const d = Math.sqrt(dx * dx + dz * dz);
        const r = CMB_rad(c);
        if (d - r > R) continue;
        const dy = c.pos.y - y;
        if (dy > 6 || dy < -6) continue;
        if (sb && sb.structureBetween(s, c)) continue;              // sheltered behind a wall / palisade
        const fall = 1 - 0.5 * clamp(d / R, 0, 1);
        if (d > 1e-3) { dx /= d; dz /= d; } else { const yw = s ? (s.yaw || 0) : 0; dx = Math.sin(yw); dz = Math.cos(yw); }
        o.torpor = 0; o.source = s; o.knockback = knock * fall; o.dirX = dx; o.dirZ = dz; o.float = false;
        const dmg = base * fall;
        const res = cs.damage(c, dmg, o);
        const shown = res && typeof res.amount === 'number' && res.amount === res.amount ? res.amount : dmg;
        this._floatDamage(c, shown, 0, false, res);
        const hy = c.pos.y + CMB_hgt(c, 1.4) * 0.55;
        if (this._ready) this._burstSparks(c.pos.x, hy, c.pos.z, dx, dz, 4, CMB_PAL_BOLT, 3.5);
        if (nb < CMB_BOLTS - 2) { tgt[nb * 3] = c.pos.x; tgt[nb * 3 + 1] = hy; tgt[nb * 3 + 2] = c.pos.z; nb++; }
        hits++;
      }
    }
    const p = G.player;
    if (hits > 0 && p && s && p.mount === s && G.craft && typeof G.craft.addSkillXP === 'function') G.craft.addSkillXP('beastmaster', 2 * hits);

    // ── fx ──
    if (this._ready) this._thunderFx(x, y, z, R, nb);
    CMB_sfx('thunder', 1, 0.95 + Math.random() * 0.1, x, y + 1, z);
    if (p && p.pos) {
      if (s && p.mount === s) CMB_shake(0.6);
      else {
        const dx = p.pos.x - x, dz = p.pos.z - z;
        CMB_shake(0.6 * clamp(1 - Math.sqrt(dx * dx + dz * dz) / 45, 0, 1));
      }
    }
    return hits;
  }

  // Ring + ground flash + bolts (sky strike, one to each of the first `nb` victims, the rest crawling over the ground)
  // + a radial spark burst.
  _thunderFx(x, y, z, R, nb) {
    let ring = this._rings[0];
    for (let i = 0; i < this._rings.length; i++) {
      const r = this._rings[i];
      if (r.t < 0) { ring = r; break; }
      if (r.t > ring.t) ring = r;                                   // all busy → reuse the oldest
    }
    if (ring) {
      let gy = y;
      const w = G.world;
      if (w && typeof w.getHeight === 'function') { const h = w.getHeight(x, z); if (h === h && h > gy - 3 && h < gy + 3) gy = Math.max(gy, h); }
      ring.t = 0; ring.r = R;
      ring.mesh.position.set(x, gy + 0.3, z);
      ring.flash.position.set(x, gy + 0.25, z);
      ring.mesh.scale.set(0.01, 1, 0.01);
      ring.flash.scale.set(R * 0.55, 1, R * 0.55);
      ring.mesh.material.opacity = 1; ring.flash.material.opacity = 0.9;
      ring.mesh.visible = true; ring.flash.visible = true;
    }
    const tgt = this._boltTgt;
    let k = 0;
    // two bolts out of the sky onto the beast
    for (let i = 0; i < 2; i++, k++) {
      this._fireBolt(x + (Math.random() - 0.5) * 3, y + 15 + Math.random() * 4, z + (Math.random() - 0.5) * 3,
        x + (Math.random() - 0.5) * 0.8, y + 2.4, z + (Math.random() - 0.5) * 0.8, 0.9);
    }
    // from the tusks into every victim
    for (let i = 0; i < nb && k < CMB_BOLTS; i++, k++) {
      this._fireBolt(x, y + 2.2, z, tgt[i * 3], tgt[i * 3 + 1], tgt[i * 3 + 2], 0.45);
    }
    // the rest crawls over the ground towards the ring
    const w = G.world;
    for (; k < CMB_BOLTS; k++) {
      const a = Math.random() * 6.283, d = R * (0.55 + Math.random() * 0.45);
      const ex = x + Math.sin(a) * d, ez = z + Math.cos(a) * d;
      let ey = y + 0.3;
      if (w && typeof w.getHeight === 'function') { const h = w.getHeight(ex, ez); if (h === h && h > y - 6 && h < y + 6) ey = h + 0.3; }
      this._fireBolt(x, y + 0.5, z, ex, ey, ez, 0.35);
    }
    // radial spark burst
    const pool = this._sparks;
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * 6.283, v = 5 + Math.random() * 7;
      pool.spawn(x, y + 0.6 + Math.random() * 1.6, z, Math.sin(a) * v, 1.5 + Math.random() * 4.5, Math.cos(a) * v,
        0.07 + Math.random() * 0.06, 0.3 + Math.random() * 0.35, CMB_PAL_BOLT[(Math.random() * CMB_PAL_BOLT.length) | 0], 0);
    }
    this._burstPuffs(x, y + 0.4, z, 4, CMB_PAL_DUST, 0.6, 3);
  }

  _fireBolt(ax, ay, az, bx, by, bz, ampK) {
    const bolts = this._bolts;
    if (!bolts.length) return;
    const b = bolts[this._boltNext];
    this._boltNext = (this._boltNext + 1) % bolts.length;
    b.ax = ax; b.ay = ay; b.az = az; b.bx = bx; b.by = by; b.bz = bz;
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    b.amp = Math.max(0.2, Math.sqrt(dx * dx + dy * dy + dz * dz) * 0.07 * ampK * 2);
    b.life = CMB_BOLT_LIFE * (0.9 + Math.random() * 0.4);
    b.t = b.life;
    b.flick = 0;
    b.line.visible = true;
    b.mat.opacity = 1;
    this._jagBolt(b);
    // a few glowing sparks along the path give the thin line some body
    const pool = this._sparks;
    if (pool) {
      for (let i = 0; i < 4; i++) {
        const t = 0.25 + Math.random() * 0.75;
        pool.spawn(ax + dx * t, ay + dy * t, az + dz * t, (Math.random() - 0.5) * 3, Math.random() * 2.5, (Math.random() - 0.5) * 3,
          0.06 + Math.random() * 0.05, 0.18 + Math.random() * 0.2, CMB_PAL_BOLT[(Math.random() * CMB_PAL_BOLT.length) | 0], 0);
      }
    }
  }

  // New jagged path between the end points (zero offset at both ends). Written as segment pairs: strand A = the path,
  // strand B = the path shifted by a few centimetres with its own small jitter (a thicker, forked look).
  _jagBolt(b) {
    const pos = b.pos, n = CMB_BOLT_PTS, half = (n - 1) * 6;
    const ox = (Math.random() - 0.5) * 0.16, oy = 0.05 + Math.random() * 0.06, oz = (Math.random() - 0.5) * 0.16;
    let px = b.ax, py = b.ay, pz = b.az, qx = b.ax, qy = b.ay, qz = b.az;
    for (let i = 1; i < n; i++) {
      const t = i / (n - 1), j = i === n - 1 ? 0 : Math.sin(t * Math.PI) * b.amp;
      const x = b.ax + (b.bx - b.ax) * t + (Math.random() - 0.5) * 2 * j;
      const y = b.ay + (b.by - b.ay) * t + (Math.random() - 0.5) * 2 * j;
      const z = b.az + (b.bz - b.az) * t + (Math.random() - 0.5) * 2 * j;
      const s = i === n - 1 ? 0 : 1, jj = j * 0.12;
      const x2 = x + (ox + (Math.random() - 0.5) * jj) * s, y2 = y + (oy + (Math.random() - 0.5) * jj) * s, z2 = z + (oz + (Math.random() - 0.5) * jj) * s;
      const o = (i - 1) * 6;
      pos[o] = px; pos[o + 1] = py; pos[o + 2] = pz; pos[o + 3] = x; pos[o + 4] = y; pos[o + 5] = z;
      pos[half + o] = qx; pos[half + o + 1] = qy; pos[half + o + 2] = qz; pos[half + o + 3] = x2; pos[half + o + 4] = y2; pos[half + o + 5] = z2;
      px = x; py = y; pz = z; qx = x2; qy = y2; qz = z2;
    }
    b.attr.needsUpdate = true;
  }

  _updateThunderFx(dt) {
    const rings = this._rings;
    for (let i = 0; i < rings.length; i++) {
      const r = rings[i];
      if (r.t < 0) continue;
      r.t += dt;
      const k = r.t / CMB_RING_T;
      if (k >= 1) { r.t = -1; r.mesh.visible = false; r.flash.visible = false; continue; }
      const e = 1 - (1 - k) * (1 - k);                              // ease-out expansion
      const s = Math.max(0.01, r.r * e);
      r.mesh.scale.set(s, 1, s);
      r.mesh.material.opacity = 1 - k * k;
      const f = 1 - k * 1.7;
      if (f > 0) r.flash.material.opacity = 0.9 * f; else r.flash.visible = false;
    }
    const bolts = this._bolts;
    for (let i = 0; i < bolts.length; i++) {
      const b = bolts[i];
      if (b.t <= 0) continue;
      b.t -= dt;
      if (b.t <= 0) { b.t = 0; b.line.visible = false; continue; }
      b.flick -= dt;
      if (b.flick <= 0) {
        b.flick = 0.03 + Math.random() * 0.03;
        this._jagBolt(b);
        b.mat.opacity = (0.45 + Math.random() * 0.55) * Math.sqrt(b.t / b.life);
      }
    }
  }

  // ── ember trail of the summoned, running fire horse ──────────────────────────────────────────
  _updateEmberTrail(dt) {
    const cs = G.creatures;
    const c = cs && typeof cs.summonedElemental === 'function' ? cs.summonedElemental() : null;
    const on = !!(c && c.elem === 'fire' && c.alive !== false && c.state !== 'dead' && c.state !== 'unconscious' && c.running && c.pos);
    if (on) {
      const f = CMB_form(c), em = f && f.ember ? f.ember : null;
      this._embSrc = c;
      this._embDps = em && em.dps > 0 ? em.dps : CMB_EMBER_DPS;
      this._embBurnT = em && em.t > 0 ? em.t : CMB_EMBER_BURN_T;
      this._embR = em && em.r > 0 ? em.r : CMB_EMBER_R;
      const life = em && em.life > 0 ? em.life : CMB_EMBER_LIFE;
      const x = c.pos.x, z = c.pos.z;
      if (!this._embHas) { this._embHas = true; this._embLX = x; this._embLZ = z; this._dropEmber(x, c.pos.y, z, life); }
      else {
        let dx = x - this._embLX, dz = z - this._embLZ;
        let d = Math.sqrt(dx * dx + dz * dz);
        if (d > 12) { this._embLX = x; this._embLZ = z; this._dropEmber(x, c.pos.y, z, life); }      // teleport / summon
        else if (d >= CMB_EMBER_STEP) {
          dx /= d; dz /= d;
          for (let n = 0; d >= CMB_EMBER_STEP && n < 4; n++) {
            this._embLX += dx * CMB_EMBER_STEP; this._embLZ += dz * CMB_EMBER_STEP; d -= CMB_EMBER_STEP;
            this._dropEmber(this._embLX, c.pos.y, this._embLZ, life);
          }
          if (d >= CMB_EMBER_STEP) { this._embLX = x; this._embLZ = z; }
        }
      }
      if (this.time - this._embSfxT >= CMB_EMBER_SFX_GAP) {
        this._embSfxT = this.time;
        CMB_sfx('flame', 0.3, 0.9 + Math.random() * 0.2, x, c.pos.y + 0.5, z);
      }
    } else this._embHas = false;

    if (this._embAlive <= 0) return;
    // age the patches, glow + embers
    const e = this._emb, mesh = this._embMesh, pool = this._embers;
    let alive = 0;
    for (let i = 0; i < CMB_EMBER_N; i++) {
      const p = e[i];
      if (p.t <= 0) continue;
      p.t -= dt;
      if (p.t <= 0) { p.t = 0; mesh.setMatrixAt(i, CMB_m4.makeScale(0, 0, 0)); continue; }
      alive++;
      const k = p.t / p.life;                                       // 1 → 0
      const age = p.life - p.t;
      const grow = age < 0.15 ? age / 0.15 : 1;
      const s = p.r * p.vs * (0.55 + 0.45 * grow) * (0.85 + 0.15 * k);
      CMB_q1.identity();
      CMB_scl.set(s, 1, s);
      mesh.setMatrixAt(i, CMB_m4.compose(CMB_v4.set(p.x, p.y + 0.06, p.z), CMB_q1, CMB_scl));
      const fl = (0.75 + 0.25 * Math.sin(this.time * 23 + i * 1.7)) * k;
      mesh.setColorAt(i, CMB_col.setRGB(1.0 * fl, 0.38 * fl * (0.6 + 0.4 * k), 0.08 * fl));
      // embers drift up from the glowing ground
      p.em += dt * 4.5 * k;
      while (p.em >= 1) {
        p.em -= 1;
        pool.spawn(p.x + (Math.random() - 0.5) * p.r, p.y + 0.1, p.z + (Math.random() - 0.5) * p.r,
          (Math.random() - 0.5) * 0.8, 0.8 + Math.random() * 1.2, (Math.random() - 0.5) * 0.8,
          0.045 + Math.random() * 0.035, 0.45 + Math.random() * 0.45, CMB_PAL_SPARK[(Math.random() * CMB_PAL_SPARK.length) | 0], 0);
      }
    }
    this._embAlive = alive;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    if (alive === 0) { mesh.visible = false; this._embTick = 0; return; }

    // every 0.2 s: wild, conscious creatures on a glowing patch catch fire
    this._embTick -= dt;
    if (this._embTick > 0) return;
    this._embTick = CMB_EMBER_TICK;
    const list = cs && cs.list;
    if (!list || typeof cs.applyStatus !== 'function') return;
    const src = this._embSrc, bo = this._burnOpts;
    // a horse that went back to the spirit realm leaves its glowing trail to its owner (kills still count)
    bo.dps = this._embDps; bo.t = this._embBurnT; bo.src = src && src.alive !== false ? src : 'player';
    for (let j = 0; j < list.length; j++) {
      const t = list[j];
      if (!t || t === src || t.tamed || t.alive === false || t.state === 'dead' || t.state === 'unconscious' || !t.pos || !t.def) continue;
      const rr = this._embR + CMB_rad(t), r2 = rr * rr;
      for (let i = 0; i < CMB_EMBER_N; i++) {
        const p = e[i];
        if (p.t <= 0) continue;
        const dx = t.pos.x - p.x, dz = t.pos.z - p.z, dy = t.pos.y - p.y;
        if (dx * dx + dz * dz < r2 && dy > -2 && dy < 2.5) { cs.applyStatus(t, 'burn', bo); break; }
      }
    }
  }

  _dropEmber(x, y, z, life) {
    // no fire on water
    const w = G.world;
    if (w && typeof w.getHeight === 'function') {
      const h = w.getHeight(x, z);
      if (h === h && h < WATER_LEVEL - 0.05 && y < WATER_LEVEL + 0.3) return;
      if (h === h && h > y - 1.5 && h < y + 1.5) y = Math.max(y, h);
    }
    const p = this._emb[this._embNext];
    this._embNext = (this._embNext + 1) % CMB_EMBER_N;
    p.x = x; p.y = y; p.z = z; p.life = life; p.t = life; p.r = this._embR; p.em = Math.random(); p.vs = 0.7 + Math.random() * 0.45;
    this._embAlive++;
    if (this._embMesh) this._embMesh.visible = true;
  }

  // Burning animals (Creature.burnT > 0, ticked by creatures) shed embers.
  _updateBurnFx(dt) {
    this._burnFxT -= dt;
    if (this._burnFxT > 0) return;
    this._burnFxT = 0.09;
    const list = G.creatures && G.creatures.list, p = G.player;
    if (!list || !p || !p.pos) return;
    const pool = this._embers;
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if (!c || !(c.burnT > 0) || c.alive === false || !c.pos || !c.def) continue;
      const dx = c.pos.x - p.pos.x, dz = c.pos.z - p.pos.z;
      if (dx * dx + dz * dz > 14400) continue;
      const r = CMB_rad(c), h = CMB_hgt(c, 1.2);
      for (let n = 0; n < 2; n++) {
        pool.spawn(c.pos.x + (Math.random() - 0.5) * r * 1.4, c.pos.y + h * (0.3 + Math.random() * 0.6), c.pos.z + (Math.random() - 0.5) * r * 1.4,
          (Math.random() - 0.5) * 0.9, 0.9 + Math.random() * 1.3, (Math.random() - 0.5) * 0.9,
          0.05 + Math.random() * 0.04, 0.4 + Math.random() * 0.4, CMB_PAL_SPARK[(Math.random() * CMB_PAL_SPARK.length) | 0], 0);
      }
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // v5 (§22.10): public hit helpers for the rune spells (65-magic). No allocation: results go into caller-owned
  // objects (or reused ones of this system), options objects are read, never kept.
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // First hit along the unit ray o + d·s for s in [s0, s1]: wild creatures (alive, incl. unconscious; never tamed,
  // transient or the player's mount; body spheres), solid resource nodes (trunks, boulders), terrain + sea (marched in
  // 1.5 m steps, bisected), built pieces (G.building.raycast, pad 0.03) and the village's static blockers
  // (G.world.raycastStatic). Returns the distance s of the hit (s1 when nothing was hit) and leaves what was hit in
  // _castKind (0 none | 1 creature | 2 node | 3 ground | 4 water | 5 structure), _castC, _castN.
  _castRay(ox, oy, oz, dx, dy, dz, s0, s1) {
    let best = s1, kind = 0, hitC = null, hitN = null;
    const p = G.player, mount = p ? p.mount : null;

    // 1) creatures
    const cs = G.creatures, list = cs && cs.list;
    if (list) {
      for (let i = 0; i < list.length; i++) {
        const c = list[i];
        if (!c || c.alive === false || c.state === 'dead' || c.tamed || c.transient || c === mount || !c.pos || !c.def) continue;
        const r = this._bodyRadius(c);
        const mx = c.pos.x - ox, my = c.pos.y + this._bodyCenter(c) - oy, mz = c.pos.z - oz;
        const tc = mx * dx + my * dy + mz * dz;
        if (tc + r < s0 || tc - r > best) continue;
        const perp2 = mx * mx + my * my + mz * mz - tc * tc;
        if (perp2 > r * r) continue;
        const half = Math.sqrt(r * r - (perp2 > 0 ? perp2 : 0));
        if (tc + half < s0) continue;                              // the body lies behind the start
        const s = tc - half > s0 ? tc - half : s0;
        if (s < best) { best = s; kind = 1; hitC = c; }
      }
    }

    // 2) nodes + terrain / sea, marched from the start
    const w = G.world;
    if (w && typeof w.getHeight === 'function' && best > s0) {
      const hasNodes = typeof w.nodesNear === 'function';
      const h0 = w.getHeight(ox + dx * s0, oz + dz * s0);
      if (oy + dy * s0 < (h0 > WATER_LEVEL ? h0 : WATER_LEVEL)) {
        best = s0; kind = 3; hitC = null; hitN = null;             // starts below the surface
      } else {
        let a = s0;
        while (a < best) {
          let b = a + CMB_AIM_STEP;
          if (b > best) b = best;
          const step = b - a;
          if (!(step > 1e-6)) break;
          if (hasNodes) {
            const qx = ox + dx * a, qy = oy + dy * a, qz = oz + dz * a;
            const sx = dx * step, sy = dy * step, sz = dz * step;
            const near = w.nodesNear(qx + sx * 0.5, qz + sz * 0.5, CMB_AIM_NODE_R + step * 0.5, this._nodeBuf);
            for (let i = 0; near && i < near.length; i++) {
              const n = near[i];
              if (!n || !n.alive || !n.pos) continue;
              const type = n.type, nr = n.radius > 0 ? n.radius : 0.3;
              let t = -1;
              if (CMB_isStoneNode(type)) {
                t = CMB_segSphere(qx, qy, qz, sx, sy, sz, n.pos.x, n.pos.y + nr * 0.35, n.pos.z, nr * 0.95);
              } else if (type === 'tree' || type === 'apple_tree') {
                t = CMB_segCircle(qx, qz, sx, sz, n.pos.x, n.pos.z, nr * 0.8);
                if (t >= 0) { const yy = qy + sy * t - n.pos.y; if (yy < -0.5 || yy > (type === 'tree' ? 7.5 : 2.6)) t = -1; }
              }
              if (t >= 0) { const s = a + step * t; if (s < best) { best = s; kind = 2; hitN = n; hitC = null; } }
            }
            if (b > best) b = best;
          }
          const hb = w.getHeight(ox + dx * b, oz + dz * b);
          if (oy + dy * b < (hb > WATER_LEVEL ? hb : WATER_LEVEL)) {
            let lo = a, hi = b;
            for (let k = 0; k < 6; k++) {
              const m = (lo + hi) * 0.5, hm = w.getHeight(ox + dx * m, oz + dz * m);
              if (oy + dy * m < (hm > WATER_LEVEL ? hm : WATER_LEVEL)) hi = m; else lo = m;
            }
            best = hi; kind = 3; hitC = null; hitN = null;
            break;
          }
          a = b;
        }
      }
      if (kind === 3) {
        const h = w.getHeight(ox + dx * best, oz + dz * best);
        if (h < WATER_LEVEL) kind = 4;
      }
    }

    // 3) built pieces, then the village's houses / palisade / ship hulls
    let span = best - s0;
    if (span > 1e-4) {
      const sx = ox + dx * s0, sy = oy + dy * s0, sz = oz + dz * s0;
      const bl = G.building;
      if (bl && bl.pieces && bl.pieces.length && typeof bl.raycast === 'function') {
        const t = bl.raycast(sx, sy, sz, dx, dy, dz, span, CMB_AIM_PAD, 0);
        if (t >= 0 && t < span) { best = s0 + t; span = t; kind = 5; hitC = null; hitN = null; }
      }
      if (span > 1e-4 && w && typeof w.raycastStatic === 'function') {
        const t = w.raycastStatic(sx, sy, sz, dx, dy, dz, span);
        if (t >= 0 && t < span) { best = s0 + t; kind = 5; hitC = null; hitN = null; }
      }
    }
    this._castKind = kind; this._castC = hitC; this._castN = hitN;
    return best;
  }

  // Writes the hit at distance s along the ray into `out` (kind from _castRay; 0 → 'sky').
  _fillHit(out, ox, oy, oz, dx, dy, dz, s, dist) {
    const k = this._castKind;
    out.x = ox + dx * s; out.y = oy + dy * s; out.z = oz + dz * s;
    out.dist = dist;
    out.kind = k === 1 ? 'creature' : (k === 2 ? 'node' : (k === 3 ? 'ground' : (k === 4 ? 'water' : (k === 5 ? 'structure' : 'sky'))));
    if (k === 4) out.y = WATER_LEVEL;
    out.creature = k === 1 ? this._castC : null;
    out.node = k === 2 ? this._castN : null;
    this._castC = null; this._castN = null;
    return out;
  }

  // Crosshair hit for spells: camera ray (getAimOrigin / getAimDir), searched from just beyond the player (like the bow's
  // zeroing) up to `maxDist` metres past the player. out = { x, y, z, dist, kind: 'creature'|'node'|'ground'|'water'|
  // 'structure'|'sky', creature, node }; dist is measured along the ray from the player (his projection on it). 'sky' →
  // the point at maxDist. Returns `out` (a reused object of this system when none is given).
  aimHit(maxDist, out) {
    const o = out && typeof out === 'object' ? out : this._aimOut;
    let R = CMB_num(maxDist, 40);
    if (!(R > 0.1)) R = 0.1;
    if (R > 1000) R = 1000;
    const p = G.player;
    if (!p || !p.pos) {
      o.x = 0; o.y = 0; o.z = 0; o.dist = 0; o.kind = 'sky'; o.creature = null; o.node = null;
      return o;
    }
    const px = p.pos.x, py = p.pos.y + 1.4, pz = p.pos.z;
    let ox = px, oy = py + 0.2, oz = pz, dx = 0, dy = 0, dz = 0;
    if (typeof p.getAimOrigin === 'function') {
      const a = p.getAimOrigin(CMB_v2);
      if (a && a.x === a.x && a.y === a.y && a.z === a.z) { ox = a.x; oy = a.y; oz = a.z; }
    }
    if (typeof p.getAimDir === 'function') {
      const d = p.getAimDir(CMB_v4);
      if (d) { dx = CMB_num(d.x, 0); dy = CMB_num(d.y, 0); dz = CMB_num(d.z, 0); }
    }
    const dl = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (!(dl > 1e-5)) { const yw = CMB_num(p.yaw, 0); dx = Math.sin(yw); dy = 0; dz = Math.cos(yw); } else { dx /= dl; dy /= dl; dz /= dl; }
    // the camera sits behind the player: start the search just beyond him
    let sp = (px - ox) * dx + (py - oy) * dy + (pz - oz) * dz;
    if (!(sp > 0)) sp = 0;
    const s0 = sp + (R > 0.8 ? 0.8 : R * 0.5), s1 = sp + R;
    const s = this._castRay(ox, oy, oz, dx, dy, dz, s0, s1);
    this._fillHit(o, ox, oy, oz, dx, dy, dz, s, s - sp);
    // final fix: the camera-ray search starts 0.8 m past the player, so a wall he stands against (its plane ≈ 0.52 m
    // from his centre) was never tested and spells struck through it. Built pieces and static blockers are therefore
    // also tested on the line chest → hit point; the first one there wins (kind 'structure', no creature).
    let hx = o.x - px, hy = o.y - py, hz = o.z - pz;
    const hl = Math.sqrt(hx * hx + hy * hy + hz * hz);
    if (hl > 0.2) {
      hx /= hl; hy /= hl; hz /= hl;
      let t = Infinity;
      const bl = G.building, w = G.world;
      if (bl && bl.pieces && bl.pieces.length && typeof bl.raycast === 'function') {
        const tb = bl.raycast(px, py, pz, hx, hy, hz, hl, CMB_AIM_PAD, 0);
        if (tb >= 0 && tb < t) t = tb;
      }
      if (w && typeof w.raycastStatic === 'function') {
        const ts = w.raycastStatic(px, py, pz, hx, hy, hz, t < hl ? t : hl);
        if (ts >= 0 && ts < t) t = ts;
      }
      if (t < hl - 0.15) {
        o.x = px + hx * t; o.y = py + hy * t; o.z = pz + hz * t;
        o.dist = t; o.kind = 'structure'; o.creature = null; o.node = null;
      }
    }
    return o;
  }

  // First hit along the segment o + u·t, t in [0, len] (u = unit direction) — same target set as aimHit; for spell
  // projectiles (one call per flight step). Returns `out` (dist = t of the hit) or null when the segment is free.
  segmentHit(ox, oy, oz, ux, uy, uz, len, out) {
    ox = CMB_num(ox, NaN); oy = CMB_num(oy, NaN); oz = CMB_num(oz, NaN);
    if (!(ox === ox && oy === oy && oz === oz)) return null;
    let L = CMB_num(len, 0);
    if (!(L > 1e-6)) return null;
    let dx = CMB_num(ux, 0), dy = CMB_num(uy, 0), dz = CMB_num(uz, 0);
    const dl = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (!(dl > 1e-6)) return null;
    dx /= dl; dy /= dl; dz /= dl;
    if (L > 1000) L = 1000;
    const s = this._castRay(ox, oy, oz, dx, dy, dz, 0, L);
    if (this._castKind === 0) return null;
    return this._fillHit(out && typeof out === 'object' ? out : this._segOut, ox, oy, oz, dx, dy, dz, s, s);
  }

  // A rune spell strikes a creature. opts (caller-owned, read only): { elem: 'lightning'|'frost'|'nature', crit,
  // knockback, dirX, dirZ (direction of the blow, away from the caster), stun (s), float = true }.
  // → G.creatures.damage(c, dmg, { source: 'player', knockback, dirX, dirZ, float: false }); stun (halved on alphas);
  // number in the element colour (crit: gold '<n>!', big); element sparks. No weapon XP. Tamed / transient creatures are
  // never hurt. Returns a reused result { killed, knockedOut, amount, banished, crit } (read it immediately).
  spellHit(c, dmg, opts) {
    const res = this._sRes;
    res.killed = false; res.knockedOut = false; res.amount = 0; res.banished = false; res.crit = false;
    const cs = G.creatures;
    if (!c || typeof c !== 'object' || !c.pos || c.alive === false || c.state === 'dead' || c.tamed || c.transient) return res;
    if (!cs || typeof cs.damage !== 'function') return res;
    const o = opts && typeof opts === 'object' ? opts : null;
    const elem = o && (o.elem === 'frost' || o.elem === 'nature') ? o.elem : 'lightning';
    const crit = !!(o && o.crit);
    const kb = o ? Math.max(0, CMB_num(o.knockback, 0)) : 0;
    const stun = o ? Math.max(0, CMB_num(o.stun, 0)) : 0;
    const showNum = !(o && o.float === false);
    dmg = Math.max(0, CMB_num(dmg, 0));
    let dx = o ? CMB_num(o.dirX, 0) : 0, dz = o ? CMB_num(o.dirZ, 0) : 0;
    let dl = Math.sqrt(dx * dx + dz * dz);
    if (dl > 1e-4) { dx /= dl; dz /= dl; } else {
      const p = G.player;                                          // no direction given: away from the player
      dx = p && p.pos ? c.pos.x - p.pos.x : 0; dz = p && p.pos ? c.pos.z - p.pos.z : 1;
      dl = Math.sqrt(dx * dx + dz * dz);
      if (dl > 1e-4) { dx /= dl; dz /= dl; } else { dx = 0; dz = 1; }
    }
    const ko = c.state === 'unconscious';
    const so = this._spOpts;
    so.torpor = 0; so.source = 'player'; so.knockback = kb; so.dirX = dx; so.dirZ = dz; so.float = false;
    const r = cs.damage(c, dmg, so);
    if (r && typeof r === 'object') {
      res.killed = !!r.killed; res.knockedOut = !!r.knockedOut; res.banished = !!r.banished;
      res.amount = Math.max(0, CMB_num(r.amount, dmg));
    } else res.amount = dmg;
    res.crit = crit;
    if (stun > 0 && c.alive !== false && c.state !== 'dead') {
      const st = stun * (c.alpha ? 0.5 : 1), cur = CMB_num(c.stunT, 0);
      c.stunT = cur > st ? cur : st;
    }

    // feedback
    const hasDef = !!c.def;
    const rad = hasDef ? CMB_rad(c) : 0.6, hgt = hasDef ? CMB_hgt(c, 1.4) : 1.4;
    const hx = c.pos.x - dx * rad * 0.7, hz = c.pos.z - dz * rad * 0.7;
    const hy = c.pos.y + (ko ? rad * 0.7 : hgt * 0.55);
    if (this._ready) {
      if (elem === 'frost') this._burstFrost(hx, hy, hz, dx, dz, clamp(dmg / 25, 0.5, 2));
      else if (elem === 'nature') this._burstSparks(hx, hy, hz, -dx, -dz, 7, CMB_PAL_NATURE, 2.6);
      else this._burstSparks(hx, hy, hz, -dx, -dz, crit ? 10 : 7, CMB_PAL_BOLT, 3.8);
    }
    if (showNum) {
      const shown = Math.round(res.amount);
      if (shown >= 1) {
        const top = c.pos.y + (ko ? rad * 1.4 : hgt) + 0.25;
        CMB_float(c.pos.x + (Math.random() - 0.5) * 0.4, top, c.pos.z + (Math.random() - 0.5) * 0.4,
          crit ? shown + '!' : String(shown), crit ? CMB_SPELL_CRIT_TEXT : CMB_SPELL_TEXT[elem]);
      }
    }
    if (res.killed || c.alive === false) { if (this.lastHit === c) this.lastHit = null; }
    else { this.lastHit = c; this.lastHitTime = this.time; }
    return res;
  }

  // Area blast at (x, y, z), radius r. opts { dmg, knock = 0, elem = 'lightning', stun = 0, exclude = null, minFall = 0.5,
  // crit = false }: every alive, conscious, wild creature whose body edge lies within r, |dy| ≤ 6, with a free line from
  // (x, y + 1, z) to its body centre (built pieces ≥ 1 m tall, village blockers) takes dmg × (1 − (1 − minFall)·d/r) and
  // the same share of `knock` away from the centre, through spellHit. No FX of its own. Returns the number of victims.
  shockwave(x, y, z, r, opts) {
    const cs = G.creatures, list = cs && cs.list;
    if (!list || typeof cs.damage !== 'function') return 0;
    x = CMB_num(x, NaN); y = CMB_num(y, NaN); z = CMB_num(z, NaN);
    if (!(x === x && y === y && z === z)) return 0;
    const R = CMB_num(r, 0);
    if (!(R > 0)) return 0;
    const o = opts && typeof opts === 'object' ? opts : null;
    const dmg = o ? Math.max(0, CMB_num(o.dmg, 0)) : 0;
    const knock = o ? Math.max(0, CMB_num(o.knock, 0)) : 0;
    const elem = o && (o.elem === 'frost' || o.elem === 'nature') ? o.elem : 'lightning';
    const stun = o ? Math.max(0, CMB_num(o.stun, 0)) : 0;
    const exclude = o && o.exclude ? o.exclude : null;
    const minFall = clamp(o ? CMB_num(o.minFall, 0.5) : 0.5, 0, 1);
    const crit = !!(o && o.crit);
    const bl = G.building, w = G.world;
    const hasB = !!(bl && bl.pieces && bl.pieces.length && typeof bl.raycast === 'function');
    const hasS = !!(w && typeof w.raycastStatic === 'function');
    const ly = y + 1, reach = R + 8;
    const wo = this._wOpts;
    let hits = 0;
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if (!c || c === exclude || c.tamed || c.transient || c.alive === false || c.state === 'dead' || c.state === 'unconscious' || !c.pos || !c.def) continue;
      let dx = c.pos.x - x, dz = c.pos.z - z;
      if (dx > reach || dx < -reach || dz > reach || dz < -reach) continue;
      const d = Math.sqrt(dx * dx + dz * dz);
      if (d - CMB_rad(c) > R) continue;
      const dy = c.pos.y - y;
      if (dy > CMB_WAVE_DY || dy < -CMB_WAVE_DY) continue;
      if (hasB || hasS) {
        // sheltered behind a wall / palisade / house?
        const lx = dx, lyy = c.pos.y + this._bodyCenter(c) - ly, lz = dz;
        const L = Math.sqrt(lx * lx + lyy * lyy + lz * lz);
        if (L > 0.3) {
          const ux = lx / L, uy = lyy / L, uz = lz / L, lim = L - 0.05;
          if (hasB && bl.raycast(x, ly, z, ux, uy, uz, L, 0, CMB_WAVE_MINH) < lim) continue;
          if (hasS) { const t = w.raycastStatic(x, ly, z, ux, uy, uz, L); if (t >= 0 && t < lim) continue; }
        }
      }
      const fall = 1 - (1 - minFall) * clamp(d / R, 0, 1);
      if (d > 1e-3) { dx /= d; dz /= d; } else { dx = 0; dz = 1; }
      wo.elem = elem; wo.crit = crit; wo.knockback = knock * fall; wo.dirX = dx; wo.dirZ = dz; wo.stun = stun; wo.float = true;
      this.spellHit(c, dmg * fall, wo);
      hits++;
    }
    return hits;
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // damage intake of the player
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // source: attacking Creature (or anything with .pos / x,z), or null. Returns the hp actually lost by the player.
  damagePlayer(amount, source = null) {
    const p = G.player;
    amount = CMB_num(amount, 0);
    if (!p || p.dead || !(amount > 0)) return 0;

    // riding: the mount takes the hit — v6 (§23.10): through H1 (preHit) and H3 (absorbHit: thorns, Frostschild) first.
    // Rider armour, shield and avatar armour never protect the mount (its own barding applies in G.creatures.damage).
    if (p.mount) {
      const m = p.mount;
      let dirX = 0, dirZ = 0;
      const msp = source && typeof source === 'object' ? (source.pos || source) : null;
      if (msp && typeof msp.x === 'number' && typeof msp.z === 'number') {
        const dx = msp.x - p.pos.x, dz = msp.z - p.pos.z, d = Math.sqrt(dx * dx + dz * dz);
        if (d > 1e-3 && d === d) { dirX = dx / d; dirZ = dz / d; }
      }
      const mmg = G.magic;
      if (mmg && typeof mmg.preHit === 'function') {
        const v = CMB_num(mmg.preHit(amount, source), amount);
        amount = v > 0 ? v : 0;
      }
      if (amount > 0 && mmg && typeof mmg.absorbHit === 'function') {
        const v = CMB_num(mmg.absorbHit(amount, source, dirX, dirZ), amount);
        amount = v > 0 ? v : 0;
      }
      if (amount > 0) {
        const o = this._mhOpts;
        o.source = source;
        if (G.creatures && typeof G.creatures.damage === 'function') G.creatures.damage(m, amount, o);
        o.source = null;
        CMB_shake(clamp(amount / 90, 0.06, 0.3));
      }
      return 0;
    }
    if (p.invulnerable) {
      if (p.rolling && this.time - this._hints.dodge > 0.6) {
        this._hints.dodge = this.time;
        CMB_float(p.pos.x, p.pos.y + 2.1, p.pos.z, 'Ausgewichen', '#bfe3ff');
      }
      return 0;
    }

    // v5 H1 (§22.10): rune talents that weaken the blow before anything else (Permafrost: chilled attackers hit softer)
    const mg = G.magic;
    if (mg && typeof mg.preHit === 'function') {
      const v = CMB_num(mg.preHit(amount, source), amount);
      amount = v > 0 ? v : 0;
    }

    // where does the blow come from?
    let dirX = 0, dirZ = 0, hasDir = false;
    const sp = source && typeof source === 'object' ? (source.pos || source) : null;
    if (sp && typeof sp.x === 'number' && typeof sp.z === 'number') {
      const dx = sp.x - p.pos.x, dz = sp.z - p.pos.z, d = Math.sqrt(dx * dx + dz * dz);
      if (d > 1e-3 && d === d) { dirX = dx / d; dirZ = dz / d; hasDir = true; }
    }
    const yaw = p.yaw || 0, faceX = Math.sin(yaw), faceZ = Math.cos(yaw);

    // shield — v6 (§23.10): block share from the gear cache (upgrades add block points), stamina × (1 + blockStamina)
    let dmg = amount, blocked = false, broken = false;
    const gear = p.gear || null;
    const shield = p.blocking && p.equip && p.equip.shield ? ITEMS[p.equip.shield] : null;
    const blockK = shield ? (gear && gear.block > 0 ? CMB_num(gear.block, 0) : CMB_num(shield.block, 0)) : 0;
    if (shield && blockK > 0) {
      // an attacker standing inside the player counts as "in front"
      const front = hasDir ? (dirX * faceX + dirZ * faceZ) >= Math.cos(CMB_BLOCK_HALF) : !!source;
      if (front) {
        const bsMult = gear ? Math.max(0, 1 + CMB_num(gear.blockStamina, 0)) : 1;
        const cost = CMB_num(shield.stamina, 8) * clamp(amount / 20, 0.6, 2.2) * G.craft.staminaCostMult() * bsMult;
        if (p.useStamina(cost)) { dmg *= 1 - clamp(blockK, 0, 1); blocked = true; }
        else {
          p.useStamina(cost, true);                             // guard broken: drains what is left
          dmg *= 1 - clamp(blockK, 0, 1) * 0.4;
          blocked = true; broken = true;
        }
        const bx = p.pos.x + faceX * 0.55, by = p.pos.y + 1.2, bz = p.pos.z + faceZ * 0.55;
        CMB_sfx('block', broken ? 1 : 0.9, broken ? 0.7 : 0.95 + Math.random() * 0.12, bx, by, bz);
        this._burstSparks(bx, by, bz, faceX, faceZ, 5, CMB_PAL_SPARK, 3);
        this._burstChips(bx, by, bz, faceX, faceZ, 4, CMB_PAL_WOOD, 2, 0.05);
        CMB_float(p.pos.x, p.pos.y + 2.15, p.pos.z, broken ? 'Deckung gebrochen!' : 'Geblockt', broken ? '#ffb648' : '#cfd8e6');
      }
    }

    // armor — v6 (§23.10): the whole loadout from the gear cache (7 slots, upgrades, sets); old body + head sum without it
    let armor = 0;
    if (gear && typeof gear.armor === 'number' && gear.armor === gear.armor) armor = gear.armor > 0 ? gear.armor : 0;
    else {
      const eq = p.equip;
      if (eq) {
        const body = eq.body ? ITEMS[eq.body] : null, head = eq.head ? ITEMS[eq.head] : null;
        if (body && body.armor > 0) armor += body.armor;
        if (head && head.armor > 0) armor += head.armor;
      }
    }
    // v5 H2 (§22.10): the rune magic may raise armour and its cap (Winterhaut, Gletscher-Avatar)
    if (mg && typeof mg.armorMod === 'function') {
      const a = CMB_num(mg.armorMod(armor), -1);
      armor = a >= 0 ? (a < 0.95 ? a : 0.95) : Math.min(armor, CMB_ARMOR_CAP);
    } else armor = Math.min(armor, CMB_ARMOR_CAP);
    dmg *= 1 - armor;
    if (!(dmg > 0)) dmg = 0;

    // v5 H3 (§22.10): Dornen-Aura (reflect, leech, mana) first, then the Frostschild absorbs; the remainder hurts
    if (mg && typeof mg.absorbHit === 'function') {
      const v = CMB_num(mg.absorbHit(dmg, source, dirX, dirZ), dmg);
      dmg = v > 0 ? v : 0;
    }

    // knockback (before the damage: a killing blow still shoves the body)
    const kb = source && source.def ? CMB_num(source.def.knockback, 2) : 2;
    if (hasDir && kb > 0 && p.vel) {
      const k = clamp(kb * 0.9, 0, 9) * (blocked ? 0.35 : 1);
      p.vel.x -= dirX * k; p.vel.z -= dirZ * k;
      const l = Math.sqrt(p.vel.x * p.vel.x + p.vel.z * p.vel.z);
      if (l > 12) { p.vel.x *= 12 / l; p.vel.z *= 12 / l; }
    }

    if (dmg > 0) {
      p.applyDamage(dmg);
      if (!blocked || dmg >= 4) CMB_sfx('hurt', clamp(0.5 + dmg / 40, 0.5, 1), 0.95 + Math.random() * 0.1);
      const ui = G.ui;
      if (ui && typeof ui.flashDamage === 'function') ui.flashDamage();
      if (dmg >= 1) CMB_float(p.pos.x + (Math.random() - 0.5) * 0.3, p.pos.y + 1.95, p.pos.z + (Math.random() - 0.5) * 0.3, '-' + Math.round(dmg), '#ff5a4a');
      if (hasDir && !blocked) this._burstPuffs(p.pos.x + dirX * 0.3, p.pos.y + 1.2, p.pos.z + dirZ * 0.3, 2, CMB_PAL_DUST, 0.16, 0.2);
    }
    return dmg;
  }
}
