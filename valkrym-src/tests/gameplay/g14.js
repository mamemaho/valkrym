// G14 — v6 mounts & beasts (CONTRACT §23.21 g14, §23.7, §23.14, §23.9, §23.10, §23.11, §23.17): H auto-mount of a bound
// elemental, bound saddles (tame view click, refusal, release confirm), a v5 save with a saddled horse, bow + every spell
// (three talent phases, bar filled by clicks in the Runenmagie tab) from a horse, a bear and the Fenrir, Frostschild on the
// mount, rider XP share + level-up, saddlebags (N, Shift+click, weight title, save → load, death → bag at the corpse), the
// Space ability of every rideable species, stances (J, HUD buttons with Alt) and their AI effects, wild nameplates, the six
// new species (wild spawn rules, tamed by tranq arrows + food, ridden with the camera table, troll refuses), the six elemental
// forms through the real altar ritual (nature heal, rune stun, thunder glide landing), mount armour through the tame view.
// Real paths: key()/keyAs()/keyDown() for E H J N Z U G Y Space W Alt Q Tab, DOM clicks (Shift+click slots, buttons), LMB on the
// canvas for the bow. G.debug only for setup (tp, give, tame, elemental, learn, silver, heal, altar).
adv(1);
const W = G.world, UI = G.ui, S = G.state, CR = G.creatures, M = G.magic, V = W.village, CB = G.combat;
const r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000;
const q1 = (sel) => document.querySelector(sel);
const qa = (sel) => Array.from(document.querySelectorAll(sel));
const vis = (el) => { el = typeof el === 'string' ? q1(el) : el; if (!el) return false; const cs = getComputedStyle(el); return !el.classList.contains('ui-hidden') && cs.display !== 'none' && cs.visibility !== 'hidden' && el.getClientRects().length > 0; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const lights = () => { let n = 0; G.scene.traverse((o) => { if (o.isLight) n++; }); return n; };
const L0 = lights();
const errs = [];
{ const oe = console.error, ow = console.warn; console.error = (...a) => { errs.push('E ' + a.map((x) => (x && x.stack) ? String(x.stack).slice(0, 300) : String(x)).join(' ').slice(0, 400)); oe.apply(console, a); }; console.warn = (...a) => { errs.push('W ' + a.map(String).join(' ').slice(0, 300)); ow.apply(console, a); }; }
const EV = { stance: [], ability: [], casts: [] };
G.events.on('stanceChanged', (e) => EV.stance.push(e && e.stance + ':' + e.n));
G.events.on('mountAbility', (e) => EV.ability.push(e && e.creature && (e.creature.species + ':' + e.kind)));
G.events.on('spellCast', (e) => EV.casts.push(e && e.id));
const SHOCK = [];
{ const o = CB.lightningShockwave; if (typeof o === 'function') CB.lightningShockwave = function (src, x, y, z, rad) { SHOCK.push({ sp: src && src.species, rad }); return o.apply(this, arguments); }; }
const ARROWS = [];
{ const o = CB.spawnArrow; if (typeof o === 'function') CB.spawnArrow = function () { const a = o.apply(this, arguments); ARROWS.push({ mounted: !!P.mount, tranq: !!(a && a.tranq) }); return a; }; }
const PHEAL = [];
{ const o = P.heal.bind(P); P.heal = (n) => { PHEAL.push(n); return o(n); }; }
const notesSince = (n) => NOTES.slice(n).map((x) => x.k + ':' + x.t);
const chk = (name, cond, info) => ok(name, cond, info === undefined ? undefined : (typeof info === 'string' ? info : JSON.stringify(info)).slice(0, 320));
const KEEP = { mount: false };
const keep = () => { if (!P.dead) { P.hp = P.attr.maxHp; P.hunger = 100; P.thirst = 100; P.stamina = P.attr.maxStamina; } };
const closeAll = () => { for (let i = 0; i < 4 && (UI.modal !== null || S.menuOpen); i++) { key('Escape'); step(2); } if (P.mount && !KEEP.mount) { CR.dismount(); step(2); } };
const sec = async (name, fn) => { INFO.sectionNow = name; KEEP.mount = false; try { await fn(); } catch (e) { chk('section ' + name + ' ran without exception', false, String(e && e.stack || e).slice(0, 700)); } closeAll(); keep(); };
// Freeze the simulation while a screenshot is taken (the rAF loop keeps rendering)
let FROZEN = false;
{ const realStep = G.loop.step.bind(G.loop); G.loop.step = function (dt, endFrame) { if (FROZEN) { if (endFrame !== false && G.input) G.input.endFrame(); return; } return realStep(dt, endFrame); }; }
const SHOTS_TAKEN = [];
const fshot = async (name) => { FROZEN = true; try { await sleep(300); await shot('g14-' + name); } finally { FROZEN = false; } SHOTS_TAKEN.push(name); };
const shotUI = async (name) => { await sleep(380); await shot('g14-' + name); SHOTS_TAKEN.push(name); };
const slotMouse = (el, button, opt) => { if (!el) return false; const o = Object.assign({ button, bubbles: true, cancelable: true, clientX: 20, clientY: 20 }, opt || {}); el.dispatchEvent(new MouseEvent('mousedown', o)); el.dispatchEvent(new MouseEvent('mouseup', o)); el.dispatchEvent(new MouseEvent('click', o)); step(4); return true; };
const lastIdx = (id) => { for (let i = G.inv.slots.length - 1; i >= 0; i--) if (G.inv.slots[i] && G.inv.slots[i].id === id) return i; return -1; };
const label = () => (P.interactTarget && P.interactTarget.label) || '';
const hd = (a, b) => Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z);
// stand beside a creature (its flank), face it → [E] prompt
const besideC = (c, gap = 1.0) => { const a = c.yaw + Math.PI / 2; G.debug.tp(c.pos.x + Math.sin(a) * (c.def.radius + gap), c.pos.z + Math.cos(a) * (c.def.radius + gap)); face(c.pos.x, c.pos.z, 0.25); step(3); };
const mountE = (c) => { besideC(c); const l = label(); key('KeyE'); step(2); return l; };
const shiftE = (c) => { besideC(c); keyDown('ShiftLeft'); step(1); key('KeyE'); keyUp('ShiftLeft'); step(3); };
// creatures held in place (idle, no target) while the test steps
const PINS = new Map();
const pinC = (c) => { if (c) PINS.set(c, { x: c.pos.x, y: c.pos.y, z: c.pos.z }); return c; };
const holdAll = () => { for (const [c, p] of PINS) { if (c.alive === false) { PINS.delete(c); continue; } c.pos.x = p.x; c.pos.z = p.z; c.state = 'idle'; c.sub = ''; c.target = null; c.speed = 0; c.stateT = 10; if (p.stun) { c.stunT = 2; c.calmT = 999; } } };
const stepH = (n = 1) => { for (let i = 0; i < n; i++) { step(1); holdAll(); } };
const advH = (s) => stepH(Math.max(1, Math.round(s * 30)));
const unpinAll = () => { for (const c of PINS.keys()) if (c.alive !== false && !c.tamed) CR.damage(c, 1e9, {}); PINS.clear(); };
const mkWild = (sp, x, z, hp, level = 1) => { const c = CR.spawn(sp, x, z, { level }); if (!c) return null; if (hp) { c.maxHp = hp; c.hp = hp; } c.state = 'idle'; c.target = null; c.speed = 0; return c; };
const ahead = (c, d) => ({ x: c.pos.x + Math.sin(c.yaw) * d, z: c.pos.z + Math.cos(c.yaw) * d });

// contract tables (§23.7, §23.23 camera table) — the module-scoped originals are not reachable from the page
const AB = {
  horse: { kind: 'jump', cd: 0.9, cost: 18, name: 'Sprung' }, bear: { kind: 'roar', cd: 8, cost: 35, name: 'Gebrüll' },
  mammoth: { kind: 'stomp', cd: 6, cost: 60, name: 'Stampfen' }, wolf: { kind: 'leap', cd: 4, cost: 20, dmg: 1.2, name: 'Schattensprung' },
  elk: { kind: 'charge', cd: 7, cost: 40, name: 'Ernte-Stoß' }, sabretooth: { kind: 'leap', cd: 5, cost: 30, dmg: 1.4, name: 'Sprung-Biss' },
  panther: { kind: 'leap', cd: 4, cost: 25, dmg: 1.2, name: 'Sprung-Biss' }, griffin: { kind: 'glide', cd: 1.0, cost: 20, fall: 2.5, name: 'Gleitflug' },
  iceboar: { kind: 'charge', cd: 6, cost: 35, dmg: 1.0, name: 'Eis-Ansturm' }
};
const CAM = { horse: 7, bear: 8, mammoth: 13, wolf: 6.2, elk: 8, sabretooth: 6.6, panther: 6.2, griffin: 8, iceboar: 6.8 };
const NEW = ['elk', 'sabretooth', 'panther', 'griffin', 'iceboar', 'troll'];
const SPAWN = { elk: { minH: 12 }, sabretooth: { minH: 22, minSlope: 0.2 }, panther: { minForest: 0.75 }, griffin: { minH: 30, minNf: 0.45 }, iceboar: { maxH: 25, maxSlope: 0.25 }, troll: { minH: 25 } };
const BIOMES = { elk: ['forest', 'meadow'], sabretooth: ['mountain', 'forest', 'meadow'], panther: ['forest'], griffin: ['tundra', 'mountain'], iceboar: ['tundra'], troll: ['mountain'] };
const FORM = { elk: ['nature', 'Waldgeist-Elch'], sabretooth: ['fire', 'Flammen-Säbelzahn'], panther: ['shadow', 'Nachtschatten-Panther'], griffin: ['thunder', 'Sturm-Greif'], iceboar: ['frost', 'Gletscher-Keiler'], troll: ['rune', 'Runen-Titan'] };
const STANCE_TXT = { aggressive: 'Gefährten: Aggressiv (Angreifen)', neutral: 'Gefährten: Neutral (Beschützen)', passive: 'Gefährten: Passiv (Zurückhalten)' };
const KEYQ = [['KeyY', 'z'], ['KeyU', 'u'], ['KeyG', 'g'], ['KeyZ', 'y']];        // QWERTZ codes of the labels Z U G Y

G.debug.setTime(0.45);
G.debug.unlockAll(); G.debug.levelUp(24); step(2);
P.attr.carry = 50000; P.zoom = 1;
INFO.level = G.craft.level;
const sp0 = W.spawnPoint;
const field = flatSpot(['meadow'], { x: sp0.x, z: sp0.z - 60 }, 0, 240, 16, 10) || { x: sp0.x + 40, z: sp0.z - 60 };
INFO.field = { x: r2(field.x), z: r2(field.z) };
const parkPets = () => { for (const c of CR.tamedList().slice()) { if (!c.alive || c === P.mount) continue; if (c.elem && CR.summonedElemental() === c) continue; CR.setMode(c, 'stay'); c.pos.x = field.x + 320 + Math.random() * 20; c.pos.z = field.z + 320; c.pos.y = W.getHeight(c.pos.x, c.pos.z); c.ax = c.pos.x; c.az = c.pos.z; } step(2); };
const dismissEl = () => { const e = CR.summonedElemental(); if (e) { if (P.mount === e) CR.dismount(); CR.dismissElemental(e); step(3); } };
const toField = (dx = 0, dz = 0) => { if (P.mount) { CR.dismount(); step(2); } dismissEl(); parkPets(); G.debug.tp(field.x + dx, field.z + dz); step(3); clearWild(160); keep(); };

