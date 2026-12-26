// テストで使う合成音。6 種類の倍音と、まわりの楽器の音漏れ、雑音を作る
import { LowPass, Tracker, plan, detect, level } from '../engine.js';

export function random(seed) {
  const R = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  return { R, G: () => Math.sqrt(-2 * Math.log(R() + 1e-12)) * Math.cos(2 * Math.PI * R()) };
}
export const TONES = {
  正弦波: [1],
  サックス風: [1, .9, .7, .5, .4, .3, .2, .15, .1, .08],
  基音が弱い: [.05, 1, .8, .6, .5, .3, .2, .1],
  奇数倍音: [1, .05, .6, .04, .4, .03, .2],
  偶数倍音: [.15, 1, .1, .7, .08, .4, .05, .2],
  金管風: [.3, .6, 1, 1, .8, .6, .5, .4, .3, .2, .15, .1],
};
const power = h => h.reduce((s, a) => s + a * a / 2, 0);
/* f: 周波数、n: 長さ。snr は雑音の SN 比（dB）、leak はほかの 4 つの楽器の大きさ（dB）。全体の大きさは amp（実効値） */
export function synth({ R, G }, { f, rate, n, tone = 'サックス風', snr, leak, amp = .1 }) {
  const x = new Float64Array(n), h = TONES[tone], p = power(h);
  const add = (f, h, g) => h.forEach((a, k) => {
    const w = 2 * Math.PI * f * (k + 1) / rate, c = 2 * Math.cos(w), ph = R() * 2 * Math.PI;
    if (w > 2.8) return;
    let y1 = Math.sin(ph - w), y2 = Math.sin(ph - 2 * w);
    for (let i = 0; i < n; i++) { const y = c * y1 - y2; x[i] += a * g * y; y2 = y1; y1 = y; }
  });
  if (f) add(f, h, 1);
  if (leak !== undefined) for (let j = 0; j < 4; j++) add(440 * 2 ** ((40 + R() * 40 - 69) / 12), TONES.金管風, Math.sqrt(p / power(TONES.金管風) / 4) * 10 ** (leak / 20));
  if (snr !== undefined) { const s = Math.sqrt(p / 10 ** (snr / 10)); for (let i = 0; i < n; i++) x[i] += s * G(); }
  const g = amp / Math.sqrt(p);
  return Float32Array.from(x, v => v * g);
}

// マイクから届くときと同じ道すじ（128 個ずつ低域通過に通す）で、1 回分を検出する
export const filter = (x, rate, pl) => {
  const lp = new LowPass(rate, pl.D), out = new Float32Array(Math.ceil(x.length / pl.D) + 1);
  let n = 0;
  for (let i = 0; i < x.length; i += 128) n += lp.run(x.subarray(i, i + 128), out, n);
  return out.subarray(0, n);
};
export const once = (rnd, ins, rate, o) => { const pl = plan(ins, rate); return detect(filter(synth(rnd, { rate, n: (pl.need + 80) * pl.D, ...o }), rate, pl), pl); };

// 続けて届く音を、Worker と同じように 20ms ごとに調べる
export function follow(x, ins, gate = -55, rate = 48000) {
  const pl = plan(ins, rate), y = filter(x, rate, pl), tr = new Tracker(), out = [];
  for (let e = pl.need; e <= y.length; e += pl.hop) { const w = y.subarray(e - pl.need, e), lv = level(w, pl), loud = lv > gate, r = detect(w, pl); out.push({ ...tr.push(r, loud), raw: r.f, c: r.c, loud, lv, at: e / pl.sr }); }
  return out;
}
export const join = (...a) => { const x = new Float32Array(a.reduce((s, v) => s + v.length, 0)); let o = 0; for (const v of a) { x.set(v, o); o += v.length; } return x; };
/* 高さと大きさが時間で変わる音。f・amp は、時刻（秒）から周波数と実効値を返す関数 */
export function sing({ rate = 48000, sec, f, amp = () => .1, tone = 'サックス風' }) {
  const h = TONES[tone], g = 1 / Math.sqrt(power(h)); let p = 0;
  return Float32Array.from({ length: Math.round(sec * rate) }, (_, i) => { const t = i / rate; p += f(t) / rate; let s = 0; for (let k = 0; k < h.length; k++) s += h[k] * Math.sin(2 * Math.PI * p * (k + 1) + k); return s * g * amp(t); });
}
