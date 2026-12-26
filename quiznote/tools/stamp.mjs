/* sw.js に、置いておくファイルの一覧と版を書き込む。版は中身から作るので、何かを直したら必ず変わる。
   直したあとに node quiznote/tools/stamp.mjs を動かす（忘れると tests/sw.test.mjs が知らせる） */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const at = f => new URL('../' + f, import.meta.url);
export const FILES = ['index.html', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png', 'css/app.css', 'css/quiznote.css', 'js/theme.js', 'js/core.js', 'js/store.js', 'js/app.js'];
export function stamped() {
  const body = readFileSync(at('sw.js'), 'utf8').replace(/\r\n/g, '\n');
  const rest = body.replace(/^const VERSION = .*$/m, '').replace(/^const FILES = .*$/m, '');
  const hash = createHash('sha256').update(rest);
  /* 改行の違い（Windows の CRLF）で版が変わらないようにそろえる */
  for (const f of FILES) hash.update(f).update(/\.png$/.test(f) ? readFileSync(at(f)) : readFileSync(at(f), 'utf8').replace(/\r\n/g, '\n'));
  return { now: body, next: body.replace(/^const VERSION = .*$/m, `const VERSION = '${hash.digest('hex').slice(0, 12)}';`).replace(/^const FILES = .*$/m, `const FILES = ${JSON.stringify(FILES)};`) };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { now, next } = stamped();
  if (now !== next) writeFileSync(at('sw.js'), next);
  console.log(now === next ? '版は変わっていません' : '版を更新しました', next.match(/VERSION = '(\w+)'/)[1]);
}
