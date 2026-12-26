// 写真の読み込みと、色の取り出し
import { pic, now, THREE, FIVE } from '../lib.mjs';
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), said = p => p.ev(() => __said.splice(0));
const give = (p, how, list) => p.ev(async (how, list) => { // how の方法でファイルを渡す。list は [名前, 種類, 中身の先頭 or 色]
  const dt = new DataTransfer(); for (const [n, t, c] of list) { let b; if (Array.isArray(c)) b = new Uint8Array(c); else { const k = new OffscreenCanvas(40, 30), x = k.getContext('2d'); x.fillStyle = c; x.fillRect(0, 0, 40, 30); b = await k.convertToBlob({ type: t }); } dt.items.add(new File([b], n, { type: t })); }
  if (how === 'drop') { for (const e of ['dragenter', 'dragover', 'drop']) document.body.dispatchEvent(new DragEvent(e, { bubbles: true, cancelable: true, dataTransfer: dt })); } else if (how === 'paste') document.body.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: dt }));
  else { const i = document.querySelector(how); i.files = dt.files; i.dispatchEvent(new Event('change')); }
}, how, list);
export default {
  async 決まった割合の3色(R, open) {
    const p = await open();
    for (const [type, tol] of [['image/png', 0], ['image/jpeg', 3], ['image/webp', 3]]) for (const w of [3000, 900]) {
      await pic(p, THREE, { type, w, h: Math.round(w * 2 / 3) });
      for (const n of [3, 5, 12]) { await p.ev(n => setCount(n, true), n); const { colors } = await now(p); R.is(`${type} ${w}px ${n} 色`, colors.length === 3 && colors.every((c, i) => Math.abs(c.share - [.6, .3, .1][i]) <= .005 && rgb(c.hex).every((v, k) => Math.abs(v - rgb(THREE[i][0])[k]) <= tol)), colors); }
    }
    R.eq('少ないときの知らせ', await p.ev(() => $('#few').textContent), '似た色をまとめて 3 色になりました'); R.eq('割合の表示の合計', await p.ev(() => Math.round($$('#cl .pc').reduce((s, e) => s + parseFloat(e.textContent) * 10, 0))), 1000);
  },
  async 二回調べても同じ(R, open) {
    const noise = p => p.ev(async () => { let s = 9; const c = new OffscreenCanvas(1500, 1100), x = c.getContext('2d'); for (let i = 0; i < 1500; i++) { const r = () => (s = s * 48271 % 2147483647) / 2147483647; x.fillStyle = `hsl(${r() * 360} ${r() * 100}% ${r() * 100}%)`; x.fillRect(r() * 1500, r() * 1100, r() * 160, r() * 120); } const b = await c.convertToBlob({ type: 'image/jpeg', quality: .85 }); await openPhoto(new File([b], 'a.jpg')); const q = JSON.stringify([cur.base, cur.colors, cur.theme]); return q; });
    const p = await open(), a = await noise(p), b = await noise(p); R.is('続けて開く', a === b); const q = await open(); R.is('開き直す', await noise(q) === a); R.is('12 色まで出る', await q.ev(() => { setCount(12, true); return cur.colors.length === 12; }));
  },
  async 透明と向き(R, open) {
    const p = await open(); await pic(p, [['#2f6fb0', 0, 0, .3, 1], ['#d94f30', .3, 0, .1, 1]]); { const { colors } = await now(p); R.is('不透明な所だけで 100%', colors.length === 2 && Math.abs(colors[0].share - .75) < .005 && colors[0].hex === '#2f6fb0' && colors[1].hex === '#d94f30', colors); } R.eq('縮小画像', await p.ev(() => cur.thumb.type), 'image/webp');
    await pic(p, []); R.eq('すべて透明', await said(p), ['色を取り出せませんでした（写真全体が透明です）']); R.eq('前の写真は残る', (await now(p)).colors.length, 2);
    R.eq('EXIF の向き', await p.ev(async () => { const c = new OffscreenCanvas(300, 100), x = c.getContext('2d'); x.fillStyle = '#d94f30'; x.fillRect(0, 0, 300, 100); x.fillStyle = '#2f6fb0'; x.fillRect(0, 0, 60, 100); const b = new Uint8Array(await (await c.convertToBlob({ type: 'image/jpeg', quality: 1 })).arrayBuffer());
      const ex = [0xff, 0xe1, 0, 34, 69, 120, 105, 102, 0, 0, 77, 77, 0, 42, 0, 0, 0, 8, 0, 1, 1, 18, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0]; await openPhoto(new File([b.slice(0, 2), new Uint8Array(ex), b.slice(2)], 'r.jpg')); const v = cur.photo; return [cur.source.w, cur.source.h, v.px[2] > 150, v.px[(v.w * (v.h - 1)) * 4] > 190]; }), [100, 300, true, true]);
  },
  async 渡し方(R, open) {
    const p = await open(); await give(p, 'drop', [['海.png', 'image/png', '#2f6fb0'], ['b.png', 'image/png', '#ffffff']]); await p.until(() => cur?.name === '海'); R.eq('落とす。1 枚目だけ', await said(p), ['1 枚目だけを読み込みました']); R.eq('起動画面から切り替わる', await p.ev(() => [$('#home').hidden, $('#ed').hidden, document.title]), [true, false, '海 — Palettia']);
    await give(p, 'paste', [['image.png', 'image/png', '#d94f30']]); await p.until(() => cur.colors[0].hex === '#d94f30'); R.eq('貼り付け', (await now(p)).name, '無題の配色');
    await give(p, '#fPhoto', [['c.webp', 'image/webp', '#6a8f4e']]); await p.until(() => cur.name === 'c'); await give(p, '#fShot', [['image.jpg', 'image/jpeg', '#101010']]); await p.until(() => cur.name === '無題の配色'); R.eq('選ぶ・撮影する', await said(p), []);
    await give(p, 'paste', []); R.eq('画像のない貼り付け', await said(p), ['貼り付けられる画像がありません']);
  },
  async 読めないファイル(R, open) {
    const p = await open(), no = w => `写真を読み込めませんでした（${w}）`, H = s => [...s].map(c => c.charCodeAt(0));
    for (const [n, c, w] of [['a.jpg', H('GIF89a...'), 'JPEG・PNG・WebP を選んでください'], ['a.heic', [0, 0, 0, 24, ...H('ftypheic')], 'HEIC は、JPEG に変えてから選んでください'], ['a.jpg', [255, 216, 255, 224, 0, 16, 1, 2, 3], 'ファイルが壊れているか、大きすぎます'], ['空.png', [], 'JPEG・PNG・WebP を選んでください']]) { await give(p, '#fPhoto', [[n, 'image/jpeg', c]]); await p.until(() => __said.length); R.eq(n, await said(p), [no(w)]); }
    R.is('起動画面のまま', await p.ev(() => !$('#home').hidden && !cur)); await p.ev(async () => { const f = new File([new Uint8Array([255, 216, 255, 1])], 'big.jpg'); Object.defineProperty(f, 'size', { value: 101 * 1024 * 1024 }); await openPhoto(f); }); R.eq('100MB まで', await said(p), [no('100MB までのファイルを選んでください')]); p.errors.length = 0;
  },
  async 続けて選ぶと後のものだけ(R, open) { const p = await open(); await p.ev(async () => { const mk = async (h, n) => { const c = new OffscreenCanvas(2400, 1600), x = c.getContext('2d'); x.fillStyle = h; x.fillRect(0, 0, 2400, 1600); return new File([await c.convertToBlob()], n); }; const [a, b] = [await mk('#d94f30', 'a.png'), await mk('#2f6fb0', 'b.png')]; openPhoto(a); await openPhoto(b); await __wait(700); }); const s = await now(p); R.eq('後の写真', [s.name, s.colors[0].hex], ['b', '#2f6fb0']); },
  async 外に送らない(R, open) {
    const p = await open(), seen = []; await p.send('Network.enable'); await p.ev(() => { window.__csp = []; addEventListener('securitypolicyviolation', e => __csp.push(e.violatedDirective)); }); await pic(p, FIVE);
    R.eq('読み込んだもの', await p.ev(() => performance.getEntriesByType('resource').map(e => e.name).filter(u => !/^(blob:|data:|https:\/\/fonts\.)/.test(u))), seen); R.eq('CSP の違反', await p.ev(() => __csp), []); R.is('通信は止められる', await p.ev(() => fetch('/blank').then(() => false, () => true)));
  },
};
