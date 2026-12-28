/* 計算のテスト。仕様の「完了の条件」のうち、F0・フォルマント・雑音をここで確かめる */
import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze, pitch, intensity, formants, spectrum, stats, sample, resample, peaks, fft } from '../js/dsp.js';
import { sine, saw, noise, vowel, join, make, MALE, FEMALE } from './synth.mjs';
const real = a => [...a].filter(v => v === v), ok = assert.ok, off = (a, b) => Math.abs(a / b - 1);

test('100・200・400Hz の合成音で、F0 の誤差が 1% 以内（どの時刻でも）', t => {
  let worst = 0;
  for (const fs of [44100, 48000]) for (const hz of [100, 200, 400]) for (const g of [sine, saw]) {
    const f = pitch(g(hz, .6, fs), fs, { hop: .005 }), v = real(f), e = Math.max(...v.map(x => off(x, hz))); worst = Math.max(worst, e);
    ok(v.length >= f.length - 2, `${hz} 線が切れない`); ok(e < .01, `${fs} ${hz} ${g.name} ${e}`);
  }
  t.diagnostic(`いちばん大きな誤差 ${(worst * 100).toFixed(2)}%`);
});
test('探す範囲の端と、動く高さ', () => {
  for (const hz of [76, 130, 300, 495]) for (const g of [sine, saw]) ok(real(pitch(g(hz, .5, 44100), 44100)).every(x => off(x, hz) < .015), `${hz}`);
  ok(real(pitch(saw(600, .5, 44100), 44100, { floor: 75, ceil: 800 })).every(x => off(x, 600) < .01), '範囲を変えられる');
  const f = pitch(vowel(MALE.a, t => 120 + 80 * t, 1, 48000), 48000); ok(f.slice(5, 95).every((v, i) => off(v, 120 + 80 * (i + 5) * .01) < .01));
});
test('強さ・平均・時刻の値', () => {
  const x = join(sine(200, .5, 48000, .5), sine(200, .5, 48000, .05)), db = intensity(x, 48000);
  ok(Math.abs(db[25] - 20 * Math.log10(.5 / Math.SQRT2)) < .1); ok(Math.abs(db[25] - db[75] - 20) < .1);
  const a = analyze(x, 48000), s = stats(a, .1, .4); ok(off(s.f0, 200) < .005 && Math.abs(s.dur - .3) < 1e-9 && s.voiced === 1); ok(off(sample(a, 'f0', .2512), 200) < .005);
  const z = analyze(new Float32Array(4800), 48000); ok(!real(z.f0).length && !real(z.f1).length && Number.isNaN(stats(z, 0, .1).f0)); ok(analyze(new Float32Array(1), 48000).count === 1, 'ごく短くても止まらない');
});
test('声紋：山の周波数と時刻が合い、広帯域は時間、狭帯域は周波数に細かい', () => {
  const fs = 48000, x = join(new Float32Array(fs / 2), saw(150, .5, fs)), o = { t0: 0, t1: 1, w: 200, h: 250, fmax: 5000 }, wide = spectrum(x, fs, { ...o, win: .005 }), nar = spectrum(x, fs, { ...o, win: .03 });
  const col = (d, c) => Array.from({ length: 250 }, (_, y) => d[(249 - y) * 200 + c]), at = hz => Math.round(hz / 20 - .5), n = col(nar, 150), w = col(wide, 150);
  ok(n[at(300)] - n[at(375)] > 25, '倍音が分かれる'); ok(w[at(300)] - w[at(375)] < 12, '広帯域では分かれない'); ok(col(wide, 97)[20] < col(wide, 104)[20] - 40, '始まりの時刻');
  const one = spectrum(sine(1000, .5, fs), fs, { t0: .1, t1: .4, w: 10, h: 250, fmax: 5000, win: .03 }), c = Array.from({ length: 250 }, (_, y) => one[(249 - y) * 10 + 5]); ok(Math.abs(c.indexOf(Math.max(...c)) - at(1000)) <= 1);
});
test('土台：FFT・標本化周波数の変換・波形の区切り', () => {
  const re = Float64Array.from({ length: 64 }, (_, i) => Math.cos(2 * Math.PI * 5 * i / 64)), im = new Float64Array(64); fft(re, im); ok(Math.abs(re[5] - 32) < 1e-9 && Math.abs(re[6]) < 1e-9);
  for (const [a, b] of [[48000, 11000], [44100, 16000], [8000, 11000]]) { const y = resample(sine(500, .2, a), a, b), z = sine(500, .2, b); let e = 0; for (let i = 200; i < y.length - 200; i++) e = Math.max(e, Math.abs(y[i] - z[i])); ok(e < .003, `${a}→${b} ${e}`); }
  const hi = resample(sine(7000, .2, 48000), 48000, 11000); ok(Math.max(...hi.slice(200, -200).map(Math.abs)) < .003, '折り返しが出ない');
  const p = peaks(Float32Array.of(...Array(130).fill(.1), -.5)); ok(p.length === 4 && Math.abs(p[2] + .5) < 1e-6);
});
