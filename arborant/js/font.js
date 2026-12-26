// 書体と文字組み。字の番号と位置をここで決め、画面・SVG・PNG・PDF のすべてが同じものを使う
import fontkit from "../vendor/fontkit/fontkit.mjs";
import { graphemes } from "./label.js";

/* 欧文と国際音声記号（どちらも音声記号の範囲をすべて持つ）と、和文。ない字はもう一方で補う。
   css は、文字のままの SVG で使う並び。同梱の書体がない所でも崩れにくいように、代わりの書体を続ける */
export const LATIN = {
  serif: { name: "Noto Serif", label: "セリフ", file: s => "NotoSerif-" + s, css: "'Noto Serif','Charis SIL','Doulos SIL','Times New Roman','DejaVu Serif',serif" },
  sans: { name: "Roboto", label: "サンセリフ", file: s => "Roboto-" + s, css: "Roboto,'Noto Sans','Segoe UI','Helvetica Neue',Arial,'DejaVu Sans',sans-serif" },
};
export const JA = {
  mincho: { name: "BIZ UDPMincho", label: "明朝", file: b => "BIZUDPMincho_" + (b ? "700Bold" : "400Regular"), css: "'BIZ UDPMincho','BIZ UDP明朝 Medium','Yu Mincho','Hiragino Mincho ProN','Noto Serif CJK JP','Noto Serif JP',serif" },
  gothic: { name: "BIZ UDPGothic", label: "ゴシック", file: b => "BIZUDPGothic_" + (b ? "700Bold" : "400Regular"), css: "'BIZ UDPGothic','BIZ UDPゴシック','Yu Gothic','Hiragino Kaku Gothic ProN','Noto Sans CJK JP','Noto Sans JP',sans-serif" },
};
const CJK = /[\u2E80-\u303F\u3040-\u30FF\u3100-\u33FF\u3400-\u9FFF\uF900-\uFAFF\uFE30-\uFE4F\uFF00-\uFFEF\u{20000}-\u{3FFFF}]/u;
export const SKEW = Math.tan(12 * Math.PI / 180); // 和文には斜体がないので、傾けて代える
export const ZOOM = 1.4;
const faces = new Map(), loading = new Map(), broken = new Set();

class Face {
  constructor(bytes, key) { this.f = fontkit.create(bytes); this.key = key; this.upem = this.f.unitsPerEm; this.paths = new Map(); this.runs = new Map(); }
  has(s) { for (const c of s) if (!this.f.hasGlyphForCodePoint(c.codePointAt(0)) && !/[\u200B-\u200D\uFE00-\uFE0F]/.test(c)) return false; return true; }
  layout(s) { let r = this.runs.get(s); if (!r) { if (this.runs.size > 4000) this.runs.clear(); this.runs.set(s, r = this.f.layout(s)); } return r; }
  cmds(g) { let p = this.paths.get(g.id); if (!p) this.paths.set(g.id, p = g.path.commands); return p; }
}
export const addFace = (key, bytes) => { const f = new Face(bytes, key); faces.set(key, f); return f; };
export const face = k => faces.get(k);
/** 書体を読む。読めなければ、もう一方の書体で補う */
export function loadFace(key) {
  if (faces.has(key) || broken.has(key)) return Promise.resolve();
  if (!loading.has(key)) loading.set(key, fetch(new URL(`../vendor/fonts/${key}.ttf`, import.meta.url)).then(async r => { if (!r.ok) throw new Error(r.status); addFace(key, new Uint8Array(await r.arrayBuffer())); }).catch(e => { console.warn("書体を読めませんでした", key, e); if (navigator.onLine) broken.add(key); }).finally(() => loading.delete(key)));
  return loading.get(key);
}

const latinKey = (st, b, i) => LATIN[st.latin].file(b && i ? "BoldItalic" : b ? "Bold" : i ? "Italic" : "Regular");
const jaKey = (st, b) => JA[st.ja].file(b);

/** 書式の付いた名前を組む。need（Set）には、まだ読んでいない書体を入れる
 *  戻り値 { w, asc, desc, runs: [{ face, key, ja, b, i, skew, size, x, y, w, s, glyphs: [{ g, x, y }] }], miss: [字] }。y は基準線から下が正 */
