// 書き出し。1 ページずつ進め、写真は 1 枚ずつ復号して、書いたら捨てる
import { sheetsOf, dimsOf, hashOf } from "./geom.js";
import { layoutPage, paint, drawTurned } from "./draw.js";
import { pdfStart } from "./pdf.js";
import { zipStart } from "./zip.js";
import { stripJpeg } from "./meta.js";
import { faceKey } from "./type.js";
import { face, loadFace } from "./faces.js";
import { getBlob, idb } from "./store.js";

let stop = false, live = 0, peak = 0;
const check = () => { if (stop) throw new Error("stop"); };
/** 書き先。ファイルに直接書くか、Blob にためて返す */
async function sinkOf(handle) {
  if (handle) { const w = await handle.createWritable(); return { write: d => w.write(d), end: async () => { await w.close(); return null; }, abort: async () => { try { await w.abort(); if (!(await handle.getFile()).size) await handle.remove?.(); } catch { /* 消せなくても困らない */ } } }; }
  let parts = [], n = 0, big = [];
  return { write(d) { parts.push(d); n += d.size ?? d.length; if (n > 16e6) { big.push(new Blob(parts)); parts = []; n = 0; } }, end: type => new Blob([...big, ...parts], { type }), abort() { parts = big = []; } };
}
async function decode(blob) { live++; peak = Math.max(peak, live); try { return await createImageBitmap(blob); } catch (e) { live--; throw e; } }
const drop = bm => { bm.close(); live--; };
const canvas = (w, h) => { const c = new OffscreenCanvas(w, h), x = c.getContext("2d", { alpha: true }); x.imageSmoothingQuality = "high"; return [c, x]; };
const jpeg = (c, quality) => c.convertToBlob({ type: "image/jpeg", quality });
const lost = new Set();
async function source(p) {
  const h = hashOf(p), b = await getBlob(h); if (b) return { b, m: p.edit || p };
  lost.add(p.name); const t = await idb.get("thumbs", h + ":m"); return t && { b: t, m: null };
}

/** PDF に入れる写真を作る。cap は解像度の上限 */
const imageMaker = (cap, quality, tag) => async (p, vis, draw) => {
  check();
  const { w: W, h: H } = dimsOf(p), src = await source(p); if (!src) return null;
  const ppi = W / (draw.w / 25.4), m = src.m, h = hashOf(p), whole = vis.x <= draw.x + .05 && vis.y <= draw.y + .05 && vis.x + vis.w >= draw.x + draw.w - .05 && vis.y + vis.h >= draw.y + draw.h - .05;
  const raw = `${h}|raw`; if (whole && made.has(raw)) return { key: raw, orient: m?.orient, turn: p.turn, rect: draw };
  if (whole && m && m.type === "image/jpeg" && m.icc !== "other" && m.comps === 3 && m.bits === 8 && ppi <= cap * 1.02) {
    const sw = m.orient > 4 ? m.h : m.w, sh = m.orient > 4 ? m.w : m.h; // 元の画素の縦横
    try { const data = stripJpeg(new Uint8Array(await src.b.arrayBuffer())); made.add(raw); return { key: raw, kind: "jpeg", data, w: sw, h: sh, orient: m.orient, turn: p.turn, rect: draw }; } catch { /* 変わった形の JPEG は、下で作り直す */ }
  }
  /* 見えている所だけを、元の画素の区切りで切り出す */
  const fx = v => (v - draw.x) / draw.w * W, fy = v => (v - draw.y) / draw.h * H, x0 = Math.max(0, Math.floor(fx(vis.x) + 1e-3)), y0 = Math.max(0, Math.floor(fy(vis.y) + 1e-3)), x1 = Math.min(W, Math.ceil(fx(vis.x + vis.w) - 1e-3)), y1 = Math.min(H, Math.ceil(fy(vis.y + vis.h) - 1e-3));
  const s = Math.min(1, cap / ppi), w = Math.max(1, Math.round((x1 - x0) * s)), hh = Math.max(1, Math.round((y1 - y0) * s)), key = [h, p.turn, x0, y0, x1, y1, w, hh, tag].join("|"), rect = { x: draw.x + x0 / W * draw.w, y: draw.y + y0 / H * draw.h, w: (x1 - x0) / W * draw.w, h: (y1 - y0) / H * draw.h };
  if (made.has(key)) return { key, w, h: hh, rect };
  const bm = await decode(src.b); let c, x;
  try { [c, x] = canvas(w, hh); const kx = w / (x1 - x0), ky = hh / (y1 - y0); drawTurned(x, bm, p.turn, { x: -x0 * kx, y: -y0 * ky, w: W * kx, h: H * ky }); } finally { drop(bm); }
  made.add(key);
  if (p.alpha) {
    const d = x.getImageData(0, 0, w, hh).data, rgb = new Uint8Array(w * hh * 3), a = new Uint8Array(w * hh);
    for (let i = 0, j = 0, k = 0; i < d.length; i += 4) { rgb[j++] = d[i]; rgb[j++] = d[i + 1]; rgb[j++] = d[i + 2]; a[k++] = d[i + 3]; }
    return { key, kind: "flate", data: rgb, mask: a, w, h: hh, rect };
  }
  return { key, kind: "jpeg", data: await jpeg(c, quality), w, h: hh, rect };
};
const made = new Set();

