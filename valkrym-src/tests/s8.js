// 8. UI: every menu through the real key handlers, pause buttons, tame / chest / station views, gating, stuck-state checks
adv(1);
const B = G.building, U = G.ui, S = G.state;
const vis = (id) => { const el = document.getElementById(id); if (!el) return false; const cs = getComputedStyle(el); return !el.classList.contains('ui-hidden') && cs.display !== 'none' && cs.visibility !== 'hidden'; };
const sp = G.world.spawnPoint;
const spot = flatSpot(['meadow', 'beach'], { x: sp.x, z: sp.z - 40 }, 0, 200, 15, 7);
G.debug.tp(spot.x, spot.z + 7); step(3); clearWild(150);
G.debug.setTime(0.45);
G.debug.levelUp(5);
for (const [id, n] of [['wood', 200], ['stone', 80], ['fiber', 80], ['hide', 20], ['flint', 20], ['berries', 30], ['cooked_meat', 4], ['tranq_club', 1]]) G.debug.give(id, n);
step(2);
const clean = () => !S.menuOpen && !S.paused && U.modal === null && !U.pauseOpen;
ok('start: clean state', clean() && G.input.gameplay());

// --- Tab opens the character menu (inventory tab)
key('Tab');
ok('Tab opens menu', S.menuOpen && U.modal === 'menu' && U.tab === 'inventory' && vis('ui-modal') && !S.paused, { modal: U.modal, tab: U.tab });
ok('gameplay gate closed while menu open', G.input.gameplay() === false);
await shot('s8-inventory');
// gating: W / LMB / B / F / digits do nothing while the menu is open
{ const p0 = P.pos.clone(), st0 = P.stamina, hb0 = P.hotbarIndex;
  keyDown('KeyW'); adv(1.0); keyUp('KeyW'); step(1);
  ok('W does not move the player while a menu is open', dist2(p0, P.pos) < 0.02, dist2(p0, P.pos));
  const cd0 = G.combat.cooldown; click(0); step(3);
  ok('LMB does not attack while a menu is open', G.combat.cooldown <= cd0 && P.stamina >= st0 - 0.01, { cd: [cd0, G.combat.cooldown], st: [st0, P.stamina] });
  key('KeyB'); ok('B does not enter build mode while a menu is open', !B.active && U.modal === 'menu');
  keyDown('Space'); adv(0.3); keyUp('Space'); step(1);
  ok('Space does not jump while a menu is open', P.onGround !== false && Math.abs(P.pos.y - p0.y) < 0.05, { y: [p0.y, P.pos.y] });
  key('Digit3'); ok('hotbar digits gated', P.hotbarIndex === hb0, [hb0, P.hotbarIndex]);
  const t0 = G.world.clock; adv(2); ok('world keeps running behind a menu (not paused)', G.world.clock !== t0);
}
// --- tabs by click
const tabs = ['craft', 'engrams', 'character', 'companions', 'inventory'];
for (const t of tabs) {
  domClick('#ui-tabs [data-tab="' + t + '"]'); await frames(2);
  ok('tab ' + t + ' shows its view', U.tab === t && vis('view-' + t) && tabs.filter((o) => o !== t).every((o) => !vis('view-' + o)), { tab: U.tab, vis: tabs.filter((o) => vis('view-' + o)) });
  if (t === 'craft') {
    const row = document.querySelector('#craft-list [data-recipe="stone_axe"]') || document.querySelector('#craft-list [data-recipe]');
    INFO.craftRows = document.querySelectorAll('#craft-list [data-recipe]').length;
    if (row) { row.click(); await frames(2); }
    const id = row && row.getAttribute('data-recipe'); const c0 = G.inv.count(id);
    const btn = document.querySelector('#craft-detail [data-act="craft"][data-n="1"]');
    ok('craft tab: hand recipe list + craft button', INFO.craftRows >= 3 && !!btn && !btn.disabled, { rows: INFO.craftRows, id, dis: btn && btn.disabled });
    if (btn) { btn.click(); step(2); }
    ok('craft button crafts 1 ' + id, G.inv.count(id) === c0 + 1, [c0, G.inv.count(id)]);
  }
  if (t === 'engrams') {
    const cards = [...document.querySelectorAll('#view-engrams [data-engram]')];
    const avail = cards.find((c) => c.classList.contains('available') || c.classList.contains('can')) || cards.find((c) => !G.craft.unlocked.has(c.getAttribute('data-engram')) && !c.classList.contains('locked'));
    INFO.engramCards = cards.length; INFO.engramClasses = [...new Set(cards.map((c) => c.className))];
    const id = avail && avail.getAttribute('data-engram'); const ep0 = G.craft.engramPoints;
    if (avail) { avail.click(); step(2); await frames(2); }
    ok('engram card click unlocks + spends points', !!id && G.craft.unlocked.has(id) && G.craft.engramPoints < ep0, { id, ep: [ep0, G.craft.engramPoints] });
  }
  if (t === 'character') {
    const btn = document.querySelector('#view-character [data-act="stat"]:not([disabled])');
    const sid = btn && btn.getAttribute('data-stat'); const pts0 = G.craft.statPoints, v0 = JSON.stringify(P.attr);
    if (btn) { btn.click(); step(2); await frames(2); }
    ok('stat + button spends a point', !!btn && G.craft.statPoints === pts0 - 1 && JSON.stringify(P.attr) !== v0, { sid, pts: [pts0, G.craft.statPoints] });
  }
  await shot('s8-tab-' + t);
}
// inventory slots through DOM: shift+click moves a hotbar stack to the backpack, right-click splits a stack
{ const idx = G.inv.firstIndexOf('berries'); const el = document.querySelector('#view-inventory [data-inv="p"][data-idx="' + idx + '"]');
  const n0 = G.inv.count('berries'); const stacks0 = G.inv.slots.filter((x) => x && x.id === 'berries').length;
  if (el) { el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2 })); step(2); }
  const stacks1 = G.inv.slots.filter((x) => x && x.id === 'berries').length;
  ok('right-click splits a stack (count preserved)', !!el && stacks1 === stacks0 + 1 && G.inv.count('berries') === n0, { stacks: [stacks0, stacks1], n: [n0, G.inv.count('berries')] });
  await frames(2);
  const h = G.inv.slots.findIndex((x, i) => x && i < 8); const hid = h >= 0 && G.inv.slots[h].id; const el2 = document.querySelector('#view-inventory [data-inv="p"][data-idx="' + h + '"]');
  if (el2) { for (const ty of ['mousedown', 'mouseup', 'click']) el2.dispatchEvent(new MouseEvent(ty, { bubbles: true, cancelable: true, button: 0, shiftKey: true })); step(2); }
  const now = G.inv.slots.findIndex((x, i) => x && x.id === hid && i >= 8);
  ok('shift+click moves a hotbar stack into the backpack', !!el2 && (!G.inv.slots[h] || G.inv.slots[h].id !== hid || now >= 0) && now >= 0, { h, hid, now }); }
