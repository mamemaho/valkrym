# 80-crafting.js — notes (extensions / assumptions; contract §14 is implemented as written)

Top-level names: `CraftingAndSkillSystem` + `CRF_*`. Pure logic: no scene objects, lights or DOM
(v1 had no `update(dt)`; v2 adds one for buff timers — see "v2 – Kattegat" at the end).

## Semantics worth knowing
- `xp` is the progress **inside the current level** (`0 .. xpForLevel(level)`), not lifetime XP (`totalXp` is).
  `xpForLevel(l) = round(40 × l^1.55)` (40, 117, 220, 343, 485 … 1419 at level 10; 4874 XP total to reach level 10).
  Skills: `skillXpForLevel(l) = round(30 × l^1.5)`. Level cap 60, skill cap 25. XP values may be fractional → floor for display.
- `addXP(n)` returns the number of levels gained. On a level-up it: heals 25 % max hp per level (`G.player.heal`), plays
  `horn`, notifies `"Stufe N erreicht!"` (`'level'`, once, final level), `"+1 Attributspunkt · +4 Engrammpunkte"` (`'level'`),
  optionally `"Neue Engramme: …"` (`'info'`), **calls `G.ui.showLevelUp(level)` itself** (once, final level) and emits
  `'levelUp'` once per gained level. UI: no need to call `showLevelUp` again from a `'levelUp'` listener.
- `'xpChanged'` payload = the XP amount just gained (`0` for point spending / after `deserialize`).
- `addSkillXP(id, n)` is allocation-free and accepts tiny per-frame amounts (athletics). One notification per call
  (`"Athletik Stufe 4!"`), `'skillUp'` `{id, level}` once per gained level.
- `craft()` / `unlockEngram()` / `spendStat()` on failure: return `false`, set `G.craft.lastReason` (German) and play the
  `error` sound — they do **not** notify (the UI shows the `canCraft` / `canUnlock` reason inline).
- `craft()` success: `G.ui.notify('+4 Pfeil', 'item')`, sound `craft` (`sizzle` for campfire recipes), XP = `RECIPES[id].xp × count`
  (fallback: estimate from the cost). **Extension:** the first craft of each recipe grants its XP once more and notifies
  `"Erstmals gefertigt: Steinaxt (+6 EP)"` (`'info'`); crafting the four starter tools almost reaches level 2.
- `canCraft` checks in this order: recipe known → engram → station (`G.building.stationsNear(G.player.pos, 8)`) → materials →
  space (exact simulation of `Inventory` semantics incl. slots freed by the consumed inputs). Result objects carry an extra
  `code`: `'ok'|'unknown'|'engram'|'station'|'material'|'space'` (`canUnlock`: `'ok'|'unknown'|'unlocked'|'level'|'requires'|'points'`).
- `unlockEngram` success: sound `rune`, notify `"Engramm erlernt: Werkbank"` (`'info'`), and `"Neue Ära: …"` (`'level'`) for the
  first engram of a higher era.
- `spendStat('hp')` also heals by the gained 20 hp, `'stamina'` adds the gained 15 stamina. Aliases `maxHp`, `maxStamina` accepted.

## Save data
`serialize()` → `{ v, level, xp, totalXp, statPoints, engramPoints, unlocked:[ids], skills:{id:{level,xp}}, stats:{hp,stamina,melee,carry}, crafted:{recipeId:n} }`.
`stats` = stat points invested per stat. **When a save contains `stats`, `deserialize()` (and again the `'loaded'` event)
writes `base + invested × increment` into `G.player.attr`** (`maxHp 100+20n`, `maxStamina 100+15n`, `melee 1+0.08n`,
`carry 120+25n`) so the attributes are right no matter whether/in which order the player restores them. Missing fields are
derived (engram points from level − spent, etc.); unknown ids are dropped; starters are always unlocked.

