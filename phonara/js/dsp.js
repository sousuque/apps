/* 音の計算。画面・Worker・Node のテストで同じものを使う（DOM も音の機能も使わない）
   x は -1〜1 のモノラル、fs は標本化周波数。時刻はすべて秒 */

/* ---------- 高速フーリエ変換（2 のべき） ---------- */
const plans = new Map();
function plan(n) {
  let p = plans.get(n); if (p) return p;
  const cos = new Float64Array(n / 2), sin = new Float64Array(n / 2), rev = new Uint32Array(n), bits = Math.log2(n);
  for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / n); sin[i] = Math.sin(2 * Math.PI * i / n); }
  for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) r |= (i >> b & 1) << (bits - 1 - b); rev[i] = r; }
  plans.set(n, p = { cos, sin, rev }); return p;
}
export function fft(re, im) {
  const n = re.length, { cos, sin, rev } = plan(n);
  for (let i = 0; i < n; i++) { const j = rev[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1, step = n / len;
    for (let a = 0; a < n; a += len) for (let k = 0, w = 0; k < half; k++, w += step) {
      const i = a + k, j = i + half, c = cos[w], s = sin[w], xr = re[j] * c + im[j] * s, xi = im[j] * c - re[j] * s;
      re[j] = re[i] - xr; im[j] = im[i] - xi; re[i] += xr; im[i] += xi;
    }
  }
}
const pow2 = n => { let p = 1; while (p < n) p <<= 1; return p; };

/* ---------- 標本化周波数を変える（窓を掛けた sinc） ---------- */
export function resample(x, from, to) {
  if (from === to) return x;
  const cut = Math.min(1, to / from) * .96, Z = 16, half = Z / cut, R = 256, table = new Float64Array(Z * R + 2);
  for (let i = 0; i <= Z * R; i++) { const t = i / R, w = .5 + .5 * Math.cos(Math.PI * t / Z); table[i] = (t ? Math.sin(Math.PI * t) / (Math.PI * t) : 1) * w; }
  const n = Math.floor(x.length * to / from), y = new Float32Array(n), w = p => { const k = p | 0; return table[k] + (table[k + 1] - table[k]) * (p - k); };
  /* 係数の組は、比の分母の数だけで足りる。先に作っておく */
  const gcd = (a, b) => b ? gcd(b, a % b) : a, q = Number.isInteger(from) && Number.isInteger(to) ? to / gcd(from, to) : Infinity, size = 2 * Math.ceil(half) + 2, sets = [];
  const make = c => { const a = Math.ceil(c - half - 1e-9), k = new Float64Array(size); for (let j = 0; j < size; j++) { const d = Math.abs(a + j - c); if (d < half) k[j] = w(d * cut * R) * cut; } return k; };
  for (let i = 0; i < n; i++) {
    const c = i * from / to, k = q <= 1024 ? sets[i % q] ??= make(c) : make(c), a = Math.ceil(c - half - 1e-9), u = Math.max(0, -a), v = Math.min(size, x.length - a);
    let s = 0; for (let j = u; j < v; j++) s += x[a + j] * k[j]; y[i] = s;
  }
  return y;
}
/* 低い揺れ（空調や机の振動）を取り除く 2 次の高域通過を 2 段 */
function highpass(x, fs, f) {
  let y = Float64Array.from(x);
  for (const q of [.5412, 1.3066]) {
    const w = 2 * Math.PI * f / fs, a = Math.sin(w) / (2 * q), c = Math.cos(w), a0 = 1 + a, b0 = (1 + c) / 2 / a0, b1 = -(1 + c) / a0, a1 = -2 * c / a0, a2 = (1 - a) / a0;
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < y.length; i++) { const v = y[i], o = b0 * v + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = o; y[i] = o; }
  }
  return y;
}
export const frames = (n, fs, hop) => Math.max(1, Math.floor(n / fs / hop + 1e-6) + 1);

/* ---------- 声の高さ（F0） ----------
   窓を掛けた自己相関を窓の自己相関で割り、候補の中から滑らかな道を選ぶ（Boersma 1993 の方法）。
   声がないと判断した所は NaN。floor〜ceil が探す範囲 */
