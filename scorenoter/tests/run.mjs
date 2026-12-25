// node scorenoter/tests/run.mjs [名前の一部…]　… ブラウザで動かすテスト（tests/ui/）を、すべて、または名前の合うものだけ順に動かす。V=1 で通ったものも出す
import fs from 'node:fs';
import { start } from './lib.mjs';
const want = process.argv.slice(2), dir = new URL('ui/', import.meta.url);
const R = {
  ok: 0, ng: 0, bad: [], group: '',
  is(name, v, info) { if (v) { R.ok++; if (process.env.V) console.log('  ok ' + name); } else { R.ng++; const s = `${R.group}：${name}${info === undefined ? '' : ' ' + (typeof info === 'string' ? info : JSON.stringify(info))}`; R.bad.push(s); console.log('  NG ' + s.slice(0, 2500)); } return !!v; },
  eq(name, a, b) { const x = JSON.stringify(a), y = JSON.stringify(b); return R.is(name, x === y, x === y ? undefined : `${x} ≠ ${y}`); },
  near(name, a, b, e = 1e-6) { return R.is(name, Math.abs(a - b) <= e, `${a} と ${b}（許すのは ${e}）`); },
  note(s) { console.log('  ・' + s); },
};
const B = await start(), t0 = Date.now();
try {
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.mjs')).sort()) {
    const mod = await import(new URL(f, dir));
    for (const [name, fn] of Object.entries(mod.default)) {
      if (want.length ? !want.some(w => f.includes(w) || name.includes(w)) : mod.manual) continue;
      R.group = `${f.replace('.mjs', '')} / ${name}`; console.log('■', R.group);
      /* 前のテストの作品と設定（言語など）を残さない */ { const c = await B.open('/blank'); await c.send('Storage.clearDataForOrigin', { origin: B.url, storageTypes: 'all' }); await c.close(); }
      const pages = [], open = async (u, o) => { const p = await B.open(u, o); pages.push(p); return p; };
      try { await fn(R, open, B); for (const p of pages) R.eq('コンソールにエラーが出ない', p.errors, []); } catch (e) { R.is('最後まで動く', false, String(e.stack || e).split('\n').slice(0, 4).join('\n').slice(0, 600)); for (const [i, p] of pages.entries()) { try { console.log('  画面：', await p.shot(`fail-${i}`)); } catch { } if (p.errors.length) console.log('  ', p.errors.slice(0, 5).join('\n   ')); } }
      for (const p of pages) try { await p.close(); } catch { }
    }
  }
} finally { await B.stop(); }
console.log(`\n${R.ok} 件が通り、${R.ng} 件が違いました（${Math.round((Date.now() - t0) / 1000)} 秒）`);
if (R.ng) console.log(R.bad.map(b => '  NG ' + b.split('\n')[0].slice(0, 200)).join('\n'));
process.exit(R.ng ? 1 : 0);
