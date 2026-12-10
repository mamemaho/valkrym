# Review fixes — building / crafting / UI (70-building.js, 90-ui.js, ui.html, ui.css)

All 12 assigned findings were real and are fixed. No change was needed in 80-crafting.js / 05-icons.js.
Tests: `/tmp/claude-0/s/548365307053/scratchpad/fix-building-crafting-ui/` (`run.sh b6-uphill|b7-cycle|b8b-aimed`,
`node u1-start.cjs`, `u2-mute.cjs`, `u3-layout.cjs <w> <h>`, `u4-tip.cjs`, `u5-tiny.cjs`, `u6-shots.cjs`).

## 70-building.js
- **Foundations sinking into slopes** (`_placeFoundation`): footprint is sampled on a 5×5 grid (`_terrainRange(…, 2)`);
  a snapped deck is rejected as soon as the terrain reaches the planks (`BLD_GROUND_GAP` = 0.03) with the reason
  "Gelände im Weg – baue vom höchsten Punkt hangabwärts"; the first (free) deck sits `BLD_FOUND_LIFT` = 0.5 m above the
  highest sample (< `BLD_STEP`), which keeps one uphill cell possible on gentle slopes. Downhill posts unchanged.
- **X demolished the piece behind the viking** (`_computeAim` / `_computeAimed`): both ray searches start just beyond
  the player (`_rayT0` = projection of player + 1.4 m onto the camera ray + 0.3 m – the `CombatSystem._aimPoint`
  convention) instead of at 60 % / 70 % of the camera arm. Ghost and demolish target share the value.
- **Piece selection by wheel**: rate-limited (`BLD_CYCLE_CD` 0.1 s per single notch, `BLD_CYCLE_CD_STREAM` 0.24 s while
  wheel events arrive every frame → a 30-event trackpad swipe moves 3–5 pieces instead of 30). `ArrowLeft` /
  `ArrowRight` (and still `[` / `]`) step exactly once per press; the build-bar legend and the pause "Steuerung" list
  show "Mausrad / ← →".

## 90-ui.js / ui.html / ui.css
- **"Neue Saga beginnen" overwrote a save without asking**: with a stored saga the button only opens the inline
  question `#start-confirm` ("Deine bestehende Saga (Stufe X · Tag Y) wird überschrieben. Wirklich neu beginnen?" –
  "Ja, neu beginnen" / "Abbrechen", Esc cancels). "Ja" starts inside its own click, so AudioContext + pointer lock keep
  their user gesture. "Saga fortsetzen" is first, primary and shows "Stufe X · Tag Y" (`G.save.info()`).
- **HUD mute button / minimap unreachable by mouse**: `#hud-tr` is now a sibling of `#hud` with z-index 32 (above the
  menu and pause overlays, below death / start screen). With a panel open it is `docked` (map hidden, clock + sound
  pill at the top edge above the panel); in the pause menu map and pill stay where they are and are clickable.
- **Mute button kept the focus** (Enter toggled sound afterwards): the root click handler blurs
  `document.activeElement` instead of looking for a button ancestor of the (already replaced) click target;
  `#hud-mute` has `tabindex="-1"`.
- **M on the start screen**: `_startKeys()` handles `KeyM` before the game is started; new `#start-mute` button (top
  right, "Ton an / Ton aus" + `M`) shows and toggles the state.
- **Rename tooltip**: the "Name ändern" hint is hidden when the field gets the focus and is not shown for the focused
  element; it works again after Enter / blur.
- **Attribute descriptions** (`.srow .s-desc`): wrap instead of ending in an ellipsis.
- **Notification feed vs. build bar**: `#hud-feed` has a max-height that ends above the hotbar (and above the build bar
  in build mode); at most `UI_FEED_VISIBLE_BUILD` = 4 lines in build mode, older lines are retired when the bar opens
  (`_trimFeed`).
- **Close hint / X in views without tabs**: `#ui-headright { margin-left: auto }`.
- **Narrow windows (≤ 960 px)**: status bars move above the hotbar / build bar; the panel header drops the title text
  and the "Esc schließen" hint before tabs or the close button leave the panel. Smallest labels (`kbd`, slot keys,
  pane labels, badges, docked clock …) have a 9 px floor (`max(9px, …em)`).
- Extra: in build mode the "Klicke ins Spiel …" lock hint moves up so it cannot cover the interaction prompt.

## Other files
- `CONTRACT.md` key table: build mode piece selection also lists `ArrowLeft` / `ArrowRight` (documentation only).
- `notes/70-building.js.md`, `notes/90-ui.js.md` updated to the new behaviour.
