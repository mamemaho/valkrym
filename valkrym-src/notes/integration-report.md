# VALKRYM – integration report

Scope: scripted end-to-end scenarios against the built `/home/user/index.html` (headless Chromium + SwiftShader via
`tools/smoke.cjs --eval`), driving the game through the real input paths (DOM `KeyboardEvent` / `MouseEvent`, DOM
clicks on UI buttons, camera aim) plus `G.debug` for set-up only. Every scenario returns explicit assertions as JSON;
every screenshot was looked at. Scenario sources: `/tmp/claude-0/s/548365307053/scratchpad/integ/` (`prelude.js` +
`s1.js … s10.js`, `reload.cjs`, `run.sh`, `runall.sh`).

## Result (final build, all scenarios re-run after the last fix)

| # | Scenario | Assertions | Console errors / warnings |
|---|---|---|---|
| – | basic smoke (`smoke.cjs --seconds 3`) | boots, starts | 0 / 0 |
| 1 | Gathering & crafting | 41 / 41 | 0 / 0 |
| 2 | Survival | 48 / 48 | 0 / 0 |
| 3 | Combat | 34 / 34 | 0 / 0 |
| 4a | Taming & riding: horse, F modes, saddle | 43 / 43 | 0 / 0 |
| 4b | Bear, mammoth, boar, wolf, aggressive mode, narco, wake-up | 43 / 43 | 0 / 0 |
| 5 | Building | 58 / 58 | 0 / 0 |
| 6 | Boat | 27 / 27 | 0 / 0 |
| 7 | Save / load (in page) | 31 / 31 | 0 / 0 |
| 7b | Save → real page reload → "Saga fortsetzen" (`reload.cjs`) | 12 / 12 | 0 / 0 |
| 8 | UI | 75 / 75 | 0 / 0 |
| 9 | Day / night & atmosphere | 17 / 17 | 0 / 0 |
| 10 | Stability / performance (10 min) | 14 / 14 | 0 / 0 |

`G.loop.errors` was empty and `G.state.menuOpen / paused` were false at the end of every scenario.
When two headless browsers ran in parallel, the runner's own 5 s "click start button" timeout fired twice (s1, s5:
harness error, no console output, scenario itself green); both were re-run alone → 0 errors.

## What was tested

1. **Gathering & crafting** – chop a tree with real LMB swings (felled in 4.5 s with a stone axe, wood + XP + skill XP),
   mine rock / iron, pick up stones / branches / fibre / berries with E, hand crafting through the craft tab buttons,
   engram unlock by card click, level-up banner, weight / overload, workbench station menu via E.
2. **Survival** – hunger −7.14 / min, thirst −10 / min, starvation + dehydration damage, eating / drinking (hotbar LMB,
   spring via E, waterskin fill + drink), cold in the tundra / at night, fire and fur armour as protection, stamina
   (sprint, roll, regen), swimming and drowning, fall damage, death screen, respawn button, respawn at bed.
3. **Combat** – melee arc and reach, damage numbers, kill → loot + XP, wolf pack aggro, armour (20 → 17 leather →
   8.8 iron), shield block (2.64, not from behind), roll i-frames, bow with both arrow types and ammo switch (Q),
   torpor from tranq arrows, spear, player death in combat.
4. **Taming & riding** – KO with tranq club / arrows, tame menu via E, feed button, torpor decay, narco berries,
   taming progress to 100 % (horse 13 s with apples, bear 32 s, mammoth ≈ 45 s), wake-up of an unfed wolf after 120 s
   (progress lost, hostile again), saddles crafted at the workbench, mount / dismount with E, Shift+E menu, horse
   gallop 15.3 m/s (camera 7 m), bear (8 m), mammoth (13 m) stomp: +56 wood, 58 dmg, 3.2 m knock-back; boar and wolf
   tamed (not rideable), F cycles follow / stay / aggressive, aggressive wolf kills a wild boar, companions tab.
