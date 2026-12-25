/* 読み取った楽譜を、元の画像と同じ場所に描く。座標はページの画素 */
const G2=new Map(),glyph=k=>{let p=G2.get(k);if(!p)G2.set(k,p=new Path2D(GLYPH[k]));return p};
function putG(c,k,x,y,s,sx=1){c.save();c.translate(x,y);c.scale(s/250*sx,s/250);c.fill(glyph(k));c.restore()}
const LWID={stem:.13,leger:.16,staff:.13,bar:.16,thick:.5};
const rowF=(doc,m,row)=>{const S=doc.sys[m.sys];return S.rows[row]&&S.rows[row].f};
const yAt=(f,x,p)=>staffY(f,clampN(x,f.x0,f.x1))+(4-p)*staffS(f,x)/2;
/** 音符の、描くときの形（棒の先・けた）を決める */
function shapes(doc,mi){const m=doc.ms[mi],R=new Map(),G=new Map();
  const multi=new Map();for(const e of m.ev)if(!e.g){const s=multi.get(e.row)||new Set();s.add(e.v||0);multi.set(e.row,s)}
  for(const e of m.ev){const f=rowF(doc,m,e.row);if(!f)continue;const s=staffS(f,e.x)*(e.g?.62:1),o={f,s,x:e.x};
    if(e.k==='r'){const mv=(multi.get(e.row)||[]).size>1,b=e.mr||e.d===1?6:4;o.p=e.mr?6:e.y0!=null?e.y0:mv?(e.v?b-4:b+4):b;R.set(e,o);continue}
    const ps=e.h.map(h=>h.p),hi=Math.max(...ps),lo=Math.min(...ps),sd=e.sd||((hi+lo)/2<4?1:-1);o.sd=sd;const w=.59;
    /* 2 度で並ぶ符頭は、棒の反対側へ */
    const L=[...e.h].sort((a,b)=>sd>0?a.p-b.p:b.p-a.p);let pv=null,flip=0;o.hx=new Map();for(const h of L){flip=pv!=null&&Math.abs(h.p-pv)===1&&!flip?1:0;o.hx.set(h,e.x+(flip?sd*2*w*s*.96:0));pv=h.p}
    o.sx=e.x+sd*w*s-(sd>0?LWID.stem*s/2:-LWID.stem*s/2);o.near=yAt(f,e.x,sd>0?lo:hi);const far=sd>0?hi:lo,len=3.5+(e.d>=32?.6:0);o.tip=yAt(f,e.x,far)-sd*len*s;const mid=yAt(f,e.x,4);if(!e.g&&!e.bm&&(sd>0?o.tip>mid:o.tip<mid)&&Math.abs(far-4)>7)o.tip=mid;R.set(e,o);
    if(e.bm&&e.d>=8){const k=e.row+'.'+e.bm+'.'+(e.g||0);if(!G.has(k))G.set(k,[]);G.get(k).push(e)}}
  const beams=[];for(const g of G.values()){if(g.length<2){R.get(g[0]).fl=1;continue}g.sort((a,b)=>a.x-b.x);const a=R.get(g[0]),b=R.get(g[g.length-1]),s=a.s,mix=g.some(e=>R.get(e).sd!==a.sd);let sl=clampN((b.tip-a.tip)/(b.sx-a.sx||1),-.18,.18);if(mix){const up=g.filter(e=>R.get(e).sd>0),dn=g.filter(e=>R.get(e).sd<0),y1=Math.min(...up.map(e=>yAt(R.get(e).f,e.x,Math.max(...e.h.map(h=>h.p))))),y2=Math.max(...dn.map(e=>yAt(R.get(e).f,e.x,Math.min(...e.h.map(h=>h.p)))));sl=0;a.tip=(y1+y2)/2}
    let off=0;if(!mix)for(const e of g){const o=R.get(e),y=a.tip+sl*(o.sx-a.sx);off=a.sd>0?Math.min(off,o.tip-y):Math.max(off,o.tip-y)}const t0=a.tip+off;for(const e of g){const o=R.get(e);o.tip=t0+sl*(o.sx-a.sx);o.bmd=1}beams.push({g,s,sl,sd:a.sd})}
  for(const[e,o]of R)if(e.k==='n'&&e.d>=8&&!o.bmd)o.fl=1;
  return{R,beams}}
