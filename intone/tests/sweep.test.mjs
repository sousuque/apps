// 計算のテストのうち、音の検出の精度。時間がかかるので、ファイルに分けて同時に動かす
import test from 'node:test';
import assert from 'node:assert/strict';
import { instrument, cents } from '../engine.js';
import { random, once, TONES } from './synth.mjs';

for (const rate of [44100, 48000]) test(`100〜1,000Hz の合成音で誤差が ±1 セント以内（${rate}Hz）`, () => {
  const rnd = random(1), tenor = instrument('tsax'), all = instrument('other');
  for (let f = 100; f <= 1000; f *= 1.017) for (const tone in TONES) for (const ins of f < 780 ? [tenor, all] : [all]) {
    const e = cents(once(rnd, ins, rate, { f, tone }).f, f);
    assert.ok(Math.abs(e) <= 1, `${f.toFixed(1)}Hz ${tone} ${ins.name}: ${e.toFixed(2)} セント`);
  }
});
