// テスト用の CR3 を作る。圧縮する側を、アプリの展開とは別に書いてある
const RUN = [0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 9, 10, 11, 12, 13, 14, 15];

// 1 つの面（値は、真ん中を 0 とした数）を、可逆の CRX の符号にする
export function encodePlane(at, w, h) {
  const out = []; let acc = 0, n = 0, k = 0, s = 0;
  const bit = b => { acc = acc << 1 | b; if (++n === 8) { out.push(acc); acc = n = 0; } }, bits = (v, c) => { for (let i = c - 1; i >= 0; i--) bit(Math.floor(v / 2 ** i) % 2); };
  const golomb = (d, extra) => {
    const v = d < 0 ? -2 * d - 1 : 2 * d, q = Math.floor(v / 2 ** k);
    if (q >= 41) { for (let i = 0; i < 41; i++) bit(0); bit(1); bits(v, 21); } else { for (let i = 0; i < q; i++) bit(0); bit(1); bits(v % 2 ** k, k); }
    const t = extra == null ? v : Math.floor((v + 2 * extra) / 2), r = Math.floor(t / 2 ** k);
    k = Math.min(15, k - (t < Math.floor(2 ** k / 2) ? 1 : 0) + (r > 2 ? 1 : 0) + (r > 5 ? 1 : 0));
  };
  // 続きの長さ（r 個）を書く。left は、行の残り
  const run = (r, left) => {
    if (!r) { bit(0); return; }
    bit(1); let sum = 1;
    for (;;) {
      if (sum === left) return;
      const step = 2 ** RUN[s];
      if (r - sum >= step || r === left) { bit(1); sum += step; if (sum > left) return; if (s < 31) s++; if (sum === left) return; } else break;
    }
    bit(0); bits(r - sum, RUN[s]); if (s > 0) s--;
  };
  for (let y = 0; y < h; y++) {
    const up = x => (x < 0 ? (y > 1 ? at(0, y - 2) : 0) : x < w ? at(x, y - 1) : at(w - 1, y - 1) + 1), left = x => (x ? at(x - 1, y) : y ? up(0) : 0);
    for (let x = 0; x < w;) {
      let flat = false;
      if (w - x > 1 && (y ? left(x) === up(x) && left(x) === up(x + 1) : left(x) === 0)) {
        const a = left(x); let r = 0; while (x + r < w && at(x + r, y) === a) r++;
        run(r, w - x); x += r; if (x >= w) break; flat = true;
      }
      let p;
      if (!y) p = flat ? 0 : left(x);
      else if (flat) p = up(x);
      else { const a = left(x), b = up(x), c = up(x - 1); p = Math.max(Math.min(a, b), Math.min(Math.max(a, b), a + b - c)); }
      golomb(at(x, y) - p, y && w - x > 1 ? Math.abs(up(x + 1) - up(x)) : null); x++;
    }
  }
  while (n) bit(0);
  return Uint8Array.from(out);
}

