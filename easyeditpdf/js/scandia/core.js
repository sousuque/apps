// Scandia の画像処理。DOM を使わず、画素の並びだけを扱う（worker.js から呼ぶ）
//   画像：{ data: RGBA の並び, width, height }
//   四隅：[左上, 右上, 右下, 左下]。それぞれ [x, y] で、画像の大きさを 1 とした割合

export const FULL = [[0, 0], [1, 0], [1, 1], [0, 1]];
/** 紙の大きさ（pt）。B5 は JIS */
export const PAPERS = { a4: [595.28, 841.89], b5: [515.91, 728.5] };
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
const toPx = (q, w, h) => q.map(([x, y]) => [x * w, y * h]);
const area = q => Math.abs(q.reduce((s, p, i) => { const n = q[(i + 1) % 4]; return s + p[0] * n[1] - n[0] * p[1]; }, 0)) / 2;

/** 直せる形か：へこみやねじれがなく、小さすぎない */
export function validQuad(q, w = 1, h = 1) {
  const p = toPx(q, w, h), min = Math.max(w, h) * .02;
  for (let i = 0; i < 4; i++) {
    const a = p[i], b = p[(i + 1) % 4], c = p[(i + 2) % 4], d = dist(a, b), e = dist(b, c);
    if (d < min || e < min || cross(a, b, c) < d * e * .035) return false;
  }
  return true;
}

/* ---------- 四隅の検出 ----------
   輪郭の線を集め、4 本の組み合わせから「内と外で色が段になっている四角」を選ぶ */

/** 明るさと 2 つの色みに分けて、少しぼかす */
function planes(img) {
  const { data: d, width: w, height: h } = img, n = w * h, P = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
  for (let i = 0, j = 0; i < n; i++, j += 4) { const r = d[j], g = d[j + 1], b = d[j + 2]; P[0][i] = .3 * r + .59 * g + .11 * b; P[1][i] = (r - g) * .8; P[2][i] = ((r + g) / 2 - b) * .6; }
  const t = new Float32Array(n);
  for (const p of P) for (let k = 0; k < 2; k++) {
    for (let y = 0; y < h; y++) for (let x = 0, o = y * w; x < w; x++) t[o + x] = (p[o + (x ? x - 1 : 0)] + 2 * p[o + x] + p[o + (x < w - 1 ? x + 1 : x)]) / 4;
    for (let y = 0; y < h; y++) { const o = y * w, u = y ? o - w : o, v = y < h - 1 ? o + w : o; for (let x = 0; x < w; x++) p[o + x] = (t[u + x] + 2 * t[o + x] + t[v + x]) / 4; }
  }
  return { P, w, h };
}

