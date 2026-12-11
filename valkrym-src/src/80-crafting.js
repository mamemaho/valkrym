// VALKRYM — 80-crafting.js
// Progression: character level / XP, stat points, engram (tech tree) unlocks, trainable skills and crafting.
// v2 (contract §19.8): the whole Kattegat economy — wallet, traders, tavern services, buffs, quests, voyages.
// Pure game logic — no scene objects, no lights, no DOM. Everything that is saved is plain JSON.
// TAG for private top-level helpers: CRF_

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Tuning
// ─────────────────────────────────────────────────────────────────────────────────────────────
const CRF_MAX_LEVEL = 60;             // character level cap (everything is affordable at ~16)
const CRF_MAX_SKILL = 25;             // skill level cap (contract: 1..25)
const CRF_STATION_RANGE = 8;          // metres: a crafting station counts as "near"
const CRF_XP_BASE = 40;               // xpForLevel(l) = round(40 × l^1.55)
const CRF_XP_EXP = 1.55;
const CRF_SKILL_XP_BASE = 30;         // skillXpForLevel(l) = round(30 × l^1.5)
const CRF_SKILL_XP_EXP = 1.5;
const CRF_LEVEL_HEAL = 0.25;          // fraction of max hp restored per gained level
const CRF_MAX_BATCH = 999;            // upper bound for craft counts

// Stat points (ARK-style: every point is a sizeable boost). `key` = field in G.player.attr.
const CRF_STATS = {
  hp:      { id: 'hp',      key: 'maxHp',      base: 100, inc: 20,   name: 'Leben',    icon: 'hp',
             desc: 'Mehr Lebenspunkte – du überstehst Bisse, Hauer und Stürze länger.' },
  stamina: { id: 'stamina', key: 'maxStamina', base: 100, inc: 15,   name: 'Ausdauer', icon: 'stamina',
             desc: 'Mehr Ausdauer für Sprint, Schwimmen, Rollen und lange Kämpfe.' },
  melee:   { id: 'melee',   key: 'melee',      base: 1.0, inc: 0.08, name: 'Nahkampf', icon: 'melee',
             desc: 'Mehr Schaden mit allen Waffen und Werkzeugen.' },
  carry:   { id: 'carry',   key: 'carry',      base: 120, inc: 25,   name: 'Traglast', icon: 'carry',
             desc: 'Mehr Gewicht tragen, bevor du langsamer wirst.' }
};
const CRF_STAT_IDS = ['hp', 'stamina', 'melee', 'carry'];
const CRF_STAT_ALIAS = { maxHp: 'hp', health: 'hp', leben: 'hp', maxStamina: 'stamina', ausdauer: 'stamina',
  damage: 'melee', nahkampf: 'melee', weight: 'carry', traglast: 'carry' };

// Short station names used in requirement hints ("Benötigt: Werkbank in der Nähe").
const CRF_STATION_NAMES = { campfire: 'Lagerfeuer', workbench: 'Werkbank', furnace: 'Schmelzofen' };
const CRF_STATION_IDS = ['campfire', 'workbench', 'furnace'];

// What a skill's multiplier does, for UI lines like "+12 % Holzertrag".
const CRF_SKILL_EFFECT = {
  woodcutting: 'Holzertrag',
  mining: 'Stein- & Erzertrag',
  weapons: 'Waffenschaden',
  athletics: 'Ausdauerkosten',
  beastmaster: 'Zähmtempo & Gefährtenstärke'
};

// Table order (stable secondary sort key) for recipes and engrams.
const CRF_RECIPE_ORDER = {};
const CRF_ENGRAM_ORDER = {};
(function CRF_indexTables() {
  let i = 0;
  for (const id in RECIPES) CRF_RECIPE_ORDER[id] = i++;
  i = 0;
  for (const id in ENGRAMS) CRF_ENGRAM_ORDER[id] = i++;
})();

// ─────────────────────────────────────────────────────────────────────────────────────────────
// v2 "Kattegat-Außenposten" (contract §19.8): wallet, traders, tavern, buffs, quests, voyages.
// Everything below is plain data — the UI renders it as it is (names, texts, icon keys, prices in Hacksilber).
// ─────────────────────────────────────────────────────────────────────────────────────────────
const CRF_MAX_SILVER = 9999999;       // wallet cap (Hacksilber)
const CRF_RUMOR_TIME = 300;           // seconds an alpha rumour stays marked (contract §19.9)
const CRF_QUEST_SCAN = 0.5;           // seconds between cheap quest re-checks in update()
const CRF_REASON_MONEY = 'Nicht genug Silber';
const CRF_REASON_SPACE = 'Inventar voll';
const CRF_PREP_NOTE = 'In Vorbereitung – Schiffe werden für die große Überfahrt ausgerüstet';

// Traders. `buys`: what the trader pays per piece. `offers`: id defaults to the item id of `give`, name / desc / icon default
// to that item's own. `needs` = materials the trader additionally takes from the bag ("forged to order").
// Balance (see notes): a wolf is worth ≈ 30 silver in loot, a bear ≈ 90, a quest 50–480 → iron gear after a few hours,
// the rune axe is a real goal. No offer can be resold or handed in for more than it costs.
const CRF_TRADER_DEFS = {
  smith: {
    name: 'Brokk Eisenfaust', title: 'Waffenschmied', icon: 'npc_smith',
    greeting: 'Eisen lügt nicht, Fremder. Leg dein Silber auf den Amboss – oder bring mir Erz, Leder und Pelze.',
    buys: { iron_ore: 3, iron_ingot: 10, hide: 3, fur: 4, wolf_pelt: 14, bear_pelt: 40 },
    offers: [
      { give: { spear: 1 }, price: 35 },
      { give: { round_shield: 1 }, price: 70 },
      { give: { iron_axe: 1 }, price: 150 },
      { give: { iron_pick: 1 }, price: 150 },
      { give: { war_axe: 1 }, price: 190 },
      { give: { iron_sword: 1 }, price: 280 },
      { give: { iron_helmet: 1 }, price: 180 },
      { give: { iron_armor: 1 }, price: 450 },
      { give: { frostbite_axe: 1 }, price: 700, needs: { iron_ingot: 6 },
        desc: 'Runenwaffe, auf Bestellung geschmiedet: Brokk faltet deine sechs Eisenbarren und ritzt Frostrunen in die Schneide. ' +
              'Jeder Hieb beißt zusätzlich mit eisiger Kälte.' }
    ]
  },
  stable: {
    name: 'Halvar Rossknecht', title: 'Stallmeister', icon: 'npc_stable',
    greeting: 'Ein gutes Tier trägt dich weiter als jedes Schwert. Sättel, Futter, Vorräte – was brauchst du?',
    buys: { raw_meat: 2, cooked_meat: 4, berries: 1, apple: 2, mammoth_tusk: 60 },
    offers: [
      { give: { horse_saddle: 1 }, price: 240 },
      { give: { bear_saddle: 1 }, price: 480 },
      { give: { mammoth_saddle: 1 }, price: 950 },
      { id: 'bundle_narco', give: { narco_berries: 15 }, price: 45, name: 'Narkosebeeren-Bündel (×15)',
        desc: 'Ein Leinenbeutel voll dunkler Beeren – genug Sud für eine Betäubungskeule oder eine Handvoll Betäubungspfeile.' },
      { id: 'bundle_wood', give: { wood: 40 }, price: 60, name: 'Holzbündel (×40)',
        desc: 'Vierzig abgelagerte Scheite, verschnürt und trocken. Für Eilige, die lieber bauen als fällen.' },
      { id: 'bundle_stone', give: { stone: 40 }, price: 80, name: 'Steinladung (×40)',
        desc: 'Ein Karren behauener Fjordsteine – für Feuerstellen, Öfen und Fundamente.' },
      { id: 'bundle_fiber', give: { fiber: 30 }, price: 48, name: 'Faserbündel (×30)',
        desc: 'Gehechelte Pflanzenfasern, bereit für Schnur, Sehnen und Bindungen.' }
    ]
  },
  inn: {
    name: 'Gunnar Methorn', title: 'Tavernenwirt', icon: 'npc_inn',
    greeting: 'Setz dich ans Feuer, Wanderer! Met, Eintopf und ein warmes Lager – für ein paar Stücke Hacksilber.',
    buys: {},
    offers: [
      { give: { heal_mead: 1 }, price: 30 },
      { give: { berserker_mead: 1 }, price: 55 },
      { give: { skald_stew: 1 }, price: 40 },
      { give: { mana_mead: 1 }, price: 45 },      // v5 (§22.15): Mana-Met – 60 Mana + Runenfluss
      { give: { cooked_meat: 1 }, price: 9 },
      { give: { waterskin_full: 1 }, price: 25 }
    ]
  }
};
const CRF_TRADER_IDS = ['smith', 'stable', 'inn'];

// Tavern services (prices in Hacksilber).
const CRF_TAVERN = {
  restPrice: 15, sleepPrice: 35, rumorPrice: 60,
  services: [
    { id: 'rest', act: 'tavern-rest', icon: 'rest', price: 15, name: 'Rast am Herdfeuer',
      desc: 'Eine Schale Eintopf, ein Horn Dünnbier, ein Platz am Feuer: Leben, Ausdauer, Hunger und Durst sind wieder voll.' },
    { id: 'sleep', act: 'tavern-sleep', icon: 'rest', price: 35, name: 'Nachtlager im Langhaus',
      desc: 'Ein fellgepolstertes Lager bis zum Morgengrauen. Du erwachst satt, ausgeruht und bei Tageslicht.' },
    { id: 'rumor', act: 'tavern-rumor', icon: 'rumor', price: 60, name: 'Gerücht kaufen',
      desc: 'Für eine Handvoll Silber verrät der Wirt, wo die Jäger zuletzt eine Alpha-Bestie gesehen haben. ' +
            'Die Fährte bleibt fünf Minuten auf deiner Karte markiert.' }
  ]
};

const CRF_CAPTAIN = {
  id: 'captain', name: 'Sigurd Wellenbrecher', title: 'Kapitän', icon: 'npc_captain',
  greeting: 'Die See ruft, Landgänger. Noch liegen meine Drachen am Tau – aber nicht mehr lange.',
  talk: [
    'Jenseits des Fjords liegen Länder, von denen deine Insel nur träumt: Inseln im ewigen Nebel, Fjorde aus blauem Eis – und eine Küste, an der die Götter selbst wandeln sollen.',
    'Meine Mannschaft kalfatert die Planken, die Segelmacher nähen Tag und Nacht. Sobald Proviant und Ruderer beisammen sind, stechen wir in See.',
    'Spar dein Gold, schärf deine Axt und zähme dir ein starkes Tier. Wer mit mir fährt, kehrt als Jarl zurück – oder gar nicht.'
  ]
};

