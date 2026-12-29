// テストの道具（ページの中で動く）
export const v = window.__v, { S, D, G, view, tools } = v;
export const wait = ms => new Promise(r => setTimeout(r, ms));
export const by = n => Object.values(S.doc.objs).find(o => o.name === n);
export const at = (n, dx = 0, dy = 0) => { const b = D.worldBox(S.doc, [by(n).id]), p = view.project(b.min.map((x, i) => (x + b.max[i]) / 2)), r = view.over.getBoundingClientRect(); return [p.x + r.x + dx, p.y + r.y + dy]; };
export const px = p => { const q = view.project(p), r = view.over.getBoundingClientRect(); return [q.x + r.x, q.y + r.y]; };
export const box = n => { const b = D.worldBox(S.doc, n ? [by(n).id] : S.doc.root); return { min: b.min.map(x => +(x * 1000).toFixed(6)), max: b.max.map(x => +(x * 1000).toFixed(6)) }; };
export const pos = n => D.ev(by(n).pos).map(x => +(x * 1000).toFixed(6)), prop = (n, k) => D.ev(by(n)[k]).map(x => +x.toFixed(6));
export const sel = () => S.sel.map(i => S.doc.objs[i].name);
/** 選択の枠や格子を除いた絵の指紋と、背景でない画素の割合 */
export function pic() { view.render(performance.now(), true); const c = document.createElement('canvas'); c.width = view.canvas.width; c.height = view.canvas.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(view.canvas, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data; let h = 2166136261, n = 0; for (let i = 0; i < d.length; i += 4) { h = Math.imul(h ^ (d[i] << 16 | d[i + 1] << 8 | d[i + 2]), 16777619); if (Math.abs(d[i] - d[0]) + Math.abs(d[i + 1] - d[1]) > 12) n++; } view.render(); return { h: h >>> 0, n: n / (d.length / 4) }; }
/** 作品の中身（変えた日時を除く）と、すべての頂点の位置 */
export const all = () => { const { at, ...d } = S.doc, sort = x => Array.isArray(x) ? x.map(sort) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map(k => [k, sort(x[k])])) : x; return JSON.stringify([sort(d), [...D.walk(S.doc)].map(i => { const g = D.geoOf(S.doc.objs[i]); return g && [[...g.pos], [...g.idx], D.world(S.doc, i).elements]; })]); };
export const b64 = async f => { const b = new Uint8Array(await f.arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); };
/* 編集中の形 */
export const E = () => S.edit, m = () => S.edit.m;
export const cen = f => { const l = m().verts(f), c = S.edit.out([0, 0, 0]).multiplyScalar(0); for (const x of l) c.add(S.edit.out(m().p(x))); return c.multiplyScalar(1 / l.length); };
export const nor = f => S.edit.dirOut(m().normal(f).n);
/** 向き n の面のうち、中心が fn を満たすもの */
export const facesAt = (n, fn = () => true) => [...m().faces()].filter(f => { const q = nor(f), c = cen(f); return q.x * n[0] + q.y * n[1] + q.z * n[2] > .99 && fn(c); });
export const fpx = f => px(cen(f)), vpx = v => px(S.edit.out(m().p(v))), epx = (h, t = .5) => px(S.edit.out(m().p(m().hv[h])).lerp(S.edit.out(m().p(m().to(h))), t));
export const vat = (x, y, z) => [...m().points()].find(v => { const p = S.edit.out(m().p(v)); return Math.hypot(p.x - x, p.y - y, p.z - z) < 1e-6; });
export const eat = (a, b) => { const x = vat(...a), y = vat(...b); return [...m().edges()].find(h => m().hv[h] === x && m().to(h) === y || m().hv[h] === y && m().to(h) === x); };
export const cnt = () => { let v = 0, e = 0, f = 0; const n = {}; for (const _ of m().points()) v++; for (const _ of m().edges()) e++; for (const x of m().faces()) { f++; const k = m().verts(x).length; n[k] = (n[k] || 0) + 1; } return { v, e, f, x: v - e + f, n, open: m().openEdges(), bad: m().check() }; };
export const hits = () => [S.edit.V.size, S.edit.E.size, S.edit.F.size];
export const vol = () => m().volume() * 1e9;
