// Isolated harness: run some fragments + a test script in headless Chromium with THREE available.
// node tools/harness.cjs --files 00-core.js,30-models.js --script /abs/test.js --shot /abs/out.png [--wait 1500] [--w 1280 --h 720] [--html /abs/extra.html] [--css]
const fs = require('fs');
const os = require('os');
const path = require('path');
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require('playwright-core')); }
// Portable launch: bundled Chromium if present, else the installed Google Chrome (set VALKRYM_CHANNEL to force one).
async function launch() {
  const ch = process.env.VALKRYM_CHANNEL;
  if (ch) return chromium.launch({ channel: ch });
  try { return await chromium.launch(); } catch (e) { return chromium.launch({ channel: 'chrome' }); }
}
const ROOT = path.resolve(__dirname, '..');
const THREE_DIR = path.join(__dirname, 'node_modules', 'three');

function arg(name, def) { const i = process.argv.indexOf('--' + name); return i >= 0 ? process.argv[i + 1] : def; }
function flag(name) { return process.argv.includes('--' + name); }

async function routeThree(page) {
  const handler = (route) => {
    const url = route.request().url();
    const m = url.match(/three@[^/]+\/(.+)$/);
    const file = m ? path.join(THREE_DIR, m[1].split('?')[0]) : null;
    if (file && fs.existsSync(file)) route.fulfill({ status: 200, contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync(file) });
    else route.abort();
  };
  await page.route('https://unpkg.com/**', handler);
  await page.route('https://cdn.jsdelivr.net/**', handler);
}
module.exports = { routeThree, arg, flag, launch, chromium };

if (require.main === module) (async () => {
  const files = (arg('files', '') || '').split(',').filter(Boolean);
  const script = arg('script');
  const shot = arg('shot');
  const wait = parseInt(arg('wait', '1500'), 10);
  const w = parseInt(arg('w', '1280'), 10), h = parseInt(arg('h', '720'), 10);
  let js = '';
  for (const f of files) js += `\n// ---- ${f}\n` + fs.readFileSync(path.isAbsolute(f) ? f : path.join(ROOT, 'src', f), 'utf8') + '\n';
  if (script) js += `\n// ---- test script\n` + fs.readFileSync(script, 'utf8') + '\n';
  const css = flag('css') && fs.existsSync(path.join(ROOT, 'src', 'ui.css')) ? fs.readFileSync(path.join(ROOT, 'src', 'ui.css'), 'utf8') : 'html,body{margin:0;background:#111;overflow:hidden}';
  const extraHtml = arg('html') ? fs.readFileSync(arg('html'), 'utf8') : '';
  const page_html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${css}</style>
<script type="importmap">{ "imports": { "three": "https://unpkg.com/three@0.170.0/build/three.module.js" } }</script></head>
<body><div id="game"></div>${extraHtml}
<script type="module">
const THREE = await import('three');
${js}
window.__harnessDone = true;
</script></body></html>`;
  const tmp = path.join(os.tmpdir(), `valkrym-harness-${process.pid}.html`);
  fs.writeFileSync(tmp, page_html);
  const browser = await launch();
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  let errors = 0;
  page.on('console', (m) => { const t = m.type(); if (/GPU stall due to ReadPixels/.test(m.text())) return; if (t === 'error' || t === 'warning') errors++; console.log(`[console.${t}] ${m.text()}`); });
  page.on('pageerror', (e) => { errors++; console.log(`[pageerror] ${e.message}\n${(e.stack || '').split('\n').slice(0, 6).join('\n')}`); });
  await routeThree(page);
  await page.goto('file://' + tmp);
  try { await page.waitForFunction(() => window.__harnessDone === true, null, { timeout: 60000 }); }
  catch (e) { console.log('[harness] script did not finish within 60 s (top-level error or infinite loop?)'); errors++; }
  await page.waitForTimeout(wait);
  const result = await page.evaluate(() => (window.__result === undefined ? null : window.__result)).catch((e) => 'result error: ' + e.message);
  if (result !== null) console.log('[result] ' + JSON.stringify(result, null, 1));
  if (shot) { await page.screenshot({ path: shot }); console.log('[shot] ' + shot); }
  await browser.close();
  fs.unlinkSync(tmp);
  console.log(errors ? `[harness] FINISHED WITH ${errors} console errors/warnings` : '[harness] OK (no console errors/warnings)');
  process.exit(errors ? 1 : 0);
})();
