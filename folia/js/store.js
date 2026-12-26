// 端末に覚える：設定は localStorage、本と写真は IndexedDB「folia」。Worker からも使う
const PRE = "folia.";
export const ls = {
  get(k, d) { try { const v = localStorage.getItem(PRE + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(PRE + k, JSON.stringify(v)); } catch { /* 覚えられなくても動きは止めない */ } },
};
/* books: { id, name, at, bytes, thumb, book }  blobs: { b: Blob, at }（キーはハッシュ）  thumbs: Blob（ハッシュ:s・ハッシュ:m）
   fonts: { id, name, at, b }  palettes: { id, name, colors, at }  gone:「本から外す」で消すと決めた写真 */
let dbp;
const open = () => dbp ||= new Promise((res, rej) => {
  const q = indexedDB.open("folia", 1);
  q.onupgradeneeded = () => { const d = q.result; d.createObjectStore("books", { keyPath: "id" }); d.createObjectStore("blobs"); d.createObjectStore("thumbs"); d.createObjectStore("fonts", { keyPath: "id" }); d.createObjectStore("palettes", { keyPath: "id" }); d.createObjectStore("gone"); };
  q.onsuccess = () => { q.result.onversionchange = () => { q.result.close(); dbp = null; }; res(q.result); };
  q.onerror = () => { dbp = null; rej(q.error); };
});
export async function tx(stores, mode, fn) {
  const d = await open();
  return new Promise((res, rej) => {
    const t = d.transaction(stores, mode); let out;
    t.oncomplete = () => res(out && "result" in out ? out.result : out);
    t.onerror = t.onabort = () => rej(t.error || new Error("保存できませんでした"));
    out = fn(t);
  });
}
export const idb = {
  get: (st, k) => tx(st, "readonly", t => t.objectStore(st).get(k)),
  all: st => tx(st, "readonly", t => t.objectStore(st).getAll()),
  keys: st => tx(st, "readonly", t => t.objectStore(st).getAllKeys()),
  put: (st, v, k) => tx(st, "readwrite", t => t.objectStore(st).put(v, k)),
  del: (st, k) => tx(st, "readwrite", t => t.objectStore(st).delete(k)),
};
export const getBlob = async h => (await idb.get("blobs", h))?.b || null;
/** 写真 1 枚分を、まとめて書く */
export const putPhoto = (hash, blob, s, m) => tx(["blobs", "thumbs"], "readwrite", t => { t.objectStore("blobs").put({ b: blob, at: Date.now() }, hash); if (s) t.objectStore("thumbs").put(s, hash + ":s"); if (m) t.objectStore("thumbs").put(m, hash + ":m"); });
export const hashesOf = book => new Set(book.photos.flatMap(p => p.edit ? [p.hash, p.edit.hash] : [p.hash]));

/** どの本からも、版の履歴（refs）からも使われていない写真を消す。「本から外す」で外したものは、版にあっても消す */
export async function sweep(refs = new Set(), now = Date.now()) {
  const used = new Set((await idb.all("books")).flatMap(r => [...hashesOf(r.book)])), gone = new Set(await idb.keys("gone")), drop = [];
  await tx("blobs", "readonly", t => { t.objectStore("blobs").openCursor().onsuccess = e => { const c = e.target.result; if (!c) return; const h = c.key; if (!used.has(h) && (gone.has(h) || !refs.has(h) && now - c.value.at > 36e5)) drop.push(h); c.continue(); }; });
  await tx(["blobs", "thumbs", "gone"], "readwrite", t => { for (const h of drop) { t.objectStore("blobs").delete(h); t.objectStore("thumbs").delete(h + ":s"); t.objectStore("thumbs").delete(h + ":m"); } t.objectStore("gone").clear(); });
  return drop.length;
}
/** 使用量。{ blobs: ハッシュ → 大きさ, orig, thumbs, fonts, usage, quota } */
export async function usage() {
  const r = { blobs: new Map(), orig: 0, thumbs: 0, fonts: 0, usage: 0, quota: 0 };
  await tx(["blobs", "thumbs", "fonts"], "readonly", t => {
    const each = (st, f) => { t.objectStore(st).openCursor().onsuccess = e => { const c = e.target.result; if (c) { f(c.key, c.value); c.continue(); } }; };
    each("blobs", (k, v) => { r.orig += v.b.size; r.blobs.set(k, (r.blobs.get(k) || 0) + v.b.size); }); each("thumbs", (k, v) => { r.thumbs += v.size; const h = k.slice(0, -2); r.blobs.set(h, (r.blobs.get(h) || 0) + v.size); }); each("fonts", (_, v) => { r.fonts += v.b.size; });
  });
  try { const e = await navigator.storage.estimate(); r.usage = e.usage || 0; r.quota = e.quota || 0; } catch { /* 調べられない環境 */ }
  return r;
}
