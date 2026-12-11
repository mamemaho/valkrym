// G10 — v5 scholar, portal, items, loot (CONTRACT §22.19 g10, §22.12–§22.16): Runen-Gelehrter + Runenportal in Kattegat (layout,
// collision, prompts, E → scholar dialog / dungeon tab), respec cost ladder 100/300/500/1000/1000 with the armed second click,
// staff engrams + workbench crafting (exact costs), staff equip by inventory click, socketing at the scholar, unequip / full bag,
// rank-ups from the Runenmagie tab and the scholar ranks tab, Mana-Met at the inn (buy + drink + Runenfluss badge), runestone
// chests (loot in ONE notify, refill after two days, guards once), alpha rare loot, world-map POIs.
// Everything a player does goes through the real paths (DOM keys, E, LMB, DOM clicks); G.debug / direct API only for setup
// and for the refusals that no UI can reach (API away from the scholar).
adv(1);
const W = G.world, UI = G.ui, S = G.state, CR = G.creatures, M = G.magic, V = W.village, B = G.building, C = G.craft;
const r2 = (v) => Math.round(v * 100) / 100;
const q1 = (sel) => document.querySelector(sel);
const qa = (sel) => Array.from(document.querySelectorAll(sel));
const vis = (el) => { el = typeof el === 'string' ? q1(el) : el; if (!el) return false; const cs = getComputedStyle(el); return !el.classList.contains('ui-hidden') && cs.display !== 'none' && cs.visibility !== 'hidden' && el.getClientRects().length > 0; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shotUI = async (name) => { await sleep(400); await shot(name); };
const lights = () => { let n = 0; G.scene.traverse((o) => { if (o.isLight) n++; }); return n; };
const L0 = lights();
const errs = [];
{ const oe = console.error, ow = console.warn; console.error = (...a) => { errs.push('E ' + a.map(String).join(' ').slice(0, 300)); oe.apply(console, a); }; console.warn = (...a) => { errs.push('W ' + a.map(String).join(' ').slice(0, 300)); ow.apply(console, a); }; }
const EVM = {};
for (const n of ['talentsChanged', 'spellRankChanged', 'spellBarChanged', 'staffChanged', 'spellCast']) G.events.on(n, () => { EVM[n] = (EVM[n] || 0) + 1; });
const notesSince = (n) => NOTES.slice(n).map((x) => x.t);
const rclick = (sel) => { const el = q1(sel); if (!el) return false; el.click(); step(6); return true; };
const label = () => (P.interactTarget && P.interactTarget.label) || '';
const clean = () => !S.menuOpen && !S.paused && UI.modal === null;
const closeAll = () => { for (let i = 0; i < 3 && (UI.modal !== null || S.menuOpen); i++) { key('Escape'); step(2); } };
const sec = async (name, fn) => { INFO.sectionNow = name; try { await fn(); } catch (e) { ok('section ' + name + ' ran without exception', false, String(e && e.stack || e).slice(0, 600)); } closeAll(); };
const V3 = P.pos.constructor;
const keep = () => { if (!P.dead) { P.hp = P.attr.maxHp; P.hunger = 100; P.thirst = 100; } };
const advK = (s) => { const n = Math.max(1, Math.round(s / 0.1)); for (let i = 0; i < n; i++) { adv(0.1); keep(); } };
// formatMoney (core, module scope) re-stated: 100 Hacksilber = 1 Goldmünze
const money = (n) => { const g = Math.floor(n / 100), r = n - g * 100; let o = g > 0 ? g + ' ' + (g === 1 ? 'Goldmünze' : 'Goldmünzen') : ''; if (r > 0 || g === 0) o += (o ? ' ' : '') + r + ' Hacksilber'; return o; };
const silver = () => C.silver;
const setSilver = (n) => { if (typeof C.setSilver === 'function') C.setSilver(n); else { G.debug.silver(-1e9); G.debug.silver(n); } step(1); };
const tome = () => G.inv.count('rune_tome');
// portal-local (lx, lz) → world (inverse of world getInteractable: lx = ox·c − oz·s, lz = ox·s + oz·c)
const pLocal = (lx, lz) => { const po = V.portal, c = Math.cos(po.yaw), s = Math.sin(po.yaw); return { x: po.x + lx * c + lz * s, z: po.z - lx * s + lz * c }; };
const probe = (x, z, r = 0.35) => { const v = new V3(x, W.getHeight(x, z), z); W.collide(v, r); return { x: v.x, z: v.z, moved: r2(Math.hypot(v.x - x, v.z - z)) }; };
// Real staff click in the character inventory (mousedown on the slot, mouseup bubbling to the window listener)
const invSlotClick = (idx) => {
  const el = q1('#view-inventory .slot[data-inv="p"][data-idx="' + idx + '"]');
  if (!el) return false;
  el.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true, cancelable: true, clientX: 20, clientY: 20 }));
  el.dispatchEvent(new MouseEvent('mouseup', { button: 0, bubbles: true, cancelable: true, clientX: 20, clientY: 20 }));
  step(6); return true;
};
const openMenuTab = async (tab) => { if (!S.menuOpen) { key('Tab'); step(3); } rclick('#ui-tabs [data-tab="' + tab + '"]'); await frames(2); step(2); return UI.modal !== null && vis('#view-' + tab); };
const openScholarE = async () => { closeAll(); G.debug.scholar(); step(4); const l = label(); key('KeyE'); step(4); await frames(2); return l; };
const schTab = async (t) => { rclick('#view-scholar .sch-tab[data-stab="' + t + '"]'); await frames(1); step(2); };
// bag fill / restore (full-bag refusals)
const FILL = 'bear_pelt';
const fillBag = () => { const inv = G.inv, idx = []; for (let i = 0; i < inv.size; i++) if (!inv.slots[i]) { inv.slots[i] = { id: FILL, count: 1, _fill: true }; idx.push(i); } inv._changed(); step(2); return idx; };
const restoreBag = (idx) => { const inv = G.inv; for (const i of idx) if (inv.slots[i] && inv.slots[i]._fill) inv.slots[i] = null; inv._changed(); step(2); };
// cast slot 0 at a creature with a real key press (QWERTZ „Z“ = KeyY / 'z'), Math.random pinned for forced loot rolls
const boltKill = (c, rnd) => {
  c.hp = 1; c.state = 'idle'; c.target = null; c.speed = 0; c.stateT = 10;
  const def = c.def || {}; const h = typeof c.hgt === 'number' ? c.hgt : (def.height || 1.4);
  aim3(c.pos.x, c.pos.y + h * 0.55, c.pos.z);
  c.hp = 1; c.state = 'idle'; c.target = null;
  G.debug.manaFull(); M.gcd = 0; M.cooldowns.bolt = 0;
  const orig = Math.random;
  if (rnd !== undefined) Math.random = () => rnd;
  try { keyAs('KeyY', 'z'); step(2); } finally { Math.random = orig; }
  return c.alive === false || c.state === 'dead';
};

G.debug.setTime(0.45);
P.attr.carry = 50000;
ok('magic system present (G.magic) and village has scholar + portal', !!M && !!V && !!V.scholar && !!V.portal, { m: !!M, v: !!V });

