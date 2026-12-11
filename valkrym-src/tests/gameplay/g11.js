// G11 — v5 visual pass (CONTRACT §22.19 g11, §22.16, §22.8.6, §22.13, §19.6): Runenmagie tab (tabs fit, trees without horizontal
// scroll, prerequisite lines drawn), every scholar tab, portal + scholar in Kattegat by day and night, every spell at rank I and IV
// (FX numbers + screenshots; the simulation is frozen while a shot is taken, so short beams / flashes are really in the picture),
// mana bar, spell bar with a cooldown overlay (no overlap with hotbar / prompt), light count unchanged after casting everything,
// village draw calls ≤ §19.6 budget (140) + 12, and an old v4 save (no `magic`, no `player.mana`) loaded through the real
// pause → „Spielstand aus Datei laden“ path → full mana, 0 talents.
// Viewport: the scenario adapts to the window it runs in. `node tests/local.cjs g11` runs 1280×720; the 1024×640 pass is the same
// file through tools/smoke.cjs: node tools/smoke.cjs --w 1024 --h 640 --seconds 1 --eval <TESTOUT>/out/g11.full.js [--file …]
// (local.cjs has no size switch). Screenshot names carry the size: g11-<w>x<h>-<name>.png.
// Real player paths everywhere (keyAs for Z U G Y, Tab + tab clicks, E at scholar / portal, DOM clicks, file input);
// G.debug + direct G.magic state only for setup (levels, talents, tomes → rank-ups, cooldown reset between the rank I / IV shots).
adv(1);
const W = G.world, UI = G.ui, S = G.state, CR = G.creatures, M = G.magic, V = W && W.village;
const VW = window.innerWidth, VH = window.innerHeight, SZ = VW + 'x' + VH;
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
const EVM = { last: null };
for (const n of ['talentsChanged', 'spellRankChanged', 'spellBarChanged', 'staffChanged', 'spellCast', 'superconduct', 'loaded']) G.events.on(n, (p) => { EVM[n] = (EVM[n] || 0) + 1; if (n === 'spellCast' && p) EVM.last = { id: p.id, rank: p.rank }; });
const notesSince = (n) => NOTES.slice(n).map((x) => x.t);
const rect = (el) => { el = typeof el === 'string' ? q1(el) : el; if (!el) return null; const r = el.getBoundingClientRect(); return { l: r2(r.left), t: r2(r.top), r: r2(r.right), b: r2(r.bottom), w: r2(r.width), h: r2(r.height) }; };
const overlap = (a, b) => !!a && !!b && a.l < b.r - 0.5 && b.l < a.r - 0.5 && a.t < b.b - 0.5 && b.t < a.b - 0.5;
const inView = (a) => !!a && a.l >= -0.5 && a.t >= -0.5 && a.r <= VW + 0.5 && a.b <= VH + 0.5;
const inside = (a, b, pad = 1) => !!a && !!b && a.l >= b.l - pad && a.r <= b.r + pad && a.t >= b.t - pad && a.b <= b.b + pad;
const chk = (name, cond, info) => ok(name, cond, info === undefined ? undefined : (typeof info === 'string' ? info : JSON.stringify(info)).slice(0, 260));
const sec = async (name, fn) => { INFO.sectionNow = name; try { await fn(); } catch (e) { chk('section ' + name + ' ran without exception', false, String(e && e.stack || e).slice(0, 600)); } };

// Freeze the simulation while a screenshot is taken: the rAF loop keeps rendering but steps nothing (a 0.18 s beam would
// otherwise be gone after the 3 frames + capture of a software-rendered shot).
let FROZEN = false;
{ const realStep = G.loop.step.bind(G.loop); G.loop.step = function (dt, endFrame) { if (FROZEN) { if (endFrame !== false && G.input) G.input.endFrame(); return; } return realStep(dt, endFrame); }; }
const SHOTS_TAKEN = [];
const fshot = async (name, setup) => { const n = 'g11-' + SZ + '-' + name; FROZEN = true; try { if (setup) setup(); await sleep(350); await shot(n); } finally { FROZEN = false; } SHOTS_TAKEN.push(n); };
const shotUI = async (name) => { await sleep(420); const n = 'g11-' + SZ + '-' + name; await shot(n); SHOTS_TAKEN.push(n); };

const KEYQ = [['KeyY', 'z'], ['KeyU', 'u'], ['KeyG', 'g'], ['KeyZ', 'y']];        // QWERTZ codes of the labels Z U G Y
const castKey = (i) => keyAs(KEYQ[i][0], KEYQ[i][1]);
const HPLOG = []; INFO.hpLog = HPLOG;
// heal-guarded advance (boars fight back, storms shake)
const advK = (s) => { const n = Math.max(1, Math.round(s / (1 / 30))); for (let i = 0; i < n; i++) { step(1); if (!P.dead && P.hp < P.attr.maxHp * 0.6) { HPLOG.push({ low: Math.round(P.hp), at: INFO.sectionNow }); P.hp = P.attr.maxHp; } if (!P.dead) { P.hunger = 100; P.thirst = 100; } } };
const RANK_FX = (typeof MAGIC !== 'undefined' && MAGIC.RANK_FX) || [1, 1.2, 1.45, 1.75];
const near = (a, b, eps) => typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) <= eps;

G.debug.setTime(0.45);
chk('precondition: G.magic present', !!M && typeof M.cast === 'function');

// ── 1. mage at level 40, thunder tree learned (spell bar Z U G Y = bolt chain nova storm) ────────────────────────────
const sp0 = W.spawnPoint;
let SPOT = null;
await sec('setup', async () => {
  G.debug.mage(40); step(2);
  G.debug.give('rune_tome', 120);
  P.attr.carry = 50000;                                   // 120 tomes weigh 120 kg: no „Überladen“ badge in the shots
  G.debug.silver(2000);
  const L = G.debug.learn(['th_bolt', 'th_wrath:5', 'th_swift:3', 'th_focus:3', 'th_reach:2', 'th_charge:5', 'th_chain', 'th_arc:3', 'th_static:3', 'th_storm:5', 'th_nova', 'th_ragnarok']);
  chk('setup: thunder path learned up to Ragnarök (level ≥ 34 for rank IV)', !!L && L.ok && M.knows('storm') && G.craft.level >= 34, L);
  chk('setup: bar = bolt, chain, nova, storm', M.bar.join() === 'bolt,chain,nova,storm', M.bar.slice());
  chk('setup: iron staff equipped', !!M.staff && M.staff.id === 'rune_staff_iron', M.staff);
  SPOT = flatSpot(['meadow', 'beach'], { x: sp0.x, z: sp0.z - 40 }, 0, 220, 18, 10) || { x: sp0.x, z: sp0.z - 40 };
  INFO.spot = { x: r2(SPOT.x), z: r2(SPOT.z) };
});

