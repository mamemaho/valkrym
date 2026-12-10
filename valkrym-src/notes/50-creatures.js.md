# 50-creatures.js — notes (extensions, assumptions, deviations)

Contract §10 is implemented as written (`class Creature`, `class MountAndTamingSystem`). Top-level names: `Creature`,
`MountAndTamingSystem` + `CRT_*` only. No lights. Everything visual hangs under one `THREE.Group` (`G.creatures.group`).

## Things other modules should know

- **Damage numbers:** combat shows floating numbers for the hits it lands itself (melee, arrows, mount attack) — it
  already does. `G.creatures.damage()` therefore only calls `G.ui.floatText()` for hits this system originates
  (creature-vs-creature attacks, stomp, roar — internal `opts.float = true`) and for every hit on a tamed creature / the
  mount (red). So nothing is shown twice. Also shown here: taming bites (gold `+8 %`), narco top-ups (purple), companion
  healing (green), boar foraging (`+4 Beeren`). The `Vector3` passed to `floatText` is a fresh object each time.
- **`damage()`**: `source` is `'player'`, a `Creature`, or anything else (= anonymous, no loot/XP/provocation).
  The player and tamed creatures cannot hurt tamed creatures (friendly fire is ignored → `{killed:false, knockedOut:false}`).
  A ridden mount as `source` counts as the player for provocation. Knockback: `knockback` is the item/creature
  `knockback` value, `dirX/dirZ` need not be normalised; heavy impulses stagger the victim for up to ~1 s.
  Kill XP (`G.craft.addXP`) and loot are handled here: player kills → `G.inv` (overflow → current mount's pack);
  companion kills → `G.inv` if the companion is ridden or within 40 m of the player (overflow → its own pack), otherwise its
  own pack. One aggregated `'item'` notification (`+3 Rohes Fleisch, +2 Leder`), `'Inventar voll'` (`'warn'`) on overflow.
  A killed animal also drops what it carried (taming food!); a fallen companion within 45 m returns its pack + saddle.
  Combat only needs to add `addSkillXP('weapons', …)` for its own hits.
- **`target`** is `null | 'player' | Creature`. `state` only ever holds the contract values; finer phases live in `sub`
  (`'howl'|'warn'|'windup'|'charge'|'recover'|'forage'|'munch'`).
- **`creaturesInRadius(pos, r, filterFn, out?)`** returns *living* creatures whose **body circle overlaps** the query circle
  (centre distance ≤ r + def.radius) — a 2.4 m swing reaches a mammoth whose centre is 4 m away. Unconscious ones are
  included, corpses are not. Optional 4th argument = array to reuse.
- **`getInteractable(pos)`** returns one reused object `{dist, label, action, creature}` (read it immediately).
  `dist` is measured to the body surface. Label of a saddled rideable tame is **`"[E] Aufsitzen · [Shift+E] Menü"`**
  (starts with the contract's `"[E] Aufsitzen"`; the hint makes the Shift variant discoverable). ShiftLeft or ShiftRight
  held while the action runs → `G.ui.openTameMenu(c)` instead of mounting. The ridden mount is never offered.
- **`mount(c)` / `dismount()`** call `G.player.setMount(c | null)` and emit `'mountChanged'` (payload: creature or null).
  If someone calls `G.player.setMount()` directly, `update()` re-syncs `rider` / `mounted` on the next frame.
  `G.creatures.mounted` = the ridden creature (or null).
- **Ridden creature fields for the HUD:** `hp/maxHp`, `stamina/maxStamina`, `name`, `level`, `abilityCooldown` (0 = ready …
  1 = just used), `exhausted` (bool: no gallop until stamina > 25 %), `speed` (m/s), `running`.
- **`mountAbility(c)`** → bool. Uses `def.ability` (`horse: 'jump'`, `bear: 'roar'`, `mammoth: 'stomp'`), costs stamina
  (18 / 35 / 60), cooldown 0.9 / 8 / 6 s. Stomp: the blow lands 0.78 s after the key press (animation), then
  `G.world.harvestArea(pos, 9, ['tree','bush','narco_bush','apple_tree','fiber_plant'])` → `G.inv` (overflow → mammoth pack),
  one aggregated notification, damage + knockback to all non-tamed, conscious creatures within 9 m, sounds `trumpet` + `stomp`,
  `G.player.shake(1)`, dust ring. Camera shake goes through `G.player.shake(amount)` (0.02 … 1) where present.
- **Riding water rule:** mounts wade until the ground is deeper than horse 0.95 m / bear 1.0 m / mammoth 2.3 m below sea
  level, then they stop at the edge (sliding along it). Wild creatures avoid anything deeper than 0.3 m.
- **`drive()`** applies the movement immediately (player → `drive()` → `getSeatPosition()` in the same frame has no lag).
  If nobody calls `drive()` during a frame the mount brakes by itself.
- **Save data:** `serialize()` → `{ v, nextId, tamed:[…], ko:[…] }`. `ko` = wild animals that are unconscious right now
  (torpor, taming progress and their food survive a reload — otherwise an autosave/load would delete a half-tamed mammoth).
  Creature **ids of tamed animals are stable across save/load** (the player's `mountId` restore relies on that).
  `deserialize()` never re-mounts by itself; it dismounts, clears everything, restores, repopulates the wild.
- Events: `'tamed'` (creature), `'creaturesChanged'` (tame, death of a companion, release, rename, mode, saddle, level-up,
  load), `'mountChanged'`.

## Extensions (all optional)

- `new Creature(species, id = 0, level = 1)` — normally created through `G.creatures.spawn(species, x, z, opts)` with
  `opts = { level, yaw, pack, tamed, name, mode, saddled, id, hp }`. Unknown species → `null` + console warning.
- **Levels:** wild animals spawn at level 1–8 (mostly low). `maxHp = def.hp × (1 + 0.06 (L−1))`, stamina +3 %/level,
  `dmgValue() = def.dmg × (1 + 0.05 (L−1))` (× `skillBonus('beastmaster')` when tamed). Companions earn XP for kills
  (`xp`, `xpToNext()`), level up to 40 and announce it (`"Fenrir erreicht Stufe 3!"`, kind `'tame'`). Kill/tame XP for the
  player scales +5 %/level of the animal.
- Creature helpers: `displayName()`, `acceptsFood(id)`, `bestFoodSlot()`, `conscious()`, `setLevel(l)`, `tameEff`
  (1 → 0.3, taming effectiveness), fields `pd` (distance to the player, refreshed every frame), `pack`, `sub`.
- System helpers: `find(id)`, `tamedList()` (returns the live internal array — do not mutate), `mounted`, `group`.
- Default names come from Norse myth per species (Sleipnir, Fenrir, Björn, Ymir, Hildisvini …); `rename()` strips
  control characters and `<>` and limits to 22 characters. The notification on taming is `"<Artname> wurde gezähmt!"`.
- **Companion AI details:** `follow` companions also help against what the player attacked last (not if that animal is
  being tranquillised: anything with torpor > 12 % or unconscious is never attacked by companions). Tamed animals eat
  accepted food from their pack when below 75 % hp. A released animal stays calm for ~90 s.
- **Overhead bars:** pool of 10 billboard sprites (one small canvas each, redrawn only when a shown value changes):
  name + level, hp, torpor (purple), taming (gold), mode gem for tames (green follow / blue stay / red aggressive).
  Wild animals only show bars when hurt, drugged, unconscious or hunting the player/companions.
- Bear behaviour "stands its ground": rears up and roars (~2 s warning) before the first charge. Boars get irritated if you
  stand right next to them for > 3.5 s. Wolf packs howl (sound `howl`) before a hunt, circle, and a lone badly wounded wolf flees.
  Wolf packs occasionally hunt deer (no loot for anybody).

## Assumptions

- `G.world.getSlope`, `nodesNear(x, z, r, out)`, `harvestArea`, `collide`, `getBiome`, `isWater`, `randomPointInBiome`,
  `spawnPoint`, `nightFactor`, `isNight` as in 20-world.js. `G.building.collide / getFloorHeight` and `G.player.shake`
  are used only if present. Models share geometries/materials, so removing a creature only detaches its group.
- `G.combat.damagePlayer(amount, creature)` routes hits to the mount when the player rides (contract §12).
- Wild animals ignore the player until `G.state.started` and while `G.player.dead` / `G.player.boat`.

## Integration pass
- `aggressive` companions: besides wild animals of temperament `aggressive` they now also go for *neutral fighters*
  (`def.dmg > 0`, e.g. boars) within 25 m, as long as the target's base hp is at most 2.5 × their own (a wolf takes a
  boar, not a mammoth). Harmless game (deer, horses) is still left alone. UI tooltip updated accordingly.
- Overhead name / hp plates scale with the camera distance below ~11 m (they no longer fill the screen when the camera
  is close to the animal).

## Review pass (see `review-fixes-creatures-boats.md` for details and measurements)
- Water: nothing walks into water deeper than its wade limit any more (no tolerance); a stopped mount stands still.
- Structures: `G.creatures.structureBetween(a, b)` (public; `'player'` | Creature) — no attack lands through walls,
  palisades or closed doors; blocked animals look for a gap (open door, end of the palisade) or give up. Every animal
  walks on decks. `Creature.bldR` = collision radius against structures (larger than `collR` for bear / mammoth).
- Provocation: a struck animal comes from up to 75 m; pack / herd mates are roused with it; a wounded animal that
  cannot reach its attacker within 16 s flees.
- Companions hold back only while the player is actively drugging an animal (`torporHitT < 6 s`, replaces the old
  "torpor > 12 %" rule); conscious animals lose torpor again after 5 s without a tranq hit.
- Follow slots are at heel (never straight behind = camera boom) and keep clear of the camera.
- Night: the nearest wolf pack hunts the player (`_nightHunt`); wolves do not attack targets in firelight (lit fire in
  warming range, or the player's burning hand torch) unless they were just hurt. Packs take turns biting.
- Shift+E (menu) only counts while standing; Bestienmeister reduces gallop drain and ability cost of mounts.
