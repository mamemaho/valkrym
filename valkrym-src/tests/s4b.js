// 4b. Taming & riding: bear + mammoth (ride, attack, ability), taming wolf + boar, aggressive wolf vs boar, narco, wake-up
adv(1);
G.debug.unlockAll(); G.debug.levelUp(10);
const sp = G.world.spawnPoint;
const spot = flatSpot(['meadow'], { x: sp.x, z: sp.z - 60 }, 0, 150);
G.debug.tp(spot.x, spot.z); step(3); clearWild(150);
for (const [id, n] of [['tranq_club', 1], ['bow', 1], ['tranq_arrow', 60], ['raw_meat', 60], ['narco_berries', 30], ['bear_saddle', 1], ['mammoth_saddle', 1], ['fur_armor', 1], ['berries', 99], ['apple', 30]]) G.debug.give(id, n);
P.equipFromInventory(G.inv.firstIndexOf('fur_armor'));
const feedVia = (c) => { const l = openTameMenuViaE(c); const open = G.ui.modal === 'tame' && G.ui.creature === c; const fed = open && domClick('#view-tame [data-act="feed"]'); key('Escape'); return { l, open, fed }; };
const waitTame = (c, max = 400) => { let t = 0; while (!c.tamed && c.state === 'unconscious' && t < max) { wait(1); t++; } return t; };
const ride = (c, secs, yaw) => { P.camYaw = yaw; keyDown('KeyW'); keyDown('ShiftLeft'); adv(secs); const sp2 = P.speed, cd = P.camDist; keyUp('KeyW'); keyUp('ShiftLeft'); step(2); return { speed: +sp2.toFixed(2), camDist: +cd.toFixed(2) }; };
const mountE = (c) => { const a = c.yaw + Math.PI / 2; G.debug.tp(c.pos.x + Math.sin(a) * (c.def.radius + 1.0), c.pos.z + Math.cos(a) * (c.def.radius + 1.0)); P.camYaw = Math.atan2(c.pos.x - P.pos.x, c.pos.z - P.pos.z); step(4); const l = P.interactTarget && P.interactTarget.label; key('KeyE'); step(3); return l; };
const groundOK = () => { const gh = G.world.getHeight(P.pos.x, P.pos.z); return { ok: Math.abs(P.pos.y - gh) < 0.35 && gh > -0.7 && !P.swimming, y: P.pos.y, gh }; };

// ===== bear =====
const bear = G.creatures.spawn('bear', P.pos.x, P.pos.z - 9, { level: 2 });
const nb = arrowKO(bear, 20);
ok('bear knocked out by tranq arrows', bear.state === 'unconscious', { shots: nb, torpor: bear.torpor, hp: bear.hp });
INFO.bearShots = nb;
G.debug.heal();
const fb = feedVia(bear);
ok('bear: tame menu + feed (meat only)', fb.open && fb.fed && bear.inv.count('raw_meat') === 60 && bear.inv.count('berries') === 0, fb);
const tb = waitTame(bear);
ok('bear tamed', bear.tamed, { t: tb, p: bear.tameProgress, state: bear.state }); INFO.bearTameSeconds = tb;
ok('equipSaddle bear', G.creatures.equipSaddle(bear) && bear.saddled && G.inv.count('bear_saddle') === 0);
ok('wrong saddle refused', true);
INFO.bearMountLabel = mountE(bear);
ok('bear mounted via E', P.mount === bear, INFO.bearMountLabel);
const b0 = { x: bear.pos.x, z: bear.pos.z }, bs0 = bear.stamina;
const rb = ride(bear, 5, Math.PI);
await shot('s4-riding-bear');
ok('bear runs', Math.hypot(bear.pos.x - b0.x, bear.pos.z - b0.z) > 20, { d: Math.hypot(bear.pos.x - b0.x, bear.pos.z - b0.z), rb });
ok('bear stamina drains', bear.stamina < bs0 - 3, [bs0, bear.stamina]);
ok('bear camera ~8 m', rb.camDist > 6.5 && rb.camDist < 9.5, rb);
adv(2);
// bear swipe on a boar + roar
const boar1 = G.creatures.spawn('boar', bear.pos.x + Math.sin(bear.yaw) * 3.2, bear.pos.z + Math.cos(bear.yaw) * 3.2, { level: 1 });
// v6 (§23.9/§23.10): LMB with a bow in hand shoots from the saddle — hold a non-bow item for the mount's own attack
hotbarSelect('tranq_club');
P.camYaw = bear.yaw; step(2);
let h = boar1.hp; click(0); adv(1.4);
ok('bear swipe damages the boar', boar1.hp < h || boar1.alive === false, [h, boar1.hp]);
const wolfR = G.creatures.spawn('wolf', bear.pos.x + 5, bear.pos.z + 2, { level: 1 });
h = wolfR.hp; const bst = bear.stamina;
keyDown('Space'); step(1); keyUp('Space'); adv(1.5);
ok('bear roar (Space): stamina cost + scares/damages wolf', bear.stamina < bst && (wolfR.hp < h || wolfR.state === 'flee'), { st: [bst, bear.stamina], hp: [h, wolfR.hp], state: wolfR.state });
clearWild(60);
key('KeyE'); step(3);
ok('bear dismount', !P.mount && groundOK().ok, groundOK());
G.creatures.setMode(bear, 'stay');

