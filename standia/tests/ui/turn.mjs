import { ready, wait, TABLET, PHONE, TABPC } from '../lib.mjs';
const open1 = async (p, make, ...a) => { await p.ev(make, ...a); await p.click('.nm'); await p.until(() => K.S.open && K.settled()); };
const book50 = async p => { await open1(p, async () => { await K.add(await K.score(50)); }); await p.until(() => K.S.cache && !K.S.cache.busy); };
/* 0.42 秒ごとに（受け付けるいちばん速い間隔で）めくり、めくった瞬間に、本来の細かさの絵が出ているかを数える */
async function run50(R, p, name, limit = 50) {
  const r = await p.ev(async () => {
    const t = [], go = async d => { for (let i = 0; i < 49; i++) { const n = K.page(), a = performance.now(); if (!K.V.turner.request(d, 'test')) return 'めくれない ' + i; t.push(performance.now() - a); if (K.page() !== n + (d === 'next' ? 1 : -1)) return 'ずれた ' + i; await K.wait(420); } }; const e = await go('next') || await go('prev'); return { e, late: K.S.late, turns: K.S.turns, max: Math.max(...t), avg: t.reduce((a, b) => a + b) / t.length };
  });
  R.eq(name + '：最後まで行って戻れる', [r.e ?? null, r.turns], [null, 98]); R.eq(name + '：絵が間に合わなかった回数', r.late, 0); R.is(`${name}：めくる処理が ${limit} ミリ秒より短い`, r.max < limit, r); console.log(`  ${name}：間に合わなかった ${r.late} / 98 回、処理は平均 ${r.avg.toFixed(1)}・最大 ${r.max.toFixed(1)} ミリ秒`);
}
export default {
  '50 ページをめくる（ふつう）': async (R, open) => { const p = await ready(open, TABLET); await book50(p); await run50(R, p, 'タブレット'); },
  '50 ページをめくる（遅い端末のまね）': async (R, open) => { const p = await ready(open, TABLET); await book50(p); await p.send('Emulation.setCPUThrottlingRate', { rate: 4 }); await run50(R, p, '4 分の 1 の速さ', 100); },
  '50 ページをめくる（スキャン）': async (R, open) => { const p = await ready(open, TABLET); await open1(p, async () => { await K.add(await K.scanned(50)); }); await p.until(() => K.S.cache && !K.S.cache.busy); await run50(R, p, '300dpi のスキャン'); },
  '1 回押すと 1 ページ': async (R, open) => {
    const p = await ready(open, TABLET), at = () => p.ev(() => K.page()); await book50(p); await p.tap([400, 640]); R.eq('中央を押すと操作の欄が消える', await p.ev(() => K.S.chrome), false);
    for (let i = 1; i <= 4; i++) { await p.tap([700, 640]); R.eq(`右を ${i} 回`, await at(), i); await wait(450); } await p.tap([100, 640]); R.eq('左で戻る', await at(), 3); await wait(450);
    for (let i = 0; i < 12; i++) { await p.fingers('touchStart', [700, 640]); await p.fingers('touchEnd'); await wait(60); } R.eq('素早く 12 回続けて触れても 1 ページだけ', await at(), 4); await wait(450);
    await p.fingers('touchStart', [700, 640], [720, 700]); await p.fingers('touchEnd'); await wait(80); R.eq('2 本の指が同時に触れても、めくれない', await at(), 4); await wait(450);
    await p.slide([600, 640], [300, 650]); R.eq('左へなぞると次', await at(), 5); await wait(450); await p.slide([300, 640], [600, 650]); R.eq('右へなぞると前', await at(), 4); await wait(450);
    for (const [k, n] of [['ArrowRight', 5], ['ArrowLeft', 4], ['PageDown', 5], ['Space', 6]]) { await p.key(k); R.eq('キー ' + k, await at(), n); await wait(450); } for (let i = 0; i < 6; i++) await p.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39, autoRepeat: i > 0 }); R.eq('押しっぱなしでも 1 ページ', await at(), 7); await p.key('ArrowRight', 'up'); await wait(450);
    for (let i = 0; i < 8; i++) await p.wheel(400, 640, 120); R.eq('ホイールを続けて回しても 1 ページ', await at(), 8);
  },
  '端末ごとの表示': async (R, open) => {
    const p = await ready(open, TABLET); await open1(p, async () => { await K.add(await K.score(6)); }); const k = () => p.ev(() => { const s = K.S.steps[K.S.at]; return [s.k, K.S.els.length, K.settled()]; }), ok = t => p.until(t => K.S.steps[K.S.at].k === t && K.settled(), t);
    await ok('page'); await p.shot('tablet-tate'); await p.size(1280, 800); await ok('two'); R.eq('タブレットの横は見開き', (await k()).slice(0, 2), ['two', 2]); await wait(300); await p.shot('tablet-yoko'); await p.ev(() => K.V.goto(3)); await p.size(800, 1280); await ok('page'); R.eq('縦に戻しても同じあたり', await p.ev(() => K.page()), 2);
    await p.size(844, 390, 3); await ok('part'); R.eq('スマホの横は上下に分ける', (await k())[0], 'part'); R.is('分けると大きくなる', await p.ev(() => { const s = K.S.slots[0]; return s.w > 390 * 595 / 842 * 1.6; })); await p.ev(() => K.V.setChrome(false)); await wait(300); await p.shot('phone-yoko'); await p.size(390, 844, 3); await ok('page'); await wait(300); await p.shot('phone-tate');
    const q = await ready(open, TABPC); await q.click('.nm'); await q.until(() => K.S.open && K.settled()); R.eq('タブレットPC は見開き', await q.ev(() => K.S.els.length), 2); await q.shot('tabletpc'); await q.click(1300, 500); await wait(100); R.eq('マウスで押してもめくれる', await q.ev(() => K.page()), 4);
  },
  '半分だけ先にめくる': async (R, open) => {
    const p = await ready(open, TABLET); await open1(p, async () => { await K.add(await K.score(4)); }); await p.tap('[data-panel=view]'); await p.ev(() => [...document.querySelectorAll('#panel .chip')].find(b => b.textContent === '半分だけ先にめくる').click()); await p.tap([400, 300]); await p.ev(() => K.V.goto(0)); await wait(450); await p.tap([700, 640]); await p.until(() => K.settled());
    R.eq('上が次、下が今', await p.ev(() => K.S.els.map(o => K.S.flat[o.s.i].p)), [1, 0]); await p.shot('hanbun'); await wait(450); await p.tap([700, 640]); R.eq('もう一度で次のページ全体', await p.ev(() => [K.S.steps[K.S.at].k, K.page()]), ['page', 1]);
  },
  '明るさと拡大': async (R, open) => {
    const p = await ready(open, TABLET); await open1(p, async () => { await K.add(await K.score(3)); }); const shot = async v => { await p.ev(async v => { const { setPref } = await import('/standia/js/prefs.js'); setPref({ paper: v }); K.V.setChrome(false); K.V.reflow(); }, v); await wait(400); return p.shot('paper-' + v); };
    const px = async f => p.ev(async u => { const i = new Image(); i.src = u; await i.decode(); const c = new OffscreenCanvas(i.width, i.height), x = c.getContext('2d'); x.drawImage(i, 0, 0); return [...x.getImageData(20, 400, 1, 1).data].slice(0, 3); }, 'data:image/png;base64,' + (await import('node:fs')).readFileSync(f).toString('base64'));
    R.eq('白', await px(await shot('white')), [255, 255, 255]); const c = await px(await shot('cream')); R.is('生成り', c[0] > c[2] + 15 && c[2] > 180, c); R.eq('白黒反転', await px(await shot('dark')), [0, 0, 0]);
    await p.fingers('touchStart', [350, 600], [450, 700]); for (let i = 1; i <= 8; i++) { await p.fingers('touchMove', [350 - i * 12, 600 - i * 12], [450 + i * 12, 700 + i * 12]); await wait(16); } await p.fingers('touchEnd'); await wait(400); const z = await p.ev(() => K.S.z); R.is('2 本の指で拡大', z > 2 && z < 4, z); R.is('細かく描き直す', await p.until(() => { const e = K.S.els[0], c = e.pp.firstChild; return c.width > 2900; }));
    const n = await p.ev(() => K.page()); await p.slide([600, 600], [300, 600]); R.eq('拡大中のなぞりは、めくらずに動かす', await p.ev(() => K.page()), n); await p.tap([760, 600]); R.eq('拡大中も、押すとめくれる', await p.ev(() => K.page()), n + 1);
  },
};
export const slow = { '50 ページをめくる（ふつう）': 9, '50 ページをめくる（遅い端末のまね）': 10, '50 ページをめくる（スキャン）': 11 };
export const solo = Object.keys(slow);
