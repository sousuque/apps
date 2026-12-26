// ページの並べ方：1 回の操作で進む「段」の一覧と、画面の中の置き場所。画面に触れない
//   flat は、通して見るページの一覧 [{ s: 何曲目, p: 曲の中のページ, w, h, crop, cut }]（crop は、今見せる範囲）
//   段 { k: "page", a: [i] } 1 ページ / { k: "part", a: [i], b: 0 上・1 下 } 上下に分けた片方 / { k: "two", a: [左, 右 か null] } 見開き / { k: "split", a: [次, 今] } 上半分だけ次のページ

const boxW = p => (p.crop[2] - p.crop[0]) * p.w, boxH = p => (p.crop[3] - p.crop[1]) * p.h;
/** 分ける所が、見せる範囲の中ほどから外れていたら真ん中にする */
export const cutOf = p => { const k = (p.cut - p.crop[1]) / (p.crop[3] - p.crop[1]); return k > .25 && k < .75 ? p.cut : (p.crop[1] + p.crop[3]) / 2; };
const partOf = (p, b) => b === 0 ? [p.crop[0], p.crop[1], p.crop[2], cutOf(p)] : [p.crop[0], cutOf(p), p.crop[2], p.crop[3]];
const partScale = (p, W, H) => { const c = cutOf(p); return Math.min(W / boxW(p), H / (Math.max(c - p.crop[1], p.crop[3] - c) * p.h)); };

/** 表示のしかたを、画面の大きさから決める */
export function autoMode(W, H, phone) { if (phone) return "half"; return W > H ? "two" : "one"; }
export const isPhone = (W, H) => Math.min(W, H) < 560;

export function buildSteps(flat, { mode, W, H, half }) {
  const out = [], n = flat.length;
  for (let i = 0; i < n;) {
    const p = flat[i], next = flat[i + 1]?.s === p.s ? i + 1 : -1;
    if (mode === "two") {
      out.push({ k: "two", a: [i, next < 0 ? null : next] }); i += next < 0 ? 1 : 2;
      if (half && next >= 0 && flat[i]?.s === p.s) out.push({ k: "two", a: [i, next], mid: true }); // 左だけ先に次へ。右はまだ弾いている
    } else if (mode === "half") {
      // 分けても大きくならないなら（縦のスマホなど）、分けずに見せる
      if (boxH(p) * partScale(p, W, H) <= H + 1) out.push({ k: "page", a: [i] }); else out.push({ k: "part", a: [i], b: 0 }, { k: "part", a: [i], b: 1 }); i++;
    } else { out.push({ k: "page", a: [i] }); if (half && next >= 0) out.push({ k: "split", a: [next, i], mid: true }); i++; }
  }
  return out;
}
/** ページ i（b は上下）を見せる段。めくる途中の段は選ばない */
export function findStep(steps, i, b = 0) {
  let near = 0; for (let k = 0; k < steps.length; k++) { const s = steps[k]; if (s.mid) continue; if (s.a.includes(i)) { if (s.k !== "part" || s.b === b) return k; near = k; } } return near;
}
/** 段が代表するページ。めくる途中は、まだ弾いているページ */
export const anchor = s => ({ i: s.k === "split" ? s.a[1] : s.mid ? s.a[1] : s.a[0], b: s.b || 0 });

const slot = (p, i, src, k, x, y) => ({ i, src, x, y, w: (src[2] - src[0]) * p.w * k, h: (src[3] - src[1]) * p.h * k });
/** 段の中のページの置き場所。{ i, src: 見せる範囲（割合）, x, y, w, h: 画面での位置 } */
export function place(step, flat, { W, H, gap = 2 }) {
  const fit = (i, x, w, side = .5) => { const p = flat[i], k = Math.min(w / boxW(p), H / boxH(p)); return slot(p, i, p.crop, k, x + (w - boxW(p) * k) * side, (H - boxH(p) * k) / 2); };
  if (step.k === "page") return [fit(step.a[0], 0, W)];
  if (step.k === "two") { const w = (W - gap) / 2, out = [fit(step.a[0], 0, w, 1)]; if (step.a[1] != null) out.push(fit(step.a[1], w + gap, w, 0)); return out; }
  if (step.k === "part") { const p = flat[step.a[0]], k = partScale(p, W, H), s = slot(p, step.a[0], partOf(p, step.b), k, 0, 0); return [{ ...s, x: (W - s.w) / 2, y: (H - s.h) / 2 }]; }
  // 上は次のページ、下は今のページ。今のページの段の切れ目で分ける
  const [n, c] = step.a, B = fit(c, 0, W), T = fit(n, 0, W), pc = flat[c], line = B.y + (cutOf(pc) - pc.crop[1]) / (pc.crop[3] - pc.crop[1]) * B.h, v = s => s.src[1] + (line - s.y) / s.h * (s.src[3] - s.src[1]), t = v(T), out = [];
  if (line > T.y) { const y1 = Math.min(t, T.src[3]); out.push({ ...T, src: [T.src[0], T.src[1], T.src[2], y1], h: (y1 - T.src[1]) / (T.src[3] - T.src[1]) * T.h }); }
  const m = cutOf(pc); out.push({ ...B, src: [B.src[0], m, B.src[2], B.src[3]], y: line, h: B.y + B.h - line }); return out;
}
/** 画面の点 → ページの割合、とその逆 */
export const toPage = (s, x, y) => [s.src[0] + (x - s.x) / s.w * (s.src[2] - s.src[0]), s.src[1] + (y - s.y) / s.h * (s.src[3] - s.src[1])];
export const toView = (s, u, v) => [s.x + (u - s.src[0]) / (s.src[2] - s.src[0]) * s.w, s.y + (v - s.src[1]) / (s.src[3] - s.src[1]) * s.h];
/** ページ全体を置いたときの幅（画面の画素） */
export const fullW = s => s.w / (s.src[2] - s.src[0]);
