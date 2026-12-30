/* 図形の計算。座標は 1 em = 1000、上が Y の正。
   輪郭 = 点の並び（いつも閉じている）。点 = { x, y, s: なめらかなら 1, i: [dx,dy], o: [dx,dy] }（i・o は入る側・出る側の取っ手。なければ省く）
   当てはめと合成は、atelia/index.html の fitCubic・fitPolyline・boolPieces・boolLoops・cleanLoop を写して、この形に合わせたもの */
const D2R=Math.PI/180,dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function polyArea(P){let a=0;for(let i=0,n=P.length;i<n;i++){const p=P[i],q=P[(i+1)%n];a+=p.x*q.y-q.x*p.y}return a/2}
const hIn=p=>p.i?{x:p.x+p.i[0],y:p.y+p.i[1]}:{x:p.x,y:p.y},hOut=p=>p.o?{x:p.x+p.o[0],y:p.y+p.o[1]}:{x:p.x,y:p.y};
/* 輪郭の辺を [始点, 取っ手, 取っ手, 終点] で返す。線なら 2 番目が null */
const segsOf=c=>c.map((a,i)=>{const b=c[(i+1)%c.length];return a.o||b.i?[a,hOut(a),hIn(b),b]:[a,null,null,b]});

/* ---------- 折れ線にする ---------- */
function flatCubic(p0,p1,p2,p3,tol,out,depth){
  const dx=p3.x-p0.x,dy=p3.y-p0.y,L=Math.hypot(dx,dy);
  const flat=L<1e-9?Math.max(dist(p0,p1),dist(p0,p2))<=tol:Math.max(Math.abs((p1.x-p0.x)*dy-(p1.y-p0.y)*dx),Math.abs((p2.x-p0.x)*dy-(p2.y-p0.y)*dx))/L<=tol;
  if(flat||depth>=16){out.push({x:p3.x,y:p3.y,c:false});return}
  const m=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2}),a=m(p0,p1),b=m(p1,p2),c=m(p2,p3),d=m(a,b),e=m(b,c),f=m(d,e);
  flatCubic(p0,a,d,f,tol,out,depth+1);flatCubic(f,e,c,p3,tol,out,depth+1);
}
function flatten(c,tol=.25){
  const out=[{x:c[0].x,y:c[0].y,c:!c[0].s}];
  segsOf(c).forEach(([a,p,q,b],i)=>{if(p)flatCubic(a,p,q,b,tol,out,0);else out.push({x:b.x,y:b.y,c:false});out[out.length-1].c=!b.s});
  out.pop();return out;
}