## Extra helpers for the UI (all optional)
`missingCost(recipeId, count)` → `{id: missing}` · `engramState(id)` → `'unlocked'|'available'|'locked'` · `statValue(stat)` ·
`statText(stat)` (`"108 %"`) · `statInfo(stat)` → `{id,name,icon,desc,value,text,perPoint,spent}` · `statIds()` ·
`totalEngramPointsSpent()` · `xpProgress()` (0..1) · `xpToNext()` · `totalXpForLevel(l)` · `skillXpForLevel(l)` ·
`skillProgress(id)` (0..1) · `skillBonusText(id)` (`"+12 % Holzertrag"`) · `isCraftable(recipeId, count)` (no allocation) ·
`maxCraftable(recipeId)` · `hasMaterials(recipeId, count)` · `recipeXP(recipeId)` · `stationNear(station)` · `stationName(station)`
(`'Werkbank'`) · `stationIds()` · `engramsForEra(era)` (sorted) · `currentEra()` · `availableEngramCount()` ·
`hasUnspentPoints()` · `unlockAll()` (free, for `G.debug`) · fields `statSpent`, `crafted`, `lastReason`, `maxLevel`, `maxSkillLevel`.
`recipesFor()` without argument = `'all'`; `'hand'` is an alias for `null`.

## v2 – Kattegat (contract §19.8)
The whole economy lives in `G.craft` and rides on the existing `craft` save key (`v` stays 1). Still no scene / DOM / lights.
New top-level names are all `CRF_*` tables (`CRF_TRADER_DEFS`, `CRF_TAVERN`, `CRF_CAPTAIN`, `CRF_VOYAGES`, `CRF_BUFFS`, `CRF_QUEST_POOL`, …).

**Delivered as specified:** `silver`, `addSilver`, `addCurrency`, `canAfford`, `spendSilver`, `traders {smith, stable, inn}`,
`canBuy`, `buy`, `sell`, `tavern {restPrice 15, sleepPrice 35, rumorPrice 60}`, `rest`, `buyRumor`, `applyBuff`, `buffLeft`,
`activeBuffs`, `meleeBuffMult` (1.25), `survivalDrainMult` (0.5), `quests[3]`, `questProgress`, `questsReady`, `claimQuests`,
`voyages[3]`, `travel`, `update(dt)`, `serialize/deserialize`; events `'walletChanged'` (total silver), `'questsChanged'`,
`'buffsChanged'`; listens to `'creatureKilled'`, `'tamed'`, `'invChanged'` (player bag only), `'loaded'`.

**Assumptions / decisions**
- Result objects carry an extra `code` (`'ok'|'unknown'|'money'|'material'|'space'|'unwanted'|'none'|'player'|'prep'`). Refusals set
  `lastReason`, play `error` and never notify (the UI shows `reason`). Reasons: `'Nicht genug Silber'`, `'Inventar voll'`, `'Es fehlt: 2× Eisenbarren'`.
- Notifications done here: `buy` → `'+1 Kriegsaxt'` (`'item'`); `rest` (`'info'`); `applyBuff` start + expiry (`'info'`); quest ready
  `"Auftrag erfüllt: <title> – kehre zum Queststein zurück"` and claim `"Auftrag abgeschlossen: <title> · +70 EP · +55 Hacksilber"` (`'quest'`).
  `sell` and `buyRumor` do NOT notify (the wallet changes visibly; the rumour line is returned as `text` and kept in `lastRumor`).
- Sounds: `coin` (buy / sell / rest / rumour / claim / non-silent `addSilver` in a running game), `anvil` additionally for offers with `needs`,
  `rune` when a quest becomes ready, `horn` on claim. `addCurrency` (loot redirect) is silent — creatures / chests play their own sound.
  `addSilver(n, {silent})`: `silent` only suppresses the clink (it never notifies, as the contract says). Positive amounts only; cap 9 999 999.
- Offers whose items the core tables do not know are dropped when the trader sheets are built (constructor) — nothing can hand out an unknown id.
  Offer ids = item id for single goods (`iron_sword`, `frostbite_axe`, `heal_mead` …), `bundle_narco|bundle_wood|bundle_stone|bundle_fiber` for bundles.
  Offers also carry `priceText`, and `needsText` when `needs` exists. The innkeeper buys nothing (`buys: {}`).
- Trader / captain `name` defaults (Brokk Eisenfaust, Halvar Rossknecht, Gunnar Methorn, Sigurd Wellenbrecher) are overwritten in `init()`
  by `G.world.village.npcs[].name` so sheets and world labels agree. Titles are the contract's (Waffenschmied, Stallmeister, Tavernenwirt, Kapitän).
