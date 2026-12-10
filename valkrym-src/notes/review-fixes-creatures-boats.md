# Review fixes — 50-creatures.js / 55-boats.js

Scenarios (before / after): `/tmp/claude-0/s/548365307053/scratchpad/fix-creatures-boats/` (`v1.js … v6.js`, `d1.js`,
`run.sh`; copy of the integration scenarios in `integ/`). No finding concerned `55-boats.js`; it is unchanged.

## Fixed (all in `50-creatures.js` unless noted)

- **Mounts could be ridden down the seabed without limit.** `CRT_blocked()` had a 1 cm tolerance, so every small step
  on a shelving seabed passed. Now: ground deeper than the wade limit is only enterable if it is *shallower* than
  where the animal stands (it can always walk out, never further in). `Creature.drive()` no longer keeps a 1.2 m/s
  floor speed when it is stopped dead (the floor only remains while it slides along the edge). Safety net: a ridden
  animal that still ends up > 0.7 m beyond its wade depth unseats the rider (he swims, German notice), and an
  unridden companion that stands out of its depth wades back to the shallows.
  Measured (W + Shift into the sea, 30 s): horse −0.9 m, bear −1.0 m, mammoth −2.3 m, speed 0 (before: −5.7 / −6.6 /
  −8.0 m and still going). Wild wolf following a wading player stops at −0.3 m.
- **Animals hit through walls / palisades / closed doors (and the player through them).** New public query
  `G.creatures.structureBetween(a, b)` (`a`, `b`: `'player'` | Creature; chest-to-chest `G.building.raycast`, low
  furniture ignored). Used in `_strike()` (no damage through timber, also for companions and the boar charge), at
  think rate for the chase logic, and — two one-line cross-file edits in `60-combat.js` — in
  `CombatSystem.nearestTarget()` (player melee) and `mountAttack()`.
  Behaviour when the way is blocked: the animal looks for a gap (`_gaps()`: 64 rays from the target's chest; a ray
  that runs free for 12 m marks an open door / missing wall / end of a palisade; `_findGap()` picks the nearest spot
  on such a ray it can see) and runs there; otherwise it slides along the obstacle (`pressT` detects pushing against
  timber) and gives up after ~8 s (`_breakOff`, calm 10–16 s; companions ignore that target for 12 s).
  Measured: closed 4×4 palisade pen, player 1.1 m from the wall, 30 s each: wolf / bear / boar / mammoth 0 hits
  (before: bear 330 dmg, mammoth 495 dmg). Closed 2×2 hut, player 0.6 m from the wall: 0 bites, sword through the
  wall 0 dmg (control without wall: 32). Straight 3-section palisade: the wolf walks round the end in 3.8 s and then
  bites. Open hut door: the wolf comes in through the door.
  Big bodies also keep more distance to structures: new `Creature.bldR` (bear 0.84 m, mammoth 1.68 m) is used for
  `G.building.collide()`; `collR` (trees / rocks) is unchanged so forests stay passable.
- **Animals shot from beyond their give-up radius never reacted.** While `combatT > 0` (hit within the last 6 s) the
  give-up distance is 75 m (bow range 60 m). Pack / herd mates within 45 m are roused together with the one that was
  hit (wolves, mammoths; they get `combatT` too). The chase clock is no longer reset by every hit on an animal that is
  already chasing the same target, so an unreachable archer cannot pin it: after 16 s without landing a blow a
  wounded animal now *flees* for 8–10 s (`_breakOff(c, t, true)`) instead of idling on the spot.
  Measured: mammoth at 50 m and bear at 46 m / 56 m charge after the first arrow (before: idle in 288/288 frames).
- **Companions ignored attackers with > 12 % torpor; torpor never decayed on a conscious animal.** New
  `Creature.torporHitT` (seconds since the player last drugged it). Companions only hold back while `torporHitT < 6`;
  a conscious animal loses torpor (2 × `torporDecay`) once 5 s have passed without a tranq hit.
  Measured: tamed bear engages a wolf with 30 torpor after 6.1 s (before: never, 210 dmg to the player); it still does
  not interfere while the player keeps hitting with the tranq club.
- **First follower stood on the camera boom.** Follow slots are now at heel (±57° behind-left / behind-right, then
  level with the player), never straight behind; the slot and the resting animal additionally keep clear of the
  actual camera position (r + 1.6 m / r + 0.8 m). Camera inside the body: 35 % of the frames → 0 %; distance camera –
  horse 0.6 m → 3.3 m.
- **Night was not dangerous, fire / torch protected against nothing.** `_nightHunt()` (1 Hz): once it is dark
  (`nightFactor > 0.5`, after 15–40 s) the nearest wolf pack (up to ~420 m) shifts its ground to 20 m from the player
  and trots there; the normal hunt (howl, chase) takes over. At dawn, or when the player died, the pack returns home.
  Firelight matters: wolves that have not just been hurt do not attack a target that stands in the warmth of a lit
  fire (`G.building.isWarmAt`) or a player with a burning torch in his fist — they pace around at ~12 m and break
  off after a while. Hitting one of them rouses the pack regardless. Notices: "Wölfe streifen durch die Nacht –
  entzünde eine Fackel oder bleib am Feuer!" (pack within 75 m, player in the dark) and "Die Wölfe scheuen das Feuer –
  bleib im Licht." Measured: pack arrives ~60 s into the night, torch in hand 0 bites / min. distance 11.4 m, torch
  away → first bite after 2 s, at a lit campfire 0 bites, at dawn the pack leaves.
- **Wolf pack of three killed in ~8 s.** The pack takes turns: at most two wolves are at the prey, the third waits
  further out (`holdBack`), bites of one pack are at least 1.25 s apart, and when a pack mate is knocked out the
  others shrink back for ~3 s. Tranq-club bot vs. pack of three: all three knocked out in 21 s with 2 hp left
  (before: dead after 8 s, 0 knocked out); a single wolf is unchanged.
- **Ridden bear played hoof clatter.** Mounts without a hoof sound use the dull `step` thud (pitch 0.6) for steps and
  landings.
- **Sprint + E opened the companion menu.** Shift+E only means "menu" while standing (no movement key held, speed
  < 1.2 m/s); running up to the mount with Shift held and pressing E mounts.
- **Bestienmeister gave no mount stamina.** Gallop drain and the ability cost are divided by the skill bonus
  (level 15: 6 s gallop 48.9 → 26.6 stamina). `SKILLS.beastmaster.desc` (cross-file, `00-core.js`) mentions it.
- **Wild animals waded through foundations.** Every animal (wild, sleeping) now stands on decks
  (`getFloorHeight`); a wolf attacking a player on a deck comes up onto the planks.

## Behaviour changes other modules should know

- `G.creatures.structureBetween(a, b)` is public API.
- Mount ability costs (18 / 35 / 60) and gallop drain scale with `1 / skillBonus('beastmaster')`.
- Wild animals that give up on an unreachable attacker while wounded switch to `'flee'`.
- Pack objects gained `stalk, sx, sz, told, biteAt`; creatures gained `torporHitT, sightBlk, sightT, hasGap, gapX,
  gapZ, lx, lz, pressT, pressN, shy, holdBack, lost, lostT, bldR` (none of them is saved).

## Not changed

- The palisade / wall cannot be damaged by animals (no structure damage system exists); blocked animals go round or
  give up instead.
- `packSize` of wolves stays 3 (table in `00-core.js`); the pack rules above do the balancing.
