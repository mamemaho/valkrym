// VALKRYM — 90-ui.js
// HUD, start screen, pause / death screens and all menus (character menu with five tabs, station crafting, chest,
// companion / taming view, and the v2 village menus: trader, tavern, sea captain, quest stone).
// Pure DOM: the markup lives in ui.html, the look in ui.css.
// TAG for private top-level helpers: UI_

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Static tables
// ─────────────────────────────────────────────────────────────────────────────────────────────
const UI_HOTBAR = 8;                      // slots 0..7 of G.inv
const UI_FEED_POOL = 8;                   // pooled notification nodes
const UI_FEED_VISIBLE = 6;
const UI_FEED_VISIBLE_BUILD = 4;          // … while the build bar takes the space below the feed
const UI_FLOAT_POOL = 28;                 // pooled floating combat texts
const UI_TABS = ['inventory', 'craft', 'engrams', 'character', 'companions'];
const UI_TAB_LABEL = { inventory: 'Inventar', craft: 'Handwerk', engrams: 'Engramme', character: 'Charakter', companions: 'Gefährten' };
const UI_TAB_ICON = { inventory: 'carry', craft: 'workbench', engrams: 'engram', character: 'xp', companions: 'beastmaster' };
const UI_TAB_SUB = { inventory: 'Ausrüstung & Vorräte', craft: 'Werkzeug, Waffen & Rüstung fertigen', engrams: 'Wissen der vier Ären',
  character: 'Attribute & Fertigkeiten', companions: 'Deine gezähmten Tiere' };
const UI_TYPE_LABEL = { resource: 'Rohstoff', food: 'Nahrung', drink: 'Getränk', tool: 'Werkzeug', weapon: 'Waffe', ammo: 'Munition',
  shield: 'Schild', armor: 'Rüstung', saddle: 'Sattel', currency: 'Währung' };
const UI_TOOL_LABEL = { axe: 'Axt', pick: 'Spitzhacke', club: 'Keule', sword: 'Schwert', spear: 'Speer', bow: 'Bogen', torch: 'Lichtquelle' };
const UI_SLOT_LABEL = { head: 'Kopf', body: 'Körper', shield: 'Schild' };
const UI_SLOT_GHOST = { head: 'iron_helmet', body: 'leather_armor', shield: 'round_shield' };
const UI_MODES = ['follow', 'stay', 'aggressive'];
const UI_MODE_LABEL = { follow: 'Folgen', stay: 'Bleiben', aggressive: 'Aggressiv' };
const UI_ABILITY_LABEL = { jump: 'Sprung', roar: 'Gebrüll', stomp: 'Stampfen' };
const UI_DIET_LABEL = { herb: 'Pflanzenfresser', meat: 'Fleischfresser' };
const UI_STATIONS = [null, 'campfire', 'workbench', 'furnace'];
const UI_STATION_TITLE = { campfire: ['Lagerfeuer', 'Braten & Abkochen'], workbench: ['Wikinger-Werkbank', 'Waffen, Rüstungen & Sättel'],
  furnace: ['Schmelzofen', 'Erz zu Eisen'] };
const UI_NOTE_LIFE = { item: 4.2, skill: 5.5, level: 7, tame: 6.5, warn: 5, info: 5, quest: 7.5 };
const UI_FOOT = {
  inventory: '<span><kbd>Klick</kbd> benutzen · anlegen · aufnehmen</span><span><kbd>Ziehen</kbd> verschieben</span><span><kbd>Shift</kbd>+<kbd>Klick</kbd> Schnellleiste ⇄ Rucksack</span><span><kbd>Rechtsklick</kbd> Stapel teilen</span>',
  craft: '<span><kbd>Klick</kbd> Rezept wählen</span><span><kbd>Doppelklick</kbd> sofort herstellen</span><span>Goldene Rezepte sind herstellbar</span>',
  engrams: '<span><kbd>Klick</kbd> auf ein leuchtendes Engramm erlernt es</span><span>Jede neue Stufe bringt Engrammpunkte</span>',
  character: '<span>Jede Stufe gewährt einen Attributspunkt</span><span>Fertigkeiten wachsen durch Benutzung</span>',
  companions: '<span><kbd>F</kbd> wechselt den Befehl aller Gefährten in der Nähe</span><span><kbd>E</kbd> am Tier öffnet sein Menü</span>',
  chest: '<span><kbd>Klick</kbd> Stapel übertragen</span><span><kbd>Rechtsklick</kbd> halben Stapel</span><span><kbd>Ziehen</kbd> gezielt ablegen</span>',
  tame: '<span><kbd>Klick</kbd> Stapel übertragen</span><span><kbd>Rechtsklick</kbd> halben Stapel</span><span><kbd>Ziehen</kbd> gezielt ablegen</span>',
  trader: '<span><kbd>1×</kbd> verkauft ein Stück</span><span><kbd>Shift</kbd>+<kbd>Klick</kbd> oder <kbd>Alle</kbd> verkauft den ganzen Vorrat</span><span>100 Hacksilber sind eine Goldmünze</span>',
  tavern: '<span>Eine Rast füllt Leben, Ausdauer, Hunger und Durst</span><span>Met und Eintopf wirken eine Weile nach</span><span>100 Hacksilber sind eine Goldmünze</span>',
  captain: '<span>Die Drachenboote werden noch ausgerüstet</span><span>Lege Goldmünzen für die große Überfahrt zurück</span>',
  quests: '<span>Stets drei Aufträge: Jagd · Sammeln · Zähmen</span><span>Erfüllte Aufträge löst du hier am Queststein ein</span>'
};
// ── v2: Kattegat-Außenposten (CONTRACT §19.10). All content comes from G.craft; these are only fallbacks and UI-owned texts. ──
// [fallback name, fallback title, fallback greeting] per NPC id
const UI_NPC = {
  smith: ['Schmied', 'Waffenschmied', 'Stahl lügt nicht, Fremder. Zeig mir dein Silber – oder bring mir Erz und Felle.'],
  stable: ['Stallmeister', 'Stallmeister', 'Ein gutes Tier verdient einen guten Sattel. Sieh dich nur um.'],
  inn: ['Wirt', 'Tavernenwirt', 'Setz dich ans Feuer, Wanderer. Der Met ist süß und der Eintopf heiß.'],
  captain: ['Kapitän', 'Kapitän', 'Die See ruft – doch noch liegen meine Schiffe am Steg.']
};
const UI_CAPTAIN_TALK = [
  'Jenseits des Fjords liegt mehr Welt, als ein Mann in einem Leben besegeln kann. Ich habe die Nebelinseln im Morgendunst liegen sehen und das blaue Eis der Fjorde im hohen Norden.',
  'Und einmal, weit im Westen, stand ein Leuchten über dem Wasser. Die Alten nennen es die Asgard-Küste – wer dort anlegt, heißt es, kehrt als ein anderer heim.',
  'Noch werden Planken geteert, Segel genäht und Vorräte verstaut. Leg dein Gold beiseite, Freund: Wenn die Drachenboote bereit sind, nehme ich nur mit, wer die Überfahrt bezahlen kann.'
];
const UI_VOYAGE_NOTE = 'In Vorbereitung – Schiffe werden für die große Überfahrt ausgerüstet';
const UI_DANGER = ['keine', 'gering', 'mäßig', 'hoch', 'sehr hoch', 'tödlich'];
// tavern services: [data-act, icon, price field of G.craft.tavern, title, description, button label]
const UI_TAVERN = [
  ['tavern-rest', 'rest', 'restPrice', 'Warme Mahlzeit & Nachtlager', 'Ein Platz am Herdfeuer und eine volle Schüssel: Leben, Ausdauer, Hunger und Durst sind sofort wieder aufgefüllt. Wer mag, bleibt über Nacht – siehe unten.', 'Rasten'],
  ['tavern-sleep', 'moon', 'sleepPrice', 'Nachtlager: bis zum Morgen schlafen', 'Mahlzeit und ein Lager aus Fellen im Langhaus. Du erwachst gestärkt beim ersten Tageslicht.', 'Schlafen'],
  ['tavern-rumor', 'rumor', 'rumorPrice', 'Gerüchte', 'Für ein paar Münzen verrät der Wirt, wo ein Alpha-Tier gesichtet wurde. Die Spur erscheint eine Weile auf deiner Karte.', 'Zuhören']
];
const UI_QUEST_CAT = { hunt: 'Jagdauftrag', gather: 'Sammelauftrag', tame: 'Zähmauftrag' };
const UI_QUEST_TODO = { hunt: 'zu erlegen', gather: 'zu sammeln', tame: 'zu zähmen' };
const UI_QUEST_LINES = 3;                 // HUD tracker lines (slot 0 hunt, 1 gather, 2 tame)
const UI_BUFF_IDS = ['berserker', 'skald'];
const UI_BUFF_POOL = 4;                   // pooled HUD buff badges
// [name, effect] — only for item tooltips and as a fallback; active buffs bring their own name / desc (G.craft.activeBuffs())
const UI_BUFF_INFO = { berserker: ['Berserkerwut', 'Nahkampfschaden +25 %'], skald: ['Skaldenlied', 'Hunger und Durst sinken nur halb so schnell'] };
const UI_BUFF_COLOR = { berserker: '#ff8a5c', skald: '#8fd9c8' };
const UI_RES_OK = { ok: true, reason: '' };
const UI_RES_POOR = { ok: false, reason: 'Nicht genug Silber' };
const UI_NONE = [];
const UI_VILLAGE_VIEWS = ['trader', 'tavern', 'captain', 'quests'];
const UI_VILLAGE_GAP = 0.05;              // seconds between two rebuilds of a village view (first one after an event: next update)
const UI_CONTROLS = [
  ['<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>', 'Bewegen'],
  ['<kbd>Maus</kbd>', 'Umsehen'],
  ['<kbd>Shift</kbd>', 'Sprinten / Galopp'],
  ['<kbd>Leertaste</kbd>', 'Springen · Reittier-Fähigkeit'],
  ['<kbd>C</kbd> / <kbd>Strg</kbd>', 'Ausweichrolle (Strg+W: nur im Vollbild sicher)'],
  ['<kbd>E</kbd>', 'Interagieren · Auf-/Absitzen'],
  ['<kbd>Linksklick</kbd>', 'Angreifen · Ernten · Benutzen'],
  ['<kbd>Rechtsklick</kbd>', 'Blocken (Schild)'],
  ['<kbd>1</kbd> – <kbd>8</kbd>', 'Schnellleiste'],
  ['<kbd>Q</kbd>', 'Munition wechseln'],
  ['<kbd>Tab</kbd> / <kbd>I</kbd>', 'Inventar · Handwerk · Engramme'],
  ['<kbd>B</kbd>', 'Baumodus'],
  ['<kbd>R</kbd> · <kbd>Mausrad</kbd> / <kbd>←</kbd><kbd>→</kbd> · <kbd>X</kbd>', 'Bauteil drehen · wechseln · abreißen'],
  ['<kbd>V</kbd>', 'Schnittansicht: Dach & Wände eigener Gebäude aus-/einblenden'],
  ['<kbd>F</kbd>', 'Gefährten: Folgen / Bleiben / Aggressiv'],
  ['<kbd>Mausrad</kbd>', 'Kamera-Zoom'],
  ['<kbd>M</kbd>', 'Ton an / aus'],
  ['<kbd>Esc</kbd>', 'Pause · Menü schließen']
];
const UI_ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const UI_SVG_WARN = '<svg viewBox="0 0 48 48" class="vk-icon" aria-hidden="true"><path d="M24 6 44 40H4z" fill="#3a130e" stroke="#e0553f" stroke-width="3" stroke-linejoin="round"/><path d="M24 18v12" stroke="#ffb09c" stroke-width="4" stroke-linecap="round"/><circle cx="24" cy="35" r="2.4" fill="#ffb09c"/></svg>';
const UI_SVG_INFO = '<svg viewBox="0 0 48 48" class="vk-icon" aria-hidden="true"><path d="M24 4 44 24 24 44 4 24z" fill="#141a22" stroke="#7d8794" stroke-width="2.5" stroke-linejoin="round"/><path d="M19 36V12l10 7M19 21l10 7" fill="none" stroke="#cfd5db" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const UI_SVG_CHECK = '<svg viewBox="0 0 24 24" class="vk-icon" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#1c2a16" stroke="#79b356" stroke-width="1.6"/><path d="M7 12.5l3.4 3.5L17 8.5" fill="none" stroke="#b7e08f" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const UI_SVG_STAR = '<svg viewBox="0 0 24 24" class="vk-icon" aria-hidden="true"><path d="M12 2 22 12 12 22 2 12z" fill="#3a2c0c" stroke="#f1dca4" stroke-width="1.6" stroke-linejoin="round"/><path d="M12 7v10M7 12h10" stroke="#f1dca4" stroke-width="2.2" stroke-linecap="round"/></svg>';

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Small helpers
// ─────────────────────────────────────────────────────────────────────────────────────────────
function UI_id(id) { return document.getElementById(id); }

function UI_el(tag, cls, html) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html !== undefined) e.innerHTML = html;
  return e;
}

