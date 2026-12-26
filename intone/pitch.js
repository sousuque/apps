/* 音程を求める Worker。capture.js から 20ms ごとに届く音を調べ、結果だけを画面に送る。音は残さない */
import { Tracker, detect, level } from './engine.js';

const track = new Tracker();
let pl = null, buf = null, got = 0, gate = -55, base = Infinity;

function take({ data: { d, peak, at } }) {
  if (!pl || d.length !== pl.hop) return; // 楽器を替えた直後に届いた、前の設定の音は捨てる
  buf.copyWithin(0, d.length); buf.set(d, buf.length - d.length);
  if ((got += d.length) < pl.need) return;
  // 計算が追いつかないときは、古い分の計算を飛ばして今の音に追いつく
  const lag = performance.now() - at * 1000;
  base = Math.min(base + .01, lag);
  if (lag - base > 80) return;
  const t0 = performance.now(), lv = level(buf, pl), loud = lv > gate, r = loud ? detect(buf, pl) : { f: 0, c: 0 };
  const s = track.push(r, loud);
  postMessage({ state: s.state, f: s.f, held: s.held, raw: r.f, c: r.c, loud, lv, at, peak: peak > 0 ? 20 * Math.log10(peak) : -120, ms: performance.now() - t0 });
}

onmessage = ({ data }) => {
  if (data.port) { data.port.onmessage = take; base = Infinity; }
  if (data.pl) { pl = data.pl; buf = new Float32Array(pl.need); got = 0; track.reset(); }
  if (data.gate !== undefined) gate = data.gate;
  if (data.reset) track.reset();
};
