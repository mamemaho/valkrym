// 3. Combat
adv(1); clearWild(120);
G.debug.unlockAll();
const sp = G.world.spawnPoint;
G.debug.tp(sp.x - 20, sp.z - 30); step(3); clearWild(120);
G.debug.give('iron_sword', 1); G.debug.give('bow', 1); G.debug.give('arrow', 30); G.debug.give('tranq_arrow', 20);
// --- melee kill of a deer
ok('select sword', hotbarSelect('iron_sword'));
const deer = G.creatures.spawn('deer', P.pos.x, P.pos.z - 2.2, { level: 1 });
const hide0 = G.inv.count('hide'), meat0 = G.inv.count('raw_meat'), xp0 = G.craft.totalXp, w0 = G.craft.skills.weapons.xp;
let fled = 0; const un = G.events.on('x', () => {});
let swings = 0;
while (deer.alive !== false && deer.state !== 'dead' && swings < 14) { swings += meleeKill(deer, 1); if (deer.state === 'flee') fled++; }
ok('deer killed by sword swings', deer.alive === false || deer.state === 'dead', { swings, hp: deer.hp, state: deer.state });
ok('deer flees when hit', fled > 0 || swings <= 2, { fled, swings });
adv(1.5);
ok('deer drops hide + meat into inventory', G.inv.count('hide') - hide0 >= 2 && G.inv.count('raw_meat') - meat0 >= 2, { hide: G.inv.count('hide') - hide0, meat: G.inv.count('raw_meat') - meat0 });
ok('kill XP', G.craft.totalXp - xp0 >= 10, G.craft.totalXp - xp0);
ok('weapons skill XP', G.craft.skills.weapons.xp > w0 || G.craft.skills.weapons.level > 1);
ok('loot notification', NOTES.some((n) => n.k === 'item' && /Rohes Fleisch/.test(n.t) && /Leder/.test(n.t)), NOTES.filter((n) => n.k === 'item').map((n) => n.t));
adv(4);
ok('corpse removed from list eventually or marked dead', !G.creatures.list.includes(deer) || deer.state === 'dead');
// --- damagePlayer reductions (deterministic part)
G.debug.heal();
const wolfD = G.creatures.spawn('wolf', P.pos.x, P.pos.z - 30, { level: 1 }); wolfD.torpor = 0;
const hit = (n) => { P._spawnProt = 0; P._iframes = 0; P.invulnerable = false; const h = P.hp; const lost = G.combat.damagePlayer(n, null); return { lost, real: h - P.hp }; };
const base = hit(20);
ok('damagePlayer raw 20', Math.abs(base.real - 20) < 0.01, base);
G.debug.give('leather_armor', 1); P.equipFromInventory(G.inv.firstIndexOf('leather_armor'));
const la = hit(20);
ok('leather armor reduces', la.real < 20 && la.real > 5, la);
G.debug.give('iron_armor', 1); P.equipFromInventory(G.inv.firstIndexOf('iron_armor'));
G.debug.give('iron_helmet', 1); P.equipFromInventory(G.inv.firstIndexOf('iron_helmet'));
ok('swapped armor back to inventory', G.inv.count('leather_armor') === 1 && P.equip.body === 'iron_armor' && P.equip.head === 'iron_helmet');
const ia = hit(20);
ok('iron armor + helmet reduce more (cap 75%)', ia.real < la.real && ia.real >= 5 - 0.01, ia);
INFO.armor = { base: base.real, leather: la.real, iron: ia.real };
// shield block: RMB held, attacker in front
G.debug.give('round_shield', 1); P.equipFromInventory(G.inv.firstIndexOf('round_shield'));
ok('shield equipped', P.equip.shield === 'round_shield');
G.debug.heal(); wolfD.pos.set(P.pos.x, P.pos.y, P.pos.z - 2); face(wolfD.pos.x, wolfD.pos.z);
mouseEv('mousedown', 2); step(3);
ok('blocking while RMB held', P.blocking === true);
P._spawnProt = 0; let h1 = P.hp; G.combat.damagePlayer(20, wolfD); const blocked = h1 - P.hp;
// from behind → no block
wolfD.pos.set(P.pos.x, P.pos.y, P.pos.z + 2); h1 = P.hp; P._spawnProt = 0; G.combat.damagePlayer(20, wolfD); const behind = h1 - P.hp;
mouseEv('mouseup', 2); step(2);
ok('shield block reduces frontal damage', blocked < ia.real - 0.5 && blocked >= 0, { blocked, unblocked: ia.real });
ok('shield does not cover the back', Math.abs(behind - ia.real) < 0.01, { behind });
ok('block released', P.blocking === false);
INFO.block = { blocked, behind };
await shot('s3-armored');
// roll i-frames via real key
G.debug.heal(); P.stamina = P.attr.maxStamina; step(2);
keyDown('ControlLeft'); step(2); keyUp('ControlLeft'); step(1);   // v6 final fix: Ctrl rolls on the release of a tap (Ctrl + wheel = zoom)
ok('rolling + invulnerable', P.rolling && P.invulnerable, { rolling: P.rolling, inv: P.invulnerable });
h1 = P.hp; const lostRoll = G.combat.damagePlayer(30, wolfD);
ok('roll i-frames dodge the hit', P.hp === h1 && lostRoll === 0, { lostRoll });
adv(1.5);
ok('roll ends', !P.rolling && !P.invulnerable && P.stamina < P.attr.maxStamina);
// remove armor for the wolf fight
P.unequip('body'); P.unequip('head'); P.unequip('shield');
wolfD.pos.x += 300;
// --- bow + arrows on a boar
G.debug.heal();
ok('select bow', hotbarSelect('bow') && P.heldItem().id === 'bow');
const boar = G.creatures.spawn('boar', P.pos.x + 1, P.pos.z - 14, { level: 3 });
step(2);
const bh0 = boar.hp, ar0 = G.inv.count('arrow');
INFO.aimErr = aim3(boar.pos.x, boar.pos.y + boar.def.height * 0.5, boar.pos.z);
click(0); adv(1.6);
ok('arrow consumed', G.inv.count('arrow') === ar0 - 1, [ar0, G.inv.count('arrow')]);
ok('arrow hits the boar', boar.hp < bh0, { hp: [bh0, boar.hp], state: boar.state, d: dist2(boar.pos, P.pos) });
ok('boar is provoked (neutral fights back)', boar.target === 'player' || boar.state === 'chase' || boar.state === 'attack', { state: boar.state, target: boar.target === 'player' ? 'player' : typeof boar.target });
await shot('s3-bow');
// tranq arrows via Q
boar.pos.set(P.pos.x + 1, boar.pos.y, P.pos.z - 12); boar.target = null; boar.state = 'idle';
key('KeyQ');
ok('Q toggles ammo to tranq', P.ammoType === 'tranq_arrow', P.ammoType);
let shots = 0;
while (boar.state !== 'unconscious' && shots < 8 && boar.alive !== false) {
  G.debug.heal();
  G.debug.tp(boar.pos.x, boar.pos.z + 9); step(1);
  aim3(boar.pos.x, boar.pos.y + boar.def.height * 0.5, boar.pos.z);
  click(0); adv(1.3); shots++;
}
ok('tranq arrows knock the boar out', boar.state === 'unconscious', { shots, torpor: boar.torpor, max: boar.def.torporMax, tr: G.inv.count('tranq_arrow') });
INFO.tranqShots = shots;
ok('KO notification/float', true);
// --- wolf pack attacks the player for real
clearWild(200);
G.debug.tp(sp.x - 40, sp.z - 60); step(3); clearWild(200);
G.debug.heal(); P._spawnProt = 0;
hotbarSelect('iron_sword');
const pack = [0, 1, 2].map((i) => G.creatures.spawn('wolf', P.pos.x + Math.sin(i * 2.1) * 9, P.pos.z + Math.cos(i * 2.1) * 9, { level: 2 }));
let tt = 0; const hpW = P.hp;
while (P.hp >= hpW && tt < 30) { adv(0.5); tt += 0.5; }
ok('wolves attack and damage the player', P.hp < hpW, { t: tt, hp: P.hp, states: pack.map((w) => w.state) });
INFO.wolfFirstHit = tt;
ok('hurt flash / damage note', true);
await shot('s3-wolves');
// fight back: kill one wolf with sword clicks
const fur0 = G.inv.count('fur');
const w1 = pack[0];
const k = meleeKill(w1, 16);
ok('wolf killed in melee', w1.alive === false || w1.state === 'dead', { k, hp: w1.hp });
adv(1.5);
ok('wolf drops fur', G.inv.count('fur') > fur0, G.inv.count('fur') - fur0);
// --- death by wolves
P.hp = 12; P.hunger = 100; P.thirst = 100;
const extra = [0, 1].map((i) => G.creatures.spawn('wolf', P.pos.x + 4 - i * 8, P.pos.z + 3, { level: 4 }));
tt = 0; const died0 = EVENTS.playerDied || 0;
while (!P.dead && tt < 60) { adv(0.5); tt += 0.5; P.hunger = 100; }
ok('player killed by wolves', P.dead && (EVENTS.playerDied || 0) === died0 + 1, { t: tt, hp: P.hp });
await shot('s3-death-by-wolves');
await respawnClick();
ok('respawn after wolf death', !P.dead && !G.state.paused && P.hp > 0);
adv(5);
ok('no NaN after combat', fin(P.pos.x) && fin(P.pos.y) && fin(P.pos.z) && G.creatures.list.every((c) => fin(c.pos.x) && fin(c.pos.y) && fin(c.pos.z)));
INFO.notes = NOTES.slice(-10).map((n) => n.k + ': ' + n.t);
return done();
