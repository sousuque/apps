import test from 'node:test';
import assert from 'node:assert/strict';
import { load, show, assertFull } from './load.mjs';

const M = load(['20-model.js', '30-perform.js'], 'newScore,writeNotes,attrs,evTicks,makeTuplet,demoScore,unroll,perform,tickToSec,secToTick,writeMidi,parseMidi,midiToScore,PPQ,buildIndex,addSpan');
const bars = (n, f) => { const S = M.newScore({ insts: ['flute'], bars: n }); for (const i in f) Object.assign(S.measures[i], f[i]); return M.unroll(S).map(i => i + 1).join(' '); };

test('反復とかっこ', () => {
  assert.equal(bars(4, { 1: { rs: true }, 2: { re: 2 } }), '1 2 3 2 3 4');
  assert.equal(bars(4, { 1: { re: 3 } }), '1 2 1 2 1 2 3 4');
  assert.equal(bars(5, { 0: { rs: true }, 2: { vo: [1], re: 2 }, 3: { vo: [2] } }), '1 2 3 1 2 4 5');
  assert.equal(bars(6, { 1: { vo: [1, 2], re: 3 }, 2: { vo: [3] }, 3: { rs: true }, 4: { re: 2 } }), '1 2 1 2 1 3 4 5 4 5 6');
});
test('ダ・カーポ、ダル・セーニョ、コーダ', () => {
  assert.equal(bars(4, { 1: { mark: 'fine' }, 3: { jump: 'dcfine' } }), '1 2 3 4 1 2');
  assert.equal(bars(4, { 1: { mark: 'segno' }, 3: { jump: 'ds' } }), '1 2 3 4 2 3 4');
  assert.equal(bars(6, { 1: { mark: 'segno' }, 2: { mark: 'tocoda' }, 4: { jump: 'dscoda' }, 5: { mark: 'coda' } }), '1 2 3 4 5 2 3 6');
  assert.equal(bars(4, { 1: { vo: [1], re: 2 }, 2: { vo: [2] }, 3: { jump: 'dc' } }), '1 2 1 3 4 1 3 4');
});
test('タイは 1 つの音になり、時間は往復できる', () => {
  const S = M.newScore({ insts: ['flute'], bars: 2, bpm: 120 }); const ids = M.writeNotes(S, 0, 0, 0, 0, 'r/2 c5/2~ | c5/4 d5/4 e5/2'); const P = M.perform(S);
  assert.equal(P.notes.length, 3); assert.ok(Math.abs(P.notes[0].dur - 3 * M.PPQ * .94) < 1); assert.equal(P.secs, 4); assert.equal(M.tickToSec(P, 2 * M.PPQ), 1); assert.equal(Math.round(M.secToTick(P, 3)), 6 * M.PPQ);
  M.buildIndex(S).map.get(ids[2]).e.ar = ['fermata']; assert.ok(M.perform(S).secs > 4);
});
test('強弱と松葉', () => {
  const S = M.newScore({ insts: ['flute'], bars: 2 }); const ids = M.writeNotes(S, 0, 0, 0, 0, 'c5/4 c5/4 c5/4 c5/4 | c5/4 c5/4 c5/4 c5/4'), E = i => M.buildIndex(S).map.get(ids[i]).e;
  E(0).dy = 'p'; E(4).dy = 'f'; M.addSpan(S, 'cresc', ids.slice(0, 4)); const v = M.perform(S).notes.map(n => n.v);
  assert.equal(v[0], .42); assert.ok(v[1] < v[2] && v[2] < v[3] && v[3] < v[4]); assert.equal(v[7], .8);
});
test('MIDI の書き出しと読み込みで音が保たれる', () => {
  const S = M.newScore({ insts: ['flute', 'clarinet', 'cello'], bars: 4, key: -2, bpm: 90, ts: { n: 3, d: 4 } });
  M.writeNotes(S, 0, 0, 0, 0, 'b5/4 c6/8 d6/8 r/4 | f5/2~ f5/8 g5/8 | a5/2. | b5/2.'); const [c] = M.writeNotes(S, 1, 0, 0, 0, 'd4/4 e4/4 f4/4 | b4/2.'); M.makeTuplet(S, c, 3); M.writeNotes(S, 2, 0, 0, 0, 'b2/2. | f2/2. | f3/4. e3/8 d3/4 | b2/2.');
  M.buildIndex(S).seq['1.0.0'][1].e.n = [{ p: 30, a: 0 }]; delete M.buildIndex(S).seq['1.0.0'][1].e.r;
  const { S: U } = M.midiToScore(M.writeMidi(S), 'x'); assertFull(M, U); assert.equal(U.parts.map(p => p.inst).join(), 'flute,clarinet,cello'); assert.equal(U.measures[0].key, -2); assert.equal(U.measures[0].ts.n, 3); assert.equal(U.measures[0].tempo.bpm, 90);
  assert.equal(show(M, U, 0), show(M, S, 0)); assert.equal(show(M, U, 2), show(M, S, 2)); assert.equal(show(M, U, 1), show(M, S, 1));
});
test('見本の MIDI は大譜表に戻る。壊れたファイルは断る', () => {
  const S = M.demoScore(), { S: U } = M.midiToScore(M.writeMidi(S), 'x'); assertFull(M, U); assert.equal(U.parts.length, 1); assert.equal(U.measures.length, 32); assert.equal(U.parts[0].staves, 2);
  const a = M.perform(S).notes.map(n => n.m).sort((x, y) => x - y), b = M.perform(U).notes.map(n => n.m).sort((x, y) => x - y); assert.ok(Math.abs(a.length - b.length) <= 4, a.length + ' ' + b.length);
  assert.throws(() => M.midiToScore(new Uint8Array([1, 2, 3]), 'x')); assert.throws(() => M.midiToScore(new Uint8Array(40), 'x'));
});
