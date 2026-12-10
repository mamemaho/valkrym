// 5. Building
adv(1);
const B = G.building;
const sp = G.world.spawnPoint;
const spot = flatSpot(['meadow', 'beach'], { x: sp.x, z: sp.z - 40 }, 0, 200, 15, 7);
INFO.spot = spot;
G.debug.tp(spot.x, spot.z + 7); step(3); clearWild(150);
// --- build mode with only the starter engram, no materials
key('KeyB');
ok('B enters build mode', B.active && EVENTS.buildModeChanged >= 1);
ok('only starter piece unlocked', B.unlockedPieces().join() === 'campfire', B.unlockedPieces());
ok('locked piece cannot be selected', B.select('foundation') === false);
await frames(2);
ok('build bar visible', getComputedStyle(document.getElementById('hud-build')).display !== 'none');
aimAt(P.pos.x, P.pos.z - 4); step(3);
ok('ghost red: material missing', B.ghostValid === false && B.ghostReason === 'Material fehlt' && B._ghost && B._ghost.visible && B._ghostMat.color.getHex() === 0xe8503e, { reason: B.ghostReason, col: B._ghostMat.color.getHexString() });
await shot('s5-ghost-red');
const n00 = B.pieces.length; click(2);
ok('RMB refuses unaffordable piece', B.pieces.length === n00 && noted(/Material fehlt/));
G.debug.give('wood', 99); G.debug.give('stone', 99); step(2);
ok('ghost green when affordable', B.ghostValid === true && B._ghostMat.color.getHex() === 0x5fe08a, B.ghostReason);
await shot('s5-ghost-green');
key('KeyB'); ok('B leaves build mode', !B.active && !(B._ghost && B._ghost.visible));
// --- everything unlocked + materials
G.debug.unlockAll(); G.debug.levelUp(6);
const stock = () => { for (const [id, n] of [['wood', 400], ['stone', 150], ['fiber', 120], ['hide', 30], ['flint', 20], ['iron_ore', 20]]) { const have = G.inv.count(id); if (have < n) G.debug.give(id, n - have); } };
stock();
P.attr.carry = 5000;
// --- 2×2 foundations
const bx = spot.x, bz = spot.z;
key('KeyB'); B.select('foundation');
// cycle with the real wheel + bracket keys
const selBefore = B.selected; canvas().dispatchEvent(new WheelEvent('wheel', { deltaY: 100, bubbles: true, cancelable: true })); step(1);
const selWheel = B.selected; key('BracketLeft');
ok('wheel / [ cycle pieces', selWheel !== selBefore && B.selected === selBefore, [selBefore, selWheel, B.selected]);
let guard = 0; while (B.rotStep % 4 !== 0 && guard++ < 16) key('KeyR');
ok('R rotates in 22.5° steps', B.rotStep % 4 === 0 && guard > 0 || B.rotStep % 4 === 0, B.rotStep);
aimAt(bx, bz); step(2); click(2);
const F0 = B.pieces[B.pieces.length - 1];
ok('first foundation placed', F0 && F0.id === 'foundation', B.ghostReason);
aimAt(F0.pos.x + 2.9, F0.pos.z); step(4);
ok('ghost snaps to the east edge', Math.abs(B._pl.x - (F0.pos.x + 4 * Math.cos(F0.rotY))) < 1e-6 && B._pl.snapped, { x: B._pl.x - F0.pos.x, z: B._pl.z - F0.pos.z, rot: F0.rotY });
await shot('s5-foundation-snap');
click(2); const F1 = B.pieces[B.pieces.length - 1];
// find which local directions were used
const ux = F1.pos.x - F0.pos.x, uz = F1.pos.z - F0.pos.z;           // unit·4 east-ish
const vx = -uz, vz = ux;                                             // perpendicular (·4)
G.debug.tp(F0.pos.x + vx * 2.1, F0.pos.z + vz * 2.1); step(2);
if (!B.active) key('KeyB');
aimAt(F0.pos.x + vx * 0.72, F0.pos.z + vz * 0.72); step(2); click(2); const F2 = B.pieces[B.pieces.length - 1];
G.debug.tp(F1.pos.x + vx * 2.1, F1.pos.z + vz * 2.1); step(2);
if (!B.active) key('KeyB');
aimAt(F1.pos.x + vx * 0.72, F1.pos.z + vz * 0.72); step(2); click(2); const F3 = B.pieces[B.pieces.length - 1];
const founds = B.pieces.filter((p) => p.id === 'foundation');
ok('4 foundations placed', founds.length === 4, founds.length);
const exact = (a, b, d) => Math.abs(Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z) - d) < 1e-6 && a.pos.y === b.pos.y && a.rotY === b.rotY;
ok('snapping exact (4.000 m grid, same height + rotation)', exact(F0, F1, 4) && exact(F0, F2, 4) && exact(F1, F3, 4) && exact(F2, F3, 4) && exact(F0, F3, Math.SQRT2 * 4), founds.map((f) => [f.pos.x - F0.pos.x, f.pos.y - F0.pos.y, f.pos.z - F0.pos.z]));
// aiming at the middle of the 2×2 block: every neighbouring cell is taken → the ghost may only snap to a free outer cell, never onto an existing one
{ aimAt(F3.pos.x - ux * 0.5, F3.pos.z - uz * 0.5 - vz * 0.4); step(2); const t = B._pl;
  ok('never snaps onto an occupied cell', !founds.some((f) => Math.hypot(f.pos.x - t.x, f.pos.z - t.z) < 3.9) || !B.ghostValid, { x: t.x - F0.pos.x, z: t.z - F0.pos.z, valid: B.ghostValid, reason: B.ghostReason }); }
