// 第 7 回で増えたものを、でたらめに混ぜた楽譜を作る（組版・演奏・MusicXML・取り消しのテストで使う）
export const NAMES = 'newScore,writeNotes,buildIndex,attrs,evTicks,nomTicks,tuChain,tuRoot,trPair,putEvent,makeTuplet,breakTuplet,setDuration,deleteSel,movePitch,copySel,pasteAt,setTimeSig,insertMeasures,deleteMeasures,addSpan,addGrace,setTrem,setCross,setAdj,setSpanAdj,clearAdj,setTempoAt,tempoAt,toggleArt,toggleTie,setLyric,setFret,checkScore,clone,prune,tidy,tabPos,strOf,unplayable,openStr,TUNINGS,TABS,INST,CLEFS,DRUM_POS,isDrum,midiOf,noteMidi,PPQ,WHOLE,changeInst,addPart,removePart,transposeSel,VOICES,HARM,fretMax,tk,nextNote,SPAN_FAM';
export function random(M, seed0, { insts = ['piano', 'guitar', 'violin'], bars = 6, steps = 300, ts = { n: 4, d: 4 }, check } = {}) {
  let seed = seed0; const R = n => (seed = (seed * 48271) % 2147483647) % n, pick = L => L[R(L.length)];
  const S = M.newScore({ title: 'でたらめ ' + seed0, insts, bars, ts, bpm: 60 + R(1000) / 10 });
  for (const p of S.parts) if (M.TABS[p.inst]) { p.tab = 1 + R(2); if (R(2)) p.capo = 1 + R(4); if (R(2)) p.tun = [...pick(M.TUNINGS[p.inst].slice(1))[1]]; }
  for (let k = 0; k < steps; k++) {
    const ix = M.buildIndex(S), L = [...ix.map.values()], o = L[R(L.length)], w = R(34), ids = ix.seq[o.k].slice(o.i, o.i + 1 + R(6)).map(x => x.e.id), P = S.parts[o.pi], drum = M.isDrum(P), top = M.CLEFS[M.INST[P.inst].clefs[o.si] || 'G'].top - (M.INST[P.inst].tr[1] === 12 ? 7 : 0);
    const note = () => drum ? { p: pick(M.DRUM_POS), a: 0 } : { p: top - 8 + R(11), a: R(6) ? 0 : R(3) - 1 };
    if (w < 9) M.putEvent(S, { ...o, vi: R(3) ? 0 : R(M.VOICES), t: o.t }, { d: pick([1, 2, 4, 4, 8, 8, 16, 16, 32, 64]), dots: R(4) ? 0 : 1 + R(2), n: Array.from({ length: R(3) ? 1 : 2 + R(3) }, note).filter((n, i, A) => A.findIndex(z => z.p === n.p) === i).sort((a, b) => a.p - b.p) });
    else if (w < 12) M.makeTuplet(S, o.e.id, 2 + R(8)); else if (w === 12) M.breakTuplet(S, o.e.id); else if (w === 13) M.setDuration(S, o.e.id, pick([2, 4, 8, 16, 64]), R(2)); else if (w === 14) M.deleteSel(S, [{ id: o.e.id }]);
    else if (w === 15) { const c = M.copySel(S, ids); M.pasteAt(S, c, o.pi, o.si, pick(L).abs); } else if (w < 18) M.setTrem(S, ids, 1 + R(4), !!R(2)); else if (w < 20) M.setCross(S, ids, pick([0, 1, null]));
    else if (w < 23) M.addSpan(S, pick(['gliss', 'slide', 'hop', 'pm', 'ring', 'slur', '8va', 'ped', 'cresc', 'rit']), ids); else if (w === 23) { o.e.rn = pick(['I', 'V65/V', 'ii°6', '♭VII', 'viiø7']); } else if (w === 24) { o.e.fb = pick(['6', '6 4, 5 3', '#6 4 3', 'b7 _', '9 8', '5+', '6/ 5']); }
    else if (w === 25) M.toggleArt(S, ids, pick(['iturn', 'turn', 'vib', 'tap', 'stacc', 'fermata', 'trill'])); else if (w === 26 && o.e.n && !drum) { const n = pick(o.e.n), z = R(4); if (z === 0) n.bd = { a: pick([1, 2, 3]), ...(R(2) ? { r: 1 } : {}), ...(R(3) ? {} : { p: 1 }) }; else if (z === 1) n.x = 1; else if (z === 2) n.hm = pick(['n', 'a']); else n.fg = '2'; }
    else if (w === 27) M.setAdj(o.e, pick(['n', 'st', 'dy', 'rn', 'ly']), R(40) / 10 - 2, R(40) / 10 - 2); else if (w === 28 && S.spans.length) M.setSpanAdj(pick(S.spans), R(30) / 10 - 1.5, R(30) / 10 - 1.5); else if (w === 29) { const mi = R(S.measures.length), a = M.attrs(S)[mi]; M.setTempoAt(S, mi, Math.floor(R(1000) / 1000 * a.cap / 210) * 210, { bpm: 40 + R(16000) / 100, d: pick([4, 8, 2]), dots: R(2), txt: R(2) ? 'Più mosso' : '' }); }
    else if (w === 30 && o.e.n) { if (R(2)) M.setLyric(o.e, 0, { t: 'ら' }); else o.e.dy = 'mf'; } else if (w === 31 && R(5) === 0) M.setTimeSig(S, R(S.measures.length), pick([{ n: 4, d: 4 }, { n: 3, d: 4 }, { n: 6, d: 8 }])); else if (w === 32) M.addGrace(S, [{ id: o.e.id }], !!R(2)); else if (w === 33) M.toggleTie(S, [{ id: o.e.id }]);
    if (R(8) === 0) M.movePitch(S, ids.map(id => ({ id })), pick(['dia', 'semi', 'oct']), R(2) ? 1 : -1); if (S.measures.length > 30) M.deleteMeasures(S, 12, S.measures.length - 1); if (check) check(S, k, w);
  }
  for (let i = 0; i < S.measures.length; i++) M.tidy(S, i); M.prune(S); return S;
}
/** 比べるための形。番号（id・連符の番号）を、並びの順番に置き換える */
export function plain(M, S) {
  const ix = M.buildIndex(S), no = new Map(); for (const k of Object.keys(ix.seq).sort()) for (const o of ix.seq[k]) no.set(o.e.id, k + '#' + o.i);
  const strip = (e, tus) => { const { id, tu, ...r } = e; return { ...r, ...(tu ? { tu: M.tuChain(tu).map(u => { if (!tus.has(u.i)) tus.set(u.i, tus.size); return [tus.get(u.i), u.n, u.m, u.d]; }) } : {}) }; };
  return sort(JSON.parse(JSON.stringify({ parts: S.parts.map(({ id, ...p }) => p), bars: S.measures.map(({ st, ...m }) => ({ ...m, st: S.parts.map(p => st[p.id].map(c => ({ ...c, v: c.v.map(L => { const t = new Map(); return L && L.map(e => strip(e, t)); }) }))) })), spans: S.spans.map(({ id, a, b, ...s }) => ({ ...s, a: no.get(a), b: no.get(b) })).sort((x, y) => JSON.stringify([x.type, x.a, x.b]) < JSON.stringify([y.type, y.a, y.b]) ? -1 : 1) })));
}
/** 項目の順番をそろえる */
export const sort = o => Array.isArray(o) ? o.map(sort) : o && typeof o === 'object' ? Object.fromEntries(Object.keys(o).sort().map(k => [k, sort(o[k])])) : o;
