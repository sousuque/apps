// 計算のテストのうち、音の検出の精度。時間がかかるので、ファイルに分けて同時に動かす
import test from 'node:test';
import assert from 'node:assert/strict';
import { INSTRUMENTS, noteName, cents, SURE } from '../engine.js';
import { random, once, TONES } from './synth.mjs';

const rate = 44100;
test(`全楽器の全音域で ±1 セント以内、オクターブを取り違えない（${rate}Hz）`, () => {
  const rnd = random(2);
  for (const ins of INSTRUMENTS) for (let m = ins.lo; m <= ins.hi; m++) for (const tone in TONES) {
    const f = 440 * 2 ** ((m + rnd.R() - .5 - 69) / 12), r = once(rnd, ins, rate, { f, tone }), e = cents(r.f, f);
    assert.ok(r.c >= SURE && Math.abs(e) <= 1, `${ins.name} ${noteName(m)} ${tone}: ${e.toFixed(2)} セント、確かさ ${r.c.toFixed(3)}`);
  }
});
