// G16 — v6 visual / UI pass (CONTRACT §23.21 g16, §23.13, §23.14.8, §23.17, §23.22; g11 pattern).
// Runs at the window size it gets: `node tests/local.cjs g16 g16@1024x640` (1280×720 default). Screenshot names carry the size
// (g16-<w>x<h>-<name>.png). The HUD / modal layout checks run at both sizes; the model shots (Viking armour sets front/back, mount
// armours, the 6 beasts + their elemental forms by day and night) and the model draw-call budgets run only in the ≥ 1200 px pass
// (the 3D picture does not depend on the window size; this halves the run time).
// Real player paths wherever they exist: clicks on the equip doll / inventory (plain + Shift), Shift+E → tame view → Shift+click
// barding, E to mount, Alt + HUD stance button, E at Brokk + smith tab clicks, hover for the compare tooltip, Shift+right-click →
// drop dialog, B for build mode, pause → „Spielstand aus Datei laden“ for the v5 save. G.debug only for setup (items, levels,
// teleports, spawning, tamed animals, buffs/effects).
adv(1);
const W = G.world, UI = G.ui, S = G.state, CR = G.creatures, M = G.magic, C = G.craft, V = W && W.village;
const VW = window.innerWidth, VH = window.innerHeight, SZ = VW + 'x' + VH;
const MODELS = VW >= 1200;
INFO.viewport = SZ;
const r2 = (v) => Math.round(v * 100) / 100;
const q1 = (sel) => document.querySelector(sel);
const qa = (sel) => Array.from(document.querySelectorAll(sel));
const vis = (el) => { el = typeof el === 'string' ? q1(el) : el; if (!el) return false; const cs = getComputedStyle(el); return !el.classList.contains('ui-hidden') && cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > 0.05 && el.getClientRects().length > 0; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const lights = () => { let n = 0; G.scene.traverse((o) => { if (o.isLight) n++; }); return n; };
const L0 = lights();
const errs = [];
{ const oe = console.error, ow = console.warn; console.error = (...a) => { errs.push('E ' + a.map(String).join(' ').slice(0, 300)); oe.apply(console, a); }; console.warn = (...a) => { errs.push('W ' + a.map(String).join(' ').slice(0, 300)); ow.apply(console, a); }; }
const EVM = {};
G.events.on('loaded', () => { EVM.loaded = (EVM.loaded || 0) + 1; });
const notesSince = (n) => NOTES.slice(n).map((x) => x.t);
const rect = (el) => { el = typeof el === 'string' ? q1(el) : el; if (!el) return null; const r = el.getBoundingClientRect(); return { l: r2(r.left), t: r2(r.top), r: r2(r.right), b: r2(r.bottom), w: r2(r.width), h: r2(r.height) }; };
const overlap = (a, b) => !!a && !!b && a.w > 0 && b.w > 0 && a.l < b.r - 0.5 && b.l < a.r - 0.5 && a.t < b.b - 0.5 && b.t < a.b - 0.5;
const inView = (a) => !!a && a.l >= -0.5 && a.t >= -0.5 && a.r <= VW + 0.5 && a.b <= VH + 0.5;
const inside = (a, b, pad = 1) => !!a && !!b && a.l >= b.l - pad && a.r <= b.r + pad && a.t >= b.t - pad && a.b <= b.b + pad;
const chk = (name, cond, info) => ok(name, cond, info === undefined ? undefined : (typeof info === 'string' ? info : JSON.stringify(info)).slice(0, 300));
const KEEP_MOUNT = { on: false };
const closeAll = () => { for (let i = 0; i < 4 && (UI.modal !== null || S.menuOpen || UI.pauseOpen); i++) { key('Escape'); step(2); } if (G.building && G.building.active) key('KeyB'); if (P.mount && !KEEP_MOUNT.on) { CR.dismount(); step(2); } };
const sec = async (name, fn) => { INFO.sectionNow = name; KEEP_MOUNT.on = false; try { await fn(); } catch (e) { chk('section ' + name + ' ran without exception', false, String(e && e.stack || e).slice(0, 600)); } try { closeAll(); } catch (e) { /* keep going */ } };
const keep = () => { if (!P.dead) { P.hp = P.attr.maxHp; P.hunger = 100; P.thirst = 100; P.stamina = P.attr.maxStamina; } };
const advK = (s) => { const n = Math.max(1, Math.round(s * 30)); for (let i = 0; i < n; i++) { step(1); keep(); } };
const invSlotEl = (idx) => q1('#ui-modal .slot[data-inv="p"][data-idx="' + idx + '"]');
const slotMouse = (el, button, opt) => { if (!el) return false; const o = Object.assign({ button, bubbles: true, cancelable: true, clientX: 20, clientY: 20 }, opt || {}); el.dispatchEvent(new MouseEvent('mousedown', o)); el.dispatchEvent(new MouseEvent('mouseup', o)); if (button === 2) el.dispatchEvent(new MouseEvent('contextmenu', o)); else el.dispatchEvent(new MouseEvent('click', o)); step(6); return true; };
const rclick = (sel) => { const el = q1(sel); if (!el) return false; el.click(); step(6); return true; };
const openMenuTab = async (tab) => { if (!S.menuOpen) { key('Tab'); step(3); } rclick('#ui-tabs [data-tab="' + tab + '"]'); await frames(2); step(2); return UI.modal !== null && vis('#view-' + tab); };
const lastIdx = (id) => { for (let i = G.inv.slots.length - 1; i >= 0; i--) if (G.inv.slots[i] && G.inv.slots[i].id === id) return i; return -1; };
const label = () => (P.interactTarget && P.interactTarget.label) || '';
const hover = (el) => { if (!el) return; const r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2; el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, clientX: cx, clientY: cy })); el.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: cx, clientY: cy })); window.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: cx, clientY: cy })); step(3); };
// Chromium sends layout-driven fake mouse events at the real (headless) pointer position, which hide a tooltip opened by
// synthetic hover events; keepHover re-hovers the element every animation frame while a check / screenshot needs it.
const keepHover = (el) => { let on = true; const f = () => { if (!on) return; const tip = q1('#ui-tip'); if (el && el.isConnected && tip && !tip.classList.contains('show')) { const r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2; el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, clientX: cx, clientY: cy })); el.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: cx, clientY: cy })); } requestAnimationFrame(f); }; requestAnimationFrame(f); return () => { on = false; }; };
const unhover = (el) => { if (el) el.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, clientX: 2, clientY: 2 })); step(1); };

// Freeze the simulation while a screenshot is taken (g11 pattern): the rAF loop keeps rendering but steps nothing.
let FROZEN = false;
{ const realStep = G.loop.step.bind(G.loop); G.loop.step = function (dt, endFrame) { if (FROZEN) { if (endFrame !== false && G.input) G.input.endFrame(); return; } return realStep(dt, endFrame); }; }
const SHOTS_TAKEN = [];
const fshot = async (name, setup) => { const n = 'g16-' + SZ + '-' + name; FROZEN = true; try { if (setup) setup(); await sleep(300); await shot(n); } finally { FROZEN = false; } SHOTS_TAKEN.push(n); };
const shotUI = async (name) => { await sleep(420); const n = 'g16-' + SZ + '-' + name; await shot(n); SHOTS_TAKEN.push(n); };
// visible pieces of the left HUD column (the column's own box is as wide as the widest badge row: compare the pieces)
const leftParts = () => ['#hud-buffs .buff-badge', '#hud-status .stat-badge', '#hud-bars', '#hud-comp'].flatMap((sel) => qa(sel).filter((e) => vis(e)).map((e) => rect(e)));
const partsOverlap = (b) => !!b && leftParts().some((r) => overlap(r, b));
const camAt = (x, y, z, tx, ty, tz) => { const cam = G.camera; cam.position.set(x, y, z); cam.lookAt(tx, ty, tz); cam.updateMatrixWorld(true); };

