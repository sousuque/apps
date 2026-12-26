// 取り込みの途中を端末に残す。スマホでは、カメラを開いている間にページごと閉じられることがあるため
//   保存先は EasyEdit PDF の作品とは別の IndexedDB。仕上げるか、やめたら消す
import { uid } from "../util.js";

const NAME = "easyeditpdf-scandia", OLD = 30 * 864e5;
let dbp; const db = () => dbp ||= new Promise((res, rej) => { const q = indexedDB.open(NAME, 1); q.onupgradeneeded = () => { q.result.createObjectStore("photos"); q.result.createObjectStore("states", { keyPath: "id" }); }; q.onsuccess = () => res(q.result); q.onerror = () => { dbp = null; rej(q.error); }; });
const tx = async (mode, f) => { const d = await db(); return new Promise((res, rej) => { const t = d.transaction(["photos", "states"], mode), q = f(t.objectStore("photos"), t.objectStore("states")); t.oncomplete = () => res(q?.result); t.onerror = t.onabort = () => rej(t.error || new Error("abort")); }); };
/** 1 つの途中を、同時に 2 つのタブで開かないようにする。取れたら放す関数、取れなければ null */
const lock = id => !navigator.locks ? Promise.resolve(() => {}) : new Promise(res => { navigator.locks.request(`${NAME}:${id}`, { ifAvailable: true }, l => { if (!l) return res(null); return new Promise(free => res(free)); }).catch(() => res(() => {})); });
const wipe = id => tx("readwrite", (p, s) => { s.delete(id); p.delete(IDBKeyRange.bound(id + "/", id + "/\uffff")); });

/** 途中を開く。resume なら、ほかのタブが使っていない前回の続きを { state, photos } で返す。残せない環境でも動きは止めない */
export async function openSession(resume) {
  let id = null, free = null, back = null, ok = true;
  try {
    const all = (await tx("readonly", (p, s) => s.getAll())).sort((a, b) => b.at - a.at);
    for (const r of all) {
      const f = await lock(r.id); if (!f) continue; if (Date.now() - r.at > OLD || !r.state.pages.length) { await wipe(r.id); f(); continue; } if (!resume || back) { f(); continue; }
      const photos = new Map(); for (const k of new Set(r.state.pages.map(p => p.photo))) { const v = await tx("readonly", p => p.get(`${r.id}/${k}`)); if (v) photos.set(k, v); }
      const pages = r.state.pages.filter(p => photos.has(p.photo)); if (!pages.length) { await wipe(r.id); f(); continue; } back = { state: { ...r.state, pages }, photos }; id = r.id; free = f;
    }
    if (!id) { id = uid(); free = await lock(id); }
  } catch (e) { console.warn("途中を残せません", e); ok = false; }
  const quiet = async f => { if (ok) try { await f(); } catch (e) { console.warn("途中を残せませんでした", e); } };
  return { back, photo: (k, v) => quiet(() => tx("readwrite", p => p.put(v, `${id}/${k}`))), state: state => quiet(() => tx("readwrite", (p, s) => s.put({ id, at: Date.now(), state }))), clear: () => quiet(() => wipe(id)), close: () => free?.() };
}
