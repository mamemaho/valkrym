const G = window.VALKRYM;
const SHOTS = '/tmp/claude-0/s/548365307053/scratchpad/integ/shots/';
const A = [];
const INFO = {};
const ok = (name, cond, info) => { A.push({ name, ok: !!cond, info: info === undefined ? undefined : info }); return !!cond; };
const adv = (s, dt) => G.debug.advance(s, dt);
const step = (n = 1) => { for (let i = 0; i < n; i++) G.loop.step(1 / 30); };
const tap = (code) => { G.input.press(code); step(1); G.input.release(code); step(1); };            // programmatic edge through InputManager
const hold = (codes, secs) => { codes.forEach((c) => G.input.press(c)); adv(secs); codes.forEach((c) => G.input.release(c)); step(1); };
const KEYNAMES = { Escape: 'Escape', Tab: 'Tab', Space: ' ' };
const keyEv = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, key: KEYNAMES[code] || code.replace(/^Key|^Digit/, '').toLowerCase(), bubbles: true, cancelable: true }));
const key = (code) => { keyEv('keydown', code); step(1); keyEv('keyup', code); step(1); };              // real DOM key path
const keyDown = (code) => keyEv('keydown', code);
const keyUp = (code) => keyEv('keyup', code);
const canvas = () => document.querySelector('#game canvas');
const mouseEv = (type, button) => canvas().dispatchEvent(new MouseEvent(type, { button, bubbles: true, cancelable: true, clientX: 640, clientY: 360 }));
const click = (button = 0) => { mouseEv('mousedown', button); step(1); mouseEv('mouseup', button); step(1); };
const raf = () => new Promise((r) => requestAnimationFrame(() => r()));
const frames = async (n = 2) => { for (let i = 0; i < n; i++) await raf(); };
const SHOT_T = {};
const shot = async (name) => { const t0 = performance.now(); await frames(3); const t1 = performance.now(); let res = 'ok'; try { await window.__shot(SHOTS + name + '.png'); } catch (e) { try { await window.__shot(SHOTS + name + '.png'); res = 'retry'; } catch (e2) { res = 'FAIL ' + String(e2.message).slice(0, 60); } } if (res !== 'ok') { SHOT_T[name] = [Math.round(t1 - t0), Math.round(performance.now() - t1), res]; INFO.shots = SHOT_T; } };
const P = G.player;
// v5 (§22.13/§22.20): runestone chests raise rune guards when the player comes within 30 m. The v1–v4 scenarios teleport next to
// chests without expecting them (e.g. the s2 tundra spot), so they run with guards off; scenarios about guards set it back to true.
if (G.world) G.world.chestGuards = false;
const face = (x, z, pitch) => { const a = Math.atan2(x - P.pos.x, z - P.pos.z); P.camYaw = a; P.yaw = a; if (pitch !== undefined) P.camPitch = pitch; step(2); };
const dist2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const NOTES = [];
{ const orig = G.ui.notify.bind(G.ui); G.ui.notify = (t, k) => { NOTES.push({ t: String(t), k: k || 'info' }); return orig(t, k); }; }
const EVENTS = {};
for (const n of ['levelUp', 'skillUp', 'engramUnlocked', 'tamed', 'structuresChanged', 'creaturesChanged', 'mountChanged', 'buildModeChanged', 'playerDied', 'playerRespawned', 'loaded'])
  G.events.on(n, () => { EVENTS[n] = (EVENTS[n] || 0) + 1; });
