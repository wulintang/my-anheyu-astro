import { readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const base = join(root, 'node_modules', '@iconify', 'utils', 'lib');
const emojiDir = join(base, 'emoji');
const srcDir = join(emojiDir, 'test');
const dstDir = join(emojiDir, '_test');

function copyDir(src, dst) {
  mkdirSync(dst, { recursive: true });
  for (const name of readdirSync(src)) {
    const from = join(src, name);
    const to = join(dst, name);
    if (statSync(from).isDirectory()) copyDir(from, to);
    else writeFileSync(to, readFileSync(from));
  }
}

function walk(dir) {
  for (const name of readdirSync(dir)) {
    const file = join(dir, name);
    if (statSync(file).isDirectory()) walk(file);
    else if (/\.(mjs|cjs|js)$/.test(name)) {
      const src = readFileSync(file, 'utf8');
      const out = src
        .replaceAll('emoji/test/', 'emoji/_test/')
        .replaceAll('../test/', '../_test/')
        .replaceAll('./test/', './_test/');
      if (out !== src) {
        writeFileSync(file, out);
        console.log('[patch-iconify] patched', file.slice(root.length + 1));
      }
    }
  }
}

if (existsSync(srcDir) && !existsSync(dstDir)) {
  copyDir(srcDir, dstDir);
  console.log('[patch-iconify] copied emoji/test -> emoji/_test');
}
walk(base);

const pkgPath = join(root, 'node_modules', '@iconify', 'utils', 'package.json');
if (existsSync(pkgPath)) {
  const src = readFileSync(pkgPath, 'utf8');
  const out = src.replaceAll('emoji/test/', 'emoji/_test/');
  if (out !== src) {
    writeFileSync(pkgPath, out);
    console.log('[patch-iconify] patched package.json');
  }
}
