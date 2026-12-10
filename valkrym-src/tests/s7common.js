// shared by s7 (in-page save/load) and the true reload test
const r2 = (v) => Math.round(v * 100) / 100;
const summary = () => {
  const c = G.craft, B = G.building, W = G.world;
  return {
    player: { x: r2(P.mount ? P.mount.pos.x : P.pos.x), z: r2(P.mount ? P.mount.pos.z : P.pos.z), hp: Math.round(P.hp), hunger: Math.round(P.hunger), thirst: Math.round(P.thirst), attr: JSON.stringify(P.attr),
      equip: JSON.stringify(P.equip), hotbar: P.hotbarIndex, ammo: P.ammoType, spawn: P.spawn ? [r2(P.spawn.x), r2(P.spawn.z)] : null, mount: P.mount ? P.mount.species + ':' + P.mount.name : null, boat: !!P.boat },
    inv: JSON.stringify(G.inv.serialize()),
    craft: { level: c.level, xp: Math.round(c.xp), stat: c.statPoints, ep: c.engramPoints, unlocked: [...c.unlocked].sort().join(','), skills: JSON.stringify(Object.fromEntries(Object.entries(c.skills).map(([k, v]) => [k, [v.level, Math.round(v.xp)]]))) },
    world: { day: W.day, time: r2(W.time), runes: W.runestones.filter((r) => r.read).map((r) => r.id).join(','), deadNodes: W.nodes.filter((n) => !n.alive && (n.type === 'tree' || n.type === 'rock')).map((n) => n.id).sort((a, b) => a - b).join(',') },
    tamed: G.creatures.tamedList().map((t) => [t.id, t.species, t.name, t.mode, t.saddled, t.level, Math.round(t.hp), r2(t.pos.x), r2(t.pos.z), JSON.stringify(t.inv.serialize().filter(Boolean))].join('|')).sort(),
    ko: G.creatures.list.filter((t) => !t.tamed && t.state === 'unconscious').map((t) => [t.species, r2(t.tameProgress), Math.round(t.torpor / 10), JSON.stringify(t.inv.serialize().filter(Boolean))].join('|')).sort(),
    pieces: B.pieces.map((p) => [p.id, r2(p.pos.x), r2(p.pos.y), r2(p.pos.z), r2(p.rotY), p.open === undefined ? '' : p.open, p.lit === undefined ? '' : p.lit, p.inv ? JSON.stringify(p.inv.serialize().filter(Boolean)) : ''].join('|')).sort(),
    boats: G.boats.list.map((b) => [b.id, r2(b.pos.x), r2(b.pos.z), r2(b.yaw)].join('|')).sort(),
    audio: JSON.stringify(G.audio.serialize())
  };
};
const diff = (a, b, path = '') => { const out = []; if (typeof a !== typeof b) { out.push(path + ': type'); return out; } if (a && typeof a === 'object') { const keys = new Set([...Object.keys(a), ...Object.keys(b || {})]); for (const k of keys) out.push(...diff(a[k], b ? b[k] : undefined, path + '.' + k)); } else if (a !== b) { if (typeof a === 'number' && Math.abs(a - b) <= 0.06) return out; out.push(path + ': ' + String(a).slice(0, 90) + ' → ' + String(b).slice(0, 90)); } return out; };
// builds up "a bit of everything"; returns handles
const setupWorld = () => {
  const W = G.world, B = G.building, sp = W.spawnPoint;
  G.debug.unlockAll(); G.debug.levelUp(7);
  G.craft.spendStat('hp'); G.craft.spendStat('carry'); G.craft.spendStat('melee'); G.craft.addSkillXP('woodcutting', 80); G.craft.addSkillXP('beastmaster', 200);
  for (const [id, n] of [['wood', 300], ['stone', 120], ['fiber', 120], ['hide', 40], ['flint', 10], ['iron_ingot', 20], ['raw_meat', 12], ['berries', 40], ['leather_armor', 1], ['iron_helmet', 1], ['round_shield', 1], ['bow', 1], ['tranq_arrow', 12], ['arrow', 9], ['tranq_club', 1], ['torch', 1], ['waterskin_full', 1]]) G.debug.give(id, n);
  P.attr.carry += 0; 
  P.equipFromInventory(G.inv.firstIndexOf('leather_armor')); P.equipFromInventory(G.inv.firstIndexOf('iron_helmet')); P.equipFromInventory(G.inv.firstIndexOf('round_shield'));
  const spot = flatSpot(['meadow', 'beach'], { x: sp.x, z: sp.z - 40 }, 0, 200, 15, 7);
  G.debug.tp(spot.x, spot.z + 7); step(3); clearWild(150);
  // base: 1 foundation, door, chest with contents, campfire, torch stand (off), bed + spawn
  key('KeyB'); B.select('foundation'); aimAt(spot.x, spot.z); step(2); click(2); const F = B.pieces[B.pieces.length - 1]; key('KeyB');
  const s = Math.sin(F.rotY), c = Math.cos(F.rotY);
  G.debug.tp(F.pos.x + s * 5.5, F.pos.z + c * 5.5); step(2);
  key('KeyB'); B.select('doorframe'); aimAt(F.pos.x + s * 2.7, F.pos.z + c * 2.7); step(2); click(2); const door = B.pieces[B.pieces.length - 1];
  B.select('chest'); aimAt(F.pos.x - s * 0.8, F.pos.z - c * 0.8); step(2); click(2); const chest = B.pieces[B.pieces.length - 1]; key('KeyB');
  const fire = place('campfire', P.pos.x + c * 3, P.pos.z - s * 3);
  const torch = place('torch_stand', P.pos.x - c * 3, P.pos.z + s * 3);
  const bed = place('bed', P.pos.x + s * 3.2, P.pos.z + c * 3.2);
  B._toggleDoor ? null : null;
  // door open via E
  G.debug.tp(door.pos.x + s * 1.3, door.pos.z + c * 1.3); step(4); key('KeyE'); adv(1);
  // torch stand off via E
  G.debug.tp(torch.pos.x + 1.0, torch.pos.z); step(4); key('KeyE');
  // bed spawn
  G.debug.tp(bed.pos.x + 1.4, bed.pos.z); step(4); key('KeyE');
  // chest contents via the public inventory API (same call the chest view uses)
  G.inv.transferTo(chest.inv, G.inv.firstIndexOf('stone')); G.inv.transferTo(chest.inv, G.inv.firstIndexOf('raw_meat')); G.inv.transferTo(chest.inv, G.inv.firstIndexOf('iron_ingot'));
  // companions: saddled horse with a pack + a wolf on 'stay'
  G.debug.tp(F.pos.x + s * 9, F.pos.z + c * 9); step(3);
  const horse = G.debug.tame('horse', 3, 0); G.creatures.rename(horse, 'Gullfaxi'); horse.inv.add('berries', 7); horse.inv.add('wood', 30);
  const wolf = G.debug.tame('wolf', -3, 2); G.creatures.setMode(wolf, 'stay'); wolf.hp = Math.round(wolf.maxHp * 0.7);
  // a half-tamed, sleeping boar with food
  const boar = G.creatures.spawn('boar', P.pos.x + 2, P.pos.z + 8, { level: 2 });
  G.creatures.damage(boar, 1, { torpor: 999, source: 'player' }); boar.inv.add('berries', 20); adv(8);
  // world: fell a tree, read a rune, time
  const tree = nearestNode('tree'); W.damageNode(tree, 1e6, 'axe', 1);
  const rs = W.runestones[0]; G.debug.tp(rs.pos.x + 1.6, rs.pos.z); step(4); const runeLabel = P.interactTarget && P.interactTarget.label; key('KeyE');
  // boat near the pier
  const boat = G.boats.spawn(26, sp.z + 36, 0.4);
  G.debug.tp(F.pos.x + s * 9, F.pos.z + c * 9); step(3);
  W.day = 3; G.debug.setTime(0.62);
  hotbarSelect('bow'); if (P.ammoType !== 'tranq_arrow') key('KeyQ');
  P.hp = 77; P.hunger = 66; P.thirst = 55;
  G.audio.setVolume(0.4);
  step(2);
  return { F, door, chest, fire, torch, bed, horse, wolf, boar, tree, boat, runeLabel, spot };
};
