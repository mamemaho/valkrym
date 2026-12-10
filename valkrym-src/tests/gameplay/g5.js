// G5 — v4 world map (CONTRACT §21.4, §21.14 g5): M opens / closes the map, fog of war, POIs, fast travel through the
// real map click → confirm → „Reisen“ → fade path, travel while riding / with the summoned elemental, bed travel,
// and the refusals (combat, build mode, water, boat).
adv(1);
const W = G.world, V = W.village, MM = G.minimap, UI = G.ui, B = G.building, CR = G.creatures;
const r2 = (v) => Math.round(v * 100) / 100;
const lights = () => { let n = 0; G.scene.traverse((o) => { if (o.isLight) n++; }); return n; };
const L0 = lights();
G.debug.setTime(0.45);
G.debug.unlockAll(); G.debug.levelUp(8);
const stock = () => { for (const [id, n] of [['wood', 200], ['stone', 100], ['fiber', 100], ['hide', 40]]) { const h = G.inv.count(id); if (h < n) G.debug.give(id, n - h); } };
stock(); P.attr.carry = 50000;
const keep = () => { if (!P.dead) { P.hp = P.attr.maxHp; P.hunger = 100; P.thirst = 100; P.stamina = P.attr.maxStamina; } };

// event / console / pointer-lock probes
const EV = { tp: [], loaded: 0 };
G.events.on('playerTeleported', (e) => EV.tp.push(e && typeof e === 'object' ? { fromX: e.fromX, fromZ: e.fromZ, x: e.x, z: e.z } : null));
G.events.on('loaded', () => { EV.loaded++; });
const ERRS = [];
{ const oe = console.error, ow = console.warn; console.error = (...a) => { ERRS.push('E ' + a.map(String).join(' ').slice(0, 200)); oe.apply(console, a); }; console.warn = (...a) => { ERRS.push('W ' + a.map(String).join(' ').slice(0, 200)); ow.apply(console, a); }; }
const LOCK = { exit: 0, req: 0 };
{ const inp = G.input, ex = inp.exitLock.bind(inp), rq = inp.requestLock.bind(inp); inp.exitLock = () => { LOCK.exit++; return ex(); }; inp.requestLock = () => { LOCK.req++; return rq(); }; }

const $ = (id) => document.getElementById(id);
const cv = $('worldmap-canvas');
const hidden = (id) => $(id).classList.contains('ui-hidden');
const pois = () => (MM.worldMapPois() || []);
const poi = (pred) => pois().find(pred) || null;
const mapEv = (type, p) => { const r = cv.getBoundingClientRect(); cv.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, clientX: r.left + p.cx, clientY: r.top + p.cy })); step(2); };
const openMap = () => { if (UI.modal !== 'worldmap') key('KeyM'); adv(0.3); return UI.modal === 'worldmap'; };
const closeMap = () => { let g = 0; while (UI.modal !== null && g++ < 3) key('Escape'); step(1); };
// cells set in `now` but not in `base` whose centre is NOT within 60 m (+½ cell diagonal) of one of the points
const extraOutside = (base, now, pts) => { const N = 256, cs = 1100 / N, R = 60 + cs; let extra = 0, bad = 0; for (let idx = 0; idx < N * N; idx++) { const bit = 1 << (idx & 7), k = idx >> 3; if (!(now[k] & bit) || (base && (base[k] & bit))) continue; extra++; const x = -550 + ((idx % N) + 0.5) * cs, z = -550 + (Math.floor(idx / N) + 0.5) * cs; if (!pts.some((q) => Math.hypot(x - q.x, z - q.z) <= R)) bad++; } return { extra, bad }; };
const missing = (base, now) => { let n = 0; for (let k = 0; k < base.length; k++) if ((base[k] & now[k]) !== base[k]) n++; return n; };
const fogBits = () => { let n = 0; const f = MM.fog; for (let i = 0; i < f.length; i++) { let b = f[i]; while (b) { n += b & 1; b >>= 1; } } return n; };
const confirmState = () => ({ text: $('worldmap-confirm-text').textContent, shown: !hidden('worldmap-confirm'), goDisabled: $('worldmap-go').disabled,
  reason: hidden('worldmap-confirm-reason') ? '' : $('worldmap-confirm-reason').textContent });
// opens the map, clicks the POI matching pred on the canvas → returns the confirm state (null: POI missing)
const askTravel = (pred) => { if (!openMap()) return null; const p = poi(pred); if (!p) return null; mapEv('click', p); return Object.assign(confirmState(), { poi: { id: p.id, cx: r2(p.cx), cy: r2(p.cy) } }); };
// CSS open animations (modal-in 0.18 s, panel-in 0.2 s) run on real time: let them finish before a screenshot
const settle = (ms = 450) => new Promise((r) => setTimeout(r, ms));
const landOk = (x, z) => W.getHeight(x, z) > 1.5 && !W.isWater(x, z);
const SAVE0 = 'valkrym_save_v1';                              // SaveFormat.slotKey(0) (module scope, not reachable from the page)
const angDiff = (a, b) => { let d = (a - b) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return d; };

// ── 0. a quiet test spot A, far from the village and the beach (fast-travel start) ────────────────────────────────
let SA = null;
for (const near of [{ x: W.spawnPoint.x, z: W.spawnPoint.z - 120 }, { x: 0, z: -150 }, { x: 150, z: 0 }, { x: -150, z: -50 }]) {
  const s = flatSpot(['meadow', 'forest', 'beach'], near, 0, 160, 8, 6);
  if (s && Math.hypot(s.x - V.travel.x, s.z - V.travel.z) > 250) { SA = s; break; }
}
ok('setup: quiet flat spot >= 250 m from the village', !!SA, SA);
INFO.A = SA && { x: r2(SA.x), z: r2(SA.z), dVillage: r2(Math.hypot(SA.x - V.travel.x, SA.z - V.travel.z)) };
G.debug.tp(SA.x, SA.z); step(3); clearWild(150); keep();

