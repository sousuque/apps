// 模様の計算のテスト：node --test patterna/tests/engine.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const Pat = new Function(html.match(/<script id="engine">([\s\S]*?)<\/script>/)[1] + ';return Pat')();
const base = (layout, more = {}) => Pat.clean({ ...Pat.blank(), layout: { ...Pat.LAY, ...layout }, ...more });

test('1 単位の大きさは、いつも整数', () => {
  for (const [type] of Pat.LAYOUTS) for (const gx of [0, 3.7, -11.3]) for (const w of [33, 120, 257]) { const P = Pat.plan({ ...base({ type, gx, gy: 1.3, sx: 13, cols: 3 }), w }); assert.ok(Number.isInteger(P.W) && Number.isInteger(P.H), type); for (const k of [.37, 1.5, 3]) assert.ok(Pat.pixels(P, k).every(Number.isInteger)); }
});
test('写しと重なりの順は、1 単位ずらしても同じ', () => {
  for (const [type] of Pat.LAYOUTS) for (const [order] of Pat.ORDERS) for (const turn of ['pin', '120', '45']) {
    const d = base({ type, order, turn, sx: 20, sy: 10, scale: 160, cols: 2 }, { jitter: { size: 30, angle: 40, color: 50, seed: 7 } }), P = Pat.plan(d);
    const at = (X, Y) => Pat.items(d, [X * P.W, Y * P.H, (X + 1) * P.W, (Y + 1) * P.H]).map(t => [t.i, t.kx - X, t.ky - Y].join()).join(' ');
    assert.equal(at(0, 0), at(1, 2), type + order); assert.equal(at(0, 0), at(-3, -1), type + order);
  }
});
test('同じ設定と番号からは、同じ SVG', () => {
  for (const [type] of Pat.LAYOUTS) {
    const J = seed => ({ size: 40, angle: 90, color: 60, seed }), a = base({ type, cols: 3, rows: 3 }, { jitter: J(4321) }), file = JSON.parse(JSON.stringify(a)), s = Pat.svg(a);
    Pat.svg(base({ type: 'scatter', count: 33 }, { jitter: J(9) })); // 間に別の模様を作っても変わらない
    assert.equal(Pat.svg(Pat.clean(file)), s); assert.notEqual(Pat.svg({ ...a, jitter: J(4322) }), s);
  }
});
test('番号の決め方が変わっていない', () => { // 変えると、保存してある作品の模様が変わってしまう
  assert.deepEqual([Pat.rnd(1, 0, 1), Pat.rnd(123456, 7, 1000)].map(v => v.toFixed(9)), ['0.916280291','0.701835433']);
});
test('乱数の偏り', () => { const n = 20000, b = Array(10).fill(0); for (let i = 0; i < n; i++) b[Math.floor(Pat.rnd(5, i, 1) * 10)]++; for (const c of b) assert.ok(Math.abs(c - n / 10) < 250, b.join()); });
test('ばらまきは、端をまたいでも近づきすぎない', () => {
  const d = base({ type: 'scatter', count: 20, cols: 4, rows: 4 }), P = Pat.plan(d), L = P.list.map(p => Pat.pt(p.m, 60, 60)); let near = Infinity;
  L.forEach((a, i) => L.forEach((b, j) => { if (i < j) { let x = Math.abs(a[0] - b[0]), y = Math.abs(a[1] - b[1]); x = Math.min(x, P.W - x); y = Math.min(y, P.H - y); near = Math.min(near, Math.hypot(x, y)); } })); assert.ok(near > 45, near);
});
test('ひな形は 6 つとも作れる', () => { assert.deepEqual(Pat.WAGARA.map(w => w.name), ['市松', '青海波', '麻の葉', '七宝', '矢絣', '鱗']); for (const w of Pat.WAGARA) assert.ok(Pat.items(Pat.template(w.id), [0, 0, 100, 100]).length); });
test('配色', () => {
  for (const c of ['#000000', '#ffffff', '#1f3a5f', '#e0202a']) assert.equal(Pat.fromLch(...Pat.toLch(c)), c);
  const now = ['#ffffff', '#111111', '#888888']; for (const p of Pat.suggest(now, 1)) { assert.equal(p.colors.length, 3); const l = p.colors.map(c => Pat.toLch(c)[0]); assert.ok(l[0] > l[2] && l[2] > l[1], p.name + p.colors); }
  assert.equal(Pat.suggest(Array(8).fill('#123456'), 0)[0].colors.length, 8);
  const j = JSON.stringify({ app: 'palettia', kind: 'palettes', version: 1, palettes: [{ name: '港', colors: [...Array(12)].map((_, i) => ({ hex: '#0000' + (i + 16).toString(16), share: .1 })) }, { name: 'x', colors: [{ hex: 'red' }] }] });
  assert.deepEqual(Pat.palettia(j).map(p => [p.name, p.colors.length]), [['港', 8]]); assert.equal(Pat.palettia('{'), null); assert.equal(Pat.palettia('{"app":"x"}'), null);
});
test('壊れた作品や悪い値を通さない', () => {
  assert.equal(Pat.clean(null), null); const d = Pat.clean({ shapes: [{ type: 'ellipse', x: '"><script>', w: Infinity, fill: 99, id: '"x' }, { type: 'path', d: [['M', 0, '0"/>']] }, { type: 'constructor' }, { type: 'asset', asset: 'constructor' }, { type: 'text', text: '<b>&"', fill: 0 }], colors: ['red', '#12345g'], layout: { type: '__proto__', cols: 1e9 }, assets: { a: { kind: 'image', data: 'https://example.com/x.png', w: 1, h: 1 } } });
  assert.equal(d.shapes.length, 2); assert.deepEqual(d.assets, {}); assert.equal(d.layout.cols, 8); assert.equal(d.layout.type, 'grid'); const s = Pat.svg(d); assert.ok(!/<b>|<script|NaN|undefined/.test(s)); assert.ok(s.includes('&lt;b&gt;&amp;&quot;'));
});
test('CSS と PDF', () => {
  const c = Pat.css(Pat.template('seigaiha'), 2); assert.match(c, /background-size: 240px 120px/); assert.ok(!/url\("[^"]*"[^)]/.test(c) && !/#[0-9a-f]{6}[^;]*svg/.test(c.split('url(')[1]));
  const b = Buffer.concat(Pat.pdf(210, 297, 2, 2, new Uint8Array([1, 2, 3]), '模様')), t = b.toString('latin1'), x = +t.match(/startxref\n(\d+)/)[1]; assert.equal(t.slice(x, x + 4), 'xref'); [...t.slice(x).matchAll(/(\d{10}) 00000 n/g)].forEach((m, i) => assert.ok(t.slice(+m[1]).startsWith(`${i + 1} 0 obj`)));
});
