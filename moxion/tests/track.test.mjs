// ポイントトラッキング：動きの分かっている映像を作って、ずれを測る
import { ready, reopen, press, menubar, spot, row, wait } from './lib.mjs';
// 模様のある背景の上を、目印の絵が動く。軌道は path(i) → [x, y, 回転（ラジアン）, 大きさ]。2 つの目印は、中心から左右に 60px
const scene = (path, o = '') => `(x, i, w, h) => { const rnd = n => { let s = Math.imul(n + 1, 2654435761) >>> 0; s ^= s >>> 15; s = Math.imul(s, 2246822519) >>> 0; return (s ^ s >>> 13) >>> 0; };
  x.fillStyle = '#5a6470'; x.fillRect(0, 0, w, h); for (let k = 0; k < 260; k++) { x.fillStyle = 'hsl(' + rnd(k) % 360 + ' 25% ' + (25 + rnd(k + 999) % 40) + '%)'; x.fillRect(rnd(k * 3) % w, rnd(k * 7) % h, 10 + rnd(k * 5) % 40, 8 + rnd(k * 11) % 30); }
  const [px, py, a = 0, z = 1] = (${path})(i); x.save(); x.translate(px, py); x.rotate(a); x.scale(z, z); for (const d of [-60, 60]) { x.save(); x.translate(d, 0); x.fillStyle = '#fff'; x.fillRect(-16, -16, 32, 32); x.fillStyle = '#111'; x.fillRect(-16, -16, 16, 16); x.fillRect(0, 0, 16, 16); x.fillStyle = d < 0 ? '#c33' : '#3c3'; x.beginPath(); x.arc(-8, 8, 5, 0, 7); x.fill(); x.restore(); } x.restore(); ${o} }`;
