// 文字組み。字の番号と位置をここで決め、画面と PDF の両方がそのまま使う（ブラウザの文字組みには頼らない）
import fontkit from "../vendor/fontkit/fontkit.mjs";
import { PT } from "./geom.js";

/** 同梱の書体 */
export const FONTS = {
  zenmin: { name: "Zen Old Mincho", w: { 400: "ZenOldMincho_400Regular", 700: "ZenOldMincho_700Bold" } },
  zengo: { name: "Zen Kaku Gothic New", w: { 300: "ZenKakuGothicNew_300Light", 500: "ZenKakuGothicNew_500Medium" } },
  bizmin: { name: "BIZ UDP明朝", w: { 400: "BIZUDPMincho_400Regular", 700: "BIZUDPMincho_700Bold" } },
  bizgo: { name: "BIZ UDPゴシック", w: { 400: "BIZUDPGothic_400Regular", 700: "BIZUDPGothic_700Bold" } },
};
/** 書体にその太さがなければ、近いほう（細いか太いか）に寄せる */
export function weightOf(font, w) { const L = FONTS[font] && Object.keys(FONTS[font].w).map(Number); return !L ? 400 : L.includes(+w) ? +w : (+w >= 500 ? L.at(-1) : L[0]); }
export const faceKey = (font, w) => FONTS[font] ? font + ":" + weightOf(font, w) : font;
export const faceFile = key => { const [f, w] = key.split(":"); return FONTS[f]?.w[w] ? new URL(`../vendor/fonts/${FONTS[f].w[w]}.ttf`, import.meta.url).href : null; };

/* ---------- 書体 ---------- */
/* 日本語入力でよく出るのに、書体にないことのある字。同じ形の字で出す */
const ALIAS = { "～": "〜", "―": "—", "－": "−", "‑": "‐", "〜": "～", "—": "―", "−": "－", "￥": "¥", "·": "・" };
/* 縦書きで 90° 回す字。書体に縦書き用の字形（vert）がないときだけ使う */
const ROT = "「」『』（）〔〕［］｛｝〈〉《》【】〘〙〚〛〝〟＜＞ー～〜…‥―—–‐−－＝：；｜→←↑↓";
const SHIFT = "、。，．", SMALL = "ぁぃぅぇぉっゃゅょゎゕゖァィゥェォッャュョヮヵヶ";

