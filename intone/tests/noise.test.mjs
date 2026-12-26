// 計算のテストのうち、音の検出の精度。時間がかかるので、ファイルに分けて同時に動かす
import test from 'node:test';
import assert from 'node:assert/strict';
import { INSTRUMENTS, instrument, noteName, freqOf, cents } from '../engine.js';
import { random, once, TONES } from './synth.mjs';

test('雑音（SN 比 25dB）があってもオクターブを取り違えない', () => {
  const rnd = random(3);
  for (const ins of INSTRUMENTS) for (let m = ins.lo; m <= ins.hi; m++) for (const tone in TONES) {
    const f = freqOf(m, 442), e = cents(once(rnd, ins, 48000, { f, tone, snr: 25 }).f, f);
    assert.ok(Math.abs(e) < 5, `${ins.name} ${noteName(m)} ${tone}: ${e.toFixed(2)} セント`);
  }
});

test('テナーサックスの音域より上（フラジオ）も、1 オクターブ低く読まない', () => {
  const rnd = random(4), ins = instrument('tsax');
  for (let m = ins.hi + 1; m <= ins.hi + 10; m++) for (const tone in TONES) {
    const f = freqOf(m, 442), r = once(rnd, ins, 48000, { f, tone, snr: 30 });
    assert.ok(Math.abs(cents(r.f, f)) < 5, `${noteName(m)} ${tone}: ${r.f.toFixed(1)}Hz`);
  }
});

test('16・96・192kHz の機器でも測れる', () => {
  const rnd = random(5);
  for (const rate of [16000, 96000, 192000]) for (const id of ['tsax', 'tuba', 'clarinet']) for (const m of [50, 58, 64]) {
    const f = freqOf(m, 442), e = cents(once(rnd, instrument(id), rate, { f }).f, f);
    assert.ok(Math.abs(e) < 1, `${rate}Hz ${id} ${noteName(m)}: ${e.toFixed(2)}`);
  }
});
