// G3 — cutaway view: inside an own building its roofs disappear and its walls fold down to knee height (visual only),
// the camera keeps its normal distance, V toggles the view inside / near outside, build mode always shows the full house.
adv(1);
const B = G.building, W = G.world;
const T = 1 / 30;
const tick = () => G.loop.step(T);
const r2 = (v) => Math.round(v * 100) / 100;
G.debug.setTime(0.45);
G.debug.unlockAll(); G.debug.levelUp(6);
const stock = () => { for (const [id, n] of [['wood', 600], ['stone', 200], ['fiber', 200], ['hide', 40], ['flint', 20]]) { const h = G.inv.count(id); if (h < n) G.debug.give(id, n - h); } };
stock(); P.attr.carry = 50000;
const keep = () => { P.hp = P.attr.maxHp; P.hunger = 100; P.thirst = 100; P.stamina = P.attr.maxStamina; };

// visual measures: world-space vertical scale of an object (matrices of the static pieces are written by hand)
const ysc = (o) => { o.updateMatrixWorld(true); const e = o.matrixWorld.elements; return Math.hypot(e[4], e[5], e[6]); };
const wallH = (w) => 3.06 * ysc(w.mesh);                     // posts are the tallest part of a wall (3.06 m)
const leafH = (d) => 2.17 * ysc(d._door);                    // door leaf ≈ 2.17 m
const isCut = (h) => h.roofs.every((r) => !r.mesh.visible) && h.walls.every((w) => wallH(w) <= 0.5) && (!h.door || leafH(h.door) <= 0.4);
const isFull = (h) => h.roofs.every((r) => r.mesh.visible && Math.abs(r.mesh.scale.y - 1) < 1e-6 && Math.abs(r.mesh.position.y - r.pos.y) < 1e-6) &&
  h.walls.every((w) => Math.abs(w.mesh.scale.y - 1) < 1e-6);
// per-frame camera / roof tracker for the walking loops
const camTrack = () => {
  let prev = P.camDist, maxDrop = 0, minD = 99, hidden = 0, roofLow = 0, roofWhileFolding = 0, n = 0;
  return {
    frame(h) {
      n++;
      const d = P.camDist; if (prev - d > maxDrop) maxDrop = prev - d; prev = d; if (d < minD) minD = d;
      if (!P.model.group.visible) hidden++;
      for (const r of h.roofs) {
        if (r.mesh.visible && r.mesh.position.y < r.pos.y - 1e-6) roofLow++;
        if (r.mesh.visible && h.walls.some((w) => w.mesh.scale.y < 0.75)) roofWhileFolding++;   // roof only over (nearly) risen walls
      }
    },
    res: () => ({ frames: n, maxDrop: r2(maxDrop), minD: r2(minD), hidden, roofLow, roofWhileFolding }),
  };
};
const look = (h) => ({ roofsVis: h.roofs.map((r) => r.mesh.visible), wallH: h.walls.map((w) => r2(wallH(w))), leaf: h.door ? r2(leafH(h.door)) : null, k: r2(B.cutawayState().k), inside: B.cutawayState().inside });

// ── 0. spot + camera baseline on open ground ─────────────────────────────────────────────────
const sp = W.spawnPoint;
const spot = flatSpot(['meadow', 'beach'], { x: sp.x, z: sp.z - 40 }, 0, 200, 16, 8);
INFO.spot = spot;
G.debug.tp(spot.x, spot.z); step(3); clearWild(150);
const CAM_YAW = 0.35, CAM_PITCH = 0.35;
const camMeasure = (yaw, pitch) => { P.zoom = 1; P.camYaw = yaw === undefined ? CAM_YAW : yaw; P.camPitch = pitch === undefined ? CAM_PITCH : pitch; P.yaw = P.camYaw; adv(2); return P.camDist; };
const baseLow = camMeasure(CAM_YAW, -0.3);                   // camera below the head, looking up (terrain limits the arm)
const base = camMeasure();
INFO.camBase = r2(base); INFO.camBaseLow = r2(baseLow);
ok('baseline: camera at its normal distance on open ground', base > 4.2 && base < 4.8, INFO.camBase);

