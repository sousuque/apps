// ショートカットのはじめの割り当てと、その変更
import { ready, menu, spot } from './lib.mjs';
// 前からの割り当て（この表のとおりに動き続けること）
const OLD = { Space: 'togglePlay', 'Shift+Space': 'togglePlay', J: 'shuttleBack', K: 'shuttleStop', L: 'shuttleFwd', Left: 'stepBack', Right: 'stepFwd', 'Shift+Left': 'stepBack5', 'Shift+Right': 'stepFwd5', Up: 'prevEdit', Down: 'nextEdit', Home: 'goStart', End: 'goEnd',
  I: 'markIn', O: 'markOut', 'Shift+I': 'goIn', 'Shift+O': 'goOut', X: 'markClip', M: 'addMarker', 'Shift+M': 'nextMarker', 'Ctrl+Shift+M': 'prevMarker', 'Ctrl+Shift+Space': 'playInOut', 'Ctrl+/': 'toggleLoop', 'Ctrl+`': 'fullscreen', 'Ctrl+F': 'fullscreen',
  V: 'toolSelect', C: 'toolRazor', Y: 'toolSlip', S: 'toggleSnap', Q: 'trimPrev', W: 'trimNext', 'Ctrl+K': 'split', 'Ctrl+B': 'split', 'Ctrl+Shift+K': 'splitAll', Delete: 'delete', Backspace: 'delete', 'Shift+Delete': 'rippleDelete', 'Shift+Backspace': 'rippleDelete', 'Alt+Backspace': 'rippleDelete',
  'Ctrl+C': 'copy', 'Ctrl+X': 'cut', 'Ctrl+V': 'paste', 'Ctrl+Shift+V': 'pasteInsert', 'Ctrl+Alt+V': 'pasteAttrs', 'Ctrl+G': 'group', 'Ctrl+Shift+G': 'ungroup', 'Ctrl+L': 'link', 'Shift+E': 'toggleEnable', 'Ctrl+E': 'editSource', 'Ctrl+R': 'speed', 'Shift+R': 'freeze', 'Ctrl+D': 'trVideo', 'Ctrl+Shift+D': 'trAudio', 'Shift+D': 'trBoth',
  'Ctrl+Z': 'undo', 'Ctrl+Shift+Z': 'redo', 'Ctrl+Y': 'redo', 'Ctrl+A': 'selectAll', 'Ctrl+Shift+A': 'deselect', 'Ctrl+Shift+I': 'clearIn', 'Ctrl+Shift+O': 'clearOut', 'Ctrl+Shift+X': 'clearInOut', 'Ctrl+Alt+R': 'record',
  '=': 'zoomIn', '-': 'zoomOut', '\\': 'zoomFit', '`': 'maximize', "'": 'toggleSafe', 'Ctrl+I': 'import', 'Ctrl+O': 'openFile', 'Ctrl+S': 'saveFile', 'Ctrl+M': 'export', 'Ctrl+Shift+E': 'exportFrame', 'Ctrl+Alt+K': 'shortcuts', '?': 'shortcuts' };
