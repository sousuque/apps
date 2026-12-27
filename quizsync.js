/* =========================================================
   quizsync：端末どうしの同期（quiznote と quizstudio が使う）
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

/* ---------- 一覧に分かれたもの（quizstudio）の合わせ方の計算。決まりは SYNC.md の §10 ----------
   名前（key）は、一覧が「一覧の id」、問題が「一覧の id~問題の id」。
   snap    アプリの今 { lists: [{ id, name, quizzes, blank, fixed }], changed: { key: 直した時刻 }, removed: { key: 消した時刻 } }
           blank は送らなくてよい空の入れ物、fixed は名前も順番も決まっている一覧（「quiznote から」）
   meta    前に同期したとき { rev, h: 全体の印, c: 並び順を除いた印, pos, name }。h が null なら、消えた状態で同期した
   remotes サーバーから届いたもの { data, rev, changed, gone }。data は { q, pos } か { name, pos } */
export const COPIES = 'sync-copies', COPIES_NAME = '同期で重なったもの';
const isQuiz = k => k.includes('~'), listOf = k => k.split('~')[0];
/* 前の版の問題にない項目と、空の項目・はじめのステータスを、違いとみなさない */
const coreOf = d => (d.q ? Object.fromEntries(Object.entries(d.q).filter(([k, v]) => k !== 'id' && v !== '' && !(k === 'status' && v === '作成途中') && v != null && !(Array.isArray(v) && !v.length))) : { name: d.name });
export const noteOf = (rev, data, old) => (data ? { rev, h: hash(data), c: hash(coreOf(data)), pos: data.pos, name: data.name } : { rev, h: null, c: null, pos: old?.pos, name: old?.name });
const before = (a, b) => a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]);

/* 並び順の数を決める。今の並びに合う数はそのまま使い、足したものと動かしたものだけに新しい数を付ける */
export function place(ids, posOf, max = 0) {
  const at = ids.map(id => [posOf(id), id]), tail = [], prev = [];
  at.forEach((x, i) => { // 今の並びのまま数を残せる、いちばん長いつながり
    if (!Number.isFinite(x[0])) return;
    let lo = 0, hi = tail.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (before(at[tail[m]], x)) lo = m + 1; else hi = m; }
    prev[i] = lo ? tail[lo - 1] : -1; tail[lo] = i;
  });
  const keep = new Set();
  for (let i = tail.length ? tail.at(-1) : -1; i >= 0; i = prev[i]) keep.add(i);
  const out = [];
  let last = null;
  for (let i = 0; i < ids.length;) {
    if (keep.has(i)) { out.push(last = at[i][0]); i++; continue; }
    let j = i;
    while (j < ids.length && !keep.has(j)) j++;
    const n = j - i, end = j < ids.length ? at[j][0] : null, from = end === null ? Math.max(max, last ?? 0) : last ?? end - n - 1, step = end === null ? 1 : (end - from) / (n + 1);
    for (let k = 1; k <= n; k++) out.push(last = from + step * k);
    i = j;
  }
  return out;
}

/* アプリの今を、サーバーに置く形に直す。at は、送らない一覧も含めた並び順の数 */
export function flatten(snap, meta, remotes) {
  const items = new Map(), at = new Map(), max = new Map(), live = k => meta.has(k) && meta.get(k).h !== null;
  const top = (k, pos) => { const l = isQuiz(k) ? listOf(k) : ''; if (pos > (max.get(l) ?? 0)) max.set(l, pos); };
  for (const [k, m] of meta) top(k, m.pos);
  for (const [k, r] of remotes) if (r.data) top(k, r.data.pos);
  const posOf = k => meta.get(k)?.pos ?? remotes.get(k)?.data?.pos;
  const own = snap.lists.filter(l => !l.fixed);
  place(own.map(l => l.id), posOf, max.get('')).forEach((pos, i) => {
    const l = own[i];
    at.set(l.id, pos);
    if (!l.blank || live(l.id)) items.set(l.id, { data: { name: l.name, pos }, changed: snap.changed[l.id] });
  });
  for (const l of snap.lists) {
    const keys = l.quizzes.map(q => `${l.id}~${q.id}`);
    place(keys, posOf, max.get(l.id)).forEach((pos, i) => { at.set(keys[i], pos); items.set(keys[i], { data: { q: l.quizzes[i], pos }, changed: snap.changed[keys[i]] }); });
  }
  return { items, at };
}