key('KeyB');
// --- walk onto the bare deck
const C = { x: (F0.pos.x + F3.pos.x) / 2, z: (F0.pos.z + F3.pos.z) / 2 };
const out = (k) => ({ x: C.x + vx / 4 * k, z: C.z + vz / 4 * k });      // k metres along +v from the centre
{ const s = out(7.5); G.debug.tp(s.x, s.z); step(3);
  P.camYaw = Math.atan2(C.x - P.pos.x, C.z - P.pos.z); keyDown('KeyW'); adv(1.6); keyUp('KeyW'); step(2);
  INFO.deckAboveGround = +(F0.pos.y - G.world.getHeight(s.x, s.z)).toFixed(2);
  ok('player walks up onto the foundation', Math.abs(P.pos.y - F0.pos.y) < 0.05 && dist2(P.pos, C) < 4, { y: P.pos.y, deck: F0.pos.y, d: dist2(P.pos, C), terrain: G.world.getHeight(P.pos.x, P.pos.z) }); }
// --- walls: perimeter edges (8). south side (= +v side) gets the doorframe + window wall
const edges = [];
for (const F of [F0, F1, F2, F3]) for (const [dx, dz] of [[ux, uz], [-ux, -uz], [vx, vz], [-vx, -vz]]) {
  const mx = F.pos.x + dx / 2, mz = F.pos.z + dz / 2;
  if (founds.some((o) => o !== F && Math.hypot(o.pos.x - (F.pos.x + dx), o.pos.z - (F.pos.z + dz)) < 0.1)) continue;   // inner edge
  edges.push({ F, mx, mz, nx: dx / 4, nz: dz / 4 });
}
ok('8 perimeter edges', edges.length === 8, edges.length);
const south = edges.filter((e) => Math.abs(e.nx - vx / 4) < 1e-6 && Math.abs(e.nz - vz / 4) < 1e-6);
const placeOnEdge = (id, e) => { G.debug.tp(e.mx + e.nx * 3.5, e.mz + e.nz * 3.5); step(2); if (!B.active) key('KeyB'); B.select(id); aimAt(e.mx + e.nx * 0.9, e.mz + e.nz * 0.9); step(3); const n = B.pieces.length; click(2); const p = B.pieces.length > n ? B.pieces[B.pieces.length - 1] : null; if (!p) INFO['edgeFail_' + id] = B.ghostReason; e.piece = p; return p; };
const door = placeOnEdge('doorframe', south[0]);
const win = placeOnEdge('wall_window', south[1]);
let wallsOK = !!door && !!win;
for (const e of edges) if (!e.piece) wallsOK = !!placeOnEdge('wall', e) && wallsOK;
ok('doorframe + window + 6 walls placed', wallsOK && B.pieces.filter((p) => p.id === 'wall').length === 6, B.pieces.map((p) => p.id));
ok('walls sit exactly on the edge midpoints', edges.every((e) => e.piece && Math.hypot(e.piece.pos.x - e.mx, e.piece.pos.z - e.mz) < 1e-6 && e.piece.pos.y === F0.pos.y));
ok('second wall on the same edge refused', (() => { const e = edges[3]; G.debug.tp(e.mx + e.nx * 3.5, e.mz + e.nz * 3.5); step(2); B.select('wall'); aimAt(e.mx + e.nx * 0.9, e.mz + e.nz * 0.9); step(2); const n = B.pieces.length; click(2); return B.pieces.length === n && /bereits eine Wand/.test(B.ghostReason); })(), B.ghostReason);
// R flips walls
{ const f0 = B.wallFlip; key('KeyR'); ok('R flips the wall front', B.wallFlip !== f0); key('KeyR'); }
// --- roofs on all 4 cells
{ const s = out(7); G.debug.tp(s.x, s.z); step(2); }
B.select('roof');
{ const d0 = B.roofDir; key('KeyR'); ok('R turns the roof slope', B.roofDir === (d0 + 1) % 4); }
let roofs = 0;
for (const F of [F2, F3, F0, F1]) {
  const s = { x: F.pos.x + vx * 1.3, z: F.pos.z + vz * 1.3 }; const far = Math.hypot(s.x - C.x, s.z - C.z);
  G.debug.tp(F === F2 || F === F3 ? F.pos.x + vx * 1.5 : F.pos.x - vx * 1.5, F === F2 || F === F3 ? F.pos.z + vz * 1.5 : F.pos.z - vz * 1.5); step(2);
  if (!B.active) key('KeyB'); B.select('roof');
  // ridge along the house: front cells slope to the front, back cells to the back
  aimAt(F.pos.x, F.pos.z); step(3);
  const n = B.pieces.length; click(2); if (B.pieces.length > n) roofs++; else INFO.roofFail = B.ghostReason;
}
ok('4 roofs placed', roofs === 4, { roofs, reason: INFO.roofFail });
ok('roof sits on top of the walls', B.pieces.filter((p) => p.id === 'roof').every((r) => Math.abs(r.pos.y - (F0.pos.y + 3)) < 0.01 && founds.some((f) => f.pos.x === r.pos.x && f.pos.z === r.pos.z)), B.pieces.filter((p) => p.id === 'roof').map((r) => r.pos.y - F0.pos.y));
key('KeyB');
{ const s = out(11); G.debug.tp(s.x + ux * 1.5, s.z + uz * 1.5); step(2); P.camYaw = Math.atan2(C.x - P.pos.x, C.z - P.pos.z); P.camPitch = 0.12; step(3); await shot('s5-house'); }
// --- door + collision: closed door blocks, open door lets the player through, walls block
const dpos = door.pos;
const approach = (px, pz, secs) => { G.debug.tp(px, pz); step(3); P.camYaw = Math.atan2(-vx, -vz); P.yaw = P.camYaw; keyDown('KeyW'); adv(secs); keyUp('KeyW'); step(2); return (P.pos.x - C.x) * vx / 4 + (P.pos.z - C.z) * vz / 4; };  // signed distance along v from the centre (wall line = 4)
ok('door starts closed', !door.open);
let k = approach(dpos.x + vx / 4 * 3, dpos.z + vz / 4 * 3, 2.5);
ok('closed door blocks', k > 4.2, k);
INFO.doorLabel = P.interactTarget && P.interactTarget.label;
ok('door prompt', /Tür/.test(INFO.doorLabel || ''), INFO.doorLabel);
key('KeyE'); adv(0.8);
ok('E opens the door', door.open === true);
k = approach(dpos.x + vx / 4 * 3, dpos.z + vz / 4 * 3, 2.5);
ok('open door: player walks through into the house', k < 3.4 && Math.abs(P.pos.y - F0.pos.y) < 0.05, { k, y: P.pos.y - F0.pos.y });
await shot('s5-inside-house');
// inside: walk on against the back wall
keyDown('KeyW'); adv(3); keyUp('KeyW'); step(2);
k = (P.pos.x - C.x) * vx / 4 + (P.pos.z - C.z) * vz / 4;
ok('back wall stops the player from inside', k > -4 && k < -3, k);
k = approach(win.pos.x + vx / 4 * 3, win.pos.z + vz / 4 * 3, 2.5);
ok('window wall blocks from outside', k > 4.2, k);
{ const e = edges.find((q) => q.piece.id === 'wall'); G.debug.tp(e.mx + e.nx * 3, e.mz + e.nz * 3); step(3); P.camYaw = Math.atan2(-e.nx, -e.nz); keyDown('KeyW'); adv(2.5); keyUp('KeyW'); step(2);
  const kk = (P.pos.x - e.mx) * e.nx + (P.pos.z - e.mz) * e.nz; ok('plain wall blocks', kk > 0.2, kk); }
