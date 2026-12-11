// G13 — v6 mining, smelting & crafting (CONTRACT §23.21 g13, §23.4–§23.6, §23.12, §23.15).
// Real player paths: engrams unlocked by clicks in the Engramme tab (Tab + tab click), stations placed through build mode
// (B + RMB), crafting by E at the station + recipe row click + „Herstellen“ click, mining by hotbar digit + LMB swings,
// pick tooltips by mouseover on the inventory slot. G.debug only for setup (levels, materials, teleports to a vein).
adv(1);
const W = G.world, UI = G.ui, S = G.state, C = G.craft, B = G.building;
const r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000;
const q1 = (sel) => document.querySelector(sel);
const qa = (sel) => Array.from(document.querySelectorAll(sel));
const vis = (el) => { el = typeof el === 'string' ? q1(el) : el; if (!el) return false; const cs = getComputedStyle(el); return !el.classList.contains('ui-hidden') && cs.display !== 'none' && cs.visibility !== 'hidden' && el.getClientRects().length > 0; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const lights = () => { let n = 0; G.scene.traverse((o) => { if (o.isLight) n++; }); return n; };
const L0 = lights();
const errs = [];
{ const oe = console.error, ow = console.warn; console.error = (...a) => { errs.push('E ' + a.map(String).join(' ').slice(0, 300)); oe.apply(console, a); }; console.warn = (...a) => { errs.push('W ' + a.map(String).join(' ').slice(0, 300)); ow.apply(console, a); }; }
const SND = [];
{ const o = G.audio.play.bind(G.audio); G.audio.play = (n, op) => { SND.push(n); return o(n, op); }; }
const FLOATS = [];
if (typeof UI.floatText === 'function') { const o = UI.floatText.bind(UI); UI.floatText = (pos, text, color) => { FLOATS.push({ t: String(text), c: color }); return o(pos, text, color); }; }
// observe (not replace) the world's node damage: per-hit applied damage, yield multiplier, tier, drops, gems
const DN = [];
{ const o = W.damageNode.bind(W); W.damageNode = function (node, dmg, tool, ym, tier) { const hp0 = node ? node.hp : 0; const r = o(node, dmg, tool, ym, tier); DN.push({ node, type: node && node.type, dmg, tool, ym, tier, applied: hp0 - (node ? node.hp : 0), eff: !!(r && r.effective), tierLow: r ? r.tierLow : 0, destroyed: !!(r && r.destroyed), gems: r && r.gems ? r.gems.slice() : [], drops: r && r.drops ? r.drops.map((d) => ({ id: d.id, count: d.count })) : [] }); return r; }; }
const XPSUM = { v: 0 };
{ const o = C.addXP.bind(C); C.addXP = (n, ...a) => { XPSUM.v += +n || 0; return o(n, ...a); }; }
const notesSince = (n) => NOTES.slice(n).map((x) => x.k + ':' + x.t);
const chk = (name, cond, info) => ok(name, cond, info === undefined ? undefined : (typeof info === 'string' ? info : JSON.stringify(info)).slice(0, 400));
const sec = async (name, fn) => { INFO.sectionNow = name; try { await fn(); } catch (e) { chk('section ' + name + ' ran without exception', false, String(e && e.stack || e).slice(0, 700)); } closeAll(); };
const closeAll = () => { for (let i = 0; i < 4 && (UI.modal !== null || S.menuOpen); i++) { key('Escape'); step(2); } if (B.active) key('KeyB'); };
const keep = () => { if (!P.dead) { P.hp = P.attr.maxHp; P.hunger = 100; P.thirst = 100; P.stamina = P.attr.maxStamina; if ('temp' in P && typeof P.temp === 'number') P.temp = Math.max(P.temp, 20); } };
const openMenuTab = async (tab) => { if (!S.menuOpen) { key('Tab'); step(3); } const t = q1('#ui-tabs [data-tab="' + tab + '"]'); if (t) { t.click(); step(4); } await frames(2); step(2); return UI.modal !== null && vis('#view-' + tab); };
const shotUI = async (name) => { await sleep(380); await shot('g13-' + name); SHOTS_TAKEN.push(name); };
const SHOTS_TAKEN = []; INFO.shots = SHOTS_TAKEN;
const sameCost = (a, b) => { const ka = Object.keys(a || {}), kb = Object.keys(b || {}); return ka.length === kb.length && ka.every((k) => a[k] === b[k]); };

// The data tables live in the game's module scope (not reachable from a test): read the literal tables from the page's
// module script (brace matching, strings / comments skipped) and evaluate them as plain object literals.
const SRC = Array.from(document.scripts).map((s) => s.textContent || '').join('\n');
const lit = (name) => {
  const i = SRC.indexOf('\nconst ' + name + ' = ');
  if (i < 0) return null;
  let j = SRC.indexOf('=', i) + 1;
  while (SRC[j] === ' ') j++;
  const open = SRC[j], close = open === '{' ? '}' : ']';
  let d = 0, k = j;
  for (; k < SRC.length; k++) {
    const ch = SRC[k];
    if (ch === "'" || ch === '"' || ch === '`') { for (k++; k < SRC.length && SRC[k] !== ch; k++) if (SRC[k] === '\\') k++; continue; }
    if (ch === '/' && SRC[k + 1] === '/') { while (k < SRC.length && SRC[k] !== '\n') k++; continue; }
    if (ch === open) d++;
    else if (ch === close) { d--; if (d === 0) break; }
  }
  try { return new Function('return (' + SRC.slice(j, k + 1) + ');')(); } catch (e) { INFO['litErr_' + name] = String(e).slice(0, 200); return null; }
};
const ITEMS = lit('ITEMS') || {}, RECIPES = lit('RECIPES') || {}, ENGRAMS = lit('ENGRAMS') || {}, ERAS = lit('ERAS') || [], ORES = lit('ORES') || {};
const GEMS = ['gem_ruby', 'gem_sapphire', 'gem_emerald'], LEGENDARY = ['helm_jarl', 'cloak_valkyrie', 'shield_yggdrasil', 'talisman_odin'];
const PICK_NAMES = { 1: 'Spitzhacke', 2: 'Bronzespitzhacke', 3: 'Eisenspitzhacke', 4: 'Stahlspitzhacke' };
const pickTier = (id) => (ITEMS[id] && ITEMS[id].pickTier) || 0;
INFO.tables = [Object.keys(ITEMS).length, Object.keys(RECIPES).length, Object.keys(ENGRAMS).length, ERAS.length, Object.keys(ORES).length];

G.debug.setTime(0.45);
const sp0 = W.spawnPoint;

// ── 1. data: ORES, picks, items, recipes, engrams, eras as contracted ─────────────────────────────────────────────
// §23.5 recipe table (exact costs)
const CT = {
  bronze_ingot: ['furnace', { copper_ore: 2, tin_ore: 1, wood: 1 }, 'e_furnace'], steel_ingot: ['furnace', { iron_ingot: 2, wood: 2, flint: 1 }, 'e_steel'],
  silver_ingot: ['furnace', { silver_ore: 2, wood: 1 }, 'e_silver'], rune_ingot: ['furnace', { rune_ore: 2, silver_ingot: 1, wood: 2 }, 'e_rune_forge'],
  bronze_pick: ['workbench', { bronze_ingot: 4, wood: 4, hide: 1 }, 'e_bronze_tools'], steel_pick: ['workbench', { steel_ingot: 4, wood: 4, hide: 2 }, 'e_steel'],
  leather_helm: ['workbench', { hide: 5, fiber: 4 }, 'e_leather'], leather_legs: ['workbench', { hide: 8, fiber: 6 }, 'e_leather'], leather_boots: ['workbench', { hide: 5, fiber: 4 }, 'e_leather'],
  talisman_wolf: ['workbench', { wolf_pelt: 1, hide: 1, fiber: 4 }, 'e_leather'], cloak_fur: ['workbench', { fur: 8, hide: 2, fiber: 6 }, 'e_fur'],
  bronze_helm: ['workbench', { bronze_ingot: 4, hide: 2 }, 'e_bronze_armor'], bronze_armor: ['workbench', { bronze_ingot: 10, hide: 4, fiber: 6 }, 'e_bronze_armor'],
  bronze_legs: ['workbench', { bronze_ingot: 6, hide: 2 }, 'e_bronze_armor'], bronze_boots: ['workbench', { bronze_ingot: 3, hide: 3 }, 'e_bronze_armor'],
  iron_legs: ['workbench', { iron_ingot: 8, hide: 2 }, 'e_iron_armor'], iron_boots: ['workbench', { iron_ingot: 4, hide: 3 }, 'e_iron_armor'], iron_shield: ['workbench', { iron_ingot: 6, wood: 10, hide: 4 }, 'e_iron_armor'],
  silver_ring: ['workbench', { silver_ingot: 3 }, 'e_silver'], talisman_silver: ['workbench', { silver_ingot: 4, hide: 1, fiber: 2 }, 'e_silver'],
  steel_helm: ['workbench', { steel_ingot: 6, hide: 2 }, 'e_steel_armor'], steel_armor: ['workbench', { steel_ingot: 14, hide: 6, fiber: 8 }, 'e_steel_armor'],
  steel_legs: ['workbench', { steel_ingot: 9, hide: 3 }, 'e_steel_armor'], steel_boots: ['workbench', { steel_ingot: 5, hide: 3 }, 'e_steel_armor'], steel_shield: ['workbench', { steel_ingot: 8, wood: 8, hide: 4 }, 'e_steel_armor'],
  rune_helm: ['workbench', { rune_ingot: 5, silver_ingot: 2, hide: 2 }, 'e_rune_armor'], rune_armor: ['workbench', { rune_ingot: 12, silver_ingot: 4, hide: 6 }, 'e_rune_armor'],
  rune_legs: ['workbench', { rune_ingot: 7, silver_ingot: 2, hide: 3 }, 'e_rune_armor'], rune_boots: ['workbench', { rune_ingot: 4, silver_ingot: 2, hide: 3 }, 'e_rune_armor'],
  rune_cloak: ['workbench', { silver_ingot: 4, rune_ingot: 2, fur: 10, hide: 4 }, 'e_rune_armor'], rune_shield: ['workbench', { rune_ingot: 6, silver_ingot: 2, wood: 10 }, 'e_rune_armor'],
  rune_amulet: ['workbench', { rune_ingot: 2, silver_ingot: 2 }, 'e_rune_armor'],
  elk_saddle: ['workbench', { hide: 14, fiber: 16, wood: 6 }, 'e_beast_saddles'], iceboar_saddle: ['workbench', { hide: 12, fur: 8, iron_ingot: 4 }, 'e_beast_saddles'],
  sabretooth_saddle: ['workbench', { hide: 16, fur: 10, bronze_ingot: 6, sabre_fang: 1 }, 'e_predator_saddles'], panther_saddle: ['workbench', { hide: 14, fur: 8, silver_ingot: 2 }, 'e_predator_saddles'],
  griffin_saddle: ['workbench', { hide: 20, fur: 12, steel_ingot: 6, silver_ingot: 4, griffin_feather: 4 }, 'e_griffin_saddle'],
  horse_armor: ['workbench', { iron_ingot: 18, hide: 10, fiber: 10 }, 'e_horse_barding'],
  bear_armor: ['workbench', { rune_ingot: 10, steel_ingot: 6, fur: 12 }, 'e_war_barding'], mammoth_armor: ['workbench', { steel_ingot: 20, rune_ingot: 6, hide: 20, wood: 20 }, 'e_war_barding'],
  griffin_armor: ['workbench', { steel_ingot: 10, silver_ingot: 6, rune_ingot: 4 }, 'e_war_barding']
};
// §23.5 new engrams: era, level, cost, requires, recipes
const ET = {
  e_bronze_tools: [3, 7, 3, ['e_furnace'], ['bronze_pick']], e_bronze_armor: [3, 8, 5, ['e_furnace', 'e_leather'], ['bronze_helm', 'bronze_armor', 'bronze_legs', 'bronze_boots']],
  e_silver: [3, 11, 5, ['e_furnace'], ['silver_ingot', 'silver_ring', 'talisman_silver']], e_horse_barding: [4, 12, 5, ['e_iron_armor', 'e_horse_saddle'], ['horse_armor']],
  e_beast_saddles: [4, 13, 6, ['e_bear_saddle'], ['elk_saddle', 'iceboar_saddle']], e_predator_saddles: [4, 15, 6, ['e_bear_saddle'], ['sabretooth_saddle', 'panther_saddle']],
  e_griffin_saddle: [4, 18, 8, ['e_predator_saddles'], ['griffin_saddle']], e_steel: [5, 14, 6, ['e_iron_armor'], ['steel_ingot', 'steel_pick']],
  e_steel_armor: [5, 15, 8, ['e_steel'], ['steel_helm', 'steel_armor', 'steel_legs', 'steel_boots', 'steel_shield']], e_rune_forge: [5, 18, 8, ['e_steel', 'e_silver'], ['rune_ingot']],
  e_rune_armor: [5, 20, 10, ['e_rune_forge'], ['rune_helm', 'rune_armor', 'rune_legs', 'rune_boots', 'rune_cloak', 'rune_shield', 'rune_amulet']],
  e_war_barding: [5, 20, 8, ['e_rune_forge', 'e_bear_saddle'], ['bear_armor', 'mammoth_armor', 'griffin_armor']]
};
const ORE_T = { ore_copper: [1, 'Kupferader', 'copper_ore', 100, 0.10, 3, 0.04, null, 45], ore_tin: [1, 'Zinnader', 'tin_ore', 100, 0.10, 3, 0.04, null, 35],
  ore_silver: [2, 'Silberader', 'silver_ore', 150, 0.07, 2, 0.03, [0.03, 0.25], 30], ore_rune: [3, 'Runenerzader', 'rune_ore', 220, 0.05, 2, 0.02, [0.05, 0.40], 18] };
await sec('data', async () => {
  const bad = [];
  for (const t in ORE_T) { const o = ORES[t], e = ORE_T[t]; if (!o || o.tier !== e[0] || o.name !== e[1] || o.ore !== e[2] || o.hp !== e[3] || o.rate !== e[4] || o.kill !== e[5] || o.stone !== e[6] || (e[7] ? !(o.gem && o.gem.hit === e[7][0] && o.gem.kill === e[7][1]) : !!o.gem) || o.count !== e[8]) bad.push(t); }
  chk('ORES rows of the 4 veins as contracted (tier/name/ore/hp/rate/kill/stone/gem/count)', bad.length === 0, bad);
  chk('ORES.rock / ORES.iron stay tier 1 (stone pick mines iron)', ORES.rock && ORES.rock.tier === 1 && ORES.iron && ORES.iron.tier === 1 && ORES.iron.ore === 'iron_ore', [ORES.rock, ORES.iron]);
  const tiers = ['stone_pick', 'bronze_pick', 'iron_pick', 'steel_pick'].map((id) => pickTier(id));
  chk('pick tiers stone 1, bronze 2, iron 3, steel 4', tiers.join() === '1,2,3,4', tiers);
  const bp = ITEMS.bronze_pick, stp = ITEMS.steel_pick;
  chk('bronze_pick: dmg 12, stoneMult 1.5, cooldown 0.68, weight 2.6', bp && bp.dmg === 12 && bp.stoneMult === 1.5 && bp.cooldown === 0.68 && bp.weight === 2.6 && bp.tool === 'pick', bp && [bp.dmg, bp.stoneMult, bp.cooldown, bp.weight]);
  chk('steel_pick: dmg 22, stoneMult 2.5, cooldown 0.6, weight 3.0, rare', stp && stp.dmg === 22 && stp.stoneMult === 2.5 && stp.cooldown === 0.6 && stp.weight === 3 && stp.rarity === 'rare', stp && [stp.dmg, stp.stoneMult, stp.cooldown, stp.weight, stp.rarity]);
  chk('pick names: Spitzhacke / Bronzespitzhacke / Eisenspitzhacke / Stahlspitzhacke', [1, 2, 3, 4].every((t) => ITEMS[['stone_pick', 'bronze_pick', 'iron_pick', 'steel_pick'][t - 1]].name === PICK_NAMES[t]));
  chk('data tables readable (ITEMS / RECIPES / ENGRAMS / ERAS / ORES)', INFO.tables.every((n) => n > 0), INFO.tables);
  const rbad = [];
  for (const id in CT) { const r = RECIPES[id]; if (!r || r.station !== CT[id][0] || !sameCost(r.cost, CT[id][1]) || r.engram !== CT[id][2] || (r.count || 1) !== 1 || !ITEMS[id]) rbad.push(id + ':' + JSON.stringify(r && [r.station, r.cost, r.engram])); }
  chk('all ' + Object.keys(CT).length + ' v6 recipes: station, exact cost, engram as contracted', rbad.length === 0, rbad);
  const ebad = [];
  for (const id in ET) { const e = ENGRAMS[id], t = ET[id]; if (!e || e.era !== t[0] || e.level !== t[1] || e.cost !== t[2] || (e.requires || []).join() !== t[3].join() || (e.recipes || []).join() !== t[4].join() || e.starter) ebad.push(id); }
  chk('12 new engrams: era/level/cost/requires/recipes as contracted', ebad.length === 0, ebad);
  const ext = [['e_furnace', ['bronze_ingot']], ['e_leather', ['leather_helm', 'leather_legs', 'leather_boots', 'talisman_wolf']], ['e_fur', ['cloak_fur']], ['e_iron_armor', ['iron_legs', 'iron_boots', 'iron_shield']]];
  chk('existing engrams carry the new recipes', ext.every(([e, rs]) => ENGRAMS[e] && rs.every((r) => ENGRAMS[e].recipes.includes(r))), ext.map(([e]) => ENGRAMS[e] && ENGRAMS[e].recipes));
  let inMany = []; const seen = {};
  for (const e in ENGRAMS) for (const r of ENGRAMS[e].recipes || []) { if (seen[r]) inMany.push(r); seen[r] = e; }
  const orphan = Object.keys(RECIPES).filter((r) => !seen[r]);
  chk('every recipe in exactly one engram', inMany.length === 0 && orphan.length === 0, { inMany, orphan });
  const total = Object.values(ENGRAMS).reduce((a, e) => a + (e.cost || 0), 0);
  INFO.engramTotal = total;
  chk('engram cost total 194', total === 194, total);
  let pts23 = 0, pts22 = 0; for (let l = 2; l <= 23; l++) { const p = C.engramPointsForLevel(l); pts23 += p; if (l <= 22) pts22 += p; }
  chk('points earned: 184 at level 22, 198 at level 23', pts22 === 184 && pts23 === 198, [pts22, pts23]);
  const maxLv = Math.max(...Object.values(ENGRAMS).map((e) => e.level));
  chk('highest engram level is 20', maxLv === 20, maxLv);
  chk('era 5 „Stahl- & Runen-Ära“ (key era5)', ERAS.length === 5 && ERAS[4].id === 5 && ERAS[4].name === 'Stahl- & Runen-Ära' && ERAS[4].key === 'era5', ERAS[4]);
  const legNoRecipe = LEGENDARY.concat(GEMS, ['sabre_fang', 'griffin_feather']).filter((id) => RECIPES[id] || !ITEMS[id]);
  chk('legendaries, gems and trophies exist and have no recipe', legNoRecipe.length === 0, legNoRecipe);
  chk('runtime agrees with the tables: furnace recipes via G.craft.recipesFor', ['bronze_ingot', 'steel_ingot', 'silver_ingot', 'rune_ingot', 'iron_ingot'].every((id) => C.recipesFor('furnace').includes(id)), C.recipesFor('furnace'));
});

// ── 2. world: vein counts, placement rules (regionInfo), v5 node ids / positions unchanged ─────────────────────────
// Checksums of the v5 build (HEAD before v6, 3431 nodes): per 100 ids [Σ round(x·100), Σ round(z·100), Σ typeCode·(id % 7 + 1)
// (+1000 per node removed by Kattegat, +100000 per id ≠ index)].
const V5_N = 3431;
const V5_TY = { pickup_stone: 1, pickup_branch: 2, pickup_flint: 3, fiber_plant: 4, bush: 5, tree: 6, rock: 7, iron: 8, narco_bush: 9, apple_tree: 10 };
const V5_CK = [[149514,1325854,1821],[-55410,662491,6394],[234415,563025,2418],[336054,548301,2400],[45859,894659,2382],[-136664,639121,3406],[220826,675071,3430],[-6728,482182,2370],[122258,503809,2394],[62406,353723,3418],[292457,988858,2400],[136095,705442,3382],[487388,561992,2406],[245897,157598,2430],[48057,546589,2370],[-160683,632264,2394],[415429,489209,3418],[-102718,480143,3400],[287172,599235,2382],[-95140,616891,3406],[-137832,573566,2430],[-31078,526310,2370],[439596,612960,2394],[252751,544283,2418],[-204331,-117573,3666],[88237,-1076379,2779],[120931,-1145139,3872],[274222,-678664,3670],[291954,987901,1975],[239645,690037,2399],[-317668,502859,2958],[-281644,-421471,1652],[-59951,201658,1905],[190809,1029262,5484],[97964,330013,1504]];
await sec('world', async () => {
  const counts = {}, biomes = {}, ruleBad = [];
  const ri = {};
  for (const n of W.nodes) {
    if (!/^ore_/.test(n.type)) continue;
    counts[n.type] = (counts[n.type] || 0) + 1;
    W.regionInfo(n.pos.x, n.pos.z, ri);
    const b = biomes[n.type] || (biomes[n.type] = {}); b[ri.biome] = (b[ri.biome] || 0) + 1;
    let good;
    if (n.type === 'ore_copper' || n.type === 'ore_tin') good = ri.h >= 2.5 && ri.h <= 24 && ri.nf < 0.4 && ri.pm < 0.35 && (ri.coast < 90 || ri.slope > 0.3);
    else if (n.type === 'ore_silver') good = (ri.pm > 0.15 || ri.h > 38) && ri.h >= 18 && ri.slope <= 0.95;
    else if (n.type === 'ore_rune') good = ri.nf >= 0.9 && ri.h >= 10 && ri.slope <= 0.95;
    if (!good) ruleBad.push({ id: n.id, t: n.type, h: r2(ri.h), nf: r2(ri.nf), pm: r2(ri.pm), coast: r2(ri.coast), slope: r2(ri.slope) });
    if (!n.solid || !(Math.abs(n.radius - 0.82 * n._s) < 1e-6) || n.maxHp !== ORES[n.type].hp || n._s < ORES[n.type].s[0] - 1e-9 || n._s > ORES[n.type].s[1] + 1e-9) ruleBad.push({ id: n.id, shape: [n.solid, r3(n.radius), r3(n._s), n.maxHp] });
  }
  INFO.oreCounts = counts; INFO.oreBiomes = biomes;
  for (const t in ORE_T) chk(t + ': ≥ 50 % of ORES.count placed (' + (counts[t] | 0) + ' / ' + ORES[t].count + ')', (counts[t] | 0) >= ORES[t].count * 0.5, counts[t]);
  chk('as built: full counts 45 / 35 / 30 / 18 (W.oreCounts agrees)', counts.ore_copper === 45 && counts.ore_tin === 35 && counts.ore_silver === 30 && counts.ore_rune === 18 &&
    W.oreCounts && W.oreCounts.ore_copper === 45 && W.oreCounts.ore_rune === 18, [counts, W.oreCounts]);
  chk('every vein fits its placement rule via regionInfo (copper/tin coast+hills, silver highland, rune nf ≥ 0.9) and ORES size/hp', ruleBad.length === 0, ruleBad.slice(0, 6));
  // rune veins lie in the far north (tundra / snow), silver never on the beach
  const runeB = Object.keys(biomes.ore_rune || {}), silverB = Object.keys(biomes.ore_silver || {});
  chk('rune veins only in the far north (tundra / northern mountains)', runeB.length > 0 && runeB.every((b) => /tundra|mountain|snow/i.test(b)) && (biomes.ore_rune.tundra | 0) >= 9, biomes.ore_rune);
  chk('no silver / rune vein on beach or ocean', !silverB.concat(runeB).some((b) => /beach|ocean|water/i.test(b)), [biomes.ore_silver, biomes.ore_rune]);
  // spacing: ≥ 6 m from every other node at placement time (all earlier nodes) → check vein–vein distances
  let minD = 1e9; const veins = W.nodes.filter((n) => /^ore_/.test(n.type));
  for (let i = 0; i < veins.length; i++) for (let k = i + 1; k < veins.length; k++) minD = Math.min(minD, dist2(veins[i].pos, veins[k].pos));
  INFO.veinMinDist = r2(minD);
  chk('veins at least 6 m apart', minD >= 6 - 1e-6, r2(minD));
  // v5 ids
  const ck = [];
  for (let i = 0; i < V5_N && i < W.nodes.length; i++) {
    const n = W.nodes[i], k = Math.floor(i / 100);
    if (!ck[k]) ck[k] = [0, 0, 0];
    ck[k][0] += Math.round(n.pos.x * 100); ck[k][1] += Math.round(n.pos.z * 100); ck[k][2] += (V5_TY[n.type] || 50) * ((i % 7) + 1) + (n.id === i ? 0 : 100000) + (n._gone ? 1000 : 0);
  }
  const diff = []; for (let k = 0; k < V5_CK.length; k++) if (!ck[k] || ck[k].join() !== V5_CK[k].join()) diff.push({ k, got: ck[k], want: V5_CK[k] });
  chk('v5 node ids 0..3430: types and positions equal the v5 checksum list (35 blocks)', W.nodes.length >= V5_N && diff.length === 0, diff.slice(0, 4));
  const tail = W.nodes.slice(V5_N);
  chk('all veins come after the v5 nodes (ids 3431…3558 = 128 veins, ids = index)', tail.length === 128 && tail.every((n, i) => /^ore_/.test(n.type) && n.id === V5_N + i) && veins.length === 128, [tail.length, veins.length]);
});

// ── 3. engrams by real clicks: level 22 is not enough, level 23 unlocks everything ─────────────────────────────────
await sec('engrams', async () => {
  const lv0 = C.level, pt0 = C.engramPoints;
  INFO.start = { level: lv0, points: pt0, unlocked: C.unlocked.size };
  chk('fresh game starts at level 1', lv0 === 1, lv0);
  chk('Engramme tab opens', await openMenuTab('engrams'));
  const card = (id) => q1('#view-engrams .ecard[data-engram="' + id + '"]');
  chk('v6 engram cards present (12), e_steel locked at level 1', Object.keys(ET).every((id) => !!card(id)) && card('e_steel') && /\blocked\b/.test(card('e_steel').className), Object.keys(ET).filter((id) => !card(id)));
  const era5 = qa('#view-engrams .era-head h3').map((e) => e.textContent);
  chk('engram tab shows 5 eras incl. „Stahl- & Runen-Ära“', era5.length === 5 && era5[4] === 'Stahl- & Runen-Ära', era5);
  const sub = (q1('#ui-modal .tab-sub') || q1('#ui-sub') || {}).textContent || '';
  const subTxt = qa('#ui-modal *').map((e) => e.childElementCount === 0 ? e.textContent : '').find((t) => /Wissen der/.test(t)) || sub;
  INFO.engSub = subTxt;
  chk('engram tab subtitle does not claim four eras (there are five)', !/vier/.test(subTxt), subTxt);
  key('Escape'); step(2);
  const clickAll = async () => { let n = 0; for (let pass = 0; pass < 140; pass++) { const av = qa('#view-engrams .ecard.available'); if (!av.length) break; av[0].click(); step(4); await frames(2); n++; } return n; };
  G.debug.levelUp(21); step(3);
  chk('levelled to 22 (setup)', C.level === 22, C.level);
  const ptsAt22 = C.engramPoints;
  chk('points at level 22 = start + 184', ptsAt22 === pt0 + 184, [pt0, ptsAt22]);
  await openMenuTab('engrams');
  const ev0 = EVENTS.engramUnlocked || 0;
  const n22 = await clickAll();
  const locked22 = Object.keys(ENGRAMS).filter((id) => !C.unlocked.has(id));
  const rest22 = locked22.reduce((a, id) => a + ENGRAMS[id].cost, 0);
  INFO.at22 = { clicks: n22, locked: locked22, points: C.engramPoints, restCost: rest22 };
  chk('level 22: clicking every glowing card still leaves engrams locked (points short)', locked22.length > 0 && C.engramPoints < rest22, INFO.at22);
  await shotUI('engrams-l22');
  key('Escape'); step(2);
  G.debug.levelUp(1); step(3);
  chk('level 23 (setup)', C.level === 23, C.level);
  await openMenuTab('engrams');
  const n23 = await clickAll();
  const locked23 = Object.keys(ENGRAMS).filter((id) => !C.unlocked.has(id));
  INFO.at23 = { clicks: n23, locked: locked23, points: C.engramPoints };
  chk('level 23: every engram unlocked through clicks, 4 points left (198 − 194)', locked23.length === 0 && C.engramPoints === pt0 + 198 - 194, INFO.at23);
  const newly = Object.keys(ENGRAMS).length - INFO.start.unlocked;
  chk('engramUnlocked fired once per newly learnt engram (' + newly + ')', (EVENTS.engramUnlocked || 0) - ev0 === newly, [(EVENTS.engramUnlocked || 0) - ev0, n22, n23]);
  chk('all 12 v6 engram cards show „unlocked“', Object.keys(ET).every((id) => card(id) && /\bunlocked\b/.test(card(id).className)));
  const eraCol = qa('#view-engrams .era')[4];
  if (eraCol) eraCol.scrollIntoView();
  await shotUI('engrams-all');
  key('Escape'); step(2);
});

// ── 4. stations + picks crafted at the workbench (real placement / station clicks) ─────────────────────────────────
let FU = null, WB = null, HOME = null;
const CRAFT_LOG = {};
let curStation = null;
const openStation = async (st) => {
  if (UI.modal === 'station' && curStation === st) return true;
  closeAll();
  G.debug.tp(st.pos.x, st.pos.z + 1.8); step(4); face(st.pos.x, st.pos.z, 0.5); keep();
  key('KeyE'); step(4); await frames(2);
  curStation = UI.modal === 'station' ? st : null;
  return UI.modal === 'station';
};
const topUp = (cost) => { for (const id in cost) { const h = G.inv.count(id); if (h < cost[id]) G.debug.give(id, cost[id] - h); } };
// craft `id` once through the open view; returns { made, used: {id: consumed}, exact }
const craftOnce = async (id, st, opts) => {
  const r = RECIPES[id], o = opts || {};
  if (st) { if (!(await openStation(st))) return { made: 0, err: 'station did not open', modal: UI.modal }; }
  else if (!(UI.modal === 'menu' && UI.tab === 'craft')) { closeAll(); await openMenuTab('craft'); }
  if (!o.noTopUp) topUp(r.cost);
  step(3);
  const before = {}; for (const c in r.cost) before[c] = G.inv.count(c);
  const out0 = G.inv.count(id);
  const row = q1('#ui-modal [data-recipe="' + id + '"]');
  if (row) { row.click(); step(3); await frames(1); }
  const btn = q1('#ui-modal [data-act="craft"][data-n="1"]');
  const dis = btn ? btn.disabled : null;
  if (btn && !btn.disabled) { btn.click(); step(3); }
  const used = {}; for (const c in r.cost) used[c] = before[c] - G.inv.count(c);
  const made = G.inv.count(id) - out0;
  const exact = made === 1 && Object.keys(r.cost).every((c) => used[c] === r.cost[c]);
  const res = { made, used, exact, row: !!row, dis, sel: (q1('#ui-modal [data-recipe].sel') || {}).dataset ? q1('#ui-modal [data-recipe].sel').dataset.recipe : null };
  CRAFT_LOG[id] = exact ? 'ok' : res;
  return res;
};
await sec('stations', async () => {
  const spot = flatSpot(['meadow', 'beach'], { x: sp0.x, z: sp0.z - 40 }, 0, 200, 16, 8);
  chk('flat spot for the stations', !!spot, spot);
  if (!spot) return;
  HOME = spot;
  G.debug.tp(spot.x, spot.z + 4); step(3); clearWild(120); keep();
  for (const [id, n] of [['wood', 120], ['stone', 120], ['fiber', 60], ['hide', 40], ['flint', 30], ['clay', 30], ['iron_ingot', 20]]) G.debug.give(id, n);
  WB = place('workbench', spot.x + 3, spot.z); FU = place('furnace', spot.x - 1.5, spot.z);
  chk('workbench + furnace placed through build mode', !!WB && !!FU, { w: INFO.placeFail_workbench, f: INFO.placeFail_furnace });
  if (!WB || !FU) return;
  // refusal first: nothing for a bronze ingot in the bag → „Herstellen“ disabled
  for (const id of ['copper_ore', 'tin_ore']) G.inv.remove(id, G.inv.count(id));
  await openStation(FU);
  const row = q1('#ui-modal [data-recipe="bronze_ingot"]');
  if (row) { row.click(); step(3); }
  const btn = q1('#ui-modal [data-act="craft"][data-n="1"]');
  chk('furnace view lists bronze_ingot, „Herstellen“ disabled without ore', !!row && !!btn && btn.disabled === true, { row: !!row, dis: btn && btn.disabled });
  // furnace list holds exactly the 4 new smelting recipes + the iron ingot
  const fl = qa('#ui-modal [data-recipe]').map((e) => e.dataset.recipe).filter((id) => RECIPES[id] && RECIPES[id].station === 'furnace');
  chk('furnace view lists bronze, steel, silver and rune ingots', ['bronze_ingot', 'steel_ingot', 'silver_ingot', 'rune_ingot'].every((id) => fl.includes(id)), fl);
  // stone pick by hand (Handwerk tab), iron + bronze + steel picks at the workbench
  closeAll();
  const sp = await craftOnce('stone_pick', null);
  chk('stone pick crafted by hand (wood 2, stone 3, fiber 1)', sp.exact, sp);
  G.debug.give('bronze_ingot', 4);
  const bp = await craftOnce('bronze_pick', WB);
  chk('bronze pick at the workbench: bronze_ingot 4, wood 4, hide 1', bp.exact, bp);
  await shotUI('workbench-bronze-pick');
  const ip = await craftOnce('iron_pick', WB);
  chk('iron pick at the workbench (iron_ingot 4, wood 4, hide 1)', ip.exact, ip);
  const stp = await craftOnce('steel_pick', WB);
  chk('steel pick at the workbench: steel_ingot 4, wood 4, hide 2', stp.exact, stp);
  closeAll();
  // tooltips: every pick shows its „Stufe“
  await openMenuTab('inventory');
  const tips = {};
  for (const [id, want] of [['stone_pick', 'Stufe 1'], ['bronze_pick', 'Stufe 2'], ['iron_pick', 'Stufe 3'], ['steel_pick', 'Stufe 4']]) {
    const i = G.inv.firstIndexOf(id);
    const el = q1('#ui-modal .slot[data-inv="p"][data-idx="' + i + '"]');
    if (!el) { tips[id] = 'no slot ' + i; continue; }
    const tip = q1('#ui-tip');
    for (let k = 0; k < 2 && !(tip && tip.classList.contains('show')); k++) {
      el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, clientX: 420, clientY: 300 }));
      el.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: 420, clientY: 300 }));
      step(2); await frames(1);
      if (k === 0 && !(tip && tip.classList.contains('show'))) INFO['tipRetry_' + id] = true;
    }
    tips[id] = tip && tip.classList.contains('show') ? tip.textContent.replace(/\s+/g, ' ').slice(0, 160) : 'hidden';
    if (id === 'bronze_pick') await shotUI('tooltip-bronze-pick');
    el.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: document.body }));
    step(1);
    chk(id + ' tooltip shows „Abbaustufe · ' + want + '“', new RegExp('Abbaustufe\\s*' + want).test(tips[id]), tips[id]);
  }
  INFO.pickTips = tips;
  closeAll();
});

