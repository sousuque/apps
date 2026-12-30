/* 輪郭を手で直すための計算（仕様書の 10 章）。どれも元の輪郭を書き換えず、新しい輪郭の並びを返す
   点は「輪郭の番号:点の番号」の印で指す */
const ptKey=(c,p)=>c+':'+p,ptAt=k=>k.split(':').map(Number);
const vecOf=(x,y)=>{x=Math.round(x);y=Math.round(y);return x||y?[x,y]:null};
/* 取っ手を入れ替えた点。null なら取っ手をなくす */
function withH(p,i,o){const q={x:p.x,y:p.y};if(i)q.i=i;if(o)q.o=o;if(p.s&&(i||o))q.s=1;return q}
const setPt=(cs,c,p,q)=>cs.map((k,i)=>i===c?k.map((r,j)=>j===p?q:r):k);
/** 点を動かす。取っ手も一緒に動く */
function movePts(cs,sel,dx,dy){return cs.map((c,i)=>c.some((_,j)=>sel.has(ptKey(i,j)))?c.map((p,j)=>sel.has(ptKey(i,j))?{...p,x:Math.round(p.x+dx),y:Math.round(p.y+dy)}:p):c)}
/** 向きを変えずに、反対側の取っ手を一直線にそろえる */
const oppose=(v,h)=>{const L=Math.hypot(...h),l=Math.hypot(...v);return l?vecOf(-v[0]/l*L,-v[1]/l*L):h};
/** 取っ手を (x, y) へ動かす。side は 'i' か 'o'。free が真なら片側だけ動き、角になる */
function moveHandle(cs,c,p,side,x,y,free){
  const q=cs[c][p],n=cs[c].length,op=side==='i'?'o':'i';let v=vecOf(x-q.x,y-q.y),w=q[op]||null,s=q.s&&!free;
  if(s&&v){if(w)w=oppose(v,w);else{ /* 反対側がまっすぐな線なら、その延長の上だけを動く */
    const b=cs[c][side==='i'?(p+1)%n:(p-1+n)%n],u=vunit(vsub(q,b)),t=Math.max(0,v[0]*u.x+v[1]*u.y);v=vecOf(u.x*t,u.y*t)}}
  const r=withH({...q,s:s?1:0},side==='i'?v:w,side==='i'?w:v);return setPt(cs,c,p,r);
}
/** 点を「なめらか」か「角」にする */
function setSmooth(cs,c,p,on){
  const q=cs[c][p],n=cs[c].length,a=cs[c][(p-1+n)%n],b=cs[c][(p+1)%n];if(!on)return setPt(cs,c,p,withH({...q,s:0},q.i,q.o));
  let i=q.i,o=q.o;
  if(i&&o){const u=vunit(v2(o[0]/Math.hypot(...o)-i[0]/Math.hypot(...i),o[1]/Math.hypot(...o)-i[1]/Math.hypot(...i))),li=Math.hypot(...i),lo=Math.hypot(...o);i=vecOf(-u.x*li,-u.y*li);o=vecOf(u.x*lo,u.y*lo)}
  else if(i){const u=vunit(vsub(q,b)),l=Math.hypot(...i);i=vecOf(u.x*l,u.y*l)}
  else if(o){const u=vunit(vsub(q,a)),l=Math.hypot(...o);o=vecOf(u.x*l,u.y*l)}
  else{const u=vunit(vsub(b,a)),la=dist(a,q)/3,lb=dist(q,b)/3;i=vecOf(-u.x*la,-u.y*la);o=vecOf(u.x*lb,u.y*lb)}
  return setPt(cs,c,p,withH({...q,s:1},i,o));
}
/** p 番目の点の次の辺に、形を変えずに点を足す。t は辺の中での位置（0〜1） */
function insertPt(cs,c,p,t){
  const k=cs[c],a=k[p],b=k[(p+1)%k.length],[,h1,h2]=segsOf(k)[p];let A=a,B=b,N;
  if(!h1)N={x:Math.round(a.x+(b.x-a.x)*t),y:Math.round(a.y+(b.y-a.y)*t)};
  else{const[l,r]=splitBez([a,h1,h2,b],t),g=l[3];N=withH({x:Math.round(g.x),y:Math.round(g.y),s:1},vecOf(l[2].x-g.x,l[2].y-g.y),vecOf(r[1].x-g.x,r[1].y-g.y));A=withH(a,a.i,vecOf(l[1].x-a.x,l[1].y-a.y));B=withH(b,vecOf(r[2].x-b.x,r[2].y-b.y),b.o)}
  const out=k.map((q,j)=>j===p?A:j===(p+1)%k.length?B:q);out.splice(p+1,0,N);return cs.map((q,i)=>i===c?out:q);
}
/* 折れ線 d に、両端の向きを決めた 3 次曲線を 1 本だけ当てはめる。まっすぐなら null */
function fitOne(d,t1,t2){
  const a=d[0],b=d[d.length-1],L=dist(a,b);if(L>1e-9&&d.every(p=>Math.abs((p.x-a.x)*(b.y-a.y)-(p.y-a.y)*(b.x-a.x))/L<.8))return null;
  const u=[0];for(let i=1;i<d.length;i++)u.push(u[i-1]+dist(d[i],d[i-1]));const T=u[u.length-1]||1;for(let i=0;i<u.length;i++)u[i]/=T;
  let z=genBez(d,u,t1,t2);for(let k=0;k<12;k++){for(let i=0;i<d.length;i++)u[i]=nrRoot(z,d[i],u[i]);z=genBez(d,u,t1,t2)}return z;
}
/** 点を消し、残った点の間を、元の形に近い曲線でつなぐ。残りが 2 点以下になった輪郭は消える */
function removePts(cs,sel){
  return cs.map((c,ci)=>{
    const n=c.length,K=c.map((_,j)=>j).filter(j=>!sel.has(ptKey(ci,j)));if(K.length===n)return c;if(K.length<3)return null;const S=segsOf(c),H=new Map(K.map(j=>[j,{i:c[j].i,o:c[j].o}]));
    K.forEach((a,k)=>{const b=K[(k+1)%K.length],m=(b-a+n)%n;if(m===1)return;
      const d=[{x:c[a].x,y:c[a].y}];for(let j=0;j<m;j++){const[p,h1,h2,q]=S[(a+j)%n];if(h1)flatCubic(p,h1,h2,q,.3,d,0);else{const s=Math.max(1,Math.ceil(dist(p,q)/20));for(let t=1;t<=s;t++)d.push(v2(p.x+(q.x-p.x)*t/s,p.y+(q.y-p.y)*t/s))}}
      const A=c[a],B=c[b],z=fitOne(d,A.o?vunit(v2(...A.o)):vunit(vsub(d[1],d[0])),B.i?vunit(v2(...B.i)):vunit(vsub(d[d.length-2],d[d.length-1])));H.get(a).o=z&&vecOf(z[1].x-A.x,z[1].y-A.y);H.get(b).i=z&&vecOf(z[2].x-B.x,z[2].y-B.y)});
    return K.map(j=>withH(c[j],H.get(j).i,H.get(j).o));
  }).filter(Boolean);
}
/** 辺をつかんで曲げる。辺の上の t の所が (dx, dy) だけ動くように、両側の取っ手を動かす */
function bendSeg(cs,c,p,t,dx,dy){
  const k=cs[c],n=k.length,e=(p+1)%n,a=k[p],b=k[e],h1=a.o||[(b.x-a.x)/3,(b.y-a.y)/3],h2=b.i||[(a.x-b.x)/3,(a.y-b.y)/3],u=clamp(t,.1,.9),b1=3*(1-u)**2*u,b2=3*(1-u)*u*u,q=b1*b1+b2*b2,o=vecOf(h1[0]+dx*b1/q,h1[1]+dy*b1/q),i=vecOf(h2[0]+dx*b2/q,h2[1]+dy*b2/q);
  /* なめらかな点は、反対側の取っ手を回してそろえる。反対側が線なら、角にする */
  const A=withH({...a,s:a.s&&a.i?1:0},a.s&&a.i&&o?oppose(o,a.i):a.i,o),B=withH({...b,s:b.s&&b.o?1:0},i,b.s&&b.o&&i?oppose(i,b.o):b.o);
  return cs.map((r,j)=>j===c?r.map((v,m)=>n===1?v:m===p?A:m===e?B:v):r);
}
/** 一番近い辺 { c, p, t, d, x, y }。なければ null */
function nearestSeg(cs,x,y){
  let best=null;const q={x,y};
  cs.forEach((k,c)=>segsOf(k).forEach(([a,h1,h2,b],p)=>{
    if(!h1){const L=(b.x-a.x)**2+(b.y-a.y)**2,t=L?clamp(((x-a.x)*(b.x-a.x)+(y-a.y)*(b.y-a.y))/L,0,1):0,P=v2(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t),d=dist(P,q);if(!best||d<best.d)best={c,p,t,d,x:P.x,y:P.y};return}
    const Q=[a,h1,h2,b];let t=0,d=1e9;for(let i=0;i<=16;i++){const e=dist(bzP(Q,i/16),q);if(e<d){d=e;t=i/16}}if(best&&d>best.d+200)return;
    for(let s=1/16;s>1e-4;s/=2)for(const w of[t-s,t+s]){if(w<0||w>1)continue;const e=dist(bzP(Q,w),q);if(e<d){d=e;t=w}}if(!best||d<best.d){const P=bzP(Q,t);best={c,p,t,d,x:P.x,y:P.y}}
  }));return best;
}
const reverseC=c=>c.map((_,j)=>c[c.length-1-j]).map(p=>withH(p,p.o,p.i));
/** 選んだ輪郭（ids。null なら全部）を、x' = a x + c y + e、y' = b x + d y + f で変形する。裏返しになるときは、塗りが変わらないように向きも返す */
function transformC(cs,ids,[a,b,c,d,e,f]){
  const flip=a*d-b*c<0,R=Math.round;
  return cs.map((k,i)=>{if(ids&&!ids.has(i))return k;const q=k.map(p=>{const v=h=>h&&vecOf(a*h[0]+c*h[1],b*h[0]+d*h[1]);return withH({x:R(a*p.x+c*p.y+e),y:R(b*p.x+d*p.y+f),s:p.s},v(p.i),v(p.o))});return flip?reverseC(q):q});
}
/* 中心 (x, y) のまわりの変形 */
const about=(x,y,a,b,c,d)=>[a,b,c,d,x-a*x-c*y,y-b*x-d*y];
/** 点を減らす。元の形とのずれが err 単位までの間、ずれの一番小さい点から外す。角は、ほとんどまっすぐなときだけ外す */
function simplifyC(cs,err=3){
  return cs.map(c=>{
    const n=c.length;if(n<4)return c;const S=segsOf(c),N=c.map((p,i)=>({p,i:p.i,o:p.o,a:(i-1+n)%n,b:(i+1)%n,on:true,path:null}));
    S.forEach(([p,h1,h2,q],i)=>{const d=[{x:p.x,y:p.y}];if(h1)flatCubic(p,h1,h2,q,.2,d,0);else for(let k=1,m=Math.max(1,Math.ceil(dist(p,q)/20));k<=m;k++)d.push(v2(p.x+(q.x-p.x)*k/m,p.y+(q.y-p.y)*k/m));N[i].path=d});
    /* 各点での向き。短い取っ手は丸めで向きが狂うので、少し離れた所の点から求める */
    const ahead=(k,far)=>{let L=0,q=N[k].p;for(let m=k,g=0;g<n;m=(m+1)%n,g++)for(const p of N[m].path.slice(1)){L+=dist(p,q);q=p;if(L>=far)return p}return q},behind=(k,far)=>{let L=0,q=N[k].p;for(let m=(k-1+n)%n,g=0;g<n;m=(m-1+n)%n,g++)for(let j=N[m].path.length-2;j>=0;j--){const p=N[m].path[j];L+=dist(p,q);q=p;if(L>=far)return p}return q};
    N.forEach((m,k)=>{const lo=m.o?Math.hypot(...m.o):0,li=m.i?Math.hypot(...m.i):0,s=m.p.s;if(s&&Math.max(lo,li)>=16){const u=lo>=li?vunit(v2(...m.o)):vunit(v2(-m.i[0],-m.i[1]));m.to=u;m.ti=v2(-u.x,-u.y)}else if(s){const u=vunit(vsub(ahead(k,10),behind(k,10)));m.to=u;m.ti=v2(-u.x,-u.y)}else{m.to=lo>=16?vunit(v2(...m.o)):vunit(vsub(ahead(k,10),m.p));m.ti=li>=16?vunit(v2(...m.i)):vunit(vsub(behind(k,10),m.p))}});
    /* 点 k を外したときの、両隣をつなぐ曲線と、ずれ */
    const test=k=>{const m=N[k],A=N[m.a],B=N[m.b],d=[...A.path,...m.path.slice(1)],z=fitOne(d,A.to,B.ti)||[A.p,A.p,B.p,B.p],Z=Array.from({length:33},(_,i)=>bzP(z,i/32));let e=0,at=0;
      for(const q of d){let b=1e9,bi=at;for(let i=Math.max(0,at-1);i<Math.min(32,at+9);i++){const a=Z[i],c=Z[i+1],L=(c.x-a.x)**2+(c.y-a.y)**2,w=L?clamp(((q.x-a.x)*(c.x-a.x)+(q.y-a.y)*(c.y-a.y))/L,0,1):0,r=Math.hypot(q.x-a.x-(c.x-a.x)*w,q.y-a.y-(c.y-a.y)*w);if(r<b){b=r;bi=i}}at=bi;if(b>e)e=b}return{e:m.p.s?e:e*4,z,d}};
    let left=n;const T=N.map((_,k)=>test(k));
    while(left>3){let k=-1;for(let j=0;j<n;j++)if(N[j].on&&(k<0||T[j].e<T[k].e))k=j;if(T[k].e>err)break;
      const m=N[k],A=N[m.a],B=N[m.b],{z,d}=T[k];m.on=false;left--;A.b=m.b;B.a=m.a;A.path=d;A.o=vecOf(z[1].x-A.p.x,z[1].y-A.p.y);B.i=vecOf(z[2].x-B.p.x,z[2].y-B.p.y);T[m.a]=test(m.a);T[m.b]=test(m.b)}
    if(left===n)return c;const out=N.filter(m=>m.on).map(m=>withH(m.p,m.i,m.o));return Math.sign(polyArea(flatten(out)))===Math.sign(polyArea(flatten(c)))?out:c;
  });
}

