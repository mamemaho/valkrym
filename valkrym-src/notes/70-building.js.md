# 70-building.js — notes (deviations / extensions of CONTRACT §13)

## Behaviour other modules should know
- `getFloorHeight(x, z, y)` — returns the deck top when it is at most 0.6 m above `y` (or anywhere below `y`).
  Decks 0.6–1.3 m above `y` return `y + 0.38` ("generous step": a walker that keeps calling it is lifted onto the
  deck in 2–3 frames without exceeding the player's step limit). Higher decks return `-Infinity`. `y` omitted → the
  highest deck under (x, z).
- `collide(pos, radius)` uses `pos.y` (feet): pieces that are completely above the head (1.85 m) or below the feet are
  ignored. Probes with `radius < 0.2` (arrows) are treated as points. Foundation flanks only push when the deck is
  more than 1.3 m above the feet (otherwise it is climbed via `getFloorHeight`); bodies whose head is below the slab
  may walk under a raised deck. Callers that do not use `getFloorHeight` (wild creatures) therefore walk "through"
  decks lower than 1.3 m, but are stopped by walls / palisades / stations / closed doors. Open doors are passable.
- `stationsNear()` returns ONE reused `Set`, `getInteractable()` ONE reused object (`{dist, label, action, piece}`),
  `beds()` a cached array — read them immediately, do not keep or mutate them.
- `isWarmAt`: lit campfire 8 m, furnace 6 m, torch stand 3.5 m (horizontal, ±5 m vertical). The furnace counts as a
  permanently lit fire (also for `nearestFireDistance` and the light pool). Torch stands toggle with E.
- Bed: E sets `G.player.spawn = {x, z}` to the player's standing position (clamped to ≤ 2.2 m from the bed, so the
  player's "bed within 3 m" respawn check holds) and calls `G.world.skipToMorning()` only at night.
- Chest lid animation closes when `G.state.menuOpen` becomes false after `G.ui.openChest(piece)`.
- Events: `'buildModeChanged'` (payload: `active`) on enter/exit AND when the selected piece changes;
  `'structuresChanged'` (payload: the system) after place / demolish / deserialize.

## Build-mode rules
- Extra public fields: `aimed` (piece under the crosshair = demolish target, outlined), `rotStep` (0..15),
  `roofDir` (0..3), `wallFlip`. `enter()` returns bool; `cycle()` returns the selected id.
- R: roofs turn their slope by 90° (relative to the foundation frame), walls flip their front, everything else
  (first foundation, free pieces, karve) rotates by 22.5°. On `enter()` the rotation is initialised to face the player.
- Only RMB (`Mouse2`) places; input is ignored while `!G.input.gameplay()`. Build mode exits automatically when the
  player is dead, mounted or in a boat.
- Foundations: the first one is free (22.5° steps, must not stand in water, height spread ≤ 1.7 m over a 5×5 sample
  grid, sits `BLD_FOUND_LIFT` = 0.5 m above the highest sample – below `BLD_STEP`, so it is entered without the assist).
  Further ones snap to free edges within 2.5 m of the aim point, exactly 4 m apart, same height and rotation; posts
  reach down up to 3 m ("Zu hoch über dem Boden"); the terrain (5×5 samples) has to stay `BLD_GROUND_GAP` below the
  planks, otherwise "Gelände im Weg – baue vom höchsten Punkt hangabwärts" (a deck never sinks into a slope).
  Snapped foundations may stand over water as a pier.
- Aim: `_computeAim()` / `_computeAimed()` start their ray search just beyond the viking (`_rayT0` = projection of
  player + 1.4 m onto the camera ray + 0.3 m, the convention of `CombatSystem._aimPoint`), so pieces between camera and
  player (the wall behind his back) are neither build ground nor the demolish target.
- Piece selection: `ArrowLeft` / `ArrowRight` and `[` / `]` step once per key press; the mouse wheel is rate-limited
  (`BLD_CYCLE_CD` 0.1 s for single notches, `BLD_CYCLE_CD_STREAM` 0.24 s while wheel events arrive every frame, e.g. a
  trackpad swipe).
- Walls snap to foundation edge midpoints (2.5 m), roofs to cells (3 m). A roof needs a wall on its own cell or an
  adjacent roof. Roofs show gable / back infill panels automatically depending on their neighbours.
- Palisades additionally snap end-to-end onto existing palisades (1.7 m); angled joints may touch.
- Free pieces sit on terrain or on a deck; slope limits per piece ("Zu steil"), "Nicht im Wasser", "Platz belegt",
  "Hindernis im Weg" (solid world nodes), "Du stehst im Weg".
- Karve: only on water ≥ 0.5 m deep, land within 15 m, no other boat within ~5.5 m, workbench within 12 m of the
  placement point or of the player → `G.boats.spawn(x, z, yaw)`; the cost is refunded if spawn fails.
- XP per placement: `clamp(round(sum(cost) / 5), 2, 16)`.
- Demolish (KeyX / `demolishAimed()`): 80 % refund since v4 (`BLD_REFUND`, floored per item; was 50 %). Refused with a reason instead of cascading:
  foundation with walls / roof / furniture on it, a wall or roof that still carries a roof, a chest whose contents do
  not fit into the player's inventory (contents are moved first).

## Save format
`{ v: 1, uid, pieces: [{ u, id, x, y, z, r, hp, inv?, open?, dd?, lit? }] }` (coordinates rounded to 0.1 mm;
`dd` = door swing direction). `deserialize` is tolerant (unknown ids / broken entries skipped, also accepts a bare
array and `pos`/`rotY`/`uid` keys), clears its own state first and leaves build mode. Boats are not stored here.

## Rendering
- Each piece = one static group with ≤ 4 merged meshes (one per material); geometries are shared by all instances and
  by the ghosts. Materials are vertex-colour clones of `Mats.get(...)` (originals untouched).
- Exactly 6 PointLights, created in `init()`, assigned every 0.25 s to the nearest lit fires (weaker fires yield to
  campfires), faded in/out, intensity × (0.25 + 0.75 · nightFactor). Flames = shared gradient meshes; smoke / sparks =
  two pooled `Points` objects (340 / 200 particles).

## v2 – Kattegat (CONTRACT §19.10)
- **No building in the village.** `_computePlacement()` asks `G.world.inSafeZone(pl.x, pl.z)` for the final (snapped)
  placement point of every piece, the karve included → reason „Im Dorf darf nicht gebaut werden“ (red ghost, prompt,
  build bar; `tryPlace()` returns false, notifies the reason, consumes nothing). Guarded with
  `typeof G.world.inSafeZone === 'function'` (harness / world without the village: no restriction).
  Deviation in detail: the village reason **outranks** all other reasons („Benötigt ein Fundament“, „Zu steil“,
  „Noch nicht erlernt“, „Material fehlt“ …), so the message is the same everywhere in the village. Only the placement
  point is tested, not the footprint (a piece may reach ≤ 3 m over the border of the safe zone) and not the player's
  own position. Demolishing stays allowed everywhere. `deserialize` does not re-validate: a base that an old save has
  inside the village footprint is kept (the player can tear it down).
- **Village fires.** `G.world.village.fires` (`[{ x, y, z, kind }]`, y = flame base, always lit) are mirrored by
  `_syncStatic()` into reusable records `_static[0.._staticN-1]` that are also entries of `_fires`
  (`{ id: 'village_fire', _static: true, _fl: null, mesh: null, lit: true, pos, _fire, _lx.. }`). They therefore take
  part in `_assignLights` (same scoring: 6 nearest within 180 m, sources with intensity < 40 yield),
  `nearestFireDistance` and `isWarmAt` without special cases. `kind: 'torch_stand'` uses `BLD_FIRE.torch_stand`
  (intensity 27, range 20 m, warm 3.5 m), every other kind `BLD_FIRE.campfire` (intensity 70, range 30 m, warm 8 m).
  The light sits `light.y − flame.y` above the given flame base (campfire +0.74 m, torch +0.24 m).
  They have no mesh, flames, smoke or sparks (`_updateFires` skips records without `_fl`; the world draws its own
  flames), are never in `pieces` (not saved, no collision, no interaction, no station, not on the minimap) and are
  re-pushed by `_clearAll()` (survive `deserialize`).
- Sync: once in `init()` and again with every light-pool pass (0.25 s) via an allocation-free signature
  (count + weighted coordinate sum), so a list that appears, changes or disappears later is followed; rebuilding
  frees the pool lights held by the old records. At most `BLD_STATIC_MAX` = 16 entries are used; entries with
  non-finite x / z or `lit === false` are skipped; a missing y falls back to terrain + 0.5 m.
- Side effects by design (not handled here): village fires crackle through the audio ambience (< 24 m), keep the
  player warm, and count as "firelight" for the wolves (`isWarmAt`). Fires built by the player near the village
  compete with the village fires for the same 6 lights. No new lights, no new top-level names except `BLD_STATIC_MAX`.

## v3 – Cutaway view (Schnittansicht)
Inside an own building its roofs disappear and its walls fold down to knee height, so the third-person camera keeps its
normal distance above the open hut (Sims / Valheim style). Purely visual: `collide()` and the **default** `raycast()`
are unchanged (arrows and the animals' line of sight still meet full-height walls and roofs).
- **Buildings** = connected components of foundations (centres ≈ 4 m apart, decks within 1.5 m) + the walls / window walls /
  door frames on their edges (`|d − 2 m|`, same deck height; an inner wall counts for both cells) + the roofs over their cells
  (roof y = deck + 3), else carried by one of their walls, else attached to a neighbouring roof of the building. Cached in
  `_comps`, rebuilt lazily after `_addPiece` / `_removePiece` / `_clearAll` (place, demolish, load, debug). Palisades and
  furniture are not part of a building. Per piece: `_comp`; per foundation `_roof` (roof over it) and `_nw` (walls on its edges).
- **Inside** (every step, no throttling, no allocation): the feet (rider: the mount's feet; boat / dead / title screen: never)
  stand on a deck of a building between deck top − 0.3 and + 1.5 m, and that cell is enclosed (a roof over it or ≥ 2 walls on
  its edges). Entering switches at once (also straight into a neighbouring building); leaving waits `BLD_CUT_LEAVE` 0.4 s
  (door threshold), but ends at once beyond `BLD_CUT_OUT` 2 m from every deck of the building.
- **Camera hold** (`_cutHold`): when the player leaves a cut building it stays open as long as its full-height walls / roofs
  would stand in the camera arm (`_cutArmBlocked`: `G.player.cameraArm()` = pivot → lens as the terrain alone allows it,
  tested per piece with `_rayPiece`, clearance `BLD_CUT_ARM_PAD` 0.35 m). So walking out with the camera over the hut never
  pops the lens in and nothing rises through the camera; the building closes once the arm is clear (≈ 4–5 m past the door
  at normal zoom). Ended by re-entering, build mode, death, any V press (V while held outside closes it: „volle Ansicht“). `cutawayState().hold` reports it.
- **Look:** wall progress `k` per building eases over `BLD_CUT_T` 0.35 s (smoothstep) down and back up. Walls: group `scale.y`
  1 → 0.15 (= `BLD_CUT_H` 0.45 m over the deck; the wall origin is its base on the deck edge), door leaves are children and follow,
  door / lid animations keep working. Roofs (`c.rv`, 0 hidden … 1 in place) get `visible = false` at once when the fold starts
  (no draw, no sun shadow, never sweep through the room / the viking / the camera) and settle back from `BLD_CUT_ROOF_LIFT`
  0.6 m above their place over `BLD_CUT_ROOF_T` 0.22 s, starting when the walls are within `BLD_CUT_ROOF_K` (k ≤ 0.3) of full
  height – so they always stay above the rising wall tops; full house ≈ 0.47 s after the fold-up starts. Only buildings that
  move are touched. The placement pop and the cut combine in `_xform(p, sx, sy)`. Per piece: walls `_cut` (k), `_cs` (height
  factor); roofs `_cut` (1 = hidden, else 0), `_ry` (settle lift).
- Disabled (folds back up) while build mode is active, while the player is dead (the death screen pauses the world, so the
  fold happens after the respawn – intentionally: the frozen death camera keeps seeing the body instead of a roof) and before
  the start. Other buildings and the village are never touched.
- **`raycast(…, pad, minH, view = false)`**: new optional 10th parameter; the per-piece test is `_rayPiece(p, …, lim, pad, view)`.
  `view = true` (camera only): hidden roofs are ignored (a settling roof already counts at its place); walls / door frames /
  closed leaves of a building whose target is cut count at knee height (all y bounds × `BLD_CUT_S`) with only
  `BLD_CUT_KNEE_PAD` 0.15 m clearance at once – also while they are still folding down, so the lens is never caught by a wall
  on its way down (no slam on walk-in) and a low camera (negative pitch) is not shortened by the knee walls; walls rising
  again count at their current height.
- **`updateCutaway(dt)`** (public): V key, inside detection, animation; runs once per simulation step. `PlayerController.update`
  calls it right before its camera (the lens sees this step's wall heights, no lag); `update()` calls it itself when the player
  did not (title screen, partial builds) and clears the once-per-step flag.
- **V (`KeyV`, owned by BuildingSystem, only when `G.input.gameplay()`):** inside a building → forces the full view for it
  until the player leaves it (V again: cut again); outside → opens the nearest own building with walls / roofs within
  `BLD_CUT_NEAR` 15 m until V again or the player is farther than `BLD_CUT_FAR` 30 m; nothing near → „Kein eigenes Gebäude in
  der Nähe“. In build mode: hint only. Notifications: „Schnittansicht: Dach und Wände ausgeblendet“ / „Schnittansicht aus – volle
  Ansicht“ (kind `info`, sound `ui`). `toggleCutaway()` is the same as pressing V (returns true when a building is cut afterwards).
- **`cutawayAuto`** (public, default true): false switches the automatic mode off (V still works; V closing a building it
  opened does not leave a full-view override behind, so switching the mode back on cuts at once) – for tests that need the
  full-height hut around the player (r11 #1). **`cutawayState()`** → one reused `{ inside, active, hold, k, pieces }`.
- Test: `tests/gameplay/g3.js` (1-cell hut through the real build mode, 2-cell house, door threshold, collision, both raycast
  modes, camera distance incl. pitch −0.3, per-frame camera / roof tracking while walking in and out (camera over the hut and
  towards the camera), V inside / outside / 30 m, automatic mode off, build mode, reload, death).

## v4 – Rune altar piece, demolish highlight, 80 % refund (CONTRACT §21.5 / §21.10)
- **Refund**: `demolishAimed()` hands back `Math.floor(cost × BLD_REFUND + 1e-9)` per item (`BLD_REFUND = 0.8`; the epsilon only
  guards against binary rounding of 0.8). Notify text unchanged („<Name> abgerissen · +16 Holz, …“). Workbench → +16 Holz, +6 Stein,
  +4 Pflanzenfaser; palisade → +9 Holz (tests/s5.js:201 still expects the old 50 % = +6 → must be updated by its owner).
- **Highlight**: `_hl` outline (`bld:aimed`) is now 0xff4a3a, opacity 0.75; new translucent box `_hlFill` (`name 'bld:aimedFill'`,
  `MeshBasicMaterial` 0xff3a2a, transparent, depthWrite false, fog false, renderOrder 11, no shadows) shares the unit box geometry and
  the exact transform of the outline; opacity pulses `0.31 ± 0.07` (0.24–0.38; raised from 0.12–0.22 in the fix round – the fill was barely visible on dark wood in daylight). When the aimed piece cannot be torn down
  (`_demolishBlock(p) !== ''`) both outline and fill turn amber 0xffb040. Public field **`aimedBlock`** = that reason
  („Zuerst die Wände entfernen“, „Zuerst das Dach entfernen“, „Zuerst die Einrichtung entfernen“, „Trägt noch ein Dach“) or '' –
  cached per aimed piece, recomputed when the target changes or any piece is added / removed (`_aimedDirty`). Not covered: a chest
  whose contents do not fit into the bag (only detected when X is pressed). Outline + fill are hidden and `aimedBlock = ''`
  outside build mode, while gameplay input is blocked (menu), with no target, on `exit()` and in `_clearAll()`.
- **Piece `rune_altar`**: `BLD_DEFS.rune_altar = { kind: 'free', hx: 1.3, hz: 1.3, y0: -0.4, y1: 2.4, br: 1.85, circle: 1.15,
  maxSlope: 0.45, solid: true, interact: 'altar', ir: 1.2 }` – placed like every free piece (terrain or deck, 22.5° steps, „Zu steil“,
  „Platz belegt“, village ban „Im Dorf darf nicht gebaut werden“), collides as a 1.15 m circle, raycasts as its box.
  `BLD_LABELS.altar = '[E] Runen-Opferaltar – Seelen-Ritual'`; E → `G.ui.openRitual({ x, y, z, kind: 'piece', piece: p })`
  (guarded: without `openRitual` a warn-notify „Das Seelen-Ritual ist hier noch nicht möglich.“).
- **Look**: `_buildMesh` adds `Models.createRuneAltar({ variant: 'piece' }).group` into the piece group and keeps the returned object as
  `p._altar`. If the factory is missing, throws or returns no `group`, a procedural stand-in (`BLD_fallbackAltar`: two octagonal granite
  steps, rune monolith, offering slab with ember bowl + flame meshes, four rune posts; per-instance `MeshBasicMaterial` glow, same
  `update(dt, t, { flare, near })` interface, `_bld: true`) is used, so an altar is never invisible. Only the stand-in's own glow
  materials are disposed on removal (`BLD_freeAltar`); Models' cached geometry / materials are never touched.
- **Ghost**: built lazily on first selection (`_makeAltarGhost`, not in `init`): one more altar instance; every mesh gets the shared ghost
  material (no shadows, renderOrder 12), sprites / points / lines are hidden.
- **Animation**: `_updateAltars(dt)` (end of `update`) calls `p._altar.update(dt, this._time, o)` for every altar within
  `BLD_ALTAR_RANGE` 60 m of the player (camera before the start), with one reused `o = { flare, near }`: `near` = player within 12 m,
  `flare` = `p._flare`, set to 1 by `'ritualDone'` (`{ x, z }`, falls back to `creature.pos`) within 3 m of the altar and decaying
  linearly to 0 over 3 s. An `update` that throws is switched off for that piece (`p._altarOff`), never re-thrown.
- Bookkeeping: `this._altars` (placed altars) is maintained by `_addPiece` / `_removePiece` / `_clearAll`; altars are saved like every
  piece (`{ u, id: 'rune_altar', x, y, z, r, hp }`), no extra fields. No new lights. New top-level names: `BLD_REFUND`,
  `BLD_ALTAR_RANGE`, `BLD_ALTAR_NEAR`, `BLD_ALTAR_FLARE_R`, `BLD_ALTAR_FLARE_T`, `BLD_HL_RED`, `BLD_HL_FILL`, `BLD_HL_BLOCK`,
  `BLD_geoAltar`, `BLD_geoAltarGlow`, `BLD_fallbackAltar`, `BLD_altarModel`, `BLD_freeAltar`.
- The v3 cutaway is untouched (the altar is a free piece, never part of a building).
- Scratch test (not in the repo): altar unlock / place via build mode / ghost material / E → `openRitual` payload / collision / flare
  set + decay / save-load / refund 48 Stein · 6 Eisenbarren · 9 Feuerstein / village ban; workbench highlight red + pulse, refund
  16/6/4; blocked foundation amber + `aimedBlock`; light count unchanged — 30/30 pass. g3 (cutaway) 54/54, r15 15/15.

v4 final fix round: demolishing a chest that still holds items first checks that its contents AND the 80 % refund fit into the bag
together (`_chestFits`: tops up existing stacks, then counts empty slots; currency → wallet; one reused `Map`, only on X). If not, nothing
moves and X refuses with „Inventar voll – Inhalt und Material der Truhe passen nicht ins Gepäck“ (before, the contents filled the last
slots and the refund was lost). The highlight stays red for such a chest (aimedBlock comes from `_demolishBlock` only, §21.15).

### v6 (CONTRACT §23.16)
- **Demolish overflow.** The part of the 80 % refund that does not fit in `G.inv` goes to `G.world.dropBag(piece x, y, z, rest)`, followed by a warn notify „Ein Teil der Rückerstattung liegt im Beutebeutel.“ (`BLD_REFUND_BAG_TXT`).
  The bag is dropped *after* `_removePiece`, so a demolished deck no longer counts as the floor under it.
  If the world has no `dropBag`, or it returns null, the old warning „Inventar voll – ein Teil des Materials ging verloren“ is shown instead.
  The `_chestFits` refusal before demolishing a full chest is unchanged (g7:221 green). Its top-up room now counts only plain stacks, matching core's `add`.
- **Legacy village refund** (`_refundPiece` / `_payRefund`, at load):
  - `acc` is now `{ items: { id: count }, slots: [instance slots], n, x, y, z }`.
  - Saved chest slots are read by `BLD_savedSlot`, which accepts `{ id, count, up?, gem? }` and `[id, count]`; before this, the `[id, count]` form was dropped.
  - Slots with up/gem stay separate objects (`GEAR.slotCopy`) and are paid out with `addSlot` (`BLD_addSlot`, guarded fallback `inv.add(id, n, s)`).
  - The rest goes to the player's bag first, then to up to 6 storage chests at the land gate.
  - Whatever still does not fit goes to a loot bag plus the notify. The general notify then says „Nicht alles fand Platz.“ only if even the bag failed.
- **Deviation:** for the legacy refund there is no single "piece position". The bag goes 1.4 m beside the last storage chest at the land gate (outside the village) when chests were created. Otherwise it goes where the first refunded piece stood.
- New private top-level helpers: `BLD_REFUND_BAG_TXT, BLD_hasInst, BLD_slotCopy, BLD_savedSlot, BLD_addSlot, BLD_dropRefund`.
- Verified with a scratch scenario on a private build:
  - Demolishing a workbench with a full bag puts 16 wood, 6 stone and 4 fiber in a bag at the piece position, with the notify.
  - A v1-style chest in Kattegat holding `steel_helm` +3, `iron_sword` + ruby, `['stone', 50]` and flint, with the inventory full and no gate, gives a bag that holds both gear pieces with their instance data intact.
  - g7 passes 89/90. The one failure is the 50-creatures `CRT_MODE_COLOR` loop error.
