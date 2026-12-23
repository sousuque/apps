import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './util.mjs';

const { plainNode, splitUnits } = load(['plainNode', 'splitUnits'], { symOf: () => null });

const ab = { id: 'ab', type: 'artboard' };
const units = nodes => [{ ab, bg: true }, ...nodes.map(n => ({ ab, n }))];
const rect = (id, o = {}) => ({ id, type: 'rect', ...o });

test('動かすものより下と上に分ける', () => {
  assert.deepEqual(splitUnits(units([rect('a'), rect('b'), rect('c')]), ['b']), { a: 2, b: 3 });
});
test('グループの中を動かすときは、グループごと間に置く', () => {
  const g = { id: 'g', type: 'group', children: [rect('x'), rect('y')] };
  assert.deepEqual(splitUnits(units([rect('a'), g, rect('c')]), ['y']), { a: 2, b: 3 });
});
test('上に描画モードや調整レイヤーがあれば、最後まで毎回描く', () => {
  assert.deepEqual(splitUnits(units([rect('a'), rect('b', { blend: 'multiply' })]), ['a']), { a: 1, b: 3 });
  assert.deepEqual(splitUnits(units([rect('a'), { id: 'j', type: 'adjust' }]), ['a']), { a: 1, b: 3 });
  assert.equal(plainNode({ type: 'group', children: [rect('z', { blend: 'screen' })] }), false);
});
test('動く図形につながったコネクタも間に入れる', () => {
  const con = { id: 'k', type: 'connector', from: { id: 'a' }, to: { x: 0, y: 0 } };
  assert.deepEqual(splitUnits(units([rect('a'), rect('b'), con, rect('c')]), ['a']), { a: 1, b: 4 });
});
test('アートボードを動かすときと、対象がないときはキャッシュしない', () => {
  assert.equal(splitUnits(units([rect('a')]), ['ab']), null);
  assert.equal(splitUnits(units([rect('a')]), ['zz']), null);
});