// ── 1. layout, collision, prompts ──────────────────────────────────────────────────────────────────────────────────
await sec('layout', async () => {
  const sc = V.scholar, po = V.portal;
  INFO.layout = { scholar: sc && { x: r2(sc.x), y: r2(sc.y), z: r2(sc.z), yaw: sc.yaw, name: sc.name, title: sc.title }, portal: po && { x: r2(po.x), y: r2(po.y), z: r2(po.z), yaw: po.yaw, r: po.r, w: po.w }, npcs: V.npcs.length };
  ok('village.scholar = Eyvind Runenseher, Runen-Gelehrter at (−87.3, 364.2)', sc.id === 'scholar' && sc.name === 'Eyvind Runenseher' && sc.title === 'Runen-Gelehrter' &&
    Math.abs(sc.x + 87.3) < 0.05 && Math.abs(sc.z - 364.2) < 0.05 && Math.abs(sc.yaw + 1.206) < 1e-6, INFO.layout.scholar);
  ok('village.portal at (−88, 361), yaw −0.983, r 2.6, w 4.0', Math.abs(po.x + 88) < 0.05 && Math.abs(po.z - 361) < 0.05 && Math.abs(po.yaw + 0.983) < 1e-6 && po.r === 2.6 && po.w === 4.0, INFO.layout.portal);
  ok('village.npcs stays exactly 4 (scholar not among them)', V.npcs.length === 4 && !V.npcs.some((n) => n.id === 'scholar'), V.npcs.map((n) => n.id));
  // collision probes (player radius 0.35)
  const sIn = probe(sc.x + 0.3, sc.z), post1 = pLocal(-2, 0), post2 = pLocal(2, 0), cen = pLocal(0, 0), front = pLocal(0, 3.4), behind = pLocal(0, -3.6), side = pLocal(3.6, -1.5);
  const o1 = pLocal(-2.15, 0.05), o2 = pLocal(2.15, 0.05), wedge = pLocal(1.75, 0.3);
  const pP1 = probe(o1.x, o1.z), pP2 = probe(o2.x, o2.z), pW = probe(wedge.x, wedge.z), pC = probe(cen.x + 0.4, cen.z + 0.2), pF = probe(front.x, front.z), pB = probe(behind.x, behind.z), pS = probe(side.x, side.z);
  const dS = Math.hypot(sIn.x - sc.x, sIn.z - sc.z), dP1 = Math.hypot(pP1.x - post1.x, pP1.z - post1.z), dP2 = Math.hypot(pP2.x - post2.x, pP2.z - post2.z), dC = Math.hypot(pC.x - cen.x, pC.z - cen.z);
  INFO.collide = { dS: r2(dS), dP1: r2(dP1), dP2: r2(dP2), dC: r2(dC), wedgePost: r2(Math.hypot(pW.x - post2.x, pW.z - post2.z)), wedgeCen: r2(Math.hypot(pW.x - cen.x, pW.z - cen.z)), front: pF.moved, behind: pB.moved, side: pS.moved };
  ok('collide: the scholar is solid (pushed to ≥ 0.45 + 0.35 m)', dS >= 0.78, INFO.collide);
  ok('collide: both portal posts solid from outside (≥ 0.6 + 0.35 m)', dP1 >= 0.93 && dP2 >= 0.93, INFO.collide);
  ok('collide: the sealed portal surface is solid (≥ 1.3 + 0.35 m from the centre)', dC >= 1.63, INFO.collide);
  ok('collide: free ground in front of / behind / beside the portal', pF.moved < 0.02 && pB.moved < 0.02 && pS.moved < 0.02, INFO.collide);
  // walking straight into the sealed portal: W for 2.5 s from 3.4 m in front
  G.debug.tp(front.x, front.z); step(2); face(cen.x, cen.z, 0.2);
  hold(['KeyW'], 2.5);
  const dWalk = Math.hypot(P.pos.x - cen.x, P.pos.z - cen.z);
  INFO.walkPortal = { d: r2(dWalk), y: r2(P.pos.y) };
  ok('walking into the portal: the viking stops in front of the sealed surface (≥ 1.5 m from its centre)', dWalk >= 1.5 && dWalk < 3.4, INFO.walkPortal);
  // prompts
  G.debug.scholar(); step(4);
  INFO.scholarLbl = label();
  ok('prompt at the scholar „[E] Eyvind Runenseher – Runen-Gelehrter“', INFO.scholarLbl === '[E] Eyvind Runenseher – Runen-Gelehrter', INFO.scholarLbl);
  await frames(2);
  ok('HUD prompt shows the scholar label', vis('#hud-prompt') && /Eyvind Runenseher/.test(q1('#hud-prompt').textContent), q1('#hud-prompt') && q1('#hud-prompt').textContent);
  // final fix: right beside Eyvind (towards the portal) his prompt wins over the portal's front box
  {
    const sc = W.village.scholar, spots = [];
    for (const [ox, oz] of [[-0.5, -1], [-1, -1], [0, -1.2], [-1.2, 0]]) {
      G.debug.tp(sc.x + ox, sc.z + oz); step(3);
      spots.push({ ox, oz, d: r2(Math.hypot(P.pos.x - sc.x, P.pos.z - sc.z)), lbl: label() });
    }
    INFO.scholarNear = spots;
    ok('final: within 1.6 m of the scholar the prompt is always his (never the portal)', spots.every((s) => s.d > 1.6 || s.lbl === '[E] Eyvind Runenseher – Runen-Gelehrter') && spots.some((s) => s.d <= 1.6), spots);
    G.debug.scholar(); step(4);
  }
  P.camPitch = 0.12; step(2);
  await shot('g10-scholar-day');
  G.debug.portal(); step(4);
  INFO.portalLbl = label();
  ok('prompt at the portal front „[E] Runenportal – Runen-Dungeons“', INFO.portalLbl === '[E] Runenportal – Runen-Dungeons', INFO.portalLbl);
  P.camPitch = 0.05; step(2);
  await shot('g10-portal-day');
  G.debug.tp(behind.x, behind.z); step(4); face(cen.x, cen.z);
  INFO.behindLbl = label();
  ok('no portal prompt from behind the portal', !/Runenportal/.test(INFO.behindLbl), INFO.behindLbl);
});

// ── 2. E at the scholar / at the portal ───────────────────────────────────────────────────────────────────────────
await sec('dialogs', async () => {
  const lbl = await openScholarE();
  INFO.schOpen = { lbl, modal: UI.modal, tab: (q1('#view-scholar .sch-tab.on') || {}).dataset, title: (q1('#ui-title') || {}).textContent, sub: (q1('#ui-title-sub') || {}).textContent };
  ok('E at the scholar opens the scholar dialog (menuOpen)', UI.modal === 'scholar' && S.menuOpen && vis('#view-scholar'), INFO.schOpen);
  ok('scholar dialog opens on „Umskillen“ (respec tab .on)', !!q1('#view-scholar .sch-tab.on[data-stab="respec"]') && !!q1('#view-scholar [data-act="respec"]'), qa('#view-scholar .sch-tab').map((b) => b.className + ':' + b.textContent));
  ok('4 scholar tabs Umskillen · Runen sockeln · Zauber-Ränge · Runen-Dungeons (Portale)', qa('#view-scholar .sch-tab').map((b) => b.textContent.trim()).join('|') === 'Umskillen|Runen sockeln|Zauber-Ränge|Runen-Dungeons (Portale)', qa('#view-scholar .sch-tab').map((b) => b.textContent.trim()));
  ok('title „Runen-Gelehrter“, greeting text', /Runen-Gelehrter/.test(INFO.schOpen.title || '') && /Die Runen sprechen zu jenen, die zuhören/.test(q1('#view-scholar').textContent), INFO.schOpen);
  ok('respec with nothing spent: button disabled, reason „Du hast keine Talentpunkte verteilt.“', (() => { const b = q1('#view-scholar [data-act="respec"]'); return b && b.disabled && /Du hast keine Talentpunkte verteilt\./.test(q1('#view-scholar').textContent); })());
  await shotUI('g10-scholar-respec-empty');
  key('Escape'); step(3);
  ok('Escape closes the scholar dialog', clean(), UI.modal);
  // portal
  G.debug.portal(); step(4);
  const n0 = NOTES.length;
  key('KeyE'); step(4); await frames(2);
  const cards = qa('#view-scholar .rd-card');
  INFO.portalOpen = { modal: UI.modal, on: (q1('#view-scholar .sch-tab.on') || {}).textContent, cards: cards.map((c) => c.dataset.dungeon), notes: notesSince(n0) };
  ok('E at the portal opens the scholar dialog on „Runen-Dungeons (Portale)“', UI.modal === 'scholar' && !!q1('#view-scholar .sch-tab.on[data-stab="dungeons"]'), INFO.portalOpen);
  ok('3 dungeon cards in RUNE_DUNGEONS order', cards.length === 3 && cards.map((c) => c.dataset.dungeon).join() === 'draugr_crypt,niflheim_caves,muspelheim_cavern', INFO.portalOpen.cards);
  const txt = cards.map((c) => c.textContent);
  ok('card names Versunkene Draugr-Gruft / Niflheim-Eishöhlen / Muspelheim-Kaverne', /Versunkene Draugr-Gruft/.test(txt[0] || '') && /Niflheim-Eishöhlen/.test(txt[1] || '') && /Muspelheim-Kaverne/.test(txt[2] || ''), txt.map((t) => t.slice(0, 60)));
  ok('every card „Versiegelt“, the hint „Portal-Schlüssel wird geschmiedet – bald betretbar“ and its key name', txt.length === 3 && txt.every((t) => /Versiegelt/.test(t) && t.includes('Portal-Schlüssel wird geschmiedet – bald betretbar')) &&
    /Schlüssel der Draugr-Gruft/.test(txt[0]) && /Niflheim-Schlüssel/.test(txt[1]) && /Muspelheim-Schlüssel/.test(txt[2]), txt.map((t) => t.slice(-160)));
  ok('recommended levels 15 / 25 / 35', /Empfohlen ab Stufe 15/.test(txt[0] || '') && /Empfohlen ab Stufe 25/.test(txt[1] || '') && /Empfohlen ab Stufe 35/.test(txt[2] || ''));
  const enter = qa('#view-scholar [data-act="dungeon-enter"]');
  ok('3 „Portal betreten“ buttons, all disabled', enter.length === 3 && enter.every((b) => b.disabled && /Portal betreten/.test(b.textContent)), enter.map((b) => b.disabled));
  await shotUI('g10-portal-dungeons');
  if (enter[0]) { enter[0].click(); step(3); }
  ok('clicking a disabled enter button does nothing (dialog stays, no travel)', UI.modal === 'scholar' && Math.hypot(P.pos.x - V.portal.x, P.pos.z - V.portal.z) < 5);
  key('Escape'); step(3);
});

