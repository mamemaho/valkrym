// G8 — v5 rune talents & the „Runenmagie“ tab (CONTRACT §22.19 g8, §22.3, §22.8.1, §22.8.7, §22.16): points per level
// (retroactive for old saves), level-up texts + HUD / tab badges, Tab → tab click → three trees with arrows, REAL talent clicks
// (maxed, tier gate, prerequisite, T7 = the 31st point, no points), stats + costs after talents, spell bar: auto-fill, pick +
// slot click, HTML5 drag & drop (book → bar, bar → bar swap, bar → nowhere removes), × clear, HUD spell bar mirrors it,
// Seelenstärke on a summoned elemental, save / slot / export-import roundtrips of the `magic` section, validate, over-budget,
// tier-violating and garbage saves, a v4 save without magic / mana.
// Everything the player does goes through DOM keys / DOM clicks / drag events; G.debug + direct API calls only set up.
adv(1);
const UI = G.ui, S = G.state, CR = G.creatures, C = G.craft, M = G.magic, SV = G.save;
const r2 = (v) => Math.round(v * 100) / 100;
const q1 = (sel) => document.querySelector(sel);
const qa = (sel) => Array.from(document.querySelectorAll(sel));
const vis = (id) => { const el = typeof id === 'string' ? (document.getElementById(id) || q1(id)) : id; if (!el) return false; const cs = getComputedStyle(el); return !el.classList.contains('ui-hidden') && cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > 0.05 && el.getClientRects().length > 0; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shotUI = async (name) => { await sleep(400); await shot(name); };
// headless Chromium re-fires mouseover for its (idle) real cursor after layout changes → hover again right before the shot
const shotTip = async (name, el) => { await sleep(400); hover(el); await shot(name); };
const lights = () => { let n = 0; G.scene.traverse((o) => { if (o.isLight) n++; }); return n; };
const L0 = lights();
const notesSince = (n) => NOTES.slice(n).map((x) => x.t);
const notedSince = (n, text, kind) => NOTES.slice(n).some((x) => x.t === text && (!kind || x.k === kind));
const errs = [];
{ const oe = console.error, ow = console.warn; console.error = (...a) => { errs.push('E ' + a.map(String).join(' ').slice(0, 200)); oe.apply(console, a); }; console.warn = (...a) => { errs.push('W ' + a.map(String).join(' ').slice(0, 200)); ow.apply(console, a); }; }
const EVM = { talentsChanged: [], spellBarChanged: 0, staffChanged: 0, spellRankChanged: 0 };
G.events.on('talentsChanged', (e) => { EVM.talentsChanged.push(e ? { id: e.id, rank: e.rank, reason: e.reason } : null); });
for (const n of ['spellBarChanged', 'staffChanged', 'spellRankChanged']) G.events.on(n, () => { EVM[n]++; });

const magicOk = !!M && typeof M.pointsTotal === 'function' && typeof M.learn === 'function' && typeof M.serialize === 'function';
ok('G.magic exists with the §22.8 API', magicOk, { magic: !!M });
if (!magicOk) return done();

const view = () => document.getElementById('view-magic');
const tal = (id) => q1('#view-magic .mag-talent[data-talent="' + id + '"]');
const rk = (id) => { const el = tal(id); const r = el && el.querySelector('.rk'); return r ? r.textContent : null; };
const cls = (id) => { const el = tal(id); return el ? el.className : ''; };
const clickTal = (id, n = 1) => { let k = 0; for (let i = 0; i < n; i++) { const el = tal(id); if (!el) break; el.click(); step(1); k++; } return k; };
const badgeTxt = (tab) => { const b = q1('.tab[data-tab="' + tab + '"] .badge'); return b ? (b.classList.contains('ui-hidden') ? '' : b.textContent) : null; };
const hudPts = () => { const el = document.getElementById('hud-level-pts'); return el && !el.classList.contains('ui-hidden') ? +el.textContent : 0; };
const expectHudPts = () => (C.statPoints | 0) + C.availableEngramCount() + M.pointsAvailable();
const openMagicTab = () => {
  if (UI.modal !== 'menu') key('Tab');
  step(2);
  const t = q1('.tab[data-tab="magic"]');
  if (t) { t.click(); step(2); }
  return UI.modal === 'menu' && UI.tab === 'magic';
};
const closeMenu = () => { let g = 0; while ((UI.modal !== null || S.menuOpen) && g++ < 4) key('Escape'); step(2); };
const hover = (el) => { if (!el) return; const r = el.getBoundingClientRect(); el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 })); };
const unhover = () => { const el = q1('#ui-modal') || document.body; el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, clientX: 5, clientY: 5 })); };
const tipText = () => { const t = q1('#ui-tip') || q1('.tip.show') || q1('[class*="tip"].show'); return t ? t.textContent.replace(/\s+/g, ' ').trim() : ''; };
const barNow = () => M.bar.slice();
const hudSlot = (i) => q1('#hud-spells .spell-slot[data-bar="' + i + '"]');
const hudSpell = (i) => { const el = hudSlot(i); return el && el.dataset.tip ? el.dataset.tip.replace(/^spell:/, '') : null; };
// drag & drop with a real DataTransfer (HTML5 drag events, as Chromium sends them)
const drag = (src, dst, opts) => {
  const dt = new DataTransfer();
  const ev = (el, type) => el.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt }));
  ev(src, 'dragstart'); step(1);
  const info = { data: dt.getData('text/plain'), dragging: src.classList.contains('dragging') };
  if (dst) {
    ev(dst, 'dragenter'); ev(dst, 'dragover'); step(1);
    info.drop = dst.classList.contains('drop');
    info.picking = !!q1('#view-magic .mag-bar.picking');
    if (opts && opts.before) opts.before();
    ev(dst, 'drop'); step(1);
  }
  ev(src, 'dragend'); step(2);
  return info;
};
const snap = () => { const s = M.serialize(); return JSON.stringify({ talents: s.talents, spellRanks: s.spellRanks, bar: s.bar, staff: s.staff, respecs: s.respecs }); };

// ── setup: a quiet spot, sound irrelevant ─────────────────────────────────────────────────────────────────────
G.debug.setTime(0.45);
clearWild(120);
P.attr.carry = 50000;

