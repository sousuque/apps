/* 質感・光・カメラ・背景の決まりと計算。画面には触れない。長さはメートル、Z が上 */
import { ev, prop, clock, write, world, parentWorld, baseOf, hidden, walk, worldBox, edit, setField, Refuse } from './doc.js';
import { normalsOf, faceCount, faceOf, fmOf, withFm } from './geo.js';
import { Vector3, isEmpty, sizeOf, midOf, RAD, quatOf, anglesOf, decompose } from './math.js';
export const lin = c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4, srgb = c => c <= .0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - .055;
/* ---------- 質感。物そのものが 1 つ目の質感で、slots が 2 つ目から。面ごとの番号は、形（geo.js）の fm にある ---------- */
/** 時間で変えられる値：[はじめの値, 下, 上] */
export const MPROPS = { color: [[.62, .67, .7], 0, 1], metal: [0, 0, 1], rough: [.55, 0, 1], clear: [0, 0, 1], ior: [1.5, 1, 3], glow: [[1, 1, 1], 0, 1], glowp: [0, 0, 1000], bump: [1, 0, 5] };
export const MREST = { tex: null, btex: null, tsize: .02, tasp: 1, proj: 'box' }, PROJ = { uv: '展開した形に', box: '箱', flat: '上から', tube: '円柱', ball: '球' }, MAXSLOT = 32;
export const mv = (m, k, t = clock.t) => m[k] ? ev(m[k], t) : MPROPS[k][0], ms = (m, k) => m[k] ?? MREST[k], matsOf = o => o.slots?.length ? [o, ...o.slots] : [o];
/** 質感の値だけを取り出す・写す */
export const matCopy = m => { const r = {}; for (const k in MPROPS) if (m[k]) r[k] = m[k]; for (const k in MREST) if (m[k] != null) r[k] = m[k]; return r; };
export const matKey = (m, t = clock.t) => JSON.stringify([Object.keys(MPROPS).map(k => mv(m, k, t)), Object.keys(MREST).map(k => ms(m, k))]);
const P = (name, color, metal, rough, more = {}) => ({ name, color, metal, rough, ...more });
/** ひな形。art は、アプリの中で作る模様（js/looks.js） */
export const PRESETS = [
  P('プラスチック', '#d8dadd', 0, .38), P('つやプラスチック', '#b8423a', 0, .12), P('陶器', '#f1eee6', 0, .1), P('ゴム', '#26282b', 0, .85),
  P('鋼', '#c4c7cb', 1, .28), P('みがいた金属', '#e6e8ea', 1, .04), P('アルミ', '#d5d8dc', 1, .5), P('金', '#f3c46a', 1, .2), P('銅', '#e39a72', 1, .3),
  P('ガラス', '#ffffff', 0, 0, { clear: 1, ior: 1.5 }), P('色ガラス', '#7fc8c0', 0, .02, { clear: 1, ior: 1.5 }), P('すりガラス', '#f4f8f8', 0, .4, { clear: 1, ior: 1.45 }),
  P('木', '#ffffff', 0, .55, { art: 'wood', tsize: .06, bump: .3 }), P('布', '#5a7691', 0, .95, { art: 'cloth', tsize: .006, bump: 1.2 }), P('革', '#7a4a2e', 0, .5, { art: 'leather', tsize: .012, bump: .8 }), P('石', '#ffffff', 0, .75, { art: 'stone', tsize: .05, bump: .7 }), P('光る', '#ffffff', 0, .5, { glow: '#ffe2b0', glowp: 6 }),
];
/* ---------- 光とカメラ。向きは、物の -Z の向き。上は +Y ---------- */
export const LIGHTS = { sun: { name: '太陽の光', power: 2.5, size: 1 }, point: { name: '点の光', power: 2, size: .002 }, spot: { name: '円すい状の光', power: 4, size: .002, angle: 50, soft: .3 }, area: { name: '面の光', power: 2.5, lw: .06, lh: .06 } };
/** 値：[名前, 下, 上]。power は、太陽では当たる強さ、ほかは 10cm 離れた所での強さ（同じ 1 なら同じ明るさ）。size は太陽では見かけの角度（°）、ほかは半径 */
export const LPROPS = { power: [0, 1e5], size: [0, 100], angle: [1, 170], soft: [0, 1], lw: [1e-4, 100], lh: [1e-4, 100] }, CPROPS = { focal: [50, 8, 500], fstop: [0, 0, 128], focus: [.2, 1e-4, 1e4] };
export const lv = (o, k, t = clock.t) => o[k] ? ev(o[k], t) : LIGHTS[o.light][k] ?? 0, cv = (o, k, t = clock.t) => o[k] ? ev(o[k], t) : CPROPS[k][0];
/** 光の強さ（カンデラにあたる値）。太陽はそのまま */
export const intensity = (o, t = clock.t) => o.light === 'sun' ? lv(o, 'power', t) : lv(o, 'power', t) * .01;
/** 物の世界での向き。right・up・out（見ている側と反対） */
export function frameOf(d, id, t = clock.t) { const m = world(d, id, t), x = new Vector3(), y = new Vector3(), z = new Vector3(); m.extractBasis(x, y, z); z.normalize(); x.addScaledVector(z, -x.dot(z)).normalize(); y.crossVectors(z, x); return { pos: new Vector3().setFromMatrixPosition(m).toArray(), right: x.toArray(), up: y.toArray(), out: z.toArray() }; }
/** out（-見る向き）を向ける角度。上が Z の上を向くようにする */
export function aim(out) { const [x, y, z] = out, l = Math.hypot(x, y, z) || 1; return [Math.acos(Math.max(-1, Math.min(1, z / l))) / RAD, 0, Math.hypot(x, y) < 1e-9 * l ? 0 : Math.atan2(x, -y) / RAD]; }
export const tanOf = (focal, w, h) => { const k = 18 / focal, m = Math.max(w, h); return [k * w / m, k * h / m]; };
/** カメラの物から、描くときの目 */
export function camOf(d, id, w, h, t = clock.t) { const o = d.objs[id], f = frameOf(d, id, t), focal = cv(o, 'focal', t), n = cv(o, 'fstop', t); return { eye: f.pos, right: f.right, up: f.up, out: f.out, tan: tanOf(focal, w, h), persp: true, ap: n > 0 ? focal / 1000 / n / 2 : 0, focus: cv(o, 'focus', t) }; }
export const lightsOf = d => [...walk(d)].filter(i => d.objs[i].light && !hidden(d, i)), camsOf = d => [...walk(d)].filter(i => d.objs[i].cam);

