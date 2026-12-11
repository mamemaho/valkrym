// Portable scenario runner (works from any checkout; replaces the sandbox-bound run.sh / runall.sh / regress/run.sh).
// usage: node tests/local.cjs [--verbose] <name> [<name> ...]
//   smoke            plain boot + start, 3 s
//   1 2 3 4a 4b 5 6 7 8 9 10     integration scenarios  (prelude.js + s<name>.js; 7 = s7common.js + s7.body.js)
//   r11 … r16 rfinal             regression scenarios   (prelude.js + regress/rcommon.js + regress/r<name>.js)
//   v<name>                      village scenarios      (prelude.js + village/v<name>.js)
//   g<name>                      gameplay scenarios     (prelude.js + gameplay/g<name>.js)
//   <name>@<w>x<h>               any scenario at another viewport, e.g. g11@1024x640
// One headless browser at a time. Prints one summary line per scenario; exit code 1 if anything failed.
// Outputs: tests/out/<name>.full.js / .log, screenshots in tests/shots/ (both git-ignored).
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const T = __dirname;
// VALKRYM_FILE=/abs/index.html tests a private build; VALKRYM_TESTOUT=/abs/dir keeps logs + shots of parallel runs apart.
const OUT = process.env.VALKRYM_TESTOUT ? path.join(process.env.VALKRYM_TESTOUT, 'out') : path.join(T, 'out');
const SHOTS = (process.env.VALKRYM_TESTOUT ? path.join(process.env.VALKRYM_TESTOUT, 'shots') : path.join(T, 'shots')) + path.sep;
const SMOKE = path.resolve(T, '..', 'tools', 'smoke.cjs');
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(SHOTS, { recursive: true });

const read = (...p) => fs.readFileSync(path.join(T, ...p), 'utf8');
// v5 (§22.19): keyAs(code, key, init) — like the prelude's key() (real DOM keydown → 1 step → keyup → 1 step), but with an
// explicit KeyboardEvent.key, for the layout-aware spell keys: QWERTZ „Z“ = keyAs('KeyY', 'z'), QWERTY „Z“ = keyAs('KeyZ', 'z'),
// QWERTZ „Y“ = keyAs('KeyZ', 'y'), Shift+Z = keyAs('KeyY', 'Z', { shiftKey: true }). Appended only if prelude.js has none.
const KEYAS = "\nconst keyAs = (code, k, init) => { const ev = (type) => window.dispatchEvent(new KeyboardEvent(type, Object.assign({ code, key: k === undefined ? code.replace(/^Key|^Digit/, '').toLowerCase() : k, bubbles: true, cancelable: true }, init || {}))); ev('keydown'); step(1); ev('keyup'); step(1); };\n";
// v6 (§23.20/§23.21): wheel(deltaY = 100, { ctrl, meta, steps = 1 }) — a real WheelEvent on the game canvas (the InputManager's
// window listener: plain wheel → G.input.wheel = hotbar step / build piece cycle; ctrl / meta → G.input.wheelZoom = camera zoom),
// then `steps` simulation steps (default 1, like key()). Appended only if neither prelude.js nor the scenario declares a `wheel`.
const WHEEL = "\nconst wheel = (deltaY = 100, o) => { o = o || {}; const t = document.querySelector('#game canvas') || document.getElementById('game') || document.body; t.dispatchEvent(new WheelEvent('wheel', { deltaY, deltaMode: 0, ctrlKey: !!o.ctrl, metaKey: !!o.meta, shiftKey: !!o.shift, bubbles: true, cancelable: true, clientX: 640, clientY: 360 })); const n = o.steps === undefined ? 1 : Math.max(0, o.steps | 0); for (let i = 0; i < n; i++) G.loop.step(1 / 30); };\n";
const DECLARES = (src, id) => new RegExp('\\b(?:const|let|var|function)\\s+' + id + '\\b').test(src);
const prelude = (body = '') => {
  let src = read('prelude.js').replace(/const SHOTS = '[^']*';/, 'const SHOTS = ' + JSON.stringify(SHOTS) + ';');
  if (!/\bkeyAs\b/.test(src)) src += KEYAS;
  if (!DECLARES(src, 'wheel') && !DECLARES(body, 'wheel')) src += WHEEL;
  return src + body;
};

