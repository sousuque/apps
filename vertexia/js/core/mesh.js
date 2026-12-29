/* 編集用の形（ハーフエッジ）。DOM を使わない。
   書き込みはすべて set を通し、前後の値を記録する。取り消しは、その値を書き戻すだけなので、必ず元と同じになる。 */
import { triangulate } from './tri.js';
class Col {
  constructor(T, cap = 64) { this.a = new T(cap); this.n = 0; }
  need(n) { if (n > this.a.length) { const b = new this.a.constructor(Math.max(n, this.a.length * 2)); b.set(this.a.subarray(0, this.n)); this.a = b; } }
}
export const NAMES = ['pos', 'vh', 'hv', 'hn', 'hp', 'ht', 'hf', 'fh'];
export class Mesh {
  constructor() {
    this.c = NAMES.map(n => new Col(n === 'pos' ? Float64Array : Int32Array));
    this.undoList = []; this.redoList = []; this.log = null;
  }
  get pos() { return this.c[0].a; } get vh() { return this.c[1].a; } get hv() { return this.c[2].a; } get hn() { return this.c[3].a; }
  get hp() { return this.c[4].a; } get ht() { return this.c[5].a; } get hf() { return this.c[6].a; } get fh() { return this.c[7].a; }
  get nv() { return this.c[1].n; } get nh() { return this.c[2].n; } get nf() { return this.c[7].n; }

  /* ---------- 記録 ---------- */
  set(k, i, v) {
    const c = this.c[k], o = i < c.n ? c.a[i] : 0;
    if (i >= c.n) { c.need(i + 1); c.n = i + 1; } else if (Object.is(o, v)) return;
    if (this.log) { this.log.k.push(k); this.log.i.push(i); this.log.o.push(o); this.log.v.push(v); }
    c.a[i] = v;
  }
  commit(name, fn) {
    const n0 = this.c.map(c => c.n); this.log = { k: [], i: [], o: [], v: [] };
    try { fn(); } catch (e) { const l = this.log; this.log = null; this.play(this.pack(name, l, n0), true); throw e; }
    const e = this.pack(name, this.log, n0); this.log = null;
    this.undoList.push(e); this.redoList.length = 0; return e;
  }
  pack(name, l, n0) { return { name, n0, n1: this.c.map(c => c.n), k: Uint8Array.from(l.k), i: Uint32Array.from(l.i), o: Float64Array.from(l.o), v: Float64Array.from(l.v) }; }
  play(e, back) {
    const n = back ? e.n0 : e.n1, len = e.k.length;
    if (!back) this.c.forEach((c, k) => c.need(n[k]));
    if (back) for (let j = len - 1; j >= 0; j--) this.c[e.k[j]].a[e.i[j]] = e.o[j];
    else for (let j = 0; j < len; j++) this.c[e.k[j]].a[e.i[j]] = e.v[j];
    this.c.forEach((c, k) => { c.n = n[k]; });
  }
  undo() { const e = this.undoList.pop(); if (!e) return false; this.play(e, true); this.redoList.push(e); return true; }
  redo() { const e = this.redoList.pop(); if (!e) return false; this.play(e, false); this.undoList.push(e); return true; }
  historyBytes() { return [...this.undoList, ...this.redoList].reduce((s, e) => s + e.k.length * 21, 0); }

  /* ---------- 作る ---------- */
  addVert(x, y, z) { const v = this.nv; this.set(0, v * 3, x); this.set(0, v * 3 + 1, y); this.set(0, v * 3 + 2, z); this.set(1, v, -1); return v; }
  addHalf(v, f) { const h = this.nh; this.set(2, h, v); this.set(3, h, -1); this.set(4, h, -1); this.set(5, h, -1); this.set(6, h, f); return h; }
  link(a, b) { this.set(3, a, b); this.set(4, b, a); }
  pair(a, b) { if (a >= 0) this.set(5, a, b); if (b >= 0) this.set(5, b, a); }
  static from(pos, faces) {
    const m = new Mesh(); for (let i = 0; i < pos.length; i += 3) m.addVert(pos[i], pos[i + 1], pos[i + 2]);
    const N = pos.length / 3, E = new Map(); m.extra = 0; // extra: 1 つの辺に 3 つ以上の面が付くか、向きがそろわない所
    for (const f of faces) {
      const F = m.nf, hs = f.map(v => m.addHalf(v, F)); m.set(7, F, hs[0]);
      for (let i = 0; i < f.length; i++) {
        const h = hs[i], a = f[i], b = f[(i + 1) % f.length]; m.link(h, hs[(i + 1) % f.length]); m.set(1, a, h);
        const t = E.get(b * N + a); if (t !== undefined && m.ht[t] < 0) m.pair(h, t); if (E.has(a * N + b)) m.extra++; else E.set(a * N + b, h);
      }
    }
    return m;
  }

