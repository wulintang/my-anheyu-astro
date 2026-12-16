import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const targets = [
  'node_modules/@iconify/utils/lib/index.mjs',
  'node_modules/@iconify/utils/lib/index.js',
  'node_modules/@iconify/utils/lib/index.cjs'
];

const patterns = [
  /^\s*import\s*\{[^}]*parseEmojiTestFile[^}]*\}\s*from\s*["'][^"']*emoji\/test\/parse[^"']*["'];?\s*$/gm,
  /^\s*export\s*\{[^}]*parseEmojiTestFile[^}]*\}\s*from\s*["'][^"']*emoji\/test\/parse[^"']*["'];?\s*$/gm,
  /^\s*const\s+\w+\s*=\s*require\(["'][^"']*emoji\/test\/parse[^"']*["']\);?\s*$/gm,
  /^\s*exports\.parseEmojiTestFile\s*=.*$;?\s*$/gm,
  /^\s*parseEmojiTestFile\s*,?\s*$/gm
];

for (const rel of targets) {
  const file = join(root, rel);
  if (!existsSync(file)) continue;
  let src = readFileSync(file, 'utf8');
  let out = src;
  for (const re of patterns) out = out.replace(re, '');
  out = out.replace(/,\s*,/g, ',').replace(/\{\s*,/g, '{').replace(/,\s*\}/g, ' }');
  if (out !== src) {
    writeFileSync(file, out);
    console.log('[patch-iconify] patched', rel);
  }
}