const HEAD={1:'head1',2:'head2'},ACC={sharp:'sharp',flat:'flat',nat:'natural',dsharp:'dsharp',dflat:'dflat'};
/** 小節 1 つぶんの音符と休符。pick(e,h) が色を返す */
function drawBar(c,doc,mi,pickCol){const m=doc.ms[mi],{R,beams}=shapes(doc,mi);
  for(const[e,o]of R){const s=o.s,f=o.f,col=pickCol(e,null);c.fillStyle=c.strokeStyle=col;
    if(e.k==='r'){const d=e.mr?1:e.d;putG(c,'rest'+d,e.x-(d===1||d===2?.56:.42)*s,yAt(f,e.x,o.p),s);for(let i=0;i<(e.dots||0);i++){c.beginPath();c.arc(e.x+(1.1+i*.55)*s,yAt(f,e.x,(d===1?o.p-1:o.p+1)),.2*s,0,7);c.fill()}continue}
    const k=HEAD[e.d]||'head4',w=e.d===1?.84:.59;
    for(const h of e.h){const x=o.hx.get(h),y=yAt(f,e.x,h.p);c.fillStyle=pickCol(e,h);putG(c,k,x-w*s,y,s);c.strokeStyle=col;c.lineWidth=LWID.leger*s;
      for(let p=10;p<=h.p;p+=2)line(c,x-(w+.36)*s,yAt(f,e.x,p),x+(w+.36)*s,yAt(f,e.x,p));for(let p=-2;p>=h.p;p-=2)line(c,x-(w+.36)*s,yAt(f,e.x,p),x+(w+.36)*s,yAt(f,e.x,p));
      const dx=Math.max(...o.hx.values());for(let i=0;i<(e.dots||0);i++){c.beginPath();c.arc(dx+(w+.5+i*.55)*s,yAt(f,e.x,h.p%2===0?h.p+1:h.p),.2*s,0,7);c.fill()}}
    /* 臨時記号は、ぶつからないように左へずらす */
    const A=e.h.filter(h=>h.a).sort((a,b)=>b.p-a.p),used=[];for(const h of A){let q=0;while(used.some(u=>u[0]===q&&Math.abs(u[1]-h.p)<6))q++;used.push([q,h.p]);c.fillStyle=pickCol(e,h);putG(c,ACC[h.a],Math.min(...o.hx.values())-(w+1.25+q*1.05)*s,yAt(f,e.x,h.p),s)}
    c.fillStyle=c.strokeStyle=col;if(e.d>1){c.lineWidth=LWID.stem*s;line(c,o.sx,o.near,o.sx,o.tip);if(o.fl)putG(c,`flag${Math.min(64,e.d)}${o.sd>0?'u':'d'}`,o.sx-LWID.stem*s/2,o.tip,s);if(e.g){line(c,o.sx-.8*s,o.tip+o.sd*1.9*s,o.sx+.9*s,o.tip+o.sd*.7*s)}}
    if(e.ar){let y=o.sd>0?o.near+1.1*s:o.near-1.1*s,q=o.sd>0?1:-1;for(const a of e.ar){if(a==='stacc'){c.beginPath();c.arc(e.x,y,.2*s,0,7);c.fill()}else if(a==='tenuto'){c.lineWidth=.16*s;line(c,e.x-.6*s,y,e.x+.6*s,y)}else if(a==='accent')putG(c,'accentA',e.x-.68*s,y+.4*s,s);else{const t=Math.min(o.tip,yAt(f,e.x,8),o.near)-.9*s;putG(c,{marcato:'marcA',fermata:'fermataA',trill:'trill'}[a],e.x-.9*s,t,s);continue}y+=q*1.1*s}}}
  for(const b of beams){const{g,s,sl,sd}=b,t=.5*s;const n=g.map(e=>Math.min(4,Math.log2(e.d)-2)),X=g.map(e=>R.get(e).sx),Y=g.map(e=>R.get(e).tip);c.fillStyle=pickCol(g[0],null);for(let l=0;l<Math.max(...n);l++){const dy=sd*l*.75*s;const seg=(x0,x1)=>{const y=x=>Y[0]+sl*(x-X[0])+dy;c.beginPath();c.moveTo(x0,y(x0));c.lineTo(x1,y(x1));c.lineTo(x1,y(x1)+sd*t);c.lineTo(x0,y(x0)+sd*t);c.fill()};
      for(let i=0;i<g.length;i++){if(n[i]<=l)continue;if(i+1<g.length&&n[i+1]>l)seg(X[i],X[i+1]);else if(!(i>0&&n[i-1]>l))seg(X[i],X[i]+(i===0?1:-1)*1.1*s)}}}
  /* 8va・8vb の点線 */
  const O=[...R].filter(([e])=>e.oc).sort((a,b)=>a[0].x-b[0].x);for(const d of[1,-1])for(const row of new Set(O.map(([e])=>e.row))){const L=O.filter(([e])=>e.row===row&&e.oc===d);if(!L.length)continue;const s=L[0][1].s,ys=L.flatMap(([e,o])=>[o.tip,o.near,yAt(o.f,e.x,d>0?9:-1)]),y=d>0?Math.min(...ys)-1.8*s:Math.max(...ys)+1.8*s;c.fillStyle=c.strokeStyle=pickCol(L[0][0],null);c.font=`italic ${1.7*s}px "Times New Roman",serif`;c.textBaseline='middle';const x=L[0][0].x-.6*s;c.fillText('8',x,y);c.lineWidth=.13*s;c.setLineDash([.5*s,.5*s]);line(c,x+1.2*s,y,L[L.length-1][0].x+.8*s,y);c.setLineDash([])}
  /* 連符の数字 */
  const T=new Map();for(const[e,o]of R)if(e.tu&&e.tid){if(!T.has(e.tid))T.set(e.tid,[]);T.get(e.tid).push([e,o])}
  for(const g of T.values()){g.sort((a,b)=>a[0].x-b[0].x);const s=g[0][1].s,x=(g[0][0].x+g[g.length-1][0].x)/2,up=(g[0][1].sd||1)>0,ys=g.map(([e,o])=>e.k==='r'?yAt(o.f,e.x,up?9:-1):o.tip),y=up?Math.min(...ys)-1.4*s:Math.max(...ys)+1.4*s;c.fillStyle=pickCol(g[0][0],null);const k=GLYPH['tu'+g[0][0].tu[0]]?'tu'+g[0][0].tu[0]:'tu3';putG(c,k,x-.45*s,y+.6*s,s)}
  return R}
