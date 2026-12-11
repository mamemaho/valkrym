# 00-core.js — notes (extensions / assumptions; nothing in the contract was removed or renamed)

## Data decisions
- `cooked_meat` recipe belongs to the starter engram `e_basics` (it needs the campfire piece that lives there).
- `bow.dmg = 0`: arrow damage/torpor come from the ammo item (`ITEMS.arrow.dmg = 22`, `tranq_arrow` 3 / 55 torpor).
  The bow additionally carries `ammo: ['arrow','tranq_arrow']`, `projectileSpeed: 45`.
- Fists are not an item (brief: 5 dmg) — combat owns that constant.
- `deer` is not tameable but still has non-zero `torporMax` (60) / `tameNeed` (40) so nobody divides by zero.
- `needsWorkbench: true` only for `furnace` and `karve`.
- Engram costs sum to 105 points; levels 2..15 grant 98 (`3 + floor(level/2)`), everything is unlockable at level 16.
- Extra, optional fields (safe to ignore): every item `color` (hex string); hand items `knockback`, `anim`
  (`'chop'|'swing'|'stab'|'shoot'`); `torch.light`; drinks `drinkable` (bool); `round_shield.stamina` (block cost);
  `narco_berries.torporSelf = 20`; recipes `xp`; build pieces `hp`; `ERAS[i].key` (`'era1'..`) + `desc`;
  creatures `desc`, `turnSpeed` (rad/s), `ability` (`null|'jump'|'roar'|'stomp'`), `color`.

## API extensions
- `SeededRNG`: accepts string seeds; `chance(p)`.
- `EventBus.on()` returns an unsubscribe function; `once(name, fn)`.
- `Inventory`: `size`, `owner`, `get(i)`, `spaceFor(id)`, `canAdd(id, n)`, `freeSlots()`, `sort(from = 0)`,
  `hotbarSize` (placement preference only: with `hotbarSize > 0` new stacks of resources/ammo/armor/saddles go to the
  slots behind the hotbar first, tools/weapons/food/drink go to the hotbar first; `G.inv.hotbarSize = 8`).
  `remove()` takes from the last slots first. `add()` of an unknown id warns and returns the full count.
  `consume()`/`sort()`/`deserialize()` emit `invChanged` exactly once. `deserialize` accepts `{id,count}` or `[id,count]`.
- `InputManager`: `released(code)`, `press(code)` / `release(code)` (programmatic input for tests / on-screen buttons),
  `reset()`, `lockRefused`, `mouseX/mouseY`. `wheel` sign: `+1` = wheel down. `consume()` returns whether the edge was set.
  - Mouse buttons / wheel only count when the event target is the game canvas, `#game`, or the bare page (or the pointer
    is locked). **HUD overlays must therefore be `pointer-events: none`** (interactive widgets opt back in) — clicks on
    UI widgets never reach gameplay.
  - After the browser takes the pointer lock away during gameplay, `openPause()` is called and the `Escape` *edge* is
    swallowed for 300 ms, so an Esc-driven pause toggle in the UI does not immediately close the pause menu again.
  - Thumb mouse buttons / middle click are `preventDefault`ed on the game surface once started; Alt, Backspace,
    PageUp/Down, Home/End are prevented as well (besides the keys the contract lists); Ctrl+Shift+I/J/C stay free.
- `makeCanvasTexture` options: `repeat`, plus `nearest`, `anisotropy` (default 4).
- `Mats`: `names`, `has(name)`, `texture(name)` (cached CanvasTexture behind a material, or null — clone before changing
  `repeat`), `basic(hex, {opacity, doubleSide, fog})` (cached MeshBasicMaterial), extra material `chainmail` (strong ring
  pattern; `iron` has a subtle one). `Mats.color` also accepts `emissiveIntensity`, `metal`, `opacity`, `doubleSide`.
  Unknown names warn once and return grey; a few near-miss aliases (`planks`, `metal`, `steel`, …) resolve silently.
  Metals (`iron`, `ironDark`, `bronze`, `gold`, `chainmail`) and `eye` are `MeshStandardMaterial`, everything else Lambert.
- `fbm2` rotates each octave (~37°) to hide the value-noise lattice; output stays ~0.1..0.93, mean 0.5.

## Integration pass (pointer lock)
- `InputManager._selfUnlock`: set by `exitLock()` when it really releases a lock. The following `pointerlockchange`
  (which arrives a frame or more later) is then treated as "ours": it never opens the pause menu, and if the panel
  that asked for the cursor has been closed in the meantime the lock is requested again. Without it, opening and
  closing a menu quickly ended in a spurious pause.
- A lock that is *granted* late, while a menu / the pause screen is already open, is handed straight back.

## v2 – Kattegat (CONTRACT §19.2 / §19.3; covers `00-core.js` and `05-icons.js`)