function UI_esc(s) { return String(s).replace(/[&<>"']/g, (c) => UI_ESC_MAP[c]); }

function UI_num(v, def = 0) { return typeof v === 'number' && v === v && v !== Infinity && v !== -Infinity ? v : def; }

// German decimal formatting: 2.5 → "2,5"; trailing ",0" is dropped.
function UI_dec(n, digits = 1) {
  const s = UI_num(n).toFixed(digits);
  return (s.indexOf('.') < 0 ? s : s.replace(/\.?0+$/, '')).replace('.', ',');
}

function UI_icon(id) { return iconSVG(id, 48); }

function UI_frac(v, max) {
  v = UI_num(v); max = UI_num(max, 1);
  if (!(max > 0)) return 0;
  const f = v / max;
  return f < 0 ? 0 : (f > 1 ? 1 : f);
}

// "[E] Beeren sammeln" → keycap markup. The text is escaped first.
function UI_keyText(text) { return UI_esc(text).replace(/\[([^\]\[]{1,14})\]/g, '<kbd>$1</kbd>'); }

function UI_stackMax(id) { const it = ITEMS[id]; return it && it.stack > 0 ? it.stack : 1; }

// ── money (v2): the wallet lives in G.craft.silver (total in Hacksilber); 100 Hacksilber = 1 Goldmünze ──────────────
function UI_silver() { const cr = G.craft; return cr ? Math.max(0, Math.floor(UI_num(cr.silver))) : 0; }

// A price / reward as coin chips: Goldmünzen = floor(silver / 100), Hacksilber = remainder.
function UI_moneyHTML(silver, cls) {
  silver = Math.max(0, Math.round(UI_num(silver)));
  const g = Math.floor(silver / 100), s = silver - g * 100;
  let h = '<span class="money' + (cls ? ' ' + cls : '') + '">';
  if (g > 0) h += '<span class="coin gold"><span class="ico">' + UI_icon('gold_coin') + '</span><b>' + g + '</b></span>';
  if (s > 0 || g === 0) h += '<span class="coin silver"><span class="ico">' + UI_icon('hacksilver') + '</span><b>' + s + '</b></span>';
  return h + '</span>';
}

// German plain text ("3 Goldmünzen 45 Hacksilber") for tooltips and footer lines.
function UI_moneyText(silver) {
  silver = Math.max(0, Math.round(UI_num(silver)));
  if (typeof formatMoney === 'function') return String(formatMoney(silver));
  const g = Math.floor(silver / 100), s = silver - g * 100;
  return (g > 0 ? g + (g === 1 ? ' Goldmünze' : ' Goldmünzen') : '') + (g > 0 && s > 0 ? ' ' : '') + (s > 0 || g === 0 ? s + ' Hacksilber' : '');
}

// The purse: always both denominations, with captions. `label` adds the "Geldbeutel" caption in front.
function UI_walletHTML(silver, label = true) {
  silver = Math.max(0, Math.round(UI_num(silver)));
  const g = Math.floor(silver / 100), s = silver - g * 100;
  return '<div class="wallet" data-silver="' + silver + '">' + (label ? '<span class="w-lbl">Geldbeutel</span>' : '') +
    '<span class="coin gold" data-tip="item:gold_coin"><span class="ico">' + UI_icon('gold_coin') + '</span><b>' + g + '</b><em>' + (g === 1 ? 'Goldmünze' : 'Goldmünzen') + '</em></span>' +
    '<span class="coin silver" data-tip="item:hacksilver"><span class="ico">' + UI_icon('hacksilver') + '</span><b>' + s + '</b><em>Hacksilber</em></span></div>';
}

// 272 s → "4:32"
function UI_clock(sec) {
  sec = Math.max(0, Math.ceil(UI_num(sec)));
  const m = Math.floor(sec / 60), s = sec - m * 60;
  return m + (s < 10 ? ':0' : ':') + s;
}

// 300 s → "5 Min", 90 s → "1:30 Min", 45 s → "45 Sek"
function UI_duration(sec) {
  sec = Math.max(0, Math.round(UI_num(sec)));
  if (sec < 60) return sec + ' Sek';
  return (sec % 60 === 0 ? String(sec / 60) : UI_clock(sec)) + ' Min';
}

// An NPC line in German quotation marks (quotes that the text already carries are dropped first).
function UI_quote(s) { return '„' + UI_esc(String(s).replace(/^[\s„“”"»«]+|[\s„“”"»«]+$/g, '')) + '“'; }

// Cost chips with have/need colouring (reads G.inv).
function UI_costChips(cost, mult = 1) {
  let h = '';
  if (!cost) return h;
  for (const id in cost) {
    const need = cost[id] * mult, have = G.inv.count(id);
    h += '<span class="cost' + (have < need ? ' miss' : '') + '" data-tip="item:' + id + '"><span class="ico">' + UI_icon(id) + '</span><b>' +
      (have > 999 ? '999+' : have) + '</b><em>/ ' + need + '</em></span>';
  }
  return h;
}

function UI_typeLabel(it) {
  let t = UI_TYPE_LABEL[it.type] || 'Gegenstand';
  if ((it.type === 'tool' || it.type === 'weapon') && UI_TOOL_LABEL[it.tool]) t += ' · ' + UI_TOOL_LABEL[it.tool];
  else if (it.type === 'armor') t += ' · ' + (UI_SLOT_LABEL[it.slot] || '');
  return t;
}

// Stat rows of an item for tooltips / the recipe detail pane: [label, value, cssClass].
function UI_itemRows(it) {
  const rows = [], t = it.type;
  if (t === 'tool' || t === 'weapon') {
    if (it.tool === 'bow') rows.push(['Schaden', 'je nach Pfeil', '']);
    else if (it.dmg > 0) rows.push(['Schaden', String(it.dmg), '']);
    if (it.frost > 0) rows.push(['Frostschaden', '+' + it.frost, 'frost']);
    if (it.torpor > 0) rows.push(['Betäubung', '+' + it.torpor, 'good']);
    if (it.range > 0) rows.push(['Reichweite', UI_dec(it.range) + ' m', '']);
    if (it.cooldown > 0) rows.push(['Angriffszeit', UI_dec(it.cooldown, 2) + ' s', '']);
    if (it.woodMult > 0) rows.push(['Holzertrag', '×' + UI_dec(it.woodMult), 'good']);
    if (it.stoneMult > 0) rows.push(['Steinertrag', '×' + UI_dec(it.stoneMult), 'good']);
    if (it.stamina > 0) rows.push(['Ausdauer je Hieb', String(it.stamina), '']);
    if (it.light) rows.push(['Licht', 'Ja', 'good']);
  } else if (t === 'food') {
    if (it.hunger) rows.push(['Sättigung', '+' + it.hunger, 'good']);
    if (it.thirst) rows.push(['Durst', '+' + it.thirst, 'good']);
    if (it.hp > 0) rows.push(['Leben', '+' + it.hp, 'good']);
    else if (it.hp < 0) rows.push(['Leben', String(it.hp).replace('-', '−'), 'bad']);
    if (it.buff && it.buff.id) {
      const cr = G.craft, bs = cr && typeof cr.buffInfo === 'function' ? cr.buffInfo(it.buff.id) : null, bi = UI_BUFF_INFO[it.buff.id];
      rows.push([UI_esc((bs && bs.name) || (bi ? bi[0] : 'Wirkung')), UI_esc((bs && bs.desc) || (bi ? bi[1] : it.buff.id)), 'good']);
      if (it.buff.duration > 0) rows.push(['Wirkdauer', UI_duration(it.buff.duration), '']);
    }
  } else if (t === 'currency') {
    if (it.value > 1) rows.push(['Wert', it.value + ' Hacksilber', '']);
  } else if (t === 'drink') {
    if (it.thirst > 0) rows.push(['Durst', '+' + it.thirst, 'good']);
  } else if (t === 'ammo') {
    rows.push(['Schaden', String(it.dmg || 0), '']);
    if (it.torpor > 0) rows.push(['Betäubung', '+' + it.torpor, 'good']);
  } else if (t === 'shield') {
    rows.push(['Block', Math.round((it.block || 0) * 100) + ' %', 'good']);
  } else if (t === 'armor') {
    rows.push(['Rüstung', Math.round((it.armor || 0) * 100) + ' %', 'good']);
    rows.push(['Kälteschutz', it.warm ? 'Ja' : 'Nein', it.warm ? 'good' : '']);
  } else if (t === 'saddle') {
    const def = CREATURE_DEFS[it.species];
    rows.push(['Reittier', def ? def.name : String(it.species), '']);
  }
  if (TAME_FOOD.herb[it.id] > 0) rows.push(['Zähmfutter', 'Pflanzenfresser +' + TAME_FOOD.herb[it.id], 'good']);
  if (TAME_FOOD.meat[it.id] > 0) rows.push(['Zähmfutter', 'Fleischfresser +' + TAME_FOOD.meat[it.id], 'good']);
  return rows;
}

function UI_rowsHTML(rows) {
  if (!rows.length) return '';
  let h = '<div class="tt-rows">';
  for (let i = 0; i < rows.length; i++) h += '<span>' + rows[i][0] + '</span><b class="' + rows[i][2] + '">' + rows[i][1] + '</b>';
  return h + '</div>';
}

function UI_barHTML(cls, frac, text) {
  return '<div class="bar ' + cls + '"><i class="bar-fill" style="transform:scaleX(' + frac.toFixed(3) + ')"></i>' +
    (text !== undefined ? '<b class="bar-txt">' + text + '</b>' : '') + '</div>';
}

// A value bar whose DOM is only touched when the displayed value changes.
class UI_Bar {
  constructor(root, pct = false) {
    this.root = root;
    this.fill = root.querySelector('.bar-fill');
    this.lag = root.querySelector('.bar-lag');
    this.txt = root.querySelector('.bar-txt');
    this.pct = pct;
    this._f = -1; this._a = -1; this._b = -1; this._low = false;
  }

  set(value, max, lowAt = 0) {
    value = UI_num(value); max = UI_num(max, 1);
    if (!(max > 0)) max = 1;
    let f = value / max;
    f = f < 0 ? 0 : (f > 1 ? 1 : f);
    const q = Math.round(f * 250) / 250;
    if (q !== this._f) {
      this._f = q;
      const t = 'scaleX(' + q + ')';
      this.fill.style.transform = t;
      if (this.lag) this.lag.style.transform = t;
    }
    if (this.txt) {
      const a = this.pct ? Math.round(f * 100) : (value > 0 ? Math.ceil(value - 0.001) : 0), b = this.pct ? 0 : Math.round(max);
      if (a !== this._a || b !== this._b) {
        this._a = a; this._b = b;
        this.txt.textContent = this.pct ? a + ' %' : a + ' / ' + b;
      }
    }
    const low = lowAt > 0 && f <= lowAt;
    if (low !== this._low) { this._low = low; this.root.classList.toggle('low', low); }
  }
}

// A row/grid of inventory slots bound to a slot range; render() diffs against what is shown.
class UI_SlotGrid {
  constructor(host, key, count, offset = 0, keyLabels = false) {
    this.host = host; this.key = key; this.count = count; this.offset = offset;
    this.els = []; this.icons = []; this.counts = [];
    this._ids = new Array(count).fill(null);
    this._n = new Int32Array(count);
    this._shown = count;
    for (let i = 0; i < count; i++) {
      const el = UI_el('div', 'slot');
      el.dataset.inv = key;
      el.dataset.idx = String(offset + i);
      if (keyLabels) el.appendChild(UI_el('span', 'slot-key', String(i + 1)));
      const ic = UI_el('span', 'slot-icon'), cn = UI_el('span', 'slot-count');
      el.appendChild(ic); el.appendChild(cn);
      host.appendChild(el);
      this.els.push(el); this.icons.push(ic); this.counts.push(cn);
    }
  }

  // Shows only the first n slots (creature packs have 12 or 24).
  setShown(n) {
    n = Math.max(0, Math.min(this.count, n | 0));
    if (n === this._shown) return;
    this._shown = n;
    for (let i = 0; i < this.count; i++) this.els[i].classList.toggle('ui-hidden', i >= n);
  }

  render(inv) {
    const slots = inv ? inv.slots : null;
    for (let i = 0; i < this._shown; i++) {
      const s = slots ? slots[this.offset + i] : null;
      const id = s && ITEMS[s.id] ? s.id : null, n = id ? s.count : 0;
      if (id !== this._ids[i]) {
        this._ids[i] = id;
        this.icons[i].innerHTML = id ? UI_icon(id) : '';
        this.els[i].classList.toggle('filled', !!id);
        if (id) this.els[i].dataset.tip = 'item:' + id; else delete this.els[i].dataset.tip;
      }
      if (n !== this._n[i]) {
        this._n[i] = n;
        this.counts[i].textContent = n > 1 ? String(n) : '';
      }
    }
  }
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// UIManager
// ─────────────────────────────────────────────────────────────────────────────────────────────
class UIManager {
  constructor() {
    // public state
    this.modal = null;                  // null | 'menu' | 'station' | 'chest' | 'tame' | 'trader' | 'tavern' | 'captain' | 'quests'
    this.tab = 'inventory';             // active tab of the character menu
    this.station = null;                // 'campfire' | 'workbench' | 'furnace' (station view)
    this.stationPiece = null;
    this.chest = null;                  // building piece with .inv
    this.creature = null;               // creature shown in the companion view
    this.trader = null;                 // trader id of the open trade view ('smith' | 'stable'; 'inn' while the tavern is open)
    this.ready = false;                 // setReady() was called
    this.pauseOpen = false;
    this.dead = false;                  // death screen is up

    this._inited = false;
    this._d = null;                     // DOM cache
    this._time = 0;
    this._slowT = 0;
    this._starting = false;
    this._startHidden = false;
    this._saveLabel = '';               // "Stufe 5 · Tag 3" of the stored saga (start screen)
    this._trDocked = false;             // clock / sound pill docked above an open menu panel
    this._hudOn = false;
    this._w = 1280; this._h = 720;
    this._v = null;                     // scratch Vector3 (created in init)
    this._pendingNotes = [];            // notify() calls before init()

    // HUD caches
    this._bars = null;
    this._hot = null;
    this._hbSel = -1;
    this._heldId = null; this._heldT = 0; this._heldOn = false;
    this._mount = null; this._mountCd = -1; this._mountReady = null; this._mountName = ''; this._mountLvl = -1;
    this._hudMode = -1; this._buildOn = false; this._buildSel = null; this._buildReason = null; this._buildPoor = null;
    this._clock = ''; this._night = null; this._muted = null; this._volume = -1;
    this._level = -1; this._xpQ = -1; this._pts = -1;
    this._ammoOn = false; this._ammoN = -1; this._ammoType = '';
    this._lowHp = false;
    this._prompt = null; this._promptOn = false; this._promptWarn = false;
    this._status = null;
    this._unlockT = 0; this._lockHint = false;
    this._feed = []; this._feedActive = 0; this._noteSeq = 0;
    this._floats = []; this._floatActive = 0;
    this._flashAnim = null;
    this._lvlT = 0;
    this._deathAt = 0;                 // wall-clock time (ms) from which the respawn button works
    this._nameToItem = null;

    // dirty flags (set by events, consumed in update)
    this._dHot = true; this._dAmmo = true; this._dXp = true; this._dBuild = true; this._dBuildCost = true;
    this._dSlots = true; this._dEquip = true; this._dCraft = true; this._dEng = true; this._dChar = true;
    this._dComp = true; this._dTame = true; this._dTabs = true; this._dWeight = true; this._dHead = true;
    this._dTrade = true; this._dTavern = true; this._dCaptain = true; this._dQuest = true;      // v2 village views
    this._dWallet = true; this._dQuestHud = true; this._dBuffs = true;                          // purse pane, HUD tracker, HUD buff badges
    this._heavyT = 0;
    this._frame = 0; this._openFrame = -9;

    // modal caches
    this._view = null;
    this._recipe = null;                // selected recipe id
    this._near = { hand: true, campfire: false, workbench: false, furnace: false };
    this._pHot = null; this._pPack = null; this._chestGrid = null; this._tameGrid = null;
    this._tameSig = ''; this._tameBars = null; this._tameRefs = null;
    this._compRefs = [];
    this._releaseArm = 0;
    this._foot = []; this._footDirty = false;

    // v2: wallet / quests / buffs
    this._walletShown = -1;             // silver shown in the purse of the shared inventory pane
    this._noteCalls = 0;                // notify() counter: lets a trade action see whether the economy already reported it
    this._rumor = '';                   // last rumour bought in the tavern (this session)
    this._qp = { have: 0, need: 1, ready: false };      // scratch result of _questProg()
    this._hqN = -1; this._hqUid = [null, null, null]; this._hqHave = [-1, -1, -1]; this._hqNeed = [-1, -1, -1]; this._hqReady = [false, false, false];
    this._buffs = []; this._buffN = 0; this._buffKnown = -1;
    this._tavBuffRefs = [];

    // slot interaction
    this._press = null;                 // { el, key, idx, x, y, shift, drag }
    this._picked = null;                // { key, idx, el } — click-to-move source
    this._dropEl = null;
    this._backdropDown = false;
    this._tipEl = null; this._tipKey = ''; this._tipW = 0; this._tipH = 0;
    this._mx = 0; this._my = 0;
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // init
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  init() {
    if (this._inited) return;
    const root = UI_id('ui-root');
    if (!root) { console.error('[UI] ui.html markup is missing (#ui-root)'); return; }
    const d = this._d = {
      root,
      hud: UI_id('hud'), float: UI_id('hud-float'), cross: UI_id('hud-crosshair'),
      tr: UI_id('hud-tr'), map: UI_id('hud-map'), clockGlyph: UI_id('hud-clock-glyph'), clockText: UI_id('hud-clock-text'), mute: UI_id('hud-mute'),
      feed: UI_id('hud-feed'), status: UI_id('hud-status'), quests: UI_id('hud-quests'), buffs: UI_id('hud-buffs'),
      mount: UI_id('hud-mount'), mountIcon: UI_id('hud-mount-icon'), mountName: UI_id('hud-mount-name'), mountLvl: UI_id('hud-mount-lvl'),
      mountBars: UI_id('hud-mount-bars'), mountAb: UI_id('hud-mount-ability'), mountAbName: UI_id('hud-mount-ability-name'),
      bars: UI_id('hud-bars'), prompt: UI_id('hud-prompt'), build: UI_id('hud-build'), bbName: UI_id('bb-name'), bbDesc: UI_id('bb-desc'),
      bbList: UI_id('bb-list'), bbCost: UI_id('bb-cost'), bbReason: UI_id('bb-reason'),
      held: UI_id('hud-held'), hotbar: UI_id('hud-hotbar'), levelN: UI_id('hud-level-n'), levelPts: UI_id('hud-level-pts'),
      ammo: UI_id('hud-ammo'), ammoIco: UI_id('hud-ammo-ico'), ammoN: UI_id('hud-ammo-n'), ammoLbl: UI_id('hud-ammo-lbl'),
      xpFill: UI_id('hud-xp-fill'), levelup: UI_id('hud-levelup'), levelupN: UI_id('hud-levelup-n'), levelupSub: UI_id('hud-levelup-sub'),
      lockhint: UI_id('hud-lockhint'), lowhp: UI_id('ui-lowhp'), vignette: UI_id('ui-vignette'),
      modal: UI_id('ui-modal'), panel: UI_id('ui-panel'), titleIco: UI_id('ui-title-ico'), titleMain: UI_id('ui-title-main'),
      titleSub: UI_id('ui-title-sub'), tabs: UI_id('ui-tabs'), close: UI_id('ui-close'), foot: UI_id('ui-foot'),
      views: {
        inventory: UI_id('view-inventory'), craft: UI_id('view-craft'), engrams: UI_id('view-engrams'), character: UI_id('view-character'),
        companions: UI_id('view-companions'), chest: UI_id('view-chest'), tame: UI_id('view-tame'),
        trader: UI_id('view-trader'), tavern: UI_id('view-tavern'), captain: UI_id('view-captain'), quests: UI_id('view-quests')
      },
      invStats: UI_id('inv-stats'), craftList: UI_id('craft-list'), craftDetail: UI_id('craft-detail'),
      chestLeft: UI_id('chest-left'), tameLeft: UI_id('tame-left'),
      pause: UI_id('pause-screen'), pausePanel: UI_id('pause-panel'), pauseTitle: UI_id('pause-title'), pauseSub: UI_id('pause-sub'),
      pauseMain: UI_id('pause-main'), pauseKeys: UI_id('pause-keys'), pauseKeysList: UI_id('pause-keys-list'),
      pauseStatus: UI_id('pause-status'), pauseLoad: UI_id('pause-load'), pauseVol: UI_id('pause-volume'), pauseVolN: UI_id('pause-volume-n'),
      pauseMute: UI_id('pause-mute'), pauseNew: UI_id('pause-new'), pauseConfirm: UI_id('pause-confirm'),
      death: UI_id('death-screen'), deathInfo: UI_id('death-info'), deathBtn: UI_id('death-respawn'), deathHint: UI_id('death-hint'),
      start: UI_id('start-screen'), btnStart: UI_id('btn-start'), btnContinue: UI_id('btn-continue'), startStatus: UI_id('start-status'),
      btnContinueInfo: UI_id('btn-continue-info'), startConfirm: UI_id('start-confirm'), startConfirmText: UI_id('start-confirm-text'),
      startMute: UI_id('start-mute'), startMuteIco: UI_id('start-mute-ico'), startMuteLbl: UI_id('start-mute-lbl'),
      tip: UI_id('ui-tip'), drag: UI_id('ui-drag')
    };
    for (const k in d) {
      if (!d[k]) { console.error('[UI] ui.html is missing the element for "' + k + '"'); return; }
    }
    for (const k in d.views) {
      if (!d.views[k]) { console.error('[UI] ui.html is missing the view "' + k + '"'); return; }
    }
    this._inited = true;
    this._v = new THREE.Vector3();
    this._nameToItem = {};
    for (const id in ITEMS) this._nameToItem[ITEMS[id].name] = id;

    this._buildHud();
    this._buildMenu();
    this._bind();
    this._subscribe();
    this._resize();
    this._syncAudioUi(true);

    const pend = this._pendingNotes;
    this._pendingNotes = [];
    for (let i = 0; i < pend.length; i++) this.notify(pend[i][0], pend[i][1]);
  }

  _buildHud() {
    const d = this._d;
    const mkBar = (cls, icon, host) => {
      const row = UI_el('div', 'hbar', '<span class="hbar-ico">' + UI_icon(icon) + '</span><div class="bar ' + cls +
        '"><i class="bar-lag"></i><i class="bar-fill"></i><b class="bar-txt"></b></div>');
      host.appendChild(row);
      return new UI_Bar(row.lastChild);
    };
    this._bars = {
      hp: mkBar('bar-hp', 'hp', d.bars), st: mkBar('bar-st', 'stamina', d.bars),
      hu: mkBar('bar-hu', 'hunger', d.bars), th: mkBar('bar-th', 'thirst', d.bars),
      mHp: mkBar('bar-hp', 'hp', d.mountBars), mSt: mkBar('bar-st', 'stamina', d.mountBars)
    };
    d.mountCd = d.mountAb.querySelector('.cd i');

    this._hot = new UI_SlotGrid(d.hotbar, 'h', UI_HOTBAR, 0, true);

    // status badges (created once, shown on demand)
    const mkBadge = (icon, label, color) => {
      const el = UI_el('div', 'stat-badge ui-hidden', '<span class="ico">' + UI_icon(icon) + '</span><b>' + label + '</b>');
      el.style.setProperty('--sc', color);
      d.status.appendChild(el);
      return { el, on: false, crit: false };
    };
    this._status = {
      cold: mkBadge('cold', 'Kälte', '#8fd0ff'), hunger: mkBadge('hunger', 'Hunger', '#f0ac4a'),
      thirst: mkBadge('thirst', 'Durst', '#74bdf0'), weight: mkBadge('carry', 'Überladen', '#e0c890')
    };

    // buff badges (v2): pooled, filled from G.craft.activeBuffs(); everything is visible text (the HUD takes no pointer events)
    for (let i = 0; i < UI_BUFF_POOL; i++) {
      const el = UI_el('div', 'buff-badge ui-hidden', '<span class="ico"></span><div><b></b><span class="bf-time"></span></div><i class="bf-bar"><i></i></i>');
      d.buffs.appendChild(el);
      this._buffs.push({ el, ico: el.firstChild, name: el.querySelector('b'), time: el.querySelector('.bf-time'), bar: el.querySelector('.bf-bar i'),
        id: null, s: -1, q: -1, total: 1, low: false });
    }

    // notification pool
    for (let i = 0; i < UI_FEED_POOL; i++) {
      const el = UI_el('div', 'note ui-hidden', '<span class="note-txt"></span><span class="note-n"></span><span class="note-ico"></span>');
      d.feed.appendChild(el);
      this._feed.push({ el, txt: el.children[0], nEl: el.children[1], ico: el.children[2], state: 0, t: 0, text: '', kind: '', count: 1, seq: 0 });
    }
    // floating text pool
    for (let i = 0; i < UI_FLOAT_POOL; i++) {
      const el = UI_el('div', 'ftxt ui-hidden');
      d.float.appendChild(el);
      this._floats.push({ el, x: 0, y: 0, z: 0, age: 0, life: 1, ox: 0, active: false, big: false });
    }
    // pause: controls list
    let h = '';
    for (let i = 0; i < UI_CONTROLS.length; i++) h += '<div><span>' + UI_CONTROLS[i][0] + '</span><span>' + UI_CONTROLS[i][1] + '</span></div>';
    d.pauseKeysList.innerHTML = h;
  }

  _buildMenu() {
    const d = this._d;
    // tabs
    let h = '';
    for (let i = 0; i < UI_TABS.length; i++) {
      h += '<button class="tab" type="button" data-tab="' + UI_TABS[i] + '">' + UI_TAB_LABEL[UI_TABS[i]] + '<span class="badge ui-hidden"></span></button>';
    }
    d.tabs.innerHTML = h;
    d.tabEls = {};
    for (let i = 0; i < UI_TABS.length; i++) d.tabEls[UI_TABS[i]] = d.tabs.children[i];

    // player inventory pane (shared by the inventory tab, the chest view and the companion view)
    const p = d.pinv = UI_el('div', '');
    p.id = 'ui-pinv';
    p.innerHTML = '<div class="pane-head"><span class="pane-title">Dein Inventar</span><span class="grow"></span>' +
      '<span class="weight" data-tip="text:Traglast|Wer mehr trägt als seine Traglast erlaubt, wird langsam. Investiere Attributspunkte in Traglast oder lagere Vorräte in Truhen.">' +
      '<span class="ico">' + UI_icon('carry') + '</span><b></b><em></em><span class="wbar"><i></i></span></span>' +
      '<button class="vk-btn sm" type="button" data-act="sort">Sortieren</button></div>' +
      '<div class="pane-label">Schnellleiste</div><div class="slots" data-grid="hot"></div>' +
      '<div class="pane-label">Rucksack</div><div class="slots" data-grid="pack"></div>' +
      '<div class="pane-label">Geldbeutel</div><div class="wallet-row"></div>';
    d.walletRow = p.querySelector('.wallet-row');
    d.weight = p.querySelector('.weight');
    d.weightB = d.weight.querySelector('b');
    d.weightEm = d.weight.querySelector('em');
    d.weightBar = d.weight.querySelector('.wbar i');
    this._pHot = new UI_SlotGrid(p.querySelector('[data-grid="hot"]'), 'p', UI_HOTBAR, 0, true);
    this._pPack = new UI_SlotGrid(p.querySelector('[data-grid="pack"]'), 'p', G.inv.size - UI_HOTBAR, UI_HOTBAR, false);

    // equipment slots
    d.equip = {};
    const es = d.views.inventory.querySelectorAll('.slot[data-inv="e"]');
    for (let i = 0; i < es.length; i++) d.equip[es[i].dataset.idx] = { el: es[i], icon: es[i].querySelector('.slot-icon'), id: undefined };

    // chest pane
    d.chestLeft.innerHTML = '<div class="pane-head"><span class="pane-title">Vorratstruhe</span><span class="grow"></span><span class="weight" id="chest-count"></span></div>' +
      '<div class="chest-art"><span class="ico">' + UI_icon('chest') + '</span></div>' +
      '<div class="pane-label">Inhalt</div><div class="slots" data-grid="chest"></div>' +
      '<div class="btn-row"><button class="vk-btn sm" type="button" data-act="take-all">Alles nehmen</button>' +
      '<button class="vk-btn sm" type="button" data-act="put-all">Rucksack einlagern</button></div>';
    d.chestCount = d.chestLeft.querySelector('#chest-count');
    this._chestGrid = new UI_SlotGrid(d.chestLeft.querySelector('[data-grid="chest"]'), 'o', 16, 0, false);

    // companion pane: rebuilt top + persistent slot grid + rebuilt controls
    d.tameLeft.innerHTML = '<div data-part="top"></div><div class="pane-label" data-part="label">Inventar</div>' +
      '<div class="slots" data-grid="tame"></div><div class="grow"></div><div data-part="ctl"></div>';
    d.tameTop = d.tameLeft.querySelector('[data-part="top"]');
    d.tameLabel = d.tameLeft.querySelector('[data-part="label"]');
    d.tameCtl = d.tameLeft.querySelector('[data-part="ctl"]');
    d.tameGridEl = d.tameLeft.querySelector('[data-grid="tame"]');
    this._tameGrid = new UI_SlotGrid(d.tameGridEl, 'o', 24, 0, false);
  }

  _bind() {
    const d = this._d;
    window.addEventListener('resize', () => this._resize());

    // start screen
    d.btnStart.addEventListener('click', () => this._startNew());
    d.btnContinue.addEventListener('click', () => this._start(true));
    UI_id('start-new-yes').addEventListener('click', () => this._start(false));
    UI_id('start-new-no').addEventListener('click', () => this._startConfirm(false));
    d.startMute.addEventListener('click', () => this._toggleMute(true));

    // HUD widgets that are clickable when the pointer is free
    d.mute.addEventListener('click', () => this._toggleMute(false));
    d.map.addEventListener('click', () => { const m = G.minimap; if (m && typeof m.cycleZoom === 'function') m.cycleZoom(); });
    d.hotbar.addEventListener('click', (e) => {
      const s = e.target instanceof Element ? e.target.closest('.slot') : null;
      if (s && G.player && G.input.gameplay()) G.player.selectHotbar(parseInt(s.dataset.idx, 10) || 0);
    });
    d.build.addEventListener('click', (e) => {
      const b = e.target instanceof Element ? e.target.closest('[data-piece]') : null;
      if (b && G.building && G.building.active) G.building.select(b.dataset.piece);
    });

    // modal: clicks, slots, tooltips
    d.close.addEventListener('click', () => this.closeMenus());
    d.modal.addEventListener('click', (e) => this._onModalClick(e));
    d.modal.addEventListener('dblclick', (e) => this._onModalDbl(e));
    d.modal.addEventListener('mousedown', (e) => this._onModalDown(e));
    d.modal.addEventListener('contextmenu', (e) => this._onModalContext(e));
    d.modal.addEventListener('change', (e) => this._onModalChange(e));
    d.modal.addEventListener('keydown', (e) => this._onModalKey(e));
    d.modal.addEventListener('focusin', (e) => { if (e.target === this._tipEl) this._hideTip(); });   // rename field: the "Name ändern" hint goes away while typing
    window.addEventListener('mousemove', (e) => this._onMouseMove(e));
    window.addEventListener('mouseup', (e) => this._onMouseUp(e));
    window.addEventListener('blur', () => { this._cancelDrag(); this._hideTip(); });
    d.root.addEventListener('mouseover', (e) => this._onTipOver(e));
    d.root.addEventListener('mouseout', (e) => this._onTipOut(e));
    // A focused button would swallow Space / Enter → never keep focus on buttons. (Not via e.target: a handler may
    // already have replaced the clicked icon inside the button, and a detached node has no button ancestor any more.)
    d.root.addEventListener('click', () => {
      const a = document.activeElement;
      if (a && a.tagName === 'BUTTON' && d.root.contains(a)) a.blur();
    });

    // pause menu
    UI_id('pause-resume').addEventListener('click', () => this.closePause());
    UI_id('pause-save').addEventListener('click', () => this._pauseSave());
    d.pauseLoad.addEventListener('click', () => this._pauseLoad());
    UI_id('pause-controls').addEventListener('click', () => this._pauseView('keys'));
    UI_id('pause-fullscreen').addEventListener('click', () => { G.input.toggleFullscreen(); this._sfx('ui', 0.6); });
    UI_id('pause-keys-back').addEventListener('click', () => this._pauseView('main'));
    d.pauseNew.addEventListener('click', () => { d.pauseConfirm.classList.remove('ui-hidden'); d.pauseNew.classList.add('ui-hidden'); this._sfx('ui', 0.6); });
    UI_id('pause-new-no').addEventListener('click', () => { d.pauseConfirm.classList.add('ui-hidden'); d.pauseNew.classList.remove('ui-hidden'); });
    UI_id('pause-new-yes').addEventListener('click', () => this._newSaga());
    d.pauseMute.addEventListener('click', () => this._toggleMute(true));
    d.pauseVol.addEventListener('input', () => {
      const v = clamp((parseFloat(d.pauseVol.value) || 0) / 100, 0, 1);
      if (G.audio && typeof G.audio.setVolume === 'function') G.audio.setVolume(v);
      this._syncAudioUi(true);
    });
    // a focused range input would count as "typing" for the InputManager (Esc would not close the pause menu)
    d.pauseVol.addEventListener('change', () => { d.pauseVol.blur(); this._sfx('ui', 0.7); });
    d.pauseVol.addEventListener('keydown', (e) => { if (e.code === 'Escape') { d.pauseVol.blur(); this.closePause(); } });

    // death screen
    d.deathBtn.addEventListener('click', () => this._respawn());
  }

  _subscribe() {
    const ev = G.events;
    ev.on('invChanged', (inv) => {
      this._dSlots = true;
      if (inv === G.inv) {
        this._dHot = true; this._dCraft = true; this._dBuildCost = true; this._dWeight = true; this._dAmmo = true;
        this._dTrade = true; this._dTavern = true;          // sell list, materials / room of offers (gather quests: 5 Hz check in _updQuests)
      }
    });
    ev.on('walletChanged', () => { this._dWallet = true; this._dTrade = true; this._dTavern = true; this._dCaptain = true; this._dQuest = true; });
    ev.on('questsChanged', () => { this._dQuest = true; this._dQuestHud = true; });
    ev.on('buffsChanged', () => { this._dBuffs = true; this._dTavern = true; });
    ev.on('equipChanged', () => { this._dEquip = true; this._dChar = true; });
    ev.on('hotbarChanged', () => { this._dHot = true; this._dAmmo = true; });
    ev.on('xpChanged', () => { this._dXp = true; this._dChar = true; this._dEng = true; this._dTabs = true; });
    ev.on('levelUp', () => { this._dXp = true; this._dChar = true; this._dEng = true; this._dCraft = true; this._dTabs = true; });
    ev.on('skillUp', () => { this._dChar = true; });
    ev.on('engramUnlocked', () => { this._dEng = true; this._dCraft = true; this._dBuild = true; this._dTabs = true; this._dXp = true; });
    ev.on('creaturesChanged', () => { this._dComp = true; this._dTame = true; });
    ev.on('tamed', () => { this._dComp = true; this._dTame = true; });
    ev.on('mountChanged', () => { this._dComp = true; });
    ev.on('buildModeChanged', () => { this._dBuild = true; });
    ev.on('structuresChanged', () => { this._dCraft = true; });
    ev.on('playerDied', () => { if (!this.dead) this.showDeath(); });
    ev.on('playerRespawned', () => { if (this.dead) this._hideDeath(); });
    ev.on('loaded', () => {
      this._rumor = '';
      this._dirtyAll();
      this._syncAudioUi(true);
      const p = G.player;
      if (p && p.dead && !this.dead) this.showDeath();
      else if (p && !p.dead && this.dead) this._hideDeath();
    });
  }

  _dirtyAll() {
    this._dHot = this._dAmmo = this._dXp = this._dBuild = this._dBuildCost = true;
    this._dSlots = this._dEquip = this._dCraft = this._dEng = this._dChar = true;
    this._dComp = this._dTame = this._dTabs = this._dWeight = this._dHead = true;
    this._dTrade = this._dTavern = this._dCaptain = this._dQuest = this._dWallet = this._dQuestHud = this._dBuffs = true;
    this._hbSel = -1; this._heldId = null;
    this._tameSig = '';
  }

  _resize() {
    this._w = window.innerWidth || 1280;
    this._h = window.innerHeight || 720;
  }

  _sfx(name, volume = 1) {
    const a = G.audio;
    if (a && typeof a.play === 'function') a.play(name, { volume });
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // start screen
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  setReady() {
    this.ready = true;
    if (!this._inited) return;
    const d = this._d;
    const has = this._hasSave();
    // short summary of the stored saga: shown on the "continue" button and in the overwrite question
    let label = '';
    if (has) {
      let info = null;
      try { info = typeof G.save.info === 'function' ? G.save.info() : null; } catch (err) { info = null; }
      if (info) label = 'Stufe ' + Math.max(1, Math.round(UI_num(info.level, 1))) + ' · Tag ' + Math.max(1, Math.round(UI_num(info.day, 1)));
    }
    this._saveLabel = label;
    d.btnContinueInfo.textContent = label;
    d.btnStart.disabled = false;
    d.btnContinue.disabled = !has;
    d.btnContinue.classList.toggle('ui-hidden', !has);
    d.btnStart.classList.toggle('primary', !has);
    d.btnContinue.classList.toggle('primary', has);
    if (has) d.btnContinue.parentNode.insertBefore(d.btnContinue, d.btnStart);
    d.startStatus.textContent = has ? 'Deine Saga wartet auf dich.' : 'Die Insel erwartet dich.';
    d.start.classList.add('ready');
    this._syncAudioUi(true);                              // the stored sound settings were applied during boot
  }

  _hasSave() {
    try { return !!(G.save && G.save.hasSave()); } catch (err) { return false; }
  }

  // "Neue Saga beginnen": while a stored saga exists this only asks. The new game's first save (autosave, switching the
  // tab, closing or reloading the page) replaces the old saga, so it takes a second, explicit click to get there.
  _startNew() {
    if (!this.ready || this._starting || G.state.started) return;
    if (this._hasSave()) { this._startConfirm(true); this._sfx('ui', 0.6); }
    else this._start(false);
  }

  _startConfirm(show) {
    const d = this._d;
    if (show) {
      d.startConfirmText.textContent = 'Deine bestehende Saga' + (this._saveLabel ? ' (' + this._saveLabel + ')' : '') +
        ' wird überschrieben. Wirklich neu beginnen?';
    }
    d.startConfirm.classList.toggle('ui-hidden', !show);
    d.btnStart.classList.toggle('ui-hidden', show);
  }

  _start(load) {
    if (!this.ready || this._starting || G.state.started) return;
    const d = this._d;
    this._starting = true;
    this._startConfirm(false);
    d.btnStart.disabled = true;
    d.btnContinue.disabled = true;
    d.startStatus.textContent = load ? 'Die Saga wird fortgesetzt …' : 'Die Segel werden gesetzt …';
    try {
      G.loop.start({ load: !!load });
    } catch (err) {
      console.error('[UI] start failed:', err);
      this._starting = false;
      d.btnStart.disabled = false;
      d.btnContinue.disabled = d.btnContinue.classList.contains('ui-hidden');
      d.startStatus.textContent = 'Der Start ist fehlgeschlagen – bitte lade die Seite neu.';
    }
  }

  // Title screen keys: M toggles the sound (as the legend says), Esc takes the overwrite question back.
  _startKeys() {
    const inp = G.input, d = this._d;
    if (inp.pressed('KeyM')) { inp.consume('KeyM'); this._toggleMute(true); }
    if (inp.pressed('Escape') && !d.startConfirm.classList.contains('ui-hidden')) { inp.consume('Escape'); this._startConfirm(false); }
  }

  hideStartScreen() {
    if (!this._inited || this._startHidden) return;
    this._startHidden = true;
    const d = this._d;
    d.start.classList.add('st-out');
    setTimeout(() => d.start.classList.add('ui-hidden'), 1300);
    this._showHud();
  }

  _showHud() {
    if (this._hudOn) return;
    this._hudOn = true;
    this._d.hud.classList.remove('ui-hidden');
    this._d.tr.classList.remove('ui-hidden');
    this._dirtyAll();
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // per-frame update
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  update(dt) {
    if (!this._inited) return;
    dt = UI_num(dt);
    if (dt < 0) dt = 0;
    this._time += dt;
    this._frame++;
    const st = G.state;
    if (!st.started) { if (this.ready) this._startKeys(); return; }
    if (!this._startHidden) this.hideStartScreen();

    this._keys();

    this._slowT += dt;
    const slow = this._slowT >= 0.2;
    if (slow) this._slowT = 0;

    this._updHud(dt, slow);
    if (this._feedActive > 0) this._updFeed(dt);
    if (this._floatActive > 0) this._updFloats(dt);
    if (this._foot.length) this._updFoot(dt);

    if (this.dead) {
      if (this._deathAt > 0 && performance.now() >= this._deathAt) { this._deathAt = 0; this._d.deathBtn.disabled = false; }
    } else if (this.modal !== null) {
      this._heavyT -= dt;
      if (slow) this._liveModal();
      if (this.modal !== null) this._renderModal();
    }
    if (slow && this._tipEl && !this._tipEl.isConnected) this._hideTip();
  }

  // Keys owned by the UI (see the ownership table): Tab / KeyI, Escape, KeyM; E closes an open menu.
  _keys() {
    const inp = G.input;
    if (inp.pressed('Escape')) {
      inp.consume('Escape');
      if (this.dead) { /* the death screen only reacts to its button */ }
      else if (this.modal !== null) this.closeMenus();
      else if (this.pauseOpen) {
        if (!this._d.pauseKeys.classList.contains('ui-hidden')) this._pauseView('main');
        else this.closePause();
      } else this.openPause();
    }
    if (this.modal !== null) {
      if (inp.pressed('Tab') || inp.pressed('KeyI') || inp.pressed('KeyE')) {
        inp.consume('Tab'); inp.consume('KeyI'); inp.consume('KeyE');
        // the very key press that opened the panel (E on a chest / station / animal) must not close it again
        if (this._frame > this._openFrame + 1) this.closeMenus();
      }
    } else if (!this.pauseOpen && !this.dead) {
      if (inp.pressed('Tab') || inp.pressed('KeyI')) {
        inp.consume('Tab'); inp.consume('KeyI');
        this.openMenu('inventory');
      }
    }
    if (inp.pressed('KeyM')) { inp.consume('KeyM'); this._toggleMute(false); }
  }

  _updHud(dt, slow) {
    const d = this._d, st = G.state, p = G.player, b = G.building;
    // overall HUD mode: 0 gameplay, 1 modal / paused / dead
    const mode = (st.menuOpen || st.paused) ? 1 : 0;
    if (mode !== this._hudMode) { this._hudMode = mode; d.hud.classList.toggle('hud-modal', mode === 1); }
    // an open panel covers the minimap corner: only the clock / sound pill stays (clickable) above it
    const dock = this.modal !== null;
    if (dock !== this._trDocked) { this._trDocked = dock; d.tr.classList.toggle('docked', dock); }
    if (!p || !p.attr) return;
    const attr = p.attr;
    const bars = this._bars;
    bars.hp.set(p.hp, attr.maxHp, 0.25);
    bars.st.set(p.stamina, attr.maxStamina, 0);
    bars.hu.set(p.hunger, 100, 0.2);
    bars.th.set(p.thirst, 100, 0.2);

    const low = !p.dead && p.hp > 0 && p.hp < attr.maxHp * 0.25;
    if (low !== this._lowHp) { this._lowHp = low; d.lowhp.classList.toggle('on', low); }

    // hotbar
    if (this._dHot) { this._dHot = false; this._hot.render(G.inv); this._heldCheck(p, false); }
    if (p.hotbarIndex !== this._hbSel) {
      const els = this._hot.els;
      if (this._hbSel >= 0 && els[this._hbSel]) els[this._hbSel].classList.remove('sel');
      this._hbSel = p.hotbarIndex;
      if (els[this._hbSel]) els[this._hbSel].classList.add('sel');
      this._heldCheck(p, true);
      this._dAmmo = true;
    }
    if (this._heldOn) {
      this._heldT -= dt;
      if (this._heldT <= 0) { this._heldOn = false; d.held.classList.remove('show'); }
    }
    if (this._dAmmo || slow) { this._dAmmo = false; this._updAmmo(p); }

    // level / xp
    const cr = G.craft;
    if (cr) {
      if (cr.level !== this._level) { this._level = cr.level; d.levelN.textContent = String(cr.level); }
      const xq = Math.round(UI_frac(cr.xp, cr.xpForLevel(cr.level)) * 200) / 200;
      if (xq !== this._xpQ) { this._xpQ = xq; d.xpFill.style.transform = 'scaleX(' + xq + ')'; }
      if (this._dXp) {
        this._dXp = false;
        const pts = (cr.statPoints | 0) + cr.availableEngramCount();
        if (pts !== this._pts) {
          this._pts = pts;
          d.levelPts.textContent = String(pts);
          d.levelPts.classList.toggle('ui-hidden', pts <= 0);
        }
      }
    }

    // mount
    const m = p.mount || null;
    if (m !== this._mount) {
      this._mount = m;
      d.mount.classList.toggle('ui-hidden', !m);
      this._mountName = ''; this._mountLvl = -1; this._mountCd = -1; this._mountReady = null;
      if (m) {
        d.mountIcon.innerHTML = UI_icon(m.species);
        const ab = m.def ? UI_ABILITY_LABEL[m.def.ability] : null;
        d.mountAb.classList.toggle('ui-hidden', !ab);
        d.mountAbName.textContent = ab || '';
      }
    }
    if (m) {
      bars.mHp.set(m.hp, m.maxHp, 0.25);
      bars.mSt.set(m.stamina, m.maxStamina, 0);
      const cdq = Math.round((1 - clamp(UI_num(m.abilityCooldown), 0, 1)) * 100) / 100;
      if (cdq !== this._mountCd) { this._mountCd = cdq; d.mountCd.style.transform = 'scaleX(' + cdq + ')'; }
      const rdy = cdq >= 1;
      if (rdy !== this._mountReady) { this._mountReady = rdy; d.mountAb.classList.toggle('ready', rdy); }
      if (slow) {
        const nm = m.tamed && m.name ? m.name : (m.def ? m.def.name : '');
        if (nm !== this._mountName) { this._mountName = nm; d.mountName.textContent = nm; }
        if (m.level !== this._mountLvl) { this._mountLvl = m.level; d.mountLvl.textContent = 'Stufe ' + (m.level | 0); }
      }
    }

    // build bar
    const bOn = !!(b && b.active);
    if (bOn !== this._buildOn) {
      this._buildOn = bOn;
      d.build.classList.toggle('ui-hidden', !bOn);
      d.hud.classList.toggle('build', bOn);
      if (bOn) this._trimFeed(UI_FEED_VISIBLE_BUILD);     // the build bar takes the lower part of the feed column
      this._dBuild = true;
      this._applyPrompt();
    }
    if (bOn) {
      if (b.selected !== this._buildSel) this._dBuild = true;
      if (this._dBuild) { this._dBuild = false; this._dBuildCost = false; this._renderBuild(b); }
      else if (this._dBuildCost) { this._dBuildCost = false; this._renderBuildCost(b); }
      const reason = b.ghostReason || '';
      if (reason !== this._buildReason) {
        this._buildReason = reason;
        d.bbReason.textContent = reason || 'Bereit zum Platzieren';
        d.bbReason.classList.toggle('ok', !reason);
        this._applyPrompt();
      }
    }

    if (slow) this._updSlow(p);
  }

  // 5 Hz: clock, status badges, pointer-lock hint, audio button.
  _updSlow(p) {
    const d = this._d, w = G.world;
    if (w) {
      const s = w.timeString();
      if (s !== this._clock) { this._clock = s; d.clockText.textContent = s; }
      const night = w.isNight();
      if (night !== this._night) { this._night = night; d.clockGlyph.innerHTML = UI_icon(night ? 'moon' : 'sun'); }
    }
    this._syncAudioUi(false);

    const sb = this._status;
    this._badge(sb.cold, !!p.cold && !p.dead, !!p.freezing);
    this._badge(sb.hunger, p.hunger < 25 && !p.dead, p.hunger <= 0.5);
    this._badge(sb.thirst, p.thirst < 25 && !p.dead, p.thirst <= 0.5);
    this._badge(sb.weight, !!p.overweight && !p.dead, false);
    this._updBuffs();
    this._updQuests();

    const free = G.input.gameplay() && !G.input.locked;
    if (free) this._unlockT += 0.2; else this._unlockT = 0;
    const hint = free && this._unlockT > 0.7 && this._unlockT < 7;
    if (hint !== this._lockHint) { this._lockHint = hint; d.lockhint.classList.toggle('show', hint); }
  }

  _badge(b, on, crit) {
    if (on !== b.on) { b.on = on; b.el.classList.toggle('ui-hidden', !on); }
    if (crit !== b.crit) { b.crit = crit; b.el.classList.toggle('crit', crit); }
  }

  // ── v2 HUD: buff badges (5 Hz) ────────────────────────────────────────────────────────────────
  // Active buffs as the economy reports them; [] while that part of G.craft is missing.
  _buffList() {
    const cr = G.craft;
    if (!cr || typeof cr.activeBuffs !== 'function') return UI_NONE;
    const l = cr.activeBuffs();
    return Array.isArray(l) ? l : UI_NONE;
  }

  _updBuffs() {
    const cr = G.craft, pool = this._buffs;
    if (!cr || typeof cr.buffLeft !== 'function') {
      if (this._buffN > 0) { for (let i = 0; i < pool.length; i++) pool[i].el.classList.add('ui-hidden'); this._buffN = 0; }
      return;
    }
    // presence poll of the known buffs: keeps the badges right even if a 'buffsChanged' was missed
    let known = 0;
    for (let i = 0; i < UI_BUFF_IDS.length; i++) if (cr.buffLeft(UI_BUFF_IDS[i]) > 0) known++;
    if (known !== this._buffKnown) { this._buffKnown = known; this._dBuffs = true; }
    if (this._dBuffs) {
      this._dBuffs = false;
      const list = this._buffList();
      let n = 0;
      for (let i = 0; i < list.length && n < pool.length; i++) {
        const b = list[i];
        if (!b || !b.id || !(b.left > 0)) continue;
        const bd = pool[n++], info = UI_BUFF_INFO[b.id];
        bd.id = b.id; bd.s = -1; bd.q = -1; bd.low = false;
        bd.total = Math.max(1, UI_num(b.total, b.left));
        bd.ico.innerHTML = UI_icon(b.icon || ('buff_' + b.id));
        bd.name.textContent = b.name || (info ? info[0] : String(b.id));
        bd.el.style.setProperty('--sc', UI_BUFF_COLOR[b.id] || '#e0c890');
        bd.el.className = 'buff-badge';
      }
      for (let i = n; i < this._buffN; i++) { pool[i].el.className = 'buff-badge ui-hidden'; pool[i].id = null; }
      this._buffN = n;
    }
    for (let i = 0; i < this._buffN; i++) {
      const bd = pool[i], left = UI_num(cr.buffLeft(bd.id));
      if (!(left > 0)) { this._dBuffs = true; continue; }
      const sec = Math.ceil(left);
      if (sec !== bd.s) { bd.s = sec; bd.time.textContent = UI_clock(sec); }
      const q = Math.round(UI_frac(left, bd.total) * 100) / 100;
      if (q !== bd.q) { bd.q = q; bd.bar.style.transform = 'scaleX(' + q + ')'; }
      const low = left <= 30;
      if (low !== bd.low) { bd.low = low; bd.el.classList.toggle('low', low); }
    }
  }

  // ── v2 HUD: quest tracker (5 Hz change check; the DOM is rebuilt only when a number or a quest changed) ──────────
  // Progress of one quest into the scratch object this._qp.
  _questProg(q) {
    const cr = G.craft, out = this._qp;
    const r = cr && typeof cr.questProgress === 'function' ? cr.questProgress(q) : null;
    const need = Math.max(1, Math.round(UI_num(r ? r.need : q.need, 1)));
    let have = Math.max(0, Math.floor(UI_num(r ? r.have : q.have)));
    if (have > need) have = need;
    out.have = have; out.need = need;
    out.ready = r ? !!r.ready : have >= need;
    return out;
  }

  _updQuests() {
    const d = this._d, cr = G.craft, qs = cr && Array.isArray(cr.quests) ? cr.quests : null;
    const n = qs ? Math.min(UI_QUEST_LINES, qs.length) : 0;
    let changed = this._dQuestHud || n !== this._hqN;
    this._dQuestHud = false;
    for (let i = 0; i < n; i++) {
      const q = qs[i];
      if (!q) { if (this._hqUid[i] !== null) { this._hqUid[i] = null; changed = true; } continue; }
      const pr = this._questProg(q);
      if (q.uid !== this._hqUid[i] || pr.have !== this._hqHave[i] || pr.need !== this._hqNeed[i] || pr.ready !== this._hqReady[i]) {
        this._hqUid[i] = q.uid; this._hqHave[i] = pr.have; this._hqNeed[i] = pr.need; this._hqReady[i] = pr.ready;
        changed = true;
      }
    }
    if (!changed) return;
    this._hqN = n;
    this._dQuest = true;                                   // the quest-stone view shows the same numbers
    let h = '', ready = 0;
    for (let i = 0; i < n; i++) {
      const q = qs[i];
      if (!q) continue;
      const rdy = this._hqReady[i], have = this._hqHave[i], need = this._hqNeed[i];
      if (rdy) ready++;
      h += '<div class="hq-line' + (rdy ? ' ready' : '') + '"><span class="ico">' + UI_icon(q.icon || ('quest_' + q.cat)) + '</span><span class="hq-title">' +
        UI_esc(q.title || UI_QUEST_CAT[q.cat] || 'Auftrag') + '</span><b class="hq-n">' + have + '/' + need + '</b>' + (rdy ? '<span class="hq-ok">' + UI_SVG_CHECK + '</span>' : '') +
        '<i class="hq-bar"><i style="transform:scaleX(' + UI_frac(have, need).toFixed(3) + ')"></i></i></div>';
    }
    if (!h) { d.quests.classList.add('ui-hidden'); d.quests.innerHTML = ''; return; }
    d.quests.innerHTML = '<div class="hq-head"><span class="ico">' + UI_icon('quest') + '</span>Aufträge' +
      (ready > 0 ? '<em>Zum Queststein!</em>' : '') + '</div>' + h;
    d.quests.classList.remove('ui-hidden');
  }

  // Shows the name of the newly selected / changed held item for a moment.
  _heldCheck(p, force) {
    const s = G.inv.slots[p.hotbarIndex];
    const id = s ? s.id : null;
    if (id === this._heldId && !force) return;
    this._heldId = id;
    const d = this._d;
    if (id && ITEMS[id]) {
      d.held.textContent = ITEMS[id].name;
      d.held.classList.add('show');
      this._heldOn = true; this._heldT = 1.7;
    } else if (this._heldOn) {
      this._heldOn = false;
      d.held.classList.remove('show');
    }
  }

  _updAmmo(p) {
    const d = this._d;
    const s = G.inv.slots[p.hotbarIndex];
    const it = s ? ITEMS[s.id] : null;
    const on = !!(it && it.tool === 'bow') && !p.mount && !p.boat;
    if (on !== this._ammoOn) {
      this._ammoOn = on;
      d.ammo.classList.toggle('ui-hidden', !on);
      this._ammoN = -1; this._ammoType = '';
    }
    if (!on) return;
    const type = p.ammoType === 'tranq_arrow' ? 'tranq_arrow' : 'arrow';
    if (type !== this._ammoType) {
      this._ammoType = type;
      d.ammoIco.innerHTML = UI_icon(type);
      d.ammoLbl.innerHTML = UI_esc(itemName(type)) + ' · <kbd>Q</kbd>';
      d.ammo.classList.toggle('tranq', type === 'tranq_arrow');
    }
    const n = G.inv.count(type);
    if (n !== this._ammoN) {
      this._ammoN = n;
      d.ammoN.textContent = String(n);
      d.ammo.classList.toggle('empty', n <= 0);
    }
  }

  _renderBuild(b) {
    const d = this._d;
    const list = b.unlockedPieces();
    const sel = b.selected;
    this._buildSel = sel;
    const bp = BUILD_PIECES[sel];
    d.bbName.textContent = bp ? bp.name : '—';
    d.bbDesc.textContent = bp ? bp.desc : '';
    let h = '';
    for (let i = 0; i < list.length; i++) {
      const id = list[i], pc = BUILD_PIECES[id];
      if (!pc) continue;
      h += '<div class="bb-piece' + (id === sel ? ' sel' : '') + (G.inv.has(pc.cost) ? '' : ' poor') + '" data-piece="' + id + '" data-tip="piece:' + id + '">' + UI_icon(id) + '</div>';
    }
    d.bbList.innerHTML = h;
    this._renderBuildCost(b);
  }

  _renderBuildCost(b) {
    const d = this._d, bp = BUILD_PIECES[b.selected];
    d.bbCost.innerHTML = bp ? '<span class="lbl">Kosten</span>' + UI_costChips(bp.cost) : '';
    const kids = d.bbList.children;
    for (let i = 0; i < kids.length; i++) {
      const pc = BUILD_PIECES[kids[i].dataset.piece];
      if (pc) kids[i].classList.toggle('poor', !G.inv.has(pc.cost));
    }
  }

  _syncAudioUi(force) {
    const a = G.audio, d = this._d;
    const muted = !!(a && a.muted), vol = a ? UI_num(a.volume, 0.8) : 0.8;
    if (force || muted !== this._muted) {
      this._muted = muted;
      const svg = UI_icon(muted ? 'mute' : 'sound');
      d.mute.innerHTML = svg; d.pauseMute.innerHTML = svg; d.startMuteIco.innerHTML = svg;
      d.mute.classList.toggle('muted', muted); d.pauseMute.classList.toggle('muted', muted); d.startMute.classList.toggle('muted', muted);
      d.startMuteLbl.textContent = muted ? 'Ton aus' : 'Ton an';
    }
    if (force || vol !== this._volume) {
      this._volume = vol;
      const pc = Math.round(vol * 100);
      if (document.activeElement !== d.pauseVol) d.pauseVol.value = String(pc);
      d.pauseVol.style.setProperty('--v', pc + '%');
      d.pauseVolN.textContent = pc + ' %';
    }
  }

  _toggleMute(quiet) {
    const a = G.audio;
    if (!a || typeof a.toggleMute !== 'function') return;
    const m = a.toggleMute();
    this._syncAudioUi(true);
    if (!m) this._sfx('ui', 0.7);
    if (!quiet && G.state.started) this.notify(m ? 'Ton aus' : 'Ton an', 'info');
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // notifications, prompt, floating text, flashes
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  notify(text, kind = 'info') {
    if (text === null || text === undefined) return;
    text = String(text);
    if (!text) return;
    if (!UI_NOTE_LIFE[kind]) kind = 'info';
    this._noteCalls++;
    if (!this._inited) {
      if (this._pendingNotes.length < 8) this._pendingNotes.push([text, kind]);
      return;
    }
    const feed = this._feed, life = UI_NOTE_LIFE[kind];
    // the same message again → count it up instead of stacking lines
    for (let i = 0; i < feed.length; i++) {
      const n = feed[i];
      if (n.state === 1 && n.text === text && n.kind === kind) {
        n.count++;
        n.nEl.textContent = '×' + n.count;
        if (life - n.t > 0.15) {                            // restart the bump animation (not for per-frame spam)
          n.el.classList.remove('bump');
          void n.el.offsetWidth;
          n.el.classList.add('bump');
        }
        n.t = life;
        return;
      }
    }
    let node = null, oldest = null, active = 0;
    for (let i = 0; i < feed.length; i++) {
      const n = feed[i];
      if (n.state === 0) { if (!node) node = n; continue; }
      if (n.state === 1) { active++; if (!oldest || n.seq < oldest.seq) oldest = n; }
    }
    if (!node) {                                          // pool exhausted → recycle the oldest line
      node = oldest || feed[0];
      if (node.state !== 0) this._feedActive--;
    } else if (active >= (this._buildOn ? UI_FEED_VISIBLE_BUILD : UI_FEED_VISIBLE) && oldest) {   // too many lines → retire the oldest early
      oldest.state = 2; oldest.t = 0.45;
      oldest.el.classList.add('out');
    }
    node.state = 1; node.t = life; node.text = text; node.kind = kind; node.count = 1; node.seq = ++this._noteSeq;
    node.el.className = 'note k-' + kind;
    node.txt.textContent = text;
    node.nEl.textContent = '';
    node.ico.innerHTML = this._noteIcon(text, kind);
    this._d.feed.appendChild(node.el);                    // newest at the bottom
    this._feedActive++;
    if (this.modal !== null || this.pauseOpen) this._footNote(text, kind);
  }

  _noteIcon(text, kind) {
    if (kind === 'warn') return UI_SVG_WARN;
    if (kind === 'level') return UI_icon('xp');
    if (kind === 'tame') return UI_icon('beastmaster');
    if (kind === 'quest') return UI_icon('quest');
    if (kind === 'skill') {
      for (const id in SKILLS) if (text.indexOf(SKILLS[id].name) === 0) return UI_icon(id);
      return UI_icon('xp');
    }
    if (kind === 'item') {
      const m = /^[+\-−]?\s*\d+\s*[×x]?\s*([^,(]+?)\s*(?:,|\(|$)/.exec(text);
      const id = m ? this._nameToItem[m[1]] : null;
      return UI_icon(id || 'pouch');
    }
    return UI_SVG_INFO;
  }

  // Retires the oldest lines until at most `max` are left (fewer lines fit above the build bar).
  _trimFeed(max) {
    const feed = this._feed;
    for (;;) {
      let active = 0, oldest = null;
      for (let i = 0; i < feed.length; i++) {
        const n = feed[i];
        if (n.state === 1) { active++; if (!oldest || n.seq < oldest.seq) oldest = n; }
      }
      if (active <= max || !oldest) return;
      oldest.state = 2; oldest.t = 0.45;
      oldest.el.classList.add('out');
    }
  }

  _updFeed(dt) {
    const feed = this._feed;
    for (let i = 0; i < feed.length; i++) {
      const n = feed[i];
      if (n.state === 0) continue;
      n.t -= dt;
      if (n.t > 0) continue;
      if (n.state === 1) { n.state = 2; n.t = 0.45; n.el.classList.add('out'); }
      else { n.state = 0; n.el.className = 'note ui-hidden'; this._feedActive--; }
    }
  }

  setPrompt(text) {
    text = text === null || text === undefined || text === '' ? null : String(text);
    if (text === this._prompt) return;
    this._prompt = text;
    if (this._inited) this._applyPrompt();
  }

  _applyPrompt() {
    const d = this._d;
    let text = this._prompt;
    // in build mode the bar already shows the placement reason
    if (text !== null && this._buildOn && text === this._buildReason) text = null;
    const on = text !== null;
    if (on) {
      const warn = text.charCodeAt(0) !== 91;            // labels start with "[E]" …; anything else is a hint / reason
      d.prompt.innerHTML = UI_keyText(text);
      if (warn !== this._promptWarn) { this._promptWarn = warn; d.prompt.classList.toggle('warn', warn); }
    }
    if (on !== this._promptOn) { this._promptOn = on; d.prompt.classList.toggle('ui-hidden', !on); }
  }

  floatText(worldPos, text, color = '#fff') {
    if (!this._inited || !worldPos || !this._hudOn) return;
    const x = worldPos.x, y = worldPos.y, z = worldPos.z;
    if (!(x === x) || !(y === y) || !(z === z)) return;
    const pool = this._floats;
    let f = null, oldest = pool[0];
    for (let i = 0; i < pool.length; i++) {
      if (!pool[i].active) { f = pool[i]; break; }
      if (pool[i].age > oldest.age) oldest = pool[i];
    }
    if (!f) f = oldest; else this._floatActive++;
    text = String(text);
    f.x = x; f.y = y; f.z = z;
    f.age = 0; f.life = 1.2;
    f.ox = (Math.random() - 0.5) * 34;
    f.active = true;
    const big = text.length > 1 && text.charCodeAt(text.length - 1) === 33;      // "…!" = crit / knock-out
    f.el.textContent = text;
    f.el.style.color = color || '#fff';
    f.el.style.opacity = '0';
    f.el.className = big ? 'ftxt big' : 'ftxt';
  }

  _updFloats(dt) {
    const cam = G.camera, pool = this._floats, v = this._v, W = this._w, H = this._h;
    for (let i = 0; i < pool.length; i++) {
      const f = pool[i];
      if (!f.active) continue;
      f.age += dt;
      if (f.age >= f.life || !cam) {
        f.active = false;
        f.el.className = 'ftxt ui-hidden';
        this._floatActive--;
        continue;
      }
      const k = f.age / f.life;
      v.set(f.x, f.y + 0.3 + k * 1.15, f.z).project(cam);
      if (!(v.z < 1) || v.z < -1 || !(v.x === v.x) || !(v.y === v.y) || v.x < -1.3 || v.x > 1.3 || v.y < -1.3 || v.y > 1.3) {
        f.el.style.opacity = '0';
        continue;
      }
      const sx = (v.x * 0.5 + 0.5) * W + f.ox, sy = (-v.y * 0.5 + 0.5) * H;
      const s = k < 0.12 ? 0.6 + (k / 0.12) * 0.6 : (k < 0.26 ? 1.2 - ((k - 0.12) / 0.14) * 0.2 : 1);
      const o = k < 0.68 ? 1 : 1 - (k - 0.68) / 0.32;
      f.el.style.transform = 'translate3d(' + sx.toFixed(1) + 'px,' + sy.toFixed(1) + 'px,0) translate(-50%,-50%) scale(' + s.toFixed(2) + ')';
      f.el.style.opacity = o.toFixed(2);
    }
  }

  flashDamage() {
    if (!this._inited) return;
    const el = this._d.vignette;
    if (typeof el.animate !== 'function') return;
    if (this._flashAnim) { try { this._flashAnim.cancel(); } catch (err) { /* ignore */ } }
    this._flashAnim = el.animate([{ opacity: 0.95 }, { opacity: 0.55, offset: 0.25 }, { opacity: 0 }], { duration: 560, easing: 'ease-out' });
  }

  showLevelUp(level) {
    if (!this._inited) return;
    const d = this._d, cr = G.craft;
    level = Math.max(1, Math.floor(UI_num(level, cr ? cr.level : 1)));
    d.levelupN.textContent = 'STUFE ' + level;
    let pts = 0;
    if (cr && typeof cr.engramPointsForLevel === 'function') pts = cr.engramPointsForLevel(level) | 0;
    d.levelupSub.innerHTML = '+1 Attributspunkt' + (pts > 0 ? ' · +' + pts + ' Engrammpunkte' : '') + ' — <kbd>Tab</kbd> öffnet dein Charakter-Menü';
    d.levelup.classList.remove('show');
    void d.levelup.offsetWidth;                            // restart the CSS animation
    d.levelup.classList.add('show');
    this._dXp = true;
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // death screen
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  showDeath() {
    if (!this._inited || this.dead) return;
    const d = this._d, st = G.state;
    this.dead = true;
    this._closeModal();
    if (this.pauseOpen) { this.pauseOpen = false; d.pause.classList.add('ui-hidden'); }
    st.menuOpen = false;
    st.paused = true;
    G.input.exitLock();
    const w = G.world, cr = G.craft, p = G.player;
    let info = '';
    if (w && typeof w.timeString === 'function') info = w.timeString();
    if (cr) info += (info ? '  ·  ' : '') + 'Stufe ' + cr.level;
    d.deathInfo.textContent = info;
    d.deathHint.textContent = p && p.spawn ? 'Du erwachst an deinem Bett – mit dem, was du bei dir trugst.'
      : 'Du erwachst am alten Steg. Ein Bett setzt deinen Spawnpunkt.';
    d.deathBtn.disabled = true;
    this._deathAt = performance.now() + 1400;   // real time: a slow frame rate must not delay the button
    d.death.classList.remove('ui-hidden');
    this.setPrompt(null);
  }

  _respawn() {
    if (!this.dead || (this._deathAt > 0 && performance.now() < this._deathAt)) return;
    const p = G.player;
    try { if (p) p.respawn(); }
    catch (err) { console.error('[UI] respawn failed:', err); }
    this._hideDeath();                                    // normally already done by 'playerRespawned'
  }

  _hideDeath() {
    if (!this.dead) return;
    this.dead = false;
    this._d.death.classList.add('ui-hidden');
    G.state.paused = false;
    this._dirtyAll();
    G.input.requestLock();
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // menus: open / close
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  isOpen() { return this.modal !== null; }

  toggleMenu(tab = 'inventory') {
    if (this.modal === 'menu' && this.tab === tab) this.closeMenus();
    else this.openMenu(tab);
  }

  openMenu(tab = 'inventory') {
    if (!this._canOpen()) return;
    if (UI_TABS.indexOf(tab) < 0) tab = 'inventory';
    this.tab = tab;
    this.station = null; this.stationPiece = null; this.chest = null; this.creature = null; this.trader = null;
    this._openModal('menu');
  }

  openStation(type, piece = null) {
    if (!this._canOpen()) return;
    if (!UI_STATION_TITLE[type]) { this.openMenu('craft'); return; }
    this.station = type; this.stationPiece = piece || null;
    this.chest = null; this.creature = null; this.trader = null;
    this._recipe = null;
    this._openModal('station');
  }

  openChest(piece) {
    if (!this._canOpen() || !piece || !piece.inv) return;
    this.chest = piece;
    this.station = null; this.stationPiece = null; this.creature = null; this.trader = null;
    this._openModal('chest');
  }

  openTameMenu(creature) {
    if (!this._canOpen() || !creature || !creature.inv || creature.alive === false) return;
    if (!creature.tamed && creature.state !== 'unconscious') return;      // an awake wild animal has no menu
    this.creature = creature;
    this.station = null; this.stationPiece = null; this.chest = null; this.trader = null;
    this._tameSig = '';
    this._releaseArm = 0;
    this._openModal('tame');
  }

  // ── v2 village menus (CONTRACT §19.10). They live on the same panel chrome as every other kind; with the economy part
  //    of G.craft missing they open with a placeholder instead of failing. ─────────────────────────────────────────
  // Trade view of 'smith' / 'stable' (any id of G.craft.traders works). 'inn' and 'captain' have views of their own.
  openTrader(traderId) {
    if (!this._canOpen()) return;
    if (traderId === 'inn') { this.openTavern(); return; }
    if (traderId === 'captain') { this.openCaptain(); return; }
    this._clearCtx();
    this.trader = typeof traderId === 'string' && traderId ? traderId : 'smith';
    this._openModal('trader');
  }

  openTavern() {
    if (!this._canOpen()) return;
    this._clearCtx();
    this.trader = 'inn';                                   // the tavern menu sells the innkeeper's offers
    this._openModal('tavern');
  }

  openCaptain() {
    if (!this._canOpen()) return;
    this._clearCtx();
    this._openModal('captain');
  }

  openQuests() {
    if (!this._canOpen()) return;
    this._clearCtx();
    this._openModal('quests');
  }

  // Drops the context of every modal kind (an open* call may replace another kind without closing it first).
  _clearCtx() {
    this.station = null; this.stationPiece = null; this.chest = null; this.creature = null; this.trader = null;
  }

  // Empties the village views: a hidden view must not keep stale buttons / prices, and every opening starts at the top.
  _clearVillageViews() {
    const views = this._d.views;
    for (let i = 0; i < UI_VILLAGE_VIEWS.length; i++) {
      const v = views[UI_VILLAGE_VIEWS[i]];
      if (v.firstChild) v.innerHTML = '';
    }
    this._tavBuffRefs.length = 0;
  }

  closeMenus() {
    if (!this._inited || this.modal === null) return;
    this._closeModal();
    this._sfx('ui', 0.45);
    const st = G.state;
    if (st.started && !st.paused && !this.dead) G.input.requestLock();
  }

  _canOpen() {
    const st = G.state, p = G.player;
    return this._inited && st.started && !this.pauseOpen && !this.dead && !(p && p.dead);
  }

  _openModal(kind) {
    const d = this._d, fresh = this.modal === null;
    this._cancelDrag(); this._hideTip(); this._setPicked(null);
    this.modal = kind;
    G.state.menuOpen = true;
    if (fresh) {
      this._openFrame = this._frame;
      G.input.exitLock();
      d.modal.classList.remove('ui-hidden');
      this._sfx('ui', 0.6);
    }
    this._foot.length = 0; this._footDirty = false;
    this._layoutModal();
    this._dSlots = this._dEquip = this._dCraft = this._dEng = this._dChar = this._dComp = this._dTame = this._dTabs = this._dWeight = true;
    this._dTrade = this._dTavern = this._dCaptain = this._dQuest = this._dWallet = true;
    this._heavyT = 0;
    this._renderModal();
  }

  // Hides the modal without touching the pointer lock (shared by closeMenus / pause / death).
  _closeModal() {
    if (this.modal === null) return;
    const d = this._d;
    this._cancelDrag(); this._hideTip(); this._setPicked(null);
    const ae = document.activeElement;
    if (ae && ae !== document.body && d.modal.contains(ae) && typeof ae.blur === 'function') ae.blur();
    this.modal = null; this._view = null;
    this._clearCtx();
    this._clearVillageViews();
    this._tameBars = null; this._tameRefs = null; this._compRefs.length = 0;
    d.modal.classList.add('ui-hidden');
    G.state.menuOpen = false;
  }

  _viewOf() {
    if (this.modal === 'menu') return this.tab;
    if (this.modal === 'station') return 'craft';
    return this.modal;
  }

  // Shows the right view, header, footer hints and moves the shared player pane into it.
  _layoutModal() {
    const d = this._d, view = this._viewOf();
    this._view = view;
    this._clearVillageViews();
    for (const k in d.views) d.views[k].classList.toggle('ui-hidden', k !== view);
    const menu = this.modal === 'menu';
    d.tabs.classList.toggle('ui-hidden', !menu);
    if (menu) for (const k in d.tabEls) d.tabEls[k].classList.toggle('on', k === this.tab);
    const host = d.views[view].querySelector('.pinv-host');
    if (host && d.pinv.parentNode !== host) host.appendChild(d.pinv);
    d.foot.innerHTML = UI_FOOT[view] || '';
    this._dHead = true;
  }

  _renderHead() {
    const d = this._d;
    let icon = 'pouch', main = '', sub = '';
    if (this.modal === 'menu') {
      icon = UI_TAB_ICON[this.tab]; main = UI_TAB_LABEL[this.tab]; sub = UI_TAB_SUB[this.tab];
    } else if (this.modal === 'station') {
      icon = this.station; main = UI_STATION_TITLE[this.station][0]; sub = UI_STATION_TITLE[this.station][1];
    } else if (this.modal === 'chest') {
      icon = 'chest'; main = 'Vorratstruhe'; sub = 'Sicherer Stauraum';
    } else if (this.modal === 'tame' && this.creature) {
      const c = this.creature;
      icon = c.species; main = c.tamed && c.name ? c.name : c.def.name;
      sub = c.tamed ? 'Gefährte · Stufe ' + (c.level | 0) : 'Zähmung · Stufe ' + (c.level | 0);
    } else if (this.modal === 'trader') {
      const n = this._npcInfo(this.trader);
      icon = n.icon; main = n.name; sub = n.title + ' · ' + this._villageName();
    } else if (this.modal === 'tavern') {
      const n = this._npcInfo('inn');
      icon = n.icon; main = 'Langhaus-Taverne'; sub = n.name + ' · ' + n.title;
    } else if (this.modal === 'captain') {
      const n = this._npcInfo('captain');
      icon = n.icon; main = 'Fernfahrten'; sub = n.name + ' · ' + n.title;
    } else if (this.modal === 'quests') {
      icon = 'quest'; main = 'Queststein'; sub = 'Aufträge des Außenpostens';
    }
    d.titleIco.innerHTML = UI_icon(icon);
    d.titleMain.textContent = main;
    d.titleSub.textContent = sub;
  }

  _renderTabBadges() {
    const d = this._d, cr = G.craft;
    if (!cr) return;
    const set = (tab, n) => {
      const b = d.tabEls[tab].lastChild;
      b.textContent = String(n);
      b.classList.toggle('ui-hidden', !(n > 0));
    };
    set('engrams', cr.availableEngramCount());
    set('character', cr.statPoints | 0);
  }

  // Applies everything that is flagged dirty for the visible view.
  _renderModal() {
    const v = this._view;
    if (this._dHead) { this._dHead = false; this._renderHead(); }
    if (this._dTabs && this.modal === 'menu') { this._dTabs = false; this._renderTabBadges(); }
    if (this._footDirty) { this._footDirty = false; this._renderFoot(); }
    if (v === 'inventory' || v === 'chest' || v === 'tame') {
      if (this._dSlots) {
        this._dSlots = false;
        this._pHot.render(G.inv);
        this._pPack.render(G.inv);
        if (v === 'chest' && this.chest) this._renderChest();
        if (v === 'tame' && this.creature) this._tameGrid.render(this.creature.inv);
        if (this._picked && !this._slotItem(this._picked.key, this._picked.idx)) this._setPicked(null);
      }
      if (this._dWeight) { this._dWeight = false; this._renderWeight(); }
      if (this._dWallet) { this._dWallet = false; this._renderWallet(); }
      if (v === 'inventory' && this._dEquip) { this._dEquip = false; this._renderEquip(); }
      if (v === 'tame' && this._dTame) { this._dTame = false; this._renderTame(); }
      return;
    }
    if (this._heavyT > 0) return;                          // innerHTML rebuilds: at most ~8 per second (village views: see UI_VILLAGE_GAP)
    // v2 village views: rebuilt on the next update after an event (trades, wallet, bag, quest progress, buffs)
    if (v === 'trader') { if (this._dTrade) { this._dTrade = false; this._heavyT = UI_VILLAGE_GAP; this._renderTrader(); } return; }
    if (v === 'tavern') { if (this._dTavern) { this._dTavern = false; this._heavyT = UI_VILLAGE_GAP; this._renderTavern(); } return; }
    if (v === 'captain') { if (this._dCaptain) { this._dCaptain = false; this._heavyT = UI_VILLAGE_GAP; this._renderCaptain(); } return; }
    if (v === 'quests') { if (this._dQuest) { this._dQuest = false; this._heavyT = UI_VILLAGE_GAP; this._renderQuests(); } return; }
    if (v === 'craft' && this._dCraft) { this._dCraft = false; this._heavyT = 0.12; this._renderCraft(); }
    else if (v === 'engrams' && this._dEng) { this._dEng = false; this._heavyT = 0.12; this._renderEngrams(); }
    else if (v === 'character' && this._dChar) { this._dChar = false; this._heavyT = 0.12; this._renderCharacter(); }
    else if (v === 'companions' && this._dComp) { this._dComp = false; this._heavyT = 0.12; this._renderCompanions(); }
  }

  // 5 Hz while a modal is open: live bars and validity checks.
  _liveModal() {
    const v = this._view;
    if (v === 'tame') {
      const c = this.creature;
      if (!c || c.alive === false || c.state === 'dead') { this.closeMenus(); return; }
      if (!c.tamed && c.state !== 'unconscious') {
        const name = c.def ? c.def.name : 'Das Tier';
        this.closeMenus();
        this.notify(name + ' ist aufgewacht!', 'warn');
        return;
      }
      this._liveTame();
    } else if (v === 'chest') {
      const pc = this.chest, b = G.building;
      if (!pc || !pc.inv || pc._dead || (b && Array.isArray(b.pieces) && b.pieces.indexOf(pc) < 0)) { this.closeMenus(); return; }
    } else if (v === 'craft') {
      // stations may come into / go out of reach (riding companions, demolished pieces …)
      const cr = G.craft, near = this._near;
      if (cr) {
        for (let i = 1; i < UI_STATIONS.length; i++) {
          const s = UI_STATIONS[i];
          if (cr.stationNear(s) !== near[s]) { this._dCraft = true; break; }
        }
      }
    } else if (v === 'companions') {
      this._liveCompanions();
    } else if (v === 'tavern') {
      this._liveTavern();
    }
    if (this._releaseArm > 0) {
      this._releaseArm -= 0.2;
      if (this._releaseArm <= 0) this._dTame = true;
    }
  }

  // ── footer ticker: notifications that arrive while a panel covers the HUD feed ───────────────
  _footNote(text, kind) {
    const f = this._foot;
    if (f.length >= 3) f.shift();
    f.push({ text, kind, t: 3.6 });
    this._footDirty = true;
    if (this.pauseOpen && kind !== 'warn') this._pauseStatus(text, false);
  }

  _updFoot(dt) {
    const f = this._foot;
    let changed = false;
    for (let i = f.length - 1; i >= 0; i--) {
      f[i].t -= dt;
      if (f[i].t <= 0) { f.splice(i, 1); changed = true; }
    }
    if (changed) this._footDirty = this.modal !== null;
  }

  _renderFoot() {
    const d = this._d, f = this._foot;
    if (this.modal === null) return;
    if (!f.length) { d.foot.innerHTML = UI_FOOT[this._view] || ''; return; }
    let h = '';
    for (let i = 0; i < f.length; i++) h += '<span class="foot-note k-' + f[i].kind + '"><span>' + UI_esc(f[i].text) + '</span></span>';
    d.foot.innerHTML = h;
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // inventory tab
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  _renderWeight() {
    const d = this._d, p = G.player;
    const w = G.inv.weight(), cap = p && p.attr ? UI_num(p.attr.carry, 120) : 120;
    d.weightB.textContent = UI_dec(w);
    d.weightEm.textContent = ' / ' + Math.round(cap) + ' kg';
    d.weightBar.style.transform = 'scaleX(' + UI_frac(w, cap).toFixed(3) + ')';
    d.weight.classList.toggle('over', w > cap);
  }

  // The purse row of the shared player pane (inventory tab, chest, companion view).
  _renderWallet() {
    const s = UI_silver();
    if (s === this._walletShown) return;
    this._walletShown = s;
    this._d.walletRow.innerHTML = UI_walletHTML(s, false);
  }

  _renderEquip() {
    const d = this._d, p = G.player;
    if (!p) return;
    let armor = 0, warm = false, block = 0;
    for (const slot in d.equip) {
      const e = d.equip[slot], id = p.equip ? (p.equip[slot] || null) : null;
      if (id !== e.id) {
        e.id = id;
        e.icon.innerHTML = UI_icon(id || UI_SLOT_GHOST[slot]);
        e.el.classList.toggle('filled', !!id);
        if (id) e.el.dataset.tip = 'item:' + id; else e.el.dataset.tip = 'text:' + UI_SLOT_LABEL[slot] + '|Leer. Klicke im Inventar auf ein passendes Rüstungsteil, um es anzulegen.';
      }
      const it = id ? ITEMS[id] : null;
      if (it) {
        if (it.armor > 0) armor += it.armor;
        if (it.warm) warm = true;
        if (it.block > 0) block = it.block;
      }
    }
    if (armor > 0.75) armor = 0.75;
    const a = p.attr, kv = (icon, label, val, tip) => '<div class="kv" data-tip="text:' + label + '|' + tip + '"><span class="ico">' + UI_icon(icon) + '</span><span>' + label + '</span><b>' + val + '</b></div>';
    d.invStats.innerHTML =
      kv('armor', 'Rüstung', Math.round(armor * 100) + ' %', 'Verringert erlittenen Schaden. Körper- und Kopfschutz addieren sich (höchstens 75 %).') +
      kv('round_shield', 'Schildblock', block > 0 ? Math.round(block * 100) + ' %' : '—', 'Rechte Maustaste halten: blockt Angriffe von vorn. Kostet Ausdauer.') +
      kv('cold', 'Kälteschutz', warm ? 'Ja' : 'Nein', 'Fellrüstung hält in der Tundra und in kalten Nächten warm. Ein Feuer in der Nähe wärmt ebenfalls.') +
      kv('hp', 'Leben', Math.ceil(UI_num(p.hp)) + ' / ' + Math.round(a.maxHp), 'Sinkt es auf null, fällst du. Gebratenes Fleisch heilt; satt und getränkt regenerierst du langsam.') +
      kv('melee', 'Nahkampf', Math.round(UI_num(a.melee, 1) * 100) + ' %', 'Schadensbonus für alle Waffen und Werkzeuge.') +
      kv('carry', 'Traglast', Math.round(UI_num(a.carry, 120)) + ' kg', 'So viel kannst du tragen, bevor du langsamer wirst.');
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // crafting (tab + station view)
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  _renderCraft() {
    const d = this._d, cr = G.craft;
    if (!cr) return;
    const station = this.modal === 'station';
    const groups = station ? [this.station] : UI_STATIONS;
    const lists = [];
    let sel = this._recipe, selSeen = false, firstCan = null, firstOpen = null, first = null;
    for (let g = 0; g < groups.length; g++) {
      const ids = cr.recipesFor(groups[g]);
      lists.push(ids);
      const near = cr.stationNear(groups[g]);
      this._near[groups[g] || 'hand'] = near;
      for (let i = 0; i < ids.length; i++) {
        const id = ids[i];
        if (id === sel) selSeen = true;
        if (!first) first = id;
        if (cr.isRecipeUnlocked(id)) {
          if (!firstOpen) firstOpen = id;
          if (!firstCan && cr.isCraftable(id, 1)) firstCan = id;
        }
      }
    }
    if (!selSeen) sel = this._recipe = firstCan || firstOpen || first;
    let h = '';
    for (let g = 0; g < groups.length; g++) {
      const st = groups[g], ids = lists[g];
      if (!ids.length) continue;
      const near = this._near[st || 'hand'];
      h += '<div class="grp-head"><span class="grp-ico">' + UI_icon(st || 'melee') + '</span><h3>' + (st ? cr.stationName(st) : 'Von Hand') + '</h3><span class="line"></span>' +
        (st ? '<span class="state' + (near ? '' : ' off') + '">' + (near ? 'In Reichweite' : 'Nicht in Reichweite') + '</span>' : '<span class="state">Überall</span>') + '</div><div class="rgrid">';
      for (let i = 0; i < ids.length; i++) {
        const id = ids[i], r = RECIPES[id], it = ITEMS[r.out];
        if (!it) continue;
        const open = cr.isRecipeUnlocked(id), can = open && cr.isCraftable(id, 1);
        let inner;
        if (open) inner = '<div class="r-costs">' + UI_costChips(r.cost) + '</div>';
        else {
          const e = ENGRAMS[r.engram];
          inner = '<div class="r-costs"><span class="cost miss"><em>Engramm: ' + UI_esc(e ? e.name : '?') + (e ? ' · Stufe ' + e.level : '') + '</em></span></div>';
        }
        h += '<div class="rcard' + (can ? ' can' : '') + (open ? '' : ' locked') + (id === sel ? ' sel' : '') + '" data-recipe="' + id + '" data-tip="recipe:' + id + '">' +
          '<span class="r-ico">' + UI_icon(r.out) + '</span><div class="r-main"><div class="r-name">' + UI_esc(it.name) + (r.count > 1 ? '<small>×' + r.count + '</small>' : '') + '</div>' + inner + '</div>' +
          '<span class="r-flag">' + (open ? (can ? UI_SVG_CHECK : '') : UI_icon('lock')) + '</span></div>';
      }
      h += '</div>';
    }
    if (!h) h = '<div class="empty"><h3>Keine Rezepte</h3>Erlerne Engramme, um hier etwas herstellen zu können.</div>';
    const top = d.craftList.scrollTop;
    d.craftList.innerHTML = h;
    d.craftList.scrollTop = top;
    this._renderCraftDetail();
  }

  _renderCraftDetail() {
    const d = this._d, cr = G.craft, id = this._recipe;
    const r = id ? RECIPES[id] : null, it = r ? ITEMS[r.out] : null;
    if (!r || !it) { d.craftDetail.innerHTML = '<div class="empty">Wähle links ein Rezept.</div>'; return; }
    const open = cr.isRecipeUnlocked(id);
    const res = cr.canCraft(id, 1);
    const max = res.ok ? cr.maxCraftable(id) : 0;
    let h = '<div class="cd-head"><div class="cd-icon">' + UI_icon(r.out) + '</div><div><div class="cd-name">' + UI_esc(it.name) + '</div><div class="cd-type">' +
      UI_typeLabel(it) + (r.count > 1 ? ' · ergibt ' + r.count : '') + '</div></div></div>';
    h += '<div class="cd-desc">' + UI_esc(it.desc || '') + '</div>';
    const rows = UI_itemRows(it);
    if (rows.length) {
      h += '<div class="cd-stats">';
      for (let i = 0; i < rows.length; i++) h += '<span class="chip">' + rows[i][0] + ' <b>' + rows[i][1] + '</b></span>';
      h += '<span class="chip">Gewicht <b>' + UI_dec(it.weight, 2) + ' kg</b></span></div>';
    }
    h += '<div class="cd-sec">Benötigt</div><div class="cd-costs">';
    for (const cid in r.cost) {
      const need = r.cost[cid], have = G.inv.count(cid);
      h += '<div class="cd-cost' + (have < need ? ' miss' : '') + '" data-tip="item:' + cid + '"><span class="ico">' + UI_icon(cid) + '</span><span>' + UI_esc(itemName(cid)) +
        '</span><b>' + have + '</b><em>/ ' + need + '</em></div>';
    }
    h += '</div>';
    if (r.station) {
      const near = cr.stationNear(r.station);
      h += '<div class="cd-req' + (near ? '' : ' off') + '"><span class="dot"></span>' + cr.stationName(r.station) + (near ? ' in Reichweite' : ' in der Nähe benötigt') + '</div>';
    }
    h += '<div class="cd-grow"></div>';
    if (!open) {
      const e = ENGRAMS[r.engram];
      h += '<div class="cd-reason">Engramm „' + UI_esc(e ? e.name : '?') + '“ noch nicht erlernt' + (e ? ' (ab Stufe ' + e.level + ', ' + e.cost + ' Punkte)' : '') + '</div>';
      h += '<div class="cd-actions">' + (this.modal === 'menu' ? '<button class="vk-btn" type="button" data-act="goto-engrams">Zu den Engrammen</button>' : '') + '</div>';
    } else {
      h += '<div class="cd-reason' + (res.ok ? ' ok' : '') + '">' + (res.ok ? 'Herstellbar: ' + max + '×' + (typeof cr.recipeXP === 'function' ? ' · +' + cr.recipeXP(id) + ' EP' : '') : UI_esc(res.reason)) + '</div>';
      h += '<div class="cd-actions"><button class="vk-btn primary" type="button" data-act="craft" data-n="1"' + (res.ok ? '' : ' disabled') + '>Herstellen</button>' +
        '<button class="vk-btn" type="button" data-act="craft" data-n="5"' + (max >= 5 ? '' : ' disabled') + '>×5</button>' +
        '<button class="vk-btn" type="button" data-act="craft" data-n="' + Math.max(1, max) + '"' + (max >= 2 ? '' : ' disabled') + '>Max' + (max >= 2 ? ' ' + max : '') + '</button></div>';
    }
    d.craftDetail.innerHTML = h;
  }

  _selectRecipe(id, card) {
    if (!RECIPES[id]) return;
    if (id !== this._recipe) {
      const prev = this._d.craftList.querySelector('.rcard.sel');
      if (prev) prev.classList.remove('sel');
      this._recipe = id;
      if (card) card.classList.add('sel');
      this._sfx('ui', 0.4);
    }
    this._renderCraftDetail();
  }

  _craft(n) {
    const cr = G.craft, id = this._recipe;
    if (!cr || !id) return;
    n = Math.max(1, Math.floor(UI_num(n, 1)));
    if (!cr.craft(id, n)) {
      const res = cr.canCraft(id, n);
      this._footNote(res.reason || cr.lastReason || 'Nicht möglich', 'warn');
    }
    this._dCraft = true;
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // engrams
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  _renderEngrams() {
    const d = this._d, cr = G.craft;
    if (!cr) return;
    const cur = cr.currentEra();
    let h = '<div class="eng-top"><div class="eng-points" data-tip="text:Engrammpunkte|Mit jeder neuen Stufe erhältst du Engrammpunkte. Gib sie aus, um Rezepte und Bauteile dauerhaft zu erlernen.">' +
      '<span class="ico">' + UI_icon('engram') + '</span><span>Engrammpunkte</span><b>' + (cr.engramPoints | 0) + '</b></div>' +
      '<div class="eng-hint">Stufe ' + cr.level + ' · Leuchtende Engramme kannst du jetzt erlernen. Ausgegraute verlangen eine höhere Stufe, ein Vorwissen oder mehr Punkte.</div></div><div class="eng-cols">';
    for (let e = 0; e < ERAS.length; e++) {
      const era = ERAS[e], ids = cr.engramsForEra(era.id);
      let known = 0, cards = '';
      for (let i = 0; i < ids.length; i++) {
        const id = ids[i], en = ENGRAMS[id], res = cr.canUnlock(id);
        const state = res.code === 'unlocked' ? 'unlocked' : (res.ok ? 'available' : 'locked');
        if (state === 'unlocked') known++;
        let meta;
        if (state === 'unlocked') meta = 'Erlernt';
        else {
          const lv = '<span class="' + (res.code === 'level' ? 'bad' : '') + '">Stufe ' + en.level + '</span>';
          const pt = '<span class="e-cost ' + (res.code === 'points' ? 'bad' : '') + '">' + en.cost + (en.cost === 1 ? ' Punkt' : ' Punkte') + '</span>';
          meta = lv + ' · ' + pt + (res.code === 'requires' ? ' · <span class="bad">Vorwissen fehlt</span>' : '');
        }
        cards += '<div class="ecard ' + state + '" data-engram="' + id + '" data-tip="engram:' + id + '"><span class="e-ico">' + UI_icon(id) + '</span><span class="e-main"><span class="e-name">' +
          UI_esc(en.name) + '</span><span class="e-meta">' + meta + '</span></span><span class="e-state">' +
          (state === 'unlocked' ? UI_SVG_CHECK : (state === 'available' ? UI_SVG_STAR : UI_icon('lock'))) + '</span></div>';
      }
      h += '<div class="era' + (era.id === cur ? ' cur' : '') + '"><div class="era-head"><span class="ico">' + UI_icon(era.key || ('era' + era.id)) + '</span><div><h3>' + UI_esc(era.name) +
        '</h3><p>' + UI_esc(era.desc || '') + '</p></div><span class="cnt">' + known + ' / ' + ids.length + '</span></div><div class="era-list">' + cards + '</div></div>';
    }
    h += '</div>';
    const v = d.views.engrams;
    const lists = v.querySelectorAll('.era-list'), tops = [];
    for (let i = 0; i < lists.length; i++) tops.push(lists[i].scrollTop);
    v.innerHTML = h;
    const nl = v.querySelectorAll('.era-list');
    for (let i = 0; i < nl.length && i < tops.length; i++) nl[i].scrollTop = tops[i];
  }

  _clickEngram(id) {
    const cr = G.craft;
    if (!cr || !ENGRAMS[id]) return;
    const res = cr.canUnlock(id);
    if (res.code === 'unlocked') return;
    if (!cr.unlockEngram(id)) this._footNote(res.reason || cr.lastReason || 'Nicht möglich', 'warn');
    this._dEng = true; this._dTabs = true; this._dCraft = true;
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // character & skills
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  _renderCharacter() {
    const d = this._d, cr = G.craft, p = G.player;
    if (!cr || !p) return;
    const need = cr.xpForLevel(cr.level), xp = Math.floor(UI_num(cr.xp));
    const maxed = cr.maxLevel && cr.level >= cr.maxLevel;
    const pts = cr.statPoints | 0;
    let h = '<div class="ch-col"><div class="ch-top"><div class="lvl-gem"><b>' + cr.level + '</b></div><div class="ch-xp"><h3>Stufe ' + cr.level + '</h3>' +
      UI_barHTML('bar-xp', maxed ? 1 : UI_frac(xp, need), maxed ? 'Höchststufe' : xp + ' / ' + Math.round(need) + ' EP') +
      '<p>' + (maxed ? 'Du hast die höchste Stufe erreicht.' : 'Noch ' + Math.max(0, Math.round(need - xp)) + ' EP bis Stufe ' + (cr.level + 1) + ' · Erfahrung bringen Ernten, Handwerk, Jagd und Zähmen.') + '</p></div></div>' +
      '<div class="ch-points' + (pts > 0 ? ' has' : '') + '"><span>Freie Attributspunkte</span><b>' + pts + '</b></div>';
    const stats = ['hp', 'stamina', 'melee', 'carry'];
    for (let i = 0; i < stats.length; i++) {
      const s = cr.statInfo(stats[i]);
      if (!s) continue;
      h += '<div class="srow" data-tip="stat:' + s.id + '"><span class="ico">' + UI_icon(s.icon) + '</span><div class="s-main"><div class="s-name">' + s.name +
        '</div><div class="s-desc">' + UI_esc(s.desc) + '</div></div><span class="s-val">' + s.text + '</span><span class="s-inc">' + s.perPoint +
        '</span><button class="plus" type="button" data-act="stat" data-stat="' + s.id + '"' + (pts > 0 ? '' : ' disabled') + ' aria-label="' + s.name + ' erhöhen"></button></div>';
    }
    h += '</div><div class="ch-col"><div class="ch-sec">Fertigkeiten</div>';
    for (const id in SKILLS) {
      const sk = SKILLS[id], lvl = cr.skillLevel(id);
      h += '<div class="skrow" data-tip="skill:' + id + '"><span class="ico">' + UI_icon(id) + '</span><div class="k-main"><div class="k-top"><span class="k-name">' + sk.name +
        '</span><span class="k-bonus">' + cr.skillBonusText(id) + '</span><span class="k-lvl">Stufe ' + lvl + '</span></div>' +
        UI_barHTML('bar-th', cr.skillProgress(id)) + '<div class="k-desc">' + UI_esc(sk.desc) + '</div></div></div>';
    }
    h += '</div>';
    d.views.character.innerHTML = h;
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // companions tab
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  _renderCompanions() {
    const d = this._d, cs = G.creatures, p = G.player;
    const list = cs ? cs.tamedList() : null;
    this._compRefs.length = 0;
    if (!list || !list.length) {
      d.views.companions.innerHTML = '<div class="empty"><div class="ico">' + UI_icon('beastmaster') + '</div><h3>Noch keine Gefährten</h3>' +
        'Betäube ein Tier mit der Betäubungskeule oder Betäubungspfeilen. Lege ihm Futter ins Inventar, solange es schläft – ' +
        'Pflanzenfresser lieben Beeren und Äpfel, Raubtiere rohes Fleisch. Narkosebeeren halten es bewusstlos.</div>';
      return;
    }
    let h = '<div class="comp-list">';
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if (!c || !c.def) continue;
      const dist = p ? Math.hypot(c.pos.x - p.pos.x, c.pos.z - p.pos.z) : 0;
      let sub = c.def.name + ' · Stufe ' + (c.level | 0);
      if (c.def.rideable) sub += c.saddled ? ' · gesattelt' : ' · ohne Sattel';
      if (c.rider) sub += ' · geritten';
      let modes = '<div class="modes">';
      for (let m = 0; m < UI_MODES.length; m++) {
        const md = UI_MODES[m];
        modes += '<button class="mode' + (c.mode === md ? ' on' : '') + '" type="button" data-act="mode" data-mode="' + md + '" data-cid="' + c.id + '" data-tip="text:' + UI_MODE_LABEL[md] + '|' +
          (md === 'follow' ? 'Bleibt in deiner Nähe und verteidigt dich.' : md === 'stay' ? 'Wartet an Ort und Stelle.' : 'Greift Raubtiere und wehrhaftes Wild in der Umgebung von sich aus an.') + '">' + UI_icon(md) + '</button>';
      }
      modes += '</div>';
      h += '<div class="ccard" data-cid="' + c.id + '"><span class="c-ico">' + UI_icon(c.species) + '</span><div class="c-main"><div class="c-name">' + UI_esc(c.name || c.def.name) +
        '</div><div class="c-sub">' + UI_esc(sub) + '</div>' + '<div class="bar bar-hp"><i class="bar-fill" style="transform:scaleX(' + UI_frac(c.hp, c.maxHp).toFixed(3) + ')"></i><b class="bar-txt">' +
        Math.ceil(UI_num(c.hp)) + ' / ' + Math.round(UI_num(c.maxHp, 1)) + '</b></div></div><div class="c-side">' + modes +
        '<button class="vk-btn sm" type="button" data-act="open-tame" data-cid="' + c.id + '"' + (dist <= 14 ? '' : ' disabled') + '>' + (dist <= 14 ? 'Öffnen' : Math.round(dist) + ' m entfernt') + '</button></div></div>';
    }
    h += '</div>';
    d.views.companions.innerHTML = h;
    const cards = d.views.companions.querySelectorAll('.ccard');
    for (let i = 0; i < cards.length; i++) {
      const c = this._creatureById(cards[i].dataset.cid);
      if (c) this._compRefs.push({ c, fill: cards[i].querySelector('.bar-fill'), txt: cards[i].querySelector('.bar-txt'), btn: cards[i].querySelector('[data-act="open-tame"]'), hp: -1, near: null, dist: -1 });
    }
  }

  _liveCompanions() {
    const refs = this._compRefs, p = G.player;
    for (let i = 0; i < refs.length; i++) {
      const r = refs[i], c = r.c;
      if (c.alive === false || !c.tamed) { this._dComp = true; continue; }
      const hp = Math.ceil(UI_num(c.hp));
      if (hp !== r.hp) {
        r.hp = hp;
        r.fill.style.transform = 'scaleX(' + UI_frac(c.hp, c.maxHp).toFixed(3) + ')';
        r.txt.textContent = hp + ' / ' + Math.round(UI_num(c.maxHp, 1));
      }
      const dist = p ? Math.round(Math.hypot(c.pos.x - p.pos.x, c.pos.z - p.pos.z)) : 0, near = dist <= 14;
      if (near !== r.near || (!near && dist !== r.dist)) {
        r.near = near; r.dist = dist;
        r.btn.disabled = !near;
        r.btn.textContent = near ? 'Öffnen' : dist + ' m entfernt';
      }
    }
  }

  _creatureById(id) {
    const cs = G.creatures;
    if (!cs) return null;
    const list = cs.tamedList();
    for (let i = 0; i < list.length; i++) if (String(list[i].id) === String(id)) return list[i];
    return null;
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // chest view
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  _renderChest() {
    const inv = this.chest.inv;
    this._chestGrid.setShown(Math.min(16, inv.size));
    this._chestGrid.render(inv);
    let used = 0;
    for (let i = 0; i < inv.size; i++) if (inv.slots[i]) used++;
    this._d.chestCount.innerHTML = '<b>' + used + '</b><em> / ' + inv.size + ' Plätze</em>';
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // companion / taming view
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  _renderTame() {
    const d = this._d, c = this.creature;
    if (!c || !c.def) return;
    const def = c.def, wild = !c.tamed;
    const arm = this._releaseArm > 0;
    const sig = c.id + '|' + c.tamed + '|' + c.saddled + '|' + c.mode + '|' + c.name + '|' + c.level + '|' + arm + '|' + c.inv.size;
    // never rebuild the header while the player is typing a new name
    const ae = document.activeElement;
    if (sig === this._tameSig) return;
    if (ae && ae.classList && ae.classList.contains('t-input') && d.tameTop.contains(ae)) { this._dTame = true; return; }
    this._tameSig = sig;
    this._dHead = true;

    const food = TAME_FOOD[def.diet] || {};
    let h = '<div class="t-head"><span class="t-ico">' + UI_icon(c.species) + '</span><div class="t-id">' +
      (wild ? '<div class="t-name">' + UI_esc(def.name) + '</div>'
        : '<input class="t-input" type="text" maxlength="22" spellcheck="false" autocomplete="off" value="' + UI_esc(c.name || def.name) + '" aria-label="Name" data-tip="text:Name ändern|Tippe einen neuen Namen und bestätige mit Enter.">') +
      '<div class="t-sub">' + UI_esc(def.name) + ' · Stufe ' + (c.level | 0) + ' · ' + (UI_DIET_LABEL[def.diet] || '') + '</div></div>' +
      '<span class="t-state' + (wild ? '' : ' tamed') + '">' + (wild ? 'Bewusstlos' : 'Gezähmt') + '</span></div><div class="t-bars">';
    const bar = (key, cls, label) => '<label>' + label + '</label><div class="bar ' + cls + '" data-b="' + key + '"><i class="bar-lag"></i><i class="bar-fill"></i><b class="bar-txt"></b></div>';
    h += bar('hp', 'bar-hp', 'Leben');
    if (!wild) h += bar('st', 'bar-st', 'Ausdauer');
    if (wild) { h += bar('to', 'bar-to', 'Betäubung'); h += bar('ta', 'bar-ta', 'Zähmung'); }
    h += '</div><div class="t-hint">';
    h += '<span>' + (wild ? 'Frisst:' : 'Frisst bei Verletzung:') + '</span>';
    for (const fid in food) {
      h += '<span class="food" data-tip="item:' + fid + '"><span class="ico">' + UI_icon(fid) + '</span>' + UI_esc(itemName(fid)) + (wild ? ' <b>+' + food[fid] + '</b>' : '') + '</span>';
    }
    if (wild) {
      h += '<span class="food narco" data-tip="item:narco_berries"><span class="ico">' + UI_icon('narco_berries') + '</span>hält bewusstlos</span>' +
        '<span data-ref="eff"></span>';
    } else if (def.carry > 0) {
      h += '<span>· trägt Vorräte für dich</span>';
    }
    h += '</div>';
    d.tameTop.innerHTML = h;
    d.tameLabel.textContent = wild ? 'Futter & Narkosebeeren' : 'Gepäck';

    // controls
    let ctl = '<div class="t-ctl">';
    if (wild) {
      ctl += '<span class="t-sub">Lege Futter in sein Inventar. Sinkt die Betäubung auf null, wacht es auf – und der Fortschritt ist verloren.</span>' +
        '<span class="grow"></span><button class="vk-btn sm primary" type="button" data-act="feed">Futter einlegen</button>';
    } else {
      if (def.rideable && def.saddle) {
        ctl += '<div class="t-saddle"><div class="slot' + (c.saddled ? ' filled' : '') + '" data-inv="s" data-idx="0" data-tip="' + (c.saddled ? 'item:' + def.saddle : 'text:Sattelplatz|Benötigt: ' + UI_esc(itemName(def.saddle)) + '. Mit Sattel kannst du aufsitzen.') +
          '"><span class="slot-icon">' + UI_icon(def.saddle) + '</span></div><button class="vk-btn sm" type="button" data-act="saddle">' + (c.saddled ? 'Sattel abnehmen' : 'Sattel anlegen') + '</button></div>';
      }
      ctl += '<div class="modes wide">';
      for (let m = 0; m < UI_MODES.length; m++) {
        const md = UI_MODES[m];
        ctl += '<button class="mode' + (c.mode === md ? ' on' : '') + '" type="button" data-act="mode" data-mode="' + md + '"><span class="ico">' + UI_icon(md) + '</span>' + UI_MODE_LABEL[md] + '</button>';
      }
      ctl += '</div><span class="grow"></span><button class="vk-btn sm danger" type="button" data-act="release">' + (arm ? 'Wirklich freilassen?' : 'Freilassen') + '</button>';
    }
    ctl += '</div>';
    d.tameCtl.innerHTML = ctl;

    // slot grid: 12 → 6 columns, 24 → 8 columns
    const n = Math.min(24, c.inv.size);
    d.tameGridEl.style.setProperty('--cols', n > 12 ? '8' : '6');
    this._tameGrid.setShown(n);
    this._tameGrid.render(c.inv);

    const q = (k) => { const el = d.tameTop.querySelector('[data-b="' + k + '"]'); return el ? new UI_Bar(el, k === 'ta') : null; };
    this._tameBars = { hp: q('hp'), st: q('st'), to: q('to'), ta: q('ta') };
    this._tameRefs = { eff: d.tameTop.querySelector('[data-ref="eff"]'), effV: -1 };
    this._liveTame();
  }

  _liveTame() {
    const c = this.creature, b = this._tameBars;
    if (!c || !b) return;
    if ((c.tamed ? 1 : 0) !== (b.to ? 0 : 1)) { this._dTame = true; return; }   // tamed while the view is open → new layout
    b.hp.set(c.hp, c.maxHp, 0.25);
    if (b.st) b.st.set(c.stamina, c.maxStamina, 0);
    if (b.to) b.to.set(c.torpor, c.def.torporMax, 0.2);
    if (b.ta) b.ta.set(UI_num(c.tameProgress), 1, 0);
    const r = this._tameRefs;
    if (r && r.eff) {
      const eff = Math.round(clamp(UI_num(c.tameEff, 1), 0, 1) * 100);
      if (eff !== r.effV) { r.effV = eff; r.eff.textContent = '· Wirksamkeit ' + eff + ' %'; }
    }
  }

  _tameAct(act, el) {
    const c = this.creature, cs = G.creatures;
    if (!c || !cs) return;
    if (act === 'saddle') {
      if (c.saddled) cs.unequipSaddle(c); else cs.equipSaddle(c);
      this._dTame = true; this._dSlots = true;
    } else if (act === 'release') {
      if (this._releaseArm > 0) {
        this._releaseArm = 0;
        cs.release(c);
        this.closeMenus();
      } else {
        this._releaseArm = 3;
        this._dTame = true;
        this._sfx('ui', 0.6);
      }
    } else if (act === 'feed') {
      let moved = 0;
      const slots = G.inv.slots;
      for (let i = 0; i < slots.length; i++) {
        const s = slots[i];
        if (s && this._allowInto('o', s.id) && s.id !== 'narco_berries') moved += G.inv.transferTo(c.inv, i);
      }
      if (moved > 0) this._sfx('pickup', 0.7);
      else { this._sfx('error', 0.6); this._footNote('Du hast kein passendes Futter dabei.', 'warn'); }
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // v2 village menus: trader, tavern, sea captain, quest stone (CONTRACT §19.10)
  // Every access to the economy API of G.craft is guarded: a missing part shows a placeholder, nothing throws.
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // Name / title / greeting of an NPC: the world's NPC entry (the name the [E] prompt showed), then the trader table, then fallbacks.
  _npcInfo(id) {
    const base = UI_NPC[id] || UI_NPC.smith, cr = G.craft, w = G.world;
    const t = id === 'captain' ? (cr && cr.captain ? cr.captain : null) : (cr && cr.traders && id ? cr.traders[id] : null);
    const npcs = w && w.village && Array.isArray(w.village.npcs) ? w.village.npcs : null;
    let name = '', title = '';
    if (npcs) {
      for (let i = 0; i < npcs.length; i++) {
        if (npcs[i] && npcs[i].id === id) { name = npcs[i].name || ''; title = npcs[i].title || ''; break; }
      }
    }
    return {
      icon: 'npc_' + (UI_NPC[id] ? id : 'smith'),
      name: String(name || (t && t.name) || base[0]),
      title: String((t && t.title) || title || base[1]),
      say: String((t && t.greeting) || base[2])
    };
  }

  _villageName() {
    const w = G.world;
    return w && w.village && w.village.name ? String(w.village.name) : 'Kattegat-Außenposten';
  }

  _npcBarHTML(info) {
    return '<span class="npc-portrait">' + UI_icon(info.icon) + '</span><div class="npc-id"><div class="npc-name">' + UI_esc(info.name) +
      '</div><div class="npc-title">' + UI_esc(info.title) + '</div></div>';
  }

  // One offer card (trader view and tavern menu). The button is disabled with the reason of G.craft.canBuy().
  _offerHTML(tid, o, silver, maxChips) {
    const cr = G.craft;
    let first = null, n = 0, kinds = 0;
    if (o.give) for (const gid in o.give) { if (!first) { first = gid; n = o.give[gid]; } kinds++; }
    const it = first ? ITEMS[first] : null;
    const price = Math.max(0, Math.round(UI_num(o.price)));
    let res = cr && typeof cr.canBuy === 'function' ? cr.canBuy(tid, o.id) : null;
    if (!res) res = silver >= price ? UI_RES_OK : UI_RES_POOR;
    const ok = !!res.ok, oid = UI_esc(o.id), desc = o.desc || (it ? it.desc : '');
    const name = String(o.name || (it ? it.name : o.id));
    let h = '<div class="offer' + (ok ? ' can' : '') + '" data-offer="' + oid + '"><span class="o-ico"' + (it ? ' data-tip="item:' + UI_esc(first) + '"' : '') + '>' +
      UI_icon(o.icon || first || 'pouch') + '</span><div class="o-main"><div class="o-name">' + UI_esc(name) +
      (kinds === 1 && n > 1 && name.indexOf('×' + n) < 0 ? '<small>×' + n + '</small>' : '') + '</div>';
    if (desc) h += '<div class="o-desc">' + UI_esc(desc) + '</div>';
    if (it && kinds === 1 && n === 1 && maxChips > 0) {            // stats of a single piece of gear / food; bundles speak for themselves
      const rows = UI_itemRows(it);
      if (rows.length) {
        h += '<div class="o-chips">';
        for (let i = 0, c = 0; i < rows.length && c < maxChips; i++, c++) {
          const dur = i + 1 < rows.length && rows[i + 1][0] === 'Wirkdauer' ? ' · ' + rows[i + 1][1] : '';     // buff + its duration in one chip
          h += '<span class="chip' + (rows[i][2] === 'frost' ? ' frost' : '') + '">' + rows[i][0] + ' <b>' + rows[i][1] + '</b>' + dur + '</span>';
          if (dur) i++;
        }
        h += '</div>';
      }
    }
    if (o.needs) h += '<div class="o-needs"><span class="lbl">Material</span>' + UI_costChips(o.needs) + '</div>';
    if (!ok) h += '<div class="o-reason">' + UI_esc(res.reason || 'Nicht möglich') + '</div>';
    return h + '<div class="o-foot">' + UI_moneyHTML(price, silver < price ? 'miss' : '') + '<button class="vk-btn sm' + (ok ? ' primary' : '') +
      '" type="button" data-act="buy" data-trader="' + UI_esc(tid) + '" data-offer="' + oid + '"' + (ok ? '' : ' disabled') + '>Kaufen</button></div></div></div>';
  }

  // ── trader: NPC bar + purse, "Verkaufen" (what the trader buys) and "Kaufen" (offers) ──────────────────────────
  _renderTrader() {
    const d = this._d, view = d.views.trader, tid = this.trader, cr = G.craft;
    const t = cr && cr.traders && tid ? cr.traders[tid] : null;
    const info = this._npcInfo(tid), silver = UI_silver();
    const sl = view.querySelector('.sell-list'), ol = view.querySelector('.offer-list');
    const st = sl ? sl.scrollTop : 0, ot = ol ? ol.scrollTop : 0;
    let h = '<div class="npc-bar">' + this._npcBarHTML(info) + '<div class="npc-say">' + UI_quote(info.say) + '</div>' + UI_walletHTML(silver) + '</div>';
    if (!t) {
      view.innerHTML = h + '<div class="empty"><div class="ico">' + UI_icon(info.icon) + '</div><h3>Heute kein Handel</h3>' + UI_esc(info.name) +
        ' hat die Waren noch nicht ausgelegt. Komm später wieder.</div>';
      return;
    }
    // what the trader buys: owned goods first, the rest greyed out (so you know what to bring next time)
    const buys = t.buys || null;
    let own = '', none = '', worth = 0;
    if (buys) {
      for (const id in buys) {
        const it = ITEMS[id], price = Math.round(UI_num(buys[id]));
        if (!it || !(price > 0)) continue;
        const have = G.inv.count(id), eid = UI_esc(id), dis = have > 0 ? '' : ' disabled';
        const row = '<div class="sell-row' + (have > 0 ? '' : ' none') + '" data-item="' + eid + '"><span class="ico" data-tip="item:' + eid + '">' + UI_icon(id) +
          '</span><div class="s-main"><div class="s-name">' + UI_esc(it.name) + '</div><div class="s-have">' + (have > 0 ? 'Im Gepäck: <b>' + have + '</b>' : 'Nicht im Gepäck') +
          '</div></div><span class="s-price">' + UI_moneyHTML(price) + '<em>je Stück</em></span>' +
          '<button class="vk-btn sm" type="button" data-act="sell" data-item="' + eid + '"' + dis + '>1×</button>' +
          '<button class="vk-btn sm" type="button" data-act="sell-all" data-item="' + eid + '"' + dis +
          (have > 0 ? ' data-tip="text:Alle verkaufen|' + have + ' × ' + UI_esc(it.name) + ' für ' + UI_esc(UI_moneyText(have * price)) + '"' : '') + '>Alle</button></div>';
        if (have > 0) { own += row; worth += have * price; } else none += row;
      }
    }
    h += '<div class="trade-cols"><div class="trade-col sell"><div class="trade-head"><h3>Verkaufen</h3><span class="line"></span><span class="hint">Ankauf zu festen Preisen</span></div>';
    if (own || none) {
      h += '<div class="sell-list">' + own + none + '</div><div class="sell-sum">' +
        (worth > 0 ? '<span>Dein Gepäck bringt hier</span>' + UI_moneyHTML(worth) : '<span>Du trägst nichts bei dir, was ' + UI_esc(info.name) + ' ankauft.</span>') + '</div>';
    } else h += '<div class="empty">' + UI_esc(info.name) + ' kauft nichts an.</div>';
    h += '</div><div class="trade-col buy"><div class="trade-head"><h3>Kaufen</h3><span class="line"></span><span class="hint">Gekauftes ist ohne Engramm nutzbar</span></div>';
    const offers = Array.isArray(t.offers) ? t.offers : UI_NONE;
    let cards = '';
    for (let i = 0; i < offers.length; i++) if (offers[i] && offers[i].id) cards += this._offerHTML(tid, offers[i], silver, 3);
    h += cards ? '<div class="offer-list">' + cards + '</div>' : '<div class="empty">Die Auslage ist leer.</div>';
    view.innerHTML = h + '</div></div>';
    const sl2 = view.querySelector('.sell-list'), ol2 = view.querySelector('.offer-list');
    if (sl2 && st) sl2.scrollTop = st;
    if (ol2 && ot) ol2.scrollTop = ot;
  }

  // ── tavern: services at the hearth, the last rumour, food & drink of the innkeeper (trader id 'inn') ────────────
  _renderTavern() {
    const d = this._d, view = d.views.tavern, cr = G.craft;
    const t = cr && cr.traders ? cr.traders.inn : null, tv = cr && cr.tavern ? cr.tavern : null;
    const info = this._npcInfo('inn'), silver = UI_silver();
    const ol = view.querySelector('.offer-list'), ot = ol ? ol.scrollTop : 0;
    let h = '<div class="tav-left"><div class="npc-bar">' + this._npcBarHTML(info) + '</div><div class="npc-say">' + UI_quote(info.say) + '</div>' +
      '<div class="trade-head"><h3>Herd &amp; Lager</h3><span class="line"></span></div><div class="svc-list">';
    for (let i = 0; i < UI_TAVERN.length; i++) {
      const sv = UI_TAVERN[i], fn = sv[0] === 'tavern-rumor' ? 'buyRumor' : 'rest';
      let sheet = null;
      const list = tv && Array.isArray(tv.services) ? tv.services : UI_NONE;
      for (let k = 0; k < list.length; k++) if (list[k] && list[k].act === sv[0]) { sheet = list[k]; break; }
      const price = tv ? Math.max(-1, Math.round(UI_num(tv[sv[2]], sheet ? UI_num(sheet.price, -1) : -1))) : -1;
      const live = price >= 0 && typeof cr[fn] === 'function', can = live && silver >= price;
      h += '<div class="svc' + (can ? ' can' : '') + '"><span class="ico">' + UI_icon(sv[1]) + '</span><div class="svc-main"><div class="svc-name">' + UI_esc(sv[3]) +
        '</div><div class="svc-desc">' + UI_esc((sheet && sheet.desc) || sv[4]) + '</div></div><div class="svc-side">' +
        (price > 0 ? UI_moneyHTML(price, can ? '' : 'miss') : '<span class="svc-free">' + (live ? 'frei' : '—') + '</span>') +
        '<button class="vk-btn sm' + (can ? ' primary' : '') + '" type="button" data-act="' + sv[0] + '"' + (live ? '' : ' disabled') + '>' + sv[5] + '</button></div></div>';
    }
    // the rumour stays on the board while its trail is warm
    let cold = false;
    const cs = G.creatures, rumor = (cr && typeof cr.lastRumor === 'string' && cr.lastRumor) || this._rumor;
    if (rumor && cs && typeof cs.rumorTarget === 'function') cold = !cs.rumorTarget();
    h += '</div><div class="rumor-box"><div class="rumor-head"><span class="ico">' + UI_icon('rumor') + '</span>Zuletzt gehört</div>' +
      (rumor ? '<div class="rumor-text">' + UI_quote(rumor) + '</div>' + (cold ? '<div class="rumor-cold">Die Spur ist inzwischen erkaltet.</div>' : '')
        : '<div class="rumor-text none">Noch hat dir niemand etwas zugeflüstert. Am Herdfeuer wird viel geredet – für ein paar Münzen auch mit dir.</div>') +
      '</div></div>';
    // menu
    h += '<div class="tav-right trade-col"><div class="trade-head"><h3>Speis &amp; Trank</h3><span class="line"></span>' + UI_walletHTML(silver) + '</div><div class="tav-buffs">';
    const buffs = this._buffList();
    let chips = '';
    for (let i = 0; i < buffs.length; i++) {
      const b = buffs[i];
      if (!b || !b.id || !(b.left > 0)) continue;
      const bi = UI_BUFF_INFO[b.id];
      chips += '<span class="buff-chip" style="--sc:' + (UI_BUFF_COLOR[b.id] || '#e0c890') + '"><span class="ico">' + UI_icon(b.icon || ('buff_' + b.id)) + '</span><b>' +
        UI_esc(b.name || (bi ? bi[0] : b.id)) + '</b><em data-buff="' + UI_esc(b.id) + '">' + UI_clock(b.left) + '</em><small>' + UI_esc(b.desc || (bi ? bi[1] : '')) + '</small></span>';
    }
    h += (chips ? '<span class="lbl">Wirkt gerade</span>' + chips : '<span class="lbl none">Nichts wirkt gerade – Met und Eintopf stärken dich für eine Weile.</span>') + '</div>';
    const offers = t && Array.isArray(t.offers) ? t.offers : UI_NONE;
    let cards = '';
    for (let i = 0; i < offers.length; i++) if (offers[i] && offers[i].id) cards += this._offerHTML('inn', offers[i], silver, 5);
    h += cards ? '<div class="offer-list">' + cards + '</div>'
      : '<div class="empty"><div class="ico">' + UI_icon(info.icon) + '</div><h3>Die Küche ist kalt</h3>Heute steht nichts auf dem Brett. Komm später wieder.</div>';
    view.innerHTML = h + '</div>';
    const ol2 = view.querySelector('.offer-list');
    if (ol2 && ot) ol2.scrollTop = ot;
    // live refs: remaining buff times
    const refs = this._tavBuffRefs, els = view.querySelectorAll('[data-buff]');
    refs.length = 0;
    for (let i = 0; i < els.length; i++) refs.push({ id: els[i].dataset.buff, el: els[i], s: -1 });
  }

  _liveTavern() {
    const cr = G.craft, refs = this._tavBuffRefs;
    if (!cr || typeof cr.buffLeft !== 'function') return;
    for (let i = 0; i < refs.length; i++) {
      const r = refs[i], left = UI_num(cr.buffLeft(r.id));
      if (!(left > 0)) { this._dTavern = true; continue; }
      const sec = Math.ceil(left);
      if (sec !== r.s) { r.s = sec; r.el.textContent = UI_clock(sec); }
    }
  }

  // ── sea captain: his talk about the far lands + the sea chart with one card per voyage ─────────────────────────
  _renderCaptain() {
    const d = this._d, cr = G.craft, vs = cr && Array.isArray(cr.voyages) ? cr.voyages : UI_NONE;
    const info = this._npcInfo('captain'), silver = UI_silver();
    const talk = cr && cr.captain && Array.isArray(cr.captain.talk) && cr.captain.talk.length ? cr.captain.talk : UI_CAPTAIN_TALK;
    let h = '<div class="cap-left"><div class="npc-bar">' + this._npcBarHTML(info) + '</div><div class="cap-talk"><p class="lead">' + UI_quote(info.say) + '</p>';
    for (let i = 0; i < talk.length; i++) if (talk[i]) h += '<p>' + UI_quote(talk[i]) + '</p>';
    h += '</div>' + UI_walletHTML(silver) + '</div><div class="sea-chart"><div class="chart-head"><h3>Seekarte</h3><span>Ziele jenseits des Fjords</span></div>';
    let cards = '';
    for (let i = 0; i < vs.length; i++) {
      const v = vs[i];
      if (!v || !v.id) continue;
      const vid = UI_esc(v.id), gold = Math.max(0, Math.round(UI_num(v.priceGold)));
      const days = typeof v.days === 'number' ? (v.days === 1 ? '1 Tag' : UI_dec(v.days) + ' Tage') : UI_esc(v.days || '—');
      // danger: a 1..5 scale (`danger` as a number, or `dangerLevel` beside a word) drawn as pips, plus the word (`dangerText` / `danger`)
      const lvRaw = typeof v.danger === 'number' ? v.danger : v.dangerLevel;
      const word = typeof v.dangerText === 'string' && v.dangerText ? v.dangerText : (typeof v.danger === 'string' ? v.danger : '');
      let danger = '';
      if (typeof lvRaw === 'number') {
        const lv = clamp(Math.round(UI_num(lvRaw)), 0, 5);
        danger = '<span class="v-pips">';
        for (let k = 1; k <= 5; k++) danger += '<i' + (k <= lv ? ' class="on"' : '') + '></i>';
        danger += '</span>' + (word ? UI_esc(word) : UI_DANGER[lv]);
      } else danger = UI_esc(word || '—');
      cards += '<div class="voyage' + (silver >= gold * 100 ? ' afford' : '') + '" data-voyage="' + vid + '"><div class="v-head"><span class="v-ico">' + UI_icon(v.icon || 'voyage') +
        '</span><div class="v-name">' + UI_esc(v.name || v.id) + '</div><div class="v-sub">' + (v.status === 'prep' || !v.status ? 'Fernes Ziel · in Vorbereitung' : 'Fernes Ziel') + '</div></div>' +
        '<div class="v-desc">' + UI_esc(v.desc || '') + '</div>' + (v.lure ? '<div class="v-lure"><span>Es locken</span> ' + UI_esc(v.lure) + '</div>' : '') + '<div class="v-facts">' +
        '<span>Überfahrt</span><b><span class="coin gold"><span class="ico">' + UI_icon('gold_coin') + '</span><b>' + gold + '</b><em>' + (gold === 1 ? 'Goldmünze' : 'Goldmünzen') + '</em></span></b>' +
        '<span>Reisedauer</span><b>' + days + '</b><span>Gefahr</span><b>' + danger + '</b></div>' +
        '<div class="v-note">' + UI_esc(v.note || UI_VOYAGE_NOTE) + '</div>' +
        '<button class="vk-btn sm" type="button" data-act="voyage" data-voyage="' + vid + '">Überfahrt buchen</button></div>';
    }
    h += cards ? '<div class="voyages">' + cards + '</div>'
      : '<div class="chart-empty"><div class="ico">' + UI_icon('voyage') + '</div><h3>Die Karte ist noch leer</h3>' + UI_esc(UI_VOYAGE_NOTE) + '.</div>';
    d.views.captain.innerHTML = h + '</div>';
  }

  // ── quest stone: three rune-stone cards (hunt, gather, tame) ───────────────────────────────────────────────────
  _renderQuests() {
    const d = this._d, cr = G.craft, qs = cr && Array.isArray(cr.quests) ? cr.quests : UI_NONE;
    let h = '<div class="q-top"><div class="q-intro"><h3>Die Runen des Queststeins</h3><p>Drei Aufträge stehen stets im Stein: eine Jagd, eine Sammlung und eine Zähmung. ' +
      'Erfülle sie und kehre zurück, um deinen Lohn zu fordern.</p></div>' + UI_walletHTML(UI_silver()) + '</div>';
    let cards = '';
    for (let i = 0; i < qs.length; i++) {
      const q = qs[i];
      if (!q) continue;
      const pr = this._questProg(q), have = pr.have, need = pr.need, rdy = pr.ready;
      const uid = UI_esc(q.uid), cat = UI_QUEST_CAT[q.cat] ? q.cat : '', rw = q.reward || null;
      const xp = rw ? Math.round(UI_num(rw.xp)) : 0, sv = rw ? Math.round(UI_num(rw.silver)) : 0;
      const catIcon = cat ? 'quest_' + cat : 'quest';
      cards += '<div class="quest' + (rdy ? ' ready' : '') + '" data-quest="' + uid + '" data-cat="' + cat + '"><div class="q-ico">' + UI_icon(catIcon) +
        (q.icon && q.icon !== catIcon ? '<span class="q-target">' + UI_icon(q.icon) + '</span>' : '') + '</div>' +
        '<div class="q-cat">' + (UI_QUEST_CAT[cat] || 'Auftrag') + '</div><div class="q-title">' + UI_esc(q.title || '') + '</div><div class="q-desc">' + UI_esc(q.desc || '') + '</div>' +
        '<div class="q-prog"><div class="q-prog-lbl"><span>Fortschritt</span><b>' + have + ' / ' + need + '</b></div>' + UI_barHTML(rdy ? 'bar-st' : 'bar-xp', UI_frac(have, need)) + '</div>' +
        '<div class="q-reward"><span class="lbl">Belohnung</span>' + (xp > 0 ? '<span class="xp-chip"><span class="ico">' + UI_icon('xp') + '</span>+' + xp + ' EP</span>' : '') +
        (sv > 0 ? UI_moneyHTML(sv) : '') + (xp > 0 || sv > 0 ? '' : '<span class="q-state">Ruhm und Ehre</span>') + '</div><div class="q-action">' +
        (rdy ? '<button class="vk-btn primary" type="button" data-act="quest-claim" data-quest="' + uid + '">Belohnung abholen</button>'
          : '<span class="q-state">Noch ' + (need - have) + ' ' + (UI_QUEST_TODO[cat] || 'ausstehend') + '</span>') + '</div></div>';
    }
    h += cards ? '<div class="q-cards">' + cards + '</div><div class="q-foot">Nach der Abgabe ritzen die Runen einen neuen Auftrag derselben Art in den Stein.</div>'
      : '<div class="empty"><div class="ico">' + UI_icon('quest') + '</div><h3>Der Stein schweigt</h3>Noch sind keine Aufträge in die Runen geritzt. Kehre später zurück.</div>';
    d.views.quests.innerHTML = h;
  }

  // ── actions of the village menus ───────────────────────────────────────────────────────────────────────────────
  // Common tail of a trade action: failure → reason in the footer (unless the economy already notified), success → `okText`.
  _tradeDone(res, calls, okText, kind) {
    const ok = !!(res && res.ok);
    if (!ok) {
      if (this._noteCalls === calls) this._deny((res && res.reason) || 'Nicht möglich');
      else this._sfx('error', 0.6);
    } else if (okText && this._noteCalls === calls) this._footNote(okText, kind || 'item');
    this._dTrade = this._dTavern = this._dWallet = true;
    return ok;
  }

  _findOffer(tid, oid) {
    const cr = G.craft, t = cr && cr.traders ? cr.traders[tid] : null, list = t && Array.isArray(t.offers) ? t.offers : UI_NONE;
    for (let i = 0; i < list.length; i++) if (list[i] && list[i].id === oid) return list[i];
    return null;
  }

  _buy(tid, oid) {
    const cr = G.craft;
    if (!cr || typeof cr.buy !== 'function' || !tid || !oid) { this._deny('Der Handel ruht gerade.'); return; }
    const o = this._findOffer(tid, oid), calls = this._noteCalls;
    let name = o && o.name ? o.name : '';
    if (!name && o && o.give) for (const gid in o.give) { name = itemName(gid); break; }
    this._tradeDone(cr.buy(tid, oid), calls, 'Gekauft: ' + (name || oid), 'item');
  }

  _sell(itemId, count) {
    const cr = G.craft, tid = this.trader, it = ITEMS[itemId];
    if (!cr || typeof cr.sell !== 'function' || !tid || !it) { this._deny('Der Handel ruht gerade.'); return; }
    const have = G.inv.count(itemId), n = count === Infinity ? have : Math.min(Math.max(1, Math.floor(UI_num(count, 1))), have);
    if (n <= 0) { this._deny('Davon trägst du nichts bei dir.'); return; }
    const calls = this._noteCalls, res = cr.sell(tid, itemId, n);
    const gained = res ? Math.round(UI_num(res.gained)) : 0;
    this._tradeDone(res, calls, 'Verkauft: ' + (n > 1 ? n + ' × ' : '') + it.name + (gained > 0 ? ' für ' + UI_moneyText(gained) : ''), 'item');
  }

  _tavernAct(what) {
    const cr = G.craft, calls = this._noteCalls;
    if (!cr || typeof cr[what === 'rumor' ? 'buyRumor' : 'rest'] !== 'function') { this._deny('Der Wirt hat gerade keine Zeit für dich.'); return; }
    if (what === 'rumor') {
      const res = cr.buyRumor();
      if (res && res.ok && res.text) this._rumor = String(res.text);
      this._tradeDone(res, calls, 'Der Wirt beugt sich vor und senkt die Stimme …', 'info');
    } else {
      this._tradeDone(cr.rest({ sleep: what === 'sleep' }), calls,
        what === 'sleep' ? 'Du erwachst ausgeruht im ersten Tageslicht.' : 'Satt, warm und ausgeruht.', 'info');
    }
  }

  // The far lands cannot be reached yet: the button reports the reason as a notification.
  _voyage(vid) {
    const cr = G.craft, calls = this._noteCalls;
    const res = cr && typeof cr.travel === 'function' && vid ? cr.travel(vid) : null;
    if (res && res.ok) { this.closeMenus(); return; }
    let reason = res && res.reason ? String(res.reason) : '';
    if (!reason) {
      const vs = cr && Array.isArray(cr.voyages) ? cr.voyages : UI_NONE;
      for (let i = 0; i < vs.length; i++) if (vs[i] && vs[i].id === vid && vs[i].note) { reason = String(vs[i].note); break; }
    }
    if (this._noteCalls === calls) this.notify(reason || UI_VOYAGE_NOTE, 'info');
    this._sfx('ui', 0.6);
  }

  _claimQuests() {
    const cr = G.craft;
    if (!cr || typeof cr.claimQuests !== 'function') { this._deny('Der Stein schweigt.'); return; }
    const calls = this._noteCalls, n = cr.claimQuests();
    if (!(n > 0) && this._noteCalls === calls) this._deny('Noch ist kein Auftrag erfüllt.');
    this._dQuest = this._dQuestHud = this._dWallet = true;
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // modal events
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  _onModalClick(e) {
    const t = e.target;
    if (!(t instanceof Element)) return;
    const d = this._d;
    if (this.modal === null) return;
    if (t === d.modal) {                                   // click on the dark backdrop closes the panel
      if (this._backdropDown) this.closeMenus();
      this._backdropDown = false;
      return;
    }
    const act = t.closest('[data-act]');
    if (act) {
      if (act.disabled) return;
      this._act(act.dataset.act, act, e);
      return;
    }
    const tab = t.closest('[data-tab]');
    if (tab) {
      if (this.modal === 'menu' && tab.dataset.tab !== this.tab) {
        this.tab = tab.dataset.tab;
        this._setPicked(null); this._hideTip();
        this._layoutModal();
        this._dSlots = this._dEquip = this._dCraft = this._dEng = this._dChar = this._dComp = this._dTabs = this._dWeight = true;
        this._heavyT = 0;
        this._renderModal();
        this._sfx('ui', 0.5);
      }
      return;
    }
    const rc = t.closest('[data-recipe]');
    if (rc) { this._selectRecipe(rc.dataset.recipe, rc); return; }
    const ec = t.closest('[data-engram]');
    if (ec) { this._clickEngram(ec.dataset.engram); return; }
  }

  _onModalDbl(e) {
    const t = e.target;
    if (!(t instanceof Element)) return;
    const rc = t.closest('[data-recipe]');
    if (rc && rc.dataset.recipe === this._recipe && G.craft && G.craft.isRecipeUnlocked(this._recipe)) this._craft(1);
  }

  _act(name, el, e) {
    const cs = G.creatures;
    switch (name) {
      case 'craft': this._craft(parseInt(el.dataset.n, 10) || 1); break;
      case 'goto-engrams':
        if (this.modal === 'menu') {
          this.tab = 'engrams';
          this._layoutModal(); this._dEng = true; this._heavyT = 0; this._renderModal();
        }
        break;
      case 'stat':
        if (G.craft && !G.craft.spendStat(el.dataset.stat)) this._footNote(G.craft.lastReason || 'Nicht möglich', 'warn');
        this._dChar = true; this._dTabs = true; this._dEquip = true;
        break;
      case 'sort':
        G.inv.sort(UI_HOTBAR);
        this._setPicked(null);
        this._sfx('ui', 0.6);
        break;
      case 'take-all': this._moveAll(this._otherInv(), G.inv, 0); break;
      case 'put-all': this._moveAll(G.inv, this._otherInv(), UI_HOTBAR); break;
      case 'mode': {
        const c = el.dataset.cid !== undefined ? this._creatureById(el.dataset.cid) : this.creature;
        if (c && cs) { cs.setMode(c, el.dataset.mode); this._sfx('ui', 0.6); this._dComp = true; this._dTame = true; }
        break;
      }
      case 'open-tame': {
        const c = this._creatureById(el.dataset.cid);
        if (c) this.openTameMenu(c);
        break;
      }
      case 'saddle': case 'release': case 'feed': this._tameAct(name, el); break;
      // v2 village menus
      case 'buy': this._buy(el.dataset.trader || this.trader, el.dataset.offer); break;
      case 'sell': this._sell(el.dataset.item, e && e.shiftKey ? Infinity : 1); break;
      case 'sell-all': this._sell(el.dataset.item, Infinity); break;
      case 'tavern-rest': this._tavernAct('rest'); break;
      case 'tavern-sleep': this._tavernAct('sleep'); break;
      case 'tavern-rumor': this._tavernAct('rumor'); break;
      case 'voyage': this._voyage(el.dataset.voyage); break;
      case 'quest-claim': this._claimQuests(); break;
      default: break;
    }
  }

  _moveAll(from, to, start) {
    if (!from || !to) return;
    let moved = 0, left = false;
    for (let i = start; i < from.size; i++) {
      const s = from.slots[i];
      if (!s) continue;
      if (to !== G.inv && !this._allowInto('o', s.id)) continue;
      const n = from.transferTo(to, i);
      moved += n;
      if (from.slots[i]) left = true;
    }
    if (moved > 0) this._sfx('pickup', 0.7);
    if (left) { this._footNote('Kein Platz mehr', 'warn'); if (!moved) this._sfx('error', 0.6); }
  }

  _onModalChange(e) {
    const t = e.target;
    if (t instanceof Element && t.classList.contains('t-input')) {
      const c = this.creature, cs = G.creatures;
      if (c && cs && c.tamed) {
        cs.rename(c, t.value);
        t.value = c.name || '';
        this._dTame = true; this._dHead = true; this._dComp = true;
      }
    }
  }

  _onModalKey(e) {
    const t = e.target;
    if (!(t instanceof Element) || !t.classList.contains('t-input')) return;
    if (e.code === 'Enter' || e.code === 'NumpadEnter') { t.blur(); e.preventDefault(); }
    else if (e.code === 'Escape') {
      if (this.creature) t.value = this.creature.name || '';
      t.blur(); e.preventDefault();
    }
    e.stopPropagation();
  }

  // ── slots: click, drag & drop, split ─────────────────────────────────────────────────────────
  _otherInv() {
    if (this.modal === 'chest') return this.chest ? this.chest.inv : null;
    if (this.modal === 'tame') return this.creature ? this.creature.inv : null;
    return null;
  }

  _invOf(key) { return key === 'p' ? G.inv : (key === 'o' ? this._otherInv() : null); }

  // What a slot reference currently holds: {id, count} or null. Keys: p player, o other pane, e equipment, s saddle.
  _slotItem(key, idx) {
    if (key === 'p' || key === 'o') {
      const inv = this._invOf(key);
      return inv ? (inv.slots[idx] || null) : null;
    }
    if (key === 'e') {
      const p = G.player, id = p && p.equip ? p.equip[idx] : null;
      return id ? { id, count: 1 } : null;
    }
    if (key === 's') {
      const c = this.creature;
      return c && c.saddled && c.def && c.def.saddle ? { id: c.def.saddle, count: 1 } : null;
    }
    return null;
  }

  _slotIdx(key, el) { return key === 'e' ? el.dataset.idx : (parseInt(el.dataset.idx, 10) || 0); }

  // An untamed (sleeping) animal only takes what it eats — everything else would be lost when it wakes up.
  _allowInto(key, id) {
    if (key !== 'o' || this.modal !== 'tame') return true;
    const c = this.creature;
    if (!c || c.tamed) return true;
    return id === 'narco_berries' || (typeof c.acceptsFood === 'function' && c.acceptsFood(id));
  }

  _deny(text) {
    this._sfx('error', 0.6);
    if (text) this._footNote(text, 'warn');
  }

  _onModalDown(e) {
    const t = e.target;
    this._backdropDown = t === this._d.modal;
    if (e.button !== 0 || !(t instanceof Element)) return;
    const el = t.closest('.slot');
    if (!el || !el.dataset.inv) return;
    const key = el.dataset.inv;
    this._press = { el, key, idx: this._slotIdx(key, el), x: e.clientX, y: e.clientY, shift: e.shiftKey, drag: false };
    e.preventDefault();                                    // no text selection / native drag
    const ae = document.activeElement;
    if (ae && ae.classList && ae.classList.contains('t-input')) ae.blur();
  }

  _onMouseMove(e) {
    this._mx = e.clientX; this._my = e.clientY;
    const p = this._press;
    if (p) {
      if (!p.drag) {
        const dx = e.clientX - p.x, dy = e.clientY - p.y;
        if (dx * dx + dy * dy > 36) {
          const s = this._slotItem(p.key, p.idx);
          if (s) {
            p.drag = true;
            this._hideTip(); this._setPicked(null);
            p.el.classList.add('dragging');
            const g = this._d.drag;
            g.innerHTML = UI_icon(s.id) + (s.count > 1 ? '<b>' + s.count + '</b>' : '');
            g.classList.add('show');
          } else this._press = null;
        }
      }
      if (p.drag) {
        this._d.drag.style.transform = 'translate3d(' + e.clientX + 'px,' + e.clientY + 'px,0)';
        const over = e.target instanceof Element ? e.target.closest('.slot') : null;
        const tgt = over && over !== p.el && over.dataset.inv && this._d.modal.contains(over) ? over : null;
        if (tgt !== this._dropEl) {
          if (this._dropEl) this._dropEl.classList.remove('drop');
          this._dropEl = tgt;
          if (tgt) tgt.classList.add('drop');
        }
      }
      return;
    }
    if (this._tipEl) this._placeTip();
  }

  _onMouseUp(e) {
    const p = this._press;
    if (!p || e.button !== 0) return;
    this._press = null;
    if (p.drag) {
      const tgt = this._dropEl;
      this._cancelDrag();
      p.el.classList.remove('dragging');
      if (tgt && this.modal !== null) this._move(p.key, p.idx, tgt.dataset.inv, this._slotIdx(tgt.dataset.inv, tgt));
      return;
    }
    const t = e.target instanceof Element ? e.target.closest('.slot') : null;
    if (t === p.el && this.modal !== null) this._slotClick(p.key, p.idx, p.shift || e.shiftKey, p.el);
  }

  _cancelDrag() {
    const p = this._press;
    if (p && p.el) p.el.classList.remove('dragging');
    this._press = null;
    if (this._dropEl) { this._dropEl.classList.remove('drop'); this._dropEl = null; }
    if (this._d) this._d.drag.classList.remove('show');
  }

  _setPicked(ref) {
    if (this._picked && this._picked.el) this._picked.el.classList.remove('picked');
    this._picked = ref || null;
    if (ref && ref.el) ref.el.classList.add('picked');
  }

  _slotClick(key, idx, shift, el) {
    const pk = this._picked;
    if (pk) {                                              // second click of a click-to-move
      this._setPicked(null);
      if (pk.key !== key || pk.idx !== idx) this._move(pk.key, pk.idx, key, idx);
      return;
    }
    const st = this._slotItem(key, idx);
    if (!st) return;
    const p = G.player, cs = G.creatures;
    if (key === 'e') { if (p && p.unequip(idx)) this._sfx('pickup', 0.6); else this._sfx('error', 0.5); return; }
    if (key === 's') { if (cs && this.creature) cs.unequipSaddle(this.creature); this._dTame = true; return; }
    if (this.modal === 'chest' || this.modal === 'tame') { this._quick(key, idx, Infinity); return; }
    // character inventory
    if (shift) { this._quickHotbar(idx); return; }
    const it = ITEMS[st.id];
    if (!it || !p) return;
    if (it.type === 'armor' || it.type === 'shield') {
      if (p.equipFromInventory(idx)) this._sfx('pickup', 0.7); else this._sfx('error', 0.5);
      return;
    }
    if (it.type === 'food' || (it.type === 'drink' && it.drinkable !== false && it.thirst > 0)) {
      p.consumeItem(st.id);
      return;
    }
    this._setPicked({ key, idx, el });
    this._sfx('ui', 0.4);
  }

  // Moves (part of) a stack to the other pane (chest / companion views).
  _quick(key, idx, count) {
    const from = this._invOf(key), to = key === 'p' ? this._otherInv() : G.inv;
    if (!from || !to || from === to) return;
    const s = from.slots[idx];
    if (!s) return;
    if (key === 'p' && !this._allowInto('o', s.id)) { this._deny('Das frisst es nicht – nur Futter und Narkosebeeren.'); return; }
    const n = from.transferTo(to, idx, count);
    if (n > 0) this._sfx('pickup', 0.6);
    else this._deny(key === 'p' ? 'Dort ist kein Platz mehr.' : 'Inventar voll');
  }

  // Shift-click in the character inventory: hotbar ⇄ backpack.
  _quickHotbar(idx) {
    const inv = G.inv, s = inv.slots[idx];
    if (!s) return;
    const toHot = idx >= UI_HOTBAR;
    const a = toHot ? 0 : UI_HOTBAR, b = toHot ? UI_HOTBAR : inv.size, max = UI_stackMax(s.id);
    let target = -1;
    if (max > 1) {
      for (let i = a; i < b; i++) { const o = inv.slots[i]; if (o && o.id === s.id && o.count < max) { target = i; break; } }
    }
    if (target < 0) for (let i = a; i < b; i++) if (!inv.slots[i]) { target = i; break; }
    if (target < 0) { this._deny(toHot ? 'Schnellleiste voll' : 'Rucksack voll'); return; }
    inv.move(idx, target);
    this._sfx('ui', 0.5);
  }

  // Generic move between two slot references (drag & drop / click-to-move).
  _move(ka, ia, kb, ib) {
    const p = G.player, cs = G.creatures, c = this.creature;
    if (ka === kb && ia === ib) return;
    const src = this._slotItem(ka, ia);
    if (!src) return;
    // equipment / saddle as source
    if (ka === 'e') { if (kb === 'p' && p) { if (p.unequip(ia)) this._sfx('pickup', 0.6); else this._sfx('error', 0.5); } return; }
    if (ka === 's') { if (kb === 'p' && cs && c) { cs.unequipSaddle(c); this._dTame = true; } return; }
    // equipment / saddle as target
    if (kb === 'e') {
      const it = ITEMS[src.id];
      const fits = it && ((it.type === 'shield' && ib === 'shield') || (it.type === 'armor' && it.slot === ib));
      if (ka === 'p' && fits && p) { if (p.equipFromInventory(ia)) this._sfx('pickup', 0.7); else this._sfx('error', 0.5); }
      else this._deny('Das passt nicht in diesen Platz.');
      return;
    }
    if (kb === 's') {
      if (ka === 'p' && cs && c && c.def && src.id === c.def.saddle && !c.saddled) { cs.equipSaddle(c); this._dTame = true; }
      else this._deny(c && c.saddled ? 'Es trägt bereits einen Sattel.' : 'Das ist nicht der passende Sattel.');
      return;
    }
    const A = this._invOf(ka), B = this._invOf(kb);
    if (!A || !B) return;
    if (A === B) { if (A.move(ia, ib)) this._sfx('ui', 0.5); return; }
    if (!this._allowInto(kb, src.id)) { this._deny('Das frisst es nicht – nur Futter und Narkosebeeren.'); return; }
    const a = A.slots[ia], b = B.slots[ib];
    if (!a) return;
    const max = UI_stackMax(a.id);
    if (!b) {
      B.slots[ib] = { id: a.id, count: a.count };
      A.slots[ia] = null;
    } else if (b.id === a.id && max > 1) {
      const n = Math.min(a.count, max - b.count);
      if (n <= 0) return;
      b.count += n; a.count -= n;
      if (a.count <= 0) A.slots[ia] = null;
    } else {
      if (!this._allowInto(ka, b.id)) { this._deny('Das frisst es nicht – nur Futter und Narkosebeeren.'); return; }
      A.slots[ia] = b; B.slots[ib] = a;
    }
    G.events.emit('invChanged', A);
    G.events.emit('invChanged', B);
    this._sfx('pickup', 0.6);
  }

  // Right click: split a stack (single pane) or send half of it across (two panes).
  _onModalContext(e) {
    e.preventDefault();
    const t = e.target;
    if (!(t instanceof Element)) return;
    const el = t.closest('.slot');
    if (!el || !el.dataset.inv) return;
    const key = el.dataset.inv;
    if (key !== 'p' && key !== 'o') return;
    const idx = this._slotIdx(key, el), st = this._slotItem(key, idx);
    if (!st) return;
    this._setPicked(null);
    if (this.modal === 'chest' || this.modal === 'tame') { this._quick(key, idx, Math.ceil(st.count / 2)); return; }
    if (st.count < 2) return;
    const inv = G.inv;
    let target = -1;
    for (let i = UI_HOTBAR; i < inv.size; i++) if (!inv.slots[i]) { target = i; break; }
    if (target < 0) for (let i = 0; i < UI_HOTBAR; i++) if (!inv.slots[i]) { target = i; break; }
    if (target < 0) { this._deny('Kein freier Platz zum Teilen'); return; }
    const half = Math.floor(st.count / 2);
    st.count -= half;
    inv.slots[target] = { id: st.id, count: half };
    G.events.emit('invChanged', inv);
    this._sfx('ui', 0.5);
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // tooltips
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  _onTipOver(e) {
    if (this._press && this._press.drag) return;
    const t = e.target instanceof Element ? e.target.closest('[data-tip]') : null;
    if (t === this._tipEl) return;
    // no hint over a text field that is being typed into (the mouse still rests on it after the click)
    if (!t || !t.dataset.tip || t === document.activeElement) { this._hideTip(); return; }
    const html = this._tipHTML(t.dataset.tip, t);
    if (!html) { this._hideTip(); return; }
    const tip = this._d.tip;
    this._tipEl = t;
    tip.innerHTML = html;
    tip.classList.add('show');
    this._tipW = tip.offsetWidth; this._tipH = tip.offsetHeight;
    this._mx = e.clientX; this._my = e.clientY;
    this._placeTip();
  }

  _onTipOut(e) {
    if (!this._tipEl) return;
    const to = e.relatedTarget;
    if (to instanceof Element && this._tipEl.contains(to)) return;
    if (!(to instanceof Element) || !to.closest('[data-tip]')) this._hideTip();
  }

  _hideTip() {
    if (!this._tipEl && !(this._d && this._d.tip.classList.contains('show'))) return;
    this._tipEl = null;
    if (this._d) this._d.tip.classList.remove('show');
  }

  _placeTip() {
    const W = this._w, H = this._h, w = this._tipW, h = this._tipH;
    let x = this._mx + 18, y = this._my + 20;
    if (x + w > W - 8) x = this._mx - w - 14;
    if (y + h > H - 8) y = this._my - h - 12;
    if (x < 8) x = 8;
    if (y < 8) y = 8;
    this._d.tip.style.transform = 'translate3d(' + Math.round(x) + 'px,' + Math.round(y) + 'px,0)';
  }

  _tipHTML(key, el) {
    const cut = key.indexOf(':');
    if (cut < 0) return '';
    const kind = key.slice(0, cut), id = key.slice(cut + 1);
    const cr = G.craft;
    if (kind === 'item' || kind === 'recipe') {
      const it = ITEMS[kind === 'recipe' ? (RECIPES[id] ? RECIPES[id].out : id) : id];
      if (!it) return '';
      let h = '<div class="tt-name">' + UI_esc(it.name) + '</div><div class="tt-type">' + UI_typeLabel(it) + '</div>';
      if (it.desc) h += '<div class="tt-desc">' + UI_esc(it.desc) + '</div>';
      const rows = UI_itemRows(it);
      // weight (+ stack weight when hovering a slot)
      let count = 1;
      const slot = el.classList.contains('slot') ? el : null;
      if (slot && slot.dataset.inv) {
        const st = this._slotItem(slot.dataset.inv === 'h' ? 'p' : slot.dataset.inv, this._slotIdx(slot.dataset.inv, slot));
        if (st) count = st.count;
      }
      if (it.type === 'currency') rows.push(['Im Geldbeutel', UI_moneyText(UI_silver()), 'good']);     // coins weigh nothing and never fill a slot
      else rows.push(['Gewicht', UI_dec(it.weight, 2) + ' kg' + (count > 1 ? ' (Stapel ' + UI_dec(it.weight * count) + ' kg)' : ''), '']);
      h += UI_rowsHTML(rows);
      if (kind === 'recipe') {
        const r = RECIPES[id];
        if (r && cr) {
          h += '<div class="tt-costs">' + UI_costChips(r.cost) + '</div>';
          const res = cr.canCraft(id, 1);
          h += res.ok ? '<div class="tt-ok">Herstellbar</div>' : '<div class="tt-warn">' + UI_esc(res.reason) + '</div>';
        }
      } else if (slot && this.modal !== null) {
        const hint = this._slotHint(slot.dataset.inv, it);
        if (hint) h += '<div class="tt-foot">' + hint + '</div>';
      }
      return h;
    }
    if (kind === 'engram') {
      const e = ENGRAMS[id];
      if (!e) return '';
      let h = '<div class="tt-name">' + UI_esc(e.name) + '</div><div class="tt-type">Engramm · ' + UI_esc(ERAS[e.era - 1] ? ERAS[e.era - 1].name : '') + '</div>';
      if (e.desc) h += '<div class="tt-desc">' + UI_esc(e.desc) + '</div>';
      const rows = [];
      let names = '';
      for (let i = 0; i < e.recipes.length; i++) names += (names ? ', ' : '') + itemName(e.recipes[i]);
      for (let i = 0; i < e.pieces.length; i++) names += (names ? ', ' : '') + itemName(e.pieces[i]);
      rows.push(['Schaltet frei', UI_esc(names || '—'), '']);
      rows.push(['Ab Stufe', String(e.level), cr && cr.level < e.level ? 'bad' : 'good']);
      rows.push(['Kosten', e.cost + (e.cost === 1 ? ' Punkt' : ' Punkte'), '']);
      if (e.requires && e.requires.length) {
        let req = '';
        for (let i = 0; i < e.requires.length; i++) req += (req ? ', ' : '') + (ENGRAMS[e.requires[i]] ? ENGRAMS[e.requires[i]].name : e.requires[i]);
        rows.push(['Vorwissen', UI_esc(req), '']);
      }
      h += UI_rowsHTML(rows);
      if (cr) {
        const res = cr.canUnlock(id);
        if (res.code === 'unlocked') h += '<div class="tt-ok">Bereits erlernt</div>';
        else if (res.ok) h += '<div class="tt-foot"><kbd>Klick</kbd> Erlernen</div>';
        else h += '<div class="tt-warn">' + UI_esc(res.reason) + '</div>';
      }
      return h;
    }
    if (kind === 'piece') {
      const pc = BUILD_PIECES[id];
      if (!pc) return '';
      return '<div class="tt-name">' + UI_esc(pc.name) + '</div><div class="tt-type">Bauteil</div><div class="tt-desc">' + UI_esc(pc.desc || '') +
        '</div><div class="tt-costs">' + UI_costChips(pc.cost) + '</div>' + (pc.needsWorkbench ? '<div class="tt-foot">Benötigt eine Werkbank in der Nähe</div>' : '');
    }
    if (kind === 'stat') {
      const s = cr ? cr.statInfo(id) : null;
      if (!s) return '';
      return '<div class="tt-name">' + s.name + '</div><div class="tt-type">Attribut</div><div class="tt-desc">' + UI_esc(s.desc) + '</div>' +
        UI_rowsHTML([['Aktuell', s.text, ''], ['Je Punkt', s.perPoint, 'good'], ['Investiert', String(s.spent | 0), '']]);
    }
    if (kind === 'skill') {
      const sk = SKILLS[id];
      if (!sk || !cr) return '';
      const lvl = cr.skillLevel(id), maxed = cr.maxSkillLevel && lvl >= cr.maxSkillLevel;
      return '<div class="tt-name">' + sk.name + '</div><div class="tt-type">Fertigkeit · Stufe ' + lvl + '</div><div class="tt-desc">' + UI_esc(sk.desc) + '</div>' +
        UI_rowsHTML([['Wirkung', cr.skillBonusText(id), 'good'], ['Fortschritt', maxed ? 'Meister' : Math.round(cr.skillProgress(id) * 100) + ' %', '']]);
    }
    if (kind === 'text') {
      const bar = id.indexOf('|');
      return bar < 0 ? '<div class="tt-desc">' + UI_esc(id) + '</div>'
        : '<div class="tt-name">' + UI_esc(id.slice(0, bar)) + '</div><div class="tt-desc">' + UI_esc(id.slice(bar + 1)) + '</div>';
    }
    return '';
  }

  _slotHint(key, it) {
    if (key === 'e') return '<kbd>Klick</kbd> Ablegen';
    if (key === 's') return '<kbd>Klick</kbd> Sattel abnehmen';
    if (key !== 'p' && key !== 'o') return '';
    if (this.modal === 'chest' || this.modal === 'tame') return '<kbd>Klick</kbd> Übertragen · <kbd>Rechtsklick</kbd> Hälfte';
    if (it.type === 'armor' || it.type === 'shield') return '<kbd>Klick</kbd> Anlegen';
    if (it.type === 'food') return '<kbd>Klick</kbd> ' + (!(it.hunger > 0) && it.thirst > 0 ? 'Trinken' : 'Essen');
    if (it.type === 'drink' && it.drinkable !== false && it.thirst > 0) return '<kbd>Klick</kbd> Trinken';
    return '<kbd>Klick</kbd> Aufnehmen · <kbd>Shift</kbd>+<kbd>Klick</kbd> Schnellleiste ⇄ Rucksack';
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // pause menu
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  openPause() {
    const st = G.state;
    if (!this._inited || !st.started || this.dead || this.pauseOpen) return;
    const d = this._d;
    this._closeModal();
    this.pauseOpen = true;
    st.paused = true;
    G.input.exitLock();
    this._pauseView('main');
    d.pauseConfirm.classList.add('ui-hidden');
    d.pauseNew.classList.remove('ui-hidden');
    this._pauseStatus('', false);
    let has = false;
    try { has = !!(G.save && G.save.hasSave()); } catch (err) { has = false; }
    d.pauseLoad.disabled = !has;
    this._syncAudioUi(true);
    d.pause.classList.remove('ui-hidden');
    this._sfx('ui', 0.5);
  }

  closePause() {
    if (!this._inited || !this.pauseOpen) return;
    const d = this._d;
    this.pauseOpen = false;
    d.pause.classList.add('ui-hidden');
    const ae = document.activeElement;
    if (ae && ae !== document.body && d.pause.contains(ae) && typeof ae.blur === 'function') ae.blur();
    if (!this.dead) {
      G.state.paused = false;
      G.input.requestLock();
    }
  }

  _pauseView(which) {
    const d = this._d, keys = which === 'keys';
    d.pauseMain.classList.toggle('ui-hidden', keys);
    d.pauseKeys.classList.toggle('ui-hidden', !keys);
    d.pausePanel.classList.toggle('wide', keys);
    d.pauseTitle.textContent = keys ? 'Steuerung' : 'Rast';
    d.pauseSub.textContent = keys ? 'So bewegst du dich durch den Norden' : 'Das Spiel ist angehalten';
    if (keys) this._pauseStatus('', false);
  }

  _pauseStatus(text, bad) {
    const el = this._d.pauseStatus;
    el.textContent = text;
    el.classList.toggle('bad', !!bad);
  }

  _pauseSave() {
    let ok = false;
    try { ok = !!(G.save && G.save.save()); } catch (err) { console.error('[UI] save failed:', err); }
    this._pauseStatus(ok ? 'Spielstand gespeichert.' : 'Speichern fehlgeschlagen – ist der Browser-Speicher verfügbar?', !ok);
    if (ok) this._d.pauseLoad.disabled = false;
  }

  _pauseLoad() {
    let ok = false;
    try { ok = !!(G.save && G.save.load()); } catch (err) { console.error('[UI] load failed:', err); }
    if (ok) this.closePause();
    else this._pauseStatus('Kein Spielstand gefunden.', true);
  }

  _newSaga() {
    // Stop the running game first so that an autosave on unload cannot bring the old saga back.
    G.state.started = false;
    try { if (G.save) G.save.clear(); } catch (err) { console.error('[UI] clearing the save failed:', err); }
    this._pauseStatus('Eine neue Saga beginnt …', false);
    location.reload();
  }
}
