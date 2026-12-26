// 記号の輪郭（js/glyphs.js）を、ScoreNoter のものから作り直す：node standia/tools/glyphs.mjs
import fs from "node:fs";
const src = fs.readFileSync(new URL("../../scorenoter/src/10-glyphs.js", import.meta.url), "utf8"), G = new Function(src + ";return GLYPHS")();
const KEEP = "segno coda breath caesura dynF dynM dynP dynR dynS dynZ fermataA accentA marcA tenutoA staccA trill mordent turn downBow upBow sharp flat natural".split(" ");
fs.writeFileSync(new URL("../js/glyphs.js", import.meta.url), `// 記号の輪郭。tools/glyphs.mjs が ScoreNoter のものから作る。直接書き換えない。
// Based on Bravura, Copyright (c) 2015, Steinberg Media Technologies GmbH, with Reserved Font Name "Bravura".
// Licensed under the SIL Open Font License, Version 1.1（licenses/Bravura-OFL.txt）
// 値: [送り幅, x0, y0, x1, y1, 輪郭]。250 で譜線の間隔 1 つ、y は下向き
export const GLYPHS = {
${KEEP.map(k => { if (!G[k]) throw new Error(k + " がありません"); return k + ": " + JSON.stringify(G[k]) + ",\n"; }).join("")}};
`);