/* すること全部を決める。
   restore 覚えがないのに消えているので取り直すもの、ask 消してよいか尋ねるもの、fetch サーバーの今を確かめるもの。この 3 つは先に済ませる
   put 端末に書くもの（null は消す）、notes 覚え書き、copies 負けた写し、push・gone 送るもの、stamp 直した時刻を今とするもの、wait 編集中で待つ数
   held 編集中の問題、alive サーバーに今もあると確かめた問題、first はじめてつなぐとき、fresh 止めたあとに入れ直したとき、sure 尋ねて「消す」と答えたあと */
export function plan(snap, meta, remotes, { held = new Set(), alive = new Set(), first = false, fresh = false, sure = false, now = Date.now() } = {}) {
  const { items, at } = flatten(snap, meta, remotes), p = { items, at, restore: [], ask: [], fetch: [], put: new Map(), notes: new Map(), copies: [], push: [], gone: [], stamp: [], wait: 0 };
  const lists = new Map(snap.lists.map(l => [l.id, l])), live = k => meta.has(k) && meta.get(k).h !== null;
  const news = k => { const r = remotes.get(k); return r && !(meta.has(k) && r.rev <= meta.get(k).rev) ? r : null; };

  /* 消えたもの。画面で消した控え（removed）のないものは、事故かもしれない */
  const known = new Map(), lost = new Map(), vanished = new Set();
  for (const k of meta.keys()) {
    if (!live(k) || news(k)) continue;
    const missing = !items.has(k) && !(k in snap.removed);
    if (!isQuiz(k)) { if (missing) p.restore.push(k); continue; }
    known.set(listOf(k), (known.get(listOf(k)) ?? 0) + 1);
    if (missing) lost.set(listOf(k), [...lost.get(listOf(k)) ?? [], k]);
  }
  const some = [];
  for (const [l, keys] of lost) if (keys.length === known.get(l)) { vanished.add(l); p.restore.push(...keys); } else if (fresh) p.restore.push(...keys); else some.push(...keys);
  if (some.length >= 20 && some.length * 2 >= [...known.values()].reduce((a, b) => a + b, 0) && !sure) p.ask = some;
  if (p.restore.length || p.ask.length) return p;

  const timeOf = k => { const c = items.get(k)?.changed; if (c !== undefined) return c; if (first) return 0; p.stamp.push(k); return now; };
  const put = (k, r) => { p.put.set(k, r.data); p.notes.set(k, noteOf(r.rev, r.data, meta.get(k))); };
  const push = (k, r) => { const i = items.get(k); p.push.push({ key: k, data: i.data, changed: timeOf(k), rev: Math.max(r?.rev ?? 0, meta.get(k)?.rev ?? 0) }); };
  const gone = (k, r) => p.gone.push({ key: k, data: null, changed: snap.removed[k] ?? now, rev: Math.max(r?.rev ?? 0, meta.get(k)?.rev ?? 0) });
  const lose = (k, d) => { if (lists.get(listOf(k))?.fixed) return; p.copies.push({ ...d.q, id: `${d.q.id.replace(/(-x[0-9a-z]+)+$/, '')}-x${hash(coreOf(d))}`.slice(-100) }); };

  /* 問題。anchor は一覧を残す理由になるもの、loose はサーバーでも残っているか分からないもの */
  const inside = new Map(), box = l => { if (!inside.has(l)) inside.set(l, { anchor: 0, loose: [], held: 0 }); return inside.get(l); };
  for (const k of new Set([...items.keys(), ...meta.keys(), ...remotes.keys()])) {
    if (!isQuiz(k)) continue;
    const i = items.get(k), m = meta.get(k), r = news(k), b = box(listOf(k)), mine = i && hash(coreOf(i.data));
    if (r && held.has(k)) { p.wait++; b.held++; continue; }
    const edited = i ? !live(k) || mine !== m.c : live(k);
    if (!r) {
      if (!i) { if (edited) gone(k); continue; }
      if (edited) { push(k); b.anchor++; continue; }
      if (alive.has(k)) b.anchor++; else b.loose.push(k);
      if (hash(i.data) !== m.h && !news(listOf(k))?.gone) push(k); // 並びだけの違い
      continue;
    }
    if (r.gone) { if (!i) p.notes.set(k, noteOf(r.rev, null, m)); else if (edited) { push(k, r); b.anchor++; } else put(k, r); continue; }
    const theirs = hash(coreOf(r.data)), moved = live(k) && theirs === m.c;
    if (!i && edited && moved) { gone(k, r); continue; }
    b.anchor++;
    if (!i || !edited) put(k, r);
    else if (hash(i.data) === hash(r.data)) p.notes.set(k, noteOf(r.rev, r.data, m));
    else if (moved) push(k, r);
    else if (mine === theirs) put(k, r);
    else if (timeOf(k) > r.changed) { lose(k, r.data); push(k, r); } else { lose(k, i.data); put(k, r); }
  }

  /* 一覧。中に残す問題があるうちは消さない */
  for (const k of new Set([...items.keys(), ...lists.keys(), ...meta.keys(), ...remotes.keys(), ...inside.keys()])) {
    if (isQuiz(k) || lists.get(k)?.fixed) continue;
    const i = items.get(k), m = meta.get(k), r = news(k), b = inside.get(k) ?? { anchor: 0, loose: [], held: 0 };
    if (lists.has(k)) {
      if (r?.gone) {
        if (m && !b.anchor) { if (b.held) p.wait++; else if (b.loose.length) p.fetch.push(...b.loose); else put(k, r); }
        else if (i) push(k, r); else p.notes.set(k, noteOf(r.rev, null, m));
      } else if (r) {
        const edited = i && (!live(k) || i.data.name !== m.name);
        if (i && hash(i.data) === hash(r.data)) p.notes.set(k, noteOf(r.rev, r.data, m));
        else if (edited && i.data.name !== r.data.name && ((live(k) && r.data.name === m.name) || timeOf(k) > r.changed)) push(k, r); else put(k, r);
      } else if (i) {
        /* 名前を変えた覚えがない（見出しが壊れて、仮の名前で戻した）ときは、サーバーの名前に戻す */
        if (live(k) && i.data.name !== m.name && i.changed === undefined && (!fresh || vanished.has(k))) p.put.set(k, { name: m.name, pos: m.pos });
        else if (!live(k) || hash(i.data) !== m.h) push(k);
      }
      continue;
    }
    if (r && !r.gone && (b.anchor || !live(k))) put(k, r);
    else if (b.anchor) { if (m || r) p.put.set(k, { name: m?.name || '復元した一覧', pos: m?.pos ?? 1 + Math.max(0, ...at.values()) }); else p.fetch.push(k); }
    else if (b.held) p.wait++;
    else if (live(k)) { if (r?.gone) p.notes.set(k, noteOf(r.rev, null, m)); else gone(k, r); }
    else if (r) p.notes.set(k, noteOf(r.rev, null, m));
  }
  p.gone.sort((a, b) => isQuiz(b.key) - isQuiz(a.key)); // 一覧を消すのは、中の問題のあと
  return p;
}