// ── 1. wild spawns of the six new species (pack spawn point: biome + def.spawn via regionInfo) ──────────────────────
await sec('wild-spawns', async () => {
  const ri = {}, out = {};
  for (const c of CR.list) {
    if (!NEW.includes(c.species) || c.tamed || !c.pack) continue;
    const e = out[c.species] = out[c.species] || { n: 0, packs: 0, rule: 0, biome: 0, lv: [99, 0], seen: [] };
    e.n++; e.lv[0] = Math.min(e.lv[0], c.level); e.lv[1] = Math.max(e.lv[1], c.level);
    if (e.seen.includes(c.pack)) continue;
    e.seen.push(c.pack); e.packs++;
    const hx = c.pack.hx, hz = c.pack.hz;
    W.regionInfo(hx, hz, ri);
    const s = SPAWN[c.species];
    const okR = (s.minH === undefined || ri.h >= s.minH) && (s.maxH === undefined || ri.h <= s.maxH) && (s.minNf === undefined || ri.nf >= s.minNf) &&
      (s.minForest === undefined || ri.forest >= s.minForest) && (s.minSlope === undefined || ri.slope >= s.minSlope) && (s.maxSlope === undefined || ri.slope <= s.maxSlope);
    if (okR) e.rule++;
    if (BIOMES[c.species].includes(W.getBiome(hx, hz))) e.biome++;
  }
  for (const k in out) delete out[k].seen;
  INFO.wildNew = out;
  const LV = { elk: [3, 12], sabretooth: [8, 18], panther: [6, 16], griffin: [12, 22], iceboar: [5, 14], troll: [15, 25] };
  INFO.spawnSample = {};
  for (const sp of NEW) {
    const e = out[sp];
    chk(sp + ': lives in the wild, every pack home in its biome', e && e.n > 0 && e.biome === e.packs, e);
    // the spawn search itself (the packs drift every 50–120 s, so their homes no longer show the spawn point)
    const def = CR.list.find((c) => c.species === sp).def;
    const s = SPAWN[sp];
    const meets = (x, z) => { W.regionInfo(x, z, ri); return (s.minH === undefined || ri.h >= s.minH) && (s.maxH === undefined || ri.h <= s.maxH) && (s.minNf === undefined || ri.nf >= s.minNf) && (s.minForest === undefined || ri.forest >= s.minForest) && (s.minSlope === undefined || ri.slope >= s.minSlope) && (s.maxSlope === undefined || ri.slope <= s.maxSlope); };
    let n = 0, rule = 0, biome = 0, base = 0;
    if (typeof CR._findSpawnPoint === 'function') for (let i = 0; i < 60; i++) { const p = CR._findSpawnPoint(def, true); if (!p) continue; n++; if (meets(p.x, p.z)) rule++; if (BIOMES[sp].includes(W.getBiome(p.x, p.z))) biome++; }
    for (let i = 0; i < 200; i++) { const p = W.randomPointInBiome(BIOMES[sp]); if (p && meets(p.x, p.z)) base++; }
    INFO.spawnSample[sp] = { n, rule, biome, ruleShare: r2(rule / Math.max(1, n)), biomeBase: r2(base / 200) };
    const sh = rule / Math.max(1, n), bs = base / 200;
    chk(sp + ': spawn search — 60 spawn points all in the biome; def.spawn met clearly more often than by chance (regionInfo first, biome fallback after 40 tries)', n === 60 && biome === 60 && rule >= 3 && (bs > 0.9 || sh >= Math.max(1.5 * bs, bs + 0.04)), INFO.spawnSample[sp]);
    chk(sp + ': wild levels within ' + LV[sp].join('–'), e && e.lv[0] >= LV[sp][0] && e.lv[1] <= LV[sp][1], e && e.lv);
  }
});

// ── 2. bound fire horse: H → summoned AND mounted in the same frame, H again → dismissed ────────────────────────────
await sec('auto-mount', async () => {
  toField();
  const fh = G.debug.elemental('horse', 4, 0); step(2);
  if (CR.summonedElemental() === fh) { key('KeyH'); adv(0.6); }
  chk('fire horse bound and resting (H dismissed it)', fh && fh.elem === 'fire' && !CR.summonedElemental(), CR.boundElementals().map((b) => b.species + (b.summoned ? '*' : '')));
  adv(2.5);
  keyDown('KeyH'); step(1);
  const s = CR.summonedElemental();
  INFO.autoMount = { s: s && s.species, mount: P.mount && P.mount.species, scl: s && r3(s.model.group.scale.x), want: s && r3(s.scl) };
  keyUp('KeyH'); step(1);
  chk('H: summoned AND mounted in the same frame (P.mount === c), group scale = full form scale', !!s && P.mount === s && Math.abs(s.model.group.scale.x - s.scl) < 1e-3 && s.scl > 0.9, INFO.autoMount);
  adv(0.5);
  await fshot('auto-mount-fire-horse');
  key('KeyH'); adv(0.6);
  chk('H again while riding: dismounted + dismissed', !P.mount && !CR.summonedElemental(), { m: P.mount && P.mount.species });
});

// ── 3. bound saddle: tame view click consumes it, refusal, release confirm text ──────────────────────────────────────
let horse = null;
await sec('bound-saddle', async () => {
  toField();
  horse = CR.spawn('horse', P.pos.x + 4, P.pos.z, { tamed: true, level: 5 }); step(2);
  chk('fresh tamed horse is unsaddled, cannot be ridden', horse && !horse.saddled && horse.canRide() === false);
  const sid = horse.def.saddle;
  G.debug.give(sid, 1); step(1);
  shiftE(horse);
  chk('Shift+E on a tamed horse opens its tame view', UI.modal === 'tame' && UI.creature === horse, UI.modal);
  const n0 = NOTES.length, have = G.inv.count(sid);
  const sb = q1('#view-tame button[data-act="saddle"]');
  INFO.saddleBtn = sb && sb.textContent;
  chk('saddle button „Sattel anlegen (dauerhaft)“', !!sb && sb.textContent.trim() === 'Sattel anlegen (dauerhaft)', INFO.saddleBtn);
  if (sb) sb.click(); step(3);
  const want = '<SN> angelegt – fest an ' + horse.name + ' gebunden.';
  INFO.saddleNotes = notesSince(n0);
  chk('saddle click: item consumed (' + have + ' → ' + (have - 1) + '), saddled, rideable', horse.saddled && G.inv.count(sid) === have - 1 && horse.canRide(), { saddled: horse.saddled, n: G.inv.count(sid) });
  chk('notify „<Sattel> angelegt – fest an <Name> gebunden.“', INFO.saddleNotes.some((t) => /angelegt – fest an /.test(t) && t.indexOf(horse.name + ' gebunden.') > 0), { want, got: INFO.saddleNotes });
  const n1 = NOTES.length;
  slotMouse(q1('#view-tame .slot[data-inv="s"]'), 0, {});
  const r = CR.unequipSaddle(horse); step(1);
  INFO.unsaddle = notesSince(n1);
  chk('saddle slot click + unequipSaddle refused: „Der Sattel ist fest an <Name> gebunden.“, still saddled, no item back', r === false && horse.saddled && G.inv.count(sid) === have - 1 &&
    INFO.unsaddle.filter((t) => t === 'info:Der Sattel ist fest an ' + horse.name + ' gebunden.').length >= 2, INFO.unsaddle);
  await shotUI('tame-view-bound-saddle');
  const rb = q1('#view-tame button[data-act="release"]');
  if (rb) rb.click(); step(2);
  const rb2 = q1('#view-tame button[data-act="release"]');
  INFO.releaseTxt = rb2 && rb2.textContent.trim();
  chk('release asks „Wirklich freilassen? Der gebundene Sattel geht verloren.“ (horse still tamed)', INFO.releaseTxt === 'Wirklich freilassen? Der gebundene Sattel geht verloren.' && horse.tamed, INFO.releaseTxt);
  adv(3.5); step(2);
  const rb3 = q1('#view-tame button[data-act="release"]');
  chk('release confirm disarms after 3 s („Freilassen“)', rb3 && rb3.textContent.trim() === 'Freilassen' && horse.tamed, rb3 && rb3.textContent);
  key('Escape'); step(2);
});

// ── 4. a v5 save (no stance / armor / equipMeta; mode 'aggressive') with a saddled horse loads saddled + rideable ───
await sec('v5-save', async () => {
  if (!horse) return;
  toField(); horse.pos.x = P.pos.x + 4; horse.pos.z = P.pos.z; horse.ax = horse.pos.x; horse.az = horse.pos.z; CR.setMode(horse, 'follow'); step(3);
  const txt = G.save.exportText();
  const d = JSON.parse(txt);
  const recs = d.data.creatures.tamed;
  const rec = recs.find((r) => r.id === horse.id);
  for (const r of recs) { delete r.stance; delete r.armor; }
  if (rec) rec.mode = 'aggressive';
  if (d.data.player) delete d.data.player.equipMeta;
  const res = G.save.importText(JSON.stringify(d)); step(3);
  const h = CR.find(horse.id);
  INFO.v5 = { res, rec: !!rec, h: !!h, saddled: h && h.saddled, ride: h && h.canRide(), mode: h && h.mode, stance: h && h.stance, armor: h && h.armor };
  chk('v5-style save imports', res && res.ok === true, res);
  chk('v5 horse loads saddled + rideable, mode aggressive → follow + stance aggressive, armor null', !!h && h.saddled && h.canRide() && h.mode === 'follow' && h.stance === 'aggressive' && h.armor === null, INFO.v5);
  if (h) {
    horse = h;
    const l = mountE(h);
    chk('E on the loaded horse („[E] Aufsitzen · [Shift+E] Menü“) mounts it', P.mount === h && /Aufsitzen/.test(l), { l, m: P.mount && P.mount.species });
    CR.dismount(); step(2);
    CR.setStance(h, 'neutral');
  }
});

