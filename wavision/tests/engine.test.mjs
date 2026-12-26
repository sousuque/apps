// 音の分析と図形づくり（index.html の engine）。画面は使わない
import { engine } from './lib.mjs';
const WV = engine(), { SR, GRID, HOP, SEMI } = WV;
const rawOf = x => ({ x, ...WV.analyze(x, 0, 0, Math.ceil(x.length / HOP)), ...WV.peaks(x) }), model = (x, R) => WV.build(rawOf(x), R), lookOf = (type, set = {}) => { const o = WV.newLook(); o.type = type; Object.assign(o.p[type], set); return o; };
const clicks = (sec, drone) => { const x = new Float32Array(sec * SR), at = []; for (let s = 1; s < sec - 1; s++) { const a = s * SR + s * 137 % 800; at.push(a); for (let i = 0; i < 480; i++) x[a + i] += Math.sin(i * 2 * Math.PI * 1000 / SR) * Math.exp(-i / 150) * .8; } if (drone) for (let i = 0; i < x.length; i++) x[i] += drone * Math.sin(i * 2 * Math.PI * 110 / SR); return { x, at }; };
/* 型ごとに、部品（棒・円周の点・線・粒）の動きの大きさを並べる。伴奏の部品に隠れないよう、部品ごとに直前との差を見る */
const rad = l => { const m = [], p = l[0].p; for (let i = 0; i < p.length; i += 2) m.push(Math.hypot(p[i] - 960, p[i + 1] - 540) - 280); return m; };
const move = { bars: l => l[0].r.filter((_, i) => i % 4 === 3), pitch: rad, wave: l => { const v = rad(l); return [Math.max(...v.map(Math.abs)), v.reduce((s, q, i) => s + Math.abs(q - (v[i - 8] ?? q)), 0) / 40]; }, staff: l => l.map((s, n) => { let m = 0; for (let i = 1; i < s.p.length; i += 2) m = Math.max(m, Math.abs(s.p[i] - 540 - (2 - n) * 90)); return m; }), burst: l => { let m = 0; for (let i = 0; i < l[0].c.length; i += 5) m += l[0].c[i + 3]; return [m]; } };
let song = null; const sample = () => song ??= rawOf(WV.mono(WV.sample()));

