"use strict";
/* 並べる・そろえる。対象は、ロックしていない選択中の要素（矢印は除く） */
const GAP = 16;
const movable = () => selected().filter(e => !e.lock && e.type !== "arrow");

/* 今の見た目の順：上の段から、左から */
function readingOrder(list) {
  const L = list.map(e => ({ e, b: bounds(e) })).sort((p, q) => p.b.y - q.b.y), rows = [];
  for (const i of L) { const r = rows[rows.length - 1]; if (r && i.b.y + i.b.h / 2 < r.y + r.h) { r.items.push(i); } else rows.push({ y: i.b.y, h: i.b.h, items: [i] }); }
  return rows.flatMap(r => r.items.sort((p, q) => p.b.x - q.b.x).map(i => i.e));
}
/* フレームを動かすときは中身も一緒に動かす */
function applyMoves(moves) {
  const d = new Map(); for (const [e, dx, dy] of moves) { d.set(e.id, [dx, dy]); }
  for (const [e, dx, dy] of moves) if (e.type === "frame") for (const c of childrenOf(e)) if (!d.has(c.id) && !c.lock) d.set(c.id, [dx, dy]);
  patch(d.keys(), e => moved(e, ...d.get(e.id)));
}
function align(how) {
  const L = movable(); if (L.length < 2) return; const a = boundsOf(L);
  applyMoves(L.map(e => { const b = bounds(e); switch (how) {
    case "left": return [e, a.x - b.x, 0]; case "cx": return [e, a.x + a.w / 2 - b.x - b.w / 2, 0]; case "right": return [e, a.x + a.w - b.x - b.w, 0];
    case "top": return [e, 0, a.y - b.y]; case "cy": return [e, 0, a.y + a.h / 2 - b.y - b.h / 2]; default: return [e, 0, a.y + a.h - b.y - b.h];
  } }));
  commit("整列");
}
function distribute(ax) {
  const L = movable(); if (L.length < 3) return; const s = ax === "x" ? "w" : "h", I = L.map(e => ({ e, b: bounds(e) })).sort((p, q) => p.b[ax] + p.b[s] / 2 - q.b[ax] - q.b[s] / 2), a = boundsOf(L);
  const gap = (a[s] - I.reduce((t, i) => t + i.b[s], 0)) / (I.length - 1); let p = a[ax];
  applyMoves(I.map(({ e, b }) => { const d = p - b[ax]; p += b[s] + gap; return ax === "x" ? [e, d, 0] : [e, 0, d]; })); commit("等間隔");
}
/* 格子状の置き場所を決める。sizes: [{w, h}]。戻り値は左上の座標と全体の大きさ */
function gridPlaces(sizes, gap = GAP) {
  const n = sizes.length, aw = sizes.reduce((t, s) => t + s.w, 0) / n, ah = sizes.reduce((t, s) => t + s.h, 0) / n, cols = clamp(Math.round(Math.sqrt(n * 1.4 * ah / aw)), 1, n), rows = Math.ceil(n / cols);
  const cw = Array(cols).fill(0), rh = Array(rows).fill(0); sizes.forEach((s, i) => { const c = i % cols, r = i / cols | 0; cw[c] = Math.max(cw[c], s.w); rh[r] = Math.max(rh[r], s.h); });
  const cx = [0], ry = [0]; cw.forEach((w, i) => cx.push(cx[i] + w + gap)); rh.forEach((h, i) => ry.push(ry[i] + h + gap));
  return { at: sizes.map((s, i) => { const c = i % cols, r = i / cols | 0; return { x: cx[c] + (cw[c] - s.w) / 2, y: ry[r] + (rh[r] - s.h) / 2 }; }), w: cx[cols] - gap, h: ry[rows] - gap };
}
/* 高さがそろったものを、行に詰めて置く */
function flowPlaces(sizes, gap = GAP) {
  const h = sizes[0].h, goal = Math.max(Math.sqrt(sizes.reduce((t, s) => t + (s.w + gap) * (h + gap), 0) * 1.5), ...sizes.map(s => s.w)), at = []; let x = 0, y = 0, W = 0;
  for (const s of sizes) { if (x && x + s.w > goal) { x = 0; y += h + gap; } at.push({ x, y }); x += s.w + gap; W = Math.max(W, x - gap); }
  return { at, w: W, h: y + h };
}
function gridArrange() {
  const L = readingOrder(movable()); if (L.length < 2) return; const a = boundsOf(L), g = gridPlaces(L.map(bounds));
  applyMoves(L.map((e, i) => { const b = bounds(e); return [e, a.x + g.at[i].x - b.x, a.y + g.at[i].y - b.y]; })); commit("グリッドに並べる");
}
const scaleEl = (e, k) => ({ ...resizeAt(e, e.w * k, e.h * k, .5, .5), ...(e.fs ? { fs: e.fs * k } : {}) });
/* 行ごとに高さをそろえ、左右の端をそろえる */
function pack2() {
  const L = readingOrder(movable()).filter(e => e.type !== "frame"); if (L.length < 2) return;
  const a = boundsOf(L), B = L.map(bounds), H = B.reduce((t, b) => t + b.h, 0) / B.length, W0 = B.map(b => b.w * H / b.h), total = W0.reduce((t, w) => t + w, 0), rows = Math.max(1, Math.round(Math.sqrt(total / H / 1.5))), goal = total / rows;
  const R = [[]]; let acc = 0; W0.forEach((w, i) => { if (R[R.length - 1].length && acc + w / 2 > goal * R.length && R.length < rows) R.push([]); R[R.length - 1].push(i); acc += w; });
  const to = new Map(); let y = a.y;
  for (const r of R) { const sum = r.reduce((t, i) => t + W0[i], 0), h = H * (goal - GAP * (r.length - 1)) / sum; let x = a.x; for (const i of r) { const w = W0[i] * h / H; to.set(L[i].id, { x, y, w, h, b: B[i] }); x += w + GAP; } y += h + GAP; }
  patch(to.keys(), e => { const t = to.get(e.id), n = { ...e, ...scaleEl(e, t.h / t.b.h) }, b = bounds(n); return { ...n, x: n.x + t.x - b.x, y: n.y + t.y - b.y }; }); commit("敷き詰める");
}
function sameSize(how) {
  const L = movable().filter(e => e.type !== "frame"); if (L.length < 2) return; const f = e => how === "h" ? e.h : how === "w" ? e.w : Math.sqrt(e.w * e.h), avg = L.reduce((t, e) => t + f(e), 0) / L.length;
  patch(L.map(e => e.id), e => scaleEl(e, avg / f(e))); commit({ h: "高さをそろえる", w: "幅をそろえる", a: "面積をそろえる" }[how]);
}
/* 重なりの順 */
function order(how) {
  const s = sel, a = els().slice(); if (!s.size) return; const fr = a.filter(e => e.type === "frame"), ot = a.filter(e => e.type !== "frame");
  const f = L => {
    if (how === "front") return [...L.filter(e => !s.has(e.id)), ...L.filter(e => s.has(e.id))]; if (how === "back") return [...L.filter(e => s.has(e.id)), ...L.filter(e => !s.has(e.id))];
    if (how === "up") { for (let i = L.length - 2; i >= 0; i--) if (s.has(L[i].id) && !s.has(L[i + 1].id)) [L[i], L[i + 1]] = [L[i + 1], L[i]]; } else for (let i = 1; i < L.length; i++) if (s.has(L[i].id) && !s.has(L[i - 1].id)) [L[i], L[i - 1]] = [L[i - 1], L[i]];
    return L;
  };
  const n = [...f(fr), ...f(ot)]; if (n.every((e, i) => e === els()[i])) return;
  setEls(n); commit({ front: "最前面へ", back: "最背面へ", up: "前面へ", down: "背面へ" }[how]);
}
function flip(ax) { const L = movable(), k = ax === "x" ? "fx" : "fy"; if (L.some(e => e.type === "image")) { patch(L.filter(e => e.type === "image").map(e => e.id), e => ({ [k]: !e[k] })); commit(ax === "x" ? "左右反転" : "上下反転"); } }
function frameSelection() {
  const L = selected(); if (!L.length) return; const b = grow(boundsOf(L), 32), f = newFrame(b); addEls([f], "フレームで囲む"); select([f.id]);
}
function newFrame(b) {
  const n = els().filter(e => e.type === "frame").length + 1; return { ...base("frame", b.x, b.y, b.w, b.h), name: "フレーム " + n, fill: luma(doc.bg) > .45 ? "#f7f7f5" : "#2f3339" };
}