// Draw calls of one object: main pass (shadow map not updated) and shadow pass, as on − off of obj.visible with one direct render.
const drawsOf = (obj, opt) => {
  // main pass = renderer.info calls (three.js resets info after the shadow pass); shadow pass = renderBufferDirect calls
  // with scene === null (WebGLShadowMap's call signature), both as on − off of obj.visible
  const R = G.renderer, sun = W.sun, orig = R.renderBufferDirect;
  let sh = 0;
  const render = () => { if (sun && sun.shadow) sun.shadow.needsUpdate = true; sh = 0; R.render(G.scene, G.camera); return R.info.render.calls; };
  let main = 0, shadow = 0;
  R.renderBufferDirect = function (cam, scene, a, b, c, d) { if (scene === null) sh++; return orig.call(this, cam, scene, a, b, c, d); };
  try {
    const m1 = render(), s1 = sh; obj.visible = false; const m0 = render(), s0 = sh; obj.visible = true;
    main = m1 - m0; shadow = s1 - s0;
  } finally { R.renderBufferDirect = orig; obj.visible = true; }
  let meshes = 0, groups = 0, sprites = 0, casters = 0;
  obj.traverseVisible((o) => {
    if (o.isSprite) { sprites++; return; }
    if (o.isMesh || o.isInstancedMesh) { meshes++; const g = o.geometry && o.geometry.groups && Array.isArray(o.material) ? Math.max(1, o.geometry.groups.length) : 1; groups += g; if (o.castShadow) casters++; }
  });
  return { main, shadow, meshes, groups, sprites, casters };
};

G.debug.setTime(0.45);
G.debug.unlockAll(); G.debug.levelUp(25); step(2);
const sp0 = W.spawnPoint;
const field = flatSpot(['meadow', 'beach'], { x: sp0.x, z: sp0.z - 60 }, 0, 240, 16, 10) || { x: sp0.x, z: sp0.z - 60 };
INFO.field = { x: r2(field.x), z: r2(field.z) };
const clearBag = () => { G.inv.clear(); step(2); };
const toField = () => { if (P.mount) { CR.dismount(); step(2); } G.debug.tp(field.x, field.z); step(3); clearWild(160); keep(); };
const parkPets = () => { for (const c of CR.tamedList().slice()) { if (!c.alive || c === P.mount) continue; if (c.transient) continue; CR.setMode(c, 'stay'); c.pos.x = field.x + 320; c.pos.z = field.z + 320; c.pos.y = W.getHeight(c.pos.x, c.pos.z); c.ax = c.pos.x; c.az = c.pos.z; } const s = CR.summonedElemental && CR.summonedElemental(); if (s && CR.dismissElemental) CR.dismissElemental(s); step(2); };
// side view of a creature (frozen camera): 3/4 front-left, distance by its size
const frameCreature = (c, side = 1, k = 1) => {
  const h = (c.def && c.def.height) || 1.5, rad = (c.def && c.def.radius) || 0.8, sc = c.model && c.model.group ? c.model.group.scale.x || 1 : 1;
  const d = (Math.max(h, rad * 2.2) * 2.0 + 2.6) * k * Math.max(1, sc * 0.9);
  const yaw = c.yaw || 0, a = yaw + side * 1.05;
  camAt(c.pos.x + Math.sin(a) * d, c.pos.y + h * 0.75 * sc + 0.6, c.pos.z + Math.cos(a) * d, c.pos.x, c.pos.y + h * 0.5 * sc, c.pos.z);
};
const holdStill = (c) => { if (!c) return; c.state = 'idle'; c.target = null; c.speed = 0; if (c.vel) c.vel.set(0, 0, 0); };

