// 第 4 回：PSD の読み書き
import fs from 'node:fs';
import { ready, save, wait, readB64, menu } from '../lib.mjs';
import { sink } from '../sink.mjs';
import { be, cat, make, val } from '../psdmake.mjs';

// いまの 1 枚目を PSD にし、読み直して、構造と見た目を比べられるようにする（window.__q が読み直した作品、__a と __b が前と後の絵）
const round = (p, name) => (async () => {
  await p.ev(async () => { await imagesReady(); relayoutTexts(); window.__src = K.json(); window.__a = await renderWarm(() => K.art(1, { transparent: !artboards()[0].fills.length })); });
  const f = await save(p, name + '.psd', async () => { const r = await buildPsd(artboards()[0]); window.__r = { reasons: r.reasons, layers: r.layers }; window.__psd = new Uint8Array(await r.blob.arrayBuffer()); return K.b64(r.blob); });
  const r = await p.ev(async () => {
    const D = readPsd(__psd), m = await psdMerged(D), q = await psdToDoc(D, 'x'), merged = K.diff(__a, await K.draw(m.toDataURL(), __a.width, __a.height), 8);
    loadDoc(q.doc, { fresh: true }); await K.ready(); relayoutTexts(); await __wait(200); window.__b = await renderWarm(() => K.art(1, { transparent: !artboards()[0].fills.length }));
    return { ...__r, merged, diff: K.diff(__a, __b, 60), notes: [...q.notes].map(([k, s]) => k + ':' + [...s].join('/')) };
  });
  fs.writeFileSync(f.replace(/\.psd$/, '-psd.png'), Buffer.from(await p.ev(() => K.image(__a.width * 2 + 10, __a.height, x => { x.drawImage(__a, 0, 0); x.drawImage(__b, __a.width + 10, 0); }).toDataURL().split(',')[1]), 'base64'));
  return r;
})();
const b64 = u => Buffer.from(u).toString('base64');
// ファイルを、画面に落とす
const dropFile = (p, sel, name, b, x = 0, y = 0) => p.ev((sel, name, b, x, y) => {
  const u = Uint8Array.from(atob(b), c => c.charCodeAt(0)), t = new DataTransfer(); t.items.add(new File([u], name)); const e = document.querySelector(sel);
  for (const k of ['dragenter', 'dragover', 'drop']) e.dispatchEvent(new DragEvent(k, { bubbles: true, cancelable: true, dataTransfer: t, clientX: x, clientY: y }));
}, sel, name, b, x, y);

