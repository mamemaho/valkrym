// G9 — v5 spells & keys (CONTRACT §22.19 g9, §22.4, §22.8.2–§22.8.5, §22.9, §22.10).
// Every spell is cast through real keys (keyAs on QWERTZ / QWERTY codes, key(), tap(), Shift) or a HUD click; G.debug only
// sets up (mage, learn, spellTarget, silver), the talent trees are reached in three phases (thunder → frost → spirit) with
// paid respecs in between. Damage numbers are checked against the binding formulas with Math.random kept ≥ 0.7 (no crit,
// no overload). Screenshots freeze the simulation (loop.step no-op) so the 0.2 s beams are still on screen.
adv(1);
const M = G.magic, CR = G.creatures, CB = G.combat, UI = G.ui, S = G.state, W = G.world, B = G.building;
const r2 = (v) => Math.round(v * 100) / 100;
const q1 = (sel) => document.querySelector(sel);
const qa = (sel) => Array.from(document.querySelectorAll(sel));
const vis = (id) => { const el = typeof id === 'string' ? (document.getElementById(id) || q1(id)) : id; if (!el) return false; const cs = getComputedStyle(el); return !el.classList.contains('ui-hidden') && cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > 0.05 && el.getClientRects().length > 0; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const lights = () => { let n = 0; G.scene.traverse((o) => { if (o.isLight) n++; }); return n; };
const L0 = lights();
const near = (a, b, tol) => typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) <= (tol === undefined ? 0.05 : tol);
const errs = [];
{ const oe = console.error, ow = console.warn; console.error = (...a) => { errs.push('E ' + a.map((x) => (x && x.stack) ? String(x.stack).slice(0, 300) : String(x)).join(' ').slice(0, 400)); oe.apply(console, a); }; console.warn = (...a) => { errs.push('W ' + a.map(String).join(' ').slice(0, 200)); ow.apply(console, a); }; }
const RND = Math.random;
const noCrit = () => { Math.random = () => 0.7 + 0.29 * RND(); };        // ≥ 0.7: never below crit (≤ 0.6) / overload chance
const rndBack = () => { Math.random = RND; };
// spellCast payload is reused → copy at emit time (cooldown / gcd / mana are exactly the post-cast values there)
const CASTS = [];
G.events.on('spellCast', (e) => CASTS.push({ id: e.id, rank: e.rank, mana: P.mana, cd: M.cooldowns[e.id], gcd: M.gcd, hp: P.hp, st: P.stamina }));
const castIds = (n) => CASTS.slice(n).map((c) => c.id);
const SUPER = [];
G.events.on('superconduct', (e) => SUPER.push({ c: e.creature, dmg: e.dmg, x: e.x, z: e.z }));
const FLOATS = [];
{ const of = UI.floatText.bind(UI); UI.floatText = (pos, text, color) => { FLOATS.push({ t: String(text), c: color }); if (FLOATS.length > 400) FLOATS.splice(0, 200); return of(pos, text, color); }; }
const SH = [];                                                       // every spellHit (direct + shockwave) with its damage
{ const o = CB.spellHit; CB.spellHit = function (c, dmg, opts) { SH.push({ c, dmg, kb: opts ? opts.knockback : 0, elem: opts ? opts.elem : '' }); if (SH.length > 2000) SH.splice(0, 1000); return o.call(this, c, dmg, opts); }; }
const PHEAL = [];
{ const o = P.heal.bind(P); P.heal = (n) => { PHEAL.push(n); return o(n); }; }
const LV = () => 1 + 0.02 * (G.craft.level - 1);
const notesSince = (n) => NOTES.slice(n).map((x) => x.k + ':' + x.t);
// screenshot with the simulation frozen (the rAF loop still renders)
const fshot = async (name) => { G.loop.step = () => {}; try { await shot(name); } finally { delete G.loop.step; } };
const sec = async (name, fn) => { try { await fn(); } catch (e) { ok('section „' + name + '“ ran without throwing', false, String(e && e.stack || e).slice(0, 500)); } };
// creatures held in place (idle, no target) while the test steps
const PINS = new Map();
const pinC = (c) => { if (c) PINS.set(c, { x: c.pos.x, y: c.pos.y, z: c.pos.z }); return c; };
const holdAll = () => { for (const [c, p] of PINS) { if (c.alive === false) continue; c.pos.set(p.x, p.y, p.z); c.state = 'idle'; c.sub = ''; c.target = null; c.speed = 0; c.stateT = 10; c.kx = 0; c.kz = 0; } };
const stepH = (n = 1) => { for (let i = 0; i < n; i++) { step(1); holdAll(); } };
const advH = (s) => stepH(Math.max(1, Math.round(s * 30)));
const killPins = () => { for (const c of PINS.keys()) if (c.alive !== false) CR.damage(c, 1e9, {}); PINS.clear(); step(2); };
const mkC = (sp, x, z, hp = 5000) => { const c = CR.spawn(sp, x, z, { level: 1 }); if (!c) return null; c.maxHp = hp; c.hp = hp; return pinC(c); };
const target = (dist, hp = 5000, sp = 'boar') => { P.camYaw = YAW; P.yaw = YAW; step(1); const c = G.debug.spellTarget(sp, dist); if (c) { c.maxHp = hp; c.hp = hp; pinC(c); } return c; };
const hd = (c) => Math.hypot(c.pos.x - P.pos.x, c.pos.z - P.pos.z);
const kd = (code, k, init) => window.dispatchEvent(new KeyboardEvent('keydown', Object.assign({ code, key: k, bubbles: true, cancelable: true }, init || {})));
const ku = (code, k, init) => window.dispatchEvent(new KeyboardEvent('keyup', Object.assign({ code, key: k, bubbles: true, cancelable: true }, init || {})));
// a refusal probe: full mana, one key press, report casts / notes / mana change
const probe = (fn) => { G.debug.manaFull(); const m0 = P.mana, c0 = CASTS.length, n0 = NOTES.length; fn(); return { casts: castIds(c0), notes: notesSince(n0), dMana: r2(P.mana - m0) }; };
const zuggy = () => { keyAs('KeyY', 'z'); keyAs('KeyU', 'u'); keyAs('KeyG', 'g'); keyAs('KeyZ', 'y'); };
const keep = () => { if (!P.dead) { P.hp = P.attr.maxHp; P.hunger = 100; P.thirst = 100; } };

G.debug.setTime(0.45);
P.attr.carry = 50000;

// ── 0. test site: flat meadow, a free 40 m line of sight ─────────────────────────────────────────────────────────
const sp0 = W.spawnPoint;
const SPOT = flatSpot(['meadow', 'beach', 'forest'], { x: sp0.x, z: sp0.z + 60 }, 0, 260, 14, 10);
INFO.spot = SPOT && { x: r2(SPOT.x), z: r2(SPOT.z), range: r2(SPOT.range) };
ok('setup: flat test spot found', !!SPOT, INFO.spot);
const home = () => { G.debug.tp(SPOT.x, SPOT.z); step(2); };
home(); clearWild(150);
let YAW = 0;
{
  let bs = 1e9;
  for (let a = 0; a < 6.28; a += 0.15) {
    let mn = 1e9, mx = -1e9, bad = false;
    for (let d = 3; d <= 42 && !bad; d += 1.5) {
      const x = P.pos.x + Math.sin(a) * d, z = P.pos.z + Math.cos(a) * d, h = W.getHeight(x, z);
      if (h < 1.2 || (W.isWater && W.isWater(x, z)) || VILLAGE_NEAR(x, z) || W.nodesNear(x, z, 3.2).some((n) => n.solid)) bad = true;
      mn = Math.min(mn, h); mx = Math.max(mx, h);
    }
    if (!bad && mx - mn < bs) { bs = mx - mn; YAW = a; }
  }
  INFO.yaw = { yaw: r2(YAW), slope: r2(bs) };
  ok('setup: a free, flat 42 m firing line', bs < 6, INFO.yaw);
}
P.camYaw = YAW; P.yaw = YAW; P.camPitch = 0.15; step(2);

// ── 1. without a staff: refused „Ohne Runenstab …“, mana unchanged ───────────────────────────────────────────────
await sec('no staff', async () => {
  const L1 = G.craft.level;
  const lr = G.debug.learn(['th_bolt']);
  INFO.noStaffLearn = { L1, lr, level: G.craft.level, bar: M.bar.slice(), staff: M.staff };
  ok('precondition: bolt learned (slot 0), no staff equipped', lr && lr.ok && M.knows('bolt') && M.bar[0] === 'bolt' && !M.staff, INFO.noStaffLearn);
  const pr = probe(() => keyAs('KeyY', 'z'));
  INFO.noStaff = pr;
  ok('Z without staff: no cast, warn „Ohne Runenstab kannst du keine Zauber wirken.“, mana unchanged',
    pr.casts.length === 0 && pr.notes.includes('warn:Ohne Runenstab kannst du keine Zauber wirken.') && pr.dMana === 0, pr);
});