export const VOICED = .5;
export function pitch(x0, fs0, { floor = 75, ceil = 500, hop = .01, count = frames(x0.length, fs0, hop), tick } = {}) {
  const fs = Math.min(fs0, 16000), x = highpass(resample(x0, fs0, fs), fs, Math.min(60, floor * .7));
  const N = Math.round(3 / floor * fs), M = pow2(N * 1.5), L = Math.min(Math.ceil(fs / floor) + 2, N >> 1), lo = Math.max(2, Math.floor(fs / ceil));
  const win = Float64Array.from({ length: N }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * (i + .5) / N)), re = new Float64Array(M), im = new Float64Array(M);
  const auto = () => { fft(re, im); for (let i = 0; i < M; i++) { re[i] = re[i] * re[i] + im[i] * im[i]; im[i] = 0; } fft(re, im); };
  re.set(win); auto(); const D = Math.min(N - 1, L + 32), rw = Float64Array.from({ length: D + 1 }, (_, i) => re[i] / re[0]);
  let top = 0; for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a > top) top = a; }
  const r = new Float64Array(D + 1), F = [], out = new Float32Array(count).fill(NaN);
  /* 自己相関を sinc で補って、山の頂上を求める */
  const at = t => { const c = Math.round(t); if (Math.abs(t - c) < 1e-9) return r[Math.abs(c)]; const a = Math.floor(t), s = Math.sin(Math.PI * (t - a)) / Math.PI; let v = 0; for (let j = Math.max(-D, a - 24); j <= Math.min(D, a + 25); j++) { const d = t - j, k = Math.abs(d) / 26; if (k < 1) v += r[Math.abs(j)] * ((a - j) & 1 ? -s : s) / d * (.5 + .5 * Math.cos(Math.PI * k)); } return v; };
  const top3 = (a, b, c) => { const d = 2 * b - a - c; return d > 0 ? (c - a) / 2 / d : 0; };
  const peak = t => { for (const h of [.3, .05]) t += Math.max(-1, Math.min(1, top3(at(t - h), at(t), at(t + h)))) * h; return [t, at(t)]; };
  for (let f = 0; f < count; f++) {
    if (tick && f % 200 === 0) tick(f / count);
    /* 端では、窓を音の中に収める。はみ出すと、高さを読み違える */
    let s0 = Math.round(f * hop * fs - N / 2); if (x.length > N) s0 = Math.min(x.length - N, Math.max(0, s0));
    let mean = 0, loud = 0;
    for (let i = 0; i < N; i++) mean += (x[s0 + i] || 0) * win[i]; mean /= N / 2;
    re.fill(0); im.fill(0);
    for (let i = 0; i < N; i++) { const v = (x[s0 + i] || 0) - mean, a = Math.abs(v); if (a > loud) loud = a; re[i] = v * win[i]; }
    const C = [{ f: 0, s: VOICED + Math.max(0, 2 - (loud / (top || 1)) / (.03 / (1 + VOICED))) }];
    if (loud > 3e-4) { // これより小さい音（-70dB）は、無音とみなす
      auto(); const p0 = re[0]; for (let i = 0; i <= D; i++) r[i] = re[i] / p0 / rw[i];
      const pk = []; for (let i = lo; i < L; i++) if (r[i] > VOICED / 2 && r[i] >= r[i - 1] && r[i] > r[i + 1]) pk.push(i);
      pk.sort((a, b) => r[b] - r[a]);
      /* おおよその頂上を求め、いちばん高い山とほぼ並ぶものだけを細かく求め直す */
      const c = pk.slice(0, 14).map(i => { const d = top3(r[i - 1], r[i], r[i + 1]); return [i + d, r[i] + (r[i + 1] - r[i - 1]) * d / 4]; }), m = Math.max(...c.map(p => p[1]));
      for (const p of c) { let [t, v] = p[1] > m - .35 ? peak(p[0]) : p; const hz = fs / t; if (hz < floor * .998 || hz > ceil * 1.002) continue; if (v > 1) v = 1 / v; C.push({ f: hz, v, s: v - .01 * Math.log2(floor * t / fs) }); }
    }
    F.push(C);
  }
  /* いちばんよい道を選ぶ。1 オクターブ跳ぶ・声の有無が変わる、に費用をかける */
  const k = .01 / hop; let prev = F[0].map(c => c.s); const back = [];
  for (let f = 1; f < count; f++) {
    const now = [], from = [];
    for (const c of F[f]) {
      let best = -Infinity, bi = 0;
      F[f - 1].forEach((p, i) => { const cost = !p.f && !c.f ? 0 : !p.f || !c.f ? .14 : .35 * Math.abs(Math.log2(p.f / c.f)), v = prev[i] - k * cost; if (v > best) { best = v; bi = i; } });
      now.push(best + c.s); from.push(bi);
    }
    prev = now; back.push(from);
  }
  const sure = new Float32Array(count); let j = prev.indexOf(Math.max(...prev));
  for (let f = count - 1; f >= 0; f--) { const c = F[f][j]; if (c.f) { out[f] = c.f; sure[f] = c.v; } if (f) j = back[f - 1][j]; }
  /* 30 ミリ秒に満たない切れ端は、声とみなさない。65 ミリ秒までは、はっきりした声だけを残す（低い雑音が、短い間だけ声に似ることがある） */
  for (let a = 0; a < count; a++) if (out[a] === out[a]) {
    let b = a, m = 0; while (b < count && out[b] === out[b]) m += sure[b++];
    const d = (b - a) * hop; if (d < .03 - 1e-9 || d < .065 && m / (b - a) < .8) out.fill(NaN, a, b); a = b;
  }
  return out;
}

