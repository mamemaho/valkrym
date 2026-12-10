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