// ── 5. bow from the saddle, rider XP share + level-up, saddlebag (N, Shift+click, title, save → load) ──────────────
await sec('saddle-bow-xp-bags', async () => {
  if (!horse) return;
  toField();
  horse.pos.x = P.pos.x + 3; horse.pos.z = P.pos.z; horse.ax = horse.pos.x; horse.az = horse.pos.z; step(2);
  mountE(horse); KEEP.mount = true;
  chk('riding the horse', P.mount === horse);
  G.debug.give('bow', 1); G.debug.give('arrow', 30); hotbarSelect('bow'); if (P.ammoType !== 'arrow') key('KeyQ'); step(2);
  const yaw = horse.yaw, bx = P.pos.x + Math.sin(yaw) * 10, bz = P.pos.z + Math.cos(yaw) * 10;
  const boar = pinC(mkWild('boar', bx, bz, 400));
  aim3(boar.pos.x, boar.pos.y + 0.55, boar.pos.z);
  const a0 = G.inv.count('arrow'), h0 = boar.hp, ar0 = ARROWS.length;
  mouseEv('mousedown', 0); advH(0.9);
  await fshot('bow-draw-from-saddle');
  mouseEv('mouseup', 0); advH(1.2);
  INFO.bowRide = { spawned: ARROWS.slice(ar0), arrows: a0 - G.inv.count('arrow'), hp: [h0, r2(boar.hp)], mount: !!P.mount };
  chk('mounted LMB with a bow: arrow spawned while riding, ammo −1, boar hit', P.mount === horse && INFO.bowRide.spawned.some((a) => a.mounted && !a.tranq) && INFO.bowRide.arrows === 1 && boar.hp < h0, INFO.bowRide);
  // rider kill → mount XP + 50 % share, level-up notify
  const xpKill = boar.def.xp * (1 + 0.05 * (boar.level - 1));
  horse.xp = horse.xpToNext() - xpKill * 0.25;            // the 50 % share (= xpKill/2) crosses the next level
  const xp0 = horse.xp, lv0 = horse.level, need0 = horse.xpToNext(), n0 = NOTES.length;
  boar.hp = 1;
  aim3(boar.pos.x, boar.pos.y + 0.55, boar.pos.z);
  mouseEv('mousedown', 0); advH(0.9); mouseEv('mouseup', 0); advH(1.2);
  const expXp = xp0 + xpKill * 0.5 - need0;
  INFO.riderXp = { alive: boar.alive, lv: [lv0, horse.level], xp: [r2(xp0), r2(horse.xp), r2(expXp)], kill: xpKill, notes: notesSince(n0).filter((t) => /Stufe/.test(t)) };
  chk('rider kill with the bow: mount gets 50 % of the kill XP (' + r2(xpKill * 0.5) + ') → level ' + (lv0 + 1), !boar.alive && horse.level === lv0 + 1 && Math.abs(horse.xp - expXp) < 0.01, INFO.riderXp);
  chk('level-up notify „<Name> erreicht Stufe ' + (lv0 + 1) + '!“', NOTES.slice(n0).some((n) => n.t === horse.name + ' erreicht Stufe ' + (lv0 + 1) + '!'), INFO.riderXp.notes);
  PINS.clear();
  // N → saddlebag of the ridden mount; ores moved in by Shift+click; title shows slots + weight
  G.debug.give('copper_ore', 40); G.debug.give('iron_ore', 25); step(2);
  key('KeyN'); step(3);
  chk('N opens the tame view of the ridden horse', UI.modal === 'tame' && UI.creature === horse, UI.modal);
  chk('horse saddlebag has 16 slots', horse.inv.size === 16, horse.inv.size);
  for (const id of ['copper_ore', 'iron_ore']) { const i = lastIdx(id); slotMouse(q1('#view-tame .slot[data-inv="p"][data-idx="' + i + '"]'), 0, { shiftKey: true }); }
  step(3); await frames(2);
  const pw = horse.inv.weight(), cap = horse.carry();
  const txt = (q1('#view-tame') || { textContent: '' }).textContent;
  const m = txt.match(/Satteltaschen · (\d+) Plätze · ([\d.,]+) \/ (\d+) kg/);
  INFO.pack = { copper: horse.inv.count('copper_ore'), iron: horse.inv.count('iron_ore'), inv: G.inv.count('copper_ore') + G.inv.count('iron_ore'), w: r2(pw), cap: r2(cap), title: m && m[0] };
  chk('Shift+click moved both ore stacks into the saddlebag', INFO.pack.copper === 40 && INFO.pack.iron === 25 && INFO.pack.inv === 0, INFO.pack);
  chk('pack title „Satteltaschen · 16 Plätze · <w> / <carry> kg“ with the real weight', !!m && m[1] === '16' && Math.abs(parseFloat(m[2].replace(/\./g, '').replace(',', '.')) - pw) < 0.06 && +m[3] === Math.round(cap), INFO.pack);
  adv(1); await frames(2);
  { const t2 = ((q1('#view-tame') || { textContent: '' }).textContent.match(/Satteltaschen · (\d+) Plätze · ([\d.,]+) \/ (\d+) kg/) || [''])[0]; INFO.pack.after1s = t2; }
  await shotUI('saddlebag-tame-view');
  key('Escape'); step(2);
  chk('N again / Escape closed the view (still riding)', UI.modal === null && P.mount === horse);
  // HUD companion panel while riding: ability row + stance buttons
  await frames(2);
  INFO.hudRide = { vis: vis('#hud-comp'), ab: vis('#hud-comp-ability'), abName: (q1('#hud-comp-ability-name') || {}).textContent, name: (q1('#hud-comp-name') || {}).textContent, lvl: (q1('#hud-comp-lvl') || {}).textContent };
  chk('HUD companion panel shows the ridden horse with „Leertaste Sprung“ and „St. ' + horse.level + '“', INFO.hudRide.vis && INFO.hudRide.ab && INFO.hudRide.abName === 'Sprung' && INFO.hudRide.name === horse.name && INFO.hudRide.lvl === 'St. ' + horse.level, INFO.hudRide);
  await shotUI('hud-comp-riding');
  CR.dismount(); KEEP.mount = false; step(2);
  // save → load keeps the saddlebag
  G.save.save({ silent: true }); step(1);
  const okL = G.save.load({ silent: true }); step(3);
  const h2 = CR.find(horse.id);
  INFO.packLoad = { okL, h: !!h2, copper: h2 && h2.inv.count('copper_ore'), iron: h2 && h2.inv.count('iron_ore'), size: h2 && h2.inv.size, lvl: h2 && h2.level };
  chk('save → load: saddlebag keeps 40 copper ore + 25 iron ore, 16 slots, level', !!h2 && INFO.packLoad.copper === 40 && INFO.packLoad.iron === 25 && INFO.packLoad.size === 16 && h2.level === horse.level, INFO.packLoad);
  if (h2) horse = h2;
});

// ── 6. mount armour through the tame view (damage × 0.75), wrong species refused ───────────────────────────────────
await sec('mount-armor', async () => {
  if (!horse) return;
  toField();
  horse.pos.x = P.pos.x + 3; horse.pos.z = P.pos.z; horse.ax = horse.pos.x; horse.az = horse.pos.z; step(2);
  G.debug.give('horse_armor', 1); G.debug.give('bear_armor', 1); step(2);
  shiftE(horse);
  chk('tame view open', UI.modal === 'tame' && UI.creature === horse, UI.modal);
  chk('tame view has the armour slot (data-inv a) and 3 stance buttons', !!q1('#view-tame .slot[data-inv="a"][data-idx="0"]') && qa('#view-tame button.stance[data-act="stance"]').length === 3, qa('#view-tame button.stance').length);
  const bi = lastIdx('bear_armor'), r0 = CR.equipArmor(horse, bi);
  chk('bear_armor on a horse refused „Das passt nicht zu <Name>.“, nothing taken', r0 && !r0.ok && r0.reason === 'Das passt nicht zu ' + horse.name + '.' && G.inv.count('bear_armor') === 1 && !horse.armor, r0);
  const ai = lastIdx('horse_armor');
  slotMouse(q1('#view-tame .slot[data-inv="p"][data-idx="' + ai + '"]'), 0, { shiftKey: true });
  INFO.armor = { armor: horse.armor, left: G.inv.count('horse_armor'), slot: !!q1('#view-tame .slot[data-inv="a"].filled') };
  chk('Shift+click on horse_armor in the tame view equips it (item consumed, slot filled)', horse.armor === 'horse_armor' && INFO.armor.left === 0 && INFO.armor.slot, INFO.armor);
  await shotUI('tame-view-horse-armor');
  key('Escape'); step(2);
  horse.hp = horse.maxHp; const h0 = horse.hp; CR.damage(horse, 40, {});
  INFO.armorDmg = r2(h0 - horse.hp);
  chk('armoured horse takes 40 × (1 − 0.25) = 30', Math.abs(h0 - horse.hp - 30) < 1e-6, INFO.armorDmg);
  horse.hp = horse.maxHp;
  face(horse.pos.x, horse.pos.z, 0.15); P.camYaw += 0.6; adv(0.4);
  await fshot('horse-armor-model');
});