5. **Building** – B mode, ghost red / green with reason text, locked pieces, RMB placing, R rotate, wheel piece
   switch, 2×2 foundation, walls, door, roof, stability rules, workbench / furnace / chest / bed / torch stand /
   palisade, smelting through the furnace menu, chest transfer, bed = spawn + skip night, X demolish with 50 % refund.
6. **Boat** – karve built from the shipyard piece at the waterline, boarding, steering, 8.31 m/s, never beaches,
   leave with E, companions stay ashore, boat persists.
7. **Save / load** – full world (player stats, inventory, equipment, engrams, skills, structures incl. chest content
   and lit state, tamed animals incl. mode / saddle / inventory, KO'd animal incl. pose, boat, time) →
   `serialize()` → JSON → fresh `deserialize()` → identical summary; pause-menu save / load buttons; autosave.
   **Reload limitation:** `smoke.cjs` cannot survive a navigation, so the true reload path is covered by the separate
   Playwright runner `reload.cjs`: new saga → set-up → save while riding → `page.reload()` (the `beforeunload` dialog
   appears) → `#btn-continue` visible → world identical within tolerance, rider back on the horse → pause → "Neue Saga"
   clears the save. Save size ≈ 3.5 KB.
8. **UI** – Tab / I open and close the menu, every tab by click (inventory, craft, engrams, character, companions),
   craft / engram / stat buttons, stack split (right-click), shift-click to backpack, close button, Escape closes a
   panel without pausing, Escape toggles pause, pause buttons (save, load, mute, volume slider, controls view + back,
   Neue Saga confirm / cancel, resume), M and the HUD mute button, build bar, station / chest / tame views via E and
   closed with E / Tab / Escape, tame menu closing itself when the animal dies, 20× rapid open / close and 10× rapid
   pause toggle with real frames in between, Tab+Escape in the same frame, death while a menu is open, respawn.
   Gating verified while a menu is open: W, LMB, Space, B, digits do nothing, world keeps running; while paused the
   world clock stands still.
9. **Day / night & atmosphere** – screenshots at noon, dusk (17:25), midnight, dawn in the meadow, the dense forest,
   the tundra with the mammoth herd and at the dock; midnight with held torch and with a campfire. Asserted: shadow
   maps on (2048², sun shadow rendered), ACES tone mapping, fog colour = sky horizon = background at all times,
   sun / moon / hemisphere intensities per time of day, night fog denser than day fog, torch and fire lights.
   Screenshot luminance: no frame has more than 0.2 % pixels above 245; night frames in the open keep a mean of
   22–50 / 255 (readable). Minimap shows coast, sand, meadow, forest stipple, snow, mountains and markers (dock,
   runestones, springs, fires, animals, player arrow).
10. **Stability / performance** – 600 s of simulated play at 30 Hz (1.25 in-game days; `DAY_LENGTH` = 480 s): 300 s
    idle + 300 s wandering (W held, random headings over land, sprint, jumps, swings; 1 484 m travelled through
    meadow and forest). No loop errors, no NaN / runaway position for the player, the camera, all 48 creatures and
    boats (checked every 10 s), population constant (48: 12 deer, 9 boar, 9 wolves, 8 horses, 5 bears, 5 mammoths),
    deaths are handled by the respawn button when they happen (one run had the wandering viking killed by wolves).

### Measured numbers (headless SwiftShader, 1280×720)

- Simulation step (all systems, no render): avg 0.11–0.16 ms, max 10–21 ms (first-use spikes) over 18 000 steps.
- Draw calls 73–376 depending on the view (typ. 180–280), 0.57–0.71 M triangles, 30–35 programs, 10 lights.
- `renderer.info.memory`: geometries 78–86 at start → 80–115 after 10 min (lazy first-draw uploads of map sectors and
  species; never above the 159–160 geometries referenced by the scene → no leak), textures 30 → 30–33, scene graph
  1 710 → 1 709 objects, JS heap 29.8 MB → 29.8 MB.
- Headless frame rate ≈ 2 fps (software GL; says nothing about a real GPU). JS cost per frame is far below 1 ms, so
  on real hardware the frame time is GPU-bound (≈ 0.7 M triangles, one 2048² shadow map).

## What was fixed

| Fragment | Problem | Fix |
|---|---|---|
| `00-core.js` (InputManager) | **Spurious pause / stuck `paused`** after opening and quickly closing a menu: the delayed `pointerlockchange` caused by the UI's own `exitLock()` arrived when the menu was already closed and was mistaken for the player pressing Esc → `openPause()`. A late *granted* lock could also leave the pause menu with a captured pointer. | `_selfUnlock` flag: our own unlock never pauses and re-locks if the panel is already gone; a lock granted while a menu / pause is open is handed back. |
| `50-creatures.js` | An **aggressive companion ignored wild boars** (only `temperament: 'aggressive'` counted), so "aggressive wolf vs boar" could not work. | Aggressive mode also targets neutral fighters (`dmg > 0`) within 25 m whose base hp ≤ 2.5 × the companion's (no wolf vs mammoth, no deer / horses). Tooltip in `90-ui.js` updated. |
| `50-creatures.js` | **Overhead name / hp plates filled the screen** when the camera was close to an animal. | Plates scale with the camera distance below ≈ 11 m. |
| `20-world.js` | **Trees blocked the third-person view**: in the forest a trunk or a crown regularly sat between camera and viking (screen completely dark green / brown, viking invisible). | Near-camera ordered-dither fade in the conifer shader, driven by the camera–viking distance (capped at 4.2 m; shadows unaffected). No change to the camera arm → no zoom popping. |
| `20-world.js` | **Night snow was a loud saturated royal blue** (tundra at midnight). | Night hemisphere sky colour desaturated at equal luminance (`0x3b5aa8` → `0x475c98`). |

Notes for these changes were appended to `notes/00-core.js.md`, `notes/20-world.js.md`, `notes/50-creatures.js.md`.

## Remaining known issues

| Severity | Issue |
|---|---|
| Medium | No ramp / stairs piece: a foundation deck that ends up > 1.3 m above the ground on the downhill side cannot be entered from that side (step-up limit). Build on flat ground or enter from uphill. |
| Medium | The camera arm only collides with terrain and water. Buildings, rocks and apple trees can still come between camera and viking (conifers now fade). Inside a small hut the camera sits outside the wall. |
| Low | Under very dense fir canopy the upper half of the view is dark (crown undersides beyond the fade range); at night without a torch the dense forest is close to black (mean luminance ≈ 8 / 255). In the open, nights are readable. |
| Low | Karve at the start beach: the water next to the ruined pier is shallow, the boat launches ≈ 6 m off the planks and has to be boarded wading / swimming (prompt range ≈ 3.2 m); the shipyard piece must stand at the waterline. |
| Low | Balance: taming is quick with preferred food (horse 13 s with apples); fleeing deer / horses (9–15 m/s) cannot be caught in melee – bow or tranq arrows are required (intended, but not explained in the tutorial hints). |
| Low | Escape while in build mode opens the pause menu and build mode stays on after resuming (B leaves it). Consistent, but some players expect Esc to leave build mode first. |
| Low | At a very flat camera pitch a mammoth mount can be partly hidden behind the hotbar. |
| Low | After a menu is closed the browser may refuse to re-lock the pointer without a click (browser rule); the HUD then shows "Klicke ins Spiel, um die Maus zu fangen". Gameplay keys work meanwhile. |
| Info | An idle or passive viking can be killed by wolves at night – by design; death and respawn were verified. |
| Info | Headless screenshots occasionally time out (30 s, software GL); the test helper retries once. Not a game problem. |
| Info | Real-GPU frame rate was not measurable in this environment (software rendering only). |

## Contract deviations introduced by the fixes

- `aggressive` companion mode: CONTRACT §10 says "attacks any hostile wild creature"; it now additionally attacks
  neutral animals that can fight back (boars) under the hp rule above.
- `InputManager`: `pointerlockchange → openPause()` (CONTRACT §4) now only applies to unlocks the game did not
  cause itself.
- `WorldGenerator` gained the private uniform `_fadeU`; no public API changed.
