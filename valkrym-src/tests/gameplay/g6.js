// G6 — v4 elemental companions (CONTRACT §21.5–§21.8, §21.14 g6.js): village rune altar + its [E] prompt, the Seelen-Ritual
// for horse / bear / mammoth / wolf through the real ritual view (tribute rows have/need, refusals take nothing, payment
// exact, XP, notify, 'ritualDone'), ineligible reasons, elemental stats + abilities (hp × 1.25, fire gallop without
// stamina + ember trail, frost bear 70 % damage + frost slow, thunder stomp, shadow wolf scale / saddle-less ride / crits),
// H summon / dismiss / menu (Digit2), H while riding, refusal in water, banishing, release refusal, save → mutate → load,
// buildable rune_altar after learning its engram, scene light count unchanged.
adv(1);
const W = G.world, V = W.village, C = G.craft, B = G.building, CR = G.creatures, UI = G.ui;
const r2 = (v) => Math.round(v * 100) / 100;
const lights = () => { let n = 0; G.scene.traverse((o) => { if (o.isLight) n++; }); return n; };
const L0 = lights();
INFO.lights0 = L0;
G.debug.setTime(0.45);
G.debug.unlockAll(); G.debug.levelUp(10);
C.unlocked.delete('e_rune_altar');                 // setup: the altar engram is learnt later through the engram menu
if (!(C.engramPoints >= 10)) C.engramPoints = 10;
P.attr.carry = 50000;
const keep = () => { P.hp = P.attr.maxHp; P.hunger = 100; P.thirst = 100; P.stamina = P.attr.maxStamina; };
keep();

// console noise + event spies (pass-through)
const errs = [];
{ const oe = console.error, ow = console.warn; console.error = (...a) => { errs.push('E ' + a.map(String).join(' ').slice(0, 200)); oe.apply(console, a); }; console.warn = (...a) => { errs.push('W ' + a.map(String).join(' ').slice(0, 200)); ow.apply(console, a); }; }
const EV = { ritualDone: [], elementalsChanged: 0, mountChanged: 0 };
G.events.on('ritualDone', (e) => EV.ritualDone.push(e));
G.events.on('elementalsChanged', () => { EV.elementalsChanged++; });
G.events.on('mountChanged', () => { EV.mountChanged++; });
const XP = [];
{ const o = C.addXP.bind(C); C.addXP = (n, ...r) => { XP.push(n); return o(n, ...r); }; }
const notedK = (txt, kind) => NOTES.some((n) => n.t === txt && (!kind || n.k === kind));
const noteSince = (i0, re) => NOTES.slice(i0).some((n) => re.test(n.t));
const liveElems = () => CR.list.filter((c) => c.elem && c.alive);
const ELEM_ID = { horse: 'fire', bear: 'frost', mammoth: 'thunder', wolf: 'shadow' };
// module-scope tables are not reachable from the scenario: the contract values (§21.6 table, §4.7 defs) are spelled out here
const ELEMENTALS = {
  horse: { id: 'fire', name: 'Feuerross', xp: 150, tribute: { items: { iron_ingot: 4, fur: 8, hide: 6 }, silver: 300 } },
  bear: { id: 'frost', name: 'Frost-Bär', xp: 250, tribute: { items: { iron_ingot: 6, bear_pelt: 2, fur: 10 }, silver: 500 } },
  mammoth: { id: 'thunder', name: 'Donner-Mammut', xp: 400, tribute: { items: { iron_ingot: 10, mammoth_tusk: 2, fur: 20 }, silver: 800 } },
  wolf: { id: 'shadow', name: 'Schatten-Fenrir', xp: 150, tribute: { items: { iron_ingot: 4, wolf_pelt: 3 }, silver: 250 } }
};
const DEF_HP = { horse: 220, bear: 480, mammoth: 1400, wolf: 130 };
const NAMES = { iron_ingot: 'Eisenbarren', fur: 'Fell', hide: 'Leder', bear_pelt: 'Bärenpelz', mammoth_tusk: 'Mammut-Stoßzahn', wolf_pelt: 'Wolfsfell' };
const itemName = (id) => NAMES[id] || id;
const WATER_LEVEL = 0, SAVE_KEY = 'valkrym_save_v1', CMB_EMBER_N = 24;
const expMaxHp = (sp, lvl, elem) => Math.round(DEF_HP[sp] * (1 + 0.06 * (lvl - 1)) * (elem ? 1.25 : 1));
const invSnap = (ids) => { const o = {}; for (const id of ids) o[id] = G.inv.count(id); o.silver = C.silver; return o; };
const strip = (id) => { const n = G.inv.count(id); if (n > 0) G.inv.remove(id, n); };
const setSilver = (n) => { G.debug.silver(n - C.silver); };
// stand beside a creature and press E (mount for a rideable one); returns the prompt label
const eOn = (c, shift) => {
  const a = c.yaw + Math.PI / 2, r = c.rad + 1.0;
  G.debug.tp(c.pos.x + Math.sin(a) * r, c.pos.z + Math.cos(a) * r); face(c.pos.x, c.pos.z); step(3);
  const lbl = P.interactTarget && P.interactTarget.label;
  if (shift) { keyDown('ShiftLeft'); step(1); key('KeyE'); keyUp('ShiftLeft'); step(1); } else key('KeyE');
  step(2);
  return lbl;
};
const view = (id) => document.getElementById(id);
// modal panels fade in with a CSS transition (real time): wait for it before a screenshot of a freshly opened panel
const shotUI = async (name) => { await new Promise((r) => setTimeout(r, 500)); await shot(name); };
const sec = (name) => { INFO.sections = (INFO.sections || []).concat(name); };

// ── 1. village rune altar: data, prompt, E opens the (empty) ritual view ─────────────────────────
sec('altar');
ok('village.altar at (−104.5, 383.5), yaw 2.84, r 2.2', V.altar && r2(V.altar.x) === -104.5 && r2(V.altar.z) === 383.5 && r2(V.altar.yaw) === 2.84 && V.altar.r === 2.2, V.altar);
G.debug.altar(); step(3);
INFO.altarLabel = P.interactTarget && P.interactTarget.label;
ok('altar prompt „[E] Runen-Opferaltar – Seelen-Ritual“', INFO.altarLabel === '[E] Runen-Opferaltar – Seelen-Ritual', INFO.altarLabel);
key('KeyE'); step(3);
ok('E on the altar opens modal ritual (menuOpen)', UI.modal === 'ritual' && G.state.menuOpen, UI.modal);
{
  const vr = view('view-ritual');
  const t = (view('ui-title-main') || {}).textContent, sub = (view('ui-title-sub') || {}).textContent;
  INFO.ritualTitle = [t, sub];
  ok('ritual view title „Seelen-Ritual“ / sub „Runen-Opferaltar“', t === 'Seelen-Ritual' && /Runen-Opferaltar/.test(sub || ''), INFO.ritualTitle);
  const empty = vr && vr.querySelector('.rt-empty');
  // v6 (§23.17): ten species can take the ritual — new empty-state text, 10 form previews
  ok('empty state text + 10 form previews', empty && /Führe ein gezähmtes Pferd, Wolf, Bär, Mammut, Urzeit-Elch, Säbelzahntiger, Schatten-Panther, Frost-Greif, Eis-Keiler oder einen Fels-Troll zum Altar\./.test(empty.textContent) && vr.querySelectorAll('.rt-form').length === 10,
    empty && empty.textContent.slice(0, 120));
  ok('ritual view is the visible view', vr && vr.offsetParent !== null && !vr.classList.contains('ui-hidden'));
}
await shotUI('g6-ritual-empty');
key('Escape');
ok('Escape closes the ritual view', UI.modal === null && !G.state.menuOpen, UI.modal);

