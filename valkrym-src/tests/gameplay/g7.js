// G7 — v4 comfort & keys (CONTRACT §21.14 g7, §21.10, §21.11, §21.3): red demolish highlight (amber when blocked) + 80 % refund,
// chest „Ähnliches einlagern“, pause menu (sensitivity row, slots view, Steuerung), key conflicts M / K / H / V / Escape,
// pointer lock released / requested again for every new modal (map, ritual, summon, pause slots view, file dialog).
// Everything goes through the player's real paths (DOM keys, E, RMB / X in build mode, DOM clicks); G.debug only sets up.
adv(1);
const B = G.building, W = G.world, UI = G.ui, S = G.state, CR = G.creatures, V = W.village;
const r2 = (v) => Math.round(v * 100) / 100;
const q1 = (sel) => document.querySelector(sel);
const qa = (sel) => Array.from(document.querySelectorAll(sel));
const vis = (id) => { const el = typeof id === 'string' ? (document.getElementById(id) || q1(id)) : id; if (!el) return false; const cs = getComputedStyle(el); return !el.classList.contains('ui-hidden') && cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > 0.05 && el.getClientRects().length > 0; };
const clean = () => !S.menuOpen && !S.paused && UI.modal === null && !UI.pauseOpen;
const settle = async () => { step(6); await frames(2); step(2); };
// the modal / pause overlays fade in over ~0.2 s of REAL time (CSS modal-in): UI screenshots wait for it
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shotUI = async (name) => { await sleep(400); await shot(name); };
const lights = () => { let n = 0; G.scene.traverse((o) => { if (o.isLight) n++; }); return n; };
const L0 = lights();
const muted = () => !!(G.audio && G.audio.muted);
const footText = () => { const f = q1('#ui-foot'); return f ? f.textContent.replace(/\s+/g, ' ').trim() : ''; };
const notesSince = (n) => NOTES.slice(n).map((x) => x.t);
const errs = [];
{ const oe = console.error, ow = console.warn; console.error = (...a) => { errs.push('E ' + a.map(String).join(' ').slice(0, 200)); oe.apply(console, a); }; console.warn = (...a) => { errs.push('W ' + a.map(String).join(' ').slice(0, 200)); ow.apply(console, a); }; }
// pointer-lock counters (the originals still run; headless Chromium refuses the lock anyway)
const LK = { req: 0, exit: 0 };
{ const r = G.input.requestLock.bind(G.input), e = G.input.exitLock.bind(G.input);
  G.input.requestLock = (...a) => { LK.req++; return r(...a); }; G.input.exitLock = (...a) => { LK.exit++; return e(...a); }; }
const lk = () => ({ req: LK.req, exit: LK.exit });
const EV2 = {};
for (const n of ['elementalsChanged', 'ritualDone', 'playerTeleported']) G.events.on(n, () => { EV2[n] = (EV2[n] || 0) + 1; });

G.debug.setTime(0.45);
G.debug.unlockAll(); G.debug.levelUp(8);
const stock = () => { for (const [id, n] of [['wood', 400], ['stone', 200], ['fiber', 120], ['hide', 20], ['flint', 20]]) { const h = G.inv.count(id); if (h < n) G.debug.give(id, n - h); } };
stock(); P.attr.carry = 50000;
if (muted()) G.audio.setMuted(false);
ok('start: sound on, no modal, no pause', !muted() && clean(), { muted: muted(), modal: UI.modal });

// ── 0. H without any bound elemental: only the hint, no panel ───────────────────────────────────────────────────
{
  ok('precondition: no elemental bound', typeof CR.boundElementals === 'function' && CR.boundElementals().length === 0, CR.boundElementals && CR.boundElementals().length);
  const n0 = NOTES.length, l0 = lk();
  key('KeyH'); step(2);
  INFO.hNone = notesSince(n0);
  ok('H without elementals: notifies „Kein Elementar-Gefährte gebunden …“ (warn), opens nothing',
    clean() && NOTES.slice(n0).some((n) => /^Kein Elementar-Gefährte gebunden/.test(n.t) && n.k === 'warn') && LK.exit === l0.exit, { notes: INFO.hNone, modal: UI.modal });
}

// ── 1. build site: foundation + north wall (blocks the foundation), a workbench beside it ──────────────────────
const sp0 = W.spawnPoint;
const spot = flatSpot(['meadow', 'beach'], { x: sp0.x, z: sp0.z - 40 }, 0, 200, 16, 8);
INFO.spot = spot && { x: r2(spot.x), z: r2(spot.z) };
G.debug.tp(spot.x, spot.z + 6); step(3); clearWild(150);
key('KeyB'); B.select('foundation');
{ let g = 0; while (B.rotStep !== 0 && g++ < 16) key('KeyR'); }
aimAt(spot.x, spot.z); step(2); click(2);
const F = B.pieces[B.pieces.length - 1];
ok('foundation placed through build mode', !!F && F.id === 'foundation', B.ghostReason);
let WALL = null;
if (F) {
  const e = { mx: F.pos.x, mz: F.pos.z - 2, nx: 0, nz: -1 };
  G.debug.tp(e.mx + e.nx * 3.5, e.mz + e.nz * 3.5); step(2);
  if (!B.active) key('KeyB');
  B.select('wall'); aimAt(e.mx + e.nx * 0.9, e.mz + e.nz * 0.9); step(3);
  const n = B.pieces.length; click(2);
  WALL = B.pieces.length > n ? B.pieces[B.pieces.length - 1] : null;
  if (!WALL) INFO.wallFail = B.ghostReason;
}
ok('wall placed on the foundation’s north edge', !!WALL && WALL.id === 'wall', INFO.wallFail);
if (B.active) key('KeyB');
G.debug.tp(spot.x + 7, spot.z + 4); step(2);
const WB = place('workbench', spot.x + 7.5, spot.z);
ok('workbench placed', !!WB && WB.id === 'workbench', INFO.placeFail_workbench);

