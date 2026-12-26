/* =========================================================
   Intone の計算。画面にも音の機能にも触れない。
   画面（index.html）・AudioWorklet（capture.js）・Worker（pitch.js）・テストが同じものを読む。
   値の決め方は SPEC.md の §5 にある。
   ========================================================= */

/* ---------- 楽器と音名 ----------
   diff は記譜音から実音への半音の数。lo・hi は実音の音域、ref は基準音の初め（記譜音）、
   from・to はくせ診断の初めの範囲（記譜音）。番号は A4 = 69 */
export const INSTRUMENTS = [
  { id: 'flute', name: 'フルート', key: 'C', diff: 0, lo: 59, hi: 98, from: 60, to: 96, ref: 70 },
  { id: 'oboe', name: 'オーボエ', key: 'C', diff: 0, lo: 58, hi: 91, from: 58, to: 89, ref: 70 },
  { id: 'bassoon', name: 'ファゴット', key: 'C', diff: 0, lo: 34, hi: 75, from: 34, to: 70, ref: 46 },
  { id: 'clarinet', name: 'クラリネット', key: 'B♭', diff: -2, lo: 50, hi: 94, from: 52, to: 91, ref: 72 },
  { id: 'bcl', name: 'バスクラリネット（ト音記号）', key: 'B♭', diff: -14, lo: 34, hi: 75, from: 51, to: 84, ref: 72 },
  { id: 'ssax', name: 'ソプラノサックス', key: 'B♭', diff: -2, lo: 56, hi: 88, from: 58, to: 90, ref: 72 },
  { id: 'asax', name: 'アルトサックス', key: 'E♭', diff: -9, lo: 49, hi: 81, from: 58, to: 90, ref: 79 },
  { id: 'tsax', name: 'テナーサックス', key: 'B♭', diff: -14, lo: 44, hi: 76, from: 58, to: 90, ref: 72 },
  { id: 'bsax', name: 'バリトンサックス', key: 'E♭', diff: -21, lo: 36, hi: 69, from: 57, to: 90, ref: 79 },
  { id: 'trumpet', name: 'トランペット', key: 'B♭', diff: -2, lo: 52, hi: 84, from: 54, to: 84, ref: 72 },
  { id: 'horn', name: 'ホルン', key: 'F', diff: -7, lo: 34, hi: 77, from: 55, to: 81, ref: 65 },
  { id: 'trombone', name: 'トロンボーン', key: 'C', diff: 0, lo: 40, hi: 77, from: 40, to: 70, ref: 58 },
  { id: 'euph', name: 'ユーフォニアム（ヘ音記号）', key: 'C', diff: 0, lo: 40, hi: 77, from: 40, to: 70, ref: 58 },
  { id: 'tuba', name: 'テューバ', key: 'C', diff: 0, lo: 26, hi: 65, from: 29, to: 58, ref: 46 },
  { id: 'other', name: 'その他（実音のまま）', key: 'C', diff: 0, lo: 36, hi: 96, from: 60, to: 72, ref: 70 },
];
export const instrument = id => INSTRUMENTS.find(i => i.id === id) || INSTRUMENTS.find(i => i.id === 'tsax');

const NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
export const pitchName = m => NAMES[((m % 12) + 12) % 12]; // オクターブの数字なし
export const noteName = m => pitchName(m) + (Math.floor(m / 12) - 1);
export const toConcert = (written, ins) => written + ins.diff;
export const toWritten = (concert, ins) => concert - ins.diff;

/* ---------- 高さとずれ ---------- */
export const cents = (a, b) => 1200 * Math.log2(a / b);
const just = (r, semi) => cents(r, 1) - 100 * semi;
/* 和音の中の目標。平均律との差（セント） */
export const TARGETS = [
  { id: 'equal', name: '平均律', t: 0, semi: 0 },
  { id: 'root', name: '根音', t: 0, semi: 0 },
  { id: 'm3', name: '短3度', t: just(6 / 5, 3), semi: 3 },
  { id: 'M3', name: '長3度', t: just(5 / 4, 4), semi: 4 },
  { id: 'P5', name: '完全5度', t: just(3 / 2, 7), semi: 7 },
];
export const freqOf = (m, a4, t = 0) => a4 * 2 ** ((m - 69) / 12 + t / 1200);
/* 周波数 → いちばん近い目標の音（実音の番号 m）と、そこからのずれ。t を引いてから決めるので、ずれは ±50 に収まる */
export function measure(f, a4, t = 0) {
  const p = 69 + 12 * Math.log2(f / a4), m = Math.round(p - t / 100);
  return { m, cents: 100 * (p - m) - t, target: freqOf(m, a4, t) };
}

