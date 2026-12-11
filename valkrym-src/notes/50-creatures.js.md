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
  walks on decks. (`Creature.bldR` is legacy — structures meet the whole body since v3, see below.)
- Provocation: a struck animal comes from up to 75 m; pack / herd mates are roused with it; a wounded animal that
  cannot reach its attacker within 16 s flees.
- Companions hold back only while the player is actively drugging an animal (`torporHitT < 6 s`, replaces the old
  "torpor > 12 %" rule); conscious animals lose torpor again after 5 s without a tranq hit.
- Follow slots are at heel (never straight behind = camera boom) and keep clear of the camera.
- Night: the nearest wolf pack hunts the player (`_nightHunt`); wolves do not attack targets in firelight (lit fire in
  warming range, or the player's burning hand torch) unless they were just hurt. Packs take turns biting.
- Shift+E (menu) only counts while standing; Bestienmeister reduces gallop drain and ability cost of mounts.

## v2 – Kattegat (CONTRACT §19.9)

**Delivered API / fields**
- `spawn(species, x, z, { …, alpha: true })` → alpha beast (wild only; ignored together with `tamed`). Per-creature
  fields: `alpha` (bool), `scl` (1.25), `rad` / `hgt` / `atkR` (= `def.radius` / `def.height` / `def.attackRange` scaled
  for THIS animal), `told`. `Creature.setAlpha(on, fill)`; `displayName()` → `"Alpha-<def.name>"`. `c.def` is still the
  shared `CREATURE_DEFS` entry and is never written. Stats: hp × 2.4 (inside `setLevel`, so level changes keep it),
  `dmgValue()` × 1.5, default level 3–6, kill XP × 3, knockback taken × 0.6, leash × 1.5, no fear of fire, never loses
  its nerve, not scared by the bear roar, **torpor is ignored** (`damage()` never knocks it out → not tameable; combat
  shows „Immun“ by checking `c.alpha`). Loot: every `chance` entry is guaranteed, trophy (`wolf_pelt` / `bear_pelt` /
  `mammoth_tusk`) at least ×2, plus Hacksilber on top of the normal roll (wolf 60–95, bear 80–120, mammoth 100–140;
  other species 60–90 and no trophy). Look: model scale 1.25 (kept while the corpse sinks), darker coat with a faint
  ember sheen (cached clones of the shared species materials; ivory and eyes untouched), ember eyes (two unlit spheres +
  two additive sprites on the `head` pivot — eye offsets per species are a table here that mirrors 30-models), name tag
  with crown glyph in ember orange, **always shown within 60 m** (ordinary bars: 35 m). Announcements: once
  `"Alpha-… stellt sich dir zum Kampf!"` (`'warn'`) when it takes the player as target; float text „Alpha erlegt!“.
- Alphas live on their own pack object (`pack.alpha = true`): no ordinary animal joins it (respawn skips it), an alpha
  never joins a pack, it is not counted against `def.count`, its ground does not drift, the night hunt ignores it.
- `revealAlpha(duration = 300) → { creature, species, name, x, z } | null` — reuses the current rumour target, else the
  living alpha nearest to the player, else spawns one (wolf / bear / mammoth; weights by `G.craft.level`: < 6 → 70/30/0,
  < 12 → 45/40/15, else 30/40/30; own biome, ≥ 140 m from the village centre, ≥ 90 m from the player, ≥ 95 m from the
  landing beach, preferably 190–340 m from the village). `rumorTarget() → Creature | null`, extra `rumorLeft() → s`.
  The timer ticks in `update()` while `G.state.started`; on expiry: notify `"Die Fährte ist erkaltet – …"` (the alpha
  itself stays and is reused by the next rumour); death ends it.
- `'creatureKilled'` `{ creature, species, alpha, byPlayer: true, killer /*Creature|null*/, level }` — emitted in `_kill`
  right after loot + XP, only for kills of untamed animals by the player / his animals (mount abilities included).
- Drops: optional `chance` (0..1) per `CREATURE_DEFS[..].drops` entry; a roll of 0 items is skipped.
- Save: `serialize()` additionally writes `alphas: [ …_saveCreature fields, alpha: true, told, hx, hz ]` and
  `rumor: { id, left }` (only while a rumour runs). `deserialize()` restores alphas with their ids (awake, own ground)
  before the wild is repopulated, then the rumour; missing fields (old saves) = no alphas, no rumour.

**Safe zone** — everything goes through one cached analytic test (`CRT_inSafe`: bounding circle from `G.world.village`
first, then `G.world.inSafeZone`; without that function the plain `safeRadius` circle; without a village: off — re-probed
once per second and on load). Applied to: `_findSpawnPoint` (before `fallback`; 12 m margin for everybody, predators keep
`safeRadius + 45` m), `_spawnGroup` scatter, respawn incl. the join-a-pack path, pack-home drift, flee-settle, `_nightHunt`
(a player inside ends the stalk; new ground never within 8 m of the zone), `_pickWander`, `_acquire` (player, companions,
deer inside are no prey), boar irritation, `_wake`, per-think target validation (target inside → `_breakOff`), and as a hard
border in `Creature._advance` / `_probe` for every non-tamed animal (also in the 5 Hz far LOD and against knockback).
An animal that is inside anyway is driven out (`_evict`: flees radially, its ground moves out; after 10 s it is put outside).
Tamed animals are not restricted.

**Deviations / decisions not spelled out in §19**
- `spawn()` of a *wild* animal requested inside the zone does not fail: the animal appears at the nearest decent ground
  outside (radial exit). Tests that spawn wild animals next to a player standing in the village will find them at the border.
- `release(c)` inside the zone is refused (`false`, `'warn'` „Im Dorf kannst du kein Tier freilassen – führe … vor die Tore.“).
- A wild animal hit from inside the zone (archer on the palisade) flees for 7–10 s together with its pack / herd instead
  of taking the attacker as target.
- Hit circle of an alpha: `creaturesInRadius`, separation, bars and its own bite reach use the scaled `c.rad` / `c.atkR`;
  code in other modules that reads `c.def.radius` / `c.def.height` directly (arrow hit test, float text of combat, minimap
  dot) still sees the normal size.
- Loot of a companion far from the player (≥ 40 m, not ridden) still goes silently into its own pack; currency cannot
  (core books it into the wallet), so that part is reported: `"<Name> hat Beute gemacht: +7 Hacksilber"` (`'item'`, sound `coin`).
- **Kill assists (fix for scenario 4b "wolf earned xp"):** it was a real game weakness, not only a flaky test — companion
  XP went to the last bite alone; in 4b the tamed boar (mode `stay`, defending the wolf) usually lands it, so the wolf that
  started and fought the fight got nothing (10/10 in a reduced repro on the untouched build). Now every other companion
  that drew blood from the victim within 12 s gets 60 % of the companion XP (`hitWho` / `hitAt` on the companion); the
  killer still gets 100 %, the player's share is unchanged.


## v3 – Animals against built structures (fx-walls)

**Whole body, not the centre.** Per species the model is measured once at rest (`CRT_bodyExtents`, all pivots straight,
`Box3.setFromObject(group, true)`): `c.bodyE = { front (snout / tusk tip), rear (tail tip), hw (half width + 4 cm),
headY, midY }` (shared, unscaled; × `c.scl` for alphas). `Creature._bodyCollide()` pushes a row of circles (radius hw,
spacing ≤ 1.2 hw, snout first) plus two "corner" circles at each end (radius ≥ 0.2 — smaller probes are points in
`G.building.collide` —, tips at the full front / rear extent, so a head turned aside keeps its reach) out of walls,
window walls, door frames, closed doors, palisades, stations and deck flanks; every push moves the whole animal (6 passes).
Runs in `_advance` and again after `_separate` for every animal a pack mate / the player shoved. Cheap early-out
`_structNear()`: no pieces, or no building-hash cell (`G.building._hash`, `BLD_key`) under snout, centre and tail.
Trees / rocks: unchanged (`collR`).
- **Slices (any frame rate).** `_advance` moves translation AND turn together in slices: no body point (snout / tail at
  `max(front, rear)·scl` from the centre) travels more than `0.6·collR` per slice, `_bodyCollide` after each. Near
  structures always — far LOD steps (0.2–0.3 s, `full = false`) included —, elsewhere only on full updates (trees).
  Before, at dt ≥ 0.04 a turn plus a step could carry a snout / corner circle past the middle of a wall, which then
  pushed the whole animal out on the far side (wolf pack inside the closed hut at 20–25 fps).
- **Through-the-timber guard** (`_structResolve(x0, z0, ya0, ex, ez)`): a structure push larger than `CRT_POP`
  (0.12 m) is checked with `_crossed` (rays at mid / head height: old → new centre, snout path, tail path); if the body
  went through a structure, the frame is undone (start pose, which was clear; speed / knock-back 0; turn counts as
  barred). If the start pose was not clear either (a door shut on the animal), the resolved pose is kept.
- **Turning on the spot** that would wedge the body between two structures is undone (`_structResolve`); the animal
  then turns the long way round for ~1.2 s (`turnBlk/turnBlkT` in `_turnToward`, `_turnBarred`); barred both ways
  → it steps along its own axis for 0.8 s (`wedgeT`) until it has room.
- **Doorways** (`_doorway`, `_doorGo`, `dwOn/dwSg/dwT`): once the body line crosses the plane of an OPEN door frame
  within the opening (± 0.3 m), or the snout is within 0.8 m of it while the goal lies on the other side, `_go` hands
  over to `_doorGo`: the animal lines up with the doorway axis (the nearer of the two directions — that turn never
  sweeps head or tail into the frame), pursues the axis and walks straight through towards the goal's side (backwards
  if it faces the other way) until the whole body is through. Stuck 1.5 s (barred, or the turn does not come free) →
  the other way out. While `dwOn` the collision body squeezes to the opening: the `CRT_BODY_PAD` margin may shrink away
  (never below the real half width) and the corner circles reach exactly the half width. This replaced the old
  wedge oscillation of a companion lying across the doorway (wolf body 2.46 m, opening 1.3 m).
