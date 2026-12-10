// R11 — regression: player / combat fixes (review-fixes-core-player-combat-loop.md #7, #8, #11, #12, #15, #19, #20, #23)
adv(1); clearWild(150);
const R = {};
const C = G.combat;
const keep = () => { P.hp = P.attr.maxHp; P.hunger = 100; P.thirst = 100; P.stamina = P.attr.maxStamina; P.exhausted = false; };
G.debug.setTime(0.45);
G.debug.give('stone_axe', 1); hotbarSelect('stone_axe');
// ── #7: knocked-out boar beside the tree is not hit by an axe swing aimed at the trunk
{
  const tree = nearestNode('tree', (n) => W.nodesNear(n.pos.x, n.pos.z, 4).filter((m) => m.solid).length === 1 && W.getBiome(n.pos.x, n.pos.z) !== 'ocean');
  standAt(tree, 0.6, 0); clearWild(150);
  const a0 = Math.atan2(tree.pos.x - P.pos.x, tree.pos.z - P.pos.z);
  const ba = a0 + 43 * Math.PI / 180;
  const boar = G.creatures.spawn('boar', P.pos.x + Math.sin(ba) * 1.9, P.pos.z + Math.cos(ba) * 1.9, {});
  G.creatures.damage(boar, 1, { torpor: 99999, source: 'player' }); step(5);
  boar.hp = boar.maxHp;
  face(tree.pos.x, tree.pos.z, 0.2); step(2);
  const hp0 = boar.hp, th0 = tree.hp;
  for (let i = 0; i < 3; i++) { keep(); boar.torpor = boar.def.torporMax; click(0); adv(0.9); }
  R.koBeside = { state: boar.state, boarLost: +(hp0 - boar.hp).toFixed(1), treeLost: +(th0 - tree.hp).toFixed(1), dist: +dist2(boar.pos, P.pos).toFixed(2) };
  ok('#7 KO boar beside the tree is not hit, the tree is', boar.state === 'unconscious' && boar.hp === hp0 && tree.hp < th0, R.koBeside);
  face(boar.pos.x, boar.pos.z, 0.35); step(2);
  const hp1 = boar.hp; keep(); click(0); adv(0.9);
  R.koAimed = +(hp1 - boar.hp).toFixed(1);
  ok('#7 KO boar under the crosshair is still hit', boar.hp < hp1, R.koAimed);
  G.creatures.damage(boar, 1e9, {}); step(2);
}
// ── #11/#20: held LMB keeps swinging through exhaustion (one long press per tree)
{
  keep();
  const t0 = NOTES.length;
  let swings = 0; const origPlay = P.model.play.bind(P.model); P.model.play = (n, d) => { if (n === 'chop') swings++; return origPlay(n, d); };
  let felled = 0, presses = 0, t = 0, cur = null, minStam = 100, stalls = 0, lastSw = 0, lastSwT = 0;
  mouseEv('mousedown', 0); presses++;
  while (t < 60) {
    if (!cur || !cur.alive) { if (cur) felled++; cur = nearestNode('tree'); mouseEv('mouseup', 0); step(1); standAt(cur, 0.5, 0); face(cur.pos.x, cur.pos.z, 0.2); mouseEv('mousedown', 0); presses++; }
    adv(0.5); t += 0.5; P.hp = P.attr.maxHp; P.hunger = 100; P.thirst = 100; minStam = Math.min(minStam, P.stamina);
    if (swings !== lastSw) { lastSw = swings; lastSwT = t; } else if (t - lastSwT > 4) stalls++;
  }
  mouseEv('mouseup', 0); step(2);
  P.model.play = origPlay;
  const tired = NOTES.slice(t0).filter((n) => /erschöpft/.test(n.t)).length;
  R.hold = { swings, felled, presses, minStam: +minStam.toFixed(1), stallHalfSeconds: stalls, tiredNotes: tired, stamEnd: +P.stamina.toFixed(1) };
  ok('#11 held LMB keeps swinging after exhaustion (no stall > 4 s, > 35 swings / 60 s)', stalls === 0 && minStam < 8 && swings > 35, R.hold);
  ok('#11 trees are felled with a held button', felled >= 5, R.hold);
  ok('#11 exhaustion hint at most once per press', tired <= presses, R.hold);
  keep();
}
// ── #8 roll vs wall at low frame rates, #15 right Ctrl, #23 interaction follows the view
{
  const spot = flatSpot(['beach', 'meadow'], P.pos, 0, 200, 12, 10);
  const cx = spot.x, cz = spot.z; let gmax = -1e9; for (let i = -2; i <= 2; i++) for (let k = -2; k <= 2; k++) gmax = Math.max(gmax, W.getHeight(cx + i, cz + k));
  const top = gmax + 0.25;
  B._addPiece('foundation', cx, top, cz, 0);
  B._addPiece('wall', cx, top, cz - 2, 0);
  B._addPiece('wall', cx + 2, top, cz, Math.PI / 2);
  B._addPiece('wall', cx - 2, top, cz, Math.PI / 2);
  const door = B._addPiece('doorframe', cx, top, cz + 2, 0);
  B._addPiece('bed', cx, top, cz - 0.75, 0);
  B._addPiece('roof', cx, top + 3, cz, 0); B._refreshRoofs();
  G.events.emit('structuresChanged'); step(3); clearWild(150);
  const rollInto = (dt, code) => { keep(); G.debug.tp(cx + 1.2, cz + 0.8); step(2); P.camYaw = Math.PI; P.yaw = Math.PI; P._rollCd = 0; G.loop.step(dt); keyDown('KeyW'); keyDown(code); G.loop.step(dt); keyUp(code); let rolled = P.rolling; for (let i = 0; i < Math.round(1.2 / dt); i++) { G.loop.step(dt); rolled = rolled || P.rolling; } keyUp('KeyW'); G.loop.step(dt); return { z: +(P.pos.z - (cz - 2)).toFixed(2), rolled }; };
  R.roll60 = rollInto(1 / 60, 'KeyC'); R.roll30 = rollInto(1 / 30, 'KeyC'); R.roll20 = rollInto(1 / 20, 'KeyC');
  R.rollRightCtrl = rollInto(1 / 30, 'ControlRight'); R.rollLeftCtrl = rollInto(1 / 30, 'ControlLeft');
  ok('#8 roll at 60 / 30 / 20 fps stops in front of the wall', [R.roll60, R.roll30, R.roll20].every((r) => r.rolled && r.z > 0.3), [R.roll60, R.roll30, R.roll20]);
  ok('#15 right Ctrl rolls (and left Ctrl still does)', R.rollRightCtrl.rolled && R.rollLeftCtrl.rolled, [R.rollRightCtrl, R.rollLeftCtrl]);
  { keep(); G.debug.tp(cx, cz + 3.6); step(2); P.camYaw = Math.PI; P.yaw = Math.PI; P._rollCd = 0; G.loop.step(0.05); keyDown('KeyW'); keyDown('KeyC'); G.loop.step(0.05); keyUp('KeyC'); for (let i = 0; i < 24; i++) G.loop.step(0.05); keyUp('KeyW'); R.rollDoor20 = +(P.pos.z - (cz + 2)).toFixed(2); ok('#8 roll at 20 fps does not pass a closed door', R.rollDoor20 > 0.3, R.rollDoor20); }
  // #1/#3/#4: camera inside the closed hut, not outside the wall
  door.open = false; B.cutawayAuto = false; step(2);   // this check is about the full-height hut (cutaway view: tests/gameplay/g3.js)
  G.debug.tp(cx, cz); step(3); P.camYaw = Math.PI; P.camPitch = 0.2; adv(1.5);
  { const c = G.camera.position; R.camHut = { dx: +(c.x - cx).toFixed(2), dz: +(c.z - cz).toFixed(2), dist: +P.camDist.toFixed(2) };
    ok('#1 camera stays inside the closed hut', Math.abs(c.x - cx) < 1.9 && Math.abs(c.z - cz) < 1.9, R.camHut); }
  await shot('r11-camera-in-hut');
  B.cutawayAuto = true;
  // #23: bed in front, open door right behind → prompt follows the view
  door.open = true; door._doorT = 1; step(2);
  G.debug.tp(cx, cz + 0.7); step(3); P.camYaw = Math.PI; P.camPitch = 0.3; adv(0.5);
  R.lookAtBed = P.interactTarget && P.interactTarget.label;
  P.camYaw = 0; adv(0.5);
  R.lookAtDoor = P.interactTarget && P.interactTarget.label;
  ok('#23 prompt follows the view: bed', /Schlafen/.test(R.lookAtBed || ''), R.lookAtBed);
  ok('#23 prompt follows the view: door', /Tür/.test(R.lookAtDoor || ''), R.lookAtDoor);
}
// ── #19: Holzfällen fells faster
{
  const fell = (lvl) => { G.craft.skills.woodcutting.level = lvl; G.craft.skills.woodcutting.xp = 0; const out = []; for (let k = 0; k < 3; k++) { const tr = nearestNode('tree', (n) => n.hp === n.maxHp); standAt(tr, 0.5, 0); face(tr.pos.x, tr.pos.z, 0.2); const w0 = G.inv.count('wood'); let n = 0; while (tr.alive && n < 30) { keep(); click(0); adv(0.8); n++; } adv(2.6); out.push([Math.round(tr.maxHp), n, G.inv.count('wood') - w0]); G.inv.remove('wood', G.inv.count('wood')); G.craft.skills.woodcutting.level = lvl; } return out; };
  R.fell1 = fell(1); R.fell15 = fell(15);
  R.bonusText = G.craft.skillBonusText('woodcutting');
  const avg = (a) => a.reduce((s, e) => s + e[1] / e[0], 0) / a.length;
  ok('#19 level 15 needs clearly fewer swings per tree hp', avg(R.fell15) < avg(R.fell1) * 0.8, [avg(R.fell1), avg(R.fell15)]);
  ok('#19 skill text mentions the felling speed', /Fälltempo/.test(R.bonusText || ''), R.bonusText);
  G.craft.skills.woodcutting.level = 1;
}
// ── #12: horse saddle reachable in the leather era (level 5, no iron) — a fresh level-5 character
{
  const cr = G.craft;
  if (cr.level < 4) G.debug.levelUp(4 - cr.level); step(2);
  R.saddle0 = { level: cr.level, unlocked: cr.unlocked.has('e_horse_saddle'), can: cr.canUnlock('e_horse_saddle') };
  ok('#12 saddle engram still locked at level 4 ("Benötigt Stufe 5")', cr.level === 4 && !R.saddle0.unlocked && !R.saddle0.can.ok && /Stufe 5/.test(R.saddle0.can.reason || ''), R.saddle0);
  G.debug.levelUp(1); step(2);
  R.saddleLvl = cr.level;
  const chain = []; const need = (id) => { if (cr.unlocked.has(id)) return true; const r = cr.canUnlock(id); chain.push([id, r.ok, r.reason || '']); return r.ok && cr.unlockEngram(id); };
  need('e_workbench'); need('e_leather');
  const got = need('e_horse_saddle');
  R.saddleChain = chain;
  ok('#12 level 5: horse saddle engram can be learned without the furnace / iron engrams', cr.level === 5 && got && !cr.unlocked.has('e_furnace'), { lvl: cr.level, chain });
  for (const id of ['hide', 'fiber', 'wood']) G.inv.remove(id, G.inv.count(id));
  G.inv.remove('iron_ingot', G.inv.count('iron_ingot'));
  G.debug.give('wood', 60); G.debug.give('stone', 30); G.debug.give('fiber', 40); G.debug.give('hide', 12);
  const sp2 = flatSpot(['beach', 'meadow'], P.pos, 0, 200, 8, 6); G.debug.tp(sp2.x, sp2.z); step(3); clearWild(100);
  const wb = place('workbench', P.pos.x + 3.2, P.pos.z + 0.5);
  R.saddleCan = cr.canCraft('horse_saddle');
  const crafted = !!wb && cr.craft('horse_saddle');
  R.saddleAfter = { wb: !!wb, crafted, saddle: G.inv.count('horse_saddle'), hide: G.inv.count('hide'), iron: G.inv.count('iron_ingot') };
  ok('#12 horse saddle crafted at the workbench from 12 leather + fibre + wood, no iron', crafted && G.inv.count('horse_saddle') === 1 && G.inv.count('hide') === 0, R.saddleAfter);
}
INFO.R = R;
delete INFO.aimFail;
return done({ dead: P.dead });
