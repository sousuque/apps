// ロングトーンの計算のテスト。仕様書（SPEC.md）の §9 を確かめる
import test from 'node:test';
import assert from 'node:assert/strict';
import { LongTone, line } from '../practice.js';
import { instrument, freqOf, noteName, toConcert, stability } from '../engine.js';
import { follow, join, sing } from './synth.mjs';

const T = instrument('tsax'), A = 442, RATE = 48000;
const rest = s => new Float32Array(Math.round(RATE * s)), near = (a, b, d, m) => assert.ok(Math.abs(a - b) <= d, `${m ?? ''} ${a} と ${b}`);
/* 記譜音 w を c セントずらして sec 秒吹く。始まりの 0.15 秒は、40 セント低い所からずり上がる */
const blow = (w, c, sec = 2.1) => sing({ sec, f: t => freqOf(toConcert(w, T), A, c - 40 * Math.max(0, 1 - t / .15)), amp: t => .1 * Math.min(1, t / .03, (sec - t) / .03) });
const long = x => { const t = new LongTone(T, A); return { t, out: follow(x, T).map(r => t.push(r)).filter(Boolean) }; }, ends = o => o.filter(r => !r.rec);
test('ロングトーンが自動で始まって終わり、まっすぐな音は安定度が高い', () => {
  const { out } = long(join(rest(.5), blow(67, 7, 5), rest(1))), [r] = ends(out);
  assert.equal(ends(out).length, 1); assert.equal(noteName(r.end.m), 'G4'); near(r.end.dur, 4.9, .15); near(r.end.mean, 7, .5); assert.ok(r.end.sp < .5 && r.end.sv < .3, `${r.end.sp} ${r.end.sv}`); near(r.end.drift, 0, .5);
  assert.ok(stability(r.end.sp, r.end.sv) >= 95);
});

test('揺れと流れを正しく測る', () => {
  // 高さを ±10 セント（標準偏差 7.1）、大きさを ±2dB（1.41）、ゆっくり揺らす
  const hz = c => freqOf(53, A) * 2 ** (c / 1200), slow = t => Math.sin(2 * Math.PI * 1 * t);
  let r = ends(long(join(sing({ sec: 6, f: t => hz(10 * slow(t)), amp: t => .1 * 10 ** (2 * slow(t) / 20) }), rest(1))).out)[0].end;
  near(r.sp, 7.07, .4, '音程の揺れ'); near(r.sv, 1.41, .15, '音量の揺れ'); near(r.mean, 0, 1);
  r = ends(long(join(sing({ sec: 8, f: t => hz(-t) }), rest(1))).out)[0].end; near(r.drift, -7.5, .6, '流れ');
});

test('短すぎる音は残さない。別の音に移ると、そこで終えて次を始める', () => {
  assert.deepEqual(ends(long(join(blow(67, 0, 1.5), rest(1))).out), [{ short: true }]);
  const L = ends(long(join(blow(67, 0, 3), blow(69, 5, 3), rest(1))).out).map(r => r.end); assert.deepEqual(L.map(e => noteName(e.m)), ['G4', 'A4']); near(L[0].dur, 3, .15); near(L[1].mean, 5, .5); assert.ok(L[0].sp < 1);
  const gap = ends(long(join(blow(67, 0, 2), rest(.2), blow(67, 0, 2), rest(1))).out); assert.equal(gap.length, 1, '0.2 秒の途切れでは終わらない');
});

test('60 秒で終え、そのまま続く音では始め直さない', () => {
  const t = new LongTone(T, A), f = freqOf(53, A), out = []; for (let i = 0; i < 4000; i++) { const r = t.push({ state: 'on', f, raw: f, c: 1, loud: true, lv: -20, at: i * .02 }); if (r && !r.rec) out.push(r); }
  assert.equal(out.length, 1); near(out[0].end.dur, 60, .05); assert.equal(t.rec, null);
  const { tr } = out[0].end; assert.equal(tr.c.length, 1200); assert.ok(JSON.stringify(tr).length < 9000);
});

test('計算を飛ばした回があっても長さが縮まない。残した線を元に戻せる', () => {
  const t = new LongTone(T, A), f = freqOf(53, A, 12); let r; for (let i = 0; i < 400; i++) if (i % 50 < 40 || i > 300) r = t.push({ state: i > 300 ? 'quiet' : 'on', f, raw: i > 300 ? 0 : f, c: 1, loud: i <= 300, lv: -20, at: i * .02 }) || r;
  near(r.end.dur, 6, .3); const l = line(r.end.tr); near(l.c[4], 12, .1); near(l.l[4], -20, .1); assert.ok(l.c.some(v => v !== v)); assert.equal(l.c.length, r.end.tr.c.length);
});
