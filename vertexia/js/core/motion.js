/* 動き：時間軸の印（キー）の編集、線に沿う動き、ひな形。画面には触れない。時刻はミリ秒。
   印は、値 { v, k: [[時刻, 値, 速さの変わり方], …] } の k。速さの変わり方は、その印から次の印までに効く（読む側は doc.js の ev） */
import { ev, prop, edit, clock, setField, newObj, addTo, freeName, tops, walk, baseOf, under, worldBox, Refuse } from './doc.js';
import { subject, frameOf, aim, camsOf, setPose } from './look.js';
import { MODS } from './mods.js';
import { midOf, sizeOf, emptyBox, join } from './math.js';
export const ANIM = { len: 5000, fps: 30, loop: null }, FPS = [24, 30, 60], animOf = d => ({ ...ANIM, ...d.anim }), EPS = .02;
/** 値の名前と、画面での呼び名 */
export const NAMES = { pos: '位置', rot: '回転', scale: '大きさ', along: '線の上の場所', color: '色', metal: '金属らしさ', rough: '粗さ', clear: '透明', ior: '光の曲がり', glow: '光る色', glowp: '光る強さ', bump: '凹凸の強さ', power: '明るさ', size: '光の大きさ', angle: '広がり', soft: 'ふちのぼけ', lw: '幅', lh: '高さ', focal: '焦点距離', fstop: 'ぼけ', focus: 'ピント' };
export const EASE = [['l', '一定の速さ'], ['s', 'なめらか'], ['i', 'だんだん速く'], ['o', 'だんだん遅く'], ['h', '次の印まで止める']];
export const frames = a => Math.max(1, Math.round(a.len * a.fps / 1000)), frameAt = (t, fps) => Math.round(t * fps / 1000), timeOf = (f, fps) => f * 1000 / fps, snap = (t, fps) => timeOf(frameAt(t, fps), fps);
export function cleanAnim(x) { if (!x || typeof x !== 'object') return undefined; const n = (v, d, a, b) => typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d, r = { len: n(x.len, ANIM.len, 10, 36e5), fps: FPS.includes(x.fps) ? x.fps : 30, loop: null }; if (Array.isArray(x.loop) && x.loop.length === 2) { const a = n(x.loop[0], 0, 0, r.len), b = n(x.loop[1], r.len, 0, r.len); if (b > a) r.loop = [a, b]; } return r; }

