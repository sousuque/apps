/* quizstudio の同期を、手元の試し用 Firebase（エミュレーター）と 2 つの Chrome で確かめる。本物には触れない。決まりは ../SYNC.md の §10
   RULES=(sousuque.com の firestore.rules) node quiznote/tests/studiosync.mjs [組の名前…]   firebase と java が要る。sync.mjs と同時には動かさない */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const eq = assert.deepEqual, ok = assert.ok;
if (process.argv[2] !== 'run') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'studiosync-test-'));
  fs.writeFileSync(path.join(dir, 'firestore.rules'), fs.readFileSync(process.env.RULES, 'utf8').replace(/email == '[^']+'/, "email == 'owner@sousuque.test'"));
  fs.writeFileSync(path.join(dir, 'firebase.json'), JSON.stringify({ firestore: { rules: 'firestore.rules' }, emulators: { auth: { host: '127.0.0.1', port: 9099 }, firestore: { host: '127.0.0.1', port: 8080 }, ui: { enabled: false }, singleProjectMode: true } }));
  spawn(`firebase emulators:exec --project demo-sousuque --only auth,firestore "node ${fileURLToPath(import.meta.url).replaceAll('\\', '/')} run ${process.argv.slice(2).join(' ')}"`, { cwd: dir, stdio: 'inherit', shell: true }).on('exit', c => process.exit(c ?? 1));
} else {
  setTimeout(() => { console.log('時間切れ'); process.exit(1); }, 15 * 60000).unref();
  const { run, clear, studio, open, wait } = await import('./lib.mjs');
  const who = (sub, email) => JSON.stringify({ sub, email, email_verified: true }), OWNER = who('owner', 'owner@sousuque.test');
  const step = m => console.log('  ✔', m), MAIN = 'quiz-manager-data-v1', BOX = 'quizstudio.quiznote';
  const quiz = (id, question = '問' + id, answer = '答' + id, more) => ({ id, question, answer, genre: '', status: '完成', ...more });

  /* lists は { 一覧の id: [名前, 問題] }。前の版の quizstudio が残した形のまま入れておく */
  const device = async (B, lists, { box, as = OWNER, size } = {}) => {
    const p = await studio(B, { size });
    p.key = k => p.ev(k => JSON.parse(localStorage.getItem(k)), k);
    p.put = (k, v) => p.ev((k, v) => localStorage.setItem(k, JSON.stringify(v)), k, v);
    /* quiznote が、別のタブで置き場に入れたのと同じことをする */
    p.drop = (...items) => p.ev((k, v) => { localStorage.setItem(k, v); dispatchEvent(new StorageEvent('storage', { key: k })); }, BOX, JSON.stringify({ v: 1, items }));
    if (as) await p.ev(a => localStorage.setItem('quizsync.test', a), as);
    if (lists) { for (const [id, [, q]] of Object.entries(lists)) await p.put(id === 'main' ? MAIN : 'quizstudio.list.' + id, q); await p.put('quizstudio.lists', { v: 1, lists: Object.entries(lists).map(([id, [name]]) => ({ id, name })) }); }
    if (box) await p.put(BOX, { v: 1, items: box });
    await p.load();
    /* 置いてあるもの全部。{ 一覧の名前: 問題 } */
    p.stored = () => p.ev((M, X) => { const l = JSON.parse(localStorage.getItem('quizstudio.lists'))?.lists ?? [{ id: 'main', name: 'メイン' }]; const r = Object.fromEntries(l.map(l => [l.name, JSON.parse(localStorage.getItem(l.id === 'main' ? M : 'quizstudio.list.' + l.id)) ?? []])); const b = JSON.parse(localStorage.getItem(X))?.items ?? []; if (b.length) r['quiznote から'] = b; return r; }, MAIN, BOX);
    p.names = async () => Object.fromEntries(Object.entries(await p.stored()).map(([n, q]) => [n, q.map(x => x.question)]));
    p.state = async () => (await p.texts('#sync-btn'))[0].slice(2);
    p.on = async () => { await p.push('#sync-btn'); await p.until(() => { const b = document.querySelector('[data-action=sync-login], [data-action=sync-start]'); return b && !b.disabled; }); await p.push('[data-action=sync-login], [data-action=sync-start]'); };
    p.shut = () => p.push('[data-action=modal-cancel]');
    p.done = () => p.until(() => document.querySelector('#sync-btn').textContent === '⇅ 同期済み');
    p.settle = async () => { await wait(2700); await p.done(); };
    p.net = on => p.send('Network.enable').then(() => p.send('Network.emulateNetworkConditions', { offline: !on, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }));
    p.show = name => p.ev(n => [...document.querySelectorAll('.qm-list-open')].find(b => b.title === n).click(), name);
    p.tabs = () => p.ev(() => [...document.querySelectorAll('.qm-list-open')].map(b => b.title));
    p.row = async (id, patch) => { await p.push(`#list-rows [data-id="${id}"] [data-action=edit-row]`); await p.ev(v => { for (const [k, x] of Object.entries(v)) document.querySelector('.qm-edit-' + k).value = x; }, patch); await p.push('[data-action=save-row]'); };
    p.add = (question, answer = 'A') => p.ev((q, a) => { document.querySelector('#form-question').value = q; document.querySelector('#form-answer').value = a; document.querySelector('#add-form').requestSubmit(); }, question, answer);
    p.del = async id => { await p.push(`#list-rows [data-id="${id}"] [data-action=delete-row]`); await p.push('[data-action=modal-confirm]'); };
    p.shutList = async (name, how) => { await p.push(`.qm-list-close[aria-label="「${name}」を閉じる"]`); const t = (await p.texts('.qm-modal'))[0]; await p.push(`[data-action=${how}]`); return t; };
    p.create = async name => { await p.push('#new-btn'); await p.ev(n => { document.querySelector('#modal-text-input').value = n; }, name); await p.push('[data-action=modal-confirm]'); };
    p.rename = name => p.ev(v => { const i = document.querySelector('#filename-input'); i.value = v; i.dispatchEvent(new Event('change')); }, name);
    p.move = async (id, to) => { await p.push(`#list-rows [data-id="${id}"] .qm-row-checkbox`); await p.push('[data-action=bulk-transfer]'); await p.ev(t => [...document.querySelectorAll('.qm-choice')].find(e => e.textContent.startsWith(t)).click(), to); await p.push('[data-action=modal-confirm]'); };
    return p;
  };
  /* 空の項目と、空の「メイン」は、違いとみなさない */
  const tidy = async p => Object.fromEntries(Object.entries(await p.stored()).filter(([n, q]) => q.length || n !== 'メイン').map(([n, q]) => [n, q.map(x => Object.fromEntries(Object.entries({ status: '作成途中', ...x }).filter(([, v]) => v !== '' && !(Array.isArray(v) && !v.length)))) ]));
  const both = async (a, b) => { for (let i = 0; i < 2; i++) { await a.settle(); await b.settle(); } eq(await tidy(a), await tidy(b)); };
  const off = async (...ps) => { for (const p of ps) await p.net(false); await wait(200); }, on = async (...ps) => { for (const p of ps) { await p.net(true); await p.settle(); } await both(...ps); };
  const pair = async (B1, B2, lists, o) => { const a = await device(B1, lists, o); await a.on(); await a.done(); await a.shut(); const b = await device(B2); await b.on(); await b.done(); await b.shut(); eq(await tidy(a), await tidy(b)); return [a, b]; };
  const clean = (...ps) => eq(ps.flatMap(p => p.errors).filter(e => !/Firestore|INTERNET_DISCONNECTED|permission|TypeError: Failed to fetch/.test(e)), []);
  const docs = p => p.ev(async () => { const { F, db, auth } = await (await import('/quizsync.js')).connect(), r = {}; for (const k of ['lists', 'quizzes']) for (const d of (await F.getDocsFromServer(F.collection(db, 'users', auth.currentUser.uid, k))).docs) r[d.id] = d.data().gone ? null : JSON.parse(d.data().data); return r; });

  const T = {
    /* 同期を入れなければ、今と同じ。前からあるデータのまま始められ、画面も合う */
    async start(B1, B2) {
      const old = { main: ['大会用', [{ id: 'a', question: '前の版の問題', answer: 'A' }, quiz('b', 'é <b>太字</b>\n2行目', 'B', { yomi: 'び', alts: ['別'], explanation: '解説', extra: 1 })]], l1: ['練習', [quiz('c')]] };
      const a = await device(B1, old, { box: [quiz('qn-1')] }), seen = []; B1.subs.add(m => { if (m.method === 'Network.requestWillBeSent') seen.push(m.params.request.url); }); await a.net(true); await a.load();
      await a.add('足す'); await a.del((await a.main()).at(-1).id); await a.create('空'); await a.shutList('空', 'modal-confirm'); await wait(2500);
      eq(seen.filter(u => !u.startsWith(B1.url) && !/fonts\.g/.test(u)), []); ok(!seen.some(u => u.includes('quizsync'))); eq(await a.ev(() => Object.keys(localStorage).filter(k => /sync$|changed|removed|hidden/.test(k))), []); eq(await a.state(), '同期'); step('同期を入れなければ、通信も、余分な保存もしない');
      const before = await a.stored(); await a.push('#sync-btn'); await a.until(() => document.querySelector('.qm-modal').textContent.includes('3個の一覧・4問'));
      await a.ev(() => { window.__made.length = 0; }); await a.until(() => document.querySelector('[data-action=sync-login]')?.disabled === false); await a.push('[data-action=sync-export]'); await a.until(() => window.__made.length === 3); eq(await a.ev(() => window.__made.map(f => f.name)), ['大会用.csv', '練習.csv', 'quiznote.csv']);
      await a.push('[data-action=sync-login]'); await a.done(); await a.shut(); eq(await a.stored(), before, '移し替えなしで、中身は変わらない');
      eq(Object.keys(await docs(a)).sort(), ['l1', 'l1~c', 'main', 'main~a', 'main~b', 'quiznote~qn-1']); step('一覧の数を出し、CSV で控えを取り、送る');
      const b = await device(B2, { main: ['メイン', [quiz('z', 'B だけの問題')]] }); await b.on(); await b.done(); await b.shut(); await both(a, b);
      eq(await a.names(), { 大会用: ['前の版の問題', 'é <b>太字</b>\n2行目'], 練習: ['問c'], 'メイン（この端末）': ['B だけの問題'], 'quiznote から': ['問qn-1'] }); eq((await b.stored())['大会用'][1].extra, 1); eq(await b.tabs(), await a.tabs()); step('別の中身の「メイン」は、別の一覧で残る');
      let t = Date.now(); await a.show('大会用'); await b.show('大会用'); await a.row('a', { answer: '直した' }); await b.until(() => document.querySelector('#list-rows').textContent.includes('答え: 直した')); let ms = Date.now() - t; ok(ms < 5000, ms + 'ms'); step(`直してから、もう 1 台に出るまで ${ms}ms`);
      /* 2 つのタブを開いても重ならない。隠れたタブで足したものも送る */
      const b2 = await device(B2, null, {}); await b2.show('練習'); await b2.add('2 つ目のタブ'); await b.show('練習'); await b.add('1 つ目のタブ'); await both(a, b); eq((await a.names())['練習'], ['問c', '2 つ目のタブ', '1 つ目のタブ']); step('2 つのタブ'); await b2.close();
      /* 形のおかしいもの、HTML の入ったものが届いても壊れない */
      await a.ev(async () => { const { F, db, auth } = await (await import('/quizsync.js')).connect(), put = (k, id, data) => F.setDoc(F.doc(db, 'users', auth.currentUser.uid, k, id), { data, rev: 1, changed: 1, gone: false, at: F.serverTimestamp() });
        await put('quizzes', 'main~"><b>', '{"q":{"question":"x","answer":"y"},"pos":1}'); await put('quizzes', 'main~bad', '{こわれた'); await put('quizzes', 'main~odd', '{"q":{"question":"<img src=x onerror=window.__hit=1>","answer":5,"status":"<b>","alts":"x"},"pos":"a"}'); await put('lists', 'quiznote', '{"name":"にせもの","pos":1}'); });
      await b.show('大会用'); await b.until(() => document.querySelector('#list-rows').textContent.includes('<img')); await wait(300); eq(await b.ev(() => [window.__hit ?? 0, document.querySelector('#list-rows img'), document.querySelectorAll('#list-rows .qm-row').length]), [0, null, 3]);
      const odd = (await b.stored())['大会用'].find(q => q.id === 'odd'); eq([odd.answer, odd.status, odd.alts], ['5', '作成途中', []]); step('形のおかしいものは、直すか、受け取らない'); clean(a, b);
    },
    /* 同じ CSV を 2 台で開いてからつなぐ。CSV での置き換え、一覧を消すこと */
    async csv(B1, B2) {
      const text = 'question,answer,genre\r\n' + Array.from({ length: 40 }, (_, i) => `問${i},答${i},地理`).join('\r\n');
      const a = await device(B1), b = await device(B2);
      await a.csv({ '大会.csv': text }); await a.pick('new'); await a.on(); await a.done(); await a.shut();
      await b.csv({ '大会.csv': text }); await b.pick('add'); await b.on(); await b.done(); await b.shut(); await both(a, b); eq(Object.entries(await b.stored()).filter(x => x[1].length).map(([n, q]) => [n, q.length]), [['大会', 40]]); step('同じ CSV を 2 台で開いてからつないでも、2 倍にならない');
      const ids = Object.fromEntries((await a.stored())['大会'].map(q => [q.question, q.id]));
      await a.show('大会'); await a.csv({ 'x.csv': 'question,answer,genre\r\n新しい,x,\r\n問3,答3,歴史\r\n問1,答1,地理' }); await a.pick('replace'); await both(a, b); eq((await b.stored())['大会'].map(q => [q.question, q.genre, q.id === ids[q.question]]), [['新しい', '', false], ['問3', '歴史', true], ['問1', '地理', true]]); eq(await b.tabs(), ['大会']); step('CSV で置き換えると、確かめ直しなしで伝わる。同じ問題は番号を引き継ぐ');
      await a.create('捨てる'); await a.csv({ 'x.csv': text }); await a.pick('add'); await both(a, b); eq((await b.stored())['捨てる'].length, 40); const t = await a.shutList('捨てる', 'modal-confirm'); ok(t.includes('すべての端末から消す')); await both(a, b); eq(Object.keys(await b.stored()), ['大会']); step('一覧を消すと、確かめ直しなしで伝わる');
      await b.shutList('大会', 'modal-confirm'); await both(a, b); eq(Object.values(await a.stored()).flat(), []); step('最後の一覧も消せる'); clean(a, b);
    },
    /* §10.6 の表 */
    async clash(B1, B2) {
      const [a, b] = await pair(B1, B2, { main: ['メイン', ['1', '2', '3', '4'].map(i => quiz(i))], l: ['大会', ['5', '6', '7'].map(i => quiz(i))], k: ['練習', []] }, { box: [quiz('qn-1')] });
      await off(a, b);
      await a.show('メイン'); await a.row('1', { answer: 'A の答え' }); await a.add('A が足した'); await a.del('2'); await a.move('3', '練習');
      await a.rename('A の名前'); await a.shutList('大会', 'modal-confirm'); await a.drop(quiz('qn-1', '問', 'A')); await wait(300);
      ok(/^オフライン（\d+件は未送信）$/.test(await a.state()), await a.state()); console.log('    表示', await a.state());
      await wait(50); await b.show('メイン'); await b.row('1', { answer: 'B の答え' }); await b.add('B が足した'); await b.row('2', { answer: '消されたが直した' }); await b.row('3', { answer: '移されたが直した' }); await b.rename('B の名前');
      await b.show('大会'); await b.row('5', { answer: '一覧を消されたが直した' }); await b.add('一覧を消されたが足した'); await b.drop(quiz('qn-1', '問', 'B')); await wait(300);
      await on(a, b); const s = await a.stored(), f = n => s[n].map(q => [q.question, q.answer]);
      eq(Object.keys(s).sort(), ['B の名前', 'quiznote から', '同期で重なったもの', '大会', '練習'].sort());
      eq(f('B の名前').sort(), [['A が足した', 'A'], ['B が足した', 'A'], ['問1', 'B の答え'], ['問2', '消されたが直した'], ['問3', '移されたが直した'], ['問4', '答4']].sort()); eq(f('練習'), [['問3', '答3']]);
      eq(f('大会').sort(), [['一覧を消されたが足した', 'A'], ['問5', '一覧を消されたが直した']].sort()); eq(f('同期で重なったもの'), [['問1', 'A の答え']]); eq(f('quiznote から'), [['問', 'B']]); step('通信なしで両方を直しても、表のとおりになり、何も失わない');
      /* 写しは、ふつうの一覧と同じように移して消せる */
      await a.show('同期で重なったもの'); await a.move(s['同期で重なったもの'][0].id, '練習'); await a.shutList('同期で重なったもの', 'modal-confirm'); await both(a, b); eq((await b.names())['練習'], ['問3', '問1']); ok(!(await b.tabs()).includes('同期で重なったもの')); step('重なったものを、移して消す');
      /* 送る前に閉じる */
      await b.show('練習'); await b.add('送る前に閉じた'); await b.close(); const b2 = await device(B2); await both(a, b2); eq((await a.names())['練習'].filter(x => x === '送る前に閉じた').length, 1); step('送る前に閉じても、次に開いたときに送る'); clean(a, b2);
    },
    /* この端末でだけ閉じる */
    async hide(B1, B2) {
      const [a, b] = await pair(B1, B2, { main: ['メイン', [quiz('1')]], l: ['大会', [quiz('2'), quiz('3')]] }, { box: [quiz('qn-1')] });
      await b.push('.qm-list-close[aria-label="「大会」を閉じる"]'); eq(await b.ev(() => document.activeElement.dataset.action), 'modal-hide', 'はじめの選択'); await b.push('[data-action=modal-hide]'); eq(await b.tabs(), ['メイン', 'quiznote から']); await both(a, b); eq(await a.tabs(), ['メイン', '大会', 'quiznote から']); step('この端末でだけ閉じても、もう 1 台では消えない');
      await a.show('大会'); await a.add('閉じている間に足した'); await both(a, b); eq((await b.names())['大会'].length, 3); await b.load(); eq(await b.tabs(), ['メイン', 'quiznote から']);
      await b.push('.qm-row-checkbox'); await b.push('[data-action=bulk-transfer]'); ok((await b.texts('.qm-choice'))[0].startsWith('大会（閉じています）3問')); await b.push('[data-action=modal-confirm]'); eq((await b.names())['大会'].length, 4); eq(await b.tabs(), ['メイン', 'quiznote から']);
      await b.push('#new-btn'); ok((await b.texts('.qm-modal'))[0].includes('閉じた一覧大会4問')); await b.push('[data-action=reopen-list]'); eq(await b.tabs(), ['メイン', '大会', 'quiznote から']); eq((await b.texts('.qm-q-text')).length, 4); step('閉じている間も同期し、移し先にもでき、また開ける');
      /* 全部閉じると、空の入れ物が 1 つできる。それは送らない */
      await b.shutList('大会', 'modal-hide'); await b.show('メイン'); await b.add('x'); await b.shutList('メイン', 'modal-hide'); eq(await b.tabs(), ['メイン', 'quiznote から']); eq((await b.texts('#count-span')), ['0問']); await both2(a, b); eq((await a.tabs()).length, 3); step('全部閉じてもよい');
      ok(!(await b.shutList('quiznote から', 'modal-cancel')).includes('この端末でだけ')); await b.shutList('quiznote から', 'modal-confirm'); await a.until(() => ![...document.querySelectorAll('.qm-list-open')].some(b => b.title === 'quiznote から')); step('「quiznote から」は、すべての端末から消すだけ');
      /* 止めると、閉じた一覧もタブに戻る。止めている間に消したものは、入れ直すと戻る。直したものは送る */
      await b.push('#sync-btn'); await b.push('[data-action=sync-stop]'); await b.shut(); eq(await b.state(), '同期'); ok((await b.tabs()).includes('大会')); await b.shutList('大会', 'modal-confirm'); await b.push('[data-list=main]'); await b.row('1', { answer: '止めて直した' }).catch(() => { }); await wait(2500); ok((await a.names())['大会'].length === 4);
      await b.on(); await b.done(); await b.shut(); await both2(a, b); eq((await b.names())['大会'].length, 4); step('止めている間に閉じた一覧は、ほかの端末から消えず、戻る'); clean(a, b);
      async function both2(a, b) { await a.settle(); await b.settle(); await a.settle(); await b.settle(); }
    },
    /* 端末のデータだけが消える */
    async lost(B1, B2) {
      const many = Array.from({ length: 50 }, (_, i) => quiz('m' + i)), [a, b] = await pair(B1, B2, { main: ['メイン', many], l: ['大会', [quiz('2'), quiz('3')]] }), whole = await a.stored(), kept = async m => { await both(a, b); eq(await b.stored(), whole, m); step(m); };
      await b.ev(() => localStorage.removeItem('quizstudio.list.l')); await b.load(); await kept('1 つの一覧の中身だけが消えた');
      await b.ev(() => localStorage.setItem('quizstudio.lists', '{こわれた')); await b.load(); await kept('見出しが壊れた。一覧の名前も戻る');
      await b.ev(M => { localStorage.setItem(M, '[]'); localStorage.removeItem('quizstudio.list.l'); localStorage.removeItem('quizstudio.lists'); }, MAIN); await b.load(); await kept('問題が全部消えた');
      await b.ev(() => localStorage.clear()); await b.ev(a => localStorage.setItem('quizsync.test', a), OWNER); await b.load(); eq(await b.state(), '同期'); await b.on(); await b.done(); await b.shut(); await kept('localStorage が丸ごと消えた。入れ直すと戻る');
      await b.send('Storage.clearDataForOrigin', { origin: B2.url, storageTypes: 'all' }); await b.load(); await b.ev(a => localStorage.setItem('quizsync.test', a), OWNER); await b.on(); await b.done(); await b.shut(); await kept('ブラウザのデータが丸ごと消えた。ログインし直すと戻る');
      /* 半分以上が、控えなしに消えた。尋ねて、戻す・消す */
      const cut = () => b.ev(M => localStorage.setItem(M, JSON.stringify(JSON.parse(localStorage.getItem(M)).slice(0, 10))), MAIN), asked = () => b.until(() => document.querySelector('.qm-modal')?.textContent.includes('40問がなくなっています'));
      await cut(); await b.load(); await asked(); await b.push('[data-action=modal-cancel]'); await kept('控えなしに半分以上が消えたら尋ねる。戻す');
      await cut(); await b.load(); await asked(); await b.push('[data-action=modal-confirm]'); await both(a, b); eq((await a.main()).length, 10); step('消すと答えたら、消す'); clean(a, b);
    },
    /* 出題中と編集中に届く。保存領域が足りない */
    async using(B1, B2) {
      const [a, b] = await pair(B1, B2, { main: ['メイン', ['1', '2', '3', '4'].map(i => quiz(i))] });
      await b.push('#tab-solve-btn'); for (const x of ['[data-type=solo]', '[data-order=sequential]', '[data-mode=full]']) await b.push(x);
      const shown = (await b.texts('#solve-root'))[0]; await a.row('1', { question: '出題中に直した' }); await a.del('2'); await b.until(M => { const q = JSON.parse(localStorage.getItem(M)); return q[0].question === '出題中に直した' && q.length === 3; }, MAIN); eq((await b.texts('#solve-root'))[0], shown);
      await b.push('[data-action=solve-back-to-mode]'); await b.push('#tab-list-btn'); eq(await b.texts('.qm-q-text'), ['出題中に直した', '問3', '問4']); step('出題中は画面が変わらず、終わると反映される');
      /* 編集中。同じ行が直された・消された、ほかの行が足された */
      await b.push('[data-id="3"] [data-action=edit-row]'); await b.ev(() => { document.querySelector('.qm-edit-answer').value = '書きかけ'; }); await a.row('3', { answer: '編集中に届いた' }); await a.add('編集中に足した'); await b.until(M => JSON.parse(localStorage.getItem(M)).length === 4, MAIN); await wait(500);
      eq(await b.ev(() => [document.querySelector('.qm-edit-answer').value, document.querySelectorAll('#list-rows .qm-row').length]), ['書きかけ', 3]); await b.push('[data-action=save-row]'); await both(a, b);
      eq((await a.stored())['メイン'].find(q => q.id === '3').answer, '書きかけ'); eq((await a.stored())['同期で重なったもの'].map(q => q.answer), ['編集中に届いた']); step('編集中の行は変わらない。保存したほうが残り、届いていた内容は写しに残る');
      await b.push('[data-id="4"] [data-action=edit-row]'); await b.ev(() => { document.querySelector('.qm-edit-answer').value = '消されても保存'; }); await wait(200); await a.del('4'); await wait(4000); eq(await b.ev(() => document.querySelector('.qm-edit-answer')?.value), '消されても保存'); await b.push('[data-action=save-row]'); await both(a, b); eq((await a.stored())['メイン'].find(q => q.id === '4').answer, '消されても保存');
      await b.push('[data-id="4"] [data-action=edit-row]'); await wait(200); await a.del('4'); await wait(4000); ok(await b.ev(() => !!document.querySelector('.qm-edit-answer'))); await b.push('[data-action=cancel-row]'); await both(a, b); ok(!(await b.main()).some(q => q.id === '4')); step('編集中に消されても、書きかけは消えない');
      /* 裏のタブで編集していても、表のタブが上書きしない */
      const b2 = await device(B2, null, {}); await b.push('[data-id="3"] [data-action=edit-row]'); await b.ev(() => { document.querySelector('.qm-edit-answer').value = '別のタブで書きかけ'; }); await b2.front(); await wait(300); await a.row('3', { answer: 'また直した' }); await wait(4500); eq(await b.ev(() => document.querySelector('.qm-edit-answer').value), '別のタブで書きかけ'); await b.push('[data-action=save-row]'); await both(a, b); eq((await a.stored())['メイン'].find(q => q.id === '3').answer, '別のタブで書きかけ'); ok((await a.stored())['同期で重なったもの'].some(q => q.answer === 'また直した')); step('ほかのタブで編集していても同じ'); await b2.close();
      /* 保存領域が足りない */
      const jam = () => b.ev(() => { const o = Storage.prototype.setItem; window.__o = o; Storage.prototype.setItem = function (k, v) { if (/data-v1|quizstudio\.list\./.test(k) && v.length > (localStorage.getItem(k) ?? '').length) throw new DOMException('', 'QuotaExceededError'); return o.call(this, k, v); }; });
      await jam(); const n = (await b.main()).length; await a.add('入らない問題'); await a.create('入らない一覧'); await a.add('入らない'); await b.until(() => document.querySelector('#sync-btn').textContent.includes('保存領域が足りません')); ok((await b.texts('#status-area'))[0].includes('この端末の保存領域が足りません')); await wait(3000);
      eq((await b.main()).length, n); await b.show('メイン'); await b.del('1'); await wait(4000); await a.settle(); const s = await a.names(); ok(s['メイン'].includes('入らない問題') && s['入らない一覧'].length === 1, JSON.stringify(s)); await b.ev(() => { Storage.prototype.setItem = window.__o; }); await b.add('空きができた'); await both(a, b); ok((await b.names())['入らない一覧'].length === 1 && !(await a.main()).some(q => q.id === '1')); step('保存領域が足りなくても、ほかの端末の問題は消えない。空くと続く'); clean(a, b);
    },
    /* quiznote と一緒に使う */
    async apps(B1, B2) {
      const n = await open(B1, '', {}, p => p.send('Page.setBypassCSP', { enabled: true })); await n.ev(a => localStorage.setItem('quizsync.test', a), OWNER);
      const menu = async () => { await n.ev(() => document.querySelector('#menuAll').click()); await n.ev(() => [...document.querySelectorAll('.mi')].find(b => b.textContent.startsWith('同期')).click()); }, press = t => n.until(t => { const b = [...document.querySelectorAll('dialog button')].find(b => b.textContent.startsWith(t) && !b.hidden && !b.disabled); b?.click(); return !!b; }, t), nd = () => n.until(() => document.querySelector('#sync').textContent === '同期済み');
      await menu(); await press('Google'); await nd(); await n.ev(() => document.querySelector('dialog').close());
      const a = await device(B1, { main: ['大会', [quiz('1')]] }); await a.push('#sync-btn'); await a.until(() => document.querySelector('[data-action=sync-start]')?.disabled === false); ok((await a.texts('.qm-modal'))[0].includes('owner@sousuque.test でログインしています')); await a.push('[data-action=sync-start]'); await a.done(); step('quiznote でログインしてあれば、押すだけで始まる');
      await a.push('[data-action=sync-stop]'); eq(await a.state(), '同期'); await n.front(); await n.ev(() => { document.querySelector('#memo').value = '続いている種'; document.querySelector('#cap').requestSubmit(); }); await wait(2700); await nd(); step('quizstudio を止めても、quiznote は続く');
      await a.front(); await a.push('[data-action=sync-start]'); await a.done(); await n.front(); await menu(); await press('同期を止める'); await n.ev(() => document.querySelector('dialog').close()); await a.front(); await a.shut(); await a.add('続いている問題'); await a.settle(); ok(Object.values(await docs(a)).some(d => d?.q?.question === '続いている問題')); step('quiznote を止めても、quizstudio は続く');
      const b = await device(B2); await b.on(); await b.done(); await b.shut(); await a.put(BOX, { v: 1, items: [quiz('qn-9', 'quiznote が入れた')] }); const t = await studio(B1); await t.ev((k, v) => localStorage.setItem(k, v), BOX, JSON.stringify({ v: 1, items: [quiz('qn-9', 'quiznote が入れた'), quiz('qn-8', 'もう 1 問')] })); await b.until(() => [...document.querySelectorAll('.qm-list-open')].some(x => x.textContent.includes('quiznote から2問'))); step('quiznote が置き場に入れたものも、もう 1 台に届く'); await t.close();
      await a.front(); await a.push('#sync-btn'); await a.push('[data-action=sync-logout]'); ok((await a.texts('.qm-modal'))[0].includes('quiznote の同期も止まります')); await a.push('[data-action=sync-stay]'); await a.done(); await a.push('[data-action=sync-logout]'); const had = await a.stored(); await a.push('[data-action=sync-logout-yes]'); await a.until(() => !!document.querySelector('[data-action=sync-login]')); eq(await a.stored(), had); eq(await a.state(), '同期');
      await a.ev(x => localStorage.setItem('quizsync.test', x), who('other', 'other@sousuque.test')); await a.push('[data-action=sync-login]'); await a.until(() => document.querySelector('#status-area').textContent.includes('このアカウントでは同期できません')); eq(await a.stored(), had); step('ログアウトしても、ほかの人のアカウントでも、この端末の問題は残る'); clean(a, b, n);
    },
    /* 1,000 問をはじめて送る。通信の往復が 100 ミリ秒かかるときも */
    async thousand(B1, B2) {
      const qs = Array.from({ length: 1000 }, (_, i) => quiz('t' + i, `第${i}問　日本で${i}番目に高い山は何でしょう？　ただし、離島の山は含めないものとします。`, '答え' + i, { yomi: 'こたえ' + i, alts: ['別解' + i], explanation: '解説'.repeat(20) }));
      const lag = (p, ms) => p.send('Network.enable').then(() => p.send('Network.emulateNetworkConditions', { offline: false, latency: ms, downloadThroughput: -1, uploadThroughput: -1 }));
      const a = await device(B1, { main: ['千問', qs] }); await lag(a, 100); await a.ev(() => { window.__s = []; new MutationObserver(() => window.__s.push(document.querySelector('#sync-btn').textContent.slice(2))).observe(document.querySelector('#sync-btn'), { childList: true, characterData: true, subtree: true }); });
      let t = Date.now(); await a.on(); await a.done(); step(`1,000 問をはじめて送る ${((Date.now() - t) / 1000).toFixed(1)} 秒`); const s = await a.ev(() => window.__s.filter(x => x.includes('/'))); ok(s.length > 10, '進み具合を出す'); console.log('    表示', s[0], '…', s.at(-1)); eq(await a.main(), qs); await a.shut();
      const b = await device(B2); await lag(b, 100); t = Date.now(); await b.on(); await b.done(); step(`2 台目が受け取る ${((Date.now() - t) / 1000).toFixed(1)} 秒`); eq(await b.main(), qs); await b.shut();
      t = Date.now(); await a.row('t500', { answer: '1 問だけ' }); await b.until(() => document.querySelector('#list-rows').textContent.includes('1 問だけ')); step(`1,000 問あるときの 1 問 ${Date.now() - t}ms`); clean(a, b);
    },
  };
  const names = process.argv.slice(3).filter(Boolean); let bad = 0;
  await run(async B1 => run(async B2 => {
    for (const n of names.length ? names : Object.keys(T)) {
      const t = Date.now(); console.log(n);
      try { await T[n](B1, B2); console.log(`✔ ${n} ${((Date.now() - t) / 1000).toFixed(0)} 秒`); } catch (e) { bad++; console.log(`✖ ${n}\n${e.stack}`); }
      await clear(B1); await clear(B2); await fetch('http://127.0.0.1:8080/emulator/v1/projects/demo-sousuque/databases/(default)/documents', { method: 'DELETE' });
    }
  }));
  process.exit(bad ? 1 : 0);
}
