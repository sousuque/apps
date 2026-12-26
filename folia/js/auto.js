// 自動配置。写真の順を変えずに、ページの数がちょうど合う、いちばん点数の小さい並びを選ぶ。乱数は使わない
import { TPL, framesOf, bleedFrame, hidden, dimsOf } from "./geom.js";

export const STYLES = {
  std: { name: "標準", rep: 1.5, every: 10, spread: -3, air: 1, like: {} },
  big: { name: "大きく見せる", rep: 1, every: 6, spread: -9, air: 1, like: { 1: -2.5 } },
  air: { name: "余白を多く", rep: 1, every: 14, spread: 0, air: .6, like: { 2: -3, 3: -3, 9: -3 } },
};
/** 枚数と詰め方から、ページ数の目安（4 の倍数に切り上げ） */
export const suggestPages = (n, rate) => Math.max(4, Math.ceil(Math.round(n * rate * 100) / 100 / 4) * 4);

/**
 * photos の並びを first ページ目から last ページ目までに割り付ける。
 * 戻り値 { units: [ひな形の番号], last } か null（割り付けられない）
 */
export function plan(book, photos, first, last, style = "std") {
  const V = STYLES[style] || STYLES.std, { w: W, h: H } = book.size, n = photos.length, P = last - first + 1; if (!n || P < 1) return null;
  const B = { x: book.margin.in, y: book.margin.out, w: W - book.margin.in - book.margin.out, h: H - book.margin.out * 2 }, B2 = { x: book.margin.out, y: book.margin.out, w: W * 2 - book.margin.out * 2, h: B.h };
  const T = TPL.slice(1, 10).map(t => { const PW = W * t.span; return { ...t, f: framesOf(t.id, t.span === 2 ? B2 : B, book.gap, PW, H, "left").map(F => bleedFrame(F, PW, H)), area: PW * H }; });
  const D = photos.map(p => { const d = dimsOf(p); return { ...d, a: d.w / d.h, day: (p.at || "").slice(0, 10) }; });
  /* 写真 i から始めて、ひな形 t に入れたときの点。前のひな形とページの位置によらない分 */
  const base = T.map(t => D.map((_, i) => {
    if (i + t.n > n || t.span === 2 && D[i].a < 1.2) return Infinity; let c = V.like[t.id] || 0;
    t.f.forEach((F, j) => {
      const q = D[i + j], hid = hidden(q.w, q.h, F), full = t.fit === "cover", cov = full || t.fit === "auto" && hid <= .2;
      if (full) c += 12 * hid * hid + (hid > .35 ? 6 : 0); else if (t.fit === "contain") c += V.air * 2 * (1 - F.w * F.h * (1 - hid) / t.area); else c += hid <= .2 ? 12 * hid * hid : 1.2 * hid;
      if (q.w / ((cov ? Math.max(F.w, F.h * q.a) : Math.min(F.w, F.h * q.a)) / 25.4) < 200) c += 5;
      if (j && q.day !== D[i + j - 1].day) c += 2;
    });
    if (t.span === 2) c += t.id === 8 ? .5 : 1.5; return c;
  }));
  const N = T.length + 1, S = (P + 1) * N, cost = new Float64Array((n + 1) * S).fill(Infinity), from = new Int32Array(cost.length).fill(-1), at = (i, p, q) => i * S + p * N + q;
  cost[at(0, 0, N - 1)] = 0;
  for (let i = 0; i < n; i++) for (let p = 0; p < P; p++) for (let q = 0; q < N; q++) {
    const c0 = cost[at(i, p, q)]; if (c0 === Infinity) continue;
    for (let k = 0; k < T.length; k++) {
      const t = T[k], no = first + p; let c = base[k][i]; if (c === Infinity || p + t.span > P || t.span === 2 && no % 2) continue;
      if (t.span === 2) c += no % V.every === 0 ? V.spread : 4; if (k === q) c += V.rep;
      const z = at(i + t.n, p + t.span, k); if (c0 + c < cost[z] - 1e-9) { cost[z] = c0 + c; from[z] = at(i, p, q); }
    }
  }
  let e = -1, best = Infinity; for (let q = 0; q < T.length; q++) { const z = at(n, P, q); if (cost[z] < best) { best = cost[z]; e = z; } } if (e < 0) return null;
  const units = []; while (from[e] >= 0) { units.push(T[e % N].id); e = from[e]; } return { units: units.reverse(), last };
}
/** 指定の数に割り付けられなければ、いちばん近い数を探す */
export function planNear(book, photos, first, last, style) {
  const lo = first + Math.ceil(photos.length / 4) - 1; if (last < lo) last = lo;
  const hi = first + photos.length * 2; if (last > hi) last = hi;
  for (let d = 0; d <= photos.length * 2; d++) for (const l of d ? [last - d, last + d] : [last]) { if (l < lo) continue; const r = plan(book, photos, first, l, style); if (r) return r; }
  return null;
}
