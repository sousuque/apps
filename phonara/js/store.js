/* 端末に覚える。設定は localStorage の phonara.（項目）、中身は IndexedDB の phonara
   work: 'now' に作業の中身 1 件 / audio: 録音の ID ごとに { id, fs, pcm } / live: 録音中の音。閉じても残るように、1 秒ごとに足す */
export const mem = {
  get(k, d) { try { const v = localStorage.getItem('phonara.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('phonara.' + k, JSON.stringify(v)); } catch { } },
};
let db;
const open = () => db ??= new Promise((res, rej) => {
  const r = indexedDB.open('phonara', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('work'); r.result.createObjectStore('audio', { keyPath: 'id' }); r.result.createObjectStore('live', { autoIncrement: true }); };
  r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); db = null; }; r.result.onclose = () => { db = null; }; res(r.result); };
  r.onerror = () => { db = null; rej(r.error); };
});
async function run(names, mode, fn) {
  const t = (await open()).transaction(names, mode), q = fn(...[].concat(names).map(n => t.objectStore(n)));
  return new Promise((res, rej) => { t.oncomplete = () => res(q?.result); t.onerror = t.onabort = () => rej(t.error || new Error('保存できませんでした')); });
}
export const loadWork = () => run('work', 'readonly', s => s.get('now'));
export const saveWork = v => run('work', 'readwrite', s => s.put(v, 'now'));
export const getAudio = id => run('audio', 'readonly', s => s.get(id));
export const audioIds = () => run('audio', 'readonly', s => s.getAllKeys());
export const putAudio = (...list) => run('audio', 'readwrite', s => { for (const a of list) s.put(a); });
export const dropAudio = ids => run('audio', 'readwrite', s => { for (const id of ids) s.delete(id); });
export const live = {
  add: v => run('live', 'readwrite', s => s.add(v)),
  all: () => run('live', 'readonly', s => s.getAll()),
  clear: () => run('live', 'readwrite', s => s.clear()),
};
export const persist = () => navigator.storage?.persist?.().catch(() => { });

/* 使うタブを 1 つにする。2 つのタブで開くと、あとから保存したほうが前のものを消してしまうため */
const chan = 'BroadcastChannel' in globalThis ? new BroadcastChannel('phonara') : null; let release = null;
const grab = opt => new Promise(res => navigator.locks.request('phonara:work', opt, k => { if (!k) return res(false); res(true); return new Promise(r => { release = r; }); }).catch(() => { onlost(); res(false); }));
let onlost = () => { };
export async function hold({ flush, lost }) {
  if (!navigator.locks) return true;
  onlost = lost;
  chan?.addEventListener('message', async e => { if (e.data === 'give' && release) { await flush().catch(() => { }); const r = release; release = null; lost(); r(); } });
  return grab({ signal: AbortSignal.timeout(1200) });
}
/* ほかのタブに保存してもらってから、こちらに移す。返事がなければ取り上げる */
export async function take() { chan?.postMessage('give'); return await grab({ signal: AbortSignal.timeout(3000) }) || grab({ steal: true }); }