// --- Tab closes again; I opens; I closes; Escape closes (does not pause)
key('Tab'); ok('Tab closes the menu', clean());
{ const p0 = P.pos.clone(); keyDown('KeyW'); adv(0.6); keyUp('KeyW'); step(1); ok('movement works again after closing', dist2(p0, P.pos) > 0.8, dist2(p0, P.pos)); }
key('KeyI'); ok('I opens the menu', S.menuOpen && U.modal === 'menu');
key('KeyI'); ok('I closes the menu', clean());
key('KeyI'); key('Escape'); ok('Escape closes the menu without pausing', clean());
// close button
key('Tab'); ok('close button present', domClick('#ui-modal .ui-close') || domClick('#ui-close')); ok('close button closes', clean(), { modal: U.modal });

// --- pause menu
const tPause = G.world.clock;
key('Escape');
ok('Escape opens pause', S.paused && U.pauseOpen && vis('pause-screen') && !S.menuOpen, { paused: S.paused });
await shot('s8-pause');
{ const p0 = P.pos.clone(); const t0 = G.world.clock; keyDown('KeyW'); adv(2); keyUp('KeyW'); step(1);
  ok('paused: world time frozen, player frozen', G.world.clock === t0 && dist2(p0, P.pos) < 1e-6, { dt: G.world.clock - t0 });
  key('Tab'); ok('Tab does not open the menu while paused', U.modal === null && S.paused);
  key('KeyB'); ok('B does not enter build mode while paused', !B.active); }
// buttons
domClick('#pause-save'); ok('pause: save button', /gespeichert/.test(document.getElementById('pause-status').textContent) && G.save.hasSave(), document.getElementById('pause-status').textContent);
ok('load button enabled after save', document.getElementById('pause-load').disabled === false);
{ const m0 = G.audio.muted; domClick('#pause-mute'); const m1 = G.audio.muted; domClick('#pause-mute'); ok('pause: mute button toggles', m1 === !m0 && G.audio.muted === m0, [m0, m1, G.audio.muted]); }
{ const v = document.getElementById('pause-volume'); const v0 = G.audio.volume; v.value = String(Math.round((+v.max || 100) * 0.35)); v.dispatchEvent(new Event('input', { bubbles: true })); v.dispatchEvent(new Event('change', { bubbles: true })); step(1);
  ok('pause: volume slider sets volume', Math.abs(G.audio.volume - 0.35) < 0.02, [v0, G.audio.volume, v.value, v.max]);
  v.value = String(Math.round((+v.max || 100) * v0)); v.dispatchEvent(new Event('input', { bubbles: true })); step(1); }
