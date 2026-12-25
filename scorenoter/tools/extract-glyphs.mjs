// Bravura.otf（CFF）から必要な記号の輪郭だけを取り出し、src/10-glyphs.js を作る。
// 使い方: node tools/extract-glyphs.mjs <Bravura.otf のパス>（版は 1.482。https://github.com/steinbergmedia/bravura の bravura-1.482、redist/otf/Bravura.otf）
// フォント本体はリポジトリに入れない。ライセンスは licenses/Bravura-OFL.txt（SIL OFL 1.1）。
import fs from 'node:fs';

const WANT = {
  brace: 0xE000, bracketTop: 0xE003, bracketBottom: 0xE004, segno: 0xE047, coda: 0xE048,
  gClef: 0xE050, gClef8vb: 0xE052, gClef8va: 0xE053, cClef: 0xE05C, fClef: 0xE062, fClef8vb: 0xE064, percClef: 0xE069,
  ts0: 0xE080, ts1: 0xE081, ts2: 0xE082, ts3: 0xE083, ts4: 0xE084, ts5: 0xE085, ts6: 0xE086, ts7: 0xE087, ts8: 0xE088, ts9: 0xE089, tsC: 0xE08A, tsCut: 0xE08B,
  head1: 0xE0A2, head2: 0xE0A3, head4: 0xE0A4, dot: 0xE1E7,
  flag8u: 0xE240, flag8d: 0xE241, flag16u: 0xE242, flag16d: 0xE243, flag32u: 0xE244, flag32d: 0xE245, flag64u: 0xE246, flag64d: 0xE247, dia2: 0xE0D9, dia4: 0xE0DB,
  flat: 0xE260, natural: 0xE261, sharp: 0xE262, dsharp: 0xE263, dflat: 0xE264, parenL: 0xE26A, parenR: 0xE26B,
  accentA: 0xE4A0, accentB: 0xE4A1, staccA: 0xE4A2, staccB: 0xE4A3, tenutoA: 0xE4A4, tenutoB: 0xE4A5, stissA: 0xE4A6, stissB: 0xE4A7, marcA: 0xE4AC, marcB: 0xE4AD,
  fermataA: 0xE4C0, fermataB: 0xE4C1, breath: 0xE4CE, caesura: 0xE4D1,
  rest1: 0xE4E3, rest2: 0xE4E4, rest4: 0xE4E5, rest8: 0xE4E6, rest16: 0xE4E7, rest32: 0xE4E8, rest64: 0xE4E9,
  dynP: 0xE520, dynM: 0xE521, dynF: 0xE522, dynR: 0xE523, dynS: 0xE524, dynZ: 0xE525,
  trill: 0xE566, turn: 0xE567, iturn: 0xE568, prall: 0xE56C, mordent: 0xE56D, downBow: 0xE610, upBow: 0xE612, arpeggio: 0xEAA9,
  met1: 0xECA2, met2: 0xECA3, met4: 0xECA5, met8: 0xECA7, met16: 0xECA9, met32: 0xECAB, met64: 0xECAD, metDot: 0xECB7,
  fb0: 0xEA50, fb1: 0xEA51, fb2: 0xEA52, fb3: 0xEA54, fb4: 0xEA55, fb5: 0xEA57, fb6: 0xEA5B, fb7: 0xEA5D, fb8: 0xEA60, fb9: 0xEA61, fbFlat: 0xEA64, fbNat: 0xEA65, fbSharp: 0xEA66, fbPlus: 0xEA6C,
  tu0: 0xE880, tu1: 0xE881, tu2: 0xE882, tu3: 0xE883, tu4: 0xE884, tu5: 0xE885, tu6: 0xE886, tu7: 0xE887, tu8: 0xE888, tu9: 0xE889,
};

const buf = fs.readFileSync(process.argv[2]);
const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
const T = {};
for (let i = 0, n = dv.getUint16(4); i < n; i++) { const o = 12 + i * 16; T[buf.toString('latin1', o, o + 4)] = { o: dv.getUint32(o + 8), l: dv.getUint32(o + 12) }; }
const upem = dv.getUint16(T.head.o + 18), nHM = dv.getUint16(T.hhea.o + 34);
const adv = g => dv.getUint16(T.hmtx.o + Math.min(g, nHM - 1) * 4);

