// G4 — v4 saves (§21.2, §21.3, §21.14 g4): save slots in the pause menu, JSON export / import (API + the real file
// picker path), strict validation with German reasons, per-machine settings (mouse sensitivity, sound) outside the save.
adv(1);
const S = G.save, U = G.ui, C = G.craft, B = G.building, LS = window.localStorage;
const r2 = (v) => Math.round(v * 100) / 100;
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));
const hidden = (el) => !el || el.classList.contains('ui-hidden') || getComputedStyle(el).display === 'none';
const row = (i) => $('#pause-slots-list .save-slot[data-slot="' + i + '"]');
const rowBtn = (i, act) => { const r = row(i); return r ? r.querySelector('button[data-act="' + act + '"]') : null; };
const clickRow = (i, act) => { const b = rowBtn(i, act); if (!b) return false; b.click(); step(1); return true; };
const status = () => { const el = $('#pause-status'); return { text: el ? el.textContent : null, bad: !!el && el.classList.contains('bad') }; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shotS = async (name) => { await sleep(600); await shot(name); };        // after the 'modal-in' fade of the pause panel
const setSilver = (n) => { G.debug.silver(n - C.silver); return C.silver; };
const levelTo = (n) => { if (C.level < n) G.debug.levelUp(n - C.level); return C.level; };
const SAVE_KEYS = ['player', 'inv', 'craft', 'world', 'creatures', 'building', 'boats', 'audio', 'minimap'];   // LOOP_SAVE_KEYS (§21.13)
const LOADED = { n: 0 };
G.events.on('loaded', () => { LOADED.n++; });
const openSlots = () => { if (!U.pauseOpen) key('Escape'); if (U._pauseWhich !== 'slots') domClick('#pause-saves'); return U.pauseOpen && !hidden($('#pause-slots')); };
const closePause = () => { if (U.pauseOpen) domClick('#pause-resume'); step(2); };
for (const k of ['valkrym_slot_1', 'valkrym_slot_2', 'valkrym_slot_3', 'valkrym_settings_v1']) LS.removeItem(k);

// ── 0. SaveFormat.slotKey: SaveFormat lives in the game's module scope (not on window) → checked through the storage
//       keys G.save reads / writes (slot 0 = 'valkrym_save_v1', 1..3 = 'valkrym_slot_n', others = none), see also §14.
ok('slot index out of range → slotInfo null (slotKey(4) / slotKey(-1) / 1.5 = null)', S.slotInfo(4) === null && S.slotInfo(-1) === null && S.slotInfo(1.5) === null);

// ── 1. stage: flat spot, level 5, 345 silver, a chest with items ───────────────────────────────────────────
G.debug.setTime(0.45);
G.debug.unlockAll();
const sp = G.world.spawnPoint;
const spot = flatSpot(['meadow', 'beach'], { x: sp.x, z: sp.z - 30 }, 0, 200, 10, 6);
INFO.spot = spot && { x: r2(spot.x), z: r2(spot.z) };
G.debug.tp(spot.x, spot.z); step(3); clearWild(120);
for (const [id, n] of [['wood', 80], ['stone', 60], ['fiber', 40], ['hide', 10], ['flint', 10]]) G.debug.give(id, n);
P.attr.carry = 50000;
const chest = place('chest', spot.x + 2.5, spot.z + 2.5);
ok('stage: chest placed through build mode', !!chest && !!chest.inv, INFO.placeFail_chest);
if (chest) { chest.inv.add('iron_ingot', 7); chest.inv.add('wolf_pelt', 3); }
levelTo(5); setSilver(345);
G.debug.heal(); clearWild(120); step(3);
ok('stage: level 5, 345 Hacksilber', C.level === 5 && C.silver === 345, { level: C.level, silver: C.silver });

// ── 2. pause → „Spielstände & Dateien“: 4 rows, slots 1..3 empty ───────────────────────────────────────────
key('Escape');
ok('Escape opens the pause menu', U.pauseOpen && G.state.paused, { pauseOpen: U.pauseOpen, paused: G.state.paused });
ok('pause main: button „Spielstände & Dateien“ after „Laden“', (() => { const b = $('#pause-saves'), l = $('#pause-load'); return !!b && b.textContent.trim() === 'Spielstände & Dateien' && !!l && (l.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING); })(), $('#pause-saves') && $('#pause-saves').textContent);
ok('pause main: sensitivity row (label, slider 30..250, „1,00×“)', (() => { const s = $('#pause-sens'), n = $('#pause-sens-n'), l = $('label[for="pause-sens"]'); return !!s && s.min === '30' && s.max === '250' && !!n && n.textContent === '1,00×' && !!l && l.textContent === 'Mausempfindlichkeit'; })(),
  { val: $('#pause-sens') && $('#pause-sens').value, n: $('#pause-sens-n') && $('#pause-sens-n').textContent });
await shotS('g4-pause-main');
domClick('#pause-saves');
{
  const rows = $$('#pause-slots-list .save-slot');
  INFO.rows0 = rows.map((r) => ({ slot: r.dataset.slot, cls: r.className, info: (r.querySelector('.ss-info') || {}).textContent, btns: Array.from(r.querySelectorAll('button')).map((b) => b.dataset.act + (b.disabled ? ':off' : '')) }));
  ok('slots view shown (main hidden, title „Spielstände“)', !hidden($('#pause-slots')) && hidden($('#pause-main')) && $('#pause-title').textContent === 'Spielstände', { title: $('#pause-title').textContent });
  ok('4 rows .save-slot[data-slot=0..3]', rows.length === 4 && rows.map((r) => r.dataset.slot).join() === '0,1,2,3', INFO.rows0);
  ok('row 0 = „Automatische Sicherung“ without save / delete buttons', /Automatische Sicherung/.test(row(0).textContent) && !rowBtn(0, 'slot-save') && !rowBtn(0, 'slot-delete') && !!rowBtn(0, 'slot-load'), INFO.rows0[0]);
  ok('rows 1..3 = „Slot n“', [1, 2, 3].every((i) => new RegExp('Slot ' + i).test(row(i).querySelector('.ss-name').textContent)), INFO.rows0.map((r) => r.info));
  ok('slots 1..3 empty: „Leer“, Laden + Löschen disabled, Speichern enabled', [1, 2, 3].every((i) => row(i).querySelector('.ss-info').textContent === 'Leer' && rowBtn(i, 'slot-load').disabled && rowBtn(i, 'slot-delete').disabled && !rowBtn(i, 'slot-save').disabled), INFO.rows0);
  ok('debug.slots(): slots 1..3 null', (() => { const s = G.debug.slots(); return s.length === 4 && s[1] === null && s[2] === null && s[3] === null; })(), G.debug.slots());
  ok('slot keys: nothing stored under valkrym_slot_1..3', [1, 2, 3].every((i) => LS.getItem('valkrym_slot_' + i) === null));
}
await shotS('g4-slots-empty');

// ── 3. save into slot 1 through the button ─────────────────────────────────────────────────────────────────
const saved = { level: C.level, silver: C.silver, pos: { x: P.pos.x, y: P.pos.y, z: P.pos.z }, stone: G.inv.count('stone'), wood: G.inv.count('wood'),
  pieces: B.pieces.length, chestUid: chest && chest.uid, day: G.world.day };
clickRow(1, 'slot-save');
{
  const raw = LS.getItem('valkrym_slot_1');
  let d = null; try { d = JSON.parse(raw); } catch (e) { d = null; }
  INFO.slot1 = d && { v: d.v, t: d.t, play: d.play, keys: Object.keys(d), level: d.craft && d.craft.level, silver: d.craft && d.craft.silver };
  ok('slot-save 1 → valkrym_slot_1 written (parsable save, all sections)', !!d && d.v === 1 && SAVE_KEYS.every((k) => k in d) && d.craft.level === 5 && d.craft.silver === 345, INFO.slot1);
  const info = row(1).querySelector('.ss-info').textContent, time = row(1).querySelector('.ss-time').textContent;
  INFO.row1 = { info, time, status: status() };
  ok('row 1 shows „Stufe 5“, „3 Goldmünzen 45 Hacksilber“ and the day', /Stufe 5/.test(info) && /3 Goldmünzen 45 Hacksilber/.test(info) && new RegExp('Tag ' + saved.day + '\\b').test(info), INFO.row1);
  ok('row 1 shows the save time (dd.mm.yy, hh:mm)', /\d{2}\.\d{2}\.\d{2}, \d{2}:\d{2}/.test(time), INFO.row1);
  ok('row 1 now: Laden + Löschen enabled', !rowBtn(1, 'slot-load').disabled && !rowBtn(1, 'slot-delete').disabled);
  ok('status „In Slot 1 gespeichert.“, pause stays open', /In Slot 1 gespeichert/.test(status().text) && !status().bad && U.pauseOpen, status());
  ok('notify „In Slot 1 gespeichert“', noted(/^In Slot 1 gespeichert$/), NOTES.slice(-3).map((n) => n.t));
  const si = S.slotInfo(1);
  ok('slotInfo(1) = { level 5, silver 345, gold 3, day }', !!si && si.level === 5 && si.silver === 345 && si.gold === 3 && si.day === saved.day && si.t > Date.now() - 60000, si);
}
await shotS('g4-slots-saved');
closePause();
ok('resume closes the pause', !U.pauseOpen && !G.state.paused);

// ── 4. mutate (level, silver, inventory, position, pieces, chest) → load slot 1 restores everything ───────────
levelTo(8); setSilver(1234);
G.inv.remove('stone', 25); G.debug.give('wood', 40);
const extra = place('campfire', spot.x - 2.5, spot.z + 2.5);
INFO.extraPiece = !!extra || INFO.placeFail_campfire;
if (chest) { chest.inv.remove('iron_ingot', 7); chest.inv.add('stone', 5); }
G.debug.tp(spot.x + 70, spot.z + 40); step(3);
S.save({ silent: true });
const mutated = { level: C.level, silver: C.silver, pieces: B.pieces.length, pos: { x: r2(P.pos.x), z: r2(P.pos.z) } };
INFO.mutated = mutated;
ok('mutation applied (level 8, 1234 silver, moved > 50 m, extra piece)', C.level === 8 && C.silver === 1234 && dist2(P.pos, saved.pos) > 50 && B.pieces.length === saved.pieces + (extra ? 1 : 0), mutated);
ok('autosave holds the mutated state (level 8)', (() => { const s = S.slotInfo(0); return !!s && s.level === 8; })(), S.slotInfo(0));
{
  const n0 = LOADED.n;
  openSlots();
  clickRow(1, 'slot-load');
  step(3);
  const ch = B.pieces.find((p) => p.id === 'chest' && p.uid === saved.chestUid);
  INFO.afterLoad1 = { level: C.level, silver: C.silver, stone: G.inv.count('stone'), wood: G.inv.count('wood'), pieces: B.pieces.length, dPos: r2(Math.hypot(P.pos.x - saved.pos.x, P.pos.z - saved.pos.z)),
    chest: ch ? { iron: ch.inv.count('iron_ingot'), pelt: ch.inv.count('wolf_pelt'), stone: ch.inv.count('stone') } : null, pause: U.pauseOpen, paused: G.state.paused, loaded: LOADED.n - n0, auto: S.slotInfo(0) };
  ok('slot-load 1: level 5 and 345 silver back', C.level === 5 && C.silver === 345, INFO.afterLoad1);
  ok('slot-load 1: inventory back (stone, wood)', G.inv.count('stone') === saved.stone && G.inv.count('wood') === saved.wood, INFO.afterLoad1);
  ok('slot-load 1: position within 1 m', Math.hypot(P.pos.x - saved.pos.x, P.pos.z - saved.pos.z) < 1 && Math.abs(P.pos.y - saved.pos.y) < 1, INFO.afterLoad1);
  ok('slot-load 1: pieces back (campfire gone)', B.pieces.length === saved.pieces && !B.pieces.some((p) => p.id === 'campfire'), INFO.afterLoad1);
  ok('slot-load 1: chest contents back (7 Eisenbarren, 3 Wolfspelze, no stone)', !!ch && ch.inv.count('iron_ingot') === 7 && ch.inv.count('wolf_pelt') === 3 && ch.inv.count('stone') === 0, INFO.afterLoad1.chest);
  ok('slot-load 1: pause closed', !U.pauseOpen && !G.state.paused && !G.state.menuOpen, INFO.afterLoad1);
  ok('slot-load 1: exactly one „loaded“ event', LOADED.n - n0 === 1, LOADED.n - n0);
  ok('slot-load 1: autosave rewritten (level 5, 345 silver)', !!INFO.afterLoad1.auto && INFO.afterLoad1.auto.level === 5 && INFO.afterLoad1.auto.silver === 345, INFO.afterLoad1.auto);
  ok('notify „Slot 1 geladen“', noted(/^Slot 1 geladen$/), NOTES.slice(-3).map((n) => n.t));
  adv(0.5);
  ok('game runs after the load (no death screen, no menu)', !P.dead && !G.state.paused && !G.state.menuOpen);
}

// ── 5. overwrite and delete need a second click; arms reset on a view change ────────────────────────────────
levelTo(6);
{
  openSlots();
  clickRow(1, 'slot-save');
  const armTxt = rowBtn(1, 'slot-save').textContent;
  INFO.overwrite1 = { armTxt, slot1: S.slotInfo(1), status: status() };
  ok('overwrite: first click only arms („Überschreiben?“), slot 1 unchanged (level 5)', armTxt === 'Überschreiben?' && S.slotInfo(1).level === 5, INFO.overwrite1);
  await shotS('g4-slots-overwrite-armed');
  domClick('#pause-slots-back'); domClick('#pause-saves');
  ok('arm reset after leaving the view („Speichern“ again)', rowBtn(1, 'slot-save').textContent === 'Speichern', rowBtn(1, 'slot-save').textContent);
  clickRow(1, 'slot-save');
  clickRow(1, 'slot-save');
  ok('overwrite: second click saves (slot 1 level 6)', S.slotInfo(1).level === 6 && /Stufe 6/.test(row(1).querySelector('.ss-info').textContent), S.slotInfo(1));
  clickRow(1, 'slot-delete');
  const delTxt = rowBtn(1, 'slot-delete').textContent;
  ok('delete: first click only arms („Wirklich löschen?“), slot 1 still there', delTxt === 'Wirklich löschen?' && LS.getItem('valkrym_slot_1') !== null && status().bad, { delTxt, status: status() });
  key('Escape');
  ok('Escape in the slots view steps back to the main view (pause stays)', U.pauseOpen && U._pauseWhich === 'main' && !hidden($('#pause-main')), { which: U._pauseWhich });
  domClick('#pause-saves');
  ok('delete arm reset after Escape', rowBtn(1, 'slot-delete').textContent === 'Löschen');
  clickRow(1, 'slot-delete'); clickRow(1, 'slot-delete');
  ok('delete: second click empties slot 1 (storage, row „Leer“, Laden disabled)', LS.getItem('valkrym_slot_1') === null && S.slotInfo(1) === null && row(1).querySelector('.ss-info').textContent === 'Leer' && rowBtn(1, 'slot-load').disabled, status());
  ok('notify „Slot 1 gelöscht“', noted(/^Slot 1 gelöscht$/));
  ok('API: loadSlot(1) of the empty slot → false + „Slot 1 ist leer“ warn', S.loadSlot(1) === false && NOTES.some((n) => n.t === 'Slot 1 ist leer' && n.k === 'warn'));
  ok('API: deleteSlot(0) and saveSlot(0) refused (autosave is not a manual slot)', S.deleteSlot(0) === false && S.saveSlot(0) === false && S.slotInfo(0) !== null);
  closePause();
}

// ── 6. exportText(): wrapper + every section ───────────────────────────────────────────────────────────────
const tame0 = G.debug.tame('wolf', 4, 0);
step(3);
{
  const t0 = Date.now();
  const text = S.exportText();
  let w = null; try { w = JSON.parse(text); } catch (e) { w = null; }
  const d = w && w.data;
  INFO.export = w && { format: w.format, version: w.version, game: w.game, exported: w.exported, keys: d && Object.keys(d), len: text.length };
  ok('exportText: wrapper { format valkrym-save, version 1, game VALKRYM, exported ISO now }', !!w && w.format === 'valkrym-save' && w.version === 1 && w.game === 'VALKRYM' &&
    typeof w.exported === 'string' && Math.abs(Date.parse(w.exported) - t0) < 60000, INFO.export);
  ok('exportText: data has every save section incl. minimap', !!d && SAVE_KEYS.every((k) => d[k] !== undefined && d[k] !== null), INFO.export);
  let fogLen = -1; try { fogLen = atob(d.minimap.fog).length; } catch (e) { fogLen = -1; }
  ok('exportText: minimap = { v 1, n 256, fog base64 of 8192 bytes }', !!d && d.minimap && d.minimap.v === 1 && d.minimap.n === 256 && fogLen === 8192, { v: d && d.minimap && d.minimap.v, n: d && d.minimap && d.minimap.n, fogLen });
  ok('exportText: wallet + level + tamed wolf inside', !!d && d.craft.silver === C.silver && d.craft.level === C.level && JSON.stringify(d.creatures).indexOf('"wolf"') >= 0, { silver: d && d.craft.silver, level: d && d.craft.level });
  ok('exportText: no sensitivity / settings inside the save', text.indexOf('"sens"') < 0);
}

// ── 7. #pause-export: download valkrym-save.json (stubbed object URL + anchor click) ────────────────────────
{
  const rec = { blobs: [], urls: [], revoked: [], clicks: [] };
  const oCreate = URL.createObjectURL, oRevoke = URL.revokeObjectURL, oClick = HTMLAnchorElement.prototype.click;
  URL.createObjectURL = function (b) { rec.blobs.push(b); const u = oCreate.call(URL, b); rec.urls.push(u); return u; };
  URL.revokeObjectURL = function (u) { rec.revoked.push(u); return oRevoke.call(URL, u); };
  HTMLAnchorElement.prototype.click = function () { rec.clicks.push({ download: this.download, href: this.href, inDoc: document.body.contains(this) }); };
  try {
    openSlots();
    domClick('#pause-export');
    const blob = rec.blobs[0];
    const txt = blob ? await blob.text() : '';
    let w = null; try { w = JSON.parse(txt); } catch (e) { w = null; }
    INFO.download = { clicks: rec.clicks, type: blob && blob.type, size: blob && blob.size, status: status(), anchorsLeft: $$('a[download]').length };
    ok('#pause-export: one anchor click with download="valkrym-save.json" and the object URL', rec.clicks.length === 1 && rec.clicks[0].download === 'valkrym-save.json' && rec.clicks[0].href === rec.urls[0] && rec.clicks[0].inDoc, INFO.download);
    ok('#pause-export: Blob application/json holding the wrapped save', !!blob && blob.type === 'application/json' && !!w && w.format === 'valkrym-save' && w.data && w.data.craft.level === C.level, INFO.download);
    ok('#pause-export: temporary anchor removed, status names the file', $$('a[download]').length === 0 && /valkrym-save\.json/.test(status().text) && !status().bad, INFO.download);
    await sleep(1700);
    ok('#pause-export: object URL revoked afterwards', rec.revoked.length === 1 && rec.revoked[0] === rec.urls[0], rec.revoked);
  } finally {
    URL.createObjectURL = oCreate; URL.revokeObjectURL = oRevoke; HTMLAnchorElement.prototype.click = oClick;
  }
  closePause();
}

// ── 8. import roundtrip (API) restores the state and writes the autosave ─────────────────────────────────────
const snap = () => ({ level: C.level, silver: C.silver, x: r2(P.pos.x), z: r2(P.pos.z), inv: JSON.stringify(G.inv.serialize()), pieces: B.pieces.length,
  tamed: G.creatures.tamedList().length, auto: LS.getItem('valkrym_save_v1') });
let EXPORT = null;
{
  levelTo(7); setSilver(777); G.debug.tp(spot.x - 20, spot.z + 10); step(3);
  EXPORT = S.exportText();
  const s0 = snap();
  levelTo(9); setSilver(50); G.inv.remove('wood', 30); G.debug.tp(spot.x + 60, spot.z - 30); step(3);
  G.debug.tame('boar', 3, 2); step(2);
  const n0 = LOADED.n;
  const r = S.importText(EXPORT);
  step(3);
  const s1 = snap();
  let auto = null; try { auto = JSON.parse(s1.auto); } catch (e) { auto = null; }
  INFO.importRT = { r, before: Object.assign({}, s0, { inv: undefined, auto: undefined }), after: Object.assign({}, s1, { inv: undefined, auto: undefined }), loaded: LOADED.n - n0 };
  ok('importText(export) → { ok:true, pending:false }', !!r && r.ok === true && !r.pending, r);
  ok('import: level 7, 777 silver, inventory, tamed count and pieces restored', s1.level === 7 && s1.silver === 777 && s1.inv === s0.inv && s1.tamed === s0.tamed && s1.pieces === s0.pieces, INFO.importRT);
  ok('import: position within 1 m', Math.hypot(s1.x - s0.x, s1.z - s0.z) < 1, INFO.importRT);
  ok('import: one „loaded“ event', LOADED.n - n0 === 1, LOADED.n - n0);
  ok('import: autosave now holds the imported state', !!auto && auto.craft.level === 7 && auto.craft.silver === 777, auto && { level: auto.craft.level, silver: auto.craft.silver });
  ok('import: no menu / pause left open', !G.state.menuOpen && !G.state.paused);
}
{
  // a bare save object (no wrapper) is accepted
  const bare = JSON.parse(EXPORT).data;
  bare.craft.silver = 456;
  setSilver(10);
  const r = S.importText(JSON.stringify(bare));
  step(2);
  ok('bare save object accepted (silver 456)', !!r && r.ok === true && C.silver === 456, { r, silver: C.silver });
  // tolerant extras (§21.15): leading BOM, null optional section
  const bom = JSON.parse(EXPORT); bom.data.boats = null; bom.data.craft.silver = 321;
  const r2_ = S.importText('﻿' + JSON.stringify(bom));
  step(2);
  ok('BOM + null optional section accepted (silver 321)', !!r2_ && r2_.ok === true && C.silver === 321, { r: r2_, silver: C.silver });
}

// ── 9. invalid inputs: refused with the German reason, nothing touched, no „loaded“ ──────────────────────────
{
  const W = JSON.parse(EXPORT);
  const mk = (f) => { const o = JSON.parse(EXPORT); f(o); return JSON.stringify(o); };
  const big = '{"format":"valkrym-save","pad":"' + 'x'.repeat(8 * 1024 * 1024) + '"}';
  const cases = [
    ['empty string', '', 'Die Datei ist leer.'],
    ['whitespace only', '   \n ', 'Die Datei ist leer.'],
    ['non-string (null)', null, 'Die Datei ist leer.'],
    ['broken JSON', '{"format":"valkrym-save", "data": {', 'Die Datei ist kein gültiger Spielstand (JSON fehlerhaft).'],
    ['array []', '[]', 'Die Datei enthält keinen VALKRYM-Spielstand.'],
    ['number', '42', 'Die Datei enthält keinen VALKRYM-Spielstand.'],
    ['JSON null', 'null', 'Die Datei enthält keinen VALKRYM-Spielstand.'],
    ['wrong format', mk((o) => { o.format = 'other-game-save'; }), 'Unbekanntes Dateiformat – erwartet wird ein VALKRYM-Spielstand (.json).'],
    ['wrapper version 2', mk((o) => { o.version = 2; }), 'Dieser Spielstand stammt aus einer neueren VALKRYM-Version.'],
    ['data.v 2', mk((o) => { o.data.v = 2; }), 'Dieser Spielstand stammt aus einer neueren VALKRYM-Version.'],
    ['wrapper data not an object', mk((o) => { o.data = [1, 2]; }), 'Die Datei enthält keinen VALKRYM-Spielstand.'],
    ['missing world', mk((o) => { delete o.data.world; }), 'Der Spielstand ist unvollständig: „world“ fehlt.'],
    ['player null', mk((o) => { o.data.player = null; }), 'Der Spielstand ist unvollständig: „player“ fehlt.'],
    ['inv as object', mk((o) => { o.data.inv = { a: 1 }; }), 'Der Spielstand ist beschädigt: „inv“ hat ein ungültiges Format.'],
    ['creatures as array', mk((o) => { o.data.creatures = []; }), 'Der Spielstand ist beschädigt: „creatures“ hat ein ungültiges Format.'],
    ['minimap as string', mk((o) => { o.data.minimap = 'fog'; }), 'Der Spielstand ist beschädigt: „minimap“ hat ein ungültiges Format.'],
    ['player.pos with NaN', mk((o) => { o.data.player.pos = [1, 'a', 3]; }), 'Der Spielstand ist beschädigt: „player.pos“ hat ein ungültiges Format.'],
    ['craft.level string', mk((o) => { o.data.craft.level = 'zehn'; }), 'Der Spielstand ist beschädigt: „craft.level“ hat ein ungültiges Format.'],
    ['> 8 MB', big, 'Die Datei ist zu groß (höchstens 8 MB).'],
  ];
  INFO.bigLen = big.length;
  void W;
  const before = snap(), n0 = LOADED.n, notes0 = NOTES.length;
  const res = [];
  for (const [name, text, want] of cases) {
    let r = null, threw = null;
    try { r = S.importText(text); } catch (e) { threw = String(e && e.message); }
    step(1);
    res.push({ name, ok: !!r && r.ok === false && r.reason === want && !threw, got: r ? r.reason : threw });
  }
  const after = snap();
  INFO.invalid = res.filter((x) => !x.ok);
  ok('invalid inputs: all refused with the exact German reason (' + cases.length + ' cases)', res.every((x) => x.ok), INFO.invalid);
  ok('invalid inputs: state snapshot identical (level, silver, pos, inventory, pieces, tamed, autosave)', JSON.stringify(before) === JSON.stringify(after),
    { before: Object.assign({}, before, { inv: before.inv.length, auto: before.auto && before.auto.length }), after: Object.assign({}, after, { inv: after.inv.length, auto: after.auto && after.auto.length }) });
  ok('invalid inputs: no „loaded“ event, no success notify', LOADED.n === n0 && !NOTES.slice(notes0).some((n) => /geladen/.test(n.t)), { loaded: LOADED.n - n0, notes: NOTES.slice(notes0).map((n) => n.t) });
}

// ── 10. import through the shared <input id="save-file"> (DataTransfer File, real FileReader) ────────────────
const fileInput = $('#save-file');
const pickVia = async (btnSel, file) => {
  let picks = 0;
  fileInput.click = () => { picks++; };                 // no real OS dialog in headless Chromium
  try { domClick(btnSel); } finally { delete fileInput.click; }
  const dt = new DataTransfer(); dt.items.add(file);
  fileInput.files = dt.files;
  fileInput.dispatchEvent(new Event('change', { bubbles: true }));
  return picks;
};
const waitFor = async (pred, ms = 3000) => { const t0 = performance.now(); while (performance.now() - t0 < ms) { if (pred()) return true; await sleep(40); step(1); } return pred(); };
ok('#save-file: one hidden file input with accept .json', !!fileInput && fileInput.type === 'file' && /\.json/.test(fileInput.accept) && hidden(fileInput), fileInput && fileInput.accept);
{
  // a broken file → the reason in red in #pause-status, nothing changes
  openSlots();
  const before = snap(), n0 = LOADED.n;
  const picks = await pickVia('#pause-import', new File(['{"format":"valkrym-save","data":{'], 'kaputt.json', { type: 'application/json' }));
  const got = await waitFor(() => /JSON fehlerhaft/.test(status().text));
  INFO.fileBad = { picks, status: status(), value: fileInput.value };
  ok('#pause-import opens the picker (one synchronous click on #save-file)', picks === 1, INFO.fileBad);
  ok('broken file: reason shown red in #pause-status, pause stays open', got && status().bad && status().text === 'Die Datei ist kein gültiger Spielstand (JSON fehlerhaft).' && U.pauseOpen, INFO.fileBad);
  ok('broken file: state unchanged, no „loaded“', JSON.stringify(snap()) === JSON.stringify(before) && LOADED.n === n0);
  ok('file input reset (value empty, not focused)', fileInput.value === '' && document.activeElement !== fileInput, { value: fileInput.value });
  await shotS('g4-import-error');
  // a wrong-format file
  await pickVia('#pause-import', new File([JSON.stringify({ format: 'zip', data: {} })], 'x.json', { type: 'application/json' }));
  ok('wrong-format file: „Unbekanntes Dateiformat …“ in #pause-status', await waitFor(() => /Unbekanntes Dateiformat/.test(status().text)) && status().bad, status());
  // > 8 MB file → refused without reading
  const bigF = new File([new Uint8Array(8 * 1024 * 1024 + 16).fill(32)], 'riesig.json', { type: 'application/json' });
  await pickVia('#pause-import', bigF);
  step(1);
  ok('> 8 MB file: „Die Datei ist zu groß (höchstens 8 MB).“ at once', status().text === 'Die Datei ist zu groß (höchstens 8 MB).' && status().bad && LOADED.n === n0, status());
  // a valid file → loaded, pause closed
  levelTo(10); setSilver(5);
  const n1 = LOADED.n;
  await pickVia('#pause-import', new File([EXPORT], 'valkrym-save.json', { type: 'application/json' }));
  const done1 = await waitFor(() => LOADED.n > n1);
  step(2);
  INFO.fileGood = { done1, level: C.level, silver: C.silver, pause: U.pauseOpen, status: status() };
  ok('valid file via #save-file: state restored (level 7, 777 silver), pause closed', done1 && C.level === 7 && C.silver === 777 && !U.pauseOpen && !G.state.paused, INFO.fileGood);
  ok('valid file: notify „Spielstand aus Datei geladen“', noted(/^Spielstand aus Datei geladen$/), NOTES.slice(-3).map((n) => n.t));
}

// ── 11. loadSlot with a modal open closes it first ───────────────────────────────────────────────────────────
{
  ok('API saveSlot(2) → true', S.saveSlot(2) === true && !!S.slotInfo(2));
  key('Tab');
  const opened = U.modal;
  const n0 = LOADED.n;
  const r = S.loadSlot(2);
  step(2);
  INFO.modalLoad = { opened, r, modal: U.modal, menuOpen: G.state.menuOpen, loaded: LOADED.n - n0 };
  ok('loadSlot(2) with the inventory open: loads and closes the panel', !!opened && r === true && U.modal === null && !G.state.menuOpen && LOADED.n - n0 === 1, INFO.modalLoad);
}

// ── 12. sensitivity slider: 200 → 2.0, stored per machine, doubles the camera yaw per mouseDX, not in saves ────
const yawPer = (dx) => {
  closePause(); G.debug.heal(); step(2);
  P.camYaw = 0.5; step(1);
  const y0 = P.camYaw;
  G.input.mouseDX = dx; G.input.mouseDY = 0;
  step(1);
  let d = P.camYaw - y0; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
  return d;
};
const setSlider = (sel, v) => { const el = $(sel); el.value = String(v); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); step(1); };
{
  key('Escape');
  setSlider('#pause-sens', 100);
  const d1 = yawPer(40);
  key('Escape');
  setSlider('#pause-sens', 200);
  let rec = null; try { rec = JSON.parse(LS.getItem('valkrym_settings_v1')); } catch (e) { rec = null; }
  INFO.sens = { sens: G.input.sensitivity, label: $('#pause-sens-n').textContent, rec, focused: document.activeElement && document.activeElement.id };
  ok('slider 200 → G.input.sensitivity 2, label „2,00×“', G.input.sensitivity === 2 && $('#pause-sens-n').textContent === '2,00×', INFO.sens);
  ok('stored in valkrym_settings_v1 { v 1, sens 2, volume, muted }', !!rec && rec.v === 1 && rec.sens === 2 && typeof rec.volume === 'number' && typeof rec.muted === 'boolean', rec);
  ok('slider blurred after change (Escape keeps working)', document.activeElement !== $('#pause-sens'));
  const d2 = yawPer(40);
  INFO.sensYaw = { d1: +d1.toFixed(5), d2: +d2.toFixed(5), ratio: +(d2 / d1).toFixed(4) };
  ok('camera yaw change for mouseDX 40 doubles (ratio 2 ± 1 %)', Math.abs(d1) > 1e-4 && Math.abs(d2 / d1 - 2) < 0.02, INFO.sensYaw);
  const txt = S.exportText();
  ok('sensitivity not part of the save (export, slot)', txt.indexOf('"sens"') < 0 && (LS.getItem('valkrym_slot_2') || '').indexOf('"sens"') < 0);
  S.loadSlot(2); step(2);
  ok('loading a slot keeps the sensitivity (2)', G.input.sensitivity === 2, G.input.sensitivity);
  key('Escape');
  ok('pause shows the stored value after reopen (200 / „2,00×“)', $('#pause-sens').value === '200' && $('#pause-sens-n').textContent === '2,00×', { v: $('#pause-sens').value, n: $('#pause-sens-n').textContent });
  setSlider('#pause-sens', 30);
  ok('slider 30 → 0.3 (lower bound)', Math.abs(G.input.sensitivity - 0.3) < 1e-9, G.input.sensitivity);
  setSlider('#pause-sens', 100);
  closePause();
}