// ── 3. engrams (tab clicks) + staffs crafted at a workbench, exact costs ────────────────────────────────────────────
const sp0 = W.spawnPoint;
let WB = null;
await sec('craft', async () => {
  G.debug.levelUp(10); step(2);                                       // level 11
  ok('level 11 (setup)', C.level === 11, C.level);
  for (const id of ['e_workbench', 'e_furnace']) if (!C.unlocked.has(id)) C.unlockEngram(id);   // prerequisites (setup)
  ok('prerequisites e_workbench + e_furnace unlocked (setup)', C.unlocked.has('e_workbench') && C.unlocked.has('e_furnace'), C.lastReason);
  ok('rune staff recipes still locked', !C.isRecipeUnlocked('rune_staff_wood') && !C.isRecipeUnlocked('rune_staff_iron'));
  await openMenuTab('engrams');
  const ep0 = C.engramPoints;
  const ec1 = q1('#view-engrams [data-engram="e_rune_staff"]'), ec2 = q1('#view-engrams [data-engram="e_rune_staff_iron"]');
  INFO.engCards = { e1: ec1 && ec1.className, e2: ec2 && ec2.className, ep0 };
  ok('engram cards „Runenstab“ and „Eisen-Runenstab“ shown', !!ec1 && !!ec2 && /Runenstab/.test(ec1.textContent) && /Eisen-Runenstab/.test(ec2.textContent), INFO.engCards);
  // iron first: refused (requires e_rune_staff), then wood, then iron
  if (ec2) { ec2.click(); step(4); }
  ok('Eisen-Runenstab before Runenstab: refused (requires), no points spent', !C.unlocked.has('e_rune_staff_iron') && C.engramPoints === ep0, { ep: C.engramPoints, why: C.lastReason });
  rclick('#view-engrams [data-engram="e_rune_staff"]');
  ok('click „Runenstab“: unlocked for exactly 2 engram points', C.unlocked.has('e_rune_staff') && ep0 - C.engramPoints === 2, { ep: [ep0, C.engramPoints] });
  rclick('#view-engrams [data-engram="e_rune_staff_iron"]');
  ok('click „Eisen-Runenstab“: unlocked for exactly 5 more points', C.unlocked.has('e_rune_staff_iron') && ep0 - C.engramPoints === 7, { ep: [ep0, C.engramPoints] });
  await shotUI('g10-engrams');
  closeAll();
  // workbench outside the village
  const spot = flatSpot(['meadow', 'beach'], { x: sp0.x, z: sp0.z - 40 }, 0, 200, 16, 8);
  INFO.spot = spot && { x: r2(spot.x), z: r2(spot.z) };
  G.debug.tp(spot.x, spot.z + 4); step(3); clearWild(120);
  for (const [id, n] of [['wood', 60], ['stone', 30], ['fiber', 30], ['flint', 10], ['hide', 10], ['iron_ingot', 8], ['wolf_pelt', 2]]) G.debug.give(id, n);
  WB = place('workbench', spot.x, spot.z);
  ok('workbench placed through build mode', !!WB && WB.id === 'workbench', INFO.placeFail_workbench);
  if (!WB) return;
  G.debug.tp(WB.pos.x, WB.pos.z + 1.7); step(4); face(WB.pos.x, WB.pos.z, 0.5);
  INFO.wbLbl = label();
  key('KeyE'); step(4); await frames(2);
  ok('E at the workbench opens the station view', UI.modal === 'station' && UI.station === 'workbench', { modal: UI.modal, lbl: INFO.wbLbl });
  const craftOne = async (id) => {
    const before = {}; for (const k of ['wood', 'fiber', 'flint', 'hide', 'iron_ingot', 'wolf_pelt', id]) before[k] = G.inv.count(k);
    const row = q1('#craft-list [data-recipe="' + id + '"]');
    if (row) { row.click(); step(4); await frames(1); }
    const btn = q1('#craft-detail [data-act="craft"][data-n="1"]');
    const dis = btn ? btn.disabled : null;
    if (btn && !btn.disabled) { btn.click(); step(4); }
    adv(6);                                                          // crafting queue / timers, if any
    const diff = {}; for (const k in before) diff[k] = before[k] - G.inv.count(k);
    return { row: !!row, btn: !!btn, dis, diff, made: G.inv.count(id) - before[id] };
  };
  const cw = await craftOne('rune_staff_wood');
  INFO.craftWood = cw;
  ok('Holz-Runenstab crafted at the workbench (recipe row + Herstellen)', cw.row && cw.made === 1, cw);
  ok('exact cost: 12 Holz, 6 Pflanzenfaser, 4 Feuerstein, 2 Tierhaut', cw.diff.wood === 12 && cw.diff.fiber === 6 && cw.diff.flint === 4 && cw.diff.hide === 2 && cw.diff.iron_ingot === 0, cw.diff);
  await shotUI('g10-craft-staff');
  const ci = await craftOne('rune_staff_iron');
  INFO.craftIron = ci;
  ok('Eisen-Runenstab crafted at the workbench', ci.row && ci.made === 1, ci);
  ok('exact cost: 6 Eisenbarren, 8 Holz, 3 Tierhaut, 1 Wolfsfell', ci.diff.iron_ingot === 6 && ci.diff.wood === 8 && ci.diff.hide === 3 && ci.diff.wolf_pelt === 1 && ci.diff.fiber === 0, ci.diff);
  closeAll();
});

