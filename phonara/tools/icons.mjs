/* icon-192.png と icon-512.png を作り直す。node phonara/tools/icons.mjs（形を変えたときだけ使う） */
import { copyFileSync } from 'node:fs';
import { start } from '../../arborant/tests/lib.mjs';
const B = await start(), BARS = [[5, 13, 6], [9, 9, 14], [13, 12, 8], [17, 5, 22], [21, 10, 12], [25, 13, 6]];
for (const n of [192, 512]) {
  const p = await B.open(null, { width: n, height: n });
  /* 端まで塗り、形は中央の 6 割に収める（端末がどの形に切り抜いても欠けないように） */
  await p.ev((n, BARS) => { document.body.style.margin = 0; document.body.innerHTML = `<svg width="${n}" height="${n}" viewBox="0 0 32 32" style="display:block"><rect width="32" height="32" fill="#141619"/><g transform="translate(6.6 6.4) scale(.6)" stroke="#8ec5d3" stroke-width="2.2" stroke-linecap="round" fill="none">${BARS.map(([x, y, h]) => `<path d="M${x + .6} ${y}v${h}"/>`).join('')}</g></svg>`; }, n, BARS);
  copyFileSync(await p.shot('icon' + n), new URL(`../icon-${n}.png`, import.meta.url));
}
await B.stop(); process.exit(0);
