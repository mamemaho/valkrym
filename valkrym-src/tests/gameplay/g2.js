// g2 — animals against built structures: the whole body (snout to tail) stays out of walls, closed doors, window walls
// and palisades; no bite / charge through timber; blocked animals search, gnaw (cosmetic) and give up; an open door
// is a way in; a companion follows through the door; in open terrain wolves still bite.
adv(1);
const W = G.world, B = G.building, CR = G.creatures, CB = G.combat;
const R = {};
G.debug.setTime(0.45);
clearWild(160);
const keep = () => { P.hunger = 100; P.thirst = 100; P.stamina = P.attr.maxStamina; };
const V3 = P.pos.constructor;

// ── stage: flat ground well away from the village, a closed 1-cell hut (3 walls + door frame, door closed) ──────
const spot = flatSpot(['meadow', 'beach', 'forest'], W.spawnPoint, 30, 220, 16, 8);
ok('flat spot found', !!spot, spot);
const cx = spot.x, cz = spot.z;
let gmax = -1e9; for (let i = -2; i <= 2; i++) for (let k = -2; k <= 2; k++) gmax = Math.max(gmax, W.getHeight(cx + i, cz + k));
const top = gmax + 0.25;
G.debug.tp(cx, cz + 9); step(2);
B._addPiece('foundation', cx, top, cz, 0);
B._addPiece('wall', cx, top, cz - 2, 0);
B._addPiece('wall', cx + 2, top, cz, Math.PI / 2);
B._addPiece('wall_window', cx - 2, top, cz, Math.PI / 2);
const door = B._addPiece('doorframe', cx, top, cz + 2, 0);
G.events.emit('structuresChanged'); step(3);
ok('hut built, door closed', !!door && !door.open && door._doorT === 0, { pieces: B.pieces.length });
const HUT = B.pieces.filter((p) => Math.hypot(p.pos.x - cx, p.pos.z - cz) < 3.5 && p._def.kind === 'wall');

