/* node --test quiznote/tests/*.test.mjs */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../js/core.js';

const q = o => ({ ...C.fresh(''), ...o });

test('段階：足りないものは、下の段階の条件も含めて出す', () => {
  assert.deepEqual(C.missing(q({ memo: 'a' })), []);
  assert.deepEqual(C.missing(q({ stage: 'draft' })), ['問題文', '答え']);
  assert.deepEqual(C.missing(q({ stage: 'draft', question: ' \n', answer: 'x' })), ['問題文']);
  const d = q({ question: 'Q', answer: '富士山' });
  assert.deepEqual(C.missing(d, 'checked'), ['出典', '確認日']);
  assert.deepEqual(C.missing({ ...d, sources: [{ title: '本', url: '', checked: '' }] }, 'checked'), ['確認日']);
  assert.deepEqual(C.missing({ ...d, sources: [{ title: '', url: '', checked: '2026-12-26' }] }, 'checked'), ['出典', '確認日'], '確認日だけでは出典にならない');
  const s = [{ title: '本', url: '', checked: '2026-12-26' }];
  assert.deepEqual(C.missing({ ...d, sources: s }, 'done'), ['読み', '別解の確認']);
  assert.deepEqual(C.missing({ ...d, sources: s, answer: 'エッフェル とう' }, 'done'), ['別解の確認'], 'かなだけの答えは読みが要らない');
  assert.deepEqual(C.missing({ ...d, sources: s, yomi: 'ふじさん', altsChecked: true }, 'done'), []);
});

test('文字数：見た目の 1 文字を 1 字と数え、空白と改行は数えない', () => {
  assert.equal(C.countChars('👩‍🚀と𠮷野家\nが　い た'), 8);
  assert.equal(C.countChars('日本で一番高い山は何でしょう？'), 15);
  assert.equal(C.countChars(''), 0);
});

test('読み上げ時間：「、」は 1 字分、「。？！」は 2 字分を足し、最後の記号には足さない', () => {
  assert.equal(C.readTime('オーケストラでチューニングの基準の音を出す、2枚のリードを使う木管楽器は何でしょう？', 150), 6.45);
  assert.equal(C.readTime('あ。い？', 100), .6);
  assert.equal(C.readTime('', 100), 0);
  const s = C.schedule('あ、\nい', 100);
  assert.deepEqual(s.map(c => c.at), [100, 200, 200, 400]);
  assert.equal(s.at(-1).end, 4);
});

test('印：問題文を直しても追いかける', () => {
  const o = '日本で一番高い山は何でしょう？', show = (t, p) => (p == null ? t : t.slice(0, p) + '／' + t.slice(p));
  const to = t => show(t, C.movePoint(7, o, t));
  assert.equal(to('世界で一番高い山は何でしょう？'), '世界で一番高い／山は何でしょう？');
  assert.equal(to('ところで日本で一番高い山は何でしょう？'), 'ところで日本で一番高い／山は何でしょう？');
  assert.equal(to('日本で一番高い山はどこでしょう？'), '日本で一番高い／山はどこでしょう？');
  assert.equal(to('日本で2番目に高い建物は？'), '日本で2番目に高い建物は／？', '印をまたいで一度に替えたら、替えた部分の直後');
  let p = 7, t = o; // 打つたびに呼ばれるので、離れた 2 か所を順に直しても印は残る
  for (const n of ['日本で2番目に高い山は何でしょう？', '日本で2番目に高い建物は何でしょう？', '日本で2番目に高い建物は？']) { p = C.movePoint(p, t, n); t = n; }
  assert.equal(show(t, p), '日本で2番目に高い／建物は？');
  assert.equal(to(''), '');
  assert.equal(C.movePoint(null, 'a', 'b'), null);
  assert.equal(C.movePoint(7, o, '日本で'), 3);
});

test('印：文字の途中には置かない。動かすときは空白と改行を飛ばす', () => {
  assert.equal(C.snap('𠮷野家', 1), 2);
  assert.equal(C.snap('👩‍🚀と', 3), 5);
  assert.equal(C.snap('あ', 9), 1);
  assert.equal(C.snap('あ', 0), null);
  assert.equal(C.stepPoint('あ\nい', 1, 1), 3);
  assert.equal(C.stepPoint('あ\nい', 3, -1), 1);
  assert.equal(C.stepPoint('あ\nい', 3, 1), 3);
  assert.equal(C.stepPoint('あい', null, 1), 1);
  assert.equal(C.stepPoint('', null, 1), null);
});

