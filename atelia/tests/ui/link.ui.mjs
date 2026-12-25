// ほかのアプリとの往復：Moxion・Imagedit・moviedit を実際に開き、送る → 直す → 戻す を通しで確かめる
import { ready, menu, wait } from '../lib.mjs';
import { sink } from '../sink.mjs';

const settle = async p => { await p.ev(async () => { await imagesReady(); relayoutTexts(); await renderWarm(() => K.art()); }); await wait(120); };
const text = p => p.ev(() => document.querySelector('dialog.alk')?.textContent || '');
const close = p => p.ev(() => document.querySelector('dialog.alk')?.close());
// 新しいタブを開く代わりに、行き先を覚えておく
const catchOpen = p => p.ev(() => { window.open = u => { window.__opened = u; return { closed: false, focus() { } }; }; });
async function send(p, item) {
  await p.front(); await menu(p, 'ファイル', item); await p.until(() => !!document.querySelector('dialog.alk .alk-act .pri')); await p.ev(() => document.querySelector('dialog.alk .alk-act .pri').click());
  await p.until(() => /入りました|送りました|渡せませんでした/.test(document.querySelector('dialog.alk')?.textContent || '')); const t = await text(p); await close(p); return t;
}
// 「…に戻す」を押し、結果の文を返す
async function giveBack(p) { await p.until(() => !!document.querySelector('.alk-bar .btn')); await p.ev(() => document.querySelector('.alk-bar .btn').click()); await p.until(() => /反映|差し替え|差し替わり|渡せませんでした/.test(document.querySelector('dialog.alk')?.textContent || '')); const t = await text(p); await close(p); return t; }
// Moxion の今のコンポジションを、書き出しと同じ処理で 1 枚描く
const film = m => m.ev(async () => { let u = ''; const c = comp(); await frames(c, { w: c.w, h: c.h, a: 0, b: 1, n: 1, fps: c.fps, trans: false }, { stop: false, tick() { } }, async cv => { const b = await cv.convertToBlob({ type: 'image/png' }); u = await new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); }); }); return u; });
const layers = m => m.ev(() => comp().layers.map(l => ({ id: l.id, src: l.src?.id, type: l.type, name: l.name, parent: l.parent })));

