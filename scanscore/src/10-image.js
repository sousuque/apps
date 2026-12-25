/* 画像から五線を見つけ、1 段ずつまっすぐな帯に直す。1 間（線と線のあいだ）= 8px にそろえる */
const PXS=8,STRIP_H=160,TOP=64;               /* 帯の高さと、いちばん上の線の位置 */
const clampN=(v,a,b)=>v<a?a:v>b?b:v,median=a=>{if(!a.length)return 0;const b=[...a].sort((x,y)=>x-y);return b[b.length>>1]};

/** RGBA → 明るさ（透明な所は白） */
function toGray(d,n=d.length>>2){const g=new Uint8Array(n);for(let i=0,j=0;i<n;i++,j+=4){const a=d[j+3];g[i]=a===255?(d[j]*77+d[j+1]*150+d[j+2]*29)>>8:255-(((255-((d[j]*77+d[j+1]*150+d[j+2]*29)>>8))*a)/255|0)}return g}

/** 面積平均で縮める */
function shrink(g,W,H,f){const w=Math.max(1,Math.round(W*f)),h=Math.max(1,Math.round(H*f)),o=new Uint8Array(w*h),sx=W/w,sy=H/h,acc=new Float32Array(w),xs=new Int32Array(w+1);
  for(let i=0;i<=w;i++)xs[i]=Math.min(W,Math.round(i*sx));
  for(let y=0;y<h;y++){const a=Math.min(H-1,Math.round(y*sy)),b=Math.max(a+1,Math.min(H,Math.round((y+1)*sy)));acc.fill(0);
    for(let v=a;v<b;v++){const r=v*W;for(let x=0;x<w;x++){let s=0;const e=Math.max(xs[x]+1,xs[x+1]);for(let u=xs[x];u<e;u++)s+=g[r+u];acc[x]+=s/(e-xs[x])}}
    for(let x=0;x<w;x++)o[y*w+x]=acc[x]/(b-a)+.5}
  return{g:o,W:w,H:h}}

/** 紙の色のむらを消して、インクの濃さ 0〜255 にする */
function inkOf(g,W,H){
  let hist=new Float64Array(256);const st=Math.max(1,Math.floor(Math.sqrt(W*H/2e5)));
  for(let y=0;y<H;y+=st)for(let x=0;x<W;x+=st)hist[g[y*W+x]]++;
  let tot=0;for(const v of hist)tot+=v;let s=0,med=0;while(med<255&&(s+=hist[med])<tot/2)med++;
  if(med<96){const q=new Uint8Array(g.length);for(let i=0;i<g.length;i++)q[i]=255-g[i];g=q}          /* 白黒が逆の画像 */
  const B=Math.max(16,Math.round(Math.min(W,H)/36)),bw=Math.ceil(W/B),bh=Math.ceil(H/B),bg=new Float32Array(bw*bh);
  for(let j=0;j<bh;j++)for(let i=0;i<bw;i++){hist=new Uint32Array(256);let n=0;const y1=Math.min(H,(j+1)*B),x1=Math.min(W,(i+1)*B);for(let y=j*B;y<y1;y+=2)for(let x=i*B;x<x1;x+=2){hist[g[y*W+x]]++;n++}let k=255,c=0;while(k>0&&(c+=hist[k])<n*.25)k--;bg[j*bw+i]=k}
  /* まわりより極端に暗い区画（黒い余白や写真）は、近くの紙の色にならう */
  const sm=new Float32Array(bw*bh);for(let j=0;j<bh;j++)for(let i=0;i<bw;i++){const v=[];for(let b=-2;b<3;b++)for(let a=-2;a<3;a++){const y=j+b,x=i+a;if(y>=0&&x>=0&&y<bh&&x<bw)v.push(bg[y*bw+x])}v.sort((a,b)=>a-b);const m=v[Math.floor(v.length*.6)];sm[j*bw+i]=Math.max(60,bg[j*bw+i]<m*.8?m:bg[j*bw+i]*.5+m*.5)}
  /* いちばん濃いインクの明るさ（紙に対する割合） */
  const rh=new Float64Array(256);for(let y=0;y<H;y+=st)for(let x=0;x<W;x+=st){const b=sm[Math.min(bh-1,y/B|0)*bw+Math.min(bw-1,x/B|0)];rh[clampN(g[y*W+x]/b*200|0,0,255)]++}
  let c=0,k=0;const dark=(()=>{let n=0;for(let i=0;i<140;i++)n+=rh[i];return n})();while(k<140&&(c+=rh[k])<dark*.3)k++;const blk=clampN(k/200,0,.6);
  const o=new Uint8Array(W*H);
  for(let y=0;y<H;y++){const fy=clampN(y/B-.5,0,bh-1),j=fy|0,j1=Math.min(bh-1,j+1),ty=fy-j;for(let x=0;x<W;x++){const fx=clampN(x/B-.5,0,bw-1),i=fx|0,i1=Math.min(bw-1,i+1),tx=fx-i;
    const b=(sm[j*bw+i]*(1-tx)+sm[j*bw+i1]*tx)*(1-ty)+(sm[j1*bw+i]*(1-tx)+sm[j1*bw+i1]*tx)*ty,v=(1-g[y*W+x]/b-.04)/(.96-blk)*255;o[y*W+x]=v<0?0:v>255?255:v}}
  return o}

