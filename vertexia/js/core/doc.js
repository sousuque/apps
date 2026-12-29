/* 作品のデータと、その変更。画面には触れない。
   作品は書き換えず、変えた所だけを新しくした写しを返す。履歴は写しを並べるだけなので、取り消せば必ず元と同じになる。
   時間で変えられる値（位置・回転・大きさ・色など）は { v: 値, k: [[ミリ秒, 値], …] } で持つ。k は段階5で使う。読むときは必ず ev を通す */
import { Matrix4, Vector3, Quaternion, quatOf, anglesOf, compose, decompose, emptyBox, grow, join, isEmpty, sizeOf, midOf } from './math.js';
import { shapeGeo, tidyShape, SHAPES, defaults } from './shapes.js';
import { boxOf } from './geo.js';
import { MPROPS, LPROPS, CPROPS, LIGHTS, MAXSLOT, cleanLook, cleanShot, cleanRest } from './look.js';
export const VERSION = 2, UNITS = { mm: 1000, cm: 100, m: 1 };
export class Refuse extends Error { } // 使う人に理由を伝えて止めるとき
export const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(10)), b => (b % 36).toString(36)).join('');
export const prop = v => ({ v });
export function ev(p, t = 0) {
  const k = p.k; if (!k?.length) return p.v; if (t <= k[0][0]) return k[0][1]; const n = k.length - 1; if (t >= k[n][0]) return k[n][1];
  let i = 0; while (k[i + 1][0] <= t) i++; const [a, x] = k[i], [b, y] = k[i + 1], r = (t - a) / (b - a), mix = (p, q) => p + (q - p) * r;
  return Array.isArray(x) ? x.map((c, j) => mix(c, y[j])) : mix(x, y);
}
/* ---------- 作る・読む ---------- */
const now = () => Date.now();
export const newDoc = (name = '無題') => ({ version: VERSION, id: uid(), name, unit: 'mm', at: now(), root: [], objs: {} });
export const newObj = (name, more = {}) => ({ id: uid(), name, parent: null, kids: [], show: true, lock: false, pos: prop([0, 0, 0]), rot: prop([0, 0, 0]), scale: prop([1, 1, 1]), color: prop([.62, .67, .7]), metal: prop(0), rough: prop(.55), smooth: 30, ...more });
export const isGroup = o => !o.shape && !o.mesh && !o.light && !o.cam;
/** 読み込んだ形の置き場（名前 → 形）。形は書き換えないので、どの作品・どの履歴からも同じものを使う */
export const G = new Map();
export const geoOf = o => o.mesh ? G.get(o.mesh) ?? null : o.shape && o.shape.type !== 'text' ? shapeGeo(o.shape) : null;
export const local = (o, t = 0) => compose(ev(o.pos, t), ev(o.rot, t), ev(o.scale, t));
export function world(d, id, t = 0) { const m = local(d.objs[id], t); for (let p = d.objs[id].parent; p; p = d.objs[p].parent) m.premultiply(local(d.objs[p], t)); return m; }
export const parentWorld = (d, id, t) => d.objs[id].parent ? world(d, d.objs[id].parent, t) : new Matrix4();
export function* walk(d, ids = d.root) { for (const id of ids) { yield id; yield* walk(d, d.objs[id].kids); } }
export const under = (d, id) => [...walk(d, [id])];
export function hasAbove(d, id, set) { for (let p = d.objs[id].parent; p; p = d.objs[p].parent) if (set.has(p)) return true; return false; }
/** 選んだ物のうち、親も選ばれているものを除く（親と一緒に動くため） */
export const tops = (d, ids) => { const s = new Set(ids); return ids.filter(i => d.objs[i] && !hasAbove(d, i, s)); };
const flag = (d, id, f) => { for (let o = d.objs[id]; o; o = d.objs[o.parent]) if (f(o)) return true; return false; };
export const hidden = (d, id) => flag(d, id, o => !o.show), locked = (d, id) => flag(d, id, o => o.lock);
/** まとまりの中の物を画面で押したときに選ぶもの（いちばん外のまとまり） */
export const outer = (d, id) => { let r = id; for (let p = d.objs[id].parent; p; p = d.objs[p].parent) if (isGroup(d.objs[p])) r = p; return r; };
const memoBox = new WeakMap();
export function worldBox(d, ids, t = 0, all = true) {
  let b = emptyBox(); for (const id of all ? new Set(ids.flatMap(i => under(d, i))) : ids) { const g = geoOf(d.objs[id]); if (!g || hidden(d, id)) continue; const m = world(d, id, t), k = m.elements.join(); let c = memoBox.get(g); if (!c) memoBox.set(g, c = new Map()); let x = c.get(k); if (!x) { if (c.size > 40) c.clear(); c.set(k, x = grow(emptyBox(), g.pos, m)); } b = join(b, x); } return b;
}
/** 物の向きのままで測った枠。まとまりは中身をすべて含む */
export function localBox(d, id, t = 0) {
  const o = d.objs[id], g = geoOf(o); if (g) return boxOf(g); let b = emptyBox(); const go = (i, m) => { const q = d.objs[i], w = m.clone().multiply(local(q, t)), h = geoOf(q); if (h) grow(b, h.pos, w); for (const k of q.kids) go(k, w); }; for (const k of o.kids) go(k, new Matrix4()); return b;
}
/** 幅・奥行き・高さ（メートル）。親の大きさも含めた、実際の長さ */
const stretch = (d, id, t) => { const e = world(d, id, t).elements; return [0, 4, 8].map(i => Math.hypot(e[i], e[i + 1], e[i + 2])); };
export const dims = (d, id, t = 0) => { const s = stretch(d, id, t); return sizeOf(localBox(d, id, t)).map((v, i) => v * s[i]); };

