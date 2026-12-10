# Review fixes — 00-core.js / 40-player.js / 60-combat.js / 99-loop.js

Scope: 23 audit findings assigned to the core, player, combat and loop fragments (several are duplicates of the same
defect). All were reproduced first and all are real; none was rejected. Reproductions and re-tests (real DOM key /
mouse events through the integration prelude, Playwright for trusted input and the CDN cases):
`/tmp/claude-0/s/548365307053/scratchpad/fix-core-player-combat-loop/` (`c1.js`, `c2.js` camera · `t1.js`, `t2.js`
gameplay · `pw1.cjs` pointer lock / leave-page dialog / fullscreen / CDN · `run.sh`, `shots/`, private copy of the
integration suite in `integ/`).

## Fixed

| # | Finding | Fix |
|---|---|---|
| 1, 3, 4 | Camera ignores buildings and rocks (inside a hut the view is the outside of the own wall) | `40-player.js`: the spring arm is now also cut by structures and boulders. New `_camBlock()` = `G.building.raycast()` (new, see below) + sphere test against `rock` / `iron` nodes, with 0.3 m clearance for the near plane. The arm snaps in at once and eases out; the shoulder offset is limited the same way (`_sideFree`); below 0.9 m camera distance the player model is hidden so the lens never sits inside the viking. Measured in a closed 2×2 hut: camera 4.37 m outside the wall → 1.5–1.9 m inside, interior, viking and build ghost visible; long house, palisade, boulder covered (c1, c2 8/8). |
| 2 | Ctrl+W (dodge + forward) closes the tab; stuck modifier keys after the dialog | A page cannot cancel Ctrl+W outside fullscreen, so three layers: (a) `00-core.js` `InputManager.toggleFullscreen()` + Keyboard Lock (`navigator.keyboard.lock(['KeyW','KeyT','KeyN','Escape'])` while fullscreen) and a new pause-menu button "Vollbild an / aus" — in fullscreen the shortcut belongs to the game; (b) `C` stays the primary dodge key in legend and controls list ("Strg+W: nur im Vollbild sicher"); (c) `99-loop.js`: if the player stays after the browser's leave-page dialog, all keys are released (`G.input.reset()`) and the game waits in the pause menu instead of fighting on with Ctrl "held". The save before unload is unchanged. |
| 5, 6, 9 | Boat uses tank controls | `40-player.js` `_updateBoat`: WASD is camera-relative like on foot / mounted. The hull turns towards the wished direction (proportional, gain 1.5) while rowing ahead with `max(cos Δ, 0.35)` thrust; S alone pointing astern (> 120°) backs water. Measured: W with the camera 90° off the bow → karve swings round and rows 29 m along the view, top speed 7.9 m/s unchanged, S backs, A alone turns to camera-left. Boarding hint (`55-boats.js`) updated. |
| 7 | Axe swing hits the knocked-out animal beside the tree | `60-combat.js` `nearestTarget(…, opts)`: with `opts.aim` an unconscious animal is only a melee target when the flat crosshair ray passes within radius + 0.25 m. Tree under the crosshair, sleeping boar beside it: tree −36 hp, boar untouched; aimed at the boar it is still hit. |
| 8 | Roll / gallop tunnels through walls and doors at 20–25 fps | `40-player.js`: the move step is sliced (≤ 0.25 m per slice, `world.collide` + `building.collide` after each). Mounts and all other creatures: `50-creatures.js` `_advance()` slices moves longer than `collR · 0.6`. Roll at 60 / 30 / 20 fps stops 0.5 m before the wall, closed door holds at 20 fps, galloping horse does not pass a wall at 20 fps. |
| 10 | Three.js load failure looks like "loading"; hanging CDN loads forever | `build.mjs` boot script: every source gets a 12 s watchdog (`BOOT_load`), the fallback announces itself ("Three.js wird über einen zweiten Server geladen …"), and the final failure is shown in the error style (red, no pulse): "Three.js konnte nicht geladen werden – bitte die Internetverbindung prüfen und die Seite neu laden (F5)." Verified with blocked and with never-answering CDN routes (fallback after 13 s, error after 26 s). |
| 11, 20 | Held LMB stops swinging after refused attacks | `60-combat.js` reports why an attack was refused (`G.combat.refusal`: `'busy' | 'stamina' | 'ammo'`); `40-player.js` only counts real dead ends (no ammunition) towards the give-up counter and keeps asking quietly while stamina recovers (the "zu erschöpft" hint appears once per press). 75 s of held LMB in a forest: 72 swings, 11 trees, no stall. Same for the mount attack. |
| 12 | Horse saddle gated behind level 8 + furnace + iron | `00-core.js` data: `e_horse_saddle` is now era 2, level 5, 4 points, requires `e_leather`; recipe `{ hide 12, fiber 16, wood 4 }` at the workbench (no iron). `e_tranq_arrow` level 6 → 5 so the taming kit and the saddle arrive together. Bear / mammoth saddles are unchanged. |
| 13 | Torch at night leaves the viking a black silhouette | `40-player.js` `_updateTorch`: the (single, existing) torch light sits 0.7 m above the flame and 0.65 m towards the camera, so back and shoulders catch the glow; the ground pool is unchanged. No light added. |
| 14 | Arrows pass walls / palisades every second or third shot | `60-combat.js` `_flyArrow`: the per-step point sample is replaced by a swept segment test (`G.building.raycast`, 3 cm radius). 12 / 12 arrows stop in wall and palisade at 20 / 30 / 60 Hz. |
| 15 | Right Ctrl does not dodge | `ControlRight` rolls as well. |
| 16 | Food / drink cannot be used with LMB while riding or rowing | `40-player.js` `_useHeldFood()` is used on foot, mounted and in the boat (mounted it takes precedence over the mount attack while food is held). |
| 17 | Torch gives no light in the boat or while swimming | The torch stays in the fist (and lit) while rowing. Swimming deliberately still puts every hand item away (both arms swim, the flame would be under water) — unchanged. |
| 18 | The click that re-captures the mouse also acts as a gameplay click | `00-core.js`: a trusted mousedown that only takes the pointer back is swallowed (`_capturing`). Where pointer lock does not work (never granted, refused twice in a row, synthetic events) clicks keep playing the game. |
| 19 | Holzfällen does not fell faster | `60-combat.js` `_strikeNode`: axe damage against wood × `1 + 0.5 · (skillBonus − 1)`. Level 15: 5 swings per pine instead of 6–7. Skill text (`00-core.js`) and bonus line (`80-crafting.js`: "+84 % Holzertrag · +42 % Fälltempo") say so. |
| 21 | Karve description contradicts "Wasser zu flach" | Description now states the rule: "In mindestens knietiefem Wasser dicht am Ufer (höchstens 15 m) und nahe einer Werkbank zu Wasser lassen." |
| 22 | No favicon | `build.mjs`: inline SVG `<link rel="icon" href="data:image/svg+xml,…">`. |
| 23 | Interaction target ignores where the player looks | `40-player.js` `_updateInteraction`: nearest-in-reach stays the rule, but a target the viking plainly faces wins — a point 0.8 m / 1.6 m ahead along the camera heading lies on it (within 0.15 m of its footprint). A target within 0.5 m ("at hand") keeps the key. Reach is unchanged in every direction. 4×4 hut, door at the back, bed in front: prompt is "[E] Schlafen …" when looking at the bed and "[E] Tür schließen" when turning round. |

