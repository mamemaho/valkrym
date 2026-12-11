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
const UI_TABS = ['inventory', 'craft', 'engrams', 'character', 'magic', 'companions'];
const UI_TAB_LABEL = { inventory: 'Inventar', craft: 'Handwerk', engrams: 'Engramme', character: 'Charakter', magic: 'Runenmagie', companions: 'Gefährten' };
const UI_TAB_ICON = { inventory: 'carry', craft: 'workbench', engrams: 'engram', character: 'xp', magic: 'rune_magic', companions: 'beastmaster' };
const UI_TAB_SUB = { inventory: 'Ausrüstung & Vorräte', craft: 'Werkzeug, Waffen & Rüstung fertigen', engrams: 'Wissen der fünf Ären',
  character: 'Attribute & Fertigkeiten', magic: 'Talente, Zauber & Runenstab', companions: 'Deine gezähmten Tiere' };
const UI_TYPE_LABEL = { resource: 'Rohstoff', food: 'Nahrung', drink: 'Getränk', tool: 'Werkzeug', weapon: 'Waffe', ammo: 'Munition',
  shield: 'Schild', armor: 'Rüstung', saddle: 'Sattel', currency: 'Währung', staff: 'Runenstab', rune: 'Rune', tome: 'Foliant',
  gem: 'Edelstein', barding: 'Reittier-Panzerung' };
const UI_TOOL_LABEL = { axe: 'Axt', pick: 'Spitzhacke', club: 'Keule', sword: 'Schwert', spear: 'Speer', bow: 'Bogen', torch: 'Lichtquelle' };
// v6 (§23.17): slot labels / ghost icons come from GEAR (7 slots); these only alias the core tables
const UI_SLOT_LABEL = GEAR.SLOT_LABEL;
const UI_SLOT_GHOST = GEAR.SLOT_GHOST;
const UI_MODES = ['follow', 'stay'];
const UI_MODE_LABEL = { follow: 'Folgen', stay: 'Bleiben', aggressive: 'Aggressiv' };
const UI_DIET_LABEL = { herb: 'Pflanzenfresser', meat: 'Fleischfresser' };
const UI_STATIONS = [null, 'campfire', 'workbench', 'furnace'];
const UI_STATION_TITLE = { campfire: ['Lagerfeuer', 'Braten & Abkochen'], workbench: ['Wikinger-Werkbank', 'Waffen, Rüstungen & Sättel'],
  furnace: ['Schmelzofen', 'Erz zu Barren'] };
const UI_NOTE_LIFE = { item: 4.2, skill: 5.5, level: 7, tame: 6.5, warn: 5, info: 5, quest: 7.5 };
const UI_FOOT = {
  inventory: '<span><kbd>Klick</kbd> benutzen · anlegen · aufnehmen</span><span><kbd>Ziehen</kbd> verschieben</span><span><kbd>Shift</kbd>+<kbd>Klick</kbd> Schnellleiste ⇄ Rucksack</span><span><kbd>Rechtsklick</kbd> Stapel teilen</span><span><kbd>Shift</kbd>+<kbd>Rechtsklick</kbd> abwerfen</span>',
  craft: '<span><kbd>Klick</kbd> Rezept wählen</span><span><kbd>Doppelklick</kbd> sofort herstellen</span><span>Goldene Rezepte sind herstellbar</span>',
  engrams: '<span><kbd>Klick</kbd> auf ein leuchtendes Engramm erlernt es</span><span>Jede neue Stufe bringt Engrammpunkte</span>',
  character: '<span>Jede Stufe gewährt einen Attributspunkt</span><span>Fertigkeiten wachsen durch Benutzung</span>',
  companions: '<span><kbd>F</kbd> Folgen / Bleiben</span><span><kbd>J</kbd> Verhalten</span><span><kbd>N</kbd> Satteltaschen</span><span><kbd>H</kbd> Elementar-Gefährten</span>',
  worldmap: '<span><kbd>Klick</kbd> auf Kattegat oder ein Bett: Schnellreise</span><span>Nicht im Kampf, im Wasser oder vom Boot aus</span><span><kbd>M</kbd> / <kbd>Esc</kbd> schließen</span>',
  ritual: '<span>Gezähmt und höchstens 12 m vor dem Altar</span><span>Der Tribut wird beim Ritual verbraucht</span><span><kbd>H</kbd> ruft Elementar-Gefährten</span>',
  summon: '<span><kbd>1</kbd> – <kbd>0</kbd> wählen</span><span>Nur ein Gefährte kann zugleich erscheinen</span><span><kbd>H</kbd> / <kbd>Esc</kbd> schließen</span>',
  chest: '<span><kbd>Klick</kbd> Stapel übertragen</span><span><kbd>Rechtsklick</kbd> halben Stapel</span><span><kbd>Ziehen</kbd> gezielt ablegen</span>',
  tame: '<span><kbd>Klick</kbd> Stapel übertragen</span><span><kbd>Rechtsklick</kbd> halben Stapel</span><span>Panzerung: ins Feld ziehen oder anklicken</span><span><kbd>N</kbd> öffnet die Satteltaschen</span>',
  bag: '<span><kbd>Klick</kbd> Stapel übertragen</span><span><kbd>Alles nehmen</kbd> leert den Beutel</span><span>Leere Beutel verschwinden</span>',
  trader: '<span><kbd>1×</kbd> verkauft ein Stück</span><span><kbd>Shift</kbd>+<kbd>Klick</kbd> oder <kbd>Alle</kbd> verkauft den ganzen Vorrat</span><span>100 Hacksilber sind eine Goldmünze</span>',
  tavern: '<span>Eine Rast füllt Leben, Ausdauer, Hunger und Durst</span><span>Met und Eintopf wirken eine Weile nach</span><span>100 Hacksilber sind eine Goldmünze</span>',
  captain: '<span>Die Drachenboote werden noch ausgerüstet</span><span>Lege Goldmünzen für die große Überfahrt zurück</span>',
  quests: '<span>Stets drei Aufträge: Jagd · Sammeln · Zähmen</span><span>Erfüllte Aufträge löst du hier am Queststein ein</span>',
  // v5 (§22.16)
  magic: '<span><kbd>Klick</kbd> Talent steigern</span><span>Zauber wählen, dann Leistenplatz klicken – oder ziehen</span><span><kbd>Z</kbd> <kbd>U</kbd> <kbd>G</kbd> <kbd>Y</kbd> wirken</span>',
  // v6 (§23.17)
  smith_upgrade: '<span><kbd>Klick</kbd> Stück wählen</span><span>+1 bis +5: je Stufe +8 % Rüstung bzw. Waffenschaden</span><span>Kein Fehlschlag – Barren und Gold genügen</span>',
  smith_socket: '<span><kbd>Klick</kbd> Waffe oder Talisman wählen</span><span>Sockeln kostet 1 Goldmünze</span><span>Entfernen ist kostenlos</span>',
  scholar: '<span>Zurücksetzen kostet Goldmünzen</span><span>Runen sockelst du nur hier</span><span><kbd>Esc</kbd> schließen</span>'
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
const UI_BUFF_IDS = ['berserker', 'skald', 'mana'];
const UI_BUFF_POOL = 9;                   // pooled HUD buff badges (v5: tavern buffs + the timed rune-magic effects)
// [name, effect] — only for item tooltips and as a fallback; active buffs bring their own name / desc (G.craft.activeBuffs())
const UI_BUFF_INFO = { berserker: ['Berserkerwut', 'Nahkampfschaden +25 %'], skald: ['Skaldenlied', 'Hunger und Durst sinken nur halb so schnell'],
  mana: ['Runenfluss', 'Mana-Regeneration +50 %'] };
const UI_BUFF_COLOR = { berserker: '#ff8a5c', skald: '#8fd9c8', mana: '#6f7dff' };
const UI_RES_OK = { ok: true, reason: '' };
const UI_RES_POOR = { ok: false, reason: 'Nicht genug Silber' };
const UI_NONE = [];
const UI_VILLAGE_VIEWS = ['trader', 'tavern', 'captain', 'quests'];
const UI_VILLAGE_GAP = 0.05;              // seconds between two rebuilds of a village view (first one after an event: next update)
const UI_CONTROLS = [
  ['<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>', 'Bewegen'],
  ['<kbd>Maus</kbd>', 'Umsehen'],
  ['<kbd>Shift</kbd>', 'Sprinten / Galopp'],
  ['<kbd>Leertaste</kbd>', 'Springen · Reittier-Fähigkeit (Greif: halten = Gleitflug)'],
  ['<kbd>C</kbd> / <kbd>Strg</kbd>', 'Ausweichrolle (Strg: kurz antippen – gehalten mit Mausrad ist es der Zoom; Strg+W nur im Vollbild sicher)'],
  ['<kbd>E</kbd>', 'Interagieren · Auf-/Absitzen'],
  ['<kbd>Linksklick</kbd>', 'Angreifen · Ernten · Benutzen'],
  ['<kbd>Rechtsklick</kbd>', 'Blocken (Schild)'],
  ['<kbd>1</kbd> – <kbd>8</kbd> · <kbd>Mausrad</kbd>', 'Schnellleiste wählen'],
  ['<kbd>Q</kbd>', 'Munition wechseln'],
  ['<kbd>Tab</kbd> / <kbd>I</kbd>', 'Inventar · Handwerk · Engramme · Runenmagie'],
  ['<kbd>B</kbd>', 'Baumodus'],
  ['<kbd>R</kbd> · <kbd>Mausrad</kbd> / <kbd>←</kbd><kbd>→</kbd> · <kbd>X</kbd>', 'Bauteil drehen · wechseln · abreißen'],
  ['<kbd>V</kbd>', 'Schnittansicht: Dach & Wände eigener Gebäude aus-/einblenden'],
  ['<kbd>F</kbd>', 'Gefährten: Folgen / Bleiben'],
  ['<kbd>J</kbd>', 'Gefährten-Verhalten: Aggressiv / Neutral / Passiv'],
  ['<kbd>N</kbd>', 'Satteltaschen des Gefährten'],
  ['<kbd>M</kbd>', 'Weltkarte · Schnellreise'],
  ['<kbd>H</kbd>', 'Elementar-Gefährten rufen / zurückschicken'],
  ['<kbd>Z</kbd> <kbd>U</kbd> <kbd>G</kbd> <kbd>Y</kbd>', 'Runenzauber der Zauberleiste wirken'],
  ['<kbd>Strg</kbd> + <kbd>Mausrad</kbd>', 'Kamera-Zoom (Trackpad: zwei Finger spreizen)'],
  ['<kbd>Alt</kbd> (halten)', 'Mauszeiger frei – Schaltflächen im HUD anklicken'],
  ['<kbd>K</kbd>', 'Ton an / aus'],
  ['<kbd>Esc</kbd>', 'Pause · Menü schließen']
];
// ── v4 (§21): save slots, world map, rune altar ritual, elemental summoning ─────────────────────────────────────
const UI_SLOT_NAMES = ['Automatische Sicherung', 'Slot 1', 'Slot 2', 'Slot 3'];
const UI_SENS_MIN = 0.3, UI_SENS_MAX = 2.5;
const UI_WM_DRAW = 0.25;                  // world map redraw period (s) while open
const UI_FADE_T = 0.35;                   // fast-travel fade: seconds to black and back
const UI_LIVE_V4 = 0.5;                   // ritual / summon views: live refresh period (s)
const UI_SUMMON_KEYS = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0'];
const UI_ELEM_SPECIES = ['horse', 'wolf', 'bear', 'mammoth', 'elk', 'sabretooth', 'panther', 'griffin', 'iceboar', 'troll'];
const UI_FORM_FALLBACK = { horse: 'Feuerross', bear: 'Frost-Bär', mammoth: 'Donner-Mammut', wolf: 'Schatten-Fenrir', elk: 'Waldgeist-Elch',
  sabretooth: 'Flammen-Säbelzahn', panther: 'Nachtschatten-Panther', griffin: 'Sturm-Greif', iceboar: 'Gletscher-Keiler', troll: 'Runen-Titan' };
// world map legend: [kind, label, inline svg (24×24)] — glyphs drawn like the map's own ink
const UI_WM_LEGEND = [
  ['player', 'Du', '<svg viewBox="0 0 24 24" class="vk-icon"><path d="M12 2.5 19 20l-7-4-7 4z" fill="#f4e7c2" stroke="#3a2a12" stroke-width="1.6" stroke-linejoin="round"/></svg>'],
  ['village', 'Kattegat-Außenposten <em>(Schnellreise)</em>', '<svg viewBox="0 0 24 24" class="vk-icon"><circle cx="12" cy="12" r="10" fill="#1d1508" stroke="#e2bd62" stroke-width="1.8"/><path d="M6.5 15.5c0-4 2.4-7.5 5.5-7.5s5.5 3.5 5.5 7.5z" fill="#e2bd62"/><path d="M6 15.5h12M12 8v7.5" stroke="#1d1508" stroke-width="1.3"/></svg>'],
  ['bed', 'Bett / Zuhause <em>(Schnellreise)</em>', '<svg viewBox="0 0 24 24" class="vk-icon"><path d="M4 12 12 5l8 7v7.5H4z" fill="#3a2a16" stroke="#e2bd62" stroke-width="1.6" stroke-linejoin="round"/><path d="M10 19.5v-4.5h4v4.5" fill="none" stroke="#e2bd62" stroke-width="1.4"/></svg>'],
  ['boat', 'Karve', '<svg viewBox="0 0 24 24" class="vk-icon"><path d="M3 13h18l-3 5H6z" fill="#5a3a1c" stroke="#2a1a0a" stroke-width="1.2" stroke-linejoin="round"/><path d="M12 13V4l5 7h-5" fill="#c8b48a" stroke="#2a1a0a" stroke-width="1.1" stroke-linejoin="round"/><path d="M3 13c-1-2-1-3 .5-4.5M21 13c1-2 1-3-.5-4.5" fill="none" stroke="#5a3a1c" stroke-width="1.4" stroke-linecap="round"/></svg>'],
  ['companion', 'Gefährte', '<svg viewBox="0 0 24 24" class="vk-icon"><circle cx="12" cy="12" r="5.5" fill="#79c24e" stroke="#1d3410" stroke-width="1.8"/></svg>'],
  ['elemental', 'Elementar-Gefährte', '<svg viewBox="0 0 24 24" class="vk-icon"><circle cx="12" cy="12" r="8.5" fill="none" stroke="#b48cff" stroke-width="1.6"/><circle cx="12" cy="12" r="5" fill="#ff6a1e" stroke="#2a1206" stroke-width="1.4"/></svg>'],
  ['runestone', 'Runenstein', '<svg viewBox="0 0 24 24" class="vk-icon"><path d="M8 21V7.5C8 4.5 10 3 12 3s4 1.5 4 4.5V21z" fill="#2a3440" stroke="#7fc4ff" stroke-width="1.5" stroke-linejoin="round"/><path d="M12 7v10M12 10l-2.5-2.5M12 10l2.5-2.5" fill="none" stroke="#9fd6ff" stroke-width="1.4" stroke-linecap="round"/></svg>'],
  ['altar', 'Runen-Opferaltar', '<svg viewBox="0 0 24 24" class="vk-icon"><path d="M12 2.5 21 12l-9 9.5L3 12z" fill="#241634" stroke="#b07cff" stroke-width="1.6" stroke-linejoin="round"/><path d="M12 7v10M12 12l-3-3.5M12 12l3-3.5" fill="none" stroke="#e2c8ff" stroke-width="1.5" stroke-linecap="round"/></svg>'],
  // v5 (§22.16): scholar + sealed rune portal share one rune-ring glyph inside the village badge (85-minimap MAP_portalGlyph)
  ['portal', 'Runen-Gelehrter &amp; Runenportal', '<svg viewBox="0 0 24 24" class="vk-icon"><circle cx="12" cy="12" r="9.5" fill="#140c06"/><circle cx="12" cy="12" r="7.6" fill="#2a1840"/><circle cx="12" cy="12" r="6.4" fill="none" stroke="#b48cff" stroke-width="2.2"/><path d="M12 8.6a3.4 3.4 0 1 1-3.2 2.3" fill="none" stroke="#7fd0ff" stroke-width="1.6" stroke-linecap="round"/><circle cx="12" cy="12" r="1.1" fill="#7fd0ff"/><path d="M10.8 4.4h2.4v2.4h-2.4zM10.8 17.2h2.4v2.4h-2.4zM4.4 10.8h2.4v2.4H4.4zM17.2 10.8h2.4v2.4h-2.4z" fill="#e2c8ff"/></svg>'],
  // v6 (§23.18): dropped loot bags (85-minimap kind 'bag', same sack glyph)
  ['bag', 'Beutebeutel', '<svg viewBox="0 0 24 24" class="vk-icon"><path d="M10.2 7.6C5.6 9.4 5.2 19 12 19s6.4-9.6 1.8-11.4z" fill="#9a6634" stroke="#24140a" stroke-width="1.6"/><path d="M10.4 7.6 8.6 4.4 12 5.6l3.4-1.2-1.8 3.2z" fill="#c48a4c" stroke="#24140a" stroke-width="1.2"/><path d="M9.6 7.5h4.8" stroke="#e2bd62" stroke-width="1.4"/></svg>'],
  ['rumor', 'Gerücht', '<svg viewBox="0 0 24 24" class="vk-icon"><circle cx="12" cy="10.5" r="7" fill="#6a1410" stroke="#ff8a6a" stroke-width="1.5"/><circle cx="9.4" cy="10" r="1.7" fill="#ffd9c8"/><circle cx="14.6" cy="10" r="1.7" fill="#ffd9c8"/><path d="M9 17.5v3M12 17.5v3M15 17.5v3" stroke="#ff8a6a" stroke-width="1.5" stroke-linecap="round"/></svg>'],
  ['fog', 'Unerforscht', '<svg viewBox="0 0 24 24" class="vk-icon"><rect x="3" y="4" width="18" height="16" rx="1.5" fill="#221a10" fill-opacity=".92" stroke="#6b5636" stroke-width="1.2"/><path d="M5.5 10q3-2 6 0t6.5 0M5.5 14.5q3-2 6 0t6.5 0" fill="none" stroke="#4a3c26" stroke-width="1.2" stroke-linecap="round"/></svg>']
];
// ── v5 (§22.16): rune magic — tab „Runenmagie“, scholar modal, HUD mana bar + spell bar ─────────────────────────
const UI_ROMAN = ['I', 'II', 'III', 'IV'];
const UI_SPELL_KEYS = ['Z', 'U', 'G', 'Y'];
const UI_SCH_TABS = [['respec', 'Umskillen'], ['socket', 'Runen sockeln'], ['ranks', 'Zauber-Ränge'], ['dungeons', 'Runen-Dungeons (Portale)']];
const UI_SCH_GREET = 'Die Runen sprechen zu jenen, die zuhören. Was suchst du, Wanderer?';
const UI_RESPEC_ARM = 4;                  // seconds an armed „Wirklich zurücksetzen?“ stays armed
// ── v6 (§23.17): smith services ─────────────────────────────────────────────────────────────────
const UI_SMITH_TABS = [['trade', 'Handel', 'gold_coin'], ['upgrade', 'Aufwerten', 'upgrade'], ['socket', 'Sockeln', 'socket']];
const UI_SMITH_GREET = 'Bring mir Barren und Gold, und ich mache aus deinem Eisen eine Legende.';
const UI_ELEM_DMG = { lightning: 'Blitzschaden', frost: 'Frostschaden', nature: 'Naturschaden' };
const UI_ELEM_LABEL = { lightning: 'Blitz', frost: 'Frost', nature: 'Natur' };
// spell value lines (tooltips, book): the spellValue keys shown per spell, in this order
const UI_SPELL_VALS = {
  bolt: ['dmg', 'range'], chain: ['dmg', 'jumps', 'range'], nova: ['dmg', 'radius'], storm: ['dmg', 'radius', 'dur', 'range'],
  lance: ['dmg', 'range'], shield: ['absorb', 'dur'], blizzard: ['dmg', 'radius', 'dur', 'range'], avatar: ['dur'],
  heal: ['heal', 'stamina'], thorns: ['reflect', 'dur'], wolves: ['count', 'dur'], ravens: ['count', 'dmg', 'heal', 'dur']
};
// active rune-magic effects (G.magic.activeEffects ids) → bit of the HUD badge presence mask
const UI_EFFECT_BIT = { shield: 1, thorns: 2, avatar: 4, ravens: 8, wolves: 16 };
const UI_SVG_LINK_HEAD = 0.13;            // talent-tree arrow head length (grid rows)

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

// v5: notification display text — „Rang I“ never breaks across lines, with or without parentheses („(Rang I)“,
// „… erreicht Rang II!“; final fix); the logged text stays unchanged
function UI_noteShow(t) { return t.indexOf('Rang ') >= 0 ? t.replace(/Rang ([IVX]+)\b/g, 'Rang\u00a0$1') : t; }

// v4: the elemental form of a species (ELEMENTALS of core; null while the table is missing)
function UI_form(species) {
  return typeof ELEMENTALS !== 'undefined' && ELEMENTALS && species && ELEMENTALS[species] ? ELEMENTALS[species] : null;
}

// v4: German factor with two decimals: 1 → "1,00×"
function UI_factor(v) { return UI_num(v, 1).toFixed(2).replace('.', ',') + '×'; }

// v4: seconds played → "2:14 h" (under one minute: "< 1 min", "0:00 h" read like nothing was played)
function UI_playTime(sec) {
  const m = Math.max(0, Math.floor(UI_num(sec) / 60)), h = Math.floor(m / 60), r = m - h * 60;
  if (m < 1) return '< 1 min';
  return h + (r < 10 ? ':0' : ':') + r + ' h';
}

// v4: the save system's method if it exists (other modules are written in parallel → always guarded)
function UI_saveFn(name) { const s = G.save; return s && typeof s[name] === 'function' ? s : null; }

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
  else if (it.type === 'armor') t = UI_SLOT_LABEL[it.slot] || t;
  return t;
}

// v6: tooltip type line „Episch · Brustpanzer“ — gear always names its rarity, other items only above common
function UI_typeLine(it) {
  const r = UI_rarity(it.id), gear = UI_isGear(it);
  return (gear || r !== 'common' ? (GEAR.RARITY_NAME[r] || '') + ' · ' : '') + UI_typeLabel(it);
}

// Stat rows of an item for tooltips / the recipe detail pane: [label, value, cssClass]. v6: `up` / `gem` of the instance.
function UI_itemRows(it, up = 0, gem = null) {
  const rows = [], t = it.type;
  up = up | 0;
  if (t === 'tool' || t === 'weapon') {
    if (it.tool === 'pick') {
      const tier = GEAR.pickTier(it.id) || 1;
      rows.push(['Abbaustufe', 'Stufe ' + tier + (UI_PICK_TIER[tier] ? ' (' + UI_PICK_TIER[tier] + ')' : ''), 'good']);
    }
    if (it.tool === 'bow') rows.push(['Schaden', 'je nach Pfeil', '']);
    else if (it.dmg > 0) rows.push(['Schaden', String(UI_weaponDmg(it.id, up)), up > 0 ? 'good' : '']);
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
    if (it.mana > 0) rows.push(['Mana', '+' + it.mana, 'mana']);                     // v5: Mana-Met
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
  } else if (t === 'shield' || t === 'armor') {
    UI_statRows(it.id, up, gem, rows);
    if (t === 'shield' && it.stamina > 0) rows.push(['Ausdauer je Block', String(it.stamina), '']);
  } else if (t === 'saddle') {
    const def = CREATURE_DEFS[it.species];
    rows.push(['Reittier', def ? def.name : String(it.species), '']);
    rows.push(['Bindung', 'dauerhaft an das Tier', '']);
  } else if (t === 'barding') {
    const def = CREATURE_DEFS[it.species];
    rows.push(['Schadensminderung', Math.round(UI_num(it.armor) * 100) + ' %', 'good']);
    rows.push(['Reittier', def ? def.name : String(it.species), '']);
  } else if (t === 'gem') {
    const g = GEAR.GEMS[it.id];
    if (g) rows.push(['Gesockelt', UI_esc(g.text), 'good']);
    rows.push(['Sockeln', 'beim Waffenschmied', '']);
  } else if (t === 'staff') {                                                         // v5: rune staffs, socket runes, tomes
    const sd = typeof RUNE_STAFFS !== 'undefined' ? RUNE_STAFFS[it.id] : null;
    rows.push(['Sockel', String(sd ? sd.sockets : Math.max(1, it.sockets | 0)), '']);
    if (sd && Array.isArray(sd.fx)) for (let i = 0; i < sd.fx.length; i++) rows.push([UI_esc(sd.fx[i].t || 'Wirkung'), UI_fxText({ v: sd.fx[i].v, u: sd.fx[i].u }), 'good']);
  } else if (t === 'rune') {
    const rd = typeof SOCKET_RUNES !== 'undefined' ? SOCKET_RUNES[it.id] : null;
    if (rd && Array.isArray(rd.fx)) for (let i = 0; i < rd.fx.length; i++) rows.push([UI_esc(rd.fx[i].t || 'Wirkung'), UI_fxText({ v: rd.fx[i].v, u: rd.fx[i].u }), 'good']);
    rows.push(['Sockeln', 'beim Runen-Gelehrten', '']);
  } else if (t === 'tome') {
    rows.push(['Verwendung', 'Zauber-Rang steigern', 'good']);
  }
  // v6: weapon gems (Waffenschaden …), upgrade line and socket state (armour / shields already list their stats above)
  if (t === 'weapon') {
    UI_statRows(it.id, up, gem, rows, true);
  }
  if (up > 0 && GEAR.upgradable(it.id)) rows.push(['Aufwertung', '+' + up + ' (+' + Math.round(GEAR.UP_PCT * up * 100) + ' %)', 'good']);
  if (GEAR.socketable(it.id)) {
    const g = gem && GEAR.GEMS[gem] ? GEAR.GEMS[gem] : null;
    rows.push(['Sockel', g ? '<i class="gem-dot" style="--gc:' + g.color + '"></i>' + UI_esc(itemName(gem)) + ' – ' + UI_esc(String(g.text).replace(/\s*\([^)]*\)\s*$/, '')) : 'leer', g ? 'good' : 'dim']);
  }
  if (TAME_FOOD.herb[it.id] > 0) rows.push(['Zähmfutter', 'Pflanzenfresser +' + TAME_FOOD.herb[it.id], 'good']);
  if (TAME_FOOD.meat[it.id] > 0) rows.push(['Zähmfutter', 'Fleischfresser +' + TAME_FOOD.meat[it.id], 'good']);
  return rows;
}

// ── v6 (§23.17): gear helpers (rarity, instance stats, compare). Never per frame (tooltips / views only). ───────
const UI_ST_A = {}, UI_ST_B = {};         // scratch GEAR.itemStats objects
// final fix: scratch loadout of the „what if“ compare (equip ids, meta, two GEAR.compute results) — tooltips only
const UI_WI_EQ = {}, UI_WI_META = {}, UI_WI_A = {}, UI_WI_B = {};
const UI_PICK_TIER = ['', 'Stein', 'Bronze', 'Eisen', 'Stahl'];
const UI_RARITY_CLS = { common: 'r-common', rare: 'r-rare', epic: 'r-epic', legendary: 'r-legendary' };

function UI_rarity(id) { return typeof GEAR !== 'undefined' && GEAR && typeof GEAR.rarity === 'function' ? GEAR.rarity(id) : 'common'; }
function UI_isGear(it) { return !!it && (it.type === 'armor' || it.type === 'shield' || it.type === 'weapon' || it.type === 'barding' || it.type === 'saddle' || (it.type === 'tool' && it.tool === 'pick')); }
// „Stahlhelm +2“ (escaped)
function UI_instName(id, up) { return UI_esc(itemName(id)) + ((up | 0) > 0 ? ' +' + (up | 0) : ''); }
// weapon damage incl. upgrade (rounded)
function UI_weaponDmg(id, up) {
  const it = ITEMS[id];
  if (!it) return 0;
  if (it.type !== 'weapon') return Math.round(UI_num(it.dmg));
  return Math.round(UI_num(GEAR.itemStats(id, up | 0, null, UI_ST_B).weaponDmg, UI_num(it.dmg)));
}
// final fix: weapon damage incl. upgrade AND a socketed gem's weapon-damage bonus (ruby +10 %) — compare rows
function UI_weaponDmgGem(id, up, gem) {
  const it = ITEMS[id];
  if (!it) return 0;
  const raw = it.type === 'weapon' ? UI_num(GEAR.itemStats(id, up | 0, null, UI_ST_B).weaponDmg, UI_num(it.dmg)) : UI_num(it.dmg);
  const G0 = gem && GEAR.GEMS && GEAR.GEMS[gem] ? GEAR.GEMS[gem] : null;
  return Math.round(raw * (1 + (G0 && G0.fx ? UI_num(G0.fx.dmg) : 0)));
}
// value text of one stat: armour / block as plain percent („27 %“), everything else signed via GEAR.fmtStat („+5 %“, „+25“)
function UI_statVal(k, v) {
  if (k === 'armor' || k === 'block') return UI_dec(UI_num(v) * 100, 1) + ' %';
  return typeof GEAR.fmtStat === 'function' ? GEAR.fmtStat(k, v) : String(v);
}
// rows of every non-zero STAT_KEYS value of one instance (Rüstung 27 %, Blocken 84 %, Mana +25, …)
function UI_statRows(id, up, gem, rows, skipArmor) {
  const st = GEAR.itemStats(id, up | 0, gem || null, UI_ST_A), keys = GEAR.STAT_KEYS;
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i], v = UI_num(st[k]);
    if (!v || (skipArmor && (k === 'armor' || k === 'block'))) continue;
    const better = (GEAR.STAT_BETTER[k] || 1) * v > 0;
    rows.push([UI_esc(GEAR.STAT_LABEL[k] || k), UI_statVal(k, v), better ? 'good' : 'bad']);
  }
  return rows;
}
// „(+3 %)“ / „(−2 %)“ delta chip of a compare row; '' when equal
function UI_deltaHTML(k, d) {
  if (Math.abs(d) < 1e-6) return '';
  const better = (GEAR.STAT_BETTER[k] || 1) * d > 0;
  let txt;
  if (k === 'armor' || k === 'block') { const n = Math.round(d * 1000) / 10; txt = (n > 0 ? '+' : '−') + UI_dec(Math.abs(n), 1) + ' %'; }
  else txt = GEAR.fmtStat(k, d);
  return ' <em class="' + (better ? 'tt-up' : 'tt-down') + '">(' + txt + ')</em>';
}

// first barding item id for a species ('' = none) — table built once
let UI_BARDING = null;
function UI_bardingFor(species) {
  if (!UI_BARDING) {
    UI_BARDING = {};
    for (const id in ITEMS) if (ITEMS[id] && ITEMS[id].type === 'barding' && ITEMS[id].species && !UI_BARDING[ITEMS[id].species]) UI_BARDING[ITEMS[id].species] = id;
  }
  return species && Object.prototype.hasOwnProperty.call(UI_BARDING, species) ? UI_BARDING[species] : '';
}