domClick('#pause-controls'); await frames(2);
ok('pause: controls view', vis('pause-keys') && S.paused);
await shot('s8-pause-keys');
key('Escape'); ok('Escape in controls view goes back to the main pause view', U.pauseOpen && S.paused && !vis('pause-keys'));
domClick('#pause-controls'); domClick('#pause-keys-back'); ok('back button leaves controls view', U.pauseOpen && !vis('pause-keys'));
domClick('#pause-new'); await frames(2);
ok('Neue Saga asks for confirmation', vis('pause-confirm'));
await shot('s8-pause-confirm');
domClick('#pause-new-no'); ok('confirmation cancelled, still paused, save intact', !vis('pause-confirm') && S.paused && G.save.hasSave() && S.started);
// load from pause menu
P.hp = 33; domClick('#pause-load'); step(2);
ok('pause: load button loads and resumes', clean() && P.hp > 33 && EVENTS.loaded >= 1, { hp: P.hp, paused: S.paused });
key('Escape'); ok('pause again', S.paused); domClick('#pause-resume'); ok('resume button', clean());
key('Escape'); key('Escape'); ok('Escape toggles pause off', clean());
{ const t0 = G.world.clock; adv(1); ok('time runs again after resume', G.world.clock !== t0); }

// --- M mute + HUD mute button
{ const m0 = G.audio.muted; key('KeyM'); const m1 = G.audio.muted; ok('M toggles mute', m1 === !m0 && noted(/Ton aus|Ton an/)); domClick('#hud-mute'); ok('HUD mute button toggles back', G.audio.muted === m0); }

// --- build mode vs. menus
key('KeyB'); ok('B enters build mode', B.active && vis('hud-build'));
await shot('s8-buildmode');
key('Tab'); ok('Tab opens menu from build mode', S.menuOpen && U.modal === 'menu');
key('Escape'); ok('Escape closes menu (build mode state consistent)', clean(), { build: B.active });
INFO.buildAfterMenu = B.active;
if (!B.active) key('KeyB');
key('Escape'); INFO.escInBuild = { build: B.active, paused: S.paused };
ok('Escape in build mode: leaves build mode or pauses - never both stuck', (B.active === false && !S.paused) || (S.paused && U.pauseOpen), INFO.escInBuild);
if (S.paused) key('Escape');
if (B.active) key('KeyB');
ok('build mode off, clean', !B.active && clean() && !vis('hud-build'));

// --- station view via E on a placed workbench, chest view via E on a chest
G.debug.unlockAll();
const wb = place('workbench', P.pos.x, P.pos.z - 4);
const chest = place('chest', P.pos.x + 3, P.pos.z - 4);
ok('workbench + chest placed', !!wb && !!chest, INFO);
if (wb) {
  G.debug.tp(wb.pos.x, wb.pos.z + 1.7); step(4); face(wb.pos.x, wb.pos.z); INFO.wbLabel = P.interactTarget && P.interactTarget.label;
  await frames(2); INFO.prompt = document.getElementById('hud-prompt').textContent;
  ok('interaction prompt shown on HUD', vis('hud-prompt') && /E/.test(INFO.prompt), INFO.prompt);
  key('KeyE');
  ok('E opens station view', U.modal === 'station' && U.station === 'workbench' && S.menuOpen, { modal: U.modal, lbl: INFO.wbLabel });
  await shot('s8-station');
  step(3); key('KeyE'); ok('E closes the station view', clean());
  step(3); key('KeyE'); key('Escape'); ok('Escape closes the station view', clean());
}
if (chest) {
  G.debug.tp(chest.pos.x, chest.pos.z + 1.4); step(4); face(chest.pos.x, chest.pos.z);
  key('KeyE'); ok('E opens chest view', U.modal === 'chest' && U.chest === chest, U.modal);
  domClick('#view-chest [data-act="put-all"]'); await shot('s8-chest');
  domClick('#view-chest [data-act="take-all"]'); ok('take-all empties the chest', chest.inv.serialize().filter(Boolean).length === 0);
  step(2); key('Tab'); ok('Tab closes the chest view', clean());
}
// --- tame menu on a KO'd animal
const boar = G.creatures.spawn('boar', P.pos.x + 2, P.pos.z + 6, { level: 1 });
clubKO(boar, 40);
ok('boar knocked out', boar.state === 'unconscious', boar.state);
const lbl = openTameMenuViaE(boar);
ok('E on KO animal opens tame menu', U.modal === 'tame' && U.creature === boar && S.menuOpen, { modal: U.modal, lbl });
await shot('s8-tame');
ok('tame view has feed button + bars', vis('view-tame') && !!document.querySelector('#view-tame [data-act="feed"]'));
step(2); key('KeyE'); ok('E closes tame menu', clean());
// menu auto-closes if the animal is killed while its menu is open
openTameMenuViaE(boar);
if (U.modal === 'tame') { G.creatures.damage(boar, 1e9, {}); adv(0.5); }
ok('tame menu closes itself when the animal dies', clean(), { modal: U.modal });