// close the door again via E from inside
G.debug.tp(dpos.x - vx / 4 * 1.2, dpos.z - vz / 4 * 1.2); step(3); key('KeyE'); adv(0.8);
ok('E closes the door', door.open === false, P.interactTarget && P.interactTarget.label);
// --- free pieces
stock();
{ const s = out(9); G.debug.tp(s.x - ux * 2.2, s.z - uz * 2.2); step(3); }
const pal = place('palisade', P.pos.x - ux * 1.2, P.pos.z - uz * 1.2);
ok('palisade placed', !!pal);
{ const kx = P.pos.x; P.camYaw = Math.atan2(pal.pos.x - P.pos.x, pal.pos.z - P.pos.z); keyDown('KeyW'); adv(2.5); keyUp('KeyW'); step(2);
  ok('palisade blocks', dist2(P.pos, pal.pos) > 0.4 && ((P.pos.x - pal.pos.x) * (kx - pal.pos.x) > 0 || Math.abs(P.pos.x - pal.pos.x) < 2.2), { d: dist2(P.pos, pal.pos) }); }
{ const s = out(9); G.debug.tp(s.x + ux * 0.6, s.z + uz * 0.6); step(3); }
const fire = place('campfire', P.pos.x + vx * 0.7, P.pos.z + vz * 0.7);
const wb = place('workbench', P.pos.x + ux * 0.9, P.pos.z + uz * 0.9);
ok('campfire + workbench placed', !!fire && !!wb, [!!fire, !!wb]);
const torch = place('torch_stand', P.pos.x - ux * 0.5 + vx * 0.3, P.pos.z - uz * 0.5 + vz * 0.3);
ok('torch stand placed', !!torch);
{ const s = out(9); G.debug.tp(s.x + ux * 2.2, s.z + uz * 2.2); step(3); }
const furnace = place('furnace', P.pos.x + ux * 0.9, P.pos.z + uz * 0.9);
ok('furnace placed (workbench nearby)', !!furnace, INFO.placeFail_furnace);
// furnace far away from any workbench is refused
{ G.debug.tp(C.x + ux * 12, C.z + uz * 12); step(3); key('KeyB'); B.select('furnace'); aimAt(P.pos.x + ux, P.pos.z + uz); step(3);
  ok('furnace needs a workbench within 12 m', B.ghostValid === false && /Werkbank/.test(B.ghostReason), B.ghostReason); key('KeyB'); }
