// G15 — v6 inventory comfort (CONTRACT §23.21 g15, §23.3, §23.9, §23.12, §23.17): drop dialog (Shift+right-click, number field,
// Enter / Escape / „Alle“, drag onto „Abwerfen“) → loot bag in the world (merge, prompt, E pickup, Shift+E bag modal, bag view moves
// whole stacks, refuses deposits), gear +3 with a gem through a bag, bag in a save, decay after 3 days, full inventory + kill loot → bag
// at the player, HUD weight („68,5 / 140 kg“ format, warn ≥ 80 %, over > 100 %, updates on pickup), wheel hotbar (0→1, wrap 7→0 / 0→7,
// 30-event swipe ≤ 6 steps), Ctrl / Meta + wheel zoom (plain wheel leaves it), build mode keeps its wheel, sort by type / rarity (hotbar
// untouched, instances kept), Shift+click in every context (inventory gear equip, worn piece unequip, berries hotbar ⇄ backpack, barding
// hint, chest / saddlebag / bag move whole stacks) and slot instance data through move, _move drag, chest, saddlebag, bag, sort, save.
// Real paths: Tab + tab clicks, DOM mouse events on slots (shiftKey / button 2 / contextmenu), real key events (E, Shift+E, B, N, Escape,
// Enter on the focused field), real WheelEvents (prelude wheel helper), LMB melee. G.debug only for setup (items, tp, tame, bag seeds).
adv(1);
const W = G.world, UI = G.ui, S = G.state, CR = G.creatures, B = G.building;
const r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000;
const q1 = (sel) => document.querySelector(sel);
const qa = (sel) => Array.from(document.querySelectorAll(sel));
const vis = (el) => { el = typeof el === 'string' ? q1(el) : el; if (!el) return false; const cs = getComputedStyle(el); return !el.classList.contains('ui-hidden') && cs.display !== 'none' && cs.visibility !== 'hidden' && el.getClientRects().length > 0; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shotUI = async (name) => { await sleep(350); await shot('g15-' + name); };
const lights = () => { let n = 0; G.scene.traverse((o) => { if (o.isLight) n++; }); return n; };
const L0 = lights();
const errs = [];
{ const oe = console.error, ow = console.warn; console.error = (...a) => { errs.push('E ' + a.map(String).join(' ').slice(0, 300)); oe.apply(console, a); }; console.warn = (...a) => { errs.push('W ' + a.map(String).join(' ').slice(0, 300)); ow.apply(console, a); }; }
const EV = { bagsChanged: 0 };
G.events.on('bagsChanged', () => { EV.bagsChanged++; });
const SND = [];
{ const o = G.audio.play.bind(G.audio); G.audio.play = (n, op) => { SND.push(n); return o(n, op); }; }
const notesSince = (n) => NOTES.slice(n).map((x) => x.k + ':' + x.t);
const label = () => (P.interactTarget && P.interactTarget.label) || '';
const rclick = (sel) => { const el = q1(sel); if (!el) return false; el.click(); step(6); return true; };
const vq = (sel) => { const l = qa(sel); return l.find((e) => vis(e)) || l[0] || null; };     // first visible match (views share slot markup)
const pSlot = (idx) => vq('#ui-modal .slot[data-inv="p"][data-idx="' + idx + '"]');
const oSlot = (idx) => vq('#ui-modal .slot[data-inv="o"][data-idx="' + idx + '"]');
const eSlot = (k) => vq('#ui-modal .slot[data-inv="e"][data-idx="' + k + '"]');
// a real click on a slot: mousedown on the modal slot → window mouseup on the same slot (UIManager's own click path)
const slotMouse = (el, button, opt) => { if (!el) return false; const o = Object.assign({ button, bubbles: true, cancelable: true, clientX: 20, clientY: 20 }, opt || {}); el.dispatchEvent(new MouseEvent('mousedown', o)); el.dispatchEvent(new MouseEvent('mouseup', o)); if (button === 2) el.dispatchEvent(new MouseEvent('contextmenu', o)); step(6); return true; };
const sClick = (el, shift) => slotMouse(el, 0, shift ? { shiftKey: true } : null);
const shiftRight = (el) => { if (!el) return false; el.dispatchEvent(new MouseEvent('contextmenu', { button: 2, bubbles: true, cancelable: true, shiftKey: true, clientX: 20, clientY: 20 })); step(4); return true; };
// drag & drop: mousedown on the source, mousemove (> 6 px) over the target, mouseup on the target
const drag = (from, to) => {
  if (!from || !to) return false;
  const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
  const ax = a.left + a.width / 2, ay = a.top + a.height / 2, bx = b.left + b.width / 2, by = b.top + b.height / 2;
  from.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true, cancelable: true, clientX: ax, clientY: ay }));
  from.dispatchEvent(new MouseEvent('mousemove', { button: 0, bubbles: true, cancelable: true, clientX: ax + 12, clientY: ay + 12 }));
  to.dispatchEvent(new MouseEvent('mousemove', { button: 0, bubbles: true, cancelable: true, clientX: bx, clientY: by }));
  to.dispatchEvent(new MouseEvent('mouseup', { button: 0, bubbles: true, cancelable: true, clientX: bx, clientY: by }));
  step(6); return true;
};
// keys on the focused element (a real key press goes to document.activeElement and bubbles)
const keyFocus = (code, k) => { const t = document.activeElement || window; t.dispatchEvent(new KeyboardEvent('keydown', { code, key: k || code, bubbles: true, cancelable: true })); t.dispatchEvent(new KeyboardEvent('keyup', { code, key: k || code, bubbles: true, cancelable: true })); step(3); };
const shiftE = () => { keyDown('ShiftLeft'); step(1); key('KeyE'); keyUp('ShiftLeft'); step(3); };
const closeAll = () => { for (let i = 0; i < 4 && (UI.modal !== null || S.menuOpen); i++) { key('Escape'); step(2); } };
const openInv = async () => { if (!S.menuOpen) { key('Tab'); step(3); } rclick('#ui-tabs [data-tab="inventory"]'); await frames(2); step(2); return UI.modal !== null && vis('#view-inventory'); };
const sec = async (name, fn) => { INFO.sectionNow = name; try { await fn(); } catch (e) { ok('section ' + name + ' ran without exception', false, String(e && e.stack || e).slice(0, 700)); } closeAll(); };
const keep = () => { if (!P.dead) { P.hp = P.attr.maxHp; P.hunger = 100; P.thirst = 100; P.stamina = P.attr.maxStamina; } };
const slotOf = (inv, pred) => { for (let i = 0; i < inv.slots.length; i++) if (inv.slots[i] && pred(inv.slots[i])) return i; return -1; };
const findInst = (inv, id, up, gem) => slotOf(inv, (s) => s.id === id && (s.up | 0) === up && (s.gem || null) === (gem || null));
const instOf = (s) => s ? { id: s.id, count: s.count, up: s.up | 0, gem: s.gem || null } : null;
const touch = (inv) => { if (inv.touch) inv.touch(); else G.events.emit('invChanged', inv); step(2); };
const resetInv = (items) => { G.inv.clear(); for (const [id, n] of items) G.debug.give(id, n); touch(G.inv); };
const bagNear = (x, z, r) => W.bags.filter((b) => Math.hypot(b.x - x, b.z - z) < r);
const sp0 = W.spawnPoint;
G.debug.unlockAll(); G.debug.levelUp(25); step(2);
const field = flatSpot(['meadow'], { x: sp0.x, z: sp0.z - 60 }, 0, 220, 14, 8);
INFO.field = field && { x: r2(field.x), z: r2(field.z), range: r2(field.range) };
const toField = (dx = 0, dz = 0) => { G.debug.tp(field.x + dx, field.z + dz); step(3); clearWild(150); keep(); };
const parkPets = () => { for (const c of CR.tamedList().slice()) { if (!c.alive || c === P.mount) continue; CR.setMode(c, 'stay'); c.pos.x = field.x + 300; c.pos.z = field.z + 300; c.pos.y = W.getHeight(c.pos.x, c.pos.z); c.ax = c.pos.x; c.az = c.pos.z; } step(2); };
const STD = [['stone_axe', 1], ['stone_pick', 1], ['berries', 12], ['wood', 30], ['fiber', 10]];

