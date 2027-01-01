// 比較明合成を画面で確かめる。`node imagedit/tests/stack.browser.mjs [max order raw cr3 look skip cancel after ui memory]`（部分ごとに分けて同時に動かせる）
// memory は 3600 万画素の写真を重ねて、メモリの増え方と時間を見る。ほかのものと同時に動かさない。PHOTOS=(K-1 Mark II の PEF) があれば、それも重ねる
import { start, PHOTOS } from './lib.mjs';
import { makePef, makeCr2 } from './rawfile.mjs';
import { exifApp1 } from './exiffile.mjs';
import { makeCr3 } from './cr3file.mjs';
import { execFileSync } from 'node:child_process';
const only = process.argv.slice(2), want = n => only.length ? only.includes(n) : n !== 'memory';
let ok = 0, ng = 0;
const is = (name, v, got) => { v ? ok++ : ng++; if (!v || process.env.V) console.log(v ? '  ok' : '  NG', name, v ? '' : JSON.stringify(got)); }, eq = (name, a, b) => is(name, JSON.stringify(a) === JSON.stringify(b), { got: a, want: b });
const B = await start(); setTimeout(() => { console.log('時間切れ'); process.exit(1); }, only.includes('memory') ? 580000 : 170000).unref();
const b64 = u => Buffer.from(u).toString('base64');
const TOOLS = () => {
  // 決まった乱数の絵。k を変えると別の絵になる
  window.rnd = (k, n) => { let a = k * 7919 + 1 | 0; return Uint8ClampedArray.from({ length: n }, () => { a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return (t ^ t >>> 14) >>> 24; }); };
  window.pic = async (k, W, H, { type = 'image/png', name = 'p' + k + '.png', alpha, t = 1 } = {}) => {
    const d = rnd(k, W * H * 4); for (let i = 3; i < d.length; i += 4) d[i] = alpha ? (i >> 2) % 3 ? 255 : 0 : 255;
    const c = new OffscreenCanvas(W, H); c.getContext('2d').putImageData(new ImageData(d, W, H), 0, 0); return new File([await c.convertToBlob({ type, quality: .9 })], name, { type, lastModified: t });
  };
  // 一覧に入れて重ねる。戻るのは、画面を見て分かることと、開いた写真
  window.stack = async (files, mode = 'none') => {
    if (!$('#stackDlg').open) openStack(); if (mode !== ST.mode) $(`#sMode [data-v="${mode}"]`).click();
    await stackFiles(files); if (!$('#sGo').disabled) { $('#stackForm').requestSubmit(); await new Promise(r => setTimeout(r)); await done(() => !ST.busy, 6000); await new Promise(r => setTimeout(r, 60)); }
    return { open: $('#stackDlg').open, msg: $('#sProg').textContent, name: S && S.name, size: S && [S.W, S.H], deep: !!(S && S.deep), list: $$('#sList li').map(l => l.querySelector('span').textContent + '|' + l.querySelector('small').textContent) };
  };
  window.rgbOf = s => { if (s.deep) return s.data; const o = new Uint8Array(s.W * s.H * 3); for (let i = 0, j = 0; i < s.data.length; i += 4) { o[j++] = s.data[i]; o[j++] = s.data[i + 1]; o[j++] = s.data[i + 2]; } return o; };
  window.hashOf = s => sum(rgbOf(s));
  // GPU の計算は、同じ写真を同じ順で重ねても、わずかな値が 16 ビットの数十だけ揺れる。8 ビットの 1/4 段階（64）までで、1000 個に 1 個より少なければ同じとみなす
  window.near = L => { let m = 0, n = 0; for (const a of L) { const [x, y] = gap(a, L[0]); m = Math.max(m, x); n = Math.max(n, y); } return { m, n, ok: m <= 64 && n < .1 }; };
  window.shut = () => { if ($('#stackDlg').open) $('#stackDlg').close(); };
  window.gap = (a, b) => { let m = a.length === b.length ? 0 : 1e9, n = 0; for (let i = 0; i < a.length && m < 1e9; i++) { const d = Math.abs(a[i] - b[i]); if (d) { n++; if (d > m) m = d; } } return [m, n / a.length * 100]; };
};
const open = async o => { const p = await B.open('/imagedit/', o); await p.ev(TOOLS); return p; };
const quiet = p => p.errors.filter(e => !/読めませんでした|違います|現像でき/.test(e));
/* 夜空に似せた RAW。左の 8 列は遮光部。k は写真の番号、gain は明るさ、wb はカメラが決めたホワイトバランス */
const sky = (k, gain = 1) => (x, y) => x < 8 ? 512 : Math.min(16383, Math.round(512 + gain * (120 + 60 * Math.sin(x / 50) + 20 * ((Math.imul(x * 31 + y * 17 + k * 977, 0x9e3779b9) >>> 0) / 2 ** 32)) + ((x - 40 - k * 6) ** 2 + (y - 60) ** 2 < 9 ? 15000 : 0)));
const pef = (k, o = {}) => b64(makePef({ W: 320, H: 200, raw: sky(k, o.gain), model: 'PENTAX K-1', wb: o.wb || [16000, 8192, 8192, 12000] }));
const part = async (n, f) => { if (!want(n)) return; const t = Date.now(); try { await f(); } catch (e) { ng++; console.log('  NG', n, 'の途中で止まった', e.message || e); } console.log('  ', n, Math.round((Date.now() - t) / 1000) + ' 秒'); };

