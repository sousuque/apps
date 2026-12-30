// ガイドを確かめる： node .guide/check.mjs (アプリ) [画面を撮って置くフォルダ]
// リンク・画像・音・動画が開けるか、横にはみ出さないか、本文の画面の文（class="ui"）がアプリにあるか
import fs from 'node:fs'; import path from 'node:path';
import { start, wait, ROOT } from '../wavision/tests/lib.mjs';
const [, , app, out] = process.argv, dir = path.join(ROOT, app), g = fs.readFileSync(path.join(dir, 'guide.html'), 'utf8'); let bad = 0;
const src = []; const walk = d => { for (const f of fs.readdirSync(d, { withFileTypes: true })) if (f.isDirectory()) { if (!/^(tests|tools|vendor|node_modules|guide-)/.test(f.name)) walk(path.join(d, f.name)); } else if (/\.(html|js)$/.test(f.name) && f.name !== 'guide.html') src.push(fs.readFileSync(path.join(d, f.name), 'utf8')); }; walk(dir); for (const f of ['applink.js', 'keep.js']) src.push(fs.readFileSync(path.join(ROOT, f), 'utf8'));
const all = src.join('\n'), dec = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
for (const t of new Set([...g.matchAll(/class="ui">([^<]+)</g)].map(m => dec(m[1])))) if (!all.includes(t)) console.log('アプリの中に見つからない文（組み立てて出す文なら問題ない）：', t);
const B = await start();
try {
  for (const [n, o] of [['pc', {}], ['phone', { width: 390, height: 844, mobile: true }]]) {
    const p = await B.open(null, o); await p.goto(`/${app}/guide.html`); await p.until(() => document.readyState === 'complete');
    const r = await p.ev(async () => { const I = [...document.images], bad = []; I.forEach(i => { i.loading = 'eager'; }); await Promise.all(I.map(i => i.decode().catch(() => bad.push(i.src)))); for (const l of document.querySelectorAll('a[href]')) { const h = l.getAttribute('href'); if (h[0] === '#' ? !document.querySelector(h) : !/^https?:/.test(h) && !(await fetch(l.href)).ok) bad.push(h); } for (const m of document.querySelectorAll('audio,video')) { m.preload = 'auto'; await new Promise(r => { m.onloadedmetadata = r; m.onerror = m.onstalled = () => { bad.push(m.src); r(); }; m.load(); }); } return { 画像: I.length, 章: document.querySelectorAll('main section').length, はみ出し: Math.max(0, document.documentElement.scrollWidth - innerWidth), 開けない: bad }; });
    console.log(n, JSON.stringify(r), p.errors.length ? p.errors : ''); if (r.はみ出し || r.開けない.length || p.errors.length) bad++;
    if (out) for (const [i, y] of [0, .06, .18, .36, .6].entries()) { await p.ev(y => { document.documentElement.style.scrollBehavior = 'auto'; scrollTo(0, y * document.body.scrollHeight); }, y); await wait(250); fs.writeFileSync(path.join(out, `${app}-${n}-${i}.png`), Buffer.from((await p.send('Page.captureScreenshot', { format: 'png' })).data, 'base64')); }
    await p.close();
  }
} finally { await B.stop(); }
console.log(bad ? 'NG' : 'OK'); process.exit(bad ? 1 : 0);
