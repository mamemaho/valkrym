// 10. Stability / performance: 10 minutes of simulated play (5 idle + 5 wandering) = 1.25 in-game days
adv(1);
const W = G.world, R = G.renderer, CR = G.creatures;
const mem = () => ({ geo: R.info.memory.geometries, tex: R.info.memory.textures, prog: R.info.programs ? R.info.programs.length : -1, calls: R.info.render.calls, tris: R.info.render.triangles, objs: (() => { let n = 0; G.scene.traverse(() => n++); return n; })(), sceneGeo: (() => { const st = new Set(); G.scene.traverse((o) => { if (o.geometry) st.add(o.geometry); }); return st.size; })(), heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null });
const census = () => { const m = {}; for (const c of CR.list) if (c.alive !== false) m[c.species] = (m[c.species] || 0) + 1; return m; };
const total = (m) => Object.values(m).reduce((a, b) => a + b, 0);
const bad = [];
const checkNaN = (tag) => {
  const chk = (o, name) => { for (const k of ['x', 'y', 'z']) if (!fin(o.pos[k])) { bad.push(tag + ' ' + name + ' pos.' + k + '=' + o.pos[k]); return; } if (o.yaw !== undefined && !fin(o.yaw)) bad.push(tag + ' ' + name + ' yaw'); if (o.hp !== undefined && !fin(o.hp)) bad.push(tag + ' ' + name + ' hp'); };
  chk(P, 'player'); for (const k of ['stamina', 'hunger', 'thirst', 'camYaw', 'camPitch', 'camDist']) if (!fin(P[k])) bad.push(tag + ' player ' + k);
  for (const c of CR.list) { chk(c, c.species + '#' + (c.id || '')); if (c.alive !== false && c.state !== 'dead' && c.pos.y < W.getHeight(c.pos.x, c.pos.z) - 3 && c.pos.y < -3) bad.push(tag + ' ' + c.species + ' below world y=' + c.pos.y.toFixed(1)); if (Math.abs(c.pos.x) > 520 || Math.abs(c.pos.z) > 520) bad.push(tag + ' ' + c.species + ' off map'); }
  for (const b of G.boats.list) chk(b, 'boat');
  const cp = G.camera.position; if (!fin(cp.x) || !fin(cp.y) || !fin(cp.z)) bad.push(tag + ' camera');
};
// warm-up render so lazily created GPU resources exist before the baseline
await frames(3);
const sp = W.spawnPoint;
G.debug.tp(sp.x, sp.z - 30); step(3);
G.debug.setTime(0.3);
G.debug.give('stone_axe', 1); G.debug.give('torch', 1);
await frames(3);
const m0 = mem(), c0 = census();
INFO.start = { mem: m0, creatures: total(c0), census: c0, nodes: W.nodes.length, day: W.day, time: +W.time.toFixed(3) };
const samples = []; let deaths = 0, stepMsSum = 0, stepMsMax = 0, stepN = 0, minCre = 1e9, maxCre = 0;
const runSecs = async (secs, each) => {
  for (let s = 0; s < secs; s++) {
    for (let i = 0; i < 30; i++) { if (each) each(s, i); const t0 = performance.now(); G.loop.step(1 / 30); const d = performance.now() - t0; stepMsSum += d; stepN++; if (d > stepMsMax) stepMsMax = d; }
    if (P.dead) { deaths++; await respawnClick(); }
    if (s % 10 === 9) { checkNaN('t' + s); const n = total(census()); minCre = Math.min(minCre, n); maxCre = Math.max(maxCre, n); }
    if (s % 60 === 59) { await frames(2); const m = mem(); samples.push({ geo: m.geo, tex: m.tex, calls: m.calls, objs: m.objs, cre: total(census()), hp: Math.round(P.hp), time: +W.time.toFixed(2) }); }
  }
};
// ---------- 5 minutes idle (the viking just stands there: survival ticks, night falls, wolves may come)
const idle0 = { x: P.pos.x, z: P.pos.z, hunger: P.hunger, thirst: P.thirst };
await runSecs(300);
INFO.idle = { mem: mem(), creatures: total(census()), deaths, hp: Math.round(P.hp), hunger: Math.round(P.hunger), thirst: Math.round(P.thirst), moved: +dist2(idle0, P.pos).toFixed(2), time: +W.time.toFixed(3), day: W.day };
ok('idle 5 min: no loop errors, no NaN', G.loop.errors.length === 0 && bad.length === 0, { errors: G.loop.errors, bad: bad.slice(0, 5) });
INFO.idle.drain = { hunger: +(idle0.hunger - P.hunger).toFixed(1), thirst: +(idle0.thirst - P.thirst).toFixed(1) };
ok('idle 5 min: survival drained as designed (hunger -36..-45 with cold nights, thirst -50) or death handled', deaths > 0 || (INFO.idle.drain.hunger > 34 && INFO.idle.drain.hunger < 46 && Math.abs(INFO.idle.drain.thirst - 50) < 2), INFO.idle);
await shot('s10-after-idle');
// ---------- 5 minutes wandering (W held, turns every few seconds, sprint and jumps, avoids deep water like a player would)
G.debug.heal();
let seed = 12345; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
let seenDeaths = deaths, travelled = 0, last = { x: P.pos.x, z: P.pos.z }, maxSpeed = 0, swimT = 0, turnAt = 0, biomes = {};
keyDown('KeyW');
await runSecs(300, (s, i) => {
  if (i === 0) {
    const d = dist2(last, P.pos); if (deaths > seenDeaths) { seenDeaths = deaths; } else { travelled += d; if (d > maxSpeed) maxSpeed = d; } last = { x: P.pos.x, z: P.pos.z };
    biomes[W.getBiome(P.pos.x, P.pos.z)] = (biomes[W.getBiome(P.pos.x, P.pos.z)] || 0) + 1;
    if (P.swimming) swimT++;
    if (P.hunger < 30 || P.thirst < 30) { P.hunger = 100; P.thirst = 100; }                    // "ate and drank" – starvation is scenario 2
    const ax = P.pos.x + Math.sin(P.camYaw) * 10, az = P.pos.z + Math.cos(P.camYaw) * 10;
    if (s >= turnAt || W.getHeight(ax, az) < 0.4 || Math.abs(ax) > 430 || Math.abs(az) > 430) {
      // pick a new heading that leads over land
      for (let k = 0; k < 12; k++) { const a = rnd() * Math.PI * 2; const x = P.pos.x + Math.sin(a) * 14, z = P.pos.z + Math.cos(a) * 14; if (W.getHeight(x, z) > 0.8 && Math.abs(x) < 430 && Math.abs(z) < 430) { P.camYaw = a; break; } }
      turnAt = s + 4 + Math.floor(rnd() * 8);
    }
    if (s % 20 === 5) keyDown('ShiftLeft'); if (s % 20 === 11) keyUp('ShiftLeft');
    if (s % 13 === 7) keyDown('Space'); if (s % 13 === 8) keyUp('Space');
    if (s % 37 === 20) { mouseEv('mousedown', 0); } if (s % 37 === 21) { mouseEv('mouseup', 0); }
  }
});
keyUp('KeyW'); keyUp('ShiftLeft'); keyUp('Space'); mouseEv('mouseup', 0); step(2);
await frames(3);
const m1 = mem(), c1 = census();
INFO.wander = { travelled: Math.round(travelled), maxSpeed: +maxSpeed.toFixed(1), swimSecs: swimT, biomes, deaths, hp: Math.round(P.hp) };
INFO.end = { mem: m1, creatures: total(c1), census: c1, day: W.day, time: +W.time.toFixed(3) };
INFO.samples = samples;
INFO.perf = { steps: stepN, stepMsAvg: +(stepMsSum / stepN).toFixed(3), stepMsMax: +stepMsMax.toFixed(1), fpsHeadless: +G.loop.fps.toFixed(1) };
INFO.creatureRange = [minCre, maxCre];
ok('10 min: no loop errors', G.loop.errors.length === 0, G.loop.errors);
ok('10 min: no NaN / runaway positions (player, every creature, boats, camera)', bad.length === 0, bad.slice(0, 8));
ok('wandered a real distance over land', travelled > 600 && maxSpeed < 12, INFO.wander);
ok('player ends on/above the terrain', P.pos.y >= W.getHeight(P.pos.x, P.pos.z) - 0.2 || P.swimming, { y: P.pos.y, h: W.getHeight(P.pos.x, P.pos.z) });
ok('creature population stable (within +-15 % of the start, night wolves included)', minCre >= total(c0) * 0.85 && maxCre <= total(c0) * 1.15 + 6, { start: total(c0), range: [minCre, maxCre], end: total(c1) });
ok('every wild species still present', Object.keys(c0).every((k) => (c1[k] || 0) >= 1), { c0, c1 });
// leak check: compare the last minutes against the first minutes (same kind of scene), allow lazily created assets
const first = samples[0], lastS = samples[samples.length - 1];
// info.memory.geometries counts geometries uploaded so far (lazily, on first draw), so it climbs while new map sectors /
// species come into view. A leak = uploaded geometries that are no longer referenced by the scene.
ok('GPU geometries: no leak (uploaded <= geometries referenced by the scene, scene set stable)', m1.geo <= m1.sceneGeo + 3 && m1.sceneGeo <= m0.sceneGeo + 6, { uploaded: [m0.geo, m1.geo], inScene: [m0.sceneGeo, m1.sceneGeo], series: samples.map((x) => x.geo) });
ok('GPU textures not growing', m1.tex <= m0.tex + 6, { start: m0.tex, end: m1.tex, series: samples.map((x) => x.tex) });
ok('scene graph not growing', m1.objs <= m0.objs * 1.1 + 40, { start: m0.objs, end: m1.objs, series: samples.map((x) => x.objs) });
ok('draw calls reported and sane', m1.calls > 20 && m1.calls < 1200 && samples.every((x) => x.calls > 20 && x.calls < 1200), samples.map((x) => x.calls));
ok('simulation step is cheap (avg < 4 ms)', stepMsSum / stepN < 4, INFO.perf);
ok('state clean at the end', !G.state.menuOpen && !G.state.paused);
await shot('s10-end');
return done();