// ── 13. slot load keeps the current mute / volume ────────────────────────────────────────────────────────────
{
  const a = G.audio;
  if (a.muted) key('KeyK');
  key('Escape'); setSlider('#pause-volume', 80); closePause();
  ok('API saveSlot(3) with sound on at 80 %', S.saveSlot(3) === true && !a.muted && Math.abs(a.volume - 0.8) < 1e-6, { muted: a.muted, vol: a.volume });
  key('KeyK');
  key('Escape'); setSlider('#pause-volume', 35);
  let rec = null; try { rec = JSON.parse(LS.getItem('valkrym_settings_v1')); } catch (e) { rec = null; }
  ok('K mutes, volume slider 35 → settings record { muted true, volume 0.35 }', a.muted === true && Math.abs(a.volume - 0.35) < 1e-6 && !!rec && rec.muted === true && Math.abs(rec.volume - 0.35) < 1e-6, { muted: a.muted, vol: a.volume, rec });
  openSlots();
  clickRow(3, 'slot-load');
  step(2);
  INFO.soundAfterSlot = { muted: a.muted, vol: a.volume, pause: U.pauseOpen };
  ok('slot-load 3 keeps mute + 35 % volume (slot holds sound on / 80 %)', a.muted === true && Math.abs(a.volume - 0.35) < 1e-6 && !U.pauseOpen, INFO.soundAfterSlot);
  key('KeyK');
  key('Escape'); setSlider('#pause-volume', 80); closePause();
  ok('sound restored (unmuted, 80 %)', a.muted === false && Math.abs(a.volume - 0.8) < 1e-6, { muted: a.muted, vol: a.volume });
}

