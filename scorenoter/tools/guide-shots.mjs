// ガイド（guide.html）の、画面の写真を撮り直す（node tools/guide-shots.mjs [名前の一部]）。ヘッドレスの Chrome を 1 つ使い、画面の書体を読むためにネットにつなぐ
process.env.WEBFONT = '1';
import fs from 'node:fs';
const { start, menu, press, wait } = await import('../tests/lib.mjs');
const want = process.argv[2] || '', B = await start(), SC = 2;
const shots = {
  async screen(p) { await p.ev(() => { openScore(demoScore()); fitZoom(); }); await wait(2200); return [0, 0, 1280, 800]; },
  async input(p) {
    await p.ev(() => { const S = newScore({ title: 'きらきら星', composer: 'フランス民謡', insts: ['voice'], bars: 12 }); openScore(S); fitZoom(); writeNotes(E.S, 0, 0, 0, 0, 'c4/4 c4/4 g4/4 g4/4 | a4/4 a4/4'); commit('音'); E.last = E.ix.seq['0.0.0'][5].e.id; setInput(true); E.cur = { mi: 1, pi: 0, si: 0, vi: 0, t: PPQ * 2 }; E.dur = 4; E.sel = [{ id: E.last }]; markSel(); refresh(); });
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
