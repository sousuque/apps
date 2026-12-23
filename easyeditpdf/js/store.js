// 端末に覚える：設定は localStorage、作品は IndexedDB

const PRE = "easyeditpdf.";
export const ls = {
  get(k, d) { try { const v = localStorage.getItem(PRE + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(PRE + k, JSON.stringify(v)); } catch { /* 覚えられなくても動きは止めない */ } },
  del(k) { try { localStorage.removeItem(PRE + k); } catch { /* 同上 */ } },
};

let dbp;
function db() {
  return dbp ||= new Promise((res, rej) => {
    const q = indexedDB.open("easyeditpdf", 1);
    q.onupgradeneeded = () => {
      q.result.createObjectStore("docs", { keyPath: "id" });
      q.result.createObjectStore("blobs");
      q.result.createObjectStore("signs", { keyPath: "id" });
    };
    q.onsuccess = () => res(q.result);
    q.onerror = () => { dbp = null; rej(q.error); };
  });
}
async function tx(stores, mode, fn) {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction(stores, mode); let out;
    t.oncomplete = () => res(out && "result" in out ? out.result : out);
    t.onerror = t.onabort = () => rej(t.error || new Error("abort"));
    out = fn(t);
  });
}
export const idb = {
  get: (st, k) => tx(st, "readonly", t => t.objectStore(st).get(k)),
  all: st => tx(st, "readonly", t => t.objectStore(st).getAll()),
  put: (st, v, k) => tx(st, "readwrite", t => t.objectStore(st).put(v, k)),
  del: (st, k) => tx(st, "readwrite", t => t.objectStore(st).delete(k)),
  /** 作品と、まだ書いていない中身を 1 回で書く。途中で失敗したら全部やめる */
  saveDoc: (rec, blobs, drop) => tx(["docs", "blobs"], "readwrite", t => {
    const b = t.objectStore("blobs");
    for (const [k, v] of blobs) b.put(v, k);
    for (const k of drop) b.delete(k);
    t.objectStore("docs").put(rec);
  }),
};

/** 作品を消す。複製した作品と共有している中身は残す */
export async function deleteDoc(id) {
  const all = await idb.all("docs"), me = all.find(d => d.id === id); if (!me) return;
  const used = new Set(all.filter(d => d.id !== id).flatMap(d => d.blobs));
  await tx(["docs", "blobs"], "readwrite", t => {
    for (const k of me.blobs) if (!used.has(k)) t.objectStore("blobs").delete(k);
    t.objectStore("docs").delete(id);
  });
}