// --- rapid open/close: nothing may stick (also across real frames, so pointer-lock events interleave)
{ let bad = 0;
  for (let i = 0; i < 20; i++) { key(i % 2 ? 'Tab' : 'KeyI'); if (!S.menuOpen) bad++; key(i % 3 === 0 ? 'Escape' : (i % 2 ? 'Tab' : 'KeyI')); if (!clean()) bad++; if (i % 5 === 4) await frames(1); }
  await frames(3); await new Promise((r) => setTimeout(r, 300)); step(2);
  ok('20x rapid open/close: no stuck menu / spurious pause', bad === 0 && clean(), { bad, menuOpen: S.menuOpen, paused: S.paused });
  for (let i = 0; i < 10; i++) { key('Escape'); if (!S.paused) bad++; key('Escape'); if (!clean()) bad++; if (i % 3 === 2) await frames(1); }
  await frames(3); await new Promise((r) => setTimeout(r, 300)); step(2);
  ok('10x rapid pause toggle: consistent', bad === 0 && clean(), { bad, paused: S.paused });
  // same frame: Tab + Escape together
  keyDown('Tab'); keyDown('Escape'); step(1); keyUp('Tab'); keyUp('Escape'); step(2);
  INFO.tabEscSameFrame = { menuOpen: S.menuOpen, paused: S.paused, modal: U.modal, pauseOpen: U.pauseOpen };
  ok('Tab+Escape in the same frame leaves a consistent state', (S.menuOpen === (U.modal !== null)) && (S.paused === U.pauseOpen) && !(S.menuOpen && S.paused), INFO.tabEscSameFrame);
  if (U.modal) key('Escape'); if (S.paused) key('Escape');
  ok('clean after combined keys', clean());
}
// --- HUD: hotbar + minimap exist and are drawn
{ const hb = document.querySelectorAll('#hud-hotbar > *').length; const mm = document.getElementById('minimap'); const ctx = mm.getContext('2d'); const px = ctx.getImageData(0, 0, mm.width, mm.height).data; let nz = 0; const cols = new Set(); for (let i = 0; i < px.length; i += 16) { if (px[i + 3] > 0) nz++; cols.add((px[i] >> 4) + ',' + (px[i + 1] >> 4) + ',' + (px[i + 2] >> 4)); }
  ok('HUD hotbar has 8 slots, minimap is painted', hb === 8 && nz > 1000 && cols.size > 8, { hb, nz, cols: cols.size }); }
await shot('s8-hud');

// --- death while a menu is open
key('Tab'); ok('menu open before death', S.menuOpen);
P.applyDamage(1e6); adv(0.3);
await frames(2);
ok('death closes the menu and shows the death screen', P.dead && U.dead && vis('death-screen') && U.modal === null && !S.menuOpen, { dead: P.dead, modal: U.modal, menuOpen: S.menuOpen, paused: S.paused });
key('Escape'); key('Tab'); ok('Escape / Tab ignored on the death screen', U.modal === null && !U.pauseOpen && vis('death-screen'));
await shot('s8-death');
await respawnClick();
ok('respawn button: alive, clean state', !P.dead && clean() && !vis('death-screen'), { dead: P.dead, paused: S.paused, menuOpen: S.menuOpen });
{ const p0 = P.pos.clone(); keyDown('KeyW'); adv(0.6); keyUp('KeyW'); step(1); ok('movement works after respawn', dist2(p0, P.pos) > 0.8, dist2(p0, P.pos)); }
INFO.notes = NOTES.slice(-8).map((n) => n.t);
return done();
