"use strict";
/* 作品のデータ、履歴、図形の計算、文字の折り返し。
   要素は書き換えず、必ず作り直す。だから履歴は配列の参照を持つだけでよい */

const INK = "#16181d", PAPER = "#f4f5f7";
const NOTE_COLORS = ["#f4dd8c", "#efbdb2", "#b3d3e0", "#bfd8b2", "#cfc4e2", "#f7f7f5"];
const TYPE_NAME = { image: "画像", note: "付箋", text: "テキスト", shape: "図形", arrow: "矢印", pen: "ペン", frame: "フレーム" };
const KIND_NAME = { rect: "四角", ellipse: "楕円", diamond: "ひし形", triangle: "三角" };
const FONT_NAME = { sans: "ゴシック", serif: "明朝", mono: "等幅" };
const FONTS = {
  sans: '"Zen Kaku Gothic New","Hiragino Kaku Gothic ProN","Yu Gothic",sans-serif',
  serif: '"Hiragino Mincho ProN","Yu Mincho","Noto Serif JP",serif',
  mono: 'Consolas,"SFMono-Regular",Menlo,"MS Gothic",monospace'
};
const LH = 1.5, NOTE_PAD = 14, SHAPE_PAD = 12, HIST_MAX = 200;

/* 画面の状態。作品には保存しない */
const app = { focus: false, grayView: false, editing: null, tool: "select" };
let doc = null;                         // 開いている作品 { id, name, bg, els, view, colors, created }
let sel = new Set();
const view = { x: 0, y: 0, z: 1 };      // 画面左上のキャンバス座標と倍率

/* ---------- 知らせ ---------- */
const subs = [];
const onChange = f => subs.push(f);
const emit = kind => subs.forEach(f => f(kind));   // els / commit / sel / doc / view

/* ---------- 参照 ---------- */
let mapFor = null, idMap = new Map(), geoMap = new Map();
function els() { return doc ? doc.els : []; }
function byId(id) {
  if (mapFor !== doc.els) { mapFor = doc.els; idMap = new Map(mapFor.map(e => [e.id, e])); geoMap = new Map(); }
  return idMap.get(id);
}
const selected = () => els().filter(e => sel.has(e.id));

/* ---------- 変更と履歴 ---------- */
let hist = [], hi = -1;
function setEls(a) { doc.els = a; emit("els"); }
/* ids の要素に f（オブジェクトか関数）を当てる。まだ履歴には入らない */
function patch(ids, f) {
  const s = ids instanceof Set ? ids : new Set(ids);
  setEls(els().map(e => { if (!s.has(e.id)) return e; const p = typeof f === "function" ? f(e) : f; return p ? { ...e, ...p } : e; }));
}
function resetHistory() { hist = [{ label: "開く", els: doc.els, bg: doc.bg }]; hi = 0; }
const dirty = () => hist[hi] && (hist[hi].els !== doc.els || hist[hi].bg !== doc.bg);
function commit(label) {
  if (!dirty()) return;
  hist.length = hi + 1; hist.push({ label, els: doc.els, bg: doc.bg });
  if (hist.length > HIST_MAX) hist.shift(); hi = hist.length - 1; emit("commit");
}
function revert() { restore(hist[hi]); }
function restore(h) { doc.els = h.els; doc.bg = h.bg; const ids = new Set(doc.els.map(e => e.id)); sel = new Set([...sel].filter(i => ids.has(i))); emit("els"); emit("sel"); }
const canUndo = () => hi > 0, canRedo = () => hi < hist.length - 1;
function undo() { if (dirty()) revert(); if (canUndo()) { hi--; restore(hist[hi]); emit("commit"); } }
function redo() { if (canRedo()) { hi++; restore(hist[hi]); emit("commit"); } }
function select(ids) { sel = new Set(ids); emit("sel"); }

