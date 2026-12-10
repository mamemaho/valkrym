// G1 — longer, relaxed day/night cycle: 22 real minutes, ~70 % bright day, ~30 % twilight + night (20-world.js WLD_cycle).
adv(1);
const W = G.world;
const TAU = Math.PI * 2;
const elOf = (t) => Math.sin((t - 0.25) * TAU);
const bright = (t) => elOf(t) >= 0.125;                  // daylight weight smoothstep(-0.05, 0.3, el) >= 0.5
const keep = () => { if (P.dead) G.debug.heal(); P.hp = P.attr.maxHp; P.hunger = 100; P.thirst = 100; P.stamina = P.attr.maxStamina; };
const CLOCK_RE = /^Tag (\d+) · (\d\d):(\d\d)$/;
const clockMin = (s) => { const m = CLOCK_RE.exec(s); return m ? +m[2] * 60 + +m[3] : -1; };

// a quiet spot: the Kattegat square is a no-wildlife safe zone
if (G.debug.village) G.debug.village('square');
clearWild(150); keep(); step(2);

// ── constants / public helpers ───────────────────────────────────────────────────────────────────────────────
const S = typeof W.cycleStats === 'function' ? W.cycleStats() : null;
INFO.stats = S && { length: +S.length.toFixed(1), day: +S.daySeconds.toFixed(1), twilight: +S.twilightSeconds.toFixed(1), night: +S.nightSeconds.toFixed(1),
  dayShare: +S.dayShare.toFixed(4), nightShare: +S.nightShare.toFixed(4), rateDay: S.rateDay, rateNight: S.rateNight };
ok('cycleStats(): length = DAY_LENGTH, bright day 70 %, twilight + night 30 %', !!S && Math.abs(S.length - 1320) < 1 &&
  Math.abs(S.dayShare - 0.70) < 0.005 && Math.abs(S.nightShare - 0.30) < 0.005 && S.nightSeconds >= 210, INFO.stats);
const rNoon = W.timeRate(0.5), rMid = W.timeRate(0.0), rDawn = W.timeRate(0.27);
INFO.rates = { noon: rNoon, midnight: rMid, dawn: rDawn, oldLinear: 1 / 480 };
ok('timeRate(): slow at noon, faster at night, never faster than the old linear clock', rNoon > 0 && rMid > rNoon * 2 && rMid < 1 / 480 && rDawn > rNoon && rDawn < rMid, INFO.rates);

// ── one full cycle, simulated in 1-s chunks (dt 0.05 = LOOP_MAX_DT) ─────────────────────────────────────────────
{
  const t0 = 0.30;
  G.debug.setTime(t0); step(1);
  const day0 = W.day;
  let prevT = W.time, prevDay = W.day, prevD = -1, real = 0, end = -1;
  let dayS = 0, nightS = 0, isNightS = 0, maxJump = 0, minD = 1, maxD = 0, backwards = 0;
  let prevMin = clockMin(W.timeString()), clockBad = 0, clockBack = 0;
  for (let k = 0; k < 1500 && end < 0; k++) {
    keep();
    adv(1, 0.05);
    real += 1;
    const t = W.time, dd = W.day;
    let d = t - prevT + (dd - prevDay);
    if (d < 0) backwards++;
    if (prevD > 0) maxJump = Math.max(maxJump, Math.abs(d / prevD - 1));
    minD = Math.min(minD, d); maxD = Math.max(maxD, d);
    // classify the second by its mid-time
    const tm = (prevT + d * 0.5) % 1;
    if (bright(tm)) dayS += 1; else nightS += 1;
    if (W.isNight()) isNightS += 1;
    const cs = W.timeString(), cm = clockMin(cs);
    if (cm < 0) clockBad++;
    else if (prevMin >= 0 && cm < prevMin && !(prevMin > 23 * 60 && cm < 60)) clockBack++;
    prevMin = cm;
    // full cycle reached: interpolate inside the last second
    if (dd > day0 && t >= t0) end = real - (t - t0) / d;
    prevT = t; prevDay = dd; prevD = d;
  }
  const tot = dayS + nightS;
  INFO.cycle = { real: +end.toFixed(1), dayS, nightS, isNightS, dayShare: +(dayS / tot).toFixed(3), nightShare: +(nightS / tot).toFixed(3),
    minRate: minD, maxRate: maxD, maxJump: +maxJump.toFixed(4), backwards, clockBad, clockBack };
  ok('a full cycle takes 1320 s ± 2 % of real (simulated) time', end > 1320 * 0.98 && end < 1320 * 1.02, INFO.cycle);
  ok('bright day takes 68–72 % of the cycle', dayS / tot >= 0.68 && dayS / tot <= 0.72, INFO.cycle);
  ok('twilight + night take 28–32 %', nightS / tot >= 0.28 && nightS / tot <= 0.32, INFO.cycle);
  ok('real night (isNight) lasts at least 210 s', isNightS >= 210, isNightS);
  ok('time runs forward only, no jumps (rate changes < 6 % per second)', backwards === 0 && maxJump < 0.06 && minD > 0, INFO.cycle);
  ok('HUD clock text well-formed and never runs backwards', clockBad === 0 && clockBack === 0, INFO.cycle);
}

