// Scandia の裏方。写真の読み取り・四隅の検出・補正を、画面とは別の流れで行う
import { cleanJpeg } from "../util.js";
import { detect, enhance, outSize, pack, pageRatio, warp } from "./core.js";

const PHOTO = 3600, PHOTOPX = 12e6; // 残す写真の大きさ。A4 が 300dpi ほどになる
const SMALL = 1600;                 // 画面で使う大きさ
const ctxOf = c => c.getContext("2d", { willReadFrequently: true });

/** 長い辺が max に収まるように描く。透けた所は白にする */
function draw(bm, max, px = Infinity) {
  const k = Math.min(1, max / Math.max(bm.width, bm.height), Math.sqrt(px / (bm.width * bm.height))), c = new OffscreenCanvas(Math.max(1, Math.round(bm.width * k)), Math.max(1, Math.round(bm.height * k))), x = ctxOf(c);
  x.imageSmoothingQuality = "high"; x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(bm, 0, 0, c.width, c.height); return c;
}
const pixels = c => ctxOf(c).getImageData(0, 0, c.width, c.height);
const free = c => { c.width = c.height = 0; };
const jpeg = async (c, quality) => new Uint8Array(await (await c.convertToBlob({ type: "image/jpeg", quality })).arrayBuffer());
function canvasOf(img) { const c = new OffscreenCanvas(img.width, img.height); ctxOf(c).putImageData(new ImageData(img.data, img.width, img.height), 0, 0); return c; }

/** 今見ている写真の、画面用の大きさ。四隅を動かすたびに読み直さないように覚えておく */
const small = new Map();
async function smallOf(id, blob) {
  let s = small.get(id); if (s) { small.delete(id); small.set(id, s); return s; }
  const bm = await createImageBitmap(blob), c = draw(bm, SMALL); s = pixels(c); bm.close(); free(c); small.set(id, s); if (small.size > 3) small.delete(small.keys().next().value); return s;
}
const find = bm => { const a = draw(bm, 480), b = draw(bm, 1400), q = detect(pixels(a), pixels(b)); free(a); free(b); return q; };
/** 補正と見やすさをかける。max は長い辺の上限 */
function make(src, w, h, { quad, mode, rot, paper }, max, up) { const [W, H] = outSize(quad, w, h, pageRatio(quad, w, h, paper), max, up); return enhance(warp(src, quad, W, H, rot), mode); }

const OPS = {
  /** 写真を取り込む。向きを直し、撮影場所などの情報を外す */
  async add({ blob }) {
    const raw = new Uint8Array(await blob.arrayBuffer()), jpg = raw[0] === 0xff && raw[1] === 0xd8, bm = await createImageBitmap(jpg ? new Blob([raw], { type: "image/jpeg" }) : blob, { imageOrientation: "from-image" });
    let bytes = null, w = bm.width, h = bm.height; const keep = w * h <= PHOTOPX && Math.max(w, h) <= PHOTO;
    if (jpg && keep) try { const c = cleanJpeg(raw); if (c.ori === 1) bytes = c.bytes; } catch { /* 読めない並びの JPEG は描き直す */ }
    if (!bytes) { const c = draw(bm, PHOTO, PHOTOPX); w = c.width; h = c.height; bytes = await jpeg(c, .92); free(c); }
    const quad = find(bm); bm.close(); return [{ blob: new Blob([bytes], { type: "image/jpeg" }), w, h, quad }];
  },
  async detect({ blob }) { const bm = await createImageBitmap(blob), quad = find(bm); bm.close(); return [quad]; },
  async view({ id, blob }) { const c = canvasOf(await smallOf(id, blob)), bm = c.transferToImageBitmap(); return [bm, [bm]]; },
  async preview({ id, blob, w, h, page, max }) { const c = canvasOf(make(await smallOf(id, blob), w, h, page, max)), bm = c.transferToImageBitmap(); return [bm, [bm]]; },
  /** 書き込む大きさで作る。白黒は 1 画素 1 ビット、ほかは JPEG */
  async render({ blob, page }) {
    const bm = await createImageBitmap(blob), c = draw(bm, PHOTO, PHOTOPX); bm.close(); const src = pixels(c); free(c); const bw = page.mode === "bw", out = make(src, src.width, src.height, page, bw ? 3508 : 2800, bw ? 1.5 : 1), { width: w, height: h } = out;
    if (bw) { const bytes = new Uint8Array(await new Response(new Blob([pack(out.bits, w, h)]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer()); return [{ bits: true, bytes, w, h }, [bytes.buffer]]; }
    const o = canvasOf(out), bytes = await jpeg(o, .84); free(o); return [{ bytes, w, h }, [bytes.buffer]];
  },
};
addEventListener("message", async e => {
  const { n, op, arg } = e.data; try { const [res, move = []] = await OPS[op](arg); postMessage({ n, res }, move); } catch (err) { postMessage({ n, err: String(err?.message || err) }); }
});