/** 線の候補。{ c, s, r }：x*c + y*s = r */
function lines(pl, max) {
  const { P, w, h } = pl, n = w * h, mag = new Float32Array(n), ang = new Float32Array(n);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x; let best = 0, bx = 0, by = 0;
    for (const p of P) { const gx = p[i + 1] - p[i - 1] + (p[i + 1 - w] - p[i - 1 - w] + p[i + 1 + w] - p[i - 1 + w]) / 2, gy = p[i + w] - p[i - w] + (p[i + w - 1] - p[i - w - 1] + p[i + w + 1] - p[i - w + 1]) / 2, m = gx * gx + gy * gy; if (m > best) { best = m; bx = gx; by = gy; } }
    mag[i] = Math.sqrt(best); ang[i] = Math.atan2(by, bx);
  }
  // しきい値は画像ごとに決める。薄い輪郭も拾えるように低めにする
  const hist = new Uint32Array(512); for (let i = 0; i < n; i++) hist[Math.min(511, mag[i] | 0)]++;
  let c = 0, th = 511; while (th > 5 && c < n * .16) c += hist[th--];
  const A = 180, R = Math.ceil(Math.hypot(w, h)), acc = new Float32Array(A * (2 * R + 1)), C = [], S = [];
  for (let a = 0; a < A; a++) { C.push(Math.cos(a * Math.PI / A)); S.push(Math.sin(a * Math.PI / A)); }
  for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
    const i = y * w + x, m = mag[i]; if (m <= th) continue;
    const t = ang[i], dx = Math.round(Math.cos(t)), dy = Math.round(Math.sin(t)); if (mag[i + dy * w + dx] > m || mag[i - dy * w - dx] > m) continue;
    const a0 = Math.round(t * A / Math.PI), v = Math.min(m, 40) / 40 * .6 + .4;
    for (let k = -4; k <= 4; k++) { const a = ((a0 + k) % A + A) % A, r = Math.round(x * C[a] + y * S[a]) + R; acc[a * (2 * R + 1) + r] += v * (1 - Math.abs(k) * .12); }
  }
  const W = 2 * R + 1, at = (a, r) => { if (a < 0) { a += A; r = 2 * R - r; } else if (a >= A) { a -= A; r = 2 * R - r; } return r < 0 || r >= W ? 0 : acc[a * W + r]; }, min = Math.min(w, h) * .12, L = [];
  for (let a = 0; a < A; a++) for (let r = 1; r < W - 1; r++) {
    if (acc[a * W + r] < min / 3) continue; const v = acc[a * W + r] + acc[a * W + r - 1] + acc[a * W + r + 1]; if (v < min) continue;
    let top = true; for (let i = -2; i <= 2 && top; i++) for (let j = -2; j <= 2; j++) if (at(a + i, r + j) > acc[a * W + r]) { top = false; break; }
    if (top) L.push({ a, r: r - R, v });
  }
  L.sort((p, q) => q.v - p.v); const out = [], dir = new Uint8Array(9); // 木目のような同じ向きの線だけで埋まらないように、向きごとに数を限る
  for (const l of L) {
    // ほとんど同じ線は 1 本にする
    if (out.some(o => { let da = Math.abs(o.a - l.a), r = l.r; if (da > 90) { da = 180 - da; r = -r; } return da <= 4 && Math.abs(o.r - r) <= 5; })) continue;
    const k = Math.floor(((l.a + 10) % A) / 20); if (dir[k] >= 16) continue; dir[k]++; out.push(l); if (out.length >= max) break;
  }
  return out.map(l => ({ c: C[l.a], s: S[l.a], r: l.r, a: l.a }));
}
const meet = (p, q) => { const d = p.c * q.s - p.s * q.c; return Math.abs(d) < 1e-6 ? null : [(p.r * q.s - p.s * q.r) / d, (p.c * q.r - p.r * q.c) / d]; };
/** 左上から時計回りに並べる */
function order(q) {
  const cx = q.reduce((s, p) => s + p[0], 0) / 4, cy = q.reduce((s, p) => s + p[1], 0) / 4, L = [...q].sort((a, b) => Math.atan2(a[1] - cy, a[0] - cx) - Math.atan2(b[1] - cy, b[0] - cx));
  let k = 0; for (let i = 1; i < 4; i++) if (L[i][0] + L[i][1] < L[k][0] + L[k][1]) k = i;
  return [0, 1, 2, 3].map(i => L[(k + i) % 4]);
}

/** 辺 a→b（内側は右手）で、内と外の色の段がどれだけ続いているか */
function edge(pl, a, b, t0, t1, off, n, dir) {
  const { P, w, h } = pl, len = dist(a, b), nx = -(b[1] - a[1]) / len, ny = (b[0] - a[0]) / len, D = [], m = [0, 0, 0]; let miss = 0;
  for (let i = 0; i < n; i++) {
    const t = t0 + (t1 - t0) * (i + .5) / n, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t;
    const xi = Math.round(x + nx * off), yi = Math.round(y + ny * off), xo = Math.round(x - nx * off), yo = Math.round(y - ny * off);
    if (xi < 0 || yi < 0 || xi >= w || yi >= h || xo < 0 || yo < 0 || xo >= w || yo >= h) { miss++; continue; }
    const p = yi * w + xi, q = yo * w + xo, v = [P[0][p] - P[0][q], P[1][p] - P[1][q], P[2][p] - P[2][q]]; D.push(v); for (let k = 0; k < 3; k++) m[k] += v[k];
  }
  if (!D.length) return { cov: 0, dir: null, light: 0, miss: 1 };
  const u = dir || m, l = Math.hypot(...u) || 1; let cov = 0;
  for (const v of D) cov += clamp((v[0] * u[0] + v[1] * u[1] + v[2] * u[2]) / l / 11, 0, 1);
  return { cov: cov / D.length, dir: u, light: m[0] / D.length, miss: miss / n };
}