/* put と copies を今の一覧に入れて、アプリが書く形にする
   { index: 新しい見出しか null, sets: [{ id, quizzes, more: 足すものがある }], drops: 消す一覧, copies: 残した写しの数 } */
export function merged(snap, { put, copies, at }) {
  const lists = new Map(snap.lists.map(l => [l.id, { id: l.id, name: l.name, fixed: l.fixed, quizzes: l.quizzes }])), touched = new Map(), drops = [], pos = new Map(at);
  let index = false;
  for (const [k, d] of put) if (!isQuiz(k)) {
    index = true;
    if (d) { lists.set(k, { ...(lists.get(k) ?? { id: k, quizzes: [] }), name: d.name }); pos.set(k, d.pos); if (!snap.lists.some(l => l.id === k)) touched.set(k, true); } else { lists.delete(k); drops.push(k); }
  }
  const edits = new Map();
  for (const [k, d] of put) if (isQuiz(k)) { const l = listOf(k); if (!edits.has(l)) edits.set(l, new Map()); edits.get(l).set(k, d); }
  for (const [id, map] of edits) {
    const l = lists.get(id);
    if (!l) continue;
    const left = l.quizzes.filter(q => !map.has(`${id}~${q.id}`)).map(q => [pos.get(`${id}~${q.id}`), `${id}~${q.id}`, q]), add = [...map].filter(x => x[1]).map(([k, d]) => [d.pos, k, d.q]);
    l.quizzes = [...left, ...add].sort((a, b) => (before(a, b) ? -1 : 1)).map(x => x[2]);
    touched.set(id, touched.get(id) || add.length > 0);
  }
  if (copies.length) {
    if (!lists.has(COPIES)) { lists.set(COPIES, { id: COPIES, name: COPIES_NAME, quizzes: [] }); index = true; pos.set(COPIES, Infinity); }
    const l = lists.get(COPIES), ids = new Set(l.quizzes.map(q => q.id)), add = copies.filter(q => !ids.has(q.id) && ids.add(q.id));
    if (add.length) { l.quizzes = [...l.quizzes, ...add]; touched.set(COPIES, true); }
  }
  const rows = [...lists.values()].filter(l => !l.fixed);
  if (index) rows.sort((a, b) => (before([pos.get(a.id), a.id], [pos.get(b.id), b.id]) ? -1 : 1));
  return { index: index ? rows.map(({ id, name }) => ({ id, name })) : null, sets: [...touched].filter(([id]) => lists.has(id)).map(([id, more]) => ({ id, more, quizzes: lists.get(id).quizzes })), drops, copies: copies.length };
}

