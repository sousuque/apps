// 送り・リターン・バス
import { ready, menu, pick, wait } from '../lib.mjs';
// ページの中に置く道具。W(p, o) は書き出した左右の波、rms は大きさ（dB）
export const tools = p => p.ev(async () => {
  const M = window.Melodix; window.Q = {
    note: (t, p, d, v = 100) => ({ id: Core.uid(), t, p, d, v }), clip: (notes, len = 1920, start = 0) => M.newClip(start, len, { notes }),
    tone: (hz, o = {}) => M.newTrack('midi', { name: 'x' + hz, inst: { ...Engine.SYN, o1: 'sine', cut: 18000, a: .002, d: .1, s: 1, r: .02, ...o.inst }, clips: [Q.clip([Q.note(0, 69 + 12 * Math.log2(hz / 440), 1800)])], ...o, ...(o.inst ? { inst: { ...Engine.SYN, o1: 'sine', cut: 18000, a: .002, d: .1, s: 1, r: .02, ...o.inst } } : {}) }),
    W: async (p, o = {}) => { const b = await Engine.render(p, M.player.bank, { from: 0, to: Math.max(1920, Core.songEnd(p)), tail: 0, ...o }); return [b.getChannelData(0).slice(), b.getChannelData(1).slice()]; },
    db: (d, a = .2, b = .8, sr = 44100) => { let s = 0; for (let i = Math.round(a * sr); i < b * sr; i++) s += d[i] * d[i]; return +(10 * Math.log10(s / ((b - a) * sr) + 1e-20)).toFixed(2); },
    // 決まった高さの成分の大きさ（dB）
    hz: (d, f, a = .2, b = .8, sr = 44100) => { let x = 0, y = 0, n = 0; for (let i = Math.round(a * sr); i < b * sr; i++) { const w = .5 - .5 * Math.cos(2 * Math.PI * (i - a * sr) / ((b - a) * sr)); x += w * d[i] * Math.cos(2 * Math.PI * f * i / sr); y += w * d[i] * Math.sin(2 * Math.PI * f * i / sr); n += w; } return +(20 * Math.log10(2 * Math.hypot(x, y) / n + 1e-10)).toFixed(2); },
    far: (a, b) => { let m = 0; for (let i = 0; i < Math.max(a.length, b.length); i++) m = Math.max(m, Math.abs((a[i] || 0) - (b[i] || 0))); return m; },
    bus: (kind, o = {}) => ({ id: Core.uid(), name: kind, kind, vol: 0, pan: 0, mute: false, solo: false, fx: Engine.FX(), ...o }), proj: (tracks, buses, o = {}) => M.newProject({ tracks, ...(buses ? { buses } : {}), ...o }),
  };
});
export default {
  async 送りとバスの音(R, open) {
    const p = await ready(open); await tools(p);
    const r = await p.ev(async () => {
      const o = {}, ret = Q.bus('ret'), bus = Q.bus('bus', { vol: -6 }), a = Q.tone(440), b = Q.tone(1000), base = await Q.W(Q.proj([a, b]), { raw: true }); o.base = [Q.hz(base[0], 440), Q.hz(base[0], 1000)];
      const go = async (f, x = {}) => { const q = Q.proj([Core.clone(a), Core.clone(b)], [Core.clone(ret), Core.clone(bus)]); f(q.tracks[0], q.tracks[1], q.buses[0], q.buses[1], q); const w = await Q.W(q, { raw: true, ...x }); return [Q.hz(w[0], 440), Q.hz(w[0], 1000), q]; };
      o.none = await go(() => { }); o.send = await go(a => { a.sends = [{ to: ret.id, amt: -6 }]; }); o.bus = await go(a => { a.out = bus.id; });
      o.down = await go(a => { a.vol = -20; a.sends = [{ to: ret.id, amt: 0 }]; }); o.pre = await go(a => { a.vol = -20; a.sends = [{ to: ret.id, amt: 0, tap: 'pre' }]; });
      o.soloRet = await go((a, b, r) => { a.sends = [{ to: ret.id, amt: -6 }]; r.solo = true; }); o.soloBus = await go((a, b, r, s) => { a.out = bus.id; s.solo = true; }); o.mute = await go(a => { a.sends = [{ to: ret.id, amt: 0, tap: 'pre' }]; a.mute = true; });
      o.auto = await go(a => { a.vol = -60; a.sends = [{ to: ret.id, amt: 0, tap: 'pre' }]; a.auto = { ['s:' + ret.id]: [[0, -20]] }; }); o.busAuto = await go((a, b, r, s) => { a.out = bus.id; s.auto = { vol: [[0, -10]] }; });
      for (const k in o) if (o[k][2]) o[k] = o[k].slice(0, 2);
      return o;
    });
    const [A, B] = r.base, near = (n, k, a, b) => { r[k] = r[k].map(x => (x < -150 ? -200 : x)); R.near(n + '（440 Hz）', r[k][0], a, .15); R.near(n + '（1 kHz）', r[k][1], b, .15); };
    near('つながなければ変わらない', 'none', A, B); near('−6 dB の送りで 3.5 dB 増える', 'send', A + 3.52, B); near('バスの音量が効く', 'bus', A - 6, B);
    near('フェーダーのあとの送りは、音量に従う', 'down', A - 20 + 6.02, B); near('フェーダーの前の送りは、音量に従わない', 'pre', A + .83, B);
    near('リターンだけをソロ', 'soloRet', A - 6, -200); near('バスだけをソロ', 'soloBus', A - 6, -200); near('ミュートは、前からの送りも止める', 'mute', -200, B); near('送りの量のオートメーション', 'auto', A - 20, B); near('バスの音量のオートメーション', 'busAuto', A - 16, B);
  },
  async 遅れをそろえる(R, open) {
    const p = await ready(open); await tools(p);
    const r = await p.ev(async () => {
      // 同じ音を、コンプ（何も圧縮しない設定）を通るバスと、直接の道に分けて足す。遅れがずれていれば、高い音が打ち消し合う
      const flat = { on: true, th: 0, ra: 1, at: 10, re: 200, out: 0 }, mk = (hz, use) => { const f = Engine.FX(); Object.assign(f.comp, flat); const g = Engine.FX(); Object.assign(g.sat, { on: true, drive: 0, type: 'clip' }); const u = Q.bus('ret', { fx: f }), w = Q.bus('ret', { fx: g }), a = Q.tone(hz, { sends: [{ to: u.id, amt: 0 }, { to: w.id, amt: 0 }] }); return Q.proj([a], use ? [u, w] : null); };
      const out = []; for (const hz of [440, 1111, 3000, 7000]) { const q = mk(hz, false); q.tracks[0].sends = undefined; out.push([hz, Q.hz((await Q.W(mk(hz, true), { raw: true }))[0], hz) - Q.hz((await Q.W(q, { raw: true }))[0], hz)]); }
      const L = Engine.LAT.get(44100); return { out, lat: [L.comp, L.sat] };
    });
    R.note(`遅れ：コンプ ${r.lat[0]}・サチュレーション ${r.lat[1]} 標本`); R.is('遅れを測れた', r.lat[0] > 100 && r.lat[1] > 20, r.lat); for (const [hz, d] of r.out) R.near(`${hz} Hz が 3 倍（9.54 dB）になる`, d, 9.54, .4);
  },
  async トラック別の書き出し(R, open) {
    const p = await ready(open); await tools(p);
    const r = await p.ev(async () => {
      const wet = Engine.FX(); Object.assign(wet.rev, { on: true, mix: 100 }); const comp = Engine.FX(); Object.assign(comp.comp, { on: true, th: -30, ra: 6 }); const eq = Engine.FX(); Object.assign(eq.width, { on: true, w: 150 }); // EQ は、同じ曲でも毎回 0.002 ほど違う計算になるので使わない
      const mk = fx => { const r = Q.bus('ret', { fx: wet, id: 'R' }), b = Q.bus('bus', { fx, vol: -3, sends: fx === eq ? [] : [{ to: 'R', amt: -10 }], id: 'B' }), a = Q.tone(300, { out: 'B', sends: [{ to: 'R', amt: -6 }], pan: -40 }), c = Q.tone(520, { out: 'B', auto: { vol: [[0, -30], [1500, 0]] } }), d = Q.tone(900, { sends: [{ to: 'R', amt: -3, tap: 'pre' }], vol: -8 }); return Q.proj([a, c, d], [b, r]); };
      const o = {}; for (const [n, fx, grouped] of [['線形', eq, false], ['線形をバスごと', eq, true], ['コンプをバスごと', comp, true]]) { const q = mk(fx), whole = await Q.W(q, { raw: true, tail: 1 }), L = Core.stemList(q, grouped), sum = whole.map(x => new Float32Array(x.length)); for (const x of L) { const w = await Q.W(q, { raw: true, tail: 1, only: x.id }); w.forEach((d, c) => d.forEach((v, i) => { sum[c][i] += v; })); } o[n] = [L.length, Math.max(Q.far(whole[0], sum[0]), Q.far(whole[1], sum[1])), whole[0].reduce((a, b) => Math.max(a, b), 0)]; }
      return o;
    });
    for (const k in r) R.is(`${k}：${r[k][0]} 本を足すと、もとの音になる`, r[k][1] < 1e-3 && r[k][2] > .05, r[k]);
  },
  async 画面の操作(R, open) {
    const p = await ready(open); await tools(p);
    await p.ev(async () => { await window.Melodix.openProject(window.Melodix.demo()); window.Melodix.UI.bh = 360; openTab('mix'); });
    await p.click('.chadd button:nth-child(2)'); await pick(p, 'リバーブ'); await p.click('.chadd button:nth-child(1)');
    R.eq('リターンとバスができる', await p.ev(() => P.buses.map(b => [b.kind, b.name, b.fx.rev.on])), [['ret', 'リバーブ', true], ['bus', 'バス', false]]);
    // 送りをミキサーから足し、つまみを引く
    await p.click('.ch:nth-child(3) .snds .link'); await pick(p, 'リバーブ'); let b = await p.box('.ch:nth-child(3) .snd input'); await p.drag([b.x + b.w * .67, b.y + b.h / 2], [b.x + b.w * .85, b.y + b.h / 2]);
    const amt = await p.ev(() => P.tracks[2].sends[0].amt); R.is('送る量が変わる', amt > -9 && amt < 6, amt);
    await p.click('.ch:nth-child(1) .outb'); await pick(p, 'バス'); await menu(p, '.ch:nth-child(2) .hn', '出力先', 'バス'); R.eq('出力をバスにまとめる', await p.ev(() => P.tracks.map(t => t.out === P.buses[1].id)), [true, true, false, false, false, false]);
    await p.shot('bus-mix'); await p.ev(() => { S.track = P.buses[1].id; refresh(true); }); await p.shot('bus-ins');
    // 輪になる送りは選べない
    await menu(p, '.ch.ret .hn', '出力先', 'バス'); await p.click('.ch.bus .snds .link'); const off = await pick(p, 'リバーブ'); R.eq('輪になる送りは選べない', off, false); await p.key('Escape'); await p.key('Escape');
    // オートメーションの項目に、送りが並ぶ
    await p.ev(() => { S.track = P.tracks[2].id; openTab('auto'); }); R.is('送りのオートメーションがある', await p.ev(() => $('.autov') && [...$$('.obar .chip')].some(x => x.textContent === '送り：リバーブ')));
    await p.ev(() => [...$$('.obar .chip')].find(x => x.textContent === '送り：リバーブ').click()); b = await p.box('.autov .ac canvas'); await p.click(b.x + 200, b.y + 40); await p.click(b.x + 500, b.y + 100); R.eq('点を 2 つ置ける', await p.ev(() => Object.values(P.tracks[2].auto).map(L => L.length)), [2]); await p.shot('bus-auto');
    // 取り消し・複製・保存の往復
    const j = await p.ev(() => JSON.stringify(P)); await p.key('Ctrl+Z'); await p.key('Ctrl+Z'); R.eq('取り消すと点が消える', await p.ev(() => P.tracks[2].auto ?? null), null); await p.key('Ctrl+Y'); await p.key('Ctrl+Y'); R.is('やり直すと戻る', await p.ev(() => JSON.stringify(P)) === j);
    R.is('開き直しても同じ', await p.ev(() => { const s = x => JSON.stringify(x, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v); return s(normal(JSON.parse(JSON.stringify(P)))) === s(P); }));
    await p.ev(() => { trackItems(P.tracks[2]).find(x => x[0] === 'トラックを複製')[2](); }); R.eq('複製したトラックも同じ送りを持つ', await p.ev(() => P.tracks[3].sends), await p.ev(() => P.tracks[2].sends));
    // 使っているバスとリターンを消す
    await p.ev(() => openTab('mix')); await menu(p, '.ch.bus .hn', '削除'); R.eq('バスを消すと、マスターに戻る', await p.ev(() => [P.buses.length, P.tracks.some(t => t.out), P.buses[0].out ?? null]), [1, false, null]);
    await menu(p, '.ch.ret .hn', '削除'); R.eq('リターンを消すと、送りもオートメーションも消える', await p.ev(() => [P.buses ?? null, P.tracks.some(t => t.sends || t.auto)]), [null, false]);
    await p.key('Ctrl+Z'); R.eq('取り消すと、送りも戻る', await p.ev(() => [P.buses.length, P.tracks.filter(t => t.sends).length, P.tracks.filter(t => t.auto).length]), [1, 2, 2]);
    // 再生中に作って消しても止まらない
    await p.key('Space'); await wait(700); await p.ev(() => { addBus('bus', 'empty', { from: P.tracks[0] }); }); await wait(400); await p.key('Ctrl+Z'); await wait(300); R.is('再生が続く', await p.ev(() => player.playing && player.now() > 500)); R.is('マスターに音が出ている', await p.ev(async () => { let m = 0; for (let i = 0; i < 30; i++) { m = Math.max(m, ...player.g.master.level()); await __wait(20); } return m; }) > .01); await p.key('Space');
  },
  async 書き出しの画面(R, open) {
    const p = await ready(open); await tools(p);
    await p.ev(async () => { const M = window.Melodix, ret = Q.bus('ret', { name: 'ひびき' }), bus = Q.bus('bus', { name: 'まとめ' }); await M.openProject(Q.proj([Q.tone(440, { name: '一', out: bus.id }), Q.tone(550, { name: '二', out: bus.id }), Q.tone(660, { name: '三', sends: [{ to: ret.id, amt: 0 }] })], [ret, bus], { name: 'x' })); });
    const names = async () => p.ev(async () => { for (let i = 0; i < 300 && !__made.length; i++) await __wait(50); const f = __made.pop(); return [...Core.unzip(await f.arrayBuffer()).keys()]; });
    const chip = t => p.ev(t => { [...$$('dialog .chip')].find(x => x.textContent === t).click(); }, t);
    await p.key('Ctrl+E'); await chip('トラックごとに分ける'); await p.shot('bus-export'); await p.click('dialog [type=submit]'); R.eq('トラックとリターン', await names(), ['x/01 一.wav', 'x/02 二.wav', 'x/03 三.wav', 'x/04 ひびき.wav']);
    await wait(400); await p.key('Ctrl+E'); await chip('バスごとにまとめる'); await p.click('dialog [type=submit]'); R.eq('バスごと', await names(), ['x/01 三.wav', 'x/02 ひびき.wav', 'x/03 まとめ.wav']);
  },
};