const jobs = {
  /* o = { unit, bleed, marks, pages, dpi, quality, view } */
  async pdf(book, o, sink, tell) {
    const byId = new Map(book.photos.map(p => [p.id, p])), env = { face, photo: id => byId.get(id) }, sheets = sheetsOf(book, o.unit, o.pages && new Set(o.pages));
    const pdf = await pdfStart(sink, { bleed: o.bleed, marks: o.marks, title: book.name, author: book.author, rtl: book.bind === "right", view: o.view }, { face, image: imageMaker(o.dpi || Infinity, o.quality, o.dpi + ":" + o.quality) });
    for (const [i, s] of sheets.entries()) { check(); tell(i, sheets.length, s.nos); await pdf.page(s, slot => layoutPage(book, slot, env)); }
    const r = await pdf.end(); return { ...r, type: "application/pdf" };
  },
  /* o = { unit, pages, dpi, type, quality, base } */
  async images(book, o, sink, tell) {
    const byId = new Map(book.photos.map(p => [p.id, p])), env = { face, photo: id => byId.get(id) }, sheets = sheetsOf(book, o.unit, o.pages && new Set(o.pages)), zip = sheets.length > 1 ? zipStart(sink) : null, k = o.dpi / 25.4, ext = o.type === "image/png" ? "png" : "jpg";
    for (const [i, s] of sheets.entries()) {
      check(); tell(i, sheets.length, s.nos); const [c, x] = canvas(Math.round(s.w * k), Math.round(s.h * k)), kx = c.width / s.w, ky = c.height / s.h;
      for (const F of s.faces) {
        const a = Math.max(0, F.x0), b = Math.min(s.w, F.x1); x.setTransform(kx, 0, 0, ky, 0, 0); x.save(); x.beginPath(); x.rect(a, 0, b - a, s.h); x.clip(); x.translate(F.dx, 0);
        for (const op of layoutPage(book, F.slot, env).ops) {
          check(); if (op.t !== "photo") { paint(x, [op], face, null); continue; }
          const src = await source(op.photo); if (!src) continue; const bm = await decode(src.b); try { paint(x, [op], face, () => ({ src: bm })); } finally { drop(bm); }
        }
        x.restore();
      }
      const blob = await c.convertToBlob({ type: o.type, quality: o.quality }); if (zip) await zip.add(`${o.base}_${s.nos.map(n => String(n).padStart(3, "0")).join("-")}.${ext}`, blob); else await sink.write(blob);
    }
    if (zip) await zip.end(); return { pages: sheets.length, type: zip ? "application/zip" : o.type };
  },
  /* 本のファイル：設定・元の写真・直した写真・縮小画像 */
  async folia(book, o, sink, tell) {
    const zip = zipStart(sink), L = [...new Map(book.photos.flatMap(p => p.edit ? [[p.hash, "photos/"], [p.edit.hash, "edits/"]] : [[p.hash, "photos/"]]))]; await zip.add("book.json", JSON.stringify({ app: "folia", v: 1, book }));
    for (const [i, [h, dir]] of L.entries()) {
      check(); tell(i, L.length, null); const b = await getBlob(h); if (b) await zip.add(dir + h + ({ "image/png": ".png", "image/webp": ".webp" }[b.type] || ".jpg"), b); else lost.add(h);
      for (const q of ["s", "m"]) { const t = await idb.get("thumbs", h + ":" + q); if (t) await zip.add(`thumbs/${h}_${q}${t.type === "image/webp" ? ".webp" : ".jpg"}`, t); }
    }
    await zip.end(); return { type: "application/octet-stream" };
  },
};
addEventListener("message", async ({ data: m }) => {
  if (m.t === "stop") { stop = true; return; }
  let sink; const t0 = performance.now();
  try {
    if (m.job !== "folia") { const keys = new Set(); for (const p of m.book.pages) for (const i of p.items) if (i.type === "text") keys.add(faceKey(i.font, i.weight)); for (const k of keys) await loadFace(k); }
    sink = await sinkOf(m.handle); const tell = (i, n, nos) => postMessage({ t: "tick", i, n, nos });
    const r = await jobs[m.job](m.book, m.opts, sink, tell); check(); const blob = await sink.end(r.type);
    postMessage({ t: "done", blob, size: r.size ?? blob?.size, pages: r.pages, peak, lost: [...lost], ms: performance.now() - t0 });
  } catch (e) { await sink?.abort(); postMessage(stop ? { t: "stopped" } : { t: "error", msg: e?.name === "QuotaExceededError" ? "保存先の空きが足りません" : String(e?.message || e), stack: String(e?.stack || "") }); }
});
