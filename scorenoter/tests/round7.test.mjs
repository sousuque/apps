// 第 7 回：4 声部・入れ子の連符・段をまたぐ連桁・64 分音符・トレモロ・グリッサンド・和音記号・途中のテンポ・ギター・位置の手直し・隠す段
import test from 'node:test';
import assert from 'node:assert/strict';
import { load, show, assertFull } from './load.mjs';
import { NAMES, random, plain, sort } from './marks.mjs';

const M = load(['10-glyphs.js', '20-model.js', '30-perform.js', '35-song.js', '40-layout.js', '50-render.js', '55-film.js', '60-musicxml.js'], NAMES + ',perform,tickToSec,writeMidi,parseMidi,midiToScore,layoutScore,pageSVG,writeMusicXML,readMusicXML,scoreToSong,songToScore,filmPlan,locate,xAt,bendAt,rnOps,fbOps,fbGroups');
const J = x => JSON.parse(JSON.stringify(x)), near = (a, b, e = 1) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`), mk = (o = {}) => M.newScore({ insts: ['flute'], bars: 4, bpm: 120, ...o }), E = (S, id) => M.buildIndex(S).map.get(id).e;
const finite = L => assert.ok(!/null|NaN|undefined/.test(JSON.stringify(L.pages.map(p => p.items.map(i => i.ops))).replace(/"[^"]*"/g, '')), '数でない値');
const back = S => { const r = M.readMusicXML(M.writeMusicXML(S)); assertFull(M, r.S); return r; };
const firstDiff = (a, b) => { const x = JSON.stringify(a), y = JSON.stringify(b); if (x === y) return ''; let i = 0; while (x[i] === y[i]) i++; return `\n今 ${x.slice(Math.max(0, i - 200), i + 160)}\n元 ${y.slice(Math.max(0, i - 200), i + 160)}`; };

test('でたらめな操作：小節の長さが合い、組版と演奏ができ、作品ファイルを読み直しても同じ', () => {
  const N = +(process.env.FUZZ || 12);
  for (let k = 1; k <= N; k++) {
    let last = ''; const S = random(M, k * 7919, { insts: [['piano', 'guitar', 'violin'], ['piano'], ['drums', 'ebass', 'harp'], ['clarinet', 'ukulele']][k % 4], ts: [{ n: 4, d: 4 }, { n: 3, d: 4 }, { n: 6, d: 8 }][k % 3], check: (S, i, w) => { last = `${k} 曲目 ${i} 回目 操作 ${w}`; try { assertFull(M, S); } catch (e) { e.message += ' ' + last; throw e; } } });
    const U = M.checkScore(J(S)); assert.equal(firstDiff(plain(M, U), plain(M, S)), '', last); for (const o of [{}, { scroll: true }, { parts: [0], concert: true }]) finite(M.layoutScore(U, o)); U.layout.hide = 1; finite(M.layoutScore(U));
    const P = M.perform(U); assert.ok(P.notes.every(n => isFinite(n.t) && n.dur > 0 && n.v > 0 && n.v <= 1 && Number.isInteger(n.m)), '演奏'); M.parseMidi(M.writeMidi(U).buffer);
    /* 楽譜動画と、Melodix への曲 */ const F = M.filmPlan(U, {}); assert.ok(F.runs.every(r => r.p.every(q => isFinite(q[0]) && isFinite(q[1]))) && F.pages.length > 0); const G = M.scoreToSong(U, { tempo: 'map' }); assert.ok(G.parts.every(p => p.notes.every(n => Number.isInteger(n[1]) && n[2] > 0 && Number.isInteger(n[3]) && n[4] > 0 && n[4] < 128)) && (G.tempos || []).every((x, i, A) => x.t > 0 && x.bpm >= 20 && x.bpm <= 300 && (!i || x.t >= A[i - 1].t))); assertFull(M, M.songToScore(G));
  }
});
test('でたらめな楽譜を、MusicXML に書いて読み直しても同じ', () => {
  for (let k = 1; k <= +(process.env.FUZZ || 12); k++) { const S = random(M, k * 104729, { insts: [['piano', 'guitar'], ['violin', 'piano'], ['ebass', 'clarinet']][k % 3] }), { S: U, skipped } = back(S); assert.equal(skipped, 0, k + ' 曲目'); assert.equal(firstDiff(xmlPlain(U), xmlPlain(S)), '', k + ' 曲目'); }
});
/* MusicXML で表せないもの・書き方が変わるものを除く：弦の自動の割り当て、rit. の終わりの速さ、つなぐ相手のないタイ、小節いっぱいの休符の書き方 */
function xmlPlain(S0) {
  const S = J(S0), ix = M.buildIndex(S); for (const k in ix.seq) ix.seq[k].forEach((o, i) => { const z = ix.seq[k][i + 1]; for (const n of o.e.n || []) if (n.t && !(z && z.e.n && z.e.n.some(q => M.midiOf(q) === M.midiOf(n)))) delete n.t; });
  const p = plain(M, S); for (const b of p.bars) for (const st of b.st) for (const c of st) for (const L of c.v) for (const e of L || []) { for (const n of e.n || []) delete n.s; if (e.ar) e.ar.sort(); if (L.length === 1 && e.r && !e.tu) { Object.assign(e, { d: 1, mr: 1 }); delete e.dots; } }
  return sort({ parts: p.parts.map(({ abbr, name, mute, solo, ...q }) => q), bars: p.bars, spans: S.spans.map(({ id, to, a, b, ...s }) => { const f = M.SPAN_FAM[s.type], x = ix.map.get(a), y = ix.map.get(b); /* 段や曲全体にかかる線は、どの声部に付いているかではなく、始まりと終わりの位置で比べる */ return JSON.stringify(f === 'slur' || f === 'join' ? { ...s, a: [x.k, x.i], b: [y.k, y.i] } : { ...s, a: [f === 'tempo' ? 0 : x.pi, f === 'ped' || f === 'tempo' ? 0 : x.si, Math.round(x.abs)], b: Math.round(y.abs + y.dur) }, ['type', 'txt', 'wavy', 'adj', 'a', 'b']); }).sort() });
}
/* 同じ段の、違う和音の符頭・休符が重なっていないか。同じ高さで分け合う符頭は除く */
function clashes(S) {
  const L = M.layoutScore(S), ix = M.buildIndex(S), B = [], out = [], sp = L.sp;
  for (const [id, b] of L.ev) { const e = ix.map.get(id).e; if (e.mr || e.hid) continue; for (const q of e.r ? [{ box: b.box, r: 1 }] : b.heads.filter(h => h.n >= 0)) B.push({ id, st: b.page + '.' + b.sys + '.' + b.st, r: q.r, d: e.d, x0: q.box[0] + .1 * sp, x1: q.box[2] - .1 * sp, y: (q.box[1] + q.box[3]) / 2, h: q.r ? (q.box[3] - q.box[1]) / 2 - .3 * sp : .45 * sp }); }
  const by = {}; for (const b of B) (by[b.st] = by[b.st] || []).push(b);
  for (const k in by) { const A = by[k].sort((a, b) => a.x0 - b.x0); A.forEach((a, i) => { for (let j = i + 1; j < A.length && A[j].x0 < a.x1; j++) { const b = A[j]; if (a.id === b.id || a.r && b.r && a.d === b.d && Math.abs(a.y - b.y) < .01) continue; if (!a.r && !b.r && Math.abs(a.y - b.y) < .01 && Math.abs(a.x0 - b.x0) < .05 * sp) continue; if (Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > .2 * sp && Math.abs(a.y - b.y) < a.h + b.h - .05 * sp) out.push([k, a.id, b.id, +((a.y - b.y) / sp).toFixed(2), a.r ? 'r' : 'n', b.r ? 'r' : 'n']); } }); }
  return out;
}
test('4 つの声部が、同じ拍でどう重なっても、符頭と休符がぶつからない', () => {
  let seed = 31; const R = n => (seed = (seed * 48271) % 2147483647) % n; let n = 0;
  for (let k = 0; k < 40; k++) {
    const S = mk({ insts: ['piano'], bars: 4 }); for (let mi = 0; mi < 4; mi++) for (const vi of [0, 1, 2, 3]) if (vi === 0 || R(4)) { let t = 0; while (t < M.WHOLE) { const d = [2, 4, 4, 8][R(4)], len = M.WHOLE / d; if (t + len > M.WHOLE) continue; const p = [36, 30, 33, 28][vi] + R(6) - 2; M.putEvent(S, { mi, pi: 0, si: 0, vi, t }, R(5) || !t ? { d, n: [{ p, a: R(5) ? 0 : 1 }, ...(R(3) ? [] : [{ p: p + 2, a: 0 }])] } : { d, r: 1, ...(R(2) ? { tx: 'x' } : {}) }); t += len; } }
    for (let i = 0; i < 4; i++) M.tidy(S, i); assertFull(M, S); const c = clashes(S); assert.deepEqual(c, [], `${k} 曲目 ${JSON.stringify(c.slice(0, 3))}\n${[0, 1, 2, 3].map(v => show(M, S, 0, 0, v)).join('\n')}`); n += S.measures.length;
  }
});
test('入れ子の連符：長さ・コピー・やめる・演奏の時刻', () => {
  const S = mk(), [a] = M.writeNotes(S, 0, 0, 0, 0, 'c5/2 d5/2'); M.makeTuplet(S, a, 3); const ev = () => S.measures[0].st[S.parts[0].id][0].v[0]; const b = ev()[1].id; assert.ok(M.makeTuplet(S, b, 5)); const c = ev()[2].id; assert.ok(M.makeTuplet(S, c, 3)); assert.equal(M.makeTuplet(S, ev()[3].id, 3), null, '4 段目は作れない'); assertFull(M, S);
  for (const e of ev()) if (e.r) { delete e.r; e.n = [{ p: 36, a: 0 }]; } const N = M.perform(S).notes.sort((x, y) => x.t - y.t), q = M.PPQ * 2 / 3; near(N[1].t, q); near(N[2].t, q + q / 5); near(N[3].t, q + q / 5 * 4 / 3); near(N[4].t, q + q / 5 * 5 / 3); near(N[5].t, q + q / 5 * 2);
  const clip = M.copySel(S, [ev()[3].id]); assert.equal(clip.items.length, 1); M.pasteAt(S, clip, 0, 0, M.WHOLE); assertFull(M, S); assert.equal(show(M, S).split(' | ')[1].split(' ').slice(0, 9).join(' '), show(M, S).split(' | ')[0].split(' ').slice(0, 9).join(' ')); const L = M.layoutScore(S); finite(L); assert.equal(L.pages[0].items.filter(i => i.cls === 'tuplet').length, 6);
  M.breakTuplet(S, ev()[2].id); assertFull(M, S); assert.ok(!show(M, S).split(' | ')[0].includes('TTT'));
});
test('段をまたぐ連桁：段の間に置く。棒が入る広さを空ける。段の間の音域が近くても遠くても', () => {
  for (const [lo, hi] of [['c2', 'c6'], ['a3', 'e4'], ['c4', 'c4'], ['g4', 'd3']]) { const S = mk({ insts: ['piano'], bars: 1 }), ids = M.writeNotes(S, 0, 1, 0, 0, `${lo}/16 ${hi}/16 ${lo}/16 ${hi}/16 ${lo}/8 ${hi}/8 r/2`); M.setCross(S, [ids[1], ids[3], ids[5]], 0); const L = M.layoutScore(S); finite(L); const y = L.sys[0].ys, E = i => L.ev.get(ids[i]); assert.equal(E(1).st, 0); assert.equal(E(0).st, 1); const top = Math.max(E(1).heads[0].box[3]), bot = Math.min(E(0).heads[0].box[1]); assert.ok(bot - top > 4.5 * L.sp, `${lo} ${hi}: ${(bot - top) / L.sp}`); assert.ok(y[1] - y[0] < 40 * L.sp); }
});
test('トレモロ・グリッサンド・転回ターンの音', () => {
  const S = mk({ insts: ['piano', 'violin', 'flute', 'harp'], bars: 2, key: 1 }), g = [0, 1, 2, 3].map(pi => M.writeNotes(S, pi, 0, 0, 0, 'c5/2 g5/2 | c5/1')); for (const x of g) M.addSpan(S, 'gliss', x.slice(0, 2)); const P = M.perform(S), n = pi => P.notes.filter(x => x.pi === pi && x.t < M.WHOLE / 2 - 1).map(x => x.m).join();
  assert.equal(n(0), '72,74,76,77', 'ピアノは白鍵'); assert.equal(n(3), '72,74,76,78', 'ハープは調の音'); assert.equal(n(2), '72,73,74,75,76,77,78', '管は半音ずつ'); const v = P.notes.find(x => x.pi === 1); near(M.bendAt(v.b, M.WHOLE / 2), 7, .01); assert.equal(n(1), '72');
  const T = mk({ bars: 1 }), t = M.writeNotes(T, 0, 0, 0, 0, 'c5/4 d5/4 e5/2'); M.setTrem(T, [t[0]], 2); E(T, t[1]).ar = ['iturn']; M.setTrem(T, [t[2]], 1); const N = M.perform(T).notes; assert.equal(N.filter(x => x.ids[0] === t[0]).length, 4); assert.equal(N.filter(x => x.ids[0] === t[2]).length, 4); assert.equal(N.filter(x => x.ids[0] === t[1]).map(x => x.m).join(), '72,74,76,74');
  /* MIDI：なめらかなものはピッチベンド。書いて読んでも音の高さは同じ */ const mid = [...M.writeMidi(S)].join(); assert.ok(mid.includes('101,0') && mid.includes('225,')); M.setTrem(T, [t[0], t[1]], 3, true); assert.equal(E(T, t[0]).tp, 1); M.setDuration(T, t[1], 8, 0); assert.ok(!E(T, t[0]).tp, '相手の長さが変わったら、1 つの音符のトレモロに戻る');
});
test('途中のテンポ：時間・MIDI・小節を足す・拍子を変える', () => {
  const S = mk({ bars: 3 }); M.writeNotes(S, 0, 0, 0, 0, 'c5/4 c5/4 c5/4 c5/4 | c5/1 | c5/1'); M.setTempoAt(S, 0, M.PPQ * 2, { bpm: 60.5, d: 4, dots: 0, txt: '' }); const P = M.perform(S); near(M.tickToSec(P, M.PPQ * 2), 1, 1e-9); near(P.secs, 1 + 10 * 60 / 60.5, 1e-6); assert.equal(M.attrs(S)[1].tempo.bpm, 60.5);
  const U = M.midiToScore(M.writeMidi(S), 'x').S; assert.equal(U.measures[0].tps[0].t, M.PPQ * 2); assert.equal(U.measures[0].tps[0].bpm, 60.5); M.insertMeasures(S, 0, 1); assert.ok(!S.measures[0].tps && S.measures[1].tps); M.setTimeSig(S, 0, { n: 3, d: 4 }); const at = M.attrs(S), k = S.measures.findIndex(m => m.tps || m.tempo && m.tempo.bpm === 60.5); near(at[k].abs + (S.measures[k].tps ? S.measures[k].tps[0].t : 0), M.WHOLE + M.PPQ * 2); assertFull(M, S);
  M.deleteMeasures(S, k, k); assert.equal(M.attrs(S)[k].tempo.bpm, 60.5, '消した小節のテンポは、次の小節が引き継ぐ'); assert.ok(!('t' in S.measures[k].tempo)); assert.equal(M.checkScore(J({ ...S, measures: S.measures.map(m => ({ ...m, tps: [{ t: 'x' }, null, { t: 5e9, bpm: 60, d: 4 }] })) })).measures.some(m => m.tps), false);
});
test('ギター：調弦とカポを通しても、弦とフレットと鳴る高さが合う。読めない値は外す', () => {
  for (const inst of ['guitar', 'ebass', 'ukulele']) for (const [name, tun] of M.TUNINGS[inst]) for (const capo of [0, 3]) { const S = mk({ insts: [inst], bars: 2 }); Object.assign(S.parts[0], { tab: 2, tun: [...tun], ...(capo ? { capo } : {}) }); for (let i = 0; i < 8; i++) M.putEvent(S, { mi: i >> 2, pi: 0, si: 0, vi: 0, t: (i % 4) * M.PPQ }, { d: 4, n: [{ p: 20, a: 0 }] }); const ix = M.buildIndex(S), T = M.strOf(S.parts[0]); ix.seq['0.0.0'].forEach((o, i) => { const s = i % tun.length + 1, f = i * 2; assert.ok(M.setFret(S, o, o.e.n[0], s, f)); assert.equal(M.midiOf(o.e.n[0]), tun[s - 1] + capo + f, name); }); const pos = M.tabPos(S, M.buildIndex(S), 0); M.buildIndex(S).seq['0.0.0'].forEach((o, i) => { const q = pos.get(o.e.n[0]); assert.deepEqual([...q], [i % tun.length, i * 2]); assert.equal(T[q[0]] + q[1], M.midiOf(o.e.n[0])); }); finite(M.layoutScore(S)); }
  const S = mk({ insts: ['guitar'], bars: 1 }), [a] = M.writeNotes(S, 0, 0, 0, 0, 'c2/4 e4/4'); S.parts[0].tab = 2; assert.equal(M.unplayable(S, M.buildIndex(S), 0), 1); assert.ok(JSON.stringify(M.layoutScore(S).pages[0].items.map(i => i.ops)).includes('"?"')); S.parts[0].tab = 1; assert.ok(!JSON.stringify(M.layoutScore(S).pages[0].items.map(i => i.ops)).includes('"?"')); const B = J(S); Object.assign(B.parts[0], { tun: [1, 'x'], capo: 99, tab: 7, pan: 5 }); E(B, a).tr = 9; E(B, a).adj = { dy: 'x', x: 1e9 }; E(B, a).n[0].bd = { a: 'z' }; const C = M.checkScore(B); assert.deepEqual([C.parts[0].tun, C.parts[0].capo, C.parts[0].tab, C.parts[0].pan], [undefined, undefined, 1, 1]); assert.ok(!E(C, a).tr && !E(C, a).n[0].bd && E(C, a).adj.x === 30);
});
test('ほかのソフトの MusicXML：声部 1〜4 と 5〜8、段をまたぐ音、五線の下の TAB、入れ子の連符、トレモロ、和音記号', () => {
  const N = (s, o, d, v, t, x = '', y = '') => `<note><pitch><step>${s}</step><octave>${o}</octave></pitch><duration>${d}</duration><voice>${v}</voice><type>${t}</type>${x}</note>${y}`, bk = d => `<backup><duration>${d}</duration></backup>`, st = n => `<staff>${n}</staff>`, tm = (a, n) => `<time-modification><actual-notes>${a}</actual-notes><normal-notes>${n}</normal-notes></time-modification>`;
  const head = (parts, body) => `<?xml version="1.0"?><score-partwise version="4.0"><identification><encoding><software>MuseScore 4.4</software></encoding></identification><part-list>${parts}</part-list>${body}</score-partwise>`;
  const x = head('<score-part id="P1"><part-name>Piano</part-name></score-part>', `<part id="P1"><measure number="1"><attributes><divisions>72</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>
    ${N('E', 5, 144, 1, 'half', st(1))}${N('G', 5, 144, 1, 'half', st(1))}${bk(288)}${N('C', 5, 288, 2, 'whole', st(1))}${bk(288)}${N('A', 4, 288, 3, 'whole', st(1))}${bk(288)}${N('F', 4, 288, 4, 'whole', st(1))}${bk(288)}
    ${N('C', 3, 36, 5, 'eighth', st(2))}${N('G', 3, 36, 5, 'eighth', st(2))}${N('E', 4, 36, 5, 'eighth', st(1))}${N('G', 4, 36, 5, 'eighth', st(1))}${N('C', 3, 144, 5, 'half', st(2))}</measure>
    <measure number="2"><harmony><function>V7</function><kind>dominant</kind></harmony>${N('C', 5, 72, 1, 'half', tm(2, 1) + st(1) + '<notations><ornaments><tremolo type="start">3</tremolo></ornaments></notations>')}${N('E', 5, 72, 1, 'half', tm(2, 1) + st(1) + '<notations><ornaments><tremolo type="stop">3</tremolo></ornaments></notations>')}
    ${N('C', 5, 48, 1, 'quarter', tm(3, 2) + st(1) + '<notations><tuplet type="start" number="1"><tuplet-actual><tuplet-number>3</tuplet-number><tuplet-type>quarter</tuplet-type></tuplet-actual><tuplet-normal><tuplet-number>2</tuplet-number><tuplet-type>quarter</tuplet-type></tuplet-normal></tuplet></notations>')}${N('D', 5, 16, 1, 'eighth', tm(9, 4) + st(1) + '<notations><tuplet type="start" number="2"><tuplet-actual><tuplet-number>3</tuplet-number><tuplet-type>eighth</tuplet-type></tuplet-actual><tuplet-normal><tuplet-number>2</tuplet-number><tuplet-type>eighth</tuplet-type></tuplet-normal></tuplet></notations>')}${N('E', 5, 16, 1, 'eighth', tm(9, 4) + st(1))}${N('F', 5, 16, 1, 'eighth', tm(9, 4) + st(1) + '<notations><tuplet type="stop" number="2"/></notations>')}${N('G', 5, 48, 1, 'quarter', tm(3, 2) + st(1) + '<notations><tuplet type="stop" number="1"/></notations>')}</measure></part>`);
  const { S, skipped } = M.readMusicXML(x); assertFull(M, S); assert.equal(skipped, 0); assert.deepEqual([0, 1, 2, 3].map(v => show(M, S, 0, 0, v).split(' | ')[0]), ['e5/2 g5/2', 'c5/1', 'a4/1', 'f4/1']); assert.equal(show(M, S, 0, 1).split(' | ')[0], 'c3/8 g3/8 e4/8 g4/8 c3/2'); const L5 = S.measures[0].st[S.parts[0].id][1].v[0]; assert.deepEqual(J(L5.map(e => e.xs || 0)), [0, 0, 1, 1, 0]);
  assert.equal(show(M, S).split(' | ')[1], 'c5/4 e5/4 c5/4T d5/8TT e5/8TT f5/8TT g5/4T'); const L1 = S.measures[1].st[S.parts[0].id][0].v[0]; assert.equal([L1[0].tr, L1[0].tp, L1[0].rn].join(), '3,1,V7'); finite(M.layoutScore(S));
  const g = head('<score-part id="P1"><part-name>Guitar</part-name></score-part>', `<part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line><clef-octave-change>-1</clef-octave-change></clef><clef number="2"><sign>TAB</sign><line>5</line></clef><staff-details number="2"><staff-lines>6</staff-lines>${[['D', 2], ['A', 2], ['D', 3], ['G', 3], ['A', 3], ['D', 4]].map(([s, o], i) => `<staff-tuning line="${i + 1}"><tuning-step>${s}</tuning-step><tuning-octave>${o}</tuning-octave></staff-tuning>`).join('')}<capo>2</capo></staff-details></attributes>${N('E', 4, 4, 1, 'whole', st(1))}${bk(4)}${N('E', 4, 4, 5, 'whole', st(2) + '<notations><technical><string>1</string><fret>0</fret></technical></notations>')}</measure></part>`), G = M.readMusicXML(g); assertFull(M, G.S); const P = G.S.parts[0]; assert.equal([P.inst, P.staves, P.tab, P.capo, P.tun.join('-')].join('|'), 'guitar|1|1|2|62-57-55-50-45-38'); assert.equal(M.perform(G.S).notes.length, 1); assert.deepEqual([...M.tabPos(G.S, M.buildIndex(G.S), 0).values()].map(q => [...q]), [[0, 0]]);
});
test('MusicXML の往復：まるごと段をまたぐ声部、段をまたぐペダル、音のない TAB', () => {
  const S = mk({ insts: ['piano'], bars: 1 }), v = (S, si, vi) => show(M, S, 0, si, vi); M.writeNotes(S, 0, 0, 0, 0, 'c5/1'); const lo = M.writeNotes(S, 0, 1, 0, 0, 'c3/4 d3/4 e3/4 f3/4'), x = M.writeNotes(S, 0, 0, 1, 0, 'g3/2 a3/2'); M.setCross(S, x, 1);
  const { S: U, skipped } = back(S); assert.equal(skipped, 0); assert.deepEqual([v(U, 0, 0), v(U, 0, 1), v(U, 1, 0)], ['c5/1', 'g3/2 a3/2', 'c3/4 d3/4 e3/4 f3/4']); assert.deepEqual(J(U.measures[0].st[U.parts[0].id][0].v[1].map(e => e.xs)), [1, 1]); assert.equal(U.measures[0].st[U.parts[0].id][1].v.length, 1);
  /* 1 本目は上の段から下の段まで、2 本目は上の段だけ。ファイルでは、2 本目の始まりが 1 本目の終わりより先に出てくる */ const P = mk({ insts: ['piano'], bars: 2 }), a = M.writeNotes(P, 0, 0, 0, 0, 'c5/4 r/4 d5/4 e5/4 | c5/1'), b = M.writeNotes(P, 0, 1, 0, 0, 'r/4 c3/4 d3/2 | c3/1'); assert.ok(a.length && lo.length); M.addSpan(P, 'ped', [a[0], b[1]]); M.addSpan(P, 'ped', [a[2], a[3]]); M.addSpan(P, 'ped', [a[4], b[3]]); assert.equal(P.spans.length, 3); assert.equal(firstDiff(xmlPlain(back(P).S), xmlPlain(P)), '');
  for (const o of [{ tab: 1 }, { tab: 1, tun: [...M.TUNINGS.guitar[1][1]], capo: 2 }, { tun: [...M.TUNINGS.guitar[1][1]] }]) { const G = mk({ insts: ['guitar'], bars: 1 }); Object.assign(G.parts[0], o); assert.equal(firstDiff(xmlPlain(back(G).S), xmlPlain(G)), ''); }
});
test('MusicXML の往復：ドラムが先頭のパートでも、調号と転調が残る', () => {
  const S = mk({ insts: ['drums', 'clarinet', 'piano'], bars: 3, key: 2 }); S.measures[1].key = -3; M.writeNotes(S, 1, 0, 0, 0, 'f4/1 | b4/1'); const { S: U, skipped } = back(S); assert.equal(skipped, 0); assert.deepEqual(J(U.measures.map(m => m.key ?? null)), [2, -3, null]); assert.equal(firstDiff(xmlPlain(U), xmlPlain(S)), '');
  const D = mk({ insts: ['drums'], bars: 1 }); assert.equal(back(D).S.measures[0].key, 0);
});
test('6 個を 5 個ぶんの長さにした連符をやめると、タイでつないで小節を埋める。1 段の楽器に貼ると、段またぎの印は外れる', () => {
  const S = mk({ bars: 1 }); M.writeNotes(S, 0, 0, 0, 0, 'r/1'); const L = S.measures[0].st[S.parts[0].id][0], tu = { i: 900, n: 6, m: 5, d: 8 }; L.v[0] = [...Array.from({ length: 6 }, (_, i) => ({ id: 901 + i, d: 8, n: [{ p: 35, a: 0 }], tu })), { id: 910, d: 4, dots: 1, r: 1 }]; S.nid = 1000; assertFull(M, S); M.breakTuplet(S, 903); assertFull(M, S); assert.equal(show(M, S), 'c5/2~ c5/8 r/4.'); M.checkScore(J(S));
  const P = mk({ insts: ['piano', 'flute'], bars: 1 }), a = M.writeNotes(P, 0, 0, 0, 0, 'c5/4 d5/4 r/2'); M.makeTuplet(P, a[1], 3); M.setCross(P, a, 1); const all = M.buildIndex(P).seq['0.0.0'].map(o => o.e.id), c = M.copySel(P, all), xs = pi => P.measures[0].st[P.parts[pi].id][0].v[0].filter(e => e.xs).length; M.pasteAt(P, c, 1, 0, 0); assert.equal(xs(0), 2); assert.equal(xs(1), 0);
});
/* 壊れた値を混ぜる元の楽譜 */
const BASES = [1, 2, 3].map(k => J(random(M, k * 31337, { insts: [['piano', 'guitar'], ['violin', 'ebass'], ['piano', 'ukulele']][k - 1], steps: 160, bars: 4 })));
test('壊れた値の混ざった作品ファイル：断るか、直して開く。開いたものは組版・演奏・書き出しができる', () => {
  const KEYS = new Set(['up', 'tps', 'tr', 'tp', 'xs', 'rn', 'fb', 'adj', 'bd', 'hm', 'x', 'tab', 'tun', 'capo', 'pan', 'hide', 'wavy', 'p']), BAD = [null, -5, 'x', 1e9, {}, [], 0, .5, true, [null], NaN]; let seed = 99; const R = n => (seed = (seed * 48271) % 2147483647) % n; let open = 0, no = 0; const fails = [];
  for (let k = 0; k < 220; k++) {
    const S = J(BASES[k % BASES.length]), spots = []; const walk = (o, path) => { if (!o || typeof o !== 'object') return; for (const q of Object.keys(o)) { if (KEYS.has(q) && !(path.length < 3 && q === 'v')) spots.push([o, q, path.concat(q).join('.')]); walk(o[q], path.concat(q)); } }; walk(S, []); const did = []; for (let j = 1 + R(2); j--;) { const [o, q, p] = spots[R(spots.length)], b = BAD[R(BAD.length)]; o[q] = b; did.push(p + '=' + JSON.stringify(b)); }
    let U; try { U = M.checkScore(J(S)); } catch (e) { no++; if (!/format/.test(e.message)) fails.push(['断る理由', e.message.slice(0, 60), did.join()]); continue; } open++;
    try { assertFull(M, U); finite(M.layoutScore(U)); M.perform(U); M.writeMidi(U); M.readMusicXML(M.writeMusicXML(U)); } catch (e) { fails.push([e.message.slice(0, 70), did.join()]); }
  }
  assert.deepEqual(fails, []); assert.ok(open > 40, `${open} 開いた ${no} 断った`);
});
