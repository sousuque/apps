/* 編集用の形（ハーフエッジ）。DOM を使わない。
   書き込みはすべて set を通し、前後の値を記録する。取り消しは、その値を書き戻すだけなので、必ず元と同じになる。
   面を変えるときは replace（消す面と、足す面）だけを使う。つながりの付け直しは、ここ 1 か所で行う */
import { triangulate } from './tri.js';
import { withFm, takeUv } from './geo.js';
import { Refuse } from './doc.js';
const mean = l => [0, 1, 2].map(k => l.reduce((s, p) => s + p[k], 0) / l.length);
/* 点 c から、多角形 p までの距離 */
function away(c, p) { let best = Infinity; for (let i = 1; i + 1 < p.length; i++) { const a = p[0], u = p[i].map((x, k) => x - a[k]), v = p[i + 1].map((x, k) => x - a[k]), w = c.map((x, k) => x - a[k]), dt = (x, y) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2], A = dt(u, u), B = dt(u, v), C = dt(v, v), D = dt(w, u), E = dt(w, v), det = A * C - B * B; if (!(det > 0)) continue; let s = (D * C - E * B) / det, t = (E * A - D * B) / det; if (s < 0 || t < 0 || s + t > 1) { let m = Infinity, r = [0, 0]; for (const [p0, p1] of [[[0, 0], [1, 0]], [[1, 0], [0, 1]], [[0, 1], [0, 0]]]) { const q0 = u.map((x, k) => x * p0[0] + v[k] * p0[1]), q1 = u.map((x, k) => x * p1[0] + v[k] * p1[1]), e = q1.map((x, k) => x - q0[k]), z = Math.min(1, Math.max(0, dt(w.map((x, k) => x - q0[k]), e) / (dt(e, e) || 1))), o = q0.map((x, k) => x + e[k] * z), l = Math.hypot(...w.map((x, k) => x - o[k])); if (l < m) { m = l; r = [p0[0] + (p1[0] - p0[0]) * z, p0[1] + (p1[1] - p0[1]) * z]; } } [s, t] = r; } best = Math.min(best, Math.hypot(...w.map((x, k) => x - u[k] * s - v[k] * t))); } return best; }
class Col {
  constructor(T, cap = 64) { this.a = new T(cap); this.n = 0; }
  need(n) { if (n > this.a.length) { const b = new this.a.constructor(Math.max(n, this.a.length * 2)); b.set(this.a.subarray(0, this.n)); this.a = b; } }
}
/* pos 位置、vh 頂点から出る半辺（-1 は使っていない）、hv 始点、hn 次、hp 前、ht 向かい（-1 はふち）、hf 面（-1 は消した）、fh 面の始まり（-1 は消した）、fm 面の質感の番号、tu・tv 半辺の始点の、展開の座標、sm 半辺が切れ目か */
const POS = 0, VH = 1, HV = 2, HN = 3, HP = 4, HT = 5, HF = 6, FH = 7, FM = 8, TU = 9, TV = 10, SM = 11;
export class Mesh {
  constructor() { this.c = Array.from({ length: 12 }, (_, k) => new Col(k && k !== TU && k !== TV ? Int32Array : Float64Array)); this.undoList = []; this.redoList = []; this.log = null; this.uv = false; }
  get pos() { return this.c[0].a; } get vh() { return this.c[1].a; } get hv() { return this.c[2].a; } get hn() { return this.c[3].a; }
  get hp() { return this.c[4].a; } get ht() { return this.c[5].a; } get hf() { return this.c[6].a; } get fh() { return this.c[7].a; } get fm() { return this.c[8].a; } get tu() { return this.c[TU].a; } get tv() { return this.c[TV].a; } get sm() { return this.c[SM].a; }
  get nv() { return this.c[1].n; } get nh() { return this.c[2].n; } get nf() { return this.c[7].n; }

