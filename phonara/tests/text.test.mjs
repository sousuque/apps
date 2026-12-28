import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL, CONSONANTS, VOWELS, DIACRITICS, search, isMark, LANGS, upper, find, codes } from '../js/ipa.js';
import { units, insert, erase, strip, fromXsampa, pinyin, order } from '../js/text.js';
const eq = assert.deepEqual, N = s => s.normalize('NFD');

test('IPA の表（2020 年版）の記号がそろっている', () => {
  eq(CONSONANTS.length, 59); eq(VOWELS.length, 28);
  const want = 'pbtdʈɖcɟkɡqɢʔmɱnɳɲŋɴʙrʀⱱɾɽɸβfvθðszʃʒʂʐçʝxɣχʁħʕhɦɬɮʋɹɻjɰlɭʎʟʘǀǃǂǁɓɗʄɠʛʼʍwɥʜʢʡɕʑɺɧiyɨʉɯuɪʏʊeøɘɵɤoəɛœɜɞʌɔæɐaɶɑɒˈˌːˑ|‖.‿˥˦˧˨˩ꜜꜛ↗↘ʰʷʲˠˤⁿˡ˞\u0325\u030a\u032c\u0339\u031c\u031f\u0320\u0308\u033d\u0329\u032f\u0324\u0330\u033c\u0334\u031d\u031e\u0318\u0319\u032a\u033a\u033b\u0303\u031a\u0306\u030b\u0301\u0304\u0300\u030f\u030c\u0302\u1dc4\u1dc5\u1dc8\u0361\u035c';
  eq([...want].filter(c => !find(c)).map(codes), []);
  eq(ALL.length, new Set(ALL.map(o => o.s)).size, '同じ記号が 2 つない');
  for (const o of ALL) assert.ok(o.ja && o.en, o.s);
  eq(find('ɡ').s.codePointAt(0), 0x261, 'g は IPA の字');
  eq(find('ǃ').s.codePointAt(0), 0x1c3); eq(find('ː').s.codePointAt(0), 0x2d0); eq(find('ʼ').s.codePointAt(0), 0x2bc);
});
test('名前で探せる', () => {
  eq(search('無声両唇破裂音').map(o => o.s), ['p']);
  eq(search('無声 両唇').map(o => o.s).includes('ɸ'), true);
  eq(search('voiced velar plosive')[0].s, 'ɡ');
  eq(search('しゅわ')[0].s, 'ə'); eq(search('シュワ')[0].s, 'ə'); eq(search('tS)')[0].s, 't͡ʃ'); eq(search('U+0283')[0].s, 'ʃ'); eq(search('ŋ')[0].ja, '有声軟口蓋鼻音'); eq(search('そんなものはない'), []);
});
test('結合文字は、打つ順によらず同じ並びになる', () => {
  const put = (t, ...s) => s.reduce((a, c) => { const r = insert(a.text, a.pos, a.pos, c); return r; }, { text: t, pos: t.length }).text;
  eq(put('a', '\u0303', '\u0330'), 'a\u0330\u0303'); eq(put('a', '\u0330', '\u0303'), 'a\u0330\u0303');
  eq(put('t', '\u0361', '\u032a'), 't\u032a\u0361'); eq(put('l', '\u0329', '\u0334'), 'l\u0334\u0329');
  eq(put('ç', '\u030a'), 'ç\u030a'); eq(put('é', '\u0330'), 'e\u0330\u0301');
  eq(put('e', '\u0303', '\u0301'), 'e\u0303\u0301', '同じ段どうしは打った順（内側から）'); eq(put('a', '\u0303', '\u0303'), 'a', 'もう一度押すと外れる');
  eq(insert('', 0, 0, '\u0325').text, '◌\u0325'); eq(insert('a ', 2, 2, '\u0325').text, 'a ◌\u0325');
  eq(insert('tʃa', 0, 2, '\u0361').text, 't\u0361ʃa', '選んだ 2 文字を結ぶ');
  eq(insert('abc', 1, 1, '\u0303'), { text: 'a\u0303bc', pos: 2 });
});
test('見た目の 1 文字ずつ消える', () => {
  const t = 'ã\u0330t\u032a\u0361ʃʰe\u0303'; let r = { text: t, pos: t.length }; const seen = [];
  while (r.text) { r = erase(r.text, r.pos, r.pos); seen.push(r.text); }
  eq(seen, ['ã\u0330t\u032a\u0361ʃʰ', 'ã\u0330t\u032a\u0361ʃ', 'ã\u0330', '']);
  eq(erase('ae\u0303b', 1, 1, true), { text: 'ab', pos: 1 }); eq(erase('👨‍👩‍👧a', 8, 8).text, 'a'); eq(erase('abc', 0, 2), { text: 'c', pos: 0 }); eq(erase('abc', 0, 0), { text: 'abc', pos: 0 });
  eq(units('t͡ʃa').length, 2); eq(strip('ɛ\u0330\u0303', 3).text, 'ɛ\u0330'); eq(strip('tʰ', 2).text, 't'); eq(strip('é', 1).text, 'e'); eq(strip('a', 1).text, 'a'); eq(strip('ç', 1).text, 'ç');
});
test('X-SAMPA', () => {
  for (const [x, i] of [['"fEdr@l', 'ˈfɛdrəl'], ['s\\in_}', 'ɕin̚'], ['t`s`)', 'ʈ͡ʂ'], ['tS)_h', 't͡ʃʰ'], ['r\\`', 'ɻ'], ['b_<a:', 'ɓaː'], ['E~_k', N('ɛ\u0303\u0330')], ['|\\|\\', 'ǁ'], ['||', '‖'], ['G\\_<', 'ʛ'], ['a_H_T', 'a᷄'], ['a_B_L', 'a᷅'], ['a_R_F', 'a᷈'], ['n=', 'n̩'], ['k_>', 'kʼ'], ['@`', 'ɚ'], ['?\\', 'ʕ'], ['_?\\', 'ˤ'], ['<R>', '↗'], ['(t)a', '(t)a'], ['3\\ 3 {', 'ɞ ɜ æ'], ['J\\_<', 'ʄ'], ['C', 'ç'], ['o:\\', 'oˑ'], ['a-i', 'ai']]) eq(fromXsampa(x), i, x);
  for (const o of ALL) if (o.xs && !isMark(o.s)) eq(fromXsampa(o.xs), o.s, o.xs);
  for (const o of ALL) if (o.xs && isMark(o.s)) eq(fromXsampa('a' + o.xs), order('a' + o.s), o.xs);
});
test('言語別の文字とピンイン', () => {
  const all = id => LANGS.find(l => l.id === id).rows.flatMap(r => r[1]).join('');
  for (const [id, s] of [['de', 'äöüß'], ['fr', 'àâæçéèêëîïôœùûüÿ'], ['es', 'áéíóúüñ¿¡'], ['pl', 'ąćęłńóśźż'], ['tr', 'çğıiöşü'], ['vi', 'ăâđêôơưếựỹẫọ'], ['zh', 'āáǎàǖǘǚǜ']]) for (const c of s) assert.ok(all(id).includes(c), id + c);
  eq(all('vi').normalize('NFC'), all('vi')); eq([upper('i', 'tr'), upper('ı', 'tr'), upper('ß', 'de'), upper('ế', 'vi'), upper('¿', 'es')], ['İ', 'I', 'ẞ', 'Ế', '¿']);
  for (const [a, b] of [['ni3 hao3', 'nǐ hǎo'], ['lv4', 'lǜ'], ['nu:3', 'nǚ'], ['zhong1guo2', 'zhōngguó'], ['gui4', 'guì'], ['liu2', 'liú'], ['dou1', 'dōu'], ['xue2', 'xué'], ['ma5', 'ma'], ['Er4', 'Èr'], ['hello', 'hello'], ['xiong2', 'xióng']]) eq(pinyin(a), b);
});