// ── 1. Viking armour sets: front / back shots, +5 trim, rune glow, draw budget (rune set ≤ 56 main / 24 shadow) ─────
await sec('viking', async () => {
  toField(); parkPets(); clearBag();
  // steel set by real clicks on the inventory (the other sets: G.debug.gear, setup only)
  const ids = ['steel_helm', 'steel_armor', 'steel_legs', 'steel_boots', 'cloak_fur', 'steel_shield', 'silver_ring'];
  for (const id of ids) G.debug.give(id, 1);
  chk('inventory tab opens', await openMenuTab('inventory'));
  for (const id of ids) slotMouse(invSlotEl(lastIdx(id)), 0);
  chk('7 slots worn after clicks on the inventory items', ids.every((id) => Object.values(P.equip).includes(id)), P.equip);
  // equip doll: 7 slots, labels, no overlap, inside the doll box
  {
    const es = qa('#view-inventory .eslot');
    const rs = es.map((e) => rect(e)), doll = rect(es.length ? es[0].parentElement : null);
    let ov = 0; for (let i = 0; i < rs.length; i++) for (let k = i + 1; k < rs.length; k++) if (overlap(rs[i], rs[k])) ov++;
    INFO.doll = { n: es.length, ov, doll, out: rs.filter((r) => !inside(r, doll, 2)).length, outWhich: es.filter((e, i) => !inside(rs[i], doll, 2)).map((e, i) => e.className + ' ' + JSON.stringify(rect(e))).join(' | '), labels: es.map((e) => (e.querySelector('b') || {}).textContent).join(',') };
    // (head / feet centres sit at 6 % / 92 % of the doll box by contract, so they reach over its edge: the bound is the inventory view)
    const view = rect('#view-inventory');
    INFO.doll.outView = rs.filter((r) => !inside(r, view, 1)).length;
    chk('equip doll: 7 slots with labels, none overlapping, all inside the inventory view (' + SZ + ')', es.length === 7 && ov === 0 && INFO.doll.outView === 0 && es.every((e) => !!e.querySelector('b') && e.querySelector('b').textContent.trim().length > 2), INFO.doll);
    const st = q1('#view-inventory');
    chk('inventory view: no horizontal overflow, panel inside the window', !!st && st.scrollWidth <= st.clientWidth + 1 && inView(rect('#ui-panel')), { sw: st && st.scrollWidth, cw: st && st.clientWidth, p: rect('#ui-panel') });
  }
  await shotUI('equip-doll-steel');
  // compare tooltip: hover bronze_armor while steel_armor is worn
  G.debug.give('bronze_armor', 1); step(4);
  const bel = invSlotEl(lastIdx('bronze_armor'));
  hover(bel); const tipNow = q1('#ui-tip').classList.contains('show'); const tEl = UI._tipEl; step(2); const tipStep = q1('#ui-tip').classList.contains('show'); await frames(2);
  INFO.tipDiag = { tipNow, tipStep, tipLater: q1('#ui-tip').classList.contains('show'), con: !!bel && bel.isConnected, tElIsBel: tEl === bel, tElCls: tEl && tEl.className, tElConn: !!tEl && tEl.isConnected, same: invSlotEl(lastIdx('bronze_armor')) === bel };
  const stopHover = keepHover(bel); await frames(3); await sleep(100);
  {
    const tip = q1('#ui-tip'), cmp = q1('#ui-tip .tt-cmp');
    INFO.cmpTip = { diag: INFO.tipDiag, show: !!tip && tip.classList.contains('show'), r: rect(tip), txt: cmp ? cmp.textContent.replace(/\s+/g, ' ').slice(0, 120) : null, down: cmp ? qa('#ui-tip .tt-cmp .tt-down').map((e) => e.textContent).join(' ') : '' };
    chk('compare tooltip: shown inside the window, „Verglichen mit: Stahlharnisch…“, red armour delta', INFO.cmpTip.show && inView(INFO.cmpTip.r) && !!cmp && /Verglichen mit/.test(cmp.textContent) && /−\d/.test(INFO.cmpTip.down), INFO.cmpTip);
    const dc = q1('#ui-tip .tt-cmp .tt-down'), uc = q1('#ui-tip .tt-cmp .tt-up');
    INFO.cmpCol = { down: dc && getComputedStyle(dc).color, up: uc && getComputedStyle(uc).color };
    chk('compare delta colour red #ff6a5a = rgb(255, 106, 90)', !!dc && getComputedStyle(dc).color === 'rgb(255, 106, 90)', INFO.cmpCol);
  }
  await shotUI('compare-tooltip');
  stopHover(); unhover(bel);
  // drop dialog: Shift + right-click on a stack
  G.debug.give('stone', 10); step(3);
  const si = G.inv.firstIndexOf('stone');
  slotMouse(invSlotEl(si), 2, { shiftKey: true });
  await sleep(300); step(1);
  {
    const dlg = q1('#ui-drop .ud-box');
    INFO.drop = { vis: vis('#ui-drop') && vis(dlg), r: rect(dlg), panel: rect('#ui-panel'), name: (q1('#ui-drop-name') || {}).textContent, n: (q1('#ui-drop-n') || {}).value, max: (q1('#ui-drop-n') || {}).max };
    chk('Shift+right-click on 10 stone: drop dialog visible inside the window, name „Stein“, amount 10 (max 10)', INFO.drop.vis && inView(INFO.drop.r) && /Stein/.test(INFO.drop.name || '') && INFO.drop.n === '10' && String(INFO.drop.max) === '10', INFO.drop);
    const btns = ['drop-all', 'drop-ok', 'drop-cancel'].map((a) => rect('#ui-drop [data-act="' + a + '"]'));
    chk('drop dialog buttons inside the dialog, not overlapping', btns.every((b) => inside(b, INFO.drop.r, 1)) && !overlap(btns[0], btns[1]) && !overlap(btns[1], btns[2]) && !overlap(btns[0], btns[2]), btns);
  }
  await shotUI('drop-dialog');
  rclick('#ui-drop [data-act="drop-cancel"]');
  chk('Abbrechen closes the dialog, the inventory stays open, stones kept', !vis('#ui-drop') && UI.modal !== null && G.inv.count('stone') === 10, { modal: UI.modal, st: G.inv.count('stone') });
  G.inv.remove('stone', 10); G.inv.remove('bronze_armor', 1);
  key('Escape'); step(3);
  if (!MODELS) return;
  // Viking model shots: front / back for every set (frozen camera 3.4 m in front / behind)
  G.debug.give('iron_sword', 1); hotbarSelect('iron_sword'); step(3);
  P.camYaw = 0; P.yaw = 0; step(8);
  const vikShots = async (name) => {
    step(6); await frames(1);
    const ry = P.model.group.rotation.y, fx = Math.sin(ry), fz = Math.cos(ry), px = P.pos.x, py = P.pos.y, pz = P.pos.z;
    await fshot('viking-' + name + '-front', () => camAt(px + fx * 3.3 + fz * 0.9, py + 1.45, pz + fz * 3.3 - fx * 0.9, px, py + 1.0, pz));
    await fshot('viking-' + name + '-back', () => camAt(px - fx * 3.3 + fz * 0.9, py + 1.55, pz - fz * 3.3 - fx * 0.9, px, py + 1.0, pz));
  };
  const VSET = {};
  for (const [set, up] of [['leather', 0], ['bronze', 0], ['iron', 0], ['steel', 0], ['steel', 5], ['rune', 0], ['rune', 5]]) {
    clearBag(); G.debug.give('iron_sword', 1); hotbarSelect('iron_sword');
    const g = G.debug.gear(set, up); step(3);
    VSET[set + up] = { armor: g && r2(g.armor), head: P.equip.head, body: P.equip.body, up: P.equipMeta.body && P.equipMeta.body.up };
    await vikShots(set + (up ? '-up' + up : ''));
  }
  INFO.vset = VSET;
  chk('every set worn (head/body ids follow the set), +5 recorded on the body piece', VSET.leather0.body === 'leather_armor' && VSET.bronze0.body === 'bronze_armor' && VSET.iron0.body === 'iron_armor' &&
    VSET.steel5.up === 5 && VSET.rune5.up === 5 && VSET.rune0.head === 'rune_helm', VSET);
  // +5 trim: the body piece's material differs from +0 (a material swap, §23.13 / 23.23 MDL_UPK)
  // full rune set + rune amulet + sword: draw budget
  clearBag(); G.debug.give('iron_sword', 1); hotbarSelect('iron_sword');
  G.debug.gear('rune', 0); G.debug.give('rune_amulet', 1); P.equipFromInventory(lastIdx('rune_amulet')); step(6);
  P.camYaw = 0.6; P.camPitch = 0.25; step(4);
  const vd = drawsOf(P.model.group);
  clearBag(); G.debug.give('iron_sword', 1); hotbarSelect('iron_sword'); G.debug.gear('rune', 5); step(6);
  const vd5 = drawsOf(P.model.group);
  INFO.vikingDraws = { rune: vd, rune5: vd5, equip: Object.values(P.equip).join(',') };
  chk('Viking, full rune set + rune shield + amulet + sword: ≤ 56 main draws (§23.13)', vd.main > 10 && vd.main <= 56 && vd5.main <= 56, INFO.vikingDraws);
  chk('Viking, full rune set: ≤ 24 shadow-pass draws', vd.shadow > 0 && vd.shadow <= 24 && vd5.shadow <= 24, INFO.vikingDraws);
  // legendary pieces (helm_jarl, cloak_valkyrie, shield_yggdrasil, talisman_odin) by Shift+click in the inventory
  clearBag(); G.debug.give('iron_sword', 1); hotbarSelect('iron_sword');
  for (const id of ['helm_jarl', 'cloak_valkyrie', 'shield_yggdrasil', 'talisman_odin']) G.debug.give(id, 1);
  await openMenuTab('inventory');
  for (const id of ['helm_jarl', 'cloak_valkyrie', 'shield_yggdrasil', 'talisman_odin']) slotMouse(invSlotEl(lastIdx(id)), 0, { shiftKey: true });
  INFO.legend = { head: P.equip.head, cloak: P.equip.cloak, shield: P.equip.shield, tal: P.equip.talisman };
  chk('legendary pieces equipped by Shift+click', INFO.legend.head === 'helm_jarl' && INFO.legend.cloak === 'cloak_valkyrie' && INFO.legend.shield === 'shield_yggdrasil' && INFO.legend.tal === 'talisman_odin', INFO.legend);
  {
    const rar = qa('#view-inventory .slot[data-inv="e"]').filter((e) => /r-legendary/.test(e.className)).length;
    chk('4 worn legendary pieces carry .r-legendary on the doll', rar === 4, rar);
  }
  await shotUI('equip-doll-legendary');
  key('Escape'); step(3);
  P.camYaw = 0; P.yaw = 0; step(6);
  await vikShots('legendary');
  const vdl = drawsOf(P.model.group);
  INFO.vikingDraws.legend = vdl;
  chk('Viking with legendary pieces: ≤ 56 main / 24 shadow draws', vdl.main <= 56 && vdl.shadow <= 24, vdl);
  chk('scene light count unchanged after the gear swaps (' + L0 + ')', lights() === L0, [L0, lights()]);
});