// ── 1. a 1-cell hut through the real build mode ──────────────────────────────────────────────
G.debug.tp(spot.x, spot.z + 6); step(3);
key('KeyB'); B.select('foundation');
{ let g = 0; while (B.rotStep !== 0 && g++ < 16) key('KeyR'); }
aimAt(spot.x, spot.z); step(2); click(2);
const F = B.pieces[B.pieces.length - 1];
ok('foundation placed (axis-aligned)', F && F.id === 'foundation' && Math.abs(F.rotY) < 1e-6, { reason: B.ghostReason, rot: F && F.rotY });
const deck = F.pos.y;
const edgeOf = (nx, nz) => ({ mx: F.pos.x + nx * 2, mz: F.pos.z + nz * 2, nx, nz });
const placeOnEdge = (id, e) => { G.debug.tp(e.mx + e.nx * 3.5, e.mz + e.nz * 3.5); step(2); if (!B.active) key('KeyB'); B.select(id); aimAt(e.mx + e.nx * 0.9, e.mz + e.nz * 0.9); step(3); const n = B.pieces.length; click(2); const p = B.pieces.length > n ? B.pieces[B.pieces.length - 1] : null; if (!p) INFO['edgeFail_' + id] = B.ghostReason; return p; };
const H1 = { found: [F], walls: [], roofs: [], door: null };
H1.door = placeOnEdge('doorframe', edgeOf(0, 1));
for (const [nx, nz] of [[0, -1], [1, 0], [-1, 0]]) { const w = placeOnEdge('wall', edgeOf(nx, nz)); if (w) H1.walls.push(w); }
if (H1.door) H1.walls.push(H1.door);
G.debug.tp(F.pos.x, F.pos.z + 5.5); step(2);
if (!B.active) key('KeyB'); B.select('roof');
aimAt(F.pos.x, F.pos.z); step(3);
{ const n = B.pieces.length; click(2); if (B.pieces.length > n) H1.roofs.push(B.pieces[B.pieces.length - 1]); else INFO.roofFail = B.ghostReason; }
ok('hut built: doorframe + 3 walls + roof', H1.door && H1.walls.length === 4 && H1.roofs.length === 1, { walls: H1.walls.length, roofs: H1.roofs.length, door: !!H1.door, roofFail: INFO.roofFail });
// still in build mode on the deck: the full house stays visible
G.debug.tp(F.pos.x, F.pos.z); adv(0.8);
ok('build mode: standing inside shows the full house', B.active && isFull(H1), look(H1));
key('KeyB'); step(2);

// ── 2. outside view ──────────────────────────────────────────────────────────────────────────
G.debug.tp(F.pos.x + 3, F.pos.z + 8.5); step(2); clearWild(150);
face(F.pos.x, F.pos.z, 0.25); adv(1);
ok('outside: roof shown, walls full height', isFull(H1) && !B.cutawayState().inside, look(H1));
await shot('g3-outside');

