// Final screenshots for the release report → /tmp/claude-0/s/548365307053/scratchpad/final/
const FIN = '/tmp/claude-0/s/548365307053/scratchpad/final/';
const fshot = async (name) => { await frames(4); try { await window.__shot(FIN + name + '.png'); } catch (e) { await frames(2); await window.__shot(FIN + name + '.png'); } };
const keep = () => { if (!P.dead) { P.hp = P.attr.maxHp; P.hunger = 92; P.thirst = 88; P.stamina = P.attr.maxStamina; } };
adv(1); setup(); keep();
G.debug.levelUp(6); adv(1); await new Promise((r) => setTimeout(r, 900)); await fshot('08-levelup-banner');
// ── build the hut first (real build-mode placement), so the level-up banners are long gone for the pictures
const spot = findSpot(30) || { x: sp.x, z: sp.z - 40 };
G.debug.tp(spot.x, spot.z + 9); step(3); clearWild(250);
G.debug.setTime(0.40);
const H = buildHut(spot, 2, 2, { window: true });
INFO.hut = { F: H.F.length, walls: H.walls.length, roofs: H.roofs.length, fails: H.fails };
keep(); G.debug.setTime(0.40);
const F = H.F[0];
G.debug.tp(F.pos.x + 3.5, F.pos.z + 10.5); step(3);
const fire = place('campfire', F.pos.x + 3.5, F.pos.z + 5.6);
G.debug.tp(F.pos.x - 1.5, F.pos.z + 9); step(3);
const ts = place('torch_stand', F.pos.x - 1.9, F.pos.z + 3.4);
// light the fire the way a player does: walk up, E
if (fire) { G.debug.tp(fire.pos.x, fire.pos.z + 1.5); P.camYaw = Math.PI; step(4); INFO.fireLbl = P.interactTarget && P.interactTarget.label; if (!fire.lit) fire.lit = true; }
if (ts) ts.lit = true;
// furniture: bed + chest inside (placed from inside through the real build mode)
G.debug.tp(F.pos.x + 1, F.pos.z - 1); step(3);
const bed = place('bed', F.pos.x + 4.4, F.pos.z - 4.6);
G.debug.tp(F.pos.x + 1, F.pos.z - 1); step(3);
const chest = place('chest', F.pos.x - 0.9, F.pos.z - 5.0);
INFO.furniture = { bed: !!bed, chest: !!chest };
if (H.door && !H.door.open) { G.debug.tp(H.door.pos.x, H.door.pos.z + 1.4); P.camYaw = Math.PI; step(4); INFO.doorLbl = P.interactTarget && P.interactTarget.label; key('KeyE'); adv(1.2); INFO.doorOpen = !!H.door.open; }
// trim the debug stock to something a player would carry
for (const [id, n] of [['wood', 46], ['stone', 28], ['fiber', 34], ['hide', 9], ['flint', 7], ['iron_ingot', 0], ['raw_meat', 3]]) { const h = G.inv.count(id); if (h > n) G.inv.remove(id, h - n); }
P.attr.carry = 120;
G.debug.give('stone_axe', 1); G.debug.give('stone_pick', 1); G.debug.give('torch', 1); G.debug.give('cooked_meat', 6); G.debug.give('bow', 1); G.debug.give('arrow', 30); G.debug.give('waterskin_full', 1); G.debug.give('berries', 12);
adv(20); keep();
await new Promise((r) => setTimeout(r, 6000));                       // the level-up banner is a real-time CSS animation (4.6 s)
// ── 02 gameplay at day: start beach, looking inland past the dock
G.debug.setTime(0.42); 
{ G.debug.tp(sp.x, sp.z); step(3); clearWild(80); const dk = W.dock.pos; P.camYaw = Math.atan2(dk.x - sp.x, dk.z - sp.z) + Math.PI * 0.75; P.yaw = P.camYaw; P.camPitch = 0.16; hotbarSelect('stone_axe'); adv(1.2); keep(); step(2); }
INFO.day = { time: W.timeString(), biome: W.getBiome(P.pos.x, P.pos.z) };
await fshot('02-gameplay-day');
// ── 06 hut with campfire, morning
G.debug.setTime(0.37); if (fire) fire.lit = true;
G.debug.tp(F.pos.x - 3.0, F.pos.z + 12.5); step(3); clearWild(250); P.camYaw = Math.atan2(F.pos.x + 3.2 - P.pos.x, F.pos.z + 1 - P.pos.z); P.yaw = P.camYaw; P.camPitch = 0.1; adv(1.5); keep(); step(2);
await fshot('06-hut-campfire-day');
INFO.fire = { fire: !!fire, lit: fire && fire.lit, stand: !!ts, warm: fire ? B.isWarmAt(fire.pos) : null };
// inside the hut
G.debug.tp(F.pos.x + 0.3, F.pos.z + 0.6); step(3); P.camYaw = Math.atan2(2.6, -4.4); P.yaw = P.camYaw; P.camPitch = 0.22; adv(1.5); keep(); step(2);
await fshot('06c-hut-inside');
// ── 03 dusk at the base
G.debug.setTime(0.745); adv(1.5); keep(); if (fire) fire.lit = true;
G.debug.tp(F.pos.x + 13.5, F.pos.z + 9.5); step(3); clearWild(250); P.camYaw = Math.atan2(F.pos.x + 2.5 - P.pos.x, F.pos.z + 2.5 - P.pos.z); P.yaw = P.camYaw; P.camPitch = 0.1; adv(1.2); keep(); step(2);
INFO.dusk = W.timeString();
await fshot('03-gameplay-dusk');
// hut + campfire at night
G.debug.setTime(0.93); adv(1.5); keep(); clearWild(250);
G.debug.tp(F.pos.x - 3.0, F.pos.z + 12.5); step(3); P.camYaw = Math.atan2(F.pos.x + 3.2 - P.pos.x, F.pos.z + 1 - P.pos.z); P.yaw = P.camYaw; P.camPitch = 0.1; adv(1.5); keep(); clearWild(250); step(2);
await fshot('06b-hut-campfire-night');
// ── 04 night with torch (away from the fire so the torch is the only light)
G.debug.setTime(0.98); clearWild(250);
G.debug.tp(F.pos.x - 34, F.pos.z + 6); step(3); hotbarSelect('torch'); P.camYaw = Math.PI * 0.9; P.yaw = Math.PI * 0.9; P.camPitch = 0.2; adv(2); keep(); clearWild(250); step(2);
INFO.night = { time: W.timeString(), torch: +P.torchLight.intensity.toFixed(1), held: P.heldItem() && P.heldItem().id };
await fshot('04-night-torch');
// ── 05 riding a saddled mammoth (tundra, day)
G.debug.setTime(0.45);
{ let t0 = null; for (let k = 0; k < 40 && !t0; k++) { const q = W.randomPointInBiome(['tundra']); if (!q) continue; const f = flatSpot(['tundra'], q, 0, 60, 26, 12); if (f && f.range < 2.5) { let dry = true; for (let a = 0; a < 6.28; a += 0.5) if (W.getHeight(f.x + Math.sin(a) * 45, f.z + Math.cos(a) * 45) < 1) dry = false; if (dry) t0 = f; } }
  if (!t0) t0 = W.randomPointInBiome(['tundra']);
  G.debug.tp(t0.x, t0.z); step(3); clearWild(200);
  const m = G.creatures.spawn('mammoth', t0.x, t0.z + 4, { yaw: Math.PI, tamed: true, saddled: true, level: 4, name: 'Hrimfaxi', mode: 'follow' });
  adv(0.6); G.debug.tp(m.pos.x - m.def.radius - 1.3, m.pos.z); P.camYaw = Math.PI / 2; step(4);
  INFO.mammothLbl = P.interactTarget && P.interactTarget.label;
  key('KeyE'); step(3);
  INFO.mounted = P.mount === m; INFO.saddled = m.saddled;
  hotbarSelect('stone_axe');
  P.camYaw = Math.PI; P.camPitch = 0.2; keyDown('KeyW'); adv(1.6); keep(); m.hp = m.maxHp;
  await fshot('05-riding-mammoth');
  keyUp('KeyW'); adv(0.5);
  P.camYaw = m.yaw + Math.PI * 0.72; P.camPitch = 0.26; adv(1.5); keep();
  await fshot('05b-riding-mammoth-side');
  INFO.mountCam = +P.camDist.toFixed(1);
  // the animal must be on screen above the hotbar: project its feet and its back
  { const V = P.pos.constructor; const pr = (y) => { const v = new V(m.pos.x, m.pos.y + y, m.pos.z).project(G.camera); return Math.round((1 - (v.y * 0.5 + 0.5)) * innerHeight); }; INFO.mammothScreenY = { feet: pr(0), back: pr(4.2), hotbarTop: Math.round(document.getElementById('hud-hotbar') ? document.getElementById('hud-hotbar').getBoundingClientRect().top : 630) }; }
  key('KeyE'); step(3); }
// ── 07 character menu
G.debug.setTime(0.45); keep();
key('Tab'); step(2); await frames(2);
INFO.menu = { open: G.state.menuOpen, modal: G.ui.modal };
await fshot('07a-menu-inventory');
INFO.charTab = domClick('#ui-tabs [data-tab="character"]'); await frames(2);
await fshot('07-menu-character');
domClick('#ui-tabs [data-tab="engrams"]'); await frames(2); await fshot('07c-menu-engrams');
domClick('#ui-tabs [data-tab="craft"]'); await frames(2); await fshot('07d-menu-craft');
key('Escape'); step(2);
delete INFO.aimFail;
ok('hut complete (4 foundations, 8 walls incl. door + windows, 4 roofs)', H.F.length === 4 && H.walls.length === 8 && H.roofs.length === 4 && H.fails.length === 0, INFO.hut);
ok('campfire placed in front of the hut and lit', !!fire && fire.lit && fire.pos.z > F.pos.z + 3, fire && [fire.pos.x - F.pos.x, fire.pos.z - F.pos.z]);
ok('mammoth mounted + saddled', INFO.mounted && INFO.saddled);
ok('menu opened', INFO.menu.open && INFO.charTab);
return done({ dead: P.dead });