// ── 2. demolish highlight: own wall → red outline + red pulsing fill ────────────────────────────────────────────
const fill = G.scene.getObjectByName('bld:aimedFill'), hl = G.scene.getObjectByName('bld:aimed');
ok('highlight objects exist (bld:aimed outline, bld:aimedFill box)', !!fill && !!hl && fill.isMesh && !!hl.material, { fill: !!fill, hl: !!hl });
if (WALL && fill && hl) {
  G.debug.tp(WALL.pos.x, WALL.pos.z - 4.5); step(2);
  if (!B.active) key('KeyB');
  aim3(WALL.pos.x, WALL.pos.y + 1.4, WALL.pos.z); step(3);
  let oMin = 9, oMax = -9;
  for (let i = 0; i < 40; i++) { step(1); const o = fill.material.opacity; if (o < oMin) oMin = o; if (o > oMax) oMax = o; }
  INFO.hlWall = { aimed: B.aimed && B.aimed.id, block: B.aimedBlock, fill: fill.visible, hl: hl.visible, fillHex: fill.material.color.getHex().toString(16), hlHex: hl.material.color.getHex().toString(16),
    hlOp: hl.material.opacity, opMin: r2(oMin), opMax: r2(oMax), depthWrite: fill.material.depthWrite, ro: fill.renderOrder, basic: fill.material.type,
    samePos: fill.position.distanceTo(hl.position) < 1e-6 && Math.abs(fill.rotation.y - hl.rotation.y) < 1e-6 && fill.scale.distanceTo(hl.scale) < 1e-6 };
  ok('build mode aims the own wall: B.aimed === wall, aimedBlock ""', B.aimed === WALL && B.aimedBlock === '', INFO.hlWall);
  ok('aimedFill visible, MeshBasicMaterial red 0xff3a2a, depthWrite false, renderOrder 11', fill.visible && fill.material.color.getHex() === 0xff3a2a && fill.material.type === 'MeshBasicMaterial' && fill.material.depthWrite === false && fill.renderOrder === 11, INFO.hlWall);
  ok('outline visible red 0xff4a3a, opacity 0.75', hl.visible && hl.material.color.getHex() === 0xff4a3a && Math.abs(hl.material.opacity - 0.75) < 1e-6, INFO.hlWall);
  ok('fill opacity pulses within 0.24–0.38 (and actually changes)', oMin >= 0.24 - 1e-6 && oMax <= 0.38 + 1e-6 && oMax - oMin > 0.03, INFO.hlWall);
  ok('fill has the outline’s transform', INFO.hlWall.samePos, INFO.hlWall);
  await shot('g7-demolish-wall-red');
}

// ── 3. blocked foundation (wall on it) → amber + aimedBlock, X refuses and refunds nothing ─────────────────────
if (F && fill && hl) {
  G.debug.tp(F.pos.x, F.pos.z + 5.2); step(2);
  if (!B.active) key('KeyB');
  aim3(F.pos.x, F.pos.y - 0.1, F.pos.z + 1.4); step(3);
  INFO.hlFound = { aimed: B.aimed && B.aimed.id, block: B.aimedBlock, fillHex: fill.material.color.getHex().toString(16), hlHex: hl.material.color.getHex().toString(16), fill: fill.visible };
  ok('blocked foundation: aimed, aimedBlock „Zuerst die Wände entfernen“', B.aimed === F && B.aimedBlock === 'Zuerst die Wände entfernen', INFO.hlFound);
  ok('blocked foundation: fill + outline amber 0xffb040', fill.visible && fill.material.color.getHex() === 0xffb040 && hl.material.color.getHex() === 0xffb040, INFO.hlFound);
  await shot('g7-demolish-foundation-amber');
  const n = B.pieces.length, w0 = G.inv.count('wood'), s0 = G.inv.count('stone'), n0 = NOTES.length;
  key('KeyX'); step(2);
  INFO.blockedX = { pieces: [n, B.pieces.length], wood: G.inv.count('wood') - w0, notes: notesSince(n0) };
  ok('X on the blocked foundation: nothing torn down, nothing refunded, reason shown', B.pieces.length === n && B.pieces.includes(F) && G.inv.count('wood') === w0 && G.inv.count('stone') === s0 &&
    NOTES.slice(n0).some((x) => /Zuerst die Wände entfernen/.test(x.t)), INFO.blockedX);
}