### Items (bought from traders / dropped — no recipes, no engrams)
| id | name | type | numbers |
|---|---|---|---|
| `hacksilver` | Hacksilber | `currency` | `value: 1`, weight 0, stack 9999 |
| `gold_coin` | Goldmünze | `currency` | `value: 100`, weight 0, stack 9999 |
| `wolf_pelt` | Wolfsfell | resource | stack 50, weight 0.6 |
| `bear_pelt` | Bärenpelz | resource | stack 20, weight 2.0 |
| `mammoth_tusk` | Mammut-Stoßzahn | resource | stack 10, weight 6.0 (heavy on purpose) |
| `heal_mead` | Heil-Met | food | hunger 0, thirst 15, hp 60, stack 10, weight 0.4 |
| `berserker_mead` | Berserker-Met | food | hunger 0, thirst 10, hp 0, `buff: { id: 'berserker', duration: 300 }` |
| `skald_stew` | Skalden-Eintopf | food | hunger 55, thirst 20, hp 0, `buff: { id: 'skald', duration: 600 }` |
| `war_axe` | Kriegsaxt | weapon, `tool: 'axe'` | dmg 30, cooldown 0.66 (≈ 45 dps), range 2.6, stamina 9, knockback 4.5, weight 4.0, woodMult 0.5 |
| `frostbite_axe` | Frostbiss-Axt | weapon, `tool: 'axe'` | dmg 36, cooldown 0.62, range 2.7, stamina 9, knockback 4, weight 3.6, woodMult 0.5, `frost: 10` |

