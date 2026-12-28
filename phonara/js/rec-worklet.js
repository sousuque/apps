/* 録音の取り込み。128 個ずつ届く音を約 40 ミリ秒分ためて、そのまま送る（重い処理は置かない） */
class Rec extends AudioWorkletProcessor {
  constructor() { super(); this.b = new Float32Array(2048); this.n = 0; this.port.onmessage = () => { this.send(); this.port.postMessage(null); this.end = true; }; }
  send() { if (this.n) { const d = this.b.slice(0, this.n); this.port.postMessage(d, [d.buffer]); this.n = 0; } }
  process([ins]) {
    if (this.end) return false; const x = ins[0]; if (!x) return true;
    if (this.n + x.length > this.b.length) this.send(); this.b.set(x, this.n); this.n += x.length; return true;
  }
}
registerProcessor('phonara-rec', Rec);