// ── 2. the Seelen-Ritual for all four species ─────────────────────────────────────────────────
const AX = V.altar.x, AZ = V.altar.z, AY = V.altar.yaw;
const fwd = { x: Math.sin(AY), z: Math.cos(AY) }, side = { x: Math.cos(AY), z: -Math.sin(AY) };
const atAltar = (f, s) => ({ x: AX + fwd.x * f + side.x * s, z: AZ + fwd.z * f + side.z * s });
const bound = {};          // species → creature id
const ritualFor = async (sp, idx) => {
  const F = ELEMENTALS[sp], cost = CR.ritualCost(sp), ids = Object.keys(cost.items);
  ok(sp + ': ritualCost = ELEMENTALS tribute', JSON.stringify(cost.items) === JSON.stringify(F.tribute.items) && cost.silver === F.tribute.silver, cost);
  for (const id of ids) strip(id);
  setSilver(0);
  const at = atAltar(3.5, sp === 'mammoth' ? 7.5 : 5.5);
  const c = CR.spawn(sp, at.x, at.z, { tamed: true, level: 5, mode: 'stay' });
  ok(sp + ': tamed level-5 animal beside the altar', c && c.tamed && c.level === 5 && Math.hypot(c.pos.x - AX, c.pos.z - AZ) < 12, c && r2(Math.hypot(c.pos.x - AX, c.pos.z - AZ)));
  if (!c) return null;
  const hpNormal = c.maxHp;
  ok(sp + ': normal max hp = level formula', hpNormal === expMaxHp(sp, 5, false), [hpNormal, expMaxHp(sp, 5, false)]);
  G.debug.altar(); step(2); key('KeyE'); step(3);
  ok(sp + ': E opens the ritual view', UI.modal === 'ritual', UI.modal);
  const card = () => view('view-ritual').querySelector('.ritual-animal[data-cid="' + c.id + '"]');
  const btn = () => card() && card().querySelector('button[data-act="ritual"]');
  const rows = () => Array.from(card() ? card().querySelectorAll('.cost-row') : []).map((r) => ({ item: r.dataset.item, cls: r.classList.contains('ok') ? 'ok' : (r.classList.contains('miss') ? 'miss' : '?'), have: (r.querySelector('b') || {}).textContent, need: (r.querySelector('em') || {}).textContent }));
  const rowsS = (R) => R.map((r) => r.item + ':' + r.cls + ':' + r.have + r.need).join(' | ');
  const reason = () => { const e = card() && card().querySelector('.ra-reason'); return e ? e.textContent : ''; };
  // a) nothing in the bag
  {
    const R = rows();
    const itemsOk = ids.every((id) => R.some((r) => r.item === id && r.cls === 'miss' && r.have === '0' && r.need === '/ ' + cost.items[id]));
    const silverRow = R.find((r) => r.item === 'silver');
    ok(sp + ': card lists every tribute row have/need (0 / n, miss) + silver row', card() && R.length === ids.length + 1 && itemsOk && silverRow && silverRow.cls === 'miss', rowsS(R));
    const want = 'Es fehlt: ' + ids.map((id) => cost.items[id] + '× ' + itemName(id)).join(', ') + ', ' + cost.silver + ' Hacksilber';
    ok(sp + ': reason „' + want + '“, button disabled', reason() === want && btn() && btn().disabled, { reason: reason(), want });
    if (idx === 0) await shotUI('g6-ritual-missing');
  }
  // b) partial tribute (horse/mammoth: 1 Hacksilber short; bear/wolf: one item short) → refused, nothing taken
  {
    for (const id of ids) G.debug.give(id, cost.items[id] + 2);
    const shortItem = idx % 2 === 1 ? ids[0] : null;
    if (shortItem) G.inv.remove(shortItem, 3);
    setSilver(shortItem ? cost.silver + 37 : cost.silver - 1);
    adv(0.7);
    const want = 'Es fehlt: ' + (shortItem ? '1× ' + itemName(shortItem) : '1 Hacksilber');
    ok(sp + ': partial tribute → reason „' + want + '“, still disabled', reason() === want && btn() && btn().disabled, { reason: reason(), rows: rowsS(rows()) });
    const snap = invSnap(ids);
    const n0 = EV.ritualDone.length;
    const res = CR.performRitual(c, AX, AZ);
    ok(sp + ': API performRitual refuses with the same reason', res && res.ok === false && res.reason === want, res);
    ok(sp + ': refusal takes nothing (items + silver unchanged), no elem, no ritualDone', JSON.stringify(invSnap(ids)) === JSON.stringify(snap) && !c.elem && EV.ritualDone.length === n0, { before: snap, after: invSnap(ids) });
    if (shortItem) G.debug.give(shortItem, 3); else setSilver(cost.silver + 37);
    adv(0.7);
  }
  // c) full tribute → button enabled → click
  {
    const R = rows();
    ok(sp + ': full tribute → every row ok (have n+2 / n), card ok, button enabled', card() && card().classList.contains('ok') && R.every((r) => r.cls === 'ok') && ids.every((id) => R.some((r) => r.item === id && r.have === String(cost.items[id] + 2))) && btn() && !btn().disabled, rowsS(R));
    if (idx === 0) await shotUI('g6-ritual-ready');
    const xp0 = XP.length, nn = NOTES.length, n0 = EV.ritualDone.length, ec0 = EV.elementalsChanged;
    if (!btn()) { ok(sp + ': ritual card + button present', false, { modal: UI.modal, mount: P.mount && P.mount.species, d: r2(Math.hypot(c.pos.x - AX, c.pos.z - AZ)), cards: Array.from(view('view-ritual').querySelectorAll('.ritual-animal')).map((e) => e.dataset.cid), cid: c.id }); return c; }
    btn().click(); step(2);
    const fm = c.form();
    ok(sp + ': elem = ' + F.id + ', form() = ' + F.name, c.elem === F.id && fm && fm.id === F.id && fm.name === F.name && fm.species === sp, c.elem);
    const left = invSnap(ids);
    ok(sp + ': exact tribute consumed (2 of each item left, 37 Hacksilber left)', ids.every((id) => left[id] === 2) && left.silver === 37, left);
    ok(sp + ': XP +' + F.xp, XP.slice(xp0).includes(F.xp), XP.slice(xp0));
    const msg = c.name + ' ist nun ein ' + F.name + ' – für immer an deinen Runen-Talisman gebunden!';
    ok(sp + ': notify (tame) „' + msg + '“', NOTES.slice(nn).some((n) => n.t === msg && n.k === 'tame'), NOTES.slice(nn).map((n) => n.k + ':' + n.t));
    const ev = EV.ritualDone[n0];
    ok(sp + ': ritualDone { creature, elem, x, z of the altar } + elementalsChanged', EV.ritualDone.length === n0 + 1 && ev.creature === c && ev.elem === F.id && Math.abs(ev.x - AX) < 1e-6 && Math.abs(ev.z - AZ) < 1e-6 && EV.elementalsChanged > ec0, ev && { elem: ev.elem, x: ev.x, z: ev.z });
    ok(sp + ': ritual view closed after success', UI.modal === null, UI.modal);
    ok(sp + ': max hp × 1.25 (' + hpNormal + ' → ' + expMaxHp(sp, 5, true) + '), healed to full', c.maxHp === expMaxHp(sp, 5, true) && c.hp === c.maxHp, [hpNormal, c.maxHp, c.hp]);
    ok(sp + ': it is the one summoned elemental', CR.summonedElemental() === c && liveElems().length === 1, liveElems().map((e) => e.species));
  }
  bound[sp] = c.id;
  return c;
};