await part('max', async () => {
  const p = await open(), r = await p.ev(async () => {
    const out = {}, W = 131, H = 77, L = [1, 2, 3, 4, 5], want = new Uint8Array(W * H * 3);
    for (const k of L) { const d = rnd(k, W * H * 4); for (let i = 0, o = 0; i < d.length; i += 4) for (let c = 0; c < 3; c++, o++) want[o] = Math.max(want[o], d[i + c]); }
    const net = performance.getEntriesByType('resource').length;
    out.png = await stack(await Promise.all(L.map(k => pic(k, W, H)))); out.same = gap(rgbOf(S), want); out.net = performance.getEntriesByType('resource').length - net; out.kind = [S.kind, JSON.stringify(P) === JSON.stringify(defaults('rgb', 0))];
    // 書き出した PNG も、ほぼ同じ値（縞を防ぐ揺らぎの 1 段階まで）
    const px = pixels(await shot()), o = new Uint8Array(W * H * 3); for (let i = 0, j = 0; i < px.length; i += 4) for (let c = 0; c < 3; c++) o[j++] = px[i + c]; out.exported = gap(o, want)[0];
    // ほかのアプリでも開ける PNG か（ブラウザの読み込みで確かめる）
    const bm = await createImageBitmap(S.file), q = pixels(bm); for (let i = 0, j = 0; i < q.length; i += 4) for (let c = 0; c < 3; c++) o[j++] = q[i + c]; out.browser = gap(o, want); shut();
    for (const type of ['image/jpeg', 'image/webp']) { // 展開した値の最大
      const fs = await Promise.all(L.map(k => pic(k, W, H, { type, name: k + (type === 'image/jpeg' ? '.jpg' : '.webp') }))), w = new Uint8Array(W * H * 3);
      for (const f of fs) { const d = rgbOf(await decodeFile(f, 'raw')); d.forEach((v, i) => { if (v > w[i]) w[i] = v; }); }
      await stack(fs); out[type] = gap(rgbOf(S), w); shut();
    }
    // 透明なところは、その分だけ暗いものとして扱う
    const a = [await pic(1, W, H, { alpha: 1, name: 'a1.png' }), await pic(2, W, H, { alpha: 1, name: 'a2.png' })], w = new Uint8Array(W * H * 3); for (const k of [1, 2]) { const d = rnd(k, W * H * 4); for (let i = 0; i < W * H; i++) if (i % 3) for (let c = 0; c < 3; c++) w[i * 3 + c] = Math.max(w[i * 3 + c], d[i * 4 + c]); }
    await stack(a); out.alpha = [gap(rgbOf(S), w)[0], S.alpha]; shut();
    return out;
  });
  eq('PNG 5 枚：どの画素も最大の値', r.same, [0, 0]); eq('写真の大きさ', r.png.size, [131, 77]); eq('JPEG・PNG だけを補正なしで重ねたら 8 ビット', r.png.deep, false); eq('名前', r.png.name, 'p1_比較明5枚.png'); is('飛ばした写真がなければ、画面を閉じる', !r.png.open, r.png);
  eq('外へ何も送らない', r.net, 0); eq('補正のかかっていない新しい写真', r.kind, ['rgb', true]); is('書き出しても同じ', r.exported <= 1, r.exported); eq('残した PNG は、ほかのアプリでも同じ絵', r.browser, [0, 0]);
  eq('JPEG', r['image/jpeg'], [0, 0]); eq('WebP', r['image/webp'], [0, 0]); eq('透明なところのある写真', r.alpha, [0, false]); eq('エラーなし', p.errors, []); await p.close?.();
});

