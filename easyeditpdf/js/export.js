// 作品から PDF を組み立てる。画像・印刷・テキストは、できた PDF を pdf.js で読んで得る
import * as L from "../vendor/pdf-lib/pdf-lib.esm.min.js";
import { D } from "./doc.js";
import { objGroup, decoGroups, FONTS } from "./prims.js";
import { viewMat, viewSize, inv, mul, ap, mapRect, objBoxPad, rotAt } from "./geom.js";
import { openPdf, drawPage, pageText } from "./pdf.js";
import { canvasBlob } from "./util.js";

const N = L.PDFName.of, num = v => String(Math.round(v * 10000) / 10000);
export class Stopped extends Error {}
const check = sig => { if (sig?.aborted) throw new Stopped(); };
const tick = () => new Promise(r => setTimeout(r));

/* ---------- 書体 ---------- */
let fk; const fontBytes = new Map();
function fontkit() {
  return fk ||= new Promise((res, rej) => { const e = document.createElement("script"); e.src = new URL("../vendor/fontkit/fontkit.umd.min.js", import.meta.url).href; e.onload = () => res(window.fontkit.default || window.fontkit); e.onerror = () => { fk = null; rej(new Error("書体の部品を読めませんでした")); }; document.head.append(e); });
}
async function fontFile(font, bold) {
  const f = FONTS[font].files[bold ? 1 : 0];
  if (!fontBytes.has(f)) { const r = await fetch(new URL("../vendor/fonts/" + f, import.meta.url)); if (!r.ok) throw new Error("書体を読めませんでした"); fontBytes.set(f, new Uint8Array(await r.arrayBuffer())); }
  return fontBytes.get(f);
}

/* ---------- 図形を PDF の命令に直す ---------- */
const col = (c, op) => [1, 3, 5].map(i => num(parseInt(c.slice(i, i + 2), 16) / 255)).join(" ") + " " + op + "\n";
class Pen {
  constructor(doc) { this.doc = doc; this.ctx = doc.context; this.fonts = new Map(); this.imgs = new Map(); this.gs = new Map(); this.missing = new Set(); }
  async font(f, b) {
    const k = f + (b ? "B" : "R"); let e = this.fonts.get(k);
    if (!e) { this.doc.registerFontkit(await fontkit()); const font = await this.doc.embedFont(await fontFile(f, b), { subset: true, features: { liga: false, clig: false, calt: false, kern: false, dlig: false } }); e = { font, name: "F" + k + f[0], set: new Set(font.getCharacterSet()) }; this.fonts.set(k, e); }
    return e;
  }
  async img(id) {
    let e = this.imgs.get(id);
    if (!e) { const a = D.assets.get(id); if (!a) throw new Error("画像が見つかりません"); e = { img: a.type === "image/png" ? await this.doc.embedPng(a.bytes) : await this.doc.embedJpg(a.bytes), name: "Im" + this.imgs.size }; this.imgs.set(id, e); }
    return e;
  }
  ext(op, m) { const k = op + (m ? "m" : ""); let e = this.gs.get(k); if (!e) { e = { name: "G" + this.gs.size, ref: this.ctx.register(this.ctx.obj({ Type: "ExtGState", ca: op, CA: op, BM: m ? "Multiply" : "Normal", AIS: false })) }; this.gs.set(k, e); } return e; }
  /** groups を 1 つの Form XObject にする。base はその座標から PDF の座標への行列 */
  async form(groups, base, bbox) {
    const F = {}, X = {}, G = {}; let o = "";
    for (const g of groups) {
      const m = g.m ? mul(base, g.m) : base; o += "q " + m.map(num).join(" ") + " cm\n";
      for (const i of g.items) {
        o += "q\n"; if ((i.op ?? 1) < 1 || i.mul) { const e = this.ext(Math.round((i.op ?? 1) * 1000) / 1000, i.mul); G[e.name] = e.ref; o += `/${e.name} gs\n`; }
        if (i.k === "path") {
          if (i.fill) o += col(i.fill, "rg");
          if (i.stroke) { o += col(i.stroke, "RG") + num(i.sw) + " w\n"; if (i.round) o += "1 J 1 j\n"; if (i.dash) o += `[${i.dash.map(num).join(" ")}] 0 d\n`; }
          for (const c of i.d) o += c[0] === "Z" ? "h\n" : c.slice(1).map(num).join(" ") + ({ M: " m\n", L: " l\n", C: " c\n" })[c[0]];
          o += i.fill && i.stroke ? "B\n" : i.fill ? "f\n" : i.stroke ? "S\n" : "n\n";
        } else if (i.k === "text") {
          const e = await this.font(i.font, i.bold); F[e.name] = e.font.ref;
          const t = [...i.s].map(c => { if (e.set.has(c.codePointAt(0))) return c; if (!/[\s\ufe0e\ufe0f\u200d]/.test(c)) { this.missing.add(c); return "□"; } return /\s/.test(c) ? " " : ""; }).join("");
          // 1 字ずつ符号にして、合字や字の詰めが入らないようにする（画面の位置と合わせるため）
          const code = [...t].map(c => e.font.encodeText(c).toString().slice(1, -1)).join("");
          o += `BT ${col(i.color, "rg")}/${e.name} ${num(i.size)} Tf 1 0 0 -1 ${num(i.x)} ${num(i.y)} Tm <${code}> Tj ET\n`;
        } else { const e = await this.img(i.asset); X[e.name] = e.img.ref; o += `${num(i.w)} 0 0 ${num(-i.h)} ${num(i.x)} ${num(i.y + i.h)} cm /${e.name} Do\n`; }
        o += "Q\n";
      }
      o += "Q\n";
    }
    return this.ctx.register(this.ctx.flateStream(o, { Type: "XObject", Subtype: "Form", BBox: bbox, Resources: { Font: F, XObject: X, ExtGState: G } }));
  }
}