// ── 14. final pause slots view with three entries (visual) ──────────────────────────────────────────────────
{
  S.saveSlot(1);
  openSlots();
  const infos = [0, 1, 2, 3].map((i) => row(i).querySelector('.ss-info').textContent);
  INFO.finalRows = infos;
  ok('final view: all four rows filled', infos.every((t) => /^Tag \d+ · Stufe \d+ · /.test(t)), infos);
  // slotKey mapping as seen in storage: every manual slot under valkrym_slot_n, the autosave under valkrym_save_v1, nothing else
  const keys = []; for (let i = 0; i < LS.length; i++) keys.push(LS.key(i));
  INFO.storageKeys = keys.sort();
  const sameLevel = (k, i) => { try { return JSON.parse(LS.getItem(k)).craft.level === S.slotInfo(i).level; } catch (e) { return false; } };
  ok('slotKey(0..3) = valkrym_save_v1, valkrym_slot_1..3 (storage keys match slotInfo)', ['valkrym_save_v1', 'valkrym_slot_1', 'valkrym_slot_2', 'valkrym_slot_3'].every((k, i) => sameLevel(k, i)) &&
    keys.filter((k) => /^valkrym_/.test(k) && k !== 'valkrym_save_prev').sort().join() === ['valkrym_save_v1', 'valkrym_settings_v1', 'valkrym_slot_1', 'valkrym_slot_2', 'valkrym_slot_3'].join(), INFO.storageKeys);
  await shotS('g4-slots-full');
  closePause();
}

