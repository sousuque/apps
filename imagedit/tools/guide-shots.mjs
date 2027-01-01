// ガイドの画面写真のうち、「画面の見かた」（s1）と「比較明合成」（s_stack・p_stack）を撮る。`node imagedit/tools/guide-shots.mjs`
// 重ねる写真は、練習用の仕上がり（after.jpg）を夜の色にして、星を少しずつ回したもの
import fs from 'node:fs';
import { start, wait } from '../../wavision/tests/lib.mjs';
const IMG = new URL('../guide/img/', import.meta.url), B = await start(); let bad = 0;
try {
  const p = await B.open(null), size = (width, height, deviceScaleFactor = 1) => p.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor, mobile: false });
  await p.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] }); await size(1280, 800); await p.send('Emulation.setScrollbarsHidden', { hidden: true }); await p.goto('/imagedit/');
  await p.until(() => document.readyState === 'complete' && typeof openStack === 'function'); await Promise.race([p.ev(() => document.fonts.ready.then(() => 1)), wait(8000)]);
  const save = async (name, clip) => { await p.ev(() => document.activeElement?.blur()); await wait(900); const { data } = await p.send('Page.captureScreenshot', { format: 'jpeg', quality: 86, ...(clip ? { clip: { ...clip, scale: 1 } } : {}) }); fs.writeFileSync(new URL(name + '.jpg', IMG), Buffer.from(data, 'base64')); console.log(name, Math.round(data.length * .75 / 1024) + ' KB', clip ? [clip.width, clip.height].join('×') : ''); };
  await p.ev(async () => { const b = await (await fetch('guide/img/practice.jpg')).blob(); await openFile(new File([b], 'practice.jpg', { type: 'image/jpeg', lastModified: 1 })); }); await wait(1500); await save('s1');

  await p.ev(async () => {
    const im = await createImageBitmap(await (await fetch('guide/img/after.jpg')).blob()), W = 1800, H = 1200, N = 24, mk = () => { const c = new OffscreenCanvas(W, H); return [c, c.getContext('2d')]; };
    const [sc, s] = mk(); s.drawImage(im, 0, 0, W, H);
    // 空だけを残す型。星は山や湖にはかからない
    const sw = 768, sh = 512, t = new OffscreenCanvas(sw, sh), tx = t.getContext('2d'); tx.drawImage(im, 0, 0, sw, sh); const sky = findSky({ w: sw, h: sh, d: tx.getImageData(0, 0, sw, sh).data }), m = new ImageData(sw, sh); for (let x = 0; x < sw; x++) for (let y = 0; y < sh && sky[y * sw + x] > .5; y++) m.data[(Math.max(0, y - 4) * sw + x) * 4 + 3] = 255; tx.putImageData(m, 0, 0);
    let q = 7; const rnd = () => (q = q * 16807 % 2147483647) / 2147483647, stars = Array.from({ length: 700 }, () => [Math.sqrt(rnd()) * 1700, rnd() * 360, .5 + rnd() * 1.3, .35 + rnd() * .65, rnd()]), files = [];
    for (let f = 0; f < N; f++) {
      const [c, x] = mk(); x.filter = 'brightness(.72) saturate(.4)'; x.drawImage(sc, 0, 0); x.filter = 'none'; x.globalCompositeOperation = 'multiply'; x.fillStyle = '#4f629a'; x.fillRect(0, 0, W, H);
      const [k, y] = mk(); y.lineCap = 'butt'; for (const [R, A, w, o, h] of stars) { y.strokeStyle = `hsla(${h < .3 ? 35 : 215},${h < .3 ? 60 : 45}%,88%,${o})`; y.lineWidth = w * 1.5; y.beginPath(); y.arc(620, 250, R, (A + f * 1.1) * Math.PI / 180, (A + f * 1.1 + 1.15) * Math.PI / 180); y.stroke(); }
      y.globalCompositeOperation = 'destination-in'; y.drawImage(t, 0, 0, W, H); x.globalCompositeOperation = 'lighten'; x.drawImage(k, 0, 0);
      files.push(new File([await c.convertToBlob({ type: 'image/jpeg', quality: .95 })], `IMGP${String(101 + f).padStart(4, '0')}.jpg`, { type: 'image/jpeg', lastModified: f + 1 }));
    }
    window.__files = files; $('#toStack').click(); await stackFiles(files);
  });
  // 途中の画面：15 枚目まで進んだところで待たせて撮る
  await size(1280, 1000, 2); await p.ev(() => { window.__go = null; const real = decodeFile; let n = 0; decodeFile = async (...a) => { if (++n === 16) await new Promise(r => { window.__go = r; }); return real(...a); }; $('#stackForm').requestSubmit(); });
  await p.until(() => !!window.__go); await p.ev(() => { $('#stackDlg').scrollTop = 0; });
  const r = await p.ev(() => { const d = $('#stackDlg').getBoundingClientRect(); return { x: d.x, y: d.y, width: d.width, height: d.height }; });
  await size(1280, 1000, 1.5); await save('p_stack', r); await p.ev(() => window.__go()); await size(1280, 800);
  await p.until(() => !ST.busy && S && S.key && /比較明/.test(S.name)); await p.ev(() => { $$('.toast').forEach(t => t.remove()); $('#toasts').innerHTML = ''; if (!$('#acc-stack').classList.contains('open')) $('#acc-stack .grp').click(); fitView(); requestRender(); }); await save('s_stack');
  if (p.errors.length) { bad++; console.log('NG', p.errors.join('\n')); }
} catch (e) { bad++; console.log('NG', e.stack); } finally { await B.stop(); }
process.exit(bad ? 1 : 0);
