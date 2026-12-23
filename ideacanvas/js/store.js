"use strict";
/* IndexedDB。boards に作品、assets に元の画像を置く */
const store = (() => {
  let dbp = null;
  const open = () => dbp || (dbp = new Promise((res, rej) => {
    const r = indexedDB.open("ideacanvas", 1);
    r.onupgradeneeded = () => { r.result.createObjectStore("boards", { keyPath: "id" }); r.result.createObjectStore("assets", { keyPath: "id" }); };
    r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); dbp = null; }; res(r.result); };
    r.onerror = () => { dbp = null; rej(r.error); };
  }));
  const wrap = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const os = async (n, mode = "readonly") => (await open()).transaction(n, mode).objectStore(n);
  /* 書き込みは、取引が終わるまで待ってから成功とみなす */
  const write = async (n, f) => {
    const t = (await open()).transaction(n, "readwrite"), s = t.objectStore(n);
    return new Promise((res, rej) => { t.oncomplete = () => res(); t.onerror = t.onabort = () => rej(t.error || new Error("abort")); f(s); });
  };
  return {
    board: async id => wrap((await os("boards")).get(id)),
    boards: async () => (await wrap((await os("boards")).getAll())).sort((a, b) => b.updated - a.updated),
    putBoard: b => write("boards", s => s.put(b)),
    delBoard: id => write("boards", s => s.delete(id)),
    asset: async id => wrap((await os("assets")).get(id)),
    assetKeys: async () => wrap((await os("assets")).getAllKeys()),
    putAssets: list => write("assets", s => list.forEach(a => s.put(a))),
    /* どの作品からも使われていない画像を片付ける。追加から 1 日以内のものは、別のタブで使っているかもしれないので残す */
    async gc() {
      const used = new Set(); for (const b of await this.boards()) for (const e of b.els) if (e.asset) used.add(e.asset);
      const limit = Date.now() - 864e5;
      await write("assets", s => { s.openCursor().onsuccess = ev => { const c = ev.target.result; if (!c) return; if (!used.has(c.key) && c.value.created < limit) c.delete(); c.continue(); }; });
    },
    async usage() { try { return (await navigator.storage.estimate()).usage; } catch (e) { return null; } }
  };
})();