// 2a horse
sec('ritual horse');
let horse = await ritualFor('horse', 0);
adv(0.9);
{ G.debug.altar(); P.camYaw = AY + Math.PI + 0.5; P.camPitch = 0.3; step(3); await shot('g6-ritual-fx'); }
// already elemental → reason
G.debug.altar(); step(2); key('KeyE'); step(3);
{
  const card = view('view-ritual').querySelector('.ritual-animal[data-cid="' + bound.horse + '"]');
  const rs = card && card.querySelector('.ra-reason'), b = card && card.querySelector('button[data-act="ritual"]');
  ok('ineligible: already elemental → „Ist bereits ein Elementar-Gefährte“, disabled', rs && rs.textContent === 'Ist bereits ein Elementar-Gefährte' && b && b.disabled, rs && rs.textContent);
  await shotUI('g6-ritual-already');
}
key('Escape');

// 2b H with exactly one bound: H dismisses, H summons beside the player
sec('H single');
{
  const nn = NOTES.length;
  key('KeyH'); adv(0.6);
  const be = CR.boundElementals();
  ok('H (one bound, summoned) dismisses it: gone from list, alive=false, bound[0].summoned false', !CR.summonedElemental() && CR.list.indexOf(horse) < 0 && horse.alive === false && be.length === 1 && be[0].summoned === false && be[0].id === bound.horse, be);
  ok('dismiss notify „<Name> kehrt ins Geisterreich zurück.“', NOTES.slice(nn).some((n) => n.t === horse.name + ' kehrt ins Geisterreich zurück.'), NOTES.slice(nn).map((n) => n.t));
  key('KeyH'); step(2);
  const s = CR.summonedElemental();
  const d = s ? dist2(s.pos, P.pos) : -1;
  INFO.summon1 = s && { d: r2(d), h: r2(W.getHeight(s.pos.x, s.pos.z)), water: W.isWater(s.pos.x, s.pos.z) };
  ok('H (one bound, none summoned) summons it beside the player (≤ 9 m, on land, same id)', s && s.id === bound.horse && s.elem === 'fire' && d <= 9 && W.getHeight(s.pos.x, s.pos.z) > WATER_LEVEL + 0.1 && !W.isWater(s.pos.x, s.pos.z), INFO.summon1);
  ok('summon notify „<Name> erscheint aus dem Geisterreich.“', NOTES.slice(nn).some((n) => s && n.t === s.name + ' erscheint aus dem Geisterreich.'), NOTES.slice(nn).map((n) => n.t));
  // v6 (§23.14.4): H summons with { mount: true } → mounted in the same frame at full size; E dismounts again
  ok('v6: H summon auto-mounts the rideable elemental at full size', s && P.mount === s && Math.abs(s.model.group.scale.x - 1) < 0.02, { m: P.mount && P.mount.species, scl: s && s.model.group.scale.x });
  if (P.mount) { key('KeyE'); step(3); }
  adv(0.6);
  ok('summoned horse scales in to full size', s && !P.mount && Math.abs(s.model.group.scale.x - 1) < 0.02, s && s.model.group.scale.x);
  horse = s;
}

// 2c bear (the ritual sends the summoned horse back first)
sec('ritual bear');
adv(2.2);
let bear = await ritualFor('bear', 1);
ok('bear ritual dismissed the summoned horse (max one live)', liveElems().length === 1 && CR.summonedElemental() === bear && CR.boundElementals().length === 2, CR.boundElementals().map((b) => b.species + (b.summoned ? '*' : '')));
// 2 bound: H dismisses, H opens the menu, Digit2 summons the second
sec('H menu');
{
  key('KeyH'); adv(0.6);
  ok('H dismisses the bear', !CR.summonedElemental(), CR.boundElementals().map((b) => b.species + (b.summoned ? '*' : '')));
  adv(2.2);
  key('Digit1'); step(1);
  key('KeyH'); step(2);
  ok('H with 2 bound opens the summon menu', UI.modal === 'summon' && G.state.menuOpen, UI.modal);
  const cards = Array.from(view('view-summon').querySelectorAll('.summon-card'));
  const list = CR.boundElementals();
  INFO.summonCards = cards.map((c) => c.textContent.replace(/\s+/g, ' ').slice(0, 90));
  ok('summon menu: 2 cards with „Rufen“ buttons in boundElementals order', cards.length === 2 && cards.every((c, i) => c.dataset.cid === String(list[i].id) && /Rufen/.test(c.textContent) && c.querySelector('button[data-act="summon"]') && !c.querySelector('button[data-act="summon"]').disabled), INFO.summonCards);
  ok('summon card shows form name + level + state „bereit“', cards[0] && /Feuerross/.test(cards[0].textContent) && /Stufe 5/.test(cards[0].textContent) && /bereit/.test(cards[0].textContent), INFO.summonCards[0]);
  await shotUI('g6-summon-menu');
  const second = list[1];
  const hb0 = P.hotbarIndex;
  key('Digit2'); step(2);
  INFO.hotbar = [hb0, P.hotbarIndex];
  const s = CR.summonedElemental();
  ok('Digit2 summons the second card, menu closed', s && second && s.id === second.id && UI.modal === null, { s: s && s.species, want: second && second.species, modal: UI.modal });
  ok('v6: the summon menu auto-mounts too', s && P.mount === s, P.mount && P.mount.species);
  if (P.mount) { adv(0.4); key('KeyE'); step(3); }
  INFO.dismountAfterMenu = !P.mount;
  if (P.mount) CR.dismount();
  // after the auto-mount the summoned bear stands where the player stood (at the altar): step it back out of the altar prompt
  if (s) { const q = atAltar(7.5, -2); s.pos.x = q.x; s.pos.z = q.z; s.pos.y = W.getHeight(q.x, q.z); s.ax = q.x; s.az = q.z; }
  ok('only one live elemental', liveElems().length === 1, liveElems().map((e) => e.species));
  ok('hotbar ignored the digit while the menu was open', P.hotbarIndex === hb0, INFO.hotbar);
  if (s && s.species === 'bear') bear = s;
}

