// 写真のファイルの見出しを読む（大きさ・向き・撮影日時・カメラ・色の情報）と、書き出す前に情報を外す処理

const str = (b, a, n) => String.fromCharCode(...b.subarray(a, a + n));
/** EXIF（TIFF の形）を読む */
export function readExif(t) {
  const out = {};
  try {
    const d = new DataView(t.buffer, t.byteOffset, t.byteLength), le = d.getUint16(0) === 0x4949; if (d.getUint16(2, le) !== 42) return out;
    const SZ = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8];
    const ifd = (p, want) => {
      const r = {}, n = d.getUint16(p, le);
      for (let i = 0; i < n; i++) {
        const e = p + 2 + i * 12, tag = d.getUint16(e, le); if (!want.includes(tag)) continue;
        const ty = d.getUint16(e + 2, le), c = d.getUint32(e + 4, le), size = (SZ[ty] || 1) * c, o = size > 4 ? d.getUint32(e + 8, le) : e + 8;
        if (o + size > t.length) continue;
        r[tag] = ty === 2 ? str(t, o, Math.min(c, 200)).replace(/\0[\s\S]*$/, "").trim() : ty === 3 ? d.getUint16(o, le) : ty === 4 ? d.getUint32(o, le) : ty === 5 ? d.getUint32(o, le) / (d.getUint32(o + 4, le) || 1) : null;
      }
      return r;
    };
    const a = ifd(d.getUint32(4, le), [0x112, 0x110, 0x8769]); out.orient = a[0x112] >= 1 && a[0x112] <= 8 ? a[0x112] : 1; if (a[0x110]) out.model = a[0x110];
    if (a[0x8769]) {
      const x = ifd(a[0x8769], [0x9003, 0x9004, 0x9291, 0x829a, 0x829d, 0x8827, 0xa434]);
      const at = [x[0x9003], x[0x9004]].map(s => /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/.exec(s || "")).find(m => m && +m[1] > 1900 && +m[2]);
      if (at) out.at = `${at[1]}-${at[2]}-${at[3]}T${at[4]}:${at[5]}:${at[6]}` + (x[0x9291] && /^\d+$/.test(x[0x9291]) ? "." + x[0x9291] : "");
      Object.assign(out, { t: x[0x829a], f: x[0x829d], iso: x[0x8827], lens: x[0xa434] });
    }
  } catch { /* 読めない EXIF は無視する */ }
  return out;
}
/** ICC プロファイルが sRGB か */
export function isSrgb(icc) {
  try { const t = new TextDecoder("latin1").decode(icc).replace(/\0/g, ""); return /sRGB|IEC ?61966-?2[.-]1/i.test(t) && !/Adobe RGB|Display P3|ProPhoto/i.test(t); } catch { return false; }
}
/**
 * ファイルの頭から読む。{ type: 'jpeg'|'png'|'webp', w, h, orient, at, …, icc: null|'srgb'|'other', comps }
 * heic・raw と分かれば type にその名前を入れる
 */
