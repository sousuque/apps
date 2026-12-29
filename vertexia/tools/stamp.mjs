/* sw.js に、端末に置くファイルの一覧と版を書き込む。版は中身から作るので、何かを直したら必ず変わる。
   直したあとに node vertexia/tools/stamp.mjs を動かす（忘れると tests/calc.test.mjs が知らせる） */
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const at = f => new URL('../' + f, import.meta.url), walk = d => readdirSync(at(d), { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(d + e.name + '/') : [d + e.name]);
export const list = () => ['index.html', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png', ...['css/', 'js/', 'vendor/'].flatMap(walk).filter(f => !/LICENSE|OFL|vendor\/fonts\//.test(f)).sort()];
export function stamped() {
  const body = readFileSync(at('sw.js'), 'utf8').replace(/\r\n/g, '\n'), files = list(), hash = createHash('sha256').update(body.replace(/^const VERSION = .*$/m, '').replace(/^const FILES = .*$/m, ''));
  /* 改行の違い（Windows の CRLF）で版が変わらないようにそろえる */
  for (const f of files) hash.update(f).update(/\.(m?js|css|html|svg|webmanifest)$/.test(f) ? readFileSync(at(f), 'utf8').replace(/\r\n/g, '\n') : readFileSync(at(f)));
  return { now: body, next: body.replace(/^const VERSION = .*$/m, `const VERSION = '${hash.digest('hex').slice(0, 12)}';`).replace(/^const FILES = .*$/m, `const FILES = ${JSON.stringify(files)};`) };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { now, next } = stamped(); if (now !== next) writeFileSync(at('sw.js'), next);
  console.log(now === next ? '版は変わっていません' : '版を更新しました', next.match(/VERSION = '(\w+)'/)[1]);
}