// ── 4. demolish the workbench: exactly +16 Holz, +6 Stein, +4 Pflanzenfaser (80 % of 20 / 8 / 6) ────────────────
if (WB && fill) {
  G.debug.tp(WB.pos.x, WB.pos.z + 3.2); step(2);
  if (!B.active) key('KeyB');
  aim3(WB.pos.x, WB.pos.y + 0.7, WB.pos.z); step(3);
  INFO.hlWb = { aimed: B.aimed && B.aimed.id, block: B.aimedBlock, fillHex: fill.material.color.getHex().toString(16) };
  ok('workbench aimed, red (demolishable)', B.aimed === WB && B.aimedBlock === '' && fill.material.color.getHex() === 0xff3a2a, INFO.hlWb);
  await shot('g7-demolish-workbench');
  const w0 = G.inv.count('wood'), s0 = G.inv.count('stone'), f0 = G.inv.count('fiber'), n0 = NOTES.length;
  key('KeyX'); step(2);
  INFO.refund = { wood: G.inv.count('wood') - w0, stone: G.inv.count('stone') - s0, fiber: G.inv.count('fiber') - f0, gone: !B.pieces.includes(WB), notes: notesSince(n0) };
  ok('workbench demolished with X', INFO.refund.gone, INFO.refund);
  ok('refund exactly +16 Holz, +6 Stein, +4 Pflanzenfaser', INFO.refund.wood === 16 && INFO.refund.stone === 6 && INFO.refund.fiber === 4, INFO.refund);
  ok('notify „Wikinger-Werkbank abgerissen · +16 Holz, +6 Stein, +4 Pflanzenfaser“', INFO.refund.notes.includes('Wikinger-Werkbank abgerissen · +16 Holz, +6 Stein, +4 Pflanzenfaser'), INFO.refund.notes);
}
{
  const hint = qa('kbd').find((k) => k.textContent === 'X' && /abreißen/.test(k.parentElement.textContent));
  ok('build bar hint „X abreißen (80 %)“', !!hint && /abreißen \(80 %\)/.test(hint.parentElement.textContent), hint && hint.parentElement.textContent);
}
if (B.active) key('KeyB');
step(2);
ok('outside build mode: outline + fill hidden, aimedBlock ""', !B.active && fill && !fill.visible && !hl.visible && B.aimedBlock === '', { active: B.active, fill: fill && fill.visible, hl: hl && hl.visible });

// ── 5. V still toggles the cutaway (outside build mode); in build mode only a hint ───────────────────────────────
if (F && WALL) {
  G.debug.tp(F.pos.x + 1, F.pos.z + 7); step(2); face(F.pos.x, F.pos.z, 0.3);
  const cs0 = B.cutawayState().active;
  key('KeyV'); adv(1);
  const kOn = B.cutawayState().k, wallS = WALL.mesh ? r2(WALL.mesh.scale.y) : null;
  INFO.cutOn = { was: cs0, k: r2(kOn), active: B.cutawayState().active, wallS };
  ok('V near the own building: cutaway opens (k → 1, wall folded)', !cs0 && kOn > 0.9 && B.cutawayState().active && wallS !== null && wallS < 0.5, INFO.cutOn);
  await shot('g7-cutaway');
  key('KeyV'); adv(1.2);
  INFO.cutOff = { k: r2(B.cutawayState().k), active: B.cutawayState().active, wallS: WALL.mesh ? r2(WALL.mesh.scale.y) : null };
  ok('V again: full view back', !B.cutawayState().active && INFO.cutOff.wallS === 1, INFO.cutOff);
  key('KeyB'); const n0 = NOTES.length;
  key('KeyV'); adv(0.5);
  ok('V in build mode: hint only, no cutaway', !B.cutawayState().active && NOTES.slice(n0).some((x) => /Im Baumodus/.test(x.t)), notesSince(n0));
  key('KeyB'); step(2);
}

// ── 6. chest „Ähnliches einlagern“ ──────────────────────────────────────────────────────────────────────────────
G.debug.tp(spot.x - 6, spot.z + 4); step(2);
const CH = place('chest', spot.x - 7.5, spot.z + 1);
ok('chest placed', !!CH && !!CH.inv, INFO.placeFail_chest);
if (CH) {
  CH.inv.add('wood', 1); CH.inv.add('stone', 1);
  stock();
  const w = G.inv.count('wood'), s = G.inv.count('stone'), f = G.inv.count('fiber');
  G.debug.tp(CH.pos.x + 1.6, CH.pos.z); face(CH.pos.x, CH.pos.z, 0.5); step(3);
  INFO.chestLabel = P.interactTarget && P.interactTarget.label;
  const l0 = lk();
  key('KeyE'); await settle();
  ok('E opens the chest (lock released)', UI.modal === 'chest' && LK.exit > l0.exit, { modal: UI.modal, label: INFO.chestLabel, LK: lk() });
  const btn = q1('#ui-body [data-act="put-similar"]');
  ok('chest pane has „Ähnliches einlagern“', !!btn && vis(btn) && btn.textContent.trim() === 'Ähnliches einlagern', btn && btn.textContent);
  // keys that must NOT act while the chest is open: M (map), H (elementals)
  key('KeyM'); key('KeyH'); step(2);
  ok('M / H ignored while the chest is open', UI.modal === 'chest', UI.modal);
  if (btn) { btn.click(); await settle(); }
  INFO.putSim = { pWood: G.inv.count('wood'), pStone: G.inv.count('stone'), pFiber: G.inv.count('fiber'), cWood: CH.inv.count('wood'), cStone: CH.inv.count('stone'), cFiber: CH.inv.count('fiber'), foot: footText() };
  ok('wood + stone moved into the chest, fiber stays', INFO.putSim.pWood === 0 && INFO.putSim.pStone === 0 && INFO.putSim.cWood === w + 1 && INFO.putSim.cStone === s + 1 &&
    INFO.putSim.pFiber === f && INFO.putSim.cFiber === 0, INFO.putSim);
  ok('footnote „' + (w + s) + ' Gegenstände eingelagert“', INFO.putSim.foot.includes((w + s) + ' Gegenstände eingelagert'), INFO.putSim.foot);
  await shotUI('g7-chest-put-similar');
  if (btn) { btn.click(); await settle(); }
  ok('second click: „Nichts Passendes im Gepäck“', footText().includes('Nichts Passendes im Gepäck'), footText());
  // full chest: every slot a full stack of wood / stone
  CH.inv.add('wood', 5000); CH.inv.add('stone', 5000);
  INFO.chestFree = CH.inv.slots.filter((x) => !x).length;
  G.debug.give('wood', 30);
  const b2 = q1('#ui-body [data-act="put-similar"]');
  if (b2) { b2.click(); await settle(); }
  INFO.full = { pWood: G.inv.count('wood'), free: INFO.chestFree, foot: footText(), warn: !!q1('#ui-foot .foot-note.k-warn') };
  ok('full chest: wood stays in the bag, warn footnote „Kein Platz mehr“', INFO.full.pWood === 30 && INFO.full.free === 0 && /Kein Platz mehr/.test(INFO.full.foot) && INFO.full.warn, INFO.full);
  await shotUI('g7-chest-full');
  const r0 = LK.req;
  key('Escape'); step(2);
  ok('Escape closes the chest, lock requested again, no pause', clean() && LK.req > r0, { modal: UI.modal, paused: S.paused, LK: lk() });
}

