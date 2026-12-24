import test from 'node:test';
import assert from 'node:assert/strict';
import { load, show, assertFull } from './load.mjs';

const M = load(['20-model.js'], 'newScore,addSpan,putEvent,writeNotes,attrs,evTicks,makeTuplet,breakTuplet,setDuration,buildIndex,deleteSel,movePitch,copySel,pasteAt,setTimeSig,dispTr,toDisp,fromDisp,midiOf,insertMeasures,deleteMeasures,demoScore,transposeChord,splitLyrics,INST,keyAlter,addPart,removePart,changeInst,toggleTie,checkScore,clone,transposeSel,pourLyrics,PPQ');
const mk = o => M.newScore({ insts: ['flute'], bars: 4, ...o });
const bar = (S, i = 0) => show(M, S).split(' | ')[i];

test('音を置くと残りが休符で埋まる', () => {
  const S = mk(); M.writeNotes(S, 0, 0, 0, 0, 'c5/4'); assert.equal(show(M, S), 'c5/4 r/4 r/2 | R | R | R'); assertFull(M, S);
});
test('小節をはみ出すとタイで続く', () => {
  const S = mk(), r = M.putEvent(S, { mi: 0, pi: 0, si: 0, vi: 0, t: 3 * M.PPQ }, { d: 1, n: [{ p: 35, a: 0 }] });
  assert.equal(show(M, S), 'r/2 r/4 c5/4~ | c5/2. r/4 | R | R'); assert.equal(r.end.mi, 1); assert.equal(r.end.t, 3 * M.PPQ); assertFull(M, S);
});
test('最後の小節をはみ出すと小節が増え、終止線も動く', () => {
  const S = mk({ bars: 1 }); M.putEvent(S, { mi: 0, pi: 0, si: 0, vi: 0, t: 3 * M.PPQ }, { d: 2, n: [{ p: 35, a: 0 }] });
  assert.equal(S.measures.length, 2); assert.equal(S.measures[0].bl, undefined); assert.equal(S.measures[1].bl, 'final');
});
test('上書きすると前の音は短く、後ろは休符になる', () => {
  const S = mk(); M.writeNotes(S, 0, 0, 0, 0, 'c5/2 d5/2'); M.putEvent(S, { mi: 0, pi: 0, si: 0, vi: 0, t: 1.5 * M.PPQ }, { d: 4, n: [{ p: 37, a: 0 }] });
  assert.equal(bar(S), 'c5/4. e5/4 r/8 r/4'); assertFull(M, S);
});
test('連符を作り、中に置き、戻す', () => {
  const S = mk(), [id] = M.writeNotes(S, 0, 0, 0, 0, 'c5/4 d5/4'), t = M.makeTuplet(S, id, 3);
  assert.equal(bar(S), 'c5/8T r/8T r/8T d5/4 r/2'); assertFull(M, S);
  M.putEvent(S, { mi: 0, pi: 0, si: 0, vi: 0, t: M.PPQ / 3 }, { d: 4, n: [{ p: 36, a: 0 }] });
  assert.equal(bar(S), 'c5/8T d5/4T d5/4 r/2'); assertFull(M, S);
  assert.equal(M.putEvent(S, { mi: 0, pi: 0, si: 0, vi: 0, t: M.PPQ / 3 }, { d: 2, n: [{ p: 36, a: 0 }] }), null);
  M.breakTuplet(S, t); assert.equal(bar(S), 'c5/4 d5/4 r/2'); assertFull(M, S);
  let made = 0;
  for (const n of [2, 3, 4, 5, 6, 7]) for (const d of [1, 2, 4, 8]) for (const dots of ['', '.']) { const U = mk({ ts: { n: 6, d: 4 } }), [k] = M.writeNotes(U, 0, 0, 0, 0, `c5/${d}${dots}`); if (M.makeTuplet(U, k, n)) made++; assertFull(M, U); }
  assert.ok(made > 30, String(made));
});
test('長さの変更は id を保つ', () => {
  const S = mk(), [a] = M.writeNotes(S, 0, 0, 0, 0, 'c5/4 d5/4 e5/4 f5/4'); M.setDuration(S, a, 2, 0); assert.equal(bar(S), 'c5/2 e5/4 f5/4');
  M.setDuration(S, a, 8, 0); assert.equal(bar(S), 'c5/8 r/8 r/4 e5/4 f5/4'); assert.ok(M.buildIndex(S).map.get(a)); assertFull(M, S);
});
test('削除で休符、全部消えたら全休符。和音は 1 音だけ', () => {
  const S = mk(), [a, b] = M.writeNotes(S, 0, 0, 0, 0, 'c5+e5/4 d5/4'); M.deleteSel(S, [{ id: a, n: 0 }]); assert.equal(bar(S), 'e5/4 d5/4 r/2');
  M.deleteSel(S, [{ id: a }, { id: b }]); assert.equal(bar(S), 'R');
});
test('移調楽器：実音と記譜音を往復できる', () => {
  for (const id in M.INST) for (let key = -7; key <= 7; key++) for (const n of [{ p: 28, a: 0 }, { p: 31, a: 1 }, { p: 34, a: -1 }]) {
    const T = M.dispTr({ inst: id }, key, false), w = M.toDisp(n, T); assert.ok(Math.abs(T.key) <= 7); assert.equal(M.midiOf(M.fromDisp(w, T)), M.midiOf(n), id + key);
    assert.equal(M.midiOf(w) - M.midiOf(n), M.INST[id].tr[1]);
  }
  assert.equal(M.dispTr({ inst: 'clarinet' }, 0).key, 2); assert.equal(M.dispTr({ inst: 'asax' }, 0).key, 3); assert.equal(M.dispTr({ inst: 'horn' }, 0).key, 1); assert.equal(M.dispTr({ inst: 'claA' }, 3).key, 0); assert.equal(M.dispTr({ inst: 'hornC' }, 2).key, 2);
  // 調に含まれる音は、移調しても調に含まれる
  for (const id in M.INST) if (M.INST[id].snd !== 'drum') for (let key = -7; key <= 7; key++) { const T = M.dispTr({ inst: id }, key, false); for (let p = 28; p < 35; p++) { const w = M.toDisp({ p, a: M.keyAlter(p, key) }, T); assert.equal(w.a, M.keyAlter(w.p, T.key), id + key + p); } }
});
test('半音と調に沿った移動', () => {
  const S = mk({ key: 1 }), [a] = M.writeNotes(S, 0, 0, 0, 0, 'e5/4'), n = () => bar(S).split('/')[0];
  M.movePitch(S, [{ id: a }], 'dia', 1); assert.equal(n(), 'f#5'); M.movePitch(S, [{ id: a }], 'semi', -1); assert.equal(n(), 'f5'); M.movePitch(S, [{ id: a }], 'oct', -1); assert.equal(n(), 'f4');
});
test('コピーと貼り付け（小節をまたぐ・連符・足りない小節）', () => {
  const S = mk({ bars: 2 }), ids = M.writeNotes(S, 0, 0, 0, 0, 'c5/4 d5/4 e5/2'); M.makeTuplet(S, ids[1], 3); const clip = M.copySel(S, ids);
  const r = M.pasteAt(S, clip, 0, 0, 6 * M.PPQ); assert.equal(r.lost, 0); assert.equal(show(M, S), 'c5/4 d5/8T r/8T r/8T e5/2 | r/2 c5/4 d5/8T r/8T r/8T | e5/2 r/2'); assertFull(M, S);
});
test('拍子を変えると組み直す', () => {
  const S = mk(); M.writeNotes(S, 0, 0, 0, 0, 'c5/4 d5/4 e5/4 f5/4 | g5/1 | r/2 a5/2'); M.setTimeSig(S, 0, { n: 3, d: 4 }); assertFull(M, S);
  assert.equal(show(M, S), 'c5/4 d5/4 e5/4 | f5/4 g5/2~ | g5/2 r/4 | r/4 a5/2 | R | R'); assert.equal(S.measures.at(-1).bl, 'final');
  M.setTimeSig(S, 0, { n: 4, d: 4 }); assertFull(M, S); M.setTimeSig(S, 0, { n: 4, d: 4 }, { n: 1, d: 4 }); assertFull(M, S);
  assert.equal(M.attrs(S)[0].num, 0); assert.equal(M.attrs(S)[1].num, 1);
});
test('小節の挿入と削除で拍子と調が残る', () => {
  const S = mk({ key: 2, ts: { n: 3, d: 4 } }); M.insertMeasures(S, 0, 2); assert.equal(S.measures.length, 6); assert.equal(S.measures[0].key, 2); assert.equal(S.measures[2].key, undefined);
  M.deleteMeasures(S, 0, 3); assert.equal(M.attrs(S)[0].key, 2); assert.equal(M.attrs(S)[0].ts.n, 3); M.deleteMeasures(S, 0, 1); assert.equal(S.measures.length, 1); assertFull(M, S);
});
test('パートの追加・変更・削除', () => {
  const S = mk(); M.addPart(S, 'violin'); M.addPart(S, 'violin'); assert.equal(S.parts[2].name, 'ヴァイオリン 2'); assert.ok(M.changeInst(S, 0, 'piano')); assertFull(M, S);
  M.writeNotes(S, 0, 1, 0, 0, 'c3/1'); assert.equal(M.changeInst(S, 0, 'flute'), false); M.removePart(S, 0); assert.equal(S.parts.length, 2);
});
test('声部 2 は空になると消える', () => {
  const S = mk(), [a] = M.writeNotes(S, 0, 0, 1, 0, 'c4/4'); assertFull(M, S); M.deleteSel(S, [{ id: a }]); assert.equal(S.measures[0].st[S.parts[0].id][0].v.length, 1);
});
test('コードと歌詞', () => {
  assert.equal(M.transposeChord('Cm7/Bb', 1, 2), 'Dm7/C'); assert.equal(M.transposeChord('F#dim', 1, 2), 'G#dim');
  assert.deepEqual([...M.splitLyrics('きゃっと さいた A-ma-zing')].map(x => x.t + (x.h ? '-' : '')), ['きゃっ', 'と', 'さ', 'い', 'た', 'A-', 'ma-', 'zing']);
  const S = mk(), [a] = M.writeNotes(S, 0, 0, 0, 0, 'c5/2~ c5/4 d5/4'); assert.equal(M.pourLyrics(S, a, 0, M.splitLyrics('あい')), 2);
  assert.deepEqual([...M.buildIndex(S).map.values()].filter(o => o.e.ly).map(o => o.e.ly[0].t), ['あ', 'い']);
});
test('見本は正しい長さで、読み直せる。壊れたものは断る', () => {
  const S = M.demoScore(); assertFull(M, S); assert.equal(S.measures.length, 16); assert.equal(S.spans.length, 5); assertFull(M, M.checkScore(M.clone(S)));
  assert.throws(() => M.checkScore({})); const B = M.clone(S); B.measures[3].st[B.parts[0].id][0].v[0].pop(); assert.throws(() => M.checkScore(B));
});
test('でたらめな編集を続けても、小節の長さが壊れない', () => {
  let seed = 7; const R = n => (seed = (seed * 48271) % 2147483647) % n;
  for (const ts of [{ n: 4, d: 4 }, { n: 3, d: 4 }, { n: 6, d: 8 }, { n: 7, d: 8 }]) {
    const S = M.newScore({ insts: ['piano', 'clarinet'], bars: 6, ts });
    for (let k = 0; k < 400; k++) {
      const ix = M.buildIndex(S), L = [...ix.map.values()], o = L[R(L.length)], w = R(9);
      if (w < 4) M.putEvent(S, { ...o, vi: R(2), t: o.t }, { d: [1, 2, 4, 8, 16, 32][R(6)], dots: R(3), n: [{ p: 28 + R(10), a: 0 }] });
      else if (w === 4) M.makeTuplet(S, o.e.id, 2 + R(6)); else if (w === 5) M.setDuration(S, o.e.id, [2, 4, 8, 16][R(4)], R(2));
      else if (w === 6) M.deleteSel(S, [{ id: o.e.id }]); else if (w === 7) { const c = M.copySel(S, L.slice(0, R(8) + 1).map(x => x.e.id)); M.pasteAt(S, c, o.pi, o.si, o.abs); }
      else if (R(10) === 0) M.setTimeSig(S, R(S.measures.length), [{ n: 4, d: 4 }, { n: 3, d: 4 }, { n: 5, d: 8 }][R(3)]);
      try { assertFull(M, S); } catch (e) { e.message += ` (${JSON.stringify(ts)} ${k} 回目 操作 ${w})`; throw e; }
      if (S.measures.length > 40) M.deleteMeasures(S, 20, S.measures.length - 1);
    }
  }
});
test('コピーした音符の中で閉じたスラーと松葉も、貼り付け先に写る', () => {
  const S = mk({ bars: 2 }), ids = M.writeNotes(S, 0, 0, 0, 0, 'c5/4 d5/4 e5/4 f5/4'); M.addSpan(S, 'slur', ids.slice(0, 2)); M.addSpan(S, 'cresc', ids.slice(0, 3)); M.addSpan(S, 'slur', ids.slice(2, 4));
  const r = M.pasteAt(S, M.copySel(S, ids.slice(0, 3)), 0, 0, 4 * M.PPQ), N = S.spans.slice(3);
  assert.equal(JSON.stringify(N.map(s => [s.type, r.ids.indexOf(s.a), r.ids.indexOf(s.b)])), '[["slur",0,1],["cresc",0,2]]'); assert.equal(new Set(S.spans.map(s => s.id)).size, 5);
});