// ── 5. mining: tier refusal hints, yields per ORES row, gems with pinned Math.random ───────────────────────────────
const hitN = (n, gap = 0.8) => { for (let i = 0; i < n; i++) { click(0); adv(gap); keep(); } };
const oreTotals = {};
await sec('mine', async () => {
  P.attr.carry = Math.max(P.attr.carry, 2000);             // setup: no „überladen“ noise in the notes
  const plan = [
    { type: 'ore_copper', good: 'stone_pick', ore: 'copper_ore', hits: 3 },
    { type: 'ore_tin', good: 'stone_pick', ore: 'tin_ore', hits: 3 },
    { type: 'iron', good: 'stone_pick', ore: 'iron_ore', hits: 3 },
    { type: 'ore_silver', weak: 'stone_pick', hint: 'Zu hart: Silberader braucht mindestens eine Bronzespitzhacke.', good: 'bronze_pick', ore: 'silver_ore', hits: 3, gem: true },
    { type: 'ore_rune', weak: 'bronze_pick', hint: 'Zu hart: Runenerzader braucht mindestens eine Eisenspitzhacke.', good: 'iron_pick', ore: 'rune_ore', hits: 3 },
    { type: 'ore_rune', good: 'steel_pick', ore: 'rune_ore', hits: 3, other: true }
  ];
  INFO.mine = {};
  for (const pl of plan) {
    let n = G.debug.ore(pl.type);
    step(3); clearWild(60); keep();
    const tag = pl.type + (pl.other ? '+steel' : '');
    if (!n) { chk(tag + ': a vein exists', false); continue; }
    P.camPitch = 0.25; step(2);
    const rec = { id: n.id, dist: r2(dist2(n.pos, P.pos) - n.radius), hp0: n.hp };
    if (pl.weak) {
      chk(tag + ': hotbar select ' + pl.weak, hotbarSelect(pl.weak));
      const hp0 = n.hp, o0 = G.inv.count(pl.ore), xp0 = XPSUM.v, nn = NOTES.length, s0 = SND.length, d0 = DN.length;
      hitN(3);
      const notes = notesSince(nn).filter((t) => /Zu hart/.test(t));
      rec.weak = { hp: [hp0, n.hp], ore: G.inv.count(pl.ore) - o0, xp: r2(XPSUM.v - xp0), notes, err: SND.slice(s0).includes('error'), swings: DN.length - d0 };
      chk(tag + ': ' + pl.weak + ' refused – vein unhurt, no ore, no XP', n.hp === hp0 && rec.weak.ore === 0 && XPSUM.v === xp0, rec.weak);
      chk(tag + ': hint „' + pl.hint + '“ (warn) + error sound', notes.length >= 1 && notes[0] === 'warn:' + pl.hint && rec.weak.err, rec.weak);
      chk(tag + ': hint throttled (3 swings in 2.4 s → 1 hint)', notes.length === 1, notes.length);
    }
    chk(tag + ': hotbar select ' + pl.good, hotbarSelect(pl.good));
    const o1 = G.inv.count(pl.ore), st1 = G.inv.count('stone'), d1 = DN.length, xp1 = XPSUM.v, acc0 = n._acc || 0;
    const gem0 = GEMS.reduce((a, g) => a + G.inv.count(g), 0), nn2 = NOTES.length, f0 = FLOATS.length;
    const rnd = Math.random;
    if (pl.gem) Math.random = () => 0.99;                     // silver with 0.99: no gem
    try { hitN(pl.hits); } finally { Math.random = rnd; }
    const hits = DN.slice(d1).filter((h) => h.node === n);
    const applied = hits.reduce((a, h) => a + h.applied, 0);
    const ym = hits.length ? hits[0].ym : 0;
    const O = ORES[n.type] || null;
    const killed = hits.some((h) => h.destroyed);
    const dropsOre = hits.reduce((a, h) => a + h.drops.filter((d) => d.id === pl.ore).reduce((x, d) => x + d.count, 0), 0);
    const rate = O && O.rate ? O.rate : (n.type === 'iron' ? 0.085 : 0);
    const want = Math.floor(acc0 + applied * rate * ym + 1e-9) + (killed ? Math.max(1, Math.round((O && O.kill ? O.kill : 2.5) * ym)) : 0);
    rec.good = { hits: hits.length, eff: hits.filter((h) => h.eff).length, applied: r2(applied), ym: r3(ym), tier: hits.length ? hits[0].tier : null, dmg: hits.length ? r2(hits[0].dmg) : null,
      ore: G.inv.count(pl.ore) - o1, dropsOre, want, killed, hp: r2(n.hp), stone: G.inv.count('stone') - st1, xp: r2(XPSUM.v - xp1), acc0: r3(acc0), gems: GEMS.reduce((a, g) => a + G.inv.count(g), 0) - gem0 };
    chk(tag + ': ' + pl.good + ' mines ' + pl.ore + ' (' + rec.good.ore + ')', rec.good.ore > 0 && rec.good.eff === pl.hits, rec.good);
    chk(tag + ': yield = ⌊applied × rate × ym⌋ (+kill) — ' + want, dropsOre === want && rec.good.ore === want, rec.good);
    chk(tag + ': tool tier passed to damageNode = ' + pickTier(pl.good), rec.good.tier === pickTier(pl.good), rec.good.tier);
    chk(tag + ': yield multiplier ≥ the pick\'s stoneMult (' + ITEMS[pl.good].stoneMult + ')', ym >= (ITEMS[pl.good].stoneMult || 1) - 1e-9, ym);
    if (O && O.xp && /^ore_/.test(n.type)) chk(tag + ': XP per hit = ORES.xp[0] (' + O.xp[0] + ')', Math.abs(rec.good.xp - (killed ? O.xp[0] * (pl.hits - 1) + O.xp[1] : O.xp[0] * pl.hits)) < 0.01, rec.good.xp);
    if (/^ore_/.test(n.type)) chk(tag + ': per-ore mine sound', SND.includes('mine_' + n.type.slice(4)), Array.from(new Set(SND.filter((s) => /^mine/.test(s)))));
    if (pl.gem) {
      chk('silver hits with Math.random pinned 0.99: no gem', rec.good.gems === 0 && hits.every((h) => h.gems.length === 0), rec.good.gems);
      // now 0.01: every effective hit finds a gem (gem.hit 0.03) → GEM_IDS[floor(0.01·3)] = Roher Rubin
      const r0 = G.inv.count('gem_ruby'), nn3 = NOTES.length, f1 = FLOATS.length, d2 = DN.length, s2 = SND.length;
      Math.random = () => 0.01;
      try { click(0); for (let k = 0; k < 45 && !DN.slice(d2).some((h) => h.node === n); k++) step(1); } finally { Math.random = rnd; }
      step(4);
      await shot('g13-gem-float'); SHOTS_TAKEN.push('gem-float');
      adv(0.7); keep();
      const h2 = DN.slice(d2).filter((h) => h.node === n);
      const fl = FLOATS.slice(f1).map((f) => f.t + ' ' + f.c);
      rec.gem = { hits: h2.length, gems: h2.map((h) => h.gems.join('+')), ruby: G.inv.count('gem_ruby') - r0, floats: fl, notes: notesSince(nn3), snd: SND.slice(s2).filter((s) => /gem/.test(s)) };
      chk('silver hit with Math.random pinned 0.01: exactly one Roher Rubin in the bag', h2.length === 1 && rec.gem.ruby === 1 && h2[0].gems.join() === 'gem_ruby', rec.gem);
      chk('gem float „Rubin gefunden!“ in the ruby colour', fl.some((t) => /^Rubin gefunden!/.test(t) && /#e0324a/i.test(t)), fl);
      chk('gem notify names the Roher Rubin + gem sound', rec.gem.notes.some((t) => /Roher Rubin/.test(t)) && rec.gem.snd.includes('gem'), rec.gem);
    }
    oreTotals[pl.ore] = (oreTotals[pl.ore] || 0) + rec.good.ore;
    if (pl.type === 'ore_rune' && !pl.other) { P.camYaw += 0.5; P.camPitch = 0.08; step(2); await shot('g13-rune-vein-day'); SHOTS_TAKEN.push('rune-vein-day'); G.debug.setTime(0.0); adv(0.2); await shot('g13-rune-vein-night'); SHOTS_TAKEN.push('rune-vein-night'); G.debug.setTime(0.45); adv(0.2); }
    if (pl.type === 'ore_silver') { P.camYaw += 0.5; step(2); await shot('g13-silver-vein'); SHOTS_TAKEN.push('silver-vein'); }
    if (pl.type === 'ore_copper') { P.camYaw += 0.5; step(2); await shot('g13-copper-vein'); SHOTS_TAKEN.push('copper-vein'); }
    INFO.mine[tag] = rec;
  }
  // a whole copper vein with the steel pick: destroyed, ORES.kill bonus, node respawn bookkeeping like every node
  const n = G.debug.ore('ore_copper'); step(3); keep();
  if (n) {
    hotbarSelect('steel_pick');
    const o0 = G.inv.count('copper_ore'), d0 = DN.length; INFO.cAcc0 = n._acc || 0;
    for (let i = 0; i < 12 && n.alive; i++) { click(0); adv(0.7); keep(); }
    const hits = DN.slice(d0).filter((h) => h.node === n);
    const ym = hits.length ? hits[0].ym : 0, applied = hits.reduce((a, h) => a + h.applied, 0);
    const want = Math.floor((INFO.cAcc0 || 0) + applied * 0.1 * ym + 1e-9) + Math.max(1, Math.round(3 * ym));
    INFO.copperKill = { hits: hits.length, applied: r2(applied), ym: r3(ym), got: G.inv.count('copper_ore') - o0, want, alive: n.alive };
    chk('steel pick breaks a copper vein (100 hp in ' + hits.length + ' hits): ore = ⌊100 × 0.10 × ym⌋ + round(3 × ym)', !n.alive && Math.abs(applied - 100) < 1e-6 && G.inv.count('copper_ore') - o0 === want, INFO.copperKill);
  }
});

// ── 6. smelting at the furnace (exact costs; mined ores first, topped up) ─────────────────────────────────────────
await sec('smelt', async () => {
  if (!FU) { chk('furnace exists', false); return; }
  INFO.oreTotals = oreTotals;
  const res = {};
  for (const id of ['bronze_ingot', 'steel_ingot', 'silver_ingot', 'rune_ingot']) {
    const s0 = SND.length;
    res[id] = await craftOnce(id, FU);
    chk('furnace smelts ' + id + ' with the exact cost ' + JSON.stringify(RECIPES[id].cost), res[id].exact, res[id]);
    chk(id + ': smelt sound', SND.slice(s0).includes('smelt'), SND.slice(s0).slice(0, 6));
    if (id === 'bronze_ingot') await shotUI('furnace-bronze');
  }
  // ×5 button: 5 bronze ingots from 10 copper + 5 tin + 5 wood
  topUp({ copper_ore: 10, tin_ore: 5, wood: 5 }); step(3);
  const c0 = G.inv.count('copper_ore'), t0 = G.inv.count('tin_ore'), b0 = G.inv.count('bronze_ingot');
  const row = q1('#ui-modal [data-recipe="bronze_ingot"]'); if (row) { row.click(); step(3); }
  const b5 = q1('#ui-modal [data-act="craft"][data-n="5"]');
  if (b5 && !b5.disabled) { b5.click(); step(3); }
  chk('×5 at the furnace: +5 bronze ingots, −10 copper, −5 tin', G.inv.count('bronze_ingot') - b0 === 5 && c0 - G.inv.count('copper_ore') === 10 && t0 - G.inv.count('tin_ore') === 5, [G.inv.count('bronze_ingot') - b0, c0 - G.inv.count('copper_ore'), t0 - G.inv.count('tin_ore')]);
  closeAll();
});

// ── 7. every set piece, shield, talisman, pick, saddle and mount armour at the workbench ───────────────────────────
await sec('craft-all', async () => {
  if (!WB) { chk('workbench exists', false); return; }
  P.attr.carry = Math.max(P.attr.carry, 5000);
  const wanted = Object.keys(RECIPES).filter((id) => {
    const it = ITEMS[id], r = RECIPES[id];
    if (!it || r.station !== 'workbench') return false;
    return it.type === 'armor' || it.type === 'shield' || it.type === 'saddle' || it.type === 'barding' || it.tool === 'pick';
  });
  INFO.craftList = wanted.length;
  const must = ['leather_armor', 'leather_helm', 'leather_legs', 'leather_boots', 'bronze_helm', 'bronze_armor', 'bronze_legs', 'bronze_boots', 'iron_helmet', 'iron_armor', 'iron_legs', 'iron_boots',
    'steel_helm', 'steel_armor', 'steel_legs', 'steel_boots', 'rune_helm', 'rune_armor', 'rune_legs', 'rune_boots', 'fur_armor', 'cloak_fur', 'rune_cloak',
    'round_shield', 'iron_shield', 'steel_shield', 'rune_shield', 'talisman_wolf', 'silver_ring', 'talisman_silver', 'rune_amulet', 'bronze_pick', 'iron_pick', 'steel_pick',
    'horse_saddle', 'bear_saddle', 'mammoth_saddle', 'elk_saddle', 'sabretooth_saddle', 'panther_saddle', 'griffin_saddle', 'iceboar_saddle',
    'horse_armor', 'bear_armor', 'mammoth_armor', 'griffin_armor'];
  chk('workbench gear list covers every set piece, shield, talisman, pick, saddle, mount armour (' + must.length + ')', must.every((id) => wanted.includes(id)), must.filter((id) => !wanted.includes(id)));
  const fails = [];
  let shotSaddle = false, shotBard = false;
  for (const id of wanted) {
    const r = await craftOnce(id, WB);
    if (!r.exact) fails.push(id + ':' + JSON.stringify(r).slice(0, 160));
    if (id === 'griffin_saddle' && !shotSaddle) { shotSaddle = true; await shotUI('workbench-griffin-saddle'); }
    if (id === 'mammoth_armor' && !shotBard) { shotBard = true; await shotUI('workbench-mammoth-armor'); }
    // keep the bag small: the product leaves again (setup)
    if (r.made === 1) G.inv.remove(id, 1);
  }
  INFO.craftFails = fails;
  chk('all ' + wanted.length + ' gear recipes crafted at the workbench with exactly their cost (1 each)', fails.length === 0, fails.slice(0, 5));
  chk('v6 gear recipes crafted exactly as the §23.5 table', Object.keys(CT).filter((id) => CT[id][0] === 'workbench').every((id) => CRAFT_LOG[id] === 'ok'), Object.keys(CT).filter((id) => CT[id][0] === 'workbench' && CRAFT_LOG[id] !== 'ok'));
  // instance data: crafted gear is plain (+0, no gem)
  G.debug.give('hide', 5); G.debug.give('fiber', 4);
  const r = await craftOnce('leather_helm', WB);
  const i = G.inv.firstIndexOf('leather_helm'), sl = i >= 0 ? G.inv.slots[i] : null;
  chk('a freshly crafted piece is +0 without a gem', r.made === 1 && sl && !(sl.up > 0) && !sl.gem, sl);
  closeAll();
  // a crafted-everything run must not leave dangling first-craft XP errors
  chk('crafted counters recorded (C.crafted) for every gear recipe', wanted.every((id) => C.crafted[id] > 0), wanted.filter((id) => !(C.crafted[id] > 0)));
});

// ── 8. final fix: picks are sold only once their engram is learnt; ore / ingot prices; gems per damage; slow rare-vein respawn ──
await sec('ff-economy', async () => {
  const had = ['e_iron_tools', 'e_bronze_tools'].filter((e) => C.unlocked.has(e));
  for (const e of had) C.unlocked.delete(e);
  G.debug.silver(-C.silver); G.debug.silver(1000); step(2);
  const ip0 = G.inv.count('iron_pick'), bp0 = G.inv.count('bronze_pick');
  const cbI = C.canBuy('smith', 'iron_pick'), cbB = C.canBuy('smith', 'bronze_pick');
  const rb = C.buy('smith', 'iron_pick');
  G.debug.smith(); step(4); key('KeyE'); step(4); await frames(2);
  const btn = q1('#view-trader [data-act="buy"][data-offer="iron_pick"]');
  INFO.pickLock = { cbI, cbB: cbB && cbB.code, rb: rb && rb.ok, silver: C.silver, got: G.inv.count('iron_pick') - ip0, btn: !!btn, dis: btn && btn.disabled, modal: UI.modal };
  chk('without „Eisenwerkzeug“ Brokk does not sell the iron pick („Erst mit dem Engramm „Eisenwerkzeug“ (ab Stufe 8)“), nor the bronze pick; buy() takes nothing', cbI && !cbI.ok && cbI.code === 'engram' && /Eisenwerkzeug/.test(cbI.reason) && /Stufe 8/.test(cbI.reason) && INFO.pickLock.cbB === 'engram' && !INFO.pickLock.rb && C.silver === 1000 && INFO.pickLock.got === 0, INFO.pickLock);
  chk('trade view: the iron pick card\'s buy button is disabled', !!btn && btn.disabled, INFO.pickLock);
  closeAll();
  for (const e of had) C.unlocked.add(e);
  const cbI2 = C.canBuy('smith', 'iron_pick');
  chk('with the engram learnt the iron pick can be bought again', cbI2 && cbI2.ok, cbI2);
  // prices: rune ore 5, silver ore 3; every ingot worth at least its ore
  const by = C.trader('smith').buys;
  INFO.prices = { rune_ore: by.rune_ore, silver_ore: by.silver_ore, bronze_ingot: by.bronze_ingot, steel_ingot: by.steel_ingot, silver_ingot: by.silver_ingot, rune_ingot: by.rune_ingot, copper: by.copper_ore, tin: by.tin_ore, iron_ingot: by.iron_ingot };
  chk('smith pays 5 for rune ore, 3 for silver ore; ingots ≥ their ore (bronze ≥ 2 copper + tin, steel ≥ 2 iron ingots, silver ≥ 2 silver ore, rune ≥ 2 rune ore + silver ingot)',
    by.rune_ore === 5 && by.silver_ore === 3 && by.bronze_ingot >= 2 * by.copper_ore + by.tin_ore && by.steel_ingot >= 2 * by.iron_ingot && by.silver_ingot >= 2 * by.silver_ore && by.rune_ingot >= 2 * by.rune_ore + by.silver_ingot, INFO.prices);
  // gem chance per hit scales with the damage applied (reference 15): Math.random pinned 0.03 on a silver vein
  const vein = (t) => W.nodes.find((n) => n.type === t && n.alive);
  const sv = vein('ore_silver'), rnd = Math.random;
  const gemsFor = (dmg) => { sv.hp = sv.maxHp; Math.random = () => 0.03; let r; try { r = W.damageNode(sv, dmg, 'pick', 1, 4); } finally { Math.random = rnd; } return r.gems.length; };
  const g12 = sv ? gemsFor(12) : -1, g20 = sv ? gemsFor(20) : -1;
  if (sv) sv.hp = sv.maxHp;
  INFO.gemScale = { g12, g20 };
  chk('gem roll per hit = gem.hit × damage / 15: random 0.03 → none with 12 damage (2.4 %), one with 20 damage (4 %)', g12 === 0 && g20 === 1, INFO.gemScale);
  // mined-out veins: silver regrows after 660 s, rune after 1320 s, copper after 240 s (like every node)
  const resp = {};
  for (const t of ['ore_copper', 'ore_silver', 'ore_rune']) {
    const n = vein(t);
    if (!n) { resp[t] = null; continue; }
    const r = W.damageNode(n, 1e5, 'pick', 1, 4);
    resp[t] = { destroyed: r.destroyed, left: Math.round(n.respawnAt - W.clock) };
    n.respawnAt = W.clock + 1;                                // back soon for the rest of the run
  }
  INFO.veinRespawn = resp;
  chk('vein respawn: copper 240 s, silver 660 s, rune 1320 s', resp.ore_copper && resp.ore_copper.left === 240 && resp.ore_silver && resp.ore_silver.left === 660 && resp.ore_rune && resp.ore_rune.left === 1320, resp);
  adv(2);
});

chk('scene light count unchanged', lights() === L0, [L0, lights()]);
chk('no console errors / warnings', errs.length === 0, errs.slice(0, 8));
INFO.snd = Array.from(new Set(SND.filter((n) => /^(mine|smelt|craft|gem|error)/.test(n))));
return done();
