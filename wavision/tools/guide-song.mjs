// ガイドの練習用の曲（guide-media/song.mp3）を計算で作る。使い方は guide-shots.mjs の先頭を見る
const SR = 48000, TAU = Math.PI * 2, BEAT = 60 / 96, hz = m => 440 * 2 ** ((m - 69) / 12);
/* 96 BPM、16 小節で 40 秒。前の 4 小節（10 秒）は伴奏だけで、5 小節目から旋律が入る */
export function song() {
  const n = Math.round(16 * 4 * BEAT * SR), L = new Float32Array(n), R = new Float32Array(n);
  const add = (t0, m, len, vol, pan, kind) => {
    const s = Math.round(t0 * SR), f = hz(m), N = Math.min(n - s, Math.round(len * SR));
    for (let i = 0; i < N; i++) {
      const t = i / SR, end = Math.min(1, (len - t) / .06), a = TAU * f * t; let v;
      if (kind === 'pluck') v = (Math.sin(a) + .4 * Math.sin(2 * a) * Math.exp(-t * 6) + .2 * Math.sin(3 * a) * Math.exp(-t * 9)) * Math.min(1, t / .004) * Math.exp(-t * 3.4);
      else if (kind === 'bass') v = (Math.sin(a) + .3 * Math.sin(2 * a)) * Math.min(1, t / .01) * Math.exp(-t * 1.6);
      else if (kind === 'lead') { const b = a + .012 * f / 5.2 * Math.sin(TAU * 5.2 * t) * Math.min(1, t * 2); v = (Math.sin(b) + .35 * Math.sin(2 * b) + .18 * Math.sin(3 * b) + .08 * Math.sin(4 * b)) * Math.min(1, t / .03) * (.7 + .3 * Math.exp(-t * 4)); }
      else v = (Math.sin(a) + .2 * Math.sin(2 * a)) * Math.min(1, t / .5);
      v *= vol * end; L[s + i] += v * (1 - pan); R[s + i] += v * (1 + pan);
    }
  };
  const C = [[43, 59, 62, 67, 71], [40, 59, 64, 67, 71], [36, 60, 64, 67, 72], [38, 57, 62, 66, 69]];
  // 旋律は [拍, 高さ, 長さ（拍）]。8 小節で 1 まわり
  const M = [[0, 71, 1.5], [1.5, 74, .5], [2, 79, 2], [4, 78, 1], [5, 76, 1], [6, 71, 2], [8, 72, 1.5], [9.5, 76, .5], [10, 79, 1], [11, 76, 1], [12, 74, 3], [16, 71, 1], [17, 74, 1], [18, 79, 1], [19, 83, 1], [20, 81, 1.5], [21.5, 79, .5], [22, 76, 2], [24, 76, 1], [25, 79, 1], [26, 74, 1], [27, 72, 1], [28, 71, 1], [29, 69, 1], [30, 67, 2]];
  for (let b = 0; b < 16; b++) { const c = C[b % 4], t = b * 4 * BEAT; c.slice(1).forEach((m, i) => add(t, m, 4 * BEAT, .028, (i - 1.5) * .25)); [0, 2].forEach(q => add(t + q * BEAT, c[0], 1.9 * BEAT, .15, 0, 'bass')); [1, 2, 3, 4, 3, 2, 4, 3].forEach((k, i) => add(t + i * BEAT / 2, c[k] + 12, .9, .075, i % 2 ? .4 : -.4, 'pluck')); }
  for (const o of [16, 48]) for (const [q, m, l] of M) if (o + q < 63) add((o + q) * BEAT, m, l * BEAT * .96, .15, 0, 'lead');
  const f = 2 * SR; for (let i = 0; i < f; i++) { const g = i / f; L[n - 1 - i] *= g; R[n - 1 - i] *= g; }
  let pk = 0; for (let i = 0; i < n; i++) pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i])); for (let i = 0; i < n; i++) { L[i] *= .8 / pk; R[i] *= .8 / pk; }
  return [L, R];
}
