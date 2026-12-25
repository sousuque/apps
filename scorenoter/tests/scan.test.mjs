// ScanScore で読み取った楽譜の受け取りと、直して戻ってきたときの反映（src/36-scan.js）。楽譜は ScanScore の計算の部分で作る
import test from 'node:test';
import assert from 'node:assert/strict';
import { load, show, assertFull } from './load.mjs';
import { load as loadScan, randDoc, mutate } from '../../scanscore/tests/rand.mjs';

const E = loadScan('solveAll,resolve,toMusicXML,toSong,performance_,TQ');
const M = load(['10-glyphs.js', '20-model.js', '30-perform.js', '35-song.js', '36-scan.js', '40-layout.js', '60-musicxml.js'], 'perform,attrs,evTicks,PPQ,buildIndex,checkScore,clone,layoutScore,scanToScore,scanMark,mergeScan,scoreToSong,setLyric,setTimeSig,insertMeasures,deleteMeasures,removePart,addPart,addSpan,midiOf');
const J = x => JSON.parse(JSON.stringify(x)), take = d => M.scanToScore(E.toMusicXML(d), E.toSong(d, { repeat: false }).parts);
const linked = d => { const { S } = take(d); S.link = { key: 'k', app: 'scanscore', doc: 'd', scan: 1, base: J(M.scanMark(S)) }; return M.checkScore(J(S)); };
/** 1 段・4 小節の楽譜。文字は "高さ/音価"（高さは下の線を 0 とした半間ごと） */
let id = 0;
const doc = (bars, o = {}) => { const d = { v: 1, title: '曲', composer: '', tempo: 90, rows: 1, parts: [{ name: '笛', rows: [0], prog: 73 }], slurs: [], sys: [{ pg: 0, x0: 0, x1: 4000, s: 10, rows: [{ f: { xs: [0, 4000], ys: [100, 100], ss: [10, 10], s: 10, x0: 0, x1: 4000 }, clef: 'G', key: 0 }] }], ms: bars.map((t, b) => ({ sys: 0, x0: b * 400, x1: b * 400 + 400, bl: '', br: '', ts: b ? null : { n: 4, d: 4 }, key: null, clefs: [], tup: [], ev: t.split(' ').map((q, i, L) => { const [p, v] = q.split('/'); return { id: 'n' + (++id), row: 0, x: b * 400 + 30 + i * 340 / L.length, k: p === 'r' ? 'r' : 'n', d: +v, dots: 0, h: p === 'r' ? [] : [{ p: +p, a: null, t: 0 }], sd: 0, bm: 0, g: 0, ar: null, fix: 1 }; }) })), ...o }; E.solveAll(d); return d; };
const BARS = ['5/4 6/4 7/4 8/4', '9/2 7/2', '6/4 5/4 4/4 6/4', '5/1'], TXT = 'c5/4 d5/4 e5/4 f5/4 | g5/2 e5/2 | d5/4 c5/4 b4/4 d5/4 | c5/1';
const at = (S, bar, i, vi = 0) => S.measures[bar].st[S.parts[0].id][0].v[vi][i], again = d => { E.solveAll(d, new Set(d.ms.map((_, i) => i))); return take(d).S; };

