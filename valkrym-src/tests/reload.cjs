// True page-reload test: new saga → build state → save → page.reload() (same browser context, localStorage kept)
// → "Saga fortsetzen" → compare. Uses the same routing helper as tools/smoke.cjs.
const fs = require('fs');
const path = require('path');
const TOOLS = '/home/user/valkrym-src/tools';
const { chromium } = require(require.resolve('playwright', { paths: [TOOLS] }));
const { routeThree } = require(path.join(TOOLS, 'harness.cjs'));
const D = __dirname;
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [], warnings = [];
  page.on('console', (m) => { const t = m.type(), text = m.text(); if (/GPU stall due to ReadPixels/.test(text)) return; if (t === 'error') errors.push(text); else if (t === 'warning') warnings.push(text); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  const dialogs = [];
  page.on('dialog', (d) => { dialogs.push(d.type()); d.accept().catch(() => {}); });
  await routeThree(page);
  await page.exposeFunction('__shot', async (p) => { await page.screenshot({ path: p }); return p; });
  const ready = () => page.waitForFunction(() => window.VALKRYM && window.VALKRYM.state && window.VALKRYM.state.ready === true, null, { timeout: 90000 });
  const pre = fs.readFileSync(D + '/prelude.js', 'utf8') + '\n' + fs.readFileSync(D + '/s7common.js', 'utf8') + '\n';
  await page.goto('file:///home/user/index.html');
  await ready();
  const contBefore = await page.evaluate(() => { const b = document.getElementById('btn-continue'); return !!b && getComputedStyle(b).display !== 'none' && b.offsetParent !== null; });
  await page.click('#btn-start');
  await page.waitForTimeout(800);
  const A = await page.evaluate(`(async () => { ${pre}
    adv(1); const H = setupWorld();
    // ride the horse when saving
    G.debug.tp(H.horse.pos.x + 1.8, H.horse.pos.z); P.camYaw = -Math.PI / 2; step(4); key('KeyE'); step(3);
    G.creatures.tamedList().forEach((c) => { c.hp = c.maxHp; });
    G.loop.stop();                                   // freeze: the beforeunload save must see exactly this state
    const S = summary();
    const saved = G.save.save();
    return { S, saved, mounted: !!P.mount, has: G.save.hasSave(), bytes: (localStorage.getItem('valkrym_save_v1') || '').length };
  })()`);
  await page.reload();
  await ready();
  const cont = await page.evaluate(() => { const b = document.getElementById('btn-continue'); const s = document.getElementById('start-screen'); return { visible: !!b && getComputedStyle(b).display !== 'none' && b.offsetParent !== null, text: b ? b.textContent.trim() : null, startScreen: !!s && getComputedStyle(s).display !== 'none', status: document.getElementById('start-status').textContent.trim() }; });
  await page.screenshot({ path: D + '/shots/s7-reload-startscreen.png' });
  await page.click('#btn-continue');
  const Bres = await page.evaluate(`(async () => { ${pre}
    G.loop.stop();
    const S = summary();
    const notes = [...document.querySelectorAll('#hud-feed > *')].map((e) => e.textContent.trim());
    G.loop.run(); adv(3);
    await shot('s7-after-reload');
    return { S, notes, started: G.state.started, paused: G.state.paused, menuOpen: G.state.menuOpen, mounted: !!P.mount, mountName: P.mount && P.mount.name, loopErrors: G.loop.errors.length, gp: G.input.gameplay() };
  })()`);
  // "Neue Saga" from the pause menu clears the save
  const C = await page.evaluate(`(async () => { ${pre}
    key('Escape'); const paused = G.state.paused; await frames(2);
    document.getElementById('pause-new').click(); await frames(1);
    const confirmVisible = getComputedStyle(document.getElementById('pause-confirm')).display !== 'none';
    return { paused, confirmVisible };
  })()`);
  await Promise.all([page.waitForNavigation({ timeout: 30000 }).catch((e) => ({ err: e.message })), page.evaluate(() => document.getElementById('pause-new-yes').click())]);
  await ready();
  const Dres = await page.evaluate(() => { const b = document.getElementById('btn-continue'); return { hasSave: window.VALKRYM.save.hasSave(), contVisible: !!b && getComputedStyle(b).display !== 'none' && b.offsetParent !== null, ls: localStorage.getItem('valkrym_save_v1') === null }; });
  await browser.close();
  // compare (a few frames run between "continue" and the snapshot → small numeric tolerance; the sleeping boar keeps eating)
  const tol = (a, b, path, out) => {
    if (a && typeof a === 'object') { for (const k of new Set([...Object.keys(a), ...Object.keys(b || {})])) tol(a[k], b ? b[k] : undefined, path + '.' + k, out); return; }
    if (a === b) return;
    if (typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) <= (/\.(x|z)$/.test(path) ? 3 : /time/.test(path) ? 0.01 : 2)) return;
    if (/^\.ko\./.test(path) && typeof a === 'string' && typeof b === 'string' && a.split('|')[0] === b.split('|')[0]) return;
    if (/^\.tamed\./.test(path) && typeof a === 'string' && typeof b === 'string') { const x = a.split('|'), y = b.split('|'); if ([0, 1, 2, 3, 4, 5, 9].every((i) => x[i] === y[i]) && Math.abs(x[6] - y[6]) <= 3 && Math.abs(x[7] - y[7]) <= 4 && Math.abs(x[8] - y[8]) <= 4) return; }
    out.push(path + ': ' + String(a).slice(0, 100) + ' → ' + String(b).slice(0, 100));
  };
  const diffs = []; tol(A.S, Bres.S, '', diffs);
  const checks = {
    'no continue button on a fresh profile': contBefore === false,
    'save() ok + stored': A.saved === true && A.has && A.bytes > 500,
    'saved while riding': A.mounted === true,
    'beforeunload dialog shown on reload': dialogs.includes('beforeunload'),
    'continue button visible after reload': cont.visible === true && cont.startScreen === true,
    'game started after continue': Bres.started === true && !Bres.paused && !Bres.menuOpen,
    'state restored after a real page reload': diffs.length === 0,
    'player back on the horse': Bres.mounted === true && Bres.mountName === 'Gullfaxi',
    'no loop errors': Bres.loopErrors === 0,
    'pause → Neue Saga asks for confirmation': C.paused === true && C.confirmVisible === true,
    'Neue Saga clears the save and reloads to a fresh start screen': Dres.hasSave === false && Dres.contVisible === false && Dres.ls === true,
    'no console errors / warnings': errors.length === 0 && warnings.length === 0
  };
  const failed = Object.entries(checks).filter(([, v]) => !v).map(([k]) => k);
  console.log(JSON.stringify({ pass: failed.length === 0, total: Object.keys(checks).length, failed, diffs: diffs.slice(0, 20), cont, notes: Bres.notes, dialogs, errors: errors.slice(0, 5), warnings: warnings.slice(0, 5), saveBytes: A.bytes }, null, 1));
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.log('RUNNER ERROR ' + (e.stack || e)); process.exit(2); });