/* ---------- 変える ---------- */
/** fn に渡す写しは、own(id) で取り出した物だけを書き換えてよい */
export function edit(d, fn) { const n = { ...d, root: d.root, objs: { ...d.objs }, at: now() }, mine = new Set(), own = id => { if (!mine.has(id)) { mine.add(id); n.objs[id] = { ...n.objs[id] }; } return n.objs[id]; }; fn(n, own); return n; }
const put = (o, k, v) => { o[k] = { ...o[k], v }; };
export const setProp = (d, ids, k, v) => edit(d, (n, own) => { for (const id of ids) put(own(id), k, typeof v === 'function' ? v(n.objs[id][k] && ev(n.objs[id][k])) : v); });
export const setField = (d, ids, k, v) => edit(d, (n, own) => { for (const id of ids) own(id)[k] = v; });
const setKids = (n, own, p, l) => { if (p) own(p).kids = l; else n.root = l; }, kidsOf = (n, p) => p ? n.objs[p].kids : n.root;
export const addTo = (d, objs, tops = objs.map(o => o.id), parent = null) => edit(d, (n, own) => { for (const o of objs) n.objs[o.id] = o; for (const id of tops) n.objs[id] = { ...n.objs[id], parent }; setKids(n, own, parent, [...kidsOf(n, parent), ...tops]); });
export function freeName(d, base) { const s = new Set(Object.values(d.objs).map(o => o.name)); if (!s.has(base)) return base; const b = base.replace(/ \d+$/, ''); for (let i = 2; ; i++) if (!s.has(b + ' ' + i)) return b + ' ' + i; }
/** 図形を、床（Z=0）の上に置く */
export function shapeObj(d, type, p, at = [0, 0, 0]) { const shape = tidyShape({ type, p: { ...defaults(type), ...p } }), h = type === 'plane' ? 0 : type === 'text' ? shape.p.depth : sizeOf(boxOf(shapeGeo(shape)))[2]; return newObj(freeName(d, SHAPES[type].name), { shape, pos: prop([at[0], at[1], at[2] + h / 2]) }); }
export const remove = (d, ids) => edit(d, (n, own) => { for (const id of tops(d, ids)) { const p = n.objs[id].parent; setKids(n, own, p, kidsOf(n, p).filter(k => k !== id)); for (const k of under(n, id)) delete n.objs[k]; } });
export function duplicate(d, ids) {
  const made = [], n = edit(d, (n, own) => { for (const id of tops(d, ids)) { const map = new Map(under(d, id).map(k => [k, uid()])); for (const [a, b] of map) { const o = d.objs[a]; n.objs[b] = { ...o, id: b, name: freeName(n, o.name), kids: o.kids.map(k => map.get(k)), parent: a === id ? o.parent : map.get(o.parent) }; } const p = d.objs[id].parent, l = [...kidsOf(n, p)]; l.splice(l.indexOf(id) + 1, 0, map.get(id)); setKids(n, own, p, l); made.push(map.get(id)); } }); return [n, made];
}
/** 見た目の位置を変えずに、親の中での値に直す。斜めにつぶれた形になるときは断る */
function place(n, own, id, W) {
  const P = parentWorld(n, id); if (Math.abs(P.determinant()) < 1e-30) throw new Refuse('親の大きさが 0 なので、変えられません'); const x = decompose(P.invert().multiply(W)); if (x.skew > 1e-6) throw new Refuse('縦横の比が違う親の中で向きが変わると、形が斜めにゆがみます。先に「大きさを形に反映」を行ってください');
  const o = own(id); put(o, 'pos', x.pos); put(o, 'rot', anglesOf(x.quat, ev(o.rot))); put(o, 'scale', x.scale.map(v => Math.abs(v - Math.round(v)) < 1e-12 ? Math.round(v) : v));
}
export function reparent(d, ids, parent, at = Infinity) {
  ids = tops(d, ids); if (parent) for (const id of ids) if (under(d, id).includes(parent)) throw new Refuse('自分の中には入れられません');
  return edit(d, (n, own) => { const W = new Map(ids.map(id => [id, world(d, id)])), dest = kidsOf(n, parent), before = dest.slice(0, at).filter(k => !ids.includes(k)), after = dest.slice(at === Infinity ? dest.length : at).filter(k => !ids.includes(k));
    for (const id of ids) { const p = n.objs[id].parent; if (p !== parent) setKids(n, own, p, kidsOf(n, p).filter(k => k !== id)); } setKids(n, own, parent, [...before, ...ids, ...after]);
    for (const id of ids) if (d.objs[id].parent !== parent) { own(id).parent = parent; place(n, own, id, W.get(id)); } });
}
export function group(d, ids) {
  ids = tops(d, [...walk(d)].filter(i => ids.includes(i))); if (!ids.length) return [d, []]; const p = d.objs[ids[0]].parent, same = ids.every(i => d.objs[i].parent === p) ? p : null, c = midOf(worldBox(d, ids)), g = newObj(freeName(d, 'まとまり'), { parent: same }), P = same ? world(d, same).invert() : null, q = new Vector3(...c); if (P) q.applyMatrix4(P); g.pos = prop(q.toArray());
  const l = same ? d.objs[same].kids : d.root, at = same === p ? Math.min(...ids.map(i => l.indexOf(i))) : l.length; let n = edit(d, (n, own) => { n.objs[g.id] = g; const k = [...l]; k.splice(at, 0, g.id); setKids(n, own, same, k); }); return [reparent(n, ids, g.id), [g.id]];
}
export function ungroup(d, ids) { const out = []; for (const id of tops(d, ids)) { const o = d.objs[id]; if (!isGroup(o)) { out.push(id); continue; } const l = o.parent ? d.objs[o.parent].kids : d.root; if (o.kids.length) d = reparent(d, o.kids, o.parent, l.indexOf(id)); out.push(...o.kids); d = remove(d, [id]); } return [d, out]; }

