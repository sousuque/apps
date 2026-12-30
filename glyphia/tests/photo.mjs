// 用紙に手で書いて撮った写真を、計算で作る（テスト用）
import { hand } from './hand.mjs';
/* 折れ線の面を塗る。縦 3 段・横は端の割合まで。g は明るさの画像、v は塗る明るさ */
export function fillPoly(img,loops,v){
  const{W,H,g}=img,cov=new Float32Array(W+2);let y0=1e9,y1=-1e9;for(const L of loops)for(const p of L){y0=Math.min(y0,p[1]);y1=Math.max(y1,p[1])}
  for(let y=Math.max(0,Math.floor(y0));y<=Math.min(H-1,Math.floor(y1));y++){let lo=W,hi=-1;
    for(let k=0;k<3;k++){const Y=y+(k+.5)/3,X=[];for(const L of loops)for(let i=0;i<L.length;i++){const a=L[i],b=L[(i+1)%L.length];if((a[1]<=Y)!==(b[1]<=Y))X.push([a[0]+(b[0]-a[0])*(Y-a[1])/(b[1]-a[1]),b[1]>a[1]?1:-1])}
      X.sort((p,q)=>p[0]-q[0]);let w=0;for(let i=0;i+1<X.length;i++){w+=X[i][1];if(!w)continue;const a=Math.max(0,X[i][0]),b=Math.min(W,X[i+1][0]);if(b<=a)continue;const p=a|0,q=Math.min(W-1,b|0);lo=Math.min(lo,p);hi=Math.max(hi,q);if(p===q)cov[p]+=(b-a)/3;else{cov[p]+=(p+1-a)/3;for(let x=p+1;x<q;x++)cov[x]+=1/3;cov[q]+=(b-q)/3}}}
    for(let x=lo;x<=hi;x++){const c=Math.min(1,cov[x]);g[y*W+x]=g[y*W+x]*(1-c)+v*c;cov[x]=0}}
}
const rng=seed=>{let s=seed*48271%2147483647||1;return()=>(s=s*16807%2147483647)/2147483647};
/** 紙面を描く（1 mm = ppm 画素）。字は glyphs[文字コード]（1000 単位の輪郭）。ink はペンの明るさ */
export function paper(E,page,glyphs,{ppm=12,ink=40}={}){
  const W=E.PAPER.w*ppm,H=E.PAPER.h*ppm,img={g:new Uint8Array(W*H).fill(246),W,H},S=E.SHEETS[page.kind],{rects,dots}=E.sheetShapes(page),R=rng(page.id*31+page.page+7);
  for(const[x,y,w,h,v]of rects)fillPoly(img,[[[x,y],[x+w,y],[x+w,y+h],[x,y+h]].map(p=>p.map(q=>q*ppm))],246-v*216);
  for(const[x,y,r]of dots)fillPoly(img,[Array.from({length:24},(_,i)=>[(x+r*Math.cos(i*Math.PI/12))*ppm,(y+r*Math.sin(i*Math.PI/12))*ppm])],30);
  /* 見本の字のかわりに、小さな線を散らす */
  page.chars.forEach((cp,i)=>{const b=E.boxAt(S,i);for(let k=0;k<4;k++){const x=b.x+.3+R()*1.6,y=b.y-1-R()*1.8;fillPoly(img,[[[x,y],[x+.9,y+.1],[x+.9,y+.35],[x,y+.25]].map(p=>p.map(q=>q*ppm))],110)}
    const g=glyphs[cp];if(!g)return;const c=E.cellOf(cp),u=S.box/1000;fillPoly(img,g.map(k=>E.flatten(k,3).map(p=>[(b.x+p.x*u)*ppm,(b.y+(c.y1-p.y)*u)*ppm])),ink)});
  return img;
}
/** 紙面を写真に写す。o = { W, H, tilt: 奥行きの傾き, roll: 回転（度）, zoom, shift, shade, blur, noise, bend: 紙の曲がり（mm）, seed } */
export function shoot(E,img,o={}){
  const{W=2000,H=2666,tilt=[0,0],roll=0,zoom=.92,shift=[0,0],shade=0,blur=.6,noise=3,bend=0,seed=1,ppm=12}=o,R=rng(seed),a=roll*Math.PI/180,ca=Math.cos(a),sa=Math.sin(a);
  /* 紙の上の位置（mm、中心が原点）→ 写真 */
  const c=[[-105,-148.5],[105,-148.5],[105,148.5],[-105,148.5]],raw=(x,y)=>{const u=x*ca-y*sa,v=x*sa+y*ca,w=1+u*tilt[0]/300+v*tilt[1]/300;return[u/w,v/w]};
  /* 紙の四隅が、写真の中に zoom の割合で収まるように置く。shift は、余った所のどこに置くか（−1〜1） */
  const Z=c.map(p=>raw(...p)),lo=i=>Math.min(...Z.map(p=>p[i])),hi=i=>Math.max(...Z.map(p=>p[i])),f=Math.min(W/(hi(0)-lo(0)),H/(hi(1)-lo(1)))*zoom,ox=(W-(hi(0)-lo(0))*f)/2,oy=(H-(hi(1)-lo(1))*f)/2;
  const put=(x,y)=>{const[u,v]=raw(x,y);return[ox*(1+shift[0])+(u-lo(0))*f,oy*(1+shift[1])+(v-lo(1))*f]},h=E.homography(c.map(p=>put(...p)),c),g=new Uint8Array(W*H),px=[Math.cos(R()*6.28),Math.sin(R()*6.28)];
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    let v=70+((x>>5)+(y>>5)&1)*12;const w=h[6]*x+h[7]*y+h[8];let X=(h[0]*x+h[1]*y+h[2])/w+105,Y=(h[3]*x+h[4]*y+h[5])/w+148.5;
    if(bend){const t=(X-105)/105;Y+=bend*(1-t*t)*(.6+.4*Y/297);X+=bend*.35*t*(1-t*t)} // 左右の端を持って、真ん中がたわんだ紙
    if(X>=0&&Y>=0&&X<210&&Y<297){const i=X*ppm-.5,j=Y*ppm-.5,r=Math.max(0,i|0),q=Math.max(0,j|0),p=i-r,s=j-q,k=q*img.W+r,k1=r+1<img.W?1:0,k2=q+1<img.H?img.W:0;v=(img.g[k]*(1-p)+img.g[k+k1]*p)*(1-s)+(img.g[k+k2]*(1-p)+img.g[k+k1+k2]*p)*s}
    g[y*W+x]=v*(1-shade*Math.max(0,Math.min(1,.5+((x/W-.5)*px[0]+(y/H-.5)*px[1])*2.2)));
  }
  if(blur>0){const K=[Math.exp(-1/(2*blur*blur)),1];const s=1+2*K[0],t=new Uint8Array(g);for(let y=0;y<H;y++)for(let x=1;x<W-1;x++){const i=y*W+x;t[i]=(g[i]+K[0]*(g[i-1]+g[i+1]))/s}for(let y=1;y<H-1;y++)for(let x=0;x<W;x++){const i=y*W+x;g[i]=(t[i]+K[0]*(t[i-W]+t[i+W]))/s}}
  if(noise){const N=Float32Array.from({length:65521},()=>(R()+R()+R()-1.5)*noise*1.15);let k=0;for(let i=0;i<g.length;i++){const v=g[i]+N[k];if(++k===65521)k=R()*65000|0;g[i]=v<0?0:v>255?255:v}}
  /* 用紙の上の位置が、写真のどこに写ったか（曲がりも含む） */
  const where=(x,y)=>{let X=x,Y=y;if(bend)for(let i=0;i<30;i++){const t=(X-105)/105,n=x-bend*.35*t*(1-t*t);Y=y-bend*(1-t*t)*(.6+.4*Y/297);X=n}return put(X-105,Y-148.5)};
  return{g,W,H,put:where};
}
/** 字の形を決めて作る（文字コードごとに毎回同じ） */
export function letters(E,cps,o){const G={};for(const cp of cps)G[cp]=hand(E,cp,o).c;return G}
/* 切り抜きが、どの字の形に一番近いか：枠を 16×16 に分けた濃さで比べる */
export function mask(E,c,cp,n=16){const L=c.map(k=>E.flatten(k,3).map(p=>[p.x/1000*n*4,(E.cellOf(cp).y1-p.y)/1000*n*4])),img={g:new Uint8Array(n*n*16),W:n*4,H:n*4};fillPoly(img,L,255);const o=new Float32Array(n*n);for(let y=0;y<n*4;y++)for(let x=0;x<n*4;x++)o[(y>>2)*n+(x>>2)]+=img.g[y*n*4+x]/16;return o}
export function cropMask(E,crop,n=16){const o=new Float32Array(n*n),q=E.TR/n;if(!crop)return o;for(let y=0;y<crop.h;y++)for(let x=0;x<crop.w;x++){const X=Math.floor((x+crop.x-crop.mg)/q),Y=Math.floor((y+crop.y-crop.mg)/q);if(X>=0&&Y>=0&&X<n&&Y<n)o[Y*n+X]+=crop.ink[y*crop.w+x]/(q*q)}return o}
export const alike=(a,b)=>{let s=0,p=0,q=0;for(let i=0;i<a.length;i++){s+=a[i]*b[i];p+=a[i]**2;q+=b[i]**2}return p&&q?s/Math.sqrt(p*q):0};
