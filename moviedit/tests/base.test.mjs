// 前からある機能が、同じように動くことを確かめる
import { kit, ready, spot } from './lib.mjs';

export default {
  async 差し替えとキーフレーム(R, open) {
    const p = await ready(open);
    // 素材の 2〜4 秒を使うクリップに、頭から 0.5 秒と 1.5 秒の所へキーフレームを打つ
    await p.ev(async () => {
      await T.fresh(); window.MA = await T.add(await T.video({ name: 'a', sec: 5 })); window.MB1 = await T.add(await T.video({ name: 'b', sec: 3, hue: 120 })); window.MC = await T.add(await T.video({ name: 'c', sec: 1, hue: 240 })); window.MD = await T.add(await T.video({ name: 'd', sec: 8 }));
      T.reset = () => { edit('t', () => { S.project.clips = []; }); addClip(MA, 0); edit('t', () => { for (const c of S.project.clips) { c.in = 2; c.out = 4; c.start = 1; } const v = ensureMotion(clipsOn('v1')[0]), a = clipsOn('a1')[0]; v.keyframes['transform.x'] = [{ s: 2.5, v: 100, ease: 'linear' }, { s: 3.5, v: 500, ease: 'hold' }]; a.keyframes = { 'audio.volume': [{ s: 2.5, v: -20, ease: 'linear' }, { s: 3.5, v: 0, ease: 'linear' }] }; a.duck = { volume: 0, kf: [{ s: 3, v: -3, ease: 'linear' }], db: 12 }; }); };
      T.at4 = () => { const v = clipsOn('v1')[0], a = clipsOn('a1')[0], r = c => (c.keyframes['transform.x'] || c.keyframes['audio.volume']).map(k => +(localOf(c, k.s) - c.start).toFixed(4)); return { in: v.in, out: v.out, v: r(v), a: a ? r(a) : null, d: a?.duck ? +(a.duck.kf[0].s - a.in).toFixed(4) : null, x: +kfVal(v, 'transform.x', v.start + 1, 0).toFixed(2) }; }; T.reset();
    });
    R.eq('差し替える前', await p.ev(() => T.at4()), { in: 2, out: 4, v: [.5, 1.5], a: [.5, 1.5], d: 1, x: 300 });
    const swap = id => p.ev(k => { T.reset(); replaceClip(clipsOn('v1')[0], window[{ A: 'MA', B: 'MB1', C: 'MC', D: 'MD' }[k]]); return T.at4(); }, id);
    R.eq('短い素材でイン点が動いても、キーフレームは同じ位置', await swap('B'), { in: 1, out: 3, v: [.5, 1.5], a: [.5, 1.5], d: 1, x: 300 });
    R.eq('もっと短くて縮むときも、頭からの位置は同じ', await swap('C'), { in: 0, out: 1, v: [.5, 1.5], a: [.5, 1.5], d: 1, x: 300 });
    R.eq('イン点が動かなければ、そのまま', await swap('D'), { in: 2, out: 4, v: [.5, 1.5], a: [.5, 1.5], d: 1, x: 300 });
    R.eq('取り消すと元に戻る', await p.ev(() => { T.reset(); const s = JSON.stringify(S.project.clips); replaceClip(clipsOn('v1')[0], MB1); undo(); return JSON.stringify(S.project.clips) === s; }), true);
  },

  async 組を選んだときのプレビューの枠(R, open) {
    const p = await ready(open);
    await p.ev(async () => { await T.fresh(); addClip(await T.add(await T.video({ name: 'a' })), 0); addGen('text', { preset: 'simple', content: 'A' }, null, 0); S.sel = new Set(); renderSelection(); zoomFit(); await T.still(1); });
    const box = () => p.ev(() => { const s = pvSel, r = s.getBoundingClientRect(), c = cv.getBoundingClientRect(); return s.style.display === 'none' ? null : [r.left - c.left, r.top - c.top, r.width / c.width, r.height / c.height].map(v => Math.round(v * 100) / 100); });
    R.eq('何も選ばなければ出ない', await box(), null);
    await p.click(...await spot(p, 'v1', 2)); R.eq('リンクした映像と音声の組が選ばれる', await p.ev(() => S.sel.size), 2);
    await p.ev(() => T.still()); R.eq('映像の枠が出る', await box(), [0, 0, 1, 1]);
    await p.shot('pair-frame');
    // 右下の角をつまんで縮める
    const c = await p.box('#pv'); await p.move(c.x + c.w - 2, c.y + c.h - 2); R.eq('角の上で、大きさを変えるカーソルになる', await p.ev(() => cv.style.cursor), 'nwse-resize');
    await p.drag([c.x + c.w - 2, c.y + c.h - 2], [c.x + c.w * .75, c.y + c.h * .75]); await p.ev(() => T.still());
    R.near('角のドラッグで、映像の大きさが変わる', await p.ev(() => clipsOn('v1')[0].transform.scale), 50, 2); R.eq('組の選択はそのまま', await p.ev(() => S.sel.size), 2); R.near('枠も合う', (await box()).slice(2), [.5, .5], .03);
    await p.drag([c.x + c.w * .4, c.y + c.h * .4], [c.x + c.w * .5, c.y + c.h * .4]); R.near('中をドラッグすると動く', await p.ev(() => clipsOn('v1')[0].transform.x), 320 + 64, 6); R.eq('音声は変わらない', await p.ev(() => clipsOn('a1')[0].transform ?? null), null);
    await p.key('Ctrl+Z'); await p.key('Ctrl+Z'); R.eq('取り消せる', await p.ev(() => clipsOn('v1')[0].transform.scale), 100);
    // 音声だけ、映像 2 つでは出ない
    await p.ev(() => { S.sel = new Set([clipsOn('a1')[0].id]); renderSelection(); }); R.eq('音声だけなら出ない', await box(), null);
    await p.ev(() => { S.sel = new Set([clipsOn('v1')[0].id, S.project.clips.at(-1).id]); renderSelection(); }); R.eq('映像を 2 つ選ぶと出ない', await box(), null);
  },

  async 編集(R, open) {
    const p = await ready(open);
    const [a, b] = await p.ev(async () => { await T.fresh(); const a = await T.add(await T.video({ name: 'a', hue: 0 })), b = await T.add(await T.video({ name: 'b', hue: 120 })); addClip(a, null); addClip(b, null); zoomFit(); return [a, b]; });
    R.eq('動画は映像と音声に並ぶ', await p.ev(() => T.clips().map(c => [c.t, c.s, c.e])), [['V1', 0, 4], ['A1', 0, 4], ['V1', 4, 8], ['A1', 4, 8]]);
    R.eq('コマの番号が時刻と合う', await p.ev(async () => [(await T.at(0)).n, (await T.at(1)).n, (await T.at(3.9)).n, (await T.at(4)).n, (await T.at(6.5)).n]), [0, 30, 117, 0, 75]);
    // 端をドラッグ：A の尻を 1 秒縮める
    const id = await p.ev(() => clipsOn('v1')[0].id), e1 = await spot(p, 'v1', 4), pps = await p.ev(() => S.pps);
    await p.drag([e1[0] - 3, e1[1]], [e1[0] - 3 - pps, e1[1]]);
    R.eq('トリミングでリンクした音声も縮む', await p.ev(() => T.clips().slice(0, 2).map(c => [c.e, c.out])), [[3, 3], [3, 3]]);
    await p.key('Ctrl+Z');
    R.eq('取り消すと戻る', await p.ev(() => T.clips()[0].e), 4);
    await p.drag([e1[0] - 3, e1[1]], [e1[0] - 3 - pps, e1[1]], { mods: 2 });
    R.eq('Ctrl+ドラッグで後ろも詰まる', await p.ev(() => T.clips().map(c => [c.s, c.e])), [[0, 3], [0, 3], [3, 7], [3, 7]]);
    await p.key('Ctrl+Z');
    // 移動・複製
    const m = await spot(p, 'v1', 6);
    await p.drag(m, [m[0] + pps * 1.5, m[1]]);
    R.eq('移動', await p.ev(() => T.clips().slice(2).map(c => c.s)), [5.5, 5.5]);
    await p.drag([m[0] + pps * 1.5, m[1]], [m[0] - pps * 5.5 + pps * 1.5, m[1]], { mods: 1 });
    R.eq('Alt+ドラッグで複製し、重なりは上書き', await p.ev(() => clipsOn('v1').map(c => [+c.start.toFixed(2), +clipEnd(c).toFixed(2)])), [[0, 4], [5.5, 9.5]].map((x, i) => i ? x : [0, 4]));
    await p.ev(() => { while (H.undo.length) undo(); });
    R.eq('すべて取り消すと空になる', await p.ev(() => S.project.clips.length), 0);
    await p.ev(() => { while (H.redo.length) redo(); undo(); undo(); });
    R.eq('やり直して 2 つ戻す', await p.ev(() => T.clips().map(c => c.s)), [0, 0, 4, 4]);
    // 分割・Q・W・リップル削除
    await p.ev(() => seekTo(2)); await p.key('Ctrl+Shift+A'); await p.key('Ctrl+K');
    R.eq('再生ヘッドで分割', await p.ev(() => clipsOn('v1').map(c => [c.start, c.in, c.out])), [[0, 0, 2], [2, 2, 4], [4, 0, 4]]);
    R.is('分けた後ろどうしがリンクする', await p.ev(() => { const v = clipsOn('v1'), a = clipsOn('a1'); return v.every((c, i) => c.linkId === a[i].linkId) && v[0].linkId !== v[1].linkId; }));
    await p.ev(() => seekTo(5)); await p.key('Q');
    R.eq('Q で前を削って詰める', await p.ev(() => clipsOn('v1').map(c => [c.start, c.in, c.out])), [[0, 0, 2], [2, 2, 4], [4, 1, 4]]);
    await p.ev(() => seekTo(3)); await p.key('W');
    R.eq('W で後ろを削って詰める', await p.ev(() => clipsOn('v1').map(c => [c.start, c.in, c.out])), [[0, 0, 2], [2, 2, 3], [3, 1, 4]]);
    await p.click(...await spot(p, 'v1', 2.5)); await p.key('Shift+Delete');
    R.eq('リップル削除', await p.ev(() => clipsOn('a1').map(c => [c.start, c.in, c.out])), [[0, 0, 2], [2, 1, 4]]);
    // スリップ
    await p.key('Y'); const s = await spot(p, 'v1', 3); await p.drag(s, [s[0] - pps * .5, s[1]]); await p.key('V');
    R.near('スリップは位置を変えずに中身をずらす', await p.ev(() => { const c = clipsOn('v1')[1]; return [c.start, c.in, c.out]; }), [2, 1, 4], .02);
    // 速度
    await p.ev(() => { const c = clipsOn('v1')[0]; S.sel = withLinks([c.id]); renderInspector(); }); await p.key('Ctrl+R'); await p.ev(() => { $('#spPct').value = 200; $('#spPct').oninput(); }); await p.click('#spOk');
    R.eq('2 倍速で半分の長さになり、後ろが詰まる', await p.ev(() => clipsOn('v1').map(c => [c.start, clipEnd(c), c.speed])), [[0, 1, 2], [1, 4, 1]]);
    R.eq('2 倍速のコマ', await p.ev(async () => (await T.at(.5)).n), 30);
    // コピーと貼り付け・グループ・無効・マーカー
    await p.ev(() => { S.sel = withLinks([clipsOn('v1')[1].id]); seekTo(6); }); await p.key('Ctrl+C'); await p.key('Ctrl+V');
    R.eq('貼り付け', await p.ev(() => clipsOn('v1').map(c => c.start)), [0, 1, 6]);
    await p.key('Shift+E'); R.is('無効にする', await p.ev(() => clipsOn('v1')[2].disabled && clipsOn('a1')[2].disabled));
    await p.ev(() => seekTo(1.5)); await p.key('M'); await p.key('I'); await p.ev(() => seekTo(3)); await p.key('O');
    R.eq('マーカーとイン・アウト', await p.ev(() => [S.project.markers.length, S.project.inPoint, S.project.outPoint]), [1, 1.5, 3]);
    R.is('素材が 2 つある', a !== b && id);
  },

  async 見た目(R, open) {
    const p = await ready(open);
    await p.ev(async () => {
      await T.fresh(); const v = await T.add(await T.video({ name: 'a', hue: 200 })), g = await T.add(await T.image('#ff0000', 'red')), h = await T.add(await T.image('#0000ff', 'blue'));
      addClip(v, null); addClip(g, null, 'v1'); addClip(h, null, 'v1'); zoomFit();
    });
    R.near('画像の色', await p.ev(() => T.px(5, .5, .5)), [255, 0, 0], 2);
    await p.ev(() => { const [, a, b] = clipsOn('v1'); edit('t', () => putTransition('v1', a, b, 'crossfade', 1)); });
    R.near('クロスフェードの真ん中は半分ずつ', await p.ev(() => T.px(9, .5, .5)), [128, 0, 128], 4);
    await p.ev(() => { const c = clipsOn('v1')[1]; ensureMotion(c); edit('t', () => { c.keyframes['transform.opacity'] = [{ s: 0, v: 0, ease: 'linear' }, { s: 2, v: 100, ease: 'linear' }]; }); });
    R.near('不透明度のキーフレーム', await p.ev(() => T.px(5, .5, .5)), [128, 0, 0], 4);
    await p.ev(() => { edit('t', () => { const c = clipsOn('v1')[1]; c.keyframes = {}; c.transform.scale = 50; c.transform.x = 160; }); });
    R.eq('大きさと位置', await p.ev(async () => [(await T.px(5, .25, .5))[0] > 250, (await T.px(5, .75, .5))[0]]), [true, 0]);
    // 隠す範囲
    const cid = await p.ev(() => { const c = addGen('censor', { mode: 'fill' }, null, 0); edit('t', () => { c.censor.color = '#00ff00'; c.censor.x = 320; c.censor.y = 180; c.censor.w = 200; c.censor.h = 100; }); return c.id; });
    R.near('塗りつぶし', await p.ev(() => T.px(1, .5, .5)), [0, 255, 0], 2);
    R.is('範囲の外は隠れない', await p.ev(async () => { const c = await T.px(1, .9, .1); return c[2] > 150; }));
    await p.ev(id => edit('t', () => { clipById(id).censor.mode = 'mosaic'; clipById(id).censor.strength = 30; }), cid);
    R.is('モザイク', await p.ev(async () => { const c = await T.px(1, .5, .5); return c[1] < 250; }));
    // 文字・図形・字幕
    await p.ev(() => { edit('t', () => { S.project.clips = S.project.clips.filter(c => isMedia(c)); }); addGen('shape', { shape: 'rect' }, null, 4); const c = selClips()[0]; edit('t', () => { c.anim.in.type = c.anim.out.type = 'none'; c.shape.fill = '#ffff00'; }); });
    R.near('図形', await p.ev(() => T.px(6, .5, .5)), [255, 255, 0], 2);
    await p.ev(async () => { await importSubtitles(new File(['1\n00:00:01,000 --> 00:00:02,000\nこんにちは\n\n2\n00:00:02,500 --> 00:00:03,000\nさようなら\n'], 'a.srt')); });
    R.eq('字幕の時刻', await p.ev(() => S.project.clips.filter(c => c.kind === 'subtitle').map(c => [c.start, clipEnd(c), c.text.content])), [[1, 2, 'こんにちは'], [2.5, 3, 'さようなら']]);
    R.eq('字幕の書き出し', await p.ev(() => subtitleText(tracksOf('subtitle')[0].id, 'srt')), '1\n00:00:01,000 --> 00:00:02,000\nこんにちは\n\n2\n00:00:02,500 --> 00:00:03,000\nさようなら\n');
    R.is('字幕が下に描かれる', await p.ev(async () => { const c = await T.still(1.5), x = c.getContext('2d'), d = x.getImageData(c.width * .3, c.height * .8, c.width * .4, c.height * .18).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 240 && d[i + 1] > 240 && d[i + 2] > 240) n++; return n > 50; }));
    await p.shot('base-look');
  },

  async 音声(R, open) {
    const p = await ready(open);
    await p.ev(async () => { await T.fresh(); const a = await T.add(T.wav(T.clicks(4, .5, .25), 'click')), b = await T.add(T.wav(T.tone(4), 'tone')); addClip(a, null); addClip(b, 0, addTrack('audio').id); zoomFit(); tracksOf('audio')[1].muted = true; });
    R.near('音の鳴る時刻', await p.ev(async () => T.hits(await T.mix(0, 4))), [.25, .75, 1.25, 1.75, 2.25, 2.75, 3.25, 3.75], .002);
    await p.ev(() => { const c = clipsOn('a1')[0]; S.sel = new Set([c.id]); edit('t', () => { c.speed = 2; }); });
    R.near('2 倍速の音', await p.ev(async () => T.hits(await T.mix(0, 2))), [.125, .375, .625, .875, 1.125, 1.375, 1.625, 1.875], .002);
    await p.ev(() => edit('t', () => { clipsOn('a1')[0].audio.pitch = 'keep'; }));
    R.is('高さを保つ速度変更でも、鳴る回数と時刻が合う', await p.ev(async () => { const h = T.hits(await T.mix(0, 2), 48000, .1); return [.125, .625, 1.125, 1.625].every(t => h.some(x => Math.abs(x - t) < .03)); }));
    await p.ev(() => { tracksOf('audio')[1].muted = false; tracksOf('audio')[0].muted = true; const c = clipsOn(tracksOf('audio')[1].id)[0]; edit('t', () => { c.audio.fadeIn = 1; c.audio.volume = -6; }); });
    R.near('音量とフェード', await p.ev(async () => { const d = await T.mix(0, 4); return [T.rms(d, .45, .55), T.rms(d, 2, 3)]; }), [.354 * .5 * .5, .354 * .5], .01);
    R.near('左だけに寄せる', await p.ev(async () => { clipsOn(tracksOf('audio')[1].id)[0].audio.pan = -100; const b = await renderAudioSegment(2, 3); return T.rms(b.getChannelData(1), 0, 1); }), 0, .001);
    await p.ev(() => { P.t = 0; seekTo(0); play(1); }); await p.until(() => S.t > .8);
    R.is('再生すると音が予約されている', await p.ev(() => anodes.length === 2 && P.acRun)); await p.key('Space'); R.is('Space で止まる', await p.ev(() => !P.playing));
  },

  async 保存と書き出し(R, open) {
    const p = await ready(open);
    await p.ev(async () => { await T.fresh(); $('#pname').value = S.project.name = '確認用'; const a = await T.add(await T.video({ name: 'a', hue: 0, sec: 3 })), b = await T.add(await T.video({ name: 'b', hue: 120, sec: 3 })); addClip(a, null); addClip(b, null); edit('t', () => { const [x, y] = clipsOn('v1'); y.in = clipsOn('a1')[1].in = 1; y.out = y.out; }); zoomFit(); await flushSave(); });
    const f = await p.ev(async () => { const f = await T.export(); window.__f = f; const fr = await T.frames(f, [.01, 1.01, 2.51, 3.01, 4.51]), m = new MB.Input({ source: new MB.BlobSource(f), formats: MB.ALL_FORMATS }), v = await m.getPrimaryVideoTrack(); return { n: fr.map(c => T.read(c).n), hue: fr.map(c => T.read(c).band.slice(0, 3).map(v => v > 128)), w: await v.getDisplayWidth(), h: await v.getDisplayHeight(), dur: await m.computeDuration(), name: f.name, hits: T.hits(await T.sound(f)) }; });
    R.eq('書き出したコマの番号', f.n, [0, 30, 75, 30, 75]);
    R.eq('書き出した素材の順番', f.hue.map(h => h.join()), ['true,false,false', 'true,false,false', 'true,false,false', 'false,true,false', 'false,true,false']);
    R.eq('大きさ', [f.w, f.h], [640, 360]); R.near('長さ', f.dur, 5, .06);
    R.is('書き出した音の時刻', [0.5, 1.5, 2.5, 3.5, 4.5].every(t => f.hits.some(h => Math.abs(h - t) < .06)), f.hits);
    const before = await p.ev(async () => { await flushSave(); return { json: projectJson(), cur: CUR }; });
    // プロジェクトファイル・素材ごと保存
    await p.key('Ctrl+S'); await p.until(() => __made.some(f => f.name.endsWith('.json')));
    await p.ev(async () => { window.__pj = __made.at(-1); __made.length = 0; await saveBundle(); window.__bd = __made[0]; });
    const r = await p.ev(async () => { await openProjectFile(__bd); for (let i = 0; i < 300 && S.project.media.some(m => mediaRt.get(m.id)?.status !== 'ready' || mediaRt.get(m.id).audio === 'loading'); i++) await __wait(20); return { cur: CUR, clips: JSON.stringify(S.project.clips), tracks: JSON.stringify(S.project.tracks), n: (await T.at(4)).n, media: S.project.media.map(m => mediaRt.get(m.id).status) }; });
    R.eq('素材ごと保存したものを開くと同じ', [r.clips, r.tracks], [JSON.stringify(JSON.parse(before.json).clips), JSON.stringify(JSON.parse(before.json).tracks)]); R.eq('素材も開く', [r.media, r.n], [['ready', 'ready'], 60]); R.is('別のプロジェクトになる', r.cur !== before.cur);
    // 読み込み直しても続きから
    await p.goto('/moviedit/?project=' + before.cur); await p.until(() => CUR && !loadingProject && S.project.media.length === 2 && S.project.media.every(m => mediaRt.get(m.id)?.status === 'ready')); await kit(p);
    R.eq('開き直しても同じ', await p.ev(() => projectJson()), before.json); R.eq('絵も同じ', await p.ev(async () => (await T.at(4)).n), 60);
    await p.ev(() => showHome()); await p.until(() => $$('#projList .card').length >= 2); await p.shot('base-home');
    R.is('一覧に出る', await p.ev(() => $('#projList').textContent.includes('確認用')));
  },

  async 再生(R, open) {
    const p = await ready(open);
    await p.ev(async () => { await T.fresh(); const a = await T.add(await T.video({ name: 'a', sec: 3 })), b = await T.add(await T.video({ name: 'b', hue: 120, sec: 3 })); addClip(a, null); addClip(b, null); zoomFit(); seekTo(0); });
    await p.key('Space');
    const got = await p.ev(async () => { const o = []; for (let i = 0; i < 24; i++) { await __wait(180); if (!P.playing) break; const t = S.t, r = T.read(cv); o.push([+t.toFixed(3), r.n, r.band[0] > 128 ? 0 : 1]); } return o; });
    const diff = got.filter(g => g[0] > .4 && Math.abs(g[0] - 3) > .3).map(g => Math.abs(g[1] - (g[0] - (g[2] ? 3 : 0)) * 30));
    R.is('再生中のコマが時計と合う', diff.length > 8 && diff.filter(d => d <= 4).length >= diff.length * .8, got);
    await p.until(() => !P.playing); R.near('終わりで止まる', await p.ev(() => S.t), 6, .05);
  },
};
