/* 写真から用紙を読み取る（仕様書の 7.2・7.3）。写真は明るさの画像 { g: Uint8Array, W, H }（RGB の一番暗い成分） */
/* 4 組の点から、射影変換を求める。a → b */
function homography(a,b){
  const M=[];for(let i=0;i<4;i++){const[x,y]=a[i],[u,v]=b[i];M.push([x,y,1,0,0,0,-u*x,-u*y,u],[0,0,0,x,y,1,-v*x,-v*y,v])}
  for(let i=0;i<8;i++){let p=i;for(let j=i+1;j<8;j++)if(Math.abs(M[j][i])>Math.abs(M[p][i]))p=j;[M[i],M[p]]=[M[p],M[i]];if(Math.abs(M[i][i])<1e-12)return null;for(let j=0;j<8;j++)if(j!==i){const f=M[j][i]/M[i][i];if(f)for(let k=i;k<9;k++)M[j][k]-=f*M[i][k]}}
  return[...M.map((r,i)=>r[8]/r[i]),1];
}
const hmap=(h,x,y)=>{const w=h[6]*x+h[7]*y+h[8];return[(h[0]*x+h[1]*y+h[2])/w,(h[3]*x+h[4]*y+h[5])/w]};
/* 画素の間をならして読む。外側は端の色 */
function lum(P,x,y){
  const W=P.W,H=P.H,g=P.g;x=x<0?0:x>W-1.001?W-1.001:x;y=y<0?0:y>H-1.001?H-1.001:y;const i=x|0,j=y|0,u=x-i,v=y-j,k=j*W+i;
  return(g[k]*(1-u)+g[k+1]*u)*(1-v)+(g[k+W]*(1-u)+g[k+W+1]*u)*v;
}
/* 平均をとって縮める */
function shrink(P,long){
  const f=Math.max(1,Math.max(P.W,P.H)/long),W=Math.max(1,Math.floor(P.W/f)),H=Math.max(1,Math.floor(P.H/f)),g=new Uint8Array(W*H);if(f===1)return{g:P.g,W:P.W,H:P.H,f};
  const xs=Array.from({length:W+1},(_,i)=>Math.min(P.W,Math.round(i*f)));
  for(let y=0;y<H;y++){const y0=Math.round(y*f),y1=Math.max(y0+1,Math.min(P.H,Math.round((y+1)*f)));for(let x=0;x<W;x++){let s=0;const a=xs[x],b=xs[x+1];for(let j=y0;j<y1;j++){const r=j*P.W;for(let i=a;i<b;i++)s+=P.g[r+i]}g[y*W+x]=s/((b-a)*(y1-y0))}}
  return{g,W,H,f};
}
/* 場所ごとの明るさに合わせて白黒にし、つながった黒のかたまりを数える */
function blobs(P,win,k){
  const{g,W,H}=P,I=new Float64Array((W+1)*(H+1));for(let y=0;y<H;y++){let s=0;for(let x=0;x<W;x++){s+=g[y*W+x];I[(y+1)*(W+1)+x+1]=I[y*(W+1)+x+1]+s}}
  const lab=new Int32Array(W*H),par=[0],find=a=>{while(par[a]!==a){par[a]=par[par[a]];a=par[a]}return a};
  for(let y=0;y<H;y++){const y0=Math.max(0,y-win),y1=Math.min(H,y+win+1);for(let x=0;x<W;x++){
    const x0=Math.max(0,x-win),x1=Math.min(W,x+win+1),m=(I[y1*(W+1)+x1]-I[y0*(W+1)+x1]-I[y1*(W+1)+x0]+I[y0*(W+1)+x0])/((x1-x0)*(y1-y0)),i=y*W+x;
    if(g[i]>=m*k)continue;let l=x&&lab[i-1]?find(lab[i-1]):0;
    if(y)for(let d=-1;d<2;d++){if(x+d<0||x+d>=W)continue;const u=lab[i-W+d];if(u){const r=find(u);if(!l)l=r;else if(r!==l){par[Math.max(r,l)]=Math.min(r,l);l=Math.min(r,l)}}}
    if(!l){l=par.length;par.push(l)}lab[i]=l;
  }}
  const B=new Map();for(let y=0;y<H;y++)for(let x=0;x<W;x++){const l=lab[y*W+x];if(!l)continue;const r=find(l);let b=B.get(r);if(!b)B.set(r,b={n:0,sx:0,sy:0,x0:x,y0:y,x1:x,y1:y});b.n++;b.sx+=x;b.sy+=y;if(x<b.x0)b.x0=x;if(x>b.x1)b.x1=x;if(y>b.y1)b.y1=y}
  return[...B.values()].map(b=>({n:b.n,x:b.sx/b.n,y:b.sy/b.n,x0:b.x0,y0:b.y0,x1:b.x1,y1:b.y1,w:b.x1-b.x0+1,h:b.y1-b.y0+1}));
}
/* 四隅の印の候補：中の四角と、それを囲む輪。面積は 9 : 24、幅は 3 : 7 */
function findMarks(P){
  const S=shrink(P,1600),out=[];
  for(const k of[.8,.66,.9]){ // 影や、かすれた印刷に備えて、しきい値を変えて試す
    const L=blobs(S,Math.round(Math.max(S.W,S.H)/26),k).filter(b=>b.n>=16&&b.w<S.W/3&&b.h<S.H/3),R=L.filter(b=>b.n>=60);
    for(const a of L){
      const asp=a.w/a.h;if(asp<.45||asp>2.2||a.n<a.w*a.h*.42)continue;const s=Math.sqrt(a.n);
      for(const r of R){if(r===a||r.x0>=a.x0||r.x1<=a.x1||r.y0>=a.y0||r.y1<=a.y1)continue;const q=r.n/a.n,w=(r.w+r.h)/(a.w+a.h),d=Math.hypot(r.x-a.x,r.y-a.y)/s;if(q<1.3||q>4.6||w<1.75||w>3.1||d>.3)continue;
        const sc=Math.abs(Math.log(q/2.667))+Math.abs(Math.log(w/2.333))*2+d*2,m={x:a.x*S.f+(S.f-1)/2,y:a.y*S.f+(S.f-1)/2,s:Math.sqrt(a.n)*S.f*7/3,sc},o=out.find(p=>Math.hypot(p.x-m.x,p.y-m.y)<m.s*.4);if(!o)out.push(m);else if(sc<o.sc)Object.assign(o,m)}
    }
    if(bestQuad(out))break;
  }
  return out.sort((a,b)=>a.sc-b.sc);
}
/* 候補から、用紙の四隅になる 4 つを選ぶ。画面で時計回りの順に返す */
function bestQuad(M){
  const L=[...M].sort((a,b)=>a.sc-b.sc).slice(0,12);let best=null,ba=0;
  for(let a=0;a<L.length;a++)for(let b=a+1;b<L.length;b++)for(let c=b+1;c<L.length;c++)for(let d=c+1;d<L.length;d++){
    const Q=[L[a],L[b],L[c],L[d]],cx=Q.reduce((s,p)=>s+p.x,0)/4,cy=Q.reduce((s,p)=>s+p.y,0)/4;Q.sort((p,q)=>Math.atan2(p.y-cy,p.x-cx)-Math.atan2(q.y-cy,q.x-cx));
    const sz=Q.map(p=>p.s),mn=Math.min(...sz),mx=Math.max(...sz);if(mx>mn*2.4)continue;
    let ok=true;for(let i=0;i<4;i++){const p=Q[i],q=Q[(i+1)%4],r=Q[(i+2)%4];if((q.x-p.x)*(r.y-q.y)-(q.y-p.y)*(r.x-q.x)<=0)ok=false}if(!ok)continue;
    const e=Q.map((p,i)=>dist(p,Q[(i+1)%4])),u=(e[0]+e[2])/2,v=(e[1]+e[3])/2,asp=Math.max(u,v)/Math.min(u,v);
    if(asp<1.05||asp>2.3||Math.max(e[0],e[2])>2.2*Math.min(e[0],e[2])||Math.max(e[1],e[3])>2.2*Math.min(e[1],e[3]))continue;
    const unit=(u+v)/(180+267),sm=sz.reduce((s,x)=>s+x,0)/4;if(sm<MARK*unit*.6||sm>MARK*unit*1.6)continue; // 印の大きさと間隔が、用紙と合うか
    const ar=Math.abs(polyArea(Q));if(ar>ba){ba=ar;best=Q}
  }
  return best;
}
/* 識別コードを読む。to は mm → 写真 */
function readCode(P,to){
  const at=(x,y)=>{let s=0;for(const dx of[-.5,0,.5])for(const dy of[-.7,0,.7])s+=lum(P,...to(x+dx,y+dy));return s/9},bits=[];
  for(let i=0;i<CODE.n;i++){const x=CODE.x+(i+.5)*CODE.w,w=(at(x,CODE.y-1.7)+at(x,CODE.y+CODE.h+1.7))/2;const v=at(x,CODE.y+CODE.h/2)/(w||1);if(v>.56&&v<.8)return null;bits.push(v<.68?1:0)} // 白黒のはっきりしないマスがあれば、位置がずれているとみなす
  return readBits(bits);
}
/* 印の中心を、元の大きさの写真で求め直す */
function refine(P,h,mx,my,half,want){
  const[cx,cy]=hmap(h,mx,my),[ax,ay]=hmap(h,mx+1,my),[bx,by]=hmap(h,mx,my+1),u=(Math.hypot(ax-cx,ay-cy)+Math.hypot(bx-cx,by-cy))/2,R=Math.min(400,Math.ceil(half*u)),x0=Math.round(cx)-R,y0=Math.round(cy)-R,n=R*2+1;
  if(u<2||x0<0||y0<0||x0+n>P.W||y0+n>P.H)return null;
  const v=new Uint8Array(n*n);for(let y=0;y<n;y++)v.set(P.g.subarray((y0+y)*P.W+x0,(y0+y)*P.W+x0+n),y*n);
  const s=Uint8Array.from(v).sort(),white=s[Math.floor(n*n*.85)],dark=s[Math.floor(n*n*.01)];if(dark>white*.72)return null;
  /* しきい値より暗いかたまりのうち、大きさが合い、予想に一番近いもの */
  const th=(white+dark)/2,seen=new Uint8Array(n*n),Q=new Int32Array(n*n);let best=null;
  for(let i=0;i<n*n;i++){if(seen[i]||v[i]>=th)continue;let a=0,z=0,m=0,sx=0,sy=0,sw=0,X0=n,X1=0,Y0=n,Y1=0;Q[z++]=i;seen[i]=1;
    while(a<z){const p=Q[a++],x=p%n,y=(p-x)/n,w=white-v[p];m++;sx+=x*w;sy+=y*w;sw+=w;if(x<X0)X0=x;if(x>X1)X1=x;if(y<Y0)Y0=y;if(y>Y1)Y1=y;if(x&&!seen[p-1]&&v[p-1]<th){seen[p-1]=1;Q[z++]=p-1}if(x<n-1&&!seen[p+1]&&v[p+1]<th){seen[p+1]=1;Q[z++]=p+1}if(y&&!seen[p-n]&&v[p-n]<th){seen[p-n]=1;Q[z++]=p-n}if(y<n-1&&!seen[p+n]&&v[p+n]<th){seen[p+n]=1;Q[z++]=p+n}}
    const area=m/(u*u),w=X1-X0+1,hh=Y1-Y0+1;if(area<want*.45||area>want*2||w>hh*2||hh>w*2||!X0||!Y0||X1===n-1||Y1===n-1)continue;const x=sx/sw+x0,y=sy/sw+y0,d=Math.hypot(x-cx,y-cy)/u;if(!best||d<best.d)best={x,y,d}}
  return best;
}
/** 四隅（写真の座標、左上から時計回り）と用紙の種類から、mm → 写真の座標を求める。点が見つかれば、紙の曲がりも直す */
function sheetMap(P,corners,S){
  let c=corners.map(p=>[p.x,p.y]),h=homography(MARKS,c);if(!h)return null;
  c=MARKS.map(([x,y],i)=>{const r=refine(P,h,x,y,3.1,(MARK*3/7)**2);return r?[r.x,r.y]:c[i]});h=homography(MARKS,c)||h;
  const inv=homography(c,MARKS),side={L:[],R:[],T:[],B:[]};let total=0,hit=0;
  if(S)for(const s of'LRTB'){
    /* 両端（印に近い所）から順に、前の点のずれを次の予想に使う */
    const L=dotsOf(S).filter(d=>d.s===s).sort((a,b)=>a.t-b.t),half=Math.ceil(L.length/2);total+=L.length;
    for(const run of[L.slice(0,half),L.slice(half).reverse()]){let dx=0,dy=0;for(const d of run){const r=refine(P,h,d.x+dx,d.y+dy,3,Math.PI*DOT*DOT);if(!r)continue;const[qx,qy]=hmap(inv,r.x,r.y),ex=qx-d.x,ey=qy-d.y;if(Math.hypot(ex-dx,ey-dy)>2.2)continue;dx=ex;dy=ey;hit++;side[s].push([d.t,ex,ey])}}
    side[s].sort((a,b)=>a[0]-b[0]);
  }
  /* 前後の点から大きく外れたものは、見間違いとして捨てる */
  for(const s in side)side[s]=side[s].filter((d,i,L)=>{const a=L[i-1],b=L[i+1];if(!a||!b)return true;const t=(d[0]-a[0])/(b[0]-a[0]);return Math.hypot(d[1]-a[1]-(b[1]-a[1])*t,d[2]-a[2]-(b[2]-a[2])*t)<.7});
  const ok=S&&hit>=total*.8&&Object.values(side).every(L=>L.length>=4),bend=ok?Math.max(...Object.values(side).flat().map(d=>Math.hypot(d[1],d[2]))):0;
  const cut=(L,t)=>{if(t<=L[0][0])return L[0];const z=L[L.length-1];if(t>=z[0])return z;let i=1;while(L[i][0]<t)i++;const a=L[i-1],b=L[i],k=(t-a[0])/(b[0]-a[0]);return[t,a[1]+(b[1]-a[1])*k,a[2]+(b[2]-a[2])*k]};
  const mid=(p,q)=>[0,(p[1]+q[1])/2,(p[2]+q[2])/2],K=ok&&[mid(cut(side.L,0),cut(side.T,0)),mid(cut(side.R,0),cut(side.T,999)),mid(cut(side.L,999),cut(side.B,0)),mid(cut(side.R,999),cut(side.B,999))];
  const at=(x,y)=>{
    if(!ok)return hmap(h,x,y);
    const u=clamp((x-10)/190,0,1),v=clamp((y-26)/247,0,1),l=cut(side.L,y),r=cut(side.R,y),t=cut(side.T,x),b=cut(side.B,x),e=k=>(1-u)*l[k]+u*r[k]+(1-v)*t[k]+v*b[k]-((1-u)*(1-v)*K[0][k]+u*(1-v)*K[1][k]+(1-u)*v*K[2][k]+u*v*K[3][k]);
    return hmap(h,x+e(1),y+e(2));
  };
  const e=c.map((p,i)=>Math.hypot(p[0]-c[(i+1)%4][0],p[1]-c[(i+1)%4][1])),res=Math.min(e[0]/180,e[1]/267,e[2]/180,e[3]/267);
  return{at,h,corners:c.map(([x,y])=>({x,y})),dots:[hit,total],bent:!!ok,bend,res};
}
/* 用紙の四角い範囲を、まっすぐな画像に取り出す。変換は 8 画素ごとに求め、間はならす */
function unwarp(P,M,x0,y0,ppm,w,h){
  const T=8,nx=Math.ceil(w/T)+1,ny=Math.ceil(h/T)+1,G=new Float32Array(nx*ny*2),out=new Uint8Array(w*h),g=P.g,PW=P.W,XM=P.W-1.001,YM=P.H-1.001;
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const[x,y]=M.at(x0+(i*T+.5)/ppm,y0+(j*T+.5)/ppm);G[(j*nx+i)*2]=x;G[(j*nx+i)*2+1]=y}
  for(let y=0;y<h;y++){const j=y/T|0,v=y/T-j;for(let x=0;x<w;x++){const i=x/T|0,u=x/T-i,k=(j*nx+i)*2,m=k+nx*2,a=(1-u)*(1-v),b=u*(1-v),c=(1-u)*v,d=u*v;let X=G[k]*a+G[k+2]*b+G[m]*c+G[m+2]*d,Y=G[k+1]*a+G[k+3]*b+G[m+1]*c+G[m+3]*d;X=X<0?0:X>XM?XM:X;Y=Y<0?0:Y>YM?YM:Y;const p=X|0,q=Y|0,s=X-p,t=Y-q,o=q*PW+p;out[y*w+x]=(g[o]*(1-s)+g[o+1]*s)*(1-t)+(g[o+PW]*(1-s)+g[o+PW+1]*s)*t}}
  return out;
}
const PAGE_PPM=10;
/** 用紙全体を 1 mm = 10 画素にそろえた画像 */
const flatPage=(P,M)=>({g:unwarp(P,M,0,0,PAGE_PPM,PAPER.w*PAGE_PPM,PAPER.h*PAGE_PPM),W:PAPER.w*PAGE_PPM,H:PAPER.h*PAGE_PPM});
/* 紙の明るさ（1 mm = 2 画素）。まわり 4 mm で一番明るい所をならしたもの */
function paperLight(F){
  const f=PAGE_PPM/2,W=F.W/f,H=F.H/f;let a=new Float32Array(W*H);for(let y=0;y<H;y++)for(let x=0;x<W;x++){let s=0;for(let j=0;j<f;j++)for(let i=0;i<f;i++)s+=F.g[(y*f+j)*F.W+x*f+i];a[y*W+x]=s/(f*f)}
  const pass=(src,dx,r,max)=>{const o=new Float32Array(W*H);for(let y=0;y<H;y++)for(let x=0;x<W;x++){let m=0,n=0;for(let k=-r;k<=r;k++){const X=dx?x+k:x,Y=dx?y:y+k;if(X<0||Y<0||X>=W||Y>=H)continue;const v=src[Y*W+X];if(max){if(v>m)m=v}else m+=v;n++}o[y*W+x]=max?m:m/n}return o};
  a=pass(pass(a,1,8,1),0,8,1);a=pass(pass(a,1,8,0),0,8,0);
  return(x,y)=>{const X=clamp(x*2-.5,0,W-1.001),Y=clamp(y*2-.5,0,H-1.001),i=X|0,j=Y|0,u=X-i,v=Y-j,k=j*W+i;return Math.max(20,(a[k]*(1-u)+a[k+1]*u)*(1-v)+(a[k+W]*(1-u)+a[k+W+1]*u)*v)};
}
/** 写真 1 枚を読む。o = { corners, turn: 向き, sheets: 作品が持つ用紙, page: 選んだ用紙 }。cut が真なら文字まで切り分ける */
function scanSheet(P,o={}){
  const out={ok:false};let Q=o.corners;
  if(!Q){Q=bestQuad(findMarks(P));if(!Q)return{...out,why:'marks'}}
  /* 4 つの向きで識別コードを読み、合うものを正しい向きとする */
  let turn=o.turn??null,code=null;
  const face=r=>MARKS.map((_,i)=>Q[(i+r)%4]),flat=r=>{const h=homography(MARKS,face(r).map(p=>[p.x,p.y]));return h&&readCode(P,(x,y)=>hmap(h,x,y))};
  /* 紙が強く曲がっていると、コードの位置がずれて読めない。先に点から曲がりを求めて読み直す */
  const bentRead=r=>{for(const S of SHEETS){const m=sheetMap(P,face(r),S);if(m&&m.bent){const c=readCode(P,m.at);if(c&&c.kind===S.k)return c}}return null};
  if(turn==null){for(const read of[flat,bentRead])for(let r=0;r<4&&!code;r++){code=read(r);if(code)turn=r}
    if(turn==null){const e=Q.map((p,i)=>dist(p,Q[(i+1)%4]));turn=e[0]+e[2]<e[1]+e[3]?0:1;if(Q[turn].y>Q[(turn+2)%4].y)turn+=2}} // 読めないときは、縦長で、上が上になる向きにしておく
  else code=flat(turn)||bentRead(turn);
  const page=o.page||(code&&findPage(code,o.sheets)),M=sheetMap(P,face(turn),page&&SHEETS[page.kind]);if(!M)return{...out,why:'marks'};
  const r={ok:true,turn,code,page:page||null,quad:Q.map((_,i)=>M.corners[(i-turn+4)%4]),corners:M.corners,dots:M.dots,bent:M.bent,bend:M.bend,res:M.res,map:M};
  if(M.res<5)return{...r,ok:false,why:'coarse'};if(!page)return{...r,ok:false,why:code?'unknown':'code'};return r;
}
