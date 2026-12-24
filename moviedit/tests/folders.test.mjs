// 素材ビンのフォルダーと、いくつか選んだ素材
import { ready, reopen, spot, menu } from './lib.mjs';
const card = (p, name) => p.ev(n => { const m = S.project.media.find(m => m.name.startsWith(n)); return `#binGrid .card[data-id="${m.id}"]`; }, name);
const names = p => p.ev(() => $$('#binGrid .card').map(c => (c.dataset.fid ? '/' : '') + c.querySelector('.nm').textContent.replace(/\..*/, '')));
export default {
  async フォルダー(R, open) {
    const p = await ready(open);
    await p.ev(async () => { await T.fresh(); layout.lw = 420; applyLayout(); for (const [n, c] of [['a', '#f00'], ['b', '#0f0'], ['c', '#00f'], ['d', '#ff0']]) await T.add(await T.image(c, n)); await T.add(T.wav(T.tone(2), 'e')); });
    R.is('フォルダーがなければ、今までと同じ見え方', await p.ev(() => $('#binPath').hidden && $$('#binGrid .fold').length === 0));
    await p.click('[data-act="newFolder"]'); await p.fill('#askV', '撮影 <1>'); await p.click('#askOk');
    R.eq('フォルダーを作る', [await names(p), await p.ev(() => H.undo.at(-1).label)], [['/撮影 <1>', 'a', 'b', 'c', 'd', 'e'], 'フォルダーを作成']);
    // Ctrl・Shift で選んで、まとめて入れる
    await p.click(await card(p, 'a')); await p.click(await card(p, 'c'), { mods: 8 }); await p.click(await card(p, 'b'), { mods: 2 });
    R.eq('Shift で間も、Ctrl で外す', await p.ev(() => $$('#binGrid .card.sel').map(c => c.querySelector('.nm').textContent)), ['a.png', 'c.png']);
    await p.dnd(await card(p, 'a'), '#binGrid .fold', { hold: () => p.shot('folder-drop') });
    R.eq('ドラッグで入れる', [await names(p), await p.ev(() => $('.fold .mt span').textContent)], [['/撮影 <1>', 'b', 'd', 'e'], '2 件']);
    await p.dbl('#binGrid .fold'); R.eq('ダブルクリックで開く', [await names(p), await p.ev(() => $('#binPath').textContent)], [['a', 'c'], '素材›撮影 <1>']);
    await p.ev(async () => { await importFiles([await T.image('#0ff', 'f')]); }); R.eq('開いているフォルダーに読み込む', await names(p), ['a', 'c', 'f']);
    await p.click('[data-act="newFolder"]'); await p.click('#askV'); await p.key('Ctrl+A'); await p.type('1 日目'); await p.key('Enter');
    await menu(p, await card(p, 'c'), 'フォルダーへ移動…'); await p.ev(() => $$('[data-mv]', dlg).find(b => b.textContent === '1 日目').click());
    R.eq('右クリックで入れ子のフォルダーへ', await names(p), ['/1 日目', 'a', 'f']); await p.shot('folder-in');
    await p.dnd(await card(p, 'a'), '#binPath [data-cr=""]'); R.eq('道すじへドロップして上へ戻す', await names(p), ['/1 日目', 'f']);
    await p.click('#binPath [data-cr=""]'); R.eq('奥の数も数える', await p.ev(() => $('.fold .mt span').textContent), '2 件');
    // 探す・絞り込む
    await p.fill('#binQ', 'c'); R.eq('検索はすべてのフォルダーから', [await names(p), await p.ev(() => $('[data-go-fold]').textContent)], [['c'], '撮影 <1> › 1 日目']);
    await p.click('[data-go-fold]'); R.eq('見つけた所を開く', [await names(p), await p.ev(() => $('#binPath').textContent)], [['c'], '素材›撮影 <1>›1 日目']);
    // 使っていない素材の数・タイムライン
    await p.ev(() => openFolder('')); await p.click(await card(p, 'b')); await p.click(await card(p, 'd'), { mods: 2 });
    const at = await p.ev(() => { const l = laneEl('v1').getBoundingClientRect(); return [l.left + 2, l.top + 30]; });
    await p.dnd(await card(p, 'b'), at); R.eq('いくつかまとめてタイムラインへ', await p.ev(() => [clipsOn('v1').map(c => [c.name, c.start]), H.undo.at(-1).label]), [[['b.png', 0], ['d.png', 5]], '2 個のクリップを配置']);
    R.eq('使っていない素材は、フォルダーの中も数える', await p.ev(() => $('#binPurge').textContent), '未使用 4 件を外す');
    // 取り消し
    await p.key('Ctrl+Z'); R.eq('配置は 1 回で取り消せる', await p.ev(() => S.project.clips.length), 0);
    await p.ev(async () => { await importFiles([await T.image('#888', 'g')]); });
    for (let i = 0; i < 3; i++) await p.key('Ctrl+Z');
    R.eq('分け方も取り消せる', [await names(p), await p.ev(() => S.project.media.find(m => m.name === 'c.png').folder === S.project.folders[0].id)], [['/撮影 <1>', 'b', 'd', 'e', 'g'], true]);
    for (let i = 0; i < 3; i++) await p.key('Ctrl+Y'); R.eq('やり直し', await p.ev(() => S.project.folders.length), 2);
    // フォルダーごと動かす・名前・削除
    await p.ev(() => { edit('t', () => S.project.folders.push({ id: 'x', name: '音', parent: '' })); renderBin(); });
    await p.dnd('#binGrid .fold[data-fid="x"]', '#binGrid .fold:not([data-fid="x"])'); R.eq('フォルダーをフォルダーへ', await p.ev(() => folderName('x')), '撮影 <1> › 音');
    R.is('自分の中へは入れられない', await p.ev(() => { const top = foldersIn('')[0].id; moveFolder(top, 'x'); return foldersIn('')[0].id === top; }));
    await menu(p, '#binGrid .fold', '名前を変更…'); await p.fill('#askV', '旅行'); await p.click('#askOk'); R.eq('名前の変更', (await names(p))[0], '/旅行');
    const f0 = await p.ev(() => JSON.stringify([S.project.folders, S.project.media.map(m => m.folder || '')])); await reopen(p);
    R.eq('開き直しても残る', await p.ev(() => JSON.stringify([S.project.folders, S.project.media.map(m => m.folder || '')])), f0);
    await menu(p, '#binGrid .fold', 'フォルダーを削除（中身は上に移す）'); R.eq('削除しても中身は上に残る', [(await names(p)).filter(n => n[0] !== '/').length, await p.ev(() => S.project.media.length)], [6, 7]);
    await p.key('Ctrl+Z'); R.eq('削除の取り消し', await p.ev(() => JSON.stringify([S.project.folders, S.project.media.map(m => m.folder || '')])), f0);
    // フリーズフレームは元の素材と同じ所
    await p.ev(async () => { const v = await T.add(await T.video({ name: 'v', sec: 1 })); mediaById(v).folder = 'x'; addClip(v, 20); seekTo(20.5); await freezeFrame(); }); R.eq('作った素材は、元の素材と同じフォルダー', await p.ev(() => S.project.media.at(-1).folder), 'x');
    await p.ev(async () => { await saveBundle(); const f = __made.at(-1); await openProjectFile(f); }); R.eq('素材ごと保存しても残る', await p.ev(() => S.project.folders.length), 3);
  },
};