// ── measuring tools ─────────────────────────────────────────────────────────────────────────────────────────────
// sampled model vertices (local) per mesh + the snout tip (most forward vertex of the head pivot's meshes, head-local)
const probe = (c) => {
  const g = c.model.group; g.updateMatrixWorld(true);
  const meshes = [];
  g.traverse((o) => { if (o.isMesh && o.geometry && o.geometry.attributes.position) { const a = o.geometry.attributes.position, n = a.count, k = Math.max(1, Math.floor(n / 220)), v = []; for (let i = 0; i < n; i += k) v.push(a.getX(i), a.getY(i), a.getZ(i)); meshes.push({ m: o, v }); } });
  const head = g.getObjectByName('head'), w = new V3(), gl = new V3();
  let best = -1e9, tip = null;
  head.traverse((o) => { if (!o.isMesh) return; const a = o.geometry.attributes.position; for (let i = 0; i < a.count; i++) { w.set(a.getX(i), a.getY(i), a.getZ(i)).applyMatrix4(o.matrixWorld); gl.copy(w); g.worldToLocal(gl); if (gl.z > best) { best = gl.z; tip = head.worldToLocal(w.clone()); } } });
  return { c, meshes, head, tip, w: new V3() };
};
const snout = (pr, out) => { pr.c.model.group.updateMatrixWorld(true); return pr.head.localToWorld(out.copy(pr.tip)); };
// penetration depth of a world point into a structure box (piece-local, like BLD_pushBox), 0 if outside
const boxDepth = (pt, p, b, y0, y1) => {
  const dx = pt.x - p.pos.x, dz = pt.z - p.pos.z;
  const lx = dx * p._c - dz * p._s - b[0], lz = dx * p._s + dz * p._c - b[1], ly = pt.y - p.pos.y;
  if (ly < y0 || ly > y1) return 0;
  const ox = b[2] - Math.abs(lx), oz = b[3] - Math.abs(lz);
  return ox > 0 && oz > 0 ? Math.min(ox, oz) : 0;
};
const pieceDepth = (pt, p) => {
  const d = p._def; let m = 0;
  if (d.boxes) for (const b of d.boxes) m = Math.max(m, boxDepth(pt, p, b, d.y0, d.y1));
  if (d.door && p._doorT < 0.5) m = Math.max(m, boxDepth(pt, p, d.door, d.y0, 2.2));
  return m;
};
// deepest point of the animal's body (all sampled vertices + snout tip) inside any of `pieces`; inHut: a point inside the hut
const bodyDepth = (pr, pieces, hutIn) => {
  const g = pr.c.model.group; g.updateMatrixWorld(true);
  let worst = 0, inside = 0, wn = ''; const w = pr.w;
  const test = (pt, nm) => { for (const p of pieces) { const d = pieceDepth(pt, p); if (d > worst) { worst = d; const l = g.worldToLocal(pt.clone()); wn = nm + '@' + [l.x, l.y, l.z].map((v) => v.toFixed(2)).join(','); } } if (hutIn && Math.abs(pt.x - cx) < 1.86 && Math.abs(pt.z - cz) < 1.86 && pt.y > top - 0.05) inside++; };
  for (const e of pr.meshes) { const M = e.m.matrixWorld, v = e.v; for (let i = 0; i < v.length; i += 3) { w.set(v[i], v[i + 1], v[i + 2]).applyMatrix4(M); test(w, e.m.name); } }
  test(snout(pr, w), 'snout');
  return { worst, inside, wn };
};
// creature damage on the player, and whether the line head → player chest was free of structures at that moment
const HITS = [];
let simT = 0;
const origDP = CB.damagePlayer.bind(CB);
CB.damagePlayer = (amt, src) => {
  if (src && src.species) {
    let clear = true;
    const pr = src.__pr;
    if (pr) { const s = snout(pr, new V3()), dx = P.pos.x - s.x, dy = P.pos.y + 1 - s.y, dz = P.pos.z - s.z, L = Math.hypot(dx, dy, dz); if (L > 0.3 && B.raycast(s.x, s.y, s.z, dx / L, dy / L, dz / L, L) < L) clear = false; }
    HITS.push({ t: +simT.toFixed(2), sp: src.species, id: src.id, clear, amt: +(+amt).toFixed(1) });
  }
  return origDP(amt, src);
};
const insideHut = (x, z) => Math.abs(x - cx) < 2.1 && Math.abs(z - cz) < 2.1;
// one simulated run: steps of 1/30 s (or dt), per frame: body depth, motion statistics
const run = (c, secs, pieces, hutIn, until, dt) => {
  const DT = dt || 1 / 30;
  const pr = c.__pr || (c.__pr = probe(c));
  const st = { frames: 0, worst: 0, worstAt: null, inside: 0, rev: 0, yawJumps: 0, maxStep: 0, gnaws: 0, blockedT: 0, gaveUp: false, maxSightT: 0 };
  const origPlay = c.model.play; c.model.play = (a, d) => { if (a === 'attack' && c.gnawing) st.gnaws++; return origPlay(a, d); };
  let lx = c.pos.x, lz = c.pos.z, vx = 0, vz = 0, ly = c.yaw, wasT = false;
  for (let f = 0; f < Math.round(secs / DT); f++) {
    keep(); G.loop.step(DT); simT += DT; st.frames++;
    if (!c.alive) break;
    const bd = bodyDepth(pr, pieces, hutIn);
    if (bd.worst > st.worst) { st.worst = bd.worst; st.worstAt = { f, part: bd.wn, lunge: c._bpiv ? +c._bpiv.position.z.toFixed(3) : null, speed: +c.speed.toFixed(2), state: c.state, sub: c.sub, gnaw: c.gnawing, x: +(c.pos.x - cx).toFixed(2), z: +(c.pos.z - cz).toFixed(2), yaw: +c.yaw.toFixed(2), sN: c._structNear(), be: c.bodyE, scl: c.scl, py: +c.pos.y.toFixed(2), gy: +c.groundY.toFixed(2), top: +top.toFixed(2), reach: (() => { const t = snout(pr, new V3()); return +((t.x - c.pos.x) * Math.sin(c.yaw) + (t.z - c.pos.z) * Math.cos(c.yaw)).toFixed(3); })(), door: +door._doorT.toFixed(2) }; }
    st.inside += bd.inside;
    const nx = c.pos.x - lx, nz = c.pos.z - lz, m = Math.hypot(nx, nz);
    if (m > 0.01 && Math.hypot(vx, vz) > 0.01 && nx * vx + nz * vz < 0) st.rev++;
    st.maxStep = Math.max(st.maxStep, m);
    let dy = c.yaw - ly; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI;
    if (Math.abs(dy) > 0.25) st.yawJumps++;
    vx = nx; vz = nz; lx = c.pos.x; lz = c.pos.z; ly = c.yaw;
    if (c.sightBlk && c.target) st.blockedT += DT;
    st.maxSightT = Math.max(st.maxSightT, c.sightT);
    if (c.target) wasT = true; else if (wasT && st.blockedT > 12) st.gaveUp = true;
    if (until && until(c)) break;
  }
  c.model.play = origPlay;
  st.worst = +st.worst.toFixed(3); st.blockedT = +st.blockedT.toFixed(1); st.maxStep = +st.maxStep.toFixed(3); st.maxSightT = +st.maxSightT.toFixed(1);
  st.secs = +(st.frames * DT).toFixed(1);
  return st;
};
// several animals at once (a pack), steps of dt: deepest body point, frames with a body part inside the hut, hits
const runMany = (cs, secs, pieces, dt) => {
  for (const c of cs) c.__pr = c.__pr || probe(c);
  const st = { worst: 0, worstAt: null, inside: 0, hits: 0, frames: 0 };
  const h0 = HITS.length;
  for (let f = 0; f < Math.round(secs / dt); f++) {
    keep(); P.hp = P.attr.maxHp; G.loop.step(dt); simT += dt; st.frames++;
    for (const c of cs) {
      if (!c.alive) continue;
      const bd = bodyDepth(c.__pr, pieces, true);
      if (bd.worst > st.worst) { st.worst = bd.worst; st.worstAt = { f, id: c.id, alpha: c.alpha, part: bd.wn, x: +(c.pos.x - cx).toFixed(2), z: +(c.pos.z - cz).toFixed(2) }; }
      if (bd.inside) st.inside++;
    }
  }
  st.hits = HITS.length - h0; st.worst = +st.worst.toFixed(3);
  return st;
};
// screenshot with the full walls standing (the cutaway folds them down while the player is inside the hut)
const fullWalls = (on) => { B.cutawayAuto = !on; for (let i = 0; i < 45; i++) { keep(); G.loop.step(1 / 30); } };
const shotFrom = async (name, ex, ey, ez, tx, ty, tz) => {
  G.state.paused = true; const cam = G.camera; cam.position.set(ex, ey, ez); cam.lookAt(tx, ty, tz); cam.updateMatrixWorld();
  await shot(name); G.state.paused = false; step(1);
};
const spawnAt = (species, x, z, opts) => { const c = CR.spawn(species, x, z, opts || {}); if (c) { c.calmT = 0; c.target = null; } return c; };
const kill = (c) => { if (c && c.alive) CR.damage(c, 1e9, {}); step(2); };