  /* ---------- 記録 ---------- */
  set(k, i, v) {
    const c = this.c[k], o = i < c.n ? c.a[i] : 0; if (i >= c.n) { c.need(i + 1); c.n = i + 1; } else if (Object.is(o, v)) return;
    const l = this.log; if (l) { l.k.push(k); l.i.push(i); l.o.push(o); l.v.push(v); } c.a[i] = v;
  }
  /** 変更を始める。close で履歴に残し、abort で始める前に戻す。間に commit は使えない */
  open() { if (this.log) throw new Error('変更の途中です'); this.log = { k: [], i: [], o: [], v: [], n0: this.c.map(c => c.n) }; }
  pack(name) { const l = this.log; this.log = null; return { name, n0: l.n0, n1: this.c.map(c => c.n), k: Uint8Array.from(l.k), i: Uint32Array.from(l.i), o: Float64Array.from(l.o), v: Float64Array.from(l.v) }; }
  close(name) { const e = this.pack(name); this.undoList.push(e); this.redoList.length = 0; return e; }
  abort() { if (this.log) this.play(this.pack(''), true); }
  commit(name, fn) { this.open(); try { const r = fn(); this.close(name); return r; } catch (e) { this.abort(); throw e; } }
  play(e, back) {
    const n = back ? e.n0 : e.n1, len = e.k.length; if (!back) this.c.forEach((c, k) => c.need(n[k]));
    if (back) for (let j = len - 1; j >= 0; j--) this.c[e.k[j]].a[e.i[j]] = e.o[j]; else for (let j = 0; j < len; j++) this.c[e.k[j]].a[e.i[j]] = e.v[j]; this.c.forEach((c, k) => { c.n = n[k]; });
  }
  undo() { const e = this.undoList.pop(); if (!e) return false; this.play(e, true); this.redoList.push(e); return true; }
  redo() { const e = this.redoList.pop(); if (!e) return false; this.play(e, false); this.undoList.push(e); return true; }
  historyBytes() { return [...this.undoList, ...this.redoList].reduce((s, e) => s + e.k.length * 21, 0); }

