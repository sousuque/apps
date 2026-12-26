// 2,400 万画素。秒数はほかの作業の影響を受けるので、画面側は使った CPU の時間でも測る
import { FIVE, wait } from '../lib.mjs';
const best = a => Math.min(...a);
export default {
  async 二千四百万画素(R, open) {
    const p = await open(); await p.send('Performance.enable', { timeDomain: 'threadTicks' });
    const cpu = async () => { const { metrics } = await p.send('Performance.getMetrics'); return metrics.find(m => m.name === 'TaskDuration').value * 1000; };
    await p.ev(async S => { const n = new OffscreenCanvas(500, 500), y = n.getContext('2d'), q = y.createImageData(500, 500); let s = 7; for (let i = 0; i < q.data.length; i++) { s = s * 48271 % 2147483647; q.data[i] = i % 4 === 3 ? 40 : s & 255; } y.putImageData(q, 0, 0); const c = new OffscreenCanvas(6000, 4000), x = c.getContext('2d'); for (const [f, a, b, w, h] of S) { x.fillStyle = f; x.fillRect(a * 6000, b * 4000, w * 6000, h * 4000); } for (let i = 0; i < 96; i++) x.drawImage(n, i % 12 * 500, Math.floor(i / 12) * 500); window.__f = new File([await c.convertToBlob({ type: 'image/jpeg', quality: .92 })], 'big.jpg'); }, FIVE); await wait(200);
    const T = [], D = [], C = [];
    for (let i = 0; i < 4; i++) { D.push(await p.ev(async () => { const t = performance.now(); (await createImageBitmap(__f)).close(); return Math.round(performance.now() - t); })); const c = await cpu(); T.push(await p.ev(async () => { const t = performance.now(); await openPhoto(__f); return Math.round(performance.now() - t); })); await wait(120); C.push(Math.round(await cpu() - c)); }
    console.log(`   結果まで ${T} ms、写真を開くだけ ${D} ms（${(best(T) / best(D)).toFixed(1)} 倍）、画面側の CPU ${C} ms`);
    R.is('2 秒以内', best(T) < 2000, T); R.is('画面側の処理は、全部合わせても 100ms まで', best(C) <= 100, C); R.eq('大きさ', await p.ev(() => [cur.source.w, cur.source.h, cur.photo.w, cur.photo.h]), [6000, 4000, 2048, 1365]);
    const E = []; for (const fn of [() => choose(1), () => setCount(11, true)]) { const c = await cpu(); await p.ev(fn); E.push(Math.round(await cpu() - c)); } console.log(`   強調・色数の変更の CPU ${E} ms`); R.is('強調と色数はすぐ', E.every(v => v < 150), E);
  },
};