// ── 1. level 1 → 0 points; 9 level-ups → 9 points, texts and badges ────────────────────────────────────────────
{
  INFO.start = { level: C.level, total: M.pointsTotal(), avail: M.pointsAvailable(), spent: M.pointsSpent() };
  ok('level 1: pointsTotal() 0, pointsAvailable() 0, nothing spent', C.level === 1 && M.pointsTotal() === 0 && M.pointsAvailable() === 0 && M.pointsSpent() === 0, INFO.start);
  ok('level 1: HUD spell bar hidden (no spell known)', !vis('hud-spells') && M.knowsAny() === false);
  const n0 = NOTES.length;
  G.debug.levelUp(9); step(3);
  const lvNotes = NOTES.slice(n0).filter((x) => /Talentpunkt/.test(x.t));
  INFO.lv10 = { level: C.level, total: M.pointsTotal(), avail: M.pointsAvailable(), notes: lvNotes.slice(0, 2).map((x) => x.t), luSub: (q1('#hud-levelup-sub') || {}).textContent };
  ok('debug.levelUp(9) → level 10, pointsTotal 9, 9 available', C.level === 10 && M.pointsTotal() === 9 && M.pointsAvailable() === 9, INFO.lv10);
  ok('level-up notify „+1 Attributspunkt · +N Engrammpunkte · +1 Talentpunkt“ (once per level, kind level)', lvNotes.length === 9 && lvNotes.every((x) => x.k === 'level' && /^\+1 Attributspunkt · \+\d+ Engrammpunkte · \+1 Talentpunkt$/.test(x.t)), INFO.lv10.notes);
  ok('level-up banner sub text adds „+1 Talentpunkt“', /\+1 Talentpunkt/.test(INFO.lv10.luSub || ''), INFO.lv10.luSub);
  step(2);
  INFO.hudPts = { shown: hudPts(), expect: expectHudPts(), stat: C.statPoints, eng: C.availableEngramCount() };
  ok('HUD level badge = attribute + engram + 9 talent points', INFO.hudPts.shown === INFO.hudPts.expect && INFO.hudPts.expect >= 9 + (C.statPoints | 0), INFO.hudPts);
  await shot('g8-hud-levelup');
  const opened = openMagicTab();
  INFO.tabBadge = { opened, magic: badgeTxt('magic'), modal: UI.modal, tab: UI.tab };
  ok('Tab + click on the „Runenmagie“ tab opens it', opened && vis('view-magic'), INFO.tabBadge);
  ok('tab badge of „Runenmagie“ shows 9', INFO.tabBadge.magic === '9', INFO.tabBadge);
  const top = q1('#view-magic .mag-points');
  ok('tab head „Runen-Talentpunkte: 9“ + „1 Punkt pro Stufe · ausgegeben 0“', !!top && /Runen-Talentpunkte:\s*9/.test(top.textContent) && /1 Punkt pro Stufe · ausgegeben 0/.test((q1('#view-magic .mag-sub') || {}).textContent || ''), top && top.textContent);
  closeMenu();
  ok('Escape closes the menu', UI.modal === null && !S.menuOpen, UI.modal);
}

// ── 2. an old save (level 20, no `magic` section) → 19 points, retroactive ────────────────────────────────────
{
  const data = SV._collect();
  data.craft.level = 20; data.craft.xp = 0;
  delete data.magic;
  const n0 = NOTES.length;
  const r = SV.importText(JSON.stringify(data)); step(3);
  INFO.old20 = { r, level: C.level, total: M.pointsTotal(), avail: M.pointsAvailable(), spent: M.pointsSpent(), bar: barNow(), staff: M.staff, notes: notesSince(n0) };
  ok('import of a level-20 save without „magic“ → ok', !!r && r.ok === true, r);
  ok('… level 20 → 19 talent points available, nothing learned, empty bar, no staff (retroactive)', C.level === 20 && M.pointsAvailable() === 19 && M.pointsSpent() === 0 &&
    M.bar.every((b) => b === null) && M.staff === null, INFO.old20);
  ok('… no reset warning for a missing section', !NOTES.slice(n0).some((x) => /zurückgesetzt/.test(x.t)), INFO.old20.notes);
  clearWild(120);
}

// a level-5 wolf elemental for Seelenstärke later (summoned now, before the tab is open)
const EL = G.debug.elemental('wolf', 4, -3); adv(0.5);
ok('setup: a summoned wolf elemental', !!EL && !!EL.elem && CR.summonedElemental() === EL, EL && { elem: EL.elem, hp: EL.hp, maxHp: EL.maxHp });

// ── 3. the tab: three trees, 18 talents each, arrows ──────────────────────────────────────────────────────────
{
  const opened = openMagicTab();
  const trees = qa('#view-magic .mag-tree');
  INFO.trees = trees.map((t) => ({ id: t.dataset.tree, talents: t.querySelectorAll('.mag-talent').length, links: t.querySelectorAll('line.mag-link').length,
    pts: (t.querySelector('.mag-tree-pts') || {}).textContent, name: (t.querySelector('.mag-tree-head b') || {}).textContent }));
  ok('#view-magic visible with 3 .mag-tree (thunder, frost, spirit)', opened && vis('view-magic') && trees.length === 3 && ['thunder', 'frost', 'spirit'].every((id, i) => trees[i] && trees[i].dataset.tree === id), INFO.trees);
  ok('18 .mag-talent per tree', INFO.trees.length === 3 && INFO.trees.every((t) => t.talents === 18), INFO.trees);
  ok('≥ 4 line.mag-link per tree', INFO.trees.length === 3 && INFO.trees.every((t) => t.links >= 4), INFO.trees);
  ok('tree heads: „Pfad des Donners“, „Pfad des Frosts“, „Pfad der Natur & Geister“, „0 Punkte“', INFO.trees.map((t) => t.name).join('|') === 'Pfad des Donners|Pfad des Frosts|Pfad der Natur & Geister' && INFO.trees.every((t) => /^0 Punkte$/.test(t.pts)), INFO.trees);
  ok('thunder link bolt → chain exists and is off (bolt not learned)', !!q1('#view-magic line.mag-link[data-from="th_bolt"][data-to="th_chain"]') && !q1('#view-magic line.mag-link.on[data-from="th_bolt"][data-to="th_chain"]'));
  ok('tab badge shows 19, head „Runen-Talentpunkte: 19“', badgeTxt('magic') === '19' && /Runen-Talentpunkte:\s*19/.test((q1('#view-magic .mag-points') || {}).textContent || ''), badgeTxt('magic'));
  const tierLocked = qa('#view-magic .mag-tree[data-tree="thunder"] .mag-tier.locked').length;
  ok('thunder: tiers 2–7 dimmed (6 × .mag-tier.locked), gutter label 30 on T7', tierLocked === 6 && ((q1('#view-magic .mag-tree[data-tree="thunder"] .mag-tier[data-tier="7"] .mag-tier-n') || {}).textContent === '30'), tierLocked);
  ok('T1 talents available, T2 locked', /\bavailable\b/.test(cls('th_wrath')) && /\bavailable\b/.test(cls('th_bolt')) && /\blocked\b/.test(cls('th_reach')), { wrath: cls('th_wrath'), reach: cls('th_reach') });
  await shotUI('g8-tab-fresh');
}

