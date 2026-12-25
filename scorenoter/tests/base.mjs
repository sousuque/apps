// 直す前の版（第 7 回の前、183b4a4）の src を読み込む。以前の楽譜が同じ見た目・同じ音のままかを比べるため
import vm from 'node:vm';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const BASE = '183b4a4';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const FILES = ['10-glyphs.js', '20-model.js', '30-perform.js', '35-song.js', '40-layout.js', '50-render.js', '55-film.js', '60-musicxml.js'];
export function loadBase(names) {
  const src = FILES.map(f => execFileSync('git', ['show', `${BASE}:scorenoter/src/${f}`], { cwd: ROOT, maxBuffer: 1 << 26, encoding: 'utf8' })).join('\n');
  return vm.runInContext(src + `\n;({${names}})`, vm.createContext({ console, TextEncoder, TextDecoder, Blob, Response, DecompressionStream, CompressionStream, setTimeout, performance, Uint8Array, ArrayBuffer, DataView }));
}

// 歌詞とコードネームは声部 1 だけに付ける。直す前の版は、小節の頭で 2 つの声部に付いていると組版が止まるため
/** 以前の版の操作だけで、いろいろな記号の入った楽譜を作る。戻り値は JSON の文字列 */
export function oldScores(B, count = 40) {
  let seed = 4242; const R = n => (seed = (seed * 48271) % 2147483647) % n, pick = L => L[R(L.length)], out = [];
  const demo = B.demoScore(); out.push(['見本', JSON.stringify(demo)]);
  const SETS = [['flute'], ['piano'], ['voice', 'piano'], ['guitar', 'ebass', 'drums'], ['clarinet', 'asax', 'horn', 'cbass'], ['violin', 'violin', 'viola', 'cello'], ['harp', 'timpani', 'recorder']];
  for (let k = 0; k < count; k++) {
    const insts = SETS[k % SETS.length], ts = pick([{ n: 4, d: 4 }, { n: 3, d: 4 }, { n: 6, d: 8 }, { n: 7, d: 8 }, { n: 2, d: 2, sym: 'cut' }]), S = B.newScore({ title: '楽譜 ' + k, composer: 'A', insts, bars: 8 + R(10), key: R(15) - 7, ts, bpm: 60 + R(120), pickup: R(5) ? null : { n: 1, d: ts.d } });
    if (k % 3 === 0) for (const p of S.parts) if (B.TABS[p.inst]) p.tab = 1;
    for (let q = 0; q < 260; q++) {
      const ix = B.buildIndex(S), L = [...ix.map.values()], o = L[R(L.length)], w = R(20), ids = L.filter(x => x.k === o.k && x.i >= o.i && x.i < o.i + 2 + R(6)).map(x => x.e.id), drum = B.isDrum(S.parts[o.pi]), top = B.CLEFS[B.INST[S.parts[o.pi].inst].clefs[o.si] || 'G'].top;
      const note = () => drum ? { p: pick(B.DRUM_POS), a: 0 } : { p: top - 8 + R(12), a: R(6) ? 0 : R(3) - 1 };
      if (w < 7) B.putEvent(S, { ...o, vi: R(4) ? 0 : 1, t: o.t }, { d: pick([1, 2, 4, 4, 8, 8, 8, 16, 16, 32]), dots: R(4) ? 0 : 1 + R(2), n: Array.from({ length: R(4) ? 1 : 2 + R(3) }, note).filter((n, i, A) => A.findIndex(z => z.p === n.p) === i).sort((a, b) => a.p - b.p) });
      else if (w === 7) B.makeTuplet(S, o.e.id, pick([2, 3, 3, 3, 5, 6, 7])); else if (w === 8 && R(3) === 0) B.deleteSel(S, [{ id: o.e.id }]); else if (w === 9) B.toggleArt(S, ids, pick(['stacc', 'tenuto', 'accent', 'marcato', 'stiss', 'fermata', 'trill', 'turn', 'prall', 'mordent', 'upbow', 'downbow', 'arpeggio', 'breath']));
      else if (w === 10) B.addSpan(S, pick(['slur', 'slur', 'cresc', 'dim', '8va', '8vb', '15ma', 'ped', 'rit', 'accel']), ids); else if (w === 11 && o.e.n) o.e.dy = pick(['pp', 'p', 'mf', 'f', 'sfz', 'fp']); else if (w === 12 && o.e.n && !o.vi) B.setLyric(o.e, R(3), { t: pick(['あ', 'long', 'さ']), ...(R(2) ? { h: 1 } : {}) });
      else if (w === 13 && !o.vi) o.e.ch = pick(['C', 'F#m7b5/A', 'Bb7', 'Gsus4']); else if (w === 14 && o.e.n) o.e.tx = 'dolce'; else if (w === 15 && o.e.n) B.addGrace(S, [{ id: o.e.id }], !!R(2)); else if (w === 16) B.toggleTie(S, [{ id: o.e.id }]);
      else if (w === 17 && o.e.n) { if (R(2)) o.e.stem = pick(['up', 'down']); else o.e.bm = pick(['break', 'join']); if (!drum && R(2)) o.e.n[0].fg = '' + (1 + R(5)); if (!drum && R(3) === 0) o.e.n[0].ac = pick(['show', 'paren']); }
      else if (w === 18) { const m = S.measures[R(S.measures.length)], z = R(9); if (z === 0) m.rs = true; else if (z === 1) { m.re = 2; delete m.bl; } else if (z === 2) m.reh = 'B'; else if (z === 3) m.tempo = { bpm: 50 + R(120), d: 4, dots: 0, txt: R(2) ? 'Allegro' : '' }; else if (z === 4) m.mark = pick(['segno', 'coda', 'fine', 'tocoda']); else if (z === 5) m.vo = [1 + R(2)]; else if (z === 6) m.bl = pick(['double', 'dashed']); else if (z === 7) m.brk = pick(['line', 'page']); else m.jump = pick(['dc', 'dcfine', 'ds']); }
      else if (w === 19 && R(6) === 0) { const mi = R(S.measures.length), z = R(3); if (z === 0) B.setBarAttr(S, mi, 'key', R(9) - 4); else if (z === 1) B.setTimeSig(S, mi, pick([{ n: 4, d: 4 }, { n: 3, d: 4 }, { n: 5, d: 8 }])); else if (!drum) S.measures[mi].st[S.parts[o.pi].id][o.si].clef = pick(['G', 'F', 'C']); }
    }
    B.prune(S); for (let i = 0; i < S.measures.length; i++) B.tidy(S, i);
    if (k % 4 === 1) Object.assign(S.layout, { staff: 6, density: 1.2, perSys: 3, mrest: 2 }); if (k % 5 === 2) Object.assign(S.layout, { land: 1, font: 'gothic', nums: 0, names: 0 });
    out.push(['楽譜 ' + k, JSON.stringify(B.checkScore(S))]);
  }
  return out;
}
