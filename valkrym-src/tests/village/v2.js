// v2. Kattegat-Außenposten – walking routes, collision, pier, safe zone, building ban, arrows vs. palisade, loot + hunt quest,
// treasure chest, alpha beast, save / load round trip of wallet, buffs, quests, chests and the rumour.
adv(1);
const W = G.world, V = W.village, C = G.craft, B = G.building, CR = G.creatures;
W.chestGuards = false;                             // v5 (§22.13): no rune guards rise at the chests opened here
const label = () => (P.interactTarget && P.interactTarget.label) || '';
const pier = Array.isArray(V.pier) ? V.pier[0] : V.pier;
const toward = (x, z) => { const a = Math.atan2(x - P.pos.x, z - P.pos.z); P.camYaw = a; P.yaw = a; };
// walk with W towards (x, z); returns { ok, t, d, stuckAt }
const walkTo = (x, z, secs = 20, reach = 1.2) => {
  let t = 0, lastD = 1e9, still = 0;
  G.input.press('KeyW');
  while (t < secs) {
    toward(x, z); adv(0.2); t += 0.2;
    if (!P.dead) { P.hunger = 100; P.thirst = 100; P.stamina = P.attr.maxStamina; }
    const d = Math.hypot(P.pos.x - x, P.pos.z - z);
    if (d < reach) { G.input.release('KeyW'); step(2); return { ok: true, t: +t.toFixed(1) }; }
    still = d > lastD - 0.05 ? still + 0.2 : 0; lastD = d;
    if (still > 2.5) break;
  }
  G.input.release('KeyW'); step(2);
  return { ok: false, t: +t.toFixed(1), d: +lastD.toFixed(2), at: [+P.pos.x.toFixed(1), +P.pos.z.toFixed(1)] };
};
G.debug.setTime(0.45);

// ── terrain / zone basics ─────────────────────────────────────────────────────────────────────────────────────
ok('village sits on dry land in the south-west', !W.isWater(V.x, V.z) && V.x < -40 && V.z > 300, { x: V.x, z: V.z });
ok('square is meadow and walkable', W.getBiome(V.x + 6, V.z + 6) === 'meadow' && W.getSlope(V.x + 6, V.z + 6) < 0.2);
ok('inSafeZone: village + pier yes, island centre no', W.inSafeZone(V.x, V.z) && W.inSafeZone((pier.x0 + pier.x1) / 2, pier.z1 - 2) && !W.inSafeZone(0, 0) && !W.inSafeZone(V.x + V.safeRadius + 40, V.z - 60));
ok('village fires registered (≤ 10, finite)', Array.isArray(V.fires) && V.fires.length > 0 && V.fires.length <= 10 && V.fires.every((f) => isFinite(f.x + f.y + f.z)));
ok('fire light / warmth in the village', B.nearestFireDistance(P.pos.clone().set(V.fires[0].x, V.fires[0].y, V.fires[0].z)) < 3);
ok('treasure chest beside every runestone', W.treasures.length === W.runestones.length && W.treasures.every((t) => !t.opened));

// ── route: land gate → quest stone → harbour → captain ───────────────────────────────────────────────────────
const g0 = V.gates[0], g1 = V.gates[1] || V.gates[0];
const out = { x: V.x + (g0.x - V.x) * 1.5, z: V.z + (g0.z - V.z) * 1.5 };
G.debug.tp(out.x, out.z); step(4); clearWild(200);
const r1 = walkTo(g0.x, g0.z, 25); ok('walk from outside through the land gate', r1.ok, r1);
const r2 = walkTo(V.questStone.x + 2.5, V.questStone.z, 25, 1.5); ok('walk on to the quest stone', r2.ok, r2);
const r3 = walkTo(g1.x, g1.z, 30, 1.5); ok('walk to the harbour gate', r3.ok, r3);
const pz0 = pier.z0 + 1, px = (pier.x0 + pier.x1) / 2;
const r4 = walkTo(px, pz0 + 2, 30, 1.2); ok('walk down to the pier', r4.ok, r4);
const cap = V.npcs.find((n) => n.id === 'captain');
const r5 = walkTo(cap.x + Math.sin(cap.yaw) * 1.8, cap.z + Math.cos(cap.yaw) * 1.8, 40, 1.0); ok('walk along the pier to the captain', r5.ok, r5);
ok('on the deck, not swimming, deck height stable', !P.swimming && Math.abs(P.pos.y - pier.deck) < 0.35, { y: P.pos.y, deck: pier.deck });
ok('captain prompt at the pier head', /Kapitän/.test(label()), label());
await shot('v2-pierhead');

