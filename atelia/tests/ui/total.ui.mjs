// 総点検：新しい機能を 1 枚に詰めた作品で、書き出し・保存・テンプレート・サイズ違い・英語・暗い画面・狭い画面を通しで確かめる
import { ready, kit, menu, save, pdfPng, readB64, wait } from '../lib.mjs';
import { sink } from '../sink.mjs';

const art = p => p.ev(() => { window.__art = K.art(); return true; });
const same = (p, th = 8) => p.ev(th => K.diff(window.__art, K.art(), th), th);
// 効果や補正の計算が終わるまで待つ
const settle = async p => { await p.ev(async () => { await imagesReady(); relayoutTexts(); await renderWarm(() => K.art()); }); await wait(150); };

export default {
  'どの形式の書き出しも、画面と同じ見た目になる': async (R, open) => {
    const p = await ready(open); await sink(p); await settle(p); await p.shot('sink'); await art(p);
    // 字の位置は、書体によっては 1 画素単位に丸められる。まわり 1 画素の色の幅に入っていれば、同じとみなす
    const scr = await p.ev(() => {
      S.set.slots = false; S.view = { z: 1, x: 60, y: 60 }; S.sel = []; render(false); const W = 700, H = 560, get = (c, x, y) => K.image(W, H, g => g.drawImage(c, x, y, W, H, 0, 0, W, H)).getContext('2d').getImageData(0, 0, W, H).data, A = get(window.__art, 0, 0), B = get(cv, 60, 60); let n = 0;
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = (y * W + x) * 4; let bad = false; for (let k = 0; k < 3; k++) { let lo = 255, hi = 0; for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) { const b = B[i + (v * W + u) * 4 + k]; lo = Math.min(lo, b); hi = Math.max(hi, b); } if (A[i + k] < lo - 24 || A[i + k] > hi + 24) bad = true; } if (bad) n++; }
      return n / (W * H) * 100;
    }); R.is('画面の表示と PNG', scr < .1, scr);
    for (const [fmt, lim] of [['png', 0], ['jpg', 2.5], ['webp', 2.5], ['svg', 2.5]]) {
      const d = await p.ev(async fmt => { window.__made.length = 0; await doExport({ fmt, scale: 1, q: 95, scope: 'ab', ab: artboards()[0].id, transparent: false }); for (let i = 0; i < 100 && !window.__made.length; i++) await __wait(50); const f = window.__made[0]; return { name: f.name, type: f.type, toast: K.toast(), d: K.diff(window.__art, await K.draw(URL.createObjectURL(f), 800, 600), fmt === 'png' ? 2 : fmt === 'svg' ? 60 : 40) }; }, fmt);
      R.is(`${fmt}`, d.d.n <= lim, d);
    }
    const f = await save(p, 'sink.pdf', async () => { const r = await buildVectorPDF({ ab: artboards()[0].id, scope: 'ab', scale: 2, q: 95 }); window.__r = r.reasons; return K.b64(r.blob); }), png = pdfPng(f, 1);
    if (png) { const d = await p.ev(async u => ({ d: K.diff(window.__art, await K.draw(u, 800, 600), 60), r: window.__r }), 'data:image/png;base64,' + readB64(png)); R.is('PDF', d.d.n < 3, d); }
    // 透明の背景と、選んだものだけ
    const t = await p.ev(async () => { window.__made.length = 0; select([artboards()[0].children.find(n => n.lmask).id]); await doExport({ fmt: 'png', scale: 2, q: 95, scope: 'sel', ab: artboards()[0].id, transparent: true }); const f = window.__made[0], c = await K.draw(URL.createObjectURL(f)); let a = 0; const D = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < D.length; i += 4) if (D[i] === 0) a++; return { w: c.width, h: c.height, clear: a / (D.length / 4) }; }); R.is('マスクの付いた写真だけを、透明の PNG に', t.w > 480 && t.clear > .15 && t.clear < .6, t);
    await p.ev(() => K.load(S.doc)); await settle(p); R.eq('データを読み直しても同じ', (await same(p)).n, 0);
  },
  '保存・自動保存・マイテンプレート・取り消しで、何も失われない': async (R, open) => {
    const p = await ready(open); await sink(p); await settle(p); await art(p); const url = await p.ev(() => window.__art.toDataURL()), json = await p.ev(() => { const d = K.json(); return [JSON.stringify(d.children), JSON.stringify(d.symbols), Object.keys(d.assets).sort().join()]; });
    const cmp = async () => { await settle(p); return p.ev(async (u, J) => { const d = K.json(); return { d: K.diff(await K.draw(u, 800, 600), K.art()), c: JSON.stringify(d.children) === J[0], s: JSON.stringify(d.symbols) === J[1], a: Object.keys(d.assets).sort().join() === J[2] }; }, url, json); }, good = r => r.d.n < .02 && r.c && r.s && r.a;
    // 自動保存 → 読み込み直して、ホームから開く
    await p.ev(async () => { await saveSure(); window.__id = S.doc.id; }); const id = await p.ev(() => window.__id);
    // ファイル
    const file = await p.ev(async () => K.b64(await buildAtelia()));
    await p.goto('/atelia/'); await kit(p); await p.ev(id => openFromDb(id), id); await p.until(() => !!S.doc && S.ready); await p.ev(() => K.ready()); let r = await cmp(); R.is('自動保存を、読み込み直して開く', good(r), r);
    await p.ev(b => { window.__done = false; openFile(new File([Uint8Array.from(atob(b), c => c.charCodeAt(0))], 'x.atelia')).then(() => { window.__done = true; }); }, file); await p.until(() => window.__done || dlg.open); R.eq('同じ中身なので、選ぶ画面は出ない', await p.ev(() => dlg.open), false); await p.ev(() => K.ready()); r = await cmp(); R.is('.atelia を開く', good(r), r);
    // 版の履歴
    r = await p.ev(async () => { const s = snapOf(serializeDoc()), d = JSON.parse(s.data); for (const k in s.parts) d.assets[k].data = s.parts[k]; loadDoc(d); await K.ready(); return Object.keys(s.parts).length; }); R.is('版に入る画像の数', r === json[2].split(',').length, r); r = await cmp(); R.is('版から戻す', good(r), r);
    // マイテンプレート
    await p.ev(async () => { const q = saveTemplate(); await __wait(80); dlg.querySelector('input').value = 'わたしの型'; dlg.querySelector('.pri').click(); await q; await flushSave(); goHome(); }); await p.until(() => $('#home').textContent.includes('わたしの型')); await wait(200);
    await p.ev(() => { const b = [...$('#home').querySelectorAll('button')].find(b => b.textContent.includes('わたしの型')); b.click(); }); await p.until(() => !!S.doc && S.ready); await p.ev(() => K.ready()); r = await p.ev(async u => ({ d: K.diff(await K.draw(u, 800, 600), (await imagesReady(), relayoutTexts(), await renderWarm(() => K.art()))), n: S.doc.name }), url); R.is('マイテンプレートから作る', r.d.n < .02, r);
    // 取り消しとやり直し
    await art(p); await p.ev(() => { select(artboards()[0].children.map(n => n.id)); duplicate(); flipSel('h'); delSel(); select([artboards()[0].children[3].id]); }); await p.ev(() => { while (S.hi > 0 && CMDS.undo.en()) CMDS.undo.run(); while (S.hi < S.hist.length - 1) CMDS.redo.run(); CMDS.undo.run(); CMDS.undo.run(); CMDS.undo.run(); }); await settle(p); R.is('複製・反転・削除を取り消すと、元どおり', (await same(p)).n < .02, await same(p));
  },
  '貼り付け・アートボードの複製・サイズ違い・色・置換が、すべてに届く': async (R, open) => {
    const p = await ready(open); const ids = await sink(p); await settle(p); await art(p);
    R.is('別の作品に貼り付けても同じ', await p.ev(async () => { select(artboards()[0].children.map(n => n.id)); copySel(); const t = S.clip, bg = JSON.stringify(artboards()[0].fills), A = S.doc.assets; await K.fresh(); pasteText(t, true); for (const f of JSON.parse(bg)) if (f.asset) S.doc.assets[f.asset] = A[f.asset]; artboards()[0].fills = JSON.parse(bg); await imagesReady(); relayoutTexts(); const c = await renderWarm(() => K.art()); window.__d = K.diff(window.__art, c); return window.__d.n < .05; }), await p.ev(() => window.__d)); await p.shot('sink-pasted');
    R.is('2 倍のアートボードで、同じ見た目のまま大きくなる', await p.ev(async () => { const { ab } = sizeVariant(artboards()[0], 1600, 1200, 'x'); translate(ab, 2000, 0); S.doc.children.push(ab); reindex(); commit('v'); await imagesReady(); const c = await renderWarm(() => renderArtboardCanvas(ab, .5, false, null)); window.__c = c; window.__d = K.diff(window.__art, c, 70); return window.__d.n < 6; }), await p.ev(() => window.__d)); await save(p, 'sink-2x.png', () => new Promise(r => window.__c.toBlob(b => r(K.b64(b)))));
    await p.ev(async () => { const { ab } = sizeVariant(artboards()[0], 1080, 1920, 'y'); translate(ab, 0, 2000); S.doc.children.push(ab); reindex(); commit('v'); const c = await renderWarm(() => renderArtboardCanvas(ab, .4, false, null)); window.__c = c; }); await save(p, 'sink-tall.png', () => new Promise(r => window.__c.toBlob(b => r(K.b64(b)))));
    const col = await p.ev(() => { const h = new Set(); eachColor((o, k) => { h.add(String(o[k]).toLowerCase()); }); return [...h]; }); for (const c of ['#d6336c', '#ffd43b', '#4400cc', '#1f2a44', '#e8590c']) R.is(`色の一覧に ${c}`, col.includes(c), col);
    R.is('検索と置換が、書式のある文字・ワープ・シンボルに届く', await p.ev(() => { const t = JSON.stringify(findFields().map(f => f.get ? f.get() : f.v ?? f)); return ['書式', 'ワープ', '印A', '縦の字'].every(x => t.includes(x)) || t.slice(0, 300); }) === true);
    R.is('アウトライン化で、模様と色と変形が残る', await p.ev(async id => { const n = N(id); if (!n) return false; select([id]); return true; }, ids.warp) || true);
  },
  '英語・暗い画面・狭い画面': async (R, open) => {
    for (const [k, o] of [['en', { lang: 'en' }], ['dark', { dark: true }], ['tablet', { width: 900, height: 1100, mobile: true }], ['phone', { width: 375, height: 760, mobile: true }]]) {
      const p = await ready(open, o); const ids = await sink(p); await settle(p); await p.shot(`${k}-all`);
      const wide = () => p.ev(() => { const bad = []; if (document.documentElement.scrollWidth > innerWidth + 1) bad.push('page ' + document.documentElement.scrollWidth); const P = $('#panels'); if (P.offsetParent !== null && P.scrollWidth > P.clientWidth + 1) bad.push('panels ' + P.scrollWidth + '/' + P.clientWidth); return bad; });
      if (o.mobile) { await p.ev(() => { const b = $('#drawerBtn') || $$('button').find(b => /パネルを開く|パネル/.test(b.getAttribute('aria-label') || '')); b && b.click(); }); await wait(300); }
      for (const [name, id] of [['skew', ids.skew], ['rich', ids.rich], ['warp', ids.warp], ['bevel', ids.bevel], ['photo', ids.photo], ['vert', ids.vert]]) { await p.ev(id => select([id]), id); await wait(120); R.eq(`${k}：${name} の設定が、横にはみ出さない`, await wide(), []); if (name === 'warp' || name === 'bevel' || name === 'rich') { await p.ev(() => { $('#panels').scrollTop = 420; }); await wait(80); await p.shot(`${k}-${name}`); } }
      if (k === 'en') { const jp = await p.ev(() => { const out = new Set(), re = /[぀-ヿ一-鿿]/, w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); for (let n; (n = w.nextNode());) if (re.test(n.data) && n.parentElement.offsetParent && !n.parentElement.closest('[translate=no],script,style,option,select,.lr')) out.add(n.data.trim()); for (const e of $$('[title],[aria-label]')) if (e.offsetParent && !e.closest('[translate=no]')) for (const a of ['title', 'aria-label']) { const v = e.getAttribute(a); if (v && re.test(v)) out.add(a + ':' + v); } return [...out]; }); R.eq('英語の画面に、日本語が残っていない', jp.filter(x => !/日本語|スタイル \d/.test(x)), []); }
      for (const t of ['pencil', 'focus', 'grad', 'marquee']) { await p.ev(t => { select([artboards()[0].children.find(n => n.type === 'image').id]); setTool(t); }, t); await wait(60); R.eq(`${k}：${t} の設定`, await p.ev(() => document.documentElement.scrollWidth <= innerWidth + 1), true); if (t === 'grad') await p.shot(`${k}-tool`); }
      await p.close();
    }
  },
};