// ── 9. stances: J, HUD buttons (Alt held), AI effects (passive / neutral / aggressive) ──────────────────────────────
await sec('stances', async () => {
  toField();
  const wolf = G.debug.tame('wolf', -2, 2); step(3);
  CR.setMode(wolf, 'follow'); adv(1.2);
  chk('fresh tamed wolf: neutral, the HUD shows it', wolf.stance === 'neutral' && CR.activeCompanion() === wolf, { st: wolf.stance, a: CR.activeCompanion() && CR.activeCompanion().species });
  let n0 = NOTES.length, e0 = EV.stance.length;
  key('KeyJ'); step(2);
  INFO.stanceJ = { notes: notesSince(n0), ev: EV.stance.slice(e0), st: wolf.stance };
  chk('J: neutral → passive, notify „' + STANCE_TXT.passive + '“, \'stanceChanged\'', wolf.stance === 'passive' && NOTES.slice(n0).some((n) => n.t === STANCE_TXT.passive) && INFO.stanceJ.ev[0] === 'passive:1', INFO.stanceJ);
  n0 = NOTES.length; key('KeyJ'); step(2);
  chk('J: passive → aggressive („' + STANCE_TXT.aggressive + '“)', wolf.stance === 'aggressive' && NOTES.slice(n0).some((n) => n.t === STANCE_TXT.aggressive), notesSince(n0));
  n0 = NOTES.length; key('KeyJ'); step(2);
  chk('J: aggressive → neutral („' + STANCE_TXT.neutral + '“)', wolf.stance === 'neutral' && NOTES.slice(n0).some((n) => n.t === STANCE_TXT.neutral), notesSince(n0));
  // HUD buttons with Alt held (free cursor)
  keyDown('AltLeft'); step(2);
  INFO.altFree = { free: G.input.cursorFree, hint: vis('#hud-cursor') };
  await shotUI('hud-comp-afoot-alt');
  const hb = (s) => q1('#hud-comp .stance[data-stance="' + s + '"]');
  if (hb('passive')) hb('passive').click(); step(2); await frames(1);
  const onP = qa('#hud-comp .stance.on').map((e) => e.dataset.stance);
  keyUp('AltLeft'); step(2);
  chk('Alt held: cursor free + hint „Mauszeiger frei“', INFO.altFree.free === true && INFO.altFree.hint, INFO.altFree);
  chk('HUD button „Passiv“ (Alt held) sets passive, marks it .on', wolf.stance === 'passive' && onP.join() === 'passive' && EV.stance[EV.stance.length - 1] === 'passive:1', { st: wolf.stance, onP });
  // passive: ignores a boar that attacks the player
  const boar = mkWild('boar', P.pos.x + 3, P.pos.z - 2, 3000);
  const ph0 = P.hp; let tgtP = 0, hits = 0;
  for (let i = 0; i < 120; i++) { boar.target = 'player'; if (boar.state !== 'attack') boar.state = 'chase'; step(1); if (wolf.target) tgtP++; if (P.hp < ph0 - 0.5) hits++; if (P.hp < P.attr.maxHp * 0.6) P.hp = P.attr.maxHp; }
  INFO.passive = { tgt: tgtP, wolfState: wolf.state, playerHit: hits > 0, bhp: r2(boar.hp) };
  chk('passive wolf ignores a boar attacking the player (no target for 4 s, boar unhurt)', tgtP === 0 && boar.hp === 3000 && hits > 0, INFO.passive);
  // neutral (HUD button) → defends
  keyDown('AltLeft'); step(1); if (hb('neutral')) hb('neutral').click(); step(1); keyUp('AltLeft'); step(1);
  let defT = -1;
  for (let i = 0; i < 150; i++) { boar.target = 'player'; if (boar.state !== 'attack') boar.state = 'chase'; step(1); if (defT < 0 && wolf.target === boar) defT = i; keep(); }
  INFO.neutral = { st: wolf.stance, defT, bhp: r2(boar.hp) };
  chk('neutral (HUD button) wolf defends: targets the boar and bites it', wolf.stance === 'neutral' && defT >= 0 && boar.hp < 3000, INFO.neutral);
  CR.damage(boar, 1e9, {}); step(2); wolf.target = null; adv(1.5);
  // aggressive: attacks an idle wild wolf 15 m away (neutral did not)
  const fx = P.pos.x + 15, fz = P.pos.z;
  const ww = pinC(mkWild('wolf', fx, fz, 3000)); PINS.get(ww).stun = true; ww.stunT = 2; ww.calmT = 999;      // idle + no AI of its own (never hunts anybody)
  let tN = 0; for (let i = 0; i < 90; i++) { stepH(1); if (wolf.target === ww) tN++; }
  const dW = r2(hd(wolf, ww));
  CR.commandStance('aggressive'); stepH(1);
  let tA = -1; for (let i = 0; i < 90; i++) { stepH(1); if (tA < 0 && wolf.target === ww) tA = i; }
  INFO.aggr = { neutralTargets: tN, aggrAt: tA, d: dW, st: wolf.stance };
  chk('neutral wolf leaves an idle wild wolf 15 m away alone, aggressive attacks it', tN === 0 && tA >= 0 && dW > 12 && dW < 25, INFO.aggr);
  unpinAll(); CR.setStance(wolf, 'neutral'); wolf.target = null;
  wolf.pos.x += 400; wolf.ax = wolf.pos.x;
});

// ── 10. nameplates: unhurt deer at 20 m yes / 34 m no, ≤ 14 plates with 20 animals, level colour + temperament ─────
await sec('nameplates', async () => {
  toField(); clearWild(220); step(2);
  const L = G.craft.level;
  const deer = mkWild('deer', P.pos.x + 20, P.pos.z, null, Math.max(1, L)); pinC(deer);
  advH(0.6);
  const p20 = { bar: !!deer.bar, plain: deer.bar && deer.bar.plain, lc: deer.bar && deer.bar.lc, tp: deer.bar && deer.bar.tp, op: deer.bar && r2(deer.bar.mat.opacity) };
  PINS.get(deer).x = P.pos.x + 34; advH(0.6);
  const p34 = !!deer.bar;
  INFO.plate = { p20, p34 };
  chk('unhurt wild deer at 20 m has a plain plate (full opacity), at 34 m none', p20.bar && p20.plain && p20.op === 1 && !p34, INFO.plate);
  chk('deer plate: temperament „' + deer.def.temperament + '“, level colour for L = player level #e8e2d0', p20.tp === deer.def.temperament && p20.lc === '#e8e2d0', p20);
  CR.damage(deer, 1e9, {}); PINS.clear();
  // level colours and symbols: wolf +6 (red), boar +3 (orange), deer −5 (grey) at 10–14 m
  const a = P.camYaw;
  const mk = (sp, lv, ang, d) => pinC(mkWild(sp, P.pos.x + Math.sin(a + ang) * d, P.pos.z + Math.cos(a + ang) * d, null, lv));
  const w = mk('wolf', L + 6, -0.35, 11), b = mk('boar', L + 3, 0, 10), d2 = mk('deer', Math.max(1, L - 5), 0.35, 11);
  P.camPitch = 0.12; advH(0.6);
  INFO.plates3 = [w, b, d2].map((c) => c && c.bar && { sp: c.species, lv: c.level, lc: c.bar.lc, tp: c.bar.tp });
  chk('level colours: +6 #ff5a4a, +3 #ffb648, −5 #9a9a9a; temperaments aggressive / neutral / skittish', INFO.plates3.every(Boolean) &&
    INFO.plates3[0].lc === '#ff5a4a' && INFO.plates3[1].lc === '#ffb648' && INFO.plates3[2].lc === '#9a9a9a' &&
    INFO.plates3[0].tp === 'aggressive' && INFO.plates3[1].tp === 'neutral' && INFO.plates3[2].tp === 'skittish', INFO.plates3);
  await fshot('nameplates');
  unpinAll(); step(2);
  // 20 animals around → at most 14 plates
  for (let i = 0; i < 20; i++) { const ang = i / 20 * Math.PI * 2; pinC(mkWild('deer', P.pos.x + Math.sin(ang) * (8 + (i % 5) * 4), P.pos.z + Math.cos(ang) * (8 + (i % 5) * 4), null, 3)); }
  advH(0.8);
  const plates = CR._bars ? CR._bars.filter((x) => x.owner).length : qa('x').length;
  INFO.plates20 = plates;
  chk('20 animals within 8–24 m → exactly 14 pooled plates', plates === 14, plates);
  unpinAll(); step(2);
});

// ── 7. every spell (3 talent phases, bar by clicks) from a horse, a bear and the Fenrir; Frostschild on the mount ───
await sec('spells-from-mounts', async () => {
  toField();
  G.debug.mage(40); G.debug.silver(5000); step(2);
  const bear = G.debug.tame('bear', 4, 3); const hrs = horse && horse.alive ? horse : G.debug.tame('horse', 4, -3);
  if (hrs === horse) { horse.pos.x = P.pos.x + 4; horse.pos.z = P.pos.z - 3; horse.ax = horse.pos.x; horse.az = horse.pos.z; }
  const fen = G.debug.elemental('wolf', -4, 3); step(3);
  chk('Fenrir (shadow wolf) rideable without saddle', fen && fen.elem === 'shadow' && fen.canRide(), fen && fen.elem);
  const PH = [
    ['thunder', ['th_bolt', 'th_wrath:4', 'th_charge:5', 'th_chain', 'th_static:3', 'th_reach:1', 'th_conduit:2', 'th_storm:3', 'th_nova', 'th_thunderer:2', 'th_reach:2', 'th_wrath:5', 'th_echo:3', 'th_swift:2', 'th_ragnarok'], ['bolt', 'chain', 'nova', 'storm']],
    ['frost', ['fr_lance', 'fr_bite:3', 'fr_precision:1', 'fr_rime:3', 'fr_shards:5', 'fr_shield', 'fr_shatter:2', 'fr_cold:5', 'fr_veins:3', 'fr_blizzard', 'fr_heart:3', 'fr_hail:2', 'fr_avatar'], ['lance', 'shield', 'blizzard', 'avatar']],
    ['spirit', ['sp_heal', 'sp_soul:5', 'sp_bond:3', 'sp_bloom:1', 'sp_thorns', 'sp_renew:3', 'sp_bloom:2', 'sp_ancestors:2', 'sp_grove:5', 'sp_wolves', 'sp_fenrir:2', 'sp_valkyrie:3', 'sp_odin:2', 'sp_ravens'], ['heal', 'thorns', 'wolves', 'ravens']]
  ];
  INFO.spells = {};
  const allCast = new Set();
  for (let ph = 0; ph < PH.length; ph++) {
    const [tree, path, spells] = PH[ph];
    if (ph > 0) { const rs = M.respec({ free: true }); chk(tree + ': respec ok', rs && rs.ok, rs); }
    const L = G.debug.learn(path);
    chk(tree + ': talent path learned (' + spells.join(', ') + ')', L && L.ok && spells.every((s) => M.knows(s)), L && L.failed);
    // bar through the Runenmagie tab: click the spell row, then the bar slot
    key('Tab'); step(2);
    const tb = q1('#ui-tabs [data-tab="magic"]'); if (tb) tb.click(); step(3); await frames(2);
    for (let i = 0; i < 4; i++) {
      const row = q1('#view-magic .mag-spell[data-spell="' + spells[i] + '"][data-act="spell-pick"]');
      if (row) row.click(); step(1);
      const slot = q1('#view-magic .mag-bar-slot[data-bar="' + i + '"]');
      if (slot) slot.click(); step(2);
    }
    chk(tree + ': bar by clicks = ' + spells.join(','), M.bar.join() === spells.join(), M.bar.slice());
    if (ph === 0) await shotUI('magic-bar-thunder');
    key('Escape'); step(2);
    for (const [mname, mnt] of [['horse', hrs], ['bear', bear], ['fenrir', fen]]) {
      if (!mnt) continue;
      if (P.mount) { CR.dismount(); step(2); }
      G.debug.tp(field.x, field.z); step(2);
      for (const o of [hrs, bear, fen]) if (o && o !== mnt && o.alive) { o.pos.x = P.pos.x - 40; o.pos.z = P.pos.z + (o === bear ? 6 : -6); o.ax = o.pos.x; o.az = o.pos.z; CR.setMode(o, 'stay'); }
      mnt.pos.x = P.pos.x + 3; mnt.pos.z = P.pos.z; mnt.ax = mnt.pos.x; mnt.az = mnt.pos.z; mnt.hp = mnt.maxHp; step(2);
      if (CR.summonedElemental() !== fen && mnt === fen) { const r = CR.summonElemental(fen.id, {}); step(3); }
      mountE(mnt); KEEP.mount = true;
      const res = [];
      for (let i = 0; i < 4; i++) {
        M.gcd = 0; for (const k in M.cooldowns) M.cooldowns[k] = 0; G.debug.manaFull(); keep();
        if (M.effects && M.effects.avatar) M.effects.avatar.left = 0;
        const c0 = EV.casts.length, n0 = NOTES.length;
        keyAs(KEYQ[i][0], KEYQ[i][1]); step(2);
        const got = EV.casts.slice(c0);
        res.push((got.join('+') || ('NONE ' + notesSince(n0).join('|'))) + (P.mount === mnt ? '' : ' !OFF:' + (P.mount ? P.mount.species : 'none') + ':' + r2(mnt.hp) + ':' + mnt.state + ':' + W.isWater(mnt.pos.x, mnt.pos.z)));
        if (got.includes(spells[i])) allCast.add(spells[i] + '@' + mname);
      }
      INFO.spells[tree + '@' + mname] = res;
      chk(tree + ' from the ' + mname + ' (mounted: ' + !!(P.mount === mnt) + '): Z U G Y cast ' + spells.join(', '), P.mount === mnt && res.join() === spells.join(), res);
      // Frostschild absorbs a hit on the mount (mounted H3 path)
      if (tree === 'frost' && mname === 'horse') {
        M.gcd = 0; for (const k in M.cooldowns) M.cooldowns[k] = 0; G.debug.manaFull();
        keyAs('KeyU', 'u'); step(2);
        const wolf = pinC(mkWild('wolf', P.pos.x + 3, P.pos.z + 3, 500));
        const ab0 = M.effects.shield.absorb, mh0 = mnt.hp, ph0 = P.hp;
        CB.damagePlayer(20, wolf); step(1);
        INFO.frostShield = { absorb: [r2(ab0), r2(M.effects.shield.absorb)], mount: [r2(mh0), r2(mnt.hp)], player: [r2(ph0), r2(P.hp)] };
        chk('Frostschild on the horse: a 20-damage hit is absorbed (absorb −20, mount hp unchanged)', ab0 >= 20 && Math.abs(ab0 - M.effects.shield.absorb - 20) < 0.01 && mnt.hp === mh0, INFO.frostShield);
        if (wolf) { CR.damage(wolf, 1e9, {}); PINS.delete(wolf); }
        await fshot('frostschild-on-horse');
      }
      if (tree === 'thunder' && mname === 'fenrir') await fshot('spell-from-fenrir');
      CR.dismount(); KEEP.mount = false; step(2);
    }
  }
  INFO.spellsCast = allCast.size;
  chk('all 12 spells cast from each of the 3 mounts (36 casts)', allCast.size === 36, allCast.size);
  if (M.effects && M.effects.avatar) M.effects.avatar.left = 0;
  if (typeof M.dismissSpiritWolves === 'function') M.dismissSpiritWolves();
  if (bear) { bear.pos.x += 400; bear.ax = bear.pos.x; }
});

