// 文字：文字ごとの書式・カーニング・ベースライン・均等揃え・段落の間隔・大文字小文字
import { ready, at, menu, save, pdfPng, readB64, wait } from '../lib.mjs';

const T = (p, o, t) => p.ev((o, t) => K.add('text', o, t), o, t);
const sel = (p, a, b) => p.ev((a, b) => { ta.focus(); setTsel(a, b); }, a, b);
const runs = p => p.ev(() => (N(S.sel[0]).text.runs || []).map(r => ({ ...r })));

export default {
  '書式のない文字と、同じ書式を区間に分けた文字の見た目が同じ': async (R, open) => {
    const p = await ready(open, { w: 900, h: 700 });
    const r = await p.ev(() => {
      const out = {}, base = { font: 'Zen Kaku Gothic New', weight: 500 };
      const cases = { 横書き: { content: '横書きの文字 ABC def\n二行目、です。', size: 40 }, 枠つき: { content: '枠で折り返す文章です。English words も wrap する、句読点。もう少し続く。', size: 28, autoW: false }, 字間: { content: 'Tracking 字間', size: 40, tracking: 120, underline: true }, 右揃え: { content: '右に\n揃える行です', size: 40, align: 'right', strike: true }, 縦書き: { content: '縦書き、テスト。12ー「A」\n二列目 abc', size: 34, vertical: true, underline: true }, 縦の枠: { content: '枠つきの縦書きは高さで折り返す', size: 30, vertical: true, autoW: false, align: 'center' } };
      for (const [k, t] of Object.entries(cases)) {
        const mk = runs => { const n = mkNode('text', { x: 40, y: 40, w: 300, h: 260 }); Object.assign(n.text, t); n.strokes = [mkStroke('#cc0044', 3, { align: 'outside' })]; if (runs) n.text.runs = runs; const L = layoutText(n); if (n.text.vertical || n.text.autoW) n.w = L.w; n.h = L.h; return n; };
        const len = t.content.length, a = mk(), b = mk([{ n: 3 }, { n: 4, color: '#16181d' }, { n: len - 7 }]);
        const im = n => K.image(900, 400, x => { x.fillStyle = '#fff'; x.fillRect(0, 0, 900, 400); drawNode(x, n, { editor: false }); });
        out[k] = { d: K.diff(im(a), im(b), 90), w: Math.abs(a.w - b.w), h: Math.abs(a.h - b.h), lines: JSON.stringify(layoutText(a).lines) === JSON.stringify(layoutText(b).lines) };
      }
      return out;
    });
    for (const [k, v] of Object.entries(r)) R.is(`${k}：形・折り返し・大きさ`, v.d.n < .35 && v.w < .5 && v.h < .01 && v.lines, v);
  },
  '入力しながら、選んだ文字だけの書式を変える': async (R, open) => {
    const p = await ready(open); await p.ev(() => fitAll()); const id = await T(p, { x: 100, y: 100 }, { content: 'あいうABC漢字', size: 60 });
    await p.dbl(...await at(p, 200, 140)); R.is('ダブルクリックで入力', await p.ev(() => S.editing && document.activeElement === ta));
    await sel(p, 3, 6); R.is('選んだ文字の数を出す', await p.until(() => /3 文字を選択中/.test($('#propsBody').textContent)));
    await p.fill('#propsBody [data-k="fsize"]', '90'); let r = await runs(p); R.eq('選んだ 3 文字だけ 1.5 倍', r, [{ n: 3 }, { n: 3, k: 1.5 }, { n: 2 }]);
    R.is('入力が続き、範囲も残る', await p.ev(() => S.editing && document.activeElement === ta && ta.selectionStart === 3 && ta.selectionEnd === 6)); await p.shot('rich-1');
    await p.key('Ctrl+B'); await p.key('Ctrl+I'); r = await runs(p); R.is('Ctrl+B と Ctrl+I が、選んだ文字に付く', r[1].weight === 700 && r[1].italic === true, r);
    // 色
    await p.click('#propsBody .fl .sw'); await p.fill('.pop input[aria-label="カラーコード"]', 'e60012'); await p.key('Escape'); await wait(50); r = await runs(p); R.eq('文字の色', r[1].color, '#e60012');
    R.is('色を選んだあとも入力が続く', await p.ev(() => S.editing && document.activeElement === ta), await p.ev(() => document.activeElement.outerHTML.slice(0, 100)));
    // 間に打ち込むと、前の文字の書式を引き継ぐ
    await sel(p, 6, 6); await p.type('D'); r = await runs(p); R.is('打った文字は、前の文字の書式になる', r[1].n === 4 && await p.ev(() => N(S.editing).text.content) === 'あいうABCD漢字', r);
    await sel(p, 0, 0); await p.type('頭'); r = await runs(p); R.eq('頭に足しても、ほかの書式はずれない', r.map(x => x.n), [4, 4, 2]);
    await p.shot('rich-2');
    // カーニングとベースライン
    await sel(p, 2, 2); await p.key('Alt+ArrowRight'); await p.key('Alt+ArrowRight'); r = await runs(p); R.eq('Alt + → で、前の文字との間が広がる', r.find(x => x.kern), { n: 1, kern: 40 });
    await sel(p, 4, 8); await p.key('Alt+Shift+ArrowUp'); r = await runs(p); R.near('Alt + Shift + ↑ でベースラインが上がる', r.find(x => x.up).up * 60, 2, 1e-6);
    await p.fill('#propsBody [data-k="up"]', '20'); R.near('ベースラインを数値で', (await runs(p)).find(x => x.up).up * 60, 20, 1e-6);
    // 矢印とクリック
    await sel(p, 0, 0); await p.key('ArrowRight'); R.eq('→ で 1 文字進む', await p.ev(() => ta.selectionStart), 1); await p.key('End'); R.eq('End で行末', await p.ev(() => ta.selectionStart), 10);
    const c = await p.ev(() => { const n = N(S.editing), r = caretRows(n)[0], q = r.stops[4], r2 = r.stops[7], f = s => { const d = toDoc(n, s.p + 4, (r.a + r.b) / 2); return K.at(d.x, d.y); }; return [f(q), f(r2)]; });
    await p.click(...c[0]); R.eq('クリックした所にカーソル', await p.ev(() => ta.selectionStart), 4); await wait(500); await p.drag(c[0], c[1]); R.eq('ドラッグで範囲', await p.ev(() => [ta.selectionStart, ta.selectionEnd]), [4, 7]);
    // 取り消し：書式の変更は、入力を続けたまま戻る
    const n0 = JSON.stringify(await runs(p)); await p.key('Ctrl+B'); R.is('Ctrl+B で太字を外す', JSON.stringify(await runs(p)) !== n0); await p.key('Ctrl+Z'); R.is('Ctrl+Z で書式だけ戻り、入力は続く', JSON.stringify(await runs(p)) === n0 && await p.ev(() => !!S.editing), await runs(p));
    // メニュー
    await sel(p, 4, 8); R.is('書式 > 大文字と小文字の変更', await menu(p, '書式', '大文字と小文字の変更', 'すべて小文字')); R.eq('選んだ文字だけ小文字', await p.ev(() => N(S.sel[0]).text.content), '頭あいうabcd漢字'); R.is('メニューのあとも入力が続く', await p.ev(() => !!S.editing && ta.selectionStart === 4));
    await p.key('Escape'); R.is('Esc で終わり、書式は残る', await p.ev(() => !S.editing && N(S.sel[0]).text.runs.length > 2)); await p.shot('rich-3');
    await p.key('Ctrl+Z'); await p.key('Ctrl+Shift+Z'); R.is('取り消しとやり直しで同じ書式', (await runs(p)).length > 2);
    // 全体を変えるとそろう
    await p.fill('#propsBody [data-k="fsize"]', '50'); R.is('全体のサイズを変えると、文字ごとのサイズは消える', !(await runs(p)).some(r => r.k), await runs(p));
    await p.ev(() => $$('#propsBody .link').find(b => b.textContent === '文字ごとの書式を消す').click()); R.eq('文字ごとの書式を消す', await p.ev(() => N(S.sel[0]).text.runs ?? null), null);
  },
  '均等揃えと段落の間隔': async (R, open) => {
    const p = await ready(open); await T(p, { x: 50, y: 50, w: 400 }, { content: '均等に揃える文章です。行の端がきれいにそろうと、読みやすく見えます。English words も混ざります。\n二つ目の段落です。', size: 26, autoW: false });
    await p.key('Ctrl+Shift+J'); const J = await p.ev(() => layoutText(K.sel()).rows.map(r => ({ end: r.segs[r.segs.length - 1].x + r.segs[r.segs.length - 1].w, last: r.last }))); R.is('最終行の前まで、右端がそろう', J.filter(r => !r.last).length >= 2 && J.filter(r => !r.last).every(r => Math.abs(r.end - 400) < .5) && J.filter(r => r.last).every(r => r.end < 395), J);
    await p.shot('justify'); await p.key('Ctrl+Shift+F'); R.is('両端揃えは、最終行もそろう', await p.ev(() => layoutText(K.sel()).rows.every(r => { const q = r.segs[r.segs.length - 1]; return Math.abs(q.x + q.w - 400) < .5; })));
    await p.key('Ctrl+Alt+L'); const h0 = await p.ev(() => K.sel().h); await p.fill('#propsBody [data-k="tbefore"]', '20'); await p.fill('#propsBody [data-k="tafter"]', '10'); R.near('段落の前 20 + 後 10 だけ高くなる', await p.ev(() => K.sel().h) - h0, 30, .01);
    await p.ev(() => { select([]); }); await T(p, { x: 550, y: 50, h: 300 }, { content: '縦書きの均等揃えも列の下までそろえる。次の列。', size: 30, vertical: true, autoW: false, align: 'justify' }); await p.shot('justify-v');
    R.is('縦書きも、列の下がそろう', await p.ev(() => layoutText(K.sel()).cols.slice(0, -1).every(c => Math.abs(c.y + c.len - 300) < .5)));
    // 入力中も同じ見た目
    await p.key('Enter'); await wait(60); await sel(p, 2, 6); await p.shot('justify-edit'); await p.key('Escape');
  },
  '画面・SVG・PDF・アウトライン・拡大で同じ見た目': async (R, open) => {
    const p = await ready(open, { w: 900, h: 760 });
    await p.ev(() => {
      const run = (id, L) => { const n = N(id); n.text.runs = L; tidyRuns(n.text); fitText(n); return n; };
      const a = run(K.add('text', { x: 30, y: 30 }, { content: '大小と色の Mix 文字', size: 50, weight: 500 }), [{ n: 2, k: 1.6, color: '#e60012' }, { n: 3, underline: true }, { n: 2, up: .3, k: .6 }, { n: 4, weight: 700, italic: true, color: '#1f6fd1' }, { n: 3, strike: true, kern: 200 }]); a.strokes = [mkStroke('#ffcc00', 3, { align: 'outside' })];
      const b = run(K.add('text', { x: 30, y: 170, rotation: 6, skewX: -10 }, { content: 'グラデーションの字', size: 50, weight: 700 }), [{ n: 3 }, { n: 4, k: 1.4 }, { n: 2, color: '#111111' }]); b.fills = [lin([[0, '#ff7a00'], [1, '#a0009a']], 0)];
      const c = run(K.add('text', { x: 700, y: 30 }, { content: '縦書き「大」小12、終', size: 40, vertical: true, weight: 700 }), [{ n: 2, color: '#e60012' }, { n: 3, k: 1.7 }, { n: 2, underline: true }, { n: 4, up: .2 }]); c.fills = [lin([[0, '#1f6fd1'], [1, '#22aa66']], 90)];
      K.add('text', { x: 30, y: 300, w: 380 }, { content: '均等揃えの段落です。行の終わりがそろうように、文字の間を少しずつ広げます。\n次の段落。', size: 24, autoW: false, align: 'justify', before: .5 });
      const e = N(K.add('path', { x: 60, y: 520, w: 500, h: 120, vb: [500, 120], d: 'M0 120C120 -20 380 -20 500 120', rule: 'nonzero' })); startPathText({ n: e, si: 0, frac: .02 }); const n = N(S.editing); n.text.content = 'パスに沿う大きい文字と色'; n.text.size = 34; n.text.runs = [{ n: 2 }, { n: 4, color: '#e60012' }, { n: 3, k: 1.5, underline: true }, { n: 3, up: .3 }]; S.editNew = false; finishTextEdit(); fitPathText(n);
      artboards()[0].fills = [solid('#ffffff')]; select([]); commit('x'); fitAll();
    });
    await wait(150); await p.shot('rich-all');
    const s = await p.ev(async () => { const s = await K.svg(); return { s, d: K.diff(K.art(), await K.svgCanvas(s), 70) }; }); R.is('SVG', s.d.n < 1, s.d);
    const f = await save(p, 'rich.pdf', async () => { const r = await buildVectorPDF({ ab: artboards()[0].id, scope: 'ab', scale: 2, q: 95 }); window.__r = [r.reasons, [...r.errors]]; return K.b64(r.blob); }), png = pdfPng(f, 1);
    R.eq('PDF の文字はすべてアウトライン（画像にしない）', await p.ev(() => window.__r), [{}, []]);
    if (png) R.is('PDF の絵', true, await p.ev(async u => K.diff(K.art(), await K.draw(u, 900, 760), 70), 'data:image/png;base64,' + readB64(png)));
    const back = await p.ev(async s => { const a = K.art(); await newDocFromSvg(s, 'b'); await K.ready(); const L = []; walk(S.doc.children, n => { if (n.type === 'text') L.push([n.text.content, (n.text.runs || []).length, n.text.align, !!n.sub]); }); return { d: K.diff(a, K.art(), 70), L }; }, s.s);
    R.is('SVG を読み直すと、書式のある文字に戻る', back.d.n < 1 && back.L.length === 5 && back.L.filter(x => x[1] > 1).length === 4 && back.L.some(x => x[2] === 'justify') && back.L.some(x => x[3]), back);
    await p.ev(async () => { await K.ready(); });
    // アウトライン化（書体は通信で取る）
    const o = await p.ev(async () => { const a = K.art(); select(artboards()[0].children.filter(n => n.type === 'text').map(n => n.id)); await outlineText(); const kinds = []; walk(artboards()[0].children, n => kinds.push(n.type)); return { left: kinds.filter(k => k === 'text').length, toast: K.toast() }; });
    R.eq('アウトラインを作成で、すべてパスになる', o.left, 0); await p.ev(() => fitAll()); await wait(100); await p.shot('rich-outline');
  },
  '拡大・複製・貼り付け・検索と置換・縦横の切り替え・ファイルで、書式が残る': async (R, open) => {
    const p = await ready(open); const id = await T(p, { x: 50, y: 50 }, { content: 'aXbXc', size: 40 }); await p.ev(id => { const n = N(id); n.text.runs = [{ n: 1 }, { n: 1, color: '#e60012', k: 2 }, { n: 1 }, { n: 1, color: '#1f6fd1' }, { n: 1 }]; fitText(n); commit('r'); }, id);
    R.is('拡大しても、倍率と色はそのまま', await p.ev(id => { const n = clone(N(id)), w = n.w; scaleAbout(n, 2, 2, { x: 0, y: 0 }); return Math.abs(n.w - w * 2) < 1 && n.text.runs[1].k === 2; }, id));
    await p.ev(() => { copySel(); pasteText(S.clip); }); R.eq('コピーと貼り付け', (await runs(p)).length, 5);
    await p.ev(() => { undo(); select([artboards()[0].children[0].id]); }); await p.key('Ctrl+F'); await p.fill('.find input[aria-label="探す文字"]', 'X'); await p.fill('.find input[aria-label="置き換える文字"]', '長い'); await p.ev(() => $$('.find .btn').find(b => b.textContent === 'すべて置き換える').click()); await wait(50);
    R.eq('すべて置き換えても、色は 1 つずつ残る', await p.ev(() => { const t = artboards()[0].children[0].text; return [t.content, t.runs.map(r => [r.n, r.color || ''])]; }), ['a長いb長いc', [[1, ''], [2, '#e60012'], [1, ''], [2, '#1f6fd1'], [1, '']]]); await p.ev(() => closeFind());
    await p.ev(() => { select([artboards()[0].children[0].id]); setDirection(selNodes(), true); }); R.eq('縦書きにしても残る', (await runs(p)).length, 5); await p.shot('rich-v');
    R.is('.atelia に残る', await p.ev(async () => { const d = await readAtelia(await buildAtelia()); return d.children[0].children[0].text.runs.length === 5; }));
    R.is('色の置き換えが、文字の色に届く', await p.ev(() => allColors().some(c => c[0] === '#1f6fd1')));
    R.is('グラフィックスタイルを当てると、文字ごとの色は消えて大きさは残る', await p.ev(() => { applyStyle(BUILTIN_STYLES[0]); const r = K.sel().text.runs; return r.some(x => x.k) && !r.some(x => x.color); }));
  },
};