/* ---------- 背景と、絵の設定 ---------- */
export const ENVS = { studio: 'スタジオ', sky: '晴れた空', dusk: '夕方', dark: '暗い部屋', file: '読み込んだ画像' }, BGS = { env: '背景を写す', color: '1 つの色', none: '透明' };
export const LOOK = { env: 'studio', file: null, power: 1, turn: 0, bg: 'color', color: [.87, .88, .89], floor: false, fcolor: [.8, .81, .82], ev: 0 }, SHOT = { cam: null, w: 1920, h: 1080 };
export const lookOf = d => ({ ...LOOK, ...d.look }), shotOf = d => ({ ...SHOT, ...d.shot });
const num = (v, d, a, b) => typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d, hash = v => typeof v === 'string' && /^[0-9a-f]{32}$/.test(v) ? v : null, col = (v, d) => Array.isArray(v) && v.length === 3 ? v.map((x, i) => num(x, d[i], 0, 1)) : d;
export const cleanLook = x => { if (!x || typeof x !== 'object') return undefined; const r = { env: Object.hasOwn(ENVS, x.env) ? x.env : 'studio', file: hash(x.file), power: num(x.power, 1, 0, 100), turn: num(x.turn, 0, -360, 360), bg: Object.hasOwn(BGS, x.bg) ? x.bg : LOOK.bg, color: col(x.color, LOOK.color), floor: !!x.floor, fcolor: col(x.fcolor, LOOK.fcolor), ev: num(x.ev, 0, -10, 10) }; if (r.env === 'file' && !r.file) r.env = 'studio'; return r; };
export const cleanShot = (x, objs) => x && typeof x === 'object' ? { cam: objs[x.cam]?.cam ? x.cam : null, w: Math.round(num(x.w, 1920, 16, 4096)), h: Math.round(num(x.h, 1080, 16, 4096)) } : undefined;
export const cleanRest = m => { const r = {}; for (const k of ['tex', 'btex']) if (hash(m[k])) r[k] = m[k]; if (m.tsize != null) r.tsize = num(m.tsize, .02, 1e-5, 100); if (m.tasp != null) r.tasp = num(m.tasp, 1, .01, 100); if (Object.hasOwn(PROJ, m.proj)) r.proj = m.proj; return r; };
/** 作品が使う画像の名前 */
export const imagesOf = d => { const s = new Set(); if (d.look?.env === 'file' && d.look.file) s.add(d.look.file); for (const o of Object.values(d.objs)) for (const m of matsOf(o)) for (const k of ['tex', 'btex']) if (m[k]) s.add(m[k]); return [...s]; };