// ── 2. HUD: mana bar, spell bar (cooldown overlay, no-mana state), no overlap with hotbar / prompt / left HUD ────────
await sec('hud', async () => {
  G.debug.tp(SPOT.x, SPOT.z); step(3); clearWild(120);
  G.debug.manaFull(); step(2); await frames(2);
  const mp = q1('.bar-mp .bar-txt'), mx = P.maxMana();
  INFO.manaBar = { txt: mp && mp.textContent, mana: r2(P.mana), max: mx, rect: rect('.bar-mp') };
  chk('mana bar shown with „<mana> / <max>“ (full: ' + mx + ' / ' + mx + ')', vis('.bar-mp') && !!mp && mp.textContent.trim() === Math.round(P.mana) + ' / ' + Math.round(mx), INFO.manaBar);
  const bars = qa('#hud-bars .bar').map((b) => b.className.replace(/^bar\s*/, ''));
  chk('mana bar sits between stamina and hunger', bars.indexOf('bar-mp') === bars.indexOf('bar-st') + 1 && bars.indexOf('bar-hu') === bars.indexOf('bar-mp') + 1, bars);
  {
    const fill = q1('.bar-mp .bar-fill');
    const c = fill ? getComputedStyle(fill).backgroundImage + ' ' + getComputedStyle(fill).backgroundColor : '';
    const th = q1('.bar-th .bar-fill'), ct = th ? getComputedStyle(th).backgroundImage + ' ' + getComputedStyle(th).backgroundColor : '';
    INFO.manaColor = { mana: c.slice(0, 160), thirst: ct.slice(0, 160) };
    chk('mana bar colour differs from the thirst bar', !!c && c !== ct, INFO.manaColor);
  }
  chk('spell bar visible (a spell is known), 4 slots with Z U G Y', vis('#hud-spells') && qa('#hud-spells .spell-slot').length === 4 &&
    qa('#hud-spells .spell-slot kbd').map((k) => k.textContent).join('') === 'ZUGY', qa('#hud-spells .spell-slot kbd').map((k) => k.textContent));
  // cooldown overlay: cast the storm (90 s) and the bolt
  const T = G.debug.spellTarget('boar', 14);
  castKey(3); advK(0.6); castKey(0); step(2);
  await frames(2);
  const sl = (i) => q1('#hud-spells .spell-slot[data-bar="' + i + '"]');
  const cdOf = (i) => { const e = sl(i); if (!e) return null; const tr = e.querySelector('.sp-cd i').style.transform; const m = /scaleY\(([\d.]+)\)/.exec(tr || ''); return { cls: e.className, q: m ? +m[1] : null, t: e.querySelector('.sp-cdt').textContent, cost: e.querySelector('.sp-cost').textContent }; };
  INFO.cd = { storm: cdOf(3), bolt: cdOf(0), chain: cdOf(1), stormCd: r2(M.cooldowns.storm), boltCd: r2(M.cooldowns.bolt) };
  chk('storm slot: class cooling, overlay scaleY ≈ cd/cdMax (≥ 0.95), whole seconds shown', !!INFO.cd.storm && /cooling/.test(INFO.cd.storm.cls) && INFO.cd.storm.q >= 0.95 &&
    INFO.cd.storm.t === String(Math.ceil(M.cooldowns.storm)), INFO.cd);
  chk('bolt slot cooling with a seconds text (≥ 1 s → integer, else „0,x“)', !!INFO.cd.bolt && /cooling/.test(INFO.cd.bolt.cls) && /^(\d+|0,\d)$/.test(INFO.cd.bolt.t), INFO.cd);
  chk('slot costs shown (bolt ' + Math.round(M.spellValue('bolt', 'cost')) + ', storm ' + Math.round(M.spellValue('storm', 'cost')) + ')',
    !!INFO.cd.bolt && INFO.cd.bolt.cost === String(Math.round(M.spellValue('bolt', 'cost'))) && INFO.cd.storm.cost === String(Math.round(M.spellValue('storm', 'cost'))), INFO.cd);
  const hs = rect('#hud-spells'), hot = rect('#hud-hotrow'), held = rect('#hud-held'), left = rect('#hud-left'), xp = rect('#hud-xp'), tr = rect('#hud-tr');
  INFO.hudRects = { spells: hs, hot, held, left, xp, vw: VW, vh: VH };
  chk('spell bar above the hotbar row, no overlap, inside the window', !!hs && !!hot && hs.b <= hot.t + 1 && !overlap(hs, hot) && inView(hs), INFO.hudRects);
  chk('spell bar does not overlap the left HUD (bars / buffs) or the minimap', !overlap(hs, left) && !overlap(hs, tr), INFO.hudRects);
  chk('spell bar centred under the crosshair (|centre − w/2| ≤ 40 px)', !!hs && Math.abs((hs.l + hs.r) / 2 - VW / 2) <= 40, INFO.hudRects);
  {
    const ico = q1('#hud-spells .spell-slot.cooling .sp-ico'), ov = q1('#hud-spells .spell-slot.cooling .sp-cd i');
    const f = ico ? getComputedStyle(ico).filter : '', bg = ov ? getComputedStyle(ov).backgroundColor : '';
    const br = /brightness\(([\d.]+)\)/.exec(f), al = /rgba\([^)]*,\s*([\d.]+)\)/.exec(bg);
    INFO.cdIcon = { filter: f, overlay: bg };
    chk('final: a cooling icon stays recognisable (icon brightness ≥ 0.85, overlay alpha ≤ 0.55)', !!br && +br[1] >= 0.85 && !!al && +al[1] <= 0.55, INFO.cdIcon);
  }
  await fshot('hud-spellbar-cooldown');
  // final fix: the spell bar hides in build mode (casting is refused there)
  key('KeyB'); step(3); await frames(1);
  INFO.buildBar = { build: !!(G.building && G.building.active), spells: vis('#hud-spells') };
  chk('final: build mode hides the HUD spell bar', INFO.buildBar.build && !INFO.buildBar.spells, INFO.buildBar);
  key('KeyB'); step(3); await frames(1);
  chk('final: leaving build mode shows it again', !(G.building && G.building.active) && vis('#hud-spells'), { build: G.building && G.building.active });
  // final fix: „Rang II“ never breaks in a notification (also without parentheses)
  UI.notify('Ruf der Geisterwölfe erreicht Rang II!', 'level'); step(2); await frames(1);
  { const fe = qa('#hud-feed *').map((e) => e.textContent).filter((t) => /erreicht Rang/.test(t)).pop() || '';
    INFO.nbsp = JSON.stringify(fe.slice(-14));
    chk('final: „… erreicht Rang\u00a0II!“ is shown with a no-break space', fe.indexOf('Rang\u00a0II!') >= 0, INFO.nbsp); }
  // not enough mana: the slots turn .nomana
  P.mana = 3; step(2); await frames(1);
  INFO.nomana = qa('#hud-spells .spell-slot').map((e) => e.classList.contains('nomana'));
  chk('mana 3: every slot whose cost > 3 shows .nomana', INFO.nomana.length === 4 && INFO.nomana.every((v) => v), INFO.nomana);
  {
    const t = q1('.bar-mp .bar-txt') ? q1('.bar-mp .bar-txt').textContent.trim() : '';
    const okT = [Math.floor(P.mana), Math.round(P.mana), Math.ceil(P.mana)].some((v) => t === v + ' / ' + Math.round(P.maxMana()));
    chk('mana bar text follows the low mana (' + r2(P.mana) + ' → „' + Math.ceil(P.mana) + ' / ' + Math.round(P.maxMana()) + '“)', okT, { t, mana: r2(P.mana) });
  }
  await fshot('hud-nomana');
  G.debug.manaFull(); step(2);
  if (T && T.alive !== false) CR.damage(T, 1e9, {});
});