/** 四隅を探す。見つからなければ null。fine は同じ画像の大きいもの（細かい位置合わせに使う） */
export function detect(img, fine) {
  const pl = planes(img), { w, h } = pl, L = lines(pl, 52), B = [{ c: 1, s: 0, r: 0, a: 0 }, { c: 1, s: 0, r: w - 1, a: 0 }, { c: 0, s: 1, r: 0, a: 90 }, { c: 0, s: 1, r: h - 1, a: 90 }].map(l => ({ ...l, border: true }));
  const all = [...L, ...B], pairs = [], cx = w / 2, cy = h / 2, size = Math.min(w, h);
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const p = all[i], q = all[j]; if (p.border && q.border) continue; let d = Math.abs(p.a - q.a), f = 1; if (d > 90) { d = 180 - d; f = -1; } if (d > 40) continue;
    const u = p.r - cx * p.c - cy * p.s, v = (q.r - cx * q.c - cy * q.s) * f; if (Math.abs(u - v) < size * .2) continue;
    let m = (p.a + (f > 0 ? q.a : q.a - 180)) / 2; pairs.push({ p, q, m: (m + 360) % 180, b: +!!p.border + +!!q.border });
  }
  const mg = size * .03, sideMemo = new Map(), near = []; let best = null;
  const score = q => {
    let g = 1, min = 1, nb = 0, sum = 0; const sg = [];
    for (let i = 0; i < 4; i++) {
      const a = q[i], b = q[(i + 1) % 4], on = (k, v) => Math.abs(a[k] - v) < 2.5 && Math.abs(b[k] - v) < 2.5;
      if (on(0, 0) || on(0, w - 1) || on(1, 0) || on(1, h - 1)) { nb++; g *= .5; continue; }
      const key = a.join() + "|" + b.join(); let e = sideMemo.get(key);
      if (!e) {
        e = edge(pl, a, b, .04, .96, 3, 36); if (e.cov > .3) { // 角の先まで線が続いているなら、紙の角ではない
          const len = dist(a, b), x = Math.min(.16, 26 / len), y = 8 / len; let o = 0, k = 0; for (const [s, t] of [[-x - y, -y], [1 + y, 1 + y + x]]) { const z = edge(pl, a, b, s, t, 3, 8, e.dir); if (z.miss < .5) { o += z.cov; k++; } } e.ext = k ? o / k : 0;
        } sideMemo.set(key, e);
      }
      if (e.cov < .5) return null; min = Math.min(min, e.cov); sum += e.cov; g *= e.cov * e.cov * (1 - .3 * (e.ext || 0)); sg.push(e.light);
    }
    if (nb > 2) return null; const pos = sg.filter(v => v > 1).length, neg = sg.filter(v => v < -1).length;
    return { v: Math.pow(g, .5) * (pos && neg ? .72 : 1) * (.45 + .55 * Math.sqrt(area(q) / (w * h))), min, mean: sum / (4 - nb), light: sg.reduce((a, b) => a + b, 0) / sg.length };
  };
  for (let i = 0; i < pairs.length; i++) for (let j = i + 1; j < pairs.length; j++) {
    const A = pairs[i], C = pairs[j]; if (A.b + C.b > 2) continue; let d = Math.abs(A.m - C.m); if (d > 90) d = 180 - d; if (d < 50) continue;
    const c = [meet(A.p, C.p), meet(A.p, C.q), meet(A.q, C.q), meet(A.q, C.p)], m = A.b + C.b ? mg * 4 : mg; if (c.some(p => !p || p[0] < -m || p[1] < -m || p[0] > w + m || p[1] > h + m)) continue; // 端が切れた紙は、角が写真の外に出る
    const q = order(c), ar = area(q); if (ar < w * h * .1 || !validQuad(q)) continue;
    if (best && best.v * .8 >= .45 + .55 * Math.sqrt(ar / (w * h))) continue; // どう採点しても届かない
    const s = [0, 1, 2, 3].map(k => dist(q[k], q[(k + 1) % 4])); if (Math.min(s[0], s[2]) / Math.max(s[0], s[2]) < .3 || Math.min(s[1], s[3]) / Math.max(s[1], s[3]) < .3) continue;
    const r = score(q); if (!r) continue; r.q = q; if (!best || r.v > best.v) best = r; if (r.v > best.v * .8) near.push(r);
  }
  if (!best || best.mean < .6) return null;
  // 紙のふちに落ちた影の外側を選ばないように、すぐ近くに段のはっきりした四角があれば、そちらにする
  if (best.light < 0) {
    const L = near.filter(r => r.v > best.v * .8 && r.mean >= .6 && r.q.every((p, i) => dist(p, best.q[i]) < size * .12)), P = L.filter(r => r.light > 5).sort((a, b) => b.v - a.v)[0];
    best = P || L.reduce((a, b) => -b.light > -a.light * 1.15 ? b : a, best);
  }
  let q = best.q.map(([x, y]) => [clamp((x + .5) / w, 0, 1), clamp((y + .5) / h, 0, 1)]); if (fine) q = refine(fine, q);
  return validQuad(q, w, h) ? q : null;
}