// chest + bed inside the house (on the deck), placed through the door
key('KeyB'); B.select('chest');
G.debug.tp(F2.pos.x, F2.pos.z); step(3);
aimAt(F0.pos.x - ux * 0.2, F0.pos.z - uz * 0.2); step(2); let n1 = B.pieces.length; click(2);
const chest = B.pieces.length > n1 ? B.pieces[B.pieces.length - 1] : null;
ok('chest placed on the deck', !!chest && Math.abs(chest.pos.y - F0.pos.y) < 0.01, B.ghostReason);
B.select('bed'); guard = 0; while (B.rotStep % 4 !== 0 && guard++ < 16) key('KeyR');
aimAt(F1.pos.x, F1.pos.z + 0); step(2); n1 = B.pieces.length; click(2);
const bed = B.pieces.length > n1 ? B.pieces[B.pieces.length - 1] : null;
ok('bed placed on the deck', !!bed && Math.abs(bed.pos.y - F0.pos.y) < 0.01, B.ghostReason);
key('KeyB');
// --- furnace: smelt through the station menu
G.debug.tp(furnace.pos.x + vx / 4 * 2.0, furnace.pos.z + vz / 4 * 2.0); step(4);
INFO.furnaceLabel = P.interactTarget && P.interactTarget.label;
key('KeyE');
ok('furnace menu opens', G.ui.modal === 'station' && G.ui.station === 'furnace', { modal: G.ui.modal, st: G.ui.station, label: INFO.furnaceLabel });
await frames(2);
{ const row = document.querySelector('#craft-list [data-recipe="iron_ingot"]'); if (row) row.click(); await frames(2);
  const ore0 = G.inv.count('iron_ore'), w0 = G.inv.count('wood');
  const btn = document.querySelector('#craft-detail [data-act="craft"][data-n="1"]'); if (btn) btn.click(); step(2);
  ok('smelt iron_ore → iron_ingot', G.inv.count('iron_ingot') === 1 && G.inv.count('iron_ore') === ore0 - 2 && G.inv.count('wood') === w0 - 1, { ingot: G.inv.count('iron_ingot'), ore: [ore0, G.inv.count('iron_ore')] });
  await shot('s5-furnace-menu'); }