// ── 3. Runenmagie tab: tab row fits, trees without horizontal scroll, lines drawn, talent tooltip ──────────────────
await sec('magic-tab', async () => {
  key('Tab'); step(3);
  const tb = q1('#ui-tabs .tab[data-tab="magic"]');
  if (tb) { tb.click(); step(6); }
  await frames(2); await sleep(420);
  chk('Tab → click „Runenmagie“: #view-magic visible', UI.modal === 'menu' && vis('#view-magic'), { modal: UI.modal, tab: UI.tab });
  const tabsEl = q1('#ui-tabs'), tabs = qa('#ui-tabs .tab');
  const tr = rect(tabsEl), title = rect('#ui-title'), right = rect('#ui-headright'), panel = rect('#ui-panel');
  // the label = the tab's text nodes (the point badge is absolutely placed over the corner on purpose)
  const labelRect = (t) => { const rg = document.createRange(); let r = null; for (const n of t.childNodes) if (n.nodeType === 3 && n.textContent.trim()) { rg.selectNodeContents(n); const b = rg.getBoundingClientRect(); r = r ? { l: Math.min(r.l, b.left), r: Math.max(r.r, b.right), t: Math.min(r.t, b.top), b: Math.max(r.b, b.bottom) } : { l: b.left, r: b.right, t: b.top, b: b.bottom }; } return r; };
  const labelOk = (t) => { const a = labelRect(t), b = rect(t); return !!a && a.l >= b.l - 0.5 && a.r <= b.r + 0.5; };
  INFO.tabs = { n: tabs.length, sw: tabsEl && tabsEl.scrollWidth, cw: tabsEl && tabsEl.clientWidth, row: tr, title, right, panel,
    each: tabs.map((t) => ({ id: t.dataset.tab, r: rect(t), label: labelOk(t), txt: t.textContent.trim() })) };
  chk('6 tabs incl. „Runenmagie“', tabs.length === 6 && !!tb && /Runenmagie/.test(tb.textContent), INFO.tabs.each.map((t) => t.txt));
  chk('#ui-tabs: no overflow (scrollWidth ≤ clientWidth) at ' + SZ, !!tabsEl && tabsEl.scrollWidth <= tabsEl.clientWidth + 1, { sw: INFO.tabs.sw, cw: INFO.tabs.cw });
  chk('every tab inside the tab row, labels not clipped, no tab under the title / Esc block', tabs.every((t) => inside(rect(t), tr, 1) && labelOk(t) && !overlap(rect(t), title) && !overlap(rect(t), right)), INFO.tabs.each.map((e) => e.id + ':' + e.label + ':' + e.r.l + '-' + e.r.r).join(' ') + ' row ' + tr.l + '-' + tr.r + ' title.r ' + title.r + ' right.l ' + right.l);
  chk('tabs in ONE row (same top ± 2 px)', tabs.length > 0 && tabs.every((t) => Math.abs(rect(t).t - rect(tabs[0]).t) <= 2), INFO.tabs.each.map((t) => t.r.t));
  chk('menu panel inside the window', inView(panel), { panel, VW, VH });
  const trees = q1('#view-magic .mag-trees'), treeEls = qa('#view-magic .mag-tree');
  INFO.trees = { sw: trees && trees.scrollWidth, cw: trees && trees.clientWidth, sh: trees && trees.scrollHeight, ch: trees && trees.clientHeight, r: rect(trees), each: treeEls.map((t) => rect(t)) };
  chk('.mag-trees: 3 trees, no horizontal scroll (scrollWidth ≤ clientWidth)', treeEls.length === 3 && !!trees && trees.scrollWidth <= trees.clientWidth + 1, INFO.trees);
  chk('each tree fully inside .mag-trees horizontally', treeEls.every((t) => { const a = rect(t), b = rect(trees); return a.l >= b.l - 1 && a.r <= b.r + 1; }), INFO.trees);
  {
    const bad = [];
    for (const t of treeEls) { const tr_ = rect(t); for (const b of t.querySelectorAll('.mag-talent')) { const r = rect(b); if (r.l < tr_.l - 1 || r.r > tr_.r + 1 || r.w < 18) bad.push({ id: b.dataset.talent, r }); } }
    // talents in the same tree never overlap each other
    for (const t of treeEls) { const bs = Array.from(t.querySelectorAll('.mag-talent')).map((b) => ({ id: b.dataset.talent, r: rect(b) })); for (let i = 0; i < bs.length; i++) for (let k = i + 1; k < bs.length; k++) if (overlap(bs[i].r, bs[k].r)) bad.push({ overlap: [bs[i].id, bs[k].id] }); }
    INFO.talentLayout = bad.slice(0, 6);
    chk('18 talent buttons per tree, inside their tree, ≥ 18 px wide, none overlapping', treeEls.every((t) => t.querySelectorAll('.mag-talent').length === 18) && bad.length === 0, INFO.talentLayout);
  }
  {
    const per = treeEls.map((t) => {
      const ls = Array.from(t.querySelectorAll('line.mag-link'));
      return { tree: t.dataset.tree, n: ls.length, on: ls.filter((l) => l.classList.contains('on')).length,
        drawn: ls.filter((l) => { const r = l.getBoundingClientRect(); const cs = getComputedStyle(l); return Math.max(r.width, r.height) >= 6 && cs.stroke !== 'none' && parseFloat(cs.strokeWidth) > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; }).length };
    });
    INFO.links = per;
    chk('prerequisite lines: ≥ 4 per tree, every one drawn (length ≥ 6 px, stroke)', per.length === 3 && per.every((p) => p.n >= 4 && p.drawn === p.n), per);
    const th = per.find((p) => p.tree === 'thunder');
    chk('thunder tree: the lines of maxed prerequisites are lit (class on ≥ 3)', !!th && th.on >= 3, per);
  }
  const vm = q1('#view-magic');
  chk('#view-magic itself does not scroll horizontally', !!vm && vm.scrollWidth <= vm.clientWidth + 1, { sw: vm && vm.scrollWidth, cw: vm && vm.clientWidth });
  const side = q1('#view-magic .mag-side');
  chk('side column (staff, bar, book) visible inside the panel', vis(side) && inside(rect(side), panel, 1), { side: rect(side), panel });
  chk('magic footer hint „Z U G Y wirken“', /Talent steigern/.test((q1('#ui-foot') || {}).textContent || '') && qa('#ui-foot kbd').map((k) => k.textContent).join('').indexOf('ZUGY') >= 0, (q1('#ui-foot') || {}).textContent);
  await shotUI('magic-tab');
  // tooltip of a partial / locked talent (hover)
  const tal = q1('#view-magic .mag-talent[data-talent="fr_avatar"]') || q1('#view-magic .mag-talent');
  if (tal) {
    const r = tal.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    tal.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, clientX: cx, clientY: cy }));
    window.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: cx, clientY: cy }));
    step(2); await frames(2);
    const tip = q1('#ui-tip');
    const full = tip ? tip.textContent.replace(/\s+/g, ' ') : '';
    INFO.tip = { show: !!tip && tip.classList.contains('show'), r: rect(tip), req: (full.match(/Benötigt[^.]*\./g) || []).join(' | ') };
    chk('talent tooltip (Gletscher-Avatar): shown, inside the window, names both requirements (tier + Blizzard)', INFO.tip.show && inView(INFO.tip.r) && /Gletscher-Avatar/.test(full) &&
      /Benötigt 30 Punkte im Pfad des Frosts\./.test(full) && /Benötigt: Blizzard – Zorn von Niflheim \(0\/1\)\./.test(full), INFO.tip);
    await shotUI('magic-tooltip');
    tal.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, clientX: 2, clientY: 2 }));
    step(1);
  }
  key('Escape'); step(3);
  chk('Escape closes the menu', !S.menuOpen && UI.modal === null, UI.modal);
});