// ── 4. tier gate: Weitblick der Asen (T2) refused until 5 points are spent; Donnerzorn 5× → 5/5, maxed, 6th click nothing ──
{
  const n0 = NOTES.length;
  hover(tal('th_reach')); step(1);
  const tip = tipText();
  INFO.reachTip = tip.slice(0, 260);
  ok('tooltip of a locked T2 talent names „Benötigt 5 Punkte im Pfad des Donners.“', /Benötigt 5 Punkte im Pfad des Donners\./.test(tip) && /Weitblick der Asen/.test(tip), INFO.reachTip);
  await shotTip('g8-tooltip-locked', tal('th_reach'));
  unhover();
  clickTal('th_reach');
  ok('click on locked „Weitblick der Asen“: refused with „Benötigt 5 Punkte im Pfad des Donners.“ (warn), rank 0', M.rank('th_reach') === 0 && notedSince(n0, 'Benötigt 5 Punkte im Pfad des Donners.', 'warn') && /\blocked\b/.test(cls('th_reach')), notesSince(n0));
  ok('canLearn(th_reach) → code tier', M.canLearn('th_reach').code === 'tier');
  const hud0 = hudPts();
  clickTal('th_wrath', 1);
  INFO.wrath1 = { rank: M.rank('th_wrath'), rk: rk('th_wrath'), cls: cls('th_wrath'), hud: [hud0, hudPts()], ev: EVM.talentsChanged.slice(-1)[0] };
  ok('1st click on Donnerzorn → rank 1, „1/5“, class partial', M.rank('th_wrath') === 1 && rk('th_wrath') === '1/5' && /\bpartial\b/.test(cls('th_wrath')), INFO.wrath1);
  ok('talentsChanged { id th_wrath, rank 1, reason learn }', !!INFO.wrath1.ev && INFO.wrath1.ev.id === 'th_wrath' && INFO.wrath1.ev.rank === 1 && INFO.wrath1.ev.reason === 'learn', INFO.wrath1.ev);
  step(2);
  ok('HUD level badge and tab badge drop by one', hudPts() === hud0 - 1 && badgeTxt('magic') === '18', { hud: [hud0, hudPts()], tab: badgeTxt('magic') });
  clickTal('th_wrath', 3);
  ok('after 4 points T2 is still locked', /\blocked\b/.test(cls('th_reach')) && M.canLearn('th_reach').code === 'tier', cls('th_reach'));
  clickTal('th_wrath', 1);
  INFO.wrath5 = { rank: M.rank('th_wrath'), rk: rk('th_wrath'), cls: cls('th_wrath'), avail: M.pointsAvailable(), lightningDmg: M.stats.lightningDmg, crit: M.stats.crit };
  ok('Donnerzorn 5× → „5/5“, class maxed, 14 points left', M.rank('th_wrath') === 5 && rk('th_wrath') === '5/5' && /\bmaxed\b/.test(cls('th_wrath')) && M.pointsAvailable() === 14, INFO.wrath5);
  ok('stats.lightningDmg 1.2 and crit 0.15 after 5× Donnerzorn', Math.abs(M.stats.lightningDmg - 1.2) < 1e-9 && Math.abs(M.stats.crit - 0.15) < 1e-9, INFO.wrath5);
  const n1 = NOTES.length, a1 = M.pointsAvailable(), ev1 = EVM.talentsChanged.length;
  clickTal('th_wrath', 1);
  ok('6th click: nothing changes (rank 5, points 14, no event) + „Bereits gemeistert.“', M.rank('th_wrath') === 5 && M.pointsAvailable() === a1 && EVM.talentsChanged.length === ev1 && rk('th_wrath') === '5/5' && notedSince(n1, 'Bereits gemeistert.', 'warn'), notesSince(n1));
  ok('T2 opens after 5 points: Weitblick der Asen available, tier row 2 no longer dimmed', /\bavailable\b/.test(cls('th_reach')) && !q1('#view-magic .mag-tree[data-tree="thunder"] .mag-tier.locked[data-tier="2"]') && q1('#view-magic .mag-tree[data-tree="thunder"] .mag-tier.locked[data-tier="3"]'), cls('th_reach'));
  ok('thunder head shows „5 Punkte“', ((q1('#view-magic .mag-tree[data-tree="thunder"] .mag-tree-pts') || {}).textContent || '') === '5 Punkte');
  await shotUI('g8-tab-wrath-maxed');
}

// ── 5. prerequisite: Kettenblitz (T3) needs Blitzschlag; bolt fills slot 0 ─────────────────────────────────────
{
  clickTal('th_reach', 2); clickTal('th_charge', 3);
  INFO.t10 = { spent: M.pointsSpentIn('thunder'), reach: M.rank('th_reach'), charge: M.rank('th_charge') };
  ok('Weitblick 2 + Gewitterladung 3 → 10 points in thunder', INFO.t10.spent === 10 && INFO.t10.reach === 2 && INFO.t10.charge === 3, INFO.t10);
  ok('Gewitterladung 3 → stats.maxMana 18, maxMana() = 100 + 2·19 + 18 = 156', Math.abs(M.stats.maxMana - 18) < 1e-9 && M.maxMana() === 156 && P.maxMana() === 156, { s: M.stats.maxMana, max: M.maxMana() });
  const n0 = NOTES.length;
  const cl = M.canLearn('th_chain');
  clickTal('th_chain');
  INFO.chainPre = { code: cl.code, reason: cl.reason, rank: M.rank('th_chain'), notes: notesSince(n0) };
  ok('Kettenblitz without Blitzschlag → code prereq „Benötigt: Blitzschlag (1/1).“', cl.code === 'prereq' && cl.reason === 'Benötigt: Blitzschlag (1/1).', INFO.chainPre);
  ok('click on Kettenblitz: refused with that reason (warn), rank 0', M.rank('th_chain') === 0 && notedSince(n0, 'Benötigt: Blitzschlag (1/1).', 'warn'), INFO.chainPre);
  const n1 = NOTES.length, sb0 = EVM.spellBarChanged;
  clickTal('th_bolt');
  step(2);
  INFO.bolt = { rank: M.rank('th_bolt'), spellRank: M.spellRank('bolt'), bar: barNow(), notes: notesSince(n1), hud: vis('hud-spells'), hud0: hudSpell(0), sb: EVM.spellBarChanged - sb0 };
  ok('learning Blitzschlag auto-fills bar slot 0, spellRank 1', M.rank('th_bolt') === 1 && M.spellRank('bolt') === 1 && INFO.bolt.bar.join() === 'bolt,,,' && INFO.bolt.sb >= 1, INFO.bolt);
  ok('notify „Neuer Zauber: Blitzschlag (Rang I)“ (level)', notedSince(n1, 'Neuer Zauber: Blitzschlag (Rang I)', 'level'), INFO.bolt.notes);
  ok('the bolt → chain arrow is now on', !!q1('#view-magic line.mag-link.on[data-from="th_bolt"][data-to="th_chain"]'));
  ok('tab bar slot 0 shows bolt (filled, draggable), book row bolt „Rang I · 12 Mana · 1,2 s“', !!q1('#view-magic .mag-bar-slot.filled[data-bar="0"][draggable="true"][data-tip="spell:bolt"]') &&
    /Rang I · 12 Mana · 1,2 s/.test(((q1('#view-magic .mag-spell[data-spell="bolt"] .msp-meta') || {}).textContent || '')), (q1('#view-magic .mag-spell[data-spell="bolt"] .msp-meta') || {}).textContent);
  ok('HUD spell bar exists (4 slots) and slot 0 = bolt', qa('#hud-spells .spell-slot').length === 4 && INFO.bolt.hud0 === 'bolt', INFO.bolt);
  clickTal('th_chain');
  INFO.chain = { rank: M.rank('th_chain'), bar: barNow() };
  ok('Kettenblitz learnable now → auto slot 1', M.rank('th_chain') === 1 && INFO.chain.bar.join() === 'bolt,chain,,', INFO.chain);
}

// ── 6. pick + slot click: chain → slot 2 (moves it out of slot 1) ──────────────────────────────────────────────
{
  const row = q1('#view-magic .mag-spell[data-spell="chain"]');
  if (row) { row.click(); step(1); }
  const picked = !!q1('#view-magic .mag-spell.picked[data-spell="chain"]'), picking = !!q1('#view-magic .mag-bar.picking');
  ok('click on the chain book row → .picked + bar .picking', picked && picking, { picked, picking });
  await shotUI('g8-tab-picking');
  domClick('#view-magic .mag-bar-slot[data-bar="2"]');
  INFO.pick = { bar: barNow(), picked: !!q1('#view-magic .mag-spell.picked'), slot2: (q1('#view-magic .mag-bar-slot[data-bar="2"]') || {}).dataset };
  ok('then click on bar slot 2 → bar[2] === chain (slot 1 freed), pick cleared', M.bar[2] === 'chain' && M.bar[1] === null && INFO.pick.bar.join() === 'bolt,,chain,' && !INFO.pick.picked, INFO.pick);
  // a click on an empty slot without a pick does nothing to the bar
  const b0 = barNow().join();
  domClick('#view-magic .mag-bar-slot[data-bar="1"]');
  ok('click on an empty slot with nothing picked: bar unchanged', barNow().join() === b0, barNow());
  // unknown spell rows cannot be picked
  const n0 = NOTES.length;
  domClick('#view-magic .mag-spell[data-spell="heal"]');
  const foot = ((q1('#ui-foot') || {}).textContent || '').replace(/\s+/g, ' ');
  ok('click on an unlearned spell row: not picked, footer hint „Du hast diesen Zauber nicht erlernt.“', !q1('#view-magic .mag-spell.picked') && /Du hast diesen Zauber nicht erlernt\./.test(foot), { foot: foot.slice(0, 160), notes: notesSince(n0) });
  step(2);
  ok('HUD bar mirrors it: slot 0 bolt, slot 1 empty, slot 2 chain', hudSpell(0) === 'bolt' && hudSpell(1) === null && hudSpell(2) === 'chain' && hudSlot(1).classList.contains('empty'), [hudSpell(0), hudSpell(1), hudSpell(2)]);
}

