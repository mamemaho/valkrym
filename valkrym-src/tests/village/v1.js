// v1. Kattegat-Außenposten – NPCs and quest stone reached on foot with [E]; every village menu driven by mouse clicks only;
// pointer lock released on open and requested again on close; wallet, trade maths, tavern services, buffs, captain, quests.
adv(1);
const U = G.ui, S = G.state, C = G.craft, W = G.world, V = W.village;
const vis = (id) => { const el = typeof id === 'string' ? document.getElementById(id) : id; if (!el) return false; const cs = getComputedStyle(el); return !el.classList.contains('ui-hidden') && cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > 0.05 && el.getClientRects().length > 0; };
const clean = () => !S.menuOpen && !S.paused && U.modal === null && !U.pauseOpen;
const label = () => (P.interactTarget && P.interactTarget.label) || '';
const q1 = (sel) => document.querySelector(sel);
const qa = (sel) => Array.from(document.querySelectorAll(sel));
const settle = async () => { step(6); await frames(2); step(2); };
// click a real button; a missing one is a failed assertion, not a crash
const clk = async (sel, what) => { const el = typeof sel === 'string' ? q1(sel) : sel; ok('button present: ' + (what || sel), !!el && !el.disabled, typeof sel === 'string' ? sel : (el && el.outerHTML.slice(0, 120))); if (el && !el.disabled) { el.click(); await settle(); return true; } return false; };
const SOUNDS = [];
{ const orig = G.audio.play.bind(G.audio); G.audio.play = (n, o) => { SOUNDS.push(n); return orig(n, o); }; }
const LK = { req: 0, exit: 0 };
{ const r = G.input.requestLock.bind(G.input), e = G.input.exitLock.bind(G.input);
  G.input.requestLock = () => { LK.req++; return r(); }; G.input.exitLock = () => { LK.exit++; return e(); }; }

ok('village data present', !!V && V.npcs && V.npcs.length === 4 && ['smith', 'stable', 'inn', 'captain'].every((id) => V.npcs.some((n) => n.id === id)) && !!V.questStone, V && V.npcs && V.npcs.map((n) => n.id));
ok('wallet API present', typeof C.silver === 'number' && typeof C.buy === 'function' && typeof C.sell === 'function' && Array.isArray(C.quests) && C.quests.length === 3);
G.debug.setTime(0.45);
G.debug.village('square'); step(3); clearWild(200);
G.debug.silver(5000);
const silver0 = C.silver;
ok('debug.silver fills the purse', silver0 >= 5000, silver0);

// ── quest tracker + wallet in the inventory tab ─────────────────────────────────────────────────────────────────
ok('quest tracker visible on the HUD', vis('hud-quests') && qa('#hud-quests .quest-line, #hud-quests li, #hud-quests > div > div').length >= 3 || vis('hud-quests') && /\d+\s*\/\s*\d+/.test(q1('#hud-quests').textContent), q1('#hud-quests') && q1('#hud-quests').textContent.slice(0, 200));
key('Tab'); await settle();
{ const w = q1('#view-inventory .wallet') || q1('#ui-modal .wallet');
  ok('inventory tab shows the wallet', !!w && vis(w) && /Gold|Hacksilber|\d/.test(w.textContent), w && w.textContent.trim().slice(0, 80)); }
ok('quest tracker hidden while a modal is open', !vis('hud-quests'));
await shot('v1-inventory-wallet');
key('Escape'); step(2);
ok('Tab menu closed', clean());

// ── every NPC by walking up + E ─────────────────────────────────────────────────────────────────────────────────
const KIND = { smith: 'trader', stable: 'trader', inn: 'tavern', captain: 'captain' };
const RE = { smith: /Waffenschmied/, stable: /Stallmeister/, inn: /Tavernenwirt/, captain: /Kapitän/ };
let k = 0;
for (const id of ['smith', 'stable', 'inn', 'captain']) {
  const at = G.debug.village(id); step(4);
  ok(id + ': debug.village stands in front of him', !!at && !P.swimming, at && [at.x, at.y, at.z].map((v) => +(+v).toFixed(1)));
  ok(id + ': [E] prompt names him', label().startsWith('[E]') && RE[id].test(label()), label());
  const e0 = LK.exit, r0 = LK.req;
  key('KeyE'); await settle();
  ok(id + ': E opens the ' + KIND[id] + ' view', U.modal === KIND[id] && S.menuOpen && vis('view-' + KIND[id]) && !S.paused, { modal: U.modal });
  ok(id + ': pointer lock released on open', LK.exit > e0, LK);
  ok(id + ': gameplay input gated', G.input.gameplay() === false);
  ok(id + ': prompt hidden while the menu is open', !vis('hud-prompt') && !vis('prompt'));
  await shot('v1-' + id);
  if (k++ % 2) { const c = q1('#ui-close'); if (c) { c.click(); step(2); } } else key('Escape');
  step(2);
  ok(id + ': closes (Escape / close button) and requests pointer lock again', clean() && LK.req > r0, { modal: U.modal, LK });
}