// ── 1. M key: open / close, gates ─────────────────────────────────────────────────────────────────────────────────
{
  const ex0 = LOCK.exit;
  key('KeyM'); adv(0.3);
  ok('M opens the world map (modal worldmap, menuOpen)', UI.modal === 'worldmap' && G.state.menuOpen === true && !hidden('view-worldmap'), { modal: UI.modal, menuOpen: G.state.menuOpen });
  ok('opening the map releases the pointer lock (exitLock called)', LOCK.exit > ex0, LOCK);
  ok('gameplay input gated while the map is open', G.input.gameplay() === false);
  const sub = $('ui-title-sub').textContent, main = $('ui-title-main').textContent;
  INFO.mapTitle = { main, sub, share: $('worldmap-share').textContent };
  const m = /^Insel von Valkrym · (\d+) % erkundet$/.exec(sub);
  ok('title „Weltkarte“, sub „Insel von Valkrym · N % erkundet“ matching exploredShare()', main === 'Weltkarte' && !!m && +m[1] === Math.round(MM.exploredShare() * 100), INFO.mapTitle);
  const legend = [...document.querySelectorAll('#worldmap-legend .wm-leg')].map((e) => e.dataset.kind);
  INFO.legend = legend;
  ok('legend has the 10 rows (Du … Unerforscht)', ['player', 'village', 'bed', 'boat', 'companion', 'elemental', 'runestone', 'altar', 'rumor', 'fog'].every((k) => legend.includes(k)), legend);
  ok('canvas backing store sized to CSS × DPR', cv.width >= cv.clientWidth && cv.clientWidth > 300 && cv.clientHeight > 200, { w: cv.width, h: cv.height, cw: cv.clientWidth, ch: cv.clientHeight });
  const rq0 = LOCK.req;
  key('KeyM');
  ok('M again closes the map', UI.modal === null && G.state.menuOpen === false, UI.modal);
  ok('closing the map re-requests the pointer lock', LOCK.req > rq0, LOCK);
  key('KeyM'); adv(0.2);
  ok('M reopens', UI.modal === 'worldmap');
  key('Escape'); step(2);
  ok('Escape closes the map (no pause menu)', UI.modal === null && !UI.pauseOpen && !G.state.paused, { modal: UI.modal, pause: UI.pauseOpen });
  key('Escape'); step(2);
  ok('Escape opens the pause menu', UI.pauseOpen === true);
  key('KeyM'); adv(0.2);
  ok('M ignored in the pause menu', UI.modal === null && UI.pauseOpen === true, { modal: UI.modal, pause: UI.pauseOpen });
  key('Escape'); step(2);
  ok('pause closed again', !UI.pauseOpen);
  key('Tab'); step(2);
  const other = UI.modal;
  key('KeyM'); adv(0.2);
  ok('M ignored while another panel (inventory) is open', other === 'menu' && UI.tab === 'inventory' && UI.modal === 'menu', { other, tab: UI.tab, now: UI.modal });
  key('Escape'); step(2);
  ok('inventory closed', UI.modal === null);
}

// ── 2. fog of war: reveal around the player, not far away, grows with exploration ─────────────────────────────────
let Q = null;
{
  MM.clearFog();                                                 // deterministic start (setup)
  adv(0.5);
  const b1 = fogBits(), s1 = MM.exploredShare();
  ok('fog revealed at the player after 0.5 s', MM.isRevealed(P.pos.x, P.pos.z) && MM.isRevealed(P.pos.x + 50, P.pos.z), { b1 });
  ok('one 60 m disc ≈ 612 cells (560–670)', b1 >= 560 && b1 <= 670, b1);
  // a land point ≥ 300 m away, ≥ 120 m from spawn beach / village (those discs come back on load)
  for (let r = 300; r <= 480 && !Q; r += 30) for (let a = 0; a < 6.28 && !Q; a += 0.25) {
    const x = SA.x + Math.sin(a) * r, z = SA.z + Math.cos(a) * r;
    if (Math.abs(x) > 470 || Math.abs(z) > 470) continue;
    if (!landOk(x, z) || !landOk(x + 60, z) || Math.hypot(x - W.spawnPoint.x, z - W.spawnPoint.z) < 140 || Math.hypot(x - V.x, z - V.z) < 140) continue;
    if (W.inSafeZone && W.inSafeZone(x, z)) continue;
    Q = { x, z };
  }
  ok('setup: far land point Q ≥ 300 m away', !!Q, Q);
  INFO.Q = Q && { x: r2(Q.x), z: r2(Q.z), d: r2(Math.hypot(Q.x - SA.x, Q.z - SA.z)) };
  ok('not revealed 300 m away', Q && !MM.isRevealed(Q.x, Q.z), INFO.Q);
  G.debug.tp(Q.x, Q.z); step(1);
  const qRevealedAt1 = MM.isRevealed(Q.x, Q.z);
  adv(0.5);
  const b2 = fogBits(), s2 = MM.exploredShare();
  INFO.fog = { b1, b2, newCells: b2 - b1, s1: +s1.toFixed(4), s2: +s2.toFixed(4), landN: MM._landN };
  ok('revealed at Q after the tp + 0.5 s', MM.isRevealed(Q.x, Q.z), { qRevealedAt1 });
  ok('disc radius 60 m: +52 m revealed, +72 m still fogged', MM.isRevealed(Q.x + 52, Q.z) && !MM.isRevealed(Q.x + 72, Q.z) && !MM.isRevealed(Q.x, Q.z - 72));
  ok('a fresh disc adds 560–670 cells', b2 - b1 >= 560 && b2 - b1 <= 670, INFO.fog);
  ok('exploredShare grows (and stays a share 0..1)', s2 > s1 && s1 > 0 && s2 < 0.2, INFO.fog);
  ok('land-cell share: growth matches ≤ new cells / land cells', !(MM._landN > 0) || (s2 - s1) * MM._landN <= (b2 - b1) + 0.5, INFO.fog);
  // the map shows the share
  openMap();
  INFO.fogSub = $('ui-title-sub').textContent;
  ok('map sub shows the new share', INFO.fogSub === 'Insel von Valkrym · ' + Math.round(s2 * 100) + ' % erkundet', INFO.fogSub);
  await settle(); await shot('g5-map-fog');
  closeMap();
  // walking reveals continuously (real movement with W)
  const b3 = fogBits();
  P.camYaw = 0; P.yaw = 0; keyDown('KeyW'); adv(4); keyUp('KeyW'); step(2);
  INFO.walk = { moved: r2(Math.hypot(P.pos.x - Q.x, P.pos.z - Q.z)), newCells: fogBits() - b3 };
  ok('walking ~15 m reveals more cells', INFO.walk.moved > 5 && INFO.walk.newCells > 20, INFO.walk);
}

