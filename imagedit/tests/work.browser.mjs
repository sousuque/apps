// 作品ファイル（.imgd）を画面で確かめる。`node imagedit/tests/work.browser.mjs [round keep bad cr3 ui]`（部分ごとに分けて同時に動かせる）
import { start, wait } from './lib.mjs';
import { makeCr3 } from './cr3file.mjs';
const only = process.argv.slice(2), want = n => !only.length || only.includes(n); let ok = 0, ng = 0;
const is = (name, v, got) => { v ? ok++ : ng++; if (!v || process.env.V) console.log(v ? '  ok' : '  NG', name, v ? '' : JSON.stringify(got)); }, eq = (name, a, b) => is(name, JSON.stringify(a) === JSON.stringify(b), { got: a, want: b });
const B = await start(); setTimeout(() => { console.log('時間切れ'); process.exit(1); }, 170000).unref();
const TOOLS = () => {
  window.said = []; { const o = toast; toast = (m, e) => { said.push(m); o(m, e); }; }
  window.pic = async (name = 'a.png', t = 5) => { const c = new OffscreenCanvas(640, 420), x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 640, 420); g.addColorStop(0, '#123a6b'); g.addColorStop(.5, '#d8a070'); g.addColorStop(1, '#f6f0e0'); x.fillStyle = g; x.fillRect(0, 0, 640, 420); for (let i = 0; i < 60; i++) { x.fillStyle = `hsl(${i * 37} 60% ${20 + i}%)`; x.fillRect(i * 97 % 600, i * 53 % 390, 30, 22); } return new File([await c.convertToBlob()], name, { type: 'image/png', lastModified: t }); };
  // いろいろな補正。LUT・自動マスクの絵・なぞった修復・遠近も使う
  window.look = async () => {
    const n = 5, data = new Float32Array(n ** 3 * 3); for (let i = 0; i < n ** 3; i++) data.set([(i % n) / (n - 1) * .8 + .1, (Math.floor(i / n) % n) / (n - 1), 1 - Math.floor(i / n / n) / (n - 1) * .9], i * 3);
    LUTS.set('lut_test1', { name: 'ためし"<b>', size: n, min: [0, 0, 0], max: [1, 1, 1], data }); await idbPut('luts', 'lut_test1', { name: 'ためし"<b>', size: n, min: [0, 0, 0], max: [1, 1, 1], data });
    P.exposure = .4; commit('露光量'); P.curve.m = [[0, .05], [.5, .6], [1, 1]]; P.hsl.s[2] = 40; P.grade.sh.s = 30; P.lut = { id: 'lut_test1', name: 'ためし', amount: 60 }; commit('色');
    P.spots = [{ x: .4, y: .4, r: .03, sx: .6, sy: .45, mode: 'heal', feather: 40, opacity: 100 }, { ...{ x: .3, y: .6, r: .02, sx: .35, sy: .7, mode: 'heal', feather: 40, opacity: 100 }, pts: [0, 0, .2, .05, .3, 0] }];
    for (const t of ['brush', 'linear', 'radial', 'lum', 'sky']) P.masks.push({ ...newMask(t), name: 'マスク ' + t });
    P.masks[0].strokes.push({ r: .05, feather: 50, flow: 80, erase: false, pts: [.2, .2, .5, .4] }); P.masks[1].lin = { x0: .1, y0: .1, x1: .4, y1: .6 }; P.masks[2].radc = { cx: .5, cy: .5, rx: .2, ry: .15 };
    const a = new Uint8Array(64 * 42); a.fill(255, 0, 64 * 20); P.masks[4].map = packMap(a, 64, 42); P.masks.forEach((m, i) => { m.adj.exposure = i % 2 ? -.6 : .7; m.adj.saturation = 20; });
    P.geo.angle = 2; P.geo.persp.v = 8; P.geo.crop = { x: .1, y: .1, w: .7, h: .7 }; P.vig.amount = -30; P.grain.amount = 20; commit('マスクほか'); syncUI(); requestRender(); await saveNow();
  };
  window.save = async () => { let out = null; const o = download; download = (b, n) => { out = new File([b], n, { lastModified: Date.now() }); }; await saveWork(); download = o; return out; };
  window.stash = async f => (await caches.open('work-test')).put('/f', new Response(f, { headers: { n: encodeURIComponent(f.name) } })); window.fetchWork = async () => { const r = await (await caches.open('work-test')).match('/f'); return new File([await r.blob()], decodeURIComponent(r.headers.get('n'))); };
  window.state = async () => ({ name: S.name, key: S.key, hi, labels: hist.map(h => h.label), p: JSON.stringify(P) });
  window.list = async () => ((await idbGet('kv', 'recent')) || []).map(r => r.name);
};
const ready = async () => { const p = await B.open(); await p.ev(TOOLS); return p; };
const again = async (p, wipe) => { if (wipe) await p.ev(async () => { for (const s of ['kv', 'edits', 'luts', 'files']) await idb(s, 'readwrite', x => x.clear()); }); await p.ev(() => { window.__old = 1; clearTimeout(saveTimer); saveTimer = 0; }); await p.send('Page.navigate', { url: B.url + '/imagedit/?' + Math.random() }); await wait(400); for (let i = 0; i < 100 && !await p.ev(() => !window.__old && document.readyState === 'complete' && typeof openFile === 'function').catch(() => false); i++) await wait(100); await p.go('/imagedit/'); await p.ev(TOOLS); };
const part = async (name, fn) => { if (!want(name)) return; console.log('■', name); const p = await ready(); try { await again(p, true); await fn(p); eq('エラーが出ない', p.errors, []); } catch (e) { is('最後まで動く', false, String(e.stack || e).slice(0, 700)); } await p.close(); };

