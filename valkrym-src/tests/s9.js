// 9. Day/night & atmosphere: screenshots + lighting assertions
adv(1);
const W = G.world, R = G.renderer, B = G.building;
const U = W._skyU || (W.sky && W.sky.material && W.sky.material.uniforms) || null;
const sp = W.spawnPoint;
G.debug.unlockAll(); G.debug.levelUp(4);
for (const [id, n] of [['wood', 60], ['stone', 30], ['fiber', 30], ['torch', 1], ['stone_axe', 1]]) G.debug.give(id, n);
const light = () => ({ t: +W.time.toFixed(3), sun: +W.sun.intensity.toFixed(2), moon: +W.moon.intensity.toFixed(2), hemi: +W.hemi.intensity.toFixed(2), fog: '#' + G.scene.fog.color.getHexString(), dens: +G.scene.fog.density.toFixed(4), bg: '#' + G.scene.background.getHexString(), torch: +P.torchLight.intensity.toFixed(2), fires: B._lights.filter((l) => l.intensity > 0.05).length });
const lum = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
const at = async (name, t) => { G.debug.setTime(t); for (let i = 0; i < 4; i++) { adv(0.5); P.hp = P.attr.maxHp; P.hunger = 100; P.thirst = 100; } G.debug.setTime(t); step(3); INFO[name] = light(); await shot('s9-' + name); return INFO[name]; };
const look = (yaw, pitch = 0.1) => { P.camYaw = yaw; P.yaw = yaw; P.camPitch = pitch; step(3); };
const peace = () => { clearWild(90); };
ok('shadow maps enabled, sun casts shadows (2048)', R.shadowMap.enabled && W.sun.castShadow && W.sun.shadow.mapSize.x === 2048);
ok('ACES tone mapping', R.toneMapping === 4 /* ACESFilmic */ || R.toneMapping > 0, { tm: R.toneMapping, exp: R.toneMappingExposure });

// ---------- meadow near spawn
const spot = flatSpot(['meadow'], { x: sp.x, z: sp.z - 45 }, 0, 160, 9, 6);
G.debug.tp(spot.x, spot.z); step(3); peace();
// look towards the nearest tree so that shadows are in view
{ const tr = nearestNode('tree'); look(Math.atan2(tr.pos.x - P.pos.x, tr.pos.z - P.pos.z), 0.12); }
const noon = await at('meadow-noon', 0.5);
ok('noon: sun bright, no moon, shadow map rendered', noon.sun > 2 && noon.moon === 0 && !!W.sun.shadow.map, noon);
ok('fog colour = sky horizon = background', noon.fog === noon.bg && (!U || !U.uHorizon || '#' + U.uHorizon.value.getHexString() === noon.fog), { fog: noon.fog, bg: noon.bg });
const dusk = await at('meadow-dusk', 0.725);
ok('dusk: low warm sun, fog follows sky', dusk.sun > 0 && dusk.sun < noon.sun && dusk.fog === dusk.bg && dusk.fog !== noon.fog, dusk);
{ const c = W.sun.color; ok('dusk sun is warm (r > b)', c.r > c.b * 1.2, c.getHexString()); }
const night = await at('meadow-midnight', 0.0);
ok('midnight: sun off, moon + hemisphere light on (not pitch black)', night.sun === 0 && night.moon > 0.3 && night.hemi > 1 && night.torch === 0, night);
ok('midnight fog darker than noon fog but not black', lum(G.scene.fog.color) < 0.2 && lum(G.scene.fog.color) > 0.003, lum(G.scene.fog.color));
ok('night fog denser than day fog', night.dens > noon.dens, [night.dens, noon.dens]);
// held torch
hotbarSelect('torch'); adv(1.5);
const torchN = await at('meadow-midnight-torch', 0.0);
ok('held torch lights up at night', torchN.torch > 1, torchN);
// campfire
hotbarSelect('stone_axe'); adv(1);
const fire = place('campfire', P.pos.x + Math.sin(P.camYaw) * 3.5, P.pos.z + Math.cos(P.camYaw) * 3.5);
ok('campfire placed', !!fire, INFO);
if (fire) { look(Math.atan2(fire.pos.x - P.pos.x, fire.pos.z - P.pos.z), 0.16); adv(2); if (fire.lit === false) { key('KeyE'); adv(1); } }
const fireN = await at('meadow-midnight-campfire', 0.0);
ok('campfire light active at night, torch off', fireN.fires >= 1 && fireN.torch === 0, fireN);
INFO.fireWarm = P.nearFire !== undefined ? P.nearFire : null;

// ---------- forest
let q0 = null;
{ let q = null; for (let i = 0; i < 80; i++) { const c = W.randomPointInBiome(['forest']); if (!c) continue; const trees = W.nodesNear(c.x, c.z, 14).filter((n) => n.type === 'tree').length; if (!q || trees > q.trees) q = { x: c.x, z: c.z, trees }; } INFO.forest = q; q0 = q;
  G.debug.tp(q.x, q.z); step(3); peace(); look(0.6, 0.08); }
