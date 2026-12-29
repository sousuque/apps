/* 三角形を探す木。検査で、光線が当たる三角形や、近くにある三角形を速く見つける。P は頂点の位置、T は三角形の番号（3 つずつ） */
const LEAF = 4, DIRS = [[.5773, .5774, .5773], [-.317, .771, .5525], [.8123, -.2911, .5054], [.1237, .3371, -.9333], [-.7713, -.4131, .4842], [.2911, -.9123, -.2881]].map(d => { const l = Math.hypot(...d); return d.map(x => x / l); });
export class BVH {
  constructor(P, T) {
    const n = T.length / 3, B = new Float64Array(n * 6), C = new Float64Array(n * 3); this.P = P; this.T = T; this.B = B; this.ord = Uint32Array.from({ length: n }, (_, i) => i);
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const a = P[T[i * 3] * 3 + k], b = P[T[i * 3 + 1] * 3 + k], c = P[T[i * 3 + 2] * 3 + k], lo = Math.min(a, b, c), hi = Math.max(a, b, c); B[i * 6 + k] = lo; B[i * 6 + 3 + k] = hi; C[i * 3 + k] = lo + hi; }
    this.box = []; this.kid = []; if (n) this.make(0, n, C); this.box = Float64Array.from(this.box); this.kid = Int32Array.from(this.kid);
  }
  /* 節 i の kid は [左, 右]。葉は [-(始まり + 1), 終わり] */
  make(s, e, C) {
    const id = this.kid.length / 2, o = this.ord, B = this.B; this.kid.push(0, 0); const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], c = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let i = s; i < e; i++) { const t = o[i]; for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], B[t * 6 + k]); b[3 + k] = Math.max(b[3 + k], B[t * 6 + 3 + k]); c[k] = Math.min(c[k], C[t * 3 + k]); c[3 + k] = Math.max(c[3 + k], C[t * 3 + k]); } } this.box.push(...b);
    const w = [c[3] - c[0], c[4] - c[1], c[5] - c[2]], ax = w[0] >= w[1] && w[0] >= w[2] ? 0 : w[1] >= w[2] ? 1 : 2; if (e - s <= LEAF || !(w[ax] > 0)) { this.kid[id * 2] = -(s + 1); this.kid[id * 2 + 1] = e; return id; }
    const mid = s + e >> 1; let lo = s, hi = e - 1; while (lo < hi) { const v = C[o[lo + hi >> 1] * 3 + ax]; let i = lo, j = hi; while (i <= j) { while (C[o[i] * 3 + ax] < v) i++; while (C[o[j] * 3 + ax] > v) j--; if (i <= j) { const t = o[i]; o[i++] = o[j]; o[j--] = t; } } if (mid <= j) hi = j; else if (mid >= i) lo = i; else break; }
    const l = this.make(s, mid, C), r = this.make(mid, e, C); this.kid[id * 2] = l; this.kid[id * 2 + 1] = r; return id;
  }
  /** 枠に重なる三角形すべて */
  near(x0, y0, z0, x1, y1, z1, fn) {
    if (!this.kid.length) return; const { box, kid, ord, B } = this, st = [0]; while (st.length) { const i = st.pop(), b = i * 6; if (box[b] > x1 || box[b + 1] > y1 || box[b + 2] > z1 || box[b + 3] < x0 || box[b + 4] < y0 || box[b + 5] < z0) continue; const l = kid[i * 2], r = kid[i * 2 + 1];
      if (l >= 0) { st.push(l, r); continue; } for (let j = -l - 1; j < r; j++) { const t = ord[j], c = t * 6; if (B[c] <= x1 && B[c + 1] <= y1 && B[c + 2] <= z1 && B[c + 3] >= x0 && B[c + 4] >= y0 && B[c + 5] >= z0) fn(t); } }
  }
  /** p から d の向きに、min〜max の間で当たる三角形すべて。fn(三角形, 距離, 裏から当たれば正・表からなら負, 三角形の端からの余裕) */
  ray(p, d, min, max, fn) {
    if (!this.kid.length) return; const { box, kid, ord, P, T } = this, st = [0], q = d.map(x => 1 / (x || 1e-300)), [ox, oy, oz] = p, [dx, dy, dz] = d;
    while (st.length) { const i = st.pop(), b = i * 6; let a = min, z = max; for (let k = 0; k < 3; k++) { let s = (box[b + k] - 1e-9 - p[k]) * q[k], e = (box[b + 3 + k] + 1e-9 - p[k]) * q[k]; if (s > e) { const t = s; s = e; e = t; } if (s > a) a = s; if (e < z) z = e; } if (a > z) continue; const l = kid[i * 2], r = kid[i * 2 + 1]; if (l >= 0) { st.push(l, r); continue; }
      for (let j = -l - 1; j < r; j++) { const t = ord[j], A = T[t * 3] * 3, U = T[t * 3 + 1] * 3, V = T[t * 3 + 2] * 3, ux = P[U] - P[A], uy = P[U + 1] - P[A + 1], uz = P[U + 2] - P[A + 2], vx = P[V] - P[A], vy = P[V + 1] - P[A + 1], vz = P[V + 2] - P[A + 2], hx = dy * vz - dz * vy, hy = dz * vx - dx * vz, hz = dx * vy - dy * vx, det = ux * hx + uy * hy + uz * hz; if (!det) continue;
        const sx = ox - P[A], sy = oy - P[A + 1], sz = oz - P[A + 2], u = (sx * hx + sy * hy + sz * hz) / det; if (u < -1e-9 || u > 1 + 1e-9) continue; const gx = sy * uz - sz * uy, gy = sz * ux - sx * uz, gz = sx * uy - sy * ux, v = (dx * gx + dy * gy + dz * gz) / det; if (v < -1e-9 || u + v > 1 + 1e-9) continue; const w = (vx * gx + vy * gy + vz * gz) / det; if (w >= min && w <= max) fn(t, w, -det, Math.min(u, v, 1 - u - v)); } }
  }
  /** p を何重に囲んでいるか。turn は、裏返して数える三角形の印。only は、数える三角形を選ぶ */
  wind(p, turn = null, only = null) { let n = 0; for (const d of DIRS) { let ok = true; n = 0; this.ray(p, d, 0, Infinity, (t, w, s, e) => { if (only && !only(t)) return; if (e < 1e-7) ok = false; n += s > 0 !== !!turn?.[t] ? 1 : -1; }); if (ok) break; } return n; }
}