/* ---------- 重なりと向き ---------- */
/* 折れ線の輪 P が、点 (x, y) を何回囲むか */
function windAt(P,x,y){let w=0;for(let i=0,n=P.length;i<n;i++){const a=P[i],b=P[(i+1)%n];if((a.y<=y)!==(b.y<=y)&&(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x>x)w+=b.y>a.y?1:-1}return w}
/* 交わっている輪の番号 hit と、そのうち自分と交わるもの self。辺がぴったり重なる図形も見つかるように、輪ごとにごくわずかずらして調べる */
function crossed(F0){
  const E=[],hit=new Set(),self=new Set(),F=F0.map((P,c)=>c?P.map(p=>({x:p.x+(c*.0131)%.06,y:p.y+(c*.0079)%.05})):P);F.forEach((P,c)=>{const n=P.length;for(let i=0;i<n;i++){const a=P[i],b=P[(i+1)%n];E.push({a,b,c,i,n,x0:Math.min(a.x,b.x),x1:Math.max(a.x,b.x),y0:Math.min(a.y,b.y),y1:Math.max(a.y,b.y)})}});
  E.sort((p,q)=>p.x0-q.x0);const side=(p,q,r)=>(q.x-p.x)*(r.y-p.y)-(q.y-p.y)*(r.x-p.x),N=E.length;
  for(let j=0;j<N;j++){const e=E[j];for(let k=j+1;k<N&&E[k].x0<=e.x1;k++){const f=E[k];if(f.y1<e.y0||f.y0>e.y1)continue;if(e.c===f.c){const g=Math.abs(e.i-f.i);if(g===1||g===e.n-1)continue}
    const s1=side(e.a,e.b,f.a),s2=side(e.a,e.b,f.b);if(!(s1>1e-7&&s2<-1e-7||s1<-1e-7&&s2>1e-7))continue;const s3=side(f.a,f.b,e.a),s4=side(f.a,f.b,e.b);if(s3>1e-7&&s4<-1e-7||s3<-1e-7&&s4>1e-7){hit.add(e.c);hit.add(f.c);if(e.c===f.c)self.add(e.c)}}}
  return{hit,self};
}
/* 面積の合計が、まとめたあとと同じなら、重なりはない（点や辺で接しているだけ） */
const unionOf=L=>{const P=L.map(c=>flatten(c,.2));return{P,out:boolLoops(boolPieces([{sets:[mkSet(P,'nonzero')]}]),v=>v[0])}};
function overlapped({P,out}){const sum=Q=>Q.reduce((s,l)=>s+polyArea(l),0);return Math.abs(sum(P)-sum(out))>2}
const FIXES={over:'重なりをまとめる',dir:'輪郭の向きをそろえる',dup:'重なった点を除く',tiny:'小さすぎる輪郭を除く'};
/** 見た目を変えずに、輪郭を整える → { c, fixes: したこと }。直す所がなければ、c は元のまま */
function cleanUp(cs){
  /* まとめたあと、座標の丸めでわずかな交わりが残ることがある。なくなるまで、3 回まで繰り返す */
  let r=cleanOnce(cs);if(!r.fixes.includes('over'))return r;const F=r.fixes;for(let i=0;i<2;i++){const q=cleanOnce(r.c);if(!q.fixes.length)break;r=q}return{c:r.c,fixes:F};
}
function cleanOnce(cs){
  const did=new Set();let L=[];
  for(const c of cs){const dup=c.some((p,i)=>{const q=c[(i+1)%c.length];return c.length>1&&p.x===q.x&&p.y===q.y}),k=dup?tidy(c.map(p=>({...p}))):c;if(dup)did.add('dup');if(k)L.push(k);else did.add('tiny')}
  let F=L.map(c=>flatten(c,.5)),{hit:X,self}=crossed(F);
  /* 小さすぎる輪郭を除く。8 の字のように自分と交わるものは、面積が打ち消し合うので、ここでは除かない */
  const ok=F.map((P,k)=>self.has(k)||Math.abs(polyArea(P))>=CRUMB);if(ok.includes(false)){did.add('tiny');L=L.filter((_,k)=>ok[k]);F=F.filter((_,k)=>ok[k]);if(X.size)X=crossed(F).hit}
  const U=X.size?unionOf(L):null;if(U&&!overlapped(U))X.clear();
  if(X.size){
    did.add('over');const{P}=U,out=U.out.filter(l=>Math.abs(polyArea(l))>=CRUMB),box=l=>{let a=1e9,b=1e9,c=-1e9,d=-1e9;for(const p of l){a=Math.min(a,p.x);b=Math.min(b,p.y);c=Math.max(c,p.x);d=Math.max(d,p.y)}return[a,b,c,d]},B=P.map(box);
    /* 交わっていない輪郭は、曲線を当て直さずに元のものを使う */
    L=out.map(l=>{const b=box(l),i=B.findIndex((q,k)=>!X.has(k)&&q.every((v,j)=>Math.abs(v-b[j])<.02)&&Math.abs(Math.abs(polyArea(P[k]))-Math.abs(polyArea(l)))<2);if(i<0)return fitLoop(l,1);return Math.sign(polyArea(l))===Math.sign(polyArea(P[i]))?L[i]:reverseC(L[i])}).filter(Boolean);
  }else L=L.map((c,k)=>{
    const s=polyArea(F[k])>0?1:-1,p=F[k][0],q=F[k][1],x=(p.x+q.x)/2,y=(p.y+q.y)/2+1e-6;let w=0;F.forEach((P,j)=>{if(j!==k)w+=windAt(P,x,y)});const inn=w+s!==0,ex=w!==0;
    if(inn===ex){did.add('over');return null}if((s>0)!==inn){did.add('dir');return reverseC(c)}return c}).filter(Boolean);
  return did.size&&L.length?{c:L,fixes:[...did]}:{c:cs,fixes:[]}; // 全部が小さすぎるときは、消さずに残す
}
/* 形は書き換えないので、答えを覚えておける */
const CLEAN=new WeakMap(),keepClean=(cs,r)=>{CLEAN.set(cs,r);if(r.c!==cs)CLEAN.set(r.c,{c:r.c,fixes:[]});return r},cleanOf=cs=>CLEAN.get(cs)||keepClean(cs,cleanUp(cs));
