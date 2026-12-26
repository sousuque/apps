// ページの中で使う道具：確かめ用の音を作る、書き出した動画を読み直す
export const help = () => {
  const wav = (x, name = 'test.wav') => { const n = x.length, b = new DataView(new ArrayBuffer(44 + n * 4)), t = (o, s) => [...s].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0))); t(0, 'RIFF'); b.setUint32(4, 36 + n * 4, true); t(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 2, true); b.setUint32(24, 48000, true); b.setUint32(28, 192000, true); b.setUint16(32, 4, true); b.setUint16(34, 16, true); t(36, 'data'); b.setUint32(40, n * 4, true); for (let i = 0; i < n; i++) { const v = Math.round(x[i] * 32767); b.setInt16(44 + i * 4, v, true); b.setInt16(46 + i * 4, v, true); } return new File([b], name, { type: 'audio/wav' }); };
  /* 1 秒おきの音（1kHz・10 ミリ秒）。0 秒から。shift を入れると、こまの頭から少しずつずらす */
  const clicks = (sec, shift = 0) => { const x = new Float32Array(sec * SR), at = []; for (let s = 0; s < sec - .5; s++) { const a = s * SR + s * shift % 800; at.push(a / SR); for (let i = 0; i < 480; i++) x[a + i] = Math.sin(i * 2 * Math.PI * 1000 / SR) * Math.exp(-i / 150) * .8; } return { x, at }; };
  let mb = null; const lib = async () => mb ??= await import(await library());
  const read = async blob => { const MB = await lib(), i = new MB.Input({ source: new MB.BlobSource(blob), formats: MB.ALL_FORMATS }), v = await i.getPrimaryVideoTrack(), a = await i.getPrimaryAudioTrack(); return { MB, v, a }; };
  /* 音が鳴り始める時刻 */
  const onsets = async blob => { const d = (await new OfflineAudioContext(2, SR, SR).decodeAudioData(await blob.arrayBuffer())).getChannelData(0), out = []; for (let i = 0; i < d.length; i++) if (Math.abs(d[i]) > .08) { out.push(i / SR); i += SR >> 1; } return { out, sec: d.length / SR }; };
  /* 長い動画の一部だけの音を調べる */
  const near = async (blob, from, to) => { const { MB, a } = await read(blob), out = []; for await (const { buffer, timestamp } of new MB.AudioBufferSink(a).buffers(from, to)) { const d = buffer.getChannelData(0); for (let i = 0; i < d.length; i++) { const t = timestamp + i / SR; if (Math.abs(d[i]) > .2 && t - (out.at(-1) ?? -9) > .5) out.push(t); } } return { out, dur: await a.computeDuration() }; };
  /* 全部のこまを小さくして集める。区画ごとの明るさを返す */
  const small = async (blob, w = 96, h = 54) => { const { MB, v } = await read(blob), c = new OffscreenCanvas(w, h), x = c.getContext('2d', { willReadFrequently: true }), out = []; x.imageSmoothingQuality = 'high'; for await (const { canvas, timestamp } of new MB.CanvasSink(v).canvases()) { x.drawImage(canvas, 0, 0, w, h); const d = x.getImageData(0, 0, w, h).data, g = new Float32Array(w * h); for (let i = 0; i < g.length; i++) g[i] = d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]; out.push({ t: timestamp, g }); } return out; };
  const fmt = ext => (ext === 'mp4' ? { ext, mime: 'video/mp4', v: 'avc', a: 'aac', name: 'MP4' } : { ext, mime: 'video/webm', v: 'vp9', a: 'opus', name: 'WebM' });
  const make = async (ext, q = 'std', handle) => { const f = (await formats(SIZE[S.w.ratio], 8e6)).f; if (ext === 'mp4' && f.ext !== 'mp4') throw new Error('MP4 を作れない環境です'); return exportVideo({ fmt: fmt(ext), rate: RATE[S.w.fps][q], name: 't', quiet: true, handle }); };
  const load = async (x, name) => { pref.set('tour', true); await addAudio(wav(x, name)); await wait(50); };
  window.T = { wav, clicks, lib, read, onsets, near, small, make, load };
};
export const ready = async (open, o) => { const p = await open('/wavision/', o); await p.until(() => typeof S !== 'undefined' && !document.querySelector('#home').hidden); await p.ev(help); return p; };
export const demo = async (open, o) => { const p = await ready(open, o); await p.ev(async () => { pref.set('tour', true); await demo(); await checked; }); return p; };