// Sea voyages (data-driven; all still "in preparation"). `price` = priceGold × 100 Hacksilber, `danger` 1..5 (+ `dangerText`).
const CRF_VOYAGES = [
  { id: 'mist_isles', name: 'Nebelinseln', icon: 'voyage', priceGold: 12, days: 3, danger: 3, dangerText: 'Tückisch',
    desc: 'Ein Archipel, das die Seekarten nur als grauen Fleck kennen. Zwischen den Nebelbänken liegen versunkene Hügelgräber, ' +
          'und in mondlosen Nächten kreuzen dort Schiffe, die kein Lebender rudert.',
    lure: 'Grabschätze, Nebelstahl und zahme Seeadler' },
  { id: 'ice_fjords', name: 'Eis-Fjorde', icon: 'voyage', priceGold: 25, days: 6, danger: 4, dangerText: 'Gefährlich',
    desc: 'Hoch im Norden kalben blaue Gletscher ins schwarze Meer. Gebein von Frostriesen ragt aus dem Eis, und wer die ' +
          'Walrossherden findet, kehrt mit Elfenbein beladen heim – wenn er heimkehrt.',
    lure: 'Elfenbein, Frosterz und der weiße Bär' },
  { id: 'asgard_coast', name: 'Asgard-Küste', icon: 'voyage', priceGold: 60, days: 12, danger: 5, dangerText: 'Tödlich',
    desc: 'Jenseits des Weltenrands, wo das Nordlicht das Wasser berührt, soll eine goldene Küste liegen. Nur wer von den ' +
          'Göttern geprüft wurde, findet die Durchfahrt – die Skalden nennen sie Bifrösts Schatten.',
    lure: 'Runen der Asen und Ruhm, der die Zeiten überdauert' }
];

// Buffs (contract §19.2 / §19.8).
const CRF_BUFFS = {
  berserker: { id: 'berserker', name: 'Berserkerwut', icon: 'buff_berserker', dur: 300, melee: 1.25, drain: 1,
               desc: '+25 % Nahkampfschaden',
               startText: 'Berserkerwut! +25 % Nahkampfschaden', endText: 'Die Berserkerwut verraucht.' },
  skald:     { id: 'skald', name: 'Skaldenlied', icon: 'buff_skald', dur: 600, melee: 1, drain: 0.5,
               desc: 'Hunger und Durst sinken nur halb so schnell',
               startText: 'Skaldenlied im Herzen: Hunger und Durst sinken nur halb so schnell', endText: 'Das Skaldenlied verklingt.' },
  // v5 (§22.15): Mana-Met. The regen factor itself (MAGIC.MANA_BUFF 1.5) is applied by 65-magic via hasBuff('mana').
  mana:      { id: 'mana', name: 'Runenfluss', icon: 'buff_mana', dur: 180, melee: 1, drain: 1,
               desc: '+50 % Mana-Regeneration',
               startText: 'Runenfluss: Dein Mana kehrt 50 % schneller zurück.', endText: 'Der Runenfluss verebbt.' }
};
const CRF_BUFF_IDS = ['berserker', 'skald', 'mana'];

// Quests: always three, one per category (slot 0 hunt, 1 gather, 2 tame). Pool entries:
//   min = character level from which the target is offered, w = pick weight, lo..hi = count range (the upper end opens up
//   with the level), step = count granularity, s / x = [base, per unit] silver / XP, one / many = German task line.
// The first entry of each pool with its `lo` count is the starter quest of a fresh saga.
const CRF_QUEST_CATS = ['hunt', 'gather', 'tame'];
const CRF_QUEST_CAT_NAMES = { hunt: 'Jagd', gather: 'Sammeln', tame: 'Zähmen' };
const CRF_QUEST_ICONS = { hunt: 'quest_hunt', gather: 'quest_gather', tame: 'quest_tame' };
const CRF_QUEST_POOL = {
  hunt: [
    { target: 'deer', min: 1, w: 3, lo: 2, hi: 4, step: 1, s: [30, 12], x: [40, 15], title: 'Wildbret für die Tafel',
      one: 'Erlege einen Hirsch. Der Wirt braucht frisches Wildbret für das Fest der Jarle.',
      many: 'Erlege {n} Hirsche. Der Wirt braucht frisches Wildbret für das Fest der Jarle.' },
    { target: 'boar', min: 1, w: 3, lo: 2, hi: 3, step: 1, s: [40, 20], x: [50, 25], title: 'Hauer und Borsten',
      one: 'Erlege ein Wildschwein. Die Rotte wühlt die Äcker vor der Palisade um.',
      many: 'Erlege {n} Wildschweine. Die Rotte wühlt die Äcker vor der Palisade um.' },
    { target: 'wolf', min: 3, w: 3, lo: 2, hi: 4, step: 1, s: [50, 30], x: [60, 35], title: 'Schatten im Unterholz',
      one: 'Erlege einen Schattenwolf. Das Rudel schleicht nachts zu nah an die Herden.',
      many: 'Erlege {n} Schattenwölfe. Das Rudel schleicht nachts zu nah an die Herden.' },
    { target: 'bear', min: 6, w: 1.5, lo: 1, hi: 2, step: 1, s: [160, 110], x: [120, 100], title: 'Der Schrecken der Wälder',
      one: 'Erlege einen Nordischen Bären. Zwei Holzfäller sind nicht aus dem Wald zurückgekehrt.',
      many: 'Erlege {n} Nordische Bären. Zwei Holzfäller sind nicht aus dem Wald zurückgekehrt.' },
    { target: 'mammoth', min: 10, w: 0.8, lo: 1, hi: 1, step: 1, s: [0, 480], x: [0, 400], title: 'Riese der Tundra',
      one: 'Erlege ein Wollmammut. Sein Elfenbein soll den Hochsitz des Jarls schmücken.',
      many: 'Erlege {n} Wollmammuts. Ihr Elfenbein soll den Hochsitz des Jarls schmücken.' }
  ],
  gather: [
    { target: 'wood', min: 1, w: 3, lo: 25, hi: 60, step: 5, s: [30, 0.8], x: [40, 1], title: 'Pfähle für die Palisade',
      many: 'Bringe {n} Holz zum Queststein. Der Wintersturm hat Lücken in die Palisade gerissen.' },
    { target: 'stone', min: 1, w: 3, lo: 20, hi: 40, step: 5, s: [35, 0.9], x: [40, 1.2], title: 'Steine für den Hafendamm',
      many: 'Bringe {n} Stein zum Queststein. Die Brandung nagt am Damm vor den Langschiffen.' },
    { target: 'fiber', min: 1, w: 2, lo: 20, hi: 30, step: 5, s: [30, 0.5], x: [45, 0.6], title: 'Tauwerk für die Drachen',
      many: 'Bringe {n} Pflanzenfasern zum Queststein. Die Seiler drehen neues Tauwerk für die Langschiffe.' },
    { target: 'berries', min: 1, w: 2, lo: 20, hi: 30, step: 5, s: [35, 1], x: [40, 1], title: 'Beeren für den Met',
      many: 'Bringe {n} Beeren zum Queststein. Der Wirt setzt ein neues Fass Beerenmet an.' },
    { target: 'raw_meat', min: 1, w: 2, lo: 6, hi: 10, step: 1, s: [40, 5], x: [40, 5], title: 'Fleisch für die Kessel',
      many: 'Bringe {n} Rohes Fleisch zum Queststein. Die Mannschaft der Langschiffe will verköstigt werden.' },
    { target: 'flint', min: 2, w: 2, lo: 15, hi: 25, step: 5, s: [35, 1.6], x: [40, 1.6], title: 'Feuerstein für Pfeilspitzen',
      many: 'Bringe {n} Feuerstein zum Queststein. Die Wachen brauchen neue Pfeile für die langen Nächte.' },
    { target: 'hide', min: 2, w: 2, lo: 6, hi: 10, step: 1, s: [40, 6], x: [45, 6], title: 'Leder für die Sattlerei',
      many: 'Bringe {n} Leder zum Queststein. Der Stallmeister lässt neues Zaumzeug nähen.' },
    { target: 'fur', min: 4, w: 2, lo: 6, hi: 10, step: 1, s: [50, 8], x: [60, 8], title: 'Felle gegen den Frost',
      many: 'Bringe {n} Fell zum Queststein. Die Ruderer brauchen warme Mäntel für die Fahrt nach Norden.' },
    { target: 'iron_ore', min: 4, w: 2, lo: 10, hi: 20, step: 5, s: [60, 5], x: [70, 5], title: 'Erz für die Esse',
      many: 'Bringe {n} Eisenerz zum Queststein. Der Schmied braucht Nachschub für Nieten und Klingen.' }
  ],
  tame: [
    { target: 'boar', min: 1, w: 3, lo: 1, hi: 1, step: 1, s: [0, 120], x: [0, 120], title: 'Ein Keiler für den Pferch',
      one: 'Zähme ein Wildschwein. Betäube es, füttere es mit Beeren – und zeig dem Außenposten, dass du mit Tieren umgehen kannst.',
      many: 'Zähme {n} Wildschweine. Betäube sie und füttere sie mit Beeren.' },
    { target: 'horse', min: 1, w: 2.5, lo: 1, hi: 1, step: 1, s: [0, 180], x: [0, 180], title: 'Ross des Nordens',
      one: 'Zähme ein Nordisches Wildpferd. Wer ein Ross der Auen bändigt, dem steht die ganze Insel offen.',
      many: 'Zähme {n} Nordische Wildpferde.' },
    { target: 'wolf', min: 4, w: 2.5, lo: 1, hi: 1, step: 1, s: [0, 160], x: [0, 160], title: 'Wolfsbruder',
      one: 'Zähme einen Schattenwolf. Ein Wolf an deiner Seite ist mehr wert als drei Schildbrüder.',
      many: 'Zähme {n} Schattenwölfe.' },
    { target: 'bear', min: 8, w: 1.2, lo: 1, hi: 1, step: 1, s: [0, 320], x: [0, 280], title: 'Bärenbändiger',
      one: 'Zähme einen Nordischen Bären. Nur wenige haben es gewagt – noch weniger haben es überlebt.',
      many: 'Zähme {n} Nordische Bären.' },
    { target: 'mammoth', min: 12, w: 0.7, lo: 1, hi: 1, step: 1, s: [0, 500], x: [0, 400], title: 'Herr der Tundra',
      one: 'Zähme ein Wollmammut. Wer den Riesen der Tundra reitet, von dem singen die Skalden noch in hundert Wintern.',
      many: 'Zähme {n} Wollmammuts.' }
  ]
};

// Rumour texts.
const CRF_DIRS = ['Norden', 'Nordosten', 'Osten', 'Südosten', 'Süden', 'Südwesten', 'Westen', 'Nordwesten'];
const CRF_REGIONS = { forest: 'in den Wäldern', tundra: 'in der Tundra', mountain: 'im Gebirge', meadow: 'auf den Auen', beach: 'an der Küste' };
const CRF_RUMOR_FLAVOR = {
  wolf: 'Sein Geheul lässt selbst das eigene Rudel verstummen.',
  bear: 'Seine Pranken haben schon drei Jäger das Leben gekostet.',
  mammoth: 'Unter seinem Tritt bebt die halbe Tundra.'
};

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Private helpers
// ─────────────────────────────────────────────────────────────────────────────────────────────
let CRF_scratch = new Int32Array(64);         // simulated slot counts for the "does the output fit" test

function CRF_int(v, min, max, def) {
  v = Math.floor(Number(v));
  if (!Number.isFinite(v)) return def;
  return v < min ? min : (v > max ? max : v);
}

function CRF_num(v, min, max, def) {
  v = Number(v);
  if (!Number.isFinite(v)) return def;
  return v < min ? min : (v > max ? max : v);
}

