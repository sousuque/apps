/* =========================================================
   quizsync：端末どうしの同期（quiznote が使う。quizstudio にも使う予定）
   決まりは quiznote/SYNC.md。同期を入れた人だけが読み込む。

   保存の中心は、いつもアプリの側（ブラウザの中）。ここは、前に同期したときの覚え書き
   （番号 rev と、中身の印 h）と今の中身を比べて、送るもの・受け取るものを決める。
   変更を 1 つずつ聞き取るのではないので、通信がない間の変更も、次につながったときに見つかる。
   ========================================================= */

/* ---------- 合わせ方の計算（通信なし。Node だけで試せる） ---------- */
const sorted = v => (Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => [k, sorted(v[k])])) : v);
export function hash(v) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  const s = JSON.stringify(sorted(v));
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ a >>> 16, 2246822507) ^ Math.imul(b ^ b >>> 13, 3266489909);
  b = Math.imul(b ^ b >>> 16, 2246822507) ^ Math.imul(a ^ a >>> 13, 3266489909);
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}
/* local  { data, changed }。ないときは null
   meta   前に同期したとき { rev, h }。h が null なら、消えた状態で同期した
   remote サーバーの今 { data, rev, changed, gone }。まだ届いていなければ null
   trash(data) 消したとみなす中身か、core(data) 違いを見るところだけの中身
   返すもの { act: none ack push pull, lose: 写しを残す側 } */
export function decide(local, meta, remote, { trash = () => false, core = d => d } = {}) {
  const dirty = local ? !meta || hash(local.data) !== meta.h : !!meta && meta.h !== null;
  const news = !!remote && (!meta || remote.rev !== meta.rev);
  if (!news) return { act: dirty ? 'push' : 'none' };
  if (!dirty) return { act: !local && remote.gone ? 'ack' : 'pull' };
  if (!local) return { act: remote.gone ? 'ack' : 'pull' }; // 消したが、ほかで直されていた
  if (remote.gone) return { act: 'push' }; // 直したが、ほかで消されていた
  if (hash(local.data) === hash(remote.data)) return { act: 'ack' };
  const l = trash(local.data), r = trash(remote.data);
  if (l !== r) return { act: l ? 'pull' : 'push' };
  const mine = local.changed > remote.changed;
  if (hash(core(local.data)) === hash(core(remote.data)) || l) return { act: mine ? 'push' : 'pull' };
  return mine ? { act: 'push', lose: 'remote' } : { act: 'pull', lose: 'local' };
}
/* 端末の中身が消えてしまったときに「全部消した」と送らないための見張り。
   lost: 丸ごと失った（サーバーから取り直す）、ask: 多すぎるので確かめる */
export function guard(removed, known, left) {
  if (known >= 3 && left === 0) return 'lost';
  return removed >= 20 && removed * 2 >= known ? 'ask' : '';
}

/* ---------- 覚え書き（IndexedDB「quizsync」） ---------- */
let dbp = null;
const open = () => dbp ??= new Promise((res, rej) => {
  const r = indexedDB.open('quizsync', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('meta');
  r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); dbp = null; }; res(r.result); };
  r.onerror = () => { dbp = null; rej(r.error); };
});
const tx = async (mode, fn) => {
  const t = (await open()).transaction('meta', mode);
  return new Promise((res, rej) => { let out; t.oncomplete = () => res(out); t.onerror = t.onabort = () => rej(t.error); fn(t.objectStore('meta'), v => { out = v; }); });
};
const range = pre => IDBKeyRange.bound(pre, pre + '\uffff');
const notebook = pre => ({
  load: () => tx('readonly', (s, out) => {
    const m = new Map(), r = s.openCursor(range(pre));
    out(m);
    r.onsuccess = () => { const c = r.result; if (c) { m.set(c.key.slice(pre.length), c.value); c.continue(); } };
  }),
  put: (id, v) => tx('readwrite', s => { s.put(v, pre + id); }),
  clear: () => tx('readwrite', s => { s.delete(range(pre)); }),
});

/* ---------- Firebase ---------- */
const SDK = 'https://www.gstatic.com/firebasejs/13.5.0/';
/* パソコンの中で開いたときは、試し用のエミュレーターにつなぐ。本物には触れない */
const LOCAL = ['127.0.0.1', 'localhost'].includes(globalThis.location?.hostname);
let fb = null;
export const connect = () => fb ??= (async () => {
  const [A, U, F] = await Promise.all(['app', 'auth', 'firestore'].map(n => import(`${SDK}firebase-${n}.js`)));
  /* ウェブ用の公開設定（だれに見えてもよい値。データを守るのは firestore.rules） */
  const app = A.initializeApp(LOCAL ? { apiKey: 'demo-key', authDomain: 'demo-sousuque.firebaseapp.com', projectId: 'demo-sousuque' }
    : { apiKey: 'AIzaSyB7yuVFAnccSWw_YAI9qOrT4MqTg6XDFE4', authDomain: 'sousuque-k.firebaseapp.com', projectId: 'sousuque-k', appId: '1:642857407724:web:37cde8c532feeeff5c01c9', messagingSenderId: '642857407724' }, 'quizsync');
  const auth = U.getAuth(app), db = F.getFirestore(app);
  if (LOCAL) { U.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true }); F.connectFirestoreEmulator(db, '127.0.0.1', 8080); }
  return { U, F, auth, db };
})().catch(e => { fb = null; throw e; });