// ── 1. wolf vs the closed hut (player inside) ───────────────────────────────────────────────────────────────────
G.debug.tp(cx, cz); step(10);
P.hp = P.attr.maxHp;
ok('player stands inside the hut on the deck', insideHut(P.pos.x, P.pos.z) && P.pos.y > top - 0.1, { dx: P.pos.x - cx, dz: P.pos.z - cz, y: P.pos.y, top });
{
  const wolf = spawnAt('wolf', cx + 1.5, cz - 8);
  const hp0 = P.hp, h0 = HITS.length;
  R.wolf = run(wolf, 38, HUT, true);
  R.wolf.hits = HITS.slice(h0); R.wolf.hpLost = +(hp0 - P.hp).toFixed(1);
  R.wolf.end = { x: +(wolf.pos.x - cx).toFixed(2), z: +(wolf.pos.z - cz).toFixed(2), state: wolf.state, target: wolf.target === 'player' ? 'player' : (wolf.target ? 'creature' : null) };
  ok('wolf: no part of the body (snout included) enters a wall / closed door by more than 5 cm', R.wolf.worst <= 0.05, R.wolf);
  ok('wolf: never inside the closed hut', R.wolf.inside === 0, R.wolf.inside);
  ok('wolf: no damage to the player through the wall', R.wolf.hits.length === 0 && R.wolf.hpLost <= 0, R.wolf.hits);
  ok('wolf: ends outside', !insideHut(wolf.pos.x, wolf.pos.z), R.wolf.end);
  ok('wolf: was really blocked at the hut (hunting the player behind timber)', R.wolf.blockedT > 10, R.wolf.blockedT);
  ok('wolf: no wild jitter (few reversals, no yaw jumps, no pops)', R.wolf.rev < R.wolf.secs * 1.5 && R.wolf.yawJumps <= 3 && R.wolf.maxStep < 0.6, { rev: R.wolf.rev, yawJumps: R.wolf.yawJumps, maxStep: R.wolf.maxStep });
  ok('wolf: gnawed / scratched at the wall while blocked', R.wolf.gnaws >= 1, R.wolf.gnaws);
  ok('wolf: lost interest after 20-30 s of being blocked', R.wolf.gaveUp, { gaveUp: R.wolf.gaveUp, maxSightT: R.wolf.maxSightT });
  // screenshot from outside: put the wolf at the wall again for the picture
  wolf.calmT = 0; wolf.target = 'player'; wolf.state = 'chase'; wolf.sub = '';
  const rs = run(wolf, 6, HUT, true, (c) => c.gnawing && c.speed < 0.1);
  R.wolfShotState = { gnawing: wolf.gnawing, worst: rs.worst, x: +(wolf.pos.x - cx).toFixed(2), z: +(wolf.pos.z - cz).toFixed(2) };
  fullWalls(true);
  R.wolfShotState.wallsFull = HUT.every((p) => !(p._cut > 0.01));
  { const ax = wolf.pos.x - cx, az = wolf.pos.z - cz, L = Math.hypot(ax, az) || 1, ox = ax / L, oz = az / L, sx = oz, sz = -ox;
    await shotFrom('g2-wolf-at-wall', wolf.pos.x + ox * 3.2 + sx * 3.4, top + 2.6, wolf.pos.z + oz * 3.2 + sz * 3.4, wolf.pos.x - ox * 0.4, wolf.pos.y + 0.7, wolf.pos.z - oz * 0.4); }
  fullWalls(false);

  // ── 2. open the door: a way in → the wolf comes in and bites ─────────────────────────────────────────────────
  B._toggleDoor(door); step(30);
  ok('door is open', door.open && door._doorT > 0.9, door._doorT);
  wolf.calmT = 0; wolf.sightT = 0; if (wolf.pack) wolf.pack.howlCd = 30;
  wolf.target = 'player'; wolf.state = 'chase'; wolf.sub = ''; wolf.chaseT = 0;
  const h1 = HITS.length, hp1 = P.hp;
  const pieces2 = HUT;
  R.wolfDoor = run(wolf, 30, pieces2, false, () => HITS.length > h1);
  R.wolfDoor.hits = HITS.slice(h1);
  R.wolfDoor.end = { x: +(wolf.pos.x - cx).toFixed(2), z: +(wolf.pos.z - cz).toFixed(2), state: wolf.state };
  ok('open door: the wolf gets in and damages the player', R.wolfDoor.hits.length >= 1 && P.hp < hp1, R.wolfDoor);
  ok('open door: every hit had a free line head → player', HITS.every((h) => h.clear), HITS.filter((h) => !h.clear));
  ok('open door: still no body part in the walls / door frame', R.wolfDoor.worst <= 0.05, R.wolfDoor.worstAt);
  kill(wolf);
  P.hp = P.attr.maxHp;
  B._toggleDoor(door); step(30);
}

