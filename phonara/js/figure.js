/* 図を描く。画面と PNG は CanvasPen、SVG は SvgPen を通して、同じ手順で描く */
export const THEME = {
  dark: { bg: '#141619', ink: '#e4e6e9', mute: '#979da6', line: '#363a41', acc: '#8ec5d3', f0: '#63b8ff', int: '#f0c04c', fm: '#ff8f85', wave: '#9fb6bd', lo: [20, 22, 25], hi: [246, 248, 250] },
  light: { bg: '#ecedef', ink: '#16181d', mute: '#5c626b', line: '#c5c9cf', acc: '#1f4d5c', f0: '#0b5cad', int: '#80600a', fm: '#b3261e', wave: '#4a6872', lo: [236, 237, 239], hi: [10, 11, 13] },
  print: { bg: '#ffffff', ink: '#111317', mute: '#50555d', line: '#b9bdc4', acc: '#1f4d5c', f0: '#0b5cad', int: '#80600a', fm: '#c0211a', wave: '#3c4a50', lo: [255, 255, 255], hi: [0, 0, 0] },
};
/* 比べる発音の色と形。色が見分けにくくても、形で分かる */
export const GROUP = { dark: ['#63b8ff', '#ff9d7a', '#7ed6a4', '#d6a8ff', '#f0c04c', '#f28bb5'], print: ['#0b5cad', '#b84310', '#1c7a46', '#7a3fb0', '#80600a', '#a82565'] };
const IPA = '"Phonara IPA","Noto Serif","Charis SIL","Doulos SIL","Segoe UI","Hiragino Sans","BIZ UDPGothic","Yu Gothic",serif', UI = '"Hiragino Sans","BIZ UDPGothic","Noto Sans JP","Yu Gothic","Segoe UI",sans-serif';

export class CanvasPen {
  constructor(c) { this.c = c; }
  rect(x, y, w, h, fill) { this.c.fillStyle = fill; this.c.fillRect(x, y, w, h); }
  /* paths は [x, y, x, y…] の組の並び。どれも同じ線で引く */
  lines(paths, color, w = 1, dash) { const c = this.c; c.beginPath(); for (const p of paths) { c.moveTo(p[0], p[1]); if (p.length === 2) c.lineTo(p[0] + .01, p[1]); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); } c.strokeStyle = color; c.lineWidth = w; c.lineCap = dash ? 'butt' : 'round'; c.lineJoin = 'round'; c.setLineDash(dash || []); c.stroke(); c.setLineDash([]); }
  area(p, fill) { const c = this.c; c.beginPath(); c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.closePath(); c.fillStyle = fill; c.fill(); }
  text(s, x, y, { size = 11, fill, align = 'left', base = 'middle', ipa } = {}) { const c = this.c; c.font = `${size}px ${ipa ? IPA : UI}`; c.fillStyle = fill; c.textAlign = align; c.textBaseline = base === 'middle' ? 'alphabetic' : base; c.fillText(s, x, base === 'middle' ? y + size * .36 : y); }
  image(img, x, y, w, h) { this.c.imageSmoothingEnabled = true; this.c.drawImage(img.canvas, x, y, w, h); }
  clip(x, y, w, h, fn) { const c = this.c; c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); fn(); c.restore(); }
}
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
const n2 = v => String(Math.round(v * 100) / 100);
export class SvgPen {
  constructor(w, h, id = 'c') { this.o = []; this.w = w; this.h = h; this.id = id; this.n = 0; }
  rect(x, y, w, h, fill) { this.o.push(`<rect x="${n2(x)}" y="${n2(y)}" width="${n2(w)}" height="${n2(h)}" fill="${fill}"/>`); }
  lines(paths, color, w = 1, dash) { if (!paths.length) return; const d = paths.map(p => { let s = `M${n2(p[0])} ${n2(p[1])}`; if (p.length === 2) return s + 'h.01'; for (let i = 2; i < p.length; i += 2) s += `L${n2(p[i])} ${n2(p[i + 1])}`; return s; }).join(''); this.o.push(`<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="${dash ? 'butt' : 'round'}" stroke-linejoin="round"${dash ? ` stroke-dasharray="${dash.join(' ')}"` : ''}/>`); }
  area(p, fill) { let s = `M${n2(p[0])} ${n2(p[1])}`; for (let i = 2; i < p.length; i += 2) s += `L${n2(p[i])} ${n2(p[i + 1])}`; this.o.push(`<path d="${s}Z" fill="${fill}"/>`); }
  text(s, x, y, { size = 11, fill, align = 'left', base = 'middle', ipa } = {}) { this.o.push(`<text x="${n2(x)}" y="${n2(base === 'middle' ? y + size * .36 : y)}" font-family="${esc((ipa ? IPA : UI).replace(/"/g, "'"))}" font-size="${size}" fill="${fill}" text-anchor="${{ left: 'start', center: 'middle', right: 'end' }[align]}" xml:space="preserve">${esc(s)}</text>`); }
  image(img, x, y, w, h) { this.o.push(`<image x="${n2(x)}" y="${n2(y)}" width="${n2(w)}" height="${n2(h)}" preserveAspectRatio="none" href="${img.canvas.toDataURL('image/png')}"/>`); }
  clip(x, y, w, h, fn) { const id = this.id + ++this.n; this.o.push(`<clipPath id="${id}"><rect x="${n2(x)}" y="${n2(y)}" width="${n2(w)}" height="${n2(h)}"/></clipPath><g clip-path="url(#${id})">`); fn(); this.o.push('</g>'); }
  toString(label = '') { return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n2(this.w)} ${n2(this.h)}" width="${n2(this.w)}" height="${n2(this.h)}" role="img" aria-label="${esc(label)}">${this.o.join('')}</svg>`; }
}
/* 0〜255 の濃さを、テーマの色の画像にする */
export function tint(o, px, th) {
  const canvas = document.createElement('canvas'); canvas.width = o.w; canvas.height = o.h; const c = canvas.getContext('2d'), im = c.createImageData(o.w, o.h), d = new Uint32Array(im.data.buffer);
  const lut = Uint32Array.from({ length: 256 }, (_, i) => { const [r, g, b] = [0, 1, 2].map(k => Math.round(th.lo[k] + (th.hi[k] - th.lo[k]) * i / 255)); return 255 << 24 | b << 16 | g << 8 | r; });
  for (let i = 0; i < px.length; i++) d[i] = lut[px[i]]; c.putImageData(im, 0, 0); return { ...o, canvas, px };
}
export const nice = (span, n) => { const s = span / n, p = 10 ** Math.floor(Math.log10(s)), m = s / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p; };

