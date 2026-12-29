// node --test histoqy/tests/core.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const H = createRequire(import.meta.url)('../core.js');
const B = '［　　］', w = (q, a) => ({ kind: 'w', q: q.replaceAll('＿', B), a });
const all = (it, ...v) => H.judge(it, v).all;

test('CSV: BOM・引用符・改行・カンマを読む', () => {
  assert.deepEqual(H.parseCSV('\uFEFFa,"b ""c"", d"\r\n"1\n2",3\r\n\r\n'), [['a', 'b "c", d'], ['1\n2', '3']]);
});
test('CSV: 見出しから問題の種類を見分ける', () => {
  const kinds = t => H.readDeck(t, '題').items.map(i => i.kind + ':' + i.g);
  assert.deepEqual(kinds(`#,question,option1,option2,option3,option4,answer,genre,explanation\n1,${B}は？,あ,い,う,え,い,古代,x`), ['c:古代']);
  assert.deepEqual(kinds(`#,question,answer,genre,explanation\n1,${B}は？,い,古代,x`), ['w:古代']);
  assert.deepEqual(kinds('#,question,answer,explanation\n1,何か,い,x'), ['t:題']);
});
test('CSV: 使えない行を飛ばし、同じ選択肢はまとめる', () => {
  const d = H.readDeck('question,option1,option2,option3,option4,answer\nq1,あ,あ,い,う,う\nq2,あ,い,う,え,お\n,あ,い,う,え,あ\nq1,あ,い,う,え,う', 'x');
  assert.equal(d.items.length, 1); assert.equal(d.skipped, 3); assert.deepEqual(d.items[0].o, ['あ', 'い', 'う']);
  assert.throws(() => H.readDeck('a,b\n1,2', 'x'), /見出し/);
  assert.throws(() => H.readDeck('', 'x'), /中身/);
});
test('答え: かっこの中の区切りでは分けない', () => {
  assert.deepEqual(H.parts('バグダード条約機構（中東条約機構，METO）'), ['バグダード条約機構（中東条約機構，METO）']);
  assert.deepEqual(H.parts('マムルーク(朝)，メディナ'), ['マムルーク(朝)', 'メディナ']);
});
test('採点: 問題文にある語はあってもなくてもよい', () => {
  const q = w('＿朝を滅ぼした。', 'マムルーク(朝)');
  for (const v of ['マムルーク', 'マムルーク朝', 'ﾏﾑﾙｰｸ', 'まむるーく', ' マムルーク(朝) ']) assert.ok(all(q, v), v);
  for (const v of ['', '朝', 'アイユーブ']) assert.ok(!all(q, v), v);
});
test('採点: 別名と表記の違い', () => {
  const yes = (a, ...v) => v.forEach(x => assert.ok(all(w('＿。', a), x), `${a} ← ${x}`)), no = (a, ...v) => v.forEach(x => assert.ok(!all(w('＿。', a), x), `${a} ← ${x}`));
  yes('李淵（高祖）', '李淵', '高祖', '李淵（高祖）');
  yes('スエズ(戦争)（第2次中東(戦争)）', 'スエズ', 'スエズ戦争', '第二次中東戦争', '第２次中東');
  yes('ライヤットワーリー（ライーヤトワーリー）(制)', 'ライヤットワーリー制', 'ライーヤトワーリー制', 'ライーヤトワーリー');
  yes('王立（特権）マニュファクチュア', '王立マニュファクチュア', '特権マニュファクチュア'); no('王立（特権）マニュファクチュア', '特権');
  yes('ヴェルダン', 'ベルダン'); yes('アジア＝アフリカ(会議)', 'アジア・アフリカ会議', 'アジアアフリカ');
  yes('蔣介石', '蒋介石'); yes('［プロレタリア］文化大革命', '文化大革命', 'プロレタリア文化大革命');
  yes('レオポルド2(世)', 'レオポルド二世'); no('レオポルド2(世)', 'レオポルド1世'); yes('十二表(法)', '12表法');
});
test('採点: 順不同の組だけ入れ替えてよい', () => {
  const a = w('財務総監であった＿は会社を再建し、＿と＿〈順不同〉を拠点とした。', 'コルベール，ポンディシェリ，シャンデルナゴル');
  assert.deepEqual(H.groups(a.q), [[0], [1, 2]]);
  assert.ok(all(a, 'コルベール', 'シャンデルナゴル', 'ポンディシェリ'));
  assert.ok(!all(a, 'ポンディシェリ', 'コルベール', 'シャンデルナゴル'));
  assert.deepEqual(H.judge(a, ['コルベール', 'ポンディシェリ', 'ポンディシェリ']).ok, [true, true, false]);
  const b = w('＿匈奴と＿匈奴に分裂した。後に前者が＿匈奴と＿匈奴〈順不同〉に分裂した。', '東(匈奴)，西(匈奴)，南(匈奴)，北(匈奴)');
  assert.ok(all(b, '東', '西', '北', '南')); assert.ok(!all(b, '西', '東', '南', '北'));
  assert.ok(!all(w('＿は＿を建てた。', '李淵，唐'), '唐', '李淵'));
});
test('表示: 空欄に入れる形', () => {
  assert.equal(H.fill('マムルーク(朝)'), 'マムルーク'); assert.equal(H.fill('(第)3(回十字軍)'), '3'); assert.equal(H.fill('ヒジュラ（聖遷）'), 'ヒジュラ');
});
test('復習: 段が上がり、間違えると戻る', () => {
  const t = new Date(2026, 11, 29, 21).getTime(); let r = H.answered(null, true, t);
  assert.deepEqual([r.n, r.ok, r.box, H.dayKey(r.due)], [1, 1, 1, '2026-12-30']);
  assert.equal(H.answered(r, true, t + 1000).box, 1, '同じ日は上げない');
  r = H.answered(r, true, r.due); assert.equal(H.dayKey(r.due), '2027-01-02');
  r = H.answered(r, false, r.due); assert.equal(r.box, 0); assert.ok(H.inScope.due(r, r.last)); assert.ok(H.inScope.miss(r));
  assert.ok(!H.inScope.due(undefined, t)); assert.ok(H.inScope.fresh({ star: true }));
});
test('続けて学習した日数', () => {
  const t = new Date(2026, 11, 29, 9).getTime(), d = { '2026-12-28': { n: 1 }, '2026-12-27': { n: 1 }, '2026-12-25': { n: 1 } };
  assert.equal(H.streak(d, t), 2); assert.equal(H.streak({ ...d, '2026-12-29': { n: 1 } }, t), 3); assert.equal(H.streak({}, t), 0);
});
test('解説を正解と誤答に分ける', () => {
  assert.deepEqual(H.explain('【正解】「イデア」。プラトンは…。【誤答】ロゴスは…。'), { right: 'プラトンは…。', wrong: 'ロゴスは…。' });
  assert.deepEqual(H.explain('ふつうの解説'), { right: 'ふつうの解説', wrong: '' });
});
test('CSV の型: そのまま読み込めて、例の答えが正解になる', () => {
  for (const [k, n] of [['c', 2], ['w', 3]]) {
    const f = H.sample(k), d = H.readDeck(f.text, 'x');
    assert.match(f.name, /の型\.csv$/); assert.ok(f.text.startsWith('\uFEFF')); assert.equal(d.items.length, n); assert.equal(d.skipped, 0);
    for (const i of d.items) {
      assert.equal(i.kind, k); assert.equal(H.parts(i.a).length, H.blanks(i.q));
      if (k === 'w') assert.ok(H.judge(i, H.parts(i.a).map(H.fill)).all);
    }
  }
  const [a, b, c] = H.readDeck(H.sample('w').text, 'x').items;
  assert.ok(H.judge(a, ['テムジン', 'モンゴル']).all); assert.ok(H.judge(b, ['バスティーユ牢獄', 'フランス革命']).all); assert.ok(H.judge(c, ['ロシア', 'フランス']).all);
});