/* ---------- 統計 ---------- */
export function quantile(list, q) {
  if (!list.length) return NaN;
  const a = Float64Array.from(list).sort(), x = (a.length - 1) * q, i = Math.floor(x);
  return a[i] + (x > i ? (a[i + 1] - a[i]) * (x - i) : 0);
}
export const median = list => quantile(list, .5);
export function sd(list) {
  let s = 0, q = 0;
  for (const v of list) s += v;
  s /= list.length;
  for (const v of list) q += (v - s) ** 2;
  return Math.sqrt(q / list.length);
}
/* 等しい間隔の値に直線を当てはめ、始めから終わりまでの変化を返す */
export function drift(list) {
  const n = list.length, c = (n - 1) / 2;
  let xy = 0, xx = 0;
  for (let i = 0; i < n; i++) { xy += (i - c) * list[i]; xx += (i - c) ** 2; }
  return xx ? xy / xx * (n - 1) : 0;
}
/* 安定度（仮の式）。sp は音程の揺れ（セント）、sv は音量の揺れ（dB） */
export const stability = (sp, sv) => Math.round(.6 * Math.max(0, 100 - 5 * sp) + .4 * Math.max(0, 100 - 16 * sv));

/* ---------- 検出の設定 ---------- */
export const HOP = .02;        // 1 回の間隔（秒）
const W = 1024;                // 比べる長さ
const KEEP = .97;              // いちばん高い山の何倍までを候補にするか。.9 では偶数倍音の強い音を 1 オクターブ高く読む
const TOP = freqOf(100, 440);  // 探す上限（E7）
const CUT = 6000;              // 低域通過。高い音の山がなめらかになり、山の頂点を正しく求められる

/* 楽器とサンプルレートから、間引きと探す範囲を決める。
   もとの基準は 48kHz。96kHz などの機器では、その分だけ多く間引く */
export function plan(ins, rate) {
  const low = freqOf(ins.hi + 2, 440) <= 1000, D = Math.max(1, Math.round(rate / (low ? 24000 : 48000))), sr = rate / D;
  const tmax = Math.ceil(sr / freqOf(ins.lo - 2, 440)) + 2;
  const tmin = Math.max(2, Math.floor(sr / Math.min(freqOf(ins.hi + 12, 440), TOP)) - 1);
  return { D, sr, tmin, tmax, need: W + tmax + 2, hop: Math.round(sr * HOP) };
}

/* 6kHz の低域通過と間引き。続けて届く音を少しずつ渡す */
export class LowPass {
  constructor(rate, D) {
    const N = 64 * Math.max(1, Math.round(rate / 48000)) + 1, h = this.h = new Float64Array(N), fc = Math.min(CUT / rate, .45);
    let s = 0;
    for (let i = 0; i < N; i++) {
      const t = i - (N - 1) / 2, a = 2 * Math.PI * i / (N - 1);
      s += h[i] = (t ? Math.sin(2 * Math.PI * fc * t) / (Math.PI * t) : 2 * fc) * (.42 - .5 * Math.cos(a) + .08 * Math.cos(2 * a));
    }
    for (let i = 0; i < N; i++) h[i] /= s;
    this.D = D; this.at = 0; this.wait = 0;
    this.ring = new Float64Array(N * 2); // 同じ値を 2 か所に書き、つながった N 個をいつでも読めるようにする
  }
  /* x を通し、出てきた分を out の o 番目から書く。書いた数を返す */
  run(x, out, o = 0) {
    const { h, ring, D } = this, N = h.length;
    let n = 0;
    for (let i = 0; i < x.length; i++) {
      ring[this.at] = ring[this.at + N] = x[i];
      this.at = (this.at + 1) % N;
      if (++this.wait < D) continue;
      this.wait = 0;
      let s = 0;
      for (let k = 0, p = this.at; k < N; k++, p++) s += h[k] * ring[p];
      out[o + n++] = s;
    }
    return n;
  }
}

