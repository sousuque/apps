// テストの道具（ページの中で動く）：写真を作る、本を作る、書き出した PDF を pdf.js で調べる
import * as M from "../js/model.js"; import * as G from "../js/geom.js"; import { putPhoto, idb, getBlob } from "../js/store.js"; import { layoutPage, paint } from "../js/draw.js"; import { faceKey } from "../js/type.js"; import { face, loadFace } from "../js/faces.js";
export { M, G, idb, getBlob, layoutPage, paint, face, loadFace, faceKey };
export const wait = ms => new Promise(r => setTimeout(r, ms));

/** EXIF を作る。o = { orient, at: '2026:12:20 10:00:00', model, gps } */
export function exif(o) {
  const b = [], u2 = v => [v & 255, v >> 8], u4 = v => [...u2(v & 65535), ...u2(v >>> 16)], as = s => [...s].map(c => c.charCodeAt(0));
  const model = as((o.model || "TESTCAM") + "\0"), at = as((o.at || "2026:12:20 10:00:00") + "\0"), n0 = 3 + (o.gps ? 1 : 0), ifd0 = 8, d0 = ifd0 + 2 + n0 * 12 + 4, mo = d0, ex = mo + model.length + model.length % 2, dt = ex + 2 + 2 * 12 + 4, sub = dt + at.length, gps = sub + 4;
  b.push(0x49, 0x49, 42, 0, ...u4(8), ...u2(n0), ...u2(0x110), ...u2(2), ...u4(model.length), ...u4(mo), ...u2(0x112), ...u2(3), ...u4(1), ...u2(o.orient || 1), 0, 0, ...u2(0x8769), ...u2(4), ...u4(1), ...u4(ex));
  if (o.gps) b.push(...u2(0x8825), ...u2(4), ...u4(1), ...u4(gps)); b.push(...u4(0), ...model, ...(model.length % 2 ? [0] : []));
  b.push(...u2(2), ...u2(0x9003), ...u2(2), ...u4(at.length), ...u4(dt), ...u2(0x9291), ...u2(2), ...u4(3), ...as((o.ss || "00") + "\0"), 0, ...u4(0), ...at); while (b.length < gps) b.push(0);
  if (o.gps) b.push(...u2(1), ...u2(1), ...u2(2), ...u4(2), ...as("N\0"), 0, 0, ...u4(0), ...as("GPSSECRET35.6N139.7E"));
  return Uint8Array.from([...as("Exif"), 0, 0, ...b]);
}
/**
 * 向きが分かる写真を作る。左上 赤・右上 緑・左下 青・右下 黄の四角と、中央に白い十字。
 * w・h は表示の大きさ。orient を渡すと、その向きの印を付けて、元の画素は逆に回しておく
 */
