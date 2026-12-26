import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { stamped, FILES } from '../tools/stamp.mjs';

const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
test('sw.js の版が、今のファイルと合っている（直したら node quiznote/tools/stamp.mjs）', () => { const { now, next } = stamped(); assert.equal(now, next); });
test('ページが使うファイルが、すべて FILES にある', () => {
  const used = [...read('index.html').matchAll(/(?:src|href)="(?!https?:|#)([^"]+)"/g)].map(m => m[1]);
  for (const d of ['js', 'css']) used.push(...readdirSync(new URL('../' + d, import.meta.url)).map(f => `${d}/${f}`));
  used.push(...JSON.parse(read('manifest.webmanifest')).icons.map(i => i.src));
  assert.deepEqual([...new Set(used)].filter(f => !FILES.includes(f)), []);
});