// ── 3. open the door with E and walk in with W ───────────────────────────────────────────────
G.debug.tp(F.pos.x, F.pos.z + 4.2); step(2);
P.camYaw = Math.PI; P.yaw = Math.PI; P.camPitch = CAM_PITCH; step(3);
INFO.doorLabel = P.interactTarget && P.interactTarget.label;
key('KeyE'); adv(0.8);
ok('E opens the door', H1.door.open === true, INFO.doorLabel);
{
  let t = 0, tEnter = -1, tCut = -1, flips = 0, wasIn = false;
  const cm = camTrack();
  keyDown('KeyW');
  while (t < 4) {
    tick(); t += T; keep(); cm.frame(H1);
    const onDeck = Math.abs(P.pos.x - F.pos.x) < 2.02 && Math.abs(P.pos.z - F.pos.z) < 2.02 && Math.abs(P.pos.y - deck) < 0.3;
    if (onDeck && tEnter < 0) tEnter = t;
    const inside = B.cutawayState().inside;
    if (inside !== wasIn) { flips++; wasIn = inside; }
    if (tEnter >= 0 && tCut < 0 && isCut(H1)) tCut = t;
    if (P.pos.z < F.pos.z + 0.2) keyUp('KeyW');
    if (tCut >= 0 && t - tEnter > 0.6) break;
  }
  keyUp('KeyW'); tick();
  INFO.enter = { tEnter: r2(tEnter), tCut: r2(tCut), delay: r2(tCut - tEnter), flips, pos: { x: r2(P.pos.x - F.pos.x), y: r2(P.pos.y - deck), z: r2(P.pos.z - F.pos.z) }, look: look(H1) };
  ok('walking in: roof hidden + knee-high walls + door leaf folded within 0.5 s', tEnter >= 0 && tCut >= 0 && tCut - tEnter <= 0.5, INFO.enter);
  ok('door threshold does not flicker (one switch to inside)', flips === 1, INFO.enter);
  INFO.enterCam = cm.res();
  ok('walking in: the camera never slams in (no drop > 0.5 m, always >= 90 % of the baseline, viking always drawn)',
    INFO.enterCam.maxDrop < 0.5 && INFO.enterCam.minD >= base * 0.9 && INFO.enterCam.hidden === 0, INFO.enterCam);
  ok('walking in: the roof never sweeps through the room (hidden at once, never below its place)', INFO.enterCam.roofLow === 0 && INFO.enterCam.roofWhileFolding === 0, INFO.enterCam);
}
ok('cut: roof hidden and casts no shadow (visible = false)', H1.roofs.every((r) => r.mesh.visible === false), look(H1));
ok('cut: wall visual height <= 0.5 m', H1.walls.every((w) => wallH(w) <= 0.5 && wallH(w) > 0.3), look(H1));
ok('cut: door leaf follows its wall', leafH(H1.door) <= 0.4, look(H1));

// ── 4. camera keeps its normal distance over the open hut ────────────────────────────────────
G.debug.tp(F.pos.x, F.pos.z); step(2);
const inCam = camMeasure();
{ const c = G.camera.position; INFO.camInside = { dist: r2(inCam), base: r2(base), cam: { x: r2(c.x - F.pos.x), y: r2(c.y - deck), z: r2(c.z - F.pos.z) } }; }
ok('camera inside the cut hut within 10 % of the open-ground distance', Math.abs(inCam - base) <= base * 0.1, INFO.camInside);
ok('viking drawn (camera not pressed onto him)', P.model.group.visible === true);
{
  const low = camMeasure(CAM_YAW, -0.3), lowE = (G.debug.tp(F.pos.x + 1.2, F.pos.z - 0.8), step(2), camMeasure(CAM_YAW, -0.3));
  INFO.camInsideLow = { centre: r2(low), nearWall: r2(lowE), base: r2(baseLow) };
  ok('low camera (pitch -0.3) inside: knee walls do not shorten the arm (>= 90 % of open ground)', low >= baseLow * 0.9 && lowE >= baseLow * 0.9, INFO.camInsideLow);
  G.debug.tp(F.pos.x, F.pos.z); step(2);
}
{ P.camYaw = 2.45; P.camPitch = 0.55; P.yaw = 2.45; adv(1.5); await shot('g3-inside-cutaway'); }