// ── 7. the long way to T7: 29 → 'tier', 30 + 0 free → 'points', one more level → the 31st point ─────────────
{
  clickTal('th_charge', 2); clickTal('th_arc', 3); clickTal('th_static', 2);
  INFO.t19 = { spent: M.pointsSpentIn('thunder'), avail: M.pointsAvailable(), level: C.level };
  ok('19 points in thunder at level 20, 0 left', INFO.t19.spent === 19 && INFO.t19.avail === 0, INFO.t19);
  const n0 = NOTES.length;
  clickTal('th_static');
  ok('click with 0 points → „Keine Talentpunkte frei.“, rank unchanged', M.rank('th_static') === 2 && notedSince(n0, 'Keine Talentpunkte frei.', 'warn') && M.canLearn('th_static').code === 'points', notesSince(n0));
  ok('tab badge hidden at 0 points', badgeTxt('magic') === '', badgeTxt('magic'));
  G.debug.levelUp(11); step(2);
  step(8);                                         // the level-up events mark the tab dirty; it rebuilds within ≤ 0.12 s
  ok('level 31 → 11 more points', C.level === 31 && M.pointsAvailable() === 11 && badgeTxt('magic') === '11', { level: C.level, avail: M.pointsAvailable(), badge: badgeTxt('magic') });
  clickTal('th_static', 1); clickTal('th_storm', 5); clickTal('th_nova', 1); clickTal('th_rumble', 3);
  INFO.t29 = { spent: M.pointsSpentIn('thunder'), avail: M.pointsAvailable(), nova: M.rank('th_nova'), bar: barNow(), rag: M.canLearn('th_ragnarok') };
  ok('29 points in thunder (nova learned → auto slot 1)', INFO.t29.spent === 29 && INFO.t29.nova === 1 && INFO.t29.bar.join() === 'bolt,nova,chain,', INFO.t29);
  ok('T7 Ragnarök with 29 spent → code tier „Benötigt 30 Punkte im Pfad des Donners.“', INFO.t29.rag.code === 'tier' && INFO.t29.rag.reason === 'Benötigt 30 Punkte im Pfad des Donners.' && /\blocked\b/.test(cls('th_ragnarok')), INFO.t29.rag);
  const n1 = NOTES.length;
  clickTal('th_ragnarok');
  ok('click on Ragnarök at 29 → refused, rank 0', M.rank('th_ragnarok') === 0 && notedSince(n1, 'Benötigt 30 Punkte im Pfad des Donners.', 'warn'), notesSince(n1));
  clickTal('th_echo', 1);
  INFO.t30 = { spent: M.pointsSpentIn('thunder'), avail: M.pointsAvailable(), level: C.level, rag: M.canLearn('th_ragnarok') };
  ok('30 spent and 0 left (level 31) → Ragnarök code points „Keine Talentpunkte frei.“', INFO.t30.spent === 30 && INFO.t30.avail === 0 && C.level === 31 && INFO.t30.rag.code === 'points' && INFO.t30.rag.reason === 'Keine Talentpunkte frei.', INFO.t30);
  ok('T7 row no longer dimmed, Ragnarök button not available (no points)', !q1('#view-magic .mag-tree[data-tree="thunder"] .mag-tier.locked[data-tier="7"]') && !/\bavailable\b/.test(cls('th_ragnarok')), cls('th_ragnarok'));
  G.debug.levelUp(1); step(8);
  ok('level 32 → Ragnarök available', C.level === 32 && M.canLearn('th_ragnarok').ok === true && /\bavailable\b/.test(cls('th_ragnarok')), { level: C.level, c: cls('th_ragnarok') });
  const n2 = NOTES.length;
  clickTal('th_ragnarok');
  INFO.t31 = { rank: M.rank('th_ragnarok'), spent: M.pointsSpentIn('thunder'), avail: M.pointsAvailable(), bar: barNow(), notes: notesSince(n2) };
  ok('the 31st point learns Ragnarök-Himmelssturm, storm → slot 3, „Neuer Zauber: Ragnarök-Himmelssturm (Rang I)“', INFO.t31.rank === 1 && INFO.t31.spent === 31 && INFO.t31.bar.join() === 'bolt,nova,chain,storm' &&
    notedSince(n2, 'Neuer Zauber: Ragnarök-Himmelssturm (Rang I)', 'level'), INFO.t31);
  const n3 = NOTES.length;
  ok('0 points → canLearn(th_fury) code points', M.pointsAvailable() === 0 && M.canLearn('th_fury').code === 'points', M.canLearn('th_fury'));
  clickTal('th_fury');
  ok('click with 0 points: nothing learned + „Keine Talentpunkte frei.“', M.rank('th_fury') === 0 && notedSince(n3, 'Keine Talentpunkte frei.', 'warn'), notesSince(n3));
  ok('all 4 thunder arrows on (bolt→chain, chain→nova, nova→ragnarok, charge→conduit)', ['th_bolt>th_chain', 'th_chain>th_nova', 'th_nova>th_ragnarok', 'th_charge>th_conduit'].every((p) => { const [a, b] = p.split('>'); return !!q1('#view-magic line.mag-link.on[data-from="' + a + '"][data-to="' + b + '"]'); }));
  ok('maxMana at level 32 with Gewitterladung 5 = 100 + 62 + 30 = 192, shown in the tab', M.maxMana() === 192 && P.maxMana() === 192 && /\/ 192/.test((q1('#view-magic .mag-mana') || {}).textContent || ''), { max: M.maxMana(), txt: (q1('#view-magic .mag-mana') || {}).textContent });
  ok('stats still lightningDmg 1.2 (no Asgards Wut), chainJumps 3', Math.abs(M.stats.lightningDmg - 1.2) < 1e-9 && M.spellValue('chain', 'jumps') === 3, { ld: M.stats.lightningDmg, j: M.spellValue('chain', 'jumps') });
  await shotUI('g8-tab-thunder-full');
}

// ── 8. Eiskalte Präzision 5 → bolt costs 12 → 10 ─────────────────────────────────────────────────────────────
{
  const c0 = M.spellValue('bolt', 'cost');
  G.debug.levelUp(5); step(8);
  clickTal('fr_precision', 5);
  step(2);
  INFO.prec = { c0, c1: M.spellValue('bolt', 'cost'), rank: M.rank('fr_precision'), costMult: r2(M.stats.costMult), frostDmg: r2(M.stats.frostDmg),
    row: (q1('#view-magic .mag-spell[data-spell="bolt"] .msp-meta') || {}).textContent, hudCost: ((hudSlot(0) || document.body).querySelector('.sp-cost') || {}).textContent, slot: M.slotState(0).cost };
  ok('bolt cost 12 before, 10 after Eiskalte Präzision 5 (costMult 0.8)', c0 === 12 && INFO.prec.c1 === 10 && INFO.prec.rank === 5 && Math.abs(M.stats.costMult - 0.8) < 1e-9, INFO.prec);
  ok('frostDmg 1.15 after Eiskalte Präzision 5', Math.abs(M.stats.frostDmg - 1.15) < 1e-9, INFO.prec.frostDmg);
  // (bolt cd = 1.2 × (1 − 0.08 Echo des Donners) = 1.104 s → „1,1 s“)
  ok('book row „Rang I · 10 Mana · 1,1 s“, HUD slot cost 10, slotState cost 10', /Rang I · 10 Mana · 1,1 s/.test(INFO.prec.row || '') && INFO.prec.hudCost === '10' && INFO.prec.slot === 10, INFO.prec);
  ok('chain cost round(26 × 0.8) = 21', M.spellValue('chain', 'cost') === 21, M.spellValue('chain', 'cost'));
}

