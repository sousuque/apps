// node --test palettia/tests/engine.test.mjs　… 色の計算のテスト。index.html の <script id="engine"> を取り出して動かす（ブラウザは使わない）
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const file = process.env.ENGINE || new URL('../index.html', import.meta.url), text = fs.readFileSync(file, 'utf8');
const code = process.env.ENGINE ? text : text.match(/<script id="engine">([\s\S]*?)<\/script>/)[1];
const Pal = new Function(code + '\nreturn Pal;')();
const rgb = Pal.hexRgb, off = (x, y) => Math.max(...rgb(x).map((v, i) => Math.abs(v - rgb(y)[i])));
const fill = (w, h, at) => { const px = new Uint8ClampedArray(w * h * 4); for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) px.set(at(x / w, y / h, x, y), i); return px; };
const C = ['#d94f30', '#2f6fb0', '#f2c14e'].map(h => [...rgb(h), 255]);
let seed = 1; const rnd = () => (seed = seed * 48271 % 2147483647) / 2147483647;
// 色のかたまりを散らした、でたらめな絵
const blobs = () => { const k = 4 + Math.floor(rnd() * 14), L = Array.from({ length: k }, () => [rnd() * 255, rnd() * 255, rnd() * 255, rnd() ** 2 + .01, 4 + rnd() * 30]), T = L.reduce((s, c) => s + c[3], 0); return fill(120, 80, () => { let r = rnd() * T, j = 0; while (j < k - 1 && (r -= L[j][3]) > 0) j++; const c = L[j], e = (rnd() + rnd() - 1) * c[4]; return [c[0] + e, c[1] + e * .8, c[2] + e * .6, 255]; }); };
const PICS = Array.from({ length: 12 }, blobs).map(px => ({ px, base: Pal.table(px) }));