test('答え：SPEC §7.2 の表', () => {
  const same = (a, b) => C.answerKey(a) === C.answerKey(b);
  for (const [a, b] of [['ベートーヴェン', 'ベートーベン'], ['J.S.バッハ', 'J・S・バッハ'], ['『坊っちゃん』', '坊っちゃん'], ['ＤＮＡ', 'dna'], ['レオナルド・ダ・ヴィンチ', 'れおなるど だ びんち']]) assert.ok(same(a, b), a + ' = ' + b);
  for (const [a, b] of [['3.14', '314'], ['C++', 'C'], ['-2', '2'], ['コーヒー', 'コーヒ']]) assert.ok(!same(a, b), a + ' ≠ ' + b);
  assert.equal(C.answerKey('・'), '・', 'すべて消えたら、除く前の文字');
});

test('重複：答え・別解・読みの重なり', () => {
  const a = q({ answer: '林檎', yomi: 'りんご' });
  assert.ok(C.sameAnswer(a, q({ answer: 'リンゴ' })));
  assert.ok(C.sameAnswer(a, q({ answer: 'アップル', alts: ['林檎'] })));
  assert.ok(!C.sameAnswer(q({ answer: '橋', yomi: 'はし' }), q({ answer: '箸', yomi: 'はし' })), '読みどうしだけでは知らせない');
  assert.ok(C.sameAnswer(q({ memo: '林檎' }), a), '答えのない種は、メモを答えとみなす');
  assert.ok(!C.sameAnswer(q({ memo: '' }), q({ memo: '' })));
  const all = [a, q({ answer: 'リンゴ' }), q({ answer: '橋', yomi: 'はし' }), q({ answer: '箸', yomi: 'はし' }), q({ answer: 'はと', yomi: 'はと' })];
  assert.deepEqual([...C.sameAnswerIds(all)].sort(), [all[0].id, all[1].id].sort());
  /* 1 つずつ比べた結果と、まとめて出した結果が一致する */
  const w = ['ア', 'あ', '亜', 'い', '胃', 'う'], many = Array.from({ length: 60 }, (_, i) => q({ answer: w[i % 6], yomi: ['あ', '', 'い', 'う'][i % 4], alts: i % 7 ? [] : ['え' + i] }));
  assert.deepEqual([...C.sameAnswerIds(many)].sort(), many.filter(x => many.some(y => x !== y && C.sameAnswer(x, y))).map(x => x.id).sort());
});

test('重複：言い換えと、型が同じ別の問題を分ける', () => {
  const kind = (a, b) => C.compare(q(a), q(b))?.kind;
  const A = { question: '「吾輩は猫である」「坊っちゃん」などの作品で知られる小説家は誰でしょう？', answer: '夏目漱石' };
  assert.equal(kind(A, { question: '『坊っちゃん』『吾輩は猫である』などの小説で知られる作家は誰でしょう？', answer: '夏目 漱石' }), 'same');
  assert.equal(kind(A, { question: '本名を金之助という、「こころ」を書いた文豪は誰？', answer: '夏目漱石' }), 'answer');
  assert.equal(kind(A, { question: '「雪国」「伊豆の踊子」などの作品で知られる小説家は誰でしょう？', answer: '川端康成' }), undefined);
  const s = { question: 'イタリア語で「だんだん強く」という意味の音楽用語は何でしょう？', answer: 'クレッシェンド' };
  assert.equal(kind(s, { question: 'イタリア語で「だんだん弱く」という意味の音楽用語は何でしょう？', answer: 'デクレッシェンド' }), 'text');
  assert.equal(kind({ question: '一番高い山は？', answer: 'a' }, { question: '一番高い山は？', answer: 'b' }), undefined, '10 字未満は比べない');
  const all = [q(A), q({ ...A, deleted: 1 }), q(s)];
  assert.equal(C.findDup(all[0], all).length, 0, 'ごみ箱と自分は除く');
});

test('検索：かな・全角・大文字の違いを気にせず、すべての言葉を含むものに絞る', () => {
  const x = q({ question: 'フジの名所は？', answer: 'DNA', explanation: '改行\nあり', sources: [{ title: '植物図鑑', url: '', checked: '' }], genre: '科学', level: 3 });
  const hit = (s, f = {}) => C.match(x, { terms: C.terms(s), ...f });
  for (const s of ['ふじ', 'ｄｎａ', '図鑑　ふじ', '', '改行', '科学']) assert.ok(hit(s), s);
  assert.ok(!hit('ふじ さくら'));
  assert.ok(!hit('dna改行'), '別の項目をまたいで見つけない');
  assert.ok(hit('', { genre: '科学', levels: new Set([3, 4]) }));
  assert.ok(!hit('', { levels: new Set([0]) }));
  assert.ok(!hit('', { genre: C.NO_GENRE }));
});