// ── 15. title screen (§21.3): slot list + import button sit right after .st-buttons; the title-mode API paths ──────
{
  const sb = $('.st-buttons'), ss = $('#start-slots'), si = $('#start-import');
  ok('title: #start-slots directly after .st-buttons (not inside), with #start-import „Spielstand aus Datei laden (.json)“',
    !!sb && !!ss && sb.nextElementSibling === ss && !sb.contains(ss) && !!si && ss.contains(si) && si.textContent.trim() === 'Spielstand aus Datei laden (.json)', { next: sb && sb.nextElementSibling && sb.nextElementSibling.id, imp: si && si.textContent });
  ok('title legend shows K (Ton), M (Karte), H (Elementar)', (() => { const t = ($('#start-screen') || document.body).textContent; return /K\s*Ton/.test(t) && /M\s*Karte/.test(t) && /H\s*Elementar/.test(t); })());
  // title-mode semantics without a page reload: G.state.started is lowered for the two synchronous API calls only
  S.save({ silent: true });
  const autoBefore = LS.getItem('valkrym_save_v1'), lvl = C.level, n0 = LOADED.n;
  const bare = JSON.parse(EXPORT).data; bare.craft.silver = 999;
  G.state.started = false;
  let exp = null, imp = null, bad = null;
  try { exp = S.exportText(); imp = S.importText(JSON.stringify(bare)); bad = S.importText('[]'); } finally { G.state.started = true; }
  let ew = null, auto = null; try { ew = JSON.parse(exp); auto = JSON.parse(LS.getItem('valkrym_save_v1')); } catch (e) { /* null */ }
  INFO.titleApi = { exp: ew && { format: ew.format, level: ew.data && ew.data.craft.level }, imp, bad, autoSilver: auto && auto.craft.silver };
  ok('title exportText = the wrapped stored autosave', !!ew && ew.format === 'valkrym-save' && JSON.stringify(ew.data) === autoBefore, INFO.titleApi.exp);
  ok('title importText → { ok, pending:true }, written to the autosave, game state untouched, no „loaded“', !!imp && imp.ok === true && imp.pending === true &&
    !!auto && auto.craft.silver === 999 && C.level === lvl && C.silver !== 999 && LOADED.n === n0, INFO.titleApi);
  ok('title importText of an invalid file → ok:false, autosave untouched', !!bad && bad.ok === false && bad.reason === 'Die Datei enthält keinen VALKRYM-Spielstand.' && LS.getItem('valkrym_save_v1') === JSON.stringify(bare), bad);
  S.save({ silent: true });
  step(2);
}

