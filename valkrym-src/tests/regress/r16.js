// R16 — regression: nights are dangerous, firelight protects (review-fixes-creatures-boats.md)
adv(1);
G.debug.unlockAll();
const CR = G.creatures;
const wolves = () => CR.list.filter((c) => c.species === 'wolf' && c.alive && !c.tamed);
const nearestWolf = () => { let b = 1e9; for (const c of wolves()) b = Math.min(b, dist2(c.pos, P.pos)); return r1(b); };
const feed = () => { P.hunger = 100; P.thirst = 100; };
// open ground near the start, away from trees
{ const q = flatSpot(['meadow', 'beach'], { x: sp.x, z: sp.z - 30 }, 0, 80, 10, 8); G.debug.tp(q.x, q.z); step(3); }
// day control: nobody comes
G.debug.setTime(0.45); let t = 0;
while (t < 40) { tick(); t += 1 / 30; }
INFO.day = { nearestWolf: nearestWolf(), stalking: CR._packs.filter((p) => p.stalk).length };
ok('by day no pack stalks the player', INFO.day.stalking === 0 && INFO.day.nearestWolf > 40, INFO.day);
// the nearest pack must be within the hunt radius for the test
{ const packs = CR._packs.filter((p) => p.species === 'wolf'); packs.sort((a, b) => Math.hypot(a.hx - P.pos.x, a.hz - P.pos.z) - Math.hypot(b.hx - P.pos.x, b.hz - P.pos.z)); const p = packs[0]; const d = Math.hypot(p.hx - P.pos.x, p.hz - P.pos.z); INFO.packD = Math.round(d);
  if (d > 400) { const q = flatSpot(['forest', 'meadow'], { x: sp.x, z: sp.z - 150 }, 0, 40, 4, 4) || { x: sp.x, z: sp.z - 150 }; p.hx = q.x; p.hz = q.z; for (const m of p.members) { m.pos.x = q.x + m.ox; m.pos.z = q.z + m.oz; m.pos.y = W.getHeight(m.pos.x, m.pos.z); } INFO.moved = Math.round(Math.hypot(q.x - P.pos.x, q.z - P.pos.z)); } }
// ── night, burning torch in the fist
G.debug.give('torch', 1); hotbarSelect('torch');
G.debug.setTime(0.93); adv(1);
INFO.night = { nf: r1(W.nightFactor()), torchI: r1(P.torchLight.intensity) };
let firstTarget = -1, minD = 99, bites = 0, last = P.hp, arrived = -1;
t = 0;
while (t < 240) { tick(); t += 1 / 30; if (W.nightFactor() < 0.8) G.debug.setTime(0.93); feed();
  let d = 1e9; for (const c of wolves()) { const dd = dist2(c.pos, P.pos); if (dd < d) d = dd; if (c.target === 'player' && firstTarget < 0) firstTarget = t; }
  if (d < minD) minD = d; if (d < 40 && arrived < 0) arrived = t;
  if (P.hp < last - 5) bites++; last = P.hp; if (P.hp < 60) { P.hp = 100; last = 100; }
  if (arrived > 0 && t > arrived + 45) break; }
INFO.torch = { arrivedAt: r1(arrived), firstTargetAt: r1(firstTarget), minDist: r1(minD), bites, states: wolves().filter((c) => dist2(c.pos, P.pos) < 60).map(cstate) };
ok('at night a wolf pack comes for the player (within 40 m in < 200 s)', arrived > 0 && arrived < 200, INFO.torch);
ok('a burning torch keeps the wolves off: 0 bites in 45 s, they stay > 6 m away', bites === 0 && minD > 6, INFO.torch);
{ const ws = wolves().sort((a, b) => dist2(a.pos, P.pos) - dist2(b.pos, P.pos)); if (ws[0]) { P.camYaw = Math.atan2(ws[0].pos.x - P.pos.x, ws[0].pos.z - P.pos.z); P.camPitch = 0.15; step(3); } }
await shot('r16-night-torch-wolves');
INFO.notes = NOTES.filter((n) => /W[öo]lf/.test(n.t)).map((n) => n.t);
ok('the player is warned about the wolves', INFO.notes.some((n) => /Wölfe/.test(n)), INFO.notes);
// ── torch away: now they attack
G.debug.give('stone_axe', 1); hotbarSelect('stone_axe'); step(3);
INFO.torchOff = { held: P.heldItem() && P.heldItem().id, torchI: r1(P.torchLight.intensity) };
bites = 0; last = P.hp; let firstBite = -1; t = 0;
while (t < 40) { tick(); t += 1 / 30; if (W.nightFactor() < 0.8) G.debug.setTime(0.93); if (P.hp < last - 5) { bites++; if (firstBite < 0) firstBite = t; } P.hp = 100; last = 100; feed(); }
INFO.dark = { bites, firstBiteAt: r1(firstBite) };
ok('without light the pack attacks within 20 s', bites > 0 && firstBite < 20, INFO.dark);
// ── lit campfire 3 m away, no torch: safe again
const f = B._addPiece('campfire', P.pos.x + 3, W.getHeight(P.pos.x + 3, P.pos.z), P.pos.z, 0, null); f.lit = true; G.events.emit('structuresChanged'); step(3);
INFO.fire = { lit: f.lit, warm: B.isWarmAt(P.pos) };
bites = 0; last = P.hp; t = 0; minD = 99;
while (t < 40) { tick(); t += 1 / 30; if (W.nightFactor() < 0.8) G.debug.setTime(0.93); if (t > 10 && P.hp < last - 5) bites++; P.hp = 100; last = 100; feed(); if (t > 10) for (const c of wolves()) minD = Math.min(minD, dist2(c.pos, P.pos)); f.lit = true; }
INFO.atFire = { bitesAfter10s: bites, minDistAfter10s: r1(minD) };
ok('at a lit campfire the wolves break off (0 bites after 10 s)', B.isWarmAt(P.pos) && bites === 0, INFO.atFire);
await shot('r16-night-campfire');
// ── dawn: the pack goes home
G.debug.setTime(0.3); for (let i = 0; i < 40; i++) { adv(1); P.hp = 100; feed(); }
INFO.dawn = { nf: r1(W.nightFactor()), stalking: CR._packs.filter((p) => p.stalk).length, nearestWolf: nearestWolf() };
ok('at dawn the pack leaves', INFO.dawn.stalking === 0 && INFO.dawn.nearestWolf > 25, INFO.dawn);
return done({ dead: P.dead });
