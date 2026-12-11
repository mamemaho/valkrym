// VALKRYM — 65-magic.js (v5, CONTRACT §22.8)
// RuneMagicSystem (G.magic): talent trees (points derived from the level), spell ranks bought with tomes, the rune staff
// with sockets, the 4-slot spell bar on the layout-aware keys Z U G Y, casting (refusal order, mana, cooldowns, GCD),
// all 12 spell effects with the binding formulas, the Frost→Blitz combo „Supraleiter“, overload, mana regeneration,
// timed self effects (Frostschild, Dornen-Aura, Gletscher-Avatar, Rabenschwarm), Seelenband, the raven agents and every
// spell FX. All FX objects are pooled, built once in init() (drawn once at a tiny scale to warm the shaders up) and
// additive / emissive — no lights. No allocation per frame in the hot paths.
// TAG for private top-level helpers: MAG_

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Tuning (FX only; every gameplay number lives in core: MAGIC / SPELLS / TALENTS)
// ─────────────────────────────────────────────────────────────────────────────────────────────
const MAG_BEAMS = 6;
const MAG_BEAM_PTS = 12;                 // points per strand
const MAG_BEAM_LIFE = 0.18;
const MAG_LANCES = 10;
const MAG_RINGS = 4;
const MAG_FLASHES = 8;
const MAG_SHARDS = 200;
const MAG_SPARKS = 160;
const MAG_ZONES = 2;
const MAG_RAVENS = 8;
const MAG_THORNS = 12;
const MAG_CHAIN_MAX = 16;                // creatures one chain lightning can touch
const MAG_CULL = 150;                    // FX farther than this from the player are hidden
const MAG_SOFT_AIM = 1.5;                // soft aim: body centre within 1.5 m of the camera ray
const MAG_WARN_GAP = 1.0;                // the same refusal text at most once per second
const MAG_ABSORB_COLOR = '#9fe0ff';
const MAG_SUPER_COLOR = '#bfe9ff';
const MAG_OVERLOAD_COLOR = '#ffd35a';
const MAG_HEAL_COLOR = '#8fdc7a';
const MAG_ELEM_CSS = { lightning: '#ffe27a', frost: '#8fd8ff', nature: '#9fe08a' };
const MAG_EFFECT_INFO = {
  shield: { name: 'Frostschild', color: '#8fd8ff', icon: 'spell_shield' },
  thorns: { name: 'Dornen-Aura', color: '#9fffb0', icon: 'spell_thorns' },
  avatar: { name: 'Gletscher-Avatar', color: '#bfe6ff', icon: 'spell_avatar' },
  ravens: { name: 'Rabenschwarm', color: '#b9a8ff', icon: 'spell_ravens' },
  wolves: { name: 'Geisterwölfe', color: '#9fffe0', icon: 'spell_wolves' }
};
const MAG_TXT = {
  notLearned: 'Du hast diesen Zauber nicht erlernt.',
  build: 'Im Baumodus kannst du nicht zaubern.',
  boat: 'Vom Boot aus kannst du nicht zaubern.',
  water: 'Im Wasser kannst du nicht zaubern.',
  noStaff: 'Ohne Runenstab kannst du keine Zauber wirken.',
  mana: 'Nicht genug Mana.',
  unknownTalent: 'Unbekanntes Talent.',
  maxed: 'Bereits gemeistert.',
  points: 'Keine Talentpunkte frei.',
  unknownSpell: 'Unbekannter Zauber.',
  spellNotLearned: 'Zauber noch nicht erlernt.',
  maxRank: 'Höchster Rang erreicht.',
  noStaffEquipped: 'Kein Runenstab angelegt.',
  noStaffSlot: 'In diesem Platz liegt kein Runenstab.',
  bagStaff: 'Kein Platz im Gepäck für Stab und Runen.',
  bag: 'Kein Platz im Gepäck.',
  scholarSocket: 'Nur beim Runen-Gelehrten in Kattegat kannst du Runen sockeln.',
  scholarRespec: 'Nur der Runen-Gelehrte kann deine Talente zurücksetzen.',
  badSocket: 'Ungültiger Sockel.',
  socketFull: 'Der Sockel ist bereits belegt.',
  socketEmpty: 'Der Sockel ist leer.',
  unknownRune: 'Unbekannte Rune.',
  nothingSpent: 'Du hast keine Talentpunkte verteilt.',
  loadReset: 'Deine Runen-Talente wurden zurückgesetzt (zu wenige Talentpunkte).',
  overload: 'Überladung!',
  superconduct: 'Supraleiter!',
  mounted: 'Im Sattel hält dieser Zauber nicht – steig zuerst ab.'
};
const MAG_SELF_BUFF = { shield: true, thorns: true, avatar: true };   // v5 saddle refusal list — unused since v6 (§23.11), kept for reference
const MAG_RAVEN_AHEAD = 1.6;             // final fix: raven orbit centre, metres ahead of the player (away from the camera)
const MAG_RAVEN_FADE0 = 1.8, MAG_RAVEN_FADE1 = 3.6;   // ravens shrink to nothing between these camera distances
const MAG_SUPER_IMMUNE = 2.0;            // final fix: s a creature is immune to a further Supraleiter after one

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Scratch objects + tiny helpers
// ─────────────────────────────────────────────────────────────────────────────────────────────
const MAG_v1 = new THREE.Vector3();
const MAG_v2 = new THREE.Vector3();
const MAG_v3 = new THREE.Vector3();
const MAG_v4 = new THREE.Vector3();
const MAG_v5 = new THREE.Vector3();
const MAG_q1 = new THREE.Quaternion();
const MAG_q2 = new THREE.Quaternion();
const MAG_m4 = new THREE.Matrix4();
const MAG_scl = new THREE.Vector3();
const MAG_col = new THREE.Color();
const MAG_X = new THREE.Vector3(1, 0, 0);
const MAG_Y = new THREE.Vector3(0, 1, 0);
const MAG_Z = new THREE.Vector3(0, 0, 1);
const MAG_ZERO_M4 = new THREE.Matrix4().makeScale(0, 0, 0);
const MAG_sfxOpt = { volume: 1, pitch: 1, pos: null };
const MAG_sfxPos = new THREE.Vector3();
const MAG_floatRing = [];
let MAG_floatNext = 0;
const MAG_HAS = Object.prototype.hasOwnProperty;

function MAG_num(v, def) { return typeof v === 'number' && v === v && v !== Infinity && v !== -Infinity ? v : def; }
function MAG_has(obj, k) { return !!obj && typeof k === 'string' && MAG_HAS.call(obj, k); }

// one-shot sound; (x, y, z) optional world position
function MAG_sfx(name, volume, pitch, x, y, z) {
  const a = G.audio;
  if (!a || typeof a.play !== 'function') return false;
  MAG_sfxOpt.volume = volume === undefined ? 1 : volume;
  MAG_sfxOpt.pitch = pitch === undefined ? 1 : pitch;
  MAG_sfxOpt.pos = x === undefined ? null : MAG_sfxPos.set(x, y, z);
  try { return !!a.play(name, MAG_sfxOpt); } catch (e) { return false; }
}

function MAG_notify(text, kind) {
  const ui = G.ui;
  if (ui && typeof ui.notify === 'function' && text) ui.notify(text, kind || 'info');
}

function MAG_float(x, y, z, text, color) {
  const ui = G.ui;
  if (!ui || typeof ui.floatText !== 'function') return;
  if (!(x === x) || !(y === y) || !(z === z)) return;
  if (MAG_floatRing.length < 12) MAG_floatRing.push(new THREE.Vector3());
  MAG_floatNext = (MAG_floatNext + 1) % MAG_floatRing.length;
  ui.floatText(MAG_floatRing[MAG_floatNext].set(x, y, z), text, color);
}

function MAG_shake(amount) {
  const p = G.player;
  if (p && typeof p.shake === 'function' && amount > 0) p.shake(amount);
}

// German decimal: 3.25 → „3,3“ (d decimals)
function MAG_dec(v, d) { return (Math.round(MAG_num(v, 0) * 10) / 10).toFixed(d === undefined ? 1 : d).replace('.', ','); }

function MAG_roman(r) {
  const n = MAGIC.RANK_NAMES || ['I', 'II', 'III', 'IV'];
  return n[clamp(Math.round(r) || 1, 1, 4) - 1] || 'I';
}

// value of a SPELLS field for rank r (1..4): number or 4-array
function MAG_rv(v, r) {
  if (Array.isArray(v)) return MAG_num(v[clamp(r, 1, v.length) - 1], 0);
  return MAG_num(v, 0);
}

function MAG_craftLevel() {
  const c = G.craft;
  const L = c ? Math.floor(MAG_num(c.level, 1)) : 1;
  return L >= 1 ? L : 1;
}

// alive creature (also unconscious), wild, not the spirit wolves / companions
function MAG_directOk(c) {
  return !!c && typeof c === 'object' && c.alive !== false && c.state !== 'dead' && !c.tamed && !c.transient && !!c.pos && !!c.def &&
    c !== (G.player && G.player.mount);
}
// targets picked automatically (chain jumps, AoE, storm, ravens, thorns): additionally conscious
function MAG_autoOk(c) { return MAG_directOk(c) && c.state !== 'unconscious'; }

function MAG_rad(c) { const r = c.rad > 0 ? c.rad : (c.def && c.def.radius > 0 ? c.def.radius : 0.6); return r; }
function MAG_hgt(c) { const h = c.hgt > 0 ? c.hgt : (c.def && c.def.height > 0 ? c.def.height : 1.4); return h; }
function MAG_bodyY(c) { return c.pos.y + (c.state === 'unconscious' ? MAG_rad(c) * 0.7 : MAG_hgt(c) * 0.55); }

function MAG_ground(x, z) {
  const w = G.world;
  let h = w && typeof w.getHeight === 'function' ? MAG_num(w.getHeight(x, z), 0) : 0;
  const b = G.building;
  if (b && b.pieces && b.pieces.length && typeof b.getFloorHeight === 'function') {
    const f = MAG_num(b.getFloorHeight(x, z, h + 3), -Infinity);
    if (f > h && f < h + 6) h = f;
  }
  return h;
}

// ── procedural textures (white on transparent; colour comes from the material) ──────────────
// Elder-Futhark-like glyphs: line lists in a unit box (y down)
const MAG_GLYPHS = [
  [0.2, 0, 0.2, 1, 0.2, 0.15, 0.7, 0.35, 0.2, 0.45, 0.7, 0.65],
  [0.2, 1, 0.2, 0, 0.2, 0, 0.7, 0.35, 0.7, 0.35, 0.7, 1],
  [0.25, 0, 0.25, 1, 0.25, 0.3, 0.65, 0.5, 0.65, 0.5, 0.25, 0.7],
  [0.25, 0, 0.25, 1, 0.25, 0, 0.65, 0.25, 0.65, 0.25, 0.25, 0.5, 0.25, 0.5, 0.65, 1],
  [0.65, 0, 0.25, 0.5, 0.25, 0.5, 0.65, 1],
  [0.2, 0, 0.8, 1, 0.8, 0, 0.2, 1],
  [0.25, 0, 0.25, 1, 0.7, 0, 0.7, 1, 0.25, 0.35, 0.7, 0.6],
  [0.45, 0, 0.45, 1, 0.25, 0.35, 0.65, 0.6],
  [0.45, 0, 0.45, 1, 0.45, 0, 0.2, 0.3, 0.45, 0, 0.7, 0.3],
  [0.25, 0, 0.25, 1, 0.25, 0, 0.65, 0.25, 0.65, 0.25, 0.25, 0.5, 0.25, 0.5, 0.65, 0.75, 0.65, 0.75, 0.25, 1],
  [0.2, 0, 0.2, 1, 0.7, 0, 0.7, 1, 0.2, 0, 0.7, 0.45, 0.7, 0, 0.2, 0.45],
  [0.6, 0, 0.3, 0.4, 0.3, 0.4, 0.6, 0.6, 0.6, 0.6, 0.3, 1],
  [0.45, 0, 0.45, 1, 0.45, 0.4, 0.15, 0, 0.45, 0.4, 0.75, 0],
  [0.45, 0, 0.15, 0.4, 0.15, 0.4, 0.45, 0.8, 0.45, 0.8, 0.75, 0.4, 0.75, 0.4, 0.45, 0, 0.15, 1, 0.45, 0.8, 0.75, 1, 0.45, 0.8]
];

function MAG_drawGlyph(ctx, g, x, y, s) {
  ctx.beginPath();
  for (let i = 0; i + 3 < g.length; i += 4) {
    ctx.moveTo(x + (g[i] - 0.45) * s, y + (g[i + 1] - 0.5) * s);
    ctx.lineTo(x + (g[i + 2] - 0.45) * s, y + (g[i + 3] - 0.5) * s);
  }
  ctx.stroke();
}