// ── smith: sell 1, sell all, buy, unaffordable ─────────────────────────────────────────────────────────────────
G.debug.village('smith'); step(3);
G.debug.give('iron_ore', 10); G.debug.give('wolf_pelt', 2);
key('KeyE'); await settle();
{ const s0 = C.silver, ore0 = G.inv.count('iron_ore'), price = C.sellPrice ? C.sellPrice('smith', 'iron_ore') : 3;
  ok('smith lists iron ore for sale', !!q1('#view-trader button[data-act="sell"][data-item="iron_ore"]'));
  await clk('#view-trader button[data-act="sell"][data-item="iron_ore"]');
  ok('sell 1× iron ore by click', G.inv.count('iron_ore') === ore0 - 1 && C.silver === s0 + price, { ore: G.inv.count('iron_ore'), silver: C.silver - s0, price });
  await clk('#view-trader button[data-act="sell-all"][data-item="iron_ore"]');
  ok('sell all iron ore by click', G.inv.count('iron_ore') === 0 && C.silver === s0 + price * ore0, { silver: C.silver - s0 });
  ok('wallet display in the trader view', !!q1('#view-trader .wallet') && vis(q1('#view-trader .wallet')));
  // buy the first affordable, buyable offer
  const btn = qa('#view-trader button[data-act="buy"]').find((x) => !x.disabled);
  const oid = btn && btn.getAttribute('data-offer'); const off = oid && C.offer('smith', oid);
  const s1 = C.silver, have = off ? Object.fromEntries(Object.keys(off.give).map((id) => [id, G.inv.count(id)])) : {};
  await clk(btn, 'first affordable smith offer');
  ok('buy by click: paid and received', !!off && C.silver === s1 - off.price && Object.keys(off.give).every((id) => G.inv.count(id) === have[id] + off.give[id]), { oid, price: off && off.price, paid: s1 - C.silver });
  ok('coin sound on trade', SOUNDS.includes('coin'));
  G.debug.silver(-1e9); await settle(); await settle();
  const enabled = qa('#view-trader button[data-act="buy"]').filter((x) => !x.disabled).length;
  ok('empty purse: every buy button disabled', C.silver === 0 && enabled === 0, { silver: C.silver, enabled });
  const fb = C.buy('smith', oid);
  ok('buy() refuses without money and takes nothing', fb && fb.ok === false && C.silver === 0, fb);
  G.debug.silver(5000); await settle();
}
key('Escape'); step(2);

// ── stablemaster: sells meat, buys a saddle ────────────────────────────────────────────────────────────────────
G.debug.village('stable'); step(3); G.debug.give('raw_meat', 5);
key('KeyE'); await settle();
{ const s0 = C.silver; const b = q1('#view-trader button[data-act="sell-all"][data-item="raw_meat"]') || q1('#view-trader button[data-act="sell"][data-item="raw_meat"]');
  await clk(b, 'sell raw meat');
  ok('stablemaster buys raw meat', C.silver > s0 && G.inv.count('raw_meat') < 5, { gain: C.silver - s0 });
  const sb = q1('#view-trader button[data-act="buy"][data-offer*="saddle"]') || qa('#view-trader button[data-act="buy"]').find((x) => /saddle/.test(x.getAttribute('data-offer')));
  const n0 = G.inv.count('horse_saddle') + G.inv.count('bear_saddle') + G.inv.count('mammoth_saddle');
  await clk(sb, 'saddle offer');
  ok('stablemaster sells a saddle', G.inv.count('horse_saddle') + G.inv.count('bear_saddle') + G.inv.count('mammoth_saddle') === n0 + 1, sb && sb.getAttribute('data-offer'));
}
key('Escape'); step(2);

