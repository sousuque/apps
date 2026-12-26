/* 保存。設定は localStorage の differ.（項目）、作業中の文章は IndexedDB の differ に 1 件だけ置く */
export const mem = {
  get(k, d) { try { const v = localStorage.getItem('differ.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('differ.' + k, JSON.stringify(v)); } catch { } },
};
let db;
const open = () => db ??= new Promise((res, rej) => {
  const r = indexedDB.open('differ', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('work');
  r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); db = null; }; res(r.result); };
  r.onerror = () => { db = null; rej(r.error); };
});
const run = async (mode, fn) => { const t = (await open()).transaction('work', mode), q = fn(t.objectStore('work')); return new Promise((res, rej) => { t.oncomplete = () => res(q.result); t.onerror = t.onabort = () => rej(t.error); }); };
export const load = () => run('readonly', s => s.get('now'));
export const save = v => run('readwrite', s => s.put(v, 'now'));
export const wipe = () => run('readwrite', s => s.delete('now'));
/* 保存するタブを 1 つにする。読み込み直したときは、前のページが放すまで少し待つ。取れたら true */
export const hold = () => !navigator.locks ? Promise.resolve(true) : new Promise(res => {
  navigator.locks.request('differ:work', { signal: AbortSignal.timeout(1500) }, () => { res(true); return new Promise(() => { }); }).catch(() => res(false));
});