await part('order', async () => {
  // JPEG・PNG の補正なしは、順番を変えても 1 ビットも変わらない。明るさもホワイトバランスも違う RAW と、補正をかけた JPEG は、GPU の揺れのほかは変わらない
  const raws = [pef(0), pef(1, { gain: 1.5, wb: [12000, 8192, 8192, 15000] }), pef(2, { gain: .5, wb: [18000, 8192, 8192, 9000] }), pef(3, { gain: .1 })];
  const p = await open(), r = await p.ev(async raws => {
    const F = raws.map((b, i) => b64(b, `n${i}.PEF`)), J = await Promise.all([1, 2, 3, 4].map(k => pic(k, 320, 200, { type: 'image/jpeg', name: k + '.jpg' }))), out = { plain: [], names: [] }, R = [], K = [], orders = [[0, 1, 2, 3], [3, 2, 1, 0], [2, 0, 3, 1]];
    for (const o of orders) { await stack(o.map(i => J[i])); out.plain.push(await hashOf(S)); shut(); }
    for (const o of orders) { await stack(o.map(i => F[i])); R.push(rgbOf(S).slice()); out.names.push(S.name); shut(); }
    for (const o of orders) { await openFile(J[0]); P.exposure = .5; P.dehaze = 40; P.clarity = 30; P.temp = 20; commit('x'); await stack(o.map(i => [J[1], J[2], J[3], F[1]][i]).filter(f => /jpg/.test(f.name)), 'current'); K.push(rgbOf(S).slice()); shut(); }
    out.raw = near(R); out.look = near(K); return out;
  }, raws);
  eq('JPEG の補正なし：順番を変えても 1 ビットも変わらない', new Set(r.plain).size, 1); is('RAW：順番を変えても同じ', r.raw.ok, r.raw); eq('RAW：名前も同じ', new Set(r.names).size, 1); is('補正をかけて重ねても同じ', r.look.ok, r.look); eq('エラーなし', p.errors, []);
});

await part('raw', async () => {
  const p = await open(), r = await p.ev(async (a, bright, dark, wb, cr2) => {
    const out = {}, F = (b, n) => b64(b, n), half = () => new Promise(r => setTimeout(r, 30));
    // 同じ写真を 2 枚重ねると、その 1 枚を開いて書き出した絵と同じ（現像の見た目が変わらない）
    await openFile(F(a, 'a.PEF')); const one = pixels(await shot()), size = [S.W, S.H];
    out.two = await stack([F(a, 'a.PEF'), F(a, 'b.PEF')]); out.size = [size, [S.W, S.H]]; out.info = [S.info.model, S.info.iso, S.info.fnumber]; out.bits = S.data.constructor.name; out.dims = $('#dims').textContent;
    let m = 0; for (let i = 0, j = 0; i < one.length; i += 4) for (let c = 0; c < 3; c++) m = Math.max(m, Math.abs(one[i + c] - S.data[j++] / 257)); out.look = m; out.levels = new Set(S.data).size; shut();
    // 暗い写真が混ざっても、写真の範囲がずれない。ふつうに開くと、暗い写真だけ狭くなる
    await openFile(F(dark, 'd.PEF')); out.alone = S.W; const q = await stack([F(bright, 'a.PEF'), F(dark, 'b.PEF')]); out.dark = [q.name, q.msg, S.W]; shut();
    // ホワイトバランスは 1 枚に揃える。灰色の夜空が、別の写真のホワイトバランスで色づかない
    const mean = s => { const t = [0, 0, 0]; for (let i = 0; i < s.data.length; i++) t[i % 3] += s.data[i]; return t.map(v => v / t[1]); };
    await stack([F(a, 'a.PEF'), F(a, 'b.PEF')]); const m0 = mean(S); shut(); await stack([F(a, 'a.PEF'), F(wb, 'b.PEF')]); const m1 = mean(S); out.wb = m0.map((v, i) => Math.abs(v - m1[i])); shut();
    const c = await stack([F(cr2, 'a.CR2'), F(cr2, 'b.CR2')]); out.cr2 = [c.name, c.size]; shut(); return out;
  }, pef(0), pef(0), pef(1, { gain: .02 }), pef(0, { wb: [26000, 8192, 8192, 7000] }), b64(makeCr2({ W: 360, H: 220, crop: [40, 12, 351, 211], raw: (x, y) => (x < 40 ? 2048 : 3000 + x * 9 + y) })));
  eq('結果は 16 ビット', [r.bits, r.two.deep], ['Uint16Array', true]); is('大きさの欄にも 16bit と出る', / · 16bit$/.test(r.dims), r.dims); eq('大きさが同じ', r.size[0], r.size[1]); is('開いたときの見た目と同じ（差は 8 ビットで 1 段階まで）', r.look <= 1.01, r.look); is('8 ビットより細かい段階がある', r.levels > 400, r.levels);
  eq('撮影情報を引き継ぐ', r.info, ['PENTAX K-1', 400, 5.6]); is('暗い写真は、1 枚だけで開くと範囲が変わる（前からの動き）', r.alone < r.dark[2], [r.alone, r.dark]); eq('重ねるときは範囲を揃える', r.dark[0], 'a_比較明2枚.png');
  is('ホワイトバランスを揃える', Math.max(...r.wb) < .002, r.wb); eq('CR2', r.cr2, ['a_比較明2枚.png', [312, 200]]); eq('エラーなし', p.errors, []);
});

