// 読み取り・編集・保存・書き出し
import { ready, done, wait } from '../lib.mjs';
const demo = async (open, o) => { const p = await ready(open, o); await p.ev(() => document.querySelector('#hDemo').click()); await done(p); return p; };
const pt = (p, mi, row, k) => p.ev((mi, row, k) => { const m = A.doc.ms[mi], e = m.ev.filter(e => e.row === row).sort((a, b) => a.x - b.x)[k], f = rowF(A.doc, m, row), r = work.getBoundingClientRect(); return [r.left + A.x + e.x * A.z, r.top + A.y + yAt(f, e.x, e.h[0].p) * A.z]; }, mi, row, k);
const melody = p => p.ev(() => resolve(A.doc).filter(n => n.row === 0).map(n => [n.midi, n.on / TQ, n.dur / TQ].join('/')).join(' '));
const A1 = '66 66 67 69 69 67 66 64 62 62 64 66', END = '64/1.5 62/0.5 62/2';
const want = () => { let t = 0; return `${A1} 66/1.5 64/0.5 64/2 ${A1} ${END} 64 64 66 62 64 66/0.5 67/0.5 66 62 64 66/0.5 67/0.5 66 64 62 64 69/2 ${A1} ${END}`.split(' ').map(v => { const [m, d = 1] = v.split('/').map(Number), s = [m, t, d].join('/'); t += d; return s; }).join(' '); };
const setSel = (p, sel, v) => p.ev((s, v) => { const e = $(s); e.value = v; e.dispatchEvent(new Event('change')); }, sel, v);
export default {
  async 見本を正しく読む(R, open) { const p = await demo(open); R.eq('メロディーの高さ・位置・長さ', await melody(p), want()); R.eq('小節・拍子・調', await p.ev(() => [A.doc.ms.length, tsAt(A.doc, 0).n, tsAt(A.doc, 0).d, ...new Set(A.doc.sys.flatMap(s => s.rows.map(r => r.key)))]), [16, 4, 4, 2]); R.eq('大譜表が 1 パート', await p.ev(() => A.doc.parts.map(p => p.rows)), [[0, 1]]); },
  async 音符を直す(R, open) {
    const p = await demo(open), g = () => p.ev(() => selEv().map(([e]) => [e.h.map(h => h.midi), e.d, e.dots || 0, e.on / TQ])); const before = await melody(p);
    await p.click(...await pt(p, 1, 0, 1)); R.eq('選ぶ', (await g())[0], [[67], 4, 0, 1]);
    await p.key('Up'); R.eq('↑ で 1 音上がる', (await g())[0][0], [69]); await p.key('Shift+Down'); R.eq('Shift+↓ で 1 オクターブ下がる', (await g())[0][0], [57]); await p.key('Ctrl+Z'); await p.key('Ctrl+Z'); R.eq('取り消し', await melody(p), before); await p.key('Ctrl+Shift+Z'); R.eq('やり直し', (await g())[0][0], [69]); await p.key('Ctrl+Z');
    await p.click('#cA [data-v=sharp]'); R.eq('♯ を付ける', (await g())[0][0], [68]); await p.click('#cA [data-v=""]'); R.eq('外す', (await g())[0][0], [67]);
    await p.click('#cD [data-v="8"]'); R.eq('8 分にする', (await g())[0].slice(1), [8, 0, 1]); R.eq('拍が合わない小節に印が付く', await p.ev(() => A.doc.ms[1].warn), 1); await p.key('.'); R.eq('付点', (await g())[0][2], 1); await p.key('Ctrl+Z'); await p.key('Ctrl+Z'); R.eq('戻る', await melody(p), before);
    await p.key('Delete'); R.eq('削除', await p.ev(() => A.doc.ms[1].ev.filter(e => e.row === 0).length), 3); await p.key('Ctrl+Z');
    await p.click(...await pt(p, 9, 0, 1)); await p.click(...await pt(p, 9, 0, 3), { mods: 8 }); R.eq('Shift で足して選ぶ', (await g()).length, 2); await p.key('Escape'); R.eq('Esc で外れる', await p.ev(() => A.sel), null);
    await p.key('n'); await p.key('5'); const q = await p.ev(() => { const m = A.doc.ms[2], f = rowF(A.doc, m, 0), r = work.getBoundingClientRect(), e = m.ev.filter(e => e.row === 0)[0]; return [r.left + A.x + e.x * A.z, r.top + A.y + yAt(f, e.x, 6) * A.z]; }); await p.click(...q); R.eq('同じ長さの音符には和音として足す', (await g())[0][0], [62, 74]); await p.key('Ctrl+Z');
    await p.key('Escape'); await p.key('b'); const b = await p.ev(() => { const m = A.doc.ms[0], f = rowF(A.doc, m, 0), r = work.getBoundingClientRect(); return [r.left + A.x + m.x1 * A.z, r.top + A.y + yAt(f, m.x1, 4) * A.z]; }); await p.click(...b); R.eq('小節線を外す', await p.ev(() => A.doc.ms.length), 15); await p.key('Ctrl+Z'); await p.click(b[0] - 100, b[1]); R.eq('小節線を足す', await p.ev(() => A.doc.ms.length), 17); await p.key('Ctrl+Z'); R.eq('すべて戻る', await melody(p), before);
  },
  async 小節の設定(R, open) {
    const p = await demo(open); await p.ev(() => selBar(4, true)); await setSel(p, '#fKey', '0'); R.eq('5 小節から先の調だけ変わる', await p.ev(() => { const N = resolve(A.doc).filter(n => n.row === 0); return [0, 4, 12].map(m => N.find(n => n.m === m).midi); }), [66, 65, 65]);
    await setSel(p, '[data-clef="0"]', 'F'); R.eq('音部記号は、この段だけに効く', await p.ev(() => { const N = resolve(A.doc).filter(n => n.row === 0); return [4, 8].map(m => N.find(n => n.m === m).midi); }), [45, 64]);
    await setSel(p, '#fTs', '2/4'); R.is('拍子を変えると、合わない小節に印が付く', await p.ev(() => A.doc.ms[4].warn && A.doc.ms[15].warn && !A.doc.ms[3].warn)); for (let i = 0; i < 3; i++) await p.key('Ctrl+Z'); R.eq('取り消し', await melody(p), want());
    await p.ev(() => { A.sel = null; panel(); }); await p.click('[data-split="0"]'); R.eq('パートを分ける', await p.ev(() => A.doc.parts.map(p => p.rows)), [[0], [1]]); await p.click('[data-merge="0"]'); R.eq('まとめる', await p.ev(() => A.doc.parts.map(p => p.rows)), [[0, 1]]);
  },
  async 保存して開き直す(R, open) {
    const p = await demo(open); await p.click(...await pt(p, 0, 0, 0)); await p.key('Up'); const m = await melody(p); await p.until(() => $('#eState').textContent === '保存済み'); await p.goto('/scanscore/'); await p.until(() => $$('.rc').length === 1); await p.click('.rc .nm'); await p.until(() => A.doc && A.pages[0]?.bmp); R.eq('同じ中身', await melody(p), m);
    await p.key('Ctrl+S'); await p.until(() => __made.length); await p.click('#eHome'); await p.until(() => !$('#home').hidden); await p.ev(() => openFiles([__made[0]], false)); await p.until(() => A.doc && A.pages[0]?.bmp); R.eq('ファイルからも同じ', await melody(p), m); await p.until(() => $('#eState').textContent === '保存済み'); await p.click('#eHome'); await p.until(() => $$('.rc').length === 2);
    await p.click('.rc [data-del]'); await p.click('#dlg button[type=submit]'); await p.until(() => $$('.rc').length === 1); await p.click('.rc [data-ren]'); await p.fill('#dN', '新しい名前'); await p.click('#dlg button[type=submit]'); await p.until(() => $('.rc .nm').textContent === '新しい名前'); await p.click('.rc [data-dup]'); await p.until(() => $$('.rc').length === 2); R.is('複製・名前・削除', true);
    await p.ev(() => openFiles([new File(['{"app":"x"}'], 'a.scanscore')], false)); await p.until(() => __said.some(s => s.includes('作品を開けませんでした'))); R.is('壊れた作品は開かない', true);
  },
  async 書き出し(R, open) {
    const p = await demo(open); for (const [i, f] of ['musicxml', 'mxl', 'mid', 'midi'].entries()) { await p.key('Ctrl+E'); await p.click(`#xF [data-v=${f}]`); await p.click('#dlg button[type=submit]'); await p.until(n => __made.length > n, i); }
    const F = await p.ev(async () => { const o = []; for (const f of __made) o.push([f.name, String.fromCharCode(...new Uint8Array(await f.slice(0, 2).arrayBuffer()))]); return o; }); R.eq('名前と中身の頭', F.map(f => [f[0].split('.').pop(), f[1]]), [['musicxml', '<?'], ['mxl', 'PK'], ['mid', 'MT'], ['midi', 'MT']]); await p.until(() => __said.some(s => s.startsWith('書き出しました')));
    R.eq('XML として正しい', await p.ev(async () => { const d = new DOMParser().parseFromString(await __made[0].text(), 'application/xml'); return [d.querySelectorAll('parsererror').length, d.querySelectorAll('measure').length]; }), [0, 16]);
  },
  async 再生(R, open) { const p = await demo(open); await p.key('Space'); await wait(1500); R.is('進む', await p.ev(() => SND.on && playAt() > TQ)); R.is('再生位置が出る', await p.ev(() => !!headPos())); await p.key('Space'); R.is('止まる', await p.ev(() => !SND.on)); await p.ev(() => playFrom(A.doc.total - TQ / 2)); await p.until(() => !SND.on); R.is('終わりで止まる', true); },
  async 狭い画面(R, open) { for (const [w, h, m] of [[390, 780, true], [900, 700, false]]) { const p = await demo(open, { width: w, height: h, mobile: m }); await wait(400); R.is(w + 'px：横にはみ出さない', await p.ev(() => document.documentElement.scrollWidth <= innerWidth), await p.ev(() => document.documentElement.scrollWidth)); R.is('楽譜が見える', await p.ev(() => work.clientHeight > 200 && A.z > .1)); if (!m) { await p.click('#ePanel'); await wait(500); R.is('設定が開く', await p.ev(() => $('#panel').getBoundingClientRect().right <= innerWidth + 1)); } await p.shot('narrow-' + w); } },
};