/** 大きい画像の上で、辺に沿って段の位置を測り直し、直線を当てはめる */
function refine(img, quad) {
  const { data: d, width: w, height: h } = img, q = toPx(quad, w, h), R = Math.max(w, h) * .012, lum = (x, y) => { x = clamp(Math.round(x - .5), 0, w - 1); y = clamp(Math.round(y - .5), 0, h - 1); const i = (y * w + x) * 4; return [.3 * d[i] + .59 * d[i + 1] + .11 * d[i + 2], (d[i] - d[i + 1]) * .8, ((d[i] + d[i + 1]) / 2 - d[i + 2]) * .6]; };
  const L = q.map((a, i) => {
    const b = q[(i + 1) % 4], len = dist(a, b), ux = (b[0] - a[0]) / len, uy = (b[1] - a[1]) / len, nx = -uy, ny = ux, base = { c: nx, s: ny, r: a[0] * nx + a[1] * ny };
    const on = (k, v) => Math.abs(a[k] - v) < R * .4 && Math.abs(b[k] - v) < R * .4; if (on(0, 0) || on(0, w) || on(1, 0) || on(1, h)) return base;
    const pts = [], N = 64, prof = [];
    for (let k = 0; k < N; k++) {
      const t = (.03 + .94 * (k + .5) / N) * len, x = a[0] + ux * t, y = a[1] + uy * t, s = [];
      for (let o = -R - 3; o <= R + 3; o++) { const v = [0, 0, 0]; for (const j of [-2, 0, 2]) { const c = lum(x + nx * o + ux * j, y + ny * o + uy * j); v[0] += c[0] / 3; v[1] += c[1] / 3; v[2] += c[2] / 3; } s.push(v); }
      prof.push({ t, s });
    }
    // 辺全体の段の向き（内−外）。文字や木目で向きの違うものを拾わない
    const m = [0, 0, 0]; for (const { s } of prof) for (let c = 0; c < 3; c++) m[c] += s[s.length - 1][c] - s[0][c]; const ml = Math.hypot(...m) || 1;
    for (const { t, s } of prof) {
      let bv = 6, bo = null; const e = o => { let v = 0; for (let c = 0; c < 3; c++) v += (s[o + 1][c] + s[o + 2][c] + s[o + 3][c] - s[o - 1][c] - s[o - 2][c] - s[o - 3][c]) / 3 * m[c] / ml; return v; };
      for (let o = 3; o < s.length - 3; o++) { const v = e(o); if (v > bv) { bv = v; bo = o; } }
      if (bo != null) { const p = bo > 3 ? e(bo - 1) : 0, z = bo < s.length - 4 ? e(bo + 1) : 0, den = p - 2 * bv + z; pts.push([t, bo - R - 3 + (den < 0 ? clamp((p - z) / (2 * den), -.5, .5) : 0), 1]); }
    }
    if (pts.length < N * .3) return base;
    // o = k*t + m を、外れた点の重みを下げながら当てはめる
    let k = 0, o0 = median(pts.map(p => p[1]));
    for (let it = 0; it < 12; it++) {
      let sw = 0, st = 0, so = 0, stt = 0, sto = 0; const sc = Math.max(1, R * .5 * Math.pow(.7, it));
      for (const p of pts) { const e = (p[1] - k * p[0] - o0) / sc, g = 1 / (1 + e * e) ** 2; sw += g; st += g * p[0]; so += g * p[1]; stt += g * p[0] * p[0]; sto += g * p[0] * p[1]; }
      const den = sw * stt - st * st; if (Math.abs(den) < 1e-6) break; k = clamp((sw * sto - st * so) / den, -.05, .05); o0 = (so - k * st) / sw;
    }
    o0 += R * .12; // ふちが残らないように、ほんの少し内側にする
    const p = [a[0] + nx * o0, a[1] + ny * o0], z = [b[0] + nx * (o0 + k * len), b[1] + ny * (o0 + k * len)], l = dist(p, z), c = -(z[1] - p[1]) / l, s = (z[0] - p[0]) / l; return { c, s, r: p[0] * c + p[1] * s };
  });
  const out = [0, 1, 2, 3].map(i => meet(L[(i + 3) % 4], L[i]));
  if (out.some((p, i) => !p || dist(p, q[i]) > R * 3)) return quad;
  return out.map(([x, y]) => [clamp(x / w, 0, 1), clamp(y / h, 0, 1)]);
}
const median = L => { const s = [...L].sort((a, b) => a - b); return s[s.length >> 1]; };

/* ---------- 傾きの補正 ---------- */
/**
 * 四隅から、正面から見たときの縦横比（幅 ÷ 高さ）を求める。
 * 写真の中心を光軸とみなし、四角の遠近からレンズの画角ごと解く（Zhang & He の方法）
 */