await part('cr3', async () => {
  // 可逆の CR3 と C-RAW。縦位置、カメラの JPEG から直している写真の補正を使うとき、現像できない機種も見る
  const p = await open(), W = 528, H = 330, crop = [40, 12, 519, 323], jpg = await p.ev(async () => { const c = new OffscreenCanvas(480, 312), x = c.getContext('2d'); x.fillStyle = '#456'; x.fillRect(0, 0, 480, 312); x.fillStyle = '#fc8'; x.fillRect(100, 60, 200, 120); return btoa(String.fromCharCode(...new Uint8Array(await (await c.convertToBlob({ type: 'image/jpeg', quality: .9 })).arrayBuffer()))); });
  const jpeg = new Uint8Array(Buffer.from(jpg, 'base64')), raw = k => (x, y) => (x < 40 || y < 12 ? 2048 : Math.min(16383, 2300 + x + y + ((x - 120 - k * 40) ** 2 + (y - 120) ** 2 < 60 ? 9000 : 0))), make = (k, o) => b64(makeCr3({ W, H, crop, raw: raw(k), jpeg, model: 'Canon EOS R', ...o }));
  const r = await p.ev(async (A, C, T, X) => {
    const out = {}, F = (L, n) => L.map((b, i) => b64(b, n + i + '.CR3'));
    for (const [n, L] of [['raw', A], ['craw', C], ['tall', T]]) {
      const files = F(L, n); await openFile(files[0]); const one = pixels(await shot()), q = await stack([files[0], new File([files[0]], 'z.CR3', { lastModified: 9 })]); let m = 0; for (let i = 0, j = 0; i < one.length; i += 4) for (let c = 0; c < 3; c++) m = Math.max(m, Math.abs(one[i + c] - S.data[j++] / 257)); shut();
      openStack(); await stackFiles(files); const heads = ST.files.map(f => [f.head.w, f.head.h, f.odd]); shut(); const a = await stack(files), h1 = rgbOf(S).slice(); shut(); await stack(files.slice().reverse()); out[n] = { m, heads, size: a.size, deep: a.deep, name: a.name, msg: a.msg, order: near([h1, rgbOf(S)]).ok }; shut();
    }
    // カメラの JPEG から直している写真の補正を使うときは、全部をカメラの JPEG から重ねる（大きさも JPEG のもの）
    const f = F(A, 'j'); await openFile(f[0]); await cr3Switch('jpeg'); P.exposure = .3; commit('x'); const j = await stack(f, 'current'); out.jpeg = [j.size, j.msg, (await idbGet('edits', fileKey(f[0]))).hist.length]; shut();
    const u = await stack(F(X, 'x')); out.unknown = [u.size, u.deep, u.msg]; shut(); return out;
  }, [make(0), make(1), make(2)], [make(0, { levels: 3 }), make(1, { levels: 3 })], [make(0, { orientation: 6 }), make(1, { orientation: 6 })], [make(0, { model: 'Canon EOS X99' }), make(1, { model: 'Canon EOS X99' })]);
  for (const [n, size, k] of [['raw', [480, 312], 3], ['craw', [480, 312], 2], ['tall', [312, 480], 2]]) { is('CR3 ' + n + '：開いたときの見た目と同じ', r[n].m <= 1.01, r[n]); eq('CR3 ' + n + '：大きさ・名前・順番', [r[n].heads, r[n].size, r[n].deep, r[n].name, r[n].order], [Array(k).fill([...size, '']), size, true, `${n}0_比較明${k}枚.png`, true]); }
  eq('カメラの JPEG から直している写真の補正で重ねる', [r.jpeg[0], r.jpeg[2] >= 2], [[480, 312], true]); eq('色の変換表にない機種は、カメラの JPEG を重ねる', r.unknown.slice(0, 2), [[480, 312], false]); eq('エラーなし', p.errors, []);
});