// ── collision: palisade, NPC ──────────────────────────────────────────────────────────────────────────────────
{ // a spot on the ring as far from all gates as possible
  let best = 0, ba = 0; for (let a = 0; a < 6.283; a += 0.05) { const x = V.x + Math.sin(a) * V.radius, z = V.z + Math.cos(a) * V.radius; if (W.isWater(x, z)) continue; const m = Math.min(...V.gates.map((g) => Math.hypot(g.x - x, g.z - z))); if (m > best) { best = m; ba = a; } }
  const ox = V.x + Math.sin(ba) * (V.radius + 4), oz = V.z + Math.cos(ba) * (V.radius + 4);
  G.debug.tp(ox, oz); step(4);
  walkTo(V.x, V.z, 5, 0.5);
  const d = Math.hypot(P.pos.x - V.x, P.pos.z - V.z);
  ok('palisade blocks the player', d > V.radius - 1.2, { d: +d.toFixed(2), r: V.radius });
}
{ const sm = V.npcs.find((n) => n.id === 'smith'); G.debug.village('smith'); step(3);
  walkTo(sm.x, sm.z, 3, 0.1);
  ok('NPCs are solid', Math.hypot(P.pos.x - sm.x, P.pos.z - sm.z) > 0.6, Math.hypot(P.pos.x - sm.x, P.pos.z - sm.z)); }
{ const inn = V.npcs.find((n) => n.id === 'inn'); G.debug.village('inn'); step(3);
  ok('innkeeper reachable inside the tavern', /Tavernenwirt/.test(label()), label());
  await shot('v2-tavern-inside'); }

// ── raycastStatic (camera / arrows) ───────────────────────────────────────────────────────────────────────────
{ let best = 0, ba = 0; for (let a = 0; a < 6.283; a += 0.05) { const x = V.x + Math.sin(a) * V.radius, z = V.z + Math.cos(a) * V.radius; if (W.isWater(x, z)) continue; const m = Math.min(...V.gates.map((g) => Math.hypot(g.x - x, g.z - z))); if (m > best) { best = m; ba = a; } }
  const ox = V.x + Math.sin(ba) * (V.radius + 8), oz = V.z + Math.cos(ba) * (V.radius + 8), oy = W.getHeight(ox, oz) + 1.5;
  const dx = -Math.sin(ba), dz = -Math.cos(ba);
  const hit = W.raycastStatic(ox, oy, oz, dx, 0, dz, 40);
  ok('raycastStatic hits the palisade', isFinite(hit) && hit > 5 && hit < 12, hit);
  ok('raycastStatic misses in the open', W.raycastStatic(0, 30, 0, 1, 0, 0, 50) === Infinity); }

// ── safe zone: no building, no wildlife ───────────────────────────────────────────────────────────────────────
G.debug.village('square'); step(3);
G.debug.unlockAll(); G.debug.give('wood', 50); G.debug.give('stone', 50);
key('KeyB'); B.select('campfire'); P.camPitch = 0.6; step(4);
const placed0 = B.pieces.length; click(2); step(2);
ok('building is refused inside the village', B.pieces.length === placed0 && B.tryPlace() === false, { pieces: [placed0, B.pieces.length] });
ok('ghost explains the ban', /Dorf/.test((document.getElementById('bb-reason') || {}).textContent || '') || /Dorf/.test(B.reason || B._reason || ''), (document.getElementById('bb-reason') || {}).textContent);
key('KeyB'); step(2);
{ const wolf = CR.spawn('wolf', V.x + V.safeRadius + 6, V.z, {});
  const hp0 = P.hp; for (let i = 0; i < 20; i++) { adv(1); P.hunger = 100; P.thirst = 100; }
  const inside = CR.list.filter((c) => !c.tamed && c.alive && W.inSafeZone(c.pos.x, c.pos.z));
  ok('no wild animal inside the safe zone after 20 s', inside.length === 0, inside.map((c) => [c.species, Math.round(c.pos.x), Math.round(c.pos.z)]));
  ok('player in the village is not attacked', P.hp >= hp0 - 0.01, [hp0, P.hp]);
  ok('wolf outside the zone survives (not deleted)', wolf.alive !== false); }