function addEls(list, label) {
  const fr = list.filter(e => e.type === "frame"), ot = list.filter(e => e.type !== "frame");
  setEls([...fr, ...els(), ...ot]); if (label) commit(label);
}
function removeEls(ids) {
  const s = new Set(ids);
  /* つながっていた矢印は残し、端をその場に固定する */
  const next = els().filter(e => !s.has(e.id)).map(e => {
    if (e.type !== "arrow" || !(s.has(e.a.id) || s.has(e.b.id))) return e;
    const g = arrowGeo(e);
    return { ...e, a: s.has(e.a.id) ? { x: g.p0.x, y: g.p0.y } : e.a, b: s.has(e.b.id) ? { x: g.p1.x, y: g.p1.y } : e.b };
  });
  setEls(next); select([...sel].filter(i => !s.has(i)));
}

/* ---------- 新しい要素 ---------- */
const base = (type, x, y, w, h) => ({ id: uid(), type, x, y, w, h, rot: 0, op: 1, lock: false, hide: false, name: "" });
/* 背景の明るさに合わせた、読める色。作った後は変わらない */
const autoInk = () => luma(doc.bg) > 0.45 ? INK : PAPER;

/* 作品ファイルから来た値を確かめる。知らないものは捨てる */
function cleanEl(r) {
  if (!r || typeof r !== "object" || !TYPE_NAME[r.type]) return null;
  const n = (v, d, a = -1e7, b = 1e7) => typeof v === "number" && isFinite(v) ? clamp(v, a, b) : d;
  const c = (v, d, none) => typeof v === "string" && isColor(v) && (none || v !== "none") ? v : d;
  const o = (v, list, d) => list.includes(v) ? v : d, t = v => typeof v === "string" ? v.slice(0, 20000) : "";
  const e = { id: typeof r.id === "string" && r.id ? r.id.slice(0, 40) : uid(), type: r.type, x: n(r.x, 0), y: n(r.y, 0), w: n(r.w, 100, 0.01), h: n(r.h, 100, 0.01), rot: n(r.rot, 0) % 360, op: n(r.op, 1, 0, 1), lock: !!r.lock, hide: !!r.hide, name: t(r.name).slice(0, 200) };
  const txt = () => ({ text: t(r.text), color: c(r.color, INK), fs: n(r.fs, 18, 1, 2000), bold: !!r.bold, align: o(r.align, ["left", "center", "right"], "left"), font: o(r.font, Object.keys(FONTS), "sans") });
  switch (r.type) {
    case "image": if (typeof r.asset !== "string") return null; return { ...e, asset: r.asset, fx: !!r.fx, fy: !!r.fy, gray: !!r.gray, bri: n(r.bri, 0, -100, 100), con: n(r.con, 0, -100, 100) };
    case "note": return { ...e, ...txt(), fill: c(r.fill, NOTE_COLORS[0], true) };
    case "text": return { ...e, ...txt(), auto: r.auto !== false };
    case "shape": return { ...e, ...txt(), kind: o(r.kind, Object.keys(KIND_NAME), "rect"), fill: c(r.fill, "none", true), stroke: c(r.stroke, INK, true), sw: n(r.sw, 2, 0, 200), dash: !!r.dash };
    case "arrow": {
      const end = p => { p = p || {}; return typeof p.id === "string" ? { id: p.id, ...(o(p.side, ["n", "e", "s", "w"], null) ? { side: p.side } : {}) } : { x: n(p.x, 0), y: n(p.y, 0) }; };
      return { ...e, ...txt(), a: end(r.a), b: end(r.b), stroke: c(r.stroke, INK), sw: n(r.sw, 2, 0.1, 200), dash: !!r.dash, route: o(r.route, ["straight", "elbow", "curve"], "straight"), ha: !!r.ha, hb: !!r.hb };
    }
    case "pen": {
      if (!Array.isArray(r.pts)) return null; const p = r.pts.slice(0, 200000).filter(v => typeof v === "number" && isFinite(v)); if (p.length < 2) return null; if (p.length % 2) p.pop();
      return { ...e, pts: p, bw: n(r.bw, 1, 0.01), bh: n(r.bh, 1, 0.01), stroke: c(r.stroke, INK), sw: n(r.sw, 4, 0.1, 500) };
    }
    case "frame": return { ...e, rot: 0, fill: c(r.fill, "none", true) };
  }
}
/* 要素の並び全体を整える。同じ id は振り直し、つながる先のない矢印は捨てずに端を固定する */
function cleanEls(list) {
  const seen = new Set(), out = [];
  for (const r of Array.isArray(list) ? list : []) { const e = cleanEl(r); if (!e) continue; if (seen.has(e.id)) e.id = uid(); seen.add(e.id); out.push(e); }
  const ok = new Set(out.filter(e => e.type !== "arrow").map(e => e.id));
  for (const e of out) if (e.type === "arrow") for (const k of ["a", "b"]) if (e[k].id && !ok.has(e[k].id)) e[k] = { x: e.x + (k === "b" ? 100 : 0), y: e.y };
  return [...out.filter(e => e.type === "frame"), ...out.filter(e => e.type !== "frame")];
}

