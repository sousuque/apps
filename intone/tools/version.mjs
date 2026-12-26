// サービスワーカーの版（sw.js の V）を、中身から作り直す。intone のファイルを直したら、コミットの前に動かす
//   node intone/tools/version.mjs
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = new URL('../', import.meta.url), SW = new URL('sw.js', ROOT);
export function version() {
  const s = fs.readFileSync(SW, 'utf8'), now = s.match(/const V = '(\w+)'/)[1], files = eval(s.match(/const FILES = (\[.*?\]);/s)[1]), h = createHash('sha256');
  const body = f => { const b = fs.readFileSync(new URL(f === './' ? 'index.html' : f, ROOT)); return /\.png$/.test(f) ? b : b.toString('utf8').replace(/\r\n/g, '\n'); }; // 改行の違いで変わらないようにする
  for (const f of files) h.update(f + '\0').update(body(f));
  h.update(s.replace(/\r\n/g, '\n').replace(/const V = '\w+'/, ''));
  return { now, want: h.digest('hex').slice(0, 8), files };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { now, want } = version();
  if (now !== want) fs.writeFileSync(SW, fs.readFileSync(SW, 'utf8').replace(/const V = '\w+'/, `const V = '${want}'`));
  console.log(now === want ? `版は ${now} のまま` : `版を ${now} から ${want} にしました`);
}
