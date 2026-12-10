# 60-combat.js — notes (extensions, assumptions, deviations)

Contract §12 is implemented as written (`class CombatSystem`). Top-level names: `CombatSystem` + `CMB_*` only. No lights.
Everything visual (34 pooled arrows, 3 `InstancedMesh` particle pools) hangs under one `THREE.Group` named `combat`,
added to `G.scene` in `init()`. No allocations per frame; no timers; `G.ui` / `G.audio` calls are guarded.

## Extensions (all optional for other modules)

- **Read-only fields** for the HUD: `cooldown`, `cooldownMax` (running player cooldown, s), `drawing` (bow is drawn),
  `mountCooldown`, `arrows` (pool records `{active, stuck, tranq, mesh, pos, vel, …}`), `lastHit` / `lastHitTime`
  (last creature the player damaged, own clock `time`).
- **`reset()`** — clears arrows, particles, timers, buffered input. Called by itself on `'loaded'`; pending swings are
  dropped on `'playerDied'` / `'playerRespawned'`.
- **`nearestTarget(pos, fx, fz, range, halfArc = 0.873, opts = null)`** → `Creature | null`. `(fx, fz)` = flat unit
  direction; `range` is measured to the body surface; `opts = { exclude, tamed (include tamed), unconscious }`.
- **`spawnArrow(origin, dir, opts)`** additionally accepts `source` (default `'player'`; anything else = anonymous arrow
  that cannot be recovered and does not give skill XP) and `recover` (default true), and returns the pooled arrow record
  (or `null`). `dir` need not be normalised. When the pool is exhausted the oldest stuck arrow is recycled.
- **`damagePlayer()`** returns the hp actually lost (0 when dodged / absorbed by the mount).
- **Buffered input:** `playerAttack()` accepts a request up to 0.085 s before the cooldown ends (the player's hold-repeat
  asks 0.03 s early), and a request in the last 0.3 s of the cooldown is remembered and fires when it is over — in that
  case it returns `true` although the swing starts a moment later. `mountAttack(mount)` does the same for requests later
  than 0.5 s into its cooldown (so a held button keeps attacking; the player gives up after 3 refusals otherwise).

## Behaviour beyond the letter of the contract

- **Damage roll:** contract formula × a ±6 % spread; weapons and tools (not fists) crit 7 % of the time for ×1.5 (gold
  number with `!`). Bare fists: 5 dmg, range 1.9, cooldown 0.5, stamina 2. Arrows: `(ammo.dmg + bow.dmg) × skillBonus('weapons')`,
  torpor `× skillBonus('weapons')`, no spread.
- **Targets:** creature in a ±50° arc first (tamed animals are never hit by the player — no friendly fire; knocked-out
  animals only when aimed at closely, so harvesting next to a sleeping tame works), otherwise the best node (±55°,
  preferring what the crosshair ray passes through and what the held tool is suited for). Switching the hotbar slot
  between wind-up and impact voids the blow (stamina stays spent).
- **Floating text:** damage warm white, torpor purple `+N Betäubung`, `Bewusstlos!` on knock-out, grey `Immun` when a
  torpor hit lands on a species with `tameable: false` (deer), player damage red `-N`, `Geblockt` / `Deckung gebrochen!` /
  `Ausgewichen`. Kill loot, kill XP and their notifications are left to `G.creatures.damage()`; combat only adds
  `addSkillXP('weapons', …)` for its own hits and `addSkillXP('beastmaster', …)` for mount hits.
- **Hints (throttled 3 s):** `Dafür brauchst du eine Axt` / `… eine Spitzhacke`, `Inventar voll`, `Du bist zu erschöpft …`,
  `Keine Pfeile im Köcher`; ammo fallback sets `G.player.ammoType` to the other type, notifies once and emits
  `'hotbarChanged'` so the HUD ammo label refreshes.
- **Item notifications** are merged per 0.95 s window (never held longer than 2.4 s; flushed after 0.12 s when a node is
  destroyed): `+7 Holz, +1 Feuerstein`.
- **Arrows:** gravity 9 m/s², 6 s flight; the shot is zeroed on the point under the crosshair (creature, solid node,
  terrain or sea within 70 m), so the arrow lands where the player aims despite the over-the-shoulder camera. They stick
  in terrain, trees and animals (moving with the animal), shatter on rock / ore, vanish in water. Normal arrows that
  missed stay recoverable with 75 % chance (walk over them within 40 s), arrows in an animal with 40 % (returned when it
  dies or is knocked out); tranq arrows are always used up. Buildings: every flight step is tested as a segment
  against `G.building.raycast` (walls, palisades, closed doors, roofs, furniture); foundations via `getFloorHeight`.
- **Mount attacks** (`CMB_MOUNT`): horse kick (1 target, 0.6 × dmg, 12 stamina, 1.15 s), bear swipe (≤ 3 targets, ±66°,
  18 stamina, 1.35 s, harvests ≤ 3 trees/bushes at × 1.25), mammoth tusk sweep (≤ 8 targets, ±83°, reach 3.6 m, 26 stamina,
  2.0 s, fells ≤ 10 trees/bushes/fiber plants/branches at × 2.6). Damage uses `mount.dmgValue()` when present, else
  `def.dmg`. Node yields are multiplied by `skillBonus('beastmaster')`; harvest goes to `G.inv`, overflow into `mount.inv`.
  Tamed and unconscious creatures are spared. Voices (`neigh` / `growl` or `bearRoar` / `trumpet`) at most every 4 s.