// ── 4. village: scholar + portal by day / night, prompt vs spell bar, scholar modal tabs, draw calls ─────────────────
await sec('village', async () => {
  chk('village.scholar + village.portal exist', !!V && !!V.scholar && !!V.portal, V && { s: !!V.scholar, p: !!V.portal });
  const po = V.portal, sc = V.scholar;
  const fx = Math.sin(po.yaw), fz = Math.cos(po.yaw);                    // portal forward
  const vx = po.x + fx * 10.5 + fz * 4.5, vz = po.z + fz * 10.5 - fx * 4.5;  // in front of the arch, on the scholar's side (away from the quest stone)
  const look = () => { const mx = (po.x * 0.6 + sc.x * 0.4), mz = (po.z * 0.6 + sc.z * 0.4); G.debug.tp(vx, vz); step(2); face(mx, mz, 0.04); step(3); };
  G.debug.setTime(0.45); look(); clearWild(150); step(3); await frames(2);
  INFO.villageView = { x: r2(P.pos.x), z: r2(P.pos.z), dPortal: r2(dist2(P.pos, po)) };
  await fshot('village-portal-scholar-day');
  // draw calls (renderer.info after one direct render, shadow pass included): the whole village (root 'village') on vs off.
  // (a) an overview camera above the square that frames the whole outpost, (b) the player's camera at 4 headings from here.
  {
    const root = G.scene.getObjectByName('village');
    const vil = W._vil;
    const parts = [vil && vil.portal && vil.portal.group, vil && vil.plate && vil.plate.sprite, vil && Array.isArray(vil.npcs) ? (vil.npcs.find((n) => n.data === sc) || {}).model : null];
    const partObjs = parts.map((p) => (p && p.group ? p.group : p)).filter((o) => o && typeof o.visible === 'boolean');
    const render = () => { G.renderer.render(G.scene, G.camera); return G.renderer.info.render.calls; };
    const measure = () => {
      const on = render();
      root.visible = false; const off = render(); root.visible = true;
      const pv = partObjs.map((o) => o.visible); partObjs.forEach((o) => { o.visible = false; }); const noV5 = render(); partObjs.forEach((o, i) => { o.visible = pv[i]; });
      return { on, village: on - off, v5: on - noV5 };
    };
    const res = [];
    const yaw0 = P.camYaw;
    for (const dy of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) { P.camYaw = yaw0 + dy; P.yaw = P.camYaw; step(2); res.push(measure()); }
    P.camYaw = yaw0; P.yaw = yaw0; step(2);
    // overview: frozen sim, camera 95 m above / 120 m south-east of the square, looking at it
    let over = null;
    FROZEN = true;
    try {
      const cam = G.camera, p0 = cam.position.clone(), q0 = cam.quaternion.clone();
      cam.position.set(V.x + 60, (V.y || 3) + 95, V.z + 105); cam.lookAt(V.x, V.y || 3, V.z); cam.updateMatrixWorld(true);
      over = measure();
      cam.position.copy(p0); cam.quaternion.copy(q0); cam.updateMatrixWorld(true);
    } finally { FROZEN = false; }
    let meshes = 0, sprites = 0, shadow = 0;
    if (partObjs[0]) partObjs[0].traverse((o) => { if (o.isMesh && o.visible) { meshes++; if (o.castShadow) shadow++; } if (o.isSprite) sprites++; });
    INFO.drawCalls = { over, views: res.map((r) => r.village + '/' + r.v5).join(' '), portal: { meshes, sprites, shadow } };
    const mxV = Math.max(over ? over.village : 0, ...res.map((r) => r.village));
    chk('village draw calls (root on − off; overview + 4 headings, shadow pass incl.) ≤ 140 + 12 = 152', !!root && mxV > 0 && mxV <= 152, INFO.drawCalls);
    INFO.v5Calls = Math.max(over ? over.v5 : 0, ...res.map((r) => r.v5));
    // the „+ 12“ of §22.19 is the allowance for the v5 objects: portal + scholar + nameplate (main + shadow pass)
    chk('v5 village objects (portal + scholar + nameplate) add ≤ 12 draw calls', partObjs.length === 3 && INFO.v5Calls <= 12, { v5: INFO.v5Calls, parts: partObjs.length });
  }
  G.debug.setTime(0.97); step(3); look(); await frames(3);
  await fshot('village-portal-scholar-night');
  // close-up: the portal at night (rune glow) and the scholar with his nameplate
  G.debug.portal(); step(3); P.camPitch = 0.05; step(2);
  await fshot('portal-night-close');
  G.debug.setTime(0.45); step(3); await frames(2);
  await fshot('portal-day-close');
  G.debug.scholar(); step(4);
  const lbl = P.interactTarget && P.interactTarget.label;
  chk('scholar prompt „[E] Eyvind Runenseher – Runen-Gelehrter“', lbl === '[E] Eyvind Runenseher – Runen-Gelehrter', lbl);
  await frames(2);
  const pr = rect('#hud-prompt'), hs = rect('#hud-spells'), hot = rect('#hud-hotrow'), held = rect('#hud-held');
  INFO.promptRects = { prompt: pr, spells: hs, hot, held, pvis: vis('#hud-prompt'), svis: vis('#hud-spells') };
  chk('prompt + spell bar both visible, no overlap (prompt ↔ spells ↔ hotbar ↔ held item)', INFO.promptRects.pvis && INFO.promptRects.svis && !overlap(pr, hs) && !overlap(hs, hot) && !overlap(pr, hot) && (!vis('#hud-held') || !overlap(hs, held)), INFO.promptRects);
  P.camYaw += 0.55; step(3); await frames(1);
  await fshot('scholar-prompt');
  G.debug.scholar(); step(3);
  // scholar modal (E) — every tab
  key('KeyE'); step(4); await frames(2);
  chk('E opens the scholar modal (tab respec)', UI.modal === 'scholar' && vis('#view-scholar') && !!q1('.sch-tab.on[data-stab="respec"]'), { modal: UI.modal, on: (q1('.sch-tab.on') || {}).dataset });
  const schTabs = qa('#view-scholar .sch-tab');
  INFO.schTabs = schTabs.map((t) => ({ s: t.dataset.stab, txt: t.textContent.trim(), r: rect(t) }));
  chk('4 scholar tabs (Umskillen · Runen sockeln · Zauber-Ränge · Runen-Dungeons (Portale)) in one row, inside the panel', schTabs.length === 4 &&
    INFO.schTabs.map((t) => t.txt).join('|') === 'Umskillen|Runen sockeln|Zauber-Ränge|Runen-Dungeons (Portale)' &&
    schTabs.every((t) => Math.abs(rect(t).t - rect(schTabs[0]).t) <= 2 && inside(rect(t), rect('#ui-panel'), 1) && t.scrollWidth <= t.clientWidth + 1), INFO.schTabs);
  const views = {};
  for (const st of ['respec', 'socket', 'ranks', 'dungeons']) {
    const b = q1('#view-scholar .sch-tab[data-stab="' + st + '"]');
    if (b) { b.click(); step(4); }
    await frames(2);
    const v = q1('#view-scholar'), pnl = rect('#ui-panel');
    const kids = Array.from(v.querySelectorAll('button, .rd-card, .sch-sock, .mag-spell')).filter((e) => vis(e));
    const outside = kids.filter((e) => { const r = rect(e); return r.l < pnl.l - 1 || r.r > pnl.r + 1; }).map((e) => (e.className || e.tagName) + ':' + e.textContent.trim().slice(0, 30));
    views[st] = { on: !!q1('#view-scholar .sch-tab.on[data-stab="' + st + '"]'), sw: v.scrollWidth, cw: v.clientWidth, outside: outside.slice(0, 5), txt: v.textContent.replace(/\s+/g, ' ').slice(0, 160) };
    chk('scholar tab ' + st + ': active, no horizontal overflow, no control outside the panel', views[st].on && v.scrollWidth <= v.clientWidth + 1 && outside.length === 0, views[st]);
    await shotUI('scholar-' + st);
  }
  INFO.scholarViews = views;
  chk('dungeons tab: 3 cards „Versiegelt“, enter buttons disabled', qa('#view-scholar .rd-card').length === 3 && qa('#view-scholar [data-act="dungeon-enter"]').length === 3 &&
    qa('#view-scholar [data-act="dungeon-enter"]').every((b) => b.disabled) && (q1('#view-scholar').textContent.match(/Versiegelt/g) || []).length >= 3, views.dungeons);
  key('Escape'); step(3);
  chk('Escape closes the scholar modal', !S.menuOpen && UI.modal === null, UI.modal);
  // E at the portal → dungeons tab
  G.debug.portal(); step(4);
  key('KeyE'); step(4); await frames(2);
  chk('E at the portal opens the dungeons tab', UI.modal === 'scholar' && !!q1('.sch-tab.on[data-stab="dungeons"]') && qa('#view-scholar .rd-card').length === 3, UI.modal);
  key('Escape'); step(3);
});

// ── 5. every spell at rank I and IV (cast with the real keys; FX numbers + frozen screenshots) ───────────────────────
const FXLOG = {};
const prep = (id) => { M.cooldowns[id] = 0; M.gcd = 0; G.debug.manaFull(); G.debug.heal(); };
const rankTo = (id, r) => { let g = 0; while (M.spellRank(id) < r && g++ < 4) { const res = M.rankUp(id); if (!res || !res.ok) { INFO['rankFail_' + id] = res; break; } } return M.spellRank(id); };
// Casts bar slot `slot` with its key; returns { cast, rank, manaSpent, cost }.
const castCheck = (slot, id, rank) => {
  prep(id);
  const c0 = EVM.spellCast || 0, m0 = P.mana, cost = M.spellValue(id, 'cost');
  castKey(slot);
  const out = { cast: (EVM.spellCast || 0) - c0, ev: EVM.last, manaSpent: r2(m0 - P.mana), cost };
  chk(id + ' rank ' + rank + ': key ' + 'ZUGY'[slot] + ' casts it (spellCast id/rank, mana − ' + cost + ')', out.cast === 1 && !!out.ev && out.ev.id === id && out.ev.rank === rank && Math.abs(out.manaSpent - cost) < 1.0, out);
  return out;
};
const newestBeam = () => { let b = null; for (const q of M._beams || []) if (q.active && (!b || q.born > b.born)) b = q; return b; };
const activeBeams = () => (M._beams || []).filter((q) => q.active);
const spot = () => { G.debug.tp(SPOT.x, SPOT.z); step(2); clearWild(80); for (const c of (CR.spiritWolves ? CR.spiritWolves() : [])) void c; };
const fx = (r) => RANK_FX[r - 1];
const beef = (c) => { if (c) { c.maxHp = 5000; c.hp = 5000; c.state = 'idle'; c.target = null; } return c; };   // targets survive rank IV for the shots
const tgt = (species, d) => beef(G.debug.spellTarget(species, d));
// a side view of a beam (frozen sim): camera 8 m beside the beam's middle; the beam ribbons are re-faced to it (dt 0, no ageing)
const sideCam = (B) => () => {
  if (!B) return;
  const mx = (B.ax + B.bx) / 2, my = (B.ay + B.by) / 2, mz = (B.az + B.bz) / 2;
  let dx = B.bx - B.ax, dz = B.bz - B.az; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
  G.camera.position.set(mx - dz * 8, my + 1.6, mz + dx * 8); G.camera.lookAt(mx, my, mz); G.camera.updateMatrixWorld(true);
  if (typeof M._updateBeams === 'function') M._updateBeams(0);
};

