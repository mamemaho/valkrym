// 1. Gathering & crafting
adv(1);
ok('start: gameplay active', G.input.gameplay());
ok('start: berries in inventory', G.inv.count('berries') > 0, G.inv.count('berries'));
const xp0 = G.craft.totalXp || 0;
// --- pickups via real E key path
const gather = (type, item, want) => {
  let tries = 0, got0 = G.inv.count(item);
  while (G.inv.count(item) - got0 < want && tries < 14) {
    tries++;
    const n = nearestNode(type);
    if (!n) break;
    G.debug.tp(n.pos.x + 0.9, n.pos.z + 0.3); step(3);
    const it = P.interactTarget;
    if (!it) { INFO['noPrompt_' + type] = { d: dist2(n.pos, P.pos), type: n.type, alive: n.alive }; n.alive = false; continue; }
    INFO['label_' + type] = it.label;
    const before = G.inv.count(item);
    key('KeyE');
    if (G.inv.count(item) === before) { INFO['noGain_' + type] = it.label; }
  }
  return G.inv.count(item) - got0;
};
ok('pickup_branch → wood', gather('pickup_branch', 'wood', 4) >= 4, G.inv.count('wood'));
ok('pickup_stone → stone', gather('pickup_stone', 'stone', 5) >= 5, G.inv.count('stone'));
ok('pickup_flint → flint', gather('pickup_flint', 'flint', 1) >= 1, G.inv.count('flint'));
ok('fiber_plant → fiber', gather('fiber_plant', 'fiber', 2) >= 2, G.inv.count('fiber'));
ok('bush → berries', gather('bush', 'berries', 2) >= 2, G.inv.count('berries'));
ok('narco_bush → narco_berries', gather('narco_bush', 'narco_berries', 1) >= 1, G.inv.count('narco_berries'));
ok('apple_tree → apple', gather('apple_tree', 'apple', 1) >= 1, G.inv.count('apple'));
INFO.afterGather = { wood: G.inv.count('wood'), stone: G.inv.count('stone'), fiber: G.inv.count('fiber'), flint: G.inv.count('flint') };
// prompt shows in DOM
{ const n = nearestNode('pickup_stone'); G.debug.tp(n.pos.x + 0.8, n.pos.z); step(20); await frames(2);
  const el = document.querySelector('#prompt, .prompt, #hud-prompt'); INFO.promptEl = el ? el.textContent.trim() : null;
  ok('prompt label set', P.interactTarget && /\[E\]/.test(P.interactTarget.label), P.interactTarget && P.interactTarget.label); }