function line(c,a,b,d,e){c.beginPath();c.moveTo(a,b);c.lineTo(d,e);c.stroke()}
const KEYPOS={s:[8,5,9,6,3,7,4],f:[4,7,3,6,2,5,1]};
function drawKey(c,f,key,clef,x,s){const n=Math.abs(key),P=key>0?KEYPOS.s:KEYPOS.f,off=clef==='F'?-2:clef==='C3'?-1:clef==='C4'?1:0;for(let i=0;i<n;i++){let p=P[i]+off;if(clef==='C4'&&key>0&&p>8)p-=7;putG(c,key>0?'sharp':'flat',x+i*s*1.0,yAt(f,x,p),s)}return n*s*1.0}
function drawTime(c,f,ts,x,s){if(ts.sym){putG(c,ts.sym==='cut'?'tsCut':'tsC',x,yAt(f,x,4),s);return 1.8*s}const w=t=>String(t).length*1.75,W=Math.max(w(ts.n),w(ts.d));for(const[v,p]of[[ts.n,6],[ts.d,2]])[...String(v)].forEach((d,i)=>putG(c,'ts'+d,x+((W-w(v))/2+i*1.75)*s,yAt(f,x,p),s));return W*s}
const CG={G:['gClef',2],G8:['gClef8vb',2],F:['fClef',6],C1:['cClef',0],C2:['cClef',2],C3:['cClef',4],C4:['cClef',6]};
/** 五線・小節線・音部記号など、音符以外 */
function drawFrame(c,doc,si,col){const S=doc.sys[si];c.strokeStyle=c.fillStyle=col;const ms=[];doc.ms.forEach((m,i)=>{if(m.sys===si)ms.push([m,i])});const rows=S.rows.filter(Boolean);
  for(const r of S.rows){if(!r)continue;const f=r.f;c.lineWidth=Math.max(.8,LWID.staff*f.s);for(let k=0;k<5;k++){c.beginPath();const st=f.s*3;for(let x=f.x0;;x=Math.min(f.x1,x+st)){const y=yAt(f,x,k*2);x===f.x0?c.moveTo(x,y):c.lineTo(x,y);if(x>=f.x1)break}c.stroke()}
    const s=f.s,cg=CG[r.clef]||CG.G;putG(c,cg[0],f.x0+.6*s,yAt(f,f.x0,cg[1]),s);let x=f.x0+3.9*s;x+=drawKey(c,f,r.key||0,r.clef,x,s);const m0=ms[0]&&ms[0][0];if(m0&&m0.ts)drawTime(c,f,m0.ts,Math.max(x+.4*s,Math.min(m0.x0-2.2*s,x+2*s)),s)}
  const a=rows[0],b=rows[rows.length-1];if(!a)return;const bar=(x,t,left)=>{const s=S.s;const v=(x,w)=>{c.lineWidth=w*s;for(let i=0;i<rows.length;i++){const f=rows[i].f,j=doc.parts.some(p=>p.rows.length>1&&p.rows.includes(S.rows.indexOf(rows[i]))&&p.rows.includes(S.rows.indexOf(rows[i+1])));line(c,x,yAt(f,x,8)-c.lineWidth*0,x,rows[i+1]&&(j||t==='sys')?yAt(rows[i+1].f,x,8):yAt(f,x,0))}},dots=x=>{for(const r of rows)for(const p of[3,5]){c.beginPath();c.arc(x,yAt(r.f,x,p),.22*s,0,7);c.fill()}};
    if(t==='S'){v(x+.25*s,.5);v(x+.85*s,.16);dots(x+1.35*s)}else if(t==='final'||t==='E'){v(x-.85*s,.16);v(x-.2*s,.5);if(t==='E')dots(x-1.35*s)}else if(t==='dbl'){v(x-.5*s,.16);v(x,.16)}else v(x,.16)};
  if(rows.length>1)bar(S.x0,'sys');ms.forEach(([m,i],k)=>{if(m.vol){const y=yAt(a.f,m.x0,18),st=!i||doc.ms[i-1].vol!==m.vol||doc.ms[i-1].sys!==si;c.lineWidth=.14*S.s;line(c,m.x0+.2*S.s,y,m.x1-.2*S.s,y);if(st){line(c,m.x0+.2*S.s,y,m.x0+.2*S.s,y+1.8*S.s);c.font=`${1.7*S.s}px "Times New Roman",serif`;c.textBaseline='alphabetic';c.fillText(m.vol+'.',m.x0+.7*S.s,y+1.6*S.s)}}if(m.bl==='S')bar(k?m.x0:m.x0-1.6*S.s,'S');bar(m.x1,m.br||'');if(k&&(m.key!=null||m.ts))for(const r of rows){let x=m.x0+.6*S.s;if(m.key!=null)x+=drawKey(c,r.f,m.key,r.clef,x,r.f.s)+.4*S.s;if(m.ts)drawTime(c,r.f,m.ts,x,r.f.s)}for(const q of m.clefs){const r=S.rows[q.row];if(r){const g=CG[q.c];putG(c,g[0],q.x-1*S.s,yAt(r.f,q.x,g[1]),r.f.s*.72)}}})}