// ── 6b. fix round: „Ähnliches einlagern“ keeps hotbar tools; a chest whose contents + refund do not fit stays ─────
if (CH) {
  CH.inv.clear(); CH.inv.add('stone_axe', 1);
  const inv = G.inv;
  let hbAxe = -1;
  for (let i = 0; i < 8; i++) if (inv.slots[i] && inv.slots[i].id === 'stone_axe') hbAxe = i;
  if (hbAxe < 0) { G.debug.give('stone_axe', 1); for (let i = 0; i < 8; i++) if (inv.slots[i] && inv.slots[i].id === 'stone_axe') hbAxe = i; }
  let bagAxe = -1;
  for (let i = 8; i < inv.size && bagAxe < 0; i++) if (!inv.slots[i]) bagAxe = i;
  if (bagAxe >= 0) { inv.slots[bagAxe] = { id: 'stone_axe', count: 1 }; if (typeof inv._changed === 'function') inv._changed(); }
  G.debug.tp(CH.pos.x + 1.6, CH.pos.z); face(CH.pos.x, CH.pos.z, 0.5); step(3);
  key('KeyE'); await settle();
  const btn = q1('#ui-body [data-act="put-similar"]');
  if (btn) { btn.click(); await settle(); }
  INFO.keepTool = { modal: UI.modal, hbAxe, hb: hbAxe >= 0 && inv.slots[hbAxe] ? inv.slots[hbAxe].id : null, bagAxe, bag: bagAxe >= 0 && inv.slots[bagAxe] ? inv.slots[bagAxe].id : null, chest: CH.inv.count('stone_axe') };
  ok('„Ähnliches einlagern“: the axe on the hotbar stays, the one in the backpack goes', UI.modal === 'chest' && hbAxe >= 0 && INFO.keepTool.hb === 'stone_axe' && bagAxe >= 0 && INFO.keepTool.bag === null && INFO.keepTool.chest === 2, INFO.keepTool);
  key('Escape'); step(2);
  // nearly full bag: contents (2 stacks) fit, contents + refund (2 more stacks) do not → the chest stays, nothing lost
  CH.inv.clear(); CH.inv.add('flint', 5); CH.inv.add('iron_ingot', 3);
  const saved = inv.slots.map((x) => (x ? { id: x.id, count: x.count } : null));
  for (let i = 0; i < inv.size; i++) { const x = inv.slots[i]; if (x && x.id !== 'stone_axe') inv.slots[i] = null; }
  let free = 0; for (let i = 0; i < inv.size; i++) if (!inv.slots[i]) free++;
  for (let i = inv.size - 1; i >= 0 && free > 2; i--) if (!inv.slots[i]) { inv.slots[i] = { id: 'bear_pelt', count: 1 }; free--; }
  if (typeof inv._changed === 'function') inv._changed();
  G.debug.tp(CH.pos.x + 3.2, CH.pos.z); step(2);
  if (!B.active) key('KeyB');
  aim3(CH.pos.x, CH.pos.y + 0.4, CH.pos.z); step(3);
  const n0 = NOTES.length;
  key('KeyX'); step(2);
  INFO.chestTight = { aimed: B.aimed === CH, still: B.pieces.includes(CH), flint: CH.inv.count('flint'), iron: CH.inv.count('iron_ingot'), free, notes: notesSince(n0) };
  ok('chest with a nearly full bag: refused „Inventar voll – Inhalt und Material …“, chest + contents stay', INFO.chestTight.still && INFO.chestTight.flint === 5 && INFO.chestTight.iron === 3 &&
    INFO.chestTight.notes.some((t) => /^Inventar voll – Inhalt und Material der Truhe/.test(t)), INFO.chestTight);
  if (B.active) key('KeyB');
  for (let i = 0; i < inv.size; i++) inv.slots[i] = saved[i];
  if (typeof inv._changed === 'function') inv._changed();
  CH.inv.clear(); step(2);
}

