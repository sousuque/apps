// ガイド（(アプリ)/guide.html）の画像を撮る土台。各アプリの tools/guide-shots.mjs から使う。
// ヘッドレスの Chrome でアプリを開き、本文に書いた手順のとおりに、マウスとキーで操作しながら撮る（動かし方は wavision/tests/lib.mjs）
import fs from 'node:fs';
import { start, wait } from '../wavision/tests/lib.mjs';
export { wait };

export async function shoot(app, run, { theme = 'light', ready = () => document.readyState === 'complete' } = {}) {
  const IMG = new URL(`../${app}/guide-img/`, import.meta.url); fs.mkdirSync(IMG, { recursive: true });
  const B = await start(); let bad = 0;
  try {
    const p = await B.open(null); await p.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false }); await p.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: theme }] });
    await p.send('Page.setBypassCSP', { enabled: true }); await p.goto(`/${app}/`); await p.until(ready); await Promise.race([p.ev(() => document.fonts.ready.then(() => 1)), wait(8000)]); await wait(400);
    const find = (q, text, nth = 0) => p.ev((q, text, nth) => { const norm = s => s.replace(/\s+/g, ' ').trim(), L = [...document.querySelectorAll(q)].filter(e => e.getClientRects().length), e = (text == null ? L : L.filter(e => norm(e.textContent) === text || [...e.childNodes].some(n => norm(n.textContent || '') === text)))[nth]; if (!e) return null; const r0 = e.getBoundingClientRect(); if (r0.top < 0 || r0.bottom > innerHeight || r0.left < 0 || r0.right > innerWidth) e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2, r.x, r.y, r.width, r.height]; }, q, text ?? null, nth);
    const g = {
      p, wait, ev: p.ev, until: p.until, key: p.key, drag: p.drag, find,
      ok(name, v, note = '') { console.log(v ? '  ok' : '  NG', name, note); if (!v) bad++; },
      say: t => console.log(t),
      /* 部品を、CSS の指定と、書いてある文字で探して押す */
      async press(q, text, nth) { if (!await find(q, text, nth)) throw new Error(`ありません：${q} ${text ?? ''}`); await wait(200); const c = await find(q, text, nth); await p.click(c[0], c[1]); await wait(250); },
      /* 欄に打ち込む */
      async fill(q, v, nth = 0) { await g.press(q, null, nth); await p.ev((q, n) => { const e = [...document.querySelectorAll(q)].filter(e => e.getClientRects().length)[n]; e.focus(); e.select?.(); }, q, nth); await p.type(String(v)); await p.key('Enter'); await wait(150); },
      /* スライダー・一覧・色など、値を直接入れるもの */
      set: (q, v) => p.ev((q, v) => { const e = document.querySelector(q); if (!e) throw new Error('ありません：' + q); e.type === 'checkbox' ? e.checked = v : e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, q, v),
      /* ファイルを選ぶ欄に、置いてあるファイルを入れる */
      file: (q, ...L) => p.ev(async (q, L) => { const d = new DataTransfer(); for (const [u, n] of L) { const r = await fetch(u); if (!r.ok) throw new Error(u); const b = await r.blob(), t = { jpg: 'image/jpeg', png: 'image/png', svg: 'image/svg+xml', webp: 'image/webp', pdf: 'application/pdf' }[n.split('.').pop()] || b.type; d.items.add(new File([b], n, { type: t })); } const e = document.querySelector(q); e.files = d.files; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, q, L),
      /* 撮る。box は [x, y, 幅, 高さ] か CSS の指定（一部だけを撮るとき） */
      async shot(name, { box, keep, scale = 1, quality = .82 } = {}) {
        if (!keep) { await p.ev(() => document.activeElement?.blur?.()); await p.mouse('mouseMoved', 720, 1); } await wait(600);
        const b = typeof box === 'string' ? (await find(box)).slice(2) : box, { data } = await p.send('Page.captureScreenshot', { format: 'png', ...(b ? { clip: { x: b[0], y: b[1], width: b[2], height: b[3], scale } } : {}) });
        await g.save(name, data, quality);
      },
      /* PNG（base64）を WebP にして置く */
      async save(name, png, quality = .82) { const w = await p.ev(async (s, q) => { const b = await createImageBitmap(await (await fetch('data:image/png;base64,' + s)).blob()), c = new OffscreenCanvas(b.width, b.height); c.getContext('2d').drawImage(b, 0, 0); const u = new Uint8Array(await (await c.convertToBlob({ type: 'image/webp', quality: q })).arrayBuffer()); let t = ''; for (let i = 0; i < u.length; i += 32768) t += String.fromCharCode(...u.subarray(i, i + 32768)); return [btoa(t), b.width, b.height]; }, png, quality); fs.writeFileSync(new URL(name + '.webp', IMG), Buffer.from(w[0], 'base64')); console.log(`${name}.webp ${w[1]}×${w[2]} ${Math.round(w[0].length * .75 / 1024)} KB`); },
      /* 書き出したファイル（最後の 1 つ）。{ name, size, type } と、img: true なら大きさも */
      made: img => p.ev(async img => { const m = window.__made.pop(); if (!m) return null; const r = { name: m.name, size: m.blob?.size, type: m.blob?.type }; if (img && m.blob) { const b = await createImageBitmap(m.blob); r.w = b.width; r.h = b.height; } return r; }, !!img),
    };
    await run(g); g.ok('コンソールにエラーが出ない', !p.errors.length, p.errors.join('\n'));
  } catch (e) { bad++; console.log('  NG', e.stack); } finally { await B.stop(); }
  console.log(bad ? `${bad} 件 NG` : 'すべて OK'); process.exit(bad ? 1 : 0);
}
