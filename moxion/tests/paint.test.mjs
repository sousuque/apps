// グラデーションの塗りとドロップシャドウ
import { ready, reopen, row, press, spot, wait } from './lib.mjs';
const near = (a, b, t = 6) => a.length >= b.length && b.every((v, i) => Math.abs(a[i] - v) <= t);
export default {
  async 'グラデーションの色と位置'(R, open) {
    const p = await ready(open); await p.ev(() => T.fresh());
    await p.ev(() => { const l = addLayer('shape', { shape: { kind: 'rect', size: P(400, 200), fill: P(255, 0, 0) } }); setGrad(l.shape, 'lin'); l.shape.gc = P(0, 255, 0, 0, 100, 100, 0, 0, 255, 100); commit('x'); });
    const at = (x, y, f = 0) => p.ev((f, x, y) => T.px(f, x, y), f, x, y);
    R.is('線形：左', near(await at(122, 180), [254, 0, 1]), await at(122, 180)); R.is('線形：中央', near(await at(320, 180), [128, 0, 128]), await at(320, 180)); R.is('線形：右', near(await at(518, 100), [1, 0, 254]), await at(518, 100));
    await p.ev(() => { const s = selected()[0].shape; s.gs = P(50, 0); s.ge = P(50, 50); commit('x'); });
    R.is('線形：縦の途中まで', near(await at(200, 130), [128, 0, 128], 3) && near(await at(500, 260), [0, 0, 255]), [await at(200, 130), await at(500, 260)]);
    await p.ev(() => { const s = selected()[0].shape; setGrad(s, 'rad'); s.gs = P(50, 50); s.ge = P(100, 50); commit('x'); });
    R.is('円形：半径は px の距離', near(await at(320, 180), [254, 0, 1]) && near(await at(320, 270), await at(410, 180), 4) && near(await at(410, 180), [140, 0, 115], 8), [await at(320, 270), await at(410, 180)]);
    // 不透明度と、キーで色と位置が動くこと
    await p.ev(() => { const s = selected()[0].shape; setGrad(s, 'lin'); s.gs = P(0, 50); s.gc = { v: [], k: [{ t: 0, v: [0, 255, 0, 0, 100, 100, 0, 0, 255, 0], o: [1 / 3, 1 / 3], i: [2 / 3, 2 / 3], h: 0 }, { t: 20, v: [0, 0, 255, 0, 100, 100, 0, 0, 255, 100], o: [1 / 3, 1 / 3], i: [2 / 3, 2 / 3], h: 0 }] }; s.gc.v = s.gc.k[0].v; commit('x'); });
    R.is('右端は透けて背景の黒', near(await at(518, 180), [1, 0, 1], 3), await at(518, 180)); R.is('10 フレームで色が半分', near(await at(122, 180, 10), [127, 127, 0], 8), await at(122, 180, 10)); R.is('20 フレーム', near(await at(518, 180, 20), [0, 1, 254]), await at(518, 180, 20));
    R.eq('同じフレームは同じ絵', await p.ev(async () => { const a = T.sum(await T.pix(7)); await T.pix(20); return a === T.sum(await T.pix(7)); }), true);
    R.is('キャッシュの鍵が変わる', await p.ev(() => { const c = comp(), a = frameKey(c, 0, 1, false), b = frameKey(c, 5, 1, false); selected()[0].shape.ge.v = [90, 50]; S.rev++; return a !== b && a !== frameKey(c, 0, 1, false); }));
    // 文字。文字ごとの動きでは、色が文字と一緒に動く
    await p.ev(() => { dropLayers(new Set([S.sel.values().next().value])); const l = addLayer('text', { text: { s: '■■■■', size: P(100), fill: P(255, 0, 0) } }); setGrad(l.text, 'lin'); l.text.gc = P(0, 255, 0, 0, 100, 100, 0, 0, 255, 100); commit('x'); });
    const a = await p.ev(async () => { const d = await T.pix(0), k = T.ink(d); return [k, T.at(d, k.x0 + 12, 180), T.at(d, k.x1 - 12, 180)]; }); R.is('文字の左が赤、右が青', a[1][0] > 200 && a[1][2] < 60 && a[2][2] > 200 && a[2][0] < 60, a);
    const b = await p.ev(async () => { const l = selected()[0]; l.ta = Object.assign(newTa(), { prog: P(0), xy: P(0, 100), op: P(100), ov: P(100) }); touch(); const d = await T.pix(0), k = T.ink(d); return [k, T.at(d, k.x0 + 12, 280), T.at(d, k.x1 - 12, 280)]; });
    R.is('動いた先でも同じ色', b[0].y0 > a[0].y0 + 95 && b[1].every((v, i) => Math.abs(v - a[1][i]) < 12) && b[2].every((v, i) => Math.abs(v - a[2][i]) < 12), [a, b]);
  },
  async 'グラデーションの操作'(R, open) {
    const p = await ready(open); await p.ev(() => T.fresh()); await p.ev(() => { run('nRect'); return T.idle(); });
    await press(p, '線形'); R.eq('線形になる', await p.ev(() => selected()[0].shape.fk), 'lin');
    const bar = async x => p.ev(x => { const b = $('.gbar'); b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); return [r.left + 1 + (r.width - 2) * x / 100, r.top + r.height / 2]; }, x);
    await p.click(...await bar(50)); R.eq('帯を押すと色が増える', await p.ev(() => { const v = selected()[0].shape.gc.v; return [v.length, Math.round(v[10])]; }), [15, 50]);
    await p.drag(await bar(50), await bar(20)); R.near('丸を引くと動く', await p.ev(() => selected()[0].shape.gc.v[10]), 20, 1);
    const q = await bar(20); await p.drag(q, [q[0], q[1] + 80]); R.eq('外へ引くと消える', await p.ev(() => selected()[0].shape.gc.v.length), 10);
    await p.key('Ctrl+Z'); R.eq('取り消せる', await p.ev(() => selected()[0].shape.gc.v.length), 15);
    // キーを打つと、色を足すのはすべてのキーに効く
    await p.click(...await p.ev(() => { const r = $('.grow .kf').getBoundingClientRect(); return [r.x + 10, r.y + 10]; })); await p.ev(() => { setFrame(30); return T.idle(); }); await p.drag(await bar(20), await bar(60)); R.eq('キーが 2 つ', await p.ev(() => selected()[0].shape.gc.k.length), 2);
    await p.click(...await bar(90)); R.eq('どのキーも同じ数', await p.ev(() => selected()[0].shape.gc.k.map(k => k.v.length)), [20, 20]);
    await press(p, '下へ'); R.eq('向き', await p.ev(() => [selected()[0].shape.gs.v, selected()[0].shape.ge.v]), [[50, 0], [50, 100]]);
    await press(p, '作業面で動かす'); await p.shot('paint-handles');
    await p.drag(await spot(p, 320, 330), await spot(p, 420, 180)); R.near('取っ手を引く', await p.ev(() => selected()[0].shape.ge.v), [75, 50], 2);
    await p.key('Escape'); R.is('Esc で取っ手だけ消える', await p.ev(() => !S.gh && S.sel.size === 1 && HND.every(h => h.t !== 'gr')));
    await press(p, '単色'); await press(p, '円形'); R.eq('単色に戻しても設定が残る', await p.ev(() => [selected()[0].shape.fk, selected()[0].shape.gc.k.length]), ['rad', 2]);
    await p.ev(() => { run('dup'); S.f = 15; run('split'); }); const before = await p.ev(async () => JSON.stringify(comp().layers.map(l => l.shape.gc)));
    await reopen(p); R.eq('保存して開き直しても残る', await p.ev(() => JSON.stringify(comp().layers.map(l => l.shape.gc))), before);
    await p.ev(async () => { const f = new File([await packProject()], 'a.moxion'); await openFile(f); }); R.eq('作品ファイルでも残る', await p.ev(() => JSON.stringify(comp().layers.map(l => l.shape.gc))), before);
    R.eq('壊れた値は直して開く', await p.ev(() => { const q = clone(S.p), s = q.comps[0].layers[0].shape; s.gc = { v: ['x', 1], k: [{ t: 'a' }] }; s.gs = null; checkProject(q); return [s.gc.v.length, s.gs.v, s.gc.k]; }), [10, [50, 50], null]);
  },
  async 'ドロップシャドウ'(R, open) {
    const p = await ready(open); await p.ev(() => T.fresh({ bg: [255, 255, 255] }));
    await p.ev(() => { const l = addLayer('shape', { shape: { kind: 'rect', size: P(100, 100), fill: P(255, 0, 0) } }); const e = newFx('shadow'); Object.assign(e.p, { op: P(50), dir: P(90), dist: P(60), soft: P(0) }); l.fx.push(e); commit('x'); });
    const at = (x, y, o) => p.ev((x, y, o) => T.px(0, x, y, o), x, y, o);
    R.is('右に 60px、濃さ 50 %', near(await at(400, 180), [128, 128, 128], 3) && near(await at(320, 180), [255, 0, 0], 2) && near(await at(436, 180), [255, 255, 255], 2) && near(await at(250, 180), [255, 255, 255], 2), [await at(400, 180), await at(320, 180)]);
    R.is('1/2 の画質でも同じ場所', near(await at(200, 90, { s: .5 }), [128, 128, 128], 3) && near(await at(218, 90, { s: .5 }), [255, 255, 255], 2));
    await p.ev(() => { const e = selected()[0].fx[0]; e.o.only = true; touch(); }); R.is('影だけ', near(await at(290, 180), [255, 255, 255], 2) && near(await at(350, 180), [128, 128, 128], 3), [await at(290, 180), await at(350, 180)]);
    await p.ev(() => { const e = selected()[0].fx[0]; e.o.only = false; e.p.soft = P(60); e.p.dir = P(180); touch(); });
    const s = await p.ev(async () => { const d = await T.pix(0); return [235, 260, 290, 320, 350].map(y => T.at(d, 320, y)[0]); }); R.is('ぼかすと、なめらかに薄くなる', s.every((v, i) => !i || v >= s[i - 1] - 1) && s[0] < 175 && s[4] > 250, s);
    // 透明なコンポジション、マスク、マット、入れ子、モーションブラーと組み合わせる
    R.is('透明の上では、影も半透明', await p.ev(async () => { const e = selected()[0].fx[0]; e.p.soft = P(0); e.p.dist = P(80); const d = await T.pix(0, { trans: true }), q = T.at(d, 320, 290); return Math.abs(q[3] - 128) < 3 && q[0] === 0; }));
    R.is('マスクで切った形の影', await p.ev(async () => { const l = selected()[0]; l.masks.push(newMask(l, rectPath(-50, -50, 50, 100))); touch(); const d = await T.pix(0); return T.at(d, 295, 290)[0] < 140 && T.at(d, 345, 290)[0] > 250; }));
    R.is('入れ子の中でも同じ絵', await p.ev(async () => { const a = await T.pix(0, { trans: true }), c = comp(), n = newComp({ name: '外', w: 640, h: 360, fps: 30, dur: 120, bg: [0, 0, 0] }); S.p.comps.push(n); n.layers = [nestLayer(c, {}, n)]; touch(); const r = T.diff(a, await T.pix(0, { trans: true }, n)); return r.max <= 1; }));
    R.is('調整レイヤーでは、透明のところに影が出る', await p.ev(async () => { const l = selected()[0]; l.masks = []; l.fx = []; const a = addLayer('adjust'); const e = newFx('shadow'); Object.assign(e.p, { op: P(100), dir: P(180), dist: P(80), soft: P(0) }); a.fx = [e]; touch(); const d = await T.pix(0, { trans: true }); return T.at(d, 320, 290)[3] > 250 && T.at(d, 320, 100)[3] === 0; }));
    // 画面から付ける
    await p.ev(() => { select(comp().layers[1].id); UI.tabL = 'fx'; renderLeft(); }); await p.dbl(await p.ev(() => { const b = $$('.fxr').find(x => x.textContent.startsWith('ドロップシャドウ')); b.id = 'tfx'; return '#tfx'; })); await p.ev(() => T.idle());
    R.eq('一覧から付く', await p.ev(() => selected()[0].fx.map(e => e.type)), ['shadow']); R.is('設定が出る', !!await row(p, '距離')); await p.shot('paint-shadow');
  },
};
