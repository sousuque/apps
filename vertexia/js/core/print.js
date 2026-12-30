/* 印刷の準備：造形台、材料、並べ方、立体の組み合わせの結果を作品に入れる。画面には触れない */
import * as D from './doc.js';
import { run } from './mods.js';
import { Matrix4, Vector3, isEmpty } from './math.js';
import { analyse } from './topo.js';
import { solidOf } from './check.js';
import { facesOf, geo, fmOf, cornerUv } from './geo.js';
import { matsOf, matKey, matCopy, MAXSLOT } from './look.js';
export const BEDS = [['一般的な大きさ', 220, 220, 250], ['大きめ', 300, 300, 400], ['小さめ', 180, 180, 180], ['Bambu Lab X1・P1・A1', 256, 256, 256], ['Prusa MK4', 250, 210, 220]].map(([name, x, y, z]) => ({ name, size: [x, y, z] }));
/* 重さの目安（1cm³ あたりのグラム）。製品によって少し違う */
export const MATERIALS = [['PLA', 1.24], ['PETG', 1.27], ['ABS', 1.04], ['ASA', 1.07], ['TPU', 1.21], ['ナイロン', 1.14], ['ポリカーボネート', 1.2], ['レジン', 1.15]];
/** 材料の体積（mm³）。まわり 1.2mm は詰まり、中は fill（0〜1）の割合とみなす */
export const used = (vol, area, fill) => { const wall = Math.min(vol, area * 1.2); return wall + (vol - wall) * fill; };
/** 選んだ物と、その中の物のうち、形のあるもの。隠した物は除く */
export const leaves = (d, ids) => [...new Set(ids.flatMap(i => D.under(d, i)))].filter(i => D.baseOf(d.objs[i]) && !D.hidden(d, i));
const top = (d, id) => { while (d.objs[id].parent) id = d.objs[id].parent; return id; };
export const partOf = (d, id, inv = null) => { const m = D.world(d, id); if (inv) m.premultiply(inv); return { id, root: top(d, id), name: d.objs[id].name, g: D.geoOf(d.objs[id], d), m: m.elements, flip: m.determinant() < 0 }; };
export const partsOf = (d, ids = d.root) => leaves(d, ids).map(i => partOf(d, i));

/* ---------- 立体の組み合わせ ---------- */
/** 計算に渡すもの。最後に選んだ物が基になる */
export function boolJob(d, ids, op) {
  const last = ids.at(-1); if (op !== 'add' && D.isGroup(d.objs[last])) throw new D.Refuse('最後に選ぶ物（残すほう）は、まとまりでない物にしてください'); const tail = D.isGroup(d.objs[last]) ? leaves(d, [last]).at(-1) : last, L = leaves(d, ids).filter(i => i !== tail); if (!D.baseOf(d.objs[tail] ?? {}) || D.hidden(d, tail)) throw new D.Refuse('形のある物を選んでください'); if (op !== 'add' && !L.length) throw new D.Refuse('物を 2 つ以上選んでください'); if ([tail, ...L].some(i => D.locked(d, i))) throw new D.Refuse('固定されている物があります');
  const o = d.objs[tail], F = D.parentWorld(d, tail).multiply(new Matrix4().multiplyMatrices(D.local(o), new Matrix4().makeScale(...D.ev(o.scale).map(v => 1 / v)))); if (!(Math.abs(F.determinant()) > 1e-30)) throw new D.Refuse('大きさが 0 の向きがあります');
  /* 質感：引くときは、切り口も基になる物の質感にする。ほかは、それぞれの質感を持ち寄る */
  const slots = [...o.slots ?? []], keys = matsOf(o).map(m => matKey(m)), skins = i => { if (i === tail) return matsOf(o).map((_, k) => k); if (op === 'cut') return matsOf(d.objs[i]).map(() => 0); return matsOf(d.objs[i]).map(m => { const s = matKey(m); let k = keys.indexOf(s); if (k < 0 && keys.length <= MAXSLOT) { k = keys.push(s) - 1; slots.push({ name: m.id ? d.objs[i].name : m.name ?? d.objs[i].name, ...matCopy(m) }); } return Math.max(0, k); }); };
  return { target: tail, tools: L, list: [tail, ...L].map(i => ({ ...partOf(d, i), skins: skins(i) })), slots, inv: F.invert().elements };
}
/** 加工を、はじめから upto 個まで確定する。戻り値の geo に名前を付けて、apply に渡す */
export function finish(d, id, upto = Infinity) { const o = d.objs[id], b = D.bake(d, id, run(o, D.baseOf(o), d, D.clock.t, upto === Infinity ? 1e9 : upto).g); return { geo: b.geo, apply: name => D.edit(b.apply(name), (_, own) => { const q = own(id), l = (q.mods ?? []).slice(upto); if (l.length) q.mods = l; else delete q.mods; delete q.outline; }) }; }
/* 組み合わせた形（name）を、id の元の形にする */
export const settle = (d, id, name) => D.edit(D.bake(d, id).apply(name), (_, own) => { const o = own(id); delete o.mods; delete o.outline; });
/** 結果（name は G に入れた名前）を、基になった物に入れる。keep なら、使った物を残す */
export function boolApply(d, { target, tools, slots }, name, keep) {
  let n = settle(d, target, name); if (slots?.length) n = D.setField(n, [target], 'slots', slots); if (!keep) { const S = new Set(tools); for (const id of tools) { const rest = n.objs[id].kids.filter(k => !S.has(k)); if (rest.length) n = D.reparent(n, rest, n.objs[id].parent); } const up = new Set(); for (const id of tools) for (let p = n.objs[id]?.parent; p; p = n.objs[p].parent) up.add(p); n = D.remove(n, tools.filter(i => n.objs[i])); for (let go = true; go;) { go = false; for (const p of up) if (n.objs[p] && D.isGroup(n.objs[p]) && !n.objs[p].kids.length) { n = D.remove(n, [p]); go = true; } } }
  return [n, [target]];
}
/** つながっていない部品ごとの形。中の空洞は、まわりの形と一緒にする */
export function shells(g) {
  const F = facesOf(g), S = solidOf({ g, m: new Matrix4().elements }), A = analyse(S.P, S.T), key = (x, y, z) => x + ',' + y + ',' + z, at = new Map(); for (let v = 0; v < A.nv; v++) at.set(key(S.P[v * 3], S.P[v * 3 + 1], S.P[v * 3 + 2]), v); const of = new Map(); for (let t = 0; t < A.T.length; t++) if (!of.has(A.T[t])) of.set(A.T[t], A.sheet[Math.floor(t / 3)]);
  A.sheets.forEach((q, k) => { if (q.dir < 0 && q.in.length) A.shell.join(k, q.in.reduce((a, b) => A.sheets[b].vol < A.sheets[a].vol ? b : a)); }); const G = new Map(); for (const [i, f] of F.entries()) { const v = f[0], w = at.get(key(...[0, 1, 2].map(k => g.pos[v * 3 + k] * 1000))), k = of.has(w) ? A.shell.find(of.get(w)) : -1; (G.get(k) ?? G.set(k, []).get(k)).push([f, fmOf(g, i), i]); }
  return [...G.values()].map(l => { const map = new Map(), pos = []; const fs = l.map(([f]) => f.map(v => { let w = map.get(v); if (w === undefined) { map.set(v, w = map.size); pos.push(g.pos[v * 3], g.pos[v * 3 + 1], g.pos[v * 3 + 2]); } return w; })); const q = geo(pos, fs, l.map(x => x[1])); if (g.uv) q.uv = Float32Array.from(l.flatMap(x => cornerUv(g, x[2]).flat())); return q; });
}