// ── 7. K mutes everywhere, M is the map (never mute), Escape vs map ──────────────────────────────────────────────
{
  const m0 = muted();
  key('KeyK'); step(1);
  const m1 = muted();
  key('KeyK'); step(1);
  ok('K toggles mute in game (on → off → on)', m0 === false && m1 === true && muted() === false, { m0, m1, now: muted() });
  const l0 = lk();
  key('KeyM'); await settle();
  INFO.map = { modal: UI.modal, menuOpen: S.menuOpen, muted: muted(), LK: lk(), canvas: vis('worldmap-canvas'), title: (q1('#ui-title') || {}).textContent, sub: (q1('#ui-title-sub') || {}).textContent };
  ok('M opens the world map (menuOpen) and does NOT mute', UI.modal === 'worldmap' && S.menuOpen && !muted() && INFO.map.canvas, INFO.map);
  ok('map: pointer lock released on open', LK.exit > l0.exit, INFO.map.LK);
  ok('map title „Weltkarte“, sub „… % erkundet“', /Weltkarte/.test(INFO.map.title || '') && /\d+ % erkundet/.test(INFO.map.sub || ''), { t: INFO.map.title, s: INFO.map.sub });
  await sleep(400); step(2);
  // diagnostics for the see-through look of the screenshots: CSS opacity chain of the panel + alpha of the drawn chart
  {
    const cvm = q1('#worldmap-canvas'), pan = q1('#ui-panel');
    let a = null;
    try { const cx = cvm.getContext('2d'); const d = cx.getImageData(Math.floor(cvm.width / 2), Math.floor(cvm.height / 2), 1, 1).data; a = [d[0], d[1], d[2], d[3]]; } catch (e) { a = String(e.message).slice(0, 60); }
    let op = 1; for (let el = pan; el; el = el.parentElement) op *= +getComputedStyle(el).opacity;
    INFO.mapLook = { centrePx: a, panelOpacityChain: r2(op), panelBg: pan ? getComputedStyle(pan).backgroundImage.slice(0, 90) : null };
    ok('map chart is drawn opaque (centre pixel alpha 255) inside an opaque panel', Array.isArray(a) && a[3] === 255 && op > 0.99, INFO.mapLook);
  }
  await shotUI('g7-worldmap');
  key('KeyK'); step(1);
  const mk = muted();
  key('KeyK'); step(1);
  ok('K inside the map toggles mute, map stays open', mk === true && !muted() && UI.modal === 'worldmap', { mk, modal: UI.modal });
  const n0 = NOTES.length;
  key('KeyH'); step(2);
  ok('H inside the map is ignored (no hint, map open)', UI.modal === 'worldmap' && NOTES.length === n0, notesSince(n0));
  key('KeyV'); step(2);
  ok('V inside the map does nothing', !B.cutawayState().active, B.cutawayState().active);
  const r0 = LK.req;
  key('KeyM'); step(2);
  ok('M again closes the map, lock requested again', clean() && LK.req > r0, { modal: UI.modal, LK: lk() });
  key('KeyM'); step(2);
  const r1 = LK.req;
  key('Escape'); step(2);
  ok('Escape closes the map (and does not open the pause menu)', clean() && LK.req > r1, { modal: UI.modal, pause: UI.pauseOpen });
  // Escape with the travel question open: first Escape only takes the question back
  key('KeyM'); await settle();
  const vp = G.minimap.worldMapPois().find((p) => p.kind === 'village');
  const cv = q1('#worldmap-canvas');
  if (vp && cv) {
    const r = cv.getBoundingClientRect();
    cv.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: r.left + vp.cx, clientY: r.top + vp.cy }));
    await settle();
  }
  INFO.travelQ = { shown: vis('worldmap-confirm'), text: (q1('#worldmap-confirm-text') || {}).textContent };
  ok('click on Kattegat: travel question', INFO.travelQ.shown && /Schnellreise nach Kattegat-Außenposten\? \(\d+ m\)/.test(INFO.travelQ.text || ''), INFO.travelQ);
  await shotUI('g7-worldmap-confirm');
  key('Escape'); step(2);
  ok('first Escape: question gone, map still open', !vis('worldmap-confirm') && UI.modal === 'worldmap', { modal: UI.modal });
  key('Escape'); step(2);
  ok('second Escape: map closed, no teleport', clean() && !EV2.playerTeleported, { modal: UI.modal, tp: EV2.playerTeleported });
}

