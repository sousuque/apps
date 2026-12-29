// icon.svg から icon-192.png と icon-512.png を作る（手元の Chrome を使う）：node vertexia/tools/icons.mjs
import fs from 'node:fs';
import { start } from '../tests/lib.mjs';
const svg = fs.readFileSync(new URL('../icon.svg', import.meta.url), 'utf8'), B = await start(), p = await B.open('/blank');
for (const n of [192, 512]) { const u = await p.ev(async (s, n) => { const i = new Image(); i.src = 'data:image/svg+xml,' + encodeURIComponent(s.replace('<svg ', '<svg width="512" height="512" ')); await i.decode(); const c = document.createElement('canvas'); c.width = c.height = n; c.getContext('2d').drawImage(i, 0, 0, n, n); return c.toDataURL('image/png'); }, svg, n); fs.writeFileSync(new URL(`../icon-${n}.png`, import.meta.url), Buffer.from(u.split(',')[1], 'base64')); }
await B.stop(); process.exit(0);
