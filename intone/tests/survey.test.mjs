// くせ診断の計算のテスト。仕様書（SPEC.md）の §8 を確かめる
import test from 'node:test';
import assert from 'node:assert/strict';
import { Survey, summary } from '../practice.js';
import { instrument, freqOf, noteName, toConcert } from '../engine.js';
import { follow, join, sing } from './synth.mjs';

const T = instrument('tsax'), A = 442, RATE = 48000;
const rest = s => new Float32Array(Math.round(RATE * s)), near = (a, b, d, m) => assert.ok(Math.abs(a - b) <= d, `${m ?? ''} ${a} と ${b}`);
/* 記譜音 w を c セントずらして sec 秒吹く。始まりの 0.15 秒は、40 セント低い所からずり上がる */
const blow = (w, c, sec = 2.1) => sing({ sec, f: t => freqOf(toConcert(w, T), A, c - 40 * Math.max(0, 1 - t / .15)), amp: t => .1 * Math.min(1, t / .03, (sec - t) / .03) });
const run = (s, x) => follow(x, T).map(r => s.push(r));

test('音ごとのずれを測り、吹き始めのずり上がりを除く', () => {
  const s = new Survey(T, A, 58, 61), want = [12, -8, 0, 33], x = join(...want.flatMap((c, i) => [blow(58 + i, c), rest(.25)]));
  const L = run(s, x);
  assert.equal(L.filter(r => r.hint === 'next').length, 4); assert.equal(L.findLast(r => r.hint === 'next').end, true); assert.equal(s.now, undefined);
  s.done.forEach((n, i) => { assert.equal(n.m, 58 + i); near(n.c, want[i], .5, noteName(n.m)); assert.ok(n.hi - n.lo < 1 && n.n === 75); });
});

test('音を切らずにつないでも、前の音を次の音として数えない', () => {
  // 前の音は 38 セント高い。次の音から見ると 62 セント低いだけなので、範囲（±70）に入ってしまう
  const s = new Survey(T, A, 60, 62), L = run(s, join(blow(60, 38, 4), blow(61, -10), blow(62, 5)));
  assert.ok(L.some(r => r.hint === 'hold')); [38, -10, 5].forEach((c, i) => near(s.list[i].c, c, 1, noteName(60 + i)));
});

test('別の音とオクターブ違いは数えず、何の音かを返す', () => {
  const s = new Survey(T, A, 67, 68); let L = run(s, blow(69, 0));
  assert.ok(L.some(r => r.hint === 'other' && r.step === 2 && r.m === 69)); assert.equal(s.i, 0); assert.ok(L.every(r => r.prog === 0));
  L = run(s, join(rest(.5), blow(79, 0))); assert.ok(L.some(r => r.hint === 'other' && r.step === 12)); assert.equal(s.i, 0);
});

test('短く吹いた分は合わせて数え、そのたびに出だしを除く', () => {
  const s = new Survey(T, A, 67, 67), one = join(blow(67, 20, .8), rest(.3));
  run(s, one); assert.ok(s.got.length > 15 && s.got.length < 30, `${s.got.length} 回`); for (let i = 0; i < 4 && s.now; i++) run(s, one);
  assert.equal(s.now, undefined); near(s.list[0].c, 20, 1);
});

test('前の音に戻る・飛ばす', () => {
  const s = new Survey(T, A, 58, 60); s.back(); assert.equal(s.i, 0);
  run(s, blow(58, 30)); assert.equal(s.i, 1); s.skip(); assert.equal(s.i, 2); s.back(); s.back(); assert.equal(s.i, 0); assert.deepEqual(s.done, []);
  run(s, join(rest(.2), blow(58, 4))); near(s.done[0].c, 4, .5); s.skip(); s.skip(); s.skip(); assert.equal(s.now, undefined); assert.equal(s.push({}).hint, 'end'); assert.equal(s.done.length, 1);
});

test('全体のずれと、音ごとのくせに分ける', () => {
  const r = summary([[58, 10], [59, 14], [60, 10], [61, -5], [62, 30], [63, 9.8], [64, 12]].map(([m, c]) => ({ m, c, n: 75 })));
  assert.equal(r.all, 10); assert.deepEqual(r.high.map(n => n.m), [62, 59, 64]); assert.deepEqual(r.low.map(n => n.m), [61]); assert.equal(r.list[3].h, -15);
});
