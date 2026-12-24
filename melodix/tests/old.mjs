// 第 6 回より前の形の作品。直す前の版でも、今の版でもそのまま開ける。ページの中で使う（Node では使わない）
export function oldProjects() {
  const n = (t, p, d, v = 100) => ({ id: 'n' + t + '-' + p, t, p, d, v }), E = Engine, fx = o => { const f = { eq: { on: false, cut: 20, lo: 0, mi: 0, mf: 1000, mq: 1, hi: 0 }, comp: { on: false, th: -24, ra: 4, at: 10, re: 200, out: 0 }, delay: { on: false, time: '1/8', fb: 35, tone: 5000, ping: true, mix: 25 }, rev: { on: false, size: 1.8, pre: 15, tone: 6000, mix: 20 } }; for (const k in o) Object.assign(f[k], { on: true }, o[k]); return f; };
  const clip = (start, len, notes, o = {}) => ({ id: 'c' + start + '-' + len, kind: 'notes', name: '', start, len, off: 0, loop: 0, swing: 0, notes, ...o });
  const tr = (type, name, inst, clips, o = {}) => ({ id: 'tr-' + name, name, type, inst, vol: 0, pan: 0, mute: false, solo: false, fx: fx(), clips, ...o });
  const P = (name, o) => ({ v: 1, id: 'old-' + name, name, bpm: 120, sig: [4, 4], key: { root: 0, scale: 'none' }, loop: { on: false, start: 0, end: 7680 }, metro: { on: false, vol: -6, countIn: 1 }, master: { vol: 0, fx: fx() }, tracks: [], assets: {}, ...o });
  const chord = (t, d) => [60, 64, 67].map(p => n(t, p, d, 90)), beat = { loop: 1920 }, hits = [0, 480, 960, 1440].flatMap(t => [n(t, 36, 120, 110), n(t + 240, 42, 120, 80), n(t + 120, 46, 120, 70)]);
  return {
    fx: P('エフェクト', { master: { vol: -2, fx: fx({ eq: { lo: 3, hi: -2 }, comp: { th: -20 } }) }, tracks: [
      tr('drum', 'ドラム', E.drumInst('ele'), [clip(0, 7680, hits, beat)], { vol: -3, fx: fx({ comp: { th: -18, ra: 3 } }) }),
      tr('midi', 'リード', E.synth('ノコギリリード'), [clip(0, 7680, [n(0, 72, 900), n(960, 74, 900), n(1920, 76, 1800), n(3840, 79, 3000)])], { vol: -8, pan: 20, fx: fx({ delay: { mix: 30 }, rev: { mix: 25 } }) }),
      tr('midi', 'パッド', E.synth('あたたかいパッド'), [clip(0, 7680, [...chord(0, 3800), ...chord(3840, 3800)])], { vol: -9, pan: -30, fx: fx({ eq: { cut: 200, mi: -4 }, rev: { size: 3, mix: 40 } }) })] }),
    auto: P('オートメーション', { bpm: 100, sig: [3, 4], sigs: [{ bar: 2, sig: [4, 4] }], tempos: [{ t: 1920, bpm: 140 }, { t: 5760, bpm: 80, ramp: true }], master: { vol: 0, fx: fx(), auto: { vol: [[4800, 0], [7680, -60]] } }, tracks: [
      tr('midi', 'ベース', E.synth('シンセベース'), [clip(0, 7680, [0, 480, 960, 1440].map((t, i) => n(t, 36 + i * 2, 400)), { loop: 1920, swing: 60 })], { fx: fx({ delay: { time: '1/16', ping: false } }), auto: { vol: [[0, -20], [1920, 0]], pan: [[0, -100], [3840, 100]], lp: [[0, 200], [5760, 12000]], delay: [[0, 0], [3840, 80]] } }),
      tr('midi', 'ベル', E.synth('ベル'), [clip(960, 5760, chord(0, 480), { loop: 960 })], { mute: false, vol: -6 }), tr('midi', '消音', E.synth('オルガン'), [clip(0, 3840, chord(0, 3000))], { mute: true })] }),
    audio: P('音声と SF2', { tracks: [
      tr('audio', '音声', null, [{ id: 'a1', kind: 'audio', name: '', start: 480, asset: 'tone', off: .25, dur: 1.5, gain: -3, fi: .2, fo: .3 }, { id: 'a2', kind: 'audio', name: '', start: 3840, asset: 'tone', off: 0, dur: 2.6, gain: -3, fi: 0, fo: 0, st: 1.3, sh: 3 }], { fx: fx({ eq: { cut: 90, mi: 2 } }) }),
      tr('midi', 'SF', { kind: 'sf2', asset: 'font', bank: 0, prog: 5, gain: -2 }, [clip(0, 7680, [n(0, 50, 900), n(960, 62, 900, 60), n(1920, 81, 1800, 127), n(3840, 55, 3000, 30)])]),
      tr('midi', 'サンプラー', { ...E.samplerInst('tone'), loop: true, cut: 3000 }, [clip(0, 7680, [n(0, 60, 900), n(1920, 67, 900)])], { vol: -10, solo: false })],
      assets: { tone: { name: 'tone.wav', kind: 'audio', size: 1, dur: 2 }, font: { name: 't.sf2', kind: 'sf2', size: 1, dur: 0 } } }),
  };
}
// 作品が使う素材を置き場に入れる
export async function oldAssets(bank) {
  const sr = 48000, b = new AudioBuffer({ numberOfChannels: 2, length: sr * 2, sampleRate: sr }), d = new Float32Array(sr * 2); let ph = 0;
  for (let i = 0; i < d.length; i++) { ph += 2 * Math.PI * (220 + 40 * Math.sin(i / sr * 9)) / sr; d[i] = (Math.sin(ph) + .4 * Math.sin(ph * 2) + .2 * Math.sin(ph * 3)) * .3; }
  b.copyToChannel(d, 0); b.copyToChannel(d.map(x => x * .7), 1); bank.audio.set('tone', b);
  const { makeSf2 } = await import('/melodix/tests/sf2.mjs'); bank.sf.set('font', Core.parseSf2(makeSf2()));
}