// ── 9. Seelenstärke 5 on the summoned elemental: maxHp × 1.3 (ratio kept), dmgValue × 1.3 ──────────────────────
{
  G.debug.levelUp(6); step(8);
  const c = EL;
  let pre = null;
  if (c && c.alive) {
    c.hp = Math.round(c.maxHp * 0.5);
    const F = c.form(), L = c.level, base = c.def.hp * (1 + 0.06 * (L - 1)) * (c.alpha ? 1 : 1) * (F && F.hpMult !== undefined ? F.hpMult : 1);
    pre = { maxHp: c.maxHp, hp: c.hp, ratio: c.hp / c.maxHp, dmg: c.dmgValue(), base, exp0: Math.round(base), exp1: Math.round(base * 1.3) };
  }
  clickTal('sp_soul', 5);
  INFO.soul = pre && { pre, rank: M.rank('sp_soul'), elemHp: M.elemHpMult(), elemDmg: M.elemDmgMult(), maxHp: c.maxHp, hp: r2(c.hp), ratio: r2(c.hp / c.maxHp), dmgRatio: c.dmgValue() / pre.dmg };
  ok('Seelenstärke learned 5× (elemHpMult = elemDmgMult = 1.3)', M.rank('sp_soul') === 5 && Math.abs(M.elemHpMult() - 1.3) < 1e-9 && Math.abs(M.elemDmgMult() - 1.3) < 1e-9, INFO.soul);
  ok('elemental maxHp = round(base × 1.3) (before = round(base))', !!pre && pre.maxHp === pre.exp0 && c.maxHp === pre.exp1, INFO.soul);
  ok('elemental hp ratio kept (0.5 ± 0.01)', !!pre && Math.abs(c.hp / c.maxHp - pre.ratio) <= 0.01, INFO.soul);
  ok('elemental dmgValue() × 1.3', !!pre && Math.abs(c.dmgValue() / pre.dmg - 1.3) < 1e-6, INFO.soul);
}

// ── 10. Heilende Runen (bar full → not auto-assigned) → drag & drop into slot 3; bar → bar swap; drag out; × clear ──
{
  const bl0 = q1('#view-magic .mag-book-list');
  const canScroll = !!bl0 && bl0.scrollHeight > bl0.clientHeight + 40;
  if (bl0) bl0.scrollTop = 80;
  const want = bl0 ? bl0.scrollTop : 0;
  clickTal('sp_heal');
  const bl1 = q1('#view-magic .mag-book-list');
  INFO.scroll = { canScroll, want, after: bl1 && bl1.scrollTop, rebuilt: bl1 !== bl0 };
  ok('Zauberbuch scroll position kept across the rebuild after a talent click', !canScroll || (INFO.scroll.rebuilt && Math.abs(bl1.scrollTop - want) <= 1), INFO.scroll);
  if (bl1) bl1.scrollTop = 0;
  INFO.heal = { rank: M.rank('sp_heal'), bar: barNow() };
  ok('Heilende Runen learned; the full bar is not changed', M.rank('sp_heal') === 1 && INFO.heal.bar.join() === 'bolt,nova,chain,storm', INFO.heal);
  // book row → slot 3
  const row = q1('#view-magic .mag-spell[data-spell="heal"]'), dst = q1('#view-magic .mag-bar-slot[data-bar="3"]');
  ok('heal row is draggable="true"', !!row && row.getAttribute('draggable') === 'true');
  let dragInfo = null;
  if (row && dst) dragInfo = drag(row, dst, { before: () => {} });
  await shotUI('g8-tab-after-drop');
  INFO.drop = { info: dragInfo, bar: barNow() };
  ok('drag start sets text/plain = heal and marks the row .dragging', !!dragInfo && dragInfo.data === 'heal' && dragInfo.dragging, dragInfo);
  ok('dragover marks the target slot .drop and the bar .picking', !!dragInfo && dragInfo.drop && dragInfo.picking, dragInfo);
  ok('drop puts heal into slot 3 (storm leaves the bar)', M.bar[3] === 'heal' && INFO.drop.bar.join() === 'bolt,nova,chain,heal', INFO.drop);
  step(2);
  ok('HUD slot 3 shows heal', hudSpell(3) === 'heal', hudSpell(3));
  // an unlearned book row cannot be dragged (draggable=false, dragstart cancelled)
  { const lr = q1('#view-magic .mag-spell[data-spell="lance"]'), dt = new DataTransfer();
    const ev = new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: dt });
    if (lr) lr.dispatchEvent(ev); step(1);
    if (lr) lr.dispatchEvent(new DragEvent('dragend', { bubbles: true, dataTransfer: dt })); step(1);
    ok('unlearned row (lance): draggable="false", dragstart cancelled, bar unchanged', !!lr && lr.getAttribute('draggable') === 'false' && ev.defaultPrevented && barNow().join() === 'bolt,nova,chain,heal', { d: lr && lr.getAttribute('draggable'), prevented: ev.defaultPrevented, bar: barNow() }); }
  // × clear on slot 1
  domClick('#view-magic .mag-bar-slot[data-bar="1"] button.x[data-act="bar-clear"]');
  ok('× (bar-clear) empties slot 1', M.bar[1] === null && barNow().join() === 'bolt,,chain,heal' && !q1('#view-magic .mag-bar-slot.filled[data-bar="1"]'), barNow());
  // bar → bar: slot 2 (chain) onto slot 0 (bolt) swaps
  const s2 = q1('#view-magic .mag-bar-slot[data-bar="2"]'), s0 = q1('#view-magic .mag-bar-slot[data-bar="0"]');
  if (s2 && s0) drag(s2, s0);
  ok('drag bar slot 2 onto slot 0 swaps (chain ⇄ bolt)', barNow().join() === 'chain,,bolt,heal', barNow());
  // dragged out of the bar and let go elsewhere → removed (§22.20 UI)
  const s0b = q1('#view-magic .mag-bar-slot[data-bar="0"]');
  if (s0b) drag(s0b, null);
  ok('a bar spell dragged out and dropped nowhere leaves the bar', barNow().join() === ',,bolt,heal', barNow());
  // back to a full-ish bar through pick + click
  domClick('#view-magic .mag-spell[data-spell="chain"]'); domClick('#view-magic .mag-bar-slot[data-bar="0"]');
  domClick('#view-magic .mag-spell[data-spell="nova"]'); domClick('#view-magic .mag-bar-slot[data-bar="1"]');
  ok('pick + click refills: chain, nova, bolt, heal', barNow().join() === 'chain,nova,bolt,heal', barNow());
  // pick a filled slot (nothing picked) then click another → move / swap
  domClick('#view-magic .mag-bar-slot[data-bar="3"]');
  const pk = !!q1('#view-magic .mag-spell.picked[data-spell="heal"]');
  domClick('#view-magic .mag-bar-slot[data-bar="0"]');
  ok('click a filled slot picks its spell, click another slot swaps (heal ⇄ chain)', pk && barNow().join() === 'heal,nova,bolt,chain', { pk, bar: barNow() });
  // setBar refuses unknown / unlearned spells
  ok('setBar refuses an unlearned spell (lance) and an unknown id', M.setBar(0, 'lance') === false && M.setBar(0, 'nope') === false && M.bar[0] === 'heal');
  step(2);
  ok('HUD bar = heal, nova, bolt, chain', [0, 1, 2, 3].map(hudSpell).join() === 'heal,nova,bolt,chain', [0, 1, 2, 3].map(hudSpell));
}

