/* sw.js に、置いておくファイルの一覧と版を書き込む。版は中身から作るので、何かを直したら必ず変わる。
   直したあとに node differ/tools/stamp.mjs を動かす（忘れると tests/sw.test.mjs が知らせる） */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const at = f => new URL('../' + f, import.meta.url), text = f => readFileSync(at(f), 'utf8').replace(/\r\n/g, '\n');
export const FILES = ['index.html', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png', 'css/app.css', 'css/differ.css', 'js/boot.js', 'js/core.js', 'js/store.js', 'js/worker.js', 'js/app.js'];
export function stamped() {
  const now = text('sw.js'), put = (s, v, f) => s.replace(/^const VERSION = .*$/m, v).replace(/^const FILES = .*$/m, f), hash = createHash('sha256').update(put(now, '', ''));
  for (const f of FILES) hash.update(f).update(f.endsWith('.png') ? readFileSync(at(f)) : text(f));
  return { now, next: put(now, `const VERSION = '${hash.digest('hex').slice(0, 12)}';`, `const FILES = ${JSON.stringify(FILES)};`) };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { now, next } = stamped();
  if (now !== next) writeFileSync(at('sw.js'), next);
  console.log(now === next ? '版は変わっていません' : '版を更新しました', next.match(/VERSION = '(\w+)'/)[1]);
}