// ── 1. drop dialog → loot bag → prompt / Shift+E bag modal / E pickup; gear +3 with a gem through the bag; HUD weight on pickup ──
await sec('drop-bag', async () => {
  toField(); parkPets();
  resetInv(STD); G.debug.give('stone', 10); G.debug.giveInst('iron_sword', { up: 3, gem: 'gem_ruby' }, 1); step(3);
  face(field.x, field.z + 10, 0.3);
  const si = G.inv.firstIndexOf('stone'), swI = findInst(G.inv, 'iron_sword', 3, 'gem_ruby');
  INFO.dropSetup = { si, swI, sw: instOf(G.inv.slots[swI]) };
  ok('setup: 10 stone + iron_sword +3 (ruby) in the inventory', G.inv.count('stone') === 10 && swI >= 0, INFO.dropSetup);
  ok('Tab → inventory view', await openInv(), UI.modal);
  const b0 = W.bags.length, n0 = NOTES.length, snd0 = SND.length;
  shiftRight(pSlot(si));
  const dN = q1('#ui-drop-n'), dR = q1('#ui-drop-range');
  INFO.dlg = { vis: vis('#ui-drop'), n: dN && dN.value, max: dN && dN.max, rmax: dR && dR.max, name: (q1('#ui-drop-name') || {}).textContent, focus: document.activeElement === dN, modal: UI.modal };
  ok('Shift+right-click on 10 stone → drop dialog (default 10, max 10, field focused, name „Stein · 10 Stück“)', INFO.dlg.vis && INFO.dlg.n === '10' && INFO.dlg.max === '10' && INFO.dlg.rmax === '10' && /Stein/.test(INFO.dlg.name) && /10 Stück/.test(INFO.dlg.name) && INFO.dlg.focus, INFO.dlg);
  dN.value = '4'; dN.dispatchEvent(new Event('input', { bubbles: true })); step(2);
  ok('number field 4 → range follows (4)', dR.value === '4', dR.value);
  await shotUI('drop-dialog');
  keyFocus('Enter');
  const bag = W.bags[W.bags.length - 1];
  const bd = bag ? Math.hypot(bag.x - P.pos.x, bag.z - P.pos.z) : -1;
  INFO.drop4 = { stone: G.inv.count('stone'), bags: [b0, W.bags.length], bd: r2(bd), dlg: vis('#ui-drop'), modal: UI.modal, notes: notesSince(n0), snd: SND.slice(snd0).filter((s) => s === 'drop').length, bagStone: bag && bag.inv.count('stone') };
  ok('Enter → 4 dropped: 6 left, 1 new bag 0.9 m in front holding 4 stone, „Abgeworfen: 4× Stein“, sound drop, dialog closed, panel open', INFO.drop4.stone === 6 && W.bags.length === b0 + 1 && Math.abs(bd - 0.9) < 0.15 && INFO.drop4.bagStone === 4 && INFO.drop4.notes.includes('item:Abgeworfen: 4× Stein') && INFO.drop4.snd === 1 && !INFO.drop4.dlg && UI.modal !== null, INFO.drop4);
  // Escape cancels (panel stays), number above max clamps
  shiftRight(pSlot(G.inv.firstIndexOf('stone')));
  const dlgOpen = vis('#ui-drop');
  keyFocus('Escape');
  ok('Escape cancels the dialog, the inventory stays open, nothing dropped', dlgOpen && !vis('#ui-drop') && UI.modal !== null && vis('#view-inventory') && G.inv.count('stone') === 6 && W.bags.length === b0 + 1, { dlgOpen, modal: UI.modal, stone: G.inv.count('stone') });
  // gear +3 with a gem: count 1 → drops at once, merges into the same bag
  const n1 = NOTES.length;
  shiftRight(pSlot(swI));
  const bs = bag && bag.inv.slots.find((s) => s && s.id === 'iron_sword');
  INFO.dropSw = { inv: G.inv.count('iron_sword'), bags: W.bags.length, inBag: instOf(bs), dlg: vis('#ui-drop'), notes: notesSince(n1) };
  ok('Shift+right-click on the single sword drops it at once into the same bag (+3, ruby), „Abgeworfen: Wikinger-Schwert +3“', INFO.dropSw.inv === 0 && W.bags.length === b0 + 1 && bs && bs.up === 3 && bs.gem === 'gem_ruby' && !INFO.dropSw.dlg && INFO.dropSw.notes.includes('item:Abgeworfen: Wikinger-Schwert +3'), INFO.dropSw);
  key('Escape'); step(3);
  // the bag in the world: prompt, screenshot
  G.debug.tp(bag.x + 1.0, bag.z + 0.2); face(bag.x, bag.z, 0.6); step(3);
  INFO.bagLbl = label();
  ok('prompt „[E] Beutebeutel aufheben · [Shift+E] öffnen“ next to the bag', INFO.bagLbl === '[E] Beutebeutel aufheben · [Shift+E] öffnen', INFO.bagLbl);
  INFO.bagModel = bag.model ? { vis: bag.model.group && bag.model.group.visible, y: r2(bag.model.group.position.y - W.getHeight(bag.x, bag.z)) } : null;
  ok('bag has a visible model on the ground', !!bag.model && bag.model.group.visible && Math.abs(bag.model.group.position.y - W.getHeight(bag.x, bag.z)) < 0.3, INFO.bagModel);
  { const cy = P.camYaw, cp = P.camPitch; P.camYaw += 1.2; P.camPitch = 0.35; step(3); await shot('g15-bag-world'); P.camYaw = cy; P.camPitch = cp; face(bag.x, bag.z, 0.6); step(2); }
  // Shift+E → bag modal
  shiftE();
  const head = (q1('#ui-modal') || {}).textContent || '';
  INFO.bagModal = { modal: UI.modal, same: UI.bag === bag, title: /Beutebeutel/.test(head), sub: (head.match(/Zerfällt in \d+ Tag(en)?/) || [''])[0], open: SND.includes('bag_open'), oSlots: qa('#ui-modal .slot[data-inv="o"]').filter((e) => vis(e)).length };
  ok('Shift+E opens the bag modal („Beutebeutel“, „Zerfällt in 3 Tagen“, 16 slots, sound bag_open)', UI.modal === 'bag' && INFO.bagModal.same && INFO.bagModal.title && /Zerfällt in 3 Tagen/.test(head) && INFO.bagModal.oSlots === 16 && INFO.bagModal.open, INFO.bagModal);
  await shotUI('bag-modal');
  // the bag refuses deposits (click and drag)
  const n2 = NOTES.length, fsI = G.inv.firstIndexOf('fiber');
  sClick(pSlot(fsI), true);
  INFO.bagRefuse = { fiber: G.inv.count('fiber'), bagFiber: bag.inv.count('fiber'), foot: ((q1('#ui-foot') || {}).textContent || '').replace(/\s+/g, ' ').slice(0, 160) };
  ok('bag view: Shift+click on fiber does not put it into the bag („… nichts hinein – wirf es ab.“)', INFO.bagRefuse.fiber === 10 && INFO.bagRefuse.bagFiber === 0 && /nichts hinein/.test(INFO.bagRefuse.foot + notesSince(n2).join()), INFO.bagRefuse);
  key('Escape'); step(3);
  ok('Escape closes the bag modal; the bag stays', UI.modal === null && W.bags.indexOf(bag) >= 0, UI.modal);
  // E picks everything up; HUD weight updates
  const wt0 = (q1('#hud-weight-text') || {}).textContent, w0 = P.weight, n3 = NOTES.length;
  face(bag.x, bag.z, 0.6); key('KeyE'); step(10);
  const sw = G.inv.slots[findInst(G.inv, 'iron_sword', 3, 'gem_ruby')];
  const wt1 = (q1('#hud-weight-text') || {}).textContent;
  INFO.pick = { stone: G.inv.count('stone'), sw: instOf(sw), bags: W.bags.length, gone: W.bags.indexOf(bag) < 0, notes: notesSince(n3), w: [r2(w0), r2(P.weight)], hud: [wt0, wt1] };
  ok('E picks the bag up: 10 stone back, sword +3 with ruby intact, bag removed, „Aufgehoben: 4× Stein, Wikinger-Schwert +3“', INFO.pick.stone === 10 && sw && sw.up === 3 && sw.gem === 'gem_ruby' && INFO.pick.gone && INFO.pick.notes.includes('item:Aufgehoben: 4× Stein, Wikinger-Schwert +3'), INFO.pick);
  ok('HUD weight updates on pickup (+2 kg stone + 3 kg sword = +5 kg)', r2(P.weight - w0) === 5 && wt1 !== wt0 && wt1.startsWith(String(P.weight).replace('.', ',')), INFO.pick);
  // „Alle“ and dragging a stack onto „Abwerfen“
  await openInv();
  const b1 = W.bags.length;
  shiftRight(pSlot(G.inv.firstIndexOf('stone')));
  rclick('#ui-drop [data-act="drop-all"]');
  ok('„Alle“ drops all 10 stone', G.inv.count('stone') === 0 && !vis('#ui-drop') && W.bags.length === b1 + 1 && W.bags[W.bags.length - 1].inv.count('stone') === 10, { stone: G.inv.count('stone'), bags: W.bags.length });
  const fI = G.inv.firstIndexOf('fiber');
  drag(pSlot(fI), q1('#view-inventory [data-act="drop"]'));
  INFO.dragDrop = { fiber: G.inv.count('fiber'), bags: W.bags.length, bagFiber: W.bags.length ? W.bags[W.bags.length - 1].inv.count('fiber') : -1 };
  ok('dragging the fiber stack onto „Abwerfen“ drops the whole stack (merged into the same bag)', INFO.dragDrop.fiber === 0 && INFO.dragDrop.bags === b1 + 1 && INFO.dragDrop.bagFiber === 10, INFO.dragDrop);
  key('Escape'); step(3);
  const bb = W.bags[W.bags.length - 1];
  G.debug.tp(bb.x + 1.0, bb.z); face(bb.x, bb.z, 0.6); key('KeyE'); step(4);
  ok('E takes the stone + fiber bag back', G.inv.count('stone') === 10 && G.inv.count('fiber') === 10 && W.bags.indexOf(bb) < 0, { stone: G.inv.count('stone'), fiber: G.inv.count('fiber') });
});

