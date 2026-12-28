// 練習の音声処理（速さ・高さ・くり返し）を確かめる。 使い方: node --test tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

(0, eval)(readFileSync(new URL("../index.html", import.meta.url), "utf8").match(/<script id="dsp">([\s\S]*?)<\/script>/)[1]);
const D = globalThis.DSP, SR = 48000, XF = 384;
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ""} 結果 ${a} / 期待 ${b} ± ${tol}`);
const sine = (f, a, n) => Float32Array.from({ length: n }, (_, i) => a * Math.sin(2 * Math.PI * f * i / SR));
const cents = (f, g) => 1200 * Math.log2(f / g);
function freq(x, a, b) { let c = 0, p = -1, q = -1; for (let i = a + 1; i < b; i++) if (x[i - 1] < 0 && x[i] >= 0) { const t = i - 1 + x[i - 1] / (x[i - 1] - x[i]); if (p < 0) p = t; q = t; c++; } return (c - 1) / (q - p) * SR; }
/* 出力の 0 番目は、pos より XF（つなぎ目のならし）だけ手前 */
function make(x, o, sel, y = x) {
  const P = new D.Practice(SR); P.pg.clear(x.length);
  for (let i = 0; i * D.PG < x.length; i++) { const c = a => { const z = new Float32Array(D.PG); z.set(a.subarray(i * D.PG, (i + 1) * D.PG)); return z; }; P.pg.put(i, c(x), c(y)); }
  P.E.config({ tracks: [{ id: "w", gain: 1, pan: 0, on: true, fx: [] }], master: { gain: 1, fx: [] } }); P.set({ ...D.PRAC, ...o }, sel); return P;
}
function run(x, o, sel, n, start = 0, y = x) { const P = make(x, o, sel, y); P.start(start); n = Math.ceil(n / 128) * 128; const L = new Float32Array(n), R = new Float32Array(n); for (let i = 0; i < n; i += 128) P.pull(L.subarray(i, i + 128), R.subarray(i, i + 128)); return { L, R, P }; }

test("440Hz の高さ: どの速さでも 3 セント以内、高さを変えたときも合う", () => {
  const x = sine(440, .5, SR * 8);
  for (const [speed, semi, cent] of [[50, 0, 0], [25, 0, 0], [150, 0, 0], [70, 0, 0], [100, 1, 0], [100, 12, 0], [100, -12, 0], [60, -3, 25], [125, 7, -50]]) {
    const { L } = run(x, { speed, semi, cent }, null, SR * 4); near(cents(freq(L, SR, SR * 3.5), 440), semi * 100 + cent, .1, `${speed}% ${semi} ${cent}`);
    let lo = 1, hi = 0; for (let i = SR; i < SR * 3.5; i += 480) { let m = 0; for (let k = 0; k < 480; k++) m = Math.max(m, Math.abs(L[i + k])); lo = Math.min(lo, m); hi = Math.max(hi, m); } near(lo, .5, .01, "音量"); near(hi, .5, .01, "音量");
  }
});

test("44.1kHz と 96kHz でも、高さと長さが合う", () => {
  for (const sr of [44100, 96000]) { const n = sr * 3, x = Float32Array.from({ length: n }, (_, i) => .5 * Math.sin(2 * Math.PI * 440 * i / sr)), P = new D.Practice(sr); P.pg.clear(n); for (let i = 0; i * D.PG < n; i++) { const z = new Float32Array(D.PG); z.set(x.subarray(i * D.PG, (i + 1) * D.PG)); P.pg.put(i, z, z.slice()); } P.E.config({ tracks: [{ id: "w", gain: 1, pan: 0, on: true, fx: [] }], master: { gain: 1, fx: [] } }); P.set({ ...D.PRAC, speed: 50, semi: 12, loop: false }, [sr, sr * 2]); P.start(sr); const L = new Float32Array(Math.ceil(sr * 2.2 / 128) * 128), R = new Float32Array(L.length); for (let i = 0; i < L.length; i += 128) P.pull(L.subarray(i, i + 128), R.subarray(i, i + 128)); near(cents(freq(L, sr * .4, sr * 1.8) / SR * sr, 880), 0, .1, `${sr}`); near(P.endN - Math.round(sr * .008), sr * 2, 256, `${sr} 長さ`); }
});

test("100% で高さも同じなら、元の音のまま", () => {
  const x = Float32Array.from({ length: SR * 2 }, (_, i) => ((i * 7919) % 1009) / 1009 - .5), y = sine(300, .3, SR * 2), { L, R } = run(x, {}, null, SR * 1.5, 0, y);
  for (let i = 1000; i < SR; i++) { near(L[i], x[i - XF], 1e-6); near(R[i], y[i - XF], 1e-6); }
});

test("高さを変えても、長さは変わらない", () => {
  for (const semi of [1, -5, 12]) { const P = make(sine(440, .5, SR * 3), { semi, loop: false }, [SR, SR * 2]); P.start(SR); const a = new Float32Array(128), b = new Float32Array(128); let n = 0; while (P.on && n < SR * 5) { P.pull(a, b); n += 128; } near(P.endN - XF, SR, 256, `${semi} 半音`); }
});

for (const speed of [100, 50]) test(`2 秒の区間を 100 回くり返しても、始点と終点がずれない（${speed}%）`, () => {
  /* 始点と終点の 0.1 秒内側に、短い音を置く */
  const a = SR * 3, b = SR * 5, x = new Float32Array(SR * 8), per = 2 * SR / (speed / 100), at = [4800, 2 * SR - 4800]; for (const p of at) for (let k = 0; k < 200; k++) x[a + p + k] = Math.sin(k * .4) * Math.exp(-k / 40) * .8;
  const P = make(x, { speed }, [a, b]); P.start(a); const L = new Float32Array(128), R = new Float32Array(128), on = []; let last = -9999;
  for (let i = 0; i < per * 101; i += 128) { P.pull(L, R); for (let k = 0; k < 128; k++) if (Math.abs(L[k]) > .2 && i + k - last > 2000) on.push(last = i + k); else if (Math.abs(L[k]) > .2) last = i + k; }
  assert.ok(on.length >= 201, `${on.length} 個`); on.forEach((t, i) => near(t - XF, Math.floor(i / 2) * per + at[i % 2] / (speed / 100), 8, `${Math.floor(i / 2) + 1} 回目`));
});

test("つなぎ目で雑音が出ない", () => {
  const x = sine(440, .5, SR * 4), a = SR, b = SR * 1.5 + 37, bend = (L, i) => Math.abs(L[i + 1] - 2 * L[i] + L[i - 1]);
  for (const [speed, semi] of [[100, 0], [50, 0], [80, 3]]) for (const gap of ["", "rest"]) { const { L, P } = run(x, { speed, semi, gap, sec: .1 }, [a, b], SR * 4, a); let m = 0, s = 0; for (let i = 1; i < L.length - 1; i++) m = Math.max(m, bend(L, i)); for (let i = 9000; i < 18000; i++) s = Math.max(s, bend(L, i)); assert.ok(P.done >= 2); assert.ok(m / s < 1.1, `${speed}% ${semi} ${gap} ${m / s}`); }
});

test("音の出だしが、ゆっくりにしても正しい時刻に鋭く鳴る", () => {
  const x = new Float32Array(SR * 4), on = []; for (let k = 0; k < 12; k++) { const o = SR * .5 + k * (SR * .25 + 17), f = 220 * 2 ** ([0, 4, 7, 12, 3][k % 5] / 12); on.push(o); for (let i = 0; i < SR * .24; i++) for (let h = 1; h < 8; h++) x[o + i] += .2 / h * Math.sin(2 * Math.PI * f * h * i / SR) * Math.exp(-i / 6000) * Math.min(1, (SR * .24 - i) / 1500); }
  for (const speed of [75, 50, 25]) { const { L } = run(x, { speed }, null, SR * 3.6 / (speed / 100)), env = i => { let s = 0; for (let k = 0; k < 96; k++) s += L[i + k] ** 2; return Math.sqrt(s / 96); };
    for (const o of on.slice(1)) { const t = Math.round(o / (speed / 100)) + XF; let pk = 0, pre = 0; for (let i = t; i < t + 1500; i += 48) pk = Math.max(pk, env(i)); let i = t - 1500; while (env(i) < pk * .5) i += 12; near(i, t, 144, `${speed}%`); for (let q = t - 900; q < t - 200; q += 96) pre = Math.max(pre, env(q)); assert.ok(pre < pk * .15, `${speed}% 手前のもれ ${pre / pk}`); } }
});

test("少しずつ速く: 決めた回数ごとに上がり、目標で止まる", () => {
  const P = make(sine(440, .5, SR * 2), { ramp: true, speed: 60, to: 75, step: 10, every: 2 }, [SR, SR + 4800]), L = new Float32Array(128), R = new Float32Array(128), seen = []; P.start(SR); while (P.done < 7) { P.pull(L, R); if (P.cur) seen[P.done] ??= P.speed; } assert.deepEqual(seen.slice(0, 7), [60, 60, 70, 70, 75, 75, 75]);
});

test("拍の合図: 速さに合わせた間隔で鳴り、最後の拍の 1 拍後に始点が来る", () => {
  const x = new Float32Array(SR * 3); for (let k = 0; k < 100; k++) x[SR + k] = -.9; const { L } = run(x, { speed: 50, gap: "count", beats: 3, bpm: 240, first: true }, [SR, SR * 2], SR * 2, SR), beat = SR * 60 / 120, on = []; let last = -9999; for (let i = 0; i < L.length; i++) if (Math.abs(L[i]) > .1) { if (i - last > 4000) on.push(i); last = i; }
  assert.equal(on.length, 4); on.forEach((t, i) => near(t - XF, i * beat, 60, `${i + 1} つ目`));
});

test("左右の調整: 片側だけ、中央だけを消す", () => {
  const mid = sine(300, .3, SR * 2), sd = sine(1100, .2, SR * 2), l = mid.map((v, i) => v + sd[i]), r = mid.map((v, i) => v - sd[i]), amp = (x, f) => { let c = 0, s = 0; for (let i = 9600; i < 57600; i++) { c += x[i] * Math.cos(2 * Math.PI * f * i / SR); s += x[i] * Math.sin(2 * Math.PI * f * i / SR); } return 2 * Math.hypot(c, s) / 48000; };
  let o = run(l, { side: "c", cut: 100, speed: 80 }, null, SR * 1.5, 0, r); for (const x of [o.L, o.R]) { near(amp(x, 300), 0, .002); near(amp(x, 1100), .2, .004); } near(amp(o.L.map((v, i) => v + o.R[i]), 1100), .4, .01, "左右を足しても消えない");
  o = run(sine(300, .3, SR * 2), { side: "r" }, null, SR * 1.5, 0, sine(700, .2, SR * 2)); for (const x of [o.L, o.R]) { near(amp(x, 300), 0, .002); near(amp(x, 700), .2, .002); }
});

test("波形が届くまで待ち、届いたら続きから鳴る", () => {
  const x = sine(440, .5, D.PG * 3), P = new D.Practice(SR), pg = i => x.slice(i * D.PG, (i + 1) * D.PG), L = new Float32Array(128), R = new Float32Array(128); P.pg.clear(x.length); P.E.config({ tracks: [{ id: "w", gain: 1, pan: 0, on: true, fx: [] }], master: { gain: 1, fx: [] } }); P.set({ ...D.PRAC }, null); P.start(0);
  P.pull(L, R); assert.ok(P.stall); assert.deepEqual(P.want(), [0, 1, 2]); P.pg.put(0, pg(0), pg(0)); let n = 0; while (!P.stall || !n) { P.pull(L, R); n++; } const at = P.last; for (let i = 0; i < 20; i++) P.pull(L, R); assert.equal(P.last, at); P.pg.put(1, pg(1), pg(1)); P.pull(L, R); assert.ok(!P.stall && P.last > at);
});

test("単音の高さを読み取る", () => {
  for (const f of [58.27, 103.8, 207.65, 440, 932.3]) { const x = new Float32Array(5760); for (let h = 1; h < 7; h++) for (let i = 0; i < x.length; i++) x[i] += .2 / h * Math.sin(2 * Math.PI * f * h * i / SR + h); near(cents(D.pitchOf(x, SR), f), 0, 5, f); }
  assert.equal(D.pitchOf(new Float32Array(5760), SR), 0); let s = 1; assert.equal(D.pitchOf(Float32Array.from({ length: 5760 }, () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff) - .5), SR), 0);
});
