// テキストの折り返しと縦書き
import { ready, reopen, press, spot, menubar, wait } from './lib.mjs';
export default {
  async '折り返し'(R, open) {
    const p = await ready(open); await p.ev(() => T.fresh());
    const lay = (s, o = {}) => p.ev((s, o) => { const l = newLayer('text', { text: { s, size: P(40), wrapOn: true, bw: P(200), ...o } }), T0 = l.text; return wrapLines(T0.s, fontCss(T0, 40), 0, T0.bw.v[0]); }, s, o);
    R.eq('日本語は 1 文字ずつ', await lay('あいうえおかきくけこ'), ['あいうえお', 'かきくけこ']);
    R.eq('行の頭に「。」を置かない', await lay('あいうえお。かき'), ['あいうえお。', 'かき']);
    R.eq('小さい「っ」と長音も', await lay('あいうえおっーか'), ['あいうえおっー', 'か']);
    R.eq('改行と空の行', await lay('あ\n\nい'), ['あ', '', 'い']);
    const en = await lay('Hello wide world of motion'); R.is('英単語は途中で切らない', en.join(' ') === 'Hello wide world of motion' && en.length > 1, en);
    const long = await lay('ABCDEFGHIJKLMNOPQRSTUVWXYZ'); R.is('収まらない単語だけ切る', long.length > 2 && long.join('') === 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', long);
    R.eq('絵文字を割らない', await lay('ああああ👨‍👩‍👧か゛'), ['ああああ', '👨‍👩‍👧か゛']);
    const r = await p.ev(async () => { const l = addLayer('text', { text: { s: 'あいうえおかきくけこさし', size: P(40), wrapOn: true, bw: P(200) } }); await allFonts(); const out = {}; for (const al of ['left', 'center', 'right']) { l.text.align = al; touch(); out[al] = [geo(l, 0).b, T.ink(await T.pix(0))]; } return out; });
    R.eq('枠は決めた幅', [r.left[0], r.center[0][0], r.right[0][0]], [[0, -78, 200, 156], -100, -200]);
    R.is('枠の中に収まる', [['left', 320], ['center', 220], ['right', 120]].every(([k, x]) => r[k][1].x0 >= x - 1 && r[k][1].x1 <= x + 201), r);
    // 幅のキー、文字ごとの動き（行）、グラデーション
    const a = await p.ev(async () => { const l = selected()[0]; l.text.align = 'left'; l.text.bw = { v: [200], k: [{ t: 0, v: [200], o: [1 / 3, 1 / 3], i: [2 / 3, 2 / 3], h: 0 }, { t: 20, v: [400], o: [1 / 3, 1 / 3], i: [2 / 3, 2 / 3], h: 0 }] }; touch(); const n = f => Math.round(geo(l, f).b[3] / 52), A = [n(0), n(10), n(20)]; l.ta = Object.assign(newTa(), { unit: 'line', prog: P(50), ov: P(0), xy: P(0, 0) }); touch(); const d = await T.pix(0); return [A, T.ink(d), frameKey(comp(), 0, 1) !== frameKey(comp(), 10, 1)]; });
    R.eq('幅にキーを打てる', a[0], [3, 2, 2]); R.is('行ごとに出る（折り返した行）', a[1].y1 < 210 && a[2], a);
  },
  async '折り返しの操作'(R, open) {
    const p = await ready(open); await p.ev(() => T.fresh());
    await p.key('X'); await p.drag(await spot(p, 100, 100), await spot(p, 400, 260), { hold: () => p.shot('text-drag') }); await p.type('ドラッグした幅で折り返す文章をここに書く'); await p.ev(() => T.idle());
    const l = await p.ev(() => { const l = comp().layers[0]; return [l.text.wrapOn, l.text.bw.v[0], l.tr.pos.v, l.text.s, geo(l, 0).b[2]]; }); R.is('ドラッグで折り返す枠になる', l[0] && Math.abs(l[1] - 300) < 2 && Math.abs(l[2][0] - 250) < 2 && Math.abs(l[2][1] - 180) < 2 && l[3].startsWith('ドラッグ') && l[4] === l[1], l);
    await p.key('Escape'); await p.shot('text-wrap');
    await press(p, '折り返す'); R.eq('切れる', await p.ev(() => comp().layers[0].text.wrapOn), false); await press(p, '折り返す'); R.eq('入れ直すと前の幅', await p.ev(() => comp().layers[0].text.bw.v[0]), l[1]);
    await p.key('X'); await p.click(...await spot(p, 320, 300)); await p.type('点'); await p.key('Escape'); R.eq('クリックでは折り返さない', await p.ev(() => [comp().layers.length, !!comp().layers[0].text.wrapOn]), [2, false]);
    await press(p, '折り返す'); const w = await p.ev(() => { const l = comp().layers[0]; return [l.text.bw.v[0], geo(l, 0).b[3] / 156]; }); R.is('使い始めても行が変わらない', w[1] === 1, w);
  },
  async '縦書き'(R, open) {
    const p = await ready(open); await p.ev(() => T.fresh({ w: 600, h: 600 }));
    const r = await p.ev(async () => {
      const l = addLayer('text', { text: { vert: true, s: '縦書き\n二列目「12」ー。', size: P(50), lead: P(140), align: 'left' }, tr: { pos: P(300, 100) } }); await allFonts();
      const V = vertical(l.text, fontCss(l.text, 50), 50, 0, 70, 1 / 0), k = q => V.cols.flatMap(c => c.u).find(u => u.s === q); return { cols: V.cols.map(c => [c.x, c.u.map(u => u.s)]), b: geo(l, 0).b, tcy: k('12').k, dash: k('ー').a, kagi: k('「').a, maru: [k('。').dx, k('。').dy], ink: T.ink(await T.pix(0)) };
    });
    R.eq('列は右から左へ。数字は 1 マス', r.cols, [[35, ['縦', '書', 'き']], [-35, ['二', '列', '目', '「', '12', '」', 'ー', '。']]]);
    R.eq('枠', r.b, [-70, 0, 140, 400]); R.is('縦中横・回す字・句読点', r.tcy === 'tcy' && r.dash > 1.5 && r.kagi > 1.5 && Math.abs(r.maru[0] - 27.5) < .01 && Math.abs(r.maru[1] + 27.5) < .01, r);
    R.is('絵が枠の中にある', r.ink.x0 >= 228 && r.ink.x1 <= 372 && r.ink.y0 >= 98 && r.ink.y1 <= 502, r.ink); await p.ev(() => T.idle()); await p.shot('text-vert');
    const al = await p.ev(() => ['left', 'center', 'right'].map(a => { const l = selected()[0]; l.text.align = a; return geo(l, 0).b[1]; })); R.eq('上・中央・下', al, [0, -200, -400]);
    const w = await p.ev(async () => { const l = selected()[0], T0 = l.text; T0.align = 'left'; T0.s = 'あいうえおかき、くけこ Moxion 2026年3月'; T0.wrapOn = true; T0.bw = P(200); touch(); const V = vertical(T0, fontCss(T0, 50), 50, 0, 70, 200); return [V.cols.map(c => c.u.map(u => u.s).join('')), geo(l, 0).b, T.ink(await T.pix(0))]; });
    R.is('折り返し', w[0][0] === 'あいうえ' && w[0].join('').replace(/ /g, '') === 'あいうえおかき、くけこMoxion2026年3月' && !w[0].some(c => c[0] === '、') && w[1][3] === 200, w);
    // 文字ごとの動き・縁取り・グラデーション
    const g = await p.ev(async () => {
      const l = selected()[0], T0 = l.text; Object.assign(T0, { s: '■■■■', wrapOn: false, fill: P(255, 0, 0) }); setGrad(T0, 'lin'); T0.gc = P(0, 255, 0, 0, 100, 100, 0, 0, 255, 100); T0.gs = P(50, 0); T0.ge = P(50, 100); touch();
      const d = await T.pix(0), top = T.at(d, 300, 125), bot = T.at(d, 300, 275);
      T0.s = '「「「「'; touch(); const e = await T.pix(0), hue = [0, 1, 2, 3].map(i => { const k = T.ink({ width: 600, height: 600, data: e.data }, (r, g, b) => r + b > 120); return k; })[0], rows = []; for (let y = hue.y0; y <= hue.y1; y++) for (let x = hue.x0; x <= hue.x1; x++) { const q = T.at(e, x, y); if (q[0] + q[2] > 250) { rows.push([y, q[0] / (q[0] + q[2])]); break; } }
      T0.s = 'いろはに'; l.ta = Object.assign(newTa(), { prog: P(50), ov: P(0), xy: P(100, 0), op: P(0) }); touch(); const m = T.ink(await T.pix(0)), un = vUnits(vertical(T0, fontCss(T0, 50), 50, 0, 70, 1 / 0), 'char', 70).length;
      return { top, bot, a: rows[0], z: rows.at(-1), mono: rows.every((r, i) => !i || r[1] <= rows[i - 1][1] + .03), m, un };
    });
    R.is('グラデーションは全体にかかる', g.top[0] > 200 && g.bot[2] > 200, g); R.is('回した字でも向きが変わらない', g.a[1] > .8 && g.z[1] < .2 && g.mono, g); R.is('文字ごとに順に出る（半分）', g.un === 4 && g.m.y1 < 205 && g.m.y0 > 95, g);
    // 画面から
    await p.ev(() => { dropLayers(new Set(comp().layers.map(l => l.id))); commit('x'); });
    await menubar(p, 'レイヤー', '新規 > 縦書きテキスト'); await p.type('メニューから'); await p.key('Escape'); R.eq('メニューから', await p.ev(() => [comp().layers[0].text.vert, comp().layers[0].text.s]), [true, 'メニューから']);
    await press(p, '横書き'); R.eq('横書きに戻す', await p.ev(() => !!comp().layers[0].text.vert), false); await p.key('Ctrl+Z'); await press(p, '折り返す'); await p.shot('text-vert2');
    const j = await p.ev(() => JSON.stringify(comp().layers)); await reopen(p); R.eq('開き直しても同じ', await p.ev(() => JSON.stringify(comp().layers)), j);
  },
  async 'atelia と同じ所で折り返す'(R, open) {
    const p = await ready(open), q = await open('/atelia/'); await q.until(() => typeof wrapPara === 'function');
    const S = ['ブラウザだけで動く、モーショングラフィックスの道具です。「文字」や図形を、自由に動かせます！', 'Moxion runs in your browser. No upload, no account — just open and make something move.', '2026年12月25日（金）は、第5回の Moxion の日。ABCDEFGHIJKLMNOPQRSTUVWXYZ', '👨‍👩‍👧 ']; const at = [];
    for (const s of S.slice(0, 3)) for (const [max, track] of [[300, 0], [217, 50]]) {
      const a = await p.ev((s, m, t) => { const T0 = { font: 'Zen Kaku Gothic New', weight: 500, tcy: 2, align: 'left', s }; return [wrapLines(s, fontCss(T0, 32), t * 32 / 1000, m), vertical(T0, fontCss(T0, 32), 32, t * 32 / 1000, 48, m).cols.map(c => c.u.map(u => [u.s, u.k].join()).join(' '))]; }, s, max, track);
      const src = `(() => { const t = { font: 'Zen Kaku Gothic New', weight: 500, size: 32, tracking: ${track}, lineHeight: 1.5, align: 'left', content: ${JSON.stringify(s)}, vertical: true, autoW: false }; const L = wrapPara(t.content, t, ${max}); const V = layoutVertical({ text: t, h: ${max} }); return [L, V.glyphs.map(g => [g.ch, g.x, g.y])]; })()`;
      const b = await q.ev(src), c = await p.ev((s, m, t) => { const T0 = { font: 'Zen Kaku Gothic New', weight: 500, tcy: 2, align: 'left', s }, V = vertical(T0, fontCss(T0, 32), 32, t * 32 / 1000, 48, m); return V.cols.flatMap(c => c.u).filter(u => u.s.trim()).map(u => [u.s, u.x + V.b[2] / 2, u.y]); }, s, max, track);
      R.eq(`横 ${max}/${track} ${s.slice(0, 8)}`, a[0], b[0]); R.is(`縦 ${max}/${track} ${s.slice(0, 8)}`, c.length === b[1].length && c.every((u, i) => u[0] === b[1][i][0] && Math.abs(u[1] - b[1][i][1]) < .01 && Math.abs(u[2] - b[1][i][2]) < .01), [c, b[1]]);
    }
  },
};