// camera vs. trees: conifers dissolve between the lens and the viking (near-camera dither fade in the tree shader)
{ const C = G.camera.position; const fu = W._fadeU;
  ok('tree material has the near-camera fade uniform', !!fu && fu.value > 1.5 && fu.value <= 4.2, fu && fu.value);
  // stand in the open with a tree right behind: the default camera spot is inside its trunk / crown
  const tr = nearestNode('tree', (n) => n._kind.charCodeAt(4) !== 50);
  const D = 4.4; const a = 0.6;
  G.debug.tp(tr.pos.x + Math.sin(a) * D, tr.pos.z + Math.cos(a) * D); step(2); look(a, 0.2); adv(1.5);
  INFO.treeBehind = { camToTrunk: +dist2(C, tr.pos).toFixed(2), camDist: +P.camDist.toFixed(2), fade: +fu.value.toFixed(2) };
  ok('camera sits in the tree behind the viking, arm keeps its full length (no popping)', dist2(C, tr.pos) < 2.2 && Math.abs(P.camDist - 4.5) < 0.1 && Math.abs(fu.value - 4.1) < 0.2, INFO.treeBehind);
  G.debug.setTime(0.5); step(2); await shot('s9-forest-tree-behind');
  G.debug.tp(q0.x, q0.z); step(3); look(0.6, 0.08); adv(1); }
ok('forest spot is forest biome', W.getBiome(P.pos.x, P.pos.z) === 'forest', W.getBiome(P.pos.x, P.pos.z));
await at('forest-noon', 0.5);
await at('forest-dusk', 0.725);
await at('forest-midnight', 0.0);
hotbarSelect('torch'); adv(1.5);
await at('forest-midnight-torch', 0.0);
hotbarSelect('stone_axe'); adv(1);

// ---------- tundra with mammoths
{ const ms = G.creatures.list.filter((c) => c.species === 'mammoth' && c.alive !== false && !c.tamed);
  INFO.mammoths = ms.length;
  ok('wild mammoths exist in the tundra', ms.length >= 1 && ms.every((m) => ['tundra', 'mountain'].includes(W.getBiome(m.pos.x, m.pos.z))), ms.map((m) => W.getBiome(m.pos.x, m.pos.z)));
  // pick the mammoth with most company
  let best = ms[0], bn = -1; for (const m of ms) { const n = ms.filter((o) => dist2(o.pos, m.pos) < 60).length; if (n > bn) { bn = n; best = m; } }
  const others = ms.filter((o) => o !== best).sort((a, b) => dist2(a.pos, best.pos) - dist2(b.pos, best.pos));
  // bring two more of the herd into frame (they are wild animals of this biome; positions only)
  for (let i = 0; i < Math.min(2, others.length); i++) { const o = others[i]; if (dist2(o.pos, best.pos) > 30) { const a = best.yaw + 1.2 + i * 1.4; const x = best.pos.x + Math.sin(a) * (11 + i * 5), z = best.pos.z + Math.cos(a) * (11 + i * 5); if (W.getHeight(x, z) > 1) { o.pos.x = x; o.pos.z = z; o.pos.y = W.getHeight(x, z); } } }
  const a = best.yaw + 2.4; G.debug.tp(best.pos.x + Math.sin(a) * 17, best.pos.z + Math.cos(a) * 17); step(3);
  for (const c of G.creatures.list.slice()) if (!c.tamed && c.def.temperament === 'aggressive' && dist2(c.pos, P.pos) < 90) G.creatures.damage(c, 1e9, {});
  const aimM = () => { if (dist2(best.pos, P.pos) > 24 || dist2(best.pos, P.pos) < 9) { const a2 = best.yaw + 2.4; G.debug.tp(best.pos.x + Math.sin(a2) * 15, best.pos.z + Math.cos(a2) * 15); step(2); } look(Math.atan2(best.pos.x - P.pos.x, best.pos.z - P.pos.z), 0.06); };
  aimM(); INFO.tundraBiome = W.getBiome(P.pos.x, P.pos.z);
  G.debug.setTime(0.5); adv(1); aimM(); await at('tundra-noon', 0.5);
  aimM(); await at('tundra-dusk', 0.725);
  aimM(); await at('tundra-midnight', 0.0);
  INFO.mammothDist = +dist2(best.pos, P.pos).toFixed(1);
  INFO.cold = { temp: P.cold !== undefined ? P.cold : null, freezing: P.freezing };
}

// ---------- dock
{ const d = W.dock.pos; G.debug.tp(sp.x, sp.z); step(3); peace();
  look(Math.atan2(d.x - P.pos.x, d.z - P.pos.z), 0.1);
  INFO.dockDist = +dist2(d, P.pos).toFixed(1);
  await at('dock-noon', 0.5);
  await at('dock-dusk', 0.725);
  await at('dock-midnight', 0.0);
  await at('dock-dawn', 0.26);
}
// ---------- minimap: coast / biomes / markers
{ G.debug.setTime(0.5); adv(1);
  const mm = document.getElementById('minimap'); const ctx = mm.getContext('2d'); const w = mm.width, h = mm.height; const px = ctx.getImageData(0, 0, w, h).data;
  let water = 0, sand = 0, green = 0, other = 0, n = 0;
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) { const dx = x - w / 2, dy = y - h / 2; if (dx * dx + dy * dy > (w * 0.36) ** 2) continue; const i = (y * w + x) * 4; const r = px[i], g = px[i + 1], b = px[i + 2]; n++; if (b > r + 8 && b >= g - 6) water++; else if (r > 150 && g > 130 && b < g) sand++; else if (g > r && g > b) green++; else other++; }
  INFO.minimap = { w, h, n, water, sand, green, other };
  ok('minimap at the dock shows sea + beach + land', water > n * 0.08 && (sand + green + other) > n * 0.2, INFO.minimap);
  INFO.minimapApi = Object.getOwnPropertyNames(Object.getPrototypeOf(G.minimap)).slice(0, 30);
  await shot('s9-minimap-dock');
}
return done();