/* ---------- 強さ（dBFS。振幅 1 の直流を 0 とした実効値） ---------- */
export const SILENT = -120;
export function intensity(x, fs, { hop = .01, count = frames(x.length, fs, hop), len = .04 } = {}) {
  const N = Math.round(len * fs), win = Float64Array.from({ length: N }, (_, i) => Math.sin(Math.PI * (i + .5) / N) ** 2), out = new Float32Array(count);
  for (let f = 0; f < count; f++) {
    const s0 = Math.round(f * hop * fs - N / 2), a = Math.max(0, -s0), b = Math.min(N, x.length - s0); let w = 0, m = 0, e = 0;
    for (let i = a; i < b; i++) { w += win[i]; m += win[i] * x[s0 + i]; } m /= w || 1;
    for (let i = a; i < b; i++) { const v = x[s0 + i] - m; e += win[i] * v * v; }
    out[f] = Math.max(SILENT, 10 * Math.log10(e / (w || 1) + 1e-30));
  }
  return out;
}

/* ---------- フォルマント（LPC・Burg 法） ---------- */
export function burg(x, m, a = new Float64Array(m)) {
  const n = x.length, f = Float64Array.from(x), b = Float64Array.from(x), t = new Float64Array(m); a.fill(0);
  for (let k = 0; k < m; k++) {
    let num = 0, den = 0; for (let i = k + 1; i < n; i++) { num += f[i] * b[i - 1]; den += f[i] * f[i] + b[i - 1] * b[i - 1]; }
    if (!(den > 0)) return null;
    const r = 2 * num / den; t.set(a); a[k] = r; for (let i = 0; i < k; i++) a[i] = t[i] - r * t[k - 1 - i];
    for (let i = n - 1; i > k; i--) { const u = f[i], v = b[i - 1]; f[i] = u - r * v; b[i] = v - r * u; }
  }
  return a; // x[n] ≒ Σ a[i] x[n-1-i]
}
/* 多項式 z^m - a0 z^(m-1) - … の根を、同時に求める（Aberth 法） */
function roots(a, zr, zi) {
  const m = a.length;
  for (let it = 0; it < 60; it++) {
    let move = 0;
    for (let i = 0; i < m; i++) {
      const x = zr[i], y = zi[i]; let pr = 1, pi = 0, dr = 0, di = 0;
      for (let k = 0; k < m; k++) { const nr = dr * x - di * y + pr, ni = dr * y + di * x + pi; dr = nr; di = ni; const qr = pr * x - pi * y - a[k], qi = pr * y + pi * x; pr = qr; pi = qi; }
      let d = dr * dr + di * di || 1e-30; const wr = (pr * dr + pi * di) / d, wi = (pi * dr - pr * di) / d; let sr = 0, si = 0;
      for (let j = 0; j < m; j++) if (j !== i) { const u = x - zr[j], v = y - zi[j], q = u * u + v * v || 1e-30; sr += u / q; si -= v / q; }
      const er = 1 - (wr * sr - wi * si), ei = -(wr * si + wi * sr); d = er * er + ei * ei || 1e-30;
      const hr = (wr * er + wi * ei) / d, hi = (wi * er - wr * ei) / d; zr[i] -= hr; zi[i] -= hi; move = Math.max(move, Math.abs(hr) + Math.abs(hi));
    }
    if (move < 1e-9) break;
  }
}
/* 返すのは { f: [F1, F2, F3], b: [幅…] }。求められない所は NaN
   ceil は探す上限で、その下に 5 つのフォルマントがあると考える */
