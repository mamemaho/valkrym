// VALKRYM build: concatenates src fragments into ../index.html (single file).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(ROOT, 'src');
// VALKRYM_OUT / VALKRYM_BUILD: private output (parallel work): VALKRYM_OUT=/abs/index.html VALKRYM_BUILD=/abs/dir node build.mjs
const OUT = process.env.VALKRYM_OUT ? path.resolve(process.env.VALKRYM_OUT) : path.resolve(ROOT, '..', 'index.html');
const BUILD = process.env.VALKRYM_BUILD ? path.resolve(process.env.VALKRYM_BUILD) : path.join(ROOT, 'build');
fs.mkdirSync(BUILD, { recursive: true });

const read = (f) => (fs.existsSync(path.join(SRC, f)) ? fs.readFileSync(path.join(SRC, f), 'utf8') : '');
const css = read('ui.css');
const html = read('ui.html');
const jsFiles = fs.readdirSync(SRC).filter((f) => f.endsWith('.js')).sort();
let js = '';
for (const f of jsFiles) {
  js += `\n// ═══════════════════════════════════════════════════════════════════════════\n// ▌ ${f}\n// ═══════════════════════════════════════════════════════════════════════════\n` + read(f).trimEnd() + '\n';
}

const problems = [];
for (const [name, text] of [['ui.html', html], ...jsFiles.map((f) => [f, read(f)])]) {
  if (/<\/script/i.test(text)) problems.push(`${name}: contains literal "</script" — forbidden`);
}
for (const f of jsFiles) {
  if (/^\s*(import\s[^(]|export\s)/m.test(read(f))) problems.push(`${f}: contains import/export statement — forbidden`);
}

const HEADER = `// VALKRYM — single-file build. Three.js is loaded via the importmap (unpkg) with a jsDelivr fallback.
// Each source gets 12 s: a connection that neither answers nor fails must not leave the start screen "loading" forever.
let THREE;
{
  const BOOT_status = (text, isError) => {
    const el = document.getElementById('start-status');
    if (!el) return;
    el.textContent = text;
    if (isError) { el.style.color = '#ff8f6b'; el.style.fontStyle = 'normal'; el.style.animation = 'none'; el.style.maxWidth = '46em'; }
  };
  const BOOT_load = (url) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Zeitüberschreitung beim Laden von ' + url)), 12000);
    import(url).then((m) => { clearTimeout(timer); resolve(m); }, (err) => { clearTimeout(timer); reject(err); });
  });
  try {
    THREE = await BOOT_load('three');
  } catch (BOOT_e1) {
    BOOT_status('Three.js wird über einen zweiten Server geladen …', false);
    try {
      THREE = await BOOT_load('https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js');
      BOOT_status('Die Nornen weben die Welt …', false);
    } catch (BOOT_e2) {
      BOOT_status('Three.js konnte nicht geladen werden – bitte die Internetverbindung prüfen und die Seite neu laden (F5).', true);
      throw BOOT_e2;
    }
  }
}
`;

const page = `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>VALKRYM – Starte deine Saga</title>
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='6' fill='%2310151c'/%3E%3Cpath d='M16 4 28 16 16 28 4 16z' fill='none' stroke='%23c9a25a' stroke-width='2.4' stroke-linejoin='round'/%3E%3Cpath d='M16 10v12M16 16l-4-5M16 16l4-5' fill='none' stroke='%23e9d49a' stroke-width='2.2' stroke-linecap='round'/%3E%3C/svg%3E">
<style>
${css}
</style>
<script type="importmap">
{ "imports": { "three": "https://unpkg.com/three@0.170.0/build/three.module.js", "three/addons/": "https://unpkg.com/three@0.170.0/examples/jsm/" } }
</script>
</head>
<body>
<div id="game"></div>
${html}
<script type="module">
${HEADER}${js}
</script>
</body>
</html>
`;
fs.writeFileSync(OUT, page);

// Syntax check of the bundle (also catches duplicate top-level identifiers across fragments).
const bundle = path.join(BUILD, 'bundle.mjs');
fs.writeFileSync(bundle, `import * as THREE from 'three';\n` + js);
try {
  execFileSync(process.execPath, ['--check', bundle], { stdio: 'pipe' });
} catch (e) {
  problems.push('SYNTAX: ' + String(e.stderr || e.message).split('\n').slice(0, 12).join('\n'));
}
const lines = page.split('\n').length;
console.log(`built ${OUT}: ${jsFiles.length} fragments, ${lines} lines, ${(page.length / 1024).toFixed(0)} KiB`);
if (problems.length) {
  console.error('BUILD PROBLEMS:\n' + problems.join('\n'));
  process.exit(1);
}
console.log('syntax OK');