- **Door width** (`CRT_doorHalf()` = `BLD_DEFS.doorframe.door[2]`, 0.65 m, read lazily; `c.fitsDoor` = real half width
  `(hw − CRT_BODY_PAD)·scl ≤ 0.64`, set in the constructor and in `setAlpha`): measured real half widths — wolf 0.21,
  boar 0.30, horse 0.31, deer 0.39, **bear 0.62 (fits, ~3 cm to spare)**, alpha bear 0.78 and mammoth 1.30 (do not
  fit). For an animal that does not fit, `_findGap` / `_findExit` only accept a way whose free ray has room for its
  whole body (raycast pad = real half width), so a door is no gap for it; a following companion that does not fit and
  has no way waits where it is (`_followWay` → 3) instead of pushing at the wall.
- **Attack lunge:** after `model.update()` the model's `body` pivot (bite / gore / swipe lunge, hurt flinch) is clamped
  by three rays (snout at head height, both front corners at mid height) to the room in front of the snout
  (`_clampLunge`, only while the pivot is displaced and a structure is near).
- `blocked` is also set when timber ate ≥ 70 % of the step (ends a boar charge; knock-back into a wall stops there).

**No attacks through timber.** `_lineBlocked(c, t)` = `structureBetween` (chest to chest, as before) OR the line from
the attacker's head (0.8 × front, head height) to the target's body hits `G.building.raycast(…, len, 0, 2.2)` (physics
view: walls, window walls, door frames, closed doors, palisades, decks, roofs; free-standing pieces only from 2.2 m up —
same filter as `structureBetween` and the gap search, so a wolf bites across a chest, bed, workbench or campfire) OR
`G.world.raycastStatic` (village).
Gates: start of a melee attack (`_actChase`, no windup), the impact (`_strike` – bites, claws, gores, tusks, the boar
charge hit; wild and tamed, vs player, mount, companions, prey), boar windup start and charge start, bear-roar damage
(the scare still goes through walls), mammoth-stomp damage (`structureBetween`). `sightBlk` (think rate) uses it too.
60-combat needs no change: every creature→player hit comes from `_strike` (→ `G.combat.damagePlayer`).

