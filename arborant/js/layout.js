// 配置。段ごとに「文字の帯」と「枝の帯」を分け、部分木どうしは帯ごとの左右の端で詰める。
// 枝は枝の帯だけを、文字は文字の帯だけを使うので、文字と枝は重ならない。
import { parseLabel, labelOf, nameOf } from "./label.js";
import { shape } from "./font.js";

export const STYLE = { latin: "serif", ja: "mincho", size: 20, gapX: 24, gapY: 36, angle: 62, line: 1.3, ink: "#16181d", leafInk: "#16181d", edge: "#16181d", arrow: "#1f4d5c", bg: "#ffffff", leaf: "stay" };
const CJKEND = /[\u3000-\u30FF\u3400-\u9FFF\uFF00-\uFFEF]$/, CJKTOP = /^[\u3000-\u30FF\u3400-\u9FFF\uFF00-\uFFEF]/;

/** 図を配置する。戻り値 { box: { x, y, w, h }, texts, lines, tris, arrows, nodes: Map(id → 枠), need, miss } */
export function layout(fig, style, { number = "" } = {}) {
  const st = { ...STYLE, ...style }, need = new Set(), miss = new Set(), S = st.size;
  const sh = (ast, size, base) => { const r = shape(ast, st, size, need, base); r.miss.forEach(c => miss.add(c)); return r; };
  const gsize = S * .78, dots = [];

  /* 1 描くものの木。o = { node, d: 段, kids, w, gw: グロスの幅, … } */
  const word = n => { const s = sh(labelOf(n)), g = n.g ? sh(parseLabel(n.g), gsize) : null; return { node: n, s, g, w: Math.max(s.w, g?.w || 0) }; };
  const flat = n => n.c.flatMap(c => c.k === "w" ? [c] : c.c.length ? flat(c) : [c]);
  let deep = 0;
  const make = (n, d) => {
    deep = Math.max(deep, d); const o = { d, kids: [], x: 0 };
    if (n.k === "w") return Object.assign(o, { leaf: true, row: [word(n)] });
    Object.assign(o, { node: n, s: sh(labelOf(n)) });
    if (n.tri) { deep = Math.max(deep, d + 1); const row = flat(n).map(word); o.tri = true; o.kids = [{ d: d + 1, kids: [], x: 0, leaf: true, under: true, row }]; }
    else o.kids = n.c.map(c => make(c, d + 1));
    if (!o.kids.length) { o.leaf = true; o.row = [{ node: n, s: o.s, g: null, w: o.s.w, name: true }]; }
    return o;
  };
  const root = make(fig.tree, 0), bottom = st.leaf === "bottom";
  const all = []; (function go(o) { if (o.leaf && bottom) o.d2 = deep; else o.d2 = o.d; all.push(o); o.kids.forEach(go); })(root);
  for (const o of all) {
    if (o.leaf) {
      let x = 0; o.row.forEach((q, i) => { if (i) x += CJKEND.test(nameOf(o.row[i - 1].node)) && CJKTOP.test(nameOf(q.node)) && !q.g && !o.row[i - 1].g ? 0 : S * .32; q.x = x + q.w / 2; x += q.w; });
      o.w = Math.max(x, o.under ? S * 1.1 : S * .5); o.row.forEach(q => { q.x -= x / 2; });
    } else o.w = Math.max(o.s.w, S * .5);
  }
  /* 2 段の高さ */
  const N = deep + 1, asc = Array(N).fill(S * .92), desc = Array(N).fill(S * .34), gl = Array(N).fill(0);
  for (const o of all) for (const q of o.leaf ? o.row : [o]) { asc[o.d2] = Math.max(asc[o.d2], q.s.asc); desc[o.d2] = Math.max(desc[o.d2], q.s.desc); if (q.g) gl[o.d2] = Math.max(gl[o.d2], q.g.asc + q.g.desc + S * .1); }

  for (let l = 0; l < N; l++) { asc[l] += st.line / 2 + .5; desc[l] += st.line / 2 + .5; } // 線の端が文字に触れないように
  /* 矢印の付く節。省略した中の節には図がないので、いちばん近い、描いてある祖先に付ける */
  const drawn = new Set(all.flatMap(o => o.leaf ? [...o.row.map(q => q.node.id), ...(o.node ? [o.node.id] : [])] : [o.node.id]));
  const shown = id => { let hit = null; (function f(n, near) { const s = drawn.has(n.id) ? n.id : near; if (n.id === id) { hit = s; return; } n.c.forEach(c => f(c, s)); })(fig.tree, null); return hit; };
  const links = fig.arrows.map(a => ({ a, f: shown(a.from), t: shown(a.to) })).filter(q => q.f && q.t && q.f !== q.t);
  const ends = new Map(); for (const q of links) for (const id of [q.f, q.t]) ends.set(id, (ends.get(id) || 0) + 1);

  /* 3 左右の詰め。帯 2l は文字、2l+1 はグロスと枝。端は、その節の中心からの隔たり */
  const pad = st.line / 2 + 2;
  const put = (L, R, b, l, r) => { if (L[b] === undefined || l < L[b]) L[b] = l; if (R[b] === undefined || r > R[b]) R[b] = r; };
  /* 矢印を下ろす通り道を、部分木の下に空けておく */
  const lane = (L, R, id, x) => { const n = ends.get(id); if (n) for (let b = L.length; b < 2 * N; b++) put(L, R, b, x - 7 * n, x + 7 * n); };
  const pack = o => {
    const L = [], R = [];
    if (o.leaf) {
      put(L, R, 2 * o.d2, -o.w / 2, o.w / 2); if (o.row.some(q => q.g)) put(L, R, 2 * o.d2 + 1, -o.w / 2, o.w / 2);
      const side = o.under ? o.w / 2 + pad : pad; for (let b = 2 * o.d; b < 2 * o.d2; b++) put(L, R, b, -side, side); // 最下段まで下ろす線の通り道
      const n = L.length; for (const q of o.row) if (ends.has(q.node.id)) { const k = ends.get(q.node.id); for (let b = n; b < 2 * N; b++) put(L, R, b, q.x - 7 * k, q.x + 7 * k); }
      return { L, R };
    }
    const C = [], D = [], ks = o.kids.map(pack);
    o.kids.forEach((k, i) => {
      const c = ks[i]; let x = i ? -Infinity : 0;
      if (i) for (let b = 0; b < c.L.length; b++) if (c.L[b] !== undefined && D[b] !== undefined) x = Math.max(x, D[b] + st.gapX - c.L[b]);
      k.x = x; for (let b = 0; b < c.L.length; b++) if (c.L[b] !== undefined) put(C, D, b, c.L[b] + x, c.R[b] + x);
    });
    const mid = (o.kids[0].x + o.kids.at(-1).x) / 2; o.kids.forEach(k => { k.x -= mid; });
    for (let b = 0; b < C.length; b++) if (C[b] !== undefined) put(L, R, b, C[b] - mid, D[b] - mid);
    put(L, R, 2 * o.d, -o.w / 2, o.w / 2);
    const f = gl[o.d] / (gl[o.d] + st.gapY), e = o.tri ? o.kids[0].w / 2 : 0; // グロスの横を通る間の、枝の広がり
    put(L, R, 2 * o.d + 1, (o.kids[0].x - e) * f - pad, (o.kids.at(-1).x + e) * f + pad);
    lane(L, R, o.node.id, 0);
    return { L, R };
  };
  pack(root);

  /* 4 縦の位置。枝が決めた角度より寝ないように、段の間を広げる */
  const gap = Array(N).fill(st.gapY), tan = Math.tan(st.angle * Math.PI / 180);
  for (const o of all) if (!o.leaf && !o.tri) for (const k of o.kids) gap[o.d] = Math.max(gap[o.d], Math.abs(k.x) / tan - gl[o.d]);
  const base = [], top = [], bot = []; let y = 0;
  for (let l = 0; l < N; l++) { top[l] = y; base[l] = y + asc[l]; bot[l] = base[l] + desc[l]; y = bot[l] + gl[l] + gap[l]; }

  /* 5 絵にする */
  const texts = [], lines = [], tris = [], arrows = [], nodes = new Map(), boxes = [];
  const text = (id, kind, s, cx, by, fill) => { const t = { id, kind, s, x: cx - s.w / 2, y: by, fill }; texts.push(t); boxes.push({ x: t.x, y: by - s.asc, w: s.w, h: s.asc + s.desc, id, kind }); return t; };
  (function draw(o, x) {
    o.X = x; const l = o.d2;
    if (o.leaf) for (const q of o.row) {
      const cx = x + q.x, by = base[l]; text(q.node.id, q.name ? "name" : "word", q.s, cx, by, q.name ? st.ink : st.leafInk);
      if (q.g) text(q.node.id, "gloss", q.g, cx, bot[l] + S * .1 + q.g.asc, st.leafInk);
      nodes.set(q.node.id, { x: cx - q.w / 2, y: top[l], w: q.w, h: bot[l] - top[l] + (q.g ? gl[l] : 0), cx, bottom: q.g ? bot[l] + S * .1 + q.g.asc + q.g.desc : bot[l], lo: cx - q.w / 2, hi: cx + q.w / 2, low: q.g ? bot[l] + gl[l] : bot[l] });
      dots.push({ id: q.node.id, x: cx });
    }
    else {
      text(o.node.id, "name", o.s, x, base[l], st.ink); const me = { x: x - o.w / 2, y: top[l], w: o.w, h: bot[l] - top[l], cx: x, bottom: bot[l] }; nodes.set(o.node.id, me); /* 名前のない節では、枝をつなぐ */ if (!o.s.runs.length) lines.push({ id: o.node.id, pts: [[x, top[l]], [x, bot[l]]] }); let lo = me.x, hi = me.x + me.w, low = bot[l];
      for (const k of o.kids) {
        const kx = x + k.x; draw(k, kx);
        if (o.tri) { tris.push({ id: o.node.id, pts: [[x, bot[l]], [kx - k.w / 2, top[k.d2] - 1], [kx + k.w / 2, top[k.d2] - 1]] }); }
        else { const p = [[x, bot[l]], [kx, top[k.d]]]; if (k.d2 > k.d) { if (Math.abs(kx - x) < .01) p[1] = [kx, top[k.d2]]; else p.push([kx, top[k.d2]]); } lines.push({ id: k.leaf ? k.row[0].node.id : k.node.id, pts: p }); }
        const a = k.leaf ? { lo: kx - k.w / 2, hi: kx + k.w / 2, low: Math.max(bot[k.d2], ...k.row.map(q => nodes.get(q.node.id).low)) } : nodes.get(k.node.id); lo = Math.min(lo, a.lo); hi = Math.max(hi, a.hi); low = Math.max(low, a.low);
      }
      Object.assign(me, { lo, hi, low });
    }
  })(root, 0);

  /* 6 矢印。まっすぐ下ろしてから、間にあるものすべての下を回る */
  const segs = [...lines.flatMap(l => l.pts.slice(1).map((p, i) => [l.pts[i], p])), ...tris.flatMap(t => [[t.pts[0], t.pts[1]], [t.pts[0], t.pts[2]], [t.pts[1], t.pts[2]]])];
  const used = [];
  const anchor = id => {
    const n = nodes.get(id), inside = b => b.x >= n.lo - .5 && b.x + b.w <= n.hi + .5 && b.y >= n.y - .5 && b.y <= n.low;
    const at = x => { let yb = n.bottom; for (const b of boxes) if (inside(b) && x > b.x - 3 && x < b.x + b.w + 3) yb = Math.max(yb, b.y + b.h); for (const [p, q] of segs) { const l = Math.min(p[0], q[0]), r = Math.max(p[0], q[0]); if (x >= l - 2 && x <= r + 2 && l >= n.lo - 1 && r <= n.hi + 1 && Math.min(p[1], q[1]) >= n.y) yb = Math.max(yb, r - l < .1 ? Math.max(p[1], q[1]) : p[1] + (q[1] - p[1]) * Math.min(1, Math.max(0, (x - p[0]) / (q[0] - p[0]))) + 3); } return yb + 4; };
    const free = (x, y0) => !boxes.some(b => x > b.x - 3 && x < b.x + b.w + 3 && b.y + b.h > y0) && !segs.some(([p, q]) => { const l = Math.min(p[0], q[0]), r = Math.max(p[0], q[0]); if (x < l - 2 || x > r + 2) return false; const yy = r - l < .1 ? Math.max(p[1], q[1]) : p[1] + (q[1] - p[1]) * (x - p[0]) / (q[0] - p[0]); return yy > y0; });
    const c = (n.lo + n.hi) / 2, cand = [...(n.low > n.bottom + 1 ? [c, n.cx] : [n.cx]), ...dots.filter(d => d.x >= n.lo && d.x <= n.hi).map(d => d.x).sort((a, b) => Math.abs(a - c) - Math.abs(b - c))];
    for (let k = 1; k < 6; k++) cand.push(n.cx + (n.w / 2 - 2) * k / 5, n.cx - (n.w / 2 - 2) * k / 5);
    cand.push(n.lo - st.gapX / 2, n.hi + st.gapX / 2);
    for (const x0 of cand) for (const dx of [0, 7, -7, 14, -14]) { const x = x0 + dx, y0 = at(x); if (!used.some(u => Math.abs(u - x) < 6) && free(x, y0)) { used.push(x); return [x, y0]; } }
    used.push(n.cx); return [n.cx, at(n.cx)];
  };
  const list = links.map(q => ({ ...q, p: anchor(q.f), q: anchor(q.t) })).sort((a, b) => Math.abs(a.p[0] - a.q[0]) - Math.abs(b.p[0] - b.q[0]));
  const past = [], posts = list.flatMap(q => [q.p[0], q.q[0]]);
  /* 矢印の説明を、どの矢印の縦の線にも掛からない、いちばん近い所に置く */
  const slot = (x, w) => [x, ...posts.flatMap(v => [v - w, v + w])].filter(c => !posts.some(v => Math.abs(v - c) < w - .01)).sort((a, b) => Math.abs(a - x) - Math.abs(b - x))[0] ?? x;
  for (const { a, p, q } of list) {
    const x0 = Math.min(p[0], q[0]), x1 = Math.max(p[0], q[0]), s = a.label ? sh(parseLabel(a.label), gsize) : null, at = s ? slot((x0 + x1) / 2, s.w / 2 + 5) : 0;
    const l = s ? Math.min(x0, at - s.w / 2) : x0, r = s ? Math.max(x1, at + s.w / 2) : x1; let yb = Math.max(p[1], q[1]);
    for (const b of boxes) if (b.kind !== "arrow" && b.x < r + 4 && b.x + b.w > l - 4) yb = Math.max(yb, b.y + b.h + 4);
    for (const [u, v] of segs) if (Math.min(u[0], v[0]) < r + 2 && Math.max(u[0], v[0]) > l - 2) yb = Math.max(yb, u[1], v[1]);
    let h = Math.min(70, 16 + (x1 - x0) * .14) + (a.depth || 0);
    for (const z of past) if (z.l < r + 4 && z.r > l - 4) h = Math.max(h, z.low + 12 - yb);
    const c = yb + h * 4 / 3, hw = S * .2;
    arrows.push({ id: a.id, dash: a.dash, both: a.both, x1: p[0], y1: p[1], x2: q[0], y2: q[1], yb, c, h, head: hw });
    let low = yb + h + st.line; if (s) { text(a.id, "note", s, at, low + 3 + s.asc, st.arrow); low += 3 + s.asc + s.desc; }
    past.push({ l, r, low }); boxes.push({ x: l - hw, y: yb, w: r - l + 2 * hw, h: low - yb, kind: "arrow", id: a.id });
  }

  /* 7 訳文と番号 */
  let x0 = Math.min(...boxes.map(b => b.x), ...tris.flatMap(t => t.pts.map(p => p[0]))), x1 = Math.max(...boxes.map(b => b.x + b.w), ...tris.flatMap(t => t.pts.map(p => p[0]))), y1 = Math.max(...boxes.map(b => b.y + b.h));
  const mid = (x0 + x1) / 2;
  for (const s of (fig.trans || "").split("\n").filter(q => q.trim())) { const q = sh(parseLabel(s.trim()), S * .9); y1 += S * (texts.at(-1)?.kind === "trans" ? .15 : .7) + q.asc; text("", "trans", q, mid, y1, st.ink); y1 += q.desc; x0 = Math.min(x0, mid - q.w / 2); x1 = Math.max(x1, mid + q.w / 2); }
  if (number) { const q = sh([{ x: number }]); x0 -= q.w + S * 1.4; texts.push({ id: "", kind: "number", s: q, x: x0, y: base[0], fill: st.ink }); }
  const m = Math.ceil(S * .8), box = { x: x0 - m, y: -m, w: x1 - x0 + 2 * m, h: y1 + 2 * m };
  return { box, texts, lines, tris, arrows, nodes, need, miss: [...miss], st, base, deep };
}

