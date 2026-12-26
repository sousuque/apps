// 書体を読み込んで持っておく。画面と Worker の両方で使う
import { Face, faceFile, embedReason } from "./type.js";
import { idb } from "./store.js";

const got = new Map(), wait = new Map(), lost = new Set(), SUB = "zenmin:400"; // 見つからない書体の代わり
/** 今すぐ使える書体。見つからない書体は、代わりの書体を返す */
export const face = key => got.get(key) || (lost.has(key) ? got.get(SUB) || null : null);
export const isLost = key => lost.has(key);
export function loadFace(key) {
  if (got.has(key)) return Promise.resolve(got.get(key));
  let p = wait.get(key); if (p) return p;
  wait.set(key, p = (async () => {
    try {
      const url = faceFile(key); let b;
      if (url) { const r = await fetch(url); if (!r.ok) throw new Error("書体を読めませんでした"); b = new Uint8Array(await r.arrayBuffer()); }
      else { const rec = await idb.get("fonts", key); if (!rec) { lost.add(key); await loadFace(SUB); return face(key); } b = new Uint8Array(await rec.b.arrayBuffer()); if (embedReason(b)) throw new Error("使えない書体です"); }
      const f = new Face(b, key); got.set(key, f); lost.delete(key); return f;
    } finally { wait.delete(key); }
  })());
  return p;
}
export const forget = key => { got.delete(key); lost.delete(key); };