// ── 5. physics untouched: walls still block walking, default raycast hits full height ────────
G.debug.tp(F.pos.x, F.pos.z); step(2);
{
  P.camYaw = Math.PI / 2; P.yaw = Math.PI / 2; keyDown('KeyW'); adv(1.6); keyUp('KeyW'); step(2);
  INFO.wallPush = { dx: r2(P.pos.x - F.pos.x), y: r2(P.pos.y - deck) };
  ok('collide: the knee-high east wall still stops the viking', P.pos.x - F.pos.x < 1.8 && P.pos.x - F.pos.x > 1.2 && Math.abs(P.pos.y - deck) < 0.1, INFO.wallPush);
  const o = { x: F.pos.x, y: deck + 1.8, z: F.pos.z };
  const tPhys = B.raycast(o.x, o.y, o.z, 1, 0, 0, 6);
  const tView = B.raycast(o.x, o.y, o.z, 1, 0, 0, 6, 0, 0, true);
  const tViewLow = B.raycast(o.x, deck + 0.3, o.z, 1, 0, 0, 6, 0, 0, true);
  const tRoof = B.raycast(o.x, deck + 1.8, o.z, 0, 1, 0, 6);
  const tRoofView = B.raycast(o.x, deck + 1.8, o.z, 0, 1, 0, 6, 0, 0, true);
  INFO.ray = { tPhys: r2(tPhys), tView, tViewLow: r2(tViewLow), tRoof: r2(tRoof), tRoofView };
  ok('default raycast at 1.8 m still hits the wall', tPhys > 1.7 && tPhys < 2, INFO.ray);
  ok('default raycast still hits the hidden roof', tRoof < 4, INFO.ray);
  ok('view raycast: passes over the knee wall, ignores the hidden roof, still meets the knee wall low', tView === Infinity && tRoofView === Infinity && tViewLow > 1.7 && tViewLow < 2, INFO.ray);
}

// ── 6. interactions while cut: the door still toggles (leaf stays folded) ─────────────────────
G.debug.tp(F.pos.x, F.pos.z + 0.9); step(2);
P.camYaw = 0; P.yaw = 0; step(3);
INFO.doorLabelIn = P.interactTarget && P.interactTarget.label;
key('KeyE'); adv(0.8);
ok('E closes the door from inside while cut', H1.door.open === false && /Tür/.test(INFO.doorLabelIn || ''), INFO.doorLabelIn);
ok('closed door leaf is still knee-high', leafH(H1.door) <= 0.4 && B.cutawayState().inside, look(H1));
key('KeyE'); adv(0.8);
ok('E opens it again', H1.door.open === true);

// ── 7. V inside: full view ⇄ cutaway ─────────────────────────────────────────────────────────
{
  const n0 = NOTES.length;
  key('KeyV'); adv(0.5);
  const full = isFull(H1);
  INFO.vIn = { full, note: NOTES.slice(n0).map((n) => n.t), look: look(H1) };
  ok('V inside: full view back within 0.5 s (with a notification)', full && B.cutawayState().inside && NOTES.length > n0, INFO.vIn);
  adv(1);
  ok('V inside: stays full while inside', isFull(H1), look(H1));
  key('KeyV'); adv(0.5);
  ok('V again: cutaway again', isCut(H1), look(H1));
  // automatic mode off: V opens, V closes, switching the automatic mode back on cuts at once again
  B.cutawayAuto = false; adv(0.8);
  ok('automatic mode off: full view inside', isFull(H1), look(H1));
  key('KeyV'); adv(0.5);
  ok('automatic mode off: V opens the building', isCut(H1), look(H1));
  key('KeyV'); adv(0.5);
  ok('automatic mode off: V closes it again', isFull(H1), look(H1));
  B.cutawayAuto = true; adv(0.6);
  ok('automatic mode back on: cut again without leaving', isCut(H1), look(H1));
}

// ── 8. build mode always shows the whole house ───────────────────────────────────────────────
key('KeyB'); adv(0.5);
ok('build mode inside: full house within 0.5 s', B.active && isFull(H1), look(H1));
key('KeyB'); adv(0.5);
ok('leaving build mode: cutaway again', !B.active && isCut(H1), look(H1));