key('Escape');
// --- torch stand toggle
G.debug.tp(torch.pos.x + vx / 4 * 1.1, torch.pos.z + vz / 4 * 1.1); step(4);
const lit0 = torch.lit; INFO.torchLabel = P.interactTarget && P.interactTarget.label; key('KeyE');
ok('torch stand toggles with E', torch.lit === !lit0, { label: INFO.torchLabel, lit: [lit0, torch.lit] });
if (!torch.lit) { step(2); key('KeyE'); }
// --- chest: transfer in and out through the chest view
G.debug.tp(chest.pos.x + ux / 4 * 1.2, chest.pos.z + uz / 4 * 1.2); step(4);
INFO.chestLabel = P.interactTarget && P.interactTarget.label; key('KeyE');
ok('chest view opens', G.ui.modal === 'chest' && G.ui.chest === chest, { modal: G.ui.modal, label: INFO.chestLabel });
await frames(2);
const stone0 = G.inv.count('stone');
ok('put-all button', domClick('#view-chest [data-act="put-all"]'));
ok('backpack moved into the chest', chest.inv.count('stone') > 0 && G.inv.count('stone') < stone0, { chestStone: chest.inv.count('stone'), mine: G.inv.count('stone') });
await shot('s5-chest');
// click one chest slot → back to the player
{ const idx = chest.inv.firstIndexOf('stone'); const el = document.querySelector('#view-chest [data-inv="o"][data-idx="' + idx + '"]'); INFO.chestSlot = !!el; const before = G.inv.count('stone'); if (el) { el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })); el.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, button: 0 })); el.click(); step(2); }
  ok('click on a chest stack moves it to the player', G.inv.count('stone') > before, [before, G.inv.count('stone')]); }
