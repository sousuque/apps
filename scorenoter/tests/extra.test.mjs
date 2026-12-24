// 前打音・8va・ペダル・速さの変化・ドラム譜・TAB 譜・運指・長休符
import test from 'node:test';
import assert from 'node:assert/strict';
import { load, show, assertFull } from './load.mjs';

const M = load(['10-glyphs.js', '20-model.js', '30-perform.js', '35-song.js', '40-layout.js', '50-render.js', '60-musicxml.js'], 'newScore,writeNotes,attrs,evTicks,perform,PPQ,WHOLE,INST,buildIndex,addSpan,addGrace,deleteSel,movePitch,setAlter,copySel,pasteAt,checkScore,clone,tabPos,TABS,DRUM,DRUM_POS,drumInfo,drumFromMidi,noteMidi,midiOf,layoutScore,xAt,locate,writeMusicXML,readMusicXML,writeMidi,midiToScore,parseMidi,scoreToSong,tickToSec,addInterval,prune,setDuration,octOf,changeInst,putEvent');
const mk = (o = {}) => M.newScore({ insts: ['flute'], bars: 4, bpm: 120, ...o }), near = (a, b, e = 1) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`), E = (S, id) => M.buildIndex(S).map.get(id).e;
const back = S => { const r = M.readMusicXML(M.writeMusicXML(S)); assertFull(M, r.S); return r; };
const finite = L => assert.ok(!/null|NaN|undefined/.test(JSON.stringify(L.pages.map(p => p.items.map(i => i.ops))).replace(/"[^"]*"/g, '')), '数でない値');

test('前打音：足す・増やす・動かす・消す', () => {
  const S = mk(), [a, b] = M.writeNotes(S, 0, 0, 0, 0, 'c5/4 d5/4');
  let r = M.addGrace(S, [{ id: a }], true); assert.deepEqual({ ...r }, { id: a, n: -1 }); assert.equal(E(S, a).gr.length, 1); assert.equal(E(S, a).gs, 1); assert.equal(E(S, a).gr[0].p, 36);
  M.movePitch(S, [{ id: a, n: -1 }], 'dia', 1); assert.equal(E(S, a).gr[0].p, 37); assert.equal(E(S, a).n[0].p, 35);
  r = M.addGrace(S, [{ id: a, n: -1 }], true); assert.equal(r.n, -2); assert.equal(E(S, a).gr.length, 2); M.movePitch(S, [{ id: a }], 'oct', 1); assert.equal(E(S, a).gr[0].p, 44); assert.equal(E(S, a).n[0].p, 42);
  M.setAlter(S, [{ id: a, n: -2 }], 1); assert.equal(E(S, a).gr[1].a, 1); M.setDuration(S, a, 8, 0); assert.equal(E(S, a).gr.length, 2);
  M.deleteSel(S, [{ id: a, n: -1 }]); assert.equal(E(S, a).gr.length, 1); assert.ok(E(S, a).n); M.deleteSel(S, [{ id: a }]); assert.ok(E(S, a).r && !E(S, a).gr && !E(S, a).gs);
  M.addGrace(S, [{ id: b }], false); assert.ok(!E(S, b).gs); M.addGrace(S, [{ id: b }], true); assert.equal(E(S, b).gs, 1); M.addGrace(S, [{ id: b }], true); assert.ok(!E(S, b).gr); assertFull(M, S);
});
test('前打音：演奏と組版', () => {
  const S = mk(), [a, b] = M.writeNotes(S, 0, 0, 0, 0, 'c5/4 d5/2'); M.addGrace(S, [{ id: a }], true); M.addGrace(S, [{ id: b }], false);
  const N = M.perform(S).notes; assert.equal(N.length, 4); assert.deepEqual([...N.map(n => n.m)], [74, 72, 76, 74]); near(N[1].t, M.PPQ / 8); near(N[3].t, M.PPQ * 2); near(N[2].dur, M.PPQ);
  M.addGrace(S, [{ id: a, n: -1 }], true); M.setAlter(S, [{ id: a, n: -1 }], 1); const L = M.layoutScore(S); finite(L); const h = L.ev.get(a).heads; assert.deepEqual([...h.map(x => x.n)].sort((x, y) => x - y), [-2, -1, 0]); const x = n => h.find(q => q.n === n).box[0]; assert.ok(x(-1) < x(-2) && x(-2) < x(0));
});
test('8va は書く位置だけを変える', () => {
  const S = mk(), ids = M.writeNotes(S, 0, 0, 0, 0, 'c5/4 c7/4 d7/4 e7/4 | c5/1'), y = (L, id) => L.ev.get(id).heads[0].box[1], P0 = M.perform(S).notes.map(n => n.m), L0 = M.layoutScore(S);
  M.addSpan(S, '8va', ids.slice(1, 4)); const L1 = M.layoutScore(S); finite(L1); near(y(L1, ids[1]) - L1.sys[0].ys[0] - (y(L0, ids[1]) - L0.sys[0].ys[0]), 3.5 * L1.sp, .01); near(y(L1, ids[0]) - L1.sys[0].ys[0], y(L0, ids[0]) - L0.sys[0].ys[0], .01);
  assert.deepEqual([...M.perform(S).notes.map(n => n.m)], [...P0]); const ix = M.buildIndex(S); assert.equal(M.octOf(ix, 0, 0, M.PPQ), 7); assert.equal(M.octOf(ix, 0, 0, 0), 0); assert.equal(M.octOf(ix, 0, 0, M.WHOLE), 0);
  M.addSpan(S, '8va', [ids[2]]); assert.equal(S.spans.length, 0); M.addSpan(S, '8vb', ids.slice(0, 2)); M.addSpan(S, '15ma', ids.slice(1, 3)); assert.deepEqual([...S.spans.map(s => s.type)], ['15ma']);
  const c = M.copySel(S, ids.slice(0, 4)); M.pasteAt(S, c, 0, 0, M.WHOLE * 2); assert.equal(S.spans.length, 2); finite(M.layoutScore(S));
});
test('ペダル：離すまで響き、同じ音が鳴ると止まる。MIDI にも入る', () => {
  const S = mk({ insts: ['piano'] }), a = M.writeNotes(S, 0, 0, 0, 0, 'c5/8 e5/8 c5/8 r/8 r/2 | g5/4'), b = M.writeNotes(S, 0, 1, 0, 0, 'c3/2 r/2'); M.addSpan(S, 'ped', [a[0], b[1]]); assert.equal(S.spans.length, 1);
  const N = M.perform(S).notes, q = (m, i = 0) => N.filter(n => n.m === m)[i]; near(q(72).sus, M.PPQ); near(q(76).sus, M.WHOLE); near(q(72, 1).sus, M.WHOLE); near(q(48).sus, M.WHOLE); assert.ok(!q(79).sus);
  const mid = [...M.writeMidi(S)].join(); assert.ok(mid.includes('176,64,127') && mid.includes('176,64,0')); finite(M.layoutScore(S));
  S.measures[0].re = 2; assert.equal(M.perform(S).peds.length, 2);
});
test('rit. と accel.：だんだん変わり、過ぎると戻る', () => {
  const S = mk(), ids = M.writeNotes(S, 0, 0, 0, 0, 'c5/4 c5/4 c5/4 c5/4 | c5/4 c5/4 c5/4 c5/4 | c5/1 | c5/1'), P0 = M.perform(S); near(P0.secs, 8, 1e-6); M.addSpan(S, 'rit', ids.slice(4, 8)); S.spans[0].to = .5;
  const P = M.perform(S), at = i => M.tickToSec(P, i * M.PPQ); near(at(4), 2, 1e-6); const d = [4, 5, 6, 7, 8].map(i => at(i + 1) - at(i)); assert.ok(d[0] > .5 && d[1] > d[0] && d[2] > d[1] && d[3] > d[2] && d[3] < 1); near(d[4], .5, 1e-6); near(at(8) - at(4), 4 * .5 * 2 * Math.LN2, .02);
  M.addSpan(S, 'accel', ids.slice(4, 8)); assert.deepEqual([...S.spans.map(s => s.type)], ['accel']); assert.ok(M.perform(S).secs < 8); const L = M.layoutScore(S); finite(L); const T = JSON.stringify(L.pages[0].items.map(i => i.ops)); assert.ok(T.includes('accel.') && T.includes('a tempo'));
  S.measures[2].tempo = { bpm: 90, d: 4, dots: 0, txt: '' }; assert.ok(!JSON.stringify(M.layoutScore(S).pages[0].items.map(i => i.ops)).includes('a tempo'));
});
test('ドラム譜：位置と楽器、鳴る番号、動かす', () => {
  const S = mk({ insts: ['drums'], key: 2 }); const id = M.putEvent(S, { mi: 0, pi: 0, si: 0, vi: 0, t: 0 }, { d: 8, n: [{ p: 31, a: 0 }, { p: 39, a: 0 }] }).id;
  assert.deepEqual([...M.perform(S).notes.map(n => n.m)].sort(), [36, 42]); M.movePitch(S, [{ id, n: 1 }], 'semi', 1); assert.equal(M.drumInfo(E(S, id).n[1])[0], 46); M.movePitch(S, [{ id, n: 0 }], 'dia', 1); assert.equal(E(S, id).n[0].p, 33);
  M.addInterval(S, [{ id, n: 0 }], 2); assert.ok(E(S, id).n.every(n => M.DRUM_POS.includes(n.p))); const L = M.layoutScore(S); finite(L); assert.equal(L.cells[0][0].T.key, 0);
  for (const p of M.DRUM_POS) for (const [i, d] of M.DRUM[p].entries()) assert.deepEqual({ ...M.drumFromMidi(d[0]) }, { p, a: i }); assert.equal(M.drumFromMidi(60), null); assert.equal(M.drumFromMidi(35).p, 31);
});
test('ドラム譜：MIDI と MusicXML で往復、Melodix には印を付けて渡す', () => {
  const S = mk({ insts: ['flute', 'drums'], bars: 1 }); M.writeNotes(S, 0, 0, 0, 0, 'c5/1'); for (let i = 0; i < 8; i++) M.putEvent(S, { mi: 0, pi: 1, si: 0, vi: 0, t: i * M.PPQ / 2 }, { d: 8, n: [{ p: 39, a: i === 7 ? 1 : 0 }, ...(i % 4 === 0 ? [{ p: 31, a: 0 }] : i % 4 === 2 ? [{ p: 35, a: 0 }] : [])].sort((a, b) => a.p - b.p) });
  const want = [...M.perform(S).notes.filter(n => n.pi === 1).map(n => n.t + ':' + n.m)].sort(), same = (U, l) => { assertFull(M, U); assert.equal(U.parts[1].inst, 'drums', l); assert.deepEqual([...M.perform(U).notes.filter(n => n.pi === 1).map(n => n.t + ':' + n.m)].sort(), want, l); };
  const m = M.midiToScore(M.writeMidi(S), 'x'); assert.equal(m.skipped, 0); same(m.S, 'MIDI'); const x = back(S); assert.equal(x.skipped, 0); same(x.S, 'XML'); assert.ok(M.writeMusicXML(S).includes('<notehead>x</notehead>'));
  const o = M.scoreToSong(S); assert.equal(o.parts[1].drum, 1); assert.ok(!o.parts[0].drum); assert.ok(o.parts[1].notes.some(n => n[3] === 38));
  /* ドラムだけの MIDI も開ける */ const D = mk({ insts: ['drums'], bars: 1 }); M.putEvent(D, { mi: 0, pi: 0, si: 0, vi: 0, t: 0 }, { d: 4, n: [{ p: 35, a: 0 }] }); assert.equal(M.midiToScore(M.writeMidi(D), 'x').S.parts[0].inst, 'drums');
});
test('TAB 譜：弦とフレット。選んだ弦を使い、無理な形にしない', () => {
  const S = mk({ insts: ['guitar'] }), ids = M.writeNotes(S, 0, 0, 0, 0, 'e4/4 e2+b2+e3+g3+b3+e4/4 c3+e3+g3+c4+e4/4 g4/4 | f2/4 c2/4'); S.parts[0].tab = 1; const pos = () => M.tabPos(S, M.buildIndex(S), 0), of = id => E(S, id).n.map(n => (pos().get(n) || ['-', '-']).join('/'));
  assert.deepEqual([...of(ids[0])], ['0/0']); assert.deepEqual([...of(ids[1])], ['5/0', '4/2', '3/2', '2/0', '1/0', '0/0']); assert.deepEqual([...of(ids[2])], ['4/3', '3/2', '2/0', '1/1', '0/0']); assert.deepEqual([...of(ids[4])], ['5/1']); assert.deepEqual([...of(ids[5])], ['-/-']);
  E(S, ids[0]).n[0].s = 2; assert.deepEqual([...of(ids[0])], ['1/5']); const L = M.layoutScore(S); finite(L); assert.equal(L.F.length, 2); assert.ok(L.F[1].tab); assert.equal(L.ev.get(ids[1]).heads.length, 12); assert.ok(L.sys[0].ys[1] > L.sys[0].ys[0] + 6 * L.sp);
  const x = back(S); assert.equal(x.S.parts[0].tab, 1); M.changeInst(S, 0, 'flute'); assert.ok(!S.parts[0].tab); finite(M.layoutScore(S));
  const B = mk({ insts: ['ebass', 'piano'] }); B.parts[0].tab = 1; finite(M.layoutScore(B)); finite(M.layoutScore(B, { parts: [0], scroll: true }));
});
test('長休符：続く休みをまとめ、記号のある所で分ける', () => {
  const S = mk({ insts: ['flute', 'piano'], bars: 20 }); M.writeNotes(S, 0, 0, 0, 0, 'c5/1'); M.writeNotes(S, 1, 0, 0, 0, 'c5/1 | c5/1'); S.measures[9].reh = 'A'; const txt = L => JSON.stringify(L.pages.map(p => p.items.map(i => i.ops)));
  const full = M.layoutScore(S), part = M.layoutScore(S, { parts: [0] }); finite(part); assert.ok(part.sys.length < full.sys.length); const b = part.sys.flatMap(s => s.bars); assert.equal(b.length, 20); assert.ok(b.every((q, i) => !i || part.sys.length > 1 || q.x0 >= b[i - 1].x0));
  assert.ok(txt(part).includes('"ts8"') && txt(part).includes('"ts1"')); for (let i = 0; i < 20; i++) assert.ok(M.xAt(part, i, 0)); S.layout.mrest = 0; assert.ok(M.layoutScore(S, { parts: [0] }).sys.length >= part.sys.length); S.layout.mrest = 2; finite(M.layoutScore(S)); assert.ok(M.layoutScore(S).sys.length < full.sys.length);
  const q = part.sys.find(s => s.bars.some(b => b.mi === 5)), m = q.bars.find(b => b.mi === 5); assert.equal(M.locate(part, q.page, (m.x0 + m.x1) / 2, q.ys[0] + 2 * part.sp).mi, 5);
});
test('MusicXML で往復：前打音・運指・8va・ペダル・rit.', () => {
  const S = mk({ insts: ['piano'] }), ids = M.writeNotes(S, 0, 0, 0, 0, 'c5/4 d5/4 e5/4 f5/4 | g5/1 | c5/1'), b = M.writeNotes(S, 0, 1, 0, 0, 'c3/1 | c3/1'); M.addGrace(S, [{ id: ids[1] }], true); M.addGrace(S, [{ id: ids[1], n: -1 }], true); E(S, ids[0]).n[0].fg = '3'; M.addSpan(S, '8vb', [b[0]]); M.addSpan(S, '8va', ids.slice(0, 2)); M.addSpan(S, 'ped', [ids[0], b[1]]); M.addSpan(S, 'rit', ids.slice(3, 5)); S.spans.at(-1).txt = 'rall.';
  const { S: U, skipped } = back(S); assert.equal(skipped, 0); const sum = S => [...S.spans.map(s => { const m = M.buildIndex(S).map, a = m.get(s.a), b = m.get(s.b); return [s.type, a.si, a.abs, b.abs, s.txt || ''].join(); })].sort(); assert.deepEqual(sum(U), sum(S)); const e = M.buildIndex(U).seq['0.0.0']; assert.equal(e[0].e.n[0].fg, '3'); assert.equal(e[1].e.gr.length, 2); assert.equal(e[1].e.gs, 1); finite(M.layoutScore(U));
});
test('古い楽譜も、手で直したファイルも読める', () => {
  const S = mk(), [a] = M.writeNotes(S, 0, 0, 0, 0, 'c5/4'); E(S, a).gr = [{ p: 'x' }]; S.spans.push({ id: 99, type: 'nazo', a, b: a }, { id: 98, type: 'rit', a, b: a }); S.parts[0].tab = 1; const U = M.checkScore(M.clone(S)); assert.ok(!E(U, a).gr); assert.deepEqual([...U.spans.map(s => s.type + s.to)], ['rit0.7']); assert.ok(!U.parts[0].tab); finite(M.layoutScore(U)); delete S.layout.mrest; assert.equal(M.checkScore(S).layout.mrest, 1);
});
