// 計算のテスト：node --test standia/tests/calc.test.mjs
import test from 'node:test'; import assert from 'node:assert/strict';
import * as M from '../js/model.js'; import * as Y from '../js/layout.js'; import { Turner, PenGuard, keyDir, zoneOf, swipeOf } from '../js/turn.js'; import { SYMBOLS } from '../js/symbols.js'; import { stamped } from '../tools/stamp.mjs';
const page = (s, p, o) => ({ s, p, w: 595, h: 842, crop: [0, 0, 1, 1], cut: .5, ...o }), book = (...n) => n.flatMap((k, s) => Array.from({ length: k }, (_, p) => page(s, p)));
const show = L => L.map(s => ({ page: '', part: '', two: '=', split: '/' })[s.k] + s.a.map(a => a ?? '-').join(',') + (s.k === 'part' ? 'ab'[s.b] : '')).join(' ');
const near = (a, b, t = 1e-6) => assert.ok(a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < t), `${a} ≠ ${b}`);

test('1 回で進む段：1ページ、見開き、上下、半分先めくり', () => {
  const L = { W: 800, H: 1280 }, W = { W: 1280, H: 800 };
  assert.equal(show(Y.buildSteps(book(3), { mode: 'one', ...L })), '0 1 2'); assert.equal(show(Y.buildSteps(book(3), { mode: 'one', half: true, ...L })), '0 /1,0 1 /2,1 2');
  assert.equal(show(Y.buildSteps(book(3, 2), { mode: 'two', ...W })), '=0,1 =2,- =3,4', '曲の変わり目では、ほかの曲と並べない'); assert.equal(show(Y.buildSteps(book(4), { mode: 'two', half: true, ...W })), '=0,1 =2,1 =2,3');
  assert.equal(show(Y.buildSteps(book(2), { mode: 'half', W: 844, H: 390 })), '0a 0b 1a 1b'); assert.equal(show(Y.buildSteps(book(2), { mode: 'half', W: 390, H: 844 })), '0 1', '分けても大きくならないときは分けない'); assert.equal(show(Y.buildSteps(book(2, 1), { mode: 'one', half: true, ...L })), '0 /1,0 1 2');
});
test('向きや表示を変えても、見ていたページに戻る', () => {
  const f = book(9), modes = [['one', 800, 1280], ['two', 1280, 800], ['half', 844, 390]]; for (const [a, W, H] of modes) for (const half of [false, true]) { const S = Y.buildSteps(f, { mode: a, W, H, half }); for (const s of S) { const n = Y.anchor(s); for (const [b, W2, H2] of modes) { const T = Y.buildSteps(f, { mode: b, W: W2, H: H2 }), t = T[Y.findStep(T, n.i, n.b)]; assert.ok(t.a.includes(n.i)); } } }
});
test('置き場所：画面からはみ出さず、割合に直して戻すと同じ点になる', () => {
  const odd = [page(0, 0, { crop: [.1, .08, .92, .95], cut: .47 }), page(0, 1, { w: 842, h: 595 }), page(0, 2, { crop: [.2, .1, .8, .6], cut: .3 }), page(0, 3)];
  for (const [mode, W, H] of [['one', 800, 1280], ['two', 1280, 800], ['half', 844, 390], ['one', 390, 844], ['two', 390, 844]]) for (const half of [false, true]) for (const st of Y.buildSteps(odd, { mode, W, H, half })) for (const s of Y.place(st, odd, { W, H })) {
    assert.ok(s.x > -.01 && s.y > -.01 && s.x + s.w < W + .01 && s.y + s.h < H + .01 && s.w > 0 && s.h > 0, JSON.stringify([mode, st, s])); const p = odd[s.i], full = Y.fullW(s); assert.ok(Math.abs(s.h / (s.src[3] - s.src[1]) / full - p.h / p.w) < 1e-6, '縦横の比が変わらない');
    const u = (s.src[0] + s.src[2]) / 2, v = s.src[1] + (s.src[3] - s.src[1]) * .3, [x, y] = Y.toView(s, u, v); near(Y.toPage(s, x, y), [u, v]);
  }
});
test('譜めくり：続けて届いた操作は無視し、間を置けば受け付ける', () => {
  let t = 0; const got = [], T = new Turner({ go: d => got.push(d), gap: () => 400, now: () => t }); assert.ok(T.request('next')); for (const at of [80, 160, 380, 700, 1050]) { t = at; assert.equal(T.request('next'), false); } t = 1449; assert.equal(T.request('next'), false); t = 1849; assert.ok(T.request('next')); t = 1860; assert.equal(T.request('prev'), false, '逆向きも無視'); assert.deepEqual(got, ['next', 'next']);
  t = 5000; T.touch(); t = 5100; assert.equal(T.request('next'), false);
});
test('手のひら：ペンで書いている間と、離した直後は受け付けない', () => { let t = 0; const g = new PenGuard({ now: () => t }); assert.ok(g.allow(30)); assert.equal(g.allow(90), false); g.penDown(); t = 5000; assert.equal(g.allow(20), false); g.penUp(); t = 5500; assert.equal(g.allow(20), false); t = 5800; assert.ok(g.allow(20)); });
test('押す場所・なぞり・キー', () => { assert.deepEqual([10, 400, 790].map(x => zoneOf(x, 800)), ['prev', 'mid', 'next']); assert.equal(swipeOf(-120, 10, 800), 'next'); assert.equal(swipeOf(120, 10, 800), 'prev'); assert.equal(swipeOf(-120, 110, 800), null); assert.equal(swipeOf(-20, 0, 800), null); assert.equal(keyDir({ key: 'PageDown' }), 'next'); assert.equal(keyDir({ key: ' ', shiftKey: true }), 'prev'); });
test('余白と、段の切れ目を見つける', () => {
  const w = 300, h = 424, px = new Uint8ClampedArray(w * h * 4).fill(255), dot = (x, y) => { px[(y * w + x) * 4] = px[(y * w + x) * 4 + 1] = px[(y * w + x) * 4 + 2] = 0; }; for (let s = 0; s < 6; s++) for (let y = 0; y < 30; y++) for (let x = 40; x < 260; x++) if (y % 6 === 0) dot(x, 50 + s * 55 + y); dot(5, 5); // 1 画素の汚れ
  const a = M.analyse(px, w, h); near(a.crop, [36 / w, 46 / h, 264 / w, (50 + 5 * 55 + 24 + 1 + 4) / h], .006); const y = a.cut * h; assert.ok([0, 1, 2, 3, 4, 5].every(s => y < 50 + s * 55 || y > 50 + s * 55 + 24), '段の途中で切らない ' + y); assert.equal(M.analyse(new Uint8ClampedArray(w * h * 4).fill(255), w, h).crop, null, '白紙は切り取らない');
  near(M.cropOf({ w: 1, h: 1, crop: [.1, .1, .9, .9] }, [{ t: 'pen', w: .01, p: [.02, .5, .95, .5] }]), [.015, .1, .955, .9]);
});
test('消しゴムの当たり', () => { const l = { t: 'pen', w: .003, p: [.1, .1, .5, .1] }; assert.ok(M.hit(l, .3, .105, .01, 1.4)); assert.equal(M.hit(l, .3, .12, .01, 1.4), false); assert.equal(M.hit(l, .52, .1, .01, 1.4), false); assert.ok(M.hit({ t: 'sy', k: 'f', x: .5, y: .5, z: .012 }, .5, .5, .01, 1.4)); for (const k in SYMBOLS) assert.ok(SYMBOLS[k].h > 0, k); });
const H = 'a'.repeat(64), song = o => M.newSong({ title: '曲', files: [{ hash: H, type: 'application/pdf', name: 'a.pdf' }], pages: [{ f: 0, n: 1, w: 595, h: 842, crop: null, cut: .5 }, { f: 0, n: 2, w: 595, h: 842, crop: [.1, .1, .9, .9], cut: .4 }], ...o }), pen = (id, l = 'practice') => ({ id, l, t: 'pen', c: '#d3271d', w: .003, p: [.1, .2, .3, .4] });
test('控え：書いて読むと同じ。おかしなものは入れない', () => {
  const s = song({ jumps: [{ id: 'j1', kind: 'ds', from: { p: 1, x: .5, y: .5 }, to: { p: 0, x: .2, y: .3 } }] }), set = M.newSet({ songs: [s.id, 'none'] }), items = [pen('i1'), { id: 'i2', l: 'stage', t: 'tx', c: '#1f5fd0', x: .1, y: .2, s: 'ゆっくり', z: .025 }, { id: 'i3', l: 'stage', t: 'sy', c: '#1f5fd0', x: .1, y: .2, k: 'cresc', z: .01, n: .3 }], j = JSON.parse(JSON.stringify(M.makePack('all', [s], [{ song: s.id, page: 1, items }], [set]))), r = M.cleanPack(j);
  assert.deepEqual(r.songs, [s]); assert.deepEqual(r.ink.get(s.id).get(1), items); assert.deepEqual(r.sets[0].songs, [s.id]); assert.equal(r.bad, 0); assert.throws(() => M.cleanPack({}), /控えではありません/); assert.throws(() => M.cleanPack({ format: 'standia', version: 9 }), /新しい版/);
  const evil = M.cleanPack({ format: 'standia', version: 1, songs: [{ ...s, title: 5, layers: [{ id: 'a"b' }] }, { id: '../x' }, null], ink: [{ song: s.id, page: 0, items: [{ ...pen('ok'), c: 'red' }, { ...pen('n'), p: [1, NaN] }, { ...pen('far'), p: [9, -3] }, null] }] }); assert.equal(evil.songs.length, 1); assert.equal(evil.songs[0].title, '無題'); assert.deepEqual(evil.ink.get(s.id).get(0).map(i => [i.id, ...i.p]), [['far', 1, 0]]); assert.equal(evil.bad, 5);
});
test('書き込みだけ足す：今のものは変えず、2 度足しても増えない', () => {
  const a = song({}), b = { ...song({}), layers: [{ id: 'x', name: '本番用', on: true }, { id: 'y', name: '合わせ', on: true }] }, mine = new Map([[0, [pen('1')]]]), inc = new Map([[0, [{ ...pen('1'), c: '#000000' }, pen('2', 'x')]], [1, [pen('3', 'y')]], [7, [pen('4')]]]), r = M.mergeInk(a, mine, b, inc);
  assert.equal(r.added, 2); assert.deepEqual(r.ink.get(0).map(i => [i.id, i.l, i.c]), [['1', 'practice', '#d3271d'], ['2', 'stage', '#d3271d']]); assert.deepEqual(r.song.layers.map(l => l.name), ['練習用', '本番用', '合わせ']); assert.equal(M.mergeInk(r.song, r.ink, b, inc).added, 0);
  assert.equal(M.findSame({ ...song({}) }, [a]), a, '同じファイルなら同じ曲'); assert.equal(M.findSame({ ...song({}), files: [{ hash: 'b'.repeat(64) }] }, [a]), null);
});
test('控えを促す時期', () => { const D = 864e5, now = 100 * D, i = (made, at) => [{ made: made * D, at: at * D }]; assert.equal(M.needBackup({ items: i(99, 99), now }), false); assert.ok(M.needBackup({ items: i(96, 96), now })); assert.equal(M.needBackup({ last: 90 * D, items: i(1, 95), now }), false); assert.ok(M.needBackup({ last: 85 * D, items: i(1, 95), now })); assert.equal(M.needBackup({ last: 85 * D, items: i(1, 80), now }), false, '変えていなければ促さない'); assert.equal(M.needBackup({ last: 85 * D, later: 101 * D, items: i(1, 95), now }), false); });
test('sw.js の版が、今のファイルと合っている', () => { const { now, next } = stamped(); assert.equal(now, next, 'node standia/tools/stamp.mjs を動かす'); });
