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
