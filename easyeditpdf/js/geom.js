// 座標の変換。行列は [a,b,c,d,e,f]（SVG・PDF と同じ並び）
//   ページの座標：回転前のページの左上が原点、pt、下向きが正
//   見た目の座標：ページの回転を入れたあとの座標

export const mul = (m, n) => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
export const inv = m => {
  const d = m[0] * m[3] - m[1] * m[2];
  return [m[3] / d, -m[1] / d, -m[2] / d, m[0] / d, (m[2] * m[5] - m[3] * m[4]) / d, (m[1] * m[4] - m[0] * m[5]) / d];
};
export const ap = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
export const rotAt = (deg, cx, cy) => {
  const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  return [c, s, -s, c, cx - c * cx + s * cy, cy - s * cx - c * cy];
};
export const norm360 = d => ((d % 360) + 360) % 360;

/** ページの座標 → 見た目の座標 */
export function viewMat(p) {
  switch (p.rot) {
    case 90: return [0, 1, -1, 0, p.h, 0];
    case 180: return [-1, 0, 0, -1, p.w, p.h];
    case 270: return [0, -1, 1, 0, 0, p.w];
    default: return [1, 0, 0, 1, 0, 0];
  }
}
export const viewSize = p => p.rot % 180 ? { w: p.h, h: p.w } : { w: p.w, h: p.h };

/** 四角を行列で写し、囲む四角を返す */
export function mapRect(m, r) {
  const P = [[r.x, r.y], [r.x + r.w, r.y], [r.x, r.y + r.h], [r.x + r.w, r.y + r.h]].map(([x, y]) => ap(m, x, y));
  const xs = P.map(p => p[0]), ys = P.map(p => p[1]), x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}
export function union(rs) {
  const x = Math.min(...rs.map(r => r.x)), y = Math.min(...rs.map(r => r.y));
  return { x, y, w: Math.max(...rs.map(r => r.x + r.w)) - x, h: Math.max(...rs.map(r => r.y + r.h)) - y };
}
export const hits = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** ものを囲む四角（ページの座標） */
export function objBox(o) {
  if (o.type === "mark") return union(o.rects);
  if (o.type === "line") return { x: Math.min(o.x1, o.x2), y: Math.min(o.y1, o.y2), w: Math.abs(o.x2 - o.x1), h: Math.abs(o.y2 - o.y1) };
  return o.rot ? mapRect(rotAt(o.rot, o.x + o.w / 2, o.y + o.h / 2), o) : { x: o.x, y: o.y, w: o.w, h: o.h };
}
/** 見た目の座標の四角から、まっすぐに見えるものの位置を作る */
export function fromView(p, r) {
  const [cx, cy] = ap(inv(viewMat(p)), r.x + r.w / 2, r.y + r.h / 2);
  return { x: cx - r.w / 2, y: cy - r.h / 2, w: r.w, h: r.h, rot: norm360(-p.rot) };
}
/** ものを (dx,dy) だけ動かす（ページの座標） */
export function moved(o, dx, dy) {
  if (o.type === "line") return { ...o, x1: o.x1 + dx, y1: o.y1 + dy, x2: o.x2 + dx, y2: o.y2 + dy };
  if (o.type === "mark") return o;
  return { ...o, x: o.x + dx, y: o.y + dy };
}
/** 線の太さや矢じりまで含めた四角。注釈の外観が切れないようにする */
export function objBoxPad(o) {
  const b = objBox(o), k = o.type === "line" ? (o.arrow ? 5 + o.width * 3 : o.width) : o.type === "ink" ? o.width : o.type === "mark" ? 1.5 : .5;
  return { x: b.x - k, y: b.y - k, w: b.w + k * 2, h: b.h + k * 2 };
}
