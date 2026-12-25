// 以前の楽譜が、直す前の版と同じ見た目・同じ音・同じファイルになるか
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';
import { loadBase, oldScores, FILES } from './base.mjs';
import { sort } from './marks.mjs';

const NAMES = 'demoScore,newScore,buildIndex,isDrum,CLEFS,INST,TABS,DRUM_POS,putEvent,makeTuplet,deleteSel,toggleArt,addSpan,setLyric,addGrace,toggleTie,setBarAttr,setTimeSig,prune,tidy,checkScore,layoutScore,pageSVG,perform,writeMidi,writeMusicXML,readMusicXML,scoreToSong,filmPlan,clone,evTicks';
const B = loadBase(NAMES), M = load(FILES, NAMES), scores = oldScores(B, +(process.env.COMPAT || 40));
const J = x => JSON.stringify(x, (k, v) => typeof v === 'number' ? +v.toFixed(6) : v);
/** 違うところの前後だけを見せる */
const same = (a, b, what) => { if (a === b) return; let i = 0; while (a[i] === b[i]) i++; assert.fail(`${what}（${i} 文字目）\n今 ${a.slice(Math.max(0, i - 160), i + 160)}\n前 ${b.slice(Math.max(0, i - 160), i + 160)}`); };

test('組版（総譜・パート譜・横に流す・実音）が、直す前と同じ', () => {
  for (const [name, s] of scores) for (const o of [{}, { parts: [0] }, { scroll: true, concert: true }]) {
    const a = M.layoutScore(M.checkScore(JSON.parse(s)), o), b = B.layoutScore(B.checkScore(JSON.parse(s)), o), f = L => J([L.pages.map(p => [p.w, p.h, p.items.filter(i => i.ops.length).map(i => [i.x, i.y, i.s, i.id ?? null, i.n ?? null, i.cls ?? null, i.ops])]), L.sys.map(q => [q.a, q.b, q.x0, q.x1, q.y0, q.y1, q.ys, q.bars]), [...L.ev].map(([k, v]) => [k, v.page, v.st, v.box, v.heads])]);
    same(f(a), f(b), `${name} ${J(o)}`);
  }
});
test('演奏と MIDI が、直す前と同じ', () => {
  for (const [name, s] of scores) { const a = M.perform(M.checkScore(JSON.parse(s))), b = B.perform(B.checkScore(JSON.parse(s))); same(J([a.notes, a.bars, a.segs, a.peds, a.secs]), J([b.notes, b.bars, b.segs, b.peds, b.secs]), name); same([...M.writeMidi(JSON.parse(s))].join(), [...B.writeMidi(JSON.parse(s))].join(), name + ' MIDI'); }
});
test('MusicXML が、直す前と同じ。前の版が書いたものも同じ楽譜に読める', () => {
  for (const [name, s] of scores) {
    const x = B.writeMusicXML(JSON.parse(s)); /* 線の番号は、ほかの声部の線と取り違えられないように、前の版より多く分けることがある */ const no = x => x.replace(/(<(?:slur|wedge|dashes|octave-shift)[^>]*) number="\d+"/g, '$1'); same(no(M.writeMusicXML(M.checkScore(JSON.parse(s)))), no(x), name);
    /* 印の付いた小節全体の休符は、前の版では普通の休符になっていた（今は小節全体の休符のまま）ので、同じとみなす。棒の向きと、小節全体の休符のフェルマータは、前の版では読んでいなかった */ const bar = L => L.every((e, i) => e.r && !e.tu && !(i && (e.ch || e.dy || e.tx)));
    /* 音符より前にある休符は、前の版ではまとめて書き直していた（今は元のまま）。音符と、印の付いた休符だけを、位置と一緒に比べる */ const quiet = L => { let t = 0; if (bar(L)) return [{ ...L[0], t: 0 }]; return L.map(e => { const r = { ...e, t: Math.round(t) }; t += M.evTicks(e, 0); return r; }).filter(e => !e.r || e.ch || e.dy || e.tx || e.mr); };
    const a = M.readMusicXML(x), b = B.readMusicXML(x); assert.equal(a.skipped, b.skipped, name); const f = S => J(sort([S.parts.map(p => [p.inst, p.name, p.staves, p.tab]), S.measures.map(({ st, ...m }) => [m, Object.values(st).map(c => c.map(z => [z.clef, z.v.map(L => L && quiet(L).map(({ id, tu, stem, ...e }) => [bar(L) ? { ...e, d: 1, mr: 1, dots: 0, ar: 0 } : e, tu ? [tu.n, tu.m, tu.d] : 0]))]))])]));
    same(f(a.S), f(b.S), name + ' 読み込み');
    /* 小節全体の休符で始まるか終わる線は、前の版では落ちることがあった。今は残るので、前より減っていないことを見る */ const left = a.S.spans.map(q => q.type); for (const q of b.S.spans) { const i = left.indexOf(q.type); assert.ok(i >= 0, name + ' 線 ' + q.type); left.splice(i, 1); }
  }
});
test('Melodix に渡す曲と、楽譜動画の中身が、直す前と同じ', () => {
  for (const [name, s] of scores.slice(0, 20)) { for (const tempo of ['keep', 'map', 'beat']) same(J(M.scoreToSong(JSON.parse(s), { tempo })), J(B.scoreToSong(JSON.parse(s), { tempo })), name + tempo); const f = R => J([R.dur, R.segs, R.runs, R.lines, R.head, R.pages.map(p => p.items.length), R.music]); same(f(M.filmPlan(JSON.parse(s), {})), f(B.filmPlan(JSON.parse(s), {})), name + ' 動画'); }
});
