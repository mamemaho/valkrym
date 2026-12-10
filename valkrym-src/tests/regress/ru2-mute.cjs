// HUD sound button / minimap reachable with a free cursor (menu, pause); no focus kept; Enter does not toggle
const { open } = require('./ulib.cjs');
const out = {}; const A = [];
const ok = (name, cond, info) => { A.push({ name, ok: !!cond, info }); };
(async () => {
  const s = await open({});
  const p = s.page;
  await p.click('#btn-start'); await p.waitForTimeout(1200);
  const hit = () => p.evaluate(() => { const r = (q) => { const el = document.querySelector(q); const b = el.getBoundingClientRect(); if (!b.width) return 'hidden'; const e = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return e ? ((e.closest('#hud-mute,#hud-map,#ui-modal,#pause-screen,#death-screen') || {}).id || e.tagName) : null; }; const G = window.VALKRYM; return { mute: r('#hud-mute'), map: r('#hud-map'), muted: G.audio.muted, modal: G.ui.modal, paused: G.state.paused, zoom: G.minimap.zoom !== undefined ? G.minimap.zoom : (G.minimap.zoomIndex !== undefined ? G.minimap.zoomIndex : G.minimap._zoom), ae: document.activeElement.tagName + '#' + document.activeElement.id }; });
  const center = async (sel) => { const b = await (await p.$(sel)).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  out.play = await hit();
  // --- menu open
  await p.keyboard.press('Tab'); await p.waitForTimeout(900);
  out.menu = await hit();
  ok('menu open: mute button is the top element', out.menu.mute === 'hud-mute' && out.menu.modal === 'menu', out.menu);
  await p.screenshot({ path: s.SHOTS + 'ru2-menu.png' });
  let c = await center('#hud-mute');
  await p.mouse.click(c[0], c[1]); await p.waitForTimeout(600);
  out.menuClick = await hit();
  ok('menu open: click mutes, menu stays open, no focus kept', out.menuClick.muted === true && out.menuClick.modal === 'menu' && !/hud-mute/.test(out.menuClick.ae), out.menuClick);
  await p.keyboard.press('Enter'); await p.waitForTimeout(500);
  await p.keyboard.press('Space'); await p.waitForTimeout(500);
  out.menuEnter = await hit();
  ok('Enter / Space after the click do not toggle the sound', out.menuEnter.muted === true && out.menuEnter.modal === 'menu', out.menuEnter);
  await p.mouse.click(c[0], c[1]); await p.waitForTimeout(600);
  out.menuClick2 = await hit();
  ok('second click unmutes', out.menuClick2.muted === false && out.menuClick2.modal === 'menu', out.menuClick2);
  // panel must not be covered: close button still on top
  out.closeHit = await p.evaluate(() => { const b = document.getElementById('ui-close').getBoundingClientRect(); const e = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); const t = document.getElementById('hud-tr').getBoundingClientRect(); const pn = document.getElementById('ui-panel').getBoundingClientRect(); return { top: e && (e.id || e.tagName), tr: [t.left, t.top, t.right, t.bottom].map(Math.round), panel: [pn.left, pn.top, pn.right, pn.bottom].map(Math.round) }; });
  ok('panel close button not covered by the pill', out.closeHit.top === 'ui-close', out.closeHit);
  await p.keyboard.press('Escape'); await p.waitForTimeout(800);
  // --- pause
  await p.keyboard.press('Escape'); await p.waitForTimeout(900);
  out.pause = await hit();
  ok('pause: mute + map on top', out.pause.paused && out.pause.mute === 'hud-mute' && out.pause.map === 'hud-map', out.pause);
  await p.screenshot({ path: s.SHOTS + 'ru2-pause.png' });
  c = await center('#hud-mute');
  await p.mouse.click(c[0], c[1]); await p.waitForTimeout(600);
  out.pauseClick = await hit();
  ok('pause: click mutes, still paused, no focus', out.pauseClick.muted === true && out.pauseClick.paused && !/hud-mute/.test(out.pauseClick.ae), out.pauseClick);
  out.pauseMuteCls = await p.evaluate(() => document.getElementById('pause-mute').className);
  ok('pause-menu mute button shows the same state', /muted/.test(out.pauseMuteCls), out.pauseMuteCls);
  const z0 = out.pauseClick.zoom;
  c = await center('#hud-map');
  await p.mouse.click(c[0], c[1]); await p.waitForTimeout(600);
  out.pauseMap = await hit();
  ok('pause: minimap click cycles the zoom', out.pauseMap.zoom !== z0 && out.pauseMap.paused, { z0, z1: out.pauseMap.zoom });
  // pause mute button: focus + Enter
  await p.click('#pause-mute'); await p.waitForTimeout(400);
  out.pm = await hit();
  await p.keyboard.press('Enter'); await p.waitForTimeout(400);
  out.pmEnter = await hit();
  ok('#pause-mute: click toggles, keeps no focus, Enter does nothing', out.pm.muted === false && !/pause-mute/.test(out.pm.ae) && out.pmEnter.muted === false, { pm: out.pm, e: out.pmEnter });
  await p.keyboard.press('Escape'); await p.waitForTimeout(800);
  // --- death screen covers the corner
  await s.raw(`const G = window.VALKRYM; G.player.applyDamage(99999); for (let i = 0; i < 20; i++) G.loop.step(1/30);`);
  await p.waitForTimeout(1500);
  out.dead = await hit(); out.deadFlag = await p.evaluate(() => window.VALKRYM.player.dead);
  ok('death screen lies above the corner', !out.deadFlag || out.dead.mute === 'death-screen', out.dead);
  out.errors = s.errors.slice(0, 8); out.warnings = s.warnings.slice(0, 8);
  ok('no console errors / warnings', !s.errors.length && !s.warnings.length, { e: s.errors.slice(0, 4), w: s.warnings.slice(0, 4) });
  await s.browser.close();
  const failed = A.filter((a) => !a.ok);
  console.log(JSON.stringify({ pass: !failed.length, total: A.length, failed, out }, null, 1));
})().catch((e) => { console.log('FATAL', e); process.exit(1); });
