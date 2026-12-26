// 写真の読み込み。1 枚ずつ、見出しを読む → ハッシュ → 縮小画像 → 保存。本のファイルを開くのもここ
import { readMeta } from "./meta.js";
import { putPhoto, idb } from "./store.js";
import { zipRead } from "./zip.js";

const hex = b => [...new Uint8Array(b)].map(v => v.toString(16).padStart(2, "0")).join("");
const sha = async blob => hex(await crypto.subtle.digest("SHA-256", await blob.arrayBuffer()));
const TYPE = { jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };
async function shrink(bm, long, type, quality) {
  const s = Math.min(1, long / Math.max(bm.width, bm.height)), c = new OffscreenCanvas(Math.max(1, Math.round(bm.width * s)), Math.max(1, Math.round(bm.height * s))), x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(bm, 0, 0, c.width, c.height);
  return [await c.convertToBlob({ type, quality }), c, x];
}
const why = { heic: "HEIC は読み込めません。JPEG に書き出してから読み込んでください", raw: "RAW は読み込めません。Imagedit で JPEG に書き出してから読み込んでください", "?": "対応していない形式です（JPEG・PNG・WebP）", bad: "ファイルが壊れていて開けません" };
const fail = k => Object.assign(new Error(why[k]), { why: k });

/** 1 枚を取り込む。have にあるハッシュなら { dup } を返す */
async function take(file, have) {
  const m = await readMeta(file); if (!TYPE[m.type]) throw fail(m.type);
  const hash = await sha(file); if (have.includes(hash)) return { dup: true };
  const blob = file.type === TYPE[m.type] ? file : file.slice(0, file.size, TYPE[m.type]); let bm;
  try { bm = await createImageBitmap(blob); } catch { throw fail("bad"); }
  try {
    const w = bm.width, h = bm.height; let [mid, c, x] = await shrink(bm, 2048, "image/jpeg", .85), alpha = false;
    if (m.type !== "jpeg") { const d = x.getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 4) if (d[i] < 250) { alpha = true; break; } if (alpha) mid = await c.convertToBlob({ type: "image/webp", quality: .9 }); }
    const [small] = await shrink(bm, 320, alpha ? "image/webp" : "image/jpeg", .8); await putPhoto(hash, new Blob([blob], { type: blob.type }), small, mid);
    const t = new Date(file.lastModified || Date.now()), z = v => String(v).padStart(2, "0"), local = `${t.getFullYear()}-${z(t.getMonth() + 1)}-${z(t.getDate())}T${z(t.getHours())}:${z(t.getMinutes())}:${z(t.getSeconds())}`;
    const cam = {}; for (const k of ["model", "lens", "f", "t", "iso"]) if (m[k]) cam[k] = m[k];
    return { photo: { hash, name: file.name || "写真", type: TYPE[m.type], bytes: file.size, w, h, orient: m.orient || 1, turn: 0, at: m.at || local, atFrom: m.at ? "exif" : "file", cam, icc: m.icc, comps: m.comps || 0, bits: m.bits || 8, ...(alpha ? { alpha: true } : {}), rate: 0, edit: null } };
  } finally { bm.close(); }
}
/** 本のファイルを開いて、写真を保存する。ハッシュが合わない写真は入れない */
async function unpack(file, tell) {
  const z = await zipRead(file), bj = z.get("book.json"); if (!bj) throw new Error("Folia の本のファイルではありません");
  const j = JSON.parse(await (await bj()).text()); if (j.app !== "folia") throw new Error("Folia の本のファイルではありません"); if (!(j.v <= 1)) throw new Error("新しい版の Folia で作ったファイルです。ページを読み込み直して、最新の版で開いてください");
  const L = [...z.keys()].filter(k => /^(photos|edits)\/[0-9a-f]{64}\.(jpg|png|webp)$/.test(k)), have = new Set(await idb.keys("blobs")); let bad = 0;
  for (const [i, k] of L.entries()) {
    tell(i, L.length); const h = k.split("/")[1].slice(0, 64), type = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" }[k.split(".").pop()]; if (have.has(h)) continue;
    const b = await z.get(k)(type), copy = new Blob([await b.arrayBuffer()], { type }); if (await sha(copy) !== h) { bad++; continue; }
    const th = async q => { for (const [e, t] of [["jpg", "image/jpeg"], ["webp", "image/webp"]]) { const f = z.get(`thumbs/${h}_${q}.${e}`); if (f) return new Blob([await (await f(t)).arrayBuffer()], { type: t }); } return null; }; let s = await th("s"), m = await th("m");
    if (!s || !m) { let bm; try { bm = await createImageBitmap(copy); } catch { bad++; continue; } const t = type === "image/jpeg" ? type : "image/webp"; [s] = await shrink(bm, 320, t, .8); [m] = await shrink(bm, 2048, t, .85); bm.close(); }
    await putPhoto(h, copy, s, m);
  }
  return { book: j.book, bad };
}
addEventListener("message", async ({ data: m }) => {
  const reply = r => postMessage({ id: m.id, ...r });
  try { reply({ ok: m.t === "take" ? await take(m.file, m.have) : await unpack(m.file, (i, n) => postMessage({ id: m.id, tick: [i, n] })) }); }
  catch (e) { reply({ err: e?.name === "QuotaExceededError" ? "ブラウザの保存領域が足りません" : e?.message || String(e), why: e?.name === "QuotaExceededError" ? "quota" : e?.why || "" }); }
});