/* ---------- 3 次曲線の当てはめ（Schneider の方法） ---------- */
const v2=(x,y)=>({x,y}),vsub=(a,b)=>v2(a.x-b.x,a.y-b.y),vdot=(a,b)=>a.x*b.x+a.y*b.y;
function vunit(a){const l=Math.hypot(a.x,a.y);return l<1e-12?v2(1,0):v2(a.x/l,a.y/l)}
function bzP(Q,t){const u=1-t;return v2(u*u*u*Q[0].x+3*u*u*t*Q[1].x+3*u*t*t*Q[2].x+t*t*t*Q[3].x,u*u*u*Q[0].y+3*u*u*t*Q[1].y+3*u*t*t*Q[2].y+t*t*t*Q[3].y)}
function genBez(d,u,t1,t2){
  const n=d.length,p0=d[0],p3=d[n-1];let c00=0,c01=0,c11=0,x0=0,x1=0;
  for(let i=0;i<n;i++){
    const t=u[i],s=1-t,b0=s*s*s,b1=3*t*s*s,b2=3*t*t*s,b3=t*t*t,a1=v2(t1.x*b1,t1.y*b1),a2=v2(t2.x*b2,t2.y*b2);
    c00+=vdot(a1,a1);c01+=vdot(a1,a2);c11+=vdot(a2,a2);
    const tmp=v2(d[i].x-(p0.x*(b0+b1)+p3.x*(b2+b3)),d[i].y-(p0.y*(b0+b1)+p3.y*(b2+b3)));
    x0+=vdot(a1,tmp);x1+=vdot(a2,tmp);
  }
  const det=c00*c11-c01*c01,seg=dist(p0,p3);let al=0,ar=0;
  if(Math.abs(det)>1e-12){al=(x0*c11-x1*c01)/det;ar=(c00*x1-c01*x0)/det}
  if(al<1e-6*seg||ar<1e-6*seg||al>seg*4||ar>seg*4)al=ar=seg/3;
  return[p0,v2(p0.x+t1.x*al,p0.y+t1.y*al),v2(p3.x+t2.x*ar,p3.y+t2.y*ar),p3];
}
function nrRoot(Q,P,u){
  const q=bzP(Q,u),s=1-u,Q1=[0,1,2].map(i=>v2(3*(Q[i+1].x-Q[i].x),3*(Q[i+1].y-Q[i].y))),Q2=[0,1].map(i=>v2(2*(Q1[i+1].x-Q1[i].x),2*(Q1[i+1].y-Q1[i].y)));
  const q1=v2(s*s*Q1[0].x+2*s*u*Q1[1].x+u*u*Q1[2].x,s*s*Q1[0].y+2*s*u*Q1[1].y+u*u*Q1[2].y),q2=v2(s*Q2[0].x+u*Q2[1].x,s*Q2[0].y+u*Q2[1].y);
  const df=vsub(q,P),den=vdot(q1,q1)+vdot(df,q2);
  return Math.abs(den)<1e-12?u:clamp(u-vdot(df,q1)/den,0,1);
}
function fitCubic(d,t1,t2,err2,depth){
  const n=d.length;
  if(n===2){const L=dist(d[0],d[1])/3;return[[d[0],v2(d[0].x+t1.x*L,d[0].y+t1.y*L),v2(d[1].x+t2.x*L,d[1].y+t2.y*L),d[1]]]}
  const u=[0];for(let i=1;i<n;i++)u.push(u[i-1]+dist(d[i],d[i-1]));const T=u[n-1]||1;for(let i=0;i<n;i++)u[i]/=T;
  let bez=genBez(d,u,t1,t2),mx=0,sp=n>>1;
  const measure=()=>{mx=0;sp=n>>1;for(let i=1;i<n-1;i++){const q=bzP(bez,u[i]),e=(q.x-d[i].x)**2+(q.y-d[i].y)**2;if(e>=mx){mx=e;sp=i}}};
  measure();if(mx<err2)return[bez];
  /* ずれが大きすぎる区間は、繰り返しても収まらない。すぐに分ける */
  if(mx<err2*30)for(let k=0;k<6;k++){for(let i=0;i<n;i++)u[i]=nrRoot(bez,d[i],u[i]);bez=genBez(d,u,t1,t2);measure();if(mx<err2)return[bez]}
  if(depth>14)return[bez];
  const tc=vunit(vsub(d[sp-1],d[sp+1]));
  return[...fitCubic(d.slice(0,sp+1),t1,tc,err2,depth+1),...fitCubic(d.slice(sp),v2(-tc.x,-tc.y),t2,err2,depth+1)];
}
/* 閉じた折れ線 → 輪郭。35° より鋭い所と、線どうしが交わった所は角として残す。長くまっすぐな辺は、そのまま線にする */
const LONG=150;
function fitLoop(pts,err,o={}){ // o.only が真なら、角は p.c の印だけで決める（画像の境目用）。o.span は、向きを測る点の数
  const P=[];for(const p of pts){const l=P[P.length-1];if(l&&dist(l,p)<1e-9){l.c=l.c||p.c;continue}P.push({x:p.x,y:p.y,c:!!p.c})}
  if(P.length>1&&dist(P[0],P[P.length-1])<1e-9)P.pop();
  const n=P.length;if(n<3)return null;
  const at=i=>P[((i%n)+n)%n],turn=i=>{const u=vsub(at(i),at(i-1)),v=vsub(at(i+1),at(i)),L=Math.hypot(u.x,u.y)*Math.hypot(v.x,v.y);return L<1e-18?0:Math.acos(clamp(vdot(u,v)/L,-1,1))};
  const isC=P.map((p,i)=>{if(o.only)return p.c;const t=turn(i);return t>35*D2R||(p.c&&t>14*D2R)}),line=P.map((p,i)=>dist(p,at(i+1))>=LONG);
  let idx=[];for(let i=0;i<n;i++)if(isC[i]||line[i]||line[(i-1+n)%n])idx.push(i);if(!idx.length){let a=0,b=0;for(let i=1;i<n;i++){if(P[i].y>P[a].y)a=i;if(P[i].y<P[b].y)b=i}idx=a===b?[0,n>>1]:[Math.min(a,b),Math.max(a,b)]} // 角がなければ、上と下の端から始める
  const bez=[];
  idx.forEach((s,j)=>{
    const e=j===idx.length-1?idx[0]+n:idx[j+1],d=[];for(let i=s;i<=e;i++)d.push(at(i));if(d.length<2)return;
    if(e===s+1&&line[s%n]){bez.push([d[0],d[0],d[1],d[1]]);return}
    const k=clamp(o.span||1,1,Math.max(1,(e-s)>>1)),t1=isC[s%n]?vunit(vsub(at(s+k),at(s))):vunit(vsub(line[(s-1+n)%n]?at(s):at(s+k),at(s-k))),t2=isC[e%n]?vunit(vsub(at(e-k),at(e))):vunit(vsub(line[e%n]?at(e):at(e-k),at(e+k)));
    /* 点の間が空いていると、その間のふくらみを見逃す。12 単位ごとに点を補ってから当てはめる */
    const q=[d[0]];for(let i=1;i<d.length;i++){const a=d[i-1],b=d[i],m=Math.ceil(dist(a,b)/12);for(let j=1;j<=m;j++)q.push(j===m?b:v2(a.x+(b.x-a.x)*j/m,a.y+(b.y-a.y)*j/m))}
    for(const b of fitCubic(q,t1,t2,err*err,0)){
      const L=dist(b[0],b[3]);
      if(L>1e-9){ /* まっすぐな辺は、取っ手のない線にする */
        const dx=(b[3].x-b[0].x)/L,dy=(b[3].y-b[0].y)/L,off=q=>Math.abs((q.x-b[0].x)*dy-(q.y-b[0].y)*dx),pr=q=>(q.x-b[0].x)*dx+(q.y-b[0].y)*dy;
        if(off(b[1])<=err*.35&&off(b[2])<=err*.35&&pr(b[1])>=-err&&pr(b[2])<=L+err){b[1]=b[0];b[2]=b[3]}
      }
      bez.push(b);
    }
  });
  return bez.length?bezToContour(splitExtrema(bez)):null;
}
/* 上下左右の端に点を置く */
function splitExtrema(bez){
  const out=[];
  for(const b of bez){
    const T=[];
    if(b[1]!==b[0]||b[2]!==b[3])for(const k of['x','y']){
      const[p,q,r,s]=b.map(v=>v[k]),A=-p+3*q-3*r+s,B=2*(p-2*q+r),C=q-p,lo=Math.min(p,s)-.5,hi=Math.max(p,s)+.5;
      const R=Math.abs(A)<1e-9?(Math.abs(B)<1e-9?[]:[-C/B]):(D=>D<0?[]:[(-B+Math.sqrt(D))/(2*A),(-B-Math.sqrt(D))/(2*A)])(B*B-4*A*C);
      for(const t of R)if(t>.05&&t<.95){const v=bzP(b,t)[k];if(v<lo||v>hi)T.push(t)}
    }
    let rest=b,done=0;
    for(const t of T.sort((a,c)=>a-c)){const u=(t-done)/(1-done);if(u<.03||u>.97)continue;const[l,r]=splitBez(rest,u);out.push(l);rest=r;done=t}
    out.push(rest);
  }
  return out;
}
function splitBez(b,t){const m=(p,q)=>v2(p.x+(q.x-p.x)*t,p.y+(q.y-p.y)*t),a=m(b[0],b[1]),c=m(b[1],b[2]),d=m(b[2],b[3]),e=m(a,c),f=m(c,d),g=m(e,f);return[[b[0],a,e,g],[g,f,d,b[3]]]}
/* 曲線の並び → 輪郭。座標を整数にする */
function bezToContour(bez){
  const R=Math.round,out=[];
  bez.forEach((b,i)=>{
    const prev=bez[(i-1+bez.length)%bez.length],x=R(b[0].x),y=R(b[0].y),p={x,y},i1=[R(prev[2].x)-x,R(prev[2].y)-y],o1=[R(b[1].x)-x,R(b[1].y)-y];
    const l=out[out.length-1];if(l&&l.x===x&&l.y===y&&!o1[0]&&!o1[1])return;
    if(i1[0]||i1[1])p.i=i1;if(o1[0]||o1[1])p.o=o1;
    out.push(p);
  });
  return markSmooth(tidy(out));
}
/* 前後の向きがそろっている点に、なめらかの印を付ける（片側が線でもよい） */
function markSmooth(c){if(c)c.forEach((p,i)=>{delete p.s;if(!p.i&&!p.o)return;const n=c.length,a=c[(i-1+n)%n],b=c[(i+1)%n];if(isStraight(p.i||[a.x-p.x,a.y-p.y],p.o||[b.x-p.x,b.y-p.y]))p.s=1});return c}
const isStraight=(i,o)=>{const L=Math.hypot(...i)*Math.hypot(...o);return L>0&&(-i[0]*o[0]-i[1]*o[1])/L>Math.cos(6*D2R)};
/* 同じ位置に続く点を 1 つにする */
function tidy(c){const out=[];for(const p of c){const l=out[out.length-1];if(l&&l.x===p.x&&l.y===p.y){if(p.o)l.o=p.o;else delete l.o;if(!(l.i&&l.o))delete l.s;continue}out.push(p)}
  while(out.length>1&&out[0].x===out[out.length-1].x&&out[0].y===out[out.length-1].y){const l=out.pop();if(l.i)out[0].i=l.i}
  return out.length>=2?out:null}