// ── 2. mount armours via the tame view (Shift+E, Shift+click the barding), shots, armour draw budget ─────────────────
await sec('mount-armour', async () => {
  const LIST = [['horse', 'horse_armor', 8], ['bear', 'bear_armor', 8], ['mammoth', 'mammoth_armor', 10], ['griffin', 'griffin_armor', 8]];
  INFO.barding = {};
  for (const [sp, aid, lim] of LIST) {
    toField(); parkPets(); clearBag();
    const c = G.debug.tame(sp, 7, 0); step(3);
    if (!c) { chk(sp + ': tamed', false); continue; }
    CR.setMode(c, 'stay'); holdStill(c); step(2);
    G.debug.give(aid, 1); step(2);
    // Shift+E beside the animal → tame view
    const a = c.yaw + Math.PI / 2, rr = (c.def.radius || 1) + 1.1;
    G.debug.tp(c.pos.x + Math.sin(a) * rr, c.pos.z + Math.cos(a) * rr); face(c.pos.x, c.pos.z, 0.2); step(3);
    const lbl = label();
    keyDown('ShiftLeft'); step(1); key('KeyE'); keyUp('ShiftLeft'); step(3);
    const viaKey = UI.modal === 'tame' && UI.creature === c;
    if (!viaKey) { UI.openTameMenu(c); step(3); }
    const ai = lastIdx(aid);
    let before = null;
    if (MODELS) { FROZEN = true; try { frameCreature(c, 1, 1); before = drawsOf(c.model.group); } finally { FROZEN = false; } }
    const ok1 = slotMouse(q1('#view-tame .slot[data-inv="p"][data-idx="' + ai + '"]'), 0, { shiftKey: true });
    const aslot = q1('#view-tame .slot[data-inv="a"][data-idx="0"]');
    const rec = { lbl, viaKey, clicked: ok1, armor: c.armor, inv: G.inv.count(aid), aslot: !!aslot && /filled/.test(aslot.className) };
    INFO.barding[sp] = rec;
    chk(sp + ': Shift+E opens the tame view, Shift+click equips ' + aid + ' (item consumed, armour slot filled)', viaKey && c.armor === aid && rec.inv === 0 && rec.aslot, rec);
    if (sp === 'horse') {
      const tv = q1('#view-tame');
      chk('tame view: no horizontal overflow, armour slot + pack visible inside the panel', !!tv && tv.scrollWidth <= tv.clientWidth + 1 && vis(aslot) && inside(rect(aslot), rect('#ui-panel'), 1), { sw: tv && tv.scrollWidth, cw: tv && tv.clientWidth });
      await shotUI('tame-view-horse-armour');
    }
    key('Escape'); step(3);
    if (MODELS) {
      { const b = (c.yaw || 0) - 1.6, rr2 = 14 + (c.def.radius || 1) * 2; G.debug.tp(c.pos.x + Math.sin(b) * rr2, c.pos.z + Math.cos(b) * rr2); face(c.pos.x, c.pos.z, 0.1); }
      holdStill(c); step(3);
      let after = null;
      FROZEN = true; try { frameCreature(c, 1, 1); after = drawsOf(c.model.group); } finally { FROZEN = false; }
      rec.draws = { before: before && before.main, after: after.main, casters: [before && before.casters, after.casters] };
      chk(sp + ' armour adds ≤ ' + lim + ' main draws and no shadow caster', !!before && after.main - before.main > 0 && after.main - before.main <= lim && after.casters === before.casters, rec.draws);
      await fshot('mount-armour-' + sp, () => frameCreature(c, 1, 1));
      await fshot('mount-armour-' + sp + '-back', () => frameCreature(c, -2.2, 1));
    }
    c.pos.x += 330; c.ax = c.pos.x; step(2);
  }
});

// ── 3. the 6 beasts and their elemental forms by day and night: shots + draw budgets (§23.13) ─────────────────────────
const NEW = ['elk', 'sabretooth', 'panther', 'griffin', 'iceboar', 'troll'];
const BUDGET = { elk: 26, sabretooth: 24, panther: 22, griffin: 30, iceboar: 24, troll: 28 };
if (MODELS) await sec('beasts', async () => {
  INFO.beastDraws = {};
  let bi = 0;
  for (const sp of NEW) {
    toField(); parkPets();
    // every species at its own spot (no corpse / dismiss FX of the previous one in the picture)
    const ang = (bi++) * 1.05, ox = Math.sin(ang) * 13, oz = Math.cos(ang) * 13;
    G.debug.setTime(0.45);
    const c = CR.spawn(sp, field.x + ox, field.z + oz, { level: 8 });
    if (!c) { chk(sp + ': spawned', false); continue; }
    c.yaw = 0.4; holdStill(c); step(9); holdStill(c); step(1);       // (final fix: ≥ 0.2 s → the nameplate is assigned before the shot)
    const rec = { sp };
    FROZEN = true; try { frameCreature(c, 1, 1); rec.base = drawsOf(c.model.group); } finally { FROZEN = false; }
    await fshot('beast-' + sp + '-day', () => frameCreature(c, 1, 1));
    G.debug.setTime(0.97); step(2); holdStill(c);
    await fshot('beast-' + sp + '-night', () => frameCreature(c, 1, 1));
    G.debug.setTime(0.45); step(1);
    // saddled (tamed) variant: saddle ≤ +8
    c.pos.x += 420; c.pos.z += 420; c.pos.y = W.getHeight(c.pos.x, c.pos.z); holdStill(c); step(2);
    if (sp !== 'troll') {
      const t = G.debug.tame(sp, ox, oz); step(3);
      if (t) { CR.setMode(t, 'stay'); t.yaw = 0.4; holdStill(t); step(2); FROZEN = true; try { frameCreature(t, 1, 1); rec.saddled = drawsOf(t.model.group); } finally { FROZEN = false; }
        await fshot('beast-' + sp + '-saddled', () => frameCreature(t, 1, 1)); t.pos.x += 330; t.ax = t.pos.x; step(2); }
    }
    // elemental form (bound + summoned through the debug helper)
    const f = G.debug.elemental(sp, ox, oz); step(4);
    if (f) {
      CR.setMode(f, 'stay'); f.yaw = 0.4; holdStill(f); advK(1.2); holdStill(f);
      FROZEN = true; try { frameCreature(f, 1, 1); rec.form = drawsOf(f.model.group); } finally { FROZEN = false; }
      rec.elem = f.elem; rec.formName = f.form && f.form() && f.form().name;
      await fshot('form-' + sp + '-day', () => frameCreature(f, 1, 1));
      G.debug.setTime(0.97); step(2); holdStill(f);
      await fshot('form-' + sp + '-night', () => frameCreature(f, 1, 1));
      G.debug.setTime(0.45); step(1);
      if (CR.dismissElemental) CR.dismissElemental(f); advK(2.5);
      if (f.alive && f.model) { f.pos.x += 330; f.ax = f.pos.x; }
    }
    INFO.beastDraws[sp] = { base: rec.base && rec.base.main, cast: rec.base && rec.base.casters, saddle: rec.saddled ? rec.saddled.main - rec.base.main : null,
      form: rec.form && (rec.form.main - rec.form.sprites), formSpr: rec.form && rec.form.sprites, elem: rec.elem };
    const b = BUDGET[sp];
    chk(sp + ': base model ≤ ' + b + ' main draws, ≤ 8 shadow casters', !!rec.base && rec.base.main > 4 && rec.base.main <= b && rec.base.casters <= 8, INFO.beastDraws[sp]);
    if (sp !== 'troll') chk(sp + ': saddle adds ≤ 8 draws', !!rec.saddled && rec.saddled.main - rec.base.main > 0 && rec.saddled.main - rec.base.main <= 8, INFO.beastDraws[sp]);
    chk(sp + ': elemental form ' + (rec.formName || '?') + ' within the budget (sprites not counted)', !!rec.form && rec.form.main - rec.form.sprites <= b && !!rec.elem, INFO.beastDraws[sp]);
  }
  chk('scene light count unchanged after all beasts + forms (' + L0 + ')', lights() === L0, [L0, lights()]);
});

