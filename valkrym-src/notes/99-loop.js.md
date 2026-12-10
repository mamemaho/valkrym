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

- **Frame:** `player → creatures → boats → combat → building → world → audio → ui → minimap → render →
  input.endFrame()`. `craft` has no `update()`. Each `update()` runs in its own try/catch: a throwing system is logged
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