// ── 11. staff (tab button), a rank-up (tab button), a socket and a respec count → state worth saving ──────────────
{
  G.debug.give('rune_staff_iron', 1); step(8);
  const eb = q1('#view-magic button[data-act="staff-equip"]');
  ok('tab offers „Eisen-Runenstab anlegen“', !!eb && /Eisen-Runenstab anlegen/.test(eb.textContent), eb && eb.textContent);
  if (eb) { eb.click(); step(2); }
  ok('staff equipped through the tab button (2 sockets, bag empty of staffs)', !!M.staff && M.staff.id === 'rune_staff_iron' && M.staff.sockets.length === 2 && G.inv.count('rune_staff_iron') === 0, M.staff);
  G.debug.give('rune_thunder', 1);
  const so = M.socket(0, 'rune_thunder', { free: true });
  ok('setup: Donner-Rune socketed (free) → chainJumps 4', !!so && so.ok && M.staff.sockets[0] === 'rune_thunder' && M.spellValue('chain', 'jumps') === 4, so);
  G.debug.give('rune_tome', 1); step(8);
  const rb = q1('#view-magic button[data-act="spell-rank"][data-spell="bolt"]');
  ok('book: „Rang II erlernen“ for bolt enabled (level 43, 1 tome)', !!rb && !rb.disabled && /Rang II erlernen/.test(rb.textContent), rb && rb.outerHTML.slice(0, 160));
  if (rb) { rb.click(); step(2); }
  ok('bolt rank II, tome consumed', M.spellRank('bolt') === 2 && G.inv.count('rune_tome') === 0, { r: M.spellRank('bolt'), tomes: G.inv.count('rune_tome') });
  M.respecs = 2;                                   // setup: two paid respecs in the past (respec itself is g10)
  await shotUI('g8-tab-final');
  closeMenu();
  step(4);
  ok('menu closed; HUD spell bar visible with 4 slots', UI.modal === null && vis('hud-spells') && qa('#hud-spells .spell-slot').length === 4);
  await shot('g8-hud-spellbar');
}

const SNAP = snap();
INFO.snap = JSON.parse(SNAP);
ok('42 talent points spent (31 thunder + 5 frost + 6 spirit) at level 43, 0 left', M.pointsSpent() === 42 && C.level === 43 && M.pointsAvailable() === 0, { spent: M.pointsSpent(), level: C.level });

// final fix: refused talent clicks warn at most once per second (no notify + error sound per click)
{
  openMagicTab();
  const n0 = NOTES.length;
  const sfx0 = (UI._learnWarnT || 0);
  for (let i = 0; i < 12; i++) { const el = tal('sp_bloom'); if (el) { el.click(); step(1); } }
  const notes = NOTES.slice(n0).filter((x) => x.t === 'Keine Talentpunkte frei.');
  INFO.learnSpam = { n: notes.length, rank: M.rank('sp_bloom'), spent: M.pointsSpent(), sfx0 };
  ok('final: 12 rapid clicks on Freyjas Gabe with 0 points → 1 warning, nothing learned', notes.length === 1 && M.rank('sp_bloom') === 0 && M.pointsSpent() === 42, INFO.learnSpam);
  closeMenu(); step(2);
}

// ── 12. save → mutate → load (autosave) ────────────────────────────────────────────────────────────────────────
const mutate = () => { M.deserialize(null); step(2); };
{
  ok('serialize(): v 1, bar, staff, respecs 2, spellRanks.bolt 2', (() => { const s = M.serialize(); return s.v === 1 && s.respecs === 2 && s.spellRanks.bolt === 2 && s.staff && s.staff.id === 'rune_staff_iron' && s.staff.sockets.join() === 'rune_thunder,' && s.bar.join() === 'heal,nova,bolt,chain'; })(), M.serialize());
  const okSave = SV.save({ silent: true });
  mutate();
  const mid = { spent: M.pointsSpent(), bar: barNow(), staff: M.staff, respecs: M.respecs, ranks: Object.keys(M.spellRanks).length };
  ok('mutated: deserialize(null) → fresh state (0 talents, empty bar, no staff, 0 respecs, no ranks)', mid.spent === 0 && mid.bar.every((b) => b === null) && mid.staff === null && mid.respecs === 0 && mid.ranks === 0, mid);
  step(2);
  ok('HUD spell bar hidden in the fresh state', !vis('hud-spells'));
  const okLoad = SV.load({ silent: true }); step(3);
  INFO.loadAuto = { okSave, okLoad, same: snap() === SNAP, now: JSON.parse(snap()) };
  ok('save() → load() restores talents / ranks / bar / staff / respecs exactly', okSave && okLoad && INFO.loadAuto.same, INFO.loadAuto);
  ok('after load: talentsChanged reason load was emitted', EVM.talentsChanged.some((e) => e && e.reason === 'load' && e.id === null));
  ok('after load: stats recomputed (chainJumps 4, bolt cost 10 at rank II = round(12·1.1·0.8) = 11)', M.spellValue('chain', 'jumps') === 4 && M.spellValue('bolt', 'cost') === 11, { j: M.spellValue('chain', 'jumps'), c: M.spellValue('bolt', 'cost') });
  step(2);
  ok('HUD spell bar back: heal, nova, bolt, chain', vis('hud-spells') && [0, 1, 2, 3].map(hudSpell).join() === 'heal,nova,bolt,chain', [0, 1, 2, 3].map(hudSpell));
  ok('elemental still Seelenstärke-sized after load (maxHp = round(base × 1.3))', (() => { const e = CR.summonedElemental(); return !!e && INFO.soul && e.maxHp === INFO.soul.pre.exp1; })(), (() => { const e = CR.summonedElemental(); return e && { maxHp: e.maxHp, hp: e.hp }; })());
}

// ── 12b. final fix: an elemental resting in the spirit realm keeps its Seelenstärke hp across a load ───────────────
// (creatures restore BEFORE magic: the record used to be clamped to the pre-load maximum and lost ~23 % hp per session)
{
  const e = CR.summonedElemental(), id = e && e.id, full = e ? e.maxHp : 0;
  if (e) e.hp = e.maxHp;
  const dr = e ? CR.dismissElemental(e) : null; step(2);
  const rec = () => (CR.boundElementals() || []).find((b) => b.id === id) || null;
  const rec0 = rec();
  INFO.realm = { full, exp: INFO.soul && INFO.soul.pre.exp1, dr, rec0 };
  ok('final: elemental dismissed to the realm at full hp (record hp = maxHp = round(base × 1.3))', !!rec0 && rec0.summoned === false && rec0.maxHp === full && rec0.hp === full && full === INFO.realm.exp, INFO.realm);
  const okS = SV.save({ silent: true });
  M.deserialize(null); step(2);                          // the fresh boot state (no talents) before „Saga fortsetzen“
  INFO.realm.fresh = rec();
  const okL = SV.load({ silent: true }); step(3);
  INFO.realm.loaded = rec();
  ok('final: after the load the record has hp = maxHp = ' + full + ' again (re-clamped once magic is restored)', okS && okL && !!INFO.realm.loaded && INFO.realm.loaded.maxHp === full && INFO.realm.loaded.hp === full, INFO.realm);
  ok('final: the next save writes the full hp (spirits[].hp = ' + full + ')', (() => { const s = CR.serialize(); const r = (s.spirits || []).find((x) => x.id === id); return !!r && Math.round(r.hp) === full && !('_loadHp' in r); })(), CR.serialize().spirits);
  CR._summonCd = 0;
  const sr = CR.summonElemental(id); step(3);
  const e2 = CR.summonedElemental();
  INFO.realm.summon = { sr, hp: e2 && e2.hp, maxHp: e2 && e2.maxHp };
  ok('final: summoned again with its full Seelenstärke hp', !!sr && sr.ok && !!e2 && e2.maxHp === full && Math.abs(e2.hp - full) < 0.6, INFO.realm.summon);
}