/* ---------- 背景の光の絵（正距円筒、横は Z のまわり、上が Z）。RGBA の数の並び ---------- */
const smooth = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); }, mix = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k), dirAt = (az, el) => [Math.cos(el * RAD) * Math.cos(az * RAD), Math.cos(el * RAD) * Math.sin(az * RAD), Math.sin(el * RAD)];
/* 窓のような四角い明かり。az・el の向きに、横 w・縦 h（傾きの正接）の大きさ */
const pane = (az, el, w, h, c) => { const n = dirAt(az, el), r = [-Math.sin(az * RAD), Math.cos(az * RAD), 0], u = [n[1] * r[2] - n[2] * r[1], n[2] * r[0] - n[0] * r[2], n[0] * r[1] - n[1] * r[0]]; return d => { const k = d[0] * n[0] + d[1] * n[1] + d[2] * n[2]; if (k <= .02) return 0; const x = Math.abs(d[0] * r[0] + d[1] * r[1]) / k, y = Math.abs(d[0] * u[0] + d[1] * u[1] + d[2] * u[2]) / k; return c * smooth(w, w * .86, x) * smooth(h, h * .86, y); }; };
const SKY = { studio: (() => { const L = [pane(-100, 48, .62, .5, 4.2), pane(20, 28, .3, .75, 1.9), pane(150, 35, .5, .5, 1.5), pane(-60, 86, .5, .5, 1.6)]; return d => { const g = d[2] > 0 ? .26 + .14 * d[2] : .26 - .12 * -d[2], s = L.reduce((a, f) => a + f(d), 0); return [g * .98 + s, g + s, g * 1.03 + s * .99]; }; })(), sky: d => { const z = d[2], s = dirAt(-50, 42), k = Math.max(0, d[0] * s[0] + d[1] * s[1] + d[2] * s[2]); if (z < 0) return mix([.62, .66, .7], [.2, .19, .17], smooth(0, .12, -z)); const c = mix([.95, 1.05, 1.2], [.16, .38, .95], smooth(0, .75, z)), g = .5 * k ** 8 + 9 * k ** 220; return [c[0] + g * 1.05, c[1] + g, c[2] + g * .85]; }, dusk: d => { const z = d[2], s = dirAt(-140, 6), k = Math.max(0, d[0] * s[0] + d[1] * s[1] + d[2] * s[2]); if (z < 0) return mix([.34, .2, .15], [.05, .045, .05], smooth(0, .15, -z)); const c = mix([1.05, .5, .24], [.1, .13, .3], smooth(0, .55, z)), g = 1.4 * k ** 5 + 22 * k ** 90; return [c[0] + g, c[1] + g * .55, c[2] + g * .22]; }, dark: () => [.012, .013, .015] };
export function envMap(name, w = 512) { const h = w / 2, data = new Float32Array(w * h * 4), f = SKY[name] ?? SKY.studio; for (let y = 0; y < h; y++) { const t = (y + .5) / h * Math.PI, s = Math.sin(t), z = Math.cos(t); for (let x = 0; x < w; x++) { const a = ((x + .5) / w - .5) * 2 * Math.PI, c = f([s * Math.cos(a), s * Math.sin(a), z]); data.set(c, (y * w + x) * 4); data[(y * w + x) * 4 + 3] = 1; } } return { w, h, data }; }
/** 向きを deg 度回し、明るさを k 倍にする */
export function envTurn(E, deg, k) { const s = Math.round((((deg / 360) % 1 + 1) % 1) * E.w) % E.w, data = new Float32Array(E.data.length); for (let y = 0; y < E.h; y++) for (let x = 0; x < E.w; x++) { const a = (y * E.w + (x + E.w - s) % E.w) * 4, b = (y * E.w + x) * 4; data[b] = E.data[a] * k; data[b + 1] = E.data[a + 1] * k; data[b + 2] = E.data[a + 2] * k; data[b + 3] = 1; } return { w: E.w, h: E.h, data }; }
/** Radiance の .hdr を読む。横が max より大きければ縮める */
export function readHDR(buf, max = 2048) {
  const b = new Uint8Array(buf); let p = 0; const line = () => { let s = ''; while (p < b.length && b[p] !== 10) s += String.fromCharCode(b[p++]); p++; return s; }, bad = () => { throw new Error('HDR の画像として読めません'); }; if (!line().startsWith('#?')) bad(); for (let i = 0; ; i++) { const l = line(); if (!l) break; if (i > 200) bad(); if (/^FORMAT=/.test(l) && !/rgbe/.test(l)) bad(); } const m = /^-Y (\d+) \+X (\d+)/.exec(line()); if (!m) bad(); const h = +m[1], w = +m[2]; if (!w || !h || w * h > 1e8) bad(); const row = new Uint8Array(w * 4), k = Math.max(1, Math.ceil(w / max)), W = Math.floor(w / k), H = Math.floor(h / k), data = new Float32Array(W * H * 4);
  for (let y = 0; y < h; y++) { if (p >= b.length) bad(); if (w > 7 && w < 32768 && b[p] === 2 && b[p + 1] === 2 && (b[p + 2] << 8 | b[p + 3]) === w) { p += 4; for (let c = 0; c < 4; c++) for (let x = 0; x < w;) { let n = b[p++]; if (n > 128) { n -= 128; const v = b[p++]; while (n-- && x < w) row[x++ * 4 + c] = v; } else { if (!n || p >= b.length) bad(); while (n-- && x < w) row[x++ * 4 + c] = b[p++]; } } } else { row.set(b.subarray(p, p + w * 4)); p += w * 4; }
    const Y = Math.floor(y / k); if (Y >= H) continue; for (let x = 0; x < W * k; x++) { const i = x * 4, e = row[i + 3] ? 2 ** (row[i + 3] - 136) / (k * k) : 0, o = (Y * W + Math.floor(x / k)) * 4; data[o] += row[i] * e; data[o + 1] += row[i + 1] * e; data[o + 2] += row[i + 2] * e; data[o + 3] = 1; } } return { w: W, h: H, data };
}
/** 高さの絵（明るいほど高い）から、凹凸の向きの絵を作る。端はつながる */
export function bumpToNormal(px, w, h) { const H = new Float32Array(w * h), o = new Uint8ClampedArray(w * h * 4), k = w / 48; for (let i = 0; i < w * h; i++) H[i] = (px[i * 4] * .3 + px[i * 4 + 1] * .59 + px[i * 4 + 2] * .11) / 255; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const l = H[y * w + (x + w - 1) % w], r = H[y * w + (x + 1) % w], u = H[(y + h - 1) % h * w + x], d = H[(y + 1) % h * w + x], a = (l - r) / 2 * k, b = (d - u) / 2 * k, n = Math.hypot(a, b, 1), i = (y * w + x) * 4; o[i] = (a / n * .5 + .5) * 255; o[i + 1] = (b / n * .5 + .5) * 255; o[i + 2] = (1 / n * .5 + .5) * 255; o[i + 3] = 255; } return o; }