/* ---------- 注釈 ---------- */
export const isAnnot = o => o.type === "mark" || o.type === "note" || o.type === "shape" || o.type === "line" || (o.type === "ink" && !o.sig) || (o.type === "stamp" && (o.kind === "rect" || o.kind === "round"));
const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255);
const pdfDate = t => L.PDFString.fromDate(new Date(t));
async function annotate(pen, leaf, ref, o, base) {
  const { ctx } = pen, r = mapRect(base, objBoxPad(o)), rect = [r.x, r.y, r.x + r.w, r.y + r.h], pt = (x, y) => ap(base, x, y);
  const d = { Type: "Annot", Rect: rect, F: 4, P: ref, NM: L.PDFString.of(o.id), M: pdfDate(o.at || Date.now()), CreationDate: pdfDate(o.at || Date.now()), CA: o.op ?? 1, AP: { N: await pen.form([objGroup(o)], base, rect) } };
  if (o.note) d.Contents = L.PDFHexString.fromText(o.note);
  const bs = () => ({ W: o.width, S: o.dash ? "D" : "S", ...(o.dash ? { D: [o.width * 3 + 1, o.width * 2 + 1] } : {}) });
  if (o.type === "mark") {
    d.Subtype = { highlight: "Highlight", underline: "Underline", strike: "StrikeOut" }[o.kind]; d.C = rgb(o.color);
    d.QuadPoints = o.rects.flatMap(q => {
      // 並びは、読む向きで見た 左上・右上・左下・右下
      const c = [[q.x, q.y], [q.x + q.w, q.y], [q.x + q.w, q.y + q.h], [q.x, q.y + q.h]], k = o.dir / 90, g = i => pt(...c[(i + 4 - k) % 4]);
      return [...g(0), ...g(1), ...g(3), ...g(2)];
    });
  } else if (o.type === "ink") {
    d.Subtype = "Ink"; d.C = rgb(o.color); d.BS = bs(); const m = o.rot ? mul(base, rotAt(o.rot, o.x + o.w / 2, o.y + o.h / 2)) : base;
    d.InkList = o.strokes.map(s => { const out = []; for (let i = 0; i < s.length; i += 2) out.push(...ap(m, o.x + s[i] * o.w / o.bw, o.y + s[i + 1] * o.h / o.bh)); return out; });
  } else if (o.type === "note") { d.Subtype = "Text"; d.Name = "Comment"; d.C = rgb(o.color); d.Open = false; }
  else if (o.type === "shape") { d.Subtype = o.kind === "ellipse" ? "Circle" : "Square"; if (o.stroke) d.C = rgb(o.stroke); if (o.fill) d.IC = rgb(o.fill); d.BS = o.stroke ? bs() : { W: 0 }; }
  else if (o.type === "line") { d.Subtype = "Line"; d.L = [...pt(o.x1, o.y1), ...pt(o.x2, o.y2)]; d.C = rgb(o.stroke); d.IC = rgb(o.stroke); d.LE = ["None", o.arrow ? "ClosedArrow" : "None"]; d.BS = bs(); }
  else { d.Subtype = "Stamp"; d.Name = "EasyEditStamp"; d.C = rgb(o.color); if (!o.note) d.Contents = L.PDFHexString.fromText([o.label, o.sub, o.sub2].filter(Boolean).join(" ")); }
  const old = leaf.lookup(N("Annots")), arr = old instanceof L.PDFArray ? old.clone(ctx) : ctx.obj([]); arr.push(ctx.register(ctx.obj(d))); leaf.set(N("Annots"), arr);
}

