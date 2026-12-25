// node atelia/tests/run.mjs [名前の一部…]　… 画面を操作するテスト（tests/ui/）を順に動かす。V=1 で通ったものも出す
import fs from 'node:fs';
import { start, report } from './lib.mjs';
const want = process.argv.slice(2), dir = new URL('./ui/', import.meta.url), R = report();
const files = fs.readdirSync(dir).filter(f => f.endsWith('.ui.mjs')).sort((a, b) => (a !== 'compat.ui.mjs') - (b !== 'compat.ui.mjs') || a.localeCompare(b));
const B = await start(), t0 = Date.now();
try {
  for (const f of files) {
    const mod = await import(new URL(f, dir));
    for (const [name, fn] of Object.entries(mod.default)) {
      if (want.length && !want.some(w => f.includes(w) || name.includes(w))) continue;
      R.group = `${f.replace('.ui.mjs', '')} / ${name}`;
      console.log('■', R.group);
      const pages = [], open = async (u, o) => { const p = await B.open(u, o); pages.push(p); return p; };
      try { await fn(R, open, B); for (const p of pages) R.eq('コンソールにエラーが出ない', p.errors, []); } catch (e) { R.is('最後まで動く', false, e.stack || String(e)); for (const [i, p] of pages.entries()) { try { console.log('  画面：', await Promise.race([p.shot(`fail-${i}`), new Promise(r => setTimeout(r, 8000, '（写真を撮れません）'))])); } catch { } if (p.errors.length) console.log('  ', p.errors.slice(0, 5).join('\n   ')); } }
      for (const p of pages) try { await p.close(); } catch { }
    }
  }
} finally { await B.stop(); }
console.log(`\n${R.ok} 件が通り、${R.ng} 件が違いました（${Math.round((Date.now() - t0) / 1000)} 秒）`);
if (R.ng) console.log(R.bad.map(b => '  NG ' + b).join('\n'));
process.exit(R.ng ? 1 : 0);
