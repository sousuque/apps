// 疑似ネガ。既知の色見本（24 色）を、フィルムの濃度に直して写した絵を、ページの中で作る
export const CHART = [[115, 82, 68], [194, 150, 130], [98, 122, 157], [87, 108, 67], [133, 128, 177], [103, 189, 170], [214, 126, 44], [80, 91, 166], [193, 90, 99], [94, 60, 108], [157, 188, 64], [224, 163, 46], [56, 61, 150], [70, 148, 73], [175, 54, 60], [231, 199, 31], [187, 86, 149], [8, 133, 161], [243, 243, 242], [200, 200, 200], [160, 160, 160], [122, 122, 121], [85, 85, 85], [52, 52, 52]];
/* フィルムの性質。g：色ごとの濃度の傾き、base：地の色（光の割合）、toe：濃度が出はじめる露光量（10 を底にした対数） */
export const FILM = {
  color: { g: [0.56, 0.6, 0.66], base: [0.6, 0.23, 0.11], toe: 2.4 },
  color2: { g: [0.63, 0.6, 0.62], base: [0.7, 0.32, 0.16], toe: 2.2 },
  bw: { g: [0.62, 0.62, 0.62], base: [0.55, 0.55, 0.56], toe: 2.3, mono: true },
  pos: { g: [-1, -1, -1], base: [0.82, 0.8, 0.7], toe: 0 }
};
// ページに置く道具。neg() は、色見本か、渡した絵のネガを作る
export const TOOLS = (CHART, FILM) => {
  window.CHART = CHART; window.FILM = FILM;
  window.lin = v => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  window.enc = v => { v = Math.min(1, Math.max(0, v)); return (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055) * 255; };
  // 写した場面の光の量 → フィルムを通る光の割合。足もと（toe）は、なめらかに 0 に近づく
  window.film = (F, rgb, ev = 0) => { let E = rgb.map(v => v * 2 ** ev); if (F.mono) { const y = 0.2126 * E[0] + 0.7152 * E[1] + 0.0722 * E[2]; E = [y, y, y]; }
    return E.map((e, k) => { if (F.g[k] < 0) return F.base[k] * e; const d = F.g[k] * (Math.log10(e + 1e-4) + F.toe); return F.base[k] * 10 ** -(0.05 * Math.log(1 + Math.exp(d / 0.05))); }); };
  window.cell = (i, W, H) => { const m = Math.round(H * 0.12), w = (W - m * 2) / 6, h = (H - m * 2) / 4; return [m + (i % 6) * w, m + (i / 6 | 0) * h, w, h]; };
  // o.holes：穴（光がそのまま見える）、o.holder：黒いふち、o.ev：撮ったときの露出、o.cast：場面の光の色
  window.negData = (type, W, H, o = {}) => {
    const F = FILM[type], a = new Float32Array(W * H * 3), put = (x0, y0, w, h, c) => { for (let y = Math.max(0, Math.round(y0)); y < Math.min(H, Math.round(y0 + h)); y++) for (let x = Math.max(0, Math.round(x0)); x < Math.min(W, Math.round(x0 + w)); x++) a.set(c, (y * W + x) * 3); };
    put(0, 0, W, H, type === 'pos' ? [0.002, 0.002, 0.002] : F.base);
    CHART.forEach((c, i) => put(...cell(i, W, H), film(F, c.map(lin), o.ev)));
    if (o.holes) for (let i = 0; i < 8; i++) put(W * (0.06 + i * 0.115), H * 0.035, W * 0.05, H * 0.05, [1, 1, 1]);
    if (o.holder !== false) { const b = Math.round(H * 0.025); for (const r of [[0, 0, W, b], [0, H - b, W, b], [0, 0, b, H], [W - b, 0, b, H]]) put(...r, [0.0006, 0.0006, 0.0006]); }
    return a;
  };
  window.neg = async (type, name, o = {}) => {
    const W = o.W || 900, H = o.H || 600, a = negData(type, W, H, o), c = new OffscreenCanvas(W, H), x = c.getContext('2d'), im = x.createImageData(W, H);
    for (let i = 0; i < W * H; i++) { for (let k = 0; k < 3; k++) im.data[i * 4 + k] = Math.round(enc(a[i * 3 + k])); im.data[i * 4 + 3] = 255; }
    x.putImageData(im, 0, 0); return new File([await c.convertToBlob({ type: o.jpeg ? 'image/jpeg' : 'image/png', quality: .95 })], name, { type: o.jpeg ? 'image/jpeg' : 'image/png', lastModified: 1 });
  };
  // 同じ絵を、K-1 Mark II の RAW として渡す。値はカメラの色のまま（オレンジの地は、カメラでは赤が強く出る）
  window.negRaw = (type, W = 900, H = 600, o = {}) => {
    const a = negData(type, W, H, o), cfa = [0, 1, 1, 2], black = [64, 64, 64, 64], white = 16000, wb = [2.1, 1, 1.5], data = new Uint16Array(W * H), eye = o.eye || [0.42, 0.95, 0.75];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = cfa[(y & 1) * 2 + (x & 1)]; data[y * W + x] = Math.round(64 + Math.min(1, a[(y * W + x) * 3 + c] * eye[c]) * (white - 64)); }
    return { kind: 'raw', W, H, data, info: { make: 'RICOH', model: 'PENTAX K-1 Mark II' }, known: true, rot: 0, cfa, black, scale: black.map((b, i) => wb[cfa[i]] / (white - b)), unit: black.map(b => 1 / (white - b)), mat: [1.6, -.38, -.22, -.19, 1.63, -.44, .01, -.41, 1.4], cr3: '', name: 'neg.pef', mime: '', file: new File([new Uint8Array(8)], 'neg.pef', { lastModified: 1 }) };
  };
  window.lab = c => { const [r, g, b] = c.map(lin), f = t => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116, X = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047), Y = f(0.2126 * r + 0.7152 * g + 0.0722 * b), Z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883); return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)]; };
  // 書き出した絵の、24 色の真ん中の色
  window.patches = async (size = 0) => { const b = await shot(size), d = pixels(b), k = b.width / S.W; return CHART.map((_, i) => { const [x, y, w, h] = cell(i, S.W, S.H), s = [0, 0, 0]; let n = 0; for (let v = y + h * .3; v < y + h * .7; v += 3) for (let u = x + w * .3; u < x + w * .7; u += 3) { const j = (Math.floor(v * k) * b.width + Math.floor(u * k)) * 4; for (let c = 0; c < 3; c++) s[c] += d[j + c]; n++; } return s.map(t => t / n); }); };
  // 元の色との差（ΔE）。all：明るさも含む、ab：色だけ、gray：灰色の 6 色の色みだけ
  window.score = (got, want = CHART) => { const e = got.map((c, i) => { const a = lab(c), b = lab(want[i]); return [Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), Math.hypot(a[1] - b[1], a[2] - b[2])]; }), avg = L => +(L.reduce((p, q) => p + q, 0) / L.length).toFixed(2); return { all: avg(e.map(v => v[0])), worst: +Math.max(...e.map(v => v[0])).toFixed(2), ab: avg(e.map(v => v[1])), gray: +Math.max(...e.slice(18).map(v => v[1])).toFixed(2) }; };
  // 画面を押す・なぞる。元の写真の割合で場所を渡す
  window.at = (fx, fy) => { const m = srcMap(), r = $('#cv').getBoundingClientRect(), p = toScreen(m, fx * S.W, fy * S.H); return [r.left + p[0], r.top + p[1]]; };
  window.frames = async (n = 2) => { for (let i = 0; i < n; i++) await new Promise(r => requestAnimationFrame(r)); };
};