const full = () => q({
  stage: 'checked', memo: 'メモ', question: '1行目\n"引用"、カンマ,と「𠮷」\n\n=式 é à ç 👩‍🚀', answer: '富士山', yomi: 'ふじさん', alts: ['不二山', '富岳, "2"'], altsChecked: true,
  explanation: '解説,\n2行', sources: [{ title: '国土地理院', url: 'https://www.gsi.go.jp/', checked: '2026-12-26' }, { title: '本', url: '', checked: '' }], genre: '地理', level: 2, point: 3,
});

test('CSV：書き出して読み込むと、同じ問題になる', () => {
  const list = [full(), q({ memo: '一言' })], { items, bad } = C.fromCSV(C.toCSV(list));
  assert.equal(bad, 0);
  assert.deepEqual(items.map(i => i.q), list);
  assert.deepEqual(C.planImport(items, new Map(list.map(x => [x.id, x]))), { add: [], update: [], skip: 2 });
});

test('CSV：表計算ソフトで直したところだけを取り込む', () => {
  const a = full(), now = new Map([[a.id, a]]);
  const csv = C.toCSV([a]).replace('富士山', '不尽山');
  const p = C.planImport(C.fromCSV(csv).items, now, 9e12);
  assert.deepEqual(p.update, [{ id: a.id, patch: { answer: '不尽山', updated: 9e12 } }]);
  const later = new Map([[a.id, { ...a, answer: '高い山', updated: a.updated + 5e3 }]]);
  assert.equal(C.planImport(C.fromCSV(csv).items, later).skip, 1, '書き出したあとに直していたら、今のほうを残す');
  const part = C.fromCSV('id,question\r\n' + a.id + ',新しい文');
  assert.deepEqual(Object.keys(C.planImport(part.items, now).update[0].patch).sort(), ['point', 'question', 'updated'].filter(k => k !== 'point').sort(), 'ない列は消さない');
});

test('CSV：quizstudio のもの、見出しのないもの、読めない行', () => {
  const r = C.fromCSV('question,answer,genre,status\r\nQ1,A1,歴史,完成\r\nQ2,A2,,裏取り中\r\n,,歴史,\r\nQ3,,,作成途中\r\n');
  assert.deepEqual(r.items.map(i => [i.q.question, i.q.answer, i.q.stage]), [['Q1', 'A1', 'done'], ['Q2', 'A2', 'draft'], ['Q3', '', 'seed']]);
  assert.equal(r.bad, 1);
  assert.equal(C.fromCSV('問題,答え\nあ,い').items[0].q.answer, 'い');
  assert.equal(C.fromCSV('あ,い,う').items[0].q.genre, 'う');
  assert.equal(C.fromCSV('').items.length, 0);
  const known = q({ question: 'Q1', answer: 'A1' });
  const p = C.planImport([...r.items, ...r.items], new Map([[known.id, known]]));
  assert.deepEqual([p.add.length, p.skip], [2, 4], '同じ問題文と答えは、ファイルの中どうしでも足さない');
});

test('JSON：両方で足した問題を合わせても、減らず、重ならない', () => {
  const both = q({ memo: '両方', updated: 100 }), pc = new Map([both, q({ memo: 'PC' })].map(x => [x.id, x]));
  const phone = [{ ...both, answer: '直した', updated: 200 }, q({ memo: 'スマホ' })];
  const p = C.planImport(C.fromJSON(C.toJSON(phone)).items, pc);
  assert.deepEqual([p.add.map(x => x.memo), p.update], [['スマホ'], [{ id: both.id, patch: { answer: '直した', updated: 200 } }]]);
  const back = C.planImport(C.fromJSON(C.toJSON([{ ...both, answer: '古い', updated: 50 }])).items, pc);
  assert.equal(back.skip, 1);
  const del = C.planImport(C.fromJSON(C.toJSON([{ ...both, deleted: 300, updated: 300 }])).items, pc);
  assert.deepEqual(del.update[0].patch, { deleted: 300, updated: 300 }, '削除も伝わる');
});

test('JSON：ほかのファイルや壊れた中身は受け付けない', () => {
  for (const s of ['{', '{}', '{"app":"other","questions":[]}', '{"app":"quiznote","format":2,"questions":[]}']) assert.throws(() => C.fromJSON(s));
  const r = C.fromJSON(JSON.stringify({ app: 'quiznote', format: 1, questions: [null, 3, { question: '' }, { question: 'Q', id: '<script>', stage: 'x', level: 9, point: -1, alts: [1, 'a'], sources: [{ url: 'javascript:alert(1)', checked: '昨日' }], created: 'x' }] }));
  assert.equal(r.bad, 3);
  const x = r.items[0].q;
  assert.match(x.id, /^[\w-]{36}$/);
  assert.deepEqual([x.stage, x.level, x.point, x.alts, x.sources[0].checked], ['seed', null, null, ['a'], '']);
  assert.ok(!C.isLink(x.sources[0].url) && C.isLink('https://example.com/a'));
});