test('決まった割合の 3 色を、どの色数でも 3 色だけ取り出す', () => {
  const base = Pal.table(fill(500, 400, (x, y) => C[y < .6 ? 0 : y < .9 ? 1 : 2]));
  for (let n = 3; n <= 12; n++) assert.deepEqual(Pal.palette(base, n).colors, [{ hex: '#d94f30', share: .6 }, { hex: '#2f6fb0', share: .3 }, { hex: '#f2c14e', share: .1 }]);
});
test('境目の混ざった色を出さない', () => {
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), px = fill(500, 400, (x, y, i, j) => j === 240 ? mix(C[0], C[1], .4) : j === 360 ? mix(C[1], C[2], .5) : C[y < .6 ? 0 : y < .9 ? 1 : 2]);
  const { colors } = Pal.palette(Pal.table(px), 12); assert.equal(colors.length, 3); colors.forEach((c, i) => assert.ok(Math.abs(c.share - [.6, .3, .1][i]) < .005));
});
test('JPEG の境目にできる、色みだけ混ざった画素も出さない', () => {
  const tint = [71, 108, 127, 255], px = fill(500, 400, (x, y, i, j) => j === 359 ? tint : C[y < .6 ? 0 : y < .9 ? 1 : 2]), { colors } = Pal.palette(Pal.table(px), 12); assert.equal(colors.length, 3, JSON.stringify(colors));
});
test('小さくても鮮やかな色を拾う', () => {
  const px = fill(512, 341, (x, y) => x > .5 && x < .53 && y > .5 && y < .55 ? [224, 32, 42, 255] : [154 - 60 * y, 167 - 66 * y, 176 - 68 * y, 255]);
  const { colors, theme } = Pal.palette(Pal.table(px), 5), red = colors.findIndex(c => off(c.hex, '#e0202a') < 4); assert.ok(red > 0); assert.equal(theme.vivid, red); assert.equal(theme.wide, 0);
});
test('透明な所を除いて、残りを 100% とする', () => {
  const base = Pal.table(fill(100, 100, x => x < .3 ? C[1] : x < .4 ? C[0] : [9, 200, 9, x < .7 ? 0 : 127])); assert.deepEqual(Pal.palette(base, 8).colors, [{ hex: '#2f6fb0', share: .75 }, { hex: '#d94f30', share: .25 }]);
  assert.deepEqual(Pal.table(new Uint8ClampedArray(400)), []); assert.deepEqual(Pal.palette([], 5).colors, []);
});
test('単色と白黒', () => {
  const one = Pal.palette(Pal.table(fill(20, 20, () => [128, 128, 128, 255])), 8); assert.deepEqual(one.colors, [{ hex: '#808080', share: 1 }]); assert.deepEqual(one.theme, { wide: 0, vivid: null, calm: null });
  const g = Pal.palette(Pal.table(fill(256, 40, x => Array(3).fill(x * 255).concat(255))), 6); assert.equal(g.colors.length, 6); assert.equal(g.theme.vivid, null); assert.ok(g.theme.calm > 0);
});
test('2 回調べても同じ。割合の合計は 100.0%', () => {
  for (const { px, base } of PICS) { assert.deepEqual(Pal.table(px), base); for (let n = 3; n <= 12; n++) { const { colors, of } = Pal.palette(base, n), pc = Pal.percents(colors); assert.ok(colors.length <= n); assert.equal(Math.round(pc.reduce((s, v) => s + v * 10, 0)), 1000); assert.ok(of.every(i => i >= 0 && i < colors.length)); for (let i = 1; i < colors.length; i++) assert.ok(colors[i - 1].share >= colors[i].share); } }
});
test('1 色減らしても、新しい色は現れない', () => {
  for (const { base } of PICS) { let prev = null; for (let n = 12; n >= 3; n--) { const H = Pal.palette(base, n).colors.map(c => c.hex); if (prev) { assert.ok(H.every(h => prev.includes(h))); assert.ok(prev.length - H.length <= 1); } prev = H; } }
});
test('強調する所が、数えた割合とほぼ合う', () => {
  const { px, base } = PICS[0], L = Pal.labels(base), { colors, of } = Pal.palette(base, 8), n = new Array(colors.length).fill(0);
  for (let i = 0; i < px.length; i += 4) n[of[L[px[i] >> 3 << 10 | px[i + 1] >> 3 << 5 | px[i + 2] >> 3]]]++;
  n.forEach((v, i) => assert.ok(Math.abs(v / (px.length / 4) - colors[i].share) < .03, `${i}: ${v / (px.length / 4)} ${colors[i].share}`));
});
test('色番号の書き方', () => {
  assert.deepEqual(['hex', 'rgb', 'hsl'].map(m => Pal.format('#1f4d5c', m)), ['#1f4d5c', 'rgb(31, 77, 92)', 'hsl(194.8, 49.6%, 24.1%)']);
  const back = s => { const [h, S, l] = s.match(/[\d.]+/g).map(Number), a = S / 100 * Math.min(l / 100, 1 - l / 100), f = n => { const k = (n + h / 30) % 12; return Math.round(255 * (l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); }; return Pal.rgbHex(f(0), f(8), f(4)); };
  for (let r = 0; r < 256; r += 15) for (let g = 0; g < 256; g += 15) for (let b = 0; b < 256; b += 15) { const h = Pal.rgbHex(r, g, b); assert.equal(back(Pal.format(h, 'hsl')), h); }
});
test('場所の色', () => {
  const px = fill(10, 10, x => x < .5 ? [100, 0, 0, 255] : [0, 0, 200, 0]); assert.equal(Pal.sample(px, 10, 10, 2, 2, 1), '#640000'); assert.equal(Pal.sample(px, 10, 10, 4, 5, 5), '#640000'); assert.equal(Pal.sample(px, 10, 10, 9, 5, 5), null); assert.equal(Pal.sample(px, 10, 10, 0, 0, 11), '#640000');
});
test('読みやすさの比は切り捨てる', () => {
  const t = (a, b) => { const r = Pal.ratio(a, b); return [Pal.ratioText(r), Pal.grade(r)]; };
  assert.deepEqual(t('#000000', '#ffffff'), ['21.00', 'AAA']); assert.deepEqual(t('#767676', '#ffffff'), ['4.54', 'AA']); assert.deepEqual(t('#ffffff', '#777777'), ['4.47', '大']); assert.deepEqual(t('#ffffff', '#ffffff'), ['1.00', '不足']);
  assert.equal(Pal.ratioText(4.4999), '4.49'); assert.equal(Pal.grade(4.4999), '大'); assert.equal(Pal.bestInk('#111111', ['#222222', '#ffffff', '#000000']), '#ffffff');
});
const doc = (o = {}) => ({ id: 'abc', name: '冬の羽田', createdAt: 1798258800000, updatedAt: 1798258800000, source: { name: 'a.jpg', w: 6000, h: 4000 }, count: 8, base: [['#0e0d09', 700], ['#39312e', 300]], colors: [{ hex: '#0e0d09', share: .7 }, { hex: '#39312e', share: .3 }], theme: { wide: 0, vivid: null, calm: 1 }, picks: [{ hex: '#e8522f', x: .42, y: .61 }], ...o });
test('CSS。名前でコメントが壊れない', () => {
  const s = Pal.css(doc()); assert.match(s, /--palette-1: #0e0d09; \/\* 70\.0% \*\//); assert.match(s, /--palette-pick-1: #e8522f;/); assert.match(s, /--palette-calm: var\(--palette-2\);/); assert.ok(!s.includes('vivid'));
  const e = Pal.css(doc({ name: 'x */ } body{display:none} /*\n y' })); assert.equal(e.split('\n')[0].indexOf('*/'), e.split('\n')[0].length - 2); assert.equal(e.split('\n')[1], ':root {');
});
test('JSON に書き出して読むと同じ', () => { const p = doc({ thumb: 'data:image/webp;base64,AAAA' }), r = Pal.parse(Pal.json([p, doc({ id: 'b' })])); assert.equal(r.bad, 0); assert.deepEqual(r.list[0], { v: 1, ...p }); assert.equal(r.list[1].thumb, null); });
test('壊れた JSON や、あやしい中身でも安全', () => {
  for (const s of ['', '{', 'null', '[]', '{"app":"other"}', '{"app":"palettia","kind":"palettes","version":1}']) assert.equal(Pal.parse(s), null);
  const wrap = L => Pal.parse(JSON.stringify({ app: 'palettia', kind: 'palettes', version: 1, palettes: L }));
  assert.deepEqual(wrap([null, 3, {}, { colors: [] }, { colors: [{ hex: 'red' }] }, { colors: [{ hex: '#fff' }, { hex: '#ffffff' }] }]), { list: [], bad: 6 });
  const { list: [p] } = wrap([{ colors: [{ hex: '#ABCDEF' }], name: '<img src=x onerror=alert(1)>', id: '../x', thumb: 'data:image/svg+xml;base64,AAAA', theme: { wide: 9 }, picks: [{ hex: '#000000', x: 5, y: 'a' }, { hex: 'url(x)' }], base: [['#111111', -4]], evil: 1, count: 99 }]);
  assert.equal(p.id, null); assert.equal(p.thumb, null); assert.deepEqual(p.colors, [{ hex: '#abcdef', share: 1 }]); assert.deepEqual(p.theme, { wide: null, vivid: null, calm: null }); assert.deepEqual(p.picks, [{ hex: '#000000', x: .5, y: .5 }]); assert.equal(p.count, 12); assert.deepEqual(p.base, [['#abcdef', 100000]]); assert.ok(!('evil' in p));
  assert.equal(wrap(Array(1003).fill({ colors: [{ hex: '#ffffff' }] })).bad, 3);
});
test('形式の見分けとファイル名', () => {
  const b = (...a) => Uint8Array.from(a.flatMap(v => typeof v === 'string' ? [...v].map(c => c.charCodeAt(0)) : v));
  assert.deepEqual([b(0xff, 0xd8, 0xff, 0xe0), b(0x89, 'PNG\r\n\x1a\n'), b('RIFF', 1, 2, 3, 4, 'WEBP'), b(0, 0, 0, 24, 'ftypheic'), b(0, 0, 0, 24, 'ftypavif'), b('GIF89a'), b()].map(Pal.sniff), ['jpeg', 'png', 'webp', 'heic', null, null, null]);
  assert.equal(Pal.fileName('a/b:c*?', 'png'), 'a_b_c__.png'); assert.equal(Pal.fileName(' .. ', 'css'), 'palettia.css');
});
test('速さ：512px の写真 1 枚分', () => { const px = fill(512, 341, () => [rnd() * 255, rnd() * 255, rnd() * 255, 255]), t = performance.now(); Pal.palette(Pal.table(px), 12); const ms = performance.now() - t; assert.ok(ms < 3000, ms + 'ms'); console.log(`  いちばん色の多い絵で ${Math.round(ms)}ms`); });