// Sanitises a craft batch count: integer in 1..CRF_MAX_BATCH.
function CRF_count(c) {
  c = Math.floor(Number(c));
  if (!(c >= 1)) return 1;
  return c > CRF_MAX_BATCH ? CRF_MAX_BATCH : c;
}

function CRF_own(obj, key) { return typeof key === 'string' && Object.prototype.hasOwnProperty.call(obj, key); }

function CRF_notify(text, kind) {
  const ui = G.ui;
  if (ui && typeof ui.notify === 'function') ui.notify(text, kind);
}

function CRF_sound(name) {
  const a = G.audio;
  if (a && typeof a.play === 'function') a.play(name);
}

function CRF_emit(name, payload) {
  if (G.events) G.events.emit(name, payload);
}

// "3 Goldmünzen 45 Hacksilber" — core's formatMoney (contract §19.2) when present, otherwise the same format locally.
function CRF_money(silver) {
  silver = Math.max(0, Math.floor(Number(silver)) || 0);
  if (typeof formatMoney === 'function') return formatMoney(silver);
  const g = Math.floor(silver / 100), s = silver % 100;
  const gold = g > 0 ? g + (g === 1 ? ' Goldmünze' : ' Goldmünzen') : '';
  if (gold && s === 0) return gold;
  return (gold ? gold + ' ' : '') + s + ' Hacksilber';
}

// "5:00" (buff timers).
function CRF_mmss(sec) {
  sec = Math.max(0, Math.ceil(Number(sec) || 0));
  const s = sec % 60;
  return Math.floor(sec / 60) + ':' + (s < 10 ? '0' : '') + s;
}

function CRF_round5(v) { return Math.max(5, Math.round(v / 5) * 5); }

// Pool entry of a quest target (null if that category does not offer it or the core tables do not know the id).
function CRF_questEntry(cat, target) {
  const pool = CRF_own(CRF_QUEST_POOL, cat) ? CRF_QUEST_POOL[cat] : null;
  if (!pool || typeof target !== 'string') return null;
  for (let i = 0; i < pool.length; i++) {
    if (pool[i].target === target) return CRF_own(cat === 'gather' ? ITEMS : CREATURE_DEFS, target) ? pool[i] : null;
  }
  return null;
}

// Builds the public trader object from its definition; offers whose items the core tables do not know are left out.
function CRF_buildTrader(id) {
  const src = CRF_TRADER_DEFS[id];
  const t = { id, name: src.name, title: src.title, icon: src.icon, greeting: src.greeting, buys: {}, offers: [] };
  for (const item in src.buys) if (CRF_own(ITEMS, item) && src.buys[item] > 0) t.buys[item] = src.buys[item];
  for (let i = 0; i < src.offers.length; i++) {
    const o = src.offers[i];
    let main = null, known = true;
    for (const item in o.give) { if (!CRF_own(ITEMS, item)) known = false; else if (main === null) main = item; }
    if (o.needs) for (const item in o.needs) if (!CRF_own(ITEMS, item)) known = false;
    if (!known || main === null) continue;
    const def = ITEMS[main];
    const offer = {
      id: o.id || main, name: o.name || def.name, desc: o.desc || def.desc || '', icon: o.icon || main,
      price: o.price, priceText: CRF_money(o.price), give: Object.assign({}, o.give)
    };
    if (o.needs) { offer.needs = Object.assign({}, o.needs); offer.needsText = formatCost(o.needs); }
    t.offers.push(offer);
  }
  return t;
}

function CRF_engramPointsFor(level) { return 3 + Math.floor(level / 2); }

// "1,08" style trimming is not needed in the UI — percentages are shown as whole numbers.
function CRF_percent(mult) { return Math.round((mult - 1) * 100); }

// Would `outCount` × `outId` fit into `inv` after `cost × mult` has been removed?
// Mirrors Inventory semantics exactly (removal from the last slots first, stacks topped up before empty slots are used)
// without mutating the inventory and without allocating.
function CRF_fits(inv, cost, mult, outId, outCount) {
  const def = ITEMS[outId];
  if (!def || !inv) return false;
  const n = inv.size, slots = inv.slots;
  if (CRF_scratch.length < n) CRF_scratch = new Int32Array(n);
  const c = CRF_scratch;
  for (let i = 0; i < n; i++) { const s = slots[i]; c[i] = s ? s.count : 0; }
  if (cost) {
    for (const id in cost) {
      let need = Math.floor(cost[id]) * mult;
      for (let i = n - 1; i >= 0 && need > 0; i--) {
        const s = slots[i];
        if (s && s.id === id && c[i] > 0) {
          const take = c[i] < need ? c[i] : need;
          c[i] -= take; need -= take;
        }
      }
    }
  }
  const max = def.stack > 0 ? def.stack : 1;
  let space = 0;
  for (let i = 0; i < n; i++) {
    const s = slots[i];
    if (!s || c[i] <= 0) space += max;
    else if (s.id === outId && max > 1 && c[i] < max) space += max - c[i];
    if (space >= outCount) return true;
  }
  return space >= outCount;
}

