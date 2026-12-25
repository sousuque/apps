// サチュレーション・コーラス・トレモロ・広がり
import { ready, wait } from '../lib.mjs';
import { tools } from './bus.mjs';
export default {
  async エフェクトの音(R, open) {
    const p = await ready(open); await tools(p);
    const r = await p.ev(async () => {
      const o = {}, fx = (k, v) => { const f = Engine.FX(); Object.assign(f[k], { on: true }, v); return f; }, W = (t, x) => Q.W(Q.proj([t]), { raw: true, ...x }), amp = { inst: { gain: 1 } };
      const base = (await W(Q.tone(300, amp)))[0], H = d => [300, 600, 900, 1200, 1500].map(f => Q.hz(d, f)); o.base = H(base);
      for (const t of ['tape', 'tube', 'clip', 'bit']) for (const g of [0, 12, 30]) o[t + g] = H((await W(Q.tone(300, { ...amp, fx: fx('sat', { type: t, drive: g }) })))[0]);
      o.sat0 = H((await W(Q.tone(300, { ...amp, fx: fx('sat', { drive: 36, mix: 0 }) })))[0]); o.satTone = H((await W(Q.tone(300, { ...amp, fx: fx('sat', { drive: 30, tone: 500 }) })))[0]);
      const top = d => d.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
      for (const t of ['cho', 'fla', 'pha']) { const a = await W(Q.tone(300, { fx: fx('mod', { type: t, mix: 0 }) })), b = await W(Q.tone(300, { fx: fx('mod', { type: t, mix: 50, fb: 90, rate: 3, depth: 100 }) })), n = await W(Q.tone(300)); o[t] = [Q.far(a[0], n[0]), Q.far(b[0], n[0]), Q.far(b[0], b[1]), top(b[0]) / top(n[0])]; }
      // 1 秒 = 2 拍。深さ 100% の四角は、拍の前半だけ鳴る
      const sq = (await W(Q.tone(500, { fx: fx('trem', { time: '1/4', shape: 'square', depth: 100 }) })))[0]; o.trem = [Q.db(sq, .05, .2), Q.db(sq, .3, .45), Q.db(sq, .55, .7), Q.db(sq, .8, .95)];
      const pan = await W(Q.tone(500, { fx: fx('trem', { type: 'pan', time: '1/2', depth: 100 }) })); o.pan = [Q.db(pan[0], .2, .3), Q.db(pan[1], .2, .3), Q.db(pan[0], .7, .8), Q.db(pan[1], .7, .8)];
      // 途中から書き出しても、同じ所で同じ揺れになる。テンポが途中で変わる曲でも
      const long = () => { const t = Q.tone(500, { fx: fx('trem', { time: '付点 1/8', shape: 'tri', depth: 90 }) }); t.clips = [Q.clip([Q.note(0, 71, 900), Q.note(960, 71, 1900)], 3840)]; Object.assign(t.fx.mod, { on: true, type: 'cho' }); return t; };
      for (const [k, x] of [['同じテンポ', {}], ['変わるテンポ', { tempos: [{ t: 1440, bpm: 90 }] }]]) { const q = Q.proj([long()], null, x), a = (await Q.W(q, { raw: true }))[0], b = (await Q.W(q, { raw: true, from: 960 }))[0], s = Math.round(Core.secAt(q, 960) * 44100); let m = 0; for (let i = 4410; i < b.length; i++) m = Math.max(m, Math.abs(a[s + i] - b[i])); o['途中から ' + k] = m; }
      const pn = w => W(Q.tone(500, { pan: 0, inst: { o1: 'sawtooth', uni: 4, spread: 30 }, fx: fx('width', { w }) })), side = d => { let s = 0, m = 0; for (let i = 9000; i < 30000; i++) { s += (d[0][i] - d[1][i]) ** 2; m += (d[0][i] + d[1][i]) ** 2; } return Math.sqrt(s / m); }; o.width = [side(await pn(0)), side(await pn(100)), side(await pn(200))];
      return o;
    });
    R.near('弱い歪みでは大きさが変わらない', r.tape0[0], r.base[0], .5); R.near('強く歪ませても、大きさはほぼ同じ', r.tape12[0], r.base[0], 3);
    R.is('テープは奇数の倍音が増える', r.tape30[2] > r.base[2] + 30 && r.tape30[1] < r.tape30[2] - 20, r.tape30); R.is('真空管は偶数の倍音も増える', r.tube12[1] > r.base[1] + 20, r.tube12); R.is('クリップは、とがった倍音になる', r.clip30[2] > -40, r.clip30); R.is('ビットも歪む', r.bit30[2] > r.base[2] + 10, r.bit30);
    R.near('混ぜる量 0 なら元の音', r.sat0[0], r.base[0], .05); R.is('混ぜる量 0 では倍音が増えない', r.sat0[2] < -140, [r.sat0, r.base]); R.is('明るさで倍音が減る', r.satTone[4] < r.tape30[4] - 12, [r.satTone, r.tape30]);
    for (const [k, n] of [['cho', 'コーラス'], ['fla', 'フランジャー'], ['pha', 'フェイザー']]) { R.is(n + '：混ぜる量 0 なら元の音', r[k][0] < 1e-6, r[k]); R.is(n + '：音が変わる', r[k][1] > .02, r[k]); R.is(n + '：暴れない', r[k][3] < 4, r[k]); }
    R.is('コーラスは左右で揺れがずれる', r.cho[2] > .02, r.cho);
    R.is('四角のトレモロは、拍の前半だけ鳴る', r.trem[0] > r.trem[1] + 25 && r.trem[2] > r.trem[3] + 25, r.trem); R.is('左右に動く', r.pan[1] > r.pan[0] + 15 && r.pan[2] > r.pan[3] + 15, r.pan);
    R.is('途中から書き出しても同じ揺れ', r['途中から 同じテンポ'] < .01, r['途中から 同じテンポ']); R.is('テンポが変わる曲でも同じ揺れ', r['途中から 変わるテンポ'] < .02, r['途中から 変わるテンポ']);
    R.is('広がり 0 でモノラル、200 で広がる', r.width[0] < 1e-6 && r.width[2] > r.width[1] * 1.8, r.width);
  },
  async 再生中に入れても揺れが曲に合う(R, open) {
    const p = await ready(open); await tools(p);
    // 拍の前半だけ鳴る四角のトレモロを、再生の途中で入れる。どの拍でも、前半が大きく後半が小さくなる
    const r = await p.ev(async () => {
      const t = Q.tone(500); t.clips = [Q.clip([Q.note(0, 71, 480 * 15)], 480 * 16)]; await window.Melodix.openProject(Q.proj([t], null, { bpm: 100 })); player.play({ from: 0 }); await __wait(730); Object.assign(P.tracks[0].fx.trem, { on: true, time: '1/4', shape: 'square', depth: 100 }); commit('入れる'); await __wait(400);
      const s = player.g.strips.get(t.id), an = player.ctx.createAnalyser(), b = new Float32Array(256); an.fftSize = 256; s.gate.connect(an); const L = []; const t0 = performance.now(); while (performance.now() - t0 < 3000) { an.getFloatTimeDomainData(b); const u = player.now(player.ctx.currentTime - 128 / player.ctx.sampleRate) / 480 % 1; L.push([u, b.reduce((m, x) => Math.max(m, Math.abs(x)), 0)]); await __wait(7); } player.stop();
      const mean = (a, z) => { const q = L.filter(x => x[0] > a && x[0] < z).map(x => x[1]); return q.reduce((x, y) => x + y, 0) / q.length; }; return [mean(.1, .4), mean(.6, .9), L.length];
    });
    R.is('拍の前半が大きく、後半が小さい', r[0] > r[1] * 4 && r[2] > 30, r);
  },
  async 画面と再生(R, open) {
    const p = await ready(open); await p.ev(async () => { await window.Melodix.openProject(window.Melodix.demo()); UI.bh = 480; S.track = P.tracks[2].id; layout(); openTab('fx'); });
    await p.shot('fx'); await p.key('Space'); await wait(500);
    for (const k of ['sat', 'mod', 'trem', 'width']) { await p.ev(k => { const i = FXN.findIndex(x => x[0] === k); openTab('mix'); const c = $$('.ch')[2]; $$('.fxb', c)[i].click(); openTab('fx'); }, k); await wait(150); }
    for (const t of ['真空管', 'フランジャー', 'フェイザー', '左右', '四角']) { await p.ev(t => [...$$('.fxg .chip')].find(x => x.textContent === t).click(), t); await wait(120); }
    R.eq('選んだ種類になる', await p.ev(() => { const f = P.tracks[2].fx; return [f.sat.on, f.sat.type, f.mod.type, f.trem.type, f.trem.shape, f.width.on]; }), [true, 'tube', 'pha', 'pan', 'square', true]);
    const b = await p.box('.fxc:nth-child(3) .sl input[type=range]'); await p.drag([b.x + b.w * .33, b.y + b.h / 2], [b.x + b.w * .8, b.y + b.h / 2]); R.is('つまみで強くなる', await p.ev(() => P.tracks[2].fx.sat.drive) > 24);
    R.is('止まらず鳴り続ける', await p.ev(async () => { let m = 0; for (let i = 0; i < 30; i++) { m = Math.max(m, ...player.g.strips.get(P.tracks[2].id).level()); await __wait(20); } return player.playing && Number.isFinite(m) && m > .001; })); await p.key('Space'); await p.shot('fx-on');
    await p.ev(() => { theme = 'dark'; applyTheme(); }); await p.shot('fx-dark');
    R.eq('手で直したファイルのおかしな値は、初めの値か範囲の中にする', await p.ev(() => { const q = JSON.parse(JSON.stringify(P)); Object.assign(q.tracks[2].fx.sat, { type: 'x', drive: 999, mix: 'あ' }); q.tracks[2].fx.trem.time = 'constructor'; q.tracks[1].fx.mod = undefined; const n = normal(q), f = n.tracks[2].fx; return [f.sat.type, f.sat.drive, f.sat.mix, f.trem.time, n.tracks[1].fx.mod.on]; }), ['tape', 36, 100, '1/8', false]);
  },
};