function MAG_tex(w, h, draw) {
  const t = makeCanvasTexture(w, h, draw);
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

function MAG_makeTextures() {
  const T = {};
  T.glow = MAG_tex(128, 128, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.18, 'rgba(255,255,255,0.85)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.28)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  });
  T.ring = MAG_tex(256, 256, (ctx, w, h) => {
    const cx = w / 2, cy = h / 2, R = w / 2;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.62, 'rgba(255,255,255,0)');
    g.addColorStop(0.82, 'rgba(255,255,255,0.35)');
    g.addColorStop(0.91, 'rgba(255,255,255,1)');
    g.addColorStop(0.95, 'rgba(255,255,255,0.6)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
    for (let i = 0; i < 16; i++) {
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(i / 16 * Math.PI * 2);
      MAG_drawGlyph(ctx, MAG_GLYPHS[i % MAG_GLYPHS.length], 0, -R * 0.74, R * 0.1);
      ctx.restore();
    }
  });
  T.circle = MAG_tex(512, 512, (ctx, w, h) => {
    const cx = w / 2, cy = h / 2, R = w / 2 - 4;
    const soft = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
    soft.addColorStop(0, 'rgba(255,255,255,0.10)');
    soft.addColorStop(0.7, 'rgba(255,255,255,0.05)');
    soft.addColorStop(0.92, 'rgba(255,255,255,0.18)');
    soft.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = soft; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,1)'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const circ = (r, lw, a) => { ctx.globalAlpha = a; ctx.lineWidth = lw; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke(); };
    circ(R * 0.97, 5, 1); circ(R * 0.92, 2, 0.8); circ(R * 0.70, 3, 0.9); circ(R * 0.66, 1.5, 0.6); circ(R * 0.30, 2.5, 0.8);
    ctx.globalAlpha = 1; ctx.lineWidth = 4;
    for (let i = 0; i < 24; i++) {
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(i / 24 * Math.PI * 2);
      MAG_drawGlyph(ctx, MAG_GLYPHS[(i * 5) % MAG_GLYPHS.length], 0, -R * 0.81, R * 0.13);
      ctx.restore();
    }
    // inner star of Odin's knots
    ctx.lineWidth = 2.5; ctx.globalAlpha = 0.85;
    ctx.beginPath();
    for (let i = 0; i <= 9; i++) {
      const a = (i * 4 / 9) * Math.PI * 2 - Math.PI / 2;
      const x = cx + Math.cos(a) * R * 0.64, y = cy + Math.sin(a) * R * 0.64;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.globalAlpha = 1; ctx.lineWidth = 3.5;
    for (let i = 0; i < 6; i++) {
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(i / 6 * Math.PI * 2 + 0.3);
      MAG_drawGlyph(ctx, MAG_GLYPHS[(i * 3 + 1) % MAG_GLYPHS.length], 0, -R * 0.47, R * 0.11);
      ctx.restore();
    }
  });
  T.hex = makeCanvasTexture(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2;
    const s = 16, hh = s * Math.sqrt(3);
    for (let row = -1; row < h / hh + 2; row++) {
      for (let col = -1; col < w / (s * 3) + 2; col++) {
        const x0 = col * s * 3 + (row % 2 ? s * 1.5 : 0), y0 = row * hh / 2;
        ctx.beginPath();
        for (let k = 0; k <= 6; k++) {
          const a = k / 6 * Math.PI * 2;
          const x = x0 + Math.cos(a) * s, y = y0 + Math.sin(a) * s;
          if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    }
    ctx.lineWidth = 2.4; ctx.strokeStyle = 'rgba(255,255,255,1)';
    for (let i = 0; i < 10; i++) MAG_drawGlyph(ctx, MAG_GLYPHS[i % MAG_GLYPHS.length], 14 + i * 25, h * (i % 2 ? 0.3 : 0.7), 15);
  });
  T.thorn = MAG_tex(64, 128, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, h, 0, 0);
    g.addColorStop(0, 'rgba(255,255,255,0.15)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.95)');
    g.addColorStop(1, 'rgba(255,255,255,1)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(w * 0.5, 2);
    ctx.quadraticCurveTo(w * 0.62, h * 0.55, w * 0.78, h - 4);
    ctx.lineTo(w * 0.22, h - 4);
    ctx.quadraticCurveTo(w * 0.4, h * 0.55, w * 0.5, 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath(); ctx.moveTo(w * 0.36, h * 0.62); ctx.lineTo(w * 0.08, h * 0.45); ctx.lineTo(w * 0.4, h * 0.72); ctx.fill();
    ctx.beginPath(); ctx.moveTo(w * 0.64, h * 0.42); ctx.lineTo(w * 0.94, h * 0.28); ctx.lineTo(w * 0.62, h * 0.52); ctx.fill();
  });
  T.cloud = MAG_tex(128, 128, (ctx, w, h) => {
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * Math.PI * 2, d = Math.random() * w * 0.26;
      const x = w / 2 + Math.cos(a) * d, y = h / 2 + Math.sin(a) * d * 0.7, r = w * (0.14 + Math.random() * 0.16);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      const v = 150 + Math.floor(Math.random() * 70);
      g.addColorStop(0, 'rgba(' + v + ',' + v + ',' + (v + 12) + ',0.55)');
      g.addColorStop(1, 'rgba(' + v + ',' + v + ',' + (v + 12) + ',0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }
  });
  T.column = MAG_tex(64, 128, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, h, 0, 0);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.45)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 9; i++) {
      ctx.fillStyle = 'rgba(0,0,0,' + (0.25 + Math.random() * 0.5) + ')';
      ctx.fillRect(Math.random() * w, 0, 2 + Math.random() * 5, h);
    }
    ctx.globalCompositeOperation = 'source-over';
  });
  T.ribbon = MAG_tex(16, 64, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.22, 'rgba(255,255,255,0.18)');
    g.addColorStop(0.4, 'rgba(255,255,255,0.85)');
    g.addColorStop(0.5, 'rgba(255,255,255,1)');
    g.addColorStop(0.6, 'rgba(255,255,255,0.85)');
    g.addColorStop(0.78, 'rgba(255,255,255,0.18)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  });
  T.trail = MAG_tex(64, 128, (ctx, w, h) => {
    // canvas top = tail (faded), bottom = the lance head (bright); soft across
    const gx = ctx.createLinearGradient(0, 0, w, 0);
    gx.addColorStop(0, 'rgba(255,255,255,0)');
    gx.addColorStop(0.5, 'rgba(255,255,255,1)');
    gx.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gx; ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'destination-in';
    const gy = ctx.createLinearGradient(0, 0, 0, h);
    gy.addColorStop(0, 'rgba(0,0,0,0)');
    gy.addColorStop(0.75, 'rgba(0,0,0,0.6)');
    gy.addColorStop(1, 'rgba(0,0,0,1)');
    ctx.fillStyle = gy; ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'source-over';
  });
  T.softDisc = MAG_tex(128, 128, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.6, 'rgba(255,255,255,0.8)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  });
  return T;
}

function MAG_addMat(opts) {
  return new THREE.MeshBasicMaterial(Object.assign({ color: 0xffffff, transparent: true, opacity: 1, blending: THREE.AdditiveBlending,
    depthWrite: false, fog: false, toneMapped: false }, opts));
}
function MAG_spriteMat(map, color) {
  return new THREE.SpriteMaterial({ map, color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false,
    fog: false, toneMapped: false });
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Additive particles (shards, sparks): one InstancedMesh each; colour fades to black (invisible when additive)
// ─────────────────────────────────────────────────────────────────────────────────────────────
const MAG_PS = 16;   // px py pz | vx vy vz | life max size | r g b | grav drag ground stretch

class MAG_Pool {
  constructor(max, geo, name) {
    this.max = max;
    this.d = new Float32Array(max * MAG_PS);
    this.alive = 0;
    this.cursor = 0;
    this.hi = 0;                       // highest slot index ever used (+1)
    const mat = MAG_addMat({});
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.name = name;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false; this.mesh.receiveShadow = false;
    this.mesh.renderOrder = 5;
    MAG_col.setHex(0x000000);
    for (let i = 0; i < max; i++) { this.mesh.setMatrixAt(i, MAG_ZERO_M4); this.mesh.setColorAt(i, MAG_col); }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) { this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage); this.mesh.instanceColor.needsUpdate = true; }
    this.mesh.visible = false;
  }

  spawn(x, y, z, vx, vy, vz, size, life, hex, grav, drag, ground, stretch) {
    const d = this.d, max = this.max;
    let i = this.cursor, found = -1;
    for (let k = 0; k < max; k++) {
      if (d[i * MAG_PS + 6] <= 0) { found = i; break; }
      i = (i + 1) % max;
    }
    if (found < 0) found = this.cursor; else this.alive++;
    this.cursor = (found + 1) % max;
    if (found + 1 > this.hi) this.hi = found + 1;
    const o = found * MAG_PS;
    d[o] = x; d[o + 1] = y; d[o + 2] = z;
    d[o + 3] = vx; d[o + 4] = vy; d[o + 5] = vz;
    d[o + 6] = life; d[o + 7] = life; d[o + 8] = size;
    MAG_col.setHex(hex);
    d[o + 9] = MAG_col.r; d[o + 10] = MAG_col.g; d[o + 11] = MAG_col.b;
    d[o + 12] = grav; d[o + 13] = drag; d[o + 14] = ground; d[o + 15] = stretch;
    this.mesh.visible = true;
  }

  update(dt) {
    if (this.alive <= 0) return;
    const d = this.d, mesh = this.mesh, hi = this.hi;
    // particles that fly right past the camera shrink away (no screen-filling white streaks, e.g. the avatar burst)
    const ce = G.camera && G.camera.matrixWorld ? G.camera.matrixWorld.elements : null;
    const cx = ce ? ce[12] : 1e9, cy = ce ? ce[13] : 1e9, cz = ce ? ce[14] : 1e9;
    let alive = 0;
    for (let i = 0; i < hi; i++) {
      const o = i * MAG_PS;
      let life = d[o + 6];
      if (life <= 0) continue;
      life -= dt;
      let y = d[o + 1];
      if (life > 0 && y < d[o + 14]) life = 0;                // fell through its floor (rain / shards)
      if (life <= 0) {
        d[o + 6] = 0;
        mesh.setMatrixAt(i, MAG_ZERO_M4);
        continue;
      }
      d[o + 6] = life;
      alive++;
      const keep = d[o + 13] > 0 ? Math.exp(-d[o + 13] * dt) : 1;
      const vx = d[o + 3] * keep, vy = d[o + 4] * keep - d[o + 12] * dt, vz = d[o + 5] * keep;
      const x = d[o] + vx * dt, z = d[o + 2] + vz * dt;
      y += vy * dt;
      d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = vx; d[o + 4] = vy; d[o + 5] = vz;
      const u = life / d[o + 7];                             // 1 → 0
      let s = d[o + 8] * (0.35 + 0.65 * u);
      const ex = x - cx, ey = y - cy, ez = z - cz, c2 = ex * ex + ey * ey + ez * ez;
      if (c2 < 4) s *= c2 < 0.49 ? 0 : (Math.sqrt(c2) - 0.7) / 1.3;
      const sp = Math.sqrt(vx * vx + vy * vy + vz * vz);
      if (sp > 1e-3) MAG_q1.setFromUnitVectors(MAG_Z, MAG_v5.set(vx / sp, vy / sp, vz / sp)); else MAG_q1.identity();
      MAG_scl.set(s, s, s * (1 + sp * d[o + 15]));
      mesh.setMatrixAt(i, MAG_m4.compose(MAG_v5.set(x, y, z), MAG_q1, MAG_scl));
      const k = u < 0.6 ? u / 0.6 : 1;
      MAG_col.setRGB(d[o + 9] * k, d[o + 10] * k, d[o + 11] * k);
      mesh.setColorAt(i, MAG_col);
    }
    this.alive = alive;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    if (alive === 0) { mesh.visible = false; this.hi = 0; this.cursor = 0; }
  }

  clear() {
    const d = this.d;
    for (let i = 0; i < this.max; i++) { d[i * MAG_PS + 6] = 0; this.mesh.setMatrixAt(i, MAG_ZERO_M4); }
    this.alive = 0; this.hi = 0; this.cursor = 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.visible = false;
  }
}

// ── fallback raven (used only while Models.createRaven is missing) ────────────────────────────
let MAG_ravenKit = null;
function MAG_fallbackRaven() {
  if (!MAG_ravenKit) {
    const body = new THREE.OctahedronGeometry(1, 0);
    body.scale(0.11, 0.1, 0.3);
    const wing = new THREE.BufferGeometry();
    wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.12, 0.46, 0.02, -0.04, 0, 0, -0.14, 0.46, 0.02, -0.04,
      0.3, 0.01, -0.2, 0, 0, -0.14], 3));
    wing.computeVertexNormals();
    MAG_ravenKit = {
      body, wing,
      mat: new THREE.MeshBasicMaterial({ color: 0x15121c, side: THREE.DoubleSide }),
      eye: new THREE.SpriteMaterial({ color: 0xdff4ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
        toneMapped: false }),
      glow: null
    };
  }
  const K = MAG_ravenKit;
  const group = new THREE.Group();
  group.name = 'magic:ravenFallback';
  const b = new THREE.Mesh(K.body, K.mat);
  const wl = new THREE.Mesh(K.wing, K.mat), wr = new THREE.Mesh(K.wing, K.mat);
  wr.scale.x = -1;
  const pl = new THREE.Group(), pr = new THREE.Group();
  pl.add(wl); pr.add(wr);
  const eye = new THREE.Sprite(K.eye);
  eye.scale.set(0.12, 0.12, 1); eye.position.set(0, 0.05, 0.26);
  group.add(b, pl, pr, eye);
  return {
    group,
    update(dt, t, o) {
      const f = o && o.dive ? 0.25 : 1;
      const a = Math.sin(t * 13) * 0.75 * f + (o && o.dive ? 0.7 : 0.1);
      pl.rotation.z = a; pr.rotation.z = -a;
    }
  };
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// RuneMagicSystem
// ─────────────────────────────────────────────────────────────────────────────────────────────
class RuneMagicSystem {
  constructor() {
    // ── contract state ──────────────────────────────────────────────────────────────────────
    this.talents = {};
    this.spellRanks = {};
    this.bar = [null, null, null, null];
    this.staff = null;
    this.respecs = 0;
    this.cooldowns = {};
    this._cdMax = {};
    this._spellIds = Object.keys(SPELLS);
    for (let i = 0; i < this._spellIds.length; i++) { this.cooldowns[this._spellIds[i]] = 0; this._cdMax[this._spellIds[i]] = 0; }
    this.gcd = 0;
    this.stats = {};
    for (const k in MAGIC.BASE) this.stats[k] = MAGIC.BASE[k];
    this.effects = {
      shield: { left: 0, total: 0, absorb: 0, max: 0, rank: 1 },
      thorns: { left: 0, total: 0, reflect: 0, rank: 1 },
      avatar: { left: 0, total: 0, rank: 1 },
      ravens: { left: 0, total: 0, n: 0, rank: 1, dmg: 0, heal: 0 }
    };

    // ── private ─────────────────────────────────────────────────────────────────────────────
    this._time = 0;
    this._ready = false;
    this._lanceGap = 0;                // avatar: lances at least SPELLS.avatar.lanceGap (0.4 s) apart
    this._wolvesTotal = 0;
    this._thornsHitT = -100;
    this._warnAt = {};
    this._soulT = 0;                   // Seelenband tick
    this._ravenHealT = 0;
    this._inCombat = false;
    this._combatT = 0;
    this._chk = { code: '', reason: '', cost: 0, rank: 0, avLance: false };
    this._slot = { spell: null, rank: 0, cd: 0, cdMax: 0, cost: 0, affordable: false, usable: false };
    this._effList = [];
    this._effPool = [];
    for (let i = 0; i < 5; i++) this._effPool.push({ id: '', name: '', left: 0, total: 0, color: '', icon: '' });
    this._castEvt = { id: '', rank: 0, x: 0, y: 0, z: 0 };
    this._superEvt = { creature: null, x: 0, y: 0, z: 0, dmg: 0 };
    this._hitOpts = { elem: 'lightning', crit: false, knockback: 0, dirX: 0, dirZ: 0, stun: 0, float: true };
    this._swOpts = { dmg: 0, knock: 0, elem: 'lightning', stun: 0, exclude: null, minFall: 0.5, crit: false };
    this._statusSlow = { k: 0.5, t: 5 };
    this._statusChill = { t: 5 };
    this._healOpts = { float: false };
    this._aim = { x: 0, y: 0, z: 0, dist: 0, kind: 'sky', creature: null };
    this._seg = { x: 0, y: 0, z: 0, dist: 0, kind: 'sky', creature: null };
    this._fbRes = { killed: false, knockedOut: false, amount: 0, crit: false };
    this._superRes = { killed: false, knockedOut: false, amount: 0, banished: false, crit: false };   // Supraleiter hit (survives the burst)
    this._hand = new THREE.Vector3();
    this._swHits = [];

    // chain lightning sequencing (no timers outside update)
    this._chain = { active: false, t: 0, k: 0, jumps: 0, dmg: 0, falloff: 0.8, rank: 1, x: 0, y: 0, z: 0, prev: null, hit: [], fx: 1 };

    // FX (built in init)
    this._root = null;
    this._T = null;
    this._beams = [];
    this._lances = [];
    this._rings = [];
    this._flashes = [];
    this._zones = [];
    this._shards = null;
    this._sparks = null;
    this._cloud = null;
    this._bubble = null;
    this._thorns = null;
    this._healFx = null;
    this._superFx = null;
    this._nova = null;
    this._ravens = [];
    this._ravenOpts = { flap: 1, dive: false };
    this._ice = null;
    this._iceOn = false;
    this._iceFadeT = 0;
    this._warm = 0;
    this._warmList = [];
    this._frostMistT = 0;
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // init
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  init() {
    if (this._ready) return;
    const root = new THREE.Group();
    root.name = 'magic';
    this._root = root;
    try { this._buildFx(root); }
    catch (err) { console.error('[Magic] building the spell effects failed:', err); }
    if (G.scene) G.scene.add(root);

    // Gletscher-Avatar look on the player (30-models)
    if (typeof Models !== 'undefined' && Models && typeof Models.iceArmorLook === 'function' && G.player && G.player.model) {
      try { this._ice = Models.iceArmorLook(G.player.model) || null; } catch (e) { this._ice = null; }
    }

    const ev = G.events;
    if (ev) {
      ev.on('playerDied', () => this._onDeath());
      ev.on('loaded', () => { this._clearDynamic(false); this._recompute(); });   // v6: P.gear is restored by then (also saves without 'magic')
      // v6 (§23.11): gear changes feed maxMana / allDmg / regenMult (current mana clamps on the next player update)
      ev.on('gearChanged', () => this._recompute());
    }
    this._recompute();
    this._startWarm();
    this._ready = true;
  }

  // ── FX construction ────────────────────────────────────────────────────────────────────────
  _buildFx(root) {
    const T = MAG_makeTextures();
    this._T = T;
    const flat = new THREE.PlaneGeometry(2, 2);
    flat.rotateX(-Math.PI / 2);

    // beams: 3 jagged strands (LineSegments) + a camera-facing glow ribbon + 2 end sprites
    const segVerts = (MAG_BEAM_PTS - 1) * 2;
    const ribIdx = [];
    for (let k = 0; k < MAG_BEAM_PTS - 1; k++) {
      const a = k * 2;
      ribIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    const ribUv = new Float32Array(MAG_BEAM_PTS * 4);
    for (let k = 0; k < MAG_BEAM_PTS; k++) {
      ribUv[k * 4] = k / (MAG_BEAM_PTS - 1); ribUv[k * 4 + 1] = 0;
      ribUv[k * 4 + 2] = k / (MAG_BEAM_PTS - 1); ribUv[k * 4 + 3] = 1;
    }
    for (let i = 0; i < MAG_BEAMS; i++) {
      const pos = new Float32Array(3 * segVerts * 3);
      const geo = new THREE.BufferGeometry();
      const attr = new THREE.BufferAttribute(pos, 3);
      attr.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('position', attr);
      const mat = new THREE.LineBasicMaterial({ color: 0xcfe8ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
        depthWrite: false, fog: false, toneMapped: false });
      const line = new THREE.LineSegments(geo, mat);
      line.name = 'magic:beam'; line.frustumCulled = false; line.renderOrder = 6; line.visible = false;

      const rpos = new Float32Array(MAG_BEAM_PTS * 2 * 3);
      const rgeo = new THREE.BufferGeometry();
      const rattr = new THREE.BufferAttribute(rpos, 3);
      rattr.setUsage(THREE.DynamicDrawUsage);
      rgeo.setAttribute('position', rattr);
      rgeo.setAttribute('uv', new THREE.BufferAttribute(ribUv, 2));
      rgeo.setIndex(ribIdx);
      const rmat = MAG_addMat({ map: T.ribbon, color: 0xffe9a8, opacity: 0, side: THREE.DoubleSide });
      const ribbon = new THREE.Mesh(rgeo, rmat);
      ribbon.name = 'magic:beamGlow'; ribbon.frustumCulled = false; ribbon.renderOrder = 5; ribbon.visible = false;

      const smat = MAG_spriteMat(T.glow, 0xffe27a);
      const s0 = new THREE.Sprite(smat), s1 = new THREE.Sprite(smat);
      s0.visible = false; s1.visible = false; s0.renderOrder = 6; s1.renderOrder = 6;
      s0.frustumCulled = false; s1.frustumCulled = false;
      root.add(line, ribbon, s0, s1);
      this._beams.push({ line, pos, attr, mat, ribbon, rpos, rattr, rmat, s0, s1, smat, pts: new Float32Array(MAG_BEAM_PTS * 3),
        active: false, t: 0, life: MAG_BEAM_LIFE, jag: 0, ax: 0, ay: 0, az: 0, bx: 0, by: 0, bz: 0, amp: 0.3, arc: 0, width: 0.2,
        strands: 2, endS: 1, born: 0 });
      this._warmList.push(line, ribbon, s0, s1);
    }

    // ice lances: elongated octahedron core + camera-rolled trail plane + head glow
    const lanceGeo = new THREE.OctahedronGeometry(1, 0);
    lanceGeo.scale(0.13, 0.13, 0.95);
    const lanceMat = MAG_addMat({ color: 0xd2f2ff, opacity: 1 });
    const trailGeo = new THREE.PlaneGeometry(1, 1);
    trailGeo.rotateX(-Math.PI / 2);
    trailGeo.translate(0, 0, -0.5);
    const trailMat = MAG_addMat({ map: T.trail, color: 0x7fcfff, opacity: 0.85, side: THREE.DoubleSide });
    const headMat = MAG_spriteMat(T.glow, 0xbfeaff);
    headMat.opacity = 0.9;
    for (let i = 0; i < MAG_LANCES; i++) {
      const grp = new THREE.Group();
      grp.name = 'magic:lance';
      const core = new THREE.Mesh(lanceGeo, lanceMat);
      core.frustumCulled = false; core.renderOrder = 5;
      const trail = new THREE.Mesh(trailGeo, trailMat);
      trail.frustumCulled = false; trail.renderOrder = 4;
      const head = new THREE.Sprite(headMat);
      head.frustumCulled = false; head.renderOrder = 6;
      head.position.z = 0.6;
      grp.add(core, trail, head);
      grp.visible = false;
      root.add(grp);
      this._lances.push({ grp, core, trail, head, active: false, x: 0, y: 0, z: 0, ux: 0, uy: 0, uz: 1, speed: 38, life: 0, dmg: 0, rank: 1,
        fx: 1, age: 0 });
      this._warmList.push(grp);
    }

    // rings (nova, superconductor, shield burst, storm strike, …)
    for (let i = 0; i < MAG_RINGS; i++) {
      const mat = MAG_addMat({ map: T.ring, color: 0xcfe8ff, opacity: 0, side: THREE.DoubleSide, polygonOffset: true,
        polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      const mesh = new THREE.Mesh(flat, mat);
      mesh.name = 'magic:ring'; mesh.frustumCulled = false; mesh.renderOrder = 4; mesh.visible = false;
      root.add(mesh);
      this._rings.push({ mesh, mat, active: false, t: 0, dur: 0.45, r0: 0.3, r1: 8, op: 1, spin: 0, born: 0 });
      this._warmList.push(mesh);
    }

    // flash sprites (impacts, hand flashes, strike flashes)
    for (let i = 0; i < MAG_FLASHES; i++) {
      const mat = MAG_spriteMat(T.glow, 0xffffff);
      const sp = new THREE.Sprite(mat);
      sp.name = 'magic:flash'; sp.frustumCulled = false; sp.renderOrder = 6; sp.visible = false;
      root.add(sp);
      this._flashes.push({ sp, mat, active: false, t: 0, dur: 0.3, s0: 1, s1: 2, op: 1, born: 0 });
      this._warmList.push(sp);
    }

    // particles
    const shardGeo = new THREE.OctahedronGeometry(1, 0);
    shardGeo.scale(0.32, 0.32, 1.5);
    this._shards = new MAG_Pool(MAG_SHARDS, shardGeo, 'magic:shards');
    const sparkGeo = new THREE.OctahedronGeometry(1, 0);
    sparkGeo.scale(0.22, 0.22, 1);
    this._sparks = new MAG_Pool(MAG_SPARKS, sparkGeo, 'magic:sparks');
    root.add(this._shards.mesh, this._sparks.mesh);
    this._warmList.push(this._shards.mesh, this._sparks.mesh);

    // zone discs (blizzard, storm)
    for (let i = 0; i < MAG_ZONES; i++) {
      const mat = MAG_addMat({ map: T.circle, color: 0x8fd8ff, opacity: 0, side: THREE.DoubleSide, polygonOffset: true,
        polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
      const disc = new THREE.Mesh(flat, mat);
      disc.name = 'magic:zone'; disc.frustumCulled = false; disc.renderOrder = 3; disc.visible = false;
      const holder = new THREE.Group();
      holder.add(disc);
      holder.visible = false;
      root.add(holder);
      this._zones.push({ holder, disc, mat, active: false, kind: '', id: '', x: 0, y: 0, z: 0, r: 8, dur: 5, t: 0, tick: 0.5, tickT: 0,
        ticks: 0, rank: 1, fx: 1, dmg: 0, next: 0.8, rec0: null, rec1: null, sndT: -100, born: 0, acc: 0, strikes: 0 });
      this._warmList.push(holder, disc);
    }

    // storm cloud: dark normal-blended disc + 6 cloud sprites (fog on)
    {
      const grp = new THREE.Group();
      grp.name = 'magic:stormCloud';
      // (fog off: the cloud is a local weather effect that must read against the day sky, also in wide views)
      const dmat = new THREE.MeshBasicMaterial({ map: T.softDisc, color: 0x1a1d24, transparent: true, opacity: 0, depthWrite: false,
        side: THREE.DoubleSide, fog: false });
      const disc = new THREE.Mesh(flat, dmat);
      disc.frustumCulled = false; disc.renderOrder = 3;
      grp.add(disc);
      const smat = new THREE.SpriteMaterial({ map: T.cloud, color: 0x3a3f4c, transparent: true, opacity: 0, depthWrite: false, fog: false });
      const sprites = [];
      for (let i = 0; i < 6; i++) {
        const s = new THREE.Sprite(smat);
        s.frustumCulled = false; s.renderOrder = 3;
        grp.add(s);
        sprites.push(s);
      }
      grp.visible = false;
      root.add(grp);
      this._cloud = { grp, disc, dmat, smat, sprites, k: 0, flash: 0, zone: null, r: 12, fx: 1 };
      this._warmList.push(grp);
    }

    // frost shield bubble (fresnel + hex runes, additive)
    {
      const geo = new THREE.IcosahedronGeometry(1, 3);
      const mat = new THREE.ShaderMaterial({
        uniforms: { map: { value: T.hex }, color: { value: new THREE.Color(0x8fd8ff) }, opacity: { value: 0 }, time: { value: 0 },
          hit: { value: 0 } },
        vertexShader: 'varying vec3 vN; varying vec3 vV; varying vec2 vUv;\n' +
          'void main() { vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal);\n' +
          '  vV = -mv.xyz; gl_Position = projectionMatrix * mv; }',
        fragmentShader: 'uniform sampler2D map; uniform vec3 color; uniform float opacity; uniform float time; uniform float hit;\n' +
          'varying vec3 vN; varying vec3 vV; varying vec2 vUv;\n' +
          'void main() { float f = 1.0 - abs(dot(normalize(vN), normalize(vV))); f = f * f;\n' +
          '  float h = texture2D(map, vUv * vec2(3.0, 2.0) + vec2(time * 0.025, time * 0.012)).r;\n' +
          '  float band = smoothstep(0.85, 1.0, sin(vUv.y * 18.0 - time * 2.4));\n' +
          '  vec3 c = color * (0.05 + f * 1.25 + h * (0.12 + f * 0.85) + band * 0.18 + hit * (0.4 + f));\n' +
          '  gl_FragColor = vec4(c * opacity, 1.0); }',
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = 'magic:shield'; mesh.frustumCulled = false; mesh.renderOrder = 6; mesh.visible = false;
      root.add(mesh);
      this._bubble = { mesh, mat, k: 0, appear: 0, hit: 0, fx: 1 };
      this._warmList.push(mesh);
    }

    // thorns aura: 12 thorn sprites + ground ring
    {
      const grp = new THREE.Group();
      grp.name = 'magic:thorns';
      const sprites = [];
      for (let i = 0; i < MAG_THORNS; i++) {
        const m = MAG_spriteMat(T.thorn, 0x9fffb0);
        m.rotation = (i % 2 ? 0.35 : -0.35) + (i % 3) * 0.2;
        const s = new THREE.Sprite(m);
        s.frustumCulled = false; s.renderOrder = 5;
        grp.add(s);
        sprites.push(s);
      }
      const rmat = MAG_addMat({ map: T.circle, color: 0x6fdc7a, opacity: 0, side: THREE.DoubleSide, polygonOffset: true,
        polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      const ring = new THREE.Mesh(flat, rmat);
      ring.frustumCulled = false; ring.renderOrder = 3;
      grp.add(ring);
      grp.visible = false;
      root.add(grp);
      this._thorns = { grp, sprites, ring, rmat, k: 0, fx: 1 };
      this._warmList.push(grp);
    }

    // heal column + rising rune ring
    {
      const grp = new THREE.Group();
      grp.name = 'magic:heal';
      const cgeo = new THREE.CylinderGeometry(0.85, 1.05, 3.4, 28, 1, true);
      cgeo.translate(0, 1.7, 0);
      const cmat = MAG_addMat({ map: T.column, color: 0x9fffb0, opacity: 0, side: THREE.DoubleSide });
      const col = new THREE.Mesh(cgeo, cmat);
      col.frustumCulled = false; col.renderOrder = 5;
      const rmat = MAG_addMat({ map: T.circle, color: 0xbfffc8, opacity: 0, side: THREE.DoubleSide });
      const ring = new THREE.Mesh(flat, rmat);
      ring.frustumCulled = false; ring.renderOrder = 5;
      grp.add(col, ring);
      grp.visible = false;
      root.add(grp);
      this._healFx = { grp, col, cmat, ring, rmat, active: false, t: 0, dur: 1.35, fx: 1 };
      this._warmList.push(grp);
    }

    // superconductor burst: expanding sphere
    {
      const geo = new THREE.IcosahedronGeometry(1, 2);
      const mat = MAG_addMat({ map: T.glow, color: 0xd8f4ff, opacity: 0 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = 'magic:superconduct'; mesh.frustumCulled = false; mesh.renderOrder = 6; mesh.visible = false;
      root.add(mesh);
      this._superFx = { mesh, mat, active: false, t: 0, r: 4, x: 0, y: 0, z: 0 };
      this._warmList.push(mesh);
    }

    // nova dome: expanding open cylinder of light
    {
      const geo = new THREE.CylinderGeometry(1, 1, 2.2, 40, 1, true);
      geo.translate(0, 1.1, 0);
      const mat = MAG_addMat({ map: T.column, color: 0xcfe8ff, opacity: 0, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = 'magic:nova'; mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.visible = false;
      root.add(mesh);
      this._nova = { mesh, mat, active: false, t: 0, dur: 0.5, r: 8, x: 0, y: 0, z: 0 };
      this._warmList.push(mesh);
    }

    // ravens (30-models; fallback model while it is missing)
    for (let i = 0; i < MAG_RAVENS; i++) {
      let h = null;
      if (typeof Models !== 'undefined' && Models && typeof Models.createRaven === 'function') {
        try { h = Models.createRaven(); } catch (e) { h = null; }
      }
      if (!h || !h.group) h = MAG_fallbackRaven();
      const grp = h.group;
      grp.visible = false;
      grp.traverse((o) => { o.frustumCulled = false; if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
      root.add(grp);
      this._ravens.push({ h, grp, mode: -1, t: 0, ph: i / MAG_RAVENS * Math.PI * 2, rr: 2.2 + ((i * 0.37) % 1), hh: 2.4 + ((i * 0.61) % 1) * 0.6,
        strikeT: 0, tgt: null, sx: 0, sy: 0, sz: 0, ex: 0, ey: 0, ez: 0, x: 0, y: 0, z: 0, px: 0, pz: 0, yaw: 0, scale: 1 });
      this._warmList.push(grp);
    }
  }

  // shader warm-up: every FX object is drawn once at a tiny scale (root shrunk onto the player), then hidden
  _startWarm() {
    if (!this._root) return;
    const p = G.player;
    if (p && p.pos) this._root.position.set(p.pos.x, p.pos.y + 1, p.pos.z);
    this._root.scale.setScalar(0.0005);
    for (let i = 0; i < this._warmList.length; i++) this._warmList[i].visible = true;
    for (let i = 0; i < this._beams.length; i++) { this._beams[i].mat.opacity = 0.01; this._beams[i].rmat.opacity = 0.01; }
    if (this._bubble) this._bubble.mat.uniforms.opacity.value = 0.01;
    if (this._ice && typeof this._ice.setActive === 'function') { try { this._ice.setActive(true); this._iceOn = true; } catch (e) { /* ignore */ } }
    this._warm = 3;
  }

  _endWarm() {
    this._warm = 0;
    if (!this._root) return;
    this._root.position.set(0, 0, 0);
    this._root.scale.setScalar(1);
    for (let i = 0; i < this._warmList.length; i++) this._warmList[i].visible = false;
    // children that stay visible inside their (now hidden) holders
    for (let i = 0; i < this._zones.length; i++) this._zones[i].disc.visible = true;
    for (let i = 0; i < this._beams.length; i++) { this._beams[i].mat.opacity = 0; this._beams[i].rmat.opacity = 0; }
    if (this._bubble) this._bubble.mat.uniforms.opacity.value = 0;
    if (this._shards) this._shards.clear();
    if (this._sparks) this._sparks.clear();
    if (this._iceOn && this.effects.avatar.left <= 0) {
      this._setIce(false);
      const ice = this._ice;
      if (ice && typeof ice.update === 'function') {                  // run its fade-out now: the materials are restored at once
        try { for (let i = 0; i < 16; i++) ice.update(0.1, this._time); } catch (e) { /* ignore */ }
      }
    }
  }

  _setIce(on) {
    on = !!on;
    if (this._iceOn === on) return;
    this._iceOn = on;
    if (!on) this._iceFadeT = 2;                                       // keep stepping the look until its fade-out is done
    const ice = this._ice;
    if (ice && typeof ice.setActive === 'function') { try { ice.setActive(on); } catch (e) { /* ignore */ } }
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // talents
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  pointsTotal() { return Math.max(0, MAG_craftLevel() - 1); }

  pointsSpent() {
    let n = 0;
    for (const id in this.talents) if (MAG_has(TALENTS, id)) n += MAG_num(this.talents[id], 0);
    return n;
  }

  pointsSpentIn(treeId) {
    let n = 0;
    for (const id in this.talents) {
      const t = MAG_has(TALENTS, id) ? TALENTS[id] : null;
      if (t && t.tree === treeId) n += MAG_num(this.talents[id], 0);
    }
    return n;
  }

  pointsAvailable() { return Math.max(0, this.pointsTotal() - this.pointsSpent()); }

  rank(talentId) {
    if (!MAG_has(TALENTS, talentId)) return 0;
    const r = MAG_num(this.talents[talentId], 0);
    return r > 0 ? r : 0;
  }

  _treeName(treeId) {
    for (let i = 0; i < MAGIC_TREES.length; i++) if (MAGIC_TREES[i].id === treeId) return MAGIC_TREES[i].name;
    return treeId;
  }

  canLearn(talentId) {
    if (!MAG_has(TALENTS, talentId)) return { ok: false, reason: MAG_TXT.unknownTalent, code: 'unknown' };
    const t = TALENTS[talentId];
    if (this.rank(talentId) >= t.max) return { ok: false, reason: MAG_TXT.maxed, code: 'maxed' };
    const need = MAGIC.TIER_POINTS * (t.tier - 1);
    if (this.pointsSpentIn(t.tree) < need) {
      return { ok: false, reason: 'Benötigt ' + need + ' Punkte im ' + this._treeName(t.tree) + '.', code: 'tier' };
    }
    if (t.req && MAG_has(TALENTS, t.req)) {
      const q = TALENTS[t.req];
      if (this.rank(t.req) < q.max) return { ok: false, reason: 'Benötigt: ' + q.name + ' (' + q.max + '/' + q.max + ').', code: 'prereq' };
    }
    if (this.pointsAvailable() <= 0) return { ok: false, reason: MAG_TXT.points, code: 'points' };
    return { ok: true, reason: '', code: 'ok' };
  }

  learn(talentId) {
    const chk = this.canLearn(talentId);
    if (!chk.ok) return chk;
    const t = TALENTS[talentId];
    const r = this.rank(talentId) + 1;
    this.talents[talentId] = r;
    MAG_sfx('rune', 0.9);
    let barChanged = false;
    if (t.spell && MAG_has(SPELLS, t.spell)) {
      const sid = t.spell;
      if (!(this.spellRanks[sid] >= 1)) this.spellRanks[sid] = 1;
      if (this.bar.indexOf(sid) < 0) {
        for (let i = 0; i < this.bar.length; i++) if (!this.bar[i]) { this.bar[i] = sid; barChanged = true; break; }
      }
      MAG_notify('Neuer Zauber: ' + SPELLS[sid].name + ' (Rang ' + MAG_roman(this.spellRank(sid)) + ')', 'level');
    }
    this._recompute();
    G.events.emit('talentsChanged', { id: talentId, rank: r, reason: 'learn' });
    if (barChanged) G.events.emit('spellBarChanged');
    return { ok: true, reason: '', code: 'ok' };
  }

  // stats = BASE + Σ rank·v (talents) + staff fx + socketed runes fx (all additive). Never per frame.
  _recompute() {
    const s = this.stats, B = MAGIC.BASE;
    for (const k in B) s[k] = B[k];
    const addFx = (fx, mult) => {
      if (!Array.isArray(fx)) return;
      for (let i = 0; i < fx.length; i++) {
        const f = fx[i];
        if (!f || !MAG_HAS.call(B, f.k)) continue;
        const v = MAG_num(f.v, 0) * mult;
        s[f.k] += v;
      }
    };
    for (const id in this.talents) {
      if (!MAG_has(TALENTS, id)) continue;
      const r = MAG_num(this.talents[id], 0);
      if (r > 0) addFx(TALENTS[id].fx, r);
    }
    const st = this.staff;
    if (st && MAG_has(RUNE_STAFFS, st.id)) {
      addFx(RUNE_STAFFS[st.id].fx, 1);
      const so = st.sockets || [];
      for (let i = 0; i < so.length; i++) if (so[i] && MAG_has(SOCKET_RUNES, so[i])) addFx(SOCKET_RUNES[so[i]].fx, 1);
    }
    // v6 (§23.11): worn gear feeds the stats, additive like every other source (P.gear from GEAR.compute; missing → 0).
    // The 4-piece rune set (spellDmg +0.25, manaRegen +0.25) therefore really adds +25 % spell damage and mana regeneration.
    const p = G.player, g = p && p.gear && typeof p.gear === 'object' ? p.gear : null;
    if (g) {
      s.maxMana += MAG_num(g.mana, 0);
      s.allDmg += MAG_num(g.spellDmg, 0);
      s.regenMult += MAG_num(g.manaRegen, 0);
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // spells, ranks, values
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  knows(spellId) {
    if (!MAG_has(SPELLS, spellId)) return false;
    return this.rank(SPELLS[spellId].talent) >= 1;
  }

  knowsAny() {
    for (let i = 0; i < this._spellIds.length; i++) if (this.knows(this._spellIds[i])) return true;
    return false;
  }

  spellRank(spellId) {
    if (!this.knows(spellId)) return 0;
    const r = Math.round(MAG_num(this.spellRanks[spellId], 1));
    return clamp(r, 1, MAGIC.MAX_RANK || 4);
  }

  _lv() { return 1 + MAGIC.LEVEL_DMG * (MAG_craftLevel() - 1); }

  _elemMult(elem) {
    const s = this.stats;
    return elem === 'lightning' ? s.lightningDmg : elem === 'frost' ? s.frostDmg : s.natureDmg;
  }

  _critChance(elem) {
    const s = this.stats;
    const c = s.crit + (elem === 'lightning' ? s.lightningCrit : elem === 'frost' ? s.frostCrit : 0);
    return clamp(c, 0, MAGIC.CRIT_CAP);
  }

  _cost(id, r, avatarLance) {
    const sp = SPELLS[id], s = this.stats;
    const mult = clamp(s.costMult + (sp.elem === 'lightning' ? s.lightningCost : 0), MAGIC.COST_MIN, MAGIC.COST_MAX);
    const raw = sp.cost * MAGIC.RANK_COST[clamp(r, 1, 4) - 1] * mult;
    return Math.round(avatarLance ? raw * MAG_num(SPELLS.avatar && SPELLS.avatar.lanceCost, 0.5) : raw);
  }

  _cd(id) {
    const sp = SPELLS[id], s = this.stats;
    const add = id === 'bolt' ? s.cd_bolt : id === 'heal' ? s.cd_heal : 0;
    const m = Math.max(MAGIC.CD_MIN, s.cdMult + (sp.elem === 'lightning' ? s.lightningCdMult : sp.elem === 'frost' ? s.frostCdMult : 0));
    return Math.max(0.25, (sp.cd + add) * m);
  }

  // final value after talents (UI tooltips, tests and the cast share this code path)
  spellValue(spellId, key, r) {
    if (!MAG_has(SPELLS, spellId)) return 0;
    const sp = SPELLS[spellId], s = this.stats;
    if (r === undefined || r === null) r = this.spellRank(spellId);
    r = clamp(Math.round(MAG_num(r, 1)) || 1, 1, 4);
    const lv = this._lv();
    switch (key) {
      case 'dmg': {
        if (spellId === 'shield') return this.spellValue('shield', 'absorb', r) * s.shieldExplode * s.frostDmg * s.allDmg;
        if (sp.dmg === undefined) return 0;
        return MAG_rv(sp.dmg, r) * this._elemMult(sp.elem) * s.allDmg * lv;
      }
      case 'heal':
        if (spellId === 'heal') return MAG_rv(sp.heal, r) * s.healPower * lv;
        if (spellId === 'ravens') return MAG_rv(sp.heal, r) * s.ravenHeal * s.healPower * lv;
        return 0;
      case 'absorb':
        return spellId === 'shield' ? MAG_rv(sp.absorb, r) * s.shieldMult * lv : 0;
      case 'radius':
        if (spellId === 'nova') return MAG_rv(sp.radius, r) + s.novaRadius;
        if (spellId === 'blizzard') return MAG_rv(sp.radius, r) + s.blizzardRadius;
        if (spellId === 'storm') return MAG_rv(sp.radius, r);
        if (spellId === 'shield') return MAG_num(sp.explodeR, 6);
        return 0;
      case 'dur':
        if (spellId === 'storm') return MAG_rv(sp.dur, r) + s.stormT;
        if (spellId === 'blizzard') return MAG_rv(sp.dur, r) + s.blizzardT;
        if (spellId === 'avatar') return MAG_rv(sp.dur, r) + s.avatarT;
        if (spellId === 'wolves') return MAG_rv(sp.life !== undefined ? sp.life : sp.dur, r) + s.wolfT;
        if (spellId === 'ravens') return MAG_rv(sp.dur, r) + s.ravenT;
        if (spellId === 'lance') return s.chillT;
        return sp.dur !== undefined ? MAG_rv(sp.dur, r) : 0;
      case 'cost': return this._cost(spellId, r, false);
      case 'cd': return this._cd(spellId);
      case 'range':
        if (spellId === 'bolt' || spellId === 'chain') return sp.range + s.lightningRange;
        return MAG_num(sp.range, 0);
      case 'jumps': return spellId === 'chain' ? Math.max(0, Math.round(s.chainJumps)) : 0;
      case 'falloff': return spellId === 'chain' ? Math.min(MAGIC.FALLOFF_MAX, s.chainFalloff) : 0;
      case 'reflect': return spellId === 'thorns' ? MAG_rv(sp.reflect, r) + s.thornsReflect : 0;
      case 'count':
        if (spellId === 'wolves') return Math.round(MAG_rv(sp.count, r)) || 2;
        if (spellId === 'ravens') return Math.round(MAG_rv(sp.ravens !== undefined ? sp.ravens : sp.count, r));
        return 0;
      case 'stamina': return spellId === 'heal' ? MAG_rv(sp.stamina, r) : 0;
      case 'knock':
        if (spellId === 'nova') return MAG_num(sp.knock, 14) * s.novaKnock;
        return MAG_num(sp.knock, 0);
      case 'stun':
        if (spellId === 'nova') return MAG_num(sp.stun, 0.6) + s.lightningStun;
        return sp.elem === 'lightning' ? s.lightningStun : 0;
      case 'chillT': return s.chillT;
      case 'slowK': return Math.max(MAGIC.SLOWK_MIN, s.slowK);
      case 'power': return spellId === 'wolves' ? this.spiritPower(r) : 0;
      case 'crit': return this._critChance(sp.elem);
      default: {
        const v = sp[key];
        return typeof v === 'number' || Array.isArray(v) ? MAG_rv(v, r) : 0;
      }
    }
  }

  canRankUp(spellId) {
    const res = { ok: false, reason: '', code: '', rank: 0, tomes: 0, level: 0 };
    if (!MAG_has(SPELLS, spellId)) { res.reason = MAG_TXT.unknownSpell; res.code = 'unknown'; return res; }
    if (!this.knows(spellId)) { res.reason = MAG_TXT.spellNotLearned; res.code = 'notLearned'; return res; }
    const cur = this.spellRank(spellId);
    res.rank = cur + 1;
    if (cur >= (MAGIC.MAX_RANK || 4)) { res.rank = cur; res.reason = MAG_TXT.maxRank; res.code = 'max'; return res; }
    const req = MAGIC.RANK_REQ[cur + 1] || { tomes: 0, level: 0 };
    res.tomes = req.tomes; res.level = req.level;
    if (MAG_craftLevel() < req.level) { res.reason = 'Benötigt Stufe ' + req.level + '.'; res.code = 'level'; return res; }
    const have = G.inv ? G.inv.count('rune_tome') : 0;
    if (have < req.tomes) {
      res.reason = 'Benötigt ' + req.tomes + '× ' + itemName('rune_tome') + ' (du hast ' + have + ').';
      res.code = 'tomes';
      return res;
    }
    res.ok = true; res.code = 'ok';
    return res;
  }

  rankUp(spellId) {
    const chk = this.canRankUp(spellId);
    if (!chk.ok) return { ok: false, reason: chk.reason, code: chk.code };
    if (chk.tomes > 0 && !G.inv.consume({ rune_tome: chk.tomes })) return { ok: false, reason: chk.reason || MAG_TXT.unknownSpell, code: 'tomes' };
    this.spellRanks[spellId] = chk.rank;
    MAG_sfx('parchment', 0.9);
    MAG_sfx('rune', 0.9);
    MAG_notify(SPELLS[spellId].name + ' erreicht Rang ' + MAG_roman(chk.rank) + '!', 'level');
    G.events.emit('spellRankChanged', { id: spellId, rank: chk.rank });
    return { ok: true, reason: '', code: 'ok' };
  }

  setBar(i, spellId) {
    i = Math.floor(MAG_num(i, -1));
    if (!(i >= 0 && i < this.bar.length)) return false;
    if (spellId === null || spellId === undefined || spellId === '') {
      if (!this.bar[i]) return false;
      this.bar[i] = null;
      G.events.emit('spellBarChanged');
      return true;
    }
    if (!this.knows(spellId)) return false;
    const j = this.bar.indexOf(spellId);
    if (j === i) return true;
    if (j >= 0) this.bar[j] = this.bar[i];
    this.bar[i] = spellId;
    G.events.emit('spellBarChanged');
    return true;
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // casting
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // refusal order §22.8.2; fills this._chk, returns the code
  _check(id) {
    const c = this._chk;
    c.reason = ''; c.cost = 0; c.rank = 0; c.avLance = false;
    if (!MAG_has(SPELLS, id)) return (c.code = 'unknown');
    if (!this.knows(id)) { c.reason = MAG_TXT.notLearned; return (c.code = 'notLearned'); }
    const inp = G.input;
    if (!inp || typeof inp.gameplay !== 'function' || !inp.gameplay()) return (c.code = 'blocked');
    const p = G.player;
    if (!p) return (c.code = 'blocked');
    if (p.dead) return (c.code = 'dead');
    if (G.building && G.building.active) { c.reason = MAG_TXT.build; return (c.code = 'build'); }
    if (p.boat) { c.reason = MAG_TXT.boat; return (c.code = 'boat'); }
    if (p.swimming) { c.reason = MAG_TXT.water; return (c.code = 'water'); }
    if (p.rolling) return (c.code = 'busy');
    // v6 (§23.11): every spell casts from every mount — the v5 'mounted' refusal of Frostschild / Dornen-Aura /
    // Gletscher-Avatar is gone (the mounted branch of damagePlayer now runs H1/H3, so shield and thorns protect the mount).
    if (!this.staff) { c.reason = MAG_TXT.noStaff; return (c.code = 'noStaff'); }
    const r = this.spellRank(id);
    c.rank = r;
    const av = id === 'lance' && this.effects.avatar.left > 0;
    c.avLance = av;
    if (av) { if (this._lanceGap > 0) return (c.code = 'gcd'); }
    else if (this.gcd > 0) return (c.code = 'gcd');
    if (!av && this.cooldowns[id] > 0) {
      c.reason = SPELLS[id].name + ' ist noch nicht bereit (' + MAG_dec(Math.max(0.1, this.cooldowns[id]), 1) + ' s).';
      return (c.code = 'cooldown');
    }
    c.cost = this._cost(id, r, av);
    if (!(MAG_num(p.mana, 0) >= c.cost)) { c.reason = MAG_TXT.mana; return (c.code = 'mana'); }
    return (c.code = 'ok');
  }

  canCast(spellId) {
    const code = this._check(spellId);
    return { ok: code === 'ok', reason: this._chk.reason, code };
  }

  _warn(key, text) {
    if (!text) return;
    const last = this._warnAt[key];
    if (last !== undefined && this._time - last < MAG_WARN_GAP && this._time >= last) return;
    this._warnAt[key] = this._time;
    MAG_notify(text, 'warn');
    MAG_sfx('error', 0.7);
  }

  cast(spellId) {
    const code = this._check(spellId);
    const chk = this._chk;
    if (code !== 'ok') {
      if (chk.reason) this._warn(code + ':' + (code === 'cooldown' ? spellId : ''), chk.reason);
      return { ok: false, reason: chk.reason, code };
    }
    const p = G.player, sp = SPELLS[spellId], r = chk.rank, cost = chk.cost, av = chk.avLance;
    if (typeof p.spendMana === 'function') { if (!p.spendMana(cost)) { this._warn('mana:', MAG_TXT.mana); return { ok: false, reason: MAG_TXT.mana, code: 'mana' }; } }
    else p.mana = Math.max(0, MAG_num(p.mana, 0) - cost);
    if (av) this._lanceGap = MAG_num(SPELLS.avatar.lanceGap, MAGIC.AVATAR_LANCE_GAP || 0.2);
    else {
      const cd = this._cd(spellId);
      this.cooldowns[spellId] = cd;
      this._cdMax[spellId] = cd;
      this.gcd = MAGIC.GCD;
    }
    const o = this._handOrigin(this._hand);
    const fx = MAGIC.RANK_FX[r - 1] || 1;
    try { this._dispatch(spellId, r, fx, o); }
    catch (err) { console.error('[Magic] spell effect failed:', err); }
    if (!p.mount && typeof p.castAnim === 'function') p.castAnim(sp.glow !== undefined ? sp.glow : sp.color);
    else if (typeof p.faceCamera === 'function' && !p.mount) p.faceCamera(0.6);
    MAG_sfx(sp.snd || ('spell_' + spellId), 1, 0.97 + Math.random() * 0.06);
    if (sp.elem === 'lightning' && this.stats.overload > 0 && Math.random() < this.stats.overload) {
      if (typeof p.addMana === 'function') p.addMana(cost);
      MAG_float(p.pos.x, p.pos.y + 2.3, p.pos.z, MAG_TXT.overload, MAG_OVERLOAD_COLOR);
    }
    const e = this._castEvt;
    e.id = spellId; e.rank = r; e.x = o.x; e.y = o.y; e.z = o.z;
    G.events.emit('spellCast', e);
    return { ok: true, reason: '', code: 'ok' };
  }

  castSlot(i) {
    i = Math.floor(MAG_num(i, -1));
    const id = i >= 0 && i < this.bar.length ? this.bar[i] : null;
    if (!id) return { ok: false, reason: '', code: 'empty' };
    return this.cast(id);
  }

  slotState(i) {
    const s = this._slot;
    const id = i >= 0 && i < this.bar.length ? this.bar[i] : null;
    s.spell = id; s.rank = 0; s.cd = 0; s.cdMax = 0; s.cost = 0; s.affordable = false; s.usable = false;
    if (!id || !MAG_has(SPELLS, id)) return s;
    const r = this.spellRank(id);
    s.rank = r;
    const av = id === 'lance' && this.effects.avatar.left > 0;
    if (!av) {
      const cd = this.cooldowns[id] > 0 ? this.cooldowns[id] : 0;
      if (cd >= this.gcd) { s.cd = cd; s.cdMax = cd > 0 ? Math.max(cd, this._cdMax[id] || cd) : 0; }
      else { s.cd = this.gcd; s.cdMax = MAGIC.GCD; }
    } else if (this._lanceGap > 0) { s.cd = this._lanceGap; s.cdMax = MAGIC.AVATAR_LANCE_GAP || 0.2; }
    s.cost = r > 0 ? this._cost(id, r, av) : 0;
    const p = G.player;
    s.affordable = !!p && MAG_num(p.mana, 0) >= s.cost;
    s.usable = r > 0 && !!this.staff && !!p && !p.dead && !p.boat && !p.swimming && !(G.building && G.building.active);
    return s;
  }

  // ── mana ──────────────────────────────────────────────────────────────────────────────────
  maxMana() {
    return MAGIC.MANA_BASE + MAGIC.MANA_PER_LEVEL * (MAG_craftLevel() - 1) + MAG_num(this.stats.maxMana, 0);
  }

  manaRegen(inCombat) {
    const s = this.stats, c = G.craft;
    const buff = c && typeof c.hasBuff === 'function' && c.hasBuff('mana') ? MAGIC.MANA_BUFF : 1;
    return (inCombat ? MAGIC.REGEN_COMBAT * s.combatRegen : MAGIC.REGEN_OOC) * s.regenMult * buff;
  }

  _combat() {
    const cb = G.combat;
    if (cb && typeof cb.inCombat === 'function') { try { return !!cb.inCombat(); } catch (e) { return false; } }
    const p = G.player;
    return !!p && typeof p.timeSinceHurt === 'function' && p.timeSinceHurt() < 8;
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // staff, sockets, respec
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // would every {id, count} of `items` fit into G.inv once slot `freeIdx` (≥ 0) gave up `freeN` items?
  _fits(items, freeIdx, freeN) {
    const inv = G.inv;
    if (!inv || !inv.slots) return false;
    const sim = [];
    for (let i = 0; i < inv.size; i++) {
      const s = inv.slots[i];
      if (!s) { sim.push(null); continue; }
      let n = s.count;
      if (i === freeIdx) n -= freeN;
      sim.push(n > 0 ? { id: s.id, count: n } : null);
    }
    for (let k = 0; k < items.length; k++) {
      const it = items[k], def = ITEMS[it.id];
      if (!def) return false;
      const max = def.stack > 0 ? def.stack : 1;
      let left = it.count;
      if (max > 1) {
        for (let i = 0; i < sim.length && left > 0; i++) {
          const s = sim[i];
          if (s && s.id === it.id && s.count < max) { const n = Math.min(max - s.count, left); s.count += n; left -= n; }
        }
      }
      for (let i = 0; i < sim.length && left > 0; i++) {
        if (!sim[i]) { const n = Math.min(max, left); sim[i] = { id: it.id, count: n }; left -= n; }
      }
      if (left > 0) return false;
    }
    return true;
  }

  _staffItems() {
    const st = this.staff, out = [];
    if (!st) return out;
    out.push({ id: st.id, count: 1 });
    const so = st.sockets || [];
    for (let i = 0; i < so.length; i++) if (so[i] && ITEMS[so[i]]) out.push({ id: so[i], count: 1 });
    return out;
  }

  equipStaff(invSlot) {
    const inv = G.inv;
    invSlot = Math.floor(MAG_num(invSlot, -1));
    const s = inv && typeof inv.get === 'function' ? inv.get(invSlot) : null;
    if (!s || !MAG_has(RUNE_STAFFS, s.id)) return { ok: false, reason: MAG_TXT.noStaffSlot };
    const id = s.id;
    if (this.staff) {
      const back = this._staffItems();
      if (!this._fits(back, invSlot, 1)) return { ok: false, reason: MAG_TXT.bagStaff };
    }
    if (!inv.removeAt(invSlot, 1)) return { ok: false, reason: MAG_TXT.noStaffSlot };
    if (this.staff) {
      const back = this._staffItems();
      for (let i = 0; i < back.length; i++) inv.add(back[i].id, back[i].count);
    }
    const n = Math.max(0, Math.floor(MAG_num(RUNE_STAFFS[id].sockets, 1)));
    const sockets = [];
    for (let i = 0; i < n; i++) sockets.push(null);
    this.staff = { id, sockets };
    this._recompute();
    MAG_sfx('rune', 0.9);
    G.events.emit('staffChanged', { id });
    return { ok: true, reason: '' };
  }

  unequipStaff() {
    if (!this.staff) return { ok: false, reason: MAG_TXT.noStaffEquipped };
    const back = this._staffItems();
    if (!this._fits(back, -1, 0)) return { ok: false, reason: MAG_TXT.bagStaff };
    for (let i = 0; i < back.length; i++) G.inv.add(back[i].id, back[i].count);
    this.staff = null;
    this._recompute();
    MAG_sfx('rune', 0.7, 0.85);
    G.events.emit('staffChanged', { id: null });
    return { ok: true, reason: '' };
  }

  nearScholar() {
    const w = G.world, p = G.player;
    const sc = w && w.village ? w.village.scholar : null;
    if (!sc || !p || !p.pos) return false;
    const dx = p.pos.x - MAG_num(sc.x, 1e9), dz = p.pos.z - MAG_num(sc.z, 1e9);
    const R = MAGIC.SCHOLAR_REACH || 6;
    return dx * dx + dz * dz <= R * R;
  }

  socket(sockIdx, runeId, opts) {
    const free = !!(opts && opts.free);
    if (!free && !this.nearScholar()) return { ok: false, reason: MAG_TXT.scholarSocket };
    const st = this.staff;
    if (!st) return { ok: false, reason: MAG_TXT.noStaffEquipped };
    const i = Math.floor(MAG_num(sockIdx, -1));
    if (!(i >= 0 && i < st.sockets.length)) return { ok: false, reason: MAG_TXT.badSocket };
    if (st.sockets[i]) return { ok: false, reason: MAG_TXT.socketFull };
    if (!MAG_has(SOCKET_RUNES, runeId) || !ITEMS[runeId]) return { ok: false, reason: MAG_TXT.unknownRune };
    if (!G.inv || G.inv.count(runeId) < 1) return { ok: false, reason: 'Du besitzt keine ' + itemName(runeId) + '.' };
    if (!G.inv.remove(runeId, 1)) return { ok: false, reason: 'Du besitzt keine ' + itemName(runeId) + '.' };
    st.sockets[i] = runeId;
    this._recompute();
    MAG_sfx('anvil', 0.8);
    MAG_sfx('rune', 0.9);
    MAG_notify(itemName(runeId) + ' in den ' + itemName(st.id) + ' gesockelt', 'item');
    G.events.emit('staffChanged', { id: st.id });
    return { ok: true, reason: '' };
  }

  unsocket(sockIdx, opts) {
    const free = !!(opts && opts.free);
    if (!free && !this.nearScholar()) return { ok: false, reason: MAG_TXT.scholarSocket };
    const st = this.staff;
    if (!st) return { ok: false, reason: MAG_TXT.noStaffEquipped };
    const i = Math.floor(MAG_num(sockIdx, -1));
    if (!(i >= 0 && i < st.sockets.length)) return { ok: false, reason: MAG_TXT.badSocket };
    const rid = st.sockets[i];
    if (!rid) return { ok: false, reason: MAG_TXT.socketEmpty };
    if (!G.inv || !G.inv.canAdd(rid, 1)) return { ok: false, reason: MAG_TXT.bag };
    G.inv.add(rid, 1);
    st.sockets[i] = null;
    this._recompute();
    MAG_sfx('rune', 0.8, 0.9);
    MAG_notify(itemName(rid) + ' aus dem ' + itemName(st.id) + ' gelöst', 'item');
    G.events.emit('staffChanged', { id: st.id });
    return { ok: true, reason: '' };
  }

  respecCost() {
    const g = MAGIC.RESPEC_GOLD;
    return g[Math.min(Math.max(0, this.respecs | 0), g.length - 1)] * 100;
  }

  respec(opts) {
    const free = !!(opts && opts.free);
    if (!free && !this.nearScholar()) return { ok: false, reason: MAG_TXT.scholarRespec };
    if (this.pointsSpent() <= 0) return { ok: false, reason: MAG_TXT.nothingSpent };
    const cost = this.respecCost();
    const cr = G.craft;
    if (!cr || typeof cr.canAfford !== 'function' || !cr.canAfford(cost)) {
      return { ok: false, reason: 'Nicht genug Gold – du brauchst ' + formatMoney(cost) + '.' };
    }
    if (typeof cr.spendSilver === 'function' && !cr.spendSilver(cost)) {
      return { ok: false, reason: 'Nicht genug Gold – du brauchst ' + formatMoney(cost) + '.' };
    }
    this.talents = {};
    for (let i = 0; i < this.bar.length; i++) this.bar[i] = null;
    this._endAllEffects(true);
    this._dismissWolves();
    this._clearZonesAndShots();
    for (let i = 0; i < this._spellIds.length; i++) this.cooldowns[this._spellIds[i]] = 0;
    this.gcd = 0; this._lanceGap = 0;
    this.respecs = Math.min(99, (this.respecs | 0) + 1);
    this._recompute();
    MAG_sfx('parchment', 1);
    const n = this.pointsAvailable();
    MAG_notify('Deine Runen-Talente wurden zurückgesetzt (' + n + (n === 1 ? ' Punkt' : ' Punkte') + ' frei).', 'level');
    G.events.emit('talentsChanged', { id: null, rank: 0, reason: 'respec' });
    G.events.emit('spellBarChanged');
    return { ok: true, reason: '' };
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // player-damage hooks (60-combat damagePlayer H1–H3) and companion multipliers
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  armorMod(armor) {
    const a = MAG_num(armor, 0);
    const av = this.effects.avatar.left > 0;
    const sp = SPELLS.avatar;
    const r = clamp(this.effects.avatar.rank | 0, 1, 4);
    const cap = av ? MAG_num(sp.armorCap, 0.85) : 0.75;
    const v = (a + this.stats.armorAdd) * (av ? 1 + MAG_rv(sp.armor, r) : 1) + (av ? MAG_num(sp.armorFlat, 0.1) : 0);
    return clamp(v, 0, cap);
  }

  preHit(dmg, source) {
    const d = MAG_num(dmg, 0);
    const w = this.stats.chillWeaken;
    if (w > 0 && source && typeof source === 'object' && source.chillT > 0) return d * (1 - clamp(w, 0, 0.9));
    return d;
  }

  absorbHit(dmg, source, dirX, dirZ) {
    let d = MAG_num(dmg, 0);
    if (!(d > 0)) return 0;
    const p = G.player;
    const ef = this.effects;
    // Dornen-Aura: reflect, leech, mana
    if (ef.thorns.left > 0) {
      if (source && typeof source === 'object' && source.pos && source.alive !== false && source.state !== 'dead' && !source.tamed &&
          !source.transient && source.def) {
        const refl = d * ef.thorns.reflect;
        if (refl > 0) {
          let kx = source.pos.x - p.pos.x, kz = source.pos.z - p.pos.z;
          const kl = Math.sqrt(kx * kx + kz * kz);
          if (kl > 1e-4) { kx /= kl; kz /= kl; } else { kx = -MAG_num(dirX, 0); kz = -MAG_num(dirZ, 0); }
          const sx = source.pos.x, sy = MAG_bodyY(source), sz = source.pos.z;
          this._hit(source, refl, 'nature', false, 2, kx, kz, 0, true, false);
          if (typeof p.heal === 'function') p.heal(refl * MAG_num(SPELLS.thorns.leech, 0.5));
          this._burst(this._sparks, sx, sy, sz, 10, 0x9fffb0, 5, 0.09, 0.45, 2, 3);
        }
        // final fix: mana only for a blow of a living wild creature (not for source-less damage)
        if (typeof p.addMana === 'function') p.addMana(MAG_num(SPELLS.thorns.manaHit, 4) + this.stats.thornsMana);
      }
    }
    // Frostschild
    const sh = ef.shield;
    if (sh.left > 0 && sh.absorb > 0 && d > 0) {
      const a = Math.min(d, sh.absorb);
      sh.absorb -= a;
      d -= a;
      if (this._bubble) this._bubble.hit = 1;
      // above the player's own damage number (60-combat floats „-n“ at +1.95 when the overflow passes)
      if (a >= 0.5) MAG_float(p.pos.x, p.pos.y + (d > 0 ? 2.75 : 2.3), p.pos.z, 'Absorbiert ' + Math.round(a), MAG_ABSORB_COLOR);
      if (sh.absorb <= 0.0001) this._shieldBreak();
    }
    return d > 0 ? d : 0;
  }

  elemHpMult() { return MAG_num(this.stats.elemHp, 1); }
  elemDmgMult() { return MAG_num(this.stats.elemDmg, 1); }
  spiritPower(r) {
    r = clamp(Math.round(MAG_num(r, 1)) || 1, 1, 4);
    return MAG_rv(SPELLS.wolves.power, r) * this.stats.wolfPower * this.stats.elemHp;
  }

  activeEffects() {
    const out = this._effList, ef = this.effects;
    out.length = 0;
    // (final fix: no closure — the HUD calls this every frame)
    let n = 0;
    if (ef.shield.left > 0) n = this._putEffect(n, 'shield', ef.shield.left, ef.shield.total);
    if (ef.thorns.left > 0) n = this._putEffect(n, 'thorns', ef.thorns.left, ef.thorns.total);
    if (ef.avatar.left > 0) n = this._putEffect(n, 'avatar', ef.avatar.left, ef.avatar.total);
    if (ef.ravens.left > 0) n = this._putEffect(n, 'ravens', ef.ravens.left, ef.ravens.total);
    const wl = this._wolfLeft();
    if (wl > 0) this._putEffect(n, 'wolves', wl, Math.max(wl, this._wolvesTotal));
    return out;
  }

  _putEffect(n, id, left, total) {
    const e = this._effPool[n], info = MAG_EFFECT_INFO[id];
    e.id = id; e.name = info.name; e.left = left; e.total = total > 0 ? total : left; e.color = info.color; e.icon = info.icon;
    this._effList.push(e);
    return n + 1;
  }

  _spiritWolves() {
    const cr = G.creatures;
    if (!cr || typeof cr.spiritWolves !== 'function') return null;
    try { return cr.spiritWolves(); } catch (e) { return null; }
  }

  _wolfLeft() {
    const list = this._spiritWolves();
    if (!list || !list.length) return 0;
    let m = 0;
    for (let i = 0; i < list.length; i++) { const c = list[i]; if (c && c.alive !== false && c.lifeT > m) m = c.lifeT; }
    return m;
  }

  _dismissWolves() {
    const cr = G.creatures;
    if (cr && typeof cr.dismissSpiritWolves === 'function') { try { cr.dismissSpiritWolves(); } catch (e) { /* ignore */ } }
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // combat bridges (60-combat public helpers; small fallbacks while they are missing)
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  _handOrigin(out) {
    const p = G.player;
    if (!p || !p.pos) return out.set(0, 0, 0);
    if (p.mount) return out.set(p.pos.x, p.pos.y + 1.0, p.pos.z);
    const yaw = MAG_num(p.camYaw, MAG_num(p.yaw, 0));
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    return out.set(p.pos.x + fx * 0.55 - fz * 0.18, p.pos.y + 1.42, p.pos.z + fz * 0.55 + fx * 0.18);
  }

  _aimHit(range, out) {
    const cb = G.combat;
    if (cb && typeof cb.aimHit === 'function') {
      try {
        const r = cb.aimHit(range, out);
        if (r && r.x === r.x) return r;
      } catch (e) { /* fall through */ }
    }
    return this._aimFallback(range, out);
  }

  // camera ray: creatures (body spheres), terrain, sea — the 'sky' point at range otherwise
  _aimFallback(range, out) {
    const p = G.player;
    const o = p.getAimOrigin(MAG_v1), d = p.getAimDir(MAG_v2);
    let dx = d.x, dy = d.y, dz = d.z;
    const dl = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (!(dl > 1e-5)) { dx = Math.sin(p.yaw || 0); dy = 0; dz = Math.cos(p.yaw || 0); } else { dx /= dl; dy /= dl; dz /= dl; }
    let s0 = (p.pos.x - o.x) * dx + (p.pos.y + 1.4 - o.y) * dy + (p.pos.z - o.z) * dz;
    s0 = (s0 > 0 ? s0 : 0) + 0.8;
    let best = s0 + range, kind = 'sky', cre = null;
    const list = G.creatures && G.creatures.list;
    if (list) {
      for (let i = 0; i < list.length; i++) {
        const c = list[i];
        if (!MAG_directOk(c)) continue;
        const r = Math.max(MAG_rad(c) * 1.05, MAG_hgt(c) * 0.5);
        const mx = c.pos.x - o.x, my = MAG_bodyY(c) - o.y, mz = c.pos.z - o.z;
        const tc = mx * dx + my * dy + mz * dz;
        if (tc < s0 || tc - r > best) continue;
        const perp2 = mx * mx + my * my + mz * mz - tc * tc;
        if (perp2 > r * r) continue;
        const s = Math.max(s0, tc - Math.sqrt(r * r - perp2));
        if (s < best) { best = s; kind = 'creature'; cre = c; }
      }
    }
    const w = G.world;
    if (w && typeof w.getHeight === 'function') {
      for (let s = s0; s <= best; s += 1) {
        const h = w.getHeight(o.x + dx * s, o.z + dz * s);
        const top = h > WATER_LEVEL ? h : WATER_LEVEL;
        if (o.y + dy * s < top) { best = s; kind = h > WATER_LEVEL ? 'ground' : 'water'; cre = null; break; }
      }
    }
    out.x = o.x + dx * best; out.y = o.y + dy * best; out.z = o.z + dz * best;
    out.dist = best - s0; out.kind = kind; out.creature = cre;
    return out;
  }

  _segHit(ox, oy, oz, ux, uy, uz, len, out) {
    const cb = G.combat;
    if (cb && typeof cb.segmentHit === 'function') {
      try { return cb.segmentHit(ox, oy, oz, ux, uy, uz, len, out); } catch (e) { /* fall through */ }
    }
    let best = len, kind = '', cre = null;
    const list = G.creatures && G.creatures.list;
    if (list) {
      for (let i = 0; i < list.length; i++) {
        const c = list[i];
        if (!MAG_directOk(c)) continue;
        const r = Math.max(MAG_rad(c) * 1.05, MAG_hgt(c) * 0.5);
        const mx = c.pos.x - ox, my = MAG_bodyY(c) - oy, mz = c.pos.z - oz;
        const tc = mx * ux + my * uy + mz * uz;
        if (tc < -r || tc - r > best) continue;
        const perp2 = mx * mx + my * my + mz * mz - tc * tc;
        if (perp2 > r * r) continue;
        const s = Math.max(0, tc - Math.sqrt(r * r - perp2));
        if (s < best) { best = s; kind = 'creature'; cre = c; }
      }
    }
    const w = G.world;
    if (w && typeof w.getHeight === 'function') {
      const ex = ox + ux * best, ez = oz + uz * best, h = w.getHeight(ex, ez);
      if (oy + uy * best < Math.max(h, WATER_LEVEL)) {
        if (!kind || kind === 'creature') { kind = h > WATER_LEVEL ? 'ground' : 'water'; cre = null; }
      }
    }
    if (!kind) return null;
    out.x = ox + ux * best; out.y = oy + uy * best; out.z = oz + uz * best; out.dist = best; out.kind = kind; out.creature = cre;
    return out;
  }

  // one spell hit on a creature (spellHit of 60-combat); thorns mana in combat
  _hit(c, dmg, elem, crit, knock, dirX, dirZ, stun, float, countForThorns) {
    if (!c || !(dmg > 0)) return null;
    const o = this._hitOpts;
    o.elem = elem; o.crit = !!crit; o.knockback = knock || 0; o.dirX = dirX || 0; o.dirZ = dirZ || 0; o.stun = stun || 0;
    o.float = float !== false;
    let res = null;
    const cb = G.combat;
    if (cb && typeof cb.spellHit === 'function') {
      try { res = cb.spellHit(c, dmg, o); } catch (e) { res = null; }
    } else {
      const cr = G.creatures;
      if (cr && typeof cr.damage === 'function') {
        const r = cr.damage(c, dmg, { source: 'player', knockback: o.knockback, dirX: o.dirX, dirZ: o.dirZ, float: false });
        res = this._fbRes;
        res.killed = !!(r && r.killed); res.knockedOut = !!(r && r.knockedOut); res.amount = r ? MAG_num(r.amount, dmg) : dmg; res.crit = o.crit;
        if (o.stun > 0 && c.alive !== false) c.stunT = Math.max(MAG_num(c.stunT, 0), o.stun * (c.alpha ? 0.5 : 1));
        if (o.float && c.pos) {
          const n = Math.max(1, Math.round(dmg));
          MAG_float(c.pos.x, MAG_bodyY(c) + 0.6, c.pos.z, o.crit ? n + '!' : String(n), o.crit ? '#ffb648' : MAG_ELEM_CSS[elem] || '#fff');
        }
      }
    }
    if (countForThorns !== false) this._thornsSpellMana();
    return res;
  }

  // Dornen-Aura: +2 mana per own spell hit while in combat (≥ 0.25 s apart)
  _thornsSpellMana() {
    if (!(this.effects.thorns.left > 0) || !this._inCombat) return;
    if (this._time - this._thornsHitT < MAG_num(SPELLS.thorns.manaGap, 0.25)) return;
    this._thornsHitT = this._time;
    const p = G.player;
    if (p && typeof p.addMana === 'function') p.addMana(MAG_num(SPELLS.thorns.manaSpell, 2));
  }

  _shockwave(x, y, z, r, dmg, knock, elem, stun, exclude, minFall, crit) {
    const o = this._swOpts;
    o.dmg = dmg; o.knock = knock; o.elem = elem; o.stun = stun; o.exclude = exclude || null; o.minFall = minFall; o.crit = !!crit;
    const cb = G.combat;
    if (cb && typeof cb.shockwave === 'function') {
      let hits = 0;
      try { hits = cb.shockwave(x, y, z, r, o); } catch (e) { hits = 0; }
      if (typeof hits === 'number' && hits > 0) this._thornsSpellMana();
      return typeof hits === 'number' ? hits : (hits && typeof hits.length === 'number' ? hits.length : 0);
    }
    const list = G.creatures && G.creatures.list;
    if (!list) return 0;
    const buf = this._swHits;
    buf.length = 0;
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if (!MAG_autoOk(c) || c === exclude) continue;
      const dx = c.pos.x - x, dz = c.pos.z - z, d = Math.sqrt(dx * dx + dz * dz);
      if (d - MAG_rad(c) > r || Math.abs(c.pos.y - y) > 6) continue;
      buf.push(c);
    }
    for (let i = 0; i < buf.length; i++) {
      const c = buf[i];
      const dx = c.pos.x - x, dz = c.pos.z - z, d = Math.sqrt(dx * dx + dz * dz);
      const f = 1 - (1 - minFall) * clamp(d / Math.max(0.1, r), 0, 1);
      const ux = d > 1e-3 ? dx / d : 0, uz = d > 1e-3 ? dz / d : 0;
      this._hit(c, dmg * f, elem, crit, knock * f, ux, uz, stun, true, i === 0);
    }
    const n = buf.length;
    buf.length = 0;
    return n;
  }

  _applyFrost(c) {
    const cr = G.creatures;
    if (!cr || typeof cr.applyStatus !== 'function' || !c || c.alive === false) return;
    const t = this.stats.chillT;
    this._statusSlow.k = Math.max(MAGIC.SLOWK_MIN, this.stats.slowK);
    this._statusSlow.t = t;
    this._statusChill.t = t;
    cr.applyStatus(c, 'slow', this._statusSlow);
    cr.applyStatus(c, 'chill', this._statusChill);
  }

  _isChilled(c) {
    const cr = G.creatures;
    if (cr && typeof cr.hasStatus === 'function') { try { return !!cr.hasStatus(c, 'chill'); } catch (e) { return false; } }
    return MAG_num(c.chillT, 0) > 0;
  }

  _clearChill(c) {
    const cr = G.creatures;
    if (cr && typeof cr.clearStatus === 'function') { try { cr.clearStatus(c, 'chill'); return; } catch (e) { /* fall through */ } }
    if (c.chillT > 0) c.chillT = 0;
  }

  // a lightning hit of bolt / chain: normal crit roll, or the Supraleiter combo on a chilled creature
  _lightningHit(c, dmg, dirX, dirZ, knock, fx) {
    const s = this.stats;
    const stun = s.lightningStun;
    // final fix: one Supraleiter per creature per MAG_SUPER_IMMUNE s (a blizzard re-chills every 0.5 s — otherwise every
    // bolt in the zone is a ×2.5 crit + burst); while immune the chill stays and the hit rolls normally
    if (this._isChilled(c) && !(MAG_num(c._magSuperT, -1e9) > this._time)) {
      c._magSuperT = this._time + MAG_SUPER_IMMUNE;
      this._clearChill(c);
      const hitDmg = dmg * (s.critMult + s.superMult);
      const x = c.pos.x, y = MAG_bodyY(c), z = c.pos.z;
      const hr = this._hit(c, hitDmg, 'lightning', true, knock, dirX, dirZ, stun, true, true);
      // copy the (combat-owned, reused) result BEFORE the burst's spellHits overwrite it
      const res = hr ? this._superRes : null;
      if (hr) {
        res.killed = !!hr.killed; res.knockedOut = !!hr.knockedOut; res.banished = !!hr.banished; res.crit = hr.crit !== false;
        res.amount = hr.amount !== undefined ? MAG_num(hr.amount, hitDmg) : hitDmg;
      }
      const R = Math.max(0.5, s.superRadius);
      this._shockwave(x, c.pos.y, z, R, hitDmg * 0.5, 6, 'lightning', 0, c, 1, false);
      this._superBurst(x, y, z, R, fx);
      MAG_float(x, y + 1.1, z, MAG_TXT.superconduct, MAG_SUPER_COLOR);
      MAG_sfx('superconduct', 1, 1, x, y, z);
      const p = G.player;
      if (p && p.pos) {
        const dx = p.pos.x - x, dz = p.pos.z - z;
        if (dx * dx + dz * dz < 400) MAG_shake(0.35);
      }
      const e = this._superEvt;
      e.creature = c; e.x = x; e.y = y; e.z = z; e.dmg = res ? res.amount : hitDmg;
      G.events.emit('superconduct', e);
      return res;
    }
    const crit = Math.random() < this._critChance('lightning');
    return this._hit(c, crit ? dmg * s.critMult : dmg, 'lightning', crit, knock, dirX, dirZ, stun, true, true);
  }

  // first target of bolt / chain: the creature the aim ray hits, else soft aim (body centre within 1.5 m of the ray)
  _beamTarget(range) {
    const a = this._aimHit(range, this._aim);
    if (a.kind === 'creature' && MAG_directOk(a.creature)) return a.creature;
    const p = G.player;
    const o = p.getAimOrigin(MAG_v1), d = p.getAimDir(MAG_v2);
    let dx = d.x, dy = d.y, dz = d.z;
    const dl = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (!(dl > 1e-5)) return null;
    dx /= dl; dy /= dl; dz /= dl;
    let s0 = (p.pos.x - o.x) * dx + (p.pos.y + 1.4 - o.y) * dy + (p.pos.z - o.z) * dz;
    s0 = s0 > 0 ? s0 : 0;
    let limit = s0 + range;
    if (a.kind !== 'sky' && a.kind !== 'creature') limit = Math.min(limit, s0 + MAG_num(a.dist, range) + MAG_SOFT_AIM + 0.8);
    const list = G.creatures && G.creatures.list;
    if (!list) return null;
    let best = null, bt = Infinity;
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if (!MAG_directOk(c)) continue;
      const mx = c.pos.x - o.x, my = MAG_bodyY(c) - o.y, mz = c.pos.z - o.z;
      const t = mx * dx + my * dy + mz * dz;
      if (!(t > s0) || t > limit || t >= bt) continue;
      const perp2 = mx * mx + my * my + mz * mz - t * t;
      if (perp2 > MAG_SOFT_AIM * MAG_SOFT_AIM) continue;
      if (this._blocked(c)) continue;
      best = c; bt = t;
    }
    if (best) {
      this._aim.x = best.pos.x; this._aim.y = MAG_bodyY(best); this._aim.z = best.pos.z;
      this._aim.kind = 'creature'; this._aim.creature = best;
    }
    return best;
  }

  _blocked(c) {
    const cr = G.creatures;
    if (cr && typeof cr.structureBetween === 'function') { try { if (cr.structureBetween(c, 'player')) return true; } catch (e) { /* ignore */ } }
    return false;
  }

  _blockedBetween(a, b) {
    const cr = G.creatures;
    if (cr && typeof cr.structureBetween === 'function') { try { return !!cr.structureBetween(a, b); } catch (e) { return false; } }
    return false;
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // spell effects
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  _dispatch(id, r, fx, o) {
    switch (id) {
      case 'bolt': return this._castBolt(r, fx, o);
      case 'chain': return this._castChain(r, fx, o);
      case 'nova': return this._castNova(r, fx);
      case 'storm': return this._castZone('storm', r, fx);
      case 'lance': return this._castLance(r, fx, o);
      case 'shield': return this._castShield(r, fx);
      case 'blizzard': return this._castZone('blizzard', r, fx);
      case 'avatar': return this._castAvatar(r, fx);
      case 'heal': return this._castHeal(r, fx);
      case 'thorns': return this._castThorns(r, fx);
      case 'wolves': return this._castWolves(r, fx);
      case 'ravens': return this._castRavens(r, fx);
      default: return null;
    }
  }

  _castBolt(r, fx, o) {
    const range = this.spellValue('bolt', 'range', r);
    const c = this._beamTarget(range);
    const a = this._aim;
    const ex = c ? c.pos.x : a.x, ey = c ? MAG_bodyY(c) : a.y, ez = c ? c.pos.z : a.z;
    this._beam(o.x, o.y, o.z, ex, ey, ez, 0xe8f4ff, 0xfff0c8, 0.42 * fx, MAG_BEAM_LIFE, fx, r >= 3 ? 3 : 2);
    this._flash(o.x, o.y, o.z, 0xffe27a, 0.5 * fx, 1.1 * fx, 0.16, 0.9);
    this._flash(ex, ey, ez, 0xffe9a8, 0.8 * fx, 2.4 * fx, 0.24, 1);
    this._burst(this._sparks, ex, ey, ez, Math.round(10 * fx), 0xfff2c0, 7, 0.08, 0.35, 6, 2.5);
    if (c) {
      let dx = ex - o.x, dz = ez - o.z;
      const l = Math.sqrt(dx * dx + dz * dz);
      if (l > 1e-4) { dx /= l; dz /= l; } else { dx = 0; dz = 0; }
      this._lightningHit(c, this.spellValue('bolt', 'dmg', r), dx, dz, this.spellValue('bolt', 'knock', r), fx);
    }
  }

  _castChain(r, fx, o) {
    const range = this.spellValue('chain', 'range', r);
    const c = this._beamTarget(range);
    const a = this._aim;
    const ex = c ? c.pos.x : a.x, ey = c ? MAG_bodyY(c) : a.y, ez = c ? c.pos.z : a.z;
    this._beam(o.x, o.y, o.z, ex, ey, ez, 0xe8f4ff, 0xfff0c8, 0.38 * fx, MAG_BEAM_LIFE, fx, r >= 3 ? 3 : 2);
    this._flash(o.x, o.y, o.z, 0xffe27a, 0.5 * fx, 1.1 * fx, 0.16, 0.9);
    this._flash(ex, ey, ez, 0xffe9a8, 0.7 * fx, 2 * fx, 0.22, 1);
    this._burst(this._sparks, ex, ey, ez, Math.round(8 * fx), 0xfff2c0, 7, 0.08, 0.35, 6, 2.5);
    if (!c) return;
    const dmg = this.spellValue('chain', 'dmg', r);
    let dx = ex - o.x, dz = ez - o.z;
    const l = Math.sqrt(dx * dx + dz * dz);
    if (l > 1e-4) { dx /= l; dz /= l; }
    const ch = this._chain;
    ch.hit.length = 0;
    ch.hit.push(c);
    this._lightningHit(c, dmg, dx, dz, 1, fx);
    ch.active = true; ch.t = MAG_num(SPELLS.chain.jumpDelay, 0.06); ch.k = 1;
    ch.jumps = this.spellValue('chain', 'jumps', r);
    ch.falloff = this.spellValue('chain', 'falloff', r);
    ch.dmg = dmg; ch.rank = r; ch.fx = fx;
    ch.prev = c; ch.x = ex; ch.y = ey; ch.z = ez;
    if (ch.jumps <= 0) ch.active = false;
  }

  _updateChain(dt) {
    const ch = this._chain;
    if (!ch.active) return;
    ch.t -= dt;
    if (ch.t > 0) return;
    const list = G.creatures && G.creatures.list;
    const R = MAG_num(SPELLS.chain.jumpRange, 10);
    let best = null, bd = R * R;
    if (list) {
      for (let i = 0; i < list.length; i++) {
        const c = list[i];
        if (!MAG_autoOk(c) || ch.hit.indexOf(c) >= 0) continue;
        const dx = c.pos.x - ch.x, dy = MAG_bodyY(c) - ch.y, dz = c.pos.z - ch.z;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 >= bd) continue;
        if (ch.prev && ch.prev.pos && this._blockedBetween(ch.prev, c)) continue;
        best = c; bd = d2;
      }
    }
    if (!best || ch.hit.length >= MAG_CHAIN_MAX) { ch.active = false; ch.prev = null; ch.hit.length = 0; return; }
    const bx = best.pos.x, by = MAG_bodyY(best), bz = best.pos.z;
    this._beam(ch.x, ch.y, ch.z, bx, by, bz, 0xe8f4ff, 0xfff0c8, 0.34 * ch.fx, MAG_BEAM_LIFE, ch.fx, ch.rank >= 3 ? 3 : 2);
    this._flash(bx, by, bz, 0xffe9a8, 0.6 * ch.fx, 1.8 * ch.fx, 0.22, 1);
    this._burst(this._sparks, bx, by, bz, Math.round(6 * ch.fx), 0xfff2c0, 6, 0.07, 0.3, 6, 2.5);
    let dx = bx - ch.x, dz = bz - ch.z;
    const l = Math.sqrt(dx * dx + dz * dz);
    if (l > 1e-4) { dx /= l; dz /= l; }
    ch.hit.push(best);
    this._lightningHit(best, ch.dmg * Math.pow(ch.falloff, ch.k), dx, dz, 1, ch.fx);
    MAG_sfx('spell_chain', 0.45, 1.1 + ch.k * 0.05, bx, by, bz);
    ch.prev = best; ch.x = bx; ch.y = by; ch.z = bz;
    ch.k++;
    if (ch.k > ch.jumps) { ch.active = false; ch.prev = null; ch.hit.length = 0; }
    else ch.t += MAG_num(SPELLS.chain.jumpDelay, 0.06);
  }

  _castNova(r, fx) {
    const p = G.player;
    const x = p.pos.x, y = p.pos.y, z = p.pos.z;
    const R = this.spellValue('nova', 'radius', r);
    let dmg = this.spellValue('nova', 'dmg', r);
    const crit = Math.random() < this._critChance('lightning');
    if (crit) dmg *= this.stats.critMult;
    this._shockwave(x, y, z, R, dmg, this.spellValue('nova', 'knock', r), 'lightning', this.spellValue('nova', 'stun', r),
      p.mount || null, MAG_num(SPELLS.nova.minFall, 0.5), crit);
    // FX: ground ring + light dome + radial arcs + sparks
    this._ring(x, y + 0.25, z, 0.4, R, 0.5, 0xcfe8ff, 1);
    this._ring(x, y + 0.35, z, 0.2, R * 0.6, 0.38, 0xffe27a, 0.8);
    const nv = this._nova;
    if (nv) { nv.active = true; nv.t = 0; nv.r = R; nv.x = x; nv.y = y; nv.z = z; nv.mesh.visible = true; }
    this._flash(x, y + 1.2, z, 0xffe9a8, 1.5 * fx, 4.5 * fx, 0.35, 1);
    const arcs = r >= 3 ? 4 : 3;
    for (let i = 0; i < arcs; i++) {
      const a = Math.random() * Math.PI * 2, d = R * (0.65 + Math.random() * 0.3);
      const ex = x + Math.cos(a) * d, ez = z + Math.sin(a) * d;
      this._beam(x, y + 1.2, z, ex, MAG_ground(ex, ez) + 0.3, ez, 0xe8f4ff, 0xcfe4ff, 0.22 * fx, 0.24, fx, 2);
    }
    const n = Math.round(26 * fx);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = R * (1.4 + Math.random() * 1.2);
      this._sparks.spawn(x + Math.cos(a) * 0.6, y + 0.4 + Math.random() * 1.2, z + Math.sin(a) * 0.6, Math.cos(a) * sp, 1 + Math.random() * 3,
        Math.sin(a) * sp, 0.09 * fx, 0.45 + Math.random() * 0.25, Math.random() < 0.5 ? 0xffe9a8 : 0xcfe8ff, 4, 2.2, -1e9, 0.06);
    }
    MAG_shake(0.3);
  }

  _castLance(r, fx, o) {
    const range = this.spellValue('lance', 'range', r);
    const a = this._aimHit(range, this._aim);
    let dx = a.x - o.x, dy = a.y - o.y, dz = a.z - o.z;
    let l = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (!(l > 1.5)) {
      const d = G.player.getAimDir(MAG_v2);
      dx = d.x; dy = d.y; dz = d.z;
      l = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (!(l > 1e-5)) { dx = Math.sin(G.player.camYaw || 0); dy = 0; dz = Math.cos(G.player.camYaw || 0); l = 1; }
    }
    dx /= l; dy /= l; dz /= l;
    // pool: a free slot, else recycle the oldest
    let L = null, oldest = null;
    for (let i = 0; i < this._lances.length; i++) {
      const q = this._lances[i];
      if (!q.active) { L = q; break; }
      if (!oldest || q.age > oldest.age) oldest = q;
    }
    if (!L) L = oldest;
    const speed = MAG_num(SPELLS.lance.speed, 38);
    L.active = true; L.x = o.x; L.y = o.y; L.z = o.z; L.ux = dx; L.uy = dy; L.uz = dz; L.speed = speed;
    L.life = range / speed; L.age = 0; L.rank = r; L.fx = fx;
    L.dmg = this.spellValue('lance', 'dmg', r);
    L.grp.position.set(o.x, o.y, o.z);
    L.grp.quaternion.setFromUnitVectors(MAG_Z, MAG_v3.set(dx, dy, dz));
    L.grp.scale.setScalar(0.85 + 0.25 * fx);
    L.trail.scale.set(0.5 * fx, 1, 2.2 + 1.3 * fx);
    // final fix: seen from behind (the lance flies along the camera ray) only the head reads — larger, and it grows with the rank
    L.head.scale.set(0.75 + 0.75 * fx, 0.75 + 0.75 * fx, 1);
    L.grp.visible = true;
    this._flash(o.x, o.y, o.z, 0x9fe0ff, 0.4 * fx, 1.0 * fx, 0.18, 0.8);
    this._burst(this._shards, o.x, o.y, o.z, Math.round(5 * fx), 0xcff0ff, 3, 0.06, 0.3, 4, 1.5);
  }

  _updateLances(dt, px, pz) {
    for (let i = 0; i < this._lances.length; i++) {
      const L = this._lances[i];
      if (!L.active) continue;
      L.age += dt;
      const step = Math.min(L.speed * dt, Math.max(0, L.life * L.speed - (L.age - dt) * L.speed));
      if (step > 0) {
        const h = this._segHit(L.x, L.y, L.z, L.ux, L.uy, L.uz, step, this._seg);
        if (h) { this._lanceImpact(L, h); continue; }
        L.x += L.ux * step; L.y += L.uy * step; L.z += L.uz * step;
      }
      if (L.age >= L.life) { this._lanceImpact(L, null); continue; }
      L.grp.position.set(L.x, L.y, L.z);
      const dx = L.x - px, dz = L.z - pz;
      L.grp.visible = dx * dx + dz * dz < MAG_CULL * MAG_CULL;
      // roll the trail plane around the flight axis so it faces the camera
      const cam = G.camera;
      if (cam && L.grp.visible) {
        MAG_v3.set(cam.position.x - L.x, cam.position.y - L.y, cam.position.z - L.z);
        MAG_q2.copy(L.grp.quaternion).invert();
        MAG_v3.applyQuaternion(MAG_q2);
        L.trail.rotation.z = Math.atan2(-MAG_v3.x, MAG_v3.y);
        L.core.rotation.z += dt * 9;
      }
      // frost mist along the way (final fix: a denser, larger stream that grows with the rank — the trail plane is edge-on
      // from the player's camera)
      if (L.grp.visible) {
        let m = 0.9 * L.fx;
        while (m > 0) {
          if (m >= 1 || Math.random() < m) {
            const back = Math.random() * step;
            this._shards.spawn(L.x - L.ux * (0.4 + back), L.y - L.uy * (0.4 + back), L.z - L.uz * (0.4 + back), (Math.random() - 0.5) * 1.2,
              (Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 1.2, 0.05 + 0.035 * L.fx, 0.4, Math.random() < 0.5 ? 0xe0f6ff : 0x9fd8ff, 0, 2, -1e9, 0.1);
          }
          m -= 1;
        }
      }
    }
  }

  _lanceImpact(L, h) {
    L.active = false;
    L.grp.visible = false;
    const x = h ? h.x : L.x, y = h ? h.y : L.y, z = h ? h.z : L.z;
    const c = h && h.kind === 'creature' ? h.creature : null;
    if (c && MAG_directOk(c)) {
      const crit = Math.random() < this._critChance('frost');
      const res = this._hit(c, crit ? L.dmg * this.stats.critMult : L.dmg, 'frost', crit, 0.6, L.ux, L.uz, 0, true, true);
      if (c.alive !== false && !(res && res.killed)) this._applyFrost(c);
      MAG_sfx(SPELLS.lance.hitSnd || 'ice_hit', 0.9, 0.95 + Math.random() * 0.1, x, y, z);
    } else if (h) MAG_sfx(SPELLS.lance.hitSnd || 'ice_hit', 0.5, 1.1, x, y, z);
    const n = Math.round(16 * L.fx);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, u = Math.random() * 2 - 1, s = 3 + Math.random() * 4;
      const k = Math.sqrt(1 - u * u);
      this._shards.spawn(x, y, z, Math.cos(a) * k * s - L.ux * 2, u * s * 0.8 + 2, Math.sin(a) * k * s - L.uz * 2, 0.07 + Math.random() * 0.05,
        0.4 + Math.random() * 0.3, Math.random() < 0.5 ? 0xcff0ff : 0x8fd8ff, 9, 1.2, -1e9, 0.05);
    }
    this._flash(x, y, z, 0x9fe0ff, 0.6 * L.fx, 1.6 * L.fx, 0.22, 1);
  }

  _castShield(r, fx) {
    const max = this.spellValue('shield', 'absorb', r);
    const sh = this.effects.shield;
    const dur = MAG_num(SPELLS.shield.dur, 20);
    sh.left = dur; sh.total = dur; sh.absorb = max; sh.max = max; sh.rank = r;
    const b = this._bubble;
    if (b) { b.appear = 0; b.fx = fx; b.hit = 0.6; }
    const p = G.player;
    this._burst(this._shards, p.pos.x, p.pos.y + 1, p.pos.z, Math.round(14 * fx), 0xcff0ff, 4, 0.06, 0.5, 2, 1.5);
    this._ring(p.pos.x, p.pos.y + 0.2, p.pos.z, 0.4, 2.2 * fx, 0.4, 0x8fd8ff, 0.8);
  }

  _shieldBreak() {
    const sh = this.effects.shield;
    const max = sh.max;
    sh.left = 0; sh.absorb = 0;
    const p = G.player;
    const x = p.pos.x, y = p.pos.y, z = p.pos.z;
    const fx = MAGIC.RANK_FX[clamp(sh.rank | 0, 1, 4) - 1] || 1;
    MAG_sfx(SPELLS.shield.breakSnd || 'shield_break', 1, 1, x, y + 1, z);
    const n = Math.round(30 * fx);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, u = Math.random() * 1.6 - 0.6, s = 4 + Math.random() * 5;
      this._shards.spawn(x + Math.cos(a) * 1.1, y + 1 + u, z + Math.sin(a) * 1.1, Math.cos(a) * s, 1.5 + u * 3, Math.sin(a) * s,
        0.08 + Math.random() * 0.06, 0.6 + Math.random() * 0.4, Math.random() < 0.5 ? 0xe0f6ff : 0x8fd8ff, 10, 0.9, -1e9, 0.04);
    }
    if (this._bubble) this._bubble.hit = 1.5;
    if (this.stats.shieldExplode > 0) {
      const R = MAG_num(SPELLS.shield.explodeR, 6);
      const dmg = max * this.stats.shieldExplode * this.stats.frostDmg * this.stats.allDmg;
      this._ring(x, y + 0.25, z, 0.5, R, 0.45, 0x9fe0ff, 1);
      this._flash(x, y + 1, z, 0x9fe0ff, 1.5, 5, 0.35, 1);
      // damage + chill / slow on every creature the burst hits
      const list = G.creatures && G.creatures.list;
      const buf = this._swHits;
      buf.length = 0;
      if (list) {
        for (let i = 0; i < list.length; i++) {
          const c = list[i];
          if (!MAG_autoOk(c)) continue;
          const dx = c.pos.x - x, dz = c.pos.z - z;
          if (Math.sqrt(dx * dx + dz * dz) - MAG_rad(c) > R || Math.abs(c.pos.y - y) > 6) continue;
          buf.push(c);
        }
      }
      const targets = buf.slice();                       // rare event: a copy so the shockwave may reuse the scratch list
      buf.length = 0;
      this._shockwave(x, y, z, R, dmg, MAG_num(SPELLS.shield.explodeKnock, 4), 'frost', 0, p.mount || null, 0.5, false);
      // final fix: frost only where the burst reached (a wall between the creature and the player shelters it, as in the shockwave)
      for (let i = 0; i < targets.length; i++) if (targets[i].alive !== false && !this._blocked(targets[i])) this._applyFrost(targets[i]);
    }
  }

  _castZone(kind, r, fx) {
    const id = kind;
    const range = this.spellValue(id, 'range', r);
    const a = this._aimHit(range, this._aim);
    let x = a.x, y = a.y, z = a.z;
    if (a.kind === 'sky' || a.kind === 'creature' || a.kind === 'node') y = MAG_ground(x, z);
    else if (a.kind === 'water') y = WATER_LEVEL;
    else if (a.kind === 'structure') { const g = MAG_ground(x, z); if (y - g > 1) y = g; }   // a wall face → its foot
    if (!(y === y)) y = MAG_ground(x, z);
    if (y < WATER_LEVEL) y = WATER_LEVEL;
    // a free record, else the oldest
    let Z = null, oldest = null;
    for (let i = 0; i < this._zones.length; i++) {
      const q = this._zones[i];
      if (!q.active) { Z = q; break; }
      if (!oldest || q.born < oldest.born) oldest = q;
    }
    if (!Z) { Z = oldest; this._endZone(Z); }
    Z.active = true; Z.kind = kind; Z.id = id; Z.x = x; Z.y = y; Z.z = z; Z.rank = r; Z.fx = fx; Z.born = this._time;
    Z.r = this.spellValue(id, 'radius', r);
    Z.dur = this.spellValue(id, 'dur', r);
    Z.dmg = this.spellValue(id, 'dmg', r);
    Z.t = 0; Z.ticks = 0; Z.acc = 0; Z.strikes = 0;
    Z.tick = kind === 'blizzard' ? MAG_num(SPELLS.blizzard.tick, 0.5) : MAG_num(SPELLS.storm.interval, 0.45);
    Z.tickT = kind === 'blizzard' ? Z.tick : MAG_num(SPELLS.storm.first, 0.8);
    Z.rec0 = null; Z.rec1 = null; Z.sndT = -100;
    // tilt the disc to the terrain under it
    const h = Z.r * 0.5;
    const hx0 = MAG_ground(x - h, z), hx1 = MAG_ground(x + h, z), hz0 = MAG_ground(x, z - h), hz1 = MAG_ground(x, z + h);
    let gx = (hx1 - hx0) / (2 * h), gz = (hz1 - hz0) / (2 * h);
    MAG_v3.set(-gx, 1, -gz).normalize();
    if (MAG_v3.y < 0.75) { MAG_v3.set(0, 1, 0); gx = 0; gz = 0; }
    // final fix: lift only by the terrain that rises ABOVE the fitted plane (8 rim + 8 mid samples), capped at 0.6 m —
    // the old 0.25·|Δh| lift floated the disc up to 3.7 m over a hillside (cast time only, no allocation)
    let lift = 0;
    for (let k = 0; k < 16; k++) {
      const a = (k & 7) / 8 * Math.PI * 2, d = Z.r * (k < 8 ? 0.95 : 0.5);
      const sx = Math.cos(a) * d, sz = Math.sin(a) * d;
      const above = MAG_ground(x + sx, z + sz) - (y + gx * sx + gz * sz);
      if (above > lift) lift = above;
    }
    Z.holder.position.set(x, y + 0.12 + Math.min(0.6, lift), z);
    Z.holder.quaternion.setFromUnitVectors(MAG_Y, MAG_v3);
    Z.disc.scale.setScalar(0.01);
    Z.mat.color.setHex(kind === 'blizzard' ? 0x8fd8ff : 0xffe27a);
    Z.mat.opacity = 0;
    Z.holder.visible = true;
    if (kind === 'storm') {
      const cl = this._cloud;
      cl.zone = Z; cl.k = 0; cl.flash = 0; cl.r = Z.r; cl.fx = fx;
      cl.grp.position.set(x, y + MAG_num(SPELLS.storm.boltHeight, 28) - 1.5, z);
      cl.grp.visible = true;
      const R = Z.r * (0.85 + 0.25 * fx);
      cl.disc.scale.set(R * 1.15, 1, R * 1.15);
      for (let i = 0; i < cl.sprites.length; i++) {
        const s = cl.sprites[i], ang = i / cl.sprites.length * Math.PI * 2;
        const d = R * (i % 2 ? 0.55 : 0.25);
        s.position.set(Math.cos(ang) * d, -0.6 - (i % 3) * 0.5, Math.sin(ang) * d);
        const sz = R * (1.0 + (i % 3) * 0.25);
        s.scale.set(sz, sz * 0.55, 1);
      }
      this._ring(x, y + 0.3, z, 0.5, Z.r, 0.6, 0xffe27a, 0.7);
    } else {
      this._ring(x, y + 0.3, z, 0.5, Z.r, 0.5, 0x9fe0ff, 0.8);
      this._burst(this._shards, x, y + 1, z, Math.round(18 * fx), 0xcff0ff, 6, 0.08, 0.6, 3, 1.2);
    }
  }

  _endZone(Z) {
    if (!Z) return;
    Z.active = false;
    Z.holder.visible = false;
    Z.rec0 = null; Z.rec1 = null;
    const cl = this._cloud;
    if (cl && cl.zone === Z) { cl.zone = null; }
  }

  _updateZones(dt, px, pz) {
    for (let i = 0; i < this._zones.length; i++) {
      const Z = this._zones[i];
      if (!Z.active) continue;
      Z.t += dt;
      const dx = Z.x - px, dz = Z.z - pz;
      const near = dx * dx + dz * dz < MAG_CULL * MAG_CULL;
      // visuals: fade in 0.3 s, out over the last 0.6 s
      const fin = Math.min(1, Z.t / 0.3), fout = Math.min(1, Math.max(0, (Z.dur - Z.t) / 0.6));
      const k = Math.min(fin, fout);
      Z.holder.visible = near && k > 0.01;
      Z.disc.scale.setScalar(Z.r * (0.6 + 0.4 * fin));
      Z.disc.rotation.y += dt * (Z.kind === 'blizzard' ? 0.5 : -0.35);
      Z.mat.opacity = k * (Z.kind === 'blizzard' ? 0.9 : 0.65) * (0.85 + 0.15 * Math.sin(Z.t * 7));
      if (Z.kind === 'blizzard') this._tickBlizzard(Z, dt, near);
      else this._tickStorm(Z, dt, near);
      if (Z.t >= Z.dur) this._endZone(Z);
    }
    // storm cloud follows its zone
    const cl = this._cloud;
    if (cl) {
      const Z = cl.zone;
      if (Z && Z.active) {
        const fin = Math.min(1, Z.t / 0.6), fout = Math.min(1, Math.max(0, (Z.dur - Z.t) / 0.8));
        cl.k = Math.min(fin, fout);
      } else cl.k = Math.max(0, cl.k - dt * 1.5);
      if (cl.k <= 0.001) { if (cl.grp.visible) cl.grp.visible = false; }
      else {
        const dx = cl.grp.position.x - px, dz = cl.grp.position.z - pz;
        cl.grp.visible = dx * dx + dz * dz < MAG_CULL * MAG_CULL;
        cl.flash = Math.max(0, cl.flash - dt * 6);
        cl.dmat.opacity = 0.72 * cl.k;
        cl.smat.opacity = 0.92 * cl.k;
        const f = cl.flash;
        cl.smat.color.setRGB(0.12 + 0.6 * f, 0.13 + 0.6 * f, 0.17 + 0.62 * f);
        cl.dmat.color.setRGB(0.05 + 0.25 * f, 0.055 + 0.25 * f, 0.07 + 0.28 * f);
        cl.grp.rotation.y += dt * 0.12;
      }
    }
  }

  _tickBlizzard(Z, dt, near) {
    // shard rain (count × RANK_FX)
    if (near && Z.t < Z.dur - 0.3) {
      Z.acc += dt * 125 * Z.fx;
      while (Z.acc >= 1) {
        Z.acc -= 1;
        const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * Z.r;
        const x = Z.x + Math.cos(a) * d, z = Z.z + Math.sin(a) * d;
        this._shards.spawn(x - 2.5, Z.y + 6 + Math.random() * 3, z - 1.2, 4 + Math.random() * 2, -16 - Math.random() * 6, 2 + Math.random(),
          0.05 + Math.random() * 0.05, 1.2, Math.random() < 0.7 ? 0xcff0ff : 0x8fd8ff, 6, 0, Z.y - 0.2, 0.02);
        if (Math.random() < 0.25) {
          this._sparks.spawn(x, Z.y + 0.4 + Math.random() * 2.5, z, Math.cos(a + 1.6) * 3, 0.2, Math.sin(a + 1.6) * 3, 0.05, 0.8,
            0x8fb8d8, -0.3, 0.6, -1e9, 0.3);
        }
      }
    }
    Z.tickT -= dt;
    while (Z.tickT <= 0 && Z.t <= Z.dur + 1e-6) {
      Z.tickT += Z.tick;
      const even = Z.ticks % 2 === 0;
      Z.ticks++;
      const list = G.creatures && G.creatures.list;
      if (!list) continue;
      const buf = this._swHits;
      buf.length = 0;
      for (let i = 0; i < list.length; i++) {
        const c = list[i];
        if (!MAG_autoOk(c)) continue;
        const dx = c.pos.x - Z.x, dz = c.pos.z - Z.z, rr = Z.r + MAG_rad(c);
        if (dx * dx + dz * dz > rr * rr || Math.abs(c.pos.y - Z.y) > 6) continue;
        buf.push(c);
      }
      for (let i = 0; i < buf.length; i++) {
        const c = buf[i];
        const res = this._hit(c, Z.dmg, 'frost', false, 0, 0, 0, 0, even, i === 0);
        if (c.alive !== false && !(res && res.killed)) this._applyFrost(c);
      }
      buf.length = 0;
    }
  }

  _tickStorm(Z, dt, near) {
    // rain streaks under the cloud
    if (near && Z.t < Z.dur - 0.3) {
      Z.acc += dt * 70 * Z.fx;
      while (Z.acc >= 1) {
        Z.acc -= 1;
        const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * Z.r * 1.1;
        this._sparks.spawn(Z.x + Math.cos(a) * d - 3, Z.y + 12 + Math.random() * 6, Z.z + Math.sin(a) * d, 5, -30, 0, 0.03, 0.9, 0x6f7f9c, 0, 0,
          Z.y, 0.06);
      }
    }
    Z.tickT -= dt;
    if (Z.tickT > 0 || Z.t > Z.dur - 0.05) return;
    Z.tickT += Z.tick;
    // target: a random valid creature in the disc not struck in the last 2 strikes, else a random point
    const list = G.creatures && G.creatures.list;
    let n = 0, pick = null;
    if (list) {
      for (let i = 0; i < list.length; i++) {
        const c = list[i];
        if (!MAG_autoOk(c) || c === Z.rec0 || c === Z.rec1) continue;
        const dx = c.pos.x - Z.x, dz = c.pos.z - Z.z;
        if (dx * dx + dz * dz > Z.r * Z.r || Math.abs(c.pos.y - Z.y) > 8) continue;
        n++;
        if (Math.random() * n < 1) pick = c;                    // reservoir sampling: uniform without a list
      }
      // final fix: the last-2-strikes rule only spreads the strikes; a lone target (boss) is struck every time
      if (!pick && (Z.rec0 || Z.rec1)) {
        for (let i = 0; i < list.length; i++) {
          const c = list[i];
          if (!MAG_autoOk(c)) continue;
          const dx = c.pos.x - Z.x, dz = c.pos.z - Z.z;
          if (dx * dx + dz * dz > Z.r * Z.r || Math.abs(c.pos.y - Z.y) > 8) continue;
          n++;
          if (Math.random() * n < 1) pick = c;
        }
      }
    }
    let x, y, z;
    if (pick) { x = pick.pos.x; y = pick.pos.y; z = pick.pos.z; }
    else {
      const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * Z.r;
      x = Z.x + Math.cos(a) * d; z = Z.z + Math.sin(a) * d; y = MAG_ground(x, z);
      if (y < WATER_LEVEL) y = WATER_LEVEL;
    }
    Z.rec1 = Z.rec0; Z.rec0 = pick;
    Z.strikes++;
    const top = Z.y + MAG_num(SPELLS.storm.boltHeight, 28);
    const hy = pick ? MAG_bodyY(pick) : y + 0.1;
    if (near) {
      this._beam(x + (Math.random() - 0.5) * 3, top, z + (Math.random() - 0.5) * 3, x, hy, z, 0xeaf6ff, 0xfff0c8, 0.9 * Z.fx, 0.24, Z.fx * 1.6, 3);
      this._ring(x, y + 0.25, z, 0.3, MAG_num(SPELLS.storm.splashR, 2.5) * (0.9 + 0.3 * Z.fx), 0.35, 0xffe27a, 1);
      this._flash(x, y + 0.6, z, 0xfff2c0, 2 * Z.fx, 5 * Z.fx, 0.3, 1);
      this._burst(this._sparks, x, y + 0.3, z, Math.round(16 * Z.fx), 0xffe9a8, 9, 0.09, 0.45, 9, 2);
      if (this._cloud) this._cloud.flash = 1;
    }
    const s = this.stats;
    if (pick) {
      const crit = Math.random() < this._critChance('lightning');
      const dmg = crit ? Z.dmg * s.critMult : Z.dmg;
      this._hit(pick, dmg, 'lightning', crit, MAG_num(SPELLS.storm.knock, 6) * 0.5, 0, 0, s.lightningStun, true, true);
      this._shockwave(x, y, z, MAG_num(SPELLS.storm.splashR, 2.5), dmg * MAG_num(SPELLS.storm.splash, 0.5), MAG_num(SPELLS.storm.knock, 6),
        'lightning', 0, pick, 1, false);
    } else {
      this._shockwave(x, y, z, MAG_num(SPELLS.storm.splashR, 2.5), Z.dmg * MAG_num(SPELLS.storm.splash, 0.5), MAG_num(SPELLS.storm.knock, 6),
        'lightning', 0, null, 1, false);
    }
    if (this._time - Z.sndT >= MAG_num(SPELLS.storm.strikeSndGap, 0.3)) {
      Z.sndT = this._time;
      MAG_sfx(SPELLS.storm.strikeSnd || 'thunder', 0.8, 0.9 + Math.random() * 0.2, x, y, z);
    }
    const p = G.player;
    if (p && p.pos) {
      const dx = p.pos.x - x, dz = p.pos.z - z, R = MAG_num(SPELLS.storm.shakeR, 25);
      if (dx * dx + dz * dz < R * R) MAG_shake(MAG_num(SPELLS.storm.shake, 0.25));
    }
  }

  _castAvatar(r, fx) {
    const av = this.effects.avatar;
    const d = this.spellValue('avatar', 'dur', r);
    av.left = d; av.total = d; av.rank = r;
    this._setIce(true);
    const p = G.player;
    const x = p.pos.x, y = p.pos.y, z = p.pos.z;
    this._ring(x, y + 0.25, z, 0.5, 4.5 * fx, 0.6, 0x9fe0ff, 1);
    this._flash(x, y + 1.2, z, 0xbfeaff, 1.5 * fx, 4.5 * fx, 0.45, 1);
    const n = Math.round(36 * fx);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = 2 + Math.random() * 4;
      this._shards.spawn(x + Math.cos(a) * 0.6, y + 0.2 + Math.random() * 2, z + Math.sin(a) * 0.6, Math.cos(a) * s, 3 + Math.random() * 5,
        Math.sin(a) * s, 0.08 + Math.random() * 0.07, 0.8 + Math.random() * 0.4, Math.random() < 0.5 ? 0xe0f6ff : 0x8fd8ff, 9, 0.6, -1e9, 0.03);
    }
    MAG_shake(0.25);
  }

  _castHeal(r, fx) {
    const p = G.player;
    const h = this.spellValue('heal', 'heal', r), st = this.spellValue('heal', 'stamina', r);
    if (typeof p.heal === 'function') p.heal(h);
    const ms = p.attr ? MAG_num(p.attr.maxStamina, 100) : 100;
    p.stamina = Math.min(ms, MAG_num(p.stamina, 0) + st);
    MAG_float(p.pos.x, p.pos.y + 2.2, p.pos.z, '+' + Math.round(h), MAG_HEAL_COLOR);
    const hf = this._healFx;
    if (hf) { hf.active = true; hf.t = 0; hf.fx = fx; hf.grp.visible = true; }
    this._flash(p.pos.x, p.pos.y + 1, p.pos.z, 0x9fffb0, 1.2 * fx, 3.5 * fx, 0.5, 0.9);
    const n = Math.round(24 * fx);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, d = 0.3 + Math.random() * 0.9;
      this._sparks.spawn(p.pos.x + Math.cos(a) * d, p.pos.y + Math.random() * 0.6, p.pos.z + Math.sin(a) * d, 0, 2.5 + Math.random() * 3, 0,
        0.06 + Math.random() * 0.04, 0.8 + Math.random() * 0.6, Math.random() < 0.6 ? 0x9fffb0 : 0xe8ffd0, -1, 0.8, -1e9, 0.15);
    }
  }

  _castThorns(r, fx) {
    const th = this.effects.thorns;
    const d = this.spellValue('thorns', 'dur', r);
    th.left = d; th.total = d; th.rank = r;
    th.reflect = this.spellValue('thorns', 'reflect', r);
    if (this._thorns) this._thorns.fx = fx;
    const p = G.player;
    this._ring(p.pos.x, p.pos.y + 0.2, p.pos.z, 0.3, 2.4 * fx, 0.45, 0x9fffb0, 0.9);
    this._burst(this._sparks, p.pos.x, p.pos.y + 1, p.pos.z, Math.round(16 * fx), 0x9fffb0, 4, 0.06, 0.6, 1, 1.5);
  }

  _castWolves(r, fx) {
    const cr = G.creatures, p = G.player;
    const life = this.spellValue('wolves', 'dur', r);
    this._wolvesTotal = life;
    if (cr && typeof cr.summonSpiritWolves === 'function') {
      try {
        cr.summonSpiritWolves(this.spellValue('wolves', 'count', r), { life, level: MAG_craftLevel(), power: this.spiritPower(r) });
      } catch (e) { console.error('[Magic] summoning the spirit wolves failed:', e); }
    }
    this._ring(p.pos.x, p.pos.y + 0.2, p.pos.z, 0.3, 3 * fx, 0.5, 0x9fffe0, 0.9);
    this._flash(p.pos.x, p.pos.y + 1, p.pos.z, 0x9fffe0, 1 * fx, 3 * fx, 0.4, 0.8);
  }

  _castRavens(r, fx) {
    const rv = this.effects.ravens;
    const d = this.spellValue('ravens', 'dur', r);
    rv.left = d; rv.total = d; rv.rank = r;
    rv.n = clamp(this.spellValue('ravens', 'count', r), 1, MAG_RAVENS);
    rv.dmg = this.spellValue('ravens', 'dmg', r);
    rv.heal = this.spellValue('ravens', 'heal', r);
    this._ravenHealT = 0;
    const p = G.player;
    const strikeT = MAG_num(SPELLS.ravens.strikeT, 1.2);
    for (let i = 0; i < this._ravens.length; i++) {
      const R = this._ravens[i];
      if (i < rv.n) {
        R.mode = 0; R.t = 0; R.tgt = null;
        R.strikeT = 0.6 + i * strikeT / rv.n;
        R.ph = i / rv.n * Math.PI * 2;
        R.x = p.pos.x + Math.cos(R.ph) * 4; R.y = p.pos.y + 7 + Math.random() * 2; R.z = p.pos.z + Math.sin(R.ph) * 4;
        R.scale = 0.9 + 0.12 * fx;
        R.grp.scale.setScalar(R.scale);
        R.grp.position.set(R.x, R.y, R.z);
        R.grp.visible = true;
      } else { R.mode = -1; R.grp.visible = false; R.tgt = null; }
    }
    this._ring(p.pos.x, p.pos.y + 0.2, p.pos.z, 0.4, 4 * fx, 0.6, 0xb9a8ff, 1);
    this._flash(p.pos.x, p.pos.y + 2.5, p.pos.z, 0xb9a8ff, 1.5 * fx, 5 * fx, 0.5, 0.9);
    this._burst(this._sparks, p.pos.x, p.pos.y + 2, p.pos.z, Math.round(24 * fx), 0xb9a8ff, 6, 0.08, 0.7, 1, 1.2);
  }

  _ravenTarget() {
    const cr = G.creatures, p = G.player;
    const R = MAG_num(SPELLS.ravens.reach, 14);
    if (!cr || !p) return null;
    let t = null;
    if (typeof cr.nearestHostileTo === 'function') { try { t = cr.nearestHostileTo(p.pos, R); } catch (e) { t = null; } }
    // final fix: no dives through walls (a creature sheltered from the player is no target)
    if (t && MAG_autoOk(t) && !this._blocked(t)) return t;
    const list = cr.list;
    if (!list) return null;
    let best = null, bd = R * R;
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if (!MAG_autoOk(c) || c.target !== 'player' || c === t) continue;
      const dx = c.pos.x - p.pos.x, dz = c.pos.z - p.pos.z, d2 = dx * dx + dz * dz;
      if (d2 < bd && !this._blocked(c)) { bd = d2; best = c; }
    }
    return best;
  }

  _updateRavens(dt) {
    const rv = this.effects.ravens;
    const p = G.player;
    if (!p || !p.pos) return;
    const T = this._time, o = this._ravenOpts;
    const diveT = MAG_num(SPELLS.ravens.diveT, 0.35), retT = MAG_num(SPELLS.ravens.returnT, 0.4), strikeT = MAG_num(SPELLS.ravens.strikeT, 1.2);
    const reach = MAG_num(SPELLS.ravens.reach, 14);
    // final fix: the orbit centre sits MAG_RAVEN_AHEAD m ahead of the player (away from the third-person camera) and
    // ravens close to the lens shrink away — a rank-IV swarm no longer sweeps wings across the whole view
    const cam = G.camera;
    const cx = cam ? cam.position.x : p.pos.x, cy = cam ? cam.position.y : p.pos.y + 100, cz = cam ? cam.position.z : p.pos.z;
    let fwx = p.pos.x - cx, fwz = p.pos.z - cz;
    const fwl = Math.sqrt(fwx * fwx + fwz * fwz);
    if (fwl > 1e-3) { fwx /= fwl; fwz /= fwl; } else { fwx = 0; fwz = 0; }
    const ccx = p.pos.x + fwx * MAG_RAVEN_AHEAD, ccz = p.pos.z + fwz * MAG_RAVEN_AHEAD;
    for (let i = 0; i < this._ravens.length; i++) {
      const R = this._ravens[i];
      if (R.mode < 0) continue;
      const ang = T * 1.3 + R.ph;
      const ox = ccx + Math.cos(ang) * R.rr, oz = ccz + Math.sin(ang) * R.rr;
      const oy = p.pos.y + R.hh + 0.25 * Math.sin(T * 2.1 + R.ph * 3);
      const lx = R.x, lz = R.z;
      if (R.mode === 0) {
        const k = 1 - Math.exp(-dt * 5);
        R.x += (ox - R.x) * k; R.y += (oy - R.y) * k; R.z += (oz - R.z) * k;
        R.strikeT -= dt;
        if (R.strikeT <= 0 && rv.left > 0.2) {
          R.strikeT = strikeT;
          const t = this._ravenTarget();
          if (t) {
            const dx = t.pos.x - p.pos.x, dz = t.pos.z - p.pos.z;
            if (dx * dx + dz * dz <= reach * reach) { R.mode = 1; R.t = 0; R.tgt = t; R.sx = R.x; R.sy = R.y; R.sz = R.z; }
          }
        }
        o.dive = false; o.flap = 1;
      } else if (R.mode === 1) {
        R.t += dt;
        const c = R.tgt;
        if (c && c.pos) { R.ex = c.pos.x; R.ey = MAG_bodyY(c); R.ez = c.pos.z; }
        const u = Math.min(1, R.t / diveT), e = u * u;
        R.x = R.sx + (R.ex - R.sx) * e; R.y = R.sy + (R.ey - R.sy) * e; R.z = R.sz + (R.ez - R.sz) * e;
        if (u >= 1) {
          if (c && MAG_autoOk(c)) {
            this._hit(c, rv.dmg, 'nature', false, 1, c.pos.x - p.pos.x, c.pos.z - p.pos.z, 0, true, true);
            this._burst(this._sparks, R.x, R.y, R.z, 8, 0xb9a8ff, 5, 0.07, 0.35, 3, 2);
          }
          R.mode = 2; R.t = 0; R.tgt = null; R.sx = R.x; R.sy = R.y; R.sz = R.z;
        }
        o.dive = true; o.flap = 0.3;
      } else {
        R.t += dt;
        const u = Math.min(1, R.t / retT), e = 1 - (1 - u) * (1 - u);
        R.x = R.sx + (ox - R.sx) * e; R.y = R.sy + (oy - R.sy) * e; R.z = R.sz + (oz - R.sz) * e;
        if (u >= 1) R.mode = 0;
        o.dive = false; o.flap = 1.4;
      }
      const vx = R.x - lx, vz = R.z - lz;
      if (vx * vx + vz * vz > 1e-6) R.yaw = Math.atan2(vx, vz);
      R.grp.position.set(R.x, R.y, R.z);
      {
        const qx = R.x - cx, qy = R.y - cy, qz = R.z - cz, dc = Math.sqrt(qx * qx + qy * qy + qz * qz);
        const k = clamp((dc - MAG_RAVEN_FADE0) / (MAG_RAVEN_FADE1 - MAG_RAVEN_FADE0), 0, 1);
        R.grp.scale.setScalar(R.scale * (k * k * (3 - 2 * k)));
        R.grp.visible = k > 0.02;
        R.camK = k;
      }
      R.grp.rotation.y = R.yaw;
      R.grp.rotation.x = R.mode === 1 ? 0.6 : 0;
      if (R.h && typeof R.h.update === 'function') { try { R.h.update(dt, T + i * 0.37, o); } catch (e) { /* ignore */ } }
      // violet spirit wisps
      if (Math.random() < 0.18) {
        this._sparks.spawn(R.x, R.y, R.z, (Math.random() - 0.5) * 0.6, -0.4, (Math.random() - 0.5) * 0.6, 0.05, 0.5, 0xb9a8ff, -0.5, 1, -1e9, 0.1);
      }
    }
  }

  _hideRavens(puff) {
    for (let i = 0; i < this._ravens.length; i++) {
      const R = this._ravens[i];
      if (R.mode >= 0 && puff && this._sparks) this._burst(this._sparks, R.x, R.y, R.z, 6, 0xb9a8ff, 3, 0.07, 0.5, 0, 1.5);
      R.mode = -1; R.tgt = null; R.grp.visible = false;
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // FX primitives
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  _burst(pool, x, y, z, n, hex, speed, size, life, grav, drag) {
    if (!pool) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, u = Math.random() * 2 - 1, k = Math.sqrt(1 - u * u), s = speed * (0.4 + Math.random() * 0.8);
      pool.spawn(x, y, z, Math.cos(a) * k * s, u * s + speed * 0.3, Math.sin(a) * k * s, size * (0.7 + Math.random() * 0.6),
        life * (0.7 + Math.random() * 0.6), hex, grav, drag, -1e9, 0.08);
    }
  }

  _beam(ax, ay, az, bx, by, bz, coreHex, glowHex, width, life, fx, strands) {
    let B = null, oldest = null;
    for (let i = 0; i < this._beams.length; i++) {
      const q = this._beams[i];
      if (!q.active) { B = q; break; }
      if (!oldest || q.born < oldest.born) oldest = q;
    }
    if (!B) B = oldest;
    if (!B) return;
    B.active = true; B.t = 0; B.life = life; B.born = this._time;
    B.ax = ax; B.ay = ay; B.az = az; B.bx = bx; B.by = by; B.bz = bz;
    const len = Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay) + (bz - az) * (bz - az));
    B.amp = Math.min(1.6, 0.08 + len * 0.045) * (0.8 + 0.2 * fx);
    // horizontal beams bow upwards right after the hand (peak at ≈ 30 % of the way): seen over the caster's shoulder the
    // bolt rises above the head instead of running hidden along the view axis; vertical strikes stay straight
    B.arc = len > 1e-3 ? Math.min(1.5, 0.08 * len) * (1 - Math.abs(by - ay) / len) : 0;
    B.width = width; B.strands = strands; B.endS = fx;
    B.mat.color.setHex(coreHex);
    B.rmat.color.setHex(glowHex);
    B.smat.color.setHex(glowHex);
    B.line.geometry.setDrawRange(0, strands * (MAG_BEAM_PTS - 1) * 2);
    this._jag(B);
    B.line.visible = true; B.ribbon.visible = true; B.s0.visible = true; B.s1.visible = true;
    B.s0.position.set(ax, ay, az); B.s1.position.set(bx, by, bz);
  }

  _jag(B) {
    const ax = B.ax, ay = B.ay, az = B.az;
    let dx = B.bx - ax, dy = B.by - ay, dz = B.bz - az;
    const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (len > 1e-5) { dx /= len; dy /= len; dz /= len; } else { dx = 0; dy = 1; dz = 0; }
    // two perpendicular unit vectors
    let px = dz, py = 0, pz = -dx;                        // dir × up
    let pl = Math.sqrt(px * px + pz * pz);
    if (pl < 1e-3) { px = 1; py = 0; pz = 0; pl = 1; }
    px /= pl; pz /= pl;
    const qx = dy * pz - dz * py, qy = dz * px - dx * pz, qz = dx * py - dy * px;
    const P = B.pts, amp = B.amp, N = MAG_BEAM_PTS;
    let w1 = 0, w2 = 0;
    for (let k = 0; k < N; k++) {
      const u = k / (N - 1);
      const env = Math.sin(Math.PI * u);
      w1 = w1 * 0.45 + (Math.random() - 0.5) * 2 * amp;
      w2 = w2 * 0.45 + (Math.random() - 0.5) * 2 * amp;
      const o1 = w1 * env, o2 = w2 * env;
      P[k * 3] = ax + dx * len * u + px * o1 + qx * o2;
      P[k * 3 + 1] = ay + dy * len * u + py * o1 + qy * o2 + B.arc * Math.sin(Math.PI * Math.pow(u, 0.6));
      P[k * 3 + 2] = az + dz * len * u + pz * o1 + qz * o2;
    }
    const pos = B.pos;
    let w = 0;
    for (let s = 0; s < 3; s++) {
      const j = s === 0 ? 0 : amp * (s === 1 ? 0.45 : 0.7);
      let lx = P[0], ly = P[1], lz = P[2];
      for (let k = 1; k < N; k++) {
        const env = k === N - 1 ? 0 : 1;
        const x = P[k * 3] + (Math.random() - 0.5) * j * env, y = P[k * 3 + 1] + (Math.random() - 0.5) * j * env, z = P[k * 3 + 2] + (Math.random() - 0.5) * j * env;
        pos[w++] = lx; pos[w++] = ly; pos[w++] = lz;
        pos[w++] = x; pos[w++] = y; pos[w++] = z;
        lx = x; ly = y; lz = z;
      }
    }
    B.attr.needsUpdate = true;
    B.jag = 0.03 + Math.random() * 0.03;
  }

  // camera-facing glow ribbon along the main strand
  _ribbon(B, cam) {
    const P = B.pts, R = B.rpos, N = MAG_BEAM_PTS;
    const hw = B.width * 0.5;
    const cx = cam ? cam.position.x : 0, cy = cam ? cam.position.y : 100, cz = cam ? cam.position.z : 0;
    for (let k = 0; k < N; k++) {
      const k0 = k > 0 ? k - 1 : 0, k1 = k < N - 1 ? k + 1 : N - 1;
      const tx = P[k1 * 3] - P[k0 * 3], ty = P[k1 * 3 + 1] - P[k0 * 3 + 1], tz = P[k1 * 3 + 2] - P[k0 * 3 + 2];
      const vx = cx - P[k * 3], vy = cy - P[k * 3 + 1], vz = cz - P[k * 3 + 2];
      let sx = ty * vz - tz * vy, sy = tz * vx - tx * vz, sz = tx * vy - ty * vx;
      const sl = Math.sqrt(sx * sx + sy * sy + sz * sz);
      if (sl > 1e-6) { sx = sx / sl * hw; sy = sy / sl * hw; sz = sz / sl * hw; } else { sx = hw; sy = 0; sz = 0; }
      const o = k * 6;
      R[o] = P[k * 3] - sx; R[o + 1] = P[k * 3 + 1] - sy; R[o + 2] = P[k * 3 + 2] - sz;
      R[o + 3] = P[k * 3] + sx; R[o + 4] = P[k * 3 + 1] + sy; R[o + 5] = P[k * 3 + 2] + sz;
    }
    B.rattr.needsUpdate = true;
  }

  _updateBeams(dt) {
    const cam = G.camera;
    for (let i = 0; i < this._beams.length; i++) {
      const B = this._beams[i];
      if (!B.active) continue;
      B.t += dt;
      if (B.t >= B.life) {
        B.active = false;
        B.line.visible = false; B.ribbon.visible = false; B.s0.visible = false; B.s1.visible = false;
        continue;
      }
      B.jag -= dt;
      if (B.jag <= 0) this._jag(B);
      this._ribbon(B, cam);
      const k = 1 - B.t / B.life;
      const fl = 0.75 + 0.25 * Math.random();
      B.mat.opacity = Math.min(1, k * 1.4) * fl;
      B.rmat.opacity = k * 0.9 * fl;
      B.smat.opacity = k;
      const s0 = (0.7 + 0.5 * (1 - k)) * B.endS;
      B.s0.scale.set(s0 * 0.8, s0 * 0.8, 1);
      B.s1.scale.set(s0 * 1.6, s0 * 1.6, 1);
    }
  }

  _ring(x, y, z, r0, r1, dur, hex, op) {
    let R = null, oldest = null;
    for (let i = 0; i < this._rings.length; i++) {
      const q = this._rings[i];
      if (!q.active) { R = q; break; }
      if (!oldest || q.born < oldest.born) oldest = q;
    }
    if (!R) R = oldest;
    if (!R) return;
    R.active = true; R.t = 0; R.dur = dur; R.r0 = r0; R.r1 = r1; R.op = op; R.born = this._time;
    R.spin = (Math.random() - 0.5) * 2;
    R.mesh.position.set(x, y, z);
    R.mesh.scale.setScalar(r0);
    R.mat.color.setHex(hex);
    R.mat.opacity = op;
    R.mesh.visible = true;
  }

  _updateRings(dt) {
    for (let i = 0; i < this._rings.length; i++) {
      const R = this._rings[i];
      if (!R.active) continue;
      R.t += dt;
      const u = R.t / R.dur;
      if (u >= 1) { R.active = false; R.mesh.visible = false; continue; }
      const e = 1 - (1 - u) * (1 - u) * (1 - u);
      R.mesh.scale.setScalar(R.r0 + (R.r1 - R.r0) * e);
      R.mesh.rotation.y += R.spin * dt;
      R.mat.opacity = R.op * (u < 0.15 ? u / 0.15 : (1 - u) / 0.85);
    }
  }

  _flash(x, y, z, hex, s0, s1, dur, op) {
    let F = null, oldest = null;
    for (let i = 0; i < this._flashes.length; i++) {
      const q = this._flashes[i];
      if (!q.active) { F = q; break; }
      if (!oldest || q.born < oldest.born) oldest = q;
    }
    if (!F) F = oldest;
    if (!F) return;
    F.active = true; F.t = 0; F.dur = dur; F.s0 = s0; F.s1 = s1; F.op = op; F.born = this._time;
    F.sp.position.set(x, y, z);
    F.sp.scale.set(s0, s0, 1);
    F.mat.color.setHex(hex);
    F.mat.opacity = op;
    F.sp.visible = true;
  }

  _updateFlashes(dt) {
    for (let i = 0; i < this._flashes.length; i++) {
      const F = this._flashes[i];
      if (!F.active) continue;
      F.t += dt;
      const u = F.t / F.dur;
      if (u >= 1) { F.active = false; F.sp.visible = false; continue; }
      const s = F.s0 + (F.s1 - F.s0) * (1 - (1 - u) * (1 - u));
      F.sp.scale.set(s, s, 1);
      F.mat.opacity = F.op * (1 - u) * (1 - u);
    }
  }

  _superBurst(x, y, z, R, fx) {
    const S = this._superFx;
    if (S) {
      S.active = true; S.t = 0; S.r = R; S.x = x; S.y = y; S.z = z;
      S.mesh.position.set(x, y, z);
      S.mesh.scale.setScalar(0.05);
      S.mesh.visible = true;
    }
    const k = R / 4;
    this._ring(x, MAG_ground(x, z) + 0.25, z, 0.3, R * 1.1, 0.4, 0xd8f4ff, 1);
    this._flash(x, y, z, 0xd8f4ff, 1.2 * k, 4 * k, 0.35, 1);
    const n = Math.round(40 * Math.min(1.6, Math.max(0.6, k)));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, u = Math.random() * 2 - 1, kk = Math.sqrt(1 - u * u), s = R * (2 + Math.random() * 2.5);
      this._sparks.spawn(x, y, z, Math.cos(a) * kk * s, u * s * 0.7 + 2, Math.sin(a) * kk * s, 0.08 + Math.random() * 0.05,
        0.35 + Math.random() * 0.3, Math.random() < 0.5 ? 0xd8f4ff : 0xffffff, 5, 2.5, -1e9, 0.06);
    }
    this._burst(this._shards, x, y, z, Math.round(12 * fx), 0xbfe9ff, R * 1.5, 0.07, 0.45, 8, 1.4);
    // two arcs out of the burst
    for (let i = 0; i < 2; i++) {
      const a = Math.random() * Math.PI * 2;
      this._beam(x, y, z, x + Math.cos(a) * R, y + (Math.random() - 0.3) * 1.2, z + Math.sin(a) * R, 0xffffff, 0xbfe9ff, 0.22, 0.22, 1, 2);
    }
  }

  _updateOneShots(dt) {
    const S = this._superFx;
    if (S && S.active) {
      S.t += dt;
      const u = S.t / 0.5;
      if (u >= 1) { S.active = false; S.mesh.visible = false; }
      else {
        const grow = Math.min(1, S.t / 0.35);
        S.mesh.scale.setScalar(Math.max(0.05, S.r * (1 - (1 - grow) * (1 - grow))));
        S.mat.opacity = 0.9 * (1 - u);
      }
    }
    const N = this._nova;
    if (N && N.active) {
      N.t += dt;
      const u = N.t / N.dur;
      if (u >= 1) { N.active = false; N.mesh.visible = false; }
      else {
        const e = 1 - (1 - u) * (1 - u);
        const p = G.player;
        N.mesh.position.set(N.x, N.y, N.z);
        if (p && p.pos) N.mesh.position.y = Math.min(N.y, p.pos.y);
        N.mesh.scale.set(Math.max(0.2, N.r * e), 1 - 0.5 * u, Math.max(0.2, N.r * e));
        N.mat.opacity = 0.85 * (1 - u);
      }
    }
    const H = this._healFx;
    if (H && H.active) {
      H.t += dt;
      const u = H.t / H.dur;
      if (u >= 1) { H.active = false; H.grp.visible = false; }
      else {
        const p = G.player;
        H.grp.position.set(p.pos.x, p.pos.y, p.pos.z);
        const s = 0.6 + 0.4 * H.fx;                                         // rank IV ≈ ×1.3 wider, taller and brighter
        H.col.scale.set(s * (1 - 0.25 * u), (0.6 + 0.6 * Math.min(1, u * 3)) * (0.8 + 0.2 * H.fx), s * (1 - 0.25 * u));
        H.cmat.opacity = (0.55 + 0.2 * H.fx) * (u < 0.15 ? u / 0.15 : 1 - (u - 0.15) / 0.85);
        H.col.rotation.y += dt * 1.5;
        H.ring.position.y = 0.1 + 2.6 * u;
        H.ring.scale.setScalar((1.25 - 0.45 * u) * s);
        H.ring.rotation.y -= dt * 2.2;
        H.rmat.opacity = 0.9 * (1 - u);
      }
    }
  }

  // shield bubble, thorns ring, avatar frost (follow the player)
  _updateSelfFx(dt) {
    const p = G.player;
    if (!p || !p.pos) return;
    const x = p.pos.x, y = p.pos.y, z = p.pos.z;
    const ef = this.effects;
    const b = this._bubble;
    if (b) {
      const on = ef.shield.left > 0;
      b.k = on ? Math.min(1, b.k + dt * 5) : Math.max(0, b.k - dt * 2.5);
      b.hit = Math.max(0, b.hit - dt * 3);
      if (b.k <= 0.001) { if (b.mesh.visible) b.mesh.visible = false; }
      else {
        b.mesh.visible = true;
        b.appear = Math.min(1, b.appear + dt * 4);
        const ap = 0.6 + 0.4 * (1 - (1 - b.appear) * (1 - b.appear));
        const s = 1.25 * (0.7 + 0.3 * b.fx) * ap * (1 + 0.03 * Math.sin(this._time * 3));   // rank IV ≈ ×1.23 (I → IV clearly visible)
        b.mesh.position.set(x, y + 1.0, z);
        b.mesh.scale.set(s, s * 1.12, s);
        b.mesh.rotation.y += dt * 0.6;
        const left = ef.shield.max > 0 ? ef.shield.absorb / ef.shield.max : 0;
        const u = b.mat.uniforms;
        u.opacity.value = b.k * (0.45 + 0.3 * b.fx) * (0.55 + 0.45 * left);
        u.time.value = this._time;
        u.hit.value = Math.min(1, b.hit);
      }
    }
    const th = this._thorns;
    if (th) {
      const on = ef.thorns.left > 0;
      th.k = on ? Math.min(1, th.k + dt * 4) : Math.max(0, th.k - dt * 2.5);
      if (th.k <= 0.001) { if (th.grp.visible) th.grp.visible = false; }
      else {
        th.grp.visible = true;
        th.grp.position.set(x, y, z);
        const R = 1.05 * (0.7 + 0.3 * th.fx);
        const T = this._time;
        for (let i = 0; i < th.sprites.length; i++) {
          const s = th.sprites[i];
          const a = T * 1.6 + i / th.sprites.length * Math.PI * 2;
          const hgt = 0.55 + 0.45 * Math.sin(T * 2.3 + i * 1.7) + (i % 3) * 0.3;
          s.position.set(Math.cos(a) * R, hgt, Math.sin(a) * R);
          const sz = (0.26 + 0.06 * Math.sin(T * 5 + i)) * (0.65 + 0.35 * th.fx);
          s.scale.set(sz, sz * 2, 1);
          s.material.opacity = th.k * 0.9;
        }
        th.ring.position.y = 0.12;
        th.ring.scale.setScalar(R * 1.25);
        th.ring.rotation.y -= dt * 0.8;
        th.rmat.opacity = th.k * (0.3 + 0.12 * th.fx);
      }
    }
    if (ef.avatar.left <= 0 && this._iceFadeT > 0) {                  // fade-out tail after the avatar ended (30-models restores materials)
      this._iceFadeT -= dt;
      if (this._ice && typeof this._ice.update === 'function') { try { this._ice.update(dt, this._time); } catch (e) { /* ignore */ } }
    }
    if (ef.avatar.left > 0) {
      if (this._ice && typeof this._ice.update === 'function') { try { this._ice.update(dt, this._time); } catch (e) { /* ignore */ } }
      this._frostMistT -= dt;
      if (this._frostMistT <= 0) {
        this._frostMistT = 0.06;
        const a = Math.random() * Math.PI * 2, d = 0.35 + Math.random() * 0.4;
        this._shards.spawn(x + Math.cos(a) * d, y + 0.3 + Math.random() * 1.6, z + Math.sin(a) * d, Math.cos(a) * 0.4, 0.6, Math.sin(a) * 0.4,
          0.05, 0.7, 0xbfeaff, -0.2, 0.5, -1e9, 0.1);
      }
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // effects lifecycle
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  _endAllEffects(puff) {
    const ef = this.effects;
    ef.shield.left = 0; ef.shield.absorb = 0; ef.shield.total = 0; ef.shield.max = 0;
    ef.thorns.left = 0; ef.thorns.total = 0;
    ef.avatar.left = 0; ef.avatar.total = 0;
    this._setIce(false);
    ef.ravens.left = 0; ef.ravens.total = 0; ef.ravens.n = 0;
    this._hideRavens(!!puff);
    this._lanceGap = 0;
  }

  _clearZonesAndShots() {
    for (let i = 0; i < this._zones.length; i++) this._endZone(this._zones[i]);
    if (this._cloud) { this._cloud.k = 0; this._cloud.zone = null; this._cloud.grp.visible = false; }
    for (let i = 0; i < this._lances.length; i++) { this._lances[i].active = false; this._lances[i].grp.visible = false; }
    const ch = this._chain;
    ch.active = false; ch.prev = null; ch.hit.length = 0;
  }

  // 'loaded' / deserialize: zones, projectiles, beams, effects and particles gone
  _clearDynamic(puff) {
    this._endAllEffects(puff);
    this._clearZonesAndShots();
    for (let i = 0; i < this._beams.length; i++) {
      const B = this._beams[i];
      B.active = false; B.line.visible = false; B.ribbon.visible = false; B.s0.visible = false; B.s1.visible = false;
    }
    for (let i = 0; i < this._rings.length; i++) { this._rings[i].active = false; this._rings[i].mesh.visible = false; }
    for (let i = 0; i < this._flashes.length; i++) { this._flashes[i].active = false; this._flashes[i].sp.visible = false; }
    if (this._superFx) { this._superFx.active = false; this._superFx.mesh.visible = false; }
    if (this._nova) { this._nova.active = false; this._nova.mesh.visible = false; }
    if (this._healFx) { this._healFx.active = false; this._healFx.grp.visible = false; }
    if (this._bubble) { this._bubble.k = 0; this._bubble.mesh.visible = false; }
    if (this._thorns) { this._thorns.k = 0; this._thorns.grp.visible = false; }
    if (this._shards && this._warm <= 0) this._shards.clear();
    if (this._sparks && this._warm <= 0) this._sparks.clear();
  }

  _onDeath() {
    this._endAllEffects(true);
    this._dismissWolves();
    this._clearZonesAndShots();            // final fix: storm / blizzard / lances in flight end with the caster too
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // frame (§22.8.8)
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  update(dt) {
    if (!(dt > 0)) dt = 0;
    else if (dt > 0.1) dt = 0.1;
    this._time += dt;
    if (this._warm > 0) { this._warm--; if (this._warm === 0) this._endWarm(); }
    const p = G.player;

    // (1) cooldowns, gcd, effect timers
    if (dt > 0) {
      const cds = this.cooldowns, ids = this._spellIds;
      for (let i = 0; i < ids.length; i++) { const k = ids[i]; if (cds[k] > 0) { cds[k] -= dt; if (cds[k] < 0) cds[k] = 0; } }
      if (this.gcd > 0) { this.gcd -= dt; if (this.gcd < 0) this.gcd = 0; }
      if (this._lanceGap > 0) { this._lanceGap -= dt; if (this._lanceGap < 0) this._lanceGap = 0; }
      const ef = this.effects;
      if (ef.shield.left > 0) { ef.shield.left -= dt; if (ef.shield.left <= 0) { ef.shield.left = 0; ef.shield.absorb = 0; } }
      if (ef.thorns.left > 0) { ef.thorns.left -= dt; if (ef.thorns.left < 0) ef.thorns.left = 0; }
      if (ef.avatar.left > 0) { ef.avatar.left -= dt; if (ef.avatar.left <= 0) { ef.avatar.left = 0; this._setIce(false); } }
      if (ef.ravens.left > 0) { ef.ravens.left -= dt; if (ef.ravens.left <= 0) { ef.ravens.left = 0; ef.ravens.n = 0; this._hideRavens(true); } }
    }

    // (2) mana regeneration (also feeds _inCombat for the thorns bonus)
    this._combatT -= dt;
    if (this._combatT <= 0) { this._combatT = 0.2; this._inCombat = G.state.started ? this._combat() : false; }
    if (p && !p.dead && dt > 0 && typeof p.addMana === 'function') {
      const rate = this.manaRegen(this._inCombat);
      if (rate > 0 && MAG_num(p.mana, 0) < p.maxMana()) p.addMana(rate * dt);
    }

    // (3) input: the characters z u g y (layout-aware), only in gameplay
    const inp = G.input;
    if (inp && typeof inp.gameplay === 'function' && inp.gameplay() && typeof inp.consumeChar === 'function') {
      const keys = MAGIC.KEYS;
      for (let i = 0; i < keys.length && i < this.bar.length; i++) if (inp.consumeChar(keys[i])) this.castSlot(i);
    }

    // (4) chain sequencing, projectiles, zones, beams, rings, particles, self FX, ravens
    if (!this._root || dt <= 0) return;
    const px = p && p.pos ? p.pos.x : 0, pz = p && p.pos ? p.pos.z : 0;
    this._updateChain(dt);
    this._updateLances(dt, px, pz);
    this._updateZones(dt, px, pz);
    this._updateBeams(dt);
    this._updateRings(dt);
    this._updateFlashes(dt);
    this._updateOneShots(dt);
    if (this._shards) this._shards.update(dt);
    if (this._sparks) this._sparks.update(dt);
    this._updateSelfFx(dt);
    this._updateRavens(dt);

    // (5) Seelenband + raven heal ticks (every 0.5 s)
    this._soulT += dt;
    if (this._soulT >= 0.5) {
      this._soulT -= 0.5;
      if (this._soulT > 0.5) this._soulT = 0;
      if (this.stats.elemRegen > 0) this._companionTick(0, this.stats.elemRegen * 0.5);
    }
    const rv = this.effects.ravens;
    if (rv.left > 0) {
      this._ravenHealT += dt;
      const tick = MAG_num(SPELLS.ravens.healTick, 0.5);
      if (this._ravenHealT >= tick) {
        this._ravenHealT -= tick;
        if (this._ravenHealT > tick) this._ravenHealT = 0;
        const h = rv.heal * tick;
        if (p && !p.dead && typeof p.heal === 'function') p.heal(h);
        this._companionTick(h, 0);
      }
    }
  }

  // heal the summoned elemental + every spirit wolf: flat n plus share·maxHp
  _companionTick(n, share) {
    const cr = G.creatures;
    if (!cr) return;
    const one = (c) => {
      if (!c || c.alive === false || c.state === 'dead') return;
      const amount = n + share * MAG_num(c.maxHp, 0);
      if (!(amount > 0)) return;
      if (typeof cr.heal === 'function') { try { cr.heal(c, amount, this._healOpts); } catch (e) { /* ignore */ } }
      else c.hp = Math.min(MAG_num(c.maxHp, c.hp), MAG_num(c.hp, 0) + amount);
    };
    if (typeof cr.summonedElemental === 'function') { try { one(cr.summonedElemental()); } catch (e) { /* ignore */ } }
    const wolves = this._spiritWolves();
    if (wolves) for (let i = 0; i < wolves.length; i++) one(wolves[i]);
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // save section `magic` (§22.8.7)
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  serialize() {
    const talents = {};
    for (const id in this.talents) if (MAG_has(TALENTS, id) && this.talents[id] > 0) talents[id] = this.talents[id];
    const spellRanks = {};
    for (const id in this.spellRanks) if (MAG_has(SPELLS, id) && this.spellRanks[id] >= 1) spellRanks[id] = this.spellRanks[id];
    const cooldowns = {};
    for (let i = 0; i < this._spellIds.length; i++) {
      const id = this._spellIds[i], v = this.cooldowns[id];
      if (v > 0) cooldowns[id] = Math.round(v * 100) / 100;
    }
    return {
      v: 1, talents, spellRanks, bar: this.bar.slice(),
      staff: this.staff ? { id: this.staff.id, sockets: this.staff.sockets.slice() } : null,
      respecs: this.respecs | 0, cooldowns
    };
  }

  deserialize(d) {
    // reset everything first
    this.talents = {};
    this.spellRanks = {};
    for (let i = 0; i < this.bar.length; i++) this.bar[i] = null;
    this.staff = null;
    this.respecs = 0;
    for (let i = 0; i < this._spellIds.length; i++) { this.cooldowns[this._spellIds[i]] = 0; this._cdMax[this._spellIds[i]] = 0; }
    this.gcd = 0; this._lanceGap = 0;
    this._clearDynamic(false);
    this._warnAt = {};
    const plain = d !== null && typeof d === 'object' && !Array.isArray(d);
    if (plain) {
      // talents: known ids, ranks rounded + clamped
      const t = d.talents;
      if (t && typeof t === 'object' && !Array.isArray(t)) {
        for (const id in t) {
          if (!MAG_has(TALENTS, id)) continue;
          const r = clamp(Math.round(MAG_num(+t[id], 0)), 0, TALENTS[id].max);
          if (r > 0) this.talents[id] = r;
        }
      }
      const sr = d.spellRanks;
      if (sr && typeof sr === 'object' && !Array.isArray(sr)) {
        for (const id in sr) {
          if (!MAG_has(SPELLS, id)) continue;
          const v = MAG_num(+sr[id], NaN);
          if (v === v) this.spellRanks[id] = clamp(Math.round(v), 1, MAGIC.MAX_RANK || 4);
        }
      }
      // final fix: a rank needs its RANK_REQ level (a tampered save cannot carry rank IV at level 2); the craft level is
      // restored before magic (LOOP_LOAD_ORDER), tomes are not refunded
      const L = MAG_craftLevel(), req = MAGIC.RANK_REQ || [];
      let cap = 1;
      for (let r = 2; r <= (MAGIC.MAX_RANK || 4); r++) if (!req[r] || L >= MAG_num(req[r].level, 0)) cap = r; else break;
      for (const id in this.spellRanks) if (this.spellRanks[id] > cap) this.spellRanks[id] = cap;
      // staff + sockets
      const st = d.staff;
      if (st && typeof st === 'object' && MAG_has(RUNE_STAFFS, st.id)) {
        const n = Math.max(0, Math.floor(MAG_num(RUNE_STAFFS[st.id].sockets, 1)));
        const src = Array.isArray(st.sockets) ? st.sockets : [];
        const sockets = [];
        for (let i = 0; i < n; i++) sockets.push(MAG_has(SOCKET_RUNES, src[i]) ? src[i] : null);
        this.staff = { id: st.id, sockets };
      }
      this.respecs = clamp(Math.floor(MAG_num(+d.respecs, 0)), 0, 99);
      const cd = d.cooldowns;
      if (cd && typeof cd === 'object' && !Array.isArray(cd)) {
        for (const id in cd) {
          if (!MAG_has(SPELLS, id)) continue;
          const v = MAG_num(+cd[id], 0);
          this.cooldowns[id] = clamp(v, 0, SPELLS[id].cd);
          this._cdMax[id] = Math.max(this.cooldowns[id], SPELLS[id].cd);
        }
      }
    }
    // consistency: tier gates + prerequisites + budget
    let bad = false;
    for (let i = 0; i < MAGIC_TREES.length && !bad; i++) {
      const tree = MAGIC_TREES[i];
      const below = [0, 0, 0, 0, 0, 0, 0, 0, 0];             // points per tier
      for (const id in this.talents) { const T = TALENTS[id]; if (T.tree === tree.id) below[T.tier] += this.talents[id]; }
      let acc = 0;
      for (let tier = 1; tier <= (MAGIC.TIERS || 7); tier++) {
        if (below[tier] > 0 && acc < MAGIC.TIER_POINTS * (tier - 1)) { bad = true; break; }
        acc += below[tier];
      }
    }
    if (!bad) {
      for (const id in this.talents) {
        const T = TALENTS[id];
        if (T.req && (!MAG_has(TALENTS, T.req) || this.rank(T.req) < TALENTS[T.req].max)) { bad = true; break; }
      }
    }
    if (!bad && this.pointsSpent() > this.pointsTotal()) bad = true;
    if (bad) {
      this.talents = {};
      MAG_notify(MAG_TXT.loadReset, 'warn');
    }
    // bar: known, unique, learned
    if (plain && Array.isArray(d.bar)) {
      for (let i = 0; i < this.bar.length; i++) {
        const id = d.bar[i];
        if (typeof id !== 'string' || !MAG_has(SPELLS, id) || !this.knows(id) || this.bar.indexOf(id) >= 0) continue;
        this.bar[i] = id;
      }
    }
    // every learned spell has a rank ≥ 1
    for (let i = 0; i < this._spellIds.length; i++) {
      const id = this._spellIds[i];
      if (this.knows(id) && !(this.spellRanks[id] >= 1)) this.spellRanks[id] = 1;
    }
    this._recompute();
    G.events.emit('talentsChanged', { id: null, rank: 0, reason: 'load' });
    G.events.emit('staffChanged', { id: this.staff ? this.staff.id : null });
    G.events.emit('spellBarChanged');
  }
}
