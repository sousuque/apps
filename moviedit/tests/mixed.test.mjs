// 機能を組み合わせたとき、版の履歴、録音、大きな作品、壊れた作品
import { ready, reopen } from './lib.mjs';
export default {
  async 組み合わせ(R, open) {
    const p = await ready(open);
    // 大きさと fps の違うタイムラインを入れ子にし、ランプ・トランジション・字幕・範囲の書き出しを重ねる
    await p.ev(async () => {
      await T.fresh(320, 180, 60); S.project.name = '組み合わせ'; const a = await T.add(await T.video({ name: 'a', hue: 0, sec: 6, f: 60 })), b = await T.add(await T.video({ name: 'b', hue: 120, sec: 6 })); addClip(a, 0);
      await importSubtitles(new File(['1\n00:00:01,000 --> 00:00:03,000\n字幕\n'], 'a.srt')); edit('t', () => { const s = S.project.clips.at(-1); setOver(s, 'color', '#ff00ff'); setRamp(clipsOn('v1')[0], [{ s: 0, v: 1 }, { s: 6, v: 2 }]); }); S.sel = new Set(S.project.clips.map(c => c.id)); makeCompound('小さい版');
      const inner = clipsOn('v1')[0].mediaId; let e = null; edit('t', () => { e = addSeq('本編', { settings: { width: 640, height: 360, fps: 30, background: '#000000' } }); }); openSeq(e.id); const vt = vtracks()[0].id;
      addClip(inner, 0); addClip(b, null); edit('t', () => { const [x, y] = clipsOn(vt); y.in = 1; for (const c of partners(y)) c.in = 1; putTransition(vt, x, y, 'crossfade', 1); }); await readyStretch(); window.__in = inner; window.__vt = vt;
    });
    const D = await p.ev(() => clipEnd(clipsOn(__vt)[0])); R.near('ランプの長さ', D, 4, .01);
    R.eq('fps と大きさの違う入れ子でも、同じコマ', await p.ev(async () => { const o = []; for (const t of [0, 1, 2, 3]) { const r = await T.at(t); const c = seqData(__in).clips.find(c => !c.text && c.ramp && !c.audio?.pitch) || seqData(__in).clips.find(c => c.ramp); o.push(Math.abs(r.n - Math.floor(srcAt(c, t) * 60 + 1e-3)) <= 1); } return o; }), [true, true, true, true]);
    R.is('中の字幕の色が出る', await p.ev(async () => { const c = await T.still(2), d = c.getContext('2d').getImageData(0, Math.round(c.height * .75), c.width, Math.round(c.height * .2)).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] < 60 && d[i + 2] > 200) n++; return n > 30; }));
    const e = await p.ev(async () => { S.project.inPoint = 1; S.project.outPoint = 5; const f = await T.export({ range: 'inout' }), fr = await T.frames(f, [.02, 1.02, 3.6]), s = await T.sound(f), now = []; for (const t of [1, 2, 4.6]) now.push((await T.at(t)).n); const m = await T.mix(1, 5); __made.length = 0; EX.kind = 'wav'; EX.range = 'inout'; await runWavExport(exportSettings(), 'x'); const w = await T.sound(__made[0]); EX.kind = 'video'; let dw = 0; for (let i = 0; i < Math.min(w.length, m.length); i++) dw = Math.max(dw, Math.abs(w[i] - m[i])); return { ex: fr.map(c => T.read(c).n), now, len: s.length / 48000, dw, wl: w.length / 48000, a: T.hits(m, 48000, .2), b: T.hits(s, 48000, .2) }; });
    R.near('範囲を決めて書き出したコマ', e.ex, e.now, 1); R.near('長さ', [e.len, e.wl], [4, 4], .06); R.is('WAV は、画面で鳴る音と同じ', e.dw < 2e-4, e.dw); R.is('動画の音の時刻も同じ', e.a.length > 5 && e.a.filter(t => e.b.some(x => Math.abs(x - t) < .05)).length >= e.a.length - 1, [e.a, e.b]);
    // 並べ替え・ロール・分割をしても、リンク・トランジションが崩れない
    R.is('編集を重ねても、映像と音声がそろう', await p.ev(() => { addTrack('video'); moveTrack(__vt, 1); S.sel = new Set(); seekTo(2); splitAtPlayhead(true); const [x, y] = clipsOn(__vt); const s = rollSet(x, 'R', false); s.heads.forEach(({ c, ref }) => { c.start = q(ref.start + .5); c.in = srcAfter(ref, ref.in, .5); }); s.tails.forEach(({ c, ref, end }) => { c.out = srcAfter(ref, ref.in, end + .5 - ref.start); }); afterEdit(); return clipsOn(__vt).every(c => { const a = partners(c); return a.length === 1 && Math.abs(a[0].start - c.start) < 1e-6 && Math.abs(clipEnd(a[0]) - clipEnd(c)) < 1e-6; }) && S.project.transitions.length === 2; }));

    // 版の履歴：前の版に戻しても、すべてのタイムラインとフォルダーが戻る
    const v = await p.ev(async () => { edit('t', () => { PROJ.folders = [{ id: 'f', name: 'F', parent: '' }]; S.project.media[0].folder = 'f'; }); await flushSave(); const s = projectJson(), snap = await dbGet(CUR); edit('t', () => { eachSeq(() => { S.project.clips = []; }); delete PROJ.folders; }); await flushSave(); const p2 = JSON.parse(snap.data); await loadProjectData(p2, CUR, curCreated, true); return projectJson() === s; }); R.is('版の中身から、そのまま戻る', v);
    // 録音：止めたあとにほかのタイムラインへ移っても、録ったタイムラインに入る
    await p.ev(async () => { openSeq('main'); seekTo(8); const st = await navigator.mediaDevices.getUserMedia({ audio: true }), src = actx.createMediaStreamSource(st), an = actx.createAnalyser(); beginRecording(null, st, src, an, false); }); await new Promise(r => setTimeout(r, 1200));
    R.is('録音中は切り替えられない', await p.ev(() => !openSeq(seqIds().find(x => x !== 'main')) && curSeq() === 'main')); await p.ev(async () => { stopRecording(); openSeq(seqIds().find(x => x !== 'main')); await recEnd; }); R.eq('録音は、始めたタイムラインに入る', await p.ev(() => [curSeq(), S.project.clips.some(c => c.name.startsWith('ナレーション'))]), ['main', true]);
  },

  async 大きな作品と壊れた作品(R, open) {
    const p = await ready(open);
    const t = await p.ev(async () => {
      await T.fresh(); const m = await T.add(await T.image('#888', 'x')); for (let i = 0; i < 300; i++) { const c = makeClip(mediaById(m), 'v1', i); c.out = 1; ensureMotion(c); S.project.clips.push(c); } afterEdit(); H.undo.length = 0; const one = snapState().length;
      for (let k = 0; k < 4; k++) { let e = null; edit('t', () => { e = addSeq('版 ' + k, cloneSeqData(PROJ)); }); } const t0 = performance.now(); for (let i = 0; i < 40; i++) edit('n', () => { S.project.clips[i].disabled = !S.project.clips[i].disabled; }); const ed = (performance.now() - t0) / 40, size = H.undo.at(-1).state.length; const t1 = performance.now(); openSeq(seqIds()[1]); const sw = performance.now() - t1; jumpHistory(0); return { one, size, ed, sw, seqs: PROJ.seqs ?? null, n: S.project.clips.length, store: seqStore.size };
    });
    R.is('タイムラインが増えても、履歴の 1 つ 1 つは重くならない', t.size < t.one * 1.1, t); R.is('はじめまで戻せる', t.seqs === null && t.n === 300); console.log(`  300 クリップ×5 本：1 回の編集 ${t.ed.toFixed(0)} ms、切り替え ${t.sw.toFixed(0)} ms`); R.is('編集と切り替えが、待たされない速さ', t.ed < 250 && t.sw < 900, t);
    R.eq('やり直して、別のタイムラインの中身も戻る', await p.ev(() => { while (H.redo.length) jumpHistory(H.undo.length + H.redo.length); return seqIds().map(id => seqData(id).clips.length); }), [300, 300, 300, 300, 300]);
    // 空のタイムライン
    await p.ev(() => { let e = null; edit('t', () => { e = addSeq('空', {}); }); window.__e = e.id && window.__e; window.__empty = e.id; addClip(e.id, 0); }); R.is('空のタイムラインは置けない', await p.ev(() => !S.project.clips.some(c => c.mediaId === __empty) && T.toast().includes('空のタイムライン')));
    // 壊れた・細工された作品
    await p.ev(async () => {
      const d = JSON.parse(projectJson()); d.folders = [{ id: 'a', name: '<img src=x onerror="window.__xss=1">', parent: 'b' }, { id: 'b', name: 5, parent: 'a' }, null, { id: 'a' }]; d.tabs = 'x'; d.media[0].folder = 'a'; d.media[0].mark = { in: 'x', out: -5 }; d.tracks[0].name = '<img src=x onerror="window.__xss=2">'; d.tracks[0].h = 'zz'; d.seqs.forEach(e => { e.name = '<img src=x onerror="window.__xss=3">'; });
      d.clips = d.clips.slice(0, 3); d.clips[0].ramp = 'abc'; d.clips[1].ramp = [{ s: 'x', v: null }, null].filter(Boolean); d.tracks.push({ id: 's1', type: 'subtitle' }); d.clips.push({ id: 'sub', trackId: 's1', kind: 'subtitle', start: 0, in: 0, out: 2, text: { content: '<b>a</b>', over: { color: '"><img src=x onerror="window.__xss=4">', size: 'x', 'box.on': 1 } }, transform: { x: 0, y: 0 } });
      await loadProjectData(d, uid(), 1, true); subScope = 'clip'; S.sel = new Set(['sub']); renderInspector(); await T.still(.5); S.sel = new Set([S.project.clips[1].id]); renderInspector(); openFolder(''); zoomFit(); toggleHistory(true); edit('t', () => { S.project.markers = []; }); toggleHistory(false); showExport(); dlg.close(); await __wait(300);
    });
    R.eq('細工された名前が動かず、画面も出る', await p.ev(() => [window.__xss ?? null, $$('#binGrid .fold').length, foldersIn('').length, S.project.clips.length]), [null, 1, 1, 4]); // 輪になっていた 2 つは、片方が上に出て、もう片方がその中に入る
    await p.shot('broken');
  },
};