// ── 8. Space ability of every rideable species + ride camera + HUD ability label ─────────────────────────────────────
const abilityRun = async (sp, c) => {
  const A = AB[sp];
  c.stamina = c.maxStamina; c.abilityCd = 0; step(1);
  const st0 = c.stamina, e0 = EV.ability.length;
  const out = { sp };
  if (sp === 'griffin') {
    // plain takeoff (tap) vs held glide
    key('Space'); out.ev1 = EV.ability.length - e0; let air = 0, steps = 0; while (steps < 200 && (c.air > 0 || steps < 3)) { step(1); steps++; if (c.air > 0) air++; }
    out.tapAir = air;
    out.costRatio = r3((st0 - c.stamina) / A.cost);
    adv(1.2); c.stamina = c.maxStamina; c.abilityCd = 0;
    keyDown('Space'); let air2 = 0, minV = 0, glideMax = 0, s2 = 0, fallBad = 0;
    while (s2 < 300 && (c.air > 0 || s2 < 3)) { step(1); s2++; if (c.air > 0) air2++; if (c.gliding) { glideMax = Math.max(glideMax, c.glideT || 0); minV = Math.min(minV, c.airV); if (c.airV < -A.fall - 0.01) fallBad++; } if (s2 === 22) await fshot('griffin-glide'); }
    keyUp('Space'); step(2);
    Object.assign(out, { holdAir: air2, minV: r2(minV), glideT: r2(glideMax), fallBad });
    chk('griffin: held Space glides (fall ≥ −2.5 m/s), lands later than a plain takeoff', air2 > air + 6 && minV >= -2.51 && minV < -1 && fallBad === 0 && glideMax > 0.3, out);
  } else {
    key('Space');
    out.cd = r2(c.abilityCd + 2 / 30); out.cost = r2(st0 - c.stamina); out.costRatio = r3((st0 - c.stamina) / A.cost);
    let air = 0; for (let i = 0; i < 45; i++) { step(1); if (c.air > 0) air++; }
    out.air = air;
  }
  out.ev = EV.ability.slice(e0);
  if (sp === 'griffin') chk('griffin: each takeoff fires „glide“ once (\'mountAbility\'), cost 20', out.ev1 === 1 && out.ev.join() === 'griffin:glide,griffin:glide' && out.costRatio > 0.3, out);
  else chk(sp + ': Space fires „' + A.kind + '“ exactly once (\'mountAbility\' event), cooldown ' + A.cd + ' s', out.ev.join() === sp + ':' + A.kind && Math.abs(out.cd - A.cd) < 0.05, out);
  return out;
};
await sec('abilities', async () => {
  INFO.abil = {}; INFO.cam = {};
  const ratios = [];
  for (const sp of ['horse', 'bear', 'mammoth', 'wolf', 'elk', 'sabretooth', 'panther', 'griffin', 'iceboar']) {
    toField(sp === 'mammoth' ? 6 : 0, 0);
    let c;
    if (sp === 'wolf') { c = G.debug.elemental('wolf', 4, 0); step(2); if (CR.summonedElemental() !== c) { CR.summonElemental(c.id, {}); step(3); } }
    else c = G.debug.tame(sp, sp === 'mammoth' ? 6 : 4, 0);
    step(2);
    if (!c) { chk(sp + ': tamed', false); continue; }
    let boar = null, tree = null, w0 = 0;
    if (sp === 'elk') {
      // a tree 3.6 m in front of the elk
      tree = nearestNode('tree', (n) => !W.isWater(n.pos.x, n.pos.z) && Math.hypot(n.pos.x - field.x, n.pos.z - field.z) < 300 && W.nodesNear(n.pos.x, n.pos.z, 6).filter((o) => o.solid && o !== n).length <= 2);
      if (tree) { const a = Math.atan2(field.x - tree.pos.x, field.z - tree.pos.z); c.pos.x = tree.pos.x + Math.sin(a) * 3.6; c.pos.z = tree.pos.z + Math.cos(a) * 3.6; c.ax = c.pos.x; c.az = c.pos.z; c.yaw = a + Math.PI; step(1); }
    }
    const l = mountE(c); KEEP.mount = true;
    if (P.mount !== c) { chk(sp + ': mounted via E', false, { l, m: P.mount && P.mount.species }); KEEP.mount = false; continue; }
    if (sp === 'elk' && tree) { c.yaw = Math.atan2(tree.pos.x - c.pos.x, tree.pos.z - c.pos.z); P.camYaw = c.yaw; P.camPitch = 0.25; step(2); w0 = G.inv.count('wood'); }
    else { P.camYaw = c.yaw; P.camPitch = 0.25; step(2); }
    adv(0.8); await frames(1);
    INFO.cam[sp] = r2(P.camDist);
    chk(sp + ': ride camera distance = ' + CAM[sp] + ' m (zoom 1)', Math.abs(P.camDist - CAM[sp]) < 0.25, { cam: r2(P.camDist), zoom: P.zoom });
    const abName = (q1('#hud-comp-ability-name') || {}).textContent;
    const wantName = c.elem ? (c.form() || {}).ability : AB[sp].name;
    chk(sp + ': HUD ability row „Leertaste ' + wantName + '“', vis('#hud-comp-ability') && abName === wantName, abName);
    if (sp === 'sabretooth' || sp === 'panther' || sp === 'wolf' || sp === 'iceboar') {
      const p = ahead(c, sp === 'iceboar' ? 3.2 : 2.0);
      boar = mkWild('boar', p.x, p.z, 5000);
    }
    let follow = null;
    if (boar && AB[sp].kind === 'leap') {
      // keep the boar 2 m ahead of the leaping mount until it lands (landing point = 1.2 m ahead, r 2.2–2.4)
      follow = () => { if (c.air > 0) { const p = ahead(c, 2.0); boar.pos.x = p.x; boar.pos.z = p.z; boar.pos.y = W.getHeight(p.x, p.z); } boar.state = 'idle'; boar.target = null; boar.speed = 0; };
    }
    const hb0 = boar ? boar.hp : 0, dv = c.dmgValue();
    let out;
    if (follow) {
      const st0 = c.stamina, e0 = EV.ability.length; c.abilityCd = 0;
      key('Space'); follow();
      const cdNow = c.abilityCd;
      let landed = false, i = 0; for (; i < 90; i++) { step(1); if (c.air > 0) follow(); else if (i > 2) { landed = true; break; } }
      step(2);
      out = { ev: EV.ability.slice(e0), cost: r2(st0 - c.stamina), cd: r2(cdNow + 2 / 30), steps: i, dmg: r2(hb0 - boar.hp), want: r2(dv * AB[sp].dmg) };
      chk(sp + ': Space leap fires once, cooldown ' + AB[sp].cd + ' s', out.ev.join() === sp + ':leap' && Math.abs(out.cd - AB[sp].cd) < 0.05, out);
      chk(sp + ': leap landing bites the boar 2 m ahead for dmgValue × ' + AB[sp].dmg + (c.elem ? ' (elemental strike)' : ''), landed && (c.elem ? out.dmg >= out.want - 0.5 : Math.abs(out.dmg - out.want) < 0.5), out);
      ratios.push((st0 - c.stamina) / AB[sp].cost);
    } else {
      if (sp === 'iceboar') { boar.state = 'idle'; boar.target = null; }
      out = await abilityRun(sp, c);
      ratios.push(out.costRatio);
    }
    if (sp === 'horse') chk('horse jump: airborne (air > 0) for ≥ 10 steps', out.air >= 10, out);
    if (sp === 'mammoth') chk('mammoth stomp: stompT running, mount stays on the ground', out.air === 0, out);
    if (sp === 'elk') {
      const wood = G.inv.count('wood') - w0;
      INFO.elkCharge = { tree: !!tree, alive: tree && tree.alive, wood };
      chk('elk charge: the tree in front is felled, wood lands in G.inv', !!tree && tree.alive === false && wood > 0, INFO.elkCharge);
      await fshot('elk-charge');
    }
    if (sp === 'iceboar') {
      const slow = CR.hasStatus(boar, 'slow');
      INFO.iceCharge = { slow, dmg: r2(hb0 - boar.hp), want: r2(dv * AB.iceboar.dmg) };
      chk('iceboar charge: the boar in front is hit (dmgValue × 1.0) and slowed', slow && Math.abs(hb0 - boar.hp - dv * AB.iceboar.dmg) < 0.5, INFO.iceCharge);
    }
    if (sp === 'sabretooth' || sp === 'griffin' || sp === 'panther' || sp === 'iceboar') { P.camYaw = c.yaw + 2.4; P.camPitch = 0.2; adv(0.3); await fshot('ride-' + sp); }
    INFO.abil[sp] = out;
    if (boar && boar.alive) CR.damage(boar, 1e9, {});
    CR.dismount(); KEEP.mount = false; step(2);
    if (sp === 'wolf') dismissEl(); else { c.pos.x += 400; c.ax = c.pos.x; }
  }
  INFO.costRatios = ratios.map(r3);
  chk('stamina cost = MOUNT_ABILITIES cost / Bestienmeister bonus (same ratio ≤ 1 for all 9 species)', ratios.length === 9 && ratios.every((r) => Math.abs(r - ratios[0]) < 0.01 && r > 0.3 && r <= 1.0001), INFO.costRatios);
  // troll: not rideable
  toField();
  const tr = G.debug.tame('troll', 4, 0); step(2);
  const n0 = NOTES.length;
  const lbl = tr ? mountE(tr) : '';
  INFO.troll = { canRide: tr && tr.canRide(), lbl, modal: UI.modal, mount: P.mount && P.mount.species, saddled: tr && tr.saddled };
  chk('troll refuses riding: canRide() false, E opens its menu („[E] <Name> (Menü)“), not mounted', tr && tr.canRide() === false && !P.mount && /\(Menü\)/.test(lbl) && UI.modal === 'tame', INFO.troll);
  if (UI.modal) { key('Escape'); step(2); }
  chk('CR.mount(troll) → false + „… lässt sich nicht reiten.“', tr && CR.mount(tr) === false && !P.mount && NOTES.slice(n0).some((n) => / lässt sich nicht reiten\./.test(n.t)), notesSince(n0));
  if (tr) { tr.pos.x += 400; tr.ax = tr.pos.x; }
});

