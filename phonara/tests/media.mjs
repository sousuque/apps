/* 画面のテストで使う音と、音を読み込ませる手順 */
import { wav, toInt16 } from '../js/model.js';
import * as s from './synth.mjs';
export const FS = 48000, b64 = (x, fs = FS) => Buffer.from(wav(toInt16(x), fs)).toString('base64');
/* 0〜.2 無音、.2〜.6「a」120Hz、.6〜.8 無音、.8〜1.2「i」130Hz、1.2〜1.4 無音 */
export const speech = (V = s.MALE, k = 1) => s.join(new Float32Array(FS * .2), s.vowel(V.a, 120 * k, .4, FS), new Float32Array(FS * .2), s.vowel(V.i, 130 * k, .4, FS), new Float32Array(FS * .2));
export async function drop(p, name, data) {
  await p.ev(async (n, b) => { const u = Uint8Array.from(atob(b), c => c.charCodeAt(0)), t = new DataTransfer(); t.items.add(new File([u], n)); dispatchEvent(new DragEvent('drop', { dataTransfer: t, cancelable: true })); }, name, data);
}
export const analyzed = p => p.until(() => { const L = [...document.querySelectorAll('.cv2')]; return L.length && L.every(c => c.querySelector('.prog').hidden && c.querySelector('canvas').width > 0) && !document.querySelector('#play').disabled && document.querySelector('.read').textContent; });
/* 図の中の、時刻 t・高さ y（0〜1、声紋の上から）の画面上の位置。レイアウトは figure.js と同じ */
export const spot = (p, t, y = .5, i = 0) => p.ev(async (t, y, i) => { const { layout, timeX } = await import('/phonara/js/figure.js'), { shownSlots } = await import('/phonara/js/lab.js'), s = shownSlots()[i], r = s.box.getBoundingClientRect(), g = s.g; void layout; return [r.x + timeX(g, s.view, t), r.y + g.spec.y + g.spec.h * y]; }, t, y, i);
export const tierSpot = (p, t, k) => p.ev(async (t, k) => { const { timeX, TH } = await import('/phonara/js/figure.js'), { active } = await import('/phonara/js/lab.js'), s = active(), r = s.box.getBoundingClientRect(); return [r.x + timeX(s.g, s.view, t), r.y + s.g.tier.y + TH * (k + .5)]; }, t, k);
/* 書き出したファイル（いちばん新しいもの） */
export const made = p => p.ev(async () => { const f = window.__made.at(-1); if (!f) return null; const u = new Uint8Array(await f.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return { name: f.name, type: f.type, b64: btoa(s) }; }).then(f => f && { ...f, buf: Buffer.from(f.b64, 'base64') });
export const count = p => p.ev(() => window.__made.length);
export async function exported(p, label) { const n = await count(p); await p.menu('export', label); return after(p, n); }
export async function after(p, n) { await p.until(n => window.__made.length > n, n); return made(p); }
