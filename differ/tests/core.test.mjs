import test from 'node:test';
import assert from 'node:assert/strict';
import { compare, count, finish, carry, goal, graphemes, clean, kind, report, UNITS, IGNORES } from '../js/core.js';

const eq = assert.deepEqual;
const chg = (a, b, o) => compare(a, b, o).filter(s => s.t === 'chg').map(s => [kind(s), a.slice(s.a0, s.a1), b.slice(s.b0, s.b1)]);
const whole = (a, b, segs) => {
  assert.equal(segs.map(s => a.slice(s.a0, s.a1)).join(''), a); assert.equal(segs.map(s => b.slice(s.b0, s.b1)).join(''), b);
  const n = segs.filter(s => s.t === 'chg').length;
  assert.equal(finish(a, b, segs, Array(n).fill('b'), n ? 'auto' : 'b'), b); assert.equal(finish(a, b, segs, Array(n).fill('a')), a); assert.equal(finish(a, b, segs, []), a);
};
/* 種を決めた乱数。失敗したときに同じものを作れる */
const rnd = seed => () => (seed = Math.imul(seed ^ seed >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0, (seed ^ seed >>> 13) >>> 0) / 2 ** 32;

test('1 文字だけの変更', () => {
  eq(chg('私は昨日、図書館で本を読んだ。', '私は昨日、図書館で本も読んだ。'), [['mod', 'を', 'も']]);
  eq(chg('彼わ学生です。', '彼は学生です。'), [['mod', 'わ', 'は']]);
  eq(chg('結果を考察する。', '結果を考察した。'), [['mod', 'する', 'した']]);
  eq(chg('ありがとう。', 'ありがとう'), [['del', '。', '']]);
  eq(chg('雨がふる', '雨がふるよ'), [['add', '', 'よ']]);
  eq(chg('はし', 'ばし'), [['mod', 'は', 'ば']]);
  eq(chg('👨‍👩‍👧と行く', '👨‍👩‍👦と行く'), [['mod', '👨‍👩‍👧', '👨‍👩‍👦']], '絵文字の途中で切らない');
  eq(chg('𠮷田さん', '吉田さん'), [['mod', '𠮷', '吉']]);
});
test('長い文章のどこを 1 文字変えても、その 1 文字だけを示す', () => {
  const t = 'レポートの推敲では、同じ言い回しが続いていないかを確かめる。\n主語と述語が離れすぎると、読み手は迷う。\n\nだから、一文を短くする。'.repeat(20), g = graphemes(t);
  for (let i = 0; i < g.length - 1; i += 7) {
    if (t[g[i]] === '\n') continue;
    eq(chg(t, t.slice(0, g[i]) + '※' + t.slice(g[i + 1])), [['mod', t.slice(g[i], g[i + 1]), '※']]);
  }
});
test('語と行', () => {
  eq(chg('今日は晴れです', '明日は晴れです', { unit: 'word' }), [['mod', '今日', '明日']]);
  eq(chg('the quick fox', 'the slow fox', { unit: 'word' }), [['mod', 'quick', 'slow']]);
  eq(chg('一\n二\n三', '一\n弐\n三', { unit: 'line' }), [['mod', '二', '弐']]);
  eq(chg('一\n三', '一\n二\n三', { unit: 'line' }), [['add', '', '二\n']]);
});
test('追加した文を、文の切れ目で示す', () => eq(chg('雨だ。風だ。', '雨だ。雪だ。風だ。'), [['add', '', '雪だ。']]));
test('離れた段落の字と結び付けない', () => eq(chg('はじめに。\n\n猫が好きだ。\n\nおわりに。', 'はじめに。\n\n犬の話をする。\n\n猫が好きだ。\n\nおわりに。'), [['add', '', '犬の話をする。\n\n']]));
test('無視する違い', () => {
  const no = (a, b, ignore, unit) => eq(chg(a, b, { ignore, unit }), [], `${a} / ${b} ${unit}`);
  for (const u of UNITS) {
    no('文字 数を　数える', '文字数を数える', { space: true }, u);
    no('一行目\n二行目', '一行目二行目', { newline: true }, u);
    no('ＡＢＣ１２３ ｶﾞｲﾄﾞ！', 'ABC123　ガイド!', { width: true }, u);
    no('Hello World', 'hello world', { case: true }, u);
    no('か\u3099くせい', 'がくせい', {}, u);
  }
  eq(chg('①', '1', { ignore: { width: true } }), [['mod', '①', '1']], '別の字は同じにしない');
  assert.equal(chg('a b', 'ab').length, 1);
  /* 無視した空白のそばに足した語が、くっつかない */
  const a = 'foo bar', b = 'foo  new bar', s = compare(a, b, { unit: 'word', ignore: { space: true } });
  assert.match(finish(a, b, s, ['b'], 'a'), /^foo +new +bar$/);
});
test('どの組み合わせでも、つなぐと元の文章に戻る。すべて右を採ると右と一致する', () => {
  const r = rnd(7), P = ['あ', 'い', 'が', 'か\u3099', '。', '、', '\n', '\n', ' ', '　', 'A', 'a', 'ａ', 'ｶﾞ', 'ガ', '👍🏽', '👨‍👩‍👧', '漢', '字', 'word', '<b>', '\t', '🇯🇵', '\u200b'];
  const make = n => Array.from({ length: n }, () => P[r() * P.length | 0]).join('');
  for (let i = 0; i < 1500; i++) {
    const a = make(r() * 40 | 0), g = graphemes(a), cut = () => g[r() * g.length | 0];
    let b = r() < .3 ? make(r() * 40 | 0) : a; for (let k = r() * 4 | 0; k--;) { const x = cut(), y = cut(); b = b.slice(0, x) + make(r() * 3 | 0) + b.slice(Math.max(x, Math.min(y, x + 4))); }
    for (const unit of UNITS) whole(a, b, compare(a, b, { unit, ignore: Object.fromEntries(IGNORES.map(k => [k, r() < .4])) }));
  }
});
test('文字数', () => {
  const c = s => { const x = count(s); return [x.all, x.solid, x.paras, x.sents]; };
  eq(c(''), [0, 0, 0, 0]);
  eq(c('こんにちは。'), [6, 6, 1, 1]);
  eq(c('　私は👨‍👩‍👧と 行く。\n\n楽しい🎉！'), [14, 12, 2, 2]);
  eq(c('が'), [1, 1, 1, 1]); eq(c('か\u3099'), [1, 1, 1, 1]); eq(c('ｶﾞ'), [1, 1, 1, 1]);
  eq(c('🇯🇵👍🏽1️⃣👩🏽‍💻'), [4, 4, 1, 1]); eq(c('葛\u{e0100}𠮷'), [2, 2, 1, 1]);
  eq(c('a\u200bb\ufeff'), [2, 2, 1, 1]); eq(c('　 \t'), [3, 0, 0, 0]);
  eq(c('彼は「はい。そうです。」と言った。'), [17, 17, 1, 1]); eq(c('円周率は3.14。Yes. No!'), [17, 16, 1, 3]);
  assert.equal(clean('\ufeffa\r\nb\rc'), 'a\nb\nc');
});
test('原稿用紙', () => {
  const p = s => { const x = count(s); return [x.rows, x.pages]; };
  eq(p(''), [0, 0]); eq(p('あ'.repeat(20)), [1, 1]); eq(p('あ'.repeat(21)), [2, 1]);
  eq(p('あ'.repeat(400)), [20, 1]); eq(p('あ'.repeat(401)), [21, 2]);
  eq(p('あ\n\nい\n'), [3, 1]); eq(p(Array(21).fill('あ').join('\n')), [21, 2]);
});
test('目標', () => {
  eq(goal(10, 0, 0), { st: 'none', by: 0 }); eq(goal(10, 20, 30), { st: 'short', by: 10 }); eq(goal(31, 20, 30), { st: 'over', by: 1 }); eq(goal(25, 20, 30), { st: 'ok', by: 5 });
});
test('文章を直しても、直していない所の選択を残す', () => {
  const ch = [{ a0: 1, a1: 2, b0: 1, b1: 2, v: 'b' }, { a0: 8, a1: 9, b0: 8, b1: 9, v: 'a' }];
  eq(carry(ch, 'a', '0123456789', '01234xx56789'), [ch[0], { ...ch[1], a0: 10, a1: 11 }]);
  eq(carry(ch, 'a', '0123456789', '0x23456789'), [ch[1]]);
});
test('違いの一覧は、文章を HTML として扱わない', () => {
  const a = '<script>alert(1)</script>は', b = '<img src=x onerror=alert(1)>が', h = report({ title: '<b>"題', a, b, segs: compare(a, b), picks: [] });
  assert.ok(!/<script|<img|<b>"/.test(h)); assert.match(h, /&#60;/);
});