/* はじめてつなぐとき、同じ一覧をサーバーの番号に合わせる（§10.5）。何もしなくてよければ null
   返すものは merged と同じ形に、替えた番号 moved { 前: 新 } を足したもの */
export function join(snap, remotes, newId) {
  const theirs = new Map(), key = q => JSON.stringify([String(q.question ?? '').trim(), String(q.answer ?? '').trim()]);
  for (const [k, r] of remotes) if (!isQuiz(k) && !r.gone) theirs.set(k, { name: r.data.name, quizzes: [] });
  for (const [k, r] of remotes) if (isQuiz(k) && !r.gone) theirs.get(listOf(k))?.quizzes.push([r.data.pos, k, r.data.q]);
  for (const t of theirs.values()) t.quizzes = t.quizzes.sort((a, b) => (before(a, b) ? -1 : 1)).map(x => x[2]);
  const own = snap.lists.filter(l => !l.fixed), taken = new Set(), to = new Map(), main = own.find(l => l.id === 'main'), t = theirs.get('main');
  const mainIds = new Set(main?.quizzes.map(q => q.id));
  for (const l of own) if (theirs.has(l.id) && (l !== main || t.quizzes.some(q => mainIds.has(q.id)))) taken.add(l.id);
  for (const l of own) {
    if (taken.has(l.id) || l.blank) continue;
    const mine = l.quizzes.map(key).sort().join('\n'), same = [...theirs].find(([id, x]) => !taken.has(id) && x.name === l.name && x.quizzes.length === l.quizzes.length && x.quizzes.map(key).sort().join('\n') === mine);
    if (!same) continue;
    taken.add(same[0]);
    const pool = [...same[1].quizzes], full = q => hash(coreOf({ q }));
    to.set(l.id, { id: same[0], name: l.name, quizzes: l.quizzes.map(q => {
      let n = pool.findIndex(x => full(x) === full(q));
      if (n < 0) n = pool.findIndex(x => key(x) === key(q));
      return { ...q, id: pool.splice(n, 1)[0].id };
    }) });
  }
  if (main && !taken.has('main') && !to.has('main')) {
    if (t && main.quizzes.length && (t.quizzes.length || t.name !== main.name)) to.set('main', { id: newId(), name: main.name + '（この端末）', quizzes: main.quizzes });
  } else if (main && taken.has('main') && !to.has('main') && [...to.values()].some(x => x.id === 'main')) to.set('main', main.quizzes.length ? { id: newId(), name: main.name + '（この端末）', quizzes: main.quizzes } : null);
  /* 空の入れ物は、ほかに一覧があれば要らない */
  for (const l of own) if (l.blank && !to.has(l.id) && !(l.id === 'main' && t) && (theirs.size || own.some(x => !x.blank))) to.set(l.id, null);
  for (const [id, x] of to) if (x && x.id === id && x.quizzes.every((q, i) => q.id === own.find(l => l.id === id).quizzes[i].id)) to.delete(id);
  if (!to.size) return null;
  const rows = own.map(l => (to.has(l.id) ? to.get(l.id) : l)).filter(Boolean), used = new Set(rows.map(l => l.id));
  return { index: rows.map(({ id, name }) => ({ id, name })), sets: [...to.values()].filter(Boolean).map(({ id, quizzes }) => ({ id, quizzes, more: true })), drops: [...to.keys()].filter(id => !used.has(id)), moved: Object.fromEntries([...to].filter(([id, x]) => x && x.id !== id).map(([id, x]) => [id, x.id])) };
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
  all: list => tx('readwrite', s => { for (const [id, v] of list) if (v) s.put(v, pre + id); else s.delete(pre + id); }),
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
   同じブラウザでは、1 つのタブだけが同期する。見えているタブが引き継ぐ（隠れたタブは処理を遅らされるため）
   一覧に分かれたもの（app.read がある）は、下の leadLists が受け持つ */
export function start(uid, app) {
  let on = true, leading = false, drop = null, poked = () => { };
  const chan = 'BroadcastChannel' in globalThis ? new BroadcastChannel('quizsync:' + app.kind) : null;
  const tell = (s, n = 0, all = 0) => { if (on) chan?.postMessage([s, n, all]); app.state(s, n, all); };
  if (chan) chan.onmessage = e => { if (Array.isArray(e.data)) { if (!leading) app.state(...e.data); } else if (leading) poked(); };
  const take = steal => {
    if (!on || leading) return;
    if (!navigator.locks) { leading = true; drop = begin(); return; }
    navigator.locks.request('quizsync:' + app.kind, steal ? { steal: true } : {}, () => new Promise(res => {
      if (!on) { res(); return; }
      leading = true;
      const end = begin();
      drop = () => { end(); res(); };
    })).catch(() => { if (leading) { leading = false; drop?.(); drop = null; } if (on) take(false); });
  };
  const begin = () => (app.read ? leadLists(uid, app, tell, f => { poked = f; }) : lead());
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
    /* 中身が変わったら呼ぶ。seen は、ほかのタブの変更が見えたとき（変えたタブが知らせるので、自分が受け持っていなければ何もしない） */
    poke(seen = false) { if (leading) poked(); else if (!seen) chan?.postMessage('poke'); },
    stop() { on = false; leading = false; drop?.(); drop = null; chan?.close(); document.removeEventListener('visibilitychange', seen); },
  };
}

