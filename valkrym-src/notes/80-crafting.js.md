# 80-crafting.js — notes (extensions / assumptions; contract §14 is implemented as written)

Top-level names: `CraftingAndSkillSystem` + `CRF_*`. Pure logic: no scene objects, lights, DOM or `update(dt)`.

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