const setup = (p, path, o, sec = 2) => p.ev(async (paint, sec) => { await T.fresh({ w: 640, h: 360, dur: Math.round(sec * 30) }); const v = await T.add(await T.video({ sec, w: 640, h: 360, sound: false, gop: 15, paint })), l = mediaLayer(v); comp().layers = [l]; S.sel = new Set([l.id]); commit('x'); }, scene(path, o), sec);
const place = (p, ...P) => p.ev(P => { const l = comp().layers.find(x => x.type === 'video'); l.trk = { fps: 30, pts: P.map(([x, y], i) => ({ id: 'p' + i, x, y, s: 20, r: 26 })) }; S.tk = l.id; inspKey = ''; commit('点'); }, P);
const errs = (p, path, dx = 0) => p.ev((path, dx) => { const f = eval(path), q = comp().layers.find(x => x.trk).trk, out = []; q.pts.forEach((P, k) => { for (let j = 0; j < P.d.length / 3; j++) { const [x, y, a = 0, z = 1] = f(P.a + j), d = dx * (k ? -1 : 1) || 0; out.push(Math.hypot(P.d[j * 3] - x - Math.cos(a) * d * z, P.d[j * 3 + 1] - y - Math.sin(a) * d * z)); } }); return { n: q.pts.map(P => [P.a, P.d.length / 3]), max: Math.max(...out), mean: out.reduce((a, b) => a + b, 0) / out.length, conf: Math.min(...q.pts.flatMap(P => P.d.filter((_, i) => i % 3 === 2))) }; }, path, dx);
export default {
  async '追いかける正確さ'(R, open) {
    const p = await ready(open), path = 'i => [160 + i * 5.3, 180 + Math.sin(i / 7) * 70]'; await setup(p, path); await place(p, [100, 180]);
    const t = await p.ev(async () => { const t0 = performance.now(); await trackRun(comp().layers[0].id, 1); return (performance.now() - t0) / 59; }); let e = await errs(p, path, -60); console.log(`  640×360 を 1 コマ ${t.toFixed(1)} ms、ずれ 平均 ${e.mean.toFixed(3)} px・最大 ${e.max.toFixed(3)} px`);
    R.eq('最後まで、すべてのコマ', e.n, [[0, 60]]); R.is('ずれは平均 0.15px、最大 0.4px まで', e.mean < .15 && e.max < .4, e);
    // 真ん中から、前と後ろへ
    await place(p, [250, 180 + Math.sin(30 / 7) * 70 + 1 - 1]); await p.ev(async () => { const l = comp().layers[0]; l.trk.pts[0].x = 160 + 30 * 5.3 - 60; setFrame(30); await trackRun(l.id, 1); setFrame(30); await trackRun(l.id, -1); }); e = await errs(p, path, -60); R.eq('前と後ろがつながる', e.n, [[0, 60]]); R.is('どちらの向きも正しい', e.mean < .15 && e.max < .45, e); R.eq('戻る向きの終わりは先頭', await p.ev(() => S.f), 0);
    // 隠れたら止まり、そこまでの結果が残る
    await setup(p, path, "if (i > 25) { x.fillStyle = '#808080'; x.fillRect(200, 60, 240, 240); }"); await place(p, [100, 180]); await p.ev(() => trackRun(comp().layers[0].id, 1)); e = await errs(p, path, -60); R.is('見失ったら止まる', e.n[0][1] >= 24 && e.n[0][1] < 34 && e.max < 2 && /見失いました/.test(await p.ev(() => T.toast())), [e, await p.ev(() => T.toast())]);
    // 模様のない所
    await setup(p, path); await p.ev(async () => { const l = comp().layers[0]; const v = await T.add(await T.image('#808080', 'g')); }); await setup(p, 'i => [-200, -200]', "x.fillStyle = '#808080'; x.fillRect(0, 0, w, h);"); await place(p, [300, 180]); await p.ev(() => trackRun(comp().layers[0].id, 1)); R.is('模様がなければ知らせる', /明るさの違い/.test(await p.ev(() => T.toast())));
    // 画面の外
    await setup(p, 'i => [500 + i * 6, 180]'); await place(p, [560, 180]); await p.ev(() => trackRun(comp().layers[0].id, 1)); R.is('画面の端にかかったら止まる', await p.ev(() => comp().layers[0].trk.pts[0].d.length / 3) < 20 && /端にかかった|見失いました/.test((await p.ev(() => T.toast())).split(' / ').at(-1)), await p.ev(() => T.toast()));
  },
  async '回転と大きさ・付ける'(R, open) {
    const p = await ready(open), path = 'i => [320 + Math.sin(i / 12) * 90, 180 + i * .5, i * .012, 1 + i * .006]'; await setup(p, path); await place(p, [260, 180], [380, 180]); await p.ev(() => trackRun(comp().layers[0].id, 1));
    const e = await errs(p, path, -60); console.log(`  回転・拡大あり：ずれ 平均 ${e.mean.toFixed(3)} px・最大 ${e.max.toFixed(3)} px`); R.eq('2 点とも最後まで', e.n, [[0, 60], [0, 60]]); R.is('ずれは平均 0.5px、最大 1.5px まで', e.mean < .5 && e.max < 1.5, e);
    // ヌルに付け、子にした図形が付いていくか
    const r = await p.ev(async path => {
      const f = eval(path), c = comp(), l = c.layers[0], out = {}; TK.to = ''; TK.what = 'all'; setFrame(0); trackApply(l.id); const n = selected()[0]; out.name = n.name; out.keys = [n.tr.pos.k.length, n.tr.rot.k.length, n.tr.scale.k.length]; let m = 0, a = 0, z = 0; for (let i = 0; i < 60; i++) { const [x, y, A, Z] = f(i), w = world(n, i, c), q = app(w, 0, 0); m = Math.max(m, Math.hypot(q[0] - x + Math.cos(A) * 60 * Z, q[1] - y + Math.sin(A) * 60 * Z)); a = Math.max(a, Math.abs(ev(n.tr.rot, i)[0] - A * 180 / Math.PI)); z = Math.max(z, Math.abs(ev(n.tr.scale, i)[0] / 100 - Z)); } out.err = [m, a, z];
      // 動かして・回して・拡大した映像と、親のある相手（今の間を保つ）
      l.tr.pos = P(300, 200); l.tr.rot = P(20); l.tr.scale = P(50, 50); const par = newLayer('null', { tr: { pos: P(100, 50), rot: P(-30), scale: P(200, 200) } }, c), s = newLayer('shape', { shape: { kind: 'rect', size: P(20, 20) } }, c); s.parent = par.id; s.tr.pos = P(60, 10); c.layers.unshift(s, par); S.rev++; setFrame(10); const p1 = app(world(s, 10, c), 0, 0); TK.to = s.id; TK.how = 'keep'; TK.what = 'pos'; trackApply(l.id); const p2 = app(world(s, 10, c), 0, 0); out.keep = Math.hypot(p1[0] - p2[0], p1[1] - p2[1]); const off = i => { const q = app(world(l, i, c), ...trkAt(l, l.trk.pts[0], i, c)), w = app(world(s, i, c), 0, 0); return [w[0] - q[0], w[1] - q[1]]; }, o0 = off(10); out.stay = Math.max(...[0, 25, 59].map(i => Math.hypot(off(i)[0] - o0[0], off(i)[1] - o0[1]))); out.targets = trkTargets(l, c).length; l.parent = par.id; out.targets2 = trkTargets(l, c).map(x => x.name); return out;
    }, path);
    R.is('ヌルが、目印と同じ場所・向き・大きさ', r.name === 'v の点' && r.err[0] < 1.6 && r.err[1] < 1 && r.err[2] < .015 && r.keys.every(k => k >= 2 && k < 60), r); R.is('変形した映像と、親のある相手でも合う', r.keep < .2 && r.stay < .3, r); R.is('自分の親は選べない', r.targets === 3 && !r.targets2.some(n => n === 'ヌル 1'), r);
  },
  async '入れ子・フレームレート・保存'(R, open) {
    const p = await ready(open), path = 'i => [160 + i * 5, 120 + i * 2]'; await setup(p, path);
    // 24 fps のコンポジションに、入れ子にして置く。タイムリマップで 2 倍の速さ
    const r = await p.ev(async () => { const n = comp(), c = newComp({ name: '外', w: 640, h: 360, fps: 24, dur: 48 }); S.p.comps.push(c); const l = nestLayer(n, {}, c); c.layers = [l]; openComp(c.id); S.sel = new Set([l.id]); speedTime(l, c, 200); l.trk = { fps: 24, pts: [{ id: 'a', x: 100, y: 120, s: 20, r: 40 }] }; commit('x'); setFrame(0); await trackRun(l.id, 1); const q = l.trk.pts[0], E = []; for (let j = 0; j < q.d.length / 3; j++) { const i = innerF(l, j, c, n); E.push(Math.hypot(q.d[j * 3] - (100 + i * 5), q.d[j * 3 + 1] - (120 + i * 2))); } const k0 = frameKey(c, 5, 1); q.d[0] = 1; S.rev++; const same = k0 === frameKey(c, 5, 1); q.d[0] = 100; return { n: q.d.length / 3, max: Math.max(...E), same, out: l.out }; });
    R.is('入れ子とタイムリマップの映像でも合う', r.n === r.out && r.max < .6, r); R.is('結果を変えても、絵の鍵は変わらない', r.same);
    const j = await p.ev(() => JSON.stringify(comp().layers[0].trk)); await reopen(p); R.eq('開き直しても残る', await p.ev(() => JSON.stringify(comp().layers[0].trk)), j); await p.ev(async () => { await T.idle(); await openFile(new File([await packProject()], 'a.moxion')); }); R.eq('作品ファイルでも残る', await p.ev(() => JSON.stringify(comp().layers[0].trk)), j);
    R.eq('壊れた値は直して開く', await p.ev(() => { const q = clone(S.p), L = q.comps.find(c => c.id === S.cid).layers; L[0].trk.pts[0].d = [1, 2]; L[0].trk.pts.push(null, { x: 'a' }); L[0].trk.fps = 'x'; checkProject(q); const a = L[0].trk; L[0].trk = 7; checkProject(q); return [a.pts.length, a.pts[0].d ?? null, a.fps, L[0].trk ?? null]; }), [1, null, 24, null]);
    R.is('フレームレートを変えても、同じ時刻に同じ場所', await p.ev(() => { const l = comp().layers[0], a = trkAt(l, l.trk.pts[0], 12, comp()); comp().fps = 48; const b = trkAt(l, l.trk.pts[0], 24, comp()); comp().fps = 24; return Math.hypot(a[0] - b[0], a[1] - b[1]) < .01; }));
  },
  async '操作'(R, open) {
    const p = await ready(open), path = 'i => [200 + i * 4, 150 + i]'; await setup(p, path); await p.ev(() => T.idle());
    await menubar(p, 'アニメーション', '動きを追いかける（トラッキング）'); await p.ev(() => T.idle()); R.eq('点が置かれる', await p.ev(() => [comp().layers[0].trk.pts[0].x, comp().layers[0].trk.pts[0].y, S.tk === comp().layers[0].id]), [320, 180, true]);
    await p.ev(() => { V.snap = false; }); await p.drag(await spot(p, 320, 180), await spot(p, 140, 150)); R.near('点を引ける', await p.ev(() => { const q = comp().layers[0].trk.pts[0]; return [q.x, q.y]; }), [140, 150], 1);
    const s0 = await p.ev(() => ({ ...comp().layers[0].trk.pts[0] })); await p.drag(await spot(p, 140 + s0.s, 150 + s0.s), await spot(p, 160, 170)); await p.drag(await spot(p, 140 + 20 + s0.r, 150 + 20 + s0.r), await spot(p, 185, 195)); R.near('枠の大きさを引ける', await p.ev(() => { const q = comp().layers[0].trk.pts[0]; return [q.s, q.r]; }), [20, 25], 1.5); await p.shot('track-place');
    await press(p, '進む向きに ▶'); await p.until(() => !TKJ && comp().layers[0].trk.pts[0].d?.length > 100); await p.ev(() => T.idle()); const e = await errs(p, path, -60); R.is('たどれる', e.n[0][1] === 60 && e.max < 1.2, e); await p.ev(() => { setFrame(30); return T.idle(); }); await p.shot('track-done');
    // 新しいヌルに付ける。取り消しで戻る
    await press(p, '動きを付ける'); R.eq('ヌルができる', await p.ev(() => [comp().layers.length, comp().layers[0].type, comp().layers[0].tr.pos.k.length > 1]), [2, 'null', true]); await p.shot('track-null'); await p.key('Ctrl+Z'); R.eq('取り消し', await p.ev(() => comp().layers.length), 1); await p.key('Ctrl+Z'); R.is('もう一度で、たどる前', await p.ev(() => !comp().layers[0].trk.pts[0].d));
    // 途中で止める
    await p.ev(() => { select(comp().layers[0].id); S.tk = comp().layers[0].id; setFrame(0); return T.idle(); }); await p.ev(() => { trackRun(comp().layers[0].id, 1); }); await p.until(() => TKJ && TKJ.n > 3); await p.key('Escape'); await p.until(() => !TKJ); const n = await p.ev(() => comp().layers[0].trk.pts[0].d.length / 3); R.is('Esc で止まり、途中までの結果が残る', n > 3 && n < 60, n);
    // たどっている間に、作品を変える
    await p.ev(async () => { setFrame(0); trackRun(comp().layers[0].id, 1); await __wait(60); undo(-1); }); await p.until(() => !TKJ); R.is('途中で取り消しても、壊れない', await p.ev(() => S.p.comps.length === 1 && comp().layers.length === 1));
  },
};
