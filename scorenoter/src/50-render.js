/* =========================================================
   描く：組版の命令 → SVG・PDF・canvas
   ========================================================= */
const f3=v=>+v.toFixed(3),esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"})[c]);
/* 命令を、描く先 T の関数に渡す。glyph(名前, 行列) path(点列) line rect text */
function runOps(ops,T){for(const o of ops)switch(o[0]){
  case"g":{const k=o[4]/250;T.glyph(o[1],[k,0,0,k,o[2],o[3]]);break}
  case"gs":T.glyph(o[1],[o[4]/250*4,0,0,o[5]/250,o[2],o[3]]);break;                    /* 縦に伸ばすかっこ */
  case"gv":{const k=o[4]/250;T.glyph(o[1],[0,-k,k,0,o[2],o[3]]);break}                 /* 90° 回す */
  case"l":T.line(o[1],o[2],o[3],o[4],o[5]);break;
  case"d":for(let y=o[2];y<o[4];y+=1)T.line(o[1],y,o[3],Math.min(y+.5,o[4]),o[5]);break;
  case"r":T.rect(o[1],o[2],o[3],o[4]);break;case"p":T.path(o[1]);break;case"t":T.text(o);break}}

/* ---------- SVG ---------- */
function svgGroups(items,fam,outline){
  const out=[];for(const g of items){let s="";runOps(g.ops,{
      glyph:(n,m)=>{s+=`<use href="#g-${n}" transform="matrix(${m.map(v=>+v.toFixed(5)).join(" ")})"/>`},
      line:(a,b,c,d,w)=>{s+=`<path d="M${f3(a)} ${f3(b)}L${f3(c)} ${f3(d)}" stroke="currentColor" stroke-width="${w}"/>`},
      rect:(x,y,w,h)=>{s+=`<rect x="${f3(x)}" y="${f3(y)}" width="${f3(w)}" height="${f3(h)}"/>`},
      path:p=>{s+=`<path d="${p.map(c=>c[0]+c.slice(1).map(f3).join(" ")).join("")}"/>`},
      text:o=>{const[,t,x,y,z,a,st]=o;if(outline){s+=`<path d="${textPath(t,st,fam).map(c=>c[0]+c.slice(1).map((v,i)=>f3(i%2?y+v*z:x+(v-textW(t,st,fam)*a)*z)).join(" ")).join("")}"/>`;return}
        s+=`<text x="${f3(x)}" y="${f3(y)}" font-size="${z}"${a?` text-anchor="${a===1?"end":"middle"}"`:""}${/i/.test(st||"")?' font-style="italic"':""}${/b/.test(st||"")?' font-weight="700"':""} xml:space="preserve">${esc(t)}</text>`}});
    out.push(`<g${g.cls?` class="${g.cls}"`:""}${g.id!=null&&!outline?` data-e="${g.id}"`:""}${g.n!=null&&!outline?` data-n="${g.n}"`:""}${g.k&&!outline?` data-k="${g.k}"`:""}${g.sl!=null&&!outline?` data-sl="${g.sl}"`:""} transform="translate(${f3(g.x)} ${f3(g.y)})${g.s!==1?` scale(${+g.s.toFixed(5)})`:""}">${s}</g>`)}
  return out.join("");
}
const glyphDefs=names=>[...names].map(n=>`<path id="g-${n}" d="${GLYPHS[n][5]}"/>`).join("");
const usedGlyphs=pg=>{const s=new Set();for(const g of pg.items)runOps(g.ops,{glyph:n=>s.add(n),line(){},rect(){},path(){},text(){}});return s};
/* 画面用。記号の定義はページの外に 1 つだけ置く */
const pageSVG=(pg,fam)=>`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${f3(pg.w)} ${f3(pg.h)}" fill="currentColor" font-family="${esc(FONTS[fam]||FONTS.mincho).replace(/&quot;/g,"'")}">${svgGroups(pg.items,fam)}</svg>`;
/* ファイル用。文字は輪郭にする */
const fileSVG=(pg,fam,title,bg)=>`<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${f3(pg.w)}mm" height="${f3(pg.h)}mm" viewBox="0 0 ${f3(pg.w)} ${f3(pg.h)}" fill="#000" color="#000"><title>${esc(title)}</title><defs>${glyphDefs(usedGlyphs(pg))}</defs>${bg?`<rect width="100%" height="100%" fill="#fff"/>`:""}${svgGroups(pg.items,fam,typeof document!=="undefined")}</svg>`;

