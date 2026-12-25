// 以前の版（lib.mjs の BASES）で作った作品を今の版で開き、絵と音を画素・標本ごとに比べる
import { kit, ready } from './lib.mjs';
const OPENED = () => S.p && H.i >= 0 && S.p.assets.every(a => RT.get(a.id));
// 以前の版にあった機能をひととおり使った作品。動画の高さは 16 の倍数にする（そうでない動画の端の緑の線は 2026-12-25 に直したので、以前と違う。edge.test.mjs が確かめる）
export const build = async () => {
  await T.fresh({ w: 640, h: 360, dur: 120 }); S.p.name = '互換';
  const K = (...a) => ({ v: a[0][1], k: a.map(([t, v, x = {}]) => ({ t, v, o: x.o || [1 / 3, 1 / 3], i: x.i || [2 / 3, 2 / 3], h: x.h || 0, ...(x.so ? { so: x.so } : {}), ...(x.si ? { si: x.si } : {}) })) });
  const v = await T.add(await T.video({ sec: 3, hue: 20, h: 192 })), al = await T.add(await T.video({ sec: 3, hue: 200, alpha: true, sound: false, name: 'al' })), im = await T.add(await T.image('#c08040', 'img')), tn = await T.add(T.wav(T.tone(4, 330, .3), 'tone'));
  { const n = 9, d = new Uint16Array(n ** 3 * 3); let i = 0; for (let B = 0; B < n; B++) for (let g = 0; g < n; g++) for (let r = 0; r < n; r++) { d[i++] = g / 8 * 65535; d[i++] = r / 8 * 65535; d[i++] = B / 8 * 65535; } const f = new File([d], '色', { type: 'application/x-lut' }), m = { id: uid(), kind: 'lut', name: '色' }; await loadAsset(m, f); await DB.put('assets', { id: m.id, blob: f, t: Date.now() }); S.p.assets.push(m); var look = m.id; }
  const c = comp(), add = (t, o) => { const l = newLayer(t, o, c); c.layers.unshift(l); return l; }, fx = (t, q = {}) => { const e = newFx(t); for (const k in q) e.p[k] ? e.p[k] = q[k].v ? q[k] : P(...[].concat(q[k])) : e.o[k] = q[k]; return e; };
  c.bg = [30, 40, 60]; c.shut = 240;
  const med = (id, o) => { const l = Object.assign(mediaLayer(id), o); c.layers.unshift(l); return l; };
  const a = med(v, {}); a.tr.scale = P(150, 150); a.tr.op = P(70); a.fx = [fx('color', { sat: -40, hue: K([0, [-60]], [90, [60]]) })]; a.audio.vol = K([0, [0]], [60, [-20]]);
  const b = med(al, { start: 20, in: 25, out: 100 }); b.blend = 'screen'; b.tr.rot = K([0, [0], { o: [.3, 0] }], [70, [90], { i: [.35, 1.4] }]); b.mb = true;
  const g = med(im, {}); g.tr.pos = K([0, [100, 100], { so: [80, -60], o: [.4, 0] }], [60, [420, 220], { si: [-120, 40], i: [.5, 1] }], [100, [200, 300], { h: 1 }]); g.tr.scale = P(40, 60); g.mb = true; g.fx = [fx('lut', { src: look, amt: 70 }), fx('blur', { r: 12, dir: 'h' })];
  const s1 = add('shape', { shape: { kind: 'rect', size: P(200, 90), round: K([0, [0]], [60, [45]]), strokeOn: true, sw: P(6) }, tr: { pos: P(480, 90), rot: P(12) } }); s1.fx = [fx('glow', { th: 30, r: 30 })];
  add('shape', { shape: { kind: 'ellipse', size: P(120, 80), fillOn: false, strokeOn: true, sw: P(9), trimOn: true, ts: P(0), te: K([0, [0]], [80, [100]]), tf: P(30) }, tr: { pos: P(120, 280) }, blend: 'add' });
  const pt = add('shape', { shape: { kind: 'path', closed: true, path: K([0, rectPath(-60, -40, 120, 80)], [70, ellPath(-70, -50, 140, 100)]), fill: K([0, [200, 40, 40]], [90, [40, 40, 200]]), rule: 'evenodd', join: 'miter' }, tr: { pos: P(330, 180) } });
  const nl = add('null', { tr: { pos: K([0, [320, 180]], [110, [360, 150]]), rot: K([0, [0]], [110, [-30]]) } }); pt.parent = nl.id; pt.tr.pos = P(10, 10);
  const m = newMask(pt, ellPath(-50, -50, 100, 100)), m2 = newMask(pt, rectPath(-10, -60, 40, 120), { mode: 'sub', inv: false }); m.feather = K([0, [0]], [60, [40]]); m2.op = P(60); pt.masks = [m, m2];
  const tx = add('text', { text: { s: '見出しの Text\n2 行目です', size: P(54), track: K([0, [300]], [60, [0]]), strokeOn: true, stroke: P(10, 20, 30), sw: P(5) }, tr: { pos: P(320, 120) } }); tx.fx = [fx('noise', { amt: 30, size: 2 })];
  const t2 = add('text', { text: { s: '文字ごとの動き 123', size: P(34), align: 'left', fill: P(255, 220, 90), italic: true, strokeOn: true }, tr: { pos: P(60, 230) } }); t2.ta = Object.assign(newTa(), { prog: K([0, [0]], [50, [100]], [80, [100]], [115, [200]]), rot: P(40), sc: P(180), order: 'rand', ease: 'over' });
  const t3 = add('text', { text: { s: 'word by word', size: P(28), align: 'right' }, tr: { pos: P(600, 300) } }); t3.ta = Object.assign(newTa(), { unit: 'word', order: 'back', prog: K([0, [0]], [70, [100]]) });
  const mt = add('shape', { on: false, shape: { kind: 'ellipse', size: P(400, 200) }, tr: { pos: K([0, [100, 180]], [110, [560, 180]]) } }); a.matte = { src: mt.id, mode: 'lumaInv' };
  const adj = add('adjust', { in: 40, out: 90, blend: 'soft' }); adj.fx = [fx('blur', { r: 14 }), fx('key', { color: [30, 40, 60], tol: 8 })]; adj.masks = [newMask(adj, rectPath(300, 0, 340, 360))]; adj.tr.op = P(80);
  c.layers.push(mediaLayer(tn)); c.layers.at(-1).start = 10; c.layers.at(-1).in = 15;
  // 入れ子：24 fps の中に文字と動画
  const n = newComp({ name: '中', w: 320, h: 180, fps: 24, dur: 90, bg: [90, 0, 0] }); S.p.comps.push(n);
  { const i = newLayer('image', { asset: im, tr: { ap: P(160, 90), scale: K([0, [100, 100]], [60, [30, 30]]) } }, n), w = newLayer('video', { asset: v, out: 72, audio: { vol: P(-6) }, tr: { ap: P(160, 90), pos: P(80, 45), scale: P(50, 50) } }, n), q = newLayer('text', { text: { s: '入れ子', size: P(40) } }, n); n.layers = [q, w, i]; }
  const ne = nestLayer(n, { start: 10, in: 10, out: 110, tr: { pos: P(520, 260), scale: P(60, 60), rot: K([0, [0]], [90, [45]]) } }, c); ne.mb = true; ne.fx = [fx('glow', { r: 20 })]; c.layers.unshift(ne);
  for (const [k, id] of [[tx, 'in:up'], [s1, 'in:pop'], [s1, 'out:zoom'], [g, 'loop:sway'], [t3, 'out:wipe']]) { S.sel = new Set([k.id]); addMove(id); }
  c.work = [5, 110]; S.sel.clear(); commit('互換'); await allFonts(); await Save.now(); return S.p.id;
};
// 決まったコマと音を作って、テストだけの置き場に残す
export const shoot = async key => {
  await allFonts(); const c0 = comp(), out = { f: [], w: 0, h: 0 };
  for (const c of S.p.comps) for (const [s, o] of [[1, { hq: true }], [.5, { trans: true }]]) for (let f = 0; f < c.dur; f += c === c0 ? 9 : 17) { const d = await T.pix(f, { s, ...o }, c); out.f.push([`${c.name}@${s}:${f}`, d]); }
  out.a = await T.mix(c0); await T.keep(key, out); return out.f.length;
};
export const compare = async (a, b) => { const A = await T.take(a), B = await T.take(b), bad = []; A.f.forEach(([n, d], i) => { const r = T.diff(d, B.f[i][1]); if (r.max > 0) bad.push([n, r.max, +r.mean.toFixed(4)]); }); let m = 0; for (let i = 0; i < A.a.length; i++) m = Math.max(m, Math.abs(A.a[i] - B.a[i])); return { bad, sound: m, len: A.a.length === B.a.length }; };
export const openIn = async (open, url) => { const p = await open(url); await p.until(OPENED); await kit(p); return p; };

