// 第 3 回の機能を足す前の版（/__base/）で作った作品が、画面・PNG・SVG・PDF で同じになるかを比べる
import { kit, wait } from '../lib.mjs';

/* 以前の版のページの中で、いろいろな作品を作って JSON で返す */
const samples = async () => {
  const out = {}, P = (c, a = 1) => solid(c, a), R = o => mkNode('rect', o);
  const G = (type, st, angle = 45) => ({ type, angle, visible: true, stops: st.map(([pos, color, alpha = 1]) => ({ pos, color, alpha })) });
  const text = (o, t, f) => { const n = mkNode('text', o); Object.assign(n.text, t); if (f) n.fills = f; const L = layoutText(n); if (n.text.vertical || n.text.autoW) n.w = L.w; n.h = L.h; return n; };
  const make = async (name, w, h, fn) => { createDoc({ name, w, h }); await K.ready(); const ab = artboards()[0]; await fn(ab, ab.children); reindex(); commit('x'); await imagesReady(); await __wait(150); out[name] = K.json(); };
  const photo = () => K.asset(300, 200, x => { const g = x.createLinearGradient(0, 0, 300, 200); g.addColorStop(0, '#c33'); g.addColorStop(1, '#36c'); x.fillStyle = g; x.fillRect(0, 0, 300, 200); for (let i = 0; i < 60; i++) { x.fillStyle = `hsl(${i * 37} 60% 50%)`; x.fillRect((i * 97) % 300, (i * 53) % 200, 22, 22); } x.clearRect(120, 80, 40, 40); });
  for (const [i, t] of TEMPLATES.entries()) { loadDoc(buildTplDoc(t), { fresh: true }); await K.ready(); out['tpl' + i] = K.json(); }
  await make('styles', 1000, 1200, (ab, L) => BUILTIN_STYLES.forEach((st, i) => {
    const x = 30 + i % 4 * 240, y = 20 + Math.floor(i / 4) * 230, a = text({ x, y }, { content: 'あA字', size: 70, weight: 900 }), b = mkNode('star', { x: x + 40, y: y + 110, w: 100, h: 100 });
    styleOnto(a, st); styleOnto(b, st); L.push(a, b);
  }));
  await make('text', 1000, 900, (ab, L) => {
    L.push(text({ x: 40, y: 30 }, { content: 'Tracking 字間\n2 行目', size: 44, tracking: 80, underline: true, align: 'right' }), text({ x: 420, y: 30, w: 300 }, { content: '枠で折り返す文章。英語 words も wrap する、句読点。', size: 30, autoW: false, align: 'center', strike: true }, [G('linear', [[0, '#d40'], [1, '#04a']])]),
      text({ x: 820, y: 30, rotation: 8 }, { content: '縦書き、テスト。12ー「A」\n二列目 abc', size: 36, vertical: true, underline: true }), text({ x: 620, y: 260, h: 200 }, { content: '枠つきの縦書きは高さで折り返す', size: 32, vertical: true, autoW: false, align: 'center' }, [G('radial', [[0, '#fa0'], [1, '#a00']])]));
    L[3].strokes = [mkStroke('#222222', 4, { align: 'outside' })];
    const t = text({ x: 60, y: 260, w: 100, h: 100, flipX: true, rotation: -12 }, { content: 'Flipped 反転', size: 50, italic: true, weight: 700 }); t.strokes = [mkStroke('#ffffff', 6, { align: 'outside' }), mkStroke('#cc0044', 2, { align: 'center', dash: 'dash' })]; L.push(t);
    for (const [i, o] of [{}, { flip: true, offset: 6 }, { align: 'center', start: .5, underline: true }].entries()) {
      const e = mkNode(i ? 'path' : 'ellipse', { x: 60 + i * 310, y: 560, w: 240, h: 200, ...(i ? { vb: [240, 200], d: 'M0 150C60 0 180 0 240 150', rule: 'nonzero' } : {}) }); L.push(e); reindex();
      startPathText({ n: e, si: 0, frac: .1 }); const n = N(S.editing); n.text.content = 'パスに沿う文字 along'; Object.assign(n.text, { size: 34 }, o); if (i === 2) n.fills = [G('linear', [[0, '#e22'], [1, '#22e']], 0)]; S.editNew = false; finishTextEdit(); fitPathText(n);
    }
  });
  await make('figure', 1600, 1500, (ab, L) => {
    CHART_KINDS.forEach(([k], i) => L.push(mkNode('chart', { x: 20 + i % 5 * 315, y: 20 + Math.floor(i / 5) * 260, w: 300, h: 240, rotation: i === 3 ? 6 : 0, chart: { ...chartData(), kind: k, title: i % 2 ? '題名' : '', values: i % 3 === 0 } })));
    const g = tableData(); g.cols = autoCols(g); g.c.stripe = '#eef1f3'; L.push(mkNode('table', { x: 1290, y: 290, w: 290, h: 200, table: { ...g, size: 16 } }));
    L.push(qrGroup(QR.make('https://apps.sousuque.com/atelia/', 'M'), { kind: 'text', text: 'x', shape: 'round' }, { x: 40, y: 560, w: 200, h: 200 }, P('#16181d'), P('#ffffff')));
    const lb = it => libItemNode(LIB.find(i => i.name === it), { x: 0, y: 0, w: 160, h: 160 });
    const a = Object.assign(lb('処理'), { x: 300, y: 580, label: 'はじめ', diagram: true }), b = Object.assign(lb('判断'), { x: 640, y: 700, label: '判断する？', diagram: true, flipX: true }); L.push(a, b);
    for (const [i, route] of ['straight', 'elbow', 'curve'].entries()) L.push(mkNode('connector', { route, from: { id: a.id, side: ['r', 'b', 't'][i], x: 0, y: 0 }, to: { id: b.id, side: ['l', 'b', 't'][i], x: 0, y: 0 }, label: i ? '' : 'はい' }));
    for (const [i, st] of ['road', 'rail', 'river', 'coast'].entries()) { const n = mkNode('path', { x: 860, y: 560 + i * 60, w: 300, h: 50, vb: [300, 50], d: 'M0 40C80 -20 200 70 300 10', fills: [], strokes: [mkStroke('#888888', 12)] }); setMapStyle(n.strokes[0], st); L.push(n); }
    L.push(mkNode('group', { children: [0, 1].map(i => { const n = mkNode('line'); setLine(n, { x: 1200, y: 560 + i * 120 }, { x: 1400, y: 680 - i * 120 }); n.strokes = [mkStroke('#999999', 16)]; setMapStyle(n.strokes[0], 'road'); return n; }) }));
    ['both', 'in', 'out', 'belly'].forEach((k, i) => { const n = mkNode('path', { x: 40 + i * 200, y: 840, w: 160, h: 100, vb: [160, 100], d: 'M0 100C40 -40 120 -40 160 100', fills: [], strokes: [mkStroke('#1f4d5c', 18, { cap: i % 2 ? 'round' : 'butt' })] }); setProfile(n.strokes[0], mkProfile(k)); L.push(n); });
    ['inside', 'center', 'outside'].forEach((al, i) => ['rect', 'ellipse', 'polygon', 'star'].forEach((t, j) => { const n = mkNode(t, { x: 40 + (i * 4 + j) * 125, y: 1000, w: 90, h: 90, rotation: j * 15 }); n.strokes = [mkStroke('#223344', 10, { align: al, dash: ['solid', 'dash', 'dot'][i], join: ['miter', 'round', 'bevel'][i] })]; if (t === 'rect') n.radius = [20, 0, 10, 30]; n.fills = [G(['linear', 'radial', 'conic'][i], [[0, '#ffcc00'], [.5, '#ff0066', .4], [1, '#3300cc']], j * 40)]; L.push(n); }));
    HEADS.forEach(([h], i) => { const n = mkNode('line'); setLine(n, { x: 60 + i * 260, y: 1180 }, { x: 260 + i * 260, y: 1230 }); n.strokes = [mkStroke('#16181d', 8, { start: h, end: h, dash: i % 2 ? 'dash' : 'solid' })]; L.push(n); });
    LIB.filter(i => !i.parts).slice(0, 48).forEach((it, i) => L.push(libItemNode(it, { x: 40 + i % 24 * 64, y: 1290 + Math.floor(i / 24) * 80, w: 56, h: 56 })));
  });
  await make('compose', 1200, 1200, async (ab, L) => {
    ab.fills = [G('linear', [[0, '#f4efe6'], [1, '#c8d8e8']], 90)];
    const a = photo(); await imagesReady(); const I = o => mkNode('image', { asset: a, w: 300, h: 200, ix: 0, iy: 0, iw: 300, ih: 200, ...o });
    L.push(I({ x: 20, y: 20 }), I({ x: 340, y: 20, ix: -60, iy: -40, iw: 450, ih: 300, radius: [30, 30, 0, 0], rotation: 5, strokes: [mkStroke('#ffffff', 8, { align: 'inside' })] }), I({ x: 700, y: 20, adj: { brightness: 15, contrast: 20, saturation: 30, temperature: 25, curve: { rgb: [[0, 0], [64, 50], [192, 205], [255, 255]] }, vignette: 40 } }), I({ x: 20, y: 250, adj: { halftone: 8 } }), I({ x: 340, y: 250, quad: [[.1, .1], [1, 0], [.9, 1], [0, .8]] }));
    L.push(mkNode('group', { mask: true, children: [mkNode('star', { x: 700, y: 250, w: 220, h: 220, points: 7, inner: .6 }), I({ x: 660, y: 240, w: 330, h: 240, iw: 330, ih: 240 })] }));
    const pg = mkNode('group', { children: [R({ x: 960, y: 260, w: 200, h: 140, fills: [P('#1f4d5c')] }), text({ x: 980, y: 300 }, { content: '遠近', size: 60, weight: 700 }, [P('#ffffff')])], effects: [fx_('shadow', '#000000', .4, 8, 8, 12)] });
    L.push(pg); reindex(); const q = quadOf(pg); setQuad(pg, [{ x: q[0].x + 20, y: q[0].y + 30 }, q[1], q[2], { x: q[3].x + 10, y: q[3].y - 20 }]);
    BLENDS.flatMap(b => b.items).forEach(([m], i) => L.push(R({ x: 20 + i % 8 * 140, y: 520 + Math.floor(i / 8) * 100, w: 150, h: 90, fills: [P(['#c8102e', '#1f6fd1', '#f4a300'][i % 3], .8)], blend: m, opacity: i % 2 ? .7 : 1 })));
    const kid = [mkNode('ellipse', { x: 0, y: 0, w: 80, h: 80, fills: [P('#5b8c5a')] }), text({ x: 10, y: 20 }, { content: '印', size: 40 }, [P('#ffffff')])], sym = { id: 'symA', name: '記号', x: 0, y: 0, w: 80, h: 80, children: kid }; S.doc.symbols.symA = sym; syncSymbols();
    L.push(mkNode('symbol', { symbol: 'symA', x: 40, y: 760, w: 120, h: 120 }), mkNode('symbol', { symbol: 'symA', x: 200, y: 760, w: 200, h: 90, rotation: 20, flipX: true, opacity: .6 }));
    const mk = LIB.find(i => i.name === 'ノートパソコン'); L.push(mockupNode(mk, { x: 440, y: 740, w: 300, h: 200 }));
    ['shadow', 'innerShadow', 'glow', 'innerGlow'].forEach((t, i) => L.push(R({ x: 780 + i % 2 * 190, y: 740 + Math.floor(i / 2) * 130, w: 140, h: 90, radius: [12, 12, 12, 12], fills: [P('#e8f0f4')], effects: [mkEffect(t)] })));
    L.push(mkNode('group', { opacity: .5, rotation: 0, children: [R({ x: 60, y: 940, w: 120, h: 120, fills: [P('#c8102e')] }), mkNode('ellipse', { x: 120, y: 980, w: 140, h: 120, fills: [P('#111111')] })], effects: [fx_('glow', '#ffcc00', .8, 0, 0, 14)] }));
    const adj = mkNode('adjust', { adj: { saturation: -40, temperature: 20 }, opacity: .8 }); L.push(adj, R({ x: 400, y: 1000, w: 200, h: 100, fills: [P('#ff8800')] }));
  });
  await make('plain', 900, 700, async (ab, L) => { // PDF 用。調整レイヤーのないもの
    const a = photo(); await imagesReady();
    L.push(R({ x: 30, y: 30, w: 200, h: 130, fills: [G('linear', [[0, '#ffcc00'], [1, '#cc0066', .3]], 30)], radius: [24, 0, 24, 0] }), mkNode('ellipse', { x: 260, y: 30, w: 160, h: 130, fills: [G('radial', [[0, '#ffffff'], [1, '#1f6fd1']])], strokes: [mkStroke('#0b2a55', 12, { align: 'outside' })] }), text({ x: 30, y: 200 }, { content: '見出し ABC', size: 60, weight: 700, underline: true }), text({ x: 760, y: 40 }, { content: '縦（書）。12', size: 40, vertical: true }), R({ x: 460, y: 40, w: 160, h: 100, fills: [P('#ffffff')], effects: [fx_('shadow', '#000000', .45, 10, 14, 24)] }), mkNode('image', { asset: a, x: 40, y: 320, w: 300, h: 200, ix: 0, iy: 0, iw: 300, ih: 200, rotation: 10 }), mkNode('group', { mask: true, children: [mkNode('ellipse', { x: 400, y: 320, w: 200, h: 200 }), mkNode('image', { asset: a, x: 380, y: 320, w: 300, h: 200, ix: 0, iy: 0, iw: 300, ih: 200 })] }), R({ x: 600, y: 480, w: 200, h: 140, fills: [P('#f4a300')], blend: 'multiply', opacity: .7 }));
  });
  return out;
};
const look = async (doc, pdf) => { // 絵は、画素のハッシュと、比べるための小さな絵で返す
  await K.load(doc); const ab = artboards()[0], sum = async u => [...new Uint8Array(await crypto.subtle.digest('SHA-1', u))].map(v => v.toString(16).padStart(2, '0')).join('');
  const hash = c => sum(c.getContext('2d').getImageData(0, 0, c.width, c.height).data), r = {};
  for (const [k, z] of [['fit', 0], ['zoom', 2]]) { if (z) { S.view = { z, x: -100 * z, y: -100 * z }; } else fitAll(); FXCACHE.clear(); invalidateRender(); render(false); for (let i = 0; i < 100 && FXRUN.size; i++) await __wait(50); render(false); r['画面 ' + k] = await sum(ctx.getImageData(0, 0, cv.width, cv.height).data); }
  for (const s of [1, 2]) { const c = await renderWarm(() => renderArtboardCanvas(ab, s, s === 2, null)); r[`PNG ${s} 倍`] = await hash(c); if (s === 1) r.png = c.toDataURL('image/webp', .9); }
  r.SVG = await renderWarm(() => exportSVG({ scope: 'ab' }, ab));
  { const c = renderArtboardCanvas(ab, 1, false, null); r.far = K.diff(await renderWarm(() => renderArtboardCanvas(ab, 1, false, null)), await K.draw(URL.createObjectURL(new Blob([r.SVG], { type: 'image/svg+xml' })), c.width, c.height), 60).n; }
  /* 回したものに効果があると、影の向きを直したぶん SVG の組み立てが変わる */
  r.turn = false; walk(ab.children, n => { if (hasFx(n) && (n.rotation || n.flipX || n.flipY)) r.turn = true; });
  if (pdf) { const b = await buildVectorPDF({ ab: ab.id, scope: 'ab', scale: 2, q: 90 }); r.PDF = await sum(new TextEncoder().encode((new TextDecoder('latin1').decode(await b.blob.arrayBuffer())).replace(/\/CreationDate\(.*?\)/, '')).buffer); r.reasons = b.reasons; }
  return r;
};
// 第 3 回のあとで、SVG の文字の高さと、回したものの影の向きを、画面に合わせて直した。そこだけを外して比べる
const plain = s => s.replace(/<(text|tspan) [^>]*>/g, t => t.replace(/ (y|dominant-baseline|data-atelia-mid)="[^"]*"/g, ''));
export default {
  '以前の作品の見た目が変わらない': async (R, open) => {
    const a = await open('/__base/atelia/'); await kit(a);
    /* グループの影と、太い線の影が途中で切れる不具合を直した（2026-12-25）。前の版にも同じ直しを当てて、ほかが変わっていないことを見る */
    await a.ev(() => { const old = paintPad, line = k => k.type === 'text' ? Math.max(0, ...k.strokes.filter(s => s.visible).map(s => s.width * (s.align === 'center' ? .5 : 1))) : old({ ...k, effects: [] }); paintPad = k => k.children ? Math.max(0, ...k.children.map(paintPad)) + fxPad(k) : k.type === 'symbol' ? (s => s ? Math.max(0, ...s.children.map(c => paintPad(c) * Math.max(k.w / s.w, k.h / s.h))) + fxPad(k) : 0)(symOf(k)) : Math.max(line(k) + fxPad(k), k.type === 'text' ? k.text.size * .3 : 0); });
    const docs = await a.ev(samples), b = await open('/atelia/'); await kit(b);
    R.is('見本の作品を作れる', Object.keys(docs).length === 20, Object.keys(docs));
    for (const [name, doc] of Object.entries(docs)) {
      await a.front(); const x = await a.ev(look, doc, name === 'plain'); await b.front(); const y = await b.ev(look, doc, name === 'plain');
      R.is(`${name}：SVG は、前より画面に近いか同じ`, y.far <= x.far + .02, [x.far, y.far]); x.SVG = plain(x.SVG); y.SVG = plain(y.SVG);
      for (const k of Object.keys(x)) if (k !== 'png' && k !== 'far' && !(k === 'SVG' && x.turn)) R.is(`${name}：${k} が同じ`, JSON.stringify(x[k]) === JSON.stringify(y[k]), k === 'SVG' && x[k] !== y[k] ? (() => { let i = 0; while (x[k][i] === y[k][i]) i++; return [x[k].slice(i - 60, i + 120), y[k].slice(i - 60, i + 120)]; })() : [x[k], y[k]].map(v => String(v).slice(0, 60)));
      if (process.env.SHOW) { const fs = await import('node:fs'), { OUT } = await import('../lib.mjs'); fs.writeFileSync(`${OUT}/compat-${name}.webp`, Buffer.from(x.png.split(',')[1], 'base64')); }
    }
  },
};