/* ---------- ページの木 ---------- */
const INHERIT = ["Resources", "MediaBox", "CropBox", "Rotate"];
const ownAll = leaf => INHERIT.forEach(k => { const n = N(k); if (!leaf.has(n)) { const v = leaf.getInheritableAttribute(n); if (v) leaf.set(n, v); } });
function cloneLeaf(doc, leaf) {
  const c = leaf.clone(doc.context), ref = doc.context.register(c), an = leaf.lookup(N("Annots"));
  if (an instanceof L.PDFArray) { const out = doc.context.obj([]); for (let i = 0; i < an.size(); i++) { const a = an.lookup(i); if (a instanceof L.PDFDict) { const b = a.clone(doc.context); b.set(N("P"), ref); b.delete(N("Popup")); out.push(doc.context.register(b)); } } c.set(N("Annots"), out); }
  return ref;
}
/** 残らないページにだけあったフォームの欄を外す。入力した値をファイルに残さないため */
function pruneForm(doc, keep) {
  const form = doc.catalog.lookup(N("AcroForm")); if (!(form instanceof L.PDFDict)) return;
  const walk = (arr, depth) => {
    const out = doc.context.obj([]); if (!(arr instanceof L.PDFArray) || depth > 30) return out;
    for (let i = 0; i < arr.size(); i++) { const r = arr.get(i), f = arr.lookup(i); if (!(f instanceof L.PDFDict)) continue; const kids = f.lookup(N("Kids")); if (kids instanceof L.PDFArray) { const k = walk(kids, depth + 1); if (k.size()) { f.set(N("Kids"), k); out.push(r); } } else if (keep.has(r)) out.push(r); }
    return out;
  };
  const f = walk(form.lookup(N("Fields")), 0); form.delete(N("XFA")); if (f.size()) form.set(N("Fields"), f); else doc.catalog.delete(N("AcroForm"));
}
/** どこからもたどれない部品を捨てる */
function sweep(ctx) {
  const seen = new Set(), st = [ctx.trailerInfo.Root, ctx.trailerInfo.Info, ctx.trailerInfo.ID].filter(Boolean);
  while (st.length) {
    const o = st.pop(); if (o instanceof L.PDFRef) { if (seen.has(o)) continue; seen.add(o); const v = ctx.lookup(o); if (v) st.push(v); }
    else if (o instanceof L.PDFDict) for (const [, v] of o.entries()) st.push(v);
    else if (o instanceof L.PDFArray) for (let i = 0; i < o.size(); i++) st.push(o.get(i));
    else if (o instanceof L.PDFStream) st.push(o.dict);
  }
  for (const [r] of ctx.enumerateIndirectObjects()) if (!seen.has(r)) ctx.delete(r);
}
function writeOutline(doc, nodes, refs) {
  const { context: ctx, catalog } = doc; catalog.delete(N("Outlines"));
  const trim = L => L.map(n => ({ ...n, children: trim(n.children) })).filter(n => refs.has(n.page) || n.children.length), tree = trim(nodes); if (!tree.length) return;
  const put = (list, parent) => {
    const rs = list.map(() => ctx.nextRef()); let count = 0;
    list.forEach((n, i) => {
      const d = { Title: L.PDFHexString.fromText(n.title), Parent: parent }; if (i) d.Prev = rs[i - 1]; if (i < list.length - 1) d.Next = rs[i + 1];
      if (refs.has(n.page)) d.Dest = [refs.get(n.page), "XYZ", null, null, null];
      if (n.children.length) { const k = put(n.children, rs[i]); d.First = k.first; d.Last = k.last; d.Count = -k.count; }
      ctx.assign(rs[i], ctx.obj(d)); count++;
    });
    return { first: rs[0], last: rs.at(-1), count };
  };
  const root = ctx.nextRef(), k = put(tree, root); ctx.assign(root, ctx.obj({ Type: "Outlines", First: k.first, Last: k.last, Count: k.count })); catalog.set(N("Outlines"), root);
}

