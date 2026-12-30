import { make, line, info, cur, saved, fill, U, soon } from '../kit.mjs';
export default {
  async '作って・書いて・取り消して・読み込み直す'(R, open) {
    const p = await open(U);
    await p.click('#hNew'); await p.fill('#dN', 'わたしの字'); await p.click('#nG [data-v=sym]'); await p.click('#dlg button[type=submit]'); await soon(p, () => A.id && !dlg.open);
    R.eq('選んだ組だけになる', await p.ev(() => [A.doc.title, A.doc.set.groups, charsOf(A.doc.set).length]), ['わたしの字', ['latin', 'hira', 'kata', 'joyo', 'jinmei'], 3263]);
    await p.dbl('[data-k="3042"]'); R.eq('ダブルクリックで編集に移る', [await cur(p), await p.ev(() => A.view)], ['あ', 'edit']);
    await line(p, [[200, 400], [800, 400]]); let a = await info(p, 'あ');
    R.is('書いた所に線ができる', a.st === 'done' && Math.abs(a.b[0] - 175) < 4 && Math.abs(a.b[2] - 825) < 4 && Math.abs(a.b[1] - 375) < 4, a);
    await line(p, [[500, 700], [500, 100]]); R.eq('2 本目を足す', (await info(p, 'あ')).ops, 2);
    await p.key('e'); await line(p, [[100, 400], [900, 400]]); a = await info(p, 'あ'); R.is('消すと、縦の線の上下だけが残る', a.n === 2 && Math.abs(a.b[2] - a.b[0] - 50) < 5, a);
    await p.key('Ctrl+Z'); R.eq('取り消し', (await info(p, 'あ')).ops, 2); await p.key('Ctrl+Z'); await p.key('Ctrl+Z'); R.eq('全部取り消すと「まだ」に戻る', (await info(p, 'あ')).st, 'none');
    await p.key('Ctrl+Shift+Z'); await p.key('Ctrl+Y'); R.eq('やり直し', (await info(p, 'あ')).ops, 2);
    await p.key('Enter'); R.eq('Enter で次のまだの字へ', await cur(p), 'ぃ'); await p.key('PageUp'); R.eq('前の字へ', await cur(p), 'あ');
    await saved(p); await p.goto(U + (await p.ev(() => location.hash))); await soon(p, () => A.id); a = await info(p, 'あ');
    R.eq('読み込み直しても残る', [a.st, a.ops, await p.ev(() => [A.undo.length, A.redo.length])], ['done', 2, [2, 1]]);
    await p.ev(() => setView('edit')); await p.key('Ctrl+Z'); R.eq('読み込み直したあとも、取り消せる', (await info(p, 'あ')).ops, 1);
    await p.click('#eHome'); await soon(p, () => !A.id && document.querySelector('.rc')); R.is('起動画面の一覧に出る', /わたしの字/.test(await p.ev(() => document.querySelector('.rc').textContent)) && await p.ev(() => !!document.querySelector('.rc svg path')));
  },
  async '書いた線の太さをあとから変える・字幅を変える'(R, open) {
    const p = await make(open); await p.ev(() => edit('H'.codePointAt(0))); await line(p, [[300, 0], [300, 700]]); await line(p, [[700, 0], [700, 700]]); await line(p, [[300, 350], [700, 350]]);
    let a = await info(p, 'H'); R.eq('英数字の余白は 60、字幅は形に合う', [a.l, a.r, a.adv], [60, 60, a.b[2] - a.b[0] + 120]);
    await p.click('#gW .num'); await p.key('Ctrl+A'); await p.type('100'); await p.key('Enter'); a = await info(p, 'H'); R.is('太さ 100', Math.abs(a.b[2] - a.b[0] - 500) < 6 && a.ops === 3, a);
    await p.fill('#gL input', '20'); a = await info(p, 'H'); R.eq('左の余白だけ変わる', [a.l, a.r], [20, 60]); await p.fill('#gA input', '800'); a = await info(p, 'H'); R.eq('字幅を決める', [a.l, a.adv], [20, 800]);
    await p.click('#gM'); a = await info(p, 'H'); R.eq('はじめの値に戻す', [a.l, a.r], [60, 60]);
    await p.ev(() => goChar('い'.codePointAt(0))); await line(p, [[100, 100], [200, 700]]); await p.click('#gC'); a = await info(p, 'い'); R.is('全角の字を中央に置く', a.adv === 1000 && Math.abs(a.l - a.r) <= 1, a);
  },
  async '指とペン：指で書く・2 本で拡大・ペンのあとは指で動かす'(R, open) {
    const p = await make(open, { page: { width: 820, height: 1100, mobile: true } }); await p.ev(() => edit('あ'.codePointAt(0)));
    const at = (x, y) => p.ev((x, y) => { const r = cv.getBoundingClientRect(); return [r.left + V.x + x * V.z, r.top + V.y - y * V.z]; }, x, y);
    await p.slide(await at(200, 500), await at(800, 500)); let a = await info(p, 'あ'); R.is('指で書ける', a.ops === 1 && a.b[2] - a.b[0] > 550, a);
    const z = await p.ev(() => V.z), [x, y] = await at(500, 400); await p.fingers('touchStart', [x - 40, y], [x + 40, y]); for (let i = 1; i <= 5; i++) await p.fingers('touchMove', [x - 40 - i * 12, y], [x + 40 + i * 12, y]); await p.fingers('touchEnd');
    R.is('2 本の指で拡大し、線は増えない', await p.ev(() => V.z) > z * 1.6 && (await info(p, 'あ')).ops === 1, await p.ev(() => V.z) / z);
    await p.ev(() => { fitView(); const r = cv.getBoundingClientRect(), f = (t, x, y, pr) => cv.dispatchEvent(new PointerEvent(t, { pointerId: 77, pointerType: 'pen', button: 0, buttons: 1, pressure: pr, clientX: r.left + x, clientY: r.top + y, bubbles: true })); f('pointerdown', 200, 300, .1); for (let i = 1; i < 20; i++) f('pointermove', 200 + i * 15, 300, i / 20); f('pointerup', 500, 300, 0); });
    a = await info(p, 'あ'); R.is('ペンの筆圧を覚える', a.ops === 2 && await p.ev(() => G(A.cur).src.ops[1].pr === 1), a);
    const v = await p.ev(() => V.x); await p.slide(await at(300, 300), await at(500, 300)); R.is('ペンを使ったあとの指は、表示を動かす', (await info(p, 'あ')).ops === 2 && await p.ev(() => V.x) > v + 20);
  },
  async 'スマホの画面：下のタブで切り替え、横にはみ出さない'(R, open) {
    const p = await make(open, { page: { width: 390, height: 780, mobile: true } }); await fill(p, 'あいAB');
    for (const v of ['list', 'edit', 'test']) { await p.tap(`#vtabs [data-view=${v}]`); R.eq('画面 ' + v, await p.ev(() => A.view), v); R.is('はみ出さない ' + v, await p.ev(() => document.documentElement.scrollWidth <= innerWidth && document.querySelector('#ed').scrollWidth <= innerWidth), await p.ev(() => document.querySelector('#ed').scrollWidth)); await p.shot('glyphia-phone-' + v); }
    await p.tap('#vtabs [data-view=list]'); await p.tap('[data-k="3044"]'); R.eq('一覧で押すと、書く画面になる', [await p.ev(() => A.view), await cur(p)], ['edit', 'い']);
    await p.tap('.mb.only-p'); await p.ev(() => [...document.querySelectorAll('.mi')].find(b => /書き出す/.test(b.textContent)).click()); R.is('スマホでは書き出せないと知らせる', await p.ev(() => __said.some(t => /パソコンかタブレット/.test(t)) && !dlg.open));
  },
};