**Blocked behaviour** (`_actChase`, `c.sightBlk`): the animal stops at the outside of the timber. (a) a way in it can see
(`_findGap`: rays from the target that run free ≥ 2.5 m — open door, wall end, end of the palisade —, spots on them
abreast of / further out than the animal; fallback `_findExit`: rays from the animal, at most every 0.8 s) → it runs
there and then on along the free line (`_gapAhead`, pursuit point 1.5 m on) through the opening; otherwise (b) it slides
along the structure (`_probe` is structure-aware near buildings: three knee-high rays — centre line and both flanks —
over a body length, never beyond the goal, finer offsets first so it lines up with a doorway), and wild animals alternate
search (3.5–5 s, direction flips) with gnawing (`_gnaw`, 3.5–5.5 s; first after 2.5–4 s): walk up to the timber towards
the target, face it, attack animation every 1–1.6 s (lunge clamped), sound `chop` / `hit` (quiet, low pitch), now and
then the species' voice, 3 dust puffs at the foot of the wall — cosmetic only, no structural damage. (c) after
`CRT_BLOCK_GIVEUP` = 20–28 s blocked (sightT; 0.5× while it follows a known gap and gets somewhere, 1× while it presses
against timber — `blocked` / `pressT`; also 1× while the line is free but timber holds it up, e.g. the frame of a door it
does not fit through; it only decays while the animal makes headway) it breaks off (`_blkGiveUp` → `_breakOff`, flees
only if just hurt) and stays calm 16–26 s; companions give up after 8 s (as before). `chaseT` does not run while blocked (the
16 s chase limit would otherwise cut the 20–28 s short). Leash, pack `holdBack`, fire shyness: unchanged.

**Companions and doors.** Follow mode (`_actTamed`): the slot is pulled in (`slotK`, `_slotRoom`) until it lies on the
player's side of the timber; ~3 Hz `_followWay`: 1 = master behind timber → via the gap spot (door), 2 = master in
sight but the slot behind a wall → straight to him (stops 0.7 m beside him), 3 = wait (too wide for the door). An open
door (`_doorT ≥ 0.5`) is an opening for everybody that fits (`fitsDoor`); a teleported companion is pushed out of walls.

**Test:** `tests/gameplay/g2.js` — closed 1-cell hut (3 walls + door frame, closed), player inside: wolf 38 s, alpha wolf
and bear 28 s each: every frame all (sampled) model vertices + the snout tip (most forward vertex of the `head` pivot)
are checked against the wall / door boxes (≤ 5 cm), no creature damage, never inside, ends outside, gnaws, gives up, no
jitter (velocity reversals, yaw jumps, pops); door opened → the wolf gets in and bites (every hit with a free line head →
player chest); palisade line vs a charging boar (player steps behind it mid-charge); tamed wolf follows into the hut
through the door and back out, then 4 more in-and-out trips with the master at other spots outside (each < 20 s);
a pack (3 wolves + alpha) at **dt 0.05** for 30 s (body depth every frame, nobody inside, no damage); a tamed bear follows
into the hut (master at the back wall) and out again (≤ 5 cm in the frame); a wild alpha bear at the OPEN door never gets
in, does no harm and gives up within 45 s; open terrain: a wolf still bites. Screenshots `g2-wolf-at-wall`,
`g2-bear-at-wall` (camera from outside, simulation paused; the cutaway is switched off for the shot —
`B.cutawayAuto = false` for 1.5 s — so the full wall stands).

**Known limits:** village buildings still collide with the body centre only (`G.world.collide`, `collR`) — wild animals
never enter the village, tamed ones may poke a snout into a village house. A door that closes on an animal standing in
the frame can overlap it by a few cm for the single frame in which `_doorT` drops below 0.5 (resolved the next frame).
`G.building.raycast` scans every piece (bbox reject): measured 0.15 ms per `G.creatures.update` for 6 wolves blocked at
a hut inside a 285-piece base — a hash-based short raycast in 70-building would cut this further. The outer 12 × 12 cm corner square where two snapped walls meet is not covered by any wall box
in 70-building (`BLD_DEFS.wall.boxes` stop at ±2 m) — not observed to matter.


## v4 – Elemental companions (CONTRACT §21.6) — AS BUILT

**Creature** (fields owned here, never on `def`): `elem` (`null | 'fire' | 'frost' | 'thunder' | 'shadow'`), `form()` →
`ELEMENTALS[species]` (or null), `setElem(id, keepRatio = true)` (like `setAlpha`: `scl = form.scale` → `rad / hgt / atkR /
fitsDoor`, maxHp × `hpMult` inside `setLevel` next to the alpha factor, model scale, look via `Models.elementalLook` kept in
`c._elemFx` and updated in the full-LOD path with a reused `{ speed, running, ridden }`), `speedMult()` (= form `speedMult` ×
frost `slowK` while `slowT > 0`; applied to `want` at the top of `_go` and to walk AND gallop top speed in `drive`; the
`running` / gallop thresholds scale with it), `canRide()` (`alive && tamed && (elem ? true : rideable && saddled)`; used by
`mount()`, `getInteractable`, and by player / UI / minimap). `drive`: no stamina drain at the gallop for `form.freeGallop`.
`CRT_RIDE.wolf` as in the contract except `pivot` (see deviations). Elementals keep their saddle if they had one;
`unequipSaddle` no longer dismounts an elemental.