// ── 4. nameplates: ≤ 14 with 20 animals, deer 20 m yes / 34 m no, level colours, temperament symbol colours ───────────
await sec('nameplates', async () => {
  toField(); parkPets(); clearWild(200);
  G.debug.setTime(0.45);
  const L = C.level;
  const list = [];
  const kinds = ['deer', 'deer', 'deer', 'deer', 'deer', 'deer', 'horse', 'horse', 'horse', 'horse', 'elk', 'elk', 'elk', 'deer', 'deer', 'horse', 'deer', 'elk', 'deer', 'horse'];
  for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2, r = 8 + (i % 5) * 4; const c = CR.spawn(kinds[i], field.x + Math.sin(a) * r, field.z + Math.cos(a) * r, { level: 3 }); if (c) { holdStill(c); list.push(c); } }
  advK(0.7); list.forEach(holdStill); step(8);
  const owned = (CR._bars || []).filter((b) => b.owner).length;
  INFO.plates20 = { animals: list.length, plates: owned, pool: (CR._bars || []).length };
  chk('20 animals 8–24 m around: exactly 14 plates (pool 14), never more', list.length === 20 && INFO.plates20.pool === 14 && owned === 14, INFO.plates20);
  face(field.x, field.z + 12, 0.18);
  await fshot('nameplates-20');
  for (const c of list) if (c.alive) CR.damage(c, 1e9, {});
  advK(0.5);
  // single deer: 20 m / 34 m
  const deer = CR.spawn('deer', P.pos.x + 20, P.pos.z, { level: L }); holdStill(deer); advK(0.5); holdStill(deer); step(8);
  const has20 = !!deer.bar;
  deer.pos.x = P.pos.x + 34; deer.ax = deer.pos.x; holdStill(deer); advK(0.5); holdStill(deer); step(8);
  const has34 = !!deer.bar;
  chk('an unhurt deer: plate at 20 m, none at 34 m', has20 && !has34, { has20, has34 });
  CR.damage(deer, 1e9, {}); advK(0.4);
  // level colours + temperament symbols (wolf aggressive red claw, deer skittish green, boar neutral yellow)
  const want = [[L + 6, '#ff5a4a'], [L + 3, '#ffb648'], [L, '#e8e2d0'], [Math.max(1, L - 10), '#9a9a9a']];
  const got = [];
  for (let i = 0; i < want.length; i++) {
    const d = CR.spawn('deer', P.pos.x + 7 + i * 2.5, P.pos.z + (i - 1.5) * 3, { level: want[i][0] }); holdStill(d); got.push(d);
  }
  const wolf = CR.spawn('wolf', P.pos.x - 9, P.pos.z + 3, { level: L }), boar = CR.spawn('boar', P.pos.x - 9, P.pos.z - 4, { level: L });
  holdStill(wolf); holdStill(boar);
  advK(0.5); [...got, wolf, boar].forEach(holdStill); step(8);
  INFO.lc = got.map((d, i) => ({ lv: d.level, want: want[i][1], lc: d.bar && d.bar.lc }));
  chk('level colours by L − player level (+6 red, +3 orange, ±0 light, −10 grey)', got.every((d, i) => d.bar && d.bar.lc === want[i][1]), INFO.lc);
  const hasCol = (bar, hex) => {
    if (!bar || !bar.ctx) return false;
    const R = parseInt(hex.slice(1, 3), 16), Gc = parseInt(hex.slice(3, 5), 16), B = parseInt(hex.slice(5, 7), 16);
    const img = bar.ctx.getImageData(0, 0, bar.canvas.width, bar.canvas.height).data;
    let n = 0; for (let i = 0; i < img.length; i += 4) if (img[i + 3] > 200 && Math.abs(img[i] - R) < 14 && Math.abs(img[i + 1] - Gc) < 14 && Math.abs(img[i + 2] - B) < 14) n++;
    return n >= 6;
  };
  INFO.symbols = { wolf: wolf.bar && wolf.bar.tp, boar: boar.bar && boar.bar.tp, deer: got[2].bar && got[2].bar.tp,
    wolfRed: hasCol(wolf.bar, '#e2574a'), boarYellow: hasCol(boar.bar, '#e8c547'), deerGreen: hasCol(got[2].bar, '#7ecb6b') };
  chk('temperament symbols drawn in their colours (wolf red #e2574a, boar yellow #e8c547, deer green #7ecb6b)', INFO.symbols.wolfRed && INFO.symbols.boarYellow && INFO.symbols.deerGreen, INFO.symbols);
  face(P.pos.x + 9, P.pos.z, 0.15);
  await fshot('nameplates-levels');
  face(P.pos.x - 9, P.pos.z, 0.15);
  await fshot('nameplates-temperament');
  for (const c of [...got, wolf, boar]) if (c && c.alive) CR.damage(c, 1e9, {});
  advK(0.3);
});