/* ---------- 一覧に分かれたもの（quizstudio）の同期 ----------
   1 回ごとに、今の中身・覚え書き・届いたものを比べて plan() ですることを決め、
   受け取る → 足す・直すを送る → 消すを送る、の順に進める。途中で切れても、二重になるだけで失われない。
   app: { kind, read(): snap（書き直せなければ null）, clean(key, data): 形を確かめて直した中身か null, write(merged の返すもの): 全部書けたか,
          held(): 編集中の問題, busy(): 編集中か出題中, fresh(): 止めたあとに入れ直したか, stamp(keys), settle(keys): 送り終わった（keys はまだ）,
          ask(件数): true 消す・false 戻す・null あとで, newId(), state(名前, 残り, 全体) } */
const LIMIT = 200000, SET = 100; // 1 件の大きさ（firestore.rules と同じ）と、1 度にまとめて送る数
function leadLists(uid, app, tell, hear) {
  const book = notebook(`${uid}|${app.kind}|`), remotes = new Map(), alive = new Set(), ready = new Set(), KINDS = ['lists', 'quizzes'];
  let live = true, meta = new Map(), cursor = {}, first = false, joined = false, sure = false, stops = [], timer = 0, heard = 0, busy = null, again = false, wait = 2000, turn = 0, full = false;
  const next = ms => { if (!live) return; clearTimeout(timer); timer = setTimeout(run, ms); };
  /* アプリの変更の合図は、ほかの予定で取り消さない。別のタブの変更は、届いた合図より少し遅れて見えることがある */
  const poked = () => { clearTimeout(heard); heard = setTimeout(run, 1500); };
  const ref = ({ F, db }, k) => F.doc(db, 'users', uid, isQuiz(k) ? 'quizzes' : 'lists', k);
  const remember = async notes => { if (!notes.length) return; for (const [k, v] of notes) if (v) meta.set(k, v); else meta.delete(k); await book.all(notes); };
  /* 形のおかしいものは受け取らない。データがおかしければ null */
  const unpack = (k, d) => {
    if (d.gone) return { data: null, rev: d.rev, changed: d.changed, gone: true };
    let data = null;
    try { data = /^[\w-]+(~[\w-]+)?$/.test(k) ? app.clean(k, JSON.parse(d.data)) : null; } catch { }
    return data && { data: { ...data, pos: Number.isFinite(data.pos) ? data.pos : 0 }, rev: d.rev, changed: d.changed, gone: false };
  };
  const pending = () => { const s = app.read(); if (!s) return 0; const { items } = flatten(s, meta, remotes); let n = 0; for (const [k, i] of items) if (meta.get(k)?.h !== hash(i.data)) n++; for (const [k, m] of meta) if (m.h !== null && !items.has(k)) n++; return n; };
  const rest = () => tell(navigator.onLine ? 'busy' : 'offline', pending());

  async function listen() {
    stops.forEach(f => f()); stops = []; ready.clear();
    const my = ++turn, { F: f, db } = await fb;
    if (!live || my !== turn) return;
    stops = KINDS.map(kind => {
      const c = f.collection(db, 'users', uid, kind);
      return f.onSnapshot(cursor[kind] ? f.query(c, f.where('at', '>', f.Timestamp.fromMillis(cursor[kind] - 3e5))) : c, { includeMetadataChanges: true }, s => {
        if (!live || my !== turn) return;
        for (const { type, doc } of s.docChanges()) {
          if (type === 'removed') continue;
          const d = doc.data(), r = unpack(doc.id, d);
          if (r && !(remotes.get(doc.id)?.rev > r.rev)) remotes.set(doc.id, r);
          if (d.at) cursor[kind] = Math.max(cursor[kind] ?? 0, d.at.toMillis());
        }
        /* つながっていないときの空の返事を、「何もない」と取り違えない */
        if (s.metadata.fromCache) { if (!ready.has(kind)) tell('offline', pending()); return; }
        ready.add(kind); wait = 2000;
        if (ready.size === KINDS.length) next(0);
      }, e => { if (my === turn) fail(e, true); });
    });
  }
  function fail(e, reading) {
    if (!live) return;
    if (reading && (e.code === 'permission-denied' || e.code === 'unauthenticated')) { tell('denied'); end(); return; }
    if (e.code !== 'unavailable') console.warn('同期', e);
    ready.clear();
    tell(navigator.onLine ? 'error' : 'offline', pending());
    wait = Math.min(wait * 2, 6e4);
    clearTimeout(timer); timer = setTimeout(() => listen().catch(fail), wait);
  }
  /* サーバーの今を 1 件ずつ確かめる */
  async function look(keys) {
    const x = await fb;
    await Promise.all(keys.map(async k => {
      const s = await x.F.getDocFromServer(ref(x, k)), r = s.exists() ? unpack(k, s.data()) : { data: null, rev: 0, changed: 0, gone: true };
      if (!r) return;
      if (r.rev < (meta.get(k)?.rev ?? 0)) await remember([[k, null]]);
      if (r.rev === meta.get(k)?.rev) alive.add(k); else remotes.set(k, r);
    }));
  }
  /* 覚えがないのに消えていたものを取り直す。印を先に戻すので、途中で閉じても、次に開いたときに続きができる */
  async function restore(keys) {
    if (!first) await book.put('#', { cursor: {} });
    await remember(keys.map(k => [k, null]));
    if (keys.length <= 30) { await look(keys); next(0); } else { cursor = {}; await listen(); }
  }
  const row = (x, i) => ({ data: i.data ? JSON.stringify(i.data) : '', rev: i.rev + 1, changed: i.changed, gone: !i.data, at: x.F.serverTimestamp() });
  /* まとめて送る。番号の合わないものは firestore.rules が丸ごと断るので、まず読まずに書く。断られたら、分けて確かめながら書く */
  async function send(list) {
    const x = await fb;
    try {
      await x.F.runTransaction(x.db, async t => { for (const i of list) t.set(ref(x, i.key), row(x, i)); });
    } catch (e) {
      if (e.code !== 'permission-denied') throw e;
      let missed = 0;
      for (let n = 0; n < list.length && live; n += 20) missed += await sendSlow(x, list.slice(n, n + 20));
      return missed;
    }
    await remember(list.map(i => sent(i)));
    return 0;
  }
  const sent = i => { if (!(remotes.get(i.key)?.rev > i.rev + 1)) remotes.delete(i.key); return [i.key, noteOf(i.rev + 1, i.data, meta.get(i.key))]; };
  /* 番号が思っていたものと違うものは書かずに、サーバーの今を覚える。返すのは、送れなかった数 */
  async function sendSlow(x, list) {
    const now = await x.F.runTransaction(x.db, async t => {
      const got = await Promise.all(list.map(async i => { const s = await t.get(ref(x, i.key)); return s.exists() ? s.data() : null; }));
      list.forEach((i, n) => { if ((got[n]?.rev ?? 0) === i.rev) t.set(ref(x, i.key), row(x, i)); });
      return got;
    });
    const notes = [];
    let missed = 0;
    list.forEach((i, n) => {
      const d = now[n];
      if ((d?.rev ?? 0) === i.rev) { notes.push(sent(i)); return; }
      missed++;
      if ((d?.rev ?? 0) < (meta.get(i.key)?.rev ?? 0)) notes.push([i.key, null]);
      remotes.set(i.key, d ? unpack(i.key, d) ?? { data: null, rev: d.rev, changed: 0, gone: true } : { data: null, rev: 0, changed: 0, gone: true });
    });
    await remember(notes);
    return missed;
  }
  const stuck = () => { full = true; tell('full'); };

  async function round() {
    const held = await app.held();
    if (!live) return;
    if (first && !joined) {
      if (app.busy()) { tell('busy'); next(3000); return; }
      const s = app.read(), j = s && join(s, remotes, app.newId);
      if (!s || (j && !app.write(j))) { stuck(); return; }
      joined = true;
    }
    const snap = app.read();
    if (!snap) { stuck(); return; }
    const p = plan(snap, meta, remotes, { held, alive, first, fresh: app.fresh(), sure });
    if (p.ask.length) {
      tell('busy');
      const yes = await app.ask(p.ask.length);
      if (!live) return;
      if (yes === false) await restore(p.ask); else { sure = yes === true; next(sure ? 0 : 3000); }
      return;
    }
    if (p.restore.length) { tell('busy'); await restore(p.restore); return; }
    if (p.fetch.length) { await look(p.fetch); next(0); return; }
    if (p.stamp.length) app.stamp(p.stamp);

    /* 受け取る。負けた写しも、替える前にここで残す。書けなければ何も覚えないので、「消した」とは扱われない */
    if (p.put.size || p.copies.length) {
      if (p.put.size) tell('busy', p.push.length + p.gone.length);
      if (!app.write(merged(snap, p))) { stuck(); return; }
    }
    const notes = [...p.notes], big = p.push.filter(i => JSON.stringify(i.data).length > LIMIT), up = p.push.filter(i => !big.includes(i));
    const drop = big.length ? [] : p.gone, all = up.length + drop.length; // 送れないものがある間は、移したあとの元かもしれないので、消すほうも送らない
    const idle = !p.put.size && !p.copies.length && !notes.length && !all;
    if (idle && !p.wait) { app.settle([...big, ...p.gone].map(i => i.key)); first = false; sure = false; }
    await remember(notes);

    /* 送る。一覧 → 問題 → 消す問題 → 消す一覧。足すものが送れなかったら、消すものは次に回す */
    let left = all, missed = 0;
    const steps = [up.filter(i => !isQuiz(i.key)), up.filter(i => isQuiz(i.key)), drop.filter(i => isQuiz(i.key)), drop.filter(i => !isQuiz(i.key))];
    for (const [n, list] of steps.entries()) {
      if (n > 1 && missed) break;
      let at = 0;
      if (list.length) tell('busy', left, all);
      await Promise.all(Array.from({ length: 4 }, async () => {
        while (live && at < list.length) { const part = []; for (let size = 0; at < list.length && part.length < SET && size < 1e6; at++) { part.push(list[at]); size += JSON.stringify(list[at].data).length; } missed += await send(part); left -= part.length; if (live && left) tell('busy', left, all); }
      }));
      if (!live) return;
    }
    if (!idle) { next(missed ? 300 : 0); return; }
    for (const [k, r] of remotes) if (meta.get(k)?.rev >= r.rev) remotes.delete(k);
    if (p.wait) { next(3000); return; }
    alive.clear();
    await book.put('#', { cursor });
    if (live) tell(big.length ? 'big' : 'done', big.length);
  }
  function run() {
    if (!live || full) return;
    if (ready.size < KINDS.length || !navigator.onLine) { rest(); return; }
    if (busy) { again = true; return; }
    busy = round().catch(fail).finally(() => { busy = null; if (again) { again = false; next(200); } });
  }
  const online = () => { wait = 2000; full = false; clearTimeout(timer); listen().catch(fail); }, offline = () => tell('offline', pending());
  function end() { live = false; clearTimeout(timer); clearTimeout(heard); stops.forEach(f => f()); hear(() => { }); removeEventListener('online', online); removeEventListener('offline', offline); }
  hear(() => { full = false; if (ready.size < KINDS.length || !navigator.onLine) rest(); else poked(); });
  addEventListener('online', online); addEventListener('offline', offline);
  (async () => {
    tell('busy');
    meta = await book.load();
    const s = meta.get('#');
    meta.delete('#'); first = !s; cursor = { ...s?.cursor };
    await listen();
  })().catch(fail);
  return end;
}
