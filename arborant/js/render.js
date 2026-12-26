// 配置したものを、SVG と PDF にする。どれも layout.js の結果だけから作る
import { stack, arrowPath } from "./layout.js";
import { LATIN, JA, ZOOM, outline } from "./font.js";

export const esc = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const n2 = v => { const s = (Math.round(v * 100) / 100).toString(); return s === "-0" ? "0" : s; };

/* 文字のまま。書体ごとに区切り、上付き・下付きも含めて位置を数で書く。baseline-shift や dominant-baseline、1 字ずつの x の並びは、読めないアプリがある。
   代わりの書体で字幅が変わっても隣に重ならないように、はじめのまとまりは右端、終わりは左端、間と 1 つだけのときは中央を基準にする */
function textRuns(t, X, Y, st, fill) {
  const R = t.s.runs.filter(r => r.s.trim());
  return R.map((r, i) => {
    const s = r.s.trim(), a = r.s.length - r.s.trimStart().length, b = r.s.length - r.s.trimEnd().length, G = r.glyphs, x0 = a ? G[a]?.x || 0 : 0, x1 = b ? G[G.length - b]?.x ?? r.w : r.w, w = x1 - x0;
    const how = r.big || R.length === 1 || i && i < R.length - 1 ? "middle" : i ? "start" : "end", x = X + t.x + r.x + (how === "middle" ? (x0 + x1) / 2 : how === "end" ? x1 : x0), css = [LATIN[st.latin].css, JA[st.ja].css]; if (r.ja) css.reverse();
    return `<text x="${n2(x)}" y="${n2(Y + t.y + r.y - (r.big ? .17 * r.size / ZOOM : 0))}"${how === "start" ? "" : ` text-anchor="${how}"`} font-family="${esc(css[0].replace(/,[^,]*$/, "") + "," + css[1])}" font-size="${n2(r.big ? r.size / ZOOM : r.size)}"${r.b ? ' font-weight="700"' : ""}${r.i ? ' font-style="italic"' : ""}${!r.big && [...s].length > 1 ? ` textLength="${n2(w)}" lengthAdjust="spacingAndGlyphs"` : ""} fill="${fill}">${esc(s)}</text>`;
  }).join("");
}
/** 1 つの図の中身 */
export function figSvg(lay, X, Y, { text = false, ids = false } = {}) {
  const st = lay.st, id = v => ids && v ? ` data-id="${esc(v)}"` : ""; let s = `<g fill="none" stroke="${st.edge}" stroke-width="${n2(st.line)}" stroke-linecap="round" stroke-linejoin="round">`;
  for (const l of lay.lines) s += `<path${id(l.id)} d="M${l.pts.map(p => n2(X + p[0]) + " " + n2(Y + p[1])).join("L")}"/>`;
  for (const t of lay.tris) s += `<path d="M${t.pts.map(p => n2(X + p[0]) + " " + n2(Y + p[1])).join("L")}Z"/>`;
  s += "</g>";
  if (lay.arrows.length) {
    s += `<g fill="none" stroke="${st.arrow}" stroke-width="${n2(st.line)}" stroke-linecap="round" stroke-linejoin="round">`;
    for (const a of lay.arrows) { const p = arrowPath(a, X, Y); s += `<g${ids ? ` data-arrow="${esc(a.id)}"` : ""}>${ids ? `<path class="hit" d="${p.d}"/>` : ""}<path d="${p.d}"${a.dash ? ` stroke-dasharray="${n2(st.line * 4)} ${n2(st.line * 3.2)}"` : ""}/><path d="${p.head}"/></g>`; }
    s += "</g>";
  }
  for (const t of lay.texts) { if (!t.s.runs.length) continue; s += `<g${t.kind === "note" ? (ids ? ` data-arrow="${esc(t.id)}"` : "") : id(t.id)}>${text ? textRuns(t, X, Y, st, t.fill) : `<path fill="${t.fill}" d="${outline(t.s, X + t.x, Y + t.y)}"/>`}</g>`; }
  return s;
}
/** 書き出す SVG。text が真なら文字のまま、偽なら輪郭。desc には元の文字列を入れる */
export function toSvg(lays, { text = false, bg = "#ffffff", title = "", desc = "" } = {}) {
  const S = stack(lays), W = Math.ceil(S.w), H = Math.ceil(S.h);
  return { w: W, h: H, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">\n<title>${esc(title)}</title>\n<desc>${esc(desc)}</desc>\n${bg ? `<rect width="${W}" height="${H}" fill="${bg}"/>\n` : ""}${S.parts.map(p => `<g>${figSvg(p.lay, p.x, p.y, { text })}</g>`).join("\n")}\n</svg>\n` };
}

/* ---------- PDF（1.7）。使った字だけを埋め込むので、文字を選んでコピーできる ---------- */
const enc = new TextEncoder(), n4 = v => { const s = (Math.round(v * 1e4) / 1e4).toString(); return s.includes("e") ? "0" : s; };
const hex4 = v => v.toString(16).padStart(4, "0"), utf16 = s => { let r = ""; for (let i = 0; i < s.length; i++) r += hex4(s.charCodeAt(i)); return r; };
const deflate = async d => new Uint8Array(await new Response(new Blob([d]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer());
class Use {
  constructor(face, n) { this.face = face; this.name = "F" + n; this.sub = face.f.createSubset(); this.map = new Map([[0, 0]]); this.uni = new Map(); }
  cid(g, s) { let c = this.map.get(g.id); if (c == null) { this.map.set(g.id, c = this.sub.includeGlyph(g.id)); const u = g.codePoints?.length ? String.fromCodePoint(...g.codePoints) : [...s].find(q => this.face.f.glyphForCodePoint(q.codePointAt(0)).id === g.id); if (u) this.uni.set(c, u); } return c; }
}
/** pages = [{ lays, bg }]。1 つの要素が 1 ページになる */
export async function toPdf(pages, { title = "" } = {}) {
  const K = .75, out = [], off = [0]; let pos = 0; const put = d => { if (typeof d === "string") d = enc.encode(d); out.push(d); pos += d.length; };
  const ref = () => { off.push(0); return off.length - 1; }, obj = (body, id = ref()) => { off[id] = pos; put(`${id} 0 obj\n${body}\nendobj\n`); return id; };
  const flate = async (dict, data, id = ref()) => { const z = await deflate(typeof data === "string" ? enc.encode(data) : data); off[id] = pos; put(`${id} 0 obj\n<<${dict}/Filter/FlateDecode/Length ${z.length}>>\nstream\n`); put(z); put("\nendstream\nendobj\n"); return id; };
  put("%PDF-1.7\n"); put(Uint8Array.of(37, 0xe2, 0xe3, 0xcf, 0xd3, 10));
  const root = ref(), tree = ref(), fontRes = ref(), kids = [], uses = new Map(), rgb = (c, o) => [1, 3, 5].map(i => n4(parseInt(c.slice(i, i + 2), 16) / 255)).join(" ") + ` ${o}\n`;
  for (const { lays, bg } of pages) {
    const S = stack(lays), W = Math.ceil(S.w), H = Math.ceil(S.h); let s = `${K} 0 0 ${-K} 0 ${n4(H * K)} cm\n`; const P = (x, y) => n4(x) + " " + n4(y);
    if (bg) s += rgb(bg, "rg") + `0 0 ${W} ${H} re f\n`;
    for (const { lay, x: X, y: Y } of S.parts) {
      const st = lay.st; s += `1 J 1 j ${n4(st.line)} w\n${rgb(st.edge, "RG")}`;
      for (const l of lay.lines) s += l.pts.map((p, i) => P(X + p[0], Y + p[1]) + (i ? " l" : " m")).join(" ") + " S\n";
      for (const t of lay.tris) s += t.pts.map((p, i) => P(X + p[0], Y + p[1]) + (i ? " l" : " m")).join(" ") + " s\n";
      s += rgb(st.arrow, "RG");
      for (const a of lay.arrows) {
        if (a.dash) s += `[${n4(st.line * 4)} ${n4(st.line * 3.2)}] 0 d\n`;
        s += `${P(X + a.x1, Y + a.y1)} m ${P(X + a.x1, Y + a.yb)} l ${P(X + a.x1, Y + a.c)} ${P(X + a.x2, Y + a.c)} ${P(X + a.x2, Y + a.yb)} c ${P(X + a.x2, Y + a.y2)} l S\n`; if (a.dash) s += "[] 0 d\n";
        const k = a.head; for (const [x, y] of [[a.x2, a.y2], ...(a.both ? [[a.x1, a.y1]] : [])]) s += `${P(X + x - k, Y + y + k * 1.7)} m ${P(X + x, Y + y)} l ${P(X + x + k, Y + y + k * 1.7)} l S\n`;
      }
      for (const t of lay.texts) for (const r of t.s.runs) {
        if (!r.face || !r.glyphs.length) continue; let u = uses.get(r.key); if (!u) uses.set(r.key, u = new Use(r.face, uses.size));
        s += `BT /${u.name} ${n4(r.size)} Tf ${rgb(t.fill, "rg")}`;
        for (const { g, x, y } of r.glyphs) s += `1 0 ${n4(r.skew)} -1 ${P(X + t.x + r.x + x, Y + t.y + r.y + y)} Tm <${hex4(u.cid(g, r.s))}> Tj\n`;
        s += "ET\n";
      }
    }
    const c = await flate("", s); kids.push(obj(`<</Type/Page/Parent ${tree} 0 R/MediaBox[0 0 ${n4(W * K)} ${n4(H * K)}]/Resources<</Font ${fontRes} 0 R>>/Contents ${c} 0 R>>`));
  }
  const names = [];
  for (const u of uses.values()) {
    const f = u.face.f, k = 1000 / u.face.upem, R = v => Math.round(v * k), tag = [...u.name.slice(1).padStart(6, "0")].map(c => String.fromCharCode(65 + +c)).join(""), ps = tag + "+" + (f.postscriptName || "Font").replace(/[^\w-]/g, ""), bytes = u.sub.encode(), bb = f.bbox;
    const file = await flate(`/Length1 ${bytes.length}`, bytes), desc = obj(`<</Type/FontDescriptor/FontName/${ps}/Flags 4/FontBBox[${R(bb.minX)} ${R(bb.minY)} ${R(bb.maxX)} ${R(bb.maxY)}]/ItalicAngle ${n4(f.italicAngle || 0)}/Ascent ${R(f.ascent)}/Descent ${R(f.descent)}/CapHeight ${R(f.capHeight || f.ascent)}/StemV 80/FontFile2 ${file} 0 R>>`);
    const widths = [...u.map].sort((a, b) => a[1] - b[1]).map(([g, c]) => `${c}[${R(f.getGlyph(g).advanceWidth)}]`).join("");
    const cid = obj(`<</Type/Font/Subtype/CIDFontType2/BaseFont/${ps}/CIDSystemInfo<</Registry(Adobe)/Ordering(Identity)/Supplement 0>>/FontDescriptor ${desc} 0 R/DW 1000/W[${widths}]/CIDToGIDMap/Identity>>`);
    const rows = [...u.uni].sort((a, b) => a[0] - b[0]).map(([c, ch]) => `<${hex4(c)}> <${utf16(ch)}>`); let cm = "/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo <</Registry (Adobe) /Ordering (UCS) /Supplement 0>> def\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <ffff>\nendcodespacerange\n";
    for (let i = 0; i < rows.length; i += 100) { const q = rows.slice(i, i + 100); cm += `${q.length} beginbfchar\n${q.join("\n")}\nendbfchar\n`; }
    const tu = await flate("", cm + "endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend");
    names.push(`/${u.name} ${obj(`<</Type/Font/Subtype/Type0/BaseFont/${ps}/Encoding/Identity-H/DescendantFonts[${cid} 0 R]/ToUnicode ${tu} 0 R>>`)} 0 R`);
  }
  obj(`<<${names.join("")}>>`, fontRes); obj(`<</Type/Pages/Count ${kids.length}/Kids[${kids.map(k => k + " 0 R").join(" ")}]>>`, tree); obj(`<</Type/Catalog/Pages ${tree} 0 R>>`, root);
  const info = obj(`<</Title<feff${utf16(title)}>/Producer(Arborant)>>`), at = pos;
  put(`xref\n0 ${off.length}\n0000000000 65535 f \n` + off.slice(1).map(o => String(o).padStart(10, "0") + " 00000 n \n").join("") + `trailer\n<</Size ${off.length}/Root ${root} 0 R/Info ${info} 0 R>>\nstartxref\n${at}\n%%EOF\n`);
  return new Blob(out, { type: "application/pdf" });
}
