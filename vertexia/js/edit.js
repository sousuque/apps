// 頂点・辺・面の編集（1 つの物を開いている間）：選んでいるもの、変更の始まりと確定、動かす計算。画面の部品には触れない
import { Mesh } from './core/mesh.js';
import * as O from './core/ops.js';
import * as D from './core/doc.js';
import { G, Refuse } from './core/doc.js';
import { Matrix4, Vector3, Quaternion } from './core/math.js';
const { add, sub, mul, dot, len, unit } = O, dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const hexName = () => [...crypto.getRandomValues(new Uint8Array(16))].map(x => x.toString(16).padStart(2, '0')).join('');
/** 中身のハッシュではない、仮の名前を付けた形。保存するときに、ハッシュの名前へ直す */
export const LIVE = new Set();
export function keepLive(g) { const n = hexName(); LIVE.add(n); G.set(n, g); return n; }

export class Edit {
  /* host: { opts（sym・prop・radius・xray・norm・show）, view, pushed(名前, 前の選択, 後の選択) } */
  constructor(doc, id, host) {
    const o = doc.objs[id]; this.id = id; this.orig = doc; this.host = host; let g = D.baseOf(o), base; if (D.ev(o.scale).some(v => v !== 1)) { const r = D.bake(doc, id); g = r.geo; this.live = keepLive(g); base = r.apply(this.live); } else { this.live = keepLive(g); base = D.edit(doc, (n, own) => { const q = own(id); delete q.shape; q.mesh = this.live; }); }
    this.doc = { ...base, at: doc.at }; this.m = Mesh.fromGeo(g); this.mode = 'f'; this.V = new Set(); this.E = new Set(); this.F = new Set(); this.side = [1, 1, 1]; this.op = null; this.place();
  }
  get opts() { return this.host.opts; } get xray() { return this.opts.xray; } get norm() { return this.opts.norm; } get changed() { return this.m.undoList.length > 0; }
  place() { this.M = D.world(this.doc, this.id); this.inv = this.M.clone().invert(); this.Q = new Quaternion().setFromRotationMatrix(new Matrix4().extractRotation(this.M)); }
  out(p) { return new Vector3(...p).applyMatrix4(this.M); } // 物の中の位置 → 全体の位置
  into(p) { return p.clone().applyMatrix4(this.inv).toArray(); }
  dirIn(d) { return new Vector3(...d).transformDirection(this.inv).toArray(); } dirOut(d) { return new Vector3(...d).transformDirection(this.M); }