/** 線の太さと間隔を、縦に見た白黒の長さから見積もる */
function lineScale(ink,W,H,th=105){
  const mx=Math.min(200,H>>2),hs=new Float64Array(mx+2),ht=new Float64Array(mx+2),st=Math.max(1,W/700|0);
  for(let x=0;x<W;x+=st){let y=0,pb=0;while(y<H&&ink[y*W+x]<th)y++;while(y<H){let b=0;while(y<H&&ink[y*W+x]>=th){b++;y++}let w=0;while(y<H&&ink[y*W+x]<th){w++;y++}if(y>=H)break;if(b+w<=mx&&b<=w){hs[b+w]++;if(Math.abs(b-pb)<=1+b*.3)ht[b]++}pb=b}}
  let best=0,s=0;for(let i=4;i<mx;i++){const v=(hs[i-1]+hs[i]*1.5+hs[i+1])*(i<7?.6:1);if(v>best){best=v;s=i}}
  if(!s)return null;let a=0,b=0;for(let i=s-1;i<=s+1;i++){a+=hs[i]*i;b+=hs[i]}s=a/b;
  let t=1,tb=0;for(let i=1;i<s*.45;i++)if(ht[i]>tb){tb=ht[i];t=i}
  return{s,t,n:best*st/W}}

/** 細い横線らしい画素を 1、太い所を 2 にする */
function thinMap(ink,W,H,t,th=105){const m=new Uint8Array(W*H),mx=Math.max(2,Math.ceil(t*1.7+.6));for(let x=0;x<W;x++){let y=0;while(y<H){while(y<H&&ink[y*W+x]<th)y++;const a=y;while(y<H&&ink[y*W+x]>=th)y++;if(y>a){const v=y-a<=mx?1:2;for(let k=a;k<y;k++)m[k*W+x]=v}}}return m}

/** 傾き（ラジアン）。細い線を、少しずつ傾けて横に足し合わせ、いちばん鋭くなる角度を選ぶ */
function skewOf(m,W,H,s,max=.13){
  const pts=[];const st=Math.max(1,Math.ceil(W*H/3e6));for(let y=0;y<H;y+=1)for(let x=(y*7)%st;x<W;x+=st)if(m[y*W+x]===1)pts.push(x-W/2,y);if(pts.length<400)return 0;
  const step=Math.max(2,Math.floor(pts.length/2/60000)*2),score=a=>{const h=new Float32Array(H+400),k=Math.tan(a);for(let i=0;i<pts.length;i+=step){const y=pts[i+1]-pts[i]*k+200;if(y>=0&&y<H+399)h[y|0]++}let r=0;for(const v of h)r+=v*v;return r};
  let b=0,bs=score(0)*1.02;for(let a=-max;a<=max;a+=.004){const v=score(a);if(v>bs){bs=v;b=a}}for(let d=.002;d>.0004;d/=2)for(const q of[-d,d]){const v=score(b+q);if(v>bs){bs=v;b+=q}}return b}