/* ---------- 動かす・回す・拡大縮小。基準はいつも、操作を始めたときの作品 d ---------- */
export const movable = (d, ids) => tops(d, ids).filter(i => !locked(d, i));
export const moveBy = (d, ids, v) => edit(d, (n, own) => { for (const id of movable(d, ids)) { const P = parentWorld(d, id).invert(), o = own(id), w = world(d, id), p = new Vector3().setFromMatrixPosition(w).add(new Vector3(...v)).applyMatrix4(P); put(o, 'pos', d.objs[id].parent ? p.toArray() : ev(o.pos).map((c, i) => c + v[i])); } });
/** 世界の軸 axis のまわりに deg 度回す。pivot がなければ、それぞれの原点で回す */
export const rotateBy = (d, ids, axis, deg, pivot = null) => edit(d, (n, own) => {
  const Q = new Quaternion().setFromAxisAngle(new Vector3(...axis).normalize(), deg * Math.PI / 180);
  for (const id of movable(d, ids)) { const o = own(id), P = parentWorld(d, id), pq = decompose(P).quat, r = pq.clone().invert().multiply(Q).multiply(pq).multiply(quatOf(ev(o.rot))); put(o, 'rot', anglesOf(r, ev(o.rot)));
    if (pivot) { const c = new Vector3(...pivot), w = new Vector3().setFromMatrixPosition(world(d, id)).sub(c).applyQuaternion(Q).add(c); put(o, 'pos', w.applyMatrix4(P.invert()).toArray()); } }
});
/** 物の向きのままの軸で大きさを変える。f は [X, Y, Z] の倍率。pivot からの距離も変える */
export const scaleBy = (d, ids, f, pivot = null) => edit(d, (n, own) => {
  for (const id of movable(d, ids)) { const o = own(id); put(o, 'scale', ev(o.scale).map((v, i) => v * f[i])); if (pivot) { const c = new Vector3(...pivot), w = new Vector3().setFromMatrixPosition(world(d, id)).sub(c).multiply(new Vector3(...f)).add(c); put(o, 'pos', w.applyMatrix4(parentWorld(d, id).invert()).toArray()); } }
});
/** 寸法を決める。keep なら縦横の比を保つ。底の高さは変えない */
export function setDim(d, id, axis, size, keep = false) {
  const now = dims(d, id)[axis]; if (!(size > 0)) throw new Refuse('0 より大きい値を入れてください'); if (!(now > 0)) throw new Refuse('この向きには厚みがありません');
  const k = size / now, base = worldBox(d, [id]).min[2], raw = sizeOf(localBox(d, id))[axis], root = !d.objs[id].parent;
  let n = setProp(d, [id], 'scale', s => s.map((v, i) => i === axis && root ? Math.sign(v) * size / raw : keep || i === axis ? v * k : v)); const z = base - worldBox(n, [id]).min[2]; return Math.abs(z) > 1e-12 ? edit(n, (m, own) => { const o = own(id), p = new Vector3().setFromMatrixPosition(world(n, id)).add(new Vector3(0, 0, z)); put(o, 'pos', root ? [ev(o.pos)[0], ev(o.pos)[1], ev(o.pos)[2] + z] : p.applyMatrix4(parentWorld(n, id).invert()).toArray()); }) : n;
}
/** そろえる。how は min・mid・max。基準は、最後に選んだ物（ref）か、選んだ物全体 */
export function align(d, ids, axis, how, ref = null) {
  const l = movable(d, ids), at = b => how === 'min' ? b.min[axis] : how === 'max' ? b.max[axis] : (b.min[axis] + b.max[axis]) / 2, to = at(worldBox(d, ref ? [ref] : tops(d, ids))); if (!Number.isFinite(to)) return d;
  for (const id of l) { if (id === ref) continue; const b = worldBox(d, [id]); if (isEmpty(b)) continue; const v = [0, 0, 0]; v[axis] = to - at(b); if (v[axis]) d = moveBy(d, [id], v); } return d;
}
/** 両端は動かさず、すき間が等しくなるように並べる */
export function spread(d, ids, axis) {
  const l = movable(d, ids).map(id => ({ id, b: worldBox(d, [id]) })).filter(x => !isEmpty(x.b)).sort((a, b) => a.b.min[axis] + a.b.max[axis] - b.b.min[axis] - b.b.max[axis]); if (l.length < 3) throw new Refuse('等間隔に並べるには、3 つ以上選んでください');
  const len = x => x.b.max[axis] - x.b.min[axis], gap = (l.at(-1).b.max[axis] - l[0].b.min[axis] - l.reduce((s, x) => s + len(x), 0)) / (l.length - 1); let p = l[0].b.min[axis]; for (const x of l) { const v = [0, 0, 0]; v[axis] = p - x.b.min[axis]; if (Math.abs(v[axis]) > 1e-12) d = moveBy(d, [x.id], v); p += len(x) + gap; } return d;
}
export function toFloor(d, ids) { for (const id of movable(d, ids)) { const b = worldBox(d, [id]); if (!isEmpty(b) && b.min[2]) d = moveBy(d, [id], [0, 0, -b.min[2]]); } return d; }
/** 大きさを形に反映する。形の頂点を変え、大きさを 1 に戻す。図形は、ふつうの形になる。戻り値の geos は、名前を付けて G に入れるもの */
export function bake(d, id) {
  const o = d.objs[id], g = geoOf(o), s = ev(o.scale); if (!g) throw new Refuse('形のある物を選んでください'); if (s.some(v => !v)) throw new Refuse('大きさが 0 の向きがあります');
  const pos = g.pos.slice(); for (let i = 0; i < pos.length; i++) pos[i] *= s[i % 3]; let idx = g.idx; if (s[0] * s[1] * s[2] < 0) { idx = idx.slice(); for (let f = 0; f < g.off.length - 1; f++) idx.subarray(g.off[f], g.off[f + 1]).reverse(); }
  return { geo: { ...g, pos, idx }, apply: name => edit(d, (n, own) => { const q = own(id); delete q.shape; q.mesh = name; put(q, 'scale', [1, 1, 1]); for (const k of q.kids) { const c = own(k), S = new Matrix4().makeScale(...s).multiply(local(c)), x = decompose(S); if (x.skew > 1e-6) throw new Refuse('中の物が斜めにゆがむので、反映できません。中の物を外に出してから行ってください'); put(c, 'pos', x.pos); put(c, 'rot', anglesOf(x.quat, ev(c.rot))); put(c, 'scale', x.scale); } }) };
}