// ── 3. alpha wolf and bear against the closed hut ───────────────────────────────────────────────────────────────
for (const [name, species, opts, dz] of [['alpha', 'wolf', { alpha: true }, -8], ['bear', 'bear', {}, -7]]) {
  G.debug.tp(cx, cz); step(5); P.hp = P.attr.maxHp;
  const c = spawnAt(species, cx - 1, cz + dz, opts);
  if (species === 'bear') { c.warnCd = 0; }
  const h0 = HITS.length, hp0 = P.hp;
  R[name] = run(c, 28, HUT, true);
  R[name].hits = HITS.slice(h0); R[name].hpLost = +(hp0 - P.hp).toFixed(1);
  ok(name + ': body stays out of the walls (<= 5 cm)', R[name].worst <= 0.05, R[name]);
  ok(name + ': never inside the closed hut, no damage through the wall', R[name].inside === 0 && R[name].hits.length === 0 && R[name].hpLost <= 0, R[name]);
  ok(name + ': was blocked at the hut for a while', R[name].blockedT > 5, R[name].blockedT);
  if (name === 'bear') {
    c.target = 'player'; c.state = 'chase'; c.sub = ''; c.calmT = 0;
    run(c, 6, HUT, true, (k) => k.gnawing && k.speed < 0.1);
    fullWalls(true);
    const ax = c.pos.x - cx, az = c.pos.z - cz, L = Math.hypot(ax, az) || 1, ox = ax / L, oz = az / L;
    await shotFrom('g2-bear-at-wall', c.pos.x + ox * 4 + oz * 4, top + 3.2, c.pos.z + oz * 4 - ox * 4, c.pos.x, c.pos.y + 1, c.pos.z);
    fullWalls(false);
  }
  kill(c);
}