const spy = p => p.ev(() => { window.__run = []; window.__A = { ...A }; for (const k of Object.keys(A)) A[k] = () => { __run.push(k); }; });
const unspy = p => p.ev(() => { Object.assign(A, __A); });
export default {
  async はじめの割り当て(R, open) {
    const p = await ready(open); await p.ev(() => T.fresh());
    await spy(p);
    const got = {}; for (const k of Object.keys(OLD)) { await p.ev(() => { __run.length = 0; }); await p.key(k.replace('?', 'Shift+?')); got[k] = (await p.ev(() => __run)).join(); }
    R.eq('前と同じキーで動く', got, OLD);
    // 日本語の配列：' は Shift+7、\ は ¥ のキー、= は Shift+- で打つ
    const jp = await p.ev(() => [['Digit7', "'", true], ['IntlYen', '\\', false], ['Minus', '=', true], ['Semicolon', '+', true], ['Quote', ':', false]].map(([code, key, shiftKey]) => { __run.length = 0; document.dispatchEvent(new KeyboardEvent('keydown', { code, key, shiftKey, bubbles: true })); return __run.join(); }));
    R.eq('日本語の配列で打った記号でも動く', jp, ['toggleSafe', 'zoomFit', 'zoomIn', 'zoomIn', 'toggleSafe']);
    await p.ev(() => { __run.length = 0; $('#pname').focus(); }); await p.key('M'); await p.key('Delete'); R.eq('文字の入力中は動かない', await p.ev(() => __run), []); await p.ev(() => document.activeElement.blur());
    await unspy(p);
    R.eq('同じキーを 2 つの操作に使っていない', await p.ev(() => { const s = new Map(), d = []; for (const [a, c] of CMDS) for (const k of c.keys) { if (s.has(k)) d.push([k, s.get(k), a]); s.set(k, a); } return d; }), []);
    // K を押したまま L で 1 フレーム
    await p.ev(async () => { const m = await T.add(await T.image('#f00', 'r')); addClip(m, 0); seekTo(1); }); await p.key('K', 'down'); await p.key('L'); await p.key('L'); await p.key('J'); await p.key('K', 'up');
    R.near('K を押したまま J・L', await p.ev(() => S.t), 1 + 1 / 30, 1e-6); await p.key('L'); R.is('離したあとの L は再生', await p.ev(() => P.playing && P.rate === 1)); await p.key('K'); R.is('K で止まる', await p.ev(() => !P.playing));
  },
  async 割り当ての変更(R, open) {
    const p = await ready(open);
    await p.ev(async () => { await T.fresh(); const m = await T.add(await T.image('#f00', 'r')); addClip(m, 0); zoomFit(); });
    await p.key('Ctrl+Alt+K'); await p.shot('keys');
    const key = (a, i = 0) => `[data-a="${a}"] [data-ki="${i}"]`, keys = a => p.ev(a => keysOf(a), a);
    await p.click(key('split')); R.is('押すと、キーを待つ', await p.ev(() => $('[data-a="split"] [aria-pressed="true"]').textContent.includes('キーを押す')));
    await p.key('Escape'); R.is('Esc でやめても、画面は閉じない', await p.ev(() => dlg.open && !$('#keyList [aria-pressed="true"]')));
    await p.click(key('split')); await p.key('Shift+T'); R.eq('別のキーに変わる', await keys('split'), ['Shift+T', 'Ctrl+B']);
    await p.click(key('addMarker')); await p.key('V'); R.eq('ほかの操作のキーは移る', [await keys('addMarker'), await keys('toolSelect')], [['V'], []]);
    R.is('移したことを知らせる', await p.ev(() => $('#keyNote').textContent.includes('選択ツール')), await p.ev(() => $('#keyNote').textContent)); await p.shot('keys-moved');
    await p.click(key('toolSelect', -1)); await p.key('Ctrl+T'); R.is('ブラウザのキーは断る', await p.ev(() => $('#keyNote').textContent.includes('ブラウザ') && !keysOf('toolSelect').length)); await p.key('F9'); R.eq('足す', await keys('toolSelect'), ['F9']);
    await p.click(key('reverse', -1)); await p.key(','); R.eq('キーのない操作にも付けられる（記号も）', await keys('reverse'), [',']);
    await p.click(key('fullscreen', 1)); await p.click('[data-koff]'); R.eq('外す', await keys('fullscreen'), ['Ctrl+`']);
    await p.click('[data-close]');
    // 新しいキーで動き、画面の表示も変わる
    await p.ev(() => seekTo(2)); await p.key('Shift+T'); R.eq('新しいキーで動く', await p.ev(() => clipsOn('v1').length), 2);
    await p.key('Ctrl+K'); R.eq('前のキーでは動かない', await p.ev(() => clipsOn('v1').length), 2);
    await p.key('V'); R.eq('移したキーで動く', await p.ev(() => S.project.markers.length), 1);
    R.eq('メニュー・ボタン・右クリックの表示', await p.ev(() => [$$('#menus [role=menuitem]').find(b => b.textContent.startsWith('編集点を追加')).querySelector('kbd').textContent, $('[data-act="addMarker"]').title, $('[data-tool="select"]').title]), ['Shift+T', 'マーカーを追加 (V)。同じ位置でもう一度押すと編集', '選択ツール (F9)']);
    await p.click(...await spot(p, 'v1', 1), { button: 'right' }); R.eq('右クリックメニュー', await p.ev(() => [...$('#ctx').querySelectorAll('button')].find(b => b.textContent.startsWith('再生ヘッドで分割')).querySelector('kbd').textContent), 'Shift+T'); await p.key('Escape');
    R.is('チュートリアルも変わる', await p.ev(() => { showTutorial(5); const t = $('#dlg').textContent; dlg.close(); return t.includes('Shift+T') && !t.includes('Ctrl+K'); }));
    await p.goto('/moviedit/'); await p.until(() => storageOk);
    R.eq('開き直しても残る', await keys('split'), ['Shift+T', 'Ctrl+B']);
    await p.ev(() => newProject()); await p.ev(() => showShortcuts()); await p.fill('#keyQ', 'マーカーを追加'); R.eq('名前で探す', await p.ev(() => $$('#keyList [data-a]').map(x => x.dataset.a)), ['addMarker']);
    await p.click('[data-kre]'); R.eq('はじめのキーに戻す', await keys('addMarker'), ['M']); await p.fill('#keyQ', '');
    await p.click('[data-a="toolSelect"] [data-kre]'); R.eq('戻すキーを使っている操作からは外す', [await keys('toolSelect'), await keys('addMarker')], [['V'], ['M']]);
    await p.click('#keyReset'); R.eq('すべて戻す', [await keys('split'), await p.ev(() => localStorage.getItem('moviedit.keys'))], [['Ctrl+K', 'Ctrl+B'], '{}']);
    await p.click('[data-close]'); await p.ev(() => { localStorage.setItem('moviedit.keys', '{"split":"x","nothing":["A"],"undo":[1,"Ctrl+U"]}'); }); await p.goto('/moviedit/'); await p.until(() => storageOk);
    R.eq('壊れた設定でも動く', [await keys('split'), await keys('undo')], [['Ctrl+K', 'Ctrl+B'], ['Ctrl+U']]); await p.ev(() => localStorage.removeItem('moviedit.keys'));
  },
};