// ── 2. bag view moves whole stacks; bag in a save; „Zerfällt in 1 Tag“; gone after 3 days ──
await sec('bag-save-decay', async () => {
  toField(4, 0); face(field.x + 4, field.z + 10, 0.3);
  const bag = G.debug.bag([['wood', 25], { id: 'steel_helm', count: 1, up: 4 }, ['copper_ore', 7]]);
  ok('setup bag (25 wood, Stahlhelm +4, 7 copper ore)', !!bag && bag.inv.count('wood') === 25, bag && bag.inv.serialize().filter(Boolean));
  G.debug.tp(bag.x + 1.0, bag.z); face(bag.x, bag.z, 0.6); shiftE();
  ok('Shift+E opens it', UI.modal === 'bag' && UI.bag === bag, UI.modal);
  const w0 = G.inv.count('wood');
  sClick(oSlot(slotOf(bag.inv, (s) => s.id === 'wood')), true);
  ok('bag view: Shift+click on 25 wood moves the whole stack', G.inv.count('wood') === w0 + 25 && bag.inv.count('wood') === 0, { wood: [w0, G.inv.count('wood')] });
  sClick(oSlot(slotOf(bag.inv, (s) => s.id === 'steel_helm')), false);
  const h = G.inv.slots[findInst(G.inv, 'steel_helm', 4, null)];
  ok('bag view: plain click on the helm moves it, +4 kept', !!h && bag.inv.count('steel_helm') === 0, instOf(h));
  // sort button in the bag (other pane)
  bag.inv.slots[9] = bag.inv.slots[slotOf(bag.inv, (s) => s.id === 'copper_ore')]; bag.inv.slots[slotOf(bag.inv, (s) => s.id === 'copper_ore')] = null; touch(bag.inv);
  rclick('#ui-modal [data-act="sort-other"]');
  ok('„Sortieren“ in the bag view compacts it to slot 0', bag.inv.slots[0] && bag.inv.slots[0].id === 'copper_ore' && bag.inv.slots[0].count === 7, bag.inv.serialize().slice(0, 10));
  key('Escape'); step(3);
  // save with a bag holding an instance; then take it; load restores
  G.debug.giveInst('steel_boots', { up: 2 }, 1);
  const bi = findInst(G.inv, 'steel_boots', 2, null);
  await openInv(); shiftRight(pSlot(bi)); key('Escape'); step(3);
  const sb = W.bags.find((b) => b.inv.slots.some((s) => s && s.id === 'steel_boots'));
  ok('boots +2 dropped into a bag', !!sb && sb.inv.slots.some((s) => s && s.id === 'steel_boots' && s.up === 2), sb && sb.inv.serialize().filter(Boolean));
  const nb0 = W.bags.length, day0 = W.day;
  G.save.save(); step(2);
  const sv = typeof G.save._mem === 'string' ? JSON.parse(G.save._mem) : null;          // the JSON the save just wrote
  const wsec = sv && sv.world;
  INFO.savedBags = wsec && wsec.bags && wsec.bags.map((b) => ({ day: b.day, inv: b.inv.filter(Boolean) }));
  ok('save: world.bags lists the bags with { x, y, z, day, inv } and the instance { up: 2 }', !!wsec && Array.isArray(wsec.bags) && wsec.bags.length === nb0 && wsec.bags.some((b) => b.inv.some((s) => s && s.id === 'steel_boots' && s.up === 2)), INFO.savedBags);
  G.debug.tp(sb.x + 1.0, sb.z); face(sb.x, sb.z, 0.6); key('KeyE'); step(4);
  const afterPick = W.bags.length;
  G.save.load(); step(4);
  const lb = W.bags.find((b) => b.inv.slots.some((s) => s && s.id === 'steel_boots'));
  INFO.load = { before: nb0, picked: afterPick, after: W.bags.length, inst: lb && instOf(lb.inv.slots.find((s) => s && s.id === 'steel_boots')), day: lb && lb.day, model: !!(lb && lb.model && lb.model.group.visible), invBoots: G.inv.count('steel_boots') };
  ok('load restores the bags (count, boots +2, day, model) and the inventory without the picked-up boots', INFO.load.after === nb0 && afterPick === nb0 - 1 && INFO.load.inst && INFO.load.inst.up === 2 && INFO.load.day === day0 && INFO.load.invBoots === 0, INFO.load);
  // decay: day + 2 → „Zerfällt in 1 Tag“, still there; day + 3 → gone (silently)
  const live = W.bags.slice();
  W.day = day0 + 2; adv(1);
  G.debug.tp(lb.x + 1.0, lb.z); face(lb.x, lb.z, 0.6); shiftE();
  const head = (q1('#ui-modal') || {}).textContent || '';
  ok('2 days later: bags still there, modal sub „Zerfällt in 1 Tag“', W.bags.length === live.length && /Zerfällt in 1 Tag(?!e)/.test(head), { n: W.bags.length, sub: (head.match(/Zerfällt in \d+ Tag(en)?/) || [''])[0] });
  key('Escape'); step(3);
  const n0 = NOTES.length;
  W.day = day0 + 3; adv(1.5);
  INFO.decay = { left: W.bags.length, notes: notesSince(n0).filter((t) => /Beutel/.test(t)), models: live.filter((b) => b.model).length };
  ok('3 days later every bag is gone (no notify, models back to the pool)', W.bags.length === 0 && INFO.decay.notes.length === 0 && INFO.decay.models === 0, INFO.decay);
});