- `rest()` always works when affordable (no "already full" refusal); `rest(true)` = `rest({sleep:true})`. Sleeping is allowed at any hour.
- `buyRumor()` charges only when `G.creatures.revealAlpha(300)` exists and returns a target (the call is wrapped in try/catch);
  otherwise `{ ok:false, reason:'Heute weiß niemand am Feuer von einer Bestie zu berichten.', text:'' }` and no silver is taken.
  The text is the innkeeper's speech WITHOUT quotation marks; direction (8-point compass, north = −Z) and distance are relative to the player.
- Buffs: `buffs = { berserker, skald }` holds the seconds left; `activeBuffs()` returns a REUSED array of reused rows (read at once).
  A refresh keeps the longer of remaining / new time. Timers only run while `G.state.started` and while the loop calls `update` (paused = frozen).
- Quests: uid = `'q<n>'` (string, unique per save). Fresh saga = fixed starter quests (2 Hirsche, 25 Holz, Wildschwein zähmen); later quests
  are drawn by level with weights, never the same target twice in a row. `quest.icon` is the TARGET emblem (species / item id), `catIcon` the
  category key (`quest_hunt|quest_gather|quest_tame`); extra plain fields `catName`, `targetName`, `rewardText`, `ready`, `told`.
  `quest.have` / `quest.ready` are mirrored for gather quests on every bag change (and every 0.5 s in `update`), `questProgress(q)` is always
  live; it accepts the quest object, its uid, a category name or the slot index and returns a per-slot REUSED object.
  The ready notification fires once per quest (`told` is saved), only in a running game. Alpha kills count for their species.
  Extra gather targets beyond the brief: `flint` 15–25 (from level 2) and `fur` 6–10 (from level 4).
- Saved additionally: `silver`, `buffs {id:{left,total}}`, `quests [{uid,cat,target,need,have,reward,told}]`, `questSeq`, `questsDone`.
  Texts are rebuilt from the pool on load. Old saves / `deserialize({})`: silver 0, no buffs, fresh quests (starter set at level 1, level-fitting otherwise).
- Voyages: `danger` is a number 1..5 (3 / 4 / 5) with `dangerText`; additionally `price` (Hacksilber), `priceText`, `lure`, `icon: 'voyage'`.
  `travel()` never plays a sound and never notifies (the UI shows `reason`).

**Extras for UI / loop (optional):** `tavern.services[{id, act, icon, price, priceText, name, desc}]`, `captain {name, title, icon, greeting, talk[]}`,
`trader(id)`, `offer(traderId, offerId)`, `isBuyable(traderId, offerId)` (no allocation), `sellPrice(traderId, itemId)`, `sellables(traderId)`,
`walletText(n?)`, `wallet()` → `{total, gold, silver}`, `setSilver(n)`, `hasBuff(id)`, `buffInfo(id)`, `buffTimeText(id)`, `quest(q)`,
`claimQuest(q)` (single hand-in), `completeQuest(q)` (debug: fulfils the requirement — counters or the goods — for `G.debug.quest(slot)`),
`voyage(id)`, `questsDone`, `lastRumor`.

**Balance** (Hacksilber): loot ≈ 30 per wolf, ≈ 90 per bear, ≈ 210 per mammoth incl. sold pelts; quests 40–100 (easy), 110–180 (wolves, ore, tames),
270–500 (bear, mammoth, hard tames), XP 55–400. Smith: Speer 35, Rundschild 70, Eisenaxt / -hacke 150, Kriegsaxt 190, Eisenhelm 180,
Schwert 280, Kettenhemd 450, Frostbiss-Axt 700 + 6 Eisenbarren. Stable: saddles 240 / 480 / 950, bundles 45–80. Inn: 9–55.
No offer can be resold or handed in to a gather quest for more than it costs (a bundle never pays for itself).

**Needs from others:** `99-loop.js` must call `craft.update(dt)` (buff timers; the quest re-check also works through events without it).

## v5 – Runenmagie (contract §22.15)
- Inn: `{ give: { mana_mead: 1 }, price: 45 }` right after `skald_stew` (offer id `mana_mead`, name / desc from `ITEMS.mana_mead`; dropped
  like every offer if core does not know the item).