/* ---------- 座標 ---------- */
const rad = d => d * Math.PI / 180;
function rotPt(p, c, deg) { if (!deg) return { x: p.x, y: p.y }; const a = rad(deg), s = Math.sin(a), k = Math.cos(a), x = p.x - c.x, y = p.y - c.y; return { x: c.x + x * k - y * s, y: c.y + x * s + y * k }; }
const center = e => ({ x: e.x + e.w / 2, y: e.y + e.h / 2 });
const toWorld = (e, u, v) => rotPt({ x: e.x + e.w * u, y: e.y + e.h * v }, center(e), e.rot);
const toLocal = (e, p) => rotPt(p, center(e), -e.rot);
/* (u, v) の点を動かさずに大きさを変える */
function resizeAt(e, w, h, u, v) {
  const p = toWorld(e, u, v), n = { ...e, w, h }, q = toWorld(n, u, v);
  return { w, h, x: e.x + p.x - q.x, y: e.y + p.y - q.y };
}
const rectOf = (a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) });
const overlap = (a, b) => a.x <= b.x + b.w && a.x + a.w >= b.x && a.y <= b.y + b.h && a.y + a.h >= b.y;
const grow = (r, d) => ({ x: r.x - d, y: r.y - d, w: r.w + d * 2, h: r.h + d * 2 });
const inRect = (p, r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
function boxOfPts(pts) { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const p of pts) { a = Math.min(a, p.x); b = Math.min(b, p.y); c = Math.max(c, p.x); d = Math.max(d, p.y); } return { x: a, y: b, w: c - a, h: d - b }; }
function union(rs) { return rs.length ? boxOfPts(rs.flatMap(r => [{ x: r.x, y: r.y }, { x: r.x + r.w, y: r.y + r.h }])) : null; }

const bCache = new WeakMap();
function bounds(e) {
  if (e.type === "arrow") return arrowGeo(e).box;
  if (!e.rot) return e;
  let b = bCache.get(e); if (!b) bCache.set(e, b = boxOfPts([toWorld(e, 0, 0), toWorld(e, 1, 0), toWorld(e, 1, 1), toWorld(e, 0, 1)])); return b;
}
/* 線の太さや矢じりも含む、描かれる範囲 */
function drawBounds(e) {
  if (e.type === "arrow") {
    let b = grow(bounds(e), headLen(e) + e.sw);
    if (e.text) { const l = layout(e), m = arrowGeo(e).mid; b = union([b, { x: m.x - l.w / 2 - 6, y: m.y - l.h / 2, w: l.w + 12, h: l.h }]); } return b;
  }
  const b = bounds(e); return e.type === "pen" || e.type === "shape" ? grow(b, e.sw / 2 + 1) : b;
}
const boundsOf = list => union(list.map(bounds));
const drawBoundsOf = list => union(list.map(drawBounds));

/* フレームの中身：中心が枠の中にあるもの */
function childrenOf(f) { return els().filter(e => { if (e.id === f.id || e.type === "frame" && e.w * e.h >= f.w * f.h) return false; const b = bounds(e); return inRect({ x: b.x + b.w / 2, y: b.y + b.h / 2 }, f); }); }
function withChildren(list) { const s = new Set(list.map(e => e.id)); for (const e of list) if (e.type === "frame") for (const c of childrenOf(e)) s.add(c.id); return els().filter(e => s.has(e.id)); }
const frames = () => els().filter(e => e.type === "frame" && !e.hide).sort((a, b) => Math.abs(a.y - b.y) > Math.min(a.h, b.h) / 2 ? a.y - b.y : a.x - b.x);

