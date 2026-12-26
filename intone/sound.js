/* 基準音とメトロノームの音作り。計算の部分（Tone・Metro・Click）は、画面とテストからも読む。
   AudioWorklet の中で作るので、画面が重くても、裏に回っても、拍がずれない */

/* ---------- 拍子と分割 ----------
   beats は 1 小節の拍の数（0 は強拍なし）。dotted は付点 4 分音符で数える拍子 */
export const METERS = [
  { id: 'free', name: '強拍なし', beats: 0 }, { id: '2/4', name: '2/4', beats: 2 }, { id: '3/4', name: '3/4', beats: 3 }, { id: '4/4', name: '4/4', beats: 4 }, { id: '5/4', name: '5/4', beats: 5 },
  { id: '6/8', name: '6/8', beats: 2, dotted: true }, { id: '9/8', name: '9/8', beats: 3, dotted: true }, { id: '12/8', name: '12/8', beats: 4, dotted: true },
];
export const meter = id => METERS.find(m => m.id === id) || METERS.find(m => m.id === '4/4');
export const splits = m => m.dotted ? [[1, 'なし'], [3, '8分'], [6, '16分']] : [[1, 'なし'], [2, '8分'], [3, '3連'], [4, '16分']];
export const TEMPO = [30, 250];

/* 拍を数える。set で { bpm, beats, sub } を渡し、run(n) で n 個ぶん進めて、その間に鳴る音を返す。
   設定を変えても止めず、次の拍から使う */
export class Metro {
  constructor(rate) { this.rate = rate; this.cfg = this.next = null; }
  set(cfg) {
    if (cfg && !this.cfg) { this.beat = this.tick = 0; this.left = this.rate * .06; this.cfg = cfg; }
    if (!cfg) this.cfg = null;
    this.next = cfg;
  }
  run(n) {
    const out = [];
    if (!this.cfg) return out;
    for (; this.left < n; this.left += this.rate * 60 / this.cfg.bpm / this.cfg.sub) {
      if (!this.tick && this.next !== this.cfg) { if (this.next.beats !== this.cfg.beats) this.beat = 0; this.cfg = this.next; }
      const { beats, sub } = this.cfg;
      out.push({ i: Math.floor(this.left), beat: this.beat, kind: this.tick ? 'sub' : beats && !this.beat ? 'strong' : 'beat' });
      if (++this.tick >= sub) { this.tick = 0; this.beat = (this.beat + 1) % (beats || 2); } // 強拍なしでは、2 つの印を行き来する
    }
    this.left -= n;
    return out;
  }
}

/* 拍の音（30ms）。倍音の関係にない高さを重ね、楽器の音と取り違えにくくする */
const HIT = { strong: [2350, 1], beat: [1650, .7], sub: [1180, .4] };
export class Click {
  constructor(rate) { this.rate = rate; this.t = this.len = 0; }
  hit(kind) { [this.f, this.a] = HIT[kind]; this.t = 0; this.len = Math.round(this.rate * .03); }
  next() {
    if (this.t >= this.len) return 0;
    const s = this.t / this.rate, w = 2 * Math.PI * this.f * s, end = Math.min(1, (this.len - this.t) / (this.rate * .004));
    this.t++;
    return this.a * Math.min(1, s / .0006) * Math.exp(-s / .007) * end * (.5 * Math.sin(w) + .3 * Math.sin(1.483 * w) + .2 * Math.sin(2.137 * w));
  }
}

/* 基準音。低い音がスマホのスピーカーでも聞こえるように、8 倍音まで入れる。始まりと終わりは 20ms でなめらかにする */
const HARM = Array.from({ length: 8 }, (_, i) => (i + 1) ** -1.3);
export class Tone {
  constructor(rate) { this.rate = rate; this.f = 0; this.on = false; this.env = 0; this.gain = 0; this.want = 0; this.ph = 0; }
  /* f: 周波数、gain: 大きさ（0〜1）。null で止める */
  set(o) {
    this.on = !!o;
    if (!o) return;
    this.f = o.f; this.want = o.gain;
    if (!this.env) this.gain = o.gain;
    this.h = HARM.map((a, i) => o.f * (i + 1) < this.rate * .45 ? a : 0);
    this.norm = .2 / Math.sqrt(this.h.reduce((s, a) => s + a * a / 2, 0)); // 高さによらず、同じ実効値にする
  }
  next() {
    const d = 1 / (this.rate * .02);
    this.env = this.on ? Math.min(1, this.env + d) : Math.max(0, this.env - d);
    if (!this.env) return 0;
    this.gain += (this.want - this.gain) * d;
    this.ph = (this.ph + this.f / this.rate) % 1;
    let s = 0;
    for (let i = 0; i < 8; i++) if (this.h[i]) s += this.h[i] * Math.sin(2 * Math.PI * this.ph * (i + 1));
    return s * this.norm * this.gain * this.env * this.env * (3 - 2 * this.env);
  }
}

if (globalThis.AudioWorkletProcessor) registerProcessor('intone-sound', class extends AudioWorkletProcessor {
  constructor() {
    super();
    this.tone = new Tone(sampleRate); this.metro = new Metro(sampleRate); this.click = new Click(sampleRate); this.vol = 0;
    this.port.onmessage = ({ data }) => {
      if ('tone' in data) this.tone.set(data.tone);
      if ('metro' in data) { this.metro.set(data.metro); this.vol = data.metro?.vol ?? 0; }
    };
  }
  process(_, [[out]]) {
    const L = this.metro.run(out.length); let k = 0;
    for (let i = 0; i < out.length; i++) {
      if (k < L.length && L[k].i === i) { const e = L[k++]; this.click.hit(e.kind); if (e.kind !== 'sub') this.port.postMessage({ beat: e.beat, at: currentTime + i / sampleRate }); }
      out[i] = this.tone.next() + this.click.next() * this.vol * .45;
    }
    return true;
  }
});