await sec('thunder-spells', async () => {
  spot();
  for (const r of [1, 4]) {
    if (r === 4) for (const id of ['bolt', 'chain', 'nova', 'storm']) rankTo(id, 4);
    chk('thunder spells at rank ' + r, ['bolt', 'chain', 'nova', 'storm'].every((id) => M.spellRank(id) === r), ['bolt', 'chain', 'nova', 'storm'].map((id) => M.spellRank(id)));
    // bolt
    spot();
    let T = tgt('boar', 12);
    const hb = T ? T.hp : 0;
    castCheck(0, 'bolt', r);
    const B = newestBeam();
    const bInfo = { width: B && r2(B.width), strands: B && B.strands, endS: B && r2(B.endS), hp: [r2(hb), T && r2(T.hp)] };
    (FXLOG.bolt = FXLOG.bolt || {})[r] = bInfo;
    chk('bolt ' + r + ': beam visible, width 0.42×' + fx(r) + ', ' + (r >= 3 ? 3 : 2) + ' strands, target hit', !!B && B.line.visible && B.ribbon.visible && near(B.width, 0.42 * fx(r), 0.005) && B.strands === (r >= 3 ? 3 : 2) && !!T && T.hp < hb, bInfo);
    await fshot('bolt-r' + r);
    await fshot('bolt-r' + r + '-side', sideCam(B));
    advK(0.6);
    // chain: target + 3 boars around it
    spot();
    T = tgt('boar', 11);
    const ex = [];
    for (let i = 0; i < 3; i++) { const c = beef(CR.spawn('boar', T.pos.x + (i + 1) * 3.2, T.pos.z + (i % 2 ? 1.2 : -1.2), { level: 1 })); if (c) ex.push(c); }
    step(1);
    const all = [T, ...ex], h0 = all.map((c) => c.hp);
    castCheck(1, 'chain', r);
    let maxBeams = activeBeams().length;
    for (let i = 0; i < 4; i++) { step(1); maxBeams = Math.max(maxBeams, activeBeams().length); }
    const hit = all.filter((c, i) => c.hp < h0[i] || c.alive === false).length;
    (FXLOG.chain = FXLOG.chain || {})[r] = { hit, maxBeams, n: all.length };
    chk('chain ' + r + ': ≥ 3 boars hit, ≥ 2 beams alive at once', hit >= 3 && maxBeams >= 2, FXLOG.chain[r]);
    await fshot('chain-r' + r);
    advK(0.6);
    // nova: a boar 4 m ahead
    spot();
    const N = beef(CR.spawn('boar', P.pos.x + Math.sin(P.camYaw) * 4, P.pos.z + Math.cos(P.camYaw) * 4, { level: 1 }));
    P.camPitch = 0.35; step(2);
    const hn = N ? N.hp : 0;
    castCheck(2, 'nova', r);
    step(3);
    const nv = M._nova;
    const nInfo = { r: nv && r2(nv.r), want: r2(M.spellValue('nova', 'radius', r)), vis: !!nv && nv.mesh.visible, hp: [r2(hn), N && r2(N.hp)] };
    (FXLOG.nova = FXLOG.nova || {})[r] = nInfo;
    chk('nova ' + r + ': dome visible, radius = spellValue (' + nInfo.want + ' m), boar hit', nInfo.vis && near(nInfo.r, nInfo.want, 0.01) && !!N && (N.hp < hn || N.alive === false), nInfo);
    await fshot('nova-r' + r);
    advK(0.8);
    // storm: 3 boars at the aimed point
    spot();
    T = tgt('boar', 16);
    for (let i = 0; i < 2; i++) beef(CR.spawn('boar', T.pos.x + (i ? 3 : -3), T.pos.z + 2, { level: 1 }));
    T = tgt('boar', 16);
    castCheck(3, 'storm', r);
    let strikeBeam = null;
    for (let i = 0; i < 60 && !strikeBeam; i++) { advK(1 / 30); const b = newestBeam(); if (b && b.ay - b.by > 15) strikeBeam = b; }
    const Z = (M._zones || []).find((z) => z.active && z.kind === 'storm'), cl = M._cloud;
    const want = Z ? Z.r * (0.85 + 0.25 * fx(r)) * 1.15 : null;
    const sInfo = { zoneR: Z && r2(Z.r), wantR: r2(M.spellValue('storm', 'radius', r)), cloud: cl && r2(cl.disc.scale.x), wantCloud: want && r2(want), cloudVis: !!cl && cl.grp.visible, strike: !!strikeBeam, strikeW: strikeBeam && r2(strikeBeam.width) };
    (FXLOG.storm = FXLOG.storm || {})[r] = sInfo;
    chk('storm ' + r + ': zone radius = spellValue, cloud disc = R·(0.85+0.25·fx)·1.15, a strike beam from the sky', !!Z && near(Z.r, sInfo.wantR, 0.01) && sInfo.cloudVis && near(sInfo.cloud, sInfo.wantCloud, 0.02) && sInfo.strike, sInfo);
    P.camPitch = -0.3; step(2);                         // look up: the cloud sits 26.5 m above the ground
    await fshot('storm-r' + r);
    // wide view of the whole storm (cloud, strike, rune disc): camera 42 m from the zone centre, 12 m up
    if (Z) await fshot('storm-r' + r + '-wide', () => { const a = P.camYaw + Math.PI * 0.75; G.camera.position.set(Z.x + Math.sin(a) * 42, Z.y + 12, Z.z + Math.cos(a) * 42); G.camera.lookAt(Z.x, Z.y + 12, Z.z); G.camera.updateMatrixWorld(true); if (typeof M._updateBeams === 'function') M._updateBeams(0); });
    advK(10);
    chk('storm ' + r + ': zone and cloud gone after its duration', !(M._zones || []).some((z) => z.active) && !(cl && cl.grp.visible), (M._zones || []).map((z) => z.active));
  }
  const bw = FXLOG.bolt, sc = FXLOG.storm;
  chk('rank IV vs I: bolt beam width × 1.75, 3 strands instead of 2', !!bw && bw[1] && bw[4] && near(bw[4].width / bw[1].width, 1.75, 0.02) && bw[1].strands === 2 && bw[4].strands === 3, bw);
  chk('rank IV vs I: storm cloud radius larger (× ≥ 1.4)', !!sc && sc[1] && sc[4] && sc[4].cloud / sc[1].cloud >= 1.4, sc);
  chk('rank IV vs I: nova radius 8 → 11 (+ talents)', !!FXLOG.nova && FXLOG.nova[4] && FXLOG.nova[1] && near(FXLOG.nova[4].r - FXLOG.nova[1].r, 3, 0.01), FXLOG.nova);
  // final fix: on a hillside the storm's rune disc hugs the ground (lift = terrain above the fitted plane, ≤ 0.6 m)
  {
    let hill = null;
    for (let rr = 30; rr <= 600 && !hill; rr += 15) for (let a = 0; a < 6.28 && !hill; a += 0.25) {
      const x = sp0.x + Math.sin(a) * rr, z = sp0.z + Math.cos(a) * rr;
      const h = W.getHeight(x, z);
      if (h < 3 || VILLAGE_NEAR(x, z)) continue;
      const gx = (W.getHeight(x + 6, z) - W.getHeight(x - 6, z)) / 12, gz = (W.getHeight(x, z + 6) - W.getHeight(x, z - 6)) / 12;
      const g = Math.hypot(gx, gz);
      if (g > 0.35 && g < 0.8 && Math.min(W.getHeight(x + 8, z), W.getHeight(x - 8, z), W.getHeight(x, z + 8), W.getHeight(x, z - 8)) > 1) hill = { x, z, g: r2(g), gx, gz };
    }
    chk('setup: a hillside (gradient 0.35–0.8) for the storm disc', !!hill, hill);
    if (hill) {
      // stand 10 m downhill, look uphill and slightly down at the slope
      const gl = Math.hypot(hill.gx, hill.gz), ux = hill.gx / gl, uz = hill.gz / gl;
      G.debug.tp(hill.x - ux * 10, hill.z - uz * 10); step(3); clearWild(60);
      P.camYaw = Math.atan2(ux, uz); P.yaw = P.camYaw; P.camPitch = -0.05; step(2);
      M.cooldowns.storm = 0; M.gcd = 0; G.debug.manaFull();
      castKey(3); step(8);
      const Z = (M._zones || []).find((z) => z.active && z.kind === 'storm');
      const above = [];
      if (Z) {
        const p0 = Z.holder.position, q = Z.holder.quaternion, n = { x: 2 * (q.x * q.y - q.w * q.z), y: 1 - 2 * (q.x * q.x + q.z * q.z), z: 2 * (q.y * q.z + q.w * q.x) };
        for (let k = 0; k < 24; k++) {
          const a = k / 24 * Math.PI * 2, d = Z.r * (k % 2 ? 0.95 : 0.5);
          const x = Z.x + Math.cos(a) * d, z = Z.z + Math.sin(a) * d;
          const py = p0.y - (n.x * (x - p0.x) + n.z * (z - p0.z)) / n.y;
          above.push(py - W.getHeight(x, z));
        }
      }
      above.sort((a, b) => a - b);
      INFO.stormSlope = Z && { hill, centreLift: r2(Z.holder.position.y - Z.y), med: r2(above[12]), max: r2(above[23]), min: r2(above[0]) };
      chk('final: storm disc on a hillside — centre lift ≤ 0.72 m, median height over the ground ≤ 0.8 m, max ≤ 2 m (was up to 3.7)', !!Z && INFO.stormSlope.centreLift <= 0.72 && INFO.stormSlope.med <= 0.8 && INFO.stormSlope.max <= 2, INFO.stormSlope);
      await fshot('storm-slope');
      advK(10);
    }
  }
});