// ── 2. debug.mage(40) + the first talents: bolt / chain / lance / heal ─────────────────────────────────────────────
await sec('mage', async () => {
  const m = G.debug.mage(40);
  INFO.mage = { level: G.craft.level, staff: M.staff && M.staff.id, sockets: M.staff && M.staff.sockets.slice(), tomes: G.inv.count('rune_tome'), maxMana: P.maxMana(), mana: P.mana, pts: M.pointsAvailable() };
  ok('mage(40): level 40, iron staff (2 empty sockets), 6 tomes, maxMana 100 + 2·39 + 20 = 198, full', m === M && G.craft.level === 40 && M.staff && M.staff.id === 'rune_staff_iron' &&
    M.staff.sockets.length === 2 && M.staff.sockets.every((s) => s === null) && G.inv.count('rune_tome') === 6 && P.maxMana() === 198 && P.mana === 198, INFO.mage);
  const lr = G.debug.learn(['th_wrath:4', 'th_charge:5', 'th_chain', 'fr_lance', 'sp_heal']);
  M.setBar(0, 'bolt'); M.setBar(1, 'lance'); M.setBar(2, 'heal'); M.setBar(3, 'chain'); step(2);
  INFO.learnA = { lr, bar: M.bar.slice(), spent: M.pointsSpent(), lightningDmg: r2(M.stats.lightningDmg), allDmg: M.stats.allDmg, maxMana: P.maxMana(), level: G.craft.level };
  ok('learned th_wrath 4, th_charge 5, chain, lance, heal (13 points, level still 40)', lr && lr.ok && M.pointsSpent() === 13 && G.craft.level === 40, INFO.learnA);
  ok('stats: lightningDmg 1.16, allDmg 1.05 (iron staff), maxMana 198 + 30 = 228', near(M.stats.lightningDmg, 1.16, 1e-9) && near(M.stats.allDmg, 1.05, 1e-9) && P.maxMana() === 228, INFO.learnA);
  ok('bar = [bolt, lance, heal, chain]', JSON.stringify(M.bar) === '["bolt","lance","heal","chain"]', M.bar);
  G.debug.manaFull(); step(3);
  const slots = qa('#hud-spells .spell-slot');
  INFO.hud = { shown: vis('hud-spells'), n: slots.length, kbd: slots.map((s) => (s.querySelector('kbd') || {}).textContent), empty: slots.map((s) => s.classList.contains('empty')), mpText: (q1('.bar-mp') || {}).textContent };
  ok('HUD: spell bar shown, 4 slots labelled Z U G Y, none empty', INFO.hud.shown && slots.length === 4 && INFO.hud.kbd.join('') === 'ZUGY' && INFO.hud.empty.every((e) => !e), INFO.hud);
  const sb = q1('#hud-spells'), hr = q1('#hud-hotrow');
  if (sb && hr) { const a = sb.getBoundingClientRect(), b = hr.getBoundingClientRect(); INFO.hudRects = { spells: [r2(a.top), r2(a.bottom), r2(a.left), r2(a.right)], hot: [r2(b.top), r2(b.bottom)] }; ok('HUD: spell bar sits above the hotbar (no overlap)', a.bottom <= b.top + 1, INFO.hudRects); }
});

// ── 3. the keys: QWERTZ / QWERTY / tap / key / Shift, mana − cost, cooldown, GCD, „noch nicht bereit“ ────────────
await sec('keys', async () => {
  P.camPitch = 0.05; step(2);                                            // aim at the horizon (casting needs no target)
  const waitReady = () => { adv(1.3); };                               // > bolt cd 1.2, > GCD 0.5
  // a) QWERTZ „Z“ = code KeyY, key 'z' → slot 0 (bolt): mana − 12 exactly, cd 1.2, gcd 0.5
  G.debug.manaFull();
  let c0 = CASTS.length; keyAs('KeyY', 'z');
  const a = CASTS[c0];
  INFO.kQwertzZ = { casts: castIds(c0), a };
  ok('QWERTZ Z (KeyY/„z“) casts slot 0 = bolt', castIds(c0).join() === 'bolt', INFO.kQwertzZ);
  ok('bolt: mana 228 − 12 = 216, cooldown 1.2 s, GCD 0.5 s (at the cast)', a && near(a.mana, 216, 1e-6) && near(a.cd, 1.2, 1e-6) && near(a.gcd, 0.5, 1e-6), a);
  await fshot('g9-bolt-rank1-horizon');
  const sl0 = q1('#hud-spells .spell-slot[data-bar="0"]');
  ok('HUD slot Z shows the cooldown (class cooling)', !!sl0 && sl0.classList.contains('cooling'), sl0 && sl0.className);
  // b) GCD: U at +0.07 s and +0.4 s → nothing (silent); at +0.6 s → lance
  let n0 = NOTES.length; c0 = CASTS.length;
  keyAs('KeyU', 'u'); adv(0.3); keyAs('KeyU', 'u');
  INFO.gcd = { casts: castIds(c0), notes: notesSince(n0), gcd: r2(M.gcd) };
  ok('GCD: U within 0.5 s after bolt casts nothing, silently', castIds(c0).length === 0 && NOTES.length === n0, INFO.gcd);
  adv(0.15); c0 = CASTS.length; keyAs('KeyU', 'u');
  ok('after the GCD: U (key „u“) casts slot 1 = lance', castIds(c0).join() === 'lance' && CASTS[c0] && near(CASTS[c0].cd, 1.0, 1e-6), { casts: castIds(c0), c: CASTS[c0] });
  // c) cooldown refusal: bolt again after 0.7 s (GCD over, cd ≈ 0.5 left)
  waitReady(); G.debug.manaFull(); keyAs('KeyY', 'z'); adv(0.6);
  const cdLeft = M.cooldowns.bolt;
  const pr = probe(() => keyAs('KeyY', 'z'));
  INFO.cdRefuse = Object.assign({ cdLeft: r2(cdLeft) }, pr);
  ok('recast during the cooldown → warn „Blitzschlag ist noch nicht bereit (x,x s).“, nothing cast, mana unchanged',
    pr.casts.length === 0 && pr.dMana === 0 && pr.notes.some((t) => /^warn:Blitzschlag ist noch nicht bereit \(0,[1-6] s\)\.$/.test(t)), INFO.cdRefuse);
  // d) QWERTZ „Y“ = KeyZ/'y' → slot 3 (chain); QWERTY „Y“ = KeyY/'y' too
  waitReady(); c0 = CASTS.length; keyAs('KeyZ', 'y');
  ok('QWERTZ Y (KeyZ/„y“) casts slot 3 = chain (cost 26, cd 6)', castIds(c0).join() === 'chain' && near(CASTS[c0].cd, 6, 1e-6), { casts: castIds(c0), c: CASTS[c0] });
  M.cooldowns.chain = 0; waitReady(); c0 = CASTS.length; keyAs('KeyY', 'y');
  ok('QWERTY Y (KeyY/„y“) casts slot 3 = chain', castIds(c0).join() === 'chain', castIds(c0));
  // e) QWERTY „Z“ = KeyZ/'z' → slot 0
  waitReady(); c0 = CASTS.length; keyAs('KeyZ', 'z');
  ok('QWERTY Z (KeyZ/„z“) casts slot 0 = bolt', castIds(c0).join() === 'bolt', castIds(c0));
  // f) programmatic tap('KeyZ') (press(code) → char 'z') → slot 0
  waitReady(); c0 = CASTS.length; tap('KeyZ');
  ok('tap(KeyZ) (InputManager.press) casts slot 0 = bolt', castIds(c0).join() === 'bolt', castIds(c0));
  // g) prelude key(): KeyU → lance, KeyG → heal
  waitReady(); c0 = CASTS.length; key('KeyU');
  ok('key(KeyU) casts slot 1 = lance', castIds(c0).join() === 'lance', castIds(c0));
  waitReady(); c0 = CASTS.length; key('KeyG');
  ok('key(KeyG) casts slot 2 = heal (cost 30, cd 8)', castIds(c0).join() === 'heal' && near(CASTS[c0].cd, 8, 1e-6), { casts: castIds(c0), c: CASTS[c0] });
  // h) Shift held: key 'Z' (upper case) still casts
  waitReady(); c0 = CASTS.length; keyAs('KeyY', 'Z', { shiftKey: true });
  ok('Shift+Z (KeyY/„Z“, shiftKey) still casts bolt', castIds(c0).join() === 'bolt', castIds(c0));
  // i) HUD slot click (pointer free) → castSlot
  waitReady(); M.cooldowns.heal = 0; c0 = CASTS.length;
  const hs = q1('#hud-spells .spell-slot[data-bar="2"]');
  if (hs) { hs.click(); step(2); }
  ok('click on HUD slot G casts heal', castIds(c0).join() === 'heal', castIds(c0));
  waitReady();
  // j) empty slot: silent false
  M.setBar(3, null); step(1);
  const pr2 = probe(() => keyAs('KeyZ', 'y'));
  ok('Y on an empty slot: nothing, silent', pr2.casts.length === 0 && pr2.notes.length === 0 && pr2.dMana === 0, pr2);
  M.setBar(3, 'chain'); step(1);
});

