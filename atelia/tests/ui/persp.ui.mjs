// 遠近変形：置いた場所によって消えないこと、今まで描けていたものが 1 画素も変わらないこと
import fs from 'node:fs';
import { ready, kit, at, save, pdfPng, readB64, wait } from '../lib.mjs';

const Q = [[0, 0], [1, .2], [1, .8], [0, 1]];
const kitP = p => p.ev(async () => {
  window.__pic = K.asset(300, 200, x => { x.fillStyle = '#c33'; x.fillRect(0, 0, 300, 200); x.fillStyle = '#36c'; x.fillRect(150, 100, 150, 100); x.fillStyle = '#fc0'; x.fillRect(20, 20, 60, 40); }); await imagesReady();
  // kind は image・group・frame（画像フレーム）
  window.__warp = (kind, q, x, y, w, h, o = {}) => {
    const im = mkNode('image', { asset: __pic, x, y, w, h, ix: 0, iy: 0, iw: w, ih: h, ...(kind === 'image' ? o : {}) }), dst = q.map(([u, v]) => toDoc(im, u * w, v * h)); if (kind === 'image') { im.quad = q; return im; }
    const g = kind === 'group' ? mkNode('group', { children: [im, mkNode('ellipse', { x: x + w * .3, y: y + h * .3, w: w * .4, h: h * .4, fills: [solid('#0a0', .7)] })] }) : mkNode('group', { mask: true, children: [mkNode('rect', { x, y, w, h, fills: [solid('#000')] }), im] }); g.persp = { src: corners(im), dst }; return g;
  };
  window.__one = n => { artboards()[0].children = [n]; reindex(); return renderArtboardCanvas(artboards()[0], 1, true, null); };
  window.__count = (c, th = 0) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) n += d[i] > th; return n; };
});