**Status effects** (`G.creatures.applyStatus(c, 'slow', { k, t })` / `applyStatus(c, 'burn', { dps, t, src })` → bool): wild animals
only (tamed / player never). Refresh = longer remaining time and stronger effect win. Ticked in the shared timer block of
`_updateCreature` with the LOD step (also while unconscious). Slow: `Models.tintCreature(model, 'frost')` on start, `null` at
the end. Burn: every 0.5 s `damage(c, burnDps · 0.5, { source: burnSrc, float: true })` (own opts object); a source that
left the world counts as none. Taming completes → status cleared.

**damage()**: `amount *= form.dmgTakenMult`; the result carries `amount` (effective). Lethal damage on an elemental banishes it
(result `banished: true`, `killed: false`): `hp` = 30 % at once, then `_dismiss(c, banish)` → record `hp 30 %`, `rest 60`, notify
„<Name> kehrt erschöpft ins Geisterreich zurück.“ (`warn`). Hits that land while the creature loop runs (bites, burn, stomp,
`damagePlayer` on a ridden elemental) are queued (`c._banishQ`) and executed right after the loop — `list` is never spliced
during the loop; further damage on a queued creature is ignored. `release()` of an elemental is refused (warn text of §21.6.1).

**Abilities**: frost roar additionally slows every creature it damages (`form.frost`, sound `frost`); thunder stomp keeps the
harvest / dust / ring and replaces the damage loop by `G.combat.lightningShockwave(c, x, groundY, z, form.thunder.radius)` (falls
back to the old loop if combat lacks it); `_strike` of an elemental vs a Creature → `G.combat.elementalStrike(c, t, dmg, opts)`
(fallback `damage`).

**Ritual** (`ritualCost`, `ritualCandidates`, `performRitual`) as in §21.6.2. Reasons in this order: „Ist bereits ein
Elementar-Gefährte“ · „Bewusstlos“ · „Zu weit vom Altar entfernt“ · „Es fehlt: 2× Eisenbarren, 150 Hacksilber“ (missing items as
`n× Name`, missing silver as plain „N Hacksilber“). Payment: `inv.has` + `craft.silver` checked first, then `spendSilver`, then
`inv.consume` (refund via `addSilver` if that ever failed). Effects: ritual fx at the altar (terrain height), summon fx at the
animal, sound `ritual`, `summon` 1.6 s later; XP `form.xp` + beastmaster 40; notify `'tame'`; events `ritualDone`,
`elementalsChanged`, `creaturesChanged`.