await part('look', async () => {
  // 「今の写真の補正を全部に」：同じ写真を重ねた結果が、その写真を書き出した絵と同じ。切り抜き・修復・マスクは入らない
  const LOOK = { exposure: .4, contrast: 20, highlights: -40, shadows: 30, temp: 15, clarity: 30, dehaze: 35, vibrance: 20, vig: { amount: -40, mid: 50, round: 0, feather: 50 }, hsl: { h: [10, 0, 0, 0, 0, -20, 0, 0], s: [0, 30, 0, 0, 0, 0, 0, 0], l: Array(8).fill(0) }, grain: { amount: 30, size: 25, rough: 50 } };
  const p = await open(), r = await p.ev(async (LOOK, a) => {
    const out = {};
    for (const [n, get] of [['PEF', k => b64(a, k + '.PEF')], ['JPEG', k => pic(3, 2100, 300, { type: 'image/jpeg', name: k + '.jpg' })]]) {
      await openFile(await get('a')); Object.assign(P, clone(LOOK)); commit('補正'); const key = S.key, one = pixels(await shot());
      P.geo.crop = { x: .2, y: .2, w: .5, h: .5 }; P.spots = [{ x: .4, y: .4, r: .05, sx: .7, sy: .4, mode: 'heal', feather: 40, opacity: 100 }]; commit('切り抜き'); const before = JSON.stringify([(await saveNow(), await idbGet('edits', key)).hist, hi]), file = await sum(await S.file.arrayBuffer());
      const q = await stack([await get('a'), await get('b')], 'current'); let m = 0, far = 0; for (let i = 0, j = 0; i < one.length; i += 4) for (let c = 0; c < 3; c++) { const d = Math.abs(one[i + c] - S.data[j++] / 257); if (d > 1.01) far++; m = Math.max(m, d); }
      const now = await idbGet('edits', key); out[n] = { m, far, size: q.size, kept: JSON.stringify([now.hist, now.hi]) === before, file: await sum(await (await idbGet('files', key)).arrayBuffer()) === file, clean: JSON.stringify(P) === JSON.stringify(defaults('rgb', 0)) }; shut();
    }
    // 自動で決まる値（かすみの基準・ネガ変換の範囲）は、今の写真のものを全部に使う
    const seen = [], real = renderMain; await openFile(await pic(5, 200, 120)); P.dehaze = 50; P.neg = { ...P.neg, type: 'color', each: true }; syncUI(); commit('ネガ'); syncNeg(); const n0 = negUse(P), atm = S.atm;
    renderMain = function (t, vp, oi, ox, oy, sc, tile, q, o) { if (o && o.fine) seen.push([S.atm === atm, JSON.stringify([q.neg.base, q.neg.lo, q.neg.hi]) === JSON.stringify([n0.base, n0.lo, n0.hi]), q.neg.each]); return real.apply(this, arguments); };
    await stack([await pic(5, 200, 120), await pic(6, 200, 120), await pic(7, 200, 120)], 'current'); renderMain = real; out.seen = seen; shut(); return out;
  }, LOOK, pef(0));
  for (const n of ['PEF', 'JPEG']) { is(n + '：その写真を書き出した絵と同じ（1 段階まで）', r[n].far === 0, r[n]); is(n + '：切り抜きは入らない', r[n].size[0] > 300, r[n].size); is(n + '：元の写真と補正の記録は変わらない', r[n].kept && r[n].file, r[n]); is(n + '：結果は補正なしで開く', r[n].clean); }
  eq('自動の値は 1 枚ごとに変えない', r.seen, [[true, true, false], [true, true, false], [true, true, false]]); eq('エラーなし', p.errors, []);
});

await part('skip', async () => {
  const ex = o => b64(Uint8Array.from(exifApp1({ make: 'Canon', model: 'X', date: '2026:12:20 10:00:00', ...o }))), p = await open(), r = await p.ev(async (app1, bad) => {
    const out = {}, good = await Promise.all([1, 2, 3].map(k => pic(k, 120, 80))), broken = new File([new Uint8Array(5000).fill(7)], '壊れた.jpg', { type: 'image/jpeg' }), cut = new File([(await good[0].arrayBuffer()).slice(0, 9000)], '途中まで.png', { type: 'image/png' });
    // 向きの記録（EXIF）を付けた JPEG
    const turned = async (ori, name, w, h) => { const j = new Uint8Array(await (await pic(4, w, h, { type: 'image/jpeg' })).arrayBuffer()), a = Uint8Array.from(atob(app1), c => c.charCodeAt(0)), t = new Uint8Array(a.length + 0); t.set(a); return new File([j.slice(0, 2), ori === 1 ? new Uint8Array() : Uint8Array.of(0xff, 0xe1, 0, 34, 0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 1, 0x12, 0, 3, 0, 0, 0, 1, 0, ori, 0, 0, 0, 0, 0, 0), j.slice(2)], name, { type: 'image/jpeg', lastModified: 1 }); };
    // 大きさの違う写真と、向きの違う写真：始める前に知らせ、外すまで始められない
    openStack(); await stackFiles([...good, await pic(9, 121, 80, { name: '大きい.png' }), await turned(6, '縦.jpg', 120, 80), await turned(3, '逆さ.jpg', 120, 80), await turned(6, '回した.jpg', 80, 120)]);
    out.list = $$('#sList li').filter(l => l.className.includes('err')).map(l => l.querySelector('span').textContent + '|' + l.querySelector('small').textContent); out.go = $('#sGo').disabled; out.say = !$('#sBad').hidden && $('#sBadMsg').textContent;
    $$('#sList [data-i]')[3].click(); out.one = [ST.files.length, document.activeElement.textContent]; $('#sDrop').click(); out.left = [ST.files.length, $('#sGo').disabled, $('#sBad').hidden];
    // 読めない写真：飛ばして続け、最後に名前を出す
    const q = await stack([good[0], broken, good[1], cut, good[2]]); out.bad = q; out.same = await hashOf(S); shut(); await stack(good); out.ref = await hashOf(S); shut();
    // 一覧では分からず、開いてから大きさの違いが分かったとき
    const head = stackCheck; await openFile(good[0]); openStack(); await stackFiles([...good, await pic(9, 121, 80, { name: '違う.png' })]); ST.files[3].head = { ...ST.files[0].head }; stackMark(); stackUI(); $('#stackForm').requestSubmit(); await new Promise(r => setTimeout(r)); await done(() => !ST.busy); await new Promise(r => setTimeout(r, 60)); out.late = [$('#sProg').textContent, await hashOf(S)]; shut();
    // 2 枚に足りないときは、開いていた写真に戻る
    await openFile(good[1]); const key = S.key; openStack(); await stackFiles([good[0], broken, cut]); out.few = [$('#sGo').disabled]; if (!$('#sGo').disabled) { $('#stackForm').requestSubmit(); await new Promise(r => setTimeout(r)); await done(() => !ST.busy); await new Promise(r => setTimeout(r, 60)); out.few.push($('#sProg').textContent, S.key === key); } shut();
    return out;
  }, ex({}));
  eq('合わない写真に理由が付く', r.list, ['大きい.png|121 × 80 · 大きさが違います', '縦.jpg|80 × 120 · 向きが違います', '逆さ.jpg|120 × 80 · 向きが違います', '回した.jpg|120 × 80 · 向きが違います']); eq('外すまで始められない', r.go, true); is('何枚合わないかを知らせる', /^4 枚は/.test(r.say), r.say);
  eq('1 枚ずつ外せて、次の「外す」に移る', r.one, [6, '外す']); eq('まとめて外すと始められる', r.left, [3, false, true]);
  is('読めない写真を飛ばし、名前を知らせる', r.bad.open && /^3 枚を重ねて.*飛ばした写真 2 枚：/.test(r.bad.msg) && r.bad.msg.includes('壊れた.jpg（') && r.bad.msg.includes('途中まで.png（'), r.bad); eq('残りだけを重ねたのと同じ', r.same, r.ref);
  is('開いてから違いが分かっても、飛ばして知らせる', r.late[0].includes('違う.png（大きさが違います）') && r.late[1] === r.ref, r.late); is('2 枚に足りないときは元の写真に戻る', r.few[0] === true || /2 枚に足りません/.test(r.few[1]) && r.few[2], r.few); eq('ほかのエラーなし', quiet(p), []);
});

