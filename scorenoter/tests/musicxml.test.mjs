import test from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { load, show, assertFull } from './load.mjs';

const M = load(['10-glyphs.js', '20-model.js', '30-perform.js', '40-layout.js', '50-render.js', '60-musicxml.js'], 'newScore,writeNotes,demoScore,writeMusicXML,readMusicXML,readMXL,parseXML,buildIndex,makeTuplet,addSpan,setBarAttr,setTimeSig,attrs,evTicks,TEMPLATES,dispTr,INST');
const back = S => { const r = M.readMusicXML(M.writeMusicXML(S)); assertFull(M, r.S); return r; };

test('見本を書いて読むと同じになる', () => {
  const S = M.demoScore(), { S: U, skipped } = back(S); assert.equal(skipped, 0);
  for (const si of [0, 1]) assert.equal(show(M, U, 0, si), show(M, S, 0, si)); assert.equal(U.title, S.title); assert.equal(U.subtitle, S.subtitle); assert.equal(U.composer, S.composer);
  assert.equal(U.measures[0].rs, true); assert.equal(U.measures[15].re, 2); assert.equal(U.measures[8].reh, 'A'); assert.equal(U.measures[0].tempo.txt, 'Moderato'); assert.equal(U.spans.length, 5);
});
test('移調楽器・連符・和音・声部・歌詞・コード・記号が保たれる', () => {
  const S = M.newScore({ insts: ['clarinet', 'asax', 'cbass', 'voice', 'piano'], bars: 6, key: -3 }), ids = M.writeNotes(S, 0, 0, 0, 0, 'e5/4 f5+a5/4~ f5+a5/2 | b4/8. f#5/16 g5/2.'); M.writeNotes(S, 1, 0, 0, 0, 'g4/1'); M.writeNotes(S, 2, 0, 0, 0, 'e2/1'); M.writeNotes(S, 4, 0, 0, 0, 'c5/2 d5/2'); M.writeNotes(S, 4, 0, 1, 0, 'c4/4 d4/2.'); M.writeNotes(S, 4, 1, 0, 0, 'c3/1');
  const v = M.writeNotes(S, 3, 0, 0, 0, 'c5/4 d5/4 e5/2'), E = i => M.buildIndex(S).map.get(i).e; M.makeTuplet(S, ids[0], 3);
  Object.assign(E(v[0]), { ly: [{ t: 'A', h: 1 }, { t: '<さ&' }], ch: 'Cm7/Bb', dy: 'fp', tx: 'dolce', ar: ['stacc', 'fermata', 'trill'] }); E(v[1]).ly = [{ t: 'men' }]; M.addSpan(S, 'dim', v.slice(0, 2)); M.addSpan(S, 'slur', v);
  M.setBarAttr(S, 3, 'key', 2); M.setTimeSig(S, 4, { n: 3, d: 8 }); Object.assign(S.measures[2], { vo: [1], re: 2 }); S.measures[3].vo = [2]; S.measures[3].jump = 'dcfine'; S.measures[1].mark = 'fine'; S.measures[4].st[S.parts[4].id][1].clef = 'G';
  const { S: U, skipped } = back(S); assert.equal(skipped, 0); assert.equal(U.parts.map(p => p.inst).join(), S.parts.map(p => p.inst).join());
  S.parts.forEach((p, pi) => { for (let si = 0; si < p.staves; si++) for (const vi of [0, 1]) assert.equal(show(M, U, pi, si, vi), show(M, S, pi, si, vi), p.inst + si + vi); });
  const u = M.buildIndex(U).seq['3.0.0'][0].e; assert.equal(JSON.stringify(u.ly), JSON.stringify(E(v[0]).ly)); assert.equal(u.ch, 'Cm7/Bb'); assert.equal(u.dy, 'fp'); assert.equal(u.tx, 'dolce'); assert.equal(u.ar.length, 3);
  assert.equal(U.measures[3].key, 2); assert.equal(U.measures[4].ts.d, 8); assert.deepEqual([...U.measures[2].vo], [1]); assert.equal(U.measures[2].re, 2); assert.deepEqual([...U.measures[3].vo], [2]); assert.equal(U.measures[3].jump, 'dcfine'); assert.equal(U.measures[4].st[U.parts[4].id][1].clef, 'G'); assert.equal(U.spans.length, 2);
});
test('弱起とすべてのひな形', () => {
  const S = M.newScore({ insts: ['flute'], bars: 3, pickup: { n: 1, d: 4 } }); M.writeNotes(S, 0, 0, 0, 0, 'g4/4 | c5/1'); const { S: U } = back(S); assert.equal(show(M, U), show(M, S)); assert.equal(M.attrs(U)[0].num, 0);
  for (const [, insts] of M.TEMPLATES) { const { S: V } = back(M.newScore({ insts, bars: 2 })); assert.equal(V.parts.map(p => p.inst).join(), insts.join()); }
});
test('ほかのソフトの書き方（divisions、前打音、3 声部め、DOCTYPE）', () => {
  const note = (s, d, x = '') => `<note><pitch><step>${s}</step><octave>4</octave></pitch><duration>${d}</duration>${x}</note>`;
  const r = M.readMusicXML(`<?xml version="1.0"?><!DOCTYPE score-partwise PUBLIC "x" "y"><!-- c --><score-partwise><part-list><score-part id='P1'><part-name>Flute</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>2</divisions><key><fifths>1</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes><note><grace/><pitch><step>A</step><octave>4</octave></pitch></note>${note('G', 4, '<voice>1</voice><type>half</type>')}${note('A', 3)}${note('B', 1)}</measure></part></score-partwise>`);
  assertFull(M, r.S); assert.equal(show(M, r.S), 'g4/2 a4/4. b4/8'); assert.equal(r.skipped, 0); assert.equal(M.buildIndex(r.S).seq['0.0.0'][0].e.gr[0].p, 33); assert.equal(r.S.parts[0].inst, 'flute');
  assert.throws(() => M.readMusicXML('<a><b></a>')); assert.throws(() => M.readMusicXML('こんにちは')); assert.throws(() => M.readMusicXML('<score-timewise/>'));
});
test('.mxl を読める', async () => {
  const x = Buffer.from(M.writeMusicXML(M.demoScore())), z = zlib.deflateRawSync(x), name = Buffer.from('score.musicxml'), h = Buffer.alloc(30), c = Buffer.alloc(46), e = Buffer.alloc(22);
  h.writeUInt32LE(0x04034b50); h.writeUInt16LE(8, 8); h.writeUInt16LE(name.length, 26); c.writeUInt32LE(0x02014b50); c.writeUInt16LE(8, 10); c.writeUInt32LE(z.length, 20); c.writeUInt16LE(name.length, 28); e.writeUInt32LE(0x06054b50); e.writeUInt16LE(1, 10); e.writeUInt32LE(30 + name.length + z.length, 16);
  const zip = Buffer.concat([h, name, z, c, name, e]); assert.equal(await M.readMXL(new Uint8Array(zip).buffer), x.toString()); await assert.rejects(M.readMXL(new ArrayBuffer(50)));
});
test('32 分音符・細かい連符・途中の短い小節も、長さが丸められない', () => {
  const S = M.newScore({ insts: ['flute'], bars: 4 }), ids = M.writeNotes(S, 0, 0, 0, 0, 'c5/32 d5/32 e5/16 f5/8. g5/32 a5/32 b5/2 | c5/16 d5/16 e5/8 f5/2. | g5/1'); M.makeTuplet(S, ids[7], 5);
  const x = M.writeMusicXML(S), div = +/<divisions>(\d+)</.exec(x)[1], sums = x.split('<measure ').slice(1).map(m => [...m.matchAll(/<duration>([^<]+)</g)].reduce((a, q) => a + +q[1], 0));
  assert.ok(Number.isInteger(div)); assert.ok([...x.matchAll(/<duration>([^<]+)</g)].every(q => /^\d+$/.test(q[1]))); assert.deepEqual(sums, [4, 4, 4, 4].map(n => n * div)); assert.equal(show(M, back(S).S), show(M, S));
  const V = M.newScore({ insts: ['flute'], bars: 3 }); V.measures[1].len = { n: 2, d: 4 }; assert.equal((M.writeMusicXML(V).match(/implicit="yes"/g) || []).length, 1);
});
