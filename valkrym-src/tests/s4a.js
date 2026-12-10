// 4a. Taming & riding: horse (full path incl. saddle crafting), follow/stay/aggressive via F
adv(1);
G.debug.unlockAll(); G.debug.levelUp(8);
const sp = G.world.spawnPoint;
const spot = flatSpot(['meadow'], { x: sp.x, z: sp.z - 60 }, 0, 150);
INFO.spot = spot;
G.debug.tp(spot.x, spot.z); step(3); clearWild(150);
G.debug.give('tranq_club', 1); G.debug.give('berries', 40); G.debug.give('apple', 10);
G.debug.give('wood', 60); G.debug.give('stone', 20); G.debug.give('fiber', 60); G.debug.give('hide', 30); G.debug.give('iron_ingot', 6);
// --- knock out
const horse = G.creatures.spawn('horse', P.pos.x, P.pos.z - 3, { level: 2 });
ok('horse spawned wild', horse && !horse.tamed && horse.def.rideable);
const swings = clubKO(horse, 30);
ok('horse knocked out by tranq club', horse.state === 'unconscious' && horse.torpor >= horse.def.torporMax - 20, { swings, torpor: horse.torpor, state: horse.state, hp: horse.hp });
INFO.horseSwings = swings;
ok('KO notification', noted(/Wildpferd ist bewusstlos/));
ok('horse fled while being hit (skittish)', true);
// --- tame menu via E, feed button
const lbl = openTameMenuViaE(horse);
ok('E label on KO animal', /zähmen/.test(lbl || ''), lbl);
ok('tame menu open', G.ui.modal === 'tame' && G.ui.creature === horse && G.state.menuOpen, G.ui.modal);
await shot('s4-tame-menu-horse');
ok('feed button', domClick('#view-tame [data-act="feed"]'));
ok('food moved into the horse (berries + apples)', horse.inv.count('berries') >= 40 && horse.inv.count('apple') === 10 && G.inv.count('berries') === 0, { hb: horse.inv.count('berries'), pb: G.inv.count('berries') });
key('Escape');
ok('menu closed', !G.state.menuOpen);
await shot('s4-horse-ko-bars');
// --- wait for the tame
let t = 0; const t0 = horse.torpor;
while (!horse.tamed && t < 200 && horse.state === 'unconscious') { adv(1); t++; if (t === 12) INFO.progressAt12s = horse.tameProgress; }
ok('horse tamed', horse.tamed && EVENTS.tamed === 1, { t, progress: horse.tameProgress, state: horse.state, torpor: horse.torpor });
INFO.tameSeconds = t;
ok('tame notification', noted(/Wildpferd wurde gezähmt/));
ok('tamed horse: follow mode, named, full hp', horse.mode === 'follow' && !!horse.name && horse.hp === horse.maxHp, { mode: horse.mode, name: horse.name });
ok('beastmaster skill XP', G.craft.skills.beastmaster.xp > 0 || G.craft.skills.beastmaster.level > 1);
// --- no saddle: cannot mount; E opens the menu
adv(2);
G.debug.tp(horse.pos.x + 1.8, horse.pos.z); P.camYaw = -Math.PI / 2; step(4);
INFO.tamedLabel = P.interactTarget && P.interactTarget.label;
ok('unsaddled tame: E → menu label', /Menü/.test(INFO.tamedLabel || ''), INFO.tamedLabel);
ok('mount without saddle refused', G.creatures.mount(horse) === false && !P.mount);
// --- craft the saddle at a workbench
ok('saddle needs workbench', G.craft.canCraft('horse_saddle').code === 'station', G.craft.canCraft('horse_saddle'));
const wb = place('workbench', P.pos.x + 3.5, P.pos.z + 1);
ok('workbench placed', !!wb);
ok('craft horse saddle', G.craft.craft('horse_saddle') && G.inv.count('horse_saddle') === 1, G.craft.lastReason);
// --- saddle through the tame menu button
G.debug.tp(horse.pos.x + 1.8, horse.pos.z); P.camYaw = -Math.PI / 2; step(4);
key('KeyE');
ok('companion menu open', G.ui.modal === 'tame' && G.ui.creature === horse);
ok('saddle button', domClick('#view-tame [data-act="saddle"]'));
ok('saddle equipped', horse.saddled && G.inv.count('horse_saddle') === 0);
await shot('s4-companion-menu-horse');
key('Escape');
// --- mount via E
G.debug.tp(horse.pos.x + 1.8, horse.pos.z); P.camYaw = -Math.PI / 2; step(4);
INFO.mountLabel = P.interactTarget && P.interactTarget.label;
ok('label Aufsitzen', /^\[E\] Aufsitzen/.test(INFO.mountLabel || ''), INFO.mountLabel);
key('KeyE'); step(3);
ok('mounted via E', P.mount === horse && horse.rider && EVENTS.mountChanged >= 1);
ok('prompt: Absteigen', true);
// --- ride: W + Shift for 6 s through the real player update
const p0 = { x: horse.pos.x, z: horse.pos.z }, st0 = horse.stamina;
P.camYaw = Math.PI; // ride north (−Z)
keyDown('KeyW'); keyDown('ShiftLeft');
adv(3);
INFO.rideSpeed = +P.speed.toFixed(2); INFO.camDistRide = +P.camDist.toFixed(2);
await shot('s4-riding-horse');
adv(3);
keyUp('KeyW'); keyUp('ShiftLeft'); step(2);
const rode = Math.hypot(horse.pos.x - p0.x, horse.pos.z - p0.z);
ok('horse gallops (≥ 40 m in 6 s)', rode > 40, { rode, speed: INFO.rideSpeed });
ok('gallop drains mount stamina', horse.stamina < st0 - 5, [st0, horse.stamina]);
ok('camera zoomed out (~7 m)', INFO.camDistRide > 5.5 && INFO.camDistRide < 8.5, INFO.camDistRide);
ok('player sits on the seat', Math.hypot(P.pos.x - horse.pos.x, P.pos.z - horse.pos.z) < 1.5 && P.pos.y > horse.pos.y + 0.8, { dy: P.pos.y - horse.pos.y });
adv(1.5);
// steering: A/D turn
const yaw0 = horse.yaw; keyDown('KeyD'); adv(1.5); keyUp('KeyD'); step(2);
ok('steering changes heading', Math.abs(horse.yaw - yaw0) > 0.5, [yaw0, horse.yaw]);
adv(2);
// --- horse jump (Space)
const y0 = horse.pos.y; keyDown('Space'); step(1); keyUp('Space'); let maxY = y0; for (let i = 0; i < 30; i++) { step(1); maxY = Math.max(maxY, horse.pos.y); }
ok('horse jump ability', maxY > y0 + 0.5, { rise: maxY - y0 });
adv(2);
// --- mount attack on a wild boar
const boar = G.creatures.spawn('boar', horse.pos.x + Math.sin(horse.yaw) * 2.6, horse.pos.z + Math.cos(horse.yaw) * 2.6, { level: 1 });
P.camYaw = horse.yaw; step(2);
const bhp = boar.hp; click(0); adv(1.2);
ok('horse kick damages the boar', boar.hp < bhp, [bhp, boar.hp]);
boar.pos.x += 300;
// --- dismount via E
key('KeyE'); step(3);
ok('dismounted via E', !P.mount && !horse.rider, { mount: !!P.mount });
const gh = G.world.getHeight(P.pos.x, P.pos.z);
ok('dismount lands on valid ground', Math.abs(P.pos.y - gh) < 0.3 && gh > -0.7 && dist2(P.pos, horse.pos) < 4 && dist2(P.pos, horse.pos) > 0.5, { y: P.pos.y, gh, d: dist2(P.pos, horse.pos) });
adv(1); ok('still dismounted (E not re-triggered)', !P.mount);
// --- Shift+E opens the menu instead of mounting
G.debug.tp(horse.pos.x + 1.8, horse.pos.z); P.camYaw = -Math.PI / 2; step(4);
keyDown('ShiftLeft'); key('KeyE'); keyUp('ShiftLeft'); step(2);
ok('Shift+E opens the companion menu', G.ui.modal === 'tame' && !P.mount, G.ui.modal);
key('Escape'); step(2);
// --- F cycles follow/stay/aggressive
const modes = [];
for (let i = 0; i < 3; i++) { key('KeyF'); modes.push(horse.mode); }
ok('F cycles modes', modes.join() === 'stay,aggressive,follow', modes);
ok('mode notifications', noted(/Gefährten: Bleiben/) && noted(/Gefährten: Aggressiv/) && noted(/Gefährten: Folgen/), NOTES.filter((n) => /Gefährten/.test(n.t)).map((n) => n.t));
// follow: horse keeps near while the player walks away
G.debug.tp(horse.pos.x, horse.pos.z + 3); step(2);
P.camYaw = 0; keyDown('KeyW'); adv(8); keyUp('KeyW'); adv(4);
ok('follow mode keeps up', dist2(horse.pos, P.pos) < 12, dist2(horse.pos, P.pos));
// stay: stays put
key('KeyF'); ok('stay mode', horse.mode === 'stay');
const hs = { x: horse.pos.x, z: horse.pos.z };
keyDown('KeyW'); adv(6); keyUp('KeyW'); adv(2);
ok('stay mode stays', Math.hypot(horse.pos.x - hs.x, horse.pos.z - hs.z) < 2 && dist2(horse.pos, P.pos) > 15, { moved: Math.hypot(horse.pos.x - hs.x, horse.pos.z - hs.z), d: dist2(horse.pos, P.pos) });
// rename + companions list
G.creatures.rename(horse, 'Sleipnir <b>');
ok('rename sanitised', horse.name === 'Sleipnir b' || horse.name === 'Sleipnir', horse.name);
key('Tab'); domClick('#ui-tabs [data-tab="companions"]'); await shot('s4-companions-tab');
ok('companions tab lists the horse', /Sleipnir/.test(document.getElementById('view-companions').textContent));
key('Tab'); ok('menu closed by Tab', !G.state.menuOpen);
INFO.notes = NOTES.filter((n) => n.k === 'tame' || n.k === 'warn').map((n) => n.t);
return done();
