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
  dies or is knocked out); tranq arrows are always used up. Buildings: only `G.building.collide` (2D push-out) exists, so
  arrows are stopped by structures when flying lower than 3.6 m above the terrain; foundations via `getFloorHeight`.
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
`G.building.collide(vec, radius)`.
