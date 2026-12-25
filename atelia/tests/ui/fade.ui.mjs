// グループの不透明度：新しい作品では、まとめて薄くする（doc.groupFade）。印のない以前の作品は、画面も書き出しも前のまま
import fs from 'node:fs';
import { ready, kit, at, menu, save, pdfPng, readB64, wait } from '../lib.mjs';

// 重なり・入れ子・線と塗り・文字・はみ出す線・影・マスク・シンボルの入ったグループを並べる。back は、描画モードのあるものも入れる
const put = (p, back = true) => p.ev(async back => {
  const F = (c, a = 1) => [solid(c, a)], R = o => mkNode('rect', o), G = (children, o) => mkNode('group', { children, ...o }), T = (o, t) => { const n = mkNode('text', o); Object.assign(n.text, t); applyLayout(n); return n; }, L = artboards()[0].children;
  artboards()[0].fills = [{ type: 'linear', angle: 20, visible: true, stops: [{ pos: 0, color: '#ffe8a0', alpha: 1 }, { pos: 1, color: '#9fd0ff', alpha: 1 }] }];
  L.push(R({ x: 30, y: 250, w: 740, h: 60, fills: F('#2f9e44') }));
  L.push(G([R({ x: 40, y: 30, w: 110, h: 90, fills: F('#e03131') }), mkNode('ellipse', { x: 90, y: 70, w: 110, h: 90, fills: F('#1971c2'), strokes: [mkStroke('#111111', 10)] })], { name: '重なり', opacity: .5 }));
  L.push(G([R({ x: 230, y: 30, w: 100, h: 120, fills: F('#5f3dc4') }), G([R({ x: 260, y: 60, w: 100, h: 60, fills: F('#ffd43b') }), T({ x: 250, y: 70 }, { content: '入れ子', size: 40, weight: 800 })], { opacity: .6 })], { name: '入れ子', opacity: .7 }));
  { const s = mkNode('star', { x: 420, y: 50, w: 110, h: 100, fills: F('#f76707'), strokes: [mkStroke('#212529', 14)] }); s.inner = .3; s.points = 4; L.push(G([s, R({ x: 470, y: 90, w: 70, h: 30, rotation: 45, fills: F('#fff'), strokes: [mkStroke('#c2255c', 16)] })], { name: 'とがった線', opacity: .45 })); }
  L.push(G([R({ x: 600, y: 40, w: 90, h: 80, fills: F('#0ca678'), effects: [{ ...mkEffect('shadow'), x: 14, y: 14, blur: 10, alpha: .8 }] }), G([mkNode('ellipse', { x: 640, y: 60, w: 110, h: 100, fills: F('#000') }), R({ x: 640, y: 60, w: 130, h: 60, fills: F('#e64980') })], { mask: true })], { name: '影とマスク', opacity: .5 }));
  S.doc.symbols.s1 = { id: 's1', name: 's1', x: 0, y: 0, w: 100, h: 80, children: [G([R({ x: 0, y: 0, w: 70, h: 60, fills: F('#364fc7') }), R({ x: 30, y: 20, w: 70, h: 60, fills: F('#fcc419') })], { opacity: .5 })] };
  L.push(mkNode('symbol', { symbol: 's1', x: 40, y: 480, w: 150, h: 100, rotation: 12 }));
  if (back) {
    L.push(G([R({ x: 40, y: 230, w: 90, h: 100, fills: F('#ff8787'), blend: 'multiply' }), R({ x: 160, y: 230, w: 60, h: 100, fills: F('#74c0fc'), strokes: [mkStroke('#000', 8)] })], { name: '離れた乗算', opacity: .5 }));
    L.push(G([R({ x: 280, y: 230, w: 110, h: 60, fills: F('#ffffff') }), R({ x: 330, y: 260, w: 120, h: 80, fills: F('#ff6b6b'), blend: 'multiply' }), G([R({ x: 420, y: 240, w: 60, h: 90, fills: F('#4dabf7'), blend: 'screen' })], { opacity: .8 })], { name: '重なる乗算', opacity: .6 }));
  }
  reindex(); syncSymbols(); relayoutTexts(); select([]); commit('x'); await imagesReady(); fitAll();
}, back);
const pic = async (p, name) => { fs.writeFileSync(p.outFile = (await p.shot(name)), Buffer.from(await p.ev(() => __pair.toDataURL().split(',')[1]), 'base64')); };
const pair = (p, name, src) => p.ev(async u => { const a = K.art(), b = u ? await K.draw(u, 800, 600) : __b; window.__pair = K.image(1620, 600, x => { x.drawImage(a, 0, 0); x.drawImage(b, 820, 0); }); return K.diff(a, b, 30); }, src).then(async d => { await pic(p, name); return d; });
// 計算で求めた色。B 下の色、g グループを濃さ 1 で重ねた色
const mix = (B, g, a) => B.map((v, i) => v + (g[i] - v) * a);
const old = p => p.ev(() => { delete S.doc.groupFade; invalidateRender(); });

