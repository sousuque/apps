import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './util.mjs';

const { cssNoAt } = load(['cssNoAt']);
// 前の版の書き方。小さなものは、これと同じ結果にする
const old = css => css.replace(/@[a-z-]+[^;{]*(;|\{(?:[^{}]|\{[^{}]*\})*\})/gi, '');

test('@ で始まる決まりを外して、ふつうの決まりだけを残す', () => {
  assert.equal(cssNoAt('@import url(a.css);.a{fill:red}@font-face{font-family:"X";src:url(data:x;base64,AA==)}.b{fill:blue}').trim(), '.a{fill:red}.b{fill:blue}');
  assert.equal(cssNoAt('@media print{.a{x:1}.b{y:2}}.c{z:3}'), '.c{z:3}');
});
test('前の版と、いつも同じ結果になる', () => {
  let s = 7; const rnd = n => (s = Math.imul(s ^ s >>> 15, 2246822519) + 12345 >>> 0) % n, bits = ['@', '@media', '@font-face', '-', 'a', ' ', ';', '{', '}', '{', '}', '.b{c:d}', '\n', '"', '@@x', '@1'];
  for (let i = 0; i < 40000; i++) { let t = ''; for (let k = rnd(16); k >= 0; k--) t += bits[rnd(bits.length)]; assert.equal(cssNoAt(t), old(t), JSON.stringify(t)); }
});
test('大きなフォントが入っていても、止まらない', () => {
  const font = 'QUJD'.repeat(10 * 262144), css = `@font-face{font-family:"X";src:url(data:font/ttf;base64,${font})}`;
  assert.throws(() => old(css), RangeError);
  assert.equal(cssNoAt(css.repeat(3) + '.a{fill:red}'), '.a{fill:red}');
});