// ── 3. full inventory + kill loot → bag at the player ──
await sec('overflow', async () => {
  toField(-6, 0); parkPets();
  const saved = G.inv.serialize();
  for (let i = 0; i < G.inv.slots.length; i++) G.inv.slots[i] = { id: 'spear', count: 1 };
  touch(G.inv); key('Digit1');
  const b0 = W.bags.length, n0 = NOTES.length;
  const boar = CR.spawn('boar', P.pos.x + 2.5, P.pos.z, { level: 1 }); step(1);
  INFO.boarHp = boar && boar.hp;
  const swings = boar ? meleeKill(boar, 20) : -1;
  step(6);
  const near = bagNear(P.pos.x, P.pos.z, 3);
  INFO.overflow = { swings, dead: boar && (boar.alive === false || boar.state === 'dead'), bags: [b0, W.bags.length], near: near.map((b) => b.inv.serialize().filter(Boolean)), notes: notesSince(n0).filter((t) => /voll|Beutel/.test(t)) };
  ok('boar killed by real LMB swings with a full inventory', INFO.overflow.dead, INFO.overflow);
  ok('kill loot that does not fit → loot bag within 3 m of the player holding boar loot', near.length >= 1 && near.some((b) => b.inv.slots.some((s) => s && s.id !== 'spear')), INFO.overflow);
  ok('hint „Inventar voll – der Rest liegt im Beutebeutel zu deinen Füßen.“ (or the creature overflow text)', INFO.overflow.notes.some((t) => /Beutebeutel/.test(t)), INFO.overflow.notes);
  await shot('g15-overflow-bag');
  G.inv.deserialize(saved); touch(G.inv);
});

// ── 4. HUD weight: format, warn ≥ 80 %, over > 100 % ──
await sec('weight-hud', async () => {
  toField();
  const saved = G.inv.serialize();
  G.inv.clear(); G.debug.give('stone', 137); touch(G.inv); step(12);
  const cap = P.attr.carry, el = q1('#hud-weight'), tx = q1('#hud-weight-text');
  const want = '68,5 / ' + Math.round(cap) + ' kg';
  INFO.whud = { cap, w: P.weight, text: tx && tx.textContent, cls: el && el.className, vis: vis(el) };
  ok('HUD weight visible, 137 stone → „68,5 / ' + Math.round(cap) + ' kg“, no warn/over', INFO.whud.vis && INFO.whud.text === want && !el.classList.contains('warn') && !el.classList.contains('over'), INFO.whud);
  const setW = (kg) => { G.inv.clear(); G.debug.give('stone', Math.round(kg * 2)); touch(G.inv); step(12); return { w: P.weight, r: r3(P.weight / P.attr.carry), text: tx.textContent, warn: el.classList.contains('warn'), over: el.classList.contains('over'), fill: (q1('#hud-weight-fill') || {}).style ? q1('#hud-weight-fill').style.transform : '' }; };
  const a = setW(Math.floor(cap * 0.8 * 2 - 1) / 2), b = setW(cap * 0.8), c = setW(cap), d = setW(cap + 0.5);
  INFO.wsteps = { a, b, c, d };
  ok('< 80 % → plain; = 80 % → warn; = 100 % → warn (not over); > 100 % → over', !a.warn && !a.over && b.warn && !b.over && c.warn && !c.over && d.over && !d.warn, INFO.wsteps);
  ok('fill bar scaleX = ratio (0.8) and capped at 1 when over', /scaleX\(0\.8\)/.test(b.fill) && /scaleX\(1\)/.test(d.fill), [b.fill, d.fill]);
  const txC = getComputedStyle(tx).color, elC = getComputedStyle(el).color;
  INFO.wcol = { over: [txC, elC] };
  await shot('g15-hud-weight-over');
  setW(cap * 0.85);
  INFO.wcol.warn = [getComputedStyle(tx).color, getComputedStyle(el).color];
  await shot('g15-hud-weight-warn');
  ok('warn is yellow #e8c547 and over red #ff5a4a somewhere on the widget', [...INFO.wcol.warn].some((c2) => c2 === 'rgb(232, 197, 71)') && [...INFO.wcol.over].some((c2) => c2 === 'rgb(255, 90, 74)'), INFO.wcol);
  G.inv.deserialize(saved); touch(G.inv); step(12);
  ok('back to a light bag → classes cleared', !el.classList.contains('warn') && !el.classList.contains('over'), el.className);
});

// ── 5. wheel hotbar, Ctrl / Meta zoom, build mode keeps its wheel ──
await sec('wheel', async () => {
  toField();
  const rest = () => step(8);                              // > PLY_WHEEL_CD_STREAM between single notches
  key('Digit1'); rest();
  const snd0 = SND.filter((s) => s === 'tick').length;
  wheel(100); rest(); const a = P.hotbarIndex;
  key('Digit8'); rest(); wheel(100); rest(); const b = P.hotbarIndex;
  wheel(-100); rest(); const c = P.hotbarIndex;
  wheel(-100); rest(); const c2 = P.hotbarIndex;
  ok('wheel: 0→1, wrap 7→0, 0→7 backwards, 7→6', a === 1 && b === 0 && c === 7 && c2 === 6, [a, b, c, c2]);
  ok('a tick sound per wheel step (4)', SND.filter((s) => s === 'tick').length - snd0 === 4, SND.filter((s) => s === 'tick').length - snd0);
  key('Digit1'); step(12);
  let changes = 0, last = P.hotbarIndex;
  for (let i = 0; i < 30; i++) { wheel(100); if (P.hotbarIndex !== last) { changes++; last = P.hotbarIndex; } }
  ok('a 30-event swipe (one per frame) moves 1…6 slots, not 30', changes >= 1 && changes <= 6, changes);
  step(12);
  const z0 = P.zoom; key('Digit1'); step(8);
  wheel(100); rest(); wheel(-100); rest();
  const z1 = P.zoom;
  wheel(-100, { ctrl: true }); rest(); const z2 = P.zoom;
  wheel(100, { meta: true }); rest(); wheel(100, { meta: true }); rest(); const z3 = P.zoom;
  const h0 = P.hotbarIndex;
  INFO.zoom = { z0, z1, z2, z3, h0 };
  ok('plain wheel leaves P.zoom; Ctrl+wheel up −0.1; Meta+wheel ×2 +0.2; zoom keys do not move the hotbar', z1 === z0 && Math.abs(z2 - Math.max(0.6, z0 - 0.1)) < 1e-6 && Math.abs(z3 - Math.min(1.8, z2 + 0.2)) < 1e-6 && h0 === 0, INFO.zoom);
  // build mode: the wheel cycles pieces, not the hotbar
  key('KeyB'); step(3);
  const act = B.active, sel0 = B.selected, hb0 = P.hotbarIndex;
  wheel(100); rest();
  const sel1 = B.selected, hb1 = P.hotbarIndex;
  wheel(-100); rest();
  INFO.build = { act, sel: [sel0, sel1, B.selected], hb: [hb0, hb1, P.hotbarIndex] };
  ok('build mode: wheel cycles the piece (and back), hotbar unchanged', act && sel1 !== sel0 && B.selected === sel0 && hb1 === hb0 && P.hotbarIndex === hb0, INFO.build);
  const zb = P.zoom; wheel(-100, { ctrl: true }); rest();
  ok('build mode: Ctrl+wheel does not zoom', P.zoom === zb, [zb, P.zoom]);
  key('KeyB'); step(3);
  ok('build mode left', !B.active, B.active);
});

