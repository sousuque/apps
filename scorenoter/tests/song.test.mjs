import test from 'node:test';
import assert from 'node:assert/strict';
import { load, show, assertFull } from './load.mjs';

const M = load(['20-model.js', '30-perform.js', '35-song.js'], 'newScore,writeNotes,attrs,evTicks,makeTuplet,demoScore,perform,PPQ,INST,buildIndex,addSpan,addPart,checkScore,insertMeasures,deleteMeasures,setTimeSig,setAlter,setLyric,midiOf,nearSig,scoreToSong,songToScore,mergeSong,alignBars,clone');
const J = x => JSON.parse(JSON.stringify(x)), near = (a, b, e = 1) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`);
/* "60:0:1 …"（高さ:拍:長さ）から、曲の音符を作る */
const song = (parts, o = {}) => ({ v: 1, name: '曲', bpm: 120, sig: [4, 4], key: 0, len: 1920 * 4, info: {}, parts: parts.map((p, i) => { const [prog, txt, name = 'P' + i] = p; return { id: 't' + i, name, prog, vol: .8, notes: txt.trim().split(/\s+/).filter(Boolean).map(x => { const [m, t, d] = x.split(':').map(Number); return ['', t * 480, d * 480 - 10, m, 90]; }) }; }), ...o });
const linked = s => { const S = M.songToScore(s); S.link = { key: 'k', app: 'melodix', doc: 'd', docName: s.name, k: S.measures[0].key, base: s }; return M.checkScore(J(S)); };
const E = (S, bar, i, pi = 0, si = 0) => S.measures[bar].st[S.parts[pi].id][si].v[0][i];
const LINE = '72:0:1 74:1:1 76:2:1 77:3:1 79:4:2 76:6:2 74:8:1 72:9:1 71:10:1 74:11:1 72:12:4';

test('楽譜 → 曲：反復を展開し、同じ音には回ごとの印が付く', () => {
  const S = M.newScore({ title: 'x', insts: ['flute'], bars: 2, bpm: 90, key: 1 }); M.writeNotes(S, 0, 0, 0, 0, 'g4/4 a4/4 b4/2 | c5/1'); S.measures[1].re = 2; const s = M.scoreToSong(S), n = s.parts[0].notes;
  assert.equal(s.bpm, 90); assert.equal(s.key, 1); assert.equal(s.sig.join('/'), '4/4'); assert.equal(s.len, 1920 * 4); assert.equal(n.length, 8);
  assert.equal(n.map(x => x[1]).join(), '0,480,960,1920,3840,4320,4800,5760'); assert.equal(n[0][3], 67); assert.equal(new Set(n.map(x => x[0])).size, 8); assert.equal(n[0][0].split('.')[0], n[4][0].split('.')[0]); assert.equal(s.info.tempo, ''); assert.equal(s.info.sig, false);
});
test('楽譜 → 曲：移調楽器は実音、弱起は小節の頭をそろえる', () => {
  const S = M.newScore({ insts: ['clarinet'], bars: 3, pickup: { n: 1, d: 4 } }); M.writeNotes(S, 0, 0, 0, 0, 'g4/4 | c5/1'); const s = M.scoreToSong(S), n = s.parts[0].notes;
  assert.equal(n[0][1], 1440); assert.equal(n[1][1], 1920); assert.equal(n[1][3], M.midiOf({ p: 35, a: 0 })); assert.equal(s.info.sig, false);
});
test('楽譜 → 曲：途中のテンポは、時刻を保つか拍を保つかを選べる', () => {
  const S = M.newScore({ insts: ['flute'], bars: 3, bpm: 120 }); M.writeNotes(S, 0, 0, 0, 0, 'c5/1 | c5/1 | c5/1'); S.measures[1].tempo = { bpm: 60, d: 4, dots: 0 };
  const P = M.perform(S), a = M.scoreToSong(S), b = M.scoreToSong(S, { tempo: 'beat' }), sec = t => t / 480 * 60 / 120;
  assert.equal(a.info.tempo, 'keep'); assert.equal(b.info.tempo, 'beat'); assert.equal(a.bpm, 120); near(sec(a.parts[0].notes[2][1]), 6, .002); near(sec(a.len), P.secs, .002); assert.equal(b.parts[0].notes[2][1], 3840);
  const F = M.newScore({ insts: ['flute'], bars: 1 }), [id] = M.writeNotes(F, 0, 0, 0, 0, 'c5/2 d5/2'); M.buildIndex(F).map.get(id).e.ar = ['fermata']; const f = M.scoreToSong(F); assert.equal(f.bpm, 100); assert.equal(f.info.tempo, 'keep'); assert.ok(f.parts[0].notes[1][1] > 1500);
  const H = M.newScore({ insts: ['flute'], bars: 1 }); H.measures[0].tempo = { bpm: 200, d: 2, dots: 0 }; M.writeNotes(H, 0, 0, 0, 0, 'c5/2 d5/2'); const h = M.scoreToSong(H); assert.equal(h.bpm, 300); near(h.parts[0].notes[1][1], 720);
});
test('Melodix にない拍子は、小節の長さが合うものにする', () => {
  const f = (n, d) => M.nearSig({ n, d }).join('/'); assert.equal(f(3, 4), '3/4'); assert.equal(f(2, 2), '4/4'); assert.equal(f(3, 8), '6/8'); assert.equal(f(4, 8), '2/4'); assert.equal(f(4, 2), '4/4'); assert.equal(f(5, 8), '5/4');
  const S = M.newScore({ insts: ['flute'], bars: 4, ts: { n: 4, d: 4 } }); M.writeNotes(S, 0, 0, 0, 0, 'c5/1 | c5/1'); S.measures[2].ts = { n: 3, d: 4 }; M.setTimeSig(S, 2, { n: 3, d: 4 }); assert.equal(M.scoreToSong(S).info.sig, true);
});
test('曲 → 楽譜：音符・調・テンポ・小節の数', () => {
  const S = M.songToScore(song([[73, LINE, '旋律'], [4, '60:0:4 64:0:4 48:0:4 60:4:4', '伴奏']], { key: -1, bpm: 92.4, len: 1920 * 5 })); assertFull(M, S);
  assert.equal(S.parts.map(p => p.name + '/' + p.inst + '/' + p.src).join(), '旋律/flute/t0,伴奏/epiano/t1'); assert.equal(S.measures.length, 5); assert.equal(S.measures[0].key, -1); assert.equal(S.measures[0].tempo.bpm, 92); assert.equal(S.measures.map(m => m.src).join(), '0,1,2,3,4');
  assert.equal(show(M, S, 0), 'c5/4 d5/4 e5/4 f5/4 | g5/2 e5/2 | d5/4 c5/4 b4/4 d5/4 | c5/1 | R'); assert.equal(show(M, S, 1, 0).split(' | ')[0], 'c4+e4/1'); assert.equal(show(M, S, 1, 1).split(' | ')[0], 'c3/1');
  assert.equal(M.songToScore(song([[80, '40:0:4 43:4:4']])).measures[0].st.p1[0].clef, 'F'); assert.equal(M.songToScore(song([[48, '36:0:4 72:0:4']])).parts[0].inst, 'organ');
});
test('同じ曲が戻ってきたら、何も変わらない', () => {
  const s = song([[73, LINE], [0, '60:0:4 52:4:4 60:8:4']]), S = linked(s); M.buildIndex(S); const a = JSON.stringify(S.measures), r = M.mergeSong(S, J(s)); assert.equal(JSON.stringify(S.measures), a); assert.deepEqual(J([r.ch, r.add, r.del, r.over, r.miss, r.lost, r.kept]), [0, 0, 0, 0, 0, 0, []]);
});
test('変わった小節だけを替え、歌詞・強弱・スラー・音名の書き方は残す', () => {
  const s = song([[73, LINE]]), S = linked(s); M.setLyric(E(S, 0, 0), 0, { t: 'あ' }); M.setLyric(E(S, 1, 0), 0, { t: 'い' }); M.setLyric(E(S, 2, 1), 0, { t: 'う' }); E(S, 2, 0).dy = 'p'; E(S, 2, 1).ar = ['stacc']; M.addSpan(S, 'slur', [E(S, 2, 0).id, E(S, 2, 3).id]); E(S, 2, 2).n = [{ p: 35, a: -1 }];/* シを C♭ と書く */
  const keep = JSON.stringify([S.measures[0], S.measures[1], S.measures[3]]), n = J(s); n.parts[0].notes[9][3] = 77;/* 3 小節目の 4 拍目 */ const r = M.mergeSong(S, n);
  assertFull(M, S); assert.equal(JSON.stringify([S.measures[0], S.measures[1], S.measures[3]]), keep); assert.equal(show(M, S), 'c5/4 d5/4 e5/4 f5/4 | g5/2 e5/2 | d5/4 c5/4 cb5/4 f5/4 | c5/1'); assert.equal(r.ch, 1); assert.equal(r.over, 0);
  assert.equal(E(S, 2, 0).dy, 'p'); assert.equal(E(S, 2, 1).ly[0].t, 'う'); assert.equal(E(S, 2, 1).ar[0], 'stacc'); assert.equal(S.spans.length, 1); assert.equal(S.link.base.parts[0].notes[9][3], 77);
});
test('ここで直した小節は、Melodix で変えていなければ残る。両方で変えたら Melodix に合わせて数を返す', () => {
  const s = song([[73, LINE]]), S = linked(s); E(S, 0, 0).n[0] = { p: 33, a: 0 }; E(S, 2, 0).n[0] = { p: 33, a: 0 }; const n = J(s); n.parts[0].notes[9][3] = 77; const r = M.mergeSong(S, n);
  assert.equal(show(M, S).split(' | ')[0], 'a4/4 d5/4 e5/4 f5/4'); assert.equal(show(M, S).split(' | ')[2], 'd5/4 c5/4 b4/4 f5/4'); assert.equal(r.ch, 1); assert.equal(r.over, 1);
});
test('曲の途中に小節が増えても減っても、後ろの小節の歌詞は動かない', () => {
  const s = song([[73, LINE]]), S = linked(s); [0, 1, 2, 3].forEach(b => M.setLyric(E(S, b, 0), 0, { t: '小' + b })); M.insertMeasures(S, 4, 1); assert.equal(S.measures[4].bl, 'final');
  const n = J(s); n.len += 1920; for (const x of n.parts[0].notes) if (x[1] >= 1920) x[1] += 1920; n.parts[0].notes.push(['', 1920, 1900, 81, 90]); n.parts[0].notes.find(x => x[1] === 1920 * 4)[3] = 74; const r = M.mergeSong(S, n); assertFull(M, S);
  assert.equal(show(M, S), 'c5/4 d5/4 e5/4 f5/4 | a5/1 | g5/2 e5/2 | d5/4 c5/4 b4/4 d5/4 | d5/1 | R'); assert.equal([r.add, r.del, r.ch].join(), '1,0,1'); assert.equal([0, 2, 3, 4].map(b => E(S, b, 0).ly[0].t).join(), '小0,小1,小2,小3'); assert.equal(S.measures.map(m => m.src ?? 'x').join(), '0,1,2,3,4,x');
  const r2 = M.mergeSong(S, J(s)); assert.equal(show(M, S), 'c5/4 d5/4 e5/4 f5/4 | g5/2 e5/2 | d5/4 c5/4 b4/4 d5/4 | c5/1 | R'); assert.equal([r2.add, r2.del, r2.ch].join(), '0,1,1');
});
test('ここで消した小節は戻さない。拍子を変えた小節は触らない', () => {
  const s = song([[73, LINE]]), S = linked(s); M.deleteMeasures(S, 1, 1); const n = J(s); n.parts[0].notes[4][3] = 81; const r = M.mergeSong(S, n); assert.equal(S.measures.length, 3); assert.equal(r.miss, 1); assert.equal(r.ch, 0);
  const T = linked(s); M.setTimeSig(T, 2, { n: 2, d: 4 }); const a = show(M, T); const m = J(s); m.parts[0].notes[9][3] = 77; const q = M.mergeSong(T, m); assert.equal(show(M, T), a); assert.equal(q.miss, 1); assertFull(M, T);
});
test('パートの追加・削除・楽器・名前・音量・テンポ・調', () => {
  const s = song([[73, LINE, '笛'], [0, '60:0:4', '鍵盤']]), S = linked(s); S.parts[0].name = 'フルート 1'; S.parts[0].vol = .4; M.addPart(S, 'violin');
  const n = J(s); n.name = '新しい曲'; n.bpm = 90; n.key = 2; n.parts[0].name = '笛 A'; n.parts[0].vol = .4; n.parts[0].prog = 68; n.parts[1] = { id: 'x', name: '低音', prog: 33, vol: .8, notes: [['', 0, 1900, 40, 90]] };
  const r = M.mergeSong(S, n); assertFull(M, S); assert.equal(S.parts.map(p => p.name + '/' + p.inst).join(), 'フルート 1/oboe,低音/ebass,ヴァイオリン/violin'); near(S.parts[0].vol, .2, 1e-9); assert.equal(S.title, '新しい曲'); assert.equal(S.measures[0].tempo.bpm, 90); assert.equal(S.measures[0].key, 2); assert.equal([r.partAdd, r.partDel].join(), '1,1');
  assert.equal(show(M, S, 1).split(' | ')[0], 'e2/1'); assert.equal(show(M, S, 0).split(' | ')[0], 'c5/4 d5/4 e5/4 f5/4'); assert.equal(r.kept.length, 0);
  const T = linked(s); T.measures[0].tempo.bpm = 72; T.title = '自分の題'; T.measures[0].key = -3; const q = M.mergeSong(T, n); assert.equal(T.measures[0].tempo.bpm, 72); assert.equal(T.title, '自分の題'); assert.equal(T.measures[0].key, -3); assert.equal(q.kept.join(), '曲名,調号,テンポ');
});
test('Melodix で拍子が変わったら、組み直してから比べる。小節を変えた楽譜には当てはめない', () => {
  const s = song([[73, LINE]]), S = linked(s); M.setLyric(E(S, 1, 0), 0, { t: 'ソ' }); const n = J(s); n.sig = [2, 4]; n.parts[0].notes[0][3] = 71; const r = M.mergeSong(S, n); assertFull(M, S); assert.ok(r); assert.equal(S.measures.length, 8); assert.equal(show(M, S).split(' | ').slice(0, 4).join(' | '), 'b4/4 d5/4 | e5/4 f5/4 | g5/2 | e5/2'); assert.equal(E(S, 2, 0).ly[0].t, 'ソ'); assert.equal(r.ch, 1);
  const T = linked(s), a = JSON.stringify(T); M.insertMeasures(T, 1, 1); const b = JSON.stringify(T); assert.notEqual(a, b); assert.equal(M.mergeSong(T, n), null); assert.equal(JSON.stringify(T), b);
});
test('小節の対応', () => {
  const f = (a, b) => [...M.alignBars([...a], [...b])].join(); assert.equal(f('abcd', 'abcd'), '0,1,2,3'); assert.equal(f('abcd', 'aXbcY'), '0,2,3,4'); assert.equal(f('abcdef', 'aef'), '0,-1,-1,-1,1,2'); assert.equal(f('ab', ''), '-1,-1'); assert.equal(f('abc', 'abcabc').length, 5);
});
test('楽譜 → 曲 → 楽譜で、音符が保たれる', () => {
  const S = M.demoScore(), s = M.scoreToSong(S), U = M.songToScore(s); assertFull(M, U); assert.equal(U.measures.length, 32); assert.equal(U.parts[0].staves, 2);
  const F = M.newScore({ insts: ['flute', 'cello'], bars: 2 }); M.writeNotes(F, 0, 0, 0, 0, 'c5/4. d5/8 e5/4 r/4 | f5/8 g5/8 a5/4 g5/2'); M.writeNotes(F, 1, 0, 0, 0, 'c3/2 g2/2 | c3/1'); const V = M.songToScore(M.scoreToSong(F)); assert.equal(show(M, V, 0), show(M, F, 0)); assert.equal(show(M, V, 1), show(M, F, 1));
  const p = X => M.perform(X).notes.map(n => n.m).sort((x, y) => x - y).join(); assert.equal(p(V), p(F));
});
test('楽譜 → 曲：途中のテンポと拍子を、Melodix の形で渡す', () => {
  const S = M.newScore({ insts: ['flute'], bars: 8, bpm: 120 }), ids = M.writeNotes(S, 0, 0, 0, 0, 'c5/4 c5/4 c5/4 c5/4 | c5/4 c5/4 c5/4 c5/4 | c5/1 | c5/1'); M.addSpan(S, 'rit', ids.slice(4, 8)); S.measures[2].tempo = { bpm: 90, d: 4, dots: 0, txt: '' }; M.setTimeSig(S, 4, { n: 3, d: 4 }); M.setTimeSig(S, 6, { n: 6, d: 8 });
  const o = M.scoreToSong(S, { tempo: 'map' }), J2 = x => JSON.parse(JSON.stringify(x)); assert.equal(o.bpm, 120); assert.equal(o.info.tempo, 'map'); assert.equal(o.info.sig, false);
  assert.deepEqual(J2(o.tempos), [{ t: 1920, bpm: 120 }, { t: 3839, bpm: 84, ramp: true }, { t: 3840, bpm: 90 }]); assert.deepEqual(J2(o.sigs)[0], { bar: 4, sig: [3, 4] }); assert.deepEqual(J2(o.sigs).at(-1).sig, [6, 8]); assert.deepEqual(J2(o.parts[0].notes.slice(0, 9).map(n => n[1])), [0, 480, 960, 1440, 1920, 2400, 2880, 3360, 3840]);
  const b = M.scoreToSong(S, { tempo: 'beat' }); assert.ok(!b.tempos); assert.equal(b.info.tempo, 'beat'); assert.ok(b.sigs); const k = M.scoreToSong(S, { tempo: 'keep' }); assert.ok(!k.tempos && !k.sigs); assert.equal(k.info.sig, true);
  /* 弱起は頭をそろえ、合わない長さの小節が出たら、そこでやめる */
  const U = M.newScore({ insts: ['flute'], bars: 4, pickup: { n: 1, d: 4 } }); M.setTimeSig(U, 2, { n: 3, d: 4 }); assert.deepEqual(J2(M.scoreToSong(U, { tempo: 'map' }).sigs), [{ bar: 2, sig: [3, 4] }]); const V = M.newScore({ insts: ['flute'], bars: 4 }); M.setTimeSig(V, 1, { n: 5, d: 16 }); assert.equal(M.scoreToSong(V, { tempo: 'map' }).info.sig, false); M.setTimeSig(V, 2, { n: 4, d: 4 }); assert.equal(M.scoreToSong(V, { tempo: 'map' }).info.sig, true);
});