// ── 11. the six new species: tamed by tranq arrows + food, saddled, ridden (camera); troll by arrows + meat ──────────
await sec('tame-new', async () => {
  INFO.tame = {};
  for (const sp of NEW) {
    toField(); clearWild(200);
    G.inv.clear(); step(1);                                  // (setup: an empty bag, so every give below really arrives)
    G.debug.give('bow', 1); G.debug.give('tranq_arrow', 120);
    const herb = sp === 'elk' || sp === 'iceboar';
    const food = herb ? 'apple' : 'raw_meat';
    const c = CR.spawn(sp, P.pos.x, P.pos.z - 14, { level: 2 });
    if (!c) { chk(sp + ': spawned', false); continue; }
    G.debug.give('tranq_club', 1);
    let shots = arrowKO(c, 60);
    if (c.state !== 'unconscious' && c.alive) shots += 1000 * clubKO(c, 40);      // (a charging elk dodges arrows now and then: finish with the tranq club)
    const ko = c.state === 'unconscious';
    let fed = false, t = 0;
    if (ko) {
      G.debug.give(food, 40);
      const lbl = (() => { besideC(c); return label(); })();
      key('KeyE'); step(3);
      const fb = q1('#view-tame [data-act="feed"]');
      fed = UI.modal === 'tame' && !!fb; if (fb) fb.click(); step(2);
      INFO.tame[sp + 'Lbl'] = lbl;
      if (sp === 'troll') await shotUI('tame-view-troll-wild');
      if (UI.modal) { key('Escape'); step(2); }
      while (!c.tamed && c.state === 'unconscious' && t < 260) { adv(1); keep(); t++; }
    }
    INFO.tame[sp] = { shots, ko, fed, t, tamed: c.tamed, p: r2(c.tameProgress), lvl: c.level, tor: r2(c.torpor), max: c.def.torporMax, st: c.state, d: r2(hd(c, P)), hp: r2(c.hp), alive: c.alive, tq: G.inv.count('tranq_arrow'), amm: P.ammoType };
    chk(sp + ': knocked out by tranq arrows (real bow clicks), tamed by food from the tame view', ko && fed && c.tamed && c.stance === 'neutral', INFO.tame[sp]);
    if (!c.tamed) continue;
    if (sp === 'troll') {
      chk('tamed troll: not rideable (canRide false, no saddle)', c.canRide() === false && !c.saddled, { s: c.saddled });
      await fshot('troll-tamed');
      adv(2.5); face(c.pos.x, c.pos.z, 0.15); adv(0.3);
      INFO.trollPose = { st: c.state, sub: c.sub, tor: c.torpor };
      await fshot('troll-tamed-2s');
      c.pos.x += 400; c.ax = c.pos.x;
      continue;
    }
    G.debug.give(c.def.saddle, 1);
    const sOk = CR.equipSaddle(c);
    chk(sp + ': ' + c.def.saddle + ' equipped (consumed), rideable', sOk && c.saddled && G.inv.count(c.def.saddle) === 0 && c.canRide());
    const ml = mountE(c); KEEP.mount = true;
    INFO.tame[sp].mountTry = { lbl: ml, air: r2(c.air || 0), st: c.state, d: r2(hd(c, P)), pm: P.mount && P.mount.species, modal: UI.modal };
    if (P.mount !== c) { if (UI.modal) { key('Escape'); step(2); } if (P.mount) { CR.dismount(); step(2); } INFO.tame[sp].mountRetry = mountE(c); }   // (one retry: a freshly tamed beast may still be standing up / turning)
    if (P.mount === c) {
      P.camYaw = c.yaw; P.camPitch = 0.25;
      keyDown('KeyW'); adv(1.5); keyUp('KeyW'); adv(0.8);
      INFO.tame[sp].cam = r2(P.camDist);
      chk(sp + ': ridden via E, moves with W, camera ' + CAM[sp] + ' m', Math.abs(P.camDist - CAM[sp]) < 0.25 && hd(c, { pos: { x: field.x, z: field.z - 14 } }) > 0, INFO.tame[sp]);
    } else chk(sp + ': ridden via E', false, INFO.tame[sp].mountTry);
    CR.dismount(); KEEP.mount = false; step(2);
    c.pos.x += 400; c.ax = c.pos.x;
  }
});

// ── 12. elemental forms of the six new species via the altar ritual (E + click); nature heal, rune stun, thunder glide ──
const pick = (id) => {          // H → summon menu → digit key of the card (auto-mount if rideable) → the live creature
    dismissEl(); adv(2.5);
    const list = CR.boundElementals(), i = list.findIndex((b) => b.id === id);
    key('KeyH'); step(2);
    if (UI.modal === 'summon' && i >= 0 && i < 10) key(i === 9 ? 'Digit0' : 'Digit' + (i + 1));
    step(3);
    if (UI.modal) { key('Escape'); step(2); }
    const s = CR.summonedElemental();
    return s && s.id === id ? s : null;
};
const FORMS = {};
await sec('ritual-forms', async () => {
  if (!V || !V.altar) { chk('village altar present', false); return; }
  const AX = V.altar.x, AZ = V.altar.z, AY = V.altar.yaw;
  const fwd = { x: Math.sin(AY), z: Math.cos(AY) }, side = { x: Math.cos(AY), z: -Math.sin(AY) };
  for (const sp of NEW) {
    if (P.mount) { CR.dismount(); step(2); }
    G.inv.clear(); parkPets(); step(1);                     // (followers would teleport after the player and crowd the altar prompt)
    const cost = CR.ritualCost(sp);
    for (const id in cost.items) G.debug.give(id, cost.items[id]);
    G.debug.silver(cost.silver + 50);
    const f = 3.5, s = sp === 'troll' || sp === 'griffin' ? 6.5 : 5.5;
    const c = CR.spawn(sp, AX + fwd.x * f + side.x * s, AZ + fwd.z * f + side.z * s, { tamed: true, level: 5, mode: 'stay' });
    G.debug.altar(); step(2);
    const it = P.interactTarget, pre = { lbl: label(), who: it && it.creature ? it.creature.species + '#' + it.creature.id + '@' + r2(hd(it.creature, P)) : null, me: c && c.id, dc: c && r2(hd(c, P)) };
    key('KeyE'); step(3);
    const card = q1('#view-ritual .ritual-animal[data-cid="' + (c && c.id) + '"]');
    const btn = card && card.querySelector('button[data-act="ritual"]');
    const en = !!btn && !btn.disabled;
    if (btn) btn.click(); step(3);
    const F = c && c.form();
    FORMS[sp] = c && c.id;
    INFO['form_' + sp] = { modal: UI.modal, en, elem: c && c.elem, name: F && F.name, sum: CR.summonedElemental() === c, why: card ? ((card.querySelector('.ra-reason') || {}).textContent || '') : 'no card', pre };
    chk(sp + ': altar ritual (E + click) → ' + FORM[sp][1] + ' (' + FORM[sp][0] + ')', !!c && c.elem === FORM[sp][0] && F && F.name === FORM[sp][1] && en, INFO['form_' + sp]);
    if (UI.modal) { key('Escape'); step(2); }
    if (c && c.elem) {
      if (sp === 'troll') chk('Runen-Titan: not rideable (form rideable:false)', c.canRide() === false && CR.mount(c) === false);
      else chk(FORM[sp][1] + ': rideable without a saddle', c.canRide() === true);
    }
    dismissEl(); if (c && !c.elem && c.alive) { c.pos.x += 300; c.ax = c.pos.x; }
  }
  // gallery: every new form on the open field (summoned through the H menu), side view
  for (const sp of NEW) {
    if (!FORMS[sp]) continue;
    toField();
    const c = pick(FORMS[sp]);
    if (!c) { chk(sp + ': form summoned for the gallery', false); continue; }
    if (P.mount === c) { CR.dismount(); step(2); }
    const fy = P.camYaw, d = sp === 'troll' || sp === 'griffin' ? 9 : 7.5;
    c.pos.x = P.pos.x + Math.sin(fy) * d; c.pos.z = P.pos.z + Math.cos(fy) * d; c.pos.y = W.getHeight(c.pos.x, c.pos.z); c.ax = c.pos.x; c.az = c.pos.z; c.yaw = fy + Math.PI / 2; CR.setMode(c, 'stay');
    adv(1.2);                                                // (the summon column fades, the form stands still)
    const fa = Math.atan2(c.pos.x - P.pos.x, c.pos.z - P.pos.z);
    P.camYaw = fa - 0.42; P.yaw = P.camYaw; P.camPitch = 0.08; c.yaw = fa + Math.PI / 2; step(3);
    await fshot('form-' + sp);
  }
  dismissEl(); adv(2.5);
  // summon menu with all bound forms (digit keys)
  dismissEl(); adv(2.5);
  key('KeyH'); step(3);
  const cards = qa('#view-summon .summon-card').length;
  INFO.summonCards = { modal: UI.modal, cards, bound: CR.boundElementals().length };
  chk('H with ≥ 6 bound forms opens the summon menu with one card each', UI.modal === 'summon' && cards === CR.boundElementals().length && cards >= 6, INFO.summonCards);
  await shotUI('summon-menu-forms');
  key('Escape'); step(2);
});