- **`damagePlayer`:** shield covers ±75° in front; a block costs `shield.stamina × clamp(amount / 20, 0.6, 2.2) ×
  staminaCostMult()`; without enough stamina the guard breaks (remaining stamina drained, only 40 % of the block applies).
  Knockback = attacker's `def.knockback` (× 0.35 when blocked), applied to `G.player.vel`.

## Used beyond the contract's player surface (all guarded)

`G.player.rolling`, `G.player.swimming`, `G.player.shake(amount)`, `G.player.useStamina(n, force)`, `Models.actionImpact`,
`G.building.raycast(ox, oy, oz, dx, dy, dz, max, pad, mode)`, `G.creatures.structureBetween(a, b)`.

## v2 – Kattegat (contract §19.10)

Everything below is guarded: with a crafting system without buffs, a world without `raycastStatic` or creatures without
`alpha` / `rad` / `hgt` the module behaves exactly like v1 (nothing throws or warns). No new lights, no new pools, no
allocations; new top-level names are `CMB_`-prefixed only (`CMB_BUFF_MAX`, `CMB_FROST_TEXT`, `CMB_IMMUNE_TEXT`,
`CMB_PAL_FROST`, `CMB_PAL_RIME`, `CMB_rad`, `CMB_hgt`).

- **Berserker:** `_strikeCreature` multiplies the physical melee damage by `G.craft.meleeBuffMult()` (`_meleeBuff()`:
  missing method, NaN, ≤ 0 or > 4 → 1). Applies to fists and every tool / weapon; **not** to arrows and **not** to mount
  attacks (the mead makes *your* blows harder). Formula now:
  `item.dmg × attr.melee × skillBonus('weapons') × meleeBuffMult() × spread(±6 %) × crit(7 % → ×1.5) + item.frost`.
- **Frost (`item.frost`, data-driven, no item id in the code):** flat bonus on top, deliberately not scaled by attribute,
  skill, buff or crit, so the tooltip number („Frostschaden +10“) is exactly what the second float text shows. Physical +
  frost go to the creature in ONE `G.creatures.damage()` call (one kill, one loot roll, one provoke). Feedback: the usual
  warm-white number shows the physical part, a second icy-blue line `+10 Frost` (`#8fd8ff`) sits one slot (0.42 m) above
  it; `_burstFrost()` = 8–10 unlit ice-blue glints from the spark pool (they glow at night), 2 bluish mist puffs and 3 ice
  splinters from the chip pool. Hit strength, camera shake and weapons-skill XP use the total. Frost never applies to
  resource nodes.
- **Float text slots** are now stacked dynamically: damage, then frost (if any), then torpor / `Immun`, then
  `Bewusstlos!`. Without frost the layout is identical to v1.
- **Alpha beasts** (`c.alpha`, never the def): a torpor attempt (tranq club or tranq arrow) shows grey `Immun` instead of
  `+N Betäubung`, plus the hint „Alpha-Bestien trotzen jedem Betäubungsgift“ (kind `warn`, at most every 20 s) because an
  alpha wolf / bear / mammoth belongs to a species that normally *can* be drugged. The torpor itself is discarded by
  `G.creatures.damage` (creatures' part). Combat additionally reads the per-creature size `c.rad` / `c.hgt` that
  creatures publish (alpha = def × 1.25) wherever it used `def.radius` / `def.height` for a *target* (`CMB_rad`,
  `CMB_hgt`): melee reach and arc, hit point of the particles, height of the float texts, arrow hit sphere, crosshair
  zeroing and mount-attack reach. For ordinary animals `rad === def.radius`, so nothing changes; without the fields the
  def is used.
- **Arrows vs the village:** each flight step is additionally tested with
  `G.world.raycastStatic(ox, oy, oz, ux, uy, uz, segLen)` (unit direction, max = step length; result must be a finite
  distance ≥ 0, `Infinity` / NaN = no hit). A hit behaves like a hit on a built wall: the arrow sticks (wood chips,
  `arrowHit` sound, recoverable with the usual 75 %). The crosshair zeroing (`_aimPoint`) also stops at such a blocker,
  so the arrow converges on the palisade / house wall the crosshair rests on instead of on the terrain behind it.
  Assumption: `raycastStatic` has its own cheap broad phase (it is called once per flying arrow per frame, anywhere on
  the island) and returns `Infinity` far from the village.
- **Battle axes** (`war_axe`, `frostbite_axe`: `tool: 'axe'`, `anim: 'chop'`, `woodMult: 0.5`): against creatures they are
  ordinary weapons (overhead chop, impact at 50 % of the swing, crits, knockback 4.5 / 4). Against trees they work as
  axes (no „Dafür brauchst du eine Axt“), yield × 0.5 — and, **deviation from the letter of §12**, an axe with
  `0 < woodMult < 1` also bites only `woodMult` of its damage into the trunk. Without that the 36-dmg rune axe would
  fell trees 50 % faster than the iron wood axe (24 dmg). Per swing now: stone axe 12, war axe 15, frost axe 18, iron
  axe 24 (× woodcutting bonus); wood per tree: half of a stone axe's, a quarter of an iron axe's. Existing axes
  (`woodMult ≥ 1`) are untouched.
- **Not changed on purpose:** no safe-zone logic in combat (the player may swing inside the village; nothing wild lives
  there — creatures' part), kill loot / XP / `'creatureKilled'` stay in `G.creatures`, melee is not blocked by village
  blockers (only by built structures via `G.creatures.structureBetween`).

