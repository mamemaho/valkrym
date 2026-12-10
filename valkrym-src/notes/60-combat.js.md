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


## v4 – Elementar-Gefährten (contract §21.4, §21.8)

All new top-level names are `CMB_`-prefixed (`CMB_COMBAT_*`, `CMB_SHADOW_*`, `CMB_CRIT_TEXT`, `CMB_FROST_K/T`, `CMB_EMBER_*`,
`CMB_THUNDER_*`, `CMB_RING_T`, `CMB_RINGS`, `CMB_BOLT*`, `CMB_PAL_BOLT`, `CMB_PAL_SHADOW`, `CMB_form`, `CMB_glowTexture`).
No lights: every glow is additive `MeshBasicMaterial` / `LineBasicMaterial` (`fog:false`, `toneMapped:false`, `depthWrite:false`).
All objects are created in `init()` (`_initElementalFx`) and pooled; no per-frame allocation. Every call into creatures is
guarded (`typeof … === 'function'`), so a creatures module without v4 simply gets no statuses / no trail.

- **`inCombat()`** → bool: `G.player.timeSinceHurt() < 8`, or any creature `alive && !tamed && state !== 'unconscious'`, in
  `chase`/`attack`, with `target === 'player'` or `target === G.player.mount`, within 40 m (xz) of the player. No allocation.
- **`elementalStrike(src, target, dmg, opts)`** → damage result (+ `crit`). Form via `CMB_form(c)` (`c.form()` first, then
  `ELEMENTALS[c.species]` when its `id === c.elem`), with fallbacks 0.35 / ×2.2 / slow k 0.6 t 4 if the table is missing.
  Shadow: `Math.random() < crit` ⇒ dmg × critMult, float „Kritisch! <n>“ in `#b48cff` (n = effective `res.amount` when creatures
  report it), violet sparks, small shake when it is the player's mount. While a crit is shown and `opts.float === true`, the
  flag is cleared for that one `damage()` call (no second number) and restored. Frost (target alive, not tamed):
  `applyStatus(target, 'slow', { k, t })` (reused object), `_burstFrost`, float „Frost“ (`CMB_FROST_TEXT`) one slot above,
  sound `frost`. `target === 'player'` (should not happen) → `damagePlayer`. Without a damage API a reused zero result is
  returned (never throws).
- **`_resolveMount`** calls `elementalStrike(m, c, dmg, reusedOpts)` when `m.elem`; the normal damage number is skipped on a
  crit. Mount radius now reads `m.rad` (the scaled Schatten-Fenrir) before `def.radius`.
- **`CMB_MOUNT.wolf`** `{ dmgMult 1.6, reach 1.6, arc 0.9, maxHits 1, knock 4, stamina 10, cooldown 0.8 }`, rest = default
  (`dur 0` → from `def.attackCooldown`, no voice).
- **Ember trail** (`_updateEmberTrail`, in `update` while `_ready`): if `G.creatures.summonedElemental()` is `fire`, alive,
  conscious and `running`, a patch is dropped every 0.6 m along its path (up to 4 per frame, interpolated; jump > 12 m restarts
  the trail; never on water). Ring of 24 `{x,y,z,t,life,r,em,vs}`, life/dps/t/r from `form.ember` (2.5 s, 8, 3, 1.1).
  Look: one `InstancedMesh` of flat additive glow discs (`combat:embers`, flickering orange, fading, visual size jitter) +
  rising embers from a dedicated 80-slot spark pool (`_embers`, `CMB_PAL_SPARK`, negative gravity). Every 0.2 s every wild,
  conscious creature within 1.1 m + its radius of a live patch (|dy| < 2.5) gets `applyStatus(c, 'burn', { dps, t, src: horse })`.
  Sound `flame` (vol 0.3) at most every 0.8 s while trailing. Paused → no `update` → frozen.
- **Burning animals** (`c.burnT > 0`, ticked by creatures) shed 2 embers every 0.09 s within 120 m of the player
  (`_updateBurnFx`) — the "ember sparks by combat" of §21.6.1.
- **`lightningShockwave(src, x, y, z, radius)`** → number of creatures hit. Victims: alive, conscious, non-tamed, not `src`,
  `d − rad ≤ radius`, |dy| ≤ 6, not `structureBetween(src, c)`. Damage `src.dmgValue() × 2.2 × (1 − 0.5·d/radius)`, knockback
  `18 × falloff`, direction away from the centre (`float:false`; combat prints the number via `_floatDamage`). Never the player.
  `beastmaster` XP 2/hit when `src` is the player's mount. FX: one of two pooled additive rings (`combat:shockRing`, ease-out
  0 → radius in 0.45 s, fading) + ground flash disc; 8 pooled bolts (`combat:bolt`, `LineSegments` with two strands — main path
  + offset twin — because WebGL lines are 1 px; 0xcfe8ff additive; re-jagged every 30–60 ms, life ≈ 0.2 s): 2 from the sky onto
  the beast, one from the tusks to each of the first ≤ 6 victims, the rest crawling over the ground to the ring; 4 sparks along
  each bolt + 26 radial sparks + dust. `G.player.shake(0.6)` when riding it (else × distance falloff over 45 m), sound `thunder`.
- **`reset()`** (on `'loaded'`) also clears patches, embers, rings and bolts (`_clearElementalFx`). The main spark pool grew
  64 → 96 for the bolt bursts.

### Deviations / notes
- „Kritisch! <n>“ is shown with the exact contract text; the UI makes a float "big" only when the text ends in `!`, so it is
  rendered in normal size (UI owner may add a rule for texts starting with „Kritisch“).
- Shockwave includes a victim whose body edge is inside the radius (`d − rad ≤ radius`); falloff uses the centre distance.

v4 final fix round: the ember trail passes `'player'` as the burn source once its horse is no longer alive (dismissed / banished while
patches still glow), so those burns still credit the owner instead of nobody.