  /* ---------- 作る・取り出す ---------- */
  addVert(x, y, z) { const v = this.nv; this.set(POS, v * 3, x); this.set(POS, v * 3 + 1, y); this.set(POS, v * 3 + 2, z); this.set(VH, v, -1); return v; }
  /** 形（geo.js）から。1 つの辺に 3 つ以上の面が付く所や、向きがそろわない所は、つながない辺にする（extra に数を入れる） */
  static fromGeo(g) {
    const m = new Mesh(), nv = g.pos.length / 3, nh = g.idx.length, nf = g.off.length - 1, put = (k, a) => { m.c[k].a = a; m.c[k].n = a.length; }, hn = new Int32Array(nh), hp = new Int32Array(nh), hf = new Int32Array(nh), ht = new Int32Array(nh).fill(-1), vh = new Int32Array(nv).fill(-1);
    for (let f = 0; f < nf; f++) for (let a = g.off[f], e = g.off[f + 1], i = a; i < e; i++) { hn[i] = i + 1 < e ? i + 1 : a; hp[i] = i > a ? i - 1 : e - 1; hf[i] = f; vh[g.idx[i]] = i; }
    let size = 16; while (size < nh * 2) size *= 2; const tab = new Int32Array(size).fill(-1), at = (a, b) => { let k = (Math.imul(a, 0x9e3779b1) ^ Math.imul(b, 0x85ebca6b)) >>> 0; k = (k ^ k >>> 15) & size - 1; for (; ;) { const h = tab[k]; if (h < 0 || g.idx[h] === a && g.idx[hn[h]] === b) return k; k = k + 1 & size - 1; } }; m.extra = 0;
    for (let h = 0; h < nh; h++) { const a = g.idx[h], b = g.idx[hn[h]], t = tab[at(b, a)]; if (t >= 0 && ht[t] < 0) { ht[t] = h; ht[h] = t; } else if (t >= 0) m.extra++; const k = at(a, b); if (tab[k] >= 0) m.extra++; else tab[k] = h; }
    put(POS, Float64Array.from(g.pos)); put(VH, vh); put(HV, Int32Array.from(g.idx)); put(HN, hn); put(HP, hp); put(HT, ht); put(HF, hf); put(FH, Int32Array.from(g.off.subarray(0, nf))); put(FM, g.fm ? Int32Array.from(g.fm) : new Int32Array(nf)); m.uv = !!g.uv; const U = new Float64Array(nh), W = new Float64Array(nh); if (g.uv) for (let h = 0; h < nh; h++) { U[h] = g.uv[h * 2]; W[h] = g.uv[h * 2 + 1]; } put(TU, U); put(TV, W); put(SM, g.sm ? Int32Array.from(g.sm) : new Int32Array(nh)); return m;
  }
  static from(pos, faces) { const off = new Int32Array(faces.length + 1); faces.forEach((f, i) => { off[i + 1] = off[i] + f.length; }); return Mesh.fromGeo({ pos, idx: Int32Array.from(faces.flat()), off }); }
  /** 使っていない頂点と消した面を詰めて、形にする。only を渡すと、その面だけ */
  toGeo(only) {
    const F = only ? [...only] : [...this.faces()], map = new Int32Array(this.nv).fill(-1); let nv = 0, n = 0; for (const f of F) { const s = this.fh[f]; let h = s; do { map[this.hv[h]] = 0; n++; h = this.hn[h]; } while (h !== s); } for (let v = 0; v < map.length; v++) if (!map[v]) map[v] = nv++;
    const pos = new Float64Array(nv * 3), idx = new Int32Array(n), off = new Int32Array(F.length + 1); for (let v = 0; v < map.length; v++) if (map[v] >= 0) for (let k = 0; k < 3; k++) pos[map[v] * 3 + k] = this.pos[v * 3 + k]; n = 0; F.forEach((f, i) => { const s = this.fh[f]; let h = s; do { idx[n++] = map[this.hv[h]]; h = this.hn[h]; } while (h !== s); off[i + 1] = n; }); const g = withFm({ pos, idx, off }, F.map(f => this.fm[f])); if (this.uv) { const uv = g.uv = new Float32Array(idx.length * 2); n = 0; for (const f of F) for (const h of this.loop(f)) { uv[n++] = this.tu[h]; uv[n++] = this.tv[h]; } } const sm = []; let any = false; for (const f of F) for (const h of this.loop(f)) { sm.push(this.sm[h]); any ||= !!this.sm[h]; } if (any) g.sm = Uint8Array.from(sm); return g;
  }
  /** 辺を切れ目にする（on が 0 なら外す） */
  cut(E, on) { for (const h of E) { this.set(SM, h, on); if (this.ht[h] >= 0) this.set(SM, this.ht[h], on); } }
  /** 面の質感を変える */
  paint(F, k) { for (const f of F) this.set(FM, f, k); }