const moved = (e, dx, dy) => e.type === "arrow"
  ? { a: e.a.id ? e.a : { x: e.a.x + dx, y: e.a.y + dy }, b: e.b.id ? e.b : { x: e.b.x + dx, y: e.b.y + dy } }
  : { x: e.x + dx, y: e.y + dy };

/* ---------- 図形の輪郭（要素の左上からの座標、回転前） ---------- */
function outline(e) {
  const { w, h } = e, k = e.type === "shape" ? e.kind : "rect";
  if (k === "diamond") return [[w / 2, 0], [w, h / 2], [w / 2, h], [0, h / 2]];
  if (k === "triangle") return [[w / 2, 0], [w, h], [0, h]];
  if (k === "ellipse") return Array.from({ length: 48 }, (_, i) => { const a = i / 48 * Math.PI * 2; return [w / 2 + w / 2 * Math.cos(a), h / 2 + h / 2 * Math.sin(a)]; });
  return [[0, 0], [w, 0], [w, h], [0, h]];
}
function inPoly(p, poly) { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if (yi > p.y !== yj > p.y && p.x < (xj - xi) * (p.y - yi) / (yj - yi) + xi) c = !c; } return c; }
function segDist(p, a, b) { const dx = b.x - a.x, dy = b.y - a.y, t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1); return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t); }
function lineDist(p, pts) { let d = Infinity; if (pts.length === 1) return Math.hypot(p.x - pts[0].x, p.y - pts[0].y); for (let i = 1; i < pts.length; i++) d = Math.min(d, segDist(p, pts[i - 1], pts[i])); return d; }

