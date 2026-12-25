// 第 4 回の機能を足す前の版（/__base3/）で作った、第 3 回の機能を全部入れた作品が、同じ見た目で開けるかを比べる
import { kit, save, pdfPng, readB64 } from '../lib.mjs';
import { sink } from '../sink.mjs';

const look = async (doc, open = true) => {
  if (open) await K.load(doc); const ab = artboards()[0], sum = async u => [...new Uint8Array(await crypto.subtle.digest('SHA-1', u))].map(v => v.toString(16).padStart(2, '0')).join(''), hash = c => sum(c.getContext('2d').getImageData(0, 0, c.width, c.height).data), r = {};
  for (let i = 0; i < 2; i++) await renderWarm(() => K.art()); await __wait(150);
  fitAll(); S.sel = []; FXCACHE.clear(); invalidateRender(); render(false); for (let i = 0; i < 100 && FXRUN.size; i++) await __wait(50); render(false); r.画面 = await sum(ctx.getImageData(0, 0, cv.width, cv.height).data);
  for (const s of [1, 2]) r[`PNG ${s} 倍`] = await hash(await renderWarm(() => renderArtboardCanvas(ab, s, s === 2, null)));
  r.SVG = await renderWarm(() => exportSVG({ scope: 'ab' }, ab)); r.Moxion = JSON.stringify(moxionPlan(ab, false).layers.map(({ canvas, ...l }) => l)); r.moviedit = await hash(await renderWarm(() => renderArtboardCanvas(ab, 2, true, null)));
  r.保存 = await sum(new TextEncoder().encode(JSON.stringify([K.json().children, K.json().symbols]))); return r;
};
export default {
  '第 3 回の作品の見た目が変わらない': async (R, open) => {
    const a = await open('/__base3/atelia/'); await kit(a); await a.ev(() => K.fresh(800, 600)); await sink(a);
    // 前の版だけにある機能のほかに、縦書き・パス上の文字・ラベルも入れる
    await a.ev(() => {
      const t = (o, x) => K.add('text', o, x); t({ x: 700, y: 480 }, { content: '縦、（書）ー12', size: 22, vertical: true }); t({ x: 650, y: 480, h: 100 }, { content: '枠の縦書きは折り返す', size: 18, vertical: true, autoW: false, align: 'justify', before: .3 });
      K.add('ellipse', { x: 20, y: 200, w: 90, h: 70, label: '図形の\n文字', diagram: true, fills: [solid('#ffe066')] }); const i = S.sel[0]; K.add('connector', { route: 'curve', from: { id: i, side: 'r', x: 0, y: 0 }, to: { x: 300, y: 430 }, label: '線の文字' });
      const e = K.add('path', { x: 560, y: 520, w: 100, h: 60, vb: [100, 60], d: 'M0 60C20 0 80 0 100 60', rule: 'nonzero', fills: [] }); startPathText({ n: N(e), si: 0, frac: 0 }); const n = N(S.editing); n.text.content = 'パス上の字'; Object.assign(n.text, { size: 18, runs: [{ n: 2, color: '#d6336c' }, { n: 3 }] }); S.editNew = false; finishTextEdit(); fitPathText(n); syncConnectors(); commit('x');
    });
    const doc = await a.ev(() => K.json()), b = await open('/atelia/'); await kit(b); await a.front(); const x = await a.ev(look, doc); await b.front(); const y = await b.ev(look, doc);
    for (const k of Object.keys(x)) R.is(`${k} が同じ`, x[k] === y[k], k === 'SVG' || k === 'Moxion' ? (() => { let i = 0; while (x[k][i] === y[k][i] && i < x[k].length) i++; return [x[k].slice(i - 80, i + 160), y[k].slice(i - 80, i + 160)]; })() : [x[k], y[k]]);
    // PDF は中の書き方が変わるので、絵にして比べる
    const pics = []; for (const [p, k] of [[a, 'old'], [b, 'new']]) { await p.front(); const f = await save(p, `compat4-${k}.pdf`, async () => K.b64((await buildVectorPDF({ ab: artboards()[0].id, scope: 'ab', scale: 2, q: 95 })).blob)), png = pdfPng(f, 1); if (png) pics.push('data:image/png;base64,' + readB64(png)); }
    if (pics.length === 2) { const d = await b.ev(async (u, v) => { const a = K.art(), [x, y] = [await K.draw(u, 800, 600), await K.draw(v, 800, 600)]; return { pair: K.diff(x, y, 40), old: K.diff(a, x, 60), now: K.diff(a, y, 60) }; }, ...pics); R.is('PDF は、前の版より画面に近いか同じ', d.now.n <= d.old.n + .02, d); R.is('PDF が大きく変わらない', d.pair.n < 1, d); }
  },
};
