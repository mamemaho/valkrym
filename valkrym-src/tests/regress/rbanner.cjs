// level-up banner layout: one hint line at 1280 px, inside the window at 760 px
const { open } = require('./ulib.cjs');
const A = []; const ok = (name, cond, info) => { A.push({ name, ok: !!cond, info }); };
(async () => {
  const out = {};
  for (const [w, h] of [[1280, 720], [760, 560]]) {
    const s = await open({ w, h }); const p = s.page;
    await p.click('#btn-start'); await p.waitForTimeout(1500);
    await s.raw(`const G = window.VALKRYM; G.debug.levelUp(1); for (let i = 0; i < 5; i++) G.loop.step(1/30);`);
    await p.waitForTimeout(1200);
    const m = await p.evaluate(() => { const b = document.getElementById('hud-levelup').getBoundingClientRect(); const e = document.getElementById('hud-levelup-sub'); const r = e.getBoundingClientRect(); const lh = parseFloat(getComputedStyle(e).lineHeight) || parseFloat(getComputedStyle(e).fontSize) * 1.4; return { box: [Math.round(b.left), Math.round(b.right)], lines: Math.round(r.height / lh), text: e.textContent, vw: innerWidth, shown: document.getElementById('hud-levelup').classList.contains('show') }; });
    out[w] = m;
    await p.screenshot({ path: s.SHOTS + 'rbanner-' + w + '.png' });
    if (w === 1280) ok('1280 px: the hint is one line ("… öffnet dein Charakter-Menü" not broken)', m.shown && m.lines === 1 && /Charakter-Menü$/.test(m.text), m);
    ok(w + ' px: banner inside the window', m.box[0] >= 0 && m.box[1] <= m.vw, m);
    ok(w + ' px: no console errors / warnings', !s.errors.length && !s.warnings.length, s.errors.concat(s.warnings).slice(0, 4));
    await s.browser.close();
  }
  const failed = A.filter((a) => !a.ok);
  console.log(JSON.stringify({ pass: !failed.length, total: A.length, failed, out }, null, 1));
})().catch((e) => { console.log('FATAL', e); process.exit(1); });
