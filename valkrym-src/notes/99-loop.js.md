# 99-loop.js — notes (extensions, assumptions, deviations, integration log)

Contract §17 / §3 is implemented (`class SaveSystem`, `class GameLoop`, `G.debug`, bootstrap). Top-level names:
`SaveSystem`, `GameLoop` + `LOOP_*` only. No lights, no scene objects besides the scene / camera themselves.

## Cross-module edits made as integrator

**None.** The 13 other fragments built, booted and ran together without a single change (no duplicate top-level
identifiers, no console errors / warnings / page errors, no three.js deprecation warnings).

## Deviations from the letter of the contract

- **`G.loop.init()` is `async`** (returns `Promise<boolean>`; the bootstrap uses top-level `await`). It yields one paint
  between the system inits so the start screen can show a status line per step ("Die Nornen heben die Insel aus dem
  Nebel …"), and it awaits up to three presented warm-up frames (shader compile + texture upload) **before**
  `G.state.ready = true; G.ui.setReady()`. "Ready" therefore means: the first visible frame is already on screen.
  The init order is exactly §3 (`world, craft, player, creatures, boats, combat, building, minimap, ui, audio`).
- **Sub-steps:** every `update(dt)` still gets `dt ≤ 0.05`, but a frame longer than 0.05 s is split into up to 4 such
  steps (same §3 order each), so the game runs in real time down to ~5 fps instead of in slow motion. Input edges and
  mouse deltas are cleared after the first sub-step (a key press is seen exactly once). While paused there is one UI
  update per frame, as before.
- **`step(dt, endFrame = true)`:** a standalone `step()` is a whole frame without rendering, i.e. it also calls
  `G.input.endFrame()` (so `G.input.press('KeyE'); G.debug.advance(1)` triggers E once, not 30 times). `frame()` calls
  `step(dt, false)` and ends the input frame after rendering.
- **`save()` returns `false` before the saga has started** (`!G.state.started`): a fresh title-screen state must never
  overwrite an existing save. As requested by 90-ui, nothing is saved / asked on `beforeunload` when `started` is false
  ("Neue Saga" path).
- Autosave is silent ("Spiel gespeichert" every minute would be noise); the first autosave of a session announces once
  "Dein Fortschritt wird automatisch gespeichert". Manual `save()` notifies "Spiel gespeichert", `load()` "Spielstand geladen".

## Things other modules should know

- **Frame:** `player → craft → creatures → boats → combat → building → world → audio → ui → minimap → render →
  input.endFrame()` (`craft` since v2, see below; a system without `update()` is left out). Each `update()` runs in its own try/catch: a throwing system is logged
  once (`console.error`), counted in `G.loop.errors` (`[{system, message, count}]`) and the loop keeps running.
- **Save file** (`localStorage[SAVE_KEY]`): `{ v:1, t, play, player, inv, craft, world, creatures, building, boats, audio }`
  (`play` = seconds played). **Restore order:** `audio, world, craft, inv, building, boats, player, creatures`, then
  `'loaded'` (payload: the save object). Rationale: floors and hulls exist before the player is placed (boats asked for
  "boats before player"), and the wild animals repopulate around the player's *restored* position. A `deserialize`
  that throws is logged and skipped; the rest still loads ("Spielstand geladen (teilweise beschädigt)").
- `load()` during a running game additionally calls `G.input.reset()` (no stuck keys from before the load).
- Sound settings (`audio` section) are applied at boot (`G.save.applySettings()`), so the title screen already
  respects mute / volume of the stored saga.
- `start({load:true})` without a usable save starts a new saga and says so ("Kein Spielstand gefunden …").
- If the browser storage refuses the write (quota / private mode), `save()` returns `false`, warns once, and keeps the
  JSON in memory so "Laden" still works until the page is closed (`G.save.persistent === false`).
- Besides `beforeunload` (save + confirmation while started) the game is saved on `pagehide` and when the tab is
  hidden (if the last save is older than 15 s). No dt accumulates while the tab is hidden.
- Renderer: `antialias`, `powerPreference: 'high-performance'`, `PCFSoftShadowMap`, `ACESFilmicToneMapping` with
  exposure **0.96** (`G.loop.exposure`), `SRGBColorSpace`, pixel ratio `min(devicePixelRatio, 1.75)`. The camera is a
  child of the scene. `webglcontextlost` pauses the loop until the context is restored.

## Extensions

- `GameLoop`: `run()` / `stop()` (rAF loop), `stepCount`, `time` (simulated seconds), `initMs`, `warmMs`, `errors`,
  `initError`, `pixelRatio`, `showStats(on)` (tiny fps / draw-call overlay, also `G.debug.showStats()`).
- **Adaptive resolution** (HiDPI only): if the smoothed fps stays below 27 the pixel ratio drops in steps of 0.25, never
  below 1 device pixel per CSS pixel; it creeps back up after increasingly long calm stretches. No effect at
  `devicePixelRatio ≤ 1`.
- **Title-screen guard for very slow renderers** (> 200 ms per frame, i.e. software rendering): the backdrop is drawn on
  every third tick only, so buttons and CSS animations stay responsive. Gameplay always draws every frame.
- **First-steps hints** are a timeline in seconds of *running* game time (stops while paused), each with an optional
  `skip()` condition (e.g. the axe hint is dropped once the player owns axe and pick). New saga: 8 short German hints
  over the first minute; continued saga: "Willkommen zurück, Wikinger · Tag N · hh:mm" + one key reminder. A horn sounds
  at the start.
- `SaveSystem`: `init()` (page listeners; called by the loop), `info()` → `{t, play, level, day} | null`,
  `applySettings()`, `tick(dt)` / `autosave()`, `playTime`, `lastSaveAt`, `persistent`, `loading`, `interval` (60),
  `save({silent})`, `load({silent})`.
- `G.debug` (contract set: `give, tp, setTime, unlockAll, levelUp, spawn, advance, heal`) plus `tame(species, dx, dz)`
  (tamed + saddled level-5 companion), `state()` (JSON snapshot), `showStats(on)`. Return values: `give` → number
  added, `tp` → `{x,y,z}`, `setTime` → wrapped time, `levelUp` → new level, `spawn` → Creature, `advance` → number of
  steps, `heal` → hp (revives a dead player via `respawn()` first, also heals the mount). `advance()` does not drive
  the autosave clock (that one runs on real frame time).

## Integration test log (headless Chromium / SwiftShader; scripts in the scratchpad `loop/` folder)

All of the following ran with 0 console errors / warnings / page errors:
- boot → start screen over the live scene → start click → gameplay (smoke, repeatedly);
- `G.debug.advance(30)`: player alive, on land, at terrain height; `G.save.save()` + `G.save.load()` round trip;
- crafting, chopping, mining, bush / pickup / spring / runestone interaction via `[E]`, eating / drinking;
- building: campfire, foundations, walls, door, window, roof, palisade, workbench, furnace, chest, bed, torch stand,
  demolish, karve (→ boat), station menus, cooking, smelting, bed spawn + sleeping;
- creatures: wolf attack on the player, tranq knock-out, taming to 100 %, companions (modes, saddle, rename, release),
  riding horse / bear / mammoth incl. ability + mount attack; boats: board, row, leave;
- death → respawn; all menu tabs, chest / station / tame menus, pause; real keyboard input through the page
  (W, Tab, B, digits, Esc) with pointer lock;
- save via pause-menu button → page reload (beforeunload) → "Saga fortsetzen" restores buildings, chest contents,
  equipment, level / attributes, time, companions and puts the player back on his bear; "Neue Saga" clears the save;
- 12 simulated minutes (day / night) and 6 seeded "monkey" runs (1 500–3 500 random inputs, teleports, spawns, UI,
  save / load each): no exception, no NaN position, `G.loop.errors` empty;
- light count stays at 10 (1 hemisphere + 2 directional + 6 building + 1 torch) before and after gameplay.

## Observations for other owners (nothing blocking; not changed)

- **Karve placement at the start beach is tight:** the south beach is so shallow that water ≥ 0.5 m deep lies > 12 m from
  where a workbench can stand unless the workbench is put right at the waterline; then the karve can be placed from the
  pier (verified). A larger workbench radius for `category: 'ship'` (70-building) would make this friendlier.
- The third-person camera does not collide with tree crowns / large animals (known limit, see 40-player notes): in dense
  forest or with a mammoth right behind the player the view can be blocked.
- Headless software rendering manages only ~2 fps for the full scene (≈ 0.7 M triangles, 200–330 draw calls); the
  JS side of a whole simulation step is ≈ 0.12–0.2 ms, so this is pure rasterisation cost and says little about a real GPU.

## v2 – Kattegat (contract §19.10)

Delivered in `99-loop.js` (new private top-level names are all `LOOP_*`; no lights, no scene objects, nothing in the
hot path — `step()` / `frame()` are unchanged):

- **Frame / step order:** `LOOP_FRAME_ORDER = player, craft, creatures, boats, combat, building, world, audio, ui,
  minimap`. `craft.update(dt)` therefore runs on the title screen and in the warm-up step too (like every system; it
  must gate on `G.state.started` itself — 80-crafting does) and not while paused (buff timers freeze in the pause menu
  and on the death screen, they keep running in modal menus). If `G.craft` has no `update()` the entry is skipped at
  init (verified with a build whose `update` was renamed: order without `craft`, no error).
- **`G.debug.village(spot = 'square', index = 0)`** → `{x, y, z}` or `null` (no `G.world.village`, unknown spot,
  missing data). Teleports with `G.debug.tp` (so it dismounts / leaves a boat and grounds through
  `PlayerController.teleport` → `G.world.getHeight`), then sets `player.yaw = player.camYaw` towards the target.
  - `'square'`: 6 m in front of the quest stone on the line to `gates[0]` when the stone is within 5 m of the centre,
    else the centre itself; faces the stone.
  - `'stone'`: 2.6 m from `questStone` on the line to `gates[0]` (south if there is no gate), facing it.
  - `'gate'`: 3.5 m outside `gates[index]` (index clamped; 0 = land side), looking through it at the centre.
  - `'pier'`: the middle of the `pier` rectangle (an array of rectangles is accepted, the first one is used), facing
    the pier head (= the end farther from the village centre). If `getHeight` there is more than 0.4 m below
    `pier.deck`, the first of the fractions 0.62 / 0.38 / 0.75 / 0.25 / 0.88 along the deck that carries is taken.
  - an NPC id (`'smith' | 'stable' | 'inn' | 'captain'`, or any other id in `village.npcs`): 1.8 m in front of him
    (`x + sin(yaw)·1.8, z + cos(yaw)·1.8`), facing him. The spot must be on the floor he stands on
    (`|getHeight − npc.y| ≤ 0.7`); otherwise the directions ±45°, ±90°, ±135°, 180° around him are tried in that order.
    That is what keeps `'captain'` on the pier deck whichever way he looks (tested with a synthetic 5 × 46 m deck over
    5 m deep water: captain facing off the pier head and captain at the deck edge facing the water → both land on the
    deck, `onGround`, not swimming, 1.8 m from him).
- **`G.debug.silver(n = 100)`** → new purse total, or `null` without a wallet (`typeof G.craft.silver !== 'number'`).
  Adds `n` through `G.craft.addSilver(n, { silent: true })`; a negative `n` takes money out through `spendSilver`,
  never below 0. (`G.debug.give('hacksilver' | 'gold_coin', n)` also works: the core redirect pays it into the purse
  and `give` reports `n`.)
- **`G.debug.quest(slot = 0)`** → `{ slot, uid, cat, target, have, need, ready }` or `null`. `slot` is 0 / 1 / 2, a
  category name (`'hunt' | 'gather' | 'tame'`) or a quest uid. Uses `G.craft.completeQuest(slot)` when the craft
  module offers it (it does; that also fires the "Auftrag erfüllt" line), otherwise the contract fields: gather →
  the missing goods via `G.inv.add`, hunt / tame → `have = need` + `'questsChanged'`. It does not hand the quest in.
- **Extras (not in the contract):** `G.debug.buff(id = 'berserker', seconds = 60)` → seconds left (`applyBuff`),
  `G.debug.alpha(species = 'wolf', dx = 8, dz = 0)` → `G.creatures.spawn(…, { alpha: true })`; `G.debug.state()`
  additionally reports `silver`, `quests` (`[{uid, cat, target, have, need, ready}]`), `buffs`
  (`{berserker, skald}` seconds) and `village` (`{x, z, safe}`) when the respective API exists.
- **Hints.** New saga: two lines at the end of the timeline (t = 74.0 s and 80.5 s, after the runestone hint — the
  list has to stay sorted by `t`): „An der Südwestküste liegt der Kattegat-Außenposten: Händler, Taverne und Aufträge“
  and „Kattegat liegt <westlich> von dir – folge dem goldenen Symbol auf der Karte“. The direction word is computed
  from the player's position at the moment the line is shown (hint entries may now carry a function as `text`).
  Continued saga: a save from before the update (`G.save.preV2`) gets „Kunde aus dem Südwesten: Händler haben den
  Kattegat-Außenposten errichtet“ (t = 12.5) + the direction line (t = 19); a v2 saga with no finished quest
  (`G.craft.questsDone === 0`) and less than 20 min played gets the one-line reminder „Der Kattegat-Außenposten liegt
  … von dir – folge dem goldenen Symbol auf der Karte“. Every village line is dropped when the build has no
  `G.world.village`, when `G.world.inSafeZone(player)` is true or the player is within `radius + 20` m of the centre.
  Kind `'info'` like all other hints (not `'quest'`, so tests that count quest notifications stay clean).
- **Save chain (verified, no code change needed in the order).** No new save key, `v` stays 1,
  `LOOP_SAVE_KEYS` / `LOOP_LOAD_ORDER` unchanged (tests/s7 hard-codes the order). The order **does** matter for the
  purse and is right as it is: `craft` is restored before every `Inventory` holder (`inv`, `building` = chests,
  `creatures` = packs). `craft.deserialize` sets the purse to the saved amount (it resets first), then
  `Inventory.deserialize` pays any currency stack still lying in a bag into the wallet on top. Checked in the page:
  saved purse 123 + injected stacks (40 Hacksilber, 2 Goldmünzen) → 363 after `load()`, 363 again after a second
  `load()` (idempotent), bag without currency, the next `save()` writes `craft.silver = 363`. The reverse order
  (bag first, craft second) ends at 123 — the swept money would be lost; the comment at `LOOP_LOAD_ORDER` pins this.
  A save without `craft.silver` (pre-v2) loads with purse 0, three fresh quests and sets `G.save.preV2 = true`
  (new public field of `SaveSystem`, only used for the hint above).

Assumptions / things the neighbours should know:

- `village.pier.deck` is an absolute height (sea level = 0) and the deck is walkable through `G.world.getHeight`
  (as §19.6 says). `debug.village('pier' | 'captain')` relies on exactly that; nothing is lifted by hand.
- `village.npcs[i].y` is the floor height under the NPC (used as the "same floor" reference; if it is not a number,
  `getHeight` at the NPC is used instead).
- The quest stone's `[E]` reach should include a point 2.6 m from its centre (a larger solid simply pushes the player
  out radially, so the stand point then is the stone's rim on the gate side).
- The private builds I tested against had no `G.world.village` yet (20-world untouched at the time); all village
  geometry was exercised against a mock object shaped like §19.6.


## v3 – Cutaway view (no code change here)
- Frame order unchanged. The cutaway of own buildings (70-building `updateCutaway`) is run by the player right before its camera
  and skipped by the later `building.update()` of the same step (once-per-step flag, cleared by `building.update()`); while the
  game is paused (pause menu, death screen) nothing of it runs, so walls / roofs keep their state until the world runs again.
