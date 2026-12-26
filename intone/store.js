/* 記録の置き場（IndexedDB「intone」）。残すのは測った結果だけで、音は残さない。形は SPEC.md の §10.1 */
let dbp = null;
const open = () => dbp ??= new Promise((res, rej) => {
  const r = indexedDB.open('intone', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('recs', { keyPath: 'id' }).createIndex('at', 'at');
  r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); dbp = null; }; res(r.result); };
  r.onerror = () => rej(r.error);
}).catch(e => { dbp = null; throw e; });
async function run(mode, fn) {
  const t = (await open()).transaction('recs', mode), r = fn(t.objectStore('recs'));
  return new Promise((res, rej) => { t.oncomplete = () => res(r.result); t.onerror = t.onabort = () => rej(t.error || new Error('保存できませんでした')); });
}
/* 1 件を残し、残した形（id と日時を足したもの）を返す */
export async function save(rec) {
  const r = { id: crypto.randomUUID(), at: Date.now(), ...rec };
  await run('readwrite', s => s.put(r));
  navigator.storage?.persist?.().catch(() => { }); // ブラウザに勝手に消されにくくする
  return r;
}
/* 新しい順 */
export const all = async () => (await run('readonly', s => s.index('at').getAll())).reverse();
export const remove = id => run('readwrite', s => s.delete(id));
/* まとめて足す。同じ id のものは足さず、今あるものは変えない。足した数を返す */
export async function merge(recs) {
  const have = new Set((await all()).map(r => r.id)), add = recs.filter(r => !have.has(r.id));
  if (add.length) await run('readwrite', s => { for (const r of add) s.put(r); return {}; });
  return add.length;
}
