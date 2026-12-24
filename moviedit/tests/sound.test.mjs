// イコライザー・ノイズ除去・スクラブ音声
import { ready, reopen, spot } from './lib.mjs';
const setup = async () => {
  await T.fresh();
  // いくつかの高さの音を混ぜた音。T.lv(音, 高さ, 始まり, 終わり) は、その高さの大きさ（dB）
  T.mixTone = (sec, fs, amp = .1, noise = 0, gate = null) => { const n = Math.round(sec * 48000), b = new AudioBuffer({ numberOfChannels: 2, length: n, sampleRate: 48000 }); let s = 7; for (let c = 0; c < 2; c++) { const d = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / 48000; let v = 0; if (!gate || gate(t)) for (const f of fs) v += amp * Math.sin(2 * Math.PI * f * t); if (noise) { s = Math.imul(s ^ s >>> 15, 2246822519) + 0x9e3779b9 | 0; v += ((s >>> 0) / 4294967296 - .5) * 2 * noise; } d[i] = v; } b.copyToChannel(d, c); } return b; };
  T.lv = (d, f, a, b) => { let re = 0, im = 0, n = 0; for (let i = Math.round(a * 48000); i < Math.round(b * 48000); i++) { const w = .5 - .5 * Math.cos(2 * Math.PI * n++ / ((b - a) * 48000)); re += d[i] * w * Math.cos(2 * Math.PI * f * i / 48000); im += d[i] * w * Math.sin(2 * Math.PI * f * i / 48000); } return 20 * Math.log10(Math.hypot(re, im) / n * 4 + 1e-9); };
  T.db = (d, a, b) => 20 * Math.log10(T.rms(d, a, b) + 1e-9);
};
export default {
  async イコライザー(R, open) {
    const p = await ready(open); await p.ev(setup);
    await p.ev(async () => { const m = await T.add(T.wav(T.mixTone(24, [100, 1000, 8000]), 'tones')); addClip(m, 0); window.ac = selClips()[0]; S.sel = new Set([ac.id]); renderInspector(); zoomFit(); T.three = async (a = 2, b = 3) => { const d = await T.mix(0, 4); return [100, 1000, 8000].map(f => +T.lv(d, f, a, b).toFixed(1)); }; });
    const l0 = await p.ev(() => T.three()), set = e => p.ev(async e => { ac.audio.eq = e; return T.three(); }, e), diff = l => l.map((v, i) => v - l0[i]);
    const B = g => [100, 300, 1000, 3500, 9000].map((f, i) => ({ f, g: g[i], q: 1 }));
    R.near('中音を 12 dB 上げる', diff(await set({ hp: 0, lp: 0, bands: B([0, 0, 12, 0, 0]) })), [0, 12, 0], .5); R.near('低音を下げ、高音を上げる', diff(await set({ hp: 0, lp: 0, bands: B([-12, 0, 0, 0, 12]) })), [-6, 0, 5], 1.6);
    let r = diff(await set({ hp: 400, lp: 2000, bands: B([0, 0, 0, 0, 0]) })); R.is('低い音と高い音を切る', r[0] < -20 && Math.abs(r[1]) < 1.5 && r[2] < -20, r); R.near('切ると、もとの音', diff(await set({ hp: 400, lp: 2000, off: true, bands: B([9, 9, 9, 9, 9]) })), [0, 0, 0], .01);
    // 10 秒ごとのつなぎ目
    const seam = await p.ev(async () => { ac.audio.eq = { hp: 60, lp: 0, bands: [{ f: 100, g: 10, q: 1 }, { f: 300, g: 0, q: 1 }, { f: 1000, g: -6, q: 1 }, { f: 3500, g: 0, q: 1 }, { f: 9000, g: 6, q: 1 }] }; const w = (await renderAudioSegment(0, 20)).getChannelData(0), b = (await renderAudioSegment(10, 20)).getChannelData(0); let m = 0; for (let i = 0; i < 48000; i++) m = Math.max(m, Math.abs(w[480000 + i] - b[i])); return [m, b.length]; }); R.is('書き出しの区切りで、音が跳ばない', seam[0] < 2e-3 && seam[1] === 480000, seam);
    R.is('書き出した WAV も同じ', await p.ev(async () => { __made.length = 0; EX.kind = 'wav'; EX.range = 'all'; await runWavExport(exportSettings(), 'x'); EX.kind = 'video'; const d = await T.sound(__made[0]), m = await T.mix(0, 4); return Math.abs(T.lv(d, 100, 2, 3) - T.lv(m, 100, 2, 3)) < .1; }));
    // 画面
    await p.ev(() => { edit('t', () => { delete ac.audio.eq; }); }); await p.click('[data-eqp="phone"]'); r = diff(await p.ev(() => { window.ac = clipById(ac.id); return T.three(); })); R.is('「電話の声」', r[0] < -20 && r[2] < -12, r); await p.shot('eq');
    await p.click('[data-eqdel]'); R.eq('すべて戻す', await p.ev(() => clipById(ac.id).audio.eq ?? null), null);
    const b = await p.box('#eqCv'), X = f => b.x + 6 + Math.log(f / 20) / Math.log(1000) * (b.w - 12); await p.drag([X(1000), b.y + b.h / 2], [X(1000), b.y + b.h * .25]); const g = await p.ev(() => { window.ac = clipById(ac.id); return ac.audio.eq?.bands[2]; }); R.is('点を上へドラッグすると、その高さが上がる', g && Math.abs(g.f - 1000) < 60 && g.g > 10 && g.g < 16, g);
    await p.fill('[data-eq="g"]', -9); R.eq('欄からも入れられる', await p.ev(() => clipById(ac.id).audio.eq.bands[2].g), -9); const b2 = await p.box('#eqCv'); await p.dbl(X(g.f), b2.y + b2.h / 2 + 9 / 24 * (b2.h / 2 - 8)); R.eq('ダブルクリックで戻り、何も残らない', await p.ev(() => clipById(ac.id).audio.eq ?? null), null); await p.key('Ctrl+Z'); R.eq('取り消せる', await p.ev(() => clipById(ac.id).audio.eq.bands[2].g), -9);
    // 再生でも効く
    const live = await p.ev(async () => { window.ac = clipById(ac.id); ac.audio.eq = { hp: 0, lp: 0, bands: [{ f: 100, g: -24, q: 1 }, { f: 300, g: -24, q: 1 }, { f: 1000, g: -24, q: 1 }, { f: 3500, g: -24, q: 1 }, { f: 9000, g: -24, q: 1 }] }; const lv = async () => { seekTo(1); play(1); await __wait(500); let s = 0; const d = new Float32Array(1024); for (let i = 0; i < 10; i++) { meters[0].getFloatTimeDomainData(d); for (const v of d) s += v * v; await __wait(30); } pause(); return s; }; const a = await lv(); ac.audio.eq.off = true; const b = await lv(); return [a, b]; }); R.is('再生中の音にも効く', live[0] < live[1] / 20 && live[1] > 0, live);
    // 複合クリップ・貼り付け・開き直し
    r = await p.ev(async () => { ac.audio.eq = { hp: 0, lp: 0, bands: [{ f: 100, g: 0, q: 1 }, { f: 300, g: 0, q: 1 }, { f: 1000, g: 12, q: 1 }, { f: 3500, g: 0, q: 1 }, { f: 9000, g: 0, q: 1 }] }; const a = await T.three(); S.sel = new Set([ac.id]); makeCompound('n'); await readyStretch(); const b = await T.three(); undo(); window.ac = clipById(ac.id); const n = cloneClip(ac); n.audio = { ...newAudio(), pitch: 'keep' }; pasteAttrsTo(ac, n, new Set(['eq'])); const k = cloneClip(ac); pasteAttrsTo({ ...cloneClip(ac), audio: { ...newAudio(), volume: -5 } }, k, new Set(['audio'])); return { a, b, eq: n.audio.eq.bands[2].g, pitch: n.audio.pitch, keep: k.audio.eq?.bands[2].g, vol: k.audio.volume }; }); R.near('複合クリップでも同じ', r.b, r.a, .1); R.eq('効果だけの貼り付け（音量だけを写しても、イコライザーは消えない）', [r.eq, r.pitch, r.keep, r.vol], [12, 'keep', 12, -5]);
    await reopen(p); R.eq('開き直しても残る', await p.ev(() => S.project.clips[0].audio.eq.bands[2].g), 12);
  },

  async ノイズ除去(R, open) {
    const p = await ready(open); await p.ev(setup);
    // 声の代わりの音（1 秒ごとに鳴ったり止んだり）に、ずっと続く雑音を足す
    await p.ev(async () => { const m = await T.add(T.wav(T.mixTone(12, [220, 440, 900, 1800], .08, .03, t => t % 2 < 1), 'noisy')); addClip(m, 0); window.ac = selClips()[0]; S.sel = new Set([ac.id]); renderInspector(); zoomFit(); T.q = async (c = 0) => { const d = c ? (await renderAudioSegment(0, 12)).getChannelData(1) : await T.mix(0, 12); return { hiss: +T.db(d, 5.3, 5.8).toFixed(1), tone: [220, 440, 900, 1800].map(f => +T.lv(d, f, 4.3, 4.8).toFixed(1)) }; }; });
    const a = await p.ev(() => T.q()); await p.ev(() => { const s = $('#aNr'); s.value = 60; s.oninput(); s.onchange(); }); const b = await p.ev(async () => { window.ac = clipById(ac.id); return T.q(); });
    R.is('雑音だけの所が、15 dB 以上小さくなる', b.hiss < a.hiss - 15, [a, b]); R.near('声の代わりの音は、ほとんど変わらない', b.tone, a.tone, 1); const br = await p.ev(() => T.q(1)); R.near('右の音も同じように効く', [br.hiss, ...br.tone], [b.hiss, ...b.tone], 1.5);
    R.is('音の位置はずれない', await p.ev(async () => { const d = await T.mix(0, 12), o = mediaRt.get(ac.mediaId).abuf.getChannelData(0); let best = 0, at = 0; for (let k = -60; k <= 60; k++) { let s = 0; for (let i = 200000; i < 206000; i++) s += d[i] * o[i + k]; if (s > best) { best = s; at = k; } } return at === 0; }));
    const c = await p.ev(async () => { ac.audio.nr = 100; const h = await T.q(); ac.audio.nr = 20; const l = await T.q(); return [l.hiss, h.hiss]; }); R.is('強くするほど、雑音が小さくなる', c[1] < b.hiss - 3 && c[0] > b.hiss + 3, [c, b.hiss]);
    // 速さを変えて高さを保つ・トリミング・複合クリップ・取り消し
    const s = await p.ev(async () => { edit('t', () => { ac.audio.nr = 60; ac.speed = 1.5; ac.audio.pitch = 'keep'; }); const d = await T.mix(0, 8); return { hiss: T.db(d, 5.3 / 1.5 + .05, 5.8 / 1.5), tone: T.db(d, 4.2 / 1.5, 4.8 / 1.5) }; }); const loud = await p.ev(async () => { edit('t', () => { delete ac.audio.nr; }); const d = await T.mix(0, 8); undo(); window.ac = clipById(ac.id); return T.db(d, 4.2 / 1.5, 4.8 / 1.5); }); // 高さを保つ音は波の位置が少しずつ変わるので、高さごとではなく全体の大きさで比べる R.is('速さを変えて高さを保つ音にも効く', s.hiss < a.hiss - 14 && Math.abs(s.tone - loud) < 1, [s, loud]);
    R.is('トリミングした所でも、時刻が合う', await p.ev(async () => { edit('t', () => { ac.speed = 1; delete ac.audio.pitch; ac.in = 4; ac.out = 8; }); const d = await T.mix(0, 4); return T.lv(d, 440, .3, .8) > -30 && T.db(d, 1.3, 1.8) < -45; }), await p.ev(async () => { const d = await T.mix(0, 4); return [T.lv(d, 440, .3, .8), T.db(d, 1.3, 1.8)]; }));
    R.is('複合クリップでも同じ', await p.ev(async () => { const x = T.db(await T.mix(0, 4), 1.3, 1.8); S.sel = new Set([ac.id]); makeCompound('n'); const y = T.db(await T.mix(0, 4), 1.3, 1.8); undo(); window.ac = clipById(ac.id); return Math.abs(x - y) < 1; }));
    await p.ev(() => { S.sel = new Set([ac.id]); renderInspector(); const s = $('#aNr'); s.ondblclick(); }); R.eq('ダブルクリックで切', await p.ev(() => clipById(ac.id).audio.nr ?? null), null); await p.key('Ctrl+Z'); R.eq('取り消せる', await p.ev(() => clipById(ac.id).audio.nr), 60); await p.shot('nr');
    // 作っている間は元の音で鳴る
    R.is('できるまでは元の音で鳴る', await p.ev(() => { window.ac = clipById(ac.id); cleanRt.clear(); const r = clipSound(ac); return r.buf === mediaRt.get(ac.mediaId).abuf && r.s0 === 0; }));
    const sp = await p.ev(async () => { const m = await T.add(T.wav(T.mixTone(60, [300], .1, .02), 'long')), c = makeClip(mediaById(m), 'a1', 0); c.audio.nr = 50; const t = performance.now(); await prepSound(c); return Math.round(performance.now() - t); }); console.log(`  60 秒のノイズ除去：${sp} ms`); R.is('60 秒ぶんを、待たされずに作れる', sp < 15000, sp);
  },

  async スクラブ音声(R, open) {
    const p = await ready(open); await p.ev(setup);
    await p.ev(async () => { const m = await T.add(T.wav(T.mixTone(6, [440], .5), 'tone')); addClip(m, 0); zoomFit(); seekTo(1); resumeAudio(); await __wait(200); T.peak = async ms => { let m = 0; const d = new Float32Array(1024), t0 = performance.now(); while (performance.now() - t0 < ms) { meters[0].getFloatTimeDomainData(d); for (const v of d) m = Math.max(m, Math.abs(v)); await __wait(8); } return +m.toFixed(2); }; });
    const heard = async ms => { await p.ev(ms => { window.__pk = T.peak(ms); }, ms); await p.key('Right'); return p.ev(() => window.__pk); }; // 音は 0.07 秒ほどで終わるので、測り始めてからキーを押す
    R.eq('はじめは入っている', await p.ev(() => scrubOn), true); R.is('1 コマ進めると、その位置の音が鳴る', (await heard(400)) > .3); R.is('すぐに止まる', (await p.ev(async () => { await __wait(250); return T.peak(150); })) < .01);
    const r = await p.box('#ruler'); await p.drag([r.x + 100, r.y + 10], [r.x + 400, r.y + 10], { steps: 12, hold: async () => { } }); R.is('ルーラーのドラッグでも鳴る', (await p.ev(() => T.peak(60))) > .1 || await p.ev(() => scrubs.length > 0)); await p.ev(() => __wait(300));
    await p.ev(async () => { track('a1').muted = true; seekTo(2); await __wait(200); }); R.is('ミュートしたトラックは鳴らない', (await heard(400)) < .01); await p.ev(() => { track('a1').muted = false; });
    await p.key('Shift+S'); R.eq('Shift+S で切れる', await p.ev(() => [scrubOn, localStorage.getItem('moviedit.scrub')]), [false, '0']); R.is('切ると鳴らない', (await heard(400)) < .01); await p.key('Shift+S');
    // ソースモニター
    await p.ev(async () => { openSource(S.project.media[0].id); await __wait(400); }); R.is('ソースモニターでも鳴る', (await heard(400)) > .3); await p.ev(() => showMonitor('program'));
    R.is('再生のじゃまをしない', await p.ev(async () => { seekTo(1); play(1); await __wait(300); const n = scrubs.length; scrubSound(); const ok = P.playing; pause(); return ok && scrubs.length === n; }));
  },
};