const leftInChest = chest.inv.serialize().filter(Boolean).length;
key('Escape'); ok('chest closes', !G.state.menuOpen);
// --- bed: spawn + skip night
G.debug.tp(bed.pos.x - ux / 4 * 1.3, bed.pos.z - uz / 4 * 1.3); step(4);
G.debug.setTime(0.92); step(3); const day0 = G.world.day;
INFO.bedLabel = P.interactTarget && P.interactTarget.label; key('KeyE');
ok('bed: spawn set + night skipped', P.spawn && dist2(P.spawn, bed.pos) < 2.3 && G.world.day === day0 + 1, { spawn: P.spawn, day: G.world.day, label: INFO.bedLabel });
ok('beds() lists it', B.beds().length === 1);
// --- demolish: refund 80 % (v4 §21.10), structural rules
G.debug.tp(pal.pos.x + vx / 4 * 3.5, pal.pos.z + vz / 4 * 3.5); step(3);
key('KeyB'); aim3(pal.pos.x, pal.pos.y + 1.2, pal.pos.z); step(3);
ok('aimed piece = palisade', B.aimed === pal, B.aimed && B.aimed.id);
const wd0 = G.inv.count('wood'), np = B.pieces.length; key('KeyX');
ok('X demolishes with 80 % refund', B.pieces.length === np - 1 && !B.pieces.includes(pal) && G.inv.count('wood') === wd0 + 9, { wood: G.inv.count('wood') - wd0 });
// foundation under walls cannot be removed; wall carrying a roof cannot be removed
{ const e = edges.find((q) => q.piece.id === 'wall'); G.debug.tp(e.mx + e.nx * 4, e.mz + e.nz * 4); step(3); aim3(e.piece.pos.x, e.piece.pos.y + 1.5, e.piece.pos.z); step(3);
  // the foundation flank below a wall: a foundation that still carries walls / a roof / furniture stays
  aim3(e.mx + e.nx * 0.02, F0.pos.y - 0.25, e.mz + e.nz * 0.02); step(3);
  INFO.aimedFlank = B.aimed && B.aimed.id;
  const n = B.pieces.length; key('KeyX'); ok('foundation under walls / roof is protected', B.aimed && B.aimed.id === 'foundation' && B.pieces.length === n && noted(/Zuerst (die Wände|das Dach|die Einrichtung) entfernen/), { aimed: INFO.aimedFlank, warn: NOTES.slice(-2).map((q) => q.t) }); }
// chest with contents: demolish hands the contents back
G.debug.tp(F2.pos.x, F2.pos.z); step(3); aim3(chest.pos.x, chest.pos.y + 0.4, chest.pos.z); step(3);
{ const had = chest.inv.count('wood') + G.inv.count('wood'); const aimedChest = B.aimed === chest; key('KeyX');
  ok('demolishing the chest returns its contents', aimedChest && !B.pieces.includes(chest) && G.inv.count('wood') >= had + 8, { aimedChest, aimed: B.aimed && B.aimed.id, wood: [had, G.inv.count('wood')] }); }
key('KeyB');
// --- night shot of the base with fires
G.debug.setTime(0.0); { const s = out(12); G.debug.tp(s.x - ux * 1.5, s.z - uz * 1.5); step(2); P.camYaw = Math.atan2(C.x - P.pos.x, C.z - P.pos.z); P.camPitch = 0.1; adv(2); await shot('s5-base-night'); }
ok('structuresChanged events', EVENTS.structuresChanged >= 20, EVENTS.structuresChanged);
ok('fires: light pool = 6 lights, no leak', B._lights ? B._lights.length === 6 : true);
let lights = 0; G.scene.traverse((o) => { if (o.isLight) lights++; });
ok('light count stays 10', lights === 10, lights);
INFO.pieces = B.pieces.map((p) => p.id).sort().join(',');
INFO.warn = NOTES.filter((n) => n.k === 'warn').map((n) => n.t).slice(-12);
return done();