// ── HUD clock reads sensibly ─────────────────────────────────────────────────────────────────────────────────
{
  G.debug.setTime(0.5); step(8);
  const s = W.timeString(), hud = G.ui && G.ui._d && G.ui._d.clockText ? G.ui._d.clockText.textContent : s;
  INFO.clockNoon = [s, hud];
  ok('noon reads 12:00 in the HUD', /· 12:00$/.test(s) && hud === s, INFO.clockNoon);
  G.debug.setTime(0.75); step(8);
  INFO.clockSunset = W.timeString();
  ok('sunset reads 18:00', /· 18:00$/.test(INFO.clockSunset), INFO.clockSunset);
  // one real minute at noon is ≈ 42 game minutes, at midnight ≈ 2 game hours
  G.debug.setTime(0.5); step(1); const a0 = W.time; keep(); adv(60, 0.05); const noonMin = (W.time - a0) * 1440;
  G.debug.setTime(0.0); step(1); const b0 = W.time; keep(); adv(60, 0.05); const midMin = (W.time - b0) * 1440;
  INFO.gameMinutesPerRealMinute = { noon: +noonMin.toFixed(1), midnight: +midMin.toFixed(1) };
  ok('the sun crawls by day and hurries through the night', noonMin > 35 && noonMin < 50 && midMin > 100 && midMin < 2 * 60 + 10, INFO.gameMinutesPerRealMinute);
}

// ── sleeping: a real bed (placed in build mode, used with [E]) and the tavern (innkeeper dialog, button click) ─────
{
  const label = () => (P.interactTarget && P.interactTarget.label) || '';
  const settle = async () => { step(6); await frames(2); step(2); };
  G.debug.setTime(0.45); step(1);
  G.debug.unlockAll(); G.debug.give('wood', 60); G.debug.give('fiber', 40); G.debug.give('hide', 10); G.debug.give('stone', 20);
  const fs = flatSpot(['meadow', 'beach', 'forest'], W.spawnPoint, 0, 200, 8, 6) || { x: W.spawnPoint.x, z: W.spawnPoint.z };
  G.debug.tp(fs.x, fs.z); step(4); clearWild(100); keep();
  let bed = place('bed', P.pos.x, P.pos.z - 3), viaBuild = !!bed;
  if (!bed) {                                                    // placement is not under test here: fall back to a direct piece
    const B = G.building, n0 = B.pieces.length;
    B._addPiece('bed', P.pos.x, W.getHeight(P.pos.x, P.pos.z - 3), P.pos.z - 3, 0); G.events.emit('structuresChanged', B); step(2);
    bed = B.pieces.length > n0 ? B.pieces[B.pieces.length - 1] : null;
  }
  ok('a real bed stands in the world', !!bed && bed.id === 'bed', { viaBuild, fail: INFO.placeFail_bed });
  if (bed) {
    G.debug.tp(bed.pos.x + 1.5, bed.pos.z); step(4); keep();
    G.debug.setTime(0.9); step(2);
    const d0 = W.day, night0 = W.isNight(), lbl = label();
    key('KeyE'); step(2);
    INFO.bed = { viaBuild, lbl, night0, day: [d0, W.day], t: +W.time.toFixed(4), clock: W.timeString(), night: W.isNight() };
    ok('bed at night via [E]: wake up next morning (06:2x)', night0 && /Schlaf/.test(lbl) && W.day === d0 + 1 && W.time > 0.26 && W.time < 0.28 &&
      !W.isNight() && /· 06:2\d$/.test(W.timeString()), INFO.bed);
    // after waking, a long bright day lies ahead: still bright ten real minutes later
    clearWild(100); for (let i = 0; i < 10; i++) { keep(); adv(60, 0.05); }
    INFO.bed.after10min = W.timeString();
    ok('ten real minutes after waking it is still bright day', bright(W.time) && !W.isNight(), INFO.bed.after10min);
  }

  G.debug.silver(500);
  G.debug.village('inn'); step(3); clearWild(150); keep();
  const innLbl = label();
  key('KeyE'); await settle();
  const inDialog = G.ui && G.ui.modal === 'tavern';
  const sleepBtn = () => document.querySelector('#view-tavern button[data-act="tavern-sleep"]');
  G.debug.setTime(0.05); step(1);
  const d1 = W.day, s0 = G.craft.silver;
  { const b = sleepBtn(); if (b && !b.disabled) { b.click(); await settle(); } }
  INFO.tavern = { innLbl, inDialog, day: [d1, W.day], t: +W.time.toFixed(4), clock: W.timeString(), paid: s0 - G.craft.silver };
  ok('tavern sleep after midnight (dialog button): same calendar day, morning', inDialog && G.craft.silver < s0 && W.day === d1 &&
    W.time > 0.26 && W.time < 0.28 && !W.isNight(), INFO.tavern);
  G.debug.setTime(0.85); step(1);
  const d2 = W.day;
  { const b = sleepBtn(); if (b && !b.disabled) { b.click(); await settle(); } }
  ok('tavern sleep in the evening (dialog button): next morning', W.day === d2 + 1 && W.time > 0.26 && W.time < 0.28, { day: [d2, W.day], t: W.time });
  key('Escape'); step(2);
  if (G.ui && G.ui.modal) { const c = document.getElementById('ui-close'); if (c) c.click(); step(2); }
  ok('tavern dialog closed again', !G.state.menuOpen, { modal: G.ui && G.ui.modal });
}