  /* ---------- 読む ---------- */
  loop(f) { const r = [], s = this.fh[f]; let h = s; do { r.push(h); h = this.hn[h]; } while (h !== s); return r; }
  verts(f) { return this.loop(f).map(h => this.hv[h]); }
  *faces() { for (let f = 0; f < this.nf; f++) if (this.fh[f] >= 0) yield f; }
  tris() { const o = []; for (const f of this.faces()) for (const t of triangulate(this.verts(f), this.pos)) o.push(...t); return o; }
  volume(t = this.tris()) { const p = this.pos; let s = 0; for (let i = 0; i < t.length; i += 3) { const [a, b, c] = [t[i] * 3, t[i + 1] * 3, t[i + 2] * 3];
    s += p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) - p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]); } return s / 6; }
  openEdges() { let n = 0; for (let h = 0; h < this.nh; h++) if (this.hf[h] >= 0 && this.ht[h] < 0) n++; return n; }
  check() {
    const bad = [], { hv, hn, hp, ht, hf, vh, fh } = this; const say = (...a) => { if (bad.length < 5) bad.push(a.join(' ')); };
    for (let h = 0; h < this.nh; h++) {
      if (hf[h] < 0) continue;
      if (hn[hp[h]] !== h || hp[hn[h]] !== h) say('つながり', h);
      if (hf[hn[h]] !== hf[h]) say('面', h); if (fh[hf[h]] < 0) say('消えた面', h); if (vh[hv[h]] < 0) say('消えた頂点', h);
      const t = ht[h]; if (t >= 0 && (ht[t] !== h || hf[t] < 0 || hv[t] !== hv[hn[h]] || hv[h] !== hv[hn[t]])) say('向かい', h, t);
      if (hv[h] === hv[hn[h]]) say('長さのない辺', h);
    }
    for (const f of this.faces()) if (hf[fh[f]] !== f || this.loop(f).length < 3) say('面の始まり', f);
    for (let v = 0; v < this.nv; v++) if (vh[v] >= 0 && (hf[vh[v]] < 0 || hv[vh[v]] !== v)) say('頂点の始まり', v);
    return bad;
  }
  hash() { let h = 2166136261; for (const c of this.c) { const b = new Uint32Array(c.a.buffer, 0, c.n * c.a.BYTES_PER_ELEMENT / 4); h = Math.imul(h ^ c.n, 16777619); for (let i = 0; i < b.length; i++) h = Math.imul(h ^ b[i], 16777619); } return h >>> 0; }

  /* ---------- 編集 ---------- */
  move(vs, d) { for (const v of vs) for (let k = 0; k < 3; k++) this.set(0, v * 3 + k, this.pos[v * 3 + k] + d[k]); }
  extrude(faces, d) {
    const F = new Set(faces), edge = [], nv = new Map(), side = new Map();
    for (const f of F) for (const h of this.loop(f)) if (this.ht[h] < 0 || !F.has(this.hf[this.ht[h]])) edge.push(h);
    const next = new Map(edge.map(h => { let g = this.hn[h]; while (!(this.ht[g] < 0 || !F.has(this.hf[this.ht[g]]))) g = this.hn[this.ht[g]]; return [h, g]; }));
    const twin = new Map(edge.map(h => [h, this.ht[h]])), org = new Map(edge.map(h => [h, this.hv[h]]));
    for (const h of edge) { const a = org.get(h); if (!nv.has(a)) nv.set(a, this.addVert(...this.pos.subarray(a * 3, a * 3 + 3))); }
    const inner = new Set(); for (const f of F) for (const h of this.loop(f)) { const v = this.hv[h]; if (nv.has(v)) this.set(2, h, nv.get(v)); inner.add(this.hv[h]); }
    for (const h of edge) {
      const a = org.get(h), b = org.get(next.get(h)), q = this.nf, s = [a, b, nv.get(b), nv.get(a)].map(v => this.addHalf(v, q)); this.set(7, q, s[0]);
      s.forEach((x, i) => this.link(x, s[(i + 1) % 4])); this.pair(s[0], twin.get(h)); this.pair(s[2], h); this.set(1, a, s[0]); this.set(1, nv.get(a), h); side.set(h, s);
    }
    for (const h of edge) this.pair(side.get(h)[1], side.get(next.get(h))[3]);
    this.move(inner, d); return [...inner];
  }
  splitEdge(h) { // h の途中に頂点を足し、新しい半分（後ろ側）を返す
    const t = this.ht[h], a = this.hv[h], b = this.hv[this.hn[h]], p = this.pos, m = this.addVert(...[0, 1, 2].map(k => (p[a * 3 + k] + p[b * 3 + k]) / 2));
    const h2 = this.addHalf(m, this.hf[h]), n = this.hn[h]; this.link(h, h2); this.link(h2, n); this.set(1, m, h2);
    if (t >= 0) { const t2 = this.addHalf(m, this.hf[t]), tn = this.hn[t]; this.link(t, t2); this.link(t2, tn); this.pair(h, t2); this.pair(h2, t); }
    return h2;
  }
  splitFace(a, b) { // 同じ面の半辺 a と b の始点どうしを結ぶ
    const f = this.hf[a], g = this.nf, pa = this.hp[a], pb = this.hp[b], x = this.addHalf(this.hv[a], f), y = this.addHalf(this.hv[b], g);
    this.link(pa, x); this.link(x, b); this.link(pb, y); this.link(y, a); this.pair(x, y); this.set(7, f, x); this.set(7, g, y);
    let h = a; do { this.set(6, h, g); h = this.hn[h]; } while (h !== a);
  }
  loopCut(h0) {
    const quad = h => this.hn[this.hn[this.hn[this.hn[h]]]] === h, opp = h => this.hn[this.hn[h]], ring = [], seen = new Set(); let h = h0, closed = false;
    if (!quad(h0)) return 0;
    for (;;) { if (seen.has(this.hf[h])) { closed = h === h0; break; } if (!quad(h)) break; seen.add(this.hf[h]); ring.push(h); const t = this.ht[opp(h)]; if (t < 0) { break; } h = t; }
    if (!closed) { h = this.ht[h0]; while (h >= 0 && quad(h) && !seen.has(this.hf[h])) { seen.add(this.hf[h]); ring.unshift(opp(h)); h = this.ht[opp(h)]; } }
    const mid = new Map(), key = h => { const t = this.ht[h]; return t >= 0 ? Math.min(h, t) : h; }, at = [];
    const cross = ring.map(h => [h, opp(h)]);
    for (const [a, b] of cross) for (const e of [a, b]) { const k = key(e); if (!mid.has(k)) { mid.set(k, 1); at.push(e); } }
    const made = new Set(at.map(e => this.hv[this.splitEdge(e)]));
    for (const f of seen) { const m = this.loop(f).filter(h => made.has(this.hv[h])); if (m.length === 2) this.splitFace(m[0], m[1]); }
    return ring.length;
  }
  remove(faces) {
    const F = new Set(faces), hs = [...F].flatMap(f => this.loop(f)), vs = new Set(hs.map(h => this.hv[h]));
    const near = new Map([...vs].map(v => [v, []])); for (const h of hs) { const v = this.hv[h], t = this.ht[h], q = this.ht[this.hp[h]]; if (t >= 0) near.get(v).push(this.hn[t]); if (q >= 0) near.get(v).push(q); }
    for (const h of hs) { const t = this.ht[h]; if (t >= 0) this.set(5, t, -1); this.set(6, h, -1); this.set(5, h, -1); } for (const f of F) this.set(7, f, -1);
    for (const v of vs) if (this.hf[this.vh[v]] < 0) this.set(1, v, near.get(v).find(h => this.hf[h] >= 0) ?? -1);
  }
}
/* 1 辺を n 個に分けた立方体。面の数は 6n² */
export function box(n = 1, s = 1, o = [0, 0, 0], round = false) {
  const id = new Map(), pos = [], faces = [];
  const v = (x, y, z) => { const k = (x * (n + 1) + y) * (n + 1) + z; if (!id.has(k)) { id.set(k, pos.length / 3); let p = [x, y, z].map(c => c / n - .5); if (round) { const l = Math.hypot(...p) * 2; p = p.map(c => c / l); } pos.push(...p.map((c, i) => c * s + o[i])); } return id.get(k); };
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const q = (f, r) => { const a = [f(i, j), f(i + 1, j), f(i + 1, j + 1), f(i, j + 1)]; faces.push(r ? a.reverse() : a); };
    q((a, b) => v(a, b, n)); q((a, b) => v(a, b, 0), 1); q((a, b) => v(n, a, b)); q((a, b) => v(0, a, b), 1); q((a, b) => v(b, n, a)); q((a, b) => v(b, 0, a), 1); }
  return { pos, faces };
}
export function cylinder(n, r, h, o = [0, 0, 0]) {
  const pos = [], ring = z => Array.from({ length: n }, (_, i) => { pos.push(o[0] + r * Math.cos(i / n * 2 * Math.PI), o[1] + r * Math.sin(i / n * 2 * Math.PI), o[2] + z); return pos.length / 3 - 1; });
  const a = ring(0), b = ring(h); return { pos, faces: [[...a].reverse(), b, ...a.map((v, i) => [v, a[(i + 1) % n], b[(i + 1) % n], b[i]])] };
}