/* ---------- 合成 ----------
   座標を整数の格子に丸め、交差と内外の判定を誤差のない整数演算で行う。
   ops = [{ sets: [{ loops, rule }] }]。各 op の内側 = どれかの set の内側 */
const mkSet=(loops,rule)=>({loops:loops.filter(l=>l&&l.length>=2),rule});
function ruleIn(rule,w){return rule==='evenodd'?Math.abs(w)%2===1:rule==='positive'?w>0:w!==0}
function boolPieces(ops){
  const sets=[];ops.forEach((op,oi)=>op.sets.forEach(st=>sets.push({st,oi})));
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
  for(const{st}of sets)for(const l of st.loops)for(const p of l){if(p.x<x0)x0=p.x;if(p.y<y0)y0=p.y;if(p.x>x1)x1=p.x;if(p.y>y1)y1=p.y}
  const out={pieces:[],un:p=>p};
  if(x0===Infinity)return out;
  const cx=(x0+x1)/2,cy=(y0+y1)/2,G=Math.min(1000,1.2e7/(Math.max(x1-x0,y1-y0)/2+1));
  out.un=p=>({x:p.x/G+cx,y:p.y/G+cy,c:p.c});
  const PT=new Map(),P=(x,y)=>{const k=x+','+y;let p=PT.get(k);if(!p){p={x,y,k,c:false};PT.set(k,p)}return p};
  const lt=(a,b)=>a.x<b.x||(a.x===b.x&&a.y<b.y),mk=(a,b,m)=>lt(a,b)?{a,b,m,sp:[]}:{a:b,b:a,m:m.map(([si,d])=>[si,-d]),sp:[]};
  let segs=[];
  sets.forEach(({st},si)=>{for(const l of st.loops){
    const Q=l.map(p=>{const o=P(Math.round((p.x-cx)*G),Math.round((p.y-cy)*G));if(p.c)o.c=true;return o});
    for(let i=0;i<Q.length;i++){const a=Q[i],b=Q[(i+1)%Q.length];if(a!==b)segs.push(mk(a,b,[[si,1]]))}
  }});
  const ix=(s,t)=>{
    const ax=s.a.x,ay=s.a.y,rx=s.b.x-ax,ry=s.b.y-ay,qx=t.a.x-ax,qy=t.a.y-ay,sx=t.b.x-t.a.x,sy=t.b.y-t.a.y,den=rx*sy-ry*sx;
    if(den!==0){
      let tn=qx*sy-qy*sx,un=qx*ry-qy*rx,D=den;if(D<0){D=-D;tn=-tn;un=-un}
      if(tn<0||tn>D||un<0||un>D)return false;
      const p=tn===0?s.a:tn===D?s.b:un===0?t.a:un===D?t.b:P(Math.round(ax+rx*tn/D),Math.round(ay+ry*tn/D));
      let ch=false;
      if(p!==s.a&&p!==s.b){s.sp.push(p);ch=true}
      if(p!==t.a&&p!==t.b){t.sp.push(p);ch=true}
      if(ch&&s.m[0][0]!==t.m[0][0])p.c=true;
      return ch;
    }
    if(qx*ry-qy*rx!==0)return false;
    const rr=rx*rx+ry*ry,ss=sx*sx+sy*sy;let ch=false;
    for(const p of[t.a,t.b]){const d=(p.x-ax)*rx+(p.y-ay)*ry;if(d>0&&d<rr){s.sp.push(p);ch=true}}
    for(const p of[s.a,s.b]){const d=(p.x-t.a.x)*sx+(p.y-t.a.y)*sy;if(d>0&&d<ss){t.sp.push(p);ch=true}}
    return ch;
  };
  for(let pass=0;pass<8;pass++){
    let changed=false;
    if(pass===0){
      segs.sort((p,q)=>p.a.x-q.a.x);
      let active=[];
      for(const s of segs){
        const sy0=Math.min(s.a.y,s.b.y),sy1=Math.max(s.a.y,s.b.y);
        active=active.filter(t=>t.b.x>=s.a.x);
        for(const t of active){if(Math.max(t.a.y,t.b.y)<sy0||Math.min(t.a.y,t.b.y)>sy1)continue;if(ix(s,t))changed=true}
        active.push(s);
      }
    }else{
      /* 丸めで新しくできた辺だけを、格子で近くの辺と調べ直す */
      const fresh=segs.filter(s=>s.fresh);if(!fresh.length)break;
      let bx0=Infinity,by0=Infinity,bx1=-Infinity,by1=-Infinity;
      for(const s of segs){bx0=Math.min(bx0,s.a.x);bx1=Math.max(bx1,s.b.x);by0=Math.min(by0,s.a.y,s.b.y);by1=Math.max(by1,s.a.y,s.b.y)}
      const n=Math.ceil(Math.sqrt(segs.length))+1,cw=Math.max(1,(bx1-bx0+1)/n),ch=Math.max(1,(by1-by0+1)/n),grid=new Map();
      const cells=(s,f)=>{const i0=Math.floor((s.a.x-bx0)/cw),i1=Math.floor((s.b.x-bx0)/cw),j0=Math.floor((Math.min(s.a.y,s.b.y)-by0)/ch),j1=Math.floor((Math.max(s.a.y,s.b.y)-by0)/ch);for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++)f(i*100003+j)};
      for(const s of segs)cells(s,k=>{let c=grid.get(k);if(!c)grid.set(k,c=[]);c.push(s)});
      const done=new Set();
      for(const s of fresh){done.add(s);const seen=new Set();cells(s,k=>{for(const t of grid.get(k)||[]){if(t===s||seen.has(t)||(t.fresh&&done.has(t)))continue;seen.add(t);if(ix(s,t))changed=true}})}
    }
    for(const s of segs)s.fresh=false;
    const nx=[];
    for(const s of segs){
      if(!s.sp.length){nx.push(s);continue}
      const rx=s.b.x-s.a.x,ry=s.b.y-s.a.y,pts=[...new Set(s.sp)].sort((p,q)=>((p.x-s.a.x)*rx+(p.y-s.a.y)*ry)-((q.x-s.a.x)*rx+(q.y-s.a.y)*ry));
      let prev=s.a;for(const p of[...pts,s.b]){if(p!==prev){const q=mk(prev,p,s.m.map(x=>x.slice()));q.fresh=true;nx.push(q)}prev=p}
    }
    const byK=new Map();
    for(const s of nx){
      const k=s.a.k+'|'+s.b.k,o=byK.get(k);
      if(!o){s.sp=[];byK.set(k,s);continue}
      for(const[si,d]of s.m){const e=o.m.find(x=>x[0]===si);if(e)e[1]+=d;else o.m.push([si,d])}
    }
    segs=[...byK.values()].map(s=>(s.m=s.m.filter(x=>x[1]!==0),s)).filter(s=>s.m.length);
    if(!changed)break;
  }
  /* 内外の判定：辺の中点から軸に平行な光線を伸ばし、横切る辺を数える（座標は 2 倍にして整数のまま） */
  const K=clamp(Math.ceil(Math.sqrt(segs.length)),1,512);
  const mkBins=(lo,hi,f)=>{const w=Math.max(1,(hi-lo+1)/K),b=Array.from({length:K},()=>[]);for(const s of segs){const[u,v]=f(s),k0=clamp(Math.floor((u-lo)/w),0,K-1),k1=clamp(Math.floor((v-lo)/w),0,K-1);for(let k=k0;k<=k1;k++)b[k].push(s)}return{lo,w,b}};
  let gx0=Infinity,gx1=-Infinity,gy0=Infinity,gy1=-Infinity;
  for(const s of segs){gx0=Math.min(gx0,s.a.x);gx1=Math.max(gx1,s.b.x);gy0=Math.min(gy0,s.a.y,s.b.y);gy1=Math.max(gy1,s.a.y,s.b.y)}
  const BY=mkBins(gy0,gy1,s=>[Math.min(s.a.y,s.b.y),Math.max(s.a.y,s.b.y)]),BX=mkBins(gx0,gx1,s=>[s.a.x,s.b.x]);
  const nS=sets.length,w=new Int32Array(nS),inside=W=>{const r=new Array(ops.length).fill(false);for(let si=0;si<nS;si++)if(!r[sets[si].oi]&&ruleIn(sets[si].st.rule,W[si]))r[sets[si].oi]=true;return r};
  for(const pc of segs){
    const dx=pc.b.x-pc.a.x,dy=pc.b.y-pc.a.y,Mx=pc.a.x+pc.b.x,My=pc.a.y+pc.b.y;
    let ux=0,uy=0;if(Math.abs(dy)>=Math.abs(dx))ux=-dy>0?1:-1;else uy=dx>0?1:-1;
    const B=ux?BY:BX,list=B.b[clamp(Math.floor(((ux?My:Mx)/2-B.lo)/B.w),0,K-1)];
    w.fill(0);
    for(const c of list){
      if(c===pc)continue;
      const ax=2*c.a.x-Mx,ay=2*c.a.y-My,bx=2*c.b.x-Mx,by=2*c.b.y-My,ta=-uy*ax+ux*ay,tb=-uy*bx+ux*by;
      if((ta<=0)===(tb<=0))continue;
      const sa=ux*ax+uy*ay,sb=ux*bx+uy*by,num=sa*tb-sb*ta;
      if((num>0)!==(tb-ta>0)||num===0)continue;
      const g=ta<=0?1:-1;for(const[si,d]of c.m)w[si]+=g*d;
    }
    pc.L=inside(w);for(const[si,d]of pc.m)w[si]-=d;pc.R=inside(w);
  }
  out.pieces=segs;
  return out;
}
/* 内側が左になる向きで境界をたどり、閉じた折れ線にする（外側は反時計回り、穴は時計回りになる） */
function boolLoops(B,pred){
  const dir=[];
  for(const pc of B.pieces){const l=pred(pc.L),r=pred(pc.R);if(l===r)continue;dir.push(l?{a:pc.a,b:pc.b}:{a:pc.b,b:pc.a})}
  const from=new Map();for(const d of dir){if(!from.has(d.a))from.set(d.a,[]);from.get(d.a).push(d)}
  const used=new Set(),out=[],TAU=Math.PI*2;
  for(const d0 of dir){
    if(used.has(d0))continue;
    const loop=[];let d=d0,ok=false;
    for(let g=0;g<=dir.length;g++){
      used.add(d);loop.push(d.a);
      const cands=(from.get(d.b)||[]).filter(c=>c===d0||!used.has(c));
      if(!cands.length)break;
      const inA=Math.atan2(d.a.y-d.b.y,d.a.x-d.b.x);let best=null,ba=Infinity;
      for(const c of cands){let a=(inA-Math.atan2(c.b.y-c.a.y,c.b.x-c.a.x))%TAU;if(a<0)a+=TAU;if(a<1e-12)a=TAU;if(a<ba){ba=a;best=c}}
      if(best===d0){ok=true;break}
      d=best;
    }
    if(ok&&loop.length>=3)out.push(cleanLoop(loop.map(B.un)));
  }
  return out.filter(l=>l.length>=3&&Math.abs(polyArea(l))>1e-6);
}
function cleanLoop(P){
  let changed=true;
  while(changed&&P.length>3){
    changed=false;
    for(let i=0;i<P.length&&P.length>3;i++){
      const a=P[(i-1+P.length)%P.length],p=P[i],b=P[(i+1)%P.length],ux=p.x-a.x,uy=p.y-a.y,vx=b.x-p.x,vy=b.y-p.y;
      if(Math.abs(ux*vy-uy*vx)<=1e-9*Math.max(1e-12,Math.hypot(ux,uy)*Math.hypot(vx,vy))&&ux*vx+uy*vy>0){P.splice(i,1);i--;changed=true}
    }
  }
  return P;
}
/* 重ねる順に並べた形から、できあがりの輪郭を作る。list = [{ loops: 折れ線の並び, e: 削るなら真 }] */
const CRUMB=100; // これより小さい輪郭（平方単位）は、ごみとして捨てる
function shapeOf(list,err){
  const B=boolPieces(list.map(o=>({sets:[mkSet(o.loops,'nonzero')]})));
  return boolLoops(B,L=>{let v=false;for(let i=0;i<L.length;i++)if(L[i])v=!list[i].e;return v}).filter(l=>Math.abs(polyArea(l))>=CRUMB).map(l=>fitLoop(l,err)).filter(Boolean);
}

