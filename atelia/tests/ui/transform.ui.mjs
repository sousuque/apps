// スキュー：計算・操作・書き出し
import { ready, at, menu, save, pdfPng, readB64, wait } from '../lib.mjs';

export default {
  'どの種類も、行列で変形した絵と同じ形になる': async (R, open) => {
    const p = await ready(open);
    const r = await p.ev(async () => {
      const a = K.asset(120, 80, x => { x.fillStyle = '#c33'; x.fillRect(0, 0, 120, 80); x.fillStyle = '#36c'; x.fillRect(60, 40, 60, 40); }); await imagesReady();
      const T = (o, t) => { const n = mkNode('text', o); Object.assign(n.text, t); const L = layoutText(n); if (n.text.vertical || n.text.autoW) n.w = L.w; n.h = L.h; return n; };
      const mk = {
        長方形: () => mkNode('rect', { x: 200, y: 200, w: 200, h: 120, fills: [solid('#1f4d5c')] }),
        回転した楕円形: () => mkNode('ellipse', { x: 200, y: 200, w: 200, h: 100, rotation: 30, fills: [solid('#1f4d5c')] }),
        反転したパス: () => mkNode('path', { x: 200, y: 200, w: 200, h: 120, vb: [100, 100], d: 'M0 0L100 30L60 100Z', flipX: true, rotation: -20, fills: [solid('#1f4d5c')] }),
        文字: () => T({ x: 200, y: 220 }, { content: 'あA字', size: 80, weight: 700 }), 回転した文字: () => T({ x: 200, y: 220, rotation: 25 }, { content: 'あA字', size: 80, weight: 700 }),
        縦書き: () => T({ x: 260, y: 160, rotation: -15 }, { content: '縦書、', size: 60, vertical: true, weight: 700 }), 画像: () => mkNode('image', { asset: a, x: 200, y: 200, w: 240, h: 160, ix: 0, iy: 0, iw: 240, ih: 160, rotation: 12, flipY: true }),
        直線: () => { const n = mkNode('line'); setLine(n, { x: 200, y: 200 }, { x: 400, y: 330 }); n.strokes[0].width = 1; return n; },
        遠近変形した画像: () => { const n = mkNode('image', { asset: a, x: 200, y: 200, w: 240, h: 160, ix: 0, iy: 0, iw: 240, ih: 160 }); n.quad = [[.1, 0], [1, .2], [.9, 1], [0, .9]]; return n; },
        グループ: () => mkNode('group', { children: [mkNode('rect', { x: 200, y: 200, w: 200, h: 120, rotation: 10, fills: [solid('#1f4d5c')] }), T({ x: 220, y: 220, rotation: 40 }, { content: '中A', size: 70, weight: 700 })] }),
      }, out = {};
      const draw = (fn) => K.image(700, 600, x => { x.fillStyle = '#fff'; x.fillRect(0, 0, 700, 600); fn(x); });
      for (const [name, f] of Object.entries(mk)) for (const [k, A] of Object.entries({ 横に傾ける: [1, 0, .5, 1], 縦に傾ける: [1, -.4, 0, 1], 続けて: [1.2, .3, -.35, .8] })) {
        const n = f(), o = { x: 300, y: 260 }; reindex();
        const want = draw(x => { x.transform(A[0], A[1], A[2], A[3], o.x - A[0] * o.x - A[2] * o.y, o.y - A[1] * o.x - A[3] * o.y); drawNode(x, clone(n), { editor: false }); });
        const m = clone(n); affineAbout(m, A, o); out[`${name}・${k}`] = K.diff(want, draw(x => drawNode(x, m, { editor: false })), 60).n;
        const inv = [m].flatMap(function g(q) { return q.children ? q.children.flatMap(g) : [q]; }).every(q => { const a = toLocal(q, toDoc(q, 13, 7)); return Math.abs(a.x - 13) < 1e-6 && Math.abs(a.y - 7) < 1e-6; }); if (!inv) out[`${name}・${k}・逆`] = 99;
      }
      return out;
    });
    for (const [k, v] of Object.entries(r)) R.is(`${k}（違う画素 ${v}%）`, v < (k.startsWith('直線') ? .5 : .3), v);
  },
  'つまみ・数値・メニューで傾ける': async (R, open) => {
    const p = await ready(open);
    const id = await p.ev(() => { fitAll(); return K.add('rect', { x: 300, y: 200, w: 200, h: 100 }); });
    // Ctrl を押しながら、上の辺の中ほどを右へ。下の辺は動かない
    await p.drag(await at(p, 400, 200), await at(p, 450, 200), { mods: 2 });
    let n = await p.ev(() => { const n = K.sel(); return { x: n.skewX, w: n.w, h: n.h, c: corners(n).map(q => [q.x, q.y]), b: bounds(n), hist: S.hist[S.hi].label }; });
    R.near('上の辺だけが 50 px 動く', n.c.flat(), [350, 200, 550, 200, 500, 300, 300, 300], 1.5);
    R.near('スキュー X', n.x, -26.565, .8); R.near('幅は変わらない', n.w, 200, .01); R.near('範囲が合う', [n.b.x, n.b.w], [300, 250], 1.5); R.eq('履歴に残る', n.hist, 'スキュー');
    await p.shot('skew-rect');
    // 当たり判定：傾けて空いた左上は当たらず、右上のはみ出しは当たる
    await p.click(...await at(p, 700, 500)); R.eq('空いた所のクリックで解除', await p.ev(() => S.sel.length), 0);
    await p.click(...await at(p, 306, 206)); R.eq('傾けて空いた角には当たらない', await p.ev(() => S.sel.length), 0);
    await p.click(...await at(p, 540, 204)); R.eq('はみ出した角に当たる', await p.ev(() => S.sel[0]), id);
    await p.key('Ctrl+Z'); R.eq('取り消し', await p.ev(() => N(S.doc.children[0].children[0].id).skewX ?? null), null);
    await p.key('Ctrl+Shift+Z');
    // 数値
    await p.ev(id => select([id]), id);
    await p.fill('[data-k="skewX"]', '0'); await p.fill('[data-k="skewY"]', '20');
    R.near('縦の傾きを数値で', await p.ev(() => [K.sel().skewX ?? 0, K.sel().skewY]), [0, 20], 1e-6);
    await p.fill('[data-k="skewX"]', '75'); await wait(50);
    R.is('裏返るほどは傾けられない', await p.ev(() => (K.sel().skewX || 0) === 0 && /傾けられません/.test(K.toast())), await p.ev(() => K.sel().skewX));
    // 傾けたまま大きさを変える：反対の角は動かない
    const c0 = await p.ev(() => corners(K.sel())[0]); const se = await p.ev(() => { const q = corners(K.sel())[2]; return K.at(q.x, q.y); });
    await p.drag(se, [se[0] + 60, se[1] + 40]);
    const c1 = await p.ev(() => ({ c: corners(K.sel())[0], w: K.sel().w, y: K.sel().skewY })); R.near('大きさを変えても、左上は動かない', [c1.c.x, c1.c.y], [c0.x, c0.y], .01); R.is('幅が増え、傾きは残る', c1.w > 230 && c1.y === 20, c1);
    R.is('反転', await p.ev(() => { const a = bounds(K.sel()), y = K.sel().skewY; flipSel('h'); const b = bounds(K.sel()); return Math.abs(a.x - b.x) < .01 && Math.abs(a.w - b.w) < .01 && K.sel().skewY === -y; }));
    // メニューのスキュー：つまみだけで傾けられ、Enter で終わる
    R.is('メニュー 編集 > 変形 > スキュー', await menu(p, '編集', '変形', 'スキュー')); R.is('スキューの表示になる', await p.ev(() => S.skewing && $('#ctxTool').textContent === 'スキュー'));
    await p.shot('skew-mode'); await p.key('Enter'); R.is('Enter で終わる', await p.ev(() => !S.skewing && S.sel.length === 1));
    R.is('スキューを解除', await menu(p, '編集', '変形', 'スキューを解除')); R.is('傾きが消える', await p.ev(() => !isSkewed(K.sel())));
    // グループ：Shift で 15° ごと
    await p.ev(() => { const a = K.add('rect', { x: 100, y: 400, w: 100, h: 80, rotation: 20 }), b = K.add('text', { x: 220, y: 400, rotation: 30 }, { content: '字', size: 60 }); select([a, b]); groupSel(); });
    const q = await p.ev(() => { const P = skewPts(skewFrame()).s; return K.at(P.x, P.y); });
    await p.drag(q, [q[0] + 31, q[1]], { mods: 2 | 8 });
    R.is('グループの中身がどちらも傾く', await p.ev(() => K.sel().type === 'group' && K.sel().children.every(isSkewed)), await p.ev(() => K.sel().children.map(n => [n.type, n.skewX, n.stretch])));
    await p.shot('skew-group');
  },
  '書き出し・保存・読み直しで同じ形になる': async (R, open) => {
    const p = await ready(open);
    await p.ev(async () => {
      const a = K.asset(120, 80, x => { x.fillStyle = '#c33'; x.fillRect(0, 0, 120, 80); x.fillStyle = '#36c'; x.fillRect(60, 40, 60, 40); });
      K.add('rect', { x: 40, y: 40, w: 160, h: 100, skewX: -20, rotation: 10, radius: [20, 20, 20, 20], fills: [lin([[0, '#ffcc00'], [1, '#cc0066']], 30)], strokes: [mkStroke('#223344', 8, { align: 'inside' })] });
      K.add('text', { x: 280, y: 60, skewX: -25 }, { content: '斜めの字', size: 60, weight: 700 }); K.add('text', { x: 660, y: 40, skewY: 12 }, { content: '縦の字', size: 50, vertical: true });
      K.add('image', { asset: a, x: 60, y: 240, w: 240, h: 160, ix: -20, iy: 0, iw: 280, ih: 180, skewY: 15 }); K.add('ellipse', { x: 380, y: 260, w: 180, h: 100, skewX: 30, flipX: true, effects: [mkEffect('shadow')] });
      const t = K.add('text', { x: 380, y: 420, rotation: 20 }, { content: 'Rotated', size: 60, weight: 700 }); affineAbout(N(t), [1, 0, .6, 1], center(N(t))); commit('x');
      const sym = { id: 'sy', name: 's', x: 0, y: 0, w: 80, h: 80, children: [mkNode('star', { x: 0, y: 0, w: 80, h: 80, fills: [solid('#5b8c5a')] })] }; S.doc.symbols.sy = sym; K.add('symbol', { symbol: 'sy', x: 640, y: 440, w: 100, h: 80, skewX: 20 }); await imagesReady();
    });
    const svg = await p.ev(async () => { const s = await K.svg(); return { s, d: K.diff(K.art(), await K.svgCanvas(s), 48) }; }); R.is('SVG が画面と同じ', svg.d.n < 1.5, svg.d);
    const back = await p.ev(async s => { const a = K.art(), id = S.doc.id; await newDocFromSvg(s, 'back'); await K.ready(); const b = K.art(), kinds = []; walk(S.doc.children[0].children, n => kinds.push(n.type)); return { d: K.diff(a, b, 48), kinds }; }, svg.s);
    R.is('SVG を読み直しても同じ形', back.d.n < 2.5, back); R.is('文字と画像は、パスや画像にならず元の種類に戻る', back.kinds.filter(k => k === 'text').length === 3 && back.kinds.includes('image') && back.kinds.includes('symbol') && back.kinds.includes('rect'), back.kinds);
    await p.ev(() => { undo(); });
  },
  'PDF も同じ形になり、ファイルに残る': async (R, open) => {
    const p = await ready(open);
    await p.ev(() => { K.add('rect', { x: 40, y: 40, w: 160, h: 100, skewX: -20, rotation: 10, fills: [solid('#c33366')], strokes: [mkStroke('#223344', 8, { align: 'inside' })] }); K.add('text', { x: 280, y: 60, skewX: -25 }, { content: '斜め AB', size: 80, weight: 700 }); K.add('ellipse', { x: 380, y: 260, w: 180, h: 100, skewX: 30, flipX: true, effects: [mkEffect('shadow')] }); });
    const f = await save(p, 'skew.pdf', async () => K.b64((await buildVectorPDF({ ab: artboards()[0].id, scope: 'ab', scale: 2, q: 95 })).blob)), png = pdfPng(f, 1);
    if (png) { const d = await p.ev(async u => K.diff(K.art(), await K.draw(u, 800, 600), 60), 'data:image/png;base64,' + readB64(png)); R.is('PDF が画面と同じ', d.n < 1.5, d); }
    R.is('.atelia に残る', await p.ev(async () => { const d = await readAtelia(await buildAtelia()); return JSON.stringify(d.children) === JSON.stringify(K.json().children); }));
    R.is('Moxion へは、傾いたものを画像で渡す', await p.ev(() => moxionPlan(artboards()[0], false).layers.every(l => l.kind === 'image')));
  },
};