await part('cancel', async () => {
  const p = await open(), r = await p.ev(async raws => {
    const out = {}, F = raws.map((b, i) => b64(b, `n${i}.PEF`)), many = Array.from({ length: 30 }, (_, i) => new File([F[i % 4]], `m${i}.PEF`, { lastModified: i + 1 }));
    const run = async (files, mode, stop) => { openStack(); if (mode !== 'none') $(`#sMode [data-v="${mode}"]`).click(); await stackFiles(files); $('#stackForm').requestSubmit(); await done(() => ST.files.filter(f => f.cls === 'done').length >= 2); out.seen ||= [$('#sProg').textContent, $('#sClose').textContent, !$('#sPrev').hidden, $('#sPrev').width, $('#stackDlg').scrollHeight <= $('#stackDlg').clientHeight, (() => { const u = $('#sList').getBoundingClientRect(), l = $$('#sList li').find(x => /重ねています/.test(x.textContent))?.getBoundingClientRect(); return !l || l.top >= u.top - 1 && l.bottom <= u.bottom + 1; })()]; const t = performance.now(); stop(); await done(() => !ST.busy); await new Promise(r => setTimeout(r, 60)); return [$('#sProg').textContent, $('#stackDlg').open, performance.now() - t < 5000, ST.files.length, $('#sGo').disabled]; };
    // 写真を開いていないとき
    out.start = [await run(many, 'none', () => $('#sClose').click()), S === null, document.body.classList.contains('editing')]; shut();
    // 開いている写真に戻り、補正も残る
    await openFile(F[0]); P.exposure = .7; commit('露光量'); const key = S.key, n = (await idbGet('kv', 'recent')).length;
    for (const [k, stop] of [['button', () => $('#sClose').click()], ['esc', () => $('#stackDlg').dispatchEvent(new Event('cancel', { cancelable: true }))], ['close', () => $('#stackDlg').close()]]) { const q = await run(many, 'current', stop); out[k] = [q, S.key === key, P.exposure, hist.length, (await idbGet('kv', 'recent')).length - n, UI.batch]; shut(); }
    // 補正なしの JPEG では、開いている写真の中身に触らない
    const J = []; for (let i = 0; i < 20; i++) J.push(await pic(i + 1, 900, 600, { type: 'image/jpeg', name: i + '.jpg' })); const s0 = S; await run(J, 'none', () => $('#sClose').click()); out.keep = S === s0; shut();
    // 中止したあとで、もう一度重ねられる
    await stack(F); out.again = S.name; shut(); return out;
  }, [pef(0), pef(1), pef(2), pef(3)]);
  is('進み具合と途中経過の絵が出る', /^\d+ \/ 30 枚・残り約 \d+ (秒|分)$/.test(r.seen[0]) && r.seen[1] === '中止' && r.seen[2] && r.seen[3] > 100, r.seen); eq('重ねている間は、途中経過も、今の写真の行も、送らずに見える', r.seen.slice(4), [true, true]);
  const back = ['中止しました。元の写真は変わっていません。', true, true, 30, false]; eq('開いていないとき：はじめの画面に戻る', r.start, [back, true, false]);
  for (const k of ['button', 'esc']) eq('中止（' + k + '）：写真と補正が元のまま', r[k], [back, true, .7, 2, 0, false]); eq('画面を閉じても止まる', r.close, [[back[0], false, true, 30, false], true, .7, 2, 0, false]); eq('補正なしの JPEG：開いている写真はそのまま', r.keep, true); eq('もう一度重ねられる', r.again, 'n0_比較明4枚.png'); eq('エラーなし', p.errors, []);
});

