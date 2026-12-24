// 文字の変形（ワープ）・立体・ベベル・オーバーレイ
import { ready, at, menu, save, pdfPng, readB64, wait } from '../lib.mjs';

export default {
  '5 つの変形を、回転・反転・縦書き・パス上・遠近変形と組み合わせる': async (R, open) => {
    const p = await ready(open, { w: 1200, h: 900 });
    const r = await p.ev(async () => {
      const T = (o, t, w) => { const n = N(K.add('text', o, { size: 54, weight: 700, ...t })); n.text.warp = { bend: .5, h: 0, v: 0, axis: 'h', ...w }; return n; };
      BENDS.forEach(([k], i) => T({ x: 40 + i % 3 * 390, y: 60 + Math.floor(i / 3) * 150 }, { content: 'ワープの文字' }, { type: k }));
      T({ x: 820, y: 220, rotation: 20, flipX: true }, { content: '反転回転' }, { type: 'arc', bend: -.4 }); T({ x: 60, y: 380 }, { content: '縦書き変形', vertical: true }, { type: 'arc', axis: 'v' });
      T({ x: 220, y: 420, skewX: -20 }, { content: '色と大小', runs: [{ n: 1, color: '#e60012' }, { n: 2, k: 1.5 }, { n: 1, color: '#1f6fd1' }] }, { type: 'flag', h: .3 }).fills = [lin([[0, '#ff7a00'], [1, '#a0009a']], 0)];
      const e = N(K.add('path', { x: 560, y: 460, w: 300, h: 100, vb: [300, 100], d: 'M0 100C80 -20 220 -20 300 100', rule: 'nonzero' })); startPathText({ n: e, si: 0, frac: .02 }); const n = N(S.editing); n.text.content = 'パスと変形'; n.text.size = 40; S.editNew = false; finishTextEdit(); fitPathText(n); n.text.warp = { type: 'arch', bend: .5, h: 0, v: 0, axis: 'h' };
      const q = T({ x: 900, y: 420 }, { content: '遠近', size: 90 }, { type: 'bulge' }), b = N(K.add('rect', { x: 880, y: 400, w: 260, h: 180, fills: [solid('#cfe3e8')] })); artboards()[0].children.splice(-1); artboards()[0].children.splice(artboards()[0].children.indexOf(q), 0, b); reindex(); select([b.id, q.id]); groupSel(); const g = K.sel(), Q = quadOf(g); setQuad(g, [{ x: Q[0].x, y: Q[0].y + 40 }, Q[1], Q[2], { x: Q[3].x, y: Q[3].y - 40 }]);
      const f = T({ x: 60, y: 760 }, { content: '効果つき', size: 60 }, { type: 'arc', bend: .3 }); f.effects = [mkEffect('shadow')]; f.strokes = [mkStroke('#ffcc00', 6, { align: 'outside' })];
      artboards()[0].fills = [solid('#ffffff')]; select([]); commit('x'); fitAll();
      // 描いた絵が、見えている範囲（bounds）に収まり、範囲の端まで届いているか
      const out = {};
      for (const n of artboards()[0].children) { if (n.type !== 'text' || n.sub || hasFx(n)) continue; const b = bounds(n), c = K.image(1200, 900, x => drawNode(x, n, { editor: false })), d = c.getContext('2d').getImageData(0, 0, 1200, 900).data; let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1; for (let y = 0; y < 900; y++) for (let x = 0; x < 1200; x++) if (d[(y * 1200 + x) * 4 + 3] > 40) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } out[n.text.content + n.text.warp.type] = [x0 - b.x, y0 - b.y, b.x + b.w - x1, b.y + b.h - y1].map(Math.round); }
      return out;
    });
    for (const [k, v] of Object.entries(r)) R.is(`${k}：文字が枠の中に収まる`, v.every(d => d > -8 && d < 70), v);
    await wait(150); await p.shot('bend-all');
    const s = await p.ev(async () => { const s = await K.svg(); return { s, d: K.diff(K.art(), await K.svgCanvas(s), 70), warn: SVG_WARN.bend }; }); R.is('SVG', s.d.n < .6 && s.warn, s.d);
    const f = await save(p, 'bend.pdf', async () => { const r = await buildVectorPDF({ ab: artboards()[0].id, scope: 'ab', scale: 2, q: 95 }); window.__r = r.reasons; return K.b64(r.blob); }); pdfPng(f, 1);
    R.eq('PDF で画像にするのは、グラデーションの変形・効果・遠近変形だけ', await p.ev(() => window.__r), { bend: 1, warp: 1, effect: 1 });
    const back = await p.ev(async s => { const a = K.art(); await newDocFromSvg(s, 'b'); await K.ready(); let n = 0; walk(S.doc.children, k => { if (k.type === 'text' && k.text.warp) n++; }); return { n, d: K.diff(a, K.art(), 70) }; }, s.s); R.is('SVG を読み直すと、変形した文字に戻る', back.n === 10 && back.d.n < 1.5, back);
  },
  'メニューとつまみで変形し、枠・当たり判定・大きさの変更が合う': async (R, open) => {
    const p = await ready(open); const id = await p.ev(() => { fitAll(); return K.add('text', { x: 200, y: 250 }, { content: '曲げる文字です', size: 60, weight: 700 }); });
    R.is('書式 > ワープテキスト > 円弧', await menu(p, '書式', 'ワープテキスト', '円弧')); await p.fill('#propsBody [data-k="bendbend"]', '80');
    const b = await p.ev(() => { const n = K.sel(), b = bounds(n); return { b, w: n.w, h: n.h, warp: n.text.warp }; }); R.is('円弧にすると、枠が高くなる', b.warp.type === 'arc' && b.warp.bend === .8 && b.b.h > b.h * 1.8 && b.b.w < b.w * 1.1, b); await p.shot('bend-arc');
    await p.key('Escape'); await p.click(...await at(p, b.b.x + b.b.w / 2, b.b.y + 20)); R.eq('盛り上がった所を押して選べる', await p.ev(() => S.sel[0]), id);
    // 右下を引いて拡大：左上は動かない
    const c = await p.ev(() => ({ a: K.at(bounds(K.sel()).x + bounds(K.sel()).w, bounds(K.sel()).y + bounds(K.sel()).h), s: K.sel().text.size })); await p.drag(c.a, [c.a[0] + 60, c.a[1] + 30]);
    const d = await p.ev(() => ({ b: bounds(K.sel()), s: K.sel().text.size })); R.near('枠の左上は動かない', [d.b.x, d.b.y], [b.b.x, b.b.y], .6); R.is('文字が大きくなる', d.s > c.s * 1.08, [c.s, d.s]);
    // 整列：見えている枠で中央にそろう
    await p.key('Alt+H'); await p.key('Alt+V'); const m = await p.ev(() => bcenter(bounds(K.sel()))); R.near('整列は、見えている枠の中央', [m.x, m.y], [400, 300], .01);
    await p.key('Enter'); await wait(80); R.is('入力中は平らに表示', await p.ev(() => S.editing && !bentShown(N(S.editing)))); await p.shot('bend-edit'); await p.key('Escape');
    R.is('アウトラインを作成しても同じ形', await p.ev(async () => { const n = K.sel(), a = bounds(n); await outlineText(); const b = bounds(K.sel()); return K.sel().type === 'group' && Math.abs(a.w - b.w) < a.w * .12 && Math.abs(a.y - b.y) < 30; })); await p.shot('bend-outline'); await p.key('Ctrl+Z');
    R.is('ワープを外す', await menu(p, '書式', 'ワープテキスト', 'なし')); R.is('平らに戻る', await p.ev(() => !K.sel().text.warp));
  },
  '立体・ベベル・オーバーレイ': async (R, open) => {
    const p = await ready(open); await p.ev(() => fitAll()); await p.ev(() => K.add('rect', { x: 100, y: 100, w: 160, h: 100, fills: [solid('#ff4d3d')] }));
    // 効果を足して、種類を変える（Properties）
    const plus = () => p.ev(() => { const h = $$('#propsBody .sub-h').find(h => h.textContent === 'Effects'); h.querySelector('button').click(); }), kind = v => p.ev(v => { const g = $$('#propsBody .pg').find(g => g.querySelector('.sub-h')?.textContent === 'Effects'), s = g.querySelector('select'); s.value = v; s.dispatchEvent(new Event('change')); }, v);
    await plus(); await kind('extrude'); await p.fill('#propsBody [data-k="fxdepth0"]', '40'); await p.fill('#propsBody [data-k="fxangle0"]', '0');
    let c = await p.ev(() => { const c = K.art(), e = K.sel().effects[0]; return { e, front: K.px(c, 180, 150), side: K.px(c, 280, 150), end: K.px(c, 298, 150), out: K.px(c, 306, 150) }; });
    R.is('押し出した側面が、右へ 40 px 出る', c.e.type === 'extrude' && c.front[0] === 255 && c.side[3] === 255 && c.side[2] > c.side[0] && c.end[3] > 200 && c.out.join() === '255,255,255,255', c); R.is('奥ほど暗い', c.end[2] < c.side[2], c);
    await p.shot('fx-extrude'); await kind('bevel'); await p.fill('#propsBody [data-k="fxangle0"]', '90');
    c = await p.ev(() => { const c = K.art(); return { top: K.px(c, 180, 103), mid: K.px(c, 180, 150), bottom: K.px(c, 180, 197) }; }); R.is('上から光を当てると、上の縁が明るく下の縁が暗い', c.top[1] > c.mid[1] + 30 && c.bottom[0] < c.mid[0] - 40 && c.mid.join() === '255,77,61,255', c); await p.shot('fx-bevel');
    await kind('gradOverlay'); c = await p.ev(() => { const c = K.art(); return [K.px(c, 180, 102), K.px(c, 180, 198), K.px(c, 90, 150)]; }); R.is('グラデーションオーバーレイが、形の中だけにかかる', c[0][1] > 200 && c[1][1] < 90 && c[2].join() === '255,255,255,255', c);
    await kind('patOverlay'); R.is('パターンオーバーレイ', await p.ev(() => { const c = K.art(), s = new Set(); for (let x = 110; x < 250; x++) s.add(K.px(c, x, 150)[0] < 180); return s.size === 2; })); await p.shot('fx-pattern');
    // 描画モード
    await p.ev(() => { const g = $$('#propsBody .pg').find(g => g.querySelector('.sub-h')?.textContent === 'Effects'), s = g.querySelectorAll('select')[1]; s.value = 'multiply'; s.dispatchEvent(new Event('change')); }); R.eq('描画モードを選べる', await p.ev(() => K.sel().effects[0].blend), 'multiply');
    await p.key('Ctrl+Z'); R.eq('取り消し', await p.ev(() => N(S.sel[0]).effects[0].blend), 'source-over');
  },
  '効果の書き出しが、画面と同じになる': async (R, open) => {
    const p = await ready(open, { w: 900, h: 700 });
    await p.ev(async () => {
      BUILTIN_STYLES.slice(-4).forEach((st, i) => { K.add('text', { x: 40 + i % 2 * 430, y: 30 + Math.floor(i / 2) * 160 }, { content: '立体の字', size: 90, weight: 900 }); styleOnto(K.sel(), st); });
      const ab = artboards()[0]; ab.fills = [solid('#e8edf0')];
      K.add('star', { x: 60, y: 380, w: 180, h: 180, rotation: 15, fills: [solid('#ffcc00')], effects: [{ ...mkEffect('bevel'), size: 14 }, { ...mkEffect('extrude'), depth: 20, angle: 90 }, mkEffect('shadow')] });
      K.add('ellipse', { x: 300, y: 380, w: 200, h: 160, skewX: 20, fills: [solid('#1f6fd1')], effects: [{ ...mkEffect('gradOverlay'), blend: 'multiply', paint: { type: 'linear', angle: 0, stops: [{ pos: 0, color: '#ffffff', alpha: 1 }, { pos: 1, color: '#000000', alpha: 1 }] } }] });
      const a = K.add('rect', { x: 560, y: 380, w: 120, h: 120, fills: [solid('#5b8c5a')] }), b = K.add('ellipse', { x: 640, y: 430, w: 140, h: 120, fills: [solid('#c33366')] }); select([a, b]); groupSel(); K.sel().effects = [{ ...mkEffect('patOverlay'), paint: mkPattern('dots', { size: 24, color: '#ffffff', alpha2: 0 }), alpha: .8 }]; K.sel().opacity = .9; select([]); commit('x'); fitAll();
    });
    await wait(200); await p.shot('fx-all');
    R.is('画面の表示と PNG が同じ', await p.ev(() => { S.view = { z: 1, x: 0, y: 0 }; S.sel = []; render(false); const a = K.image(700, 600, x => x.drawImage(cv, 0, 0)), b = K.image(700, 600, x => x.drawImage(K.art(), 0, 0)); const d = K.diff(a, b, 30); fitAll(); return d.n < .3 || d; }) === true);
    const s = await p.ev(async () => { const s = await K.svg(); return { s: (s.match(/<text|<path|<ellipse|<polygon/g) || []).length, d: K.diff(K.art(), await K.svgCanvas(s), 60), fx: SVG_WARN.fx }; }); R.is('SVG（本体はベクターのまま、効果は絵）', s.d.n < 1 && s.fx && s.s >= 8, s);
    const f = await save(p, 'fx.pdf', async () => { const r = await buildVectorPDF({ ab: artboards()[0].id, scope: 'ab', scale: 2, q: 95 }); return K.b64(r.blob); }), png = pdfPng(f, 1);
    if (png) { const d = await p.ev(async u => { const a = K.art(), b = await K.draw(u, 900, 700), cut = c => K.image(900, 330, x => x.drawImage(c, 0, -365)); return K.diff(cut(a), cut(b), 60); }, 'data:image/png;base64,' + readB64(png)); R.is('PDF（図形の部分）', d.n < 1, d); }
    R.is('スタイルを大きな文字に当てると、立体の深さも合わせて変わる', await p.ev(() => { K.add('text', { x: 0, y: 0 }, { content: '大', size: 200 }); applyStyle(BUILTIN_STYLES[20]); return Math.abs(K.sel().effects[0].depth - 32) < .01; }));
    R.is('色の置き換えが、効果の 2 色と塗りに届く', await p.ev(() => { const c = new Set(allColors().map(x => x[0])); return ['#a3120a', '#1f4d9c', '#ff8a1f'].every(v => c.has(v)); }));
    R.is('Moxion へは絵で渡す', await p.ev(() => moxionPlan(artboards()[0], false).layers.length > 5));
  },
};
