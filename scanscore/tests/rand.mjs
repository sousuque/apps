// 計算の部分（src の 60 より前）を読み込む load と、でたらめな楽譜を作る randDoc・変える mutate。../scorenoter/tests/scan.test.mjs からも使う
import fs from 'node:fs';
import vm from 'node:vm';

export function load(names) {
  const dir = new URL('../src/', import.meta.url), src = fs.readdirSync(dir).filter(f => /^[1-5]\d-.*\.js$/.test(f)).sort().map(f => fs.readFileSync(new URL(f, dir), 'utf8')).join('\n');
  return vm.runInContext(src + `\n;({${names}})`, vm.createContext({ console, WebAssembly, TextEncoder, TextDecoder, Blob, Response, CompressionStream, atob, btoa }));
}
const rng = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const TS = [{ n: 4, d: 4 }, { n: 3, d: 4 }, { n: 6, d: 8 }, { n: 2, d: 4 }, { n: 2, d: 2, sym: 'cut' }];

/** でたらめな楽譜。bad は、拍の合わない小節を混ぜる割合 */
export function randDoc(E, seed, bad = 0) {
  const r = rng(seed), pick = a => a[Math.floor(r() * a.length)], rows = pick([1, 2, 2, 3]), key = pick([-3, -1, 0, 2, 4]), clef = ['G', rows === 2 ? 'F' : 'G', 'F'], id = () => 'q' + (++n), W = 400; let n = 0;
  const staff = (y, c) => ({ f: { xs: [0, 4000], ys: [y, y], ss: [10, 10], s: 10, x0: 0, x1: 4000 }, clef: c, key });
  const parts = rows === 2 && r() < .7 ? [{ name: 'ピアノ', rows: [0, 1], prog: 0 }] : rows === 3 ? [{ name: '歌', rows: [0], prog: 52 }, { name: 'ピアノ', rows: [1, 2], prog: 0 }] : Array.from({ length: rows }, (_, i) => ({ name: 'パート ' + (i + 1), rows: [i], prog: pick([0, 40, 73]) }));
  let ts = pick(TS); const bars = 4 + Math.floor(r() * 5), doc = { v: 1, title: '曲 ' + seed, composer: '', tempo: 100, rows, parts, slurs: [], sys: [{ pg: 0, x0: 0, x1: 4000, s: 10, rows: Array.from({ length: rows }, (_, i) => staff(100 + i * 130, clef[i])) }], ms: [] };
  for (let b = 0; b < bars; b++) {
    const m = { sys: 0, x0: b * W, x1: b * W + W, bl: '', br: b === bars - 1 ? 'final' : '', ts: b ? null : ts, key: null, clefs: [], tup: [], ev: [] };
    if (b && r() < .15) m.ts = ts = pick([TS[0], TS[1], { n: 3, d: 8 }, { n: 5, d: 4 }]);
    if (b && r() < .1) m.key = pick([0, 1, -2]); if (b === 1 && r() < .4) m.bl = 'S'; if (b === 3 && r() < .5) m.br = 'E';
    const cap = ts.n / ts.d, x = t => b * W + 30 + t / cap * 340, pickup = !b && seed % 5 === 0;
    for (let row = 0; row < rows; row++) {
      const two = r() < .25;
      for (let v = 0; v < (two && !pickup ? 2 : 1); v++) {
        const goal = pickup ? 1 / ts.d : cap, note = o => ({ id: id(), row, x: x(t), k: 'n', dots: 0, h: [], sd: two ? (v ? -1 : 1) : 0, vd: two ? (v ? -1 : 1) : 0, bm: 0, g: 0, y0: 4, oc: 0, ar: null, fix: 1, ...o }); let t = 0;
        if (r() < .08) { t = cap / 2; m.ev.push(note({ k: 'r', d: 1, y0: 5, vd: 0, fix: 0 })); continue; }
        while (t < goal - 1e-9) {
          if (!two && goal - t >= .25 - 1e-9 && r() < .07) { const tid = 'u' + id(), t0 = t; for (let k = 0; k < 3; k++) { t = t0 + k / 12; m.ev.push(note({ d: 8, h: [{ p: Math.floor(r() * 9), a: null, t: 0 }], sd: 1, bm: 100 + n, tuFix: { id: tid, r: [3, 2] } })); } t = t0 + .25; continue; }
          const [d, dots] = pick([[1, 0], [2, 1], [2, 0], [4, 1], [4, 0], [8, 1], [8, 0], [16, 0]].filter(([d, o]) => (o ? 1.5 : 1) / d <= goal - t + 1e-9)), rest = r() < .12, p = Math.floor(r() * 9) + (two ? (v ? -4 : 4) : 0), h = r() < .25 ? [p, p + 2 + Math.floor(r() * 3)] : [p];
          m.ev.push(note({ k: rest ? 'r' : 'n', d, dots, h: rest ? [] : h.map(p => ({ p, a: r() < .12 ? pick(['sharp', 'flat', 'nat']) : null, t: 0 })), ar: r() < .1 ? [pick(['stacc', 'accent', 'tenuto', 'fermata'])] : null })); t += (dots ? 1.5 : 1) / d;
        }
        if (r() < bad) { t = cap * 1.04; m.ev.push(note({ d: pick([4, 8, 16]), h: [{ p: 4, a: null, t: 0 }], sd: 0, vd: 0 })); }
      }
    }
    doc.ms.push(m);
  }
  const N = doc.ms.flatMap(m => m.ev.filter(e => e.k === 'n' && e.row === 0 && !e.vd));
  for (let i = 0; i < 2; i++) { const a = Math.floor(r() * (N.length - 3)); if (a >= 0 && N[a + 2]) doc.slurs.push([N[a].id, N[a + 2].id]); }
  E.solveAll(doc); return doc;
}

