// v3. Kattegat – review fixes: treasure chest with a full bag, rumour text after loading, v1 bases / boats inside the village.
adv(1);
const W = G.world, V = W.village, C = G.craft, B = G.building, CR = G.creatures;
W.chestGuards = false;                             // v5 (§22.13): no rune guards rise at the chests opened here
const label = () => (P.interactTarget && P.interactTarget.label) || '';
G.debug.setTime(0.45);

// ── treasure chest with a full bag stays closed, nothing is lost ─────────────────────────────────────────────
{ const t = W.treasures[2] || W.treasures[0], rs = W.runestones.find((r) => r.id === t.id); if (rs) rs.read = true;
  const saved = G.inv.serialize();
  for (let i = 0; i < G.inv.slots.length; i++) G.inv.slots[i] = { id: 'spear', count: 1 };
  G.events.emit('invChanged', G.inv);
  const s0 = C.silver, n0 = NOTES.length;
  // (loot is random: a roll with only Hacksilber would legitimately open with a full bag → force item drops for this check)
  const rnd = Math.random; Math.random = () => 0.01;
  let r1; try { r1 = W._openTreasure(t); } finally { Math.random = rnd; }
  ok('full bag: chest refuses to open, nothing handed out', r1 === false && !t.opened && C.silver === s0 && NOTES.slice(n0).some((n) => /schaffe erst Platz/.test(n.t)), NOTES.slice(n0).map((n) => n.t));
  G.inv.deserialize(saved);
  const r2 = W._openTreasure(t);
  ok('with room: chest opens and pays', r2 === true && t.opened && C.silver > s0, C.silver - s0);
}

// ── rumour text survives save / load ──────────────────────────────────────────────────────────────────────────
{ G.debug.silver(500); const r = C.buyRumor(); step(2);
  ok('rumour bought', r && r.ok && !!CR.rumorTarget(), r);
  G.save.save(); G.save.load(); step(3);
  ok('after loading the trail is still there and the innkeeper still knows the rumour', !!CR.rumorTarget() && /Alpha|Bestie/.test(C.lastRumor || ''), C.lastRumor); }

// ── a v1 base and a karve inside the new village are not restored into the houses ────────────────────────────
{ const sw = G.save.save(); const raw = JSON.parse(localStorage.getItem('valkrym_save_v1'));
  const gx = V.npcs.find((n) => n.id === 'smith');
  raw.building = { v: 1, uid: 50, pieces: [
    { u: 40, id: 'foundation', x: V.x, y: 2.9, z: V.z + 3, r: 0, hp: 500 },
    { u: 41, id: 'campfire', x: gx.x, y: 2.8, z: gx.z, r: 0, hp: 100, lit: true },
    { u: 42, id: 'chest', x: V.x + 6, y: 2.8, z: V.z - 6, r: 0, hp: 200, inv: [{ id: 'iron_ingot', count: 7 }, null, { id: 'wolf_pelt', count: 3 }] },
    { u: 43, id: 'campfire', x: V.x + 140, y: W.getHeight(V.x + 140, V.z - 120), z: V.z - 120, r: 0, hp: 100, lit: true } ] };
  const pier = Array.isArray(V.pier) ? V.pier[0] : V.pier;
  raw.boats = { next: 9, list: [{ id: 7, x: (pier.x0 + pier.x1) / 2 + 4, z: pier.z0 + 20, yaw: 0 }] };
  localStorage.setItem('valkrym_save_v1', JSON.stringify(raw));
  const ingot0 = G.inv.count('iron_ingot'), wood0 = G.inv.count('wood'), n0 = NOTES.length;
  ok('load of the edited save', G.save.load() === true); step(3);
  const inside = B.pieces.filter((p) => W.inSafeZone(p.pos.x, p.pos.z));
  ok('no piece restored inside the village', inside.length === 0, inside.map((p) => p.id));
  ok('piece outside the village kept', B.pieces.some((p) => p.uid === 43));
  const chestOut = B.pieces.filter((p) => p.id === 'chest' && p.uid !== 42);
  const ingotAll = G.inv.count('iron_ingot') + chestOut.reduce((a, p) => a + p.inv.count('iron_ingot'), 0);
  ok('chest contents and building cost refunded', ingotAll >= 7 && G.inv.count('wood') + chestOut.reduce((a, p) => a + p.inv.count('wood'), 0) > 0, { ingotAll, wood: G.inv.count('wood') - wood0 });
  ok('one explanatory notification', NOTES.slice(n0).some((n) => /Kattegat-Außenpostens/.test(n.t)), NOTES.slice(n0).map((n) => n.t));
  const bt = G.boats.list[0];
  ok('karve moved out of the village harbour onto water', !!bt && !W.inSafeZone(bt.pos.x, bt.pos.z) && W.isWater(bt.pos.x, bt.pos.z), bt && [Math.round(bt.pos.x), Math.round(bt.pos.z)]); }
await frames(2);
return done();
