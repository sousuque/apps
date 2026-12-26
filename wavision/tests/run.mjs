// node wavision/tests/run.mjs [名前の一部…]　… すべて、または名前の合うテストを順に動かす。V=1 で通ったものも出す
import fs from 'node:fs';
import { report, start } from './lib.mjs';
const want = process.argv.slice(2), dir = new URL('.', import.meta.url), R = report(), t0 = Date.now(); let B = null;
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.test.mjs')).sort()) {
  const mod = await import(new URL(f, dir));
  for (const [name, fn] of Object.entries(mod.default)) {
    R.group = `${f.replace('.test.mjs', '')} / ${name}`; if (want.length && !want.some(w => R.group.includes(w))) continue;
    console.log('■', R.group); const pages = []; let ctx = null; const open = async (u, o) => { B ??= await start(); ctx ??= (await B.send('Target.createBrowserContext')).browserContextId; const p = await B.open(u, { ...o, ctx }); // 1 件ごとに、保存領域を分ける
      pages.push(p); return p; };
    try { await fn(R, open); for (const p of pages) R.eq('コンソールにエラーが出ない', p.errors, []); } catch (e) { R.is('最後まで動く', false, e.stack || String(e)); for (const [i, p] of pages.entries()) { console.log('  エラー：', p.errors); try { console.log('  画面：', await Promise.race([p.shot('fail-' + i), new Promise(r => setTimeout(r, 5000, '撮れません'))])); } catch { } } }
    for (const p of pages) try { await p.close(); } catch { } if (ctx) await B.send('Target.disposeBrowserContext', { browserContextId: ctx }).catch(() => { });
  }
}
await B?.stop(); console.log(`\n${R.ok} 件が通り、${R.ng} 件が違いました（${Math.round((Date.now() - t0) / 1000)} 秒）`); if (R.ng) console.log(R.bad.map(b => '  NG ' + b).join('\n')); process.exit(R.ng ? 1 : 0);