- Buff `CRF_BUFFS.mana` exactly as the contract („Runenfluss“, `buff_mana`, 180 s, `melee 1`, `drain 1`, desc „+50 % Mana-Regeneration“,
  start „Runenfluss: Dein Mana kehrt 50 % schneller zurück.“ — `applyBuff` appends „ (3:00)“ like for the other buffs — end „Der Runenfluss
  verebbt.“). `CRF_BUFF_IDS = ['berserker', 'skald', 'mana']`; `buffs` / `_buffTotal` / rows / `activeBuffs()` / save `buffs.mana {left,total}`
  follow automatically; old saves without `buffs.mana` → 0. The +50 % itself is applied by 65-magic (`G.craft.hasBuff('mana')` →
  `MAGIC.MANA_BUFF`); `meleeBuffMult` / `survivalDrainMult` ignore it. The player's existing `it.buff` path calls `applyBuff('mana', 180)`.
- Level-up notify: „+1 Attributspunkt · +5 Engrammpunkte · +1 Talentpunkt“ / „+3 Attributspunkte · +13 Engrammpunkte · +3 Talentpunkte“
  (talent points gained = levels gained; 65-magic derives the real count as `level − 1`). Engram points stay plural (always ≥ 3).
- Respec uses the existing `canAfford(n)` / `spendSilver(n)`; no other crafting change.

## v6 – Ausrüstung, Bergbau, Reittiere (contract §23.15)
**Smith service** (Brokk = village npc id `'smith'`; still no scene / DOM / lights here):
- `nearSmith()` — horizontal distance ≤ 6 m (`CRF_SMITH_RANGE`) to the `G.world.village.npcs` entry with id `'smith'`.
- `ref` = `{ where: 'inv', idx }` | `{ where: 'equip', slot }`; **also accepted**: the UI's data-ref strings `'inv:12'` / `'equip:body'`.
  An index outside `G.inv`, an unknown slot or an empty slot → code `'none'`.
- `upgradeInfo(ref, opts?)` → `{ ok, reason, code, id, up, next, mat, n, have, silver, before, after }`; `before` / `after` =
  `GEAR.itemStats(id, up, gem, {})` (fresh objects — UI only, never per frame); at +5 (or not upgradable) `next` = null and
  `after === before`; `mat` / `have` are still filled at +5 (UI shows the stock). Refusal order exactly as the contract:
  `far` · `none` · `notUpgradable` · `max` · `mats` „Benötigt 5× Stahlbarren (du hast 2).“ · `gold` „Nicht genug Gold – du brauchst
  1 Goldmünze 50 Hacksilber.“ (`formatMoney` of the silver).
- `upgrade(ref, opts?)` → `{ ok, reason, code }` (+ `id`, `up` on success): `G.inv.consume({ mat: n })` (core removes plain stacks first),
  `spendSilver`, then `slot.up = next` + `G.inv.touch()` (inventory) or `G.player.setEquipMeta(slot, up, gem)` (worn). Sounds `anvil` +
  `upgrade`; notify `item` „Stahlhelm auf +3 aufgewertet!“; event `'itemUpgraded' { id, up, ref }` (`ref` = the normalised object).
- `socketInfo(ref, gemId?, opts?)` → `{ ok, reason, code, id, gem, gems: [{ id, count, name }], silver: 100 }` (`gems` = the gems in
  `G.inv`). Order: `far` · `none` · `notSocketable` · `full` · `unknownGem` (only when a gemId is given) · `noGem` „Du besitzt keinen Rohen
  Rubin.“ (accusative built from the item name: „Roher X“ → „Rohen X“) · `gold` „Nicht genug Silber – Sockeln kostet 1 Goldmünze.“.
  Called **without** a gemId and no gem in the bag → `noGem` „Du besitzt keinen Edelstein.“ (extension, so the tab can show a state).
  `socketInfo(ref, opts)` (object as 2nd argument) is understood as well.
- `socketGem(ref, gemId, opts?)`: removes 1 gem (`G.inv.remove`), fee `GEAR.SOCKET_FEE`, sets the gem; sounds `anvil` + `upgrade`;
  notify „Roher Rubin in Wikinger-Schwert gesockelt.“; `'gemSocketed' { id, gem, ref }`.
- `unsocketGem(ref, opts?)` (free): codes `far` · `none` · `empty` „Der Sockel ist leer.“ · `space` „Kein Platz im Gepäck.“; gem back via
  `G.inv.add(gem, 1)`; sound `anvil`; notify „Roher Rubin aus Wikinger-Schwert entfernt.“; **also emits `'gemSocketed' { id, gem: null,
  removed, ref }`** so the smith tab refreshes through one event (extension).
