/* 多角形を三角形に分ける。くぼみがあっても、はみ出さない。一直線に並ぶ頂点も落とさない（落とすと、隣の面との間にすき間ができる）
   f は頂点の番号の並び、p は位置の配列。番号の三つ組を返す */
export function triangulate(f, p) {
  f = Array.from(f); /* 型付き配列の map は座標の組を持てない */ const n = f.length; if (n === 3) return [f];
  const N = [0, 0, 0]; for (let i = 0; i < n; i++) { const a = f[i] * 3, b = f[(i + 1) % n] * 3; N[0] += (p[a + 1] - p[b + 1]) * (p[a + 2] + p[b + 2]); N[1] += (p[a + 2] - p[b + 2]) * (p[a] + p[b]); N[2] += (p[a] - p[b]) * (p[a + 1] + p[b + 1]); }
  const A = N.map(Math.abs), k = A[0] > A[1] && A[0] > A[2] ? 0 : A[1] > A[2] ? 1 : 2, s = Math.sign(N[k]) || 1, u = (k + 1) % 3, v = (k + 2) % 3, o = f[0] * 3;
  const P = f.map(i => [(p[i * 3 + u] - p[o + u]) * s, p[i * 3 + v] - p[o + v]]); let size = 0; for (const q of P) size = Math.max(size, Math.abs(q[0]), Math.abs(q[1])); const eps = size * size * 1e-12;
  const cr = (a, b, c) => (P[b][0] - P[a][0]) * (P[c][1] - P[a][1]) - (P[b][1] - P[a][1]) * (P[c][0] - P[a][0]);
  let convex = true; for (let i = 0; i < n && convex; i++) if (cr(i, (i + 1) % n, (i + 2) % n) <= eps) convex = false;
  if (convex) return Array.from({ length: n - 2 }, (_, i) => [f[0], f[i + 1], f[i + 2]]);
  const L = P.map((_, i) => i), out = [], len = (a, b) => (P[a][0] - P[b][0]) ** 2 + (P[a][1] - P[b][1]) ** 2;
  while (L.length > 3) {
    let best = -1, score = -Infinity; const m = L.length;
    for (let i = 0; i < m; i++) { const a = L[(i + m - 1) % m], b = L[i], c = L[(i + 1) % m], w = cr(a, b, c); if (w <= eps) continue; const q = w / (len(a, b) + len(b, c) + len(c, a)); if (q <= score) continue;
      if (L.some(x => x !== a && x !== b && x !== c && cr(a, b, x) >= -eps && cr(b, c, x) >= -eps && cr(c, a, x) >= -eps)) continue; best = i; score = q; }
    if (best < 0) { best = L.findIndex((b, i) => Math.abs(cr(L[(i + m - 1) % m], b, L[(i + 1) % m])) <= eps); if (best < 0) best = 0; }
    out.push([f[L[(best + m - 1) % m]], f[L[best]], f[L[(best + 1) % m]]]); L.splice(best, 1);
  }
  out.push(L.map(i => f[i])); return out;
}
