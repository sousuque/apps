// 端末に覚える：設定は localStorage「standia.」、楽譜と書き込みは IndexedDB「standia」。どこにも送らない
const PRE = "standia.";
export const ls = {
  get(k, d) { try { const v = localStorage.getItem(PRE + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(PRE + k, JSON.stringify(v)); } catch { /* 覚えられなくても動きは止めない */ } },
  del(k) { try { localStorage.removeItem(PRE + k); } catch { /* 同上 */ } },
};
/* songs { id, … }  sets { id, … }  files: ハッシュ → { b: Blob, at }  thumbs:「ハッシュ:ページ」→ Blob  ink { song, page, items } */
let dbp;
const open = () => dbp ||= new Promise((res, rej) => {
  const q = indexedDB.open("standia", 1);
  q.onupgradeneeded = () => { const d = q.result; d.createObjectStore("songs", { keyPath: "id" }); d.createObjectStore("sets", { keyPath: "id" }); d.createObjectStore("files"); d.createObjectStore("thumbs"); d.createObjectStore("ink", { keyPath: ["song", "page"] }).createIndex("song", "song"); };
  q.onsuccess = () => { q.result.onversionchange = () => { q.result.close(); dbp = null; }; q.result.onclose = () => { dbp = null; }; res(q.result); };
  q.onerror = () => { dbp = null; rej(q.error); };
});
export async function tx(stores, mode, fn) {
  const d = await open();
  return new Promise((res, rej) => { const t = d.transaction(stores, mode); let out; t.oncomplete = () => res(out && "result" in out ? out.result : out); t.onerror = t.onabort = () => rej(t.error || new Error("保存できませんでした")); out = fn(t); });
}
export const idb = {
  get: (st, k) => tx(st, "readonly", t => t.objectStore(st).get(k)), all: st => tx(st, "readonly", t => t.objectStore(st).getAll()), keys: st => tx(st, "readonly", t => t.objectStore(st).getAllKeys()),
  put: (st, v, k) => tx(st, "readwrite", t => t.objectStore(st).put(v, k)), del: (st, k) => tx(st, "readwrite", t => t.objectStore(st).delete(k)),
};
export const getFile = async h => (await idb.get("files", h))?.b || null;
/** 1 曲分の書き込み。Map（ページ → items） */
export const inkOf = async song => new Map((await tx("ink", "readonly", t => t.objectStore("ink").index("song").getAll(song))).map(r => [r.page, r.items]));

/* ほかのタブへの知らせ。同じ楽譜を 2 つのタブで開いていても、古い中身で上書きしないため */
const ch = "BroadcastChannel" in globalThis ? new BroadcastChannel("standia") : null, subs = new Set();
if (ch) ch.onmessage = e => subs.forEach(f => f(e.data));
export const tell = m => ch?.postMessage(m), listen = f => { subs.add(f); return () => subs.delete(f); };

/** ページの書き込みと、曲の「最後に変えた日時」を、1 回で書く */
export async function saveInk(song, page, items) {
  const at = Date.now(); await tx(["ink", "songs"], "readwrite", t => { const I = t.objectStore("ink"), S = t.objectStore("songs"); if (items.length) I.put({ song, page, items }); else I.delete([song, page]); S.get(song).onsuccess = e => { const s = e.target.result; if (s) S.put({ ...s, at }); }; });
  tell({ t: "ink", song, page }); return at;
}
/** 曲や曲順の一部だけを変える。touch が false なら、日時を変えない（最後に開いたページなど） */
export async function patch(st, id, change, touch = true) {
  let out = null; await tx(st, "readwrite", t => { const S = t.objectStore(st); S.get(id).onsuccess = e => { const v = e.target.result; if (v) S.put(out = { ...v, ...change, ...(touch && { at: Date.now() }) }); }; });
  if (touch && out) tell({ t: st, id }); return out;
}
/** 曲を消す。ほかの曲と共有している楽譜は残し、曲順からも外す */
export async function removeSong(id) {
  await tx(["songs", "sets", "files", "thumbs", "ink"], "readwrite", t => {
    const S = t.objectStore("songs"); S.getAll().onsuccess = e => {
      const all = e.target.result, me = all.find(s => s.id === id); if (!me) return; const used = new Set(all.filter(s => s.id !== id).flatMap(s => s.files.map(f => f.hash)));
      for (const f of me.files) if (!used.has(f.hash)) { t.objectStore("files").delete(f.hash); t.objectStore("thumbs").delete(IDBKeyRange.bound(f.hash + ":", f.hash + ":\uffff")); }
      t.objectStore("ink").delete(IDBKeyRange.bound([id, 0], [id, Infinity])); S.delete(id);
    };
    const T = t.objectStore("sets"); T.getAll().onsuccess = e => { for (const s of e.target.result) if (s.songs.includes(id)) T.put({ ...s, songs: s.songs.filter(k => k !== id), at: Date.now() }); };
  });
  tell({ t: "songs", id });
}
/** 曲・楽譜・書き込み・曲順を、まとめて書く。途中で失敗したら、どれも書かない。inks は [曲の id, Map] の並び（その曲の前の書き込みは消す） */
export async function putAll({ songs = [], files = new Map(), thumbs = new Map(), inks = [], sets = [] }) {
  await tx(["songs", "sets", "files", "thumbs", "ink"], "readwrite", t => {
    for (const [h, b] of files) t.objectStore("files").put({ b, at: Date.now() }, h); for (const [k, b] of thumbs) t.objectStore("thumbs").put(b, k);
    for (const s of songs) t.objectStore("songs").put(s); for (const s of sets) t.objectStore("sets").put(s);
    const I = t.objectStore("ink"); for (const [song, m] of inks) { I.delete(IDBKeyRange.bound([song, 0], [song, Infinity])); for (const [page, items] of m) if (items.length) I.put({ song, page, items }); }
  });
  tell({ t: "songs" });
}
/** どの曲からも使われていない楽譜を消す（「置き換える」で入れ替わったものなど） */
export async function sweep() {
  await tx(["songs", "files", "thumbs"], "readwrite", t => { t.objectStore("songs").getAll().onsuccess = e => {
    const used = new Set(e.target.result.flatMap(s => s.files.map(f => f.hash))); for (const st of ["files", "thumbs"]) t.objectStore(st).getAllKeys().onsuccess = e => { for (const k of e.target.result) if (!used.has(k.slice(0, 64))) t.objectStore(st).delete(k); };
  }; });
}
export const persist = async () => { try { return await navigator.storage.persisted() || await navigator.storage.persist(); } catch { return false; } };