// ── 3b. a pack (3 wolves + an alpha) against the closed hut at 20 fps (dt 0.05: turning + stepping next to the wall) ──
{
  G.debug.tp(cx, cz); step(5); P.hp = P.attr.maxHp;
  const a = spawnAt('wolf', cx + 2, cz - 9), ws = [a, spawnAt('wolf', cx - 2, cz - 9, { pack: a.pack }), spawnAt('wolf', cx + 7, cz + 1, { pack: a.pack }), spawnAt('wolf', cx - 8, cz + 3, { alpha: true })];
  R.pack20 = runMany(ws, 30, HUT, 0.05);
  ok('pack at dt 0.05: no body part in the walls (<= 5 cm), nobody inside, no damage', R.pack20.worst <= 0.05 && R.pack20.inside === 0 && R.pack20.hits === 0, R.pack20);
  ws.forEach(kill);
}

// ── 4. a palisade line against a charging boar ──────────────────────────────────────────────────────────────────
{
  const sp2 = flatSpot(['meadow', 'beach', 'forest'], { x: cx, z: cz }, 26, 120, 16, 8);
  ok('second flat spot', !!sp2, sp2);
  const px = sp2.x, pz = sp2.z;
  const pal = [];
  for (let i = -2; i <= 2; i++) pal.push(B._addPiece('palisade', px + i * 4, W.getHeight(px + i * 4, pz), pz, 0));
  G.events.emit('structuresChanged'); step(3);
  ok('palisade line placed', pal.every((p) => !!p), pal.length);
  // the player stands in front of the palisade; once the boar's charge is under way he steps behind it (teleport)
  G.debug.tp(px + 0.3, pz + 3); step(5); clearWild(60); P.hp = P.attr.maxHp;
  const boar = spawnAt('boar', px + 0.5, pz + 13);
  boar.target = 'player'; boar.state = 'chase'; boar.sub = ''; boar.chaseT = 0; boar.chargeCd = 0;
  const h0 = HITS.length;
  let charged = false, behind = false, chargeAtWall = 0;
  R.boar = run(boar, 16, pal, false, (b) => {
    if (b.sub === 'charge') { charged = true; if (!behind) { behind = true; G.debug.tp(px + 0.3, pz - 2.4); } }
    if (behind && b.sub === 'charge' && Math.abs(b.pos.z - pz) < 1.6) chargeAtWall++;
    return false;
  });
  R.boar.hits = HITS.slice(h0); R.boar.charged = charged; R.boar.chargeAtWall = chargeAtWall; R.boar.z = +(boar.pos.z - pz).toFixed(2);
  ok('boar: charged (towards the player, who then stood behind the palisade)', charged && behind, R.boar);
  ok('boar: no part of the body inside the palisade (<= 5 cm)', R.boar.worst <= 0.05, R.boar);
  ok('boar: every hit on the player had a free line (only round the palisade)', R.boar.hits.every((h) => h.clear), R.boar.hits);
  kill(boar);
  for (const p of pal) B._removePiece ? B._removePiece(p) : null;
  G.events.emit('structuresChanged'); step(2);
}