function rotate(g,W,H,a){const c=Math.cos(a),s=Math.sin(a),o=new Uint8Array(W*H).fill(255),cx=W/2,cy=H/2;for(let y=0;y<H;y++)for(let x=0;x<W;x++){const u=(x-cx)*c-(y-cy)*s+cx,v=(x-cx)*s+(y-cy)*c+cy,i=Math.floor(u),j=Math.floor(v);if(i<0||j<0||i>=W-1||j>=H-1)continue;const p=u-i,q=v-j,k=j*W+i;o[y*W+x]=(g[k]*(1-p)+g[k+1]*p)*(1-q)+(g[k+W]*(1-p)+g[k+W+1]*p)*q+.5}return o}
function quarter(g,W,H,n){n=((n%4)+4)%4;for(;n--;){const o=new Uint8Array(W*H);for(let y=0;y<H;y++)for(let x=0;x<W;x++)o[x*H+H-1-y]=g[y*W+x];g=o;[W,H]=[H,W]}return{g,W,H}}

/** 五線を探す。返すのは {xs:[x…], ys:[まん中の線の y…], ss:[間隔…], x0, x1} の並び */
function findStaves(m,W,H,s0,t){
  const sw=Math.max(16,Math.round(s0*3)),n=Math.floor(W/sw),cols=[],QS=[],HS=[];
  for(let i=0;i<n;i++){const x0=i*sw,P=new Float32Array(H+2),Hd=new Float32Array(H+2);HS.push(Hd);for(let y=0;y<H;y++){let c=0,h=0;const r=y*W+x0;for(let x=0;x<sw;x++){const v=m[r+x];if(v===1)c++;else if(v)h++}P[y]=c/Math.max(sw*.35,sw-h);Hd[y]=h/sw}/* 音符などに隠れた所は数えない */
    const Q=new Float32Array(H);const rad=Math.max(1,Math.round(t*.6));for(let y=0;y<H;y++){let v=0;for(let k=-rad;k<=rad;k++)if(y+k>=0&&y+k<H)v+=P[y+k];Q[y]=Math.min(1,v/Math.max(1,t))}QS.push(Q);
    const pk=[];for(let y=1;y<H-1;y++)if(Q[y]>.4&&Q[y]>=Q[y-1]&&Q[y]>Q[y+1]){let a=0,b=0;for(let k=-rad-1;k<=rad+1;k++){const v=P[y+k]||0;a+=v*(y+k);b+=v}const c=a/b;if(pk.length&&c-pk[pk.length-1][0]<s0*.35){if(Q[y]>pk[pk.length-1][1])pk[pk.length-1]=[c,Q[y]]}else pk.push([c,Q[y]])}
    const at=(y,tol)=>{let lo=0,hi=pk.length;while(lo<hi){const q=(lo+hi)>>1;if(pk[q][0]<y-tol)lo=q+1;else hi=q}let b=null;for(let k=lo;k<pk.length&&pk[k][0]<=y+tol;k++)if(!b||Math.abs(pk[k][0]-y)<Math.abs(b[0]-y))b=pk[k];return b};
    const cand=[];for(let a=0;a<pk.length;a++)for(let b=a+1;b<pk.length;b++){const d=pk[b][0]-pk[a][0];if(d<s0*.6)continue;if(d>s0*1.45)break;const L=[pk[a],pk[b]];let miss=0,sc=pk[a][1]+pk[b][1];for(let k=2;k<5;k++){const q=at(pk[a][0]+(L[k-1]?(L[k-1][0]-pk[a][0])/(k-1):d)*k,d*.2);if(q){L.push(q);sc+=q[1]}else{/* 符頭やけたで、すっかり隠れた線は見逃す */const v=Math.round(pk[a][0]+d*k),hid=Math.max(Hd[v]||0,Hd[v-1]||0,Hd[v+1]||0)>.5;L.push(null);miss+=hid?.5:1;if(hid)sc+=.25}}
        if(miss>1||!L[4]&&miss>=1)continue;const g=L.map((q,k)=>q&&[k,q[0]]).filter(Boolean),mx=g.reduce((a,q)=>a+q[0],0)/g.length,my=g.reduce((a,q)=>a+q[1],0)/g.length;let u=0,v=0;for(const q of g){u+=(q[0]-mx)*(q[1]-my);v+=(q[0]-mx)**2}const sp=u/v;let er=0;for(const q of g)er=Math.max(er,Math.abs(q[1]-my-sp*(q[0]-mx)));if(er>sp*.14+.6)continue;
        const up=at(L[0][0]-sp,sp*.15),dn=at(my+sp*(5-mx),sp*.15);cand.push({y:my+sp*(2-mx),s:sp,sc:sc-er/sp-(up?up[1]*.3:0)-(dn?dn[1]*.3:0),six:up&&up[1]>.75||dn&&dn[1]>.75})}
    cand.sort((a,b)=>b.sc-a.sc);const keep=[];for(const c of cand)if(!keep.some(k=>Math.abs(k.y-c.y)<(k.s+c.s)*2.1))keep.push(c);cols.push(keep.sort((a,b)=>a.y-b.y))}
  /* 横につないで種にし、種から左右へ、線の見える所をたどって延ばす（音符やけたで隠れた所は飛び越える） */
  const ch=[];cols.forEach((L,i)=>{for(const c of L){let b=null,bd=1e9;for(const q of ch){const e=q[q.length-1],gap=i-e.i;if(gap<1||gap>6)continue;const f=q[Math.max(0,q.length-5)],sl=e.i>f.i?(e.y-f.y)/(e.i-f.i):0,d=Math.abs(e.y+sl*gap-c.y);if(d<c.s*(.45+.08*gap)&&Math.abs(e.s-c.s)<c.s*.16&&d<bd){bd=d;b=q}}const o={i,...c};if(b)b.push(o);else ch.push([o])}});
  const F=[];F.tab=0;
  const grow=(q,s)=>{const got=new Map(),near=(Q,y,r)=>{let v=0,p=0,c=0;for(let k=Math.max(0,Math.floor(y-r));k<=Math.min(H-1,Math.ceil(y+r));k++){v=Math.max(v,Q[k]);p+=Q[k]*Q[k]*k;c+=Q[k]*Q[k]}return[v,c?p/c:y]};
    const look=(i,y)=>{let h=0,d=0,n=0;for(let k=-2;k<3;k++){const[v,p]=near(QS[i],y+k*s,Math.max(1.6,s*.17));if(v>.3){h++;d+=(p-y-k*s)*v;n+=v}else{const r=Math.round(y+k*s);if(Math.max(HS[i][r]||0,HS[i][r-1]||0,HS[i][r+1]||0)>.5)h+=.8}}return h>=3&&n?[y+clampN(d/n,-s*.15,s*.15),h]:null};
    const e0=q[q.length>>1];for(const d of[1,-1]){let y=e0.y,sl=0,miss=0;for(let i=e0.i+(d<0?-1:0);i>=0&&i<n&&miss<9;i+=d){const r=look(i,y+sl);if(r){const ny=r[0];sl=clampN(sl*.7+(ny-y)*.3,-s*.12,s*.12);y=ny;miss=0;got.set(i,[y,r[1]])}else{y+=sl;sl*=.9;miss++}}}
    return[...got].sort((a,b)=>a[0]-b[0]).map(([i,[y,h]])=>({i,y,h}))};
  for(const q of ch.sort((a,b)=>b.length-a.length)){if(q.length<2)continue;const sp=median(q.map(c=>c.s)),mid=q[q.length>>1];
    if(F.some(f=>{const y=staffY(f,(mid.i+.5)*sw);return Math.abs(y-mid.y)<(f.s+sp)*1.8&&(mid.i+.5)*sw>f.xs[0]-f.s*12&&(mid.i+.5)*sw<f.xs[f.xs.length-1]+f.s*12}))continue;
    const g=grow(q,sp),full=g.filter(c=>c.h>=3.5).length;if(g.length*sw<s0*13||full<g.length*.5||q.length<Math.min(4,g.length*.12))continue;if(g.length<(g[g.length-1].i-g[0].i+1)*.45)continue;
    if(q.filter(c=>c.six).length>q.length*.6){F.tab++;continue}
    const ys=g.map((c,k)=>{const v=g.slice(Math.max(0,k-2),k+3),sl=v.length>2?(v[v.length-1].y-v[0].y)/(v[v.length-1].i-v[0].i):0;return median(v.map(e=>e.y-sl*(e.i-c.i)))});
    const at=i=>{const v=q.filter(c=>Math.abs(c.i-i)<5).map(c=>c.s);return v.length?median(v):sp};
    F.push({xs:g.map(c=>(c.i+.5)*sw),ys,ss:g.map(c=>clampN(at(c.i),sp*.94,sp*1.06)),s:sp,n:g.length})}
  F.sort((a,b)=>staffY(a,W/2)-staffY(b,W/2));return F}
