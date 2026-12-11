// G12 — v6 equipment (CONTRACT §23.21 g12, §23.2, §23.3, §23.9, §23.15, §23.17): the 7-slot equip doll, per-piece stats,
// rarity colours, compare tooltips, 2/4-piece set bonuses (steel, bronze, rune), the Waffenschmied service (+1…+5 upgrades and
// gem sockets at Brokk Eisenhand), and instance data (up / gem) surviving unequip/equip, drag-move, sort, a chest round trip,
// save → load, slot 1 and JSON export / import.
// Real player paths: Tab + tab clicks, slot mousedown/mouseup clicks (plain = equip / unequip, two-pane = whole stack across),
// slot drag (mousedown → mousemove → mouseup), hover (mouseover) for tooltips, E at Brokk / at a placed chest, smith tab / pick /
// upgrade / socket / unsocket button clicks, LMB melee swings on a wild deer. G.debug only for setup (items, silver, teleports).
adv(1);
const W = G.world, UI = G.ui, S = G.state, CR = G.creatures, M = G.magic, C = G.craft, CB = G.combat, B = G.building;
const r3 = (v) => Math.round(v * 1000) / 1000, r4 = (v) => Math.round(v * 10000) / 10000;
const near = (a, b, e = 1e-6) => typeof a === 'number' && Math.abs(a - b) <= e;
const q1 = (sel) => document.querySelector(sel);
const qa = (sel) => Array.from(document.querySelectorAll(sel));
const vis = (el) => { el = typeof el === 'string' ? q1(el) : el; if (!el) return false; const cs = getComputedStyle(el); return !el.classList.contains('ui-hidden') && cs.display !== 'none' && cs.visibility !== 'hidden' && el.getClientRects().length > 0; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shotUI = async (name) => { step(2); await sleep(300); await shot(name); };
const lights = () => { let n = 0; G.scene.traverse((o) => { if (o.isLight) n++; }); return n; };
const L0 = lights();
const errs = [];
{ const oe = console.error, ow = console.warn; console.error = (...a) => { errs.push('E ' + a.map(String).join(' ').slice(0, 300)); oe.apply(console, a); }; console.warn = (...a) => { errs.push('W ' + a.map(String).join(' ').slice(0, 300)); ow.apply(console, a); }; }
const EV = { gearChanged: 0, equipChanged: 0, itemUpgraded: [], gemSocketed: [] };
G.events.on('gearChanged', () => { EV.gearChanged++; });
G.events.on('equipChanged', () => { EV.equipChanged++; });
G.events.on('itemUpgraded', (e) => { EV.itemUpgraded.push(e && e.up); });
G.events.on('gemSocketed', (e) => { EV.gemSocketed.push(e ? (e.gem || 'removed') : '?'); });
const SND = [];
{ const o = G.audio.play.bind(G.audio); G.audio.play = (n, op) => { SND.push(n); return o(n, op); }; }
const notesSince = (n) => NOTES.slice(n).map((x) => x.k + ':' + x.t);
const KEEP = { mount: false };
const closeAll = () => { for (let i = 0; i < 4 && (UI.modal !== null || S.menuOpen); i++) { key('Escape'); step(2); } if (P.mount) { CR.dismount(); step(2); } };
const sec = async (name, fn) => { INFO.sectionNow = name; try { await fn(); } catch (e) { ok('section ' + name + ' ran without exception', false, String(e && e.stack || e).slice(0, 700)); } closeAll(); };
const keep = () => { if (!P.dead) { P.hp = P.attr.maxHp; P.hunger = 100; P.thirst = 100; P.stamina = P.attr.maxStamina; } };
const rclick = (sel) => { const el = q1(sel); if (!el) return false; el.click(); step(6); return true; };
const slotEl = (inv, idx) => q1('#ui-modal .slot[data-inv="' + inv + '"][data-idx="' + idx + '"]');
const mouse = (el, type, o) => el.dispatchEvent(new MouseEvent(type, Object.assign({ bubbles: true, cancelable: true }, o)));
// a real slot click: mousedown on the slot (UI _onModalDown) + mouseup (window listener → _slotClick)
const slotClick = (el, opt) => { if (!el) return false; const r = el.getBoundingClientRect(); const o = Object.assign({ button: 0, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }, opt || {}); mouse(el, 'mousedown', o); mouse(el, 'mouseup', o); step(6); return true; };
const invClick = (idx, opt) => slotClick(slotEl('p', idx), opt);
// drag & drop between two slots: mousedown on the source, mousemove (> 6 px) over the target, mouseup there
const dragSlot = (from, to) => { if (!from || !to) return false; const a = from.getBoundingClientRect(), b = to.getBoundingClientRect(); mouse(from, 'mousedown', { button: 0, clientX: a.left + 6, clientY: a.top + 6 }); mouse(to, 'mousemove', { clientX: b.left + 9, clientY: b.top + 9 }); mouse(to, 'mousemove', { clientX: b.left + 10, clientY: b.top + 10 }); mouse(to, 'mouseup', { button: 0, clientX: b.left + 10, clientY: b.top + 10 }); step(6); return true; };
const hover = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); mouse(el, 'mouseover', { clientX: r.right - 4, clientY: r.top + 4 }); mouse(el, 'mousemove', { clientX: r.right - 4, clientY: r.top + 4 }); step(2); const t = q1('#ui-tip'); return t && t.classList.contains('show') ? t : null; };
const unhover = (el) => { if (el) mouse(el, 'mouseout', { relatedTarget: document.body }); step(1); };
const openInv = async () => { if (!S.menuOpen) { key('Tab'); step(3); } rclick('#ui-tabs [data-tab="inventory"]'); await frames(2); step(2); return UI.modal !== null && vis('#view-inventory'); };
const lastIdx = (id, pred) => { for (let i = G.inv.slots.length - 1; i >= 0; i--) { const s = G.inv.slots[i]; if (s && s.id === id && (!pred || pred(s))) return i; } return -1; };
const findSlot = (id, pred) => G.inv.slots.find((s) => s && s.id === id && (!pred || pred(s))) || null;
const slotSig = (s) => (s ? s.id + '+' + (s.up | 0) + ':' + (s.gem || '') : null);
const gearPick = () => P.gear && { armor: r4(P.gear.armor), block: r4(P.gear.block), staminaRegen: r4(P.gear.staminaRegen), melee: r4(P.gear.melee), dmg: r4(P.gear.dmg), mana: P.gear.mana, maxStamina: r4(P.gear.maxStamina), carry: P.gear.carry, spellDmg: r4(P.gear.spellDmg), manaRegen: r4(P.gear.manaRegen), on: (P.gear.bonuses || []).filter((b) => b.on).map((b) => b.set + b.need).join() };
const bonusesOn = () => (P.gear && P.gear.bonuses ? P.gear.bonuses.filter((b) => b.on).map((b) => b.set + ':' + b.need) : []);
// GEAR / ITEMS are module-scoped in the build (not reachable from a test): the few constants the checks need, per §23.2
const SLOTS = ['head', 'body', 'legs', 'feet', 'cloak', 'shield', 'talisman'];
const hasInst = (s) => !!s && ((s.up | 0) > 0 || !!s.gem);
const RANK = { 'r-common': 0, 'r-rare': 1, 'r-epic': 2, 'r-legendary': 3 };
const sp0 = W.spawnPoint;
const field = flatSpot(['meadow'], { x: sp0.x, z: sp0.z - 60 }, 0, 220, 14, 8) || { x: sp0.x, z: sp0.z };
INFO.field = field && { x: Math.round(field.x), z: Math.round(field.z) };
const toField = () => { if (P.mount) { CR.dismount(); step(2); } G.debug.tp(field.x, field.z); step(3); clearWild(120); keep(); };
// park the starting companions (if any) far away so they do not stand in the swing / chest prompt
for (const c of (CR.tamedList ? CR.tamedList() : [])) { if (c && c.alive !== false && CR.setMode) { CR.setMode(c, 'stay'); c.pos.x = field.x + 300; c.pos.z = field.z + 300; c.pos.y = W.getHeight(c.pos.x, c.pos.z); } }
// room in the bag: empty the backpack part (hotbar kept), plenty of carry capacity
for (let i = 8; i < G.inv.slots.length; i++) G.inv.slots[i] = null;
if (G.inv.touch) G.inv.touch(); else G.events.emit('invChanged', G.inv);
P.attr.carry = 5000; step(2);
INFO.invSize = G.inv.slots.length;