  /* ---------- 選択。mode のものを元に、ほかの 2 つを決める ---------- */
  derive() {
    this.stale();
    const { m, mode } = this; if (mode === 'v') { this.E = new Set(); this.F = new Set(); if (this.V.size > 1) { for (const h of m.edges()) if (this.V.has(m.hv[h]) && this.V.has(m.to(h))) this.E.add(h); if (this.V.size > 2) for (const f of m.faces()) if (m.verts(f).every(v => this.V.has(v))) this.F.add(f); } }
    else if (mode === 'e') { this.V = new Set(); for (const h of this.E) { this.V.add(m.hv[h]); this.V.add(m.to(h)); } this.F = new Set(); if (this.E.size > 2) for (const f of m.faces()) if (m.loop(f).every(h => this.E.has(m.eid(h)))) this.F.add(f); }
    else { this.V = new Set(); this.E = new Set(); for (const f of this.F) for (const h of m.loop(f)) { this.V.add(m.hv[h]); this.E.add(m.eid(h)); } }
  }
  get sel() { return { v: this.V, e: this.E, f: this.F }[this.mode]; }
  /** 選ぶ。左右対称のときは、反対側も一緒に選ぶ */
  pick(set, { side = true } = {}) { set = new Set(set); if (side && set.size) this.lean(set); if (this.opts.sym.some(Boolean) && set.size) set = this.twin(set); this[{ v: 'V', e: 'E', f: 'F' }[this.mode]] = set; this.derive(); this.host.view.editSel(); this.host.changed?.(); }
  vertsOf(set, mode = this.mode) { const m = this.m, r = new Set(); for (const x of set) if (mode === 'v') r.add(x); else if (mode === 'e') { r.add(m.hv[x]); r.add(m.to(x)); } else for (const v of m.verts(x)) r.add(v); return r; }
  /* 動きの向きの基準にする側（最後に選んだものがある側） */
  lean(set) { const vs = [...this.vertsOf(set)], c = mul(vs.reduce((s, v) => add(s, this.m.p(v)), [0, 0, 0]), 1 / vs.length), e = this.size() * 1e-6; this.side = c.map((x, i) => Math.abs(x) > e ? Math.sign(x) : 1); }
  size() { let s = 0; for (const v of this.m.points()) for (let k = 0; k < 3; k++) s = Math.max(s, Math.abs(this.m.pos[v * 3 + k])); return s || 1; }
  twin(set) { const m = this.m, out = new Set(set); this.opts.sym.forEach((on, k) => { if (!on) return; const M = O.mirrorMap(m, k); if (this.mode === 'v') for (const v of [...out]) { if (M[v] >= 0) out.add(M[v]); } else if (this.mode === 'e') { const K = new Map(); for (const h of m.edges()) { const a = m.hv[h], b = m.to(h); K.set(a < b ? a + ',' + b : b + ',' + a, h); } for (const h of [...out]) { const a = M[m.hv[h]], b = M[m.to(h)], q = K.get(a < b ? a + ',' + b : b + ',' + a); if (q !== undefined) out.add(q); } } else { const K = new Map(), key = l => [...l].sort((a, b) => a - b).join(); for (const f of m.faces()) K.set(key(m.verts(f)), f); for (const f of [...out]) { const q = K.get(key(m.verts(f).map(v => M[v]))); if (q !== undefined) out.add(q); } } }); return out; }
  setMode(k) { if (k === this.mode) return; this.mode = k; this.derive(); this.host.view.editLook(); this.host.view.editSel(); this.host.changed?.(); }
  snap() { return { mode: this.mode, side: this.side, l: Int32Array.from(this.sel) }; }
  restore(s) { this.mode = s.mode; this.side = s.side; this[{ v: 'V', e: 'E', f: 'F' }[s.mode]] = new Set(s.l); this.derive(); }
  /** 足した面や頂点を選ぶ */
  take(r) { const m = this.m; if (r?.faces && this.mode !== 'v') { const F = r.faces.filter(f => m.fh[f] >= 0); if (this.mode === 'f') this.F = new Set(F); else this.E = new Set(F.flatMap(f => m.loop(f).map(h => m.eid(h)))); } else if (r?.edges && this.mode === 'e') this.E = new Set(r.edges.map(h => m.eid(h))); else if (r) { const V = new Set(r.verts ?? r.faces?.flatMap(f => m.verts(f)) ?? []); if (this.mode === 'v') this.V = V; else if (this.mode === 'e') { this.E = new Set(); for (const h of m.edges()) if (V.has(m.hv[h]) && V.has(m.to(h))) this.E.add(h); } else { this.F = new Set(); for (const f of m.faces()) if (m.verts(f).every(v => V.has(v))) this.F.add(f); } } else { this.V = new Set(); this.E = new Set(); this.F = new Set(); } this.derive(); }
  all() { const m = this.m; return this.mode === 'v' ? m.points() : this.mode === 'e' ? m.edges() : m.faces(); }