/* ---------- 印。1 つの印は { id, slot, key, t }。slot は質感の番号（-1 は物の値、0 からは slots） ---------- */
export const trackKey = x => x.id + '|' + x.slot + '|' + x.key, keyName = x => trackKey(x) + '|' + x.t.toFixed(2);
/** 動きの付いた値すべて */
export function tracks(d, ids = [...walk(d)]) { const out = []; for (const id of ids) { const o = d.objs[id]; if (!o) continue; for (const key in NAMES) if (o[key]?.k?.length) out.push({ id, slot: -1, key, p: o[key] }); (o.slots ?? []).forEach((m, slot) => { for (const key in NAMES) if (m[key]?.k?.length) out.push({ id, slot, key, p: m[key] }); }); for (const m of o.mods ?? []) for (const key in MODS[m.type].p) if (m[key]?.k?.length) out.push({ id, slot: 'm' + m.id, key, p: m[key] }); } return out; }
export const moving = d => tracks(d).length > 0 || Object.values(d.objs).some(o => o.follow || o.aim);
/** 値を持っている所。slot は、-1 が物、0 からが質感、'm…' が加工 */
export const heldBy = (o, slot) => typeof slot === 'string' ? o?.mods?.find(m => 'm' + m.id === slot) : slot < 0 ? o : o?.slots?.[slot];
const holder = (n, own, x) => { const o = own(x.id); if (x.slot < 0) return o; if (typeof x.slot === 'string') { const i = o.mods.findIndex(m => 'm' + m.id === x.slot); o.mods = [...o.mods]; return o.mods[i] = { ...o.mods[i] }; } o.slots = [...o.slots]; return o.slots[x.slot] = { ...o.slots[x.slot] }; }, src = (d, x) => heldBy(d.objs[x.id], x.slot)?.[x.key];
const sortK = k => k.sort((a, b) => a[0] - b[0]);
/* 値の印の並びを変える。空になったら、今の値のまま止まった値にする */
const rekey = (d, m) => edit(d, (n, own) => { for (const { x, k } of m) { const p = src(d, x), h = holder(n, own, x); if (k.length) h[x.key] = { v: p.v, k: sortK(k) }; else h[x.key] = { v: ev(p) }; } });
const byTrack = sel => { const m = new Map(); for (const s of sel) (m.get(trackKey(s)) ?? m.set(trackKey(s), []).get(trackKey(s))).push(s); return m; }, picked = (l, t) => l.some(s => Math.abs(s.t - t) < EPS);
/** 選んだ印の時刻を fn で変える。戻り値 [作品, 新しい選択]。同じ時刻に来た、選んでいない印は置き換わる */
export function shiftKeys(d, sel, fn) {
  const L = [], out = []; for (const l of byTrack(sel).values()) { const p = src(d, l[0]); if (!p?.k) continue; const moved = [], rest = []; for (const q of p.k) if (picked(l, q[0])) { const t = Math.max(0, fn(q[0])); const same = moved.findIndex(m => Math.abs(m[0] - t) < EPS); if (same >= 0) moved.splice(same, 1); moved.push([t, ...q.slice(1)]); } else rest.push(q); L.push({ x: l[0], k: [...rest.filter(q => !picked(moved.map(m => ({ t: m[0] })), q[0])), ...moved] }); for (const m of moved) out.push({ ...l[0], t: m[0] }); } return [rekey(d, L), out];
}
export const moveKeys = (d, sel, dt) => { const lo = Math.min(...sel.map(s => s.t)); dt = Math.max(dt, -lo); return shiftKeys(d, sel, t => t + dt); };
/** at を動かさずに、間を f 倍にする。fps のこまにそろえる */
export const stretchKeys = (d, sel, at, f, fps) => shiftKeys(d, sel, t => { const x = at + (t - at) * f; return fps ? snap(x, fps) : x; });
export const dropKeys = (d, sel) => rekey(d, [...byTrack(sel).values()].map(l => ({ x: l[0], k: (src(d, l[0])?.k ?? []).filter(q => !picked(l, q[0])) })));
export const easeKeys = (d, sel, e) => rekey(d, [...byTrack(sel).values()].map(l => ({ x: l[0], k: src(d, l[0]).k.map(q => picked(l, q[0]) ? e === 'l' ? [q[0], q[1]] : [q[0], q[1], e] : q) })));
export const easeOf = (d, s) => { const q = src(d, s)?.k?.find(q => Math.abs(q[0] - s.t) < EPS); return q ? q[2] ?? 'l' : null; };
/** 印を写して、時刻 at から並ぶように貼る */
export function pasteKeys(d, clip, at) { const lo = Math.min(...clip.map(c => c.t)), L = new Map(), out = []; for (const c of clip) { const p = src(d, c); if (!p) continue; const k = trackKey(c); if (!L.has(k)) L.set(k, { x: c, k: [...p.k ?? []] }); const e = L.get(k), t = at + c.t - lo; e.k = e.k.filter(q => Math.abs(q[0] - t) >= EPS); e.k.push([t, c.v, ...(c.e && c.e !== 'l' ? [c.e] : [])]); out.push({ id: c.id, slot: c.slot, key: c.key, t }); } return [rekey(d, [...L.values()]), out]; }
export const copyKeys = (d, sel) => sel.map(s => { const q = src(d, s)?.k?.find(q => Math.abs(q[0] - s.t) < EPS); return q && { ...s, v: q[1], e: q[2] }; }).filter(Boolean);
/** 今の値を、今の時刻に記録する */
export const addKeys = (d, ids, keys, t = clock.t) => edit(d, (n, own) => { for (const id of ids) { const o = own(id); for (const key of keys) { const p = o[key]; if (!p) continue; const v = ev(p, t), k = p.k ?? [], old = k.find(q => Math.abs(q[0] - t) < EPS); if (!old) o[key] = { v: p.v, k: sortK([...k, [t, v, 's']]) }; } } });
export const clearMotion = (d, ids) => { const L = tracks(d, ids).map(x => ({ x, k: [] })); let n = rekey(d, L); return edit(n, (_, own) => { for (const id of ids) if (n.objs[id].follow || n.objs[id].aim) { const o = own(id); delete o.follow; delete o.aim; } }); };
/** 作品の長さを変える。stretch なら、印もすべて同じ割合で伸び縮みさせる */
export const setLen = (d, len, stretch) => { const a = animOf(d), f = len / a.len; let n = d; if (stretch) n = shiftKeys(d, tracks(d).flatMap(x => x.p.k.map(q => ({ ...x, t: q[0] }))), t => snap(t * f, a.fps))[0]; return { ...n, anim: { ...a, len, loop: null } }; };
/** 時間を通した枠。影や床の大きさが、こまごとに変わらないようにするため */
const memo = new WeakMap(); export function sweepBox(d) { let b = memo.get(d); if (b) return b; b = emptyBox(); const a = animOf(d), T = new Set([0, a.len]); for (let i = 1; i < 24; i++) T.add(a.len * i / 24); for (const x of tracks(d)) if (T.size < 80) for (const q of x.p.k) if (q[0] <= a.len) T.add(q[0]); for (const t of T) b = join(b, worldBox(d, d.root, t)); memo.set(d, b); return b; }

