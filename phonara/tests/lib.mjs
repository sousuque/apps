/* 画面のテストの土台。Chrome の動かし方は arborant/tests/lib.mjs のものを使う */
import * as chrome from '../../arborant/tests/lib.mjs';
export const { wait } = chrome;
export async function open(B, size = {}, { pre, path = '/phonara/' } = {}) {
  const p = await B.open(null, size);
  /* 画面の書体は取りに行かない（つながらないのを待つと遅い） */
  await p.send('Network.enable'); await p.send('Network.setBlockedURLs', { urls: ['*://fonts.googleapis.com/*', '*://fonts.gstatic.com/*'] });
  if (pre) await p.send('Page.addScriptToEvaluateOnNewDocument', { source: pre });
  /* CSP で eval が使えないので、ページの中の処理は直接渡す */
  p.ev = async (fn, ...args) => {
    const r = await p.send('Runtime.evaluate', { expression: `(${fn})(${args.map(a => JSON.stringify(a) ?? 'undefined').join(',')})`, awaitPromise: true, returnByValue: true, userGesture: true });
    if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception?.description || r.exceptionDetails.text) + '\n  ← ' + String(fn).slice(0, 200)); return r.result.value;
  };
  p.ready = async () => { for (let i = 0; i < 600; i++) { try { if (await p.ev(() => document.documentElement.dataset.ready === '1')) return; } catch { } await wait(25); } throw new Error('開けません ' + p.errors.join('\n')); };
  p.load = async () => { await p.send('Page.navigate', { url: B.url + path }); await wait(60); await p.ready(); };
  p.reload = async () => { await p.send('Page.reload'); await wait(100); await p.ready(); };
  p.tab = async t => { await p.ev(t => document.querySelector(`.tabs3 [data-tab=${t}]`).click(), t); await wait(60); };
  p.val = s => p.ev(s => document.querySelector(s).value, s); p.text = s => p.ev(s => document.querySelector(s).textContent, s);
  p.push = async s => { await p.ev(s => { const b = document.querySelector(s); if (!b || b.disabled) throw new Error('押せない：' + s); b.click(); }, s); await wait(30); };
  p.menu = async (id, label) => { await p.push('#' + id); await p.ev(l => { const b = [...document.querySelectorAll('.menu:not(.out) .mi')].find(x => x.firstChild.textContent === l); if (!b || b.disabled) throw new Error('押せない：' + l); b.click(); }, label); await wait(60); };
  p.saved = () => p.until(() => document.querySelector('#state').textContent === '保存済み');
  await p.load(); return p;
}
/* Chrome を 1 つだけ動かし、組を順に進める。組ごとに別のポートで配るので、保存領域は混ざらない。引数で組を選べる */
export async function run(T) {
  const want = process.argv.slice(2), names = Object.keys(T).filter(k => !want.length || want.includes(k)); let bad = 0; const B = await chrome.start();
  for (const k of names) {
    const t = Date.now(), srv = await chrome.serve(), pages = [], G = { ...B, url: srv.url, open: async (...a) => { const p = await B.open(...a); pages.push(p); return p; } };
    try { await T[k](G); console.log('✔', k, `${((Date.now() - t) / 1000).toFixed(1)} 秒`); } catch (e) { bad++; console.log('✖', k, e.stack, pages.map(p => p.errors.join('\n')).join('\n')); }
    for (const p of pages) await p.close().catch(() => { }); srv.close();
  }
  await Promise.race([B.stop(), wait(2500)]); process.exit(bad ? 1 : 0);
}
