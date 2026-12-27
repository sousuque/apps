/* 端末どうしの同期を、手元の試し用 Firebase（エミュレーター）と 2 つの Chrome で確かめる。本物には触れない。
   RULES=(sousuque.com の firestore.rules) node quiznote/tests/sync.mjs   firebase と java が要る */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const eq = assert.deepEqual, ok = assert.ok;
if (process.argv[2] !== 'run') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'quizsync-test-'));
  fs.writeFileSync(path.join(dir, 'firestore.rules'), fs.readFileSync(process.env.RULES, 'utf8').replace(/email == '[^']+'/, "email == 'owner@sousuque.test'"));
  fs.writeFileSync(path.join(dir, 'firebase.json'), JSON.stringify({ firestore: { rules: 'firestore.rules' }, emulators: { auth: { host: '127.0.0.1', port: 9099 }, firestore: { host: '127.0.0.1', port: 8080 }, ui: { enabled: false }, singleProjectMode: true } }));
  spawn(`firebase emulators:exec --project demo-sousuque --only auth,firestore "node ${fileURLToPath(import.meta.url).replaceAll('\\', '/')} run"`, { cwd: dir, stdio: 'inherit', shell: true }).on('exit', c => process.exit(c ?? 1));
} else {
  setTimeout(() => { console.log('時間切れ'); process.exit(1); }, 240000).unref();
  const { run, open, q, wait, C } = await import('./lib.mjs');
  const who = (sub, email) => JSON.stringify({ sub, email, email_verified: true }), OWNER = who('owner', 'owner@sousuque.test');
  const step = m => console.log('✔', m);
  const device = async (B, as) => { const p = await open(B, '', {}, p => p.send('Page.setBypassCSP', { enabled: true })); if (as) await p.ev(a => localStorage.setItem('quizsync.test', a), as);
    p.menu = async t => { await p.ev(() => document.querySelector('#menuAll').click()); await p.ev(t => [...document.querySelectorAll('.mi')].find(b => b.textContent.startsWith(t)).click(), t); };
    p.login = async () => { await p.menu('同期'); await p.until(() => { const b = [...document.querySelectorAll('dialog button')].find(b => b.textContent.includes('Google')); return b && !b.disabled; }); await p.ev(() => [...document.querySelectorAll('dialog button')].find(b => b.textContent.includes('Google')).click()); await wait(200); };
    p.done = () => p.until(() => document.querySelector('#sync').textContent === '同期済み');
    p.shut = () => p.ev(() => document.querySelector('dialog')?.close());
    p.net = on => p.send('Network.enable').then(() => p.send('Network.emulateNetworkConditions', { offline: !on, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }));
    p.note = async s => { await p.ev(s => { const m = document.querySelector('#memo'); m.value = s; document.querySelector('#cap').requestSubmit(); }, s); };
    p.live = async () => (await p.all()).filter(x => !x.deleted); p.settle = async () => { await wait(2600); await p.done(); await p.saved(); };
    p.edit = async (id, sel, v) => { await p.ev((id, sel, v) => { location.hash = '#q=' + id; return new Promise(r => setTimeout(() => { const e = document.querySelector(`[aria-label="${sel}"]`); e.value = v; e.dispatchEvent(new Event('input')); r(); }, 150)); }, id, sel, v); await p.saved(); await p.ev(() => { history.replaceState(null, '', location.pathname); dispatchEvent(new PopStateEvent('popstate')); }); };
    return p; };
  let fail = null;
  await run(async B1 => run(async B2 => {
    try {
      /* ログインしなければ、外への通信は起きない */
      const a = await device(B1, OWNER), seen = []; B1.subs.add(m => { if (m.method === 'Network.requestWillBeSent') seen.push(m.params.request.url); }); await a.net(true); await a.load(); await wait(400);
      eq(seen.filter(u => !u.startsWith(B1.url) && !/fonts\.g/.test(u)), []); step('ログインしなければ通信しない');
      const list = Array.from({ length: 60 }, (_, i) => q({ memo: '種' + i, question: i % 2 ? '問' + i : '', answer: i % 2 ? '答' + i : '' })); list[0].deleted = Date.now(); await a.seed(list);
      let t = Date.now(); await a.login(); await a.done(); await a.shut(); step(`はじめての 60 問を送る ${Date.now() - t}ms`);
      const b = await device(B2, OWNER); await b.note('B だけの種'); await b.saved(); t = Date.now(); await b.login(); await b.done(); await b.saved(); await b.shut();
      const same = async () => { const f = async p => (await p.all()).map(({ sent, ...x }) => x).sort((x, y) => (x.id < y.id ? -1 : 1)); eq(await f(a), await f(b)); };
      eq((await b.all()).length, 61); await a.until(() => document.body.textContent.includes('B だけの種')); await a.settle(); await same(); step('2 台目とそろう。どちらの問題も消えない');
      t = Date.now(); await b.note('スマホで書いた種'); await a.until(() => document.body.textContent.includes('スマホで書いた種')); const ms = Date.now() - t; ok(ms < 5000, ms + 'ms'); step(`書いてから、もう 1 台に出るまで ${ms}ms`);
      /* 両方とも通信なしで直す */
      const [x, y, z] = [list[1].id, list[3].id, list[5].id];
      await a.net(false); await b.net(false); await wait(200);
      await a.edit(x, '問題文', 'A の文'); await wait(30); await b.edit(x, '問題文', 'B の文'); // 同じ問題。B が新しい
      await a.edit(y, '解説', 'A の解説'); await b.edit(z, '解説', 'B の解説'); // 違う問題
      const del = list[7].id; await a.ev(id => { document.querySelector(`[data-id="${id}"] .ib`)?.click(); [...document.querySelectorAll('.mi')].at(-1).click(); }, del).catch(() => { }); await b.edit(del, '解説', '消されたが直した');
      await a.note('A 通信なし'); await b.note('B 通信なし'); await a.saved(); await b.saved(); ok((await a.texts('#sync'))[0].includes('件は未送信')); console.log('  表示', await a.texts('#sync'));
      await a.net(true); await a.settle(); await b.net(true); await b.settle(); await a.settle(); await b.settle(); await same();
      const all = new Map((await a.all()).map(v => [v.id, v])), txt = [...all.values()];
      eq([all.get(x).question, all.get(y).explanation, all.get(z).explanation, all.get(del).explanation, all.get(del).deleted], ['B の文', 'A の解説', 'B の解説', '消されたが直した', null]);
      eq(txt.filter(v => v.question === 'A の文').map(v => [!!v.deleted, /-x\w+$/.test(v.id)]), [[true, true]]); ok(txt.some(v => v.memo === 'A 通信なし') && txt.some(v => v.memo === 'B 通信なし')); step('通信なしで両方を直しても、何も失わない');
      /* 書いた直後に閉じる */
      await b.note('送る前に閉じた'); await b.saved(); await b.close(); const b2 = await device(B2, OWNER); await b2.settle(); await a.settle(); eq((await a.all()).filter(v => v.memo === '送る前に閉じた').length, 1); step('送る前に閉じても、次に開いたときに送る');
      /* 完全に消す */
      const n = (await a.all()).length; await a.menu('ごみ箱'); await a.ev(() => [...document.querySelectorAll('.trash .link.del')][0].click()); await a.ev(() => document.querySelector('dialog.confirm .btn.warn').click()); await a.shut(); await a.settle(); await b2.settle(); eq((await b2.all()).length, n - 1); await same0(b2, a); step('完全に消したものは、もう 1 台でも消える');
      /* 端末の問題だけが消えた／ブラウザのデータを丸ごと消した */
      const wipe = db => b2.ev(name => new Promise(r => { const o = indexedDB.open(name); o.onsuccess = () => { const d = o.result, s = [...d.objectStoreNames]; const tx = d.transaction(s, 'readwrite'); s.forEach(k => tx.objectStore(k).clear()); tx.oncomplete = () => { d.close(); r(); }; }; }), db);
      await wipe('quiznote'); await b2.load(); await wait(500); await b2.settle(); eq((await b2.all()).length, n - 1); eq((await a.all()).length, n - 1); step('端末の問題だけが消えても、取り直す');
      await wipe('quiznote'); await wipe('quizsync'); await b2.load(); await wait(500); await b2.settle(); eq((await b2.all()).length, n - 1); eq((await a.all()).length, n - 1); step('データを丸ごと消しても、戻る');
      /* 見えるタブを 2 つ開いても、重ならない */
      const b3 = await device(B2); await b3.note('2 つ目のタブ'); await a.until(() => document.body.textContent.includes('2 つ目のタブ')); await a.settle(); eq((await a.all()).filter(v => v.memo === '2 つ目のタブ').length, 1); step('2 つのタブ'); await b3.close();
      /* ほかの人 */
      const get = async token => (await fetch('http://127.0.0.1:8080/v1/projects/demo-sousuque/databases/(default)/documents/users/' + uid + '/notes?pageSize=1', token ? { headers: { Authorization: 'Bearer ' + token } } : {})).status;
      const uid = await a.ev(async () => (await (await import('/quizsync.js')).connect()).auth.currentUser.uid), own = await a.ev(async () => (await (await import('/quizsync.js')).connect()).auth.currentUser.getIdToken());
      eq([await get(own), await get()], [200, 403]);
      const write = (rev, id = 'r1') => a.ev(async (rev, id, uid) => { const { F, db } = await (await import('/quizsync.js')).connect(); return F.setDoc(F.doc(db, 'users', uid, 'notes', id), { data: '{}', rev, changed: 1, gone: true, at: F.serverTimestamp() }).then(() => 'ok', e => e.code); }, rev, id, uid);
      eq([await write(2), await write(1), await write(1), await write(3), await write(2)], ['permission-denied', 'ok', 'permission-denied', 'permission-denied', 'ok']);
      await b2.menu('同期'); const press = async t => { await b2.ev(t => [...document.querySelectorAll('dialog button')].find(b => b.textContent === t && !b.hidden).click(), t); await wait(300); };
      /* 止めても、ログインは残る。もう一度押すだけで続きができる。ログアウトは、quizstudio も止まることを確かめてから */
      await press('同期を止める'); ok(await b2.ev(() => document.querySelector('#sync').hidden)); await press('この端末で同期する'); await b2.done(); step('止めても、ログインし直さずに続けられる');
      await press('ログアウト…'); ok((await b2.texts('dialog p'))[0].includes('quizstudio の同期も止まります')); await press('戻る'); await b2.done(); await press('ログアウト…'); await press('ログアウトする'); await b2.shut(); eq((await b2.all()).length, n); ok(await b2.ev(() => document.querySelector('#sync').hidden));
      await b2.ev(a => localStorage.setItem('quizsync.test', a), who('other', 'other@sousuque.test')); await b2.login(); await b2.until(() => [...document.querySelectorAll('.toast.err')].some(e => e.textContent.includes('このアカウントでは同期できません'))); eq((await b2.all()).length, n); step('ほかの人は読み書きできない。ログアウトしても問題は残る');
      eq([a.errors, b2.errors].flat().filter(e => !/Firestore|INTERNET_DISCONNECTED|permission/.test(e)), []);
      async function same0(p, r) { eq((await p.all()).map(v => v.id).sort(), (await r.all()).map(v => v.id).sort()); }
    } catch (e) { fail = e; }
  }));
  if (fail) console.log('✖', fail.stack);
  process.exit(fail ? 1 : 0);
}