// ── 1. the equip doll: 7 slots, labels, layout, empty tips ─────────────────────────────────────────────────────────────
await sec('doll', async () => {
  for (const sl of SLOTS) if (P.equip[sl]) P.unequip(sl);
  step(2);
  ok('inventory tab opens with Tab', await openInv(), UI.modal);
  const es = qa('#view-inventory .slot[data-inv="e"]');
  INFO.eslots = es.map((e) => e.dataset.idx);
  ok('7 equip slots on the doll, one per SLOTS key', es.length === 7 && SLOTS.every((k) => INFO.eslots.includes(k)), INFO.eslots);
  const labels = {};
  for (const k of SLOTS) { const b = q1('#view-inventory .eslot.' + k + ' > b'); labels[k] = b ? b.textContent.trim() : null; }
  INFO.labels = labels;
  ok('doll labels Helm · Brustpanzer · Beinschienen · Stiefel · Umhang · Schild · Talisman', labels.head === 'Helm' && labels.body === 'Brustpanzer' && labels.legs === 'Beinschienen' && labels.feet === 'Stiefel' && labels.cloak === 'Umhang' && labels.shield === 'Schild' && labels.talisman === 'Talisman', labels);
  // no two doll slots overlap, all inside the viewport
  const rs = SLOTS.map((k) => { const r = q1('#view-inventory .eslot.' + k).getBoundingClientRect(); return { k, l: r.left, t: r.top, r: r.right, b: r.bottom }; });
  const ov = [];
  for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) { const a = rs[i], b = rs[j]; if (a.l < b.r - 0.5 && b.l < a.r - 0.5 && a.t < b.b - 0.5 && b.t < a.b - 0.5) ov.push(a.k + '/' + b.k); }
  ok('doll slots do not overlap and stay on screen', ov.length === 0 && rs.every((r) => r.l >= 0 && r.t >= 0 && r.r <= innerWidth && r.b <= innerHeight), ov);
  // head above body above legs above feet; cloak/shield left, talisman/body/legs right
  const R = {}; rs.forEach((r) => { R[r.k] = { x: (r.l + r.r) / 2, y: (r.t + r.b) / 2 }; });
  ok('doll layout: head top centre, feet bottom centre, cloak+shield left, talisman+body+legs right', R.head.y < R.body.y && R.body.y < R.legs.y && R.legs.y < R.feet.y && R.cloak.x < R.head.x && R.shield.x < R.head.x && R.talisman.x > R.head.x && R.body.x > R.head.x && R.legs.x > R.head.x && Math.abs(R.head.x - R.feet.x) < 4, R);
  const tip = hover(slotEl('e', 'cloak'));
  INFO.emptyTip = tip && tip.textContent.slice(0, 160);
  ok('empty slot tip „Umhang · Leer. Klicke im Inventar …“', !!tip && /Umhang/.test(tip.textContent) && /Leer\. Klicke im Inventar auf ein passendes Teil \(oder Shift\+Klick\)/.test(tip.textContent), INFO.emptyTip);
  await shotUI('g12-doll-empty');
  unhover(slotEl('e', 'cloak'));
});

