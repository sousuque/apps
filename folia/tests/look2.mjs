// 見た目の確認：ダーク・狭い幅・スマホ・右開きの縦書き。node folia/tests/look2.mjs [出力フォルダ]
import fs from 'node:fs'; import { start, ready, wait, OUT } from './lib.mjs';
const out = process.argv[2] || OUT; fs.mkdirSync(out, { recursive: true }); const B = await start();
const make = p => p.ev(async () => {
  const F = []; for (let i = 0; i < 9; i++) { const v = i % 4 === 1; F.push(await K.photo(`IMG_${1000 + i}.jpg`, v ? 800 : 1200, v ? 1200 : 800, { color: `hsl(${200 + i * 12},35%,${35 + i * 4}%)`, at: `2026:12:20 10:0${i}:00` })); }
  await __folia.start(K.M.newBook({ name: '冬の羽田', bind: 'right' })); await __folia.importPhotos(F); const S = __folia.S, M = K.M, P = S.book.photos.map(q => q.id), cap = (g, i, t, m = {}) => { g.items.push(M.newText('caption', 'right', { for: g.items[i].id, text: t, ...m })); return g; };
  __folia.change({ ...S.book, author: '作者', photos: S.book.photos.map((q, i) => ({ ...q, rate: [1, 1, 2, 1, 3, 1, 1, 1, 0][i] })), pages: [M.newPage(10, [], [M.newText('title', 'right', { text: '冬の羽田' })]), cap(M.newPage(2, [P[0]]), 0, '展望デッキから見た富士山。二〇二六年十二月、「風の強い夕方」だった。'), cap(cap(M.newPage(4, [P[2], P[3]]), 0, '離陸を待つ機体'), 1, '夕日。', { vert: false }), cap(M.newPage(8, [P[5]]), 0, '見開きの写真に重ねた説明、12 月 26 日。', { color: '#ffffff' }), M.newPage(6, [P[6], P[7], P[1]]), M.newPage(10, [], [M.newText('colophon', 'right', { text: M.colophonText({ name: '冬の羽田', author: '作者' }) })])] }, 't');
});
try {
  const shot = async (p, n) => { await wait(450); fs.copyFileSync(await p.shot(n), `${out}/${n}.png`); }, dark = p => p.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
  const p = await ready((u, o) => B.open(u, o)); await dark(p); await make(p); await p.ev(() => { __folia.S.view = 'edit'; __folia.S.spread = 1; __folia.redraw(); }); await wait(900); await shot(p, 'd1-edit'); await p.ev(() => { __folia.Edit.goSpread(2); }); await shot(p, 'd2-spread'); await p.key('3'); await wait(400); await shot(p, 'd3-over'); await p.key('1'); await p.ev(() => __folia.Cull.setGrid(true)); await shot(p, 'd4-grid'); await p.ev(() => __folia.goHome()); await wait(500); await p.ev(() => document.querySelector('#recent').scrollIntoView()); await shot(p, 'd5-home'); await p.close();
  const q = await ready((u, o) => B.open(u, o), { width: 900, height: 1100 }); await make(q); await q.ev(() => { __folia.S.view = 'edit'; __folia.S.spread = 1; __folia.redraw(); }); await q.click('#pr'); await wait(500); await shot(q, 'n1-900'); await q.close();
  const m = await ready((u, o) => B.open(u, o), { width: 390, height: 780, mobile: true }); await shot(m, 'm1-home'); await make(m); await shot(m, 'm2-cull'); await m.click('#modes [data-view=over]'); await shot(m, 'm3-over'); await m.ev(() => __folia.View.open(2)); await shot(m, 'm4-view'); await m.ev(() => __folia.View.close());
} finally { await B.stop(); }
process.exit(0);