// 2d ineligible: unconscious + too far (shown in the view), then mammoth + wolf rituals
sec('ineligible');
adv(2.2);
{
  const pk = atAltar(3.5, -5.5), far = atAltar(20, 0);
  const ko = CR.spawn('horse', pk.x, pk.z, { tamed: true, level: 5, mode: 'stay' });
  const fw = CR.spawn('wolf', far.x, far.z, { tamed: true, level: 5, mode: 'stay' });
  G.debug.altar(); step(2); key('KeyE'); step(3);
  const reasonOf = (c) => { const cd = view('view-ritual').querySelector('.ritual-animal[data-cid="' + c.id + '"]'); return cd ? { r: (cd.querySelector('.ra-reason') || {}).textContent, dis: cd.querySelector('button[data-act="ritual"]').disabled } : null; };
  INFO.farReason = reasonOf(fw);
  ok('ineligible: 20 m away → „Zu weit vom Altar entfernt“, disabled', INFO.farReason && INFO.farReason.r === 'Zu weit vom Altar entfernt' && INFO.farReason.dis, { far: INFO.farReason, d: r2(Math.hypot(fw.pos.x - AX, fw.pos.z - AZ)) });
  await shotUI('g6-ritual-ineligible');
  key('Escape');
  // a tamed animal cannot be knocked out through play (torpor only works on wild ones) and the creature AI puts a
  // tamed one straight back into stay/follow: the „Bewusstlos“ reason is checked on the API within one frame
  ko.state = 'unconscious';
  const cands = CR.ritualCandidates(AX, AZ);
  const ke = cands.find((e) => e.creature === ko);
  INFO.koReason = ke && { ok: ke.ok, r: ke.reason };
  ok('ineligible: unconscious → „Bewusstlos“', ke && ke.ok === false && ke.reason === 'Bewusstlos', INFO.koReason);
  ok('ritualCandidates nearest first', cands.every((e, i) => i === 0 || e.dist >= cands[i - 1].dist), cands.map((e) => e.creature.species + '@' + e.dist));
  { const r1 = CR.performRitual(ko, AX, AZ), r2_ = CR.performRitual(fw, AX, AZ); ok('API refuses unconscious / far', r1.ok === false && r1.reason === 'Bewusstlos' && r2_.ok === false && r2_.reason === 'Zu weit vom Altar entfernt', [r1, r2_]); }
  ko.state = 'stay';
  // keep them out of the way of the next rituals' candidate lists: send them home (stay mode, far away)
  for (const c of [ko, fw]) { c.pos.x = AX + 200; c.pos.z = AZ - 150; c.pos.y = W.getHeight(c.pos.x, c.pos.z); c.ax = c.pos.x; c.az = c.pos.z; }
}
sec('ritual mammoth');
let mammoth = await ritualFor('mammoth', 2);
adv(1);
sec('ritual wolf');
let wolf = await ritualFor('wolf', 3);
INFO.bound = CR.boundElementals().map((b) => ({ id: b.id, sp: b.species, e: b.elem, s: b.summoned }));
ok('4 elementals bound, wolf summoned', CR.boundElementals().length === 4 && CR.summonedElemental() === wolf && ['horse', 'bear', 'mammoth', 'wolf'].every((s) => CR.boundElementals().some((b) => b.species === s && b.elem === ELEM_ID[s])), INFO.bound);

// ── 3. field tests outside the village ───────────────────────────────────────────────────────
const sp0 = W.spawnPoint;
const field = flatSpot(['meadow'], { x: sp0.x, z: sp0.z - 60 }, 0, 220, 14, 8);
INFO.field = field;
const toField = () => { G.debug.tp(field.x, field.z); step(3); clearWild(150); keep(); };
toField();
const awayYaw = () => { const a = Math.atan2(P.pos.x - V.x, P.pos.z - V.z); return a; };
const summon = (sp) => { adv(2.2); const r = CR.summonElemental(bound[sp]); adv(0.7); return { r, c: CR.summonedElemental() }; };

// 3a fire horse: saddle-less E mount, gallop 15 × 1.35 m/s without stamina loss, ember trail burns a boar
sec('fire');
{
  const { r, c: fh } = summon('horse');
  ok('fire horse summoned in the field', r.ok && fh && fh.elem === 'fire', r);
  if (fh) {
    face(fh.pos.x, fh.pos.z, 0.12); adv(0.3); await shot('g6-elem-fire');
    ok('fire horse has no saddle', fh.saddled === false);
    const lbl = eOn(fh);
    ok('E on the fire horse: label „Aufsitzen“, mounts without saddle', /Aufsitzen/.test(lbl || '') && P.mount === fh, { lbl, m: P.mount && P.mount.species });
    P.camYaw = awayYaw(); P.yaw = P.camYaw; step(2);
    fh.stamina = fh.maxStamina; const st0 = fh.stamina;
    keyDown('KeyW'); keyDown('ShiftLeft');
    let vmax = 0;
    for (let i = 0; i < 90; i++) { step(1); if (i > 45) vmax = Math.max(vmax, fh.speed); }
    const CB = G.combat, lp = CB._emb[(CB._embNext + CMB_EMBER_N - 1) % CMB_EMBER_N];
    INFO.ember = { alive: CB._embAlive, lp: lp && { dx: r2(lp.x - fh.pos.x), dz: r2(lp.z - fh.pos.z), t: r2(lp.t) } };
    const boar = CR.spawn('boar', lp.x, lp.z, {});
    if (boar) { boar.state = 'idle'; boar.target = null; }
    const bhp0 = boar ? boar.hp : 0;
    for (let i = 0; i < 8; i++) step(1);
    INFO.boarBurn = boar && { burnT: r2(boar.burnT), dps: boar.burnDps, src: boar.burnSrc === fh };
    await shot('g6-ember-trail');
    { const cy = P.camYaw, cp = P.camPitch; P.camYaw = fh.yaw + 2.2; P.camPitch = 0.45; step(2); await shot('g6-ember-trail-side'); P.camYaw = cy; P.camPitch = cp; step(1); }
    for (let i = 0; i < 20; i++) step(1);
    INFO.gallop = { vmax: r2(vmax), want: r2(15 * 1.35), st: [r2(st0), r2(fh.stamina)] };
    ok('fire gallop top speed ≈ 15 × 1.35 = 20.25 m/s', Math.abs(vmax - 20.25) < 0.6, INFO.gallop);
    ok('fire gallop costs no stamina', fh.stamina >= st0 - 0.01, INFO.gallop);
    ok('ember trail: patches alive behind the galloping horse', CB._embAlive > 3, INFO.ember);
    ok('ember trail burns a boar (burn 8 dps, 3 s, source = the horse)', boar && boar.burnT > 2 && boar.burnT <= 3 && boar.burnDps === 8 && boar.burnSrc === fh, INFO.boarBurn);
    keyUp('KeyW'); keyUp('ShiftLeft'); step(2);
    if (boar) { boar.pos.x = fh.pos.x + 60; boar.pos.z = fh.pos.z; }    // out of the trail: only the burn keeps working
    const hb = boar ? boar.hp : 0; adv(1.05);
    INFO.burnTick = boar && { hp0: r2(bhp0), hb: r2(hb), now: r2(boar.hp) };
    ok('burning boar loses ≈ 8 hp per second', boar && hb - boar.hp >= 7.5 && hb - boar.hp <= 12.5, INFO.burnTick);
    key('KeyE'); step(2);
    ok('E dismounts', !P.mount);
  }
}