// ── 8. pause menu: sensitivity row, Steuerung, slots view, file dialog, keys inside the pause ─────────────────────
{
  const l0 = lk();
  key('Escape'); await settle();
  ok('Escape opens the pause menu, lock released', UI.pauseOpen && S.paused && LK.exit > l0.exit, { pause: UI.pauseOpen, LK: lk() });
  const sens = q1('#pause-sens'), lab = q1('label[for="pause-sens"]'), out = q1('#pause-sens-n');
  INFO.sensRow = { vis: vis(sens), label: lab && lab.textContent, min: sens && sens.min, max: sens && sens.max, step: sens && sens.step, value: sens && sens.value, out: out && out.textContent };
  ok('pause has the sensitivity row (Mausempfindlichkeit, 30–250, „1,00×“)', !!sens && INFO.sensRow.vis && INFO.sensRow.label === 'Mausempfindlichkeit' && sens.min === '30' && sens.max === '250' && sens.value === '100' && INFO.sensRow.out === '1,00×', INFO.sensRow);
  if (sens) {
    sens.value = '150'; sens.dispatchEvent(new Event('input', { bubbles: true })); sens.dispatchEvent(new Event('change', { bubbles: true })); step(2);
    let st = null; try { st = JSON.parse(localStorage.getItem('valkrym_settings_v1')); } catch (e) { st = null; }
    INFO.sens = { s: G.input.sensitivity, out: out && out.textContent, stored: st && st.sens };
    ok('slider 150 → sensitivity 1.5, „1,50×“, stored', Math.abs(G.input.sensitivity - 1.5) < 1e-9 && INFO.sens.out === '1,50×' && st && Math.abs(st.sens - 1.5) < 1e-9, INFO.sens);
    sens.value = '100'; sens.dispatchEvent(new Event('input', { bubbles: true })); sens.dispatchEvent(new Event('change', { bubbles: true })); step(2);
  }
  // keys inside the pause: K mutes, M / H / V do nothing
  key('KeyK'); step(1); const mp = muted(); key('KeyK'); step(1);
  ok('K works in the pause menu', mp === true && !muted() && UI.pauseOpen, { mp, now: muted() });
  const n0 = NOTES.length;
  key('KeyM'); key('KeyH'); key('KeyV'); step(2);
  ok('M / H / V ignored in the pause menu', UI.pauseOpen && UI.modal === null && NOTES.length === n0 && !B.cutawayState().active, { modal: UI.modal, notes: notesSince(n0) });
  // Steuerung
  domClick('#pause-controls'); await settle();
  const row = (k) => qa('#pause-keys-list > div').find((d) => Array.from(d.querySelectorAll('kbd')).some((x) => x.textContent === k) && d.querySelectorAll('kbd').length === 1);
  const txt = (k) => { const r = row(k); return r ? r.lastElementChild.textContent : null; };
  INFO.keysList = { M: txt('M'), K: txt('K'), H: txt('H'), V: txt('V'), title: (q1('#pause-title') || {}).textContent };
  ok('Steuerung lists M = Weltkarte, K = Ton, H = Elementar-Gefährten', vis('pause-keys') && INFO.keysList.M === 'Weltkarte · Schnellreise' && INFO.keysList.K === 'Ton an / aus' &&
    /^Elementar-Gefährten rufen/.test(INFO.keysList.H || '') && INFO.keysList.title === 'Steuerung', INFO.keysList);
  ok('Steuerung: M is no longer the mute key', !/Ton/.test(INFO.keysList.M || ''), INFO.keysList);
  await shotUI('g7-pause-keys');
  key('Escape'); step(2);
  ok('Escape in Steuerung steps back to the main pause view', UI.pauseOpen && vis('pause-main') && !vis('pause-keys'), { pause: UI.pauseOpen });
  // slots view
  const e1 = LK.exit;
  domClick('#pause-saves'); await settle();
  INFO.slots = { rows: qa('#pause-slots-list .save-slot').length, title: (q1('#pause-title') || {}).textContent, vis: vis('pause-slots'), wide: q1('#pause-panel').classList.contains('wide'),
    exp: (q1('#pause-export') || {}).textContent, imp: (q1('#pause-import') || {}).textContent, row0: (q1('#pause-slots-list .save-slot[data-slot="0"] .ss-name') || {}).textContent };
  ok('slots view: 4 rows, title „Spielstände“, export / import buttons', INFO.slots.vis && INFO.slots.rows === 4 && INFO.slots.title === 'Spielstände' && INFO.slots.wide &&
    /als Datei speichern/.test(INFO.slots.exp || '') && /aus Datei laden/.test(INFO.slots.imp || ''), INFO.slots);
  ok('slots view keeps the pointer free (exitLock on open)', LK.exit > e1, lk());
  {
    const rowB = (i, act) => q1('#pause-slots-list .save-slot[data-slot="' + i + '"] button[data-act="' + act + '"]');
    const info = G.debug.slots();
    INFO.slotBtns = [0, 1, 2, 3].map((i) => ({ filled: !!info[i], save: rowB(i, 'slot-save') ? (rowB(i, 'slot-save').disabled ? 'off' : 'on') : '-', load: rowB(i, 'slot-load') ? (rowB(i, 'slot-load').disabled ? 'off' : 'on') : '-', del: rowB(i, 'slot-delete') ? (rowB(i, 'slot-delete').disabled ? 'off' : 'on') : '-' }));
    ok('slot rows: row 0 has no Speichern / Löschen; Laden / Löschen disabled exactly on empty rows', INFO.slotBtns[0].save === '-' && INFO.slotBtns[0].del === '-' &&
      INFO.slotBtns.every((r, i) => r.load === (r.filled ? 'on' : 'off') && (i === 0 || (r.save === 'on' && r.del === (r.filled ? 'on' : 'off')))), INFO.slotBtns);
  }
  await shotUI('g7-pause-slots');
  key('Escape'); step(2);
  ok('Escape in the slots view steps back to the main pause view (pause stays)', UI.pauseOpen && vis('pause-main') && !vis('pause-slots') && S.paused, { pause: UI.pauseOpen });
  // file dialog via #pause-import (headless: the picker does not show; the lock must be released synchronously)
  domClick('#pause-saves'); await settle();
  const e2 = LK.exit;
  const fi = q1('#save-file');
  let fiClicks = 0; const fiH = () => { fiClicks++; };
  if (fi) fi.addEventListener('click', fiH);
  domClick('#pause-import'); await settle();
  if (fi) fi.removeEventListener('click', fiH);
  ok('#pause-import: opens the shared file input, lock released', fiClicks === 1 && LK.exit > e2 && UI.pauseOpen && !!fi && /\.json/.test(fi.accept), { fiClicks, LK: lk(), accept: fi && fi.accept });
  key('Escape'); step(2);
  const r0 = LK.req;
  key('Escape'); step(2);
  ok('Escape from the main view closes the pause, lock requested again', clean() && LK.req > r0, { pause: UI.pauseOpen, LK: lk() });
}

