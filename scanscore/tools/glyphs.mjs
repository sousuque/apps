// ScoreNoter が持っている Bravura の輪郭から、画面に描く記号だけを抜き出す（node tools/glyphs.mjs）
import fs from 'node:fs';
const src=fs.readFileSync(new URL('../../scorenoter/src/10-glyphs.js',import.meta.url),'utf8');
const W='gClef gClef8vb fClef cClef ts0 ts1 ts2 ts3 ts4 ts5 ts6 ts7 ts8 ts9 tsC tsCut head1 head2 head4 flag8u flag8d flag16u flag16d flag32u flag32d flag64u flag64d flat natural sharp dsharp dflat rest1 rest2 rest4 rest8 rest16 rest32 rest64 fermataA accentA marcA trill tu3 tu5 tu6 tu7 tu9'.split(' ');
const G=new Function(src+';return GLYPHS')(),o=W.map(k=>{const g=G[k];if(!g)throw new Error('ない: '+k);return`${k}:"${g[5].replace(/([ML]?)(-?\d+) (-?\d+)/g,'$1$2 $3')}"`});
fs.writeFileSync(new URL('../src/60-glyphs.js',import.meta.url),`/* 記号の輪郭。tools/glyphs.mjs が作る。直接書き換えない。250 で譜線の間隔 1 つ、y は下向き
   Based on Bravura, Copyright (c) 2015, Steinberg Media Technologies GmbH, with Reserved Font Name "Bravura".
   Licensed under the SIL Open Font License, Version 1.1（licenses/Bravura-OFL.txt） */
const GLYPH={${o.join(',\n')}};\n`);console.log(o.join('').length);