// XP for one execution of a recipe: the table value, or (fallback) an estimate from the recipe's complexity.
function CRF_recipeXP(r) {
  if (!r) return 0;
  if (r.xp > 0) return r.xp;
  let units = 0;
  for (const id in r.cost) {
    const w = id === 'iron_ingot' ? 3 : ((id === 'hide' || id === 'fur' || id === 'iron_ore') ? 1.5 : 1);
    units += r.cost[id] * w;
  }
  return Math.max(1, Math.round(1 + units * 0.55 + (r.station ? 2 : 0)));
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// CraftingAndSkillSystem
// ─────────────────────────────────────────────────────────────────────────────────────────────
class CraftingAndSkillSystem {
  constructor() {
    this.level = 1;
    this.xp = 0;                      // progress inside the current level (0 .. xpForLevel(level))
    this.totalXp = 0;                 // lifetime XP (statistics)
    this.statPoints = 0;
    this.engramPoints = 0;
    this.unlocked = new Set();        // engram ids
    this.skills = {};                 // { [skillId]: { level, xp } }
    this.statSpent = { hp: 0, stamina: 0, melee: 0, carry: 0 };   // stat points invested per stat
    this.crafted = {};                // { [recipeId]: times crafted } (first craft of a recipe grants bonus XP)
    this.lastReason = '';             // German reason of the last failed craft()/unlockEngram()/spendStat()
    this.maxLevel = CRF_MAX_LEVEL;
    this.maxSkillLevel = CRF_MAX_SKILL;
    this._statsFromSave = false;      // a save told us the invested stat points → we may re-apply them to the player
    this._inited = false;

    // XP tables (index = level): need[l] = xp from l to l+1; cumulative[l] = total xp required to reach level l.
    this._xpNeed = new Float64Array(CRF_MAX_LEVEL + 2);
    this._xpCum = new Float64Array(CRF_MAX_LEVEL + 2);
    for (let l = 1; l <= CRF_MAX_LEVEL + 1; l++) {
      this._xpNeed[l] = Math.round(CRF_XP_BASE * Math.pow(l, CRF_XP_EXP));
      this._xpCum[l] = l > 1 ? this._xpCum[l - 1] + this._xpNeed[l - 1] : 0;
    }
    this._skillNeed = new Float64Array(CRF_MAX_SKILL + 2);
    for (let l = 1; l <= CRF_MAX_SKILL + 1; l++) {
      this._skillNeed[l] = Math.round(CRF_SKILL_XP_BASE * Math.pow(l, CRF_SKILL_XP_EXP));
    }

    for (const id in SKILLS) this.skills[id] = { level: 1, xp: 0 };

    // ── v2 economy (contract §19.8) — built from this module's tables and the core tables only ─────────────
    this.silver = 0;                  // wallet: total in Hacksilber (int ≥ 0)
    this.traders = {};                // { smith, stable, inn }
    for (let i = 0; i < CRF_TRADER_IDS.length; i++) this.traders[CRF_TRADER_IDS[i]] = CRF_buildTrader(CRF_TRADER_IDS[i]);
    this.tavern = {
      restPrice: CRF_TAVERN.restPrice, sleepPrice: CRF_TAVERN.sleepPrice, rumorPrice: CRF_TAVERN.rumorPrice,
      services: CRF_TAVERN.services.map((s) => Object.assign({ priceText: CRF_money(s.price) }, s))
    };
    this.captain = { id: CRF_CAPTAIN.id, name: CRF_CAPTAIN.name, title: CRF_CAPTAIN.title, icon: CRF_CAPTAIN.icon,
                     greeting: CRF_CAPTAIN.greeting, talk: CRF_CAPTAIN.talk.slice() };
    this.voyages = CRF_VOYAGES.map((v) => Object.assign({
      price: v.priceGold * 100, priceText: CRF_money(v.priceGold * 100), status: 'prep', note: CRF_PREP_NOTE
    }, v));
    this.buffs = { berserker: 0, skald: 0, mana: 0 };         // seconds left per buff (0 = inactive)
    this._buffTotal = { berserker: 0, skald: 0, mana: 0 };    // duration the running buff was started with (progress rings)
    this._buffRows = {};                              // reused result rows of activeBuffs()
    for (let i = 0; i < CRF_BUFF_IDS.length; i++) {
      const b = CRF_BUFFS[CRF_BUFF_IDS[i]];
      this._buffRows[b.id] = { id: b.id, name: b.name, icon: b.icon, left: 0, total: 0, desc: b.desc };
    }
    this._buffList = [];
    this.quests = [null, null, null];                 // slot 0 hunt, 1 gather, 2 tame
    this.questsDone = 0;                              // lifetime number of claimed quests
    this.lastRumor = '';                              // text of the last bought rumour (not saved)
    this._questSeq = 0;                               // uid counter
    this._questRes = [{ have: 0, need: 1, ready: false }, { have: 0, need: 1, ready: false }, { have: 0, need: 1, ready: false }];
    this._questNone = { have: 0, need: 1, ready: false };
    this._scanT = 0;

    this._reset();
  }

  // Back to a fresh character (keeps the identity of `unlocked`, `skills[..]`, `statSpent`).
  _reset() {
    this.level = 1;
    this.xp = 0;
    this.totalXp = 0;
    this.statPoints = 0;
    this.engramPoints = 0;
    this.unlocked.clear();
    for (const id in ENGRAMS) if (ENGRAMS[id].starter) this.unlocked.add(id);
    for (const id in this.skills) { this.skills[id].level = 1; this.skills[id].xp = 0; }
    for (let i = 0; i < CRF_STAT_IDS.length; i++) this.statSpent[CRF_STAT_IDS[i]] = 0;
    this.crafted = {};
    this.lastReason = '';
    this._statsFromSave = false;
    // v2: empty purse, no buffs, the three starter quests
    this.silver = 0;
    for (let i = 0; i < CRF_BUFF_IDS.length; i++) { this.buffs[CRF_BUFF_IDS[i]] = 0; this._buffTotal[CRF_BUFF_IDS[i]] = 0; }
    this.questsDone = 0;
    this.lastRumor = '';
    this._questSeq = 0;
    for (let i = 0; i < CRF_QUEST_CATS.length; i++) this.quests[i] = this._starterQuest(CRF_QUEST_CATS[i]);
    this._scanT = 0;
  }

  init() {
    if (this._inited) return;
    this._inited = true;
    this._syncNpcNames();
    const ev = G.events;
    if (!ev) return;
    // After a save was applied (in whatever order the systems were restored) make sure the player's attributes
    // match the invested stat points; quests are re-evaluated against the restored bag.
    ev.on('loaded', () => {
      if (this._statsFromSave) this._syncPlayerStats();
      this._checkQuests(true);
      // the rumour trail is saved by the creatures; the innkeeper's words are re-told from it (creatures load last)
      const cs = G.creatures, t = !this.lastRumor && cs && typeof cs.rumorTarget === 'function' ? cs.rumorTarget() : null;
      if (t && t.pos) this.lastRumor = this._rumorText({ creature: t, species: t.species, name: typeof t.displayName === 'function' ? t.displayName() : '' });
    });
    // quest counters (contract §19.5 / §19.8)
    ev.on('creatureKilled', (e) => this._onCreatureKilled(e));
    ev.on('tamed', (c) => this._onTamed(c));
    ev.on('invChanged', (inv) => { if (inv === G.inv) this._checkQuests(false); });
  }

  // The world names the villagers (G.world.village.npcs); the trader sheets show the same names.
  _syncNpcNames() {
    const v = G.world && G.world.village, npcs = v && v.npcs;
    if (!Array.isArray(npcs)) return;
    for (let i = 0; i < npcs.length; i++) {
      const n = npcs[i];
      if (!n || typeof n.name !== 'string' || !n.name) continue;
      if (CRF_own(this.traders, n.id)) this.traders[n.id].name = n.name;
      else if (n.id === 'captain') this.captain.name = n.name;
    }
  }

  // ── character level / XP ───────────────────────────────────────────────────────────────────
  // XP needed to advance from `level` to `level + 1` (default: the current level).
  xpForLevel(level = this.level) {
    let l = Math.floor(Number(level));
    if (!(l >= 1)) l = 1;
    if (l <= CRF_MAX_LEVEL + 1) return this._xpNeed[l];
    return Math.round(CRF_XP_BASE * Math.pow(l, CRF_XP_EXP));
  }

  // Total XP required to reach `level` from a fresh character.
  totalXpForLevel(level = this.level) {
    const l = CRF_int(level, 1, CRF_MAX_LEVEL + 1, 1);
    return this._xpCum[l];
  }

  // 0..1 progress of the XP bar.
  xpProgress() {
    const need = this.xpForLevel(this.level);
    if (!(need > 0)) return 0;
    const t = this.xp / need;
    return t < 0 ? 0 : (t > 1 ? 1 : t);
  }

  xpToNext() {
    if (this.level >= CRF_MAX_LEVEL) return 0;
    return Math.max(0, this.xpForLevel(this.level) - this.xp);
  }

  engramPointsForLevel(level) { return CRF_engramPointsFor(CRF_int(level, 1, 9999, 1)); }

  // Adds character XP. Handles multi-level-ups. Returns the number of levels gained.
  addXP(n) {
    n = Number(n);
    if (!(n > 0) || !Number.isFinite(n)) return 0;
    this.totalXp += n;
    const prev = this.level;
    let engramGain = 0;
    if (prev >= CRF_MAX_LEVEL) {
      const cap = this.xpForLevel(CRF_MAX_LEVEL);
      this.xp = Math.min(cap, this.xp + n);
    } else {
      this.xp += n;
      let need = this.xpForLevel(this.level);
      while (this.level < CRF_MAX_LEVEL && this.xp >= need) {
        this.xp -= need;
        this.level++;
        this.statPoints++;
        const pts = CRF_engramPointsFor(this.level);
        this.engramPoints += pts;
        engramGain += pts;
        need = this.xpForLevel(this.level);
      }
      if (this.level >= CRF_MAX_LEVEL && this.xp > need) this.xp = need;
    }
    const gained = this.level - prev;
    if (gained > 0) this._onLevelUp(prev, gained, engramGain);
    CRF_emit('xpChanged', n);
    return gained;
  }

  _onLevelUp(prev, gained, engramGain) {
    const level = this.level;
    // a breath of new strength
    const p = G.player;
    if (p && !p.dead && typeof p.heal === 'function') {
      const maxHp = p.attr && p.attr.maxHp > 0 ? p.attr.maxHp : 100;
      p.heal(Math.round(maxHp * Math.min(1, CRF_LEVEL_HEAL * gained)));
    }
    CRF_sound('horn');
    CRF_notify('Stufe ' + level + ' erreicht!', 'level');
    // v5 (§22.15): 1 rune talent point per level (derived by G.magic.pointsTotal() = level − 1)
    CRF_notify('+' + gained + (gained === 1 ? ' Attributspunkt' : ' Attributspunkte') + ' · +' + engramGain + ' Engrammpunkte' +
      ' · +' + gained + (gained === 1 ? ' Talentpunkt' : ' Talentpunkte'), 'level');
    // engrams whose level gate just opened
    let names = '', more = 0;
    for (const id in ENGRAMS) {
      const e = ENGRAMS[id];
      if (e.level > prev && e.level <= level && !this.unlocked.has(id)) {
        if (more < 3) names += (names ? ', ' : '') + e.name;
        more++;
      }
    }
    if (names) CRF_notify('Neue Engramme: ' + names + (more > 3 ? ' …' : ''), 'info');
    const ui = G.ui;
    if (ui && typeof ui.showLevelUp === 'function') ui.showLevelUp(level);
    for (let l = prev + 1; l <= level; l++) CRF_emit('levelUp', l);
  }

  // ── skills ─────────────────────────────────────────────────────────────────────────────────
  // Skill XP needed to advance a skill from `level` to `level + 1`.
  skillXpForLevel(level) {
    let l = Math.floor(Number(level));
    if (!(l >= 1)) l = 1;
    if (l <= CRF_MAX_SKILL + 1) return this._skillNeed[l];
    return Math.round(CRF_SKILL_XP_BASE * Math.pow(l, CRF_SKILL_XP_EXP));
  }

  // Adds skill XP (fractional amounts are fine — may be called every frame). Returns the number of levels gained.
  addSkillXP(id, n) {
    const s = CRF_own(this.skills, id) ? this.skills[id] : null;
    if (!s) return 0;
    n = Number(n);
    if (!(n > 0) || !Number.isFinite(n)) return 0;
    if (s.level >= CRF_MAX_SKILL) { s.xp = 0; return 0; }
    s.xp += n;
    const prev = s.level;
    let need = this._skillNeed[s.level];
    while (s.level < CRF_MAX_SKILL && s.xp >= need) {
      s.xp -= need;
      s.level++;
      need = this._skillNeed[s.level];
    }
    if (s.level >= CRF_MAX_SKILL) s.xp = 0;
    const gained = s.level - prev;
    if (gained > 0) {
      const def = SKILLS[id];
      CRF_sound('skillup');
      CRF_notify((def ? def.name : String(id)) + ' Stufe ' + s.level + '!', 'skill');
      for (let l = prev + 1; l <= s.level; l++) CRF_emit('skillUp', { id, level: l });
    }
    return gained;
  }

  skillLevel(id) {
    const s = CRF_own(this.skills, id) ? this.skills[id] : null;
    return s ? s.level : 1;
  }

  // Multiplier 1 + 0.06 × (level − 1): yield (woodcutting/mining), damage (weapons), taming speed (beastmaster).
  skillBonus(id) {
    const s = CRF_own(this.skills, id) ? this.skills[id] : null;
    return s ? 1 + 0.06 * (s.level - 1) : 1;
  }

  // Athletics: stamina costs are multiplied by this (1 at level 1, ≈ 0.45 at level 25).
  staminaCostMult() {
    const s = this.skills.athletics;
    return s ? 1 / (1 + 0.05 * (s.level - 1)) : 1;
  }

  // 0..1 progress of a skill bar (1 at the level cap).
  skillProgress(id) {
    const s = CRF_own(this.skills, id) ? this.skills[id] : null;
    if (!s) return 0;
    if (s.level >= CRF_MAX_SKILL) return 1;
    const need = this._skillNeed[s.level];
    const t = need > 0 ? s.xp / need : 0;
    return t < 0 ? 0 : (t > 1 ? 1 : t);
  }

  // UI line describing the current effect of a skill, e.g. "+12 % Holzertrag" / "−9 % Ausdauerkosten".
  skillBonusText(id) {
    if (!CRF_own(this.skills, id)) return '';
    const what = CRF_SKILL_EFFECT[id] || '';
    if (id === 'athletics') return '−' + Math.round((1 - this.staminaCostMult()) * 100) + ' % ' + what;
    // woodcutting: half of the yield bonus also goes into the axe damage (see CombatSystem._strikeNode)
    if (id === 'woodcutting') return '+' + CRF_percent(this.skillBonus(id)) + ' % ' + what + ' · +' + CRF_percent(1 + (this.skillBonus(id) - 1) * 0.5) + ' % Fälltempo';
    return '+' + CRF_percent(this.skillBonus(id)) + ' % ' + what;
  }

  // ── stat points ────────────────────────────────────────────────────────────────────────────
  _statDef(stat) {
    if (CRF_own(CRF_STATS, stat)) return CRF_STATS[stat];
    if (CRF_own(CRF_STAT_ALIAS, stat)) return CRF_STATS[CRF_STAT_ALIAS[stat]];
    return null;
  }

  // Invests one stat point: 'hp' (+20 maxHp) | 'stamina' (+15) | 'melee' (+0.08) | 'carry' (+25).
  spendStat(stat) {
    const def = this._statDef(stat);
    if (!def) { this.lastReason = 'Unbekanntes Attribut'; return false; }
    if (this.statPoints < 1) {
      this.lastReason = 'Keine Attributspunkte übrig';
      CRF_sound('error');
      return false;
    }
    const p = G.player;
    if (!p || !p.attr) { this.lastReason = 'Kein Charakter'; return false; }
    const attr = p.attr;
    const cur = Number.isFinite(attr[def.key]) ? attr[def.key] : def.base;
    attr[def.key] = Math.round((cur + def.inc) * 1000) / 1000;        // kills float drift of repeated +0.08
    this.statPoints--;
    this.statSpent[def.id]++;
    // the new capacity is immediately usable
    if (def.id === 'hp') {
      if (!p.dead && typeof p.heal === 'function') p.heal(def.inc);
    } else if (def.id === 'stamina') {
      if (typeof p.stamina === 'number' && Number.isFinite(p.stamina)) p.stamina = Math.min(attr.maxStamina, p.stamina + def.inc);
    }
    this.lastReason = '';
    CRF_sound('ui');
    CRF_emit('xpChanged', 0);
    return true;
  }

  // Current value of a stat for display (raw number: maxHp, maxStamina, melee multiplier, carry weight).
  statValue(stat) {
    const def = this._statDef(stat);
    if (!def) return 0;
    const p = G.player;
    const v = p && p.attr ? p.attr[def.key] : NaN;
    if (Number.isFinite(v)) return v;
    return Math.round((def.base + def.inc * this.statSpent[def.id]) * 1000) / 1000;
  }

  // Formatted value: "120", "108 %", …
  statText(stat) {
    const def = this._statDef(stat);
    if (!def) return '';
    const v = this.statValue(stat);
    return def.id === 'melee' ? Math.round(v * 100) + ' %' : String(Math.round(v));
  }

  // Everything a character sheet row needs.
  statInfo(stat) {
    const def = this._statDef(stat);
    if (!def) return null;
    return {
      id: def.id, name: def.name, icon: def.icon, desc: def.desc,
      value: this.statValue(def.id), text: this.statText(def.id),
      perPoint: def.id === 'melee' ? '+' + Math.round(def.inc * 100) + ' %' : '+' + def.inc,
      spent: this.statSpent[def.id]
    };
  }

  statIds() { return CRF_STAT_IDS.slice(); }

  // Writes base + invested points into G.player.attr (used after loading).
  _syncPlayerStats() {
    const p = G.player;
    if (!p || !p.attr) return;
    for (let i = 0; i < CRF_STAT_IDS.length; i++) {
      const def = CRF_STATS[CRF_STAT_IDS[i]];
      p.attr[def.key] = Math.round((def.base + def.inc * this.statSpent[def.id]) * 1000) / 1000;
    }
    if (typeof p.hp === 'number' && p.hp > p.attr.maxHp) p.hp = p.attr.maxHp;
    if (typeof p.stamina === 'number' && p.stamina > p.attr.maxStamina) p.stamina = p.attr.maxStamina;
  }

  // ── engrams ────────────────────────────────────────────────────────────────────────────────
  // Allocation-free gate check: 0 = can be learned now, 1 unknown, 2 already known, 3 level, 4 prerequisites, 5 points.
  _unlockBlock(engramId) {
    if (!CRF_own(ENGRAMS, engramId)) return 1;
    const e = ENGRAMS[engramId];
    if (this.unlocked.has(engramId)) return 2;
    if (this.level < e.level) return 3;
    const req = e.requires;
    if (req) {
      for (let i = 0; i < req.length; i++) if (!this.unlocked.has(req[i])) return 4;
    }
    if (this.engramPoints < (e.cost || 0)) return 5;
    return 0;
  }

  canUnlock(engramId) {
    const block = this._unlockBlock(engramId);
    if (block === 0) return { ok: true, reason: '', code: 'ok' };
    if (block === 1) return { ok: false, reason: 'Unbekanntes Engramm', code: 'unknown' };
    if (block === 2) return { ok: false, reason: 'Bereits erlernt', code: 'unlocked' };
    const e = ENGRAMS[engramId];
    if (block === 3) return { ok: false, reason: 'Benötigt Stufe ' + e.level, code: 'level' };
    if (block === 4) {
      let names = '';
      for (let i = 0; i < e.requires.length; i++) {
        const rid = e.requires[i];
        if (!this.unlocked.has(rid)) names += (names ? ', ' : '') + (CRF_own(ENGRAMS, rid) ? ENGRAMS[rid].name : rid);
      }
      return { ok: false, reason: 'Benötigt Engramm: ' + names, code: 'requires' };
    }
    return { ok: false, reason: 'Engrammpunkte fehlen: ' + ((e.cost || 0) - this.engramPoints), code: 'points' };
  }

  unlockEngram(id) {
    const res = this.canUnlock(id);
    if (!res.ok) {
      this.lastReason = res.reason;
      if (res.code !== 'unlocked') CRF_sound('error');
      return false;
    }
    const e = ENGRAMS[id];
    const eraBefore = this.currentEra();
    this.engramPoints -= e.cost || 0;
    this.unlocked.add(id);
    this.lastReason = '';
    CRF_sound('rune');
    CRF_notify('Engramm erlernt: ' + e.name, 'info');
    if (e.era > eraBefore) {
      const era = ERAS[e.era - 1];
      if (era) CRF_notify('Neue Ära: ' + era.name, 'level');
    }
    CRF_emit('engramUnlocked', id);
    return true;
  }

  // 'unlocked' | 'available' (can be learned right now) | 'locked'
  engramState(id) {
    const block = this._unlockBlock(id);
    return block === 2 ? 'unlocked' : (block === 0 ? 'available' : 'locked');
  }

  // Engram ids of an era (1..4), sorted by level gate, then table order.
  engramsForEra(era) {
    const out = [];
    for (const id in ENGRAMS) if (ENGRAMS[id].era === era) out.push(id);
    out.sort((a, b) => (ENGRAMS[a].level - ENGRAMS[b].level) || (CRF_ENGRAM_ORDER[a] - CRF_ENGRAM_ORDER[b]));
    return out;
  }

  // Highest era in which at least one engram is known (1..4).
  currentEra() {
    let era = 1;
    for (const id of this.unlocked) {
      const e = ENGRAMS[id];
      if (e && e.era > era) era = e.era;
    }
    return era;
  }

  totalEngramPointsSpent() {
    let sum = 0;
    for (const id of this.unlocked) {
      const e = ENGRAMS[id];
      if (e && e.cost > 0) sum += e.cost;
    }
    return sum;
  }

  // Number of engrams that could be learned right now (badge on the engram tab).
  availableEngramCount() {
    let n = 0;
    for (const id in ENGRAMS) if (this._unlockBlock(id) === 0) n++;
    return n;
  }

  // True if there is something to spend (HUD hint).
  hasUnspentPoints() { return this.statPoints > 0 || this.availableEngramCount() > 0; }

  // Unlocks everything for free (debug / tests).
  unlockAll() {
    let any = false;
    for (const id in ENGRAMS) {
      if (!this.unlocked.has(id)) { this.unlocked.add(id); any = true; CRF_emit('engramUnlocked', id); }
    }
    return any;
  }

  isRecipeUnlocked(recipeId) {
    return CRF_own(RECIPES, recipeId) && this.unlocked.has(RECIPES[recipeId].engram);
  }

  isPieceUnlocked(pieceId) {
    return CRF_own(BUILD_PIECES, pieceId) && this.unlocked.has(BUILD_PIECES[pieceId].engram);
  }

  // ── crafting ───────────────────────────────────────────────────────────────────────────────
  stationName(station) { return CRF_STATION_NAMES[station] || (station ? String(station) : 'Hand'); }

  stationIds() { return CRF_STATION_IDS.slice(); }

  // Is the given station (null = bare hands) within reach of the player?
  stationNear(station) {
    if (!station) return true;
    const b = G.building, p = G.player;
    if (!b || !p || typeof b.stationsNear !== 'function') return false;
    const set = b.stationsNear(p.pos, CRF_STATION_RANGE);
    return !!set && typeof set.has === 'function' && set.has(station);
  }

  // { itemId: missing amount } for `count` executions of a recipe (empty object = all materials present).
  missingCost(recipeId, count = 1) {
    const out = {};
    const r = CRF_own(RECIPES, recipeId) ? RECIPES[recipeId] : null, inv = G.inv;
    if (!r || !r.cost) return out;
    count = CRF_count(count);
    for (const id in r.cost) {
      const need = Math.floor(r.cost[id]) * count;
      const have = inv ? inv.count(id) : 0;
      if (have < need) out[id] = need - have;
    }
    return out;
  }

  // Materials for `count` executions present? (ignores engram / station / space)
  hasMaterials(recipeId, count = 1) {
    const r = CRF_own(RECIPES, recipeId) ? RECIPES[recipeId] : null, inv = G.inv;
    if (!r || !inv) return false;
    count = CRF_count(count);
    for (const id in r.cost) if (inv.count(id) < Math.floor(r.cost[id]) * count) return false;
    return true;
  }

  // XP granted for one execution of a recipe (without the first-craft bonus).
  recipeXP(recipeId) { return CRF_own(RECIPES, recipeId) ? CRF_recipeXP(RECIPES[recipeId]) : 0; }

  // Allocation-free check: 0 = craftable, 1 unknown recipe, 2 engram missing, 3 station missing, 4 material missing, 5 no space.
  _craftBlock(recipeId, count) {
    if (!CRF_own(RECIPES, recipeId)) return 1;
    const r = RECIPES[recipeId], inv = G.inv;
    if (!this.unlocked.has(r.engram)) return 2;
    if (r.station && !this.stationNear(r.station)) return 3;
    if (!inv) return 4;
    for (const id in r.cost) if (inv.count(id) < Math.floor(r.cost[id]) * count) return 4;
    if (!CRF_fits(inv, r.cost, count, r.out, (r.count || 1) * count)) return 5;
    return 0;
  }

  // Cheap boolean variant of canCraft() (no result object, no strings) for live highlights.
  isCraftable(recipeId, count = 1) { return this._craftBlock(recipeId, CRF_count(count)) === 0; }

  canCraft(recipeId, count = 1) {
    count = CRF_count(count);
    const block = this._craftBlock(recipeId, count);
    if (block === 0) return { ok: true, reason: '', code: 'ok' };
    if (block === 1) return { ok: false, reason: 'Unbekanntes Rezept', code: 'unknown' };
    if (block === 2) return { ok: false, reason: 'Engramm nicht erlernt', code: 'engram' };
    if (block === 3) {
      return { ok: false, reason: 'Benötigt: ' + this.stationName(RECIPES[recipeId].station) + ' in der Nähe', code: 'station' };
    }
    if (block === 4) {
      return { ok: false, reason: 'Material fehlt: ' + formatCost(this.missingCost(recipeId, count)), code: 'material' };
    }
    return { ok: false, reason: 'Inventar voll', code: 'space' };
  }

  // How many executions are possible right now (0 if locked / no station / no materials / no space).
  maxCraftable(recipeId) {
    const r = CRF_own(RECIPES, recipeId) ? RECIPES[recipeId] : null, inv = G.inv;
    if (!r || !inv || !this.unlocked.has(r.engram)) return 0;
    if (r.station && !this.stationNear(r.station)) return 0;
    let n = CRF_MAX_BATCH;
    for (const id in r.cost) {
      const per = Math.floor(r.cost[id]);
      if (per > 0) n = Math.min(n, Math.floor(inv.count(id) / per));
    }
    const per = r.count || 1;
    while (n > 0 && !CRF_fits(inv, r.cost, n, r.out, per * n)) n--;
    return n;
  }

  craft(recipeId, count = 1) {
    count = CRF_count(count);
    const res = this.canCraft(recipeId, count);
    if (!res.ok) {
      this.lastReason = res.reason;
      CRF_sound('error');
      return false;
    }
    const r = RECIPES[recipeId], inv = G.inv;
    let cost = r.cost;
    if (count > 1) {
      cost = {};
      for (const id in r.cost) cost[id] = Math.floor(r.cost[id]) * count;
    }
    if (!inv.consume(cost)) { this.lastReason = 'Material fehlt'; CRF_sound('error'); return false; }
    const total = (r.count || 1) * count;
    const left = inv.add(r.out, total);
    const made = total - left;
    this.lastReason = '';

    CRF_sound(r.station === 'campfire' ? 'sizzle' : 'craft');
    if (made > 0) CRF_notify('+' + made + ' ' + itemName(r.out), 'item');
    if (left > 0) CRF_notify('Inventar voll', 'warn');           // cannot happen (space was simulated) — never fail silently

    const base = CRF_recipeXP(r);
    let xp = base * count;
    const first = !(this.crafted[recipeId] > 0);
    this.crafted[recipeId] = (this.crafted[recipeId] || 0) + count;
    if (first) {
      xp += base;
      CRF_notify('Erstmals gefertigt: ' + itemName(r.out) + ' (+' + base + ' EP)', 'info');
    }
    this.addXP(xp);
    return true;
  }

  // Recipe ids for a station: null (or 'hand') = by hand, 'campfire' | 'workbench' | 'furnace', 'all' (default).
  // Unlocked recipes first; inside each group ordered by era, level gate and table order.
  recipesFor(station = 'all') {
    if (station === 'hand' || station === '') station = null;
    const all = station === 'all' || station === undefined;
    const out = [];
    for (const id in RECIPES) {
      if (all || (RECIPES[id].station || null) === station) out.push(id);
    }
    const key = (id) => {
      const e = ENGRAMS[RECIPES[id].engram];
      return (this.unlocked.has(RECIPES[id].engram) ? 0 : 1e7) + (e ? e.era * 1e5 + e.level * 1e3 : 9e6) + CRF_RECIPE_ORDER[id];
    };
    out.sort((a, b) => key(a) - key(b));
    return out;
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // v2 economy (contract §19.8)
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // Refusal of an economy action: remembers the reason, plays `error`, returns the result object (never notifies).
  _refuse(reason, code) {
    this.lastReason = reason;
    CRF_sound('error');
    return { ok: false, reason, code };
  }

  // ── wallet ─────────────────────────────────────────────────────────────────────────────────
  // Adds Hacksilber (positive amounts only). Returns what was actually added. Never notifies — callers / loot texts do.
  // `silent` suppresses the coin clink.
  addSilver(n, opts) {
    n = Math.floor(Number(n));
    if (!(n > 0) || !Number.isFinite(n)) return 0;
    const before = this.silver;
    this.silver = before + n > CRF_MAX_SILVER ? CRF_MAX_SILVER : before + n;
    if (!(opts && opts.silent) && G.state.started) CRF_sound('coin');
    CRF_emit('walletChanged', this.silver);
    return this.silver - before;
  }

  // Inventory redirect (core): currency items never occupy a slot, they land here. Silent — whoever hands out the
  // loot (creatures, treasure chests) plays its own sound and writes the loot text.
  addCurrency(itemId, count) {
    const def = CRF_own(ITEMS, itemId) ? ITEMS[itemId] : null;
    count = Math.floor(Number(count));
    if (!def || !(count > 0)) return 0;
    const before = this.silver;
    const sum = before + (def.value > 0 ? def.value : 1) * count;
    this.silver = sum > CRF_MAX_SILVER ? CRF_MAX_SILVER : sum;
    CRF_emit('walletChanged', this.silver);
    return this.silver - before;
  }

  // Sets the purse to an exact amount (debug / tests).
  setSilver(n) {
    this.silver = CRF_int(n, 0, CRF_MAX_SILVER, 0);
    CRF_emit('walletChanged', this.silver);
    return this.silver;
  }

  canAfford(n) {
    n = Number(n);
    return n === n && n <= this.silver;
  }

  // Pays `n` Hacksilber; false (and nothing taken) when the purse is too light.
  spendSilver(n) {
    n = Math.ceil(Number(n));
    if (!(n >= 0) || !Number.isFinite(n)) return false;
    if (n > this.silver) { this._refuse(CRF_REASON_MONEY, 'money'); return false; }
    if (n > 0) {
      this.silver -= n;
      CRF_emit('walletChanged', this.silver);
    }
    return true;
  }

  // "3 Goldmünzen 45 Hacksilber" for the purse (or any amount).
  walletText(silver = this.silver) { return CRF_money(silver); }

  // Purse split for displays: { total, gold, silver }.
  wallet() {
    const total = this.silver;
    return { total, gold: Math.floor(total / 100), silver: total % 100 };
  }

  // ── traders ────────────────────────────────────────────────────────────────────────────────
  trader(traderId) { return CRF_own(this.traders, traderId) ? this.traders[traderId] : null; }

  traderIds() { return CRF_TRADER_IDS.slice(); }

  offer(traderId, offerId) {
    const t = this.trader(traderId);
    if (!t) return null;
    for (let i = 0; i < t.offers.length; i++) if (t.offers[i].id === offerId) return t.offers[i];
    return null;
  }

  // Would everything an offer hands over fit into the bag once its `needs` are gone?
  _offerFits(o) {
    const inv = G.inv;
    if (!inv) return false;
    let kinds = 0, only = null;
    for (const id in o.give) { kinds++; only = id; }
    if (kinds === 1) return CRF_fits(inv, o.needs || null, 1, only, o.give[only]);
    // several different goods: conservative — every good gets fresh slots
    let slots = 0;
    for (const id in o.give) {
      const def = ITEMS[id], max = def && def.stack > 0 ? def.stack : 1;
      slots += Math.ceil(o.give[id] / max);
    }
    return inv.freeSlots() >= slots;
  }

  // Allocation-free check: 0 = can be bought, 1 unknown offer, 2 money, 3 materials (`needs`), 4 no space.
  _buyBlock(o) {
    if (!o) return 1;
    if (this.silver < o.price) return 2;
    const inv = G.inv;
    if (o.needs) {
      if (!inv) return 3;
      for (const id in o.needs) if (inv.count(id) < o.needs[id]) return 3;
    }
    return this._offerFits(o) ? 0 : 4;
  }

  // Cheap boolean variant of canBuy() for live button states.
  isBuyable(traderId, offerId) { return this._buyBlock(this.offer(traderId, offerId)) === 0; }

  // Pure check (money, materials, space). Reasons: 'Nicht genug Silber' | 'Es fehlt: …' | 'Inventar voll'.
  canBuy(traderId, offerId) {
    const o = this.offer(traderId, offerId);
    const block = this._buyBlock(o);
    if (block === 0) return { ok: true, reason: '', code: 'ok' };
    if (block === 1) return { ok: false, reason: 'Unbekanntes Angebot', code: 'unknown' };
    if (block === 2) return { ok: false, reason: CRF_REASON_MONEY, code: 'money' };
    if (block === 3) {
      const miss = {}, inv = G.inv;
      for (const id in o.needs) {
        const have = inv ? inv.count(id) : 0;
        if (have < o.needs[id]) miss[id] = o.needs[id] - have;
      }
      return { ok: false, reason: 'Es fehlt: ' + formatCost(miss), code: 'material' };
    }
    return { ok: false, reason: CRF_REASON_SPACE, code: 'space' };
  }

  // Buys one offer: refuses BEFORE taking anything; otherwise pays price (+ needs) and hands over the goods.
  buy(traderId, offerId) {
    const res = this.canBuy(traderId, offerId);
    if (!res.ok) {
      this.lastReason = res.reason;
      CRF_sound('error');
      return res;
    }
    const o = this.offer(traderId, offerId), inv = G.inv;
    if (o.needs && !inv.consume(o.needs)) return this._refuse('Es fehlt: ' + formatCost(o.needs), 'material');
    this.silver -= o.price;
    let text = '', lost = false;
    for (const id in o.give) {
      const left = inv.add(id, o.give[id]);
      const got = o.give[id] - left;
      if (left > 0) lost = true;
      if (got > 0) text += (text ? ', ' : '') + '+' + got + ' ' + itemName(id);
    }
    this.lastReason = '';
    CRF_sound('coin');
    if (o.needs) CRF_sound('anvil');                               // forged to order
    if (text) CRF_notify(text, 'item');
    if (lost) CRF_notify(CRF_REASON_SPACE, 'warn');                // cannot happen (space was simulated) — never fail silently
    CRF_emit('walletChanged', this.silver);
    return { ok: true, reason: '', code: 'ok' };
  }

  // What a trader pays for one piece of an item (0 = not interested).
  sellPrice(traderId, itemId) {
    const t = this.trader(traderId);
    return t && CRF_own(t.buys, itemId) && CRF_own(ITEMS, itemId) ? t.buys[itemId] : 0;
  }

  // Rows for the "sell" side of a trader sheet: everything in the bag this trader pays for.
  // → [ { id, name, icon, price, have, total } ] in the order of the trader's `buys` table.
  sellables(traderId) {
    const out = [], t = this.trader(traderId), inv = G.inv;
    if (!t || !inv) return out;
    for (const id in t.buys) {
      const have = inv.count(id);
      if (have > 0) out.push({ id, name: itemName(id), icon: id, price: t.buys[id], have, total: t.buys[id] * have });
    }
    return out;
  }

  // Sells up to `count` pieces (clamped to what the player owns; Infinity / 'all' = the whole stock).
  sell(traderId, itemId, count = 1) {
    const t = this.trader(traderId), inv = G.inv;
    let res;
    if (!t || !inv) res = this._refuse('Unbekannter Händler', 'unknown');
    else {
      const price = this.sellPrice(traderId, itemId);
      if (!(price > 0)) res = this._refuse('Daran habe ich kein Interesse.', 'unwanted');
      else {
        const have = inv.count(itemId);
        let n = count === 'all' ? have : Math.floor(Number(count));
        if (!(n >= 1)) n = 1;
        if (n > have) n = have;
        if (n <= 0 || !inv.remove(itemId, n)) res = this._refuse('Davon hast du nichts dabei.', 'none');
        else {
          const before = this.silver;
          this.silver = Math.min(CRF_MAX_SILVER, before + price * n);
          this.lastReason = '';
          CRF_sound('coin');
          CRF_emit('walletChanged', this.silver);
          return { ok: true, reason: '', code: 'ok', gained: this.silver - before, count: n };
        }
      }
    }
    res.gained = 0;
    res.count = 0;
    return res;
  }

  // ── tavern ─────────────────────────────────────────────────────────────────────────────────
  // Rest at the hearth (hp / stamina / hunger / thirst to max); `sleep` additionally skips to the morning.
  rest(opts) {
    const sleep = opts === true || !!(opts && opts.sleep);
    const price = sleep ? this.tavern.sleepPrice : this.tavern.restPrice;
    const p = G.player;
    if (!p || !p.attr || p.dead) return this._refuse('Dazu musst du am Leben sein.', 'player');
    if (this.silver < price) return this._refuse(CRF_REASON_MONEY, 'money');
    this.silver -= price;
    const maxHp = p.attr.maxHp > 0 ? p.attr.maxHp : 100, maxSt = p.attr.maxStamina > 0 ? p.attr.maxStamina : 100;
    p.hp = maxHp;
    p.stamina = maxSt;
    p.hunger = 100;
    p.thirst = 100;
    if (p.exhausted === true) p.exhausted = false;
    if (sleep) {
      const w = G.world;
      if (w && typeof w.skipToMorning === 'function') w.skipToMorning();
    }
    this.lastReason = '';
    CRF_sound('coin');
    CRF_notify(sleep
      ? 'Du schläfst im Langhaus bis zum Morgengrauen – satt, ausgeruht und bereit für neue Taten.'
      : 'Du wärmst dich am Herdfeuer, isst und trinkst dich satt. Alle Kräfte sind zurück.', 'info');
    CRF_emit('walletChanged', this.silver);
    return { ok: true, reason: '', code: 'ok' };
  }

  // Buys a rumour: the creatures reveal (or spawn) an alpha beast for 300 s. Pays only when there is something to tell.
  buyRumor() {
    const price = this.tavern.rumorPrice;
    let res;
    if (this.silver < price) res = this._refuse(CRF_REASON_MONEY, 'money');
    else {
      const cr = G.creatures;
      let info = null;
      if (cr && typeof cr.revealAlpha === 'function') {
        try { info = cr.revealAlpha(CRF_RUMOR_TIME); } catch (err) { info = null; }
      }
      if (!info || typeof info !== 'object') res = this._refuse('Heute weiß niemand am Feuer von einer Bestie zu berichten.', 'none');
      else {
        this.silver -= price;
        this.lastReason = '';
        this.lastRumor = this._rumorText(info);
        CRF_sound('coin');
        CRF_emit('walletChanged', this.silver);
        return { ok: true, reason: '', code: 'ok', text: this.lastRumor };
      }
    }
    res.text = '';
    return res;
  }

  // German rumour line (the innkeeper speaking; no quotation marks — the UI adds them): species, compass direction and
  // region as seen from where the player stands.
  _rumorText(info) {
    const species = typeof info.species === 'string' ? info.species : (info.creature && info.creature.species) || '';
    const name = typeof info.name === 'string' && info.name ? info.name : 'Alpha-' + itemName(species);
    let x = Number(info.x), z = Number(info.z);
    const c = info.creature;
    if (!(x === x) && c && c.pos) x = c.pos.x;
    if (!(z === z) && c && c.pos) z = c.pos.z;
    let where = '';
    if (x === x && z === z) {
      const w = G.world, v = w && w.village, p = G.player && G.player.pos;
      const ox = p ? p.x : (v ? v.x : 0), oz = p ? p.z : (v ? v.z : 0);
      const dx = x - ox, dz = z - oz;
      // north = −Z, east = +X
      const dir = CRF_DIRS[((Math.round(Math.atan2(dx, -dz) / (Math.PI / 4)) % 8) + 8) % 8];
      const biome = w && typeof w.getBiome === 'function' ? w.getBiome(x, z) : '';
      const region = CRF_own(CRF_REGIONS, biome) ? ', ' + CRF_REGIONS[biome] + ',' : '';
      const dist = Math.max(10, Math.round(Math.hypot(dx, dz) / 10) * 10);
      where = 'Im ' + dir + region + ' geht eine Bestie um: ' + name + ' – rund ' + dist + ' Schritt von hier. ';
    } else {
      where = 'Draußen in der Wildnis geht eine Bestie um: ' + name + '. ';
    }
    const flavor = CRF_own(CRF_RUMOR_FLAVOR, species) ? CRF_RUMOR_FLAVOR[species] + ' ' : '';
    return where + flavor + 'Wer sie erlegt, kehrt mit schwerem Beutel heim. Ich ritze dir die Stelle in die Karte – ' +
      'doch eil dich: in ' + Math.round(CRF_RUMOR_TIME / 60) + ' Minuten ist die Fährte kalt.';
  }

  // ── buffs ──────────────────────────────────────────────────────────────────────────────────
  // Starts or refreshes a buff ('berserker' | 'skald' | 'mana'): the longer of remaining and new duration wins.
  applyBuff(id, duration) {
    if (!CRF_own(CRF_BUFFS, id)) return false;
    const b = CRF_BUFFS[id];
    duration = duration === undefined || duration === null ? b.dur : Number(duration);
    if (!(duration > 0) || !Number.isFinite(duration)) return false;
    if (duration > 3600) duration = 3600;
    if (duration > this.buffs[id]) {
      this.buffs[id] = duration;
      this._buffTotal[id] = duration;
    }
    CRF_notify(b.startText + ' (' + CRF_mmss(this.buffs[id]) + ')', 'info');
    CRF_emit('buffsChanged');
    return true;
  }

  // Seconds left (0 = inactive).
  buffLeft(id) { return CRF_own(this.buffs, id) && this.buffs[id] > 0 ? this.buffs[id] : 0; }

  hasBuff(id) { return CRF_own(this.buffs, id) && this.buffs[id] > 0; }

  // Static sheet of a buff for tooltips: { id, name, icon, desc, dur, … } (null if unknown).
  buffInfo(id) { return CRF_own(CRF_BUFFS, id) ? CRF_BUFFS[id] : null; }

  // "4:59" for a buff badge.
  buffTimeText(id) { return CRF_mmss(this.buffLeft(id)); }

  // Running buffs → [ { id, name, icon, left, total, desc } ]. The array and its rows are reused (no allocation):
  // read them right away, do not keep them.
  activeBuffs() {
    const out = this._buffList;
    out.length = 0;
    for (let i = 0; i < CRF_BUFF_IDS.length; i++) {
      const id = CRF_BUFF_IDS[i], left = this.buffs[id];
      if (!(left > 0)) continue;
      const row = this._buffRows[id];
      row.left = left;
      row.total = this._buffTotal[id] > left ? this._buffTotal[id] : left;
      out.push(row);
    }
    return out;
  }

  // Melee damage multiplier (combat): 1.25 while the berserker mead burns.
  meleeBuffMult() { return this.buffs.berserker > 0 ? CRF_BUFFS.berserker.melee : 1; }

  // Hunger / thirst drain multiplier (player): 0.5 while the skald's stew warms the belly.
  survivalDrainMult() { return this.buffs.skald > 0 ? CRF_BUFFS.skald.drain : 1; }

  // ── quests ─────────────────────────────────────────────────────────────────────────────────
  // `icon` = emblem of the target (species / item id, both known to iconSVG), `catIcon` = 'quest_hunt' | 'quest_gather' | 'quest_tame'.
  _questFrom(cat, e, need, have, uid, silver, xp, told) {
    return {
      uid, cat, catName: CRF_QUEST_CAT_NAMES[cat], target: e.target, targetName: itemName(e.target),
      need, have, title: e.title, desc: (need === 1 && e.one ? e.one : e.many).replace('{n}', String(need)),
      icon: e.target, catIcon: CRF_QUEST_ICONS[cat], reward: { xp, silver }, rewardText: '+' + xp + ' EP · +' + CRF_money(silver),
      ready: cat !== 'gather' && have >= need, told: !!told
    };
  }

  _newQuest(cat, e, need) {
    return this._questFrom(cat, e, need, 0, 'q' + (++this._questSeq),
      CRF_round5(e.s[0] + e.s[1] * need), CRF_round5(e.x[0] + e.x[1] * need), false);
  }

  // The gentle first quest of a category (fresh saga): first pool entry, smallest count. No randomness.
  _starterQuest(cat) {
    const e = CRF_QUEST_POOL[cat][0];
    return this._newQuest(cat, e, e.lo);
  }

  // A new random quest for the character's level; `avoid` = target that must not come again right away.
  _makeQuest(cat, avoid) {
    const pool = CRF_QUEST_POOL[cat], lvl = this.level;
    let total = 0;
    for (let i = 0; i < pool.length; i++) {
      const e = pool[i];
      if (e.min <= lvl && e.target !== avoid && CRF_questEntry(cat, e.target)) total += e.w;
    }
    let pickE = null;
    if (total > 0) {
      let r = Math.random() * total;
      for (let i = 0; i < pool.length; i++) {
        const e = pool[i];
        if (!(e.min <= lvl && e.target !== avoid && CRF_questEntry(cat, e.target))) continue;
        pickE = e;
        r -= e.w;
        if (r < 0) break;
      }
    }
    if (!pickE) pickE = pool[0].target !== avoid ? pool[0] : pool[1];
    // the count range opens up over ~8 levels after the target first appears
    const e = pickE;
    const t = clamp((lvl - e.min) / 8, 0, 1);
    const hi = e.lo + Math.round((e.hi - e.lo) * (0.4 + 0.6 * t));
    let need = e.lo + Math.floor(Math.random() * (hi - e.lo + 1));
    if (e.step > 1) need = Math.round(need / e.step) * e.step;
    need = clamp(need, e.lo, e.hi);
    return this._newQuest(cat, e, need);
  }

  // Slot index (0..2) of a quest given as slot number, uid or quest object; −1 if unknown.
  _questSlot(q) {
    const qs = this.quests;
    if (typeof q === 'number') return q === 0 || q === 1 || q === 2 ? q : -1;
    if (q && typeof q === 'object') {
      for (let i = 0; i < qs.length; i++) if (qs[i] === q) return i;
      q = q.uid;
    }
    if (typeof q === 'string') {
      for (let i = 0; i < qs.length; i++) if (qs[i] && qs[i].uid === q) return i;
      const k = CRF_QUEST_CATS.indexOf(q);
      if (k >= 0) return k;
    }
    return -1;
  }

  quest(q) {
    const i = this._questSlot(q);
    return i < 0 ? null : this.quests[i];
  }

  // { have, need, ready } of a quest (quest object, uid, category name or slot index). Gather quests read the bag live.
  // The result object is reused per slot (no allocation) — read it right away.
  questProgress(q) {
    const i = this._questSlot(q);
    const quest = i < 0 ? null : this.quests[i];
    if (!quest) {
      const none = this._questNone;
      none.have = 0; none.need = 1; none.ready = false;
      return none;
    }
    const r = this._questRes[i];
    let have = quest.have;
    if (quest.cat === 'gather') have = G.inv ? G.inv.count(quest.target) : 0;
    if (!(have >= 0)) have = 0;
    if (have > quest.need) have = quest.need;
    r.have = have;
    r.need = quest.need;
    r.ready = have >= quest.need;
    return r;
  }

  // Number of quests that can be handed in at the quest stone right now.
  questsReady() {
    let n = 0;
    for (let i = 0; i < this.quests.length; i++) if (this.quests[i] && this.questProgress(i).ready) n++;
    return n;
  }

  // Brings `have` / `ready` of the quest objects up to date, announces newly fulfilled quests (once per quest, only
  // in a running game) and emits 'questsChanged' when something changed (or `force`).
  _checkQuests(force) {
    let changed = !!force;
    const started = G.state.started;
    for (let i = 0; i < this.quests.length; i++) {
      const q = this.quests[i];
      if (!q) continue;
      const p = this.questProgress(i);
      if (q.have !== p.have) { q.have = p.have; changed = true; }
      if (q.ready !== p.ready) { q.ready = p.ready; changed = true; }
      if (p.ready && !q.told && started) {
        q.told = true;
        changed = true;
        CRF_sound('rune');
        CRF_notify('Auftrag erfüllt: ' + q.title + ' – kehre zum Queststein zurück', 'quest');
      }
    }
    if (changed) CRF_emit('questsChanged');
  }

  _countQuest(cat, target) {
    if (typeof target !== 'string') return;
    let hit = false;
    for (let i = 0; i < this.quests.length; i++) {
      const q = this.quests[i];
      if (q && q.cat === cat && q.target === target && q.have < q.need) { q.have++; hit = true; }
    }
    if (hit) this._checkQuests(true);
  }

  // 'creatureKilled' { creature, species, alpha, byPlayer } — kills by the player or the player's animals.
  _onCreatureKilled(e) {
    if (!e || e.byPlayer === false) return;
    this._countQuest('hunt', typeof e.species === 'string' ? e.species : (e.creature ? e.creature.species : null));
  }

  // 'tamed' (creature)
  _onTamed(c) {
    if (c) this._countQuest('tame', typeof c.species === 'string' ? c.species : (c.def ? c.def.id : null));
  }

  // Hands in one slot: gather quests take the goods, the reward is paid, a new quest of the category moves in.
  _claimSlot(i) {
    const q = this.quests[i];
    if (!q || !this.questProgress(i).ready) return false;
    const inv = G.inv;
    if (q.cat === 'gather' && (!inv || inv.count(q.target) < q.need)) return false;
    this.quests[i] = this._makeQuest(q.cat, q.target);            // the successor is in place before any event fires
    if (q.cat === 'gather') inv.remove(q.target, q.need);
    this.questsDone++;
    const r = q.reward;
    CRF_notify('Auftrag abgeschlossen: ' + q.title + ' · +' + r.xp + ' EP · +' + CRF_money(r.silver), 'quest');
    if (r.silver > 0) this.addSilver(r.silver, { silent: true });
    if (r.xp > 0) this.addXP(r.xp);
    return true;
  }

  // Quest stone: hands in every fulfilled quest. Returns the number claimed.
  claimQuests() {
    let n = 0;
    for (let i = 0; i < this.quests.length; i++) if (this._claimSlot(i)) n++;
    if (n > 0) {
      CRF_sound('horn');
      CRF_sound('coin');
      this._checkQuests(true);
    }
    return n;
  }

  // Hands in a single quest (quest object, uid, category or slot index) → bool.
  claimQuest(q) {
    const i = this._questSlot(q);
    if (i < 0 || !this._claimSlot(i)) return false;
    CRF_sound('horn');
    CRF_sound('coin');
    this._checkQuests(true);
    return true;
  }

  // Fulfils a quest's requirement without playing it (debug / tests): counters for hunt / tame, the goods for gather.
  completeQuest(q) {
    const i = this._questSlot(q);
    const quest = i < 0 ? null : this.quests[i];
    if (!quest) return false;
    if (quest.cat === 'gather') {
      const inv = G.inv;
      const miss = inv ? quest.need - inv.count(quest.target) : 0;
      if (miss > 0) inv.add(quest.target, miss);
    } else {
      quest.have = quest.need;
    }
    this._checkQuests(true);
    return this.questProgress(i).ready;
  }

  // ── voyages ────────────────────────────────────────────────────────────────────────────────
  voyage(voyageId) {
    for (let i = 0; i < this.voyages.length; i++) if (this.voyages[i].id === voyageId) return this.voyages[i];
    return null;
  }

  // Sea travel is not possible yet: every destination is still being prepared.
  travel(voyageId) {
    const v = this.voyage(voyageId);
    if (!v) return { ok: false, reason: 'Unbekanntes Ziel', code: 'unknown' };
    this.lastReason = v.note;
    return { ok: false, reason: v.note, code: 'prep' };
  }

  // ── per-frame ──────────────────────────────────────────────────────────────────────────────
  // Buff timers and a cheap periodic quest re-check. Only in a running game (the loop skips it while paused).
  update(dt) {
    if (!G.state.started || !(dt > 0)) return;
    const buffs = this.buffs;
    let ended = false;
    for (let i = 0; i < CRF_BUFF_IDS.length; i++) {
      const id = CRF_BUFF_IDS[i];
      if (!(buffs[id] > 0)) continue;
      buffs[id] -= dt;
      if (buffs[id] <= 0) {
        buffs[id] = 0;
        this._buffTotal[id] = 0;
        ended = true;
        CRF_notify(CRF_BUFFS[id].endText, 'info');
      }
    }
    if (ended) CRF_emit('buffsChanged');
    this._scanT -= dt;
    if (this._scanT <= 0) {
      this._scanT = CRF_QUEST_SCAN;
      this._checkQuests(false);
    }
  }

  // ── persistence ────────────────────────────────────────────────────────────────────────────
  serialize() {
    const skills = {};
    for (const id in this.skills) skills[id] = { level: this.skills[id].level, xp: this.skills[id].xp };
    const unlocked = [];
    for (const id in ENGRAMS) if (this.unlocked.has(id)) unlocked.push(id);
    const crafted = {};
    for (const id in this.crafted) if (this.crafted[id] > 0) crafted[id] = this.crafted[id];
    const buffs = {};
    for (let i = 0; i < CRF_BUFF_IDS.length; i++) {
      const id = CRF_BUFF_IDS[i];
      buffs[id] = { left: this.buffs[id] > 0 ? this.buffs[id] : 0, total: this._buffTotal[id] > 0 ? this._buffTotal[id] : 0 };
    }
    // the generated quests themselves are saved (texts are rebuilt from the pool on load)
    const quests = [];
    for (let i = 0; i < this.quests.length; i++) {
      const q = this.quests[i];
      quests.push(q ? { uid: q.uid, cat: q.cat, target: q.target, need: q.need, have: q.have,
        reward: { xp: q.reward.xp, silver: q.reward.silver }, told: !!q.told } : null);
    }
    return {
      v: 1,
      level: this.level,
      xp: this.xp,
      totalXp: this.totalXp,
      statPoints: this.statPoints,
      engramPoints: this.engramPoints,
      unlocked,
      skills,
      stats: { hp: this.statSpent.hp, stamina: this.statSpent.stamina, melee: this.statSpent.melee, carry: this.statSpent.carry },
      crafted,
      // v2 economy (older saves simply lack these fields)
      silver: this.silver,
      buffs,
      quests,
      questSeq: this._questSeq,
      questsDone: this.questsDone
    };
  }

  // Tolerates missing / partial / malformed data. Clears the current state first.
  deserialize(d) {
    this._reset();
    if (d && typeof d === 'object') {
      this.level = CRF_int(d.level, 1, CRF_MAX_LEVEL, 1);
      const need = this.xpForLevel(this.level);
      this.xp = CRF_num(d.xp, 0, need, 0);
      if (this.xp >= need && this.level < CRF_MAX_LEVEL) this.xp = Math.max(0, need - 1);
      this.totalXp = CRF_num(d.totalXp, 0, 1e12, this._xpCum[this.level] + this.xp);

      // engrams (array of ids; an object/dictionary of ids is accepted too)
      const list = Array.isArray(d.unlocked) ? d.unlocked : (d.unlocked && typeof d.unlocked === 'object' ? Object.keys(d.unlocked) : null);
      if (list) {
        for (let i = 0; i < list.length; i++) if (CRF_own(ENGRAMS, list[i])) this.unlocked.add(list[i]);
      }

      // skills ({level, xp} or a bare level number)
      const sk = d.skills && typeof d.skills === 'object' ? d.skills : null;
      if (sk) {
        for (const id in this.skills) {
          const e = sk[id];
          if (e === undefined || e === null) continue;
          const s = this.skills[id];
          s.level = CRF_int(typeof e === 'object' ? e.level : e, 1, CRF_MAX_SKILL, 1);
          const sNeed = this._skillNeed[s.level];
          s.xp = s.level >= CRF_MAX_SKILL ? 0 : CRF_num(typeof e === 'object' ? e.xp : 0, 0, sNeed, 0);
          if (s.xp >= sNeed) s.xp = Math.max(0, sNeed - 1);
        }
      }

      // invested stat points
      let spent = 0;
      const st = d.stats && typeof d.stats === 'object' ? d.stats : null;
      if (st) {
        for (let i = 0; i < CRF_STAT_IDS.length; i++) {
          const id = CRF_STAT_IDS[i];
          this.statSpent[id] = CRF_int(st[id], 0, 9999, 0);
          spent += this.statSpent[id];
        }
        this._statsFromSave = true;
      }

      // points: saved values, or (older saves) derived from level and what was already spent
      let earned = 0;
      for (let l = 2; l <= this.level; l++) earned += CRF_engramPointsFor(l);
      this.statPoints = CRF_int(d.statPoints, 0, 9999, st ? Math.max(0, this.level - 1 - spent) : 0);
      this.engramPoints = CRF_int(d.engramPoints, 0, 99999, Math.max(0, earned - this.totalEngramPointsSpent()));

      const cr = d.crafted && typeof d.crafted === 'object' ? d.crafted : null;
      if (cr) {
        for (const id in cr) {
          const n = CRF_int(cr[id], 0, 1e9, 0);
          if (CRF_own(RECIPES, id) && n > 0) this.crafted[id] = n;
        }
      }

      if (this._statsFromSave) this._syncPlayerStats();

      // ── v2 economy ──
      this.silver = CRF_int(d.silver, 0, CRF_MAX_SILVER, 0);
      this.questsDone = CRF_int(d.questsDone, 0, 1e9, 0);

      // buffs ({left, total} or a bare number of seconds)
      const bf = d.buffs && typeof d.buffs === 'object' ? d.buffs : null;
      if (bf) {
        for (let i = 0; i < CRF_BUFF_IDS.length; i++) {
          const id = CRF_BUFF_IDS[i], e = bf[id];
          const left = CRF_num(e && typeof e === 'object' ? e.left : e, 0, 3600, 0);
          this.buffs[id] = left;
          this._buffTotal[id] = left > 0 ? Math.max(left, CRF_num(e && typeof e === 'object' ? e.total : 0, 0, 3600, 0)) : 0;
        }
      }

      // quests: saved ones are restored slot by slot; a missing / unknown one gets a fresh quest
      // (the starter quest for a level-1 character, otherwise one that fits the level)
      const qs = Array.isArray(d.quests) ? d.quests : null;
      let seq = CRF_int(d.questSeq, 0, 1e9, 0);
      for (let i = 0; i < CRF_QUEST_CATS.length; i++) {
        const s = qs && qs[i] && typeof qs[i] === 'object' ? qs[i] : null;
        const m = s && typeof s.uid === 'string' ? /^q(\d{1,9})$/.exec(s.uid) : null;
        if (m && Number(m[1]) > seq) seq = Number(m[1]);
      }
      this._questSeq = seq;
      for (let i = 0; i < CRF_QUEST_CATS.length; i++) {
        const cat = CRF_QUEST_CATS[i];
        const s = qs && qs[i] && typeof qs[i] === 'object' ? qs[i] : null;
        const e = s && (s.cat === undefined || s.cat === cat) ? CRF_questEntry(cat, s.target) : null;
        if (e) {
          const need = CRF_int(s.need, 1, 9999, e.lo);
          const rw = s.reward && typeof s.reward === 'object' ? s.reward : null;
          let uid = typeof s.uid === 'string' && s.uid ? s.uid : '';
          for (let k = 0; k < i && uid; k++) if (this.quests[k] && this.quests[k].uid === uid) uid = '';
          if (!uid) uid = 'q' + (++this._questSeq);
          this.quests[i] = this._questFrom(cat, e, need, CRF_int(s.have, 0, need, 0), uid,
            CRF_int(rw && rw.silver > 0 ? rw.silver : NaN, 0, 1e6, CRF_round5(e.s[0] + e.s[1] * need)),
            CRF_int(rw && rw.xp > 0 ? rw.xp : NaN, 0, 1e6, CRF_round5(e.x[0] + e.x[1] * need)), s.told === true);
        } else {
          this.quests[i] = this.level > 1 ? this._makeQuest(cat, null) : this._starterQuest(cat);
        }
      }
    }
    // gather progress is re-read from the bag by the next 'invChanged' / 'loaded' / update() (the bag may be restored after us)
    this._scanT = 0;
    CRF_emit('xpChanged', 0);
    CRF_emit('walletChanged', this.silver);
    CRF_emit('buffsChanged');
    CRF_emit('questsChanged');
  }
}