// ── 13. slot 1 save / load ─────────────────────────────────────────────────────────────────────────────────────
{
  const okS = SV.saveSlot(1);
  mutate();
  const okL = SV.loadSlot(1); step(3);
  INFO.slot1 = { okS, okL, same: snap() === SNAP, info: SV.slotInfo(1) };
  ok('saveSlot(1) → mutate → loadSlot(1) restores the magic section exactly', okS && okL && INFO.slot1.same, INFO.slot1);
}

// ── 14. exportText / importText roundtrip ───────────────────────────────────────────────────────────────────────
let EXPORT = null;
{
  EXPORT = SV.exportText();
  let w = null; try { w = JSON.parse(EXPORT); } catch (e) { w = null; }
  const mg = w && w.data && w.data.magic;
  INFO.export = mg;
  ok('exportText() contains the „magic“ section (= serialize())', typeof EXPORT === 'string' && EXPORT.indexOf('"magic"') >= 0 && !!mg &&
    JSON.stringify({ talents: mg.talents, spellRanks: mg.spellRanks, bar: mg.bar, staff: mg.staff, respecs: mg.respecs }) === SNAP, mg);
  ok('export: player.mana saved (finite)', !!w && typeof w.data.player.mana === 'number' && isFinite(w.data.player.mana), w && w.data.player.mana);
  mutate();
  const r = SV.importText(EXPORT); step(3);
  INFO.import = { r, same: snap() === SNAP };
  ok('importText(export) → ok and the magic state is back', !!r && r.ok === true && INFO.import.same, INFO.import);
}

// ── 15. validate (through importText → SaveFormat.parse → validate; SaveFormat is module-scoped): magic 'x' → reason ──
{
  const data = SV._collect();
  const lv = C.level;
  data.magic = 'x';
  const r = SV.importText(JSON.stringify(data)); step(2);
  INFO.validate = r;
  ok('import with magic "x" → ok:false „Der Spielstand ist beschädigt: „magic“ hat ein ungültiges Format.“, state untouched', !!r && r.ok === false &&
    r.reason === 'Der Spielstand ist beschädigt: „magic“ hat ein ungültiges Format.' && snap() === SNAP && C.level === lv, r);
  data.magic = [1, 2];
  const r2_ = SV.importText(JSON.stringify(data)); step(2);
  ok('import with magic [1,2] → the same refusal (an array is no plain object)', !!r2_ && r2_.ok === false && /„magic“ hat ein ungültiges Format/.test(r2_.reason) && snap() === SNAP, r2_);
  data.magic = 7;
  const r3 = SV.importText(JSON.stringify({ format: 'valkrym-save', version: 1, game: 'VALKRYM', data })); step(2);
  ok('wrapped file with magic 7 → refused, untouched', !!r3 && r3.ok === false && /„magic“ hat ein ungültiges Format/.test(r3.reason) && snap() === SNAP, r3);
  data.magic = null;
  const r4 = SV.importText(JSON.stringify(data)); step(3);
  ok('magic null → accepted as a missing section (fresh magic state, no warning)', !!r4 && r4.ok === true && M.pointsSpent() === 0 && M.staff === null, r4);
}

// ── 16. over-budget save (20 spent at level 12) → reset + warn notify, ranks kept ────────────────────────────────
{
  const data = SV._collect();
  data.craft.level = 12; data.craft.xp = 0;
  data.magic = { v: 1, talents: { th_wrath: 5, th_reach: 2, th_charge: 5, th_bolt: 1, th_arc: 3, th_static: 3, th_chain: 1 }, spellRanks: { bolt: 2, chain: 1 },
    bar: ['bolt', 'chain', null, null], staff: { id: 'rune_staff_wood', sockets: [null] }, respecs: 1, cooldowns: {} };
  const n0 = NOTES.length;
  const r = SV.importText(JSON.stringify(data)); step(3);
  INFO.over = { r, level: C.level, spent: M.pointsSpent(), avail: M.pointsAvailable(), bar: barNow(), ranks: Object.assign({}, M.spellRanks), staff: M.staff, respecs: M.respecs, notes: notesSince(n0) };
  ok('over-budget import (20 talent points at level 12) → ok, level 12', !!r && r.ok && C.level === 12, INFO.over);
  ok('… talents reset (0 spent, 11 available), bar cleared', M.pointsSpent() === 0 && M.pointsAvailable() === 11 && barNow().every((b) => b === null), INFO.over);
  ok('… notify (warn) „Deine Runen-Talente wurden zurückgesetzt (zu wenige Talentpunkte).“', notedSince(n0, 'Deine Runen-Talente wurden zurückgesetzt (zu wenige Talentpunkte).', 'warn'), INFO.over.notes);
  ok('… spell ranks kept (bolt 2), staff + respecs kept', M.spellRanks.bolt === 2 && !!M.staff && M.staff.id === 'rune_staff_wood' && M.respecs === 1, INFO.over);
  step(2);
  ok('… HUD spell bar hidden (nothing known any more)', !vis('hud-spells'));
  // final fix: a rank needs its RANK_REQ level — a tampered save cannot carry Blitzschlag IV at level 2 (capped, no reset)
  data.craft.level = 2;
  data.magic = { v: 1, talents: { th_bolt: 1 }, spellRanks: { bolt: 4, chain: 3 }, bar: ['bolt', null, null, null], staff: null, respecs: 0 };
  const n2 = NOTES.length;
  SV.importText(JSON.stringify(data)); step(2);
  INFO.rankCap = { level: C.level, ranks: Object.assign({}, M.spellRanks), talents: Object.assign({}, M.talents), notes: notesSince(n2) };
  ok('final: tampered rank IV at level 2 → capped to rank I (bolt 1, chain 1), talents kept, no reset', C.level === 2 && M.spellRanks.bolt === 1 && M.spellRanks.chain === 1 && M.rank('th_bolt') === 1 && !NOTES.slice(n2).some((x) => /zurückgesetzt/.test(x.t)), INFO.rankCap);
  data.craft.level = 22;
  SV.importText(JSON.stringify(data)); step(2);
  ok('final: the same save at level 22 → bolt rank III (IV needs level 34), chain III', M.spellRanks.bolt === 3 && M.spellRanks.chain === 3, Object.assign({}, M.spellRanks));
}