// ── 2. rarity colours on slots ─────────────────────────────────────────────────────────────────────────────────────────
await sec('rarity', async () => {
  G.debug.give('stone', 5); G.debug.give('steel_armor', 1); G.debug.give('rune_armor', 1); G.debug.give('helm_jarl', 1); step(3);
  await openInv(); step(4);
  const want = { stone: ['r-common', '#c9ccd1'], steel_armor: ['r-rare', '#4aa3ff'], rune_armor: ['r-epic', '#b06cff'], helm_jarl: ['r-legendary', '#ff9d2e'] };
  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const rgb = (s) => { s = String(s); const v = (s.replace(/^color\(srgb/, '').match(/[\d.]+/g) || []).slice(0, 3).map(Number); return /^color\(srgb/.test(s) ? v.map((x) => x * 255) : v; };
  const res = {};
  for (const id in want) {
    const el = slotEl('p', lastIdx(id));
    const cs = el && getComputedStyle(el);
    res[id] = el && { cls: (el.className.match(/r-\w+/) || [''])[0], rc: cs.getPropertyValue('--rc').trim().toLowerCase(), border: cs.borderTopColor };
  }
  INFO.rarity = res;
  ok('rarity classes: stone r-common, steel r-rare, rune r-epic, Jarlshelm r-legendary', Object.keys(want).every((id) => res[id] && res[id].cls === want[id][0]), res);
  ok('rarity colour per slot (--rc) = #c9ccd1 / #4aa3ff / #b06cff / #ff9d2e', Object.keys(want).every((id) => res[id] && res[id].rc === want[id][1]), res);
  { const rs = getComputedStyle(document.documentElement); const v = ['common', 'rare', 'epic', 'legendary'].map((k) => rs.getPropertyValue('--r-' + k).trim().toLowerCase());
    ok(':root --r-common/rare/epic/legendary = the 4 hex values', v.join() === '#c9ccd1,#4aa3ff,#b06cff,#ff9d2e', v); }
  // computed border: rare/epic/legendary = the hex mixed 72 % with #10151c (as built); common = neutral #4d5560
  const mixOk = ['steel_armor', 'rune_armor', 'helm_jarl'].every((id) => { const h = hex(want[id][1]), d = [0x10, 0x15, 0x1c], g = rgb(res[id].border); return g.length === 3 && g.every((v, i) => Math.abs(v - (h[i] * 0.72 + d[i] * 0.28)) <= 2.5); });
  ok('computed border colours derive from the rarity hex (rare/epic/legendary)', mixOk, Object.keys(res).map((k) => k + ' ' + res[k].border));
  const tn = hover(slotEl('p', lastIdx('helm_jarl')));
  const nm = tn && tn.querySelector('.tt-name');
  INFO.jarlTip = tn && tn.textContent.slice(0, 200);
  ok('tooltip name r-legendary, type line „Legendär · Helm“', !!nm && nm.classList.contains('r-legendary') && /Legendär · Helm/.test(tn.textContent), INFO.jarlTip);
  await shotUI('g12-rarity');
  unhover(slotEl('p', lastIdx('helm_jarl')));
  G.inv.remove('stone', 5); step(2);
});

// ── 3. steel set by real clicks: 1 piece → nothing, 2 → staminaRegen, 4 → melee + armour ×1.2, shield, ring, cloak = 7 ─────
await sec('steel-set', async () => {
  for (const id of ['steel_helm', 'steel_legs', 'steel_boots', 'steel_shield', 'silver_ring', 'cloak_fur']) G.debug.give(id, 1);
  step(3);
  await openInv();
  const g0 = EV.gearChanged;
  invClick(lastIdx('steel_helm'));
  INFO.s1 = gearPick();
  ok('click equips steel_helm (1 piece): no set bonus, armour 0.10', P.equip.head === 'steel_helm' && bonusesOn().length === 0 && near(P.gear.staminaRegen, 0) && near(P.gear.armor, 0.1), INFO.s1);
  invClick(lastIdx('steel_armor'));
  INFO.s2 = gearPick();
  ok('2 steel pieces: staminaRegen +0.10 (2-piece on), melee 0', P.equip.body === 'steel_armor' && near(P.gear.staminaRegen, 0.1) && near(P.gear.melee, 0) && bonusesOn().join() === 'steel:2', INFO.s2);
  invClick(lastIdx('steel_legs'));
  INFO.s3 = gearPick();
  ok('3 steel pieces: still only the 2-piece bonus', near(P.gear.melee, 0) && near(P.gear.armor, 0.5) && bonusesOn().join() === 'steel:2', INFO.s3);
  invClick(lastIdx('steel_boots'));
  INFO.s4 = gearPick();
  ok('4 steel pieces: melee 0.20, armour 0.56 × 1.2 = 0.672', near(P.gear.melee, 0.2) && near(P.gear.armor, 0.672) && bonusesOn().join() === 'steel:2,steel:4', INFO.s4);
  invClick(lastIdx('steel_shield'));
  invClick(lastIdx('silver_ring'));
  INFO.s6 = gearPick();
  ok('steel set + steel_shield + silver_ring: armour 0.56 × 1.2 + 0.03 = 0.702, block 0.82, mana 20', near(P.gear.armor, 0.702) && near(P.gear.block, 0.82) && P.gear.mana === 20, INFO.s6);
  // damage through the real combat entry point (Math.random pinned): 100 × (1 − min(0.75, 0.702)) = 29.8
  { keep(); const hp0 = P.hp, rnd = Math.random; Math.random = () => 0.5; const ret = CB.damagePlayer(100); Math.random = rnd; INFO.hit702 = { lost: r3(hp0 - P.hp), ret }; keep();
    ok('damagePlayer(100) with armour 0.702 loses 29.8 HP', near(hp0 - P.hp - 29.8, 0, 0.01) || near(ret, 29.8, 0.01), INFO.hit702); }
  invClick(lastIdx('cloak_fur'));
  INFO.s7 = gearPick();
  INFO.equip = Object.assign({}, P.equip);
  ok('all 7 slots worn after 7 real clicks', SLOTS.every((k) => !!P.equip[k]) && P.equip.cloak === 'cloak_fur' && P.equip.talisman === 'silver_ring' && P.equip.shield === 'steel_shield', INFO.equip);
  ok('fur cloak adds armour inside the set multiplier: (0.56 + 0.02) × 1.2 + 0.03 = 0.726', near(P.gear.armor, 0.726), INFO.s7);
  ok('gearChanged emitted on every equip (≥ 7)', EV.gearChanged - g0 >= 7, EV.gearChanged - g0);
  ok('equip sounds per armour class (equip_steel)', SND.some((n) => /^equip_/.test(n)), Array.from(new Set(SND.filter((n) => /^equip/.test(n)))));
  step(4);
  const wornCls = SLOTS.map((k) => { const e = slotEl('e', k); return k + ':' + (e && (e.className.match(/r-\w+/) || ['-'])[0]); });
  INFO.wornCls = wornCls;
  ok('worn steel pieces carry r-rare on the doll, the fur cloak r-common', wornCls.includes('head:r-rare') && wornCls.includes('body:r-rare') && wornCls.includes('cloak:r-common') && wornCls.includes('talisman:r-rare'), wornCls);
  const statTxt = (q1('#view-inventory') || {}).textContent || '';
  INFO.statHasSet = /Stahl-Set/.test(statTxt);
  ok('character pane names the active Stahl-Set bonus', /Stahl-Set/.test(statTxt) || /\+20 % Nahkampfschaden/.test(statTxt), statTxt.slice(0, 0));
  await shotUI('g12-doll-steel');
});

// ── 4. compare tooltips: bronze_armor (−8 % armour, red) and rune_armor (green Mana) vs. the worn steel plate ─────────────
await sec('compare', async () => {
  G.debug.give('bronze_armor', 1); step(3);
  await openInv(); step(3);
  const bel = slotEl('p', lastIdx('bronze_armor'));
  const t1 = hover(bel);
  const cmp1 = t1 && t1.querySelector('.tt-cmp');
  INFO.cmpBronze = cmp1 && cmp1.textContent.slice(0, 220);
  const downs = cmp1 ? Array.from(cmp1.querySelectorAll('.tt-down')).map((e) => e.textContent.trim()) : [];
  ok('compare header „Verglichen mit: Stahl-Plattenpanzer“', !!cmp1 && /Verglichen mit: Stahl-Plattenpanzer/.test(cmp1.textContent), INFO.cmpBronze);
  ok('bronze vs steel: red armour delta „(−8 %)“', downs.some((d) => /\(\s*[−-]\s*8\s*%\)/.test(d)), downs);
  { const d = cmp1 && cmp1.querySelector('.tt-down'); const col = d ? getComputedStyle(d).color : null; INFO.downCol = col; ok('.tt-down is red #ff6a5a', col === 'rgb(255, 106, 90)', col); }
  await shotUI('g12-compare-bronze');
  unhover(bel);
  const rel = slotEl('p', lastIdx('rune_armor'));
  const t2 = hover(rel);
  const cmp2 = t2 && t2.querySelector('.tt-cmp');
  INFO.cmpRune = cmp2 && cmp2.textContent.slice(0, 260);
  const ups = cmp2 ? Array.from(cmp2.querySelectorAll('.tt-up')).map((e) => (e.parentElement ? e.parentElement.textContent : e.textContent).trim()) : [];
  ok('rune vs steel: green Mana delta (+25)', ups.some((u) => /Mana/.test(u) && /\+\s*25/.test(u)) || (cmp2 && /Mana[^]*?\+25/.test(cmp2.textContent) && cmp2.querySelector('.tt-up')), { ups, txt: INFO.cmpRune });
  { const u = cmp2 && cmp2.querySelector('.tt-up'); const col = u ? getComputedStyle(u).color : null; INFO.upCol = col; ok('.tt-up is green #6fd36f', col === 'rgb(111, 211, 111)', col); }
  { const nm = t2 && t2.querySelector('.tt-name'), set = t2 && t2.querySelector('.tt-set'); INFO.runeSet = set && set.textContent.slice(0, 160);
    ok('rune tooltip: name r-epic, „Episch · Brustpanzer“, set block „Runen-Set (0/5 angelegt)“', !!nm && nm.classList.contains('r-epic') && /Episch · Brustpanzer/.test(t2.textContent) && !!set && /Runen-Set \(0\/5 angelegt\)/.test(set.textContent), { set: INFO.runeSet }); }
  await shotUI('g12-compare-rune');
  unhover(rel);
  // final fix: the whole loadout „what if“ — a bronze helm instead of the steel helm drops the steel 4-piece bonus
  G.debug.give('bronze_helm', 1); step(3);
  closeAll(); await openInv(); step(3);
  const hel = slotEl('p', lastIdx('bronze_helm'));
  const t4 = hover(hel);
  const lo = t4 && t4.querySelector('.tt-loadout');
  INFO.cmpLoadout = lo ? lo.textContent.slice(0, 320) : (t4 && t4.textContent.slice(0, 320));
  ok('bronze helm over the full steel set: „Gesamtwerte nach dem Anlegen“ — „Set-Bonus entfällt: Stahl-Set (4 Teile)“, red Rüstung and Nahkampfschaden totals', !!lo && /Gesamtwerte nach dem Anlegen/.test(lo.textContent) && /Set-Bonus entfällt: Stahl-Set \(4 Teile\)/.test(lo.textContent) && /Rüstung/.test(lo.textContent) && /Nahkampfschaden/.test(lo.textContent) && !!lo.querySelector('.tt-down'), INFO.cmpLoadout);
  await shotUI('g12-compare-loadout');
  unhover(hel);
  G.inv.remove('bronze_helm', 1); step(2);
  // the worn piece itself has no compare block (hover on the doll)
  const t3 = hover(slotEl('e', 'body'));
  ok('worn piece tooltip has no compare block', !!t3 && !t3.querySelector('.tt-cmp') && /Stahl-Set \(4\/4 angelegt\)/.test(t3.textContent), t3 && t3.textContent.slice(0, 160));
  unhover(slotEl('e', 'body'));
});

// ── 5. bronze 4 → maxStamina × 1.15 (+ carry 15); rune 4 → allDmg / regenMult +0.25, bolt ×1.25 ─────────────────────────────
await sec('bronze-rune', async () => {
  for (const id of ['bronze_helm', 'bronze_legs', 'bronze_boots']) G.debug.give(id, 1);
  for (const id of ['rune_helm', 'rune_legs', 'rune_boots']) G.debug.give(id, 1);
  step(3);
  await openInv();
  const ms0 = P.attr.maxStamina, ca0 = P.attr.carry;
  INFO.bronze0 = { ms0, ca0, gearMs: P.gear.maxStamina };
  for (const id of ['bronze_helm', 'bronze_armor']) invClick(lastIdx(id));
  INFO.bronze2 = { ms: P.attr.maxStamina, carry: P.attr.carry, g: gearPick() };
  ok('bronze 2 pieces: carry +15 kg, maxStamina unchanged', P.attr.carry === ca0 + 15 && P.attr.maxStamina === ms0, INFO.bronze2);
  for (const id of ['bronze_legs', 'bronze_boots']) invClick(lastIdx(id));
  INFO.bronze4 = { ms: P.attr.maxStamina, want: Math.round(ms0 * 1.15), carry: P.attr.carry, g: gearPick() };
  ok('bronze 4 pieces: attr.maxStamina = round(' + ms0 + ' × 1.15)', P.equip.feet === 'bronze_boots' && near(P.gear.maxStamina, 0.15) && P.attr.maxStamina === Math.round(ms0 * 1.15), INFO.bronze4);
  const st0 = M && M.stats ? { allDmg: M.stats.allDmg, regenMult: M.stats.regenMult, maxMana: M.stats.maxMana } : null;
  const bolt0 = M ? M.spellValue('bolt', 'dmg', 1) : 0;
  INFO.magic0 = Object.assign({ bolt: r3(bolt0), staff: M && M.staff ? M.staff.id : null }, st0);
  for (const id of ['rune_helm', 'rune_armor', 'rune_legs', 'rune_boots']) invClick(lastIdx(id));
  step(2);
  const st1 = M && M.stats ? { allDmg: M.stats.allDmg, regenMult: M.stats.regenMult, maxMana: M.stats.maxMana } : null;
  const bolt1 = M ? M.spellValue('bolt', 'dmg', 1) : 0;
  INFO.magic1 = Object.assign({ bolt: r3(bolt1), ratio: r4(bolt1 / bolt0), g: gearPick() }, st1);
  ok('rune 4 pieces worn: set bonuses rune:2 + rune:4 on', bonusesOn().includes('rune:2') && bonusesOn().includes('rune:4'), bonusesOn());
  ok('rune 4: G.magic.stats.allDmg +0.25 and regenMult +0.25', !!st0 && near(st1.allDmg - st0.allDmg, 0.25) && near(st1.regenMult - st0.regenMult, 0.25), { st0, st1 });
  ok('rune 4: maxMana gains 15+25+10+10 pieces + 20 (2-piece)', !!st0 && near(st1.maxMana - st0.maxMana, 80), { st0, st1 });
  ok('rune 4: bolt damage ratio 1.25 (spellValue, base allDmg 1)', near(bolt1 / bolt0, 1.25, 1e-4), INFO.magic1);
  await shotUI('g12-doll-rune');
  // back to the steel set by clicks (each click swaps the worn piece into the clicked slot)
  for (const id of ['steel_helm', 'steel_armor', 'steel_legs', 'steel_boots']) invClick(lastIdx(id));
  INFO.backSteel = gearPick();
  ok('steel set back on by clicks: armour 0.726 again', near(P.gear.armor, 0.726) && P.equip.body === 'steel_armor', INFO.backSteel);
});

// ── 6. smith: E at Brokk, tab „Aufwerten“, steel_helm +1…+5 by clicks, exact costs, refusals max / mats / gold / far ────────
await sec('smith-upgrade', async () => {
  const have = G.inv.count('steel_ingot'); if (have) G.inv.remove('steel_ingot', have);
  G.debug.give('steel_ingot', 30);
  G.debug.silver(-C.silver); G.debug.silver(3900 + 500); step(2);
  G.debug.smith(); step(4);
  INFO.smithLbl = P.interactTarget && P.interactTarget.label;
  ok('nearSmith() next to Brokk', C.nearSmith() === true, INFO.smithLbl);
  key('KeyE'); step(4); await frames(2);
  ok('E at Brokk opens the smith trade view with 3 tabs', UI.modal === 'trader' && vis('#view-trader') && qa('#view-trader .smith-tab').map((b) => b.textContent.trim()).join('|') === 'Handel|Aufwerten|Sockeln', { modal: UI.modal, tabs: qa('#view-trader .smith-tab').map((b) => b.textContent.trim()), lbl: INFO.smithLbl });
  rclick('#view-trader [data-act="smith-tab"][data-stab="upgrade"]');
  ok('tab „Aufwerten“ active, worn helm listed', !!q1('#view-trader .smith-tab.on[data-stab="upgrade"]') && !!q1('#view-trader [data-act="smith-pick"][data-ref="equip:head"]'), qa('#view-trader [data-act="smith-pick"]').map((e) => e.dataset.ref).slice(0, 12));
  rclick('#view-trader [data-act="smith-pick"][data-ref="equip:head"]');
  const ui0 = C.upgradeInfo({ where: 'equip', slot: 'head' });
  const base = ui0 && ui0.before ? ui0.before.armor : NaN;
  INFO.ui0 = ui0 && { ok: ui0.ok, up: ui0.up, next: ui0.next, mat: ui0.mat, n: ui0.n, silver: ui0.silver, before: ui0.before && ui0.before.armor, after: ui0.after && ui0.after.armor };
  ok('upgradeInfo(+0 → +1): 2× steel_ingot, 150 silver, armour 0.10 → 0.108', ui0 && ui0.ok && ui0.mat === 'steel_ingot' && ui0.n === 2 && ui0.silver === 150 && near(ui0.before.armor, 0.1) && near(ui0.after.armor, 0.108), INFO.ui0);
  let up5 = NaN;
  const a0 = P.gear.armor;
  const steps = [];
  for (let k = 1; k <= 5; k++) {
    const b = q1('#view-trader [data-act="smith-upgrade"]');
    const txt = b ? b.textContent.trim() : null;
    const i0 = G.inv.count('steel_ingot'), s0 = C.silver;
    if (k === 5) { const inf = C.upgradeInfo({ where: 'equip', slot: 'head' }); up5 = inf && inf.after ? inf.after.armor : NaN; }
    if (b && !b.disabled) { b.click(); step(6); }
    steps.push({ btn: txt, up: P.equipMeta.head && P.equipMeta.head.up, ing: i0 - G.inv.count('steel_ingot'), sil: s0 - C.silver });
  }
  INFO.upSteps = steps;
  ok('5 clicks: steel_helm +1…+5 (worn, equipMeta.head.up = 5)', steps.map((s) => s.up).join() === '1,2,3,4,5' && P.equip.head === 'steel_helm', steps);
  ok('button text „Aufwerten (+1)“ … „Aufwerten (+5)“', steps.map((s) => s.btn).join('|') === 'Aufwerten (+1)|Aufwerten (+2)|Aufwerten (+3)|Aufwerten (+4)|Aufwerten (+5)', steps.map((s) => s.btn));
  ok('steel ingots consumed 2/3/5/8/12 exactly', steps.map((s) => s.ing).join() === '2,3,5,8,12' && G.inv.count('steel_ingot') === 0, steps.map((s) => s.ing));
  { const ic = q1('#view-trader .sm-ico.big'); const tt = hover(ic); const nm = tt && tt.querySelector('.tt-name');
    INFO.smithTip = tt ? tt.textContent.slice(0, 200) : null;
    ok('final fix: the smith detail icon tooltip shows the selected instance „Stahlhelm +5“ and does not compare it with itself', !!nm && /Stahlhelm \+5/.test(nm.textContent) && !tt.querySelector('.tt-cmp'), INFO.smithTip);
    unhover(ic); }
  ok('silver consumed 150/300/600/1050/1800 exactly (3900 total)', steps.map((s) => s.sil).join() === '150,300,600,1050,1800' && C.silver === 500, { sil: steps.map((s) => s.sil), left: C.silver });
  ok('itemUpgraded 1..5 + sounds anvil & upgrade', EV.itemUpgraded.join() === '1,2,3,4,5' && SND.includes('upgrade') && SND.includes('anvil'), EV.itemUpgraded);
  ok('notify „Stahlhelm auf +5 aufgewertet!“', noted(/^Stahlhelm auf \+5 aufgewertet!$/), NOTES.slice(-4).map((n) => n.t));
  INFO.up5 = { base, up5, ratio: r4(up5 / base), gear: [r4(a0), r4(P.gear.armor)] };
  ok('helm armour × 1.40 at +5 (upgradeInfo after), P.gear.armor +0.10·0.40·1.2 = 0.774', near(up5 / base, 1.4, 1e-9) && near(P.gear.armor, 0.774), INFO.up5);
  const b6 = q1('#view-trader [data-act="smith-upgrade"]');
  INFO.b6 = b6 && { dis: b6.disabled, txt: b6.textContent.trim(), tip: b6.dataset.tip };
  ok('6th upgrade refused in the UI: disabled „Höchste Stufe erreicht“, tip „Bereits auf +5 aufgewertet.“', !!b6 && b6.disabled && b6.textContent.trim() === 'Höchste Stufe erreicht' && /Bereits auf \+5 aufgewertet\./.test(b6.dataset.tip || ''), INFO.b6);
  { const s0 = C.silver; const r = C.upgrade({ where: 'equip', slot: 'head' }); INFO.r6 = r; ok('upgrade() at +5 → code max „Bereits auf +5 aufgewertet.“, nothing paid', r && !r.ok && r.code === 'max' && r.reason === 'Bereits auf +5 aufgewertet.' && C.silver === s0 && P.equipMeta.head.up === 5, r); }
  { const tt = hover(slotEl('e', 'head')); INFO.helmTip = tt && tt.textContent.slice(0, 260); unhover(slotEl('e', 'head'));
    ok('helm tooltip „Stahlhelm +5“, „Aufwertung +5 (+40 %)“', !!tt && /Stahlhelm \+5/.test(tt.textContent) && /Aufwertung\s*\+5 \(\+40\s*%\)/.test(tt.textContent), INFO.helmTip); }
  await shotUI('g12-smith-upgrade-max');
  // 'mats': worn steel boots +0 → +1 needs 2× Stahlbarren, we have 0
  rclick('#view-trader [data-act="smith-pick"][data-ref="equip:feet"]');
  { const b = q1('#view-trader [data-act="smith-upgrade"]'), rs = q1('#view-trader .sm-reason'); INFO.mats = { dis: b && b.disabled, reason: rs && rs.textContent.trim(), info: C.upgradeInfo({ where: 'equip', slot: 'feet' }) };
    ok('refusal mats: „Benötigt 2× Stahlbarren (du hast 0).“ shown, button disabled', !!b && b.disabled && INFO.mats.info.code === 'mats' && INFO.mats.reason === 'Benötigt 2× Stahlbarren (du hast 0).', INFO.mats); }
  await shotUI('g12-smith-refusal-mats');
  // 'gold': ingots there, wallet empty
  G.debug.give('steel_ingot', 2); G.debug.silver(-C.silver); step(6);
  { const b = q1('#view-trader [data-act="smith-upgrade"]'), rs = q1('#view-trader .sm-reason'); INFO.gold = { dis: b && b.disabled, reason: rs && rs.textContent.trim(), code: C.upgradeInfo({ where: 'equip', slot: 'feet' }).code };
    if (b) { b.click(); step(4); }
    ok('refusal gold: „Nicht genug Gold – du brauchst 1 Goldmünze 50 Hacksilber.“, nothing consumed', !!b && b.disabled && INFO.gold.code === 'gold' && /^Nicht genug Gold – du brauchst 1 Goldmünze 50 Hacksilber\.?$/.test(INFO.gold.reason || '') && G.inv.count('steel_ingot') === 2 && !(P.equipMeta.feet && P.equipMeta.feet.up), INFO.gold); }
  key('Escape'); step(3);
  // 'far': away from Brokk (the smith view opened programmatically far away shows the reason too)
  toField();
  { const fi = C.upgradeInfo({ where: 'equip', slot: 'feet' }); G.debug.silver(1000); const r = C.upgrade({ where: 'equip', slot: 'feet' });
    INFO.far = { info: fi && { code: fi.code, reason: fi.reason }, r };
    ok('refusal far: „Nur beim Waffenschmied in Kattegat.“ (info + upgrade), nothing paid', fi && fi.code === 'far' && fi.reason === 'Nur beim Waffenschmied in Kattegat.' && r && !r.ok && r.code === 'far' && C.silver === 1000 && G.inv.count('steel_ingot') === 2, INFO.far); }
});

// ── 7. sockets: ruby into an iron sword (gem −1, fee 100) → melee × 1.10; unsocket returns it; sapphire in the talisman → +30 mana
const hitDmg = (label) => {
  // one real LMB swing with the held weapon at a wild deer; the raw damage handed to G.creatures.damage is captured
  const orig = CR.damage.bind(CR); let got = null, target = null;
  CR.damage = (c, amt, o) => { if (c === target && o && o.source === 'player' && got === null) got = amt; return orig(c, amt, o); };
  const rnd = Math.random;
  let tries = 0, info = null;
  try {
    while (got === null && tries < 4) {
      tries++;
      clearWild(60);
      target = G.debug.beast('deer', 6, { level: 1 });
      if (!target) break;
      target.hp = target.maxHp = 9999;
      const bonus = C.skillBonus('weapons'), melee = P.attr.melee;
      Math.random = () => 0.5;
      try { meleeKill(target, 1); } finally { Math.random = rnd; }
      info = { bonus, melee, gearMelee: P.gear.melee, gearDmg: P.gear.dmg, held: slotSig(P.heldSlot()) };
      if (target.alive !== false) CR.damage(target, 1e9, {});
    }
  } finally { CR.damage = orig; Math.random = rnd; }
  INFO['hit_' + label] = Object.assign({ dmg: got && r4(got), tries }, info);
  return got === null ? null : Object.assign({ dmg: got }, info);
};
await sec('sockets', async () => {
  G.debug.give('iron_sword', 1); G.debug.give('gem_ruby', 2); G.debug.give('gem_sapphire', 1); step(3);
  G.debug.silver(1000);
  // baseline hit with the plain sword: the steel boots come off first (3 steel pieces → no melee set bonus), via a doll click
  await openInv();
  slotClick(slotEl('e', 'feet'));
  ok('click on the worn boots unequips them (melee bonus off)', !P.equip.feet && near(P.gear.melee, 0), gearPick());
  key('Escape'); step(3);
  toField();
  ok('sword in the hotbar selected by digit key', hotbarSelect('iron_sword'), P.hotbarIndex);
  const swordIdx = P.hotbarIndex;
  const h0 = hitDmg('plain');
  // socket the ruby at Brokk by clicks
  G.debug.smith(); step(4);
  key('KeyE'); step(4);
  rclick('#view-trader [data-act="smith-tab"][data-stab="socket"]');
  ok('tab „Sockeln“ lists the sword', !!q1('#view-trader [data-act="smith-pick"][data-ref="inv:' + swordIdx + '"]'), qa('#view-trader [data-act="smith-pick"]').map((e) => e.dataset.ref));
  rclick('#view-trader [data-act="smith-pick"][data-ref="inv:' + swordIdx + '"]');
  const sb = q1('#view-trader [data-act="smith-socket"][data-gem="gem_ruby"]');
  INFO.socketBtn = sb && sb.textContent.trim();
  ok('socket button „Roher Rubin einsetzen (×2) · 1 Goldmünze“', !!sb && /Roher Rubin einsetzen \(×2\)/.test(sb.textContent) && /1 Goldmünze/.test(sb.textContent), INFO.socketBtn);
  await shotUI('g12-smith-socket');
  const ru0 = G.inv.count('gem_ruby'), s0 = C.silver;
  rclick('#view-trader [data-act="smith-socket"][data-gem="gem_ruby"]');
  INFO.sock = { slot: slotSig(G.inv.slots[swordIdx]), ruby: ru0 - G.inv.count('gem_ruby'), fee: s0 - C.silver };
  ok('ruby socketed into the iron sword: inventory −1, fee 100', G.inv.slots[swordIdx] && G.inv.slots[swordIdx].gem === 'gem_ruby' && INFO.sock.ruby === 1 && INFO.sock.fee === 100, INFO.sock);
  ok('notify „Roher Rubin in Wikinger-Schwert gesockelt.“ + gemSocketed', noted(/^Roher Rubin in Wikinger-Schwert gesockelt\.$/) && EV.gemSocketed.includes('gem_ruby'), EV.gemSocketed);
  ok('held ruby sword: P.gear.dmg = 0.10', near(P.gear.dmg, 0.1), gearPick());
  // sapphire into the worn silver ring → maxMana +30
  rclick('#view-trader [data-act="smith-pick"][data-ref="equip:talisman"]');
  const mm0 = P.maxMana ? P.maxMana() : 0, gm0 = P.gear.mana, sd0 = M ? M.stats.allDmg : 0;
  rclick('#view-trader [data-act="smith-socket"][data-gem="gem_sapphire"]');
  INFO.sapph = { meta: P.equipMeta.talisman, maxMana: [mm0, P.maxMana ? P.maxMana() : 0], gear: [gm0, P.gear.mana], allDmg: [sd0, M && M.stats.allDmg] };
  ok('sapphire in the worn talisman: maxMana +30 (+5 % spell damage)', P.equipMeta.talisman.gem === 'gem_sapphire' && P.gear.mana === gm0 + 30 && P.maxMana() === mm0 + 30 && (!M || near(M.stats.allDmg - sd0, 0.05)), INFO.sapph);
  key('Escape'); step(3);
  { const e = (await openInv(), slotEl('e', 'talisman')); const gd = e && e.querySelector('.gem.on'); INFO.gemDot = gd && { gc: getComputedStyle(gd).getPropertyValue('--gc').trim().toLowerCase(), disp: getComputedStyle(gd).display };
    { const h = slotEl('e', 'head'), u = h && h.querySelector('.up'); ok('doll head slot shows the „+5“ badge', !!u && u.textContent.trim() === '+5' && getComputedStyle(u).display !== 'none', h && h.className); }
    ok('talisman doll slot shows a sapphire dot (.gem.on, --gc #3f7bff)', !!gd && INFO.gemDot.gc === '#3f7bff' && INFO.gemDot.disp === 'block', { dot: INFO.gemDot, html: e && e.innerHTML.slice(0, 200) });
    const tt = hover(e); INFO.talTip = tt && tt.textContent.slice(0, 220); unhover(e);
    ok('talisman tooltip „Sockel: Roher Saphir – +30 maximales Mana, +5 % Zauberschaden“', !!tt && /Sockel:?\s*Roher Saphir – \+30 maximales Mana, \+5 % Zauberschaden/.test(tt.textContent), INFO.talTip);
    const sw = hover(slotEl('p', swordIdx)); INFO.swordTip = sw && sw.textContent.slice(0, 260);
    ok('sword tooltip „Sockel: Roher Rubin – +10 % Waffenschaden“', !!sw && /Sockel:?\s*Roher Rubin – \+10 % Waffenschaden/.test(sw.textContent), INFO.swordTip);
    await shotUI('g12-tip-ruby-sword');
    unhover(slotEl('p', swordIdx)); key('Escape'); step(3); }
  // hit again with the ruby sword
  toField();
  hotbarSelect('iron_sword');
  const h1 = hitDmg('ruby');
  const ratio = h0 && h1 ? (h1.dmg / (h1.bonus * h1.melee)) / (h0.dmg / (h0.bonus * h0.melee)) : null;
  INFO.rubyRatio = ratio && r4(ratio);
  ok('melee hit with the ruby sword × 1.10 (Math.random pinned, skill drift normalised)', ratio !== null && near(ratio, 1.1, 0.002), { h0, h1, ratio: INFO.rubyRatio });
  // switching away from the sword drops the ruby bonus (active only while held)
  { const o = (swordIdx + 1) % 8; key('Digit' + (o + 1)); ok('ruby bonus only while held: other hotbar slot → gear.dmg 0', P.hotbarIndex === o && near(P.gear.dmg, 0), gearPick()); key('Digit' + (swordIdx + 1)); }
  // unsocket at Brokk → the ruby comes back, free
  G.debug.smith(); step(4); key('KeyE'); step(4);
  rclick('#view-trader [data-act="smith-tab"][data-stab="socket"]');
  rclick('#view-trader [data-act="smith-pick"][data-ref="inv:' + swordIdx + '"]');
  const ru1 = G.inv.count('gem_ruby'), s1 = C.silver;
  rclick('#view-trader [data-act="smith-unsocket"]');
  INFO.unsock = { slot: slotSig(G.inv.slots[swordIdx]), ruby: G.inv.count('gem_ruby') - ru1, paid: s1 - C.silver };
  ok('unsocket returns the ruby (+1, free), sword plain again', G.inv.slots[swordIdx] && G.inv.slots[swordIdx].id === 'iron_sword' && !G.inv.slots[swordIdx].gem && INFO.unsock.ruby === 1 && INFO.unsock.paid === 0, INFO.unsock);
  // socket it again (for the persistence checks) and put the boots back on
  rclick('#view-trader [data-act="smith-socket"][data-gem="gem_ruby"]');
  ok('ruby back in the sword', G.inv.slots[swordIdx] && G.inv.slots[swordIdx].gem === 'gem_ruby', G.inv.slots[swordIdx]);
  key('Escape'); step(3);
  await openInv(); invClick(lastIdx('steel_boots', (s) => !s.up)); key('Escape'); step(3);
  ok('steel boots back on (4-piece melee again)', P.equip.feet === 'steel_boots' && near(P.gear.melee, 0.2), gearPick());
});

// ── 8. instance persistence: unequip / equip, drag move, sort, chest round trip, save → load, slot 1, export / import ────────
await sec('persist', async () => {
  G.debug.giveInst('steel_boots', { up: 2 }, 1); G.debug.giveInst('iron_sword', { up: 3, gem: 'gem_emerald' }, 1); step(3);
  await openInv();
  // unequip the +5 helm by a doll click, then equip it again by a bag click
  slotClick(slotEl('e', 'head'));
  const hs = findSlot('steel_helm');
  INFO.helmBag = hs && Object.assign({}, hs);
  ok('doll click unequips the +5 helm into the bag with up 5', !P.equip.head && !!hs && hs.up === 5 && !('gem' in hs), INFO.helmBag);
  invClick(G.inv.slots.indexOf(hs));
  ok('bag click equips it again: equipMeta.head.up 5, armour 0.774', P.equip.head === 'steel_helm' && P.equipMeta.head.up === 5 && near(P.gear.armor, 0.774), { meta: P.equipMeta.head, armor: P.gear.armor });
  ok('equipItem(head) = { id, count: 1, up: 5 }', JSON.stringify(P.equipItem('head')) === JSON.stringify({ id: 'steel_helm', count: 1, up: 5 }), P.equipItem('head'));
  // drag the +3 emerald sword to an empty backpack slot
  const from = lastIdx('iron_sword', (s) => s.up === 3);
  let to = -1; for (let i = G.inv.slots.length - 1; i >= 8; i--) if (!G.inv.slots[i]) { to = i; break; }
  dragSlot(slotEl('p', from), slotEl('p', to));
  INFO.drag = { from, to, at: slotSig(G.inv.slots[to]), src: slotSig(G.inv.slots[from]) };
  ok('drag & drop moves the sword +3 with its emerald', slotSig(G.inv.slots[to]) === 'iron_sword+3:gem_emerald' && !G.inv.slots[from], INFO.drag);
  { const e = slotEl('p', to); ok('moved slot shows „+3“ badge and an emerald dot (--gc #2fcf6a)', !!e && !!e.querySelector('.up') && e.querySelector('.up').textContent.trim() === '+3' && !!e.querySelector('.gem.on') && getComputedStyle(e.querySelector('.gem.on')).getPropertyValue('--gc').trim().toLowerCase() === '#2fcf6a', e && e.innerHTML.slice(0, 220)); }
  // sort by type and rarity (hotbar untouched, instances intact)
  G.debug.give('wood', 7); G.debug.give('stone', 4); step(3);
  const hot0 = JSON.stringify(G.inv.slots.slice(0, 8));
  const inst0 = G.inv.slots.filter((s) => s && hasInst(s)).map(slotSig).sort().join();
  rclick('#view-inventory [data-act="sort-rarity"]');
  step(4);
  const rarOrder = []; for (let i = 8; i < G.inv.slots.length; i++) { if (!G.inv.slots[i]) continue; const e = slotEl('p', i); const m = e && e.className.match(/r-\w+/); rarOrder.push(m ? RANK[m[0]] : -1); }
  INFO.rarOrder = rarOrder.join('');
  INFO.sortRar = G.inv.slots.slice(8).filter(Boolean).map(slotSig).slice(0, 14);
  ok('sort „Seltenheit“: rarity rank (slot class) never rises, hotbar untouched, instances kept', rarOrder.length > 5 && rarOrder.every((v) => v >= 0) && rarOrder.every((v, i) => i === 0 || v <= rarOrder[i - 1]) && JSON.stringify(G.inv.slots.slice(0, 8)) === hot0 && G.inv.slots.filter((s) => s && hasInst(s)).map(slotSig).sort().join() === inst0, { order: INFO.rarOrder, slots: INFO.sortRar });
  rclick('#view-inventory [data-act="sort"]');
  INFO.sortType = G.inv.slots.slice(8).filter(Boolean).map(slotSig).slice(0, 14);
  ok('sort „Sortieren“ (type): instances kept as separate slots, hotbar untouched', G.inv.slots.filter((s) => s && hasInst(s)).map(slotSig).sort().join() === inst0 && JSON.stringify(G.inv.slots.slice(0, 8)) === hot0, { inst0, now: G.inv.slots.filter((s) => s && hasInst(s)).map(slotSig) });
  await shotUI('g12-inv-sorted');
  key('Escape'); step(3);
  // chest round trip: place a chest, E opens it, a plain click moves the +2 boots in, another click back
  toField();
  G.debug.unlockAll(); G.debug.give('wood', 40); G.debug.give('fiber', 10); step(2);
  G.debug.tp(field.x - 1, field.z + 3); step(2);
  const CH = place('chest', field.x - 2.5, field.z + 1);
  ok('chest placed', !!CH && !!CH.inv, INFO.placeFail_chest);
  if (CH) {
    G.debug.tp(CH.pos.x + 1.6, CH.pos.z); face(CH.pos.x, CH.pos.z, 0.5); step(3);
    key('KeyE'); step(4); await frames(2);
    ok('E opens the chest', UI.modal === 'chest' && UI.chest === CH, UI.modal);
    const bi = lastIdx('steel_boots', (s) => s.up === 2);
    slotClick(slotEl('p', bi));
    const ci = CH.inv.slots.findIndex((s) => s && s.id === 'steel_boots');
    INFO.chestIn = ci >= 0 && slotSig(CH.inv.slots[ci]);
    ok('click moves the boots +2 into the chest (instance kept)', ci >= 0 && CH.inv.slots[ci].up === 2 && lastIdx('steel_boots', (s) => s.up === 2) < 0, INFO.chestIn);
    { const e = slotEl('o', ci); ok('chest slot shows „+2“ and r-rare', !!e && /r-rare/.test(e.className) && !!e.querySelector('.up') && e.querySelector('.up').textContent.trim() === '+2', e && e.className); }
    await shotUI('g12-chest-instance');
    slotClick(slotEl('o', ci));
    ok('click on the chest slot brings the boots +2 back', !!findSlot('steel_boots', (s) => s.up === 2) && !CH.inv.slots.some((s) => s && s.id === 'steel_boots'), findSlot('steel_boots', (s) => s.up === 2));
    // leave the sword +3 emerald in the chest for the save round trip
    slotClick(slotEl('p', lastIdx('iron_sword', (s) => s.up === 3)));
    ok('sword +3 emerald stored in the chest', CH.inv.slots.some((s) => slotSig(s) === 'iron_sword+3:gem_emerald'), CH.inv.slots.filter(Boolean).map(slotSig));
    key('Escape'); step(3);
  }
  const chestPos = CH && { x: CH.pos.x, z: CH.pos.z };
  const snap = () => {
    const ch = chestPos ? B.pieces.find((p) => p.id === 'chest' && Math.hypot(p.pos.x - chestPos.x, p.pos.z - chestPos.z) < 0.2) : null;
    return { equip: SLOTS.map((k) => k + '=' + (P.equip[k] || '-') + '+' + ((P.equipMeta[k] && P.equipMeta[k].up) | 0) + ':' + ((P.equipMeta[k] && P.equipMeta[k].gem) || '')).join(' '),
      inst: G.inv.slots.filter((s) => s && hasInst(s)).map(slotSig).sort().join(), chest: ch ? ch.inv.slots.filter(Boolean).map(slotSig).join() : null, armor: r4(P.gear.armor), mana: P.gear.mana };
  };
  const s0 = snap(); INFO.snap0 = s0;
  ok('snapshot before saving holds the instances', /head=steel_helm\+5:/.test(s0.equip) && /talisman=silver_ring\+0:gem_sapphire/.test(s0.equip) && /steel_boots\+2:/.test(s0.inst) && /iron_sword\+0:gem_ruby/.test(s0.inst) && s0.chest === 'iron_sword+3:gem_emerald', s0);
  const mess = () => { if (P.equip.head) P.unequip('head'); for (let i = 8; i < G.inv.slots.length; i++) G.inv.slots[i] = null; if (G.inv.touch) G.inv.touch(); step(2); };
  ok('save() ok', G.save.save() !== false);
  mess();
  ok('load() ok', G.save.load() !== false); step(4);
  INFO.snapLoad = snap();
  ok('save → load keeps worn/bag/chest instances and P.gear', JSON.stringify(INFO.snapLoad) === JSON.stringify(s0), INFO.snapLoad);
  const ss = G.save.saveSlot(1); mess();
  const ls = G.save.loadSlot(1); step(4);
  INFO.snapSlot = snap();
  ok('slot 1 save / load keeps the instances', ss && ls !== false && JSON.stringify(INFO.snapSlot) === JSON.stringify(s0), { ss, ls, s: INFO.snapSlot });
  const txt = G.save.exportText();
  INFO.exportHas = txt && { equipMeta: /"equipMeta"/.test(txt), up5: /"up":5/.test(txt), emerald: /gem_emerald/.test(txt) };
  ok('export text carries equipMeta, up and gem fields', !!txt && INFO.exportHas.equipMeta && INFO.exportHas.up5 && INFO.exportHas.emerald, INFO.exportHas);
  mess();
  const ir = G.save.importText(txt); step(4);
  INFO.snapImp = snap();
  ok('export → import keeps the instances', ir && ir.ok && JSON.stringify(INFO.snapImp) === JSON.stringify(s0), { ir, s: INFO.snapImp });
  // the saved slot format: defaults omitted (never up:0 / gem:null)
  ok('serialized slots omit defaults (no "up":0, no "gem":null)', !!txt && !/"up":0[,}]/.test(txt) && !/"gem":null/.test(txt), (txt.match(/"up":0[,}]|"gem":null/g) || []).slice(0, 4));
  await openInv(); await shotUI('g12-after-import'); key('Escape'); step(2);
});