## New / changed API (other modules may rely on it)

- `G.building.raycast(ox, oy, oz, dx, dy, dz, maxT, pad = 0, minH = 0)` → distance to the first solid structure along
  a normalised ray, or `maxT`. Covers foundations, walls, door frames with lintel and closed leaf, palisades, roof
  slopes with their visible gables, and free-standing solid pieces at least `minH` high. No allocation.
  (Already used by `G.creatures.structureBetween()` of the creatures fix.)
- `G.input.toggleFullscreen()`, `G.input.fullscreen`.
- `G.combat.refusal`; `G.combat.playerAttack(quiet = false)`, `G.combat.mountAttack(mount, quiet = false)`.
- `G.combat.nearestTarget(…, opts)` accepts `opts.aim` (crosshair origin; the ray runs along the `fx, fz` passed in).

## Deliberate deviations from CONTRACT.md (text updated there)

- Boat: camera-relative WASD instead of "W/S row, A/D turn"; LMB eats / drinks in the boat and on a mount.
- Interaction scan: "nearest, unless another target is plainly faced".
- Horse saddle: era 2 / level 5 / leather recipe.
- The torch stays visible in the hand while rowing.

## Edits outside the owned fragments

- `70-building.js`: helper `BLD_rayBox()` and the public `raycast()` (nothing existing changed).
- `50-creatures.js` `_advance()`: sliced collision for long steps.
- `55-boats.js`: boarding hint text. `80-crafting.js`: `skillBonusText('woodcutting')`.
- `90-ui.js`: controls-list entry for dodge, click handler of the fullscreen button. `ui.html`: fullscreen button in
  the pause menu, `C / Strg` in the start legend.
- `build.mjs`: boot loader watchdog + error style, favicon.
- `CONTRACT.md`: the two sentences on the interaction scan and the boat controls.
- Integration scenarios (`/tmp/claude-0/s/548365307053/scratchpad/integ/`): `s6.js` steers the karve by looking and
  holding W (it used the old A/D rudder); the E-helpers that stand beside an animal now look at it before pressing E
  (`prelude.js openTameMenuViaE`, `s4b.js mountE`, `s4a.js`, `s7.body.js` / `s7.js`, `reload.cjs`). In s7 / reload the
  camera pointed straight at the sleeping boar 1.5 m ahead while the horse stood beside the player — the faced boar
  now gets the key there, which is the behaviour finding 23 asks for.

## Regression runs (final build)

- `tools/smoke.cjs --seconds 3`: 0 errors / 0 warnings.
- Integration scenarios, run one after the other: s1 41/41, s2 48/48, s3 34/34, s4a 43/43, s4b 43/43, s5 58/58,
  s6 27/27, s7 31/31, s8 75/75, s9 17/17, s10 14/14, reload 12/12 — no console errors or warnings, no loop errors.
- Own checks: c2 8/8 (camera), t2 8/8 (boat, food, torch, arrows), pw1 (trusted input, leave-page dialog, fullscreen,
  CDN blocked / hanging, favicon) all as expected, t1 9/10 — the one miss ("exhaustion hint not spammed": 9 hints in
  75 s) is the test pressing LMB anew for each of its 11 trees; the hint is shown once per press by design.

## Known limits

- Apple-tree crowns are not part of the camera test (conifers fade through the existing foliage shader; rocks and
  structures block). A crown between camera and viking can still hide him for a moment.
- Ctrl+W cannot be intercepted by a page outside fullscreen; the fullscreen toggle, the C key and the recovery after
  the dialog are the mitigation.
- The harness (`tools/smoke.cjs`) reports `errors=1` without a console line when several browsers run in parallel:
  that is its own 5 s time-out on the start-button click ("waiting for element to be … stable"), not a game error.