function cmap(cp) {
  const b = T.cmap.o;
  for (let i = 0, n = dv.getUint16(b + 2); i < n; i++) {
    const s = b + dv.getUint32(b + 4 + i * 8 + 4), f = dv.getUint16(s);
    if (f === 12) { for (let k = 0, m = dv.getUint32(s + 12); k < m; k++) { const g = s + 16 + k * 12, a = dv.getUint32(g), z = dv.getUint32(g + 4); if (cp >= a && cp <= z) return dv.getUint32(g + 8) + cp - a; } }
    if (f === 4) {
      const sc = dv.getUint16(s + 6) / 2;
      for (let k = 0; k < sc; k++) {
        const end = dv.getUint16(s + 14 + k * 2), st = dv.getUint16(s + 16 + sc * 2 + k * 2);
        if (cp <= end && cp >= st) {
          const d = dv.getInt16(s + 16 + sc * 4 + k * 2), ro = s + 16 + sc * 6 + k * 2, r = dv.getUint16(ro);
          const g = r ? dv.getUint16(ro + r + (cp - st) * 2) : cp; if (g) return (g + d) & 0xffff;
        }
      }
    }
  }
  return 0;
}

const C = T['CFF '].o;
function index(p) {
  const n = dv.getUint16(p); if (!n) return { items: [], end: p + 2 };
  const sz = buf[p + 2], off = i => { let v = 0; for (let k = 0; k < sz; k++) v = v * 256 + buf[p + 3 + i * sz + k]; return v; };
  const base = p + 3 + (n + 1) * sz - 1, items = [];
  for (let i = 0; i < n; i++) items.push([base + off(i), base + off(i + 1)]);
  return { items, end: base + off(n) };
}
function dict(a, z) {
  const d = {}; let st = [];
  while (a < z) {
    const b = buf[a++];
    if (b <= 21) { let k = b; if (b === 12) k = 1200 + buf[a++]; d[k] = st; st = []; }
    else if (b === 28) { st.push(dv.getInt16(a)); a += 2; }
    else if (b === 29) { st.push(dv.getInt32(a)); a += 4; }
    else if (b === 30) { while ((buf[a] & 15) !== 15 && buf[a] >> 4 !== 15) a++; a++; st.push(0); }
    else if (b <= 246) st.push(b - 139);
    else if (b <= 250) st.push((b - 247) * 256 + buf[a++] + 108);
    else st.push(-(b - 251) * 256 - buf[a++] - 108);
  }
  return d;
}
const names = index(C + buf[C + 2]), tops = index(names.end), strs = index(tops.end), gsub = index(strs.end).items;
const top = dict(...tops.items[0]), cs = index(C + top[17][0]).items;
const priv = d => { if (!d[18]) return []; const [l, o] = d[18], p = dict(C + o, C + o + l); return p[19] ? index(C + o + p[19][0]).items : []; };
let lsubOf;
if (top[1236]) {
  const fds = index(C + top[1236][0]).items.map(r => priv(dict(...r))), s = C + top[1237][0];
  lsubOf = g => { if (buf[s] === 0) return fds[buf[s + 1 + g]]; const n = dv.getUint16(s + 1); for (let i = 0; i < n; i++) { const a = dv.getUint16(s + 3 + i * 3), z = dv.getUint16(s + 6 + i * 3); if (g >= a && g < z) return fds[buf[s + 5 + i * 3]]; } return []; };
} else { const l = priv(top); lsubOf = () => l; }

