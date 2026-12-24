import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const M = load(['10-glyphs.js', '20-model.js', '30-perform.js', '40-layout.js', '50-render.js', '55-film.js'], 'newScore,writeNotes,demoScore,buildIndex,insertMeasures,pourLyrics,splitLyrics,setLyric,perform,tickToSec,PPQ,PAGES,layoutScore,filmOpts,filmPlan,filmLayers,filmMusic,headAt,lyricLines,sungOf,lyricPart,partOf,thin,clone');
const J = x => JSON.parse(JSON.stringify(x)), near = (a, b, e = 1) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`);
const E = (S, bar, i, pi = 0, vi = 0) => S.measures[bar].st[S.parts[pi].id][0].v[vi][i];
/* 120 BPM の歌。音符と、1 番・2 番の歌詞 */
const song = (notes, ...ly) => { const S = M.newScore({ title: '歌', insts: ['voice'], bars: 1, bpm: 120 }); M.writeNotes(S, 0, 0, 0, 0, notes); ly.forEach((t, v) => { if (t) M.pourLyrics(S, E(S, 0, 0).id, v, M.splitLyrics(t)); }); return S; };
const lines = (S, max = 18, pi = 0) => J(M.lyricLines(S, M.perform(S), pi, max));

test('歌詞：休み・句読点・長い音で行に分け、歌う時刻を付ける', () => {
  const L = lines(song('c5/4 d5/4 e5/4 f5/4 | g5/2 r/2 | c5/4 d5/4 e5/4 r/4 | c5/1', 'あいうえおかきくけ'));
  assert.deepEqual(L.map(l => l.s), ['あいうえお', 'かきく', 'け']); assert.deepEqual(L.map(l => l.t[0]), [0, 4000, 6000]); assert.equal(L[0].t[1], 3600); assert.equal(L[1].t[1], 6000); assert.equal(L[2].t[1], 8600);
  assert.equal(L[0].alt.length, 5); assert.equal(L[0].id, L[0].alt[0]);
  const P = song('c5/4 d5/4 e5/4 f5/4 | c5/4 d5/4 e5/4 f5/4'); ['あ', 'い。', 'う', 'え'].forEach((t, i) => M.setLyric(E(P, 0, i), 0, { t })); assert.deepEqual(lines(P).map(l => l.s), ['あい。', 'うえ']);
  assert.deepEqual(lines(song('c5/4 c5/4 g5/4 g5/4 | a5/4 a5/4 g5/2 | f5/4 f5/4 e5/4 e5/4 | d5/4 d5/4 c5/2', 'きらきらひかるおそらのほしよ')).map(l => l.s), ['きらきらひかる', 'おそらのほしよ']);
});
test('歌詞：伸ばす音・タイは前の音節に含め、英語は単語の間を空ける', () => {
  const S = song('c5/4 d5/4 e5/4 f5/4 | c5/2~ c5/4 d5/4'); M.setLyric(E(S, 0, 0), 0, { t: 'Twin', h: 1 }); M.setLyric(E(S, 0, 1), 0, { t: 'kle' }); M.setLyric(E(S, 0, 2), 0, { t: 'star' }); M.setLyric(E(S, 1, 0), 0, { t: 'ほ' }); M.setLyric(E(S, 1, 2), 0, { t: 'し' });
  assert.equal(M.sungOf(S, M.perform(S), 0).length, 5); const L = lines(S); assert.equal(L.map(l => l.s).join('/'), 'Twinkle star/ほし'); assert.equal(M.sungOf(S, M.perform(S), 0)[2].b, M.PPQ * 4);
});
test('歌詞：くり返しの 2 回目は 2 番。2 番のない小節は 1 番を歌う', () => {
  const S = song('c5/4 d5/4 e5/4 f5/4 | c5/4 d5/4 e5/4 f5/4', 'あいうえさしすせ', 'かきくけ'); S.measures[1].re = 2; const L = lines(S);
  assert.deepEqual(L.map(l => l.s), ['あいうえさしすせ', 'かきくけさしすせ']); assert.equal(L[1].t[0], 4000); assert.equal(new Set(L.flatMap(l => l.alt)).size, 16); assert.equal(L[0].id.split('.')[0], L[1].id.split('.')[0]);
});
test('歌詞：長い行は、幅に収まるところで分ける', () => {
  const S = song(Array(6).fill('c5/8 c5/8 c5/8 c5/8 c5/8 c5/8 c5/8 c5/8').join(' | '), 'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやいゆえよらりるれろわいうえを'); const L = lines(S, 12);
  assert.ok(L.length >= 4); assert.ok(L.every(l => l.s.length <= 12)); assert.equal(L.map(l => l.s).join('').length, 48); for (let i = 1; i < L.length; i++) assert.equal(L[i].t[0], L[i - 1].t[1]);
});
test('歌詞を取り出すパート：選んだパートになければ、いちばん多いパート', () => {
  const S = M.newScore({ insts: ['piano', 'voice'], bars: 1 }); M.writeNotes(S, 1, 0, 0, 0, 'c5/2 d5/2'); assert.equal(M.lyricPart(S), -1); assert.equal(M.filmOpts(S, { what: 'both' }).what, 'score'); assert.equal(M.filmPlan(S, { what: 'lyric' }).lines.length, 0);
  M.setLyric(E(S, 0, 0, 1), 0, { t: 'あ' }); assert.equal(M.lyricPart(S), 1); assert.equal(M.lyricPart(S, 0), 1); assert.equal(M.filmOpts(S, {}).what, 'both');
});
test('設定は決まった値だけを受け付け、パートは ID で探す', () => {
  const S = M.newScore({ insts: ['voice', 'piano'], bars: 1 }), o = M.filmOpts(S, { size: '__proto__', big: 'xl', look: 'constructor', part: 9, sound: 'x' }); assert.equal([o.size, o.big, o.look, o.part, o.sound].join(), 'wide,m,paper,,true');
  assert.equal(M.partOf(S, { part: 1 }), 1); assert.equal(M.partOf(S, { part: 1, pid: S.parts[0].id }), 0); assert.equal(M.partOf(S, { part: 1, pid: 'none' }), null); assert.equal(M.partOf(S, {}), null);
});
test('譜面：どの大きさの画面でも、すべての段が画面に収まる', () => {
  const big = M.newScore({ insts: ['flute', 'oboe', 'clarinet', 'horn', 'trumpet', 'violin', 'violin', 'viola', 'cello', 'piano'], bars: 6 }); M.writeNotes(big, 0, 0, 0, 0, Array(6).fill('c6/16 d6/16 e6/16 f6/16 c6/16 d6/16 e6/16 f6/16 c6/16 d6/16 e6/16 f6/16 c6/16 d6/16 e6/16 f6/16').join(' | '));
  for (const S of [M.demoScore(), big]) for (const size of ['wide', 'tall', 'square']) for (const b of ['s', 'm', 'l']) {
    const R = M.filmPlan(S, { what: 'score', size, big: b }), [, , w, h] = R.area; assert.equal(w, R.w); assert.ok(!R.pages.some(p => p.items.some(g => g.cls === 'title')));
    for (const r of R.runs) { assert.ok(r.y - R.head.h / 2 > -h * .04 && r.y + R.head.h / 2 < h * 1.04, `${size} ${b} ${r.y} ${R.head.h}`); for (const [, x] of r.p) assert.ok(x > 0 && x < w); }
  }
  assert.equal(S_page(), 210);
});
const S_page = () => { const S = M.demoScore(); M.filmPlan(S, {}); return M.layoutScore(S).pages[0].w; };
test('位置の線は、音が鳴る時刻に符頭の上にあり、段とくり返しで飛ぶ', () => {
  const S = M.demoScore(), P = M.perform(S), R = M.filmPlan(S, { what: 'score' }); let t = 0; for (const g of R.segs) { assert.equal(g.t[0], t); t = g.t[1]; } assert.equal(t, R.dur); near(R.dur, P.secs * 1000 + 1200, 1);
  /* 同じ小節なら、1 回目と 2 回目で同じ場所 */
  const ms = k => M.tickToSec(P, P.bars[k].t) * 1000; for (const k of [0, 3, 9]) { const a = M.headAt(R, ms(k) + 1), b = M.headAt(R, ms(k + 16) + 1); near(a[0], b[0], 2.5); assert.equal(a[1], b[1]); }
  /* 時刻は前へ進み、1 つの段の中では右へ進む */
  for (const r of R.runs) for (let i = 1; i < r.p.length; i++) { assert.ok(r.p[i][0] > r.p[i - 1][0]); assert.ok(r.p[i][1] >= r.p[i - 1][1]); }
  /* 間引いても、もとの位置から 2px 以内 */
  const p = Array.from({ length: 50 }, (_, i) => [i * 10, i * 7 + Math.sin(i) * 3]), q = M.thin(p, 2); assert.ok(q.length < 50); const f = { runs: [{ p: q, y: 0 }] }; for (const [a, x] of p) near(M.headAt(f, a)[0], x, 2.01);
});
test('Moxion に渡すレイヤー：重なり・親・時刻・キー', () => {
  const S = song('c5/4 d5/4 e5/4 f5/4 | g5/2 r/2 | c5/1', 'あいうえおか'), R = M.filmPlan(S, {}), L = J(M.filmLayers(R)), by = Object.fromEntries(L.map(l => [l.id, l]));
  assert.deepEqual(L.map(l => l.kind), ['text', 'text', 'null', 'shape', 'null', 'image']); assert.ok(L.every(l => l.t[0] >= 0 && l.t[1] <= R.dur && l.t[1] > l.t[0])); assert.equal(new Set(L.map(l => l.id)).size, L.length); for (const l of L) assert.ok(!l.parent || by[l.parent].kind === 'null');
  assert.equal(L[0].text.s, 'あいうえお'); assert.equal(L[0].like, 'ly'); assert.equal(by.head.keys.pos.at(-1)[2], 1); assert.deepEqual([by.head.x, by.head.y], by.head.keys.pos[0][1]); assert.equal(L[5].w, 1920); assert.ok(by.lyrics.y > R.area[3]);
  assert.deepEqual(J(M.filmLayers(M.filmPlan(S, { what: 'lyric' }))).map(l => l.kind), ['text', 'text', 'null']); assert.deepEqual(J(M.filmLayers(M.filmPlan(S, { what: 'score' }))).map(l => l.kind), ['shape', 'null', 'image']);
});
test('直しても、変わらない行の番号と時刻は変わらない', () => {
  const S = song('c5/4 d5/4 e5/4 r/4 | c5/4 d5/4 e5/4 r/4 | c5/4 d5/4 e5/4 r/4', 'あいうかきくさしす'), a = lines(S); M.setLyric(E(S, 1, 0), 0, { t: 'カ' }); const b = lines(S); assert.deepEqual(b[0], a[0]); assert.deepEqual(b[2], a[2]); assert.equal(b[1].id, a[1].id); assert.equal(b[1].s, 'カきく');
  M.insertMeasures(S, 1, 1); const c = lines(S); assert.deepEqual(c.map(l => l.id), a.map(l => l.id)); assert.deepEqual(c.map(l => l.t[0]), [0, 4000, 6000]);
});
test('拍と音の時刻：小節・拍・歌詞・パート', () => {
  const S = song('c5/4. d5/8 e5/2 | c5/1', 'あいうえ'), m = J(M.filmMusic(S, M.perform(S), 0)); assert.deepEqual(m.lines.map(l => l.id), ['bar', 'beat', 'ly', 'tr:' + S.parts[0].id]); assert.deepEqual(m.lines[0].t, [0, 2000]); assert.equal(m.lines[1].t.length, 8); assert.deepEqual(m.lines[2].t, [0, 750, 1000, 2000]); assert.ok(m.lines.every(l => l.t.length === l.v.length && l.v.every(v => v >= 1 && v <= 100))); assert.equal(m.bpm, 120); assert.equal(m.dur, 4000);
  const C = M.newScore({ insts: ['flute'], bars: 1, ts: { n: 6, d: 8 } }); assert.equal(M.filmMusic(C, M.perform(C), -1).lines.find(l => l.id === 'beat').t.length, 2);
});