/** タイとスラー */
function drawArcs(c,doc,pg,col,sh){const pos=new Map();for(const[mi,R]of sh)for(const[e,o]of R)if(e.k==='n')pos.set(e.id,[e,o,doc.ms[mi].sys]);c.fillStyle=col;
  const arc=(x0,y0,x1,y1,d,s)=>{const h=Math.min(2.4,.5+Math.abs(x1-x0)/s*.12)*s*d,w=(x1-x0)*.25;c.beginPath();c.moveTo(x0,y0);c.bezierCurveTo(x0+w,y0-h,x1-w,y1-h,x1,y1);c.bezierCurveTo(x1-w,y1-h+.22*s*d,x0+w,y0-h+.22*s*d,x0,y0);c.fill()};
  const L=[...pos.values()].sort((a,b)=>a[2]-b[2]||a[0].x-b[0].x);
  for(const[e,o,si]of L)for(const h of e.h)if(h.t){const n=L.find(([q,,s])=>s===si&&q.row===e.row&&q.x>e.x+o.s*.5&&q.h.some(k=>k.p===h.p)),d=o.sd>0&&h.p<=4||e.h.length>1&&h.p===Math.min(...e.h.map(k=>k.p))?-1:1,y=yAt(o.f,e.x,h.p)-d*.55*o.s,x1=n?n[0].x-.4*o.s:o.f.x1;arc(e.x+.4*o.s,y,x1,yAt(o.f,Math.min(x1,o.f.x1),h.p)-d*.55*o.s,d,o.s)}
  for(const[a,b]of doc.slurs||[]){const p=pos.get(a),q=pos.get(b);if(!p||!q||p[2]!==q[2])continue;const d=p[1].sd>0?-1:1,y=(e,o)=>(d>0?Math.min(o.near,yAt(o.f,e.x,Math.max(...e.h.map(h=>h.p)))):Math.max(o.near,yAt(o.f,e.x,Math.min(...e.h.map(h=>h.p)))))-d*.9*o.s;arc(p[0].x,y(p[0],p[1]),q[0].x,y(q[0],q[1]),d,p[1].s)}}
