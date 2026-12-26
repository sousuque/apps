// 基準音とメトロノームのテスト。仕様書（SPEC.md）の §7 を確かめる
import test from 'node:test';
import assert from 'node:assert/strict';
import { METERS, Metro, Click, Tone, meter, splits } from '../sound.js';
import { instrument, freqOf, cents, noteName } from '../engine.js';
import { random, synth, follow } from './synth.mjs';

const RATE = 48000;
/* sec 秒ぶん動かし、鳴った時刻（個数）と種類を返す。at は { 秒: 設定 } */
function beats(sec, cfg, at = {}, rate = RATE) {
  const m = new Metro(rate), out = []; m.set(cfg);
  for (let n = 0; n < sec * rate; n += 128) { for (const s in at) if (n <= s * rate && s * rate < n + 128) m.set(at[s]); for (const e of m.run(128)) out.push({ ...e, n: n + e.i }); }
  return out;
}

test('拍の間隔が正しく、長く続けてもずれない', () => {
  for (const rate of [44100, 48000]) for (const bpm of [30, 60, 97, 133, 250]) for (const sub of [1, 3, 4]) {
    const L = beats(120, { bpm, beats: 4, sub }, {}, rate), step = rate * 60 / bpm / sub;
    L.forEach((e, i) => assert.ok(Math.abs(e.n - L[0].n - i * step) <= 1.01, `${bpm} の ${i} 番目が ${e.n - L[0].n - i * step} 個ずれた`));
    assert.ok(Math.abs(L.length - (120 * rate - rate * .06) / step) <= 1, `${bpm} で ${L.length} 回`);
  }
});

test('拍子ごとに、強拍・拍・分割の並びが正しい', () => {
  const S = { strong: '強', beat: '拍', sub: '・' }, line = (id, sub, n) => beats(20, { bpm: 120, beats: meter(id).beats, sub }).slice(0, n).map(e => S[e.kind]).join('');
  assert.equal(line('4/4', 1, 9), '強拍拍拍強拍拍拍強'); assert.equal(line('3/4', 2, 8), '強・拍・拍・強・'); assert.equal(line('6/8', 3, 7), '強・・拍・・強'); assert.equal(line('free', 1, 4), '拍拍拍拍');
  assert.deepEqual(beats(5, { bpm: 60, beats: 0, sub: 1 }).map(e => e.beat), [0, 1, 0, 1, 0]);
  assert.deepEqual(METERS.map(m => m.name), ['強拍なし', '2/4', '3/4', '4/4', '5/4', '6/8', '9/8', '12/8']);
  assert.deepEqual(splits(meter('4/4')).map(s => s[0]), [1, 2, 3, 4]); assert.deepEqual(splits(meter('9/8')).map(s => s[0]), [1, 3, 6]);
  assert.equal(meter('ない拍子').id, '4/4');
});

test('速さや拍子を変えても止まらず、次の拍から変わる', () => {
  const a = { bpm: 60, beats: 4, sub: 2 };
  let L = beats(6, a, { 1.3: { ...a, bpm: 120 } }), gap = L.slice(1).map((e, i) => Math.round((e.n - L[i].n) / RATE * 1000));
  assert.deepEqual(gap.slice(0, 7), [500, 500, 500, 500, 250, 250, 250]); // 1.3 秒は 2 拍めの途中。3 拍めから速くなる
  assert.deepEqual(L.filter(e => e.kind !== 'sub').slice(0, 6).map(e => e.beat), [0, 1, 2, 3, 0, 1]);
  L = beats(6, { bpm: 60, beats: 4, sub: 1 }, { 1.5: { bpm: 60, beats: 3, sub: 1 } });
  assert.deepEqual(L.map(e => e.kind), ['strong', 'beat', 'strong', 'beat', 'beat', 'strong']);
  assert.equal(beats(3, { bpm: 60, beats: 4, sub: 1 }, { 1.5: null }).length, 2, '止める');
});

const ring = (f, sec, gain = 1, rate = RATE) => { const t = new Tone(rate); t.set({ f, gain }); return Float32Array.from({ length: Math.round(sec * rate) }, () => t.next()); };
test('基準音の高さが、基準の高さに合っている', () => {
  for (const id of ['tuba', 'tsax', 'flute']) for (const a4 of [430, 442]) { const i = instrument(id); for (let m = i.lo; m <= i.hi; m += 5) { const f = freqOf(m, a4), r = follow(ring(f, .5), i).at(-1); assert.ok(r.state === 'on' && Math.abs(cents(r.f, f)) < .5, `${id} ${noteName(m)}`); } }
});

test('基準音は、始まり・終わり・高さの変わり目で雑音が出ず、音が割れない', () => {
  for (const f of [58.5, 234, 1400]) {
    const t = new Tone(RATE), x = []; t.set({ f, gain: 1 });
    for (let i = 0; i < 9600; i++) { if (i === 4000) t.set({ f: f * 1.5, gain: 1 }); if (i === 6000) t.set({ f: f * 1.5, gain: .3 }); if (i === 7500) t.set(null); x.push(t.next()); }
    const step = Math.max(...x.slice(1).map((v, i) => Math.abs(v - x[i]))), top = Math.max(...x.map(Math.abs));
    assert.ok(top + .45 <= 1, `大きさ ${top}`); // 拍の音と重なっても 1 を超えない
    assert.ok(step < 2 * Math.PI * f * 1.5 / RATE * 2.6, `${f}Hz で ${step} 飛んだ`);
    assert.ok(Math.abs(x[0]) < .001 && x.slice(8500).every(v => v === 0), '0 から始まり、0 で終わる');
  }
});

test('スピーカーから出た拍の音を、楽器の音と取り違えない', () => {
  const rnd = random(2), clicks = (sec, bpm, sub, vol) => { const m = new Metro(RATE), c = new Click(RATE), x = new Float32Array(sec * RATE); m.set({ bpm, beats: 4, sub }); for (let n = 0; n < x.length; n += 128) { const L = m.run(128); for (let i = 0; i < 128 && n + i < x.length; i++) { for (const e of L) if (e.i === i) c.hit(e.kind); x[n + i] = c.next() * vol; } } return x; };
  for (const id of ['tsax', 'tuba', 'clarinet', 'flute']) {
    const ins = instrument(id);
    for (const [bpm, sub] of [[60, 1], [120, 4], [250, 6]]) assert.ok(follow(clicks(3, bpm, sub, .4), ins).every(r => r.state !== 'on'), `${id}: ${bpm} の ${sub} 分割だけで音名が出た`);
    const m = Math.round((ins.lo + ins.hi) / 2), f = freqOf(m, 442), a = synth(rnd, { f, rate: RATE, n: 3 * RATE, snr: 35, amp: .1 }), b = clicks(3, 120, 1, .1);
    const L = follow(a.map((v, i) => v + b[i]), ins).slice(12), on = L.filter(r => r.state === 'on');
    assert.ok(on.length > L.length * .9, `${id}: 拍が鳴ると値が消える ${on.length}/${L.length}`);
    assert.ok(on.every(r => Math.abs(cents(r.f, f)) < 5), `${id}: 拍が鳴ると値がずれる`);
  }
});