  /* ---------- 画面から探す ---------- */
  /* すべての頂点の、画面の上の位置 */
  screen() { const m = this.m, v = this.host.view, e = new Matrix4().multiplyMatrices(v.VP, this.M).elements, X = new Float32Array(m.nv), Y = new Float32Array(m.nv), p = m.pos; for (let i = 0; i < m.nv; i++) { const j = i * 3, w = e[3] * p[j] + e[7] * p[j + 1] + e[11] * p[j + 2] + e[15]; if (w <= 0) { X[i] = NaN; continue; } X[i] = ((e[0] * p[j] + e[4] * p[j + 1] + e[8] * p[j + 2] + e[12]) / w + 1) / 2 * v.w; Y[i] = (1 - (e[1] * p[j] + e[5] * p[j + 1] + e[9] * p[j + 2] + e[13]) / w) / 2 * v.h; } return { X, Y }; }
  only() { const v = this.host.view, r = new Set(v.items.keys()); r.delete(this.id); return r; }
  seen(P) { if (this.xray) return true; const v = this.host.view, s = v.project(P), r = v.ray(s.x, s.y), h = v.hit(r, { skip: this.only() }), far = P.distanceTo(r.origin); return !h || h.d >= far - Math.max(far * 1e-4, v.pxAt(P) * 1.5); }
  face(x, y) { const h = this.host.view.pick(x, y, { skip: this.only() }); return h ? { f: this.host.view.ed.face[h.tri], point: h.point, normal: h.normal } : null; }
  vert(x, y, r = 14) { const h = this.host.view.vertex(x, y, { skip: this.only(), r, seen: !this.xray }); return h ? h.v : -1; }
  edge(x, y, r = 12) {
    const m = this.m, { X, Y } = this.screen(), L = []; for (const h of m.edges()) { const a = m.hv[h], b = m.to(h), dx = X[b] - X[a], dy = Y[b] - Y[a], l = dx * dx + dy * dy, t = l ? Math.min(1, Math.max(0, ((x - X[a]) * dx + (y - Y[a]) * dy) / l)) : 0, d = Math.hypot(x - X[a] - dx * t, y - Y[a] - dy * t); if (d <= r) L.push([d, h]); } L.sort((a, b) => a[0] - b[0]);
    for (const [d, h] of L.slice(0, 16)) { const a = this.out(m.p(m.hv[h])), b = this.out(m.p(m.to(h))), r = this.host.view.ray(x, y), t = near(r, a, b), P = a.lerp(b, t); if (this.seen(P)) return { h, t, d, P }; } return null;
  }
  /** 押した所の、頂点・辺・面。近くになければ、押した面のいちばん近い頂点や辺 */
  at(x, y, coarse) { const k = coarse ? 26 : 14; if (this.mode === 'f') return this.face(x, y)?.f ?? -1; const f = () => this.face(x, y)?.f; if (this.mode === 'v') { const v = this.vert(x, y, k); if (v >= 0) return v; const g = f(); if (g === undefined) return -1; const { X, Y } = this.screen(); return this.m.verts(g).reduce((a, b) => Math.hypot(X[b] - x, Y[b] - y) < Math.hypot(X[a] - x, Y[a] - y) ? b : a); } const e = this.edge(x, y, k); if (e) return e.h; const g = f(); if (g === undefined) return -1; const { X, Y } = this.screen(), m = this.m, d = h => { const a = m.hv[h], b = m.to(h), dx = X[b] - X[a], dy = Y[b] - Y[a], l = dx * dx + dy * dy, t = l ? Math.min(1, Math.max(0, ((x - X[a]) * dx + (y - Y[a]) * dy) / l)) : 0; return Math.hypot(x - X[a] - dx * t, y - Y[a] - dy * t); }; return m.eid(m.loop(g).reduce((a, b) => d(b) < d(a) ? b : a)); }
  click(k, more) { if (k < 0) { if (!more) this.pick([]); return; } const s = this.sel; if (!more) this.pick([k]); else { const t = this.opts.sym.some(Boolean) ? this.twin(new Set([k])) : [k]; if (s.has(k)) this.pick([...s].filter(x => ![...t].includes(x)), { side: false }); else { this.lean(new Set([k])); this.pick([...s, k], { side: false }); } } }
  /** ひと続きを選ぶ。面のときは、押した辺を横切る面の並び */
  loop(x, y, more) { const e = this.edge(x, y, 30) ?? null, m = this.m; let h = e?.h; if (h === undefined) { const k = this.mode === 'f' ? this.at(x, y) : -1; if (k < 0) return; h = m.fh[k]; } let r; if (this.mode === 'f') r = O.faceRing(m, h).ring.map(h => m.hf[h]); else { r = O.edgeLoop(m, h); if (this.mode === 'v') r = this.vertsOf(r, 'e'); } if ([...r].length) this.pick(more ? [...this.sel, ...r] : r); }
  box(b, more) {
    const m = this.m, { X, Y } = this.screen(), view = this.host.view, Z = this.xray ? null : view.depthMap(), P = new Vector3(), ok = (x, y, p) => x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1 && (!Z || Z(x, y, P.set(p[0], p[1], p[2]).applyMatrix4(this.M))), out = [], V = new Uint8Array(m.nv); if (this.mode !== 'f') for (const v of m.points()) if (ok(X[v], Y[v], m.p(v))) V[v] = 1;
    if (this.mode === 'v') { for (const v of m.points()) if (V[v]) out.push(v); } else if (this.mode === 'e') { for (const h of m.edges()) if (V[m.hv[h]] && V[m.to(h)]) out.push(h); } else for (const f of m.faces()) { const l = m.verts(f), c = mul(l.reduce((s, v) => add(s, m.p(v)), [0, 0, 0]), 1 / l.length), s = view.project(this.out(c)); if (s.front && ok(s.x, s.y, c)) out.push(f); } this.pick(more ? [...this.sel, ...out] : out);
  }