export default {
  '文字・図形・グループ・マスク・効果が、読み直しても編集できる形で残る': async (R, open) => {
    const p = await ready(open, { w: 900, h: 700, d: { dpi: 150 } }); await p.ev(() => { delete S.doc.groupFade; }); // グループの不透明度を中に配るのは、以前の作品（新しい作品は fade.ui.mjs）
    await p.ev(async () => {
      const lin = (a, b, g = 0) => ({ type: 'linear', angle: g, visible: true, stops: [{ pos: 0, color: a, alpha: 1 }, { pos: 1, color: b, alpha: 1 }] });
      K.add('rect', { name: '角丸', x: 20, y: 20, w: 120, h: 80, radius: [20, 0, 30, 0], fills: [solid('#1f6fd1')], strokes: [mkStroke('#0b2a55', 6, { align: 'outside' })] });
      K.add('ellipse', { name: '楕円', x: 170, y: 20, w: 120, h: 80, fills: [solid('#e60012', .6)], opacity: .5, blend: 'multiply', visible: true });
      K.add('star', { name: '星', x: 320, y: 20, w: 100, h: 100, fills: [lin('#ffcc00', '#cc0066', 30)], effects: [mkEffect('shadow')] });
      K.add('polygon', { name: '多角形', x: 450, y: 20, w: 100, h: 100, fills: [{ type: 'radial', visible: true, stops: [{ pos: 0, color: '#ffffff', alpha: 1 }, { pos: 1, color: '#1f6fd1', alpha: 1 }] }], strokes: [mkStroke('#222222', 4, { dash: 'dash', align: 'inside' })] });
      K.add('text', { name: '見出し', x: 20, y: 140 }, { content: '見出し Title', size: 54, weight: 700 }); K.sel().fills = [lin('#d9480f', '#1864ab')]; K.sel().strokes = [mkStroke('#222222', 10, { align: 'outside' }), mkStroke('#ffffff', 4, { align: 'outside' })];
      K.add('text', { name: '段落', x: 20, y: 230, w: 300 }, { content: '折り返す段落の文字です。二行目に続きます。中央揃え。', size: 26, autoW: false, align: 'center', tracking: 50 });
      K.add('text', { name: '縦', x: 380, y: 140 }, { content: '縦書きの\n文字', size: 36, vertical: true }); K.add('text', { name: '回転', x: 500, y: 150, rotation: 15 }, { content: '回す', size: 60, italic: true });
      K.add('text', { name: '色ちがい', x: 640, y: 140 }, { content: '色ちがい大小', size: 36, runs: [{ n: 2, color: '#d6336c', k: 1.4 }, { n: 2, weight: 900 }, { n: 2, underline: true }] });
      K.add('text', { name: 'アーチ', x: 640, y: 220 }, { content: 'アーチ', size: 50, warp: { type: 'arch', bend: .4, h: 0, v: 0, axis: 'h' } });
      const a = K.add('ellipse', { name: '型', x: 20, y: 360, w: 140, h: 140 }), ph = K.asset(200, 150, x => { const g = x.createLinearGradient(0, 0, 200, 150); g.addColorStop(0, '#2a7f9e'); g.addColorStop(1, '#f2c14e'); x.fillStyle = g; x.fillRect(0, 0, 200, 150); }), b = K.add('image', { name: '写真', asset: ph, x: 10, y: 350, w: 200, h: 150, ix: 0, iy: 0, iw: 200, ih: 150 }); await imagesReady(); select([a, b]); makeMask(); K.sel().name = '切り抜き';
      const g1 = K.add('rect', { name: 'g1', x: 240, y: 360, w: 100, h: 100, fills: [solid('#ffd43b')], blend: 'multiply' }), g2 = K.add('rect', { name: 'g2', x: 290, y: 400, w: 100, h: 100, fills: [solid('#4dabf7')], effects: [mkEffect('innerShadow'), { ...mkEffect('glow'), color: '#ff00aa' }] }); select([g1, g2]); groupSel(); K.sel().opacity = .8; K.sel().name = 'グループ日本語';
      K.add('rect', { name: '効果', x: 430, y: 360, w: 120, h: 120, fills: [solid('#40c057')], effects: [mkEffect('gradOverlay'), mkEffect('shadow'), { ...mkEffect('shadow'), x: -6, y: -6, color: '#0000ff' }] });
      K.add('image', { name: 'マスクつき', asset: ph, x: 580, y: 360, w: 200, h: 150, ix: 0, iy: 0, iw: 200, ih: 150, rotation: 10 }); makeLMask(K.sel(), true, (x, W, H) => { const g = x.createLinearGradient(0, 0, W, 0); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,1)'); x.fillStyle = g; x.fillRect(0, 0, W, H); });
      K.add('rect', { name: '隠す', x: 700, y: 560, w: 60, h: 60, fills: [solid('#111111')], visible: false }); K.add('rect', { name: '鍵', x: 800, y: 560, w: 60, h: 60, fills: [solid('#777777')], locked: true });
      K.add('rect', { name: 'ラベル', x: 20, y: 560, w: 100, h: 80, label: '図形', diagram: true, fills: [solid('#ffe8cc')] }); K.add('text', { name: 'ルビ', x: 160, y: 560 }, { content: '漢字', size: 50, ruby: [{ a: 0, n: 2, s: 'かんじ' }] });
      S.doc.guides.push({ axis: 'x', pos: 300 }, { axis: 'y', pos: 120 }); select([]); commit('x'); await __wait(200);
    });
    const r = await round(p, 'mix'); R.is('ファイルに入れた統合画像が、画面と同じ', r.merged.n < .05, r.merged); R.is('読み直した見た目が、もとと同じ', r.diff.n < .2, r.diff); R.eq('知らせる理由（画像にした数）', r.reasons, { other: 1, text: 1 });
    const q = await p.ev(() => {
      const src = {}; walk(__src.children, n => { src[n.name] = n; }); const L = artboards()[0].children, by = {}; walk(L, n => { by[n.name] = n; }); const t = k => by[k] && by[k].type;
      return {
        w: src['色ちがい'].text.weight, order: L.map(n => n.name), src: __src.children[0].children.map(n => n.name), types: Object.keys(by).map(k => k + ':' + t(k)).join(' '),
        op: [by['楕円'].opacity, by['楕円'].blend, by['楕円'].fills[0].alpha], radius: by['角丸'].radius, stroke: [by['角丸'].strokes[0].width, by['角丸'].strokes[0].align, by['角丸'].strokes[0].color], xy: ['角丸', '楕円', '写真', '効果'].map(k => [by[k].x, by[k].y, by[k].w, by[k].h]),
        grad: by['星'].fills[0].stops.map(s => s.color), angle: by['星'].fills[0].angle, dash: by['多角形'].strokes[0].dash, text: [by['段落'].text.content, by['段落'].text.align, by['段落'].text.size, by['段落'].text.tracking, by['段落'].text.autoW], vert: [by['縦'].text.vertical, by['縦'].text.content], rot: by['回転'].rotation, ital: by['回転'].text.italic,
        runs: (t => { let p = 0; return t.runs.map(r => ({ s: [...t.content].slice(p, p += r.n).join(''), size: Math.round(t.size * (r.k || 1) * 10) / 10, color: r.color || by['色ちがい'].fills[0].color, weight: r.weight ?? t.weight, u: !!(r.underline ?? t.underline) })); })(by['色ちがい'].text), warp: by['アーチ'].text.warp, st: by['見出し'].strokes.map(s => [s.color, s.width]), tg: by['見出し'].effects.map(e => [e.type, e.paint.stops.map(s => s.color)]), mask: [by['切り抜き'].mask, by['切り抜き'].children.map(c => c.type)], grp: [by['g1'].opacity * by['グループ日本語'].opacity, by['g2'].opacity * by['グループ日本語'].opacity, by['グループ日本語'].children.length, by['g1'].blend, by['g2'].effects.map(e => e.type).sort()], fx: by['効果'].effects.map(e => e.type), lm: !!by['マスクつき'].lmask, hid: by['隠す'].visible, lock: by['鍵'].locked, guides: S.doc.guides, dpi: S.doc.dpi,
      };
    });
    R.eq('名前と重なりの順', q.order, q.src); R.is('種類', ['角丸:rect', '楕円:ellipse', '星:path', '多角形:path', '見出し:text', '段落:text', '縦:text', '回転:text', 'アーチ:text', '写真:image', '切り抜き:group', 'g1:rect', 'ラベル:image', 'ルビ:image'].every(s => q.types.includes(s)), q.types);
    R.near('不透明度', q.op[0], .5, .01); R.eq('描画モード', q.op[1], 'multiply'); R.near('塗りの不透明度', q.op[2], .6, .01); R.near('角丸', q.radius, [20, 0, 30, 0], .1); R.eq('線', q.stroke, [6, 'outside', '#0b2a55']); R.near('位置と大きさ', q.xy.flat(), [20, 20, 120, 80, 170, 20, 120, 80, 10, 350, 200, 150, 430, 360, 120, 120], .1);
    R.eq('グラデーションの色', q.grad, ['#ffcc00', '#cc0066']); R.near('グラデーションの角度', q.angle, 30, .1); R.eq('破線', q.dash, 'dash'); R.eq('段落の文字', q.text, ['折り返す段落の文字です。二行目に続きます。中央揃え。', 'center', 26, 50, false]); R.eq('縦書き', q.vert, [true, '縦書きの\n文字']); R.near('文字の回転', q.rot, 15, .1); R.is('斜体', q.ital);
    R.eq('1 文字ごとの色・大きさ・太さ・下線', q.runs, [{ s: '色ち', size: 50.4, color: '#d6336c', weight: q.w, u: false }, { s: 'がい', size: 36, color: '#16181d', weight: 900, u: false }, { s: '大小', size: 36, color: '#16181d', weight: q.w, u: true }]); R.is('アーチ', q.warp?.type === 'arch' && Math.abs(q.warp.bend - .4) < .01, q.warp); R.eq('文字の境界線の順', q.st, [['#222222', 10], ['#ffffff', 4]]); R.eq('文字のグラデーションは、重ねる効果になる', q.tg, [['gradOverlay', ['#d9480f', '#1864ab']]]);
    R.eq('マスクグループ', q.mask, [true, ['ellipse', 'image']]); R.near('重なるグループの不透明度は、中に配る', q.grp.slice(0, 2), [.8, .8], .01); R.eq('グループの中の描画モードと効果', q.grp.slice(2), [2, 'multiply', ['glow', 'innerShadow']]); R.eq('効果', q.fx.slice().sort(), ['gradOverlay', 'shadow', 'shadow']); R.is('レイヤーマスク', q.lm); R.is('隠したレイヤーと、ロック', q.hid === false && q.lock === true, [q.hid, q.lock]); R.eq('ガイド', q.guides, [{ axis: 'x', pos: 300 }, { axis: 'y', pos: 120 }]); R.eq('解像度', q.dpi, 150);
    R.eq('エラーが出ない', p.errors, []);
  },
  'これまでの機能を全部入れた作品': async (R, open) => {
    const p = await ready(open); await sink(p); const r = await round(p, 'sink'); R.is('統合画像が、画面と同じ', r.merged.n < .05, r.merged); R.is('読み直した見た目が近い', r.diff.n < 2, r.diff); R.is('画像にした所を数える', Object.values(r.reasons).reduce((a, b) => a + b, 0) > 3, r.reasons); R.eq('エラーが出ない', p.errors, []);
  },
  '調整レイヤー・透明・複数のアートボード': async (R, open) => {
    const p = await ready(open, { w: 300, h: 200 });
    await p.ev(() => { const a = K.add('rect', { name: 'a', x: 20, y: 20, w: 50, h: 50, fills: [solid('#ff0000')] }), b = K.add('rect', { name: 'b', x: 100, y: 20, w: 50, h: 50, fills: [solid('#0000ff')] }); select([a, b]); groupSel(); K.sel().opacity = .5; select([]); commit('x'); });
    { const r = await round(p, 'apart'); R.eq('重ならないグループの不透明度は、そのまま', await p.ev(() => { const g = artboards()[0].children[0]; return [Math.round(g.opacity * 100) / 100, g.children.map(c => c.opacity), !!g.lmask]; }), [.5, [1, 1], false]); R.is('見た目も同じ', r.diff.n < .1, r.diff); await p.ev(() => K.fresh(300, 200)); }
    await p.ev(() => { artboards()[0].fills = [solid('#88aaff')]; K.add('rect', { name: '下', x: 20, y: 20, w: 100, h: 100, fills: [solid('#ff0000')] }); K.add('adjust', { adj: { invert: true } }); K.add('text', { name: '上', x: 30, y: 130 }, { content: 'ABC', size: 40 }); commit('x'); });
    const r = await round(p, 'adj'); R.is('調整より下を 1 枚にまとめ、上は編集できる', r.reasons.adjust === 1 && r.diff.n < .3, r); R.eq('残ったもの', await p.ev(() => artboards()[0].children.map(n => n.type)), ['image', 'text']); R.near('まとめた絵の色', await p.ev(() => K.px(__b, 60, 60).slice(0, 3)), [0, 255, 255], 2);
    await p.ev(async () => { await K.fresh(200, 100); artboards()[0].fills = []; K.add('ellipse', { x: 20, y: 20, w: 60, h: 60, fills: [solid('#00aa55', .5)] }); commit('x'); });
    const t = await round(p, 'clear'); R.is('背景がないと、透明のまま', t.merged.n < .5 && t.diff.n < .5 && await p.ev(() => { const c = renderArtboardCanvas(artboards()[0], 1, true, null); return K.px(c, 150, 50)[3] === 0 && Math.abs(K.px(c, 50, 50)[3] - 128) <= 2 && !artboards()[0].fills.length; }), t);
    const z = await p.ev(async () => { await K.fresh(200, 100); K.add('rect', { x: 10, y: 10, w: 50, h: 50 }); const b = mkNode('artboard', { name: '2 枚目', x: 260, y: 0, w: 120, h: 90, fills: [solid('#ffffff')] }); b.children = [mkNode('rect', { name: 'なか', x: 270, y: 10, w: 30, h: 40, fills: [solid('#123456')] })]; S.doc.children.push(b); reindex(); commit('x'); __made.length = 0; await doExport({ fmt: 'psd', scope: 'all', ab: artboards()[0].id }); const f = __made[0], e = await unzip(await f.arrayBuffer()), n = Object.keys(e).filter(k => /\.psd$/.test(k)), d = readPsd(e[n[1]]), q = await psdToDoc(d, 'x'); return { name: f.name, n: n.length, wh: [d.w, d.h], xy: q.doc.children[0].children.map(c => [c.name, c.x, c.y, c.w, c.h]) }; });
    R.is('すべてのアートボードは、1 枚ずつの PSD を ZIP にする', z.n === 2 && /\.zip$/.test(z.name), z); R.eq('2 枚目の大きさ', z.wh, [120, 90]); R.eq('位置は、アートボードの左上から', z.xy, [['なか', 10, 10, 30, 40]]);
    R.eq('エラーが出ない', p.errors, []);
  },
  '書き出しの画面から PSD を選ぶ': async (R, open) => {
    const p = await ready(open, { w: 600, h: 400 }); await p.ev(() => { K.add('text', { x: 20, y: 20 }, { content: '文字', size: 60 }); K.add('text', { x: 20, y: 150 }, { content: '漢字', size: 50, ruby: [{ a: 0, n: 2, s: 'かんじ' }] }); select([]); commit('x'); });
    await p.key('Ctrl+Shift+E'); await p.until(() => dlg.open); await p.ev(() => $$('#dlg .chip').find(b => b.textContent === 'PSD').click()); await p.until(() => /レイヤー/.test($('#dlg .hint').textContent)); await p.shot('psd-dialog');
    const s = await p.ev(() => ({ t: $('#dlg').textContent, sel: $$('#dlg select').length })); R.is('画像になる所と、編集できることを知らせる', /画像のレイヤーにする箇所.*ルビ/.test(s.t) && /Photoshop で編集できる/.test(s.t), s.t); R.is('倍率と品質は出ない', !/倍率|品質|透明/.test(s.t), s.t);
    await p.ev(() => { __made.length = 0; $('#dlg .pri').click(); }); await p.until(() => __made.length > 0); const f = await p.ev(async () => { const f = __made[0], b = new Uint8Array(await f.arrayBuffer()); return [f.name, String.fromCharCode(...b.slice(0, 4)), readPsd(b).layers.map(l => l.name)]; }); R.is('PSD のファイルができる', /\.psd$/.test(f[0]) && f[1] === '8BPS', f); R.eq('レイヤーの名前', f[2], ['背景', '文字', '漢字']); await wait(80); R.is('書き出したあとにも知らせる', /ルビ/.test(await p.ev(() => K.toast())), await p.ev(() => K.toast()));
    await p.size(390, 760); await p.key('Ctrl+Shift+E'); await p.until(() => dlg.open); await wait(300); await p.shot('psd-dialog-narrow'); R.is('狭い画面でも、横にはみ出さない', await p.ev(() => { const d = $('#dlg'); return d.scrollWidth <= d.clientWidth + 1 && d.getBoundingClientRect().right <= innerWidth + 1; })); R.eq('エラーが出ない', p.errors, []);
  },
  'PSD を開く・配置する・落とす': async (R, open) => {
    const p = await ready(open, { doc: false }), desc = cat(be(0, 4)), cm = make({ mode: 4, val: (c, x) => (c === 0 ? 0 : 255) / 255, names: ['Layer 1'], w: 60, h: 40 }), blend = make({ val, names: ['base', 'odd'], w: 60, h: 40 });
    // 2 枚目の描画モードを、atelia にない「リニアライト」にする
    { let at = -1; for (let i = 0, n = 0; i < blend.length - 8; i++) if (String.fromCharCode(...blend.slice(i, i + 8)) === '8BIMnorm' && ++n === 2) at = i + 4; blend.set([...'lLit'].map(c => c.charCodeAt(0)), at); }
    await dropFile(p, '#home', '名刺.psd', b64(blend)); await p.until(() => S.doc && dlg.open); const n = await p.ev(() => ({ t: $('#dlg').textContent, name: S.doc.name, wh: [artboards()[0].w, artboards()[0].h], L: artboards()[0].children.map(c => c.name) })); R.is('ホームに落とすと開き、変わる所を知らせる', /atelia にない描画モード/.test(n.t) && /odd/.test(n.t), n.t); R.eq('作品の名前と大きさ', [n.name, ...n.wh], ['名刺', 60, 40]); R.eq('レイヤー', n.L, ['base', 'odd']); await p.shot('psd-notes'); await p.key('Escape'); await p.until(() => !dlg.open);
    await p.ev(() => K.fresh(800, 600)); const before = await p.ev(() => S.doc.children[0].children.length), [x, y] = await p.ev(() => K.at(400, 300)); await dropFile(p, '#stage', 'cmyk.psd', b64(cm), x, y); await p.until(() => dlg.open); R.is('CMYK を、画面の色に直したことを知らせる', /CMYK の色/.test(await p.ev(() => $('#dlg').textContent))); await p.key('Escape'); await wait(100);
    const g = await p.ev(() => { const n = K.sel(); return { type: n.type, name: n.name, c: [n.x + n.w / 2, n.y + n.h / 2], n: artboards()[0].children.length, px: K.px(K.art(1), 400, 300).slice(0, 3) }; }); R.is('作品に落とすと、1 つのグループになる', g.n === before + 1 && g.name === 'cmyk', g); R.near('落とした所が中心', g.c, [400, 300], 1.5); R.is('シアンのインクの色', g.px[0] < 40 && g.px[1] > 120 && g.px[2] > 190, g.px);
    await p.key('Ctrl+Z'); R.eq('取り消せる', await p.ev(() => artboards()[0].children.length), before); await p.key('Ctrl+Shift+Z'); R.is('やり直すと、絵も戻る', await p.ev(async () => { await imagesReady(); return artboards()[0].children.length === 1 && K.px(K.art(1), 400, 300)[0] < 40; }));
    const kept = await p.ev(async () => { const b = await (await buildAtelia()).arrayBuffer(), d = await readAtelia(new File([b], 'a.atelia')); let ok = true; walk(d.children, n => { if (n.asset && !d.assets[n.asset]) ok = false; }); return ok; }).catch(e => String(e)); R.is('.atelia に入れても、絵が残る', kept === true, kept);
    // 開けないもの
    const bad = async (name, u) => { await p.ev(() => $$('#toasts .toast').forEach(t => t.remove())); await dropFile(p, '#stage', name, b64(u), x, y); await p.until(() => $$('#toasts .err, #toasts .toast').some(t => !/読み込んでいます/.test(t.textContent))); return p.ev(() => K.toast()); }, multi = blend.slice(); multi[25] = 7;
    R.is('マルチチャンネルは、理由を出して断る', /マルチチャンネル.*RGB か CMYK/.test(await bad('m.psd', multi))); R.is('PSD でないもの', /PSD ファイルではありません/.test(await bad('x.psd', Buffer.from('hello world, this is not a psd file')))); R.is('途中で切れたもの', /途中で切れているか、壊れて/.test(await bad('c.psd', blend.slice(0, 120)))); R.eq('断ったあとも、作品はそのまま', await p.ev(() => artboards()[0].children.length), 1);
    const huge = blend.slice(); huge.set(be(299999, 4), 14); huge.set(be(299999, 4), 18); await p.ev(() => $$('#toasts .toast').forEach(t => t.remove())); await dropFile(p, '#stage', 'huge.psd', b64(huge), x, y); await p.until(() => dlg.open || $$('#toasts .toast').some(t => !/読み込んでいます/.test(t.textContent))); R.is('とても大きな寸法でも、止まらない', true); await p.key('Escape');
    // 開けなかった理由は、コンソールにも残す（これまでの画像と同じ）。それ以外のエラーはないこと
    R.eq('ほかのエラーは出ない', p.errors.filter(e => !/^Error: (マルチチャンネル|PSD ファイルではありません|ファイルが途中で切れているか|画像が大きすぎます|レイヤーの画像が大きすぎ)/.test(e)), []); p.errors.length = 0;
  },
  '英語の画面': async (R, open) => {
    const p = await ready(open, { lang: 'en', w: 600, h: 400 }); await p.ev(() => { K.add('text', { x: 20, y: 150 }, { content: '漢字', size: 50, ruby: [{ a: 0, n: 2, s: 'かんじ' }] }); select([]); commit('x'); }); await p.key('Ctrl+Shift+E'); await p.until(() => dlg.open); await p.ev(() => $$('#dlg .chip').find(b => b.textContent === 'PSD').click()); await p.until(() => /layers/.test($('#dlg .hint').textContent)); R.is('日本語が残らない', !/[ぁ-ん]/.test(await p.ev(() => $('#dlg').textContent)), await p.ev(() => $('#dlg').textContent));
  },
};