// ── 4. rank-ups: Runenmagie tab (rank II) and scholar ranks tab (rank III) ─────────────────────────────────────────
await sec('ranks', async () => {
  for (let i = tome(); i > 0; i--) G.inv.remove('rune_tome', 1);
  ok('tab: learn Blitzschlag by a talent click (level 11)', await openMenuTab('magic') && rclick('#view-magic .mag-talent[data-talent="th_bolt"]') && M.spellRank('bolt') === 1 && M.bar[0] === 'bolt', { r: M.spellRank('bolt'), bar: M.bar.slice() });
  const rb = () => q1('#view-magic [data-act="spell-rank"][data-spell="bolt"]');
  let b = rb();
  INFO.rank1 = { btn: b && b.outerHTML.slice(0, 260), can: M.canRankUp('bolt') };
  ok('level 11: „Rang II erlernen“ disabled with „Benötigt Stufe 12.“', !!b && b.disabled && /Rang II erlernen/.test(b.textContent) && /Benötigt Stufe 12\./.test(b.dataset.tip || '') && M.canRankUp('bolt').reason === 'Benötigt Stufe 12.', INFO.rank1);
  ok('requirement line „1× Foliant · ab Stufe 12“', !!b && /1× Foliant · ab Stufe 12/.test(b.parentElement.textContent), b && b.parentElement.textContent);
  if (b) { b.click(); step(4); }
  ok('click on the disabled button changes nothing', M.spellRank('bolt') === 1);
  G.debug.levelUp(1); step(6); await frames(2);
  b = rb();
  INFO.rank2 = { lvl: C.level, tip: b && b.dataset.tip, can: M.canRankUp('bolt') };
  ok('level 12, 0 tomes: disabled with „Benötigt 1× Uralter Runen-Foliant (du hast 0).“', C.level === 12 && !!b && b.disabled && (b.dataset.tip || '').includes('Benötigt 1× Uralter Runen-Foliant (du hast 0).') &&
    M.canRankUp('bolt').code === 'tomes', INFO.rank2);
  await shotUI('g10-magic-rank-refused');
  G.debug.give('rune_tome', 1); step(6); await frames(1);
  b = rb();
  ok('with 1 tome the button is enabled (primary)', !!b && !b.disabled && b.classList.contains('primary'), b && b.outerHTML.slice(0, 200));
  const n0 = NOTES.length, ev0 = EVM.spellRankChanged || 0;
  if (b) { b.click(); step(6); }
  INFO.rankUp2 = { r: M.spellRank('bolt'), tomes: tome(), notes: notesSince(n0) };
  ok('tab click: Blitzschlag rank II, 1 tome consumed, event', M.spellRank('bolt') === 2 && tome() === 0 && (EVM.spellRankChanged || 0) === ev0 + 1, INFO.rankUp2);
  ok('notify „Blitzschlag erreicht Rang II!“', INFO.rankUp2.notes.includes('Blitzschlag erreicht Rang II!'), INFO.rankUp2.notes);
  ok('spell row now shows „Rang II“ and offers „Rang III erlernen“ (ab Stufe 22)', (() => { const row = q1('#view-magic .mag-spell[data-spell="bolt"]'); const bb = rb(); return !!row && /Rang II/.test(row.textContent) && !!bb && /Rang III erlernen/.test(bb.textContent) && /2× Folianten · ab Stufe 22/.test(row.textContent); })(),
    q1('#view-magic .mag-spell[data-spell="bolt"]') && q1('#view-magic .mag-spell[data-spell="bolt"]').textContent);
  closeAll();
  // scholar ranks tab
  G.debug.levelUp(10); step(3);                                       // level 22
  G.debug.give('rune_tome', 1); step(2);
  await openScholarE();
  await schTab('ranks');
  const sb = () => q1('#view-scholar [data-act="spell-rank"][data-spell="bolt"]');
  let s = sb();
  INFO.schRank = { lvl: C.level, tip: s && s.dataset.tip, tomes: tome(), chips: qa('#view-scholar .sch-rank-req .chip').map((c) => c.textContent) };
  ok('scholar ranks tab lists Blitzschlag, chips Rang II/III/IV requirements', !!q1('#view-scholar .mag-spell[data-spell="bolt"]') && INFO.schRank.chips.length === 3 && /Rang III.*2× Folianten.*ab Stufe 22/.test(INFO.schRank.chips[1] || ''), INFO.schRank);
  ok('level 22 with 1 tome: disabled „Benötigt 2× Uralter Runen-Foliant (du hast 1).“', C.level === 22 && !!s && s.disabled && (s.dataset.tip || '').includes('Benötigt 2× Uralter Runen-Foliant (du hast 1).'), INFO.schRank);
  ok('tome count shown in the scholar dialog („Folianten“ 1)', /Uralte Runen-Folianten im Gepäck:\s*1/.test(q1('#view-scholar').textContent));
  G.debug.give('rune_tome', 1); step(6); await frames(1);
  s = sb();
  const n1 = NOTES.length;
  if (s && !s.disabled) { s.click(); step(6); }
  INFO.schRankUp = { r: M.spellRank('bolt'), tomes: tome(), notes: notesSince(n1) };
  ok('scholar ranks tab: Blitzschlag rank III, 2 tomes consumed', M.spellRank('bolt') === 3 && tome() === 0 && INFO.schRankUp.notes.includes('Blitzschlag erreicht Rang III!'), INFO.schRankUp);
  ok('next: „Rang IV erlernen“ needs Stufe 34', (() => { const x = sb(); return !!x && x.disabled && /Rang IV erlernen/.test(x.textContent) && (x.dataset.tip || '').includes('Benötigt Stufe 34.'); })(), sb() && sb().dataset.tip);
  await shotUI('g10-scholar-ranks');
  key('Escape'); step(3);
});