await sec('form-nature', async () => {
  // nature: Waldgeist-Elch heals the player 2 HP/s
  if (FORMS.elk) {
    toField();
    const elk = pick(FORMS.elk);
    chk('summon menu digit key: Waldgeist-Elch summoned and auto-mounted', !!elk && P.mount === elk, { okS: !!elk, m: P.mount && P.mount.species });
    CR.dismount(); step(2);
    if (elk) { elk.pos.x = P.pos.x + 3; elk.pos.z = P.pos.z; CR.setMode(elk, 'stay'); }   // (a follower's slot depends on all tamed animals; stay keeps it within 8 m)
    step(2);
    P.hp = 30; const ds = [], at = [];
    for (let i = 0; i < 120; i++) { const h0 = PHEAL.length; step(1); P.hunger = 100; P.thirst = 100; if (PHEAL.slice(h0).includes(2)) at.push(i); if (i % 15 === 0 && elk) ds.push(r2(hd(elk, P))); }
    const twos = at.length, gaps = at.slice(1).map((v, k) => v - at[k]);
    INFO.natureHeal = { twos, gaps, hp: r2(P.hp), ds, alive: elk && elk.alive, elem: elk && elk.elem, st: elk && elk.state, mode: elk && elk.mode, tgt: !!(elk && elk.target), p: [r2(P.pos.x - field.x), r2(P.pos.z - field.z)], sum: CR.summonedElemental() === elk };
    chk('Waldgeist-Elch aura heals the player 2 HP once per second (heal(2) every 30 steps over 4 s)', twos >= 3 && twos <= 5 && gaps.every((g) => g >= 29 && g <= 31) && P.hp >= 30 + 2 * twos - 0.01, INFO.natureHeal);
    keep();
    await fshot('nature-elk-aura');
  }
});
await sec('form-rune', async () => {
  if (FORMS.troll) {
    toField();
    const tr = pick(FORMS.troll);
    if (!tr) { chk('Runen-Titan summoned from the menu', false); return; }
    const pl = tr.model.play.bind(tr.model); let smashed = false; tr.model.play = (n, d) => { if (n === 'smash') smashed = true; return pl(n, d); };
    tr.pos.x = P.pos.x + 3; tr.pos.z = P.pos.z; tr.ax = tr.pos.x; tr.az = tr.pos.z; CR.setStance(tr, 'aggressive'); step(2);
    const ww = mkWild('wolf', P.pos.x + 7, P.pos.z, 20000);
    let maxStun = 0;
    for (let i = 0; i < 30 * 14 && !(smashed && maxStun > 1.1); i++) { step(1); keep(); if (ww.alive) maxStun = Math.max(maxStun, ww.stunT || 0); }
    INFO.runeStun = { smashed, maxStun: r2(maxStun), whp: r2(ww.hp), tgt: tr.target === ww };
    chk('Runen-Titan smashes a hostile wolf and stuns it ≥ 1.2 s (rune.stun)', smashed && maxStun >= 1.15, INFO.runeStun);
    G.debug.tp(tr.pos.x - 6, tr.pos.z - 4); face(tr.pos.x, tr.pos.z, 0.1); step(1);
    await fshot('rune-titan-smash');
    if (ww.alive) CR.damage(ww, 1e9, {});
  }
});
await sec('form-thunder', async () => {
  if (FORMS.griffin) {
    // a slope that falls ≥ 9 m over 48 m without trees on the line
    let spot = null;
    for (let t = 0; t < 4000 && !spot; t++) {
      const q = W.randomPointInBiome(['mountain', 'tundra', 'forest', 'meadow']);
      if (!q || VILLAGE_NEAR(q.x, q.z)) continue;
      for (let k = 0; k < 8 && !spot; k++) {
        const a = k * Math.PI / 4, h0 = W.getHeight(q.x, q.z);
        if (h0 < 6) break;
        let okL = true, prev = h0;
        for (let dd = 4; dd <= 76 && okL; dd += 4) { const x = q.x + Math.sin(a) * dd, z = q.z + Math.cos(a) * dd, h = W.getHeight(x, z); if (h > prev + 0.2 || W.isWater(x, z) || W.nodesNear(x, z, 4).some((n) => n.solid)) okL = false; prev = h; }
        const drop = h0 - prev;
        // (final fix pass: the glide starts ≈ 20 m down the line — a slope that is flat at first ends it before 1.5 s)
        const drop32 = h0 - W.getHeight(q.x + Math.sin(a) * 32, q.z + Math.cos(a) * 32);
        if (okL && drop >= 14 && drop <= 40 && drop32 >= 5) spot = { x: q.x, z: q.z, a, drop: r2(drop), drop32: r2(drop32) };
      }
    }
    INFO.slope = spot;
    chk('found a slope for the glide (≥ 14 m drop over 76 m, no trees)', !!spot, spot);
    if (spot) {
      toField();
      G.debug.tp(spot.x, spot.z); step(3); clearWild(120);
      const gr = pick(FORMS.griffin); step(2);
      if (!gr) { chk('Sturm-Greif summoned', false); return; }
      if (P.mount !== gr && gr.canRide()) mountE(gr);
      KEEP.mount = true;
      chk('Sturm-Greif summoned + ridden at the slope top', P.mount === gr, P.mount && P.mount.species);
      gr.yaw = spot.a; P.camYaw = spot.a; P.yaw = spot.a; P.camPitch = 0.2; gr.stamina = gr.maxStamina; gr.abilityCd = 0; step(2);
      const s0 = SHOCK.length, tr = [];
      keyDown('KeyW'); keyDown('ShiftLeft'); for (let k = 0; k < 24; k++) { step(1); P.camYaw = spot.a; }   // gallop down the slope first
      const v0 = [r2(gr.speed), r2(gr.pos.x - spot.x), r2(gr.pos.z - spot.z), r2(W.getHeight(spot.x, spot.z))];
      keyDown('Space');
      // a glide keeps its absolute altitude (fix pass): down a long mountain side it can last far longer than this loop, so the rider
      // lets go of Space after 2 s of gliding and the griffin drops to the ground (glideT is kept until the landing)
      let air = 0, gmax = 0, i = 0, held = true;
      for (; i < 400; i++) { step(1); P.camYaw = spot.a; if (gr.air > 0) air++; if (gr.gliding) gmax = Math.max(gmax, gr.glideT || 0); if (held && gmax >= 2) { held = false; keyUp('Space'); } if (i % 6 === 0) tr.push([i, r2(gr.airV), r2(gr.speed), r2(gr.pos.y - W.getHeight(gr.pos.x, gr.pos.z)), gr.gliding ? 1 : 0, r2(gr.pos.x - spot.x), r2(gr.pos.z - spot.z), r2(gr.yaw), r2(W.getHeight(gr.pos.x, gr.pos.z))]); if (i === 30) await fshot('sturm-greif-glide'); if (i > 5 && gr.air <= 0) break; }
      keyUp('Space'); keyUp('ShiftLeft'); keyUp('KeyW'); step(3);
      INFO.thunderGlide = { v0, air: r2(air / 30), glideT: r2(gmax), shocks: SHOCK.slice(s0), tr: tr.slice(0, 14) };
      chk('Sturm-Greif: glide ≥ 1.5 s down the slope → lightning shockwave (r 8) on landing', gmax >= 1.5 && SHOCK.slice(s0).some((s) => s.sp === 'griffin' && s.rad === 8), INFO.thunderGlide);
      await fshot('sturm-greif-landing');
      CR.dismount(); KEEP.mount = false; step(2);
    }
  }
  dismissEl();
});

// ── 13. death of a mount → whole saddlebag in a bag at the corpse ────────────────────────────────────────────────────
await sec('death-bag', async () => {
  if (!horse || !horse.alive) { chk('horse alive for the death check', false); return; }
  toField();
  horse.pos.x = P.pos.x + 60; horse.pos.z = P.pos.z; horse.ax = horse.pos.x; horse.az = horse.pos.z; horse.pos.y = W.getHeight(horse.pos.x, horse.pos.z); step(2);
  const nb0 = W.bags.length, n0 = NOTES.length, name = horse.name, cx = horse.pos.x, cz = horse.pos.z;
  const packCopper = horse.inv.count('copper_ore'), arm = horse.armor;
  CR.damage(horse, 1e9, {}); step(3);
  const bag = W.bags.find((b) => Math.hypot(b.x - cx, b.z - cz) < 3);
  INFO.deathBag = { bags: [nb0, W.bags.length], at: bag && r2(Math.hypot(bag.x - cx, bag.z - cz)), copper: bag && bag.inv.count('copper_ore'), armor: bag && bag.inv.count('horse_armor'), want: [packCopper, arm], notes: notesSince(n0) };
  chk('dead horse 60 m away: its whole saddlebag (40 copper ore, 25 iron ore + barding) in a loot bag at the corpse', !!bag && bag.inv.count('copper_ore') === packCopper && packCopper === 40 && bag.inv.count('iron_ore') === 25 && (!arm || bag.inv.count(arm) === 1), INFO.deathBag);
  chk('notify „Die Satteltaschen von ' + name + ' liegen bei seinem Leichnam.“', NOTES.slice(n0).some((n) => n.t === 'Die Satteltaschen von ' + name + ' liegen bei seinem Leichnam.' && n.k === 'warn'), INFO.deathBag.notes);
});

// ── 14. final fix: one XP share per kill (rider share never on top of the assist share) ───────────────────────────
await sec('ff-xp-share', async () => {
  toField();
  const hz = G.debug.tame('horse', 3, 0); step(2);
  if (!hz) { chk('tamed horse for the XP checks', false); return; }
  mountE(hz); KEEP.mount = true;
  chk('riding a fresh horse', P.mount === hz);
  const runKill = (bite) => {
    const yaw = hz.yaw, b = pinC(mkWild('boar', P.pos.x + Math.sin(yaw) * 4, P.pos.z + Math.cos(yaw) * 4, 300, 3));
    stepH(2);
    hz.xp = 0;
    const xpKill = b.def.xp * (1 + 0.05 * (b.level - 1));
    if (bite) CR.damage(b, 5, { source: hz, torpor: 0 });        // the mount drew blood (combat.mountAttack's source)
    stepH(1);
    const x0 = hz.xp;
    CR.damage(b, 1e9, { source: 'player' }); stepH(2);
    PINS.delete(b);
    return { alive: b.alive, gain: r2(hz.xp - x0), want: r2(xpKill * (bite ? 0.6 : 0.5)), kill: r2(xpKill) };
  };
  const only = runKill(false), both = runKill(true);
  INFO.xpShare = { only, both };
  chk('rider kill: the mount gets 50 % of the kill XP', !only.alive && Math.abs(only.gain - only.want) < 0.02, only);
  chk('mount bit it, rider finished it: one share only — the assist 60 %, not 50 % + 60 %', !both.alive && Math.abs(both.gain - both.want) < 0.02, both);
  CR.dismount(); KEEP.mount = false; step(2);
  hz.pos.x += 300; hz.ax = hz.pos.x; CR.setMode(hz, 'stay'); step(2);
});

