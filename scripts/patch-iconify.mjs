import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const base = join(root, 'node_modules', '@iconify', 'utils', 'lib');

for (const entry of ['index.mjs', 'index.js', 'index.cjs']) {
  const file = join(base, entry);
  if (!existsSync(file)) continue;
  const src = readFileSync(file, 'utf8');
  const out = src
    .split('\n')
    .filter(
      (line) =>
        !line.includes('emoji/test/') &&
        !line.includes('emoji/_test/') &&
        !/^\s*exports\.\w+\s*=\s*emoji_test_\w+\./.test(line)
    )
    .join('\n');
  if (out !== src) {
    writeFileSync(file, out);
    console.log('[patch-iconify] patched', entry);
  }
}
