// helper: build an N×M hut quickly with real build-mode placement (aimAt + RMB) at a spot; returns {F:[], walls:[], door, roofs:[]}
const B = G.building, W = G.world, sp = W.spawnPoint;
const setup = () => { G.debug.unlockAll(); for (const [id, n] of [['wood', 900], ['stone', 300], ['fiber', 300], ['hide', 60], ['flint', 40], ['iron_ingot', 30], ['raw_meat', 20]]) { const h = G.inv.count(id); if (h < n) G.debug.give(id, n - h); } P.attr.carry = 50000; };
const findSpot = (dMin = 20) => { for (let d = dMin; d < 160; d += 3) for (const ox of [0, 8, -8, 16, -16, 24, -24]) { const x = sp.x + ox, z = sp.z - d; if (W.getBiome(x, z) === 'meadow' && W.getHeight(x, z) > 1.5 && !W.nodesNear(x, z, 12).some((n) => n.solid)) return { x, z }; } return null; };
const buildHut = (spot, nx, nz, opts = {}) => {
  const res = { F: [], walls: [], roofs: [], door: null, fails: [] };
  G.debug.tp(spot.x, spot.z + 5); step(3);
  if (!B.active) key('KeyB');
  B.select('foundation'); let g = 0; while (B.rotStep !== 0 && g++ < 16) key('KeyR');
  const put = (id, x, z) => { B.select(id); aimAt(x, z); step(2); const n = B.pieces.length; click(2); const p = B.pieces.length > n ? B.pieces[B.pieces.length - 1] : null; if (!p) res.fails.push(id + '@' + (x - spot.x).toFixed(1) + ',' + (z - spot.z).toFixed(1) + ':' + B.ghostReason); return p; };
  const F0 = put('foundation', spot.x, spot.z); res.F.push(F0);
  const cell = (i, k) => ({ x: F0.pos.x + 4 * i, z: F0.pos.z - 4 * k });
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) { if (!i && !k) continue; const c = cell(i, k); G.debug.tp(c.x, c.z + 5.5 + (k ? 0 : 0)); step(2); if (!B.active) key('KeyB'); const src = i ? cell(i - 1, k) : cell(i, k - 1); const f = put('foundation', (c.x + src.x) / 2 + (c.x - src.x) * 0.2, (c.z + src.z) / 2 + (c.z - src.z) * 0.2); if (f) res.F.push(f); }
  // perimeter walls
  const edges = [];
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) { const c = cell(i, k); if (k === 0) edges.push({ x: c.x, z: c.z + 2, ox: 0, oz: 1, south: true, i }); if (k === nz - 1) edges.push({ x: c.x, z: c.z - 2, ox: 0, oz: -1 }); if (i === 0) edges.push({ x: c.x - 2, z: c.z, ox: -1, oz: 0 }); if (i === nx - 1) edges.push({ x: c.x + 2, z: c.z, ox: 1, oz: 0 }); }
  for (const e of edges) { G.debug.tp(e.x + e.ox * 3.5, e.z + e.oz * 3.5); step(2); if (!B.active) key('KeyB'); const id = e.south && e.i === 0 ? 'doorframe' : (opts.window && e.ox === 1 ? 'wall_window' : 'wall'); if (opts.skipWall && opts.skipWall(e)) continue; const w = put(id, e.x + e.ox * 0.5, e.z + e.oz * 0.5); if (w) { res.walls.push(w); if (id === 'doorframe') res.door = w; } }
  res.cell = cell; res.edges = edges; res.put = put;
  if (opts.roof !== false) {
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) { const c = cell(i, k); const south = k < nz / 2; G.debug.tp(c.x, south ? cell(i, 0).z + 5 : cell(i, nz - 1).z - 5); step(2); if (!B.active) key('KeyB'); B.select('roof'); const want = opts.sameDir ? 0 : (south ? 0 : 2); let g2 = 0; while (B.roofDir !== want && g2++ < 4) key('KeyR'); const r = put('roof', c.x, c.z); if (r) res.roofs.push(r); }
  }
  if (B.active) key('KeyB');
  return res;
};
// extra helpers for the creature audit (real-input bots; no teleports/heals inside the measured phases)
const tick = () => G.loop.step(1 / 30);
const walkTo = (getTarget, stopDist, maxT, sprint, onTick) => {
  let t = 0; keyDown('KeyW'); if (sprint) keyDown('ShiftLeft');
  while (t < maxT) {
    const tg = getTarget(); if (!tg) break;
    const d = Math.hypot(tg.x - P.pos.x, tg.z - P.pos.z);
    if (d <= stopDist) break;
    P.camYaw = Math.atan2(tg.x - P.pos.x, tg.z - P.pos.z);
    tick(); t += 1 / 30;
    if (onTick && onTick(t) === false) break;
    if (P.dead) break;
  }
  keyUp('KeyW'); if (sprint) keyUp('ShiftLeft'); tick();
  return t;
};
const lead = (c, flight) => ({ x: c.pos.x + Math.sin(c.yaw) * c.speed * flight, y: c.pos.y + c.def.height * 0.55, z: c.pos.z + Math.cos(c.yaw) * c.speed * flight });
// one real bow shot at creature c (camera aim + LMB, re-aim during the draw), then run `secs` of game time
const shootAt = (c, secs = 0.5) => {
  const aimNow = () => { const d = dist2(c.pos, P.pos), L = lead(c, d / 45); aim3(L.x, L.y, L.z); };
  aimNow();
  mouseEv('mousedown', 0); tick(); mouseEv('mouseup', 0);
  for (let i = 0; i < 9 && !P.dead; i++) tick();
  if (!P.dead) aimNow();
  let t = 0; while (t < secs && !P.dead) { tick(); t += 1 / 30; }
};
const r1 = (v) => Math.round(v * 10) / 10;
const cstate = (c) => ({ st: c.state, sub: c.sub, hp: Math.round(c.hp), tor: Math.round(c.torpor), d: r1(dist2(c.pos, P.pos)), tgt: c.target === 'player' ? 'P' : (c.target ? 'C' : '-') });