// 3b frost bear: takes 70 %, frost hit slows (slowT ≈ 4, speedMult 0.6) and expires
sec('frost');
toField();
{
  const { r, c: fb } = summon('bear');
  ok('frost bear summoned', r.ok && fb && fb.elem === 'frost', r);
  if (fb) {
    face(fb.pos.x, fb.pos.z, 0.12); adv(0.3); await shot('g6-elem-frost');
    const wsrc = CR.spawn('wolf', P.pos.x + 60, P.pos.z, {});
    const h0 = fb.hp;
    const res = CR.damage(fb, 100, { source: wsrc });
    INFO.frostTaken = { amount: res && res.amount, dhp: r2(h0 - fb.hp) };
    ok('frost bear takes 70 % (100 → 70)', res && Math.abs(res.amount - 70) < 1e-6 && Math.abs(h0 - fb.hp - 70) < 1e-6, INFO.frostTaken);
    if (wsrc) CR.damage(wsrc, 1e9, {});
    fb.hp = fb.maxHp;
    const lbl = eOn(fb);
    ok('E mounts the frost bear without saddle', /Aufsitzen/.test(lbl || '') && P.mount === fb && !fb.saddled, lbl);
    // food in the hand would be eaten from the saddle instead of striking: hold a non-food slot (real digit keys)
    for (let k = 0; k < 8; k++) { const h = P.heldItem(); if (!h || (h.type !== 'food' && h.type !== 'drink')) break; key('Digit' + (((P.hotbarIndex + 1) % 8) + 1)); }
    INFO.heldForStrike = P.heldItem() ? P.heldItem().id : null;
    let boar = null, tries = 0;
    while (tries++ < 4) {
      const yw = fb.yaw, dd = fb.rad + 0.6 + 1.0;
      boar = CR.spawn('boar', fb.pos.x + Math.sin(yw) * dd, fb.pos.z + Math.cos(yw) * dd, {});
      if (!boar) break;
      boar.state = 'idle'; boar.target = null; boar.hp = boar.maxHp = 400;
      P.camYaw = yw; P.yaw = yw; step(1);
      click(0); adv(0.7);
      if (boar.slowT > 0) break;
      CR.damage(boar, 1e9, {}); adv(1.5); keep();
    }
    INFO.frostHit = boar && { slowT: r2(boar.slowT), k: boar.slowK, sm: r2(boar.speedMult()), tries, tint: boar._tint };
    ok('frost hit (LMB while riding): slowT ≈ 4 s, speedMult 0.6', boar && boar.slowT > 3.0 && boar.slowT <= 4 && Math.abs(boar.speedMult() - 0.6) < 1e-6, INFO.frostHit);
    ok('frost hit tints the victim ice-blue (Models.tintCreature on)', boar && boar._tint === true, INFO.frostHit);
    if (boar) { boar.pos.x = fb.pos.x + 25; boar.pos.z = fb.pos.z + 5; boar.state = 'idle'; boar.target = null; }
    step(2); await shot('g6-frost-slow');
    adv(4.3);
    INFO.frostEnd = boar && { slowT: boar.slowT, sm: boar.speedMult(), tint: boar._tint };
    ok('frost slow expires after 4 s (speedMult 1, tint off)', boar && boar.slowT === 0 && boar.speedMult() === 1 && boar._tint === false, INFO.frostEnd);
    if (boar && boar.alive) CR.damage(boar, 1e9, {});
    key('KeyE'); step(2);
  }
}

// 3c thunder mammoth: Space while riding → lightning shockwave hurts wild creatures within 10 m, never player / tamed
sec('thunder');
toField();
{
  const { r, c: mm } = summon('mammoth');
  ok('thunder mammoth summoned', r.ok && mm && mm.elem === 'thunder', r);
  if (mm) {
    face(mm.pos.x, mm.pos.z, 0.05); adv(0.3); await shot('g6-elem-thunder');
    const lbl = eOn(mm);
    ok('E mounts the thunder mammoth without saddle', /Aufsitzen/.test(lbl || '') && P.mount === mm, lbl);
    clearWild(150);
    const wild = [];
    for (let i = 0; i < 3; i++) { const b = CR.spawn('boar', mm.pos.x + Math.sin(i * 2.1 + 0.4) * 6.5, mm.pos.z + Math.cos(i * 2.1 + 0.4) * 6.5, {}); if (b) { b.state = 'idle'; b.target = null; wild.push(b); } }
    const farB = CR.spawn('boar', mm.pos.x + 17, mm.pos.z + 3, {}); if (farB) { farB.state = 'idle'; farB.target = null; }
    const pet = CR.spawn('horse', mm.pos.x - 5.5, mm.pos.z + 1.5, { tamed: true, level: 5, mode: 'stay' });
    step(1);
    const hp0 = wild.map((b) => b.hp), farHp = farB ? farB.hp : 0, petHp = pet ? pet.hp : 0, php = P.hp;
    INFO.stompD = wild.map((b) => r2(dist2(b.pos, mm.pos))).concat(farB ? ['far ' + r2(dist2(farB.pos, mm.pos))] : []);
    const st = mm.stamina;
    key('Space');
    let n = 0; while (mm.stompT > 0 && n++ < 60) step(1);
    step(3);
    const ring = G.combat._rings && G.combat._rings.some((x) => x.t >= 0);
    await shot('g6-thunder-shockwave');
    adv(1);
    INFO.stomp = { dmg: wild.map((b, i) => (b.alive ? r2(hp0[i] - b.hp) : 'killed')), far: farB ? r2(farHp - farB.hp) : null, pet: pet ? r2(petHp - pet.hp) : null, player: [php, P.hp], stamina: [r2(st), r2(mm.stamina)], ring };
    ok('stomp fired (Space while riding)', n > 0 && mm.stamina < st, INFO.stomp);
    ok('thunder shockwave hits every wild boar within 10 m', wild.length === 3 && wild.every((b, i) => !b.alive || b.hp < hp0[i]), INFO.stomp);
    ok('boar at 17 m untouched', farB && farB.hp === farHp && farB.alive, INFO.stomp);
    ok('tamed horse and the player untouched', pet && pet.hp === petHp && P.hp >= php, INFO.stomp);
    ok('shockwave ring fx was active', ring === true, INFO.stomp);
    key('KeyE'); step(2);
    if (pet) { pet.pos.x += 300; pet.ax = pet.pos.x; }
  }
}