// ── 3. fog survives save → mutate → load; an old save without „minimap“ loads ─────────────────────────────────────
{
  G.debug.tp(SA.x, SA.z); step(3); keep(); adv(0.3);
  const sSaved = MM.exploredShare(), fogSaved = MM.fog.slice();
  key('Escape'); step(2);
  ok('pause: Speichern', UI.pauseOpen && domClick('#pause-save'));
  INFO.pauseStatus = $('pause-status').textContent;
  key('Escape'); step(2);
  const raw = localStorage.getItem(SAVE0);
  let saved = null; try { saved = JSON.parse(raw); } catch (e) { saved = null; }
  ok('autosave has a minimap section { v:1, n:256, fog: base64 of 8192 bytes }', !!(saved && saved.minimap && saved.minimap.n === 256 && saved.minimap.v === 1 && atob(saved.minimap.fog).length === 8192),
    saved && saved.minimap && { v: saved.minimap.v, n: saved.minimap.n, len: saved.minimap.fog && saved.minimap.fog.length });
  // mutate
  MM.clearFog(); G.debug.tp(SA.x + 40, SA.z); step(2);
  ok('mutated: Q fogged again', !MM.isRevealed(Q.x, Q.z));
  const l0 = EV.loaded;
  key('Escape'); step(2);
  ok('pause: Laden', UI.pauseOpen && domClick('#pause-load'));
  step(2);
  P.attr.carry = 50000;
  const sLoaded = MM.exploredShare();
  const three = [{ x: P.pos.x, z: P.pos.z }, W.spawnPoint, { x: V.x, z: V.z }];
  const ex = extraOutside(fogSaved, MM.fog, three);
  INFO.fogLoad = { sSaved: +sSaved.toFixed(4), sLoaded: +sLoaded.toFixed(4), missingBytes: missing(fogSaved, MM.fog), extra: ex, loaded: EV.loaded - l0, pause: UI.pauseOpen, d: r2(dist2(P.pos, SA)) };
  ok('load restores the fog: every saved cell revealed again (Q too), pause closed, player back at A', MM.isRevealed(Q.x, Q.z) && INFO.fogLoad.missingBytes === 0 &&
    EV.loaded - l0 === 1 && !UI.pauseOpen && dist2(P.pos, SA) < 1.5, INFO.fogLoad);
  ok('load adds only the 60 m discs around player / landing beach / village (spawn + village ≈ 2 × 612 new cells)', ex.bad === 0 && ex.extra <= 2 * 670 && sLoaded >= sSaved, INFO.fogLoad);
  // old save: no minimap section
  if (saved) {
    const old = Object.assign({}, saved); delete old.minimap;
    localStorage.setItem(SAVE0, JSON.stringify(old));
    let okLoad = false, err = null;
    try { okLoad = G.save.load(); } catch (e) { err = String(e && e.message); }
    step(3);
    P.attr.carry = 50000;
    const sOld = MM.exploredShare();
    const exO = extraOutside(null, MM.fog, [{ x: P.pos.x, z: P.pos.z }, W.spawnPoint, { x: V.x, z: V.z }]);
    INFO.oldSave = { okLoad, err, sOld: +sOld.toFixed(4), cells: exO, q: MM.isRevealed(Q.x, Q.z), at: MM.isRevealed(P.pos.x, P.pos.z), vil: MM.isRevealed(V.x, V.z), spawn: MM.isRevealed(W.spawnPoint.x, W.spawnPoint.z) };
    ok('old save without „minimap“ loads: fog = player + beach + village discs only (≤ 3 × 670 cells)', okLoad && !err && !INFO.oldSave.q && INFO.oldSave.at && INFO.oldSave.vil && INFO.oldSave.spawn &&
      exO.bad === 0 && exO.extra >= 1200 && exO.extra <= 3 * 670 && sOld < sLoaded, INFO.oldSave);
    localStorage.setItem(SAVE0, raw);            // restore
    G.save.load(); step(3); P.attr.carry = 50000;
    ok('restored save: Q revealed again', MM.isRevealed(Q.x, Q.z));
  }
}

