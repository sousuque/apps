// ネガ変換を画面で確かめる。`node imagedit/tests/negative.browser.mjs [same raw chart holes ui batch old speed]`（部分ごとに分けて同時に動かせる）
process.env.BASE ||= 'ba35ba8';   // ネガ変換を足す前の版（2026-12-28）
const { start, wait, PHOTOS } = await import('./lib.mjs');
const { CHART, FILM, TOOLS } = await import('./negfile.mjs');
const only = process.argv.slice(2), want = n => !only.length || only.includes(n);
let ok = 0, ng = 0;
const is = (name, v, got) => { v ? ok++ : ng++; if (!v || process.env.V) console.log(v ? '  ok' : '  NG', name, v ? '' : JSON.stringify(got)); }, eq = (name, a, b) => is(name, JSON.stringify(a) === JSON.stringify(b), { got: a, want: b });
const B = await start(); setTimeout(() => { console.log('時間切れ'); process.exit(1); }, 170000).unref();
const setup = async (where, o) => { const p = await B.open(where, o); await p.ev(TOOLS, CHART, FILM); await p.ev(() => { window.hash = async b => [...new Uint8Array(await crypto.subtle.digest('SHA-256', await b.arrayBuffer()))].slice(0, 12).map(v => v.toString(16).padStart(2, '0')).join(''); }); return p; };
// 開き直す。前のページが残っているうちに調べ始めないようにする
const move = async (p, u) => { await p.ev(() => { window.__old = 1; }); await p.send('Page.navigate', { url: B.url + u }); await wait(300); for (let i = 0; i < 100 && !await p.ev(() => !window.__old && document.readyState === 'complete' && typeof openFile === 'function').catch(() => false); i++) await wait(100); await p.go(u); await p.ev(TOOLS, CHART, FILM); };
// 前の版と今の版で、同じ補正をかけて書き出し、1 バイトも変わらないか
const LOOKS = {
  'そのまま': {}, '基本': { exposure: .4, contrast: 20, highlights: -40, shadows: 30, whites: 10, blacks: -10, temp: 12, tint: -6, vibrance: 20, saturation: -8 },
  '質感': { texture: 30, clarity: 40, dehaze: 35, sharp: { amount: 60, radius: 1.2, detail: 40, masking: 20 }, nr: { lum: 30, color: 40 } },
  '色と効果': { hsl: { h: [10, 0, 0, 0, 0, -20, 0, 0], s: [0, 30, 0, 0, 0, 0, 0, 0], l: [0, 0, 0, 20, 0, 0, 0, 0] }, grade: { sh: { h: 220, s: 30, l: 0 }, mid: { h: 40, s: 0, l: 0 }, hi: { h: 45, s: 20, l: 5 }, blend: 50, balance: 10 }, vig: { amount: -40, mid: 50, round: 0, feather: 50 }, grain: { amount: 30, size: 25, rough: 50 } },
  '修復とマスク': { spots: [{ x: .4, y: .4, r: .03, sx: .6, sy: .45, mode: 'heal', feather: 40, opacity: 100 }, { x: .3, y: .6, r: .02, sx: .35, sy: .7, pts: [0, 0, .2, .05, .3, 0], mode: 'heal', feather: 40, opacity: 100 }], masks: [{ type: 'radial', name: '円形', amount: 100, invert: false, strokes: [], radc: { cx: .5, cy: .5, rx: .3, ry: .2 }, rad: { feather: 50, ang: 10 }, range: { kind: 'lum', lo: 20, hi: 90, smooth: 20, tol: 30 }, adj: { temp: 10, tint: 0, exposure: .8, contrast: 10, highlights: 0, shadows: 20, whites: 0, blacks: 0, texture: 0, clarity: 20, dehaze: 10, saturation: 20 } }] },
  '切り抜き': { geo: { rot: 1, flipH: true, flipV: false, angle: 3, crop: { x: .1, y: .1, w: .7, h: .7 }, aspect: 'free', portrait: false, persp: { v: 10, h: 0, asp: 0, scale: 100, quad: null } }, exposure: .2 }
};
const shots = async (where, raws, again) => {
  const p = await setup(where), out = await p.ev(async (LOOKS, raws, again) => {
    const out = {}, need = k => !again || again.some(a => a.startsWith(k)), list = raws ? raws.map(([i, n]) => [n, () => photo(i, n)]) : [['PNG', () => neg('color', 'a.png', { holes: true })], ['JPEG', () => neg('color2', 'b.jpg', { jpeg: true, W: 500, H: 820 })]];
    for (const [n, get] of list) {
      if (!need(n + ' ')) continue; await openFile(await get()); if (P.neg) out.off = P.neg.type;
      for (const k in LOOKS) {
        if (raws && !['そのまま', '質感', '修復とマスク'].includes(k) || !need(n + ' ' + k + ' ')) continue;
        P = Object.assign(clone(DEF), clone(LOOKS[k])); syncUI(); fitView(); UI.split = true; doRender(); UI.split = false; doRender();
        const t = POOL.prev, d = new Uint8Array(t.w * t.h * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo(t)); gl.readPixels(0, 0, t.w, t.h, gl.RGBA, gl.UNSIGNED_BYTE, d); out[n + ' ' + k + ' 画面'] = await hash(new Blob([d]));
        for (const [fmt, size] of raws ? [['jpeg', '2048']] : [['png', '0'], ['jpeg', '700'], ['webp', '0']]) { Object.assign(EX, { fmt, size, meta: 'keep', cancel: false }); out[[n, k, fmt, size].join(' ')] = await hash(await renderExport(() => { }, false)); }
      }
      if (!raws) out[n + ' 写真の色'] = await hash(new Blob([colorLut(17).data]));
    } return out;
  }, LOOKS, raws, again);
  eq(where + ' でエラーが出ない', p.errors, []); await p.close(); return out;
};
/* GPU によっては、同じ版でも、わずかな画素が 1 段階だけ揺れる（前の版だけを 8 回描いても、216 万個のうち 33 個が変わった）。
   違ったものだけ、両方の版で描き直し、1 バイトも違わない絵が両方から出るかを見る */