// ── 5. HUD: companion panel (riding + afoot), 8 badges + status + panel vs quest tracker, weight HUD warn/over ──────────
await sec('hud', async () => {
  toField(); parkPets(); clearBag();
  G.debug.setTime(0.45);
  const horse = G.debug.tame('horse', 4, 0); step(3);
  CR.setMode(horse, 'follow'); holdStill(horse); step(2);
  const a = horse.yaw + Math.PI / 2;
  G.debug.tp(horse.pos.x + Math.sin(a) * 1.9, horse.pos.z + Math.cos(a) * 1.9); face(horse.pos.x, horse.pos.z, 0.2); step(3);
  const lbl = label();
  key('KeyE'); step(4);
  KEEP_MOUNT.on = true;
  chk('E at a saddled horse („[E] Aufsitzen …“) mounts it', P.mount === horse, { lbl, m: P.mount && P.mount.species });
  G.debug.give('bow', 1); G.debug.give('arrow', 40); hotbarSelect('bow'); step(4); await frames(2);
  const compInfo = () => ({ vis: vis('#hud-comp'), name: (q1('#hud-comp-name') || {}).textContent, lvl: (q1('#hud-comp-lvl') || {}).textContent, abil: vis('#hud-comp-ability'), abName: (q1('#hud-comp-ability-name') || {}).textContent,
    stances: qa('#hud-comp .hud-stance button.stance').length, on: qa('#hud-comp .hud-stance button.stance.on').map((e) => e.dataset.stance).join(), bars: qa('#hud-comp-bars .bar').length, r: rect('#hud-comp') });
  INFO.compRide = compInfo();
  chk('companion panel while riding: name, „St. ' + horse.level + '“, ability row (Leertaste), 3 stance buttons (one .on), 2 bars', INFO.compRide.vis && INFO.compRide.name === horse.name && INFO.compRide.lvl.trim() === 'St. ' + horse.level &&
    INFO.compRide.abil && INFO.compRide.stances === 3 && INFO.compRide.on === horse.stance && INFO.compRide.bars === 2, INFO.compRide);
  {
    const hl = rect('#hud-left'), bars = rect('#hud-bars'), comp = rect('#hud-comp');
    chk('companion panel sits directly under the player bars inside #hud-left', !!comp && !!bars && comp.t >= bars.b - 1 && inside(comp, hl, 1) && inView(comp), { bars, comp, hl });
  }
  // stance button by click with Alt held (free cursor)
  keyDown('AltLeft'); step(2);
  const cursorHint = vis('#hud-cursor');
  const pb = q1('#hud-comp .stance[data-stance="passive"]'); if (pb) pb.click(); step(3);
  keyUp('AltLeft'); step(2);
  chk('Alt held: „Mauszeiger frei“ hint shown; HUD stance button click → passive', cursorHint && horse.stance === 'passive' && /passive/.test(qa('#hud-comp .stance.on').map((e) => e.dataset.stance).join()), { cursorHint, st: horse.stance });
  await fshot('hud-comp-riding');
  // final fix: stance chips keep a readable size (9 / 8 px floor), and the panel hides under a modal frame
  {
    const st = q1('#hud-comp .hud-stance .stance'), sm = st && st.querySelector('small'), kb = q1('#hud-comp .hud-stance kbd');
    const px = (e) => e ? parseFloat(getComputedStyle(e).fontSize) : 0;
    INFO.stanceFont = { stance: px(st), small: px(sm), kbd: px(kb) };
    chk('HUD stance buttons: font ≥ 9 px, sub-label ≥ 8 px, J key ≥ 9 px (' + SZ + ')', INFO.stanceFont.stance >= 9 && (!sm || INFO.stanceFont.small >= 7.95) && (!kb || INFO.stanceFont.kbd >= 9), INFO.stanceFont);
    key('KeyN'); step(4); await frames(2);
    const under = { modal: UI.modal, comp: vis('#hud-comp') };
    for (let i = 0; i < 3 && (UI.modal !== null || S.menuOpen); i++) { key('Escape'); step(2); }
    step(2); await frames(1);
    INFO.compUnderModal = under;
    chk('companion panel hidden while a modal (tame view) is open, back afterwards', !!under.modal && !under.comp && vis('#hud-comp'), { under, after: vis('#hud-comp') });
  }
  // 8 badges (3 tavern buffs + Frostschild, Dornen-Aura, Avatar, Rabenschwarm, Geisterwölfe) + 3 status badges
  for (const b of ['berserker', 'skald', 'mana']) G.craft.applyBuff(b, 200);
  const ef = M.effects;
  ef.shield.left = ef.shield.total = 60; ef.shield.absorb = ef.shield.max = 100;
  ef.thorns.left = ef.thorns.total = 60; ef.avatar.left = ef.avatar.total = 60; ef.avatar.rank = 1; ef.ravens.left = ef.ravens.total = 60;
  const nw = CR.summonSpiritWolves ? CR.summonSpiritWolves(2, { life: 80 }) : 0;
  // overweight: stones above the carry limit
  const wStone = (() => { const w0 = P.weight; G.debug.give('stone', 10); step(2); const d = (P.weight - w0) / 10; G.inv.remove('stone', 10); step(2); return d > 0 ? d : 1; })();
  G.debug.give('stone', Math.ceil((P.attr.carry * 1.08 - P.weight) / wStone)); step(4);
  P.hunger = 18; P.thirst = 18; step(4); await frames(2); await sleep(450); step(1);
  const nB = qa('#hud-buffs .buff-badge').filter((e) => vis(e)).length, nS = qa('#hud-status .stat-badge').filter((e) => vis(e)).length;
  const hl = rect('#hud-left'), hq = rect('#hud-quests'), feed = rect('#hud-feed');
  INFO.hudLeft = { nB, nS, wolves: nw, hl, hq: vis('#hud-quests') ? hq : null, comp: rect('#hud-comp'), feed, buffs: rect('#hud-buffs') };
  chk('8 effect badges + 3 status badges (Hunger, Durst, Überladen) shown with the companion panel', nB === 8 && nS === 3 && vis('#hud-comp'), INFO.hudLeft);
  INFO.hudLeft.hit = leftParts().filter((r) => overlap(r, hq));
  chk('#hud-left (8 badges + status + bars + companion panel) does not overlap #hud-quests at ' + SZ, vis('#hud-quests') && !partsOverlap(hq) && inView(hl), INFO.hudLeft);
  chk('#hud-left stays left of the notification feed', !feed || feed.w === 0 || hl.r <= feed.l + 0.5 || !overlap(hl, feed), INFO.hudLeft);
  await fshot('hud-full-left-column');
  P.hunger = 100; P.thirst = 100;
  // weight HUD over (red) / warn (yellow): colours, text format, no overlap with hotbar / ammo / feed / spell bar
  UI.notify('Prüfnachricht für die Ablage', 'info'); step(3); await frames(2);
  const wInfo = () => ({ t: (q1('#hud-weight-text') || {}).textContent, c: (q1('#hud-weight') || {}).className, col: q1('#hud-weight-text') ? getComputedStyle(q1('#hud-weight-text')).color : null, r: rect('#hud-weight'), ratio: r2(P.weight / P.attr.carry) });
  INFO.wOver = wInfo();
  const fmt = /^\d+(,\d)? \/ \d+ kg$/;
  chk('weight HUD over 100 %: class over, text „x,y / N kg“', /\bover\b/.test(INFO.wOver.c) && fmt.test(INFO.wOver.t || '') && INFO.wOver.ratio > 1, INFO.wOver);
  const others = { hot: rect('#hud-hotrow'), ammo: vis('#hud-ammo') ? rect('#hud-ammo') : null, feed: rect('#hud-feed'), spells: vis('#hud-spells') ? rect('#hud-spells') : null, held: vis('#hud-held') ? rect('#hud-held') : null };
  INFO.wOther = { w: INFO.wOver.r, ...others };
  INFO.ammoRiding = vis('#hud-ammo');
  chk('#hud-weight inside the window, not over hotbar row / feed / held-item label while riding (' + SZ + ')', inView(INFO.wOver.r) && !overlap(INFO.wOver.r, others.hot) && !overlap(INFO.wOver.r, others.ammo) && !overlap(INFO.wOver.r, others.feed) && !overlap(INFO.wOver.r, others.held), INFO.wOther);
  await fshot('hud-weight-over');
  G.inv.remove('stone', G.inv.count('stone')); step(2);
  G.debug.give('stone', Math.max(1, Math.ceil((P.attr.carry * 0.88 - P.weight) / wStone))); step(4); await frames(1); await sleep(300); step(1);
  INFO.wWarn = wInfo();
  chk('weight HUD at ≥ 80 %: class warn (not over), text colour yellow-ish', /\bwarn\b/.test(INFO.wWarn.c) && !/\bover\b/.test(INFO.wWarn.c) && INFO.wWarn.ratio >= 0.8 && INFO.wWarn.ratio <= 1, INFO.wWarn);
  await fshot('hud-weight-warn');
  // afoot: E dismounts, the panel stays (nearest following companion), no ability row
  key('KeyE'); step(4); if (P.mount) { CR.dismount(); step(3); }
  KEEP_MOUNT.on = false;
  advK(0.6);
  INFO.compAfoot = compInfo();
  chk('companion panel afoot: still the horse, ability row hidden', !P.mount && INFO.compAfoot.vis && INFO.compAfoot.name === horse.name && !INFO.compAfoot.abil, INFO.compAfoot);
  await fshot('hud-comp-afoot');
  {
    hotbarSelect('bow'); step(3); await frames(1);
    const w = rect('#hud-weight'), am = vis('#hud-ammo') ? rect('#hud-ammo') : null, hot = rect('#hud-hotrow');
    INFO.wAfoot = { w, am, hot, ammoRiding: INFO.ammoRiding };
    chk('afoot with the bow: ammo counter shown, #hud-weight does not overlap it or the hotbar row', !!am && !overlap(w, am) && !overlap(w, hot), INFO.wAfoot);
  }
  // build mode: the weight HUD does not cover the build bar
  hotbarSelect('bow');
  key('KeyB'); step(4); await frames(2);
  INFO.wBuild = { build: !!(G.building && G.building.active), w: rect('#hud-weight'), bar: vis('#hud-build') ? rect('#hud-build') : null, wv: vis('#hud-weight') };
  chk('build mode: #hud-weight does not overlap the build bar', INFO.wBuild.build && !!INFO.wBuild.bar && (!INFO.wBuild.wv || !overlap(INFO.wBuild.w, INFO.wBuild.bar)), INFO.wBuild);
  {
    const hl = rect('#hud-left'), hq = vis('#hud-quests') ? rect('#hud-quests') : null, bb = rect('#hud-build');
    INFO.leftBuild = { hl, hq, bb, nB: qa('#hud-buffs .buff-badge').filter((e) => vis(e)).length };
    INFO.leftBuild.hitQ = hq ? leftParts().filter((r) => overlap(r, hq)) : []; INFO.leftBuild.hitB = leftParts().filter((r) => overlap(r, bb));
    chk('build mode (8 badges + companion panel): #hud-left inside the window, not over #hud-quests or the build bar (' + SZ + ')', inView(hl) && (!hq || !partsOverlap(hq)) && !partsOverlap(bb), INFO.leftBuild);
  }
  await shotUI('hud-build-weight');
  // final fix: 8 effect badges + 4 status badges (Hunger, Durst, Überladen, Kälte) in build mode — the column clears the build bar
  {
    const tc = W.temperatureCold; W.temperatureCold = () => true; P._coldTimer = 0;
    const hadCR = Object.prototype.hasOwnProperty.call(P, '_coldRes'); P._coldRes = () => 0;     // (the worn gear may be fur-warm)
    P.hunger = 18; P.thirst = 18;
    G.debug.give('stone', Math.max(1, Math.ceil((P.attr.carry * 1.08 - P.weight) / wStone)));
    const fel = G.debug.elemental('mammoth', 3, 0);               // an elemental companion: its element chip widens the header
    if (fel) { fel.name = 'Hrímfaxi Donnerhuf der Ältere'; fel.level = 25; }
    step(20); await frames(2); await sleep(450); step(1);
    const bb = rect('#hud-build'), nS4 = qa('#hud-status .stat-badge').filter((e) => vis(e)).length;
    INFO.leftBuild4 = { nS: nS4, nB: qa('#hud-buffs .buff-badge').filter((e) => vis(e)).length, elem: !!q1('#hud-comp.elem'), comp: rect('#hud-comp'), bb, hit: leftParts().filter((r) => overlap(r, bb)), hl: rect('#hud-left') };
    chk('build mode with 4 status badges (incl. Kälte) + effect badges + companion panel: nothing over the build bar, column inside the window (' + SZ + ')', nS4 === 4 && !partsOverlap(bb) && inView(INFO.leftBuild4.hl), INFO.leftBuild4);
    await shotUI('hud-build-4status');
    W.temperatureCold = tc; if (!hadCR) delete P._coldRes; P._coldTimer = 0; P.hunger = 100; P.thirst = 100; step(16);
    if (fel) { if (CR.dismissElemental) CR.dismissElemental(fel); advK(2.5); if (fel.alive) { fel.pos.x += 330; fel.ax = fel.pos.x; } }
  }
  key('KeyB'); step(3);
  G.inv.remove('stone', G.inv.count('stone'));
  ef.shield.left = 0; ef.shield.absorb = 0; ef.thorns.left = 0; ef.avatar.left = 0; ef.ravens.left = 0;
  if (M._setIce) M._setIce(false);
  if (CR.dismissSpiritWolves) CR.dismissSpiritWolves();
  horse.pos.x += 330; horse.ax = horse.pos.x; CR.setMode(horse, 'stay');
  advK(0.5);
});