**Summon / dismiss / spirits** (§21.6.3): `_spirits` = records (`_saveCreature` + `elem`, `rest`, `maxHp`). `boundElementals()`
(fresh array; live first; `rest` in s with one decimal), `summonedElemental()` (no allocation), `summonElemental(id)`,
`dismissElemental(c?)`. Refusal order: dead · boat · swimming · rest („… (0:42).“, `CRT_mmss`) · global cooldown 2 s („Die Runen
sammeln noch Kraft …“) · no spot. Spot: 16 directions (beside the player first, right/left, fanning to front/back) × radii
2.5 / 4.5 / 7 m + body radius; height ≥ WATER_LEVEL + 0.1, slope ≤ 0.8, not `isWater`, `G.world.collide` / `G.building.collide`
do not push, `G.building.raycast` and `G.world.raycastStatic` from the player's chest to the spot free. The record is restored
through `_restore` (same id, inv, level, name, saddle, hp; `elem` applied before hp), mode `follow`, scale-in 0.5 s (cubic),
summon fx in the form colour, sound `summon`, notify `'tame'`. Dismiss: ridden → `dismount()` (player set down beside, emits
`'mountChanged'`), record → `_spirits`, `c.inv.clear()` (the pack lives in exactly one place), removal from `list` / `_tamed`
(`_reslot`) / `_near`, bar detached, `_purgeRefs` (other creatures' `target` → `_dropTarget`, `warnTarget`, `hitWho`, `lost`,
`burnSrc`, packs' `target`, `_pTarget`, `_interC`, `_inter.creature`, `_lblC`, `_gapFor`, rumour, `_pMount`, `mounted`, bars),
`c.alive = false`, `state 'dead'`; the model shrinks away over 0.4 s (`_vanish`, removed afterwards; immediately if hidden),
dismiss fx, sound `dismiss`, notify `'info'`. Spirits heal 1 % max hp/s and count `rest` down in `update`.

**Fast travel**: listener `'playerTeleported'` → `_playerTeleported`: the summoned elemental (unless ridden, any mode) and every
companion in mode follow / aggressive within 150 m of `from` → `_teleportToPlayer` (a hunt in progress is dropped first).
`_teleportToPlayer` now also rejects spots that `G.world.collide` pushes (village houses, rocks) for the first 9 tries.

**Effects**: two `Models.createSummonFx()` instances (built in `init`, children of `G.creatures.group`; `_fxA` summon, `_fxB` ritual +
dismiss; whichever is free if the preferred one still plays), updated in `_updateFx` while `active`. No lights. Elemental name tags
are drawn in the form's `css` colour.

**Save**: tamed / ko / alpha records gain `elem` (null = none); `spirits: [record + elem + rest + maxHp]` (copies).
`deserialize`: after `_clear()` (which also empties spirits, cooldown, queue, vanishing models) the live tamed are restored with
their form; if a save holds more than one live elemental the extra ones go to the spirit realm quietly; then `_restoreSpirit`
normalizes each spirit (unknown species / wrong form / an id already live or already a spirit → skipped; level clamp, `maxHp`
recomputed from the level formula, hp clamp 1..maxHp, rest clamp 0..600) and lifts `_nextId` above every id. Old saves: no
fields → no elementals. Emits `'elementalsChanged'` after a load.

**Extensions / deviations**
- `CRT_RIDE.wolf.pivot` is **0.32**, not the contract's 3.2: `pivot` is the minimum speed factor while turning hard
  (`clamp(…, pivot, 1)`); 3.2 would make the clamp return 3.2 → the wolf would run at 3.2× speed whenever it turns. `drive` also
  clamps `pivot` to ≤ 1 now. `gallopTurn: 1.8` is used as given (the wolf turns faster at the gallop).
- `ritualCandidates` lists animals up to **30 m** from the altar (the contract's reason „Zu weit vom Altar entfernt“ (> 12 m) would
  otherwise never appear); only those within 12 m can be `ok`. Each entry also has `dist`.
- `performRitual(c, x, z, opts)`: optional `opts.free === true` skips tribute and distance (debug / tests); `G.debug.elemental`
  in 99-loop uses `setElem` directly instead, which works too.
- `damage()` result: extra `banished: true` on a banishing hit.
- `summonElemental(id)` of the one already summoned → `{ ok: true }` without change. Unspecified refusal texts: „Im Tod kannst du
  keinen Gefährten rufen.“, „Dieser Gefährte ist nicht an deinen Runen-Talisman gebunden.“, „Die Beschwörung ist misslungen.“;
  `dismissElemental` with none summoned → `{ ok: false, reason: 'Kein Elementar-Gefährte ist gerufen.' }`. Failed API calls play `error`.
- The 2 s cooldown starts with a successful `summonElemental` only (a ritual or a dismiss does not start it).
- `dismissElemental` called while the creature loop runs is deferred to right after it (returns `{ ok: true }`).

**Test**: private scenario (scratch, not in the repo) covering ritual refusal / payment / XP / event / hp × 1.25, fire gallop
20.25 m/s with unchanged stamina, wolf scale 1.35 + saddle-less mount + 13.5 m/s gallop, slow / burn, dismiss / summon /
cooldown / banish (API and inside the frame loop by wild wolves), release refusal, swim refusal, save → mutate → load (elem,
spirits, ids, pack contents), old save, fast-travel follow, thunder stomp (wild hurt, tamed + player not), light count — 54/54;
g2 (v3 walls) 38/38, s3, s4a, s4b, s7, v2, r12 pass.

v4 final fix round:
- `performRitual`: a saddled animal gives its saddle back before the transformation (`_giveLoot` into the bag, overflow into the animal's
  own pack — never lost); `saddled = false`, model saddle off. `equipSaddle` refuses an elemental („Ein Elementar-Gefährte trägt dich ohne
  Sattel.“, info). An elemental from an older save that still wears a saddle can take it off in its tame view (UI shows the saddle slot then).
- Three `createSummonFx` instances (`_fxA/_fxB/_fxC`, was two): a ritual with another elemental summoned plays dismiss + ritual + summon at
  once. `_playFx` prefers A for 'summon', B for 'ritual' / 'dismiss', takes any free instance when the preferred one runs, and only when all
  three run restarts one that is not showing 'ritual' (instances carry `_crtVar`).
- `_restoreSpirit`: a spirit record whose id already lives (or already rests) is still skipped, but its pack is merged (`_mergeSpiritPack`)
  into the live animal's pack / the kept spirit record; currency → `G.craft.addCurrency`. Only edited / imported saves hit this.
- `_purgeRefs`: a removed tamed creature (dismissed elemental) leaves `'player'` as the burn source of the creatures it set alight, so
  ember kills keep counting for the owner.


## v5 – Runenmagie hooks (CONTRACT §22.12) — AS BUILT

**Chill** (`Creature.chillT`, not saved): `applyStatus(c, 'chill', { t })` → `chillT = max(chillT, t)` (wild, alive only — tamed /
transient / dead refused like slow and burn). Ticked in the shared timer block next to `slowT` (LOD step, also unconscious). One
`_tint` flag: the frost tint is on while `slowT > 0 || chillT > 0`; `_endSlow` keeps it while chilled; the chill tick removes it
when no slow is left. Chill does not slow. `hasStatus(c, 'slow'|'burn'|'chill')` (alive only), `clearStatus(c, kind) -> bool`
(consumes; untints when nothing frosty is left; also works for 'slow' / 'burn'), `_clearStatus` clears chill too.

**heal(c, n, opts) -> healed**: alive tamed creatures (spirit wolves included; not wild, not one queued for banish / vanish), capped
at `maxHp`; green „+n“ float (`#8fdc7a`) only when ≥ 1 hp was restored and `opts.float !== false`.

**Seelenstärke**: `setLevel` multiplies an elemental's `maxHp` by `G.magic.elemHpMult()` (next to `hpMult`), `dmgValue()` by
`G.magic.elemDmgMult()`; `_restoreSpirit` uses the same formula. Both through `CRT_magicMult(fn)` (1 when `G.magic` / the
method is missing, throws or returns nonsense). `'talentsChanged'` → `_refreshSoul(e)`: every live elemental re-runs
`setLevel(level, false)`, hp keeps its share (emits `elementalsChanged` + `creaturesChanged` when a maximum changed). On
`reason: 'load'` (65-magic loads after creatures, so the restore clamped hp against the old talents) the hp of the save
(`c._loadHp`, kept by `_restore`) is re-applied instead of the ratio. Spirits in the realm take the new maximum on their next summon.

**Spirit wolves** (`summonSpiritWolves(n, { life, level, power }) -> count`, `dismissSpiritWolves() -> count`, `spiritWolves()` =
the live internal array): live ones fade first; n ≤ 6; each on a free `_summonSpot` (third arg `avoidN`: spots of the same summon
are ≥ 1.6 m + 2·radius apart; fallback: at the player's heels if that is land), `spawn('wolf', x, z, { tamed: true, mode:
'aggressive', name: 'Geisterwolf', level, transient: true, life, power })` — `transient` skips `_tamed`, `_reslot`, `_pickName`,
saddle and `'creaturesChanged'`; `lifeT = life`, `spiritPower = clamp(power, 0.1, 10)` (maxHp × power, `dmgValue()` × power ×
the usual beastmaster factor of tamed animals), look `Models.spiritLook(model, 0x9fffe0)` in `c._elemFx` (updated in the full-LOD
path like an elemental look; disposed when the shrink ends), scale-in 0.5 s, summon fx 0x9fffe0 per wolf, sound `spell_wolves`
once. Name tag in `#9fffe0`. Follow slots: `slot` = index at summon; behind-left / behind-right 2.5 m at ±0.8 rad (further pairs
1.8 m behind), arrive 0.5 m / restart 1.4 m (the normal 3.4 m band let them idle in the camera lens); fetched to the player beyond
60 m, and on `'playerTeleported'` (onto their slots). `lifeT` ticks in the timer block; `lifeT ≤ 0` or a lethal hit (result
`{ killed: false, vanished: true }`) → `_queueVanish` (during the creature loop: `_banishQ` code 3, executed right after the loop;
the wolf leaves `spiritWolves()` at once) → `_vanishSpirit`: removal like `_removeAt` + `_purgeRefs`, shrink + 'dismiss' fx
(within 80 m) + a quiet `dismiss` sound — no corpse, loot, XP, notify or spirit record. `'playerDied'` dismisses them.
Wild `_acquire` takes spirit wolves as prey like companions. Kills by a spirit wolf: loot into `G.inv` (overflow → the ridden
mount's pack), player XP × 0.6 + beastmaster XP as a companion kill, the wolf itself never gains XP / levels.
Transient guards: `serialize` (never saved), `_kill` (never a corpse: a direct `_kill` vanishes it; the tamed-death branch and the
pack-return skip it), `getInteractable`, `mount`, `equipSaddle`, `setMode`, `rename`, `release`, `performRitual`, summon menu /
`boundElementals` / `cycleMode` / `ritualCandidates` (not in `_tamed`), `_clear` (load: none restored).

**Chest guards** `spawnGuards(x, z, { kind: 'wolves' | 'bear', n = 2, level }) -> Creature[]`: n wolves or n bears (n 1..6),
level as given (else the usual random wild level), on land 5–9 m around (x, z) (not water, slope ≤ 0.9, not the safe zone,
not inside a rock), facing outwards, `state 'idle'`, `guard = true`, one own pack with `guard = true` whose home is the chest.
Guard packs behave like an alpha's ground: no drift, no recruits, not counted as population, never lead the night hunt. Not
saved (a knocked-out guard is saved as an ordinary sleeping animal; tamed → `guard = false`). Extension: a living, wild, awake
guard more than 300 m from the player fades silently (once per second) — they are no population.

**Alpha rare loot**: `CRT_ALPHA.bear.rare` / `CRT_ALPHA.mammoth.rare` exactly as §22.12, rolled with `Math.random` in the alpha block
of `_kill` (`_addDrop(…, false)`; min/max default 1), in the one aggregated loot notification. Never in `CREATURE_DEFS.drops`.

**Deviations / notes**
- `spawnGuards` kind `'bear'` spawns n bears (contract literal; the world passes 2–3). One bear would be the gentler reading.
- `heal()` refuses wild animals (contract: "alive, tamed or transient").
- Spirit wolves get `spiritPower` only (= `SPELLS.wolves.power × wolfPower × elemHp` from 65-magic, §22.8); `elemDmgMult` is not
  applied on top (the contract formula has no elemDmg) — if Seelenstärke should also raise their damage, 65-magic can fold it
  into `power` for damage or we add it here.
- Test (private scratch scenario, 39/39): chill / tint / clear, heal, Seelenstärke ×1.3 + ratio + load, wolves (count, stats,
  not tamed / not saved, no menu, vanish on lethal hit and after life, kill loot + XP, teleport, slots, playerDied), guards
  (count, level, ring, pack, not saved), alpha rare loot with pinned rolls, normal bear no tome, light count, no console noise.
  Regressions on the private build: smoke, g2, g5, g6 (one run: the timing-sensitive ember-trail burn check failed, passed on
  rerun — 60-combat / test timing, not touched here), g7, 3, 4a, 4b, 7, v2, v3, r12, r13 (flaky once, passed on rerun), r16.

### v5 fix pass
- Spirit wolves are summoned front-right / front-left of the player first (`_summonSpot(…, front = true)`), so the summon runes play
  in view instead of right in front of the camera; they then run to their heel slots. The vanish fx of a spirit wolf within 3.5 m of
  the camera is skipped (sound still plays).

### v5 final fix
- Seelenstärke on spirit records: `_restoreSpirit` keeps the raw saved hp in `rec._loadHp` (creatures restore before magic, so the maximum is still
  computed with the pre-load talents); `_refreshSoul` now walks `_spirits` too (`_spiritMaxHp(rec)`): on a load the saved hp is clamped to the new
  maximum, otherwise the hp keeps its ratio. Learn / respec while banished updates the record's `maxHp` at once (companion / ritual panels).
  `serialize` writes the raw hp while `_loadHp` is pending and never the field itself; `summonElemental` uses it too; the realm tick resolves a
  leftover `_loadHp` (magic missing). Before: a level-5 wolf elemental with Seelenstärke 5 lost 262 → 202 hp on every session start.
- Supraleiter immunity uses a field `_magSuperT` on wild creatures (written by 65-magic only; not saved).

## v6 – Reittiere & Bestien (CONTRACT §23.14) — AS BUILT

**Species** (`elk, sabretooth, panther, griffin, iceboar, troll`): `CRT_AI`, `CRT_RIDE` (5 rideables; cd/cost only as fallback),
`CRT_NAMES`, `CRT_ALPHA` (eye values from notes/32-beasts.js.md) exactly per §23.14.1. `CRT_BAR_POOL` 14. Pack size
`new Inventory(def.bags || (mammoth ? 24 : 12))`. Wild level from `def.levels` (alpha: + 2, ≤ 40; species without `levels` keep the
old roll). `_findSpawnPoint`: `G.world.regionInfo(x, z, CRT_ri)` must satisfy `def.spawn`; after 10 failed rule checks the biome alone
suffices (the 14 normal tries come on top). Typical wild count 74.
- **AI**: `def.irritable || boar` → the boar's warn/irritation branch *and* the boar charge (`_boarCharge`, voice = species voice ×
  pitch). `def.nocturnal`: `_acquire` range × 1.5 at night (`nightFactor > 0.5`) / × 0.6 by day; by day an idle panther rests again
  (70 %, 6–14 s) instead of wandering. Sabretooth: plain solo chaser (packSize 1). `def.glider` (wild only): in `_actChase`, target
  > 8 m, free line, `glideCd ≤ 0` → `_startFlight` (airV 9.5, glide fall 2.5; forward speed chosen so it lands ≈ 2 m before the target;
  next one in 6–10 s). `def.biped` (troll, wild and tamed): `smash` when the target's body is within `A.r` (4 m) and `smashCd ≤ 0`
  (8 s, first after 2–4 s) → `play('smash')`, blow 0.6 s later (`_smashImpact`: wild → `damagePlayer` (mount via combat) + companions;
  tamed → hostile wild creatures; knock 10; Runen-Titan `stunT = max(stunT, rune.stun)`). Troll footsteps also while walking (+ small
  shake within 16 m); a bear's roar does not scare a troll.