// ── 5. a companion follows through the open door (in and out) ───────────────────────────────────────────────────
{
  B._toggleDoor(door); step(30);
  G.debug.tp(cx, cz); step(5);
  const tw = CR.spawn('wolf', cx + 0.5, cz - 7, { tamed: true, mode: 'follow' });
  ok('companion spawned', !!tw && tw.tamed, tw && tw.mode);
  let tIn = -1;
  const st = run(tw, 20, HUT, false, (c) => { if (Math.abs(c.pos.x - cx) < 1.7 && Math.abs(c.pos.z - cz) < 1.7) { tIn = 1; return true; } return false; });
  R.follow = { in: tIn > 0, secs: st.secs, worst: st.worst, pos: [+(tw.pos.x - cx).toFixed(2), +(tw.pos.z - cz).toFixed(2)], way: tw.fWay };
  ok('companion comes into the hut through the open door', tIn > 0, R.follow);
  ok('companion: no body part in the walls on the way', st.worst <= 0.05, st.worstAt);
  G.debug.tp(cx + 1, cz + 9); step(5);
  const st2 = run(tw, 20, HUT, false, (c) => Math.hypot(c.pos.x - P.pos.x, c.pos.z - P.pos.z) < 4.5 && !insideHut(c.pos.x, c.pos.z));
  R.followOut = { secs: st2.secs, worst: st2.worst, d: +Math.hypot(tw.pos.x - P.pos.x, tw.pos.z - P.pos.z).toFixed(2), pos: [+(tw.pos.x - cx).toFixed(2), +(tw.pos.z - cz).toFixed(2)], way: tw.fWay, moving: tw.moving, speed: +tw.speed.toFixed(2), blocked: tw.blocked, gap: [+(tw.gapX - cx).toFixed(2), +(tw.gapZ - cz).toFixed(2)], slotK: tw.slotK, state: tw.state, sub: tw.sub, yaw: +tw.yaw.toFixed(2), avoid: tw.avoid, sb: CR.structureBetween(tw, 'player') };
  // (fix: the raw distance — the run stops at hypot < 4.5, and the 2-decimal INFO value rounds 4.4996 up to 4.5)
  ok('companion follows back out through the door', !insideHut(tw.pos.x, tw.pos.z) && Math.hypot(tw.pos.x - P.pos.x, tw.pos.z - P.pos.z) < 4.5, R.followOut);
  ok('companion: no body part in the walls on the way out', st2.worst <= 0.05, st2.worstAt);
  // in and out again, the master standing at other spots outside (no deadlock across the doorway)
  R.followTrips = [];
  for (const [ox, oz] of [[6, 6], [-6, 5], [3, 10], [-7, 3]]) {
    G.debug.tp(cx, cz); step(2);
    const a1 = run(tw, 20, HUT, false, (c) => Math.abs(c.pos.x - cx) < 1.7 && Math.abs(c.pos.z - cz) < 1.7);
    G.debug.tp(cx + ox, cz + oz); step(2);
    const a2 = run(tw, 20, HUT, false, (c) => Math.hypot(c.pos.x - P.pos.x, c.pos.z - P.pos.z) < 4.5 && !insideHut(c.pos.x, c.pos.z));
    R.followTrips.push({ o: [ox, oz], in: a1.secs, out: a2.secs, worst: Math.max(a1.worst, a2.worst), done: !insideHut(tw.pos.x, tw.pos.z) && Math.hypot(tw.pos.x - P.pos.x, tw.pos.z - P.pos.z) < 4.5 });
  }
  ok('companion: in and out through the door from 4 more spots, each within 20 s, body out of the timber', R.followTrips.every((t) => t.done && t.in < 19.9 && t.worst <= 0.05), R.followTrips);
  kill(tw);
}