// ── 4. POIs ─────────────────────────────────────────────────────────────────────────────────────────────────────
let bed = null, wolfC = null, boat = null, rumor = null, elem = null;
{
  G.debug.tp(SA.x, SA.z); step(3); clearWild(150); keep(); stock();
  openMap();
  const vp = poi((p) => p.id === 'village');
  INFO.villagePoi = vp && { kind: vp.kind, label: vp.label, travel: vp.travel, cx: r2(vp.cx), cy: r2(vp.cy) };
  ok('village POI: label, travel = village.travel', vp && vp.kind === 'village' && vp.label === 'Kattegat-Außenposten' && vp.travel &&
    Math.abs(vp.travel.x - V.travel.x) < 1e-6 && Math.abs(vp.travel.z - V.travel.z) < 1e-6, INFO.villagePoi);
  ok('village POI inside the canvas', vp && vp.cx > 0 && vp.cy > 0 && vp.cx < cv.clientWidth && vp.cy < cv.clientHeight, INFO.villagePoi);
  const pp = poi((p) => p.kind === 'player');
  ok('player POI „Du“ at the player, no travel', pp && pp.label === 'Du' && pp.travel === null && Math.abs(pp.x - P.pos.x) < 0.01 && Math.abs(pp.z - P.pos.z) < 0.01, pp);
  const ap = poi((p) => p.id === 'altar:village');
  ok('village altar POI (Runen-Opferaltar, no travel)', ap && ap.kind === 'altar' && ap.label === 'Runen-Opferaltar' && ap.travel === null, ap && { label: ap.label });
  ok('worldMapHit at the village badge → village (travel preferred)', (MM.worldMapHit(cv, vp.cx, vp.cy) || {}).id === 'village' && MM.worldMapHit(cv, vp.cx + 40, vp.cy + 40) === null);
  ok('no bed / boat / companion / rumour POIs yet', !pois().some((p) => ['bed', 'home', 'boat', 'companion', 'elemental', 'rumor'].includes(p.kind)), pois().map((p) => p.kind));
  closeMap();

  // bed through build mode, then E on it → home
  bed = place('bed', SA.x + 3, SA.z - 3);
  ok('bed placed through build mode', !!bed && bed.id === 'bed', INFO.placeFail_bed);
  if (bed) {
    openMap();
    const bp = poi((p) => p.kind === 'bed');
    ok('bed POI „Bett“ with travel {x, z, yaw:0} at the bed', bp && bp.label === 'Bett' && bp.id === 'bed:0' && bp.travel && Math.abs(bp.travel.x - bed.pos.x) < 0.01 &&
      Math.abs(bp.travel.z - bed.pos.z) < 0.01 && bp.travel.yaw === 0, bp);
    closeMap();
    G.debug.tp(bed.pos.x + 1.6, bed.pos.z); step(2); face(bed.pos.x, bed.pos.z, 0.3); step(2);
    INFO.bedLabel = P.interactTarget && P.interactTarget.label;
    key('KeyE'); step(2);
    ok('E on the bed sets the spawn', !!P.spawn && Math.hypot(P.spawn.x - bed.pos.x, P.spawn.z - bed.pos.z) < 3.4, { label: INFO.bedLabel, spawn: P.spawn });
    openMap();
    const hp = poi((p) => p.kind === 'home');
    ok('home bed POI „Zuhause (Bett)“ (golden)', hp && hp.label === 'Zuhause (Bett)' && hp.id === 'bed:0' && !!hp.travel && !poi((p) => p.kind === 'bed'), hp && { kind: hp.kind, label: hp.label });
    closeMap();
  }

  // companion (tamed wolf)
  G.debug.tp(SA.x, SA.z); step(2);
  wolfC = G.debug.tame('wolf', -5, 3); step(2);
  if (wolfC) wolfC.mode = wolfC.mode || 'follow';
  openMap();
  const cp = wolfC && poi((p) => p.id === 'creature:' + wolfC.id);
  ok('companion POI (green, name, no travel)', cp && cp.kind === 'companion' && cp.label === wolfC.displayName() && cp.travel === null, cp && { kind: cp.kind, label: cp.label, mode: wolfC.mode });
  closeMap();

  // boat
  {
    let sea = null;
    for (let r = 20; r <= 500 && !sea; r += 10) for (let a = 0; a < 6.28 && !sea; a += 0.2) { const x = SA.x + Math.sin(a) * r, z = SA.z + Math.cos(a) * r; if (Math.abs(x) < 500 && Math.abs(z) < 500 && W.getHeight(x, z) < -2.5) sea = { x, z }; }
    boat = sea ? G.boats.spawn(sea.x, sea.z, 0) : null;
    step(2);
    openMap();
    const bp = boat && poi((p) => p.id === 'boat:' + boat.id);
    ok('boat POI „Karve“ after G.boats.spawn', bp && bp.kind === 'boat' && bp.label === 'Karve' && bp.travel === null && Math.abs(bp.x - boat.pos.x) < 0.5, { sea, poi: bp && bp.label });
    closeMap();
  }

  // rumour
  {
    const rv = CR.revealAlpha();
    rumor = rv && rv.creature;
    step(2);
    openMap();
    const rp = poi((p) => p.kind === 'rumor');
    INFO.rumor = rv && { species: rv.species, x: r2(rv.x), z: r2(rv.z), revealed: MM.isRevealed(rv.x, rv.z) };
    ok('rumour POI „Gerücht: Alpha-<Name>“ (always visible, even in the fog)', rp && rp.id === 'rumor' && rp.label === 'Gerücht: Alpha-' + rumor.def.name && Math.abs(rp.x - rumor.pos.x) < 1, { poi: rp && rp.label, info: INFO.rumor });
    closeMap();
  }

  // runestone: hidden while fogged, shown once the fog over it is lifted
  {
    const rs = (W.runestones || []).find((s) => s && s.pos && !s.read && !MM.isRevealed(s.pos.x, s.pos.z) && Math.hypot(s.pos.x - SA.x, s.pos.z - SA.z) > 80);
    INFO.runestone = rs && { id: rs.id, x: r2(rs.pos.x), z: r2(rs.pos.z) };
    ok('setup: an unread runestone under the fog', !!rs, (W.runestones || []).length);
    if (rs) {
      openMap();
      const id = 'runestone:' + (rs.id !== undefined ? rs.id : W.runestones.indexOf(rs));
      const before = !!poi((p) => p.id === id);
      closeMap();
      // walk past it at ~35 m (not reading it)
      let st = null;
      for (let a = 0; a < 6.28 && !st; a += 0.3) { const x = rs.pos.x + Math.sin(a) * 35, z = rs.pos.z + Math.cos(a) * 35; if (landOk(x, z)) st = { x, z }; }
      if (st) { G.debug.tp(st.x, st.z); adv(0.5); }
      G.debug.tp(SA.x, SA.z); step(2);
      openMap();
      const after = poi((p) => p.id === id);
      ok('runestone POI hidden in the fog, shown after exploring near it (unread, not read by passing)', !before && !!after && after.label === 'Runenstein' && !rs.read, { before, after: !!after, st });
      closeMap();
    }
  }

  // elemental (summoned near A)
  elem = G.debug.elemental('wolf', 4, -4); adv(0.6);
  openMap();
  const ep = elem && poi((p) => p.id === 'creature:' + elem.id);
  ok('elemental POI (form colour ring)', ep && ep.kind === 'elemental' && elem.elem === 'shadow', ep && { kind: ep.kind, label: ep.label });
  // hover over the village → tip
  const vp2 = poi((p) => p.id === 'village');
  mapEv('mousemove', vp2);
  const tip = $('worldmap-tip');
  INFO.tip = tip.textContent;
  const dVil = Math.round(Math.hypot(V.travel.x - P.pos.x, V.travel.z - P.pos.z));
  ok('hover tip on the village: name, distance, „Klick Schnellreise“', !tip.classList.contains('ui-hidden') && /Kattegat-Außenposten/.test(INFO.tip) &&
    INFO.tip.includes(dVil + ' m entfernt') && /Schnellreise/.test(INFO.tip) && cv.classList.contains('go'), INFO.tip);
  await settle(); await shot('g5-map-pois-hover');
  mapEv('mousemove', { cx: 3, cy: 3 });
  ok('tip hides off the POIs', tip.classList.contains('ui-hidden'));
  INFO.poiKinds = pois().map((p) => p.kind);
  { const r = cv.getBoundingClientRect(); INFO.poiScreen = pois().map((p) => p.id + '@' + Math.round(r.left + p.cx) + ',' + Math.round(r.top + p.cy)); }
  closeMap();
}

