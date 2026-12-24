// 複合クリップ（ネスト）
import { ready, reopen, spot, menu } from './lib.mjs';
import { build } from './compat.test.mjs';
const TS = [0, .4, 1.5, 2.6, 3.7, 4.1, 4.9, 5.7, 6.2, 7.3, 8.5, 9.6];
// 絵と音を控える・控えたものと比べる
const tools = p => p.ev(() => {
  T.wait = async () => { await readyStretch(); for (let i = 0; i < 400 && P.playing; i++) await __wait(20); };
  T.keep = async ts => { await T.wait(); const px = []; for (const t of ts) { const c = await T.still(t); px.push(c.getContext('2d').getImageData(0, 0, c.width, c.height).data); } const b = await renderAudioSegment(0, Math.max(...ts) + .4); return { px, au: [0, 1].map(c => b.getChannelData(c)) }; };
  // 差のいちばん大きい所と、8 より違う画素の割合
  T.diff = (a, b) => ({ max: Math.max(...a.px.map((d, i) => { let m = 0; for (let k = 0; k < d.length; k++) m = Math.max(m, Math.abs(d[k] - b.px[i][k])); return m; })), part: a.px.map((d, i) => { let n = 0; for (let k = 0; k < d.length; k += 4) if (Math.max(Math.abs(d[k] - b.px[i][k]), Math.abs(d[k + 1] - b.px[i][k + 1]), Math.abs(d[k + 2] - b.px[i][k + 2])) > 8) n++; return +(n / d.length * 400).toFixed(2); }), au: Math.max(...a.au.map((d, i) => { let m = 0; for (let k = 0; k < d.length; k++) m = Math.max(m, Math.abs(d[k] - (b.au[i][k] || 0))); return m; })) });
});
const names = p => p.ev(() => S.project.clips.map(c => [trackName(track(c.trackId)), clipLabel(c), +c.start.toFixed(3), +clipEnd(c).toFixed(3)]));
export default {
  async 見た目と音が変わらない(R, open) {
    const p = await ready(open); await tools(p); await p.ev(build);
    await p.ev(async ts => { window.__a = await T.keep(ts); }, TS);
    await p.key('Ctrl+Shift+A'); await p.key('Ctrl+A'); await p.ev(() => makeCompound('ぜんぶ'));
    const n1 = await names(p); R.eq('映像と音声の 2 つになる', n1.map(n => [n[1], n[2]]), [['ぜんぶ', 0], ['ぜんぶ', 0]]);
    const d = await p.ev(async ts => { window.__b = await T.keep(ts); return T.diff(__a, __b); }, TS); await p.shot('nest-all');
    R.is('絵が同じ（透明の計算の丸めだけ）', d.max <= 6, d); R.is('音が同じ', d.au < 1e-4, d.au);
    // もう 1 段
    await p.key('Ctrl+A'); await p.ev(() => makeCompound('外')); const d2 = await p.ev(async ts => T.diff(__a, await T.keep(ts)), TS); R.is('2 段の入れ子でも同じ', d2.max <= 8 && d2.au < 1e-4, d2);
    // 書き出し：もとのままと、入れ子のものを比べる
    const e = await p.ev(async () => { const f = await T.export({ mbps: 12 }), s = await T.sound(f); while (H.undo.length > 0 && S.project.clips.length < 5) undo(); await T.wait(); const g = await T.export({ mbps: 12 }), u = await T.sound(g), ts = [.5, 2.6, 3.9, 6.2, 8.2], A = await T.frames(f, ts), B = await T.frames(g, ts), mean = A.map((c, i) => { const a = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, b = B[i].getContext('2d').getImageData(0, 0, c.width, c.height).data; let s = 0; for (let k = 0; k < a.length; k++) s += Math.abs(a[k] - b[k]); return +(s / a.length).toFixed(2); }); let m = 0; for (let k = 4800; k < Math.min(s.length, u.length) - 4800; k++) m += Math.abs(s[k] - u[k]); return { mean, au: m / s.length, n: S.project.clips.length }; });
    R.is('書き出した絵と音も同じ', e.n > 5 && e.mean.every(v => v < 1.5) && e.au < .01, e);
    // 分解
    await p.key('Ctrl+A'); await p.ev(() => makeCompound('また')); await p.key('Ctrl+A'); await p.ev(() => breakCompound());
    const d3 = await p.ev(async ts => T.diff(__a, await T.keep(ts)), TS); R.is('分解しても、絵と音が同じ', d3.max <= 3 && d3.au < 1e-4, d3);
  },

  async 作る・開く・直す(R, open) {
    const p = await ready(open); await tools(p);
    await p.ev(async () => { await T.fresh(); layout.th = 380; applyLayout(); const a = await T.add(await T.video({ name: 'a', hue: 0, sec: 4 })), b = await T.add(await T.video({ name: 'b', hue: 120, sec: 4 })), c = await T.add(await T.image('#0000ff', 'c')); addClip(a, 0); addClip(b, null); addClip(c, 2, addTrack('video').id); selClips()[0].out = 3; afterEdit(); zoomFit(); seekTo(5); });
    // 右クリックで作る（V1 の 2 つ）
    await p.ev(() => { S.sel = withLinks(clipsOn('v1').map(c => c.id)); renderSelection(); }); await menu(p, await spot(p, 'v1', 1), '複合クリップにする…'); await p.fill('#askV', 'まとめ'); await p.click('#askOk');
    R.eq('同じトラックに置かれる', await names(p), [['V2', 'c.png', 2, 5], ['V1', 'まとめ', 0, 8], ['A1', 'まとめ', 0, 8]]); await p.ev(() => T.wait());
    R.eq('上のクリップが前のまま', await p.ev(async () => [(await T.at(1)).n, (await T.px(3, .5, .5))[2] > 200, (await T.at(6)).n]), [30, true, 60]);
    await p.until(() => mediaRt.get(clipsOn('v1')[0].mediaId).strip.length > 1); await p.shot('nest-timeline');
    R.is('素材ビンにタイムラインとして出る', await p.ev(() => $$('#binGrid .card').map(c => c.querySelector('.nm').textContent)).then(x => x.includes('まとめ') && x.includes('タイムライン 1')));
    // ダブルクリックで中を開く。再生ヘッドは同じコマ
    await p.ev(() => seekTo(5)); await p.dbl(...await spot(p, 'v1', 6)); R.eq('ダブルクリックで中が開く', await p.ev(() => [seqName(curSeq()), S.t, clipsOn(vtracks()[0].id).length, (PROJ.tabs || []).length]), ['まとめ', 5, 2, 2]);
    R.eq('中の絵', await p.ev(async () => (await T.at(5)).n), 30);
    // 中を直すと、外にも反映される
    await p.ev(() => { edit('t', () => { const c = clipsOn(vtracks()[0].id)[1]; for (const x of [c, ...partners(c)]) { x.in = 1; x.out = 3; } }); }); await p.click('#seqTabs [data-seq="main"]'); await p.ev(() => T.wait());
    R.eq('外の絵と音に反映される', await p.ev(async () => [(await T.at(5.5)).n, T.hits(await T.mix(4, 6), 48000, .3).length]), [75, 4]);
    R.eq('短くなっても、置いたクリップは縮まない（足りない所は空）', await p.ev(async () => [clipEnd(clipsOn('v1')[0]), await T.px(7, .1, .1), T.rms(await T.mix(6.5, 7.5), 0, 1)]), [8, [0, 0, 0], 0]);
    await p.key('Ctrl+Z'); R.eq('取り消しは、中のタイムラインで行われる', await p.ev(() => [seqName(curSeq()), clipsOn(vtracks()[0].id)[1].in]), ['まとめ', 0]); await p.click('#seqTabs [data-seq="main"]'); await p.ev(() => T.wait()); R.eq('外も戻る', await p.ev(async () => (await T.at(5.5)).n), 45);
    // 動画のクリップと同じように扱える：速度・トリミング・位置・フィルター・トランジション
    await p.ev(() => { edit('t', () => { const v = clipsOn('v1')[0]; ensureMotion(v); for (const x of [v, ...partners(v)]) x.speed = 2; v.transform.scale = 50; v.transform.x = 160; v.filters.brightness = 70; }); }); R.eq('2 倍速・半分の大きさ・暗く', await p.ev(async () => { const r = await T.at(1, [0, .25, .5, .5]); return [r.n, r.band[0] < 190 && r.band[0] > 150, T.hits(await T.mix(.1, 2), 48000, .3).map(t => Math.round((t + .1) * 4) / 4).slice(0, 3)]; }), [60, true, [.25, .5, .75]]); await p.key('Ctrl+Z');
    await p.ev(() => { edit('t', () => { S.project.clips = S.project.clips.filter(c => c.name !== 'c.png'); const [v] = clipsOn('v1'); splitLinked(v, 4); const [x, y] = clipsOn('v1'); for (const c of [y, ...partners(y)]) { c.in = 1; c.out = 3; } putTransition('v1', x, y, 'crossfade', 1); }); }); R.is('複合クリップどうしのトランジション', await p.ev(async () => { const c = await T.px(4, .9, .5); return c[0] > 100 && c[0] < 200; }), await p.ev(() => T.px(4, .9, .5)));
    await p.key('Ctrl+Z');
    // 自分自身は置けない
    const cur = await p.ev(() => clipsOn('v1')[0].mediaId); await p.ev(() => { S.sel = withLinks([clipsOn('v1')[0].id]); copySel(); }); await p.ev(id => openSeq(id), cur); const k = await p.ev(() => S.project.clips.length);
    await p.key('Ctrl+V'); await p.ev(() => addClip('main', 0)); R.eq('自分自身を含むものは、置けない・貼れない', await p.ev(() => [S.project.clips.length, T.toast().includes('自分自身')]), [k, true]);
    R.is('使っているタイムラインは消せない', await p.ev(() => { deleteSeq(curSeq()); return seqIds().length === 2; }));
    // タブを閉じる・素材ビンから開く
    await p.click(`#seqTabs [data-seqclose="${cur}"]`); R.eq('タブを閉じると、残りのタブへ', await p.ev(() => [curSeq(), PROJ.tabs, seqIds().length]), ['main', ['main'], 2]);
    await p.dbl(`#binGrid .card[data-id="${cur}"]`); R.eq('素材ビンのダブルクリックで開く', await p.ev(() => seqName(curSeq())), 'まとめ'); await p.ev(() => openSeq('main'));
    await menu(p, `#binGrid .card[data-id="${cur}"]`, 'ソースモニターで開く'); await p.key('Shift+Right'); R.eq('ソースモニターでも見られる', await p.ev(async () => { for (let i = 0; i < 200 && srcBusy; i++) await __wait(10); return [SM.on, T.read(srcCv).n]; }), [true, 5]);
    await p.ev(() => srcSeek(0)); await p.key('Space'); const sp = await p.ev(async () => { const o = []; for (let i = 0; i < 18; i++) { await __wait(140); o.push([SM.t, T.read(srcCv).n]); } return o; }); await p.key('Space'); R.is('ソースモニターでの再生', sp.filter(g => g[0] > .5 && Math.abs(g[1] - g[0] * 30) <= 5).length >= 4, sp);
    await p.ev(() => { srcMark('in', 1); srcMark('out', 2); seekTo(9); }); await p.key('.'); R.eq('範囲を決めて置く', await p.ev(() => { const c = clipsOn('v1').at(-1); return [c.start, c.in, c.out, clipLabel(c)]; }), [9, 1, 2, 'まとめ']); await p.key('Ctrl+Z'); await p.ev(() => showMonitor('program'));
    // 再生
    await p.ev(() => { edit('t', () => { S.project.clips = S.project.clips.filter(c => c.name !== 'c.png'); }); seekTo(2.5); }); await p.ev(() => T.wait()); await p.key('Space');
    const g = await p.ev(async () => { const o = []; for (let i = 0; i < 20; i++) { await __wait(150); const t = S.t, r = T.read(cv); o.push([+t.toFixed(2), r.n, r.band[0] > 128 ? 0 : 1]); } return { o, a: anodes.length }; }); await p.key('Space');
    const ok = g.o.filter(x => x[0] > 3 && Math.abs(x[0] - 4) > .35); R.is('再生中も、中の動画が時計と合い、境目で切り替わる', g.a === 1 && ok.length > 5 && ok.filter(x => Math.abs(x[1] - (x[0] - x[2] * 4) * 30) <= 5).length >= ok.length * .75 && ok.some(x => x[2] === 1), g.o);
    // 名前・保存
    await p.ev(() => { edit('t', () => { seqById(clipsOn('v1')[0].mediaId).name = '新しい名前'; }); renderTimeline(); }); R.eq('名前を変えると、クリップの名前も変わる', (await names(p))[0][1], '新しい名前');
    const s0 = await p.ev(async () => { await T.wait(); return { j: projectJson(), n: (await T.at(5.5)).n }; }); await reopen(p); await tools(p); await p.ev(() => T.wait());
    R.eq('開き直しても同じ', await p.ev(async () => ({ j: projectJson(), n: (await T.at(5.5)).n })), s0); R.eq('音も戻る', await p.ev(async () => T.hits(await T.mix(.1, 2.1), 48000, .3).length), 4);
    await p.ev(async () => { await saveBundle(); await openProjectFile(__made.at(-1)); await T.wait(); }); R.eq('素材ごと保存しても同じ', await p.ev(async () => (await T.at(5.5)).n), 45);
    R.is('入れ子が輪になった壊れたファイルでも開く', await p.ev(async () => { const d = JSON.parse(projectJson()), e = d.seqs.find(x => x.data); e.data.clips.push({ ...e.data.clips[0], id: 'loop', mediaId: 'main' }); await loadProjectData(d, uid(), 1, true); await T.still(1); return !everyClip().some(c => c.id === 'loop') || !seqUses(e.id, 'main'); }));
  },

  async 音量と置き場所(R, open) {
    const p = await ready(open); await tools(p);
    await p.ev(async () => { await T.fresh(); const a = await T.add(T.wav(T.tone(4, 300, .4), 'a')), b = await T.add(T.wav(T.tone(4, 500, .4), 'b')), c = await T.add(T.wav(T.tone(4, 800, .3), 'c')), v = await T.add(await T.image('#f00', 'v')); addClip(a, 0); addClip(b, 0, addTrack('audio').id); addClip(c, 0, addTrack('audio').id); addClip(v, 0); const [x, y, z] = tracksOf('audio'); x.volume = -6; x.pan = -60; y.volume = -3; y.pan = 40; z.muted = true; selClips()[0].out = 4; afterEdit(); zoomFit(); window.__a = await T.keep([1, 3]); });
    const same = async (name, fn) => { await p.ev(fn); const d = await p.ev(async () => T.diff(__a, await T.keep([1, 3]))); R.is(name, d.au < 1e-3 && d.max <= 2, d); };
    await same('音量・パン・ミュートの違うトラックをまとめても、同じ音', () => { S.sel = new Set(S.project.clips.map(c => c.id)); makeCompound('x'); });
    R.eq('外は、何も付いていないトラック', await p.ev(() => { const t = track(S.project.clips.find(isAudioClip).trackId); return [t.volume, t.pan, t.muted]; }), [0, 0, false]);
    await same('分解しても同じ音', () => { S.sel = new Set(S.project.clips.map(c => c.id)); breakCompound(); }); await p.ev(() => { while (H.undo.length) undo(); });
    await p.ev(async () => { while (H.redo.length) redo(); while (H.undo.at(-1)?.label.includes('複合')) undo(); tracksOf('audio')[2].muted = false; tracksOf('audio')[1].solo = true; afterEdit(); window.__a = await T.keep([1, 3]); });
    await same('ソロがあっても同じ音', () => { S.sel = new Set(S.project.clips.map(c => c.id)); makeCompound('y'); });
    // 重なるクリップを残して作る
    await p.ev(async () => { await T.fresh(); for (const [n, c] of [['a', '#f00'], ['b', '#0f0'], ['c', '#00f']]) { const id = await T.add(await T.image(c, n)); addClip(id, null, 'v1'); } S.sel = new Set([clipsOn('v1')[0].id, clipsOn('v1')[2].id]); makeCompound('とび'); });
    R.eq('間に残したクリップがあるときは、空いたトラックに置く', await names(p), [['V1', 'b.png', 5, 10], ['V2', 'とび', 0, 15]]); R.eq('見え方は同じ', await p.ev(async () => [(await T.px(2, .5, .5))[0], (await T.px(7, .5, .5))[1], (await T.px(12, .5, .5))[2]]), [255, 255, 255]);
    // 外のクリップとつながるトランジション
    await p.ev(() => { while (H.undo.length > 3) undo(); edit('t', () => { const c = clipsOn('v1'); putTransition('v1', c[0], c[1], 'crossfade', 1); putTransition('v1', c[1], c[2], 'crossfade', 1); }); S.sel = new Set(clipsOn('v1').slice(0, 2).map(c => c.id)); makeCompound('つなぎ'); });
    R.eq('中のトランジションは中へ、外とのものは付け替える', await p.ev(() => [S.project.transitions.map(t => [clipLabel(clipById(t.fromClipId)), clipLabel(clipById(t.toClipId))]), seqData(clipsOn('v1')[0].mediaId).transitions.length]), [[['つなぎ', 'c.png']], 1]); R.is('外とのクロスフェードの絵', await p.ev(async () => { const c = await T.px(10, .5, .5); return Math.abs(c[1] - 128) < 6 && Math.abs(c[2] - 128) < 6; }), await p.ev(() => T.px(10, .5, .5)));
    // 字幕だけ・モザイクの注意・フリーズフレーム・逆再生
    await p.ev(() => { addGen('censor', { mode: 'mosaic' }, null, 0); makeCompound('隠す'); }); R.is('モザイクだけをまとめると、注意を出す', await p.ev(() => T.toast().includes('一緒に入れた映像だけ')));
    await p.ev(async () => { await T.fresh(); const v = await T.add(await T.video({ name: 'v', hue: 60, sec: 3 })); addClip(v, 0); S.sel = new Set(S.project.clips.map(c => c.id)); makeCompound('動画'); await T.wait(); seekTo(1); await freezeFrame(); }); R.eq('フリーズフレーム', await p.ev(async () => [(await T.at(2)).n, clipsOn('v1').length]), [30, 3]);
    await p.ev(async () => { undo(); S.sel = withLinks([clipsOn('v1')[0].id]); await reverseClips(); }); R.near('逆再生', await p.ev(async () => [(await T.at(0)).n, (await T.at(2)).n]), [89, 29], 1);
    await p.key('Ctrl+Z'); R.eq('元の向きに戻る', await p.ev(async () => [(await T.at(2)).n, isSeqClip(clipsOn('v1')[0])]), [60, true]);
  },
};
