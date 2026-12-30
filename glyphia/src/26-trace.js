/* 切り分けた文字の画像から、輪郭を作る（仕様書の 7.3・8 章）
   切り抜き = { x, y, w, h, ink, mg }。1000 単位が TR 画素（tr があれば、その画素数）。ink は墨の濃さ（0〜255）、x・y は枠の外まで含めた範囲の中での位置、mg は枠の外の幅（画素） */
const TR=320,SPECK=250,PINHOLE=60;
const errOf=sm=>sm<=50?4**(sm/50):4*3**((sm-50)/50); // なめらかさ 0・50・100 が、1・4・12 単位のずれ
const mgOf=S=>Math.round(CROP/S.box*TR);
/** 読み取った用紙から、1 枠ずつ切り抜く。th はしきい値（0〜1） */
function cutCells(P,scan){
  const page=scan.page,S=SHEETS[page.kind],F=flatPage(P,scan.map),light=paperLight(F),mg=mgOf(S),N=TR+mg*2,ppm=TR/S.box,hist=new Float64Array(256),cells=[];
  page.chars.forEach((cp,i)=>{
    const b=boxAt(S,i),x0=b.x-mg/ppm,y0=b.y-mg/ppm,g=unwarp(P,scan.map,x0,y0,ppm,N,N),T=16,nt=Math.ceil(N/T)+1,L=new Float32Array(nt*nt);
    for(let y=0;y<nt;y++)for(let x=0;x<nt;x++)L[y*nt+x]=light(x0+x*T/ppm,y0+y*T/ppm);
    for(let y=0;y<N;y++){const j=y/T|0,v=y/T-j;for(let x=0;x<N;x++){const q=x/T|0,u=x/T-q,k=j*nt+q,w=(L[k]*(1-u)+L[k+1]*u)*(1-v)+(L[k+nt]*(1-u)+L[k+nt+1]*u)*v,z=clamp(255*(1-g[y*N+x]/w),0,255)|0;g[y*N+x]=z;if(x>=mg&&y>=mg&&x<N-mg&&y<N-mg)hist[z]++}}
    cells.push({i,cp,g});
  });
  const th=otsu(hist);
  return{F,th,blur:Math.max(.5,.6*ppm/scan.res),mg,cells:cells.map(({i,cp,g})=>{
    /* 墨のある所だけに縮めて持つ */
    const lo=th*255*.35;let x0=N,x1=-1,y0=N,y1=-1,mx=0;for(let y=0;y<N;y++)for(let x=0;x<N;x++){const v=g[y*N+x];if(v>mx)mx=v;if(v>lo){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}}
    if(mx<th*255||x1<0)return{i,cp,crop:null};
    x0=Math.max(0,x0-5);y0=Math.max(0,y0-5);x1=Math.min(N-1,x1+5);y1=Math.min(N-1,y1+5);const w=x1-x0+1,h=y1-y0+1,ink=new Uint8Array(w*h);for(let y=0;y<h;y++)ink.set(g.subarray((y0+y)*N+x0,(y0+y)*N+x0+w),y*w);
    return{i,cp,crop:{x:x0,y:y0,w,h,ink,mg}};
  })};
}
/* 墨と紙を分ける濃さ（大津の方法）。何も書いていない用紙で、ざらつきを拾わないように下限を置く */
function otsu(H){
  let n=0,s=0;for(let i=0;i<256;i++){n+=H[i];s+=i*H[i]}if(!n)return .4;let a=0,sa=0,best=-1,t=100;
  for(let i=0;i<255;i++){a+=H[i];sa+=i*H[i];if(!a||a===n)continue;const m=sa/a,q=(s-sa)/(n-a),v=a*(n-a)*(m-q)**2;if(v>best){best=v;t=(m+q)/2}}
  return clamp(t/255,.25,.7);
}
/* ならした濃さの面で、しきい値の線をたどる（マーチングスクエア法）。墨を左に見て進む */
function isoLines(v,W,H,lv){
  const next=new Int32Array(W*H*2).fill(-1);
  for(let y=0;y+1<H;y++)for(let x=0;x+1<W;x++){
    const i=y*W+x,a=v[i]>=lv,b=v[i+1]>=lv,c=v[i+W+1]>=lv,d=v[i+W]>=lv,k=a|b<<1|c<<2|d<<3;if(!k||k===15)continue;
    const T=i*2,B=(i+W)*2,L=i*2+1,R=i*2+3;
    if(k===1)next[L]=T;else if(k===2)next[T]=R;else if(k===4)next[R]=B;else if(k===8)next[B]=L;else if(k===3)next[L]=R;else if(k===6)next[T]=B;else if(k===12)next[R]=L;else if(k===9)next[B]=T;
    else if(k===14)next[T]=L;else if(k===13)next[R]=T;else if(k===11)next[B]=R;else if(k===7)next[L]=B;
    else{const j=(v[i]+v[i+1]+v[i+W]+v[i+W+1])/4>=lv;if(k===5){if(j){next[R]=T;next[L]=B}else{next[L]=T;next[R]=B}}else if(j){next[T]=L;next[B]=R}else{next[T]=R;next[B]=L}}
  }
  const out=[];
  for(let s=0;s<next.length;s++){if(next[s]<0)continue;const L=[];let e=s;while(next[e]>=0){const i=e>>1,x=i%W,y=(i-x)/W,t=e&1?(lv-v[i])/(v[i+W]-v[i]):(lv-v[i])/(v[i+1]-v[i]);L.push(e&1?{x,y:y+t}:{x:x+t,y});const n=next[e];next[e]=-1;e=n}if(L.length>2)out.push(L)}
  return out;
}
function blurInk(v,W,H,sg){
  const r=Math.max(1,Math.ceil(sg*2.5)),K=Array.from({length:r*2+1},(_,i)=>Math.exp(-((i-r)**2)/(2*sg*sg))),s=K.reduce((a,b)=>a+b),o=new Float32Array(W*H);
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){let m=0;for(let k=-r;k<=r;k++){const X=x+k;if(X>=0&&X<W)m+=v[y*W+X]*K[k+r]}o[y*W+x]=m/s}
  const q=new Float32Array(W*H);for(let y=0;y<H;y++)for(let k=-r;k<=r;k++){const Y=y+k;if(Y<0||Y>=H)continue;const w=K[k+r]/s,a=y*W,b=Y*W;for(let x=0;x<W;x++)q[a+x]+=o[b+x]*w}return q;
}
/** 切り抜き → { c: 輪郭, cut: 枠からはみ出して切れたか }。o = { th, blur, d: 濃さ −50〜50, sm: なめらかさ 0〜100 } */
function traceCrop(crop,cp,o){
  const{x:ox,y:oy,w,h,ink,mg}=crop,W=w+4,H=h+4,B=cellOf(cp),R=crop.tr||TR,U=1000/R,v=new Float32Array(W*H);for(let y=0;y<h;y++)for(let x=0;x<w;x++)v[(y+2)*W+x+2]=ink[y*w+x];
  /* 濃さを上げるほど、薄い所まで墨とみなす */
  const lv=clamp(o.th*(1-(o.d||0)/100),.06,.94)*255,F=blurInk(v,W,H,o.blur),out=[];let cut=false;
  for(let x=0;x<W;x++)F[x]=F[(H-1)*W+x]=0;for(let y=0;y<H;y++)F[y*W]=F[y*W+W-1]=0;
  for(const L of isoLines(F,W,H,lv)){
    const P=L.map(p=>({x:(p.x-2+ox+.5-mg)*U,y:B.y1-(p.y-2+oy+.5-mg)*U})),a=polyArea(P);if(a>0?a<SPECK:-a<PINHOLE)continue;
    let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;for(const p of P){if(p.x<x0)x0=p.x;if(p.x>x1)x1=p.x;if(p.y<y0)y0=p.y;if(p.y>y1)y1=p.y}
    if(x1<=B.x0||x0>=B.x1||y1<=B.y0||y0>=B.y1)continue; // 枠の外にだけある墨は、隣の字や印
    const e=(mg-1.5)*U;if(mg&&a>0&&(x0<B.x0-e||x1>B.x1+e||y0<B.y0-e||y1>B.y1+e))cut=true;
    const c=fitTrace(P,errOf(o.sm??50));if(c)out.push(c);
  }
  /* 捨てたかたまりの中の穴だけが残らないように、外側のない穴は除く */
  return{c:out.some(c=>polyArea(flatten(c,2))>0)?cleanOf(out).c:[],cut};
}
/** 明るさの画像 1 枚（1 辺 n の正方形。枠いっぱい）→ 切り抜き。まわりの紙の明るさで割って、影を消す */
function inkSquare(g,n,flat){
  const ink=new Uint8Array(n*n),f=Math.max(1,Math.round(n/80)),W=Math.ceil(n/f),r=Math.round(W*.13);let a=new Float32Array(W*W);
  for(let y=0;y<W;y++)for(let x=0;x<W;x++){let s=0,k=0;for(let j=y*f;j<Math.min(n,y*f+f);j++)for(let i=x*f;i<Math.min(n,x*f+f);i++){s+=g[j*n+i];k++}a[y*W+x]=s/k}
  const pass=(src,dx,max)=>{const o=new Float32Array(W*W);for(let y=0;y<W;y++)for(let x=0;x<W;x++){let m=0,k=0;for(let q=-r;q<=r;q++){const X=dx?x+q:x,Y=dx?y:y+q;if(X<0||Y<0||X>=W||Y>=W)continue;const v=src[Y*W+X];if(max){if(v>m)m=v}else m+=v;k++}o[y*W+x]=max?m:m/k}return o};
  if(!flat)a=pass(pass(pass(pass(a,1,1),0,1),1,0),0,0); // flat は、影のない絵（SVG など）
  for(let y=0;y<n;y++){const v=clamp((y+.5)/f-.5,0,W-1.001),j=v|0,b=v-j;for(let x=0;x<n;x++){const u=clamp((x+.5)/f-.5,0,W-1.001),i=u|0,c=u-i,k=j*W+i,w=flat?255:Math.max(20,(a[k]*(1-c)+a[k+1]*c)*(1-b)+(a[k+W]*(1-c)+a[k+W+1]*c)*b);ink[y*n+x]=clamp(255*(1-g[y*n+x]/w),0,255)}}
  const H=new Float64Array(256);for(const v of ink)H[v]++;return{crop:{x:0,y:0,w:n,h:n,ink,mg:0,tr:n},th:otsu(H)};
}
/* 画素の境目のぎざぎざをならしながら、3 単位ごとに取り直し、角を見つけて曲線を当てはめる */
function fitTrace(P,err){
  const n=P.length,D=[0];for(let i=0;i<n;i++)D.push(D[i]+dist(P[i],P[(i+1)%n]));const T=D[n],m=Math.max(8,Math.round(T/3)),st=T/m,Q=[];
  for(let k=0,i=0;k<m;k++){const t=k*st;while(D[i+1]<t)i++;const a=P[i],b=P[(i+1)%n],f=(t-D[i])/((D[i+1]-D[i])||1);Q.push({x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f,c:false})}
  /* 前後 12 単位で 50° 以上向きが変わり、まわりで一番鋭い所を角とする */
  const K=Math.max(2,Math.min(Math.round(12/st),m>>2)),at=i=>Q[((i%m)+m)%m],A=Q.map((q,i)=>{const u=vsub(q,at(i-K)),v=vsub(at(i+K),q),L=Math.hypot(u.x,u.y)*Math.hypot(v.x,v.y);return L<1e-9?0:Math.acos(clamp(vdot(u,v)/L,-1,1))});
  for(let i=0;i<m;i++)if(A[i]>50*D2R){let top=true;for(let j=-K;j<=K&&top;j++){const b=A[((i+j)%m+m)%m];if(b>A[i]||(b===A[i]&&j<0))top=false}Q[i].c=top}
  return fitLoop(Q,err,{only:true,span:3});
}