await sec('frost-spells', async () => {
  const s0 = G.craft.silver;
  const rr = M.respec({ free: true });
  chk('respec (setup) for the frost tree', !!rr && rr.ok, { rr, paid: s0 - G.craft.silver });
  const L = G.debug.learn(['fr_lance', 'fr_precision:5', 'fr_bite:3', 'fr_rime:3', 'fr_shards:5', 'fr_ward:3', 'fr_glacier:3', 'fr_shield', 'fr_shatter:2', 'fr_cold:5', 'fr_blizzard', 'fr_avatar', 'th_bolt']);
  chk('frost path learned (+ bolt for Supraleiter)', !!L && L.ok && M.knows('avatar') && M.knows('bolt'), L);
  chk('bar = lance, shield, blizzard, avatar', M.bar.join() === 'lance,shield,blizzard,avatar', M.bar.slice());
  for (const id of ['lance', 'shield', 'blizzard', 'avatar']) { const want = 1; if (M.spellRank(id) !== want) INFO['frostRank_' + id] = M.spellRank(id); }
  for (const r of [1, 4]) {
    if (r === 4) for (const id of ['lance', 'shield', 'blizzard', 'avatar']) rankTo(id, 4);
    chk('frost spells at rank ' + r, ['lance', 'shield', 'blizzard', 'avatar'].every((id) => M.spellRank(id) === r), ['lance', 'shield', 'blizzard', 'avatar'].map((id) => M.spellRank(id)));
    // lance in flight
    spot();
    let T = tgt('boar', 14);
    const hl = T.hp;
    castCheck(0, 'lance', r);
    const L1 = (M._lances || []).find((q) => q.active);
    const lInfo = { vis: !!L1 && L1.grp.visible, scale: L1 && r2(L1.grp.scale.x), want: r2(0.85 + 0.25 * fx(r)), trail: L1 && r2(L1.trail.scale.x), head: L1 && r2(L1.head.scale.x) };
    (FXLOG.lance = FXLOG.lance || {})[r] = lInfo;
    chk('lance ' + r + ': projectile visible in flight, scale 0.85+0.25·fx, trail 0.5·fx', lInfo.vis && near(lInfo.scale, lInfo.want, 0.01) && near(lInfo.trail, 0.5 * fx(r), 0.01), lInfo);
    await fshot('lance-r' + r);
    advK(0.6);
    chk('lance ' + r + ': hit → chill + slow', T.hp < hl && T.chillT > 3 && T.slowT > 3, { hp: [r2(hl), r2(T.hp)], chill: r2(T.chillT), slow: r2(T.slowT) });
    // Supraleiter: bolt onto the chilled boar (bolt via the bar slot 2, setup)
    {
      beef(CR.spawn('boar', T.pos.x + 2.2, T.pos.z, { level: 1 }));
      M.setBar(2, 'bolt');
      aim3(T.pos.x, T.pos.y + (T.hgt || T.def.height || 1) * 0.55, T.pos.z);
      const se = EVM.superconduct || 0;
      castCheck(2, 'bolt', M.spellRank('bolt'));
      step(1);
      const SF = M._superFx;
      const sInfo = { ev: (EVM.superconduct || 0) - se, vis: !!SF && SF.mesh.visible, chill: r2(T.chillT || 0) };
      if (r === 1) {
        chk('Supraleiter (lance → bolt): event, burst sphere visible, chill consumed', sInfo.ev === 1 && sInfo.vis && !(T.chillT > 0), sInfo);
        await fshot('superconduct');
      }
      M.setBar(2, 'blizzard');
      advK(0.6);
    }
    // shield
    spot();
    castCheck(1, 'shield', r);
    advK(0.45);
    const bb = M._bubble;
    const shInfo = { vis: !!bb && bb.mesh.visible, fx: bb && r2(bb.fx), scale: bb && r2(bb.mesh.scale.x), op: bb && r2(bb.mat.uniforms.opacity.value), absorb: r2(M.effects.shield.absorb), want: r2(M.spellValue('shield', 'absorb', r)) };
    (FXLOG.shield = FXLOG.shield || {})[r] = shInfo;
    chk('shield ' + r + ': bubble visible, absorb = spellValue (' + shInfo.want + ')', shInfo.vis && near(shInfo.absorb, shInfo.want, 0.5) && shInfo.op > 0.2, shInfo);
    await fshot('shield-r' + r);
    // blizzard on 2 boars
    spot();
    T = tgt('boar', 13);
    beef(CR.spawn('boar', T.pos.x + 2.5, T.pos.z + 1.5, { level: 1 }));
    T = tgt('boar', 13);
    const sh0 = M._shards ? M._shards.alive : 0;
    castCheck(2, 'blizzard', r);
    advK(1.2);
    const Zb = (M._zones || []).find((z) => z.active && z.kind === 'blizzard');
    const bzInfo = { zoneR: Zb && r2(Zb.r), want: r2(M.spellValue('blizzard', 'radius', r)), disc: Zb && r2(Zb.disc.scale.x), vis: !!Zb && Zb.holder.visible, shards: M._shards ? M._shards.alive : null, sh0, hp: T && r2(T.hp), chill: T && r2(T.chillT || 0) };
    (FXLOG.blizzard = FXLOG.blizzard || {})[r] = bzInfo;
    chk('blizzard ' + r + ': zone radius = spellValue, disc visible, shard rain, target chilled', !!Zb && near(Zb.r, bzInfo.want, 0.01) && bzInfo.vis && bzInfo.shards > 20 && T.chillT > 0, bzInfo);
    P.camPitch = Math.max(0.05, P.camPitch - 0.1); step(1);
    await fshot('blizzard-r' + r);
    advK(6);
    // avatar
    spot();
    P.camPitch = 0.2; step(1);
    castCheck(3, 'avatar', r);
    advK(0.5);
    const ice = M._ice;
    const avInfo = { left: r2(M.effects.avatar.left), want: r2(M.spellValue('avatar', 'dur', r)), iceActive: !!ice && (ice.active === true || ice.active === undefined), armor: r2(M.armorMod(0.4)) };
    (FXLOG.avatar = FXLOG.avatar || {})[r] = avInfo;
    chk('avatar ' + r + ': effect running (dur = spellValue), ice look active', avInfo.left > 0 && near(M.effects.avatar.total, avInfo.want, 0.01) && avInfo.iceActive, avInfo);
    await fshot('avatar-r' + r);
    // end the avatar + shield the way the player would wait them out (frozen effects tick in update)
    advK(M.effects.avatar.left + 0.5);
    chk('avatar ' + r + ': ended, ice look off', M.effects.avatar.left <= 0 && !(ice && ice.active === true), { left: M.effects.avatar.left, active: ice && ice.active });
    advK(Math.max(0, M.effects.shield.left) + 0.6);
  }
  const lz = FXLOG.blizzard, ln = FXLOG.lance;
  chk('rank IV vs I: blizzard shard rain × ≥ 1.4 (count × RANK_FX)', !!lz && lz[1] && lz[4] && lz[4].shards / Math.max(1, lz[1].shards) >= 1.4, lz);
  chk('rank IV vs I: blizzard radius 8 → 10 (+ talents)', !!lz && lz[1] && lz[4] && near(lz[4].zoneR - lz[1].zoneR, 2, 0.01), lz);
  chk('rank IV vs I: lance bigger (scale 1.1 → 1.29, trail 0.5 → 0.875)', !!ln && ln[1] && ln[4] && ln[4].scale > ln[1].scale && ln[4].trail > ln[1].trail, ln);
  chk('final: lance head sprite 0.75 + 0.75·fx (r1 1.5 → r4 2.06), readable from behind', !!ln && ln[1] && ln[4] && near(ln[1].head, 1.5, 0.01) && near(ln[4].head, 0.75 + 0.75 * fx(4), 0.01), ln);
  const sh = FXLOG.shield;
  INFO.shieldScaleRatio = sh && sh[1] && sh[4] ? r2(sh[4].scale / sh[1].scale) : null;
});

