/* 同期の合わせ方（../../quizsync.js）。通信はしない */
import test from 'node:test';
import assert from 'node:assert/strict';
import { decide, guard, hash } from '../../quizsync.js';

const L = (data, changed = 10) => ({ data, changed }), R = (data, rev, changed = 5) => ({ data, rev, changed, gone: data === null }), M = (data, rev = 1) => ({ rev, h: data === null ? null : hash(data) });
const a = { q: 'a' }, b = { q: 'b' }, c = { q: 'c' };
const is = (args, act, lose) => assert.deepEqual(decide(...args), lose ? { act, lose } : { act });

test('印は、項目の順番と undefined によらない', () => {
  assert.equal(hash({ x: 1, y: { b: [1], a: 2 } }), hash({ y: { a: 2, b: [1] }, x: 1, z: undefined }));
  assert.notEqual(hash({ x: 'あ' }), hash({ x: 'い' }));
});
test('片方だけが変わったら、そちらにそろえる', () => {
  is([L(a), M(a), null], 'none'); is([L(a), M(a), R(a, 1)], 'none');
  is([L(b), M(a), null], 'push'); is([L(b), M(a), R(a, 1)], 'push');
  is([L(a), M(a), R(b, 2)], 'pull'); is([L(a), M(a), R(null, 2)], 'pull');
  is([null, M(a), null], 'push'); is([L(a), null, null], 'push'); is([null, null, R(a, 1)], 'pull');
  is([null, M(null, 2), R(null, 2)], 'none'); is([null, null, R(null, 3)], 'ack');
});
test('両方が変わったら、新しいほうを残し、負けたほうの写しを残す', () => {
  is([L(b, 10), M(a), R(c, 2, 5)], 'push', 'remote'); is([L(b, 1), M(a), R(c, 2, 5)], 'pull', 'local');
  is([L(b), M(a), R(b, 2)], 'ack'); is([L(a), null, R(a, 7)], 'ack', undefined);
  is([L(b, 5), M(a), R(c, 2, 5)], 'pull', 'local');
});
test('片方が消し、もう片方が直したら、直したほうを残す', () => {
  is([null, M(a), R(b, 2)], 'pull'); is([L(b), M(a), R(null, 2)], 'push'); is([null, M(a), R(null, 2)], 'ack');
  const o = { trash: d => !!d.del }, d = { q: 'a', del: 1 };
  is([L(d, 99), M(a), R(b, 2, 1), o], 'pull'); is([L(b, 1), M(a), R(d, 2, 99), o], 'push');
});
test('見なくてよい違いだけなら、写しを残さない', () => {
  is([L({ q: 'a', sent: 1 }, 9), M(b), R({ q: 'a', sent: 2 }, 2), { core: d => d.q }], 'push');
});
test('端末が空になったら、全部消したとみなさない', () => {
  assert.equal(guard(50, 50, 0), 'lost'); assert.equal(guard(1, 1, 0), ''); assert.equal(guard(30, 50, 20), 'ask');
  assert.equal(guard(30, 100, 70), ''); assert.equal(guard(5, 6, 1), '');
});
