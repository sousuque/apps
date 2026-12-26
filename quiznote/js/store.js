/* 保存。問題は IndexedDB「quiznote」に置く。
   書く前に localStorage の quiznote.pending.(id) に残し、IndexedDB に書けたら消す。
   IndexedDB は書き終わる前に閉じられると失われるが、localStorage はその場で書き終わるため。
   変えた項目だけを、そのときの内容に重ねて書く。2 つのタブで違う項目を直しても、両方が残る。 */
import { TRASH_LIFE } from './core.js';

const PEND = 'quiznote.pending.';
export const ls = {
  get(k) { try { return localStorage.getItem('quiznote.' + k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem('quiznote.' + k, v); return true; } catch { return false; } },
  del(k) { try { localStorage.removeItem('quiznote.' + k); } catch { } },
};

let dbp = null;
const open = () => dbp ??= new Promise((res, rej) => {
  const r = indexedDB.open('quiznote', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('questions', { keyPath: 'id' });
  r.onsuccess = () => {
    r.result.onversionchange = () => { r.result.close(); dbp = null; };
    r.result.onclose = () => { dbp = null; };
    res(r.result);
  };
  r.onerror = () => rej(r.error);
}).catch(e => { dbp = null; throw e; });
const tx = async (mode, fn) => {
  const t = (await open()).transaction('questions', mode);
  return new Promise((res, rej) => {
    let out;
    t.oncomplete = () => res(out);
    t.onerror = t.onabort = () => rej(t.error ?? new Error('保存できませんでした'));
    fn(t.objectStore('questions'), v => { out = v; });
  });
};

/* まだ書けていない変更。{ patch: 変えた項目（新しい問題なら全部）, made: 新しい問題か } か、{ gone: true }（完全に消す） */
const wait = new Map();
let timer = 0, running = null;
let onState = () => { }, onRemote = () => { };
const chan = 'BroadcastChannel' in globalThis ? new BroadcastChannel('quiznote') : null;

const put = (s, id, e) => {
  if (e.gone) { s.delete(id); return; }
  const r = s.get(id);
  r.onsuccess = () => {
    const old = r.result;
    if (old ? old.updated > (e.patch.updated ?? 0) && e.boot : !e.made) return; // もっと新しい内容があるか、もう消されている
    s.put({ ...old, ...e.patch, id });
  };
};

async function flush() {
  clearTimeout(timer); timer = 0;
  if (running) { await running; if (!wait.size) return; }
  if (!wait.size) return;
  const batch = new Map(wait);
  wait.clear();
  onState('saving');
  running = tx('readwrite', s => { for (const [id, e] of batch) put(s, id, e); }).then(() => {
    for (const id of batch.keys()) if (!wait.has(id)) ls.del('pending.' + id);
    chan?.postMessage([...batch].map(([id, e]) => ({ id, ...e })));
    onState(wait.size ? 'saving' : 'saved');
  }, e => {
    for (const [id, b] of batch) wait.set(id, merge(b, wait.get(id))); // 次に書くときに、もう一度試す
    onState('failed', e);
    timer ||= setTimeout(flush, 5000);
  }).finally(() => { running = null; });
  return running;
}
const merge = (a, b) => (!b ? a : b.gone || !a || a.gone ? b : { patch: { ...a.patch, ...b.patch }, made: a.made || b.made });

export const store = {
  /* 起動。前に書き終わらなかったものを取り込み、期限の切れたごみ箱を空けてから、全部を返す */
  async load() {
    const left = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k.startsWith(PEND)) try { left.push([k.slice(PEND.length), { ...JSON.parse(localStorage.getItem(k)), boot: true }]); } catch { }
      }
    } catch { }
    try {
      if (left.length) {
        await tx('readwrite', s => { for (const [id, e] of left) if (e.gone || e.patch) put(s, id, e); });
        for (const [id] of left) ls.del('pending.' + id);
      }
      const old = Date.now() - TRASH_LIFE;
      return await tx('readwrite', (s, out) => {
        const r = s.getAll();
        r.onsuccess = () => { for (const q of r.result) if (q.deleted && q.deleted < old) s.delete(q.id); out(r.result.filter(q => !(q.deleted && q.deleted < old))); };
      });
    } catch (e) {
      onState('failed', e);
      return left.filter(([, e]) => e.made).map(([id, e]) => ({ ...e.patch, id }));
    }
  },
  /* 変更を受け取り、少し待ってからまとめて書く。delay が 0 ならすぐに書く */
  save(list, delay = 300) {
    for (const { id, ...e } of list) {
      const m = merge(wait.get(id), e);
      wait.set(id, m);
      if (list.length <= 20) ls.set('pending.' + id, JSON.stringify(m)); // 大量の読み込みは、すぐ書くので残さない
    }
    onState('saving');
    clearTimeout(timer);
    if (!delay) return flush();
    timer = setTimeout(flush, delay);
  },
  flush,
  get idle() { return !wait.size && !running; },
  on(state, remote) { onState = state; onRemote = remote; },
};
if (chan) chan.onmessage = e => onRemote(e.data);