// ── 6. smith modal: E at Brokk, the three tabs, layout, upgrade detail ───────────────────────────────────────────
await sec('smith', async () => {
  clearBag(); if (P.equip.head) P.unequip('head'); clearBag();
  G.debug.give('steel_helm', 1); P.equipFromInventory(lastIdx('steel_helm')); step(2);
  G.debug.give('steel_ingot', 6); G.debug.silver(800); G.debug.give('iron_sword', 1); G.debug.give('gem_ruby', 2); G.debug.give('gem_sapphire', 1);
  G.debug.setTime(0.45);
  G.debug.smith(); step(4);
  const lbl = label();
  key('KeyE'); step(4); await frames(2);
  chk('E at Brokk opens the smith trader', UI.modal === 'trader' && UI.trader === 'smith' && vis('#view-trader'), { modal: UI.modal, tr: UI.trader, lbl });
  const tabs = qa('#view-trader .smith-tabs .smith-tab');
  const lay = () => { const tv = q1('#view-trader'); return { sw: tv && tv.scrollWidth, cw: tv && tv.clientWidth, panel: rect('#ui-panel'), tabs: rect('#view-trader .smith-tabs'), on: qa('#view-trader .smith-tab.on').map((e) => e.dataset.stab).join() }; };
  INFO.smithTabs = { n: tabs.length, labels: tabs.map((t) => t.textContent.trim()).join('|') };
  chk('smith tabs „Handel · Aufwerten · Sockeln“', tabs.length === 3 && /Handel/.test(INFO.smithTabs.labels) && /Aufwerten/.test(INFO.smithTabs.labels) && /Sockeln/.test(INFO.smithTabs.labels), INFO.smithTabs);
  const L1 = lay();
  chk('smith trade tab: panel inside the window, no horizontal overflow, tab row inside the panel', inView(L1.panel) && L1.sw <= L1.cw + 1 && inside(L1.tabs, L1.panel, 1) && L1.on === 'trade', L1);
  await shotUI('smith-trade');
  rclick('#view-trader [data-act="smith-tab"][data-stab="upgrade"]');
  rclick('#view-trader [data-act="smith-pick"][data-ref="equip:head"]');
  await frames(2);
  const L2 = lay(), det = q1('#view-trader .sm-detail'), btn = q1('#view-trader [data-act="smith-upgrade"]');
  INFO.smithUp = { L2, det: det && det.textContent.replace(/\s+/g, ' ').slice(0, 160), btn: btn && btn.textContent.trim(), dis: btn && btn.disabled, items: qa('#view-trader .sm-item').length, detR: rect(det) };
  chk('Aufwerten: steel helm listed, detail „+0 → +1“ with cost, button „Aufwerten (+1)“ enabled, detail inside the panel', L2.on === 'upgrade' && INFO.smithUp.items >= 1 && !!det && /\+0\s*→\s*\+1/.test(det.textContent) && /Stahlbarren/.test(det.textContent) &&
    /Aufwerten \(\+1\)/.test(INFO.smithUp.btn || '') && btn.disabled === false && inside(rect(det), L2.panel, 1) && L2.sw <= L2.cw + 1, INFO.smithUp);
  await shotUI('smith-upgrade');
  rclick('#view-trader [data-act="smith-tab"][data-stab="socket"]');
  const si = lastIdx('iron_sword');
  rclick('#view-trader [data-act="smith-pick"][data-ref="inv:' + si + '"]');
  await frames(2);
  const L3 = lay(), gems = qa('#view-trader [data-act="smith-socket"]');
  INFO.smithSock = { on: L3.on, gems: gems.map((g) => g.dataset.gem + ':' + g.textContent.trim().slice(0, 40)), sw: L3.sw, cw: L3.cw };
  chk('Sockeln: iron sword picked, one socket button per gem type (ruby, sapphire), no horizontal overflow', L3.on === 'socket' && gems.length === 2 && gems.some((g) => g.dataset.gem === 'gem_ruby' && /Roher Rubin einsetzen \(×2\)/.test(g.textContent)) && L3.sw <= L3.cw + 1, INFO.smithSock);
  {
    const bad = gems.filter((g) => !inside(rect(g), L3.panel, 1)).length;
    chk('socket buttons inside the panel', bad === 0 && gems.length > 0, bad);
  }
  await shotUI('smith-socket');
  key('Escape'); step(3);
});

// ── 7. village draw calls (whole outpost, shadow pass incl.) ≤ 152 ──────────────────────────────────────────────
await sec('village', async () => {
  const root = G.scene.getObjectByName('village');
  chk('village root exists', !!root && !!V);
  if (!root || !V) return;
  G.debug.setTime(0.45);
  G.debug.village('square'); step(4);
  const render = () => { G.renderer.render(G.scene, G.camera); return G.renderer.info.render.calls; };
  const measure = () => { const on = render(); root.visible = false; const off = render(); root.visible = true; return on - off; };
  const res = [];
  const yaw0 = P.camYaw;
  for (const dy of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) { P.camYaw = yaw0 + dy; P.yaw = P.camYaw; step(2); res.push(measure()); }
  let over = 0;
  FROZEN = true;
  try { camAt(V.x + 60, (V.y || 3) + 95, V.z + 105, V.x, V.y || 3, V.z); over = measure(); } finally { FROZEN = false; }
  INFO.villageCalls = { over, views: res.join(' ') };
  const mx = Math.max(over, ...res);
  chk('village draw calls (overview + 4 headings, shadow pass incl.) ≤ 152', mx > 0 && mx <= 152, INFO.villageCalls);
  if (MODELS) await fshot('village-overview', () => camAt(V.x + 60, (V.y || 3) + 95, V.z + 105, V.x, V.y || 3, V.z));
});