// ── huge single steps: the clock never leaves [0, 1) and skips whole cycles exactly ─────────────────────────────
{
  G.debug.setTime(0.5); step(1);
  const L = W.cycleStats().length, d0 = W.day;
  W.update(5000);                                                // one giant frame (not reachable in play: dt ≤ LOOP_MAX_DT)
  const big = { t: W.time, day: W.day - d0 };
  G.debug.setTime(0.5); W.day = d0;
  W._advanceClock(2500); W._advanceClock(2500);
  const split = { t: W.time, day: W.day - d0 };
  G.debug.setTime(0.3); W.day = d0; W._advanceClock(L);
  const full = { t: W.time, day: W.day - d0 };
  G.debug.setTime(0.3); W.day = d0;
  for (let i = 0; i < 2640; i++) W._advanceClock(0.5);           // the same cycle in 0.5-s steps
  const fine = { t: W.time, day: W.day - d0 };
  INFO.bigStep = { big, split, full, fine };
  ok('update(5000): time stays in [0, 1), 4 midnights pass, same result as two half steps', big.t >= 0 && big.t < 1 && big.day === 4 &&
    split.day === 4 && Math.abs(big.t - split.t) < 1e-4, INFO.bigStep);
  ok('one cycle in a single call or in 0.5-s steps: same time of day, one day later', full.day === 1 && Math.abs(full.t - 0.3) < 1e-6 &&
    fine.day === 1 && Math.abs(fine.t - 0.3) < 1e-4, INFO.bigStep);
  W.day = d0; G.debug.setTime(0.45); step(2);
}

// ── save / load keeps the time of day ────────────────────────────────────────────────────────────────────────
{
  G.debug.setTime(0.6123); step(1);
  const t0 = W.time, d0 = W.day;
  G.save.save();
  G.debug.setTime(0.1); W.day = d0 + 5;
  const okLoad = G.save.load(); step(2);
  INFO.save = { okLoad, t: [t0, W.time], day: [d0, W.day] };
  ok('save / load keeps time and day', okLoad !== false && Math.abs(W.time - t0) < 0.0005 && W.day === d0, INFO.save);
  // the clock keeps its pace after loading
  const a = W.time; keep(); adv(10, 0.05);
  ok('after loading the clock runs at the day rate', Math.abs((W.time - a) / 10 / W.timeRate(a + (W.time - a) / 2) - 1) < 0.01, W.time - a);
}

// ── screenshots ──────────────────────────────────────────────────────────────────────────────────────────────
G.debug.setTime(0.5); keep(); step(6); await shot('g1-noon');
G.debug.setTime(0.0); keep(); step(6); await shot('g1-night');
G.debug.setTime(0.45); step(2);
return done();