- All refusals are silent results (set `lastReason`, no sound, no notify). Deterministic, no failure chance. Instance data written per §23.3
  (`up` / `gem` deleted instead of 0 / null). Fallback without `setEquipMeta`: the meta object is mutated + `'equipChanged'`.
- Everything is guarded by `CRF_gearOk()` (core `GEAR` with `upCost / itemStats / upgradable / socketable`); without it every call answers
  `notUpgradable` / `notSocketable`.

**Stats sync** `syncPlayerStats()` (public alias of `_syncPlayerStats`): `maxStamina = round((100 + 15·spent) × (1 + gear.maxStamina))`,
`carry = 120 + 25·spent + gear.carry` (`gear = G.player.gear`, missing → 0); maxHp / melee as before (combat adds `gear.melee`); hp / stamina
clamped. Runs on `'loaded'` (now always), in `spendStat` (the bronze 4-set's +15 % also scales a new point) and whenever 40-player's gear
signature changes. Details worth knowing:
- **External writes are kept as an offset** (`_attrOff`, in "base" space): tests and debug set `P.attr.carry = 50000`; a later gear change
  must not throw that away. Each sync compares the attribute with what it wrote last time (`_attrW`) and folds a difference into the offset.
  Between `deserialize()` and `'loaded'` (or the next `update`) writes of the restoring player are **not** offsets (`_loadSync`), and
  `deserialize` clears the offsets — a load gives the clean values.
- Old saves without `stats`: the invested points are derived once from the player's restored (gear-free) attributes (`_deriveStats`), so
  a gear sync cannot reset them to the base values.

**Traders** (offers are dropped silently while core lacks an id): smith buys copper_ore 3, tin_ore 3, silver_ore 6, rune_ore 12,
bronze_ingot 9, steel_ingot 18, silver_ingot 15, rune_ingot 30, gem_ruby / gem_sapphire / gem_emerald 60, sabre_fang 35, griffin_feather 25;
smith offers + bronze_pick 120, iron_shield 160 (listed after the iron pick); stable offers + elk_saddle 520, iceboar_saddle 560,
sabretooth_saddle 700, panther_saddle 700, griffin_saddle 1400, horse_armor 900 (before the bundles).
Smith `buys` only lists plain goods: `sell` removes by id (core removes plain stacks first, then the lowest `up`), so an upgraded piece is
never sold before a plain one.

**Quest pool**: gather + copper_ore (L4, 10–20), tin_ore (L4, 10–20), silver_ore (L10, 8–16); hunt + elk (L6, 1–2), iceboar (L8, 1–2),
sabretooth (L12, 1–2) — rewards in the medium band (§19.8 guide). Entries whose species / item core does not know are skipped by the draw.
`CRF_RUMOR_FLAVOR` has lines for all six new species (in case 50-creatures hands one out as a rumour alpha).

Verified (private build, own scenario): far / none / notUpgradable / max / mats / gold texts; steel_helm +1…+5 consumes exactly
2/3/5/8/12 steel_ingot and 150/300/600/1050/1800 Hacksilber, armour × 1.40 at +5; worn iron_armor +1 → `P.gear.armor` 0.2592; ruby socket
(fee 100, gem −1), full / unsocket / empty; sapphire into the worn talisman → `P.gear.mana` +30; bronze 4-set → maxStamina 115, carry 135;
`P.attr.carry = 50000` survives an unequip; save → load keeps carry; no console errors.

## v6 final fix
- Trader offers may carry `engram`; `_buyBlock` code 5 / `canBuy` code `'engram'` „Erst mit dem Engramm „<Name>“ (ab Stufe N)“
  until it is learnt. Brokk's `iron_pick` needs `e_iron_tools`, `bronze_pick` `e_bronze_tools` (no skipping the tier gates by silver).
- Smith buys: `silver_ore` 3, `rune_ore` 5 (was 6 / 12: one rune vein paid twice an iron pick), `bronze_ingot` 10, `steel_ingot` 24 —
  every ingot is worth at least its ore. `CRF_MAX_LEVEL` comment: everything affordable at ≈ 23.