// ── 9. leave through the door: roof + walls fold back up ─────────────────────────────────────
// a) camera behind the viking (over the hut): the building stays open while it would stand in the camera arm, then
//    walls and roof come back behind the lens – the camera never pops in
G.debug.tp(F.pos.x, F.pos.z); step(2);
{
  P.camYaw = 0; P.yaw = 0; P.camPitch = CAM_PITCH; adv(1);
  let t = 0, tOut = -1, tFree = -1, tFull = -1, held = false;
  const cm = camTrack();
  keyDown('KeyW');
  while (t < 6) {
    tick(); t += T; keep(); cm.frame(H1);
    const off = P.pos.z > F.pos.z + 2.05;
    if (off && tOut < 0) tOut = t;
    const hold = B.cutawayState().hold;
    if (hold) held = true;
    if (held && !hold && tFree < 0) tFree = t;
    if (tOut >= 0 && tFull < 0 && isFull(H1)) tFull = t;
    if (P.pos.z > F.pos.z + 10) keyUp('KeyW');
    if (tFull >= 0) break;
  }
  keyUp('KeyW'); tick();
  INFO.leaveBehind = { tOut: r2(tOut), tFree: r2(tFree), tFull: r2(tFull), dz: r2(P.pos.z - F.pos.z), cam: cm.res(), look: look(H1) };
  ok('leaving (camera over the hut): kept open while in the camera arm, full within 1 s once the arm is clear', held && tFree > tOut && tFull >= 0 && tFull - tFree <= 1.0, INFO.leaveBehind);
  ok('leaving (camera over the hut): no camera pop (drop < 0.5 m, >= 90 % of the baseline), roof never below its place',
    INFO.leaveBehind.cam.maxDrop < 0.5 && INFO.leaveBehind.cam.minD >= base * 0.9 && INFO.leaveBehind.cam.roofLow === 0 && INFO.leaveBehind.cam.roofWhileFolding === 0, INFO.leaveBehind.cam);
}
// a2) V while the building is still held open for the camera closes it
G.debug.tp(F.pos.x, F.pos.z); step(2);
{
  P.camYaw = 0; P.yaw = 0; P.camPitch = CAM_PITCH; adv(1);
  keyDown('KeyW'); let t = 0; while (t < 2 && P.pos.z < F.pos.z + 3.2) { tick(); t += T; keep(); } keyUp('KeyW'); adv(0.6);
  const heldNow = B.cutawayState().hold && isCut(H1) && !B.cutawayState().inside;
  INFO.heldV = { heldNow, dz: r2(P.pos.z - F.pos.z), look: look(H1) };
  const n0 = NOTES.length;
  key('KeyV'); adv(0.7);
  INFO.heldV.after = { note: NOTES.slice(n0).map((n) => n.t), look: look(H1), hold: B.cutawayState().hold };
  ok('standing just outside with the camera over the hut: kept open; V closes it', heldNow && isFull(H1) && noted(/volle Ansicht/) && NOTES.length > n0, INFO.heldV);
}
// b) camera outside in front of the door, the viking backs out towards it: folds back up within about 1 s
G.debug.tp(F.pos.x, F.pos.z - 0.5); step(2);
{
  P.camYaw = Math.PI; P.yaw = Math.PI; P.camPitch = CAM_PITCH; adv(1);
  ok('back inside: cut again', isCut(H1), look(H1));
  let t = 0, tOut = -1, tFull = -1, mid = false;
  const cm = camTrack();
  keyDown('KeyS');
  while (t < 4) {
    tick(); t += T; keep(); cm.frame(H1);
    const off = P.pos.z > F.pos.z + 2.05;
    if (off && tOut < 0) tOut = t;
    if (tOut >= 0 && tFull < 0 && isFull(H1)) tFull = t;
    if (!mid && tOut >= 0 && B._comps.some((c) => c.k === 0 && c.rv > 0 && c.rv < 1)) { mid = true; await shot('g3-roof-settling'); }
    if (P.pos.z > F.pos.z + 6) keyUp('KeyS');
    if (tFull >= 0) break;
  }
  keyUp('KeyS'); tick();
  INFO.leave = { tOut: r2(tOut), tFull: r2(tFull), delay: r2(tFull - tOut), cam: cm.res(), look: look(H1) };
  ok('leaving towards the camera: roof back + walls at full height within ~1 s', tOut >= 0 && tFull >= 0 && tFull - tOut <= 1.1, INFO.leave);
  ok('leaving towards the camera: no camera pop, roof only back once the walls stand', INFO.leave.cam.maxDrop < 0.5 && INFO.leave.cam.roofLow === 0 && INFO.leave.cam.roofWhileFolding === 0, INFO.leave.cam);
  adv(0.3);
  P.camYaw = Math.PI; P.yaw = Math.PI; P.camPitch = 0.25; adv(1);
  await shot('g3-after-leaving');
}

