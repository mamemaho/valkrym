// 7. Save / load inside one page
adv(1);
const H = setupWorld();
ok('setup: door open, torch off, spawn set, rune read, boar sleeping', H.door.open === true && H.torch.lit === false && !!P.spawn && G.world.runestones[0].read && H.boar.state === 'unconscious' && !H.tree.alive, { door: H.door.open, torch: H.torch.lit, spawn: P.spawn, rune: H.runeLabel, boar: H.boar.state });
step(2);
const S1 = summary();
INFO.S1 = { tamed: S1.tamed, ko: S1.ko, pieces: S1.pieces.length, boats: S1.boats, craft: S1.craft.level, world: S1.world, player: S1.player };
ok('save() returns true', G.save.save() === true && noted(/Spiel gespeichert/));
ok('save is in localStorage and valid JSON', (() => { try { const d = JSON.parse(localStorage.getItem('valkrym_save_v1')); INFO.saveBytes = localStorage.getItem('valkrym_save_v1').length; return d.v === 1 && d.player && d.inv && d.craft && d.world && d.creatures && d.building && d.boats && d.audio; } catch (e) { return false; } })());
ok('hasSave()', G.save.hasSave() === true);
// --- mutate everything
G.debug.tp(P.pos.x + 60, P.pos.z - 30); G.debug.levelUp(2); G.craft.spendStat('stamina');
G.inv.clear(); G.debug.give('stone', 5); P.unequip('body'); P.hp = 12; P.hunger = 5; P.spawn = null; P.selectHotbar(0);
G.creatures.release(H.wolf); G.creatures.damage(H.horse, 1e9, {}); G.debug.tame('bear', 2, 2);
G.building.deserialize({ pieces: [] }); G.boats.remove(H.boat); G.boats.spawn(60, G.world.spawnPoint.z + 60, 1);
G.world.day = 9; G.debug.setTime(0.1); G.world.runestones[1].read = true; H.tree.alive = true;
G.audio.setVolume(0.9);
adv(20);
const S2 = summary();
ok('state really changed before load', diff(S1, S2).length > 12, diff(S1, S2).length);
// --- load
ok('load() returns true', G.save.load() === true && EVENTS.loaded === 1 && noted(/Spielstand geladen$/), NOTES.slice(-2).map((n) => n.t));
const S3 = summary();
step(2);
const d13 = diff(S1, S3);
ok('state restored exactly after load', d13.length === 0, d13.slice(0, 20));
ok('no partial-load warning, no loop errors', !noted(/teilweise beschädigt/) && G.loop.errors.length === 0);
// restored objects are live
const horse = G.creatures.tamedList().find((c) => c.species === 'horse');
ok('restored horse: tamed, saddled, named, pack', horse && horse.saddled && horse.name === 'Gullfaxi' && horse.inv.count('wood') === 30, horse && { s: horse.saddled, n: horse.name });
const chest = G.building.pieces.find((p) => p.id === 'chest');
ok('restored chest contents', chest && chest.inv.count('stone') > 0 && chest.inv.count('iron_ingot') === 20 && chest.inv.count('raw_meat') === 12, chest && chest.inv.serialize().filter(Boolean));
const boar = G.creatures.list.find((c) => c.species === 'boar' && c.state === 'unconscious');
ok('half-tamed sleeping boar survives the load and keeps eating', (() => { if (!boar) return false; const p0 = boar.tameProgress; adv(10); return boar.tameProgress > p0 || boar.tamed; })(), boar && boar.tameProgress);
ok('wild population repopulated', G.creatures.list.filter((c) => !c.tamed).length > 25, G.creatures.list.length);
adv(5);
ok('game runs on after load', G.input.gameplay() && fin(P.pos.y) && G.loop.errors.length === 0);
// --- save while riding → load puts the player back in the saddle
G.debug.tp(horse.pos.x + 1.8, horse.pos.z); P.camYaw = -Math.PI / 2; step(4); key('KeyE'); step(3);
ok('riding before save', P.mount === horse);
P.camYaw = 0.5; keyDown('KeyW'); adv(2); keyUp('KeyW'); adv(1);
G.creatures.tamedList().forEach((c) => { c.hp = c.maxHp; });
const S4 = summary();
ok('save while riding', G.save.save());
G.creatures.dismount(); G.debug.tp(P.pos.x + 40, P.pos.z); adv(3);
ok('load while far away', G.save.load());
const S5 = summary(); step(3);
ok('back in the saddle after load', P.mount && P.mount.species === 'horse' && P.mount.rider === true, { mount: !!P.mount });
ok('riding state restored', diff(S4, S5).length === 0, diff(S4, S5).slice(0, 12));
keyDown('KeyW'); adv(2); keyUp('KeyW'); step(2);
ok('mount still drivable after load', P.mount && dist2(P.mount.pos, { x: S5.player.x, z: S5.player.z }) > 4);
key('KeyE'); step(3); ok('dismount after load', !P.mount);
// --- save aboard the boat
const boat = G.boats.list[0];
G.debug.tp(boat.pos.x - 2.2, boat.pos.z); step(4); key('KeyE'); step(3);
ok('aboard before save', P.boat === boat, P.interactTarget && P.interactTarget.label);
ok('save aboard', G.save.save());
P.setBoat(null); G.debug.tp(G.world.spawnPoint.x, G.world.spawnPoint.z); adv(2);
ok('load', G.save.load()); step(3);
ok('back aboard after load', !!P.boat && P.boat.id === boat.id && P.boat.occupied, { boat: !!P.boat });
key('KeyE'); step(3);
// --- serialize → JSON → fresh deserialize, system by system (emulates a new page: every system first reset to an empty state)
G.creatures.tamedList().forEach((c) => { c.hp = c.maxHp; });
const S6 = summary();
ok('save on foot', G.save.save());
const raw = localStorage.getItem('valkrym_save_v1');
const data = JSON.parse(JSON.stringify(JSON.parse(raw)));
// wipe: feed each system an empty save (deserialize must tolerate missing fields and clear its own state)
let threw = null;
try { G.building.deserialize({}); G.boats.deserialize(null); G.creatures.deserialize({}); G.inv.deserialize([]); G.craft.deserialize({}); G.world.deserialize({}); G.player.deserialize({}); } catch (e) { threw = String(e && e.stack || e); }
ok('deserialize tolerates empty / partial saves', threw === null, threw);
step(3);
const SE = summary();
ok('empty saves reset the dynamic state', SE.pieces.length === 0 && SE.boats.length === 0 && SE.tamed.length === 0 && SE.craft.level === 1 && SE.world.day === 1, { pieces: SE.pieces.length, boats: SE.boats.length, tamed: SE.tamed.length, lvl: SE.craft.level, day: SE.world.day });
ok('game still runs after the wipe', (() => { adv(3); return G.loop.errors.length === 0 && fin(P.pos.y); })(), G.loop.errors);
// now apply the parsed JSON in the documented order
try { for (const k of ['audio', 'world', 'craft', 'inv', 'building', 'boats', 'player', 'creatures', 'minimap', 'magic']) { const sys = k === 'inv' ? G.inv : G[k]; sys.deserialize(data[k]); } G.events.emit('loaded', data); } catch (e) { threw = String(e && e.stack || e); }
ok('fresh deserialize from parsed JSON works', threw === null, threw);
const S7 = summary();
step(3);
const d67 = diff(S6, S7);
ok('state after JSON round trip equals the saved state', d67.length === 0, d67.slice(0, 15));
adv(5);
ok('no loop errors at the end', G.loop.errors.length === 0, G.loop.errors);
INFO.saveKeys = Object.keys(data);
return done();
