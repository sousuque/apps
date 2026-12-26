// node palettia/tests/run.mjs [名前の一部…]　… ブラウザで動かすテスト（tests/ui/）を順に動かす。V=1 で通ったものも出す
// ファイルごとに分かれているので、別々のプロセスで並べて動かせる：run.mjs photo & run.mjs colors & …（speed だけは、ほかと並べずに動かす）
import fs from 'node:fs';
import { start } from './lib.mjs';
// LIMIT=秒 で、その時間を過ぎたら新しいテストを始めずに終わる（残りの名前を出す）。FROM=名前 で、そこから続ける
const want = process.argv.slice(2), LIMIT = +process.env.LIMIT || Infinity, left = []; let from = process.env.FROM || '';
const dir = new URL('ui/', import.meta.url);
const R = { ok: 0, ng: 0, group: '',
  is(name, v, info) { if (v) { R.ok++; if (process.env.V) console.log('  ok ' + name); } else { R.ng++; console.log(`  NG ${R.group}：${name} ${info === undefined ? '' : typeof info === 'string' ? info : JSON.stringify(info)}`.slice(0, 1500)); } return !!v; },
  eq(name, a, b) { const x = JSON.stringify(a), y = JSON.stringify(b); return R.is(name, x === y, x === y ? undefined : `${x} ≠ ${y}`); } };
const B = await start(), t0 = Date.now();
try {
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.mjs')).sort()) {
    if (want.length ? !want.some(w => f.startsWith(w)) : false) continue;
    const mod = await import(new URL(f, dir));
    for (const [name, fn] of Object.entries(mod.default)) {
      R.group = `${f.replace('.mjs', '')} / ${name}`; const t = Date.now();
      if (from) { if (!R.group.includes(from)) continue; from = ''; }
      if (t - t0 > LIMIT * 1000) { left.push(R.group); continue; }
      { const c = await B.open('/blank'); await c.send('Storage.clearDataForOrigin', { origin: B.url, storageTypes: 'all' }); await c.close(); }
      const pages = [], open = async (o, u = '/palettia/') => { const p = await B.open(u, o); pages.push(p); return p; };
      try { await fn(R, open, B); for (const p of pages) R.eq('コンソールにエラーが出ない', p.errors, []); } catch (e) { R.is('最後まで動く', false, String(e.stack || e).split('\n').slice(0, 4).join('\n').slice(0, 700)); for (const [i, p] of pages.entries()) try { console.log('  画面：', await p.shot(`fail-${f}-${i}`)); } catch { } }
      for (const p of pages) try { await p.close(); } catch { }
      console.log(`■ ${R.group}（${((Date.now() - t) / 1000).toFixed(1)} 秒）`);
    }
  }
} finally { await B.stop(); }
console.log(`${R.ok} 件が通り、${R.ng} 件が違いました（${Math.round((Date.now() - t0) / 1000)} 秒）`);
if (left.length) console.log(`まだ動かしていないもの：${left.join('、')}`);
process.exit(R.ng ? 1 : 0);