  /* ---------- 読む ---------- */
  loop(f) { const r = [], s = this.fh[f]; if (!(s >= 0)) throw new Error('消した面です ' + f); let h = s; do { r.push(h); h = this.hn[h]; } while (h !== s); return r; }
  verts(f) { const r = [], s = this.fh[f]; if (!(s >= 0)) throw new Error('消した面です ' + f); let h = s; do { r.push(this.hv[h]); h = this.hn[h]; } while (h !== s); return r; }
  to(h) { return this.hv[this.hn[h]]; }
  /** 辺の番号。向かい合う半辺の小さいほう */
  eid(h) { const t = this.ht[h]; return t >= 0 && t < h ? t : h; }
  *faces() { for (let f = 0; f < this.nf; f++) if (this.fh[f] >= 0) yield f; }
  *edges() { for (let h = 0; h < this.nh; h++) if (this.hf[h] >= 0 && !(this.ht[h] >= 0 && this.ht[h] < h)) yield h; }
  *points() { for (let v = 0; v < this.nv; v++) if (this.vh[v] >= 0) yield v; }
  p(v) { return [this.pos[v * 3], this.pos[v * 3 + 1], this.pos[v * 3 + 2]]; }
  /** 頂点から出る半辺すべて。面が 1 点だけで接している所も漏らさない。vs は集まり */
  outs(vs) { const r = new Map(); for (const v of vs) r.set(v, []); const m = new Uint8Array(this.nv); for (const v of r.keys()) m[v] = 1; for (let h = 0; h < this.nh; h++) if (this.hf[h] >= 0 && m[this.hv[h]]) r.get(this.hv[h]).push(h); return r; }
  normal(f) { const p = this.pos, s = this.fh[f]; let h = s, x = 0, y = 0, z = 0; do { const a = this.hv[h] * 3; h = this.hn[h]; const b = this.hv[h] * 3; x += (p[a + 1] - p[b + 1]) * (p[a + 2] + p[b + 2]); y += (p[a + 2] - p[b + 2]) * (p[a] + p[b]); z += (p[a] - p[b]) * (p[a + 1] + p[b + 1]); } while (h !== s); const l = Math.hypot(x, y, z); return { n: l ? [x / l, y / l, z / l] : [0, 0, 1], area: l / 2 }; }
  tris() { const o = []; for (const f of this.faces()) for (const t of triangulate(this.verts(f), this.pos)) o.push(...t); return o; }
  volume(t = this.tris()) { const p = this.pos; let s = 0; for (let i = 0; i < t.length; i += 3) { const [a, b, c] = [t[i] * 3, t[i + 1] * 3, t[i + 2] * 3]; s += p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) - p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]); } return s / 6; }
  openEdges() { let n = 0; for (let h = 0; h < this.nh; h++) if (this.hf[h] >= 0 && this.ht[h] < 0) n++; return n; }
  check() {
    const bad = [], { hv, hn, hp, ht, hf, vh, fh } = this, used = new Uint8Array(this.nv), say = (...a) => { if (bad.length < 5) bad.push(a.join(' ')); };
    for (let h = 0; h < this.nh; h++) {
      if (hf[h] < 0) continue; used[hv[h]] = 1; if (hn[hp[h]] !== h || hp[hn[h]] !== h) say('つながり', h); if (hf[hn[h]] !== hf[h]) say('面', h); if (fh[hf[h]] < 0) say('消えた面', h); if (vh[hv[h]] < 0) say('消えた頂点', h);
      const t = ht[h]; if (t >= 0 && (ht[t] !== h || hf[t] < 0 || hv[t] !== hv[hn[h]] || hv[h] !== hv[hn[t]])) say('向かい', h, t); if (hv[h] === hv[hn[h]]) say('長さのない辺', h);
    }
    for (const f of this.faces()) { const l = this.verts(f); if (hf[fh[f]] !== f || l.length < 3) say('面の始まり', f); if (new Set(l).size !== l.length) say('同じ頂点を 2 度通る面', f); } for (let v = 0; v < this.nv; v++) { if (vh[v] >= 0 && (hf[vh[v]] < 0 || hv[vh[v]] !== v)) say('頂点の始まり', v); if (vh[v] < 0 && used[v]) say('使っているのに消えた頂点', v); } for (let i = 0; i < this.nv * 3; i++) if (!Number.isFinite(this.pos[i])) { say('数でない位置', i); break; }
    return bad;
  }
  hash() { let h = 2166136261; for (const c of this.c) { const b = new Uint32Array(c.a.buffer, 0, c.n * c.a.BYTES_PER_ELEMENT / 4); h = Math.imul(h ^ c.n, 16777619); for (let i = 0; i < b.length; i++) h = Math.imul(h ^ b[i], 16777619); } return h >>> 0; }

  /* ---------- 変える ---------- */
  put(v, p) { for (let k = 0; k < 3; k++) this.set(POS, v * 3 + k, p[k]); }
  move(vs, d) { for (const v of vs) for (let k = 0; k < 3; k++) this.set(POS, v * 3 + k, this.pos[v * 3 + k] + d[k]); }
  /** 面 rem を消し、頂点の番号の並び add を面として足す。まわりとのつながりを付け直し、足した面の番号を返す。
     1 つの辺に 3 つ以上の面が付くときは断る。loose なら、つながない辺として残す（面の向きを直すとき） */
  replace(rem, add, loose = false) {
    const { hv } = this, near = new Uint8Array(this.nv), old = new Set(), live = new Int32Array(this.nv).fill(-1); for (const f of add) for (const v of f) near[v] = 1;
    const skins = new Set(rem.map(f => this.fm[f])), was = skins.size > 1 || this.uv ? rem.map(f => [new Set(this.verts(f)), this.fm[f], this.uv ? this.loop(f).map(h => [this.tu[h], this.tv[h]]) : null, this.verts(f)]) : null; let from = null; const skin = f => { from = null; if (!skins.size) return -1; if (!was) return skins.values().next().value; let best = 0, k = 0; for (const w of was) { let n = 0; for (const v of f) if (w[0].has(v)) n++; if (n > best) { best = n; k = w[1]; from = w; } } from ??= was[0]; if (this.uv && best < f.length && was.length > 1 && was.length * add.length < 4e6) { /* 展開の座標は、いちばん近くに重なる面から取る */ const c = mean(f.map(v => this.p(v))); let d = Infinity; for (const w of was) { const e = away(c, w[4] ??= w[3].map(v => this.p(v))); if (e < d - 1e-15) { d = e; from = w; } } } return k; }, cuts = new Set(); for (const f of rem) for (const h of this.loop(f)) if (this.sm[h]) cuts.add(hv[h] * 4294967296 + this.to(h));
    for (const f of rem) for (const h of this.loop(f)) { near[hv[h]] = 1; old.add(hv[h]); const t = this.ht[h]; if (t >= 0) { this.set(HT, t, -1); this.set(HT, h, -1); } } for (const f of rem) { for (const h of this.loop(f)) this.set(HF, h, -1); this.set(FH, f, -1); }
    const N = this.nv, dir = new Map(); for (let h = 0, n = this.nh; h < n; h++) if (this.hf[h] >= 0 && near[this.hv[h]]) { const a = this.hv[h]; live[a] = h; dir.set(a * N + this.hv[this.hn[h]], h); }
    const out = []; for (const f of add) {
      const F = this.nf, s = this.nh, n = f.length; if (n < 3 || new Set(f).size !== n) throw new Refuse('つぶれた面ができるため、できません'); for (let i = 0; i < n; i++) { const h = s + i; this.set(HV, h, f[i]); this.set(HN, h, s + (i + 1) % n); this.set(HP, h, s + (i + n - 1) % n); this.set(HT, h, -1); this.set(HF, h, F); this.set(VH, f[i], h); live[f[i]] = h; } this.set(FH, F, s); let sk = skin(f); if (sk < 0) { sk = 0; for (let i = 0; i < n; i++) { const t = dir.get(f[(i + 1) % n] * N + f[i]); if (t !== undefined) { sk = this.fm[this.hf[t]]; break; } } } this.set(FM, F, sk); const T = this.uv && from ? takeUv(v => this.p(v), from[3], from[2], f) : null; for (let i = 0; i < n; i++) { const a = f[i], b = f[(i + 1) % n]; this.set(TU, s + i, T ? T[i][0] : 0); this.set(TV, s + i, T ? T[i][1] : 0); this.set(SM, s + i, cuts.size && (cuts.has(a * 4294967296 + b) || cuts.has(b * 4294967296 + a)) ? 1 : 0); } out.push(F);
      for (let i = 0; i < n; i++) { const h = s + i, a = f[i], b = f[(i + 1) % n], k = a * N + b, t = dir.get(b * N + a); if (dir.has(k)) { if (!loose) throw new Refuse('1 つの辺に 3 つ以上の面が付くため、できません'); continue; } dir.set(k, h); if (t !== undefined) { if (this.ht[t] < 0) { this.set(HT, h, t); this.set(HT, t, h); } else if (!loose) throw new Refuse('1 つの辺に 3 つ以上の面が付くため、できません'); } }
    }
    for (const v of old) if (this.vh[v] < 0 || this.hf[this.vh[v]] < 0) this.set(VH, v, live[v]); return out;
  }
}