// ── 5. travel by clicking the village POI → confirm → „Reisen“ → fade → there (companion + elemental come along) ──
{
  G.debug.tp(SA.x, SA.z); step(2); clearWild(150); keep();
  if (wolfC) { wolfC.mode = 'follow'; G.debug.tp(SA.x, SA.z); }
  adv(1); keep();
  const from = { x: P.pos.x, z: P.pos.z };
  const n0 = EV.tp.length;
  const c = askTravel((p) => p.id === 'village');
  const dExp = Math.round(Math.hypot(V.travel.x - from.x, V.travel.z - from.z));
  INFO.confirmVillage = c;
  const m = c && /^Schnellreise nach Kattegat-Außenposten\? \((\d+) m\)$/.exec(c.text);
  ok('click on the village: confirm „Schnellreise nach Kattegat-Außenposten? (N m)“, N = distance ±2', c && c.shown && !!m && Math.abs(+m[1] - dExp) <= 2 && !c.goDisabled && c.reason === '', { c, dExp });
  await settle(); await shot('g5-map-confirm');
  // Escape takes only the question back
  key('Escape'); step(1);
  ok('first Escape closes only the question, the map stays', UI.modal === 'worldmap' && hidden('worldmap-confirm'));
  mapEv('click', poi((p) => p.id === 'village'));
  ok('Abbrechen hides the question', !hidden('worldmap-confirm') && domClick('#worldmap-cancel') && hidden('worldmap-confirm') && UI.modal === 'worldmap');
  mapEv('click', poi((p) => p.id === 'village'));
  domClick('#worldmap-go');                                     // (+2 steps)
  const fadeOp = parseFloat($('ui-fade').style.opacity);
  const midFade = { fadeShown: !hidden('ui-fade'), op: fadeOp, d: r2(Math.hypot(P.pos.x - from.x, P.pos.z - from.z)), modal: UI.modal };
  ok('„Reisen“: fade starts, the player has not moved yet', midFade.fadeShown && fadeOp > 0 && fadeOp < 0.6 && midFade.d < 0.5 && UI.modal === 'worldmap', midFade);
  adv(0.35);
  const atBlack = { modal: UI.modal, d: r2(dist2(P.pos, V.travel)), tps: EV.tp.length - n0 };
  adv(0.65);
  const e = EV.tp[n0];
  INFO.travelVillage = { atBlack, d: r2(dist2(P.pos, V.travel)), yaw: r2(P.yaw), want: r2(V.travel.yaw), ev: e, fade: hidden('ui-fade'), menuOpen: G.state.menuOpen };
  ok('after 1 s: within 8 m of village.travel, map closed, fade gone', dist2(P.pos, V.travel) < 8 && UI.modal === null && G.state.menuOpen === false && hidden('ui-fade'), INFO.travelVillage);
  ok('one „playerTeleported“ { fromX, fromZ, x, z } with the right numbers', EV.tp.length - n0 === 1 && e && Math.abs(e.fromX - from.x) < 0.5 && Math.abs(e.fromZ - from.z) < 0.5 &&
    Math.abs(e.x - P.pos.x) < 0.5 && Math.abs(e.z - P.pos.z) < 0.5, INFO.travelVillage);
  ok('facing the village travel yaw', Math.abs(angDiff(P.yaw, V.travel.yaw)) < 0.05, INFO.travelVillage);
  ok('the player stands on the ground (not inside a house / in water)', Math.abs(P.pos.y - W.getHeight(P.pos.x, P.pos.z)) < 0.6 && !P.swimming, { y: r2(P.pos.y), g: r2(W.getHeight(P.pos.x, P.pos.z)) });
  ok('fog revealed at the destination', MM.isRevealed(V.travel.x, V.travel.z));
  INFO.follow = { elem: elem && r2(dist2(elem.pos, P.pos)), wolf: wolfC && r2(dist2(wolfC.pos, P.pos)), wolfMode: wolfC && wolfC.mode };
  ok('the summoned elemental came along (≤ 12 m)', elem && elem.alive && dist2(elem.pos, P.pos) < 12, INFO.follow);
  ok('the following companion came along (≤ 12 m)', wolfC && dist2(wolfC.pos, P.pos) < 12, INFO.follow);
  P.camPitch = 0.3; adv(0.5); await shot('g5-arrived-village');
}

