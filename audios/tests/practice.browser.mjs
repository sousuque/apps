// 「練習」を本物の Chrome で確かめる。追加のパッケージは使わない（土台は wavision/tests/lib.mjs）。
// 使い方: node audios/tests/practice.browser.mjs [play|data|ui|long|shots …]　何も付けなければ全部
// play と long は実際の時間で鳴らすので、ほかの重い処理と同時に動かさない。OLD_AUDIOS に前の版で作った .audios（2 秒の素材・マーカー・クリップが 1 つずつ、名前は「前の版の作品」）を渡すと、それも開く
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { start, report, wait } from '../../wavision/tests/lib.mjs';
const OUT = path.join(os.tmpdir(), 'audios-test'); fs.mkdirSync(OUT, { recursive: true });
const R = report();

/* 作品を作り、fn(i, 秒, 左右) の波形を素材にする */
const ready = async (B, o) => { const p = await B.open('/audios/', o); await p.until(() => typeof PR === 'object' && !$('#home').hidden && !!Store.root); await p.ev(() => { pref('tour', 1); }); return p; };
const load = (p, src, sec, ch = 2, sr = 48000) => p.ev(async (src, sec, ch, sr) => {
  if (!P) await newProject(); P.sr = sr; const f = eval(src), n = Math.round(sec * sr), c = Array.from({ length: ch }, (_, k) => { const x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = f(i / sr, k, i); return x; });
  const id = addSrc(c), nf = { id: uid(), name: '録音', ch, pieces: [{ s: id, o: 0, n }], fx: [], markers: [] }; S.files.push(nf); U.file = nf.id; commit('読み込み'); return nf.id;
}, src, sec, ch, sr);
const SINE = '(t => .5 * Math.sin(2 * Math.PI * 440 * t))';
/* 書き出した WAV（32bit）を読む */
const wavOf = p => p.ev(async () => { const m = __made.pop(), b = await m.blob.arrayBuffer(), d = new DataView(b); window.__x = new Float32Array(b.slice(58)); window.__c = d.getUint16(22, true); return { name: m.name, n: __x.length / __c, sr: d.getUint32(24, true) }; });
const FREQ = `window.__freq = (x, a, b, sr) => { let c = 0, p = -1, q = -1; for (let i = a + 1; i < b; i++) if (x[i - 1] < 0 && x[i] >= 0) { const t = i - 1 + x[i - 1] / (x[i - 1] - x[i]); if (p < 0) p = t; q = t; c++; } return (c - 1) / (q - p) * sr; }`;
const exportPrac = async (p, o, range = 'all') => { await p.ev((o, range) => { pref('pexport', { fmt: 'wav', opt: { wav: '32' } }); Object.assign(pset(), PSET, o, { sel: pset().sel }); refresh(); pracExport(); if (range === 'all') [...document.querySelectorAll('#dlg [data-o=range]')].find(b => b.dataset.v === 'all').click(); $('#dlg form').requestSubmit(); }, o, range); await p.until(() => __made.length > 0); return wavOf(p); };
/* いま出ている音を、実際の AudioWorklet の出力から録る */
const tap = p => p.ev(() => { const n = new AudioWorkletNode(PL.ctx, 'audios-recorder', { numberOfInputs: 1, numberOfOutputs: 1 }), g = PL.ctx.createGain(); g.gain.value = 0; window.__tap = []; n.port.onmessage = e => __tap.push(e.data.d[0]); PR.node.connect(n); n.connect(g); g.connect(PL.ctx.destination); window.__tapn = n; });
const taken = p => p.ev(() => { const z = new Float32Array(__tap.length * 2048); __tap.forEach((x, i) => z.set(x, i * 2048)); window.__y = z; PR.node.disconnect(__tapn); return z.length; });