// ── 4. no key conflicts: digits, M, H, B, Tab, V, K, Escape; menus / pause / build / boat / water / dead block Z U G Y ─
await sec('conflicts', async () => {
  adv(1.3);
  // digits select the hotbar and never cast
  const dig = [];
  for (let i = 0; i < 8; i++) { const c0 = CASTS.length, m0 = P.mana; key('Digit' + (i + 1)); dig.push({ i, idx: P.hotbarIndex, casts: castIds(c0).length, dm: r2(P.mana - m0) }); }
  INFO.digits = dig;
  ok('Digit1..8 select hotbar slots 0..7 and cast nothing', dig.every((d) => d.idx === d.i && d.casts === 0), dig);
  key('Digit1');
  // M: world map opens, Z U G Y inside do nothing, M closes
  let pr = probe(() => { key('KeyM'); INFO.mModal = UI.modal; zuggy(); });
  ok('M opens the world map; Z U G Y inside: no cast, no note, mana unchanged', INFO.mModal === 'worldmap' && UI.modal === 'worldmap' && pr.casts.length === 0 && pr.dMana === 0 &&
    !pr.notes.some((t) => /zaubern|Runenstab|bereit|Mana/.test(t)), Object.assign({ modal: INFO.mModal }, pr));
  await sleep(350); await shot('g9-keys-worldmap-open');
  key('KeyM'); step(2);
  ok('M closes the map again', UI.modal === null && !S.menuOpen, UI.modal);
  // H: no elemental → only the hint
  pr = probe(() => key('KeyH'));
  ok('H (no elemental): hint „Kein Elementar-Gefährte gebunden …“, no cast', pr.casts.length === 0 && pr.notes.some((t) => /^warn:Kein Elementar-Gefährte gebunden/.test(t)) && UI.modal === null, pr);
  // Tab: inventory opens, Z U G Y nothing, Tab closes
  pr = probe(() => { key('Tab'); INFO.tabModal = UI.modal; zuggy(); });
  ok('Tab opens the character menu; Z U G Y inside: no cast, mana unchanged', INFO.tabModal === 'menu' && pr.casts.length === 0 && pr.dMana === 0, Object.assign({ modal: INFO.tabModal }, pr));
  key('Tab'); step(2);
  ok('Tab closes it', UI.modal === null, UI.modal);
  // V: cutaway hint (no own building), no cast
  pr = probe(() => key('KeyV'));
  ok('V: „Kein eigenes Gebäude in der Nähe“, no cast', pr.casts.length === 0 && pr.notes.some((t) => /Kein eigenes Gebäude in der Nähe/.test(t)), pr);
  // K: mute toggles (and back), no cast
  const mu0 = !!(G.audio && G.audio.muted);
  pr = probe(() => { key('KeyK'); INFO.kMuted = !!(G.audio && G.audio.muted); key('KeyK'); });
  ok('K toggles mute and back, no cast', INFO.kMuted === !mu0 && !!(G.audio && G.audio.muted) === mu0 && pr.casts.length === 0, Object.assign({ mu0, kMuted: INFO.kMuted }, pr));
  // Escape: pause menu, Z U G Y nothing
  pr = probe(() => { key('Escape'); INFO.pause = { open: UI.pauseOpen, paused: S.paused }; zuggy(); });
  ok('Escape pauses; Z U G Y in the pause menu: no cast, mana unchanged', INFO.pause.open && INFO.pause.paused && pr.casts.length === 0 && pr.dMana === 0, Object.assign({}, INFO.pause, pr));
  key('Escape'); step(2);
  ok('Escape resumes', !UI.pauseOpen && !S.paused, { open: UI.pauseOpen, paused: S.paused });
  // pressing while a menu was open must not fire after it closes
  { const c0 = CASTS.length; adv(0.5); ok('no delayed cast after closing menus', CASTS.length === c0, castIds(c0)); }
  // B: build mode → Z refused with a note, B leaves
  pr = probe(() => { key('KeyB'); INFO.bActive = B.active; keyAs('KeyY', 'z'); });
  ok('B: build mode; Z → warn „Im Baumodus kannst du nicht zaubern.“, mana unchanged', INFO.bActive && pr.casts.length === 0 && pr.dMana === 0 && pr.notes.includes('warn:Im Baumodus kannst du nicht zaubern.'), Object.assign({ active: INFO.bActive }, pr));
  key('KeyB'); step(2);
  ok('B leaves build mode', !B.active);
  // boat
  let sea = null;
  for (let r = 20; r <= 500 && !sea; r += 10) for (let a = 0; a < 6.28 && !sea; a += 0.2) { const x = SPOT.x + Math.sin(a) * r, z = SPOT.z + Math.cos(a) * r; if (Math.abs(x) < 500 && Math.abs(z) < 500 && W.getHeight(x, z) < -3) sea = { x, z }; }
  INFO.sea = sea && { x: r2(sea.x), z: r2(sea.z) };
  ok('setup: deep water found', !!sea, INFO.sea);
  if (sea) {
    const boat = G.boats.spawn(sea.x, sea.z, 0); step(2);
    if (boat && typeof P.setBoat === 'function') {
      P.setBoat(boat); step(2);
      pr = probe(() => keyAs('KeyY', 'z'));
      ok('in a boat: Z → warn „Vom Boot aus kannst du nicht zaubern.“', !!P.boat && pr.casts.length === 0 && pr.dMana === 0 && pr.notes.includes('warn:Vom Boot aus kannst du nicht zaubern.'), Object.assign({ boat: !!P.boat }, pr));
      P.setBoat(null); step(2);
      G.boats.remove(boat); step(1);
    } else ok('setup: boat spawned', false);
    G.debug.tp(sea.x + 3, sea.z + 3); step(4);
    pr = probe(() => keyAs('KeyU', 'u'));
    ok('swimming: U → warn „Im Wasser kannst du nicht zaubern.“', P.swimming && pr.casts.length === 0 && pr.dMana === 0 && pr.notes.includes('warn:Im Wasser kannst du nicht zaubern.'), Object.assign({ swimming: P.swimming }, pr));
  }
  home();
  // dead: silent, mana unchanged; respawn → full mana
  P.mana = 40;
  G.combat.damagePlayer(1e6); step(2);
  const m0 = P.mana, c0 = CASTS.length, n0 = NOTES.length;
  zuggy();
  INFO.dead = { dead: P.dead, casts: castIds(c0), notes: notesSince(n0), mana: [r2(m0), r2(P.mana)] };
  ok('dead: Z U G Y cast nothing, no spell note, mana unchanged (no regen while dead)', P.dead && castIds(c0).length === 0 && !NOTES.slice(n0).some((x) => /zaubern|Runenstab|bereit|Mana/.test(x.t)) && P.mana === m0, INFO.dead);
  await respawnClick(); step(3);
  INFO.respawn = { dead: P.dead, mana: r2(P.mana), max: P.maxMana() };
  ok('respawn: full mana (228)', !P.dead && near(P.mana, 228, 0.01), INFO.respawn);
  home(); clearWild(150); P.camYaw = YAW; step(2);
  // final fix: keys bound to other actions never yield a spell character (AZERTY: z = KeyW = forward; Dvorak: u = KeyF, y = KeyT)
  adv(1.3);
  pr = probe(() => { keyAs('KeyW', 'z'); keyAs('KeyF', 'u'); keyAs('KeyT', 'y'); keyAs('KeyE', 'g'); });
  INFO.azerty = pr;
  ok('final: AZERTY forward (KeyW → „z“), Dvorak KeyF „u“ / KeyT „y“, KeyE „g“: no cast, no note, mana unchanged', pr.casts.length === 0 && pr.dMana === 0 && !pr.notes.some((t) => /zaubern|bereit|Mana/.test(t)), pr);
  pr = probe(() => keyAs('KeyZ', 'w'));
  ok('final: AZERTY key at the Z position (KeyZ → „w“) casts slot 0 (bolt)', pr.casts.join() === 'bolt', pr);
  adv(1.3);
});

