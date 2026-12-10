# Review fixes — world / audio / minimap / models

Scope: audit findings assigned to `20-world.js`, `10-audio.js`, `85-minimap.js`, `30-models.js`. All seven findings were
in `20-world.js`; the other three fragments were not changed. Reproductions and re-tests (real DOM key / mouse input
through the integration prelude): `/tmp/claude-0/s/548365307053/scratchpad/fix-world-audio-models/` (`r1.js … r4.js`, `run.sh`, `shots/`).

| # | Finding | Verdict | Fix (all in `20-world.js`) |
|---|---|---|---|
| 1 | `[E] Meerwasser schöpfen` hijacks E at the shore (boat could not be boarded with an empty waterskin) | real (fixed 0.9 m score) | Sea scooping is the last resort: only offered when the world has no other candidate, with `dist = WLD_SEA_DIST = 3.15` (just inside the player's 3.2 m reach). Boat (≤ 2.76), building pieces (≤ 3.0), animals and pick-ups in reach always win. Re-test: 1.15 m from the karve with an empty skin → `[E] Karve besteigen`, E boards; alone at the water line → `[E] Meerwasser schöpfen`, E scoops. |
| 2 | Runestone ground glow is a flat quad that cuts into slopes | real (terrain rises up to 2.35 m across the 7.5 m halo) | The halo is now a decal built from the terrain mesh's own triangles under the stone (`WLD_terrainPatch`: same vertices and triangulation, +4 cm, UVs span the 7.5 m square, clamped transparent edge) → it follows every slope and crease exactly; 12–16 vertices per stone. Screenshots day / night / top-down on the two steepest sites: round halo, no hard edge. |
| 3 | Spring `Trinken` swallows every pick-up / station within the 7.9 m pond | real | Spring distance = `WLD_SPRING_BIAS (1.4) + distance to the water edge` instead of a flat 0.4, and a spring the viking cannot use right now (not thirsty, no empty skin) is only a fallback. Reeds 1.3 m away are picked (3 / 3 with real E), a workbench at the bank wins (`[E] Werkbank benutzen`), wading into the pond with nothing at hand drinks, an empty skin is filled, `Du bist nicht durstig.` still appears when nothing else is in reach. |
| 4 | Instance-matrix update ranges lost after > 48 changes between two uploads | real | `_touch()` makes the "send the whole buffer" decision sticky (`attribute._wldFull`) until three calls the attribute's `onUpload` callback (registered for every world InstancedMesh in `_instanced()`). Re-test (audit e1): 60 bushes emptied, then `deserialize` → 0 ranges + full upload pending, flag cleared by the next draw, later single touches are partial again; bush 57 shows its berries. |
| 5 / 7 | Sleeping after midnight skips a whole calendar day (reported twice) | real | `skipToMorning()` increments `day` only if `time > 0.27` before the skip. Real bed + E: `Tag 1 · 21:35 → Tag 2 · 06:25`, `Tag 3 · 00:45 → Tag 3 · 06:25`. |
| 6 | Bushes, grass tufts and pick-ups stay alive under / inside foundations | real | New ground-cover pass (`_applyCover`, on `'structuresChanged'` and after `deserialize`): a foundation buries the non-solid nodes on its footprint (hidden, not interactable, `_respawnBlocked` while `_covered`) and hides the grass tufts / ferns under the deck; freely placed pieces (fire, bench, bed …) flatten tufts / ferns within 1.1 m. Demolition: grass back at once, plants regrow after the normal 2 min. Derived state, nothing saved; older saves are fixed on load. Re-test with real build-mode placement over a bush, a fibre plant and a pick-up stone: all hidden, no prompt on the deck, nothing regrows in 150 s, consistent after save / load, X-demolish restores. |

## Behaviour changes other modules may notice
- World interaction distances for water changed (see `notes/20-world.js.md`); labels and actions are unchanged.
- CONTRACT §7 says `skipToMorning()` "sets time 0.27, day+1": the day now only advances when midnight is crossed.
- The world subscribes to `'structuresChanged'` and reads `G.building.pieces[i].{id,pos,rotY}` plus `BUILD_PIECES[id].category`.

## Regression runs (final build)
- `tools/smoke.cjs --seconds 3`: 0 errors / 0 warnings.
- Integration scenarios: s1 41/41, s2 48/48, s5 58/58, s9 17/17, s10 14/14, s4b 43/43 — all 0 console errors / warnings.
- s6 (boat) and s7 (save / load) currently fail on assertions outside these fragments while the other fragments are being
  reworked in parallel: s6 expects the old A/D rudder steering; s7's "mount the horse with E" picks the unconscious boar
  next to it (`G.world.getInteractable` returns `null` there). No loop errors, no console output.

## Observed, not changed
- An apple tree with fruit scores `dist − 1.3 m` (the crown), so directly under a crown `[E] Äpfel pflücken` can beat a
  knocked-out animal lying there (seen once in s4b with a randomly placed wolf; passes on re-run). Nearest-wins is working
  as designed; a general "taming beats harvesting" rule would belong into the player's candidate ranking.