function lerpAt(xs,ys,x){const n=xs.length;if(n===1)return ys[0];let i=1;if(x>=xs[n-1])i=n-1;else while(i<n-1&&xs[i]<x)i++;
  if(x<xs[0]||x>xs[n-1]){const e=x<xs[0]?0:n-1,k=Math.min(n-1,5),sl=e?(ys[n-1]-ys[n-1-k])/(xs[n-1]-xs[n-1-k]):(ys[k]-ys[0])/(xs[k]-xs[0]);return ys[e]+sl*(x-xs[e])}
  const t=(x-xs[i-1])/(xs[i]-xs[i-1]);return ys[i-1]*(1-t)+ys[i]*t}
const staffY=(f,x)=>lerpAt(f.xs,f.ys,x),staffS=(f,x)=>f.ss.length?lerpAt(f.xs,f.ss,clampN(x,f.xs[0],f.xs[f.xs.length-1])):f.s;

/** 加線や、けたを線と数えて 1 本ずれていないか。本物の線は、端から端まで途切れない */
function settle(f,ink,W,H,t){const C=[];const a=Math.round(f.xs[0]),b=Math.round(f.xs[f.xs.length-1]);for(let k=-4;k<=4;k++){let c=0,n=0;for(let x=a;x<=b;x+=2){n++;const y=staffY(f,x)+k*staffS(f,x),r=Math.max(1,Math.round(t*.7));for(let d=-r;d<=r;d++){const v=Math.round(y+d);if(v>=0&&v<H&&ink[v*W+x]>80){c++;break}}}C.push(c/n)}
  let best=0,bv=-1;for(const d of[0,-1,1,-2,2]){const L=C.slice(2+d,7+d),v=Math.min(...L)*2+L.reduce((p,q)=>p+q,0)/5;if(v>bv+(d?.12:0)){bv=v;best=d}}
  if(best)f.ys=f.ys.map((y,i)=>y+best*f.ss[i])}