/* ---------- C-RAW（ウェーブレットと量子化） ---------- */
// 細かさの帯（多くが 0）を符号にする。0 が続く所は長さだけを書き、続きが切れた所の値は 0 ではないので 1 つ詰める
export function encodeBand(at, w, h) {
  const out = []; let acc = 0, n = 0, k = 0, s = 0, above = Array(w + 1).fill(0);
  const bit = b => { acc = acc << 1 | b; if (++n === 8) { out.push(acc); acc = n = 0; } }, bits = (v, c) => { for (let i = c - 1; i >= 0; i--) bit(Math.floor(v / 2 ** i) % 2); };
  for (let y = 0; y < h; y++) {
    const val = x => (x < 0 || x >= w ? 0 : at(x, y)), up = x => (y && x < w ? at(x, y - 1) : 0), ks = Array(w + 1).fill(0);
    for (let x = 0; x < w; x++) {
      let cut = 0;
      if (x < w - 1 && !val(x - 1) && !up(x) && !up(x + 1)) {
        let r = 0; while (x + r < w && !val(x + r)) r++;
        if (!r) bit(0);
        else {
          const left = w - x; bit(1); let sum = 1, full = sum === left;
          while (!full) { const step = 2 ** RUN[s]; if (r === left || r - sum >= step) { bit(1); sum += step; if (sum > left) break; if (s < 31) s++; full = sum === left; } else { bit(0); bits(r - sum, RUN[s]); if (s) s--; break; } }
          x += r; if (x >= w) break;
        }
        cut = 1;
      }
      const d = val(x), v = (d < 0 ? -2 * d - 1 : 2 * d) - cut, q = Math.floor(v / 2 ** k);
      if (q >= 41) { for (let i = 0; i < 41; i++) bit(0); bit(1); bits(v, 21); } else { for (let i = 0; i < q; i++) bit(0); bit(1); bits(v % 2 ** k, k); }
      k += (q > 2 ? 1 : 0) + (q > 5 ? 1 : 0) - (v < Math.floor(2 ** k / 2) ? 1 : 0);
      if (x < w - 1 && above[x + 1] - k > 1) k++;
      ks[x] = k = Math.min(15, k);
    }
    above = ks;
  }
  while (n) bit(0);
  return Uint8Array.from(out);
}
// 1 列ぶんを、粗い値と細かさに分ける（JPEG 2000 の可逆の 5/3）。[lo, hi) が値のある範囲で、外は折り返す。lo は負でもよい
function split(v, lo, hi) {
  const x = i => { while (i < lo || i >= hi) i = i < lo ? 2 * lo - i : 2 * (hi - 1) - i; return i; };
  const H = i => { i = x(i); return v(i) - Math.floor((v(x(i - 1)) + v(x(i + 1))) / 2); };   // i は奇数の場所
  return { low: n => v(x(2 * n)) + Math.floor((H(x(2 * n) - 1) + H(x(2 * n) + 1) + 2) / 4), high: n => H(2 * n + 1) };
}
const grid = (x0, x1, y0, y1, f) => { const w = x1 - x0, a = new Int32Array(w * (y1 - y0)); for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) a[(y - y0) * w + x - x0] = f(x, y); return { x0, x1, y0, y1, at: (x, y) => a[(y - y0) * w + Math.max(x0, Math.min(x1 - 1, x)) - x0] }; };
// カメラが使っていた量子化の番号（EOS R の実物の値）。粗い絵、段 3、段 2、段 1 の順。4 が 1 倍
export const CRAW_Q = [4, 4, 4, 4, 16, 16, 22, 26, 26, 32];
export const stepOf = q => Math.floor([40, 45, 51, 57, 64, 72][q % 6] * 2 ** (Math.floor(q / 6) - 6));
// 新しい記録方式（版 0x200）の、量子化の番号の表を符号にする。at(x, y) は番号（ふつうは 26〜38）
export function encodeTable(at, w, h) {
  const out = []; let acc = 0, n = 0, k = 0; const bit = b => { acc = acc << 1 | b; if (++n === 8) { out.push(acc); acc = n = 0; } }, bits = (v, c) => { for (let i = c - 1; i >= 0; i--) bit(v >> i & 1); };
  const val = (x, y) => (y < 0 ? 0 : x < 0 ? (y ? val(0, y - 1) : 0) : x < w ? at(x, y) - 4 : at(w - 1, y) - 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const a = val(x - 1, y), b = val(x, y - 1), c = x ? val(x - 1, y - 1) : y > 1 ? val(0, y - 2) : 0, p = y ? Math.max(Math.min(a, b), Math.min(Math.max(a, b), a + b - c)) : a, d = val(x, y) - p, v = d < 0 ? -2 * d - 1 : 2 * d, q = v >> k;
    if (q >= 23) { for (let i = 0; i < 23; i++) bit(0); bit(1); bits(v, 8); } else { for (let i = 0; i < q; i++) bit(0); bit(1); bits(v & (1 << k) - 1, k); }
    const t = y && x < w - 1 ? Math.floor((v + 2 * Math.abs(val(x + 1, y - 1) - b)) / 2) : v, r = t >> k; k = Math.min(7, k + (r > 2 ? 1 : 0) + (r > 5 ? 1 : 0) - (t < (1 << k) / 2 && k ? 1 : 0));
  }
  while (n) bit(0);
  return Uint8Array.from(out);
}
// 帯ごとの [倍率, 土台]。実物（R50・R6 Mark III・R5 Mark II）と同じ
export const CRAW_V2 = [[0, 1], [0, 1], [0, 1], [0, 1], [4, 0], [4, 0], [8, 0], [8, 0], [8, 0], [16, 0]];
/* 1 つのタイルの 1 つの面 → 帯の並び [{ data, q }]。table は、番号の表と帯ごとの倍率 { at(x, y), h, rate }（版 0x200）。at(x, y) は面ぜんたい（幅 W・高さ H）の値、タイルは [x0, x0 + w)。
   となりのタイルの分も使って分けるので、継ぎ目で値が合う */
