// 高品質の描画を、画面とは別の所で動かす。送る：start・stop・save・free。届く：state・view（途中の絵）・end・saved・error
import { Tracer } from './trace.js';
let T = null, stop = false;
const post = (m, move = []) => postMessage(m, move), view = async (w, h, k) => { const s = Math.min(1, k / Math.max(w, h)), a = Math.max(1, Math.round(w * s)), b = Math.max(1, Math.round(h * s)); const p = await createImageBitmap(T.read(a, b)); post({ view: p }, [p]); };
const JOB = {
  async start({ S, images, w, h, samples, look = 1280 }) {
    stop = false; T?.free(); T = new Tracer(); const t0 = performance.now(); await T.load(S, images); T.size(w, h); post({ state: 'run', ready: Math.round(performance.now() - t0) }); let shown = -1e9, told = 0; const begin = performance.now();
    await T.run(samples, async (f, r) => { const now = performance.now(), done = (f + r) / samples; if (stop) return false; if (now - told > 100) { told = now; post({ done, samples: f, left: done > 0 ? (now - begin) * (1 - done) / done : null }); } if (now - shown > Math.max(400, (T.drew ?? 0) * 12)) { shown = now; await view(w, h, look); T.drew = performance.now() - now; shown = performance.now(); } });
    await view(w, h, look); post({ end: true, stopped: stop, samples: T.samples, ms: Math.round(performance.now() - begin) });
  },
  /* 動画の 1 こま。はじめの 1 回だけ、画像と背景を渡す */
  async frame({ S, images, w, h, samples, i }) { if (images) { stop = false; if (!T || T.lost) T = new Tracer(); } await T.load(S, images); T.size(w, h); const t0 = performance.now(); let told = 0; await T.run(samples, (f, r) => { if (stop) return false; const now = performance.now(); if (now - told > 200) { told = now; post({ part: (f + r) / samples, i }); } }); if (stop) { post({ frame: null, i }); return; } const p = T.read(); post({ frame: p, i, ms: performance.now() - t0 }, [p.data.buffer]); },
  async save({ type, quality, flat }) { const p = T.read(); let c = new OffscreenCanvas(p.width, p.height); c.getContext('2d').putImageData(p, 0, 0); if (flat) { const q = new OffscreenCanvas(p.width, p.height), x = q.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, p.width, p.height); x.drawImage(c, 0, 0); c = q; } post({ saved: await c.convertToBlob({ type, quality }) }); },
  async free() { T?.free(); T = null; },
};
let line = Promise.resolve(); onmessage = ({ data: m }) => { if (m.job === 'stop') { stop = true; return; } line = line.then(() => JOB[m.job](m)).catch(e => { console.warn(e); T?.free(); T = null; post({ error: e.message }); }); };