export default {
  'Moxion に送り、直して戻す': async (R, open) => {
    const m = await open('/moxion/'); await m.ev(() => { $('#nGo').click(); }); await m.until(() => !!S.p && S.p.comps.length === 1);
    const p = await ready(open); const ids = await sink(p); await settle(p); await catchOpen(p); const t = await send(p, 'Moxion に送る…'); R.is('開いている作品に入る', /入りました/.test(t), t);
    await m.until(() => comp().layers.length > 5); const L = await layers(m), by = k => L.find(l => l.src === ids[k]), kinds = Object.fromEntries(Object.keys(ids).filter(k => k !== 'parts').map(k => [k, by(k)?.type]));
    R.eq('ふつうの図形と文字はそのまま、新しいものは画像になる', kinds, { plain: 'shape', skew: 'image', tile: 'image', rich: 'image', just: 'image', warp: 'image', bevel: 'image', photo: 'image', group: 'null', plainText: 'text', sym: 'image', sym2: 'image', path: 'shape', vert: 'image', adjusted: 'image' });
    R.eq('グループの中身は、ヌルの子になる', L.filter(l => l.parent && l.parent === by('group').id).length, 2);
    const look = async th => p.ev(async (u, th) => K.diff(K.art(), await K.draw(u, 800, 600), th), await film(m), th); let d = await look(70); R.is('Moxion でも同じ見た目', d.n < 2, d);
    // Moxion で名前と位置を変えてから、atelia で直す
    await m.ev(id => { edit(id, l => { l.name = '動かす長方形'; }, 'x'); }, by('plain').id).catch(() => { }); await m.ev(() => { window.open = u => { window.__opened = u; return { closed: false, focus() { } }; }; editSource(linkedSel()); });
    await p.until(() => !!document.querySelector('.alk-bar')); await p.front(); await p.ev(ids => { N(ids.skew).fills[0].color = '#c2255c'; N(ids.plain).x += 30; const n = N(ids.rich); n.text.runs[0].color = '#0b7285'; N(ids.warp).text.warp.bend = -.3; relayoutTexts(); removeNodes([ids.vert]); commit('直す'); }, ids); await settle(p);
    const u = await giveBack(p); R.is('変更が反映される', /変更を反映しました/.test(u), u); await m.until(id => !comp().layers.some(l => l.src?.id === id), ids.vert); const L2 = await layers(m);
    R.eq('同じものは、Moxion の同じレイヤーのまま（付けた動きが外れない）', Object.keys(kinds).filter(k => k !== 'vert').filter(k => L2.find(l => l.src === ids[k])?.id !== by(k).id), []); R.eq('消したものだけがなくなる', L2.length, L.length - 1); R.eq('Moxion で変えた名前は残る', L2.find(l => l.src === ids.plain).name, '動かす長方形');
    d = await look(70); R.is('直したあとも同じ見た目', d.n < 2, d);
  },
  'Imagedit で写真を直して戻す': async (R, open) => {
    const p = await ready(open); const ids = await sink(p); await settle(p); await catchOpen(p);
    await p.ev(ids => { const n = N(ids.photo); N(ids.tile).fills = [mkImagePaint(n.asset, { fit: 'cover' })]; commit('t'); select([ids.photo]); }, ids); await settle(p);
    const before = await p.ev(ids => { const n = N(ids.photo); window.__a = K.art(); return { asset: n.asset, mask: n.lmask.asset, m: JSON.stringify(n.lmask.m), box: [n.x, n.y, n.w, n.h, n.rotation], n: Object.keys(serializeDoc().assets).length }; }, ids);
    await menu(p, 'イメージ', 'Imagedit で直す'); await p.until(() => !!window.__opened); const url = await p.ev(() => new URL(window.__opened, location.href).pathname + new URL(window.__opened, location.href).search);
    const q = await open(url); await q.until(() => !!(S && S.key && P) && !!document.querySelector('.alk-bar .btn')); await wait(400);
    await q.ev(() => { const r = [...document.querySelectorAll('input[type=range]')].find(e => /露光量/.test(e.getAttribute('aria-label') || e.closest('label,.row,div')?.textContent || '')); if (r) { r.value = 1.2; r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true })); } if (!P.exposure) { P.exposure = 1.2; requestRender(); } }); await wait(500); await q.shot('imagedit');
    const t = await giveBack(q); R.is('atelia に戻る', /写真を差し替えました|差し替わります/.test(t), t); /* atelia のタブに戻る。混んでいて返事が遅れたときは、戻ったときに受け取る */ await p.front(); await p.ev(() => { dispatchEvent(new Event('focus')); }); await p.until((id, a) => N(id).asset !== a, ids.photo, before.asset); await settle(p);
    const after = await p.ev(ids => { const n = N(ids.photo), a = K.art(); return { asset: n.asset, mask: n.lmask?.asset, m: JSON.stringify(n.lmask?.m), box: [n.x, n.y, n.w, n.h, n.rotation], fill: N(ids.tile).fills[0].asset === n.asset, n: Object.keys(serializeDoc().assets).length, hid: [K.px(window.__a, 50, 400), K.px(a, 50, 400)], see: [K.px(window.__a, 250, 420), K.px(a, 250, 420)], other: K.diff(K.image(300, 280, x => x.drawImage(window.__a, 0, 0)), K.image(300, 280, x => x.drawImage(a, 0, 0))).n }; }, ids);
    R.is('マスクと位置は変わらない', after.mask === before.mask && after.m === before.m && after.box.join() === before.box.join(), [before, after]); R.is('見えている所だけが明るくなる', after.see[1][2] > after.see[0][2] + 10 && after.hid[0].join() === after.hid[1].join(), [after.see, after.hid]); R.is('同じ写真を使った塗りも替わる', after.fill); R.eq('ほかの所は変わらない', after.other, 0); R.eq('使わなくなった画像は残さない', after.n, before.n); await p.shot('photo-back');
    await p.front(); await p.key('Ctrl+Z'); await settle(p); R.eq('取り消しで元の写真に戻る', await p.ev(id => N(id).asset, ids.photo), before.asset);
  },
  'moviedit に送る': async (R, open) => {
    const m = await open('/moviedit/'); await m.until(() => !!document.querySelector('#homeNew')); await wait(300); await m.ev(() => document.querySelector('#homeNew').click()); await m.until(() => !!document.querySelector('#importBtn')?.offsetParent); await wait(500);
    const p = await ready(open); await sink(p); await settle(p); await catchOpen(p); const t = await send(p, 'moviedit に送る…'); R.is('素材ビンに入る', /入りました/.test(t), t); await wait(600); await m.front(); await wait(300); await m.shot('moviedit'); R.is('素材ビンに 1 つ増える', await m.ev(() => /test/.test(document.querySelector('#binGrid').textContent)));
  },
};