export function crawBands(at, W, H, x0, w, levels, qs, table) {
  let g = grid(-x0, W - x0, 0, H, (x, y) => at(x + x0, y)), n = w; const right = x0 + w < W, left = x0 > 0, out = [];
  for (let k = 0; k < levels; k++) {
    // たて → よこ の順に分ける（戻すときは、よこ → たて）
    const cols = [], col = x => cols[x - g.x0] ||= split(y => g.at(x, y), g.y0, g.y1), hl = Math.ceil(g.y1 / 2), hh = Math.floor(g.y1 / 2);
    for (let x = g.x0; x < g.x1; x++) col(x);
    const V = [grid(g.x0, g.x1, 0, hl, (x, y) => col(x).low(y)), grid(g.x0, g.x1, 0, hh, (x, y) => col(x).high(y))];
    const part = (v, high) => { const rows = [], f = y => rows[y] ||= split(x => v.at(x, y), v.x0, v.x1), a = high ? Math.ceil((g.x0 - 1) / 2) : Math.ceil(g.x0 / 2), b = high ? Math.floor(g.x1 / 2) : Math.ceil(g.x1 / 2); return grid(a, b, 0, v.y1, (x, y) => (high ? f(y).high(x) : f(y).low(x))); };
    // 右にタイルが続くときは、右端を戻すのに要る分まで入れる。粗い側は、次の段で奇数になるようにそろえる
    let nl = right ? Math.floor(n / 2) + 1 : Math.ceil(n / 2); if (right && k < levels - 1 && nl % 2 === 0) nl++;
    const nh = right ? Math.floor((n + 1) / 2) + (n % 2 ? 0 : 1) : Math.floor(n / 2), h0 = left ? -1 : 0, bands = [];
    for (const [v, high] of [[0, 1], [1, 0], [1, 1]]) bands.push([part(V[v], high), high ? h0 : 0, high ? nh : nl, v ? hh : hl]);
    out.unshift(...bands); g = part(V[0], 0); n = nl;
    if (k === levels - 1) out.unshift([g, 0, nl, hl]);
  }
  return out.map(([b, a, e, h], i) => {
    const q = qs[i], k = i ? levels - Math.ceil(i / 3) : levels - 1, rows = 2 ** k;
    const step = !table ? () => stepOf(q) : (x, y) => { let s = 0; for (let j = 0; j < rows; j++) s += table.at(Math.floor(x * rows / 4), Math.min(table.h - 1, y * rows + j)); const [m, base] = table.rate[i]; return Math.max(1, base + Math.floor(stepOf(Math.floor(s / rows)) * m / 8)); };
    const f = (x, y) => { const v = b.at(x + a, y), st = step(x, y); return Math.sign(v) * Math.floor(Math.abs(v) / st + (st > 1 ? .5 : 0)); }; return { q, data: (i ? encodeBand : encodePlane)(f, e - a, h), size: [e - a, h] }; });
}