// ── 5. bolt (rank I, IV), lance (chill + slow), Supraleiter ─────────────────────────────────────────────────────
noCrit();
await sec('bolt/lance/supraleiter', async () => {
  adv(1.3); G.debug.manaFull();
  const L = G.craft.level, lv = LV();
  const boltI = 28 * 1.16 * 1.05 * lv;
  ok('formula: bolt rank I = 28 · 1.16 · 1.05 · 1.78 = 60.70 (spellValue)', L === 40 && near(M.spellValue('bolt', 'dmg', 1), boltI, 1e-6) && near(boltI, 60.7046, 1e-3), { L, sv: M.spellValue('bolt', 'dmg', 1), boltI });
  // bolt rank I on a 5000-hp boar
  const t1 = target(12);
  ok('setup: spellTarget boar at 12 m', !!t1 && near(hd(t1), 12, 2), t1 && r2(hd(t1)));
  if (t1) {
    const hp0 = t1.hp; keyAs('KeyY', 'z');
    INFO.boltI = { dmg: r2(hp0 - t1.hp), exp: r2(boltI), floats: FLOATS.slice(-3) };
    ok('bolt I hits the boar for exactly the formula damage', near(hp0 - t1.hp, boltI, 0.01), INFO.boltI);
    await fshot('g9-bolt-rank1-hit');
  }
  killPins();
  // lance → chill 5 s, slow 5 s at 0.5; damage 24 · 1 · 1.05 · lv; neighbour 2.5 m to the side for the Supraleiter burst
  adv(1.3); G.debug.manaFull();
  const t2 = target(12);
  let nb = null;
  if (t2) { const dx = (t2.pos.x - P.pos.x) / hd(t2), dz = (t2.pos.z - P.pos.z) / hd(t2); nb = mkC('boar', t2.pos.x + dz * 2.5, t2.pos.z - dx * 2.5); }
  ok('setup: target + neighbour 2.5 m beside it', !!t2 && !!nb, nb && r2(Math.hypot(nb.pos.x - t2.pos.x, nb.pos.z - t2.pos.z)));
  if (t2 && nb) {
    const lanceI = 24 * 1 * 1.05 * lv;
    const hp0 = t2.hp, nh0 = nb.hp;
    keyAs('KeyU', 'u');
    await fshot('g9-lance-flight');
    let k = 0; while (!(t2.chillT > 0) && k++ < 40) stepH(1);
    INFO.lance = { steps: k, dmg: r2(hp0 - t2.hp), exp: r2(lanceI), chillT: r2(t2.chillT), slowT: r2(t2.slowT), slowK: t2.slowK, speedMult: t2.speedMult(), nbHp: nb.hp - nh0 };
    ok('lance hits: damage 24 · 1.05 · 1.78 = 44.86', near(hp0 - t2.hp, lanceI, 0.01), INFO.lance);
    ok('lance: chillT ≈ 5, slowT ≈ 5, speedMult() 0.5, neighbour untouched', t2.chillT > 4.6 && t2.chillT <= 5 && t2.slowT > 4.6 && t2.slowT <= 5 && near(t2.speedMult(), 0.5, 1e-9) && nb.hp === nh0, INFO.lance);
    await fshot('g9-lance-chilled-boar');
    // Supraleiter: bolt on the chilled boar (after the GCD)
    stepH(16);
    const s0 = SUPER.length, f0 = FLOATS.length, hpA = t2.hp, nhA = nb.hp, slow0 = t2.slowT;
    keyAs('KeyY', 'z');
    const sup = SUPER[s0];
    const hit = boltI * 2.5;
    INFO.supra = { ev: SUPER.length - s0, evDmg: sup && r2(sup.dmg), dmg: r2(hpA - t2.hp), exp: r2(hit), nb: r2(nhA - nb.hp), nbExp: r2(hit * 0.5), chillT: t2.chillT, slowT: r2(t2.slowT), floats: FLOATS.slice(f0).map((f) => f.t + ' ' + f.c) };
    ok('Supraleiter: event fired once for the target', SUPER.length - s0 === 1 && sup && sup.c === t2, INFO.supra);
    ok('Supraleiter: damage = bolt × (1.5 + 1.0) = 151.76', near(hpA - t2.hp, hit, 0.01), INFO.supra);
    ok('Supraleiter: event payload dmg = the hit on the target (151.76), not the neighbour splash', near(sup && sup.dmg, hit, 0.01), INFO.supra);
    ok('Supraleiter: chill consumed, slow stays', t2.chillT === 0 && t2.slowT > 0 && t2.slowT <= slow0, INFO.supra);
    ok('Supraleiter: float „Supraleiter!“ (#bfe9ff) + crit number', INFO.supra.floats.some((f) => /^Supraleiter! #bfe9ff$/i.test(f)) && INFO.supra.floats.some((f) => f.startsWith(Math.round(hit) + '!')), INFO.supra.floats);
    ok('Supraleiter: neighbour within 4 m takes 50 % (75.88)', near(nhA - nb.hp, hit * 0.5, 0.01), INFO.supra);
    await fshot('g9-supraleiter');
    // final fix: 2 s Supraleiter immunity per creature — re-chilled at once, the next bolt is a normal hit (chill stays)
    stepH(16); keyAs('KeyU', 'u');
    let k2 = 0; while (!(t2.chillT > 0) && k2++ < 40) stepH(1);
    stepH(16);
    const s1 = SUPER.length, hpB = t2.hp;
    keyAs('KeyY', 'z');
    INFO.supraImm = { ev: SUPER.length - s1, dmg: r2(hpB - t2.hp), exp: r2(boltI), chillT: r2(t2.chillT), lanceSteps: k2 };
    ok('final: a second bolt < 2 s after a Supraleiter on the re-chilled boar → no combo, normal damage, chill kept', SUPER.length - s1 === 0 && near(hpB - t2.hp, boltI, 0.01) && t2.chillT > 0, INFO.supraImm);
    stepH(40);
    const s2 = SUPER.length;
    keyAs('KeyY', 'z');
    ok('final: after the 2 s immunity the chilled boar superconducts again', SUPER.length - s2 === 1, { ev: SUPER.length - s2, chillT: r2(t2.chillT) });
  }
  killPins();
  // final fix: a wall the player stands against shelters a creature behind it (aimHit tests built pieces from his chest)
  adv(1.3); G.debug.manaFull();
  {
    const fx = Math.sin(YAW), fz = Math.cos(YAW);
    P.camYaw = YAW; P.yaw = YAW; P.camPitch = 0.05; step(1);
    const wx = P.pos.x + fx * 1.2, wz = P.pos.z + fz * 1.2;
    const wall = typeof B._addPiece === 'function' ? B._addPiece('wall', wx, W.getHeight(wx, wz), wz, YAW) : null;
    const tb = mkC('boar', P.pos.x + fx * 8, P.pos.z + fz * 8);
    stepH(2);
    kd('KeyW', 'w'); advH(0.6); ku('KeyW', 'w'); stepH(2);
    const gap = (wx - P.pos.x) * fx + (wz - P.pos.z) * fz;
    const res = [];
    for (const off of [0, 0.15, -0.15]) {
      P.camYaw = YAW + off; P.camPitch = 0.05; stepH(1);
      const a = CB.aimHit(40, {});
      const hp0 = tb ? tb.hp : 0, c0 = CASTS.length;
      keyAs('KeyY', 'z'); stepH(1);
      res.push({ off, kind: a.kind, dist: r2(a.dist), cast: castIds(c0).join(), dmg: tb ? r2(hp0 - tb.hp) : null });
      advH(1.3);
    }
    P.camYaw = YAW; stepH(1);
    const hpC = tb ? tb.hp : 0, cc = CASTS.length;
    keyAs('KeyZ', 'y'); advH(0.5);                         // chain (slot 3)
    INFO.wall = { wall: !!wall, gap: r2(gap), res, chain: castIds(cc).join(), chainDmg: tb ? r2(hpC - tb.hp) : null };
    ok('final: setup — a wall 1.2 m ahead, the player walked into it (wall plane ≤ 0.7 m ahead), boar 8 m behind it', !!wall && !!tb && gap > 0 && gap < 0.75, INFO.wall);
    ok('final: hugging the wall, aimHit reports the wall (structure) and 3 bolts (yaw 0 / ±0.15) deal 0 to the boar behind it', res.length === 3 && res.every((r) => r.kind === 'structure' && r.cast === 'bolt' && r.dmg === 0), INFO.wall);
    ok('final: chain lightning through the wall: 0 damage', INFO.wall.chain === 'chain' && INFO.wall.chainDmg === 0, INFO.wall);
    if (wall && typeof B._removePiece === 'function') B._removePiece(wall);
    home(); P.camYaw = YAW; P.camPitch = 0.15; step(2);
  }
  killPins();
  // rank IV through rankUp (6 tomes): bolt IV damage, cost 16, ratio 64/28
  const ru = [M.rankUp('bolt'), M.rankUp('bolt'), M.rankUp('bolt')];
  INFO.rankUp = { ru, rank: M.spellRank('bolt'), tomes: G.inv.count('rune_tome') };
  ok('rankUp bolt ×3 → rank IV, 1 + 2 + 3 tomes consumed', ru.every((r) => r.ok) && M.spellRank('bolt') === 4 && G.inv.count('rune_tome') === 0, INFO.rankUp);
  adv(1.3); G.debug.manaFull();
  const t3 = target(12);
  if (t3) {
    const hp0 = t3.hp, c0 = CASTS.length; keyAs('KeyY', 'z');
    const d4 = hp0 - t3.hp, boltIV = 64 * 1.16 * 1.05 * lv;
    INFO.boltIV = { dmg: r2(d4), exp: r2(boltIV), ratio: d4 / boltI, cast: CASTS[c0] };
    ok('bolt IV: damage 64 · 1.16 · 1.05 · 1.78 = 138.75, ratio IV / I = 64 / 28', near(d4, boltIV, 0.01) && near(d4 / boltI, 64 / 28, 1e-4), INFO.boltIV);
    ok('bolt IV: rank 4 in the event, cost round(12 · 1.3) = 16 (mana 212)', CASTS[c0] && CASTS[c0].rank === 4 && near(CASTS[c0].mana, 228 - 16, 1e-6), CASTS[c0]);
    await fshot('g9-bolt-rank4-hit');
  }
  killPins();
});

// ── 6. chain: 4 boars 6 m apart (3 jumps), 5 with a Donner-Rune ─────────────────────────────────────────────────
await sec('chain', async () => {
  const lv = LV();
  const mkLine = (n) => {
    const t = target(12);
    if (!t) return [];
    const dx = (t.pos.x - P.pos.x) / hd(t), dz = (t.pos.z - P.pos.z) / hd(t);
    const out = [t];
    for (let i = 1; i < n; i++) { const c = mkC('boar', t.pos.x + dx * 6 * i, t.pos.z + dz * 6 * i); if (c) out.push(c); }
    stepH(2);
    return out;
  };
  const run = (boars) => {
    G.debug.manaFull(); M.cooldowns.chain = 0; adv(0.6);
    const hp0 = boars.map((c) => c.hp);
    const c0 = CASTS.length;
    keyAs('KeyZ', 'y');
    advH(0.6);
    return { cast: castIds(c0).join(), dmg: boars.map((c, i) => r2(hp0[i] - c.hp)) };
  };
  // without rune: jumps 3, falloff 0.8
  let boars = mkLine(5);
  ok('setup: 5 boars on a line, 6 m apart', boars.length === 5, boars.map((c) => r2(hd(c))));
  const d0 = 34 * 1.16 * 1.05 * lv;
  const exp = [0, 1, 2, 3].map((k) => d0 * Math.pow(0.8, k));
  let res = run(boars);
  INFO.chain3 = Object.assign({ exp: exp.map(r2), jumps: M.spellValue('chain', 'jumps') }, res);
  ok('chain (3 jumps): boars 1–4 hit with 73.71 · 0.8^k, boar 5 untouched', res.cast === 'chain' && M.spellValue('chain', 'jumps') === 3 &&
    exp.every((e, k) => near(res.dmg[k], e, 0.02)) && res.dmg[4] === 0, INFO.chain3);
  // the Donner-Rune: +1 jump, +10 % lightning
  const so = M.socket(0, 'rune_thunder', { free: true });
  INFO.socket = { so, sockets: M.staff && M.staff.sockets.slice(), jumps: M.stats.chainJumps, ld: r2(M.stats.lightningDmg), inv: G.inv.count('rune_thunder') };
  ok('socket rune_thunder (free): chainJumps 4, lightningDmg 1.26, rune consumed', so && so.ok && M.stats.chainJumps === 4 && near(M.stats.lightningDmg, 1.26, 1e-9) && G.inv.count('rune_thunder') === 0, INFO.socket);
  killPins();
  boars = mkLine(5);
  const d1 = 34 * 1.26 * 1.05 * lv;
  const exp5 = [0, 1, 2, 3, 4].map((k) => d1 * Math.pow(0.8, k));
  res = run(boars);
  INFO.chain4 = Object.assign({ exp: exp5.map(r2) }, res);
  ok('chain with Donner-Rune: all 5 boars hit with 80.07 · 0.8^k', res.cast === 'chain' && boars.length === 5 && exp5.every((e, k) => near(res.dmg[k], e, 0.02)), INFO.chain4);
  // screenshot: a fresh cast mid-sequence
  M.cooldowns.chain = 0; adv(0.6); G.debug.manaFull();
  aim3(boars[0].pos.x, boars[0].pos.y + 0.6, boars[0].pos.z);
  keyAs('KeyZ', 'y'); stepH(3);
  await fshot('g9-chain-5');
  advH(0.5);
  killPins();
});

// ── 7. heal + regen (out of combat 4/s, in combat 1.5/s, ×1.5 with Mana-Met drunk by LMB) ────────────────────────
await sec('heal/regen', async () => {
  adv(1); M.cooldowns.heal = 0;
  const lv = LV();
  P.hp = 10; P.stamina = 10;
  const c0 = CASTS.length;
  keyAs('KeyG', 'g');
  const hc = CASTS[c0] || {};
  INFO.heal = { cast: castIds(c0), hp: r2(hc.hp), st: r2(hc.st), maxHp: P.attr.maxHp, maxSt: P.attr.maxStamina, exp: r2(10 + 30 * lv) };
  ok('heal I (at the cast): hp 10 → 10 + 30 · 1.78 = 63.4 (final balance: base 30), stamina 10 → 50 (+ one frame of regen)', castIds(c0).join() === 'heal' && near(hc.hp, 10 + 30 * lv, 0.3) && near(hc.st, 50, 0.8) && hc.st >= 50, INFO.heal);
  await fshot('g9-heal');
  keep();
  // regen out of combat
  adv(9); keep();
  const inC0 = CB.inCombat();
  P.mana = 50; adv(2);
  const outOf = P.mana - 50;
  // in combat (hurt < 8 s)
  P.applyDamage(1); adv(0.3);
  const inC1 = CB.inCombat();
  P.mana = 50; adv(2);
  const inCmb = P.mana - 50;
  INFO.regen = { inC0, outOf: r2(outOf), inC1, inCmb: r2(inCmb), rate: [M.manaRegen(false), M.manaRegen(true)] };
  ok('regen: 4/s out of combat (+8 in 2 s)', !inC0 && near(outOf, 8, 0.2) && M.manaRegen(false) === 4, INFO.regen);
  ok('regen: 1.5/s in combat (+3 in 2 s)', inC1 && near(inCmb, 3, 0.2) && M.manaRegen(true) === 1.5, INFO.regen);
  // Mana-Met through the hotbar + LMB
  adv(9); keep();
  G.debug.give('mana_mead', 1);
  const sel = hotbarSelect('mana_mead');
  P.mana = 10;
  click(0); step(2);
  INFO.mead = { sel, mana: r2(P.mana), buff: G.craft.hasBuff('mana'), left: G.inv.count('mana_mead') };
  ok('Mana-Met by LMB: +60 mana (10 → ≈ 70), buff „mana“ on, item used', sel && near(P.mana, 70, 1.0) && G.craft.hasBuff('mana') && G.inv.count('mana_mead') === 0, INFO.mead);
  P.mana = 50; adv(2);
  INFO.meadRegen = { d: r2(P.mana - 50), rate: M.manaRegen(false) };
  ok('regen with Mana-Met: 6/s (+12 in 2 s)', near(P.mana - 50, 12, 0.25) && M.manaRegen(false) === 6, INFO.meadRegen);
  step(3);
  await shot('g9-hud-mana-buff');
  key('Digit1');
});

// ── 8. thunder ultimates: nova (inside / outside, knockback, stun), storm (≥ 2 strikes on 3 boars, zone ends) ─────
await sec('nova/storm', async () => {
  const lr = G.debug.learn(['th_static:3', 'th_reach:1', 'th_conduit:2', 'th_storm:3', 'th_nova', 'th_thunderer:2', 'th_reach:2', 'th_wrath:5', 'th_echo:3', 'th_swift:2', 'th_ragnarok']);
  M.setBar(1, 'nova'); M.setBar(2, 'storm'); step(1);
  INFO.learnB = { lr, spent: M.pointsSpentIn('thunder'), level: G.craft.level, bar: M.bar.slice(), ld: r2(M.stats.lightningDmg) };
  ok('thunder path to Ragnarök learned (31 in the tree), level 40, bar [bolt, nova, storm, chain]', lr && lr.ok && M.pointsSpentIn('thunder') === 31 && G.craft.level === 40 &&
    JSON.stringify(M.bar) === '["bolt","nova","storm","chain"]' && near(M.stats.lightningDmg, 1.3, 1e-9), INFO.learnB);
  const lv = LV();
  // nova: boar 4 m to the side (inside r 8), boar 12 m on the other side (outside)
  adv(1); G.debug.manaFull(); clearWild(60);
  const fx = Math.sin(YAW), fz = Math.cos(YAW);
  const bin = mkC('boar', P.pos.x + fz * 4, P.pos.z - fx * 4), bout = mkC('boar', P.pos.x - fz * 12, P.pos.z + fx * 12);
  stepH(2);
  const din = hd(bin), dout = hd(bout);
  const novaD = 40 * 1.3 * 1.05 * lv;
  const expIn = novaD * (1 - 0.5 * Math.min(1, din / 8));
  const h0 = bin.hp, ho = bout.hp, c0 = CASTS.length;
  kd('KeyU', 'u'); step(1);
  const kin = { kx: bin.kx, kz: bin.kz }, kout = { kx: bout.kx, kz: bout.kz }, stun = bin.stunT;
  const away = (bin.pos.x - P.pos.x) * kin.kx + (bin.pos.z - P.pos.z) * kin.kz;
  await fshot('g9-nova');
  ku('KeyU', 'u'); step(1);
  INFO.nova = { cast: castIds(c0), din: r2(din), dout: r2(dout), dmgIn: r2(h0 - bin.hp), exp: r2(expIn), dmgOut: ho - bout.hp, kin, kout, away: r2(away), stun: r2(stun), radius: M.spellValue('nova', 'radius') };
  ok('nova cast by U (radius 8)', castIds(c0).join() === 'nova' && M.spellValue('nova', 'radius') === 8, INFO.nova);
  ok('nova: boar at 4 m takes 97.19 · (1 − 0.5 · d/8)', near(h0 - bin.hp, expIn, 0.02), INFO.nova);
  ok('nova: boar inside pushed away from the player (kx/kz) and stunned ≥ 1.05 s (0.6 + Statische Fessel 0.45)', away > 0.5 && stun >= 1.04, INFO.nova);
  ok('nova: boar at 12 m untouched, no push', ho === bout.hp && kout.kx === 0 && kout.kz === 0, INFO.nova);
  killPins();
  // storm: 3 boars around a point 20 m away
  adv(1); G.debug.manaFull();
  const t = target(20);
  const s = [t];
  if (t) { const dx = (t.pos.x - P.pos.x) / hd(t), dz = (t.pos.z - P.pos.z) / hd(t); s.push(mkC('boar', t.pos.x + dz * 3.5, t.pos.z - dx * 3.5), mkC('boar', t.pos.x - dz * 3.5 + dx * 2, t.pos.z + dx * 3.5 + dz * 2)); }
  stepH(2);
  ok('setup: 3 storm boars', s.every((c) => !!c), s.length);
  if (s.every((c) => !!c)) {
    const stormD = M.spellValue('storm', 'dmg');
    ok('formula: storm strike 45 · 1.3 · 1.05 · 1.78 = 109.34, dur 7, radius 12', near(stormD, 45 * 1.3 * 1.05 * lv, 1e-6) && M.spellValue('storm', 'dur') === 7 && M.spellValue('storm', 'radius') === 12, stormD);
    const sh0 = SH.length, c1 = CASTS.length;
    keyAs('KeyG', 'g');
    ok('storm cast by G (cost 80, cd 90 · (1 − 0.24) = 68.4)', castIds(c1).join() === 'storm' && near(CASTS[c1].cd, 68.4, 1e-6) && near(CASTS[c1].mana, 228 - 80, 1e-6), CASTS[c1]);
    let shotDone = false;
    for (let i = 0; i < 240; i++) { stepH(1); if (!shotDone && i === 75) { P.camPitch = -0.3; step(1); holdAll(); await fshot('g9-storm'); shotDone = true; } }
    const direct = s.map((c) => SH.slice(sh0).filter((h) => h.c === c && near(h.dmg, stormD, 0.01)).length);
    const zones = Array.isArray(M._zones) ? M._zones.map((z) => z.active) : null;
    INFO.storm = { direct, zones, cloud: M._cloud && M._cloud.grp.visible, hpLoss: s.map((c) => r2(5000 - c.hp)) };
    ok('storm: ≥ 2 direct strikes on each of the 3 boars within 8 s', direct.every((n) => n >= 2), INFO.storm);
    ok('storm: zone and cloud gone after its 7 s', zones && zones.every((a) => !a) && !INFO.storm.cloud, INFO.storm);
  }
  P.camPitch = 0.1; step(1);
  killPins();
  // final fix: a lone target (boss) is struck by every storm bolt (the last-2 rule only spreads strikes over several)
  adv(1); G.debug.manaFull(); M.cooldowns.storm = 0;
  {
    const t = target(20);
    if (t) {
      const stormD = M.spellValue('storm', 'dmg'), sh0 = SH.length, c1 = CASTS.length;
      keyAs('KeyG', 'g');
      const Z = Array.isArray(M._zones) ? M._zones.find((z) => z.active && z.kind === 'storm') : null;
      for (let i = 0; i < 240; i++) stepH(1);
      const direct = SH.slice(sh0).filter((h) => h.c === t && near(h.dmg, stormD, 0.01)).length;
      INFO.stormLone = { cast: castIds(c1).join(), strikes: Z && Z.strikes, direct };
      ok('final: storm on a single boar — every strike hits it (direct = strikes ≥ 12)', INFO.stormLone.cast === 'storm' && !!Z && Z.strikes >= 12 && direct === Z.strikes, INFO.stormLone);
    } else ok('setup: lone storm target', false);
    killPins();
    // final fix: the caster's death ends ground zones (storm kept striking after the player died)
    adv(1); G.debug.manaFull(); M.cooldowns.storm = 0; adv(0.6);
    const c2 = CASTS.length;
    keyAs('KeyG', 'g'); stepH(3);
    const live = Array.isArray(M._zones) && M._zones.some((z) => z.active);
    G.combat.damagePlayer(1e6); step(2);
    INFO.stormDeath = { cast: castIds(c2).join(), live, dead: P.dead, after: Array.isArray(M._zones) ? M._zones.map((z) => z.active) : null, cloud: M._cloud && M._cloud.grp.visible };
    ok('final: storm active, the player dies → zone ended at once', INFO.stormDeath.cast === 'storm' && live && P.dead && INFO.stormDeath.after.every((a) => !a), INFO.stormDeath);
    await respawnClick(); step(3);
    P._spawnProt = 0; P.invulnerable = false;            // (setup: the frost section measures damage at once)
    home(); clearWild(150); P.camYaw = YAW; P.camPitch = 0.1; step(2);
  }
});

// ── 9. frost: respec, shield (absorb, overflow, Berstendes Eis), blizzard, avatar (armour, 3 lances) ──────────────
await sec('frost', async () => {
  G.debug.silver(2000);
  const sv0 = G.craft.silver;
  const rs = M.respec({ free: true });
  INFO.respec1 = { rs, silver: sv0 - G.craft.silver, talents: Object.keys(M.talents).length, bar: M.bar.slice(), bolt: M.spellRanks.bolt, respecs: M.respecs };
  ok('respec (free of the scholar distance): 100 Hacksilber, talents + bar cleared, bolt rank IV kept', rs && rs.ok && sv0 - G.craft.silver === 100 && INFO.respec1.talents === 0 &&
    M.bar.every((b) => b === null) && M.spellRanks.bolt === 4 && M.respecs === 1, INFO.respec1);
  const lr = G.debug.learn(['fr_lance', 'fr_bite:3', 'fr_precision:1', 'fr_rime:3', 'fr_shards:5', 'fr_shield', 'fr_shatter:2', 'fr_cold:5', 'fr_veins:3', 'fr_blizzard', 'fr_heart:3', 'fr_hail:2', 'fr_avatar']);
  INFO.learnC = { lr, bar: M.bar.slice(), level: G.craft.level, frostDmg: r2(M.stats.frostDmg), armorAdd: M.stats.armorAdd, shieldMult: M.stats.shieldMult, shieldExplode: M.stats.shieldExplode };
  ok('frost path to the avatar learned; bar auto-filled [lance, shield, blizzard, avatar]', lr && lr.ok && JSON.stringify(M.bar) === '["lance","shield","blizzard","avatar"]' && G.craft.level === 40, INFO.learnC);
  const lv = LV();
  const absorbMax = 60 * 1 * lv;
  // shield
  adv(1); G.debug.manaFull(); keep();
  const c0 = CASTS.length;
  keyAs('KeyU', 'u');
  INFO.shield = { cast: castIds(c0), absorb: r2(M.effects.shield.absorb), max: r2(M.effects.shield.max), exp: r2(absorbMax), left: M.effects.shield.left };
  ok('shield by U: absorb 60 · 1.78 = 106.8, 20 s', castIds(c0).join() === 'shield' && near(M.effects.shield.absorb, absorbMax, 1e-6) && near(M.effects.shield.left, 20, 0.1), INFO.shield);
  step(2); await fshot('g9-shield-bubble');
  const fx = Math.sin(YAW), fz = Math.cos(YAW);
  const wolf = mkC('wolf', P.pos.x + fx * 3, P.pos.z + fz * 3);
  if (wolf) {
    const hp0 = P.hp;
    const lost1 = CB.damagePlayer(30, wolf);
    INFO.shieldHit = { lost1, hp: [r2(hp0), r2(P.hp)], left: r2(M.effects.shield.absorb) };
    ok('wolf strike 30: hp unchanged, absorb 106.8 − 30 = 76.8 left', lost1 === 0 && P.hp === hp0 && near(M.effects.shield.absorb, absorbMax - 30, 1e-6), INFO.shieldHit);
    const wh0 = wolf.hp, dW = hd(wolf), hp1 = P.hp;
    const lost2 = CB.damagePlayer(absorbMax - 30 + 10, wolf);
    const expl = absorbMax * 1.0 * M.stats.frostDmg * 1.05 * (1 - 0.5 * Math.min(1, dW / 6));
    INFO.shieldBreak = { lost2: r2(lost2), hp: [r2(hp1), r2(P.hp)], shield: M.effects.shield.left, wolfDmg: r2(wh0 - wolf.hp), exp: r2(expl), d: r2(dW), chill: r2(wolf.chillT), slow: r2(wolf.slowT) };
    ok('overflow passes: 86.8 hit → 10 HP lost, shield broken', near(lost2, 10, 1e-6) && near(hp1 - P.hp, 10, 1e-6) && M.effects.shield.left === 0, INFO.shieldBreak);
    ok('Berstendes Eis (2/2): the break explodes on the wolf for 106.8 · 1.0 · 1.23 · 1.05 · falloff, chills + slows it', near(wh0 - wolf.hp, expl, 0.05) && wolf.chillT > 0 && wolf.slowT > 0, INFO.shieldBreak);
    step(2); await fshot('g9-shield-shatter');
  } else ok('setup: wolf spawned', false);
  killPins(); keep();
  // blizzard on a boar 15 m away: 2 ticks in 1.2 s, 10 · 1.23 · 1.05 · 1.78 each, chilled + slowed
  adv(1); G.debug.manaFull();
  const tb = target(15);
  if (tb) {
    const hp0 = tb.hp, c1 = CASTS.length;
    keyAs('KeyG', 'g');
    advH(1.1);
    const tick = 10 * M.stats.frostDmg * 1.05 * lv;
    INFO.blizzard = { cast: castIds(c1), dmg: r2(hp0 - tb.hp), tick: r2(tick), chill: r2(tb.chillT), slow: r2(tb.slowT), r: M.spellValue('blizzard', 'radius'), dur: M.spellValue('blizzard', 'dur') };
    ok('blizzard by G: 2 ticks of 22.99 in the first 1.1 s, boar chilled + slowed', castIds(c1).join() === 'blizzard' && near(hp0 - tb.hp, 2 * tick, 0.05) && tb.chillT > 0 && tb.slowT > 0, INFO.blizzard);
    P.camPitch = -0.1; step(1); holdAll();
    await fshot('g9-blizzard');
    advH(6);
    ok('blizzard zone ends (5 + 1 s Hagelsturm)', Array.isArray(M._zones) && M._zones.every((z) => !z.active), M._zones && M._zones.map((z) => z.active));
    P.camPitch = 0.1;
  }
  killPins(); keep();
  // avatar (v6 §23.4: iron_armor rebalanced 0.42 → 0.24): 100 dmg costs 76; with the avatar (0.24 · 1.5 + 0.1 = 0.46) only 54
  G.debug.give('iron_armor', 1);
  const eq = P.equipFromInventory(G.inv.firstIndexOf('iron_armor'));
  adv(0.5); keep();
  const base = CB.damagePlayer(100); keep();
  adv(1); G.debug.manaFull();
  const c2 = CASTS.length;
  keyAs('KeyZ', 'y');
  INFO.avatar = { eq, body: P.equip.body, base: r2(base), cast: castIds(c2), left: r2(M.effects.avatar.left), armor: r2(M.armorMod(0.24)) };
  ok('avatar by Y (QWERTZ): 15 + 3 s (Ymirs Herz)', castIds(c2).join() === 'avatar' && near(M.effects.avatar.left, 18, 0.15), INFO.avatar);
  const lostAv = CB.damagePlayer(100); keep();
  INFO.avatar.lostAv = r2(lostAv);
  ok('iron armour (0.24): 100 dmg → 76 lost; with the avatar armour 0.46 → 54 lost', eq && near(base, 76, 1e-6) && near(lostAv, 54, 1e-6) && near(M.armorMod(0.24), 0.46, 1e-9), INFO.avatar);
  step(2); await fshot('g9-avatar');
  // 3 lances within 0.9 s (no cooldown, no GCD, ≥ 0.4 s apart since the final balance fix), cost × 0.75: round(10 · 0.96 · 0.75) = 7
  P.camPitch = 0.05; step(1);
  const c3 = CASTS.length, m3 = P.mana;
  keyAs('KeyY', 'z'); adv(0.2); keyAs('KeyY', 'z');                 // the second one is still inside the 0.4 s gap → refused (silent)
  const early = CASTS.length - c3;
  adv(0.22); keyAs('KeyY', 'z'); adv(0.42); keyAs('KeyY', 'z');
  const ls = CASTS.slice(c3);
  INFO.avLances = { casts: ls.map((c) => c.id), manas: ls.map((c) => r2(c.mana)), m3: r2(m3), early };
  ok('avatar: lance gap 0.4 s — a lance 0.2 s after the first is refused, 3 lances within 0.9 s', early === 1 && ls.length === 3 && ls.every((c) => c.id === 'lance'), INFO.avLances);
  INFO.avLances.slotCost = M.slotState(0).cost;
  ok('avatar lances cost round(10 · 0.96 · 0.75) = 7 each (slotState cost 7; mana steps −7 + regen ≤ 1.8)', ls.length === 3 && INFO.avLances.slotCost === 7 && near(m3 - ls[0].mana, 7, 0.1) && near(ls[0].mana - ls[1].mana, 7, 1.8) && near(ls[1].mana - ls[2].mana, 7, 1.8), INFO.avLances);
  step(3); await fshot('g9-avatar-lances');
  P.unequip('body'); step(1);
});

// ── 10. spirit: respec, thorns (reflect 25 %, +4 mana, leech), wolves (transient), ravens ─────────────────────────
await sec('spirit', async () => {
  const sv0 = G.craft.silver;
  const rs = M.respec({ free: true });
  ok('2nd respec costs 300 Hacksilber', rs && rs.ok && sv0 - G.craft.silver === 300 && M.respecs === 2, { rs, paid: sv0 - G.craft.silver });
  adv(1);                                                    // avatar end look etc.
  const lr = G.debug.learn(['sp_heal', 'sp_soul:5', 'sp_bond:3', 'sp_bloom:1', 'sp_thorns', 'sp_renew:3', 'sp_bloom:2', 'sp_ancestors:2', 'sp_grove:5', 'sp_wolves', 'sp_fenrir:2', 'sp_valkyrie:3', 'sp_odin:2', 'sp_ravens']);
  INFO.learnD = { lr, bar: M.bar.slice(), level: G.craft.level, reflect: M.spellValue('thorns', 'reflect'), healPower: r2(M.stats.healPower) };
  ok('spirit path to the ravens learned; bar [heal, thorns, wolves, ravens]', lr && lr.ok && JSON.stringify(M.bar) === '["heal","thorns","wolves","ravens"]' && G.craft.level === 40, INFO.learnD);
  const lv = LV();
  // thorns
  adv(1); G.debug.manaFull(); keep();
  let c0 = CASTS.length;
  keyAs('KeyU', 'u');
  ok('thorns by U: 20 s, reflect 0.25', castIds(c0).join() === 'thorns' && near(M.effects.thorns.left, 20, 0.15) && near(M.spellValue('thorns', 'reflect'), 0.25, 1e-9), { casts: castIds(c0), left: M.effects.thorns.left });
  const fx = Math.sin(YAW), fz = Math.cos(YAW);
  const wolf = mkC('wolf', P.pos.x + fx * 2.5, P.pos.z + fz * 2.5);
  if (wolf) {
    P.hp = 50; P.mana = 50;
    const wh0 = wolf.hp;
    const lost = CB.damagePlayer(20, wolf);
    INFO.thorns = { lost: r2(lost), wolf: r2(wh0 - wolf.hp), hp: r2(P.hp), mana: r2(P.mana) };
    ok('thorns: 20 hit → wolf takes 5 (25 %), player net 50 − 20 + 2.5 = 32.5, mana +4', near(lost, 20, 1e-6) && near(wh0 - wolf.hp, 5, 1e-6) && near(P.hp, 32.5, 1e-6) && near(P.mana, 54, 1e-6), INFO.thorns);
    // final fix: source-less damage (no creature) gives no thorns mana
    const mN = P.mana;
    CB.damagePlayer(10, null);
    ok('final: thorns — a hit without a creature source gives no mana', near(P.mana, mN, 1e-6), { before: r2(mN), after: r2(P.mana) });
    keep();
    step(2); holdAll();
    await fshot('g9-thorns');
  } else ok('setup: wolf spawned', false);
  killPins(); keep();
  // wolves: 2 transient spirit wolves, not tamed / saved; life 25 s
  adv(1); G.debug.manaFull();
  const tl0 = CR.tamedList().length;
  c0 = CASTS.length;
  keyAs('KeyG', 'g'); step(2);
  const sw = typeof CR.spiritWolves === 'function' ? CR.spiritWolves().slice() : [];
  const inList = CR.list.filter((c) => c.transient && c.alive !== false);
  const ser = CR.serialize();
  const life = M.spellValue('wolves', 'dur');
  INFO.wolves = { cast: castIds(c0), sw: sw.length, inList: inList.length, names: inList.map((c) => c.name || (c.displayName && c.displayName())), tamed: [tl0, CR.tamedList().length],
    serTamed: ser.tamed.length, life, lifeT: sw.map((c) => r2(c.lifeT)), power: r2(M.spellValue('wolves', 'power')), eff: M.activeEffects().map((e) => e.id) };
  ok('wolves by G: 2 transient spirit wolves in list', castIds(c0).join() === 'wolves' && sw.length === 2 && inList.length === 2 && sw.every((c) => c.transient && c.tamed), INFO.wolves);
  ok('spirit wolves are not in tamedList() nor in serialize().tamed', CR.tamedList().length === tl0 && !CR.tamedList().some((c) => c.transient) && ser.tamed.length === tl0, INFO.wolves);
  ok('wolves life 25 s, effect badge „wolves“', life === 25 && sw.every((c) => c.lifeT > 24 && c.lifeT <= 25) && INFO.wolves.eff.includes('wolves'), INFO.wolves);
  P.camYaw = YAW + Math.PI; P.camPitch = 0.3; step(2);
  await fshot('g9-spirit-wolves');
  const saved = G.save.saveSlot(3);
  ok('save slot 3 mid-summon', saved === true);
  wait(26);
  INFO.wolvesGone = { sw: CR.spiritWolves().length, inList: CR.list.filter((c) => c.transient && c.alive !== false).length };
  ok('spirit wolves gone after life + 1 s', INFO.wolvesGone.sw === 0 && INFO.wolvesGone.inList === 0, INFO.wolvesGone);
  const ld = G.save.loadSlot(3); step(3);
  INFO.wolvesLoad = { ld, sw: CR.spiritWolves().length, inList: CR.list.filter((c) => c.transient).length, bar: M.bar.slice() };
  ok('the mid-summon save loads without spirit wolves (magic state kept)', ld === true && INFO.wolvesLoad.sw === 0 && INFO.wolvesLoad.inList === 0 && JSON.stringify(M.bar) === '["heal","thorns","wolves","ravens"]', INFO.wolvesLoad);
  G.save.deleteSlot(3);
  home(); clearWild(100); P.camYaw = YAW; P.camPitch = 0.1; step(2);
  // ravens: 5 ravens, a hostile boar damaged within 3 s, player healed, all hidden after 18 + 3 s
  M.cooldowns.ravens = 0; adv(1); G.debug.manaFull();
  const boar = CR.spawn('boar', P.pos.x + fx * 8, P.pos.z + fz * 8, { level: 1 });
  if (boar) { boar.maxHp = boar.hp = 5000; boar.target = 'player'; boar.state = 'chase'; }
  P.hp = 40;
  const ph0 = PHEAL.length, sh0 = SH.length;
  c0 = CASTS.length;
  keyAs('KeyZ', 'y');
  const heal = M.spellValue('ravens', 'heal');
  const ravensVis = () => (Array.isArray(M._ravens) ? M._ravens.filter((r) => r.grp && r.grp.visible).length : -1);
  step(10);
  const nVis = ravensVis();
  await fshot('g9-ravens');
  const camD = [], cam = G.camera;
  for (let i = 0; i < 80; i++) {
    step(1); if (boar) { boar.target = 'player'; if (boar.state !== 'attack') boar.state = 'chase'; }
    for (const R of M._ravens || []) if (R.grp && R.grp.visible && R.mode === 0) camD.push(R.grp.position.distanceTo(cam.position));
  }
  INFO.ravenCam = { n: camD.length, min: camD.length ? r2(Math.min(...camD)) : null, mean: camD.length ? r2(camD.reduce((a, b) => a + b, 0) / camD.length) : null, player: r2(Math.hypot(P.pos.x - cam.position.x, P.pos.z - cam.position.z)) };
  ok('final: orbiting ravens stay clear of the camera (visible ones ≥ 1.8 m away, on average farther than the player)', camD.length > 50 && Math.min(...camD) >= 1.8 && INFO.ravenCam.mean > INFO.ravenCam.player, INFO.ravenCam);
  const pecks = SH.slice(sh0).filter((h) => h.c === boar && h.elem === 'nature').length;
  const heals = PHEAL.slice(ph0);
  INFO.ravens = { cast: castIds(c0), nVis, n: M.effects.ravens.n, dur: M.spellValue('ravens', 'dur'), heal: r2(heal), boarDmg: boar && r2(5000 - boar.hp), pecks, heals: heals.length, healSum: r2(heals.reduce((a, b) => a + b, 0)), eff: M.activeEffects().map((e) => e.id) };
  ok('ravens by Y (QWERTZ): 5 raven models visible, effect 21 s (18 + Walkürenruf 3)', castIds(c0).join() === 'ravens' && nVis === 5 && M.effects.ravens.n === 5 && M.spellValue('ravens', 'dur') === 21, INFO.ravens);
  ok('ravens: the hostile boar is pecked within 3 s (nature hits)', !!boar && pecks >= 1 && 5000 - boar.hp > 0, INFO.ravens);
  ok('ravens heal the player every 0.5 s: 2 · 1.3 · 1.29 · 1.78 = 5.97 /s (final balance: base 2)', near(heal, 2 * 1.3 * 1.29 * lv, 0.01) && heals.filter((h) => near(h, heal * 0.5, 1e-6)).length >= 5, INFO.ravens);
  await fshot('g9-ravens-attack');
  step(2); await shot('g9-hud-effects');
  if (boar && boar.alive !== false) CR.damage(boar, 1e9, {});
  wait(19); step(10);
  INFO.ravensEnd = { vis: ravensVis(), left: M.effects.ravens.left, eff: M.activeEffects().map((e) => e.id) };
  ok('ravens: all hidden after the effect', INFO.ravensEnd.vis === 0 && M.effects.ravens.left === 0 && !INFO.ravensEnd.eff.includes('ravens'), INFO.ravensEnd);
  // v6 (§23.11): every spell casts from every mount — self buffs too (Frostschild / Dornen-Aura protect the mount via H1/H3)
  {
    const horse = G.debug.tame('horse', 3, 0); step(2);
    if (horse) { horse.saddled = true; CR.mount(horse); step(3); }
    M.cooldowns.thorns = 0; M.cooldowns.heal = 0; adv(0.6);
    const pr = probe(() => keyAs('KeyU', 'u'));
    INFO.mounted = Object.assign({ mount: !!P.mount, thorns: r2(M.effects.thorns.left) }, pr);
    ok('v6: mounted → Dornen-Aura casts from the saddle (mana spent, no „Im Sattel …“ refusal)', !!P.mount && pr.casts.join() === 'thorns' && pr.dMana < 0 && !pr.notes.some((n) => /Im Sattel/.test(n)) && M.effects.thorns.left > 0, INFO.mounted);
    adv(0.6);                                                     // past the 0.5 s GCD of the aura
    const pr2 = probe(() => keyAs('KeyY', 'z'));
    ok('v6: mounted → Heilende Runen casts too', !!P.mount && pr2.casts.join() === 'heal', pr2);
    if (P.mount) { CR.dismount(); step(3); }
  }
});
rndBack();

ok('scene light count unchanged', lights() === L0, [L0, lights()]);
ok('no console errors / warnings', errs.length === 0, errs.slice(0, 6));
INFO.notes = NOTES.slice(-16).map((n) => n.k + ':' + n.t);
// the runner's stdout pipe truncates very large reports: keep only a compact INFO (failures carry their own info)
for (const k of Object.keys(INFO)) if (!['spot', 'yaw', 'storm', 'regen', 'meadRegen', 'nova', 'chain3', 'chain4', 'avatar', 'avLances', 'ravens', 'notes', 'shots'].includes(k)) delete INFO[k];
return done();