  /* ---------- 変更。すぐ終わるものは run、動かしながら決めるものは begin → apply → finish / cancel ---------- */
  run(name, fn) { if (this.op) return false; const was = this.snap(), m = this.m; m.open(); let r; try { r = fn(m); if (m.faces().next().done) throw new Refuse('すべては消せません。配置に戻って、物ごと削除してください'); } catch (e) { m.abort(); throw e; } if (!m.log.k.length) { m.abort(); return false; } this.take(r); this.close(name, was); return true; }
  close(name, was) { this.m.close(name); this.settle(true); this.host.pushed(name, was, this.snap()); }
  /** 形が変わったあと：表示と、作品の中の形を新しくする */
  settle(quiet) { this.stale(); G.set(this.live, this.m.toGeo()); this.doc = { ...this.doc, at: Date.now() }; if (!quiet) this.host.view.editBuild(); }
  back(s) { this.m.undo(); this.restore(s); this.settle(true); } forth(s) { this.m.redo(); this.restore(s); this.settle(true); }
  /** kind: move・rotate・scale は選んだ頂点を、width・slide は topo が返したものを動かす。topo(m) は先に行う形の変更 */
  begin({ topo, prop = !topo && this.opts.prop } = {}) {
    const m = this.m, op = { was: this.snap(), topo }; m.open(); if (topo) { try { op.res = topo(m); } catch (e) { m.abort(); throw e; } this.take(op.res); this.host.view.editBuild(); } if (!topo && !this.V.size) { m.abort(); throw new Refuse('先に、動かすものを選んでください'); } op.base = m.pos.slice(0, m.nv * 3); op.D = prop ? O.reach(m, this.V) : null; this.op = op; this.eps = this.size() * 1e-6; this.weigh(); return op;
  }
  weigh() { const op = this.op; if (!op.D) { op.vs = Int32Array.from(this.V); op.w = null; return; } const r = this.opts.radius, vs = [], w = []; for (const v of this.m.points()) { const k = O.falloff(op.D[v], r); if (k > 0) { vs.push(v); w.push(k); } } op.vs = Int32Array.from(vs); op.w = Float64Array.from(w); }
  /** 影響範囲を変える */
  spread(r) { this.reset(); this.opts.radius = r; this.weigh(); }
  /** 段数などを変えて、形の変更からやり直す */
  again(topo) { const op = this.op, m = this.m; m.abort(); this.restore(op.was); m.open(); op.topo = topo; try { op.res = topo(m); } catch (e) { m.abort(); this.op = null; this.host.view.editBuild(); throw e; } this.take(op.res); op.base = m.pos.slice(0, m.nv * 3); this.weigh(); this.host.view.editBuild(); }
  reset() { this.stale(); this.m.pos.set(this.op.base); }
  /* f は [物の中の位置, 重み] → 新しい位置。左右対称のときは、反対側を鏡に映して同じ計算をする */
  each(f) { const { vs, w, base } = this.op, m = this.m, S = this.opts.sym, s = this.side, e = this.eps; for (let i = 0; i < vs.length; i++) { const j = vs[i] * 3, p = [base[j], base[j + 1], base[j + 2]], flip = [1, 1, 1]; if (S[0] || S[1] || S[2]) for (let k = 0; k < 3; k++) if (S[k]) { if (Math.abs(p[k]) <= e) flip[k] = 0; else if (p[k] * s[k] < 0) { flip[k] = -1; p[k] = -p[k]; } } const q = f(p, w ? w[i] : 1); for (let k = 0; k < 3; k++) m.pos[j + k] = flip[k] ? q[k] * flip[k] : 0; } this.stale(); this.host.view.editMoved(); }
  move(d) { const v = this.lin(d); this.each((p, w) => [p[0] + v[0] * w, p[1] + v[1] * w, p[2] + v[2] * w]); }
  lin(d) { const e = this.inv.elements; return [0, 1, 2].map(k => e[k] * d[0] + e[4 + k] * d[1] + e[8 + k] * d[2]); }
  turn(axis, deg, c) { const at = new Map(), get = w => { const k = Math.round(w * 128); let m = at.get(k); if (!m) { const q = new Quaternion().setFromAxisAngle(new Vector3(...axis).normalize(), deg * Math.PI / 180 * (w === 1 ? 1 : k / 128)); m = this.inv.clone().multiply(new Matrix4().makeTranslation(c.x, c.y, c.z)).multiply(new Matrix4().makeRotationFromQuaternion(q)).multiply(new Matrix4().makeTranslation(-c.x, -c.y, -c.z)).multiply(this.M); at.set(k, m); } return m; }, t = new Vector3(); this.each((p, w) => t.set(p[0], p[1], p[2]).applyMatrix4(get(w)).toArray()); }
  grow(A, f, c) { const o = this.into(c), a = A.slice(0, 3).map(x => this.dirIn(x.toArray())); this.each((p, w) => { const r = sub(p, o); let q = p; for (let k = 0; k < 3; k++) q = add(q, mul(a[k], dot(r, a[k]) * (f[k] - 1) * w)); return q; }); }
  /** 差し込みや面取りの幅 */
  width(t) { const { res, base } = this.op, m = this.m; res.verts.forEach((v, i) => { for (let k = 0; k < 3; k++) m.pos[v * 3 + k] = base[v * 3 + k] + res.dir[i][k] * t; }); this.stale(); this.host.view.editMoved(); }
  /** 輪切りの位置。s は -1〜1 */
  slide(s, n) { const { res } = this.op, m = this.m, b = this.op.base; res.verts.forEach((v, i) => { const [p, q, k] = res.ends[i], t = Math.min(.9999, Math.max(.0001, (k + 1) / (n + 1) + s / (n + 1))); for (let c = 0; c < 3; c++) m.pos[v * 3 + c] = b[p * 3 + c] * (1 - t) + b[q * 3 + c] * t; }); this.stale(); this.host.view.editMoved(); }
  finish(name) { const op = this.op, m = this.m, now = m.pos.slice(0, m.nv * 3); this.op = null; m.pos.set(op.base); for (let i = 0; i < now.length; i++) if (now[i] !== op.base[i]) m.set(0, i, now[i]); if (!m.log.k.length) { m.abort(); this.host.view.editMoved(); return false; } this.close(name, op.was); return true; }
  cancel() { const op = this.op; if (!op) return; this.op = null; this.m.pos.set(op.base); this.m.abort(); this.restore(op.was); op.topo ? this.host.view.editBuild() : this.stale(); this.host.view.editMoved(); }