function sourceFor(name) {
  if (name === '7') return prelude(read('s7common.js') + read('s7.body.js'));
  if (/^r/.test(name)) return prelude(read('regress', 'rcommon.js') + read('regress', name + '.js'));
  if (/^v/.test(name)) return prelude(read('village', name + '.js'));
  if (/^g/.test(name)) return prelude(read('gameplay', name + '.js'));
  return prelude(read('s' + name + '.js'));
}

const verbose = process.argv.includes('--verbose');
const names = process.argv.slice(2).filter((a) => !a.startsWith('--'));
if (!names.length) { console.log('usage: node tests/local.cjs [--verbose] <name> ...'); process.exit(2); }
let bad = 0;
for (const arg of names) {
  // optional viewport suffix: g11@1024x640 runs scenario g11 at 1024×640 (logs as g11@1024x640)
  const vm = /^(.+)@(\d+)x(\d+)$/.exec(arg);
  const name = vm ? vm[1] : arg, tag = vm ? arg.replace(/[^\w@.-]/g, '_') : name;
  const args = [SMOKE];
  if (process.env.VALKRYM_FILE) args.push('--file', path.resolve(process.env.VALKRYM_FILE));
  if (vm) args.push('--w', vm[2], '--h', vm[3]);
  if (name === 'smoke') args.push('--seconds', '3');
  else {
    const full = path.join(OUT, tag + '.full.js');
    fs.writeFileSync(full, sourceFor(name));
    args.push('--seconds', '1', '--eval', full);
  }
  const r = spawnSync(process.execPath, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const t = (r.stdout || '') + (r.stderr || '');
  fs.writeFileSync(path.join(OUT, tag + '.log'), t + '\nexit=' + r.status + '\n');
  const smokeLine = (t.match(/\[smoke\] errors=\d+ warnings=\d+/) || ['[smoke] ?'])[0];
  let line = tag + ': ';
  let fail = r.status !== 0 || !/errors=0 warnings=0/.test(smokeLine);
  if (name !== 'smoke') {
    try {
      const i = t.indexOf('[report]');
      const s = JSON.parse(t.slice(i + 8, t.indexOf('\n[smoke] errors'))).scenario;
      line += (s.pass ? 'PASS ' : 'FAIL ') + (s.total - s.failed.length) + '/' + s.total + ' loopErrors=' + s.loopErrors.length +
        ' menuOpen=' + s.menuOpen + ' paused=' + s.paused;
      if (!s.pass || s.loopErrors.length) { fail = true; line += '\n   failed=' + JSON.stringify(s.failed).slice(0, 1500) + (s.loopErrors.length ? '\n   loopErrors=' + JSON.stringify(s.loopErrors).slice(0, 800) : ''); }
      if (verbose) line += '\n   info=' + JSON.stringify(s.info).slice(0, 6000);
    } catch (e) {
      fail = true;
      line += 'NO REPORT ' + ((t.match(/\[scenario error\].*/) || [''])[0].slice(0, 400));
    }
  } else line += fail ? 'FAIL' : 'PASS';
  const noise = t.split('\n').filter((l) => /^\[console\.(error|warning)\]|^\[pageerror\]/.test(l)).slice(0, 6).join('\n   ');
  console.log(line + ' | ' + smokeLine + ' exit=' + r.status + (noise ? '\n   ' + noise : ''));
  if (fail) bad++;
}
console.log(bad ? `FAILED: ${bad} of ${names.length}` : `ALL PASS (${names.length})`);
process.exit(bad ? 1 : 0);
