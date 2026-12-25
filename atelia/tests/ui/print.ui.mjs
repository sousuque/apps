// 第 4 回：印刷用の PDF（トンボ・塗り足し・フォントの埋め込み）と、CMYK・特色
import { ready, at, menu, save, pdfPng, pdfRaw, pdfInfo, readB64, wait } from '../lib.mjs';
import { sink } from '../sink.mjs';
import { useFont } from './vertical.ui.mjs';

const make = (p, name, o = {}) => save(p, name + '.pdf', `(async()=>{const r=await buildVectorPDF({ab:artboards()[0].id,scope:'ab',scale:2,q:90,pdf:'vector',...${JSON.stringify(o)}});window.__r={reasons:r.reasons,err:[...r.errors],gaps:r.gaps,no:[...r.noembed],em:r.embedded,spots:r.spots,pages:r.pages,size:r.blob.size};return K.b64(r.blob)})()`);
const info = p => p.ev(() => window.__r);
const pic = (p, f, scale = 1) => { const g = pdfPng(f, scale); return g && 'data:image/png;base64,' + readB64(g); };
const MM = 72 / 25.4;

export default {
  'トンボと塗り足しの位置と大きさ': async (R, open) => {
    const p = await ready(open, { w: 1254, h: 758, d: { unit: 'mm', dpi: 350 } }); // 名刺 91 × 55 mm
    await p.ev(() => { artboards()[0].fills = [solid('#fff8e7')]; K.add('rect', { x: 0, y: 200, w: 300, h: 300, fills: [solid('#e60012')] }); K.add('rect', { x: 1000, y: -60, w: 400, h: 300, fills: [solid('#1f4d5c')] }); commit('x'); });
    const box = (raw, k) => new RegExp(`/${k}\\[([^\\]]*)\\]`).exec(raw.all)?.[1].split(' ').map(Number), w = 1254 / 350 * 72, h = 758 / 350 * 72;
    for (const pdf of ['vector', 'image']) {
      const f = await make(p, 'marks-' + pdf, { pdf, marks: true, bleed: true, scale: 1 }), raw = pdfRaw(f), e = 15 * MM;
      R.near(`${pdf}：TrimBox は仕上がりの大きさ`, box(raw, 'TrimBox'), [e, e, e + w, e + h], .01); R.near(`${pdf}：BleedBox は 3 mm 外側`, box(raw, 'BleedBox'), [12 * MM, 12 * MM, e + w + 3 * MM, e + h + 3 * MM], .01); R.near(`${pdf}：MediaBox は、さらに 12 mm 外側`, box(raw, 'MediaBox'), [0, 0, w + 30 * MM, h + 30 * MM], .01);
      R.is(`${pdf}：トンボは、すべての版に出る色`, raw.all.includes('/Separation/All'));
      const i = pdfInfo(f); if (i) R.near(`${pdf}：別のソフトで読んだ TrimBox`, i.trim, [e, e, e + w, e + h], .02);
      const u = await pic(p, f, 4); if (u) {
        // 1 pt = 4 画素。トンボの線の位置と、塗り足しの範囲を、絵で確かめる
        const r = await p.ev(async (u, mm) => { const c = await K.draw(u), x = c.getContext('2d'), k = 4, W = c.width, H = c.height, dark = (X, Y, horiz) => { let best = 255; for (let d = -2; d <= 2; d++) { const q = x.getImageData(Math.round(X * k) + (horiz ? 0 : d), Math.round(Y * k) + (horiz ? d : 0), 1, 1).data; best = Math.min(best, q[0]); } return best < 170; }, px = (X, Y) => [...x.getImageData(Math.round(X * k), Math.round(Y * k), 1, 1).data].slice(0, 3), P = [W / k, H / k], e = 15 * mm, b = 12 * mm;
          return { trimV: dark(e, 6 * mm) && dark(P[0] - e, 6 * mm) && dark(e, P[1] - 6 * mm), bleedV: dark(b, 6 * mm) && dark(P[0] - b, 6 * mm), trimH: dark(6 * mm, e, true) && dark(P[0] - 6 * mm, P[1] - e, true), bleedH: dark(6 * mm, b, true), mid: dark(P[0] / 2, 6 * mm) && dark(6 * mm, P[1] / 2, true), inner: dark(e, e + 2) || dark(P[0] / 2 + 3, e + 4), bg: px(b + 1, P[1] / 2 + 60), out: px(b - 2, b + 60), blue: px(P[0] - b - 1.5, e + 20), red: px(e - 1, e + h2(1)) }; function h2() { return 60; } }, u, MM);
        R.is(`${pdf}：トンボの線が、仕上がりと塗り足しの位置にある`, r.trimV && r.bleedV && r.trimH && r.bleedH && r.mid, r); R.is(`${pdf}：トンボは、紙の中には出ない`, !r.inner, r);
        R.is(`${pdf}：背景は塗り足しまで広がり、その外は白い`, r.bg[0] > 240 && r.bg[2] < 240 && r.out.every(v => v > 250), r); R.is(`${pdf}：紙の外まである絵は、塗り足しまで出る`, r.blue[2] > r.blue[0] && r.blue[0] < 80, r.blue);
      }
      const g = (await info(p)).gaps; R.is(`${pdf}：塗り足しまで絵がない辺だけを知らせる`, g.length === 1 && g[0].side === '左' && Math.abs(g[0].part - 300 / 758) < .03, g);
    }
    // トンボなし・塗り足しだけ／どちらもなし
    { const raw = pdfRaw(await make(p, 'bleed-only', { bleed: true })); R.near('塗り足しだけなら、紙は塗り足しまで', box(raw, 'MediaBox'), [0, 0, w + 6 * MM, h + 6 * MM], .01); R.near('そのときの TrimBox', box(raw, 'TrimBox'), [3 * MM, 3 * MM, 3 * MM + w, 3 * MM + h], .01); }
    { const raw = pdfRaw(await make(p, 'plain-page', {})); R.near('どちらも付けないと、紙は仕上がりの大きさ', box(raw, 'MediaBox'), [0, 0, w, h], .01); R.is('枠の指定も増えない', !raw.all.includes('TrimBox') && !raw.all.includes('Separation')); }
    // 端まで広げると、知らせが消える。背景だけ・紙の中だけの絵は、知らせない
    R.eq('塗り足しまで広げると、知らせない', await p.ev(() => { const n = artboards()[0].children[0]; n.x = -50; n.w = 350; return bleedGaps(artboards()[0], bleedOf()); }), []);
    R.eq('紙の中だけの絵は、知らせない', await p.ev(() => { artboards()[0].children = [mkNode('ellipse', { x: 100, y: 100, w: 300, h: 300 })]; reindex(); return bleedGaps(artboards()[0], bleedOf()); }), []);
  },
  'フォントの埋め込み：使った字だけで、選んでコピーできる': async (R, open) => {
    const p = await ready(open, { w: 1000, h: 800 }), fam = await useFont(p);
    await p.ev(fam => {
      const T = (o, t, f) => { K.add('text', o, { font: fam, ...t }); const n = K.sel(); if (f) n.fills = f; return n; };
      T({ x: 40, y: 40 }, { content: '埋め込む文字 Hello World', size: 48 }); T({ x: 40, y: 130, w: 420 }, { content: '折り返す段落。二行目に、続く。', size: 36, autoW: false });
      T({ x: 880, y: 40 }, { content: '縦に組む「文」、12', size: 40, vertical: true }); T({ x: 40, y: 280 }, { content: 'グラデ', size: 80 }, [{ type: 'linear', angle: 0, visible: true, stops: [{ pos: 0, color: '#d9480f', alpha: 1 }, { pos: 1, color: '#1864ab', alpha: 1 }] }]);
      T({ x: 340, y: 280 }, { content: '縁取り', size: 80 }).strokes = [mkStroke('#cc0044', 6, { align: 'outside' })]; T({ x: 40, y: 420, rotation: 12 }, { content: '回す漢字', size: 50, italic: true, ruby: [{ a: 2, n: 2, s: 'かんじ' }], runs: [{ n: 2, color: '#2f9e44' }, { n: 2 }] });
      const o = T({ x: 340, y: 420 }, { content: '透ける', size: 60 }); o.opacity = .5; o.fills = [solid('#c92a2a', .8)]; T({ x: 600, y: 420 }, { content: '影の字', size: 60 }).effects = [mkEffect('shadow')]; T({ x: 340, y: 560 }, { content: '下線gy', size: 60, underline: true });
      T({ x: 600, y: 560 }, { content: '線だけ', size: 60 }).fills = []; K.sel().strokes = [mkStroke('#1f4d5c', 2, { align: 'center' })]; select([]); commit('x');
    }, fam); await p.ev(() => { window.__a = K.art(); });
    const a = await make(p, 'font-outline', { text: 'outline' }), b = await make(p, 'font-embed', { text: 'embed' }), r = await info(p), raw = pdfRaw(b);
    R.is('アウトラインには、フォントが入らない', !pdfRaw(a).all.includes('/FontFile')); R.is('同じフォントは 1 つだけ入る', (raw.all.match(/\/FontFile3/g) || []).length === 1 && r.em.length === 1 && !r.no.length, r);
    R.is('フォントの名前に、一部だけの印が付く', /\/FontName\/[A-Z]{6}\+/.test(raw.all));
    // 埋め込んだフォントを、atelia のフォント読み取りで読み直す：字の数と形
    const file = raw.objs.find(o => o.dict.includes('CIDFontType0C')), glyphs = await p.ev(async (b, fam) => {
      const u = Uint8Array.from(atob(b), c => c.charCodeAt(0)), read = cffReader(u), used = new Set(); walk(S.doc.children, n => { if (n.type === 'text') for (const c of n.text.content + (n.text.ruby || []).map(r => r.s).join('')) if (c.trim()) used.add(c); });
      const f = (await fontSource({ font: fam, weight: 400 })).list[0], F = await f(), look = s => { const b = subBounds(s); return [b.x, b.y, b.w, b.h, s.length * 9, s.reduce((n, q) => n + q.pts.length, 0) * 9]; }, mine = []; for (let n = 0; n < 500; n++) { const s = read(n); if (s.length) mine.push(look(s)); }
      const k = 1000 / F.upem; let same = 0; for (const c of used) { const a = look(mapSub(F.glyph(c.codePointAt(0)), (x, y) => ({ x: x * k, y: y * k }))); if (mine.some(b => a.every((v, i) => Math.abs(v - b[i]) < 1.5))) same++; } return { used: used.size, mine: mine.length, same, size: u.length };
    }, file.data.toString('base64'), fam); R.is('入っているのは、使った字だけで、形も同じ', glyphs.same === glyphs.used && glyphs.mine === glyphs.used && glyphs.size < 45000, glyphs);
    const i = pdfInfo(b); if (i) {
      const flat = i.text.replace(/\s/g, ''); for (const s of ['埋め込む文字HelloWorld', '折り返す段落。', '二行目に、続く。', 'グラデ', '縁取り', '透ける', '影の字', '下線gy', '線だけ', '回す漢字']) R.eq(`コピーできる：${s}`, flat.split(s).length - 1, 1); R.is('単語の間の空白も残る', i.text.includes('Hello World'), i.text.slice(0, 60));
      const v = i.chars.filter(c => '縦に組む「文」、12'.includes(c[0]) && c[1] > 850).map(c => c[0]).join(''); R.eq('縦書きも、読む順に取り出せる', v, '縦に組む「文」、12'); R.eq('アウトラインでは、文字は取り出せない', pdfInfo(a).text.trim(), '');
    }
    for (const [k, f] of [['アウトライン', a], ['埋め込み', b]]) { const u = await pic(p, f); if (u) { const d = await p.ev(async u => K.diff(window.__a, await K.draw(u, 1000, 800), 70), u); R.is(`${k}：画面と同じ見た目`, d.n < 1, d); } }
    // 埋め込みを許していないフォントは、輪郭にして知らせる
    const no = await p.ev(async fam => { const a = Object.values(S.doc.assets).find(a => a.family === fam); if (!a) return null; const u = dataURLToBytes(a.data).bytes.slice(), dv = new DataView(u.buffer), n = dv.getUint16(4); for (let i = 0; i < n; i++) { const p = 12 + i * 16; if (tag4(u, p) === 'OS/2') dv.setUint16(dv.getUint32(p + 8) + 8, 2); } const b = { ...a, id: uid(), family: 'NoEmbed', data: bytesToDataURL(u, 'font/ttf') }; await registerFont(b, true); S.doc.assets[b.id] = b; await __wait(100); walk(S.doc.children, n => { if (n.type === 'text') n.text.font = 'NoEmbed'; }); relayoutTexts(); commit('n'); return true; }, fam);
    if (no) { const f = await make(p, 'font-no', { text: 'embed' }), q = await info(p); R.is('許可のないフォントは入れない', !pdfRaw(f).all.includes('/FontFile') && q.no.length === 1 && q.no[0][1] === '埋め込みが許可されていない', q); const u = await pic(p, f); if (u) R.is('輪郭で出る', (await p.ev(async u => K.diff(K.art(), await K.draw(u, 1000, 800), 70), u)).n < 1);
      await p.ev(() => doExport({ fmt: 'pdf', pdf: 'vector', text: 'embed', color: 'rgb', scope: 'ab', ab: artboards()[0].id, scale: 2, q: 90 })); R.is('書き出したときに知らせる', /埋め込めないフォントは、輪郭にしました.*許可されていない/.test(await p.ev(() => K.toast())), await p.ev(() => K.toast())); }
  },
  'CMYK：図形・画像・グラデーションが CMYK だけで書かれる': async (R, open) => {
    const p = await ready(open), fam = await useFont(p); await sink(p); await p.ev(fam => { walk(S.doc.children, n => { if (n.type === 'text') n.text.font = fam; }); K.add('rect', { x: 700, y: 550, w: 40, h: 40, fills: [solid('#000000')] }); K.add('rect', { x: 745, y: 550, w: 40, h: 40, fills: [solid('#e60012')] }); const g = K.asset(60, 40, x => { for (let i = 0; i < 60; i++) { x.fillStyle = `rgb(${i * 4},${i * 4},${i * 4})`; x.fillRect(i, 0, 1, 40); } }); K.add('image', { asset: g, x: 640, y: 550, w: 50, h: 40, ix: 0, iy: 0, iw: 50, ih: 40 }); relayoutTexts(); select([]); commit('f'); }, fam); await wait(300);
    const f = await make(p, 'cmyk', { color: 'cmyk', text: 'embed' }), raw = pdfRaw(f), page = raw.ops;
    R.eq('RGB の塗りと線がない', page.match(/(^|\s)[\d.]+ [\d.]+ [\d.]+ (rg|RG)\s/g), null);
    R.is('画像も CMYK か、K の 1 色', raw.objs.filter(o => o.dict.includes('/Subtype/Image')).every(o => /DeviceCMYK|DeviceGray/.test(o.dict)) && !raw.all.includes('DeviceRGB') && raw.objs.some(o => o.dict.includes('/Subtype/Image') && o.dict.includes('/DeviceCMYK')), raw.objs.filter(o => o.dict.includes('/Subtype/Image')).map(o => o.dict.slice(0, 200)));
    R.is('ページの重ね合わせも CMYK', /\/Type\/Page\/.*\/CS\/DeviceCMYK/.test(raw.all)); R.is('黒は K だけ', /\n?q 0 0 0 1 k\n/.test(page)); R.is('赤は M と Y', page.includes('0 1 0.98 0 k')); R.is('グラデーションも CMYK', /ShadingType 2[^]*?\/ColorSpace\/DeviceCMYK/.test(raw.all));
    const gray = raw.objs.find(o => o.dict.includes('/Width 60/')); R.is('グレーの画像は 1 色で入る', gray && gray.dict.includes('/DeviceGray'), gray?.dict); const u = await pic(p, f); if (u) R.is('絵の形は、画面と同じ', (await p.ev(async u => K.diff(K.art(), await K.draw(u, 800, 600), 110), u)).n < 3, await p.ev(async u => K.diff(K.art(), await K.draw(u, 800, 600), 110), u));
    // 変換の値：紙の白は 0、合計は 320% まで、行って戻った色が近い
    const v = await p.ev(() => { let sum = 0, far = 0; for (const h of ['#c0392b', '#6aa84f', '#e8a33d', '#335577', '#997755', '#c8b0a0', '#40302a']) { const c = autoCmyk(h), q = cmykRgb(c), r = hexToRgb(h); far = Math.max(far, Math.hypot(q[0] - r.r, q[1] - r.g, q[2] - r.b)); sum = Math.max(sum, c.reduce((a, b) => a + b)); } const L = cmykLut(); let big = 0; for (let i = 0; i < L.t.length; i += 4) big = Math.max(big, L.t[i] + L.t[i + 1] + L.t[i + 2] + L.t[i + 3]); return { white: autoCmyk('#ffffff'), far, big: big / 255, ink: autoCmyk('#16181d') }; });
    R.eq('白には、インクを置かない', v.white, [0, 0, 0, 0]); R.is('刷れる範囲の色は、行って戻ってもほぼ同じ', v.far < 4, v); R.is('インクの合計は 320% まで', v.big < 3.23, v); R.eq('初めの文字の色は、K だけ', v.ink, [0, 0, 0, 1]);
  },
  'インク：CMYK の値を決め、特色を作る': async (R, open) => {
    const p = await ready(open, { d: { unit: 'mm', dpi: 72 } }); await p.ev(() => { K.add('rect', { x: 60, y: 60, w: 160, h: 120, fills: [solid('#1f4d5c')] }); K.a = S.sel[0]; K.add('rect', { x: 260, y: 60, w: 160, h: 120, fills: [solid('#d9822b')] }); K.b = S.sel[0]; select([K.a]); fitAll(); }); await wait(80);
    // 色を選ぶ画面で CMYK を入れる
    await p.click('#propsBody .pg:has(.prow) .sw'); await wait(150); const F = i => `.pop .g4 .nf:nth-child(${i}) input`; R.eq('画面の色から計算した値が出る', await p.ev(() => $$('.pop .g4 input').map(i => +i.value)), await p.ev(() => autoCmyk('#1f4d5c').map(v => Math.round(v * 100))));
    await p.fill(F(1), 100); await p.fill(F(2), 40); await p.fill(F(3), 0); await p.fill(F(4), 20); const c = await p.ev(() => ({ hex: N(K.a).fills[0].color, inks: S.doc.inks, v: inkCmyk(N(K.a).fills[0].color) })); R.eq('決めた値を覚える', c.v, [1, .4, 0, .2]); R.is('途中の値は残らない', c.inks.length === 1 && c.inks[0].color === c.hex, c); await p.shot('ink-picker');
    await p.key('Escape'); await p.ev(() => { closePicker(); select([K.b]); }); await wait(80);
    // 特色にする
    await p.click('#propsBody .pg:has(.prow) .sw'); await wait(120); const d = p.ev(() => { $$('.pop .link').find(b => /特色にする/.test(b.textContent)).click(); }); await d; await p.until(() => dlg.open); await p.type('DIC 156'); await p.key('Enter'); await wait(150); R.is('特色ができる', await p.ev(() => { const k = inkOf('#d9822b'); return k.spot && k.name === 'DIC 156' && k.cmyk.length === 4; }));
    await p.click('#propsBody .pg:has(.prow) .sw'); await wait(120); R.is('色を選ぶ画面に、特色の名前と濃さが出る', await p.ev(() => $('.pop').textContent.includes('特色: DIC 156'))); await p.ev(() => { const i = $$('.pop .nf').find(f => /濃さ/.test(f.textContent)).querySelector('input'); i.value = '40'; i.dispatchEvent(new Event('change')); }); await wait(60); const t = await p.ev(() => { closePicker(); const h = N(K.b).fills[0].color, k = inkOf(h); return { h, of: spotOf(k)?.name, tint: k.tint }; }); R.is('薄くした特色', t.of === 'DIC 156' && t.tint === .4 && t.h !== '#d9822b', t);
    // PDF
    await p.ev(() => { const lin = (a, b) => ({ type: 'linear', angle: 0, visible: true, stops: [{ pos: 0, color: a, alpha: 1 }, { pos: 1, color: b, alpha: 1 }] }); K.add('rect', { x: 60, y: 220, w: 160, h: 100, fills: [lin('#d9822b', '#ffffff')] }); K.add('rect', { x: 260, y: 220, w: 160, h: 100, fills: [lin('#d9822b', '#0055aa')] }); K.add('rect', { x: 460, y: 60, w: 100, h: 100, fills: [solid('#d9822b')], strokes: [mkStroke('#d9822b', 6)] }); K.add('rect', { x: 460, y: 220, w: 100, h: 100, fills: [solid('#d9822b')], effects: [mkEffect('bevel')] }); K.add('rect', { x: 600, y: 60, w: 100, h: 100, quad: null, fills: [{ type: 'conic', angle: 0, visible: true, stops: [{ pos: 0, color: '#d9822b', alpha: 1 }, { pos: 1, color: '#ffffff', alpha: 1 }] }] }); commit('g'); });
    const f = await make(p, 'spot', { color: 'cmyk' }), raw = pdfRaw(f), r = await info(p), alt = await p.ev(() => inkOf('#d9822b').cmyk.map(v => +(v / 100).toFixed(5)).join(' ')); R.is('特色の版として書く。名前と、代わりの色が入る', raw.all.includes(`[/Separation/DIC#20156/DeviceCMYK<</FunctionType 2/Domain[0 1]/C0[0 0 0 0]/C1[${alt}]/N 1>>]`), raw.all.match(/\[\/Separation[^\]]*\]/g)); R.eq('使った特色', r.spots, ['DIC 156']);
    R.is('100% と 40% の濃さで塗る', / 1 scn\n/.test(raw.ops) && / 0\.4 scn\n/.test(raw.ops) && / 1 SCN /.test(raw.ops)); R.is('決めた CMYK のまま塗る', raw.ops.includes('1 0.4 0 0.2 k')); R.is('白へのグラデーションは、特色の濃さで', /ShadingType 2[^]*?\/ColorSpace\[\/Separation\/DIC#20156/.test(raw.all)); R.is('ほかの色へのグラデーションは、CMYK と特色を合わせて', raw.all.includes('/DeviceN[/Cyan/Magenta/Yellow/Black/DIC#20156]/DeviceCMYK')); R.is('画像にした所を知らせる', r.reasons.spot === 1 && r.reasons.conic === 1, r.reasons);
    const u = await pic(p, f); if (u) { const d = await p.ev(async u => K.diff(K.art(), await K.draw(u, 800, 600), 120), u); R.is('絵が崩れない', d.n < 1, d); } { const g = pdfRaw(await make(p, 'spot-rgb', {})); R.is('RGB の PDF でも、特色は特色のまま', g.all.includes('[/Separation/DIC#20156/DeviceRGB') && !g.all.includes('/DeviceCMYK')); }
    // 取り消し・保存・別の作品への貼り付け・一覧の画面
    await p.ev(() => { select([]); }); R.is('.atelia の往復', await p.ev(async () => { const f = () => S.doc.inks.map(k => [k.color, k.cmyk.join(), k.name, k.spot, k.of, k.tint].join('/')).join('|'), a = f(), d = await readAtelia(new Blob([await buildAtelia()])); loadDoc(d); await K.ready(); return f() === a; }));
    const m = menu(p, '編集', '印刷のインク…'); await p.until(() => dlg.open); await m; await wait(100); await p.shot('ink-list'); await p.ev(() => { const r = $$('.inks>div').find(d => d.textContent.includes('#0055AA')), i = r.querySelector('.g4 input'); i.value = '95'; i.dispatchEvent(new Event('change')); r.querySelector('.tf').value = 'dic 156'; }); await p.click('#dlg .pri'); await wait(120);
    R.is('一覧で決める。同じ名前の特色は作らない', await p.ev(() => { const k = inkOf('#0055aa'); return k.spot && k.name === 'dic 156 2' && k.cmyk[0] === 95; }), await p.ev(() => S.doc.inks)); await p.key('Ctrl+Z'); R.is('取り消すと元に戻る', await p.ev(() => !inkOf('#0055aa') && !!inkOf('#d9822b')));
    const q = await p.ev(async () => { select([K.b, K.a, ...artboards()[0].children.filter(n => n.strokes.length).map(n => n.id)]); copySel(); const t = S.clip; await K.fresh(); S.doc.inks = [{ id: 'z', color: '#d9822b', cmyk: [0, 50, 100, 0], name: 'ほかの色', spot: true }]; pasteText(t); const L = S.doc.inks, cols = selNodes().map(n => { const k = inkOf(n.fills[0].color), s = spotOf(k); return s ? s.name + (k.tint || '') : k.cmyk.join(); }); return { cols, names: L.filter(k => k.spot).map(k => k.name), dup: new Set(L.map(k => k.color)).size === L.length }; }); R.is('別の作品に貼り付けても、同じインクのまま。色がぶつかったら、ずらす', [...q.cols].sort().join('|') === '100,40,0,20|DIC 156|DIC 1560.4' && q.names.join() === 'ほかの色,DIC 156' && q.dup, q);
    // こわれたインクは読み飛ばす
    R.eq('おかしな値は使わない', await p.ev(() => cleanInks([null, { color: 'red', cmyk: [0, 0, 0, 0] }, { color: '#112233', cmyk: [0, 300, 'x', -5], name: 'A' }, { color: '#112233', cmyk: [1, 1, 1, 1] }, { color: '#445566', cmyk: [0, 0, 0, 0], of: 'なし' }]).map(k => [k.color, k.cmyk.join(), k.spot])), [['#112233', '0,100,0,0', false]]);
  },
  '書き出しの画面で選び、知らせを見る': async (R, open) => {
    const p = await ready(open, { w: 1254, h: 758, d: { unit: 'mm', dpi: 350 } }); await p.ev(() => { K.add('rect', { x: 954, y: 0, w: 300, h: 758, fills: [solid('#e60012')] }); K.add('text', { x: 200, y: 300 }, { content: '名刺', size: 120 }); commit('x'); LS.set('export', { fmt: 'pdf' }); });
    const q = p.ev(() => openExport()); await p.until(() => dlg.open); const chip = async t => { const b = await p.ev(t => { const b = $$('#dlg .chip,#dlg .chk').find(b => b.textContent === t); b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); return [r.left + 14, r.top + r.height / 2]; }, t); await p.click(...b); await p.until(t => { const b = $$('#dlg .chip,#dlg .chk').find(b => b.textContent === t); return !!b && (b.getAttribute('aria-pressed') === 'true' || !!b.querySelector('input')?.checked); }, t); };
    R.eq('初めは、今までと同じ設定', await p.ev(() => $$('#dlg .chip[aria-pressed=true]').map(b => b.textContent)), ['PDF', 'ベクター', 'アウトラインにする', 'RGB']);
    for (const t of ['フォントを埋め込む', 'CMYK', 'トンボを付ける', '塗り足しを付ける']) await chip(t); await p.until(() => /塗り足しまで絵がない所/.test($('#dlg').textContent) && $$('#dlg .proof canvas').length === 2);
    const s = await p.ev(() => $('#dlg').textContent); R.is('紙の大きさ', s.includes('紙の大きさ 121 × 85 mm（仕上がり 91 × 55 mm、塗り足し 3 mm）'), s.slice(-600)); R.is('足りない辺', /塗り足しまで絵がない所: 上 24%、右 100%、下 24%/.test(s), s.slice(-600)); R.is('画面の色が目安であることと、変換の方法', s.includes('画面の色は目安です') && s.includes('ISO 12647-2')); R.eq('横にはみ出さない', await p.ev(() => { const e = $('#dlg'); return e.scrollWidth <= e.clientWidth + 1; }), true);
    await p.ev(() => $('#dlg .proof').scrollIntoView()); await p.shot('pdf-dialog'); await p.ev(() => { window.__made.length = 0; $('#dlg .pri').click(); }); await q; await p.until(() => window.__made.length > 0); await wait(100); R.is('書き出したあとにも知らせる', /塗り足しまで絵がない所/.test(await p.ev(() => K.toast())), await p.ev(() => K.toast())); R.eq('選んだ設定を覚える', await p.ev(() => { const s = LS.get('export'); return [s.text, s.color, s.bleed, s.marks]; }), ['embed', 'cmyk', true, true]);
  },
};