/* ---------- 矢印 ---------- */
const SIDES = { n: [.5, 0, 0, -1], e: [1, .5, 1, 0], s: [.5, 1, 0, 1], w: [0, .5, -1, 0] };
function sidePt(e, s) {
  let [u, v, dx, dy] = SIDES[s]; if (e.type === "shape" && e.kind === "triangle") { if (s === "e") u = .75; if (s === "w") u = .25; }
  const p = toWorld(e, u, v), d = rotPt({ x: dx, y: dy }, { x: 0, y: 0 }, e.rot);
  return { ...p, d: Math.abs(d.x) >= Math.abs(d.y) ? { x: Math.sign(d.x), y: 0 } : { x: 0, y: Math.sign(d.y) } };
}
/* 中心から to へ向かう線が、輪郭と交わる点 */
function exitPt(e, to) {
  const l = toLocal(e, to), cx = e.w / 2, cy = e.h / 2, dx = l.x - e.x - cx, dy = l.y - e.y - cy;
  if (!dx && !dy) return toWorld(e, .5, 0);
  let best = 0; const o = outline(e);
  for (let i = 0, j = o.length - 1; i < o.length; j = i++) {
    const [ax, ay] = o[j], ex = o[i][0] - ax, ey = o[i][1] - ay, den = dx * ey - dy * ex; if (Math.abs(den) < 1e-9) continue;
    const t = ((ax - cx) * ey - (ay - cy) * ex) / den, s = ((ax - cx) * dy - (ay - cy) * dx) / den;
    if (t > best && s >= -1e-6 && s <= 1 + 1e-6) best = t;
  }
  return toWorld(e, (cx + dx * best) / e.w, (cy + dy * best) / e.h);
}
function autoSide(e, to) { const l = toLocal(e, to), dx = (l.x - e.x - e.w / 2) / e.w, dy = (l.y - e.y - e.h / 2) / e.h; return Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? "e" : "w") : (dy >= 0 ? "s" : "n"); }
function elbow(p, d, q, f) {
  const S = 20, a = { x: p.x + d.x * S, y: p.y + d.y * S }, b = { x: q.x + f.x * S, y: q.y + f.y * S };
  if (d.y && !f.y) return elbow(q, f, p, d).reverse();
  if (d.y) { const t = v => ({ x: v.y, y: v.x }); return elbow(t(p), t(d), t(q), t(f)).map(t); }
  if (f.x) {
    if (d.x === f.x) { const x = d.x > 0 ? Math.max(a.x, b.x) : Math.min(a.x, b.x); return [p, { x, y: p.y }, { x, y: q.y }, q]; }
    if ((q.x - p.x) * d.x > 0) { const x = (p.x + q.x) / 2; return [p, { x, y: p.y }, { x, y: q.y }, q]; }
    const y = (p.y + q.y) / 2; return [p, a, { x: a.x, y }, { x: b.x, y }, b, q];
  }
  if ((q.x - p.x) * d.x > 0 && (p.y - q.y) * f.y > 0) return [p, { x: q.x, y: p.y }, q];
  return [p, a, { x: a.x, y: b.y }, b, q];
}
function arrowGeo(e) {
  byId(""); let g = geoMap.get(e); if (g) return g;   // byId("") で、要素が変わっていれば控えを捨てる
  const A = e.a.id && byId(e.a.id), B = e.b.id && byId(e.b.id);
  const rough = (el, end) => el ? end.side ? sidePt(el, end.side) : center(el) : { x: end.x || 0, y: end.y || 0 };
  const ra = rough(A, e.a), rb = rough(B, e.b);
  const fix = (el, end, own, to) => !el ? { ...own } : end.side ? sidePt(el, end.side) : e.route === "straight" ? exitPt(el, to) : sidePt(el, autoSide(el, to));
  const p0 = fix(A, e.a, ra, rb), p1 = fix(B, e.b, rb, ra);
  const dir = (p, q) => Math.abs(q.x - p.x) >= Math.abs(q.y - p.y) ? { x: Math.sign(q.x - p.x) || 1, y: 0 } : { x: 0, y: Math.sign(q.y - p.y) };
  let pts;
  if (e.route === "straight") pts = [p0, p1];
  else {
    const d0 = p0.d || dir(p0, p1), d1 = p1.d || dir(p1, p0);
    if (e.route === "elbow") pts = elbow(p0, d0, p1, d1);
    else {
      const k = Math.max(20, Math.hypot(p1.x - p0.x, p1.y - p0.y) * .4), c0 = { x: p0.x + d0.x * k, y: p0.y + d0.y * k }, c1 = { x: p1.x + d1.x * k, y: p1.y + d1.y * k };
      pts = Array.from({ length: 33 }, (_, i) => { const t = i / 32, u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t; return { x: a * p0.x + b * c0.x + c * c1.x + d * p1.x, y: a * p0.y + b * c0.y + c * c1.y + d * p1.y }; });
    }
  }
  pts = pts.map(p => ({ x: p.x, y: p.y })).filter((p, i, l) => !i || Math.hypot(p.x - l[i - 1].x, p.y - l[i - 1].y) > .01);
  if (pts.length < 2) pts = [pts[0], { x: pts[0].x + .01, y: pts[0].y }];
  g = { p0, p1, pts, mid: along(pts, .5), box: boxOfPts(pts) }; geoMap.set(e, g); return g;
}
function along(pts, f) {
  let L = 0; const s = []; for (let i = 1; i < pts.length; i++) L += s[i] = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  let r = L * f; for (let i = 1; i < pts.length; i++) { if (r <= s[i] || i === pts.length - 1) { const t = s[i] ? Math.min(1, r / s[i]) : 0; return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * t }; } r -= s[i]; }
}
const headLen = e => 8 + e.sw * 3;
/* 終わりから len だけ短くした線と、矢じりの三角 */
function trimEnd(pts, len) {
  const tip = pts[pts.length - 1], out = pts.slice(); let r = len;
  while (out.length > 1) {
    const a = out[out.length - 2], b = out[out.length - 1], d = Math.hypot(b.x - a.x, b.y - a.y);
    if (d > r || out.length === 2) { const t = Math.max(.001, d - r) / (d || 1); out[out.length - 1] = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }; break; }
    r -= d; out.pop();
  }
  const m = out[out.length - 1], dx = tip.x - m.x, dy = tip.y - m.y, l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l, w = len * .42, bx = tip.x - ux * len, by = tip.y - uy * len;
  return { pts: out, head: [tip, { x: bx - uy * w, y: by + ux * w }, { x: bx + uy * w, y: by - ux * w }] };
}
function arrowDraw(e) {
  let pts = arrowGeo(e).pts; const heads = [], L = headLen(e);
  if (e.hb) { const t = trimEnd(pts, L); heads.push(t.head); pts = t.pts; }
  if (e.ha) { const t = trimEnd(pts.slice().reverse(), L); heads.push(t.head); pts = t.pts.reverse(); }
  return { pts, heads };
}
const dashOf = e => e.dash ? [Math.max(4, e.sw * 3), Math.max(4, e.sw * 2.5)] : [];

