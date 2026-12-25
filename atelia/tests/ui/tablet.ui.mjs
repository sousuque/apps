// タブレット：指とペンの分担・長押しの右クリックメニュー・ペンの傾き・指で押しやすい大きさ
import { ready, at, menu, wait } from '../lib.mjs';

const view = p => p.ev(() => [Math.round(S.view.x), Math.round(S.view.y)]);
const kids = p => p.ev(() => artboards()[0].children.length);
const blank = p => p.ev(async () => { fitAll(); const a = K.asset(600, 400, x => { x.fillStyle = '#fff'; x.fillRect(0, 0, 600, 400); }); await imagesReady(); K.add('image', { asset: a, x: 100, y: 100, w: 600, h: 400, ix: 0, iy: 0, iw: 600, ih: 400 }); Object.assign(PAINT.brush, { size: 40, hardness: 1, opacity: 1, flow: 1, color: '#000000', pSize: false, pOpacity: false }); setTool('brush'); });
// 塗った所の、横と縦の大きさ
const ink = p => p.ev(() => { const c = K.art(), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1; for (let y = 105; y < 495; y++) for (let x = 105; x < 695; x++) if (d[(y * c.width + x) * 4] < 128) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return x1 < 0 ? null : [x1 - x0 + 1, y1 - y0 + 1]; });
const pen = async (p, a, b, o = {}) => { const e = { pen: true, force: .5, ...o }; await p.move(...a, e); await p.mouse('mousePressed', ...a, e); for (let i = 1; i <= 8; i++) { await p.move(a[0] + (b[0] - a[0]) * i / 8, a[1] + (b[1] - a[1]) * i / 8, { ...e, down: true }); await wait(8); } if (o.hold) await o.hold(); await p.mouse('mouseReleased', ...b, { ...e, force: 0 }); await wait(60); };
const labels = p => p.ev(() => $$('.menu .mi').map(b => b.querySelector('span')?.textContent));
const press = async (p, a, ms = 650) => { await p.fingers('touchStart', a); await wait(ms); await p.fingers('touchEnd'); await wait(120); };