export function formants(x0, fs0, { ceil = 5500, hop = .01, count = frames(x0.length, fs0, hop), len = .025, num = 5, db, range = 35, tick } = {}) {
  const fs = Math.min(2 * ceil, fs0), x = Float64Array.from(resample(x0, fs0, fs)), m = 2 * num, pre = Math.exp(-2 * Math.PI * 50 / fs), N = Math.round(2 * len * fs);
  for (let i = x.length - 1; i > 0; i--) x[i] -= pre * x[i - 1];
  const e12 = Math.exp(-12), win = Float64Array.from({ length: N }, (_, i) => (Math.exp(-48 * ((i + .5) / N - .5) ** 2) - e12) / (1 - e12));
  const f = [0, 1, 2].map(() => new Float32Array(count).fill(NaN)), b = f.map(v => v.slice()), buf = new Float64Array(N), a = new Float64Array(m), zr = new Float64Array(m), zi = new Float64Array(m);
  const top = db ? db.reduce((p, v) => Math.max(p, v), SILENT) : 0;
  for (let k = 0; k < count; k++) {
    if (tick && k % 200 === 0) tick(k / count);
    if (db && (db[k] < top - range || db[k] < -75)) continue; // 静かな所の値は、意味がない
    const s0 = Math.round(k * hop * fs - N / 2); for (let i = 0; i < N; i++) buf[i] = (x[s0 + i] || 0) * win[i];
    if (!burg(buf, m, a)) continue;
    for (let i = 0; i < m; i++) { const t = 2 * Math.PI * (i + .35) / m; zr[i] = .9 * Math.cos(t); zi[i] = .9 * Math.sin(t); }
    roots(a, zr, zi);
    let c = []; for (let i = 0; i < m; i++) if (zi[i] > 1e-6) { let r = Math.hypot(zr[i], zi[i]); if (r > 1) r = 1 / r; const hz = Math.atan2(zi[i], zr[i]) * fs / 2 / Math.PI; if (hz > 50 && hz < fs / 2 - 50) c.push([hz, -Math.log(r) * fs / Math.PI]); }
    c.sort((p, q) => p[0] - q[0]);
    /* 幅の広すぎる山は、声道の共鳴ではなく全体の傾き。残りが 3 つ以上あるときだけ除く */
    for (let i = 0; i < c.length && c.length > 3;) if (c[i][1] > 700 && c[i][1] > c[i][0] * .5) c.splice(i, 1); else i++;
    for (let i = 0; i < 3 && i < c.length; i++) { f[i][k] = c[i][0]; b[i][k] = c[i][1]; }
  }
  return { f, b };
}

/* ---------- 声紋 ----------
   win は分析幅（秒。広帯域 .005、狭帯域 .03）。ガウス窓なので、実際に使う長さはその 2 倍。
   返すのは w × h の dB（上の行ほど高い周波数）。高い所は 1 オクターブに 6dB 持ち上げる */
export function spectrum(x, fs, { t0, t1, w, h, win = .005, fmax = 5000 }) {
  const N = Math.max(16, Math.round(2 * win * fs)), M = Math.max(1024, pow2(N * 1.4)), e12 = Math.exp(-12), g = new Float64Array(N); let sum = 0;
  for (let i = 0; i < N; i++) { g[i] = (Math.exp(-48 * ((i + .5) / N - .5) ** 2) - e12) / (1 - e12); sum += g[i] * g[i]; }
  const re = new Float64Array(M), im = new Float64Array(M), out = new Float32Array(w * h), dt = (t1 - t0) / w;
  /* 1 列の幅が分析幅より広いときは、1 列の中を何回か測ってならす */
  const sub = Math.min(3, Math.max(1, Math.ceil(dt / win))), P = new Float64Array(M / 2 + 1), Q = new Float64Array(M / 2 + 1);
  const row = Float64Array.from({ length: h }, (_, y) => (h - 1 - y + .5) / h * fmax), lift = row.map(f => 20 * Math.log10(Math.max(f, 30) / 1000));
  const jobs = []; for (let c = 0; c < w; c++) for (let s = 0; s < sub; s++) jobs.push([c, t0 + (c + (s + .5) / sub) * dt]);
  const load = (arr, t) => { const s0 = Math.round(t * fs - N / 2); arr.fill(0); for (let i = 0; i < N; i++) { const v = x[s0 + i]; if (v) arr[i] = v * g[i]; } };
  const put = (c, pw) => { for (let y = 0; y < h; y++) { const k = row[y] / fs * M, i = k | 0, v = i >= M / 2 ? 0 : pw[i] + (pw[i + 1] - pw[i]) * (k - i); out[y * w + c] += v / sub; } };
  /* 実数の 2 組を、1 回の変換でまとめて求める */
  for (let j = 0; j < jobs.length; j += 2) {
    load(re, jobs[j][1]); if (jobs[j + 1]) load(im, jobs[j + 1][1]); else im.fill(0);
    fft(re, im);
    for (let k = 0; k <= M / 2; k++) { const n = (M - k) & (M - 1), a = re[k] + re[n], b = im[k] - im[n], c = im[k] + im[n], d = re[n] - re[k]; P[k] = (a * a + b * b) / 4 / sum / fs; Q[k] = (c * c + d * d) / 4 / sum / fs; }
    put(jobs[j][0], P); if (jobs[j + 1]) put(jobs[j + 1][0], Q);
  }
  for (let y = 0; y < h; y++) for (let c = 0; c < w; c++) { const i = y * w + c; out[i] = 10 * Math.log10(out[i] + 1e-20) + lift[y]; }
  return out;
}
/* 声紋のいちばん濃い所。録音の全体から決めて、見る場所を変えても濃さが変わらないようにする */
export function loudest(x, fs, o) {
  const dur = x.length / fs, w = Math.max(1, Math.min(1500, Math.ceil(dur / .01))), d = spectrum(x, fs, { ...o, t0: 0, t1: dur, w, h: 100 }); let m = -200; for (const v of d) if (v > m) m = v; return m;
}