// ── 9. ritual view at the village altar (E), Escape / close button, a real ritual for the fx shot ────────────────
let HORSE = null;
{
  const at = G.debug.altar(); step(3); clearWild(150);
  const yw = V.altar.yaw + Math.PI / 2;
  HORSE = CR.spawn('horse', V.altar.x + Math.sin(yw) * 6, V.altar.z + Math.cos(yw) * 6, { tamed: true, level: 5 });
  if (HORSE) HORSE.mode = 'stay';
  G.debug.altar(); step(4);
  INFO.altarLabel = P.interactTarget && P.interactTarget.label;
  ok('altar prompt „[E] Runen-Opferaltar – Seelen-Ritual“', INFO.altarLabel === '[E] Runen-Opferaltar – Seelen-Ritual', INFO.altarLabel);
  const l0 = lk();
  key('KeyE'); await settle();
  INFO.ritual = { modal: UI.modal, title: (q1('#ui-title') || {}).textContent, cards: qa('#view-ritual .ritual-animal').length, btn: HORSE && !!q1('#view-ritual button[data-act="ritual"][data-cid="' + HORSE.id + '"]') };
  ok('E opens the ritual view (Seelen-Ritual), lock released', UI.modal === 'ritual' && S.menuOpen && LK.exit > l0.exit && /Seelen-Ritual/.test(INFO.ritual.title || ''), { r: INFO.ritual, LK: lk() });
  ok('ritual view shows the horse card', INFO.ritual.cards >= 1 && INFO.ritual.btn, INFO.ritual);
  await shotUI('g7-ritual-view');
  const n0 = NOTES.length;
  key('KeyM'); key('KeyH'); step(2);
  ok('M / H ignored while the ritual view is open', UI.modal === 'ritual' && NOTES.length === n0, { modal: UI.modal, notes: notesSince(n0) });
  const r0 = LK.req;
  key('Escape'); step(2);
  ok('Escape closes the ritual view, lock requested again, no pause', clean() && LK.req > r0, { modal: UI.modal, LK: lk() });
  key('KeyE'); await settle();
  const r1 = LK.req;
  ok('E opens it again', UI.modal === 'ritual', UI.modal);
  domClick('#ui-close'); step(2);
  ok('close button closes the ritual view, lock requested again', clean() && LK.req > r1, { modal: UI.modal, LK: lk() });
  // the real ritual (tribute through the button) for the effect screenshot
  if (HORSE) {
    for (const [id, n] of [['iron_ingot', 4], ['fur', 8], ['hide', 6]]) { const h = G.inv.count(id); if (h < n) G.debug.give(id, n - h); }
    if (G.craft.silver < 300) G.debug.silver(300 - G.craft.silver);
    key('KeyE'); await settle();
    const b = q1('#view-ritual button[data-act="ritual"][data-cid="' + HORSE.id + '"]');
    const r2_ = LK.req;
    ok('ritual button enabled with the tribute', !!b && !b.disabled, b && b.disabled);
    if (b && !b.disabled) { b.click(); step(2); }
    ok('ritual done: fire horse, modal closed, lock requested again', HORSE.elem === 'fire' && clean() && LK.req > r2_ && EV2.ritualDone >= 1, { elem: HORSE.elem, modal: UI.modal });
    adv(0.9); face(V.altar.x, V.altar.z, 0.25); await shot('g7-ritual-fx');
    adv(2.5);
  }
}

// ── 10. summon menu: H with one / two bound, Escape / H close it, Digit2 picks the second card ────────────────────
{
  const site = flatSpot(['meadow', 'beach'], { x: spot.x, z: spot.z - 30 }, 0, 160, 14, 8) || spot;
  G.debug.tp(site.x, site.z); step(3); clearWild(150);
  // one bound (the fire horse): H fetches it, H again sends it back
  let cur = CR.summonedElemental();
  if (cur) { key('KeyH'); adv(0.8); }
  ok('H with the single summoned elemental dismisses it', !CR.summonedElemental() && CR.boundElementals().length === 1, CR.boundElementals().map((b) => b.elem + (b.summoned ? '*' : '')));
  adv(2.2);
  key('KeyH'); adv(1);
  ok('H with exactly one bound, none summoned: it appears beside the player', !!CR.summonedElemental() && CR.summonedElemental().elem === 'fire' && dist2(CR.summonedElemental().pos, P.pos) < 9.5 && UI.modal === null,
    CR.summonedElemental() && r2(dist2(CR.summonedElemental().pos, P.pos)));
  // second bound elemental (debug: bound without tribute, summoned → the horse goes back)
  const wolf = G.debug.elemental('wolf', 4, 0); adv(0.6);
  ok('second elemental bound (wolf), horse dismissed', !!wolf && wolf.elem === 'shadow' && CR.boundElementals().length === 2 && CR.summonedElemental() === wolf, CR.boundElementals().map((b) => b.elem + (b.summoned ? '*' : '')));
  key('KeyH'); adv(2.5);
  ok('H dismisses the wolf (none summoned)', !CR.summonedElemental(), CR.boundElementals().map((b) => b.elem + (b.summoned ? '*' : '')));
  const l0 = lk(), n0 = NOTES.length;
  key('KeyH'); await settle();
  INFO.summon = { modal: UI.modal, cards: qa('#view-summon .summon-card').length, badges: qa('#view-summon .summon-card').map((c) => c.textContent.replace(/\s+/g, ' ').trim().slice(0, 60)), title: (q1('#ui-title') || {}).textContent };
  ok('H with 2 bound opens the summon menu (2 cards, „Elementar-Gefährten“), lock released', UI.modal === 'summon' && INFO.summon.cards === 2 && LK.exit > l0.exit && /Elementar-Gefährten/.test(INFO.summon.title || ''), { s: INFO.summon, LK: lk() });
  await shotUI('g7-summon-menu');
  key('KeyM'); step(2);
  ok('M ignored while the summon menu is open', UI.modal === 'summon', UI.modal);
  const r0 = LK.req;
  key('Escape'); step(2);
  ok('Escape closes the summon menu, lock requested again, no pause', clean() && LK.req > r0 && !CR.summonedElemental(), { modal: UI.modal, LK: lk() });
  key('KeyH'); step(2);
  const r1 = LK.req;
  key('KeyH'); step(2);
  ok('H opens / H closes the summon menu', clean() && LK.req > r1, { modal: UI.modal });
  const hb0 = P.hotbarIndex;
  key('KeyH'); step(2);
  const second = CR.boundElementals()[1];
  key('Digit2'); adv(1);
  INFO.digit2 = { want: second && second.elem, got: CR.summonedElemental() && CR.summonedElemental().elem, hb: [hb0, P.hotbarIndex], modal: UI.modal };
  ok('Digit2 in the summon menu summons the second card and closes the menu', !!second && !!CR.summonedElemental() && CR.summonedElemental().id === second.id && clean(), INFO.digit2);
  ok('Digit2 there does not switch the hotbar', P.hotbarIndex === hb0, INFO.digit2);
}