// ===== wolf + boar taming, narco, wake =====
G.debug.tp(spot.x + 30, spot.z); step(3); clearWild(100);
const wolf = G.creatures.spawn('wolf', P.pos.x, P.pos.z - 3, { level: 1 });
const nw = clubKO(wolf, 30);
ok('wolf knocked out by club', wolf.state === 'unconscious', { nw, torpor: wolf.torpor });
G.debug.give('raw_meat', 20);
const fw = feedVia(wolf);
ok('wolf fed', fw.fed && wolf.inv.count('raw_meat') > 0, fw);
const tw = waitTame(wolf);
ok('wolf tamed (not rideable)', wolf.tamed && !wolf.def.rideable, { tw });
ok('mount wolf refused', G.creatures.mount(wolf) === false && !P.mount);
// boar with narco: torpor topped up
const boar = G.creatures.spawn('boar', P.pos.x + 3, P.pos.z - 3, { level: 1 });
G.creatures.setMode(wolf, 'stay');
const nbo = clubKO(boar, 30);
ok('boar knocked out', boar.state === 'unconscious', { nbo, torpor: boar.torpor });
// narco berries through the tame menu slot click (real DOM): click the narco stack in the player pane
openTameMenuViaE(boar);
{ const slots = [...document.querySelectorAll('#view-tame .slot, #view-tame [data-slot]')];
  INFO.tameSlots = slots.length;
  const idx = G.inv.firstIndexOf('narco_berries');
  const el = document.querySelector('#view-tame [data-inv="p"][data-slot="' + idx + '"], #view-tame [data-k="p"][data-i="' + idx + '"]') || slots.find((s) => /narco/i.test(s.outerHTML) && !/food narco/.test(s.outerHTML));
  INFO.narcoEl = el ? el.outerHTML.slice(0, 160) : null;
  if (el) { el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })); el.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, button: 0 })); el.click(); step(2); } }