/* 1 回分の検出（MPM）。x の後ろの need 個を使う。戻り値は { f: 周波数, c: 確かさ }。見つからなければ f は 0 */
export function detect(x, pl) {
  const { tmin, tmax, sr } = pl, o = x.length - pl.need, n = detect.n?.length === tmax + 2 ? detect.n : (detect.n = new Float64Array(tmax + 2));
  let e0 = 0;
  for (let i = 0; i < W; i++) e0 += x[o + i] * x[o + i];
  let e1 = e0;
  if (!(e0 > 0)) return { f: 0, c: 0 };
  for (let t = 0; t <= tmax + 1; t++) {
    let r = 0;
    for (let i = o, e = o + W; i < e; i++) r += x[i] * x[i + t];
    n[t] = 2 * r / (e0 + e1);
    const a = x[o + W + t], b = x[o + t];
    e1 += a * a - b * b;
  }
  // 0 を上に越えてから下がるまでを 1 つの山とし、それぞれの頂点を放物線で求める
  const P = [];
  let t = 1, top = 0;
  while (t < tmax && n[t] > 0) t++;
  while (t <= tmax) {
    while (t <= tmax && n[t] <= 0) t++;
    let b = -1, v = 0;
    for (; t <= tmax && n[t] > 0; t++) if (n[t] > v && n[t] >= n[t - 1] && n[t] >= n[t + 1]) { v = n[t]; b = t; }
    if (b < tmin) continue;
    const l = n[b - 1], c = n[b], r = n[b + 1], q = l - 2 * c + r, d = q ? .5 * (l - r) / q : 0, y = c - .25 * (l - r) * d;
    P.push({ t: b + d, v: y });
    if (y > top) top = y;
  }
  const first = P.find(p => p.v >= KEEP * top);
  if (!first) return { f: 0, c: 0 };
  // もっと短い周期の山を退けて長い周期を選んだとき、その得が残りのずれ（1 − top）の 3 倍に満たなければ、どちらとも決められない。
  // まわりの楽器の音が混ざると、偶然 2 倍・3 倍の周期のほうがよく合うことがある（得は 1〜2 倍）。
  // 偶数倍音の強い音で長い周期が正しいときは、得が 10 倍以上ある
  if (P[0] !== first && P.some(p => p.t < first.t && top - p.v < 3 * (1 - top))) return { f: 0, c: 0 };
  // 周期の 2 倍、3 倍…の山で細かく直す
  let T = first.t;
  for (let k = 2; k * T <= tmax; k++) {
    let best = null;
    for (const p of P) if (Math.abs(p.t - k * T) < Math.max(1.5, .06 * T) && (!best || p.v > best.v)) best = p;
    if (!best || best.v < .8 * first.v) break;
    T = best.t / k;
  }
  return { f: sr / T, c: Math.min(1, first.v) };
}

/* 大きさ（dBFS）。検出に使うのと同じ長さで測る */
export function level(x, pl) {
  let s = 0;
  for (let i = x.length - pl.need; i < x.length; i++) s += x[i] * x[i];
  return s > 0 ? Math.max(-120, 10 * Math.log10(s / pl.need)) : -120;
}

/* ---------- 値を出すかどうか ----------
   1 回ごとの結果をつなぎ、確かなときだけ値を出す。
   state: 'quiet' 音がない / 'seek' 音はあるが決まらない / 'on' 値がある */
export const SURE = .95;       // これより低い確かさは使わない
const SPAN = 15, ENOUGH = 5;   // 0.3 秒分の回数と、その中に必要な数
export class Tracker {
  constructor() { this.reset(); }
  reset() { this.past = []; this.run = 0; this.last = 0; this.f = 0; this.gone = SPAN; }
  push({ f, c }, loud) {
    const ok = loud && f > 0 && c >= SURE;
    if (ok) {
      this.run = this.last && Math.abs(cents(f, this.last)) < 50 ? this.run + 1 : 1;
      // 新しい音に移ったら、前の音の分は捨てる
      if (this.run === 3 && this.f && Math.abs(cents(f, this.f)) > 50) this.past = this.past.slice(-2);
      this.last = f;
    } else { this.run = 0; this.last = 0; }
    this.past.push(ok ? f : 0);
    if (this.past.length > SPAN) this.past.shift();
    const good = this.past.filter(Boolean);
    if (this.run >= 3 && good.length >= ENOUGH) { this.f = median(good); this.gone = 0; return { state: 'on', f: this.f }; }
    if (this.f && ++this.gone < SPAN) return { state: 'on', f: this.f, held: true }; // タンギングなどの短い途切れ
    this.f = 0;
    return { state: loud ? 'seek' : 'quiet', f: 0 };
  }
}
