// 描き込み：履歴を変わった範囲だけで持つ・新しいブラシ・選択範囲・グラデーション・鉛筆
import { ready, at, menu, wait } from '../lib.mjs';

export default {
  '取り消しの履歴は、変わった範囲だけを持つ': async (R, open) => {
    const p = await ready(open, { w: 1600, h: 1200 }); await p.ev(() => { fitAll(); Object.assign(PAINT.brush, { size: 40, hardness: .7, opacity: 1, pSize: false, color: '#c33366' }); window.__shot = []; window.__sum = async () => { const c = K.art(); return [...new Uint8Array(await crypto.subtle.digest('SHA-1', c.getContext('2d').getImageData(0, 0, c.width, c.height).data))].join(); }; newLayerCmd(); });
    const full = 1600 * 1200, S_ = [await p.ev(() => __sum())];
    for (let i = 0; i < 14; i++) { await p.drag(await at(p, 100 + i * 90, 200 + i % 3 * 200), await at(p, 180 + i * 90, 260 + i % 3 * 200), { steps: 3 }); S_.push(await p.ev(() => __sum())); }
    await wait(500); const held = await p.ev(() => heldPixels()); R.is(`14 回描いても、持つ画素は、今の画像と元の画像の 2 枚分と少し（${(held / full).toFixed(2)} 枚分。前は 15 枚分）`, held < full * 2.3, held / full); R.eq('全体を持つのは、今の画像と、消した部分を戻すための元の画像だけ', await p.ev(() => [...PXA].filter(id => IMG.has(id)).length), 2);
    let ok = true; for (let i = 13; i >= 0; i--) { await p.key('Ctrl+Z'); if (await p.ev(() => __sum()) !== S_[i]) { ok = false; R.is(`${i} 回目に戻る`, false); break; } } R.is('1 つずつ取り消すと、どの段階も 1 画素も違わない', ok);
    for (let i = 1; i <= 14 && ok; i++) { await p.key('Ctrl+Shift+Z'); if (await p.ev(() => __sum()) !== S_[i]) { ok = false; R.is(`${i} 回目にやり直す`, false); } } R.is('1 つずつやり直しても同じ', ok);
    await p.ev(() => restore(5)); R.eq('履歴パネルで一気に戻っても同じ', await p.ev(() => __sum()), S_[4]); await p.drag(await at(p, 1300, 1000), await at(p, 1400, 1050), { steps: 3 }); await wait(500);
    R.is('戻ってから描くと、先の履歴の画像は捨てる', await p.ev(() => PXA.size) <= 7, await p.ev(() => [PXA.size, S.hist.length]));
    // 選択範囲を使う操作（範囲が分からない編集）
    await p.ev(() => { pselApply(artboards()[0], 'new', c => c.fillRect(300, 300, 200, 100)); clearInSel(); }); await wait(900); const h2 = await p.ev(() => heldPixels()); R.is('消去のあとも、違う範囲だけになる', h2 < full * 2.4, h2 / full);
    const a = await p.ev(() => __sum()); await p.key('Ctrl+Z'); await p.key('Ctrl+Shift+Z'); R.eq('消去の取り消しとやり直し', await p.ev(() => __sum()), a);
    // 保存してから取り消し、開き直し
    R.is('途中で自動保存しても、取り消しと保存の中身が正しい', await p.ev(async () => { S.dirty = true; await flushSave(); undo(); const b = await __sum(); S.dirty = true; await flushSave(); const id = S.doc.id; await openFromDb(id); await K.ready(); return b === await __sum() && Object.keys(S.doc.assets).length <= 2; }));
    // 同じ画像を 2 か所で使っているとき
    R.is('複製した片方だけを描いても、もう片方は変わらない', await p.ev(async () => { const L = artboards()[0].children[0]; select([L.id]); duplicate(); const d = K.sel(), o = L.asset; await imagesReady(); pixelEdit('塗りつぶし', x => { x.fillRect(0, 0, 50, 50); }); await __wait(400); return artboards()[0].children[0].asset === o && d.asset !== o && !!assetCanvas(o); }));
  },
};