/** いくつかの図を縦に並べる。戻り値 { w, h, parts: [{ lay, x, y }] } */
export function stack(lays, gap = 28) {
  const hasNum = lays.some(l => l.texts.some(t => t.kind === "number")); let y = 0, w = 0; const parts = [];
  for (const lay of lays) { parts.push({ lay, x: -lay.box.x, y: y - lay.box.y }); w = Math.max(w, lay.box.w); y += lay.box.h + gap; }
  if (!hasNum) for (const p of parts) p.x += (w - p.lay.box.w) / 2;
  return { w, h: Math.max(1, y - gap), parts };
}
/** 矢印の線（SVG のパス）と、矢じり */
export function arrowPath(a, X = 0, Y = 0) {
  const f = v => +(v).toFixed(2), k = a.head, tip = (x, y) => `M${f(X + x - k)} ${f(Y + y + k * 1.7)}L${f(X + x)} ${f(Y + y)}L${f(X + x + k)} ${f(Y + y + k * 1.7)}`;
  return { d: `M${f(X + a.x1)} ${f(Y + a.y1)}L${f(X + a.x1)} ${f(Y + a.yb)}C${f(X + a.x1)} ${f(Y + a.c)} ${f(X + a.x2)} ${f(Y + a.c)} ${f(X + a.x2)} ${f(Y + a.yb)}L${f(X + a.x2)} ${f(Y + a.y2)}`, head: tip(a.x2, a.y2) + (a.both ? tip(a.x1, a.y1) : "") };
}