export default {
  async 'ピクセルと音が同じ'(R, open) {
    const b = await ready(open, '/__base/moxion/'), id = await b.ev(build), n = await b.ev(shoot, 'base');
    // 見本も比べる
    const sm = await b.ev(async () => { await openProject(sample(), '見本を開く'); Save.dirty = true; await Save.now(); return S.p.id; });
    // 作品ファイル
    await b.ev(async id => { await openProject(JSON.parse((await DB.get('projects', id)).data)); await T.keep('file', new File([await packProject()], '互換.moxion')); }, id);
    // 同じ版どうしで 2 回描いて、揺れがないことを先に確かめる
    await b.ev(shoot, 'base2'); R.eq('以前の版は、2 回描いても同じ', (await b.ev(compare, 'base', 'base2')).bad, []);
    await b.ev(() => goHome()); await b.close(); b.errors.length = 0; // 前の版のページで出たエラーは数えない
    // 見本の「ぼかした光」の上の細い字は、同じ版でも、GPU がそれまでに描いた文字の量で縁が 1〜2 段階（255 段階のうち）変わる。3 段階までは同じとみなす
    { const q = await openIn(open, '/__base/moxion/?project=' + sm); await q.ev(shoot, 'baseS'); await q.ev(() => goHome()); await q.close(); }
    const p = await openIn(open, '/moxion/?project=' + id);
    R.eq('描いたコマの数', await p.ev(shoot, 'now'), n);
    let r = await p.ev(compare, 'base', 'now'); R.eq('絵', r.bad, []); R.is('音', r.len && r.sound < 1e-6, r);
    await p.ev(async () => { await openFile(await T.take('file')); }); await p.until(OPENED); await p.ev(shoot, 'file2');
    r = await p.ev(compare, 'base', 'file2'); R.eq('作品ファイルから開いた絵', r.bad, []); R.is('作品ファイルから開いた音', r.len && r.sound < 1e-6, r);
    // 前の版どうしでも、まれに数画素がずれる。続けて開き直しても違うときだけ、違うとみなす（本当に変わっていれば、毎回違う）
    let q, bad; for (let i = 0; i < 3; i++) { if (q) { await q.ev(() => goHome()); await q.close(); } q = await openIn(open, '/moxion/?project=' + sm); await q.ev(shoot, 'nowS'); r = await q.ev(compare, 'baseS', 'nowS'); bad = r.bad.filter(x => x[1] > 3 || x[2] > .001); if (!bad.length) break; console.log('  見本の絵がずれたので、開き直して比べ直します', JSON.stringify(bad.slice(0, 3))); }
    R.eq('見本の絵', bad, []);
    R.eq('開いただけでは、作品の中身が変わらない', await q.ev(async id => { const a = JSON.parse((await DB.get('projects', id)).data), b = checkProject(JSON.parse((await DB.get('projects', id)).data)); return JSON.stringify(a) === JSON.stringify(b); }, id), true);
  },
  async '書き出しが同じ'(R, open) {
    const got = [];
    for (const url of ['/__base/moxion/', '/moxion/']) {
      const p = await ready(open, url); await p.ev(build);
      got.push(await p.ev(async () => {
        const out = {}; comp().work = [20, 50];
        for (const fmt of ['mp4', 'webm', 'gif', 'png']) { const b = await T.export({ fmt, range: 'work', trans: fmt === 'webm' || fmt === 'png', scale: 50 }); out[fmt] = fmt === 'gif' || fmt === 'png' ? null : (await T.frames(b, [0, .5, .9], fmt === 'webm')).map(T.sum); if (fmt === 'gif') out.gif = b.size; if (fmt === 'png') { const z = await unzip(b), n = [...z.keys()]; out.png = [n.length]; for (const k of [n[0], n[15], n[29]]) { const c = await createImageBitmap(new Blob([await z.get(k).arrayBuffer()], { type: 'image/png' })), v = new OffscreenCanvas(c.width, c.height), x = v.getContext('2d'); x.drawImage(c, 0, 0); out.png.push(T.sum(x.getImageData(0, 0, c.width, c.height))); } } }
        return out;
      }));
      await p.ev(() => goHome());
    }
    for (const k of ['mp4', 'webm', 'gif', 'png']) R.eq(k, got[1][k], got[0][k]);
  },
  async '速さ'(R, open) {
    // ほかの処理の負荷で揺れるので、交互に測って一番速い回どうしで比べる
    const P = []; for (const url of ['/__base/moxion/', '/moxion/']) { const p = await ready(open, url); await p.ev(async () => { await openProject(sample(), '見本を開く'); await allFonts(); }); P.push(p); }
    const t = [[], []]; for (let i = 0; i < 6; i++) for (const k of i % 2 ? [1, 0] : [0, 1]) { await P[k].front(); t[k].push(await P[k].ev(() => T.speed(60))); }
    const m = t.map(a => Math.min(...a)); console.log(`  見本を 1/2 画質で 1 コマ：以前 ${m[0].toFixed(1)} ms、今 ${m[1].toFixed(1)} ms`);
    R.is('以前より 25 % 以上は遅くならない', m[1] < m[0] * 1.25 + .5, m);
  },
};