await part('after', async () => {
  // 開いたあとの補正・切り抜き・書き出しと、開き直し
  const p = await open(), r = await p.ev(async raws => {
    const out = {}; await stack(raws.map((b, i) => b64(b, `n${i}.PEF`))); shut(); const key = S.key, h = await hashOf(S);
    P.exposure = 1; P.shadows = 60; P.geo.crop = { x: .1, y: .1, w: .5, h: .5 }; commit('補正'); await saveNow(); const a = await shot(); out.crop = [a.width, a.height, S.W, S.H]; const px = await sum(pixels(a));
    for (const fmt of ['jpeg', 'webp']) { Object.assign(EX, { fmt, size: '0', meta: 'keep', cancel: false }); const b = await renderExport(() => { }, false); out[fmt] = [b.type, (await createImageBitmap(b)).width]; if (fmt === 'jpeg') out.exif = (await work('exif', await b.arrayBuffer())).model; }
    await openFile(await pic(1, 60, 40)); await openFile(await fileOf(key), { key }); out.again = [S.deep, await hashOf(S) === h, P.exposure, S.name]; const d = pixels(await shot()), b = pixels(a); out.same = gap(d, b)[0];
    // 重ねた写真どうしを、もう一度重ねられる（16 ビットのまま）
    const f = S.file, g = new File([f], 'x.png', { type: 'image/png', lastModified: 5 }), one = rgbOf(S).slice(); await stack([f, g]); out.twice = [S.deep, gap(rgbOf(S), one)]; shut();
    // 16 ビットと 8 ビットを混ぜても、16 ビットで比べる
    const s8 = await pic(2, S.W, S.H), want = one.slice(), e = rgbOf(await decodeFile(s8)); for (let i = 0; i < want.length; i++) want[i] = Math.max(want[i], e[i] * 257); await stack([f, s8]); out.mix = gap(rgbOf(S), want); return out;
  }, [pef(0), pef(1), pef(2)]);
  eq('切り抜いて書き出せる', r.crop.slice(0, 2), [Math.round(r.crop[2] / 2), Math.round(r.crop[3] / 2)]); eq('JPEG と WebP', [r.jpeg, r.webp], [['image/jpeg', r.crop[0]], ['image/webp', r.crop[0]]]); eq('撮影情報', r.exif, 'PENTAX K-1');
  eq('「最近編集した写真」から、16 ビットのまま続けられる', r.again, [true, true, 1, 'n0_比較明3枚.png']); is('開き直しても同じ絵', r.same <= 1, r.same); eq('結果どうしも重ねられる', r.twice, [true, [0, 0]]); eq('16 ビットと 8 ビットを混ぜる', r.mix, [0, 0]); eq('エラーなし', p.errors, []);
});

await part('ui', async () => {
  const p = await open(), r = await p.ev(async () => {
    const out = {}, pressed = () => $$('#sMode .chip').map(c => [c.getAttribute('aria-pressed'), c.disabled]);
    $('#startStack').click(); out.start = [$('#stackDlg').open, pressed(), $('#sGo').disabled, $('#sAdd').hidden]; await stackFiles([await pic(1, 90, 60), await pic(2, 90, 60)]); out.two = [$('#sCount').textContent, $('#sGo').disabled, $('#sAdd').hidden];
    await stackFiles([await pic(2, 90, 60), await pic(3, 90, 60)], true); out.add = ST.files.map(f => f.file.name); shut();
    await openFile(await pic(1, 90, 60)); ST.files = []; out.row = $('#acc-stack .grp span').textContent; $('#toStack').click(); out.edit = [$('#stackDlg').open, pressed()]; $('#sMode [data-v="current"]').click(); out.hint = $('#sModeHint').textContent; out.mode = pressed().map(x => x[0]);
    const d = $('#stackDlg').getBoundingClientRect(); out.fit = [d.left >= 0, d.right <= innerWidth, $('#stackDlg').scrollWidth <= $('#stackDlg').clientWidth]; shut(); return out;
  });
  eq('スタート画面から開く。写真を開いていなければ「補正なし」だけ', r.start, [true, [['true', false], ['false', true]], true, true]); eq('2 枚から始められる', r.two, ['2 枚', false, false]); eq('追加しても、同じ写真は 1 回だけ', r.add, ['p1.png', 'p2.png', 'p3.png']);
  eq('編集画面からも開く', [r.row, r.edit], ['比較明合成', [true, [['true', false], ['false', false]]]]); eq('今の写真の補正を選べる', r.mode, ['false', 'true']); is('何がかかるかを書く', r.hint.includes('切り抜き・修復・マスクは除く'), r.hint); eq('はみ出さない', r.fit, [true, true, true]); eq('エラーなし', p.errors, []);
  const m = await open({ width: 375, height: 812, mobile: true }), q = await m.ev(async () => { openStack(); await stackFiles([await pic(1, 90, 60, { name: 'とても長い名前の写真ファイル_2027-01-02_IMGP0001.png' }), await pic(2, 91, 60), await pic(3, 90, 60)]); const d = $('#stackDlg'); return [d.getBoundingClientRect().right <= innerWidth, d.scrollWidth <= d.clientWidth, $$('#sList li').every(l => l.scrollWidth <= l.clientWidth)]; }); eq('スマホの幅でもはみ出さない', q, [true, true, true]);
});