// ── 10. V near the building from outside, and the 30 m limit ─────────────────────────────────
G.debug.tp(F.pos.x + 7, F.pos.z + 6); step(2); adv(0.6);
{
  ok('outside, before V: full', isFull(H1) && !B.cutawayState().inside, look(H1));
  const n0 = NOTES.length;
  key('KeyV'); adv(0.5);
  INFO.vOut = { cut: isCut(H1), note: NOTES.slice(n0).map((n) => n.t), look: look(H1) };
  ok('V outside within 15 m: opens the building', isCut(H1) && NOTES.length > n0, INFO.vOut);
  key('KeyV'); adv(0.5);
  ok('V again outside: full view', isFull(H1), look(H1));
  key('KeyV'); adv(0.5);
  ok('V opens it once more', isCut(H1), look(H1));
  G.debug.tp(F.pos.x + 34, F.pos.z + 6); step(2); adv(0.6);
  ok('more than 30 m away: closes by itself', isFull(H1), look(H1));
  G.debug.tp(F.pos.x + 25, F.pos.z + 25); step(2);
  const n1 = NOTES.length;
  key('KeyV'); step(2);
  ok('V far from any building: only a hint, nothing cut', isFull(H1) && noted(/Kein eigenes Gebäude/), NOTES.slice(n1).map((n) => n.t));
}