// ── tavern: rest, sleep, rumour, berserker mead ────────────────────────────────────────────────────────────────
G.debug.village('inn'); step(3);
key('KeyE'); await settle();
{ P.hp = 25; P.stamina = 10; P.hunger = 15; P.thirst = 12; const s0 = C.silver;
  await clk('#view-tavern button[data-act="tavern-rest"]');
  ok('tavern rest refills hp / stamina / hunger / thirst and costs silver', P.hp >= P.attr.maxHp - 0.5 && P.stamina >= P.attr.maxStamina - 1 && P.hunger >= 99 && P.thirst >= 99 && C.silver < s0, { hp: P.hp, st: P.stamina, hu: P.hunger, th: P.thirst, cost: s0 - C.silver });
  G.debug.setTime(0.9); const d0 = W.day; step(1);
  await clk('#view-tavern button[data-act="tavern-sleep"]');
  ok('sleep until the morning', W.day === d0 + 1 && W.time > 0.2 && W.time < 0.35, { day: [d0, W.day], t: W.time });
  await clk('#view-tavern button[data-act="tavern-rumor"]');
  const rt = G.creatures.rumorTarget && G.creatures.rumorTarget();
  ok('rumour reveals a living alpha beast', !!rt && rt.alpha === true && rt.alive !== false, rt && { sp: rt.species, x: Math.round(rt.pos.x), z: Math.round(rt.pos.z) });
  ok('rumour text shown in the tavern', /Alpha|gesichtet|Spur|Gerücht/i.test(q1('#view-tavern').textContent));
  const mb = q1('#view-tavern button[data-act="buy"][data-offer*="berserker"]') || qa('#view-tavern button[data-act="buy"]').find((x) => /berserker/.test(x.getAttribute('data-offer')));
  await clk(mb, 'berserker mead offer');
  ok('berserker mead bought in the tavern', G.inv.count('berserker_mead') >= 1);
  await shot('v1-tavern-after');
}
key('Escape'); step(2);
G.debug.setTime(0.45);
P.hunger = 100; P.thirst = 100; P.hp = P.attr.maxHp;
ok('berserker mead drinkable when full and healthy', P.consumeItem('berserker_mead') === true && C.buffLeft('berserker') > 250, C.buffLeft('berserker'));
ok('melee buff active', C.meleeBuffMult() > 1.2);
adv(1); await frames(2);
ok('buff badge on the HUD', vis('hud-buffs') && /Berserker/i.test(q1('#hud-buffs').textContent) && /\d+:\d\d/.test(q1('#hud-buffs').textContent), q1('#hud-buffs') && q1('#hud-buffs').textContent.trim().slice(0, 80));
adv(1); G.debug.give('skald_stew', 1); P.hunger = 40;
ok('skald stew: slower hunger', P.consumeItem('skald_stew') && C.survivalDrainMult() < 1);
{ const h0 = P.hunger; adv(60); const slow = h0 - P.hunger;
  ok('hunger drains at most at half speed under the stew', slow > 0 && slow < 4.2, slow); }
await shot('v1-hud-buffs');

// ── captain ───────────────────────────────────────────────────────────────────────────────────────────────────
G.debug.village('captain'); step(4);
ok('captain stands on the pier', Math.abs(P.pos.y - (Array.isArray(V.pier) ? V.pier[0].deck : V.pier.deck)) < 0.4 && !P.swimming, P.pos.y);
key('KeyE'); await settle();
{ const cards = qa('#view-captain .voyage[data-voyage]');
  ok('captain lists three voyages', cards.length === 3 && ['mist_isles', 'ice_fjords', 'asgard_coast'].every((v) => cards.some((c) => c.getAttribute('data-voyage') === v)), cards.map((c) => c.getAttribute('data-voyage')));
  ok('voyages marked as in preparation', /In Vorbereitung – Schiffe werden für die große Überfahrt ausgerüstet/.test(q1('#view-captain').textContent));
  ok('prices in Goldmünzen shown', /Goldm/.test(q1('#view-captain').textContent));
  const s0 = C.silver, n0 = NOTES.length;
  await clk('#view-captain button[data-act="voyage"]');
  ok('booking a voyage explains it is not possible yet, costs nothing', C.silver === s0 && NOTES.slice(n0).some((n) => /Vorbereitung/.test(n.t)) && U.modal === 'captain', NOTES.slice(n0).map((n) => n.t));
}
key('Escape'); step(2);

// ── quest stone: claim through E, then through the claim button ───────────────────────────────────────────────
G.debug.village('stone'); step(4);
ok('quest stone prompt', /^\[E\] Queststein/.test(label()), label());
const uid0 = C.quests[0].uid, s0 = C.silver, xp0 = C.xp, lv0 = C.level;
G.debug.quest(0); step(3);
ok('quest ready → prompt offers the reward', C.questsReady() >= 1 && /Belohnung/.test(label()), label());
SOUNDS.length = 0;
key('KeyE'); await settle();
ok('E at the stone hands in: silver + XP, war horn, new quest in the slot', C.silver > s0 && (C.xp > xp0 || C.level > lv0) && SOUNDS.includes('horn') && C.quests[0].uid !== uid0 && C.quests[0].cat === 'hunt', { gain: C.silver - s0, horn: SOUNDS.includes('horn') });
ok('quest view opened with three cards', U.modal === 'quests' && qa('#view-quests .quest[data-quest]').length === 3);
G.debug.quest(1); await settle(); await settle();
{ const cb = q1('#view-quests button[data-act="quest-claim"]'); const uid1 = C.quests[1].uid, s1 = C.silver;
  await clk(cb, 'quest-claim');
  ok('claim button hands in the gather order', !!cb && C.quests[1].uid !== uid1 && C.silver > s1 && C.quests[1].cat === 'gather', { cb: !!cb, gain: C.silver - s1 }); }
await shot('v1-quests');
key('Escape'); step(2);
ok('tracker shows three orders again', vis('hud-quests') && C.quests.length === 3);

// ── death while a village menu is open closes it ──────────────────────────────────────────────────────────────
G.debug.village('inn'); step(3); key('KeyE'); await settle();
P.applyDamage(1e6); step(3);
ok('death closes the tavern menu', U.modal === null && P.dead);
await respawnClick(); step(5);
ok('respawned through the death screen button', !P.dead && !S.paused);
await frames(2);
return done({ silverEnd: C.silver });
