// 以前の作品が、第 6 回の前の版と同じ音で鳴るか。書き出しにかかる時間も並べて測る
import { ready } from '../lib.mjs';
const load = p => p.ev(async () => {
  const m = await import('/melodix/tests/old.mjs'), bank = new Engine.Bank(); await m.oldAssets(bank); const L = m.oldProjects(); L.demo = window.Melodix.demo();
  // 左右交互のディレイは、前の版では、輪の中の計算の順番が毎回変わり、わずかに違う音になる（今の版は同じになる。same.mjs）。切ったもので 1 標本ずつ比べ、入れたものは大きさだけを比べる
  for (const k of ['fx', 'demo']) { L[k + ' ディレイなし'] = JSON.parse(JSON.stringify(L[k])); for (const t of L[k + ' ディレイなし'].tracks) t.fx.delay.on = false; }
  L['fx ディレイなし'].master.fx.comp.on = L['fx ディレイなし'].master.fx.eq.on = false; // マスターの EQ とコンプも、同じ版で 0.003 ほど違う（トラックのものは同じになる）
  // 今の版は、開くときと同じように足りない値を補ってから鳴らす
  window.X = { L, bank, wave: {}, async take(k, o = {}) { let p = JSON.parse(JSON.stringify(L[k])); if (window.__e) p = __e('normal')(p); const t = performance.now(), b = await Engine.render(p, bank, { from: k.startsWith('demo') ? 1920 * 7 : 0, to: k.startsWith('demo') ? 1920 * 11 : Core.songEnd(p), tail: 1.5, ...o }); X.wave[k] = b; return performance.now() - t; } };
});
const send = (p, k) => p.ev(k => { const b = X.wave[k], o = []; for (let c = 0; c < 2; c++) { const d = b.getChannelData(c), u = new Uint8Array(d.buffer, d.byteOffset, d.byteLength); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); o.push(btoa(s)); } return o; }, k);
const f32 = s => { const b = Buffer.from(s, 'base64'); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
export const far = (a, b) => { let top = 0, e = 0, s = 0; const n = Math.max(a.length, b.length); for (let i = 0; i < n; i++) { const d = Math.abs((a[i] || 0) - (b[i] || 0)); if (d > top) top = d; e += d * d; s += (a[i] || 0) ** 2; } return { top, rel: Math.sqrt(e / Math.max(1e-12, s)) }; };
// 0.25 秒ごとの大きさの差（dB）の最大。−50 dB より小さいところは見ない
const levels = (a, b) => { let w = 0; for (let i = 0; i + 11025 <= a.length; i += 11025) { let x = 0, y = 0; for (let k = i; k < i + 11025; k++) { x += a[k] ** 2; y += b[k] ** 2; } if (x > .11) w = Math.max(w, Math.abs(10 * Math.log10(y / x))); } return w; };
export default {
  async 以前の作品が同じ音(R, open) {
    const a = await ready(open, '/__base/melodix/');
    await load(a); const b = await ready(open); await load(b);
    for (const k of ['fx ディレイなし', 'auto', 'audio', 'demo ディレイなし']) {
      let ta = 1e9, tb = 1e9; for (let i = 0; i < (k.startsWith('demo') ? 1 : 2); i++) { ta = Math.min(ta, await a.ev(k => X.take(k), k)); tb = Math.min(tb, await b.ev(k => X.take(k), k)); }
      const x = await send(a, k), y = await send(b, k);
      for (const c of [0, 1]) { const u = f32(x[c]), v = f32(y[c]), d = far(u, v); R.is(`${k} の${c ? '右' : '左'}が同じ`, u.length === v.length && d.top < 1e-4 && d.rel < 1e-4, d); if (!c) R.note(`${k}：差の最大 ${d.top.toExponential(1)}、書き出し 前 ${Math.round(ta)} ms・今 ${Math.round(tb)} ms`); }
    }
    // 左右交互のディレイが入ったものは、前の版を何度か書き出して揺れる幅を測り、今の版がその幅の中にあるかを見る
    for (const k of ['fx', 'demo']) {
      const L = []; await b.ev(k => X.take(k), k); const y = (await send(b, k)).map(f32);
      // 前の版の揺れ方は 2 通り以上あるので、少なくとも 5 回、今の版とほとんど同じもの（0.05 dB 以内）が出るまで、12 回まで書き出す
      for (let i = 0; i < 12 && (i < 5 || ![0, 1].every(c => L.some(p => levels(p[c], y[c]) <= .05))); i++) { await a.ev(k => X.take(k), k); L.push((await send(a, k)).map(f32)); }
      for (const c of [0, 1]) { let wide = 0; for (const p of L) for (const q of L) wide = Math.max(wide, levels(p[c], q[c])); const near = Math.min(...L.map(p => levels(p[c], y[c]))); R.is(`${k} の${c ? '右' : '左'}が、前の版の揺れの中にある`, y[c].length === L[0][c].length && near <= Math.max(wide, .05), [near, wide]); if (!c) R.note(`${k}：前の版どうしの違い ${wide.toFixed(3)} dB、今の版との違い ${near.toFixed(3)} dB`); }
    }
  },
};
