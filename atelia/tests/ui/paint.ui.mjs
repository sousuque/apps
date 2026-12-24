// 塗り：模様・画像・線のグラデーション・グラデーション集・配色・背景の画像
import { ready, at, save, pdfPng, readB64, wait } from '../lib.mjs';

const photo = `K.asset(160,100,x=>{const g=x.createLinearGradient(0,0,160,100);g.addColorStop(0,'#c33');g.addColorStop(1,'#36c');x.fillStyle=g;x.fillRect(0,0,160,100);x.fillStyle='#fd4';x.fillRect(10,10,40,30);x.fillStyle='#fff';x.fillRect(120,60,30,30)})`;
const board = async p => p.ev(async photo => {
  const a = eval(photo); await imagesReady(); await __wait(50);
  PATTERNS.forEach(([k], i) => K.add(i % 3 === 1 ? 'ellipse' : 'rect', { x: 20 + i % 6 * 128, y: 20 + Math.floor(i / 6) * 100, w: 116, h: 88, fills: [mkPattern(k, { size: 24, angle: i % 2 ? 20 : 0, ...(i === 4 ? { color: '#c33366', alpha2: .3 } : {}) })] }));
  FITS.forEach(([f], i) => K.add('rect', { x: 20 + i * 150, y: 230, w: 136, h: 110, rotation: i === 2 ? 8 : 0, radius: [12, 12, 12, 12], fills: [mkImagePaint(a, { fit: f, scale: f === 'tile' ? .3 : 1, angle: f === 'tile' ? 15 : 0, alpha: i === 1 ? .6 : 1 })] }));
  const G = lin([[0, '#ff2bd6'], [1, '#21e6ff']], 0);
  K.add('rect', { x: 640, y: 230, w: 130, h: 100, fills: [], strokes: [{ ...mkStroke('#ff2bd6', 14, { align: 'inside' }), paint: G }] }); K.add('star', { x: 30, y: 370, w: 110, h: 110, fills: [], strokes: [{ ...mkStroke('#ff2bd6', 12, { align: 'outside', dash: 'dash' }), paint: G }] });
  { const n = N(K.add('line', { strokes: [{ ...mkStroke('#ff2bd6', 12, { end: 'triangle' }), paint: G }] })); setLine(n, { x: 180, y: 380 }, { x: 340, y: 470 }); }
  K.add('text', { x: 370, y: 360 }, { content: '模様の字', size: 70, weight: 900 }); K.sel().fills = [mkPattern('stripe', { size: 12, color: '#1f4d5c', color2: '#ffd43b' })];
  K.add('text', { x: 720, y: 350 }, { content: '縦書', size: 60, vertical: true, weight: 900 }); K.sel().fills = [mkImagePaint(a)]; K.sel().strokes = [{ ...mkStroke('#ff2bd6', 4, { align: 'outside' }), paint: G }];
  const e = N(K.add('ellipse', { x: 60, y: 510, w: 300, h: 120 })); startPathText({ n: e, si: 0, frac: .8 }); const n = N(S.editing); n.text.content = 'パスの字 along'; n.text.size = 30; n.fills = [mkPattern('check', { size: 5, color2: '#ff8800' })]; S.editNew = false; finishTextEdit(); fitPathText(n);
  artboards()[0].fills = [solid('#ffffff'), mkImagePaint(a, { alpha: .25 })]; select([]); commit('x'); fitAll(); return a;
}, photo);

