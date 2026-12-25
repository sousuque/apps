// 第 4 回：パス上・図形の中・コネクタのラベルの縦書きと、ルビ
import fs from 'node:fs';
import { ready, at, menu, save, pdfPng, readB64, wait } from '../lib.mjs';

// 端末の書体を、作品に読み込んだフォントとして使う（アウトラインと PDF の確認用。なければ、初めの書体を通信で取る）
const FONT = ['C:/Windows/Fonts/yumin.ttf'].find(f => fs.existsSync(f));
export const useFont = async p => FONT ? p.ev(async b => { const a = { id: uid(), type: 'font', family: 'TestMin', mime: 'font/ttf', data: 'data:font/ttf;base64,' + b }; await registerFont(a, true); S.doc.assets[a.id] = a; await __wait(120); return a.family; }, readB64(FONT)) : 'Zen Kaku Gothic New';
// パスを 1 本置いて、その上の文字にする
const onPath = (p, d, box, text) => p.ev((d, box, text) => {
  const id = K.add('path', { vb: [box.w, box.h], d, rule: 'nonzero', fills: [], strokes: [mkStroke('#000000', 1)], ...box }); startPathText({ n: N(id), si: 0, frac: 0 });
  const n = N(S.editing); n.text.content = text.content; Object.assign(n.text, { size: 30 }, text); S.editNew = false; finishTextEdit(); fitPathText(n); commit('p'); return n.id;
}, d, box, text);