/** ScanScore で直したように、いくつかの所を変える */
export function mutate(E, doc, seed, times = 3) {
  const D = structuredClone(doc), r = rng(seed * 77 + 5), R = n => Math.floor(r() * n), pick = a => a[R(a.length)]; let k = 0;
  for (let i = 0; i < times; i++) {
    const mi = R(D.ms.length), m = D.ms[mi], e = pick(m.ev.filter(e => e.k === 'n' && !e.tuFix)), w = R(12);
    if (w < 3 && e) e.h.forEach(h => { h.p += pick([-1, 1, 2]); }); else if (w === 3 && e) e.h[0].a = pick(['sharp', 'flat', 'nat', null]);
    else if (w === 4 && e) { m.ev = m.ev.filter(z => z !== e); D.slurs = D.slurs.filter(s => !s.includes(e.id)); }
    else if (w === 5 && e && e.d < 8 && !e.dots) { e.d *= 2; m.ev.push({ ...structuredClone(e), id: 'z' + seed + '_' + (++k), x: e.x + 8 }); }
    else if (w === 6 && e) e.ar = e.ar ? null : ['stacc'];
    else if (w === 7 && D.ms.length > 3) { const [o] = D.ms.splice(mi, 1); if (o.ts && D.ms[mi] && !D.ms[mi].ts) D.ms[mi].ts = o.ts; const has = new Set(D.ms.flatMap(m => m.ev.map(e => e.id))); D.slurs = D.slurs.filter(s => s.every(id => has.has(id))); }
    else if (w === 8) { const c = structuredClone(m); c.ts = c.key = null; c.bl = c.br = ''; for (const e of c.ev) { e.id = 'z' + seed + '_' + (++k); e.h.forEach(h => { h.p++; }); } if (m.br) { c.br = m.br; m.br = ''; } D.ms.splice(mi + 1, 0, c); }
    else if (w === 9) m.key = pick([1, -1, 3]); else if (w === 10) { if (D.slurs.length && R(2)) D.slurs.pop(); else m.br = m.br ? '' : 'dbl'; }
    else if (w === 11) { D.tempo = 60 + R(60); D.title += '改'; D.parts[0].name += '′'; }
  }
  E.solveAll(D, new Set(D.ms.map((_, i) => i))); return D;
}
