// Full-game smoke test on /home/user/index.html.
// node tools/smoke.cjs [--seconds 4] [--shot /abs/out.png] [--eval /abs/scenario.js] [--continue] [--nostart] [--w 1280 --h 720] [--file /abs/index.html]
// --eval: file content is the BODY of an async function run in the page after start. Use `const G = window.VALKRYM;` and `return {...}`.
//         Inside scenarios you may call `await window.__shot('/abs/path.png')` to take screenshots at any moment.
const fs = require('fs');
const path = require('path');
const { routeThree, arg, flag, launch } = require('./harness.cjs');

(async () => {
  const file = arg('file', path.resolve(__dirname, '..', '..', 'index.html'));
  const seconds = parseFloat(arg('seconds', '4'));
  const shot = arg('shot');
  const evalFile = arg('eval');
  const w = parseInt(arg('w', '1280'), 10), h = parseInt(arg('h', '720'), 10);
  const browser = await launch();
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  const errors = [], warnings = [];
  page.on('console', (m) => {
    const t = m.type(), text = m.text();
    if (/GPU stall due to ReadPixels/.test(text)) return; // headless screenshot artefact, not a game problem
    if (t === 'error') errors.push(text); else if (t === 'warning') warnings.push(text);
    if (t === 'error' || t === 'warning' || flag('verbose')) console.log(`[console.${t}] ${text}`);
  });
  page.on('pageerror', (e) => { errors.push(e.message); console.log(`[pageerror] ${e.message}\n${(e.stack || '').split('\n').slice(0, 8).join('\n')}`); });
  page.on('dialog', (d) => d.accept().catch(() => {}));
  await routeThree(page);
  await page.exposeFunction('__shot', async (p) => { await page.screenshot({ path: p }); return p; });
  const t0 = Date.now();
  await page.goto('file://' + file);
  let ready = false;
  try { await page.waitForFunction(() => window.VALKRYM && window.VALKRYM.state && window.VALKRYM.state.ready === true, null, { timeout: 90000 }); ready = true; }
  catch (e) { console.log('[smoke] game never became ready (G.state.ready) within 90 s'); }
  console.log(`[smoke] ready=${ready} after ${Date.now() - t0} ms`);
  let report = { ready };
  if (ready && !flag('nostart')) {
    const startVisible = await page.evaluate(() => { const s = document.getElementById('start-screen'); return !!s && getComputedStyle(s).display !== 'none'; });
    report.startScreenVisible = startVisible;
    try { await page.click(flag('continue') ? '#btn-continue' : '#btn-start', { timeout: 5000 }); }
    catch (e) { errors.push('could not click start button: ' + e.message.split('\n')[0]); }
    await page.waitForTimeout(seconds * 1000);
    report = Object.assign(report, await page.evaluate(() => {
      const G = window.VALKRYM; const out = { started: G.state.started, paused: G.state.paused, menuOpen: G.state.menuOpen };
      try { out.frames = G.loop.frameCount; out.fps = G.loop.fps; } catch (e) {}
      try { out.player = { x: +G.player.pos.x.toFixed(1), y: +G.player.pos.y.toFixed(2), z: +G.player.pos.z.toFixed(1), hp: G.player.hp }; } catch (e) {}
      try { out.creatures = G.creatures.list.length; out.nodes = G.world.nodes.length; out.time = G.world.timeString(); } catch (e) {}
      try { const i = G.renderer.info; out.render = { calls: i.render.calls, triangles: i.render.triangles, geometries: i.memory.geometries, textures: i.memory.textures }; } catch (e) {}
      return out;
    }).catch((e) => ({ evalError: e.message })));
    if (evalFile) {
      const body = fs.readFileSync(evalFile, 'utf8');
      try { report.scenario = await page.evaluate(`(async () => { ${body}\n })()`); }
      catch (e) { errors.push('scenario threw: ' + e.message); console.log('[scenario error] ' + e.message); }
    }
  }
  if (shot) { await page.screenshot({ path: shot }); console.log('[shot] ' + shot); }
  await browser.close();
  // stdout to a pipe is asynchronous on macOS: exit only after the (possibly large) report has been flushed
  const code = errors.length || !ready ? 1 : 0;
  process.exitCode = code;
  process.stdout.write('[report] ' + JSON.stringify(report, null, 1) + '\n' + `[smoke] errors=${errors.length} warnings=${warnings.length}\n`, () => process.exit(code));
})();