// ── 5. staff: inventory click equip, socket at the scholar, unsocket, refusals, unequip, full bag ───────────────────
await sec('staff', async () => {
  ok('no staff equipped yet', M.staff === null, M.staff);
  await openMenuTab('inventory');
  const wi = G.inv.firstIndexOf('rune_staff_wood');
  const ev0 = EVM.staffChanged || 0;
  invSlotClick(wi);
  INFO.equip = { wi, staff: M.staff, inv: G.inv.count('rune_staff_wood') };
  ok('inventory click on the Holz-Runenstab equips it: 1 empty socket, removed from the bag, staffChanged', !!M.staff && M.staff.id === 'rune_staff_wood' && M.staff.sockets.length === 1 && M.staff.sockets[0] === null &&
    G.inv.count('rune_staff_wood') === 0 && (EVM.staffChanged || 0) > ev0, INFO.equip);
  step(4);
  ok('staff on the viking model (setStaff, refreshModelEquipment)', typeof P.model.setStaff === 'function');
  await openMenuTab('magic');
  ok('Runenmagie tab shows the staff with 1 empty socket + „Ablegen“ + „Eisen-Runenstab anlegen“', (() => { const v = q1('#view-magic .mag-staff'); return !!v && /Holz-Runenstab/.test(v.textContent) && v.querySelectorAll('.mag-sock').length === 1 && !!v.querySelector('[data-act="staff-unequip"]') && /Eisen-Runenstab anlegen/.test(v.textContent); })(),
    q1('#view-magic .mag-staff') && q1('#view-magic .mag-staff').textContent);
  await shotUI('g10-magic-staff');
  closeAll();
  G.debug.give('rune_thunder', 2); step(2);
  ok('base chainJumps 3', M.stats.chainJumps === 3, M.stats.chainJumps);
  // away from the scholar (20 m): refused, nothing changes
  G.debug.tp(V.scholar.x + 18, V.scholar.z - 8); step(3);
  const far = M.socket(0, 'rune_thunder');
  INFO.sockFar = { far, near: M.nearScholar(), inv: G.inv.count('rune_thunder') };
  ok('socket away from the scholar refused „Nur beim Runen-Gelehrten in Kattegat kannst du Runen sockeln.“, rune stays', far && far.ok === false && far.reason === 'Nur beim Runen-Gelehrten in Kattegat kannst du Runen sockeln.' &&
    M.staff.sockets[0] === null && G.inv.count('rune_thunder') === 2, INFO.sockFar);
  // at the scholar: socket tab
  await openScholarE();
  await schTab('socket');
  const btn = q1('#view-scholar [data-act="socket"][data-sock="0"][data-rune="rune_thunder"]');
  ok('socket tab: „Donner-Rune einsetzen (×2)“ on the empty socket', !!btn && /Donner-Rune einsetzen \(×2\)/.test(btn.textContent) && /Leerer Sockel/.test(q1('#view-scholar').textContent), btn && btn.textContent);
  const n0 = NOTES.length, ld0 = M.stats.lightningDmg;
  if (btn) { btn.click(); step(6); }
  INFO.sock = { s: M.staff.sockets.slice(), j: M.stats.chainJumps, ld: [ld0, M.stats.lightningDmg], inv: G.inv.count('rune_thunder'), notes: notesSince(n0) };
  ok('click: Donner-Rune socketed, inventory −1 (2 → 1)', M.staff.sockets[0] === 'rune_thunder' && G.inv.count('rune_thunder') === 1, INFO.sock);
  ok('stats.chainJumps 4, lightningDmg +0.10', M.stats.chainJumps === 4 && Math.abs(M.stats.lightningDmg - ld0 - 0.1) < 1e-9, INFO.sock);
  ok('notify „Donner-Rune in den Holz-Runenstab gesockelt“', INFO.sock.notes.includes('Donner-Rune in den Holz-Runenstab gesockelt'), INFO.sock.notes);
  ok('socket card shows the rune + „Entfernen“', (() => { const c = q1('#view-scholar .sch-sock.filled[data-sock="0"]'); return !!c && /Donner-Rune/.test(c.textContent) && !!c.querySelector('[data-act="unsocket"]'); })());
  await shotUI('g10-scholar-socket');
  rclick('#view-scholar [data-act="unsocket"][data-sock="0"]');
  INFO.unsock = { s: M.staff.sockets.slice(), j: M.stats.chainJumps, inv: G.inv.count('rune_thunder') };
  ok('„Entfernen“: rune back in the bag (2), socket empty, chainJumps 3', M.staff.sockets[0] === null && G.inv.count('rune_thunder') === 2 && M.stats.chainJumps === 3, INFO.unsock);
  rclick('#view-scholar [data-act="socket"][data-sock="0"][data-rune="rune_thunder"]');
  ok('socketed again for the unequip test', M.staff.sockets[0] === 'rune_thunder' && G.inv.count('rune_thunder') === 1);
  // a filled socket cannot take a second rune (API)
  const full = M.socket(0, 'rune_frost', { free: true });
  ok('occupied socket refused „Der Sockel ist bereits belegt.“', full && full.ok === false && full.reason === 'Der Sockel ist bereits belegt.', full);
  key('Escape'); step(3);
  // unsocket away from the scholar refused
  G.debug.tp(V.scholar.x + 14, V.scholar.z + 3); step(3);
  const uf = M.unsocket(0);
  ok('unsocket away from the scholar (14 m) refused, rune stays socketed', uf && uf.ok === false && /Nur beim Runen-Gelehrten/.test(uf.reason) && M.staff.sockets[0] === 'rune_thunder' && !M.nearScholar(), uf);
  // unequip with a full bag → refused; then with room → staff + rune back
  await openMenuTab('magic');
  const saved = fillBag();
  const n1 = NOTES.length;
  rclick('#view-magic [data-act="staff-unequip"]');
  INFO.unequipFull = { staff: M.staff && M.staff.id, notes: notesSince(n1) };
  ok('„Ablegen“ with a full bag: refused „Kein Platz im Gepäck für Stab und Runen.“, staff + rune stay', !!M.staff && M.staff.sockets[0] === 'rune_thunder' && INFO.unequipFull.notes.includes('Kein Platz im Gepäck für Stab und Runen.'), INFO.unequipFull);
  restoreBag(saved);
  const th0 = G.inv.count('rune_thunder');
  rclick('#view-magic [data-act="staff-unequip"]');
  INFO.unequip = { staff: M.staff, wood: G.inv.count('rune_staff_wood'), th: [th0, G.inv.count('rune_thunder')] };
  ok('„Ablegen“: staff null, Holz-Runenstab + Donner-Rune back in the bag', M.staff === null && G.inv.count('rune_staff_wood') === 1 && G.inv.count('rune_thunder') === th0 + 1, INFO.unequip);
  ok('chainJumps back to 3 without staff', M.stats.chainJumps === 3, M.stats.chainJumps);
  // equip the iron staff through the tab button: 2 sockets, +20 max mana
  const mm0 = M.maxMana();
  const ib = q1('#view-magic [data-act="staff-equip"][data-idx="' + G.inv.firstIndexOf('rune_staff_iron') + '"]');
  if (ib) { ib.click(); step(6); }
  INFO.iron = { staff: M.staff, mm: [mm0, M.maxMana()], allDmg: M.stats.allDmg };
  ok('„Eisen-Runenstab anlegen“: 2 empty sockets, maxMana +20 (142 → 162 at level 22), allDmg 1.05', !!M.staff && M.staff.id === 'rune_staff_iron' && M.staff.sockets.length === 2 &&
    mm0 === 142 && M.maxMana() === 162 && Math.abs(M.stats.allDmg - 1.05) < 1e-9 && G.inv.count('rune_staff_iron') === 0, INFO.iron);
  // swap with a full bag: the freed slot takes the old staff (ok); the old staff + a socketed rune do not fit (refused)
  {
    const saved2 = fillBag();
    const wIdx = G.inv.firstIndexOf('rune_staff_wood');
    rclick('#view-magic [data-act="staff-equip"][data-idx="' + wIdx + '"]');
    INFO.swap1 = { staff: M.staff && M.staff.id, iron: G.inv.count('rune_staff_iron'), at: G.inv.slots[wIdx] && G.inv.slots[wIdx].id };
    ok('full bag, empty sockets: „Holz-Runenstab anlegen“ swaps, the iron staff takes the freed slot', !!M.staff && M.staff.id === 'rune_staff_wood' && INFO.swap1.at === 'rune_staff_iron' && G.inv.count('rune_staff_wood') === 0, INFO.swap1);
    restoreBag(saved2);
    rclick('#view-magic [data-act="staff-equip"][data-idx="' + G.inv.firstIndexOf('rune_staff_iron') + '"]');
    G.debug.give('rune_frost', 1); step(2);
    M.socket(1, 'rune_frost', { free: true }); step(2);                 // (setup: a rune in the iron staff)
    const saved3 = fillBag();
    const wI = G.inv.firstIndexOf('rune_staff_wood'), n0 = NOTES.length;
    rclick('#view-magic [data-act="staff-equip"][data-idx="' + wI + '"]');
    INFO.swap2 = { staff: M.staff && M.staff.id, socks: M.staff && M.staff.sockets.slice(), wood: G.inv.count('rune_staff_wood'), notes: notesSince(n0) };
    ok('full bag, rune socketed: swap refused „Kein Platz im Gepäck für Stab und Runen.“, nothing changes', !!M.staff && M.staff.id === 'rune_staff_iron' && M.staff.sockets[1] === 'rune_frost' && G.inv.count('rune_staff_wood') === 1 &&
      INFO.swap2.notes.includes('Kein Platz im Gepäck für Stab und Runen.'), INFO.swap2);
    restoreBag(saved3);
    M.unsocket(1, { free: true }); step(2);
  }
  ok('iron staff equipped for the rest of the scenario', M.staff && M.staff.id === 'rune_staff_iron', M.staff);
  closeAll();
});

