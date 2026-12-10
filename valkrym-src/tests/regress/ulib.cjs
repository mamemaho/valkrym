// shared Playwright helper for the UI audit
const fs = require('fs');
const path = require('path');
const TOOLS = '/home/user/valkrym-src/tools';
const { chromium } = require(require.resolve('playwright', { paths: [TOOLS] }));
const { routeThree } = require(path.join(TOOLS, 'harness.cjs'));
const D = '/tmp/claude-0/s/548365307053/scratchpad/integ/regress';
const SHOTS = D + '/shots/';
const PRELUDE = fs.readFileSync('/tmp/claude-0/s/548365307053/scratchpad/integ/prelude.js', 'utf8')
  .replace(/const SHOTS = '[^']*';/, "const SHOTS = '" + SHOTS + "';");

async function open(opts = {}) {
  const browser = await chromium.launch({ args: opts.args || [] });
  const context = await browser.newContext({ viewport: { width: opts.w || 1280, height: opts.h || 720 }, deviceScaleFactor: opts.dpr || 1 });
  const page = await context.newPage();
  const errors = [], warnings = [], logs = [];
  page.on('console', (m) => { const t = m.type(), text = m.text(); if (/GPU stall due to ReadPixels/.test(text)) return; if (t === 'error') errors.push(text); else if (t === 'warning') warnings.push(text); else logs.push(t + ': ' + text); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  const dialogs = [];
  page.on('dialog', (d) => { dialogs.push(d.type() + ':' + d.message()); d.accept().catch(() => {}); });
  if (opts.blockCdn) { await page.route('https://unpkg.com/**', (r) => r.abort()); await page.route('https://cdn.jsdelivr.net/**', (r) => r.abort()); }
  else if (opts.hangCdn) { await page.route('https://unpkg.com/**', () => {}); await page.route('https://cdn.jsdelivr.net/**', () => {}); }
  else await routeThree(page);
  await page.exposeFunction('__shot', async (p) => { await page.screenshot({ path: p }); return p; });
  if (opts.initScript) await page.addInitScript(opts.initScript);
  const ready = () => page.waitForFunction(() => window.VALKRYM && window.VALKRYM.state && window.VALKRYM.state.ready === true, null, { timeout: 120000 });
  if (!opts.noGoto) {
    await page.goto('file:///home/user/index.html');
    if (!opts.noReady) await ready();
  }
  const ev = (body) => page.evaluate(`(async () => { ${PRELUDE}\n${body}\n })()`);
  const raw = (body) => page.evaluate(`(async () => { ${body}\n })()`);
  const shot = (name) => page.screenshot({ path: SHOTS + name + '.png' });
  return { browser, context, page, errors, warnings, logs, dialogs, ready, ev, raw, shot, SHOTS };
}
module.exports = { open, SHOTS, PRELUDE };
