import test from 'node:test';
import assert from 'node:assert/strict';
import { compare, finish } from '../js/core.js';

const seeded = seed => () => (seed = Math.imul(seed ^ seed >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0, (seed ^ seed >>> 13) >>> 0) / 2 ** 32;
const r = seeded(3), make = n => Array.from({ length: n }, () => String.fromCharCode(0x4e00 + (r() * 400 | 0))).join('');
/* まったく違う文章でも、時間が伸びすぎない */
for (const unit of ['char', 'word', 'line']) for (const lines of [false, true]) test(`2 万字どうし ${unit} ${lines ? '改行あり' : '改行なし'}`, () => {
  const a = make(20000), b = lines ? make(20000).replace(/(.{97})./g, '$1\n') : make(20000), t = performance.now(), s = compare(a, b, { unit });
  assert.ok(performance.now() - t < 10000); // ふつうは 2 秒ほど。ほかのテストと重なっても通るように、余裕を持たせる
  assert.equal(finish(a, b, s, s.filter(x => x.t === 'chg').map(() => 'b')), b); assert.equal(finish(a, b, s, []), a);
});
