"use strict";
/* 書き出し：PNG・SVG・PDF・作品ファイル */
const exporter = (() => {
  const MAX_SIDE = 16384, MAX_AREA = 1.2e8;
  const visible = L => L.filter(e => !e.hide);

  /* 範囲ごとに { name, rect, list, bg } を作る */
  function targets(range, frameIds) {
    if (range === "frame") return frames().filter(f => frameIds.includes(f.id)).map(f => ({ name: f.name || "フレーム", rect: { x: f.x, y: f.y, w: f.w, h: f.h }, list: visible(els()).filter(e => overlap(drawBounds(e), f)), frame: f }));
    const list = visible(range === "sel" ? withChildren(selected()) : els()); if (!list.length) return [];
    const b = drawBoundsOf(list); return [{ name: doc.name, rect: range === "sel" ? b : grow(b, 32), list }];
  }
  function sizeOf(t, scale) {
    const k = Math.min(scale, MAX_SIDE / t.rect.w, MAX_SIDE / t.rect.h, Math.sqrt(MAX_AREA / (t.rect.w * t.rect.h))); return { k, w: Math.max(1, Math.round(t.rect.w * k)), h: Math.max(1, Math.round(t.rect.h * k)) };
  }
  const missing = t => t.list.filter(e => e.type === "image" && assets.bad(e.asset)).length;

  async function raster(t, scale, bg, step) {
    const { k, w, h } = sizeOf(t, scale), c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d"); if (!x) throw new Error("canvas");
    if (bg) { x.fillStyle = doc.bg; x.fillRect(0, 0, w, h); } x.setTransform(k, 0, 0, k, -t.rect.x * k, -t.rect.y * k);
    let n = 0;
    for (const e of t.list) {
      const im = e.type === "image" ? await assets.exact(e, Math.max(e.w, e.h) * k) : null;
      if (e.type === "image" && !im) continue;
      render.drawEl(x, e, { k, img: () => im, edge: false, bg: doc.bg }); if (step && !(++n % 8)) { step(n / t.list.length); await nextFrame(); }
    }
    return c;
  }

  /* ---------- SVG ---------- */
  const N = v => +v.toFixed(2);
  const paint = (k, c) => { if (c === "none") return `${k}="none"`; const a = hexRgb(c).a; return `${k}="${c.slice(0, 7)}"` + (a < 1 ? ` ${k}-opacity="${N(a)}"` : ""); };
  const ptsStr = p => p.map(q => N(q.x) + "," + N(q.y)).join(" ");
  function svgText(e, x, y, w) {
    const l = layout(e), an = e.align === "center" ? "middle" : e.align === "right" ? "end" : "start", tx = x + (e.align === "center" ? w / 2 : e.align === "right" ? w : 0);
    return `<text font-family="${esc(FONTS[e.font])}" font-size="${N(e.fs)}" font-weight="${e.bold ? 700 : 400}" text-anchor="${an}" ${paint("fill", e.color)} xml:space="preserve">` + l.lines.map((s, i) => `<tspan x="${N(tx)}" y="${N(y + l.lh * i + l.base)}">${esc(s)}</tspan>`).join("") + "</text>";
  }
  /* 撮影情報を残さないよう、画像は必ず作り直してから埋め込む */
  async function imageData(e) {
    const rec = assets.rec(e.asset); if (!rec) return null; if (assets.isSvg(rec) && !e.gray && !e.bri && !e.con) return blobDataURL(rec.blob);
    const b = await assets.exact(e, 1e9); if (!b) return null; const c = document.createElement("canvas"); c.width = b.width; c.height = b.height; c.getContext("2d").drawImage(b, 0, 0);
    return blobDataURL(await canvasBlob(c, rec.type === "image/jpeg" ? "image/jpeg" : "image/png", .95));
  }
  async function svg(t, bg, step) {
    const r = t.rect, defs = [], made = new Map(), out = []; let n = 0;
    for (const e of t.list) {
      const at = `translate(${N(e.x)} ${N(e.y)})` + (e.rot ? ` rotate(${N(e.rot)} ${N(e.w / 2)} ${N(e.h / 2)})` : ""), op = e.op < 1 ? ` opacity="${N(e.op)}"` : ""; let s = "";
      if (e.type === "arrow") {
        const { pts, heads } = arrowDraw(e), g = arrowGeo(e), d = dashOf(e);
        s = `<polyline points="${ptsStr(pts)}" fill="none" ${paint("stroke", e.stroke)} stroke-width="${N(e.sw)}" stroke-linejoin="round" stroke-linecap="${e.dash ? "butt" : "round"}"${d.length ? ` stroke-dasharray="${d.map(N).join(" ")}"` : ""}/>` + heads.map(h => `<polygon points="${ptsStr(h)}" ${paint("fill", e.stroke)}/>`).join("");
        if (e.text) { const l = layout(e), x = g.mid.x - l.w / 2, y = g.mid.y - l.h / 2; s += `<rect x="${N(x - 6)}" y="${N(y)}" width="${N(l.w + 12)}" height="${N(l.h)}" ${paint("fill", doc.bg)}/>` + svgText({ ...e, align: "center" }, x, y, l.w); }
        out.push(`<g${op}>${s}</g>`);
      } else {
        const box = `width="${N(e.w)}" height="${N(e.h)}"`;
        if (e.type === "image") {
          const key = [e.asset, e.gray, e.bri, e.con].join(); let m = made.get(key);
          if (!m) { const u = await imageData(e); if (!u) continue; m = "i" + made.size; made.set(key, m); defs.push(`<image id="${m}" width="1" height="1" preserveAspectRatio="none" href="${u}"/>`); }
          s = `<use href="#${m}" transform="translate(${e.fx ? N(e.w) : 0} ${e.fy ? N(e.h) : 0}) scale(${N(e.w) * (e.fx ? -1 : 1)} ${N(e.h) * (e.fy ? -1 : 1)})"/>`;
        } else if (e.type === "frame") { if (e.fill !== "none") s = `<rect ${box} ${paint("fill", e.fill)}/>`; }
        else if (e.type === "note") s = (e.fill !== "none" ? `<rect ${box} ${paint("fill", e.fill)}/>` : "") + (e.text ? svgText(e, NOTE_PAD, NOTE_PAD, e.w - NOTE_PAD * 2) : "");
        else if (e.type === "text") s = e.text ? svgText(e, 0, 0, e.w) : "";
        else if (e.type === "pen") {
          const p = penPts(e); let d = `M${N(p[0].x)} ${N(p[0].y)}`; if (p.length < 3) { const q = p[1] || p[0]; d += `L${N(q.x + .01)} ${N(q.y)}`; }
          for (let i = 1; i < p.length - 1; i++) { const z = i === p.length - 2, a = z ? p[i + 1] : { x: (p[i].x + p[i + 1].x) / 2, y: (p[i].y + p[i + 1].y) / 2 }; d += `Q${N(p[i].x)} ${N(p[i].y)} ${N(a.x)} ${N(a.y)}`; }
          s = `<path d="${d}" fill="none" ${paint("stroke", e.stroke)} stroke-width="${N(e.sw)}" stroke-linecap="round" stroke-linejoin="round"/>`;
        } else if (e.type === "shape") {
          const d = dashOf(e), st = `${paint("fill", e.fill)} ${e.sw ? paint("stroke", e.stroke) : 'stroke="none"'} stroke-width="${N(e.sw)}"${d.length ? ` stroke-dasharray="${d.map(N).join(" ")}"` : ""}`;
          s = e.kind === "ellipse" ? `<ellipse cx="${N(e.w / 2)}" cy="${N(e.h / 2)}" rx="${N(e.w / 2)}" ry="${N(e.h / 2)}" ${st}/>` : `<polygon points="${ptsStr(outline(e).map(([x, y]) => ({ x, y })))}" ${st}/>`;
          if (e.text) { const w = textWidth(e); s += svgText(e, (e.w - w) / 2, shapeTextY(e, layout(e).h), w); }
        }
        if (s) out.push(`<g transform="${at}"${op}>${s}</g>`);
      }
      if (step && !(++n % 8)) { step(n / t.list.length); await nextFrame(); }
    }
    const vb = `${N(r.x)} ${N(r.y)} ${N(r.w)} ${N(r.h)}`;
    return new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${N(r.w)}" height="${N(r.h)}" viewBox="${vb}">\n<title>${esc(t.name)}</title>\n`, defs.length ? `<defs>${defs.join("\n")}</defs>\n` : "", bg ? `<rect x="${N(r.x)}" y="${N(r.y)}" width="${N(r.w)}" height="${N(r.h)}" ${paint("fill", doc.bg)}/>\n` : "", out.join("\n"), "\n</svg>\n"], { type: "image/svg+xml" });
  }

  /* o: { fmt, scale, bg, name, targets }。step(0〜1) で進み具合、stopped() で中止 */
  async function run(o, step, stopped) {
    const T = o.targets, n = T.length, files = [], pages = [], used = new Set();
    const uniq = s => { s = safeName(s); let r = s, i = 2; while (used.has(r)) r = `${s} (${i++})`; used.add(r); return r; };
    for (let i = 0; i < n; i++) {
      const s = f => { step((i + f) / n); if (stopped()) throw new Error("stop"); }; s(0); await nextFrame();
      if (o.fmt === "svg") files.push({ name: uniq(T[i].name) + ".svg", blob: await svg(T[i], o.bg, s) });
      else {
        const c = await raster(T[i], o.scale, o.bg || o.fmt === "pdf", s);
        if (o.fmt === "png") files.push({ name: uniq(T[i].name) + ".png", blob: await canvasBlob(c) });
        else { const r = T[i].rect, q = Math.min(.75, 14400 / Math.max(r.w, r.h)); pages.push({ jpeg: await canvasBlob(c, "image/jpeg", .93), pw: c.width, ph: c.height, w: r.w * q, h: r.h * q }); }
        c.width = c.height = 0;
      }
      s(1);
    }
    const name = safeName(o.name);
    if (o.fmt === "pdf") return { blob: await pack.pdf(pages, o.name), name: name + ".pdf" };
    return n === 1 ? { blob: files[0].blob, name: name + "." + o.fmt } : { blob: await pack.zip(files), name: name + ".zip" };
  }
  async function copyPng() {
    const t = targets("sel")[0]; if (!t) return toast("画像にする要素を選んでください");
    try { await navigator.clipboard.write([new ClipboardItem({ "image/png": raster(t, 2, false).then(c => canvasBlob(c)) })]); toast("画像としてコピーしました"); } catch (e) { toast("コピーできませんでした（ブラウザの許可を確認してください）", true); }
  }

  /* ---------- 作品ファイル ---------- */
  const EXT = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif", "image/svg+xml": "svg", "image/avif": "avif", "image/bmp": "bmp" };
  async function boardFile() {
    const ids = [...new Set(els().filter(e => e.asset).map(e => e.asset))].filter(id => assets.rec(id)), meta = {}, files = [];
    for (const id of ids) { const r = assets.rec(id), f = `assets/${id}.${EXT[r.type] || "bin"}`; meta[id] = { file: f, type: r.type, name: r.name }; files.push({ name: f, blob: r.blob }); }
    const j = { app: "ideacanvas", version: 1, name: doc.name, bg: doc.bg, view: { ...view }, colors: doc.colors, assets: meta, els: els() };
    const z = await pack.zip([{ name: "board.json", blob: new Blob([JSON.stringify(j)]) }, ...files]); return new Blob([z], { type: "application/octet-stream" });
  }
  /* 読み込んで、端末に保存する前の作品を返す。画像は assets に入る */
  async function readBoard(file) {
    const z = await pack.unzip(file), raw = z.get("board.json"); if (!raw) throw new Error("no-board"); const j = JSON.parse(new TextDecoder().decode(raw)); if (j.app !== "ideacanvas") throw new Error("not-board");
    const map = new Map(), recs = []; let lost = 0;
    for (const [id, m] of Object.entries(j.assets && typeof j.assets === "object" ? j.assets : {})) {
      const u = m && z.get(m.file); if (!u) { lost++; continue; }
      try { const r = await assets.add(new Blob([u], { type: EXT[m.type] ? m.type : "" }), typeof m.name === "string" ? m.name : ""); map.set(id, r.id); recs.push(r); } catch (e) { lost++; }
    }
    const list = cleanEls(j.els).filter(e => !e.asset || map.has(e.asset)).map(e => e.asset ? { ...e, asset: map.get(e.asset) } : e), v = j.view || {}, num = (x, d) => typeof x === "number" && isFinite(x) ? x : d;
    return { lost, recs, board: { name: typeof j.name === "string" && j.name.trim() ? j.name.slice(0, 200) : file.name.replace(/\.[^.]+$/, ""), bg: typeof j.bg === "string" && j.bg !== "none" && isColor(j.bg) ? j.bg : "#d8dbe0", colors: (Array.isArray(j.colors) ? j.colors : []).filter(c => typeof c === "string" && isColor(c) && c !== "none").slice(0, 40), view: { x: num(v.x, 0), y: num(v.y, 0), z: clamp(num(v.z, 1), .02, 64) }, els: list } };
  }
  return { targets, sizeOf, missing, run, copyPng, boardFile, readBoard, raster };
})();