- **Rumour** `_spawnAlpha`: weights `CRT_RUMOR_W` (wolf 70/45/30, bear 30/40/40, mammoth 0/15/30, sabretooth 15 from level 12, troll
  10 from level 18).

**Stances** (`c.stance`, default neutral; tame completion / release → neutral; spirit wolves always aggressive): `setStance(c, s)`,
`commandStance(s) -> n` (tamed non-transient within 40 m + summoned elemental + mount; „Gefährten: Neutral (Beschützen)“, sound
`command`, `'stanceChanged' { stance, n }`; n = 0 → „Keine Gefährten in der Nähe.“), `cycleStance()` on **KeyJ** (gameplay gate, next
to KeyF), `activeCompanion()` (4 Hz cache, no allocation). `cycleMode()` toggles Folgen ⇄ Bleiben. `setMode(c, 'aggressive')` = follow +
stance aggressive. `_companionTarget`: passive → none (and `_thinkTamed` drops a target), neutral → threats to player / mount /
companions (26 m, stay 11 m) + the player's last struck target (24 m, now 12 s), aggressive → + predators + fair neutral fighters
(old rule). Passive never retaliates in `damage`; a passive companion below 30 % hp leaves its stay post and comes to heel. Legacy
`mode === 'aggressive'` reads in `_threat` / `_playerTeleported` replaced by stance / mode follow.