/* connect() が済んでから、押した操作の中で呼ぶ（間があくと、別の窓を開くのを止められる） */
export async function login() {
  const { U, auth } = await connect();
  if (LOCAL && localStorage.getItem('quizsync.test')) return U.signInWithCredential(auth, U.GoogleAuthProvider.credential(localStorage.getItem('quizsync.test')));
  const p = new U.GoogleAuthProvider();
  p.setCustomParameters({ prompt: 'select_account' });
  return U.signInWithPopup(auth, p);
}
export const logout = async () => { const { U, auth } = await connect(); await U.signOut(auth); };
export const onUser = async f => { const { U, auth } = await connect(); return U.onAuthStateChanged(auth, f); };

/* ---------- 同期 ----------
   app: { kind: 置き場の名前, items(): Map id → { data, changed }, apply(id, data | null): 反映できなければ false,
          lose(id, data): 負けた写しを残す, ask(件数): 消してよいか, state(名前, 件数), trash, core }
   同じブラウザでは、1 つのタブだけが同期する。見えているタブが引き継ぐ（隠れたタブは処理を遅らされるため） */
export function start(uid, app) {
  let on = true, leading = false, drop = null, poked = () => { };
  const chan = 'BroadcastChannel' in globalThis ? new BroadcastChannel('quizsync:' + app.kind) : null;
  const tell = (s, n = 0) => { if (on) chan?.postMessage([s, n]); app.state(s, n); };
  if (chan) chan.onmessage = e => { if (Array.isArray(e.data)) { if (!leading) app.state(...e.data); } else if (leading) poked(); };
  const take = steal => {
    if (!on || leading) return;
    if (!navigator.locks) { leading = true; drop = lead(); return; }
    navigator.locks.request('quizsync:' + app.kind, steal ? { steal: true } : {}, () => new Promise(res => {
      if (!on) { res(); return; }
      leading = true;
      const end = lead();
      drop = () => { end(); res(); };
    })).catch(() => { if (leading) { leading = false; drop?.(); drop = null; } if (on) take(false); });
  };
  const seen = () => { if (!document.hidden) take(true); };

  function lead() {
    const pre = `${uid}|${app.kind}|`, book = notebook(pre), remotes = new Map();
    let live = true, meta = new Map(), cursor = 0, ready = false, stop = null, timer = 0, busy = null, again = false, wait = 2000, sure = false;
    const F = () => fb.then(x => x.F), col = async () => { const { F, db } = await fb; return F.collection(db, 'users', uid, app.kind); };
    const next = (ms = 2000) => { if (!live) return; clearTimeout(timer); timer = setTimeout(run, ms); };
    const note = async (id, v) => { meta.set(id, v); await book.put(id, v); };
    const unpack = d => { let data = null; if (!d.gone) try { data = JSON.parse(d.data); } catch { return null; } return { data, rev: d.rev, changed: d.changed, gone: d.gone }; };

    async function listen() {
      stop?.(); ready = false;
      const f = await F(), c = await col();
      if (!live) return;
      /* 少し重ねて読む。ほぼ同時に書かれたものは、日時の順に届くとは限らない */
      const q = cursor ? f.query(c, f.where('at', '>', f.Timestamp.fromMillis(cursor - 3e5))) : c;
      stop = f.onSnapshot(q, { includeMetadataChanges: true }, s => {
        for (const { type, doc } of s.docChanges()) {
          if (type === 'removed') continue;
          const d = doc.data(), r = unpack(d);
          if (r) remotes.set(doc.id, r);
          if (d.at) cursor = Math.max(cursor, d.at.toMillis());
        }
        /* つながっていないときの空の返事を、「何もない」と取り違えない */
        if (s.metadata.fromCache) { if (!ready) tell('offline', pending()); return; }
        ready = true; wait = 2000;
        next(0);
      }, e => fail(e));
    }
    function fail(e) {
      if (!live) return;
      if (e.code === 'permission-denied' || e.code === 'unauthenticated') { tell('denied'); end(); return; }
      if (e.code !== 'unavailable') console.warn('同期', e);
      ready = false;
      tell(navigator.onLine ? 'error' : 'offline', pending());
      wait = Math.min(wait * 2, 6e4);
      clearTimeout(timer); timer = setTimeout(() => listen().catch(fail), wait);
    }
    const pending = () => { const a = app.items(); let n = 0; for (const [id, x] of a) { const m = meta.get(id); if (!m || m.h !== hash(x.data)) n++; } for (const [id, m] of meta) if (id !== '#' && m.h !== null && !a.has(id)) n++; return n; };

    async function relearn() { // 覚え書きを捨てて、はじめてつなぐときと同じように合わせる
      await book.clear(); meta = new Map(); remotes.clear(); cursor = 0;
      await listen();
    }
    /* 送る。サーバーの番号が思っていたものと違えば、書かずに今の中身を返す */
    async function push(id, local, rev) {
      const { F: f, db } = await fb, ref = f.doc(await col(), id);
      return f.runTransaction(db, async t => {
        const s = await t.get(ref), now = s.exists() ? unpack(s.data()) : null;
        if ((now?.rev ?? 0) !== rev) return now ?? { rev: 0, gone: true, data: null, changed: 0 };
        t.set(ref, { data: local ? JSON.stringify(local.data) : '', rev: rev + 1, changed: local?.changed ?? Date.now(), gone: !local, at: f.serverTimestamp() });
        return null;
      });
    }
    async function one(id) {
      for (let k = 0; k < 5 && live; k++) {
        const local = app.items().get(id) ?? null, m = meta.get(id) ?? null, r = remotes.get(id) ?? null;
        const { act, lose } = decide(local, m, r, app);
        if (act === 'none') return true;
        if (act === 'ack') { await note(id, { rev: r.rev, h: local ? hash(local.data) : null }); return true; }
        if (act === 'pull') {
          if (lose) app.lose(id, local.data); // 先に写しを残してから替える
          if (app.apply(id, r.data) === false) return false; // 今まさに書いている。あとでもう一度
          const got = app.items().get(id);
          await note(id, { rev: r.rev, h: got ? hash(got.data) : null });
          return true;
        }
        const rev = Math.max(r?.rev ?? 0, m?.rev ?? 0), other = await push(id, local, rev);
        if (other) { remotes.set(id, other); if (!other.rev) meta.delete(id); continue; }
        if (lose) app.lose(id, r.data);
        await note(id, { rev: rev + 1, h: local ? hash(local.data) : null });
        remotes.delete(id);
      }
      return false;
    }
    async function run() {
      if (!live) return;
      if (!ready || !navigator.onLine) { tell(navigator.onLine ? 'busy' : 'offline', pending()); return; }
      if (busy) { again = true; return; }
      busy = (async () => {
        const items = app.items(), known = [...meta].filter(([id, m]) => id !== '#' && m.h !== null), gone = known.filter(([id]) => !items.has(id) && !remotes.has(id));
        const g = guard(gone.length, known.length, items.size);
        if (g === 'lost') { await relearn(); return; }
        if (g === 'ask' && !sure) { tell('busy'); if (!await app.ask(gone.length)) { await relearn(); return; } sure = true; }
        const ids = [...new Set([...remotes.keys(), ...items.keys(), ...known.map(x => x[0])])].filter(id => decide(items.get(id) ?? null, meta.get(id) ?? null, remotes.get(id) ?? null, app).act !== 'none');
        if (ids.length) tell('busy', ids.length);
        let left = 0, i = 0;
        await Promise.all(Array.from({ length: 8 }, async () => { while (live && i < ids.length) if (!await one(ids[i++])) left++; }));
        if (!live) return;
        sure = false;
        if (!left) { for (const [id, r] of remotes) if (meta.get(id)?.rev === r.rev) remotes.delete(id); if (remotes.size) next(0); else { await note('#', { cursor }); tell('done'); } } else next(3000);
      })().catch(fail).finally(() => { busy = null; if (again) { again = false; next(200); } });
    }
    const online = () => { wait = 2000; clearTimeout(timer); listen().catch(fail); };
    const offline = () => tell('offline', pending());
    function end() { live = false; clearTimeout(timer); stop?.(); poked = () => { }; removeEventListener('online', online); removeEventListener('offline', offline); }

    poked = () => { if (!ready || !navigator.onLine) tell(navigator.onLine ? 'busy' : 'offline', pending()); else next(); };
    addEventListener('online', online); addEventListener('offline', offline);
    (async () => {
      tell('busy');
      meta = await book.load(); cursor = meta.get('#')?.cursor ?? 0;
      await listen();
    })().catch(fail);
    return end;
  }

  document.addEventListener('visibilitychange', seen);
  take(!document.hidden);
  return {
    /* 中身が変わったら呼ぶ */
    poke() { if (leading) poked(); else chan?.postMessage('poke'); },
    stop() { on = false; leading = false; drop?.(); drop = null; chan?.close(); document.removeEventListener('visibilitychange', seen); },
  };
}
