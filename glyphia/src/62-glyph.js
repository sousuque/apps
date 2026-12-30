/* 字の見せ方：SVG と canvas */
const vbOf=cp=>{const b=cellOf(cp);return`-30 ${-b.y1-30} 1060 1060`};
const glyphSVG=(cp,g)=>`<svg class="g" viewBox="${vbOf(cp)}" aria-hidden="true"><path d="${pathD(g.c)}"/></svg>`;
/* 逆斜線は、日本語の書体では円記号に見えるので、等幅の書体で出す */
const smpHTML=cp=>`<span class="smp${cp===0x5c?' bs':''}" aria-hidden="true">${esc(chr(cp))}</span>`;
const faceOf=(cp,g)=>hasShape(g)?glyphSVG(cp,g):smpHTML(cp);
const SNAME={none:'まだ',fix:'直す',done:'できた'};
const nameOf=cp=>chr(cp)+(HINT.has(cp)?`（${HINT.get(cp)}）`:'');
const PATH2=new WeakMap();
/** 輪郭 → Path2D（座標はそのまま。上下は描く側で返す） */
function path2(cs){let p=PATH2.get(cs);if(!p){p=new Path2D();for(const c of cs){p.moveTo(c[0].x,c[0].y);for(const[,a,b,e]of segsOf(c))a?p.bezierCurveTo(a.x,a.y,b.x,b.y,e.x,e.y):p.lineTo(e.x,e.y);p.closePath()}PATH2.set(cs,p)}return p}
const loopPath=L=>{const p=new Path2D();L.forEach((q,i)=>i?p.lineTo(q.x,q.y):p.moveTo(q.x,q.y));p.closePath();return p};
/* 起動画面と版の履歴に出す見本。字を横に並べた SVG にする */
function thumbOf(doc){const cps=charsOf(doc.set).filter(c=>hasShape(doc.glyphs[hex(c)])),pick=[...new Set([...cpsOf('あAいa').filter(c=>cps.includes(c)),...cps])].slice(0,2);return pick.map(c=>{const g=doc.glyphs[hex(c)],m=metrics(c,g,doc.def);return{d:pathD(cleanOf(g.c).c,m.dx),w:m.adv}})}
function thumbSVG(t){if(!Array.isArray(t)||!t.length)return'';let x=0;const s=t.map(q=>{const r=/^[MCLZ\d .-]*$/.test(q.d)?`<path transform="translate(${+x||0} 0)" d="${q.d}"/>`:'';x+=+q.w||0;return r}).join('');return`<svg viewBox="-20 -920 ${x+40} 1080" aria-hidden="true">${s}</svg>`}
