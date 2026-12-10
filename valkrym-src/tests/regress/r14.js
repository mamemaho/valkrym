// R14 — regression: world fixes (review-fixes-world-audio-models.md #1, #3, #5/#7, #6)
adv(1); clearWild(200); G.debug.unlockAll();
const R = {};
const keep = () => { if (!P.dead) { P.hp = P.attr.maxHp; P.hunger = 100; } };
const noon = () => { if (W.time > 0.6 || W.time < 0.3) G.debug.setTime(0.42); };
G.debug.setTime(0.45); keep();
const lbl = () => { step(4); return P.interactTarget ? P.interactTarget.label : null; };
// ── #1: an empty waterskin no longer hijacks E next to the karve
{
  let z = sp.z; while (W.getHeight(sp.x - 25, z) > -0.6) z += 0.25;
  const boat = G.boats.spawn(sp.x - 25, z + 2.5, 0); step(3);
  G.debug.tp(boat.pos.x + 2.3, boat.pos.z); step(4);
  G.debug.give('waterskin_empty', 1); step(3);
  R.boat = { d: +dist2(boat.pos, P.pos).toFixed(2), label: lbl() };
  key('KeyE'); step(3); R.boat.inBoat = P.boat === boat; R.boat.sea = G.inv.count('waterskin_sea');
  ok('#1 with an empty waterskin next to the karve: E boards', /Karve/.test(R.boat.label || '') && R.boat.inBoat && R.boat.sea === 0, R.boat);
  if (P.boat) { key('KeyE'); step(3); }
  let z2 = sp.z; while (W.getHeight(sp.x - 70, z2) > 0.2) z2 += 0.1; G.debug.tp(sp.x - 70, z2); step(4);
  if (!G.inv.count('waterskin_empty')) G.debug.give('waterskin_empty', 1); step(3);
  R.seaAlone = lbl();
  key('KeyE'); step(3); R.seaScooped = G.inv.count('waterskin_sea');
  ok('#1 alone at the water line: E scoops sea water', /Meerwasser/.test(R.seaAlone || '') && R.seaScooped === 1, [R.seaAlone, R.seaScooped]);
  G.inv.remove('waterskin_sea', 1); G.inv.remove('waterskin_empty', G.inv.count('waterskin_empty'));
}
// ── #3: the spring no longer swallows pick-ups / stations around the pond
{
  const s = W.springs.slice().sort((a, b) => dist2(a.pos, P.pos) - dist2(b.pos, P.pos))[0];
  G.debug.tp(s.pos.x + s.radius + 3, s.pos.z); step(3); clearWild(150);
  const reeds = W.nodes.filter((n) => n.type === 'fiber_plant' && n.alive && dist2(n.pos, s.pos) < s.radius + 3);
  R.reeds = reeds.length;
  const res = [];
  for (const n of reeds.slice(0, 3)) {
    const a = Math.atan2(s.pos.x - n.pos.x, s.pos.z - n.pos.z);
    P.thirst = 50;
    G.debug.tp(n.pos.x + Math.sin(a) * 1.3, n.pos.z + Math.cos(a) * 1.3); step(4);
    const l = P.interactTarget && P.interactTarget.label; const f0 = G.inv.count('fiber'); const t0 = P.thirst;
    key('KeyE'); step(2);
    res.push({ l, fiber: G.inv.count('fiber') - f0, drank: P.thirst - t0 > 1 });
  }
  R.reedE = res;
  ok('#3 reeds at the pond are picked with E (not "Trinken")', res.length > 0 && res.every((r) => r.fiber > 0 && !r.drank), res);
  let ang = 0; for (let a = 0; a < 6.28; a += 0.3) { const x = s.pos.x + Math.sin(a) * (s.radius + 1), z = s.pos.z + Math.cos(a) * (s.radius + 1); if (!W.nodesNear(x, z, 4).length) { ang = a; break; } }
  const at = (r) => { G.debug.tp(s.pos.x + Math.sin(ang) * r, s.pos.z + Math.cos(ang) * r); };
  P.thirst = 50; at(s.radius - 2.5); R.inWater = lbl();
  const t0 = P.thirst; key('KeyE'); step(3); R.drank = +(P.thirst - t0).toFixed(0);
  ok('#3 wading into the pond still drinks', /Trinken/.test(R.inWater || '') && R.drank > 5, [R.inWater, R.drank]);
  { const x = s.pos.x + Math.sin(ang) * (s.radius + 1.4), z = s.pos.z + Math.cos(ang) * (s.radius + 1.4); B._addPiece('workbench', x, W.getHeight(x, z), z, 0); G.events.emit('structuresChanged', B); step(2); }
  P.thirst = 50; at(s.radius + 0.1); R.atBench = lbl();
  ok('#3 a workbench on the bank wins over the spring', /Werkbank/.test(R.atBench || ''), R.atBench);
  G.debug.give('waterskin_empty', 1); at(s.radius - 2.5); R.skin = lbl(); key('KeyE'); step(3); R.skinFull = G.inv.count('waterskin_full');
  ok('#3 an empty waterskin is filled at the spring', /füllen/.test(R.skin || '') && R.skinFull === 1, [R.skin, R.skinFull]);
}
// ── #5/#7: sleeping after midnight does not skip a calendar day (real bed + E)
{
  const fs = flatSpot(['meadow', 'beach'], W.spawnPoint, 0, 200, 8, 6); G.debug.tp(fs.x, fs.z); step(3); clearWild(100);
  B._addPiece('bed', fs.x, W.getHeight(fs.x, fs.z - 1.6), fs.z - 1.6, 0); G.events.emit('structuresChanged', B); step(3);
  P.camYaw = Math.PI; step(2);
  W.day = 1; G.debug.setTime(0.9); step(3); const a = W.timeString(); R.bedLbl = lbl(); key('KeyE'); step(3); const b = W.timeString();
  G.debug.setTime(0.95); for (let i = 0; i < 40; i++) { adv(1); keep(); P.thirst = 100; if (G.creatures.list.some((c) => c.target === 'player')) clearWild(120); } const c = W.timeString(); P.camYaw = Math.PI; step(3); key('KeyE'); step(3); R.bed = [a, b, c, W.timeString()];
  ok('#5 sleep before midnight: next morning is the next day', /^Tag 1 · 21:3/.test(a) && /^Tag 2 · 06:2/.test(b), R.bed);
  ok('#5 sleep after midnight: same calendar day', /^Tag 3 · 00:/.test(c) && /^Tag 3 · 06:2/.test(W.timeString()), R.bed);
}
// ── #6: a foundation buries bushes / plants / pick-ups / grass; demolition brings the grass back
{
  G.debug.setTime(0.42);
  for (const [id, n] of [['wood', 200], ['stone', 100], ['fiber', 100], ['hide', 30]]) G.debug.give(id, n);
  const visible = (mesh, i) => { const e = mesh.instanceMatrix.array; return Math.abs(e[i * 16]) + Math.abs(e[i * 16 + 5]) + Math.abs(e[i * 16 + 10]) > 1e-6; };
  const nodeVisible = (n) => visible(W._kinds[n._kind].mesh, n._i);
  const tuftsIn = (x, z, h) => { const L = W._coverLayers[0], out = []; for (let i = 0; i < L.xz.length / 2; i++) if (Math.abs(L.xz[i * 2] - x) < h && Math.abs(L.xz[i * 2 + 1] - z) < h) out.push(i); return out; };
  const res = []; const placed = {};
  for (const type of ['bush', 'fiber_plant', 'pickup_stone']) {
    let nd = null, bd = 1e9; for (const n of W.nodes) { if (n.type !== type || !n.alive) continue; const d = dist2(n.pos, P.pos); if (d < bd && d > 30 && W.getHeight(n.pos.x, n.pos.z) > 1.5 && W.getSlope(n.pos.x, n.pos.z) < 0.12 && !W.nodesNear(n.pos.x, n.pos.z, 7).some((m) => m.solid) && (type !== 'bush' || tuftsIn(n.pos.x, n.pos.z, 1.6).length > 0)) { bd = d; nd = n; } }
    if (!nd) { res.push({ type, none: true }); continue; }
    G.debug.tp(nd.pos.x, nd.pos.z + 5.5); step(3); clearWild(60); keep(); noon();
    const tuftsBefore = tuftsIn(nd.pos.x + 0.3, nd.pos.z + 0.2, 1.9).filter((i) => visible(W._tufts, i));
    key('KeyB'); B.select('foundation'); let g2 = 0; while (B.rotStep !== 0 && g2++ < 16) key('KeyR');
    aimAt(nd.pos.x + 0.3, nd.pos.z + 0.2); step(2); const n0 = B.pieces.length; const r = { type }; click(2); r.placed = B.pieces.length > n0; if (!r.placed) r.reason = B.ghostReason; key('KeyB');
    if (r.placed) {
      const D = B.pieces[B.pieces.length - 1]; placed[type] = { D, nd, tuftsBefore };
      r.nodeAlive = nd.alive; r.nodeVisible = nodeVisible(nd);
      r.tuftsBefore = tuftsBefore.length; r.tuftsStillVisible = tuftsBefore.filter((i) => visible(W._tufts, i)).length;
      G.debug.tp(D.pos.x + 1.2, D.pos.z + 1.2); step(4); r.promptOnDeck = P.interactTarget && P.interactTarget.label;
      // anything still alive (= interactable) on the footprint? (a plant just outside the deck may legitimately be in reach)
      const inside = W.nodes.filter((n) => n.alive && !n.solid && Math.abs(n.pos.x - D.pos.x) < 1.95 && Math.abs(n.pos.z - D.pos.z) < 1.95);
      r.aliveOnFootprint = inside.map((n) => n.type);
      const near = W.nodes.filter((n) => n.alive && !n.solid && dist2(n.pos, P.pos) < 3.3).map((n) => [n.type, +(n.pos.x - D.pos.x).toFixed(1), +(n.pos.z - D.pos.z).toFixed(1)]);
      r.inReachOutside = near;
      if (type === 'bush') { P.camYaw = Math.atan2(nd.pos.x - P.pos.x, nd.pos.z - P.pos.z); P.camPitch = 0.6; step(3); await shot('r14-deck-over-bush'); }
    }
    res.push(r);
  }
  R.over = res;
  ok('#6 foundations were placed over a bush, a fibre plant and a pick-up stone', res.every((r) => r.placed), res);
  ok('#6 the covered plants / stones are gone (hidden, no prompt on the deck)', res.every((r) => r.placed && !r.nodeAlive && !r.nodeVisible && r.aliveOnFootprint.length === 0 && (!/Beeren|Fasern|Stein|aufheben/.test(r.promptOnDeck || '') || r.inReachOutside.length > 0)), res);
  ok('#6 grass under the decks is hidden', res.every((r) => r.placed && r.tuftsStillVisible === 0), res);
  for (let i = 0; i < 150; i++) { adv(1); keep(); P.thirst = 100; noon(); }
  ok('#6 nothing regrows under a deck within 150 s', Object.values(placed).every((p) => !p.nd.alive && !nodeVisible(p.nd)));
  const sv = JSON.stringify({ w: W.serialize(), b: B.serialize() });
  { const d = JSON.parse(sv); W.deserialize(d.w); B.deserialize(d.b); step(2); }
  ok('#6 still buried after save / load', Object.values(placed).every((p) => !p.nd.alive && !nodeVisible(p.nd) && p.tuftsBefore.every((i) => !visible(W._tufts, i))));
  if (placed.bush) {
    const { nd, tuftsBefore } = placed.bush; const D = B.pieces.find((p) => p.id === 'foundation' && dist2(p.pos, nd.pos) < 2.5);
    G.debug.tp(D.pos.x, D.pos.z + 4.5); step(3); key('KeyB'); aimAt(D.pos.x, D.pos.z + 1.0); step(2); const n0 = B.pieces.length; key('KeyX'); step(2); key('KeyB');
    R.demolished = n0 - B.pieces.length;
    ok('#6 X-demolition brings the grass back at once', R.demolished === 1 && tuftsBefore.every((i) => visible(W._tufts, i)), R.demolished);
    G.debug.tp(D.pos.x + 12, D.pos.z); step(2);
    for (let i = 0; i < 125; i++) { adv(1); keep(); P.thirst = 100; noon(); }
    ok('#6 the bush regrows after the demolition', nd.alive && nodeVisible(nd), { alive: nd.alive });
  }
}
delete INFO.aimFail;
INFO.R = R;
return done({ dead: P.dead });
