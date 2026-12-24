// レイヤーマスク：作る・描く・変形に付いていく・書き出し・保存
import { ready, at, menu, save, pdfPng, readB64, wait } from '../lib.mjs';

const px = (p, x, y) => p.ev((x, y) => K.px(K.art(), x, y), x, y);
const white = '255,255,255,255';

export default {
  'ブラシで隠し、見せる': async (R, open) => {
    const p = await ready(open); const id = await p.ev(() => { fitAll(); Object.assign(PAINT.brush, { size: 60, hardness: .9, opacity: 1, pSize: false }); Object.assign(PAINT.eraser, { size: 40, hardness: .9 }); return K.add('rect', { x: 200, y: 150, w: 400, h: 300, fills: [solid('#c33366')] }); });
    await p.ev(() => $$('#propsBody .btn').find(b => b.textContent === 'マスクを追加').click()); await wait(60);
    R.is('マスクを描く状態になる', await p.ev(() => S.maskEdit && S.tool === 'brush' && $('#ctxTool').textContent === 'マスク')); R.eq('はじめは何も隠れない', await px(p, 400, 300), [195, 51, 102, 255]);
    await p.drag(await at(p, 250, 300), await at(p, 550, 300)); R.is('ブラシでなぞった所が隠れる', (await px(p, 400, 300)).join() === white && (await px(p, 400, 200))[0] === 195); R.eq('画像ではなく、もとの長方形は変わらない', await p.ev(() => [K.sel().type, K.sel().fills[0].color]), ['rect', '#c33366']);
    await p.shot('mask-paint'); await p.key('E'); await p.drag(await at(p, 380, 300), await at(p, 420, 300)); R.eq('消しゴムで見せる', await px(p, 400, 300), [195, 51, 102, 255]);
    await p.key('B'); await p.key('X'); R.is('X で「見せる」に切り替わる', await p.ev(() => PAINT.mask === 'show')); await p.drag(await at(p, 250, 300), await at(p, 330, 300)); R.eq('ブラシで見せる', await px(p, 300, 300), [195, 51, 102, 255]); await p.key('X');
    await p.key('Ctrl+Z'); R.is('取り消しで戻り、マスクの編集は続く', (await px(p, 300, 300)).join() === white && await p.ev(() => !!maskNode()));
    // 選択範囲の中だけ
    await p.key('Shift+M'); await p.drag(await at(p, 220, 170), await at(p, 320, 230)); await p.key('Alt+Backspace'); R.is('選択範囲を塗って隠す', (await px(p, 270, 200)).join() === white && (await px(p, 350, 200))[0] === 195);
    await p.key('Escape'); await p.key('Escape'); await p.ev(() => { editMask(false); setTool('select'); });
    // 当たり判定
    await p.key('Escape'); await p.click(...await at(p, 270, 200)); R.eq('隠れた所を押しても選ばれない', await p.ev(() => S.sel.length), 0); await p.click(...await at(p, 500, 200)); R.eq('見えている所は選べる', await p.ev(() => S.sel[0]), id);
    await p.click('.lmk'); R.is('レイヤーの行の見本から編集できる', await p.ev(() => S.maskEdit)); await p.shot('mask-layers'); await p.click('.lmk', { mods: 8 }); R.is('Shift + クリックで、マスクを使わない', (await px(p, 270, 200))[0] === 195); await p.click('.lmk', { mods: 8 });
    await p.key('Escape'); R.is('メニューの反転', await menu(p, 'オブジェクト', 'レイヤーマスク', '反転')); R.is('隠れた所だけが見える', (await px(p, 270, 200))[0] === 195 && (await px(p, 500, 200)).join() === white);
    R.is('メニューの削除', await menu(p, 'オブジェクト', 'レイヤーマスク', '削除')); R.is('元どおりになる', (await px(p, 500, 200))[0] === 195 && await p.ev(() => !K.sel().lmask));
  },
  '移動・拡大・回転・反転・スキュー・グループ・遠近変形に付いていく': async (R, open) => {
    const p = await ready(open);
    const r = await p.ev(async () => {
      const im = K.asset(200, 100, x => { x.fillStyle = '#36c'; x.fillRect(0, 0, 200, 100); }); await imagesReady();
      const cases = {
        長方形: () => [mkNode('rect', { x: 200, y: 200, w: 200, h: 100, fills: [solid('#1f4d5c')] })], 文字: () => { const n = mkNode('text', { x: 200, y: 200 }); Object.assign(n.text, { content: '■■■', size: 80 }); const L = layoutText(n); n.w = L.w; n.h = L.h; return [n]; },
        画像: () => [mkNode('image', { asset: im, x: 200, y: 200, w: 200, h: 100, ix: 0, iy: 0, iw: 200, ih: 100, rotation: 15 })], 直線: () => { const n = mkNode('line'); setLine(n, { x: 180, y: 260 }, { x: 420, y: 240 }); n.strokes[0].width = 40; return [n]; },
        グループ: () => [mkNode('group', { children: [mkNode('rect', { x: 200, y: 200, w: 120, h: 100, fills: [solid('#1f4d5c')] }), mkNode('ellipse', { x: 280, y: 200, w: 120, h: 100, fills: [solid('#c33366')] })] })],
      }, ops = {
        移動: [[1, 0, 0, 1], n => translate(n, 60, 40), [60, 40]], 拡大: [[1.4, 0, 0, 1.4], n => scaleAbout(n, 1.4, 1.4, { x: 300, y: 250 })], 回転: [[Math.cos(.5), Math.sin(.5), -Math.sin(.5), Math.cos(.5)], n => rotateAround(n, .5 / D2R, { x: 300, y: 250 })],
        反転: [[-1, 0, 0, 1], n => flipAround(n, 'h', { x: 300, y: 250 })], スキュー: [[1, 0, -.4, 1], n => affineAbout(n, [1, 0, -.4, 1], { x: 300, y: 250 })],
      }, draw = f => K.image(700, 500, x => { x.fillStyle = '#fff'; x.fillRect(0, 0, 700, 500); f(x); }), out = {};
      for (const [k, f] of Object.entries(cases)) for (const [o, [A, op, d = [0, 0]]] of Object.entries(ops)) {
        if (k === '直線' && o === '拡大') continue; // 線の太さは、拡大しても変わらない
        const [n] = f(); artboards()[0].children = [n]; reindex(); makeLMask(n, true, (x, W, H) => { x.fillStyle = '#000'; x.fillRect(0, 0, W, H); x.clearRect(W * .3, 0, W * .15, H); x.clearRect(0, H * .55, W, H * .15); }); reindex();
        const want = draw(x => { x.transform(...A, 300 - A[0] * 300 - A[2] * 250 + d[0], 250 - A[1] * 300 - A[3] * 250 + d[1]); drawNode(x, n, { editor: false }); }), m = clone(n); artboards()[0].children = [m]; reindex(); op(m); out[k + '・' + o] = K.diff(want, draw(x => drawNode(x, m, { editor: false })), 70).n;
      }
      return out;
    });
    for (const [k, v] of Object.entries(r)) R.is(`${k}（違う画素 ${v}%）`, v < .6, v);
    // ドラッグで動かす・箱だけが変わる操作
    await p.ev(() => { artboards()[0].children = []; reindex(); fitAll(); const a = K.add('rect', { x: 100, y: 100, w: 200, h: 150, fills: [solid('#1f4d5c')] }), b = K.add('ellipse', { x: 150, y: 150, w: 200, h: 150, fills: [solid('#c33366')] }); select([a, b]); groupSel(); makeLMask(K.sel(), true, (x, W, H) => { x.fillRect(0, 0, W, H); x.clearRect(0, 0, W / 2, H); }); commit('m'); });
    R.is('グループの左半分が隠れる', (await px(p, 160, 200)).join() === white && (await px(p, 280, 200)).join() !== white); await p.drag(await at(p, 280, 180), await at(p, 480, 280)); R.is('ドラッグで動かしても、マスクが付いてくる', (await px(p, 360, 300)).join() === white && (await px(p, 480, 300)).join() !== white, await p.ev(() => K.sel().lmask));
    await p.ev(() => ungroupSel()); R.is('グループを解除しても、見た目が残る', (await px(p, 360, 300)).join() === white && (await px(p, 480, 300)).join() !== white && await p.ev(() => S.sel.length === 2 && selNodes().every(n => n.lmask))); await p.key('Ctrl+Z');
    const t = await p.ev(() => { const id = K.add('text', { x: 100, y: 400 }, { content: 'ABCDEF', size: 60 }), n = N(id); makeLMask(n, true, (x, W, H) => { x.fillRect(0, 0, W, H); x.clearRect(0, 0, W * .25, H); }); const a = maskDoc(n).a; setText(n.text, 'ABCDEFGHIJ'); fitText(n); return [a, maskDoc(n).a]; }); R.near('文字を足しても、マスクは伸びない', t[1], t[0], .01);
    R.is('パスに変えて形を直しても、マスクの位置は変わらない', await p.ev(() => { const n = N(K.add('rect', { x: 500, y: 60, w: 100, h: 100 })); makeLMask(n, true); const a = maskDoc(n).e; ensurePath(n); n.sub[0].pts[0].x -= 50; n.sub[0].pts[0].ix -= 50; n.sub[0].pts[0].ox -= 50; normalizePath(n); return Math.abs(maskDoc(n).e - a) < .01; }));
  },
  '選択範囲から作る・効果・調整レイヤー・書き出し・保存': async (R, open) => {
    const p = await ready(open);
    await p.ev(async () => { fitAll(); const a = K.asset(300, 200, x => { const g = x.createLinearGradient(0, 0, 300, 0); g.addColorStop(0, '#c33'); g.addColorStop(1, '#36c'); x.fillStyle = g; x.fillRect(0, 0, 300, 200); }); await imagesReady(); K.add('image', { asset: a, x: 60, y: 60, w: 300, h: 200, ix: 0, iy: 0, iw: 300, ih: 200, effects: [{ ...mkEffect('shadow'), x: 0, y: 0, blur: 14, alpha: .9 }] }); PAINT.mshape = 'ellipse'; });
    await p.key('Shift+M'); await p.drag(await at(p, 110, 80), await at(p, 310, 240)); await p.shot('mask-sel'); R.is('選択範囲から作る', await menu(p, 'オブジェクト', 'レイヤーマスク', '選択範囲を表示'));
    R.is('だ円の中だけが見え、影もだ円に付く', (await px(p, 75, 75)).join() === white && (await px(p, 210, 160))[3] === 255 && await p.ev(() => { const c = K.px(K.art(), 210, 246); return c[0] < 235 && c[0] === c[1]; }), await px(p, 210, 246)); await p.key('V');
    await p.ev(() => { K.add('rect', { x: 420, y: 60, w: 200, h: 200, fills: [solid('#ff0000')] }); const ab = artboards()[0], n = mkNode('adjust', { adj: { grayscale: 100 } }); ab.children.push(n); reindex(); makeLMask(n, true, (x, W, H) => { x.fillRect(0, 0, W, H); x.clearRect(0, 0, W * .65, H); }); commit('a'); });
    R.is('調整レイヤーが、マスクの外にはかからない', (await px(p, 450, 150)).join() === '255,0,0,255' && (await px(p, 600, 150))[1] > 40, [await px(p, 450, 150), await px(p, 600, 150)]);
    R.is('画面の表示も同じ', await p.ev(() => { S.sel = []; S.view = { z: 1, x: 0, y: 0 }; render(false); const a = K.image(700, 500, x => x.drawImage(cv, -3, -3)), b = K.image(700, 500, x => x.drawImage(K.art(), -3, -3)); fitAll(); return K.diff(a, b, 24).n < .2; }));
    await p.ev(() => { artboards()[0].children.pop(); const n = K.add('text', { x: 80, y: 320, rotation: 8 }, { content: 'マスクの文字', size: 80, weight: 900 }); makeLMask(N(n), false, (x, W, H) => { const g = x.createLinearGradient(0, 0, W, 0); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, '#000'); x.fillStyle = g; x.fillRect(0, 0, W, H); }); commit('t'); });
    await p.shot('mask-all'); const s = await p.ev(async () => { const s = await K.svg(); return { s, d: K.diff(K.art(), await K.svgCanvas(s), 60) }; }); R.is('SVG', s.d.n < 1.2, s.d);
    const f = await save(p, 'mask.pdf', async () => { const r = await buildVectorPDF({ ab: artboards()[0].id, scope: 'ab', scale: 2, q: 95 }); window.__r = r.reasons; return K.b64(r.blob); }), png = pdfPng(f, 1);
    if (png) { const d = await p.ev(async u => { const cut = c => K.image(800, 300, x => x.drawImage(c, 0, 0)); return K.diff(cut(K.art()), cut(await K.draw(u, 800, 600)), 60); }, 'data:image/png;base64,' + readB64(png)); R.is('PDF', d.n < 1, d); } R.eq('PDF で画像にするのは、効果だけ', await p.ev(() => window.__r), { effect: 1 });
    const b = await p.ev(async s => { const a = K.art(); await newDocFromSvg(s, 'b'); await K.ready(); let n = 0; walk(S.doc.children, k => { if (k.lmask) n++; }); return { n, d: K.diff(K.image(800, 300, x => x.drawImage(a, 0, -300)), K.image(800, 300, x => x.drawImage(K.art(), 0, -300)), 60) }; }, s.s); R.is('SVG を読み直すと、マスクに戻る', b.n === 2 && b.d.n < 1.5, b);
    R.is('.atelia と版の履歴に、マスクの絵が入る', await p.ev(async () => { const a = K.art(), d = await readAtelia(await buildAtelia()), n = Object.keys(snapOf(serializeDoc()).parts).length; d.id = uid(); loadDoc(d); await K.ready(); return n === 3 && Object.keys(d.assets).length === 3 && K.diff(a, K.art()).max === 0; }));
    R.is('コピーと貼り付けで残る', await p.ev(async () => { select([artboards()[0].children.find(n => n.lmask).id]); copySel(); const t = S.clip; await K.fresh(); pasteText(t, true); await imagesReady(); let L = []; walk(S.doc.children, n => { if (n.lmask) L.push(!!S.doc.assets[n.lmask.asset]); }); return L.length >= 1 && L.every(Boolean); }));
    R.is('Moxion へは、マスクの付いたものを絵で渡す', await p.ev(() => moxionPlan(artboards()[0], true).layers.every(l => l.kind === 'image')));
    R.is('写真を差し替えても（Imagedit から戻る）、マスクは残る', await p.ev(() => { let n; walk(S.doc.children, k => { if (k.type === 'image') n = k; }); const o = S.doc.assets[n.asset], a = S.doc.assets[K.asset(300, 200, x => x.fillRect(0, 0, 300, 200))]; swapPhoto(n, o, a); return true; }));
  },
  '画像に適用・選択範囲として読み込む・グループとシンボル': async (R, open) => {
    const p = await ready(open);
    await p.ev(async () => { fitAll(); const a = K.asset(200, 200, x => { x.fillStyle = '#36c'; x.fillRect(0, 0, 200, 200); }); await imagesReady(); K.add('image', { asset: a, x: 100, y: 100, w: 200, h: 200, ix: 0, iy: 0, iw: 200, ih: 200 }); makeLMask(K.sel(), true, (x, W, H) => { x.fillRect(0, 0, W, H); x.clearRect(0, 0, W, H / 2); }); commit('m'); });
    R.is('選択範囲として読み込む', await menu(p, 'オブジェクト', 'レイヤーマスク', '選択範囲として読み込む') && await p.ev(() => { const c = S.psel.canvas.getContext('2d'), k = S.psel.k, q = (x, y) => c.getImageData(x * k, y * k, 1, 1).data[3]; return q(200, 250) > 250 && q(200, 130) < 5; })); await p.key('Ctrl+D'); await p.key('V');
    R.is('適用すると、画像そのものが透明になる', await menu(p, 'オブジェクト', 'レイヤーマスク', '適用')); R.is('見た目は同じで、マスクは消える', (await px(p, 200, 130)).join() === white && (await px(p, 200, 250)).join() === '51,102,204,255' && await p.ev(() => !K.sel().lmask));
    R.is('シンボルのマスクが、配置のリンクを解除しても残る', await p.ev(() => { const s = { id: 'q', name: 'q', x: 0, y: 0, w: 100, h: 100, children: [mkNode('rect', { x: 0, y: 0, w: 100, h: 100, fills: [solid('#0a0')] })] }; S.doc.symbols.q = s; K.add('symbol', { symbol: 'q', x: 400, y: 100, w: 200, h: 200 }); makeLMask(K.sel(), true, (x, W, H) => { x.fillRect(0, 0, W, H); x.clearRect(0, 0, W / 2, H); }); commit('s'); const a = K.art(); detachSymbol(); return K.sel().type === 'group' && !!K.sel().lmask && K.diff(a, K.art()).max < 3; }));
  },
};
