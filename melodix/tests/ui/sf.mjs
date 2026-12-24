// SoundFont の新しい鳴らし方と、.sf3
import { ready, pick, wait } from '../lib.mjs';
import { tools } from './bus.mjs';
// ページの中に置く道具。S.play は、設定した項目の SoundFont を鳴らした波を返す
const kit = p => p.ev(async () => {
  const { makeFont, makeSf2 } = await import('/melodix/tests/sf2.mjs'), sine = (n = 4410, per = 100, sr = 44100) => ({ name: 's', pcm: Int16Array.from({ length: n }, (_, i) => Math.sin(i / per * 2 * Math.PI) * 16000), sr, ls: per, le: n - per - n % per, root: 69 });
  // 標本 100 個で 1 周期の 441 Hz。根の高さは 69（ずれは比べるときに見込む）
  const bank = window.Melodix.player.bank; let no = 0;
  window.F = {
    makeFont, makeSf2, sine, put(bytes) { const id = 'f' + no++; bank.sf.set(id, Core.parseSf2(bytes)); return id; },
    font: (g, o = {}) => makeFont({ samples: o.samples || [sine()], insts: [{ name: 'i', zones: [{ g: [[54, 1], ...g, [53, 0]], m: o.m || [] }] }], presets: [{ name: 'p', prog: 0, bank: 0, zones: [{ g: [[41, 0]] }] }] }),
    track: (id, o = {}, notes = [Q.note(0, 69, 960, 127)], t = {}) => window.Melodix.newTrack('midi', { name: 'sf', inst: { kind: 'sf2', v: 2, asset: id, bank: 0, prog: 0, gain: 0, ...o }, clips: [Q.clip(notes)], ...t }),
    async play(g, { inst, notes, m, samples, sec = 2, track, buses } = {}) { const id = F.put(F.font(g, { m, samples })); return Q.W(Q.proj([F.track(id, inst, notes, track)], buses), { raw: true, tail: Math.max(0, sec - 2) }); },
    // 決まった間の高さ（ゼロを横切る回数から）
    pitch(d, a, b, sr = 44100) { let z = 0, f = -1, l = 0; for (let i = Math.round(a * sr); i < b * sr; i++) if (d[i - 1] < 0 && d[i] >= 0) { const x = i - d[i] / (d[i] - d[i - 1]); if (f < 0) f = x; else z++; l = x; } return z / (l - f) * sr; },
  };
});
export default {
  async 音の中身(R, open) {
    const p = await ready(open); await tools(p); await kit(p);
    const r = await p.ev(async () => {
      const o = {}, P = (d, a, b) => F.pitch(d[0], a, b), base = await F.play([]); o.hz = P(base, .1, .9); o.lv = Q.db(base[0], .1, .4);
      const L = async (g, a, b, x) => Q.db((await F.play(g, x))[0], a, b) - o.lv; o.half = await L([], .1, .4, { notes: [Q.note(0, 69, 960, 64)] });
      o.att = await L([[48, 100]], .1, .4); // 100 cB × 0.4 = −4 dB
      // 減る速さ：1000 cB に 2 秒 → 1 秒で −50 dB。400 cB まで減ったら止まる
      const dec = await F.play([[36, 1200], [37, 400]], { notes: [Q.note(0, 69, 1920, 127)] }); o.dec = [Q.db(dec[0], .28, .32) - o.lv, Q.db(dec[0], .58, .62) - o.lv, Q.db(dec[0], 1.2, 1.5) - o.lv];
      // 離したあと：1 秒で 100 dB
      const rel = await F.play([[38, 0]], { notes: [Q.note(0, 69, 480, 127)] }); o.rel = [Q.db(rel[0], .59, .61) - o.lv, Q.db(rel[0], .79, .81) - o.lv, Q.db(rel[0], 1.7, 1.9)];
      const hold = await F.play([[34, -2400], [33, -2400], [35, -1200], [36, -12000], [37, 1000]]); o.hold = [Q.db(hold[0], .05, .2), Q.db(hold[0], .55, .9) - o.lv, Q.db(hold[0], 1.1, 1.5)]; // 遅れ 0.25 秒、立ち上がり 0.25 秒、0.5 秒保つ
      // 音程へのエンベロープ：0.5 秒かけて 1200 セント上がり、そのまま
      const me = await F.play([[7, 1200], [26, -1200]]); o.me = [P(me, .02, .06), P(me, .24, .26), P(me, .6, .9)];
      // ゆれ：5 Hz、±100 セント。0.5 秒待ってから始まる
      const vib = await F.play([[6, 100], [24, Math.round(1200 * Math.log2(5 / 8.176))], [23, -1200]], { notes: [Q.note(0, 69, 1920, 127)] }); o.vib = [P(vib, .1, .45), P(vib, .5 + .045, .5 + .056), P(vib, .5 + .145, .5 + .156)];
      const tre = await F.play([[13, 60], [22, Math.round(1200 * Math.log2(2 / 8.176))]], { notes: [Q.note(0, 69, 1920, 127)] }); o.tre = [Q.db(tre[0], .115, .135) - o.lv, Q.db(tre[0], .365, .385) - o.lv];
      // フィルター：遮断 1000 Hz に近い所と、エンベロープで開くもの。倍音の多い音で見る
      const saw = [{ ...F.sine(), pcm: Int16Array.from({ length: 4400 }, (_, i) => (i % 100 / 50 - 1) * 12000), le: 4300 }], bright = d => Q.hz(d[0], o.hz * 9, .3, .8) - Q.hz(d[0], o.hz, .3, .8);
      o.flt = [bright(await F.play([], { samples: saw })), bright(await F.play([[8, Math.round(1200 * Math.log2(1000 / 8.176))]], { samples: saw })), bright(await F.play([[8, Math.round(1200 * Math.log2(1000 / 8.176))], [11, 4800], [26, -12000]], { samples: saw }))];
      o.mw = [await F.play([], { notes: [Q.note(0, 69, 1920, 127)] }), await F.play([], { inst: { mw: 127 }, notes: [Q.note(0, 69, 1920, 127)] })].map(d => { let a = 1e9, b = 0; for (let t = .1; t < .9; t += .01) { const h = P(d, t, t + .012); a = Math.min(a, h); b = Math.max(b, h); } return b / a; });
      o.pan = (d => Q.db(d[0], .1, .4) - Q.db(d[1], .1, .4))(await F.play([[17, 500]])); o.low = (await F.play([], { notes: [Q.note(0, 69, 960, 127)], inst: { gain: -60 } }))[0].some(x => x);
      // 種類 3：押している間だけくり返し、離すと後ろの音（倍の高さ）へ進む
      const two = [{ name: 't', pcm: Int16Array.from({ length: 26500 }, (_, i) => Math.sin((i < 4400 ? i / 100 : (i - 4400) / 50) * 2 * Math.PI) * 16000), sr: 44100, ls: 400, le: 4400, root: 69 }], t3 = await F.play([[54, 3], [38, 2400]], { samples: two, notes: [Q.note(0, 69, 480, 127)] }); o.t3 = [P(t3, .2, .48), P(t3, .65, .85)];
      return o;
    });
    R.near('高さ', r.hz, 441, 1); R.near('強さ 64 は、強さの 2 乗だけ小さい（−11.9 dB）', r.half, -11.9, .3); R.near('減衰は 0.4 倍で効く', r.att, -4, .1);
    R.near('0.3 秒で −15 dB', r.dec[0], -15, .7); R.near('0.6 秒で −30 dB', r.dec[1], -30, .7); R.near('−40 dB で止まる', r.dec[2], -40, .5); R.near('離して 0.1 秒で −10 dB', r.rel[0], -10, 1); R.near('離して 0.3 秒で −30 dB', r.rel[1], -30, 1.5); R.is('離すと消える', r.rel[2] < -110, r.rel); R.is('遅れ・立ち上がり・保持', r.hold[0] < -110 && Math.abs(r.hold[1]) < .3 && r.hold[2] < -110, r.hold);
    R.near('音程のエンベロープの途中（600 セント）', r.me[1], r.hz * 2 ** .5, 25); R.near('音程のエンベロープの上', r.me[2], r.hz * 2, 3); R.near('ゆれが始まる前', r.vib[0], r.hz, 2); R.near('ゆれの上', r.vib[1], r.hz * 2 ** (100 / 1200), 5); R.near('ゆれの下', r.vib[2], r.hz * 2 ** (-100 / 1200), 5); R.near('音量のゆれの上（+6 dB）', r.tre[0], 6, .5); R.near('音量のゆれの下（−6 dB）', r.tre[1], -6, .5);
    R.is('フィルターでこもる', r.flt[1] < r.flt[0] - 25, r.flt); R.is('エンベロープでフィルターが開く', r.flt[2] > r.flt[1] + 20, r.flt); R.is('モジュレーションでゆれる', r.mw[0] < 1.01 && r.mw[1] > 1.04, r.mw); R.is('右に寄る', r.pan < -60, r.pan); R.eq('音量 0 でも止まらない', r.low, false); R.near('押している間はくり返す', r.t3[0], 441, 3); R.near('離すと、くり返しの後ろへ進む', r.t3[1], 882, 6);
  },
  async リバーブとコーラスの送り(R, open) {
    const p = await ready(open); await tools(p); await kit(p); await p.ev(() => window.Melodix.openProject(window.Melodix.newProject({ name: '送り' })));
    const r = await p.ev(async () => {
      const wet = new File([F.font([[16, 500]])], 'wet.sf2'), dry = new File([F.font([])], 'dry.sf2'); await window.Melodix.importFiles([wet]); await window.Melodix.importFiles([dry]); const ids = Object.keys(P.assets), pr = { bank: 0, prog: 0 };
      addInst(sfInst(ids[0], pr), 'A'); const a = JSON.parse(JSON.stringify([P.tracks[0].sends, P.buses.map(b => [b.kind, b.name, b.role])])); addInst(sfInst(ids[0], pr), 'B'); addInst(sfInst(ids[1], pr), 'C'); const o = { a, one: P.buses.length, dry: P.tracks[2].sends ?? null, h: H.list.map(h => h.label) };
      // 音量とパンに従い、トラックのエフェクトは通らない
      const W = async f => { const q = Core.clone(P); q.tracks = [q.tracks[0]]; q.tracks[0].clips = [Q.clip([Q.note(0, 69, 960, 127)])]; q.buses[0].fx.rev.on = false; f?.(q.tracks[0], q); return Q.W(q, { raw: true, only: q.buses[0].id }); }; const b = await W(); o.lv = Q.db(b[0], .1, .4);
      o.vol = Q.db((await W(t => { t.vol = -10; }))[0], .1, .4) - o.lv; o.auto = Q.db((await W(t => { t.auto = { vol: [[0, -20]] }; }))[0], .1, .4) - o.lv; const pan = await W(t => { t.pan = 100; }); o.pan = Q.db(pan[1], .1, .4) - Q.db(pan[0], .1, .4); o.eq = Q.db((await W(t => { Object.assign(t.fx.comp, { on: true, out: -18 }); }))[0], .1, .4) - o.lv; o.mute = Q.db((await W(t => { t.mute = true; }))[0], .1, .4);
      const whole = await (async () => { const q = Core.clone(P); q.tracks = [q.tracks[0]]; q.tracks[0].clips = [Q.clip([Q.note(0, 69, 960, 127)])]; q.buses[0].fx.rev.on = false; return Q.db((await Q.W(q, { raw: true, only: q.tracks[0].id }))[0], .1, .4); })(); o.ratio = o.lv - whole; return o;
    });
    R.eq('送りのある音色を選ぶと、リターンができてつながる', r.a, [[{ to: r.a[0][0].to, amt: 0, tap: 'rev' }], [['ret', 'リバーブ', 'rev']]]); R.eq('2 つ目は同じリターンを使う', r.one, 1); R.eq('送りのない音色では何もしない', r.dry, null);
    R.near('送る量は 50%（−6 dB）', r.ratio, -6.02, .1); R.near('音量に従う', r.vol, -10, .1); R.near('オートメーションに従う', r.auto, -20, .2); R.is('パンに従う', r.pan > 60, r.pan); R.near('トラックのエフェクトは通らない', r.eq, 0, .1); R.is('ミュートで止まる', r.mute < -110, r.mute);
    // つまみで足す。シンセに替えると送りが外れる
    await p.ev(() => { S.track = P.tracks[2].id; refresh(true); }); await p.shot('sf-ins'); const at = await p.ev(() => { const l = [...$$('#ins .sl')].find(x => x.querySelector('label').textContent === 'コーラス'); l.scrollIntoView({ block: 'center' }); const b = l.querySelector('input').getBoundingClientRect(); return [b.x, b.y + b.height / 2, b.width]; });
    await p.drag([at[0] + 7, at[1]], [at[0] + at[2] * .6, at[1]]); R.eq('つまみを上げると、コーラスのリターンができる', await p.ev(() => [P.tracks[2].inst.ch > 40, P.tracks[2].sends.map(s => s.tap), P.buses.map(b => b.role)]), [true, ['cho'], ['rev', 'cho']]);
    await p.ev(() => setInst(P.tracks[2], Engine.synth('エレピ'))); R.eq('シンセに替えると送りが外れる', await p.ev(() => P.tracks[2].sends ?? null), null);
    await p.ev(() => { S.track = P.tracks[0].id; refresh(true); [...$$('#ins .chip')].find(x => x.textContent === '前の版と同じ').click(); }); R.eq('前の鳴らし方に戻せる', await p.ev(() => [P.tracks[0].inst.v ?? 1, P.tracks[0].sends ?? null]), [1, null]);
    R.is('開き直しても同じ', await p.ev(() => { const s = x => JSON.stringify(x, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v); return s(normal(JSON.parse(JSON.stringify(P)))) === s(P); }));
  },
  async 圧縮されたSF3(R, open) {
    const p = await ready(open); await tools(p); await kit(p); await p.ev(() => window.Melodix.openProject(window.Melodix.newProject({ name: 'SF3' })));
    const r = await p.ev(async () => {
      const sr = 48000, ctx = new AudioBuffer({ numberOfChannels: 2, length: sr, sampleRate: sr }), d = Float32Array.from({ length: sr }, (_, i) => Math.sin(i / 100 * 2 * Math.PI) * .5); ctx.copyToChannel(d, 0); ctx.copyToChannel(d, 1);
      const ogg = await Engine.encodeOpus(ctx, 128), mk = (zip, name) => new File([F.font([], { samples: [{ name: 'z', zip, sr, ls: 4800, le: 43200, root: 69 }] })], name);
      await window.Melodix.importFiles([mk(ogg, 'ok.sf3')]); const id = Object.keys(P.assets)[0]; addInst(sfInst(id, { bank: 0, prog: 0 }), 'Z'); P.tracks[0].clips = [Q.clip([Q.note(0, 69, 3600, 127), Q.note(0, 81, 3600, 127)].slice(0, 1), 3840)]; commit('x');
      const w = await Q.W(P, { raw: true }), o = { toast: $('#toasts').textContent, hz: F.pitch(w[0], .2, 1.7), lv: [Q.db(w[0], .2, .4), Q.db(w[0], 1.5, 1.7)] };
      for (let i = 0; i < 100 && player.bank.prepSf(P.tracks[0].inst); i++) await __wait(50); player.play({ from: 0 }); await __wait(700); let m = 0; for (let i = 0; i < 20; i++) { m = Math.max(m, ...player.g.strips.get(P.tracks[0].id).level()); await __wait(20); } player.stop(); o.live = m;
      // 中の音が壊れているもの
      $('#toasts').replaceChildren(); await window.Melodix.importFiles([mk(new Uint8Array(500).fill(7), 'ng.sf3')]); addInst(sfInst(Object.keys(P.assets)[1], { bank: 0, prog: 0 }), 'NG'); for (let i = 0; i < 100 && !$('#toasts').textContent.includes('読めません'); i++) await __wait(50); o.ng = $('#toasts').textContent; P.tracks[1].clips = [Q.clip([Q.note(0, 69, 900)])]; o.silent = Q.db((await Q.W(P, { raw: true, only: P.tracks[1].id }))[0], .1, .4);
      $('#toasts').replaceChildren(); await window.Melodix.importFiles([new File([new Uint8Array(300)], 'x.sf2')]); o.bad = $('#toasts').textContent; o.n = Object.keys(P.assets).length; return o;
    });
    R.is('読み込める', /1 個の音色を読み込みました/.test(r.toast), r.toast); R.near('正しい高さで鳴る', r.hz, 480, 1); R.near('くり返して鳴り続ける', r.lv[1], r.lv[0], .3); R.is('再生でも鳴る', r.live > .05, r.live);
    R.is('中の音が壊れていたら、理由を知らせる', /圧縮された音を、このブラウザでは読めません/.test(r.ng), r.ng); R.is('壊れた音は鳴らないだけ', r.silent < -110, r.silent); R.is('SoundFont でないものは断る', /SoundFont ではありません/.test(r.bad) && r.n === 2, [r.bad, r.n]); p.errors.length = 0;
    await p.ev(() => save()); await p.shot('sf3');
  },
  async 以前の作品のSoundFont(R, open) {
    const p = await ready(open); await tools(p); await kit(p);
    const r = await p.ev(async () => { const M = window.Melodix; await M.openProject(M.newProject({ name: 'x' })); await M.importFiles([new File([F.makeSf2()], 'a.sf2')]); const id = Object.keys(P.assets)[0], q = JSON.parse(JSON.stringify(P)); q.assets[id].v = undefined; q.tracks = [M.newTrack('midi', { inst: { kind: 'sf2', asset: id, bank: 0, prog: 5, gain: 0 } })]; const n = normal(JSON.parse(JSON.stringify(q))); await M.openProject(n); addInst(sfInst(id, { bank: 0, prog: 5 }), 'y'); return [P.assets[id].v ?? 1, P.tracks.map(t => t.inst.v ?? 1)]; });
    R.eq('前に読み込んだものは、今までの鳴らし方のまま', r, [1, [1, 1]]);
  },
};