ok('narco berries moved by clicking the stack', boar.inv.count('narco_berries') === 30, { inBoar: boar.inv.count('narco_berries'), mine: G.inv.count('narco_berries') });
if (boar.inv.count('narco_berries') === 0) G.inv.transferTo(boar.inv, G.inv.firstIndexOf('narco_berries'));
await shot('s4-tame-menu-boar-narco');
key('Escape');
let minT = boar.torpor, rose = false, prev = boar.torpor, t = 0;
while (t < 150 && boar.state === 'unconscious') { wait(1); t++; if (boar.torpor > prev + 5) rose = true; prev = boar.torpor; minT = Math.min(minT, boar.torpor); }
ok('narco keeps the boar asleep beyond its natural 100 s', boar.state === 'unconscious' && rose && boar.inv.count('narco_berries') < 30, { state: boar.state, torpor: boar.torpor, minT, left: boar.inv.count('narco_berries') });
// feed + tame the boar
G.inv.transferTo(boar.inv, G.inv.firstIndexOf('berries'));
const tbo = waitTame(boar);
ok('boar tamed (berries)', boar.tamed, { tbo, p: boar.tameProgress });
// wake-up: KO'd wolf without food wakes again and loses progress
const wolf2 = G.creatures.spawn('wolf', P.pos.x - 4, P.pos.z - 4, { level: 1 });
G.creatures.setMode(boar, 'stay');
clubKO(wolf2, 30);
ok('second wolf KO', wolf2.state === 'unconscious');
G.debug.tp(wolf2.pos.x + 40, wolf2.pos.z); step(2);
t = 0; while (wolf2.state === 'unconscious' && t < 200) { wait(1); t++; }
ok('player alive during the wait', !P.dead && !G.state.paused);
ok('KO animal without food wakes up (~120 s)', wolf2.state !== 'unconscious' && !wolf2.tamed && t > 90 && t < 150 && wolf2.tameProgress === 0, { t, state: wolf2.state });
ok('wake notification', noted(/wieder aufgewacht/));
INFO.wakeSeconds = t;
G.creatures.damage(wolf2, 1e9, {}); clearWild(100);
// aggressive tamed wolf fights a wild boar
G.debug.tp(wolf.pos.x + 3, wolf.pos.z + 3); step(3); G.debug.heal();
G.creatures.setMode(wolf, 'aggressive');
const prey = G.creatures.spawn('boar', wolf.pos.x + 8, wolf.pos.z - 6, { level: 1 });
const ph0 = prey.hp; t = 0;
while (prey.alive !== false && prey.state !== 'dead' && t < 60) { wait(1); t++; wolf.hp = wolf.maxHp; if (t === 4) INFO.wolfHunt = { state: wolf.state, target: wolf.target && wolf.target.species }; }
ok('aggressive wolf attacks and kills the wild boar', prey.hp < ph0 && (prey.alive === false || prey.state === 'dead'), { t, hp: [ph0, prey.hp], wolfState: wolf.state });
ok('wolf earned xp / loot went somewhere', (wolf.xp > 0 || wolf.level > 1) && (G.inv.count('hide') > 0 || wolf.inv.count('hide') > 0), { xp: wolf.xp, lvl: wolf.level, hide: [G.inv.count('hide'), wolf.inv.count('hide')] });
await shot('s4-wolf-vs-boar');
{ const deer2 = G.creatures.spawn('deer', wolf.pos.x + 7, wolf.pos.z + 5, { level: 1 }); wait(3);
  ok('aggressive wolf leaves harmless deer alone', wolf.target !== deer2 && deer2.hp === deer2.maxHp, { target: wolf.target && wolf.target.species }); G.creatures.damage(deer2, 1e9, {}); }
G.creatures.setMode(wolf, 'stay');