// ── 6. bed travel from the village: lands within 4 m of the bed ──────────────────────────────────────────────────
if (bed) {
  adv(0.3); keep();
  const n0 = EV.tp.length;
  const c = askTravel((p) => p.id === 'bed:0');
  INFO.confirmBed = c;
  ok('bed confirm text „Schnellreise zum Bett (Zuhause)? (N m)“', c && c.shown && /^Schnellreise zum Bett( \(Zuhause\))?\? \(\d+ m\)$/.test(c.text) && !c.goDisabled, c);
  domClick('#worldmap-go'); adv(1);
  INFO.bedTravel = { d: r2(dist2(P.pos, bed.pos)), modal: UI.modal, tps: EV.tp.length - n0, elem: elem && r2(dist2(elem.pos, P.pos)) };
  ok('bed travel lands within 4 m of the bed, map closed', dist2(P.pos, bed.pos) < 4 && UI.modal === null && EV.tp.length - n0 === 1, INFO.bedTravel);
  ok('elemental followed to the bed too', elem && dist2(elem.pos, P.pos) < 12, INFO.bedTravel);
  ok('player not inside the bed (pushed free)', (() => { const v = P.pos.clone(); B.collide(v, 0.35); return Math.hypot(v.x - P.pos.x, v.z - P.pos.z) < 0.02; })(), INFO.bedTravel);
}

// ── 7. travel while riding: the mount moves along ────────────────────────────────────────────────────────────────
{
  G.debug.tp(SA.x - 6, SA.z + 6); step(2); clearWild(150); keep();
  const horse = G.debug.tame('horse', 0, 4); step(3);
  let mounted = false;
  if (horse) {
    G.debug.tp(horse.pos.x + 1.8, horse.pos.z); P.camYaw = -Math.PI / 2; P.yaw = -Math.PI / 2; step(4);
    INFO.mountLabel = P.interactTarget && P.interactTarget.label;
    key('KeyE'); step(3);
    mounted = P.mount === horse;
    if (!mounted) { CR.mount(horse); step(2); INFO.mountFallback = true; }
  }
  ok('mounted the saddled horse via E', mounted && P.mount === horse, { label: INFO.mountLabel });
  if (P.mount === horse) {
    const n0 = EV.tp.length, from = { x: horse.pos.x, z: horse.pos.z };
    const c = askTravel((p) => p.id === 'village');
    ok('confirm allowed while riding', c && c.shown && !c.goDisabled, c);
    domClick('#worldmap-go'); adv(1);
    const e = EV.tp[n0];
    INFO.rideTravel = { mounted: P.mount === horse, dH: r2(dist2(horse.pos, V.travel)), dP: r2(dist2(P.pos, horse.pos)), speed: horse.speed, ev: e, hy: r2(horse.pos.y), g: r2(W.getHeight(horse.pos.x, horse.pos.z)) };
    ok('riding travel: still mounted, horse within 8 m of village.travel, rider on it', P.mount === horse && horse.rider && dist2(horse.pos, V.travel) < 8 && dist2(P.pos, horse.pos) < 0.8, INFO.rideTravel);
    ok('riding travel: from = the horse position, horse on the ground, at rest', e && Math.abs(e.fromX - from.x) < 0.5 && Math.abs(e.fromZ - from.z) < 0.5 && Math.abs(horse.pos.y - W.getHeight(horse.pos.x, horse.pos.z)) < 0.5 && Math.abs(horse.speed) < 0.5, INFO.rideTravel);
    adv(0.5); P.camPitch = 0.25; await shot('g5-arrived-riding');
    key('KeyE'); step(3);
    ok('dismount with E', !P.mount);
  }
}

