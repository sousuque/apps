// 調整レイヤー、揺れ・グリッチ・モーションブラー、波形モニター・ベクトルスコープ
import { ready, reopen, spot } from './lib.mjs';
const near = (a, b, tol = 2) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= tol);
// 左半分が赤みの灰色、右半分が青い絵。T.p(x, y, t) は画素、T.pic(t) は絵の全体
const setup = async () => {
  await T.fresh(); const c = new OffscreenCanvas(640, 360), x = c.getContext('2d'); x.fillStyle = '#a08080'; x.fillRect(0, 0, 320, 360); x.fillStyle = '#2040c0'; x.fillRect(320, 0, 320, 360);
  addClip(await T.add(new File([await c.convertToBlob()], 'two.png', { type: 'image/png' })), 0, 'v1'); window.base1 = ensureMotion(selClips()[0]); zoomFit(); seekTo(1);
  T.p = async (x, y, t) => [...(await T.still(t)).getContext('2d').getImageData(x, y, 1, 1).data].slice(0, 3); T.pic = async t => (await T.still(t)).getContext('2d').getImageData(0, 0, 640, 360).data;
  T.dif = (a, b, th = 12) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > th) n++; return n; }; // 違う画素の数
  T.outPic = async (t, o) => { const [c] = await T.frames(await T.export({ mbps: 30, ...o }), [t]); return c.getContext('2d').getImageData(0, 0, 640, 360).data; };
};
export default {
  async 調整レイヤー(R, open) {
    const p = await ready(open); await p.ev(setup);
    // 「エフェクト」タブからダブルクリックで置く
    await p.click('[data-tab="fx"]'); await p.dbl('[data-fx="adjust:"]'); await p.ev(() => { window.ad = S.project.clips.find(c => c.kind === 'adjust'); });
    R.eq('下に映像があれば、上の新しいトラックに置く', await p.ev(() => [trackName(track(ad.trackId)), ad.start, clipEnd(ad), selClips()[0].id === ad.id]), ['V2', 1, 6, true]);
    const a0 = await p.ev(() => T.p(100, 100, 1)); R.eq('置いただけでは変わらない', a0, [160, 128, 128]);
    await p.fill('[data-k="filters.grayscale"]', 100); let r = await p.ev(async () => [await T.p(100, 100, 1), await T.p(500, 100, 1), await T.p(500, 100, .5)]); R.is('下の映像すべてに効き、範囲の外には効かない', r[0][0] === r[0][1] && r[1][0] === r[1][2] && near(r[2], [32, 64, 192], 1), r); await p.shot('adjust');
    // 不透明度・マスク・描画モード・効果の種類
    await p.ev(() => { ad.filters.grayscale = 0; ad.filters.invert = 100; }); R.is('反転', near(await p.ev(() => T.p(500, 100, 2)), [223, 191, 63], 1));
    await p.ev(() => { ad.transform.opacity = 50; }); R.is('不透明度 50% で半分だけかかる', near(await p.ev(() => T.p(500, 100, 2)), [128, 128, 128], 2)); await p.ev(() => { ad.transform.opacity = 100; ad.masks = [{ id: 'm', form: 'rect', x: 160, y: 0, w: 100, h: 100, r: 0, feather: 0, opacity: 100 }]; });
    r = await p.ev(async () => [await T.p(480, 180, 2), await T.p(560, 180, 2), await T.p(100, 100, 2)]); R.is('マスクの中だけに効く', near(r[0], [223, 191, 63], 1) && near(r[1], [32, 64, 192], 1) && near(r[2], [160, 128, 128], 1), r);
    await p.ev(() => { delete ad.masks; ad.filters.invert = 0; ad.blend = 'multiply'; }); R.is('描画モード（乗算）で、自分どうしが重なる', near(await p.ev(() => T.p(100, 100, 2)), [100, 64, 64], 2));
    await p.ev(() => { delete ad.blend; ad.grade = { wheel: { gain: [0, 0, -.5] } }; ad.filters.blur = 20; }); r = await p.ev(async () => [await T.p(100, 100, 2), await T.p(320, 180, 2), await T.p(2, 2, 2)]); R.is('ホイールとぼかしも効き、端が透けない', near(r[0], [112, 90, 90], 3) && r[1][0] > 40 && r[1][0] < 95 && near(r[2], [112, 90, 90], 4), r);
    // 重ねる・下のトラックには効かない・書き出し
    await p.ev(() => { ad.grade = undefined; delete ad.grade; ad.filters.blur = 0; ad.filters.invert = 100; const n = addGen('color', { color: '#ffffff' }, addTrack('video').id, 1); window.wh = n; n.masks = [{ id: 'k', form: 'rect', x: -200, y: 0, w: 60, h: 60, r: 0, feather: 0, opacity: 100 }]; });
    r = await p.ev(async () => [await T.p(120, 180, 2), await T.p(220, 180, 2)]); R.is('上のトラックには効かない', near(r[0], [255, 255, 255], 1) && near(r[1], [95, 127, 127], 1), r);
    R.is('書き出しても同じ', near(await p.ev(async () => { const d = await T.outPic(2), i = (180 * 640 + 220) * 4; return [...d.slice(i, i + 3)]; }), [95, 127, 127], 6));
    // トランジションで、だんだんかかる
    r = await p.ev(async () => { putTransition(ad.trackId, null, ad, 'crossfade', 1); return [await T.p(500, 100, 1.02), await T.p(500, 100, 1.5), await T.p(500, 100, 2.1)]; }); R.is('トランジションで、だんだんかかる', near(r[0], [32, 64, 192], 10) && near(r[1], [128, 128, 128], 5) && near(r[2], [223, 191, 63], 1), r);
    // 複合クリップの中・プリセット・写真の色・コピー・保存
    R.is('複合クリップにまとめても同じ', await p.ev(async () => { S.project.transitions = []; const a = await T.pic(2); S.sel = new Set(S.project.clips.map(c => c.id)); makeCompound('n'); const b = await T.pic(2); undo(); window.ad = S.project.clips.find(c => c.kind === 'adjust'); return T.dif(a, b) === 0; }));
    await p.ev(() => { S.sel = new Set([ad.id]); applyFxPreset([ad], 'mono'); }); R.eq('フィルターのプリセット', await p.ev(() => ad.filters.grayscale), 100); await p.ev(() => { copySel(); seekTo(7); paste(); }); R.eq('コピーと貼り付け', await p.ev(() => S.project.clips.filter(c => c.kind === 'adjust').map(c => [c.start, c.filters.grayscale])), [[1, 100], [7, 100]]);
    await reopen(p); R.eq('開き直しても残る', await p.ev(() => S.project.clips.filter(c => c.kind === 'adjust').length), 2);
    // ドラッグで置く
    await p.click('[data-tab="fx"]'); await p.ev(async () => { laneEl('v1').scrollIntoView({ block: 'nearest' }); await __wait(100); }); await p.dnd('[data-fx="mfx:glitch"]', await spot(p, 'v1', 2)); R.is('揺れなどは、クリップへドラッグしてもかかる', await p.ev(() => !!clipsOn('v1')[0].fx?.glitch));
  },

  async 揺れとぶれとグリッチ(R, open) {
    const p = await ready(open); await p.ev(setup); const plain = await p.ev(async () => { window.P0 = await T.pic(1); S.sel = new Set([base1.id]); renderInspector(); return 1; });
    // 揺れ
    await p.click('[data-mfx="shake"]'); await p.ev(() => { window.base1 = clipById(base1.id); Object.assign(base1.fx.shake, { amount: 60, speed: 5, rot: 0, fit: true }); });
    // 境目（もとは x = 320）の位置を、いくつかの時刻で読む
    const edge = () => p.ev(async () => { const o = []; for (let i = 0; i < 12; i++) { const k = (await T.still(1 + i / 10)).getContext('2d').getImageData(0, 180, 640, 1).data; let e = 0; for (let x = 0; x < 639; x++) if (k[x * 4] > 100 && k[x * 4 + 4] <= 100) { e = x; break; } o.push(e); } return o; }), e1 = await edge();
    R.is('時間で位置が揺れる', Math.max(...e1) - Math.min(...e1) > 8 && Math.max(...e1.map(v => Math.abs(v - 320))) < 34, e1); R.eq('同じ時刻なら、いつも同じ絵', await edge(), e1); R.is('端に背景が出ない', await p.ev(async () => { for (let i = 0; i < 12; i++) { const d = await T.pic(1 + i / 10); for (let x = 0; x < 640; x += 7) for (const y of [0, 359]) if (d[(y * 640 + x) * 4 + 2] < 60) return false; for (let y = 0; y < 360; y += 7) for (const x of [0, 639]) if (d[(y * 640 + x) * 4 + 2] < 60) return false; } return true; }));
    R.is('分割しても続く', await p.ev(async e1 => { seekTo(1.5); S.sel = new Set([base1.id]); splitAtPlayhead(); const k = (await T.still(1.8)).getContext('2d').getImageData(0, 180, 640, 1).data; let e = 0; for (let x = 0; x < 639; x++) if (k[x * 4] > 100 && k[x * 4 + 4] <= 100) { e = x; break; } undo(); window.base1 = clipsOn('v1')[0]; return Math.abs(e - e1[8]) <= 1; }, e1));
    R.is('書き出しと同じ', await p.ev(async () => { const a = await T.pic(1.3), b = await T.outPic(1.3); return T.dif(a, b, 90) < 200; }), await p.ev(async () => T.dif(await T.pic(1.3), await T.outPic(1.3), 90)));
    // キーフレームで弱める
    await p.ev(() => { base1.keyframes['fx.shake.amount'] = [{ s: 0, v: 60, ease: 'linear' }, { s: 1, v: 0, ease: 'linear' }]; }); R.is('強さを 0 にすると、もとの絵と同じ', await p.ev(async () => T.dif(await T.pic(2), P0)) < 5);
    await p.ev(() => { S.sel = new Set([base1.id]); renderInspector(); }); await p.click('[data-mfx="shake"]'); R.eq('外すと、キーフレームも残らない', await p.ev(() => [clipsOn('v1')[0].fx ?? null, Object.keys(clipsOn('v1')[0].keyframes)]), [null, []]); R.eq('絵も元どおり', await p.ev(async () => { window.base1 = clipsOn('v1')[0]; return T.dif(await T.pic(1), P0); }), 0);
    // モーションブラー：速く動く白い四角の幅が、動く向きにだけ広がる
    const wide = angle => p.ev(async a => {
      S.project.clips = []; const s = addGen('shape', { shape: 'rect' }, null, 0); Object.assign(s.shape, { w: 40, h: 40 }); s.anim.in.type = s.anim.out.type = 'none'; s.keyframes = { 'transform.x': [{ s: 0, v: 0, ease: 'linear' }, { s: 1, v: 600, ease: 'linear' }] }; if (a) s.fx = { mblur: { angle: a } };
      const k = (await T.still(.5)).getContext('2d'), row = k.getImageData(0, 180, 640, 1).data, col = k.getImageData(300, 0, 1, 360).data; let w = 0, sum = 0, h = 0; for (let x = 0; x < 640; x++) { if (row[x * 4] > 3) w++; sum += row[x * 4] / 255; } for (let y = 0; y < 360; y++) if (col[y * 4] > 3) h++; return { w, sum: +sum.toFixed(1), h };
    }, angle);
    const b0 = await wide(0), b1 = await wide(180), b2 = await wide(360); R.is('動く向きに、動いた分だけ広がる（1 コマ 20px の半分と全部）', near([b0.w, b1.w, b2.w], [40, 50, 60], 2), [b0, b1, b2]); R.is('明るさの合計と、縦の幅は変わらない', near([b1.sum, b2.sum], [b0.sum, b0.sum], .8) && near([b1.h, b2.h], [b0.h, b0.h], 1), [b0, b1, b2]);
    // グリッチ
    await p.ev(setup); await p.ev(() => { base1.fx = { glitch: { amount: 100, speed: 10, split: 80, lines: 50, seed: 7 } }; }); const g = await p.ev(async () => { const a = await T.pic(1), b = await T.pic(1.02), c = await T.pic(1.35), a2 = await T.pic(1), p0 = await (async () => { const f = base1.fx; delete base1.fx; const d = await T.pic(1); base1.fx = f; return d; })(); return [T.dif(a, p0), T.dif(a, a2), T.dif(a, b), T.dif(a, c), T.dif(a, await T.outPic(1), 120)]; });
    R.is('絵が乱れ、同じ時刻なら同じで、0.1 秒ごとに変わる', g[0] > 5000 && g[1] === 0 && g[2] === 0 && g[3] > 3000, g); await p.shot('glitch');
    R.is('画面と書き出しで、同じ乱れ方', g[4] < 6000, g);
    // 複合クリップ・速度ランプ・トランジションの中でも、時計が同じ
    R.is('速さを変えても、揺れの速さは変わらない', await p.ev(() => { const c = { ...base1, in: 0, out: 5, start: 0, speed: 2 }, r = { ...base1, in: 0, out: 5, start: 0, ramp: [{ s: 0, v: .5, e: 'linear' }, { s: 5, v: 3, e: 'smooth' }] }; return [1, 1.5].every(t => Math.abs(fxClock(c, t) - t) < 1e-6 && Math.abs(fxClock(r, t) - t) < 1e-6); })); R.is('用意', plain === 1);
  },

  async スコープ(R, open) {
    const p = await ready(open); await p.ev(setup); const w0 = (await p.box('#pvStage')).w;
    await p.ev(() => { toggleScope('wave'); toggleScope('vec'); }); await p.ev(async () => { await T.still(1); drawScopes(true); await __wait(120); }); R.is('プレビューの右に出て、プレビューは狭くなる', (await p.box('#pvStage')).w < w0 - 150 && (await p.box('#scWave')).w > 150);
    // 波形：左半分は 160,128,128 の明るさ、右半分は 32,64,192 の明るさの高さに線が出る
    const wave = () => p.ev(async () => { await T.still(1); drawScopes(true); await __wait(150); const d = $('#scWave').getContext('2d').getImageData(0, 0, 256, 128).data, at = x => { let y = -1, m = 200; for (let i = 0; i < 128; i++) { const a = d[(i * 256 + x) * 4 + 3]; if (a > m) { m = a; y = i; } } return 127 - y; }; return [at(60), at(200)]; });
    R.near('波形の高さが、明るさと合う', await wave(), [(.2126 * 160 + .7152 * 128 + .0722 * 128) / 2, (.2126 * 32 + .7152 * 64 + .0722 * 192) / 2], 1.5);
    await p.ev(() => { $('#scMode').value = 'rgb'; $('#scMode').onchange({ target: $('#scMode') }); }); R.near('RGB パレード：赤・緑・青の左半分', await p.ev(async () => { await __wait(150); const d = $('#scWave').getContext('2d').getImageData(0, 0, 256, 128).data, at = x => { let y = -1, m = 200; for (let i = 0; i < 128; i++) { const a = d[(i * 256 + x) * 4 + 3]; if (a > m) { m = a; y = i; } } return 127 - y; }; return [at(20), at(105), at(236)]; }), [80, 64, 96], 1.5);
    // ベクトルスコープ：真っ赤な絵にすると、R の向きに点が出る
    const vec = await p.ev(async () => { S.project.clips = []; addGen('color', { color: '#bf0000' }, null, 0); await T.still(1); drawScopes(true); await __wait(150); const d = $('#scVec').getContext('2d').getImageData(0, 0, 192, 192).data, q = rgbCC(hexRGB('#bf0000')), x = Math.round(96 + q[0] * 192 * .94), y = Math.round(96 - q[1] * 192 * .94); let a = 0; for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) a = Math.max(a, d[((y + v) * 192 + x + u) * 4 + 3]); return [a, x, y]; }); R.is('赤の目印の中に点が出る', vec[0] === 255, vec); await p.shot('scopes');
    // 再生中も動き、設定は端末に残る
    R.is('再生中も描き直す', await p.ev(async () => { S.project.clips = []; const c = addGen('color', { color: '#ffffff' }, null, 0); c.anim.in = { type: 'fade', dur: 2 }; seekTo(0); await __wait(200); const sum = () => { const d = $('#scWave').getContext('2d').getImageData(0, 0, 256, 128).data; let s = 0; for (let i = 0; i < 128; i++) if (d[(i * 256 + 20) * 4 + 3] > 200) s = Math.max(s, 127 - i); return s; }; play(1); await __wait(500); const a = sum(); await __wait(900); const b = sum(); pause(); return b > a + 15; }));
    await reopen(p); R.eq('端末の設定として残り、作品には入らない', await p.ev(() => [!$('#scopes').hidden, SC.mode, projectJson().includes('scope')]), [true, 'rgb', false]); await p.click('[data-act="toggleWave"]'); await p.click('#scopes [data-act="toggleVector"]'); R.eq('× で閉じる', await p.ev(() => $('#scopes').hidden), true);
  },
};