/* ---------- 文字の輪郭：大きく描いた字のふちをたどる。単位は文字の大きさ 1 ---------- */
const TRACE=220,charCache=new Map();
function traceAlpha(A,w,h){
  /* 4 点の升ごとに、濃さ 50% の境目を線でつなぐ */
  const at=(x,y)=>x<0||y<0||x>=w||y>=h?0:A[y*w+x],next=new Map(),E=(x,y,v)=>((y+1)*(w+2)+x+1)*2+v,pos=new Map(),T=127.5;
  const hz=(x,y)=>{const k=E(x,y,0);if(!pos.has(k)){const a=at(x,y),b=at(x+1,y);pos.set(k,[x+(T-a)/(b-a),y])}return k},vt=(x,y)=>{const k=E(x,y,1);if(!pos.has(k)){const a=at(x,y),b=at(x,y+1);pos.set(k,[x,y+(T-a)/(b-a)])}return k};
  for(let y=-1;y<h;y++)for(let x=-1;x<w;x++){const c=(at(x,y)>T?8:0)|(at(x+1,y)>T?4:0)|(at(x+1,y+1)>T?2:0)|(at(x,y+1)>T?1:0);if(!c||c===15)continue;
    const t=()=>hz(x,y),b=()=>hz(x,y+1),l=()=>vt(x,y),r=()=>vt(x+1,y),L=(p,q)=>next.set(p,q);
    switch(c){case 1:L(b(),l());break;case 2:L(r(),b());break;case 3:L(r(),l());break;case 4:L(t(),r());break;case 5:L(t(),l());L(b(),r());break;case 6:L(t(),b());break;case 7:L(t(),l());break;case 8:L(l(),t());break;case 9:L(b(),t());break;case 10:L(l(),b());L(r(),t());break;case 11:L(r(),t());break;case 12:L(l(),r());break;case 13:L(b(),r());break;case 14:L(l(),b());break}}
  const loops=[];while(next.size){const s=next.keys().next().value,q=[];let k=s;while(next.has(k)){q.push(pos.get(k));const n=next.get(k);next.delete(k);k=n}if(q.length>3)loops.push(q)}return loops;
}
function simplify(q,eps){const keep=new Uint8Array(q.length),n=q.length;let far=0,fd=0;for(let i=1;i<n;i++){const d=Math.hypot(q[i][0]-q[0][0],q[i][1]-q[0][1]);if(d>fd){fd=d;far=i}}keep[0]=keep[far]=1;
  const st=[[0,far],[far,n]];while(st.length){const[a,b]=st.pop(),p=q[a],r=q[b%n],dx=r[0]-p[0],dy=r[1]-p[1],l=Math.hypot(dx,dy)||1;let m=0,k=-1;for(let i=a+1;i<b;i++){const d=Math.abs((q[i][0]-p[0])*dy-(q[i][1]-p[1])*dx)/l;if(d>m){m=d;k=i}}if(m>eps){keep[k]=1;st.push([a,k],[k,b])}}return q.filter((_,i)=>keep[i])}
