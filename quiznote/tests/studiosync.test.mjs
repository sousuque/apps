/* 一覧に分かれたもの（quizstudio）の合わせ方（../../quizsync.js）。通信はしない。決まりは ../SYNC.md の §10 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { COPIES, flatten, join, merged, noteOf, place, plan } from '../../quizsync.js';

const eq = assert.deepEqual, ok = assert.ok;
let clock = 1000, serial = 0;
const quiz = (id, question = '問' + id, answer = '答' + id, more) => ({ id, question, answer, genre: '', status: '完成', ...more });

/* サーバーのまね。番号が合うときだけ書ける */
const server = () => { const docs = new Map(); return { docs, write(i) { const d = docs.get(i.key); if ((d?.rev ?? 0) !== i.rev) return d ?? { data: null, rev: 0, changed: 0, gone: true }; docs.set(i.key, structuredClone({ data: i.data, rev: i.rev + 1, changed: i.changed, gone: !i.data })); return null; } }; };
/* 端末のまね。quizstudio と同じように、書くたびに前の中身と比べて、直した時刻と消した控えを残す */
class Device {
  constructor(S, lists = [], box = []) { this.S = S; this.lists = lists; this.box = box; this.wipe(); }
  wipe() { this.meta = new Map(); this.remotes = new Map(); this.changed = {}; this.removed = {}; this.first = true; this.joined = false; this.fresh = false; this.held = new Set(); this.asked = []; this.sure = false; }
  read() { return { lists: [...this.lists.map(l => ({ ...l, blank: !l.quizzes.length && l.name === 'メイン' })), { id: 'quiznote', name: 'quiznote から', fixed: true, quizzes: this.box }], changed: this.changed, removed: this.removed }; }
  write(w) { for (const { id, quizzes } of w.sets) { if (id === 'quiznote') { this.box = quizzes; continue; } const l = this.lists.find(l => l.id === id); if (l) l.quizzes = quizzes; else this.lists.push({ id, name: '', quizzes }); } if (w.index) this.lists = w.index.map(({ id, name }) => ({ id, name, quizzes: this.lists.find(l => l.id === id)?.quizzes ?? [] })); if (!this.lists.length) this.lists = [{ id: 'main', name: 'メイン', quizzes: [] }]; }
  list(id) { return id === 'quiznote' ? { quizzes: this.box } : this.lists.find(l => l.id === id); }
  /* 画面での操作 */
  set(id, quizzes) { const l = this.list(id), was = new Map(l.quizzes.map(q => [q.id, JSON.stringify(q)])), now = ++clock; for (const q of quizzes) { if (was.get(q.id) !== JSON.stringify(q)) this.changed[`${id}~${q.id}`] = now; delete this.removed[`${id}~${q.id}`]; was.delete(q.id); } for (const k of was.keys()) this.removed[`${id}~${k}`] = now; if (id === 'quiznote') this.box = quizzes; else l.quizzes = quizzes; }
  add(id, ...qs) { this.set(id, [...this.list(id).quizzes, ...qs]); }
  edit(id, q, patch) { this.set(id, this.list(id).quizzes.map(x => (x.id === q ? { ...x, ...patch } : x))); }
  del(id, ...ids) { this.set(id, this.list(id).quizzes.filter(q => !ids.includes(q.id))); }
  open(id, name, quizzes = []) { this.lists.push({ id, name, quizzes: [] }); this.changed[id] = ++clock; this.set(id, quizzes); }
  rename(id, name) { this.list(id).name = name; this.changed[id] = ++clock; }
  close(id) { this.set(id, []); this.lists = this.lists.filter(l => l.id !== id); this.removed[id] = ++clock; if (!this.lists.length) this.lists = [{ id: 'main', name: 'メイン', quizzes: [] }]; }
  move(from, to, id) { const q = this.list(from).quizzes.find(q => q.id === id); this.add(to, q); this.del(from, id); }
  /* 同期の 1 回分（quizsync.js の round と同じ順）。何もすることがなければ true */
  round(hear = () => true, cut = 0) { // hear 届くもの、cut 送るのが途中で切れるまでの数
    for (const [k, d] of this.S.docs) if (hear(k) && !(this.remotes.get(k)?.rev > d.rev)) this.remotes.set(k, structuredClone(d));
    if (this.first && !this.joined) { const j = join(this.read(), this.remotes, () => 'new' + ++serial); if (j) this.write(j); this.joined = true; }
    const p = plan(this.read(), this.meta, this.remotes, { first: this.first, fresh: this.fresh, held: this.held, alive: this.alive ??= new Set(), sure: this.sure, now: ++clock });
    if (p.ask.length) { this.asked.push(p.ask.length); if (this.yes) this.sure = true; else p.restore = p.ask; }
    const look = k => { const d = this.S.docs.get(k) ?? { data: null, rev: 0, changed: 0, gone: true }; if (d.rev === this.meta.get(k)?.rev) this.alive.add(k); else this.remotes.set(k, structuredClone(d)); };
    if (p.restore.length) { for (const k of p.restore) { this.meta.delete(k); look(k); } return false; }
    if (p.ask.length) return false;
    if (p.fetch.length) { p.fetch.forEach(look); return false; }
    for (const k of p.stamp) this.changed[k] = clock;
    const idle = !p.put.size && !p.copies.length && !p.notes.size && !p.push.length && !p.gone.length;
    if (idle) { if (!p.wait) { this.changed = {}; this.removed = {}; this.first = this.fresh = this.sure = false; this.alive.clear(); } return true; }
    if (p.put.size || p.copies.length) this.write(merged(this.read(), p));
    for (const [k, n] of p.notes) this.meta.set(k, n);
    let missed = 0;
    const send = i => { if (cut && !--cut) missed = cut = Infinity; if (missed === Infinity) return; const d = this.S.write(i); if (d) { missed++; this.remotes.set(i.key, structuredClone(d)); } else { this.meta.set(i.key, noteOf(i.rev + 1, i.data, this.meta.get(i.key))); this.remotes.delete(i.key); } };
    p.push.forEach(send); if (!missed) p.gone.forEach(send);
    return false;
  }
  sync() { for (let n = 0; n < 60; n++) if (this.round()) return this; throw new Error('いつまでも終わらない'); }
  names() { return Object.fromEntries(this.lists.map(l => [l.name, l.quizzes.map(q => q.question)])); }
}
const settle = (...ds) => { for (let i = 0; i < 4; i++) ds.forEach(d => d.sync()); };
const same = (...ds) => { const f = d => { const s = d.lists.filter(l => l.quizzes.length || l.name !== 'メイン').map(l => [l.id, l.name, l.quizzes]); return [s, d.box]; }; for (const d of ds.slice(1)) eq(f(d), f(ds[0])); };
const main = (...qs) => [{ id: 'main', name: 'メイン', quizzes: qs }];
const pair = (...qs) => { const S = server(), a = new Device(S, main(...qs)), b = new Device(S, main()); settle(a, b); same(a, b); return [a, b, S]; };