// ── 16. fix round: undo copy, damaged / tampered slots, Neue Saga text, title import keeps this machine's sound ──
{
  // Neue Saga confirm texts (§21.2)
  ok('Neue Saga confirm: „Die automatische Sicherung wird gelöscht – deine Slots bleiben erhalten.“', /Die automatische Sicherung wird gelöscht – deine Slots bleiben erhalten\./.test(($('#pause-confirm span') || {}).textContent || ''), ($('#pause-confirm span') || {}).textContent);
  // a damaged slot is listed as such, cannot be loaded and never touches the autosave
  S.save({ silent: true });
  const auto0 = LS.getItem('valkrym_save_v1'), n0 = LOADED.n, silver0 = C.silver;
  LS.setItem('valkrym_slot_2', '{"player":5}');
  const good = JSON.parse(auto0); good.t = 1e300; good.play = 1e15;
  LS.setItem('valkrym_slot_3', JSON.stringify(good));
  openSlots();
  INFO.badRow = { info: row(2).querySelector('.ss-info').textContent, cls: row(2).className, load: rowBtn(2, 'slot-load').disabled, time3: row(3).querySelector('.ss-time').textContent, sum3: S.slotInfo(3) };
  ok('damaged slot row: „Beschädigt – …“, class bad, Laden disabled', /^Beschädigt – /.test(INFO.badRow.info) && /\bbad\b/.test(INFO.badRow.cls) && INFO.badRow.load === true, INFO.badRow);
  const badLoad = S.loadSlot(2);
  ok('loadSlot(damaged) → false, nothing applied, autosave untouched, no „loaded“', badLoad === false && LOADED.n === n0 && C.silver === silver0 && LS.getItem('valkrym_save_v1') === auto0, { badLoad, n: LOADED.n - n0 });
  ok('tampered t / play: no „Invalid Date“, t 0, play capped', !/Invalid/.test(INFO.badRow.time3) && INFO.badRow.sum3.t === 0 && INFO.badRow.sum3.play <= 1e8, INFO.badRow);
  closePause();
  LS.removeItem('valkrym_slot_2'); LS.removeItem('valkrym_slot_3');
  // a string version from a hand-edited file counts as a number
  const w2 = JSON.parse(EXPORT); w2.version = '2';
  const r2v = S.importText(JSON.stringify(w2));
  ok('wrapper version „2“ (string) → newer-version reason', r2v.ok === false && r2v.reason === 'Dieser Spielstand stammt aus einer neueren VALKRYM-Version.', r2v);
  // undo: loading slot 1 keeps the running game restorable („Stand vor dem letzten Laden“)
  LS.removeItem('valkrym_save_prev');
  setSilver(111); S.saveSlot(1);
  setSilver(777); step(2);
  openSlots();
  ok('no undo row before anything replaced the game', !$('#pause-slots-list .ss-prev'));
  clickRow(1, 'slot-load');
  const afterLoad = C.silver;
  openSlots();
  const prevBtn = $('#pause-slots-list .ss-prev button[data-act="slot-restore"]');
  INFO.undo = { afterLoad, prev: S.prevInfo(), rows: $$('#pause-slots-list .save-slot').length, txt: ($('#pause-slots-list .ss-prev') || {}).textContent };
  ok('slot load → undo row „Stand vor dem letzten Laden“ (777 Hacksilber), still 4 slot rows', afterLoad === 111 && !!prevBtn && !!INFO.undo.prev && INFO.undo.prev.silver === 777 && INFO.undo.rows === 4 && /Stand vor dem letzten Laden/.test(INFO.undo.txt), INFO.undo);
  await shotS('g4-slots-undo');
  if (prevBtn) { prevBtn.click(); step(2); }
  let autoS = null; try { autoS = JSON.parse(LS.getItem('valkrym_save_v1')).craft.silver; } catch (e) { autoS = null; }
  INFO.undone = { silver: C.silver, pause: U.pauseOpen, prev: S.prevInfo(), autoS };
  ok('„Wiederherstellen“ → 777 back, pause closed, autosave = restored, undo now holds the 111 state', C.silver === 777 && !U.pauseOpen && autoS === 777 && !!INFO.undone.prev && INFO.undone.prev.silver === 111, INFO.undone);
  // title import: the file's audio section must not change this machine's sound (now or after a reload)
  LS.removeItem('valkrym_settings_v1');
  G.audio.deserialize({ muted: false, volume: 0.8 });
  const fileSave = JSON.parse(EXPORT).data; fileSave.audio = { muted: true, volume: 0.1 };
  G.state.started = false;
  let ti = null, tl = false;
  try { ti = S.importText(JSON.stringify(fileSave)); tl = S.load({ silent: true }); } finally { G.state.started = true; }
  let rec = null; try { rec = JSON.parse(LS.getItem('valkrym_settings_v1')); } catch (e) { rec = null; }
  INFO.titleSound = { ti, tl, muted: G.audio.muted, vol: G.audio.volume, rec };
  ok('title import + slot-0 load keep this machine\'s sound (unmuted, 80 %), settings record pinned', !!ti && ti.pending === true && tl === true && G.audio.muted === false && Math.abs(G.audio.volume - 0.8) < 1e-6 &&
    !!rec && rec.muted === false && Math.abs(rec.volume - 0.8) < 1e-6, INFO.titleSound);
  S.save({ silent: true });
  step(2);
}

for (const k of ['valkrym_slot_1', 'valkrym_slot_2', 'valkrym_slot_3', 'valkrym_save_prev']) LS.removeItem(k);
INFO.notes = NOTES.slice(-12).map((n) => n.k + ': ' + n.t);
return done({ dead: P.dead });
