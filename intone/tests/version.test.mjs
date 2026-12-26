// サービスワーカーの版と、残すファイルのもれを確かめる
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { version } from '../tools/version.mjs';

test('sw.js の版が、いまの中身と合っている', () => { const { now, want } = version(); assert.equal(now, want, 'ファイルを直したら node intone/tools/version.mjs を動かす'); });
test('アプリが読むファイルが、すべて端末に残る', () => {
  const root = new URL('../', import.meta.url), { files } = version(), all = fs.readdirSync(root).filter(f => /\.(js|png|webmanifest)$/.test(f) && f !== 'sw.js');
  assert.deepEqual([...files].sort(), ['./', ...all].sort());
  const m = JSON.parse(fs.readFileSync(new URL('manifest.webmanifest', root), 'utf8')); for (const i of m.icons) { const b = fs.readFileSync(new URL(i.src, root)); assert.equal(`${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`, i.sizes); }
});