  /* ---------- 測る。選択か位置が変わるまで、結果を覚えておく ---------- */
  stale() { this._c = this._m = this._s = null; }
  centre() { return (this._c ??= [this.centre0()])[0]?.clone() ?? null; }
  measure() { return this._m ??= this.measure0(); }
  /** 選んだ頂点の真ん中（全体の位置）。左右対称のときは、基準の側だけで見る */
  centre0() { const m = this.m, S = this.opts.sym, l = [...this.V].filter(v => [0, 1, 2].every(k => !S[k] || m.pos[v * 3 + k] * this.side[k] >= -this.size1())), a = [Infinity, Infinity, Infinity], b = a.map(x => -x); for (const v of l.length ? l : this.V) for (let k = 0; k < 3; k++) { a[k] = Math.min(a[k], m.pos[v * 3 + k]); b[k] = Math.max(b[k], m.pos[v * 3 + k]); } return l.length || this.V.size ? this.out(mul(add(a, b), .5)) : null; }
  size1() { return this._s ??= this.size() * 1e-6; }
  /** 選んだ面の、平均の向き（全体での向き） */
  normal(F = this.F) { const m = this.m, S = this.opts.sym; let n = [0, 0, 0], one = null; for (const f of F) { const q = m.normal(f), c = m.p(m.verts(f)[0]); one ??= q.n; if (S.some((on, k) => on && mul(m.verts(f).reduce((s, v) => add(s, m.p(v)), [0, 0, 0]), 1)[k] * this.side[k] < -this.size1())) continue; n = add(n, mul(q.n, q.area)); } return this.dirOut(len(n) ? unit(n) : one ?? [0, 0, 1]); }
  /** 選んだものの寸法。{ box, length, area, angle } 長さはメートル、角度は度 */
  measure0() {
    const m = this.m, P = v => this.out(m.p(v)), r = { v: this.V.size, e: this.E.size, f: this.F.size }; if (this.V.size) { const a = [Infinity, Infinity, Infinity], b = a.map(x => -x); for (const v of this.V) { const p = P(v).toArray(); for (let k = 0; k < 3; k++) { a[k] = Math.min(a[k], p[k]); b[k] = Math.max(b[k], p[k]); } } r.box = { min: a, max: b }; } if (this.E.size) { r.length = 0; for (const h of this.E) r.length += P(m.hv[h]).distanceTo(P(m.to(h))); } if (this.F.size) { r.area = 0; for (const f of this.F) r.area += this.areaOf(f); }
    const deg = (a, b) => a.angleTo(b) * 180 / Math.PI, N = f => this.dirOut(m.normal(f).n); if (this.mode === 'f' && this.F.size === 2) r.angle = ['面と面の間の角度', 180 - deg(...[...this.F].map(N))]; else if (this.mode !== 'f' && this.E.size === 1) { const h = [...this.E][0]; if (m.ht[h] >= 0) { const a = N(m.hf[h]), b = N(m.hf[m.ht[h]]), e = P(m.to(h)).sub(P(m.hv[h])), s = a.clone().cross(b).dot(e); r.angle = ['両側の面の角度', s >= 0 ? 180 - deg(a, b) : 180 + deg(a, b)]; } } else if (this.mode !== 'f' && this.E.size === 2) { const [a, b] = [...this.E], A = [m.hv[a], m.to(a)], B = [m.hv[b], m.to(b)], c = A.find(v => B.includes(v)); if (c !== undefined) r.angle = ['2 つの辺の角度', deg(P(A.find(v => v !== c)).sub(P(c)), P(B.find(v => v !== c)).sub(P(c)))]; } else if (this.mode === 'v' && this.V.size === 2) { const [a, b] = this.V; r.gap = P(a).distanceTo(P(b)); } return r;
  }
  areaOf(f) { const l = this.m.verts(f).map(v => this.out(this.m.p(v))), n = new Vector3(); for (let i = 1; i < l.length - 1; i++) n.add(l[i].clone().sub(l[0]).cross(l[i + 1].clone().sub(l[0]))); return n.length() / 2; }

