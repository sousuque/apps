// 端末に覚える：設定は localStorage「vertexia.」、作品・形・フォントは IndexedDB「vertexia」
const PRE = 'vertexia.';
export const ls = {
  get(k, d) { try { const v = localStorage.getItem(PRE + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(PRE + k, JSON.stringify(v)); } catch { /* 覚えられなくても動きは止めない */ } },
};
/* works { id, title, at, thumb, doc }、geos { id: 中身から作った名前, data: ArrayBuffer }、fonts { id, name, data } */
let dbp; const open = () => dbp ||= new Promise((res, rej) => {
  const q = indexedDB.open('vertexia', 1); q.onupgradeneeded = () => { for (const s of ['works', 'geos', 'fonts']) q.result.createObjectStore(s, { keyPath: 'id' }); };
  q.onsuccess = () => { q.result.onversionchange = () => { q.result.close(); dbp = null; }; res(q.result); }; q.onerror = () => { dbp = null; rej(q.error); };
});
const tx = async (s, mode, fn) => { const d = await open(); return new Promise((res, rej) => { const t = d.transaction(s, mode), r = fn(...[].concat(s).map(n => t.objectStore(n))); t.oncomplete = () => res(r?.result); t.onerror = t.onabort = () => rej(t.error || new Error('保存できませんでした')); }); };
const box = s => ({ get: id => tx(s, 'readonly', o => o.get(id)), all: () => tx(s, 'readonly', o => o.getAll()), keys: () => tx(s, 'readonly', o => o.getAllKeys()), put: v => tx(s, 'readwrite', o => o.put(v)), del: id => tx(s, 'readwrite', o => o.delete(id)) });
export const works = box('works'), geos = box('geos'), fonts = box('fonts');
/** 作品と、まだ置いていない形を、1 度に保存する。途中で止まっても、片方だけが残ることはない。形があるかどうかは、毎回ここで確かめる（ほかのタブが片付けていることがある） */
export const saveWork = (rec, ids, data) => tx(['works', 'geos'], 'readwrite', (w, g) => { for (const id of ids) { const q = g.getKey(id); q.onsuccess = () => { if (q.result === undefined) g.put({ id, data: data(id) }); }; } w.put(rec); });
/** どの作品からも、残す一覧からも使われていない形を消す */
geos.sweep = keep => tx(['works', 'geos'], 'readwrite', (w, g) => { const q = w.getAll(); q.onsuccess = () => { const use = new Set(keep); for (const r of q.result) { for (const o of Object.values(r.doc?.objs ?? {})) for (const m of [o, ...o.slots ?? []]) for (const k of ['mesh', 'tex', 'btex']) if (m[k]) use.add(m[k]); if (r.doc?.look?.file) use.add(r.doc.look.file); } const k = g.getAllKeys(); k.onsuccess = () => { for (const id of k.result) if (!use.has(id)) g.delete(id); }; }; });
export const persist = () => navigator.storage?.persist?.().catch(() => { });