const everything = async (doc, open = true) => {
  if (open) await K.load(doc); const ab = artboards()[0], sum = async u => [...new Uint8Array(await crypto.subtle.digest('SHA-1', u))].map(v => v.toString(16).padStart(2, '0')).join(''), hash = c => sum(c.getContext('2d').getImageData(0, 0, c.width, c.height).data), r = {};
  for (let i = 0; i < 2; i++) await renderWarm(() => K.art()); await __wait(150);
  fitAll(); S.sel = []; FXCACHE.clear(); invalidateRender(); render(false); r.画面 = await sum(ctx.getImageData(0, 0, cv.width, cv.height).data);
  for (const s of [1, 2]) r[`PNG ${s} 倍`] = await hash(await renderWarm(() => renderArtboardCanvas(ab, s, s === 2, null)));
  r.SVG = await renderWarm(() => exportSVG({ scope: 'ab' }, ab)); { const P = moxionPlan(ab, false); r.Moxion = JSON.stringify(P.layers.map(({ canvas, ...l }) => l)); for (const [i, l] of P.layers.entries()) if (l.canvas) r['Moxion の絵 ' + i] = await hash(l.canvas); }
  r.PSD = await sum(await (await buildPsd(ab)).blob.arrayBuffer()); r.PDF = await sum(new TextEncoder().encode(await renderWarm(() => pdfSVG(ab, 2, new Map(), () => { }, true).svg)));
  { const q = boardPlan(ab, 800, 600, { bg: '#ffffff' }); r.動き = await hash(K.image(800, 600, x => q.draw(x, 120))); } return r;
};