/* ---------- 文字 ---------- */
const mctx = document.createElement("canvas").getContext("2d");
const fontOf = e => `${e.bold ? 700 : 400} ${e.fs}px ${FONTS[e.font] || FONTS.sans}`;
const NO_HEAD = /^[、。，．,.!?！？：；:;」』）】〕〉》\])}’”ー々ゝゞぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶ・…‥％%℃]/, NO_TAIL = /[「『（【〔〈《[({‘“]$/;
const seg = window.Intl && Intl.Segmenter ? new Intl.Segmenter("ja", { granularity: "grapheme" }) : null;
const glyphs = s => seg ? [...seg.segment(s)].map(x => x.segment) : [...s];
function wrap(text, maxW, width) {
  const lines = [];
  for (const para of text.split("\n")) {
    /* 英単語はまとまり、日本語は 1 字ずつ。行頭・行末に来てはいけない字は隣とくっつける */
    const chunks = []; for (const w of para.match(/[\u0021-\u024f]+|\s+|[^\u0021-\u024f\s]+/g) || []) {
      const parts = /^[\u0021-\u024f\s]/.test(w) ? [w] : glyphs(w);
      for (const p of parts) { const l = chunks.length - 1; if (l >= 0 && (/^\s/.test(p) || NO_HEAD.test(p) && !/\s$/.test(chunks[l]) || NO_TAIL.test(chunks[l]))) chunks[l] += p; else chunks.push(p); }
    }
    let cur = "";
    for (const c of chunks) {
      if (width((cur + c).trimEnd()) <= maxW) { cur += c; continue; }
      if (cur) { lines.push(cur.trimEnd()); cur = ""; }
      if (width(c.trimEnd()) <= maxW) { cur = c; continue; }
      for (const g of glyphs(c)) { if (cur && width(cur + g) > maxW) { lines.push(cur); cur = ""; } cur += g; }
    }
    lines.push(cur.trimEnd());
  }
  return lines;
}
let lCache = new WeakMap();
const clearLayout = () => { lCache = new WeakMap(); };
const textWidth = e => e.type === "note" ? e.w - NOTE_PAD * 2 : e.type === "shape" ? (e.kind === "rect" ? e.w - SHAPE_PAD * 2 : e.w * .66) : e.type === "text" && !e.auto ? e.w : Infinity;
function layout(e) {
  let l = lCache.get(e); if (l) return l;
  mctx.font = fontOf(e); const width = s => mctx.measureText(s).width, lines = wrap(e.text || "", Math.max(e.fs, textWidth(e) + .5), width);
  const m = mctx.measureText("あ"), lh = e.fs * LH, asc = m.fontBoundingBoxAscent ?? e.fs * .88, desc = m.fontBoundingBoxDescent ?? e.fs * .12;
  /* base は、行の上端から文字の基準線まで。入力中の欄（ブラウザの行の置き方）とそろえる */
  l = { lines, lh, w: Math.max(0, ...lines.map(width)), h: lines.length * lh, base: (lh - asc - desc) / 2 + asc }; lCache.set(e, l); return l;
}
/* 文字の量に合わせて箱を直す */
function fitText(e) {
  if (e.type === "text") { const l = layout(e); return { ...e, ...resizeAt(e, e.auto ? Math.max(l.w, e.fs * .5) : e.w, l.h, e.align === "center" ? .5 : e.align === "right" ? 1 : 0, 0) }; }
  if (e.type === "note") { const h = layout(e).h + NOTE_PAD * 2; if (h > e.h) return { ...e, ...resizeAt(e, e.w, h, .5, 0) }; }
  return e;
}

/* ---------- ペン ---------- */
function simplify(p, tol) {   // p: [x, y, …]。ダグラス・ポイカー法
  const n = p.length / 2; if (n < 3) return p; const keep = new Uint8Array(n); keep[0] = keep[n - 1] = 1; const st = [[0, n - 1]];
  while (st.length) { const [a, b] = st.pop(); let m = 0, k = -1; for (let i = a + 1; i < b; i++) { const d = segDist({ x: p[i * 2], y: p[i * 2 + 1] }, { x: p[a * 2], y: p[a * 2 + 1] }, { x: p[b * 2], y: p[b * 2 + 1] }); if (d > m) { m = d; k = i; } } if (m > tol) { keep[k] = 1; st.push([a, k], [k, b]); } }
  const o = []; for (let i = 0; i < n; i++) if (keep[i]) o.push(round2(p[i * 2]), round2(p[i * 2 + 1])); return o;
}
function penFrom(pts, stroke, sw) {
  const P = []; for (let i = 0; i < pts.length; i += 2) P.push({ x: pts[i], y: pts[i + 1] });
  const b = boxOfPts(P), w = Math.max(b.w, .01), h = Math.max(b.h, .01);
  return { ...base("pen", b.x, b.y, w, h), pts: pts.map((v, i) => round2(v - (i % 2 ? b.y : b.x))), bw: w, bh: h, stroke, sw };
}
/* 回転前の、要素の左上からの座標にした点 */
const penPts = e => { const kx = e.w / e.bw, ky = e.h / e.bh, o = []; for (let i = 0; i < e.pts.length; i += 2) o.push({ x: e.pts[i] * kx, y: e.pts[i + 1] * ky }); return o; };

/* ---------- 当たり判定 ---------- */
/* 2: 当たり、1: 塗りのない図形の内側（ほかに当たるものがなければ選ぶ）、0: 外れ */
function hit(e, p, tol) {
  if (e.type === "arrow") { const g = arrowGeo(e); if (e.text) { const l = layout(e); if (Math.abs(p.x - g.mid.x) < l.w / 2 + 6 && Math.abs(p.y - g.mid.y) < l.h / 2) return 2; } return inRect(p, grow(g.box, tol + e.sw)) && lineDist(p, g.pts) <= tol + e.sw / 2 ? 2 : 0; }
  if (!inRect(p, grow(bounds(e), tol + (e.sw || 0)))) return 0;
  const l = toLocal(e, p), q = { x: l.x - e.x, y: l.y - e.y };
  if (e.type === "pen") return lineDist(q, penPts(e)) <= tol + e.sw / 2 ? 2 : 0;
  const inside = q.x >= 0 && q.y >= 0 && q.x <= e.w && q.y <= e.h;
  if (e.type === "frame") return Math.min(Math.abs(q.x), Math.abs(q.y), Math.abs(q.x - e.w), Math.abs(q.y - e.h)) <= tol ? 2 : 0;
  if (e.type !== "shape") return inside ? 2 : 0;
  const o = outline(e), P = o.concat([o[0]]).map(([x, y]) => ({ x, y }));
  if (lineDist(q, P) <= tol + e.sw / 2) return 2;
  return inPoly(q, o) ? (e.fill === "none" ? 1 : 2) : 0;
}
function hitTest(p, tol, all) {
  const L = els(); let weak = null;
  for (let i = L.length - 1; i >= 0; i--) { const e = L[i]; if (e.hide || e.lock && !all) continue; const h = hit(e, p, tol); if (h === 2) return e; if (h && !weak) weak = e; }
  return weak;
}
const elLabel = e => e.name || (e.text && e.text.trim().split("\n")[0].slice(0, 40)) || (e.type === "shape" ? KIND_NAME[e.kind] : TYPE_NAME[e.type]);