export default {
  async '音と動きのずれ'(R) {
    for (const drone of [0, .05]) {
      const { x, at } = clicks(8, drone), M = model(x);
      for (const [type, src] of [['bars'], ['ring', 'wave'], ['ring', 'pitch'], ['staff'], ['burst']]) for (const smooth of [0, 50, 100]) {
        const o = lookOf(type, src ? { src } : {}); o.smooth = smooth; const v = k => move[src || type](WV.shapes(M, o, '16:9', k));
        for (const fps of [60, 30]) { const st = GRID / fps, e = at.map(a => { const w = Math.floor(a / SR * fps), near = [-6, -5, -4].map(j => v((w + j) * st)), base = near[0].map((_, i) => Math.max(...near.map(q => q[i]))), up = j => Math.max(...v((w + j) * st).map((q, i) => q - base[i])); let pk = 0; for (let j = 0; j < 8; j++) pk = Math.max(pk, up(j)); for (let j = -3; j < 8; j++) if (up(j) >= pk * .5) return j; return 99; }); R.is(`${type} ${src || ''} なめらかさ ${smooth}・${fps} こま・伴奏${drone ? 'あり' : 'なし'}`, Math.min(...e) >= 0 && Math.max(...e) <= 1, e.join()); }
      }
      for (const fps of [60, 30]) { const o = lookOf('flow', { form: 'bars' }); o.smooth = 0; const e = at.map(a => { for (let j = Math.floor(a / SR * fps) - 4; ; j++) { const r = WV.shapes(M, o, '16:9', j * GRID / fps).find(s => s.a === 1).r; let pk = 0, x0 = 0; for (let i = 0; i < r.length; i += 4) if (r[i] > 800 && r[i + 3] > pk) { pk = r[i + 3]; x0 = r[i] + r[i + 2] / 2; } if (pk > 300 && x0 <= 960) return j - Math.floor(a / SR * fps); } }); R.is(`flow ${fps} こま・伴奏${drone ? 'あり' : 'なし'}`, Math.min(...e) >= 0 && Math.max(...e) <= 1, e.join()); }
    }
  },
  async 'どこから描いても同じ'(R) {
    const M = WV.build(sample(), { a: 60, b: 900, fi: 1, fo: 1, seed: 7 }), N = WV.build(sample(), { a: 60, b: 900, fi: 1, fo: 1, seed: 7 });
    for (const type of WV.TYPES) { const o = lookOf(type), keep = []; for (let k = 60; k < 900; k++) { const s = WV.shapes(M, o, '16:9', k); if (k % 89 === 0) keep.push([k, JSON.stringify(s)]); } R.is(type, keep.reverse().every(([k, s]) => JSON.stringify(WV.shapes(N, o, '16:9', k)) === s)); for (const ratio in WV.SIZE) R.is(`${type} ${ratio} に数でない値がない`, !/null/.test(JSON.stringify(WV.shapes(M, o, ratio, 500))) && !/NaN|undefined/.test(WV.svg(WV.shapes(M, o, ratio, 500), WV.SIZE[ratio]))); }
    let m = 0; const o = lookOf('burst', { n: 200 }); for (let k = 60; k < 900; k++) m = Math.max(m, WV.shapes(M, o, '16:9', k)[0].c.length / 5); R.is('粒の数が上限を超えない', m <= 200, String(m));
  },
  async '大きさのそろえ方と範囲'(R) {
    const x = sample().x, M = WV.build(sample()), o = lookOf('bars'), bars = (m, k) => WV.shapes(m, o, '16:9', k)[0].r.filter((_, i) => i % 4 === 3), small = model(x.map(v => v * .05)); let d = 0; for (let k = 0; k < M.F; k += 40) bars(small, k).forEach((v, i) => { d = Math.max(d, Math.abs(v - bars(M, k)[i])); }); R.is('小さく録れた音でも同じように動く', d < 8, `差 ${d.toFixed(1)}u`);
    const q = model(new Float32Array(SR * 2)); R.is('無音でも描ける', WV.TYPES.every(t => !/null/.test(JSON.stringify(WV.shapes(q, lookOf(t), '1:1', 30)))));
    const c = WV.build(sample(), { a: 480, b: 840, fi: 2, fo: 0 }); R.is('範囲の前の音は、動きに残らない', bars(WV.build(sample(), { a: 480, b: 840 }), 480).every((v, i) => v <= bars(M, 480)[i] + 60)); R.is('フェードインの始まりは動かない', Math.max(...bars(c, 480)) < 60, String(Math.max(...bars(c, 480))));
    R.eq('曲の途中で切った所には、10 ミリ秒のフェードがかかる', (({ fi, fo }) => [fi, fo])(WV.edges(WV.build(sample(), { a: 60, b: 600 }), 19)), [.01, .01]); R.eq('曲の始めと終わりには、フェードをかけない', (({ fi, fo }) => [fi, fo])(WV.edges(M, 19)), [0, 0]);
    const F = M.F, h = F >> 1, s = h * HOP - WV.N, b = WV.analyze(x.subarray(s), s, h, F); let e = 0; for (let i = 0; i < b.db.length; i++) e = Math.max(e, Math.abs(b.db[i] - sample().db[h * SEMI + i])); R.is('分けて分析しても同じ', e < 1e-3, String(e));
  },
  async '点滅の数え方'(R) {
    const count = (hz, hi = 255, share = 1) => { const f = new WV.Flash(100); let n = 0; for (let i = 0; i < 90; i++) { const v = Math.floor(i / 30 * hz * 2 + 1e-6) % 2 ? hi : 0, px = new Uint8Array(400); for (let c = 0; c < 100 * share; c++) px.fill(v, c * 4, c * 4 + 3); if (f.add(px, i / 30)) n++; } return n; };
    R.eq('1 秒に 3 回までは通す', [count(2.5), count(3)], [0, 0]); R.is('4 回以上は捕まえる', count(4) > 0 && count(7.5) > 0); R.eq('画面の 25% までは通す', count(7.5, 255, .25), 0); R.is('25% を超えたら捕まえる', count(7.5, 255, .3) > 0); R.eq('20 cd/m² より小さい変化は数えない', count(7.5, 85), 0);
  },
  async '曲の拍を範囲に合わせる'(R) {
    const m = { bpm: 120, sig: [4, 4], dur: 4000, lines: [{ id: 'bar', name: '小節の頭', t: [0, 2000], v: [100, 100] }, { id: 'beat', name: '拍', t: [0, 500, 1000, 1500, 2000, 2500, 3000, 3500], v: [100, 75, 75, 75, 100, 75, 75, 75] }, { id: 'pad:36', name: 'キック', t: [0], v: [90] }] }, cut = (a, b, q = m) => WV.cutMusic(q, Math.round(a * GRID), Math.round(b * GRID));
    R.eq('全体なら、そのまま', cut(0, 5), m); const c = cut(1.5, 3); R.eq('先頭からの時刻に直し、範囲の外と空の行を除く', [c.dur, c.lines.map(l => [l.id, l.t, l.v])], [1500, [['bar', [500], [100]], ['beat', [0, 500, 1000], [75, 100, 75]]]]);
    R.eq('続けて切ると、どの拍もちょうど 1 回ずつ入る', [cut(0, 2), cut(2, 4)].flatMap(x => x.lines[1].t), [0, 500, 1000, 1500, 0, 500, 1000, 1500]); const near = t => ({ ...m, lines: [{ id: 'beat', name: '拍', t: [t], v: [100] }] });
    R.eq('刻みに丸めた範囲の端でも、頭の拍を落とさない', [1993, 2000, 2008].map(t => cut(2, 3, near(t))?.lines[0].t[0]), [0, 0, 8]); R.eq('範囲に音がないとき', [cut(4, 5), WV.cutMusic(null, 0, 60)], [null, null]);
  },
  async '値の点検'(R) {
    const d = WV.newLook(); R.eq('初めの値はそのまま通る', WV.fixLook(d), d); const v = WV.fixLook({ type: '__proto__', c1: 'red', amp: 1e9, p: { bars: { n: 47, w: 'x' }, flow: null }, bg: { type: 'photo', photo: { asset: '../x', dim: -5 } }, tx: { at: 99, font: 'evil' }, extra: 1 });
    R.eq('おかしな値を直す', [v.type, v.c1, v.amp, v.p.bars.n, v.p.bars.w, v.p.flow.span, v.bg.photo.asset, v.bg.photo.dim, v.tx.at, v.tx.font, 'extra' in v], ['flow', '#8ec5d3', 200, 48, 20, 4, null, 0, 8, 'gothic', false]); R.eq('値がなくても作れる', WV.fixLook(undefined), d);
  },
};
