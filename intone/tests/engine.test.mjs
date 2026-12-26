// node --test tests/   … 計算のテスト。仕様書（SPEC.md）の §3.3・§5・§6・§19 を確かめる
import test from 'node:test';
import assert from 'node:assert/strict';
import { INSTRUMENTS, TARGETS, instrument, noteName, toConcert, toWritten, freqOf, measure, cents, quantile, median, sd, drift, stability } from '../engine.js';
import { random, synth, follow, join, TONES } from './synth.mjs';

test('記譜音と実音の対応が、移調の表のすべてで正しい', () => {
  const T = { flute: ['C5', 'G4'], clarinet: ['B♭4', 'F4'], tsax: ['B♭3', 'F3'], bcl: ['B♭3', 'F3'], asax: ['E♭4', 'B♭3'], bsax: ['E♭3', 'B♭2'], horn: ['F4', 'C4'], oboe: ['C5', 'G4'], trombone: ['C5', 'G4'], trumpet: ['B♭4', 'F4'] };
  for (const [id, [c5, g4]] of Object.entries(T)) {
    const i = instrument(id);
    assert.equal(noteName(toConcert(72, i)), c5, i.name);
    assert.equal(noteName(toConcert(67, i)), g4, i.name);
    assert.equal(toWritten(toConcert(67, i), i), 67);
  }
});

test('楽器の表に矛盾がない', () => {
  assert.equal(instrument('ない楽器').id, 'tsax');
  for (const i of INSTRUMENTS) {
    assert.ok(toConcert(i.from, i) >= i.lo && toConcert(i.to, i) <= i.hi, i.name + ' の診断の範囲');
    assert.ok(toConcert(i.ref, i) >= i.lo && toConcert(i.ref, i) <= i.hi, i.name + ' の基準音');
    if (i.id !== 'other') assert.equal(noteName(toConcert(i.ref, i)).slice(0, -1), 'B♭', i.name + ' の基準音は実音 B♭');
  }
  const t = instrument('tsax');
  assert.deepEqual([t.lo, t.hi].map(m => noteName(toWritten(m, t))), ['B♭3', 'F♯6']);
});

test('音名・周波数・ずれ', () => {
  assert.equal(noteName(69), 'A4'); assert.equal(noteName(60), 'C4'); assert.equal(noteName(26), 'D1');
  for (const a4 of [430, 442, 450]) {
    assert.ok(Math.abs(freqOf(69, a4) - a4) < 1e-9);
    const r = measure(freqOf(53, a4, 7), a4);
    assert.equal(r.m, 53); assert.ok(Math.abs(r.cents - 7) < 1e-9); assert.ok(Math.abs(r.target - freqOf(53, a4)) < 1e-9);
  }
});

test('和音の中の目標', () => {
  assert.deepEqual(TARGETS.map(t => Math.round(t.t)), [0, 0, 16, -14, 2]);
  // 平均律どおりの音を入れたまま目標を替える
  assert.deepEqual(TARGETS.map(t => Math.round(measure(freqOf(64, 442), 442, t.t).cents)), [0, 0, -16, 14, -2]);
  for (const t of TARGETS) for (let p = 40; p < 90; p += .037) assert.ok(Math.abs(measure(freqOf(p, 442), 442, t.t).cents) <= 50 + 1e-6);
});

test('統計', () => {
  assert.equal(median([3, 1, 2]), 2); assert.equal(quantile([0, 10], .25), 2.5); assert.ok(Number.isNaN(median([])));
  assert.equal(sd([1, 1, 1]), 0); assert.equal(sd([-2, 2]), 2);
  assert.ok(Math.abs(drift([0, 1, 2, 3]) - 3) < 1e-9); assert.equal(drift([5]), 0);
  assert.equal(stability(0, 0), 100); assert.equal(stability(50, 50), 0);
});

test('音漏れが大きいときは、別の音の値を出さずに「検出中」にする', () => {
  const rnd = random(6), ins = instrument('tsax');
  for (const leak of [-20, -15, -12, -9, -6]) {
    let on = 0, wrong = 0, all = 0;
    for (let i = 0; i < 18; i++) {
      const f = 440 * 2 ** ((ins.lo + rnd.R() * 32 - 69) / 12);
      for (const r of follow(synth(rnd, { f, rate: 48000, n: 28800, tone: Object.keys(TONES)[i % 6], snr: 30, leak }), ins)) { all++; if (r.state !== 'on') continue; on++; if (Math.abs(cents(r.f, f)) > 60) wrong++; }
    }
    assert.ok(wrong <= on * .02, `漏れ ${leak}dB で別の音 ${wrong}/${on}`);
    if (leak <= -20) assert.ok(on > all * .6, `漏れ ${leak}dB で値が出た ${on}/${all}`);
    if (leak >= -9) assert.ok(on < all * .1, `漏れ ${leak}dB で値が出た ${on}/${all}`);
  }
});

test('吹いていないときは値を出さない', () => {
  const rnd = random(7), ins = instrument('tsax'), hiss = synth(rnd, { rate: 48000, n: 48000, snr: 0, amp: .01 });
  assert.ok(follow(hiss, ins).every(r => r.state !== 'on'), '雑音だけ');
  assert.ok(follow(new Float32Array(48000), ins).every(r => r.state === 'quiet'), '無音');
  const hum = synth(rnd, { rate: 48000, n: 48000, f: 100, amp: 10 ** (-60 / 20) });
  assert.ok(follow(hum, ins).every(r => r.state === 'quiet'), '小さな電源の雑音は、無視する大きさより下');
});

test('音の移り変わりと途切れ', () => {
  const rnd = random(8), ins = instrument('tsax'), n = s => Math.round(48000 * s), tone = (m, s) => synth(rnd, { f: freqOf(m, 442), rate: 48000, n: n(s) });
  const at = (L, s) => L[Math.min(L.length - 1, Math.round((s - .054) / .02))];
  let L = follow(join(tone(53, .6), tone(60, .6)), ins);
  assert.equal(measure(at(L, .55).f, 442).m, 53);
  const t = L.findIndex(r => r.state === 'on' && measure(r.f, 442).m === 60) * .02 + .054;
  assert.ok(t > .6 && t < .85, `次の音に移るまで ${(t - .6).toFixed(2)} 秒`);
  assert.ok(L.every(r => r.state !== 'on' || [53, 60].includes(measure(r.f, 442).m)), '途中で別の音を出さない');
  L = follow(join(tone(53, .5), new Float32Array(n(.12)), tone(53, .5)), ins);
  const s0 = L.findIndex(r => r.state === 'on');
  assert.ok(L.slice(s0).every(r => r.state === 'on'), '0.12 秒の途切れでは消えない');
  L = follow(join(tone(53, .5), new Float32Array(n(.8))), ins);
  assert.equal(at(L, 1.25).state, 'quiet');
  assert.ok(s0 * .02 + .054 < .2, `値が出るまで ${(s0 * .02 + .054).toFixed(2)} 秒`);
});