// ── 8. refusals: combat, build mode, water, boat ─────────────────────────────────────────────────────────────────
{
  G.debug.tp(SA.x, SA.z); step(2); clearWild(200); keep();
  if (elem && CR.summonedElemental()) CR.dismissElemental();
  adv(9); keep();                                                // well past any old hurt
  ok('baseline at A: travel allowed', P.canFastTravel().ok === true && G.combat.inCombat() === false, P.canFastTravel());
  // a) hunting wolf within 40 m
  const wolf = G.debug.spawn('wolf', 30, 0); step(1);
  const hunt = () => { if (wolf) { wolf.target = 'player'; wolf.state = 'chase'; } };
  hunt();
  const posA = { x: P.pos.x, z: P.pos.z };
  const cf1 = P.canFastTravel();
  ok('wolf (target player, chase) at 30 m → inCombat, refused with reason', wolf && G.combat.inCombat() === true && !cf1.ok && cf1.reason === 'Im Kampf ist keine Schnellreise möglich!', cf1);
  const c = askTravel((p) => p.id === 'village'); hunt();
  adv(0.3); hunt(); step(1);
  const cs = confirmState();
  INFO.combatConfirm = { c, cs, wolfD: wolf && r2(dist2(wolf.pos, P.pos)), wolfState: wolf && wolf.state };
  ok('UI: confirm shows the combat reason, „Reisen“ disabled', cs.shown && cs.goDisabled && cs.reason === 'Im Kampf ist keine Schnellreise möglich!', INFO.combatConfirm);
  await settle(); await shot('g5-map-combat-refused');
  domClick('#worldmap-go'); hunt(); adv(1); hunt();
  ok('clicking the disabled „Reisen“ does nothing: position unchanged, map open', dist2(P.pos, posA) < 1 && UI.modal === 'worldmap', { d: r2(dist2(P.pos, posA)), modal: UI.modal });
  closeMap();
  // the same wolf beyond 40 m is no threat
  if (wolf) { wolf.pos.x = P.pos.x + 45; wolf.pos.z = P.pos.z; wolf.pos.y = W.getHeight(wolf.pos.x, wolf.pos.z); hunt(); }
  const hurt = P.timeSinceHurt();
  INFO.wolf45 = { inCombat: G.combat.inCombat(), hurt: r2(hurt), d: wolf && r2(dist2(wolf.pos, P.pos)) };
  ok('hunting wolf at 45 m (> 40 m): no combat', wolf && hurt >= 8 && G.combat.inCombat() === false && P.canFastTravel().ok, INFO.wolf45);
  if (wolf) G.creatures.damage(wolf, 1e9, {});
  step(2); clearWild(200);
  ok('without threat: allowed again', P.canFastTravel().ok === true, P.canFastTravel());
  // b) hurt < 8 s ago (go-time refusal: question opened while allowed, then hurt)
  keep(); adv(0.5);
  const c2 = askTravel((p) => p.id === 'village');
  ok('question opened while allowed', c2 && c2.shown && !c2.goDisabled, c2);
  P.applyDamage(5);
  const n1 = NOTES.length, pos1 = { x: P.pos.x, z: P.pos.z };
  domClick('#worldmap-go'); adv(1);
  INFO.hurtGo = { notes: NOTES.slice(n1).map((n) => n.k + ':' + n.t), modal: UI.modal, d: r2(dist2(P.pos, pos1)), cs: confirmState(), since: r2(P.timeSinceHurt()) };
  ok('hit just before „Reisen“ → warn „Im Kampf …“, map stays open, position unchanged', NOTES.slice(n1).some((n) => n.k === 'warn' && n.t === 'Im Kampf ist keine Schnellreise möglich!') &&
    UI.modal === 'worldmap' && dist2(P.pos, pos1) < 0.5, INFO.hurtGo);
  ok('the open question now shows the reason + disabled button', INFO.hurtGo.cs.goDisabled && INFO.hurtGo.cs.reason === 'Im Kampf ist keine Schnellreise möglich!', INFO.hurtGo.cs);
  closeMap();
  keep(); adv(5.5); keep();
  const t7 = r2(P.timeSinceHurt()), r7 = P.canFastTravel();
  adv(1.5); keep();
  const t8 = r2(P.timeSinceHurt()), r8 = P.canFastTravel();
  INFO.hurt8 = { t7, r7, t8, r8 };
  ok('hurt: still refused at ~7.5 s, allowed again after 8 s', !r7.ok && t7 < 8 && r8.ok && t8 >= 8, INFO.hurt8);
  // c) build mode
  key('KeyB'); step(2);
  const cB = askTravel((p) => p.id === 'village');
  INFO.buildConfirm = { active: B.active, cB };
  ok('build mode: refused „Beende zuerst den Baumodus.“, button disabled', B.active && cB && cB.goDisabled && cB.reason === 'Beende zuerst den Baumodus.', INFO.buildConfirm);
  closeMap(); if (B.active) key('KeyB'); step(2);
  ok('build mode left', !B.active);
  // d) swimming
  let deep = null;
  for (let r = 20; r <= 500 && !deep; r += 10) for (let a = 0; a < 6.28 && !deep; a += 0.2) { const x = SA.x + Math.sin(a) * r, z = SA.z + Math.cos(a) * r; if (Math.abs(x) < 500 && Math.abs(z) < 500 && W.getHeight(x, z) < -3) deep = { x, z }; }
  if (deep) {
    G.debug.tp(deep.x, deep.z); step(3); keep();
    const posW = { x: P.pos.x, z: P.pos.z };
    const cW = askTravel((p) => p.id === 'village');
    INFO.swimConfirm = { swimming: P.swimming, cW };
    ok('swimming: refused „Nicht im Wasser.“, button disabled', P.swimming && cW && cW.goDisabled && cW.reason === 'Nicht im Wasser.', INFO.swimConfirm);
    await settle(); await shot('g5-map-swim-refused');
    ok('API: fastTravel refused while swimming', P.fastTravel(V.travel.x, V.travel.z) === false && dist2(P.pos, posW) < 2);
    closeMap();
  } else ok('setup: deep water found', false);
  // e) boat
  if (boat && typeof P.setBoat === 'function') {
    P.setBoat(boat); step(2);
    const cBt = askTravel((p) => p.id === 'village');
    ok('in the boat: refused „Nicht vom Boot aus – geh erst an Land.“', !!P.boat && cBt && cBt.goDisabled && cBt.reason === 'Nicht vom Boot aus – geh erst an Land.', cBt);
    ok('own boat not drawn as a POI while sitting in it', !poi((p) => p.id === 'boat:' + boat.id));
    closeMap();
    P.setBoat(null); step(2);
  }
  G.debug.tp(SA.x, SA.z); step(3); keep();
}

