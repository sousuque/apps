// 演奏をそのまま譜面にする（37-take.js）
import test from 'node:test';
import assert from 'node:assert/strict';
import { load, show, assertFull } from './load.mjs';
const M = load(['20-model.js', '30-perform.js', '37-take.js'], 'newScore,writeNotes,attrs,evTicks,buildIndex,perform,putTake,quantTake,takeOpts,takeBacking,beatSplit,PPQ,WHOLE,midiOf,noteMidi,clone,checkScore,addSpan,total');
const Q = M.PPQ, mk = (o = {}) => M.newScore({ insts: ['flute'], bars: 4, bpm: 120, ...o });
let seed = 5; const R = () => (seed = (seed * 48271) % 2147483647) / 2147483647 - .5;
/** "72:0:1 …"（高さ:拍:長さ）を、jit（拍の割合）だけ揺らして弾いた音にする */
const played = (txt, jit = 0, gate = .92) => txt.trim().split(/\s+/).map(x => { const [m, t, d] = x.split(':').map(Number); return { m, s: Math.max(0, (t + R() * 2 * jit)) * Q, e: (t + d * gate + R() * 2 * jit) * Q, v: 90 }; });
const take = (S, ns, o = {}, loc = {}) => { const r = M.putTake(S, { pi: 0, si: 0, vi: 0, mi: 0, ...loc }, ns, o); assertFull(M, S); M.checkScore(M.clone(S)); return r; };