export function shape(ast, st, size = st.size, need = new Set(), base = {}) {
  const runs = [], miss = new Set();
  const text = (s, sz, y, x, f) => {
    let cur = null; const groups = [];
    for (const g of graphemes(s)) {
      const lk = latinKey(st, f.b, f.i), jk = jaKey(st, f.b), L = face(lk), J = face(jk), cjk = CJK.test(g); let ja = cjk;
      if (cjk) { if (!J) need.add(jk); else if (!J.has(g) && L?.has(g)) ja = false; }
      else { if (!L) need.add(lk); else if (!L.has(g)) { if (!J) { need.add(jk); ja = true; } else if (J.has(g)) ja = true; } }
      const F = ja ? J : L; if (F && !F.has(g) && !broken.has(ja ? lk : jk)) miss.add(g);
      const big = ja && g === "∅"; // 和文の書体の ∅ は小さいので、大文字の高さにそろえる
      if (!cur || cur.ja !== ja || cur.big || big) groups.push(cur = { ja, big, s: "", key: ja ? jk : lk }); cur.s += g;
    }
    const sz0 = sz;
    for (const q of groups) {
      const sz = q.big ? sz0 * ZOOM : sz0;
      const F = face(q.key), run = { face: F, key: q.key, ja: q.ja, b: !!f.b, i: !!f.i, skew: q.ja && f.i ? SKEW : 0, size: sz, x, y: y + (q.big ? .17 * sz0 : 0), big: q.big, s: q.s, glyphs: [], w: 0 };
      if (F) { const r = F.layout(q.s), k = sz / F.upem; let a = 0; r.glyphs.forEach((g, n) => { const p = r.positions[n]; run.glyphs.push({ g, x: (a + p.xOffset) * k, y: -p.yOffset * k }); a += p.xAdvance; }); run.w = a * k; }
      else run.w = graphemes(q.s).length * sz * (q.ja ? 1 : .55); // 読み込むまでの仮の幅
      runs.push(run); x += run.w;
    }
    return x;
  };
  const list = (L, sz, y, x, f) => {
    for (let n = 0; n < L.length; n++) {
      const q = L[n];
      if ("x" in q) x = text(q.x, sz, y, x, f);
      else if (q.st) x = list(q.c, sz, y, x, { ...f, [q.st]: true });
      else {
        const put = o => list(o.c, sz * .68, y + (o.sc > 0 ? -.4 : .2) * sz, x + sz * .02, f), r = L[n + 1]; let e = put(q);
        if (r?.sc === -q.sc) { e = Math.max(e, put(r)); n++; } // 上と下が続いたら、縦に重ねる
        x = e + sz * .02;
      }
    }
    return x;
  };
  const w = list(ast, size, 0, 0, base); let asc = size * .92, desc = size * .34;
  for (const r of runs) {
    asc = Math.max(asc, -r.y + r.size * .84); desc = Math.max(desc, r.y + r.size * .24);
    if (r.face) for (const { g, y } of r.glyphs) { const b = g.bbox, k = r.size / r.face.upem; if (b && isFinite(b.maxY) && isFinite(b.minY)) { asc = Math.max(asc, b.maxY * k - y - r.y + 1); desc = Math.max(desc, -b.minY * k + y + r.y + 1); } }
  }
  return { w, asc, desc, runs, miss: [...miss] };
}
const n2 = v => { const s = (Math.round(v * 100) / 100).toString(); return s === "-0" ? "0" : s; };
/** 組んだ文字の輪郭（SVG のパス）。ox, oy は基準線の左端 */
export function outline(sh, ox = 0, oy = 0) {
  let d = "";
  for (const r of sh.runs) {
    if (!r.face) continue; const k = r.size / r.face.upem;
    for (const { g, x, y } of r.glyphs) {
      const X = ox + r.x + x, Y = oy + r.y + y;
      for (const { command: c, args: a } of r.face.cmds(g)) {
        if (c === "closePath") { d += "Z"; continue; }
        d += { moveTo: "M", lineTo: "L", quadraticCurveTo: "Q", bezierCurveTo: "C" }[c];
        for (let i = 0; i < a.length; i += 2) d += (i ? " " : "") + n2(X + (a[i] + a[i + 1] * r.skew) * k) + " " + n2(Y - a[i + 1] * k);
      }
    }
  }
  return d;
}