// 3d shadow wolf: scale 1.35, saddle-less mount, crit share ≈ 35 %, H while riding → dismount + dismiss
sec('shadow');
toField();
{
  const { r, c: sw } = summon('wolf');
  ok('shadow wolf summoned', r.ok && sw && sw.elem === 'shadow', r);
  if (sw) {
    adv(0.3);
    INFO.wolfScale = { scl: sw.scl, model: r2(sw.model.group.scale.x), rad: r2(sw.rad), saddled: sw.saddled };
    ok('shadow wolf scale 1.35 (body radius 0.55 × 1.35)', sw.scl === 1.35 && Math.abs(sw.model.group.scale.x - 1.35) < 0.01 && Math.abs(sw.rad - 0.55 * 1.35) < 1e-6, INFO.wolfScale);
    face(sw.pos.x, sw.pos.z, 0.12); adv(0.3); await shot('g6-elem-shadow');
    const lbl = eOn(sw);
    ok('E on the shadow wolf: „Aufsitzen“, mounts without saddle', /Aufsitzen/.test(lbl || '') && P.mount === sw && !sw.saddled, lbl);
    P.camYaw = awayYaw(); P.yaw = P.camYaw; step(2);
    keyDown('KeyW'); keyDown('ShiftLeft');
    let vmax = 0; for (let i = 0; i < 90; i++) { step(1); if (i > 50) vmax = Math.max(vmax, sw.speed); }
    keyUp('KeyW'); keyUp('ShiftLeft'); adv(1.2);
    INFO.wolfGallop = r2(vmax);
    ok('shadow wolf gallop ≈ 9 × 1.5 = 13.5 m/s', Math.abs(vmax - 13.5) < 0.6, INFO.wolfGallop);
    P.camYaw = P.yaw + 2.6; P.camPitch = 0.25; step(3); await shot('g6-wolf-ride');
    // 200 strikes on a dummy: crit share and the crit multiplier
    const dummy = CR.spawn('boar', P.pos.x + 40, P.pos.z, {});
    let crits = 0, critOk = true, normOk = true;
    const o = { source: sw };
    for (let i = 0; i < 200; i++) {
      dummy.hp = dummy.maxHp; dummy.state = 'idle';
      const res = G.combat.elementalStrike(sw, dummy, 10, o);
      if (res.crit) { crits++; if (Math.abs(res.amount - 22) > 1e-6) critOk = false; } else if (Math.abs(res.amount - 10) > 1e-6) normOk = false;
    }
    INFO.crits = { crits, share: crits / 200 };
    ok('crit share over 200 strikes within 25–45 %', crits >= 50 && crits <= 90, INFO.crits);
    ok('crit = 2.2 × damage (22), normal hit 10', critOk && normOk, INFO.crits);
    CR.damage(dummy, 1e9, {}); step(2);
    const mc = EV.mountChanged;
    key('KeyH'); adv(0.6);
    ok('H while riding: dismount + dismiss', !P.mount && !CR.summonedElemental() && sw.alive === false && EV.mountChanged > mc, { mount: !!P.mount, s: !!CR.summonedElemental() });
    ok('player stands on the ground after the dismiss', P.onGround !== false && Math.abs(P.pos.y - W.getHeight(P.pos.x, P.pos.z)) < 0.6, r2(P.pos.y - W.getHeight(P.pos.x, P.pos.z)));
  }
}

// 3e in water: H opens the menu (4 bound), Digit1 → refused
sec('water');
{
  let ws = null;
  for (let r = 20; r < 500 && !ws; r += 8) for (let a = 0; a < 6.28 && !ws; a += 0.2) {
    const x = sp0.x + Math.sin(a) * r, z = sp0.z + Math.cos(a) * r;
    if (W.isWater(x, z) && W.getHeight(x, z) < -3 && W.getHeight(x + 5, z) < -3 && W.getHeight(x - 5, z) < -3 && W.getHeight(x, z + 5) < -3 && W.getHeight(x, z - 5) < -3) ws = { x, z };
  }
  INFO.waterSpot = ws;
  if (ws) {
    G.debug.tp(ws.x, ws.z); adv(1.5); keep();
    ok('player swims', P.swimming === true, P.swimming);
    adv(2.2);
    const nn = NOTES.length;
    key('KeyH'); step(2);
    ok('H in water (4 bound) opens the summon menu', UI.modal === 'summon', UI.modal);
    key('Digit1'); step(2);
    ok('summon in water refused: „Im Wasser kann kein Gefährte gerufen werden.“', !CR.summonedElemental() && NOTES.slice(nn).some((n) => n.t === 'Im Wasser kann kein Gefährte gerufen werden.' && n.k === 'warn'), NOTES.slice(nn).map((n) => n.k + ':' + n.t));
    if (UI.modal) key('Escape');
  } else ok('found a deep water spot', false);
}

// 3f banish on lethal damage, rest + refusal, spirit regen
sec('banish');
toField();
{
  const { r, c: fb } = summon('bear');
  ok('frost bear summoned again', r.ok && fb && fb.elem === 'frost', r);
  if (fb) {
    const nn = NOTES.length;
    const wsrc = CR.spawn('wolf', P.pos.x + 60, P.pos.z, {});
    const res = CR.damage(fb, 1e6, { source: wsrc });
    step(2);
    const rec = CR.boundElementals().find((b) => b.id === bound.bear);
    INFO.banish = { res: res && { k: res.killed, b: res.banished }, rec, max: fb.maxHp };
    ok('lethal damage banishes (killed false, banished true), not dead in the world', res && res.killed === false && res.banished === true && !CR.summonedElemental() && CR.list.indexOf(fb) < 0, INFO.banish);
    ok('banished record: hp 30 % of max, rest 60 s', rec && !rec.summoned && Math.abs(rec.hp - Math.round(fb.maxHp * 0.3)) <= 1 && rec.rest >= 59.5 && rec.rest <= 60, INFO.banish);
    ok('banish notify (warn) „<Name> kehrt erschöpft ins Geisterreich zurück.“', NOTES.slice(nn).some((n) => n.t === fb.name + ' kehrt erschöpft ins Geisterreich zurück.' && n.k === 'warn'), NOTES.slice(nn).map((n) => n.t));
    if (wsrc) CR.damage(wsrc, 1e9, {});
    adv(2.2);
    const rs = CR.summonElemental(bound.bear);
    ok('summon while resting refused „… erholt sich noch im Geisterreich (0:5x).“', rs.ok === false && /erholt sich noch im Geisterreich \(0:5\d\)\./.test(rs.reason), rs);
    const r1 = CR.boundElementals().find((b) => b.id === bound.bear);
    adv(5);
    const r2b = CR.boundElementals().find((b) => b.id === bound.bear);
    INFO.regen = { hp: [r1.hp, r2b.hp], rest: [r1.rest, r2b.rest], max: r1.maxHp };
    ok('spirit regains ≈ 1 % max hp/s and counts rest down', r2b.hp - r1.hp >= 0.04 * r1.maxHp && r2b.hp - r1.hp <= 0.06 * r1.maxHp + 1 && Math.abs((r1.rest - r2b.rest) - 5) < 0.3, INFO.regen);
    key('KeyH'); step(2);
    const card = view('view-summon').querySelector('.summon-card[data-cid="' + bound.bear + '"]');
    INFO.restCard = card && card.textContent.replace(/\s+/g, ' ');
    ok('summon menu: resting card disabled with „erholt sich 0:5x“', card && card.querySelector('button[data-act="summon"]').disabled && /erholt sich 0:5\d/.test(card.textContent), INFO.restCard);
    await shotUI('g6-summon-menu-rest');
    key('Escape');
  }
}