/* ---------- 圧縮 ---------- */
async function deflate(b) { return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer()); }
function unpredict(b, w, comps, pred) {
  if (pred < 10) return pred <= 1 ? b : null; const n = w * comps, h = Math.floor(b.length / (n + 1)), out = new Uint8Array(n * h);
  for (let y = 0; y < h; y++) {
    const f = b[y * (n + 1)], s = y * (n + 1) + 1, d = y * n;
    for (let x = 0; x < n; x++) { const a = x >= comps ? out[d + x - comps] : 0, u = y ? out[d + x - n] : 0, c = y && x >= comps ? out[d + x - n - comps] : 0; let p = 0; if (f === 1) p = a; else if (f === 2) p = u; else if (f === 3) p = (a + u) >> 1; else if (f === 4) { const q = a + u - c, pa = Math.abs(q - a), pb = Math.abs(q - u), pc = Math.abs(q - c); p = pa <= pb && pa <= pc ? a : pb <= pc ? u : c; } out[d + x] = b[s + x] + p; }
  }
  return out;
}
async function shrinkImage(ctx, s, cap, q) {
  const d = s.dict, get = k => d.lookup(N(k)), W = get("Width")?.asNumber?.(), H = get("Height")?.asNumber?.();
  if (!W || !H || W * H < 10000 || W * H > 1.2e8 || get("ImageMask") || get("Decode") || get("Mask") instanceof L.PDFArray || (get("BitsPerComponent")?.asNumber?.() ?? 8) !== 8) return;
  let cs = get("ColorSpace"), comps = 0; if (cs instanceof L.PDFName) comps = { "/DeviceRGB": 3, "/DeviceGray": 1 }[cs.toString()] || 0;
  else if (cs instanceof L.PDFArray) { const n = String(cs.lookup(0)); if (n === "/ICCBased") comps = cs.lookup(1).dict.lookup(N("N")).asNumber(); else comps = { "/CalRGB": 3, "/CalGray": 1 }[n] || 0; }
  if (comps !== 1 && comps !== 3) return;
  let f = get("Filter"); if (f instanceof L.PDFArray) { if (f.size() !== 1) return; f = f.lookup(0); } f = String(f);
  const raw = s.getContents(); let bm;
  if (f === "/DCTDecode") bm = await createImageBitmap(new Blob([raw], { type: "image/jpeg" }), { colorSpaceConversion: "none", imageOrientation: "none" });
  else if (f === "/FlateDecode") {
    let p = get("DecodeParms"); if (p instanceof L.PDFArray) p = p.lookup(0); const pred = p instanceof L.PDFDict ? p.lookup(N("Predictor"))?.asNumber() ?? 1 : 1;
    const px = unpredict(L.decodePDFRawStream(s).decode(), W, comps, pred); if (!px || px.length < W * H * comps) return;
    const im = new ImageData(W, H); for (let i = 0, j = 0; i < W * H; i++, j += comps) { im.data[i * 4] = px[j]; im.data[i * 4 + 1] = px[j + (comps === 3 ? 1 : 0)]; im.data[i * 4 + 2] = px[j + (comps === 3 ? 2 : 0)]; im.data[i * 4 + 3] = 255; }
    bm = await createImageBitmap(im, { colorSpaceConversion: "none" });
  } else return;
  const k = Math.min(1, cap / Math.max(W, H)), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(W * k)); c.height = Math.max(1, Math.round(H * k));
  const g = c.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(bm, 0, 0, c.width, c.height); bm.close();
  const out = new Uint8Array(await (await canvasBlob(c, "image/jpeg", q)).arrayBuffer()); if (out.length > raw.length * .85) return;
  const nd = d.clone(ctx); nd.set(N("Width"), ctx.obj(c.width)); nd.set(N("Height"), ctx.obj(c.height)); nd.set(N("Filter"), N("DCTDecode")); nd.delete(N("DecodeParms")); nd.set(N("BitsPerComponent"), ctx.obj(8)); if (comps === 1) nd.set(N("ColorSpace"), N("DeviceRGB"));
  return L.PDFRawStream.of(nd, out);
}
const LEVEL = { std: [150, .75], high: [100, .55] };
async function compress(ctx, level, longIn, prog, sig) {
  const all = ctx.enumerateIndirectObjects(); let i = 0;
  for (const [ref, o] of all) {
    if (++i % 40 === 0) { prog?.(i / all.length); await tick(); check(sig); }
    if (!(o instanceof L.PDFRawStream)) continue;
    if (!o.dict.has(N("Filter"))) { const b = o.getContents(); if (b.length > 80 && String(o.dict.lookup(N("Type"))) !== "/Metadata") { const z = await deflate(b); if (z.length < b.length) { const d = o.dict.clone(ctx); d.set(N("Filter"), N("FlateDecode")); d.delete(N("DecodeParms")); ctx.assign(ref, L.PDFRawStream.of(d, z)); } } continue; }
    if (LEVEL[level] && String(o.dict.lookup(N("Subtype"))) === "/Image") { check(sig); try { const n = await shrinkImage(ctx, o, longIn * LEVEL[level][0], LEVEL[level][1]); if (n) ctx.assign(ref, n); } catch (e) { console.info("この画像はそのまま残します", e); } }
  }
}