export class Face {
  constructor(bytes, key) {
    const f = this.f = fontkit.create(bytes); this.key = key; this.upem = f.unitsPerEm;
    if (!f.getGlyph || !f["OS/2"] || f.fonts) throw new Error("読めない形式の書体です");
    this.h = new Map(); this.v = new Map(); this.m = new Map(); this.vm = new Map(); this.p = new Map();
    const o = f["OS/2"]; this.mid = ((o.typoAscender ?? .88 * this.upem) + (o.typoDescender ?? -.12 * this.upem)) / 2; // 字の枠の中心の高さ
    this.top = o.typoAscender ?? .88 * this.upem; this.vert = f.availableFeatures.includes("vert");
  }
  has(ch) { return this.f.hasGlyphForCodePoint(ch.codePointAt(0)); }
  /** 横書きの字の番号。なければ同じ形の字、それもなければ 0 */
  gid(ch) {
    let g = this.h.get(ch); if (g != null) return g;
    const c = this.has(ch) ? ch : ALIAS[ch] && this.has(ALIAS[ch]) ? ALIAS[ch] : null;
    g = c ? this.f.glyphForCodePoint(c.codePointAt(0)).id : 0; this.h.set(ch, g); return g;
  }
  /** 縦書きの字。{ g, how }。how は up（そのまま）・rot（回す）・shift（右上へ寄せる） */
  vgid(ch) {
    let r = this.v.get(ch); if (r) return r;
    const g0 = this.gid(ch), c = this.has(ch) ? ch : ALIAS[ch] || ch; let g = g0;
    if (g0 && this.vert) g = this.f.layout(c, { vert: true }).glyphs[0]?.id ?? g0;
    r = g !== g0 ? { g, how: "up" } : { g: g0, how: ROT.includes(ch) ? "rot" : !this.vert && (SHIFT.includes(ch) || SMALL.includes(ch)) ? "shift" : "up" };
    this.v.set(ch, r); return r;
  }
  adv(g) { let a = this.m.get(g); if (a == null) this.m.set(g, a = this.f.getGlyph(g).advanceWidth); return a; }
  /** 縦の送りと、原点（左下の基準点）から字の枠の上端までの高さ */
  vmet(g) {
    let r = this.vm.get(g); if (r) return r;
    const f = this.f, gl = f.getGlyph(g), b = gl.bbox, top = Number.isFinite(b.maxY) ? b.maxY : 0;
    if (f.vmtx && f.vhea) {
      const N = f.vhea.numberOfMetrics, m = f.vmtx.metrics.get(Math.min(g, N - 1)), tsb = g < N ? m.bearing : f.vmtx.bearings.get(g - N);
      r = { adv: m.advance, org: f.VORG ? (f.VORG.metrics.find(q => q.glyphIndex === g)?.vertOriginY ?? f.VORG.defaultVertOriginY) : tsb + top };
      if (!top && !b.minY) r.org = this.top;
    } else r = { adv: this.upem, org: this.top };
    this.vm.set(g, r); return r;
  }
  /** 字の形（SVG のパス。単位は upem、上向きが正） */
  path(g) { let p = this.p.get(g); if (p == null) this.p.set(g, p = g ? this.f.getGlyph(g).path.toSVG() : this.box()); return p; }
  box() { const u = this.upem, a = .08 * u, b = .92 * u, y0 = this.mid - .42 * u, y1 = this.mid + .42 * u, t = .04 * u; return `M${a} ${y0}L${a} ${y1}L${b} ${y1}L${b} ${y0}ZM${a + t} ${y0 + t}L${b - t} ${y0 + t}L${b - t} ${y1 - t}L${a + t} ${y1 - t}Z`; }
}
/** 埋め込んでよい書体か。だめなら理由を返す（OpenType の OS/2 表の fsType） */
export function embedReason(bytes) {
  const d = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), tag = d.getUint32(0);
  if (tag === 0x74746366) return "書体が複数入ったファイル（TTC）は使えません。TTF か OTF を選んでください";
  if (tag === 0x774f4646 || tag === 0x774f4632) return "WOFF・WOFF2 は使えません。TTF か OTF を選んでください";
  if (![0x00010000, 0x4f54544f, 0x74727565].includes(tag)) return "書体のファイルではありません";
  let os2 = -1, n = d.getUint16(4);
  for (let i = 0; i < n; i++) { const t = d.getUint32(12 + i * 16); if (t === 0x4f532f32) os2 = d.getUint32(20 + i * 16); if (t === 0x66766172) return "太さなどを変えられる書体（可変フォント）は使えません"; }
  if (os2 < 0) return "埋め込みの許可が書かれていないため使えません";
  const fs = d.getUint16(os2 + 8);
  if ((fs & 0xf) === 2) return "PDF への埋め込みが禁じられています";
  if (fs & 0x100) return "使った字だけの埋め込みが禁じられています";
  if (fs & 0x200) return "輪郭の埋め込みが許されていません";
  return "";
}

/* ---------- 折り返し ---------- */
const NO_START = "、。，．・：；？！ー」』）】〕〉》］｝〙〛〟”’ゝゞヽヾ々〻‐–〜～ぁぃぅぇぉっゃゅょゎゕゖァィゥェォッャュョヮヵヶ,.;:!?)]}%‰℃";
const NO_END = "「『（【〔〈《［｛〘〚〝“‘([{";
const PAIR = "…‥―—";
const LATIN = /[\u0021-\u024F‘’“”]/;
const isLat = c => LATIN.test(c);
/** a と b の間で行を分けてよいか */
function canBreak(a, b) {
  const x = a.s.at(-1), y = b.s[0];
  if (y === " " || NO_START.includes(y) && !(b.lat && a.s === " ")) return false;
  if (NO_END.includes(x)) return false;
  if (x === " ") return true;
  if (PAIR.includes(x) && x === y) return false;
  if (/[０-９]/.test(x) && /[０-９]/.test(y)) return false;
  if (a.lat && b.lat) return x === "-" && !/\d/.test(y);
  return true;
}
/** 1 段落を、字のまとまり（縦中横は 2 字で 1 つ）に分ける。len は書体の単位での送り */
function unitsOf(str, face, vert) {
  const out = [], push = (s, kind, g, len, lat) => out.push({ s, kind, g, len, lat });
  for (const run of str.match(/[\u0021-\u024F‘’“”]+|[\s\S]/gu) || []) {
    if (/[\uFE00-\uFE0F\u200B-\u200D\uFEFF]|[\u{E0100}-\u{E01EF}]/u.test(run)) continue; // 異体字の指定などは読み飛ばす
    if (!vert) { for (const c of run) { const g = face.gid(c); push(c, "h", g, face.adv(g), isLat(c)); } continue; }
    if (isLat(run)) {
      if (/^\d{2}$|^[!?]{2}$/.test(run)) { const g = [...run].map(c => face.gid(c)); push(run, "tcy", g, face.upem); }
      else if (/^[\d!?]$/.test(run)) push(run, "tcy", [face.gid(run)], face.upem);
      else for (const c of run) { const g = face.gid(c); push(c, "rot", g, face.adv(g), true); }
    } else if (run === " ") { const g = face.gid(" "); push(" ", "rot", g, face.adv(g), true); }
    else { const { g, how } = face.vgid(run); push(run, how, g, how === "rot" ? face.adv(g) : face.vmet(g).adv); }
  }
  return out;
}
/**
 * 文字を枠の中に並べる。boxW・boxH は mm。
 * 戻り値 { glyphs: [{ g, ch, x, y, r, sx }], n: 行数, lh, over, lines: [{ x, y, w, h }], len: いちばん長い行, miss }
 *   x・y は字の原点（mm、下向きが正）。r = 1 は右に 90° 倒す。sx は横の縮み
 */