const noted = (re) => NOTES.some((n) => re.test(n.t));
const fin = (v) => typeof v === 'number' && isFinite(v);
const nearestNode = (type, pred) => { let b = null, bd = 1e9; for (const n of G.world.nodes) { if (n.type !== type || !n.alive) continue; if (pred && !pred(n)) continue; const d = dist2(n.pos, P.pos); if (d < bd) { bd = d; b = n; } } return b; };
// stand `gap` metres from a node's surface on the side given by angle `ang` (default: south side), facing it
const standAt = (n, gap = 0.6, ang = 0) => { const r = (n.radius || 0.3) + gap + 0.4; G.debug.tp(n.pos.x + Math.sin(ang) * r, n.pos.z + Math.cos(ang) * r); step(2); face(n.pos.x, n.pos.z); };
// Clear the stage: wild predators nearby are removed (anonymous kill: no loot / XP), other wild animals are moved to a far valid spot.
const clearWild = (r = 80) => { for (const c of G.creatures.list.slice()) { if (c.tamed || c.state === 'unconscious' || c.alive === false || dist2(c.pos, P.pos) >= r) continue; if (c.def.temperament === 'aggressive') { G.creatures.damage(c, 1e9, {}); continue; } for (let i = 0; i < 30; i++) { const q = G.world.randomPointInBiome(c.def.biomes); if (q && Math.hypot(q.x - P.pos.x, q.z - P.pos.z) > r + 60) { c.pos.x = q.x; c.pos.z = q.z; c.pos.y = G.world.getHeight(q.x, q.z); c.target = null; if (c.state === 'chase' || c.state === 'attack') c.state = 'idle'; break; } } } };
// advance while keeping the test player alive and fed (long waits must not end in a death screen)
const wait = (secs) => { for (let i = 0; i < secs; i++) { adv(1); if (!P.dead) { P.hp = P.attr.maxHp; P.hunger = 100; P.thirst = 100; } } };
const done = (extra) => { const failed = A.filter((a) => !a.ok); return Object.assign({ pass: failed.length === 0, total: A.length, failed, loopErrors: (G.loop.errors || []).map((e) => e.system + ': ' + e.message), menuOpen: G.state.menuOpen, paused: G.state.paused }, { info: INFO }, extra || {}); };
// Turn the camera until the build/aim ray meets the ground / a deck at (x, z) (must be within ~9 m of the player).
// The aim surface is discontinuous at deck edges, so: yaw correction + pitch scan, repeated.
const aimAt = (x, z) => {
  const B = G.building;
  const errNow = () => { const a = B._computeAim(); return Math.hypot(a.x - x, a.z - z); };
  const yawFix = () => { const a = B._computeAim(); const wantA = Math.atan2(x - P.pos.x, z - P.pos.z), gotA = Math.atan2(a.x - P.pos.x, a.z - P.pos.z); let dA = wantA - gotA; while (dA > Math.PI) dA -= 2 * Math.PI; while (dA < -Math.PI) dA += 2 * Math.PI; P.camYaw += dA; step(1); };
  const scan = (lo, hi, st) => { let bp = P.camPitch, be = 1e9; for (let p = lo; p <= hi; p += st) { P.camPitch = p; step(1); const e = errNow(); if (e < be) { be = e; bp = p; } } P.camPitch = bp; step(1); return be; };
  P.camYaw = Math.atan2(x - P.pos.x, z - P.pos.z); P.camPitch = 0.4; step(2);
  let err = scan(-0.3, 1.25, 0.05);
  for (let r = 0; r < 4 && err > 0.03; r++) { yawFix(); err = scan(Math.max(-0.6, P.camPitch - 0.06), Math.min(1.25, P.camPitch + 0.06), 0.004); yawFix(); err = errNow(); }
  if (err > 0.25) (INFO.aimFail = INFO.aimFail || []).push({ x: +(x - P.pos.x).toFixed(2), z: +(z - P.pos.z).toFixed(2), err: +err.toFixed(2) });
  return err;
};
const hotbarSelect = (id) => { const i = G.inv.firstIndexOf(id); if (i < 0) return false; if (i > 7) { let f = -1; for (let k = 0; k < 8; k++) if (!G.inv.slots[k]) { f = k; break; } if (f < 0) f = 7; G.inv.move(i, f); return hotbarSelect(id); } key('Digit' + (i + 1)); return P.hotbarIndex === i; };
// Place a piece through build mode (B key, select, camera aim, RMB click). Returns the new piece (or null) and leaves build mode.
const place = (id, x, z, keepMode) => {
  const B = G.building;
  if (!B.active) key('KeyB');
  B.select(id);
  const err = aimAt(x, z); step(2);
  const n0 = B.pieces.length;
  click(2);
  const p = B.pieces.length > n0 ? B.pieces[B.pieces.length - 1] : null;
  if (!p) INFO['placeFail_' + id] = { reason: B._pl && B._pl.reason, err, active: B.active };
  if (!keepMode && B.active) key('KeyB');
  return p;
};
const respawnClick = async () => { await new Promise((r) => setTimeout(r, 1700)); await frames(2); const b = document.getElementById('death-respawn'); b.click(); step(2); };
// Turn the camera until the crosshair ray passes through the 3D point (x, y, z).
const aim3 = (x, y, z) => {
  const o = new P.pos.constructor(), d = new P.pos.constructor();
  P.camYaw = Math.atan2(x - P.pos.x, z - P.pos.z); P.yaw = P.camYaw; step(2);
  let e = 9;
  for (let i = 0; i < 40; i++) {
    P.getAimOrigin(o); P.getAimDir(d);
    const tx = x - o.x, ty = y - o.y, tz = z - o.z, tl = Math.hypot(tx, ty, tz);
    const wantYaw = Math.atan2(tx, tz), gotYaw = Math.atan2(d.x, d.z);
    const wantEl = Math.asin(ty / tl), gotEl = Math.asin(d.y);
    let dy = wantYaw - gotYaw; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI;
    e = Math.hypot(dy, wantEl - gotEl);
    if (e < 0.003) break;
    P.camYaw += dy; P.camPitch = Math.max(-0.65, Math.min(1.25, P.camPitch - (wantEl - gotEl)));
    step(1);
  }
  return e;
};
// Melee a (possibly fleeing) creature: step into its path, face it, real LMB click, repeat until dead / n swings.
const meleeKill = (c, maxSwings = 14) => {
  let n = 0;
  while (c.alive !== false && c.state !== 'dead' && n < maxSwings) {
    G.debug.heal();
    const sp = c.speed > 0 ? c.speed : 0;
    const lx = c.pos.x + Math.sin(c.yaw) * (sp * 0.22 + 1.2), lz = c.pos.z + Math.cos(c.yaw) * (sp * 0.22 + 1.2);
    G.debug.tp(lx, lz); face(c.pos.x, c.pos.z);
    click(0); adv(0.75); n++;
  }
  return n;
};
// Knock a wild creature out with real tranq-club swings (leading a fleeing animal). Returns the number of swings.
const clubKO = (c, max = 40) => { hotbarSelect('tranq_club'); let n = 0; while (c.state !== 'unconscious' && c.alive !== false && n < max) { const hp = c.hp; meleeKill(c, 1); n++; if (c.hp < c.maxHp * 0.35) c.hp = c.maxHp * 0.6; } return n; };
// Knock out with real tranq arrows (bow in hand, ammo toggled with Q).
const arrowKO = (c, max = 30) => { hotbarSelect('bow'); if (P.ammoType !== 'tranq_arrow') key('KeyQ'); let n = 0; while (c.state !== 'unconscious' && c.alive !== false && n < max) { G.debug.heal(); const a = c.yaw + Math.PI; G.debug.tp(c.pos.x + Math.sin(a) * (7 + c.def.radius), c.pos.z + Math.cos(a) * (7 + c.def.radius)); step(1); aim3(c.pos.x + Math.sin(c.yaw) * c.speed * 0.25, c.pos.y + c.def.height * 0.55, c.pos.z + Math.cos(c.yaw) * c.speed * 0.25); click(0); adv(1.2); n++; } return n; };
const openTameMenuViaE = (c) => { const a = c.yaw + Math.PI / 2; G.debug.tp(c.pos.x + Math.sin(a) * (c.def.radius + 1.0), c.pos.z + Math.cos(a) * (c.def.radius + 1.0)); P.camYaw = Math.atan2(c.pos.x - P.pos.x, c.pos.z - P.pos.z); step(4); const lbl = P.interactTarget && P.interactTarget.label; key('KeyE'); return lbl; };
const domClick = (sel) => { const el = document.querySelector(sel); if (!el) return false; el.click(); step(2); return true; };
// v2: the Kattegat village plateau is perfectly flat but a no-build / no-wildlife safe zone: test spots keep 25 m away from it.
const VILLAGE_NEAR = (x, z) => { const W = G.world, v = W && W.village; if (!v) return false; if (W.inSafeZone && (W.inSafeZone(x, z) || W.inSafeZone(x + 25, z) || W.inSafeZone(x - 25, z) || W.inSafeZone(x, z + 25) || W.inSafeZone(x, z - 25))) return true; return Math.hypot(x - v.x, z - v.z) < (v.safeRadius || 50) + 25; };
// v2: with the village in place the test spots also keep pick-up plants / stones out of the working area (they would win
// the [E] prompt next to a placed station): first the full radius, then a smaller one, then none.
const FLAT_FREE = { r: 0 };
const flatSpot = (biomes, near, rMin = 0, rMax = 120, clear = 7, span = 6) => {
  if (!G.world.village) { FLAT_FREE.r = -1; return flatSpot0(biomes, near, rMin, rMax, clear, span); }
  for (const r of [clear + 6, clear, Math.min(clear, 9), -1]) { FLAT_FREE.r = r; const s = flatSpot0(biomes, near, rMin, rMax, clear, span); if (s) return s; }
  return null;
};
const flatSpot0 = (biomes, near, rMin = 0, rMax = 120, clear = 7, span = 6) => { let best = null, bs = 1e9; for (let r = rMin; r <= rMax; r += 6) for (let a = 0; a < 6.28; a += 0.4) { const x = near.x + Math.sin(a) * r, z = near.z + Math.cos(a) * r; if (!biomes.includes(G.world.getBiome(x, z)) || G.world.getHeight(x, z) < 1.2) continue; if (VILLAGE_NEAR(x, z)) continue; if (FLAT_FREE.r > 0 && G.world.nodesNear(x, z, FLAT_FREE.r).some((n) => !n.solid)) continue; if (G.world.nodesNear(x, z, clear).some((n) => n.solid)) continue; let mn = 1e9, mx = -1e9; for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k++) { const h = G.world.getHeight(x + i * span, z + k * span); mn = Math.min(mn, h); mx = Math.max(mx, h); } const sc = (mx - mn) + r * 0.004; if (mn > 0.8 && sc < bs) { bs = sc; best = { x, z, range: mx - mn }; } } return best; };