// ── 6. sort by type / rarity; Shift+click in the inventory ──
await sec('sort-shift', async () => {
  toField();
  resetInv(STD);
  // backpack: mixed, split stone stacks, instances
  const put = (i, s) => { G.inv.slots[i] = s; };
  put(9, { id: 'stone', count: 2 }); put(12, { id: 'wood', count: 7 }); put(14, { id: 'steel_boots', count: 1, up: 2 }); put(17, { id: 'stone', count: 1 });
  put(19, { id: 'rune_helm', count: 1 }); put(21, { id: 'helm_jarl', count: 1 }); put(23, { id: 'gem_ruby', count: 2 }); put(25, { id: 'iron_sword', count: 1, up: 1, gem: 'gem_emerald' });
  put(27, { id: 'iron_sword', count: 1, up: 4 }); put(29, { id: 'horse_armor', count: 1 });
  touch(G.inv);
  const hot0 = JSON.stringify(G.inv.serialize().slice(0, 8));
  ok('Tab → inventory', await openInv(), UI.modal);
  rclick('#view-inventory [data-act="sort-rarity"]');
  const RR = { helm_jarl: 3, rune_helm: 2, steel_boots: 1, gem_ruby: 1, horse_armor: 1 };
  const bagR = G.inv.slots.slice(8).filter(Boolean);
  const rk = bagR.map((s) => RR[s.id] || 0);
  INFO.sortR = bagR.map((s) => s.id + (s.up ? '+' + s.up : ''));
  const domCls = pSlot(8) ? pSlot(8).className : '';
  ok('sort by rarity: legendary Jarlshelm first, then Runenhelm, rarity never rises, slot 8 has r-legendary', bagR[0].id === 'helm_jarl' && bagR[1].id === 'rune_helm' && rk.every((v, i) => i === 0 || v <= rk[i - 1]) && /r-legendary/.test(domCls), { order: INFO.sortR, domCls });
  ok('sort by rarity: hotbar untouched, stone merged to one stack of 3, instances kept (boots +2, swords +4 / +1 emerald)', JSON.stringify(G.inv.serialize().slice(0, 8)) === hot0 && G.inv.slots.filter((s) => s && s.id === 'stone').length === 1 && G.inv.count('stone') === 3 && findInst(G.inv, 'steel_boots', 2) >= 8 && findInst(G.inv, 'iron_sword', 4) >= 8 && findInst(G.inv, 'iron_sword', 1, 'gem_emerald') >= 8, INFO.sortR);
  await shotUI('sorted-rarity');
  rclick('#view-inventory [data-act="sort"]');
  const bagT = G.inv.slots.slice(8).filter(Boolean);
  INFO.sortT = bagT.map((s) => s.id + (s.up ? '+' + s.up : ''));
  const swI4 = findInst(G.inv, 'iron_sword', 4), swI1 = findInst(G.inv, 'iron_sword', 1, 'gem_emerald');
  ok('sort by type: same ids adjacent, higher up first (sword +4 before +1), instances kept, hotbar untouched', swI4 >= 8 && swI1 === swI4 + 1 && findInst(G.inv, 'steel_boots', 2) >= 8 && JSON.stringify(G.inv.serialize().slice(0, 8)) === hot0 && bagT.length === 9, INFO.sortT);
  // Shift+click: gear equips (instance → equipMeta), worn piece unequips
  const bi = findInst(G.inv, 'steel_boots', 2);
  sClick(pSlot(bi), true);
  INFO.eq = { feet: P.equip.feet, meta: P.equipMeta.feet && Object.assign({}, P.equipMeta.feet), at: G.inv.slots[bi] };
  ok('Shift+click on Stahlstiefel +2 equips them (equipMeta.feet.up = 2)', P.equip.feet === 'steel_boots' && P.equipMeta.feet.up === 2 && !G.inv.slots[bi], INFO.eq);
  sClick(eSlot('feet'), true);
  const back = findInst(G.inv, 'steel_boots', 2);
  ok('Shift+click on the worn boots unequips them, +2 back in the inventory', !P.equip.feet && back >= 0 && (P.equipMeta.feet.up | 0) === 0, { feet: P.equip.feet, back });
  // plain click on gear equips as well; a +3 helm replaces the worn helm in the same slot
  G.inv.slots[back] = null; touch(G.inv);
  G.debug.giveInst('steel_helm', { up: 3 }, 1); step(2);
  const hI = findInst(G.inv, 'steel_helm', 3);
  sClick(pSlot(hI), false);
  ok('plain click on Stahlhelm +3 equips it', P.equip.head === 'steel_helm' && P.equipMeta.head.up === 3, { head: P.equip.head, meta: P.equipMeta.head });
  const rI = G.inv.firstIndexOf('rune_helm');
  sClick(pSlot(rI), true);
  ok('Shift+click Runenhelm swaps: Stahlhelm +3 lands in the same slot', P.equip.head === 'rune_helm' && G.inv.slots[rI] && G.inv.slots[rI].id === 'steel_helm' && G.inv.slots[rI].up === 3, instOf(G.inv.slots[rI]));
  // barding → hint; berries hotbar ⇄ backpack
  const n0 = NOTES.length;
  sClick(pSlot(G.inv.firstIndexOf('horse_armor')), true);
  ok('Shift+click on horse armour → „Panzerungen legst du im Reittier-Menü an.“', notesSince(n0).some((t) => /Panzerungen legst du im Reittier-Menü an\./.test(t)) && G.inv.count('horse_armor') === 1, notesSince(n0));
  const be0 = G.inv.firstIndexOf('berries');
  sClick(pSlot(be0), true);
  const be1 = G.inv.firstIndexOf('berries');
  sClick(pSlot(be1), true);
  const be2 = G.inv.firstIndexOf('berries');
  INFO.berries = [be0, be1, be2, G.inv.count('berries')];
  ok('Shift+click berries hotbar → backpack → hotbar (12 kept)', be0 < 8 && be1 >= 8 && be2 < 8 && G.inv.count('berries') === 12, INFO.berries);
  // plain right-click still splits a plain stack (s8 rule) and does not open the drop dialog
  const wI = G.inv.firstIndexOf('wood'), wds = () => G.inv.slots.map((s, i) => s && s.id === 'wood' ? i + ':' + s.count : null).filter(Boolean);
  const wBefore = wds(), wN = G.inv.slots[wI].count;
  slotMouse(pSlot(wI), 2);
  INFO.split = { before: wBefore, after: wds(), wI };
  ok('plain right-click splits the first wood stack in half, no drop dialog', G.inv.slots[wI].count === wN - Math.floor(wN / 2) && INFO.split.after.length === INFO.split.before.length + 1 && G.inv.count('wood') === 37 && !vis('#ui-drop'), INFO.split);
  // in-inventory moves: Inventory.move and the UI drag (_move) keep instances
  const s4 = findInst(G.inv, 'iron_sword', 4);
  const free = G.inv.slots.findIndex((s, i) => i >= 8 && !s);
  drag(pSlot(s4), pSlot(free));
  ok('drag (UI _move) sword +4 into an empty slot: instance kept', G.inv.slots[free] && G.inv.slots[free].up === 4 && !G.inv.slots[s4], instOf(G.inv.slots[free]));
  const s1 = findInst(G.inv, 'iron_sword', 1, 'gem_emerald');
  drag(pSlot(s1), pSlot(free));
  ok('drag sword +1 (emerald) onto sword +4: swapped, never merged', G.inv.slots[free] && G.inv.slots[free].up === 1 && G.inv.slots[free].gem === 'gem_emerald' && G.inv.slots[s1] && G.inv.slots[s1].up === 4, [instOf(G.inv.slots[free]), instOf(G.inv.slots[s1])]);
  G.inv.move(free, 3); step(2);
  ok('Inventory.move to the hotbar keeps the instance (+1 emerald in slot 3)', G.inv.slots[3] && G.inv.slots[3].up === 1 && G.inv.slots[3].gem === 'gem_emerald', instOf(G.inv.slots[3]));
  await shotUI('inventory-shift');
});