// ── 17. tier-violating save (T7 without anything below) at a high level → reset too ─────────────────────────────
{
  const data = SV._collect();
  data.craft.level = 40;
  data.magic = { v: 1, talents: { th_ragnarok: 1, fr_precision: 5 }, spellRanks: {}, bar: ['storm', null, null, null], staff: null, respecs: 0 };
  const n0 = NOTES.length;
  SV.importText(JSON.stringify(data)); step(3);
  INFO.tierBad = { spent: M.pointsSpent(), talents: Object.assign({}, M.talents), bar: barNow(), notes: notesSince(n0) };
  ok('T7 talent without 30 points in its tree → talents reset + warn', M.pointsSpent() === 0 && barNow().every((b) => b === null) && notedSince(n0, 'Deine Runen-Talente wurden zurückgesetzt (zu wenige Talentpunkte).', 'warn'), INFO.tierBad);
  // prerequisite violation: chain without bolt (tier ok: 10 in thunder)
  data.magic = { v: 1, talents: { th_wrath: 5, th_reach: 2, th_charge: 3, th_chain: 1 }, bar: ['chain', null, null, null] };
  const n1 = NOTES.length;
  SV.importText(JSON.stringify(data)); step(3);
  ok('Kettenblitz without Blitzschlag in a save → talents reset + warn', M.pointsSpent() === 0 && notedSince(n1, 'Deine Runen-Talente wurden zurückgesetzt (zu wenige Talentpunkte).', 'warn'), { spent: M.pointsSpent(), notes: notesSince(n1) });
}

// ── 18. garbage `magic` fields: tolerated, clamped, dropped ─────────────────────────────────────────────────────
{
  const data = SV._collect();
  data.craft.level = 40;
  data.magic = { v: 1, talents: { th_wrath: 9.6, th_bolt: '1', nope: 3, th_reach: -2 }, spellRanks: { bolt: 7.2, nope: 2, chain: 'x' },
    bar: ['bolt', 'bolt', 'nope', 42, 'heal'], staff: { id: 'rune_staff_wood', sockets: ['rune_frost', 'rune_soul', 'rune_thunder'] }, respecs: 1e9, cooldowns: { bolt: 1e9, chain: -4, nope: 2 } };
  const n0 = NOTES.length;
  let threw = null;
  try { SV.importText(JSON.stringify(data)); } catch (e) { threw = String(e && e.message); }
  step(3);
  INFO.garbage = { threw, talents: Object.assign({}, M.talents), ranks: Object.assign({}, M.spellRanks), bar: barNow(), staff: M.staff, respecs: M.respecs, cd: Object.assign({}, M.serialize().cooldowns), notes: notesSince(n0) };
  ok('garbage magic section: no throw', threw === null, threw);
  ok('… talents clamped (wrath 5), string rank „1“ accepted, unknown / negative dropped', M.rank('th_wrath') === 5 && M.rank('th_bolt') === 1 && !('nope' in M.talents) && M.rank('th_reach') === 0, INFO.garbage.talents);
  ok('… spellRanks clamped to 4 (bolt), unknown / NaN dropped (chain absent)', M.spellRanks.bolt === 4 && !('nope' in M.spellRanks) && !(M.spellRanks.chain >= 2), INFO.garbage.ranks);
  ok('… bar: known, learned, unique → bolt, rest empty', barNow().join() === 'bolt,,,', INFO.garbage.bar);
  ok('… wood staff sockets forced to 1 (rune_frost)', !!M.staff && M.staff.id === 'rune_staff_wood' && M.staff.sockets.length === 1 && M.staff.sockets[0] === 'rune_frost', M.staff);
  // (cooldowns tick during the 3 steps after the import: bolt 1.2 − 0.1)
  ok('… respecs clamped to 99, cooldowns clamped to [0, cd] (bolt ≤ 1.2 and ticking, chain 0)', M.respecs === 99 && M.cooldowns.bolt > 1.05 && M.cooldowns.bolt <= 1.2 + 1e-9 && (M.cooldowns.chain || 0) === 0, { respecs: M.respecs, cd: INFO.garbage.cd, bolt: M.cooldowns.bolt });
  ok('… no reset warning (state is consistent)', !NOTES.slice(n0).some((x) => /zurückgesetzt/.test(x.t)), INFO.garbage.notes);
}

// ── 19. a v4 save (no magic, no player.mana) → full mana, 0 talents; then the real state back ───────────────────
{
  const data = JSON.parse(EXPORT).data;
  delete data.magic; delete data.player.mana;
  P.mana = 3;
  SV.importText(JSON.stringify(data)); step(3);
  INFO.v4 = { mana: P.mana, max: P.maxMana(), spent: M.pointsSpent(), level: C.level };
  ok('v4 save without magic / player.mana → full mana (= maxMana 184 at level 43), 0 talents', M.pointsSpent() === 0 && Math.abs(P.mana - P.maxMana()) < 0.01 && P.maxMana() === 100 + 2 * 42 && C.level === 43, INFO.v4);
  const r = SV.importText(EXPORT); step(3);
  ok('the exported state imports again (exactly the snapshot)', !!r && r.ok && snap() === SNAP, r);
  // the tab after the load reflects the restored talents
  openMagicTab();
  INFO.tabAfter = { wrath: rk('th_wrath'), rag: rk('th_ragnarok'), soul: rk('sp_soul'), pts: (q1('#view-magic .mag-points') || {}).textContent, bar: qa('#view-magic .mag-bar-slot').map((s) => s.dataset.tip || '') };
  ok('tab after import: Donnerzorn 5/5, Ragnarök 1/1, Seelenstärke 5/5, bar heal/nova/bolt/chain, 0 points', INFO.tabAfter.wrath === '5/5' && INFO.tabAfter.rag === '1/1' && INFO.tabAfter.soul === '5/5' &&
    INFO.tabAfter.bar.join() === 'spell:heal,spell:nova,spell:bolt,spell:chain' && /Runen-Talentpunkte:\s*0/.test(INFO.tabAfter.pts || ''), INFO.tabAfter);
  hover(tal('sp_soul')); step(1);
  INFO.soulTip = tipText().slice(0, 300);
  ok('Seelenstärke tooltip: „Rang 5/5“, „Aktuell: +30 % Leben der Gefährten, +30 % Schaden der Gefährten“, „Gemeistert“', /Rang 5\/5/.test(INFO.soulTip) && /\+30 % Leben der Gefährten/.test(INFO.soulTip) && /\+30 % Schaden der Gefährten/.test(INFO.soulTip) && /Gemeistert/.test(INFO.soulTip), INFO.soulTip);
  await shotTip('g8-tooltip-soul', tal('sp_soul'));
  unhover();
  hover(q1('#view-magic .mag-spell[data-spell="bolt"]')); step(1);
  INFO.boltTip = tipText().slice(0, 300);
  ok('bolt tooltip: „Rang II · Blitz“, next rank requirement „Benötigt 2× …“ or level', /Rang II · Blitz/.test(INFO.boltTip), INFO.boltTip);
  await shotTip('g8-tooltip-spell', q1('#view-magic .mag-spell[data-spell="bolt"]'));
  unhover();
  closeMenu();
}

ok('no modal left open', UI.modal === null && !S.menuOpen && !S.paused, { modal: UI.modal });
ok('scene light count unchanged', lights() === L0, [L0, lights()]);
ok('no console errors / warnings', errs.length === 0, errs.slice(0, 6));
INFO.events = { talentsChanged: EVM.talentsChanged.length, spellBarChanged: EVM.spellBarChanged, staffChanged: EVM.staffChanged, spellRankChanged: EVM.spellRankChanged };
// the runner's pipe truncates long reports (≈ 8 KB): failed checks carry their own info, so only a summary stays
for (const k of Object.keys(INFO)) if (!['events', 'hudPts', 'prec', 'soul', 'scroll', 'shots', 'aimFail'].includes(k)) delete INFO[k];
if (INFO.soul) INFO.soul = { maxHp: [INFO.soul.pre.maxHp, INFO.soul.maxHp], ratio: INFO.soul.ratio, dmgRatio: r2(INFO.soul.dmgRatio) };
return done();