// --- craft stone axe + pick by hand
ok('canCraft stone_axe', G.craft.canCraft('stone_axe').ok, G.craft.canCraft('stone_axe'));
ok('craft stone_axe', G.craft.craft('stone_axe') && G.inv.count('stone_axe') === 1);
ok('craft stone_pick', G.craft.craft('stone_pick') && G.inv.count('stone_pick') === 1, G.craft.canCraft('stone_pick'));
ok('tools land on hotbar', G.inv.firstIndexOf('stone_axe') < 8 && G.inv.firstIndexOf('stone_pick') < 8, [G.inv.firstIndexOf('stone_axe'), G.inv.firstIndexOf('stone_pick')]);
// --- chop a tree with the axe via real mouse events
ok('select axe via digit key', hotbarSelect('stone_axe') && P.heldItem().id === 'stone_axe');
clearWild(60);
const tree = nearestNode('tree');
standAt(tree, 0.5);
const wood0 = G.inv.count('wood'), wc0 = G.craft.skills.woodcutting.xp + G.craft.skills.woodcutting.level * 1000;
mouseEv('mousedown', 0);
let t = 0; while (tree.alive && t < 90) { adv(0.5); t += 0.5; if (P.stamina < 5) { mouseEv('mouseup', 0); adv(4); mouseEv('mousedown', 0); } }
mouseEv('mouseup', 0); adv(3);
ok('tree falls', !tree.alive, { t, hp: tree.hp });
ok('wood gained from tree', G.inv.count('wood') - wood0 >= 5, G.inv.count('wood') - wood0);
ok('woodcutting skill xp', G.craft.skills.woodcutting.xp + G.craft.skills.woodcutting.level * 1000 > wc0, G.craft.skills.woodcutting);
INFO.chopSeconds = t;
// fists on tree → hint
// --- mine a rock + iron with the pick
ok('select pick', hotbarSelect('stone_pick') && P.heldItem().id === 'stone_pick');
const rock = nearestNode('rock');
standAt(rock, 0.4);
const stone0 = G.inv.count('stone');
mouseEv('mousedown', 0); t = 0; while (rock.alive && t < 90) { adv(0.5); t += 0.5; if (P.stamina < 5) { mouseEv('mouseup', 0); adv(4); mouseEv('mousedown', 0); } } mouseEv('mouseup', 0); adv(2);
ok('rock destroyed', !rock.alive, { t, hp: rock.hp, d: dist2(rock.pos, P.pos), r: rock.radius });
ok('stone gained', G.inv.count('stone') - stone0 >= 4, G.inv.count('stone') - stone0);
const iron = nearestNode('iron');
standAt(iron, 0.4);
G.debug.heal();
const ore0 = G.inv.count('iron_ore');
mouseEv('mousedown', 0); t = 0; while (iron.alive && t < 120) { adv(0.5); t += 0.5; if (P.stamina < 5) { mouseEv('mouseup', 0); adv(4); mouseEv('mousedown', 0); } } mouseEv('mouseup', 0); adv(2);
ok('iron vein destroyed', !iron.alive, { t, hp: iron.hp, biome: G.world.getBiome(iron.pos.x, iron.pos.z) });
ok('iron ore gained', G.inv.count('iron_ore') - ore0 >= 2, G.inv.count('iron_ore') - ore0);
ok('mining skill xp', G.craft.skills.mining.xp > 0 || G.craft.skills.mining.level > 1, G.craft.skills.mining);
// wrong tool hint: axe on rock
// --- level up
INFO.levelAfterGather = G.craft.level; INFO.xpGained = (G.craft.totalXp || 0) - xp0;
ok('gathering gave XP / level-up happened naturally', G.craft.level >= 2, G.craft.level);
const ep0 = G.craft.engramPoints, lv0 = G.craft.level, ev0 = EVENTS.levelUp || 0;
G.craft.addXP(G.craft.xpToNext() + 1);
ok('level up', G.craft.level === lv0 + 1);
ok('level-up notification', NOTES.some((n) => n.k === 'level' && /Stufe \d+ erreicht/.test(n.t)), NOTES.filter((n) => n.k === 'level').map((n) => n.t));
ok('engram points granted', G.craft.engramPoints === ep0 + 3 + Math.floor(G.craft.level / 2), [ep0, G.craft.engramPoints]);
ok('levelUp event', (EVENTS.levelUp || 0) === ev0 + 1);
ok('stat point', G.craft.statPoints >= 1 && G.craft.spendStat('hp') && P.attr.maxHp === 120, P.attr);
await shot('s1-levelup');
// --- unlock engram + workbench
G.debug.levelUp(3);
const cu = G.craft.canUnlock('e_workbench');
ok('can unlock workbench engram', cu.ok, cu);
const un0 = EVENTS.engramUnlocked || 0;
ok('unlock engram', G.craft.unlockEngram('e_workbench') && G.craft.unlocked.has('e_workbench') && EVENTS.engramUnlocked === un0 + 1);
ok('locked recipe refused', !G.craft.canCraft('bow').ok && G.craft.canCraft('bow').code === 'engram', G.craft.canCraft('bow'));
G.craft.unlockEngram('e_tranq_club');
G.debug.give('wood', 40); G.debug.give('stone', 10); G.debug.give('fiber', 20); G.debug.give('hide', 4); G.debug.give('narco_berries', 12);
ok('tranq_club needs workbench', G.craft.canCraft('tranq_club').code === 'station', G.craft.canCraft('tranq_club'));
// place the workbench through build mode
const sp = G.world.spawnPoint; G.debug.tp(sp.x - 6, sp.z - 12); step(5); clearWild(60);
key('KeyB');
ok('build mode via B', G.building.active);
G.building.select('workbench');
const fwd = { x: P.pos.x, z: P.pos.z - 4 };
INFO.aimErr = aimAt(fwd.x, fwd.z);
step(3);
const n0 = G.building.pieces.length;
click(2);
ok('workbench placed with RMB', G.building.pieces.length === n0 + 1 && G.building.pieces[n0].id === 'workbench', G.building._pl && G.building._pl.reason);
key('KeyB');
ok('build mode off', !G.building.active);
ok('canCraft tranq_club at workbench', G.craft.canCraft('tranq_club').ok, G.craft.canCraft('tranq_club'));
ok('craft tranq_club', G.craft.craft('tranq_club') && G.inv.count('tranq_club') === 1);
// interact with workbench via E → station view
const wb = G.building.pieces[n0];
if (wb) { G.debug.tp(wb.pos.x, wb.pos.z + 1.6); step(4); INFO.wbLabel = P.interactTarget && P.interactTarget.label; key('KeyE');
  ok('workbench opens station menu', G.state.menuOpen && G.ui.modal === 'station', { modal: G.ui.modal, label: INFO.wbLabel });
  await shot('s1-workbench-menu');
  key('Escape'); ok('station closes with Escape', !G.state.menuOpen && !G.state.paused, { m: G.state.menuOpen, p: G.state.paused }); }
INFO.notes = NOTES.slice(-12).map((n) => n.k + ': ' + n.t);
return done();