/* ---------- つながり ---------- */
/** a の形が、b の形を使って作られているか */
export const builds = (d, a, b, seen = new Set()) => a === b || !seen.has(a) && !!seen.add(a) && (d.objs[a]?.mods ?? []).some(m => m.type === 'bool' && m.ref && builds(d, m.ref, b, seen));
/** 印の行の名前 */
export const label = (o, x) => typeof x.slot === 'string' ? (m => MODS[m.type].name + ' ' + MODS[m.type].p[x.key].label)(heldBy(o, x.slot)) : (x.slot >= 0 ? (o.slots[x.slot].name ?? '') + ' ' : '') + NAMES[x.key];
/** a が、親・線・向く相手をたどって b によるか */
export function depends(d, a, b, seen = new Set()) { if (a === b) return true; if (seen.has(a)) return false; seen.add(a); const o = d.objs[a]; return !!o && [o.follow ? o.follow.id : o.parent, o.aim].some(i => i && depends(d, i, b, seen)); }
export function follow(d, ids, line, turn = true) { return edit(d, (n, own) => { for (const id of ids) { if (line && depends(d, line, id)) throw new Refuse('自分につながっている線には、沿わせられません'); const o = own(id); if (!line) { const f = frameOf(d, id); delete o.follow; delete o.along; const m = setPose({ ...n, objs: { ...n.objs, [id]: o } }, id, f.pos, null); n.objs[id] = m.objs[id]; continue; } const first = !o.follow; o.follow = { id: line, turn }; if (first) { o.pos = prop([0, 0, 0]); if (turn) o.rot = prop([0, 0, 0]); } if (!o.along) o.along = { v: 0, k: [[0, 0], [animOf(d).len, 1]] }; } }); }
export function aimAt(d, ids, to) { return edit(d, (n, own) => { for (const id of ids) { if (to && depends(d, to, id)) throw new Refuse('自分につながっている物には、向けられません'); const o = own(id); if (to) o.aim = to; else { const f = frameOf(d, id); delete o.aim; const m = setPose({ ...n, objs: { ...n.objs, [id]: o } }, id, f.pos, aim(f.out)); n.objs[id] = m.objs[id]; } } }); }
/** 線の形のひな形 */
export function lineObj(d, kind) { const { at, r } = subject(d), R = r * 1.8, z = at[2], P = { circle: [[1, 0], [.7071, .7071], [0, 1], [-.7071, .7071], [-1, 0], [-.7071, -.7071], [0, -1], [.7071, -.7071]].map(([x, y]) => [x * R, y * R, 0]), straight: [[-R, 0, 0], [R, 0, 0]], wave: [-1, -.6, -.2, .2, .6, 1].map((x, i) => [x * R * 1.3, (i % 2 ? 1 : -1) * R * .35, 0]), rise: Array.from({ length: 13 }, (_, i) => [Math.cos(i / 4 * Math.PI) * R, Math.sin(i / 4 * Math.PI) * R, (i / 12 - .5) * r * 2]) }[kind]; return newObj(freeName(d, '線'), { line: { pts: P, closed: kind === 'circle' }, pos: prop([at[0], at[1], z]) }); }