/** 「足す」に渡すもの。1 つの物の中で重なっている部品も 1 つになるように、ばらばらにしておく */
export const explode = list => list.flatMap(x => { const L = shells(x.g); return L.length > 1 && L.length <= 300 ? L.map(g => ({ ...x, g })) : [x]; });

/* ---------- 造形台 ---------- */
/** 向き n（世界）の面が下に来るように回し、台に付ける */
export function lay(d, id, n) {
  const v = new Vector3(...n).normalize(), ax = v.clone().cross(new Vector3(0, 0, -1)), s = ax.length(), deg = Math.atan2(s, -v.z) * 180 / Math.PI; if (D.locked(d, id)) throw new D.Refuse('固定されています'); if (deg > 1e-6) d = D.rotateBy(d, [id], s > 1e-9 ? ax.toArray() : [1, 0, 0], deg); return D.toFloor(d, [id]);
}
/** 台の上に、gap（メートル）ずつ離して並べる。戻り値 [作品, 載りきらなかった物] */
export function arrange(d, ids, bed, gap) {
  const L = D.movable(d, ids).map(id => ({ id, b: D.worldBox(d, [id]) })).filter(x => !isEmpty(x.b)).map(x => ({ ...x, w: x.b.max[0] - x.b.min[0], h: x.b.max[1] - x.b.min[1] })).sort((a, b) => b.w * b.h - a.w * a.h); if (!L.length) throw new D.Refuse('並べられる物がありません'); const [W, H] = bed.map(v => v / 1000), P = [], out = [], e = 1e-9;
  for (const x of L) { const xs = [0, ...P.map(p => p.x + p.w + gap)].sort((a, b) => a - b), ys = [0, ...P.map(p => p.y + p.h + gap)].sort((a, b) => a - b); let best = null; for (const Y of ys) { if (Y + x.h > H + e) break; for (const X of xs) { if (X + x.w > W + e) break; if (P.some(p => X < p.x + p.w + gap - e && X + x.w + gap > p.x + e && Y < p.y + p.h + gap - e && Y + x.h + gap > p.y + e)) continue; const a = Math.max(X + x.w, ...P.map(p => p.x + p.w)), b = Math.max(Y + x.h, ...P.map(p => p.y + p.h)), c = Math.max(a / W, b / H) + (a / W * b / H) * .01; if (!best || c < best.c - 1e-12) best = { X, Y, c }; break; } } if (best) P.push(Object.assign(x, { x: best.X, y: best.Y })); else out.push(x); }
  const w = Math.max(0, ...P.map(p => p.x + p.w)), h = Math.max(0, ...P.map(p => p.y + p.h)); let y = -H / 2; for (const x of out) { x.x = W / 2 + gap * 2 + w / 2; x.y = y + h / 2; y += x.h + gap; } for (const x of [...P, ...out]) d = D.moveBy(d, [x.id], [x.x - w / 2 - x.b.min[0], x.y - h / 2 - x.b.min[1], -x.b.min[2]]); return [d, out.map(x => x.id)];
}
