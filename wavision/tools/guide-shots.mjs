// ガイドの画像（guide-img/）を撮り直す（node wavision/tools/guide-shots.mjs）。画面の見た目や操作を変えたら動かす。
// guide.html の「1 本目を作る」を、書いてある手順のとおりにマウスとキーで進めながら撮るので、手順が今の画面で通るかの確認にもなる。
// 練習用の曲も作り直すときは song を付ける（MP3 の変換に Audios の書き出しを使う。ネットワークが要る）
import fs from 'node:fs';
import { start, wait } from '../tests/lib.mjs';
import { song } from './guide-song.mjs';
const IMG = new URL('../guide-img/', import.meta.url), MEDIA = new URL('../guide-media/', import.meta.url);
const B = await start(); let bad = 0; const ok = (name, v, note = '') => { console.log(v ? '  ok' : '  NG', name, note); if (!v) bad++; };
try {
  if (process.argv.includes('song')) {
    const p = await B.open('/audios/'); await p.until(() => typeof encode === 'function' && !$('#home').hidden);
    const out = await p.ev(async l => { const c = l.map(s => new Float32Array(Uint8Array.from(atob(s), x => x.charCodeAt(0)).buffer)), g = async function* () { for (let i = 0; i < c[0].length; i += 48000) yield c.map(x => x.slice(i, i + 48000)); }; const u = new Uint8Array(await (await encode('mp3', '128', 48000, 2, g())).arrayBuffer()); let t = ''; for (let i = 0; i < u.length; i += 32768) t += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(t); }, song().map(c => Buffer.from(c.buffer).toString('base64')));
    fs.writeFileSync(new URL('song.mp3', MEDIA), Buffer.from(out, 'base64')); console.log('song.mp3', Math.round(out.length * .75 / 1024) + ' KB'); await p.close();
  }
  const p = await B.open('/wavision/'); await p.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false });
  await p.until(() => typeof S !== 'undefined' && !$('#home').hidden); await p.ev(() => { pref.set('tour', true); });
  const save = (name, b64) => { fs.writeFileSync(new URL(name, IMG), Buffer.from(b64, 'base64')); console.log(name, Math.round(b64.length * .75 / 1024) + ' KB'); };
  const shot = async name => {
    await p.ev(() => { document.activeElement?.blur?.(); $('#toasts').replaceChildren(); }); await p.mouse('mouseMoved', 760, 2); await wait(700);
    const { data } = await p.send('Page.captureScreenshot', { format: 'png' });
    save(name + '.webp', await p.ev(async s => { const b = await createImageBitmap(await (await fetch('data:image/png;base64,' + s)).blob()), c = new OffscreenCanvas(b.width, b.height); c.getContext('2d').drawImage(b, 0, 0); const u = new Uint8Array(await (await c.convertToBlob({ type: 'image/webp', quality: .82 })).arrayBuffer()); let t = ''; for (let i = 0; i < u.length; i += 32768) t += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(t); }, data));
  };
  // 映像だけを、書き出しと同じ描き方で撮る
  const still1 = async (name, w) => save(name + '.webp', await p.ev(async w => { const s = SIZE[S.w.ratio], k = w / s[0], c = new OffscreenCanvas(w, Math.round(s[1] * k)); still(c.getContext('2d'), layers(S.w, c.width, c.height), eff(), S.w.ratio, kOf(now())); const u = new Uint8Array(await (await c.convertToBlob({ type: 'image/webp', quality: .86 })).arrayBuffer()); let t = ''; for (let i = 0; i < u.length; i += 32768) t += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(t); }, w));
  const at = (q, text) => p.ev((q, text) => { const e = [...document.querySelectorAll(q)].find(e => e.offsetParent && (e.querySelector('span:not(.sw):not(.th)') || e).textContent.trim() === text || e.offsetParent && e.textContent.trim() === text); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, q, text);
  const press = async (q, text) => { if (!await at(q, text)) throw new Error('ありません：' + text); await wait(250); await p.click(...await at(q, text)); await wait(300); };
  const acc = async name => { if (await p.ev(n => [...document.querySelectorAll('.grp')].find(b => b.querySelector('span').textContent === n).getAttribute('aria-expanded') === 'false', name)) await press('.grp', name); await wait(500); };
  const shut = async name => { if (await p.ev(n => [...document.querySelectorAll('.grp')].find(b => b.querySelector('span').textContent === n)?.getAttribute('aria-expanded') === 'true', name)) await press('.grp', name); };
  const put = async (sel, v) => { await p.click(sel); await p.ev(q => { const e = document.querySelector(q); e.focus(); e.select(); }, sel); await p.type(String(v)); await p.key('Enter'); await p.ev(() => document.activeElement?.blur()); await wait(200); };
  const color = async (name, v) => { await press('.cw button', name); await put('.pop input', v); await p.key('Escape'); await wait(150); };
  const byLabel = (name, inner = 'input') => p.ev((n, inner) => { const e = [...document.querySelectorAll('#pane label.fl')].find(l => l.querySelector('span').textContent === n).querySelector(inner); document.querySelectorAll('[data-g]').forEach(x => x.removeAttribute('data-g')); e.dataset.g = 1; return '[data-g]'; }, name, inner);
  const seek1 = t => p.ev(t => { stop(); seek(t); draw(); }, t);

  console.log('1. 読み込む'); await shot('home'); if (process.argv.includes('home')) { await B.stop(); process.exit(0); } // 起動画面だけを撮り直す
  await p.ev(async () => { await addAudio(new File([await (await fetch('guide-media/song.mp3')).blob()], '練習用の曲.mp3', { type: 'audio/mpeg' })); }); await p.until(() => S.M && $('#busy').hidden);
  ok('40 秒の曲が開く', Math.abs(await p.ev(() => dur()) - 40) < .2, await p.ev(() => dur())); ok('作品名は曲のファイル名', await p.ev(() => S.w.name) === '練習用の曲');
  console.log('2. 聞く'); await p.key(' '); await p.until(() => S.on && now() > .3); await p.key(' '); ok('Space で再生と停止', !await p.ev(() => S.on));
  await seek1(17.7); await shot('screen');
  console.log('型の一覧'); for (const [i, t] of ['flow', 'bars', 'ring', 'staff', 'burst'].entries()) { await p.key(String(i + 1)); await wait(200); await seek1(t === 'burst' ? 18 : 17.7); await still1('type-' + t, 640); }
  console.log('3. 型を選ぶ'); await press('.tile', '音の高さの棒'); ok('棒になる', await p.ev(() => look().type) === 'bars');
  console.log('4. 使う範囲'); for (const n of ['動きと線', '色', '音の高さの棒']) await shut(n); await acc('音源'); await put(await byLabel('始まり'), '10'); await put(await byLabel('終わり'), '30'); await put('[aria-label="フェードインの値"]', '0.5'); await put('[aria-label="フェードアウトの値"]', '2'); ok('10〜30 秒、フェード 0.5 と 2', await p.ev(() => JSON.stringify(S.w.range)) === JSON.stringify({ a: 10, b: 30, fi: .5, fo: 2 }), await p.ev(() => JSON.stringify(S.w.range))); await seek1(17.7); await shot('range');
  console.log('5. 背景'); await shut('音源'); await acc('背景'); await p.ev(async () => { await addPhoto(new File([await (await fetch('guide-media/photo.jpg')).blob()], '練習用の写真.jpg', { type: 'image/jpeg' })); }); await put('[aria-label="暗くするの値"]', '45'); await put('[aria-label="ぼかしの値"]', '8'); ok('写真の背景', await p.ev(() => look().bg.type === 'photo' && look().bg.photo.dim === 45 && look().bg.photo.blur === 8 && look().tx.shadow)); await shot('photo');
  console.log('6. 色と動き'); await shut('背景'); await acc('色'); await color('色 1', '#ffffff'); await color('色 2', '#ffd58a'); await acc('動きと線'); await put('[aria-label="大きさの値"]', '80'); await put('[aria-label="なめらかさの値"]', '60'); ok('色と動き', await p.ev(() => look().c1 === '#ffffff' && look().c2 === '#ffd58a' && look().size === 80 && look().smooth === 60), await p.ev(() => [look().c1, look().c2, look().size, look().smooth].join())); await seek1(17.7); await shot('color');
  console.log('7. 文字'); await shut('色'); await shut('動きと線'); await acc('文字'); await put(await byLabel('曲名'), '湖の朝'); await put(await byLabel('演奏者'), '練習用の曲'); ok('文字が入る', await p.ev(() => S.w.text.title + S.w.text.player) === '湖の朝練習用の曲'); await wait(1500); await shot('text');
  const v = await p.ev(() => { const r = view.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }), pos = await p.ev(() => look().y); await p.drag([v[0] + v[2] / 2, v[1] + v[3] / 2], [v[0] + v[2] / 2, v[1] + v[3] * .4]); ok('映像の上で波形を引いて動かせる', await p.ev(() => look().y) < pos - 5, await p.ev(() => look().y)); await p.key('Ctrl+z'); ok('取り消せる', await p.ev(() => look().y) === pos);
  console.log('8. 書き出す'); await p.click('#export'); await p.until(() => /MP4/.test($('dialog .kv')?.textContent || '')); await shot('export'); ok('見込みと形式が出る', true, await p.ev(() => $('dialog .kv').innerText.replace(/\n/g, ' '))); await p.key('Escape'); await wait(300);
  // 見本の動画。短く、小さなデータで作る
  await p.ev(() => { S.w.range = { a: 15, b: 23, fi: 0, fo: 1 }; rebuild(); redo(); }); await p.until(() => S.M); const { f: fmt } = await p.ev(async () => formats(SIZE[S.w.ratio], 9e5)); const r = await p.ev(async fmt => { const r = await renderVideo({ fmt, rate: 9e5, fps: 30 }); if (!r.buf) return { t: r.t }; const u = new Uint8Array(r.buf); let t = ''; for (let i = 0; i < u.length; i += 32768) t += String.fromCharCode(...u.subarray(i, i + 32768)); return { b: btoa(t), n: r.n, bad: r.bad }; }, fmt); ok('動画ができる', r.n === 240 && fmt.ext === 'mp4', `${r.n} こま`); save('result.mp4', r.b);
  await p.ev(() => { S.w.range = { a: 10, b: 30, fi: .5, fo: 2 }; rebuild(); redo(); }); await seek1(17.7); await still1('result', 1280);
  console.log('ほかの画面'); await press('#ratio .chip', '9:16'); await p.ev(() => { look().size = 70; redo(); }); await seek1(17.7); await still1('vertical', 540); await press('#ratio .chip', '16:9'); await shut('文字'); await acc('気に入った見た目'); await wait(600); await press('#looks .tile', '音の輪'); await wait(600); ok('気に入った見た目を使うと、文字はそのまま', await p.ev(() => look().type === 'ring' && S.w.text.title === '湖の朝')); await seek1(17.7); await shot('looks');
  ok('エラーなし', !p.errors.length, p.errors.join('\n'));
} finally { await B.stop(); }
console.log(bad ? `${bad} 件 NG` : 'すべて OK'); process.exit(bad ? 1 : 0);
