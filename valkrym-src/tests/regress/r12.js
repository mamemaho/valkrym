// R12 — regression: boat steering, food / torch in the boat and on a mount, arrows vs walls, torch light on the viking
// (review-fixes-core-player-combat-loop.md #5/#6/#9, #13, #14, #16, #17)
adv(1); clearWild(150);
const R = {};
const C = G.combat;
const aDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; else if (d < -Math.PI) d += Math.PI * 2; return d; };
const keep = () => { P.hp = P.attr.maxHp; P.hunger = 100; P.thirst = 100; P.stamina = P.attr.maxStamina; P.exhausted = false; };
G.debug.setTime(0.5);
G.debug.give('torch', 1); G.debug.give('cooked_meat', 5);
// ── boat
{
  const dk = W.dock.pos; const a = Math.atan2(dk.x - sp.x, dk.z - sp.z);
  let x = dk.x + 25, z = dk.z; for (let i = 0; i < 200 && W.getHeight(x, z) > -3; i++) { x += Math.sin(a) * 2; z += Math.cos(a) * 2; }
  x += Math.sin(a) * 60; z += Math.cos(a) * 60;
  const boat = G.boats.spawn(x, z, a); step(3);
  G.debug.tp(boat.pos.x + 1.6, boat.pos.z); step(4);
  R.boardLabel = P.interactTarget && P.interactTarget.label;
  key('KeyE'); step(3); R.inBoat = !!P.boat;
  ok('boarded the karve with E', P.boat === boat, R.boardLabel);
  const yaw0 = boat.yaw, p0 = { x: boat.pos.x, z: boat.pos.z };
  P.camYaw = yaw0 + Math.PI / 2; step(2);
  const camF = { x: Math.sin(P.camYaw), z: Math.cos(P.camYaw) }, hullF = { x: Math.sin(yaw0), z: Math.cos(yaw0) };
  keyDown('KeyW'); adv(7); keyUp('KeyW'); step(1);
  const dx = boat.pos.x - p0.x, dz = boat.pos.z - p0.z;
  R.boatW = { alongCam: +(dx * camF.x + dz * camF.z).toFixed(1), alongHull: +(dx * hullF.x + dz * hullF.z).toFixed(1), yawChange: +aDiff(yaw0, boat.yaw).toFixed(2), speed: +boat.speed.toFixed(2) };
  ok('#5 W rows towards where the camera looks (hull swings 90°)', R.boatW.alongCam > 12 && Math.abs(R.boatW.yawChange - Math.PI / 2) < 0.25, R.boatW);
  P.camYaw = boat.yaw; keyDown('KeyW'); adv(8); R.boatMax = +boat.speed.toFixed(2); keyUp('KeyW'); adv(4);
  ok('#5 karve still reaches full speed (> 7.2 m/s)', R.boatMax > 7.2 && R.boatMax < 8.6, R.boatMax);
  adv(6); const yaw1 = boat.yaw; P.camYaw = boat.yaw; step(1); keyDown('KeyS'); adv(4); keyUp('KeyS');
  R.boatS = { speed: +boat.speed.toFixed(2), yawChange: +aDiff(yaw1, boat.yaw).toFixed(2) };
  ok('#5 S alone backs water without turning', boat.speed < -0.5 && Math.abs(R.boatS.yawChange) < 0.3, R.boatS);
  adv(5);
  const yaw2 = boat.yaw; P.camYaw = boat.yaw; step(1); keyDown('KeyA'); adv(4); keyUp('KeyA');
  R.boatA = +aDiff(yaw2, boat.yaw).toFixed(2);
  ok('#5 A swings the bow to camera-left', R.boatA > 0.8, R.boatA);
  // #16 food in the boat
  P.hunger = 40; hotbarSelect('cooked_meat'); const m0 = G.inv.count('cooked_meat'); click(0); adv(1.2); R.eatInBoat = { ate: m0 - G.inv.count('cooked_meat'), hunger: +P.hunger.toFixed(0) };
  ok('#16 LMB eats in the boat', R.eatInBoat.ate === 1 && P.hunger > 45, R.eatInBoat);
  // #17 torch in the boat at night
  G.debug.setTime(0.0); adv(1); hotbarSelect('torch'); adv(1.5);
  R.torchInBoat = { intensity: +P.torchLight.intensity.toFixed(1), hand: P._eqState && P._eqState.hand };
  ok('#17 torch burns in the boat', P.torchLight.intensity > 10 && R.torchInBoat.hand === 'torch', R.torchInBoat);
  P.camYaw = boat.yaw + 0.5; P.camPitch = 0.3; adv(1);
  await shot('r12-boat-night-torch');
  key('KeyE'); step(3);
  ok('left the karve with E', !P.boat);
}
// ── torch on foot at night: the viking is lit, not a silhouette (#13)
{
  const spot = flatSpot(['beach', 'meadow'], W.spawnPoint, 0, 250, 20, 20);
  G.debug.tp(spot.x, spot.z); step(3); clearWild(200);
  hotbarSelect('torch'); P.camYaw = Math.PI; P.yaw = Math.PI; P.camPitch = 0.24; adv(2);
  const V = P.pos.constructor; const hand = P.model.getHandPosition(new V()); const L = P.torchLight.position; const cam = G.camera.position;
  const toCam = { x: cam.x - P.pos.x, z: cam.z - P.pos.z }; const tl = Math.hypot(toCam.x, toCam.z) || 1;
  R.torch = { intensity: +P.torchLight.intensity.toFixed(1), aboveHand: +(L.y - hand.y).toFixed(2), towardsCam: +(((L.x - hand.x) * toCam.x + (L.z - hand.z) * toCam.z) / tl).toFixed(2) };
  ok('#13 torch light sits above the flame and on the camera side of the viking', P.torchLight.intensity > 10 && R.torch.aboveHand > 0.3 && R.torch.towardsCam > 0.3, R.torch);
  await shot('r12-night-torch-back');
  // ── #16 eat from the saddle
  G.debug.setTime(0.5); adv(0.5); keep();
  const horse = G.creatures.spawn('horse', P.pos.x + 3, P.pos.z, { tamed: true, saddled: true, level: 2, mode: 'stay' }); step(3);
  G.debug.tp(horse.pos.x + 1.6, horse.pos.z); P.camYaw = -Math.PI / 2; step(4); key('KeyE'); step(3); R.mounted = P.mount === horse;
  P.hunger = 40; hotbarSelect('cooked_meat'); const m0 = G.inv.count('cooked_meat'); click(0); adv(1.2);
  R.eatMounted = m0 - G.inv.count('cooked_meat');
  ok('#16 LMB eats on the mount', R.mounted && R.eatMounted === 1, R);
  key('KeyE'); step(3);
  G.creatures.release(horse); horse.pos.x += 300; G.creatures.damage(horse, 1e9, {}); adv(0.5);
  // ── #14 arrows vs wall / palisade at 20 / 30 / 60 Hz
  G.debug.give('bow', 1); G.debug.give('arrow', 80); hotbarSelect('bow'); if (P.ammoType !== 'arrow') key('KeyQ');
  const g = W.getHeight(spot.x, spot.z);
  B._addPiece('wall', spot.x, g, spot.z - 6, 0);
  B._addPiece('palisade', spot.x + 12, W.getHeight(spot.x + 12, spot.z - 6), spot.z - 6, 0);
  G.events.emit('structuresChanged'); step(2);
  const volley = (px, hz) => { let stopped = 0, passed = 0; for (let i = 0; i < 12; i++) { keep(); G.debug.tp(px + (i % 3 - 1) * 0.8, spot.z - 6 + 3 + i * 0.9); step(2); aim3(px + (i % 3 - 1) * 0.8, P.pos.y + 1.4, spot.z - 6); C.cooldown = 0; click(0); let done_ = false; for (let k = 0; k < hz * 2.5 && !done_; k++) { G.loop.step(1 / hz); const a = C.arrows.find((q) => q.active && !q.stuck); const s = C.arrows.find((q) => q.active && q.stuck); if (a && a.pos.z < spot.z - 6 - 0.6) { passed++; done_ = true; } else if (!a && k > hz * 0.9) { done_ = true; if (s && s.pos.z > spot.z - 6 - 0.5) stopped++; else passed++; } } for (const q of C.arrows) if (q.active) C._freeArrow(q); } return { stopped, passed }; };
  R.wall30 = volley(spot.x, 30); R.wall60 = volley(spot.x, 60); R.wall20 = volley(spot.x, 20); R.pal60 = volley(spot.x + 12, 60); R.pal20 = volley(spot.x + 12, 20);
  ok('#14 wall and palisade stop every arrow (12 each at 20 / 30 / 60 Hz)', [R.wall30, R.wall60, R.wall20, R.pal60, R.pal20].every((v) => v.passed === 0 && v.stopped === 12), [R.wall30, R.wall60, R.wall20, R.pal60, R.pal20]);
}
INFO.R = R;
return done({ dead: P.dead });
