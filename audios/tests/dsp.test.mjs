// 音声処理の計算を確かめる。 使い方: node --test tests/
// index.html の <script id="dsp"> を取り出して、そのまま動かす（DSP_FILE で別のファイルも指定できる）。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = process.env.DSP_FILE
  ? readFileSync(process.env.DSP_FILE, "utf8")
  : readFileSync(new URL("../index.html", import.meta.url), "utf8").match(/<script id="dsp">([\s\S]*?)<\/script>/)[1];
(0, eval)(src);
const D = globalThis.DSP, SR = 48000;

const sine = (f, a, n, sr = SR, ph = 0) => Float32Array.from({ length: n }, (_, i) => a * Math.sin(2 * Math.PI * f * i / sr + ph));
let seed = 1;
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff) * 2 - 1;
const noise = (a, n) => Float32Array.from({ length: n }, () => a * rnd());
const rms = (x, a = 0, b = x.length) => { let s = 0; for (let i = a; i < b; i++) s += x[i] * x[i]; return Math.sqrt(s / (b - a)); };
const peak = (x, a = 0, b = x.length) => { let m = 0; for (let i = a; i < b; i++) m = Math.max(m, Math.abs(x[i])); return m; };
const db = D.a2db;
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ""} 結果 ${a} / 期待 ${b} ± ${tol}`);
function fx(type, p, L, R = L.slice()) {
  const e = new D.MAKE[type](SR); e.set({ ...D.defaults(type), ...p }); L = L.slice(); R = R.slice();
  for (let i = 0; i < L.length; i += 128) e.run(L.subarray(i, i + 128), R.subarray(i, i + 128), Math.min(128, L.length - i));
  return { L, R, e };
}
/* 1 つの周波数の強さ */
const tone = (x, f, a, b, sr = SR) => { let c = 0, s = 0; for (let i = a; i < b; i++) { c += x[i] * Math.cos(2 * Math.PI * f * i / sr); s += x[i] * Math.sin(2 * Math.PI * f * i / sr); } return 2 * Math.hypot(c, s) / (b - a); };

test("FFT は往復で元に戻る", () => {
  const f = new D.FFT(1024), re = noise(1, 1024), im = noise(1, 1024), a = re.slice(), b = im.slice();
  f.run(re, im, false); f.run(re, im, true);
  for (let i = 0; i < 1024; i++) { near(re[i], a[i], 1e-5); near(im[i], b[i], 1e-5); }
});

test("EQ: 曲線の式と実際の増幅が合う", () => {
  for (const [p, f] of [[{ lg: 6 }, 60], [{ hg: -9 }, 14000], [{ ag: 12, af: 1000, aq: 2 }, 1000], [{ hp: 200 }, 100], [{ lp: 3000 }, 6000], [{ hg: 6, lg: -6 }, 1000]]) {
    const x = sine(f, .1, SR), { L } = fx("eq", p, x), want = D.eqBands({ ...D.defaults("eq"), ...p }, SR).reduce((s, k) => s + (k ? D.response(k, SR, f) : 0), 0);
    near(db(rms(L, SR / 2) / rms(x, SR / 2)), want, .05, JSON.stringify(p));
  }
  near(D.response(D.coef("ls", SR, 120, .7071, 6), SR, 20), 6, .1); near(D.response(D.coef("hs", SR, 8000, .7071, 6), SR, 22000), 6, .15);
});

test("ハムノイズ低減: 50Hz と倍音だけを下げる", () => {
  const n = SR * 4, x = new Float32Array(n);
  for (const f of [50, 100, 150, 440]) sine(f, .1, n).forEach((v, i) => x[i] += v);
  const { L } = fx("hum", {}, x), g = f => db(tone(L, f, n / 2, n) / .1);
  for (const f of [50, 100, 150]) near(g(f), -24, .5, f + "Hz"); near(g(440), 0, .3, "440Hz");
});

test("コンプレッサー: 比率どおりに下がる", () => {
  const { L } = fx("comp", { th: -20, ratio: 4, knee: 0, at: .1, rel: 1000 }, new Float32Array(SR).fill(D.db2a(-8)));
  near(db(peak(L, SR / 2)), -17, .1);
  const q = fx("comp", { th: -20, ratio: 4, knee: 0 }, sine(440, D.db2a(-30), SR)); near(db(peak(q.L, SR / 2)), -30, .05);
});

test("ノイズゲート: 小さな音を下げ、大きな音は通す", () => {
  const x = new Float32Array(SR * 4); x.set(sine(300, .5, SR)); x.set(sine(300, D.db2a(-60), SR * 3), SR);
  const { L } = fx("gate", { th: -45, range: 40 }, x);
  near(db(peak(L, SR / 2, SR)), db(.5), .1); near(db(peak(L, SR * 3.5)), -100, .5);
});

test("リミッター: トゥルーピークが上限を超えず、小さな音は変えない", () => {
  for (const [name, x] of [["正弦波", sine(997, 2, SR)], ["サンプルの間に山", sine(12000, 1.4, SR, SR, Math.PI / 4)], ["雑音", noise(3, SR)], ["単発", (() => { const a = new Float32Array(SR); a[20000] = 4; return a; })()]]) {
    const { L, R } = fx("lim", { ceil: -1 }, x), m = new D.Loudness(SR); m.run(L, R, L.length);
    assert.ok(db(m.tp) <= -.9, `${name}: ${db(m.tp)} dBTP`);
  }
  const x = noise(.3, SR), { L, e } = fx("lim", {}, x);
  for (let i = e.latency; i < SR; i += 7) near(L[i], x[i - e.latency], 1e-6);
});

test("ノイズ低減: 遅れ以外は元のまま / ノイズを下げ、音は残す", () => {
  const x = noise(.3, SR), a = fx("nr", {}, x);
  for (let i = a.e.latency + 4096; i < SR; i += 11) near(a.L[i], x[i - a.e.latency], 1e-5);
  const n = SR * 4, nz = noise(.02, n), y = nz.slice(), t = sine(1000, .3, SR * 2);
  for (let i = 0; i < t.length; i++) y[SR * 2 + i] += t[i];
  const print = D.noisePrint(nz.subarray(0, SR), nz.subarray(0, SR), SR), { L } = fx("nr", { red: 20, print }, y);
  const cut = db(rms(L, SR, SR * 1.9) / rms(y, SR, SR * 1.9)); assert.ok(cut < -16, "ノイズの低減 " + cut);
  near(db(tone(L, 1000, SR * 3, n) / .3), 0, .3, "音の大きさ");
});

test("ラウドネス: BS.1770 の基準の信号", () => {
  const m = (L, R, mono) => { const x = new D.Loudness(SR, mono); x.run(L, R, L.length); return x; };
  let x = sine(997, 1, SR * 5); near(m(x, new Float32Array(x.length)).I, -3.01, .05, "0dBFS 997Hz 片側");
  x = sine(1000, D.db2a(-23), SR * 20); let r = m(x, x); near(r.I, -23, .1, "EBU 3341-1"); near(r.S, -23, .1); near(r.M, -23, .1);
  near(m(x, x, true).I, -26, .1, "モノラルは 1 チャンネル");
  const p = [[-36, 10], [-23, 60], [-36, 10]], y = new Float32Array(SR * 80); let o = 0;
  for (const [d, s] of p) { y.set(sine(1000, D.db2a(d), SR * s), o); o += SR * s; } near(m(y, y).I, -23, .1, "EBU 3341-3（ゲート）");
  near(db(m(sine(12000, .5, SR, SR, Math.PI / 4), new Float32Array(SR)).tp), -6.02, .4, "トゥルーピーク");
  for (const sr of [44100, 96000]) { const z = sine(997, 1, sr * 5, sr), q = new D.Loudness(sr); q.run(z, new Float32Array(z.length), z.length); near(q.I, -3.01, .05, sr + "Hz"); }
});

test("サンプルレート変換: 音程と大きさ、長さを保ち、折り返しを出さない", () => {
  for (const [a, b] of [[44100, 48000], [48000, 44100], [22050, 48000], [96000, 48000]]) {
    const x = sine(1000, .5, a * 2, a), r = new D.Resampler(a, b, 1), out = [];
    for (let i = 0; i < x.length; i += 10007) out.push(...r.push([x.subarray(i, i + 10007)], i + 10007 >= x.length)[0]);
    assert.equal(out.length, b * 2); const w = sine(1000, .5, b * 2, b); let e = 0;
    for (let i = 2000; i < b * 2 - 2000; i++) e = Math.max(e, Math.abs(out[i] - w[i])); assert.ok(db(e) < -80, `${a}→${b} 誤差 ${db(e)} dB`);
  }
  const r = new D.Resampler(96000, 48000, 1), y = r.push([sine(30000, 1, 96000, 96000)], true)[0]; assert.ok(db(peak(y, 1000, 47000)) < -80);
});

test("エンジン: 遅れるエフェクトがあってもトラックどうしがそろう", () => {
  const E = new D.Engine(SR), x = noise(.2, SR - SR % 128);
  E.config({ tracks: [{ id: "a", gain: 1, pan: 0, on: true, fx: [{ id: "f", type: "lim", on: true, p: D.defaults("lim") }] }, { id: "b", gain: -1, pan: 0, on: true, fx: [] }], master: { gain: 1, fx: [] } });
  E.feed({ n: x.length, d: { a: [x, x], b: [x, x] } }); const L = new Float32Array(128), R = new Float32Array(128); let m = 0;
  while (E.pull(L, R)) m = Math.max(m, peak(L)); assert.ok(m < 1e-6, "打ち消しの残り " + m);
});

test("リバーブとディレイ: 暴れず、余韻が tail の中で消える", () => {
  for (const [t, p] of [["rev", { size: 100, damp: 0, mix: 100 }], ["rev", {}], ["delay", { fb: 60, pp: 1 }], ["delay", { time: 100, fb: 0 }]]) {
    const n = SR * 14 - SR * 14 % 128, x = new Float32Array(n); x.set(noise(.5, 4800)); const { L, e } = fx(t, p, x), end = Math.min(n - 4800, Math.ceil(e.tail * SR) + 4800);
    assert.ok(peak(L) < 1.5, `${t} ${JSON.stringify(p)} ${peak(L)}`); assert.ok(db(rms(L, end, end + 4800) / rms(x, 0, 4800)) < -50, `${t} ${JSON.stringify(p)} ${db(rms(L, end, end + 4800))}`);
  }
  const x = new Float32Array(SR); x[0] = 1; const { L } = fx("delay", { time: 100, fb: 0, hc: 20000, mix: 50 }, x); assert.ok(peak(L, 4790, 4810) > .3); assert.ok(peak(L, 100, 4700) < 1e-6);
});