/** 五線の左右の端を、線の続くところまで延ばす */
function staffEnds(f,ink,W,H,t){const on=x=>{const y=staffY(f,x),s=staffS(f,x);let c=0;for(let k=-2;k<=2;k++){const r=Math.max(1,Math.round(t*.8));for(let d=-r;d<=r;d++){const v=Math.round(y+k*s+d);if(v>=0&&v<H&&ink[v*W+x]>80){c++;break}}}return c>=4};
  const go=(x,d)=>{let last=x,gap=0;const lim=Math.max(3,f.s*.8);while(x>=0&&x<W&&gap<lim){if(on(x)){last=x;gap=0}else gap++;x+=d}return last};
  const a=Math.round(f.xs[0]),b=Math.round(f.xs[f.xs.length-1]);f.x0=go(clampN(a,0,W-1),-1);f.x1=go(clampN(b,0,W-1),1);/* 線があって、線と線のあいだが空いている所の割合。文字の列などを五線と間違えないため */
  let c=0,n=0;for(let x=f.x0;x<=f.x1;x+=2){n++;if(!on(x))continue;const y=staffY(f,x),s=staffS(f,x);let e=0;for(let k=-1.5;k<2;k++){const v=Math.round(y+k*s);if(v>=0&&v<H&&ink[v*W+x]<90)e++}if(e>=3)c++}return c/n}

