// 書き込みを重ねた PDF を作る。元のページはそのまま写し、書き込みは線のまま上に足す（文字だけは絵にする）
import * as L from "../vendor/pdf-lib/pdf-lib.esm.min.js";
import { getFile } from "./store.js";
import { openSource } from "./pages.js";
import { shapes, drawItem, MARK_ALPHA } from "./ink.js";
import { Stopped } from "./ui.js";

/** 画面の向きで左上が原点（下向きが正、pt）の座標を、PDF のページの座標に直す行列。pdf.js の見せ方に合わせる */
export function pageMatrix([x0, y0, x1, y1], rot) {
  const w = x1 - x0, h = y1 - y0; return { w: rot % 180 ? h : w, h: rot % 180 ? w : h, m: { 0: [1, 0, 0, -1, x0, y1], 90: [0, 1, 1, 0, x0, y0], 180: [-1, 0, 0, 1, x1, y0], 270: [0, -1, -1, 0, x1, y1] }[rot] };
}
/** pdf.js と同じ決め方の、見せる範囲（CropBox と MediaBox の重なり） */
function viewBox(pg) { const a = pg.getMediaBox(), c = pg.getCropBox(), n = b => [Math.min(b.x, b.x + b.width), Math.min(b.y, b.y + b.height), Math.max(b.x, b.x + b.width), Math.max(b.y, b.y + b.height)], A = n(a), C = n(c), r = [Math.max(A[0], C[0]), Math.max(A[1], C[1]), Math.min(A[2], C[2]), Math.min(A[3], C[3])]; return r[2] > r[0] && r[3] > r[1] ? r : A; }
const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255);
function ops(cmds) {
  const out = []; let X = 0, Y = 0; for (const [c, ...v] of cmds) { if (c === "M") out.push(L.moveTo(...v)); else if (c === "L") out.push(L.lineTo(...v)); else if (c === "C") out.push(L.appendBezierCurve(...v)); else if (c === "Q") { const [a, b, x, y] = v; out.push(L.appendBezierCurve(X + (a - X) * 2 / 3, Y + (b - Y) * 2 / 3, x + (a - x) * 2 / 3, y + (b - y) * 2 / 3, x, y)); } else out.push(L.closePath()); if (v.length) [X, Y] = v.slice(-2); } return out;
}
async function textPng(it, W, H) {
  const k = 5, z = it.z * W, c = document.createElement("canvas"), x = c.getContext("2d"), lines = it.s.split("\n"); const f = () => { x.font = `500 ${z}px "Zen Kaku Gothic New","Hiragino Kaku Gothic ProN","Noto Sans CJK JP","Yu Gothic",sans-serif`; }; f(); const w = Math.max(...lines.map(s => x.measureText(s).width)) + z * .3, h = z * (1.35 * lines.length + .3);
  c.width = Math.ceil(w * k); c.height = Math.ceil(h * k); x.setTransform(k, 0, 0, k, -it.x * W * k, -it.y * H * k); drawItem(x, it, W, H); const b = await new Promise(r => c.toBlob(r, "image/png")); return { png: new Uint8Array(await b.arrayBuffer()), x: it.x * W, y: it.y * H, w: c.width / k, h: c.height / k };
}
async function drawInk(doc, pg, items) {
  if (!items.length) return; const rot = ((Math.round(pg.getRotation().angle / 90) * 90) % 360 + 360) % 360, { w, h, m } = pageMatrix(viewBox(pg), rot), out = [L.pushGraphicsState(), L.concatTransformationMatrix(...m), L.setLineCap(1), L.setLineJoin(1)]; let mark = null;
  for (const it of [...items.filter(i => i.t === "mk"), ...items.filter(i => i.t !== "mk")]) {
    if (it.t === "tx") { const t = await textPng(it, w, h), im = await doc.embedPng(t.png), name = pg.node.newXObject("StText", im.ref); out.push(L.pushGraphicsState(), L.concatTransformationMatrix(t.w, 0, 0, -t.h, t.x, t.y + t.h), L.drawObject(name), L.popGraphicsState()); continue; }
    const s = shapes(it, w, h); if (!s) continue; const c = rgb(s.color); out.push(L.pushGraphicsState(), L.concatTransformationMatrix(1, 0, 0, 1, s.x, s.y), L.setFillingRgbColor(...c), L.setStrokingRgbColor(...c));
    if (s.mark) { mark ||= pg.node.newExtGState("StMark", doc.context.obj({ Type: "ExtGState", CA: MARK_ALPHA, ca: MARK_ALPHA, BM: "Multiply" })); out.push(L.setGraphicsState(mark)); }
    if (s.fill) out.push(...ops(s.fill), L.fill()); if (s.line) out.push(L.setLineWidth(s.lw), ...ops(s.line), L.stroke()); out.push(L.popGraphicsState());
  }
  out.push(L.popGraphicsState()); pg.pushOperators(...out);
}
/** 曲を順につないで、1 つの PDF にする。list は [{ song, ink: Map }]。pick(items, song) で、入れる書き込みを選ぶ */
export async function buildPdf(list, pick, prog) {
  const total = list.reduce((n, l) => n + l.song.pages.length, 0), only = list.length === 1 && list[0].song.files.length === 1 && list[0].song.files[0].type === "application/pdf" && list[0].song.pages.every((p, i) => p.n === i + 1); let out = null, done = 0;
  const load = async f => { const b = await getFile(f.hash); if (!b) throw new Error(`「${f.name}」のファイルがありません`); return { b, doc: f.type === "application/pdf" ? await L.PDFDocument.load(await b.arrayBuffer(), { password: f.pw, updateMetadata: false }).catch(() => null) : null }; };
  if (only) { const s = await load(list[0].song.files[0]); if (s.doc && s.doc.getPageCount() === total) out = s.doc; } const whole = !!out; out ||= await L.PDFDocument.create({ updateMetadata: false }); if (!whole && list.length === 1) out.setTitle(list[0].song.title);
  for (const { song, ink } of list) {
    const src = new Map(), pages = [];
    if (!whole) for (const [k, f] of song.files.entries()) { // ファイルごとに、使うページをまとめて写す
      const s = await load(f), idx = song.pages.map((p, i) => [p, i]).filter(([p]) => p.f === k); let copied = null; if (s.doc) copied = await out.copyPages(s.doc, idx.map(([p]) => p.n - 1)).catch(() => null); if (copied) idx.forEach(([, i], q) => { pages[i] = copied[q]; }); else src.set(k, await openSource(s.b, f.type, f.pw));
    }
    for (const [i, p] of song.pages.entries()) {
      if (prog?.stop) throw new Stopped(); prog?.step(`${song.title}　${i + 1} / ${song.pages.length} ページ`, done++ / total); let pg;
      if (whole) pg = out.getPage(i); else if (pages[i]) pg = out.addPage(pages[i]); else { // 画像の楽譜と、写せない PDF は、絵にして置く
        const c = await src.get(p.f).draw(p.n, Math.min(2480, Math.round(p.w * 300 / 72))), b = await new Promise(r => c.toBlob(r, "image/jpeg", .93)), im = await out.embedJpg(new Uint8Array(await b.arrayBuffer())); c.width = 0; pg = out.addPage([p.w, p.h]); pg.drawImage(im, { x: 0, y: 0, width: p.w, height: p.h }); }
      await drawInk(out, pg, pick(ink.get(i) || [], song)); if (i % 4 === 3) await new Promise(r => setTimeout(r));
    }
    for (const s of src.values()) s.close();
  }
  prog?.step("まとめています", 1); return new Blob([await out.save({ updateFieldAppearances: false })], { type: "application/pdf" });
}
