// 楽譜のファイルを開き、ページの絵を先に用意しておく
import * as P from "../vendor/pdfjs/pdf.min.mjs";
import { getFile, idb } from "./store.js";
P.GlobalWorkerOptions.workerSrc = new URL("../vendor/pdfjs/pdf.worker.min.mjs", import.meta.url).href;
const V = p => new URL("../vendor/pdfjs/" + p, import.meta.url).href, MAXPX = 16e6;

export class NeedPassword extends Error { constructor(wrong) { super("password"); this.wrong = wrong; } }
export async function openPdf(blob, password) {
  const t = P.getDocument({ data: new Uint8Array(await blob.arrayBuffer()), password, cMapUrl: V("cmaps/"), cMapPacked: true, standardFontDataUrl: V("standard_fonts/"), wasmUrl: V("wasm/"), iccUrl: V("iccs/"), verbosity: 0, enableXfa: false });
  try { return await t.promise; } catch (e) { t.destroy().catch(() => { }); if (e?.name === "PasswordException") throw new NeedPassword(e.code === P.PasswordResponses.INCORRECT_PASSWORD); throw e; }
}
/** 開いたファイル。draw(ページ番号, 幅) で canvas に描く */
export async function openSource(blob, type, pw) {
  if (type === "application/pdf") {
    const doc = await openPdf(blob, pw);
    return {
      count: doc.numPages, meta: () => doc.getMetadata().then(m => m.info || {}, () => ({})), close: () => doc.loadingTask.destroy().catch(() => { }),
      async size(n) { const v = (await doc.getPage(n)).getViewport({ scale: 1 }); return { w: v.width, h: v.height }; },
      async draw(n, w) {
        const pg = await doc.getPage(n), v0 = pg.getViewport({ scale: 1 }); let k = w / v0.width; if (v0.width * v0.height * k * k > MAXPX) k = Math.sqrt(MAXPX / v0.width / v0.height);
        const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(v0.width * k)); c.height = Math.max(1, Math.round(v0.height * k)); await pg.render({ canvas: c, viewport: pg.getViewport({ scale: c.width / v0.width }), background: "#fff" }).promise; pg.cleanup(); return c;
      },
    };
  }
  const bm = await createImageBitmap(blob), W = bm.width, H = bm.height, pt = 595 / Math.min(W, H); // 大きさは A4 の短い辺にそろえる
  return { count: 1, meta: async () => ({}), close: () => bm.close(), size: async () => ({ w: W * pt, h: H * pt }), async draw(n, w) { let k = w / W; if (W * H * k * k > MAXPX) k = Math.sqrt(MAXPX / W / H); const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(W * k)); c.height = Math.max(1, Math.round(H * k)); const x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(bm, 0, 0, c.width, c.height); return c; } };
}
export const THUMB_W = 720;
export const toThumb = c => new Promise(r => c.toBlob(r, "image/webp", .55));

/** ページの絵の置き場。want() で、要る順に渡すと、前から順に描いておく。ref は { hash, type, pw, n } */
export class PageCache {
  constructor({ onReady, onError, keep = 4 }) { Object.assign(this, { onReady, onError, keep }); this.done = new Map(); this.list = []; this.docs = new Map(); this.busy = false; this.small = new Map(); this.bad = new Set(); this.idle = []; }
  static key = r => r.hash + ":" + r.n;
  get(ref) { return this.done.get(PageCache.key(ref)) || null; }
  /** 要る大きさで描けているか */
  ready(ref, w) { const e = this.get(ref); return !!e && Math.abs(Math.min(w, e.max) - e.w) <= Math.max(2, w * .02); }
  want(list) {
    this.list = list; const keep = new Set(list.map(l => PageCache.key(l.ref)));
    for (const [k, e] of this.done) if (!keep.has(k)) { e.canvas.width = e.canvas.height = 0; this.done.delete(k); }
    this.pump();
  }
  doc(ref) {
    let d = this.docs.get(ref.hash); if (d) { this.docs.delete(ref.hash); this.docs.set(ref.hash, d); return d; }
    d = (async () => { const b = await getFile(ref.hash); if (!b) throw new Error("楽譜のファイルがありません"); return openSource(b, ref.type, ref.pw); })(); this.docs.set(ref.hash, d); d.catch(() => this.docs.delete(ref.hash));
    for (const [h, old] of this.docs) { if (this.docs.size <= this.keep) break; if (h !== ref.hash) { this.docs.delete(h); old.then(s => s.close(), () => { }); } }
    return d;
  }
  async pump() {
    if (this.busy) return; this.busy = true;
    try {
      for (; ;) {
        if (this.closed) return; const job = this.list.find(l => !this.ready(l.ref, l.w) && !this.bad.has(PageCache.key(l.ref))), key = job && PageCache.key(job.ref);
        if (!job) { const ref = this.idle.shift(); if (!ref) break; await this.makeSmall(ref).catch(() => { }); continue; }
        try {
          const c = await (await this.doc(job.ref)).draw(job.ref.n, job.w); if (this.closed) return; if (!this.list.some(l => PageCache.key(l.ref) === key)) { c.width = c.height = 0; continue; }
          const old = this.done.get(key); this.done.set(key, { canvas: c, w: c.width, max: c.width < Math.round(job.w) - 1 ? c.width : Infinity }); this.onReady(job.ref); if (old) old.canvas.width = old.canvas.height = 0;
        } catch (e) { if (this.closed) return; this.bad.add(key); this.onError?.(e, job.ref); }
      }
    } finally { this.busy = false; }
  }
  /** 小さな絵。描くのが間に合わないときに、すぐ見せる */
  async preview(ref) {
    const k = PageCache.key(ref); let v = this.small.get(k); if (v !== undefined) return v; this.small.set(k, null); const b = await idb.get("thumbs", k).catch(() => null);
    if (!b) { this.small.delete(k); return null; } v = new Image(); v.src = URL.createObjectURL(b); this.small.set(k, v); await v.decode().catch(() => { });
    for (const [q, i] of this.small) { if (this.small.size <= 24) break; if (i && q !== k) { URL.revokeObjectURL(i.src); this.small.delete(q); } } return v;
  }
  async makeSmall(ref) { const k = PageCache.key(ref); if (await idb.get("thumbs", k)) return; const c = await (await this.doc(ref)).draw(ref.n, THUMB_W); const b = await toThumb(c); c.width = 0; if (b) await idb.put("thumbs", b, k); }
  /** 小さな絵のないページを、手の空いたときに作る */
  fill(refs) { this.idle = refs.slice(); this.pump(); }
  close() { this.closed = true; this.list = []; this.idle = []; for (const e of this.done.values()) e.canvas.width = 0; this.done.clear(); for (const d of this.docs.values()) d.then(s => s.close(), () => { }); this.docs.clear(); for (const i of this.small.values()) if (i) URL.revokeObjectURL(i.src); this.small.clear(); }
}