export default {
  'どこに置いても、同じ形に描ける': async (R, open) => {
    const p = await ready(open, { w: 1500, h: 900 }); await kitP(p);
    for (const kind of ['image', 'group', 'frame']) {
      const r = await p.ev(async (kind, Q) => {
        const cut = (n, x, y) => { const c = __one(n); return K.image(120, 90, k => k.drawImage(c, x - 10, y - 10, 120, 90, 0, 0, 120, 90)); }, base = cut(__warp(kind, Q, 20, 20, 100, 67), 20, 20), bad = [];
        for (const [x, y] of [[100, 20], [160, 20], [166.6666666667, 20], [167, 20], [170, 20], [200, 20], [300, 500], [800, 40], [1300, 800]]) { const n = __warp(kind, Q, x, y, 100, 67); if (Math.round(x) !== x) { if (!(__count(__one(n)) > 4000)) bad.push([x, y, 'null']); continue; } const d = K.diff(base, cut(n, x, y), 24); if (d.n > 1) bad.push([x, y, d.n]); } return { bad, n: __count(base) };
      }, kind, Q); R.is(`${kind}：もとの絵がある`, r.n > 4000, r.n); R.eq(`${kind}：場所で変わらない`, r.bad, []);
    }
    const r = await p.ev(async () => { let s = 11; const rnd = () => (s = Math.imul(s ^ s >>> 15, 2246822519) + 12345 >>> 0) / 2 ** 32, bad = []; let n = 0; for (let i = 0; i < 300; i++) { const q = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([a, b]) => [a + (rnd() - .5) * .8, b + (rnd() - .5) * .8]), w = 60 + rnd() * 400, h = 60 + rnd() * 300, x = rnd() * 1000, y = rnd() * 500; const D = q.map(([u, v]) => ({ x: x + u * w, y: y + v * h })); if (!convexQuad(D) || D.some(d => d.x < 0 || d.y < 0 || d.x > 1500 || d.y > 900)) continue; n++; const a = q.reduce((t, p, i) => { const o = q[(i + 1) % 4]; return t + (p[0] * o[1] - o[0] * p[1]) / 2; }, 0) * w * h, c = __count(__one(__warp('image', q, x, y, w, h)), 127); if (Math.abs(c - a) > a * .03 + 40) bad.push([i, Math.round(a), c]); } return { n, bad }; });
    // 縁のにじみで 2% ほど狭くなる（以前から描けていた形でも同じ）
    R.is('でたらめな形と位置でも、四隅の広さだけ描かれる', r.n > 150 && !r.bad.length, r);
  },
  '今まで描けていたものは、1 画素も変わらない': async (R, open) => {
    const run = async () => { let s = 5; const rnd = () => (s = Math.imul(s ^ s >>> 15, 2246822519) + 12345 >>> 0) / 2 ** 32, out = []; for (let i = 0; i < 240; i++) { const q = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([a, b]) => [a + (rnd() - .5) * .8, b + (rnd() - .5) * .8]), w = 60 + rnd() * 400, h = 60 + rnd() * 300, kind = ['image', 'group', 'frame'][i % 3], c = __one(__warp(kind, q, rnd() * 900 - 100, rnd() * 600 - 100, w, h, i % 2 ? { rotation: rnd() * 360, flipX: rnd() < .5 } : {})), d = new Uint8Array(await crypto.subtle.digest('SHA-1', c.getContext('2d').getImageData(0, 0, c.width, c.height).data)); out.push(__count(c) ? [...d.slice(0, 8)].join() : ''); } return out; };
    const a = await open('/__base4/atelia/'); await kit(a); await a.ev(() => K.fresh(1000, 700)); await kitP(a); const x = await a.ev(run), b = await ready(open, { w: 1000, h: 700 }); await kitP(b); const y = await b.ev(run); await b.ev(() => { delete S.doc.warpSteady; }); const z = await b.ev(run);
    R.eq('印のない以前の作品では、消えていたものも含めて、まったく同じ', x.map((v, i) => i).filter(i => x[i] !== z[i]), []);
    const seen = x.map((v, i) => i).filter(i => x[i]), gone = x.map((v, i) => i).filter(i => !x[i]); R.is('描けていたもの・消えていたものの両方を比べる', seen.length > 100 && gone.length > 20, [seen.length, gone.length]); R.eq('描けていたものは同じ', seen.filter(i => x[i] !== y[i]), []); R.is('消えていたものが見える（へこんだ形は除く）', gone.filter(i => y[i]).length > gone.length * .5, gone.filter(i => y[i]).length);
  },
  '書き出しでも消えない': async (R, open) => {
    const p = await ready(open); await kitP(p); await p.ev(async Q => { artboards()[0].children = [__warp('image', Q, 500, 60, 200, 140), __warp('group', Q, 520, 260, 180, 120), __warp('frame', Q, 520, 430, 180, 120)]; reindex(); artboards()[0].children[0].effects = [mkEffect('shadow')]; commit('x'); fitAll(); }, Q);
    await p.shot('persp-screen'); const n = await p.ev(() => [[600, 130], [610, 320], [610, 490]].map(([x, y]) => K.px(K.art(), x, y).slice(0, 3).join() !== '255,255,255')); R.eq('PNG', n, [true, true, true]);
    let d = await p.ev(async () => K.diff(K.art(), await K.svgCanvas(), 60)); R.is('SVG', d.n < .5, d);
    const f = await save(p, 'persp.pdf', async () => K.b64((await buildVectorPDF({ ab: artboards()[0].id, scope: 'ab', scale: 2, q: 95 })).blob)), png = pdfPng(f, 1); if (png) { d = await p.ev(async u => K.diff(K.art(), await K.draw(u, 800, 600), 60), 'data:image/png;base64,' + readB64(png)); R.is('PDF', d.n < .8, d); }
    d = await p.ev(async () => { const a = K.art(), r = await psdToDoc(readPsd(new Uint8Array(await (await buildPsd(artboards()[0])).blob.arrayBuffer())), 'x'); loadDoc(r.doc, { fresh: true }); await K.ready(); return K.diff(a, K.art(), 60); }); R.is('PSD', d.n < .5, d);
  },
  '印のない以前の作品は、画面も書き出しも前の版と同じ': async (R, open) => {
    const all = async (doc, Q) => {
      await K.load(doc); const ab = artboards()[0], sum = async u => [...new Uint8Array(await crypto.subtle.digest('SHA-1', u))].map(v => v.toString(16).padStart(2, '0')).join(''), hash = c => sum(c.getContext('2d').getImageData(0, 0, c.width, c.height).data), r = {}; await renderWarm(() => K.art()); await __wait(150);
      fitAll(); S.sel = []; FXCACHE.clear(); invalidateRender(); render(false); r.画面 = await sum(ctx.getImageData(0, 0, cv.width, cv.height).data); r.PNG = await hash(await renderWarm(() => renderArtboardCanvas(ab, 2, true, null))); r.SVG = await renderWarm(() => exportSVG({ scope: 'ab' }, ab)); { const P = moxionPlan(ab, false); r.Moxion = JSON.stringify(P.layers.map(({ canvas, ...l }) => l)); for (const [i, l] of P.layers.entries()) if (l.canvas) r['Moxion の絵 ' + i] = await hash(l.canvas); }
      r.PSD = await sum(await (await buildPsd(ab)).blob.arrayBuffer()); r.PDF = await sum(new TextEncoder().encode(await renderWarm(() => pdfSVG(ab, 2, new Map(), () => { }, true).svg))); { const q = boardPlan(ab, 800, 600, { bg: '#ffffff' }); r.動き = await hash(K.image(800, 600, x => q.draw(x, 120))); }
      r.押した所 = JSON.stringify([[120, 100], [600, 130], [610, 320], [610, 490]].map(([x, y]) => ab.children.findIndex(n => hitIn(n, { x, y })))); { const g = ab.children[1]; g.children[0].w *= .8; commit('x'); r.中を直したあと = JSON.stringify(g.persp); } return r;
    };
    const a = await open('/__base4/atelia/'); await kit(a); await a.ev(() => K.fresh(800, 600)); await kitP(a); const doc = await a.ev(Q => { artboards()[0].children = [__warp('image', Q, 500, 60, 200, 140), __warp('group', Q, 520, 260, 180, 120), __warp('frame', Q, 520, 430, 180, 120), __warp('image', Q, 60, 60, 200, 140), __warp('group', [[.1, 0], [.9, .1], [1, 1], [0, .8]], 60, 300, 200, 140)]; reindex(); commit('x'); return K.json(); }, Q);
    const x = await a.ev(all, doc, Q), b = await open('/atelia/'); await kit(b);
    // 今日の昼に公開した版で作った作品（groupFade だけが付いている）も、変わらない
    for (const [name, d] of [['印なし', doc], ['groupFade だけ', { ...doc, groupFade: true }]]) { await b.front(); const y = await b.ev(all, d, Q); R.eq(`${name}：違うもの`, Object.keys(x).filter(k => x[k] !== y[k]), []); R.eq(`${name}：印は付かない`, await b.ev(() => 'warpSteady' in S.doc), false); }
    await b.ev(() => render(false)); await b.shot('persp-old');
  },
  '印は、保存・ファイル・版・複製・テンプレートで失われない': async (R, open) => {
    const p = await ready(open); for (const mark of [true, false]) {
      const r = await p.ev(async mark => {
        await K.fresh(400, 300, { name: 'もと' + mark }); if (!mark) delete S.doc.warpSteady; K.add('rect', { x: 10, y: 10, w: 50, h: 50 }); await flushSave(); const id = S.doc.id, out = {}, has = d => d.warpSteady === true;
        out.自動保存 = has((await dbGet(id)).doc); out.ファイル = has(await readAtelia(new File([await (await buildAtelia()).arrayBuffer()], 'a.atelia'))); out.版 = has(JSON.parse(snapOf(serializeDoc()).data)); K.add('rect', { x: 100, y: 10, w: 50, h: 50 }); undo(); out.取り消し = has(S.doc); redo(); restore(0); out.履歴 = has(S.doc);
        await flushSave(); await dupFromDb(await dbMeta(id)); const c = (await dbAllMeta()).find(m => m.name.startsWith('もと' + mark) && m.id !== id); out.複製 = has((await dbGet(c.id)).doc); const t = clone(serializeDoc()); t.id = uid(); t.template = true; await dbPut({ id: t.id, name: 'T', template: true, modified: Date.now() }, { id: t.id, doc: t }); await createFromMyTemplate({ id: t.id, name: 'T' }); await K.ready(); out.マイテンプレート = has(S.doc); await openFromDb(id); await K.ready(); out.開き直し = has(S.doc); return out;
      }, mark); R.eq(mark ? '新しい作品' : '以前の作品', Object.entries(r).filter(([, v]) => v !== mark), []);
    }
    R.eq('ひな形と SVG から作った作品にも付く', await p.ev(async () => { loadDoc(buildTplDoc(TEMPLATES[0]), { fresh: true }); await K.ready(); const a = S.doc.warpSteady; await newDocFromSvg('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="30"><rect width="9" height="9"/></svg>', 's'); return [a, S.doc.warpSteady]; }), [true, true]);
  },
  '新しい作品と以前の作品の間の貼り付け': async (R, open) => {
    const p = await ready(open); await kitP(p); const r = await p.ev(async Q => {
      const old = () => { delete S.doc.groupFade; delete S.doc.warpSteady; }, go = async o => { await K.fresh(800, 600); if (o) old(); fitAll(); }, put = c => { pasteText(c, true); }, out = {}, kinds = ['image', 'group', 'frame'], fill = () => { artboards()[0].children = kinds.map((k, i) => __warp(k, Q, 550, 40 + i * 180, 200, 140)); reindex(); commit('x'); select(artboards()[0].children.map(n => n.id)); }, marks = () => artboards()[0].children.map(n => !!n.warpSteady), vis = () => __count(K.art(1, { transparent: true }));
      fitAll(); fill(); const a = K.art(), clip = clipPayload(); await go(true); put(clip); await imagesReady(); out.new2old = [K.diff(a, K.art(), 2).n, marks()]; const back = clipPayload(); translate(N(S.sel[0]), -300, 0); out.moved = K.px(K.art(), 350, 110).slice(0, 3).join() !== '255,255,255';
      put(back); out.same = marks(); await go(false); put(back); await imagesReady(); out.old2new = [K.diff(a, K.art(), 2).n, marks()];
      await go(true); const im = K.asset(300, 200, x => { x.fillStyle = '#c33'; x.fillRect(0, 0, 300, 200); }); await imagesReady(); window.__pic = im; fill(); const c2 = clipPayload(); out.hidden = K.diff(K.art(), K.image(800, 600, x => { x.fillStyle = '#fff'; x.fillRect(0, 0, 800, 600); }), 2).n; await go(true); put(c2); await imagesReady(); out.old2old = [K.diff(K.art(), K.image(800, 600, x => { x.fillStyle = '#fff'; x.fillRect(0, 0, 800, 600); }), 2).n, marks()]; await go(false); put(c2); await imagesReady(); out.shown = K.diff(K.art(), K.image(800, 600, x => { x.fillStyle = '#fff'; x.fillRect(0, 0, 800, 600); }), 2).n > 5; return out;
    }, Q);
    const T = [true, true, true], F = [false, false, false]; R.eq('新しい作品 → 以前の作品：同じ見た目で、印が付く', r.new2old, [0, T]); R.is('貼ったものは、動かしても消えない', r.moved); R.eq('以前の作品の中で貼っても、印は残る', r.same, [...T, ...T]); R.eq('新しい作品に戻すと、印は外れ、見た目は同じ', r.old2new, [0, F]); R.eq('以前の作品 → 以前の作品：消えたまま', [r.hidden, r.old2old], [0, [0, F]]); R.is('以前の作品 → 新しい作品：見えるようになる', r.shown);
  },
  'マウスで選んで、端から端まで動かしても消えない': async (R, open) => {
    const p = await ready(open, { w: 1400, h: 700 }); await kitP(p); await p.ev(Q => { artboards()[0].children = [__warp('image', Q, 60, 200, 200, 140), __warp('group', Q, 60, 450, 200, 140)]; reindex(); commit('x'); fitAll(); }, Q);
    const see = (x, y) => p.ev((x, y) => { render(false); const r = d2s(x, y); return [...ctx.getImageData(Math.round(r.x), Math.round(r.y), 1, 1).data].slice(0, 3).join() !== '255,255,255'; }, x, y);
    for (const y of [270, 520]) {
      let x = 150; for (const dx of [250, 250, 250, 250]) { await p.click(...await at(p, x, y)); R.eq(`x=${x} で、クリックで選べる`, await p.ev(y => S.sel[0] === artboards()[0].children[y === 270 ? 0 : 1].id, y), true); await p.drag(await at(p, x, y), await at(p, x + dx, y), { hold: async () => R.is(`x=${x + dx} へ動かす途中も見える`, await see(x + dx, y)) }); x += dx; R.is(`x=${x} で見える`, await see(x, y)); await p.key('Escape'); await p.click(...await at(p, 700, 60)); }
    }
    await p.shot('persp-moved');
    // 中身を直しても、変形が残り、消えない
    const r = await p.ev(() => { const g = artboards()[0].children[1], a = JSON.stringify(g.persp.dst.map(q => [Math.round(q.x), Math.round(q.y)])), k = K.art(); g.children[0].w *= .8; commit('x'); return [a !== JSON.stringify(g.persp.dst.map(q => [Math.round(q.x), Math.round(q.y)])), g.persp.src[1].x - g.persp.src[0].x < 200 - 20]; }); R.eq('枠が中身に合わせ直される', r, [true, true]); R.is('見える', await see(1140, 500));
  },
};