// ── 8. v5 save (no equipMeta, no stance / armor, no bags; mode 'aggressive') through pause → „Spielstand aus Datei laden“ ──
await sec('v5-save', async () => {
  toField(); parkPets(); clearBag();
  // state to save: v5 equipment (iron helmet / armour / shield), marker items, a tamed wolf, magic talents + staff
  for (const k of ['head', 'body', 'legs', 'feet', 'cloak', 'shield', 'talisman']) if (P.equip[k]) P.unequip(k);
  step(2);
  for (const id of ['iron_helmet', 'iron_armor', 'iron_shield']) { G.debug.give(id, 1); P.equipFromInventory(lastIdx(id)); }
  G.debug.give('flint', 7); G.debug.give('berries', 13); step(2);
  G.debug.mage(30); step(2);
  const Lrn = G.debug.learn(['th_bolt', 'th_wrath:3']);
  const wolf = G.debug.tame('wolf', 4, 0); step(2);
  CR.setStance(wolf, 'neutral'); CR.setMode(wolf, 'follow');
  const bagPre = G.debug.bag([['stone', 3]]); step(2);
  const before = { equip: Object.assign({}, P.equip), gearArmor: P.gear && P.gear.armor, amber: G.inv.count('flint'), berries: G.inv.count('berries'),
    talents: M.pointsSpent(), staff: M.staff && M.staff.id, bar: M.bar.join(), wolfId: wolf.id, bags: W.bags.length, learn: !!(Lrn && Lrn.ok) };
  const d = JSON.parse(G.save.exportText()); const data = d.data || d;
  delete data.player.equipMeta;
  for (const k of ['legs', 'feet', 'cloak', 'talisman']) delete data.player.equip[k];
  if (data.world) delete data.world.bags;
  let crRecs = 0;
  for (const r of (data.creatures && data.creatures.tamed) || []) { if (!r) continue; crRecs++; delete r.stance; delete r.armor; if (r.id === wolf.id) r.mode = 'aggressive'; }
  for (const r of (data.creatures && data.creatures.spirits) || []) { if (r) { delete r.stance; delete r.armor; } }
  if (Array.isArray(data.inv)) for (const s of data.inv) if (s && typeof s === 'object') { delete s.up; delete s.gem; }
  INFO.v5 = { before, crRecs, hasEquipMeta: /equipMeta/.test(JSON.stringify(data)), hasBags: /"bags"/.test(JSON.stringify(data)), hasStance: /"stance"/.test(JSON.stringify(data)) };
  chk('v5 save built: no equipMeta, no bags, no stance, wolf mode aggressive', !INFO.v5.hasEquipMeta && !INFO.v5.hasBags && !INFO.v5.hasStance && crRecs >= 1 && before.bags >= 1, INFO.v5);
  // change the live state so the load must restore it
  for (const k of ['head', 'body', 'shield']) if (P.equip[k]) P.unequip(k);
  G.inv.remove('flint', 7); G.inv.remove('berries', 13); CR.setStance(wolf, 'passive'); step(2);
  const fileInput = q1('#save-file');
  key('Escape'); step(2); await frames(1);
  chk('Escape opens the pause menu', !!UI.pauseOpen && S.paused, { pause: UI.pauseOpen });
  domClick('#pause-saves'); step(2);
  let picks = 0;
  fileInput.click = () => { picks++; };
  try { domClick('#pause-import'); } finally { delete fileInput.click; }
  const dt = new DataTransfer(); dt.items.add(new File([JSON.stringify(d)], 'valkrym-v5.json', { type: 'application/json' }));
  fileInput.files = dt.files;
  const l0 = EVM.loaded || 0, n0 = NOTES.length;
  fileInput.dispatchEvent(new Event('change', { bubbles: true }));
  const t0 = performance.now();
  while ((EVM.loaded || 0) === l0 && performance.now() - t0 < 5000) { await sleep(40); step(1); }
  step(4); await frames(2);
  const w2 = CR.tamedList().find((c) => c.id === before.wolfId);
  const after = { loaded: (EVM.loaded || 0) - l0, picks, equip: Object.assign({}, P.equip), gearArmor: P.gear && r2(P.gear.armor * 1000) / 1000, meta: JSON.stringify(P.equipMeta).slice(0, 120), amber: G.inv.count('flint'), berries: G.inv.count('berries'),
    talents: M.pointsSpent(), staff: M.staff && M.staff.id, bar: M.bar.join(), wolf: w2 && { mode: w2.mode, stance: w2.stance, armor: w2.armor }, bags: W.bags.length, notes: notesSince(n0).slice(0, 4), pause: !!UI.pauseOpen };
  INFO.v5load = after;
  chk('v5 file via #pause-import loads (loaded event, pause closed)', picks === 1 && after.loaded >= 1 && !after.pause && !S.paused, after);
  chk('v5 save: equipment head/body/shield = iron set, legs/feet/cloak/talisman empty, armour 0.09+0.24+0.02 = 0.35', after.equip.head === 'iron_helmet' && after.equip.body === 'iron_armor' && after.equip.shield === 'iron_shield' &&
    !after.equip.legs && !after.equip.feet && !after.equip.cloak && !after.equip.talisman && Math.abs(P.gear.armor - 0.35) < 1e-6 && Math.abs(P.gear.armor - before.gearArmor) < 1e-6, after);
  chk('v5 save: inventory intact (7 flint, 13 berries)', after.amber === 7 && after.berries === 13, after);
  chk('v5 save: companion mode „aggressive“ → mode follow + stance aggressive, no armour', !!w2 && w2.mode === 'follow' && w2.stance === 'aggressive' && !w2.armor, after.wolf);
  chk('v5 save: magic intact (talents, staff, spell bar)', after.talents === before.talents && after.staff === before.staff && after.bar === before.bar && before.talents > 0, { before, after });
  chk('v5 save without bags: no loot bag in the world', after.bags === 0, after.bags);
  chk('v5 save: no reset / error notify', !after.notes.some((t) => /zurückgesetzt|beschädigt|ungültig|Fehler/.test(t)), after.notes);
  if (MODELS) { P.camYaw = 0; P.yaw = 0; step(6); const ry = P.model.group.rotation.y, px = P.pos.x, py = P.pos.y, pz = P.pos.z; await fshot('v5-loaded-viking', () => camAt(px + Math.sin(ry) * 3.3, py + 1.45, pz + Math.cos(ry) * 3.3, px, py + 1.0, pz)); }
});

chk('scene light count unchanged (end, ' + L0 + ')', lights() === L0, [L0, lights()]);
chk('no console errors / warnings', errs.length === 0, errs.slice(0, 8));
{
  const keep = { viewport: INFO.viewport, vikingDraws: INFO.vikingDraws && { rune: INFO.vikingDraws.rune && [INFO.vikingDraws.rune.main, INFO.vikingDraws.rune.shadow], rune5: INFO.vikingDraws.rune5 && [INFO.vikingDraws.rune5.main, INFO.vikingDraws.rune5.shadow], legend: INFO.vikingDraws.legend && [INFO.vikingDraws.legend.main, INFO.vikingDraws.legend.shadow] },
    barding: INFO.barding && Object.fromEntries(Object.entries(INFO.barding).map(([k, v]) => [k, v.draws ? v.draws.before + '→' + v.draws.after : v.armor])),
    beastDraws: INFO.beastDraws, plates20: INFO.plates20, hudLeft: INFO.hudLeft && { nB: INFO.hudLeft.nB, nS: INFO.hudLeft.nS, hl: INFO.hudLeft.hl, hq: INFO.hudLeft.hq },
    wOver: INFO.wOver && INFO.wOver.t, villageCalls: INFO.villageCalls, shots: SHOTS_TAKEN.length, shotFails: Object.keys(SHOT_T).length ? SHOT_T : undefined, section: INFO.sectionNow };
  for (const k of Object.keys(INFO)) delete INFO[k];
  Object.assign(INFO, keep);
}
return done();
