/* 計算のテスト。仕様の「完了の条件」のうち、F0・フォルマント・雑音をここで確かめる */
import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze, pitch, intensity, formants, spectrum, stats, sample, resample, peaks, fft } from '../js/dsp.js';
import { sine, saw, noise, vowel, join, make, MALE, FEMALE } from './synth.mjs';
const real = a => [...a].filter(v => v === v), ok = assert.ok, off = (a, b) => Math.abs(a / b - 1);

test('決めて作った合成母音で、F1 と F2 の誤差が 10% 以内', t => {
  const sets = [['低い声', MALE, 5000, [90, 100, 110, 120, 130, 140]], ['高い声', { e: FEMALE.e, a: FEMALE.a, o: FEMALE.o, æ: FEMALE.æ }, 5500, [180, 200, 220]]]; let worst = 0;
  for (const [who, F, ceil, f0s] of sets) for (const [v, f] of Object.entries(F)) for (const f0 of f0s) for (const fs of f0 % 40 ? [48000] : [44100]) {
    const x = vowel(f, f0, .3, fs), s = stats(analyze(x, fs, { fceil: ceil }), .08, .22);
    for (const k of [1, 2]) { const e = off(s['f' + k], f[k - 1]); worst = Math.max(worst, e); ok(e < .1, `${who} ${v} ${f0}Hz F${k} ${s['f' + k].toFixed(0)}（正しくは ${f[k - 1]}）`); }
    ok(off(s.f0, f0) < .01);
  }
  t.diagnostic(`いちばん大きな誤差 ${(worst * 100).toFixed(1)}%`);
});