// ── 8b. fix round: fade sessions, fall damage, wading mount, bed arrival facing, badge hit radius ────────────────────
{
  G.debug.tp(SA.x, SA.z); step(2); clearWild(200); keep(); adv(9); keep();
  // M, M (close + reopen) during the fade: the confirmed travel is cancelled, the reopened map stays
  const pos0 = { x: P.pos.x, z: P.pos.z }, n0 = EV.tp.length;
  askTravel((p) => p.id === 'village');
  domClick('#worldmap-go');
  key('KeyM'); key('KeyM'); adv(1.2);
  INFO.mmFade = { modal: UI.modal, moved: r2(dist2(P.pos, pos0)), tps: EV.tp.length - n0, fade: hidden('ui-fade'), phase: UI._fade.phase };
  ok('M,M during the fade: no travel, the reopened map stays open, fade gone', INFO.mmFade.moved < 0.5 && INFO.mmFade.tps === 0 && UI.modal === 'worldmap' && INFO.mmFade.fade && INFO.mmFade.phase === 0, INFO.mmFade);
  // Escape during the fade: fades straight back (no 0.7 s black-out)
  mapEv('click', poi((p) => p.id === 'village'));
  domClick('#worldmap-go');
  const opEsc = parseFloat($('ui-fade').style.opacity);
  key('Escape'); adv(0.2);
  INFO.escFade = { opEsc, op: parseFloat($('ui-fade').style.opacity), hidden: hidden('ui-fade'), moved: r2(dist2(P.pos, pos0)), modal: UI.modal };
  ok('Escape during the fade: back within 0.2 s, no travel', (INFO.escFade.hidden || INFO.escFade.op < 0.05) && INFO.escFade.moved < 0.5 && UI.modal === null, INFO.escFade);
  closeMap();
  // the village badge reacts on its whole drawn radius
  openMap();
  const pv = poi((p) => p.id === 'village');
  const hr = pv ? Math.max(14, pv.hr || 0) : 14;
  const hitEdge = pv ? MM.worldMapHit(cv, pv.cx + hr - 0.5, pv.cy) : null;
  ok('village POI: hit radius = max(14 px, drawn badge)', !!pv && pv.hr > 0 && !!hitEdge && hitEdge.id === 'village', { hr: pv && r2(pv.hr), hit: hitEdge && hitEdge.id });
  closeMap();
  // fall damage is no fight: hurt, but travel stays allowed
  keep();
  const hp0 = P.hp;
  P.pos.y += 26; P.vel.set(0, 0, 0); P.onGround = false; adv(3); keep();
  INFO.fall = { hpLost: r2(hp0 - P.hp), since: r2(P.timeSinceHurt()), can: P.canFastTravel() };
  P.hp = hp0; P.applyDamage(3, { noHit: true });
  const cf = P.canFastTravel();
  ok('fall damage (applyDamage noHit) does not block fast travel', cf.ok === true && P.timeSinceHurt() >= 8, { cf, fall: INFO.fall });
  keep();
  // bed arrival: not on the bed itself → facing the bed
  if (bed) {
    const okT = P.fastTravel(bed.pos.x, bed.pos.z, 0); step(2);
    const dB = Math.hypot(bed.pos.x - P.pos.x, bed.pos.z - P.pos.z), want = Math.atan2(bed.pos.x - P.pos.x, bed.pos.z - P.pos.z);
    INFO.bedFace = { okT, d: r2(dB), yaw: r2(P.yaw), want: r2(want) };
    ok('bed arrival off the bed faces the bed', okT && (dB <= 1 || Math.abs(angDiff(P.yaw, want)) < 0.2), INFO.bedFace);
  }
  // riding a wading mammoth through deep water: „Nicht im Wasser.“
  let wade = null;
  for (let r = 20; r <= 520 && !wade; r += 6) for (let a = 0; a < 6.28 && !wade; a += 0.15) { const x = SA.x + Math.sin(a) * r, z = SA.z + Math.cos(a) * r; const h = W.getHeight(x, z); if (Math.abs(x) < 500 && Math.abs(z) < 500 && h < -1.4 && h > -1.9) wade = { x, z }; }
  G.debug.tp(SA.x, SA.z); step(2); clearWild(200); keep();
  const mam = G.debug.tame('mammoth', 0, 5); step(2);
  if (mam && wade) {
    if (!mam.saddled) mam.saddled = true;
    G.debug.tp(mam.pos.x + 3.5, mam.pos.z); step(2);
    CR.mount(mam); step(2);
    if (P.mount === mam) {
      mam.pos.set(wade.x, W.getHeight(wade.x, wade.z), wade.z); if (typeof mam.groundY === 'number') mam.groundY = mam.pos.y; step(3);
      const cw = P.canFastTravel();
      INFO.wade = { mounted: P.mount === mam, swim: P.swimming, g: r2(W.getHeight(mam.pos.x, mam.pos.z)), cw };
      ok('riding a mammoth through deep water: refused „Nicht im Wasser.“', P.mount === mam && !cw.ok && cw.reason === 'Nicht im Wasser.', INFO.wade);
      CR.dismount(); step(2);
    } else ok('setup: mounted the mammoth', false);
    G.debug.tp(SA.x, SA.z); step(2);
  } else INFO.wadeSkip = { mam: !!mam, wade };
  G.debug.tp(SA.x, SA.z); step(3); keep();
}

// ── 9. full map screenshot + housekeeping ──────────────────────────────────────────────────────────────────────
openMap(); adv(0.3);
await settle(); await shot('g5-map-final');
closeMap();
ok('scene light count unchanged', lights() === L0, { before: L0, after: lights() });
ok('no console errors / warnings', ERRS.length === 0, ERRS.slice(0, 6));
INFO.lock = LOCK;
INFO.notes = NOTES.slice(-12).map((n) => n.k + ':' + n.t);
return done({ dead: P.dead });