/* ---------- 光やカメラを足すときの場所 ---------- */
/** 作品の真ん中と大きさ。空なら 2cm の物があるとみなす */
export function subject(d, ids = d.root) { const b = worldBox(d, ids); return isEmpty(b) ? { at: [0, 0, .01], r: .02 } : { at: midOf(b), r: Math.max(1e-4, Math.hypot(...sizeOf(b)) / 2) }; }
/** 光の置き場所と、ほどよい強さ */
export function lightAt(d, type, ids) { const { at, r } = subject(d, ids), n = { sun: [-.55, -.6, .9], point: [.75, -.6, .9], spot: [-.8, -.7, 1.1], area: [-.9, -.75, .85] }[type], l = Math.hypot(...n), k = r * 3.2, pos = at.map((x, i) => x + n[i] / l * k), D = k / .1, more = { pos: prop(pos), rot: prop(aim(n)) }; if (type !== 'sun') { more.power = prop(+(LIGHTS[type].power * D * D).toPrecision(3)); if (type === 'area') { more.lw = prop(+(r * 1.6).toPrecision(2)); more.lh = prop(+(r * 1.6).toPrecision(2)); } else more.size = prop(+(r * .1).toPrecision(2)); } return more; }
export const drawable = d => [...walk(d)].filter(i => baseOf(d.objs[i]) && !hidden(d, i));