export default {
  '画面と PNG・SVG・PDF が同じ見た目になる': async (R, open) => {
    const p = await ready(open, { h: 640 }); await board(p); await wait(200); await p.shot('paint-board');
    R.near('模様の間隔（ストライプ 24px）', await p.ev(() => { const n = artboards()[0].children[2], c = K.art(), row = []; for (let x = 0; x < 116; x++) row.push(K.px(c, n.x + x, n.y + 40)[0] < 128 ? 1 : 0); const up = row.flatMap((v, i) => v && !row[i - 1] ? [i] : []); return up[2] - up[1]; }), 24, 1);
    const s = await p.ev(async () => { const s = await K.svg(); return { s, d: K.diff(K.art(), await K.svgCanvas(s), 60) }; }); R.is('SVG', s.d.n < 2.5, s.d);
    R.is('SVG の模様はベクターのまま', (s.s.match(/<pattern /g) || []).length >= 15 && !/図形が画像/.test(s.s));
    const f = await save(p, 'paint.pdf', async () => { const r = await buildVectorPDF({ ab: artboards()[0].id, scope: 'ab', scale: 2, q: 95 }); window.__r = r.reasons; return K.b64(r.blob); }), png = pdfPng(f, 1);
    if (png) { const d = await p.ev(async u => K.diff(K.art(), await K.draw(u, 800, 640), 60), 'data:image/png;base64,' + readB64(png)); R.is('PDF', d.n < 3, d); }
    R.eq('PDF で画像にしたのは、文字のグラデーションの線だけ', await p.ev(() => window.__r), { stroke: 1 });
    // 読み直し
    const b = await p.ev(async s => { const a = K.art(); await newDocFromSvg(s, 'b'); await K.ready(); const c = K.art(), t = {}; walk(S.doc.children, n => { for (const f of [...n.fills || [], ...(n.strokes || []).map(s => s.paint || {})]) t[f.type] = (t[f.type] || 0) + 1; }); return { d: K.diff(a, c, 60), t, assets: Object.keys(S.doc.assets).length }; }, s.s);
    R.is('SVG を読み直しても同じ見た目', b.d.n < 4, b); R.is('模様は模様、画像は画像の塗りに戻る', b.t.pattern >= 13 && b.t.image >= 6, b.t); await p.shot('paint-reimport');
  },
  '色を選ぶ画面で、模様・画像・グラデーション集・配色を選べる': async (R, open) => {
    const p = await ready(open); await p.ev(async photo => { fitAll(); const a = eval(photo); await imagesReady(); K.add('image', { asset: a, x: 20, y: 20, w: 160, h: 100, ix: 0, iy: 0, iw: 160, ih: 100 }); K.add('rect', { x: 250, y: 150, w: 300, h: 200, fills: [solid('#c33366')] }); }, photo);
    const sw = '#propsBody .pg:nth-of-type(5) .sw', chip = t => p.ev(t => { const b = $$('.pop .chip').find(b => b.textContent === t); const r = b.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, t);
    await p.click(sw); await p.click(...await chip('模様')); await p.shot('pick-pattern');
    let f = await p.ev(() => K.sel().fills[0]); R.is('模様になり、今の色を引き継ぐ', f.type === 'pattern' && f.color === '#c33366', f);
    await p.click('.pats [data-kind="burst"]'); await p.fill('.pop [data-k="ptcount"]', '40'); await p.fill('.pop [data-k="ptinner"]', '30'); f = await p.ev(() => K.sel().fills[0]); R.is('集中線の本数と空き', f.kind === 'burst' && f.count === 40 && f.inner === .3, f);
    await p.click(...await chip('地の色')); await p.fill('.pop input[aria-label="カラーコード"]', 'ffee00'); f = await p.ev(() => K.sel().fills[0]); R.is('地の色だけが変わる', f.color2 === '#ffee00' && f.color === '#c33366', f); await p.shot('pick-burst');
    await p.click(...await chip('線形')); await p.click('.pop .grads button:nth-child(9)'); f = await p.ev(() => K.sel().fills[0]); R.is('グラデーション集の「金」', f.type === 'linear' && f.stops.length === 4 && f.stops[0].color === '#fff3b0', f);
    await p.ev(() => $$('.pop h4 .link').find(b => b.textContent === '今の色を保存').click()); R.eq('今の色を保存できる', await p.ev(() => LS.get('grads', []).length), 1); await p.shot('pick-gradient');
    await p.click(...await chip('単色')); await p.fill('.pop input[aria-label="カラーコード"]', 'ff0000');
    await p.pick('.pop select[aria-label="配色の作り方"]', 'tri'); R.eq('トライアド（赤 → 緑・青）', await p.ev(() => { const s = $('.pop select[aria-label="配色の作り方"]'); return [...s.nextElementSibling.children].slice(0, 2).map(b => b.title); }), ['#00ff00', '#0000ff']);
    await p.click('.pop select[aria-label="配色の作り方"] + .swl button:nth-child(2)'); R.eq('押すとその色になる', await p.ev(() => K.sel().fills[0].color), '#0000ff');
    // 画像：ファイルを選ぶ画面が開き、受け取った画像で塗る
    await p.send('Page.setInterceptFileChooserDialog', { enabled: true }); const { OUT } = await import('../lib.mjs'); const png = await save(p, 'tex.png', async () => K.image(60, 40, x => { x.fillStyle = '#0a0'; x.fillRect(0, 0, 60, 40); }).toDataURL().split(',')[1]);
    await p.click(...await chip('画像')); const doc = await p.send('DOM.getDocument'), { nodeId } = await p.send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: '#fileIn' }); await p.send('DOM.setFileInputFiles', { nodeId, files: [png] });
    await p.until(() => K.sel().fills[0].type === 'image'); R.eq('画像で塗れる', await p.ev(() => { const c = K.art(); return K.px(c, 400, 250); }), [0, 170, 0, 255]); await p.shot('pick-image');
    await p.click('.pop .swl button:nth-child(1)'); R.is('作品にある画像から選べる', await p.ev(() => K.sel().fills[0].asset === artboards()[0].children[0].asset));
    await p.key('Escape'); R.is('取り消し・やり直しができる', await p.ev(() => { const b = JSON.stringify(K.sel().fills); undo(); const a = JSON.stringify(N(S.sel[0]).fills); redo(); return a !== b && JSON.stringify(N(S.sel[0]).fills) === b; }));
  },
  '保存・コピー・版・スタイル・サイズ違いで、画像と模様が失われない': async (R, open) => {
    const p = await ready(open); await p.ev(async photo => {
      const a = eval(photo); await imagesReady(); K.add('rect', { x: 50, y: 50, w: 200, h: 150, fills: [mkImagePaint(a, { fit: 'tile', scale: .5 })], strokes: [{ ...mkStroke('#000000', 10), paint: mkImagePaint(eval(photo)) }] }); artboards()[0].fills = [mkImagePaint(eval(photo))]; await imagesReady(); commit('x'); window.__n = Object.keys(S.doc.assets).length;
    }, photo);
    R.eq('使っている画像 3 つを数える', await p.ev(() => docAssetIds(S.doc).size), 3);
    R.is('.atelia に入り、読み直して同じ見た目', await p.ev(async () => { const a = K.art(), d = await readAtelia(await buildAtelia()); d.id = uid(); loadDoc(d); await K.ready(); return Object.keys(d.assets).length === 3 && K.diff(a, K.art()).max === 0; }));
    R.is('自動保存して開き直しても同じ', await p.ev(async () => { const a = K.art(), id = S.doc.id; S.dirty = true; await flushSave(); await openFromDb(id); await K.ready(); return K.diff(a, K.art()).max === 0; }));
    R.is('版の履歴にも画像が入る', await p.ev(() => Object.keys(snapOf(serializeDoc()).parts).length === 3));
    R.is('別の作品へのコピーと貼り付け', await p.ev(async () => { select([artboards()[0].children[0].id]); copySel(); const t = S.clip; await K.fresh(); pasteText(t, true); await imagesReady(); const c = K.art(); return K.px(c, 60, 60)[3] === 255 && docAssetIds(S.doc).size === 2; }));
    const st = await p.ev(async () => { const P = saveStyle(); await __wait(50); dlg.querySelector('input').value = 'S'; dlg.querySelector('.pri').click(); await __wait(50); const s = LS.get('styles', [])[0]; await K.fresh(); K.add('ellipse', { x: 100, y: 100, w: 200, h: 200 }); applyStyle(s); await imagesReady(); await __wait(60); const c = K.art(); return { n: Object.keys(s.assets || {}).length, px: K.px(c, 200, 200), k: K.sel().fills[0].type }; });
    R.is('スタイルとして保存し、ほかの作品で使える', st.n === 2 && st.k === 'image' && !(st.px[0] === 128 && st.px[1] === 128), st);
    R.is('色の置き換えが、模様の 2 色と線の色に届く', await p.ev(() => { K.add('rect', { x: 0, y: 0, w: 50, h: 50, fills: [mkPattern('dots', { color: '#112233', color2: '#445566' })], strokes: [{ ...mkStroke('#778899', 3), paint: lin([[0, '#778899'], [1, '#aabbcc']]) }] }); const c = allColors().map(x => x[0]); return ['#112233', '#445566', '#778899', '#aabbcc'].every(v => c.includes(v)); }));
    R.is('サイズ違いで、模様の大きさも変わる', await p.ev(() => { const a = artboards()[0], v = sizeVariant(a, 400, 300, 'v'); const n = v.ab.children.find(n => n.fills[0].type === 'pattern'); return n.fills[0].size < 40; }));
    R.is('テキストのアウトライン化で、模様が残る', await p.ev(() => { const n = N(K.add('text', { x: 10, y: 10 }, { content: 'A', size: 50 })); n.fills = [mkPattern('stripe')]; const p = outlinePath(n, [{ closed: true, pts: [mkAnc(0, 0), mkAnc(20, 0), mkAnc(20, 20)] }], 'A'); return p.fills[0].type === 'pattern'; }));
    R.is('Moxion へは、模様の塗りを画像で渡す', await p.ev(() => moxionPlan(artboards()[0], false).layers.filter(l => l.kind === 'image').length >= 1));
  },
};
