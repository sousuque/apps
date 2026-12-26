// 5 分の音源を最後まで書き出す（SPEC 14 章の 2）。時間がかかるので LONG=30 か LONG=60 を付けたときだけ動かす
import { ready } from './help.mjs';
const fps = +process.env.LONG;
export default fps ? {
  async [`5 分・毎秒 ${fps} こま`](R, open) {
    const p = await ready(open); await p.ev(async fps => { const s = WV.mono(WV.sample()), { x } = T.clicks(300); for (let i = 0; i < x.length; i++) x[i] += s[i % s.length] * .02; await T.load(x, 'five.wav'); const o = look(); o.type = 'bars'; S.w.fps = fps; redo(); await checked; window.__v = null; const h = await (await navigator.storage.getDirectory()).getFileHandle('long.mp4', { create: true }); /* 実際の使い方と同じく、ファイルに書きながら保存する */
      T.make('mp4', 'std', h).then(async v => { const { v: tr } = await T.read(v.blob), st = await tr.computePacketStats(), a = await T.near(v.blob, 0, 2.5), b = await T.near(v.blob, 297.5, 300); window.__v = { sec: Math.round(v.ms / 1000), size: v.blob.size, n: st.packetCount, dur: await tr.computeDuration(), adur: a.dur, first: a.out, last: b.out, bad: v.bad.length }; }).catch(e => { window.__v = { err: String(e?.stack || e) }; }); }, fps);
    let r = null; for (let i = 0; i < 2400 && !r; i++) { await new Promise(q => setTimeout(q, 1000)); r = await p.ev(() => window.__v); } console.log(JSON.stringify(r)); R.eq('こまの数', r.n, 300 * fps); R.near('音と映像の長さの差', r.adur, r.dur, 1 / fps); r.first.forEach((t, i) => R.near('始めの音', t, i, .001)); R.eq('終わりの音の数', r.last.length, 2); r.last.forEach((t, i) => R.near('終わりの音', t, 298 + i, .001));
  },
} : {};
