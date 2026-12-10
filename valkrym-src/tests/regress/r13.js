// R13 — regression: creature fixes (review-fixes-creatures-boats.md): seabed limit for mounts, no hits through timber,
// walking round a palisade, animals on decks, far shots, Sprint+E, Bestienmeister stamina, bear steps, pack turns
adv(1);
G.debug.unlockAll(); G.debug.setTime(0.45);
const CR = G.creatures;
const noon = () => { if (W.time > 0.6 || W.time < 0.32) G.debug.setTime(0.45); };
// ── mounts cannot be ridden down the seabed
{
  let shoreZ = null; for (let z = sp.z; z < sp.z + 120; z += 0.5) { if (W.getHeight(sp.x + 40, z) < 0.1) { shoreZ = z; break; } }
  const X = sp.x + 40, Z = shoreZ - 14;
  G.debug.tp(X, Z); step(3); clearWild(200);
  const sea = {};
  for (const s of ['horse', 'bear', 'mammoth']) {
    G.debug.tp(X, Z); step(3); noon();
    const c = CR.spawn(s, X + 3, Z, { tamed: true, saddled: true, level: 1, yaw: 0, mode: 'follow' });
    adv(0.5);
    G.debug.tp(c.pos.x - c.def.radius - 1.2, c.pos.z); P.camYaw = Math.PI / 2; step(4);
    key('KeyE'); step(3);
    const r = sea[s] = { mounted: P.mount === c };
    P.camYaw = 0; P.camPitch = 0.3;
    keyDown('KeyW'); keyDown('ShiftLeft'); adv(10);
    r.d10 = r1(W.getHeight(c.pos.x, c.pos.z)); adv(20);
    r.d30 = r1(W.getHeight(c.pos.x, c.pos.z)); r.speed = r1(c.speed); r.still = P.mount === c;
    if (s === 'mammoth') await shot('r13-mammoth-at-sea-limit');
    P.camYaw = Math.PI; adv(8); r.back = r1(W.getHeight(c.pos.x, c.pos.z));
    keyUp('KeyW'); keyUp('ShiftLeft'); adv(0.5);
    if (P.mount) { key('KeyE'); step(3); }
    CR.release(c); c.pos.x += 500; CR.damage(c, 1e9, {}); adv(0.5);
  }
  INFO.sea = sea;
  ok('all three mounts were mounted with E', sea.horse.mounted && sea.bear.mounted && sea.mammoth.mounted, sea);
  ok('horse stops at wading depth (ground > −1.6 m after 30 s of W+Shift into the sea)', sea.horse.d30 > -1.6 && sea.horse.d30 < 0.2 && sea.horse.speed < 1, sea.horse);
  ok('bear stops at wading depth (> −1.8 m)', sea.bear.d30 > -1.8 && sea.bear.d30 < 0.2 && sea.bear.speed < 1, sea.bear);
  ok('mammoth stops at wading depth (> −3.2 m)', sea.mammoth.d30 > -3.2 && sea.mammoth.d30 < 0.2 && sea.mammoth.speed < 1, sea.mammoth);
  ok('no further progress between 10 s and 30 s', ['horse', 'bear', 'mammoth'].every((s) => sea[s].d30 > sea[s].d10 - 0.6), sea);
  ok('mounts walk back out of the water', ['horse', 'bear', 'mammoth'].every((s) => sea[s].back > 0.2), sea);
}
const spot = flatSpot(['meadow'], { x: sp.x, z: sp.z - 60 }, 0, 150, 10, 10);
G.debug.tp(spot.x, spot.z); step(3); clearWild(200); noon();
const cx = spot.x, cz = spot.z;
// ── closed 4×4 palisade pen: nobody hits the player through the logs
{
  const pen = [];
  pen.push(B._addPiece('palisade', cx, W.getHeight(cx, cz - 2), cz - 2, 0, null));
  pen.push(B._addPiece('palisade', cx, W.getHeight(cx, cz + 2), cz + 2, 0, null));
  pen.push(B._addPiece('palisade', cx - 2, W.getHeight(cx - 2, cz), cz, Math.PI / 2, null));
  pen.push(B._addPiece('palisade', cx + 2, W.getHeight(cx + 2, cz), cz, Math.PI / 2, null));
  G.events.emit('structuresChanged');
  const out = {};
  for (const s of ['wolf', 'bear', 'boar', 'mammoth']) {
    G.debug.tp(cx, cz - 0.9); step(3); P.hp = 100; noon(); P.hunger = 100; P.thirst = 100;
    const c = CR.spawn(s, cx + 1, cz - 11, { level: 1 });
    if (s === 'boar' || s === 'mammoth') CR.damage(c, 1, { source: 'player' });
    let t = 0, dmg = 0, last = P.hp, inside = 0, minD = 99, hits = 0; const st = {};
    while (t < 30 && c.alive) {
      tick(); t += 1 / 30;
      if (P.hp < last - 0.5) { dmg += last - P.hp; hits++; } last = P.hp; if (P.hp < 50) { P.hp = 100; last = 100; }
      if (Math.abs(c.pos.x - cx) < 1.7 && Math.abs(c.pos.z - cz) < 1.7) inside++;
      const d = dist2(c.pos, P.pos); if (d < minD) minD = d;
      st[c.state] = (st[c.state] || 0) + 1;
      if (s === 'bear' && Math.abs(t - 6) < 0.02) { P.camYaw = Math.atan2(c.pos.x - P.pos.x, c.pos.z - P.pos.z); P.camPitch = 0.5; step(2); await shot('r13-pen-bear'); }
    }
    out[s] = { hits, dmg: Math.round(dmg), insideFrames: inside, minD: r1(minD), states: st, end: cstate(c) };
    CR.damage(c, 1e9, {}); adv(0.5); c.pos.x += 300;
  }
  INFO.pen = out;
  ok('palisade pen: wolf / bear / boar / mammoth land 0 hits in 30 s each', ['wolf', 'bear', 'boar', 'mammoth'].every((s) => out[s].hits === 0), out);
  ok('palisade pen: no animal gets inside', ['wolf', 'bear', 'boar', 'mammoth'].every((s) => out[s].insideFrames === 0), out);
  ok('palisade pen: the animals did come for the player (< 6 m)', ['wolf', 'bear', 'boar', 'mammoth'].every((s) => out[s].minD < 6), out);
  // the player cannot hit through the logs either
  { G.debug.tp(cx, cz - 0.9); step(3); P.hp = 100; G.debug.give('iron_sword', 1); hotbarSelect('iron_sword');
    const w = CR.spawn('boar', cx, cz - 3.1, { level: 1 }); w.calmT = 30; step(2); const hp0 = w.hp;
    for (let i = 0; i < 3; i++) { w.pos.x = cx; w.pos.z = cz - 3.1; face(w.pos.x, w.pos.z); click(0); adv(0.7); P.hp = 100; }
    INFO.swordThroughPalisade = { lost: Math.round(hp0 - w.hp), d: r1(dist2(w.pos, P.pos)) };
    ok('sword does not hit through the palisade', w.hp === hp0, INFO.swordThroughPalisade);
    CR.damage(w, 1e9, {}); adv(0.5); }
  for (const p of pen) B._removePiece(p);
  G.events.emit('structuresChanged');
}
// ── straight palisade line: the wolf walks round the end and then bites
{
  const px = spot.x + 30, pz = spot.z;
  const line = [];
  for (const ox of [-4, 0, 4]) line.push(B._addPiece('palisade', px + ox, W.getHeight(px + ox, pz), pz, 0, null));
  G.debug.tp(px, pz + 0.9); step(4); P.hp = 100; clearWild(200); noon();
  const wolf = CR.spawn('wolf', px, pz - 8, { level: 1 });
  let bites = 0, hp0 = P.hp, crossedAt = -1, firstBite = -1, bitesBeforeCross = 0, t = 0;
  while (t < 25) { tick(); t += 1 / 30; if (P.hp < hp0 - 0.5) { bites++; if (firstBite < 0) firstBite = t; if (crossedAt < 0) bitesBeforeCross++; } if (P.hp < 50) P.hp = 100; hp0 = P.hp; if (crossedAt < 0 && wolf.pos.z > pz + 0.3) crossedAt = t; }
  INFO.line = { bites, bitesBeforeCross, crossedAt: r1(crossedAt), firstBite: r1(firstBite), wolf: cstate(wolf) };
  ok('palisade line: no bite through the logs, the wolf walks round (< 12 s) and then bites', bitesBeforeCross === 0 && crossedAt > 0 && crossedAt < 12 && bites > 0, INFO.line);
  CR.damage(wolf, 1e9, {}); adv(0.5);
  for (const p of line) B._removePiece(p);
}
// ── bare foundation: a wild wolf comes onto the deck instead of wading through it
{
  const fx = spot.x - 30, fz = spot.z;
  const gy = W.getHeight(fx, fz);
  const D = B._addPiece('foundation', fx, gy + 0.5, fz, 0, null);
  G.debug.tp(fx, fz); step(4); P.hp = 100; clearWild(200); noon();
  const w2 = CR.spawn('wolf', fx - 8, fz, { level: 1 });
  // "under" = inside the deck footprint but below the planks. Stepping up is eased (a few frames at the very edge);
  // wading through the deck (the old bug) means long runs deep inside the footprint.
  let under = 0, onDeck = 0, bites = 0, hp0 = P.hp, t = 0, shotDone = false, run = 0, maxRun = 0, maxInward = 0;
  while (t < 16) { tick(); t += 1 / 30; if (P.hp < hp0 - 0.5) bites++; if (P.hp < 50) P.hp = 100; hp0 = P.hp; const ax = Math.abs(w2.pos.x - D.pos.x), az = Math.abs(w2.pos.z - D.pos.z); const inCell = ax < 1.9 && az < 1.9; if (inCell && w2.pos.y < D.pos.y - 0.15) { under++; run++; if (run > maxRun) maxRun = run; maxInward = Math.max(maxInward, 2 - Math.max(ax, az)); } else { run = 0; if (inCell) { onDeck++; if (!shotDone && onDeck > 20) { shotDone = true; P.camYaw = Math.atan2(w2.pos.x - P.pos.x, w2.pos.z - P.pos.z); P.camPitch = 0.5; step(2); await shot('r13-wolf-on-deck'); } } } }
  INFO.deck = { samplesUnder: under, longestRunFrames: maxRun, maxInwardWhileUnder: r1(maxInward), samplesOnDeck: onDeck, bites };
  ok('wolf fights on the deck; below the planks only for the step-up (≤ 4 frames, ≤ 0.5 m from the edge)', maxRun <= 4 && maxInward <= 0.5 && onDeck > 60 && bites > 0, INFO.deck);
  CR.damage(w2, 1e9, {}); adv(0.5);
  B._removePiece(D);
}
// ── animals shot from far away react
{
  G.debug.give('bow', 1); G.debug.give('arrow', 60); hotbarSelect('bow'); if (P.ammoType !== 'arrow') key('KeyQ');
  const out = {};
  for (const [s, d0] of [['mammoth', 50], ['bear', 46]]) {
    G.debug.tp(spot.x, spot.z); step(3); P.hp = 100; clearWild(200); noon();
    const c = CR.spawn(s, spot.x, spot.z - d0, { level: 1 });
    let minD = 99, hits = 0; const hp0 = c.hp; const states = {};
    for (let k = 0; k < 8 && c.alive; k++) {
      const hpB = c.hp; P.hp = 100; shootAt(c, 0.1);
      for (let i = 0; i < 24; i++) { tick(); const d = dist2(c.pos, P.pos); if (d < minD) minD = d; states[c.state] = (states[c.state] || 0) + 1; P.hp = 100; }
      if (c.hp < hpB) hits++;
    }
    out[s] = { arrowsHit: hits, hpLost: Math.round(hp0 - c.hp), minDist: r1(minD), states, end: cstate(c) };
    if (c.alive) CR.damage(c, 1e9, {}); c.pos.x += 500; adv(1);
  }
  INFO.far = out;
  ok('mammoth shot at 50 m charges the archer', out.mammoth.arrowsHit > 0 && out.mammoth.minDist < 30 && (out.mammoth.states.chase || 0) + (out.mammoth.states.attack || 0) > 20, out.mammoth);
  ok('bear shot at 46 m charges the archer', out.bear.arrowsHit > 0 && out.bear.minDist < 25 && (out.bear.states.chase || 0) + (out.bear.states.attack || 0) > 20, out.bear);
}
// ── Sprint + E mounts, standing Shift + E opens the menu; Bestienmeister saves mount stamina; bear thuds
{
  G.debug.tp(spot.x, spot.z); step(3); clearWild(200); noon(); P.hp = 100;
  const h = CR.spawn('horse', spot.x + 6, spot.z, { tamed: true, saddled: true, level: 1, mode: 'stay' });
  adv(0.5);
  G.debug.tp(h.pos.x - 6, h.pos.z); step(3);
  keyDown('ShiftLeft'); keyDown('KeyW'); let t = 0, lbl = null;
  while (t < 5) { P.camYaw = Math.atan2(h.pos.x - P.pos.x, h.pos.z - P.pos.z); tick(); t += 1 / 30; lbl = P.interactTarget && P.interactTarget.label; if (lbl && /Aufsitzen/.test(lbl)) break; }
  keyDown('KeyE'); step(1); keyUp('KeyE'); step(1);
  INFO.sprintE = { label: lbl, mounted: P.mount === h, menuOpen: G.state.menuOpen };
  ok('Sprint + E mounts (no menu)', P.mount === h && !G.state.menuOpen, INFO.sprintE);
  keyUp('KeyW'); keyUp('ShiftLeft'); step(2);
  if (G.state.menuOpen) { key('Escape'); step(2); }
  if (P.mount) { key('KeyE'); step(3); }
  adv(1.5); P.camYaw = Math.atan2(h.pos.x - P.pos.x, h.pos.z - P.pos.z); step(3);
  keyDown('ShiftLeft'); step(2); keyDown('KeyE'); step(1); keyUp('KeyE'); step(1); keyUp('ShiftLeft'); step(1);
  INFO.standShiftE = { mounted: !!P.mount, menuOpen: G.state.menuOpen, modal: G.ui.modal };
  ok('standing Shift + E opens the companion menu', !P.mount && G.state.menuOpen && G.ui.modal === 'tame', INFO.standShiftE);
  if (G.state.menuOpen) { key('Escape'); step(2); }
  P.camYaw = Math.atan2(h.pos.x - P.pos.x, h.pos.z - P.pos.z); step(3); key('KeyE'); step(3);
  const gallop = (lvl) => { G.craft.skills.beastmaster.level = lvl; h.stamina = h.maxStamina; h.exhausted = false; P.camYaw = Math.PI; keyDown('KeyW'); keyDown('ShiftLeft'); adv(6); const used = h.maxStamina - h.stamina; keyUp('KeyW'); keyUp('ShiftLeft'); adv(2); return r1(used); };
  INFO.stam = { mounted: P.mount === h, lvl1: gallop(1), lvl15: gallop(15) };
  G.craft.skills.beastmaster.level = 1;
  ok('Bestienmeister 15 roughly halves the gallop stamina drain', INFO.stam.mounted && INFO.stam.lvl1 > 20 && INFO.stam.lvl15 < INFO.stam.lvl1 * 0.7, INFO.stam);
  if (P.mount) { key('KeyE'); step(3); } CR.release(h); h.pos.x += 400; CR.damage(h, 1e9, {}); adv(0.5);
  G.debug.tp(spot.x, spot.z); step(3);
  const b = CR.spawn('bear', spot.x + 3, spot.z, { tamed: true, saddled: true, level: 1 });
  adv(0.5); G.debug.tp(b.pos.x - b.def.radius - 1.2, b.pos.z); P.camYaw = Math.PI / 2; step(4); key('KeyE'); step(3);
  const names = {}; const orig = G.audio.play.bind(G.audio); G.audio.play = (n, o) => { names[n] = (names[n] || 0) + 1; return orig(n, o); };
  P.camYaw = Math.PI; keyDown('KeyW'); adv(4); keyDown('ShiftLeft'); adv(4); keyUp('KeyW'); keyUp('ShiftLeft'); adv(1);
  G.audio.play = orig;
  INFO.bearRide = { mounted: P.mount === b, sounds: names };
  ok('ridden bear thuds (step), no hoof clatter', P.mount === b && !names.hoof && names.step > 4, INFO.bearRide);
  key('KeyE'); step(3); CR.release(b); b.pos.x += 400; CR.damage(b, 1e9, {}); adv(0.5);
}
// ── wolf pack of three vs a tranq-club fighter: the pack takes turns, the fight is winnable
{
  const run = (n) => {
    G.debug.tp(spot.x, spot.z); step(3); clearWild(200); noon();
    G.debug.give('tranq_club', 1); hotbarSelect('tranq_club');
    P.hp = P.attr.maxHp; P.stamina = P.attr.maxStamina; P.hunger = 100; P.thirst = 100;
    const pack = CR._spawnGroup('wolf', P.pos.x, P.pos.z - 18, n);
    const wolves = pack.members.slice(); wolves.forEach((w) => w.setLevel(1, true));
    let t = 0, died = false, firstHit = -1; const hp0 = P.hp;
    mouseEv('mousedown', 0);
    while (t < 90) {
      let best = null, bd = 1e9;
      for (const w of wolves) { if (!w.alive || w.state === 'unconscious') continue; const d = dist2(w.pos, P.pos); if (d < bd) { bd = d; best = w; } }
      if (!best) break;
      P.camYaw = Math.atan2(best.pos.x - P.pos.x, best.pos.z - P.pos.z);
      G.loop.step(1 / 30); t += 1 / 30;
      if (firstHit < 0 && P.hp < hp0) firstHit = t;
      if (P.dead) { died = true; break; }
    }
    mouseEv('mouseup', 0); step(1);
    const res = { n, t: r1(t), firstHitAt: r1(firstHit), surviveSecs: r1(t - Math.max(0, firstHit)), died, hpLeft: Math.round(P.hp), ko: wolves.filter((w) => w.state === 'unconscious').length };
    for (const w of wolves) if (w.alive) CR.damage(w, 1e9, {});
    return res;
  };
  const tries = [];
  for (let k = 0; k < 3; k++) { const r = run(3); tries.push(r); if (P.dead) await respawnClick(); adv(2); }
  INFO.pack3 = tries;
  // Before the fix: dead after ~8 s with 0 wolves knocked out, every time. Measured now (8 tries, viking without armour
  // who only stands and swings): dies after 15–17 s of bites with two of the three wolves knocked out (a win with ~2 hp
  // left happens now and then) — so the robust facts are asserted, not the lucky tail.
  ok('pack of three, no armour: the fighter lasts > 12 s under bites (or wins) and knocks out at least two wolves', tries.every((r) => r.ko >= 2 && (!r.died || r.surviveSecs > 12)), tries);
  // the first armour of the leather era makes the same fight survivable (measured 8 / 8)
  G.debug.give('leather_armor', 1); P.equipFromInventory(G.inv.firstIndexOf('leather_armor')); step(2);
  const armoured = [];
  for (let k = 0; k < 3; k++) { const r = run(3); armoured.push(r); if (P.dead) await respawnClick(); adv(2); }
  INFO.pack3leather = armoured;
  ok('pack of three, leather armour: survived in at least 2 of 3 fights with ≥ 2 wolves knocked out', P.equip.body === 'leather_armor' && armoured.filter((r) => !r.died && r.ko >= 2).length >= 2, armoured);
}
if (P.dead) await respawnClick();
return done({ dead: P.dead });