export default {
  'ペンを使うと、指は画面の移動になる': async (R, open) => {
    const p = await ready(open, { width: 1180, height: 820 }); await p.touchOn(); await blank(p);
    const a = await at(p, 200, 200), b = await at(p, 320, 200), v = await view(p);
    await p.slide(a, b); R.is('ペンを使うまでは、指で描ける', !!(await ink(p)) && (await view(p)).join() === v.join(), [await ink(p), v]); await p.key('Ctrl+Z');
    await pen(p, a, b); R.is('ペンで描ける', !!(await ink(p))); R.is('はじめに、使い方を知らせる', /指で画面を動かせます/.test(await p.ev(() => K.toast()))); const h = await p.ev(() => S.hist.length), i0 = await ink(p);
    await p.slide(a, [a[0] + 60, a[1] + 40]); const w = await view(p); R.near('そのあとの指は、画面を動かす', [w[0] - v[0], w[1] - v[1]], [60, 40], 1.5); R.is('絵は変わらない', (await p.ev(() => S.hist.length)) === h && (await ink(p)).join() === i0.join(), await ink(p));
    // 手のひら：ペンを付けている間の指は、線も画面も動かさない
    const c = await at(p, 200, 350), d = await at(p, 400, 350), u = await view(p);
    await pen(p, c, d, { hold: async () => { await p.fingers('touchStart', [c[0] + 100, c[1] + 90]); await p.fingers('touchMove', [c[0] + 30, c[1] + 20]); await p.fingers('touchEnd'); } });
    R.is('ペンを付けている間の手のひらは、無視する', (await view(p)).join() === u.join() && (await ink(p))[0] > 190 && (await ink(p))[1] < 200, [await view(p), u, await ink(p)]);
    // 先に手のひらが付いていても、ペンで描ける
    const e = await at(p, 500, 250), f = await at(p, 600, 250); await p.fingers('touchStart', [e[0], e[1] + 120]); await wait(30); await pen(p, e, f); await p.fingers('touchEnd'); await wait(60); R.is('先に手が付いていても、ペンで描ける', (await ink(p))[0] > 400, await ink(p)); R.is('どちらも終わると、次の操作に残らない', await p.ev(() => !drag && !pinch && !S.penDown && pointers.size === 0));
    // 設定
    await menu(p, '表示', '指の操作', '指でも描く'); await wait(60); const n = await p.ev(() => S.hist.length); await p.slide(await at(p, 200, 450), await at(p, 300, 450)); R.is('「指でも描く」なら、指で描く', (await p.ev(() => S.hist.length)) === n + 1);
    await p.ev(() => { S.penSeen = false; }); await menu(p, '表示', '指の操作', '指はいつも画面の移動（描くツール）'); const m = await view(p); await p.slide(await at(p, 200, 450), await at(p, 300, 450)); R.is('「いつも画面の移動」なら、ペンの前でも動かす', (await view(p))[0] > m[0] + 50 && (await p.ev(() => S.hist.length)) === n + 1, [m, await view(p)]);
    R.eq('設定が残る', await p.ev(() => JSON.parse(localStorage.getItem('atelia.settings')).finger), 'pan');
    // 選択ツールでは、指でそのまま動かせる
    await p.ev(() => { fitAll(); setTool('select'); K.add('rect', { x: 300, y: 250, w: 100, h: 100 }); }); await p.slide(await at(p, 350, 300), await at(p, 350, 420)); R.near('選択ツールでは、指でオブジェクトを動かす', await p.ev(() => K.sel().y), 370, 3);
  },
  '長押しで右クリックメニュー': async (R, open) => {
    const p = await ready(open, { width: 1180, height: 820 }); await p.touchOn(); await p.ev(() => { fitAll(); K.add('rect', { x: 200, y: 200, w: 200, h: 150 }); });
    const q = await at(p, 300, 270); await press(p, q); const L = await labels(p); R.is('オブジェクトを長押しすると、メニューが出る', L.includes('コピー') && L.includes('重ね順') && (await p.ev(() => $$('.menu').filter(m => !m.closest('.out')).length)) === 1, L); await p.shot('hold-menu'); R.is('オブジェクトは動かない', await p.ev(() => K.sel().x === 200 && !drag && !HOLD));
    await p.tap(await p.ev(() => { const b = $$('.menu .mi').find(b => b.querySelector('span')?.textContent === '複製').getBoundingClientRect(); return [b.x + 30, b.y + b.height / 2]; })); R.eq('項目を押せる', await kids(p), 2);
    await press(p, await at(p, 600, 480)); R.is('何もない所では、貼り付けなど', (await labels(p)).includes('すべてを選択') || (await labels(p)).some(x => /貼り付け|ペースト/.test(x)), await labels(p)); await p.key('Escape');
    // 動かしたとき・短いときは出ない
    await p.ev(() => { closeFloating(); }); await press(p, q, 200); R.eq('短いタップでは出ない', await labels(p), []); await p.slide(q, [q[0] + 80, q[1]], { hold: 100 }); await wait(600); R.eq('動かしたときは出ない', await labels(p), []);
    // 2 本指・3 本指
    await p.ev(() => { closeFloating(); }); const n0 = await kids(p), t2 = async (...pts) => { await p.fingers('touchStart', ...pts); await wait(40); await p.fingers('touchEnd'); await wait(120); }, c = await at(p, 500, 450);
    await t2(c, [c[0] + 90, c[1]]); R.is('2 本指のタップで取り消し', (await p.ev(() => S.hi)) === (await p.ev(() => S.hist.length)) - 2, n0); await t2(c, [c[0] + 90, c[1]], [c[0] + 45, c[1] + 60]); R.is('3 本指のタップでやり直し', (await p.ev(() => S.hi === S.hist.length - 1)));
    const z = await p.ev(() => S.view.z); await p.fingers('touchStart', c, [c[0] + 60, c[1]]); for (let i = 1; i <= 6; i++) { await p.fingers('touchMove', [c[0] - i * 5, c[1]], [c[0] + 60 + i * 5, c[1]]); await wait(16); } await p.fingers('touchEnd'); await wait(80); R.near('つまんで拡大', (await p.ev(() => S.view.z)) / z, 2, .1); await p.ev(() => fitAll());
    // 自分で contextmenu を出すブラウザでは、二重に出さない
    R.is('ブラウザが先に出したら、自分では出さない', await p.ev(async () => { closeFloating(); ctxAt = Date.now(); let n = 0; const f = () => n++; cv.addEventListener('contextmenu', f); const r = cv.getBoundingClientRect(), o = { bubbles: true, pointerId: 91, pointerType: 'touch', isPrimary: true, clientX: r.left + 300, clientY: r.top + 300 }; cv.dispatchEvent(new PointerEvent('pointerdown', o)); await __wait(650); cv.dispatchEvent(new PointerEvent('pointerup', o)); cv.removeEventListener('contextmenu', f); ctxAt = 0; return n === 0; }));
    // パネルの見出しと、保存したスタイルの札。離したときのクリックで、開け閉めや適用が起きない
    const hd = '.pnl[data-p="assets"] .pnl-h', open1 = () => p.ev(() => $('#assetsBody').offsetHeight > 0), was = await open1(); await press(p, await p.center(hd)); R.is('パネルの見出しでも出る。開け閉めはしない', (await labels(p)).includes('下へ動かす') && (await open1()) === was, [await labels(p), was]); await p.key('Escape'); await p.tap(await p.center(hd)); R.eq('そのあとのタップは、いつもどおり効く', await open1(), !was); await p.tap(await p.center(hd));
    await p.ev(() => { select([artboards()[0].children[0].id]); K.sel().fills = [solid('#123456')]; commit('c'); saveStyle(); }); await wait(120); if (await p.ev(() => dlg.open)) await p.key('Enter'); await wait(120);
    const chips = await p.ev(() => { const h = $('.pnl[data-p="styles"]'); if (!$('#stylesBody').offsetHeight) h.querySelector('.pnl-h').click(); K.sel().fills = [solid('#abcdef')]; commit('c'); return $$('#stylesBody button[title*="長押し"]').length; }); R.is('保存したスタイルの札がある', chips > 0, chips);
    if (chips) { await press(p, await p.center('#stylesBody button[title*="長押し"]')); await wait(150); R.is('スタイルの札を長押しすると、削除の確認が出る。適用はされない', await p.ev(() => K.sel().fills[0].color === '#abcdef' && dlg.open)); await p.ev(() => $$('#dlg button').find(b => b.textContent === '削除する').click()); await p.until(() => !dlg.open); await wait(120); R.eq('削除できる', await p.ev(() => $$('#stylesBody button[title*="長押し"]').length), chips - 1); }
    // 描くツールでは出さない（線を引き始めるため）
    await p.ev(() => { closeFloating(); setTool('pencil'); }); await press(p, await at(p, 500, 450)); R.eq('描くツールのキャンバスでは出ない', await labels(p), []);
  },
  'ペンの傾きで、筆先が伸びる': async (R, open) => {
    const p = await ready(open); await blank(p); const c = await at(p, 400, 300), dot = async o => { await pen(p, c, c, o); const r = await ink(p); await p.key('Ctrl+Z'); await wait(40); return r; };
    const up = await dot({}), x = await dot({ tiltX: 60 }), y = await dot({ tiltY: 60 }), s = await dot({ tiltX: 15 });
    R.near('立てたときは丸い', up, [40, 40], 4); R.is('右へ倒すと、横に長い', x[0] > 100 && x[1] < 44, x); R.is('手前へ倒すと、縦に長い', y[1] > 100 && y[0] < 44, y); R.near('わずかな傾きでは変えない', s, up, 2);
    await p.ev(() => { K.sel().rotation = 90; commit('r'); }); const r = await dot({ tiltX: 60 }); R.is('回転した画像でも、画面で倒した向きに伸びる', r[0] > 100 && r[1] < 44, r); await p.ev(() => { K.sel().rotation = 0; commit('r'); });
    await pen(p, await at(p, 200, 400), await at(p, 600, 200), { tiltX: 40, tiltY: -40 }); await p.shot('tilt-stroke'); await p.key('Ctrl+Z');
    // 切れる
    await p.ev(() => { select([artboards()[0].children[0].id]); setTool('brush'); $$('#ctxOpts .chk').find(e => e.textContent === '傾きで太く').querySelector('input').click(); }); R.eq('オプションバーで切れる', await p.ev(() => PAINT.brush.tilt), false); R.near('切ると丸いまま', await dot({ tiltX: 60 }), up, 1);
  },
  '指で押しやすい大きさ': async (R, open) => {
    const p = await ready(open, { width: 1180, height: 820, mobile: true }); await p.ev(() => { fitAll(); K.add('text', { x: 100, y: 200, w: 500 }, { content: 'タブレット', size: 90 }); }); await wait(80);
    // 指が主な入力のときの見た目を、その規則を有効にして確かめる
    const coarse = await p.ev(() => matchMedia('(pointer:coarse)').matches); if (!coarse) await p.ev(() => { for (const s of document.styleSheets) { let R; try { R = [...s.cssRules]; } catch { continue; } for (const r of R) if (r instanceof CSSMediaRule && /pointer:\s*coarse/.test(r.conditionText)) r.media.mediaText = 'all'; } });
    await wait(150); await p.shot('coarse');
    const small = await p.ev(() => $$('#toolbar button, #menus button, #panels .ibtn, #propsBody button').filter(b => b.offsetParent && !b.closest('[hidden]')).map(b => [b.getAttribute('aria-label') || b.textContent.trim() || b.className, Math.round(b.offsetWidth), Math.round(b.offsetHeight)]).filter(([, w, h]) => Math.max(w, h) < 32 || Math.min(w, h) < 24)); R.eq('小さすぎるボタンがない', small, []);
    R.is('横にはみ出さない', await p.ev(() => document.documentElement.scrollWidth <= innerWidth && $('#panels').scrollWidth <= $('#panels').clientWidth + 1), await p.ev(() => [document.documentElement.scrollWidth, innerWidth, $('#panels').scrollWidth, $('#panels').clientWidth]));
    await p.ev(() => setTool('brush')); await wait(80); await p.shot('coarse-brush');
  },
};