export async function photo(name, w, h, o = {}) {
  const or = o.orient || 1, sw = or > 4 ? h : w, sh = or > 4 ? w : h, c = new OffscreenCanvas(sw, sh), x = c.getContext("2d");
  const inv = { 1: [1, 0, 0, 1, 0, 0], 2: [-1, 0, 0, 1, w, 0], 3: [-1, 0, 0, -1, w, h], 4: [1, 0, 0, -1, 0, h], 5: [0, 1, 1, 0, 0, 0], 6: [0, -1, 1, 0, 0, w], 7: [0, -1, -1, 0, h, w], 8: [0, 1, -1, 0, h, 0] }[or]; x.setTransform(...inv);
  if (!o.clear) { x.fillStyle = o.color || "#808080"; x.fillRect(0, 0, w, h); }
  if (o.noise) { const g = x.createLinearGradient(0, 0, w, h); for (let i = 0; i <= 20; i++) g.addColorStop(i / 20, `hsl(${(o.noise * 37 + i * 40) % 360},60%,${40 + i % 5 * 8}%)`); x.fillStyle = g; x.fillRect(0, 0, w, h); for (let i = 0; i < 1500; i++) { x.fillStyle = `hsla(${(i * 47 + o.noise * 13) % 360},70%,50%,.5)`; x.fillRect((i * 7919) % w, (i * 104729) % h, 20 + i % 90, 20 + i % 70); } }
  const q = Math.round(Math.min(w, h) * .2); for (const [col, X, Y] of [["#ff0000", 0, 0], ["#00ff00", w - q, 0], ["#0000ff", 0, h - q], ["#ffff00", w - q, h - q]]) { x.fillStyle = col; x.fillRect(X, Y, q, q); }
  x.fillStyle = "#ffffff"; x.fillRect(w * .48, h * .4, w * .04, h * .2); x.fillRect(w * .4, h * .48, w * .2, h * .04);
  const type = o.type || "image/jpeg", raw = new Uint8Array(await (await c.convertToBlob({ type, quality: o.q || .92 })).arrayBuffer()); let parts = [raw];
  if (type === "image/jpeg" && !o.bare) { const e = exif(o), n = e.length + 2; parts = [raw.subarray(0, 2), Uint8Array.of(0xff, 0xe1, n >> 8, n & 255), e, raw.subarray(2)]; }
  if (o.tail) parts.push(new TextEncoder().encode(o.tail)); return new File(parts, name, { type, lastModified: o.mtime || Date.UTC(2026, 11, 1) });
}
/** 取り込みの Worker に 1 枚ずつ渡す */
let W, wid = 0; const wres = new Map();
export function take(file, have = []) { if (!W) { W = new Worker("/folia/js/photo.worker.js", { type: "module" }); W.onmessage = ({ data: m }) => { if (m.tick) return; wres.get(m.id)(m); wres.delete(m.id); }; } return new Promise(r => { wres.set(++wid, r); W.postMessage({ t: "take", id: wid, file, have }); }); }
export async function takeAll(files) { const L = []; for (const f of files) { const r = await take(f); if (r.err) throw new Error(r.err); L.push({ id: M.uid(), ...r.ok.photo }); } return L; }
/** 書き出しの Worker を動かす */
export const run = (job, book, opts, on) => new Promise((res, rej) => {
  const w = new Worker("/folia/js/export.worker.js", { type: "module" }); w.onerror = e => rej(new Error(e.message));
  w.onmessage = ({ data: m }) => { if (m.t === "tick") { on?.(m, w); return; } w.terminate(); if (m.t === "error") rej(new Error(m.msg + "\n" + m.stack)); else res(m); }; w.postMessage({ job, book, opts });
});
let P; const V = "/easyeditpdf/vendor/pdfjs/";
export async function pdf(blob) { if (!P) { P = await import(V + "pdf.min.mjs"); P.GlobalWorkerOptions.workerSrc = V + "pdf.worker.min.mjs"; } return P.getDocument({ data: new Uint8Array(await blob.arrayBuffer()), cMapUrl: V + "cmaps/", cMapPacked: true, standardFontDataUrl: V + "standard_fonts/", wasmUrl: V + "wasm/", iccUrl: V + "iccs/", verbosity: 0 }).promise; }
/** PDF の 1 ページを、1 mm = k 画素で描く */
export async function draw(doc, n, k) { const g = await doc.getPage(n), v = g.getViewport({ scale: k * 25.4 / 72 }), c = new OffscreenCanvas(Math.round(v.width), Math.round(v.height)); await g.render({ canvasContext: c.getContext("2d"), viewport: v, background: "#fff", canvas: null }).promise; return c; }
export async function text(doc, n) { const t = await (await doc.getPage(n)).getTextContent(); return t.items.map(i => i.str).join(""); }
/** 画面と同じ描き方で、紙 1 枚を描く（k 画素/mm）。bleed は外に見せる幅 */
export async function screen(book, sheet, k, bleed = 0) {
  const by = new Map(book.photos.map(p => [p.id, p])), env = { face, photo: id => by.get(id) }, c = new OffscreenCanvas(Math.round((sheet.w + bleed * 2) * k), Math.round((sheet.h + bleed * 2) * k)), x = c.getContext("2d"), bm = new Map(); x.imageSmoothingQuality = "high";
  for (const p of book.photos) bm.set(p.id, await createImageBitmap(await getBlob(G.hashOf(p))));
  for (const F of sheet.faces) { x.setTransform(k, 0, 0, k, bleed * k, bleed * k); x.save(); x.beginPath(); const a = Math.max(F.x0, -bleed), b = Math.min(F.x1, sheet.w + bleed); x.rect(a, -bleed, b - a, sheet.h + bleed * 2); x.clip(); x.translate(F.dx, 0); paint(x, layoutPage(book, F.slot, env).ops, face, p => ({ src: bm.get(p.id) })); x.restore(); }
  return c;
}
const DATA = new WeakMap(), dataOf = c => { let d = DATA.get(c); if (!d) DATA.set(c, d = c.getContext("2d").getImageData(0, 0, c.width, c.height)); return d; };
export const px = (c, x, y) => { const d = dataOf(c), i = (Math.min(d.height - 1, Math.max(0, Math.round(y))) * d.width + Math.min(d.width - 1, Math.max(0, Math.round(x)))) * 4; return [d.data[i], d.data[i + 1], d.data[i + 2]]; };
export const near = (a, b, t = 40) => a.every((v, i) => Math.abs(v - b[i]) <= t);
/** 2 枚の絵の違い：明るさが 60 以上違う画素の割合 */
export function diff(a, b, t = 60) { const A = a.getContext("2d").getImageData(0, 0, a.width, a.height).data, B = b.getContext("2d").getImageData(0, 0, a.width, a.height).data; let n = 0; for (let i = 0; i < A.length; i += 4) if (Math.abs(A[i] - B[i]) > t || Math.abs(A[i + 1] - B[i + 1]) > t || Math.abs(A[i + 2] - B[i + 2]) > t) n++; return n / (A.length / 4); }
export const url = async c => { const b = await c.convertToBlob({ type: "image/png" }); return new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); }); };
export const faces = async book => { const k = new Set(); for (const p of book.pages) for (const i of p.items) if (i.type === "text") k.add(faceKey(i.font, i.weight)); for (const q of k) await loadFace(q); };
/** PDF の中の画像を、そのまま取り出す（圧縮していない印のある所だけを見る） */
export async function rawBytes(blob) { return new Uint8Array(await blob.arrayBuffer()); }
export const find = (b, s) => { const n = new TextEncoder().encode(s); let c = 0; outer: for (let i = 0; i + n.length <= b.length; i++) { for (let j = 0; j < n.length; j++) if (b[i + j] !== n[j]) continue outer; c++; i += n.length - 1; } return c; };
/** DCTDecode の画像を順に取り出す */
export function jpegs(b) { const s = new TextDecoder("latin1").decode(b), out = [], re = /\/Filter\/DCTDecode\/Length (\d+)>>\nstream\n/g; let m; while (m = re.exec(s)) { const a = m.index + m[0].length; out.push(b.slice(a, a + +m[1])); re.lastIndex = a + +m[1]; } return out; }