/* ---------- 大きさ ---------- */
/* 輪郭のきっちりした外枠 [x0, y0, x1, y1]。空なら null */
function boundsOf(cs){
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;const add=(x,y)=>{if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y};
  for(const c of cs)for(const[a,p,q,b]of segsOf(c)){
    add(a.x,a.y);if(!p)continue;
    if(p.x>=x0&&p.x<=x1&&q.x>=x0&&q.x<=x1&&p.y>=y0&&p.y<=y1&&q.y>=y0&&q.y<=y1)continue;
    const B=[a,p,q,b];
    for(const k of['x','y']){
      const A=-a[k]+3*p[k]-3*q[k]+b[k],Q=2*(a[k]-2*p[k]+q[k]),C=p[k]-a[k],R=Math.abs(A)<1e-9?(Math.abs(Q)<1e-9?[]:[-C/Q]):(D=>D<0?[]:[(-Q+Math.sqrt(D))/(2*A),(-Q-Math.sqrt(D))/(2*A)])(Q*Q-4*A*C);
      for(const t of R)if(t>0&&t<1){const v=bzP(B,t);add(v.x,v.y)}
    }
  }
  return x0===Infinity?null:[x0,y0,x1,y1];
}
/* 輪郭は書き換えないので、外枠を覚えておける */
const BOX=new WeakMap(),bboxOf=cs=>{let b=BOX.get(cs);if(b===undefined)BOX.set(cs,b=boundsOf(cs));return b};
const countPts=cs=>cs.reduce((n,c)=>n+c.length,0);
/* SVG の d。上下を返す */
const pathD=(cs,dx=0)=>cs.map(c=>{let s=`M${c[0].x+dx} ${-c[0].y}`;for(const[,p,q,b]of segsOf(c))s+=p?`C${p.x+dx} ${-p.y} ${q.x+dx} ${-q.y} ${b.x+dx} ${-b.y}`:`L${b.x+dx} ${-b.y}`;return s+'Z'}).join('');
