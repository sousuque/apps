// 額縁（Framea）を画面で確かめる。`node imagedit/tests/framea.browser.mjs [same info layout layout2 batch ui]`（部分ごとに分けて同時に動かせる）
process.env.BASE = '0d84996';   // 額縁を足す前の版（2026-12-27）
const { start, wait, PHOTOS } = await import('./lib.mjs');
const { exifApp1, K1, K5 } = await import('./exiffile.mjs');
const only = process.argv.slice(2), want = n => !only.length || only.includes(n);
let ok = 0, ng = 0;
const is = (name, v, got) => { v ? ok++ : ng++; if (!v || process.env.V) console.log(v ? '  ok' : '  NG', name, v ? '' : JSON.stringify(got)); }, eq = (name, a, b) => is(name, JSON.stringify(a) === JSON.stringify(b), { got: a, want: b });
const B = await start(); setTimeout(() => { console.log('時間切れ'); process.exit(1); }, 150000).unref();
const setup = async p => { await p.ev(() => {
  // 絵の JPEG に、撮影情報を付ける
  window.pic = async (w, h, app1, name, t = 1) => {
    const c = new OffscreenCanvas(w, h), x = c.getContext('2d'); x.fillStyle = '#a8542c'; x.fillRect(0, 0, w, h); x.fillStyle = '#28507c'; x.fillRect(0, 0, w, h * .3); x.fillStyle = '#efe6c8'; x.fillRect(w * .6, h * .4, w * .2, h * .2); x.fillStyle = '#18140f'; x.fillRect(0, h * .85, w * .5, h * .15);
    const u = new Uint8Array(await (await c.convertToBlob({ type: 'image/jpeg', quality: .95 })).arrayBuffer());
    return new File(app1 ? [u.subarray(0, 2), new Uint8Array(app1), u.subarray(2)] : [u], name, { type: 'image/jpeg', lastModified: t });
  };
  window.hash = async b => [...new Uint8Array(await crypto.subtle.digest('SHA-256', await b.arrayBuffer()))].slice(0, 12).map(v => v.toString(16).padStart(2, '0')).join('');
  window.read = async b => { const i = await createImageBitmap(b), c = new OffscreenCanvas(i.width, i.height), x = c.getContext('2d'); x.drawImage(i, 0, 0); return x.getImageData(0, 0, i.width, i.height); };
  window.fa = o => { WM = { ...WM_DEF, style: 'framea', fa: faNorm(o) }; saveWM(); wmSync(); };
}); return p; };
const a1 = exifApp1(K1), a5 = exifApp1(K5);
try {
  if (want('same')) { // 額縁を使わない書き出しは、前の版と 1 バイトも変わらない
    const shots = async where => {
      const p = await setup(await B.open(where)), out = await p.ev(async (a1, a5) => {
        const out = {}; $('#exQ').value = 92;
        for (const [n, w, h, app] of [['K-1 II', 900, 600, a1], ['K-5 縦', 400, 640, a5], ['EXIF なし', 500, 500, null]]) {
          await openFile(await pic(w, h, app, n + '.jpg')); P.exposure = .3; P.contrast = 12;
          for (const wm of [{}, { style: 'text', text: '名前', pos: 'bl' }, { style: 'text', color: 'black' }, { style: 'frame', text: 'Title' }, { style: 'frame', fcolor: 'black', exif: false }]) for (const [fmt, size, meta] of [['jpeg', '0', 'keep'], ['png', '1200', 'keep'], ['jpeg', '2048', 'drop'], ['webp', 'c', 'keep']]) {
            WM = { ...WM_DEF, ...wm }; if (typeof faNorm === 'function') WM.fa = faNorm(); $('#exPx').value = '333'; Object.assign(EX, { fmt, size, meta, cancel: false });
            updateExportInfo(); out[[n, JSON.stringify(wm), fmt, size].join(' ')] = await hash(await renderExport(() => { })) + ' ' + $('#exSize').textContent;
          }
        } return out;
      }, a1, a5); eq(where + ' でエラーが出ない', p.errors, []); await p.close(); return out;
    };
    const [old, now] = await Promise.all([shots('/__base/imagedit/'), shots('/imagedit/')]);
    is('60 通りを比べた', Object.keys(old).length === 60, Object.keys(old).length); for (const k in old) eq('前の版と同じ書き出し：' + k, now[k], old[k]);
  }
  if (want('info')) {
    const p = await setup(await B.open()), parts = (app, o = {}, name = 'a.jpg') => p.ev(async (app, o, name) => { fa(o); await openFile(await pic(300, 200, app, name)); return faParts(S.info); }, app && exifApp1(app), o, name), all = { items: ['cam', 'lens', 'focal', 'fnum', 'ss', 'iso', 'date'].map(k => [k, true]) };
    eq('K-1 Mark II の JPEG', await parts(K1, all), ['PENTAX K-1 Mark II', 'HD PENTAX-D FA 28-105mm F3.5-5.6 ED DC WR', '73mm', 'f/8', '1/6', 'ISO 1600', '2026.12.18']);
    eq('K-5 の JPEG', await parts(K5, all), ['PENTAX K-5', 'smc PENTAX-DA 18-55mm F3.5-5.6 AL', '40mm', 'f/4.5', '1/1600', 'ISO 160', '2024.09.10']);
    eq('K-5 とマニュアルレンズ（絞りとレンズの記録がない）は、項目ごと省く', await parts({ ...K5, lensId: [1, 0], fnumber: [0, 10] }, all), ['PENTAX K-5', '40mm', '1/1600', 'ISO 160', '2024.09.10']);
    eq('同じ番号のレンズは、焦点距離で決まるときだけ', [(await parts({ ...K5, lensId: [3, 44], focal: [14, 1] }, all))[1], (await parts({ ...K5, lensId: [3, 44], focal: [90, 1] }, all))[1]], ['14mm', 'Tamron 35-90mm F4-5.6 AF']);
    eq('65535 を超える感度', (await parts({ ...K1, iso: 65535, iso2: 409600 }, all))[5], 'ISO 409600');
    eq('ほかの会社の機種名', [(await parts({ make: 'NIKON CORPORATION', model: 'NIKON D850', le: true, focal: [50, 1] }))[0], (await parts({ make: 'SONY', model: 'ILCE-7M3', lens: 'FE 35mm F1.8', le: true }))[0], (await parts({ make: 'Canon', model: 'Canon EOS 6D', lens: 'EF50mm f/1.8 STM' }))[1]], ['NIKON D850', 'SONY ILCE-7M3', 'EF50mm f/1.8 STM']);
    eq('更新日時は撮影日にしない', await parts({ make: 'EPSON', model: 'GT-X980', date: '', edited: '2026:12:25 09:00:00' }, all), ['EPSON GT-X980']);
    eq('順番と項目の選択', await parts(K5, { items: [['iso', true], ['cam', true], ['lens', false], ['focal', false], ['fnum', true], ['ss', false], ['film', false]] }), ['ISO 160', 'PENTAX K-5', 'f/4.5']);
    const own = { own: { cam: 'Nikon F3', film: 'Kodak Portra 400', lens: '  ' } };
    eq('EXIF のない写真は、手で書いた言葉', await parts(null, own), ['Nikon F3', 'Kodak Portra 400']); eq('EXIF のある写真には使わない', (await parts(K5, own)).slice(0, 2), ['PENTAX K-5', 'smc PENTAX-DA 18-55mm F3.5-5.6 AL']);
    eq('どの写真でも', (await parts({ make: 'EPSON', model: 'GT-X980' }, { ...own, man: 'all' })).slice(0, 2), ['Nikon F3', 'Kodak Portra 400']); eq('EXIF も言葉もなければ、文字を入れない', await parts(null), []);
    await p.ev(async a => { fa({}); await openFile(await pic(300, 200, a, 'g.jpg')); }, a1); is('位置情報を読まない', !/35.*41|139|gps|lat/i.test(await p.ev(() => JSON.stringify(S.info))), await p.ev(() => S.info));
    const real = PHOTOS.map((f, i) => [i, f.split(/[\\/]/).pop()]);
    for (const [i, n] of real) console.log('  実物', n, await p.ev(async (i, n, o) => { fa(o); await openFile(new File([await (await fetch('/__photo/' + i)).arrayBuffer()], n, { type: /jpe?g$/i.test(n) ? 'image/jpeg' : '' })); return faParts(S.info).join(' · '); }, i, n, all));
    eq('エラーが出ない', p.errors, []); await p.close();
  }
  for (const part of ['layout', 'layout2']) if (want(part)) {
    const p = await setup(await B.open()), long = { ...K1, lensId: null, lens: 'Super Extraordinary Telephoto Zoom Lens 150-600mm F5-6.3 DG DN OS Contemporary with Very Long Name' };
    for (const [n, w, h] of part === 'layout' ? [['横', 900, 600], ['縦', 600, 900]] : [['正方形', 700, 700], ['横長', 1500, 300], ['縦長', 300, 1500]]) for (const [kind, app] of [['K-1 II', K1], ['長いレンズ名', long], ['なし', null]]) {
      const bad = await p.ev(async (w, h, app, kind) => {
        const bad = []; await openFile(await pic(w, h, app, kind + w + '.jpg')); Object.assign(EX, { fmt: 'png', cancel: false, size: '0' }); fa({}); const plain = await read(await renderExport(() => { }, false));
        for (const type of ['even', 'bottom', 'square', 'ratio']) for (const ratio of type === 'ratio' ? ['4:5', '9:16', '16:9'] : ['4:5']) for (const m of [0, 5, 20]) for (const size of [1, 2.2, 6]) for (const align of ['l', 'c', 'r']) for (const L of [0, 500]) {
          fa({ type, ratio, m, size, align, bg: 'white', col: 'black' }); if (kind !== 'なし') WM.text = '冬の海辺 Winter';
          const at = [type, ratio, m, size, align, L].join(' '), oi = outInfo(P.geo, false), q = faPlan(oi, L, S.info), say = t => bad.push(at + '：' + t);
          const r = q.x, l = q.W - q.x - q.w, b = q.H - q.y - q.h; if (Math.min(q.x, q.y, l, b) < 0) say('写真がはみ出す'); if (Math.abs(q.x - l) > (q.free ? 0 : 1)) say('左右がそろわない ' + [q.x, l]);
          if (type === 'even' && (q.y !== q.x || b !== q.x)) say('四辺がそろわない ' + [q.x, q.y, b]); if (type === 'bottom' && b < q.y) say('下が狭い'); if (type === 'square' && q.W !== q.H) say('正方形でない'); if (type === 'ratio' && Math.abs(q.W / q.H - ratio.split(':').reduce((a, b) => a / b)) > .004) say('比率 ' + q.W / q.H);
          if (L && Math.max(q.W, q.H) !== Math.min(L, Math.max(q.W, q.H)) || L && Math.max(faPlan(oi, 0, S.info).W, faPlan(oi, 0, S.info).H) > L && Math.max(q.W, q.H) !== L) say('長辺 ' + [q.W, q.H]); if (!L && (q.w !== w || q.h !== h)) say('写真の大きさが変わる'); if (Math.abs(q.w / q.h * h / w - 1) > 1.2 / Math.min(q.w, q.h)) say('縦横比 ' + [q.w, q.h]);
          const th = q.rows.reduce((s, x) => s + x.px * 1.55 * q.u, 0); if (q.rows.length && (q.ty < q.y + q.h - .5 || q.ty + th > q.H + .5)) say('文字が縦にはみ出す ' + [q.ty, th, q.y + q.h, q.H]); for (const x of q.rows) if (faWide(x.t, x.px * q.u, x.main) > q.tx1 - q.tx0 + 1) say('文字が横にはみ出す ' + x.t);
          if (kind === 'なし' && q.rows.length) say('空の文字');
          // 実際に描いて、写真がそのまま残り、文字が端と写真にかからないこと
          if ((m === 5 ? size > 1 : size === 6) && align === 'c' && !L) { EX.size = String(L); const o = await read(await renderExport(() => { })); if (o.width !== q.W || o.height !== q.H) say('仕上がりの大きさ'); let diff = 0; for (let y = 0; y < h; y += 7) for (let x = 0; x < w * 4; x++) if (o.data[(q.y + y) * q.W * 4 + q.x * 4 + x] !== plain.data[y * w * 4 + x]) diff++; if (diff) say('写真が変わる ' + diff);
            const ink = (x, y) => o.data[(y * q.W + x) * 4] < 200; let e = 0, t = 0; for (let y = q.y + q.h; y < q.H; y++) { if (m && (ink(0, y) || ink(q.W - 1, y))) e++; for (let x = 0; x < q.W; x++) if (ink(x, y)) t++; } for (let x = 0; x < q.W; x++) if (b && (ink(x, q.H - 1) || ink(x, q.y + q.h))) e++; if (e) say('文字が端にかかる ' + e); if (q.rows.length ? !t : t) say('文字の有無 ' + t); }
        } return bad;
      }, w, h, app && exifApp1(app), kind); is(`${n}・${kind}：余白と文字が崩れない（${bad.length} 件）`, !bad.length, bad.slice(0, 6));
    }
    if (part === 'layout2') { eq('エラーが出ない', p.errors, []); await p.close(); continue; }
    // 見本と書き出しが同じ
    const d = await p.ev(async a => { const out = []; await openFile(await pic(900, 600, a, 'v.jpg')); for (const o of [{ bg: 'photo', tone: 'vivid' }, { type: 'square', bg: 'photo', align: 'l' }, { type: 'ratio', ratio: '9:16', bg: 'black' }]) { fa(o); openExport(); await faPreview(); const c = $('#wmPrev'), v = c.getContext('2d').getImageData(0, 0, c.width, c.height); Object.assign(EX, { fmt: 'png', size: '1100', cancel: false }); const e = await read(await renderExport(() => { })); let m = 0, n = 0; if (v.width === e.width && v.height === e.height) for (let i = 0; i < v.data.length; i++) { const x = Math.abs(v.data[i] - e.data[i]); m += x; if (x > 40) n++; } out.push([v.width === e.width, v.height === e.height, m / v.data.length < .6, n / v.data.length < .003, v.data[0] === e.data[0]]); $('#exportDlg').close(); } return out; }, a1); eq('見本と書き出しが同じ', d, Array(3).fill(Array(5).fill(true)));
    eq('写真から取った色', await p.ev(() => { P = clone(DEF); return ['main', 'light', 'dark', 'vivid'].map(k => { const c = hex3(faTones()[k]).map(v => Math.round(v * 255)), near = { main: [168, 84, 44], light: [239, 230, 200], dark: [24, 20, 15], vivid: [168, 84, 44] }[k]; return Math.max(...c.map((v, i) => Math.abs(v - near[i]))) < 14; }); }), [true, true, true, true]);
    eq('エラーが出ない', p.errors, []); await p.close();
  }
  if (want('batch')) {
    const p = await setup(await B.open()), list = Array.from({ length: 20 }, (_, i) => i % 5 === 4 ? null : { ...(i % 2 ? K1 : K5), iso: 100 + i, fnumber: [20 + i, 10], exposure: [1, 100 + i], focal: [i % 2 ? 40 + i : 30 + i, 1], date: `2026:11:${String(i + 1).padStart(2, '0')} 08:00:00` }), size = i => [[300, 200], [200, 300], [240, 240]][i % 3];
    const r = await p.ev(async (apps, sizes) => {
      const say = []; const draw = faDraw; faDraw = (s, q, b) => { say.push({ rows: q.rows.map(x => x.t).join(' / '), W: q.W, H: q.H }); return draw(s, q, b); };
      fa({ items: ['cam', 'film', 'lens', 'focal', 'fnum', 'ss', 'iso', 'date'].map(k => [k, true]), own: { cam: 'Nikon F3', film: 'Tri-X 400' } }); Object.assign(EX, { fmt: 'jpeg', size: '0', meta: 'drop' });
      let zip; const dl = download; download = (b, n) => { zip = [b, n]; }; B.files = []; for (let i = 0; i < 20; i++) B.files.push({ file: await pic(...sizes[i], apps[i], `p${i}.jpg`, i), name: `p${i}.jpg` }); B.mode = 'saved'; B.out = 'zip'; await runBatch(); download = dl;
      const u = new Uint8Array(await zip[0].arrayBuffer()), dv = new DataView(u.buffer), dims = []; let o = 0; while (dv.getUint32(o, true) === 0x04034b50) { const n = dv.getUint32(o + 18, true), k = dv.getUint16(o + 26, true), b = new Blob([u.subarray(o + 30 + k, o + 30 + k + n)]), i = await createImageBitmap(b), info = parse(new Uint8Array(await b.arrayBuffer())); dims.push([i.width, i.height, info]); o += 30 + k + n; }
      function parse(b) { return [...b.subarray(0, 4000)].some((v, i) => v === 0x45 && b[i + 1] === 0x78 && b[i + 2] === 0x69 && b[i + 3] === 0x66); }
      return { say, dims, prog: $('#bProg').textContent, status: B.files.map(f => f.status) };
    }, list.map(x => x && exifApp1(x)), list.map((_, i) => size(i)));
    eq('20 枚を書き出す', [r.say.length, r.dims.length, r.prog, r.status.every(s => s === '完了')], [20, 20, '20 / 20 枚を書き出しました', true]);
    list.forEach((x, i) => { const t = r.say[i].rows.replaceAll(' / ', '  ·  '), w = x ? [x.model, i % 2 ? 'HD PENTAX-D FA 28-105mm F3.5-5.6 ED DC WR' : 'smc PENTAX-DA 18-55mm F3.5-5.6 AL', x.focal[0] + 'mm', 'f/' + x.fnumber[0] / 10, '1/' + x.exposure[1], 'ISO ' + x.iso, `2026.11.${String(i + 1).padStart(2, '0')}`] : ['Nikon F3', 'Tri-X 400']; eq(`${i + 1} 枚目の撮影情報`, t.replace(/\s+/g, ' '), w.join(' · ')); eq(`${i + 1} 枚目の大きさ・EXIF なし`, r.dims[i], [r.say[i].W, r.say[i].H, false]); });
    eq('エラーが出ない', p.errors, []); await p.close();
  }
  if (want('ui')) {
    const p = await setup(await B.open()), old = { name: '前の設定', fmt: 'jpeg', q: 90, size: '2048', px: '', meta: 'keep', suffix: '_web', wm: { style: 'frame', text: 'Me', exif: true, pos: 'br', color: 'white', fcolor: 'black', size: 2, opacity: 85, frame: 4 } };
    await p.ev(o => { localStorage.setItem('imagedit-export', JSON.stringify({ list: [o, { ...o, name: '透かしなし', wm: { ...o.wm, style: 'none' } }], last: null })); localStorage.setItem('imagedit-wm', JSON.stringify(o.wm)); }, old); await p.go('/imagedit/'); await setup(p);
    eq('前の版の設定がそのまま読める', await p.ev(() => [WM.style, WM.fcolor, WM.text, WM.fa.type]), ['frame', 'black', 'Me', 'bottom']);
    await p.ev(async a => { await openFile(await pic(900, 600, a, 'u.jpg')); openExport(); }, a5); await p.click('#epList [data-ep="0"]'); await wait(80);
    eq('前に保存した設定を選べて、消せる', await p.ev(() => [$('#epList [data-ep="0"]').getAttribute('aria-pressed'), $('#epDel').hidden, $('#exSize').textContent, $('#faOpts').hidden, $('#wmFrRow').hidden]), ['true', false, await p.ev(() => { const l = wmLayout(900, 600, wmLines(S.info)); return l.W + ' × ' + l.H; }), true, false]);
    const hit = async sel => { await p.ev(s => $(s).scrollIntoView({ block: 'center' }), sel); await wait(60); await p.click(sel); await wait(80); };
    await hit('#wmStyle [data-v="framea"]'); await hit('[data-fa="type"] [data-v="square"]'); await hit('[data-fa="bg"] [data-v="black"]'); await hit('[data-fa="align"] [data-v="l"]');
    eq('額縁の設定が出る', await p.ev(() => [$('#faOpts').hidden, $('#wmSzRow').hidden, $('#wmExRow').hidden, $('#wmFColRow').hidden, WM.fa.type, WM.fa.bg, WM.fa.align]), [false, true, true, true, 'square', 'black', 'l']);
    await hit('#faItems [data-k="iso"] [data-mv="-1"]'); eq('順番を変える', await p.ev(() => [WM.fa.items.map(x => x[0]).join(), document.activeElement.closest('li').dataset.k]), ['cam,film,lens,focal,fnum,iso,ss,date', 'iso']); await hit('#faItems [data-k="lens"] [data-on]'); eq('項目を外す', await p.ev(() => faParts(S.info).join()), 'PENTAX K-5,40mm,f/4.5,ISO 160,1/1600');
    await hit('#faItems [data-k="film"] input'); await p.send('Input.insertText', { text: 'Velvia 50' }); await wait(80); is('EXIF のある写真で書いたときは、使わないことを伝える', await p.ev(() => /使っていません/.test($('#faManHint').textContent)), 0); await hit('[data-fa="man"] [data-v="all"]'); eq('どの写真でも、にすると載る', await p.ev(() => faParts(S.info)[1]), 'Velvia 50');
    await hit('#exMeta [data-v="drop"]'); eq('消しても残ることを伝える', await p.ev(() => [$('#exMetaNote').hidden, $('#exMetaNote').textContent]), [false, '額縁に書いた文字は、撮影情報をすべて消しても残ります。']);
    await hit('#epAdd'); await p.send('Input.insertText', { text: '額縁' }); await hit('#epSave'); const saved = await p.ev(() => JSON.parse(localStorage.getItem('imagedit-export')).list); eq('額縁の設定を一緒に保存する', [saved[2].name, saved[2].wm.style, saved[2].wm.fa.type, saved[2].wm.fa.own.film, 'fa' in saved[0].wm], ['額縁', 'framea', 'square', 'Velvia 50', false]);
    await hit('[data-fa="type"] [data-v="even"]'); await hit('#epList [data-ep="1"]'); eq('額縁を使わない設定では、額縁の設定は変わらない', await p.ev(() => [WM.style, WM.fa.type]), ['none', 'even']); await p.go('/imagedit/'); await setup(p); await p.ev(async a => { await openFile(await pic(900, 600, a, 'u.jpg')); openExport(); }, a5); await hit('#epList [data-ep="2"]'); eq('開き直しても、保存した額縁に戻せる', await p.ev(() => [WM.style, WM.fa.type, WM.fa.bg, WM.fa.own.film, $('#epList [data-ep="2"]').getAttribute('aria-pressed'), $('#epDel').hidden]), ['framea', 'square', 'black', 'Velvia 50', 'true', false]);
    eq('壊れた設定でも動く', await p.ev(() => { const f = faNorm({ type: 9, m: 'x', items: [['zz', 1], ['iso', 1], 3, ['iso', 0]], own: null, bgc: 'red' }); return [f.type, f.m, f.items.length, f.items[0][0], f.bgc]; }), ['bottom', 5, 8, 'iso', '#e7e1d5']);
    // 見本は、下までスクロールしても見えている
    eq('見本が見えたまま', await p.ev(() => { $('#faSize').scrollIntoView({ block: 'end' }); const r = $('#wmPrev').getBoundingClientRect(), d = $('#exportDlg').getBoundingClientRect(); return r.top >= d.top - 2 && r.bottom < d.bottom && r.height > 60; }), true);
    eq('エラーが出ない', p.errors, []); await p.close();
  }
} catch (e) { ng++; console.log('  NG 最後まで動く', String(e.stack || e).slice(0, 1200)); }
await Promise.race([B.stop(), wait(12000)]);
console.log(`${ok} 件が通り、${ng} 件が違いました`); process.exit(ng ? 1 : 0);
