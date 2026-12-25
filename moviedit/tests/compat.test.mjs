// 以前の版（lib.mjs の BASES）で作ったプロジェクトを今の版で開き、絵と音を画素・標本ごとに比べる
import { kit } from './lib.mjs';
const READY = () => CUR && !loadingProject && S.project.media.length && S.project.media.every(m => mediaRt.get(m.id)?.status === 'ready' && mediaRt.get(m.id).audio !== 'loading');
// 1e73fd3 にあった機能をひととおり使った作品。動画は 320×180 で、ソフトウェアで読まれる。ハードウェアで読まれる大きさ（640×360 など）にするなら、縦横を 16 の倍数にする（そうでない動画の端の緑の線は 2026-12-25 に直したので、以前と違う。edge.test.mjs が確かめる）
export const build = async () => {
  await T.fresh(); S.project.name = '互換';
  const v = await T.add(await T.video({ name: 'a', hue: 20, sec: 4 })), tall = await T.add(await T.video({ name: 'tall', hue: 200, sec: 3, w: 180, h: 320, step: .3 })), al = await T.add(await T.video({ name: 'alpha', hue: 300, sec: 3, alpha: true, sound: false })), im = await T.add(await T.image('#c08040', 'img', 500, 200)), tn = await T.add(T.wav(T.tone(9, 330, .3), 'tone'));
  addClip(v, null); addClip(tall, null); addClip(im, null, 'v1');
  const [a, b, c] = clipsOn('v1'), ab = clipsOn('a1')[1];
  for (const x of [a, b, c]) ensureMotion(x);
  a.speed = 1; a.crop.left = 10; a.filters.brightness = 120; a.filters.saturate = 60; a.keyframes['transform.scale'] = [{ s: 0, v: 100, ease: 'easeInOut' }, { s: 4, v: 160, ease: 'linear' }];
  b.fit = 'blurFill'; b.transform.rotation = 12; b.filters.temperature = 40; b.filters.vignette = 60; b.speed = ab.speed = 1.5; ab.audio.pitch = 'keep'; c.start = clipEnd(b); c.out = 4; c.fit = 'cover'; c.transform.flipH = true;
  putTransition('v1', a, b, 'crossfade', 1); putTransition('v1', b, c, 'slideLeft', .8, false); putTransition('v1', c, null, 'fadeBlack', .5);
  S.project.luts = [{ id: 'l1', name: '色', file: 'lutfile1', link: null }]; { const n = 9, d = new Uint16Array(n ** 3 * 3); let i = 0; for (let B = 0; B < n; B++) for (let G = 0; G < n; G++) for (let r = 0; r < n; r++) { d[i++] = G / 8 * 65535; d[i++] = r / 8 * 65535; d[i++] = B / 8 * 65535; } lutRt.set('lutfile1', { size: n, data: d }); await persistMedia('lutfile1', new File([d], 'l')); }
  c.filters.lut = 'l1'; c.filters.lutAmount = 70;
  addClip(al, .5, addTrack('video').id); const o = selClips()[0]; ensureMotion(o); o.transform.opacity = 80; o.transform.scale = 60;
  addClip(tn, 0, addTrack('audio').id); const t = selClips()[0]; t.audio.volume = -8; t.audio.fadeIn = 1; t.audio.fadeOut = 2; t.keyframes = { 'audio.pan': [{ s: 0, v: -100, ease: 'linear' }, { s: 8, v: 100, ease: 'linear' }] }; tracksOf('audio')[1].volume = -3;
  addGen('text', { preset: 'telop', content: 'テロップの<b>文字</b>\n2 行目' }, null, 1); addGen('shape', { shape: 'arrow' }, null, 3); addGen('censor', { mode: 'mosaic' }, null, 0); { const z = selClips()[0]; z.censor.form = 'ellipse'; z.keyframes = { 'censor.x': [{ s: 0, v: 100, ease: 'linear' }, { s: 4, v: 500, ease: 'linear' }] }; } addGen('censor', { mode: 'blur' }, null, 5.5);
  await importSubtitles(new File(['1\n00:00:01,000 --> 00:00:03,000\n字幕の<i>確認</i>\n\n2\n00:00:05,000 --> 00:00:07,000\n長い字幕が画面の幅を超えたときに折り返されることを確かめるための文です。長い字幕が画面の幅を超えたとき。\n'], 'a.srt'));
  addMarker(); S.project.inPoint = 1; afterEdit(); await flushSave();
  return CUR;
};
// b538457 にあった第 1 回の機能（複合クリップ、速度ランプ、字幕ごとの書式、角のぼかし、複数タイムライン、トラックの名前と高さ、フォルダー）と、ぼかしのある作品
export const build2 = async () => {
  await T.fresh(); S.project.name = '互換 2';
  const a = await T.add(await T.video({ name: 'a', hue: 20, sec: 5 })), b = await T.add(await T.video({ name: 'b', hue: 140, sec: 5, step: .4 })), tall = await T.add(await T.image('#3060c0', 'tall', 200, 360)), tn = await T.add(T.wav(T.tone(8, 220, .3), 'tone'));
  // 中のタイムライン：速度ランプ、ぼかし、影のある文字、角をぼかしたモザイク、書式の違う字幕
  addClip(a, 0); addClip(b, null); const [x, y] = clipsOn('v1'); for (const c of [x, y]) ensureMotion(c);
  edit('t', () => setRamp(x, [{ s: 0, v: .5, e: 'smooth' }, { s: 2, v: 2, e: 'linear' }, { s: 5, v: 1, e: 'smooth' }])); x.filters.blur = 6; y.filters.blur = 3; y.filters.temperature = -30; y.crop.right = 20;
  putTransition('v1', x, y, 'blur', .6);
  addGen('text', { preset: 'title', content: '影の<i>文字</i>' }, null, .5); Object.assign(selClips()[0].text.shadow, { opacity: 90, blur: 9, dist: 12 });
  for (const [mode, form, t] of [['mosaic', 'rect', 1], ['blur', 'ellipse', 3]]) { addGen('censor', { mode }, null, t); Object.assign(selClips()[0].censor, { form, feather: 24, w: 180, h: 110 }); }
  await importSubtitles(new File(['1\n00:00:01,000 --> 00:00:03,000\n中の字幕\n\n2\n00:00:03,500 --> 00:00:05,000\nもう 1 つ\n'], 'a.srt')); { const s = S.project.clips.at(-1); setOver(s, 'color', '#ffcc00'); setOver(s, 'shadow.opacity', 80); setOver(s, 'shadow.blur', 6); setOver(s, 'box.on', true); setOver(s, 'marginBottom', 90); }
  track('v1').name = '主'; setTrackH(track('v1'), 110); tracksOf('audio')[0].volume = -4;
  S.sel = new Set(S.project.clips.map(c => c.id)); makeCompound('中'); const inner = clipsOn(vtracks()[0].id)[0].mediaId;
  // 外：小さくした複合クリップを、背景ぼかし埋めの絵に重ねる
  const c = clipsOn(vtracks()[0].id)[0]; ensureMotion(c); c.transform.scale = 45; c.transform.x = 420; c.transform.y = 230; c.filters.saturate = 130; c.start = 0;
  const under = addTrack('video'); { const l = vtracks().filter(t => t !== under); let i = 0; const order = [under, ...l]; S.project.tracks = S.project.tracks.map(t => (t.type === 'video' ? order[i++] : t)); }
  addClip(tall, 0, under.id); const f = selClips()[0]; ensureMotion(f); f.fit = 'blurFill'; f.out = 7;
  addClip(tn, 0, addTrack('audio').id); const u = selClips()[0]; u.audio.volume = -10; edit('t', () => setRamp(u, [{ s: 0, v: 1, e: 'smooth' }, { s: 6, v: 1.6, e: 'smooth' }]));
  let e = null; edit('t', () => { e = addSeq('縦', { settings: { width: 360, height: 640, fps: 24, background: '#203040' } }); }); openSeq(e.id);
  addClip(inner, 0); { const k = clipsOn(vtracks()[0].id)[0]; ensureMotion(k); k.fit = 'cover'; edit('t', () => setRamp(k, [{ s: 0, v: 1, e: 'smooth' }, { s: 5, v: 2, e: 'smooth' }])); }
  edit('t', () => { PROJ.folders = [{ id: 'fd', name: '撮影', parent: '' }]; mediaById(a).folder = 'fd'; }); openSeq('main'); afterEdit(); await readyStretch(); await flushSave();
  return CUR;
};
// モザイク・ぼかしにトランジションを付けた作品。印（censorHold）のない以前の作品は、切り替わる間も今までの見た目のまま
export const build3 = async () => {
  await T.fresh(); S.project.name = '互換 3';
  const a = await T.add(await T.video({ name: 'a', hue: 20, sec: 5 })), im = await T.add(await T.image('#3060c0', 'im', 320, 180)); addClip(a, 0); addClip(im, null, 'v1'); clipsOn('v1')[1].out = 6;
  const tid = addTrack('video').id, put = (kind, opt, t, len, o) => { const c = addGen(kind, opt, tid, t); c.out = c.in + len; if (o) Object.assign(c.censor, { w: 300, h: 200, ...o }); return c; };
  const z1 = put('censor', { mode: 'mosaic' }, 0, 2), z2 = put('censor', { mode: 'blur' }, 2, 2, { feather: 20 }), z3 = put('censor', { mode: 'fill' }, 4, 2, { form: 'ellipse', color: '#c02040' }), tx = put('text', { preset: 'title', content: '題名' }, 6, 1.5), z4 = put('censor', { mode: 'mosaic' }, 7.5, 2, { form: 'ellipse' });
  putTransition(tid, null, z1, 'crossfade', .9, false); putTransition(tid, z1, z2, 'zoom', 1.2, false); putTransition(tid, z2, z3, 'crossfade', 1, false); putTransition(tid, z3, tx, 'wipeLeft', 1, false); putTransition(tid, tx, z4, 'blur', 1, false); putTransition(tid, z4, null, 'fadeBlack', 1, false);
  addGen('text', { preset: 'telop', content: 'しるし' }, null, 0); addClip(await T.add(T.wav(T.tone(9, 330, .3), 'tone')), 0); afterEdit(); await flushSave();
  return CUR;
};
const TS3 = [.2, .7, 1.6, 2, 2.4, 3.7, 4.1, 4.4, 5.7, 6.3, 7.2, 7.7, 8.8, 9.3];
// 複合クリップの中が透明で、モザイク・ぼかしの下に絵が透ける作品。印（censorSolid）のない作品は、今までの見た目のまま
export const build4 = async () => {
  await T.fresh(); S.project.name = '互換 4';
  const im = await T.add(await T.image('#3060c0', 'im', 320, 180)), al = await T.add(await T.video({ name: 'alpha', hue: 300, sec: 5, alpha: true, sound: false }));
  addClip(al, 0); addGen('text', { preset: 'title', content: '題名の文字' }, null, 0); const tid = addTrack('video').id, all = [];
  for (const [i, [mode, form, feather]] of [['mosaic', 'rect', 0], ['blur', 'ellipse', 0], ['mosaic', 'ellipse', 20], ['blur', 'rect', 20]].entries()) { const c = addGen('censor', { mode }, tid, i * 1.25); c.out = c.in + 1.25; Object.assign(c.censor, { form, feather, w: 300, h: 160 }); all.push(c); }
  putTransition(tid, all[1], all[2], 'crossfade', .6, false); S.sel = new Set(S.project.clips.map(c => c.id)); makeCompound('中');
  addGen('text', { preset: 'telop', content: 'しるし' }, null, 0); addClip(im, 6, 'v1'); addClip(await T.add(T.wav(T.tone(9, 330, .3), 'tone')), 0); afterEdit(); await flushSave();
  return CUR;
};
const TS4 = [.2, .9, 1.5, 2.3, 2.6, 3, 3.6, 4.4, 4.9, 6.5];
// よそで作った WebM（時刻をミリ秒に丸めてある）を使った作品。印（webmFrames）のない作品は、1 つ前のコマが出るところも今までどおり
export const build5 = async () => {
  await T.fresh(); S.project.name = '互換 5';
  const make = async (name, f, n, hue) => { const out = new MB.Output({ format: new MB.WebMOutputFormat(), target: new MB.BufferTarget() }), c = new OffscreenCanvas(320, 180), x = c.getContext('2d'), s = new MB.CanvasSource(c, { codec: 'vp8', bitrate: 1e6, keyFrameInterval: .5 }); out.addVideoTrack(s); await out.start(); for (let i = 0; i < n; i++) { x.fillStyle = `hsl(${hue + i * 47} 70% 50%)`; x.fillRect(0, 0, 320, 180); x.fillStyle = '#fff'; x.fillRect(i * 13 % 300, 60, 20, 60); await s.add(Math.round(i * 1000 / f) / 1000, 1 / f); } await out.finalize(); return T.add(new File([out.target.buffer], name + '.webm', { type: 'video/webm' })); };
  const a = await make('a', 30, 90, 0), b = await make('b', 24, 72, 90), d = await make('d', 30000 / 1001, 90, 200);
  for (const m of [a, b, d]) addClip(m, null, 'v1'); const [x, y, z] = clipsOn('v1'); x.out = 2.5; y.start = clipEnd(x); y.in = .5; y.out = 2.5; y.speed = .8; z.start = clipEnd(y); z.out = 2.5; putTransition('v1', x, y, 'crossfade', .6); putTransition('v1', y, z, 'wipeLeft', .4);
  afterEdit(); S.sel = new Set([z.id]); await reverseClips(); addClip(a, 1 / 30, addTrack('video').id); const o = selClips()[0]; ensureMotion(o); o.transform.scale = 40; S.sel = new Set([o.id]); makeCompound('中'); addClip(await T.add(T.wav(T.tone(9, 330, .3), 'tone')), 0); afterEdit(); await readyStretch(); await flushSave();
  return CUR;
};
const TS5 = [2, 5, 8, 17, 26, 47, 71, 74, 76, 80, 95, 107, 134, 149, 152, 170, 185, 203].map(k => k / 30);
const TS = [0, .4, 1.5, 2.6, 3.7, 4.1, 4.9, 5.7, 6.2, 7.3, 8.5, 9.6];
// 速さ：同じ絵を続けて描く時間・書き出し・タイムラインの描画
const speedOf = async TS => {
  const o = {}; await readyStretch();
  const L = TS.map(t => { const l = layersAt(t); return [t, l]; }), srcs = new Map(); for (const [t, l] of L) for (const c of layerClips(l)) if (isMedia(c) && !srcs.has(c.id)) srcs.set(c.id, await createImageBitmap(await frameAt(mediaById(c.mediaId), c.in + .1)));
  const run = () => { const t0 = performance.now(); for (let k = 0; k < 12; k++) for (const [t] of L) { beginFrame(cctx, comp); drawLayers(cctx, t, layersAt(t), c => srcs.get(c.id) || null); } cctx.getImageData(0, 0, 1, 1); return performance.now() - t0; };
  run(); const r = [run(), run(), run()].sort((a, b) => a - b); o.ms = r[0] / 12 / TS.length;
  const e0 = performance.now(), f = await T.export(); o.ex = performance.now() - e0; o.size = f.size;
  const tl = performance.now(); for (let i = 0; i < 40; i++) renderTimeline(); o.tl = (performance.now() - tl) / 40;
  return o;
};
const snap = async (TS, who, key) => {
  const o = { px: [], au: [] };
  for (const t of TS) { const c = await T.still(t); o.px.push(c.getContext('2d').getImageData(0, 0, c.width, c.height).data); }
  await readyStretch(); const b = await renderAudioSegment(0, 10); o.au = [b.getChannelData(0), b.getChannelData(1)];
  if (who === 'base') { const c = await caches.open('moviedit-test'); await c.put('/px' + key, new Response(new Blob(o.px))); await c.put('/au' + key, new Response(new Blob(o.au))); return {}; }
  const c = await caches.open('moviedit-test'), px = new Uint8Array(await (await c.match('/px' + key)).arrayBuffer()), au = new Float32Array(await (await c.match('/au' + key)).arrayBuffer()), n = o.px[0].length, dp = [], da = [];
  o.px.forEach((d, i) => { let m = 0; for (let k = 0; k < n; k++) m = Math.max(m, Math.abs(d[k] - px[i * n + k])); dp.push(m); });
  o.au.forEach((d, i) => { let m = 0; for (let k = 0; k < d.length; k++) m = Math.max(m, Math.abs(d[k] - au[i * d.length + k])); da.push(m); });
  let lit = 0; for (let k = 0; k < px.length; k += 97) if (px[k] > 20 && px[k] < 250) lit++;
  return { dp, da, lit, sum: au.reduce((s, v) => s + Math.abs(v), 0) };
};
async function same(R, open, base, build, seqs, speed, TS0 = TS) {
  const p = await open(`/${base}/moviedit/`), at = async u => { await p.goto(u); await p.until(READY); await kit(p); };
  const each = async who => { const out = []; for (const s of seqs) { if (s != null) await p.ev(async i => { openSeq(seqIds()[i]); await readyStretch(); }, s); out.push(await p.ev(snap, TS0, who, s ?? '')); if (s != null) await p.shot(`compat-${base}-${who}-${s}`); } return out; };
  await p.until(() => storageOk && !$('#home').hidden); await kit(p);
  const id = await p.ev(build); await at(`/${base}/moviedit/?project=${id}`); const A = await each('base');
  const J = await p.ev(async () => { if (S.project.seqs) openSeq(seqIds()[0]); await flushSave(); return projectJson(); }); await at(`/moviedit/?project=${id}`); R.eq('開いただけでは中身を変えない', JSON.parse(await p.ev(() => projectJson())), JSON.parse(J)); const B = await each('now');
  // 速さは「前・今・今・前」の順に測って平均する。この PC は負荷が続くと CPU が遅くなるので、1 回ずつだと、あとに測るほうが損をする
  const V = { base: [], now: [] };
  if (speed) for (const who of ['base', 'now', 'now', 'base']) { await at(`/${who === 'base' ? base + '/' : ''}moviedit/?project=${id}`); V[who].push(await p.ev(speedOf, TS)); }
  const mean = l => Object.fromEntries(['ms', 'ex', 'tl'].map(k => [k, l.reduce((s, o) => s + o[k], 0) / l.length]));
  seqs.forEach((s, i) => {
    const b = B[i], w = s == null ? '' : `タイムライン ${s + 1}：`;
    R.is(w + '比べるものに中身がある', b.lit > 1000 && b.sum > 100, [b.lit, b.sum]);
    R.is(w + '絵が 1 画素も変わらない', b.dp.every(d => d === 0), b.dp); R.is(w + '音が変わらない', b.da.every(d => d < 1e-6), b.da);
    if (!speed) return;
    const f = x => x.toFixed(2), a = mean(V.base), n = mean(V.now);
    console.log(`  速さ：1 コマの合成 ${f(a.ms)} → ${f(n.ms)} ms、書き出し ${f(a.ex / 1000)} → ${f(n.ex / 1000)} 秒、タイムラインの描画 ${f(a.tl)} → ${f(n.tl)} ms`);
    R.is('合成が目立って遅くならない', n.ms < a.ms * 1.3 + .3, [a.ms, n.ms]); R.is('書き出しが目立って遅くならない', n.ex < a.ex * 1.35 + 500, [a.ex, n.ex]); R.is('タイムラインの描画が目立って遅くならない', n.tl < a.tl * 1.4 + 2, [a.tl, n.tl]);
  });
}
export default {
  以前の作品が同じ見た目と音で開く: (R, open) => same(R, open, '__base', build, [null], true),
  第1回の機能を使った作品が同じ見た目と音で開く: (R, open) => same(R, open, '__base2', build2, [0, 1, 2], false),
  モザイクにトランジションを付けた作品が同じ見た目で開く: (R, open) => same(R, open, '__base2', build3, [null], false, TS3),
  中が透ける複合クリップが同じ見た目で開く: (R, open) => same(R, open, '__base2', build4, [null], false, TS4),
  よそで作ったWebMの作品が同じ見た目で開く: (R, open) => same(R, open, '__base4', build5, [null], false, TS5),
  censorHoldだけの作品が同じ見た目で開く: (R, open) => same(R, open, '__base3', build4, [null], false, TS4),
};
