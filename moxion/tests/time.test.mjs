// タイムリマップ：絵と音が同じ時刻を指すこと
import { ready, reopen, press, menubar, wait } from './lib.mjs';
const setup = p => p.ev(async () => { await T.fresh({ w: 320, h: 180, dur: 120 }); const v = await T.add(await T.video({ sec: 3, hue: 20, gop: 2 })); comp().layers = [mediaLayer(v)]; S.sel = new Set([comp().layers[0].id]); commit('x'); });
const nums = (p, fs) => p.ev(async fs => { const o = []; for (const f of fs) o.push(T.read(await T.pix(f)).n); return o; }, fs);
const Kp = "const Kp = (...a) => ({ v: [a[0][1]], k: a.map(([t, v, h = 0, o, i]) => ({ t, v: [v], o: o || [1 / 3, 1 / 3], i: i || [2 / 3, 2 / 3], h })) });";
export default {
  async '使い始めても変わらない'(R, open) {
    const p = await ready(open); await setup(p); const fs = [0, 1, 29, 30, 61, 88, 89], a = await nums(p, fs); R.eq('元のコマ', a, fs); const m0 = await p.ev(async () => { window.__a = await T.mix(); return T.hits(__a); });
    await p.key('Ctrl+Alt+T'); R.eq('Ctrl+Alt+T でキーが 2 つ付く', await p.ev(() => comp().layers[0].time.rm.k.map(k => [k.t, k.v[0]])), [[0, 0], [90, 3]]);
    R.eq('コマが同じ', await nums(p, fs), a); const d = await p.ev(async () => { const b = await T.mix(); let m = 0; for (let i = 2400; i < b.length; i++) m = Math.max(m, Math.abs(b[i] - __a[i])); return [T.hits(b), m]; }); R.eq('音の時刻が同じ', d[0], m0); R.is('音の波形もほぼ同じ', d[1] < .02, d[1]);
    await p.shot('time-on'); await p.key('Ctrl+Alt+T'); R.eq('もう一度で切れる', await p.ev(() => [comp().layers[0].time ?? null, comp().layers[0].out]), [null, 90]);
  },
  async 'コマと音の時刻'(R, open) {
    const p = await ready(open); await setup(p);
    // 2 倍 → 止める → 逆再生 → 0.5 倍
    await p.ev(`(async () => { ${Kp} const l = comp().layers[0]; l.time = { rm: Kp([0, 0], [30, 2], [45, 2], [75, 1], [105, 1.5]) }; l.out = 115; touch(); })()`);
    const want = f => { const s = f <= 30 ? f / 15 : f <= 45 ? 2 : f <= 75 ? 2 - (f - 45) / 30 : f <= 105 ? 1 + (f - 75) / 60 : 1.5; return Math.floor(s * 30 + .02); }, fs = [0, 7, 15, 29, 30, 40, 45, 46, 60, 74, 75, 80, 104, 110];
    R.eq('コマ', await nums(p, fs), fs.map(want)); R.eq('後ろから読んでも同じ', await nums(p, [...fs].reverse()), [...fs].reverse().map(want));
    const h = await p.ev(async () => { const m = await T.mix(); return [T.hits(m), T.rms(m, 1.02, 1.48), m.length / 48000]; });
    // クリックは素材の 0, .5, 1, 1.5, 2, 2.5 秒。2 倍で 0,.25,.5,.75 秒、逆再生で 1.5 秒（2.0 の折り返し）・2.0 秒（1.5）・2.5 秒（1.0 の折り返し）、半分の速さの終わり 3.5 秒（1.5）
    const near = [.25, .5, .75, 2].every(t => h[0].some(x => Math.abs(x - t) < .006)); R.is('クリックが、その時刻のコマと同じ所で鳴る', near, h); R.is('止めている間は無音', h[1] < 1e-4, h[1]);
    // 書き出して読み直す
    const x = await p.ev(async fs => { const b = await T.export({ fmt: 'mp4' }), fr = await T.frames(b, fs.map(f => (f + .5) / 30)), d = await T.sound(b); return [fr.map(d => T.read(d).n), T.hits(d)]; }, fs);
    R.eq('書き出した MP4 のコマ', x[0], fs.map(want)); R.is('書き出した音の時刻', [.25, .5, .75, 2].every(t => x[1].some(y => Math.abs(y - t) < .03)), x[1]);
  },
  async '逆再生・停止・速さ'(R, open) {
    const p = await ready(open); await setup(p);
    await p.key('Ctrl+Alt+R'); R.eq('逆再生のコマ', await nums(p, [0, 1, 44, 89]), [89, 88, 45, 0]); let h = await p.ev(async () => T.hits(await T.mix())); R.is('音も逆になる', [.5, 1, 1.5, 2, 2.5].every(t => h.some(x => Math.abs(x - t) < .04)), h);
    await p.key('Ctrl+Alt+R'); R.eq('もう一度で元どおり', await nums(p, [0, 1, 44, 89]), [0, 1, 44, 89]);
    R.is('緩急も裏返る', await p.ev(`(() => { ${Kp} const c = comp(), l = c.layers[0]; l.time = { rm: Kp([0, 0, 0, [.8, 0]], [40, 1, 1], [60, 2, 0, [.3, 0], [.2, 1]], [89, 2.5]) }; const a = []; for (let f = 0; f < 90; f++) a.push(srcT(l, f, c)); reverseTime(l, c); let m = 0; for (let f = 0; f < 90; f++) m = Math.max(m, Math.abs(srcT(l, 89 - f, c) - a[f])); return m < 2e-3; })()`));
    await p.key('Ctrl+Z'); await p.key('Ctrl+Z'); await p.ev(() => T.idle()); R.eq('取り消しで元に戻る', await p.ev(() => [comp().layers[0].time ?? null, comp().layers[0].out]), [null, 90]);
    await menubar(p, 'レイヤー', '時間 > 速さ 200 %'); R.eq('200 %：帯が半分', await p.ev(() => comp().layers[0].out), 45); R.eq('200 % のコマ', await nums(p, [0, 1, 10, 44]), [0, 2, 20, 88]);
    await press(p, '50%'); R.eq('50 %：帯が 2 倍（もとの長さに対して）', await p.ev(() => comp().layers[0].out), 180); R.eq('50 % のコマ', await nums(p, [0, 1, 2, 100]), [0, 0, 1, 50]);
    await p.ev(() => { setFrame(60); return T.idle(); }); await press(p, 'このコマで止める'); R.eq('どこでも同じコマ', await nums(p, [0, 60, 119]), [30, 30, 30]); R.is('無音', await p.ev(async () => T.rms(await T.mix(), 0, 3.9) < 1e-5));
  },
  async '入れ子・組み合わせ・保存'(R, open) {
    const p = await ready(open); await setup(p);
    // 24 fps の外に置き、入れ子ごとリマップする。中の動画の音も付いてくる
    await p.ev(`(() => { ${Kp} const n = comp(), c = newComp({ name: '外', w: 320, h: 180, fps: 24, dur: 96 }); n.dur = 90; n.work = [0, 90]; S.p.comps.push(c); const l = nestLayer(n, {}, c); l.time = { rm: Kp([0, 0], [24, 2], [48, 0]) }; l.out = 60; l.audio.vol = P(-6); c.layers = [l]; openComp(c.id); commit('x'); })()`);
    const want = f => Math.floor((f <= 24 ? f / 12 : f <= 48 ? (48 - f) / 12 : 0) * 30 + .04); const fs = [0, 5, 12, 23, 24, 25, 36, 47, 48, 59];
    R.eq('入れ子のコマ', await nums(p, fs), fs.map(want)); const h = await p.ev(async () => { const m = await T.mix(); return [T.hits(m, 48000, .08), T.rms(m, 2.1, 2.4)]; }); R.is('入れ子の音', [.25, .5, .75, 1.25, 1.5, 1.75].every(t => h[0].some(x => Math.abs(x - t) < .008)) && h[1] < 1e-4, h);
    R.is('鍵：違うコマは違い、止まっている所は同じ', await p.ev(() => { const c = comp(), k = f => frameKey(c, f, 1); return k(5) !== k(6) && k(50) !== k(5); }));
    // 中を開いて戻ると、同じ瞬間に戻る
    R.eq('中を開いた時刻', await p.ev(() => { setFrame(12); openNest(comp().layers[0]); return S.f; }), 30); R.is('外へ戻った時刻', [12, 36].includes(await p.ev(() => { openHost(); return S.f; })));
    // 中の動画をさらにリマップ
    await p.ev(() => { const l = S.p.comps[0].layers[0]; speedTime(l, S.p.comps[0], 200); touch(); }); R.eq('中も 2 倍なら 4 倍', await nums(p, [3, 6]), [2 * want(3), 2 * want(6)]);
    // 分割・複製・開き直し・作品ファイル・フレームレートの変更
    await p.ev(() => { S.f = 30; S.sel = new Set([comp().layers[0].id]); split(); run('dup'); }); const f2 = [3, 20, 29, 30, 40], a = await nums(p, f2), h0 = await p.ev(async () => T.hits(await T.mix(), 48000, .08));
    await reopen(p); R.eq('開き直しても同じコマ', await nums(p, f2), a); R.eq('音も同じ', await p.ev(async () => T.hits(await T.mix(), 48000, .08)), h0);
    await p.ev(async () => { await T.idle(); await openFile(new File([await packProject()], 'a.moxion')); }); R.eq('作品ファイルでも同じ', await nums(p, f2), a);
    R.eq('壊れた値は外して開く', await p.ev(() => { const q = clone(S.p), L = q.comps[1].layers; L[0].time = { rm: { v: 'x' } }; L[1].time = 5; checkProject(q); return L.slice(0, 2).map(l => l.time ?? null); }), [null, null]);
    // モーションブラー・エフェクト・マットと
    R.is('マットの相手にしても、リマップしたコマで抜ける', await p.ev(async () => { const c = comp(), l = newLayer('shape', { shape: { kind: 'rect', size: P(320, 180), fill: P(255, 255, 255) } }, c), m = c.layers[0]; m.on = false; const id = m.id; c.layers = [l, ...c.layers.filter(x => x.id === id)]; m.in = 0; m.out = 60; l.matte = { src: id, mode: 'luma' }; m.fx = []; touch(); const a = T.read(await T.pix(12)).n; return a === 60; }));
  },
  async '操作と再生'(R, open) {
    const p = await ready(open); await setup(p); await p.key('Ctrl+Alt+T'); await p.ev(() => T.idle());
    R.eq('タイムラインに項目が出る', await p.ev(() => TL.rows.map(r => r.pid || 'l')), ['l', 'time.rm']);
    // 帯を素材より長く伸ばす
    const g = await p.ev(() => { const r = L.getBoundingClientRect(); return [r.left + fx2(90) - 2, r.top + RULER + 14, TL.z]; }); await p.drag([g[0], g[1]], [g[0] + g[2] * 25, g[1]]); R.is('素材の長さより外へ伸ばせる', await p.ev(() => comp().layers[0].out) > 105, await p.ev(() => comp().layers[0].out)); R.eq('外は最後のコマ', await nums(p, [100]), [89]);
    // キーを引いて速くする
    const k = await p.ev(() => { const r = L.getBoundingClientRect(); return [r.left + fx2(90), r.top + RULER + 42]; }); await p.drag(k, [k[0] - g[2] * 45, k[1]]); const t = await p.ev(() => comp().layers[0].time.rm.k[1].t); R.is('キーを引ける', Math.abs(t - 45) <= 2, t); await p.shot('time-keys');
    await p.key('Shift+F3'); await p.ev(() => T.idle()); await p.shot('time-graph'); await p.key('Shift+F3');
    // 再生：音の用意をしてから鳴り、進む
    await p.ev(async () => { setFrame(0); AC ??= new AudioContext(); await AC.resume(); while (!AC.currentTime) await __wait(20); }); await p.key(' '); // はじめての再生は、音の装置の起動が遅いと音なしで進むので、先に起こしておく
    await p.until(() => S.playing && PL.nodes.length > 0 && S.f > 5); R.is('再生で、作り直した音が鳴る', await p.ev(() => PL.nodes.length === 1 && WARP.size > 0)); await p.ev(() => { comp().layers[0].time.rm.k[1].t = 60; touch(); segment(S.f); }); await p.until(() => PL.nodes.length === 1); await p.key(' '); R.is('止まる', !await p.ev(() => S.playing));
  },
  async '曲の時刻と、逆再生の速さ'(R, open) {
    const p = await ready(open);
    const r = await p.ev(`(async () => { ${Kp} await T.fresh({ dur: 240 }); const a = await T.add(T.wav(T.clicks(4), 'song')), c = comp(); RT.get(a).music = { bpm: 120, sig: [4, 4], dur: 4000, lines: [{ id: 'beat', name: '拍', t: [0, 500, 1000, 1500, 2000, 2500, 3000, 3500], v: [100, 90, 80, 70, 60, 50, 40, 30] }] }; const l = mediaLayer(a); c.layers = [l]; const q = { line: 'beat', every: 1, vel: true }, h0 = songHits(asset(a), l, c, q).map(x => x.f); l.time = { rm: Kp([0, 0], [30, 2], [90, 0]) }; const h1 = songHits(asset(a), l, c, q).map(x => [x.f, x.v]); const m = T.hits(await T.mix()); return { h0, h1, m }; })()`);
    R.eq('リマップなし', r.h0, [0, 15, 30, 45, 60, 75, 90, 105]); R.eq('リマップした曲の拍', r.h1.map(x => x[0]), [0, 8, 15, 23, 30, 45, 60, 75]); R.is('鳴る時刻と合う', r.h1.filter(x => x[0] && x[0] !== 30).every(([f]) => r.m.some(t => Math.abs(t * 30 - f) < 1)), r);
    // 60 コマごとにしかキーフレームのない動画を、逆再生と順再生で比べる
    const s = await p.ev(async () => { await T.fresh({ w: 1280, h: 720, dur: 90 }); const v = await T.add(await T.video({ sec: 3, w: 1280, h: 720, gop: 60, sound: false })), l = mediaLayer(v), c = comp(); c.layers = [l]; const run = async () => { T.set.forEach(r => r.close()); T.set.clear(); const t0 = performance.now(); let ok = 0; for (let f = 0; f < 90; f++) { const m = await fetchMedia(needs(c, f), T.set); const n = T.read({ width: 1280, height: 720, data: [...m.values()][0].getContext('2d').getImageData(0, 0, 1280, 720).data }).n; if (n === Math.floor(srcT(l, f, c) * 30 + .02)) ok++; } return [(performance.now() - t0) / 90, ok]; }; const a = await run(); reverseTime(l, c); const b = await run(); return [a, b]; });
    console.log(`  1280×720 の動画の読み込み：順 ${s[0][0].toFixed(1)} ms、逆 ${s[1][0].toFixed(1)} ms`); R.eq('どちらも正しいコマ', [s[0][1], s[1][1]], [90, 90]); R.is('逆再生でも、順再生の 6 倍はかからない', s[1][0] < s[0][0] * 6 + 5, s);
  },
};