test('並び順の数は、動かしたものと足したものだけが変わる', () => {
  const at = p => k => p[k];
  eq(place(['a', 'b', 'c'], at({}), 0), [1, 2, 3]); eq(place(['a', 'b', 'c'], at({ a: 1, b: 2 }), 7), [1, 2, 8]);
  eq(place(['a', 'x', 'b'], at({ a: 1, b: 2 }), 2), [1, 1.5, 2]); eq(place(['x', 'a'], at({ a: 1 }), 1), [0, 1]);
  eq(place(['c', 'a', 'b'], at({ a: 1, b: 2, c: 3 }), 3), [0, 1, 2]); eq(place(['b', 'c', 'a'], at({ a: 1, b: 2, c: 3 }), 3), [2, 3, 4]);
});
test('はじめてつなぐ：片方だけにあるものは、両方に出る。空の「メイン」は送らない', () => {
  const [a, b, S] = pair(quiz('1'), quiz('2'));
  eq(b.names(), { メイン: ['問1', '問2'] });
  const S2 = server(); new Device(S2, main()).sync(); eq(S2.docs.size, 0); ok(S.docs.has('main'));
});
test('はじめてつなぐ：「main」の中身がまったく別なら、別の一覧で残す。同じ番号があれば合わせる', () => {
  const S = server(), a = new Device(S, main(quiz('1'))), b = new Device(S, main(quiz('9'))); settle(a, b); same(a, b);
  eq(b.names(), { メイン: ['問1'], 'メイン（この端末）': ['問9'] });
  const T = server(), c = new Device(T, main(quiz('1'), quiz('2'))), d = new Device(T, main(quiz('1'), quiz('3'))); settle(c, d); same(c, d); eq(c.names(), { メイン: ['問1', '問2', '問3'] });
});
test('はじめてつなぐ：同じ CSV を両方で開いていても、2 倍にならない。1 問でも違えば両方残す', () => {
  const csv = p => [quiz(p + '1', '甲', 'x'), quiz(p + '2', '乙', 'y'), quiz(p + '3', '甲', '別')], S = server();
  const a = new Device(S, [{ id: 'la', name: '大会', quizzes: csv('a') }]), b = new Device(S, [{ id: 'lb', name: '大会', quizzes: csv('b') }]);
  settle(a, b); same(a, b); eq(b.names(), { 大会: ['甲', '乙', '甲'] }); eq(b.lists[0].id, 'la');
  const c = new Device(S, [{ id: 'lc', name: '大会', quizzes: csv('c').slice(0, 2) }]); settle(c, a); eq(c.lists.map(l => l.quizzes.length).sort(), [2, 3]); same(a, c);
  /* 片方は「メイン」に読み込んだとき */
  const T = server(), d = new Device(T, [{ id: 'main', name: '大会', quizzes: csv('d') }]), e = new Device(T, [...main(), { id: 'le', name: '大会', quizzes: csv('e') }]); settle(d, e); same(d, e); eq(e.lists.length, 1);
  const U = server(), f = new Device(U, [{ id: 'lf', name: '大会', quizzes: csv('f') }]), g = new Device(U, [{ id: 'main', name: '大会', quizzes: csv('g') }]); settle(f, g); same(f, g); eq(g.lists.length, 1);
  const V = server(), h = new Device(V, [{ id: 'main', name: '大会', quizzes: csv('h') }]), i = new Device(V, [{ id: 'main', name: '私の', quizzes: [quiz('z')] }, { id: 'li', name: '大会', quizzes: csv('i') }]); settle(h, i); same(h, i); eq(i.names(), { '私の（この端末）': ['問z'], 大会: ['甲', '乙', '甲'] });
});
test('片方で足す・直す・消す・移す・名前を変える', () => {
  const [a, b] = pair(quiz('1'), quiz('2'), quiz('3'));
  a.add('main', quiz('4')); a.edit('main', '1', { answer: '新' }); a.del('main', '2'); a.open('l2', '大会'); a.move('main', 'l2', '3'); a.rename('main', '練習');
  settle(a, b); same(a, b); eq(b.names(), { 練習: ['問1', '問4'], 大会: ['問3'] }); eq(b.list('main').quizzes[0].answer, '新');
  b.set('main', [...b.list('main').quizzes].reverse()); settle(b, a); same(a, b); eq(a.names()['練習'], ['問4', '問1']);
});
test('両方で直したら、新しいほうを残し、負けたほうの写しを 1 つだけ残す', () => {
  for (const order of [0, 1]) {
    const [a, b] = pair(quiz('1'), quiz('2'));
    a.edit('main', '1', { answer: '甲' }); b.edit('main', '1', { answer: '乙' }); if (order) settle(b, a); else settle(a, b);
    same(a, b); eq(a.list('main').quizzes[0].answer, '乙'); eq(a.list(COPIES).quizzes.map(q => [q.answer, /^1-x\w+$/.test(q.id)]), [['甲', true]]);
  }
  const [a, b] = pair(quiz('1')); a.edit('main', '1', { answer: '同' }); b.edit('main', '1', { answer: '同' }); settle(a, b); same(a, b); eq(a.lists.length, 1);
  a.set('main', [quiz('0'), ...a.list('main').quizzes]); b.edit('main', '1', { answer: '次' }); settle(a, b); same(a, b); eq(a.lists.length, 1, '並びだけの違いは、ぶつかったとみなさない');
});
test('片方で消し、もう片方で直したら、直したほうを残す。消しただけなら消える', () => {
  for (const order of [0, 1]) { const [a, b] = pair(quiz('1'), quiz('2'), quiz('3')); a.del('main', '1', '2'); b.edit('main', '1', { answer: '直' }); if (order) settle(b, a); else settle(a, b); same(a, b); eq(a.list('main').quizzes.map(q => [q.id, q.answer]), [['1', '直'], ['3', '答3']]); }
});
test('片方で一覧を消し、もう片方で中を足した・直したら、一覧を戻してそれだけを入れる', () => {
  for (const order of [0, 1, 2]) {
    const S = server(), a = new Device(S, [...main(quiz('m')), { id: 'l', name: '大会', quizzes: [quiz('1'), quiz('2'), quiz('3')] }]), b = new Device(S, main()), c = new Device(S, main()); settle(a, b, c);
    a.close('l'); b.edit('l', '1', { answer: '直' }); b.add('l', quiz('4')); settle(...[[a, b, c], [b, a, c], [a, c, b]][order]); same(a, b, c);
    eq(c.names(), { メイン: ['問m'], 大会: ['問1', '問4'] });
    a.close('l'); settle(...[[a, b, c], [a, c, b], [a, b, c]][order]); same(a, b, c); eq(c.lists.length, 1);
  }
});
test('一覧を消した知らせと、中の問題の知らせが、ばらばらに届いても戻さない', () => {
  const S = server(), a = new Device(S, [...main(quiz('m')), { id: 'l', name: '大会', quizzes: [quiz('1'), quiz('2')] }]), b = new Device(S, main()); settle(a, b);
  a.close('l'); a.sync(); for (let i = 0; i < 4; i++) b.round(k => !k.includes('~')); settle(b, a); same(a, b); eq(a.lists.length, 1);
  /* 消した端末が知らない問題が、サーバーに入っていた */
  a.open('k', '別', [quiz('1')]); settle(a, b); a.close('k'); b.add('k', quiz('7')); for (const x of ['k~7']) { const i = { key: x, data: { q: quiz('7'), pos: 9 }, changed: 1, rev: 0 }; S.write(i); } settle(a, b); same(a, b); eq(a.names()['別'], ['問7']);
  /* 問題が、一覧より先に届く */
  a.open('j', '後', [quiz('1')]); a.sync(); b.round(k => k.includes('~')); settle(b, a); same(a, b); eq(b.names()['後'], ['問1']);
});
test('一覧の名前は、新しいほう。片方が消していれば、消すほう', () => {
  const [a, b] = pair(quiz('1')); a.rename('main', '甲'); b.rename('main', '乙'); settle(a, b); same(a, b); eq(a.lists[0].name, '乙');
  a.open('l', '空'); settle(a, b); a.rename('l', '名'); b.close('l'); settle(a, b); same(a, b); eq(a.lists.length, 1);
});
test('「quiznote から」は、新しいほうにして写しを残さない', () => {
  const S = server(), a = new Device(S, main(), [quiz('qn-1')]), b = new Device(S, main(), [quiz('qn-1'), quiz('qn-2')]); settle(a, b); same(a, b); eq(a.box.length, 2);
  a.edit('quiznote', 'qn-1', { answer: '甲' }); b.edit('quiznote', 'qn-1', { answer: '乙' }); settle(a, b); same(a, b); eq([a.box[0].answer, a.lists.length], ['乙', 1]);
  a.del('quiznote', 'qn-1', 'qn-2'); settle(a, b); same(a, b); eq(b.box, []);
});
test('片方で移し、もう片方で元を直したら、両方に残る', () => {
  const [a, b] = pair(quiz('1'), quiz('2')); a.open('l', '大会'); settle(a, b); a.move('main', 'l', '1'); b.edit('main', '1', { answer: '直' }); settle(a, b); same(a, b);
  eq([a.list('main').quizzes.find(q => q.id === '1').answer, a.list('l').quizzes[0].answer], ['直', '答1']);
});
test('画面で消したものは、いくら多くても確かめずに伝わる', () => {
  const [a, b] = pair(...Array.from({ length: 50 }, (_, i) => quiz('q' + i))); a.del('main', ...a.list('main').quizzes.slice(5).map(q => q.id)); settle(a, b); same(a, b); eq([b.list('main').quizzes.length, a.asked], [5, []]);
  a.del('main', ...a.list('main').quizzes.map(q => q.id)); settle(a, b); eq(b.list('main').quizzes, []);
});
test('控えのない消失：丸ごとなら取り直し、多ければ尋ねる', () => {
  const qs = Array.from({ length: 50 }, (_, i) => quiz('q' + i)), [a, b] = pair(...qs); a.open('l', '小', [quiz('1')]); settle(a, b);
  a.list('l').quizzes = []; settle(a, b); same(a, b); eq(a.list('l').quizzes.length, 1);
  a.lists = main(); a.box = []; settle(a, b); same(a, b); eq([a.list('main').quizzes.length, a.lists.length], [50, 2], '端末の中身だけが消えた');
  a.list('main').quizzes = a.list('main').quizzes.slice(0, 10); settle(a, b); eq([a.asked, a.list('main').quizzes.length], [[40], 50], '戻す');
  a.yes = true; a.list('main').quizzes = a.list('main').quizzes.slice(0, 10); settle(a, b); eq([a.asked.length, b.list('main').quizzes.length], [2, 10], '消す');
  a.wipe(); a.lists = main(); settle(a, b); same(a, b); eq(a.lists.length, 2, '覚え書きも丸ごと消えた');
  a.lists = [{ id: 'main', name: 'メイン', quizzes: a.list('main').quizzes }, { id: 'l', name: '復元した一覧', quizzes: a.list('l').quizzes }]; settle(a, b); eq(b.list('l').name, '小', '仮の名前は伝えない');
});
test('止めている間に消したものは戻り、直したものは送る', () => {
  const [a, b] = pair(quiz('1'), quiz('2'), quiz('3')); a.open('l', '大会', [quiz('4')]); settle(a, b);
  a.lists = [{ id: 'main', name: 'メイン', quizzes: [quiz('1', '問1', '止めて直した'), quiz('3')] }]; a.fresh = true; settle(a, b); same(a, b); eq([b.list('main').quizzes.map(q => q.answer), b.lists.length], [['止めて直した', '答2', '答3'], 2]);
});
test('編集中の問題は待たせ、終わったら合わせる。編集中に一覧ごと消されても残る', () => {
  const [a, b] = pair(quiz('1'), quiz('2')); a.held.add('main~1'); b.edit('main', '1', { answer: '届いた' }); b.del('main', '2'); b.sync(); a.sync(); eq(a.list('main').quizzes.map(q => q.answer), ['答1']);
  a.edit('main', '1', { answer: '保存した' }); a.held.clear(); settle(a, b); same(a, b); eq([a.list('main').quizzes[0].answer, a.list(COPIES).quizzes[0].answer], ['保存した', '届いた']);
  const [c, d] = pair(quiz('1'), quiz('2')); c.open('l', '大会', [quiz('5'), quiz('6')]); settle(c, d); c.held.add('l~5'); d.close('l'); d.sync(); c.sync(); eq(c.names()['大会'], ['問5']); c.edit('l', '5', { answer: '保存' }); c.held.clear(); settle(c, d); same(c, d); eq(d.names()['大会'], ['問5']);
});
test('書けなかったものは「消した」と扱わない', () => {
  const [a, b, S] = pair(quiz('1')); b.add('main', quiz('2')); b.sync(); const w = a.write; let n = 0; a.write = () => { n++; };
  for (const [k, d] of S.docs) a.remotes.set(k, structuredClone(d)); const p = plan(a.read(), a.meta, a.remotes); eq([...p.put.keys()], ['main~2']); eq([p.gone, p.push], [[], []]); a.write = w; settle(a, b); same(a, b); eq(b.list('main').quizzes.length, 2);
});
/* 3 台ででたらめに操作して、いつもそろうことと、書いた内容がどこかに残ることを確かめる。見たうえで直し直した・消した内容は、残らなくてよい */
test('でたらめな操作でも、そろい、失わない', () => {
  let seed = +(process.env.SEED ?? 7); const rnd = n => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) % n; }, pick = a => a[rnd(a.length)];
  for (let run = 0; run < +(process.env.RUNS ?? 80); run++) {
    const S = server(), ds = Array.from({ length: 3 }, (_, d) => new Device(S, main(...Array.from({ length: rnd(4) }, (_, i) => quiz(`${run}-${rnd(2) ? d : 's'}-${i}`)))));
    const start = ds.flatMap(d => d.lists[0].quizzes.map(q => q.question)); settle(...ds); same(...ds);
    for (const t of start) ok(ds[0].lists.some(l => l.quizzes.some(q => q.question === t)), `${run}: はじめの「${t}」`);
    for (let step = 0; step < 6; step++) {
      const wrote = new Set(), dead = new Set();
      for (let n = 0; n < 7; n++) {
        const d = pick(ds), l = pick(d.lists), q = l.quizzes.length ? pick(l.quizzes) : null, id = `${run}-n${step}-${n}`, x = rnd(12);
        if (x < 3) d.add(l.id, quiz(id)); else if (x < 6 && q) { d.edit(l.id, q.id, { answer: id }); dead.add(q.answer); wrote.add(id); } else if (x === 6 && q) { d.del(l.id, q.id); dead.add(q.answer); } else if (x === 7) d.open('l' + id, '一覧' + id, [quiz(id)]);
        else if (x === 8 && d.lists.length > 1) { l.quizzes.forEach(q => dead.add(q.answer)); d.close(l.id); } else if (x === 9 && q && d.lists.length > 1) { const to = pick(d.lists.filter(y => y !== l)); if (!to.quizzes.some(y => y.id === q.id)) d.move(l.id, to.id, q.id); } else if (x === 10) d.rename(l.id, '名' + id); else d.round(() => rnd(5) > 0, x === 11 ? 1 + rnd(3) : 0);
      }
      settle(...[...ds].sort(() => rnd(3) - 1)); settle(...ds); same(...ds);
      for (const a of wrote) if (!dead.has(a)) ok(ds[0].lists.some(l => l.quizzes.some(q => q.answer === a)), `${run}/${step}: 直した「${a}」がない`);
    }
  }
});
