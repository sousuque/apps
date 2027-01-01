// 以前の楽譜を、直す前の版（/__base/）と今の版で開き、PDF・PNG・音声・描き直しの速さを比べる
import fs from 'node:fs';
import { ready, OUT, wait } from '../lib.mjs';
import { loadBase, oldScores } from '../base.mjs';
const B = loadBase('demoScore,newScore,writeNotes,buildIndex,isDrum,CLEFS,INST,TABS,DRUM_POS,putEvent,makeTuplet,deleteSel,toggleArt,addSpan,setLyric,addGrace,toggleTie,setBarAttr,setTimeSig,prune,tidy,checkScore');
const NEW = '/scorenoter/', OLD = '/__base/scorenoter/';
// ページの中で動く：PDF の中身と、PNG の画素
const files = async s => {
  const S = checkScore(JSON.parse(s)), L = layoutScore(S), hex = async b => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map(v => v.toString(16).padStart(2, '0')).join('');
  const pdf = await (await writePDF(L.pages.map(pg => ({ pg, fam: S.layout.font })), S.title)).arrayBuffer(), cv = await createImageBitmap(await pagePNG(L.pages[0], S.layout.font, 100, true)), c = new OffscreenCanvas(cv.width, cv.height), x = c.getContext('2d'); x.drawImage(cv, 0, 0);
  return { pdf: await hex(pdf), png: await hex(x.getImageData(0, 0, c.width, c.height).data.buffer), svg: await hex(new TextEncoder().encode(fileSVG(L.pages[0], S.layout.font, 'x', true))) };
};
const sound = async s => { const S = checkScore(JSON.parse(s)), d = await renderSong(S, perform(S), { sr: 22050 }), C = Array.isArray(d) ? d : [d], st = 2205; return C.map(d => { const o = []; for (let i = 0; i + st <= d.length; i += st) { let e = 0; for (let k = i; k < i + st; k++) e += d[k] * d[k]; o.push(Math.sqrt(e / st)); } return o; }); };
export default {
  async 以前の楽譜のPDFとPNGとSVG(R, open) {
    const a = await ready(open, NEW), b = await ready(open, OLD); let n = 0;
    for (const [name, s] of oldScores(B, 12)) { const x = await a.ev(files, s), y = await b.ev(files, s); if (R.eq(name + ' が同じ', x, y)) n++; }
    R.note(`${n} 曲が、PDF・PNG・SVG とも 1 バイトずつ同じ`);
  },
  async 以前の楽譜の音(R, open) {
    const a = await ready(open, NEW), b = await ready(open, OLD); let worst = 0;
    for (const [name, s] of oldScores(B, 5)) { const x = await a.ev(sound, s), y = (await b.ev(sound, s))[0]; for (const c of x) { R.eq(name + ' の長さ', c.length, y.length); const rms = L => Math.sqrt(L.reduce((a, v) => a + v * v, 0) / L.length), d = 20 * Math.log10(rms(c) / rms(y)); worst = Math.max(worst, Math.abs(d)); R.is(name + ' の大きさが、計算で作っていた前の音と近い', Math.abs(d) < 7, d); R.is(name + ' の鳴っていた所は、今も鳴る', c.every((v, i) => y[i] < .01 || Math.max(v, c[i + 1] || 0, c[i - 1] || 0) > .0008)); } }
    R.note('大きさの違いは、いちばん大きい所で ' + worst.toFixed(1) + ' dB');
  },
  async 描き直しの速さ(R, open) {
    const S = B.newScore({ insts: Array(10).fill('violin'), bars: 100 }); for (let p = 0; p < 10; p++) B.writeNotes(S, p, 0, 0, 0, Array(100).fill('c5/8 d5/8 e5/8 f5/8 g5/4 a5/4').join('|')); const s = JSON.stringify(S), T = { [NEW]: [], [OLD]: [] };
    const P = {}; for (const u of [NEW, OLD]) { P[u] = await ready(open, u); await P[u].ev(s => { openScore(checkScore(JSON.parse(s))); }, s); }
    for (let i = 0; i < 8; i++) for (const u of [NEW, OLD]) { await P[u].front(); await wait(120); const t = await P[u].ev(async () => { const ids = E.ix.seq['3.0.0'], L = []; for (let i = 0; i < 6; i++) { E.sel = [{ id: ids[40 + i].e.id }]; const t = performance.now(); doMove('dia', i % 2 ? 1 : -1); void document.body.offsetHeight; L.push(performance.now() - t); await new Promise(r => setTimeout(r, 20)); } return L; }); if (i) T[u].push(...t); }
    const mid = L => [...L].sort((a, b) => a - b)[L.length >> 1], n = mid(T[NEW]), o = mid(T[OLD]); R.note(`1 回の編集から描き直しまで：今 ${n.toFixed(0)} ミリ秒、前 ${o.toFixed(0)} ミリ秒（真ん中の値）`); R.is('直す前より 3 割を超えて遅くならない', n < o * 1.3 + 5, { n, o });
  },
};
