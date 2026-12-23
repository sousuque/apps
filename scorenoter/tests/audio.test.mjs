import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';
const M = load(['20-model.js', '70-audio.js'], 'PLUCKED,SUSTAIN,INST');
/** 自己相関で基本周波数を測る */
function pitch(b, sr, f) { const s = Math.floor(sr * .15), n = 4000; let best = 0, bl = 0; const c = l => { let v = 0; for (let i = 0; i < n; i++) v += b[s + i] * b[s + i + l]; return v; }; const a = Math.floor(sr / f * .92), z = Math.ceil(sr / f * 1.08), C = []; for (let l = a; l <= z; l++) { C[l] = c(l); if (C[l] > best) { best = C[l]; bl = l; } } const [x, y, w] = [C[bl - 1] ?? best, best, C[bl + 1] ?? best]; return sr / (bl + (x - w) / (2 * (x - 2 * y + w) || 1)); }
test('楽器はすべて音の作り方を持つ', () => { for (const i of Object.values(M.INST)) assert.ok(M.PLUCKED[i.snd] || M.SUSTAIN[i.snd], i.id); });
test('計算した音は高さが合い、割れない', () => {
  for (const k in M.PLUCKED) for (const f of [110, 440]) { const b = M.PLUCKED[k](f, 44100); let m = 0; for (const v of b) { assert.ok(Number.isFinite(v)); m = Math.max(m, Math.abs(v)); } assert.ok(m <= .91 && m > .5, k + m); const c = 1200 * Math.log2(pitch(b, 44100, f) / f); assert.ok(Math.abs(c) < 14, `${k} ${f}Hz ${c.toFixed(1)} セント`); }
});