/* ---------- まとめ ---------- */
export const hopFor = dur => dur <= 60 ? .005 : .01;
export function analyze(x, fs, { floor = 75, ceil = 500, fceil = 5500 } = {}, tick = () => { }) {
  const hop = hopFor(x.length / fs), count = frames(x.length, fs, hop), db = intensity(x, fs, { hop, count });
  tick(.05); const f0 = pitch(x, fs, { floor, ceil, hop, count, tick: p => tick(.05 + p * .6) }), { f, b } = formants(x, fs, { ceil: fceil, hop, count, db, tick: p => tick(.65 + p * .35) });
  tick(1); return { hop, count, f0, db, f1: f[0], f2: f[1], f3: f[2], b1: b[0], b2: b[1], b3: b[2] };
}
/* 時刻 t の値。となりの枠との間をならす。どちらかがなければ、近いほうを使う */
export function sample(tr, key, t) {
  const v = tr[key], p = t / tr.hop, i = Math.min(tr.count - 1, Math.max(0, Math.floor(p))), j = Math.min(tr.count - 1, i + 1), k = Math.min(1, Math.max(0, p - i)), a = v[i], b = v[j];
  if (a === a && b === b && !(key === 'f0' && Math.abs(Math.log2(a / b)) > .3)) return a + (b - a) * k;
  const n = k < .5 ? a : b; return n === n ? n : NaN;
}
/* 範囲の平均。強さはエネルギーで、ほかは値のある枠だけで平均する */
export function stats(tr, t0, t1) {
  let a = Math.ceil(t0 / tr.hop - 1e-6), b = Math.floor(t1 / tr.hop + 1e-6); if (b < a) a = b = Math.round((t0 + t1) / 2 / tr.hop); a = Math.max(0, a); b = Math.min(tr.count - 1, b);
  const o = { dur: t1 - t0 };
  for (const k of ['f0', 'f1', 'f2', 'f3']) { let s = 0, n = 0, lo = Infinity, hi = -Infinity; for (let i = a; i <= b; i++) { const v = tr[k][i]; if (v === v) { s += v; n++; if (v < lo) lo = v; if (v > hi) hi = v; } } o[k] = n ? s / n : NaN; if (k === 'f0') { o.lo = n ? lo : NaN; o.hi = n ? hi : NaN; o.voiced = n / Math.max(1, b - a + 1); } }
  let e = 0, n = 0; for (let i = a; i <= b; i++) { e += 10 ** (tr.db[i] / 10); n++; } o.db = n ? 10 * Math.log10(e / n) : NaN;
  return o;
}
/* 波形を描くための、区切りごとの最小と最大 */
export const BLOCK = 128;
export function peaks(x) {
  const n = Math.ceil(x.length / BLOCK), p = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { let lo = Infinity, hi = -Infinity; for (let j = i * BLOCK, e = Math.min(x.length, j + BLOCK); j < e; j++) { const v = x[j]; if (v < lo) lo = v; if (v > hi) hi = v; } p[2 * i] = lo; p[2 * i + 1] = hi; }
  return p;
}
