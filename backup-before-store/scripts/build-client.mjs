// Turns shared/src/*.ts into browser-ready JavaScript in client/shared/ using Node's built-in type stripper.
// No bundler and no npm install needed.
import { readdirSync, readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'shared/src'), out = join(root, 'client/shared');
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
for (const f of readdirSync(src).filter(f => f.endsWith('.ts'))) {
  let js = stripTypeScriptTypes(readFileSync(join(src, f), 'utf8'), { mode: 'strip' });
  js = js.replace(/(from\s+['"]\.\/[\w-]+)\.ts(['"])/g, '$1.js$2').replace(/(export\s+\*\s+from\s+['"]\.\/[\w-]+)\.ts(['"])/g, '$1.js$2');
  writeFileSync(join(out, f.replace(/\.ts$/, '.js')), js);
}
console.log('client/shared built');
