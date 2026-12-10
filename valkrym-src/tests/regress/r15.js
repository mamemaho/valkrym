// R15 — regression: building fixes (review-fixes-building-crafting-ui.md): foundations on slopes, X demolishes what the
// viking looks at, piece selection by wheel / arrow keys
adv(0.5); setup(); G.debug.setTime(0.42);
const keep = () => { if (!P.dead) { P.hp = P.attr.maxHp; P.hunger = 100; P.thirst = 100; } if (W.time > 0.6 || W.time < 0.3) G.debug.setTime(0.42); };
const V = P.pos.constructor;
// ── piece selection
{
  const spot = findSpot(20); G.debug.tp(spot.x, spot.z + 6); step(2); clearWild(250);
  key('KeyB'); step(2);
  const list = B.unlockedPieces();
  let changes = 0, last = B.selected;
  const watch = () => { if (B.selected !== last) { changes++; last = B.selected; } };
  const wheel = (dy) => window.dispatchEvent(new WheelEvent('wheel', { deltaY: dy, bubbles: true, cancelable: true }));
  for (let i = 0; i < 30; i++) { wheel(4); step(1); watch(); }
  INFO.burst30 = changes;
  ok('a 1 s trackpad swipe (30 wheel events) moves 3–6 pieces, not 30', changes >= 3 && changes <= 6, changes);
  adv(0.3); watch(); changes = 0; const i0 = list.indexOf(B.selected);
  for (let i = 0; i < 3; i++) { wheel(100); step(1); watch(); adv(0.2); }
  ok('3 separate wheel notches = 3 pieces forward', changes === 3 && list.indexOf(B.selected) === (i0 + 3) % list.length, { changes, i: list.indexOf(B.selected), i0 });
  changes = 0; for (let i = 0; i < 3; i++) { wheel(-100); step(1); watch(); adv(0.2); }
  ok('3 notches back = start piece', changes === 3 && list.indexOf(B.selected) === i0, { changes });
  changes = 0; for (let i = 0; i < 4; i++) { key('ArrowRight'); watch(); }
  ok('4× ArrowRight = 4 pieces', changes === 4 && list.indexOf(B.selected) === (i0 + 4) % list.length, { changes });
  changes = 0; for (let i = 0; i < 4; i++) { key('ArrowLeft'); watch(); }
  ok('4× ArrowLeft = back', changes === 4 && list.indexOf(B.selected) === i0, { changes });
  INFO.legend = document.querySelector('#hud-build .bb-keys').textContent.replace(/\s+/g, ' ').trim();
  ok('build-bar legend names the arrow keys', /←/.test(INFO.legend) && /→/.test(INFO.legend), INFO.legend);
  key('KeyB');
}
// ── X targets the piece in front of the viking, not the one between camera and viking
{
  const spot = findSpot(40); G.debug.tp(spot.x, spot.z + 3); step(3); keep(); clearWild(250);
  const px = P.pos.x, pz = P.pos.z;
  const pal = place('palisade', px, pz - 4.2);
  G.debug.tp(px, pz - 1.0); step(3);
  const look = () => { P.camYaw = Math.PI; P.yaw = Math.PI; P.camPitch = 0.3; step(8); };
  look();
  const o = P.getAimOrigin(new V()), d = P.getAimDir(new V());
  const tPlayer = (P.pos.x - o.x) * d.x + (P.pos.y + 1.4 - o.y) * d.y + (P.pos.z - o.z) * d.z;
  const q = { x: o.x + d.x * tPlayer * 0.8, z: o.z + d.z * tPlayer * 0.8 };
  const stand = place('torch_stand', q.x, q.z);
  ok('palisade + torch stand placed', !!pal && !!stand, { pal: !!pal, stand: !!stand, r: B.ghostReason });
  look(); key('KeyB'); step(3);
  INFO.aimed = { aimed: B.aimed ? B.aimed.id : null, standBehindPlayer: stand ? +(Math.hypot(stand.pos.x - P.pos.x, stand.pos.z - P.pos.z)).toFixed(2) : null };
  ok('X targets the palisade in front, not the stand behind the viking', B.aimed === pal, INFO.aimed);
  const n0 = B.pieces.length;
  key('KeyX'); step(2);
  ok('real X press removed the palisade and kept the torch stand', B.pieces.length === n0 - 1 && !B.pieces.includes(pal) && B.pieces.includes(stand), { n: B.pieces.length - n0 });
  B.select('campfire'); P.camPitch = 0.9; step(4);
  const a = B._computeAim();
  const ahead = (a.x - P.pos.x) * Math.sin(P.camYaw) + (a.z - P.pos.z) * Math.cos(P.camYaw);
  ok('steep look down: the ghost is at / in front of the feet, never behind', ahead > -0.6, +ahead.toFixed(2));
  key('KeyB');
}
// ── foundations on a slope: never placed with the terrain poking through the deck
{
  let spot = null;
  for (let dd = 25; dd < 200 && !spot; dd += 4) for (let ox = -60; ox <= 60; ox += 6) { const x = sp.x + ox, z = sp.z - dd; const b = W.getBiome(x, z); if ((b === 'meadow' || b === 'forest') && W.getHeight(x, z) > 2) { const sl = W.getSlope(x, z); if (sl > 0.10 && sl < 0.13 && !W.nodesNear(x, z, 16).some((n) => n.solid)) { spot = { x, z, sl, b }; break; } } }
  INFO.slopeSpot = spot;
  ok('found a gentle slope', !!spot);
  if (spot) {
    const gx = W.getHeight(spot.x + 1, spot.z) - W.getHeight(spot.x - 1, spot.z), gz = W.getHeight(spot.x, spot.z + 1) - W.getHeight(spot.x, spot.z - 1);
    const ux = Math.abs(gx) > Math.abs(gz) ? Math.sign(gx) : 0, uz = Math.abs(gx) > Math.abs(gz) ? 0 : Math.sign(gz);
    G.debug.tp(spot.x - ux * 5, spot.z - uz * 5); step(3); clearWild(200); keep();
    key('KeyB'); B.select('foundation'); let g = 0; while (B.rotStep !== 0 && g++ < 16) key('KeyR');
    aimAt(spot.x, spot.z); step(2); const nA = B.pieces.length; click(2);
    const F0 = B.pieces.length > nA ? B.pieces[B.pieces.length - 1] : null;
    ok('first foundation placed on the slope', !!F0, B.ghostReason);
    const rows = []; let last = F0;
    const terrMax = (cx, cz) => { let mx = -1e9; for (let a = -2; a <= 2; a += 0.5) for (let c = -2; c <= 2; c += 0.5) mx = Math.max(mx, W.getHeight(cx + a, cz + c)); return mx; };
    if (F0) {
      rows.push({ i: 0, placed: true, terrainAboveDeck: +(terrMax(F0.pos.x, F0.pos.z) - F0.pos.y).toFixed(2) });
      for (let i = 1; i <= 4; i++) {
        G.debug.tp(last.pos.x - ux * 0.5 + uz * 3.2, last.pos.z - uz * 0.5 + ux * 3.2); step(3); keep(); if (!B.active) key('KeyB'); B.select('foundation');
        aimAt(last.pos.x + ux * 2.8, last.pos.z + uz * 2.8); step(2);
        const n = B.pieces.length; const pl = B._pl;
        const row = { i, snapped: pl.snapped, valid: B.ghostValid, reason: B.ghostReason, terrainAboveDeck: +(terrMax(pl.x, pl.z) - pl.y).toFixed(2) };
        click(2); row.placed = B.pieces.length > n; rows.push(row);
        if (!row.placed) break; last = B.pieces[B.pieces.length - 1];
      }
      INFO.rows = rows;
      ok('no placed deck has terrain poking through its planks', rows.filter((r) => r.placed).every((r) => r.terrainAboveDeck <= 0.0), rows);
      const rej = rows.find((r) => !r.placed);
      ok('the uphill deck that would sink is refused with a reason', !!rej && rej.valid === false && /Gelände im Weg/.test(rej.reason || ''), rej || rows);
      if (B.active) key('KeyB');
      const mid = { x: (F0.pos.x + last.pos.x) / 2, z: (F0.pos.z + last.pos.z) / 2 };
      G.debug.tp(mid.x + uz * 9 + ux * 2, mid.z + ux * 9 + uz * 2); step(3); P.camYaw = Math.atan2(mid.x - P.pos.x, mid.z - P.pos.z); P.camPitch = 0.5; step(3); keep();
      await shot('r15-uphill-row');
      G.debug.tp(last.pos.x + ux * 1.5, last.pos.z + uz * 1.5); step(4);
      INFO.playerOnLast = { feetAboveDeck: +(P.pos.y - last.pos.y).toFixed(2) };
      ok('standing on the last deck = standing on planks', Math.abs(P.pos.y - last.pos.y) < 0.08, INFO.playerOnLast);
    }
    if (B.active) key('KeyB');
  }
}
delete INFO.aimFail;
return done({ dead: P.dead });
