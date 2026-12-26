// 端末に覚える：設定は localStorage、作品は IndexedDB「arborant」
const PRE = "arborant.";
export const ls = {
  get(k, d) { try { const v = localStorage.getItem(PRE + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(PRE + k, JSON.stringify(v)); } catch { /* 覚えられなくても動きは止めない */ } },
};
/* works: { id, title, at, thumb, doc } */
let dbp;
const open = () => dbp ||= new Promise((res, rej) => {
  const q = indexedDB.open("arborant", 1);
  q.onupgradeneeded = () => q.result.createObjectStore("works", { keyPath: "id" });
  q.onsuccess = () => { q.result.onversionchange = () => { q.result.close(); dbp = null; }; res(q.result); };
  q.onerror = () => { dbp = null; rej(q.error); };
});
async function tx(mode, fn) {
  const d = await open();
  return new Promise((res, rej) => { const t = d.transaction("works", mode), r = fn(t.objectStore("works")); t.oncomplete = () => res(r.result); t.onerror = t.onabort = () => rej(t.error || new Error("保存できませんでした")); });
}
export const works = { get: id => tx("readonly", s => s.get(id)), all: () => tx("readonly", s => s.getAll()), put: v => tx("readwrite", s => s.put(v)), del: id => tx("readwrite", s => s.delete(id)) };