const te = new TextEncoder(), cat = a => { const o = new Uint8Array(a.reduce((s, x) => s + x.length, 0)); let p = 0; for (const x of a) { o.set(x, p); p += x.length; } return o; };
const be = (n, v) => { const o = new Uint8Array(n); for (let i = n - 1, x = v; i >= 0; i--, x = Math.floor(x / 256)) o[i] = x % 256; return o; };
const box = (t, ...a) => { const d = cat(a); return cat([be(4, d.length + 8), te.encode(t), d]); }, hex = s => Uint8Array.from(s.match(/../g), x => parseInt(x, 16));
// リトルエンディアンの TIFF。ents は [番号, 型, 値の並びか文字]
function tiff(ents) {
  const head = 8 + 2 + ents.length * 12 + 4, more = [], u8 = []; let off = head;
  const le = (n, v) => { for (let i = 0; i < n; i++) u8.push(Math.floor(v / 256 ** i) % 256); };
  u8.push(0x49, 0x49); le(2, 42); le(4, 8); le(2, ents.length);
  for (const [tag, type, val] of ents) {
    const v = typeof val === "string" ? [...te.encode(val), 0] : val, size = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1 }[type], d = [];
    for (const x of v) { const [a, b] = type === 5 ? x : [x]; for (const [q, w] of type === 5 ? [[a, 4], [b, 4]] : [[a, size]]) for (let i = 0; i < w; i++) d.push(Math.floor(q / 256 ** i) % 256); }
    le(2, tag); le(2, type); le(4, v.length);
    if (d.length <= 4) { while (d.length < 4) d.push(0); u8.push(...d); } else { le(4, off); if (d.length & 1) d.push(0); more.push(...d); off += d.length; }
  }
  le(4, 0); return Uint8Array.from([...u8, ...more]);
}

/* raw(x, y)：センサーの値（0〜16383、RGGB）。W × H は遮光部も入れた大きさ、crop は [左, 上, 右, 下]。
   jpeg：カメラの JPEG。levels を 0 でなくすると、C-RAW（ウェーブレットの段の数）。qs は帯ごとの量子化の番号
   codec：記録方式の版。0x200 なら、qp(x, y)（横 8 × 縦 2 画素ごとの番号）と rate（帯ごとの [倍率, 土台]）で量子化する。enc：色を混ぜる方式の番号だけを変える */
