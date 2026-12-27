// 仕様書の「完了の条件」を、本物の Chrome と atelia で確かめる
import fs from 'node:fs'; import path from 'node:path';
import { wait, OUT } from '../lib.mjs';
/* 試す模様。どの並べ方でも、端を大きくはみ出し、重なり、ゆらぎのあるもの */
const make = (p, type, more = {}) => p.ev((type, more) => {
  const svg = svgAsset('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><defs><linearGradient id="g"><stop offset="0" stop-color="#c03"/><stop offset="1" stop-color="#fc3"/></linearGradient></defs><path d="M2 38L20 2l18 36z" fill="url(#g)" stroke="#222" stroke-width="2"/></svg>', 'm1', '山');
  const s = (id, o) => ({ id, x: 60, y: 60, w: 60, h: 60, rot: 0, fill: 1, stroke: null, sw: 3, op: 100, ...o });
  start(Pat.clean({ ...Pat.blank(), name: type, w: 121, h: 93, layout: { ...Pat.LAY, type, cols: 2, rows: 2, gx: -7, gy: 4, scale: 118, angle: 17, sx: 12, sy: -9, count: 14 }, jitter: { size: 35, angle: 50, color: 45, seed: 2718 }, assets: { m1: svg.asset },
    shapes: [s('a', { type: 'ellipse', x: 5, y: 10, w: 90, h: 70, stroke: 2 }), s('b', { type: 'star', n: 5, inner: 45, x: 100, y: 80, w: 80, h: 80, fill: 4 }), s('c', { type: 'line', stroke: 3, sw: 7, w: 150, rot: 30 }), s('d', { type: 'text', text: '花 A', font: 'mincho', bold: true, x: 60, y: 20, w: 100, h: 44, fill: 2 }), s('e', { type: 'asset', asset: 'm1', x: 20, y: 85, w: 50, h: 50 }), s('f', { type: 'asset', asset: 'm1', tint: true, fill: 1, x: 100, y: 10, w: 40, h: 40, op: 70 })], ...more }));
}, type, more);
const idle = p => p.until(() => !dirty && !making && bmpDoc === cur && !raf);
/* 絵 a と b の、画素の差（0〜255）の最大と、16 を超えた割合 */
const diffFn = `(a, b) => { const g = c => c.getContext('2d').getImageData(0, 0, c.width, c.height).data; if (a.width !== b.width || a.height !== b.height) throw new Error('大きさが違います ' + [a.width, a.height, b.width, b.height]); const A = g(a), B = g(b); const [W, H] = [a.width / 3, a.height / 3]; let max = 0, n = 0, en = 0, eb = 0; for (let i = 0; i < A.length; i += 4) { const d = Math.max(Math.abs(A[i] - B[i]), Math.abs(A[i + 1] - B[i + 1]), Math.abs(A[i + 2] - B[i + 2])); if (d > max) max = d; if (d > 16) n++; const q = i / 4, X = q % a.width % W, Y = Math.floor(q / a.width) % H; if (Math.min(X, W - 1 - X, Y, H - 1 - Y) < 2) { en++; if (d > 16) eb++; } } return { max, bad: n / (A.length / 4), edge: eb / en }; }`;
/* 形のずれを調べる。縁のなめらかさの違いを除くため、3 × 3 画素の平均どうしを比べる */
const softFn = `(a, b) => { const f = c => { const w = c.width, h = c.height, d = c.getContext('2d').getImageData(0, 0, w, h).data, o = new Float32Array(w * h * 3); for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) for (let k = 0; k < 3; k++) { let s = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) s += d[((y + j) * w + x + i) * 4 + k]; o[(y * w + x) * 3 + k] = s / 9; } return o; }; const A = f(a), B = f(b); let max = 0, n = 0; for (let i = 0; i < A.length; i++) { const d = Math.abs(A[i] - B[i]); if (d > max) max = d; if (d > 12) n++; } return { max: Math.round(max), bad: n / A.length }; }`;
const types = ['grid', 'brick', 'hex', 'mirror', 'turn', 'scatter'];
export default {
  async 継ぎ目(R, open) {
    const p = await open();
    for (const type of types) for (const order of type === 'brick' ? ['down', 'up', 'left', 'mix'] : ['down', 'mix']) {
      await make(p, type); await p.ev(o => { cur = { ...cur, layout: { ...cur.layout, order: o } }; }, order);
      const r = await p.ev(async src => {
        const diff = eval(src), out = {}, P = Pat.plan(cur), load = b => createImageBitmap(b).then(i => { const c = canvas(i.width, i.height); c.getContext('2d').drawImage(i, 0, 0); return c; });
        const nine = (t, w, h) => { const c = canvas(w * 3, h * 3), x = c.getContext('2d'); for (let i = 0; i < 9; i++) x.drawImage(t, i % 3 * w, (i / 3 | 0) * h, w, h); return c; };
        /* 見本は、1 単位に分けずに 3 × 3 の広さを一度に描いたもの。並べたものと同じなら、継ぎ目はない */
        const whole = async (w, h) => { const m = 200, X = m * P.W / w, Y = m * P.H / h, W = w * 3 + m * 2, H = h * 3 + m * 2, i = await raster(Pat.svg(cur, { w: W, h: H, box: [-X, -Y, P.W * 3 + X, P.H * 3 + Y] }), W, H), c = canvas(w * 3, h * 3); c.getContext('2d').drawImage(i, -m, -m); return c; }; // 見本の外周も、端で切った影響を受けないようにする
        for (const k of [1, 2]) { const f = (await build({ ...EX, fmt: 'png', k }))[0], t = await load(f); out['png' + k] = { ...diff(nine(t, t.width, t.height), await whole(t.width, t.height)), size: [t.width, t.height, P.W * k, P.H * k] }; if (k === 1) { const c = nine(t, t.width, t.height); out.pic = c.toDataURL(); } }
        const text = await (await build({ ...EX, fmt: 'svg' }))[0].text(), t = await raster(text, P.W, P.H); out.svg = diff(nine(t, P.W, P.H), await whole(P.W, P.H)); out.count = Pat.inner(cur).count; return out;
      }, diffFn);
      fs.writeFileSync(path.join(OUT, `seam-${type}-${order}.png`), Buffer.from(r.pic.split(',')[1], 'base64'));
      /* PNG は、継ぎ目から 2 画素以内に違いが 1 つもないこと。SVG は、見る側が端で切って描くので、縁のなめらかさのわずかな違いだけを許す */
      for (const k of ['png1', 'png2', 'svg']) R.is(`${type} ${order} ${k}`, k === 'svg' ? r[k].edge <= .012 && r[k].bad < .001 : r[k].edge === 0 && r[k].bad < 1e-4, r[k]);
      R.is(`${type} の画素の数は整数`, r.png1.size[0] === r.png1.size[2] && r.png2.size[1] === r.png2.size[3], r.png1.size); if (process.env.V) console.log('   ', type, order, JSON.stringify([r.png1, r.png2, r.svg]));
    }
  },
  async 同じ番号なら同じ模様(R, open) {
    const p = await open(), q = await open(), hash = p => p.ev(async () => { const b = await (await build({ ...EX, fmt: 'png', k: 2 }))[0].arrayBuffer(); return [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].join(); });
    for (const type of types) { await make(p, type); await make(q, type); const a = await hash(p); R.eq(type + '：別のタブで作っても同じ', await hash(q), a); await p.ev(() => commit(withKey('jitter.seed', 99), '番号')); R.is(type + '：番号を変えると変わる', await hash(p) !== a); await p.ev(() => commit(withKey('jitter.seed', 2718), '番号')); R.is(type + '：番号を戻すと戻る', await hash(p) === a); }
    await idle(p); const a = await hash(p), id = await p.ev(() => cur.id); await p.goto('/patterna/'); await p.ev(id => load(id), id); R.is('開き直しても同じ', await hash(p) === a);
  },
  async 画面と書き出しが同じ(R, open) {
    const p = await open();
    for (const [type, plain] of types.flatMap(t => [[t, false], [t, true]])) { // 文字のあるものと、ないもの
      await make(p, type); if (plain) await p.ev(() => commit({ ...cur, shapes: cur.shapes.filter(s => s.type !== 'text') }, 'x')); await idle(p);
      const g = await p.ev(async () => { const w = 700, h = 600; P = Pat.plan(cur); view.z = Math.min(1, w / P.W, h / P.H); view.x = 20; view.y = 20; draw(); await __wait(80); ov.style.display = 'none'; const r = work.getBoundingClientRect(); return { x: r.x + G.x, y: r.y + G.y, w: G.w, h: G.h }; }); await idle(p); await wait(60);
      const shot = async () => (await p.send('Page.captureScreenshot', { format: 'png', clip: { x: g.x, y: g.y, width: g.w, height: g.h, scale: 1 } })).data;
      const A = await shot(); await p.ev(() => { unit.style.visibility = 'hidden'; paint(); }); await wait(60); const B2 = await shot(); await p.ev(() => { unit.style.visibility = ''; ov.style.display = ''; });
      const r = await p.ev(async (src, A, B, g) => {
        const diff = eval(src), im = u => new Promise(r => { const i = new Image(); i.onload = () => { const c = canvas(i.naturalWidth, i.naturalHeight); c.getContext('2d').drawImage(i, 0, 0); r(c); }; i.src = 'data:image/png;base64,' + u; });
        const text = await (await build({ ...EX, fmt: 'svg' }))[0].text(), svg = await raster(text.replace(/width="\d+" height="\d+"/, `width="${g.w}" height="${g.h}"`), g.w, g.h), a = await im(A), b = await im(B), pngc = await tile(cur, g.w / P.W);
        return { svg: diff(a, svg), png: diff(a, pngc), round: diff(b, svg) };
      }, softFn, A, B2, g);
      for (const [k, t] of [['svg', '編集中の 1 単位と SVG'], ['png', '編集中の 1 単位と PNG'], ['round', 'まわりの画像と SVG']]) R.is(`${type}${plain ? '（文字なし）' : ''}：${t}`, r[k].bad < (plain ? .0005 : .004) && r[k].max <= 48, r[k]); if (process.env.V) console.log('   ', type, JSON.stringify(r));
    }
  },
  async ateliaで開ける(R, open) {
    const p = await open(), q = await open({}, '/atelia/');
    for (const [type, w] of [...types.map(t => [t]), ...['ichimatsu', 'seigaiha', 'asanoha', 'shippo', 'yagasuri', 'uroko'].map(t => [t, 1])]) {
      if (w) await p.ev(t => start(Pat.template(t)), type); else await make(p, type);
      const s = await p.ev(async () => { const [b, n] = await build({ ...EX, fmt: 'svg' }), P = Pat.plan(cur); return { text: await b.text(), n, w: P.W, h: P.H, c: Pat.inner(cur).count, png: (await tile(cur, 1)).toDataURL() }; });
      const r = await q.ev(async s => { const r = await importSvg(s.text), n = L => L.reduce((a, x) => a + (x.children ? n(x.children) : 1), 0); await newDocFromSvg(s.text, 'x'); await new Promise(r => setTimeout(r, 300)); return { w: r.w, h: r.h, skipped: r.skipped, n: n(r.nodes), name: S.doc?.name }; }, s);
      R.eq(`${type}：大きさ`, [r.w, r.h], [s.w, s.h]); R.eq(`${type}：取り込めなかったものがない`, r.skipped, []); R.is(`${type}：図形がそろう`, r.n >= s.c, [r.n, s.c]);
      /* atelia で描いた絵とも比べる */
      const d = await q.ev(async (src, s) => { const diff = eval(src), im = u => new Promise((r, j) => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = s.w; c.height = s.h; c.getContext('2d').drawImage(i, 0, 0, s.w, s.h); r(c); }; i.onerror = j; i.src = u; }); const t = exportSVG({ scope: 'ab' }, artboards()[0]), b = new Blob([typeof t === 'string' ? t : t.svg], { type: 'image/svg+xml' }); return diff(await im(URL.createObjectURL(b)), await im(s.png)); }, softFn, s);
      R.is(`${type}：atelia での見た目`, d.bad < (w ? .01 : .06), d); if (process.env.V) console.log('   ', type, r.n, s.c, JSON.stringify(d)); if (type === 'hex' || type === 'seigaiha') await q.shot('atelia-' + type);
    }
  },
  async 図形200個(R, open) {
    const p = await open();
    for (const type of types) {
      await p.ev(type => { const S = [...Array(200)].map((_, i) => ({ id: 'n' + i, type: ['ellipse', 'rect', 'star', 'leaf', 'poly'][i % 5], n: 5, inner: 45, r: 20, x: Pat.rnd(1, i, 1) * 400, y: Pat.rnd(1, i, 2) * 400, w: 24, h: 18, rot: i * 7, fill: 1 + i % 4, stroke: null })); start(Pat.clean({ ...Pat.blank(), w: 400, h: 400, shapes: S, layout: { ...Pat.LAY, type, count: 9 } })); }, type); await idle(p);
      const r = await p.ev(async () => {
        const out = {}; for (const [k, a, b] of [['layout.gx', 0, 60], ['layout.scale', 100, 60], ['layout.angle', 0, 90], ['jitter.color', 0, 80]]) {
          const e = $(`[data-k="${k}"]`), T = []; let last = performance.now(); for (let i = 0; i <= 30; i++) { const t0 = performance.now(); e.value = a + (b - a) * i / 30; e.dispatchEvent(new Event('input', { bubbles: true })); await new Promise(r => requestAnimationFrame(() => setTimeout(r))); const t = performance.now(); T.push(t - t0); last = t; } e.dispatchEvent(new Event('change', { bubbles: true })); T.sort((a, b) => a - b); out[k] = [Math.round(T[15]), Math.round(T[28]), Math.round(T[30])];
        } out.count = Pat.inner(cur).count; return out;
      });
      console.log('   ', type, JSON.stringify(r)); for (const k in r) if (k !== 'count') R.is(`${type} ${k}：1 コマの時間（中央値 60ms、9 割 100ms まで）`, r[k][0] <= 60 && r[k][1] <= 100, r[k]);
      await idle(p);
    }
    /* 実際のドラッグ */
    const c = await p.ev(() => { fit(); const s = cur.shapes[199]; sel = s.id; act = { i: 0, kx: 0, ky: 0 }; render(); return null; }); await wait(300);
    const at = await p.ev(() => { const s = shape(), r = work.getBoundingClientRect(), q = toScr(...Pat.pt(actM(), s.x, s.y)); return [r.x + q[0], r.y + q[1], s.x]; }); await p.ev(() => { window.__f = []; let l = performance.now(); (function t() { const n = performance.now(); __f.push(n - l); l = n; if (__f.length < 400) requestAnimationFrame(t); })(); });
    await p.drag([at[0], at[1]], [at[0] + 90, at[1] + 40], { steps: 30, mods: 1 }); const f = await p.ev(() => __f.sort((a, b) => a - b)), m = f[Math.floor(f.length * .95)]; R.is('ドラッグ中のコマ（95%）は 60ms まで', m <= 60, m); R.is('動いた', await p.ev(x => shape()?.x !== x, at[2])); console.log('    ドラッグ 95%', m.toFixed(1));
    /* 動かしている間の下描きが、止めたときの絵と同じ形か（組を使い回すときと、そうでないとき） */
    await p.ev(() => commit({ ...cur, layout: { ...cur.layout, scale: 70, angle: 33 }, jitter: { size: 30, angle: 60, color: 50, seed: 5 } }, 'x')); await idle(p); const many = await p.ev(async src => eval(src)(sketch(cur, P.W, P.H), await tile(cur, 1)), softFn); R.is('下描き（200 個）', many.bad < .02, many);
    const q = await open(); for (const type of types) { await make(q, type); await idle(q); await q.ev(() => { sketch(cur, 9, 9); }); await wait(400); const r = await q.ev(async src => eval(src)(sketch(cur, P.W, P.H), await tile(cur, 1)), softFn); R.is('下描き ' + type, r.bad < .01, r); if (process.env.V) console.log('    下描き', type, JSON.stringify(r)); }
  },
};
