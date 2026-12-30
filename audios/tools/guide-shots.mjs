// ガイドの画像（guide-img/）を撮り直す（node audios/tools/guide-shots.mjs）。画面の見た目や操作を変えたら動かす。
// guide.html の「1 本目を仕上げる」を、書いてある手順のとおりにマウスとキーで進めながら撮るので、手順が今の画面で通るかの確認にもなる。
// 練習用の音も作り直すときは audio を付ける（node audios/tools/guide-shots.mjs audio）。MP3 の変換にネットワークが要る
import fs from 'node:fs';
import { start, wait } from '../../wavision/tests/lib.mjs';
import { voice, bgm } from './guide-audio.mjs';
const IMG = new URL('../guide-img/', import.meta.url), SND = new URL('../guide-audio/', import.meta.url);
const B = await start(); let bad = 0; const ok = (name, v, note = '') => { console.log(v ? '  ok' : '  NG', name, note); if (!v) bad++; };
try {
  const p = await B.open('/audios/'); await p.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false }); await p.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
  await p.until(() => typeof PR === 'object' && !$('#home').hidden && !!Store.root); await p.ev(() => { pref('tour', 1); return document.fonts.ready.then(() => 1); });
  if (process.argv.includes('audio')) for (const [name, chs, rate] of [['voice', voice(), 128], ['bgm', bgm(), 128]]) {
    const b64 = chs.map(c => Buffer.from(c.buffer).toString('base64'));
    const out = await p.ev(async (l, rate) => { const c = l.map(s => new Float32Array(Uint8Array.from(atob(s), x => x.charCodeAt(0)).buffer)), g = async function* () { for (let i = 0; i < c[0].length; i += 48000) yield [c[0].slice(i, i + 48000), c[c.length - 1].slice(i, i + 48000)]; }; const u = new Uint8Array(await (await encode('mp3', String(rate), 48000, c.length, g())).arrayBuffer()); let t = ''; for (let i = 0; i < u.length; i += 32768) t += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(t); }, b64, rate);
    fs.writeFileSync(new URL(name + '.mp3', SND), Buffer.from(out, 'base64')); console.log(name + '.mp3', Math.round(out.length * .75 / 1024) + ' KB');
  }
  const shot = async (name, keep) => {
    await p.ev(k => { document.activeElement?.blur?.(); if (!k) $('#toasts').replaceChildren(); }, !!keep); if (!keep) await p.mouse('mouseMoved', 760, 3); await wait(700);
    const { data } = await p.send('Page.captureScreenshot', { format: 'png' });
    const w = await p.ev(async s => { const b = await createImageBitmap(await (await fetch('data:image/png;base64,' + s)).blob()), c = new OffscreenCanvas(b.width, b.height); c.getContext('2d').drawImage(b, 0, 0); const u = new Uint8Array(await (await c.convertToBlob({ type: 'image/webp', quality: .82 })).arrayBuffer()); let t = ''; for (let i = 0; i < u.length; i += 32768) t += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(t); }, data);
    fs.writeFileSync(new URL(name + '.webp', IMG), Buffer.from(w, 'base64')); console.log(name + '.webp', Math.round(w.length * .75 / 1024) + ' KB');
  };
  // 文字で探して押す
  const press = async (q, text) => { const at = await p.ev((q, text) => { const e = [...document.querySelectorAll(q)].find(e => e.offsetParent && (e.textContent.trim() === text || e.querySelector('span')?.textContent.trim() === text)); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, q, text); if (!at) throw new Error('ありません：' + text); await wait(350); const b = await p.ev((q, text) => { const e = [...document.querySelectorAll(q)].find(e => e.offsetParent && (e.textContent.trim() === text || e.querySelector('span')?.textContent.trim() === text)), r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, q, text); await p.click(...b); await wait(250); };
  const menu = async (name, item) => { await press('.mb', name); await press('.mi', item); };
  const addFx = async name => { await press('[data-k=addfx]', 'エフェクトを追加'); await press('.mi', name); };
  const preset = (type, name) => p.ev((type, name) => { const x = rack().fx.find(f => f.type === type), s = $(`[data-k="${x.id}pre"]`); s.value = [...s.options].find(o => o.textContent === name).value; s.onchange(); }, type, name);
  const X = (t, c = '#cW') => p.ev((t, c) => { const r = $(c).getBoundingClientRect(), v = vw(); return [r.x + (t * P.sr - v.start) / v.spp, r.y + r.height * .5]; }, t, c);
  const range = async (a, b) => p.drag(await X(a), await X(b)); const sec = () => p.ev(() => flen(curFile()) / P.sr);
  const fill = async (q, v) => { await p.click(q); await p.ev(q => { const e = $(q); e.focus(); e.select(); }, q); await p.type(String(v)); await p.key('Enter'); await wait(150); };

  console.log('1. 読み込む'); await shot('home');
  await p.ev(async () => { const f = async (u, n) => new File([await (await fetch(u)).blob()], n); await importFiles([await f('guide-audio/voice.mp3', '練習用の声.mp3'), await f('guide-audio/bgm.mp3', '練習用の BGM.mp3')]); P.name = 'はじめてのナレーション'; $('#pname').value = P.name; touch(); }); await p.until(() => S.files.length === 2 && !busyEl);
  ok('声が開いている', await p.ev(() => curFile().name === '練習用の声'), await sec() + ' 秒'); await shot('screen');

  console.log('2. 雑音を減らす'); await range(.3, 1.7); await addFx('ノイズ低減'); await press('.fx .btn', 'ノイズプリントを学習'); await p.until(() => /学習ずみ/.test($('#props').textContent) && !busyEl); await wait(400); await shot('noise');
  const rms = (a, b) => p.ev((a, b) => { const c = readRange(curFile(), Math.round(a * P.sr), Math.round(b * P.sr))[0]; let s = 0; for (const v of c) s += v * v; return 10 * Math.log10(s / c.length + 1e-20); }, a, b); const n0 = await rms(.4, 1.6), s0 = await rms(2.5, 5);
  console.log('3. 物音を消す'); await range(10.4, 11.9); await shot('cut'); const l0 = await sec(); await p.key('Delete'); ok('1.5 秒短くなる', Math.abs(l0 - await sec() - 1.5) < .05, (l0 - await sec()).toFixed(2));
  console.log('4. 小さい声を上げる'); await range(10.55, 13.4); await shot('gain'); const q0 = await rms(11, 13); await p.dbl?.('#hud input'); await fill('#hud input', '10'); const q1 = await rms(11, 13); ok('10 dB 上がる', Math.abs(q1 - q0 - 10) < .3, `${q0.toFixed(1)} → ${q1.toFixed(1)}、ほかの文 ${s0.toFixed(1)}`);
  console.log('5. 聞きやすくする'); await p.key('Escape'); await addFx('EQ'); await preset('eq', '声をはっきり'); await addFx('コンプレッサー'); await preset('comp', 'ナレーション'); await p.ev(() => { const nr = rack().fx[0]; if (U.open.has(nr.id)) document.querySelector(`[data-k="${nr.id}h"]`).click(); }); await wait(500); await p.ev(() => { $('.eqc').scrollIntoView({ block: 'center' }); }); await shot('effect');
  await press('[data-k=apfx]', '適用'); await p.until(() => H[hi].label === 'エフェクトを適用' && !$('#dlg').open); ok('適用するとラックが切れる', await p.ev(() => curFile().fx.length === 3 && curFile().fx.every(x => !x.on)));
  const n1 = await rms(.4, 1.6), s1 = await rms(2.5, 5); ok('声と雑音の差が広がる', s1 - n1 > s0 - n0 + 6, `前 ${(s0 - n0).toFixed(1)} dB、後 ${(s1 - n1).toFixed(1)} dB`);
  console.log('6. 前と後ろを切る'); const l1 = await sec(); await range(1.7, l1 - 1.7); await menu('編集', 'トリミング'); ok('トリミング', Math.abs(await sec() - (l1 - 3.4)) < .05, (await sec()).toFixed(2) + ' 秒');
  console.log('7. BGM を重ねる'); const add = async n => { const r = await p.ev(n => { const e = [...document.querySelectorAll('#files .lr')].find(e => e.textContent.includes(n)), b = e.getBoundingClientRect(); return [b.x + 60, b.y + b.height / 2]; }, n); await p.mouse('mouseMoved', ...r); await wait(200); const c = await p.ev(n => { const e = [...document.querySelectorAll('#files .lr')].find(e => e.textContent.includes(n)).querySelector('.ib'), b = e.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; }, n); await p.click(...c); await wait(200); };
  await add('練習用の声'); await add('練習用の BGM'); ok('2 つのトラックに 1 つずつ、頭から並ぶ', await p.ev(() => S.tracks.length === 2 && S.tracks.every(t => t.clips.length === 1 && t.clips[0].at === 0)));
  const at = async (i, t) => { const [x] = await X(t, '#cM'), y = await p.ev(i => $('#cM').getBoundingClientRect().y + TH * (i + .6), i); return [x, y]; };
  await p.key('Ctrl+0'); await p.click(...await at(0, 5)); await fill('[data-k=cat]', '2'); ok('声が 2 秒から', await p.ev(() => S.tracks[0].clips[0].at === 2 * P.sr));
  await fill('#hds .th1:nth-child(2) .v .num', '-14'); ok('BGM が −14 dB', await p.ev(() => S.tracks[1].gain === -14));
  const end = await p.ev(() => (S.tracks[0].clips[0].at + S.tracks[0].clips[0].dur) / P.sr), full = await p.ev(() => S.tracks[1].clips[0].dur / P.sr); await p.click(...await at(1, 5)); const e0 = await at(1, full); await p.drag([e0[0] - 3, e0[1]], [(await at(1, end + 3))[0], e0[1]]); await fill('[data-k=cfo]', '3000'); await fill('[data-k=cfi]', '1000');
  ok('BGM を声の 3 秒後で終える', await p.ev(e => Math.abs(S.tracks[1].clips[0].dur / P.sr - e - 3) < .2 && S.tracks[1].clips[0].fo === 3 * P.sr, end), `声の終わり ${end.toFixed(1)} 秒、BGM の終わり ${(await p.ev(() => S.tracks[1].clips[0].dur / P.sr)).toFixed(1)} 秒`); await p.key('Ctrl+0'); await shot('multi');
  console.log('8. 書き出す'); await p.click('#btnExport'); await p.until(() => $('#dlg').open); await press('[data-o=fmt]', 'MP3'); await press('[data-o=norm]', '目標に合わせる'); await press('[data-lt]', '−16 ポッドキャスト'); await shot('export'); await press('#dlg button', '書き出す'); await p.until(() => __made.length > 0);
  const r = await p.ev(async () => { const m = __made.pop(), d = await decode(new File([m.blob], m.name)); const t = await toRate(d.chs, d.sr, P.sr); const f = { id: uid(), name: 'x', ch: 2, pieces: [{ s: addSrc(t), o: 0, n: t[0].length }], fx: [], markers: [] }; const s = await measure({ cfg: { tracks: [{ id: 'w', gain: 1, pan: 0, on: true, fx: [] }], master: { gain: 1, fx: [] }, mono: false }, mx: { ids: ['w'], fill: (pos, n, d, at) => readFile(f, pos, n, d.w[0], d.w[1], at) }, a: 0, b: t[0].length, post: {}, signal: new AbortController().signal, onP() { } }); return { name: m.name, I: s.I, tp: s.tp, sec: t[0].length / P.sr }; }); ok('MP3 が −16 LUFS になる', Math.abs(r.I + 16) < .7 && r.name === 'はじめてのナレーション.mp3', JSON.stringify(r));

  console.log('ほかの画面'); await p.ev(() => { U.clips.clear(); refresh(); }); await p.key('9'); await p.ev(() => { U.file = S.files[0].id; refresh(); }); await p.key('Ctrl+0'); await p.ev(() => { undo2: for (const h of H) if (h.label.startsWith('読み込み')) { goHist(H.indexOf(h)); break undo2; } }); await p.key('Escape'); await p.key('Ctrl+0'); await menu('表示', 'スペクトログラム'); await wait(1500); await shot('spectrogram'); await menu('表示', 'スペクトログラム');
  await p.ev(() => { U.file = S.files[1].id; refresh(); }); await p.key('8'); await range(10, 20); await p.click('#dkDn'); for (let i = 0; i < 5; i++) await p.click('#dkDn'); ok('練習で 70%', await p.ev(() => pset().speed === 70)); await shot('practice');
  ok('エラーなし', !p.errors.length, p.errors.join('\n'));
} finally { await B.stop(); }
console.log(bad ? `${bad} 件 NG` : 'すべて OK'); process.exit(bad ? 1 : 0);