// ── 6. respec ladder at the scholar: 100 · 300 · 500 · 1000 · 1000 Hacksilber, armed second click ────────────────────
await sec('respec', async () => {
  const COSTS = [100, 300, 500, 1000, 1000];
  const ranks0 = JSON.stringify(M.spellRanks);
  ok('respecs 0, respecCost 100 at start', (M.respecs | 0) === 0 && M.respecCost() === 100, { n: M.respecs, c: M.respecCost() });
  await openScholarE();
  for (let k = 0; k < COSTS.length; k++) {
    const cost = COSTS[k];
    const L = G.debug.learn(['th_bolt:1', 'th_wrath:2', 'fr_precision:1']); step(4);
    setSilver(cost + 37); step(4); await frames(1);
    const spent0 = M.pointsSpent(), tal0 = JSON.stringify(M.talents);
    const box = q1('#view-scholar .sch-cost');
    INFO['respecUI' + k] = { learn: L && L.ok, spent: spent0, box: box && box.textContent, ladder: (q1('#view-scholar .sch-ladder .on') || {}).textContent, bar: M.bar.slice() };
    ok('respec #' + (k + 1) + ': cost text „Kosten: ' + money(cost) + '“, ladder marks ' + (cost / 100), !!box && box.textContent.replace(/\s+/g, ' ').trim() === 'Kosten: ' + money(cost) && INFO['respecUI' + k].ladder === String(cost / 100) && M.respecCost() === cost, INFO['respecUI' + k]);
    ok('respec #' + (k + 1) + ': talents spent + bar filled before', spent0 === 4 && M.bar[0] === 'bolt', INFO['respecUI' + k]);
    rclick('#view-scholar [data-act="respec"]');
    const armedBtn = q1('#view-scholar [data-act="respec"]');
    ok('respec #' + (k + 1) + ': first click only arms („Wirklich zurücksetzen? (' + money(cost) + ')“), nothing spent', !!armedBtn && armedBtn.classList.contains('armed') && armedBtn.textContent.trim() === 'Wirklich zurücksetzen? (' + money(cost) + ')' &&
      M.pointsSpent() === spent0 && silver() === cost + 37, { txt: armedBtn && armedBtn.textContent, cls: armedBtn && armedBtn.className, silver: silver() });
    if (k === 0) {
      // the arm expires after 4 s, and never survives a tab change
      advK(4.5); step(4); await frames(1);
      const b2 = q1('#view-scholar [data-act="respec"]');
      ok('armed respec falls back after 4 s (no respec happened)', !!b2 && !b2.classList.contains('armed') && b2.textContent.trim() === 'Talente zurücksetzen' && M.pointsSpent() === spent0, b2 && b2.textContent);
      rclick('#view-scholar [data-act="respec"]');
      await schTab('socket'); await schTab('respec');
      const b3 = q1('#view-scholar [data-act="respec"]');
      ok('arm reset by a tab change', !!b3 && !b3.classList.contains('armed') && M.pointsSpent() === spent0, b3 && b3.className);
      rclick('#view-scholar [data-act="respec"]');
      await shotUI('g10-scholar-respec-armed');
    }
    const n0 = NOTES.length, r0 = M.respecs | 0;
    rclick('#view-scholar [data-act="respec"]');
    INFO['respec' + k] = { paid: cost + 37 - silver(), respecs: M.respecs, spent: M.pointsSpent(), talents: M.talents, bar: M.bar.slice(), ranks: M.spellRanks, notes: notesSince(n0) };
    ok('respec #' + (k + 1) + ': second click pays exactly ' + cost + ' Hacksilber', silver() === 37 && (M.respecs | 0) === r0 + 1, INFO['respec' + k]);
    ok('respec #' + (k + 1) + ': talents {} + bar cleared, spell ranks kept', M.pointsSpent() === 0 && Object.keys(M.talents).length === 0 && M.bar.every((b) => b === null) && JSON.stringify(M.spellRanks) === ranks0 && M.spellRanks.bolt === 3, INFO['respec' + k]);
    ok('respec #' + (k + 1) + ': notify „Deine Runen-Talente wurden zurückgesetzt (21 Punkte frei).“', INFO['respec' + k].notes.includes('Deine Runen-Talente wurden zurückgesetzt (21 Punkte frei).'), INFO['respec' + k].notes);
    if (k === 0) { ok('talent state really reset (was ' + tal0 + ')', tal0 !== '{}'); await shotUI('g10-scholar-respec-done'); }
  }
  ok('after 5 respecs: respecs 5, cost stays 1000', M.respecs === 5 && M.respecCost() === 1000, { n: M.respecs, c: M.respecCost() });
  // nothing spent → refused (UI disabled + API)
  setSilver(5000); step(4); await frames(1);
  { const b = q1('#view-scholar [data-act="respec"]'); const t = q1('#view-scholar').textContent;
    const r = M.respec();
    ok('nothing spent: button disabled „Du hast keine Talentpunkte verteilt.“, API refused, nothing paid', !!b && b.disabled && /Du hast keine Talentpunkte verteilt\./.test(t) && r && r.ok === false && r.reason === 'Du hast keine Talentpunkte verteilt.' && silver() === 5000 && M.respecs === 5, { r, dis: b && b.disabled }); }
  // too poor → refused, nothing changed
  G.debug.learn(['th_bolt:1', 'th_wrath:3']); step(2);
  setSilver(999); step(6); await frames(1);
  { const b = q1('#view-scholar [data-act="respec"]'); const spent = M.pointsSpent(), tal = JSON.stringify(M.talents);
    INFO.poor = { dis: b && b.disabled, tip: b && b.dataset.tip, reason: (q1('#view-scholar .sch-reason') || {}).textContent };
    ok('too poor (999 < 1000): button disabled with „Nicht genug Gold – du brauchst 10 Goldmünzen.“', !!b && b.disabled && INFO.poor.reason === 'Nicht genug Gold – du brauchst 10 Goldmünzen.', INFO.poor);
    if (b) { b.click(); step(3); b.click(); step(3); }
    const r = M.respec();
    ok('too poor: clicks + API refused, talents, silver and respec count unchanged', r && r.ok === false && r.reason === 'Nicht genug Gold – du brauchst 10 Goldmünzen.' && M.pointsSpent() === spent && JSON.stringify(M.talents) === tal && silver() === 999 && M.respecs === 5, { r, spent: M.pointsSpent(), silver: silver() });
    await shotUI('g10-scholar-respec-poor'); }
  key('Escape'); step(3);
  // away from the scholar → refused
  setSilver(5000);
  G.debug.tp(V.scholar.x + 12, V.scholar.z - 4); step(3);
  { const spent = M.pointsSpent(); const r = M.respec();
    ok('respec 12 m from the scholar refused „Nur der Runen-Gelehrte kann deine Talente zurücksetzen.“', r && r.ok === false && r.reason === 'Nur der Runen-Gelehrte kann deine Talente zurücksetzen.' && M.pointsSpent() === spent && silver() === 5000 && M.respecs === 5, r); }
});

// ── 7. tavern: Mana-Met 45 Hacksilber, buy, drink at mana 10 → 70, Runenfluss badge ─────────────────────────────────
await sec('mead', async () => {
  const offer = (C.traders.inn && C.traders.inn.offers || []).find((o) => o.give && o.give.mana_mead === 1);
  ok('inn offer Mana-Met costs 45 Hacksilber', !!offer && offer.price === 45, offer);
  setSilver(200);
  G.debug.village('inn'); step(3);
  INFO.innLbl = label();
  key('KeyE'); step(4); await frames(2);
  ok('E at the innkeeper opens the tavern', UI.modal === 'tavern', { modal: UI.modal, lbl: INFO.innLbl });
  const card = q1('#ui-body .offer[data-offer="' + (offer && offer.id) + '"]') || q1('.offer[data-offer="' + (offer && offer.id) + '"]');
  INFO.meadCard = card && card.textContent.replace(/\s+/g, ' ').slice(0, 220);
  ok('tavern lists „Mana-Met“ with price 45 and „Mana +60“', !!card && /Mana-Met/.test(card.textContent) && /45/.test(card.textContent) && /Mana/.test(card.textContent), INFO.meadCard);
  const c0 = G.inv.count('mana_mead');
  const bb = card && card.querySelector('[data-act="buy"]');
  if (bb) { bb.click(); step(4); }
  ok('„Kaufen“: −45 Hacksilber, +1 Mana-Met', silver() === 155 && G.inv.count('mana_mead') === c0 + 1, { silver: silver(), n: G.inv.count('mana_mead') });
  await shotUI('g10-tavern-mana-mead');
  key('Escape'); step(3);
  P.mana = 10; step(1);
  ok('hotbar selects Mana-Met', hotbarSelect('mana_mead'));
  const m0 = P.mana, n0 = NOTES.length;
  click(0);
  const m1 = P.mana;
  adv(0.5);
  INFO.drink = { m0: r2(m0), m1: r2(m1), after: r2(P.mana), buff: C.hasBuff('mana'), left: C.buffLeft && r2(C.buffLeft('mana')), n: G.inv.count('mana_mead'), notes: notesSince(n0) };
  ok('LMB drinks it: mana 10 → 70 (+60, plus ≤ 1 s of regen)', m1 - m0 >= 59.99 && m1 - m0 <= 61 && G.inv.count('mana_mead') === c0, INFO.drink);
  ok('buff „mana“ (Runenfluss) active, ≈ 180 s', C.hasBuff('mana') && C.buffLeft('mana') > 178 && C.buffLeft('mana') <= 180, INFO.drink);
  ok('start text „Runenfluss: Dein Mana kehrt 50 % schneller zurück.“', INFO.drink.notes.some((t) => /^Runenfluss: Dein Mana kehrt 50 % schneller zurück\./.test(t)), INFO.drink.notes);
  ok('regen ×1.5 with the buff: 6 /s out of combat', Math.abs(M.manaRegen(false) - 6) < 1e-6, M.manaRegen(false));
  step(4); await frames(2);
  const badge = qa('#hud-buffs .buff-badge').find((e) => !e.classList.contains('ui-hidden') && /Runenfluss/.test(e.textContent));
  ok('HUD buff badge „Runenfluss“ shown', !!badge && vis(badge), qa('#hud-buffs .buff-badge').map((e) => e.className + ':' + e.textContent));
  await shot('g10-mana-buff-hud');
});