await part('round', async p => {
  const a = await p.ev(async () => { await openFile(await pic('写真:1.png')); await look(); undo(); redo(); undo(); await wait0(); function wait0() { return new Promise(r => setTimeout(r, 100)); } redo(); await keepPix('w'); const f = await save(); await stash(f); return { f: f.name, type: f.type, clean: P && JSON.stringify(sort(cleanLook(P))) === JSON.stringify(sort(P)), ...(await state()) }; function sort(v) { return sortKeys(v); } });
  eq('ファイルの名前', a.f, '写真_1.imgd'); is('自分の補正は、確かめても変わらない', a.clean);
  await again(p, true); eq('まっさらな端末', await p.ev(async () => [await list(), LUTS.size]), [[], 0]);
  const b = await p.ev(async () => { const d = new DataTransfer(); d.items.add(await fetchWork()); dispatchEvent(new DragEvent('drop', { dataTransfer: d, cancelable: true })); await done(() => said.length); return { ...(await state()), said, lut: LUTS.get('lut_test1')?.name, photo: [S.file.name, S.file.type, S.file.lastModified] }; });
  eq('履歴と名前', [b.name, b.hi, b.labels], [a.name, a.hi, a.labels]); eq('知らせ', b.said, ['作品ファイルを開きました']); eq('LUT の名前', b.lut, 'ためし"<b>'); eq('写真のファイル', b.photo, ['写真:1.png', 'image/png', 5]); eq('同じ写真のキー', b.key, a.key);
  const d = await p.ev(() => diffPix('w')); is('書き出した絵が同じ', d[0] <= 1 && d[1] < .1, d);
  await p.ev(async () => { undo(); undo(); await saveNow(); }); await again(p);
  eq('開き直すと続きから', await p.ev(async () => { await openFile(await pic('写真:1.png')); return [hi, LUTS.has('lut_test1')]; }), [a.hi - 2, true]);
});
await part('keep', async p => {
  const r = await p.ev(async () => {
    const o = {}, f0 = await pic(); await openFile(f0); o.plain = await save(); P.exposure = 1; commit('明るく'); await saveNow(); const f = await save(); said.length = 0;
    await openWork(f); o.same = [S.name, hist.length, said.at(-1), await list()];
    P.exposure = -1; commit('暗く'); await saveNow(); await openWork(f); o.copy = [S.name, P.exposure, hist.map(h => h.label), said.at(-1)]; o.list = (await list()).sort();
    await openWork(f); o.again = [S.name, (await list()).length];   // 2 回目は、さっきのコピーを使う
    await openFile(f0); o.mine = [S.name, P.exposure];
    await openWork(o.plain); o.plain = [S.name, P.exposure, said.at(-1)];
    await openFile(await pic('b.png')); await openWork(f); o.other = [S.name, P.exposure]; return o;
  });
  eq('同じ補正なら、増やさない', r.same, ['a.png', 2, '作品ファイルと同じ補正が、この端末にありました。続きから編集できます', ['a.png']]);
  eq('違う補正は、コピーとして開く', r.copy, ['a コピー.png', 1, ['読み込み', '明るく'], 'この端末にある補正を残して、「a コピー.png」として開きました']); eq('一覧', r.list, ['a コピー.png', 'a.png']);
  eq('2 回目は増えない', r.again, ['a コピー.png', 2]); eq('端末の補正は残る', r.mine, ['a.png', -1]); eq('補正のない作品', r.plain.slice(0, 2), ['a コピー 2.png', 0]); eq('ほかの写真から', r.other, ['a コピー.png', 1]);
});
await part('bad', async p => {
  const r = await p.ev(async () => {
    const o = {}, f0 = await pic(); await openFile(f0); P.exposure = .5; commit('x'); const f = await save(), u = new Uint8Array(await f.arrayBuffer()), mk = (b, n = 'x.imgd') => new File([b], n), t = async x => { said.length = 0; await openWork(x); return said.at(-1); };
    o.cut = await t(mk(u.slice(0, u.length >> 1))); o.empty = await t(mk('')); o.text = await t(mk('hello')); const v = u.slice(); v[v.length >> 1] ^= 255; o.flip = await t(mk(v));
    const z = async (j, more = []) => mk(await makeZip([{ name: 'work.json', blob: new Blob([typeof j === 'string' ? j : JSON.stringify(j)]) }, ...more])), ph = { name: 'photo', blob: await pic('c.png', 9) };
    o.app = await t(await z({ app: 'atelia' })); o.v = await t(await z({ app: 'imagedit', kind: 'work', v: 99 })); o.json = await t(await z('{')); o.nophoto = await t(await z({ app: 'imagedit', kind: 'work', v: 1, hist: [{ p: {} }] }));
    o.still = [S.name, P.exposure];
    const evil = { app: 'imagedit', kind: 'work', v: 1, name: '<img src=x onerror="window.__x=1">.png', photo: { name: '<img src=x onerror="window.__x=1">.png', type: 'text/html', at: 'a' }, hi: 1e9, luts: [{ id: '"><img src=x onerror="window.__x=1">', size: 2, min: [0, 0, 0], max: [1, 1, 1], file: 'photo' }], hist: [{ label: '<img src=x onerror="window.__x=1">', p: null }, { label: {}, p: { exposure: 'NaN', contrast: 1e999, temp: null, curve: { m: 'x', r: [[0]], g: null }, hsl: { h: [1] }, lut: { id: '"><img src=x onerror="window.__x=1">' }, neg: 5, spots: [null, { x: 'a' }, 7], masks: [null, { type: 'brush', name: '<img src=x onerror="window.__x=1">', strokes: [{ pts: 'x' }], map: { id: 'z', w: 1e9, h: 1, d: '<' } }, { type: 'radial', radc: { cx: 'x' } }, { type: '<' }], geo: { rot: 1e9, crop: { w: 0 }, persp: { quad: [1] } } } }] };
    o.evil = await t(await z(evil, [ph])); setMode('mask'); UI.maskSel = 0; syncUI(); await shot(); setMode('heal'); setMode('edit'); await new Promise(r => setTimeout(r, 600)); o.after = [window.__x, P.exposure, P.masks.length, P.spots.length, P.lut.id, document.querySelectorAll('img[src="x"]').length];
    o.noimg = await t(await z({ app: 'imagedit', kind: 'work', v: 1, name: 'q.png', photo: { name: 'q.png' }, hist: [{ p: {} }] }, [{ name: 'photo', blob: new Blob(['これは写真ではない']) }])); o.left = (await idb('edits', 'readonly', s => s.getAllKeys())).filter(k => k.startsWith('q.png')).length;
    return o;
  });
  for (const k of ['cut', 'empty', 'text', 'flip', 'json', 'nophoto']) is('断る：' + k, /開けませんでした：ファイルが壊れています/.test(r[k]), r[k]); is('ほかのアプリ', /作品ファイルではありません/.test(r.app), r.app); is('新しい版', /新しい版/.test(r.v), r.v); eq('開いていた写真はそのまま', r.still, ['a.png', .5]);
  eq('おかしな値は使わない', r.after, [null, 0, 2, 0, null, 0]); eq('開けない写真の記録を残さない', r.left, 0); is('写真でないものを断る', /写真/.test(r.noimg), r.noimg); p.errors.length = 0;
});
await part('cr3', async p => {
  const jpeg = Buffer.from(await p.ev(async () => { const c = new OffscreenCanvas(320, 208), x = c.getContext('2d'); x.fillStyle = '#20c040'; x.fillRect(0, 0, 320, 208); x.fillStyle = '#a04a40'; x.fillRect(0, 60, 160, 148); return btoa(String.fromCharCode(...new Uint8Array(await (await c.convertToBlob({ type: 'image/jpeg', quality: .95 })).arrayBuffer()))); }), 'base64');
  const raw = (x, y) => x < 40 || y < 12 ? 2048 : 2048 + [1600, 1100, 1100, 900][(y & 1) * 2 + (x & 1)] + (x * 7 + y * 3) % 9, b = Buffer.from(makeCr3({ W: 360, H: 220, tile: 180, crop: [40, 12, 359, 219], raw, jpeg })).toString('base64');
  const r = await p.ev(async b => { const o = {}, f0 = b64(b, 'IMG.CR3'); await openFile(f0); o.raw = S.cr3; await cr3Switch('jpeg'); P.exposure = .5; commit('x'); await keepPix('c'); const f = await save(); await stash(f); o.base = S.cr3; return o; }, b);
  await again(p, true); const q = await p.ev(async () => { await openWork(await fetchWork()); return [S.cr3, P.exposure, ...(await diffPix('c'))]; });
  eq('CR3 は RAW から開く', r.raw, 'raw'); eq('カメラの JPEG から直した作品', [q[0], q[1]], ['jpeg', .5]); is('同じ絵', q[2] <= 1, q);
  eq('この端末では RAW で直しているとき', await p.ev(async () => { const f = await fetchWork(); for (const s of ['kv', 'edits', 'files']) await idb(s, 'readwrite', x => x.clear()); const w = await readWork(f); S.key = null; await openFile(w.file); P.exposure = -.5; commit('y'); await saveNow(); const k = S.key; await openWork(f); const a = [S.cr3, P.exposure]; await openFile(await fileOf(k), { key: k }); return [...a, S.cr3, P.exposure]; }), ['jpeg', .5, 'raw', -.5]);
});
await part('ui', async p => {
  await p.ev(async () => { await openFile(await pic()); P.exposure = .3; commit('x'); window.__n = []; download = (b, n) => __n.push([n, b.size > 1000]); });
  await p.ev(() => dispatchEvent(new KeyboardEvent('keydown', { key: 's', ctrlKey: true, cancelable: true }))); await p.until(() => __n.length === 1);
  await p.ev(() => $('#app [data-savework]').click()); await p.until(() => __n.length === 2); await p.ev(() => { $('#exportBtn').click(); $('#exportDlg [data-savework]').click(); }); await p.until(() => __n.length === 3);
  eq('3 つの入口', await p.ev(() => [__n, $('#exportDlg').open]), [[['a.imgd', true], ['a.imgd', true], ['a.imgd', true]], false]);
  eq('まとめて書き出しなどでは選べない', await p.ev(() => { let a = null; const o = HTMLInputElement.prototype.click; HTMLInputElement.prototype.click = function () { a = this.accept; }; $('#bPick').click(); HTMLInputElement.prototype.click = o; return [a.includes('imgd'), a.includes('.CR3'), $('#file').accept.includes('.imgd')]; }), [false, true, true]);
  console.log('  画面', await p.shot('work-wide')); await p.ev(() => $('#exportBtn').click()); await wait(400); console.log('  画面', await p.shot('work-export'));
  const m = await B.open('/imagedit/', { width: 375, height: 760, mobile: true }); await m.ev(TOOLS); await m.ev(async () => { await openFile(await pic()); }); eq('スマホで横にはみ出さない', await m.ev(() => document.documentElement.scrollWidth <= innerWidth), true); await m.close();
});
console.log(`\n${ok} 件が通り、${ng} 件が違いました`); await B.stop(); process.exit(ng ? 1 : 0);
