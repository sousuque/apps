// 整列の基準・等間隔スナップ・星のつまみ・ピクセルグリッド・裁ち落とし・パネルの並べ替え・テンプレートの印
import { ready, at, menu, wait } from '../lib.mjs';

const xs = p => p.ev(() => artboards()[0].children.map(n => Math.round(bounds(n).x * 10) / 10));
const three = p => p.ev(() => { artboards()[0].children = []; reindex(); S.set.alignTo = 'sel'; S.key = null; const L = [[100, 100, 60, 60], [300, 200, 100, 50], [520, 350, 80, 80]].map(([x, y, w, h]) => K.add('rect', { x, y, w, h })); select(L); commit('t'); S.hist[S.hi].sel = [...L]; fitAll(); return L; });

export default {
  '整列の基準：選択範囲・アートボード・キーオブジェクト': async (R, open) => {
    const p = await ready(open); let L = await three(p);
    await p.key('Alt+A'); R.eq('選択範囲（今までどおり）', await xs(p), [100, 100, 100]);
    await three(p); await p.ev(() => { const s = $$('#propsBody select').find(s => [...s.options].some(o => o.value === 'key')); s.value = 'ab'; s.dispatchEvent(new Event('change')); });
    await p.key('Alt+D'); R.eq('アートボードの右端に、1 つずつそろう', await xs(p), [740, 700, 720]);
    await p.key('Ctrl+Z'); await p.key('Alt+Shift+H'); R.eq('アートボードの端から端まで、等間隔', await xs(p), [0, 340, 720]);
    // キーオブジェクト：選んだものの 1 つをもう一度クリックする
    L = await three(p); await p.ev(() => setAlignTo('key')); await p.click(...await at(p, 350, 225));
    R.is('クリックで、選択を保ったままキーになる', await p.ev(id => S.key === id && S.sel.length === 3, L[1])); await wait(60); await p.shot('align-key');
    await p.key('Alt+A'); R.eq('キーは動かず、ほかが左端にそろう', await xs(p), [300, 300, 300]);
    await p.key('Ctrl+Z'); await p.fill('#propsBody [data-k="aligngap"]', '24'); await p.key('Alt+Shift+H'); R.eq('決めた間隔で、キーの両側に並ぶ', await xs(p), [300 - 24 - 60, 300, 300 + 100 + 24]);
    await p.ev(() => { S.key = null; select([artboards()[0].children[0].id]); }); await p.key('Alt+H'); R.eq('1 つだけなら、いつもアートボードの中央', (await xs(p))[0], 370);
  },
  '等間隔へのスナップを、線と数値で示す': async (R, open) => {
    const p = await ready(open); await p.ev(() => { fitAll(); for (const [x, y] of [[100, 200], [220, 210]]) K.add('rect', { x, y, w: 80, h: 80 }); K.add('rect', { x: 520, y: 203, w: 80, h: 80 }); });
    // 2 つの間隔は 40。3 つ目を 340 の近くへ運ぶ
    let marks; await p.drag(await at(p, 560, 243), await at(p, 383, 245), { hold: async q => { marks = await q.ev(() => SNAPLINES.filter(l => l.gap).map(l => [l.axis, Math.round(l.a), Math.round(l.b), l.text])); await q.shot('gap-snap'); } });
    R.near('40 px の間隔にそろう', (await xs(p))[2], 340, .01); R.eq('同じ間隔の区間と長さを示す', marks, [['x', 180, 220, '40 px'], ['x', 300, 340, '40 px']]);
    await p.ev(() => { artboards()[0].children[2].x = 500; artboards()[0].children[1].y = 420; commit('m'); }); await p.drag(await at(p, 260, 460), await at(p, 343, 262)); R.near('左右の真ん中にもそろう', (await xs(p))[1], (180 + 500 - 80) / 2, .01);
    await p.ev(() => { S.set.snapObj = false; }); await p.drag(await at(p, 340, 262), await at(p, 336, 330)); R.is('オブジェクトへのスナップを切ると、そろわない', Math.abs((await xs(p))[1] - 296) <= 1, await xs(p)); await p.ev(() => { S.set.snapObj = true; });
  },
  '星と多角形のつまみ': async (R, open) => {
    const p = await ready(open); await p.ev(() => { fitAll(); K.add('star', { x: 250, y: 150, w: 300, h: 300, rotation: 0 }); }); await wait(60); await p.shot('star-handles');
    const h = k => p.ev(k => { const q = shapeHandles().find(h => h.k === k), r = stage.getBoundingClientRect(); return [q.p.x + r.left, q.p.y + r.top]; }, k);
    const c = await p.ev(() => { const n = K.sel(), { b } = starRaw(n), q = toDoc(n, -b.x / b.w * n.w, -b.y / b.h * n.h); return K.at(q.x, q.y); }), a = await h('inner');
    await p.drag(a, [c[0] + (a[0] - c[0]) * .5, c[1] + (a[1] - c[1]) * .5]); R.near('内径のつまみを半分まで引く', await p.ev(() => K.sel().inner), .25, .02); R.eq('履歴の名前', await p.ev(() => S.hist[S.hi].label), '内径を変更');
    const q = await h('count'), ang = 2 * Math.PI / 9 - Math.PI / 2; await p.drag(q, [c[0] + Math.cos(ang) * 120, c[1] + Math.sin(ang) * 120]); R.eq('頂点の数のつまみを回す', await p.ev(() => K.sel().points), 9);
    await p.key('Ctrl+Z'); R.eq('取り消し', await p.ev(() => K.sel().points), 5);
    await p.ev(() => { K.add('polygon', { x: 250, y: 150, w: 300, h: 260, sides: 6, rotation: 30, flipX: true }); }); const m = await h('count');
    R.is('回転・反転した多角形でも、つまみが頂点の向きにある', await p.ev((x, y) => { const n = K.sel(), r = stage.getBoundingClientRect(), l = toLocal(n, s2d(x - r.left, y - r.top)), P = polyPts(n)[1]; return Math.abs((l.x - 150) / (P.x - 150) - .8) < .05; }, ...m));
    R.is('線幅などのツールでは出ない', await p.ev(() => { setTool('direct'); const n = shapeHandles().length; setTool('select'); return n === 0; }));
  },
  'ピクセルグリッドが 800% 以上で、画素の境目に出る': async (R, open) => {
    const p = await ready(open, { w: 60, h: 40 });
    const g = z => p.ev(z => { S.view = { z, x: 40, y: 40 }; S.sel = []; artboards()[0].fills = [solid('#ffffff')]; render(true); const d = ctx.getImageData(42, 40 + 5 * z + (z >> 1), z * 20, 1).data, L = []; for (let x = 0; x < z * 20; x++) if (d[x * 4] < 250) L.push(x + 2); return L; }, z);
    const a = await g(8), b = await g(7), c = await g(16);
    R.is('800% で、8 px ごとに出る', a.length === 20 && a.every((x, i) => x === (i + 1) * 8), a.slice(0, 5)); R.eq('700% では出ない', b, []); R.is('1600% で、16 px ごと', c.length === 20 && c.every((x, i) => x === (i + 1) * 16), c.slice(0, 5)); await p.shot('pixel-grid');
    R.is('書き出しには出ない', await p.ev(() => K.px(K.art(8), 8, 60).join() === '255,255,255,255'));
  },
  '裁ち落としとセーフエリア': async (R, open) => {
    const p = await ready(open, { w: 910, h: 550, d: { unit: 'mm', dpi: 254 } }); await p.ev(() => { fitAll(); K.add('rect', { x: -60, y: 100, w: 200, h: 200, fills: [solid('#c33366')] }); artboards()[0].fills = [solid('#ffd43b')]; select([]); commit('x'); });
    const px = (x, y) => p.ev((x, y) => { render(false); const q = d2s(x, y); return [...ctx.getImageData(Math.round(q.x), Math.round(q.y), 1, 1).data].slice(0, 3); }, x, y);
    R.eq('はじめは、紙の外は出ない', await px(-20, 200), [216, 219, 224]);
    R.is('表示 > 裁ち落とし・セーフエリア', await menu(p, '表示', '裁ち落とし・セーフエリア')); R.near('印刷の作品は 3 mm ずつ', await p.ev(() => [bleedOf(), safeOf(artboards()[0])]), [30, 30], 1e-6);
    R.eq('裁ち落としの中では、紙からはみ出した絵と地の色が見える', [await px(-20, 200), await px(-20, 50)], [[195, 51, 102], [255, 212, 59]]); R.eq('裁ち落としの外は出ない', await px(-40, 200), [216, 219, 224]);
    await p.ev(() => fitRect({ x: -40, y: -40, w: 990, h: 630 })); await wait(60); await p.shot('bleed');
    await p.fill('#propsBody [data-k="bleed"]', '5'); R.near('幅を数値で変える', await p.ev(() => S.doc.bleed), 50, .01); await p.key('Ctrl+Z'); R.near('取り消しで元の値に戻る', await p.ev(() => bleedOf()), 30, 1e-6); await p.key('Ctrl+Shift+Z');
    R.is('書き出しは、紙の大きさのまま', await p.ev(() => { const c = K.art(); return c.width === 910 && K.px(c, 5, 50).join() === '255,212,59,255'; })); R.is('ファイルに残る', await p.ev(async () => (await readAtelia(await buildAtelia())).bleed === 50)); await p.ev(() => CMDS.bleed.run());
  },
  'パネルを並べ替える': async (R, open) => {
    const p = await ready(open), ord = () => p.ev(() => $$('.pnl').map(x => x.dataset.p)); await p.ev(() => $$('.pnl').forEach(x => x.classList.add('closed')));
    const o = await ord(), h = k => p.center(`.pnl[data-p="${k}"] .pnl-h`), top = await h('props'); await p.drag(await h('layers'), [top[0], top[1] - 8], { steps: 20 }); R.eq('見出しのドラッグで、いちばん上へ', (await ord())[0], 'layers');
    R.is('ドラッグでは開閉しない', await p.ev(() => $('.pnl[data-p=layers]').classList.contains('closed'))); await p.shot('panels'); await wait(100);
    await p.click('.pnl[data-p="layers"] .pnl-h'); R.is('クリックは、今までどおり開閉', await p.ev(() => !$('.pnl[data-p=layers]').classList.contains('closed'))); await p.key('Alt+ArrowDown'); R.eq('Alt + ↓ でも動く', (await ord()).slice(0, 2), ['props', 'layers']);
    const now = await ord(); await p.goto('/atelia/'); R.eq('読み込み直しても、並びを覚えている', await ord(), now); await p.ev(() => CMDS.panelReset.run()); R.eq('元の並びに戻す', await ord(), o);
  },
  'テンプレートの印とロゴの配置例': async (R, open) => {
    const p = await ready(open, { doc: false }); await p.until(() => $$('#tplList .tpl').length >= 18); R.is('ロゴのテンプレートが 3 つ', await p.ev(() => TEMPLATES.filter(t => t.cat === 'ロゴ').length === 3 && $$('#tplCats .chip').some(c => c.textContent === 'ロゴ')));
    for (const i of [15, 16, 17]) { await p.ev(async i => { loadDoc(buildTplDoc(TEMPLATES[i]), { fresh: true }); await K.ready(); }, i); await wait(150); await p.shot('tpl-logo-' + i); }
    await p.ev(async () => { loadDoc(buildTplDoc(TEMPLATES[8]), { fresh: true }); await K.ready(); }); await wait(100); await p.shot('tpl-slots');
    const n = await p.ev(() => slotNodes().map(n => n.slot)); R.is('文字と写真の場所に印がある', n.includes('text') && n.includes('image'), n); R.is('書き出しには出ない', await p.ev(() => { const a = K.art(); slotNodes().forEach(n => delete n.slot); return K.diff(a, K.art()).max === 0; }));
    await p.ev(async () => { loadDoc(buildTplDoc(TEMPLATES[8]), { fresh: true }); await K.ready(); }); await p.ev(() => $$('.slots button').find(b => b.textContent.includes('休日')).click()); await wait(60);
    R.is('一覧から押すと、文字の入力が始まる', await p.ev(() => !!S.editing)); await p.key('Ctrl+A'); await p.type('旅の記録'); await p.key('Escape'); R.is('直した文字の印は外れる', await p.ev(() => !K.sel().slot && slotNodes().length > 0));
    await p.ev(() => { K.add('text', { x: 10, y: 10 }, { content: 'x', size: 20 }); }); R.is('自分で印を付ける', await menu(p, 'オブジェクト', '差し替える要素の印を付ける') && await p.ev(() => K.sel().slot === 'text'));
  },
};