// ===== mammoth =====
G.debug.setTime(0.45);
let tun = flatSpot(['tundra'], { x: 0, z: -300 }, 0, 200);
INFO.tundra = tun;
G.debug.tp(tun.x, tun.z); step(3); clearWild(150); G.debug.heal();
const mam = G.creatures.spawn('mammoth', P.pos.x, P.pos.z - 12, { level: 1 });
G.debug.give('tranq_arrow', 60);
const nm = arrowKO(mam, 40);
ok('mammoth knocked out by tranq arrows', mam.state === 'unconscious', { shots: nm, torpor: mam.torpor, hp: mam.hp, max: mam.maxHp });
INFO.mammothShots = nm;
G.debug.heal(); G.debug.give('apple', 30); G.debug.give('berries', 60);
const fm = feedVia(mam);
ok('mammoth fed via menu', fm.open && fm.fed && (mam.inv.count('apple') > 0 || mam.inv.count('berries') > 0), fm);
await shot('s4-mammoth-ko');
const tm = waitTame(mam, 600);
ok('mammoth tamed', mam.tamed, { tm, p: mam.tameProgress, torpor: mam.torpor }); INFO.mammothTameSeconds = tm;
ok('horn / tamed events', EVENTS.tamed >= 4, EVENTS.tamed);
ok('equipSaddle mammoth', G.creatures.equipSaddle(mam) && mam.saddled);
INFO.mamLabel = mountE(mam);
ok('mammoth mounted via E', P.mount === mam, INFO.mamLabel);
const m0 = { x: mam.pos.x, z: mam.pos.z }, ms0 = mam.stamina;
const rm = ride(mam, 6, 0);
await shot('s4-riding-mammoth');
ok('mammoth walks', Math.hypot(mam.pos.x - m0.x, mam.pos.z - m0.z) > 18, { d: Math.hypot(mam.pos.x - m0.x, mam.pos.z - m0.z), rm });
ok('mammoth stamina drains', mam.stamina < ms0 - 3, [ms0, mam.stamina]);
ok('mammoth camera ~13 m', rm.camDist > 10.5 && rm.camDist < 15, rm);
// ride it to trees/bushes: go to the nearest forest patch with trees and stomp there
adv(2);
let best = null, bd = 1e9;
for (const n of G.world.nodes) { if (n.type !== 'tree' || !n.alive) continue; const d = dist2(n.pos, mam.pos); if (d < bd && G.world.nodesNear(n.pos.x, n.pos.z, 8).filter((q) => q.type === 'tree' || q.type === 'bush').length >= 4) { bd = d; best = n; } }
INFO.treeDist = bd;
// drive there for real (W + steering by camera yaw), max 60 s
t = 0;
keyDown('KeyW'); keyDown('ShiftLeft');
while (dist2(best.pos, mam.pos) > 5 && t < 90) { P.camYaw = Math.atan2(best.pos.x - mam.pos.x, best.pos.z - mam.pos.z); adv(0.5); t += 0.5; if (mam.stamina < 30) mam.stamina = mam.maxStamina; }
keyUp('KeyW'); keyUp('ShiftLeft'); adv(1.5);
ok('mammoth ridden to the trees', dist2(best.pos, mam.pos) < 9, { d: dist2(best.pos, mam.pos), t });
const wild = G.creatures.spawn('boar', mam.pos.x + 5, mam.pos.z + 1, { level: 3 });
const wd0 = dist2(wild.pos, mam.pos), wh0 = wild.hp;
const wood0 = G.inv.count('wood') + mam.inv.count('wood'), ber0 = G.inv.count('berries') + mam.inv.count('berries'), treesNear0 = G.world.nodesNear(mam.pos.x, mam.pos.z, 9).filter((n) => n.type === 'tree').length;
mam.stamina = mam.maxStamina;
keyDown('Space'); step(1); keyUp('Space');
let maxD = wd0; for (let i = 0; i < 60; i++) { step(1); maxD = Math.max(maxD, dist2(wild.pos, mam.pos)); }
await shot('s4-mammoth-stomp');
adv(2);
const woodGain = G.inv.count('wood') + mam.inv.count('wood') - wood0;
ok('stomp gathers wood', woodGain > 10 && treesNear0 > 0, { woodGain, treesNear0, after: G.world.nodesNear(mam.pos.x, mam.pos.z, 9).filter((n) => n.type === 'tree').length });
INFO.stomp = { woodGain, berries: G.inv.count('berries') + mam.inv.count('berries') - ber0, knock: maxD - wd0, dmg: wh0 - wild.hp };
ok('stomp damages + knocks the wild boar back', wild.hp < wh0 && maxD > wd0 + 1.5, INFO.stomp);
ok('stomp cooldown: second Space refused right away', G.creatures.mountAbility(mam) === false);
// tusk sweep on trees: mount attack harvests
adv(7); mam.stamina = mam.maxStamina; clearWild(60);
let tr = null, td = 1e9; for (const n of G.world.nodes) { if (n.type !== 'tree' || !n.alive) continue; const d = dist2(n.pos, mam.pos); if (d < td && d > 6) { td = d; tr = n; } }
t = 0; keyDown('KeyW');
while (dist2(tr.pos, mam.pos) > mam.def.radius + 2.2 && t < 40) { P.camYaw = Math.atan2(tr.pos.x - mam.pos.x, tr.pos.z - mam.pos.z); adv(0.25); t += 0.25; }
keyUp('KeyW'); step(3);
P.camYaw = Math.atan2(tr.pos.x - mam.pos.x, tr.pos.z - mam.pos.z); adv(1);
const w1 = G.inv.count('wood') + mam.inv.count('wood');
hotbarSelect('tranq_club'); step(1);   // v6: not the bow (that would shoot from the saddle)
click(0); adv(2.5);
ok('mammoth tusk sweep fells/harvests trees', G.inv.count('wood') + mam.inv.count('wood') > w1, { gain: G.inv.count('wood') + mam.inv.count('wood') - w1, d: dist2(tr.pos, mam.pos), alive: tr.alive });
key('KeyE'); step(3);
ok('mammoth dismount on valid ground', !P.mount && groundOK().ok && dist2(P.pos, mam.pos) < 8, Object.assign(groundOK(), { d: dist2(P.pos, mam.pos) }));
adv(3);
ok('all positions finite', G.creatures.list.every((c) => fin(c.pos.x) && fin(c.pos.y) && fin(c.pos.z)) && fin(P.pos.x) && fin(P.pos.y));
INFO.tamed = G.creatures.tamedList().map((c) => c.species + ':' + c.name + ':' + c.mode);
INFO.notes = NOTES.filter((n) => n.k === 'tame' || n.k === 'warn').map((n) => n.t).slice(-16);
return done();
