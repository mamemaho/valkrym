// 6. Boat: place a karve at the coast, board, row, never on land, leave onto the shore
adv(1);
const B = G.building, W = G.world;
G.debug.unlockAll();
for (const [id, n] of [['wood', 200], ['hide', 30], ['fiber', 80], ['iron_ingot', 20], ['stone', 30]]) G.debug.give(id, n);
P.attr.carry = 5000;
const dock = W.dock.pos; INFO.dock = { x: dock.x, y: dock.y, z: dock.z };
const sp = W.spawnPoint;
G.debug.tp(sp.x, sp.z); step(3); clearWild(120);
// karve without a workbench → refused
G.debug.tp(dock.x, dock.z); step(3);
INFO.onPier = { y: P.pos.y, terrain: W.terrainHeight(P.pos.x, P.pos.z) };
// find a pier spot with deep water beside it
let stand = null, water = null;
for (let z = sp.z + 4; z < sp.z + 60 && !stand; z += 1) {
  if (W.getHeight(16, z) < 1.0) continue;                        // must stand on the deck / beach
  for (const dx of [-6, 6, -7, 7, -5, 5]) { if (W.getHeight(16 + dx, z) < -0.75 && W.getHeight(16 + dx * 1.4, z) < -0.75) { stand = { x: 16, z }; water = { x: 16 + dx, z }; break; } }
}
INFO.stand = stand; INFO.water = water; INFO.depth = water && W.getHeight(water.x, water.z);
ok('found a launch spot at the pier', !!stand);
G.debug.tp(stand.x, stand.z); step(3);
key('KeyB'); B.select('karve'); aimAt(water.x, water.z); step(3);
ok('karve needs a workbench', B.ghostValid === false && /Werkbank/.test(B.ghostReason), B.ghostReason);
await shot('s6-karve-ghost-red');
key('KeyB');
// workbench on the beach at the foot of the pier (within 12 m of the player's launch position)
let wbSpot = null;
for (let z = stand.z; z > stand.z - 12 && !wbSpot; z -= 0.5) for (const dx of [3, -3, 4, -4, 5, -5]) { const h = W.terrainHeight(16 + dx, z); if (h > 0.35 && Math.hypot(dx, z - stand.z) < 11) { wbSpot = { x: 16 + dx, z }; break; } }
INFO.wbSpot = wbSpot;
ok('beach spot for the workbench within reach', !!wbSpot);
G.debug.tp(wbSpot.x, wbSpot.z - 3.5); step(3);
const wb = place('workbench', wbSpot.x, wbSpot.z);
ok('workbench placed at the waterline', !!wb, INFO.placeFail_workbench);
G.debug.tp(stand.x, stand.z); step(3);
INFO.wbDist = wb ? dist2(wb.pos, P.pos) : null;
key('KeyB'); B.select('karve'); aimAt(water.x, water.z); step(3);
ok('karve ghost valid on the water', B.ghostValid === true, B.ghostReason);
await shot('s6-karve-ghost-green');
// on land → refused
aimAt(stand.x, stand.z - 5); step(3);
ok('karve on land refused', B.ghostValid === false, B.ghostReason); INFO.landReason = B.ghostReason;
aimAt(water.x, water.z); step(3);
const nb0 = G.boats.list.length, wood0 = G.inv.count('wood');
click(2);
ok('karve launched (RMB) → boat spawned, cost consumed', G.boats.list.length === nb0 + 1 && G.inv.count('wood') === wood0 - 80, { boats: G.boats.list.length, reason: B.ghostReason });
const boat = G.boats.list[G.boats.list.length - 1];
ok('launch notification', noted(/Karve liegt im Wasser/));
ok('boat floats on water', boat && W.getHeight(boat.pos.x, boat.pos.z) < -0.3 && Math.abs(boat.pos.y) < 0.8, boat && { h: W.getHeight(boat.pos.x, boat.pos.z), y: boat.pos.y });
key('KeyB'); adv(1);
// --- board with E from the pier
// from the pier the hull is out of reach → wade / swim over to it (the realistic way aboard)
INFO.labelFromPier = P.interactTarget && P.interactTarget.label; INFO.pierDist = dist2(P.pos, boat.pos);
{ const sx = Math.sign(stand.x - boat.pos.x); G.debug.tp(boat.pos.x + sx * 2.3, boat.pos.z); step(4); }
INFO.wading = { swimming: P.swimming, y: P.pos.y, ground: W.getHeight(P.pos.x, P.pos.z) };
let lbl = P.interactTarget && P.interactTarget.label;
INFO.boardLabel = lbl; INFO.boardDist = dist2(P.pos, boat.pos);
ok('label: Karve besteigen', /Karve besteigen/.test(lbl || ''), lbl);
key('KeyE'); step(3);
ok('boarded via E', P.boat === boat && boat.occupied, { boat: !!P.boat });
ok('player sits in the boat', dist2(P.pos, boat.pos) < 2 && fin(P.pos.y));
adv(1.5);
ok('camera zoomed out (~10 m)', P.camDist > 8 && P.camDist < 11.5, P.camDist);
await shot('s6-in-boat');
// --- row: W for 10 s straight out to sea (boat heading), sampling "on water"
const samples = []; let onLand = 0;
const sample = () => { const h = W.getHeight(boat.pos.x, boat.pos.z); samples.push(h); if (h > -0.3) onLand++; };
const b0 = { x: boat.pos.x, z: boat.pos.z };
// turn to face the open sea (south, +Z): the karve rows where the camera looks → look south and hold W
let t = 0; const want = 0; // yaw 0 = +Z
const dyaw = () => { let d = want - boat.yaw; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
const yawStart = boat.yaw;
P.camYaw = want; keyDown('KeyW');
while (Math.abs(dyaw()) > 0.25 && t < 40) { adv(0.25); t += 0.25; sample(); }
INFO.turnSeconds = t; INFO.yaw = [yawStart, boat.yaw];
ok('the boat turns to where the camera looks (W)', Math.abs(dyaw()) <= 0.25, { yawStart, yaw: boat.yaw, t });
for (let i = 0; i < 24; i++) { adv(0.5); sample(); }
INFO.rowSpeed = +boat.speed.toFixed(2);
await shot('s6-rowing');
keyUp('KeyW'); step(2);
const rowed = Math.hypot(boat.pos.x - b0.x, boat.pos.z - b0.z);
ok('boat moves (≥ 40 m in ~12 s)', rowed > 40 && INFO.rowSpeed > 4, { rowed, speed: INFO.rowSpeed });
ok('boat speed ≤ ~8 m/s', INFO.rowSpeed <= 8.6, INFO.rowSpeed);
// astern
keyDown('KeyS'); adv(4); keyUp('KeyS'); ok('S rows astern', boat.speed < -0.3, boat.speed); adv(3);
// --- back to the shore: head north (yaw π) and row until the boat grounds
t = 0;
const dy2 = () => { let d = Math.PI - boat.yaw; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
P.camYaw = Math.PI; keyDown('KeyW');
let still = 0;
while (t < 90 && still < 16) { adv(0.25); t += 0.25; sample(); if (Math.abs(boat.speed) < 0.25 && W.getHeight(boat.pos.x, boat.pos.z - 6) > -0.5) still++; else still = 0; }
// keep pushing against the beach for 6 more seconds
for (let i = 0; i < 24; i++) { adv(0.25); sample(); }
keyUp('KeyW'); step(2);
INFO.grounded = { t, x: boat.pos.x, z: boat.pos.z, h: W.getHeight(boat.pos.x, boat.pos.z), ahead: W.getHeight(boat.pos.x + Math.sin(boat.yaw) * 5, boat.pos.z + Math.cos(boat.yaw) * 5), speed: boat.speed };
ok('boat reaches the shore and stops', Math.abs(boat.speed) < 1 && INFO.grounded.ahead > -0.6, INFO.grounded);
ok('boat never on land (hull centre always over water)', onLand === 0, { onLand, max: Math.max(...samples), n: samples.length });
await shot('s6-beached');
// --- leave onto the shore
key('KeyE'); step(4);
ok('left the boat via E', !P.boat && !boat.occupied);
const gh = W.getHeight(P.pos.x, P.pos.z);
ok('disembark lands on the shore / shallows', gh > -1.1 && Math.abs(P.pos.y - Math.max(gh, P.pos.y)) < 0.01 && P.pos.y - gh < 0.4 && dist2(P.pos, boat.pos) < 10, { gh, y: P.pos.y, swimming: P.swimming, d: dist2(P.pos, boat.pos) });
adv(2);
ok('not swimming after disembark at the beach', !P.swimming && fin(P.pos.y), { swimming: P.swimming, y: P.pos.y });
ok('boat drifts to a stop and stays on water', (() => { adv(8); return Math.abs(boat.speed) < 0.3 && W.getHeight(boat.pos.x, boat.pos.z) < -0.25; })(), { speed: boat.speed });
// re-board from the shore + leave in open water → swims
G.debug.tp(P.pos.x, P.pos.z); step(4);
lbl = P.interactTarget && P.interactTarget.label; INFO.reboardLabel = lbl;
ok('boat can be boarded again from the shore', /Karve besteigen/.test(lbl || ''), { lbl, d: dist2(P.pos, boat.pos) });
key('KeyE'); step(3);
// B is refused aboard
key('KeyB'); ok('no build mode aboard', !B.active);
keyDown('KeyS'); adv(12); keyUp('KeyS'); adv(4);
key('KeyE'); step(4);
ok('leaving in open water → swimming next to the boat', !P.boat && (P.swimming || W.getHeight(P.pos.x, P.pos.z) > -1.1), { swimming: P.swimming, gh: W.getHeight(P.pos.x, P.pos.z), d: dist2(P.pos, boat.pos) });
adv(2);
ok('positions finite', fin(P.pos.x) && fin(P.pos.y) && fin(boat.pos.x) && fin(boat.pos.y));
INFO.notes = NOTES.filter((n) => n.k !== 'item').map((n) => n.t).slice(-8);
return done();
