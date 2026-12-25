// C-RAW を画面で開いたときの動きと、今までの形式の絵が前の版と同じか。ヘッドレスの Chrome で確かめる。`node imagedit/tests/craw.browser.mjs`
// 実物も調べるときは PHOTOS=(フォルダかファイル。; で並べる) を付ける。V=1 で通ったものも出す
import path from 'node:path';
import fs from 'node:fs';
import { start, wait, report, PHOTOS } from './lib.mjs';
import { makeCr3 } from './cr3file.mjs';
import { makeCr2, makePef } from './rawfile.mjs';
const R = report(), B = await start(), b64 = u => Buffer.from(u).toString('base64');
const part = async (name, f) => { if (process.argv[2] && !process.argv.slice(2).some(w => name.includes(w))) return; R.group = name; console.log('■', name); try { await f(); } catch (e) { R.is('最後まで動く', false, String(e.stack || e).slice(0, 900)); } };
try {
  const p = await B.open();
  // 左が赤、右が青、上に明るい帯。カメラの JPEG は上の帯が緑で、どちらを開いたか分かる
  const jpeg = Buffer.from(await p.ev(async () => { const c = new OffscreenCanvas(480, 312), x = c.getContext('2d'); for (const [k, a, b, w, h] of [['#a04a40', 0, 0, 240, 312], ['#4060a0', 240, 0, 240, 312], ['#20c040', 0, 0, 480, 46]]) { x.fillStyle = k; x.fillRect(a, b, w, h); } const u = new Uint8Array(await (await c.convertToBlob({ type: 'image/jpeg', quality: .95 })).arrayBuffer()); let s = ''; for (const v of u) s += String.fromCharCode(v); return btoa(s); }), 'base64');
  const raw = (x, y) => { if (x < 40 || y < 12) return 2048; const i = x - 40, j = y - 12, v = j < 46 ? [2600, 2600, 2600, 2600] : i < 240 ? [2600, 900, 900, 500] : [500, 1100, 1100, 2400]; return 2048 + v[(y & 1) * 2 + (x & 1)] + (x * 7 + y * 3) % 9; };
  const make = o => b64(makeCr3({ W: 528, H: 330, tile: 264, crop: [40, 12, 519, 323], raw, jpeg, model: 'Canon EOS R', levels: 3, ...o })), a = make({});
  const at = (x, y) => p.ev(async (x, y) => { const b = await shot(), d = pixels(b), i = (Math.round(y * b.height) * b.width + Math.round(x * b.width)) * 4; return [...d.slice(i, i + 3)]; }, x, y);
  const look = () => p.ev(async () => sum(pixels(await shot())));
  // 送る画面を閉じ、消えるまで待つ（残っている間は、次を送れず、キーも届かない）
  const shut = async () => { await p.ev(() => document.querySelector('dialog.alk')?.close()); await p.until(() => !document.querySelector('dialog.alk')); };
  const old = [];

  await part('前の版で JPEG から補正した C-RAW', async () => {
    // 本物の前の版で、開いて補正する。保存の場所は同じなので、そのまま今の版で開ける
    await p.go('/__base/imagedit/');
    R.eq('前の版は、JPEG を開く', await p.ev(async a => { await openFile(b64(a, 'old.cr3', 5)); return [S.kind, S.cr3, $('#cr3Btn').hidden]; }, a), ['rgb', 'jpeg', true]);
    await p.ev(async () => { P.exposure = .6; commit('露光量'); P.sharp.amount = 30; commit('シャープ'); await saveNow(); }); old.push(await look());
    await p.ev(async a => { await openFile(b64(a, 'seen.cr3', 6)); await saveNow(); }, a);
    await p.ev(async a => { await openFile(b64(a, 'src.cr3', 7)); await openCopy(S.file, S.name, { hi: 1, hist: [{ label: '読み込み', p: clone(DEF) }, { label: 'コピーを作成', p: clone(P) }] }); P.contrast = 25; commit('コントラスト'); await saveNow(); }, a);
    await p.go('/imagedit/'); await p.ev(async a => { await openFile(b64(a, 'old.cr3', 5)); }, a);
    R.eq('今の版でも JPEG のまま、補正も同じ', await p.ev(() => [S.kind, S.cr3, S.why, P.exposure, P.sharp.amount, hist.length]), ['rgb', 'jpeg', '', .6, 30, 3]); R.eq('見た目が 1 画素も変わらない', await look(), old[0]);
    R.eq('RAW に切り替えられる', await p.ev(() => [$('#cr3Btn').hidden, $('#cr3Btn').textContent]), [false, 'RAW から現像する']); await p.click('#cr3Btn'); await p.ev(() => done(() => S.cr3 === 'raw' && hist.length === 3));
    R.eq('補正は残る', await p.ev(() => [S.kind, P.exposure, P.sharp.amount]), ['raw', .6, 30]); await p.click('#cr3Btn'); await p.ev(() => done(() => S.cr3 === 'jpeg' && hist.length === 3)); R.eq('JPEG に戻すと、見た目も戻る', await look(), old[0]);
    R.eq('前の版で開いただけの写真は、RAW から', await p.ev(async a => { await openFile(b64(a, 'seen.cr3', 6)); return [S.cr3, P.sharp.amount, P.nr.color]; }, a), ['raw', 40, 25]);
    R.eq('前の版でコピーだけを補正した写真は、元もコピーも JPEG のまま', await p.ev(async a => { await openFile(b64(a, 'src.cr3', 7)); return S.cr3; }, a), 'jpeg');
  });

  await part('開く・補正・取り消し・コピー・開き直し', async () => {
    R.eq('RAW から開く', await p.ev(async a => { await openFile(b64(a, 'a.cr3')); return [S.kind, S.cr3, S.W, S.H, $('#cr3Now').textContent, $('#cr3Btn').textContent, $('#cr3Btn').hidden]; }, a), ['raw', 'raw', 480, 312, 'RAW から現像', 'カメラの JPEG にする', false]);
    const l = await at(.25, .6), r = await at(.75, .6), t = await at(.5, .06); R.is('左が赤、右が青、上の帯は白', l[0] > l[2] + 40 && r[2] > r[0] + 40 && t[1] < t[0] + 45, [l, r, t]);
    // 同じ絵を可逆の CR3 で開いたときと、ほとんど同じ
    const d = await p.ev(async (a, b) => { const pic = async f => { await openFile(f); return pixels(await shot()); }, x = await pic(b64(a, 'a.cr3')), y = await pic(b64(b, 'less.cr3')); let m = 0, s = 0; for (let i = 0; i < x.length; i++) { const e = Math.abs(x[i] - y[i]); s += e; m = Math.max(m, e); } return [m, s / x.length]; }, a, make({ levels: 0 })); R.is('可逆の CR3 と同じ絵になる', d[0] <= 24 && d[1] < 1, d);
    await p.ev(async a => { await openFile(b64(a, 'a.cr3')); }, a); const first = await look();
    await p.ev(async () => { P.exposure = .5; commit('露光量'); P.contrast = 20; commit('コントラスト'); }); const edited = await look(); R.is('補正で絵が変わる', edited !== first);
    await p.key('Ctrl+Z'); await p.key('Ctrl+Z'); await wait(100); R.eq('取り消すと、元の絵', [await look(), await p.ev(() => P.exposure)], [first, 0]); await p.key('Ctrl+Y'); await p.key('Ctrl+Y'); await wait(100); R.eq('やり直すと、補正した絵', await look(), edited);
    await p.ev(() => { __made.length = 0; }); await p.ev(async () => { await saveNow(); });
    await p.ev(() => openCopy(S.file, S.name, { hi: 1, hist: [{ label: '読み込み', p: clone(DEF) }, { label: 'コピーを作成', p: clone(P) }] })); R.eq('仮想コピーも RAW から、同じ絵', [await p.ev(() => [S.cr3, S.key.startsWith('cp:')]), await look()], [['raw', true], edited]);
    await p.ev(async () => { P.saturation = -100; commit('彩度'); await saveNow(); }); await p.click('#cr3Btn'); await p.ev(() => done(() => S.cr3 === 'jpeg')); await wait(200); R.eq('コピーで JPEG に切り替わる', await p.ev(() => [S.key.startsWith('cp:'), P.saturation]), [true, -100]); await p.click('#cr3Btn'); await p.ev(() => done(() => S.cr3 === 'raw')); await wait(200);
    await p.go('/imagedit/'); await p.ev(async a => { await openFile(b64(a, 'a.cr3')); }, a); R.eq('開き直しても、同じ絵', [await p.ev(() => [S.cr3, P.exposure, P.contrast]), await look()], [['raw', .5, 20], edited]);
    await p.go('/imagedit/'); await p.ev(() => done(() => document.querySelector('#recent button, .recent button, [data-key]'))); R.is('はじめの画面の、最近の写真からも開ける', await p.ev(async () => { const f = await fileOf((await idbGet('kv', 'recent')).find(x => x.name === 'a.cr3').key); await openFile(f); return S.cr3 === 'raw' && P.exposure === .5; }));
    R.eq('縦の写真は、縦に開く', await p.ev(async a => { await openFile(b64(a, 'v.cr3')); const o = outInfo(P.geo); return [S.cr3, o.w, o.h]; }, make({ orientation: 6 })), ['raw', 312, 480]);
    const out = await p.ev(async a => { __made.length = 0; Object.assign(EX, { fmt: 'jpeg', size: '0', cancel: false }); B.files = [1, 2].map(i => ({ file: b64(a, `b${i}.cr3`, 9 + i), name: `b${i}.cr3` })); B.mode = 'each'; B.out = 'each'; await runBatch(); return Promise.all(__made.map(async f => { const i = await createImageBitmap(f); return [f.name, i.width, i.height]; })); }, a); R.eq('まとめて書き出し', out, [['b1_edit.jpg', 480, 312], ['b2_edit.jpg', 480, 312]]);
  });

  await part('新しい記録方式と、JPEG の入っていない CR3', async () => {
    const v2 = make({ codec: 0x200, tile: 528, model: 'Canon EOS R50', qp: (x, y) => 26 + (x + y) % 8 }), none = make({ codec: 0x200, tile: 528, model: 'Canon EOS R5m2', jpeg: Buffer.alloc(400) });
    R.eq('新しい記録方式も、RAW から開く', await p.ev(async a => { await openFile(b64(a, 'n.cr3')); return [S.name, S.cr3, S.W, S.H, $('#cr3Btn').hidden, $('#cr3Row').textContent.trim()]; }, v2), ['n.cr3', 'raw', 480, 312, false, 'RAW から現像 · カメラの JPEG にする']);
    const l = await at(.25, .6), r = await at(.75, .6); R.is('左が赤、右が青', l[0] > l[2] + 40 && r[2] > r[0] + 40, [l, r]);
    R.eq('JPEG がなくても RAW から開き、切り替えは出さない', await p.ev(async a => { await openFile(b64(a, 'h.cr3')); return [S.name, S.cr3, S.W, S.H, $('#cr3Btn').hidden, $('#cr3Now').textContent]; }, none), ['h.cr3', 'raw', 480, 312, true, 'RAW から現像（カメラの JPEG は入っていません）']);
    await p.ev(async () => { P.exposure = .7; commit('露光量'); P.contrast = 10; commit('コントラスト'); await saveNow(); const m = await idbGet('kv', 'cr3'); delete m[S.root]; await idbPut('kv', 'cr3', m); }); const e = await look(); await p.go('/imagedit/'); await p.ev(async a => { await openFile(b64(a, 'h.cr3')); }, none); R.eq('補正して開き直しても、RAW のまま同じ絵', [await p.ev(() => [S.cr3, P.exposure, P.sharp.amount]), await look()], [['raw', .7, 40], e]);
    const bad = Buffer.from(none, 'base64'); for (let i = 0; i < 400; i++) bad[bad.length - 9000 + i] = i * 37 & 255; const n = p.errors.length;
    R.is('JPEG がなく、RAW も壊れていれば、理由を出して、前の写真を残す', await p.ev(async a => { await openFile(b64(a, 'x.cr3')); return S.name === 'h.cr3' && [...document.querySelectorAll('body *')].some(e => !e.children.length && /カメラの JPEG も入っていないため、開けませんでした（理由：展開できない C-RAW）/.test(e.textContent)); }, bad.toString('base64'))); p.errors.splice(n);
  });

  await part('開けない C-RAW', async () => {
    const bad = Buffer.from(a, 'base64'); for (let i = 0; i < 400; i++) bad[bad.length - 9000 + i] = i * 37 & 255;
    R.eq('壊れた C-RAW は、理由を出して JPEG', await p.ev(async a => { await openFile(b64(a, 'bad.cr3')); return [S.name, S.kind, S.cr3, $('#cr3Now').textContent, $('#cr3Btn').hidden]; }, bad.toString('base64')), ['bad.cr3', 'rgb', 'jpeg', '展開できない C-RAW のため、カメラの JPEG', true]);
    const cut = Buffer.from(a, 'base64').subarray(0, -4000); R.eq('途中で切れていても、JPEG を開く', await p.ev(async a => { await openFile(b64(a, 'cut.cr3')); return [S.name, S.kind, S.cr3, S.why]; }, cut.toString('base64')), ['cut.cr3', 'rgb', 'jpeg', 'RAW の入っていない CR3']);
  });

  await part('見た目と画面', async () => {
    for (const [w, h] of [[1280, 860], [390, 800]]) for (const theme of ['light', 'dark']) {
      await p.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 500 }); await p.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: theme }] });
      await p.ev(async a => { await openFile(b64(a, 'a.cr3')); }, a); await wait(400); R.is(`横にはみ出さない ${w} ${theme}`, await p.ev(() => document.documentElement.scrollWidth <= innerWidth && $('#cr3Row').getBoundingClientRect().right <= innerWidth)); await p.shot(`craw-${w}-${theme}`);
    }
    await p.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 860, deviceScaleFactor: 1, mobile: false }); await p.send('Emulation.setEmulatedMedia', { features: [] });
  });

  await part('moviedit・Moxion・atelia への受け渡し', async () => {
    const box = () => p.ev(() => new Promise((ok, ng) => { const q = indexedDB.open('apps-link'); q.onerror = () => ng(q.error); q.onsuccess = () => { const t = q.result.transaction('items').objectStore('items').getAll(); t.onsuccess = () => { q.result.close(); ok(t.result.map(x => [x.to, x.kind, x.file?.type, x.file?.size > 3000, x.from?.app])); }; }; }));
    await p.ev(async a => { await openFile(b64(a, 'a.cr3')); }, a);
    for (const [to, make, got] of [
      ['moviedit', async () => { await newProject(); }, () => S.project?.media.map(m => m.name.replace(/\..*/, ''))],
      ['moxion', async () => { await openProject(newProject({ w: 640, h: 360, fps: 30, dur: 120, title: 'テスト' }), '新規作成'); }, () => S.p?.assets.map(m => m.name.replace(/\..*/, ''))],
      ['atelia', async () => { createDoc({ name: 'test', w: 800, h: 600 }); }, () => { const t = JSON.stringify(window.atelia?.doc || (typeof doc !== 'undefined' ? doc : S.doc)); return t.includes('imagedit') || t.includes('"a"') || /a\.jpg/.test(t) ? ['a'] : []; }]
    ]) {
      await p.ev(to => { Link.send(to); }, to); await p.until(() => [...document.querySelectorAll('dialog.alk button')].some(b => b.textContent.trim() === '送る')); await p.ev(() => { [...document.querySelectorAll('dialog.alk button')].find(b => b.textContent.trim() === '送る').click(); });
      await p.until(() => /送りました/.test(document.querySelector('dialog.alk')?.textContent || '')); R.eq(`${to} へ、写真が送られる`, (await box()).filter(x => x[0] === to), [[to, 'media', 'image/jpeg', true, 'imagedit']]);
      const q = await B.open(`/${to}/`); await q.until(async () => (typeof mbReady === 'undefined' || await mbReady, await AppLink.inbox().then(() => true, () => false)));   // 受け渡しの用意ができるまで待つ
      await q.ev(make); let g; try { for (let i = 0; i < 120 && !(g = await q.ev(got))?.length; i++) await wait(250); } catch (e) { g = String(e); }
      R.is(`${to} に入る`, Array.isArray(g) && g.some(n => /^a/.test(n)), g); for (let i = 0; i < 40 && (await box()).length; i++) await wait(250); R.eq('届いたものは片付く', (await box()).length, 0); R.eq(`${to} でエラーが出ない`, q.errors, []); await q.close(); await p.send('Page.bringToFront'); await shut();
    }
    // 直して戻る依頼：元の写真（CR3）が、RAW から、前の補正の続きで開く
    await p.ev(async () => { P.exposure = .8; commit('露光量'); await saveNow(); await keepLinked(S.root || S.key); window.__doc = S.key; }); const doc = await p.ev(() => __doc); await p.go('/imagedit/');
    R.eq('「Imagedit で直す」で、RAW から補正の続きが開く', await p.ev(async doc => { await fileOf(doc).then(f => openFile(f, { key: doc })); return [S.cr3, P.exposure]; }, doc), ['raw', .8]);
  });

  for (const [i, f] of PHOTOS.entries()) if (/cr3$/i.test(f) && craw(f)) await part('実物の C-RAW ' + path.basename(f), async () => {
    const n = path.basename(f), open = () => p.ev(async (i, n) => { const f = await photo(i, n), t = performance.now(); await openFile(f); return [Math.round(performance.now() - t), S.cr3, S.W, S.H]; }, i, n), size = await (async () => { const [ms, cr3, W, H] = await open(); R.eq('RAW から開く', cr3, 'raw'); console.log(`  開くまで ${ms} ミリ秒`); return [W, H]; })();
    // 大きな写真では、GPU の丸めで、開き直すたびに数画素だけ 1 段階変わる（前の版の可逆の CR3 でも同じ）。それより大きい違いがないかを見る
    const same = async (what, name) => { const d = await p.ev(name => diffPix(name), name); R.is(what, d[0] <= 1 && d[1] < .01, d); };
    await p.ev(() => keepPix('first')); await p.ev(async () => { P.exposure = 1; commit('露光量'); P.shadows = 40; commit('シャドウ'); await saveNow(); await keepPix('edited'); }); R.is('補正で絵が変わる', (await p.ev(() => diffPix('first')))[0] > 20);
    await p.key('Ctrl+Z'); await p.key('Ctrl+Z'); await wait(200); await same('取り消すと、元の絵', 'first'); await p.key('Ctrl+Y'); await p.key('Ctrl+Y'); await wait(200); await p.ev(() => saveNow());
    await p.ev(() => openCopy(S.file, S.name, { hi: 1, hist: [{ label: '読み込み', p: clone(DEF) }, { label: 'コピーを作成', p: clone(P) }] })); R.eq('仮想コピーも RAW から', await p.ev(() => S.cr3), 'raw'); await same('仮想コピーも、同じ絵', 'edited');
    await p.go('/imagedit/'); await open(); R.eq('開き直しても、補正が残る', await p.ev(() => [S.cr3, P.exposure, P.shadows]), ['raw', 1, 40]); await same('開き直しても、同じ絵', 'edited');
    if (!await p.ev(() => S.solo)) R.eq('カメラの JPEG と同じ大きさ', await p.ev(async () => { await cr3Switch('jpeg'); return [S.cr3, S.W, S.H]; }), ['jpeg', ...size]); await p.ev(() => cr3Switch('raw')); await same('RAW に戻すと、同じ絵', 'edited');
    await p.ev(() => { Link.send('moviedit'); }); await p.until(() => [...document.querySelectorAll('dialog.alk button')].some(b => b.textContent.trim() === '送る')); await p.ev(() => { [...document.querySelectorAll('dialog.alk button')].find(b => b.textContent.trim() === '送る').click(); }); await p.until(() => /送りました/.test(document.querySelector('dialog.alk')?.textContent || ''));
    R.eq('moviedit へ送る絵ができる', await p.ev(() => new Promise(ok => { const q = indexedDB.open('apps-link'); q.onsuccess = () => { const s = q.result.transaction('items', 'readwrite').objectStore('items'), t = s.getAll(); t.onsuccess = async () => { const x = t.result.find(x => x.to === 'moviedit'); s.clear(); const b = await createImageBitmap(x.file); q.result.close(); ok([x.file.type, Math.max(b.width, b.height)]); }; }; })), ['image/jpeg', 3840]); await shut();
  });

  await part('今までの形式の絵が、前の版と同じ', async () => {
    const crop = [40, 12, 519, 323], o = { W: 528, H: 330, raw, crop }, files = [['l1.cr3', make({ levels: 0 })], ['l2.cr3', make({ levels: 0, orientation: 8, model: 'Canon EOS M50' })], ['c.cr2', b64(makeCr2(o))], ['p.pef', b64(makePef({ ...o, raw: (x, y) => Math.max(0, raw(x + 40, y + 12) - 1536) }))], ['j.jpg', b64(jpeg)]];
    const set = async f => { P.exposure = .4; P.shadows = 30; P.clarity = 20; P.saturation = 15; commit('補正'); return sum(pixels(await shot())); }, res = {};
    for (const v of ['/__base/imagedit/', '/imagedit/']) {
      await p.go(v); await p.ev(async () => { for (const k of ['edits', 'kv']) await new Promise(r => { const q = indexedDB.open('imagedit'); q.onsuccess = () => { try { const t = q.result.transaction(k, 'readwrite'); t.objectStore(k).clear(); t.oncomplete = () => { q.result.close(); r(); }; } catch { q.result.close(); r(); } }; q.onerror = r; }); });
      await p.go(v); res[v] = {};
      for (const [n, b] of files) res[v][n] = await p.ev(`(async () => { await openFile(b64(${JSON.stringify(b)}, ${JSON.stringify(n)}, 77)); const k = [S.kind, S.cr3, S.W, S.H, await sum(pixels(await shot()))]; return [...k, await (${set})()]; })()`);
      for (const [i, f] of PHOTOS.entries()) if (!/cr3$/i.test(f) || !(craw(f))) res[v][path.basename(f)] = await p.ev(`(async () => { await openFile(await photo(${i}, ${JSON.stringify(path.basename(f))})); const k = [S.kind, S.cr3, S.W, S.H, await sum(pixels(await shot()))]; return [...k, await (${set})()]; })()`);
    }
    for (const n in res['/imagedit/']) R.eq(n, res['/imagedit/'][n], res['/__base/imagedit/'][n]); console.log('  比べた写真：', Object.keys(res['/imagedit/']).join('、'));
  });
  R.group = '全体'; R.eq('コンソールにエラーが出ない', p.errors, []);
} catch (e) { R.is('最後まで動く', false, String(e.stack || e).slice(0, 900)); } finally { await B.stop(); }
function craw(f) { const b = fs.readFileSync(f), i = b.indexOf('CMP1'); return i > 0 && (b[i + 4 + 26] & 15) > 0; }
console.log(`${R.ok} 件が通り、${R.ng} 件が違いました`); process.exit(R.ng ? 1 : 0);
