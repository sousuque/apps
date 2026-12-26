/* マイクの取り込み（AudioWorklet）。低域通過と間引きだけを行い、20ms 分ずつ Worker（pitch.js）へ直接送る。
   ここは 128 個（48kHz で約 2.7ms）ごとに終えないと音が途切れるので、重い計算は置かない */
import { LowPass } from './engine.js';

class Capture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.to = null; this.pl = null;
    this.side = 0; this.pow = [0, 0]; // ステレオのとき、どちらのチャンネルを使うか
    this.fade = Math.exp(-128 / sampleRate); // 約 1 秒でならす
    this.port.onmessage = ({ data }) => {
      if (data.to) this.to = data.to;
      if (data.pl) { this.pl = data.pl; this.lp = new LowPass(sampleRate, data.pl.D); this.buf = new Float32Array(data.pl.hop + 128); this.n = 0; this.peak = 0; }
      if (data.end) this.end = true;
    };
  }
  /* 左右を足すと、片側だけの機器で小さくなり、位相が逆のとき打ち消し合う。大きいほうだけを使う */
  pick(ins) {
    if (ins.length < 2) return ins[0];
    for (let c = 0; c < 2; c++) { let s = 0; const x = ins[c]; for (let i = 0; i < x.length; i++) s += x[i] * x[i]; this.pow[c] = this.pow[c] * this.fade + s * (1 - this.fade); }
    if (this.pow[1 - this.side] > 4 * this.pow[this.side]) this.side = 1 - this.side; // 6dB 以上大きいときだけ替える
    return ins[this.side];
  }
  process([ins]) {
    if (this.end) return false;
    if (!ins.length || !this.pl || !this.to) return true;
    const x = this.pick(ins);
    for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a > this.peak) this.peak = a; }
    this.n += this.lp.run(x, this.buf, this.n);
    const { hop } = this.pl;
    if (this.n >= hop) {
      const d = this.buf.slice(0, hop);
      this.buf.copyWithin(0, hop, this.n); this.n -= hop;
      this.to.postMessage({ d, peak: this.peak, at: currentTime }, [d.buffer]);
      this.peak = 0;
    }
    return true;
  }
}
registerProcessor('intone-capture', Capture);