// 3g release refused; the tame view offers „Ins Geisterreich schicken“ instead
sec('release');
{
  const { r, c: fh } = summon('horse');
  ok('fire horse summoned for the menu test', r.ok && fh, r);
  if (fh) {
    fh.mode = 'stay'; fh.state = 'stay'; step(1);
    eOn(fh, true); step(2);
    if (UI.modal !== 'tame') { INFO.tameFallback = true; G.ui.openTameMenu(fh); step(2); }
    ok('Shift+E opens the tame view of the elemental', UI.modal === 'tame' && !INFO.tameFallback, { modal: UI.modal, fb: INFO.tameFallback });
    const body = view('ui-body') || document;
    const rel = body.querySelector('[data-act="release"]'), dis = body.querySelector('[data-act="dismiss"]');
    INFO.tameHead = ((view('ui-title-main') || {}).textContent || '') + ' | ' + ((view('ui-title-sub') || {}).textContent || '');
    ok('tame view: no release button, „Ins Geisterreich schicken“ instead', !rel && dis && /Ins Geisterreich schicken/.test(dis.textContent), { rel: !!rel, dis: dis && dis.textContent });
    await shotUI('g6-tame-view-elemental');
    const nn = NOTES.length;
    const rr = CR.release(fh);
    ok('API release refused + notify', rr === false && fh.tamed && fh.elem === 'fire' && NOTES.slice(nn).some((n) => n.t === 'Ein seelengebundenes Tier lässt sich nicht freilassen.'), { rr, n: NOTES.slice(nn).map((n) => n.t) });
    if (dis) { dis.click(); step(2); adv(0.5); }
    ok('„Ins Geisterreich schicken“ dismisses it and closes the view', !CR.summonedElemental() && UI.modal === null, { modal: UI.modal });
  }
}

// 3h world map: the summoned elemental appears as its own POI
sec('map');
toField();
{
  const { c: sw } = summon('wolf');
  key('KeyM'); adv(0.6);
  const pois = G.minimap.worldMapPois ? G.minimap.worldMapPois() : [];
  const ep = pois.find((p) => p.kind === 'elemental');
  ok('world map shows the summoned elemental (kind elemental)', UI.modal === 'worldmap' && ep && sw && ep.id === 'creature:' + sw.id, { kinds: pois.map((p) => p.kind), ep });
  await shotUI('g6-worldmap-elemental');
  key('KeyM'); step(2);
}