export default {
  '新しい作品では、グループをまとめて薄くする': async (R, open) => {
    const p = await ready(open); await p.ev(async () => {
      const F = c => [solid(c)], R = o => mkNode('rect', o), L = artboards()[0].children; L.push(R({ x: 400, y: 0, w: 400, h: 600, fills: F('#80a040') }));
      L.push(mkNode('group', { opacity: .5, children: [R({ x: 100, y: 100, w: 200, h: 200, fills: F('#c00000') }), R({ x: 200, y: 200, w: 200, h: 200, fills: F('#0000c0'), strokes: [mkStroke('#00ff00', 20)] })] }));
      L.push(mkNode('group', { opacity: .5, children: [R({ x: 450, y: 100, w: 200, h: 100, fills: F('#ff8080'), blend: 'multiply' }), R({ x: 550, y: 150, w: 200, h: 100, fills: F('#8080ff'), blend: 'multiply' })] }));
      L.push(mkNode('group', { opacity: .25, children: [R({ x: 450, y: 400, w: 100, h: 100, fills: F('#ffffff') }), mkNode('adjust', { adj: { invert: true } })] })); reindex(); commit('x'); fitAll();
    });
    const c = await p.ev(() => { const c = K.art(); window.__c = c; return Object.fromEntries(Object.entries({ 重なり: [250, 250], 一方だけ: [120, 120], 線: [392, 392], 乗算の重なり: [600, 170], 乗算: [470, 120], 反転と白: [500, 450], 反転: [700, 550], 反転と赤: [120, 120] }).map(([k, v]) => [k, K.px(c, ...v).slice(0, 3)])); });
    const W = [255, 255, 255], A = [128, 160, 64], mul = (a, b) => a.map((v, i) => v * b[i] / 255), inv = v => mix(v, v.map(x => 255 - x), .25), up = inv;
    R.near('重なる所は、上のものだけが薄くなる', c.重なり, inv(mix(W, [0, 0, 192], .5)), 2); R.near('線と塗りの間も透けない', c.線, inv(mix(W, [0, 255, 0], .5)), 2);
    R.near('描画モードは、下のものに効いたうえで薄くなる', c.乗算, inv(mix(A, mul(A, [255, 128, 128]), .5)), 2); R.near('描画モードの重なり', c.乗算の重なり, inv(mix(A, mul(mul(A, [255, 128, 128]), [128, 128, 255]), .5)), 2);
    R.near('調整レイヤーの入ったグループ', c.反転, up(A), 2); R.near('調整レイヤーの下に、同じグループのものがある', c.反転と白, mix(A, [0, 0, 0], .25), 2);
    R.near('画面も同じ', await p.ev(() => { render(false); const r = d2s(250, 250); return [...ctx.getImageData(Math.round(r.x), Math.round(r.y), 1, 1).data].slice(0, 3); }), c.重なり, 2);
    await p.shot('fade-basic');
  },
  '新しい作品では、どの形式も画面と同じ見え方になる': async (R, open) => {
    const p = await ready(open); await put(p); await p.shot('fade-screen');
    const s = await p.ev(async () => { const s = await K.svg(); window.__b = await K.svgCanvas(s); return { im: (s.match(/<image/g) || []).length, warn: SVG_WARN.fade }; }); let d = await pair(p, 'fade-svg'); R.is('SVG', d.n < .6, d); R.eq('下の色が要る所だけ、画像にする', s, { im: 1, warn: true });
    for (const [name, st] of [['ベクター', {}], ['画像方式', { pdf: 'image' }]]) { const f = await save(p, `fade-${name}.pdf`, `(async()=>K.b64((await buildVectorPDF({ab:artboards()[0].id,scope:'ab',scale:2,q:95,...${JSON.stringify(st)}})).blob))()`), png = pdfPng(f, 800 / await p.ev(() => artboards()[0].w * pxTo(1, 'pt', S.doc.dpi))); if (png) { d = await pair(p, 'fade-pdf-' + name, 'data:image/png;base64,' + readB64(png)); R.is('PDF ' + name, d.n < 1.2, d); } }
    R.is('PDF では、画像にしないで書く', await p.ev(() => { const why = []; pdfSVG(artboards()[0], 2, new Map(), k => why.push(k), true); return !why.includes('fade') && !why.includes('adjust'); }));
    await p.ev(async () => { const q = boardPlan(artboards()[0], 800, 600, { bg: '#ffffff' }); window.__b = K.image(800, 600, x => q.draw(x, 500)); }); d = await pair(p, 'fade-gif'); R.is('GIF と再生', d.max <= 2, d);
    // PSD：グループの不透明度のまま書き、読み直しても同じ
    const f = await save(p, 'fade.psd', async () => { const r = await buildPsd(artboards()[0]); window.__psd = new Uint8Array(await r.blob.arrayBuffer()); return K.b64(r.blob); });
    const q = await p.ev(async () => { const a = K.art(), names = ['重なり', '入れ子', '離れた乗算', '重なる乗算'], D = readPsd(__psd), g = names.map(n => { const l = D.layers.find(l => l.name === n && l.blocks.has('lsct')); return [l.op, String.fromCharCode(...l.blocks.get('lsct').subarray(8, 12))]; }), r = await psdToDoc(D, 'x'), keep = S.doc; loadDoc(r.doc, { fresh: true }); await K.ready(); relayoutTexts(); await __wait(200); window.__b = await renderWarm(() => K.art()); const L = artboards()[0].children; return { g, d: K.diff(a, __b, 40), op: names.map(n => { const k = L.find(c => c.name === n); return [Math.round(k.opacity * 100), k.children.map(c => c.opacity).filter(v => v === 1).length === k.children.length || n, !!k.lmask]; }), pass: [...r.notes.keys()].includes('pass') }; });
    R.eq('PSD のグループの不透明度と「通過」', q.g, [[128, 'pass'], [179, 'pass'], [128, 'pass'], [153, 'pass']]); R.is('PSD を読み直しても同じ', q.d.n < .6, q.d); R.eq('グループの不透明度のまま読む', q.op.map(x => [x[0], x[2]]), [[50, false], [70, false], [50, false], [60, false]]); R.is('配ったという知らせは出ない', !q.pass);
  },
  'SVG を読み戻しても同じ': async (R, open) => {
    const p = await ready(open); await put(p, false); const r = await p.ev(async () => { const a = K.art(), s = await K.svg(); await newDocFromSvg(s, 'x'); await K.ready(); relayoutTexts(); const g = []; walk(S.doc.children, n => n.type === 'group' && n.opacity < 1 && g.push(+n.opacity.toFixed(2))); return { d: K.diff(a, K.art(), 60), g, img: /<image/.test(s), mark: S.doc.groupFade }; });
    R.is('見た目', r.d.n < 2.5, r.d); R.is('下の色が要らなければ、画像にしない', !r.img); R.is('グループの不透明度が残る', [.5, .7, .6, .45].every(v => r.g.includes(v)), r.g); R.eq('新しい作品の印', r.mark, true);
  },
  'Moxion に送っても同じ見え方になる': async (R, open) => {
    const m = await open('/moxion/'); await m.ev(() => { $('#nGo').click(); }); await m.until(() => !!S.p && S.p.comps.length === 1); const p = await ready(open); await put(p); await p.ev(() => { window.open = () => ({ closed: false, focus() { } }); const g = mkNode('group', { name: '離れたもの', opacity: .5, children: [mkNode('rect', { x: 560, y: 400, w: 60, h: 60, fills: [solid('#e03131')] }), mkNode('rect', { x: 660, y: 400, w: 60, h: 60, fills: [solid('#1971c2')] })] }); artboards()[0].children.push(g); reindex(); commit('x'); });
    await p.front(); await menu(p, 'ファイル', 'Moxion に送る…'); await p.until(() => !!document.querySelector('dialog.alk .alk-act .pri')); await p.ev(() => document.querySelector('dialog.alk .alk-act .pri').click()); await p.until(() => /入りました|渡せませんでした/.test(document.querySelector('dialog.alk')?.textContent || '')); await p.ev(() => document.querySelector('dialog.alk').close()); await m.until(() => comp().layers.length > 6);
    const u = await m.ev(async () => { let u = ''; const c = comp(); await frames(c, { w: c.w, h: c.h, a: 0, b: 1, n: 1, fps: c.fps, trans: false }, { stop: false, tick() { } }, async cv => { const b = await cv.convertToBlob({ type: 'image/png' }); u = await new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); }); }); return u; });
    const d = await pair(p, 'fade-moxion', u); R.is('同じ見え方', d.n < 1.5, d); const L = await m.ev(() => comp().layers.map(l => [l.name, l.type])); R.eq('重なりのないグループは、中のものを別々に直せる', [L.find(l => l[0] === '離れたもの')?.[1], L.find(l => l[0] === '重なり')?.[1]], ['null', 'image']);
  },
  '印のない以前の作品は、画面も書き出しも前の版と 1 画素も違わない': async (R, open) => {
    const a = await open('/__base4/atelia/'); await kit(a); await a.ev(() => K.fresh(800, 600)); await put(a); await a.ev(() => { const g = artboards()[0].children.find(n => n.name === '重なり'); g.anim = { in: { id: 'fade', at: 0, len: 400 } }; artboards()[0].children.push(mkNode('group', { opacity: .4, children: [mkNode('rect', { x: 700, y: 500, w: 60, h: 60, fills: [solid('#fff')] }), mkNode('adjust', { adj: { saturation: 40 } })] })); reindex(); commit('x'); });
    const doc = await a.ev(() => K.json()); R.eq('以前の作品に、印はない', doc.groupFade, undefined); const b = await open('/atelia/'); await kit(b); await a.front(); const x = await a.ev(everything, doc); await b.front(); const y = await b.ev(everything, doc); R.eq('開いても、印は付かない', await b.ev(() => 'groupFade' in S.doc), false);
    R.eq('比べたもの', Object.keys(y), Object.keys(x)); for (const k of Object.keys(x)) R.is(`${k} が同じ`, x[k] === y[k], [String(x[k]).slice(0, 200), String(y[k]).slice(0, 200)]);
    await b.shot('fade-old');
  },
  '印は、保存・ファイル・版・複製・テンプレートで失われない': async (R, open) => {
    const p = await ready(open); for (const mark of [true, false]) {
      const r = await p.ev(async mark => {
        await K.fresh(400, 300, { name: 'もと' + mark }); if (!mark) delete S.doc.groupFade; K.add('rect', { x: 10, y: 10, w: 50, h: 50 }); await flushSave(); const id = S.doc.id, out = {}, has = d => d.groupFade === true;
        out.自動保存 = has((await dbGet(id)).doc); const f = new File([await (await buildAtelia()).arrayBuffer()], 'a.atelia'); out.ファイル = has(await readAtelia(f)); const v = snapOf(serializeDoc()); out.版 = has(JSON.parse(v.data));
        K.add('rect', { x: 100, y: 10, w: 50, h: 50 }); undo(); out.取り消し = has(S.doc); redo(); out.やり直し = has(S.doc); restore(0); out.履歴 = has(S.doc);
        await flushSave(); await dupFromDb(await dbMeta(id)); const all = await dbAllMeta(), c = all.find(m => m.name.startsWith('もと' + mark) && m.id !== id); out.複製 = has((await dbGet(c.id)).doc);
        const t = clone(serializeDoc()); t.id = uid(); t.template = true; await dbPut({ id: t.id, name: 'T', template: true, modified: Date.now() }, { id: t.id, doc: t }); await createFromMyTemplate({ id: t.id, name: 'T' }); await K.ready(); out.マイテンプレート = has(S.doc); await openFromDb(id); await K.ready(); out.開き直し = has(S.doc); return out;
      }, mark); R.eq(mark ? '新しい作品' : '以前の作品', Object.entries(r).filter(([, v]) => v !== mark), []);
    }
    const n = await p.ev(async () => { const out = {}; loadDoc(buildTplDoc(TEMPLATES[0]), { fresh: true }); await K.ready(); out.テンプレート = S.doc.groupFade; await newDocFromSvg('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="30"><rect width="9" height="9"/></svg>', 's'); out.SVG = S.doc.groupFade; await newDocFromImage(await new Promise(r => K.image(20, 20, x => x.fillRect(0, 0, 9, 9)).toBlob(b => r(new File([b], 'a.png', { type: 'image/png' }))))); out.画像 = S.doc.groupFade; return out; }); R.eq('ひな形・SVG・画像から作った作品にも付く', n, { テンプレート: true, SVG: true, 画像: true });
  },
  '新しい作品と以前の作品の間で貼り付けても、見た目が変わらない': async (R, open) => {
    const p = await ready(open); for (const from of [false, true]) {
      await p.ev(() => K.fresh(800, 600)); if (!from) await old(p); await put(p, false);
      const r = await p.ev(async from => {
        artboards()[0].fills = [solid('#ffffff')]; commit('x'); const a = K.art(), fills = artboards()[0].fills; select(artboards()[0].children.map(n => n.id)); const clip = clipPayload(); const ops = artboards()[0].children.map(n => n.opacity);
        await K.fresh(800, 600); if (from) delete S.doc.groupFade; fitAll(); pasteText(clip, true); await imagesReady(); relayoutTexts(); await __wait(100); const b = K.art(), s = await (async () => { walk(artboards()[0].children, n => { if (n.strokes) n.strokes = []; }); const s = await K.svgCanvas(); return K.diff(K.art(), s, 40); })(), again = (() => { const c = clipPayload(); const n = artboards()[0].children.length; pasteText(c, true); const L = artboards()[0].children.slice(n); return JSON.stringify(L.map(n => [n.opacity, !!n.fadeWhole])) === JSON.stringify(artboards()[0].children.slice(0, n).map(n => [n.opacity, !!n.fadeWhole])); })();
        window.__pair = K.image(1620, 600, x => { x.drawImage(a, 0, 0); x.drawImage(b, 820, 0); }); return { d: K.diff(a, b, 4), svg: s, mark: [...new Set(S.doc.children[0].children.filter(n => n.fadeWhole).map(n => n.name))], again, ops };
      }, from); await pic(p, 'fade-paste-' + (from ? 'old' : 'new')); const n = from ? '新しい作品 → 以前の作品' : '以前の作品 → 新しい作品'; R.is(n + '：見た目が同じ', r.d.n < .02, r.d); R.eq(n + '：印の付くグループ', r.mark, from ? ['重なり', '入れ子', 'とがった線', '影とマスク'] : []); R.is(n + '：貼り付けたあとの SVG も画面と同じ', r.svg.n < .6, r.svg); R.is(n + '：同じ作品の中の貼り付けでは、何も変えない', r.again);
    }
    const k = await p.ev(async () => { await K.fresh(800, 600); delete S.doc.groupFade; const g = mkNode('group', { opacity: .5, children: [mkNode('rect', { x: 0, y: 0, w: 50, h: 50 }), mkNode('rect', { x: 90, y: 0, w: 50, h: 50 })] }); artboards()[0].children.push(g); reindex(); select([g.id]); const c = clipPayload(); await K.fresh(800, 600); fitAll(); pasteText(c, true); return [K.sel().opacity, K.sel().children.map(n => n.opacity)]; }); R.eq('見た目の変わらないグループは、不透明度をそのまま残す', k, [.5, [1, 1]]);
  },
  '以前の作品に貼ったグループを、新しい作品に戻す': async (R, open) => {
    const p = await ready(open); await put(p); const r = await p.ev(async () => { const pick = () => { const g = artboards()[0].children.find(n => n.name === '重なり'); select([g.id]); return clipPayload(); }, clip = pick(); await K.fresh(800, 600); delete S.doc.groupFade; fitAll(); pasteText(clip, true); const a = K.art(), b = pick(); await K.fresh(800, 600); fitAll(); pasteText(b, true); const g = K.sel(); return { d: K.diff(a, K.art(), 2), op: g.opacity, kids: g.children.map(k => k.opacity), mark: 'fadeWhole' in g }; });
    R.eq('印は外れ、もとの不透明度のまま', [r.op, r.kids, r.mark], [.5, [1, 1], false]); R.eq('見た目も同じ', r.d.n, 0);
  },
  'マウスとキーで、グループを薄くする・動かす・中に入る': async (R, open) => {
    const p = await ready(open); await p.ev(() => { fitAll(); K.add('rect', { x: 100, y: 100, w: 200, h: 200, fills: [solid('#c00000')] }); K.add('rect', { x: 200, y: 200, w: 200, h: 200, fills: [solid('#0000c0')] }); });
    const scr = (x, y) => p.ev((x, y) => { const r = d2s(x, y); render(false); return [...ctx.getImageData(Math.round(r.x), Math.round(r.y), 1, 1).data].slice(0, 3); }, x, y), want = [128, 128, 224];
    await p.click(...await at(p, 120, 120)); await p.click(...await at(p, 380, 380), { mods: 8 }); await p.key('Ctrl+G'); await p.key('5'); await wait(60); R.eq('数字キーで 50%', await p.ev(() => K.sel().opacity), .5); R.near('重なりが透けない', await scr(250, 250), want, 2); await p.shot('fade-ui');
    await p.drag(await at(p, 350, 350), await at(p, 450, 350), { hold: async () => { R.near('動かしている途中も', await p.ev(() => { const r = d2s(350, 250); render(false); return [...ctx.getImageData(Math.round(r.x), Math.round(r.y), 1, 1).data].slice(0, 3); }), want, 2); } }); R.near('動かしたあと', await scr(350, 250), want, 2);
    await p.key('Ctrl+Z'); R.near('取り消し', await scr(250, 250), want, 2); await p.dbl(...await at(p, 350, 350)); await p.drag(await at(p, 350, 350), await at(p, 350, 300)); R.near('中のものだけを動かしても', await scr(250, 200), want, 2); await p.key('Escape');
    await p.key('0'); await wait(60); R.near('100% に戻すと、そのままの色', await scr(250, 250), [0, 0, 192], 1);
  },
};