/* ---------- 質感を変える。k は質感の番号（0 は物そのもの） ---------- */
const at = (d, ids, k, fn) => edit(d, (n, own) => { for (const id of ids) { const o = own(id); if (!k) fn(o); else if (o.slots?.[k - 1]) { o.slots = [...o.slots]; fn(o.slots[k - 1] = { ...o.slots[k - 1] }); } } });
export const setMat = (d, ids, k, key, v) => at(d, ids, k, m => { m[key] = write(m[key], v, MPROPS[key][0]); });
export const setRest = (d, ids, k, more) => at(d, ids, k, m => { for (const q in more) if (more[q] == null) delete m[q]; else m[q] = more[q]; });
/** ひな形などで、質感をまるごと入れ替える */
export const putMat = (d, ids, k, mat, name) => at(d, ids, k, m => { for (const q of [...Object.keys(MPROPS), ...Object.keys(MREST)]) delete m[q]; Object.assign(m, { color: prop(MPROPS.color[0]), metal: prop(0), rough: prop(.55) }, mat); if (k && name) m.name = name; });
export const presetMat = (p, art = {}) => { const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255), m = { color: prop(hex(p.color)), metal: prop(p.metal), rough: prop(p.rough) }; for (const k of ['clear', 'ior', 'glowp', 'bump']) if (p[k] != null) m[k] = prop(p[k]); if (p.glow) m.glow = prop(hex(p.glow)); if (art.tex) m.tex = art.tex; if (art.btex) m.btex = art.btex; if (p.tsize) m.tsize = p.tsize; return m; };
export const addSlot = (d, id, name) => { const o = d.objs[id]; if ((o.slots?.length ?? 0) >= MAXSLOT) throw new Refuse('質感は、1 つの物に ' + (MAXSLOT + 1) + ' 個までです'); return setField(d, [id], 'slots', [...o.slots ?? [], { name, ...matCopy(o) }]); };
/** 押した面 f と、角がなく続いている面を探す。deg より折れている所で止まる */
export function patchOf(g, f, deg) {
  const N = normalsOf(g), F = faceCount(g), by = new Map(), key = (a, b) => a < b ? a + ',' + b : b + ',' + a; for (let i = 0; i < F; i++) { const l = faceOf(g, i); for (let j = 0; j < l.length; j++) { const k = key(l[j], l[(j + 1) % l.length]); (by.get(k) ?? by.set(k, []).get(k)).push(i); } } const cos = Math.cos(deg * RAD) - 1e-9, u = i => { const l = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1; return [N[i * 3] / l, N[i * 3 + 1] / l, N[i * 3 + 2] / l]; }, seen = new Set([f]), q = [f];
  while (q.length) { const i = q.pop(), l = faceOf(g, i), a = u(i); for (let j = 0; j < l.length; j++) for (const k of by.get(key(l[j], l[(j + 1) % l.length]))) { if (seen.has(k)) continue; const b = u(k); if (a[0] * b[0] + a[1] * b[1] + a[2] * b[2] >= cos) { seen.add(k); q.push(k); } } } return seen;
}
export const paintGeo = (g, faces, k) => { const fm = Uint8Array.from({ length: faceCount(g) }, (_, f) => fmOf(g, f)); for (const f of faces) fm[f] = k; return withFm(g, fm); };
/** 質感 k を消した形。使っていた面は、物そのものの質感に戻る */
export const dropSlot = (g, k) => withFm(g, Uint8Array.from({ length: faceCount(g) }, (_, f) => { const m = fmOf(g, f); return m === k ? 0 : m > k ? m - 1 : m; }));
/** 世界での場所と向き（角度）を、物に入れる */
export const setPose = (d, id, pos, rot) => edit(d, (n, own) => { const o = own(id), P = parentWorld(n, id), q = rot && decompose(P).quat.invert().multiply(quatOf(rot)); o.pos = write(o.pos, new Vector3(...pos).applyMatrix4(P.invert()).toArray()); if (rot) o.rot = write(o.rot, anglesOf(q, ev(o.rot))); });