await part('memory', async () => {
  // ページのプロセスの、他と共有していないメモリ（MB）。1 枚ごとの山を拾うため、重ねている間ずっと測る
  const p = await open(), N = +process.env.N || 0;
  const pids = async () => (await B.send?.('SystemInfo.getProcessInfo') || { processInfo: [] }).processInfo;
  const read = () => execFileSync('powershell', ['-NoProfile', '-Command', `Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | Where-Object { $_.CommandLine -like '*moviedit-test*' -and $_.CommandLine -match '--type=(renderer|gpu-process)' } | ForEach-Object { $_.PrivatePageCount }`]).toString().trim().split(/\s+/).reduce((s, v) => s + +v, 0) / 1048576;
  const go = async (name, make, n) => {
    await p.ev(async (make, n) => { shut(); ST.files = []; openStack(); window.__n = 0; window.__f = await eval('(' + make + ')')(n); await stackFiles(__f); window.__t = performance.now(); $('#stackForm').requestSubmit(); }, make, n);
    const log = []; for (; ;) { const [busy, k] = await p.ev(() => [ST.busy, ST.files.filter(f => f.cls === 'done').length]); if (!busy) break; log.push([k, read()]); }
    const r = await p.ev(() => [$('#sProg').textContent, S && S.name, S && [S.W, S.H], Math.round(performance.now() - __t)]), peak = (a, b) => Math.max(...log.filter(x => x[0] >= a && x[0] < b).map(x => x[1]));
    const third = Math.floor(n / 3), early = peak(1, third + 1), late = peak(n - third, n); console.log(`   ${name}：${n} 枚・${(r[3] / 1000).toFixed(0)} 秒（1 枚 ${(r[3] / n / 1000).toFixed(1)} 秒）。メモリの山（MB） はじめの 1/3 ${Math.round(early)}・終わりの 1/3 ${Math.round(late)}・全体 ${Math.round(Math.max(...log.map(x => x[1])))}`);
    is(name + '：最後まで重ねられる', r[1]?.endsWith(`_比較明${n}枚.png`), r); is(name + '：枚数に比例して増えない', late - early < (n - third) * 20, [early, late]); return r;
  };
  // 7360×4912（3615 万画素）の JPEG。1 枚を展開すると 145MB なので、残していれば 1 枚ごとに 145MB ずつ増える
  if (!process.env.RAW) await go('JPEG・補正なし', String(async n => { const c = new OffscreenCanvas(7360, 4912), x = c.getContext('2d'); x.fillStyle = '#101420'; x.fillRect(0, 0, 7360, 4912); for (let i = 0; i < 4000; i++) { x.fillStyle = `hsl(${i * 37 % 360} 40% ${60 + i % 40}%)`; x.fillRect(i * 7919 % 7360, i * 104729 % 4912, 4, 4); } const b = await c.convertToBlob({ type: 'image/jpeg', quality: .9 }); return Array.from({ length: n }, (_, i) => new File([b], 'j' + String(i).padStart(3, '0') + '.jpg', { type: 'image/jpeg', lastModified: i })); }), N || 100);
  const i = PHOTOS.findIndex(f => /\.pef$/i.test(f)); if (i >= 0 && process.env.RAW) await go('PEF', `async n => { const f = await photo(${i}, 'a.PEF'); return Array.from({ length: n }, (_, k) => new File([f], 'r' + String(k).padStart(3, '0') + '.PEF', { lastModified: k })); }`, N || 12);
  eq('エラーなし', p.errors, []);
});

await B.stop(); console.log(`${only.join(' ')}: ${ok + ng} 件中 ${ng ? ng + ' 件が失敗' : 'すべて成功'}`); process.exit(ng ? 1 : 0);