// ── 7. chest and saddlebag views: whole stacks, instance data across; save round trip of every container ──
await sec('chest-saddle-save', async () => {
  toField(0, 0);
  for (const [id, n] of [['wood', 60], ['fiber', 20], ['stone', 30]]) G.debug.give(id, n);
  P.attr.carry = Math.max(P.attr.carry, 5000);
  G.debug.tp(field.x - 6, field.z + 4); step(2);
  const CH = place('chest', field.x - 7.5, field.z + 1);
  ok('chest placed through build mode', !!CH && !!CH.inv, INFO.placeFail_chest);
  if (!CH) return;
  G.debug.tp(CH.pos.x + 1.6, CH.pos.z); face(CH.pos.x, CH.pos.z, 0.5); step(3);
  key('KeyE'); step(6); await frames(2);
  ok('E opens the chest', UI.modal === 'chest', { modal: UI.modal, label: label() });
  const st0 = G.inv.count('stone');
  sClick(pSlot(G.inv.firstIndexOf('stone')), true);
  ok('chest view: Shift+click moves the whole stone stack (30 → chest)', CH.inv.count('stone') === Math.min(st0, 100) && G.inv.count('stone') === st0 - Math.min(st0, 100), { chest: CH.inv.count('stone'), inv: G.inv.count('stone') });
  const s4 = findInst(G.inv, 'iron_sword', 4);
  drag(pSlot(s4), oSlot(5));
  ok('chest view: drag sword +4 into chest slot 5 → instance kept', CH.inv.slots[5] && CH.inv.slots[5].id === 'iron_sword' && CH.inv.slots[5].up === 4, instOf(CH.inv.slots[5]));
  sClick(pSlot(G.inv.firstIndexOf('steel_helm')), true);
  ok('chest view: Shift+click Stahlhelm +3 → chest with +3', findInst(CH.inv, 'steel_helm', 3) >= 0, CH.inv.serialize().filter(Boolean));
  rclick('#ui-modal [data-act="sort-other"]');
  ok('chest „Sortieren“ keeps both instances', findInst(CH.inv, 'steel_helm', 3) >= 0 && findInst(CH.inv, 'iron_sword', 4) >= 0 && !CH.inv.slots[5 + 4], CH.inv.serialize().filter(Boolean));
  sClick(oSlot(findInst(CH.inv, 'steel_helm', 3)), true);
  ok('chest view: Shift+click in the chest moves the helm +3 back', findInst(G.inv, 'steel_helm', 3) >= 0 && CH.inv.count('steel_helm') === 0, null);
  await shotUI('chest');
  key('Escape'); step(3);
  // saddlebag via N
  const horse = G.debug.tame('horse', 3, 2); adv(0.6);
  ok('tamed horse beside the player', !!horse && horse.tamed && !!horse.inv, horse && horse.inv && horse.inv.size);
  key('KeyN'); step(6); await frames(2);
  ok('N opens the saddlebag (tame view of the horse)', UI.modal === 'tame' && UI.creature === horse, { modal: UI.modal, c: UI.creature && UI.creature.species });
  const wd0 = G.inv.count('wood');
  sClick(pSlot(G.inv.firstIndexOf('wood')), true);
  const moved = wd0 - G.inv.count('wood');
  ok('saddlebag: Shift+click moves a whole wood stack', moved > 0 && horse.inv.count('wood') === moved, { moved, pack: horse.inv.count('wood') });
  const hI = findInst(G.inv, 'steel_helm', 3);
  drag(pSlot(hI), oSlot(6));
  ok('saddlebag: drag Stahlhelm +3 into pack slot 6 → +3 kept', horse.inv.slots[6] && horse.inv.slots[6].up === 3, instOf(horse.inv.slots[6]));
  rclick('#ui-modal [data-act="sort-other"]');
  ok('saddlebag „Sortieren“ keeps the +3 helm', findInst(horse.inv, 'steel_helm', 3) >= 0, horse.inv.serialize().filter(Boolean));
  step(6); await frames(2);
  { const lab = vq('#ui-modal [data-part="label"]'), txt = lab ? lab.textContent : '', pw = horse.inv.weight();
    const dec = (n) => n.toFixed(1).replace(/\.0$/, '').replace('.', ',');
    INFO.packTitle = { txt, packKg: r2(pw), want: dec(pw) + ' / ' };
    ok('saddlebag title „Satteltaschen · 16 Plätze · <Gewicht> / <Kap.> kg“ shows the current pack weight after the moves', /^Satteltaschen · 16 Plätze · /.test(txt) && txt.indexOf(' · ' + dec(pw) + ' / ') >= 0, INFO.packTitle); }
  await shotUI('saddlebag');
  key('Escape'); step(3);
  // bag with an instance next to everything; save → mutate → load
  face(field.x + 20, field.z, 0.3);
  const bag = G.debug.bag([{ id: 'iron_sword', count: 1, up: 2, gem: 'gem_sapphire' }]);
  ok('bag with sword +2 (sapphire)', !!bag, null);
  const snap = () => ({
    inv: [findInst(G.inv, 'iron_sword', 1, 'gem_emerald') >= 0, G.inv.count('helm_jarl')],
    head: [P.equip.head, P.equipMeta.head && P.equipMeta.head.up | 0],
    chest: CH.inv.serialize().filter(Boolean).map((s) => s.id + ':' + s.count + ':' + (s.up | 0)).sort().join(),
    pack: (CR.tamedList().find((c) => c.species === 'horse') || { inv: { serialize: () => [] } }).inv.serialize().filter(Boolean).map((s) => s.id + ':' + s.count + ':' + (s.up | 0)).sort().join(),
    bag: W.bags.map((b) => b.inv.serialize().filter(Boolean).map((s) => s.id + ':' + (s.up | 0) + ':' + (s.gem || '')).join()).sort().join('|')
  });
  const s0 = snap();
  G.save.save(); step(2);
  G.inv.clear(); CH.inv.clear(); horse.inv.clear(); if (bag) W.pickUpBag(bag); step(3);
  G.save.load(); step(6);
  const CH2 = B.pieces.find((p) => p.inv && Math.hypot(p.pos.x - CH.pos.x, p.pos.z - CH.pos.z) < 0.1) || CH;
  const s1 = Object.assign(snap(), { chest: CH2.inv.serialize().filter(Boolean).map((s) => s.id + ':' + s.count + ':' + (s.up | 0)).sort().join() });
  INFO.saveAll = { s0, s1 };
  ok('save → load keeps instances in inventory, equipment, chest, saddlebag and bag', JSON.stringify(s0) === JSON.stringify(s1) && /iron_sword:1:4/.test(s1.chest) && /steel_helm:1:3/.test(s1.pack) && /iron_sword:2:gem_sapphire/.test(s1.bag), INFO.saveAll);
});