/* ---------- 組み立て ---------- */
/**
 * @param idx ページの番号の並び
 * @param o { annots:"keep"|"burn", compress:"none"|"light"|"std"|"high", strip, protect:{user,owner,print,copy,edit}, sig, prog, warn:Set }
 */
export async function buildPdf(st, idx, o = {}) {
  const pages = idx.map(i => st.pages[i]), baseId = pages.find(p => p.src)?.src, load = id => { const s = D.srcs.get(id); return L.PDFDocument.load(s.bytes, { password: s.pw, updateMetadata: false, throwOnInvalidObject: false }); };
  const doc = baseId ? await load(baseId) : await L.PDFDocument.create({ updateMetadata: false }), ctx = doc.context; check(o.sig);
  const basePages = baseId ? doc.getPages() : []; basePages.forEach(p => ownAll(p.node));
  // ほかの PDF のページは、まとめて写す（同じ部品を何度も写さないため）
  const copied = new Map(), used = new Set();
  for (const id of new Set(pages.map(p => p.src).filter(s => s && s !== baseId))) { const s = await load(id), need = [...new Set(pages.filter(p => p.src === id).map(p => p.index))], got = await doc.copyPages(s, need); need.forEach((n, i) => copied.set(id + ":" + n, got[i].ref)); check(o.sig); }
  const refs = pages.map(p => {
    if (!p.src) return ctx.register(L.PDFPageLeaf.fromMapWithContext(new Map([[N("Type"), N("Page")], [N("MediaBox"), ctx.obj([0, 0, p.w, p.h])], [N("Resources"), ctx.obj({})]]), ctx));
    const ref = p.src === baseId ? basePages[p.index].ref : copied.get(p.src + ":" + p.index); if (used.has(ref)) return cloneLeaf(doc, ctx.lookup(ref)); used.add(ref); return ref;
  });
  const tree = L.PDFPageTree.withContext(ctx), treeRef = ctx.register(tree), dropped = basePages.filter(p => !used.has(p.ref));
  const order = basePages.length !== refs.length || basePages.some((p, i) => p.ref !== refs[i]);
  for (const r of refs) { tree.Kids().push(r); ctx.lookup(r).set(N("Parent"), treeRef); }
  tree.set(N("Count"), ctx.obj(refs.length)); doc.catalog.set(N("Pages"), treeRef);
  if (order) doc.catalog.delete(N("PageLabels"));

  /* 置いたものを書く */
  const pen = new Pen(doc), q = ctx.register(ctx.flateStream("q\n")), Q = ctx.register(ctx.flateStream("\nQ\n"));
  for (let i = 0; i < pages.length; i++) {
    if (i % 8 === 0) { o.prog?.(i / pages.length * .5); await tick(); } check(o.sig);
    const p = pages[i], leaf = ctx.lookup(refs[i]), base = [1, 0, 0, -1, p.box[0], p.box[3]], vb = mul(base, inv(viewMat(p))), box = p.box, deco = decoGroups(st, idx[i]);
    leaf.set(N("Rotate"), ctx.obj(p.rot));
    const burn = p.objs.filter(x => o.annots === "burn" ? x.type !== "note" : !isAnnot(x)), hi = x => x.type === "mark" && x.kind === "highlight";
    const front = [...burn.filter(hi), ...burn.filter(x => !hi(x))].map(objGroup), names = [];
    const make = async (groups, b, nm) => { if (groups.length) names.push([nm, await pen.form(groups, b, box)]); };
    await make(deco.back, vb, "EEb"); await make(front, base, "EEo"); await make(deco.front, vb, "EEd");
    if (names.length) {
      const res0 = leaf.lookup(N("Resources")), res = res0 instanceof L.PDFDict ? res0.clone(ctx) : ctx.obj({}), xo0 = res.lookup(N("XObject")), xo = xo0 instanceof L.PDFDict ? xo0.clone(ctx) : ctx.obj({});
      const key = nm => { let k = nm, n = 0; while (xo.has(N(k))) k = nm + ++n; return k; }, before = [], after = [];
      for (const [nm, ref] of names) { const k = key(nm); xo.set(N(k), ref); (nm === "EEb" ? before : after).push(ctx.register(ctx.flateStream(`q /${k} Do Q\n`))); }
      res.set(N("XObject"), xo); leaf.set(N("Resources"), res);
      const c0 = leaf.get(N("Contents")), cv = c0 && ctx.lookup(c0), old = cv instanceof L.PDFArray ? cv.asArray() : cv ? [c0] : [];
      leaf.set(N("Contents"), ctx.obj([...before, q, ...old, Q, ...after]));
    }
    if (o.annots !== "burn") for (const x of p.objs) if (isAnnot(x)) await annotate(pen, leaf, refs[i], x, base);
  }
  pen.missing.forEach(c => o.warn?.add(c));

  /* 使わないページと、そこにしかない中身を消す */
  if (dropped.length) {
    const keep = new Set(); for (const r of refs) { const a = ctx.lookup(r).lookup(N("Annots")); if (a instanceof L.PDFArray) a.asArray().forEach(x => keep.add(x)); }
    pruneForm(doc, keep); ["StructTreeRoot", "MarkInfo", "Threads", "OpenAction"].forEach(k => doc.catalog.delete(N(k)));
    // 名前つきの行き先は、消したページの見出しを含むことがあるので外す
    doc.catalog.delete(N("Dests")); const nm = doc.catalog.lookup(N("Names")); if (nm instanceof L.PDFDict) nm.delete(N("Dests"));
    dropped.forEach(p => ctx.delete(p.ref));
  }
  const by = new Map(); pages.forEach((p, i) => { if (!by.has(p.id)) by.set(p.id, refs[i]); }); writeOutline(doc, st.outline, by);

  /* 文書の情報 */
  const M = st.meta;
  if (o.strip) { delete ctx.trailerInfo.Info; doc.catalog.delete(N("Metadata")); doc.catalog.delete(N("PieceInfo")); }
  else {
    const cur = { title: doc.getTitle() || "", author: doc.getAuthor() || "", subject: doc.getSubject() || "", keywords: doc.getKeywords() || "" };
    if (Object.keys(cur).some(k => (M[k] || "") !== cur[k])) { doc.catalog.delete(N("Metadata")); doc.setTitle(M.title || ""); doc.setAuthor(M.author || ""); doc.setSubject(M.subject || ""); doc.setKeywords([M.keywords || ""]); }
    doc.setModificationDate(new Date());
  }
  await doc.flush(); delete ctx.trailerInfo.Encrypt; ctx.security = undefined; sweep(ctx);
  if (o.compress && o.compress !== "none") await compress(ctx, o.compress, Math.max(...pages.map(p => Math.max(p.w, p.h))) / 72, v => o.prog?.(.5 + v * .45), o.sig);
  if (o.protect?.user || o.protect?.owner) {
    const P = o.protect; doc.encrypt({ userPassword: P.user || "", ownerPassword: P.owner || Array.from(crypto.getRandomValues(new Uint8Array(18)), b => b.toString(36)).join(""), permissions: { printing: P.print ? "highResolution" : false, copying: !!P.copy, modifying: !!P.edit, annotating: !!P.edit, fillingForms: !!P.edit, documentAssembly: !!P.edit, contentAccessibility: true } });
  }
  check(o.sig); const out = await doc.save({ useObjectStreams: true, addDefaultPage: false, updateFieldAppearances: false, objectsPerTick: 200 }); o.prog?.(1); return out;
}

/* ---------- 画像・テキスト ---------- */
/** 作った PDF のページを順に canvas で渡す */
export async function eachCanvas(st, idx, dpi, f, { sig, prog } = {}) {
  const pdf = await openPdf(await buildPdf(st, idx, { annots: "burn", sig, prog: v => prog?.(v * .2) }));
  try { for (let i = 0; i < idx.length; i++) { check(sig); const pg = await pdf.getPage(i + 1), c = await drawPage(pg, pg.rotate, dpi / 72).promise; await f(c, i, viewSize(st.pages[idx[i]])); c.width = 0; pg.cleanup(); prog?.(.2 + (i + 1) / idx.length * .8); } } finally { pdf.loadingTask.destroy(); }
}
export async function buildText(st, idx, { sig, prog } = {}) {
  const pdf = await openPdf(await buildPdf(st, idx, { annots: "burn", sig, prog: v => prog?.(v * .4) })), out = [];
  try { for (let i = 0; i < idx.length; i++) { check(sig); out.push(await pageText(await pdf.getPage(i + 1))); prog?.(.4 + (i + 1) / idx.length * .6); } } finally { pdf.loadingTask.destroy(); }
  return out.join("\n\n\f\n") + "\n";
}
