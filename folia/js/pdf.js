// PDF の書き手。できた分から sink に渡すので、本全体をメモリに持たない（PDF 1.7、ISO 32000-1）
import { BLEED } from "./geom.js";
import { orientMap } from "./meta.js";

const MM = 72 / 25.4, enc = new TextEncoder();
const n4 = v => { const s = (Math.round(v * 1e4) / 1e4).toString(); return s.includes("e") ? "0" : s; };
const n6 = v => { const s = v.toFixed(6).replace(/\.?0+$/, ""); return s === "-0" ? "0" : s; };
const hex4 = v => v.toString(16).padStart(4, "0");
const utf16 = s => { let r = ""; for (let i = 0; i < s.length; i++) r += hex4(s.charCodeAt(i)); return r; };
export const deflate = async d => new Uint8Array(await new Response(new Blob([d]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer());

/* ---------- sRGB の ICC プロファイル（版 2、行列とガンマ曲線）を作る ---------- */
export function srgbIcc() {
  const b = [], tags = [], s15 = v => Math.round(v * 65536) | 0, u32 = v => [v >>> 24 & 255, v >>> 16 & 255, v >>> 8 & 255, v & 255], as = s => [...s].map(c => c.charCodeAt(0));
  const xyz = (...v) => [...as("XYZ "), 0, 0, 0, 0, ...v.flatMap(q => u32(s15(q)))];
  const curve = () => { const N = 1024, o = [...as("curv"), 0, 0, 0, 0, ...u32(N)]; for (let i = 0; i < N; i++) { const x = i / (N - 1), y = Math.round((x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4) * 65535); o.push(y >> 8, y & 255); } return o; };
  const name = "sRGB IEC61966-2.1", desc = [...as("desc"), 0, 0, 0, 0, ...u32(name.length + 1), ...as(name), 0, ...Array(8).fill(0), 0, 0, 0, ...Array(67).fill(0)];
  const T = { desc, cprt: [...as("text"), 0, 0, 0, 0, ...as("CC0"), 0], wtpt: xyz(.9642, 1, .8249), rXYZ: xyz(.43607, .22249, .01392), gXYZ: xyz(.38515, .71687, .09708), bXYZ: xyz(.14307, .06061, .7141), rTRC: curve() };
  let off = 128 + 4 + 9 * 12; const put = d => { const o = off; b.push(...d); off += d.length; while (off % 4) { b.push(0); off++; } return [o, d.length]; };
  for (const k of ["desc", "cprt", "wtpt", "rXYZ", "gXYZ", "bXYZ", "rTRC"]) tags.push([k, ...put(T[k])]);
  const c = tags.at(-1); tags.push(["gTRC", c[1], c[2]], ["bTRC", c[1], c[2]]);
  const head = [...u32(off), 0, 0, 0, 0, 2, 0x10, 0, 0, ...as("mntrRGB XYZ "), 0x07, 0xea, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, ...as("acsp"), ...Array(24).fill(0), ...Array(4).fill(0), ...u32(s15(.9642)), ...u32(s15(1)), ...u32(s15(.8249)), ...Array(48).fill(0)];
  return Uint8Array.from([...head.slice(0, 128), ...u32(tags.length), ...tags.flatMap(([k, o, l]) => [...as(k), ...u32(o), ...u32(l)]), ...b]);
}

/* ---------- ファイルの組み立て ---------- */
class Writer {
  constructor(sink) { this.sink = sink; this.pos = 0; this.off = [0]; }
  async put(d) { if (typeof d === "string") d = enc.encode(d); this.pos += d.size ?? d.length; await this.sink.write(d); }
  ref() { this.off.push(-1); return this.off.length - 1; }
  async obj(body, id = this.ref()) { this.off[id] = this.pos; await this.put(`${id} 0 obj\n${body}\nendobj\n`); return id; }
  async stream(dict, data, id = this.ref()) {
    this.off[id] = this.pos; await this.put(`${id} 0 obj\n<<${dict}/Length ${data.size ?? data.length}>>\nstream\n`); await this.put(data); await this.put("\nendstream\nendobj\n"); return id;
  }
  async flate(dict, data, id) { const z = await deflate(typeof data === "string" ? enc.encode(data) : data); return this.stream(dict + "/Filter/FlateDecode", z, id); }
  async end(root, info, idHex) {
    const at = this.pos, n = this.off.length; let s = `xref\n0 ${n}\n0000000000 65535 f \n`;
    for (let i = 1; i < n; i++) s += this.off[i] < 0 ? "0000000000 00000 f \n" : String(this.off[i]).padStart(10, "0") + " 00000 n \n";
    await this.put(s + `trailer\n<</Size ${n}/Root ${root} 0 R/Info ${info} 0 R/ID[<${idHex}><${idHex}>]>>\nstartxref\n${at}\n%%EOF\n`);
  }
}

/* ---------- 書体：使った字だけを埋め込む ---------- */
class FontUse {
  constructor(face, id, name) { this.face = face; this.id = id; this.name = name; this.sub = face.f.createSubset(); this.map = new Map([[0, 0]]); this.uni = new Map(); }
  cid(g, ch) { let c = this.map.get(g); if (c == null) this.map.set(g, c = this.sub.includeGlyph(g)); if (ch && !this.uni.has(c)) this.uni.set(c, ch); return c; }
  async write(w) {
    const f = this.face.f, u = 1000 / this.face.upem, tag = Array.from({ length: 6 }, (_, i) => String.fromCharCode(65 + (this.id * 7919 >> i * 3) % 26)).join(""), ps = tag + "+" + (f.postscriptName || "Font").replace(/[^\w-]/g, "");
    const bytes = this.sub.encode(), cff = !!f["CFF "] || !!f.CFF2, r = v => Math.round(v * u);
    const file = await w.flate(cff ? "/Subtype/CIDFontType0C" : `/Length1 ${bytes.length}`, bytes), bb = f.bbox;
    const desc = await w.obj(`<</Type/FontDescriptor/FontName/${ps}/Flags 4/FontBBox[${r(bb.minX)} ${r(bb.minY)} ${r(bb.maxX)} ${r(bb.maxY)}]/ItalicAngle 0/Ascent ${r(f.ascent)}/Descent ${r(f.descent)}/CapHeight ${r(f.capHeight || f.ascent)}/StemV 80/${cff ? "FontFile3" : "FontFile2"} ${file} 0 R>>`);
    const W = [...this.map].sort((a, b) => a[1] - b[1]).map(([g, c]) => `${c}[${r(this.face.adv(g))}]`).join("");
    const cid = await w.obj(`<</Type/Font/Subtype/${cff ? "CIDFontType0" : "CIDFontType2"}/BaseFont/${ps}/CIDSystemInfo<</Registry(Adobe)/Ordering(Identity)/Supplement 0>>/FontDescriptor ${desc} 0 R/DW 1000/W[${W}]${cff ? "" : "/CIDToGIDMap/Identity"}>>`);
    const rows = [...this.uni].sort((a, b) => a[0] - b[0]).map(([c, ch]) => `<${hex4(c)}> <${utf16(ch)}>`); let cm = "/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo <</Registry (Adobe) /Ordering (UCS) /Supplement 0>> def\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <ffff>\nendcodespacerange\n";
    for (let i = 0; i < rows.length; i += 100) { const q = rows.slice(i, i + 100); cm += `${q.length} beginbfchar\n${q.join("\n")}\nendbfchar\n`; }
    const tu = await w.flate("", cm + "endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend");
    await w.obj(`<</Type/Font/Subtype/Type0/BaseFont/${ps}/Encoding/Identity-H/DescendantFonts[${cid} 0 R]/ToUnicode ${tu} 0 R>>`, this.id);
  }
}

/**
 * PDF を 1 枚ずつ書く。
 * opts = { bleed: mm, marks, title, author, rtl, view: 'spread'|'single'|null }
 * image(写真, 見せる範囲と位置) → { data, w, h, kind: 'jpeg'|'flate', rect?, orient?, turn?, mask? }（key が同じものは 1 つにまとめる）
 */
export async function pdfStart(sink, opts, { face, image }) {
  const w = new Writer(sink), root = w.ref(), tree = w.ref(), icc = w.ref(), kids = [], fonts = new Map(), images = new Map(), b = opts.bleed || 0, M = opts.marks ? BLEED + 12 : b;
  await w.put("%PDF-1.7\n"); await w.put(Uint8Array.of(37, 0xe2, 0xe3, 0xcf, 0xd3, 10));
  await w.flate("/N 3/Alternate/DeviceRGB", srgbIcc(), icc);
  const fontOf = key => { let f = fonts.get(key); if (!f) fonts.set(key, f = new FontUse(face(key), w.ref(), "F" + fonts.size)); return f; };
  const rgb = c => [1, 3, 5].map(i => n4(parseInt(c.slice(i, i + 2), 16) / 255)).join(" ") + " rg\n";

  /** sheet は geom.js の sheetsOf の 1 枚。layout(slot) → layoutPage の結果 */
  async function page(sheet, layout, tick) {
    const PW = sheet.w + M * 2, PH = sheet.h + M * 2, X = x => (x + M) * MM, Y = y => (PH - y - M) * MM, res = { F: new Map(), I: new Map() };
    const re = (x, y, ww, h) => `${n4(X(x))} ${n4(Y(y + h))} ${n4(ww * MM)} ${n4(h * MM)} re`;
    let s = "";
    for (const F of sheet.faces) {
      const x0 = Math.max(F.x0, -b), x1 = Math.min(F.x1, sheet.w + b), see = { x: x0, y: -b, w: x1 - x0, h: sheet.h + b * 2 }, L = layout(F.slot);
      s += `q ${re(see.x, see.y, see.w, see.h)} W n\n`;
      for (const o of L.ops) {
        if (o.t === "fill") s += rgb(o.color) + re(o.x + F.dx, o.y, o.w, o.h) + " f\n";
        else if (o.t === "photo") {
          const clip = { ...o.clip, x: o.clip.x + F.dx }, vx = Math.max(clip.x, see.x), vy = Math.max(clip.y, see.y), vis = { x: vx, y: vy, w: Math.min(clip.x + clip.w, see.x + see.w) - vx, h: Math.min(clip.y + clip.h, see.y + see.h) - vy };
          if (vis.w <= .01 || vis.h <= .01) continue;
          const im = await image(o.photo, vis, { ...o.draw, x: o.draw.x + F.dx }); await tick?.(); if (!im) continue;
          let id = images.get(im.key);
          if (!id) {
            const mask = im.mask ? await w.flate(`/Type/XObject/Subtype/Image/Width ${im.w}/Height ${im.h}/ColorSpace/DeviceGray/BitsPerComponent 8`, im.mask) : 0;
            const d = `/Type/XObject/Subtype/Image/Width ${im.w}/Height ${im.h}/ColorSpace[/ICCBased ${icc} 0 R]/BitsPerComponent 8${mask ? `/SMask ${mask} 0 R` : ""}`;
            id = im.kind === "jpeg" ? await w.stream(d + "/Filter/DCTDecode", im.data) : await w.flate(d, im.data); images.set(im.key, id); im.data = null;
          }
          const nm = "I" + id; res.I.set(nm, id);
          /* 画像の単位の四角を、向きを直した位置に写す */
          const R = im.rect, P = orientMap(im.orient || 1, im.turn || 0), at = (p, q) => { const [u, v] = P(p, 1 - q); return [X(R.x + u * R.w), Y(R.y + v * R.h)]; }, [ex, ey] = at(0, 0), [ax, ay] = at(1, 0), [cx, cy] = at(0, 1);
          s += `q ${re(clip.x, clip.y, clip.w, clip.h)} W n ${n4(ax - ex)} ${n4(ay - ey)} ${n4(cx - ex)} ${n4(cy - ey)} ${n4(ex)} ${n4(ey)} cm /${nm} Do Q\n`;
        } else if (o.glyphs.length) {
          const f = fontOf(o.face); res.F.set(f.name, f.id); s += `BT /${f.name} ${n4(o.sz * MM)} Tf ${rgb(o.color)}`;
          for (const q of o.glyphs) s += (q.r ? `0 -1 1 0` : `${n6(q.sx)} 0 0 1`) + ` ${n4(X(q.x + F.dx))} ${n4(Y(q.y))} Tm <${hex4(f.cid(q.g, q.ch))}> Tj\n`;
          s += "ET\n";
        }
      }
      s += "Q\n";
    }
    if (opts.marks) s += marks(X, Y, sheet.w, sheet.h, b);
    const c = await w.flate("", s), refs = m => [...m].map(([k, v]) => `/${k} ${v} 0 R`).join("");
    const box = d => `[${n4(X(-d))} ${n4(Y(sheet.h + d))} ${n4(X(sheet.w + d))} ${n4(Y(-d))}]`;
    kids.push(await w.obj(`<</Type/Page/Parent ${tree} 0 R/MediaBox[0 0 ${n4(PW * MM)} ${n4(PH * MM)}]/BleedBox${box(b)}/TrimBox${box(0)}/Contents ${c} 0 R/Resources<</ColorSpace<</DefaultRGB[/ICCBased ${icc} 0 R]${opts.marks ? `/Reg[/Separation/All/DeviceRGB<</FunctionType 2/Domain[0 1]/C0[1 1 1]/C1[0 0 0]/N 1>>]` : ""}>>/Font<<${refs(res.F)}>>/XObject<<${refs(res.I)}>>>>>>`));
  }
  async function end() {
    for (const f of fonts.values()) await f.write(w);
    await w.obj(`<</Type/Pages/Kids[${kids.map(k => k + " 0 R").join(" ")}]/Count ${kids.length}>>`, tree);
    const lay = opts.view ? `/PageLayout/${opts.view === "spread" ? "SinglePage" : "TwoPageRight"}` : "";
    await w.obj(`<</Type/Catalog/Pages ${tree} 0 R${lay}/ViewerPreferences<</Direction/${opts.rtl ? "R2L" : "L2R"}/PrintScaling/None/DisplayDocTitle true>>/Lang(ja)>>`, root);
    const d = new Date(), z = v => String(v).padStart(2, "0"), T = s => `<feff${utf16(s)}>`, now = `(D:${d.getUTCFullYear()}${z(d.getUTCMonth() + 1)}${z(d.getUTCDate())}${z(d.getUTCHours())}${z(d.getUTCMinutes())}${z(d.getUTCSeconds())}Z)`;
    const info = await w.obj(`<</Title${T(opts.title || "")}${opts.author ? `/Author${T(opts.author)}` : ""}/Creator(Folia)/Producer(Folia)/CreationDate${now}/ModDate${now}>>`);
    await w.end(root, info, [...crypto.getRandomValues(new Uint8Array(16))].map(v => v.toString(16).padStart(2, "0")).join(""));
    return { size: w.pos, pages: kids.length };
  }
  return { page, end };
}
/** 日本式のトンボ。長さ 9 mm・太さ 0.3 pt、すべての版に出る色で描く（atelia と同じ寸法） */
function marks(X, Y, W, H, b) {
  const a = Math.max(b, BLEED), L = 9, out = [], line = (x0, y0, x1, y1, x2, y2) => out.push(`${n4(X(x0))} ${n4(Y(y0))} m ${n4(X(x1))} ${n4(Y(y1))} l${x2 == null ? "" : ` ${n4(X(x2))} ${n4(Y(y2))} l`} S`);
  for (const [x, sx] of [[0, -1], [W, 1]]) for (const [y, sy] of [[0, -1], [H, 1]]) { line(x, y + sy * (a + L), x, y + sy * a, x + sx * (a + L), y + sy * a); line(x + sx * a, y + sy * (a + L), x + sx * a, y, x + sx * (a + L), y); }
  for (const [y, s] of [[0, -1], [H, 1]]) { line(W / 2, y + s * a, W / 2, y + s * (a + L)); line(W / 2 - L * 1.4, y + s * (a + L * .45), W / 2 + L * 1.4, y + s * (a + L * .45)); }
  for (const [x, s] of [[0, -1], [W, 1]]) { line(x + s * a, H / 2, x + s * (a + L), H / 2); line(x + s * (a + L * .45), H / 2 - L * 1.4, x + s * (a + L * .45), H / 2 + L * 1.4); }
  return `q /Reg CS 1 SCN .3 w 0 J 0 j\n${out.join("\n")}\nQ\n`;
}
