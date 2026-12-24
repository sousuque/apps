// 以前の版（lib.mjs の BASE）で作ったプロジェクトを今の版で開き、絵と音を画素・標本ごとに比べる
import { kit } from './lib.mjs';
const READY = () => CUR && !loadingProject && S.project.media.length && S.project.media.every(m => mediaRt.get(m.id)?.status === 'ready' && mediaRt.get(m.id).audio !== 'loading');
// 今ある機能をひととおり使った作品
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
const TS = [0, .4, 1.5, 2.6, 3.7, 4.1, 4.9, 5.7, 6.2, 7.3, 8.5, 9.6];
const snap = async (TS, who) => {
  const o = { px: [], au: [], ms: 0, ex: 0 };
  for (const t of TS) { const c = await T.still(t); o.px.push(c.getContext('2d').getImageData(0, 0, c.width, c.height).data); }
  await readyStretch(); const b = await renderAudioSegment(0, 10); o.au = [b.getChannelData(0), b.getChannelData(1)];
  // 速さ：同じ絵を続けて描く時間
  const L = TS.map(t => { const l = layersAt(t); return [t, l]; }), srcs = new Map(); for (const [t, l] of L) for (const c of layerClips(l)) if (isMedia(c) && !srcs.has(c.id)) srcs.set(c.id, await createImageBitmap(await frameAt(mediaById(c.mediaId), c.in + .1)));
  const run = () => { const t0 = performance.now(); for (let k = 0; k < 12; k++) for (const [t] of L) { beginFrame(cctx, comp); drawLayers(cctx, t, layersAt(t), c => srcs.get(c.id) || null); } cctx.getImageData(0, 0, 1, 1); return performance.now() - t0; };
  run(); const r = [run(), run(), run()].sort((a, b) => a - b); o.ms = r[0] / 12 / TS.length;
  const e0 = performance.now(), f = await T.export(); o.ex = performance.now() - e0; o.size = f.size;
  const tl = performance.now(); for (let i = 0; i < 40; i++) renderTimeline(); o.tl = (performance.now() - tl) / 40;
  if (who === 'base') { const c = await caches.open('moviedit-test'); await c.put('/px', new Response(new Blob(o.px))); await c.put('/au', new Response(new Blob(o.au))); return { ms: o.ms, ex: o.ex, tl: o.tl, json: projectJson(), w: comp.width, h: comp.height }; }
  const c = await caches.open('moviedit-test'), px = new Uint8Array(await (await c.match('/px')).arrayBuffer()), au = new Float32Array(await (await c.match('/au')).arrayBuffer()), n = o.px[0].length, dp = [], da = [];
  o.px.forEach((d, i) => { let m = 0; for (let k = 0; k < n; k++) m = Math.max(m, Math.abs(d[k] - px[i * n + k])); dp.push(m); });
  o.au.forEach((d, i) => { let m = 0; for (let k = 0; k < d.length; k++) m = Math.max(m, Math.abs(d[k] - au[i * d.length + k])); da.push(m); });
  let lit = 0; for (let k = 0; k < px.length; k += 97) if (px[k] > 20 && px[k] < 250) lit++;
  return { ms: o.ms, ex: o.ex, tl: o.tl, dp, da, lit, sum: au.reduce((s, v) => s + Math.abs(v), 0), json: projectJson() };
};
export default {
  async 以前の作品が同じ見た目と音で開く(R, open) {
    const p = await open('/__base/moviedit/'); await p.until(() => storageOk && !$('#home').hidden); await kit(p);
    const id = await p.ev(build); await p.goto('/__base/moviedit/?project=' + id); await p.until(READY); await kit(p); const a = await p.ev(snap, TS, 'base'); await p.shot('compat-base');
    await p.goto('/moviedit/?project=' + id); await p.until(READY); await kit(p); const b = await p.ev(snap, TS, 'now'); await p.shot('compat-now');
    R.is('比べるものに中身がある', b.lit > 1000 && b.sum > 1000, [b.lit, b.sum]);
    R.is('絵が 1 画素も変わらない', b.dp.every(d => d === 0), b.dp); R.is('音が変わらない', b.da.every(d => d < 1e-6), b.da);
    R.eq('開いただけでは中身を変えない', JSON.parse(b.json), JSON.parse(a.json));
    const f = x => x.toFixed(2);
    console.log(`  速さ：1 コマの合成 ${f(a.ms)} → ${f(b.ms)} ms、書き出し ${f(a.ex / 1000)} → ${f(b.ex / 1000)} 秒、タイムラインの描画 ${f(a.tl)} → ${f(b.tl)} ms`);
    R.is('合成が目立って遅くならない', b.ms < a.ms * 1.3 + .3, [a.ms, b.ms]); R.is('書き出しが目立って遅くならない', b.ex < a.ex * 1.35 + 500, [a.ex, b.ex]); R.is('タイムラインの描画が目立って遅くならない', b.tl < a.tl * 1.4 + 2, [a.tl, b.tl]);
  },
};
