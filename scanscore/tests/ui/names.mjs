// 音名（ドレミ）を振る・音名入りの PDF
import { ready, done } from '../lib.mjs';
const demo = async (open, o) => { const p = await ready(open, o); await p.ev(() => document.querySelector('#hDemo').click()); await done(p); return p; };
const labels = p => p.ev(() => layoutNames(cx, A.doc, 0, A.nm).filter(q => q.row === 0).slice(0, 8).map(q => q.t + ({ 1: '♯', '-1': '♭' }[q.al] || '')).join(' '));
const over = p => p.ev(() => { const B = layoutNames(cx, A.doc, 0, A.nm).map(q => [q.x - (q.w + q.aw) * q.k * q.z / 200, q.x + (q.w + q.aw) * q.k * q.z / 200, q.y - q.z / 2, q.y + q.z / 2]); let n = 0; B.forEach((a, i) => B.slice(i + 1).forEach(b => { if (Math.min(a[1], b[1]) - Math.max(a[0], b[0]) > 2 && Math.min(a[3], b[3]) - Math.max(a[2], b[2]) > 2) n++; })); return n; });
const pressed = (p, id) => p.ev(id => $(id).getAttribute('aria-pressed') === 'true', id);
export default {
  async 音名を振る(R, open) {
    const p = await demo(open); R.is('はじめは出さない', !await p.ev(() => A.nm.on)); const px = () => p.ev(() => { draw(); return cv.toDataURL().length; }), a = await px();
    await p.click('#bName'); R.is('ボタンで出る', await p.ev(() => A.nm.on) && await pressed(p, '#bName')); R.is('画面が変わる', await px() !== a); R.eq('固定ド', await labels(p), 'ファ♯ ファ♯ ソ ラ ラ ソ ファ♯ ミ');
    await p.ev(() => $('#cNv').scrollIntoView({ block: 'center' })); await p.click('#cNv [data-v="1"]'); R.eq('移動ド（ニ長調）', await labels(p), 'ミ ミ ファ ソ ソ ファ ミ レ'); await p.click('#cNm [data-v=en]'); R.eq('CDE は移動しない', await labels(p), 'F♯ F♯ G A A G F♯ E'); R.is('CDE では読み方を出さない', !await p.ev(() => $('#cNv'))); await p.click('#cNm [data-v=ja]'); await p.click('#cNv [data-v=""]');
    for (const up of [false, true]) { await p.ev(u => setNames({ up: u }), up); for (const mode of ['scan', 'over', 'read']) { await p.ev(m => setMode(m), mode); await p.shot(`names-${mode}-${up ? 'up' : 'dn'}`); }
      R.eq('音名どうしが重ならない', await over(p), 0); }
    await p.ev(() => { A.sel = { t: 'ev', ids: [A.doc.ms[0].ev.find(e => e.row === 0).id], h: null }; movePitch(1); }); R.eq('音を直すと、音名も変わる', (await labels(p)).split(' ')[0], 'ソ'); await p.key('Ctrl+Z');
    await p.key('d'); R.is('D で消える', !await p.ev(() => A.nm.on)); await p.key('d'); await p.ev(() => save()); await p.goto('/scanscore/'); R.eq('次に開いても覚えている', await p.ev(() => [A.nm.on, A.nm.up, A.nm.lang]), [true, true, 'ja']);
  },
  async 混んだ小節(R, open) {
    const p = await demo(open); await p.ev(() => commit(D => { for (const i of [0, 5, 9]) { const m = D.ms[i], x0 = Math.min(...m.ev.map(e => e.x)); m.ev = m.ev.filter(e => e.row === 1); for (let k = 0; k < 16; k++) m.ev.push({ id: 'q' + i + '.' + k, row: 0, x: x0 + (m.x1 - x0 - 8) * k / 16, k: 'n', d: 16, dots: 0, h: [{ p: (k * 5 + i) % 11 - 1, a: k % 5 === 2 ? 'sharp' : null, t: 0 }, ...(i === 9 && k % 4 === 0 ? [{ p: (k * 5 + i) % 11 + 1, a: null, t: 0 }, { p: (k * 5 + i) % 11 + 3, a: null, t: 0 }] : [])], sd: 0, bm: 1 + (k >> 2), g: 0, ar: null, p: 1, fix: 1 }); } }, 'all'));
    for (const up of [false, true]) { await p.ev(u => { A.sel = null; setMode('read'); setNames({ on: true, up: u }); }, up); await p.shot('names-dense-' + (up ? 'up' : 'dn')); R.eq(`16 分音符と和音でも重ならない（${up ? '上' : '下'}）`, await over(p), 0); }
    const t = await p.ev(() => { const t0 = performance.now(); for (let i = 0; i < 20; i++) layoutNames(cx, A.doc, 0, A.nm); return (performance.now() - t0) / 20; }); R.is('位置の計算が速い', t < 12, t);
  },
  async 音名入りのPDF(R, open) {
    const p = await demo(open);
    for (const [i, paper] of ['scan', 'read'].entries()) { await p.ev(() => exportDlg('pdf')); await p.click(`#xP [data-v=${paper}]`); await p.click('#dlg button[type=submit]'); await p.until(n => __made.length > n, i);
      const r = await p.ev(async i => { const f = __made[i], d = await openPDF(new Uint8Array(await f.arrayBuffer())), g = await pdfPage(d, 1); let k = 0; for (const v of g.g) if (v < 128) k++; return [f.name.split('.').pop(), d.numPages, Math.round(g.W / g.H * 100), k > 20000, f.size]; }, i); R.eq(`${paper}：PDF として開けて、中身がある`, r.slice(0, 4), ['pdf', 1, 100, true]); console.log('  PDF', Math.round(r[4] / 1024) + 'KB');
      const b = await p.ev(async i => b64(__made[i]), i); (await import('node:fs')).writeFileSync((await import('../lib.mjs')).OUT + `/names-${paper}.pdf`, Buffer.from(b, 'base64')); }
    R.is('音名を出していなくても書き出せて、画面はそのまま', !await p.ev(() => A.nm.on)); await p.until(() => !$('#dlg').open); await p.key('Ctrl+E'); R.is('次も PDF を覚えている', await p.ev(() => $('#xF [data-v=pdf]').getAttribute('aria-pressed') === 'true' && !$('#xQ').hidden)); await p.click('#xF [data-v=mxl]'); R.is('ほかの形式では紙面を出さない', await p.ev(() => $('#xQ').hidden));
  },
  async 狭い画面の音名(R, open) { const p = await demo(open, { width: 390, height: 780, mobile: true }); await p.ev(() => $('#bName').scrollIntoView({ inline: 'center', block: 'nearest' })); await p.click('#bName'); R.is('押せる', await p.ev(() => A.nm.on)); R.is('横にはみ出さない', await p.ev(() => document.documentElement.scrollWidth <= innerWidth)); await p.shot('names-390'); },
};
