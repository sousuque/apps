// 同じ作品は、何度書き出しても 1 標本も違わない音になるか
import { ready } from '../lib.mjs';
const setup = p => p.ev(async () => {
  const m = await import('/melodix/tests/old.mjs'), bank = new Engine.Bank(); await m.oldAssets(bank); const L = m.oldProjects(), M = window.Melodix; L.demo = M.demo(); const E = Engine;
  const n = (t, p, d, v = 100) => ({ id: 'n' + t + '-' + p, t, p, d, v }), P0 = (name, tracks, o = {}) => ({ ...M.newProject({ name, tracks: [] }), tracks, ...o });
  // 重ねた波形・ノイズ・和音に、いちばん揺れの広がりやすい EQ（ローカットなし）
  const pad = { ...E.synth('あたたかいパッド'), uni: 5, spread: 20, mix: .3, sub: .2, noise: .1 }, mk = (type, o, notes) => { const t = M.newTrack(type, o); t.clips = [M.newClip(0, 3840, { notes })]; return t; };
  L.chord = P0('和音', [mk('midi', { inst: pad }, [48, 55, 60, 64, 67, 71].flatMap(k => [n(0, k, 1500), n(1920, k + 2, 1500)]))]); L.chord.tracks[0].fx.eq.on = L.chord.tracks[0].fx.comp.on = true;
  // 片寄せたパッドと真ん中のパッドが混ざるドラム（鳴り終わると、道の左右の数が変わる）
  const k = E.drumInst(); k.pads[42] = { pan: 60 }; L.drum = P0('ドラム', [mk('drum', { inst: k }, Array.from({ length: 16 }, (_, i) => [n(i * 240, 42, 60), n(i * 240, i % 2 ? 38 : 36, 60), n(i * 240 + 120, 46, 60)]).flat())]); L.drum.master.fx.eq.on = true;
  // バスとリターン
  const T = ['ベル', 'オルガン', 'シンセベース', 'ノコギリリード'].map((s, i) => mk('midi', { inst: E.synth(s) }, [n(i * 60, 48 + i * 5, 1800), n(1920, 50 + i * 5, 900)])); L.bus = P0('バス', T); const p = JSON.parse(JSON.stringify(L.bus)); await M.openProject(p, true); await __wait(50);
  const b = addBus('bus', 'empty', { from: P.tracks[0] }), r = addBus('ret', 'delay', { from: P.tracks[1] }); for (const t of P.tracks) { setOut(t, b.id); t.sends = [{ to: r.id, amt: -6 }]; } b.fx.eq.on = r.fx.eq.on = b.fx.sat.on = true; r.fx.delay.ping = true; L.bus = JSON.parse(JSON.stringify(P));
  // 新しい鳴らし方の SoundFont を和音で鳴らし、音色のリバーブとコーラスの送りをリターンへ
  L.sf = JSON.parse(JSON.stringify(L.bus)); L.sf.assets.font = { name: 't.sf2', kind: 'sf2', v: 2, size: 1, dur: 0 }; const q = mk('midi', { inst: { kind: 'sf2', v: 2, asset: 'font', bank: 0, prog: 5, gain: 0, rv: 100, ch: 80, mw: 60 } }, [50, 57, 62, 66, 69].flatMap(k => [n(0, k, 900), n(1200, k + 3, 900)])); q.sends = ['rev', 'cho'].map(tap => ({ to: r.id, amt: 0, tap })); L.sf.tracks = [q, L.sf.tracks[0]];
  window.X = { L, bank, async run(k, N) {
    const pr = __e('normal')(JSON.parse(JSON.stringify(L[k]))), from = k === 'demo' ? 1920 * 7 : 0, to = k === 'demo' ? 1920 * 8 : Math.min(3840, Core.songEnd(pr)); let a = null, top = 0, diff = 0; const t0 = performance.now(), hold = [];
    for (let i = 0; i < N; i++) {
      // 置き場所（メモリーの番地）が変わるように、使わない部品を作っておく
      const c = new OfflineAudioContext(1, 1, 44100); hold.push(Array.from({ length: Math.random() * 300 | 0 }, () => c.createGain())); if (i % 2) hold.length = 0;
      const o = await Engine.render(pr, bank, { from, to, tail: 1 }), d = [0, 1].map(c => o.getChannelData(c).slice()); if (!a) { a = d; continue; }
      let w = 0; for (const c of [0, 1]) for (let j = 0; j < d[c].length; j++) w = Math.max(w, Math.abs(d[c][j] - a[c][j])); if (w) diff++; top = Math.max(top, w);
    }
    let peak = 0; for (const x of a[0]) peak = Math.max(peak, Math.abs(x)); return { diff, top, peak, ms: Math.round((performance.now() - t0) / N) };
  } };
});
export default {
  async 何度書き出しても同じ音(R, open) {
    const p = await ready(open); await setup(p); p.errors.length = 0;
    for (const k of ['fx', 'demo', 'auto', 'audio', 'chord', 'drum', 'bus', 'sf']) { const N = k === 'demo' ? 3 : 5, r = await p.ev((k, N) => X.run(k, N), k, N); R.is(`${k} を ${N} 回書き出しても、1 標本も違わない`, r.peak > .01 && r.top === 0, r); R.note(`${k}：${N - 1} 回のうち ${r.diff} 回が 1 回目と違う。差の最大 ${r.top.toExponential(1)}、1 回 ${r.ms} ms`); }
  },
  async 左右交互のディレイの返り(R, open) {
    const p = await ready(open);
    const L = await p.ev(async () => {
      const M = window.Melodix, bank = new Engine.Bank(), a = new AudioBuffer({ length: 4410, sampleRate: 44100, numberOfChannels: 1 }), out = []; a.getChannelData(0)[1000] = .9; bank.audio.set('k', a);
      const t = M.newTrack('audio'); t.clips = [{ id: 'c', kind: 'audio', name: '', start: 0, asset: 'k', off: 0, dur: .1, gain: 0, fi: 0, fo: 0 }]; Object.assign(t.fx.delay, { on: true, ping: true, time: '1/8', fb: 70, mix: 50, tone: 20000 }); const p = M.newProject({ name: 'x', tracks: [] }); p.tracks = [t]; p.assets = { k: { name: 'k', kind: 'audio', size: 1, dur: .1 } };
      for (let i = 0; i < 10; i++) { const c = new OfflineAudioContext(1, 1, 44100), junk = Array.from({ length: Math.random() * 100 | 0 }, () => c.createGain()), b = await Engine.render(p, bank, { from: 0, to: 480, tail: 1.5, raw: true }), l = b.getChannelData(0), r = b.getChannelData(1), at = []; for (let k = 1; k <= 4; k++) { let m = 0, w = 0; for (let j = 1000 + k * 11025 - 400; j < 1000 + k * 11025 + 700; j++) { const x = Math.abs(l[j]) + Math.abs(r[j]); if (x > m) { m = x; w = j; } } at.push(w - 1000 - k * 11025); } junk.length = 0; out.push(at.join()); } return out;
    });
    R.is('毎回同じ所に返る', new Set(L).size === 1, L); R.note('ずれ（標本）：' + L[0]); const d = L[0].split(',').map(parseFloat); R.is('2 つ目までは、ちょうどの時刻に返る', Math.abs(d[0]) < 8 && Math.abs(d[1]) < 8, d);
  },
};