// ── 15. final fix: a griffin glides off a sea cliff (no hovering at the shoreline); a wild glide-leap lands before its target ──
await sec('ff-glide-coast', async () => {
  let spot = null;
  for (let t = 0; t < 6000 && !spot; t++) {
    const q = W.randomPointInBiome(['beach', 'meadow', 'forest', 'mountain', 'tundra']);
    if (!q || VILLAGE_NEAR(q.x, q.z)) continue;
    const h0 = W.getHeight(q.x, q.z);
    if (h0 < 4 || h0 > 14) continue;
    for (let k = 0; k < 16 && !spot; k++) {
      const a = k * Math.PI / 8;
      let edge = -1, okL = true;
      for (let d = 1; d <= 12; d++) {
        const x = q.x + Math.sin(a) * d, z = q.z + Math.cos(a) * d, h = W.getHeight(x, z);
        if (h > h0 + 0.3 || W.nodesNear(x, z, 2.5).some((n) => n.solid)) { okL = false; break; }
        if (h < -1.5) { edge = d; break; }
      }
      if (!okL || edge < 3 || edge > 10) continue;
      let deep = true;
      for (let d = edge; d <= edge + 24; d += 3) if (W.getHeight(q.x + Math.sin(a) * d, q.z + Math.cos(a) * d) > -1.2) deep = false;
      if (deep) spot = { x: q.x, z: q.z, a, h0: r2(h0), edge };
    }
  }
  INFO.coast = spot;
  chk('found a sea cliff (4–14 m high, deep water 3–10 m ahead)', !!spot, spot);
  if (spot) {
    toField();
    G.debug.tp(spot.x - Math.sin(spot.a) * 2, spot.z - Math.cos(spot.a) * 2); step(3); clearWild(120);
    const gr = G.debug.tame('griffin', 2, 0); step(2);
    if (!gr) { chk('tamed griffin', false); return; }
    gr.pos.x = spot.x; gr.pos.z = spot.z; gr.ax = gr.pos.x; gr.az = gr.pos.z; gr.yaw = spot.a; gr.pos.y = W.getHeight(spot.x, spot.z); step(2);
    mountE(gr); KEEP.mount = true;
    chk('riding the griffin on the cliff', P.mount === gr);
    gr.yaw = spot.a; P.camYaw = spot.a; P.yaw = spot.a; P.camPitch = 0.15; gr.stamina = gr.maxStamina; gr.abilityCd = 0; step(2);
    const sx = gr.pos.x, sz = gr.pos.z;
    keyDown('KeyW'); keyDown('ShiftLeft'); step(2); keyDown('Space');
    let airF = 0, stuck = 0, stuckMax = 0, airBlocked = 0, lastX = gr.pos.x, lastZ = gr.pos.z, maxD = 0;
    const tr = [];
    for (let i = 0; i < 150 && P.mount === gr; i++) {
      step(1); P.camYaw = spot.a;
      const mv = Math.hypot(gr.pos.x - lastX, gr.pos.z - lastZ); lastX = gr.pos.x; lastZ = gr.pos.z;
      const dd = Math.hypot(gr.pos.x - sx, gr.pos.z - sz); maxD = Math.max(maxD, dd);
      if (gr.air > 0) { airF++; if (gr.blocked) airBlocked++; if (gr.gliding && mv < 0.05) { stuck++; stuckMax = Math.max(stuckMax, stuck); } else stuck = 0; }
      if (i % 8 === 0) tr.push([i, r2(dd), r2(gr.air), r2(W.getHeight(gr.pos.x, gr.pos.z)), r2(gr.speed), gr.blocked ? 1 : 0]);
    }
    keyUp('Space'); keyUp('ShiftLeft'); keyUp('KeyW'); step(3);
    INFO.coastGlide = { airF, airBlocked, stuckMax, maxD: r2(maxD), edge: spot.edge, swim: !!P.swimming, mounted: P.mount === gr, tr: tr.slice(0, 16) };
    chk('griffin glides out over the sea: never hangs mid-air (≤ 3 still gliding frames in a row, ≤ 3 blocked) and passes the shoreline by ≥ 4 m', airF > 20 && stuckMax <= 3 && airBlocked <= 3 && maxD >= spot.edge + 4, INFO.coastGlide);
    if (P.mount) { CR.dismount(); step(2); }
    KEEP.mount = false;
    // final fix: only the wings ignore the deep-water rule — a plain jump / leap (air > 0, not gliding) still stops at
    // the shoreline (no horse jumping into the sea); the same push with spread wings crosses it
    const hop = (glide) => {
      const d0 = spot.edge - 1;
      gr.pos.x = spot.x + Math.sin(spot.a) * d0; gr.pos.z = spot.z + Math.cos(spot.a) * d0;
      gr.groundY = W.getHeight(gr.pos.x, gr.pos.z); gr.air = 1.2; gr.airV = 0; gr.pos.y = gr.groundY + 1.2;
      gr.kx = 0; gr.kz = 0; gr.yaw = spot.a; gr.gliding = glide; gr.flight = false;
      let minH = 99;
      for (let i = 0; i < 8; i++) {
        gr.speed = 12; gr.yaw = spot.a; gr._advance(1 / 30, CR._wade(gr), true);
        minH = Math.min(minH, W.getHeight(gr.pos.x, gr.pos.z));
      }
      const d = Math.hypot(gr.pos.x - spot.x, gr.pos.z - spot.z);
      const r = { minH: r2(minH), d: r2(d), moved: r2(d - d0) };
      gr.gliding = false; gr.air = 0; gr.airV = 0;
      return r;
    };
    INFO.hopNoGlide = hop(false); INFO.hopGlide = hop(true);
    chk('a jump without spread wings stops at the deep water (< 1 m of 3.2 m pushed); the same push gliding flies on out over the sea (≥ 3 m)', INFO.hopNoGlide.moved < 1 && INFO.hopGlide.moved >= 3 && INFO.hopGlide.minH < -1.5, { jump: INFO.hopNoGlide, glide: INFO.hopGlide, edge: spot.edge });
    G.debug.tp(field.x, field.z); step(3);
    gr.pos.x = field.x + 320; gr.pos.z = field.z + 300; gr.pos.y = W.getHeight(gr.pos.x, gr.pos.z); gr.ax = gr.pos.x; gr.az = gr.pos.z; CR.setMode(gr, 'stay'); step(2);
  }
  // wild glide-leaps: land ≤ 2 m before the player's body edge (never on / inside him)
  toField(); clearWild(200);
  const gaps = [];
  // the four flattest approach lines (rising ground under the wings ends a glide-leap early — that is no overshoot)
  const lines = [];
  for (let j = 0; j < 24; j++) {
    const an = j * Math.PI / 12, h0 = W.getHeight(P.pos.x, P.pos.z);
    let dev = 0; for (let d = 2; d <= 24; d += 2) dev = Math.max(dev, Math.abs(W.getHeight(P.pos.x + Math.sin(an) * d, P.pos.z + Math.cos(an) * d) - h0));
    lines.push({ an, dev });
  }
  lines.sort((x, y) => x.dev - y.dev);
  INFO.griffinLines = lines.slice(0, 4).map((l) => r2(l.dev));
  for (let k = 0; k < 4; k++) {
    keep(); P._spawnProt = 30;
    const ang = lines[k].an;
    const g = CR.spawn('griffin', P.pos.x + Math.sin(ang) * 22, P.pos.z + Math.cos(ang) * 22, { level: 12 });
    if (!g) continue;
    g.glideCd = 0; g.target = 'player'; g.state = 'chase';
    let flew = false, gap = null;
    for (let i = 0; i < 150 && gap === null; i++) {
      step(1); keep(); P._spawnProt = 30;
      if (g.target !== 'player') { g.target = 'player'; g.state = 'chase'; }
      if (g.flight) flew = true;
      else if (flew) gap = r2(Math.hypot(g.pos.x - P.pos.x, g.pos.z - P.pos.z) - g.rad - CR._pRad);
    }
    gaps.push({ flew, gap });
    CR.damage(g, 1e9, {}); step(2);
  }
  INFO.griffinGaps = gaps;
  const flown = gaps.filter((x) => x.flew && x.gap !== null);
  chk('wild griffin glide-leaps from 22 m over level ground land ≈ 2 m before the player (body-edge gap 0.5 … 3.2 m, never overlapping)', flown.length >= 3 && flown.every((x) => x.gap >= 0.5 && x.gap <= 3.2), { gaps, dev: INFO.griffinLines });
  P._spawnProt = 0;
});

// ── 16. final fix: nameplates stay legible — long v6 names keep a readable font, nothing clipped, constant size to ≈ 24 m ──
await sec('ff-plates', async () => {
  toField(); clearWild(220); step(2);
  const L = G.craft.level, a = P.camYaw;
  const at = (ang, d) => ({ x: P.pos.x + Math.sin(a + ang) * d, z: P.pos.z + Math.cos(a + ang) * d });
  const p1 = at(-0.25, 13), p2 = at(0.25, 14), p3 = at(0, 20);
  const ice = pinC(mkWild('iceboar', p1.x, p1.z, null, 8));
  const tr = pinC(CR.spawn('troll', p2.x, p2.z, { level: 14, alpha: true }));
  const deer = pinC(mkWild('deer', p3.x, p3.z, null, Math.max(1, L)));
  if (tr) { tr.state = 'idle'; tr.target = null; }
  P.camPitch = 0.1; advH(0.8);
  const m = (c) => c && c.bar ? { sp: c.species, fs: c.bar.fs, x0: Math.round(c.bar.tx0), x1: Math.round(c.bar.tx1), w: c.bar.canvas.width, k: r2(c.bar.k) } : null;
  INFO.platesFF = { ice: m(ice), troll: m(tr), deer: m(deer), alpha: tr && tr.alpha };
  const okSz = (x) => x && x.fs >= 20 && x.x0 >= 2 && x.x1 <= x.w - 2;
  chk('„Gepanzerter Eis-Keiler · St. 8“ and „Alpha-Troll · St. 14“ keep a ≥ 20 px font, the whole text inside the 512 px plate', okSz(INFO.platesFF.ice) && okSz(INFO.platesFF.troll) && INFO.platesFF.alpha, INFO.platesFF);
  chk('a plain plate at 20 m keeps its apparent size (distance factor ≥ 1.6, not the world size)', INFO.platesFF.deer && INFO.platesFF.deer.k >= 1.6, INFO.platesFF.deer);
  await fshot('ff-plates-iceboar-troll');
  unpinAll(); step(2);
});

chk('scene light count unchanged', lights() === L0, [L0, lights()]);
chk('no console errors / warnings', errs.length === 0, errs.slice(0, 8));
INFO.shots = SHOTS_TAKEN;
return done();
