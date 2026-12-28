/* 分析を、画面とは別に動かす。録音 1 つにつき、線を求めるものと声紋を作るものを 1 つずつ使う */
import { analyze, spectrum, loudest } from './dsp.js';
let x = null, fs = 1, tops = new Map();
onmessage = ({ data: m }) => {
  try {
    if (m.cmd === 'load') { x = m.x; fs = m.fs; tops.clear(); return; }
    if (m.cmd === 'tracks') { const tr = analyze(x, fs, m.opt, p => postMessage({ id: m.id, prog: p })); return postMessage({ id: m.id, tr }, Object.values(tr).flatMap(v => v.buffer ? [v.buffer] : [])); }
    if (m.cmd === 'spec') {
      const o = m.o, k = o.win + ':' + o.fmax; if (!tops.has(k)) tops.set(k, loudest(x, fs, { win: o.win, fmax: o.fmax }));
      /* 録音のいちばん濃い所から dyn dB 下までを、0〜255 にする。ほぼ無音の録音では、雑音を濃く見せない */
      const top = Math.max(tops.get(k), -95), d = spectrum(x, fs, o), px = new Uint8Array(d.length); for (let i = 0; i < d.length; i++) px[i] = Math.max(0, Math.min(255, (d[i] - top + o.dyn) / o.dyn * 255));
      postMessage({ id: m.id, o, px }, [px.buffer]);
    }
  } catch (e) { postMessage({ id: m.id, error: String(e?.message ?? e) }); }
};
