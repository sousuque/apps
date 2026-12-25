// SVG・PDF の文字の高さと影の向き、取り消したあとの選択、狭い画面の右上
import { ready, at, menu, save, pdfPng, readB64, wait } from '../lib.mjs';

// 部品ごとの箱の中で、塗られた所の上下左右を、画面の絵と SVG の絵で比べる
const boxes = (p, B) => p.ev(async B => {
  const a = K.art(2), s = await K.svg(), b = await K.draw(URL.createObjectURL(new Blob([s], { type: 'image/svg+xml' })), a.width, a.height), out = {};
  const ink = (c, [x, y, w, h]) => { const W = w * 2, H = h * 2, d = c.getContext('2d').getImageData(x * 2, y * 2, W, H).data, r = [1e9, 1e9, -1, -1]; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = (j * W + i) * 4; if (d[k] + d[k + 1] + d[k + 2] < 400) { r[0] = Math.min(r[0], i); r[1] = Math.min(r[1], j); r[2] = Math.max(r[2], i); r[3] = Math.max(r[3], j); } } return r.map(v => v / 2); };
  for (const k in B) { const u = ink(a, B[k]), v = ink(b, B[k]); out[k] = { top: v[1] - u[1], bottom: v[3] - u[3], left: v[0] - u[0], h: u[3] - u[1] }; } return out;
}, B);
const fxDoc = p => p.ev(async () => {
  fitAll(); const sh = (o = {}) => ({ ...mkEffect('shadow'), color: '#cc0044', alpha: 1, x: 24, y: 6, blur: 4, ...o }), F = () => [solid('#1f4d5c')];
  K.add('rect', { x: 60, y: 60, w: 90, h: 50, rotation: 90, fills: F(), effects: [sh()] });
  K.add('rect', { x: 240, y: 60, w: 90, h: 60, flipX: true, fills: F(), effects: [sh()] });
  K.add('star', { x: 420, y: 50, w: 100, h: 100, rotation: 200, flipY: true, fills: F(), effects: [sh(), { ...mkEffect('innerShadow'), color: '#ffee00', alpha: 1, x: 8, y: 0, blur: 2 }] });
  K.add('rect', { x: 620, y: 60, w: 90, h: 60, skewX: 30, fills: F(), effects: [sh({ blur: 14 })] });
  K.add('text', { x: 60, y: 200, rotation: -30 }, { content: '回した字', size: 44, weight: 800 }); K.sel().effects = [sh({ x: 10, y: 10 })];
  const kid = [mkNode('rect', { x: 0, y: 0, w: 80, h: 60, fills: F(), effects: [sh({ x: 14, y: 0 })] }), mkNode('ellipse', { x: 20, y: 70, w: 40, h: 30, rotation: 45, fills: F(), effects: [sh({ x: 0, y: 12 })] })]; S.doc.symbols.s1 = { id: 's1', name: '記号', x: 0, y: 0, w: 80, h: 100, children: kid }; syncSymbols();
  K.add('symbol', { symbol: 's1', x: 320, y: 220, w: 80, h: 100 }); K.add('symbol', { symbol: 's1', x: 460, y: 220, w: 80, h: 100, rotation: 90 }); K.add('symbol', { symbol: 's1', x: 620, y: 220, w: 120, h: 150, rotation: 180, flipX: true }); K.add('symbol', { symbol: 's1', x: 60, y: 380, w: 80, h: 100, rotation: 90 });
  const g = [mkNode('rect', { x: 220, y: 400, w: 80, h: 50, rotation: 30, fills: F() }), mkNode('rect', { x: 260, y: 460, w: 80, h: 50, fills: F() })]; artboards()[0].children.push(mkNode('group', { children: g, effects: [sh()] }));
  K.add('line', {}); setLine(K.sel(), { x: 420, y: 420 }, { x: 560, y: 520 }); K.sel().strokes = [mkStroke('#1f4d5c', 10)]; K.sel().effects = [sh()];
  reindex(); select([]); commit('x'); relayoutTexts(); await imagesReady();
});