**Auto-mount** `summonElemental(id, opts)`: `opts.mount && canRide() && !boat && !swimming && !dead && !G.building.active` → full scale
at once (`_appearT = 0`, fx + sound still play), yaw = player yaw, `mount(c)`. Result object gets `mounted: true|false` (extension).
**Bound saddles**: `equipSaddle` notify „<Sattel> angelegt – fest an <Name> gebunden.“; `unequipSaddle` → false + info „Der Sattel ist
fest an <Name> gebunden.“; `release`, `_kill`, `performRitual` never return the saddle (ritual keeps `saddled`; the corpse keeps it on).

**XP**: rider share — `_kill` with `src === 'player'` while riding → mount `_gainXP(xp × 0.5)`; escort share — summoned elemental (≤ 30 m
from the player, not the mount, not already an assist on this kill) `xp × 0.25`, **for every player kill** (riding or not — the
contract's „it“ read as the companion kill XP). Ability hits use `source = mount` (full companion XP as killer). Ride speed × (1 +
0.004 (L−1)) in `drive`; `carry()` × (1 + 0.02 (L−1)) for the overload rule.

**Saddlebags / armour**: release → pack (+ armour) into `G.inv` (instance data kept), overflow → `dropBag` at the animal (warn „Inventar
voll – der Rest liegt im Beutebeutel bei <Name>.“). Death of a tamed animal → whole pack **+ its armour** → `dropBag` at the corpse (any
distance) + warn „Die Satteltaschen von <Name> liegen bei seinem Leichnam.“ (without world bags: the old < 45 m rule). `_giveLoot`
copies slots with `GEAR.slotCopy` and adds via `inv.add(id, n, inst)`; leftovers → `dropBag` at the player (warn „Inventar voll – der Rest
liegt im Beutebeutel zu deinen Füßen.“) — for a far companion's silent loot (`tell = false`, `who`) at that companion. `equipArmor(c,
invIdx)` / `unequipArmor(c)` → `{ ok, reason }` as §23.14.6 (extra refusals „Kein Gegenstand.“, „Keine Panzerung angelegt.“); `damage()`
× (1 − ITEMS[armor].armor) after `dmgTakenMult` for tamed animals; `model.setArmor` on equip / spawn / restore.

**Abilities** (`mountAbility` validates kind before paying; `'mountAbility' { creature, kind }`): jump / roar / stomp as before;
`leap` (Fenrir, sabretooth, panther), `charge` (elk, iceboar; harvest → `G.inv` → pack → bag, one aggregated notify + XP at the end),
`glide` (griffin takeoff; `mountAbilityHeld(c, held)` from 40-player), Sturm-Greif lightning on landing after ≥ 1.5 s glide; `smash` AI
only; Waldgeist-Elch aura in the 1 Hz tick (`_natureAura`: player `heal(2)` + companions within 8 m, no floats). Helper
`abilityLabel(c)` (form ability name, else `MOUNT_ABILITIES[sp].name`, '' for none / AI-only) for the UI (extension).

**Nameplates**: `_barScore(c, extra)` classes taming/KO/drugged 6 > hunting player/companion 5 > hurt 4 > alpha 3 > tamed 2 > plain 1
(wild, awake, 4–30 m) minus distance (+3 for the current owner); `_assignBars` every 0.2 s sorts the reused `_barCand` and keeps the
best 14 (stamp marking, no allocation). Plain plates fade 26 → 30 m (`bar.plain`). Wild plates: temperament symbol (canvas paths),
name in the level colour (alpha keeps its gold name + crown); tamed plates show the stance gem. Signature += stance, level colour,
temperament.

**Save**: record += `stance`, `armor`; `_restore` passes them to `spawn` (legacy mode, unknown stance → neutral, armour validated by
type + species); `_restoreSpirit` normalizes `stance` (legacy aggressive mode) and `armor`; spirit packs serialize via `GEAR.slotCopy`
(old `[id, n]` entries pass through).

**Deviations / notes**
- Tamed death also bags the **mount armour** (not only the pack) and release returns it — an expensive item should never vanish.
- Escort share on every player kill (see XP).
- `_boarCharge` also for `def.irritable` (the iceboar is a boar; §23.7 calls it „warn → charge“).
- `c.natureT` is unused (the aura runs in the system's 1 Hz tick).
- Balance observation (numbers kept as contracted): a griffin glide from flat ground lasts ≈ 0.75 s (takeoff airV 9.5 → apex 1.9 m,
  then 2.5 m/s) — total air time ≈ 1.1 s vs ≈ 0.8 s for a plain jump. The Sturm-Greif lightning needs ≥ 1.5 s of *gliding*, so it
  only fires after gliding down from a height (hill, cliff); a g14 check should start the glide from a slope / raised spot.
- Old tests that encode v5 rules (not owned here): g6.js:620/623 expect the ritual to take the saddle off and return it (v6: it stays
  bound) — 99-loop should update them; s4b „bear swipe“ / „mammoth tusk sweep“ click with the bow in hand, which v6 turns into a shot
  from the saddle (40-player rule), not a creature regression.

**Verification** (private build): scratch scenarios 40/40 + 12/12 — population of all 6 species (74 wild), spawn rules, levels; tame +
saddle + ride + Space ability of the 5 rideables (`'mountAbility'` ×5), griffin glide fall ≥ −2.5 m/s, troll `canRide() === false`;
bound saddle refusal; commandStance / KeyJ texts; horse_armor −25 %; save → load (stance, armour), legacy `mode 'aggressive'`; tamed
death → bag + text; plate at 20 m / none at 34 m, ≤ 14 plates with 20 deer; summon with `{ mount: true }` → mounted, full scale;
Waldgeist-Elch heals; sabretooth leap bites a boar at the landing point; rider XP share; iceboar charge slows; elk charge harvests
wood; passive / neutral / aggressive wolf; wild troll smash hurts the player; wild griffin glide-leap; release with pack; alpha gem +
legendary (pinned random). Regressions: smoke, g2, g4, g8, 4a, r12, r13 pass; g5, g7, g9 fail only on a 90-ui frame error
(`_updHud` classList, UI work in progress); g6 / 4b as described above; r16 the known flaky torch case.

**Cross-module needs** (as of this pass): 90-ui — N key / HUD panel / tame view call `activeCompanion`, `commandStance`, `setStance`,
`equipArmor`, `unequipArmor`, `summonElemental(id, { mount: true })`, `abilityLabel`; at the time of writing the private build's UI
init aborts with „ui.html is missing the element for "mount"“ (90-ui still caches `#hud-mount`, §23.17 removes it), so the full
in-game scenario could only run after that is fixed.

