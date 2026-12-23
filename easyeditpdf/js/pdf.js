// pdf.js の窓口：開く・描く・文字・しおり
import * as P from "../vendor/pdfjs/pdf.min.mjs";
P.GlobalWorkerOptions.workerSrc = new URL("../vendor/pdfjs/pdf.worker.min.mjs", import.meta.url).href;
const V = p => new URL("../vendor/pdfjs/" + p, import.meta.url).href;
export const TextLayer = P.TextLayer;
// 「sans-serif」のままだと、日本語の環境では canvas と画面で違う書体が選ばれ、文字を選ぶ範囲が紙とずれる。書体を名指しする
for (const [k, v] of [["sans-serif", "Arial, Helvetica, sans-serif"], ["serif", '"Times New Roman", Times, serif'], ["monospace", '"Courier New", Courier, monospace']]) TextLayer.fontFamilyMap.set(k, v);

export class NeedPassword extends Error { constructor(wrong) { super("password"); this.wrong = wrong; } }

/** PDF を開く。渡したバイト列は pdf.js が持っていくので、写しを渡す */
export async function openPdf(bytes, password) {
  const t = P.getDocument({ data: bytes.slice(), password, cMapUrl: V("cmaps/"), cMapPacked: true, standardFontDataUrl: V("standard_fonts/"), wasmUrl: V("wasm/"), iccUrl: V("iccs/"), verbosity: 0, enableXfa: false });
  try { return await t.promise; } catch (e) {
    t.destroy().catch(() => {});
    if (e?.name === "PasswordException") throw new NeedPassword(e.code === P.PasswordResponses.INCORRECT_PASSWORD);
    throw e;
  }
}
const MAXPX = 16e6;
/** ページを canvas に描く。返す task は cancel できる */
export function drawPage(page, rot, scale) {
  let vp = page.getViewport({ scale, rotation: rot });
  if (vp.width * vp.height > MAXPX) vp = page.getViewport({ scale: scale * Math.sqrt(MAXPX / (vp.width * vp.height)), rotation: rot });
  const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(vp.width)); c.height = Math.max(1, Math.round(vp.height));
  const task = page.render({ canvas: c, viewport: vp, background: "#fff" });
  return { canvas: c, promise: task.promise.then(() => c), cancel: () => task.cancel() };
}
export const isCancel = e => e?.name === "RenderingCancelledException";

/** 文字だけを取り出す */
export async function pageText(page) {
  const t = await page.getTextContent(); let out = "";
  for (const i of t.items) if (i.str != null) out += i.str + (i.hasEOL ? "\n" : "");
  return out.trim();
}
/** しおりを { title, page（番号）, children } の木にする */
export async function readOutline(pdf) {
  const walk = async (list, depth) => {
    const out = [];
    for (const n of list || []) {
      let page = null;
      try { const d = typeof n.dest === "string" ? await pdf.getDestination(n.dest) : n.dest; if (d?.[0] != null) page = typeof d[0] === "number" ? d[0] : await pdf.getPageIndex(d[0]); } catch { /* 行き先のないしおり */ }
      out.push({ title: n.title || "無題", page, children: depth < 12 ? await walk(n.items, depth + 1) : [] });
    }
    return out;
  };
  try { return await walk(await pdf.getOutline(), 0); } catch { return []; }
}
