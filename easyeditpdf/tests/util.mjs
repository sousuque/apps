// テストの土台：見本の PDF を作る、端末の Chrome で開く、書き出した PDF を調べる
import { chromium } from "playwright-core"; import { readFile, mkdir } from "node:fs/promises"; import path from "node:path"; import { fileURLToPath } from "node:url";
import * as L from "../vendor/pdf-lib/pdf-lib.esm.min.js";
export const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "out"); await mkdir(OUT, { recursive: true });
export { L };
export const file = (name, buffer, mimeType = "application/pdf") => ({ name, mimeType, buffer: Buffer.from(buffer) });

/** 5 ページ。3 ページ目は /Rotate 90。しおり・フォーム・元のコメント付き */
export async function sample(tag = "ALPHA", n = 5) {
  const d = await L.PDFDocument.create(), f = await d.embedFont(L.StandardFonts.Helvetica); d.setTitle("Sample " + tag); d.setAuthor("Secret Author");
  for (let i = 1; i <= n; i++) { const p = d.addPage([595, 842]); p.drawText(`${tag} page ${i} UNIQUE${tag}${i}`, { x: 60, y: 760, size: 20, font: f }); for (let k = 0; k < 14; k++) p.drawText(`Line ${k + 1}: The quick brown fox jumps over the lazy dog, page ${i}.`, { x: 60, y: 700 - k * 24, size: 13, font: f }); if (i === 3) p.setRotation(L.degrees(90)); }
  const form = d.getForm(); for (const [i, nm] of [[0, "first"], [1, "second"]]) if (n > i) { const t = form.createTextField(nm); t.setText("FIELD" + nm.toUpperCase()); t.addToPage(d.getPage(i), { x: 60, y: 200, width: 200, height: 24 }); }
  const c = d.context, N = L.PDFName.of, P = d.getPages(), root = c.nextRef(), rs = [0, 1].map(() => c.nextRef());
  [[0, "第1章"], [Math.min(3, n - 1), "第2章"]].forEach(([p, t], i) => c.assign(rs[i], c.obj({ Title: L.PDFHexString.fromText(t), Parent: root, Dest: [P[p].ref, "Fit"], ...(i ? { Prev: rs[0] } : { Next: rs[1] }) }))); c.assign(root, c.obj({ Type: "Outlines", First: rs[0], Last: rs[1], Count: 2 })); d.catalog.set(N("Outlines"), root);
  P[0].node.addAnnot(c.register(c.obj({ Type: "Annot", Subtype: "Text", Rect: [400, 700, 420, 720], Contents: L.PDFHexString.fromText("元からあるコメント"), T: L.PDFHexString.fromText("校正者") })));
  return d.save();
}
export async function launch(port) {
  const b = await chromium.launch({ channel: "chrome", headless: true }), url = `http://localhost:${port}/easyeditpdf/`;
  const open = async (opt = {}) => {
    const c = await b.newContext({ viewport: { width: 1440, height: 1300 }, acceptDownloads: true, locale: "ja-JP", ...opt }), p = await c.newPage(); p.errs = []; p.reqs = []; p.on("filechooser", () => {});
    p.on("pageerror", e => p.errs.push(String(e.stack || e))); p.on("console", m => { if (m.type() === "error" || m.type() === "warning") p.errs.push(m.text()); }); p.on("request", r => p.reqs.push(r.url()));
    await p.addInitScript(() => { try { localStorage.setItem("easyeditpdf.tour", "true"); } catch { } }); p.setDefaultTimeout(15000); if (!opt.fonts) await c.route(/fonts\.googleapis/, r => r.fulfill({ status: 200, contentType: "text/css", body: "" })); await p.goto(url, { waitUntil: "domcontentloaded" }); try { await p.waitForSelector("body.ready"); } catch (e) { console.log("起動できません:", p.errs.slice(0, 8)); await b.close(); process.exit(1); } return p;
  };
  return { b, open };
}
export async function load(p, files, btn = "#openBtn") { const [ch] = await Promise.all([p.waitForEvent("filechooser"), p.click(btn)]); await ch.setFiles(files); }
export async function start(p, files) { await load(p, files); await p.waitForSelector("body.editing", { state: "attached" }); await ready(p); }
export const ready = p => p.waitForFunction(() => document.querySelector("#busy").hidden && document.querySelector(".page canvas") && document.querySelector(".page .textLayer span"));
export const D = (p, f, a) => p.evaluate(`import("/easyeditpdf/js/doc.js").then(({ D }) => { const a = ${JSON.stringify(a ?? null)}; return (${f}); })`);
/** 書き出して、中身を { bytes, name } で返す */
export async function exportAs(p, set) {
  await p.keyboard.press("Control+e"); await p.waitForSelector("dialog[open]"); const dlg = p.locator("dialog[open]"); if (set) await set(dlg); const [dl] = await Promise.all([p.waitForEvent("download", { timeout: 45000 }), dlg.getByRole("button", { name: "書き出す", exact: true }).click()]); const bytes = await readFile(await dl.path()); await dlg.getByRole("button", { name: "閉じる" }).click(); return { bytes, name: dl.suggestedFilename() };
}
/** 書き出した PDF を、アプリと同じ pdf.js で読む */
export const inspect = (p, bytes, pw) => p.evaluate(async ([b64, pw]) => {
  const { openPdf, pageText, readOutline } = await import("/easyeditpdf/js/pdf.js"), bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0)); let d; try { d = await openPdf(bytes, pw); } catch (e) { return { err: e.message, wrong: e.wrong }; } const pages = [];
  for (let i = 1; i <= d.numPages; i++) { const g = await d.getPage(i), v = g.getViewport({ scale: 1 }); pages.push({ w: Math.round(v.width), h: Math.round(v.height), rot: g.rotate, text: await pageText(g), annots: (await g.getAnnotations()).map(a => ({ t: a.subtype, c: a.contentsObj?.str || "", r: a.rect })) }); }
  return { n: d.numPages, pages, outline: await readOutline(d), info: (await d.getMetadata()).info, perm: await d.getPermissions() };
}, [Buffer.from(bytes).toString("base64"), pw]);
/** ページを描いて、見た目の座標（0〜1）の点の色を返す */
export const pixels = (p, bytes, page, pts) => p.evaluate(async ([b64, page, pts]) => { const { openPdf, drawPage } = await import("/easyeditpdf/js/pdf.js"), d = await openPdf(Uint8Array.from(atob(b64), c => c.charCodeAt(0))), g = await d.getPage(page), c = await drawPage(g, g.rotate, 2).promise, x = c.getContext("2d"); return pts.map(([a, b]) => [...x.getImageData(Math.round(a * c.width), Math.round(b * c.height), 1, 1).data].slice(0, 3)); }, [Buffer.from(bytes).toString("base64"), page, pts]);
/** 圧縮をほどいて、ファイル全体から文字列を探す */
export async function rawHas(bytes, needle) { const d = await L.PDFDocument.load(bytes, { updateMetadata: false }); for (const [, o] of d.context.enumerateIndirectObjects()) { let t = ""; try { t = o instanceof L.PDFRawStream ? Buffer.from(o.dict.has(L.PDFName.of("Filter")) ? L.decodePDFRawStream(o).decode() : o.getContents()).toString("latin1") : o.toString(); } catch { continue; } if (t.includes(needle) || t.includes(Buffer.from(needle).toString("hex").toUpperCase())) return true; const h = [...t.matchAll(/<([0-9A-Fa-f\s]+)>/g)].map(m => Buffer.from(m[1].replace(/\s/g, ""), "hex").toString("latin1")).join(""); if (h.includes(needle)) return true; } return false; }