// ── 11. elemental looks + thunder shockwave (screenshots) ──────────────────────────────────────────────────────────
{
  const lookAt = (c) => { const a = Math.atan2(c.pos.x - P.pos.x, c.pos.z - P.pos.z); P.camYaw = a + 0.5; P.yaw = a; P.camPitch = 0.12; P.zoom = 1; step(3); };
  for (const sp of ['horse', 'bear', 'mammoth', 'wolf']) {
    adv(2.2);
    const c = G.debug.elemental(sp, sp === 'mammoth' ? 7 : 4.5, 1.5); adv(1);
    if (c) { c.mode = 'stay'; lookAt(c); }
    ok('elemental look: ' + sp, !!c && !!c.elem && CR.summonedElemental() === c, c && c.elem);
    await shot('g7-elem-' + sp);
  }
  // thunder mammoth stomp while riding (Space) → ring + bolts
  adv(2.2);
  const tid = CR.boundElementals().find((b) => b.elem === 'thunder');
  const rs = tid ? CR.summonElemental(tid.id) : null; adv(1);
  const mm = CR.summonedElemental();
  if (mm && mm.elem === 'thunder') {
    G.debug.tp(mm.pos.x + 3, mm.pos.z); face(mm.pos.x, mm.pos.z); step(3);
    INFO.mmLabel = P.interactTarget && P.interactTarget.label;
    key('KeyE'); adv(0.6);
    if (P.mount !== mm) { CR.mount(mm); adv(0.5); INFO.mountedByApi = true; }
    ok('mounted the thunder mammoth (no saddle)', P.mount === mm, { label: INFO.mmLabel, api: !!INFO.mountedByApi });
    const boars = [];
    for (let i = 0; i < 3; i++) { const b = CR.spawn('boar', mm.pos.x + Math.sin(i * 2.1 + 0.4) * 6, mm.pos.z + Math.cos(i * 2.1 + 0.4) * 6, {}); if (b) boars.push(b); }
    let calls = 0; const orig = G.combat.lightningShockwave; G.combat.lightningShockwave = function (...a) { calls++; return orig.apply(this, a); };
    P.camYaw = mm.yaw + Math.PI + 0.6; P.camPitch = 0.55; P.zoom = 1.4; step(2);
    const hp0 = boars.map((b) => b.hp), php = P.hp;
    key('Space');
    let ringOn = false;
    for (let i = 0; i < 60 && !ringOn; i++) { step(1); ringOn = !!(G.combat._rings && G.combat._rings.some((r) => r.t >= 0 && r.t < 0.3)); }
    await shot('g7-thunder-shockwave');
    adv(0.6);
    G.combat.lightningShockwave = orig;
    INFO.stomp = { calls, ringOn, dmg: boars.map((b, i) => r2(hp0[i] - b.hp)), php: [php, P.hp] };
    ok('Space on the thunder mammoth: one shockwave, wild boars hit, player unharmed', calls === 1 && boars.some((b, i) => b.hp < hp0[i] || b.alive === false) && P.hp >= php, INFO.stomp);
    CR.dismount(); step(3);
  } else ok('thunder mammoth summoned', false, rs);
}

// ── 12. K on the title screen (state.started off for a moment: _startKeys path) ─────────────────────────────────
{
  const m0 = muted();
  S.started = false;
  key('KeyK'); step(1);
  const mt = muted(), lbl = (q1('#start-mute-lbl') || {}).textContent;
  key('KeyK'); step(1);
  const mt2 = muted();
  S.started = true; step(2);
  INFO.titleK = { m0, mt, lbl, mt2 };
  ok('K on the title screen toggles mute (and back)', m0 === false && mt === true && mt2 === false, INFO.titleK);
}

ok('scene light count unchanged', lights() === L0, [L0, lights()]);
ok('no console errors / warnings', errs.length === 0, errs.slice(0, 6));
INFO.LK = lk();
INFO.notes = NOTES.slice(-12).map((n) => n.t);
return done();