// plain-number delta chip: better = +1 (higher is better) / −1 (lower is better)
function UI_deltaNum(d, better, unit, digits) {
  const f = Math.pow(10, digits | 0), n = Math.round(d * f) / f;
  if (!n) return '';
  return ' <em class="' + (n * better > 0 ? 'tt-up' : 'tt-down') + '">(' + (n > 0 ? '+' : '−') + UI_dec(Math.abs(n), digits | 0) + (unit || '') + ')</em>';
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

// ── v5 (§22.16): rune-magic helpers. 65-magic is written in parallel → every call into G.magic is guarded. ────────
function UI_magic() { const m = G.magic; return m && typeof m.rank === 'function' && typeof m.learn === 'function' ? m : null; }
function UI_mfn(name) { const m = G.magic; return m && typeof m[name] === 'function' ? m : null; }
function UI_magicTables() {
  return typeof MAGIC !== 'undefined' && typeof MAGIC_TREES !== 'undefined' && typeof TALENTS !== 'undefined' && typeof SPELLS !== 'undefined';
}
function UI_roman(r) { return UI_ROMAN[Math.max(1, Math.min(4, r | 0)) - 1]; }
function UI_tree(id) {
  if (typeof MAGIC_TREES === 'undefined') return null;
  for (let i = 0; i < MAGIC_TREES.length; i++) if (MAGIC_TREES[i].id === id) return MAGIC_TREES[i];
  return null;
}
// a colour as CSS: '#rrggbb' strings pass, numbers 0xrrggbb are converted
function UI_css(c, def) {
  if (typeof c === 'string' && c) return c;
  if (typeof c === 'number' && c >= 0 && c === c) return '#' + ('000000' + (c | 0).toString(16)).slice(-6);
  return def;
}
function UI_plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }
// One effect entry ({ k, v, t, u, flip }) at `rank`: „+8 % Blitzschaden“, „−0,3 s Abklingzeit Blitzschlag“, „+12 maximales Mana“
function UI_fxText(f, rank = 1) {
  if (!f) return '';
  let v = UI_num(f.v) * rank;
  if (f.flip) v = -v;
  const u = f.u || '', n = u === '%' ? v * 100 : v;
  return (n < 0 ? '−' : '+') + UI_dec(Math.abs(n), 2) + (u === '%' ? ' %' : (u === 's' ? ' s' : (u === 'm' ? ' m' : ''))) + (f.t ? ' ' + f.t : '');
}
function UI_fxList(fx, rank = 1) {
  let s = '';
  if (!Array.isArray(fx)) return s;
  for (let i = 0; i < fx.length; i++) { const t = UI_fxText(fx[i], rank); if (t) s += (s ? ', ' : '') + t; }
  return s;
}
// base value of a spell field at rank r (number or 4-array of core SPELLS) — fallback while G.magic.spellValue is missing
function UI_spellBase(id, key, r) {
  const s = typeof SPELLS !== 'undefined' ? SPELLS[id] : null;
  if (!s) return 0;
  let v = s[key];
  if (key === 'count' && v === undefined) v = s.ravens;
  if (Array.isArray(v)) v = v[Math.max(0, Math.min(v.length - 1, (r | 0) - 1))];
  return UI_num(v);
}
// final value after talents (same code path as the cast) when the magic system offers it
function UI_spellVal(id, key, r) {
  const m = UI_mfn('spellValue');
  if (m) {
    let v;
    try { v = m.spellValue(id, key, r); } catch (err) { v = undefined; }
    if (typeof v === 'number' && v === v && v !== Infinity && v !== -Infinity) return v;
  }
  return UI_spellBase(id, key, r);
}
// [row label, row value, line text] of one spell value
function UI_spellPart(id, key, v) {
  const s = SPELLS[id], elem = s ? s.elem : '';
  switch (key) {
    case 'dmg': {
      const lbl = UI_ELEM_DMG[elem] || 'Schaden', per = id === 'storm' ? ' je Einschlag' : (id === 'blizzard' ? ' je 0,5 s' : (id === 'ravens' ? ' je Rabe' : ''));
      return [lbl + per, String(Math.round(v)), Math.round(v) + ' ' + lbl + per];
    }
    case 'heal': return id === 'ravens' ? ['Heilung je Sekunde', '+' + UI_dec(v, 1), '+' + UI_dec(v, 1) + ' Leben/s'] : ['Heilung', '+' + Math.round(v), '+' + Math.round(v) + ' Leben'];
    case 'absorb': return ['Absorption', String(Math.round(v)), Math.round(v) + ' Absorption'];
    case 'radius': return ['Radius', UI_dec(v, 1) + ' m', UI_dec(v, 1) + ' m Radius'];
    case 'dur': return ['Dauer', UI_dec(v, 1) + ' s', UI_dec(v, 1) + ' s Dauer'];
    case 'range': return ['Reichweite', Math.round(v) + ' m', Math.round(v) + ' m'];
    case 'jumps': return ['Sprünge', String(Math.round(v)), Math.round(v) + ' Sprünge'];
    case 'reflect': return ['Reflexion', Math.round(v * 100) + ' %', Math.round(v * 100) + ' % Reflexion'];
    case 'count': { const w = id === 'ravens' ? 'Raben' : 'Geisterwölfe'; return [w, String(Math.round(v)), Math.round(v) + ' ' + w]; }
    case 'stamina': return ['Ausdauer', '+' + Math.round(v), '+' + Math.round(v) + ' Ausdauer'];
    case 'cost': return ['Manakosten', String(Math.round(v)), Math.round(v) + ' Mana'];
    case 'cd': return ['Abklingzeit', UI_dec(v, 1) + ' s', UI_dec(v, 1) + ' s Abklingzeit'];
    default: return [key, UI_dec(v, 2), UI_dec(v, 2)];
  }
}
// segments of a spell line never break inside („1,2 s Abklingzeit“ stays together; lines wrap only at the „ · “)
function UI_nb(t) { return String(t).replace(/ /g, '\u00a0'); }
// „28 Blitzschaden · 12 Mana · 1,2 s Abklingzeit · 40 m“ (values first, then cost and cooldown, the range last)
function UI_spellLine(id, r) {
  const keys = UI_SPELL_VALS[id] || UI_NONE;
  let s = '', range = '';
  for (let i = 0; i < keys.length; i++) {
    const p = UI_spellPart(id, keys[i], UI_spellVal(id, keys[i], r));
    if (keys[i] === 'range') range = UI_nb(p[2]); else s += (s ? ' · ' : '') + UI_nb(p[2]);
  }
  s += (s ? ' · ' : '') + UI_nb(UI_spellPart(id, 'cost', UI_spellVal(id, 'cost', r))[2]);
  s += ' · ' + UI_nb(UI_spellPart(id, 'cd', UI_spellVal(id, 'cd', r))[2]);
  if (range) s += ' · ' + range;
  return s;
}
// rows [label, value, cls] of a spell at rank r (tooltip)
function UI_spellRows(id, r) {
  const keys = UI_SPELL_VALS[id] || UI_NONE, rows = [];
  for (let i = 0; i < keys.length; i++) { const p = UI_spellPart(id, keys[i], UI_spellVal(id, keys[i], r)); rows.push([UI_esc(p[0]), UI_esc(p[1]), '']); }
  const c = UI_spellPart(id, 'cost', UI_spellVal(id, 'cost', r)), d = UI_spellPart(id, 'cd', UI_spellVal(id, 'cd', r));
  rows.push([c[0], c[1], 'mana'], [d[0], d[1], '']);
  return rows;
}
// what the next rank needs: { tomes, level } | null
function UI_rankReq(next) {
  const R = typeof MAGIC !== 'undefined' && Array.isArray(MAGIC.RANK_REQ) ? MAGIC.RANK_REQ[next] : null;
  return R ? { tomes: Math.max(0, R.tomes | 0), level: Math.max(1, R.level | 0) } : null;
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
    this.els = []; this.icons = []; this.counts = []; this.ups = []; this.gems = [];
    this._ids = new Array(count).fill(null);
    this._n = new Int32Array(count);
    this._up = new Int8Array(count);            // v6: instance diff (= GEAR.instKey fields, compared without building strings)
    this._gem = new Array(count).fill(null);
    this._rc = new Array(count).fill('');       // rarity class shown
    this._shown = count;
    for (let i = 0; i < count; i++) {
      const el = UI_el('div', 'slot');
      el.dataset.inv = key;
      el.dataset.idx = String(offset + i);
      if (keyLabels) el.appendChild(UI_el('span', 'slot-key', String(i + 1)));
      const ic = UI_el('span', 'slot-icon'), cn = UI_el('span', 'slot-count'), up = UI_el('span', 'up'), gm = UI_el('span', 'gem');
      el.appendChild(ic); el.appendChild(cn); el.appendChild(up); el.appendChild(gm);
      host.appendChild(el);
      this.els.push(el); this.icons.push(ic); this.counts.push(cn); this.ups.push(up); this.gems.push(gm);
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
        const rc = id ? UI_RARITY_CLS[UI_rarity(id)] || '' : '';
        if (rc !== this._rc[i]) {
          if (this._rc[i]) this.els[i].classList.remove(this._rc[i]);
          if (rc) this.els[i].classList.add(rc);
          this._rc[i] = rc;
        }
      }
      if (n !== this._n[i]) {
        this._n[i] = n;
        this.counts[i].textContent = n > 1 ? String(n) : '';
      }
      const up = id ? (s.up | 0) : 0, gem = id && s.gem ? s.gem : null;
      if (up !== this._up[i]) {
        this._up[i] = up;
        this.ups[i].textContent = up > 0 ? '+' + up : '';
      }
      if (gem !== this._gem[i]) {
        this._gem[i] = gem;
        const g = gem && GEAR.GEMS[gem] ? GEAR.GEMS[gem] : null;
        this.gems[i].classList.toggle('on', !!g);
        if (g) this.gems[i].style.setProperty('--gc', g.color); else this.gems[i].style.removeProperty('--gc');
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
                                        //   | v4: 'worldmap' | 'ritual' | 'summon'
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
    this._buffs = []; this._buffN = 0; this._buffKey = -1; this._buffAct = []; this._buffCompact = false;
    this._tavBuffRefs = [];

    // v4: save slots / files, world map, ritual, summoning
    this.altar = null;                  // { x, y, z, kind: 'village' | 'piece', piece } of the open ritual view
    this._pauseWhich = 'main';          // 'main' | 'keys' | 'slots'
    this._slotArm = null;               // { act, slot }: armed „Überschreiben?“ / „Wirklich löschen?“ button of the slots view
    this._importCtx = '';               // 'pause' | 'title': who opened the file picker
    this._sens = -1;                    // sensitivity shown in the pause slider
    this._wmT = 0; this._wmShare = -2; this._wmSel = null; this._wmTipKey = ''; this._wmErr = false; this._wmTravel = null;
    this._fade = { phase: 0, t: 0, x: 0, z: 0, yaw: 0 };     // fast-travel fade: 0 off, 1 to black, 2 back
    this._v4T = 0;                      // live refresh timer of the ritual / summon / companion views
    this._dRitual = true; this._dSummon = true;
    this._ritHtml = ''; this._ritRefs = [];
    this._sumSig = ''; this._sumRefs = [];
    this._spiritRefs = []; this._compRest = false;

    // v5: rune magic (tab „Runenmagie“, scholar modal, HUD spell bar)
    this._dMagic = true; this._dScholar = true; this._dSpells = true;
    this._schTab = 'respec';            // 'respec' | 'socket' | 'ranks' | 'dungeons'
    this._respecArm = 0;                // seconds left of an armed „Wirklich zurücksetzen?“
    this._pickSpell = null;             // spell picked in the spell book (click a bar slot to place it)
    this._learnWarn = ''; this._learnWarnT = -1e9;   // final fix: throttle of refused talent clicks (text, performance.now())
    this._dragSpell = null; this._dragBar = -1; this._dragDrop = false; this._dropBar = null;
    this._magMana = null; this._magManaTxt = '';
    this._spRefs = []; this._spOn = null;

    // slot interaction
    this._press = null;                 // { el, key, idx, x, y, shift, drag }
    this._picked = null;                // { key, idx, el } — click-to-move source
    this._dropEl = null;
    this._backdropDown = false;
    this._tipEl = null; this._tipKey = ''; this._tipW = 0; this._tipH = 0;
    this._mx = 0; this._my = 0;

    // v6 (§23.17): gear, drop dialog, loot bag, smith tabs, companion panel, carry weight
    this.bag = null;                    // loot bag of the open 'bag' modal (G.world.bags record)
    this._drop = null;                  // { idx, id, max } of the open drop dialog
    this._eqStatsHtml = '';
    this._smithTab = 'trade';           // 'trade' | 'upgrade' | 'socket'
    this._smithRef = null;              // 'equip:body' | 'inv:12' — piece selected in the upgrade / socket tab
    this._bagSub = '';
    this._comp = null; this._compElem = undefined; this._compStanceK = ''; this._compLvl = -1; this._compName = ''; this._compXpQ = -1;
    this._compCdQ = -1; this._compReady = null; this._compAbOn = null; this._compRide = null;
    this._compStanceEls = null;
    this._wTxt = ''; this._wCls = ''; this._wQ = -1; this._wT = 0; this._dHWeight = true; this._compAb = '';
    this._cursorOn = false;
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
      // v6: companion panel (replaces #hud-mount), carry weight, free-cursor hint, drop dialog
      comp: UI_id('hud-comp'), compIcon: UI_id('hud-comp-icon'), compName: UI_id('hud-comp-name'), compLvl: UI_id('hud-comp-lvl'),
      compElem: UI_id('hud-comp-elem'), compBag: UI_id('hud-comp-bag'), compBars: UI_id('hud-comp-bars'), compXp: UI_id('hud-comp-xp'),
      compAb: UI_id('hud-comp-ability'), compAbName: UI_id('hud-comp-ability-name'), compStance: document.querySelector('#hud-comp .hud-stance'),
      hWeight: UI_id('hud-weight'), hWeightText: UI_id('hud-weight-text'), hWeightFill: UI_id('hud-weight-fill'), cursorHint: UI_id('hud-cursor'),
      drop: UI_id('ui-drop'), dropName: UI_id('ui-drop-name'), dropIco: UI_id('ui-drop-ico'), dropRange: UI_id('ui-drop-range'), dropN: UI_id('ui-drop-n'),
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
        trader: UI_id('view-trader'), tavern: UI_id('view-tavern'), captain: UI_id('view-captain'), quests: UI_id('view-quests'),
        worldmap: UI_id('view-worldmap'), ritual: UI_id('view-ritual'), summon: UI_id('view-summon'),
        magic: UI_id('view-magic'), scholar: UI_id('view-scholar')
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
      tip: UI_id('ui-tip'), drag: UI_id('ui-drag'),
      // v4
      pauseSaves: UI_id('pause-saves'), pauseSens: UI_id('pause-sens'), pauseSensN: UI_id('pause-sens-n'),
      pauseSlots: UI_id('pause-slots'), pauseSlotsList: UI_id('pause-slots-list'), pauseExport: UI_id('pause-export'),
      pauseImport: UI_id('pause-import'), pauseSlotsBack: UI_id('pause-slots-back'), saveFile: UI_id('save-file'), fade: UI_id('ui-fade'),
      startSlots: UI_id('start-slots'), startSlotsList: UI_id('start-slots-list'), startImport: UI_id('start-import'),
      wmFrame: UI_id('worldmap-frame'), wmCanvas: UI_id('worldmap-canvas'), wmTip: UI_id('worldmap-tip'), wmLegend: UI_id('worldmap-legend'),
      wmConfirm: UI_id('worldmap-confirm'), wmConfirmIco: UI_id('worldmap-confirm-ico'), wmConfirmText: UI_id('worldmap-confirm-text'),
      wmConfirmReason: UI_id('worldmap-confirm-reason'), wmGo: UI_id('worldmap-go'), wmCancel: UI_id('worldmap-cancel'),
      wmShare: UI_id('worldmap-share'), wmShareBar: UI_id('worldmap-share-bar'),
      // v5
      spells: UI_id('hud-spells')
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
      mp: mkBar('bar-mp', 'mana', d.bars),                // v5: mana between stamina and hunger (always shown)
      hu: mkBar('bar-hu', 'hunger', d.bars), th: mkBar('bar-th', 'thirst', d.bars),
      mHp: mkBar('bar-hp', 'hp', d.compBars), mSt: mkBar('bar-st', 'stamina', d.compBars)
    };
    // v6: companion panel parts (stance buttons from STANCES, bag icon, xp fill, ability cooldown)
    d.compCd = d.compAb.querySelector('.cd i');
    d.compXpFill = d.compXp.firstElementChild;
    d.compBag.innerHTML = UI_icon('bag');
    d.hWeight.querySelector('.hw-ico').innerHTML = UI_icon('weight');
    this._compStanceEls = {};
    if (typeof STANCES !== 'undefined' && STANCES && Array.isArray(STANCES.ORDER)) {
      let sh = '';
      for (let i = 0; i < STANCES.ORDER.length; i++) {
        const k = STANCES.ORDER[i], S = STANCES[k] || {};
        sh += '<button class="stance" type="button" tabindex="-1" data-stance="' + k + '" style="--stc:' + UI_esc(S.color || '#c9a55a') + '" data-tip="text:' +
          UI_esc((S.name || k) + ' (' + (S.sub || '') + ')|' + (S.desc || '') + ' Taste J wechselt das Verhalten aller Gefährten in der Nähe.') + '">' +
          UI_esc(S.name || k) + '<small>' + UI_esc(S.sub || '') + '</small></button>';
      }
      d.compStance.innerHTML = sh + '<kbd>J</kbd>';
      const bs = d.compStance.querySelectorAll('button.stance');
      for (let i = 0; i < bs.length; i++) this._compStanceEls[bs[i].dataset.stance] = bs[i];
    }

    this._hot = new UI_SlotGrid(d.hotbar, 'h', UI_HOTBAR, 0, true);

    // v5: spell bar (4 slots ↔ keys Z U G Y), shown while a spell is known; DOM touched only on change (_updSpells)
    for (let i = 0; i < UI_SPELL_KEYS.length; i++) {
      const el = UI_el('div', 'spell-slot empty', '<span class="sp-ico"></span><kbd>' + UI_SPELL_KEYS[i] + '</kbd><span class="sp-cost"></span>' +
        '<span class="sp-cd"><i></i></span><span class="sp-cdt"></span><span class="sp-rk"></span>');
      el.dataset.bar = String(i);
      d.spells.appendChild(el);
      this._spRefs.push({ el, ico: el.querySelector('.sp-ico'), cost: el.querySelector('.sp-cost'), cdI: el.querySelector('.sp-cd i'),
        cdt: el.querySelector('.sp-cdt'), rk: el.querySelector('.sp-rk'), spell: undefined, costN: -2, rank: -1, q: -1, cdk: -1, nomana: false, cooling: false });
    }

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
        id: null, src: 0, s: -1, q: -1, total: 1, low: false, used: false, fresh: false, ord: -1 });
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
    // v4: world map legend (static)
    h = '';
    for (let i = 0; i < UI_WM_LEGEND.length; i++) {
      const L = UI_WM_LEGEND[i];
      h += '<div class="wm-leg" data-kind="' + L[0] + '"><span class="ico">' + L[2] + '</span><span>' + L[1] + '</span></div>';
    }
    d.wmLegend.innerHTML = h;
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
      '<button class="vk-btn sm" type="button" data-act="sort" data-tip="text:Sortieren|Ordnet den Rucksack nach Art (die Schnellleiste bleibt, wie sie ist).">Sortieren</button>' +
      '<button class="vk-btn sm" type="button" data-act="sort-rarity" data-tip="text:Nach Seltenheit|Legendäres zuerst, dann Episches, Seltenes und Gewöhnliches (die Schnellleiste bleibt).">Seltenheit</button>' +
      '<button class="vk-btn sm drop-btn" type="button" data-act="drop" data-tip="text:Abwerfen|Ziehe einen Stapel hierher oder wähle ihn aus und klicke dann hier. Shift+Rechtsklick auf einen Platz öffnet den Dialog direkt.">Abwerfen</button></div>' +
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
    for (let i = 0; i < es.length; i++) {
      const el = es[i], slot = el.dataset.idx, lb = el.parentNode ? el.parentNode.querySelector('b') : null;
      if (lb && UI_SLOT_LABEL[slot]) lb.textContent = UI_SLOT_LABEL[slot];
      el.appendChild(UI_el('span', 'up'));
      el.appendChild(UI_el('span', 'gem'));
      d.equip[slot] = { el, icon: el.querySelector('.slot-icon'), up: el.querySelector('.up'), gem: el.querySelector('.gem'), key: undefined };
    }

    // chest pane
    d.chestLeft.innerHTML = '<div class="pane-head"><span class="pane-title">Vorratstruhe</span><span class="grow"></span><span class="weight" id="chest-count"></span>' +
      '<button class="vk-btn sm" type="button" data-act="sort-other">Sortieren</button></div>' +
      '<div class="chest-art"><span class="ico">' + UI_icon('chest') + '</span></div>' +
      '<div class="pane-label">Inhalt</div><div class="slots" data-grid="chest"></div>' +
      '<div class="btn-row"><button class="vk-btn sm" type="button" data-act="take-all">Alles nehmen</button>' +
      '<button class="vk-btn sm" type="button" data-act="put-all">Rucksack einlagern</button>' +
      '<button class="vk-btn sm" type="button" data-act="put-similar" data-tip="text:Ähnliches einlagern|Lagert jeden Stapel aus Schnellleiste und Rucksack ein, von dem schon etwas in der Truhe liegt. Werkzeuge und Waffen in der Schnellleiste bleiben bei dir.">Ähnliches einlagern</button></div>';
    d.chestCount = d.chestLeft.querySelector('#chest-count');
    d.chestTitle = d.chestLeft.querySelector('.pane-title');
    d.chestArt = d.chestLeft.querySelector('.chest-art .ico');
    d.chestSimilar = d.chestLeft.querySelector('[data-act="put-similar"]');
    this._chestGrid = new UI_SlotGrid(d.chestLeft.querySelector('[data-grid="chest"]'), 'o', 16, 0, false);

    // companion pane: rebuilt top + persistent slot grid + rebuilt controls
    d.tameLeft.innerHTML = '<div data-part="top"></div><div class="pane-label tame-pack" data-part="label">Inventar</div>' +
      '<div class="slots" data-grid="tame"></div><div class="grow"></div><div data-part="ctl"></div>';
    d.tameTop = d.tameLeft.querySelector('[data-part="top"]');
    d.tameLabel = d.tameLeft.querySelector('[data-part="label"]');
    d.tameCtl = d.tameLeft.querySelector('[data-part="ctl"]');
    d.tameGridEl = d.tameLeft.querySelector('[data-grid="tame"]');
    this._tameGrid = new UI_SlotGrid(d.tameGridEl, 'o', 30, 0, false);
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
    d.comp.addEventListener('click', (e) => this._onCompClick(e));            // v6: stance / saddlebag buttons
    d.hotbar.addEventListener('click', (e) => {
      const s = e.target instanceof Element ? e.target.closest('.slot') : null;
      if (s && G.player && G.input.gameplay()) G.player.selectHotbar(parseInt(s.dataset.idx, 10) || 0);
    });
    d.build.addEventListener('click', (e) => {
      const b = e.target instanceof Element ? e.target.closest('[data-piece]') : null;
      if (b && G.building && G.building.active) G.building.select(b.dataset.piece);
    });
    // v5: HUD spell slots (pointer free) → cast
    d.spells.addEventListener('click', (e) => {
      const s = e.target instanceof Element ? e.target.closest('.spell-slot') : null;
      const m = UI_mfn('castSlot');
      if (s && m && G.input.gameplay()) m.castSlot(parseInt(s.dataset.bar, 10) || 0);
    });

    // modal: clicks, slots, tooltips
    d.close.addEventListener('click', () => this.closeMenus());
    d.modal.addEventListener('click', (e) => this._onModalClick(e));
    d.modal.addEventListener('dblclick', (e) => this._onModalDbl(e));
    d.modal.addEventListener('mousedown', (e) => this._onModalDown(e));
    d.modal.addEventListener('contextmenu', (e) => this._onModalContext(e));
    d.modal.addEventListener('change', (e) => this._onModalChange(e));
    d.modal.addEventListener('keydown', (e) => this._onModalKey(e));
    d.dropRange.addEventListener('input', () => this._dropSync(true));          // v6: drop dialog range ↔ number
    d.dropN.addEventListener('input', () => this._dropSync(false));
    d.modal.addEventListener('focusin', (e) => { if (e.target === this._tipEl) this._hideTip(); });   // rename field: the "Name ändern" hint goes away while typing
    // v5: HTML5 drag & drop spell book → spell bar (and bar slot → bar slot)
    d.modal.addEventListener('dragstart', (e) => this._onDragStart(e));
    d.modal.addEventListener('dragover', (e) => this._onDragOver(e));
    d.modal.addEventListener('dragleave', (e) => this._onDragLeave(e));
    d.modal.addEventListener('drop', (e) => this._onDrop(e));
    d.modal.addEventListener('dragend', () => this._onDragEnd());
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
      this._storeSettings();
    });
    // a focused range input would count as "typing" for the InputManager (Esc would not close the pause menu)
    d.pauseVol.addEventListener('change', () => { d.pauseVol.blur(); this._sfx('ui', 0.7); this._storeSettings(); });
    d.pauseVol.addEventListener('keydown', (e) => { if (e.code === 'Escape') { d.pauseVol.blur(); this.closePause(); } });

    // v4: mouse sensitivity (per machine: G.save.storeSettings(), never inside a save)
    d.pauseSens.addEventListener('input', () => {
      const v = clamp((parseFloat(d.pauseSens.value) || 100) / 100, UI_SENS_MIN, UI_SENS_MAX);
      if (G.input) G.input.sensitivity = v;
      this._syncSensUi(true);
      this._storeSettings();
    });
    d.pauseSens.addEventListener('change', () => { d.pauseSens.blur(); this._sfx('ui', 0.7); this._storeSettings(); });
    d.pauseSens.addEventListener('keydown', (e) => { if (e.code === 'Escape') { d.pauseSens.blur(); this.closePause(); } });

    // v4: save slots & files (pause), slots + import (title), the shared file picker
    d.pauseSaves.addEventListener('click', () => { this._pauseView('slots'); this._sfx('ui', 0.6); });
    d.pauseSlotsBack.addEventListener('click', () => this._pauseView('main'));
    d.pauseSlotsList.addEventListener('click', (e) => this._onSlotClick(e));
    d.pauseExport.addEventListener('click', () => this._exportFile());
    d.pauseImport.addEventListener('click', () => this._pickFile('pause'));
    d.startImport.addEventListener('click', () => this._pickFile('title'));
    d.startSlotsList.addEventListener('click', (e) => {
      const b = e.target instanceof Element ? e.target.closest('button[data-act="start-slot"]') : null;
      if (b && !b.disabled) this._start(true, parseInt(b.dataset.slot, 10) || 0);
    });
    d.saveFile.addEventListener('change', () => this._onFile());

    // v4: world map (hover label, click → travel question)
    d.wmCanvas.addEventListener('mousemove', (e) => this._wmMove(e));
    d.wmCanvas.addEventListener('mouseleave', () => this._wmTipHide());
    d.wmCanvas.addEventListener('click', (e) => this._wmClick(e));

    // death screen
    d.deathBtn.addEventListener('click', () => this._respawn());
  }

  _subscribe() {
    const ev = G.events;
    ev.on('invChanged', (inv) => {
      this._dSlots = true;
      // v6 fix: the saddlebag / pack title carries the live pack weight (DOM write only when the text changes)
      if (this.modal === 'tame' && this.creature && inv === this.creature.inv) this._renderTamePack();
      if (inv === G.inv) {
        this._dHWeight = true;                              // v6: HUD carry weight
        this._dHot = true; this._dCraft = true; this._dBuildCost = true; this._dWeight = true; this._dAmmo = true;
        this._dTrade = true; this._dTavern = true;          // sell list, materials / room of offers (gather quests: 5 Hz check in _updQuests)
        this._dRitual = true;                               // tribute have / need
        this._dMagic = true; this._dScholar = true;          // v5: staffs / runes / tomes in the bag
      }
    });
    ev.on('walletChanged', () => { this._dWallet = true; this._dTrade = true; this._dTavern = true; this._dCaptain = true; this._dQuest = true; this._dRitual = true; this._dScholar = true; });
    ev.on('questsChanged', () => { this._dQuest = true; this._dQuestHud = true; });
    ev.on('buffsChanged', () => { this._dBuffs = true; this._dTavern = true; });
    ev.on('equipChanged', () => { this._dEquip = true; this._dChar = true; this._dTrade = true; this._dWeight = true; });
    // v6: gear cache, smith services, loot bags, companion stances
    ev.on('gearChanged', () => { this._dEquip = true; this._dWeight = true; this._dHWeight = true; });
    ev.on('itemUpgraded', () => { this._dTrade = true; this._dEquip = true; this._dSlots = true; this._dHot = true; });
    ev.on('gemSocketed', () => { this._dTrade = true; this._dEquip = true; this._dSlots = true; this._dHot = true; });
    ev.on('bagsChanged', () => { if (this.modal === 'bag') this._dSlots = true; });
    ev.on('stanceChanged', () => { this._dComp = true; this._dTame = true; this._compStanceK = ''; });
    ev.on('hotbarChanged', () => { this._dHot = true; this._dAmmo = true; });
    ev.on('xpChanged', () => { this._dXp = true; this._dChar = true; this._dEng = true; this._dTabs = true; });
    ev.on('levelUp', () => { this._dXp = true; this._dChar = true; this._dEng = true; this._dCraft = true; this._dTabs = true; this._dMagic = true; this._dScholar = true; });
    ev.on('skillUp', () => { this._dChar = true; });
    ev.on('engramUnlocked', () => { this._dEng = true; this._dCraft = true; this._dBuild = true; this._dTabs = true; this._dXp = true; });
    ev.on('creaturesChanged', () => { this._dComp = true; this._dTame = true; this._dRitual = true; this._dSummon = true; });
    ev.on('elementalsChanged', () => { this._dComp = true; this._dTame = true; this._dRitual = true; this._dSummon = true; this._compElem = undefined; });
    ev.on('tamed', () => { this._dComp = true; this._dTame = true; });
    ev.on('mountChanged', () => { this._dComp = true; });
    ev.on('buildModeChanged', () => { this._dBuild = true; });
    ev.on('structuresChanged', () => { this._dCraft = true; });
    // v5: rune magic
    ev.on('talentsChanged', () => { this._dMagic = true; this._dScholar = true; this._dTabs = true; this._dXp = true; this._dSpells = true; });
    ev.on('spellRankChanged', () => { this._dMagic = true; this._dScholar = true; this._dSpells = true; });
    ev.on('spellBarChanged', () => { this._dMagic = true; this._dSpells = true; });
    ev.on('staffChanged', () => { this._dMagic = true; this._dScholar = true; this._dSpells = true; });
    ev.on('spellCast', (e) => this._spellFlash(e));
    ev.on('playerDied', () => { if (!this.dead) this.showDeath(); });
    ev.on('playerRespawned', () => { if (this.dead) this._hideDeath(); });
    ev.on('loaded', () => {
      this._rumor = '';
      this._dirtyAll();
      this._syncAudioUi(true);
      this._syncSensUi(true);
      if (this.pauseOpen && this._pauseWhich === 'slots') this._renderSlots();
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
    this._dRitual = this._dSummon = true; this._compElem = undefined;
    this._dMagic = this._dScholar = this._dSpells = true; this._buffKey = -1; this._pickSpell = null;
    this._hbSel = -1; this._heldId = null;
    this._tameSig = '';
    this._eqStatsHtml = ''; this._dHWeight = true; this._comp = null; this._compElem = undefined; this._compStanceK = '';   // v6
  }

  _resize() {
    this._w = window.innerWidth || 1280;
    this._h = window.innerHeight || 720;
    this._wmT = 0;                                         // the world map redraws at its new size on the next update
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
    d.startStatus.classList.remove('bad');
    d.start.classList.add('ready');
    this._renderStartSlots();
    this._syncAudioUi(true);                              // the stored sound settings were applied during boot
    this._syncSensUi(true);
  }

  // v4 (§21.3): one button per filled manual slot (1..3) + "load from file", right below the start buttons.
  _renderStartSlots() {
    const d = this._d, s = UI_saveFn('slotInfo');
    let h = '';
    for (let i = 1; s && i <= 3; i++) {
      let info = null;
      try { info = s.slotInfo(i); } catch (err) { info = null; }
      if (!info || info.bad) continue;                     // a damaged slot is not offered (the pause view names the reason)
      const lvl = Math.max(1, Math.round(UI_num(info.level, 1))), day = Math.max(1, Math.round(UI_num(info.day, 1)));
      let tip = typeof SaveFormat !== 'undefined' ? SaveFormat.describe(info) : '';
      const t = UI_num(info.t);
      if (t > 0) { try { tip += (tip ? ' · ' : '') + 'gespeichert ' + new Date(t).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' }); } catch (err) { /* no locale */ } }
      if (UI_num(info.play) > 0) tip += ' · Spielzeit ' + UI_playTime(info.play);
      h += '<button class="vk-btn sm" type="button" data-act="start-slot" data-slot="' + i + '" data-tip="text:Slot ' + i + ' laden|' + UI_esc(tip) + '">' +
        'Slot ' + i + ' · Stufe ' + lvl + ' · Tag ' + day + '</button>';
    }
    d.startSlotsList.innerHTML = h;
    d.startSlots.classList.toggle('has', !!h);
    d.startSlots.classList.remove('ui-hidden');
    d.startImport.disabled = false;
  }

  _startButtons(on) {
    const d = this._d;
    d.btnStart.disabled = !on;
    d.btnContinue.disabled = !on || d.btnContinue.classList.contains('ui-hidden');
    d.startImport.disabled = !on;
    const bs = d.startSlotsList.children;
    for (let i = 0; i < bs.length; i++) bs[i].disabled = !on;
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
      // (§21.2) only the autosave goes; the manual slots survive a new saga
      d.startConfirmText.textContent = 'Die automatische Sicherung' + (this._saveLabel ? ' (' + this._saveLabel + ')' : '') +
        ' wird überschrieben – deine Slots bleiben erhalten. Wirklich neu beginnen?';
    }
    d.startConfirm.classList.toggle('ui-hidden', !show);
    d.btnStart.classList.toggle('ui-hidden', show);
  }

  // load = continue the autosave; slot 1..3 = start from that manual slot (v4)
  _start(load, slot = 0) {
    if (!this.ready || this._starting || G.state.started) return;
    const d = this._d;
    slot = slot >= 1 && slot <= 3 ? slot | 0 : 0;
    this._starting = true;
    this._startConfirm(false);
    this._startButtons(false);
    d.startStatus.classList.remove('bad');
    d.startStatus.textContent = slot ? 'Slot ' + slot + ' wird geladen …' : (load ? 'Die Saga wird fortgesetzt …' : 'Die Segel werden gesetzt …');
    try {
      G.loop.start(slot ? { load: true, slot } : { load: !!load });
    } catch (err) {
      console.error('[UI] start failed:', err);
      this._starting = false;
      this._startButtons(true);
      d.startStatus.textContent = 'Der Start ist fehlgeschlagen – bitte lade die Seite neu.';
    }
  }

  // Title screen keys: K toggles the sound (as the legend says; M is the world map since v4), Esc takes the overwrite question back.
  _startKeys() {
    const inp = G.input, d = this._d;
    if (inp.pressed('KeyK')) { inp.consume('KeyK'); this._toggleMute(true); }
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
    if (this._respecArm > 0) {                            // v5: an armed respec button falls back after 4 s
      this._respecArm -= dt;
      if (this._respecArm <= 0) { this._respecArm = 0; this._dScholar = true; }
    }
    const st = G.state;
    if (!st.started) { if (this.ready) this._startKeys(); return; }
    if (!this._startHidden) this.hideStartScreen();

    this._keys();
    if (this._fade.phase !== 0) this._updFade(dt);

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
      if (this.modal === 'worldmap') { this._wmT -= dt; if (this._wmT <= 0) this._wmDraw(); }
      this._v4T += dt;
      if (this._v4T >= UI_LIVE_V4) { this._v4T = 0; this._liveV4(); }
      if (this.modal !== null) this._renderModal();
    }
    if (slow && this._tipEl && !this._tipEl.isConnected) this._hideTip();
  }

  // Keys owned by the UI (see the ownership table): Tab / KeyI, Escape, KeyK (mute), KeyM (world map), KeyH (elementals)
  // + Digit1..4 inside the summon menu; E closes an open menu.
  _keys() {
    const inp = G.input;
    if (inp.pressed('Escape')) {
      inp.consume('Escape');
      if (this.dead) { /* the death screen only reacts to its button */ }
      else if (this._drop) this._dropClose();             // v6: Escape cancels the drop dialog, the panel stays
      else if (this.modal !== null) {
        if (this.modal === 'worldmap' && this._wmSel) this._wmConfirmHide();   // first Esc takes the travel question back
        else this.closeMenus();
      } else if (this.pauseOpen) {
        if (this._pauseWhich !== 'main') this._pauseView('main');
        else this.closePause();
      } else this.openPause();
    }
    if (this._drop && (inp.pressed('Enter') || inp.pressed('NumpadEnter'))) { inp.consume('Enter'); inp.consume('NumpadEnter'); this._dropOk(); }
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
    if (inp.pressed('KeyK')) { inp.consume('KeyK'); this._toggleMute(false); }
    // v4: M world map, H elementals — not in the pause menu / death screen; ignored while another panel is open
    const free = !this.pauseOpen && !this.dead;
    if (inp.pressed('KeyM')) {
      inp.consume('KeyM');
      if (free) {
        if (this.modal === null) this.openWorldMap();
        else if (this.modal === 'worldmap') this.closeMenus();
      }
    }
    if (inp.pressed('KeyN')) {                             // v6: saddlebags of the shown companion (gate as H)
      inp.consume('KeyN');
      if (free && this.modal === null) this._bagKey();
      else if (free && this.modal === 'tame') this.closeMenus();
    }
    if (inp.pressed('KeyH')) {
      inp.consume('KeyH');
      if (free) {
        if (this.modal === 'summon') this.closeMenus();
        else if (this.modal === null) this.summonKey();
      }
    } else if (this.modal === 'summon') {
      for (let i = 0; i < UI_SUMMON_KEYS.length; i++) {
        if (!inp.pressed(UI_SUMMON_KEYS[i])) continue;
        inp.consume(UI_SUMMON_KEYS[i]);
        this._summonPick(i);
        break;
      }
    }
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
    if (typeof p.mana === 'number') bars.mp.set(p.mana, typeof p.maxMana === 'function' ? p.maxMana() : 100, 0.15);
    else bars.mp.set(100, 100, 0);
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
    this._updSpells();                                    // v5: spell bar (cooldown sweep, mana state)

    // level / xp
    const cr = G.craft;
    if (cr) {
      if (cr.level !== this._level) { this._level = cr.level; d.levelN.textContent = String(cr.level); }
      const xq = Math.round(UI_frac(cr.xp, cr.xpForLevel(cr.level)) * 200) / 200;
      if (xq !== this._xpQ) { this._xpQ = xq; d.xpFill.style.transform = 'scaleX(' + xq + ')'; }
      if (this._dXp) {
        this._dXp = false;
        const pts = (cr.statPoints | 0) + cr.availableEngramCount() + this._talentPts();     // v5: + free rune-talent points
        if (pts !== this._pts) {
          this._pts = pts;
          d.levelPts.textContent = String(pts);
          d.levelPts.classList.toggle('ui-hidden', pts <= 0);
        }
      }
    }

    // v6: companion panel #hud-comp (replaces the v3 mount block) + carry weight + free-cursor hint
    this._updComp(p, slow);
    this._updWeightHud(p, dt);
    const cf = !!G.input.cursorFree;
    if (cf !== this._cursorOn) { this._cursorOn = cf; d.cursorHint.classList.toggle('ui-hidden', !cf); }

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

    const free = G.input.gameplay() && !G.input.locked && !G.input.cursorFree;    // v6: no lock hint while Alt frees the cursor
    if (free) this._unlockT += 0.2; else this._unlockT = 0;
    const hint = free && this._unlockT > 0.7 && this._unlockT < 7;
    if (hint !== this._lockHint) { this._lockHint = hint; d.lockhint.classList.toggle('show', hint); }
  }

  // ── v6 HUD: companion panel (shown companion = G.creatures.activeCompanion(): ridden mount → summoned elemental →
  //    nearest companion). Values per frame from the creature, DOM only on change. ───────────────────────────────
  _updComp(p, slow) {
    const d = this._d, cs = G.creatures, bars = this._bars;
    const c = cs && typeof cs.activeCompanion === 'function' ? cs.activeCompanion() : (p.mount || null);
    const elem = c ? (c.elem || null) : null;
    if (c !== this._comp || elem !== this._compElem) {
      this._comp = c; this._compElem = elem;
      d.comp.classList.toggle('ui-hidden', !c);
      this._compName = ''; this._compLvl = -1; this._compCdQ = -1; this._compReady = null; this._compAbOn = null; this._compStanceK = '';
      this._compXpQ = -1; this._compRide = null;
      if (c) {
        // an elemental shows its form icon / colour / element chip and its ability name from ELEMENTALS
        const f = elem ? UI_form(c.species) : null;
        d.compIcon.innerHTML = UI_icon(f && f.icon ? f.icon : c.species);
        d.comp.classList.toggle('elem', !!f);
        if (f && f.css) d.comp.style.setProperty('--ec', f.css); else d.comp.style.removeProperty('--ec');
        d.compElem.classList.toggle('ui-hidden', !(f && f.elemName));
        d.compElem.textContent = f && f.elemName ? f.elemName : '';
        const A = typeof MOUNT_ABILITIES !== 'undefined' && MOUNT_ABILITIES ? MOUNT_ABILITIES[c.species] : null;
        this._compAb = A && !A.ai ? ((f && f.ability) || A.name || '') : '';
        d.compAbName.textContent = this._compAb;
        d.compBag.classList.toggle('ui-hidden', !c.inv);
      }
    }
    if (!c) return;
    bars.mHp.set(c.hp, c.maxHp, 0.25);
    bars.mSt.set(c.stamina, c.maxStamina, 0);
    const ride = p.mount === c || !!c.rider;
    if (ride !== this._compRide) { this._compRide = ride; d.comp.classList.toggle('ride', ride); }
    const abOn = ride && !!this._compAb;
    if (abOn !== this._compAbOn) { this._compAbOn = abOn; d.compAb.classList.toggle('ui-hidden', !abOn); }
    if (abOn) {
      const cdq = Math.round((1 - clamp(UI_num(c.abilityCooldown), 0, 1)) * 100) / 100;
      if (cdq !== this._compCdQ) { this._compCdQ = cdq; d.compCd.style.transform = 'scaleX(' + cdq + ')'; }
      const rdy = cdq >= 1;
      if (rdy !== this._compReady) { this._compReady = rdy; d.compAb.classList.toggle('ready', rdy); }
    }
    const sk = typeof c.stance === 'string' ? c.stance : 'neutral';
    if (sk !== this._compStanceK && this._compStanceEls) {
      this._compStanceK = sk;
      for (const k in this._compStanceEls) this._compStanceEls[k].classList.toggle('on', k === sk);
    }
    const need = typeof c.xpToNext === 'function' ? UI_num(c.xpToNext()) : 0;
    const xq = need > 0 ? Math.round(UI_frac(c.xp, need) * 200) / 200 : 1;
    if (xq !== this._compXpQ) { this._compXpQ = xq; d.compXpFill.style.transform = 'scaleX(' + xq + ')'; }
    if (slow || this._compLvl < 0) {
      const nm = c.tamed && c.name ? c.name : (c.def ? c.def.name : '');
      if (nm !== this._compName) { this._compName = nm; d.compName.textContent = nm; }
      if (c.level !== this._compLvl) { this._compLvl = c.level; d.compLvl.textContent = 'St. ' + (c.level | 0); }
    }
  }

  // v6 HUD: carry weight „68,5 / 140 kg“ (warn ≥ 80 %, over > 100 %); refreshed on change and 4× per second
  _updWeightHud(p, dt) {
    this._wT -= dt;
    if (!this._dHWeight && this._wT > 0) return;
    this._dHWeight = false; this._wT = 0.25;
    const d = this._d;
    const w = typeof p.weight === 'number' ? p.weight : (typeof p.carryWeight === 'function' ? UI_num(p.carryWeight()) : G.inv.weight());
    const cap = Math.max(1, UI_num(p.attr && p.attr.carry, 120)), r = w / cap;
    const txt = UI_dec(w) + ' / ' + Math.round(cap) + ' kg';
    if (txt !== this._wTxt) { this._wTxt = txt; d.hWeightText.textContent = txt; }
    const q = Math.round(Math.min(1, r) * 200) / 200;
    if (q !== this._wQ) { this._wQ = q; d.hWeightFill.style.transform = 'scaleX(' + q + ')'; }
    const cls = r > 1 ? 'over' : r >= 0.8 ? 'warn' : '';
    if (cls !== this._wCls) {
      if (this._wCls) d.hWeight.classList.remove(this._wCls);
      if (cls) d.hWeight.classList.add(cls);
      this._wCls = cls;
    }
  }

  // v6: KeyN — saddlebags of the shown companion (ridden or within 14 m)
  _bagKey() {
    const cs = G.creatures, p = G.player;
    const c = cs && typeof cs.activeCompanion === 'function' ? cs.activeCompanion() : (p ? p.mount : null);
    let near = false;
    if (c && p && c.pos) near = p.mount === c || !!c.rider || Math.hypot(c.pos.x - p.pos.x, c.pos.z - p.pos.z) <= 14;
    if (!c || !near || !c.inv) { this.notify('Kein Gefährte in der Nähe.', 'warn'); return; }
    this.openTameMenu(c);
  }

  // v6: clicks on the HUD companion panel (stance buttons, bag button) — only while playing (pointer free via Alt / no lock)
  _onCompClick(e) {
    const t = e.target instanceof Element ? e.target : null;
    if (!t || !G.input.gameplay() || this.modal !== null) return;
    const cs = G.creatures;
    const st = t.closest('button.stance');
    if (st && st.dataset.stance) {
      if (cs && typeof cs.commandStance === 'function') cs.commandStance(st.dataset.stance);
      return;
    }
    if (t.closest('#hud-comp-bag')) {
      const c = this._comp;
      if (c && c.inv) this.openTameMenu(c);
    }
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

  // v2 tavern buffs (G.craft) + v5 timed rune-magic effects (G.magic.activeEffects(): Frostschild, Dornen-Aura, …) in one row.
  _updBuffs() {
    const cr = G.craft, pool = this._buffs;
    const craftOk = !!(cr && typeof cr.buffLeft === 'function');
    const mg = G.magic, eff = mg && typeof mg.activeEffects === 'function' ? mg.activeEffects() : null;
    const effOk = Array.isArray(eff);
    // presence key: a bit per known buff + a bit per active effect → keeps the badges right even if an event was missed
    let key = 0;
    if (craftOk) for (let i = 0; i < UI_BUFF_IDS.length; i++) if (cr.buffLeft(UI_BUFF_IDS[i]) > 0) key |= 1 << i;
    if (effOk) for (let i = 0; i < eff.length; i++) { const e = eff[i]; if (e && e.left > 0) key |= (UI_EFFECT_BIT[e.id] || 32) << 8; }
    if (key !== this._buffKey) { this._buffKey = key; this._dBuffs = true; }
    if (this._dBuffs) {
      this._dBuffs = false;
      // v5: a badge keeps its DOM element while its buff / effect lasts (visual order via CSS `order`), so a new badge
      // never makes the others jump to another element and replay their fade-in
      const act = this._buffAct;
      for (let i = 0; i < pool.length; i++) pool[i].used = false;
      act.length = 0;
      const take = (src, id) => {
        for (let i = 0; i < pool.length; i++) { const bd = pool[i]; if (!bd.used && bd.id === id && bd.src === src) { bd.used = true; return bd; } }
        for (let i = 0; i < pool.length; i++) { const bd = pool[i]; if (!bd.used && bd.id === null) { bd.used = true; bd.fresh = true; return bd; } }
        for (let i = 0; i < pool.length; i++) { const bd = pool[i]; if (!bd.used) { bd.used = true; bd.fresh = true; return bd; } }
        return null;
      };
      if (craftOk) {
        const list = this._buffList();
        for (let i = 0; i < list.length && act.length < pool.length; i++) {
          const b = list[i];
          if (!b || !b.id || !(b.left > 0)) continue;
          const bd = take(0, b.id);
          if (!bd) break;
          act.push(bd);
          bd.total = Math.max(1, UI_num(b.total, b.left));
          if (!bd.fresh && bd.id === b.id && bd.src === 0) continue;
          const info = UI_BUFF_INFO[b.id];
          bd.fresh = false; bd.src = 0; bd.id = b.id; bd.s = -1; bd.q = -1; bd.low = false;
          bd.ico.innerHTML = UI_icon(b.icon || ('buff_' + b.id));
          bd.name.textContent = b.name || (info ? info[0] : String(b.id));
          bd.el.style.setProperty('--sc', UI_BUFF_COLOR[b.id] || '#e0c890');
          bd.el.className = 'buff-badge';
        }
      }
      if (effOk) {
        for (let i = 0; i < eff.length && act.length < pool.length; i++) {
          const e = eff[i];
          if (!e || !e.id || !(e.left > 0)) continue;
          const bd = take(1, e.id);
          if (!bd) break;
          act.push(bd);
          bd.total = Math.max(1, UI_num(e.total, e.left));
          if (!bd.fresh && bd.id === e.id && bd.src === 1) continue;
          const sp = typeof SPELLS !== 'undefined' ? SPELLS[e.id] : null;
          bd.fresh = false; bd.src = 1; bd.id = e.id; bd.s = -1; bd.q = -1; bd.low = false;
          bd.ico.innerHTML = UI_icon(e.icon || (sp ? sp.icon : 'spell_' + e.id));
          bd.name.textContent = e.name || (sp ? sp.name : String(e.id));
          bd.el.style.setProperty('--sc', UI_css(e.color, sp ? UI_css(sp.css, '#9fd8ff') : '#9fd8ff'));
          bd.el.className = 'buff-badge magic';
        }
      }
      for (let i = 0; i < pool.length; i++) {
        const bd = pool[i];
        if (!bd.used && bd.id !== null) { bd.el.className = 'buff-badge ui-hidden'; bd.id = null; }
        bd.fresh = false;
      }
      for (let i = 0; i < act.length; i++) if (act[i].ord !== i) { act[i].ord = i; act[i].el.style.order = String(i); }
      this._buffN = act.length;
      // v6 fix: from 5 badges on they shrink to icon + time (name hidden), so the left column stays clear of the quest tracker
      const cmp = act.length >= 5;
      if (cmp !== this._buffCompact) { this._buffCompact = cmp; this._d.buffs.classList.toggle('compact', cmp); }
    }
    const act = this._buffAct;
    for (let i = 0; i < this._buffN; i++) {
      const bd = act[i];
      let left = 0;
      if (bd.src === 1) { for (let k = 0; effOk && k < eff.length; k++) if (eff[k] && eff[k].id === bd.id) { left = UI_num(eff[k].left); break; } }
      else if (craftOk) left = UI_num(cr.buffLeft(bd.id));
      if (!(left > 0)) { this._dBuffs = true; continue; }
      const sec = Math.ceil(left);
      if (sec !== bd.s) { bd.s = sec; bd.time.textContent = UI_clock(sec); }
      const q = Math.round(UI_frac(left, bd.total) * 100) / 100;
      if (q !== bd.q) { bd.q = q; bd.bar.style.transform = 'scaleX(' + q + ')'; }
      const low = left <= (bd.src === 1 ? 5 : 30);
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
    const on = !!(it && it.tool === 'bow') && !p.boat;          // v6: the bow shoots from the saddle too (§23.9) → count shown while riding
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

  // v4: mouse sensitivity slider of the pause menu (30 … 250 → 0.3× … 2.5×)
  _syncSensUi(force) {
    const d = this._d, inp = G.input;
    if (!d || !inp) return;
    const v = clamp(UI_num(inp.sensitivity, 1) || 1, UI_SENS_MIN, UI_SENS_MAX);
    if (!force && v === this._sens) return;
    this._sens = v;
    const pc = Math.round(v * 100);
    if (document.activeElement !== d.pauseSens) d.pauseSens.value = String(pc);
    d.pauseSens.style.setProperty('--v', ((pc - 30) / 2.2).toFixed(1) + '%');
    d.pauseSensN.textContent = UI_factor(v);
  }

  // v4: volume / mute / sensitivity are machine settings (G.save.storeSettings(), §21.2)
  _storeSettings() {
    const s = UI_saveFn('storeSettings');
    if (!s) return;
    try { s.storeSettings(); } catch (err) { /* storage unavailable: the settings simply stay for this session */ }
  }

  _toggleMute(quiet) {
    const a = G.audio;
    if (!a || typeof a.toggleMute !== 'function') return;
    const m = a.toggleMute();
    this._syncAudioUi(true);
    this._storeSettings();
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
    node.txt.textContent = UI_noteShow(text);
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
    // "…!" = crit / knock-out; v4: the elemental crit „Kritisch! <n>“ (60-combat) is big too
    const big = (text.length > 1 && text.charCodeAt(text.length - 1) === 33) || text.startsWith('Kritisch');
    f.el.textContent = text;
    f.el.style.color = color || '#fff';
    f.el.style.opacity = '0';
    // v6 fix: a gem find („Rubin gefunden!“, 60-combat) gets a bigger, outlined text that stays a little longer
    const gem = big && text.endsWith(' gefunden!');
    if (gem) f.life = 1.8;
    f.el.className = gem ? 'ftxt big gem' : (big ? 'ftxt big' : 'ftxt');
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
    d.levelupSub.innerHTML = '+1 Attributspunkt' + (pts > 0 ? ' · +' + pts + ' Engrammpunkte' : '') + ' · +1 Talentpunkt — <kbd>Tab</kbd> öffnet dein Charakter-Menü';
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
  // v6: the smith has the tabs „Handel · Aufwerten · Sockeln“ — opts.tab picks one ('trade' default).
  openTrader(traderId, opts) {
    if (!this._canOpen()) return;
    if (traderId === 'inn') { this.openTavern(); return; }
    if (traderId === 'captain') { this.openCaptain(); return; }
    this._clearCtx();
    this.trader = typeof traderId === 'string' && traderId ? traderId : 'smith';
    const tab = opts && typeof opts === 'object' ? opts.tab : null;
    this._smithTab = tab === 'upgrade' || tab === 'socket' ? tab : 'trade';
    this._smithRef = null;
    this._openModal('trader');
  }

  // v6 (§23.17): loot bag (Shift+E at a bag, kind 11 of the world) — the chest view with the bag's 16 slots.
  openBag(bag) {
    if (!this._canOpen() || !bag || !bag.inv || !Array.isArray(bag.inv.slots)) return;
    this._clearCtx();
    this.bag = bag;
    this._bagSub = '';
    this._openModal('bag');
    this._sfx('bag_open', 0.7);
  }

  // „Zerfällt in 3 Tagen“ / „Zerfällt in 1 Tag“ / „Zerfällt heute“
  _bagSubText() {
    const b = this.bag, w = G.world;
    if (!b) return '';
    const left = Math.max(0, Math.floor(UI_num(b.day) + 3 - UI_num(w && w.day, UI_num(b.day))));
    return left <= 0 ? 'Zerfällt heute' : 'Zerfällt in ' + left + (left === 1 ? ' Tag' : ' Tagen');
  }

  // the open bag is still in the world (removed when emptied / decayed / pushed out by the 48-bag limit)?
  _bagAlive() {
    const b = this.bag, w = G.world;
    if (!b) return false;
    const list = w && Array.isArray(w.bags) ? w.bags : null;
    return !list || list.indexOf(b) >= 0;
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

  // ── v4 modals (CONTRACT §21.4, §21.11) ──────────────────────────────────────────────────────────────────────────
  // World map with fog of war and fast travel (drawn by G.minimap; redrawn every 0.25 s while open).
  openWorldMap() {
    if (!this._canOpen()) return;
    this._clearCtx();
    this._wmSel = null; this._wmShare = -2; this._wmTipKey = '';
    this._wmSerial = (this._wmSerial | 0) + 1;           // a travel confirmed in an earlier map session never fires in this one
    this._openModal('worldmap');
    this._sfx('parchment', 0.8);
    this._wmDraw();
  }

  // Seelen-Ritual at a rune altar: altar = { x, y, z, kind: 'village' | 'piece', piece }.
  openRitual(altar) {
    if (!this._canOpen()) return;
    const a = altar && typeof altar === 'object' ? altar : null, p = G.player;
    this._clearCtx();
    this.altar = {
      x: UI_num(a && a.x, p ? p.pos.x : 0), y: UI_num(a && a.y, p ? p.pos.y : 0), z: UI_num(a && a.z, p ? p.pos.z : 0),
      kind: a && a.kind === 'piece' ? 'piece' : 'village', piece: a && a.piece ? a.piece : null
    };
    this._ritHtml = '';
    this._openModal('ritual');
    this._sfx('rune', 0.5);
  }

  // Choice of the bound elementals (H with two or more of them).
  openSummonMenu() {
    if (!this._canOpen()) return;
    this._clearCtx();
    this._sumSig = '';
    this._openModal('summon');
  }

  // H (§21.6.4): none bound → hint · one summoned → send it back · exactly one bound → summon it · several → choice.
  summonKey() {
    if (!this._inited) return;
    const cs = G.creatures;
    const list = cs && typeof cs.boundElementals === 'function' ? cs.boundElementals() : null;
    if (!list || !list.length) {
      this.notify('Kein Elementar-Gefährte gebunden – vollziehe das Seelen-Ritual an einem Runen-Opferaltar.', 'warn');
      return;
    }
    const cur = typeof cs.summonedElemental === 'function' ? cs.summonedElemental() : null;
    if (cur) { this._elemRes(typeof cs.dismissElemental === 'function' ? cs.dismissElemental(cur) : null); return; }
    if (list.length === 1) { this._elemRes(typeof cs.summonElemental === 'function' ? cs.summonElemental(list[0].id, { mount: true }) : null); return; }
    this.openSummonMenu();
  }

  // v5 (§22.16): the Runen-Gelehrter (E at the scholar → 'respec', E at the rune portal → 'dungeons').
  openScholar(tab = 'respec') {
    if (!this._canOpen()) return;
    let ok = false;
    for (let i = 0; i < UI_SCH_TABS.length; i++) if (UI_SCH_TABS[i][0] === tab) ok = true;
    const again = this.modal === 'scholar';
    this._clearCtx();
    this._schTab = ok ? tab : 'respec';
    this._respecArm = 0;
    this._openModal('scholar');
    if (!again) this._sfx('parchment', 0.6);
  }

  // A refused summon / dismiss / ritual reports its reason.
  _elemRes(res) {
    if (!res) { this.notify('Die Runen schweigen – das ist gerade nicht möglich.', 'warn'); return false; }
    if (res.ok === false) { this.notify(res.reason || 'Nicht möglich', 'warn'); return false; }
    return true;
  }

  // Drops the context of every modal kind (an open* call may replace another kind without closing it first).
  _clearCtx() {
    this.station = null; this.stationPiece = null; this.chest = null; this.creature = null; this.trader = null;
    this.altar = null; this.bag = null;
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
    const kind = this.modal;
    this._closeModal();
    if (kind === 'worldmap') this._sfx('parchment', 0.7); else this._sfx('ui', 0.45);
    const st = G.state;
    if (st.started && !st.paused && !this.dead) G.input.requestLock();
  }

  _canOpen() {
    const st = G.state, p = G.player;
    return this._inited && st.started && !this.pauseOpen && !this.dead && !(p && p.dead);
  }

  _openModal(kind) {
    const d = this._d, fresh = this.modal === null;
    this._cancelDrag(); this._hideTip(); this._setPicked(null); this._dropClose();
    if (kind !== 'bag') this.bag = null;
    this.modal = kind;
    G.state.menuOpen = true;
    if (fresh) {
      this._openFrame = this._frame;
      G.input.exitLock();
      d.modal.classList.remove('ui-hidden');
      if (kind !== 'worldmap') this._sfx('ui', 0.6);       // the map rustles (parchment) instead
    }
    this._foot.length = 0; this._footDirty = false;
    this._layoutModal();
    this._dSlots = this._dEquip = this._dCraft = this._dEng = this._dChar = this._dComp = this._dTame = this._dTabs = this._dWeight = true;
    this._dTrade = this._dTavern = this._dCaptain = this._dQuest = this._dWallet = true;
    this._dRitual = this._dSummon = true; this._v4T = 0;
    this._dMagic = this._dScholar = true;
    this._heavyT = 0;
    this._renderModal();
  }

  // Hides the modal without touching the pointer lock (shared by closeMenus / pause / death).
  _closeModal() {
    if (this.modal === null) return;
    const d = this._d;
    this._cancelDrag(); this._hideTip(); this._setPicked(null); this._dropClose();
    const ae = document.activeElement;
    if (ae && ae !== document.body && d.modal.contains(ae) && typeof ae.blur === 'function') ae.blur();
    this.modal = null; this._view = null;
    this._clearCtx();
    this._clearVillageViews();
    this._tameBars = null; this._tameRefs = null; this._compRefs.length = 0;
    // v4 views
    this._wmConfirmHide(true); this._wmTipHide();
    this._ritRefs.length = 0; this._sumRefs.length = 0; this._spiritRefs.length = 0;
    this._ritHtml = ''; this._sumSig = '';
    if (d.views.ritual.firstChild) d.views.ritual.innerHTML = '';
    if (d.views.summon.firstChild) d.views.summon.innerHTML = '';
    // v5
    if (d.views.scholar.firstChild) d.views.scholar.innerHTML = '';
    this._respecArm = 0; this._pickSpell = null; this._magMana = null; this._dragReset();
    d.modal.classList.remove('map', 'compact');
    d.modal.classList.add('ui-hidden');
    G.state.menuOpen = false;
  }

  _viewOf() {
    if (this.modal === 'menu') return this.tab;
    if (this.modal === 'station') return 'craft';
    if (this.modal === 'bag') return 'chest';             // v6: the loot bag reuses the chest view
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
    d.modal.classList.toggle('map', view === 'worldmap');          // v4: the map panel takes ≈ 96 vw × 92 vh
    d.modal.classList.toggle('compact', view === 'summon');        // v4: small summon choice
    if (menu) for (const k in d.tabEls) d.tabEls[k].classList.toggle('on', k === this.tab);
    const host = d.views[view].querySelector('.pinv-host');
    if (host && d.pinv.parentNode !== host) host.appendChild(d.pinv);
    d.foot.innerHTML = UI_FOOT[this._footKey()] || '';
    if (view === 'chest') {                                // v6: chest vs. loot bag look of the shared view
      const bag = this.modal === 'bag';
      d.chestTitle.textContent = bag ? 'Beutebeutel' : 'Vorratstruhe';
      d.chestArt.innerHTML = UI_icon(bag ? 'bag' : 'chest');
      d.chestLeft.classList.toggle('bag', bag);
      d.chestSimilar.classList.toggle('ui-hidden', bag);
      d.chestLeft.querySelector('[data-act="put-all"]').classList.toggle('ui-hidden', bag);
    }
    this._dHead = true;
  }

  // v6: footer hint set of the open view (loot bag and the smith's service tabs have their own)
  _footKey() {
    if (this.modal === 'bag') return 'bag';
    if (this._view === 'trader' && this.trader === 'smith' && this._smithTab !== 'trade') return 'smith_' + this._smithTab;
    return this._view;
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
    } else if (this.modal === 'bag') {
      icon = 'bag'; main = 'Beutebeutel'; sub = this._bagSub = this._bagSubText();
    } else if (this.modal === 'tame' && this.creature) {
      const c = this.creature, f = c.elem ? UI_form(c.species) : null;
      icon = f && f.icon ? f.icon : c.species; main = c.tamed && c.name ? c.name : c.def.name;
      sub = f ? 'Elementar-Gefährte · ' + f.name + ' · Stufe ' + (c.level | 0) : (c.tamed ? 'Gefährte · Stufe ' + (c.level | 0) : 'Zähmung · Stufe ' + (c.level | 0));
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
    } else if (this.modal === 'worldmap') {
      icon = 'worldmap'; main = 'Weltkarte'; sub = this._wmSubText();
    } else if (this.modal === 'ritual') {
      icon = 'rune_altar'; main = 'Seelen-Ritual'; sub = 'Runen-Opferaltar';
    } else if (this.modal === 'summon') {
      icon = 'summon'; main = 'Elementar-Gefährten'; sub = 'Seelengebunden an deinen Runen-Talisman';
    } else if (this.modal === 'scholar') {
      icon = 'scholar'; main = 'Runen-Gelehrter'; sub = this._scholarInfo().name + ' · Kattegat';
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
    set('magic', this._talentPts());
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
        if (v === 'chest' && this._otherInv()) this._renderChest();
        if (v === 'tame' && this.creature) this._tameGrid.render(this.creature.inv);
        if (this._picked && !this._slotItem(this._picked.key, this._picked.idx)) this._setPicked(null);
      }
      if (this._dWeight) { this._dWeight = false; this._renderWeight(); }
      if (this._dWallet) { this._dWallet = false; this._renderWallet(); }
      if (v === 'inventory' && this._dEquip) { this._dEquip = false; this._renderEquip(); }
      if (v === 'tame' && this._dTame) { this._dTame = false; this._renderTame(); }
      return;
    }
    if (v === 'worldmap') return;                          // drawn by its own 0.25 s timer (_wmDraw)
    if (this._heavyT > 0) return;                          // innerHTML rebuilds: at most ~8 per second (village views: see UI_VILLAGE_GAP)
    // v4 ritual / summon views: rebuilt after events and by the 0.5 s live timer (DOM only touched when something changed)
    if (v === 'ritual') { if (this._dRitual) { this._dRitual = false; this._heavyT = UI_VILLAGE_GAP; this._renderRitual(); } return; }
    if (v === 'summon') { if (this._dSummon) { this._dSummon = false; this._heavyT = UI_VILLAGE_GAP; this._renderSummon(); } return; }
    if (v === 'scholar') { if (this._dScholar) { this._dScholar = false; this._heavyT = UI_VILLAGE_GAP; this._renderScholar(); } return; }
    // v2 village views: rebuilt on the next update after an event (trades, wallet, bag, quest progress, buffs)
    if (v === 'trader') { if (this._dTrade) { this._dTrade = false; this._heavyT = UI_VILLAGE_GAP; this._renderTrader(); } return; }
    if (v === 'tavern') { if (this._dTavern) { this._dTavern = false; this._heavyT = UI_VILLAGE_GAP; this._renderTavern(); } return; }
    if (v === 'captain') { if (this._dCaptain) { this._dCaptain = false; this._heavyT = UI_VILLAGE_GAP; this._renderCaptain(); } return; }
    if (v === 'quests') { if (this._dQuest) { this._dQuest = false; this._heavyT = UI_VILLAGE_GAP; this._renderQuests(); } return; }
    if (v === 'craft' && this._dCraft) { this._dCraft = false; this._heavyT = 0.12; this._renderCraft(); }
    else if (v === 'engrams' && this._dEng) { this._dEng = false; this._heavyT = 0.12; this._renderEngrams(); }
    else if (v === 'character' && this._dChar) { this._dChar = false; this._heavyT = 0.12; this._renderCharacter(); }
    else if (v === 'companions' && this._dComp) { this._dComp = false; this._heavyT = 0.12; this._renderCompanions(); }
    else if (v === 'magic' && this._dMagic && !this._dragSpell) {   // never rebuild under a running HTML5 drag (the source would vanish)
      this._dMagic = false; this._heavyT = 0.12; this._renderMagic(); }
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
    } else if (v === 'chest' && this.modal === 'bag') {   // v6: loot bag — closes when the bag is gone (taken, decayed, pushed out)
      if (!this._bagAlive()) { this.closeMenus(); return; }
      if (this._bagSubText() !== this._bagSub) this._dHead = true;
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
    } else if (v === 'magic') {
      this._liveMagic();
    } else if (v === 'ritual') {
      const a = this.altar, b = G.building, pc = a ? a.piece : null;
      if (!a || (pc && (pc._dead || (b && Array.isArray(b.pieces) && b.pieces.indexOf(pc) < 0)))) { this.closeMenus(); return; }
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
    if (!f.length) { d.foot.innerHTML = UI_FOOT[this._footKey()] || ''; return; }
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
    // v6 (§23.17): 7 slots with rarity, „+N“ badge and gem dot; stats from the gear cache (all pieces, upgrades, gems, set bonuses)
    for (const slot in d.equip) {
      const e = d.equip[slot];
      const s = typeof p.equipItem === 'function' ? p.equipItem(slot) : (p.equip && p.equip[slot] ? { id: p.equip[slot], count: 1 } : null);
      const id = s && ITEMS[s.id] ? s.id : null, up = id ? (s.up | 0) : 0, gem = id && s.gem ? s.gem : null;
      const key = id ? id + ':' + up + ':' + (gem || '') : '';
      if (key === e.key) continue;
      e.key = key;
      e.icon.innerHTML = UI_icon(id || UI_SLOT_GHOST[slot]);
      e.el.classList.toggle('filled', !!id);
      for (const r in UI_RARITY_CLS) e.el.classList.toggle(UI_RARITY_CLS[r], !!id && UI_rarity(id) === r);
      e.up.textContent = up > 0 ? '+' + up : '';
      const g = gem && GEAR.GEMS[gem] ? GEAR.GEMS[gem] : null;
      e.gem.classList.toggle('on', !!g);
      if (g) e.gem.style.setProperty('--gc', g.color); else e.gem.style.removeProperty('--gc');
      if (id) e.el.dataset.tip = 'item:' + id;
      else e.el.dataset.tip = 'text:' + (UI_SLOT_LABEL[slot] || slot) + '|Leer. Klicke im Inventar auf ein passendes Teil (oder Shift+Klick), um es anzulegen.';
    }
    const gear = p.gear && typeof p.gear === 'object' ? p.gear : null, g = (k) => gear ? UI_num(gear[k]) : 0;
    const mg = G.magic;
    const armor = mg && typeof mg.armorMod === 'function' ? UI_num(mg.armorMod(g('armor'))) : Math.min(g('armor'), 0.75);
    const block = g('block');
    const a = p.attr || {}, tipAll = 'Alle angelegten Teile, Aufwertungen, Edelsteine und Set-Boni addieren sich; Rüstung höchstens 75 %.';
    const kv = (icon, label, val, tip, cls) => '<div class="kv' + (cls ? ' ' + cls : '') + '" data-tip="text:' + label + '|' + tip + '"><span class="ico">' + UI_icon(icon) +
      '</span><span>' + label + '</span><b>' + val + '</b></div>';
    const sv = (k) => { const v = g(k); return v ? GEAR.fmtStat(k, v) : '—'; };
    let h =
      kv('armor', 'Rüstung', Math.round(armor * 100) + ' %', 'Verringert erlittenen Schaden. ' + tipAll) +
      kv('round_shield', 'Block', block > 0 ? Math.round(block * 100) + ' %' : '—', 'Rechte Maustaste halten: blockt Angriffe von vorn. Kostet Ausdauer.') +
      kv('cold', 'Kälteschutz', Math.round(Math.min(1, g('cold')) * 100) + ' %', 'Ab 100 % frierst du nicht mehr. Ein Feuer in der Nähe wärmt ebenfalls. ' + tipAll) +
      kv('mana', 'Mana', sv('mana'), 'Zusätzliches maximales Mana aus der Ausrüstung. ' + tipAll) +
      kv('leather_boots', 'Tempo', sv('speed'), 'Laufgeschwindigkeit zu Fuß. ' + tipAll) +
      kv('stamina', 'Ausd.-Regen.', sv('staminaRegen'), 'Ausdauer-Regeneration aus der Ausrüstung. ' + tipAll) +
      kv('melee', 'Nahkampf', Math.round(UI_num(a.melee, 1) * 100 + g('melee') * 100) + ' %', 'Schadensbonus für alle Waffen und Werkzeuge (Attribut + Ausrüstung).') +
      kv('rune_magic', 'Zauber', sv('spellDmg'), 'Zauberschaden aus der Ausrüstung. ' + tipAll) +
      kv('carry', 'Traglast', Math.round(UI_num(a.carry, 120)) + ' kg', 'So viel kannst du tragen, bevor du langsamer wirst. Angelegte Ausrüstung zählt nicht.');
    // active set bonuses (tiers that are on)
    let sets = '';
    const bon = gear && Array.isArray(gear.bonuses) ? gear.bonuses : UI_NONE;
    const cnt = gear && gear.sets ? gear.sets : null;
    for (const key in GEAR.SETS) {
      const S = GEAR.SETS[key];
      let txt = '';
      for (let i = 0; i < bon.length; i++) if (bon[i].set === key && bon[i].on) txt += (txt ? ' · ' : '') + bon[i].text;
      if (!txt) continue;
      const n = cnt ? cnt[key] | 0 : 0;
      sets += '<span class="set-chip" data-tip="text:' + UI_esc(S.name + ' (' + n + '/' + S.members.length + ' angelegt)') + '|' + UI_esc(txt) + '"><b>' + UI_esc(S.name) + ' ' + n + '/' +
        S.members.length + '</b> ' + UI_esc(txt) + '</span>';
    }
    if (sets) h += '<div class="set-row">' + sets + '</div>';
    if (h !== this._eqStatsHtml) { this._eqStatsHtml = h; d.invStats.innerHTML = h; }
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
          '<span class="r-ico ' + (UI_RARITY_CLS[UI_rarity(r.out)] || '') + '">' + UI_icon(r.out) + '</span><div class="r-main"><div class="r-name ' + (UI_RARITY_CLS[UI_rarity(r.out)] || '') + '">' + UI_esc(it.name) + (r.count > 1 ? '<small>×' + r.count + '</small>' : '') + '</div>' + inner + '</div>' +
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
    const rc = UI_RARITY_CLS[UI_rarity(r.out)] || '';
    let h = '<div class="cd-head"><div class="cd-icon ' + rc + '">' + UI_icon(r.out) + '</div><div><div class="cd-name ' + rc + '">' + UI_esc(it.name) + '</div><div class="cd-type">' +
      UI_typeLine(it) + (r.count > 1 ? ' · ergibt ' + r.count : '') + '</div></div></div>';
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
    this._spiritRefs.length = 0;
    // v4: elementals resting in the spirit realm (not in the tamed list while they are not summoned)
    const bound = cs && typeof cs.boundElementals === 'function' ? cs.boundElementals() : UI_NONE;
    let spirits = '';
    this._compRest = false;
    for (let i = 0; i < bound.length; i++) {
      const r = bound[i];
      if (!r || r.summoned) continue;
      const f = UI_form(r.species), rest = UI_num(r.rest), id = UI_esc(r.id);
      if (rest > 0) this._compRest = true;
      const fname = f ? f.name : (UI_FORM_FALLBACK[r.species] || 'Elementar');
      spirits += '<div class="ccard spirit elem" data-sid="' + id + '" style="--ec:' + (f && f.css ? f.css : '#b48cff') + '"><span class="c-ico">' + UI_icon(f && f.icon ? f.icon : r.species) +
        '</span><div class="c-main"><div class="c-name">' + UI_esc(r.name || fname) + '</div><div class="c-sub">' + UI_esc(fname) + ' · Stufe ' + (r.level | 0) + ' · Im Geisterreich</div>' +
        UI_barHTML('bar-hp', UI_frac(r.hp, r.maxHp), Math.ceil(UI_num(r.hp)) + ' / ' + Math.round(UI_num(r.maxHp, 1))) + '</div><div class="c-side"><span class="c-state" data-rest>' +
        (rest > 0 ? 'erholt sich ' + UI_clock(rest) : 'bereit') + '</span><button class="vk-btn sm" type="button" data-act="summon" data-cid="' + id + '"' + (rest > 0 ? ' disabled' : '') +
        ' data-tip="text:Rufen|' + UI_esc(fname) + ' erscheint an deiner Seite. Es kann nur ein Elementar-Gefährte zugleich erscheinen.">Rufen</button></div></div>';
    }
    if ((!list || !list.length) && spirits) {
      d.views.companions.innerHTML = '<div class="comp-list">' + spirits + '</div>';
      this._collectSpiritRefs();
      return;
    }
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
      const f = c.elem ? UI_form(c.species) : null;
      let sub = (f ? f.name : c.def.name) + ' · Stufe ' + (c.level | 0);
      if (f) sub += ' · gerufen';                          // v4: elementals carry no saddle
      else if (c.def.rideable) sub += c.saddled ? ' · Sattel gebunden' : ' · ohne Sattel';
      if (c.rider) sub += ' · geritten';
      let modes = '<div class="modes">';
      for (let m = 0; m < UI_MODES.length; m++) {
        const md = UI_MODES[m];
        modes += '<button class="mode' + (c.mode === md ? ' on' : '') + '" type="button" data-act="mode" data-mode="' + md + '" data-cid="' + c.id + '" data-tip="text:' + UI_MODE_LABEL[md] + '|' +
          (md === 'follow' ? 'Bleibt in deiner Nähe.' : 'Wartet an Ort und Stelle.') + '">' + UI_icon(md) + '</button>';
      }
      modes += '</div>' + this._stanceBtns(c, false);
      const aid = c.armor && ITEMS[c.armor] ? c.armor : null;
      h += '<div class="ccard' + (f ? ' elem" style="--ec:' + (f.css || '#b48cff') : '') + '" data-cid="' + c.id + '"><span class="c-ico">' + UI_icon(f && f.icon ? f.icon : c.species) +
        (aid ? '<span class="c-armor ' + UI_RARITY_CLS[UI_rarity(aid)] + '" data-tip="item:' + aid + '">' + UI_icon(aid) + '</span>' : '') +
        '</span><div class="c-main"><div class="c-name">' + UI_esc(c.name || c.def.name) +
        '</div><div class="c-sub">' + UI_esc(sub) + '</div>' + '<div class="bar bar-hp"><i class="bar-fill" style="transform:scaleX(' + UI_frac(c.hp, c.maxHp).toFixed(3) + ')"></i><b class="bar-txt">' +
        Math.ceil(UI_num(c.hp)) + ' / ' + Math.round(UI_num(c.maxHp, 1)) + '</b></div></div><div class="c-side">' + modes +
        '<button class="vk-btn sm" type="button" data-act="open-tame" data-cid="' + c.id + '"' + (dist <= 14 ? '' : ' disabled') + '>' + (dist <= 14 ? 'Öffnen' : Math.round(dist) + ' m entfernt') + '</button></div></div>';
    }
    h += spirits + '</div>';
    d.views.companions.innerHTML = h;
    const cards = d.views.companions.querySelectorAll('.ccard[data-cid]');
    for (let i = 0; i < cards.length; i++) {
      const c = this._creatureById(cards[i].dataset.cid);
      if (c) this._compRefs.push({ c, fill: cards[i].querySelector('.bar-fill'), txt: cards[i].querySelector('.bar-txt'), btn: cards[i].querySelector('[data-act="open-tame"]'), hp: -1, near: null, dist: -1 });
    }
    this._collectSpiritRefs();
  }

  // v4: live parts of the spirit cards (hp regenerates, rest counts down) — updated in place by _liveV4.
  _collectSpiritRefs() {
    const els = this._d.views.companions.querySelectorAll('.ccard.spirit');
    this._spiritRefs.length = 0;
    for (let i = 0; i < els.length; i++) {
      this._spiritRefs.push({ id: els[i].dataset.sid, fill: els[i].querySelector('.bar-fill'), txt: els[i].querySelector('.bar-txt'),
        state: els[i].querySelector('[data-rest]'), btn: els[i].querySelector('button'), hp: -1, s: -2 });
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
    const inv = this._otherInv();
    if (!inv) return;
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
    const form = c.elem ? UI_form(c.species) : null;           // v4: elemental companion (no saddle, no release)
    const sig = c.id + '|' + c.tamed + '|' + c.saddled + '|' + c.mode + '|' + (c.stance || '') + '|' + (c.armor || '') + '|' + c.name + '|' + c.level + '|' +
      arm + '|' + c.inv.size + '|' + (c.elem || '');
    // never rebuild the header while the player is typing a new name
    const ae = document.activeElement;
    if (sig === this._tameSig) return;
    if (ae && ae.classList && ae.classList.contains('t-input') && d.tameTop.contains(ae)) { this._dTame = true; return; }
    this._tameSig = sig;
    this._dHead = true;

    const food = TAME_FOOD[def.diet] || {};
    let h = '<div class="t-head"><span class="t-ico"' + (form && form.css ? ' style="--ec:' + form.css + '"' : '') + '>' + UI_icon(form && form.icon ? form.icon : c.species) + '</span><div class="t-id">' +
      (wild ? '<div class="t-name">' + UI_esc(def.name) + '</div>'
        : '<input class="t-input" type="text" maxlength="22" spellcheck="false" autocomplete="off" value="' + UI_esc(c.name || def.name) + '" aria-label="Name" data-tip="text:Name ändern|Tippe einen neuen Namen und bestätige mit Enter.">') +
      '<div class="t-sub">' + UI_esc(form ? form.name : def.name) + ' · Stufe ' + (c.level | 0) + ' · ' + (UI_DIET_LABEL[def.diet] || '') + '</div></div>' +
      (form ? '<span class="t-state elem" style="--ec:' + (form.css || '#b48cff') + '">Seelengebunden</span></div><div class="t-bars">'
        : '<span class="t-state' + (wild ? '' : ' tamed') + '">' + (wild ? 'Bewusstlos' : 'Gezähmt') + '</span></div><div class="t-bars">');
    const bar = (key, cls, label) => '<label>' + label + '</label><div class="bar ' + cls + '" data-b="' + key + '"><i class="bar-lag"></i><i class="bar-fill"></i><b class="bar-txt"></b></div>';
    h += bar('hp', 'bar-hp', 'Leben');
    if (!wild) h += bar('st', 'bar-st', 'Ausdauer');
    if (wild) { h += bar('to', 'bar-to', 'Betäubung'); h += bar('ta', 'bar-ta', 'Zähmung'); }
    h += '</div>';
    if (!wild) {
      // v6: XP line „Stufe 7 · 340 / 365 EP“ + thin bar (live in _liveTame)
      h += '<div class="t-xp"><span data-ref="xp"></span><i class="t-xpbar"><i data-ref="xpf"></i></i></div>';
      // v6: gear (bound saddle, armour) + behaviour (movement mode, stance)
      h += '<div class="t-gear">';
      if ((!form || c.saddled) && def.rideable && def.saddle) {
        h += '<div class="t-gslot"><div class="slot' + (c.saddled ? ' filled ' + UI_RARITY_CLS[UI_rarity(def.saddle)] : '') + '" data-inv="s" data-idx="0" data-tip="' +
          (c.saddled ? 'item:' + def.saddle : 'text:Sattelplatz|Benötigt: ' + UI_esc(itemName(def.saddle)) + '. Mit Sattel kannst du aufsitzen. Ein angelegter Sattel bleibt für immer an das Tier gebunden.') +
          '"><span class="slot-icon">' + UI_icon(def.saddle) + '</span></div><b>' + (c.saddled ? 'Gebunden' : 'Sattel') + '</b></div>';
      }
      if (UI_bardingFor(c.species) || c.armor) {
        const aid = c.armor && ITEMS[c.armor] ? c.armor : null;
        h += '<div class="t-gslot"><div class="slot' + (aid ? ' filled ' + UI_RARITY_CLS[UI_rarity(aid)] : '') + '" data-inv="a" data-idx="0" data-tip="' +
          (aid ? 'item:' + aid : 'text:Panzerung|Leer. Ziehe eine passende Reittier-Panzerung (' + UI_esc(itemName(UI_bardingFor(c.species))) + ') hierher oder klicke sie im Inventar an.') +
          '"><span class="slot-icon">' + UI_icon(aid || 'barding') + '</span></div><b>Panzerung</b></div>';
      }
      h += '<div class="t-behave"><div class="modes wide">';
      for (let m = 0; m < UI_MODES.length; m++) {
        const md = UI_MODES[m];
        h += '<button class="mode' + (c.mode === md ? ' on' : '') + '" type="button" data-act="mode" data-mode="' + md + '" data-tip="text:' + UI_MODE_LABEL[md] + '|' +
          (md === 'follow' ? 'Bleibt in deiner Nähe (Taste F schaltet um).' : 'Wartet an Ort und Stelle (Taste F schaltet um).') + '"><span class="ico">' + UI_icon(md) + '</span>' + UI_MODE_LABEL[md] + '</button>';
      }
      h += '</div></div></div>' + this._stanceBtns(c, true);
    } else {
      h += '<div class="t-hint">';
      h += '<span>Frisst:</span>';
      for (const fid in food) {
        h += '<span class="food" data-tip="item:' + fid + '"><span class="ico">' + UI_icon(fid) + '</span>' + UI_esc(itemName(fid)) + ' <b>+' + food[fid] + '</b></span>';
      }
      h += '<span class="food narco" data-tip="item:narco_berries"><span class="ico">' + UI_icon('narco_berries') + '</span>hält bewusstlos</span>' +
        '<span data-ref="eff"></span></div>';
    }
    d.tameTop.innerHTML = h;

    // controls
    let ctl = '<div class="t-ctl">';
    if (wild) {
      ctl += '<span class="t-sub">Lege Futter in sein Inventar. Sinkt die Betäubung auf null, wacht es auf – und der Fortschritt ist verloren.</span>' +
        '<span class="grow"></span><button class="vk-btn sm primary" type="button" data-act="feed">Futter einlegen</button>';
    } else {
      if ((!form || c.saddled) && def.rideable && def.saddle && !c.saddled) {
        ctl += '<button class="vk-btn sm" type="button" data-act="saddle" data-tip="text:Sattel anlegen|Verbraucht ' + UI_esc(itemName(def.saddle)) +
          ' aus deinem Inventar. Der Sattel bleibt für immer an ' + UI_esc(c.name || def.name) + ' gebunden.">Sattel anlegen (dauerhaft)</button>';
      }
      ctl += '<span class="grow"></span>' + (form
        ? '<button class="vk-btn sm" type="button" data-act="dismiss" data-tip="text:Ins Geisterreich schicken|' + UI_esc(form.name) + ' ruht dort und kehrt mit [H] zurück. Seelengebundene Tiere lassen sich nicht freilassen.">Ins Geisterreich schicken</button>'
        : '<button class="vk-btn sm danger" type="button" data-act="release"' + (c.saddled ? ' data-tip="text:Freilassen|Der gebundene Sattel geht dabei verloren. Die Satteltaschen landen in deinem Inventar."' : '') + '>' +
          (arm ? (c.saddled ? 'Wirklich freilassen? Der gebundene Sattel geht verloren.' : 'Wirklich freilassen?') : 'Freilassen') + '</button>');
    }
    ctl += '</div>';
    d.tameCtl.innerHTML = ctl;

    // v6: pack grid up to 30 slots: 10 columns from 25 slots, 8 from 13, else 6
    const n = Math.min(30, c.inv.size);
    d.tameGridEl.style.setProperty('--cols', n >= 25 ? '10' : n >= 13 ? '8' : '6');
    this._tameGrid.setShown(n);
    this._tameGrid.render(c.inv);

    const q = (k) => { const el = d.tameTop.querySelector('[data-b="' + k + '"]'); return el ? new UI_Bar(el, k === 'ta') : null; };
    this._tameBars = { hp: q('hp'), st: q('st'), to: q('to'), ta: q('ta') };
    this._tameRefs = { eff: d.tameTop.querySelector('[data-ref="eff"]'), effV: -1, xp: d.tameTop.querySelector('[data-ref="xp"]'),
      xpf: d.tameTop.querySelector('[data-ref="xpf"]'), xpK: '', packK: '' };
    this._renderTamePack();
    this._liveTame();
  }

  // v6: pack title „Satteltaschen · 16 Plätze · 82 / 320 kg“ (rideables) / „Gepäck · …“; DOM only on change
  _renderTamePack() {
    const c = this.creature, r = this._tameRefs, d = this._d;
    if (!c || !c.inv || !r) return;
    if (!c.tamed) {
      if (r.packK !== 'wild') { r.packK = 'wild'; d.tameLabel.textContent = 'Futter & Narkosebeeren'; }
      return;
    }
    const form = c.elem ? UI_form(c.species) : null;
    const ride = form ? form.rideable !== false : !!c.def.rideable;
    const w = typeof c.inv.weight === 'function' ? UI_num(c.inv.weight()) : 0;
    const cap = typeof c.carry === 'function' ? UI_num(c.carry()) : UI_num(c.def.carry);
    const txt = (ride ? 'Satteltaschen' : 'Gepäck') + ' · ' + c.inv.size + ' Plätze' + (cap > 0 ? ' · ' + UI_dec(w) + ' / ' + Math.round(cap) + ' kg' : '');
    if (txt === r.packK) return;
    r.packK = txt;
    d.tameLabel.textContent = txt;
    d.tameLabel.classList.toggle('over', cap > 0 && w > cap);
  }

  // v6: three stance buttons (tame view: wide with sub line; companions tab: compact chips)
  _stanceBtns(c, wide) {
    if (typeof STANCES === 'undefined' || !STANCES || !Array.isArray(STANCES.ORDER)) return '';
    let h = '<div class="stances' + (wide ? ' wide' : '') + '">';
    for (let i = 0; i < STANCES.ORDER.length; i++) {
      const k = STANCES.ORDER[i], S = STANCES[k] || {};
      h += '<button class="stance' + ((c.stance || 'neutral') === k ? ' on' : '') + '" type="button" data-act="stance" data-stance="' + k + '" data-cid="' + UI_esc(c.id) +
        '" style="--stc:' + UI_esc(S.color || '#c9a55a') + '" data-tip="text:' + UI_esc((S.name || k) + ' (' + (S.sub || '') + ')|' + (S.desc || '')) + '">' +
        (wide ? '<span class="ico">' + UI_icon(S.icon || k) + '</span><span class="st-txt">' + UI_esc(S.name || k) + '<small>' + UI_esc(S.sub || '') + '</small></span>' : UI_esc(S.name || k)) + '</button>';
    }
    return h + '</div>';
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
    if (r && r.xp) {
      const lvl = c.level | 0, xp = Math.floor(UI_num(c.xp)), need = typeof c.xpToNext === 'function' ? Math.round(UI_num(c.xpToNext())) : 0;
      if (lvl !== r.xpL || xp !== r.xpV || need !== r.xpN) {
        r.xpL = lvl; r.xpV = xp; r.xpN = need;
        const max = typeof CRT_MAX_LEVEL !== 'undefined' && lvl >= CRT_MAX_LEVEL;
        r.xp.textContent = 'Stufe ' + lvl + ' · ' + (max || !(need > 0) ? 'Höchststufe' : xp + ' / ' + need + ' EP');
        if (r.xpf) r.xpf.style.transform = 'scaleX(' + (max ? 1 : UI_frac(xp, need)).toFixed(3) + ')';
      }
    }
  }

  _tameAct(act, el) {
    const c = this.creature, cs = G.creatures;
    if (!c || !cs) return;
    if (act === 'saddle') {
      if (c.saddled) cs.unequipSaddle(c); else if (!c.elem) cs.equipSaddle(c);         // a bound saddle never comes off (creatures notify)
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
    const rc = it ? UI_RARITY_CLS[UI_rarity(first)] || '' : '';            // v6: rarity frame / name colour
    let h = '<div class="offer' + (ok ? ' can' : '') + '" data-offer="' + oid + '"><span class="o-ico ' + rc + '"' + (it ? ' data-tip="item:' + UI_esc(first) + '"' : '') + '>' +
      UI_icon(o.icon || first || 'pouch') + '</span><div class="o-main"><div class="o-name ' + rc + '">' + UI_esc(name) +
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
    const smith = tid === 'smith', stab = smith ? this._smithTab : 'trade';
    let h = '<div class="npc-bar">' + this._npcBarHTML(info) + '<div class="npc-say">' + UI_quote(stab === 'trade' ? info.say : UI_SMITH_GREET) + '</div>' + UI_walletHTML(silver) + '</div>';
    if (smith) {                                           // v6: „Handel · Aufwerten · Sockeln“
      h += '<div class="smith-tabs">';
      for (let i = 0; i < UI_SMITH_TABS.length; i++) {
        const k = UI_SMITH_TABS[i][0];
        h += '<button class="smith-tab' + (stab === k ? ' on' : '') + '" type="button" data-act="smith-tab" data-stab="' + k + '"><span class="ico">' + UI_icon(UI_SMITH_TABS[i][2]) +
          '</span>' + UI_SMITH_TABS[i][1] + '</button>';
      }
      h += '</div>';
      if (stab !== 'trade') {
        const ll = view.querySelector('.sm-list'), lt = ll ? ll.scrollTop : 0;
        view.innerHTML = h + this._smithHTML(stab);
        const ll2 = view.querySelector('.sm-list');
        if (ll2 && lt) ll2.scrollTop = lt;
        return;
      }
    }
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
        const rc = UI_RARITY_CLS[UI_rarity(id)] || '';
        const row = '<div class="sell-row' + (have > 0 ? '' : ' none') + '" data-item="' + eid + '"><span class="ico ' + rc + '" data-tip="item:' + eid + '">' + UI_icon(id) +
          '</span><div class="s-main"><div class="s-name ' + rc + '">' + UI_esc(it.name) + '</div><div class="s-have">' + (have > 0 ? 'Im Gepäck: <b>' + have + '</b>' : 'Nicht im Gepäck') +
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

  // ── v6: smith tabs „Aufwerten“ / „Sockeln“ ───────────────────────────────────────────────────────────────────
  _smithTabSet(tab) {
    let ok = false;
    for (let i = 0; i < UI_SMITH_TABS.length; i++) if (UI_SMITH_TABS[i][0] === tab) ok = true;
    if (!ok || tab === this._smithTab) return;
    this._smithTab = tab;
    this._hideTip();
    this._footDirty = true;
    this._dTrade = true; this._heavyT = 0;
    this._sfx('ui', 0.5);
  }

  // every upgradable / socketable piece: worn first, then hotbar + backpack → [{ ref, s, where }]
  _smithItems(kind) {
    const out = [], p = G.player, inv = G.inv;
    const ok = (id) => kind === 'upgrade' ? GEAR.upgradable(id) : GEAR.socketable(id);
    if (p && typeof p.equipItem === 'function') {
      for (let i = 0; i < GEAR.SLOTS.length; i++) {
        const sl = GEAR.SLOTS[i], s = p.equipItem(sl);
        if (s && ITEMS[s.id] && ok(s.id)) out.push({ ref: 'equip:' + sl, s, where: 'Angelegt · ' + (UI_SLOT_LABEL[sl] || sl) });
      }
    }
    if (inv) {
      for (let i = 0; i < inv.size; i++) {
        const s = inv.slots[i];
        if (s && ITEMS[s.id] && ok(s.id)) out.push({ ref: 'inv:' + i, s, where: i < UI_HOTBAR ? 'Schnellleiste ' + (i + 1) : 'Rucksack' });
      }
    }
    return out;
  }

  _smithHTML(tab) {
    const cr = G.craft;
    const live = cr && typeof cr.upgradeInfo === 'function' && typeof cr.socketInfo === 'function';
    if (!live) return '<div class="empty"><div class="ico">' + UI_icon('upgrade') + '</div><h3>Die Esse ist kalt</h3>Heute arbeitet der Schmied nicht. Komm später wieder.</div>';
    const items = this._smithItems(tab);
    let sel = null;
    for (let i = 0; i < items.length; i++) if (items[i].ref === this._smithRef) sel = items[i];
    if (!sel && items.length) { sel = items[0]; this._smithRef = sel.ref; }
    if (!sel) this._smithRef = null;
    let list = '';
    for (let i = 0; i < items.length; i++) {
      const it = items[i], s = it.s, up = s.up | 0, rc = UI_RARITY_CLS[UI_rarity(s.id)] || '';
      const g = s.gem && GEAR.GEMS[s.gem] ? GEAR.GEMS[s.gem] : null;
      list += '<div class="sm-item ' + rc + (it === sel ? ' on' : '') + '" data-act="smith-pick" data-ref="' + it.ref + '"><span class="sm-ico slot filled ' + rc + '">' +
        '<span class="slot-icon">' + UI_icon(s.id) + '</span><span class="up">' + (up > 0 ? '+' + up : '') + '</span><span class="gem' + (g ? ' on" style="--gc:' + g.color : '') + '"></span></span>' +
        '<div class="sm-main"><div class="sm-name ' + rc + '">' + UI_instName(s.id, up) + '</div><div class="sm-where">' + UI_esc(it.where) + '</div></div>' +
        (tab === 'upgrade' ? '<span class="sm-lvl">' + (up >= GEAR.UP_MAX ? 'max' : '+' + up) + '</span>' : (g ? '<i class="gem-dot" style="--gc:' + g.color + '"></i>' : '<em class="sm-empty">leer</em>')) + '</div>';
    }
    const head = (title, hint) => '<div class="trade-head"><h3>' + title + '</h3><span class="line"></span><span class="hint">' + hint + '</span></div>';
    let h = '<div class="trade-cols smith"><div class="trade-col sm-col">' +
      head(tab === 'upgrade' ? 'Ausrüstung' : 'Waffen & Talismane', tab === 'upgrade' ? 'Angelegtes zuerst' : 'Ein Sockel je Stück');
    h += list ? '<div class="sm-list">' + list + '</div>'
      : '<div class="empty sm-none">' + (tab === 'upgrade' ? 'Du trägst nichts bei dir, das sich aufwerten lässt – Rüstungen, Schilde und Waffen mit Material.'
        : 'Du trägst keine Waffe und keinen Talisman bei dir. Nur sie haben einen Sockel.') + '</div>';
    h += '</div><div class="trade-col sm-detail">' + (sel ? (tab === 'upgrade' ? this._smithUpHTML(sel) : this._smithSockHTML(sel))
      : head(tab === 'upgrade' ? 'Aufwerten' : 'Sockeln', '') + '<div class="sm-info">' + (tab === 'upgrade'
        ? 'Jede Stufe (+1 bis +5) stärkt Rüstung bzw. Waffenschaden um 8 % des Grundwerts; Schilde blocken je Stufe 1,5 Punkte mehr. Du bezahlst mit Barren des Grundmaterials und Gold.'
        : 'Ein Edelstein im Sockel wirkt, solange das Stück angelegt ist (Waffen: solange du sie in der Hand hältst). Entfernen ist kostenlos.') + '</div>') + '</div></div>';
    return h;
  }

  _smithUpHTML(sel) {
    const cr = G.craft, info = cr.upgradeInfo(sel.ref) || {};
    const s = sel.s, id = s.id, up = s.up | 0, rc = UI_RARITY_CLS[UI_rarity(id)] || '';
    const maxed = info.code === 'max' || up >= GEAR.UP_MAX, next = info.next;
    let h = '<div class="sm-dhead"><span class="sm-ico big slot filled ' + rc + '" data-tip="item:' + id + '" data-ref="' + UI_esc(sel.ref) + '"><span class="slot-icon">' + UI_icon(id) + '</span></span><div><div class="sm-dname ' + rc + '">' +
      UI_instName(id, up) + '</div><div class="sm-step">' + (maxed ? '+' + up + ' · Höchste Stufe' : '+' + up + ' <i>→</i> <b>+' + next + '</b>') + '</div></div></div>';
    // stat rows before → after
    const B = info.before || {}, A = info.after || B;
    let rows = '';
    const one = (label, k, b, a) => {
      if (!b && !a) return;
      const chg = Math.abs(a - b) > 1e-6;
      rows += '<span>' + label + '</span><b>' + (k ? UI_statVal(k, b) : String(Math.round(b))) + (maxed ? '' : ' <i>→</i> <em class="' + (chg ? 'tt-up' : '') + '">' +
        (k ? UI_statVal(k, a) : String(Math.round(a))) + '</em>') + '</b>';
    };
    one('Schaden', null, UI_num(B.weaponDmg), UI_num(A.weaponDmg));
    const keys = GEAR.STAT_KEYS;
    for (let i = 0; i < keys.length; i++) one(UI_esc(GEAR.STAT_LABEL[keys[i]] || keys[i]), keys[i], UI_num(B[keys[i]]), UI_num(A[keys[i]]));
    if (rows) h += '<div class="tt-rows sm-rows">' + rows + '</div>';
    if (!maxed && info.mat) {
      const miss = info.have < info.n, poor = !(cr.canAfford ? cr.canAfford(info.silver) : UI_silver() >= info.silver);
      h += '<div class="sm-cost"><span class="lbl">Kosten</span><span class="cost-row' + (miss ? ' miss' : ' ok') + '" data-tip="item:' + UI_esc(info.mat) + '"><span class="ico">' + UI_icon(info.mat) +
        '</span><span class="cr-name">' + info.n + '× ' + UI_esc(itemName(info.mat)) + '</span><b>(du hast ' + info.have + ')</b></span>' +
        '<span class="cost-row' + (poor ? ' miss' : ' ok') + '"><span class="ico">' + UI_icon(info.silver >= 100 ? 'gold_coin' : 'hacksilver') + '</span><span class="cr-name">' +
        UI_esc(UI_moneyText(info.silver)) + '</span><b>' + (poor ? '(zu wenig)' : '') + '</b></span></div>';
    }
    const ok = !!info.ok;
    h += '<div class="sm-act"><button class="vk-btn' + (ok ? ' primary' : '') + '" type="button" data-act="smith-upgrade"' + (ok ? '' : ' disabled') +
      (!ok && info.reason ? ' data-tip="text:' + UI_esc(info.reason) + '"' : '') + '>' + (maxed ? 'Höchste Stufe erreicht' : 'Aufwerten (+' + next + ')') + '</button>' +
      (!ok && info.reason && !maxed ? '<div class="sm-reason">' + UI_esc(info.reason) + '</div>' : '') + '</div>';
    return h;
  }

  _smithSockHTML(sel) {
    const cr = G.craft, info = cr.socketInfo(sel.ref) || {};
    const s = sel.s, id = s.id, up = s.up | 0, rc = UI_RARITY_CLS[UI_rarity(id)] || '';
    const g = s.gem && GEAR.GEMS[s.gem] ? GEAR.GEMS[s.gem] : null;
    let h = '<div class="sm-dhead"><span class="sm-ico big slot filled ' + rc + '" data-tip="item:' + id + '" data-ref="' + UI_esc(sel.ref) + '"><span class="slot-icon">' + UI_icon(id) + '</span><span class="up">' + (up > 0 ? '+' + up : '') +
      '</span><span class="gem' + (g ? ' on" style="--gc:' + g.color : '') + '"></span></span><div><div class="sm-dname ' + rc + '">' + UI_instName(id, up) + '</div><div class="sm-step">' +
      (ITEMS[id].type === 'weapon' ? 'Wirkt, solange du die Waffe in der Hand hältst' : 'Wirkt, solange der Talisman angelegt ist') + '</div></div></div>';
    h += '<div class="sm-socket' + (g ? ' full' : '') + '"' + (g ? ' style="--gc:' + g.color + '"' : '') + '><span class="sm-sock-ring">' + (g ? UI_icon(s.gem) : '') + '</span><div><div class="lbl">Sockel</div><b>' +
      (g ? UI_esc(itemName(s.gem)) + ' – ' + UI_esc(g.text) : 'leer') + '</b></div></div>';
    if (g) {
      h += '<div class="sm-act"><button class="vk-btn" type="button" data-act="smith-unsocket" data-tip="text:Edelstein entfernen|Kostenlos. Der Edelstein kommt zurück in dein Gepäck.">Edelstein entfernen</button></div>';
      return h;
    }
    const gems = Array.isArray(info.gems) ? info.gems : UI_NONE;
    if (!gems.length) {
      h += '<div class="sm-info">Du hast keine Edelsteine dabei. Rohe Rubine, Saphire und Smaragde stecken in Silber- und Runenerzadern und in Schatztruhen.</div>';
    } else {
      h += '<div class="sm-gems">';
      for (let i = 0; i < gems.length; i++) {
        const gm = gems[i], G2 = GEAR.GEMS[gm.id], r = cr.socketInfo(sel.ref, gm.id) || {}, ok = !!r.ok;
        h += '<div class="sm-gem"><span class="ico" data-tip="item:' + UI_esc(gm.id) + '">' + UI_icon(gm.id) + '</span><div class="sm-main"><div class="sm-name">' + UI_esc(gm.name || itemName(gm.id)) +
          '</div><div class="sm-where">' + UI_esc(G2 ? G2.text : '') + '</div></div><button class="vk-btn sm' + (ok ? ' primary' : '') + '" type="button" data-act="smith-socket" data-gem="' + UI_esc(gm.id) + '"' +
          (ok ? '' : ' disabled') + (!ok && r.reason ? ' data-tip="text:' + UI_esc(r.reason) + '"' : '') + '>' + UI_esc(gm.name || itemName(gm.id)) + ' einsetzen (×' + (gm.count | 0) + ') · ' +
          UI_esc(UI_moneyText(info.silver)) + '</button></div>';
      }
      h += '</div>';
      if (!info.ok && info.reason && info.code !== 'noGem') h += '<div class="sm-reason">' + UI_esc(info.reason) + '</div>';
    }
    return h;
  }

  _smithDo(kind, gem) {
    const cr = G.craft, ref = this._smithRef;
    if (!cr || !ref) return;
    let r = null;
    if (kind === 'upgrade' && typeof cr.upgrade === 'function') r = cr.upgrade(ref);
    else if (kind === 'socket' && typeof cr.socketGem === 'function') r = cr.socketGem(ref, gem);
    else if (kind === 'unsocket' && typeof cr.unsocketGem === 'function') r = cr.unsocketGem(ref);
    if (!r) { this._deny('Der Schmied hat gerade keine Zeit.'); return; }
    if (!r.ok) { this._sfx('error', 0.6); if (r.reason) this.notify(r.reason, 'warn'); }
    this._dTrade = true; this._heavyT = 0;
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
  // v4: world map + fast travel (§21.4), rune altar ritual and elemental summoning (§21.11)
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  _wmSubText() {
    const mm = G.minimap;
    if (!mm || typeof mm.exploredShare !== 'function') return 'Insel von Valkrym';
    let sh = 0;
    try { sh = UI_num(mm.exploredShare()); } catch (err) { sh = 0; }
    return 'Insel von Valkrym · ' + Math.round(clamp(sh, 0, 1) * 100) + ' % erkundet';
  }

  // Draws the map (G.minimap sizes the backing store itself), the explored share, and keeps an open travel question honest.
  _wmDraw() {
    const d = this._d, mm = G.minimap;
    this._wmT = UI_WM_DRAW;
    if (this.modal !== 'worldmap') return;
    if (mm && typeof mm.drawWorldMap === 'function') {
      try { mm.drawWorldMap(d.wmCanvas); }
      catch (err) { if (!this._wmErr) { this._wmErr = true; console.error('[UI] world map drawing failed:', err); } }
    }
    let share = -1;
    if (mm && typeof mm.exploredShare === 'function') {
      try { share = Math.round(clamp(UI_num(mm.exploredShare()), 0, 1) * 100); } catch (err) { share = -1; }
    }
    if (share !== this._wmShare) {
      this._wmShare = share;
      d.titleSub.textContent = share >= 0 ? 'Insel von Valkrym · ' + share + ' % erkundet' : 'Insel von Valkrym';
      d.wmShare.textContent = share >= 0 ? share + ' %' : '—';
      d.wmShareBar.style.transform = 'scaleX(' + (share >= 0 ? share / 100 : 0).toFixed(3) + ')';
    }
    if (this._wmSel && this._fade.phase === 0) this._wmConfirmState();
  }

  _wmHit(e) {
    const mm = G.minimap, cv = this._d.wmCanvas;
    if (!mm || typeof mm.worldMapHit !== 'function') return null;
    const r = cv.getBoundingClientRect();
    let poi = null;
    try { poi = mm.worldMapHit(cv, e.clientX - r.left, e.clientY - r.top); } catch (err) { poi = null; }
    return poi && typeof poi === 'object' ? poi : null;
  }

  _wmMove(e) {
    if (this.modal !== 'worldmap') return;
    const d = this._d, poi = this._wmHit(e);
    const travel = !!(poi && poi.travel);
    d.wmCanvas.classList.toggle('go', travel);
    if (!poi) { this._wmTipHide(); return; }
    const key = String(poi.kind) + ':' + String(poi.id);
    if (key !== this._wmTipKey) {
      this._wmTipKey = key;
      const p = G.player, tx = travel ? UI_num(poi.travel.x, poi.x) : UI_num(poi.x), tz = travel ? UI_num(poi.travel.z, poi.z) : UI_num(poi.z);
      const dist = p && poi.kind !== 'player' ? Math.round(Math.hypot(tx - p.pos.x, tz - p.pos.z)) : -1;
      d.wmTip.innerHTML = '<b>' + UI_esc(poi.label || '') + '</b>' + (dist >= 0 ? '<span>' + dist + ' m entfernt</span>' : '') +
        (travel ? '<em><kbd>Klick</kbd> Schnellreise</em>' : '');
      d.wmTip.classList.remove('ui-hidden');
    }
    // place beside the cursor, inside the map frame
    const r = d.wmFrame.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    const tw = d.wmTip.offsetWidth, th = d.wmTip.offsetHeight;
    let tx = x + 16, ty = y + 14;
    if (tx + tw > r.width - 6) tx = x - tw - 12;
    if (ty + th > r.height - 6) ty = y - th - 10;
    d.wmTip.style.transform = 'translate3d(' + Math.round(Math.max(4, tx)) + 'px,' + Math.round(Math.max(4, ty)) + 'px,0)';
  }

  _wmTipHide() {
    const d = this._d;
    if (!d || !this._wmTipKey) return;
    this._wmTipKey = '';
    d.wmTip.classList.add('ui-hidden');
    d.wmCanvas.classList.remove('go');
  }

  _wmClick(e) {
    if (this.modal !== 'worldmap' || this._fade.phase !== 0) return;
    const poi = this._wmHit(e);
    if (!poi || !poi.travel) { if (this._wmSel) this._wmConfirmHide(); return; }
    const t = poi.travel;
    this._wmSel = { kind: String(poi.kind), id: String(poi.id), label: String(poi.label || ''),
      x: UI_num(t.x, poi.x), z: UI_num(t.z, poi.z), yaw: typeof t.yaw === 'number' && t.yaw === t.yaw ? t.yaw : undefined };
    const s = this._wmSel, p = G.player, d = this._d;
    const dist = p ? Math.round(Math.hypot(s.x - p.pos.x, s.z - p.pos.z)) : 0;
    // the distance never breaks apart („(464“ / „m)“): own nowrap span, textContent stays „… (464 m)“
    d.wmConfirmText.innerHTML = UI_esc(s.kind === 'bed' ? 'Schnellreise zum Bett?'
      : s.kind === 'home' ? 'Schnellreise zum Bett (Zuhause)?'
        : 'Schnellreise nach ' + (s.label || 'dorthin') + '?') + ' <span class="nowrap">(' + dist + ' m)</span>';
    d.wmConfirmIco.innerHTML = UI_icon(s.kind === 'bed' || s.kind === 'home' ? 'bed' : 'travel');
    this._wmConfirmState();
    this._wmTipHide();
    // the question must not cover its target: southern half → show it at the top edge of the map
    d.wmConfirm.classList.toggle('top', UI_num(poi.cy) > d.wmFrame.clientHeight * 0.5);
    d.wmConfirm.classList.remove('ui-hidden');
    this._sfx('ui', 0.5);
  }

  // Go button + reason line from G.player.canFastTravel() (re-checked at every redraw while the question is open).
  _wmConfirmState() {
    const d = this._d, p = G.player;
    const chk = p && typeof p.canFastTravel === 'function' ? p.canFastTravel() : null;
    const ok = !!(chk && chk.ok);
    const reason = ok ? '' : String((chk && chk.reason) || 'Schnellreise ist gerade nicht möglich.');
    if (d.wmGo.disabled !== !ok) d.wmGo.disabled = !ok;
    if (d.wmConfirmReason.textContent !== reason) d.wmConfirmReason.textContent = reason;
    d.wmConfirmReason.classList.toggle('ui-hidden', ok);
  }

  _wmConfirmHide(quiet) {
    if (!this._d) return;
    this._wmSel = null;
    this._d.wmConfirm.classList.add('ui-hidden');
    if (!quiet) this._d.wmGo.disabled = false;
  }

  // "Reisen": re-check, then fade to black (advanced in update, so G.loop.step drives it), travel at full black, fade back.
  _wmGo() {
    const s = this._wmSel, p = G.player, f = this._fade, d = this._d;
    if (!s || !p || f.phase !== 0 || this.modal !== 'worldmap') return;
    const chk = typeof p.canFastTravel === 'function' ? p.canFastTravel() : null;
    if (!chk || !chk.ok) {
      this.notify((chk && chk.reason) || 'Schnellreise ist gerade nicht möglich.', 'warn');
      this._wmConfirmState();
      this._sfx('error', 0.6);
      return;
    }
    f.phase = 1; f.t = 0; f.x = s.x; f.z = s.z; f.yaw = s.yaw; f.serial = this._wmSerial | 0;
    this._wmConfirmHide(true);
    d.fade.style.opacity = '0';
    d.fade.classList.remove('ui-hidden');
  }

  _updFade(dt) {
    const f = this._fade, d = this._d;
    f.t += dt;
    if (f.phase === 1) {
      // the map session that confirmed the travel is gone (Esc / M / death / pause, also M,M = closed and reopened):
      // cancel the travel and fade back at once from the current darkness (no pointless black-out)
      const live = this.modal === 'worldmap' && (this._wmSerial | 0) === (f.serial | 0) && !this.pauseOpen && !this.dead;
      if (!live) {
        const k0 = f.t - dt >= UI_FADE_T ? 1 : Math.max(0, (f.t - dt) / UI_FADE_T);
        f.phase = 2; f.t = (1 - k0) * UI_FADE_T;
        d.fade.style.opacity = k0.toFixed(3);
        return;
      }
      const k = f.t >= UI_FADE_T ? 1 : f.t / UI_FADE_T;
      d.fade.style.opacity = k.toFixed(3);
      if (k < 1) return;
      // full black: travel (the map session is still the one that confirmed it, see above)
      if (live) {
        const p = G.player;
        let ok = false;
        try { ok = !!(p && typeof p.fastTravel === 'function' && (f.yaw === undefined ? p.fastTravel(f.x, f.z) : p.fastTravel(f.x, f.z, f.yaw))); }
        catch (err) { console.error('[UI] fast travel failed:', err); ok = false; }
        if (ok) this.closeMenus();
        else if (p && typeof p.canFastTravel === 'function') {
          const chk = p.canFastTravel();
          if (chk && !chk.ok) this.notify(chk.reason, 'warn');    // (no free spot: the player module reports that itself)
        }
      }
      f.phase = 2; f.t = 0;
    } else if (f.phase === 2) {
      const k = f.t >= UI_FADE_T ? 0 : 1 - f.t / UI_FADE_T;
      d.fade.style.opacity = k.toFixed(3);
      if (k > 0) return;
      f.phase = 0; f.t = 0;
      d.fade.classList.add('ui-hidden');
    }
  }

  // 0.5 s: live parts of the ritual / summon views and the spirit cards of the companions tab.
  _liveV4() {
    const v = this._view;
    if (v === 'ritual') this._dRitual = true;
    else if (v === 'summon') this._dSummon = true;
    else if (v === 'companions' && this._spiritRefs.length) this._liveSpirits();
  }

  _boundById(id) {
    const cs = G.creatures, list = cs && typeof cs.boundElementals === 'function' ? cs.boundElementals() : UI_NONE;
    for (let i = 0; i < list.length; i++) if (list[i] && String(list[i].id) === String(id)) return list[i];
    return null;
  }

  _liveSpirits() {
    const cs = G.creatures, list = cs && typeof cs.boundElementals === 'function' ? cs.boundElementals() : UI_NONE, refs = this._spiritRefs;
    for (let i = 0; i < refs.length; i++) {
      const r = refs[i];
      let rec = null;
      for (let k = 0; k < list.length; k++) if (list[k] && String(list[k].id) === r.id) { rec = list[k]; break; }
      if (!rec || rec.summoned) { this._dComp = true; return; }       // summoned / gone → the card list changes
      const hp = Math.ceil(UI_num(rec.hp));
      if (hp !== r.hp && r.fill) {
        r.hp = hp;
        r.fill.style.transform = 'scaleX(' + UI_frac(rec.hp, rec.maxHp).toFixed(3) + ')';
        if (r.txt) r.txt.textContent = hp + ' / ' + Math.round(UI_num(rec.maxHp, 1));
      }
      const rest = UI_num(rec.rest), sec = rest > 0 ? Math.ceil(rest) : 0;
      if (sec !== r.s) {
        r.s = sec;
        if (r.state) r.state.textContent = sec > 0 ? 'erholt sich ' + UI_clock(sec) : 'bereit';
        if (r.btn) r.btn.disabled = sec > 0;
      }
    }
  }

  // summon / dismiss from the summon menu, the companions tab or the companion view
  _elemAct(act, cid) {
    const cs = G.creatures;
    const from = this.modal;
    if (!cs) return;
    let res = null;
    if (act === 'summon') {
      const rec = cid !== undefined ? this._boundById(cid) : null;
      if (!rec) return;
      res = typeof cs.summonElemental === 'function' ? cs.summonElemental(rec.id, { mount: true }) : null;   // v6: auto-mount
    } else {
      let c = from === 'tame' && cid === undefined ? this.creature : null;
      if (!c) {
        const cur = typeof cs.summonedElemental === 'function' ? cs.summonedElemental() : null;
        if (cur && (cid === undefined || String(cur.id) === String(cid))) c = cur;
        else if (cid !== undefined) c = this._creatureById(cid);
      }
      if (!c) return;
      res = typeof cs.dismissElemental === 'function' ? cs.dismissElemental(c) : null;
    }
    const ok = !!(res && res.ok);
    if (from === 'summon' || (from === 'tame' && act === 'dismiss' && ok)) this.closeMenus();      // choosing closes the menu
    else { this._dComp = true; this._dTame = true; }
    this._elemRes(res);
  }

  // Digit1..4 in the summon menu: the button of card n (Rufen / Zurückschicken)
  _summonPick(i) {
    const cs = G.creatures, list = cs && typeof cs.boundElementals === 'function' ? cs.boundElementals() : UI_NONE;
    const r = list[i];
    if (!r) { this._sfx('error', 0.5); return; }
    this._elemAct(r.summoned ? 'dismiss' : 'summon', String(r.id));
  }

  _renderSummon() {
    const view = this._d.views.summon, cs = G.creatures;
    const list = cs && typeof cs.boundElementals === 'function' ? cs.boundElementals() : UI_NONE;
    // signature without the live numbers (hp, rest seconds): those are written in place, so buttons survive a refresh
    let sig = '';
    for (let i = 0; i < list.length; i++) { const r = list[i]; if (r) sig += r.id + '|' + r.summoned + '|' + (UI_num(r.rest) > 0) + '|' + r.name + '|' + r.level + ';'; }
    if (sig !== this._sumSig || !view.firstChild) {
      this._sumSig = sig;
      let h = '<div class="sm-intro">Die Runen deines Talismans glühen. Wen rufst du aus dem Geisterreich?</div><div class="sm-cards">';
      for (let i = 0; i < list.length; i++) {
        const r = list[i];
        if (!r) continue;
        const f = UI_form(r.species), id = UI_esc(r.id), rest = UI_num(r.rest), fname = f ? f.name : (UI_FORM_FALLBACK[r.species] || 'Elementar');
        h += '<div class="summon-card' + (r.summoned ? ' on' : (rest > 0 ? ' rest' : '')) + '" data-cid="' + id + '" style="--ec:' + (f && f.css ? f.css : '#b48cff') + '">' +
          '<span class="sc-num">' + (i < 10 ? '<kbd>' + ((i + 1) % 10) + '</kbd>' : '') + '</span><span class="sc-ico">' + UI_icon(f && f.icon ? f.icon : r.species) + '</span>' +
          '<div class="sc-main"><div class="sc-name">' + UI_esc(r.name || fname) + '</div><div class="sc-sub">' + UI_esc(fname) + ' · Stufe ' + (r.level | 0) +
          (f && f.ability ? ' · ' + UI_esc(f.ability) : '') + '</div>' + UI_barHTML('bar-hp', UI_frac(r.hp, r.maxHp), Math.ceil(UI_num(r.hp)) + ' / ' + Math.round(UI_num(r.maxHp, 1))) +
          '</div><div class="sc-side"><span class="sc-state">' + (r.summoned ? 'gerufen' : (rest > 0 ? 'erholt sich ' + UI_clock(rest) : 'bereit')) + '</span>' +
          (r.summoned ? '<button class="vk-btn sm" type="button" data-act="dismiss" data-cid="' + id + '">Zurückschicken</button>'
            : '<button class="vk-btn sm primary" type="button" data-act="summon" data-cid="' + id + '"' + (rest > 0 ? ' disabled' : '') + '>Rufen</button>') + '</div></div>';
      }
      if (!list.length) h += '<div class="empty"><div class="ico">' + UI_icon('summon') + '</div><h3>Kein Gefährte gebunden</h3>Vollziehe das Seelen-Ritual an einem Runen-Opferaltar.</div>';
      view.innerHTML = h + '</div>';
      const els = view.querySelectorAll('.summon-card');
      this._sumRefs.length = 0;
      for (let i = 0; i < els.length; i++) {
        this._sumRefs.push({ id: els[i].dataset.cid, fill: els[i].querySelector('.bar-fill'), txt: els[i].querySelector('.bar-txt'), state: els[i].querySelector('.sc-state') });
      }
    }
    // live numbers in place
    const refs = this._sumRefs;
    for (let i = 0; i < refs.length; i++) {
      const ref = refs[i];
      let r = null;
      for (let k = 0; k < list.length; k++) if (list[k] && String(list[k].id) === ref.id) { r = list[k]; break; }
      if (!r) continue;
      const rest = UI_num(r.rest), st = r.summoned ? 'gerufen' : (rest > 0 ? 'erholt sich ' + UI_clock(rest) : 'bereit');
      if (ref.state && ref.state.textContent !== st) ref.state.textContent = st;
      const t = Math.ceil(UI_num(r.hp)) + ' / ' + Math.round(UI_num(r.maxHp, 1));
      if (ref.txt && ref.txt.textContent !== t) { ref.txt.textContent = t; ref.fill.style.transform = 'scaleX(' + UI_frac(r.hp, r.maxHp).toFixed(3) + ')'; }
    }
  }

  // One tribute line: item (have / need) — class ok / miss.
  _tributeRows(cost) {
    let h = '';
    if (!cost) return h;
    const items = cost.items || null;
    if (items) {
      for (const id in items) {
        const need = Math.max(0, Math.round(UI_num(items[id]))), have = G.inv.count(id);
        if (!(need > 0)) continue;
        h += '<div class="cost-row ' + (have >= need ? 'ok' : 'miss') + '" data-item="' + UI_esc(id) + '" data-tip="item:' + UI_esc(id) + '"><span class="ico">' + UI_icon(id) +
          '</span><span class="cr-name">' + UI_esc(itemName(id)) + '</span><b>' + have + '</b><em>/ ' + need + '</em></div>';
      }
    }
    const sv = Math.max(0, Math.round(UI_num(cost.silver)));
    if (sv > 0) {
      const have = UI_silver();
      h += '<div class="cost-row silver ' + (have >= sv ? 'ok' : 'miss') + '" data-item="silver"><span class="ico">' + UI_icon(sv >= 100 ? 'gold_coin' : 'hacksilver') +
        '</span><span class="cr-name">Opfersilber</span><b>' + UI_esc(UI_moneyText(have)) + '</b><em>/ ' + UI_esc(UI_moneyText(sv)) + '</em></div>';
    }
    return h;
  }

  _renderRitual() {
    const view = this._d.views.ritual, cs = G.creatures, a = this.altar;
    let cands = UI_NONE;
    if (a && cs && typeof cs.ritualCandidates === 'function') {
      try { const l = cs.ritualCandidates(a.x, a.z); if (Array.isArray(l)) cands = l; } catch (err) { cands = UI_NONE; }
    }
    let h = '<div class="rt-left"><div class="rt-altar"><span class="ico">' + UI_icon('rune_altar') + '</span></div>' +
      '<div class="rt-lore">„Bring den Göttern Eisen, Fell und Silber dar – und die Seele deines Gefährten verschmilzt mit den Urgewalten. Für immer ist er an deinen Runen-Talisman gebunden.“</div>' +
      '<ol class="rt-steps"><li>Führe ein gezähmtes Tier an den Altar.</li><li>Lege den Tribut bereit.</li><li>Vollziehe das Ritual.</li><li>Rufe es fortan mit <kbd>H</kbd> herbei.</li></ol>' +
      UI_walletHTML(UI_silver()) + '</div><div class="rt-right"><div class="trade-head"><h3>Tiere am Altar</h3><span class="line"></span><span class="hint">höchstens 12 m entfernt</span></div>';
    const refs = [];
    let cards = '';
    for (let i = 0; i < cands.length; i++) {
      const e = cands[i], c = e ? e.creature : null;
      if (!c) continue;
      const f = e.form || UI_form(c.species);
      const cost = (f && f.tribute) || (typeof cs.ritualCost === 'function' ? cs.ritualCost(c.species) : null);
      const ok = !!e.ok, id = UI_esc(c.id);
      refs.push(c);
      const fname = f ? f.name : (UI_FORM_FALLBACK[c.species] || 'Elementar');
      cards += '<div class="ritual-animal' + (ok ? ' ok' : '') + (c.elem ? ' bound' : '') + '" data-cid="' + id + '" style="--ec:' + (f && f.css ? f.css : '#b48cff') + '"><div class="ra-top">' +
        '<span class="ra-ico">' + UI_icon(c.species) + '</span><span class="ra-arrow"></span><span class="ra-ico form">' + UI_icon(f && f.icon ? f.icon : 'summon') + '</span>' +
        '<div class="ra-id"><div class="ra-name">' + UI_esc(c.name || (c.def ? c.def.name : '')) + '</div><div class="ra-sub">' + UI_esc(c.def ? c.def.name : '') + ' · Stufe ' + (c.level | 0) +
        ' <span class="nowrap">→ <b>' + UI_esc(fname) + '</b></span></div></div></div>' +
        (f && f.desc ? '<div class="ra-desc">' + UI_esc(f.desc) + '</div>' : '') +
        (f && f.ability ? '<div class="ra-chips"><span class="chip">Fähigkeit <b>' + UI_esc(f.ability) + '</b></span></div>' : '') +
        // an already bound animal needs no tribute: red have/need rows would read as „something is missing“
        (c.elem ? '<div class="ra-bound">Bereits an deinen Runen-Talisman gebunden.</div>'
          : '<div class="ra-cost"><div class="ra-lbl">Tribut</div>' + this._tributeRows(cost) + '</div>') +
        (ok ? '' : '<div class="ra-reason">' + UI_esc(e.reason || 'Nicht möglich') + '</div>') +
        '<button class="vk-btn sm' + (ok ? ' primary' : '') + '" type="button" data-act="ritual" data-cid="' + id + '"' + (ok ? '' : ' disabled') + '>Seelen-Ritual vollziehen</button></div>';
    }
    if (cards) h += '<div class="rt-list">' + cards + '</div>';
    else {
      h += '<div class="rt-empty"><p>Führe ein gezähmtes Pferd, Wolf, Bär, Mammut, Urzeit-Elch, Säbelzahntiger, Schatten-Panther, Frost-Greif, Eis-Keiler oder einen Fels-Troll zum Altar.</p><div class="rt-forms">';
      for (let i = 0; i < UI_ELEM_SPECIES.length; i++) {
        const sp = UI_ELEM_SPECIES[i], f = UI_form(sp), def = CREATURE_DEFS[sp];
        if (!f) continue;
        h += '<div class="rt-form" style="--ec:' + (f.css || '#b48cff') + '"><span class="ico">' + UI_icon(f.icon || sp) + '</span><div><div class="rf-name">' + UI_esc(f.name) +
          '</div><div class="rf-from">aus ' + UI_esc(def ? def.name : sp) + '</div><div class="rf-desc">' + UI_esc(f.desc || '') + '</div></div></div>';
      }
      h += '</div></div>';
    }
    h += '</div>';
    if (h === this._ritHtml) return;                      // unchanged: keep the DOM (a click must not land on a replaced button)
    const list = view.querySelector('.rt-list'), top = list ? list.scrollTop : 0;
    this._ritHtml = h;
    view.innerHTML = h;
    this._ritRefs = refs;
    const nl = view.querySelector('.rt-list');
    if (nl && top) nl.scrollTop = top;
  }

  _ritual(cid) {
    const cs = G.creatures, a = this.altar;
    if (!cs || typeof cs.performRitual !== 'function' || !a) { this._deny('Die Runen schweigen.'); return; }
    let c = null;
    for (let i = 0; i < this._ritRefs.length; i++) if (String(this._ritRefs[i].id) === String(cid)) { c = this._ritRefs[i]; break; }
    if (!c) return;
    let res = null;
    try { res = cs.performRitual(c, a.x, a.z); } catch (err) { console.error('[UI] ritual failed:', err); res = null; }
    if (res && res.ok) { this.closeMenus(); return; }     // the ritual fx plays at the altar → free view
    this._dRitual = true; this._ritHtml = '';              // (the creature system already played the error sound)
    this._elemRes(res);
  }

  // Chest „Ähnliches einlagern“: every player stack (slots 0..31) whose item already lies in the chest goes in.
  _putSimilar() {
    const chest = this.modal === 'chest' && this.chest ? this.chest.inv : null, inv = G.inv;
    if (!chest) return;
    const ids = {};
    for (let i = 0; i < chest.size; i++) { const s = chest.slots[i]; if (s) ids[s.id] = true; }
    let moved = 0, left = false;
    const hb = inv.hotbarSize > 0 ? inv.hotbarSize : 8;
    for (let i = 0; i < inv.size; i++) {
      const s = inv.slots[i];
      if (!s || !ids[s.id]) continue;
      // the loadout stays: tools and weapons on the hotbar (the axe in hand …) are never stored away
      if (i < hb) { const it = ITEMS[s.id]; if (it && (it.type === 'tool' || it.type === 'weapon')) continue; }
      moved += inv.transferTo(chest, i);
      if (inv.slots[i] && ids[inv.slots[i].id]) left = true;
    }
    if (moved > 0) { this._sfx('pickup', 0.7); this._footNote(moved + (moved === 1 ? ' Gegenstand' : ' Gegenstände') + ' eingelagert', 'item'); }
    if (left) { this._footNote('Kein Platz mehr', 'warn'); if (!moved) this._sfx('error', 0.6); }
    else if (!moved) { this._footNote('Nichts Passendes im Gepäck', 'info'); this._sfx('error', 0.5); }
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // v5 (§22.16): rune magic — tab „Runenmagie“, Runen-Gelehrter, HUD spell bar
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // free rune-talent points (0 while the magic system is missing)
  _talentPts() {
    const m = UI_mfn('pointsAvailable');
    if (!m) return 0;
    const n = UI_num(m.pointsAvailable());
    return n > 0 ? Math.floor(n) : 0;
  }

  _inCombat() { const c = G.combat; return !!(c && typeof c.inCombat === 'function' && c.inCombat()); }

  // „Mana 120 / 120 · 4,0/s“
  _manaText() {
    const p = G.player, m = G.magic;
    const cur = p && typeof p.mana === 'number' ? p.mana : 0;
    const max = p && typeof p.maxMana === 'function' ? p.maxMana() : (m && typeof m.maxMana === 'function' ? m.maxMana() : 100);
    const reg = m && typeof m.manaRegen === 'function' ? UI_num(m.manaRegen(this._inCombat())) : 0;
    return 'Mana ' + (cur > 0 ? Math.ceil(cur - 0.001) : 0) + ' / ' + Math.round(UI_num(max, 100)) + ' · ' + reg.toFixed(1).replace('.', ',') + '/s';
  }

  // 5 Hz while the tab is open: the mana line in place (no rebuild)
  _liveMagic() {
    const el = this._magMana;
    if (!el || !el.isConnected) return;
    const t = this._manaText();
    if (t !== this._magManaTxt) { this._magManaTxt = t; el.textContent = t; }
  }

  _scholarInfo() {
    const w = G.world, sc = w && w.village && w.village.scholar ? w.village.scholar : null;
    return { name: String((sc && sc.name) || 'Eyvind Runenseher'), title: String((sc && sc.title) || 'Runen-Gelehrter') };
  }

  // ── HUD spell bar (per frame; DOM only on change) ─────────────────────────────────────────────
  _updSpells() {
    const m = G.magic, d = this._d;
    // final fix: hidden in build mode (cast() refuses there; the bar pushed the build panel up towards the crosshair)
    const on = !!(m && typeof m.slotState === 'function' && typeof m.knowsAny === 'function' && m.knowsAny()) &&
      !(G.building && G.building.active);
    if (on !== this._spOn) { this._spOn = on; d.spells.classList.toggle('ui-hidden', !on); this._dSpells = true; }
    if (!on) return;
    const force = this._dSpells;
    this._dSpells = false;
    const refs = this._spRefs;
    for (let i = 0; i < refs.length; i++) {
      const r = refs[i], s = m.slotState(i);
      const id = s && s.spell && typeof SPELLS !== 'undefined' && SPELLS[s.spell] ? s.spell : null;
      if (id !== r.spell || force) {
        if (id !== r.spell) r.ico.innerHTML = id ? UI_icon(SPELLS[id].icon || ('spell_' + id)) : '';
        r.spell = id;
        r.el.classList.toggle('empty', !id);
        if (id) { r.el.dataset.tip = 'spell:' + id; r.el.style.setProperty('--sc', UI_css(SPELLS[id].css, '#9fd8ff')); }
        else { delete r.el.dataset.tip; r.el.style.removeProperty('--sc'); }
        r.costN = -2; r.rank = -1;
      }
      const cost = id ? Math.round(UI_num(s.cost)) : -1;
      if (cost !== r.costN) { r.costN = cost; r.cost.textContent = id ? String(cost) : ''; }
      const rk = id ? (s.rank | 0) : 0;
      if (rk !== r.rank) { r.rank = rk; r.rk.textContent = rk > 1 ? UI_roman(rk) : ''; }
      const cd = id ? Math.max(0, UI_num(s.cd)) : 0, cdMax = id ? UI_num(s.cdMax) : 0;
      const q = cd > 0 && cdMax > 0 ? Math.min(1, Math.ceil((cd / cdMax) * 100) / 100) : 0;
      if (q !== r.q) { r.q = q; r.cdI.style.transform = 'scaleY(' + q + ')'; }
      // seconds: ≥ 1 → whole seconds, below one decimal („0,4“)
      const cdk = cd > 0 ? (cd >= 1 ? 1000 + Math.ceil(cd) : Math.max(1, Math.ceil(cd * 10))) : 0;
      if (cdk !== r.cdk) {
        r.cdk = cdk;
        r.cdt.textContent = cdk === 0 ? '' : (cdk >= 1000 ? String(cdk - 1000) : '0,' + (cdk >= 10 ? '9' : cdk));
      }
      const cooling = cd > 0;
      if (cooling !== r.cooling) { r.cooling = cooling; r.el.classList.toggle('cooling', cooling); }
      const nomana = !!id && s.affordable === false;
      if (nomana !== r.nomana) { r.nomana = nomana; r.el.classList.toggle('nomana', nomana); }
    }
  }

  // a short flash on the slot whose spell was just cast
  _spellFlash(e) {
    if (!this._inited || !e || !e.id) return;
    const refs = this._spRefs;
    for (let i = 0; i < refs.length; i++) {
      if (refs[i].spell !== e.id) continue;
      const el = refs[i].el;
      el.classList.remove('cast');
      void el.offsetWidth;                                 // restart the CSS animation
      el.classList.add('cast');
    }
  }

  // ── tab „Runenmagie“ ──────────────────────────────────────────────────────────────────────────
  _renderMagic() {
    const view = this._d.views.magic, m = UI_magic();
    const oldTrees = view.querySelector('.mag-trees'), oldBook = view.querySelector('.mag-book-list');
    const tTop = oldTrees ? oldTrees.scrollTop : 0, bTop = oldBook ? oldBook.scrollTop : 0;
    this._magMana = null;
    if (!m || !UI_magicTables()) {
      view.innerHTML = '<div class="empty"><div class="ico">' + UI_icon('rune_magic') + '</div><h3>Die Runen schweigen</h3>Die Runenmagie erwacht gerade – versuche es gleich noch einmal.</div>';
      return;
    }
    if (this._pickSpell && !(typeof m.knows === 'function' && m.knows(this._pickSpell))) this._pickSpell = null;
    const avail = this._talentPts(), spent = typeof m.pointsSpent === 'function' ? Math.max(0, m.pointsSpent() | 0) : 0;
    this._magManaTxt = this._manaText();
    let h = '<div class="mag-wrap"><div class="mag-top">' +
      '<div class="mag-points' + (avail > 0 ? ' has' : '') + '" data-tip="text:Runen-Talentpunkte|Jede neue Stufe schenkt dir einen Talentpunkt. Verteile sie auf die drei Pfade – ab 5, 10, 15 … ausgegebenen Punkten in einem Pfad öffnet sich die nächste Reihe. Zurücksetzen kann sie nur der Runen-Gelehrte in Kattegat.">' +
      '<span class="ico">' + UI_icon('rune_magic') + '</span><span class="mp-lbl">Runen-Talentpunkte: <b>' + avail + '</b></span></div>' +
      '<div class="mag-sub">1 Punkt pro Stufe · ausgegeben ' + spent + '</div><span class="grow"></span>' +
      '<div class="mag-mana" data-tip="text:Mana|Runenzauber kosten Mana. Es fließt von selbst zurück – im Kampf langsamer. Mana-Met aus der Taverne beschleunigt den Fluss.">' +
      '<span class="ico">' + UI_icon('mana') + '</span><span class="mm-txt">' + UI_esc(this._magManaTxt) + '</span></div></div>';
    h += '<div class="mag-trees">';
    for (let i = 0; i < MAGIC_TREES.length; i++) h += this._treeHTML(m, MAGIC_TREES[i]);
    h += '</div><div class="mag-side">' + this._staffHTML(m) + this._barHTML(m) + '<div class="mag-book"><h4>Zauberbuch</h4><div class="mag-book-list">';
    for (const id in SPELLS) h += this._spellRowHTML(m, id, true);
    h += '</div></div><div class="mag-hint">Talente zurücksetzen und Runen sockeln: beim Runen-Gelehrten in Kattegat.</div></div></div>';
    view.innerHTML = h;
    const nt = view.querySelector('.mag-trees'), nb = view.querySelector('.mag-book-list');
    if (nt && tTop) nt.scrollTop = tTop;
    if (nb && bTop) nb.scrollTop = bTop;
    this._magMana = view.querySelector('.mm-txt');
  }

  // locked | available (+ partial) | partial | maxed
  _talentState(m, id) {
    const t = TALENTS[id], r = m.rank(id) | 0;
    if (r >= t.max) return 'maxed';
    let can = false;
    if (typeof m.canLearn === 'function') { const res = m.canLearn(id); can = !!(res && res.ok); }
    if (can) return r > 0 ? 'available partial' : 'available';
    return r > 0 ? 'partial' : 'locked';
  }

  // One tree: head, tier rows (gutter labels 0 · 5 · … · 30), svg arrows + tier-gate rails, the talent buttons.
  _treeHTML(m, tree) {
    const ids = Array.isArray(tree.talents) ? tree.talents : UI_NONE;
    const spentIn = typeof m.pointsSpentIn === 'function' ? Math.max(0, m.pointsSpentIn(tree.id) | 0) : 0;
    const step = UI_num(MAGIC.TIER_POINTS, 5), tiers = UI_num(MAGIC.TIERS, 7);
    let h = '<div class="mag-tree" data-tree="' + tree.id + '" style="--tc:' + UI_css(tree.color, '#c9a55a') + '"><span class="mag-tree-art">' + UI_icon(tree.icon) + '</span>' +
      '<div class="mag-tree-head" data-tip="text:' + UI_esc(tree.name) + '|' + UI_esc(tree.desc || '') + '"><span class="ico">' + UI_icon(tree.icon) + '</span><div class="mth-id"><b>' + UI_esc(tree.name) +
      '</b><small>' + UI_esc(tree.sub || '') + '</small></div><span class="mag-tree-pts' + (spentIn > 0 ? ' has' : '') + '">' + UI_plural(spentIn, 'Punkt', 'Punkte') + '</span></div>' +
      '<div class="mag-grid-wrap"><div class="mag-grid">';
    for (let t = 1; t <= tiers; t++) {
      const need = step * (t - 1);
      h += '<div class="mag-tier' + (spentIn >= need ? '' : ' locked') + '" data-tier="' + t + '" style="grid-row:' + t + ';grid-column:1 / 5"><span class="mag-tier-n">' + need + '</span></div>';
    }
    // arrows (prerequisite → talent; `on` once the prerequisite is maxed) and the faint rails between tier rows
    let sh = '', ln = '', hd = '', gt = '';
    for (let t = 2; t <= tiers; t++) gt += '<line class="gate' + (spentIn >= step * (t - 1) ? ' on' : '') + '" x1="0.05" y1="' + (t - 1) + '" x2="3.95" y2="' + (t - 1) + '"/>';
    const OFF = 0.4, HL = UI_SVG_LINK_HEAD, HW = 0.085;
    for (let i = 0; i < ids.length; i++) {
      const t = TALENTS[ids[i]], src = t && t.req ? TALENTS[t.req] : null;
      if (!src) continue;
      const on = (m.rank(src.id) | 0) >= src.max, cls = on ? ' on' : '', da = ' data-from="' + src.id + '" data-to="' + t.id + '"';
      const x2 = t.col + 0.5, y2 = t.tier - 0.5 - OFF;
      const segs = [];
      if (src.col === t.col) segs.push([src.col + 0.5, src.tier - 0.5 + OFF, x2, y2 - HL * 0.5]);
      else {                                               // sideways first, then down into the talent (classic tree elbow)
        const ys = src.tier - 0.5, xs = src.col + 0.5 + (t.col > src.col ? 0.38 : -0.38);
        segs.push([xs, ys, x2, ys], [x2, ys, x2, y2 - HL * 0.5]);
      }
      for (let k = 0; k < segs.length; k++) {
        const s = segs[k], a = ' x1="' + s[0].toFixed(3) + '" y1="' + s[1].toFixed(3) + '" x2="' + s[2].toFixed(3) + '" y2="' + s[3].toFixed(3) + '"';
        sh += '<line class="mag-link-sh"' + a + '/>';
        ln += '<line class="mag-link' + cls + '"' + da + a + '/>';
      }
      hd += '<polygon class="mag-head' + cls + '"' + da + ' points="' + (x2 - HW).toFixed(3) + ',' + (y2 - HL).toFixed(3) + ' ' + (x2 + HW).toFixed(3) + ',' + (y2 - HL).toFixed(3) +
        ' ' + x2.toFixed(3) + ',' + y2.toFixed(3) + '"/>';
    }
    h += '<svg class="mag-links" viewBox="0 0 4 ' + tiers + '" preserveAspectRatio="none" aria-hidden="true">' + gt + sh + ln + hd + '</svg>';
    for (let i = 0; i < ids.length; i++) {
      const id = ids[i], t = TALENTS[id];
      if (!t) continue;
      const r = m.rank(id) | 0, st = this._talentState(m, id);
      h += '<button class="mag-talent ' + st + (t.spell ? ' spell' : '') + '" type="button" data-act="talent" data-talent="' + id + '" data-tip="talent:' + id +
        '" style="grid-row:' + t.tier + ';grid-column:' + (t.col + 1) + '"><span class="ico">' + UI_icon(t.icon || (t.spell ? 'spell_' + t.spell : 'tal_power')) +
        '</span><span class="rk">' + r + '/' + t.max + '</span></button>';
    }
    return h + '</div></div></div>';
  }

  // „Anlegen“ buttons for every rune staff in the bag
  _staffEquipBtns() {
    let h = '';
    if (typeof RUNE_STAFFS === 'undefined') return h;
    const inv = G.inv;
    for (let i = 0; i < inv.size; i++) {
      const s = inv.slots[i];
      if (!s || !RUNE_STAFFS[s.id]) continue;
      h += '<button class="vk-btn sm" type="button" data-act="staff-equip" data-idx="' + i + '" data-tip="item:' + s.id + '">' + UI_esc(itemName(s.id)) + ' anlegen</button>';
    }
    return h;
  }

  _staffHTML(m) {
    const st = m.staff && typeof RUNE_STAFFS !== 'undefined' && RUNE_STAFFS[m.staff.id] ? m.staff : null;
    let h = '<div class="mag-staff"><h4>Runenstab</h4>';
    if (st) {
      const socks = Array.isArray(st.sockets) ? st.sockets : UI_NONE;
      h += '<div class="ms-row"><span class="ms-slot" data-tip="item:' + st.id + '">' + UI_icon(st.id) + '</span><div class="ms-main"><div class="ms-name">' + UI_esc(itemName(st.id)) +
        '</div><div class="ms-socks">';
      for (let i = 0; i < socks.length; i++) {
        const r = socks[i] && typeof SOCKET_RUNES !== 'undefined' && SOCKET_RUNES[socks[i]] ? socks[i] : null;
        h += r ? '<span class="mag-sock filled" data-tip="item:' + r + '" style="--rc:' + UI_css(SOCKET_RUNES[r].color, '#b48cff') + '">' + UI_icon(r) + '</span>'
          : '<span class="mag-sock" data-tip="text:Leerer Sockel|Runen sockelst du beim Runen-Gelehrten in Kattegat."></span>';
      }
      h += '</div></div><button class="vk-btn sm" type="button" data-act="staff-unequip">Ablegen</button></div>';
    } else {
      h += '<div class="ms-row empty"><span class="ms-slot">' + UI_icon('rune_staff_wood') + '</span><div class="ms-main"><div class="ms-name">Kein Runenstab angelegt</div>' +
        '<div class="ms-desc">Ohne Runenstab wirkst du keine Zauber.</div></div></div>';
    }
    const btns = this._staffEquipBtns();
    if (btns) h += '<div class="ms-equip">' + btns + '</div>';
    else if (!st) h += '<div class="ms-desc">Baue einen Holz-Runenstab an der Werkbank (Engramm „Runenstab“).</div>';
    return h + '</div>';
  }

  _barHTML(m) {
    const bar = Array.isArray(m.bar) ? m.bar : UI_NONE;
    let h = '<div class="mag-bar' + (this._pickSpell ? ' picking' : '') + '"><h4>Zauberleiste</h4><div class="mb-slots">';
    for (let i = 0; i < UI_SPELL_KEYS.length; i++) {
      const id = bar[i] && SPELLS[bar[i]] ? bar[i] : null;
      h += '<div class="mag-bar-slot' + (id ? ' filled' : '') + '" data-act="bar-set" data-bar="' + i + '"' + (id ? ' draggable="true" data-tip="spell:' + id + '" style="--sc:' + UI_css(SPELLS[id].css, '#9fd8ff') + '"' : '') +
        '><kbd>' + UI_SPELL_KEYS[i] + '</kbd><span class="ico">' + (id ? UI_icon(SPELLS[id].icon || ('spell_' + id)) : '') + '</span>' +
        (id ? '<button class="x" type="button" data-act="bar-clear" data-bar="' + i + '" aria-label="Leistenplatz leeren"></button>' : '') + '</div>';
    }
    return h + '</div></div>';
  }

  // One spell row (book of the tab; `pick` = selectable / draggable) — also the scholar's „Zauber-Ränge“.
  _spellRowHTML(m, id, pick) {
    const s = SPELLS[id];
    if (!s) return '';
    const known = typeof m.knows === 'function' && m.knows(id), r = known && typeof m.spellRank === 'function' ? Math.max(1, m.spellRank(id) | 0) : 0;
    let meta;
    if (known) {
      meta = 'Rang ' + UI_roman(r) + ' · ' + Math.round(UI_spellVal(id, 'cost', r)) + ' Mana · ' + UI_dec(UI_spellVal(id, 'cd', r), 1) + ' s';
    } else {
      const t = TALENTS[s.talent], tree = UI_tree(s.tree);
      meta = 'Nicht erlernt' + (t ? ' · Talent „' + UI_esc(t.name) + '“' : '') + (tree && t ? ' · Reihe ' + t.tier : '');
    }
    let h = '<div class="mag-spell' + (known ? '' : ' unknown') + (pick && this._pickSpell === id ? ' picked' : '') + '"' + (pick ? ' data-act="spell-pick" draggable="' + (known ? 'true' : 'false') + '"' : '') +
      ' data-spell="' + id + '" data-tip="spell:' + id + '" style="--sc:' + UI_css(s.css, '#9fd8ff') + '"><span class="ico">' + UI_icon(s.icon || ('spell_' + id)) + '</span>' +
      '<div class="msp-main"><div class="msp-name">' + UI_esc(s.name) + '</div><div class="msp-meta">' + meta + '</div></div>';
    if (known && r < 4) {
      const next = r + 1, req = UI_rankReq(next);
      let res = null;
      if (typeof m.canRankUp === 'function') res = m.canRankUp(id);
      const ok = !!(res && res.ok), reason = res && res.reason ? res.reason : 'Nicht möglich';
      h += '<div class="msp-rank"><button class="vk-btn sm' + (ok ? ' primary' : '') + '" type="button" data-act="spell-rank" data-spell="' + id + '"' +
        (ok ? '' : ' disabled data-tip="text:' + UI_esc(reason) + '"') + '>Rang ' + UI_roman(next) + ' erlernen</button>' +
        (req ? '<small' + (ok ? ' class="ok"' : '') + '>' + req.tomes + '× ' + (req.tomes === 1 ? 'Foliant' : 'Folianten') + ' · ab Stufe ' + req.level + '</small>' : '') + '</div>';
    } else if (known) h += '<span class="msp-max">Rang IV</span>';
    return h + '</div>';
  }

  // ── tab actions ──────────────────────────────────────────────────────────────────────────────
  // result of a G.magic call: refusal → reason (warn) + error sound; null = the system is missing
  _magicRes(res) {
    if (!res) { this.notify('Die Runen schweigen – das ist gerade nicht möglich.', 'warn'); this._sfx('error', 0.5); return false; }
    this._dMagic = true; this._dScholar = true; this._heavyT = 0;
    if (res.ok === false) { if (res.reason) this.notify(res.reason, 'warn'); this._sfx('error', 0.45); return false; }
    this._renderModal();
    return true;
  }

  _learn(id) {
    const m = UI_magic();
    if (!m || typeof TALENTS === 'undefined' || !TALENTS[id]) return;
    const res = m.learn(id);
    if (!res || res.ok === false) {
      // final fix: a refused click (no point free, maxed …) warns at most once per second per text, like a refused cast
      const why = (res && res.reason) || 'Nicht möglich', now = performance.now();
      if (why !== this._learnWarn || now - this._learnWarnT >= 1000) {
        this._learnWarn = why; this._learnWarnT = now;
        this.notify(why, 'warn'); this._sfx('error', 0.45);
      }
    }
    this._dMagic = true; this._dTabs = true; this._dXp = true;
    this._heavyT = 0;
    this._renderModal();                                   // at once: rank badges / arrows answer the click in the same frame
  }

  _spellPick(id) {
    const m = UI_magic();
    if (!m || !SPELLS[id]) return;
    if (!(typeof m.knows === 'function' && m.knows(id))) { this._deny('Du hast diesen Zauber nicht erlernt.'); return; }
    this._pickSpell = this._pickSpell === id ? null : id;
    this._sfx('ui', 0.4);
    this._applyPick();
  }

  // shows the picked spell (book row + the bar waiting for a click) without a rebuild
  _applyPick() {
    const v = this._d.views.magic, pk = this._pickSpell;
    const rows = v.querySelectorAll('.mag-spell');
    for (let i = 0; i < rows.length; i++) rows[i].classList.toggle('picked', rows[i].dataset.spell === pk);
    const bar = v.querySelector('.mag-bar');
    if (bar) bar.classList.toggle('picking', !!pk);
  }

  _barSet(i) {
    const m = UI_mfn('setBar');
    if (!m) return;
    const pk = this._pickSpell;
    if (pk) {
      this._pickSpell = null;
      if (m.setBar(i, pk)) this._sfx('rune', 0.45); else this._deny('Dieser Zauber passt nicht in die Leiste.');
      this._dMagic = true; this._heavyT = 0; this._renderModal();
      return;
    }
    const cur = Array.isArray(m.bar) ? m.bar[i] : null;
    if (cur) { this._pickSpell = cur; this._sfx('ui', 0.4); this._applyPick(); }      // pick it up → another slot swaps / moves it
    else this._footNote('Wähle zuerst im Zauberbuch einen Zauber – oder ziehe ihn hierher.', 'info');
  }

  _barClear(i) {
    const m = UI_mfn('setBar');
    if (!m) return;
    m.setBar(i, null);
    if (this._pickSpell) this._pickSpell = null;
    this._sfx('ui', 0.45);
    this._dMagic = true; this._heavyT = 0; this._renderModal();
  }

  _rankUp(id) {
    const m = UI_mfn('rankUp');
    if (!m || !SPELLS[id]) return;
    const res = m.rankUp(id);
    if (!res || res.ok === false) { this.notify((res && res.reason) || 'Nicht möglich', 'warn'); this._sfx('error', 0.45); }
    this._dMagic = true; this._dScholar = true; this._heavyT = 0; this._renderModal();
  }

  // ── drag & drop: spell book row / bar slot → bar slot (dataTransfer 'text/plain' = spell id) ─────────
  _onDragStart(e) {
    const t = e.target instanceof Element ? e.target : null;
    if (!t || this.modal !== 'menu' || this.tab !== 'magic') return;
    const row = t.closest('.mag-spell'), slot = row ? null : t.closest('.mag-bar-slot'), m = UI_magic();
    let id = null, from = -1;
    if (row) id = row.dataset.spell;
    else if (slot && m && Array.isArray(m.bar)) { from = parseInt(slot.dataset.bar, 10) || 0; id = m.bar[from] || null; }
    if (!row && !slot) return;
    if (!id || !m || !(typeof m.knows === 'function' && m.knows(id))) { e.preventDefault(); return; }
    this._dragSpell = id; this._dragBar = from; this._dragDrop = false;
    this._hideTip();
    if (e.dataTransfer) {
      try { e.dataTransfer.setData('text/plain', id); e.dataTransfer.effectAllowed = 'copyMove'; } catch (err) { /* read-only DataTransfer */ }
    }
    (row || slot).classList.add('dragging');
    const bar = this._d.views.magic.querySelector('.mag-bar');
    if (bar) bar.classList.add('picking');
  }

  _setDropBar(el) {
    if (el === this._dropBar) return;
    if (this._dropBar) this._dropBar.classList.remove('drop');
    this._dropBar = el;
    if (el) el.classList.add('drop');
  }

  _onDragOver(e) {
    const slot = e.target instanceof Element ? e.target.closest('.mag-bar-slot') : null;
    if (!slot) { this._setDropBar(null); return; }
    e.preventDefault();                                    // allow the drop
    if (e.dataTransfer) { try { e.dataTransfer.dropEffect = this._dragBar >= 0 ? 'move' : 'copy'; } catch (err) { /* ignore */ } }
    this._setDropBar(slot);
  }

  _onDragLeave(e) {
    const slot = e.target instanceof Element ? e.target.closest('.mag-bar-slot') : null;
    if (!slot || slot !== this._dropBar) return;
    const to = e.relatedTarget;
    if (to instanceof Node && slot.contains(to)) return;
    this._setDropBar(null);
  }

  _onDrop(e) {
    const slot = e.target instanceof Element ? e.target.closest('.mag-bar-slot') : null;
    if (!slot) return;
    e.preventDefault();
    let id = null;
    try { id = e.dataTransfer ? e.dataTransfer.getData('text/plain') : null; } catch (err) { id = null; }
    if (!id || !SPELLS[id]) id = this._dragSpell;
    this._dragDrop = true;
    this._dragSpell = null; this._dragBar = -1;          // the rebuild below detaches the source → its dragend never reaches the modal
    this._setDropBar(null);
    const m = UI_mfn('setBar');
    if (m && id && SPELLS[id]) {
      if (m.setBar(parseInt(slot.dataset.bar, 10) || 0, id)) this._sfx('rune', 0.45);
      else this._deny('Dieser Zauber passt nicht in die Leiste.');
    }
    this._pickSpell = null;
    this._dMagic = true; this._heavyT = 0;
    if (this.modal !== null) this._renderModal();
  }

  _onDragEnd() {
    // a spell dragged out of the bar and let go anywhere else leaves the bar (like an action bar of old)
    if (this._dragBar >= 0 && !this._dragDrop && this._dragSpell && this.modal === 'menu' && this.tab === 'magic') {
      const m = UI_mfn('setBar');
      if (m) { m.setBar(this._dragBar, null); this._sfx('ui', 0.4); this._dMagic = true; this._heavyT = 0; }
    }
    this._dragReset();
  }

  _dragReset() {
    this._dragSpell = null; this._dragBar = -1; this._dragDrop = false;
    this._setDropBar(null);
    if (!this._d) return;
    const v = this._d.views.magic, ds = v.querySelectorAll('.dragging');
    for (let i = 0; i < ds.length; i++) ds[i].classList.remove('dragging');
    const bar = v.querySelector('.mag-bar');
    if (bar) bar.classList.toggle('picking', !!this._pickSpell);
  }

  // ── tooltips ─────────────────────────────────────────────────────────────────────────────────
  _talentTip(id) {
    const t = typeof TALENTS !== 'undefined' ? TALENTS[id] : null;
    if (!t) return '';
    const m = UI_magic(), tree = UI_tree(t.tree), r = m ? m.rank(id) | 0 : 0;
    let h = '<div class="tt-name" style="color:' + UI_css(tree && tree.color, '#f1dca4') + '">' + UI_esc(t.name) + '</div><div class="tt-type">Rang ' + r + '/' + t.max +
      (tree ? ' · ' + UI_esc(tree.name) : '') + (t.spell ? ' · Zauber' : '') + '</div>';
    if (t.desc) h += '<div class="tt-desc">' + UI_esc(t.desc) + '</div>';
    if (Array.isArray(t.fx) && t.fx.length) {
      if (r > 0) h += '<div class="tt-cur"><span>Aktuell:</span> ' + UI_esc(UI_fxList(t.fx, r)) + '</div>';
      if (r < t.max) h += '<div class="tt-next"><span>Nächster Rang:</span> ' + UI_esc(UI_fxList(t.fx, r + 1)) + '</div>';
    }
    if (t.spell && SPELLS[t.spell]) {
      const sr = m && typeof m.spellRank === 'function' ? Math.max(1, m.spellRank(t.spell) | 0) : 1;
      h += '<div class="tt-spell"><span>Rang ' + UI_roman(sr) + ':</span> ' + UI_esc(UI_spellLine(t.spell, sr)) + '</div>';
    }
    if (!m) return h;
    // requirements in red: the canLearn reason (+ the missing prerequisite too when the tier gate is the first refusal)
    const res = typeof m.canLearn === 'function' ? m.canLearn(id) : null;
    if (r >= t.max) return h + '<div class="tt-ok">Gemeistert</div>';
    if (res && !res.ok && res.reason) h += '<div class="tt-warn">' + UI_esc(res.reason) + '</div>';
    const rq = t.req ? TALENTS[t.req] : null;
    if (res && res.code === 'tier' && rq && (m.rank(rq.id) | 0) < rq.max) h += '<div class="tt-warn">Benötigt: ' + UI_esc(rq.name) + ' (' + (m.rank(rq.id) | 0) + '/' + rq.max + ').</div>';
    if (res && res.ok) h += '<div class="tt-foot tt-learn">Klicken zum Steigern</div>';
    return h;
  }

  _spellTip(id, el) {
    const s = typeof SPELLS !== 'undefined' ? SPELLS[id] : null;
    if (!s) return '';
    const m = UI_magic(), known = !!(m && typeof m.knows === 'function' && m.knows(id));
    const r = known && typeof m.spellRank === 'function' ? Math.max(1, m.spellRank(id) | 0) : 0, shown = Math.max(1, r);
    let h = '<div class="tt-name" style="color:' + UI_css(s.css, '#f1dca4') + '">' + UI_esc(s.name) + '</div><div class="tt-type">' + (r > 0 ? 'Rang ' + UI_roman(r) : 'Nicht erlernt') +
      ' · ' + UI_esc(s.elemName || UI_ELEM_LABEL[s.elem] || '') + '</div>';
    if (s.desc) h += '<div class="tt-desc">' + UI_esc(s.desc) + '</div>';
    h += UI_rowsHTML(UI_spellRows(id, shown));
    if (!known) {
      const t = TALENTS[s.talent], tree = UI_tree(s.tree);
      h += '<div class="tt-warn">Erlernt über das Talent „' + UI_esc(t ? t.name : s.talent) + '“' + (tree ? ' im ' + UI_esc(tree.name) : '') + '.</div>';
      return h;
    }
    if (r < 4) {
      h += '<div class="tt-next"><span>Rang ' + UI_roman(r + 1) + ':</span> ' + UI_esc(UI_spellLine(id, r + 1)) + '</div>';
      const res = typeof m.canRankUp === 'function' ? m.canRankUp(id) : null, req = UI_rankReq(r + 1);
      if (res && res.ok) h += '<div class="tt-ok">Bereit für Rang ' + UI_roman(r + 1) + (req ? ' (' + req.tomes + '× ' + (req.tomes === 1 ? 'Foliant' : 'Folianten') + ')' : '') + '</div>';
      else if (res && res.reason) h += '<div class="tt-warn">' + UI_esc(res.reason) + '</div>';
      else if (req) h += '<div class="tt-warn">Rang ' + UI_roman(r + 1) + ': ' + req.tomes + '× Uralter Runen-Foliant · ab Stufe ' + req.level + '</div>';
    } else h += '<div class="tt-ok">Höchster Rang erreicht</div>';
    if (el && el.classList && el.classList.contains('mag-spell') && el.dataset.act === 'spell-pick') {
      h += '<div class="tt-foot"><kbd>Klick</kbd> wählen, dann Leistenplatz · <kbd>Ziehen</kbd> auf die Zauberleiste</div>';
    } else if (el && el.classList && el.classList.contains('spell-slot')) {
      const k = UI_SPELL_KEYS[parseInt(el.dataset.bar, 10) || 0];
      h += '<div class="tt-foot"><kbd>' + k + '</kbd> oder <kbd>Klick</kbd> wirken</div>';
    }
    return h;
  }

  // ── Runen-Gelehrter ───────────────────────────────────────────────────────────────────────────
  _schTabSet(tab) {
    let ok = false;
    for (let i = 0; i < UI_SCH_TABS.length; i++) if (UI_SCH_TABS[i][0] === tab) ok = true;
    if (!ok || tab === this._schTab) return;
    this._schTab = tab;
    this._respecArm = 0;                                   // an armed respec never survives a tab change
    this._sfx('ui', 0.5);
    this._dScholar = true; this._heavyT = 0; this._renderModal();
  }

  _respec() {
    const m = UI_mfn('respec');
    if (!m) { this._magicRes(null); return; }
    if (!(this._respecArm > 0)) { this._respecArm = UI_RESPEC_ARM; this._sfx('ui', 0.6); }
    else {
      this._respecArm = 0;
      const res = m.respec();
      if (!res || res.ok === false) { this.notify((res && res.reason) || 'Nicht möglich', 'warn'); this._sfx('error', 0.45); }
    }
    this._dScholar = true; this._dMagic = true; this._heavyT = 0; this._renderModal();
  }

  _renderScholar() {
    const view = this._d.views.scholar, m = UI_magic(), info = this._scholarInfo();
    const ob = view.querySelector('.sch-body'), keep = ob && ob.dataset.stab === this._schTab ? ob.scrollTop : 0;
    let h = '<div class="sch-left"><div class="npc-bar"><span class="npc-portrait sch-portrait">' + UI_icon('scholar') + '</span><div class="npc-id"><div class="npc-name">' +
      UI_esc(info.name) + '</div><div class="npc-title">' + UI_esc(info.title) + '</div></div></div><div class="npc-say">' + UI_quote(UI_SCH_GREET) + '</div>';
    if (m) {
      const st = m.staff && typeof RUNE_STAFFS !== 'undefined' && RUNE_STAFFS[m.staff.id] ? m.staff : null;
      const socks = st && Array.isArray(st.sockets) ? st.sockets : UI_NONE;
      let filled = 0;
      for (let i = 0; i < socks.length; i++) if (socks[i]) filled++;
      const spent = typeof m.pointsSpent === 'function' ? m.pointsSpent() | 0 : 0;
      h += '<div class="sch-stats"><div class="kv"><span class="ico">' + UI_icon('rune_magic') + '</span><span>Talentpunkte</span><b>' + this._talentPts() + ' frei · ' + spent + ' verteilt</b></div>' +
        '<div class="kv"><span class="ico">' + UI_icon(st ? st.id : 'rune_staff_wood') + '</span><span>Sockel</span><b>' + (st ? filled + ' / ' + socks.length + ' belegt' : 'kein Runenstab') + '</b></div>' +
        '<div class="kv" data-tip="item:rune_tome"><span class="ico">' + UI_icon('rune_tome') + '</span><span>Folianten</span><b>' + G.inv.count('rune_tome') + '</b></div></div>';
    }
    h += '<span class="grow"></span>' + UI_walletHTML(UI_silver()) + '</div><div class="sch-right"><div class="sch-tabs">';
    for (let i = 0; i < UI_SCH_TABS.length; i++) {
      const T = UI_SCH_TABS[i];
      h += '<button class="sch-tab' + (T[0] === this._schTab ? ' on' : '') + '" type="button" data-act="sch-tab" data-stab="' + T[0] + '">' + T[1] + '</button>';
    }
    h += '</div><div class="sch-body" data-stab="' + this._schTab + '">';
    if (!m || !UI_magicTables()) h += '<div class="empty"><h3>Die Runen schweigen</h3>Eyvind blättert noch in seinen Folianten …</div>';
    else if (this._schTab === 'socket') h += this._schSocketHTML(m);
    else if (this._schTab === 'ranks') h += this._schRanksHTML(m);
    else if (this._schTab === 'dungeons') h += this._schDungeonsHTML();
    else h += this._schRespecHTML(m);
    h += '</div></div>';
    view.innerHTML = h;
    const nb = view.querySelector('.sch-body');
    if (nb && keep) nb.scrollTop = keep;
  }

  _schRespecHTML(m) {
    const spent = typeof m.pointsSpent === 'function' ? m.pointsSpent() | 0 : 0;
    const cost = typeof m.respecCost === 'function' ? Math.max(0, Math.round(UI_num(m.respecCost()))) : 100;
    const cr = G.craft, afford = cr && typeof cr.canAfford === 'function' ? !!cr.canAfford(cost) : UI_silver() >= cost;
    const n = Math.max(0, UI_num(m.respecs) | 0), ladder = typeof MAGIC !== 'undefined' && Array.isArray(MAGIC.RESPEC_GOLD) ? MAGIC.RESPEC_GOLD : [1, 3, 5, 10];
    const at = Math.min(n, ladder.length - 1);
    let h = '<div class="trade-head"><h3>Talente zurücksetzen</h3><span class="line"></span><span class="hint">' + (n > 0 ? UI_plural(n, 'Mal', 'Mal') + ' zurückgesetzt' : 'noch nie zurückgesetzt') + '</span></div>' +
      '<div class="sch-respec"><div class="sch-trees">';
    for (let i = 0; i < MAGIC_TREES.length; i++) {
      const tr = MAGIC_TREES[i], pts = typeof m.pointsSpentIn === 'function' ? m.pointsSpentIn(tr.id) | 0 : 0;
      h += '<div class="sch-tree" style="--tc:' + UI_css(tr.color, '#c9a55a') + '"><span class="ico">' + UI_icon(tr.icon) + '</span><span class="st-name">' + UI_esc(tr.name) + ': ' +
        UI_plural(pts, 'Punkt', 'Punkte') + '</span><i class="st-bar"><i style="transform:scaleX(' + UI_frac(pts, 51).toFixed(3) + ')"></i></i></div>';
    }
    h += '</div><div class="sch-cost-box"><div class="sch-cost">Kosten: <b>' + UI_esc(UI_moneyText(cost)) + '</b></div>' + UI_moneyHTML(cost, afford ? '' : 'miss') +
      '<div class="sch-ladder-lbl">Jedes weitere Zurücksetzen kostet mehr</div><div class="sch-ladder">';
    for (let i = 0; i < ladder.length; i++) h += (i ? ' · ' : '') + '<span' + (i === at ? ' class="on"' : (i < at ? ' class="past"' : '')) + '>' + ladder[i] + '</span>';
    h += ' Goldmünzen</div></div><div class="sch-note">Deine Zauber-Ränge bleiben erhalten.</div>';
    let reason = '';
    if (spent <= 0) reason = 'Du hast keine Talentpunkte verteilt.';
    else if (!afford) reason = 'Nicht genug Gold – du brauchst ' + UI_moneyText(cost) + '.';
    const armed = !reason && this._respecArm > 0;
    if (!reason || this._respecArm <= 0) { /* keep */ }
    h += '<div class="sch-act">' + (reason ? '<div class="sch-reason">' + UI_esc(reason) + '</div>' : '') +
      '<button class="vk-btn danger' + (armed ? ' armed' : '') + '" type="button" data-act="respec"' + (reason ? ' disabled data-tip="text:' + UI_esc(reason) + '"' : '') + '>' +
      (armed ? 'Wirklich zurücksetzen? (' + UI_esc(UI_moneyText(cost)) + ')' : 'Talente zurücksetzen') + '</button></div></div>';
    return h;
  }

  _schSocketHTML(m) {
    const st = m.staff && typeof RUNE_STAFFS !== 'undefined' && RUNE_STAFFS[m.staff.id] ? m.staff : null;
    let h = '<div class="trade-head"><h3>Runen sockeln</h3><span class="line"></span><span class="hint">Runen lassen sich jederzeit wieder entfernen</span></div><div class="sch-socket">';
    if (!st) {
      const btns = this._staffEquipBtns();
      h += '<div class="sch-nostaff"><span class="ico">' + UI_icon('rune_staff_wood') + '</span><p>Lege zuerst einen Runenstab an.</p>' +
        (btns ? '<div class="ms-equip">' + btns + '</div>' : '<div class="ms-desc">Du trägst keinen Runenstab bei dir. Baue einen an der Werkbank (Engramm „Runenstab“).</div>') + '</div>';
    } else {
      const sd = RUNE_STAFFS[st.id], socks = Array.isArray(st.sockets) ? st.sockets : UI_NONE;
      h += '<div class="sch-staff"><span class="ss-art" data-tip="item:' + st.id + '">' + UI_icon(st.id) + '</span><div class="ss-main"><div class="ss-title">' + UI_esc(itemName(st.id)) +
        '</div><div class="ss-sub">' + UI_plural(socks.length, 'Sockel', 'Sockel') + (sd && sd.fx && sd.fx.length ? ' · ' + UI_esc(UI_fxList(sd.fx, 1)) : '') + '</div><div class="sch-socks">';
      for (let i = 0; i < socks.length; i++) {
        const r = socks[i] && typeof SOCKET_RUNES !== 'undefined' && SOCKET_RUNES[socks[i]] ? socks[i] : null;
        if (r) {
          h += '<div class="sch-sock filled" data-sock="' + i + '" style="--rc:' + UI_css(SOCKET_RUNES[r].color, '#b48cff') + '"><span class="sock-gem" data-tip="item:' + r + '">' + UI_icon(r) +
            '</span><div class="sock-main"><div class="sock-name">' + UI_esc(itemName(r)) + '</div><div class="sock-fx">' + UI_esc(UI_fxList(SOCKET_RUNES[r].fx, 1)) + '</div></div>' +
            '<button class="vk-btn sm" type="button" data-act="unsocket" data-sock="' + i + '">Entfernen</button></div>';
        } else {
          let btns = '';
          if (typeof SOCKET_RUNES !== 'undefined') {
            for (const rid in SOCKET_RUNES) {
              const c = G.inv.count(rid);
              if (c > 0) btns += '<button class="vk-btn sm" type="button" data-act="socket" data-sock="' + i + '" data-rune="' + rid + '" data-tip="item:' + rid + '">' + UI_esc(itemName(rid)) + ' einsetzen (×' + c + ')</button>';
            }
          }
          h += '<div class="sch-sock" data-sock="' + i + '"><span class="sock-gem empty"></span><div class="sock-main"><div class="sock-name">Leerer Sockel</div><div class="sock-btns">' +
            (btns || '<span class="sock-none">Keine Runen im Gepäck</span>') + '</div></div></div>';
        }
      }
      h += '</div></div></div>';
    }
    // the three socket runes for reference
    if (typeof SOCKET_RUNES !== 'undefined') {
      h += '<div class="sch-runes"><div class="pane-label">Sockel-Runen</div>';
      for (const rid in SOCKET_RUNES) {
        const c = G.inv.count(rid);
        h += '<div class="sch-rune' + (c > 0 ? ' have' : '') + '" style="--rc:' + UI_css(SOCKET_RUNES[rid].color, '#b48cff') + '" data-tip="item:' + rid + '"><span class="ico">' + UI_icon(rid) +
          '</span><div><div class="sr-name">' + UI_esc(itemName(rid)) + '</div><div class="sr-fx">' + UI_esc(UI_fxList(SOCKET_RUNES[rid].fx, 1)) + '</div></div><b>' + c + '</b></div>';
      }
      h += '<div class="sch-tip">Runen findest du in Runenstein-Truhen und bei Alpha-Tieren.</div></div>';
    }
    return h + '</div>';
  }

  _schRanksHTML(m) {
    const tomes = G.inv.count('rune_tome');
    let rows = '';
    for (const id in SPELLS) if (typeof m.knows === 'function' && m.knows(id)) rows += this._spellRowHTML(m, id, false);
    let h = '<div class="trade-head"><h3>Zauber-Ränge</h3><span class="line"></span><span class="hint">Uralte Runen-Folianten im Gepäck: <b>' + tomes + '</b></span></div>' +
      '<div class="sch-ranks"><div class="sch-rank-req">';
    for (let r = 2; r <= 4; r++) {
      const q = UI_rankReq(r);
      if (q) h += '<span class="chip">Rang ' + UI_roman(r) + ' <b>' + q.tomes + '× ' + (q.tomes === 1 ? 'Foliant' : 'Folianten') + '</b> · ab Stufe <b>' + q.level + '</b></span>';
    }
    h += '</div>';
    h += rows ? '<div class="sch-rank-list">' + rows + '</div>'
      : '<div class="empty"><div class="ico">' + UI_icon('rune_tome') + '</div><h3>Noch keine Zauber</h3>Erlerne Zauber im Talentbaum (Charakter → Runenmagie). Hier steigerst du sie mit uralten Folianten.</div>';
    return h + '<div class="sch-tip">Folianten findest du in Runenstein-Truhen und bei Alpha-Bären und -Mammuts. Ränge bleiben beim Zurücksetzen der Talente erhalten.</div></div>';
  }

  _schDungeonsHTML() {
    const list = typeof RUNE_DUNGEONS !== 'undefined' && Array.isArray(RUNE_DUNGEONS) ? RUNE_DUNGEONS : UI_NONE;
    const hint = typeof MAGIC !== 'undefined' && MAGIC.DUNGEON_HINT ? MAGIC.DUNGEON_HINT : 'Portal-Schlüssel wird geschmiedet – bald betretbar';
    const sealed = typeof MAGIC !== 'undefined' && MAGIC.DUNGEON_SEALED ? MAGIC.DUNGEON_SEALED : 'Versiegelt';
    const col = { soul: '#8fdc7a', frost: '#7fd0ff', fire: '#ff8a3a' };
    let h = '<div class="trade-head"><h3>Runen-Dungeons</h3><span class="line"></span><span class="hint">Das Runenportal im Nordosten des Dorfes</span></div>' +
      '<div class="rd-intro"><span class="ico">' + UI_icon('portal') + '</span><p>„Drei Welten ruhen hinter dem Steinkreis, gebunden von Runenketten. Erst wenn die Schlüssel geschmiedet sind, öffnet sich das Portal.“</p></div><div class="rd-cards">';
    for (let i = 0; i < list.length; i++) {
      const dn = list[i];
      if (!dn) continue;
      const open = dn.status === 'open', lvl = Math.max(1, dn.level | 0), lowLvl = G.craft && G.craft.level < lvl;
      h += '<div class="rd-card' + (open ? ' open' : ' sealed') + '" data-dungeon="' + UI_esc(dn.id) + '" style="--dc:' + (col[dn.elem] || '#b48cff') + '"><div class="rd-art"><span class="ico">' + UI_icon(dn.icon || 'portal') +
        '</span><span class="rd-seal">' + UI_esc(open ? 'Geöffnet' : sealed) + '</span></div><div class="rd-name">' + UI_esc(dn.name) + '</div><div class="rd-meta"><span class="chip">' +
        UI_esc(dn.elemName || dn.elem || '') + '</span><span class="chip' + (lowLvl ? ' low' : '') + '">Empfohlen ab Stufe ' + lvl + '</span></div><div class="rd-desc">' + UI_esc(dn.desc || '') + '</div>' +
        '<div class="rd-status">Status: <b>' + UI_esc(open ? 'Geöffnet' : sealed) + '</b></div><div class="rd-key"><span class="ico">' + UI_icon('lock') + '</span>Portal-Schlüssel: ' + UI_esc(dn.keyName || '?') + '</div>' +
        '<div class="rd-hint">' + UI_esc(hint) + '</div><button class="vk-btn sm" type="button" data-act="dungeon-enter" data-dungeon="' + UI_esc(dn.id) + '" disabled>Portal betreten</button></div>';
    }
    return h + '</div>';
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
      if (this._backdropDown && !this._drop) this.closeMenus();
      this._backdropDown = false;
      return;
    }
    if (t === d.drop) { this._dropClose(); return; }       // v6: click beside the drop dialog cancels it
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
        this._dMagic = true; this._pickSpell = null;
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
      case 'sort': case 'sort-rarity':
        G.inv.sort(UI_HOTBAR, name === 'sort' ? 'type' : 'rarity');
        this._setPicked(null);
        this._sfx('ui', 0.6);
        break;
      case 'sort-other': {                                  // v6: chest / bag / saddlebag
        const o = this._otherInv();
        if (o && typeof o.sort === 'function') { o.sort(0, 'type'); this._setPicked(null); this._sfx('ui', 0.6); }
        break;
      }
      case 'drop': {                                        // v6: a picked player slot → drop dialog
        const pk = this._picked;
        if (pk && pk.key === 'p') { this._setPicked(null); this._dropOpen(pk.idx); }
        else this._footNote('Wähle zuerst einen Stapel aus deinem Inventar – oder ziehe ihn auf „Abwerfen“.', 'info');
        break;
      }
      case 'drop-all': this._dropAll(); break;
      case 'drop-ok': this._dropOk(); break;
      case 'drop-cancel': this._dropClose(); this._sfx('ui', 0.4); break;
      case 'stance': {
        const c = el.dataset.cid !== undefined ? this._creatureById(el.dataset.cid) : this.creature;
        if (c && cs && typeof cs.setStance === 'function' && cs.setStance(c, el.dataset.stance)) { this._sfx('ui', 0.6); this._dComp = true; this._dTame = true; }
        break;
      }
      // v6: smith services (tabs „Handel · Aufwerten · Sockeln“)
      case 'smith-tab': this._smithTabSet(el.dataset.stab); break;
      case 'smith-pick': this._smithRef = el.dataset.ref || null; this._dTrade = true; this._heavyT = 0; this._sfx('ui', 0.4); break;
      case 'smith-upgrade': this._smithDo('upgrade'); break;
      case 'smith-socket': this._smithDo('socket', el.dataset.gem); break;
      case 'smith-unsocket': this._smithDo('unsocket'); break;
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
      // v4
      case 'put-similar': this._putSimilar(); break;
      case 'travel-go': this._wmGo(); break;
      case 'travel-cancel': this._wmConfirmHide(); this._sfx('ui', 0.4); break;
      case 'ritual': this._ritual(el.dataset.cid); break;
      case 'summon': case 'dismiss': this._elemAct(name, el.dataset.cid); break;
      // v5: rune magic (tab „Runenmagie“ + scholar)
      case 'talent': this._learn(el.dataset.talent); break;
      case 'spell-pick': this._spellPick(el.dataset.spell); break;
      case 'bar-set': this._barSet(parseInt(el.dataset.bar, 10) || 0); break;
      case 'bar-clear': this._barClear(parseInt(el.dataset.bar, 10) || 0); break;
      case 'spell-rank': this._rankUp(el.dataset.spell); break;
      case 'staff-equip': this._magicRes(UI_mfn('equipStaff') ? G.magic.equipStaff(parseInt(el.dataset.idx, 10) || 0) : null); break;
      case 'staff-unequip': this._magicRes(UI_mfn('unequipStaff') ? G.magic.unequipStaff() : null); break;
      case 'socket': this._magicRes(UI_mfn('socket') ? G.magic.socket(parseInt(el.dataset.sock, 10) || 0, el.dataset.rune) : null); break;
      case 'unsocket': this._magicRes(UI_mfn('unsocket') ? G.magic.unsocket(parseInt(el.dataset.sock, 10) || 0) : null); break;
      case 'respec': this._respec(); break;
      case 'sch-tab': this._schTabSet(el.dataset.stab); break;
      case 'dungeon-enter': this.notify(typeof MAGIC !== 'undefined' && MAGIC.DUNGEON_HINT ? MAGIC.DUNGEON_HINT : 'Das Portal ist versiegelt.', 'info'); break;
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
    if (this._drop && t instanceof Element && this._d.drop.contains(t)) {         // v6: drop dialog — Enter ok, Escape cancel
      if (e.code === 'Enter' || e.code === 'NumpadEnter') { e.preventDefault(); this._dropOk(); }
      else if (e.code === 'Escape') { e.preventDefault(); this._dropClose(); }
      e.stopPropagation();
      return;
    }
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
    if (this.modal === 'bag') return this.bag ? this.bag.inv : null;          // v6: loot bag
    return null;
  }

  // v6: views with two slot panes (chest, companion, loot bag): a click moves the stack across
  _twoPane() { return this.modal === 'chest' || this.modal === 'tame' || this.modal === 'bag'; }

  _invOf(key) { return key === 'p' ? G.inv : (key === 'o' ? this._otherInv() : null); }

  // What a slot reference currently holds: the slot object (instance data included) or null.
  // Keys: p player, o other pane, e equipment, s saddle, a mount armour (v6).
  _slotItem(key, idx) {
    if (key === 'p' || key === 'o') {
      const inv = this._invOf(key);
      return inv ? (inv.slots[idx] || null) : null;
    }
    if (key === 'e') {
      const p = G.player;
      if (p && typeof p.equipItem === 'function') return p.equipItem(idx);
      const id = p && p.equip ? p.equip[idx] : null;
      return id ? { id, count: 1 } : null;
    }
    if (key === 's') {
      const c = this.creature;
      return c && c.saddled && c.def && c.def.saddle ? { id: c.def.saddle, count: 1 } : null;
    }
    if (key === 'a') {
      const c = this.creature;
      return c && c.armor && ITEMS[c.armor] ? { id: c.armor, count: 1 } : null;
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
        const over = e.target instanceof Element ? e.target.closest('.slot, [data-act="drop"]') : null;
        const tgt = over && over !== p.el && (over.dataset.inv || (over.dataset.act === 'drop' && p.key === 'p')) && this._d.modal.contains(over) ? over : null;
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
      if (tgt && this.modal !== null) {
        if (tgt.dataset.act === 'drop') { if (p.key === 'p') this._dropDo(p.idx, Infinity); else this._deny('Abwerfen kannst du nur aus deinem Inventar.'); }
        else this._move(p.key, p.idx, tgt.dataset.inv, this._slotIdx(tgt.dataset.inv, tgt));
      }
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

  // v6 (§23.17) Shift+click rules: (1) a picked slot → move; (2) e unequip · s bound saddle · a armour off; (3) two-pane views:
  // matching barding → onto the creature, else the whole stack across; (4) inventory + Shift: gear → equip, barding → hint,
  // staff → equip, else hotbar ⇄ backpack; (5) plain click as before.
  _slotClick(key, idx, shift, el) {
    const pk = this._picked;
    if (pk) {                                              // second click of a click-to-move
      this._setPicked(null);
      if (pk.key !== key || pk.idx !== idx) this._move(pk.key, pk.idx, key, idx);
      return;
    }
    const st = this._slotItem(key, idx);
    if (key === 'a' && !st) { this._footNote('Ziehe eine passende Panzerung hierher oder klicke sie im Inventar an.', 'info'); return; }
    if (!st) return;
    const p = G.player, cs = G.creatures, c = this.creature;
    if (key === 'e') { if (p && p.unequip(idx)) this._sfx('pickup', 0.6); else this._sfx('error', 0.5); return; }
    if (key === 's') { if (cs && c) cs.unequipSaddle(c); this._dTame = true; return; }
    if (key === 'a') { this._armorOff(); return; }
    const it = ITEMS[st.id];
    if (this._twoPane()) {
      if (key === 'p' && this.modal === 'tame' && it && it.type === 'barding' && c && c.tamed && it.species === c.species) { this._armorOn(idx); return; }
      this._quick(key, idx, Infinity);
      return;
    }
    if (key !== 'p') return;
    if (!it || !p) return;
    const gearSlot = GEAR.slotOf(st.id);
    if (shift) {
      if (gearSlot) { if (p.equipFromInventory(idx)) this._sfx('pickup', 0.7); else this._sfx('error', 0.5); return; }
      if (it.type === 'barding') { this._deny(); this.notify('Panzerungen legst du im Reittier-Menü an.', 'info'); return; }
      if (it.type === 'staff') { this._magicRes(UI_mfn('equipStaff') ? G.magic.equipStaff(idx) : null); return; }
      this._quickHotbar(idx);
      return;
    }
    if (gearSlot) {
      if (p.equipFromInventory(idx)) this._sfx('pickup', 0.7); else this._sfx('error', 0.5);
      return;
    }
    if (it.type === 'staff') {                             // v5: a rune staff is equipped through the magic system (not a player.equip slot)
      this._magicRes(UI_mfn('equipStaff') ? G.magic.equipStaff(idx) : null);
      return;
    }
    if (it.type === 'food' || (it.type === 'drink' && it.drinkable !== false && it.thirst > 0)) {
      p.consumeItem(st.id);
      return;
    }
    this._setPicked({ key, idx, el });
    this._sfx('ui', 0.4);
  }

  // v6: mount armour on / off through 50-creatures (refusals play the error sound there; the reason goes to the panel foot)
  _armorOn(invIdx) {
    const cs = G.creatures, c = this.creature;
    if (!cs || !c || typeof cs.equipArmor !== 'function') return;
    const r = cs.equipArmor(c, invIdx);
    if (r && r.ok) this._sfx('pickup', 0.7);
    else if (r && r.reason) this._footNote(r.reason, 'warn');
    this._dTame = true; this._dSlots = true;
  }

  _armorOff() {
    const cs = G.creatures, c = this.creature;
    if (!cs || !c || typeof cs.unequipArmor !== 'function') return;
    const r = cs.unequipArmor(c);
    if (r && r.ok) this._sfx('pickup', 0.6);
    else if (r && r.reason) this._footNote(r.reason, 'warn');
    this._dTame = true; this._dSlots = true;
  }

  // Moves (part of) a stack to the other pane (chest / companion / bag views).
  _quick(key, idx, count) {
    const from = this._invOf(key), to = key === 'p' ? this._otherInv() : G.inv;
    if (!from || !to || from === to) return;
    const s = from.slots[idx];
    if (!s) return;
    if (key === 'p' && this.modal === 'bag') { this._deny('In einen Beutebeutel legst du nichts hinein – wirf es ab.'); return; }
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
    if (max > 1 && !GEAR.hasInst(s)) {
      for (let i = a; i < b; i++) { const o = inv.slots[i]; if (o && GEAR.sameStack(o, s) && !GEAR.hasInst(o) && o.count < max) { target = i; break; } }
    }
    if (target < 0) for (let i = a; i < b; i++) if (!inv.slots[i]) { target = i; break; }
    if (target < 0) { this._deny(toHot ? 'Schnellleiste voll' : 'Rucksack voll'); return; }
    inv.move(idx, target);
    this._sfx('ui', 0.5);
  }

  // Generic move between two slot references (drag & drop / click-to-move). v6: instance data travels with the slot
  // (putAt / object swap), stacks merge only when GEAR.sameStack and plain.
  _move(ka, ia, kb, ib) {
    const p = G.player, cs = G.creatures, c = this.creature;
    if (ka === kb && ia === ib) return;
    const src = this._slotItem(ka, ia);
    if (!src) return;
    // equipment / saddle / armour as source
    if (ka === 'e') { if (kb === 'p' && p) { if (p.unequip(ia)) this._sfx('pickup', 0.6); else this._sfx('error', 0.5); } return; }
    if (ka === 's') { if (kb === 'p' && cs && c) { cs.unequipSaddle(c); this._dTame = true; } return; }
    if (ka === 'a') { if (kb === 'p') this._armorOff(); return; }
    // equipment / saddle / armour as target
    if (kb === 'e') {
      const fits = GEAR.slotOf(src.id) === ib;
      if (ka === 'p' && fits && p) { if (p.equipFromInventory(ia)) this._sfx('pickup', 0.7); else this._sfx('error', 0.5); }
      else this._deny(fits ? 'Lege es zuerst in dein Inventar.' : 'Das passt nicht in diesen Platz.');
      return;
    }
    if (kb === 's') {
      if (ka === 'p' && cs && c && c.def && src.id === c.def.saddle && !c.saddled) { cs.equipSaddle(c); this._dTame = true; }
      else this._deny(c && c.saddled ? 'Es trägt bereits einen Sattel.' : 'Das ist nicht der passende Sattel.');
      return;
    }
    if (kb === 'a') {
      const it = ITEMS[src.id];
      if (!it || it.type !== 'barding') this._deny('Hier passt nur eine Reittier-Panzerung.');
      else if (ka !== 'p') this._deny('Lege die Panzerung zuerst in dein Inventar.');
      else this._armorOn(ia);
      return;
    }
    const A = this._invOf(ka), B = this._invOf(kb);
    if (!A || !B) return;
    if (A === B) { if (A.move(ia, ib)) this._sfx('ui', 0.5); return; }
    if (kb === 'o' && this.modal === 'bag') { this._deny('In einen Beutebeutel legst du nichts hinein – wirf es ab.'); return; }
    if (!this._allowInto(kb, src.id)) { this._deny('Das frisst es nicht – nur Futter und Narkosebeeren.'); return; }
    const a = A.slots[ia], b = B.slots[ib];
    if (!a) return;
    const max = UI_stackMax(a.id);
    if (!b) {
      if (typeof B.putAt === 'function') { if (!B.putAt(ib, a)) return; }
      else B.slots[ib] = GEAR.slotCopy(a);
      A.slots[ia] = null;
    } else if (GEAR.sameStack(a, b) && !GEAR.hasInst(a) && max > 1) {
      const n = Math.min(a.count, max - b.count);
      if (n <= 0) return;
      b.count += n; a.count -= n;
      if (a.count <= 0) A.slots[ia] = null;
    } else {
      if (!this._allowInto(ka, b.id)) { this._deny('Das frisst es nicht – nur Futter und Narkosebeeren.'); return; }
      if (ka === 'o' && this.modal === 'bag') { this._deny('In einen Beutebeutel legst du nichts hinein – wirf es ab.'); return; }
      A.slots[ia] = b; B.slots[ib] = a;
    }
    G.events.emit('invChanged', A);
    G.events.emit('invChanged', B);
    this._sfx('pickup', 0.6);
  }

  // Right click: split a stack (single pane) or send half of it across (two panes). v6: Shift + right click on a player
  // slot → drop dialog (a single piece drops at once); only plain stacks split.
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
    if (e.shiftKey && key === 'p') { this._dropOpen(idx); return; }
    if (this._twoPane()) { this._quick(key, idx, Math.ceil(st.count / 2)); return; }
    if (st.count < 2 || GEAR.hasInst(st)) return;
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

  // ── v6: drop dialog (#ui-drop) ─────────────────────────────────────────────────────────────
  _dropOpen(idx) {
    const d = this._d, s = G.inv.slots[idx];
    if (!s || !ITEMS[s.id]) return;
    if (s.count <= 1) { this._dropDo(idx, 1); return; }
    this._drop = { idx, id: s.id, max: s.count };
    this._hideTip();
    d.dropIco.innerHTML = UI_icon(s.id);
    d.dropIco.className = 'ico ' + (UI_RARITY_CLS[UI_rarity(s.id)] || '');
    d.dropName.innerHTML = UI_instName(s.id, s.up) + ' <em>· ' + s.count + ' Stück</em>';
    d.dropRange.max = d.dropN.max = String(s.count);
    d.dropRange.value = d.dropN.value = String(s.count);
    d.dropN.classList.remove('bad');
    this._dropFill();
    d.drop.classList.remove('ui-hidden');
    this._sfx('ui', 0.4);
    d.dropN.focus();
    d.dropN.select();
  }

  _dropClose() {
    if (!this._drop) return;
    this._drop = null;
    const d = this._d;
    d.drop.classList.add('ui-hidden');
    const a = document.activeElement;
    if (a && d.drop.contains(a)) a.blur();
  }

  _dropAll() {
    const dr = this._drop;
    if (!dr) return;
    this._dropClose();
    this._dropDo(dr.idx, Infinity, dr.id);
  }

  _dropOk() {
    const dr = this._drop;
    if (!dr) return;
    // v6 final fix: 0 / empty / negative is refused (red field, dialog stays open) instead of silently dropping 1;
    // decimals round to the nearest whole number
    const fld = this._d.dropN;
    let n = Math.round(parseFloat(fld.value));
    if (!(n >= 1)) {
      fld.classList.remove('bad'); void fld.offsetWidth; fld.classList.add('bad');
      if (typeof fld.focus === 'function') { fld.focus(); if (typeof fld.select === 'function') fld.select(); }
      this._sfx('error', 0.5);
      return;
    }
    fld.classList.remove('bad');
    if (n > dr.max) n = dr.max;
    this._dropClose();
    this._dropDo(dr.idx, n, dr.id);
  }

  // range ↔ number field
  _dropSync(fromRange) {
    const d = this._d, dr = this._drop;
    if (!dr) return;
    if (fromRange) d.dropN.value = d.dropRange.value;
    else {
      let n = parseInt(d.dropN.value, 10);
      if (n >= 1) { d.dropN.classList.remove('bad'); if (n > dr.max) n = dr.max; d.dropRange.value = String(n); }
    }
    this._dropFill();
  }

  // filled part of the range track (shared range look: --v)
  _dropFill() {
    const d = this._d, dr = this._drop;
    if (!dr) return;
    const n = parseInt(d.dropRange.value, 10) || 1;
    d.dropRange.style.setProperty('--v', (dr.max > 1 ? ((n - 1) / (dr.max - 1)) * 100 : 100).toFixed(1) + '%');
  }

  _dropDo(idx, n, id) {
    const p = G.player, s = G.inv.slots[idx];
    if (!s || (id && s.id !== id)) { this._deny('Der Stapel hat sich verändert.'); return; }
    if (!p || typeof p.dropItem !== 'function') { this._deny('Abwerfen ist gerade nicht möglich.'); return; }
    const r = p.dropItem(idx, n);
    if (r && !r.ok && r.reason) this.notify(r.reason, 'warn');
    if (this._picked) this._setPicked(null);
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
      // v6: the hovered slot's instance (up / gem) — p / o / h / e / s / a
      let count = 1, inst = null, skey = '';
      const slot = el.classList.contains('slot') ? el : null;
      if (slot && slot.dataset.inv) {
        skey = slot.dataset.inv === 'h' ? 'p' : slot.dataset.inv;
        const st = this._slotItem(skey, this._slotIdx(slot.dataset.inv, slot));
        if (st && st.id === it.id) { count = st.count; inst = st; }
      } else if (slot && slot.dataset.ref) {
        // final fix: the smith's detail icon names its piece by crafting ref ('equip:head' | 'inv:12') — the tooltip
        // shows that instance (+N, gem); a worn piece is not compared with itself
        const ref = slot.dataset.ref, wornRef = ref.indexOf('equip:') === 0;
        const st = wornRef ? this._slotItem('e', ref.slice(6)) : this._slotItem('p', parseInt(ref.slice(4), 10) || 0);
        if (st && st.id === it.id) { count = st.count; inst = st; skey = wornRef ? 'e' : 'r'; }
      }
      const up = inst ? inst.up | 0 : 0, gem = inst && inst.gem ? inst.gem : null;
      let h = '<div class="tt-name ' + (UI_RARITY_CLS[UI_rarity(it.id)] || '') + '">' + UI_esc(it.name) + (up > 0 ? ' +' + up : '') +
        '</div><div class="tt-type">' + UI_typeLine(it) + '</div>';
      if (it.desc) h += '<div class="tt-desc">' + UI_esc(it.desc) + '</div>';
      const rows = UI_itemRows(it, up, gem);
      // weight (+ stack weight when hovering a slot)
      if (it.type === 'currency') rows.push(['Im Geldbeutel', UI_moneyText(UI_silver()), 'good']);     // coins weigh nothing and never fill a slot
      else rows.push(['Gewicht', UI_dec(it.weight, 2) + ' kg' + (count > 1 ? ' (Stapel ' + UI_dec(it.weight * count) + ' kg)' : ''), '']);
      h += UI_rowsHTML(rows);
      h += this._setTipHTML(it);
      if (skey !== 'e' && skey !== 's' && skey !== 'a') h += this._cmpTipHTML(it, up, gem, inst);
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
    if (kind === 'talent') return this._talentTip(id);
    if (kind === 'spell') return this._spellTip(id, el);
    if (kind === 'text') {
      const bar = id.indexOf('|');
      return bar < 0 ? '<div class="tt-desc">' + UI_esc(id) + '</div>'
        : '<div class="tt-name">' + UI_esc(id.slice(0, bar)) + '</div><div class="tt-desc">' + UI_esc(id.slice(bar + 1)) + '</div>';
    }
    return '';
  }

  // v6: set block „Runen-Set (2/5 angelegt)“ with the tier lines (.on gold / .off grey)
  _setTipHTML(it) {
    const S = it.set && GEAR.SETS[it.set] ? GEAR.SETS[it.set] : null;
    if (!S) return '';
    const eq = G.player && G.player.equip ? G.player.equip : null;
    let n = 0;
    if (eq) for (let i = 0; i < S.members.length; i++) for (const k in eq) if (eq[k] === S.members[i]) { n++; break; }
    let h = '<div class="tt-set"><div class="ts-head">' + UI_esc(S.name) + ' (' + n + '/' + S.members.length + ' angelegt)</div>';
    for (let i = 0; i < S.tiers.length; i++) {
      const t = S.tiers[i];
      h += '<div class="' + (n >= t.need ? 'on' : 'off') + '">' + t.need + ' Teile: ' + UI_esc(t.text) + '</div>';
    }
    return h + '</div>';
  }

  // v6: compare block against the worn piece of the same slot / the held weapon / the open creature's armour
  _cmpTipHTML(it, up, gem, inst) {
    const p = G.player;
    if (!p) return '';
    const slot = GEAR.slotOf(it.id);
    if (slot) {
      const worn = typeof p.equipItem === 'function' ? p.equipItem(slot) : null;
      const A = GEAR.itemStats(it.id, up, gem, UI_ST_A), B = GEAR.itemStats(worn ? worn.id : '', worn ? worn.up | 0 : 0, worn ? worn.gem || null : null, UI_ST_B);
      let rows = '';
      const keys = GEAR.STAT_KEYS;
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i], a = UI_num(A[k]), b = UI_num(B[k]);
        if (!a && !b) continue;
        rows += '<span>' + UI_esc(GEAR.STAT_LABEL[k] || k) + '</span><b>' + (a ? UI_statVal(k, a) : '—') + UI_deltaHTML(k, a - b) + '</b>';
      }
      return '<div class="tt-cmp"><div class="tc-head">' + (worn ? 'Verglichen mit: ' + UI_instName(worn.id, worn.up) : 'Nichts angelegt') + '</div>' +
        (rows ? '<div class="tt-rows">' + rows + '</div>' : '') + '</div>' + this._loadoutCmpHTML(p, slot, it.id, up, gem);
    }
    if (it.tool === 'pick' && it.pickTier > 0) {
      // v6 fix: a pick compares against the pick in hand — or, with none in hand, the best pick in the bag (tier + damage)
      const held = typeof p.heldSlot === 'function' ? p.heldSlot() : null;
      if (held && held === inst) return '';
      let ref = held && ITEMS[held.id] && ITEMS[held.id].tool === 'pick' ? held : null;
      const sl = G.inv && G.inv.slots;
      if (!ref && sl) {
        let bt = 0;
        for (let i = 0; i < sl.length; i++) {
          const s2 = sl[i], d2 = s2 ? ITEMS[s2.id] : null;
          if (s2 && s2 !== inst && d2 && d2.tool === 'pick' && UI_num(d2.pickTier) > bt) { bt = UI_num(d2.pickTier); ref = s2; }
        }
      }
      const rd = ref ? ITEMS[ref.id] : null;
      const ta = UI_num(it.pickTier), tb = rd ? UI_num(rd.pickTier) : 0;
      const a = UI_weaponDmg(it.id, up), b = rd ? UI_weaponDmg(ref.id, ref.up | 0) : 0;
      const rows = '<span>Abbaustufe</span><b>Stufe ' + ta + (rd ? UI_deltaNum(ta - tb, 1, '', 0) : '') + '</b>' +
        '<span>Schaden</span><b>' + a + (rd ? UI_deltaNum(a - b, 1, '', 0) : '') + '</b>';
      return '<div class="tt-cmp"><div class="tc-head">' + (rd ? 'Verglichen mit: ' + UI_instName(ref.id, ref.up) : 'Keine andere Spitzhacke dabei') + '</div><div class="tt-rows">' + rows + '</div></div>';
    }
    if ((it.type === 'weapon' || (it.type === 'tool' && it.dmg > 0)) && it.tool !== 'bow' && it.tool !== 'torch') {
      const held = typeof p.heldSlot === 'function' ? p.heldSlot() : null;
      if (held && held === inst) return '';                 // hovering the weapon in hand
      const hit = held ? ITEMS[held.id] : null;
      const ok = hit && (hit.type === 'weapon' || hit.type === 'tool') && hit.tool !== 'bow' && hit.dmg > 0;
      // (final fix: a socketed ruby's +10 % counts on both sides)
      const a = UI_weaponDmgGem(it.id, up, gem), b = ok ? UI_weaponDmgGem(held.id, held.up | 0, held.gem || null) : 0;
      const ca = UI_num(it.cooldown), cb = ok ? UI_num(hit.cooldown) : 0;
      let rows = '<span>Schaden</span><b>' + a + UI_deltaNum(a - b, 1, '', 0) + '</b>';
      if (ca > 0) rows += '<span>Abklingzeit</span><b>' + UI_dec(ca, 2) + ' s' + (ok && cb > 0 ? UI_deltaNum(ca - cb, -1, ' s', 2) : '') + '</b>';
      return '<div class="tt-cmp"><div class="tc-head">' + (ok ? 'Verglichen mit: ' + UI_instName(held.id, held.up) : 'Nichts angelegt') + '</div><div class="tt-rows">' + rows + '</div></div>';
    }
    if (it.type === 'barding' && this.modal === 'tame' && this.creature && this.creature.species === it.species) {
      const cur = this.creature.armor && ITEMS[this.creature.armor] ? this.creature.armor : null;
      const a = UI_num(it.armor), b = cur ? UI_num(ITEMS[cur].armor) : 0;
      return '<div class="tt-cmp"><div class="tc-head">' + (cur ? 'Verglichen mit: ' + UI_esc(itemName(cur)) : 'Nichts angelegt') + '</div><div class="tt-rows"><span>Schadensminderung</span><b>' +
        Math.round(a * 100) + ' %' + UI_deltaNum(Math.round(a * 100) - Math.round(b * 100), 1, ' %', 0) + '</b></div></div>';
    }
    return '';
  }

  // final fix (§23 mapping note 1): „what if“ of the whole loadout — GEAR.compute of the current gear and of the gear
  // with the hovered piece in its slot (set bonuses gained / lost, armour after the cap / armorMod). Tooltip only.
  _loadoutCmpHTML(p, slot, id, up, gem) {
    if (typeof GEAR.compute !== 'function' || !p.equip || typeof p.equip !== 'object') return '';
    const eq = UI_WI_EQ, me = UI_WI_META, slots = GEAR.SLOTS, pm = p.equipMeta && typeof p.equipMeta === 'object' ? p.equipMeta : null;
    for (let i = 0; i < slots.length; i++) {
      const sl = slots[i], m = pm && pm[sl] ? pm[sl] : null, o = me[sl] || (me[sl] = { up: 0, gem: null });
      eq[sl] = p.equip[sl] || null; o.up = m ? m.up | 0 : 0; o.gem = m && m.gem ? m.gem : null;
    }
    const held = typeof p.heldSlot === 'function' ? p.heldSlot() : null;
    let cur, nxt;
    try {
      cur = GEAR.compute(p.equip, pm, held, UI_WI_A);
      eq[slot] = id; me[slot].up = up | 0; me[slot].gem = gem || null;
      nxt = GEAR.compute(eq, me, held, UI_WI_B);
    } catch (err) { return ''; }
    const mg = G.magic;
    const cap = (a) => { const v = UI_num(a); return mg && typeof mg.armorMod === 'function' ? UI_num(mg.armorMod(v), Math.min(v, 0.75)) : Math.min(v, 0.75); };
    let rows = '';
    const keys = GEAR.STAT_KEYS;
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      let a = UI_num(nxt[k]), b = UI_num(cur[k]);
      if (k === 'armor') { a = cap(a); b = cap(b); }
      if (Math.abs(a - b) < 1e-6) continue;
      rows += '<span>' + UI_esc(GEAR.STAT_LABEL[k] || k) + '</span><b>' + (a ? UI_statVal(k, a) : '—') + UI_deltaHTML(k, a - b) + '</b>';
    }
    // set tiers that switch on / off
    let sets = '';
    const on = (list, set, need) => { for (let i = 0; i < list.length; i++) if (list[i].set === set && list[i].need === need) return !!list[i].on; return false; };
    const tierLine = (b, gain) => {
      const S = GEAR.SETS[b.set];
      sets += '<div class="tc-set ' + (gain ? 'tt-up' : 'tt-down') + '">' + (gain ? 'Set-Bonus aktiv: ' : 'Set-Bonus entfällt: ') + UI_esc(S ? S.name : b.set) +
        ' (' + b.need + ' Teile) – ' + UI_esc(b.text || '') + '</div>';
    };
    const cb = Array.isArray(cur.bonuses) ? cur.bonuses : UI_NONE, nb = Array.isArray(nxt.bonuses) ? nxt.bonuses : UI_NONE;
    for (let i = 0; i < cb.length; i++) if (cb[i].on && !on(nb, cb[i].set, cb[i].need)) tierLine(cb[i], false);
    for (let i = 0; i < nb.length; i++) if (nb[i].on && !on(cb, nb[i].set, nb[i].need)) tierLine(nb[i], true);
    if (!rows && !sets) return '';
    return '<div class="tt-cmp tt-loadout"><div class="tc-head">Gesamtwerte nach dem Anlegen</div>' + (rows ? '<div class="tt-rows">' + rows + '</div>' : '') + sets + '</div>';
  }

  _slotHint(key, it) {
    if (key === 'e') return '<kbd>Klick</kbd> Ablegen';
    if (key === 's') return 'Fest an das Tier gebunden';
    if (key === 'a') return '<kbd>Klick</kbd> Panzerung abnehmen';
    if (key !== 'p' && key !== 'o') return '';
    if (this.modal === 'bag') return key === 'o' ? '<kbd>Klick</kbd> Aufnehmen · <kbd>Rechtsklick</kbd> Hälfte' : '';
    const c = this.creature;
    if (this.modal === 'tame' && key === 'p' && it.type === 'barding' && c && c.tamed && it.species === c.species) return '<kbd>Klick</kbd> Dem Tier anlegen';
    if (this._twoPane()) return '<kbd>Klick</kbd> Übertragen · <kbd>Rechtsklick</kbd> Hälfte';
    if (key !== 'p') return '';
    const drop = '<br><kbd>Shift</kbd>+<kbd>Rechtsklick</kbd> Abwerfen';
    if (GEAR.slotOf(it.id)) return '<kbd>Klick</kbd> Anlegen' + drop;
    if (it.type === 'barding') return 'Anlegen im Reittier-Menü' + drop;
    if (it.type === 'staff') return '<kbd>Klick</kbd> Als Runenstab anlegen' + drop;
    if (it.type === 'food') return '<kbd>Klick</kbd> ' + (!(it.hunger > 0) && it.thirst > 0 ? 'Trinken' : 'Essen') + drop;
    if (it.type === 'drink' && it.drinkable !== false && it.thirst > 0) return '<kbd>Klick</kbd> Trinken' + drop;
    return '<kbd>Klick</kbd> Aufnehmen · <kbd>Shift</kbd>+<kbd>Klick</kbd> Schnellleiste ⇄ Rucksack' + drop;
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
    this._syncSensUi(true);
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

  // which: 'main' | 'keys' | 'slots' (v4: save slots & files)
  _pauseView(which) {
    const d = this._d, keys = which === 'keys', slots = which === 'slots';
    this._pauseWhich = keys || slots ? which : 'main';
    this._slotArm = null;                                  // an armed overwrite / delete never survives a view change
    d.pauseMain.classList.toggle('ui-hidden', keys || slots);
    d.pauseKeys.classList.toggle('ui-hidden', !keys);
    d.pauseSlots.classList.toggle('ui-hidden', !slots);
    d.pausePanel.classList.toggle('wide', keys || slots);
    d.pausePanel.classList.toggle('slots', slots);
    d.pauseTitle.textContent = keys ? 'Steuerung' : (slots ? 'Spielstände' : 'Rast');
    d.pauseSub.textContent = keys ? 'So bewegst du dich durch den Norden' : (slots ? 'Automatische Sicherung, drei Slots und Dateien' : 'Das Spiel ist angehalten');
    if (keys || slots) this._pauseStatus('', false);
    if (slots) {
      if (G.input) G.input.exitLock();                     // the pause menu released it already; stays free for the buttons
      this._renderSlots();
    }
  }

  // ── v4 (§21.3): save slots ─────────────────────────────────────────────────────────────────────────────────────
  _slotInfo(i) {
    const s = UI_saveFn('slotInfo');
    if (!s) return null;
    try { return s.slotInfo(i) || null; } catch (err) { return null; }
  }

  _renderSlots() {
    const d = this._d, arm = this._slotArm;
    let h = '';
    for (let i = 0; i <= 3; i++) {
      const info = this._slotInfo(i), filled = !!info, bad = filled && typeof info.bad === 'string' && !!info.bad;
      const desc = !filled ? 'Leer' : bad ? 'Beschädigt – ' + info.bad
        : (typeof SaveFormat !== 'undefined' ? SaveFormat.describe(info) : 'Tag ' + info.day + ' · Stufe ' + info.level);
      let time = '';
      if (filled && UI_num(info.t) > 0) {
        try { time = new Date(info.t).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' }); } catch (err) { time = ''; }
      }
      if (filled && UI_num(info.play) > 0) time += (time ? ' · ' : '') + 'Spielzeit ' + UI_playTime(info.play);
      const armSave = !!arm && arm.act === 'slot-save' && arm.slot === i, armDel = !!arm && arm.act === 'slot-delete' && arm.slot === i;
      if (bad) time = '';
      h += '<div class="save-slot' + (filled ? ' filled' : ' vacant') + (bad ? ' bad' : '') + (i === 0 ? ' auto' : '') + '" data-slot="' + i + '">' +
        '<span class="ss-ico">' + UI_icon('save_slot') + '<b>' + (i === 0 ? 'A' : i) + '</b></span>' +
        '<div class="ss-main"><div class="ss-name">' + UI_SLOT_NAMES[i] + (i === 0 ? '<small>wird regelmäßig überschrieben</small>' : '') + '</div>' +
        '<div class="ss-info">' + UI_esc(desc) + '</div><div class="ss-time">' + UI_esc(time) + '</div></div><div class="ss-btns">' +
        (i > 0 ? '<button class="vk-btn sm' + (armSave ? ' danger' : '') + '" type="button" data-act="slot-save" data-slot="' + i + '">' + (armSave ? 'Überschreiben?' : 'Speichern') + '</button>' : '') +
        '<button class="vk-btn sm primary" type="button" data-act="slot-load" data-slot="' + i + '"' + (filled && !bad ? '' : ' disabled') + '>Laden</button>' +
        (i > 0 ? '<button class="vk-btn sm' + (armDel ? ' danger armed' : ' danger') + '" type="button" data-act="slot-delete" data-slot="' + i + '"' + (filled ? '' : ' disabled') + '>' +
          (armDel ? 'Wirklich löschen?' : 'Löschen') + '</button>' : '') + '</div></div>';
    }
    // v4 fix round: one level of undo for whatever replaced the autosave (slot load, file import, Neue Saga)
    const sp = UI_saveFn('prevInfo');
    let prev = null;
    try { prev = sp ? sp.prevInfo() : null; } catch (err) { prev = null; }
    if (prev && !prev.bad) {
      let time = '';
      if (UI_num(prev.t) > 0) { try { time = new Date(prev.t).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' }); } catch (err) { time = ''; } }
      if (UI_num(prev.play) > 0) time += (time ? ' · ' : '') + 'Spielzeit ' + UI_playTime(prev.play);
      h += '<div class="ss-prev"><div class="ss-main"><div class="ss-name">Stand vor dem letzten Laden<small>Rückgängig: tauscht ihn mit dem aktuellen Spiel</small></div>' +
        '<div class="ss-info">' + UI_esc(typeof SaveFormat !== 'undefined' ? SaveFormat.describe(prev) : 'Tag ' + prev.day + ' · Stufe ' + prev.level) + '</div>' +
        '<div class="ss-time">' + UI_esc(time) + '</div></div><div class="ss-btns">' +
        '<button class="vk-btn sm" type="button" data-act="slot-restore">Wiederherstellen</button></div></div>';
    }
    d.pauseSlotsList.innerHTML = h;
  }

  _onSlotClick(e) {
    const b = e.target instanceof Element ? e.target.closest('button[data-act]') : null;
    if (!b || b.disabled || !this.pauseOpen) return;
    const act = b.dataset.act, i = parseInt(b.dataset.slot, 10);
    if (act === 'slot-restore') {
      this._slotArm = null;
      const sr = UI_saveFn('restorePrev');
      let ok = false;
      try { ok = !!(sr && sr.restorePrev()); } catch (err) { console.error('[UI] restoring the earlier state failed:', err); }
      if (ok) { this._pauseStatus('Früherer Stand wiederhergestellt.', false); this.closePause(); return; }
      this._renderSlots();
      this._pauseStatus('Wiederherstellen fehlgeschlagen.', true);
      this._sfx('error', 0.6);
      return;
    }
    if (!(i >= 0 && i <= 3)) return;
    const s = G.save, arm = this._slotArm, armed = !!arm && arm.act === act && arm.slot === i;
    const filled = !!this._slotInfo(i), name = UI_SLOT_NAMES[i];
    if (act === 'slot-save') {
      if (i < 1) return;
      if (filled && !armed) {                              // overwriting needs a second click
        this._slotArm = { act, slot: i };
        this._renderSlots();
        this._pauseStatus(name + ' ist belegt – noch ein Klick überschreibt ihn.', false);
        this._sfx('ui', 0.6);
        return;
      }
      this._slotArm = null;
      let ok = false;
      try { ok = !!(s && typeof s.saveSlot === 'function' && s.saveSlot(i)); } catch (err) { console.error('[UI] saving the slot failed:', err); }
      this._renderSlots();
      this._pauseStatus(ok ? 'In ' + name + ' gespeichert.' : 'Speichern fehlgeschlagen – ist der Browser-Speicher verfügbar?', !ok);
      if (!ok) this._sfx('error', 0.6);
    } else if (act === 'slot-load') {
      this._slotArm = null;
      let ok = false;
      try { ok = !!(s && typeof s.loadSlot === 'function' && s.loadSlot(i)); } catch (err) { console.error('[UI] loading the slot failed:', err); }
      if (ok) { this._pauseStatus(i === 0 ? 'Spielstand geladen.' : name + ' geladen.', false); this.closePause(); return; }
      const inf = this._slotInfo(i);
      this._renderSlots();
      this._pauseStatus(inf && inf.bad ? name + ' ist beschädigt: ' + inf.bad : (filled ? 'Laden fehlgeschlagen.' : name + ' ist leer.'), true);
      this._sfx('error', 0.6);
    } else if (act === 'slot-delete') {
      if (i < 1) return;
      if (!armed) {
        this._slotArm = { act, slot: i };
        this._renderSlots();
        this._pauseStatus('Noch ein Klick löscht ' + name + ' unwiderruflich.', true);
        this._sfx('ui', 0.6);
        return;
      }
      this._slotArm = null;
      let ok = false;
      try { ok = !!(s && typeof s.deleteSlot === 'function' && s.deleteSlot(i)); } catch (err) { console.error('[UI] deleting the slot failed:', err); }
      this._renderSlots();
      this._pauseStatus(ok ? name + ' gelöscht.' : 'Löschen fehlgeschlagen.', !ok);
    }
  }

  // ── v4: JSON files (export as download, import through the shared <input type=file id=save-file>) ──────────────
  _exportFile() {
    if (!this.pauseOpen) return;
    const s = UI_saveFn('exportText');
    this._slotArm = null;
    let text = null;
    try { text = s ? s.exportText() : null; } catch (err) { console.error('[UI] export failed:', err); text = null; }
    if (typeof text !== 'string' || !text) { this._pauseStatus('Es gibt noch keinen Spielstand, der gespeichert werden könnte.', true); this._sfx('error', 0.6); return; }
    const name = typeof SaveFormat !== 'undefined' && SaveFormat.FILE_NAME ? SaveFormat.FILE_NAME : 'valkrym-save.json';
    let url = '';
    try {
      url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url; a.download = name; a.rel = 'noopener'; a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      a.remove();
      this._pauseStatus('Spielstand als Datei gespeichert (' + name + ').', false);
      this._sfx('ui', 0.7);
    } catch (err) {
      this._pauseStatus('Die Datei konnte nicht erstellt werden.', true);
      this._sfx('error', 0.6);
    }
    if (url) setTimeout(() => { try { URL.revokeObjectURL(url); } catch (err) { /* already gone */ } }, 1500);
  }

  // Opens the file picker (must run synchronously inside the click). ctx: 'pause' | 'title'.
  _pickFile(ctx) {
    const d = this._d;
    if (ctx === 'title' ? (!this.ready || this._starting || G.state.started) : !this.pauseOpen) return;
    this._importCtx = ctx;
    this._slotArm = null;
    if (G.input) G.input.exitLock();
    try { d.saveFile.value = ''; } catch (err) { /* read-only in old engines */ }
    try { d.saveFile.click(); }
    catch (err) { this._importResult({ ok: false, reason: 'Die Dateiauswahl konnte nicht geöffnet werden.' }, ctx); }
  }

  _onFile() {
    const d = this._d, inp = d.saveFile;
    const ctx = this._importCtx || (G.state.started ? 'pause' : 'title');
    const f = inp.files && inp.files.length ? inp.files[0] : null;
    const reset = () => { try { inp.value = ''; } catch (err) { /* ignore */ } inp.blur(); };
    if (!f) { reset(); return; }
    const max = typeof SaveFormat !== 'undefined' && SaveFormat.MAX_BYTES > 0 ? SaveFormat.MAX_BYTES : 8 * 1024 * 1024;
    if (f.size > max) { reset(); this._importResult({ ok: false, reason: 'Die Datei ist zu groß (höchstens 8 MB).' }, ctx); return; }
    let rd = null;
    try { rd = new FileReader(); } catch (err) { rd = null; }
    if (!rd) { reset(); this._importResult({ ok: false, reason: 'Die Datei konnte nicht gelesen werden.' }, ctx); return; }
    rd.onload = () => this._importText(typeof rd.result === 'string' ? rd.result : '', ctx);
    rd.onerror = () => this._importResult({ ok: false, reason: 'Die Datei konnte nicht gelesen werden.' }, ctx);
    try { rd.readAsText(f); }
    catch (err) { this._importResult({ ok: false, reason: 'Die Datei konnte nicht gelesen werden.' }, ctx); }
    reset();                                               // the reader keeps its own File reference
  }

  _importText(text, ctx) {
    const s = UI_saveFn('importText');
    if (!s) { this._importResult({ ok: false, reason: 'Das Laden aus Dateien ist gerade nicht möglich.' }, ctx); return; }
    // the title screen may have been left (or the pause closed) while the file was read: the import still counts
    if (ctx === 'title' && G.state.started) ctx = 'pause';
    const calls = this._noteCalls;
    let res = null;
    try { res = s.importText(text); } catch (err) { console.error('[UI] import failed:', err); res = null; }
    if (!res || typeof res !== 'object') res = { ok: false, reason: 'Der Spielstand konnte nicht geladen werden.' };
    this._importResult(res, ctx, calls);
  }

  _importResult(res, ctx, calls = -1) {
    const d = this._d, ok = !!res.ok, reason = String(res.reason || (ok ? '' : 'Der Spielstand konnte nicht geladen werden.'));
    if (ctx === 'title' && !G.state.started) {
      if (ok) {                                            // written as the autosave → start the saga from it
        this._start(true);
        if (G.state.started && this._noteCalls === calls) this.notify('Spielstand aus Datei geladen', 'info');
      } else {
        d.startStatus.textContent = reason;
        d.startStatus.classList.add('bad');
        this._sfx('error', 0.6);
      }
      return;
    }
    if (ok) {
      if (this.pauseOpen) { this._pauseStatus('Spielstand aus Datei geladen', false); this.closePause(); }
      if (this._noteCalls === calls || calls < 0) this.notify('Spielstand aus Datei geladen', 'info');
    } else if (this.pauseOpen) {
      this._pauseStatus(reason, true);
      this._sfx('error', 0.6);
    } else this.notify(reason, 'warn');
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
    // the old saga stays restorable once („Stand vor dem letzten Laden“ in the slots view)
    try { if (G.save && typeof G.save.backupAuto === 'function') G.save.backupAuto(); } catch (err) { console.error('[UI] backing up the save failed:', err); }
    // Stop the running game first so that an autosave on unload cannot bring the old saga back.
    G.state.started = false;
    try { if (G.save) G.save.clear(); } catch (err) { console.error('[UI] clearing the save failed:', err); }
    this._pauseStatus('Eine neue Saga beginnt …', false);
    location.reload();
  }
}