function charPath(ch,st,fam){
  const key=(st||"")+fam+ch;if(charCache.has(key))return charCache.get(key);const W=TRACE*2,H=TRACE*2,cv=document.createElement("canvas");cv.width=W;cv.height=H;const cx=cv.getContext("2d",{willReadFrequently:true});cx.font=cssFont(TRACE,st,fam);cx.textBaseline="alphabetic";const ox=TRACE*.4,oy=TRACE*1.35;cx.fillText(ch,ox,oy);
  const d=cx.getImageData(0,0,W,H).data,A=new Uint8Array(W*H);for(let i=0;i<A.length;i++)A[i]=d[i*4+3];const out=[];
  for(const l of traceAlpha(A,W,H)){const q=simplify(l,.12);if(q.length<3)continue;q.forEach((p,i)=>out.push([i?"L":"M",(p[0]+.5-ox)/TRACE,(p[1]+.5-oy)/TRACE]));out.push(["Z"])}charCache.set(key,out);return out;
}
/* 文字の並び（詰めを保つため、位置は前までの文字列の幅で決める） */
const textChars=(t,st,fam)=>{const out=[];let p="";for(const ch of t){if(ch.trim())out.push([ch,textW(p+ch,st,fam)-textW(ch,st,fam)]);p+=ch}return out};
function textPath(t,st,fam){return textChars(t,st,fam).flatMap(([ch,x])=>charPath(ch,st,fam).map(c=>c.length>1?[c[0],c[1]+x,c[2]]:c))}

/* ---------- PNG（canvas） ---------- */
const path2d={};
function drawPage(cx,pg,fam,scale,bg,ink="#000"){
  cx.setTransform(1,0,0,1,0,0);if(bg){cx.fillStyle="#fff";cx.fillRect(0,0,cx.canvas.width,cx.canvas.height)}cx.fillStyle=cx.strokeStyle=ink;
  for(const g of pg.items){const S=()=>cx.setTransform(scale*g.s,0,0,scale*g.s,scale*g.x,scale*g.y);S();runOps(g.ops,{
    glyph:(n,m)=>{cx.transform(...m);cx.fill(path2d[n]=path2d[n]||new Path2D(GLYPHS[n][5]));S()},line:(a,b,c,d,w)=>{cx.lineWidth=w;cx.beginPath();cx.moveTo(a,b);cx.lineTo(c,d);cx.stroke()},rect:(x,y,w,h)=>cx.fillRect(x,y,w,h),
    path:p=>{cx.beginPath();for(const c of p)c[0]==="M"?cx.moveTo(c[1],c[2]):c[0]==="L"?cx.lineTo(c[1],c[2]):c[0]==="C"?cx.bezierCurveTo(...c.slice(1)):cx.closePath();cx.fill()},
    text:([,t,x,y,z,a,st])=>{cx.transform(z/100,0,0,z/100,x,y);cx.font=cssFont(100,st,fam);cx.textAlign=a===1?"right":a?"center":"left";cx.fillText(t,0,0);S()}})}
}
async function pagePNG(pg,fam,dpi,bg){const k=dpi/25.4,cv=document.createElement("canvas");cv.width=Math.round(pg.w*k);cv.height=Math.round(pg.h*k);const cx=cv.getContext("2d");if(!cx)throw new Error("canvas");drawPage(cx,pg,fam,k,bg);const b=await new Promise(r=>cv.toBlob(r,"image/png"));if(!b)throw new Error("canvas");return b}

