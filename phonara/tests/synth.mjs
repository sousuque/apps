/* テスト用の音。乱数は種から作り、毎回同じ音になる */
export function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export const gauss = r => Math.sqrt(-2 * Math.log(r() || 1e-9)) * Math.cos(2 * Math.PI * r());
export const make = (dur, fs, fn) => Float32Array.from({ length: Math.round(dur * fs) }, (_, i) => fn(i / fs, i));
export const sine = (hz, dur, fs, a = .3) => make(dur, fs, t => a * Math.sin(2 * Math.PI * hz * t));
export const saw = (hz, dur, fs, a = .3) => { const n = Math.floor(fs / 2.2 / hz); return make(dur, fs, t => { let s = 0; for (let k = 1; k <= n; k++) s += Math.sin(2 * Math.PI * hz * k * t) / k; return a * s * .6; }); };
/* 雑音。white 白色 / pink / brown / speech 声に近い形 / hiss 高い音だけ */
export function noise(kind, dur, fs, seed, a = .1) {
  const r = rng(seed), n = Math.round(dur * fs), y = new Float64Array(n); let b = [0, 0, 0], q = 0, p = 0;
  for (let i = 0; i < n; i++) {
    const w = gauss(r);
    if (kind === 'white') y[i] = w;
    else if (kind === 'pink') { b[0] = .99765 * b[0] + w * .099046; b[1] = .963 * b[1] + w * .2965164; b[2] = .57 * b[2] + w * 1.0526913; y[i] = b[0] + b[1] + b[2] + w * .1848; }
    else if (kind === 'brown') y[i] = q = .999 * q + w;
    else if (kind === 'speech') { q = Math.exp(-2 * Math.PI * 500 / fs) * q + w; y[i] = q; }
    else { y[i] = w - p; p = w; }
  }
  const rms = Math.sqrt(y.reduce((s, v) => s + v * v, 0) / n); return Float32Array.from(y, v => Math.max(-1, Math.min(1, v / rms * a)));
}
/* 合成母音。声門の波（Rosenberg 型）を、決めたフォルマントの共鳴に順に通す。f0 は数か、時刻の関数 */
export function vowel(F, f0, dur, fs, { B = [60, 80, 120, 175, 250], a = .3, breath = 0, seed = 1 } = {}) {
  const over = 4, r = rng(seed), hz = typeof f0 === 'function' ? f0 : () => f0, n = Math.round(dur * fs * over), FS = fs * over; let ph = 0, last = 0; let y = new Float64Array(n);
  for (let i = 0; i < n; i++) { ph += hz(i / FS) / FS; ph -= Math.floor(ph); const g = ph < .4 ? .5 * (1 - Math.cos(Math.PI * ph / .4)) : ph < .56 ? Math.cos(Math.PI / 2 * (ph - .4) / .16) : 0; y[i] = g - last + breath * gauss(r) * .02; last = g; }
  const all = [...F]; while (all.length < 5) all.push([0, 0, 2500, 3500, 4500][all.length]);
  all.forEach((f, k) => { const c = -Math.exp(-2 * Math.PI * B[k] / FS), b = 2 * Math.exp(-Math.PI * B[k] / FS) * Math.cos(2 * Math.PI * f / FS), g = 1 - b - c; let p = 0, q = 0; for (let i = 0; i < n; i++) { const v = g * y[i] + b * p + c * q; q = p; p = v; y[i] = v; } });
  /* 間引く前に、折り返す分を落とす */
  const z = new Float32Array(Math.round(dur * fs)), H = 32; let top = 0;
  for (let i = 0; i < z.length; i++) { let s = 0; for (let j = -H; j <= H; j++) { const t = j / over * .9; s += (y[i * over + j] || 0) * (j ? Math.sin(Math.PI * t) / (Math.PI * t) : 1) * (.5 + .5 * Math.cos(Math.PI * j / (H + 1))); } z[i] = s; top = Math.max(top, Math.abs(s)); }
  return z.map((v, i) => v / top * a * Math.min(1, i / fs / .01, (z.length - i) / fs / .01));
}
export const join = (...xs) => { const o = new Float32Array(xs.reduce((s, x) => s + x.length, 0)); let p = 0; for (const x of xs) { o.set(x, p); p += x.length; } return o; };
/* 日本語・英語の母音のおよその値（男声は 5000Hz、女声は 5500Hz を上限にして測る） */
export const MALE = { i: [280, 2250, 2900], e: [450, 1950, 2550], a: [730, 1200, 2500], o: [470, 830, 2450], u: [320, 1250, 2300], æ: [660, 1720, 2410], ɔ: [570, 840, 2410], u2: [300, 870, 2240] };
export const FEMALE = { i: [320, 2750, 3300], e: [500, 2350, 3000], a: [880, 1450, 2800], o: [510, 920, 2750], u: [370, 1500, 2700], æ: [860, 2050, 2850] };
