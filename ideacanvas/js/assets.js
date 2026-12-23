"use strict";
/* 画像。元のファイルと、長辺 256・1024・原寸の 3 段を扱う */
const assets = (() => {
  const SIZES = [256, 1024, Infinity], SVG_MAX = 4096, BUDGET = 768 * 1048576;
  const live = new Map();      // id → { rec, lv: [], wait: [], adj: Map, used }
  let tick = 0, bytes = 0, running = 0; const queue = [];
  const px = b => b.width * b.height * 4;
  const canFilter = "filter" in mctx;

  const mkCanvas = (w, h) => { const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  const loadImg = blob => new Promise((res, rej) => { const u = URL.createObjectURL(blob), i = new Image(); i.onload = () => { res(i); setTimeout(() => URL.revokeObjectURL(u), 1000); }; i.onerror = () => { URL.revokeObjectURL(u); rej(new Error("decode")); }; i.src = u; });
  const isSvg = r => r.type === "image/svg+xml";
  function scaled(src, w, h, max) {
    const k = max / Math.max(w, h), c = mkCanvas(w * k, h * k), x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(src, 0, 0, c.width, c.height); return c;
  }
  async function decode(rec, i) {
    const long = Math.max(rec.w, rec.h);
    if (isSvg(rec)) return scaled(await loadImg(rec.blob), rec.w, rec.h, Math.min(SIZES[i], SVG_MAX));
    const small = i === 0 ? rec.t256 : i === 1 ? rec.t1024 : null;
    if (small) return createImageBitmap(small);
    const full = await createImageBitmap(rec.blob); if (long <= SIZES[i]) return full;
    const c = scaled(full, rec.w, rec.h, SIZES[i]); full.close(); return c;
  }
  /* 原寸より大きい段は要らない */
  const top = rec => { if (isSvg(rec)) return 2; const l = Math.max(rec.w, rec.h); return l <= 256 ? 0 : l <= 1024 ? 1 : 2; };
  const levelFor = (rec, want) => { let i = SIZES.findIndex(s => want <= s * 1.1); return Math.min(i < 0 ? 2 : i, top(rec)); };

  function pump() {
    while (running < 4 && queue.length) {
      const job = queue.pop(); running++;
      decode(job.a.rec, job.i).then(b => {
        if (live.get(job.a.rec.id) !== job.a) { if (b.close) b.close(); job.res(null); return; }
        job.a.lv[job.i] = b; job.a.used = tick; bytes += px(b); trim(); job.res(b); render.scene();
      }, () => { job.a.bad = true; job.res(null); render.scene(); }).finally(() => { running--; pump(); });
    }
  }
  function load(a, i) {
    if (a.lv[i]) return Promise.resolve(a.lv[i]);
    return a.wait[i] || (a.wait[i] = new Promise(res => { queue.push({ a, i, res }); pump(); }).finally(() => { a.wait[i] = null; }));
  }
  /* 上限を超えたら、最近描いていないものから手放す。256 の段は残す */
  function trim() {
    if (bytes < BUDGET) return;
    for (const a of [...live.values()].sort((p, q) => p.used - q.used)) {
      if (bytes < BUDGET * .8 || a.used >= tick - 1) return;
      a.adj.forEach(c => bytes -= px(c)); a.adj.clear();
      for (const i of [1, 2]) if (a.lv[i] && a.lv[0]) { bytes -= px(a.lv[i]); if (a.lv[i].close) a.lv[i].close(); a.lv[i] = null; }
    }
  }

  function adjustPixels(c, e) {
    const x = c.getContext("2d"), d = x.getImageData(0, 0, c.width, c.height), p = d.data, b = 1 + e.bri / 100, k = 1 + e.con / 100, f = v => (v * b - 127.5) * k + 127.5;
    for (let i = 0; i < p.length; i += 4) { let r = p[i], g = p[i + 1], q = p[i + 2]; if (e.gray) r = g = q = .2126 * r + .7152 * g + .0722 * q; p[i] = f(r); p[i + 1] = f(g); p[i + 2] = f(q); }
    x.putImageData(d, 0, 0);
  }
  const adjusts = e => e.gray || e.bri || e.con;
  function adjusted(a, i, e) {
    const key = i + "|" + (e.gray ? 1 : 0) + "|" + e.bri + "|" + e.con; let c = a.adj.get(key);
    if (c) { a.adj.delete(key); a.adj.set(key, c); return c; }
    const src = a.lv[i]; c = mkCanvas(src.width, src.height); const x = c.getContext("2d");
    if (canFilter) { x.filter = `${e.gray ? "grayscale(1) " : ""}brightness(${1 + e.bri / 100}) contrast(${1 + e.con / 100})`; x.drawImage(src, 0, 0); } else { x.drawImage(src, 0, 0); adjustPixels(c, e); }
    a.adj.set(key, c); bytes += px(c);
    if (a.adj.size > 4) { const k = a.adj.keys().next().value; bytes -= px(a.adj.get(k)); a.adj.delete(k); }
    return c;
  }
  const finish = (a, i, e) => adjusts(e) ? adjusted(a, i, e) : a.lv[i];

  /* 読み込む前に、SVG に大きさを書き足しておく（ないとブラウザごとに大きさが変わる） */
  async function fixSvg(blob) {
    const d = new DOMParser().parseFromString(await blob.text(), "image/svg+xml"), s = d.documentElement; if (s.nodeName !== "svg") throw new Error("svg");
    const vb = (s.getAttribute("viewBox") || "").split(/[\s,]+/).map(Number), num = v => /^[\d.]+(px)?$/.test(v || "") ? parseFloat(v) : 0;
    let w = num(s.getAttribute("width")), h = num(s.getAttribute("height")); const r = vb.length === 4 && vb[2] > 0 && vb[3] > 0 ? vb[2] / vb[3] : 0;
    if (!w && !h) { w = r ? vb[2] : 300; h = r ? vb[3] : 150; } else if (!w) w = r ? h * r : h; else if (!h) h = r ? w / r : w;
    s.setAttribute("width", w); s.setAttribute("height", h); if (!s.getAttribute("xmlns")) s.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    return { blob: new Blob([new XMLSerializer().serializeToString(d)], { type: "image/svg+xml" }), w, h };
  }
  const EXT = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif", svg: "image/svg+xml", avif: "image/avif", bmp: "image/bmp" };
  const typeOf = f => f.type && f.type.startsWith("image/") ? f.type : EXT[(f.name || "").split(".").pop().toLowerCase()] || "";
  async function hash(blob) {
    try { return [...new Uint8Array(await crypto.subtle.digest("SHA-256", await blob.arrayBuffer()))].slice(0, 16).map(b => b.toString(16).padStart(2, "0")).join(""); } catch (e) { return uid(); }
  }

  /* ファイルを取り込み、記録を返す。同じ中身なら前のものを使う */
  async function add(file, name) {
    const type = typeOf(file); if (!type) throw new Error("type");
    let blob = file.type === type ? file : new Blob([file], { type }), w, h, full = null; blob = blob.slice(0, blob.size, type);
    if (type === "image/svg+xml") { const s = await fixSvg(blob); blob = s.blob; w = s.w; h = s.h; await loadImg(blob); }
    const id = await hash(blob); if (live.has(id)) return live.get(id).rec;
    if (type !== "image/svg+xml") { full = await createImageBitmap(blob); w = full.width; h = full.height; }
    const rec = { id, blob, type, w, h, name: (name || file.name || "").slice(0, 200), created: Date.now() }, a = { rec, lv: [], wait: [], adj: new Map(), used: tick };
    if (full) {
      const L = Math.max(w, h), small = scaled(full, w, h, Math.min(L, 64)), clear = type !== "image/jpeg" && small.getContext("2d").getImageData(0, 0, small.width, small.height).data.some((v, i) => i % 4 === 3 && v < 255);
      /* 透けていなければ JPEG にする。WebP は作るのに何十倍も時間がかかる */
      for (const [i, k, q] of [[0, "t256", .85], [1, "t1024", .95]]) if (L > SIZES[i]) { const c = scaled(full, w, h, SIZES[i]); a.lv[i] = c; bytes += px(c); rec[k] = await canvasBlob(c, clear ? "image/webp" : "image/jpeg", q); }
      a.lv[top(rec)] = full; bytes += px(full);
    }
    live.set(id, a); trim(); return rec;
  }
  /* 端末から、作品で使う画像の記録を読む。見つからない id を返す */
  async function need(ids) {
    const miss = [];
    for (const id of new Set(ids)) if (!live.has(id)) { const rec = await store.asset(id).catch(() => null); if (rec) live.set(id, { rec, lv: [], wait: [], adj: new Map(), used: 0 }); else miss.push(id); }
    return miss;
  }
  return {
    add, need, typeOf, isSvg, canFilter,
    rec: id => live.has(id) ? live.get(id).rec : null,
    bad: id => !live.has(id) || !!live.get(id).bad,
    frame() { tick++; },
    /* 長辺が want 画素で出るときに描くもの。まだなければ手元の段を返し、裏で用意する */
    pick(e, want, cap) {
      const a = live.get(e.asset); if (!a || a.bad) return null; a.used = tick;
      const i = levelFor(a.rec, cap ? Math.min(want, cap) : want); if (!a.lv[i]) load(a, i);
      if (!a.lv[0] && i !== 0) load(a, 0);
      const j = [i, i + 1, i + 2, i - 1, i - 2].find(k => a.lv[k]); return j === undefined ? null : finish(a, j, e);
    },
    /* 書き出し用。画質を落とさないよう、縮小版ではなく元の画像から描く。1 枚ごとに tick を進め、済んだものを手放せるようにする */
    async exact(e, want) { const a = live.get(e.asset); if (!a) return null; a.used = ++tick; const i = isSvg(a.rec) ? levelFor(a.rec, want) : top(a.rec); await load(a, i); return a.lv[i] ? finish(a, i, e) : null; },
    clear() { live.forEach(a => a.lv.forEach(b => b && b.close && b.close())); live.clear(); queue.length = 0; bytes = 0; },
    stats: () => ({ mb: Math.round(bytes / 1048576), n: live.size })
  };
})();