// ── 8. runestone chests: loot in ONE notify, refill after day + 2, guards once ──────────────────────────────────────
await sec('chests', async () => {
  const T = W.treasures;
  ok('runestone chests exist', Array.isArray(T) && T.length >= 2, T && T.length);
  W.chestGuards = false;
  const ch = T.find((c) => !c.opened);
  G.debug.tp(ch.pos.x + 1.6, ch.pos.z); step(3); face(ch.pos.x, ch.pos.z, 0.5); step(2);
  for (let i = 0; i < 3 && label() !== '[E] Schatztruhe öffnen'; i++) { G.debug.tp(ch.pos.x + 1.2 * Math.cos(i * 2), ch.pos.z + 1.2 * Math.sin(i * 2)); step(3); face(ch.pos.x, ch.pos.z, 0.5); }
  INFO.chestLbl = label();
  ok('chest prompt „[E] Schatztruhe öffnen“', INFO.chestLbl === '[E] Schatztruhe öffnen', INFO.chestLbl);
  const before = { tome: tome(), th: G.inv.count('rune_thunder'), mead: G.inv.count('mana_mead'), silver: silver() };
  const rnd = Math.random; Math.random = () => 0.01;
  const n0 = NOTES.length, d0 = W.day;
  try { key('KeyE'); step(1); } finally { Math.random = rnd; }
  step(2);
  const nt = notesSince(n0);
  INFO.chestLoot = { notes: nt, opened: ch.opened, openedDay: ch.openedDay, day: d0, tome: [before.tome, tome()], th: [before.th, G.inv.count('rune_thunder')], mead: [before.mead, G.inv.count('mana_mead')], silver: silver() - before.silver };
  const lootNotes = nt.filter((t) => /Foliant/.test(t) || /Donner-Rune/.test(t) || /Mana-Met/.test(t));
  ok('chest opened by E (Math.random = 0.01): openedDay = today', ch.opened === true && ch.openedDay === d0, INFO.chestLoot);
  ok('tome + Donner-Rune + Mana-Met (+1 each) in ONE notify', lootNotes.length === 1 && /\+1 Uralter Runen-Foliant/.test(lootNotes[0]) && /\+1 Donner-Rune/.test(lootNotes[0]) && /\+1 Mana-Met/.test(lootNotes[0]) &&
    tome() === before.tome + 1 && G.inv.count('rune_thunder') === before.th + 1 && G.inv.count('mana_mead') === before.mead + 1, INFO.chestLoot);
  ok('chest loot also gives 25 Hacksilber (+ 1 Goldmünze) in the same notify', INFO.chestLoot.silver === 125 && /\+25 Hacksilber/.test(lootNotes[0] || ''), INFO.chestLoot);
  step(2);
  ok('opened chest: no prompt any more', label() !== '[E] Schatztruhe öffnen', label());
  // refill: day + 1 → still open, day + 2 → closed again
  const passMidnight = () => { G.debug.setTime(0.999); for (let i = 0; i < 4; i++) { adv(1); keep(); } };
  passMidnight();
  INFO.refill1 = { day: W.day, opened: ch.opened };
  ok('day + 1: chest still opened', W.day === d0 + 1 && ch.opened === true, INFO.refill1);
  passMidnight();
  adv(1); keep();
  INFO.refill2 = { day: W.day, opened: ch.opened, guarded: ch._guarded };
  ok('day + 2: chest refilled (opened false, guard flag reset)', W.day === d0 + 2 && ch.opened === false && ch._guarded === false, INFO.refill2);
  G.debug.setTime(0.45); adv(5); keep(); step(2);
  G.debug.tp(ch.pos.x + 1.6, ch.pos.z); step(3); face(ch.pos.x, ch.pos.z, 0.5); step(2);
  for (let i = 0; i < 3 && label() !== '[E] Schatztruhe öffnen'; i++) { G.debug.tp(ch.pos.x + 1.2 * Math.cos(i * 2), ch.pos.z + 1.2 * Math.sin(i * 2)); step(3); face(ch.pos.x, ch.pos.z, 0.5); }
  ok('refilled chest offers „[E] Schatztruhe öffnen“ again', label() === '[E] Schatztruhe öffnen', label());
  await shot('g10-chest-refilled');
  // guards at another unopened chest (the prelude switched them off for v1–v4)
  W.chestGuards = true;
  const idx = T.findIndex((c) => c !== ch && !c.opened && !c._guarded);
  const c2 = T[idx];
  const kind = C.level < 6 || idx % 2 === 0 ? 'wolf' : 'bear', nExp = C.level >= 20 ? 3 : 2;
  let at = null;
  for (let a = 0; a < 6.28 && !at; a += 0.5) { const x = c2.pos.x + Math.sin(a) * 20, z = c2.pos.z + Math.cos(a) * 20; if (W.getHeight(x, z) > 1.0 && !(W.isWater && W.isWater(x, z))) at = { x, z }; }
  // the player must be > 30 m from every other unopened chest at that spot
  const g0 = CR.list.filter((c) => c.guard && c.alive !== false).length, n1 = NOTES.length;
  G.debug.tp(at.x, at.z); step(2); advK(1.5);
  const guards = CR.list.filter((c) => c.guard && c.alive !== false);
  INFO.guards = { chest: idx, kind, nExp, lvl: C.level, n: guards.length - g0, sp: guards.map((c) => c.species + ':' + c.level + ':' + r2(Math.hypot(c.pos.x - c2.pos.x, c.pos.z - c2.pos.z))), guarded: c2._guarded, notes: notesSince(n1) };
  ok('approaching an unopened chest (20 m): ' + nExp + ' ' + kind + ' guards rise 5–9 m around it', guards.length - g0 === nExp && guards.every((c) => c.species === kind && !c.tamed && Math.hypot(c.pos.x - c2.pos.x, c.pos.z - c2.pos.z) < 10) && c2._guarded === true, INFO.guards);
  ok('guards have the player level (' + C.level + ')', guards.every((c) => c.level === C.level), INFO.guards.sp);
  ok('warn „Runenwächter erheben sich, um die Truhe zu schützen!“ exactly once', NOTES.slice(n1).filter((x) => x.t === 'Runenwächter erheben sich, um die Truhe zu schützen!' && x.k === 'warn').length === 1, INFO.guards.notes);
  face(c2.pos.x, c2.pos.z, 0.15);
  await shot('g10-chest-guards');
  advK(3);
  G.debug.tp(at.x + (at.x - c2.pos.x) * 2.5, at.z + (at.z - c2.pos.z) * 2.5); advK(1.5);
  G.debug.tp(at.x, at.z); advK(1.5);
  const g2 = CR.list.filter((c) => c.guard).length;
  ok('guards rise only once (leaving and coming back spawns none)', g2 <= guards.length && NOTES.slice(n1).filter((x) => /Runenwächter/.test(x.t)).length === 1, { g2, first: guards.length });
  // final fix: living guards keep the chest shut
  const liveG = () => CR.list.filter((c) => c.guard && c.alive !== false && !c.tamed);
  {
    G.debug.tp(c2.pos.x + 1.4, c2.pos.z); step(2); face(c2.pos.x, c2.pos.z, 0.5); step(1); keep();
    const n2 = NOTES.length, lbl = label();
    if (lbl === '[E] Schatztruhe öffnen') { key('KeyE'); step(2); }
    INFO.chestLock = { lbl, opened: c2.opened, guards: liveG().length, notes: notesSince(n2) };
    ok('final: E at a chest whose guards live → refused „Die Runenwächter lassen dich nicht an die Truhe!“, chest stays shut', lbl === '[E] Schatztruhe öffnen' && c2.opened === false &&
      NOTES.slice(n2).some((x) => x.t === 'Die Runenwächter lassen dich nicht an die Truhe!' && x.k === 'warn') && INFO.chestLock.guards >= 1, INFO.chestLock);
  }
  // final fix: a refill while the old guards still live spawns no second pack (they used to pile up 2 → 4 → 6)
  {
    G.debug.tp(at.x, at.z); step(2); keep();
    const nG = liveG().length;
    for (let k = 0; k < 2; k++) { c2.opened = true; c2.openedDay = W.day - 2; advK(1.5); }
    INFO.pile = { before: nG, after: liveG().length, guarded: c2._guarded, opened: c2.opened };
    ok('final: two refills with the guards alive → still ' + nExp + ' (no new pack)', c2.opened === false && c2._guarded === true && INFO.pile.after === nG && nG === nExp, INFO.pile);
    for (const c of liveG()) CR.damage(c, 1e9, {});
    step(2);
    G.debug.tp(c2.pos.x + 1.4, c2.pos.z); step(2); face(c2.pos.x, c2.pos.z, 0.5); step(1); keep();
    if (label() === '[E] Schatztruhe öffnen') { key('KeyE'); step(2); }
    INFO.pile.openAfterKill = c2.opened;
    ok('final: guards slain → the chest opens', c2.opened === true, INFO.pile);
    c2.opened = true; c2.openedDay = W.day - 2;
    G.debug.tp(at.x, at.z); advK(1.5);
    INFO.pile.respawn = liveG().length;
    ok('final: refilled with no guard left → a fresh pack of ' + nExp + ' rises', c2.opened === false && INFO.pile.respawn === nExp, INFO.pile);
  }
  W.chestGuards = false;
  for (const c of CR.list.slice()) if (c.guard && c.alive !== false) CR.damage(c, 1e9, {});
  step(2);
});

