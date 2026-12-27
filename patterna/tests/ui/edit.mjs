// 編集・保存・読み込み・書き出し
import zlib from 'node:zlib';
import { wait } from '../lib.mjs';
const idle = p => p.until(() => !dirty && !making && bmpDoc === cur && !raf);
const T = (p, id) => p.ev(id => start(Pat.template(id)), id).then(() => idle(p));
const at = p => p.ev(() => { const s = shape(), r = work.getBoundingClientRect(), q = toScr(...Pat.pt(actM(), s.x, s.y)); return [r.x + q[0], r.y + q[1]]; });
const drop = (p, files) => p.ev(files => addFiles(files.map(([n, t, d]) => new File([d], n, { type: t }))), files);
export default {
  async 図形をじかに直す(R, open) {
    const p = await open(); await p.click('#hNew'); await idle(p); await p.ev(() => fit()); await wait(100);
    /* 1 単位の外の写しを押しても、同じ図形をつかめる */
    const [x, y, w] = await p.ev(() => { const r = work.getBoundingClientRect(), a = toScr(60, 60); return [r.x + a[0], r.y + a[1], G.w / G.r]; });
    await p.drag([x + w, y], [x + w + 40, y + 30], { mods: 1 }); const s = await p.ev(() => ({ ...shape(), z: G.sx, act })); R.is('写しをつかんで動かす', Math.abs(s.x - 60 - 40 / s.z) < .1 && Math.abs(s.y - 60 - 30 / s.z) < .1 && s.act.kx === 1, s);
    await p.key('Ctrl+Z'); R.eq('元に戻す', await p.ev(() => [cur.shapes[0].x, at]), [60, 0]); await p.key('Ctrl+Shift+Z'); R.is('やり直す', await p.ev(() => cur.shapes[0].x !== 60)); await p.key('Ctrl+Z');
    await p.ev(() => { sel = cur.shapes[0].id; act = { i: 0, kx: 0, ky: 0 }; render(); }); await wait(60);
    const k = await p.ev(() => { const r = work.getBoundingClientRect(); return knobs().map(k => [k.p[0] + r.x, k.p[1] + r.y]); }), z = s.z;
    await p.drag(k[2], [k[2][0] + 20 * z, k[2][1] + 10 * z]); R.eq('角で大きさ（反対の角は動かない）', await p.ev(() => { const s = shape(); return [s.w, s.h, s.x - s.w / 2, s.y - s.h / 2]; }), [90, 80, 25, 25]);
    const o = await at(p), t = await p.ev(() => { const r = work.getBoundingClientRect(), k = knobs().at(-1).p; return [k[0] + r.x, k[1] + r.y]; }); await p.drag(t, [o[0] + 80, o[1]], { mods: 8 }); R.eq('丸で回転', await p.ev(() => shape().rot), 90);
    const n = await p.ev(() => hist.length); await p.ev(() => work.focus()); for (let i = 0; i < 3; i++) await p.key('Right'); await p.key('Shift+Down'); R.eq('矢印', await p.ev(() => [shape().x - 70, shape().y - 65]), [3, 10]); R.is('続けた矢印は、履歴 1 つにまとまる', await p.ev(() => hist.length) === n + 1);
    await p.key('Ctrl+D'); await p.key('['); R.eq('複製して奥へ', await p.ev(() => [cur.shapes.length, cur.shapes.findIndex(s => s.id === sel)]), [2, 0]); await p.key('Delete'); R.eq('削除', await p.ev(() => cur.shapes.length), 1);
    for (const a of await p.ev(() => $$('#add button').map(b => b.dataset.a))) await p.click(`#add [data-a="${a}"]`); R.eq('すべての図形を足せる', await p.ev(() => [cur.shapes.length, Pat.clean(JSON.parse(JSON.stringify(cur)), safeBody).shapes.length]), [12, 12]);
    await p.ev(() => { sel = cur.shapes.find(s => s.type === 'text').id; render(); }); await p.fill('#sTxt', '春<夏>&'); R.eq('文字を変える', await p.ev(() => shape().text), '春<夏>&'); await idle(p);
  },
  async 調整の欄(R, open) {
    const p = await open(); await T(p, 'shippo');
    for (const [t] of await p.ev(() => Pat.LAYOUTS)) { await p.click(`#lay [data-l="${t}"]`); await idle(p); R.eq('並べ方 ' + t, await p.ev(() => cur.layout.type), t); }
    await p.fill('[data-n="layout.scale"]', '５０'); R.eq('全角の数', await p.ev(() => cur.layout.scale), 50); await p.fill('[data-n="layout.scale"]', 'abc'); R.eq('数でないものは無視', await p.ev(() => cur.layout.scale), 50);
    await p.ev(() => setAcc($('[data-acc=jitter]'), true)); await wait(700); await p.fill('#seed', '777'); R.eq('番号', await p.ev(() => cur.jitter.seed), 777); await p.click('#seedN'); R.is('番号を変える', await p.ev(() => cur.jitter.seed !== 777));
    const c = await p.ev(() => cur.colors); await p.click('#cols button:nth-child(1)'); await p.click('#cSwap'); await p.click('#cols button:nth-child(2)'); R.eq('色の入れ替え', await p.ev(() => cur.colors), [c[1], c[0], c[2]]);
    for (let i = 0; i < 5; i++) await p.click('#cols button:last-child'); R.eq('8 色まで', await p.ev(() => [cur.colors.length, $$('#cols button').length]), [8, 8]); await p.click('#sg button:nth-child(7)'); R.eq('提案', await p.ev(() => cur.colors.length), 8);
    await p.click('#cDel'); R.is('色を消しても、番号が範囲に収まる', await p.ev(() => cur.colors.length === 7 && cur.shapes.every(s => (s.fill ?? 0) < 7)));
    for (const v of ['wall', 'wrap', 'card']) { await p.ev(() => $('#vMode [data-v=mock]').click()); await p.click(`#mk [data-v="${v}"]`); await wait(200); R.is('使用例 ' + v, await p.ev(() => { const d = mock.getContext('2d').getImageData(0, 0, mock.width, mock.height).data, s = new Set(); for (let i = 0; i < d.length; i += 4004) s.add(d[i] + ',' + d[i + 1]); return s.size > 20; })); }
  },
  async 保存と作業用ファイル(R, open) {
    const p = await open(); await T(p, 'asanoha'); await p.ev(() => commit(withKey('layout.scale', 80), '大きさ')); await p.until(() => !dirty); const a = await p.ev(() => cur);
    await p.goto('/patterna/'); await p.until(() => document.querySelector('.rc .nm')); await p.click('.rc .nm'); await idle(p); R.eq('自動で保存したものを開く', await p.ev(() => cur), a);
    await p.key('Ctrl+S'); const f = await p.ev(async () => [__made[0].name, await __made[0].text()]); R.eq('ファイル名', f[0], '麻の葉.patterna'); await p.ev(() => goHome()); await p.ev(t => openWork(new File([t], 'a.patterna')), f[1]); await idle(p);
    const b = await p.ev(() => cur); R.eq('読み込むと同じ中身（作った日時も）', { ...b, id: 0, updatedAt: 0 }, { ...a, id: 0, updatedAt: 0 }); R.is('別の作品になる', a.id !== b.id); R.eq('違うファイルは断る', await p.ev(() => openWork(new File(['{"app":"x"}'], 'x.patterna'))), false);
    await p.ev(() => goHome()); R.eq('一覧', await p.ev(() => $$('.rc').length), 2); await p.click('.rc .link.del'); await p.click('#dlg [type=submit]'); await p.until(() => $$('.rc').length === 1);
    /* 同じ作品を 2 つのタブで */
    await p.click('.rc .nm'); await idle(p); const q = await open(); await q.until(() => document.querySelector('.rc .nm')); await q.click('.rc .nm'); await q.until(() => document.querySelector('dialog.akp')); R.is('別のタブで編集中と知らせる', await q.ev(() => AppKeep.away));
  },
  async 素材の無害化(R, open) {
    const p = await open(); await p.click('#hNew'); await idle(p); await p.send('Network.enable'); const net = []; const sub = m => { if (m.method === 'Network.requestWillBeSent') net.push(m.params.request.url); }; await p.ev(() => { window.__bad = 0; });
    await drop(p, [['悪い.svg', 'image/svg+xml', `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 100 100" onload="__bad=1"><script>__bad=2</script><style>@import url(https://example.com/a.css); .a{fill:#f00;stroke:url(https://example.com/x)} #g1{fill:#0f0 !important} body{display:none} rect{fill:blue}</style>
      <defs><linearGradient id="a b"><stop offset="0"/></linearGradient></defs><rect class="a" width="50" height="50" onclick="__bad=3"/><rect id="g1" class="a" x="50" width="50" height="50"/><foreignObject width="9" height="9"><body xmlns="http://www.w3.org/1999/xhtml"><img src="x" onerror="__bad=4"/></body></foreignObject>
      <a xlink:href="javascript:__bad=5"><circle cx="50" cy="75" r="20" style="fill:url(#x&quot;)"/></a><image href="https://example.com/i.png" width="9" height="9"/><use href="https://example.com/s.svg#a"/><animate attributeName="x" onbegin="__bad=6"/><set attributeName="href" to="javascript:1"/></svg>`]]);
    await idle(p); await wait(200); const r = await p.ev(() => ({ bad: __bad, body: Object.values(cur.assets)[0].body, out: Pat.svg(cur), hidden: getComputedStyle(document.body).display, n: cur.shapes.length, said: __said }));
    R.eq('スクリプトが動かない', r.bad, 0); R.is('危ないものが残らない', !/script|onload|onclick|onerror|javascript|example\.com|foreignObject|<style|animate|<set|class=/i.test(r.body), r.body); R.is('ページの見た目に影響しない', r.hidden !== 'none'); R.is('スタイルは属性に直る', r.body.includes('fill="#f00"') && r.body.includes('fill="#0f0"'), r.body); R.is('取り除いたことを知らせる', r.said.some(s => /取り除いた/.test(s)), r.said); R.eq('図形になる', r.n, 2);
    const bomb = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9"><g id="a0"><rect width="1" height="1"/></g>' + [...Array(9)].map((_, i) => `<g id="a${i + 1}">${`<use href="#a${i}"/>`.repeat(10)}</g>`).join('') + '</svg>';
    await drop(p, [['爆発.svg', 'image/svg+xml', bomb], ['輪.svg', 'image/svg+xml', '<svg xmlns="http://www.w3.org/2000/svg"><g id="a"><use href="#a"/></g></svg>'], ['文.svg', 'image/svg+xml', 'なし'], ['空.svg', 'image/svg+xml', '<svg xmlns="http://www.w3.org/2000/svg"/>']]); R.eq('悪いファイルは足さない', await p.ev(() => cur.shapes.length), 2);
    /* 作業用ファイルに仕込んだもの */
    await p.ev(async () => { const d = JSON.parse(JSON.stringify(cur)), k = Object.keys(d.assets)[0]; d.assets[k].body = '<image href="x" onerror="__bad=9"/><rect width="9" height="9" onclick="__bad=9"/></g><script>__bad=9<\/script>'; await openWork(new File([JSON.stringify({ app: 'patterna', kind: 'work', version: 1, doc: d })], 'x.patterna')); }); await wait(300); R.is('作業用ファイルも無害化する', await p.ev(() => __bad === 0 && !/script|onerror/.test(Pat.svg(cur)))); R.eq('外と通信しない', net.filter(u => /example/.test(u)), []);
  },
  async Lineaの形のSVGと画像(R, open) {
    const p = await open(); await p.click('#hNew'); await idle(p);
    await drop(p, [['線.svg', 'image/svg+xml', '<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="800" height="600" viewBox="0 0 800 600"><g id="layer1" inkscape:groupmode="layer" inkscape:label="線" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M100 100C200 50 400 500 700 300" stroke="#c03" stroke-width="12"/></g></svg>']]); await idle(p);
    const r = await p.ev(async () => { const s = shape(), c = await tile({ ...cur, bg: null, shapes: [s] }, 2), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let red = 0, other = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) d[i] > 180 && d[i + 1] < 40 ? red++ : other++; return { red, other, ratio: s.w / s.h }; }); R.is('線だけが同じ色で入る', r.red > 100 && !r.other && Math.abs(r.ratio - 4 / 3) < .01, r);
    await p.ev(() => $('#pS input[type=checkbox]').click()); await idle(p); R.is('配色の 1 色で塗る', await p.ev(() => shape().tint && Pat.svg(cur).includes('currentColor')));
    await p.ev(async () => { const c = canvas(3000, 1500), x = c.getContext('2d'); x.fillStyle = '#0a0'; x.fillRect(0, 0, 1500, 1500); const b = await new Promise(r => c.toBlob(r)); await addFiles([new File([b], '絵.png', { type: 'image/png' })]); }); await idle(p); R.eq('画像は長辺 1200px に縮める（透明は残す）', await p.ev(() => { const a = Object.values(cur.assets).at(-1); return [a.w, a.h, a.data.slice(0, 14)]; }), [1200, 600, 'data:image/png']);
  },
  async 配色の読み込み(R, open) {
    const p = await open(); await T(p, 'seigaiha'); const q = await open({}, '/palettia/'); const j = await q.ev(() => Pal.json([{ id: 'a', name: '港', createdAt: 1, updatedAt: 1, source: { name: 'a.png', w: 1, h: 1 }, count: 3, colors: [{ hex: '#d94f30', share: .6 }, { hex: '#2f6fb0', share: .3 }, { hex: '#f2c14e', share: .1 }], theme: {}, picks: [], base: [] }]));
    await p.ev(t => addFiles([new File([t], '港.json', { type: 'application/json' })]), j); await p.until(() => dlg.open); await p.click('#dlg [type=submit]'); R.eq('明るさの順をそろえて入れ替える', await p.ev(() => cur.colors), ['#f2c14e', '#2f6fb0', '#d94f30']);
  },
  async 書き出し(R, open) {
    const p = await open(); await T(p, 'seigaiha');
    await p.click('#eExport'); await p.click('#dlg [type=submit]'); await p.until(() => __made.length === 1); R.eq('画面から SVG', await p.ev(() => [__made[0].name, __made[0].type]), ['青海波.svg', 'image/svg+xml']);
    R.eq('広い面の大きさ', await p.ev(async () => { const i = await createImageBitmap((await build({ ...EX, fmt: 'wide', px: '', w: 1001, h: 777, kw: 130 }))[0]); return [i.width, i.height]; }), [1001, 777]);
    const b = Buffer.from(await p.ev(async () => { const b = new Uint8Array(await (await build({ ...EX, fmt: 'pdf', mm: '100x148', kw: 100 }))[0].arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); }), 'base64'), t = b.toString('latin1'), [, w, h, n] = t.match(/Width (\d+)\/Height (\d+).*?Length (\d+)/).map(Number), o = t.indexOf('stream\n', t.indexOf('5 0 obj')) + 7, px = zlib.inflateSync(b.subarray(o, o + n));
    R.eq('PDF の大きさと画素', [w, h, px.length, /MediaBox\[0 0 283\.4646 419\.5276\]/.test(t)], [1181, 1748, 1181 * 1748 * 3, true]);
    const [tw, th] = await p.ev(() => Pat.pixels(Pat.plan(cur), 300 / 96)); let bad = 0; for (let y = 0; y < h - th; y += 7) for (let x = 0; x < w - tw; x += 7) for (let c = 0; c < 3; c++) if (px[(y * w + x) * 3 + c] !== px[((y + th) * w + x + tw) * 3 + c]) bad++; R.eq('PDF の中でも 1 単位ごとに同じ', bad, 0);
    const css = await p.ev(async () => { const s = await (await build({ ...EX, fmt: 'css', kw: 100 }))[0].text(), d = el('div', { class: 'pattern', style: 'position:fixed;left:0;top:0;width:360px;height:240px;z-index:999' }); document.head.append(el('style', {}, s)); document.body.append(d); await __wait(300); return [getComputedStyle(d).backgroundSize, s.length]; }); R.eq('CSS が効く', css[0], '120px 60px');
    const { data } = await p.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: 360, height: 240, scale: 1 } }); const colors = await p.ev(async u => { const i = new Image(); i.src = 'data:image/png;base64,' + u; await i.decode(); const c = canvas(360, 240), x = c.getContext('2d'); x.drawImage(i, 0, 0); const d = x.getImageData(0, 0, 360, 240).data, m = {}; for (let i = 0; i < d.length; i += 4) { const k = '#' + [d[i], d[i + 1], d[i + 2]].map(v => v.toString(16).padStart(2, '0')).join(''); m[k] = (m[k] || 0) + 1; } return Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => x[0]).sort(); }, data); R.eq('CSS で模様が見える', colors, ['#1f3a5f', '#4f7ca8', '#f4ecd8']);
    R.is('大きすぎる指定は断る', await p.ev(() => !!exportInfo({ ...EX, fmt: 'wide', px: '', w: 99999, h: 10 }).bad && !!exportInfo({ ...EX, fmt: 'pdf', mm: '', mw: 'x', mh: 10 }).bad));
  },
  async スマホ(R, open) {
    const p = await open({ width: 390, height: 844, mobile: true }); await p.tap('#hWg button:nth-child(3)'); await idle(p); R.eq('横にはみ出さない', await p.ev(() => document.documentElement.scrollWidth), 390); await p.tap('#wg button:nth-child(2)'); await idle(p); R.eq('ひな形を替える', await p.ev(() => cur.name), '青海波'); R.eq('素材を足す欄は出さない', await p.ev(() => $('#add').offsetParent === null), true);
    await p.tap('#lay [data-l=grid]'); R.eq('並べ方', await p.ev(() => cur.layout.type), 'grid'); await p.tap('#eExport'); R.is('書き出し', await p.ev(() => dlg.open)); await p.ev(() => dlg.close());
  },
};
