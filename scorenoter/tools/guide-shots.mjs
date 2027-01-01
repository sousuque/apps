// ガイド（guide.html）の、画面の写真を撮り直す（node tools/guide-shots.mjs [名前の一部]）。ヘッドレスの Chrome を 1 つ使い、画面の書体を読むためにネットにつなぐ
process.env.WEBFONT = '1';
import fs from 'node:fs';
const { start, menu, press, wait } = await import('../tests/lib.mjs');
const want = process.argv[2] || '', B = await start(), SC = 2;
/* 「きらきら星」。n 小節目まで音を入れ、コードネームは c 個まで付ける */
const star = (p, n, c, all) => p.ev((n, c, all) => { const S = newScore({ title: 'きらきら星', composer: 'フランス民謡', insts: ['voice'], bars: 12, bpm: 100 }), A = 'c4/4 c4/4 g4/4 g4/4 | a4/4 a4/4 g4/2 | f4/4 f4/4 e4/4 e4/4 | d4/4 d4/4 c4/2', B = 'g4/4 g4/4 f4/4 f4/4 | e4/4 e4/4 d4/2', a = writeNotes(S, 0, 0, 0, 0, [A, B, B, A].join(' | ').split(' | ').slice(0, n).join(' | ')), e = i => buildIndex(S).map.get(a[i]).e; [[0, 'C'], [4, 'F'], [6, 'C'], [7, 'F'], [9, 'C'], [11, 'G7'], [13, 'C']].slice(0, c).forEach(([i, t]) => { e(i).ch = t; if (all && a[i + 28]) e(i + 28).ch = t; }); if (all) { e(0).dy = 'mf'; e(14).dy = 'p'; e(28).dy = 'mf'; const ly = [...'ドドソソララソ', 'ファ', 'ファ', ...'ミミレレド'], m = ['ソ', 'ソ', 'ファ', 'ファ', 'ミ', 'ミ', 'レ']; [...ly, ...m, ...m, ...ly].forEach((t, i) => setLyric(e(i), 0, { t })); } openScore(checkScore(S)); togglePanels(); setZoom(1); work.scrollTop = 0; }, n, c, !!all);
/* 紙の上の範囲。組段 a〜b */
const sysBox = (p, a, b, top = 0, bot = 0) => p.ev((a, b, top, bot) => { const x = E.L.sys[a], y = E.L.sys[b], r = pageEls[0].box.getBoundingClientRect(), k = pxmm(); return [Math.round(r.x), Math.round(r.y + (x.top - 3 + top) * k), Math.round(r.width), Math.round((y.bot - x.top + 6 - top + bot) * k)]; }, a, b, top, bot);
const shots = {
  async chord(p) { await star(p, 4, 5); await p.ev(() => { setSel([{ id: E.ix.seq['0.0.0'].filter(o => o.e.n)[11].e.id }]); startText('ch'); }); await p.type('G7'); await wait(300); return sysBox(p, 0, 0, -2); },
  async select(p) { await star(p, 6, 7); await p.ev(() => selectBars(4, 5, 0, 0)); await wait(300); return sysBox(p, 0, 1); },
  async context(p) { await star(p, 12, 7, true); await p.ev(() => selectBars(1, 1, 0, 0)); const q = await p.ev(() => { const x = xAt(E.L, 1, PPQ), r = pageEls[0].box.getBoundingClientRect(), k = pxmm(); return [r.x + x.x * k + 8, r.y + (x.sys.ys[0] + 2) * k]; }); await p.click(...q, { button: 'right' }); await wait(400); return [q[0] - 260, q[1] - 110, 718, 560]; },
  async page(p) { await p.ev(() => { openScore(demoScore()); for (const i of ['i-note', 'i-mark', 'i-text', 'i-bar', 'i-lay']) secOpen[i] = false; secOpen['i-song'] = secOpen['i-page'] = true; refreshRight(); document.querySelector('#pn-i-song').parentNode.scrollIntoView(); }); await wait(500); return [980, 85, 300, 689]; },
  async screen(p) { await p.ev(() => { openScore(demoScore()); fitZoom(); }); await wait(2200); return [0, 0, 1280, 800]; },
  async input(p) {
    await p.ev(() => { const S = newScore({ title: 'きらきら星', composer: 'フランス民謡', insts: ['voice'], bars: 12 }); openScore(S); fitZoom(); writeNotes(E.S, 0, 0, 0, 0, 'c4/4 c4/4 g4/4 g4/4 | a4/4 a4/4'); commit('音'); fGo({ mi: 1, pi: 0, si: 0, vi: 0, t: PPQ * 2 }); });
    await wait(2200); return [0, 48, 980, 300];
  },
  async parts(p) { await p.ev(() => { const S = newScore({ insts: ['voice', 'piano', 'cello'], bars: 4 }); autoPan(S); openScore(S); }); await wait(300); const h = await p.ev(() => { const r = document.querySelector('#lBody > div').getBoundingClientRect(); return Math.ceil(r.bottom - 85 + 12); }); return [0, 85, 260, Math.min(h, 480)]; },
  async export(p) { await p.ev(() => { openScore(newScore({ title: 'きらきら星', insts: ['voice'], bars: 12 })); LS.set('export', { fmt: 'pdf' }); }); await p.key('Ctrl+Shift+S'); await wait(400); return p.ev(() => { const r = document.querySelector('dialog').getBoundingClientRect(); return [r.x - 1, r.y - 1, r.width + 2, r.height + 2]; }); },
  async record(p) { await p.ev(() => { openScore(newScore({ insts: ['piano'], bars: 4 })); recordDlg(true); }); await wait(400); return p.ev(() => { document.activeElement.blur(); const r = document.querySelector('dialog').getBoundingClientRect(); return [r.x - 1, r.y - 1, r.width + 2, r.height + 2]; }); },
  async 'ex-tab'(p) {
    await p.ev(() => { const S = newScore({ insts: ['eguitar'], bars: 4, bpm: 100 }), a = writeNotes(S, 0, 0, 0, 0, 'a4/4 b4/8 a4/8 g4/8 a4/8 g4/8 e4/8 | d4/8 e4/8 g4/4 a4/2 | e3/8 e3/8 e3/8 e3/8 g3/8 e3/8 a3/4 | e2+b2+e3+g3+b3+e4/1'), e = i => buildIndex(S).map.get(a[i]).e; S.parts[0].tab = 2; S.layout.nums = 0; delete S.measures[0].tempo; e(0).n[0].bd = { a: 2 }; e(1).n[0].bd = { a: 2, r: 1 }; addSpan(S, 'hop', a.slice(3, 5)); addSpan(S, 'hop', a.slice(4, 6)); addSpan(S, 'slide', a.slice(6, 8)); e(10).ar = ['vib']; addSpan(S, 'pm', a.slice(11, 17)); e(18).ar = ['arpeggio']; openScore(checkScore(S)); E.S.measures[0].tempo = { bpm: 100, d: 4, dots: 0, txt: '' }; relayout(); togglePanels(); setZoom(1.15); setSel([]); work.scrollTop = 0; });
    await wait(500); return p.ev(() => { const s = E.L.sys[0], r = pageEls[0].box.getBoundingClientRect(), k = pxmm(); return [r.x + (s.x0 - 3) * k, r.y + (s.top - 2) * k, (s.x1 - s.x0 + 6) * k, (s.bot - s.top + 4) * k]; });
  },
};
try {
  for (const [name, fn] of Object.entries(shots)) {
    if (want && !name.includes(want)) continue;
    const p = await B.open('/scorenoter/', { width: 1280, height: 800 }); await p.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: SC, mobile: false }); await p.ev(async () => { localStorage.setItem('scorenoter.toured', 'true'); await document.fonts.ready; });
    const [x, y, width, height] = await fn(p); await p.ev(() => Promise.all([document.fonts.load('300 13px "Zen Kaku Gothic New"', document.body.innerText.slice(0, 3000)), document.fonts.load('500 13px "Zen Kaku Gothic New"', document.body.innerText.slice(0, 3000))])); await wait(500);
    const { data } = await p.send('Page.captureScreenshot', { format: 'webp', quality: 82, clip: { x, y, width, height, scale: 1 } }); fs.writeFileSync(new URL(`../guide-img/${name}.webp`, import.meta.url), Buffer.from(data, 'base64')); console.log(name, Math.round(width * SC), Math.round(height * SC), p.errors.slice(0, 2).join()); await p.close();
  }
} finally { await B.stop(); }
process.exit(0);