// ── loot + hunt quest counting through a real player kill ─────────────────────────────────────────────────────
{ const s0 = C.silver; G.debug.tp(V.x + 140, V.z - 120); step(3); clearWild(60);
  const hq = C.quests[0], have0 = C.questProgress(hq).have;
  const SPECIES = ['deer', 'boar', 'wolf', 'horse', 'bear', 'mammoth'];
  const w = CR.spawn(SPECIES.includes(hq.target) ? hq.target : 'wolf', P.pos.x + 4, P.pos.z, {});
  const r = CR.damage(w, 1e9, { source: 'player' }); step(2);
  ok('kill gives Hacksilber (or the species pays none)', C.silver > s0 || !(w.def.drops || []).some((d) => d.id === 'hacksilver'), { sp: w.species, gain: C.silver - s0 });
  ok('kill counts for the hunt order', w.species !== hq.target || C.questProgress(C.quests[0]).have === have0 + 1, { target: hq.target, have: [have0, C.questProgress(C.quests[0]).have] });
  const pays = (w.def.drops || []).some((d) => d.id === 'hacksilver');
  const line = NOTES.filter((n) => n.k === 'item').slice(-1)[0];
  ok('loot is one aggregated line (with the silver when the species pays any)', !!line && (!pays || /Hacksilber/.test(line.t) || C.silver === s0) && (!pays || /Rohes Fleisch|Fell|Leder/.test(line.t)), { sp: w.species, line: line && line.t }); }
{ const a = G.debug.alpha('wolf', 6, 0); step(2);
  ok('alpha wolf: stronger, bigger, named', a.alpha === true && a.maxHp > a.def.hp * 1.8 && /^Alpha-/.test(a.displayName()), { hp: a.maxHp, name: a.displayName() });
  const r = CR.damage(a, 1, { source: 'player', torpor: 5000 });
  ok('alpha is immune to torpor', a.state !== 'unconscious' && !(r && r.knockedOut));
  const s0 = C.silver; CR.damage(a, 1e9, { source: 'player' }); step(2);
  ok('alpha pays a big bounty', C.silver - s0 >= 60, C.silver - s0); }

// ── treasure chest ────────────────────────────────────────────────────────────────────────────────────────────
{ const t = W.treasures[0], rs = W.runestones.find((r) => r.id === t.id) || W.runestones[0];
  rs.read = true;                                  // the rune is checked by scenario 7; here only the chest
  const ax = t.pos.x + (t.pos.x - rs.pos.x) * 0.55, az = t.pos.z + (t.pos.z - rs.pos.z) * 0.55;
  G.debug.tp(ax, az); step(3); toward(t.pos.x, t.pos.z); step(3);
  ok('chest prompt', label() === '[E] Schatztruhe öffnen', label());
  const s0 = C.silver; await shot('v2-chest'); key('KeyE'); step(10);
  ok('chest opens: silver + opened flag', t.opened && C.silver - s0 >= 25, C.silver - s0);
  ok('opened chest offers nothing more', label() !== '[E] Schatztruhe öffnen', label());
  rs.read = false; }
{ // unread rune next to a closed chest: the rune wins at the stone
  const t = W.treasures[1], rs = W.runestones.find((r) => r.id === t.id);
  if (rs) { G.debug.tp(rs.pos.x + 1.6, rs.pos.z); step(4); ok('standing at the stone reads runes, not the chest', label() === '[E] Runen lesen', label()); } }

// ── save / load round trip ────────────────────────────────────────────────────────────────────────────────────
G.debug.buff('berserker', 200); G.debug.silver(1234);
G.debug.village('stone'); step(3);
const rumor = C.buyRumor ? C.buyRumor() : null; step(2);
const snap = () => ({ silver: C.silver, berserker: Math.round(C.buffLeft('berserker')), quests: C.quests.map((q) => q.uid + ':' + q.target + ':' + C.questProgress(q).have + '/' + q.need).join('|'),
  chests: W.treasures.filter((t) => t.opened).map((t) => t.id).join(','), rumor: !!(CR.rumorTarget && CR.rumorTarget()), alphas: CR.list.filter((c) => c.alpha && c.alive !== false).length });
const before = snap();
ok('save', G.save.save() === true);
C.addSilver(999); G.debug.buff('skald', 100); W.treasures.forEach((t) => (t.opened = true));
ok('load', G.save.load() === true); step(3);
const after = snap();
ok('wallet, buffs, quests, chests, rumour and alphas survive save / load', before.silver === after.silver && Math.abs(before.berserker - after.berserker) <= 2 && before.quests === after.quests && before.chests === after.chests && before.rumor === after.rumor && before.alphas === after.alphas && C.buffLeft('skald') === 0, { before, after });
const raw = JSON.parse(localStorage.getItem('valkrym_save_v1'));
ok('save stays version 1 with the new data inside existing sections', raw.v === 1 && raw.craft && typeof raw.craft.silver === 'number' && raw.world && Array.isArray(raw.world.treasures));
C.deserialize({}); ok('craft.deserialize({}) resets to a fresh purse and 3 orders', C.silver === 0 && C.quests.length === 3 && C.buffLeft('berserker') === 0);
await frames(2);
return done({ before, after });
