// テストの道具（ページの中で動く）：楽譜の PDF や画像を作る、保存した中身と画面の絵を調べる
import * as L from "../vendor/pdf-lib/pdf-lib.esm.min.js"; import * as M from "../js/model.js"; import { idb, tx, inkOf, getFile } from "../js/store.js"; import * as IO from "../js/io.js"; import * as LAY from "../js/layout.js"; import { openSource } from "../js/pages.js"; import { buildPdf } from "../js/pdfout.js"; import * as V from "../js/view.js"; import { refresh } from "../js/shelf.js";
export { L, M, idb, tx, inkOf, getFile, IO, LAY, openSource, buildPdf, V, refresh };
export const S = V.S, wait = ms => new Promise(r => setTimeout(r, ms));
/** 5 線 10 段の楽譜。余白は 12%、ページ番号と、位置を調べるための黒い四角（左上・右下）を入れる。rot・crop も試せる */
export async function score(n, { title = "楽譜", rot = 0, crop, w = 595, h = 842, notes = 220, shift = 0 } = {}) {
  const d = await L.PDFDocument.create(), f = await d.embedFont("Helvetica"), k = L.rgb(0, 0, 0); d.setTitle(title);
  for (let i = 0; i < n; i++) {
    const p = d.addPage([w, h]), m = w * .12, H = h - m * 2, st = H / 10; p.drawText(`${i + 1}`, { x: w / 2, y: m * .7, size: 11, font: f }); p.drawRectangle({ x: m, y: h - m - 8, width: 8, height: 8, color: k }); p.drawRectangle({ x: w - m - 8, y: m, width: 8, height: 8, color: k });
    for (let s = 0; s < 10; s++) for (let l = 0; l < 5; l++) { const y = h - m - 14 - s * st - l * 5; p.drawLine({ start: { x: m, y }, end: { x: w - m, y }, thickness: .5, color: k }); }
    for (let q = 0; q < notes; q++) { const x = m + 20 + (q % 22) * (w - m * 2 - 30) / 22, y = h - m - 14 - Math.floor(q / 22) * st - ((q * 7 + i * 3 + shift) % 9) * 2.5; p.drawEllipse({ x, y, xScale: 3, yScale: 2.2, color: k }); p.drawLine({ start: { x: x + 3, y }, end: { x: x + 3, y: y + 16 }, thickness: .7, color: k }); }
    if (rot) p.setRotation(L.degrees(rot)); if (crop) p.setCropBox(...crop);
  }
  return new File([await d.save()], title + ".pdf", { type: "application/pdf" });
}
/** 紙をスキャンしたような、画像だけの PDF（300dpi、少しのざらつき） */
export async function scanned(n, kinds = 5) {
  const d = await L.PDFDocument.create(), im = []; for (let k = 0; k < kinds; k++) { const c = document.createElement("canvas"); c.width = 2480; c.height = 3508; const x = c.getContext("2d"); x.fillStyle = "#f4f1e8"; x.fillRect(0, 0, 2480, 3508); x.fillStyle = "#222"; for (let i = 0; i < 6000; i++) { x.globalAlpha = .08; x.fillRect((i * 7919) % 2480, (i * 104729) % 3508, 2, 2); } x.globalAlpha = 1; for (let s = 0; s < 11; s++) { for (let l = 0; l < 5; l++) x.fillRect(240, 300 + s * 270 + l * 20, 2000, 3); for (let q = 0; q < 30; q++) { x.beginPath(); x.ellipse(300 + q * 64, 300 + s * 270 + ((q * 7 + k) % 9) * 10, 13, 9, -.3, 0, 7); x.fill(); } } x.font = "80px sans-serif"; x.fillText("scan " + k, 1100, 180); im.push(await d.embedJpg(new Uint8Array(await (await new Promise(r => c.toBlob(r, "image/jpeg", .85))).arrayBuffer()))); }
  for (let i = 0; i < n; i++) d.addPage([595, 842]).drawImage(im[i % kinds], { x: 0, y: 0, width: 595, height: 842 }); return new File([await d.save()], "スキャン.pdf", { type: "application/pdf" });
}
export async function picture(name, w = 1240, h = 1754, type = "image/png") { const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, w, h); x.fillStyle = "#000"; for (let i = 0; i < 40; i++) x.fillRect(w * .1, h * .1 + i * h * .02, w * .8, 3); return new File([await new Promise(r => c.toBlob(r, type))], name, { type }); }
/** 曲を足す（情報を尋ねる窓は出さない） */
export async function add(...files) { const r = await IO.importFiles(files); await refresh(); return r; }
export const shape = async () => ({ songs: (await idb.all("songs")).sort((a, b) => a.id < b.id ? -1 : 1), sets: (await idb.all("sets")).sort((a, b) => a.id < b.id ? -1 : 1), ink: await idb.all("ink"), files: await Promise.all((await idb.keys("files")).sort().map(async k => [k, (await getFile(k)).type, await IO.sha(await getFile(k))])) });
export const wipe = () => tx(["songs", "sets", "files", "thumbs", "ink"], "readwrite", t => { for (const s of ["songs", "sets", "files", "thumbs", "ink"]) t.objectStore(s).clear(); });
/** 今の画面の書き込みを、ページの割合で測る：色の付いた画素の範囲 [x0, y0, x1, y1] */
export function inkBox(n = 0) { const o = S.els[n], c = o.ink, d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let a = 1e9, b = 1e9, e = -1, f = -1; for (let i = 3, k = 0; i < d.length; i += 4, k++) if (d[i] > 100) { const x = k % c.width, y = k / c.width | 0; a = Math.min(a, x); e = Math.max(e, x + 1); b = Math.min(b, y); f = Math.max(f, y + 1); } if (e < 0) return null; const q = (x, y) => [o.s.src[0] + x / c.width * (o.s.src[2] - o.s.src[0]), o.s.src[1] + y / c.height * (o.s.src[3] - o.s.src[1])]; return [...q(a, b), ...q(e, f)]; }
/** PDF を描いて、赤い所の範囲を割合で返す */
export async function redBox(blob, n, w = 1400) { const s = await openSource(blob, "application/pdf"), c = await s.draw(n, w), d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let a = 1e9, b = 1e9, e = -1, f = -1; for (let i = 0, k = 0; i < d.length; i += 4, k++) if (d[i] > 190 && d[i + 1] < 70 && d[i + 2] < 70) { const x = k % c.width, y = k / c.width | 0; a = Math.min(a, x); e = Math.max(e, x + 1); b = Math.min(b, y); f = Math.max(f, y + 1); } s.close(); return e < 0 ? null : [a / c.width, b / c.height, e / c.width, f / c.height]; }
/** ページの割合の点が、画面のどこか */
export function spot(u, v, n = 0) { const o = S.els[n], [x, y] = LAY.toView(o.s, u, v), r = document.querySelector("#stage").getBoundingClientRect(); return [r.left + x * S.z + S.tx, r.top + y * S.z + S.ty]; }
export const page = () => { const a = V.here(); return S.flat[a.i].p; };
export const settled = () => S.els.every(o => !o.el.classList.contains("wait"));