// ── 5b. a tamed bear (0.62 m half width, the opening is 0.65) follows through the door; an alpha bear does not fit ──
{
  // (the master at the back of the hut: the bear — 3.1 m long — has to come right in, its centre well past the door plane)
  G.debug.tp(cx - 0.5, cz - 1.1); step(5);
  const tb = CR.spawn('bear', cx + 0.5, cz + 8, { tamed: true, mode: 'follow' });
  const binF = (c) => Math.abs(c.pos.x - cx) < 1.7 && c.pos.z - cz < 1.3 && c.pos.z - cz > -1.9;
  const s1 = run(tb, 25, HUT, false, binF);
  const bin = binF(tb);
  const posIn = [+(tb.pos.x - cx).toFixed(2), +(tb.pos.z - cz).toFixed(2)];
  G.debug.tp(cx - 1, cz + 9); step(2);
  const s2 = run(tb, 25, HUT, false, (c) => Math.hypot(c.pos.x - P.pos.x, c.pos.z - P.pos.z) < 5 && !insideHut(c.pos.x, c.pos.z));
  R.bearFollow = { fits: tb.fitsDoor, in: bin, tIn: s1.secs, posIn, tOut: s2.secs, worst: Math.max(s1.worst, s2.worst), worstAt: s1.worst >= s2.worst ? s1.worstAt : s2.worstAt, out: !insideHut(tb.pos.x, tb.pos.z) };
  ok('tamed bear follows into the hut through the open door and back out', bin && R.bearFollow.out && s2.secs < 24.9, R.bearFollow);
  ok('tamed bear: no body part in the door frame / walls (<= 5 cm)', R.bearFollow.worst <= 0.05, R.bearFollow);
  kill(tb);
  // a wild alpha bear outside the open door, the player inside: it cannot get in, does no harm and loses interest
  G.debug.tp(cx, cz); step(5); P.hp = P.attr.maxHp;
  const ab = spawnAt('bear', cx + 0.5, cz + 9, { alpha: true }); ab.warnCd = 0;
  const h0 = HITS.length;
  R.alphaBearDoor = run(ab, 45, HUT, true);
  R.alphaBearDoor.fits = ab.fitsDoor; R.alphaBearDoor.hits = HITS.slice(h0); R.alphaBearDoor.end = { state: ab.state, x: +(ab.pos.x - cx).toFixed(2), z: +(ab.pos.z - cz).toFixed(2) };
  ok('alpha bear at the open door: too wide, never inside, no damage, no body part in the timber', !ab.fitsDoor && R.alphaBearDoor.inside === 0 && R.alphaBearDoor.hits.length === 0 && R.alphaBearDoor.worst <= 0.05, R.alphaBearDoor);
  ok('alpha bear at the open door: loses interest (gives up) within 45 s', R.alphaBearDoor.gaveUp || !ab.target, R.alphaBearDoor);
  kill(ab);
  B._toggleDoor(door); step(30);
}

// ── 6. open terrain: a wolf still bites normally ─────────────────────────────────────────────────────────────────
{
  const sp3 = flatSpot(['meadow', 'beach', 'forest'], { x: cx, z: cz }, 40, 160, 10, 6);
  G.debug.tp(sp3.x, sp3.z); step(5); clearWild(60); P.hp = P.attr.maxHp;
  const wolf = spawnAt('wolf', sp3.x + 7, sp3.z + 3);
  const h0 = HITS.length, hp0 = P.hp;
  R.open = run(wolf, 15, [], false, () => HITS.length > h0);
  R.open.hits = HITS.slice(h0);
  ok('open terrain: the wolf attacks and hurts the player', R.open.hits.length >= 1 && P.hp < hp0, R.open);
  kill(wolf);
}
CB.damagePlayer = origDP;
P.hp = P.attr.maxHp;
INFO.R = R;
return done({ dead: P.dead });
