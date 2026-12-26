// atelia に送る（../../../applink.js）。両方のアプリを実際に開いて確かめる
import { pic, now, calm, FIVE, THREE, wait } from '../lib.mjs';
const sheet = p => p.ev(() => document.querySelector('dialog.alk')?.innerText || ''), brands = p => p.ev(() => { const b = JSON.parse(localStorage.getItem('atelia.brand') || 'null'); return b ? b.sets.map(s => [s.name, s.colors.join(' '), s.id === b.cur]) : []; });
const left = p => p.ev(() => AppLink.inbox ? new Promise(res => { const r = indexedDB.open('apps-link', 1); r.onsuccess = () => { const q = r.result.transaction('items').objectStore('items').getAll(); q.onsuccess = () => { r.result.close(); res(q.result.length); }; }; }) : -1);
/* 送る画面で「送る」を押し、[送る前の文, 結果の文] を返す */
async function send(p, open, pick) {
  await p.front(); await open(); await p.until(() => document.querySelector('dialog.alk .alk-act .pri')?.textContent === '送る'); const a = await sheet(p); if (pick) await p.ev(t => { [...document.querySelectorAll('dialog.alk .chip')].find(b => b.textContent.startsWith(t)).click(); }, pick);
  await p.ev(() => document.querySelector('dialog.alk .alk-act .pri').click()); await p.until(() => /入りました|送りました|渡せませんでした/.test(document.querySelector('dialog.alk')?.innerText || '')); const b = await sheet(p); await p.ev(() => document.querySelector('dialog.alk').close()); return [a, b];
}
const btn = p => () => p.click('#eSend'), hex = async p => (await now(p)).colors.map(c => c.hex).join(' ');
export default {
  async ateliaを開いていないとき(R, open) {
    const p = await open(); await pic(p, FIVE, { name: '港.png' }); await p.ev(() => take({ hex: '#123456', x: 3, y: 4 })); await p.ev(() => { window.open = u => { window.__opened = u; return { closed: false, focus() { } }; }; });
    const [a, b] = await send(p, btn(p)); R.is('送る前の説明', /ブランドカラーに、配色の名前の組として入ります/.test(a) && /すべて（6 色）/.test(a) && /採った色だけ（1 色）/.test(a) && !/moviedit|素材|写真/.test(a), a); R.is('受け取り待ち', /atelia を開くと、ブランドカラーに配色が入ります/.test(b), b); R.eq('置き場に 1 つ', await left(p), 1);
    const q = await open({}, '/atelia/'); await q.until(() => !!localStorage.getItem('atelia.brand')); R.eq('作品を開かなくても入る', await brands(q), [['港', await hex(p) + ' #123456', true]]); await q.until(() => (document.querySelector('.toasts,#toasts')?.textContent || '').includes('ブランドカラーに追加しました')); R.eq('置き場は空になる', await left(p), 0);
    R.is('外に送らない', await p.ev(() => fetch('/blank').then(() => false, () => true)));
  },
  async 送り直す(R, open) {
    const q = await open({}, '/atelia/'), p = await open(); await pic(p, FIVE, { name: '港.png' }); const [, b] = await send(p, btn(p)); R.is('開いている atelia にすぐ入る', /atelia のブランドカラーに、配色が入りました/.test(b), b); R.eq('組', await brands(q), [['港', await hex(p), true]]);
    await p.ev(() => setCount(3, true)); await send(p, btn(p)); R.eq('色数を変えて送ると入れ替わる', await brands(q), [['港', await hex(p), true]]); await p.click('#eSave'); await p.click('#dlg [type=submit]'); await p.until(() => cur.ent.saved && !dlg.open); await calm(p); await send(p, btn(p)); R.eq('下書きを保存しても同じ組', (await brands(q)).length, 1);
    await pic(p, THREE, { name: '旗.png' }); await calm(p); await p.click('#sl .pt:last-child .ib'); await p.until(() => document.querySelector('.menu .mi')); await send(p, () => p.ev(() => [...document.querySelectorAll('.menu .mi')].find(b => b.textContent.startsWith('atelia に送る')).click())); R.eq('下の段からは、選んだ配色を送る', (await brands(q)).map(s => s[0]), ['港']);
    await p.ev(() => take({ hex: '#123456', x: 3, y: 4 })); await send(p, btn(p), '採った色だけ'); R.eq('採った色だけ', (await brands(q)).at(-1), ['旗', '#123456', true]); R.eq('開いている配色は変わらない', (await now(p)).name, '旗');
  },
  async しくみがないとき(R, open) { const p = await open({}, '/blank'); await p.send('Network.enable'); await p.send('Network.setBlockedURLs', { urls: ['*applink.js'] }); await p.goto('/palettia/'); await pic(p, FIVE); R.eq('送るボタンもメニューも出さない', await p.ev(() => [$('#eSend').hidden, MENUS.file().some(m => /送る/.test(m[0]))]), [true, false]); R.eq('ほかは使える', (await now(p)).colors.length, 5); await calm(p); p.errors.length = 0; },
};