test('文字コード：UTF-8 で読めないときだけ Shift_JIS', () => {
  assert.equal(C.decode(new TextEncoder().encode('é à è ê ç ï')), 'é à è ê ç ï');
  assert.equal(C.decode(new Uint8Array([0x96, 0xe2, 0x91, 0xe8])), '問題');
});

test('速さ：1,000 問の検索と重複', () => {
  const w = '日本で最も高い山は何という名前でしょうか世界の歴史に残る出来事を次から選び答えなさい'.split(''), r = n => Array.from({ length: n }, () => w[Math.random() * w.length | 0]).join('');
  const all = Array.from({ length: 1000 }, (_, i) => q({ question: r(60), answer: '答え' + i, explanation: r(120) }));
  C.sameAnswerIds(all);
  let t = performance.now();
  for (let i = 0; i < 10; i++) all.filter(x => C.match(x, { terms: C.terms('山は 名前') }));
  assert.ok((performance.now() - t) / 10 < 20);
  t = performance.now();
  for (const _ of C.scanText(all));
  assert.ok(performance.now() - t < 1000);
});

test('重複：全問をまとめて調べた結果が、1 組ずつ比べた結果と一致する', () => {
  const w = ['日本で一番高い', '世界で最も長い', 'イタリア語で「だんだん', '山は', '川は', '強く」という', '弱く」という', '意味の音楽用語は', '何でしょう？', 'どこにある？'], r = () => w[Math.random() * w.length | 0];
  const all = Array.from({ length: 120 }, (_, i) => q({ question: r() + r() + r() + r(), answer: i % 5 ? '答え' + i % 40 : '' })), id = new Map(all.map((x, i) => [x.id, i]));
  const got = [], want = [];
  for (const { q: a, near } of C.scanText(all)) for (const b of near) got.push(id.get(b.id) + '-' + id.get(a.id));
  for (let i = 0; i < all.length; i++) for (let j = 0; j < i; j++) if (C.compare(all[i], all[j])?.kind === 'text') want.push(j + '-' + i);
  assert.ok(want.length > 20);
  assert.deepEqual(got.sort(), want.sort());
});

test('quizstudio へ送る：前に送ったものは入れ替え、ほかは残す', () => {
  const a = { ...full(), stage: 'done' }, b = q({ question: ' 問 ', answer: '答' }), other = { id: 'qn-other', question: 'x', answer: 'y' };
  const once = C.putStudio(JSON.stringify({ v: 1, items: [other, C.toStudio(a)] }), [{ ...a, answer: '直した' }, b]), items = JSON.parse(once).items;
  assert.deepEqual(items.map(x => [x.id, x.answer]), [['qn-other', 'y'], ['qn-' + a.id, '直した'], ['qn-' + b.id, '答']]);
  assert.deepEqual([items[2].question, items[2].status, items[1].alts, items[1].explanation], ['問', '作成途中', a.alts, a.explanation]);
  for (const raw of [null, '', '{', '{"items":3}', '[null]']) assert.equal(JSON.parse(C.putStudio(raw, [b])).items.length, 1, String(raw));
  assert.throws(() => C.putStudio('{"v":2,"items":[]}', [b]));
  assert.ok(C.canSend(b) && !C.canSend(q({ question: '問' })) && !C.canSend(q({ memo: 'm' })));
});
test('quizstudio へ送る：送る中身が変わったときだけ「変更あり」。印はファイルに入れない', () => {
  const a = full(), s = { ...a, sent: { at: 1, key: C.stamp(a) } };
  assert.deepEqual([C.sentState(a), C.sentState(s)], ['', 'sent']);
  assert.equal(C.sentState({ ...s, memo: '別', sources: [], level: 5, point: null, updated: 9e12 }), 'sent');
  for (const p of [{ question: 'x' }, { answer: 'x' }, { yomi: 'x' }, { alts: [] }, { explanation: 'x' }, { genre: 'x' }, { stage: 'done' }]) assert.equal(C.sentState({ ...s, ...p }), 'changed', Object.keys(p)[0]);
  assert.ok(!C.toJSON([s]).includes('"sent"'));
  assert.equal(C.clean(s).sent, undefined);
});