const T = {
  async play(B) {
    const p = await ready(B); await p.ev(FREQ); await load(p, SINE, 12); await p.ev(() => setMode('prac'));
    let w = await exportPrac(p, { speed: 50 }); const f = await p.ev(() => { const y = new Float32Array(__x.length / 2); for (let i = 0; i < y.length; i++) y[i] = __x[i * 2]; return __freq(y, 48000, y.length - 48000, 48000); });
    R.near('440Hz を 50% で書き出したときの高さ（セント）', 1200 * Math.log2(f / 440), 0, 3); R.eq('50% の長さ', w.n, 24 * 48000);
    w = await exportPrac(p, { semi: 1 }); const g = await p.ev(() => { const y = new Float32Array(__x.length / 2); for (let i = 0; i < y.length; i++) y[i] = __x[i * 2]; return __freq(y, 48000, y.length - 48000, 48000); });
    R.near('半音上げたときの高さ（セント）', 1200 * Math.log2(g / 440), 100, 3); R.eq('半音上げても長さは同じ', w.n, 12 * 48000);
    /* 圧縮する形式と、レートの変換（44.1kHz → OGG は 48kHz） */
    await p.ev(() => closeProject()); await load(p, SINE, 3, 1, 44100); await p.ev(() => setMode('prac')); for (const fmt of ['ogg', 'mp3', 'flac', 'aac']) { await p.ev(fmt => { pref('pexport', { fmt, opt: {} }); Object.assign(pset(), PSET, { speed: 75, cent: 30 }); refresh(); pracExport(); $('#dlg form').requestSubmit(); }, fmt); await p.until(() => __made.length > 0); const d = await p.ev(async () => { const m = __made.pop(), r = await decode(new File([m.blob], m.name)); return { t: r.chs[0].length / r.sr, f: __freq(r.chs[0], r.sr * .5, r.sr * 3, r.sr), sr: r.sr }; }); R.near(`${fmt} の長さ（秒）`, d.t, 4, .08); R.near(`${fmt} の高さ（セント、${d.sr}Hz）`, 1200 * Math.log2(d.f / 440), 30, 3); }
    await p.ev(() => closeProject()); await load(p, SINE, 12); await p.ev(() => setMode('prac'));
    /* 実際に鳴らす。0.5 秒の区間を、画面をときどき固まらせながらくり返す */
    await p.ev(() => { Object.assign(pset(), PSET, { speed: 50 }); const v = vw(); v.sel = [48000, 72037]; v.cur = 48000; saveSel(); }); await p.ev(() => PR.play()); await tap(p); await p.until(() => PR.got);
    for (let i = 0; i < 5; i++) { await wait(500); await p.ev(() => { const t = performance.now() + 700; while (performance.now() < t); }); } await wait(500);
    const st = await p.ev(() => ({ done: PR.done, pos: PL.where(), on: PL.on })); await taken(p); await p.ev(() => PL.stop());
    const q = await p.ev(() => { const x = __y; let a = 0; while (Math.abs(x[a]) < .3) a++; a += 4800; const b = x.length - 2048; let lo = 9, d2 = 0; for (let i = a; i < b; i += 240) { let m = 0; for (let k = 0; k < 240; k++) { m = Math.max(m, Math.abs(x[i + k])); d2 = Math.max(d2, Math.abs(x[i + k + 1] - 2 * x[i + k] + x[i + k - 1])); } lo = Math.min(lo, m); } return { f: __freq(x, a, a + 38000, 48000), gaps: (() => { let n = 0, z = 0; for (let i = a; i < b; i++) { if (x[i] === 0) { if (++z === 64) n++; } else z = 0; } return n; })(), jump: d2 / (.5 * (2 * Math.PI * 440 / 48000) ** 2), sec: (b - a) / 48000 }; });
    R.near('鳴っている音の高さ（セント）', 1200 * Math.log2(q.f / 440), 0, 3); R.eq('画面が 0.7 秒ずつ固まっても、音は途切れない', q.gaps, 0); R.is('つなぎ目で雑音が出ない（定常部との比。切っただけなら 500 倍ほど）', q.jump < 1.3, q.jump.toFixed(3) + `、${q.sec.toFixed(1)} 秒、${st.done} 回`); R.is('くり返している', st.done >= 3 && st.pos >= 47000 && st.pos <= 72100, JSON.stringify(st));
    /* 少しずつ速く、拍の合図 */
    await p.ev(() => { Object.assign(pset(), PSET, { ramp: true, from: 100, speed: 100, to: 130, step: 10, every: 2 }); const v = vw(); v.sel = [48000, 48000 + 7200]; v.cur = 48000; saveSel(); window.__at = 0; const m = PR.msg; PR.msg = d => { m.call(PR, d); if (!__at && pset().speed === 130) window.__at = PR.done; }; PR.play(); }); await p.until(() => pset().speed === 130); const n = await p.ev(() => __at); R.is('2 回ごとに 10% ずつ、130% まで上がる', n >= 6 && n <= 8, n); R.eq('画面の速さも変わる', await p.ev(() => $('#dkV').value), '130%'); await wait(700); R.eq('目標で止まる', await p.ev(() => { const s = pset().speed; PL.stop(); return s; }), 130);
    await p.ev(() => { Object.assign(pset(), PSET, { gap: 'count', beats: 3, bpm: 240, first: true }); vw().cur = 48000; saveSel(); PR.play(); }); await p.until(() => PR.wait && PR.beat === 2); R.is('カウントを画面に出す', /カウント [23]/.test(await p.ev(() => { nowT = 0; pnow(); return $('#pnow').textContent; }))); await p.until(() => PR.done >= 1); await p.ev(() => PL.stop());
    /* くり返しを切ると、区間の終わりで止まる */
    await p.ev(() => { Object.assign(pset(), PSET, { loop: false }); saveSel(); PR.play(); }); await p.until(() => !PL.on); R.eq('くり返しを切ると、1 回で止まって始点に戻る', await p.ev(() => vw().cur), 48000);
    R.eq('エラーなし', p.errors, []); await p.close();
  },
  async data(B) {
    const p = await ready(B); await load(p, '((t, c, i) => .3 * Math.sin(2 * Math.PI * (c ? 330 : 220) * t) + ((i * 7919 % 1000) / 1000 - .5) * .1)', 6);
    const normal = () => p.ev(async () => { await doExport({ fmt: 'wav', opt: { wav: '32' }, sr: 0, ch: 2, norm: false, range: 'all' }, 'x'); const b = await __made.pop().blob.arrayBuffer(), h = new Uint8Array(await crypto.subtle.digest('SHA-256', b)); return b.byteLength + ':' + [...h].map(x => x.toString(16).padStart(2, '0')).join(''); });
    const src = () => p.ev(async () => { const b = new Blob([...SRC.values()].flatMap(s => s.ch)); return [...new Uint8Array(await crypto.subtle.digest('SHA-256', await b.arrayBuffer()))].join(); });
    const a = await normal(), s0 = await src(); await p.ev(() => { setMode('prac'); Object.assign(pset(), { speed: 60, semi: 3, cent: -20, side: 'c', cut: 80, gap: 'count', beats: 3, bpm: 95, ramp: true, from: 60, to: 90, step: 5, every: 4, key: 'M3' }); vw().sel = [48000, 144000]; saveSel(); PR.play(); }); await wait(900); await p.ev(() => PL.stop());
    R.eq('練習の設定を変えても、通常の書き出しは 1 バイトも変わらない（練習画面から）', await normal(), a); await p.ev(() => setMode('wave')); R.eq('（波形モードから）', await normal(), a); R.eq('素材の波形も変わらない', await src(), s0); await p.ev(() => setMode('prac'));
    /* 区間の保存 */
    await p.ev(() => { segSave(); $('#sgn').value = 'ブリッジ'; $('#dlg form').requestSubmit(); }); await p.until(() => segsOf(curFile()).length === 1 && !$('#dlg').open);
    await p.ev(() => { const f = curFile(); f.markers = [{ id: 'a1', t: 48000, name: 'A' }, { id: 'b1', t: 96000, name: 'B' }]; commit('m'); segMarks(); }); const names = await p.ev(() => [...document.querySelectorAll('#dlg .chk')].map(e => e.innerText.split('　')[0].trim())); R.eq('マーカーで区切った候補', names, ['先頭 〜 A', 'A 〜 B', 'B 〜 末尾']); await p.ev(() => $('#dlg form').requestSubmit()); await p.until(() => segsOf(curFile()).length === 3 && !$('#dlg').open);
    const snap = () => p.ev(() => JSON.stringify([segsOf(curFile()).map(s => [s.name, s.a, s.b]), pset()])); const want = await snap(); await p.ev(() => undo()); R.eq('区間は取り消せて、設定は動かない', await p.ev(() => [segsOf(curFile()).length, pset().speed]), [1, 60]); await p.ev(() => redo());
    /* 保存して開き直す（自動保存と作品ファイル） */
    const id = await p.ev(async () => { const id = P.id; await closeProject(); return id; }); await p.ev(id => loadProject(id), id); await p.until(() => P && !busyEl); await p.ev(() => setMode('prac')); R.eq('閉じて開き直しても、区間と設定が残る', await snap(), want); R.eq('区間が選ばれている', await p.ev(() => vw().sel), [48000, 144000]);
    await p.ev(async () => { saveFile(); window.__file = new File([__made.pop().blob], 'x.audios'); await openFile(__file); }); await p.until(() => P && !busyEl); await p.ev(() => setMode('prac')); R.eq('.audios にも残る', await snap(), want);
    /* 編集で長さが変わったら、区間もずれる */
    await p.ev(() => { setMode('wave'); const v = vw(); v.sel = [0, 24000]; del(); }); R.eq('前を 0.5 秒消すと、区間も 0.5 秒前へ', await p.ev(() => segsOf(curFile()).map(s => [s.a, s.b])), [[24000, 120000], [24000, 72000], [72000, 264000]]); R.eq('くり返す区間も', await p.ev(() => { setMode('prac'); return vw().sel; }), [24000, 120000]);
    /* おかしな値 */
    R.eq('壊れた設定は既定値にする', await p.ev(() => { const r = cleanPrac({ a: { speed: 9999, semi: 'x', side: '<b>', key: 'M99', sel: [5, 2] }, b: null }); return [Object.keys(r), r.a.speed, r.a.semi, r.a.side, r.a.key, r.a.sel]; }), [['a'], 150, 0, '', '', null]);
    /* 前の版で作った作品ファイル */
    const old = process.env.OLD_AUDIOS; if (old) { const b64 = fs.readFileSync(old).toString('base64'); await p.ev(async b => { await openFile(new File([Uint8Array.from(atob(b), c => c.charCodeAt(0))], 'old.audios')); }, b64); await p.until(() => P && !busyEl); R.eq('以前の .audios がそのまま開く', await p.ev(() => [P.name, S.files.length, S.tracks.length, clipsAll().length, S.files[0].markers.length, flen(S.files[0])]), ['前の版の作品', 1, 1, 1, 1, 96000]); await p.ev(() => { setMode('prac'); }); R.eq('以前の作品でも練習できる', await p.ev(() => [prac(), pset().speed, segsOf(curFile()).length]), [true, 100, 0]); }
    R.eq('エラーなし', p.errors, []); await p.close();
  },
  async ui(B) {
    const p = await ready(B); await load(p, '(t => .4 * Math.sin(2 * Math.PI * 207.652 * t))', 20); await p.key('8'); R.eq('8 キーで練習', await p.ev(() => [prac(), $('#dock').hidden, $('#trans').hidden, $('#pSg').hidden, $('#pMk').hidden]), [true, false, true, false, true]);
    const [x, y, w] = await p.ev(() => { const b = $('#cW').getBoundingClientRect(); return [b.x, b.y + b.height / 2, b.width]; }); await p.drag([x + w * .25, y], [x + w * .5, y]); R.eq('なぞって区間を決める', await p.ev(() => vw().sel.map(v => Math.round(v / 48000 * 10) / 10)), [5, 10]);
    await p.click(x + w * .3, y); R.eq('クリックは移動だけで、区間は残る', await p.ev(() => [!!vw().sel, Math.round(vw().cur / 48000)]), [true, 6]); await p.drag([x + w * .5, y], [x + w * .6, y]); R.eq('端を引いて直す', await p.ev(() => vw().sel.map(v => Math.round(v / 48000 * 10) / 10)), [5, 12]);
    await p.key('ArrowLeft'); R.eq('← で 3 秒戻る（始点の 5 秒から）', await p.ev(() => Math.round(vw().cur / 48000)), 2); await p.key('ArrowUp'); await p.key('ArrowUp'); await p.key('Shift+ArrowDown'); R.eq('↑ で 5%、Shift+↓ で 1%', await p.ev(() => [pset().speed, $('#dkV').value]), [109, '109%']);
    await p.key('Escape'); await p.ev(() => { pset().speed = 100; vw().cur = 48000; pushP(); }); await p.key(' '); await p.until(() => PR.got); await wait(500); await p.key('a'); await wait(900); await p.key('b'); await wait(400); const s = await p.ev(() => ({ sel: vw().sel, done: PR.done, on: PL.on, pos: PL.where() })); R.is('再生しながら A・B で決めると、くり返しが始まる', s.on && s.sel && s.sel[1] - s.sel[0] > 30000 && s.done >= 1 && s.pos >= s.sel[0] - 500 && s.pos < s.sel[1], JSON.stringify(s)); await p.key(' '); await p.until(() => !PL.on);
    R.is('実音と、テナーの記譜音を並べて出す（A♭3 → B♭4）', /実音 A♭3.*テナー記譜 B♭4/.test(await p.ev(() => { nowT = 0; pnow(); return $('#pnow').textContent; })), await p.ev(() => $('#pnow').textContent)); await p.ev(() => { pset().semi = 2; pset().key = 'M8'; refresh(); }); R.is('高さを変えると、表示も変わる', /実音 B♭3.*テナー記譜 C5/.test(await p.ev(() => { nowT = 0; pnow(); return $('#pnow').textContent; }))); R.is('キー（A♭ を 2 半音上げて B♭、記譜は C）', /B♭ メジャー[\s\S]*C メジャー/.test(await p.ev(() => [...document.querySelectorAll('#props .kv dd')].map(e => e.textContent).join(' '))));
    /* 編集のキーは効かない */
    const h = await p.ev(() => H.length); for (const k of ['Delete', 'Ctrl+x', 'Ctrl+v', 'Backspace', 'Ctrl+k']) await p.key(k); R.eq('練習では編集のキーが効かない', await p.ev(() => H.length), h); R.is('編集メニューに切り取りがない', !(await p.ev(() => MENUS.edit().some(m => m[0] === '切り取り'))));
    await p.key('9'); R.eq('波形に戻ると、元の画面', await p.ev(() => [U.mode, $('#dock').hidden, $('#trans').hidden, $('#pMk').hidden, vw().sel]), ['wave', true, false, false, null]); await p.ev(() => { vw().sel = [0, 48000]; del(); }); R.eq('編集できる', await p.ev(() => flen(curFile())), 19 * 48000); await p.key(' '); await p.until(() => PL.on && PL.used > 0 && !PL.px); await p.key(' '); R.eq('通常の再生と停止', await p.ev(() => PL.on), false);
    R.eq('エラーなし', p.errors, []); await p.close();
  },
  async long(B) {
    const p = await ready(B); await load(p, '((t, c, i) => ((i * 7919 % 2003) / 2003 - .5) * (.3 + .3 * Math.sin(t)) + .2 * Math.sin(2 * Math.PI * 110 * t))', 600); await p.ev(() => { setMode('prac'); pset().speed = 50; vw().sel = [300 * 48000, 330 * 48000]; vw().cur = 300 * 48000; saveSel(); });
    const t = await p.ev(async () => { const m = f => { const t = performance.now(); f(); return Math.round(performance.now() - t); }; return { 波形へ: m(() => { setMode('wave'); paint(); }), 練習へ: m(() => { setMode('prac'); paint(); }), 描画: m(paint), 設定の表示: m(panelProps), 速さ: m(() => setSpeed(55)), 音の高さの表示: m(() => { nowT = 0; pnow(); }) }; }); R.is('10 分の音源でも、1 つの操作が 100ms 以内', Object.values(t).every(v => v < 100), JSON.stringify(t));
    const t0 = await p.ev(async () => { const t = performance.now(); await PR.play(); return performance.now() - t; }); await p.until(() => PR.got); R.is('再生がすぐ始まる', t0 < 1500, Math.round(t0) + 'ms'); await tap(p); await p.ev(() => { window.__fr = []; let q = performance.now(); const f = n => { __fr.push(n - q); q = n; if (__fr.length < 400) requestAnimationFrame(f); }; requestAnimationFrame(f); });
    for (const at of [10, 300, 599, 120]) { await p.ev(s => { pracGo(s * 48000); }, at); await wait(700); R.near(`${at} 秒へ移る`, await p.ev(() => PL.where() / 48000), at + .35, .5); } const fr = await p.ev(() => { const a = [...__fr].sort((x, y) => x - y); return [a[a.length >> 1], a[Math.floor(a.length * .95)]].map(Math.round); }); R.is('再生中の描画の間隔（中央値・95% 点）', fr[0] < 40, fr.join('ms / ') + 'ms'); await p.ev(() => PL.stop());
    const t1 = Date.now(); await exportPrac(p, { speed: 75, semi: -2 }, 'sel'); R.is('30 秒の区間の書き出し', true, ((Date.now() - t1) / 1000).toFixed(1) + ' 秒'); R.eq('エラーなし', p.errors, []); await p.close();
  },
  async shots(B) {
    for (const [n, o] of [['pc', {}], ['tablet', { width: 820, height: 1180, mobile: true }], ['tablet-land', { width: 1180, height: 820, mobile: true }], ['phone', { width: 390, height: 844, mobile: true }], ['phone-land', { width: 844, height: 390, mobile: true }]]) {
      const p = await ready(B, o); await load(p, '((t, c) => .4 * Math.sin(2 * Math.PI * 207.652 * t) * Math.exp(-(t * 2 % 1) * 3) * (c ? .8 : 1))', 20); await p.ev(() => { P.name = 'ソロの練習'; $('#pname').value = P.name; const f = curFile(); f.name = 'テナーのソロ'; f.segs = [{ id: 'q1', name: 'Aメロ', a: 0, b: 240000 }, { id: 'q2', name: 'ブリッジ', a: 240000, b: 432000 }]; f.markers = [{ id: 'mm', t: 240000, name: 'B' }]; commit('x'); setMode('prac'); pset().speed = 70; vw().sel = [240000, 432000]; vw().cur = 288000; saveSel(); }); await wait(600);
      const r = await p.ev(() => ({ over: document.documentElement.scrollWidth - innerWidth, btn: [...document.querySelectorAll('#dock .btn')].map(b => { const r = b.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height), b.scrollWidth > b.clientWidth + 1, r.bottom <= innerHeight + 1]; }), wave: $('#wv').clientHeight })); R.is(`${n}：横にはみ出さない`, r.over <= 0, r.over); R.is(`${n}：ボタンが見えて、文字が収まる`, r.btn.every(b => !b[2] && b[3]), JSON.stringify(r.btn)); if (o.mobile) R.is(`${n}：大きなボタン`, r.btn.every(b => b[1] >= 52 && b[0] >= 44)); R.is(`${n}：波形の高さ`, r.wave >= 90, r.wave);
      const f = path.join(OUT, n + '.png'); fs.writeFileSync(f, Buffer.from((await p.send('Page.captureScreenshot', { format: 'png' })).data, 'base64')); console.log('  ', f); R.eq(`${n}：エラーなし`, p.errors, []); await p.close();
    }
  },
};
const pick = process.argv.slice(2), B = await start(); try { for (const k of Object.keys(T)) if (!pick.length || pick.includes(k)) { R.group = k; console.log('■', k); await T[k](B); } } catch (e) { R.ng++; R.bad.push(R.group + ': ' + e.message); console.log('  NG', e.stack); } finally { await B.stop(); }
console.log(`${R.ok} 件 OK、${R.ng} 件 NG`); for (const b of R.bad) console.log('  -', b); process.exit(R.ng ? 1 : 0);
