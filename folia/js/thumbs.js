// 縮小画像を持っておく。一覧は URL、紙面は ImageBitmap で使う
import { idb } from "./store.js";
const U = new Map(), B = new Map(), MAX = { s: 220, m: 24 };
export function urlOf(hash, q = "s") { const k = hash + ":" + q; let p = U.get(k); if (!p) U.set(k, p = idb.get("thumbs", k).then(b => b ? URL.createObjectURL(b) : "")); return p; }
const load = async (hash, q) => { const b = await idb.get("thumbs", hash + ":" + q); return b ? createImageBitmap(b) : null; };
/** すぐ使える絵を返す。なければ読み始めて、読めたら ready を呼ぶ */
export function bmOf(hash, q, ready) {
  const k = hash + ":" + q; let e = B.get(k); if (e) { B.delete(k); B.set(k, e); if (!e.bm && ready) e.cb.add(ready); return e.bm; }
  e = { bm: null, q, cb: new Set(ready ? [ready] : []) }; B.set(k, e); load(hash, q).then(bm => { e.bm = bm; for (const f of e.cb) f(); e.cb.clear(); }).catch(err => { console.warn(err); B.delete(k); });
  let n = 0; for (const [, v] of B) if (v.q === q) n++; for (const [key, v] of B) { if (n <= MAX[q]) break; if (v.q === q && v.bm && v !== e) { v.bm.close(); B.delete(key); n--; } }
  return null;
}
/** 大きいほうがまだなら、小さいほうで代わりをする */
export const bestOf = (hash, q, ready) => bmOf(hash, q, ready) || (q === "m" ? bmOf(hash, "s", ready) : null);
export const waitBm = (hash, q) => new Promise(res => { const b = bmOf(hash, q, () => res(B.get(hash + ":" + q)?.bm || null)); if (b) res(b); });
export function clear() { for (const p of U.values()) p.then(u => u && URL.revokeObjectURL(u)); U.clear(); for (const e of B.values()) e.bm?.close(); B.clear(); }
/** 見えたときに絵を読む */
const io = new IntersectionObserver(L => { for (const e of L) if (e.isIntersecting) { io.unobserve(e.target); urlOf(e.target.dataset.h).then(u => { if (u) e.target.src = u; }); } }, { rootMargin: "300px" });
export const lazy = (img, hash) => { if (img.dataset.h === hash) return; img.dataset.h = hash; img.removeAttribute("src"); io.observe(img); };