export const TH = 30;
export function layout(W, H, { tiers = 0 } = {}) {
  const x = W < 560 ? 40 : 46, w = Math.max(10, W - 2 * x), th = tiers * TH, axis = 20, wave = Math.max(24, Math.min(90, (H - th) * .17)), sy = 6 + wave + 5, sh = Math.max(20, H - sy - axis - th - (th ? 4 : 0));
  return { W, H, x, w, wave: { y: 6, h: wave }, spec: { y: sy, h: sh }, tier: { y: sy + sh + 4, h: TH, n: tiers }, axis: { y: H - axis } };
}
export const timeX = (g, v, t) => g.x + (t - v.t0) / (v.t1 - v.t0) * g.w, xTime = (g, v, x) => v.t0 + (x - g.x) / g.w * (v.t1 - v.t0);
/* 強さの線の上の端（dBFS）。下の端は 60 低い所 */
export const DB = 60, dbTop = tr => tr.top ??= Math.min(5, Math.ceil(tr.db.reduce((a, b) => Math.max(a, b), -120) / 5) * 5 + 5);

/* s: { x, fs, dur, pk, tr, tiers, img }  o: { th, layers: { f0, db, fm }, tiers, set: { floor, ceil, fmax }, act: [層, 区間] } */
export function drawFigure(pen, g, v, s, o) {
  const { th, set } = o, X = t => timeX(g, v, t), { x: L, w: PW } = g, R = L + PW, S = g.spec, span = v.t1 - v.t0;
  pen.rect(0, 0, g.W, g.H, th.bg);
  /* 波形 */
  const wy = g.wave.y + g.wave.h / 2, amp = s.amp ??= Math.max(.02, s.pk.reduce((m, p) => Math.max(m, Math.abs(p)), 0)), k = g.wave.h / 2 / amp;
  pen.lines([[L, wy, R, wy]], th.line, 1);
  pen.clip(L, g.wave.y, PW, g.wave.h, () => {
    const per = span * s.fs / PW, a = Math.max(0, v.t0), b = Math.min(s.dur, v.t1); if (b <= a) return;
    if (per < 4) { const p = []; for (let i = Math.floor(a * s.fs), e = Math.min(s.x.length - 1, Math.ceil(b * s.fs)); i <= e; i++) p.push(X(i / s.fs), wy - s.x[i] * k); if (p.length > 2) pen.lines([p], th.wave, 1.2); return; }
    const up = [], dn = [], x0 = Math.floor(X(a)), x1 = Math.ceil(X(b)), B = 128;
    for (let x = x0; x < x1; x++) {
      const i0 = Math.max(0, Math.floor(xTime(g, v, x) * s.fs)), i1 = Math.min(s.x.length, Math.ceil(xTime(g, v, x + 1) * s.fs)); let lo = 0, hi = 0;
      if (per > B * 2) for (let j = Math.floor(i0 / B); j < Math.ceil(i1 / B) && 2 * j < s.pk.length; j++) { lo = Math.min(lo, s.pk[2 * j]); hi = Math.max(hi, s.pk[2 * j + 1]); } else for (let j = i0; j < i1; j++) { const q = s.x[j]; if (q < lo) lo = q; if (q > hi) hi = q; }
      up.push(x, wy - hi * k - .4); dn.push(wy - lo * k + .4, x);
    }
    pen.area([...up, ...dn.reverse()], th.wave);
  });
  /* 声紋 */
  pen.clip(L, S.y, PW, S.h, () => {
    pen.rect(L, S.y, PW, S.h, `rgb(${th.lo})`);
    if (s.img && s.img.fmax === set.fmax) { const a = X(s.img.t0), b = X(s.img.t1); pen.image(s.img, a, S.y, b - a, S.h); }
    const tr = s.tr; if (!tr) return;
    const i0 = Math.max(0, Math.floor(v.t0 / tr.hop) - 1), i1 = Math.min(tr.count - 1, Math.ceil(v.t1 / tr.hop) + 1), run = (key, Y) => { const out = []; let p = null; for (let i = i0; i <= i1; i++) { const q = tr[key][i]; if (q !== q) { p = null; continue; } if (!p) out.push(p = []); p.push(X(i * tr.hop), Y(q)); } return out; };
    const FY = f => S.y + S.h * (1 - f / set.fmax);
    if (o.layers.fm) { const step = Math.max(1, Math.ceil(2.6 / (tr.hop / span * PW))), dots = []; for (const key of ['f1', 'f2', 'f3']) for (let i = i0 - i0 % step; i <= i1; i += step) { const q = tr[key][i]; if (q < set.fmax) dots.push([X(i * tr.hop), FY(q)]); } pen.lines(dots, th.bg, 5); pen.lines(dots, th.fm, 3.2); }
    if (o.layers.db) { const top = dbTop(tr), p = run('db', d => S.y + S.h * Math.min(1, (top - d) / DB)); pen.lines(p, th.bg, 3.4); pen.lines(p, th.int, 1.5, [6, 3]); }
    if (o.layers.f0) { const p = run('f0', f => S.y + S.h * (1 - (f - set.floor) / (set.ceil - set.floor))); pen.lines(p, th.bg, 5); pen.lines(p, th.f0, 2.6); }
  });
  /* 目盛り。左は声紋の周波数、右は F0 */
  const fs = nice(set.fmax, Math.max(2, S.h / 38)), tick = [];
  for (let f = 0; f <= set.fmax + 1; f += fs) { const y = S.y + S.h * (1 - f / set.fmax); tick.push([L - 4, y, L, y]); pen.text(f, L - 7, Math.min(S.y + S.h - 4, Math.max(S.y + 5, y)), { fill: th.mute, align: 'right', size: 10 }); }
  if (o.layers.f0) { const q = nice(set.ceil - set.floor, Math.max(2, S.h / 38)); for (let f = Math.ceil(set.floor / q) * q; f <= set.ceil; f += q) { const y = S.y + S.h * (1 - (f - set.floor) / (set.ceil - set.floor)); tick.push([R, y, R + 4, y]); pen.text(f, R + 7, Math.min(S.y + S.h - 4, Math.max(S.y + 5, y)), { fill: th.f0, size: 10 }); } }
  pen.text('Hz', L - 7, S.y - 6, { fill: th.mute, align: 'right', size: 10 }); if (o.layers.f0) pen.text('F0', R + 7, S.y - 6, { fill: th.f0, size: 10 });
  /* 層 */
  if (g.tier.n) s.tiers.forEach((t, r) => {
    const y = g.tier.y + r * TH, e = [0, ...t.b, s.dur], seps = []; pen.lines([[L, y, R, y]], th.line, 1); pen.text(['文', '語', '音'][r], L - 7, y + TH / 2, { fill: o.act?.[0] === r ? th.acc : th.mute, align: 'right', size: 12 });
    pen.clip(L, y, PW, TH, () => { t.l.forEach((label, i) => {
      const a = X(e[i]), b = X(e[i + 1]); if (b < L || a > R) return; if (i && a >= L) seps.push([a, y, a, y + TH]);
      if (o.act?.[0] === r && o.act[1] === i) pen.rect(Math.max(a, L), y + 1, Math.min(b, R) - Math.max(a, L), TH - 1, th.acc + '33');
      if (label) { const l = Math.max(a, L), w = Math.min(b, R) - l; if (w > 5) pen.clip(l, y, w, TH, () => pen.text(label.replace(/\s+/g, ' '), l + w / 2, y + TH / 2, { fill: th.ink, align: 'center', size: 17, ipa: true })); }
    }); });
    if (seps.length) pen.lines(seps, th.ink, 1.2);
  });
  if (g.tier.n) { const y = g.tier.y + g.tier.n * TH; pen.lines([[L, y, R, y]], th.line, 1); }
  /* 時刻 */
  const ts = nice(span, PW / 90), dec = Math.max(0, -Math.floor(Math.log10(ts) + 1e-9)); for (let i = Math.ceil(v.t0 / ts - 1e-6); i * ts <= v.t1 + 1e-9; i++) { const x = X(i * ts); tick.push([x, g.axis.y, x, g.axis.y + 4]); pen.text((i * ts).toFixed(dec), x, g.axis.y + 12, { fill: th.mute, align: 'center', size: 10 }); }
  pen.lines([[L, g.axis.y, R, g.axis.y]], th.line, 1); pen.lines(tick, th.mute, 1); pen.text('秒', g.W - 3, g.axis.y + 12, { fill: th.mute, align: 'right', size: 10 });
}

