// src の JS をひとつの空間で読み込み、テストから使えるようにする
import fs from 'node:fs';
import vm from 'node:vm';

export function load(files, names, extra = {}) {
  const src = files.map(f => fs.readFileSync(new URL('../src/' + f, import.meta.url), 'utf8')).join('\n');
  const ctx = vm.createContext({ console, TextEncoder, TextDecoder, Blob, Response, DecompressionStream, CompressionStream, setTimeout, performance, Uint8Array, ArrayBuffer, DataView, ...extra });
  return vm.runInContext(src + `\n;({${names}})`, ctx);
}

/** 声部を "g4/4 …" の文字に戻す（比べるため） */
export const show = (M, S, pi = 0, si = 0, vi = 0) => S.measures.map(m => (m.st[S.parts[pi].id][si].v[vi] || []).map(e =>
  (e.mr ? 'R' : e.r ? 'r' : e.n.map(n => 'cdefgab'[n.p % 7] + ({ '-1': 'b', 1: '#' }[n.a] || '') + Math.floor(n.p / 7)).join('+')) +
  (e.mr ? '' : '/' + e.d + '.'.repeat(e.dots || 0)) + (e.n && e.n[0].t ? '~' : '') + (e.tu ? 'T' + (e.tu.up ? 'T' + (e.tu.up.up ? 'T' : '') : '') : '')).join(' ')).join(' | ');

/** どの声部も小節の長さちょうどか */
export function assertFull(M, S) {
  const at = M.attrs(S), ids = new Set();
  S.measures.forEach((m, mi) => S.parts.forEach(p => m.st[p.id].forEach((c, si) => c.v.forEach((L, vi) => {
    if (L == null && vi) return; // 使っていない途中の声部
    const t = L.reduce((a, e) => a + M.evTicks(e, at[mi].cap), 0);
    if (Math.abs(t - at[mi].cap) > .01) throw new Error(`${mi + 1} 小節 ${p.id}.${si}.${vi}: ${t} != ${at[mi].cap}`);
    for (const e of L) { if (ids.has(e.id)) throw new Error('id の重複 ' + e.id); ids.add(e.id); }
  }))));
}