// ── 11. a 2-cell house: both cells, both roofs, every wall; the first hut is untouched ───────
{
  let s2 = flatSpot(['meadow', 'beach'], { x: F.pos.x + 45, z: F.pos.z }, 0, 120, 12, 8);
  if (!s2 || Math.hypot(s2.x - F.pos.x, s2.z - F.pos.z) < 40) s2 = flatSpot(['meadow', 'beach'], { x: F.pos.x - 45, z: F.pos.z }, 0, 120, 12, 8);
  INFO.spot2 = s2;
  const x0 = s2.x, z0 = s2.z;
  let gmax = -1e9; for (let i = -3; i <= 7; i++) for (let k = -3; k <= 3; k++) gmax = Math.max(gmax, W.getHeight(x0 + i, z0 + k));
  const top = gmax + 0.3;
  const H2 = { found: [], walls: [], roofs: [], door: null };
  H2.found.push(B._addPiece('foundation', x0, top, z0, 0), B._addPiece('foundation', x0 + 4, top, z0, 0));
  H2.door = B._addPiece('doorframe', x0, top, z0 + 2, 0);
  H2.walls.push(H2.door, B._addPiece('wall', x0 + 4, top, z0 + 2, 0), B._addPiece('wall', x0, top, z0 - 2, 0), B._addPiece('wall_window', x0 + 4, top, z0 - 2, 0),
    B._addPiece('wall', x0 - 2, top, z0, Math.PI / 2), B._addPiece('wall', x0 + 6, top, z0, Math.PI / 2));
  H2.roofs.push(B._addPiece('roof', x0, top + 3, z0, 0), B._addPiece('roof', x0 + 4, top + 3, z0, 0));
  B._refreshRoofs(); G.events.emit('structuresChanged', B); step(2);
  ok('2-cell house set up', H2.found.every(Boolean) && H2.walls.every(Boolean) && H2.roofs.every(Boolean));
  G.debug.tp(x0, z0 + 4.2); step(2); clearWild(150);
  P.camYaw = Math.PI; P.yaw = Math.PI; step(3);
  key('KeyE'); adv(0.8);
  ok('2-cell house: door opened with E', H2.door.open === true);
  let t = 0, tEnter = -1, tCut = -1;
  keyDown('KeyW');
  while (t < 4) {
    tick(); t += T; keep();
    if (tEnter < 0 && Math.abs(P.pos.z - z0) < 2.02 && Math.abs(P.pos.x - x0) < 2.02 && Math.abs(P.pos.y - top) < 0.3) tEnter = t;
    if (tEnter >= 0 && tCut < 0 && isCut(H2)) tCut = t;
    if (P.pos.z < z0 + 0.3) keyUp('KeyW');
    if (tCut >= 0 && t - tEnter > 0.6) break;
  }
  keyUp('KeyW'); tick();
  INFO.house2 = { tEnter: r2(tEnter), delay: r2(tCut - tEnter), look: look(H2) };
  ok('2-cell house: both roofs hidden, all 6 walls knee-high within 0.5 s', tEnter >= 0 && tCut >= 0 && tCut - tEnter <= 0.5, INFO.house2);
  ok('the first hut far away stays untouched', isFull(H1), look(H1));
  // walk into the second cell: still inside, still cut
  P.camYaw = Math.PI / 2; P.yaw = Math.PI / 2;            // east (+X)
  keyDown('KeyW'); let tt = 0, stayed = true;
  while (tt < 1.6) { tick(); tt += T; keep(); if (!isCut(H2) || !B.cutawayState().inside) stayed = false; if (P.pos.x > x0 + 4) break; }
  keyUp('KeyW'); tick();
  INFO.house2walk = { dx: r2(P.pos.x - x0), stayed };
  ok('walking through the house into the second cell keeps the cutaway', stayed && P.pos.x > x0 + 2.5, INFO.house2walk);
  const cam2 = camMeasure(-0.6);
  INFO.house2cam = r2(cam2);
  ok('camera in the 2-cell house at normal distance', Math.abs(cam2 - base) <= base * 0.1, INFO.house2cam);
  await shot('g3-house2-inside');
}

// ── 12. save / load clears the state; dead → disabled ────────────────────────────────────────
{
  const data = B.serialize();
  B.deserialize(data); step(3);
  ok('after a reload of the structures the house is found again (still inside → cut)', B.cutawayState().inside, B.cutawayState());
  adv(0.6);
  const H2b = { walls: B.pieces.filter((p) => p._def.kind === 'wall' && p._comp && p._comp === B._cutIn._comp), roofs: B.pieces.filter((p) => p.id === 'roof' && p._comp === B._cutIn._comp), door: null };
  ok('… and folds again', H2b.walls.length === 6 && H2b.roofs.length === 2 && isCut(H2b), { walls: H2b.walls.length, roofs: H2b.roofs.length });
  P.applyDamage(1e6); step(3);
  ok('dead player: the cutaway is switched off (the death screen pauses the world)', P.dead && !B._cutWant(B._comps.find((c) => c.walls.includes(H2b.walls[0]))), { dead: P.dead });
  await respawnClick(); adv(0.6);
  ok('respawned far away: the house shows roof and walls again', !P.dead && isFull(H2b), { dead: P.dead, d: r2(Math.hypot(P.pos.x - H2b.walls[0].pos.x, P.pos.z - H2b.walls[0].pos.z)) });
}
INFO.notes = NOTES.slice(-10).map((n) => n.t);
return done({ dead: P.dead });