test('読み取った楽譜が、同じ音・同じ小節の数で届く', () => {
  for (let s = 1; s <= 60; s++) {
    const d = randDoc(E, s), { S } = take(d); assertFull(M, S); assert.equal(S.measures.length, d.ms.length, '小節 ' + s); assert.equal(S.parts.map(p => p.src).join(), d.parts.map(p => 'r' + p.rows.join('-')).join());
    const on = L => [...new Set(L)].sort().join(' '), a = on(E.performance_(d, true).notes.map(n => Math.round(n.on / E.TQ * 48) + ':' + n.midi)), b = on(M.perform(S).notes.map(n => Math.round(n.t / M.PPQ * 48) + ':' + n.m)); if (![].concat(...d.ms.map(m => m.why)).length) assert.equal(b, a, '音 ' + s);
  }
});
test('拍の合わない小節があっても開けて、組める。後ろの小節の頭はずれない', () => {
  for (let s = 1; s <= 60; s++) {
    const d = randDoc(E, s, .2), { S } = take(d); assertFull(M, S); M.checkScore(J(S)); M.layoutScore(S, {}); M.perform(S);
    M.attrs(S).forEach((a, i) => { const len = d.ms[i].len / E.TQ, cap = a.cap / M.PPQ; if (i && i < d.ms.length - 1) assert.ok(cap >= len - 1e-6 && cap - len < 1 / 16, `${s} の ${i + 1} 小節 ${cap} ${len}`); });
  }
});
test('同じ楽譜が戻ってきたら、何も変わらない', () => {
  for (let s = 1; s <= 20; s++) { const d = randDoc(E, s, s % 2 ? 0 : .2), S = linked(d), a = JSON.stringify([S.measures, S.spans, S.parts, S.title]), r = M.mergeScan(S, take(d).S); assert.equal(JSON.stringify([S.measures, S.spans, S.parts, S.title]), a, '楽譜 ' + s); assert.deepEqual(J([r.ch, r.add, r.del, r.over, r.miss, r.lost, r.set, r.kept]), [0, 0, 0, 0, 0, 0, [], []]); }
});
test('変わった小節だけを替え、ここで足した歌詞・強弱・スラー・パートは残す', () => {
  const d = doc(BARS), S = linked(d); assert.equal(show(M, S), TXT); M.setLyric(at(S, 0, 0), 0, { t: 'あ' }); M.setLyric(at(S, 2, 1), 0, { t: 'う' }); at(S, 2, 0).dy = 'p'; M.addSpan(S, 'slur', [at(S, 2, 0).id, at(S, 2, 3).id]); M.addPart(S, 'violin');
  const keep = JSON.stringify([S.measures[0], S.measures[1], S.measures[3]]), e = J(d); e.ms[2].ev[3].h[0].p = 8; const r = M.mergeScan(S, again(e)); assertFull(M, S);
  assert.equal(show(M, S), 'c5/4 d5/4 e5/4 f5/4 | g5/2 e5/2 | d5/4 c5/4 b4/4 f5/4 | c5/1'); assert.equal(JSON.stringify([S.measures[0], S.measures[1], S.measures[3]]), keep); assert.equal([r.ch, r.over].join(), '1,0'); assert.equal(at(S, 2, 0).dy, 'p'); assert.equal(at(S, 2, 1).ly[0].t, 'う'); assert.equal(S.spans.length, 1); assert.equal(S.parts.length, 2);
});
test('ここで直した小節は、ScanScore で変えていなければ残る。両方で変えたら ScanScore に合わせて数を返す', () => {
  const d = doc(BARS), S = linked(d); at(S, 0, 0).n[0].p = 33; at(S, 2, 0).n[0].p = 33; const e = J(d); e.ms[2].ev[3].h[0].p = 8; const r = M.mergeScan(S, again(e));
  assert.equal(show(M, S), 'a4/4 d5/4 e5/4 f5/4 | g5/2 e5/2 | d5/4 c5/4 b4/4 f5/4 | c5/1'); assert.equal([r.ch, r.over].join(), '1,1');
  /* 続けて戻しても、前に届いたものと比べる */ const f = J(e); f.ms[3].ev[0].h[0].p = 7; const q = M.mergeScan(S, again(f)); assert.equal(show(M, S), 'a4/4 d5/4 e5/4 f5/4 | g5/2 e5/2 | d5/4 c5/4 b4/4 f5/4 | e5/1'); assert.equal([q.ch, q.over].join(), '1,0');
});
test('小節が増えても減っても、ほかの小節の歌詞は動かない。ここで消した小節は戻さない', () => {
  const d = doc(BARS), S = linked(d); [0, 1, 2, 3].forEach(b => M.setLyric(at(S, b, 0), 0, { t: '小' + b })); const e = J(d), bar = (t, b) => { const [m] = doc([t]).ms; m.ts = null; return m; }; e.ms.splice(1, 0, bar('3/1')); const r = M.mergeScan(S, again(e)); assertFull(M, S);
  assert.equal(show(M, S), 'c5/4 d5/4 e5/4 f5/4 | a4/1 | g5/2 e5/2 | d5/4 c5/4 b4/4 d5/4 | c5/1'); assert.equal([r.add, r.del, r.ch].join(), '1,0,0'); assert.equal([0, 2, 3, 4].map(b => at(S, b, 0).ly[0].t).join(), '小0,小1,小2,小3'); assert.equal(S.measures.map(m => m.src).join(), '0,1,2,3,4');
  e.ms.splice(3, 1); const r2 = M.mergeScan(S, again(e)); assert.equal([r2.add, r2.del, r2.ch].join(), '0,1,0'); assert.equal([0, 2, 3].map(b => at(S, b, 0).ly[0].t).join(), '小0,小1,小3');
  /* 足した所と消した所が離れていて、小節の数が同じとき */ const l = doc(Array.from({ length: 12 }, (_, i) => `${i % 9}/2 ${(i * 5) % 7}/2`)), U = linked(l), g = J(l); U.measures.forEach((_, b) => M.setLyric(at(U, b, 0), 0, { t: '' + b })); g.ms.splice(2, 0, bar('3/1')); g.ms.splice(10, 1); const r3 = M.mergeScan(U, again(g)); assert.equal([r3.add, r3.del, r3.ch].join(), '1,1,0'); assert.equal(U.measures.map((_, b) => at(U, b, 0).ly?.[0].t ?? '-').join(), '0,1,-,2,3,4,5,6,7,8,10,11');
  const T = linked(d); M.deleteMeasures(T, 1, 1); const f = J(d); f.ms[1].ev[0].h[0].p = 3; const q = M.mergeScan(T, again(f)); assert.equal(T.measures.length, 3); assert.equal([q.miss, q.ch, q.add].join(), '1,0,0');
});
test('拍子・調号・反復・題名・テンポ・楽器：ここで変えたものは残す', () => {
  const d = doc(BARS), e = J(d); e.ms[0].ts = { n: 2, d: 2 }; e.ms[1].bl = 'S'; e.ms[3].br = 'E'; e.sys[0].rows[0].key = 1; e.title = '新しい題'; e.tempo = 120; e.parts[0].name = '弦'; e.parts[0].prog = 40;
  const S = linked(d), r = M.mergeScan(S, again(J(e))); assert.equal(S.measures[0].ts.d, 2); assert.equal(S.measures[1].rs, true); assert.equal(S.measures[3].re, 2); assert.equal(S.measures[0].key, 1); assert.equal(S.title, '新しい題'); assert.equal(S.measures[0].tempo.bpm, 120); assert.equal(S.parts[0].name + S.parts[0].inst, '弦violin'); assert.equal(r.kept.length, 0);
  const T = linked(d); T.title = '自分の題'; T.measures[0].tempo.bpm = 72; T.measures[0].key = -2; const q = M.mergeScan(T, again(J(e))); assert.equal(T.title, '自分の題'); assert.equal(T.measures[0].tempo.bpm, 72); assert.equal(T.measures[0].key, -2); assert.equal(q.kept.join(), '曲名,テンポ,調号');
});
test('拍子を直して小節の長さが変わる。ここで拍子を変えた小節には触らない', () => {
  const d = doc(['5/4 6/4 7/4', '9/4 7/2', '6/4 5/4 4/4'], {}), e = J(d); e.ms[0].ts = { n: 3, d: 4 }; const S = linked(d), r = M.mergeScan(S, again(e)); assert.ok(r); assertFull(M, S); assert.equal(M.attrs(S).map(a => a.cap / M.PPQ).join(), '3,3,3'); assert.equal(show(M, S), 'c5/4 d5/4 e5/4 | g5/4 e5/2 | d5/4 c5/4 b4/4');
  const T = linked(doc(BARS)); M.setTimeSig(T, 2, { n: 2, d: 4 }); const a = show(M, T), f = doc(BARS); f.ms[2].ev[3].h[0].p = 8; const q = M.mergeScan(T, again(f)); assert.ok(q); assertFull(M, T); assert.equal(show(M, T), a); assert.equal(q.miss, 1);
});
test('スラーを足しても外しても反映する。パートの分け方が変わったら、何も変えない', () => {
  const d = doc(BARS), S = linked(d), e = J(d); e.slurs = [[e.ms[0].ev[0].id, e.ms[1].ev[0].id]]; M.mergeScan(S, again(e)); assert.equal(S.spans.map(s => s.type).join(), 'slur'); M.mergeScan(S, again(J(d))); assert.equal(S.spans.length, 0);
  const P = randDoc(E, 1), two = [...Array(30).keys()].map(i => randDoc(E, i + 1)).find(d => d.parts.length === 1 && d.rows === 2), T = linked(two), a = JSON.stringify(T), g = J(two); g.parts = [{ name: '上', rows: [0], prog: 0 }, { name: '下', rows: [1], prog: 0 }]; assert.ok(P); assert.equal(M.mergeScan(T, take(g).S), null); assert.equal(JSON.stringify(T), a);
});
test('でたらめに直して戻しても、壊れず、送り直した楽譜と同じになる', () => {
  const line = X => X.spans.map(s => { const ix = M.buildIndex(X), a = ix.map.get(s.a), b = ix.map.get(s.b); return [s.type, a.k, a.abs, b.k, b.abs].map(v => typeof v === 'number' ? Math.round(v) : v).join(':'); }).filter((v, i, L) => L.indexOf(v) === i).sort().join(' ');
  for (let s = 1; s <= 70; s++) {
    const d = randDoc(E, s, s % 3 ? 0 : .15), S = linked(d); let e = d;
    for (let k = 0; k < 2; k++) { e = mutate(E, e, s * 10 + k); const N = take(e).S, r = M.mergeScan(S, N); assert.ok(r, '反映 ' + s); assertFull(M, S); M.checkScore(J(S)); const a = J(M.scanMark(S)), b = J(M.scanMark(N)); assert.deepEqual(a.bars, b.bars, `楽譜 ${s} の ${k + 1} 回目`); assert.equal(line(S), line(N), `線 ${s} の ${k + 1} 回目`); assert.equal([r.over, r.miss, r.kept.length].join(), '0,0,0'); }
  }
});
test('ここでも直した楽譜に、でたらめに直して戻しても壊れない', () => {
  for (let s = 1; s <= 50; s++) {
    const d = randDoc(E, s, .1), S = linked(d), R = n => (s * 7919 + n * 104729) % 1000003, L = [...M.buildIndex(S).map.values()].filter(o => o.e.n);
    for (let k = 0; k < 4; k++) { const o = L[R(k) % L.length]; if (k % 2) o.e.n.forEach(n => { n.p++; }); else M.setLyric(o.e, 0, { t: 'ら' }); } if (s % 4 === 0) M.insertMeasures(S, 1, 1); if (s % 5 === 0) M.deleteMeasures(S, 2, 2); if (s % 7 === 0) M.setTimeSig(S, 1, { n: 5, d: 8 });
    const T = J(S), r = M.mergeScan(T, take(mutate(E, d, s)).S); assertFull(M, T); M.checkScore(J(T)); M.layoutScore(T, {}); M.perform(T); if (!r) assert.equal(JSON.stringify(T), JSON.stringify(J(S)));
  }
});