await sec('spirit-spells', async () => {
  const rr = M.respec({ free: true });
  chk('respec (setup) for the spirit tree', !!rr && rr.ok, rr);
  const L = G.debug.learn(['sp_heal', 'sp_bloom:5', 'sp_soul:3', 'sp_wellspring:3', 'sp_bark:3', 'sp_bond:3', 'sp_leech:3', 'sp_thorns', 'sp_renew:3', 'sp_grove:5', 'sp_wolves', 'sp_ravens']);
  chk('spirit path learned', !!L && L.ok && M.knows('ravens'), L);
  chk('bar = heal, thorns, wolves, ravens', M.bar.join() === 'heal,thorns,wolves,ravens', M.bar.slice());
  for (const r of [1, 4]) {
    if (r === 4) for (const id of ['heal', 'thorns', 'wolves', 'ravens']) rankTo(id, 4);
    chk('spirit spells at rank ' + r, ['heal', 'thorns', 'wolves', 'ravens'].every((id) => M.spellRank(id) === r), ['heal', 'thorns', 'wolves', 'ravens'].map((id) => M.spellRank(id)));
    spot();
    P.camPitch = 0.22; step(1);
    // heal (from 40 HP)
    prep('heal'); P.hp = 40;
    const h0 = P.hp, want = M.spellValue('heal', 'heal', r);
    { const c0 = EVM.spellCast || 0; castKey(0); chk('heal ' + r + ': key Z casts it', (EVM.spellCast || 0) - c0 === 1 && EVM.last && EVM.last.rank === r, EVM.last); }
    const healed = P.hp - h0;
    advK(0.3);
    const hf = M._healFx;
    (FXLOG.heal = FXLOG.heal || {})[r] = { healed: r2(healed), want: r2(Math.min(want, P.attr.maxHp - h0)), col: !!hf && hf.grp.visible, fx: hf && r2(hf.fx) };
    chk('heal ' + r + ': +' + r2(want) + ' HP (capped at max), column visible', near(healed, Math.min(want, P.attr.maxHp - h0), 0.6) && !!hf && hf.grp.visible, FXLOG.heal[r]);
    await fshot('heal-r' + r);
    advK(1.2);
    // thorns
    castCheck(1, 'thorns', r);
    advK(0.45);
    const th = M._thorns;
    (FXLOG.thorns = FXLOG.thorns || {})[r] = { vis: !!th && th.grp.visible, fx: th && r2(th.fx), left: r2(M.effects.thorns.left), reflect: r2(M.effects.thorns.reflect || 0) };
    chk('thorns ' + r + ': aura visible, reflect = spellValue', FXLOG.thorns[r].vis && near(M.effects.thorns.reflect, M.spellValue('thorns', 'reflect', r), 0.001), FXLOG.thorns[r]);
    await fshot('thorns-r' + r);
    // wolves
    castCheck(2, 'wolves', r);
    advK(1.0);
    const sw = typeof CR.spiritWolves === 'function' ? CR.spiritWolves() : [];
    (FXLOG.wolves = FXLOG.wolves || {})[r] = { n: sw.length, maxHp: sw.map((c) => r2(c.maxHp)), vis: sw.map((c) => !!(c.model && c.model.group && c.model.group.visible)), power: r2(M.spiritPower(r)) };
    chk('wolves ' + r + ': 2 transient spirit wolves visible', sw.length === 2 && sw.every((c) => c.transient && c.model && c.model.group && c.model.group.visible), FXLOG.wolves[r]);
    P.camYaw += Math.PI * 0.85; P.camPitch = 0.25; step(3);
    await fshot('wolves-r' + r);
    P.camYaw -= Math.PI * 0.85; step(2);
    // ravens with a boar to strike
    const T = tgt('boar', 8);
    const hb = T.hp;
    castCheck(3, 'ravens', r);
    advK(2.5);
    const rv = (M._ravens || []).filter((q) => q.grp.visible).length;
    (FXLOG.ravens = FXLOG.ravens || {})[r] = { visible: rv, want: M.spellValue('ravens', 'count', r), n: M.effects.ravens.n, hp: [r2(hb), r2(T.hp)] };
    chk('ravens ' + r + ': ' + M.spellValue('ravens', 'count', r) + ' ravens visible, boar struck', rv === M.spellValue('ravens', 'count', r) && (T.hp < hb || T.alive === false), FXLOG.ravens[r]);
    P.camPitch = 0.05; step(1);
    await fshot('ravens-r' + r);
    // HUD effect badges while thorns + ravens (+ wolves) run
    await frames(2);
    const badges = qa('#hud-buffs .buff-badge').filter((e) => vis(e)).map((e) => e.textContent.replace(/\s+/g, ' ').trim().slice(0, 40));
    INFO['badges_r' + r] = badges;
    chk('HUD effect badges for Dornen-Aura, Rabenschwarm, Geisterwölfe', ['Dornen-Aura', 'Rabenschwarm', 'Geisterwölfe'].every((n) => badges.some((b) => b.indexOf(n) >= 0)), badges);
    {
      const bf = rect('#hud-buffs'), hs = rect('#hud-spells'), bars = rect('#hud-bars');
      INFO['badgeRects_r' + r] = { bf, hs, bars };
      chk('effect badges inside the window, not over the spell bar / bars', inView(bf) && !overlap(bf, hs) && !overlap(bf, bars), INFO['badgeRects_r' + r]);
    }
    if (r === 4) await fshot('hud-effect-badges');
    // final fix: all 8 badges at once (3 tavern buffs + shield + avatar + thorns + ravens + wolves) wrap inside the left column
    if (r === 4) {
      for (const b of ['berserker', 'skald', 'mana']) G.craft.applyBuff(b, 120);
      const ef = M.effects;
      ef.shield.left = ef.shield.total = 20; ef.shield.absorb = ef.shield.max = 100;
      ef.avatar.left = ef.avatar.total = 15; ef.avatar.rank = 1;
      step(3); await frames(2); await sleep(450);           // (the fresh badges fade in over 0.3 s)
      const nB = qa('#hud-buffs .buff-badge').filter((e) => vis(e)).length;
      const bf = rect('#hud-buffs'), feed = rect('#hud-feed'), hs = rect('#hud-spells'), qs = rect('#hud-quests');
      INFO.badges8 = { nB, bf, feed, hs, qs: vis('#hud-quests') ? qs : null, vw: VW };
      chk('final: 8 badges visible, the badge block wraps inside the window and stays left of the notification feed / clear of the spell bar', nB === 8 && inView(bf) && !!feed && bf.r <= feed.l + 0.5 && !overlap(bf, hs), INFO.badges8);
      await fshot('hud-8-badges');
      ef.shield.left = 0; ef.shield.absorb = 0; ef.avatar.left = 0;
      M._setIce(false);
      step(2);
    }
    advK(40);
    chk('ravens / wolves / thorns ' + r + ' ended, ravens hidden', M.effects.ravens.left <= 0 && (M._ravens || []).every((q) => !q.grp.visible) && (CR.spiritWolves ? CR.spiritWolves().length === 0 : true) && M.effects.thorns.left <= 0,
      { rl: M.effects.ravens.left, vis: (M._ravens || []).filter((q) => q.grp.visible).length, w: CR.spiritWolves && CR.spiritWolves().length });
  }
  const wv = FXLOG.wolves, rv = FXLOG.ravens;
  chk('rank IV vs I: ravens 5 → 8', !!rv && rv[1] && rv[4] && rv[1].visible === 5 && rv[4].visible === 8, rv);
  chk('rank IV vs I: spirit wolves stronger (maxHp × spiritPower ratio)', !!wv && wv[1] && wv[4] && wv[1].maxHp.length === 2 && wv[4].maxHp.length === 2 &&
    near(wv[4].maxHp[0] / wv[1].maxHp[0], wv[4].power / wv[1].power, 0.03), wv);
});
INFO.fx = FXLOG;

