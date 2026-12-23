"use strict";
/* ZIP（無圧縮で書く。読むときは圧縮にも対応）と、画像だけの PDF */
const pack = (() => {
  const T = new Uint32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc = u => { let c = 0xffffffff; for (let i = 0; i < u.length; i++) c = T[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const enc = new TextEncoder(), dec = new TextDecoder();

  /* files: [{ name, blob }] */
  async function zip(files) {
    const parts = [], central = []; let off = 0;
    const d = new Date(), time = d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1, date = (d.getFullYear() - 1980) << 9 | (d.getMonth() + 1) << 5 | d.getDate();
    for (const f of files) {
      const name = enc.encode(f.name), u = new Uint8Array(await f.blob.arrayBuffer()), c = crc(u);
      const head = (sig, extra) => {
        const b = new Uint8Array((extra ? 46 : 30) + name.length), v = new DataView(b.buffer); let p = 0;
        const w2 = x => { v.setUint16(p, x, true); p += 2; }, w4 = x => { v.setUint32(p, x, true); p += 4; };
        w4(sig); if (extra) w2(20); w2(20); w2(0x800); w2(0); w2(time); w2(date); w4(c); w4(u.length); w4(u.length); w2(name.length); w2(0);
        if (extra) { w2(0); w2(0); w2(0); w4(0); w4(off); }
        b.set(name, p); return b;
      };
      const h = head(0x04034b50, false); central.push(head(0x02014b50, true)); parts.push(h, f.blob); off += h.length + u.length;
      if (off > 0xfffffff0) throw new Error("too-big");
    }
    const size = central.reduce((s, b) => s + b.length, 0), e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, off, true);
    return new Blob([...parts, ...central, e.buffer], { type: "application/zip" });
  }

  /* 戻り値: Map(名前 → Uint8Array) */
  async function unzip(blob) {
    const u = new Uint8Array(await blob.arrayBuffer()), v = new DataView(u.buffer), out = new Map(); let p = u.length - 22;
    while (p >= 0 && v.getUint32(p, true) !== 0x06054b50) p--;
    if (p < 0) throw new Error("not-zip");
    let n = v.getUint16(p + 10, true), q = v.getUint32(p + 16, true);
    while (n--) {
      if (v.getUint32(q, true) !== 0x02014b50) throw new Error("broken-zip");
      const method = v.getUint16(q + 10, true), cs = v.getUint32(q + 20, true), nl = v.getUint16(q + 28, true), xl = v.getUint16(q + 30, true), cl = v.getUint16(q + 32, true), lo = v.getUint32(q + 42, true);
      const name = dec.decode(u.subarray(q + 46, q + 46 + nl)), at = lo + 30 + v.getUint16(lo + 26, true) + v.getUint16(lo + 28, true);
      let data = u.subarray(at, at + cs);
      if (method === 8) data = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());
      else if (method !== 0) throw new Error("zip-method");
      out.set(name, data); q += 46 + nl + xl + cl;
    }
    return out;
  }

  /* pages: [{ jpeg: Blob, pw, ph（画素）, w, h（pt） }] */
  async function pdf(pages, title) {
    const parts = [], offs = []; let len = 0;
    const put = x => { const b = typeof x === "string" ? enc.encode(x) : x; parts.push(b); len += b.length; };
    const obj = (n, f) => { offs[n] = len; put(n + " 0 obj\n"); f(); put("\nendobj\n"); };
    const u16 = "FEFF" + [...title].flatMap(c => c.length > 1 ? [c.charCodeAt(0), c.charCodeAt(1)] : [c.charCodeAt(0)]).map(c => c.toString(16).padStart(4, "0")).join("");
    put("%PDF-1.4\n"); put(new Uint8Array([37, 226, 227, 207, 211, 10]));
    const id = i => 4 + i * 3, f = v => +v.toFixed(3);
    obj(1, () => put("<< /Type /Catalog /Pages 2 0 R >>"));
    obj(2, () => put(`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => id(i) + " 0 R").join(" ")}] >>`));
    obj(3, () => put(`<< /Title <${u16}> /Producer (IdeaCanvas) >>`));
    for (let i = 0; i < pages.length; i++) {
      const p = pages[i], n = id(i), img = new Uint8Array(await p.jpeg.arrayBuffer()), cs = `q ${f(p.w)} 0 0 ${f(p.h)} 0 0 cm /I Do Q`;
      obj(n, () => put(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${f(p.w)} ${f(p.h)}] /Contents ${n + 1} 0 R /Resources << /XObject << /I ${n + 2} 0 R >> >> >>`));
      obj(n + 1, () => put(`<< /Length ${cs.length} >>\nstream\n${cs}\nendstream`));
      obj(n + 2, () => { put(`<< /Type /XObject /Subtype /Image /Width ${p.pw} /Height ${p.ph} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.length} >>\nstream\n`); put(img); put("\nendstream"); });
    }
    const x = len, N = offs.length;
    put(`xref\n0 ${N}\n0000000000 65535 f \n` + offs.slice(1).map(o => String(o).padStart(10, "0") + " 00000 n \n").join(""));
    put(`trailer\n<< /Size ${N} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${x}\n%%EOF\n`);
    return new Blob(parts, { type: "application/pdf" });
  }
  return { zip, unzip, pdf };
})();