const compare = async raws => {
  const seen = [{}, {}], both = async again => (await Promise.all([shots('/__base/imagedit/', raws, again), shots('/imagedit/', raws, again)])).forEach((o, i) => { for (const k in o) (seen[i][k] ||= new Set()).add(o[k]); });
  await both(); eq('はじめは使わない', [...seen[1].off], ['off']); delete seen[1].off; const keys = Object.keys(seen[0]), bad = () => keys.filter(k => ![...seen[0][k]].some(h => seen[1][k]?.has(h))), first = bad();
  for (let i = 0; i < 6 && bad().length; i++) await both(bad());
  for (const k of keys) is('前の版と同じ：' + k, !bad().includes(k), [[...seen[0][k]], [...seen[1][k]]]); console.log('  見比べた数', keys.length, first.length ? '／描き直して確かめたもの ' + first.join('、') : '');
};
try {
  if (want('same')) await compare(null);
  if (want('raw')) { const L = PHOTOS.map((f, i) => [i, f.split(/[\\/]/).pop()]).filter(x => /\.(pef|cr2)$/i.test(x[1])); if (L.length) await compare(L); else console.log('  実物の RAW なし（PHOTOS で渡す）'); }
  if (want('holes')) { // ポジに写った穴だけを除く。35mm フィルムの実寸の穴（2.8×1.98mm、間隔 4.75mm）に、空の白い絵をはめ込む
    const p = await setup(); await p.ev(() => {
      window.pic = async (W, H, draw) => { const c = new OffscreenCanvas(W, H); draw(c.getContext('2d'), W, H); await openFile(new File([await c.convertToBlob()], Math.random() + '.png', { type: 'image/png', lastModified: 1 })); return negPixels('pos'); };
      window.slide = async (v, holes) => { await pic(v.port ? 600 : 900, v.port ? 900 : 600, (x, W, H) => {
        x.filter = v.blur ? `blur(${v.blur}px)` : 'none'; x.fillStyle = v.light && holes ? '#fff' : '#020202'; x.fillRect(0, 0, W, H); x.translate(W / 2, H / 2); if (v.port) x.rotate(Math.PI / 2); x.rotate((v.deg || 0) * Math.PI / 180); x.scale(900 / v.w, 900 / v.w); x.translate(-18, -(v.y ?? 17.5));
        x.fillStyle = '#0a0a0a'; x.fillRect(-300, 0, 600, 35); for (const [k, y, h] of [['#ebe6d2', 5.5, 15], ['#46603a', 20.5, 9], ['#161a12', 26, 3.5]]) { x.fillStyle = k; for (let f = -2; f < 3; f++) x.fillRect(f * 38, y, 36, h); }
        x.fillStyle = holes ? '#fff' : '#0a0a0a'; for (let n = -30; n < 30; n++) for (const y of [2, 31]) { x.beginPath(); x.roundRect(n * 4.75, y, 2.8, 1.98, .5); x.fill(); } }); return negAuto('pos', null); };
    });
    for (const [name, v] of Object.entries({ '穴が少し': { w: 43 }, '全体': { w: 52 }, '外の光': { w: 60, light: 1 }, '2 コマ': { w: 78 }, '片側だけ': { w: 44, y: 14.5 }, '縦': { w: 52, port: 1 }, '傾き': { w: 56, deg: -4, light: 1 }, 'ぼけ': { w: 52, blur: 4 } })) {
      const [a, b, found] = await p.ev(async v => { const a = await slide(v, true), f = !!negHoles(negPixels('pos')); return [a, await slide(v, false), f]; }, v); is('穴を除く：' + name, found && a.base.every((c, k) => Math.abs(c / b.base[k] - 1) < .03), [a, b, found]); }
    is('範囲を決めたら、自動では除かない', await p.ev(async () => { await slide({ w: 52 }, true); return negAuto('pos', { x: 0, y: 0, w: 1, h: 1 }).base.every(v => v > .97) && negAuto('pos', { x: .2, y: .2, w: .6, h: .6 }).base.every(v => v < .9); }));
    // 穴に似たもの。1200×800 の暗い絵に描き、横と縦で見る
    const bad = await p.ev(async () => { const box = (x, a, y, w, h) => { x.fillStyle = '#fff'; x.fillRect(a, y, w, h); }, row = (x, y) => { for (let i = 0; i < 12; i++) box(x, 30 + i * 98, y, 56, 38); }, out = [];
      const L = { '白い空': x => box(x, 0, 0, 1200, 450), 'ビルの窓': x => { for (let r = 0; r < 10; r++) row(x, 30 + r * 76); }, '横断歩道': x => { for (let i = 0; i < 10; i++) box(x, i * 120, 520, 60, 280); }, '間隔の違う窓': x => [30, 130, 290, 380, 560, 640, 900, 1080].forEach(a => box(x, a, 60, 56, 38)), '大きさの違う窓': x => [40, 70, 30, 60, 90, 45, 75, 35, 65, 50].forEach((l, i) => box(x, 40 + i * 115, 60, l, 38)), '真ん中の 1 列': x => row(x, 380), '明るい壁の窓': x => { x.fillStyle = '#b0a890'; x.fillRect(0, 0, 1200, 800); row(x, 60); } };
      for (const n in L) for (const port of [0, 1]) if (negHoles(await pic(port ? 800 : 1200, port ? 1200 : 800, x => { if (port) { x.translate(800, 0); x.rotate(Math.PI / 2); } x.fillStyle = '#101010'; x.fillRect(0, 0, 1200, 800); L[n](x); }))) out.push(n + port); return out; });
    eq('穴に似たものは除かない', bad, []); eq('ポジの穴でエラーが出ない', p.errors, []); await p.close();
  }
  if (want('chart')) { // 既知の色見本から作った疑似ネガを、元の色に近い状態へ戻す
    const p = await setup(), click = v => `#negType [data-v="${v}"]`;
    const go = (type, o = {}, kind = type.replace('2', '')) => p.ev(async (type, o, kind) => {
      if (o.raw) { await loadSource(negRaw(type, 900, 600, o)); } else await openFile(await neg(type, type + Math.random() + '.png', o));
      const grey = c => { const v = enc(0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2])); return [v, v, v]; }, want = FILM[type].mono ? CHART.map(grey) : CHART;
      const before = score(await patches(), want); $(`#negType [data-v="${kind}"]`).click(); await frames();
      return { before, ...score(await patches(), want), base: P.neg.base, warn: $('#negBaseNow').textContent };
    }, type, o, kind);
    for (const [name, type, o, all, gray] of [['カラーネガ', 'color', {}, 5, 5], ['カラーネガ（穴つき）', 'color', { holes: true }, 5, 5], ['カラーネガ（別のフィルム）', 'color2', { holes: true }, 5, 5], ['カラーネガ（ふちなし・縦）', 'color', { holder: false, W: 600, H: 900 }, 5, 5], ['カラーネガ（RAW）', 'color', { raw: 1, holes: true }, 5, 5], ['白黒ネガ', 'bw', { holes: true }, 5, 1], ['白黒ネガ（RAW）', 'bw', { raw: 1 }, 5, 1], ['ポジ', 'pos', {}, 6, 3], ['ポジ（穴つき）', 'pos', { holes: true }, 6, 3]]) {
      const r = await go(type, o); console.log('  ' + name.padEnd(18), `ΔE 変換前 ${r.before.all} → 平均 ${r.all}・最大 ${r.worst}・色だけ ${r.ab}・灰色の色み ${r.gray}`);
      is(name + ' が元の色に近い', r.all < all && r.gray < gray, r);
      if (type !== 'pos' && !o.raw) is(name + ' の地の色', r.base.every((v, k) => Math.abs(v / FILM[type].base[k] - 1) < .04), [r.base, FILM[type].base]);
    }
    // フィルムの性質が正確に分かっていれば、計算だけではどこまで戻るか（計算そのものの正しさ）
    for (const raw of [false, true]) { const exact = await p.ev(async raw => {
      if (raw) await loadSource(negRaw('color')); else await openFile(await neg('color', 'x.png')); const F = FILM.color; const at = L => F.g.map(g => +(g * (L + F.toe)).toFixed(5));
      const lo = -1.5, hi = Math.log10(.85); P.neg = { ...P.neg, type: 'color', base: raw ? F.base.map((v, k) => v * [.42, .95, .75][k]) : F.base, pick: true, cam: negCam('color'), lo: at(lo), hi: at(hi) };
      // 端から端までの幅を、場面の幅と同じにする（傾きの平均が 0.6 でない分を、コントラストで直す）
      const span = (at(hi)[0] - at(lo)[0] + at(hi)[1] - at(lo)[1] + at(hi)[2] - at(lo)[2]) / 3 / .6; P.neg.con = 100 * Math.log2((hi - lo) / span); const mid = Math.log10(.18), k = 2 ** (P.neg.con / 100); P.neg.exp = (hi - (mid + k * (hi - mid))) / .30103; return score(await patches());
    }, raw);
    console.log('  フィルムの性質が分かっているとき', raw ? 'RAW' : '8 ビット', JSON.stringify(exact)); is('計算そのものは、ほぼ元の色に戻る', exact.all < (raw ? 1.5 : 2.5), exact); }
    // 露出を変えて撮ったコマも、自動で同じくらいに戻る
    for (const ev of [-1, 1.5]) { const r = await go('color', { ev, holes: true }); is(`露出 ${ev} 段のコマ`, r.ab < 5 && r.gray < 6, r); }
    // ごく一部の極端な点に引きずられない
    const dust = await p.ev(async () => {
      const f = await neg('color', 'd.png'), b = await createImageBitmap(f), c = new OffscreenCanvas(b.width, b.height), x = c.getContext('2d'); x.drawImage(b, 0, 0); x.fillStyle = '#000'; for (let i = 0; i < 40; i++) x.fillRect(130 + (i * 97) % 620, 100 + (i * 61) % 400, 3, 3); x.fillStyle = '#fff'; for (let i = 0; i < 20; i++) x.fillRect(140 + (i * 71) % 620, 110 + (i * 43) % 400, 3, 3);
      const run = async f => { await openFile(f); $('#negType [data-v="color"]').click(); return P.neg.hi; }; return [await run(f), await run(new File([await c.convertToBlob()], 'e.png', { type: 'image/png' }))];
    }); is('黒と白のごみに引きずられない', dust[0].every((v, k) => Math.abs(v - dust[1][k]) < .04), dust);
    // だいだい色の地で、RAW の青が欠けないこと（sRGB に直してからだと、負になって切れる）
    const clip = await p.ev(async () => { const s = negRaw('color'); await loadSource(s); const read = t => { const d = new Float32Array(4), [x, y, w, h] = cell(12, S.W, S.H); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo(t)); gl.readPixels(Math.round((x + w / 2) * S.sP), Math.round((y + h / 2) * S.sP), 1, 1, gl.RGBA, gl.FLOAT, d); return [...d.slice(0, 3)]; }; return { cam: read(negProxy('color')), rgb: read(S.lin) }; });
    console.log('  青い色票（RAW）カメラの色のまま', clip.cam.map(v => v.toFixed(4)).join(' '), '／ sRGB に直すと', clip.rgb.map(v => v.toFixed(4)).join(' ')); is('カメラの色のままなら、どの色も残る', Math.min(...clip.cam) > .001, clip);
    eq('エラーが出ない', p.errors, []); await p.close();
  }
  if (want('ui')) {
    const p = await setup(), N = () => p.ev(() => clone(P.neg)), H = () => p.ev(() => hist.slice(0, hi + 1).map(h => h.label));
    const hit = async sel => { await p.ev(s => $(s).scrollIntoView({ block: 'center' }), sel); await wait(80); await p.click(sel); await wait(120); };
    await p.ev(async () => { localStorage.removeItem('imagedit-neg'); await openFile(await neg('color', 'ui.png', { holes: true })); }); await wait(300);
    await hit('#acc-neg .grp'); await wait(600); await hit('#negType [data-v="color"]'); const n0 = await N();
    is('種類を選ぶと、自動で変換する', n0.type === 'color' && n0.base && n0.hi && !n0.pick, n0); eq('履歴', await H(), ['読み込み', 'ネガ変換 カラーネガ']);
    // 地の色を押す。その間はフィルムのまま、切り抜く前の全体を見せる
    await p.ev(() => { P.geo.crop = { x: .2, y: .2, w: .5, h: .5 }; commit('切り抜き'); fitView(); }); await hit('#negPick');
    is('押している間は、切り抜く前の全体を見せる', await p.ev(() => S.oi.w === S.W && S.oi.h === S.H && S.proxy === S.lin), await p.ev(() => [S.oi.w, S.oi.h]));
    await p.click(...await p.ev(() => at(.5, .95))); await wait(200); const n1 = await N();
    is('押した所を地の色にする', n1.pick && n1.base.every((v, k) => Math.abs(v / FILM.color.base[k] - 1) < .03), n1.base); is('終わると、変換した絵と切り抜きに戻る', await p.ev(() => !UI.negTool && S.oi.w < S.W && S.proxy === S.conv));
    await hit('#negPick'); await p.click(...await p.ev(() => at(.005, .5))); await wait(150); is('黒い所は、地の色にしない', JSON.stringify((await N()).base) === JSON.stringify(n1.base) && await p.ev(() => UI.negTool === 'base')); await p.key('Escape'); is('Esc でやめる', await p.ev(() => !UI.negTool && UI.mode === 'edit' && $('#ov').hasAttribute('hidden')));
    // 範囲を囲む
    await hit('#negArea'); const [a, b] = await p.ev(() => [at(.12, .14), at(.9, .86)]); await p.drag(a, b); await wait(200); const n2 = await N();
    is('囲んだ範囲', n2.area && Math.abs(n2.area.x - .12) < .02 && Math.abs(n2.area.h - .72) < .03, n2.area); is('手で押した地の色は残る', JSON.stringify(n2.base) === JSON.stringify(n1.base));
    await p.ev(() => { rotate(1); commit('回転'); }); await hit('#negArea'); const box = await p.ev(() => { const m = $('#ov .frame').getBBox(), r = $('#cv').getBoundingClientRect(), o = [toScreen(srcMap(), 0, 0), toScreen(srcMap(), S.W, S.H)]; return [m.width / Math.abs(o[0][0] - o[1][0]), m.height / Math.abs(o[0][1] - o[1][1])]; }); is('90° 回しても、同じ所を囲んでいる', Math.abs(box[0] - n2.area.h) < .02 && Math.abs(box[1] - n2.area.w) < .02, [box, n2.area]); await p.key('Escape'); await p.key('Ctrl+Z');
    // 手での調整と、取り消し・やり直し
    const seen = () => p.ev(async () => { await frames(3); const t = POOL.prev, d = new Uint8Array(4); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo(t)); gl.readPixels(t.w >> 1, t.h >> 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, d); return [...d.slice(0, 3)]; }), was = await seen();
    const set = async (k, v) => { await p.fill(`.sl[data-p="neg.${k}"] .num`, v); await wait(80); return seen(); };
    const red = await set('r', 60); is('赤の濃さで、赤だけが増える', red[0] > was[0] + 8 && Math.abs(red[1] - was[1]) < 14, [was, red]); const ex = await set('exp', -1); is('露光量', ex[1] < red[1] - 8, [red, ex]); for (const [k, v] of [['con', 20], ['g', 5], ['b', -5], ['temp', 10], ['tint', -4]]) await set(k, v); const end = await seen(), full = await N();
    for (let i = 0; i < 7; i++) await p.key('Ctrl+Z'); eq('取り消しで、調整の前に戻る', [await seen(), (await N()).r], [was, 0]); for (let i = 0; i < 7; i++) await p.key('Ctrl+Shift+Z'); eq('やり直しで、もう一度かかる', [await seen(), await N()], [end, full]);
    const all = (await H()).length; for (let i = 1; i < all; i++) await p.key('Ctrl+Z'); eq('はじめまで取り消すと、使わない', (await N()).type, 'off'); is('はじめまで取り消すと、フィルムのまま', await p.ev(async () => { await frames(3); return S.proxy === S.lin; })); for (let i = 1; i < all; i++) await p.key('Ctrl+Shift+Z'); eq('最後までやり直す', [await seen(), await N()], [end, full]);
    // 見比べる・修復
    await hit('#negCmp'); is('変換前と見比べる', await p.ev(async () => { await frames(3); const px = t => { const d = new Uint8Array(4); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo(t)); gl.readPixels(t.w >> 1, t.h >> 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, d); return d; }; const a = px(POOL.prevB), b = px(POOL.prev); return UI.split && Math.abs(a[2] - b[2]) > 25; })); await hit('#negCmp');
    await hit('#negHeal'); await p.click(...await p.ev(() => at(.45, .45))); await wait(250); const heal = await p.ev(() => ({ mode: UI.mode, n: P.spots.length })); eq('修復の道具が使える', heal, { mode: 'heal', n: 1 }); await hit('#healDone');
    // 自動補正・スポイト・マスクも、変換したあとの写真に効く
    is('基本補正の自動が効く', await p.ev(async () => { const n = JSON.stringify(P.neg); $('#autoBtn').click(); await frames(); return JSON.stringify(P.neg) === n && hist[hi].label === '自動補正'; }));
    // フィルム名を付けて保存。別の写真にかけても、その写真の範囲は変えない
    await hit('#negName'); await p.type('テスト 400'); await hit('#negSave'); await p.ev(async () => { await saveNow(); await openFile(await neg('color', 'ui2.png', {})); P.neg.area = { x: .1, y: .1, w: .8, h: .8 }; syncUI(); }); await hit('#negFilms [data-i="0"]'); const n3 = await N();
    eq('保存したフィルムをかける', [n3.type, n3.base, n3.hi, n3.r, n3.area], ['color', full.base, full.hi, 60, { x: .1, y: .1, w: .8, h: .8 }]); eq('履歴にフィルム名', (await H()).pop(), 'フィルム テスト 400');
    // 設定のコピー。変換していない写真の設定は、ネガ変換を外さない
    is('設定のコピーで、ネガ変換も貼り付く', await p.ev(async () => { copySettings(); await openFile(await neg('color', 'ui3.png')); pasteSettings(); return P.neg.type === 'color' && P.neg.r === 60; })); is('変換していない写真の設定を貼っても、外れない', await p.ev(async () => { const keep = clone(P); P = clone(DEF); P.exposure = .5; copySettings(); P = keep; pasteSettings(); return P.neg.type === 'color' && P.exposure === .5; }));
    // RAW で決めた値を JPEG に付けたら、測り直す
    is('カメラの違う設定は、この写真から求め直す', await p.ev(async () => { P.neg = { ...P.neg, cam: 'raw PENTAX K-1 Mark II', base: [.25, .2, .08], r: 0, exp: 0, con: 0, g: 0, b: 0, temp: 0, tint: 0 }; P.exposure = 0; const r = score(await patches()); return r.all < 6 && P.neg.base[0] === .25; }));
    is('使わないにすると、はじめの値に戻る', await p.ev(async () => { $('#negType [data-v="off"]').click(); await frames(); return JSON.stringify(P.neg) === JSON.stringify(DEF.neg) && S.proxy === S.lin; }));
    is('地の色を選ぶ途中で取り消しても、道具が残らない', await p.ev(async () => { $('#negType [data-v="color"]').click(); $('#negPick').click(); undo(); await frames(); return !UI.negTool && P.neg.type === 'off' && $('#ov').hasAttribute('hidden'); }));
    is('途中で書き出しを開いても、道具が残らない', await p.ev(async () => { redo(); $('#negArea').click(); openExport(); const r = !UI.negTool; $('#exportDlg').close(); return r; }));
    // スマホの幅
    await p.ev(async () => { await openFile(await neg('color', 'ui.png', { holes: true })); }); await wait(200); eq('開き直しても、続きから', (await N()).r, 60);
    eq('エラーが出ない', p.errors, []); await p.close();
    const q = await setup(undefined, { width: 390, height: 844 }); await q.touchOn(); await q.ev(async () => { await openFile(await neg('color', 'm.png', { holes: true })); $('#acc-neg .grp').click(); $('#negType [data-v="color"]').click(); $('#negPick').click(); scrollTo(0, 0); await new Promise(r => setTimeout(r, 700)); });
    await q.tap(await q.ev(() => at(.5, .95))); await wait(200); is('指で地の色を押す', (await q.ev(() => P.neg.pick)) === true); await q.ev(() => { $('#negArea').click(); scrollTo(0, 0); }); await wait(200); await q.slide(...await q.ev(() => [at(.15, .15), at(.85, .85)])); await wait(200); is('指で範囲を囲む', await q.ev(() => P.neg.area && Math.abs(P.neg.area.w - .7) < .06), await q.ev(() => P.neg.area));
    is('横にはみ出さない', await q.ev(() => document.documentElement.scrollWidth <= 390), await q.ev(() => document.documentElement.scrollWidth)); eq('スマホでエラーが出ない', q.errors, []); await q.close();
  }
  if (want('batch')) { // 1 枚の設定をほかの 10 枚に付けて、まとめて書き出す
    const p = await setup(), r = await p.ev(async () => {
      const file = i => neg(i === 7 ? 'color' : 'color', `koma${i}.png`, { ev: [0, .5, -.5, 1, -1, .3, -.3, .8, -.8, 0][i], holes: i % 2 === 0, W: i % 3 ? 900 : 600, H: i % 3 ? 600 : 900 }), files = []; for (let i = 0; i < 10; i++) files.push(await file(i));
      // 3 枚目は、前に補正してある
      await openFile(files[3]); P.exposure = .35; commit('露光量'); P.geo.crop = { x: .1, y: .1, w: .8, h: .8 }; commit('切り抜き'); await saveNow();
      await openFile(await neg('color', 'first.png', { holes: true })); $('#negType [data-v="color"]').click(); P.neg.con = 8; commit('コントラスト'); const mine = clone(P.neg);
      const give = async each => { $('#negOthers').click(); NB.files = files.map(f => ({ file: f, name: f.name })); NB.each = each; negDlgUI(); await negGive(); return { status: NB.files.map(f => f.status), prog: $('#nProg').textContent }; };
      const out = async () => { let zip; const dl = download; download = (b, n) => { zip = [b, n]; }; $('#nBatch').click(); const mode = B.mode; Object.assign(EX, { fmt: 'png', size: '0', meta: 'drop' }); B.out = 'zip'; await runBatch(); download = dl; $('#batchDlg').close(); const u = new Uint8Array(await zip[0].arrayBuffer()), dv = new DataView(u.buffer), L = []; let o = 0; while (dv.getUint32(o, true) === 0x04034b50) { const n = dv.getUint32(o + 18, true), k = dv.getUint16(o + 26, true); L.push(new Blob([u.subarray(o + 30 + k, o + 30 + k + n)])); o += 30 + k + n; } return { mode, L, prog: $('#bProg').textContent }; };
      const same = await give(false), z = await out(), rec3 = await idbGet('edits', fileKey(files[3])), rec5 = await idbGet('edits', fileKey(files[5]));
      // まとめて書き出したものが、1 枚ずつ開いて書き出したものと同じか
      const equal = [], scores = []; for (const i of [0, 3, 5, 9]) { await openFile(files[i]); Object.assign(EX, { fmt: 'png', size: '0', meta: 'drop', cancel: false }); equal.push(await hash(await renderExport(() => { }, true)) === await hash(z.L[i])); if (i !== 3) scores.push(score(await patches())); }
      const opened = { type: P.neg.type, con: P.neg.con, hist: hist.map(h => h.label) }; goHistory(0); const undone = P.neg.type; goHistory(1);
      await openFile(await neg('color', 'first.png', { holes: true })); const light = async L => { const v = []; for (const i of [1, 4, 8]) { const b = await createImageBitmap(L[i]), d = pixels(b), [x, y, w, h] = cell(19, b.width, b.height), j = (Math.floor(y + h / 2) * b.width + Math.floor(x + w / 2)) * 4; v.push(d[j + 1]); } return v; };
      const each = await give(true), z2 = await out(), back = clone(P.neg);
      // 「今の写真と同じ設定」でも付く
      openBatch(); B.files = files.slice(0, 2).map(f => ({ file: f, name: f.name })); B.mode = 'current'; let one; const dl = download; download = b => { one = b; }; await runBatch(); download = dl; $('#batchDlg').close();
      return { same, mode: z.mode, n: z.L.length, prog: z.prog, equal, scores, opened, undone, mine, back, rec3: rec3.hist.map(h => h.label), p3: rec3.hist[rec3.hi].p.exposure, crop3: rec3.hist[rec3.hi].p.geo.crop.w, neg5: rec5.hist[rec5.hi].p.neg, lightSame: await light(z.L), lightEach: await light(z2.L), each: each.prog, one: one.size > 1000 };
    });
    eq('10 枚に付ける', [r.same.status.every(s => s === '付けました'), r.same.prog], [true, '10 / 10 枚に付けました。写真を開くと、続きから直せます。']); eq('保存済みの補正で、10 枚を書き出す', [r.mode, r.n, r.prog], ['saved', 10, '10 / 10 枚を書き出しました']);
    eq('1 枚ずつ書き出したものと同じ', r.equal, [true, true, true, true]); is('色が元に近い', r.scores.every(s => s.ab < 6), r.scores); eq('値は 1 枚目と同じ', r.neg5, { ...r.mine, each: false }); eq('前の補正を残す', [r.rec3, r.p3, r.crop3], [['読み込み', '露光量', '切り抜き', 'ネガ変換を付ける'], .35, .8]);
    eq('付けた写真を開く', r.opened, { type: 'color', con: 8, hist: ['読み込み', 'ネガ変換を付ける'] }); eq('付けたものも取り消せる', r.undone, 'off'); eq('書き出しのあと、開いていた写真に戻る', r.back, r.mine);
    const spread = a => Math.max(...a) - Math.min(...a); is('コマごとに合わせると、明るさがそろう', spread(r.lightSame) > 40 && spread(r.lightEach) < 15, [r.lightSame, r.lightEach]); is('今の写真と同じ設定でも書き出せる', r.one); console.log('  明るい灰色：同じ', r.lightSame.join(' '), '／コマごと', r.lightEach.join(' ')); eq('エラーが出ない', p.errors, []); await p.close();
  }
  if (want('old')) { // 前の版で作った作品・プリセット・コピーした設定が、そのまま開ける
    const p = await setup('/__base/imagedit/'), made = await p.ev(async () => { await openFile(await neg('color2', 'old.png')); P.exposure = .5; commit('露光量'); P.clarity = 30; P.vig.amount = -20; commit('明瞭度'); savePresets([{ name: '前の設定', p: pick(P, SET_KEYS) }]); copySettings(); await saveNow(); Object.assign(EX, { fmt: 'png', size: '0', cancel: false }); return hash(await renderExport(() => { }, false)); });
    await move(p, '/imagedit/'); const now = await p.ev(async () => { window.hash = async b => [...new Uint8Array(await crypto.subtle.digest('SHA-256', await b.arrayBuffer()))].slice(0, 12).map(v => v.toString(16).padStart(2, '0')).join(''); await openFile(await neg('color2', 'old.png')); Object.assign(EX, { fmt: 'png', size: '0', cancel: false }); const h = await hash(await renderExport(() => { }, false)), L = hist.map(x => x.label), type = P.neg.type; goHistory(0); goHistory(2); $('#negType [data-v="color"]').click(); presetApply(loadPresets()[0].p, 'x'); const a = P.neg.type; pasteSettings(); return { h, L, type, a, b: P.neg.type, e: P.exposure, list: $$('#presetUser [data-i]').length }; });
    eq('前の版の作品が、同じ絵で開く', [now.h, now.L, now.type], [made, ['読み込み', '露光量', '明瞭度'], 'off']); eq('前のプリセットと設定を使っても、変換は外れない', [now.a, now.b, now.e], ['color', 'color', .5]); eq('保存したプリセットがあっても、最後まで動く', [now.list, p.errors], [1, []]);
    // 新しい版で付けたあと、前の版で開いても壊れない
    await p.ev(async () => { savePresets([]); await saveNow(); }); await move(p, '/__base/imagedit/'); is('前の版で開いても壊れない', await p.ev(async () => { await openFile(await neg('color2', 'old.png')); return P.exposure === .5 && !!(await renderExport(() => { }, false)); })); eq('エラーが出ない', p.errors, []); await p.close();
  }
  if (want('speed')) { // 2,400 万画素でも、調整中に画面が固まらない
    const p = await setup(), r = await p.ev(async () => {
      const f = await neg('color', 'big.jpg', { W: 6000, H: 4000, holes: true, jpeg: true }); await openFile(f); await frames(4); const g = gl.getExtension('WEBGL_debug_renderer_info'), t0 = performance.now(); $('#negType [data-v="color"]').click(); await frames(3); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); const first = performance.now() - t0;
      // スライダーを 60 回動かして、画面が次に動くまでの時間を測る
      const drag = async k => { const el = $(`.sl[data-p="${k}"] input`), gap = []; let last = 0; await frames(3); for (let i = 0; i < 60; i++) { el.value = +el.min + (el.max - el.min) * (.3 + .4 * i / 60); el.dispatchEvent(new Event('input')); const t = await new Promise(r => requestAnimationFrame(r)); if (last) gap.push(t - last); last = t; } gap.sort((a, b) => a - b); return { mid: Math.round(gap[30]), worst: Math.round(gap[gap.length - 1]) }; };
      const out = { gpu: g && gl.getParameter(g.UNMASKED_RENDERER_WEBGL), size: S.W + '×' + S.H, first: Math.round(first), neg: await drag('neg.exp'), wb: await drag('neg.temp'), before: await drag('exposure') };
      // 動かしている間は半分の細かさ、手を止めたら元の細かさに戻る。画面と書き出しは同じ計算なので、色も同じ
      P.exposure = 0; $('.sl[data-p="neg.exp"] input').value = .3; $('.sl[data-p="neg.exp"] input').dispatchEvent(new Event('input')); await frames(2); out.draft = POOL.prev.w; await new Promise(r => setTimeout(r, 500)); await frames(2); out.rest = [POOL.prev.w, S.lin.w];
      const mid = async () => { const t = POOL.prev, d = new Uint8Array(4), L = []; for (const i of [0, 7, 13, 17, 19, 22]) { const [x, y, w, h] = cell(i, S.W, S.H); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo(t)); gl.readPixels(Math.round((x + w / 2) * S.sP), Math.round((y + h / 2) * S.sP), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, d); L.push([...d.slice(0, 3)]); } return L; }, seen = await mid(), all = await patches(2048); out.gap = Math.max(...[0, 7, 13, 17, 19, 22].flatMap((c, i) => seen[i].map((v, k) => Math.abs(v - all[c][k]))));
      P.clarity = 30; P.highlights = -30; P.texture = 20; requestRender(); await frames(3); out.heavy = await drag('neg.exp'); P.clarity = P.highlights = P.texture = 0;
      zoomAt(1, cv.width / 2, cv.height / 2); await frames(4); out.zoom = await drag('neg.con'); const t1 = performance.now(); Object.assign(EX, { fmt: 'jpeg', size: '0', cancel: false }); const b = await renderExport(() => { }, false); out.export = Math.round(performance.now() - t1); out.bytes = b.size; return out;
    });
    console.log('  ', JSON.stringify(r)); is('調整中のいちばん長い間が 0.2 秒より短い', Math.max(r.neg.worst, r.wb.worst, r.zoom.worst, r.heavy.worst) < 200, r); eq('手を止めたら、元の細かさに戻る', [r.draft * 2, r.rest[0]], [r.rest[1], r.rest[1]]); is('画面と書き出しの色が同じ', r.gap <= 2.5, r.gap); is('はじめて変換するときも 1.5 秒より短い', r.first < 1500, r.first); eq('エラーが出ない', p.errors, []); await p.close();
  }
} catch (e) { ng++; console.log('  NG 途中で止まった', e.message || e); }
await B.stop(); console.log(`${only.join(' ')}: ${ok} 件中 ${ng ? ng + ' 件が失敗（ほか ' + ok + ' 件は成功）' : 'すべて成功'}`); process.exit(ng ? 1 : 0);
