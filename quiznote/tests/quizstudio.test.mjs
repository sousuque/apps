/* CSV を quizstudio の読み込み処理の実物で読み、文字や改行が崩れないことを確かめる。
   quizstudio の作りが変わって、ここで取り出せなくなったときも失敗する */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as C from '../js/core.js';

const html = readFileSync(new URL('../../quizstudio/index.html', import.meta.url), 'utf8');
const js = html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>'));
const cut = (from, to) => {
  const a = js.indexOf(from), b = js.indexOf(to, a);
  assert.ok(a >= 0 && b > a, `quizstudio の中に「${from.trim()}」が見つからない`);
  return js.slice(a, b);
};
const read = new Function([
  cut('  var QUESTION_TOKENS', '  var state = {'), cut('  function genId()', '  function escapeHtml'), cut('  function parseCSV', '  function unparseCSV'),
  cut('  function detectColumnMap', '  function processFiles'), 'return csvRowsToQuizzes;',
].join('\n'))();

test('quiznote の CSV を quizstudio で読む', () => {
  const Q = ['1行目\n2行目', '空行\n\nあり', '"引用"と""', 'カンマ, と、読点', '👩‍🚀と𠮷野家', '=1+1 は？', '-2 は？', 'タブ\tあり', 'é à è ê ç', "'一重' と `", '<b>&amp;</b>'];
  const list = Q.map((question, i) => ({ ...C.fresh('メモ, "' + i), question, answer: '答え"' + i + ',𠮷', genre: '言,葉', stage: C.STAGES[i % 4], yomi: 'よ,み', alts: ['別 1', '別2'], explanation: '解説\n"長い"' }));
  const got = read(new TextDecoder().decode(new TextEncoder().encode(C.toCSV(list))));
  assert.deepEqual(got.map(({ id, ...q }) => q),
    list.map(q => ({ question: q.question, answer: q.answer, genre: q.genre, yomi: q.yomi, alts: ['別 1', '別2'], explanation: q.explanation, status: { seed: '作成途中', draft: '作成途中', checked: '裏取り中', done: '完成' }[q.stage] })));
});

test('quizstudio の「CSVの型」を、そのまま quizstudio で読む', () => {
  const csv = new Function([
    cut('  var STATUS_OPTIONS', '\n'), cut('  function unparseCSV', '  // ---- status banner'), cut('  var CSV_HEADER', '  function exportList'),
    cut('  function downloadTemplate', '  el.templateBtn'),
    'var out; function showStatus() {} function downloadCSV(name, rows) { out = unparseCSV(rows); } downloadTemplate(); return out;',
  ].join('\n'))();
  const got = read(csv);
  assert.equal(got.length, 2);
  assert.ok(got.every(q => q.question.startsWith('（記入例）') && q.answer));
  assert.deepEqual([got[0].genre, got[0].status, got[0].yomi, got[0].alts], ['文学', '完成', 'なつめそうせき', ['漱石', '夏目金之助']]);
  assert.ok(got[0].explanation);
  assert.equal(got[1].status, '作成途中');
});