## v6 fix pass
- `_advance`: while `gliding || flight` the absolute altitude is kept (`air += g0 − h`, |Δ| < 4 m per step), so a glide down a slope
  lasts longer and the Sturm-Greif's ≥ 1.5 s thunder landing is reachable (g14 „glide down the slope“ passes).

## v6 final fix
- **XP shares**: one share per companion and kill — the rider share (50 %) and the escort share (25 %) are skipped for a companion
  that gets the kill-assist share (60 %, `_isAssist`: bit it within `CRT_ASSIST_TIME`). Before, bite + rider kill paid 110 %.
- **Airborne movement** (`_advance`): while gliding (`air > 0` and `gliding`/`flight`; plain jumps and leaps keep the ground rules) the blocking test uses the body height (`p.y`) and no deep-water rule — a
  griffin glides off a sea cliff instead of hanging at the shoreline; only terrain rising steeply above the body blocks, and a fully
  blocked glide ends. Landing in deep water → the usual forced dismount / swimming.
- **Wild glide-leap**: `_flightStep` sets the forward speed every step to (distance to 2 m before the target's body edge) / remaining
  air time (`CRT_airTime`: altitude above the touch-down ground, airV, gravity 24, fall cap), max `runSpeed × 1.4` → lands ≈ 2 m
  before the target (was 1–2.8 m over / short by terrain).
- **Nameplates**: canvas 512 × 128 (sprite aspect 4 : 1), name font 30 px (min 13), outline `max(2.5, size × 0.2)`; constant
  apparent size from ≈ 4.4 m to `CRT_BAR_KMAX × 11` ≈ 24 m (was 11 m); bipeds' plates at `hgt × 1.3 + 0.35` (the troll's raised club).
  `bar.fs / tx0 / tx1` are read-only metrics for tests.
- `_mergeSpiritPack` keeps instance data of object entries (`CRT_slot` / `CRT_invAdd`). `CRT_SPAWN_RULE_TRIES` 40 (was 10).