export function layoutText(t, boxW, boxH, face) {
  const sz = t.size * PT, k = sz / face.upem, tr = Math.round((t.track || 0) * face.upem / 1000), lh = sz * t.lead / 100, vert = !!t.vert;
  const L = vert ? boxH : boxW, D = vert ? boxW : boxH, max = L === Infinity ? Infinity : Math.floor(L / k + 1e-6) + tr, rows = [], miss = new Set();
  for (const para of (t.text || "").replace(/\r\n?/g, "\n").replace(/\t/g, "　").split("\n")) {
    const U = unitsOf(para, face, vert); let a = 0;
    for (const u of U) if ([].concat(u.g).includes(0)) for (const c of u.s) if (!face.gid(c)) miss.add(c);
    if (!U.length) rows.push({ u: [], len: 0, last: true });
    while (a < U.length) {
      let len = 0, j = a;
      while (j < U.length && (len + U[j].len + tr <= max || U[j].s === " ")) len += U[j++].len + tr;
      if (j < U.length) { let b = j; while (b > a && !(b > a && canBreak(U[b - 1], U[b]))) b--; j = b > a ? b : Math.max(j, a + 1); }
      let e = j; while (e > a && U[e - 1].s === " ") e--;
      const u = U.slice(a, e); rows.push({ u, len: u.reduce((s, q) => s + q.len + tr, 0) - (u.length ? tr : 0), last: j >= U.length });
      a = j;
    }
  }
  const fit = D === Infinity ? rows.length : Math.max(0, Math.floor(D / lh + 1e-3)), shown = rows.slice(0, fit), glyphs = [], lines = [];
  const Lu = L === Infinity ? Math.max(0, ...rows.map(r => r.len)) : L / k;
  shown.forEach((row, i) => {
    const free = Lu - row.len, gaps = row.u.map((u, q) => q && !(row.u[q - 1].lat && u.lat && u.s !== " " && row.u[q - 1].s !== " ") ? 1 : 0), ng = gaps.reduce((s, v) => s + v, 0);
    const just = t.align === "justify" && !row.last && ng && free > 0 ? free / ng : 0;
    let p = t.align === "center" ? free / 2 : t.align === "end" ? free : 0; const p0 = p;
    /* 行の中心。横書きは上から、縦書きは右から */
    const mid = vert ? boxW - lh * (i + .5) : lh * (i + .5);
    for (const [q, u] of row.u.entries()) {
      if (gaps[q]) p += just;
      if (!/^[\s　]+$/.test(u.s)) {
        const put = (g, ch, x, y, r = 0, sx = 1) => glyphs.push({ g, ch, x, y, r, sx });
        if (u.kind === "h") put(u.g, u.s, p * k, mid + face.mid * k);
        else if (u.kind === "rot") put(u.g, u.s, mid - face.mid * k, p * k, 1);
        else if (u.kind === "tcy") {
          const w = u.g.reduce((s, g) => s + face.adv(g), 0), sx = Math.min(1, face.upem / w); let x = mid - w * sx * k / 2;
          u.g.forEach((g, z) => { put(g, u.s[z], x, (p + face.upem / 2 + face.mid) * k, 0, sx); x += face.adv(g) * sx * k; });
        } else {
          const s = u.kind === "shift" ? (SHIFT.includes(u.s) ? .6 : .1) * sz : 0;
          put(u.g, u.s, mid - face.adv(u.g) * k / 2 + s, (p + face.vmet(u.g).org) * k - s);
        }
      }
      p += u.len + tr;
    }
    if (row.u.length) lines.push(vert ? { x: mid - sz / 2, y: p0 * k, w: sz, h: (p - tr - p0) * k } : { x: p0 * k, y: mid - sz / 2, w: (p - tr - p0) * k, h: sz });
  });
  return { glyphs, n: rows.length, shown: shown.length, lh, sz, over: rows.length > shown.length, lines, len: Math.max(0, ...rows.map(r => r.len)) * k, rows: shown.map(r => r.u.map(u => u.s).join("")), miss: [...miss] };
}