export function makeCr3({ W, H, tile = W, crop = [0, 0, W - 1, H - 1], raw, jpeg, model = "Canon EOS M50", wb = [2000, 1024, 1024, 1600, 5200], orientation = 1, levels = 0, qs = CRAW_Q, codec = 0x100, qp = () => 30, rate = CRAW_V2, enc = 0, version = 16, wbAt = 71, layout = 0 }) {
  const parts = [], heads = [], nt = Math.ceil(W / tile), v2 = codec === 0x200, th = Math.ceil(H / 4);
  for (let t = 0; t < nt; t++) {
    const w = Math.min(tile, W - t * tile) >> 1, x0 = t * tile / 2, planes = [], tw = Math.ceil(w / 8), table = v2 && levels ? { at: qp, h: th, rate } : null, map = table ? encodeTable(qp, tw, th) : new Uint8Array(0), gap = (8 - map.length % 8) % 8;
    for (let p = 0; p < 4; p++) { const q = p ^ layout, at = (x, y) => raw(x * 2 + (q & 1), y * 2 + (q >> 1)) - 8192; planes.push(levels ? crawBands(at, W >> 1, H >> 1, x0, w, levels, qs, table) : [{ q: 4, data: encodePlane((x, y) => at(x + x0, y), w, H >> 1) }]); }
    for (const p of planes) { for (const b of p) { b.pad = (8 - b.data.length % 8) % 8; b.n = b.data.length + b.pad; } p.n = p.reduce((s, b) => s + b.n, 0); }
    const all = planes.reduce((s, p) => s + p.n, 0);
    if (table) { heads.push(hex("ff110010"), be(4, all + map.length + gap), be(2, t), be(2, 0x4000), be(4, map.length), be(2, gap), be(2, 0)); parts.push(map, new Uint8Array(gap)); } else heads.push(hex("ff010008"), be(4, all), be(4, t * 65536));
    planes.forEach((bands, p) => { heads.push(hex(table ? "ff120008" : "ff020008"), be(4, bands.n), be(4, p * 2 ** 28 + 0x8000000)); bands.forEach((b, i) => { if (table) heads.push(hex("ff130010"), be(4, b.n), be(2, i * 4096), be(2, rate[i][0]), be(4, rate[i][1]), be(2, b.pad), be(2, 0)); else heads.push(hex("ff030008"), be(4, b.n), be(4, i * 2 ** 28 + b.q * 2 ** 19 + b.pad)); parts.push(b.data, new Uint8Array(b.pad)); }); });
  }
  const headLen = heads.reduce((s, x) => s + x.length, 0) + 4, rawData = cat([...heads, new Uint8Array(4), ...parts]);
  const color = Array(400).fill(0); color[0] = version; wb.forEach((v, i) => { color[wbAt + i] = v; });
  const mn = tiff([[0x4001, 3, color]]), rec = cat([leb(12 + 8 + mn.length), Uint8Array.of(8, 0), hex("01010001ffff"), leb(8 + mn.length), hex("7c920000"), mn]);
  const cmp = cat([be(2, 0xffff), be(2, 0x30), be(2, codec), be(2, 0), be(4, W), be(4, H), be(4, tile), be(4, H), Uint8Array.of(14, 0x40 | layout, enc << 4 | levels, nt > 1 ? 0x80 : 0), be(4, headLen), new Uint8Array(20)]);
  const iad = cat([0, 0, W, H, 1, 2, 1, 0, ...crop, 0, 0, Math.max(0, crop[0] - 1), H - 1, crop[0], 0, W - 1, Math.max(0, crop[1] - 1), ...crop].map(v => be(2, v)));
  const trak = (entry, n, off) => box("trak", box("mdia", box("minf", box("stbl", box("stsd", be(4, 0), be(4, 1), entry), box("stsz", be(4, 0), be(4, n), be(4, 1)), box("co64", be(4, 0), be(4, 1), be(8, off))))));
  const id = tiff([[0x10f, 2, "Canon"], [0x110, 2, model], [0x112, 3, [orientation]]]), ex = tiff([[0x829a, 5, [[1, 100]]], [0x829d, 5, [[56, 10]]], [0x8827, 3, [400]], [0x9003, 2, "2026:12:24 10:00:00"], [0x920a, 5, [[35, 1]]]]);
  const file = off => {
    const moov = box("moov", box("uuid", hex("85c0b687820f11e08111f4ce462b6a48"), box("CMT1", id), box("CMT2", ex)), trak(box("CRAW", new Uint8Array(82)), jpeg.length, off), trak(box("CRAW", new Uint8Array(82), box("CMP1", cmp), box("CDI1", be(4, 0), box("IAD1", iad))), rawData.length, off + jpeg.length), trak(box("CTMD", new Uint8Array(8)), rec.length, off + jpeg.length + rawData.length));
    return cat([box("ftyp", te.encode("crx "), be(4, 1), te.encode("crx isom")), moov, box("mdat", jpeg, rawData, rec)]);
  };
  const probe = file(0); return file(probe.length - jpeg.length - rawData.length - rec.length);
}
const leb = v => be(4, v).reverse();
