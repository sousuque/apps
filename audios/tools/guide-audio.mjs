// ガイドの練習用の音（guide-audio/）を計算で作る。使い方は guide-shots.mjs の先頭を見る
const SR = 48000, TAU = Math.PI * 2;
// 毎回同じ音になるように、乱数は種から作る
const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 2 ** 31 - 1; };
const reson = (f, bw) => { const r = Math.exp(-Math.PI * bw / SR), c = 2 * r * Math.cos(TAU * f / SR), g = 1 - r; let a = 0, b = 0; return (x, nf) => { const k = nf ? 2 * r * Math.cos(TAU * nf / SR) : c, y = g * x + k * a - r * r * b; b = a; a = y; return y; }; };
const VOWEL = { a: [760, 1250, 2700], i: [300, 2250, 3000], u: [350, 1300, 2300], e: [500, 1850, 2550], o: [480, 850, 2500] };

/* 人の声に似せた音。4 つの文と、10.9 秒の物音。3 つ目の文は小さい。全体に「サー」という雑音が入る */
export const LINES = [[2, 'aoiueaoiaeouiaueoa', 1], [6.3, 'iaoeuaiooeauieao', 1], [12.2, 'oaieuoaeiuaoea', .3], [15.8, 'ueaoiaueoiaeouao', 1]], BUMP = 10.9, VOICE_LEN = 21;
export function voice() {
  const n = VOICE_LEN * SR, x = new Float32Array(n), rnd = rng(7);
  for (const [at, text, vol] of LINES) {
    const m = .19, len = text.length * m, N = Math.round(len * SR), F = [90, 110, 160].map((bw, i) => reson(VOWEL.a[i], bw)); let ph = 0, lp = 0; const cur = [...VOWEL[text[0]]];
    for (let i = 0; i < N; i++) {
      const t = i / SR, k = Math.min(text.length - 1, Math.floor(t / m)), u = t / m - k, to = VOWEL[text[k]]; for (let j = 0; j < 3; j++) cur[j] += (to[j] - cur[j]) * .0009;
      const f0 = 138 - 34 * t / len + 14 * Math.sin(TAU * (t * .9 + at)) + 2 * Math.sin(TAU * 5.3 * t); ph = (ph + f0 / SR) % 1;
      const src = (ph < .6 ? Math.sin(Math.PI * ph / .6) ** 2 : 0) - .3 + rnd() * .03, d = src - lp; lp = src;
      // 3 音に 1 つは、息の音で区切って子音らしくする
      const cons = k % 3 === 1 && u < .28, y = cons ? rnd() * .012 : d, env = Math.min(1, t / .04, (len - t) / .12) * (cons ? .5 : .55 + .45 * Math.sin(Math.PI * Math.min(1, u * 1.1)));
      x[Math.round(at * SR) + i] += (F[0](y, cur[0]) * 1 + F[1](y, cur[1]) * .9 + F[2](y, cur[2]) * .7) * env * vol;
    }
  }
  let pk = 0; for (const v of x) pk = Math.max(pk, Math.abs(v)); for (let i = 0; i < n; i++) x[i] *= .42 / pk;
  const b = Math.round(BUMP * SR); for (let i = 0; i < SR * .35; i++) { const t = i / SR; x[b + i] += (Math.sin(TAU * (85 - 60 * t) * t) * .75 + rnd() * .25 * Math.exp(-t * 60)) * Math.exp(-t * 13); }
  let h = 0; for (let i = 0; i < n; i++) { h += (rnd() - h) * .5; x[i] = Math.max(-.95, Math.min(.95, x[i] + h * .011)); }
  return [x];
}

/* 静かな BGM。96 BPM、12 小節で 30 秒 */
export function bgm() {
  const beat = 60 / 96, bars = 12, n = Math.round(bars * 4 * beat * SR), L = new Float32Array(n), R = new Float32Array(n), hz = m => 440 * 2 ** ((m - 69) / 12);
  const add = (t0, m, len, vol, pan, pluck) => { const s = Math.round(t0 * SR), f = hz(m), N = Math.min(n - s, Math.round(len * SR)); for (let i = 0; i < N; i++) { const t = i / SR, e = pluck ? Math.min(1, t / .005) * Math.exp(-t * 3.2) * Math.min(1, (len - t) / .05) : Math.min(1, t / .5, (len - t) / .5), a = TAU * f * t, v = (Math.sin(a) + (pluck ? .35 : .22) * Math.sin(2 * a) * (pluck ? Math.exp(-t * 5) : 1) + .08 * Math.sin(3 * a)) * e * vol; L[s + i] += v * (1 - pan); R[s + i] += v * (1 + pan); } };
  const C = [[48, 60, 64, 67, 71], [45, 57, 60, 64, 67], [41, 57, 60, 65, 69], [43, 59, 62, 65, 67]];
  for (let b = 0; b < bars; b++) { const c = C[b % 4], t = b * 4 * beat; c.forEach((m, i) => add(t, m, 4 * beat, i ? .045 : .11, (i - 2) * .15)); [1, 2, 3, 4, 3, 2, 4, 3].forEach((k, i) => add(t + i * beat / 2, c[k] + 12, 1.1, .1, i % 2 ? .35 : -.35, true)); }
  return [L, R];
}