export default {
  'パス上の縦書きは、真下へ進むパスなら、ふつうの縦書きと同じ': async (R, open) => {
    const p = await ready(open), s = '縦、書き。「あ」ーっ12年ABC';
    const id = await onPath(p, 'M50 0L50 560', { x: 200, y: 20, w: 100, h: 560 }, { content: s, vertical: true });
    const r = await p.ev((id, s) => {
      const n = N(id), G = ptGlyphs(n).list, m = mkNode('text', {}); Object.assign(m.text, { content: s, size: 30, vertical: true }); const L = layoutText(m), a = toDoc(n, G[0].x, G[0].y), o = [a.x - L.glyphs[0].x, a.y - L.glyphs[0].y];
      return { n: [G.length, L.glyphs.length], d: G.map((g, i) => { const h = L.glyphs[i], q = toDoc(n, g.x, g.y); return Math.max(Math.abs(q.x - h.x - o[0]), Math.abs(q.y - h.y - o[1]), Math.abs(g.a - h.a), Math.abs(g.dx - h.dx), Math.abs(g.dy - h.dy), Math.abs(g.sx - h.sx)); }).reduce((a, b) => Math.max(a, b)), x: a.x };
    }, id, s);
    R.eq('字の数', r.n[0], r.n[1]); R.is('位置・向き・約物のずれが同じ', r.d < .02, r); R.near('線が字の中心を通る', r.x, 250, .05);
    // 反転すると、線の反対の端から、上向きに読む
    const f = await p.ev(id => { const n = N(id); n.text.flip = true; n.text.start = 1; fitPathText(n); const G = ptGlyphs(n).list, a = toDoc(n, G[0].x, G[0].y), b = toDoc(n, G[1].x, G[1].y); return [G[0].a / Math.PI, a.y, b.y < a.y]; }, id); R.near('反転すると逆さになる', Math.abs(f[0]), 1, 1e-6); R.is('反転すると下から始まる', f[1] > 500 && f[2], f);
    // 線からの距離は、横書きと同じ側（進む向きの左）
    R.near('線からの距離', await p.ev(id => { const n = N(id); n.text.flip = false; n.text.start = 0; n.text.offset = 20; fitPathText(n); const g = ptGlyphs(n).list[0]; return toDoc(n, g.x, g.y).x; }, id), 270, .05);
    // 縦書き文字ツールで、円をクリックして入力する
    await p.ev(() => { K.fresh(); }); await wait(500); await p.ev(() => { K.add('ellipse', { x: 250, y: 150, w: 300, h: 300 }); select([]); toggleTextMode(true); fitAll(); }); const q = await at(p, 550, 300);
    await p.click(...q); await p.type('円に沿う、縦書き'); await p.key('Escape'); const t = await p.ev(() => { const n = artboards()[0].children[0], g = ptGlyphs(n).list[0], a = toDoc(n, g.x, g.y); return { type: n.type, sub: !!n.sub, v: n.text.vertical, s: n.text.content, x: a.x, tilt: Math.abs(g.a), n: ptGlyphs(n).list.length }; });
    R.is('縦書き文字ツールでクリックした円に、縦書きが付く', t.type === 'text' && t.sub && t.v === true && t.s === '円に沿う、縦書き' && t.n === 8, t); R.is('円の右端では、字がほぼ立っている', t.x > 545 && t.tilt < .2, t); await p.shot('vpath');
    // Properties で横書きに戻して、また縦書きに
    await p.ev(() => { select([artboards()[0].children[0].id]); }); await wait(80);
    R.is('書式 > 組み方向 で横書きに', await menu(p, '書式', '組み方向', '横書き')); R.eq('横書き', await p.ev(() => !!K.sel().text.vertical), false); R.is('縦書きに', await menu(p, '書式', '組み方向', '縦書き')); R.eq('縦書き', await p.ev(() => K.sel().text.vertical), true); await p.key('Ctrl+Z'); R.eq('取り消し', await p.ev(() => !!artboards()[0].children[0].text.vertical), false);
  },
  'ルビは、文字を直しても別の字に付かない': async (R, open) => {
    const p = await ready(open); await p.ev(() => { K.add('text', { x: 80, y: 100 }, { content: '私は東京都の空港へ行く', size: 40 }); fitAll(); }); const id = await p.ev(() => S.sel[0]);
    const rb = () => p.ev(id => { const t = N(id).text; return (t.ruby || []).map(r => t.content.substr(r.a, r.n) + '=' + r.s).join(' '); }, id), str = () => p.ev(id => N(id).text.content, id), sel = (a, b) => p.ev((a, b) => { ta.focus(); setTsel(a, b); }, a, b);
    // 入力中に選んだ文字へ、Properties の欄で付ける
    await p.dbl(...await at(p, 200, 128)); await sel(2, 5); await wait(120); await p.click('#propsBody [data-k=ruby]'); await p.type('とうきょうと'); await p.key('Enter'); await wait(80);
    R.eq('グループルビ', await rb(), '東京都=とうきょうと'); R.is('入力は続いている', await p.ev(() => !!S.editing && !ta.hidden)); await p.shot('ruby-edit');
    await sel(6, 8); await wait(80); await p.click('#propsBody [data-k=ruby]'); await p.type('くう こう'); await p.key('Enter'); await wait(80); R.eq('空白で区切ると、1 文字ずつ', await rb(), '東京都=とうきょうと 空=くう 港=こう');
    await sel(9, 10); await wait(80); await p.click('#propsBody [data-k=ruby]'); await p.type('い'); await p.key('Enter'); await wait(80);
    const all = '東京都=とうきょうと 空=くう 港=こう 行=い'; R.eq('4 か所', await rb(), all);
    await sel(0, 0); await p.type('明日、'); R.eq('前に足しても、同じ字に付いたまま', await rb(), all); R.eq('文', await str(), '明日、私は東京都の空港へ行く');
    await sel(8, 8); await p.type('庁'); R.eq('親文字のすぐ後ろに足しても、延びない', await rb(), all); await p.key('Backspace'); await sel(5, 5); await p.type('大'); R.eq('すぐ前に足しても、延びない', await rb(), all); await p.key('Backspace');
    await sel(3, 5); await p.key('Delete'); R.eq('前を消しても', await rb(), all); R.eq('文', await str(), '明日、東京都の空港へ行く');
    await sel(4, 4); await p.type('X'); R.eq('親文字の途中に足すと、そのルビだけ外れる', await rb(), '空=くう 港=こう 行=い'); R.is('外したことを知らせる', (await p.ev(() => K.toast())).includes('ルビを外しました'));
    await sel(8, 9); await p.key('Backspace'); R.eq('1 文字ずつのルビは、消した字の分だけ外れる', await rb(), '港=こう 行=い'); await p.type('空空'); await sel(8, 9); await p.key('Delete'); R.eq('同じ字が並んでいても、付け間違えない', await rb(), '港=こう 行=い');
    await p.key('Escape'); await wait(60); const before = await rb(); await p.ev(id => { select([id]); }, id);
    // コピーと貼り付け・複製・検索と置換・大文字小文字・保存
    R.eq('複製', await p.ev(() => { duplicate(); const t = K.sel().text; const s = t.ruby.map(r => t.content.substr(r.a, r.n) + '=' + r.s).join(' '); delSel(); return s; }), before);
    R.eq('検索と置換', await p.ev(id => { const t = N(id).text; for (const f of findFields()) for (const [a, b] of findAll(f.get(), '都', true).reverse()) f.put(a, b, '市役所'); return t.ruby.map(r => t.content.substr(r.a, r.n) + '=' + r.s).join(' '); }, id), before);
    R.is('ルビの中も、検索と置換で直せる', await p.ev(id => { const f = findFields().find(f => f.get() === 'こう'); f.set('コー'); f.done(); return N(id).text.ruby.some(r => r.s === 'コー'); }, id));
    R.is('.atelia の往復', await p.ev(async id => { const a = JSON.stringify(N(id).text), d = await readAtelia(new Blob([await buildAtelia()])); loadDoc(d); await K.ready(); return JSON.stringify(N(id).text) === a; }, id));
    // メニューの「ルビ…」。短いテキストなら、全体に付く
    await p.ev(() => { K.add('text', { x: 100, y: 300 }, { content: '薔薇', size: 60 }); }); await wait(60); const m = menu(p, '書式', 'ルビ…'); await p.until(() => dlg.open); await p.shot('ruby-dlg'); await p.key('Ctrl+A'); await p.type('ばら'); await p.key('Enter'); await m; await wait(100); R.eq('全体に付く', await p.ev(() => K.sel().text.ruby), [{ a: 0, n: 2, s: 'ばら' }]);
    await p.pick('#propsBody .fl:has(select option[value=jis]) select', 'start'); R.eq('並べ方', await p.ev(() => K.sel().text.rubyAt), 'start'); await p.fill('#propsBody [data-k=rubyk]', 60); R.eq('大きさ', await p.ev(() => K.sel().text.rubyK), .6); await p.key('Ctrl+Z'); await p.key('Ctrl+Z'); R.eq('取り消し', await p.ev(() => [K.sel().text.rubyAt, K.sel().text.rubyK, K.sel().text.ruby.length]), [null, null, 1]);
  },
  'ルビの位置：親文字の幅・折り返し・均等揃え・縦書き': async (R, open) => {
    const p = await ready(open);
    const r = await p.ev(() => {
      const mk = (o, w) => { const n = mkNode('text', {}); Object.assign(n.text, { size: 40, ...o }); if (w) { if (o.vertical) n.h = w; else n.w = w; n.text.autoW = false; } return { n, L: layoutText(n) }; }, out = {};
      { const { L } = mk({ content: '東京都', ruby: [{ a: 0, n: 3, s: 'とき' }] }), q = L.rows[0].ruby; out.jis = [q[0].x, q[1].x + q[1].w]; out.y = (L.rows[0].base - downOf(L.rows[0].segs[0].st)) - (q[0].y - downOf(q[0].st)); }
      { const { L } = mk({ content: 'あ承る', ruby: [{ a: 1, n: 1, s: 'うけたまわ' }] }), s = L.rows[0].segs, q = L.rows[0].ruby; out.long = { base: [s[1].x, s[1].w], ruby: [q[0].x, q[4].x + q[4].w], next: s[2].x, w: L.w }; }
      { const { L } = mk({ content: 'ああああ東京ああ', ruby: [{ a: 4, n: 2, s: 'とうきょう' }] }, 210); out.wrap = L.lines; }
      { const { L } = mk({ content: 'ああああ東京ああ', vertical: true, ruby: [{ a: 4, n: 2, s: 'とうきょう' }] }, 210), q = L.glyphs.filter(g => g.ruby), b = L.glyphs.filter(g => !g.ruby && g.i >= 4 && g.i < 6); out.v = { cols: L.cols.map(c => c.e - c.s), dx: q[0].x - b[0].x, mid: [(q[0].y + q[4].y) / 2, (b[0].y + b[1].y) / 2] }; }
      { const { L } = mk({ content: 'ああ東京都ああああああ', align: 'justify', ruby: [{ a: 2, n: 3, s: 'とうきょうと' }] }, 290), s = L.rows[0].segs.filter(q => q.st.ruby), q = L.rows[0].ruby; out.just = [(s[0].x + s[s.length - 1].x + s[s.length - 1].w) / 2, (q[0].x + q[5].x + q[5].w) / 2, L.rows[0].end, 290]; }
      { const { L } = mk({ content: '長い親文字が一行に入らない', ruby: [{ a: 0, n: 13, s: 'ながいおやもじがいちぎょうにはいらない' }] }, 210); out.cut = L.rows.map(r => r.ruby.map(q => q.ch).join('')).join('|'); }
      { const a = mk({ content: '東京都の空', size: 40 }).L, b = mk({ content: '東京都の空', size: 40, ruby: [{ a: 0, n: 3, s: 'とう' }] }).L; out.same = [a.w, b.w, a.h, b.h]; }
      return out;
    });
    R.near('1-2-1 の割り付け：両端の空きが、字の間の半分', r.jis, [20, 100], .6); R.near('ルビは、親文字のすぐ上（字の真ん中どうしの間が、大きさの半分ずつ）', r.y, 30, .01);
    R.is('長いルビは、親文字の両側を同じだけ空ける', Math.abs(r.long.base[0] + r.long.base[1] / 2 - (r.long.ruby[0] + r.long.ruby[1]) / 2) < .5 && Math.abs(r.long.ruby[0] - 40) < .5 && Math.abs(r.long.next - 140) < .5, r.long);
    R.eq('ルビの付いた文字は、折り返しで離れない', r.wrap, ['ああああ', '東京ああ']); R.eq('縦書きでも', r.v.cols, [4, 4]); R.near('縦書きのルビは、右側', r.v.dx, 30, .01); R.near('縦書きのルビの真ん中', r.v.mid[0], r.v.mid[1], .5);
    R.near('均等揃えで広がっても、真ん中に付く', r.just[0], r.just[1], .6); R.near('均等揃えの端', r.just[2], r.just[3], .6); R.eq('1 行に入らない親文字では、ルビも分かれる', r.cut.replace(/\|/g, ''), 'ながいおやもじがいちぎょうにはいらない'); R.is('分かれた行のそれぞれに付く', r.cut.split('|').every(s => s.length > 3), r.cut); R.near('ルビで、行の高さと幅は変わらない', [r.same[0], r.same[2]], [r.same[1], r.same[3]], .01);
  },
  '図形の中の文字とコネクタのラベルを縦書きに': async (R, open) => {
    const p = await ready(open); await p.ev(() => { K.add('rect', { x: 100, y: 100, w: 120, h: 240, label: '縦の図形、\n「二列目」', labelSize: 30, diagram: true, fills: [solid('#ffe8cc')] }); K.a = S.sel[0]; K.add('ellipse', { x: 520, y: 140, w: 140, h: 240, label: '右', diagram: true, rotation: 15, flipX: true }); K.b = S.sel[0]; K.add('connector', { route: 'straight', from: { id: K.a, side: 'r', x: 0, y: 0 }, to: { id: K.b, side: 'l', x: 0, y: 0 }, label: 'つなぐ、線' }); K.c = S.sel[0]; syncConnectors(); select([K.a]); fitAll(); }); await wait(120);
    await p.pick('#propsBody .fl:has(select option[value=v]) select', 'v'); R.eq('Properties で縦書きに', await p.ev(() => N(K.a).labelV), true); const g = await p.ev(() => { const n = N(K.a), q = labelNode(n), L = layoutText(q); return { cols: L.cols.map(c => c.e ?? 0).length, x: q.x + q.w / 2, y: q.y + q.h / 2, first: L.glyphs[0].x + q.x, last: L.glyphs[L.glyphs.length - 1].x + q.x }; });
    R.is('右の列から始まり、図形の真ん中に入る', g.cols === 2 && Math.abs(g.x - 60) < .1 && Math.abs(g.y - 120) < .1 && g.first > 60 && g.last < 60, g);
    await p.ev(() => { select([K.b, K.c]); }); await wait(80); R.is('まとめて、メニューで', await menu(p, '書式', '組み方向', '縦書き')); const c = await p.ev(() => [N(K.b).labelV, N(K.c).labelV, connLabelBox(N(K.c)), connMid(N(K.c))]); R.is('コネクタのラベルの地も、縦長になる', c[0] && c[1] && c[2].h > c[2].w * 2 && Math.abs(c[2].x + c[2].w / 2 - c[3].x) < .1, c); await p.ev(() => select([])); await wait(120); await p.shot('vlabel');
    R.is('地の中をクリックすると選べる', await p.ev(() => { const B = connLabelBox(N(K.c)); return hitConnector(N(K.c), { x: B.x + 2, y: B.y + 2 }); }));
    // 入力欄も縦
    const m = await p.ev(() => connMid(N(K.c))); await p.dbl(...await at(p, m.x, m.y)); R.eq('入力欄も縦書き', await p.ev(() => getComputedStyle(lab).writingMode), 'vertical-rl'); await p.key('Ctrl+A'); await p.type('直した'); await p.key('Escape'); await p.ev(() => finishLabel()); R.eq('直せる', await p.ev(() => N(K.c).label), '直した');
    // 書き出し・保存・サイズ違い・色
    await p.ev(() => { S.sel = []; }); const d = await p.ev(async () => { const a = K.art(); return K.diff(a, await K.svgCanvas(), 60); }); R.is('SVG が画面と同じ', d.n < .5, d);
    R.is('SVG を読み戻すと、縦書きの文字になる', await p.ev(async () => { const s = await K.svg(); await K.fresh(); await placeSvg(s, 'x'); const L = []; walk(S.doc.children, n => { if (n.type === 'text') L.push([n.text.content, !!n.text.vertical]); }); return L.length === 3 && L.every(x => x[1]) || JSON.stringify(L); }) === true);
  },
  '書き出し：SVG・PDF・アウトラインが画面と同じで、変形や効果とも重ねられる': async (R, open) => {
    const p = await ready(open, { w: 1000, h: 800 }), fam = await useFont(p);
    await p.ev(fam => {
      const base = { font: fam }, st = mkStroke('#cc0044', 3, { align: 'outside' }), gr = { type: 'linear', angle: 0, visible: true, stops: [{ pos: 0, color: '#d9480f', alpha: 1 }, { pos: 1, color: '#1864ab', alpha: 1 }] };
      K.add('text', { x: 40, y: 50 }, { ...base, content: '東京の空港へ行く', size: 48, ruby: [{ a: 0, n: 2, s: 'とうきょう' }, { a: 3, n: 1, s: 'くう' }, { a: 4, n: 1, s: 'こう' }], runs: [{ n: 2, color: '#d6336c' }, { n: 6, underline: true }] }); K.sel().strokes = [st];
      K.add('text', { x: 880, y: 40 }, { ...base, content: '縦の漢字、12', size: 44, vertical: true, ruby: [{ a: 2, n: 2, s: 'かんじ' }], rubyK: .4 }); K.sel().fills = [gr];
      K.add('text', { x: 60, y: 180 }, { ...base, content: 'ルビ文字を曲げる', size: 48, ruby: [{ a: 2, n: 2, s: 'もじ' }], warp: { type: 'arc', bend: .35, h: 0, v: 0, axis: 'h' } });
      const path = (d, o, t, f) => { const id = K.add('path', { vb: [240, 200], d, rule: 'nonzero', fills: [], strokes: [mkStroke('#000000', 1)], w: 240, h: 200, ...o }); startPathText({ n: N(id), si: 0, frac: 0 }); const n = N(S.editing); n.text.content = t.content; Object.assign(n.text, base, { size: 34 }, t); if (f) n.fills = f; S.editNew = false; finishTextEdit(); fitPathText(n); commit('p'); return n; };
      path('M0 0C200 40 200 160 0 200', { x: 560, y: 120, rotation: 8 }, { content: '曲線の縦書き、漢字。', vertical: true, underline: true, size: 28, ruby: [{ a: 7, n: 2, s: 'かんじ' }] }, [gr]);
      const q = path('M0 200C60 0 180 0 240 200', { x: 60, y: 420 }, { content: '線に沿う漢字とルビ', ruby: [{ a: 4, n: 2, s: 'かんじ' }] }); q.effects = [mkEffect('shadow')]; q.strokes = [mkStroke('#f08c00', 4, { align: 'outside' })];
      const a = K.add('rect', { x: 380, y: 420, w: 100, h: 200, label: '図形、縦', labelV: true, diagram: true, fills: [solid('#ffe8cc')] }), b = K.add('rect', { x: 700, y: 560, w: 90, h: 160, label: '反転', labelV: true, flipX: true, rotation: 12, fills: [solid('#d0ebff')] }); K.add('connector', { route: 'elbow', from: { id: a, side: 'r', x: 0, y: 0 }, to: { id: b, side: 'l', x: 0, y: 0 }, label: 'ラベル', labelV: true }); syncConnectors();
      const g1 = K.add('rect', { x: 840, y: 520, w: 110, h: 200, fills: [solid('#e6fcf5')] }), g2 = K.add('text', { x: 860, y: 540 }, { ...base, content: '組の漢字', size: 36, vertical: true, ruby: [{ a: 2, n: 2, s: 'かんじ' }] }); select([g1, g2]); groupSel(); rotateAround(K.sel(), -6, center(N(g1)));
      select([]); relayoutTexts(); commit('x'); fitAll();
    }, fam); await wait(300); await p.shot('vertical-all'); await p.ev(() => { window.__a = K.art(); });
    const s = await p.ev(async () => K.diff(window.__a, await K.svgCanvas(), 70)); R.is('SVG', s.n < 1, s);
    const back = await p.ev(async () => { const s = (await K.svg()).replace(/@font-face\{[^}]*\}/g, ''), d = S.doc; await K.fresh(1000, 800); for (const a of Object.values(d.assets)) if (a.type === 'font') S.doc.assets[a.id] = a; await placeSvg(s, 'x', { x: 500, y: 400 }); await imagesReady(); const L = []; walk(S.doc.children, n => { if (n.type === 'text') L.push(n.text.ruby ? n.text.ruby.length : 0, n.text.vertical ? 1 : 0); }); const r = [L.filter((_, i) => i % 2 === 0).reduce((a, b) => a + b), L.filter((_, i) => i % 2).reduce((a, b) => a + b)]; loadDoc(d); await K.ready(); return r; }); R.eq('SVG を読み戻すと、ルビ 8 か所と縦書き 6 つが残る', back, [8, 6]);
    const f = await save(p, 'vertical.pdf', async () => { const r = await buildVectorPDF({ ab: artboards()[0].id, scope: 'ab', scale: 2, q: 95 }); window.__r = { why: r.reasons, err: [...r.errors] }; return K.b64(r.blob); }), png = pdfPng(f, 1); R.eq('形を取れない文字はない', await p.ev(() => window.__r.err), []);
    if (png) {
      const d = await p.ev(async u => { const c = window.__p = await K.draw(u, 1000, 800); return K.diff(window.__a, c, 70); }, 'data:image/png;base64,' + readB64(png)); R.is('PDF', d.n < 1, d);
      // 図形の中の文字の高さ（黒い画素のある範囲）
      R.near('PDF でも、図形の中の文字の高さが同じ', ...await p.ev(() => [window.__p, window.__a].map(c => { const D = c.getContext('2d').getImageData(385, 422, 90, 196).data; let a = 1e9, b = 0; for (let i = 0; i < D.length; i += 4) if (D[i] < 90) { const y = i / 4 / 90 | 0; a = Math.min(a, y); b = Math.max(b, y); } return [a, b]; })), 1.5);
    }
    await p.ev(async () => { select(artboards()[0].children.filter(n => n.type === 'text' || n.type === 'group').map(n => n.id)); await outlineText(); await __wait(100); }); const o = await p.ev(() => { let t = 0; walk(S.doc.children, n => { if (n.type === 'text') t++; }); return { t, d: K.diff(window.__a, K.art(), 70) }; }); R.is('アウトライン化しても同じ見た目', o.t === 0 && o.d.n < 1.2, o); await p.key('Ctrl+Z');
    const mx = await p.ev(() => moxionPlan(artboards()[0], false).layers.map(l => l.kind)); R.is('Moxion へは画像にして渡す', !mx.includes('text'), mx);
  },
};