/** ページ 1 枚の下ごしらえ。g は明るさ */
function preparePage(g,W,H,opt={}){
  if(opt.turn)({g,W,H}=quarter(g,W,H,opt.turn));
  /* 大きすぎる画像は、先に縮める */
  if(W*H>9e6){({g,W,H}=shrink(g,W,H,Math.sqrt(9e6/(W*H))))}
  let ink=inkOf(g,W,H),q=lineScale(ink,W,H);
  const g0={g,W,H};let cut=0;
  if(q&&q.s>24){cut=1;const f=17/q.s;({g,W,H}=shrink(g,W,H,f));ink=inkOf(g,W,H);q=lineScale(ink,W,H)}
  if(!q||q.s<4.2)return{...g0,ink:new Uint8Array(0),staves:[],s:q?q.s:0,small:!!q&&q.s<4.2&&!cut};
  let m=thinMap(ink,W,H,q.t),a=opt.noSkew?0:skewOf(m,W,H,q.s);
  if(Math.abs(a)>.0035){g=rotate(g,W,H,a);ink=inkOf(g,W,H);q=lineScale(ink,W,H)||q;m=thinMap(ink,W,H,q.t)}else a=0;
  const staves=findStaves(m,W,H,q.s,q.t);for(const f of staves){settle(f,ink,W,H,q.t);f.cov=staffEnds(f,ink,W,H,q.t)}
  /* 線がとぎれとぎれのもの、ほかの五線に近すぎるものは、五線ではない */
  const ok=staves.filter(f=>f.cov>.42&&!staves.some(o=>o!==f&&o.cov>f.cov&&o.x0<f.x1&&o.x1>f.x0&&Math.abs(staffY(o,(f.x0+f.x1)/2)-staffY(f,(f.x0+f.x1)/2))<Math.max(o.s,f.s)*5.7));
  if(!ok.length)return{...g0,ink:new Uint8Array(0),staves:ok,s:q.s,tab:staves.tab};/* 見つからなければ、縮めたり回したりする前の画像を返す */
  return{W,H,g,ink,staves:ok,s:q.s,t:q.t,skew:a,tab:staves.tab}}

/** 五線 1 段を、まっすぐな帯に直す。{W, img:Float32Array(160*W)、x0、k} */
function rectify(pg,f){
  const{ink,W:PW,H:PH}=pg,s=f.s,k=s/PXS,x0=f.x0-s*3,W=(Math.ceil((f.x1-f.x0+s*6)/k)+7)&~7,img=new Float32Array(W*STRIP_H),n=Math.max(1,Math.min(4,Math.round(k*1.15)));
  for(let x=0;x<W;x++)for(let a=0;a<n;a++){const u=x0+(x+(a+.5)/n)*k-.5,yc=staffY(f,clampN(u,f.x0,f.x1)),kk=staffS(f,u)/PXS,i=Math.floor(u),p=u-i;if(i<0||i>=PW-1)continue;
    for(let y=0;y<STRIP_H;y++){let v=0;for(let b=0;b<n;b++){const w=yc+(y+(b+.5)/n-TOP-2*PXS)*kk-.5+.5,j=Math.floor(w),q=w-j;if(j<0||j>=PH-1)continue;const o=j*PW+i;v+=(ink[o]*(1-p)+ink[o+1]*p)*(1-q)+(ink[o+PW]*(1-p)+ink[o+PW+1]*p)*q}img[y*W+x]+=v}}
  const z=1/(255*n*n);for(let i=0;i<img.length;i++)img[i]*=z;
  return{W,img,x0,k}}
/** 帯の座標 → ページの座標 */
function toPage(f,r,x,y){const u=r.x0+x*r.k,v=staffY(f,clampN(u,f.x0,f.x1))+(y-TOP-2*PXS)*staffS(f,u)/PXS;return[u,v]}