// ── 8. 48-bag cap ──
await sec('bag-cap', async () => {
  toField(0, 30);
  const n0 = NOTES.length;
  for (let i = W.bags.length; i < 48; i++) W.dropBag(P.pos.x + (i % 8) * 3, P.pos.y, P.pos.z + Math.floor(i / 8) * 3, [{ id: 'stone', count: 1 }]);
  const first = W.bags[0], full = W.bags.length;
  W.dropBag(P.pos.x - 6, P.pos.y, P.pos.z - 6, [{ id: 'wood', count: 1 }]); step(2);
  INFO.cap = { full, after: W.bags.length, firstGone: W.bags.indexOf(first) < 0, notes: notesSince(n0) };
  ok('48 bags max: the 49th removes the oldest + „Ein alter Beutebeutel ist zerfallen.“', full === 48 && W.bags.length === 48 && INFO.cap.firstGone && INFO.cap.notes.includes('warn:Ein alter Beutebeutel ist zerfallen.'), INFO.cap);
  P.camPitch = 0.6; P.camYaw = Math.PI; step(3);
  await shot('g15-many-bags');
});

// ── 9. look: bag with a legendary piece at night (glow sprite in the rarity colour) ──
await sec('bag-night', async () => {
  toField(-10, -10); G.debug.setTime(0.95); adv(0.5);
  face(field.x - 10, field.z - 20, 0.25);
  const bag = G.debug.bag([{ id: 'helm_jarl', count: 1 }]); step(4);
  INFO.nightBag = bag && { glow: bag._glow, vis: !!(bag.model && bag.model.group.visible) };
  ok('night bag with Jarlshelm: model visible, glow = legendary colour', !!bag && INFO.nightBag.vis && String(bag._glow).toLowerCase().indexOf('ff9d2e') >= 0, INFO.nightBag);
  if (bag) { G.debug.tp(bag.x + 1.6, bag.z + 0.8); face(bag.x, bag.z, 0.35); P.camYaw += 0.9; step(3); }
  await shot('g15-bag-night-legendary');
  G.debug.setTime(0.35); adv(0.5);
});

// ── 10. final fix: Ctrl tap rolls / Ctrl + wheel zooms without a roll; Shift+wheel; notch flick; trackpad stream; pinch; Alt ──
await sec('ff-input', async () => {
  toField(0, -24); resetInv(STD); key('Digit1'); step(10);
  const IN = G.input;
  // Ctrl tap → roll on the release
  P._rollCd = 0; keep(); step(2);
  keyDown('ControlLeft'); step(2); keyUp('ControlLeft'); step(1);
  const tapRoll = P.rolling; adv(1.3); keep();
  // Ctrl held + Ctrl-wheel → zoom only
  P._rollCd = 0; step(2);
  const z0 = P.zoom, st0 = P.stamina, p0 = { x: P.pos.x, z: P.pos.z }, nRoll0 = SND.filter((s) => s === 'roll').length;
  keyDown('ControlLeft'); step(2);
  wheel(-100, { ctrl: true }); step(2);
  keyUp('ControlLeft'); let rolled = false; for (let i = 0; i < 20; i++) { step(1); rolled = rolled || P.rolling; }
  INFO.ctrlZoom = { tapRoll, rolled, z: [r3(z0), r3(P.zoom)], stam: [r2(st0), r2(P.stamina)], moved: r2(Math.hypot(P.pos.x - p0.x, P.pos.z - p0.z)), rollSnd: SND.filter((s) => s === 'roll').length - nRoll0 };
  ok('Ctrl tap rolls (on its release); Ctrl held + Ctrl-wheel only zooms (−0.1): no roll, no stamina, no movement, no roll sound', tapRoll && !rolled && Math.abs(P.zoom - Math.max(0.6, z0 - 0.1)) < 1e-6 && Math.abs(P.stamina - st0) < 0.5 && INFO.ctrlZoom.moved < 0.2 && INFO.ctrlZoom.rollSnd === 0, INFO.ctrlZoom);
  // a long Ctrl hold (no tap) does not roll either
  keep(); P._rollCd = 0; keyDown('ControlLeft'); step(20); keyUp('ControlLeft'); rolled = false; for (let i = 0; i < 10; i++) { step(1); rolled = rolled || P.rolling; }
  ok('Ctrl held for 0.67 s and released: no roll', !rolled, rolled);
  wheel(100, { ctrl: true }); step(2); P.zoom = z0;
  // Shift+wheel arrives as horizontal scroll
  const wheelX = (dx) => { canvas().dispatchEvent(new WheelEvent('wheel', { deltaX: dx, deltaY: 0, deltaMode: 0, shiftKey: true, bubbles: true, cancelable: true, clientX: 640, clientY: 360 })); step(1); };
  key('Digit1'); step(10);
  keyDown('ShiftLeft'); step(1); wheelX(100); step(8); keyUp('ShiftLeft'); step(2);
  const hx = P.hotbarIndex;
  ok('Shift+wheel (deltaX, while sprinting) steps the hotbar 0 → 1', hx === 1, hx);
  // brisk flick: 3 notches on 3 consecutive frames → 3 steps
  key('Digit1'); step(10);
  wheel(100); wheel(100); wheel(100); step(10);
  const hf = P.hotbarIndex;
  ok('3 notches on 3 consecutive frames → 3 hotbar steps (0 → 3)', hf === 3, hf);
  // trackpad momentum: 60 tiny pixel events (deltaY 1, one per frame) → one or two steps, never a wrap
  key('Digit1'); step(10);
  let chg = 0, last = P.hotbarIndex;
  for (let i = 0; i < 60; i++) { wheel(1); if (P.hotbarIndex !== last) { chg++; last = P.hotbarIndex; } }
  step(10);
  ok('a 60-event trackpad stream of 1 px deltas moves 1–2 slots', chg >= 1 && chg <= 2, chg);
  // final fix: core keeps the raw sign sum in `wheel` (build mode throttles that itself, s5 / r15) and the normalised steps
  // in `wheelStep` (hotbar): 10 small reversed pixel events in one frame = wheel −10, wheelStep −1
  {
    const I = G.input;
    for (let i = 0; i < 10; i++) canvas().dispatchEvent(new WheelEvent('wheel', { deltaY: -4, deltaMode: 0, bubbles: true, cancelable: true, clientX: 640, clientY: 360 }));
    INFO.wheelRaw = { wheel: I.wheel, wheelStep: I.wheelStep };
    step(10);
    ok('raw wheel counts every event (−10), wheelStep normalises the pixel stream (−1)', INFO.wheelRaw.wheel === -10 && INFO.wheelRaw.wheelStep === -1, INFO.wheelRaw);
  }
  // pinch (ctrl, small pixel deltas) scales with the delta: 20 × −2 px ≈ −0.1
  P.zoom = 1; step(2);
  for (let i = 0; i < 20; i++) wheel(-2, { ctrl: true });
  step(2);
  const zp = P.zoom;
  ok('pinch: 20 ctrl events of −2 px zoom in by ≈ 0.1 (not to the 0.6 floor)', zp < 0.96 && zp > 0.85, r3(zp));
  P.zoom = z0; step(2);
  // Ctrl-wheel over a HUD widget (free cursor) never zooms the page; over an open panel neither, and the camera stays
  key('Digit1'); step(4);
  const hw = q1('#hud-weight');
  const ctrlOn = (el) => { const ev = new WheelEvent('wheel', { deltaY: -100, deltaMode: 0, ctrlKey: true, bubbles: true, cancelable: true, clientX: 20, clientY: 20 }); el.dispatchEvent(ev); step(2); return ev.defaultPrevented; };
  const zh0 = P.zoom, pvHud = hw ? ctrlOn(hw) : false, zh1 = P.zoom;
  await openInv();
  const pane = q1('#view-inventory .slot') || q1('#view-inventory');
  const pvPanel = pane ? ctrlOn(pane) : false, zh2 = P.zoom;
  closeAll();
  INFO.ctrlHud = { pvHud, pvPanel, z: [r3(zh0), r3(zh1), r3(zh2)] };
  ok('Ctrl-wheel over #hud-weight: default prevented (no page zoom) and the camera zooms; over the open inventory: prevented, camera unchanged', pvHud && pvPanel && Math.abs(zh1 - Math.max(0.6, zh0 - 0.1)) < 1e-6 && zh2 === zh1, INFO.ctrlHud);
  P.zoom = z0;
  // Alt (free cursor) + window blur → pause menu
  keyDown('AltLeft'); step(2);
  const free = IN.cursorFree;
  window.dispatchEvent(new Event('blur')); step(2);
  INFO.altBlur = { free, pause: !!UI.pauseOpen, paused: S.paused, cursorFree: IN.cursorFree };
  ok('Alt held (free cursor) + focus loss → the pause menu opens (as a lock loss did in v1–v5)', free && UI.pauseOpen && S.paused && !IN.cursorFree, INFO.altBlur);
  keyUp('AltLeft'); step(1);
  if (UI.pauseOpen && typeof UI.closePause === 'function') UI.closePause();
  step(3);
  // LMB held before Alt is released by the free cursor
  hotbarSelect('stone_axe'); step(4); keep();
  mouseEv('mousedown', 0); step(3);
  const down0 = IN.down('Mouse0');
  keyDown('AltLeft'); step(2);
  const sw0 = SND.filter((s) => s === 'swing').length;
  for (let i = 0; i < 40; i++) step(1);
  const swings = SND.filter((s) => s === 'swing').length - sw0;
  INFO.altLmb = { down0, downFree: IN.down('Mouse0'), free: IN.cursorFree, swings };
  keyUp('AltLeft'); step(1); mouseEv('mouseup', 0); step(2);
  ok('LMB held, then Alt: the button is released (no swings under the free cursor)', down0 && INFO.altLmb.free && !INFO.altLmb.downFree && swings === 0, INFO.altLmb);
});