// ── 9. final fix: a duplicate spirit's pack merges with its instance data (+N, gem) — live animal and spirit record ──
await sec('ff-spirit-merge', async () => {
  toField();
  const hz = G.debug.tame('horse', 4, 0); step(2);
  const pack = [{ id: 'steel_helm', count: 1, up: 5 }, { id: 'iron_sword', count: 1, gem: 'gem_ruby' }, ['stone', 3]];
  let live = null, rec = null;
  if (hz && typeof CR._mergeSpiritPack === 'function') {
    CR._mergeSpiritPack(hz.id, pack); step(1);
    live = hz.inv.slots.filter(Boolean).map((x) => x.id + '+' + (x.up | 0) + ':' + (x.gem || '') + '×' + x.count);
    const r = { id: 987654, species: 'wolf', elem: 'fire', inv: [] };
    CR._spirits.push(r);
    CR._mergeSpiritPack(r.id, pack);
    rec = r.inv.map((x) => (Array.isArray(x) ? x.join('×') : x.id + '+' + (x.up | 0) + ':' + (x.gem || '') + '×' + x.count));
    CR._spirits.splice(CR._spirits.indexOf(r), 1);
  }
  INFO.spiritMerge = { live, rec };
  ok('merged duplicate pack keeps Stahlhelm +5 and the ruby sword (live animal and spirit record)', !!live && live.includes('steel_helm+5:×1') && live.includes('iron_sword+0:gem_ruby×1') && live.some((x) => /^stone\+0:×3$/.test(x)) &&
    !!rec && rec.includes('steel_helm+5:×1') && rec.includes('iron_sword+0:gem_ruby×1') && rec.includes('stone×3'), INFO.spiritMerge);
  if (hz) { hz.pos.x += 400; hz.ax = hz.pos.x; CR.setMode(hz, 'stay'); step(2); }
});

ok('scene light count unchanged', lights() === L0, [L0, lights()]);
ok('no console errors / warnings', errs.length === 0, errs.slice(0, 8));
INFO.snd = Array.from(new Set(SND.filter((n) => /^(equip_|upgrade|anvil|gem|socket|tick)/.test(n))));
INFO.ev = { gearChanged: EV.gearChanged, equipChanged: EV.equipChanged, up: EV.itemUpgraded.join(), gem: EV.gemSocketed.join() };
return done();