/* ---------- 動きのひな形。どれも [作品, 選ぶ物] を返す ---------- */
const FALL = [1 / 3, 0, 2 / 3, 1 / 3], RISE = [1 / 3, 2 / 3, 2 / 3, 1]; // 物が落ちる・跳ね上がるときの、ちょうど放物線になる曲線
const setK = (d, id, key, k) => setField(d, [id], key, { ...(d.objs[id][key] ?? prop(k[0][1])), k });
/* 絵に使うカメラ。なければ eye（{ pos, rot, focal, focus }）から作る */
function camera(d, eye) { const c = d.shot?.cam; if (c && d.objs[c]?.cam) return [d, c]; const first = camsOf(d)[0]; if (first) return [{ ...d, shot: { w: 1920, h: 1080, ...d.shot, cam: first } }, first]; const o = newObj(freeName(d, 'カメラ'), { cam: true, pos: prop(eye.pos), rot: prop(eye.rot), focal: prop(eye.focal), focus: prop(eye.focus) }); d = addTo(d, [o]); return [{ ...d, shot: { w: 1920, h: 1080, ...d.shot, cam: o.id } }, o.id]; }
const still = (d, id) => { const f = frameOf(d, id, 0); let n = edit(d, (_, own) => { const o = own(id); delete o.follow; delete o.aim; delete o.along; o.pos = prop(ev(o.pos, 0)); o.rot = prop(ev(o.rot, 0)); }); return setPose(n, id, f.pos, aim(f.out)); };
export const TEMPLATES = {
  orbit: { name: '作品の周りを回る', note: 'カメラが 1 周します。終わりと始まりがつながります', make(d, ids, eye) { let c; [d, c] = camera(d, eye); d = still(d, c); const { at } = subject(d), p = frameOf(d, c, 0).pos, a = animOf(d), g = newObj(freeName(d, '回る台'), { pos: prop(at), rot: { v: [0, 0, 0], k: [[0, [0, 0, 0]], [a.len, [0, 0, 360]]] } }); d = addTo(d, [g]); d = edit(d, (n, own) => { const o = own(c), old = o.parent; if (old) own(old).kids = n.objs[old].kids.filter(k => k !== c); else n.root = n.root.filter(k => k !== c); own(g.id).kids = [c]; o.parent = g.id; o.pos = prop(p.map((x, i) => x - at[i])); }); return [d, [c]]; } },
  dolly: { name: '寄る', note: 'カメラが作品へゆっくり近づきます', make(d, ids, eye) { let c; [d, c] = camera(d, eye); d = still(d, c); const at = subject(d).at, p = frameOf(d, c, 0).pos, a = animOf(d), near = p.map((x, i) => at[i] + (x - at[i]) * .55); if (d.objs[c].parent) throw new Refuse('カメラが何かの中に入っています。外に出してから使ってください'); d = setK(d, c, 'pos', [[0, p, 's'], [a.len, near]]); return [setK(d, c, 'focus', [[0, Math.hypot(...p.map((x, i) => x - at[i])), 's'], [a.len, Math.hypot(...near.map((x, i) => x - at[i]))]]), [c]]; } },
  drop: { name: '落ちて弾む', note: '選んだ物が、上から落ちて 3 回弾みます', make(d, ids) { ids = body(d, ids); const a = animOf(d), gap = Math.min(250, a.len * .3 / ids.length); ids.forEach((id, i) => { const p = ev(d.objs[id].pos, a.len), b = worldBox(d, [id], a.len), h = Math.max(...sizeOf(b)) * 2.5, T = Math.min(420, (a.len - gap * ids.length) / 3.2), s = snap(i * gap, a.fps); let t = s; const k = s ? [[0, up(p, h), 'h'], [s, up(p, h), FALL]] : [[0, up(p, h), FALL]]; t += T; for (const e of [.4, .22, .1]) { k.push([snap(t, a.fps), p, RISE]); t += T * e; k.push([snap(t, a.fps), up(p, h * e * e), FALL]); t += T * e; } k.push([snap(t, a.fps), p]); d = setK(d, id, 'pos', k); }); return [d, ids]; } },
  build: { name: '部品が組み上がる', note: '離れた所から、部品が順に集まります', make(d, ids) { ids = body(d, ids); if (ids.length === 1 && d.objs[ids[0]].kids.length > 1) ids = d.objs[ids[0]].kids.filter(i => !d.objs[i].cam && !d.objs[i].light); const a = animOf(d), { at, r } = subject(d, ids), n = ids.length, each = a.len * .8 / (1 + (n - 1) * .5), l = ids.map(id => ({ id, b: worldBox(d, [id], a.len) })).sort((x, y) => x.b.min[2] - y.b.min[2]); l.forEach(({ id, b }, i) => { const p = ev(d.objs[id].pos, a.len), c = midOf(b), v = c.map((x, k) => x - at[k]), w = Math.hypot(...v), u = w > r * .05 ? v.map(x => x / w) : [0, 0, 1], far = p.map((x, k) => x + u[k] * r * 2.2 + (k === 2 ? r * .8 : 0)), s = snap(i * each * .5, a.fps); d = setK(d, id, 'pos', [...(s ? [[0, far, 'h']] : []), [s, far, 'o'], [snap(s + each, a.fps), p]]); }); return [d, ids]; } },
  spin: { name: 'その場で回る', note: '選んだ物が 1 周します', make(d, ids) { ids = body(d, ids); const a = animOf(d); for (const id of ids) { const r = ev(d.objs[id].rot, 0); d = setK(d, id, 'rot', [[0, r], [a.len, [r[0], r[1], r[2] + 360]]]); } return [d, ids]; } },
  appear: { name: '現れる', note: '選んだ物が、順に大きくなって出てきます', make(d, ids) { ids = body(d, ids); const a = animOf(d), n = ids.length, each = Math.min(700, a.len * .8 / (1 + (n - 1) * .4)); ids.forEach((id, i) => { const s = ev(d.objs[id].scale, a.len), z = s.map(x => x * 1e-3), t = snap(i * each * .4, a.fps); d = setK(d, id, 'scale', [...(t ? [[0, z, 'h']] : []), [t, z, [.2, .9, .3, 1.25]], [snap(t + each, a.fps), s]]); }); return [d, ids]; } },
};
const up = (p, h) => [p[0], p[1], p[2] + h];
const body = (d, ids) => { const l = tops(d, ids).filter(i => [...under(d, i)].some(k => baseOf(d.objs[k]))); if (!l.length) throw new Refuse('先に、動かす物を選んでください'); if (l.some(i => d.objs[i].lock)) throw new Refuse('固定されている物があります'); return l; };