/* ---------- 母音の図 ----------
   F1 は下ほど、F2 は左ほど大きい。pts: [{ f1, f2, label, g 組の番号, live }] */
export function drawVowels(pen, W, H, pts, { th, colors, legend = [] }) {
  const span = (key, lo, hi) => { for (const p of pts) { lo = Math.min(lo, Math.floor((p[key] - 40) / 100) * 100); hi = Math.max(hi, Math.ceil((p[key] + 40) / 100) * 100); } return [Math.max(0, lo), hi]; };
  const [a1, b1] = span('f1', 200, 1000), [a2, b2] = span('f2', 600, 2800), T = 30, R = 44, B = 10 + legend.length * 16, L = 14, w = W - L - R, h = H - T - B, X = f => L + w * (b2 - f) / (b2 - a2), Y = f => T + h * (f - a1) / (b1 - a1);
  pen.rect(0, 0, W, H, th.bg); const grid = [];
  const q2 = nice(b2 - a2, w / 48), q1 = nice(b1 - a1, h / 34);
  for (let f = Math.ceil(a2 / q2) * q2; f <= b2; f += q2) { grid.push([X(f), T, X(f), T + h]); pen.text(f, X(f), T - 8, { fill: th.mute, align: 'center', size: 10 }); }
  for (let f = Math.ceil(a1 / q1) * q1; f <= b1; f += q1) { grid.push([L, Y(f), L + w, Y(f)]); pen.text(f, L + w + 6, Y(f), { fill: th.mute, size: 10 }); }
  pen.lines(grid, th.line, .7); pen.lines([[L, T, L + w, T, L + w, T + h, L, T + h, L, T]], th.mute, 1);
  pen.text('F2 (Hz)', L, 9, { fill: th.mute, size: 10 }); pen.text('F1 (Hz)', W - 2, 9, { fill: th.mute, align: 'right', size: 10 });
  const mark = (x, y, g, r = 4) => { const c = colors[g % 6], P = [[0, -1, .87, .5, -.87, .5], [-.8, -.8, .8, -.8, .8, .8, -.8, .8], [0, -1.15, .9, 0, 0, 1.15, -.9, 0]][g % 4 - 1]; if (P) pen.area(P.map((v, i) => (i % 2 ? y : x) + v * r * 1.15), c); else pen.lines([[x, y]], c, r * 2); };
  for (const p of pts) { const x = X(p.f2), y = Y(p.f1); if (p.live) { const r = 7, c = []; for (let i = 0; i <= 20; i++) c.push(x + r * Math.cos(i * Math.PI / 10), y + r * Math.sin(i * Math.PI / 10)); pen.lines([c], th.ink, 1.5); pen.lines([[x - 3, y, x + 3, y], [x, y - 3, x, y + 3]], th.ink, 1.2); } else { mark(x, y, p.g); if (p.label) pen.text(p.label, x + 7, y - 6, { fill: colors[p.g % 6], size: 17, ipa: true }); } }
  legend.forEach((t, i) => { const y = T + h + 14 + i * 16; mark(L + 5, y, i, 3.4); pen.text(t.length > 34 ? t.slice(0, 33) + '…' : t, L + 15, y, { fill: th.ink, size: 11 }); });
}