  /* ---------- 切り込みの点 ---------- */
  /** 画面の点を、頂点・辺・面の中の点に合わせる。half なら辺の真ん中 */
  node(x, y, half) { const m = this.m, v = this.vert(x, y, 10); if (v >= 0) return { v, P: this.out(m.p(v)) }; const e = this.edge(x, y, 9); if (e) { let t = e.t; if (half || Math.abs(t - .5) * dist(this.host.view.project(this.out(m.p(m.hv[e.h]))), this.host.view.project(this.out(m.p(m.to(e.h))))) < 7) t = .5; const n = { h: e.h, t: Math.min(.999, Math.max(.001, t)) }; return { ...n, P: this.out(O.nodeAt(m, n)), mid: t === .5 }; } const f = this.face(x, y); return f ? { p: this.into(f.point), f: f.f, P: f.point } : null; }
  /** 置いた点の間を、視線の向きにまっすぐ切る道筋にする。つながらない所があれば null */
  path(L) { const v = this.host.view, out = []; for (let i = 0; i < L.length; i++) { if (!i) { out.push(L[0]); continue; } const a = L[i - 1].P, b = L[i].P, eye = v.cam.persp ? a.clone().sub(v.eye) : v.B.out.clone(), n = b.clone().sub(a).cross(eye).normalize(), r = O.route(this.m, L[i - 1], L[i], unit(this.dirNormal(n))); if (!r) return null; out.push(...r.slice(1)); } return out; }
  dirNormal(n) { const e = this.M.elements; return [0, 4, 8].map(i => e[i] * n.x + e[i + 1] * n.y + e[i + 2] * n.z); } // 平面の向きは、行列の転置で移る
  mirrored(nodes) { const m = this.m; let all = [nodes]; this.opts.sym.forEach((on, k) => { if (!on) return; const M = O.mirrorMap(m, k), e = this.size() * 1e-6; for (const L of [...all]) { if (L.every(n => Math.abs(O.nodeAt(m, n)[k]) < e)) continue; const r = L.map(n => { if (n.v !== undefined) return M[n.v] >= 0 ? { v: M[n.v] } : null; if (n.h !== undefined) { const a = M[m.hv[n.h]], b = M[m.to(n.h)], q = a >= 0 && b >= 0 && O.edgeOf(m, a, b); return q ? { h: q.h, t: q.same ? n.t : 1 - n.t } : null; } return { p: n.p.map((x, i) => i === k ? -x : x) }; }); if (r.every(Boolean)) all.push(r); } }); return all.flatMap((l, i) => i ? [null, ...l] : l); }
}
/* 視線 r にいちばん近い、線分 a〜b の上の割合 */
function near(r, a, b) { const u = b.clone().sub(a), w = a.clone().sub(r.origin), d = r.direction, B = u.dot(d), A = u.dot(u), den = A - B * B; if (den < 1e-18) return 0; return Math.min(1, Math.max(0, (B * w.dot(d) - u.dot(w)) / den)); }
