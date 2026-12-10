// Syntax-check one or more fragments: node tools/check.mjs src/40-player.js [...]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let bad = 0;
for (const arg of process.argv.slice(2)) {
  const file = path.isAbsolute(arg) ? arg : path.resolve(ROOT, arg);
  const src = fs.readFileSync(file, 'utf8');
  if (/^\s*(import\s[^(]|export\s)/m.test(src)) { console.error(`${arg}: import/export statements are forbidden`); bad++; }
  if (/<\/script/i.test(src)) { console.error(`${arg}: literal "</script" is forbidden`); bad++; }
  const tmp = path.join(os.tmpdir(), `valkrym-check-${process.pid}-${path.basename(file)}.mjs`);
  fs.writeFileSync(tmp, src);
  try { execFileSync(process.execPath, ['--check', tmp], { stdio: 'pipe' }); console.log(`${arg}: syntax OK (${src.split('\n').length} lines)`); }
  catch (e) { console.error(`${arg}: SYNTAX ERROR\n` + String(e.stderr || e.message).split('\n').slice(0, 10).join('\n')); bad++; }
  fs.unlinkSync(tmp);
}
process.exit(bad ? 1 : 0);