// ── 4. persistence: save (pause) → mutate → load (pause) restores elem, spirits, ids, saddle-less re-mount ─────
sec('persist');
{
  let sw = CR.summonedElemental();
  if (!sw || sw.species !== 'wolf') { const s = summon('wolf'); sw = s.c; }
  const lbl = eOn(sw);
  ok('riding the shadow wolf before saving', P.mount === sw, lbl);
  const snap = CR.boundElementals().map((b) => ({ id: b.id, sp: b.species, e: b.elem, s: b.summoned, lv: b.level, n: b.name, max: b.maxHp }));
  const restBear0 = CR.boundElementals().find((b) => b.id === bound.bear).rest;
  key('Escape'); step(1);
  ok('pause open', UI.pauseOpen);
  domClick('#pause-save'); step(1);
  INFO.saveStatus = (view('pause-status') || {}).textContent;
  let raw = null; try { raw = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { raw = null; }
  const cs = raw && raw.creatures;
  INFO.savedSpirits = cs && cs.spirits && cs.spirits.map((s) => ({ id: s.id, sp: s.species, e: s.elem, rest: s.rest }));
  ok('save holds creatures.spirits (3 records with elem) + the live wolf with elem', cs && Array.isArray(cs.spirits) && cs.spirits.length === 3 && cs.spirits.every((s) => s.elem && ELEM_ID[s.species] === s.elem) &&
    JSON.stringify(cs).includes('"elem":"shadow"'), INFO.savedSpirits);
  key('Escape'); step(2);
  // mutate
  key('KeyE'); step(2);
  CR.dismissElemental(); adv(2.2);
  CR.summonElemental(bound.horse); adv(0.5);
  G.debug.tp(P.pos.x + 40, P.pos.z + 10); step(2);
  const extra = CR.spawn('boar', P.pos.x + 30, P.pos.z, { tamed: true, level: 3, mode: 'stay' });
  ok('mutated: horse summoned, not riding', CR.summonedElemental() && CR.summonedElemental().species === 'horse' && !P.mount);
  // load
  const ld0 = EVENTS.loaded || 0;
  key('Escape'); step(1);
  domClick('#pause-load'); step(2); adv(0.6);
  ok('pause load closes the pause menu, loaded fired', !UI.pauseOpen && (EVENTS.loaded || 0) === ld0 + 1, { pause: UI.pauseOpen, loaded: EVENTS.loaded });
  const now = CR.boundElementals().map((b) => ({ id: b.id, sp: b.species, e: b.elem, s: b.summoned, lv: b.level, n: b.name, max: b.maxHp }));
  INFO.persist = { snap, now };
  ok('bound elementals restored: ids, species, elem, summoned, level, name, max hp', JSON.stringify(now) === JSON.stringify(snap), INFO.persist);
  const w2 = CR.summonedElemental();
  ok('summoned shadow wolf back + re-mounted without saddle, scale 1.35', w2 && w2.elem === 'shadow' && w2.id === bound.wolf && P.mount === w2 && !w2.saddled && w2.scl === 1.35, { m: P.mount && P.mount.species, sad: w2 && w2.saddled });
  const rb = CR.boundElementals().find((b) => b.id === bound.bear);
  ok('resting bear keeps its rest time', rb && rb.rest > 0 && rb.rest <= restBear0 + 0.1, { rest: rb && rb.rest, saved: restBear0 });
  ok('the mutation is gone (no extra tamed boar)', !CR.list.some((c) => c.tamed && c.species === 'boar' && c.level === 3 && extra && c.id === extra.id));
  const fresh = CR.spawn('boar', P.pos.x + 30, P.pos.z, {});
  const ids = CR.boundElementals().map((b) => b.id);
  ok('new ids never collide with bound ones', fresh && !ids.includes(fresh.id) && fresh.id > Math.max(...ids), { fresh: fresh && fresh.id, ids });
  if (fresh) CR.damage(fresh, 1e9, {});
  ok('only one live elemental after the load', liveElems().length === 1, liveElems().map((e) => e.species));
  key('KeyE'); step(2);
}

// ── 5. buildable rune altar: locked → learnt in the engram menu → placed → E opens the same view ─────
sec('piece');
toField();
{
  if (CR.summonedElemental()) { CR.dismissElemental(); step(2); }
  const nn = NOTES.length;
  ok('rune_altar locked before its engram', !C.isPieceUnlocked('rune_altar') && B.select('rune_altar') === false && NOTES.slice(nn).some((n) => /Runen-Opferaltar: noch nicht erlernt/.test(n.t)), NOTES.slice(nn).map((n) => n.t));
  key('Tab'); step(2);
  domClick('#ui-tabs [data-tab="engrams"]'); step(2);
  const card = document.querySelector('.ecard[data-engram="e_rune_altar"]');
  ok('engram card „Runenritual“ present', card && /Runenritual/.test(card.textContent), card && card.textContent);
  const pts = C.engramPoints;
  if (card) { card.click(); step(2); }
  ok('clicking the engram learns it (−6 points)', C.unlocked.has('e_rune_altar') && C.engramPoints === pts - 6, { pts: [pts, C.engramPoints] });
  key('Escape'); step(2);
  for (const id of ['stone', 'iron_ingot', 'flint']) strip(id);
  G.debug.give('stone', 65); G.debug.give('iron_ingot', 9); G.debug.give('flint', 13);
  const L1 = lights();
  const alt = place('rune_altar', P.pos.x + 4, P.pos.z);
  ok('rune_altar placed with the real model', !!alt && alt.id === 'rune_altar' && alt._altar && typeof alt._altar.update === 'function', INFO.placeFail_rune_altar);
  ok('rune_altar cost paid exactly (60 stone, 8 iron, 12 flint)', G.inv.count('stone') === 5 && G.inv.count('iron_ingot') === 1 && G.inv.count('flint') === 1, invSnap(['stone', 'iron_ingot', 'flint']));
  ok('lights unchanged after placing the altar', lights() === L1, [L1, lights()]);
  if (alt) {
    const pet = CR.spawn('wolf', alt.pos.x - 4, alt.pos.z + 2, { tamed: true, level: 5, mode: 'stay' });
    G.debug.tp(alt.pos.x + 2.6, alt.pos.z); face(alt.pos.x, alt.pos.z, 0.3); step(3);
    INFO.pieceLabel = P.interactTarget && P.interactTarget.label;
    ok('piece prompt „[E] Runen-Opferaltar – Seelen-Ritual“', INFO.pieceLabel === '[E] Runen-Opferaltar – Seelen-Ritual', INFO.pieceLabel);
    key('KeyE'); step(3);
    ok('E on the piece opens the ritual view (kind piece)', UI.modal === 'ritual' && UI.altar && UI.altar.kind === 'piece' && UI.altar.piece === alt, { modal: UI.modal, kind: UI.altar && UI.altar.kind });
    const pc = pet && view('view-ritual').querySelector('.ritual-animal[data-cid="' + pet.id + '"]');
    ok('the piece view lists the tamed wolf beside it', !!pc, pet && pet.id);
    await shotUI('g6-altar-piece-view');
    key('Escape'); step(2);
    P.camYaw = Math.atan2(alt.pos.x - P.pos.x, alt.pos.z - P.pos.z) + 0.3; P.camPitch = 0.2; adv(0.5);
    await shot('g6-altar-piece');
  }
}

// ── 6. fix round: (v6 §23.14.4: the saddle stays bound through the ritual), the altar effect survives a dismiss, duplicate spirit packs ──
sec('fixround');
toField();
{
  keep();
  // another elemental is out: the ritual dismisses it (dismiss fx) AND plays the altar fx AND the summon fx
  if (!CR.summonedElemental()) { G.debug.elemental('wolf', -4, 0); step(2); }
  const cur = CR.summonedElemental();
  const horse = G.debug.tame('horse', 4, 0); step(2);
  if (horse && !horse.saddled) { horse.saddled = true; if (horse.model && horse.model.setSaddle) horse.model.setSaddle(true); }
  const sid = horse && horse.def.saddle;
  const s0 = sid ? G.inv.count(sid) : 0, p0 = sid && horse ? horse.inv.count(sid) : 0;
  const r = horse ? CR.performRitual(horse, P.pos.x + 2, P.pos.z + 2, { free: true }) : null;
  step(1);
  const fx = [CR._fxA, CR._fxB, CR._fxC].filter(Boolean).map((f) => ({ v: f._crtVar, on: !!f.active }));
  INFO.fixRitual = { r, cur: !!cur, saddled: horse && horse.saddled, bag: sid ? G.inv.count(sid) - s0 : null, pack: sid && horse ? horse.inv.count(sid) - p0 : null, fx };
  ok('v6: ritual on a saddled horse: elem set, saddle stays bound (nothing returned)', !!r && r.ok && horse.elem === 'fire' && horse.saddled === true && INFO.fixRitual.bag + INFO.fixRitual.pack === 0, INFO.fixRitual);
  ok('ritual with another elemental out: three effects run, the altar „ritual“ one among them', !!cur && fx.length === 3 && fx.some((f) => f.on && f.v === 'ritual') && fx.some((f) => f.on && f.v === 'summon') && fx.some((f) => f.on && f.v === 'dismiss'), fx);
  const nn = NOTES.length;
  ok('v6: the bound saddle cannot be taken off the elemental', horse && CR.unequipSaddle(horse) === false && horse.saddled === true && NOTES.slice(nn).some((n) => /fest an .* gebunden/.test(n.t)), NOTES.slice(nn).map((n) => n.t));
  adv(4);
  // a save whose spirit record repeats a live id: its pack joins the live animal instead of vanishing
  if (horse && horse.elem) {
    const d = JSON.parse(JSON.stringify(CR.serialize()));
    const st0 = horse.inv.count('stone');
    d.spirits = (Array.isArray(d.spirits) ? d.spirits : []).concat([{ species: 'horse', elem: 'fire', id: horse.id, level: 3, inv: [['stone', 9]] }]);
    CR.deserialize(d); step(2);
    const live = CR.find(horse.id);
    INFO.dupSpirit = { live: !!live, stone: live ? live.inv.count('stone') - st0 : null, bound: CR.boundElementals().filter((b) => b.id === horse.id).length };
    ok('duplicate spirit id on load: one animal, its 9 stone moved into the live pack', !!live && INFO.dupSpirit.stone === 9 && INFO.dupSpirit.bound === 1, INFO.dupSpirit);
  }
}

ok('scene light count unchanged', lights() === L0, [L0, lights()]);
ok('no console errors / warnings', errs.length === 0, errs.slice(0, 6));
INFO.notesTail = NOTES.slice(-12).map((n) => n.k + ':' + n.t);
return done();
