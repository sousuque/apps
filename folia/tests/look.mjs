// 画面を目で確かめるための絵を撮る：node folia/tests/look.mjs [出力フォルダ]
import fs from 'node:fs'; import { start, ready, wait, OUT } from './lib.mjs';
const out = process.argv[2] || OUT; fs.mkdirSync(out, { recursive: true }); const B = await start();
try {
  const p = await ready((u, o) => B.open(u, o)); const shot = async n => { await wait(350); fs.copyFileSync(await p.shot(n), `${out}/${n}.png`); console.log(n); }; await shot('01-home');
  await p.ev(async () => { const F = []; for (let i = 0; i < 24; i++) { const v = i % 4 === 1, w = v ? 1200 : 1800, h = v ? 1800 : 1200; F.push(await K.photo(`IMG_${1000 + i}.jpg`, w, h, { noise: i + 1, at: `2026:12:${String(10 + (i / 8 | 0))} 10:${String(i).padStart(2, '0')}:00`, model: 'PENTAX K-1 Mark II' })); } await __folia.start(__folia.S.book || (await import('/folia/js/model.js')).newBook({ name: '冬の羽田' })); await __folia.importPhotos(F); }); await wait(800); await shot('02-cull');
  await p.key('p'); await p.key('u'); await p.key('x'); for (let i = 0; i < 18; i++) await p.key('p'); await shot('03-rated'); await p.key('3'); await shot('04-empty-over');
  await p.ev(() => { document.querySelector('#over .btn').click(); }); await wait(500); await shot('05-auto'); await p.ev(() => document.querySelector('dialog[open] .pri').click()); await wait(1500); await shot('06-over'); await p.ev(() => { __folia.Edit.goPage(__folia.S.book.pages[1].id); }); await p.key('2'); await wait(900); await shot('07-edit');
  await p.ev(() => { const S = __folia.S, g = S.book.pages.flatMap(p => p.items).find(i => i.photo); const pg = S.book.pages.find(p => p.items.includes(g)); __folia.Edit.goPage(pg.id, g.id); __folia.redraw(); }); await wait(400); await shot('08-photo'); await p.key('Enter'); await shot('09-crop'); await p.key('Escape');
  await p.ev(() => { __folia.Edit.goPage(__folia.S.book.pages[0].id, __folia.S.book.pages[0].items[0].id); __folia.redraw(); }); await wait(400); await shot('10-text'); await p.key('Ctrl+e'); await wait(500); await shot('11-export'); await p.key('Escape'); await p.key('f'); await p.key('PageDown'); await wait(500); await shot('12-view'); await p.key('Escape');
  console.log('エラー', p.errors);
} finally { await B.stop(); }
process.exit(0);
