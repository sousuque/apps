// 第 3 回で足したものを 1 枚に詰めた作品。保存・書き出し・受け渡しの総点検に使う（800 × 600）
export const sink = p => p.ev(async () => {
  const photo = K.asset(300, 200, x => { const g = x.createLinearGradient(0, 0, 300, 200); g.addColorStop(0, '#2a7f9e'); g.addColorStop(1, '#f2c14e'); x.fillStyle = g; x.fillRect(0, 0, 300, 200); x.fillStyle = '#ffffff'; x.beginPath(); x.arc(210, 70, 34, 0, 7); x.fill(); x.fillStyle = '#7a2e4d'; x.fillRect(30, 110, 90, 60); });
  const tile = K.asset(32, 32, x => { x.fillStyle = '#fff3d6'; x.fillRect(0, 0, 32, 32); x.fillStyle = '#d9822b'; x.fillRect(4, 4, 12, 12); }), back = K.asset(80, 60, x => { x.fillStyle = '#e8f0f2'; x.fillRect(0, 0, 80, 60); x.fillStyle = '#dbe6ea'; x.fillRect(0, 0, 40, 30); });
  await imagesReady(); await __wait(60);
  const ab = artboards()[0], grad = (a, b, angle = 0) => ({ type: 'linear', angle, visible: true, stops: [{ pos: 0, color: a, alpha: 1 }, { pos: 1, color: b, alpha: 1 }] }), ids = {};
  ab.fills = [solid('#ffffff'), mkImagePaint(back, { fit: 'tile', scale: 1 }), mkPattern('dots', { size: 60, color: '#1f4d5c', alpha: .12, color2: '#ffffff', alpha2: 0 })];
  const add = (k, type, o, t) => { ids[k] = K.add(type, o, t); return N(ids[k]); };
  add('plain', 'rect', { x: 20, y: 20, w: 90, h: 60, fills: [solid('#3355cc')] });
  add('skew', 'rect', { x: 150, y: 30, w: 130, h: 80, skewX: -20, rotation: 10, radius: [10, 10, 10, 10], fills: [mkPattern('stripe', { size: 14, angle: 30, color: '#1f4d5c', color2: '#ffd43b' })], strokes: [{ ...mkStroke('#cc0044', 6, { align: 'inside' }), paint: grad('#cc0044', '#4400cc') }] });
  add('tile', 'ellipse', { x: 320, y: 25, w: 120, h: 90, fills: [mkImagePaint(tile, { fit: 'tile', scale: 1, angle: 12 })] });
  add('rich', 'text', { x: 470, y: 20, w: 300 }, { content: 'あいうえお\nABC 書式', size: 38, autoW: false, align: 'left', before: 0, after: 0, runs: [{ n: 2, color: '#d6336c', k: 1.3 }, { n: 3, kern: 120 }, { n: 4, weight: 800, up: .1 }, { n: 3, italic: true, underline: true }] });
  add('just', 'text', { x: 470, y: 150, w: 300, h: 90 }, { content: '均等揃えの文章です。English words も入れて、二行から三行に折り返します。', size: 20, autoW: false, align: 'justify', before: .2 });
  const w = add('warp', 'text', { x: 60, y: 150 }, { content: 'ワープ', size: 64, weight: 800, warp: { type: 'arc', bend: .4, h: 0, v: 0, axis: 'h' } }); w.fills = [grad('#ff6b00', '#c2185b', 90)]; w.effects = [{ ...mkEffect('extrude'), depth: 14, angle: 60 }, mkEffect('shadow')];
  add('bevel', 'star', { x: 300, y: 150, w: 130, h: 130, fills: [solid('#4dabf7')], effects: [{ ...mkEffect('bevel'), size: 12 }, mkEffect('gradOverlay'), { ...mkEffect('patOverlay'), alpha: .3 }] });
  const im = add('photo', 'image', { asset: photo, x: 30, y: 300, w: 240, h: 160, ix: 0, iy: 0, iw: 240, ih: 160, rotation: -4 });
  makeLMask(im, true, (x, W, H) => { const g = x.createLinearGradient(0, 0, W, 0); g.addColorStop(.25, 'rgba(0,0,0,0)'); g.addColorStop(.7, 'rgba(0,0,0,1)'); x.fillStyle = g; x.fillRect(0, 0, W, H); });
  const r1 = K.add('rect', { x: 320, y: 320, w: 120, h: 70, fills: [mkPattern('check', { size: 16, color: '#2f9e44', color2: '#ffffff' })] }), t1 = K.add('text', { x: 330, y: 400 }, { content: '組の字', size: 34, runs: [{ n: 1, color: '#2f9e44' }, { n: 2 }] }); select([r1, t1]); groupSel(); ids.group = S.sel[0];
  add('plainText', 'text', { x: 480, y: 270 }, { content: 'そのまま', size: 40, weight: 700 }); K.sel().fills = [solid('#c92a2a')];
  const s1 = K.add('rect', { x: 500, y: 350, w: 90, h: 90, fills: [mkPattern('rays', { count: 12, inner: .1, color: '#e8590c', color2: '#fff4e6' })] }), s2 = K.add('text', { x: 515, y: 375 }, { content: '印A', size: 30, runs: [{ n: 1, k: 1.2 }, { n: 1, color: '#1f4d5c' }] }); select([s1, s2]); const q = makeSymbol(); await __wait(80); dlg.querySelector('.pri').click(); await q; ids.sym = S.sel[0]; const inst = N(ids.sym);
  K.add('symbol', { symbol: inst.symbol, x: 620, y: 340, w: inst.w * 1.4, h: inst.h * 1.4, rotation: 15 }); ids.sym2 = S.sel[0];
  { const n = N(K.add('path', { x: 40, y: 480, w: 240, h: 90, fills: [], strokes: [mkStroke('#1f4d5c', 8, { cap: 'round' })] })); n.sub = [{ closed: false, pts: [mkAnc(0, 90), Object.assign(mkAnc(120, 0), { ix: 60, iy: 0, ox: 180, oy: 0, t: 's' }), mkAnc(240, 90)] }]; n.vb = [240, 90]; n.d = subToD(n.sub); ids.path = n.id; }
  add('vert', 'text', { x: 300, y: 450 }, { content: '縦の字', size: 34, vertical: true, runs: [{ n: 1, color: '#d6336c' }, { n: 2, k: .8 }] });
  add('adjusted', 'image', { asset: photo, x: 480, y: 470, w: 150, h: 100, ix: 0, iy: 0, iw: 150, ih: 100, skewY: 8 }); K.sel().adj = { saturation: -60 };
  select([]); commit('サイズを変更'); relayoutTexts(); await imagesReady(); await __wait(150); fitAll(); return ids;
});
