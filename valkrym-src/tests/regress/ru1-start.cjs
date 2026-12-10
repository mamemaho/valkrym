// start screen: overwrite confirmation, save summary, K / sound button (v4: K mutes, M is the world map)
const { open } = require('./ulib.cjs');
const out = {}; const A = [];
const ok = (name, cond, info) => { A.push({ name, ok: !!cond, info }); };
const KEY = 'valkrym_save_v1';
(async () => {
  const s = await open({});
  const p = s.page;
  const stored = () => p.evaluate((k) => { const r = localStorage.getItem(k); return r ? JSON.parse(r).craft.level : null; }, KEY);
  const vis = (sel) => p.evaluate((q) => { const e = document.querySelector(q); return !!e && getComputedStyle(e).display !== 'none' && e.getClientRects().length > 0; }, sel);
  // --- A: no save → K works on the title screen, one click starts
  out.A0 = await p.evaluate(() => ({ order: [...document.querySelectorAll('.st-buttons > button')].filter((b) => getComputedStyle(b).display !== 'none').map((b) => b.id), muteLbl: document.getElementById('start-mute-lbl').textContent, muted: window.VALKRYM.audio.muted }));
  await p.keyboard.press('KeyK'); await p.waitForTimeout(700);
  out.A1 = await p.evaluate(() => ({ muted: window.VALKRYM.audio.muted, lbl: document.getElementById('start-mute-lbl').textContent, cls: document.getElementById('start-mute').className }));
  ok('K on the title screen mutes and the button shows it', out.A1.muted === true && out.A1.lbl === 'Ton aus' && /muted/.test(out.A1.cls), out.A1);
  await p.screenshot({ path: s.SHOTS + 'ru1-start-muted.png' });
  await p.click('#start-mute'); await p.waitForTimeout(500);
  out.A2 = await p.evaluate(() => ({ muted: window.VALKRYM.audio.muted, lbl: document.getElementById('start-mute-lbl').textContent, focus: document.activeElement && document.activeElement.id }));
  ok('click on the title sound button unmutes, no focus kept', out.A2.muted === false && out.A2.lbl === 'Ton an' && out.A2.focus !== 'start-mute', out.A2);
  await p.click('#btn-start'); await p.waitForTimeout(1200);
  out.A3 = await p.evaluate(() => ({ started: window.VALKRYM.state.started, confirm: getComputedStyle(document.getElementById('start-confirm')).display }));
  ok('no save: one click starts the saga, no question', out.A3.started === true && out.A3.confirm === 'none', out.A3);
  // level 5 save
  await s.raw(`const G = window.VALKRYM; G.debug.levelUp(4); G.debug.give('wood', 50); for (let i = 0; i < 5; i++) G.loop.step(1/30); G.save.save({ silent: true });`);
  ok('level-5 save stored', (await stored()) === 5);
  // --- B: reload with a save
  await p.reload(); await s.ready(); await p.waitForTimeout(300);
  out.B0 = await p.evaluate(() => ({ order: [...document.querySelectorAll('.st-buttons > button')].filter((b) => getComputedStyle(b).display !== 'none').map((b) => b.id), cont: document.getElementById('btn-continue').innerText.replace(/\s+/g, ' '), contPrimary: document.getElementById('btn-continue').classList.contains('primary'), startPrimary: document.getElementById('btn-start').classList.contains('primary') }));
  ok('continue is first + primary and shows the save summary', out.B0.order[0] === 'btn-continue' && out.B0.contPrimary && !out.B0.startPrimary && /Stufe 5 · Tag 1/.test(out.B0.cont), out.B0);
  await p.click('#btn-start'); await p.waitForTimeout(600);
  out.B1 = await p.evaluate(() => ({ started: window.VALKRYM.state.started, text: document.getElementById('start-confirm-text').textContent, focus: document.activeElement && document.activeElement.tagName }));
  out.B1.confirm = await vis('#start-confirm'); out.B1.startBtn = await vis('#btn-start'); out.B1.stored = await stored();
  ok('click on "Neue Saga beginnen" only asks', out.B1.started === false && out.B1.confirm && !out.B1.startBtn && /Stufe 5 · Tag 1/.test(out.B1.text) && /überschrieben/.test(out.B1.text) && out.B1.stored === 5, out.B1);
  await p.screenshot({ path: s.SHOTS + 'ru1-start-confirm.png' });
  await p.keyboard.press('Escape'); await p.waitForTimeout(600);
  ok('Esc takes the question back', !(await vis('#start-confirm')) && (await vis('#btn-start')) && !(await p.evaluate(() => window.VALKRYM.state.started)));
  await p.click('#btn-start'); await p.waitForTimeout(400);
  await p.click('#start-new-no'); await p.waitForTimeout(400);
  ok('"Abbrechen" takes the question back', !(await vis('#start-confirm')) && (await vis('#btn-start')) && !(await p.evaluate(() => window.VALKRYM.state.started)));
  // hide the tab now (visibilitychange/pagehide path must not save on the title screen)
  ok('old saga untouched so far', (await stored()) === 5);
  // continue → level 5
  await p.click('#btn-continue'); await p.waitForTimeout(1200);
  out.B2 = await p.evaluate(() => ({ started: window.VALKRYM.state.started, level: window.VALKRYM.craft.level, wood: window.VALKRYM.inv.count('wood') }));
  ok('"Saga fortsetzen" loads the level-5 saga', out.B2.started && out.B2.level === 5 && out.B2.wood === 50, out.B2);
  // --- C: reload, confirm with "Ja" → new saga starts inside the click (audio + lock requested)
  await p.reload(); await s.ready(); await p.waitForTimeout(300);
  await p.click('#btn-start'); await p.waitForTimeout(400);
  await p.click('#start-new-yes'); await p.waitForTimeout(1200);
  out.C = await p.evaluate(() => { const G = window.VALKRYM; return { started: G.state.started, level: G.craft.level, wood: G.inv.count('wood'), audio: !!(G.audio.ctx || G.audio._ctx || G.audio.ready), startHidden: document.getElementById('start-screen').classList.contains('st-out'), hud: getComputedStyle(document.getElementById('hud')).display, tr: getComputedStyle(document.getElementById('hud-tr')).display }; });
  ok('"Ja, neu beginnen" starts a fresh saga', out.C.started && out.C.level === 1 && out.C.wood === 0 && out.C.startHidden && out.C.hud !== 'none' && out.C.tr !== 'none', out.C);
  out.errors = s.errors.slice(0, 8); out.warnings = s.warnings.slice(0, 8); out.dialogs = s.dialogs;
  ok('no console errors / warnings', !s.errors.length && !s.warnings.length, { e: s.errors.slice(0, 4), w: s.warnings.slice(0, 4) });
  await s.browser.close();
  const failed = A.filter((a) => !a.ok);
  console.log(JSON.stringify({ pass: !failed.length, total: A.length, failed, out }, null, 1));
})().catch((e) => { console.log('FATAL', e); process.exit(1); });