export default {
  'SVG の文字が、画面と同じ高さに出る': async (R, open) => {
    const p = await ready(open, { w: 900, h: 700 }); await p.ev(async () => {
      K.add('text', { x: 20, y: 20 }, { content: 'Hxあ国', size: 90 }); K.add('text', { x: 20, y: 160 }, { content: 'Bold 太字', size: 60, weight: 800 }); K.add('text', { x: 20, y: 260 }, { content: '二行の\nmono', size: 40, font: 'Courier New' }); K.add('text', { x: 420, y: 20 }, { content: 'Georgia 斜体', size: 60, font: 'Georgia', italic: true });
      K.add('text', { x: 800, y: 20 }, { content: '縦Aー。', size: 56, vertical: true }); K.add('rect', { x: 420, y: 140, w: 240, h: 100, fills: [solid('#ffffff')], label: '札の中の字', labelSize: 40 }); K.add('text', { x: 420, y: 260 }, { content: '線つき', size: 60 }); K.sel().strokes = [mkStroke('#16181d', 6, { align: 'outside' })];
      select([]); commit('x'); relayoutTexts();
    });
    const r = await boxes(p, { 普通: [10, 10, 380, 130], 太字: [10, 150, 380, 100], 二行: [10, 255, 300, 130], 欧文の斜体: [410, 10, 380, 110], 縦書き: [790, 10, 100, 300], 図形の札: [430, 150, 220, 80], 線つき: [410, 255, 300, 100] });
    for (const [k, v] of Object.entries(r)) R.is(`${k}：上下のずれが 1 px もない`, v.h > 15 && Math.abs(v.top) <= .8 && Math.abs(v.bottom) <= .8, v);
    const s = await p.ev(async () => { const s = await K.svg(); const pos = () => artboards()[0].children.filter(n => n.type === 'text' || n.type === 'group').map(n => { const b = bounds(n); return [b.x + b.w / 2, b.y + b.h / 2].map(v => Math.round(v * 10) / 10); }), a = pos(); await newDocFromSvg(s, 'b'); await K.ready(); return { a, b: pos(), base: /dominant-baseline/.test(s) }; }); R.is('ソフトによって読み方の違う指定を使わない', !s.base); R.is('読み直しても、同じ位置に戻る', [0, 1].every(i => Math.abs(s.a[i][0] - s.b[i][0]) < .6 && Math.abs(s.a[i][1] - s.b[i][1]) < .6), s);
  },
  'グラフと表の文字も、同じ高さに出る': async (R, open) => {
    const p = await ready(open, { w: 900, h: 600 }); await p.ev(async () => { K.add('chart', { x: 20, y: 20, w: 400, h: 300, chart: { ...chartData(), title: '題名の字', values: true } }); const g = tableData(); g.cols = autoCols(g); K.add('table', { x: 460, y: 20, w: 400, h: 260, table: { ...g, size: 22 } }); select([]); commit('x'); });
    const d = await p.ev(async () => { const c = [...artboards()[0].children]; const a = K.art(2), s = await K.svg(), b = await K.draw(URL.createObjectURL(new Blob([s], { type: 'image/svg+xml' })), a.width, a.height); return K.diff(a, b, 90); }); R.is('グラフと表', d.n < .5, d); await p.shot('svg-chart');
    const u = await p.ev(async () => { artboards()[0].children = []; const L = [{ t: 'グラフの字', x: 100, y: 100, size: 40, weight: 500, color: '#000000', align: 'left' }, { t: '右の字', x: 700, y: 200, size: 60, weight: 700, color: '#000000', align: 'right' }], a = K.image(800, 300, x => { x.fillStyle = '#fff'; x.fillRect(0, 0, 800, 300); drawPrims(x, L); }), b = await K.draw(URL.createObjectURL(new Blob([`<svg xmlns="http://www.w3.org/2000/svg" width="800" height="300"><rect width="800" height="300" fill="#fff"/>${primsSvg(L)}</svg>`], { type: 'image/svg+xml' })), 800, 300); const ink = c => { const d = c.getContext('2d').getImageData(0, 0, 800, 300).data, r = [[1e9, -1], [1e9, -1]]; for (let y = 0; y < 300; y++) for (let x = 0; x < 800; x++) if (d[(y * 800 + x) * 4] < 110) { const k = r[x < 400 ? 0 : 1]; k[0] = Math.min(k[0], y); k[1] = Math.max(k[1], y); } return r.flat(); }; return [ink(a), ink(b)]; }); R.near('グラフと表に使う文字の上と下', u[1], u[0], 1);
  },
  '回したものの影と光彩が、SVG と PDF でも同じ向きに落ちる': async (R, open) => {
    const p = await ready(open); await fxDoc(p); await wait(100); await p.shot('fx-turn');
    const s = await p.ev(async () => { const s = await K.svg(), a = K.art(), b = await K.svgCanvas(s); window.__s = s; window.__b = b; const part = (x, y, w, h) => K.diff(K.image(w, h, c => c.drawImage(a, -x, -y)), K.image(w, h, c => c.drawImage(b, -x, -y)), 60).n; return { 回転: part(20, 20, 190, 140), 左右反転: part(210, 20, 180, 140), 星: part(395, 20, 180, 150), スキュー: part(580, 20, 210, 140), 文字: part(30, 170, 240, 200), そのままのシンボル: part(290, 200, 150, 150), '90° のシンボル': part(440, 200, 150, 150), 裏返したシンボル: part(590, 200, 200, 200), グループ: part(200, 380, 190, 160), 線: part(400, 400, 200, 150), 全体: K.diff(a, b, 60).n }; });
    for (const [k, v] of Object.entries(s)) R.is(`SVG：${k}（違う画素 ${v}%）`, v < .9); await save(p, 'fx-turn-svg.png', () => new Promise(r => window.__b.toBlob(b => r(K.b64(b)))));
    R.eq('同じ向きのシンボルは、1 つの定義を使い回す', await p.ev(() => (window.__s.match(/<symbol /g) || []).length), 3);
    const f = await save(p, 'fx-turn.pdf', async () => { const r = await buildVectorPDF({ ab: artboards()[0].id, scope: 'ab', scale: 2, q: 95 }); return K.b64(r.blob); }), png = pdfPng(f, 1);
    if (png) { const d = await p.ev(async u => K.diff(K.art(), await K.draw(u, 800, 600), 60), 'data:image/png;base64,' + readB64(png)); R.is('PDF', d.n < 1, d); }
    // 立体やベベル（絵にする効果）も
    const e = await p.ev(async () => { S.doc.symbols.s1.children[0].effects = [{ ...mkEffect('extrude'), depth: 20, angle: 0 }]; S.doc.symbols.s1.children[1].effects = [{ ...mkEffect('bevel'), size: 6 }]; commit('y'); return K.diff(K.art(), await K.svgCanvas(await K.svg()), 60); }); R.is('回したシンボルの中の立体とベベル', e.n < 1, e);
    const b = await p.ev(async () => { const n = artboards()[0].children.length; await newDocFromSvg(window.__s, 'b'); await K.ready(); const L = artboards()[0].children; return { n, m: L.length, sym: Object.keys(S.doc.symbols).length, use: L.filter(k => k.type === 'symbol').length, rot: L.filter(k => k.type === 'rect').map(k => Math.round(k.rotation)) }; }); R.is('読み直すと、シンボルは 1 つに戻り、余計なグループはできない', b.m === b.n + 1/* 背景の四角 */ && b.sym === 1 && b.use === 4 && b.rot[1] === 90, b);
  },
  'グループの影と、太い線の影が、途中で切れない': async (R, open) => {
    const p = await ready(open); await p.ev(async () => {
      fitAll(); S.set.slots = false; const F = () => [solid('#1f4d5c')], sh = (o = {}) => ({ ...mkEffect('shadow'), color: '#cc0044', alpha: 1, x: 40, y: 30, blur: 0, ...o }), Q = (x, y, o = {}) => mkNode('rect', { x, y, w: 80, h: 60, fills: F(), ...o }), A = artboards()[0].children;
      A.push(mkNode('group', { children: [Q(60, 60), Q(100, 100)], effects: [sh()] }));
      A.push(mkNode('group', { children: [Q(320, 60, { effects: [sh({ x: 0, y: 40, color: '#ffaa00' })] })], effects: [sh({ x: 50, y: 0 })] }));
      A.push(Q(560, 60, { strokes: [mkStroke('#16181d', 24, { align: 'outside' })], effects: [sh({ x: 40, y: 40 })] }));
      A.push(mkNode('group', { rotation: 0, children: [mkNode('group', { children: [Q(80, 320)], effects: [sh({ x: 30, y: 0 })] })], effects: [sh({ x: 0, y: 50, color: '#2b8a3e' })] }));
      S.doc.symbols.s1 = { id: 's1', name: 's', x: 0, y: 0, w: 80, h: 60, children: [Q(0, 0, { effects: [sh({ x: 30, y: 0 })] })] }; syncSymbols(); A.push(mkNode('symbol', { symbol: 's1', x: 320, y: 320, w: 80, h: 60, effects: [sh({ x: 0, y: 50, color: '#2b8a3e' })] }));
      A.push(mkNode('group', { children: [Q(560, 320)], effects: [{ ...mkEffect('glow'), color: '#cc0044', alpha: 1, blur: 40 }] })); reindex(); select([]); commit('x'); await imagesReady();
    }); await p.shot('fx-pad');
    // 影の端の色。[x, y, 色があるべきか]
    const at_ = await p.ev(() => { const c = K.art(), red = (x, y) => { const q = K.px(c, x, y); return q[0] > 180 && q[1] < 60; }, green = (x, y) => { const q = K.px(c, x, y); return q[1] > 110 && q[0] < 80; }; return { 'グループの影の右下の端': [red(217, 187), red(222, 187)], '子の影にも、グループの影が付く': [red(447, 157), red(452, 157)], '太い線の影の端': [red(701, 181), red(706, 181)], '入れ子のグループ': [green(187, 427), green(192, 427)], 'シンボルの影': [green(427, 427), green(432, 427)], '光彩は、だんだん消える': [K.px(c, 560 + 80 + 26, 350)[1] < 252, K.px(c, 560 + 80 + 70, 350)[1] < 252] }; });
    for (const [k, v] of Object.entries(at_)) R.eq(k, v, [true, false]);
    const d = await p.ev(async () => { S.view = { z: 1, x: 0, y: 0 }; S.sel = []; render(false); const a = K.art(), s = K.image(780, 560, x => x.drawImage(cv, 0, 0)), b = K.image(780, 560, x => x.drawImage(a, 0, 0)); const r = { 画面: K.diff(s, b, 40).n, SVG: K.diff(a, await K.svgCanvas(await K.svg()), 60).n }; fitAll(); return r; }); for (const [k, v] of Object.entries(d)) R.is(`${k} も同じ`, v < .4, v);
    const f = await save(p, 'fx-pad.pdf', async () => { const r = await buildVectorPDF({ ab: artboards()[0].id, scope: 'ab', scale: 2, q: 95 }); return K.b64(r.blob); }), png = pdfPng(f, 1); if (png) { const q = await p.ev(async u => K.diff(K.art(), await K.draw(u, 800, 600), 60), 'data:image/png;base64,' + readB64(png)); R.is('PDF も同じ', q.n < .5, q); }
    R.is('選んだものだけの書き出しにも、影が入る', await p.ev(() => { const b = exportBounds([artboards()[0].children[0]]); return b.x + b.w >= 220 && b.y + b.h >= 190; }));
  },
  'フォントを埋め込んだ大きな SVG を、開く・配置する・貼り付ける': async (R, open) => {
    const p = await ready(open), r = await p.ev(async () => {
      const add = i => { const id = uid(); S.doc.assets[id] = { id, type: 'font', family: '大きな字 ' + i, mime: 'font/ttf', data: 'data:font/ttf;base64,' + 'QUJD'.repeat(9 * 262144) }; K.add('text', { x: 40, y: 40 + i * 120 }, { content: '埋め込み ' + i, size: 60, font: '大きな字 ' + i }); };
      add(0); add(1); K.add('rect', { x: 500, y: 300, w: 120, h: 80, fills: [solid('#c33366')] }); const s = await K.svg(), out = { mb: Math.round(s.length / 1048576) }, look = L => { const t = []; walk(L, n => n.type === 'text' ? t.push(n.text.content) : n.type === 'rect' && n.fills[0].color === '#c33366' && t.push([n.x, n.y, n.w, n.h].map(Math.round).join())); return t; };
      try { await newDocFromSvg(s, '読み戻し'); await K.ready(); out.open = look(S.doc.children); } catch (e) { out.open = String(e); }
      await K.fresh(800, 600); try { await placeSvg(s, '配置'); out.place = look(S.doc.children).length; } catch (e) { out.place = String(e); }
      await K.fresh(800, 600); pasteText(s); for (let i = 0; i < 100 && !artboards()[0].children.length; i++) await __wait(50); out.paste = look(S.doc.children).length; return out;
    });
    R.is('十分に大きい', r.mb >= 18, r.mb); R.eq('開く', r.open, ['埋め込み 0', '埋め込み 1', '500,300,120,80']); R.eq('配置', r.place, 3); R.eq('貼り付け', r.paste, 3);
  },
  'どの種類のものを選んでも、設定の欄が出る': async (R, open) => {
    const p = await ready(open, { w: 1200, h: 900 }); await p.click('#toolbar [data-tool="table"]'); await p.drag(await at(p, 100, 100), await at(p, 500, 300)); await p.until(() => dlg.open); await p.ev(() => $$('.dlg-act .btn').pop().click()); await wait(300);
    R.is('表を作ると、色と列の欄が出る', await p.ev(() => K.sel().type === 'table' && /列の幅/.test($('#propsBody').textContent) && /1 行おきの地/.test($('#propsBody').textContent)));
    const r = await p.ev(async () => {
      const a = K.asset(40, 30, x => x.fillRect(0, 0, 40, 30)), F = () => [solid('#1f4d5c')], out = {}; await imagesReady(); const put = (k, n) => { artboards()[0].children.push(n); reindex(); select([n.id]); commit(k); const t = $('#propsBody').textContent.length; out[k] = t > 60 ? 'ok' : t; };
      for (const t of ['rect', 'ellipse', 'polygon', 'star']) put(t, mkNode(t, { x: 10, y: 10, w: 80, h: 60, fills: F() })); put('塗りも線もない図形', mkNode('rect', { x: 10, y: 10, w: 80, h: 60, fills: [], strokes: [] })); put('札のある図形', mkNode('rect', { x: 10, y: 10, w: 80, h: 60, fills: F(), label: '札' }));
      { const n = mkNode('line'); setLine(n, { x: 0, y: 0 }, { x: 90, y: 40 }); put('線', n); } put('画像', mkNode('image', { asset: a, x: 0, y: 0, w: 40, h: 30, ix: 0, iy: 0, iw: 40, ih: 30 })); put('文字', (() => { const n = mkNode('text', { x: 0, y: 0 }); n.text.content = '字'; applyLayout(n); return n; })()); put('塗りのない文字', (() => { const n = mkNode('text', { x: 0, y: 0 }); n.text.content = '字'; n.fills = []; applyLayout(n); return n; })());
      put('グループ', mkNode('group', { children: [mkNode('rect', { x: 0, y: 0, w: 20, h: 20, fills: F() })] })); put('調整レイヤー', mkNode('adjust', { adj: {} })); put('素材', LIB.filter(i => i.d).slice(0, 1).map(i => mkNode('path', { vb: i.vb, d: i.d, x: 0, y: 0, w: 50, h: 50, fills: F() }))[0]);
      for (const [k] of CHART_KINDS) put('グラフ ' + k, mkNode('chart', { x: 0, y: 0, w: 200, h: 150, chart: { ...chartData(), kind: k } })); S.doc.symbols.q = { id: 'q', name: 'q', x: 0, y: 0, w: 20, h: 20, children: [mkNode('rect', { x: 0, y: 0, w: 20, h: 20, fills: F() })] }; put('シンボル', mkNode('symbol', { symbol: 'q', x: 0, y: 0, w: 20, h: 20 }));
      { const n = mkNode('connector'); Object.assign(n, { from: { x: 0, y: 0 }, to: { x: 80, y: 40 } }); put('コネクタ', n); } select([artboards()[0].id]); renderProps(); out.アートボード = $('#propsBody').textContent.length > 60 ? 'ok' : 'NG'; select(artboards()[0].children.map(n => n.id)); renderProps(); out['全部まとめて'] = $('#propsBody').textContent.length > 40 ? 'ok' : 'NG'; select([]); renderProps(); out['何も選ばない'] = $('#propsBody').textContent.length > 60 ? 'ok' : 'NG'; return out;
    }); R.eq('欄が出ないもの', Object.entries(r).filter(([, v]) => v !== 'ok'), []);
  },
  '取り消すと、操作の前に選んでいたものが選ばれる': async (R, open) => {
    const p = await ready(open); await p.ev(() => { fitAll(); for (const [x, y] of [[100, 200], [300, 210], [500, 190]]) K.add('rect', { x, y, w: 100, h: 100 }); }); const sel = () => p.ev(() => S.sel.map(id => artboards()[0].children.findIndex(n => n.id === id)).sort());
    await p.click(...await at(p, 150, 250)); for (const x of [350, 550]) await p.click(...await at(p, x, 250), { mods: 8 }); R.eq('3 つを選ぶ', await sel(), [0, 1, 2]);
    await p.key('Alt+W'); await p.key('Ctrl+Z'); R.eq('整列を取り消す', await sel(), [0, 1, 2]); await p.key('Ctrl+Y'); R.eq('やり直す', await sel(), [0, 1, 2]); await p.key('Ctrl+Z');
    await p.click(...await at(p, 700, 500)); await p.drag(await at(p, 350, 250), await at(p, 350, 400)); await p.key('Ctrl+Z'); R.eq('選んでいないものをドラッグして取り消すと、それが選ばれる', await sel(), [1]);
    await p.click(...await at(p, 150, 250), { mods: 8 }); await p.key('Delete'); R.eq('消す', await p.ev(() => artboards()[0].children.length), 1); await p.key('Ctrl+Z'); R.eq('消したものが、選んだ状態で戻る', await sel(), [0, 1]);
    await p.key('Ctrl+J'); await p.key('Ctrl+Z'); R.eq('複製を取り消すと、元のほうが選ばれる', await sel(), [0, 1]); await p.key('Ctrl+G'); await p.key('Ctrl+Z'); R.eq('グループ化を取り消すと、中身が選ばれる', await sel(), [0, 1]);
    await p.key('Ctrl+G'); await p.key('Ctrl+Shift+G'); await p.key('Ctrl+Z'); R.eq('グループ解除を取り消すと、グループが選ばれる', await p.ev(() => selNodes().map(n => n.type)), ['group']); await p.key('Ctrl+Z');
    await p.drag(await at(p, 550, 250), await at(p, 550, 420), { mods: 1 }); R.eq('Alt + ドラッグで複製', await p.ev(() => artboards()[0].children.length), 4); await p.key('Ctrl+Z'); R.eq('取り消すと、元のほうが選ばれる', await sel(), [2]);
    await p.key('M'); await p.drag(await at(p, 100, 420), await at(p, 200, 500)); await p.key('Ctrl+Z'); R.eq('図形の作成を取り消すと、前に選んでいたもの', await sel(), [2]);
    await p.key('V'); await p.click(...await at(p, 150, 250)); await p.fill('#propsBody .nf input', '40'); await p.click(...await at(p, 550, 250)); await p.key('Ctrl+Z'); R.eq('数値の変更を取り消すと、変えたものが選ばれる', await sel(), [0]);
  },
  '狭い画面で、作品名と保存の状態が切れない': async (R, open) => {
    for (const [lang, width] of [['ja', 1000], ['ja', 900], ['ja', 768], ['ja', 375], ['en', 768], ['en', 375]]) {
      const p = await open('/atelia/', { width, height: 800, mobile: true, lang }); await p.ev(async () => { createDoc({ name: '春の新メニューのちらし', w: 800, h: 600 }); }); await wait(500);
      const r = () => p.ev(() => { const q = s => document.querySelector(s).getBoundingClientRect(), n = q('#docName'), s = q('#saveState'), m = q('#menus'); return { name: Math.round(n.width), right: Math.round(s.right), state: document.querySelector('#saveState').textContent, over: n.right > s.left + 1 || m.right > n.left + 1, menus: Math.round(m.width), page: document.documentElement.scrollWidth, tip: document.querySelector('#saveState').title }; }), a = await r();
      R.is(`${lang} ${width}px：右端に収まり、重ならない`, a.right <= width && !a.over && a.name >= 60 && a.menus >= 96 && a.page <= width && !!a.tip, a);
      if (lang === 'ja' && width !== 1000) await p.shot(`head-${width}`);
      await p.ev(() => { const b = document.createElement('div'); b.className = 'alk-bar'; b.innerHTML = '<span>x</span><button class="btn">Moxion に戻す</button>'; const st = document.createElement('style'); st.textContent = '.alk-bar{display:inline-flex;margin:0 4px}.alk-bar span{display:none}.alk-bar .btn{white-space:nowrap;height:28px;min-height:0;padding:0 14px;font-size:12px}'; document.head.append(st); document.querySelector('#docName').before(b); }); const b = await r(); R.is(`${lang} ${width}px：「戻す」のボタンがあっても切れない`, b.right <= width && !b.over, b);
      await p.close();
    }
    const p = await ready(open); R.eq('広い画面では、今までどおりの文', await p.ev(() => document.querySelector('#saveState').textContent.length > 4), true);
  },
};
