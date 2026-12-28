import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../js/model.js';
import { readTextGrid } from './textgrid.mjs';
const eq = assert.deepEqual, ok = assert.ok;
const rec = (tiers, dur = 2) => ({ id: 'a', name: '録音', at: 1, dur, fs: 48000, note: '', tiers });

test('境目：入れる・消す・動かせる範囲・そろった境目', () => {
  let t = { b: [], l: ['あい'] }; t = M.addEdge(t, 1, 2); eq(t, { b: [1], l: ['あい', ''] }); t = M.addEdge(t, .5, 2); eq(t.b, [.5, 1]); eq(M.addEdge(t, .502, 2), t, '近すぎる所には入れない'); eq(M.addEdge(t, 0, 2), t); eq(M.addEdge(t, 2, 2), t);
  t = M.setLabel(M.setLabel(t, 1, 'う'), 2, 'え'); eq(M.dropEdge(t, 1), { b: [.5], l: ['あい', 'うえ'] }); eq(M.room(t, 0, 2), [.005, .995]); eq(M.moveEdge(t, 0, .7).b, [.7, 1]); eq([0, .5, .99, 1, 2].map(x => M.at(t, x)), [0, 1, 1, 2, 2]);
  eq(M.same([{ b: [.5, 1], l: [] }, { b: [1], l: [] }, { b: [.9], l: [] }], 1), [[0, 1], [1, 0]]);
});
test('TextGrid を、Praat の決まりどおりに読み戻せる', () => {
  const r = rec([{ b: [], l: ['彼は "はい" と言った\n次の行'] }, { b: [.3, 1 / 3 + 1], l: ['', 'kaɾe', ''] }, { b: [.1, .25, 1.9], l: ['t͡ʃʰ', 'ɛ̃́', '˥˩', '\\'] }], 2.0000208), s = M.textgrid(r), g = readTextGrid(s);
  eq([g.xmin, g.xmax], [0, 2.000021]); eq(g.tiers.map(t => [t.cls, t.name, t.intervals.length]), [['IntervalTier', '文', 1], ['IntervalTier', '語', 3], ['IntervalTier', '音', 4]]);
  eq(g.tiers[0].intervals[0].text, '彼は "はい" と言った 次の行'); eq(g.tiers[2].intervals.map(i => i.text), ['t͡ʃʰ', 'ɛ̃́', '˥˩', '\\']); ok(!s.startsWith('\ufeff')); ok(!/e-\d/.test(s.replace(/text.*/g, '')), '指数の書き方が混ざらない');
  for (const t of g.tiers) { eq(t.intervals[0].xmin, 0); eq(t.intervals.at(-1).xmax, g.xmax); t.intervals.forEach((v, i) => { ok(v.xmax > v.xmin); if (i) eq(v.xmin, t.intervals[i - 1].xmax, 'すき間がない'); }); }
});
test('TXT・CSV・WAV', () => {
  const r = rec([{ b: [], l: ['あさ'] }, { b: [1], l: ['asa', ''] }, { b: [], l: [''] }]); ok(M.transcript(r).includes('［語］\r\n0.000\t1.000\tasa')); ok(M.transcript(r).includes('（なし）'));
  eq(M.csv([['a,b', '"x"', NaN, 1.5, '=1+1', '-', -3]]), '\ufeff"a,b","""x""",,1.5,\'=1+1,\'-,-3\r\n');
  const w = M.wav(M.toInt16(Float32Array.of(0, 1, -1, 2)), 44100), v = new DataView(w); eq(M.wavRate(w), 44100); eq([44, 46, 48, 50].map(p => v.getInt16(p, true)), [0, 32767, -32767, 32767]); eq(M.wavRate(new ArrayBuffer(100)), 0); eq([...M.toFloat(M.toInt16(Float32Array.of(.5, -.25)))].map(x => +x.toFixed(3)), [.5, -.25]);
});
test('作業用ファイル：元に戻り、壊れたものは受け付けない', async () => {
  const pcm = Int16Array.from({ length: 96001 }, (_, i) => i % 1000), d = { v: 1, text: 'ɕiɴbɯɴ', custom: [{ id: 'c', s: 't͡ɕ', name: '' }], recs: [rec([{ b: [1], l: ['あ', 'い'] }, { b: [], l: [''] }, { b: [], l: [''] }], 96001 / 48000)], vowels: [{ id: 'v', label: 'a', rec: 'a', name: '録音', t0: 0, t1: 1, f0: NaN, f1: 700, f2: 1200, f3: 2500 }] };
  const buf = await new Blob(M.pack(d, [pcm])).arrayBuffer(), g = M.unpack(buf); eq(g.doc, d); eq(g.pcm.get('a'), pcm);
  eq(M.unpack(buf.slice(0, buf.byteLength - 10)), null); eq(M.unpack(buf.slice(4)), null); eq(M.unpack(new ArrayBuffer(5)), null); eq(M.check({ v: 2 }), null); eq(M.check(null), null);
  const bad = M.check({ v: 1, text: 5, recs: [{ id: '../x', dur: 1, fs: 48000 }, { id: 'ok', dur: 1, fs: 48000, tiers: [{ b: [.5, .2], l: ['a', 'b', 'c'] }] }], vowels: [{ id: 'q', f1: 'x' }] }); eq([bad.text, bad.recs.length, bad.recs[0].tiers[0], bad.vowels.length], ['', 1, { b: [], l: ['abc'] }, 0], '順のおかしい境目は捨て、文字は残す');
});