// ── 11. final fix: drop dialog refuses 0 / empty / negative; decimals round ──
await sec('ff-drop-amount', async () => {
  toField(6, -24); resetInv(STD); G.debug.give('stone', 10); step(3);
  face(P.pos.x, P.pos.z + 10, 0.3);
  await openInv();
  const b0 = W.bags.length;
  const tryN = (v) => { shiftRight(pSlot(G.inv.firstIndexOf('stone'))); const f = q1('#ui-drop-n'); f.value = v; f.dispatchEvent(new Event('input', { bubbles: true })); step(1); keyFocus('Enter'); const r = { v, open: vis('#ui-drop'), bad: f.classList.contains('bad'), stone: G.inv.count('stone') }; if (r.open) keyFocus('Escape'); return r; };
  const r0 = tryN('0'), rE = tryN(''), rN = tryN('-3');
  INFO.dropBad = [r0, rE, rN];
  ok('drop dialog: „0“, empty and „-3“ are refused (dialog stays open, red field, nothing dropped)', [r0, rE, rN].every((r) => r.open && r.bad && r.stone === 10) && W.bags.length === b0, INFO.dropBad);
  const rD = tryN('2.6');
  INFO.dropDec = rD;
  ok('„2.6“ rounds to 3 dropped', !rD.open && rD.stone === 7, rD);
  closeAll();
});

// ── 12. final fix: the bag cap evicts the oldest by day (a merge refreshes), never the bag open in the modal ──
await sec('ff-bag-evict', async () => {
  toField(0, 30);
  for (let i = W.bags.length; i < 48; i++) W.dropBag(P.pos.x + (i % 8) * 3, P.pos.y, P.pos.z + Math.floor(i / 8) * 3, [{ id: 'stone', count: 1 }]);
  for (const b of W.bags) b.day = W.day - 1;
  const fresh = W.bags[0];
  W.dropBag(fresh.x, fresh.y, fresh.z, [{ id: 'gem_ruby', count: 1 }]); step(2);
  const merged = fresh.inv.count('gem_ruby') === 1 && fresh.day === W.day;
  const victim1 = W.bags.filter((b) => b !== fresh).reduce((a, b) => (!a || b.day < a.day || (b.day === a.day && b.id < a.id) ? b : a), null);
  W.dropBag(P.pos.x - 8, P.pos.y, P.pos.z - 8, [{ id: 'wood', count: 1 }]); step(2);
  const r1 = { merged, freshKept: W.bags.indexOf(fresh) >= 0, victimGone: W.bags.indexOf(victim1) < 0, n: W.bags.length };
  ok('49th bag: the oldest by day goes — not the first-inserted bag that a merge just refreshed', merged && r1.freshKept && r1.victimGone && r1.n === 48, r1);
  // the oldest bag is open in the bag modal → the next oldest goes, the modal stays open
  const oldest = W.bags.reduce((a, b) => (!a || b.day < a.day || (b.day === a.day && b.id < a.id) ? b : a), null);
  G.debug.tp(oldest.x + 1, oldest.z); step(2);
  UI.openBag(oldest); step(3);
  const openOk = UI.modal === 'bag' && UI.bag === oldest;
  W.dropBag(P.pos.x - 10, P.pos.y, P.pos.z - 10, [{ id: 'wood', count: 1 }]); step(2);
  const r2b = { openOk, kept: W.bags.indexOf(oldest) >= 0, modal: UI.modal, same: UI.bag === oldest, n: W.bags.length };
  ok('the bag open in the bag modal is never evicted (modal stays open)', openOk && r2b.kept && r2b.modal === 'bag' && r2b.same && r2b.n === 48, r2b);
  closeAll();
  for (const b of W.bags.slice()) W._removeBag(b, true);
  G.events.emit('bagsChanged', null); step(2);
});

// ── 13. final fix: a drop facing a wall lands inside, in front of the wall ──
await sec('ff-drop-wall', async () => {
  const spot = flatSpot(['meadow'], { x: field.x + 40, z: field.z + 40 }, 0, 160, 10, 6);
  if (!spot) { ok('flat spot for the hut', false); return; }
  const cx = spot.x, cz = spot.z; let gmax = -1e9; for (let i = -2; i <= 2; i++) for (let k = -2; k <= 2; k++) gmax = Math.max(gmax, W.getHeight(cx + i, cz + k));
  const top = gmax + 0.25;
  B._addPiece('foundation', cx, top, cz, 0);
  const wall = B._addPiece('wall', cx, top, cz - 2, 0);
  G.events.emit('structuresChanged'); step(3); clearWild(100);
  resetInv(STD); G.debug.give('stone', 5); step(2);
  G.debug.tp(cx, cz - 1.45); step(3);
  P.camYaw = Math.PI; P.yaw = Math.PI; step(2);
  const r = P.dropItem(G.inv.firstIndexOf('stone'), 2); step(2);
  const bag = r && r.bag;
  INFO.dropWall = { ok: r && r.ok, wallZ: r2(wall ? wall.pos.z : NaN), bagZ: bag && r2(bag.z), bagY: bag && r2(bag.y), floor: r2(top), pz: r2(P.pos.z) };
  ok('drop facing a wall: the bag stays inside the hut (in front of the wall, on the floor)', !!bag && bag.z > cz - 1.85 && bag.z <= P.pos.z + 0.05 && bag.y > top - 0.15 && bag.y < top + 0.7, INFO.dropWall);
  if (bag) W._removeBag(bag);
  step(2);
});

ok('scene light count unchanged', lights() === L0, [L0, lights()]);
ok('no console errors / warnings', errs.length === 0, errs.slice(0, 8));
INFO.snd = Array.from(new Set(SND.filter((n) => /^(drop|pickup|tick|bag_open|error)$/.test(n))));
INFO.bagsChanged = EV.bagsChanged;
return done();
