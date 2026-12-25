import test from 'node:test';
import assert from 'node:assert/strict';
import { load, show, assertFull } from './load.mjs';

const M = load(['20-model.js', '30-perform.js', '35-song.js'], 'newScore,writeNotes,attrs,evTicks,makeTuplet,demoScore,perform,PPQ,INST,buildIndex,addSpan,addPart,checkScore,insertMeasures,deleteMeasures,setTimeSig,setAlter,setLyric,midiOf,nearSig,scoreToSong,songToScore,songTempo,mergeSong,alignBars,clone,setTempoAt');
const J = x => JSON.parse(JSON.stringify(x)), near = (a, b, e = 1) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`);
/* "60:0:1 …"（高さ:拍:長さ）から、曲の音符を作る */
const song = (parts, o = {}) => ({ v: 1, name: '曲', bpm: 120, sig: [4, 4], key: 0, len: 1920 * 4, info: {}, parts: parts.map((p, i) => { const [prog, txt, name = 'P' + i] = p; return { id: 't' + i, name, prog, vol: .8, notes: txt.trim().split(/\s+/).filter(Boolean).map(x => { const [m, t, d] = x.split(':').map(Number); return ['', t * 480, d * 480 - 10, m, 90]; }) }; }), ...o });
const linked = s => { const S = M.songToScore(s); S.link = { key: 'k', app: 'melodix', doc: 'd', docName: s.name, k: S.measures[0].key, tp: 1, base: s }; return M.checkScore(J(S)); };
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
  assert.equal(S.parts.map(p => p.name + '/' + p.inst + '/' + p.src).join(), '旋律/flute/t0,伴奏/epiano/t1'); assert.equal(S.measures.length, 5); assert.equal(S.measures[0].key, -1); assert.equal(S.measures[0].tempo.bpm, 92.4); assert.equal(S.measures.map(m => m.src).join(), '0,1,2,3,4');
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

/* ---------- 途中のテンポと拍子（Melodix → ScoreNoter） ---------- */
const VARY = { info: { map: 1 }, sigs: [{ bar: 2, sig: [3, 4] }], tempos: [{ t: 1920, bpm: 90 }, { t: 3840, bpm: 120 }, { t: 3840 + 1440 * 2, bpm: 60, ramp: true }], len: 3840 + 1440 * 3 };
const LONG = '72:0:4 74:4:2 76:6:2 77:8:1 79:9:1 81:10:1 79:11:3 77:14:1 76:15:1 74:16:1', VS = (o = {}) => song([[73, LONG]], { ...VARY, ...o });
const sigs = S => M.attrs(S).map(a => a.ts.n + '/' + a.ts.d).join(' '), bpms = S => S.measures.map(m => m.tempo?.bpm ?? '-').join(' '), lines = S => { const ix = M.buildIndex(S); return S.spans.filter(s => s.type === 'rit' || s.type === 'accel').map(s => `${s.type} ${ix.map.get(s.a).abs / M.PPQ}-${(ix.map.get(s.b).abs + ix.map.get(s.b).dur) / M.PPQ} ${s.to}`).join(', '); };
test('曲 → 楽譜：途中の拍子とテンポ、だんだん変わる所は rit. になる', () => {
  const S = M.songToScore(VS()); assertFull(M, S); assert.equal(sigs(S), '4/4 4/4 3/4 3/4 3/4'); assert.equal(S.measures.map(m => (m.ts ? m.ts.n : '-')).join(), '4,-,3,-,-'); assert.equal(bpms(S), '120 90 120 - 60'); assert.equal(lines(S), 'rit 8-14 0.5'); assert.equal(show(M, S).split(' | ')[2], 'f5/4 g5/4 a5/4');
  /* 演奏の長さが、曲と同じになる */ const P = M.perform(S), sec = 4 * .5 + 4 * 60 / 90 + 6 * 60 * Math.LN2 / 60 + 3; near(P.secs, sec, .06);
  /* 端が合う休符にも付く。付点のテンポ */ const T = M.songToScore(song([[73, '72:12:3']], { info: { map: 1 }, sigs: [{ bar: 1, sig: [6, 8] }], tempos: [{ t: 1920, bpm: 90 }, { t: 1920 + 1440 * 2, bpm: 180, ramp: true }], len: 1920 + 1440 * 4 })); assert.equal(sigs(T), '4/4 6/8 6/8 6/8 6/8'); assert.equal(JSON.stringify([T.measures[1].tempo.bpm, T.measures[1].tempo.dots]), '[60,1]'); assert.equal(lines(T), 'accel 4-10 2'); assertFull(M, T);
});
/* 小節の途中のテンポ：小節:位置（4 分音符 = 480）=速さ */ const mids = S => S.measures.flatMap((m, i) => (m.tps || []).map(x => `${i}:${Math.round(x.t / 7)}=${+(x.bpm * (x.dots ? 1.5 : 1)).toFixed(2)}`)).join(' ');
test('曲 → 楽譜 → 曲：小節の途中のテンポと小数のテンポは、位置も値も変わらない', () => {
  const s = song([[73, LINE]], { bpm: 92.37, info: { map: 1 }, tempos: [{ t: 1920 + 480, bpm: 80.25 }, { t: 1920 * 3 - 250, bpm: 100 }, { t: 1920 * 3 + 1, bpm: 140 }] }), S = M.checkScore(J(M.songToScore(s))); assert.equal(bpms(S), '92.37 - - 140'); assert.equal(mids(S), '1:480=80.25 2:1670=100');
  const o = M.scoreToSong(S, { tempo: 'map' }); assert.equal(o.bpm, 92.37); assert.deepEqual(J(o.tempos), [{ t: 2400, bpm: 80.25 }, { t: 5510, bpm: 100 }, { t: 5760, bpm: 140 }]);
  /* 6/8 では付点 4 分音符で書く。戻すと元の値 */ const C = song([[73, LINE]], { bpm: 100.01, sig: [6, 8], info: { map: 1 }, tempos: [{ t: 1000, bpm: 77.77 }] }), Q = M.scoreToSong(M.songToScore(C), { tempo: 'map' }); assert.equal(Q.bpm, 100.01); assert.deepEqual(J(Q.tempos), [{ t: 1000, bpm: 77.77 }]);
  /* 前の版の形（途中のものがない）は、今までどおり */ assert.equal(bpms(M.songToScore(song([[73, LINE]]))), '120 - - -');
});
test('途中のテンポ：Melodix で動かしたものは動き、楽譜で直したものは残る', () => {
  const s = song([[73, LINE]], { bpm: 100.5, info: { map: 1 }, tempos: [{ t: 1920 + 480, bpm: 80.25 }, { t: 1920 * 2 + 720, bpm: 95 }] }), S = linked(s); assert.equal(mids(S), '1:480=80.25 2:720=95'); M.setTempoAt(S, 2, 720 * 7, { bpm: 60.5, d: 4, dots: 0, txt: 'Lento' }); const st = JSON.stringify(S.measures.map(m => m.st));
  const n = J(s); n.bpm = 101.25; n.tempos[0].t += 240; n.tempos[1].bpm = 90; const r = M.mergeSong(S, n); assert.equal(S.measures[0].tempo.bpm, 101.25); assert.equal(mids(S), '1:720=80.25 2:720=60.5'); assert.equal(S.measures[2].tps[0].txt, 'Lento'); assert.ok(r.set.includes('途中のテンポ') && r.kept.includes('途中のテンポ')); assert.equal(JSON.stringify(S.measures.map(m => m.st)), st);
  /* 拍子が変わっても、同じ位置に残る */ const T = linked(s); M.setTempoAt(T, 3, 480 * 7, { bpm: 50, d: 4, dots: 0, txt: '' }); const m = J(s); m.sigs = [{ bar: 1, sig: [3, 4] }]; const q = M.mergeSong(T, m); assert.ok(q); assertFull(M, T); const at = M.attrs(T); assert.equal(T.measures.flatMap((x, i) => (x.tps || []).map(z => Math.round((at[i].abs + z.t) / 7) + '=' + z.bpm)).concat(T.measures.flatMap((x, i) => i && x.tempo ? [Math.round(at[i].abs / 7) + '=' + x.tempo.bpm] : [])).sort().join(' '), '2400=80.25 4560=95 6240=50');
});
test('途中のテンポを小節の頭に動かしていたころの楽譜は、直して戻すと正しい位置と小数になる。ここで直した印は残る', () => {
  const s = song([[73, LINE]], { bpm: 92.4, info: { map: 1 }, tempos: [{ t: 1920 + 480, bpm: 80.25 }, { t: 1920 * 3 - 240, bpm: 99.6 }] }), S = M.songToScore(s, { old: true }); assert.equal(bpms(S), '92 80 - 100'); S.link = { key: 'k', app: 'melodix', doc: 'd', docName: 'x', k: S.measures[0].key, base: s }; const T = M.checkScore(J(S)); T.measures[3].tempo.bpm = 66;
  const n = J(s); n.parts[0].notes[0][3] = 60; const r = M.mergeSong(S, n); assert.equal(r.ch, 1); assert.equal(bpms(S), '92.4 - - -'); assert.equal(mids(S), '1:480=80.25 2:1680=99.6'); assert.equal(S.link.tp, 1); assert.deepEqual(J(r.kept), []);
  M.mergeSong(T, J(n)); assert.equal(bpms(T), '92.4 - - 66'); assert.equal(mids(T).split(' ')[0], '1:480=80.25'); const again = JSON.stringify(T.measures); M.mergeSong(T, J(n)); assert.equal(JSON.stringify(T.measures), again);
});
test('楽譜 → 曲 → 楽譜で、途中のテンポ・拍子・rit. が戻る', () => {
  const S = M.newScore({ insts: ['flute'], bars: 6, bpm: 120 }), ids = M.writeNotes(S, 0, 0, 0, 0, 'c5/4 c5/4 c5/4 c5/4 | c5/4 c5/4 c5/4 c5/4 | c5/1 | c5/1'); M.addSpan(S, 'rit', ids.slice(4, 8)); S.measures[2].tempo = { bpm: 90, d: 4, dots: 0, txt: '' }; M.setTimeSig(S, 4, { n: 3, d: 4 });
  const U = M.songToScore(M.scoreToSong(S, { tempo: 'map' })); assert.equal(sigs(U), sigs(S)); assert.equal(bpms(U), bpms(S)); assert.equal(bpms(S), '120 - 90 - - - -'); assert.match(lines(U), /^rit 4-8 0\.7/); near(M.perform(U).secs, M.perform(S).secs, .05);
});
test('同じ曲が戻ってきたら、テンポ・拍子・rit. も変わらない', () => {
  const s = VS(), S = linked(s), a = JSON.stringify([S.measures, S.spans]), r = M.mergeSong(S, J(s)); assert.equal(JSON.stringify([S.measures, S.spans]), a); assert.deepEqual(J([r.ch, r.add, r.del, r.miss, r.lost, r.set, r.kept, r.old]), [0, 0, 0, 0, 0, [], [], 0]);
});
test('テンポだけを変えたら、テンポだけが変わる。ここで変えたテンポは残る', () => {
  const s = VS(), S = linked(s); M.setLyric(E(S, 2, 0), 0, { t: 'ら' }); const st = JSON.stringify(S.measures.map(m => m.st)), n = J(s); n.tempos[0].bpm = 70; n.tempos[1].bpm = 132; const r = M.mergeSong(S, n); assert.equal(JSON.stringify(S.measures.map(m => m.st)), st); assert.equal(bpms(S), '120 70 132 - 60'); assert.equal(r.set.join(), '途中のテンポ'); assert.equal(lines(S), 'rit 8-14 0.455');
  const T = linked(s); T.measures[1].tempo.bpm = 100; T.measures[4].tempo.txt = 'ゆっくり'; const m = J(s); m.tempos[0].bpm = 70; m.tempos[2].bpm = 50; const q = M.mergeSong(T, m); assert.equal(bpms(T), '120 100 120 - 50'); assert.equal(T.measures[4].tempo.txt, 'ゆっくり'); assert.equal(q.kept.join(), '途中のテンポ');
  /* 途中のものを全部やめる */ const { tempos, ...z } = J(s); M.mergeSong(S, z); assert.equal(bpms(S), '120 - - - -'); assert.equal(lines(S), '');
});
test('rit. は、ここで直した形のまま残り、付いていた音が入れ替わっても外れない', () => {
  const s = VS(), S = linked(s); S.spans[0].to = .6; S.spans[0].txt = 'rall.'; const n = J(s); n.parts[0].notes[9][3] = 79; M.mergeSong(S, n); assert.equal(S.spans.length, 1); assert.equal(S.spans[0].txt, 'rall.'); assert.equal(S.spans[0].to, .6);
  const T = linked(s), m = J(s); m.parts[0].notes = m.parts[0].notes.filter(x => x[1] < 3840 || x[1] > 3840 + 480).concat([['', 3840 + 240, 240, 84, 90]]).sort((a, b) => a[1] - b[1]); M.mergeSong(T, m); assertFull(M, T); assert.equal(lines(T), 'rit 8-14 0.5');
  /* ここで消した rit. は戻らない */ const U = linked(s); U.spans = []; const k = J(s); k.parts[0].notes[0][3] = 60; M.mergeSong(U, k); assert.equal(U.spans.length, 0);
});
test('拍子の変わり目が動いたら、そこから後ろだけを組み直す。前の小節で直したものと歌詞は残る', () => {
  const s = VS(), S = linked(s); M.setLyric(E(S, 2, 0), 0, { t: 'ア' }); M.setLyric(E(S, 3, 0), 0, { t: 'イ' }); S.measures[3].reh = 'A'; M.insertMeasures(S, 1, 1);/* 変わり目より前に、ここで 1 小節足す */ const n = J(s); n.sigs = [{ bar: 2, sig: [2, 4] }]; const r = M.mergeSong(S, n); assert.ok(r); assertFull(M, S);
  assert.equal(sigs(S), '4/4 4/4 4/4 2/4 2/4 2/4 2/4 2/4'); assert.equal(show(M, S).split(' | ').slice(3).join(' | '), 'f5/4 g5/4 | a5/4 g5/4~ | g5/2 | f5/4 e5/4 | d5/4 r/4'); assert.equal(E(S, 3, 0).ly[0].t, 'ア'); assert.equal(E(S, 4, 1).ly[0].t, 'イ'); assert.equal(S.measures.findIndex(m => m.reh === 'A'), 4); assert.equal(S.measures.map(m => m.src ?? 'x').join(), '0,x,1,2,3,4,5,6'); assert.equal(r.set.includes('拍子'), true); assert.equal(S.measures.at(-1).bl, 'final');
  /* 変わり目より後ろで小節を足していると、当てはめられない。何も変えない */ const T = linked(s); M.insertMeasures(T, 3, 1); const b = JSON.stringify(T); assert.equal(M.mergeSong(T, n), null); assert.equal(JSON.stringify(T), b);
  /* 拍子の変更をやめる */ const U = linked(s), { sigs: _, ...m } = J(s); M.mergeSong(U, m); assertFull(M, U); assert.equal(sigs(U), '4/4 4/4 4/4 4/4 4/4'); assert.equal(U.measures.filter(x => x.ts).length, 1);
});
test('拍子の違う小節の間に、小節が増えても減っても、組み直さずに足し引きする', () => {
  const s = VS(), S = linked(s); [0, 1, 2, 3].forEach(b => M.setLyric(E(S, b, 0), 0, { t: '小' + b })); const n = J(s), up = x => (x >= 1920 ? x + 1920 : x); n.len += 1920; n.sigs[0].bar = 3; n.tempos.forEach(x => { x.t = up(x.t); }); n.parts[0].notes.forEach(x => { x[1] = up(x[1]); }); n.parts[0].notes.push(['', 1920, 1900, 84, 90]);
  const r = M.mergeSong(S, n); assertFull(M, S); assert.equal([r.add, r.del, r.ch].join(), '1,0,0'); assert.equal(sigs(S), '4/4 4/4 4/4 3/4 3/4 3/4'); assert.equal([0, 2, 3, 4].map(b => E(S, b, 0).ly[0].t).join(), '小0,小1,小2,小3'); assert.equal(bpms(S), '120 - 90 120 - 60'); assert.equal(lines(S), 'rit 12-18 0.5');
  const q = M.mergeSong(S, J(s)); assertFull(M, S); assert.equal([q.add, q.del].join(), '0,1'); assert.equal(sigs(S), '4/4 4/4 3/4 3/4 3/4'); assert.equal(bpms(S), '120 90 120 - 60'); assert.equal(lines(S), 'rit 8-14 0.5'); assert.equal(S.measures.filter(x => x.ts).length, 2);
});
test('長さの同じ拍子（3/4 → 6/8）は、印だけを替える', () => {
  const s = song([[73, '72:0:3 74:3:3 76:6:3']], { info: { map: 1 }, sig: [3, 4], len: 1440 * 3 }), S = linked(s), n = J(s); n.sigs = [{ bar: 1, sig: [6, 8] }]; const r = M.mergeSong(S, n); assertFull(M, S); assert.equal(sigs(S), '3/4 6/8 6/8'); assert.equal(r.set.join(), '拍子'); const T = linked(s); T.measures[1].ts = { n: 6, d: 8 }; T.measures[2].ts = { n: 3, d: 4 }; const m = J(n); m.sigs.push({ bar: 2, sig: [3, 4] }); M.mergeSong(T, m); assert.equal(sigs(T), '3/4 6/8 3/4');
});
test('前の版の Melodix から届いた曲には、途中のものを急に入れない', () => {
  const s = song([[73, LONG]], { len: VARY.len }), S = linked(s); assert.equal(sigs(S), '4/4 4/4 4/4 4/4 4/4'); const n = VS(); n.parts[0].notes[0][3] = 60; const r = M.mergeSong(S, n); assertFull(M, S); assert.equal(sigs(S), '4/4 4/4 4/4 4/4 4/4'); assert.equal(bpms(S), '120 - - - -'); assert.equal(r.ch, 1); assert.equal(r.old, 1); assert.ok(!S.link.base.info.map && !S.link.base.tempos); const q = M.mergeSong(S, n); assert.equal(q.ch, 0); assert.equal(q.old, 1);
});
test('でたらめに変えた曲を反映しても、壊れず、送り直した楽譜と同じになる', () => {
  /* SEED と FUZZ で、乱数と回数を変えられる */ let seed = +process.env.SEED || 7; const N = +process.env.FUZZ || 120, rnd = n => { seed = (seed * 1664525 + 1013904223) >>> 0; return Math.floor(seed / 4294967296 * n); }, SIG = [[4, 4], [3, 4], [2, 4], [6, 8], [5, 4]], beats = q => q[0] / q[1] * 1920;
  /* 曲を、小節の並び [{ sig, bpm, ramp, notes }] から作る */
  const bar = sig => ({ sig, bpm: rnd(4) ? 0 : 60 + rnd(12) * 10 + rnd(4) / 4, ramp: !rnd(3), mid: rnd(4) ? null : { at: (1 + rnd(beats(sig) / 60 - 1)) * 60, bpm: 60 + rnd(6000) / 100, ramp: !rnd(4) }, notes: Array.from({ length: rnd(5) }, () => [rnd(beats(sig) / 240) * 240, 200 + rnd(4) * 200, 60 + rnd(20)]) }), make = L => { const o = { v: 1, name: 'x', bpm: 100, sig: L[0].sig, key: 0, info: { map: 1 }, parts: [{ id: 'a', name: 'a', prog: 73, vol: .8, notes: [] }], sigs: [], tempos: [] }; let t = 0, s = L[0].sig; L.forEach((b, i) => { if (i && b.bpm) o.tempos.push({ t, bpm: b.bpm, ...(b.ramp ? { ramp: true } : {}) }); if (b.mid && b.mid.at < beats(b.sig)) o.tempos.push({ t: t + b.mid.at, bpm: b.mid.bpm, ...(b.mid.ramp ? { ramp: true } : {}) }); if (b.sig !== s) { s = b.sig; o.sigs.push({ bar: i, sig: s }); } for (const [x, d, p] of b.notes) o.parts[0].notes.push(['', t + x, d, p, 90]); t += beats(b.sig); }); o.len = t; o.parts[0].notes.push(['', 0, 200, 72, 90]); if (!o.sigs.length) delete o.sigs; if (!o.tempos.length) delete o.tempos; return o; };
  /* 同じ長さの音の書き方（付点かタイか）は見ずに、鳴る音で比べる。音の終わりは小節の区切りに合わせて寄せるので、区切りを組み直したとき（re）は始まりと高さだけを見る */ const face = (S, re) => JSON.stringify([sigs(S), bpms(S), mids(S), lines(S).split(', ').sort(), M.perform(S).notes.map(n => [n.t, re ? 0 : Math.round(n.dur), n.m]).sort((a, b) => a[0] - b[0] || a[2] - b[2]), S.measures.map(m => m.src)]); let relaid = 0, none = 0;
  for (let k = 0; k < N; k++) {
    const L = []; for (let i = 0, s = SIG[rnd(5)], n = 2 + rnd(7); i < n; i++) { if (!rnd(4)) s = SIG[rnd(5)]; L.push(bar(s)); } const a = make(L), S = linked(a);
    const U = [...L]; for (let j = 1 + rnd(3); j--;) { const i = rnd(U.length), op = rnd(6); if (op === 0) U.splice(i, 0, bar(U[i].sig)); else if (op === 1 && U.length > 1) U.splice(i, 1); else if (op === 2) U[i] = { ...U[i], notes: bar(U[i].sig).notes }; else if (op === 3) U[i] = { ...U[i], bpm: 60 + rnd(12) * 10, ramp: !rnd(2) }; else if (op === 4) { const s = SIG[rnd(5)]; for (let q = i; q < U.length; q++) U[q] = { ...U[q], sig: s, notes: U[q].notes.filter(x => x[0] < beats(s)) }; } else U[i] = { ...U[i], bpm: 0 }; }
    const b = make(U), r = M.mergeSong(S, J(b)); assert.ok(r, 'null ' + k); assertFull(M, S); M.checkScore(J(S)); if (r.set.includes('拍子')) relaid++; if (!r.ch && !r.add && !r.del) none++;
    const re = r.set.includes('拍子'); assert.equal(face(S, re), face(linked(b), re), `${k} 回目`);
    /* ここで直したあとの楽譜でも、壊れない */ const T = linked(a); for (let j = 3; j--;) { const i = rnd(T.measures.length), op = rnd(4); if (op === 0) M.insertMeasures(T, i, 1); else if (op === 1 && T.measures.length > 1) M.deleteMeasures(T, i, i); else if (op === 2) M.setTimeSig(T, i, { n: [2, 3, 4][rnd(3)], d: 4 }); else T.measures[i].tempo = { bpm: 77, d: 4, dots: 0, txt: '' }; } const was = JSON.stringify(T); if (M.mergeSong(T, J(b))) { assertFull(M, T); M.checkScore(J(T)); } else assert.equal(JSON.stringify(T), was);
  }
  assert.ok(relaid > N / 8 && none < N / 2, [relaid, none].join());
});
