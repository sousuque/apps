// node vertexia/tests/run.mjs [名前の一部…]　… ブラウザで動かすテスト（tests/ui/）。1 件ごとに分け、Chrome を 2 つ並べて動かす。V=1 で通ったものも出す、J=1 で 1 つずつ
import fs from 'node:fs';
import { start } from './lib.mjs';
const want = process.argv.slice(2), dir = new URL('ui/', import.meta.url), J = +process.env.J || 2, t0 = Date.now(), all = [], bad = []; let ok = 0;
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.mjs')).sort()) { const mod = await import(new URL(f, dir)); for (const [name, fn] of Object.entries(mod.default)) if (!want.length || want.some(w => f.includes(w) || name.includes(w))) all.push({ group: `${f.replace('.mjs', '')} / ${name}`, fn, slow: +mod.slow?.[name] || 1, solo: !!mod.solo?.includes(name) }); }
all.sort((a, b) => b.slow - a.slow);
const solo = all.filter(c => c.solo), many = all.filter(c => !c.solo); // 速さを測るもの（solo）は、ほかと並べずに、あとから 1 つずつ動かす
async function worker(id, all) {
  const B = await start();
  try {
    for (let c; c = all.shift();) {
      const t = Date.now(), log = [], R = { is(n, v, info) { if (v) { ok++; if (process.env.V) log.push('  ok ' + n); } else { const s = `${n}${info === undefined ? '' : ' ' + (typeof info === 'string' ? info : JSON.stringify(info))}`; bad.push(c.group + '：' + s); log.push('  NG ' + s.slice(0, 1500)); } return !!v; }, eq(n, a, b) { const x = JSON.stringify(a), y = JSON.stringify(b); return R.is(n, x === y, x === y ? undefined : `${x} ≠ ${y}`); } };
      { const q = await B.open('/blank'); await q.send('Storage.clearDataForOrigin', { origin: B.url, storageTypes: 'all' }); await q.close(); }
      const pages = [], open = async (u, o) => { const p = await B.open(u, o); pages.push(p); return p; };
      try { await c.fn(R, open, B); for (const p of pages) R.eq('コンソールにエラーが出ない', p.errors, []); } catch (e) { R.is('最後まで動く', false, String(e.stack || e).split('\n').slice(0, 4).join('\n').slice(0, 700)); for (const [i, p] of pages.entries()) try { log.push('  画面：' + await p.shot(`fail-${id}-${i}-${c.group.replace(/[^\p{L}\d]+/gu, '_').slice(0, 40)}`)); if (p.errors.length) log.push('  エラー：' + p.errors.join('\n').slice(0, 800)); } catch { } }
      for (const p of pages) try { await p.close(); } catch { }
      console.log(`■ ${c.group}（${((Date.now() - t) / 1000).toFixed(1)} 秒）${log.length ? '\n' + log.join('\n') : ''}`);
    }
  } finally { await B.stop(); }
}
await Promise.all(Array.from({ length: Math.min(J, many.length) }, (_, i) => worker(i, many))); if (solo.length) await worker(9, solo);
console.log(`\n${ok} 件が通り、${bad.length} 件が違いました（${Math.round((Date.now() - t0) / 1000)} 秒）`); process.exit(bad.length ? 1 : 0);