For comparison: spear 18 / 0.75 s (24 dps), iron_axe 24 / 0.6 s (40 dps), iron_sword 34 / 0.55 s (62 dps, knockback 3).
The war axe trades speed for impact (heavier single hits, 1.5× the sword's knockback); the rune axe out-damages the
sword only through its frost bonus against creatures (46 per hit → ≈ 74 dps). Both keep `anim: 'chop'` and fell trees badly.

### Currency redirect (every `Inventory`)
- Private helpers: `CORE_wallet()` → `G.craft` if it has `addCurrency`, else `null`; `CORE_typeRank(id)` (sort rank; known item
  with an unlisted type → 50, unknown id → 99, so the comparator can never return NaN). `CORE_TYPE_ORDER.currency = 9`.
- `add(currencyId, n)` with a wallet: `G.craft.addCurrency(id, n)`, returns 0, no slot, no `invChanged`. Without a wallet
  (core alone in the harness, `G.craft` null or without the method) currency stacks like any item (stack 9999, weight 0).
- `spaceFor` → `Infinity` / `canAdd` → `true` for currency **while a wallet exists**. Deliberate reading of "unlimited room":
  without a wallet the real slot space is reported, so a pre-check never promises room that `add()` would not have.
- `deserialize`: saved currency stacks are paid into the wallet and leave no slot (only when a wallet exists; non-finite
  counts are dropped). `LOOP_LOAD_ORDER` restores `craft` before `inv`/`building`/`creatures`, so the swept amount is added
  on top of the restored `silver` — that order must stay.
- `transferTo()` of a legacy currency stack into any other inventory therefore also lands in the wallet.
- `count / has / consume / remove` never see the wallet (as specified).
- `formatMoney(silver)`: floors, treats NaN/undefined as 0; negative amounts get a leading `-` (`-150` → `"-1 Goldmünze 50 Hacksilber"`).
  The gold rate is read from `ITEMS.gold_coin.value`.

### Drops
Appended behind the unchanged v1 entries (`chance` = probability that the entry drops at all, default 1):
boar `hacksilver 1–4 @0.5` · wolf `wolf_pelt 1–1 @0.7`, `hacksilver 3–8` · bear `bear_pelt 1–1`, `hacksilver 10–20` ·
mammoth `mammoth_tusk 1–2`, `hacksilver 25–45` · deer/horse: nothing new.
"wolf_pelt 0–1, chance ≈ 0.7" is encoded as `min 1, max 1, chance 0.7` (0 or 1 pelt, 70 %): with `min: 0` the effective
rate would have dropped to 35 %, and a consumer that ignores `chance` still behaves sensibly.

### Icons (`05-icons.js`)
- New draw ids: the ten item ids above plus `village`, `quest`, `quest_hunt`, `quest_gather`, `quest_tame`, `buff_berserker`,
  `buff_skald`, `npc_smith`, `npc_stable`, `npc_inn`, `npc_captain`, `alpha`, `treasure`, `voyage`, `rest`, `rumor`.
- Families: buffs are bronze medallions like the skills (red bear / blue lyre); `village` and `voyage` share a dark badge with a
  gold rim (helmet / compass rose); the three quest categories are a pinned parchment notice with the glyph; the four traders
  are painted trade signs (charcoal anvil, green horseshoe, red tankard, blue longship); `quest` is the grey monolith with
  golden runes (≠ `era1`, the mossy stone with blue runes); `treasure` is the open chest (≠ `chest`, the build piece).
- Aliases (lower-case, only used when no draw id matches): `silver|coin|coins|money|wallet → hacksilver`, `gold → gold_coin`,
  `smith`, `stable|stablemaster`, `inn|innkeeper|tavern`, `captain` → `npc_*` (so trader ids work directly), `berserker`, `skald`
  → `buff_*`, `hunt`, `gather` → `quest_*`, `quests|queststone → quest`, `kattegat → village`, `travel → voyage`,
  `rumour → rumor`, `treasure_chest → treasure`. `tame` keeps pointing at `beastmaster` (v1) — use `quest_tame`.
- Checked on a contact sheet at 96 / 48 / 32 / 22 px on the panel colour and in the real inventory; pixel bounds of all new
  icons stay inside 1.0 … 47.3 of the 48-unit box.

### Things other modules have to handle (no exhaustive `switch` on item type exists; all are if-chains with a fall-through)
- `90-ui.js` `UI_TYPE_LABEL` has no `currency` entry (falls back to „Gegenstand“) → „Währung“; tooltip rows for `buff` / `frost`.
- `40-player.js` „Du bist satt.“ gate: items with `buff` must always count as useful (`berserker_mead` has hunger 0 / hp 0).
- `60-combat.js`: `tool === 'axe'` gives both axes the woodcutting skill bonus on trees and the apple-tree special case; with
  `woodMult: 0.5` that is intended. `frost` needs its consumer.
- `30-models.js` `MDL_itemGeo` is a per-id switch with a leather-pouch default → needs cases for the two axes and three consumables.
- `50-creatures.js` must honour `chance`; `_giveLoot` reports currency as fully added (add returns 0), which keeps "+N Hacksilber"
  in the one aggregated loot line.
- Money prices must never be cost objects (`G.inv.has({ hacksilver: n })` is always false with a wallet).

## v3 – längerer Tag-Nacht-Zyklus
- `DAY_LENGTH` 480 → **1320** real seconds (22 min) per full cycle. It is now the *total* real length of the cycle, not a
  linear rate: `G.world` runs the clock at a variable speed (≈ 70 % bright day, ≈ 30 % twilight + night). Any code that
  converts real seconds to `world.time` must use `G.world.timeRate(t)` instead of `1 / DAY_LENGTH` (in `src/` no such
  code exists outside `20-world.js` today). Likewise `(day + time) · DAY_LENGTH` is no longer elapsed real seconds – the
  release gate `tests/regress/gate.cjs:67` still does this with a hard-coded 480 and must count simulated seconds instead.

## v4 – Savegame-Slots, Elementare, Runenaltar (CONTRACT §21.1 / §21.2 / §21.5 / §21.6)

### `SaveFormat` (shared top-level, pure, no `G`; placed right after `formatMoney`)
- Constants exactly as §21.2 (`FORMAT`, `VERSION 1`, `GAME`, `FILE_NAME`, `MAX_BYTES = 8 MiB` measured as `text.length`, `SLOTS 3`,
  `SLOT_KEYS`, `SETTINGS_KEY`). Private helpers `CORE_isPlain`, `CORE_isObjOrArr`, `CORE_saveFail`, `CORE_SAVE_REQUIRED`, `CORE_SAVE_OPTIONAL`.
- `slotKey(i)`: only the numbers 0..3 (integers) map; `'1'`, `1.5`, `4`, `-1` → `null`.
- `wrap(data)` → `{ format, version, exported (ISO), game, data }` (data is not copied).
- `parse(text)`: whitespace-only text counts as empty; a leading UTF-8 BOM is stripped before `JSON.parse`. Every result is
  `{ ok, reason, data }`; failures have `data: null`, success has `reason: ''` and `data` = the bare save (never the wrapper).
- `validate(obj)` order (first failure wins): not a plain object → „enthält keinen …“ · `format` present and ≠ `'valkrym-save'` →
  „Unbekanntes Dateiformat …“ · wrapper `version` > 1 → „neueren VALKRYM-Version“ · wrapper `data` not a plain object → „enthält keinen …“ ·
  `data.v` > 1 → „neueren …“ · each required section `player, inv, craft, world` that is `undefined` **or `null`** → „unvollständig: „<key>“ fehlt.“ ·
  wrong type of a required section, then of an optional section (`null`/`undefined` optional sections are accepted – the loop itself writes
  `null` for a system without `serialize`) → „beschädigt: „<key>“ …“ · `player.pos` (if not `undefined`: array of exactly 3 finite numbers) ·
  `craft.level` (if not `undefined`: finite number). Keys in the reason: `player.pos`, `craft.level` for the nested checks.
  „object“ means plain object (not array, not null); `building` / `boats` accept object or array.
- `summary(data)` also accepts the wrapper; `null` for non-objects and for objects without any of the four big sections (same rule as the
  lenient `_read`). day ≥ 1, level ≥ 1, silver ≥ 0 (floored), `gold = floor(silver/100)`, `t`/`play` 0 when missing or not finite.
- `describe(sum)` → `'Tag 4 · Stufe 7 · 3 Goldmünzen 45 Hacksilber'`; `''` for `null`.

#### Self-check (node-free logic; verified by copying the fragment into a scratch script, 38/38 pass)
`parse` inputs → expected reason (`''` = ok):
| input | reason |
|---|---|
| `42`, `''`, `'  \n'` | Die Datei ist leer. |
| `'{' + 8 MiB spaces + '}'` | Die Datei ist zu groß (höchstens 8 MB). |
| `'{"a":'` | Die Datei ist kein gültiger Spielstand (JSON fehlerhaft). |
| `'[]'`, `'null'`, `'7'`, wrapper with `data: []` | Die Datei enthält keinen VALKRYM-Spielstand. |
| `{format:'other'}` | Unbekanntes Dateiformat – erwartet wird ein VALKRYM-Spielstand (.json). |
| wrapper `version: 2`; wrapper with `data.v: 2`; bare `v: 2` | Dieser Spielstand stammt aus einer neueren VALKRYM-Version. |
| bare without `world` | Der Spielstand ist unvollständig: „world“ fehlt. |
| `player: null`; `{}` | … „player“ fehlt. |
| `inv: {}` / `craft: []` / `creatures: []` / `building: 'x'` / `minimap: 3` | Der Spielstand ist beschädigt: „inv“ (… „craft“, „creatures“, „building“, „minimap“) hat ein ungültiges Format. |
| `player.pos: [1,2]` or `[1,'2',3]` | … „player.pos“ hat ein ungültiges Format. |
| `craft.level: '5'` | … „craft.level“ hat ein ungültiges Format. |
| full bare save; `{player:{},inv:[],craft:{},world:{}}`; `wrap(save)`; BOM + JSON; `building: []`; `audio: null` | ok, `data` = bare save |
Plus: `slotKey(0..3, 4, -1, 1.5, '1')`, `wrap` fields, `summary` of a full / minimal / wrapped / null save, `describe` (incl. 0 → „0 Hacksilber“).

### `ELEMENTALS` (shared top-level, after `TAME_FOOD`)
Keyed by species `horse, bear, mammoth, wolf` (in that order). Every entry carries every field so consumers need no defaults:
`species, id, name, hpMult (1.25), speedMult, dmgTakenMult, scale, crit, critMult, freeGallop, ember, frost, thunder, color, css, icon,
ability, desc, tribute { items, silver }, xp`. Ability blocks that do not apply are `null`, `freeGallop` is `false` except fire.
Not frozen (a write to a frozen object throws in module strict mode) — treat as read-only.
| species | id | name | numbers | ability | tribute | xp |
|---|---|---|---|---|---|---|
| horse | fire | Feuerross | speedMult 1.35, freeGallop, ember {dps 8, t 3, r 1.1, life 2.5} | Flammensprung | iron_ingot 4, fur 8, hide 6 + 300 | 150 |
| bear | frost | Frost-Bär | dmgTakenMult 0.7, frost {k 0.6, t 4} | Frostgebrüll | iron_ingot 6, bear_pelt 2, fur 10 + 500 | 250 |
| mammoth | thunder | Donner-Mammut | thunder {radius 10, dmgMult 2.2, knock 18} | Donnerschlag | iron_ingot 10, mammoth_tusk 2, fur 20 + 800 | 400 |
| wolf | shadow | Schatten-Fenrir | scale 1.35, speedMult 1.5, crit 0.35, critMult 2.2 | `null` | iron_ingot 4, wolf_pelt 3 + 250 | 150 |
Colours fire 0xff6a1e, frost 0x6fd0ff, thunder 0xbfe6ff, shadow 0x8a5cff (`css` = same as `#rrggbb`); icons `elem_<id>`.
`desc` texts (German, effects only): fire = the contract sentence; frost „Eisiger Pelz: nimmt 30 % weniger Schaden, Prankenhiebe und Gebrüll
verlangsamen Feinde 4 s lang um 40 %.“; thunder „Blitzende Stoßzähne: der Donnerschlag trifft alle Feinde im Umkreis von 10 m mit gewaltigem
Schaden und schleudert sie zurück.“; shadow „Riesiger Schattenwolf, auch ohne Sattel reitbar: 50 % schneller, 35 % Chance auf kritische Bisse
mit 2,2-fachem Schaden.“ There is no lookup by form id — use `ELEMENTALS[c.species]` (creature `form()`).

### Input
`InputManager.sensitivity = 1` set in the constructor (not touched by `reset()` / `endFrame()`); core never clamps or applies it —
the player applies `clamp(sens || 1, 0.3, 2.5)`, the save system sets it from the settings record. Raw `mouseDX/DY` and the ±600 filter unchanged.

### Rune altar data
- `BUILD_PIECES.rune_altar` appended **after `karve`** (build-bar / `unlockedPieces()` order of all older pieces unchanged), fields exactly as §21.5.
- `ENGRAMS.e_rune_altar` („Runenritual“, era 3, level 9, cost 6, requires `e_furnace`) inserted after `e_iron_armor` (era 3 block; era-4
  entries keep their relative order). `ERAS` has no engram lists, nothing to add there. Engram costs now sum to 111 points
  (levels 2..16 grant 109, everything is unlockable at level 17; a level-15 character still affords almost everything).
- 70-building ignores pieces without a `BLD_DEFS` entry, so the data is harmless until the building module adds `BLD_DEFS.rune_altar`.

### Verified
`node tools/check.mjs src/00-core.js` OK; private build OK; `tests/local.cjs smoke 1 5 7 8 r11` all pass (0 errors / 0 warnings).

v4 final fix round (review of saves): `SaveFormat.validate` reads `version` / `data.v` through `CORE_saveVer` — a numeric string („2“ from a
hand-edited file) counts like the number. `parse` compares the UTF-8 byte length with `MAX_BYTES` (`CORE_utf8Over`, no allocation, early exit;
`text.length > MAX_BYTES` still short-circuits). `summary` returns `t = 0` unless `0 < t ≤ 8.64e15` (a valid Date — no „Invalid Date“ in slot
rows) and clamps `play` to 0..1e8 s, `day` to 1..999999, `level` to 1..9999, `silver` to 0..1e12.

## v5 (§22 Runenmagie) — core

### New shared top-level names (after `ELEMENTALS`)
`MAGIC, MAGIC_TREES, TALENTS, SPELLS, RUNE_STAFFS, SOCKET_RUNES, RUNE_DUNGEONS` — read-only by convention, not frozen. Private helpers:
`CORE_CODE_CHARS`, `CORE_codeChar`, `CORE_keyLetter`, `CORE_keyChar` (input), IIFEs `CORE_fillCodeChars`, `CORE_finalizeMagic`.

### `MAGIC` (§22.2) — exactly the contract fields plus a few harmless extras
Extras: `LABELS ['Z','U','G','Y']`, `RANK_NAMES ['I','II','III','IV']`, `MAX_RANK 4`, `TIERS 7`, `ELEM_NAMES { lightning:'Blitz', frost:'Frost',
nature:'Natur' }`, `DUNGEON_HINT` / `DUNGEON_SEALED` (in the literal and re-ensured by the post-pass), `CHECK` (self-check result, see below).

### `MAGIC_TREES` (§22.3)
`{ id, name, god, role, sub, color ('#rrggbb'), hex (number), elem, icon, desc, talents }`; god/role: Thor/Zerstörung, Ymir/Kontrolle & Schutz,
Freyja & Odin/Heilung & Beschwörung. `talents` = ids sorted by (tier, col), filled by the post-pass.

### `TALENTS` (§22.3) — all 54 exactly as the tables (names, max, fx k/v/t/u, req, desc, icons per the icon list; actives `icon = 'spell_<id>'`)
- `fx` entries `{ k, v, t, u }`; **Raureif** carries an extra `flip: true` on its `slowK −0.05` entry: display with the opposite sign
  („+5 % Verlangsamung“). Stats math uses `v` unchanged (slowK is the creature speed factor).
- Negative values elsewhere display with „−“ (cd_bolt, lightningCost, costMult, lightningCdMult, frostCdMult, cd_heal).

### `SPELLS` (§22.4) — field names (a value is a number for all ranks or a 4-array indexed rank−1)
Every spell: `id, name, tree, talent, elem, elemName, kind, icon ('spell_<id>'), color, glow, css, cost, cd, range, snd, desc`.
| id | values |
|---|---|
| bolt | `dmg[]`, `knock 1` |
| chain | `dmg[]`, `jumps 3` (base; real = stats.chainJumps), `jumpRange 10`, `falloff 0.8` (real = stats.chainFalloff), `jumpDelay 0.06` |
| nova | `radius[]`, `dmg[]`, `minFall 0.5`, `knock 14`, `stun 0.6` |
| storm | `radius[]`, `dur[]`, `first 0.8`, `interval 0.45`, `dmg[]` (per strike), `splashR 2.5`, `splash 0.5`, `knock 6`, `boltHeight 18.5` (v5 fix pass: was 28 — the cloud then sat out of frame), `memory 2` (not struck in the last 2 strikes), `shakeR 25`, `shake 0.25`, `strikeSnd 'thunder'`, `strikeSndGap 0.3` |
| lance | `dmg[]`, `speed 38`, `hitSnd 'ice_hit'` |
| shield | `absorb[]`, `dur 20`, `explodeR 6`, `explodeKnock 4`, `breakSnd 'shield_break'` |
| blizzard | `radius[]`, `dur 5`, `tick 0.5`, `dmg[]` (per tick) |
| avatar | `dur[]`, `armor [0.5,0.55,0.6,0.7]`, `armorFlat 0.1`, `armorCap 0.85`, `lanceGap 0.2`, `lanceCost 0.5` |
| heal | `heal[]`, `stamina[]` |
| thorns | `dur[]`, `reflect[]`, `leech 0.5`, `manaHit 4`, `manaSpell 2`, `manaGap 0.25` |
| wolves | `count 2`, `life[]` (+ identical `dur[]` alias for spellValue 'dur'), `power[]`, `glow 0x9fffe0` |
| ravens | `dur[]`, `count[]` (raven count; identical alias `ravens[]`), `dmg[]` (per raven strike), `strikeT 1.2`, `reach 14`, `heal[]` (heal per second), `healTick 0.5`, `diveT 0.35`, `returnT 0.4` |
Colours: lightning `color 0xcfe8ff`, `glow 0xffe27a`, `css '#ffe27a'`; frost 0x8fd8ff; nature 0x9fffb0; ravens 0xb9a8ff.

### Staffs / runes / dungeons (§22.5)
As the contract; the iron staff `fx` entries additionally carry `t/u` labels („Zauberschaden“ %, „maximales Mana“ ''). The post-pass stamps
`id` and `name` (= ITEMS name) into every `RUNE_STAFFS` / `SOCKET_RUNES` entry. `RUNE_DUNGEONS` entries carry an extra `elemName`
(Seele / Frost / Feuer) for the UI.

### Post-pass + self-check (`CORE_finalizeMagic`, §22.6)
Console-free; problems are collected as English developer strings in **`MAGIC.CHECK`** (`[]` = all fine; read it in tests). Checks:
18 talents per tree, unique (tier, col), col 1 empty on T2/T4/T6, T7 only the ultimate, 4 actives per tree on col 1 with max 1 / no fx,
T1..T6 ranks 50/50/51, every `req` exists in the same tree on an earlier tier, spell ↔ talent both ways (+ same tree), every fx stat key exists
in `MAGIC.BASE`, rank arrays have 4 entries, staff/rune ITEMS types and socket counts, dungeon fields.
Verified with scratch node scripts that load the real fragment with a stubbed THREE: `MAGIC.CHECK = []`, every talent row and spell row
of CONTRACT.md parsed and compared field by field (names, max, fx k/v/t/u, req, desc, rank arrays, cost/cd/range/kind/snd), all descs /
item / dungeon / tree texts found verbatim in the contract, icon list (42 passives) matches.

### Items / recipes / engrams / type order (§22.7)
- ITEMS block „rune magic“ right after the tavern fare (`skald_stew`): `rune_staff_wood, rune_staff_iron, rune_thunder, rune_frost, rune_soul,
  rune_tome, mana_mead` exactly as specified (names unique). Types `staff` / `rune` / `tome` are not hand items → new stacks prefer backpack slots.
- `CORE_TYPE_ORDER` += `staff 1.5, rune 8.4, tome 8.6`.
- RECIPES `rune_staff_wood`, `rune_staff_iron` (workbench) appended after `mammoth_saddle`; post-pass `out = id` as before.
- ENGRAMS `e_rune_staff` after `e_horse_saddle` (end of era 2), `e_rune_staff_iron` after `e_rune_altar`.
- **Deviation (numbers only):** engram costs total **116**, not 118: the v4 total was really 109 (not 111 as §21.15 / §22.7 say; recount:
  era 1 = 15, era 2 = 33, era 3 = 33, era 4 = 28). +2 +5 as specified → 116 ≤ 120 points at level 17, so „all unlockable at 17“ holds.
- `SaveFormat`: `CORE_SAVE_OPTIONAL` += `['magic', CORE_isPlain]` (`'x'` / `[]` → „Der Spielstand ist beschädigt: „magic“ hat ein ungültiges
  Format.“; missing / null accepted). `G.magic: null` slot added.

### Input: layout-aware characters (§22.9)
- `CORE_codeChar(code)`: `KeyA..KeyZ` → 'a'..'z', `Digit0..9` → '0'..'9' from a precomputed Map (no allocation), else null.
- `CORE_keyChar(e)` = `CORE_keyLetter(e.key)` (one char a–z / A–Z lower-cased / ä ö ü / Ä Ö Ü lower-cased) `|| CORE_codeChar(e.code)`.
- keydown (after typing-target / repeat / Escape-mute checks, only `!ctrlKey && !metaKey`): `ch = keyLetter(e.key) || _codeChar.get(code) ||
  CORE_codeChar(code)` — small extension: a key whose `e.key` is not a letter (Option / AltGr symbol, dead key) first falls back to the letter
  this physical key produced earlier (QWERTZ Mac: Option+„Y“ stays 'y'), then to the US character. `_codeChar.set(code, ch); _pressedChar.add(ch)`.
- `pressedChar(ch)`, `consumeChar(ch)` (fast path: no allocation when not pressed; else deletes the char edge and the `_pressed` edge of every
  code mapped to ch), `press(code, ch = CORE_codeChar(code))` (also records `_codeChar`), `endFrame` / `reset` / `_releaseAll` clear
  `_pressedChar`. `_codeChar` survives `reset()` (learned layout). `consume(code)` does NOT touch char edges.
- Browser-verified (smoke `--eval`): QWERTZ `KeyY`/'z' → 'z', `KeyZ`/'y' → 'y', Option `KeyZ`/'Ω' → learned 'y', Shift 'Z' → 'z', Ctrl+U → no
  char (code edge kept), key repeat → no char edge.

### Verified (v5)
`node tools/check.mjs src/00-core.js` OK; private build OK (14 fragments); `tests/local.cjs smoke 1 7 g4 g7` all pass (0 errors / 0 warnings).

### v5 final fix
- Balance (review): avatar lance gap 0.2 → **0.4 s** (`MAGIC.AVATAR_LANCE_GAP`, `SPELLS.avatar.lanceGap`), avatar lance cost × 0.5 → **× 0.75**;
  `SPELLS.heal.heal` 45/70/100/140 → **30/45/65/90**; `SPELLS.ravens.heal` 4/6/8/11 → **2/3/4/5** per s. Measured before: ≈ 655 DPS from avatar
  lances at level 40, a 359 HP heal every 5 s, ravens 36.7 HP/s against a 100 HP player.
- Input: `CORE_CHAR_RESERVED` (KeyW A S D E F Q C T R V X K B H M I J N, Tab, Space) never produces a character edge (AZERTY's z sits on KeyW =
  forward and cast slot 0 on every step). A free key whose letter is none of `CORE_SPELL_CHARS` ('zugy') falls back to its US character
  (AZERTY KeyZ 'w' → 'z'). `press(code, ch)` (programmatic) is unchanged.

## v6 (§23.2–§23.8: Ausrüstung, Bergbau, Reittiere & Bestien, Inventar-Komfort) — core

### New shared top-level names
`GEAR, ORES, MOUNT_ABILITIES, STANCES` (read-only by convention, not frozen; placed after `RUNE_DUNGEONS`). Private helpers:
`CORE_makeSlot(id, count, up, gem)`, `CORE_instWeight(s)` (Inventory), `CORE_hasOwn`, `CORE_item(id)` (ITEMS lookup that never returns an
`Object.prototype` member), `CORE_r6` (6-decimal rounding), `CORE_GEAR_FLAT`, `CORE_GEAR_TMP`, `CORE_GEAR_CI` (scratch objects), IIFE
`CORE_finalizeGear` (self-check). `CORE_TYPE_ORDER` += `barding 5.5`, `gem 8.2`.

### `GEAR` (§23.2) — every listed field and helper, plus
- `GEAR.CHECK` — console-free self-check of the v6 tables (`[]` = all fine; read it in tests): unique item names, rarity values, set members
  ↔ `ITEMS[id].set` both ways, mats exist, gear has a slot and stack 1, saddle/barding species exist, ghost icons fit their slot, gem items/fx,
  legendary rarity, pick names per tier, recipe ↔ engram ↔ piece links both ways (each recipe in exactly one engram), cost items exist,
  `ORES[t].ore` items, creature saddles/trophies/drops/levels, every `ELEMENTALS` row has every field, `MOUNT_ABILITIES` species exist.
- `GEAR.fmtStat(k, v)` (UI helper, optional): `'+27 %'`, `'−3 %'` (U+2212), `'+30'`, `'+15 kg'`, `'+0,5/s'` (STAT_UNIT, German comma).
- **`compute` — set `armorPct` multiplies only the armour of the armour slots; the shield's own armour is added afterwards.** §23.2.1 rule 4
  read literally would give 0.59 × 1.2 = 0.708 for steel set + steel_shield; the binding test number of §23.21 (g12) is
  `0.56 × 1.2 + 0.03 = 0.702`, which this rule reproduces exactly. Same for iron: `0.48 × 1.1 + 0.02 = 0.548`.
- `compute` ignores an id worn in the wrong slot (`GEAR.slotOf(id) !== slot`), tolerates `equip/meta/held = null`, reuses `out.sets`
  (counts reset to 0 for every set key), creates a fresh `out.bonuses` array per call (`[{ set, need, on, text }]`, every tier of every set
  with ≥ 1 piece), rounds every stat to 6 decimals (so 0.702 compares exactly). Clamps as specified; the armour cap stays with the consumer.
- `itemStats`: also writes `out.weaponDmg = 0` for non-weapons (safe when `out` is reused); `up` counts only for upgradable ids, a gem only
  for socketable ids; `armor` for every item with an `armor` field (barding too — compute never sees barding); `block` (shields)
  `min(0.95, block + 0.015·up)`; `cold` = item `cold`, else `warm: true` → 1; flat fields `staminaRegen, mana, speed` (+ any of hpRegen,
  spellDmg, manaRegen, maxStamina, carry, melee, blockStamina if an item ever carries them); never the weapon's base `dmg`.
- `cleanInst(id, up, gem, out?)`: `up` is floored; > 5 clamps to 5 (not dropped); non-numeric / ≤ 0 → 0. Optional `out` is filled instead
  of a new object. `slotCopy` validates only slots with instance data (plain slots → `{ id, count }` without extra fields).
- `upCost('leather_helm', 2)` → `{ mat: 'hide', n: 9, silver: 200 }` (non-ingot × 3); steel_helm silver 150/300/600/1050/1800, ingots 2/3/5/8/12.

### Inventory instance data (§23.3)
- Slot objects `{ id, count }` + `up` / `gem` only when set (`CORE_makeSlot`). `add(id, n, inst)`: if `inst` carries instance data that
  survives `cleanInst`, every new slot gets it and no stack is topped up; if validation strips everything (e.g. `up` on wood) it is a plain add
  (tops up as usual). Plain adds top up only stacks without instance data.
- `addSlot(s)`, `putAt(i, s)` (empty slot only; stores `GEAR.slotCopy(s, floor(count))`; unknown id / count ≤ 0 → false; currency with a
  wallet → paid into the wallet, returns true), `touch()`.
- `removeAt` returns `GEAR.slotCopy(s, taken)`; `transferTo` → `other.add(s.id, n, s)`; `move` merges only `sameStack && !hasInst(a)` and
  stack > 1, else swaps the objects (an instance slot keeps its identity).
- `_removeRaw`: plain slots back-to-front first; then instance slots by `up·2 + (gem ? 1 : 0)` ascending (lowest `up` first, unsocketed
  before socketed, ties → back first).
- `sort(from, mode)`: plain stacks merge per id; instance slots and unknown ids stay as their own objects (unknown ids are never split);
  comparator per §23.3 (`'type'` / `'rarity'`), ties keep the previous order (stable sort). `spaceFor` skips instance slots for top-ups
  (no effect: gear is stack 1).
- `serialize` → `GEAR.slotCopy` per slot (extra fields such as `_fill` are not saved). `deserialize` accepts `{ id, count, up?, gem? }` and
  `[id, count]` (no instance), validates through `cleanInst`; overflow of instance entries goes into free slots only (never merged).

### Items / recipes / engrams / eras (§23.4, §23.5)
- All ids, names, stats, weights, rarities, sets, mats, tiers, descs exactly as the tables (checked by a scratch parser against CONTRACT.md:
  1031 field checks, 0 differences; all new descs found verbatim in §23). Groups: ores/ingots/gems/trophies after `mammoth_tusk`; picks after
  `iron_pick`; shields after `round_shield`, new armour after `iron_helmet`; saddles after `mammoth_saddle`, then a mount-armour block.
- **Colours** of armour pieces, shields and talismans are not in the contract (only resources/picks/saddles): chosen by tier (leather
  browns, bronze `#c9893f…`, iron `#7d8690…`, steel `#cfd6e0…`, rune blues, legendary gold/white/green).
- Recipes: 41 new (4 furnace + 37 workbench), every one in exactly one engram. Legendary items, gems, trophies: no recipe.
- `ERAS[2].desc` changed, era 5 appended. Engrams: existing ones got the extra recipes; `e_rune_altar.desc` changed; 12 new engrams appended
  after the last engram of their era (era order of the table stays monotonic).
- **Engram costs: 116 → 194.** Points `3 + ⌊L/2⌋` per level-up: 184 at L22, 198 at L23 → everything unlockable at level 23 (highest engram
  level 20). The §4.7 sentence („a level-15 character …“) in CONTRACT.md is not core's file — orchestrator: please update it.

### Creatures / elementals / abilities / stances (§23.7)
- `bags` on the six old species (12/12/12/16/20/30). Six new species after `mammoth` with every field of the table + `levels`, `spawn`,
  flags, `trophy`, drops (`chance` for sabre_fang 0.6 and rune_ore 0.5), descs; `ability` = the `MOUNT_ABILITIES` kind.
- `ELEMENTALS`: every row has `elemName, nature, rune, rideable`; mammoth ability „Blitz-Stampfer“, wolf „Schattensprung“; six new rows
  (troll `rideable: false`). `sabretooth.freeGallop = false` (only the fire horse gallops for free).
- `ORES`, `MOUNT_ABILITIES`, `STANCES` verbatim.

### Input (§23.8)
- `wheelZoom`: wheel events with `ctrlKey || metaKey` (trackpad pinch) add their sign here, plain events to `wheel`; `endFrame` / `reset`
  zero both. The `_onGameSurface` early return and `preventDefault` stay as before.
- `cursorFree` via `_syncCursorFree(relock)`: called on Alt keydown, on any keyup while free, in `endFrame` (so it also turns on when gameplay
  resumes while Alt is still held, and off as soon as `gameplay()` turns false), and from `_releaseAll` (blur / hidden tab). On: `exitLock()`
  (self-unlock; the `_selfUnlock` branch skips the re-lock while `cursorFree`; never `openPause`). Off: `requestLock()` only when gameplay
  continues, the pointer is not locked and the tab is visible — **not on blur** (a lock request without focus only fails; the next canvas click
  captures as usual). `reset()` clears `cursorFree` without re-lock. A lock granted late while the cursor is free is handed straight back.
  While free: mousedown on the game surface returns before recording / `requestLock`; mousemove deltas are not accumulated.

### SaveFormat
Unchanged (§23.20: every v6 addition lives inside existing sections).

### Verified (v6)
- `node tools/check.mjs src/00-core.js` OK.
- Scratch node scripts loading the real fragment with a stubbed THREE (`scratchpad/v6-core/verify.cjs`, `tables.cjs`, `descs.cjs`, `el.cjs`):
  534 assertions pass — no console output on load, `MAGIC.CHECK = []`, `GEAR.CHECK = []`, set members ↔ items, recipe/engram links, engram
  total 194 (all unlockable at L23, not at L22), g12 numbers (steel set + steel_shield + silver_ring → armor 0.702, block 0.82, melee 0.20,
  staminaRegen 0.10, mana 20; 1 piece → no bonus, 2 → +0.10; bronze 4 → maxStamina 0.15 / carry 15; rune 5 → spellDmg/manaRegen 0.25,
  mana 100; helm +5 → ×1.40; sapphire talisman +30 mana; held ruby +0.10 dmg), upCost rows, cleanInst/slotCopy/sameStack/hasInst/instKey
  edge cases, Inventory round trips (add/addSlot/putAt/removeAt/move/transferTo/_removeRaw order/sort type+rarity/serialize/deserialize incl.
  overflow, v1 `[id, count]`, junk entries), hotbar preference of gems/barding.

## v6 final fix
- **Wheel** (InputManager): `deltaY`, else `deltaX` with Shift (Shift+wheel arrives as horizontal scroll — Shift is sprint).
  An event with `deltaMode ≥ 1` or `|delta| ≥ 50` is one notch (±1 in `wheelStep`); small pixel deltas (trackpad / momentum) step at
  once at the start of a gesture (> 200 ms after the last small event, or reversed), then once per 100 px (`_wheelPx`). The raw `wheel` keeps
  its old meaning (sum of the signs of all plain events; build mode reads it and throttles itself — s5 / r15); the hotbar reads `wheelStep`. Ctrl / Cmd
  events: notch = ±1 in `wheelZoom`, pixel = `clamp(d / 40, −1, 1)` (pinch scales with its size). Ctrl / Cmd wheel events call
  `preventDefault` whenever the game runs (also over panels → never a browser page zoom); they count only on the game surface or,
  during gameplay, over `#hud` / `#hud-tr` (`CORE_inHud`, free cursor over a HUD widget — plain wheel there steps the hotbar too).
- **`ctrlWheelUsed`** (read-only): set by a Ctrl wheel while Ctrl is held, cleared by the next Ctrl keydown → 40-player rolls on a
  Ctrl *tap's release* only when it is false.
- **Free cursor**: turning it on or off releases held mouse buttons (`_releaseMouse`: Mouse0–2 → `_released`). Focus loss / hidden
  tab while the cursor is free and `gameplay()` → `ui.openPause()` (+ Escape mute 300 ms), like the lock loss of v1–v5.
- `ORES.ore_silver.respawn = 660`, `ORES.ore_rune.respawn = 1320` (s; 20-world `_kill`), `CORE_GEM_REF_DMG = 15` (gem roll per
  15 damage applied).