test('きれいに弾いた音は、そのままの音価になる。小節をまたぐ音はタイ', () => {
  const S = mk(); const r = take(S, played('72:0:1 74:1:.5 76:1.5:.5 77:2:2 79:4:1 81:5:4 72:9:3')); assert.equal(show(M, S), 'c5/4 d5/8 e5/8 f5/2 | g5/4 a5/4~ a5/2~ | a5/4 c5/4~ c5/2 | R'); assert.equal(r.bars, 3);
});
test('揺れて弾いても同じ譜面になる（1 拍の 6% まで）', () => {
  for (let k = 0; k < 30; k++) { const S = mk(); take(S, played('72:0:1 74:1:.5 76:1.5:.5 77:2:1.5 79:3.5:.5 84:4:.25 83:4.25:.25 81:4.5:.25 79:4.75:.25 77:5:1 76:6:2', .06)); assert.equal(show(M, S).split(' | ').slice(0, 2).join(' | '), 'c5/4 d5/8 e5/8 f5/4. g5/8 | c6/16 b5/16 a5/16 g5/16 f5/4 e5/2', k + ' 回目'); }
});
test('和音：少しずれて押しても 1 つにまとまり、離すのがずれても増えない', () => {
  const S = mk(); take(S, [...played('60:0:2', .02), ...played('64:0:2', .02), ...played('67:0:2', .02), ...played('60:2:1 65:2:1 69:2:1', .03), ...played('59:3:1 62:3:1 67:3:1', .03)]); assert.equal(show(M, S).split(' | ')[0], 'c4+e4+g4/2 c4+f4+a4/4 b3+d4+g4/4');
});
test('伸ばした音の上で動く音は、タイで両方が残る', () => { const S = mk(); take(S, played('60:0:4 72:0:1 74:1:1 76:2:2', 0, 1)); assert.equal(show(M, S).split(' | ')[0], 'c4+c5/4~ c4+d5/4~ c4+e5/2'); });
test('3 連符と 16 分の 6 連符。切ると、まっすぐにそろえる', () => {
  const t = [0, 1, 2].map(i => `${72 + i}:${i / 3}:${1 / 3}`).join(' ') + ' 76:1:1 77:2:.6666 79:2.6666:.3333 81:3:1', S = mk(); take(S, played(t, .02)); assert.equal(show(M, S).split(' | ')[0], 'c5/8T c#5/8T d5/8T e5/4 f5/4T g5/8T a5/4');
  const U = mk(); take(U, played([0, 1, 2, 3, 4, 5].map(i => `${72 + i}:${i / 6}:${1 / 6}`).join(' ') + ' 84:1:1', .01)); assert.equal(show(M, U).split(' | ')[0].split(' ').filter(x => x.endsWith('T')).length, 6); const V = mk(); take(V, played(t), { tri: false }); assert.ok(!show(M, V).includes('T'));
});
test('細かさと、長さのそろえ方', () => {
  const t = '72:0:.4 74:1:.4 76:2:.4 77:3:.9', S = mk(); take(S, played(t, 0, 1), { len: 'play', grid: 8 }); assert.equal(show(M, S).split(' | ')[0], 'c5/8 r/8 d5/8 r/8 e5/8 r/8 f5/4'); const U = mk(); take(U, played(t, 0, 1), { len: 'full', grid: 8 }); assert.equal(show(M, U).split(' | ')[0], 'c5/4 d5/4 e5/4 f5/4'); const V = mk(); take(V, played('72:0.1:.9 74:1.2:.8 76:2:1'), { grid: 4 }); assert.equal(show(M, V).split(' | ')[0], 'c5/4 d5/4 e5/4 r/4');
  const F = mk(); take(F, played([...Array(32)].map((_, i) => `${60 + i % 12}:${i / 8}:.125`).join(' '), .005), { grid: 32 }); assert.equal(show(M, F).split(' | ')[0].split(' ').filter(x => x.includes('/32')).length, 32);
});
test('大譜表は手の高さで分ける。小節が足りなければ足す。ほかの声部と前の小節は変えない', () => {
  const S = mk({ insts: ['piano'], bars: 2 }); M.writeNotes(S, 0, 0, 0, 0, 'g5/1 | g5/1'); M.writeNotes(S, 0, 0, 1, 0, 'c4/1 | c4/1'); const r = take(S, played('72:4:4 48:4:4 74:8:4 50:8:2'), {}, { mi: 1 }); assert.equal(show(M, S), 'g5/1 | c5/1 | d5/1'); assert.equal(show(M, S, 0, 1), 'R | c3/1 | d3/2 r/2'); assert.equal(show(M, S, 0, 0, 1), 'c4/1 | c4/1 | '); assert.equal(r.end, 2);
  const T = mk({ insts: ['piano'] }); take(T, played('72:0:4 48:0:4', 0, 1), { split: false }, { si: 1 }); assert.equal(show(M, T, 0, 1).split(' | ')[0], 'c3+c5/1'); assert.equal(show(M, T, 0, 0).split(' | ')[0], 'R');
});
test('6/8 と 3/4、ドラム、声部 3', () => {
  const S = mk({ ts: { n: 6, d: 8 } }); take(S, played('72:0:.5 74:.5:.5 76:1:.5 77:1.5:1.5 79:3:3')); assert.equal(show(M, S), 'c5/8 d5/8 e5/8 f5/4. | g5/2. | R | R'); const T = mk({ ts: { n: 3, d: 4 } }); take(T, played('72:0:1 74:1:2 76:3:3')); assert.equal(show(M, T), 'c5/4 d5/2 | e5/2. | R | R');
  const D = mk({ insts: ['drums'] }); take(D, played('36:0:.3 42:0:.2 42:.5:.2 38:1:.2 42:1:.2 42:1.5:.2 200:2:1')); assert.equal(M.perform(D).notes.length, 6); const V = mk(); M.writeNotes(V, 0, 0, 0, 0, 'c5/1'); take(V, played('64:0:2 65:2:2'), {}, { vi: 2 }); assert.equal(show(M, V, 0, 0, 2).split(' | ')[0], 'e4/2 f4/2'); assert.equal(show(M, V).split(' | ')[0], 'c5/1');
});
test('何も弾いていなければ何もしない。伴奏は反復を外し、録音先の声部を抜く', () => {
  const S = mk(); const a = JSON.stringify(S.measures); assert.equal(M.putTake(S, { pi: 0, si: 0, vi: 0, mi: 0 }, [], {}), null); assert.equal(JSON.stringify(S.measures), a);
  const T = mk({ insts: ['flute', 'cello'] }); M.writeNotes(T, 0, 0, 0, 0, 'c5/1 | c5/1 | c5/1'); M.writeNotes(T, 1, 0, 0, 0, 'c3/1 | c3/1 | c3/1'); T.measures[1].re = 2; const b = M.takeBacking(T, { pi: 0, staves: [0], vi: 0, from: 1 }), P = M.perform(b); assert.equal(P.bars.length, 204); assert.equal(P.notes.filter(n => n.pi === 0).length, 1); assert.equal(P.notes.filter(n => n.pi === 1).length, 3); assert.equal(T.measures[1].re, 2); assert.equal(M.perform(M.takeBacking(T, { pi: 0, staves: [0], vi: 0, from: 0, back: false })).notes.length, 0);
});
test('でたらめに弾いても壊れず、弾いた高さがすべて残る', () => {
  for (let k = 0; k < 80; k++) { const S = mk({ insts: [['piano'], ['flute']][k % 2], ts: [{ n: 4, d: 4 }, { n: 3, d: 4 }, { n: 6, d: 8 }, { n: 7, d: 8 }][k % 4] }), ns = Array.from({ length: 1 + Math.floor((R() + .5) * 40) }, () => { const s = (R() + .5) * 14 * Q; return { m: 40 + Math.floor((R() + .5) * 45), s, e: s + 100 + (R() + .5) * 3 * Q, v: 80 }; }); const r = take(S, ns, { grid: [4, 8, 16, 32][k % 4], tri: k % 3 > 0, len: ['play', 'close', 'full'][k % 3] }); assert.ok(r.ids.length); const got = new Set(M.perform(S).notes.map(n => n.m)); for (const n of ns) assert.ok(got.has(n.m), `${k}: ${n.m} がない`); }
});
