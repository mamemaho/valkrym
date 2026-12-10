// Final quality gate on the built /home/user/index.html (file://): console, requests, start screen, 10 simulated minutes.
const fs = require('fs');
const path = require('path');
const TOOLS = '/home/user/valkrym-src/tools';
const { chromium } = require(require.resolve('playwright', { paths: [TOOLS] }));
const { routeThree } = require(path.join(TOOLS, 'harness.cjs'));
const FILE = '/home/user/index.html';
const OUT = '/tmp/claude-0/s/548365307053/scratchpad/final/';
const A = []; const ok = (name, cond, info) => { A.push({ name, ok: !!cond, info }); };
(async () => {
  // ── static checks
  const src = fs.readFileSync(FILE, 'utf8');
  const im = [...src.matchAll(/<script type="importmap">/g)].map((m) => m.index);
  const mod = src.indexOf('<script type="module">');
  const scripts = [...src.matchAll(/<script\b[^>]*>/g)].map((m) => m[0]);
  ok('exactly one importmap', im.length === 1, im.length);
  ok('importmap is placed before the module script', im.length === 1 && mod > im[0], { importmap: im[0], module: mod });
  ok('exactly two script tags (importmap + module)', scripts.length === 2 && src.split('<\/script').length === 3, scripts);
  let map = null; try { map = JSON.parse(src.slice(src.indexOf('>', im[0]) + 1, src.indexOf('<\/script', im[0]))); } catch (e) {}
  ok('importmap is valid JSON mapping three to the 0.170.0 CDN build', map && map.imports.three === 'https://unpkg.com/three@0.170.0/build/three.module.js', map);
  const urls = [...new Set((src.match(/(?:https?:)?\/\/[a-zA-Z0-9.-]+\.[a-z]{2,}[^"'`\s)<>]*/g) || []))];
  const allowed = (u) => /^https:\/\/unpkg\.com\/three@0\.170\.0\//.test(u) || /^https:\/\/cdn\.jsdelivr\.net\/npm\/three@0\.170\.0\//.test(u) || u === 'http://www.w3.org/2000/svg';
  ok('no URL in the file other than the three.js CDN (and the SVG namespace)', urls.every(allowed), urls);
  const attrs = (src.match(/\b(?:src|href|srcset|poster|data)\s*=\s*["'][^"']*/g) || []).filter((a) => !/=\s*["'](data:|#)/.test(a));
  ok('no src / href attribute pointing at a file', attrs.length === 0, attrs.slice(0, 5));
  const cssUrls = (src.match(/url\(\s*["']?[^"')]{0,40}/g) || []).filter((u) => !/url\(\s*["']?(data:|#|%23)/.test(u));
  ok('no CSS url() other than data: URIs', cssUrls.length === 0, cssUrls.slice(0, 5));
  ok('no @import / @font-face / fetch / XHR / Image / Audio element loading', !/@import\b|@font-face|\bfetch\(|XMLHttpRequest|new Image\(|new Audio\(|importScripts|new Worker\(/.test(src));
  ok('no debugger / alert / console.log leftovers', !/\bdebugger\b|\balert\(|console\.(log|debug|info|trace)\(/.test(src));
  ok('<title> and lang', /<title>VALKRYM – Starte deine Saga<\/title>/.test(src) && /<html lang="de">/.test(src));

  // ── runtime
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [], warnings = [], requests = [];
  page.on('console', (m) => { const t = m.type(), text = m.text(); if (/GPU stall due to ReadPixels/.test(text)) return; if (t === 'error') errors.push(text); else if (t === 'warning') warnings.push(text); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('request', (r) => requests.push(r.url()));
  page.on('dialog', (d) => d.accept().catch(() => {}));
  await routeThree(page);
  await page.goto('file://' + FILE);
  await page.waitForFunction(() => window.VALKRYM && window.VALKRYM.state && window.VALKRYM.state.ready === true, null, { timeout: 120000 });
  await page.waitForTimeout(1500);
  const st = await page.evaluate(() => {
    const vis = (el) => !!el && getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden' && el.getClientRects().length > 0;
    const s = document.getElementById('start-screen'); const b = document.getElementById('btn-start');
    const h = s.querySelector('h1');
    return { visible: vis(s), title: h ? h.textContent.trim() : null, titleVisible: vis(h), text: s.innerText.replace(/\s+/g, ' ').slice(0, 600), btn: b.innerText.replace(/\s+/g, ' ').trim(), btnVisible: vis(b), btnDisabled: b.disabled, status: document.getElementById('start-status').textContent.trim(), docTitle: document.title, cont: vis(document.getElementById('btn-continue')) };
  });
  ok('start screen visible with the title "VALKRYM"', st.visible && st.titleVisible && /VALKRYM/.test(st.title || ''), st);
  ok('start screen shows "Starte deine Saga"', /Starte deine Saga/i.test(st.text), st.text);
  ok('start button visible and enabled', st.btnVisible && !st.btnDisabled, st);
  await page.screenshot({ path: OUT + '01-start-screen.png' });
  await page.click('#btn-start', { timeout: 15000 });
  await page.waitForTimeout(2500);
  const s1 = await page.evaluate(() => { const G = window.VALKRYM; const s = document.getElementById('start-screen'); return { started: G.state.started, paused: G.state.paused, menuOpen: G.state.menuOpen, startGone: getComputedStyle(s).display === 'none' || getComputedStyle(s).opacity === '0' || s.classList.contains('st-out'), hud: getComputedStyle(document.getElementById('hud')).display, frames: G.loop.frameCount }; });
  ok('click on the start button starts the game', s1.started && !s1.paused && !s1.menuOpen && s1.startGone && s1.hud !== 'none', s1);
  // 10 simulated minutes, in 20 s chunks with real frames (rendering) in between; the viking is kept alive and fed so the
  // run covers play, not the death screen
  const res = await page.evaluate(async () => {
    const G = window.VALKRYM, P = G.player; const raf = () => new Promise((r) => requestAnimationFrame(() => r()));
    const W = G.world; const t0 = W.day + W.time, s0 = G.loop.time; let deaths = 0, sim = 0, chunks = 0; const bad = []; const causes = [];
    const keys = ['KeyW', 'KeyA', 'KeyD', 'ShiftLeft', 'Space'];
    const ev = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, key: code === 'Space' ? ' ' : code, bubbles: true, cancelable: true }));
    const cv = document.querySelector('#game canvas');
    const mouse = (type) => cv.dispatchEvent(new MouseEvent(type, { button: 0, bubbles: true, cancelable: true, clientX: 640, clientY: 360 }));
    const played = () => G.loop.time - s0;                                // seconds of simulation (the world clock runs at a variable rate since v3)
    G.debug.give('torch', 1); G.debug.give('stone_axe', 1);
    // a wandering viking who stays on land: every 10 s a new heading whose next 30 m are dry, sprint now and then,
    // a jump and a swing per leg, torch in the fist at night, idle every fifth leg
    while (played() < 600 && chunks < 200) {
      chunks++;
      const night = W.isNight();
      const want = night ? 'torch' : 'stone_axe'; const idx = G.inv.firstIndexOf(want); if (idx >= 0 && idx < 8 && P.hotbarIndex !== idx) { ev('keydown', 'Digit' + (idx + 1)); G.loop.step(1 / 30); ev('keyup', 'Digit' + (idx + 1)); }
      if (chunks % 5 !== 0) {
        let yaw = P.camYaw; for (let k = 0; k < 24; k++) { const a = Math.PI + Math.sin(chunks * 1.7 + k * 0.9) * 3.1; let dry = true; for (const d of [6, 12, 20, 30]) { const x = P.pos.x + Math.sin(a) * d, z = P.pos.z + Math.cos(a) * d; if (W.isWater(x, z) || W.getHeight(x, z) < 0.6 || W.getBiome(x, z) === 'ocean') { dry = false; break; } } if (dry) { yaw = a; break; } }
        P.camYaw = yaw; ev('keydown', 'KeyW'); if (chunks % 3 === 0) ev('keydown', 'ShiftLeft');
      }
      const before = played();
      G.debug.advance(5); ev('keydown', 'Space'); G.loop.step(1 / 30); ev('keyup', 'Space'); mouse('mousedown'); G.loop.step(1 / 30); mouse('mouseup'); G.debug.advance(5);
      keys.forEach((k) => ev('keyup', k));
      sim = played();
      if (P.dead) { deaths++; causes.push({ at: Math.round(sim), swim: !!P.swimming, biome: W.getBiome(P.pos.x, P.pos.z), near: G.creatures.list.filter((c) => c.alive && !c.tamed && Math.hypot(c.pos.x - P.pos.x, c.pos.z - P.pos.z) < 20).map((c) => c.species) }); await new Promise((r) => setTimeout(r, 1800)); const b = document.getElementById('death-respawn'); if (b) b.click(); G.loop.step(1 / 30); }
      else { P.hunger = Math.max(P.hunger, 60); P.thirst = Math.max(P.thirst, 60); }
      if (![P.pos.x, P.pos.y, P.pos.z, G.camera.position.x, G.camera.position.y, G.camera.position.z].every(Number.isFinite)) bad.push(chunks);
      if (chunks % 2 === 0) { await raf(); await raf(); }
    }
    const domText = document.body.innerText;
    return { sim: Math.round(sim), chunks, deaths, causes, bad, loopErrors: (G.loop.errors || []).map((e) => e.system + ': ' + e.message), elapsedDays: +(G.world.day + G.world.time - t0).toFixed(3), time: G.world.timeString(), started: G.state.started, paused: G.state.paused, menuOpen: G.state.menuOpen, creatures: G.creatures.list.length, frames: G.loop.frameCount,
      leak: (domText.match(/undefined|NaN|\[object |Infinity|null\b|TODO|FIXME|debug/gi) || []).slice(0, 10), pos: [P.pos.x, P.pos.y, P.pos.z].map((v) => +v.toFixed(1)) };
  });
  ok('10 simulated minutes of play ran (≥ 600 s; from 07:12 the slow day clock covers ~0.3 in-game days)', res.sim >= 600 && res.elapsedDays >= 0.25 && res.elapsedDays < 0.45, res);
  ok('G.loop.errors is empty', res.loopErrors.length === 0, res.loopErrors);
  ok('no NaN in player / camera position', res.bad.length === 0, res.bad);
  ok('game still running, no stuck menu / pause', res.started && !res.menuOpen && (!res.paused || res.deaths > 0), res);
  ok('no debugging / placeholder text visible in the page', res.leak.length === 0, res.leak);
  await page.waitForTimeout(1000);
  const ext = requests.filter((u) => !u.startsWith('file:///home/user/index.html') && !u.startsWith('data:') && !u.startsWith('blob:'));
  ok('only the three.js CDN is requested', ext.length > 0 && ext.every((u) => /^https:\/\/unpkg\.com\/three@0\.170\.0\/build\/three\.module\.js$/.test(u) || /^https:\/\/cdn\.jsdelivr\.net\/npm\/three@0\.170\.0\//.test(u)), ext);
  ok('zero console errors / page errors', errors.length === 0, errors.slice(0, 8));
  ok('zero console warnings', warnings.length === 0, warnings.slice(0, 8));
  await browser.close();
  const failed = A.filter((a) => !a.ok);
  console.log(JSON.stringify({ pass: failed.length === 0, total: A.length, failed, start: st, run: res, requests: ext, errors, warnings }, null, 1));
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.log('RUNNER ERROR ' + (e.stack || e)); process.exit(2); });