/* ---------- PDF。線も記号も文字も線画。記号と文字は 1 度だけ書いて使い回す ---------- */
async function deflate(u8){if(typeof CompressionStream==="undefined")return null;return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer())}
async function writePDF(pages,title){
  const enc=new TextEncoder(),n=v=>{const s=v.toFixed(4);return s.indexOf(".")<0?s:s.replace(/\.?0+$/,"")||"0"},K=72/25.4,forms=new Map(),objs=[];
  const form=(key,body,bb)=>{if(!forms.has(key))forms.set(key,{name:"F"+forms.size,body,bb});return forms.get(key).name};
  const pathOps=(p,k=1)=>{let s="";for(const c of p)s+=c[0]==="Z"?"h\n":c.slice(1).map(v=>n(v*k)).join(" ")+(c[0]==="M"?" m\n":c[0]==="L"?" l\n":" c\n");return s+"f\n"};
  const parse=d=>[...d.matchAll(/([MLCZ])([^MLCZ]*)/g)].map(m=>[m[1],...(m[2].trim()?m[2].trim().split(/[\s,]+/).map(Number):[])]);
  const contents=pages.map(({pg,fam})=>{let s=`${n(K)} 0 0 ${n(-K)} 0 ${n(pg.h*K)} cm\n0 g 0 G\n`;
    for(const g of pg.items){if(!g.ops.length)continue;s+=`q ${n(g.s)} 0 0 ${n(g.s)} ${n(g.x)} ${n(g.y)} cm\n`;runOps(g.ops,{
      glyph:(k,m)=>{const G=GLYPHS[k],f=form("g:"+k,pathOps(parse(G[5])),[G[1]-1,G[2]-1,G[3]+1,G[4]+1]);s+=`q ${m.map(v=>v.toFixed(6).replace(/\.?0+$/,"")||"0").join(" ")} cm /${f} Do Q\n`},
      line:(a,b,c,d,w)=>{s+=`${n(w)} w ${n(a)} ${n(b)} m ${n(c)} ${n(d)} l S\n`},rect:(x,y,w,h)=>{s+=`${n(x)} ${n(y)} ${n(w)} ${n(h)} re f\n`},path:p=>{s+=pathOps(p)},
      text:([,t,x,y,z,a,st])=>{const x0=x-textW(t,st,fam)*a*z;for(const[ch,dx]of textChars(t,st,fam)){const p=charPath(ch,st,fam);if(!p.length)continue;const f=form("t:"+(st||"")+fam+ch,pathOps(p,1000),[-500,-1500,2000,1000]);s+=`q ${(z/1000).toFixed(6)} 0 0 ${(z/1000).toFixed(6)} ${n(x0+dx*z)} ${n(y)} cm /${f} Do Q\n`}}});s+="Q\n"}
    return s});
  /* 1 目録 2 ページの一覧 3 情報 4 資源、続いて記号、ページ */
  const F=[...forms.values()],fo=5,po=fo+F.length,hex=[...("\ufeff"+title)].flatMap(c=>{const u=[];for(let i=0;i<c.length;i++)u.push(c.charCodeAt(i).toString(16).padStart(4,"0"));return u}).join("");
  const stream=async(dict,body)=>{const raw=enc.encode(body),z=await deflate(raw),d=z||raw;return[enc.encode(`<<${dict}${z?"/Filter/FlateDecode":""}/Length ${d.length}>>\nstream\n`),d,enc.encode("\nendstream")]};
  objs[1]=[enc.encode("<</Type/Catalog/Pages 2 0 R/Lang(ja)>>")];objs[2]=[enc.encode(`<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_,i)=>po+i*2+" 0 R").join(" ")}]>>`)];objs[3]=[enc.encode(`<</Title<${hex}>/Creator(ScoreNoter)/Producer(ScoreNoter)>>`)];objs[4]=[enc.encode(`<</XObject<<${F.map((f,i)=>`/${f.name} ${fo+i} 0 R`).join("")}>>>>`)];
  for(let i=0;i<F.length;i++)objs[fo+i]=await stream(`/Type/XObject/Subtype/Form/BBox[${F[i].bb.join(" ")}]/Resources<<>>`,F[i].body);
  for(let i=0;i<pages.length;i++){const{pg}=pages[i];objs[po+i*2]=[enc.encode(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${n(pg.w*K)} ${n(pg.h*K)}]/Resources 4 0 R/Contents ${po+i*2+1} 0 R>>`)];objs[po+i*2+1]=await stream("",contents[i])}
  const parts=[],off=[];let len=0;const push=u=>{parts.push(u);len+=u.length};push(new Uint8Array([37,80,68,70,45,49,46,53,10,37,226,227,207,211,10]));
  for(let i=1;i<objs.length;i++){off[i]=len;push(enc.encode(`${i} 0 obj\n`));objs[i].forEach(push);push(enc.encode("\nendobj\n"))}
  const xr=len;push(enc.encode(`xref\n0 ${objs.length}\n0000000000 65535 f \n${off.slice(1).map(o=>String(o).padStart(10,"0")+" 00000 n \n").join("")}trailer\n<</Size ${objs.length}/Root 1 0 R/Info 3 0 R>>\nstartxref\n${xr}\n%%EOF\n`));
  return new Blob(parts,{type:"application/pdf"});
}