export function aspect(quad, w, h) {
  const L = Math.max(w, h), [a, b, d, c] = toPx(quad, w, h).map(([x, y]) => [(x - w / 2) / L, (y - h / 2) / L, 1]); // a 左上, b 右上, c 左下, d 右下
  const cr = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2], ad = cr(a, d);
  const k2 = dot(ad, c) / dot(cr(b, d), c), k3 = dot(ad, b) / dot(cr(c, d), b), n2 = b.map((v, i) => k2 * v - a[i]), n3 = c.map((v, i) => k3 * v - a[i]);
  let f2 = -(n2[0] * n3[0] + n2[1] * n3[1]) / (n2[2] * n3[2]); if (!(f2 > .2 && f2 < 12)) f2 = .64; // 解けないほど正面に近いときは、ふつうのスマホの画角とみなす
  const l = n => (n[0] * n[0] + n[1] * n[1]) / f2 + n[2] * n[2], r = Math.sqrt(l(n2) / l(n3)); return isFinite(r) ? clamp(r, .1, 10) : 1;
}
/** 紙に合わせた縦横比。A4・B5 に近い形なら、ぴったりその比にする */
export function pageRatio(quad, w, h, paper) {
  const r = aspect(quad, w, h); if (paper === "fit") return r;
  for (const k of [Math.SQRT1_2, Math.SQRT2]) if (Math.abs(Math.log(r / k)) < .13) return k; return r;
}
/** 補正したあとの大きさ（回転を入れる前）。写真の細かさを超えて大きくしない */
export function outSize(quad, w, h, ratio, max, up = 1) {
  const p = toPx(quad, w, h), W = Math.max(dist(p[0], p[1]), dist(p[3], p[2])), H = Math.max(dist(p[0], p[3]), dist(p[1], p[2])); let hh = Math.max(H, W / ratio) * up; hh = Math.min(hh, max / Math.max(1, ratio));
  return [Math.max(8, Math.round(hh * ratio)), Math.max(8, Math.round(hh))];
}
/** 四角を長方形に引き伸ばす。rot は時計回りの度 */
export function warp(img, quad, W, H, rot = 0) {
  const { data: s, width: w, height: h } = img, [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = toPx(quad, w, h), dx1 = x1 - x2, dx2 = x3 - x2, sx = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, sy = y0 - y1 + y2 - y3, det = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / det, k = (dx1 * sy - sx * dy1) / det, M = [[x1 - x0 + g * x1, x3 - x0 + k * x3, x0], [y1 - y0 + g * y1, y3 - y0 + k * y3, y0], [g, k, 1]], turn = rot % 180 !== 0, ow = turn ? H : W, oh = turn ? W : H, out = new Uint8ClampedArray(ow * oh * 4);
  // 出力の画素 → 写真の位置。回転もここに入れて、1 画素ごとの計算を足し算だけにする
  const [ax, ay, ac, bx, by, bc] = { 0: [1 / ow, 0, 0, 0, 1 / oh, 0], 90: [0, 1 / oh, 0, -1 / ow, 0, 1], 180: [-1 / ow, 0, 1, 0, -1 / oh, 1], 270: [0, -1 / oh, 1, 1 / ow, 0, 0] }[rot], N = M.map(([p, q, r]) => [p * ax + q * bx, p * ay + q * by, p * ac + q * bc + r]);
  const [[a, b, c], [d, e, f], [gg, hh, ii]] = N, sc = Math.max(dist([x0, y0], [x1, y1]) / W, dist([x0, y0], [x3, y3]) / H, dist([x3, y3], [x2, y2]) / W, dist([x1, y1], [x2, y2]) / H), mx = w - 1.001, my = h - 1.001, w4 = w * 4;
  // 縮めるときは、1 画素を 4 か所の平均にして、細い字が途切れないようにする
  const ss = sc > 1.35, n = ss ? 4 : 1, inv = 1 / n;
  for (let y = 0, o = 0; y < oh; y++) for (let x = 0; x < ow; x++, o += 4) {
    let r = 0, gr = 0, bl = 0;
    for (let q = 0; q < n; q++) {
      const px = ss ? x + (q & 1 ? .75 : .25) : x + .5, py = ss ? y + (q & 2 ? .75 : .25) : y + .5, z = 1 / (gg * px + hh * py + ii); let X = (a * px + b * py + c) * z - .5, Y = (d * px + e * py + f) * z - .5; X = X < 0 ? 0 : X > mx ? mx : X; Y = Y < 0 ? 0 : Y > my ? my : Y;
      const xi = X | 0, yi = Y | 0, fx = X - xi, fy = Y - yi, i = (yi * w + xi) * 4, j = i + w4, E = fx * fy, B = fx - E, C = fy - E, A = 1 - fx - C;
      r += s[i] * A + s[i + 4] * B + s[j] * C + s[j + 4] * E; gr += s[i + 1] * A + s[i + 5] * B + s[j + 1] * C + s[j + 5] * E; bl += s[i + 2] * A + s[i + 6] * B + s[j + 2] * C + s[j + 6] * E;
    }
    out[o] = r * inv; out[o + 1] = gr * inv; out[o + 2] = bl * inv; out[o + 3] = 255;
  }
  return { data: out, width: ow, height: oh };
}

/* ---------- 見やすくする ---------- */
const luma = (r, g, b) => .3 * r + .59 * g + .11 * b;
/** 縦横に、まわり r 升の最大（min なら最小）を取る。区切りごとの累積を使い、r が大きくても遅くならない */
function spread(g, w, h, r, min) {
  const n = g.length, m = Math.max(w, h), k = 2 * r + 1, L = m + 2 * r + k, a = new Float32Array(L), p = new Float32Array(L), q = new Float32Array(L); if (min) for (let i = 0; i < n; i++) g[i] = -g[i];
  for (let pass = 0; pass < 2; pass++) {
    const len = pass ? h : w, cnt = pass ? w : h, st = pass ? w : 1, sk = pass ? 1 : w, T = Math.ceil((len + 2 * r) / k) * k;
    for (let j = 0; j < cnt; j++) {
      const o = j * sk; a.fill(-1e9, 0, T); for (let i = 0; i < len; i++) a[i + r] = g[o + i * st];
      for (let i = 0; i < T; i++) p[i] = i % k && p[i - 1] > a[i] ? p[i - 1] : a[i]; for (let i = T - 1; i >= 0; i--) q[i] = i % k !== k - 1 && q[i + 1] > a[i] ? q[i + 1] : a[i];
      for (let i = 0; i < len; i++) { const u = q[i], v = p[i + k - 1]; g[o + i * st] = u > v ? u : v; }
    }
  }
  if (min) for (let i = 0; i < n; i++) g[i] = -g[i];
}
function soften(g, w, h, r) {
  const t = new Float32Array(w * h), run = (src, dst, n, m, st, sk) => { for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { let s = 0, c = 0; for (let k = Math.max(0, i - r), e = Math.min(n - 1, i + r); k <= e; k++) { s += src[j * sk + k * st]; c++; } dst[j * sk + i * st] = s / c; } };
  run(g, t, w, h, 1, w); run(t, g, h, w, w, 1);
}
/**
 * 紙（黒板なら板）だけの明るさを、小さな升目で見積もる。影はここに入り、文字は入らない。
 * 写真や塗りつぶしのように紙ではない所は、まわりの紙から埋める
 */
function ground(img, dark) {
  const { data: d, width: w, height: h } = img, c = Math.max(1, Math.round(Math.max(w, h) / 260)), gw = Math.ceil(w / c), gh = Math.ceil(h / c), n = gw * gh, G = [0, 1, 2].map(() => new Float32Array(n));
  for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
    const xa = gx * c, xb = Math.min(w, xa + c), ya = gy * c, yb = Math.min(h, ya + c); let m = 0, k = 0; for (let y = ya; y < yb; y++) for (let x = xa, i = (y * w + x) * 4; x < xb; x++, i += 4) { m += luma(d[i], d[i + 1], d[i + 2]); k++; } m /= k;
    let r = 0, g = 0, b = 0; k = 0; for (let y = ya; y < yb; y++) for (let x = xa, i = (y * w + x) * 4; x < xb; x++, i += 4) { const l = luma(d[i], d[i + 1], d[i + 2]); if (dark ? l <= m + .01 : l >= m - .01) { r += d[i]; g += d[i + 1]; b += d[i + 2]; k++; } }
    const o = gy * gw + gx; G[0][o] = r / k; G[1][o] = g / k; G[2][o] = b / k;
  }
  // 字の太さより広く取って、線を消す（閉じる・開く）
  const R = Math.max(2, Math.round(Math.max(gw, gh) * .022)), dk = !!dark; for (const g of G) { spread(g, gw, gh, R, dk); spread(g, gw, gh, R, !dk); }
  if (!dark) {
    const l = new Float32Array(n); for (let i = 0; i < n; i++) l[i] = luma(G[0][i], G[1][i], G[2][i]); const s = Float32Array.from(l).sort(), P = s[Math.floor(n * .85)], pr = [], pb = []; for (let i = 0; i < n; i++) if (l[i] > P * .6) { pr.push(G[0][i] / (G[1][i] + 1)); pb.push(G[2][i] / (G[1][i] + 1)); }
    const mr = median(pr), mb = median(pb), ok = new Uint8Array(n); let bad = 0; for (let i = 0; i < n; i++) { ok[i] = +(l[i] > P * .24 && Math.abs(G[0][i] / (G[1][i] + 1) - mr) < .26 && Math.abs(G[2][i] / (G[1][i] + 1) - mb) < .3); bad += !ok[i]; }
    if (bad && bad < n * .9) {
      let left = bad; while (left) { const nx = []; for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { const i = y * gw + x; if (ok[i]) continue; const v = [0, 0, 0]; let k = 0; for (let yy = Math.max(0, y - 1); yy <= Math.min(gh - 1, y + 1); yy++) for (let xx = Math.max(0, x - 1); xx <= Math.min(gw - 1, x + 1); xx++) { const j = yy * gw + xx; if (ok[j]) { k++; for (let q = 0; q < 3; q++) v[q] += G[q][j]; } } if (k) nx.push([i, v.map(t => t / k)]); } if (!nx.length) break; for (const [i, v] of nx) { ok[i] = 1; for (let q = 0; q < 3; q++) G[q][i] = v[q]; } left -= nx.length; }
    }
  }
  for (const g of G) { soften(g, gw, gh, 1); soften(g, gw, gh, 1); }
  return { G, gw, gh, c };
}
/** 升目の値を画素ごとになめらかに読みながら、1 行ずつ f(行, 値の並び) を呼ぶ */
function eachRow(bg, w, h, f) {
  const { G, gw, gh, c } = bg, rows = G.map(() => new Float32Array(w)), xi = new Int32Array(w), xf = new Float32Array(w); for (let x = 0; x < w; x++) { const t = clamp((x + .5) / c - .5, 0, gw - 1); xi[x] = Math.min(t | 0, Math.max(0, gw - 2)); xf[x] = t - xi[x]; }
  const s = gw > 1 ? 1 : 0;
  const v = new Float32Array(gw);
  for (let y = 0; y < h; y++) { const t = clamp((y + .5) / c - .5, 0, gh - 1), y0 = t | 0, y1 = Math.min(gh - 1, y0 + 1), fy = t - y0; for (let q = 0; q < G.length; q++) { const g = G[q], r = rows[q], a = y0 * gw, b = y1 * gw; for (let i = 0; i < gw; i++) v[i] = g[a + i] + (g[b + i] - g[a + i]) * fy; for (let x = 0; x < w; x++) { const i = xi[x], l = v[i]; r[x] = l + (v[i + s] - l) * xf[x]; } } f(y, rows); }
}
/** 紙を白（1）とした明るさ x を、b を黒、w を白にして濃さを付ける表（0〜2 を 1024 段） */
const curve = (b, w, g) => { const t = new Uint8ClampedArray(1025); for (let i = 0; i <= 1024; i++) t[i] = 255 * Math.pow(clamp((i / 512 - b) / (w - b), 0, 1), g); return t; };
function flatten(img, tone, sat = 1) {
  const { data: d, width: w, height: h } = img, bg = ground(img, false);
  eachRow(bg, w, h, (y, [R, G, B]) => {
    for (let x = 0, i = y * w * 4; x < w; x++, i += 4) {
      let r = tone[Math.min(1024, d[i] / R[x] * 512 | 0)], g = tone[Math.min(1024, d[i + 1] / G[x] * 512 | 0)], b = tone[Math.min(1024, d[i + 2] / B[x] * 512 | 0)];
      if (sat !== 1) { const l = luma(r, g, b); r = l + (r - l) * sat; g = l + (g - l) * sat; b = l + (b - l) * sat; } d[i] = r; d[i + 1] = g; d[i + 2] = b;
    }
  }); return img;
}
/** 黒板か：地が暗く、字のほうが明るい */
export function isDark(img) {
  const { data: d, width: w, height: h } = img, st = Math.max(1, Math.round(Math.max(w, h) / 700)), c = 12, L = []; let up = 0, dn = 0;
  for (let gy = 0; gy + c * st <= h; gy += c * st) for (let gx = 0; gx + c * st <= w; gx += c * st) { const v = []; for (let y = 0; y < c; y++) for (let x = 0; x < c; x++) { const i = ((gy + y * st) * w + gx + x * st) * 4; v.push(luma(d[i], d[i + 1], d[i + 2])); } const m = median(v); L.push(m); for (const t of v) { if (t > m + 28) up++; else if (t < m - 28) dn++; } }
  if (!L.length) return false; const m = median(L); return m < 70 ? up >= dn * .5 : m < 150 && up > dn * 1.3;
}
/** 黒板の字を、白い地の濃い字に直す。チョークの色みは残す */
function chalk(img) {
  const { data: d, width: w, height: h } = img, bg = ground(img, true), hs = new Uint32Array(256), n = w * h; for (let i = 0; i < n; i++) hs[luma(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]) | 0]++;
  let c = 0, top = 255; while (top > 60 && c < n * .004) c += hs[top--]; const gl = bg.G[1].slice().sort()[bg.G[1].length >> 1], span = Math.max(40, top - gl);
  eachRow(bg, w, h, (y, [R, G, B]) => {
    for (let x = 0, i = y * w * 4; x < w; x++, i += 4) {
      const r = Math.max(0, d[i] - R[x]), g = Math.max(0, d[i + 1] - G[x]), b = Math.max(0, d[i + 2] - B[x]), mx = Math.max(r, g, b), mn = Math.min(r, g, b); let s = clamp((mx / span - .16) / .5, 0, 1); s = Math.pow(s, .8);
      const k = mx ? clamp(((mx - mn) / mx - .22) / .3, 0, 1) * 200 / (mx - mn + 1) : 0; d[i] = 255 - s * (238 - (r - mn) * k); d[i + 1] = 255 - s * (238 - (g - mn) * k * .8); d[i + 2] = 255 - s * (238 - (b - mn) * k);
    }
  }); return img;
}
/** 白黒の 2 値にする。0 が黒、1 が白 */
function binary(img) {
  const { data: d, width: w, height: h } = img, v = new Uint8Array(w * h);
  // 赤や青の字も残るように、いちばん暗い色も見る
  eachRow(ground(img, false), w, h, (y, [R, G, B]) => { for (let x = 0, i = y * w * 4, o = y * w; x < w; x++, i += 4, o++) { const r = d[i] / R[x], g = d[i + 1] / G[x], b = d[i + 2] / B[x]; v[o] = clamp((luma(r, g, b) * .6 + Math.min(r, g, b) * .4) * 200, 0, 255); } });
  // しきい値は、近くのいちばん濃い所で決める。濃い字は細く、薄い字も消さない
  const c = Math.max(2, Math.round(Math.max(w, h) / 400)), gw = Math.ceil(w / c), gh = Math.ceil(h / c), T = new Float32Array(gw * gh).fill(200);
  for (let y = 0, o = 0; y < h; y++) for (let x = 0, g = (y / c | 0) * gw; x < w; x++, o++) { const j = g + (x / c | 0); if (v[o] < T[j]) T[j] = v[o]; }
  spread(T, gw, gh, 2, true); soften(T, gw, gh, 1); for (let i = 0; i < T.length; i++) T[i] = Math.min(174, 200 - (200 - T[i]) * .34);
  const out = new Uint8Array(w * h);
  eachRow({ G: [T], gw, gh, c }, w, h, (y, [t]) => { for (let x = 0, o = y * w; x < w; x++, o++) out[o] = v[o] > t[x] ? 1 : 0; });
  // 1 粒だけの点は、ざらつきとみなして消す
  for (let y = 1; y < h - 1; y++) for (let x = 1, o = y * w + 1; x < w - 1; x++, o++) if (!out[o] && out[o - 1] && out[o + 1] && out[o - w] && out[o + w] && out[o - w - 1] + out[o - w + 1] + out[o + w - 1] + out[o + w + 1] > 2) out[o] = 1;
  return out;
}

export const MODES = ["raw", "doc", "bw", "board"];
/** 見やすさをかける。img は書き換える。白黒は { bits } も返す */
export function enhance(img, mode) {
  if (mode === "doc") return flatten(img, curve(.06, .9, 1.2));
  if (mode === "board") return isDark(img) ? chalk(img) : flatten(img, curve(.04, .87, 1.35), 1.45);
  if (mode === "bw") { const v = binary(img), d = img.data; for (let i = 0, o = 0; i < v.length; i++, o += 4) d[o] = d[o + 1] = d[o + 2] = v[i] ? 255 : 0; return { ...img, bits: v }; }
  return img;
}
/** 1 画素 1 ビットに詰める（PDF の画像の並び） */
export function pack(bits, w, h) {
  const rb = (w + 7) >> 3, out = new Uint8Array(rb * h); for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) if (bits[i]) out[y * rb + (x >> 3)] |= 128 >> (x & 7); return out;
}