// ── 6. light count after casting everything, FX idle again ─────────────────────────────────────────────────────────
await sec('after', async () => {
  advK(3);
  chk('scene light count unchanged after every spell (' + L0 + ')', lights() === L0, [L0, lights()]);
  const root = G.scene.getObjectByName('magic');
  let visN = 0; const visList = [];
  if (root) for (const ch of root.children) if (ch.visible) { visN++; visList.push(ch.name || ch.type); }
  chk('all FX pools idle (nothing visible under the magic root)', !!root && visN === 0, visList.slice(0, 10));
  let tinted = 0; P.model.group.traverse((o) => { if (o.material && o.material.userData && o.material.userData.mdlIce) tinted++; });
  chk('no player mesh keeps the ice tint', tinted === 0, tinted);
});

// ── 7. old v4 save (no magic, no player.mana, no world.treasureDay) through pause → „Spielstand aus Datei laden“ ────────
await sec('v4-save', async () => {
  // state before: talents spent, low mana, a staff equipped
  const L = G.debug.learn(['th_bolt', 'th_wrath:5']);
  P.mana = 7; step(1);
  const txt = G.save.exportText();
  const d = JSON.parse(txt); const data = d.data || d;
  delete data.magic; if (data.player) delete data.player.mana; if (data.world) delete data.world.treasureDay;
  const lvl = data.craft && data.craft.level;
  INFO.v4 = { keys: Object.keys(data), lvl, hadMagic: /"magic"/.test(JSON.stringify(d)), spentBefore: M.pointsSpent(), learn: L && L.ok };
  chk('v4 save built: no magic, no player.mana', INFO.v4.hadMagic === false && !!data.player && !('mana' in data.player), INFO.v4);
  const fileInput = q1('#save-file');
  key('Escape'); step(2); await frames(1);
  chk('Escape opens the pause menu', !!UI.pauseOpen && S.paused, { pause: UI.pauseOpen });
  domClick('#pause-saves'); step(2);
  let picks = 0;
  fileInput.click = () => { picks++; };
  try { domClick('#pause-import'); } finally { delete fileInput.click; }
  const dt = new DataTransfer(); dt.items.add(new File([JSON.stringify(d)], 'valkrym-v4.json', { type: 'application/json' }));
  fileInput.files = dt.files;
  const l0 = EVM.loaded || 0, n0 = NOTES.length;
  fileInput.dispatchEvent(new Event('change', { bubbles: true }));
  const t0 = performance.now();
  while ((EVM.loaded || 0) === l0 && performance.now() - t0 < 4000) { await sleep(40); step(1); }
  step(3); await frames(2);
  const mx = P.maxMana();
  INFO.v4load = { picks, loaded: (EVM.loaded || 0) - l0, mana: r2(P.mana), max: mx, spent: M.pointsSpent(), avail: M.pointsAvailable(), level: G.craft.level, staff: M.staff, bar: M.bar.slice(),
    pause: UI.pauseOpen, notes: notesSince(n0), mp: q1('.bar-mp .bar-txt') && q1('.bar-mp .bar-txt').textContent, spells: vis('#hud-spells') };
  chk('v4 file via #pause-import loads (loaded event, pause closed)', picks === 1 && INFO.v4load.loaded >= 1 && !UI.pauseOpen && !S.paused, INFO.v4load);
  chk('v4 save: full mana (' + mx + ' / ' + mx + ')', near(P.mana, mx, 0.01) && INFO.v4load.mp === Math.round(mx) + ' / ' + Math.round(mx), INFO.v4load);
  chk('v4 save: 0 talents, ' + (lvl - 1) + ' points available, no staff, empty bar, spell bar hidden', M.pointsSpent() === 0 && M.pointsAvailable() === lvl - 1 && M.staff === null && M.bar.every((b) => b === null) && !INFO.v4load.spells, INFO.v4load);
  chk('v4 save: no reset warning („zurückgesetzt“), no error notify', !INFO.v4load.notes.some((t) => /zurückgesetzt|beschädigt|ungültig/.test(t)), INFO.v4load.notes);
  // tab badge = available points
  key('Tab'); step(3);
  const badge = q1('#ui-tabs .tab[data-tab="magic"] .badge');
  INFO.v4badge = badge && { txt: badge.textContent, hidden: badge.classList.contains('ui-hidden') };
  chk('Runenmagie tab badge shows ' + (lvl - 1) + ' points', !!badge && !badge.classList.contains('ui-hidden') && badge.textContent.trim() === String(lvl - 1), INFO.v4badge);
  key('Escape'); step(2);
  await fshot('v4-save-loaded-hud');
});

chk('scene light count unchanged (end)', lights() === L0, [L0, lights()]);
chk('no console errors / warnings', errs.length === 0, errs.slice(0, 8));
// the report travels through a pipe that only carries ~8 KB: keep INFO to a compact summary
{
  const F = FXLOG, g = (o, k) => (o ? [o[1] && o[1][k], o[4] && o[4][k]].join('→') : '-');
  const fxs = ['bolt w ' + g(F.bolt, 'width') + ' strands ' + g(F.bolt, 'strands'), 'chain hit ' + g(F.chain, 'hit'), 'nova r ' + g(F.nova, 'r'),
    'storm cloud ' + g(F.storm, 'cloud'), 'lance ' + g(F.lance, 'scale'), 'shield sc ' + g(F.shield, 'scale'), 'blizzard r ' + g(F.blizzard, 'zoneR') + ' shards ' + g(F.blizzard, 'shards'),
    'heal ' + g(F.heal, 'healed'), 'ravens ' + g(F.ravens, 'visible'), 'wolves pow ' + g(F.wolves, 'power')].join('; ');
  const keep = { viewport: INFO.viewport, drawCalls: INFO.drawCalls, v5Calls: INFO.v5Calls, fx: fxs, shieldScaleRatio: INFO.shieldScaleRatio, shots: SHOTS_TAKEN.length,
    shotFails: Object.keys(SHOT_T).length ? SHOT_T : undefined, hpLow: HPLOG.length, section: INFO.sectionNow };
  for (const k of Object.keys(INFO)) delete INFO[k];
  Object.assign(INFO, keep);
}
return done();
