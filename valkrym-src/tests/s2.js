// 2. Survival
adv(1); clearWild(80);
G.debug.unlockAll();
// --- drain
P.hunger = 90; P.thirst = 90;
const h0 = P.hunger, t0 = P.thirst;
adv(60);
INFO.drainPerMin = { hunger: +(h0 - P.hunger).toFixed(2), thirst: +(t0 - P.thirst).toFixed(2) };
ok('hunger drains ~7/min', h0 - P.hunger > 5 && h0 - P.hunger < 10, h0 - P.hunger);
ok('thirst drains ~10/min', t0 - P.thirst > 7 && t0 - P.thirst < 14, t0 - P.thirst);
// --- eat berries via hotbar + LMB
P.hunger = 40;
ok('select berries', hotbarSelect('berries'));
const b0 = G.inv.count('berries'), hh = P.hunger;
click(0); adv(0.3);
ok('eating berries (LMB) raises hunger', P.hunger > hh && G.inv.count('berries') === b0 - 1, { hunger: [hh, P.hunger], berries: [b0, G.inv.count('berries')] });
// --- campfire + cooking
G.debug.give('wood', 60); G.debug.give('stone', 30); G.debug.give('raw_meat', 5); G.debug.give('fiber', 40); G.debug.give('hide', 10);
ok('no cooking without fire', G.craft.canCraft('cooked_meat').code === 'station', G.craft.canCraft('cooked_meat'));
const sp = G.world.spawnPoint;
G.debug.tp(sp.x - 8, sp.z - 14); step(4);
const fire = place('campfire', P.pos.x, P.pos.z - 3.5);
ok('campfire placed', !!fire);
ok('campfire is a station + warm', G.building.stationsNear(P.pos).has('campfire') && G.building.isWarmAt(P.pos), { lit: fire && fire.lit, d: G.building.nearestFireDistance(P.pos) });
// via E → station menu → craft through the menu button (real DOM)
G.debug.tp(fire.pos.x, fire.pos.z + 1.5); step(4);
INFO.fireLabel = P.interactTarget && P.interactTarget.label;
key('KeyE');
ok('campfire menu opens', G.ui.modal === 'station' && G.state.menuOpen, G.ui.modal);
await frames(2);
await shot('s2-campfire-menu');
{ // click the recipe + craft button in the DOM
  const rows = [...document.querySelectorAll('#craft-list [data-recipe], #craft-list .recipe, #craft-list > *')];
  INFO.craftRows = rows.length;
  const row = document.querySelector('#craft-list [data-recipe="cooked_meat"]') || rows.find((r) => /Gebratenes Fleisch/.test(r.textContent));
  if (row) row.click();
  await frames(2);
  const btn = [...document.querySelectorAll('#craft-detail button')].find((b) => /HERSTELLEN|Herstellen|Braten|Kochen/i.test(b.textContent));
  INFO.craftBtn = btn ? btn.textContent.trim() : null;
  const c0 = G.inv.count('cooked_meat');
  if (btn) btn.click();
  step(2);
  ok('cook raw meat via menu button', G.inv.count('cooked_meat') === c0 + 1 && G.inv.count('raw_meat') === 4, { cooked: G.inv.count('cooked_meat'), raw: G.inv.count('raw_meat') });
}
key('Escape'); ok('menu closed', !G.state.menuOpen && !G.state.paused);
ok('craft cooked_meat (API)', G.craft.craft('cooked_meat', 2) && G.inv.count('cooked_meat') === 3);
P.hunger = 30; P.hp = 60; adv(1);
const hp0 = P.hp;
ok('eat cooked meat', P.consumeItem('cooked_meat') && P.hunger >= 30 + ITEMS_hunger('cooked_meat') - 1, P.hunger);
function ITEMS_hunger(id) { const s = G.inv; return { cooked_meat: 35, berries: 6 }[id] && 20; }
INFO.afterMeat = { hunger: P.hunger, hp: P.hp, hp0 };
// --- spring
const s0 = G.world.springs[0];
G.debug.tp(s0.pos.x + s0.radius - 0.5, s0.pos.z); step(4);
INFO.springLabel = P.interactTarget && P.interactTarget.label; INFO.springY = P.pos.y; INFO.swimAtSpring = P.swimming;
P.thirst = 20;
key('KeyE');
ok('drink at spring', P.thirst >= 60, { thirst: P.thirst, label: INFO.springLabel });
await shot('s2-spring');
// --- waterskin cycle
G.debug.give('waterskin_empty', 1); step(2);
ok('label: fill waterskin', P.interactTarget && /Trinkschlauch füllen/.test(P.interactTarget.label), P.interactTarget && P.interactTarget.label);
key('KeyE');
ok('waterskin filled at spring', G.inv.count('waterskin_full') === 1 && G.inv.count('waterskin_empty') === 0);
P.thirst = 30; adv(1);
ok('drink waterskin', P.consumeItem('waterskin_full') && P.thirst > 50 && G.inv.count('waterskin_empty') === 1 && G.inv.count('waterskin_full') === 0, { thirst: P.thirst, e: G.inv.count('waterskin_empty') });
// sea water
G.debug.tp(sp.x, sp.z); step(2);
let zz = sp.z; while (G.world.getHeight(sp.x - 12, zz) > 0.1 && zz < sp.z + 60) zz += 0.5;
G.debug.tp(sp.x - 12, zz - 0.5); step(4);
INFO.seaLabel = P.interactTarget && P.interactTarget.label; INFO.seaPos = { y: P.pos.y, z: P.pos.z };
ok('label: scoop sea water', P.interactTarget && /Meerwasser/.test(P.interactTarget.label), INFO.seaLabel);
key('KeyE');
ok('sea water scooped', G.inv.count('waterskin_sea') === 1);
ok('sea water not drinkable', !P.consumeItem('waterskin_sea') && G.inv.count('waterskin_sea') === 1);
G.debug.tp(fire.pos.x, fire.pos.z + 1.6); step(3);
ok('boil sea water at campfire', G.craft.craft('waterskin_full') && G.inv.count('waterskin_full') === 1 && G.inv.count('waterskin_sea') === 0, G.craft.lastReason);
P.thirst = 10; adv(1);
ok('drink boiled water', P.consumeItem('waterskin_full') && P.thirst > 30);
// --- starvation damage
G.debug.heal(); P.hunger = 0; P.thirst = 80; const hpS = P.hp;
adv(20);
ok('starvation damages', P.hp < hpS - 10 && P.hp > 0, { hp: P.hp });
ok('starvation warning', noted(/verhungerst/));
P.hunger = 80; P.thirst = 0; const hpT = P.hp; adv(10);
ok('dehydration damages', P.hp < hpT - 6, { hp: P.hp });
ok('thirst warning', noted(/verdurstest/));
// --- death by starvation → respawn at world spawn
G.debug.tp(sp.x + 30, sp.z - 30); step(2);
P.hp = 3; P.hunger = 0; P.thirst = 0;
adv(6);
ok('player died', P.dead && EVENTS.playerDied === 1, { hp: P.hp, dead: P.dead });
ok('death pauses', G.state.paused && G.ui.dead, { paused: G.state.paused });
await shot('s2-death');
const invBefore = JSON.stringify(G.inv.serialize());
await respawnClick();
ok('respawn via button', !P.dead && !G.state.paused && EVENTS.playerRespawned === 1, { dead: P.dead, paused: G.state.paused });
ok('respawn at world spawn', dist2(P.pos, sp) < 4, { d: dist2(P.pos, sp) });
ok('respawn 50% stats', Math.abs(P.hp - P.attr.maxHp * 0.5) < 2 && P.hunger >= 49 && P.thirst >= 49, { hp: P.hp, hunger: P.hunger, thirst: P.thirst });
ok('inventory kept', JSON.stringify(G.inv.serialize()) === invBefore);
adv(4);
// --- bed spawn
G.debug.tp(sp.x - 30, sp.z - 40); step(4); clearWild(80);
const bed = place('bed', P.pos.x, P.pos.z - 3);
ok('bed placed', !!bed);
if (bed) {
  G.debug.tp(bed.pos.x + 1.5, bed.pos.z); step(4);
  INFO.bedLabel = P.interactTarget && P.interactTarget.label;
  G.debug.setTime(0.5);
  const day0 = G.world.day;
  key('KeyE');
  ok('bed sets spawn (day: no skip)', P.spawn && dist2(P.spawn, bed.pos) < 3 && G.world.day === day0 && Math.abs(G.world.time - 0.5) < 0.01, { spawn: P.spawn, time: G.world.time });
  G.debug.setTime(0.9); step(2);
  key('KeyE');
  ok('bed skips night', G.world.day === day0 + 1 && Math.abs(G.world.time - 0.27) < 0.02, { day: G.world.day, time: G.world.time });
  G.debug.tp(sp.x + 40, sp.z - 20); step(2);
  P.hp = 1; P.hunger = 0; P.thirst = 0; adv(4);
  ok('died again', P.dead);
  await respawnClick();
  ok('respawn at bed', !P.dead && dist2(P.pos, bed.pos) < 3.5, { d: dist2(P.pos, bed.pos), pos: [P.pos.x, P.pos.z], bed: [bed.pos.x, bed.pos.z] });
}
// --- cold
G.debug.heal();
let tun = null;
for (let z = -250; z > -420 && !tun; z -= 10) for (let x = -200; x <= 200; x += 20) if (G.world.getBiome(x, z) === 'tundra' && G.world.getSlope(x, z) < 0.3) { tun = { x, z }; break; }
INFO.tundra = tun;
G.debug.setTime(0.5); G.debug.tp(tun.x, tun.z); step(3); clearWild(100);
adv(2);
ok('tundra by day: cold, not freezing', P.cold && !P.freezing, { cold: P.cold, freezing: P.freezing });
G.debug.setTime(0.0); adv(2);
ok('tundra night: freezing', P.cold && P.freezing, { cold: P.cold, freezing: P.freezing, night: G.world.isNight() });
P.hunger = 100; P.thirst = 100; const hpC = P.hp; adv(10);
ok('freezing damages', P.hp < hpC - 4, { hp: [hpC, P.hp] });
ok('cold warnings', noted(/kalt/) && noted(/erfrierst/));
await shot('s2-tundra-night-cold');
G.debug.give('fur_armor', 1);
const fi = G.inv.firstIndexOf('fur_armor');
ok('equip fur armor', P.equipFromInventory(fi) && P.equip.body === 'fur_armor' && G.inv.count('fur_armor') === 0);
adv(2);
ok('fur armor keeps warm', !P.cold && !P.freezing);
const hpF = P.hp; adv(8);
ok('no freeze damage in fur', P.hp >= hpF, [hpF, P.hp]);
ok('unequip', P.unequip('body') && G.inv.count('fur_armor') === 1 && !P.equip.body);
adv(2); ok('cold again without fur', P.cold);
const f2 = place('campfire', P.pos.x, P.pos.z - 3);
ok('campfire in tundra placed', !!f2);
adv(2);
ok('fire keeps warm', !P.cold && !P.freezing, { d: G.building.nearestFireDistance(P.pos) });
await shot('s2-tundra-night-fire');
// forest night is cold but not freezing
G.debug.tp(sp.x, sp.z - 60); adv(2);
ok('lowland night: cold only', P.cold && !P.freezing, { cold: P.cold, freezing: P.freezing });
INFO.notes = NOTES.filter((n) => n.k === 'warn').map((n) => n.t);
return done();