// ── 9. alpha rare loot: alpha bear / mammoth with forced rolls, a normal bear never a tome ──────────────────────────
await sec('alpha', async () => {
  G.debug.learn(['th_bolt:1']); step(2);
  ok('bolt on slot 0 with the iron staff (setup)', M.bar[0] === 'bolt' && M.staff && M.staff.id === 'rune_staff_iron', M.bar.slice());
  const spot = flatSpot(['meadow', 'beach', 'forest'], { x: sp0.x, z: sp0.z - 60 }, 0, 220, 14, 8);
  G.debug.tp(spot.x, spot.z); step(3); clearWild(120);
  const counts = () => ({ tome: tome(), frost: G.inv.count('rune_frost'), soul: G.inv.count('rune_soul'), thunder: G.inv.count('rune_thunder') });
  const kill = (species, alpha, label) => {
    clearWild(60);
    const c = alpha ? G.debug.alpha(species, 0, 10) : G.debug.spawn(species, 0, 10);
    if (!c) { ok(label + ': spawned', false); return null; }
    c.state = 'idle'; c.target = null;
    const k0 = counts(), n0 = NOTES.length;
    const byBolt = boltKill(c, 0.01);
    if (!byBolt) {                                                   // the real bolt missed: still check the loot table
      const orig = Math.random; Math.random = () => 0.01;
      try { CR.damage(c, 1e9, { source: 'player' }); step(2); } finally { Math.random = orig; }
    }
    step(2);
    const k1 = counts();
    return { alpha: !!c.alpha, byBolt, k0, k1, notes: notesSince(n0), dead: c.alive === false };
  };
  const ab = kill('bear', true, 'alpha bear');
  INFO.alphaBear = ab;
  if (ab) {
    ok('alpha bear killed by a real bolt (Z key)', ab.alpha && ab.byBolt, ab);
    ok('alpha bear (rolls 0.01): +1 rune_tome, +1 rune_frost, +1 rune_soul', ab.k1.tome === ab.k0.tome + 1 && ab.k1.frost === ab.k0.frost + 1 && ab.k1.soul === ab.k0.soul + 1, ab);
    ok('alpha bear loot in one aggregated notify with tome + Frost-Rune', ab.notes.filter((t) => /Uralter Runen-Foliant/.test(t) && /Frost-Rune/.test(t)).length === 1, ab.notes);
  }
  const am = kill('mammoth', true, 'alpha mammoth');
  INFO.alphaMammoth = am;
  if (am) {
    ok('alpha mammoth killed by a real bolt', am.alpha && am.byBolt, am);
    ok('alpha mammoth (rolls 0.01): +1 rune_tome (min 1), +1 rune_thunder, +1 rune_soul', am.k1.tome === am.k0.tome + 1 && am.k1.thunder === am.k0.thunder + 1 && am.k1.soul === am.k0.soul + 1, am);
  }
  const nb = kill('bear', false, 'normal bear');
  INFO.normalBear = nb;
  if (nb) ok('a normal bear never drops a tome or a rune (same forced rolls)', !nb.alpha && nb.dead && nb.k1.tome === nb.k0.tome && nb.k1.frost === nb.k0.frost && nb.k1.soul === nb.k0.soul, nb);
  await shot('g10-alpha-loot');
});

// ── 10. world map: POIs scholar + portal, legend row ───────────────────────────────────────────────────────────────
await sec('worldmap', async () => {
  G.debug.village('square'); step(3);
  key('KeyM'); step(4); await frames(3);
  ok('M opens the world map', UI.modal === 'worldmap', UI.modal);
  const pois = typeof G.minimap.worldMapPois === 'function' ? G.minimap.worldMapPois() : [];
  const ps = pois.find((p) => p.kind === 'scholar'), pp = pois.find((p) => p.kind === 'portal');
  INFO.pois = { scholar: ps && { id: ps.id, label: ps.label, x: r2(ps.x), z: r2(ps.z), travel: ps.travel }, portal: pp && { id: pp.id, label: pp.label, x: r2(pp.x), z: r2(pp.z), travel: pp.travel } };
  ok('POI scholar „Runen-Gelehrter“ at the scholar, no travel', !!ps && ps.id === 'scholar' && ps.label === 'Runen-Gelehrter' && Math.abs(ps.x - V.scholar.x) < 0.01 && Math.abs(ps.z - V.scholar.z) < 0.01 && !ps.travel, INFO.pois);
  ok('POI portal „Runenportal (versiegelt)“ at the portal, no travel', !!pp && pp.id === 'portal' && pp.label === 'Runenportal (versiegelt)' && Math.abs(pp.x - V.portal.x) < 0.01 && Math.abs(pp.z - V.portal.z) < 0.01 && !pp.travel, INFO.pois);
  const leg = q1('.wm-leg[data-kind="portal"]');
  ok('legend row „Runen-Gelehrter & Runenportal“', !!leg && /Runen-Gelehrter & Runenportal/.test(leg.textContent), leg && leg.textContent);
  await shotUI('g10-worldmap');
  key('KeyM'); step(3); closeAll();
});

ok('light count unchanged', lights() === L0, { L0, now: lights() });
ok('no console errors / warnings', errs.length === 0, errs.slice(0, 8));
INFO.ev = EVM;
// tools/smoke.cjs prints the report with console.log + process.exit: on macOS a pipe keeps only ~8 KB, so the report stays compact
// (failed infos as short JSON strings, the INFO bag reduced to a few keys).
{
  const R = done();
  R.failed = R.failed.slice(0, 14).map((f) => ({ name: f.name.slice(0, 150), info: f.info === undefined ? undefined : JSON.stringify(f.info).slice(0, 360) }));
  const keep = {};
  for (const k of ['sectionNow', 'collide', 'walkPortal', 'guards', 'drink', 'shots']) if (INFO[k] !== undefined) keep[k] = INFO[k];
  R.info = JSON.stringify(keep).slice(0, 1200);
  return R;
}