/* ---------- 読み込んだ作品を確かめる。知らない項目は捨て、つながりのおかしい所を直す ---------- */
const num = (v, d, a = -1e6, b = 1e6) => typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d, vec = (v, d, a, b) => Array.isArray(v) && v.length === 3 ? v.map((x, i) => num(x, d[i], a, b)) : d;
const cleanProp = (p, d, a, b) => { const one = v => Array.isArray(d) ? vec(v, d, a, b) : num(v, d, a, b), o = { v: one(p?.v) }; if (Array.isArray(p?.k)) { const k = p.k.filter(x => Array.isArray(x) && Number.isFinite(x[0])).map(x => [x[0], one(x[1])]).sort((x, y) => x[0] - y[0]); if (k.length) o.k = k; } return o; };
const cleanMat = (m, q) => { for (const k in MPROPS) if (m[k]) q[k] = cleanProp(m[k], ...MPROPS[k]); return Object.assign(q, cleanRest(m)); };
export function cleanDoc(x) {
  if (!x || typeof x !== 'object' || !x.objs || !Array.isArray(x.root)) throw new Refuse('Vertexia の作品ではありません'); if (!(x.version <= VERSION)) throw new Refuse('新しい版の Vertexia で作った作品です。ページを読み込み直してから開いてください');
  const d = { version: VERSION, id: /^[\w-]{1,40}$/.test(x.id) ? x.id : uid(), name: String(x.name ?? '無題').slice(0, 200), unit: UNITS[x.unit] ? x.unit : 'mm', at: num(x.at, now(), 0, 1e15), root: [], objs: {} }, D = newObj('');
  const add = (id, parent) => { const o = Object.hasOwn(x.objs, id) ? x.objs[id] : null; if (!o || d.objs[id] || !/^[\w-]{1,40}$/.test(id) || id === '__proto__') return false; const q = d.objs[id] = { id, name: String(o.name ?? '物').slice(0, 200), parent, kids: [], show: o.show !== false, lock: !!o.lock, pos: cleanProp(o.pos, D.pos.v), rot: cleanProp(o.rot, D.rot.v, -1e7, 1e7), scale: cleanProp(o.scale, D.scale.v), color: cleanProp(o.color, D.color.v, 0, 1), metal: cleanProp(o.metal, 0, 0, 1), rough: cleanProp(o.rough, .55, 0, 1), smooth: num(o.smooth, 30, 0, 180) }; cleanMat(o, q);
    if (Array.isArray(o.slots) && o.slots.length) { const l = o.slots.slice(0, MAXSLOT).filter(x => x && typeof x === 'object').map(x => cleanMat(x, { name: String(x.name ?? '質感').slice(0, 100) })); if (l.length) q.slots = l; } if (Object.hasOwn(LIGHTS, o.light)) { q.light = o.light; for (const k in LPROPS) if (o[k]) q[k] = cleanProp(o[k], LIGHTS[o.light][k] ?? 0, ...LPROPS[k]); } else if (o.cam) { q.cam = true; for (const k in CPROPS) if (o[k]) q[k] = cleanProp(o[k], ...CPROPS[k]); }
    if (q.light || q.cam) { for (const k of Array.isArray(o.kids) ? o.kids : []) if (add(k, id)) q.kids.push(k); return true; } const s = tidyShape(o.shape); if (s) q.shape = s; if (/^[0-9a-f]{32}$/.test(o.mesh)) q.mesh = o.mesh; if (s?.type === 'text' && !q.mesh) delete q.shape; for (const k of Array.isArray(o.kids) ? o.kids : []) if (add(k, id)) q.kids.push(k); return true; };
  for (const id of x.root) if (add(id, null)) d.root.push(id); const look = cleanLook(x.look), shot = cleanShot(x.shot, d.objs); if (look) d.look = look; if (shot) d.shot = shot; return d;
}
export const meshesOf = d => [...new Set(Object.values(d.objs).map(o => o.mesh).filter(Boolean))];
/** 読み込んだ木（js/core/io.js）を作品に足す。names は、形 → 名前 */
export function addTree(d, nodes, names) {
  const objs = [], top = []; const go = (n, parent) => { const o = newObj(freeName({ objs: Object.fromEntries([...Object.entries(d.objs), ...objs.map(o => [o.id, o])]) }, n.name || '物'), { parent, pos: prop(n.pos ?? [0, 0, 0]), rot: prop(n.quat ? anglesOf(new Quaternion(...n.quat)) : [0, 0, 0]), scale: prop(n.scale ?? [1, 1, 1]) }); if (n.geo) o.mesh = names.get(n.geo); if (n.mat) for (const k in MPROPS) if (n.mat[k] != null) o[k] = prop(n.mat[k]); if (n.smooth != null) o.smooth = n.smooth; objs.push(o); o.kids = (n.kids ?? []).map(k => go(k, o.id)); return o.id; };
  for (const n of nodes) top.push(go(n, null)); return [addTo(d, objs, top), top];
}

/* ---------- 履歴。段階2の頂点の編集も同じ所に積めるように、項目は undo と redo を持つ ---------- */
export class History {
  constructor(max = 500) { this.max = max; this.clear(); }
  clear() { this.list = []; this.at = 0; }
  /** key が同じ変更が続いたら、1 つにまとめる（欄の上でなぞっている間など） */
  push(e) { const l = this.list[this.at - 1]; if (e.key && l?.key === e.key && e.time - l.time < 1200 && this.at === this.list.length) { l.redo = e.redo; l.time = e.time; return; } this.list.length = this.at; this.list.push(e); if (this.list.length > this.max) this.list.shift(); this.at = this.list.length; }
  undo() { if (!this.at) return null; const e = this.list[--this.at]; e.undo(); return e; }
  redo() { const e = this.list[this.at]; if (!e) return null; this.at++; e.redo(); return e; }
}