function outline(g) {
  const lsub = lsubOf(g), bias = a => a.length < 1240 ? 107 : a.length < 33900 ? 1131 : 32768;
  let x = 0, y = 0, st = [], hints = 0, open = false, out = [], done = false;
  const M = (dx, dy) => { if (open) out.push(['Z']); open = true; x += dx; y += dy; out.push(['M', x, y]); };
  const L = (dx, dy) => { x += dx; y += dy; out.push(['L', x, y]); };
  const Q = (a, b, c, d, e, f) => { const x1 = x + a, y1 = y + b, x2 = x1 + c, y2 = y1 + d; x = x2 + e; y = y2 + f; out.push(['C', x1, y1, x2, y2, x, y]); };
  const run = ([a, z]) => {
    while (a < z && !done) {
      const b = buf[a++];
      if (b >= 32 || b === 28) {
        if (b === 28) { st.push(dv.getInt16(a)); a += 2; }
        else if (b <= 246) st.push(b - 139);
        else if (b <= 250) st.push((b - 247) * 256 + buf[a++] + 108);
        else if (b <= 254) st.push(-(b - 251) * 256 - buf[a++] - 108);
        else { st.push(dv.getInt32(a) / 65536); a += 4; }
        continue;
      }
      let i = 0;
      switch (b) {
        case 1: case 3: case 18: case 23: hints += st.length >> 1; st = []; break;
        case 19: case 20: hints += st.length >> 1; st = []; a += (hints + 7) >> 3; break;
        case 21: M(...st.slice(-2)); st = []; break;
        case 22: M(st.at(-1), 0); st = []; break;
        case 4: M(0, st.at(-1)); st = []; break;
        case 5: for (; i + 1 < st.length; i += 2) L(st[i], st[i + 1]); st = []; break;
        case 6: case 7: { let h = b === 6; for (; i < st.length; i++, h = !h) h ? L(st[i], 0) : L(0, st[i]); st = []; break; }
        case 8: for (; i + 5 < st.length; i += 6) Q(...st.slice(i, i + 6)); st = []; break;
        case 24: for (; i + 7 < st.length; i += 6) Q(...st.slice(i, i + 6)); L(st[i], st[i + 1]); st = []; break;
        case 25: for (; i + 7 < st.length; i += 2) L(st[i], st[i + 1]); Q(...st.slice(i, i + 6)); st = []; break;
        case 26: { let d = 0; if (st.length % 4) d = st[i++]; for (; i + 3 < st.length; i += 4) { Q(d, st[i], st[i + 1], st[i + 2], 0, st[i + 3]); d = 0; } st = []; break; }
        case 27: { let d = 0; if (st.length % 4) d = st[i++]; for (; i + 3 < st.length; i += 4) { Q(st[i], d, st[i + 1], st[i + 2], st[i + 3], 0); d = 0; } st = []; break; }
        case 30: case 31: {
          let h = b === 31;
          for (; i + 3 < st.length; i += 4, h = !h) { const last = st.length - i === 5 ? st[i + 4] : 0; h ? Q(st[i], 0, st[i + 1], st[i + 2], last, st[i + 3]) : Q(0, st[i], st[i + 1], st[i + 2], st[i + 3], last); }
          st = []; break;
        }
        case 10: run(lsub[st.pop() + bias(lsub)]); break;
        case 29: run(gsub[st.pop() + bias(gsub)]); break;
        case 11: return;
        case 14: done = true; break;
        case 12: {
          const e = buf[a++];
          if (e === 35) { Q(...st.slice(0, 6)); Q(...st.slice(6, 12)); }
          else if (e === 34) { Q(st[0], 0, st[1], st[2], st[3], 0); Q(st[4], 0, st[5], -st[2], st[6], 0); }
          else if (e === 36) { const s = st; Q(s[0], s[1], s[2], s[3], s[4], 0); Q(s[5], 0, s[6], s[7], s[8], -(s[1] + s[3] + s[7])); }
          else if (e === 37) { const s = st, dx = s[0] + s[2] + s[4] + s[6] + s[8], dy = s[1] + s[3] + s[5] + s[7] + s[9]; Q(...s.slice(0, 6)); Math.abs(dx) > Math.abs(dy) ? Q(...s.slice(6, 10), s[10], -dy) : Q(...s.slice(6, 10), -dx, s[10]); }
          else throw new Error('escape ' + e);
          st = []; break;
        }
        default: throw new Error('op ' + b);
      }
    }
  };
  run(cs[g]); if (open) out.push(['Z']);
  return out;
}

const k = 1000 / upem, r = v => Math.round(v * k), lines = [];
for (const [name, cp] of Object.entries(WANT)) {
  const g = cmap(cp); if (!g) { console.error('見つからない記号:', name, cp.toString(16)); process.exitCode = 1; continue; }
  const o = outline(g), xs = [], ys = [];
  const d = o.map(c => { for (let i = 1; i < c.length; i += 2) { xs.push(r(c[i])); ys.push(r(-c[i + 1])); } return c[0] + c.slice(1).map((v, i) => r(i % 2 ? -v : v)).join(' '); }).join('');
  lines.push(`${name}:[${r(adv(g))},${Math.min(...xs)},${Math.min(...ys)},${Math.max(...xs)},${Math.max(...ys)},"${d}"]`);
}
fs.writeFileSync(new URL('../src/10-glyphs.js', import.meta.url), `/* 記号の輪郭。tools/extract-glyphs.mjs が作る。直接書き換えない。
   Based on Bravura, Copyright (c) 2015, Steinberg Media Technologies GmbH, with Reserved Font Name "Bravura".
   Licensed under the SIL Open Font License, Version 1.1（licenses/Bravura-OFL.txt）
   値: [送り幅, x0, y0, x1, y1, 輪郭]。250 で譜線の間隔 1 つ、y は下向き */
const GLYPHS={
${lines.join(',\n')}
};
`);
console.log(lines.length, 'glyphs');