export async function readMeta(file) {
  let b = new Uint8Array(await file.slice(0, 262144).arrayBuffer()); const r = { orient: 1, icc: null };
  if (b[0] === 0xff && b[1] === 0xd8) {
    r.type = "jpeg"; let i = 2;
    while (true) {
      if (i + 4 > b.length) { if (b.length >= file.size) break; b = new Uint8Array(await file.slice(0, Math.min(file.size, Math.max(b.length * 4, i + 65540))).arrayBuffer()); continue; }
      if (b[i] !== 0xff) break; const m = b[i + 1]; if (m === 0xff) { i++; continue; } if (m === 0xda || m === 0xd9) break;
      const len = b[i + 2] << 8 | b[i + 3]; if (i + 2 + len > b.length && b.length < file.size) { b = new Uint8Array(await file.slice(0, Math.min(file.size, i + 2 + len + 262144)).arrayBuffer()); continue; }
      const seg = b.subarray(i + 4, i + 2 + len);
      if (m === 0xe1 && str(seg, 0, 4) === "Exif") Object.assign(r, readExif(seg.slice(6)));
      if (m === 0xe2 && str(seg, 0, 11) === "ICC_PROFILE" && r.icc !== "srgb") r.icc = isSrgb(seg.subarray(14)) ? "srgb" : "other";
      if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) { r.bits = seg[0]; r.h = seg[1] << 8 | seg[2]; r.w = seg[3] << 8 | seg[4]; r.comps = seg[5]; }
      i += 2 + len;
    }
  } else if (b[0] === 0x89 && str(b, 1, 3) === "PNG") {
    r.type = "png"; const d = new DataView(b.buffer); r.w = d.getUint32(16); r.h = d.getUint32(20); let i = 8;
    while (i + 12 <= b.length) { const n = d.getUint32(i), t = str(b, i + 4, 4); if (t === "IDAT") break; if (t === "eXIf") Object.assign(r, readExif(b.slice(i + 8, i + 8 + n))); if (t === "iCCP") r.icc = "other"; i += 12 + n; }
    r.orient = 1; // PNG の向きの印は、ブラウザによって見たり見なかったりするので使わない
  } else if (str(b, 0, 4) === "RIFF" && str(b, 8, 4) === "WEBP") {
    r.type = "webp"; if (str(b, 12, 4) === "VP8X" && b[20] & 0x20) r.icc = "other";
  } else {
    const n = (file.name || "").toLowerCase(), brand = str(b, 4, 8);
    r.type = /^ftyp(heic|heix|hevc|mif1|msf1|heim|heis)/.test(brand) || /\.(heic|heif)$/.test(n) ? "heic" : /\.(pef|dng|cr2|cr3|nef|arw|raf|rw2|orf|srw)$/.test(n) ? "raw" : "?";
  }
  return r;
}

/**
 * JPEG から、写真の中身に関係のない情報（EXIF・XMP・IPTC・ICC・コメント）と、
 * 終わりの印のあとに付いているもの（スマホの深度や 2 枚目の画像）を外す
 */
export function stripJpeg(b) {
  const keep = [b.subarray(0, 2)]; let i = 2;
  while (i + 1 < b.length) {
    if (b[i] !== 0xff) throw new Error("JPEG を読めません");
    const m = b[i + 1]; if (m === 0xff) { i++; continue; }
    if (m === 0xd9) { keep.push(b.subarray(i, i + 2)); i = -1; break; }
    const len = b[i + 2] << 8 | b[i + 3], end = i + 2 + len;
    if (!(m >= 0xe0 && m <= 0xef || m === 0xfe) || m === 0xee || m === 0xe0) keep.push(b.subarray(i, end));
    i = end;
    if (m === 0xda) { // 圧縮データ。次の印まで進む
      const s = i; while (i + 1 < b.length && !(b[i] === 0xff && b[i + 1] !== 0 && !(b[i + 1] >= 0xd0 && b[i + 1] <= 0xd7) && b[i + 1] !== 0xff)) i++;
      if (i + 1 >= b.length) { keep.push(b.subarray(s), Uint8Array.of(0xff, 0xd9)); i = -1; break; }
      keep.push(b.subarray(s, i));
    }
  }
  const out = new Uint8Array(keep.reduce((a, x) => a + x.length, 0)); let o = 0; for (const k of keep) { out.set(k, o); o += k.length; }
  return out;
}
/** 向き（1〜8）と、右に turn 度回す分を合わせた写し方。元の画素の割合 (u, v) → 表示の割合 */
export function orientMap(o, turn = 0) {
  const f = { 1: (u, v) => [u, v], 2: (u, v) => [1 - u, v], 3: (u, v) => [1 - u, 1 - v], 4: (u, v) => [u, 1 - v], 5: (u, v) => [v, u], 6: (u, v) => [1 - v, u], 7: (u, v) => [1 - v, 1 - u], 8: (u, v) => [v, 1 - u] }[o] || ((u, v) => [u, v]);
  return (u, v) => { let p = f(u, v); for (let i = 0; i < turn / 90; i++) p = [1 - p[1], p[0]]; return p; };
}
