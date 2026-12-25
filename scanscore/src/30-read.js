/* 見つけた記号を組み立てて、段・小節・音符にする。帯の座標は 1 間 = 8px、いちばん下の線が y=96。pos は下の線を 0 とした、半間ごとの高さ */
const LINE1=TOP+4*PXS,posOf=y=>(LINE1-y)/(PXS/2),yOfPos=p=>LINE1-p*PXS/2;
/* 音の高さは「ドから数えた段」（C4=28）。top ではなく、下の線の段で持つ */
const CLEF={G:{n:'ト音記号',b:30},G8:{n:'ト音記号（1 オクターブ下）',b:23},F:{n:'ヘ音記号',b:18},C1:{n:'ソプラノ記号',b:28},C2:{n:'メゾソプラノ記号',b:26},C3:{n:'アルト記号',b:24},C4:{n:'テノール記号',b:22}};
const SHARPS=[3,0,4,1,5,2,6],FLATS=[6,2,5,1,4,0,3];   /* 調号の付く順（C=0） */

const inkAt=(r,x,y)=>x<0||y<0||x>=r.W||y>=STRIP_H?0:r.img[(y|0)*r.W+(x|0)];
/** 縦の線のように、y0〜y1 が黒く続く割合 */
function colInk(r,x,y0,y1,rad=1){let c=0,n=0;for(let y=Math.round(y0);y<=y1;y++){let v=0;for(let d=-rad;d<=rad;d++)v=Math.max(v,inkAt(r,x+d,y));if(v>.42)c++;n++}return n?c/n:0}

/** 段（つながった五線）に分ける */
function groupStaves(pg){const{staves,ink,W,H}=pg,G=[];
  const joined=(a,b)=>{const s=Math.max(a.s,b.s);let best=0;const xa=Math.max(0,Math.min(a.x0,b.x0)-s*.8|0),xb=Math.min(W-1,Math.max(a.x0,b.x0)+s*1.2|0);if(Math.abs(a.x0-b.x0)>s*4)return 0;
    for(let x=xa;x<=xb;x++){const y0=Math.round(staffY(a,x)+2*a.s+1),y1=Math.round(staffY(b,x)-2*b.s-1);if(y1<=y0)return 1;let c=0;for(let y=y0;y<=y1;y++){const o=y*W+x;if(ink[o]>90||x>0&&ink[o-1]>90||x<W-1&&ink[o+1]>90)c++}best=Math.max(best,c/(y1-y0+1))}return best};
  staves.forEach((f,i)=>{if(i&&joined(staves[i-1],f)>.86)G[G.length-1].push(i);else G.push([i])});return G}

/** 棒の地図から、縦の棒を取り出す */
function findStems(q){const{seg,w,h}=q,off=SEG_STEM*w*h,lab=new Uint8Array(w*h),out=[];
  for(let x=0;x<w;x++)for(let y=0;y<h;y++){const o=y*w+x;if(lab[o]||seg[off+o]<105)continue;const st=[o];lab[o]=1;let x0=x,x1=x,y0=y,y1=y,sx=0,sw=0;
    while(st.length){const c=st.pop(),cx=c%w,cy=c/w|0,v=seg[off+c];sx+=cx*v;sw+=v;if(cx<x0)x0=cx;if(cx>x1)x1=cx;if(cy<y0)y0=cy;if(cy>y1)y1=cy;for(let b=-1;b<2;b++)for(let a=-1;a<2;a++){const X=cx+a,Y=cy+b;if(X<0||Y<0||X>=w||Y>=h)continue;const n=Y*w+X;if(!lab[n]&&seg[off+n]>=105){lab[n]=1;st.push(n)}}}
    if(y1-y0>=2)out.push({x:(sx/sw+.5)*2,y0:y0*2,y1:y1*2+2,w:(x1-x0+1)*2})}
  /* 途中で切れた棒をつなぐ */
  out.sort((a,b)=>a.y0-b.y0);for(let i=0;i<out.length;i++)for(let j=i+1;j<out.length;j++){const a=out[i],b=out[j];if(Math.abs(a.x-b.x)<2.2&&b.y0-a.y1<12&&b.y0>=a.y0){const la=a.y1-a.y0,lb=b.y1-b.y0;a.x=(a.x*la+b.x*lb)/(la+lb);a.y1=Math.max(a.y1,b.y1);out.splice(j,1);j=i}}
  return out.filter(s=>s.y1-s.y0>=9)}

/** 小節線の候補 */
function findBars(q,r){const{seg,w,h}=q,off=SEG_BAR*w*h,ya=TOP>>1,yb=LINE1>>1,v=new Float32Array(w),out=[];
  for(let x=0;x<w;x++){let c=0;for(let y=ya;y<=yb;y++){let m=0;for(let d=-1;d<2;d++)if(x+d>=0&&x+d<w)m=Math.max(m,seg[off+y*w+x+d]);c+=m>110?1:m/255*.6}v[x]=c/(yb-ya+1)}
  /* 細くて薄い線は、左右の画素と合わせて濃さを見る */
  const thin=(u,a=TOP+1,b=LINE1)=>{let c=0,n=0;for(let y=a;y<b;y++){if((y-TOP)%PXS===0)continue;n++;if(inkAt(r,u-1,y)+inkAt(r,u,y)+inkAt(r,u+1,y)>.42)c++}return c/n},near=u=>q.syms.some(s=>s.g===0&&s.p>.4&&Math.abs(s.x-u)<9&&s.y>TOP-14&&s.y<LINE1+14);
  /* 弧などが重なって地図では薄くても、上の線から下の線までまっすぐ続き、そばに符頭がなければ小節線 */
  for(let x=1;x<w-1;x++)if(v[x]>.2&&v[x]<=.62){const u=x*2;for(const d of[0,1,-1])if(thin(u+d)>.96&&!near(u+d)){v[x]=.7;break}}
  for(let x=0;x<w;x++)if(v[x]>.62){let a=x;while(x+1<w&&v[x+1]>.62)x++;let bx=0,b=-1;for(let u=a*2-1;u<=x*2+3;u++){const c=thin(u)+colInk(r,u,TOP+1,LINE1-1,0)*.01;if(c>b+.001){b=c;bx=u}}
    if(b<.6)continue;let l=bx,k=bx;while(k<x*2+14&&colInk(r,k+1,TOP+1,LINE1-1,0)>.75)k++;while(l>a*2-14&&colInk(r,l-1,TOP+1,LINE1-1,0)>.75)l--;out.push({x:(l+k)/2,wd:k-l+1,p:Math.max(...v.slice(a,x+1))*.6+Math.min(1,b)*.4});x=Math.max(x,k>>1)}
  return out}

/** 弧（タイ・スラー）の地図から、つながりごとの両端を取り出す */
function findArcs(q){const{seg,w,h}=q,off=SEG_ARC*w*h,lab=new Uint8Array(w*h),out=[];
  for(let o=0;o<w*h;o++){if(lab[o]||seg[off+o]<100)continue;const st=[o],col=new Map();lab[o]=1;let n=0;while(st.length){const c=st.pop(),cx=c%w,cy=c/w|0;n++;const e=col.get(cx)||[0,0];e[0]+=cy;e[1]++;col.set(cx,e);for(let b=-1;b<2;b++)for(let a=-1;a<2;a++){const X=cx+a,Y=cy+b;if(X<0||Y<0||X>=w||Y>=h)continue;const m=Y*w+X;if(!lab[m]&&seg[off+m]>=100){lab[m]=1;st.push(m)}}}
    const xs=[...col.keys()].sort((a,b)=>a-b);if(xs.length<4)continue;const yy=(i,j)=>{let s=0,c=0;for(let k=i;k<=j;k++){const e=col.get(xs[k]);s+=e[0];c+=e[1]}return(s/c+.5)*2},L=xs.length;out.push({x0:xs[0]*2,x1:xs[L-1]*2+2,y0:yy(0,Math.min(1,L-1)),y1:yy(Math.max(0,L-2),L-1),ym:yy(L*.4|0,Math.min(L-1,L*.6|0))})}
  out.sort((a,b)=>a.x0-b.x0);for(let i=0;i<out.length;i++)for(let j=0;j<out.length;j++){const a=out[i],b=out[j];if(i===j||!a||!b)continue;const g=b.x0-a.x1;if(g>-3&&g<9&&Math.abs(b.y0-a.y1)<4){a.x1=b.x1;a.y1=b.y1;a.ym=(a.ym+b.ym)/2;out.splice(j,1);i=-1;break}}
  return out}

/** 8va・8vb：同じ間隔で並ぶ点線と、その左の「8」（輪が 2 つある字）を探す */
function findOct(r){const out=[];for(const[ya,yb,d]of[[4,60,1],[101,156,-1]])for(let y=ya;y<yb;y++){const on=x=>inkAt(r,x,y)>.33&&inkAt(r,x,y-2)<.3&&inkAt(r,x,y+2)<.3;let L=[],x=0;const end=()=>{if(L.length>=5){const a=median(L.map(q=>q[1]-q[0])),g=median(L.slice(1).map((q,i)=>q[0]-L[i][1]));if(a>2.4&&g>2.4&&L[L.length-1][1]-L[0][0]>=30&&L.every(q=>Math.abs(q[1]-q[0]-a)<=2.5)&&L.slice(1).every((q,i)=>Math.abs(q[0]-L[i][1]-g)<=2.5))out.push({d,y,x0:L[0][0],x1:L[L.length-1][1],n:L.length})}L=[]};
    while(x<r.W){while(x<r.W&&!on(x))x++;const a=x;while(x<r.W&&on(x))x++;const n=x-a;if(n<2||n>14){if(n)end();continue}if(L.length&&(a-L[L.length-1][1]>14||a-L[L.length-1][1]<2))end();L.push([a,x])}end()}
  out.sort((a,b)=>b.n-a.n);const K=[];for(const o of out)if(!K.some(k=>k.d===o.d&&Math.abs(k.y-o.y)<4&&o.x0<k.x1&&o.x1>k.x0)&&eight(r,o))K.push(o);return K}
function eight(r,o){const X0=o.x0-40,Y0=o.y-16,w=60,h=32,m=new Uint8Array(w*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++)m[y*w+x]=inkAt(r,X0+x,Y0+y)>.24?1:0;const seen=new Uint8Array(w*h),flood=(i,v,B,eight)=>{const st=[i],C=[];seen[i]=1;let edge=0;while(st.length){const c=st.pop(),x=c%w,y=c/w|0;C.push(c);if(x<=B[0]||x>=B[2]||y<=B[1]||y>=B[3])edge=1;for(let b=-1;b<2;b++)for(let a=-1;a<2;a++){if(!eight&&a&&b||!a&&!b)continue;const X=x+a,Y=y+b;if(X<B[0]||Y<B[1]||X>B[2]||Y>B[3])continue;const n=Y*w+X;if(!seen[n]&&m[n]===v){seen[n]=1;st.push(n)}}}return{C,edge}};
  for(let i=0;i<w*h;i++)if(m[i]&&!seen[i]){const{C}=flood(i,1,[0,0,w-1,h-1],1),xs=C.map(c=>c%w),ys=C.map(c=>c/w|0),B=[Math.min(...xs)-1,Math.min(...ys)-1,Math.max(...xs)+1,Math.max(...ys)+1],cw=B[2]-B[0]-1,ch=B[3]-B[1]-1;if(cw<4||cw>14||ch<7||ch>19||B[0]<0||B[1]<0||B[3]>=h)continue;let holes=0;const S2=new Set(C);const old=m.slice();for(let k=0;k<w*h;k++)m[k]=S2.has(k)?1:0;const sv=seen.slice();seen.fill(0);for(let y=B[1];y<=B[3];y++)for(let x=B[0];x<=B[2];x++){const k=y*w+x;if(!m[k]&&!seen[k]){const q=flood(k,0,B,0);if(!q.edge&&q.C.length>=2)holes++}}m.set(old);seen.set(sv);if(holes===2){o.xs=X0+B[0];return true}}
  return false}

/** 棒のそばの、けたの本数。左右それぞれ 2 か所で数え、少ないほうをとってから、多い側を選ぶ */
function countBeams(q,r,x,yEnd,dir,lim){const{seg,w,h}=q,off=SEG_BEAM*w*h;
  const at=X=>{const cx=Math.round(X/2-.5);if(cx<0||cx>=w)return 0;const a=Math.max(0,Math.round((yEnd-dir*7)/2)),n=Math.round(lim/2);let y=a,gap=0,st=-1,en=-1;
    for(let i=0;i<n;i++,y+=dir){if(y<0||y>=h)break;if(seg[off+y*w+cx]>=115){if(st<0){if(i>9)break;st=y}en=y;gap=0}else if(st>=0&&++gap>2)break}
    if(st<0)return 0;const y0=Math.min(st,en)*2,y1=Math.max(st,en)*2+2,X1=Math.round(X),ns=clampN(Math.round((y1-y0+2)/6),1,4);
    /* 元の画像で、太さのある黒い帯だけを数える（五線は細いので入れない） */
    let c=0,run=0;const end=()=>{if(run>=2.6)c+=Math.max(1,Math.round((run+1.6)/6));run=0};for(let v=y0-2;v<=y1+2;v++){const k=(inkAt(r,X1,v)+inkAt(r,X1+1,v)+inkAt(r,X1-1,v))/3;if(k>.5)run+=1;else end()}end();
    return c?clampN(c,Math.max(1,ns-1),ns+1):ns};
  const side=d=>{const u=at(x+d*4),v=at(x+d*6.5);return u&&v?Math.min(u,v):u||0};return Math.max(side(-1),side(1))}
/** 2 本の棒が、けたでつながっているか */
function beamed(q,a,b){const{seg,w,h}=q,off=SEG_BEAM*w*h;let ok=0,n=0;for(let t=.15;t<.9;t+=.1){const x=Math.round((a.x+(b.x-a.x)*t)/2),y=(a.ye+(b.ye-a.ye)*t)/2;let v=0;for(let d=-3;d<=3;d++){const Y=Math.round(y+d);if(Y>=0&&Y<h&&x>=0&&x<w)v=Math.max(v,seg[off+Y*w+x])}n++;if(v>=120)ok++}return ok/n>.75}

/** 五線 1 段ぶんの記号を、音符のまとまりにする。q は decode の結果、r は帯 */
function readStaff(q,r,f,nb=[]){
  /* となりの五線の中にある記号は、そちらのもの */
  const alien=s=>{const[u,v]=toPage(f,r,s.x,s.y);return nb.some(o=>{const x=clampN(u,o.x0,o.x1);if(Math.abs(x-u)>o.s*2)return false;const p=4-(v-staffY(o,x))/(staffS(o,x)/2);return p>-1.4&&p<9.4})};
  const S=q.syms,heads=[],rests=[],acc=[],dots=[],flags=[],clefs=[],ts=[],tup=[],art=[],rep=[],dyn=[];
  for(const s of S){const p=posOf(s.y);s.pos=p;if((p<-2.5||p>10.5)&&s.g!==9&&s.g!==10&&alien(s))continue;
    if(s.g===0){const pr=Math.round(p),out=pr>8?pr-8:pr<0?-pr:0;
      /* 加線があるか。となりの五線の音符や、文字の切れ端を外す */
      if(out>=2){let c=0,n=0;for(let l=pr>8?10:-2;pr>8?l<=pr:l>=pr;l+=pr>8?2:-2){n++;const y=yOfPos(l);let k=0;for(const dx of[-6,-5,5,6]){let v=0;for(let d=-1.5;d<=1.5;d+=.5)v=Math.max(v,inkAt(r,s.x+dx,y+d));if(v>.33)k++}if(k>=2)c++}s.led=c/n;if(s.led<.5)continue}
      else s.led=1;
      if(s.p<(out>4?.45:.33))continue;s.pr=pr;heads.push(s)}
    else if(s.g===3||s.g===4){if(p>-5&&p<13?s.p>(s.g===4?.24:.4):p>-11&&p<19&&s.p>.38&&s.g===4)rests.push(s)}
    else if(s.g===1){if(p>-12&&p<20)acc.push(s)}
    else if(s.k==='dot'||s.k==='stacc')dots.push(s);else if(s.k==='repdot')rep.push(s);
    else if(s.g===7||s.g===8)flags.push(s);else if(s.g===2){const fit=s.k==='fClef'?Math.abs(p-5.3)<.55:s.k==='cClef'?s.p>.42:Math.abs(p-3.7)<.5;if(p>-2&&p<10&&(s.p>.5||s.p>.17&&fit))clefs.push(s)}
    else if(s.k==='tup3'||s.k==='tupN')tup.push(s);else if(s.g===6)ts.push(s);else if(s.g===9)art.push(s);else if(s.g===10)dyn.push(s)}
  /* ト音記号のすぐ下の小さな 8（1 オクターブ下） */
  for(const c of clefs)if(c.k==='gClef'){const box=(x0,x1,y0,y1)=>{let v=0,n=0;for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){v+=inkAt(r,x,y)>.3?1:0;n++}return v/n},x=Math.round(c.x);let m=0;for(const y of[110,112,114])for(const d of[-4,-2,0,2])if(box(x+d-3,x+d+4,y+9,y+12)<.12&&Math.max(box(x+d-12,x+d-6,y,y+6),box(x+d+7,x+d+13,y,y+6))<.1)m=Math.max(m,Math.min(box(x+d-3,x+d+4,y,y+3),box(x+d-3,x+d+4,y+2,y+5)));if(m>.24&&m<.97||c.alt&&c.alt[0]==='gClef8'&&c.alt[1]>.45)c.k='gClef8'}
  const stems=findStems(q),E=[];
  for(const s of stems)s.h=[];
  /* 符頭を棒に付ける */
  for(const h of heads){if(h.k==='hw')continue;const C=[];for(const s of stems){const dx=s.x-h.x,a=Math.abs(dx);if(a<1.6||a>8.5||h.y<s.y0-5.5||h.y>s.y1+5.5)continue;const top=h.y-s.y0,bot=s.y1-h.y,side=dx>0?(bot<top?0:1.6):(top<bot?0:1.6);C.push([Math.abs(a-(h.k==='grace'?3.2:4.6))+side,s,dx>0?1:-1])}
    C.sort((a,b)=>a[0]-b[0]);if(!C.length||C[0][0]>4.4){h.free=1;continue}C[0][1].h.push(h);h.st=C[0][1];const d=C.find((c,i)=>i&&c[2]!==C[0][2]&&c[0]<2.2);if(d&&C[0][0]<2.2)(h.two=h.two||[]).push(d[1])}
  /* 上の段の下向きの棒と、下の段の上向きの棒が 1 本に見えるとき：上の符頭は棒の右、下の符頭は棒の左にある */
  for(const s of[...stems]){if(s.h.length<2)continue;const L=[...s.h].sort((a,b)=>a.y-b.y);let k=0;while(k<L.length&&s.x<L[k].x)k++;if(!k||k===L.length||L.slice(k).some(h=>s.x<h.x)||L[k].y-L[k-1].y<30)continue;const off=SEG_STEM*q.w*q.h,cx=Math.round(s.x/2-.5);let m=(L[k-1].y+L[k].y)/2,v=1e9;for(let y=Math.ceil((L[k-1].y+14)/2);y<=(L[k].y-14)/2;y++){let u=0;for(let d=-1;d<2;d++)u=Math.max(u,q.seg[off+y*q.w+cx+d]||0);u+=Math.abs(y*2-(L[k-1].y+L[k].y)/2)*.5;if(u<v){v=u;m=y*2}}
    const n={x:s.x,y0:m+2,y1:s.y1,w:s.w,h:L.slice(k)};for(const h of n.h)h.st=n;s.h=L.slice(0,k);s.y1=m;stems.push(n)}
  /* 上向きと下向きの棒が 1 つの符頭を分け合うとき（2 つの声部が同じ音） */
  for(const h of heads)if(h.two)for(const s of h.two){const a=h.st,ups=t=>(Math.min(...[...t.h,h].map(k=>k.y))-t.y0)>(t.y1-Math.max(...[...t.h,h].map(k=>k.y)));if(s!==a&&ups(s)!==ups(a)&&s.y1-s.y0>14&&a.y1-a.y0>14)s.h.push(h)}
  const mk=(hs,s)=>{const g=hs.every(h=>h.k==='grace'),e={k:'n',h:hs,x:0,sd:0,g};if(s){const t=Math.min(...hs.map(h=>h.y)),b=Math.max(...hs.map(h=>h.y));e.sd=t-s.y0>=s.y1-b?1:-1;e.ye=e.sd>0?s.y0:s.y1;e.sx=s.x;e.len=e.sd>0?t-s.y0:s.y1-b;const nr=hs.filter(h=>(s.x-h.x)*e.sd>0);e.x=median((nr.length?nr:hs).map(h=>h.x))}else e.x=median(hs.map(h=>h.x));e.p=Math.min(...hs.map(h=>h.p));return e};
  /* 符頭の外へほとんど出ない棒は、白い符頭のふちなどの見間違い。ほかの棒に付いている符頭は、そちらに任せる */
  for(const s of stems)if(s.h.length){const t=Math.min(...s.h.map(h=>h.y)),b=Math.max(...s.h.map(h=>h.y));if(Math.max(t-s.y0,s.y1-b)<11){const o=h=>stems.some(q=>q!==s&&q.h.includes(h)&&Math.max(Math.min(...q.h.map(k=>k.y))-q.y0,q.y1-Math.max(...q.h.map(k=>k.y)))>=11);s.h=s.h.filter(h=>!o(h))}}
  for(const s of stems)if(s.h.length){const e=mk(s.h,s);e.stem=s;E.push(e)}
  /* 棒のない黒い符頭：元の画像で棒を探す */
  for(const h of heads.filter(h=>h.free&&h.k!=='hw')){let b=null;for(const dx of[3.5,4.5,5.5,-3.5,-4.5,-5.5])for(const d of[-1,1]){let n=0,y=h.y;while(n<40&&Math.max(inkAt(r,h.x+dx,y),inkAt(r,h.x+dx-1,y),inkAt(r,h.x+dx+1,y))>.4){n++;y+=d}if(n>13&&(!b||n>b.n))b={n,x:h.x+dx,y0:d<0?y:h.y,y1:d<0?h.y:y}}
    if(!b){if(h.k==='hh'&&h.p<.75){h.k='hw';continue}if(h.k==='grace'||h.p<.6){h.bad=1;continue}}const o=b&&E.find(e=>e.stem&&Math.abs(e.stem.x-b.x)<2.5&&h.y>e.stem.y0-6&&h.y<e.stem.y1+6);if(o){o.h.push(h);const n=mk(o.h,o.stem);Object.assign(o,n)}else{const s=b?{x:b.x,y0:b.y0,y1:b.y1,h:[h]}:null;const e=mk([h],s);if(s)e.stem=s;E.push(e)}}
  /* 全音符：近い x をまとめる */
  const ws=heads.filter(h=>h.k==='hw').sort((a,b)=>a.x-b.x);while(ws.length){const a=[ws.shift()];while(ws.length&&ws[0].x-a[0].x<10)a.push(ws.shift());E.push(mk(a,null))}
  /* 長さ */
  for(const e of E){const c={};for(const h of e.h)c[h.k==='grace'?'hb':h.k]=(c[h.k==='grace'?'hb':h.k]||0)+h.p;const k=Object.keys(c).sort((a,b)=>c[b]-c[a])[0];e.d=k==='hw'?1:k==='hh'?2:4;e.bn=0;
    if(e.stem&&k!=='hw'){const hy=e.sd>0?Math.min(...e.h.map(h=>h.y)):Math.max(...e.h.map(h=>h.y)),lim=Math.max(8,Math.abs(hy-e.ye)-3);const n=countBeams(q,r,e.stem.x,e.ye,e.sd>0?1:-1,Math.min(30,lim+7));
      let F=null;for(const s of flags){const ud=s.g===7?1:-1,dx=s.x-e.stem.x,dy=(s.y-e.ye)*e.sd;if(ud===e.sd&&dx>-3&&dx<11&&dy>-6&&dy<30&&s.p>.35&&(!F||s.p>F.p))F=s}
      if(k==='hb'){if(n){e.d=4<<n;e.bn=n;if(F&&F.p>.8&&n<2)e.fl=F}if(F&&(!n||F.p>.6&&!hasNeighbor(E,e))){e.d={8:8,16:16,32:32}[+F.k.slice(1,-1)];e.bn=0;e.fl=F}}else if(n&&e.p<.6){e.d=4<<n;e.bn=n}}}
  function hasNeighbor(E,e){return E.some(o=>o!==e&&o.stem&&Math.abs(o.stem.x-e.stem.x)<90&&o.bn!==0&&beamed(q,{x:e.stem.x,ye:e.ye},{x:o.stem.x,ye:o.ye}))}
  E.sort((a,b)=>a.x-b.x);
  /* けたのつながり */
  let bid=0;const B=E.filter(e=>e.bn&&e.stem).sort((a,b)=>a.stem.x-b.stem.x);for(let i=0;i<B.length;i++)for(let j=i+1;j<Math.min(B.length,i+5);j++){const a=B[i],b=B[j];if(!!a.g!==!!b.g)continue;if(beamed(q,{x:a.stem.x,ye:a.ye},{x:b.stem.x,ye:b.ye})){if(!a.bm)a.bm=++bid;if(b.bm&&b.bm!==a.bm){const o=b.bm;for(const e of B)if(e.bm===o)e.bm=a.bm}else b.bm=a.bm;break}}
  for(const e of B)if(!e.bm){/* つながる相手のない 1 本だけのけたは、旗か汚れ */const F=flags.find(s=>Math.abs(s.x-e.stem.x-4)<8&&Math.abs(s.y-e.ye)<30);if(F){e.d=+F.k.slice(1,-1);e.bn=0}else{e.lone=1}}
  for(const s of rests)E.push({k:'r',x:s.x,y:s.y,d:{restW:1,restH:2,rest4:4,rest8:8,rest16:16,rest32:32}[s.k],p:s.p,h:[],sd:0,alt:s.alt});
  E.sort((a,b)=>a.x-b.x);
  /* 付点 */
  for(const d of dots){let b=null,bd=1e9;for(const e of E){if(e.g)continue;if(e.k==='r'){const dx=d.x-e.x;if(dx>3&&dx<17&&Math.abs(d.y-e.y)<9&&dx+3<bd){bd=dx+3;b=[e,null]}continue}for(const h of e.h){const dx=d.x-h.x,dy=h.y-d.y;if(dx<5||dx>21||dy<-3.2||dy>6.8)continue;const c=dx+Math.abs(dy-2)*1.2;if(c<bd){bd=c;b=[e,h]}}}
    if(!b||(d.k==='stacc'&&d.p>.6&&!(d.alt&&d.alt[0]==='dot'))&&b[0].k!=='r')continue;if(d.k==='dot'&&d.p<.35)continue;const e=b[0];(e.dt=e.dt||[]).push(d);d.own=1}
  for(const e of E){e.dots=0;if(e.dt){const xs=e.dt.map(d=>d.x).sort((a,b)=>a-b);let n=1,x=xs[0];for(const v of xs)if(v-x>2.6){n++;x=v}e.dots=Math.min(2,n);e.dp=Math.max(...e.dt.map(d=>d.p))}}
  /* 臨時記号 */
  for(const a of acc){let b=null,bd=1e9;for(const e of E)for(const h of e.h){const dx=h.x-a.x,dy=Math.abs(h.pr-a.pos-(a.k==='flat'||a.k==='dflat'?-1.0:0));const lim=e.g?1.9:1.5;if(dx<5||dx>44||dy>lim)continue;const c=dx*.22+dy*7;if(c<bd){bd=c;b=h}}a.to=b;a.cost=bd}
  acc.sort((a,b)=>a.cost-b.cost);
  /* 記号：奏法 */
  for(const s of art.concat(dots.filter(d=>d.k==='stacc'&&!d.own))){let b=null,bd=1e9;for(const e of E){if(e.k!=='n'&&s.k!=='ferm')continue;const ys=e.h.length?e.h.map(h=>h.y):[e.y],t=Math.min(...ys,e.stem?e.stem.y0:999),m=Math.max(...ys,e.stem?e.stem.y1:-999),dx=Math.abs(s.x-e.x),dy=s.y<t?t-s.y:s.y>m?s.y-m:0;const lim=s.k==='ferm'?60:s.k==='stacc'?16:30;if(dx>(s.k==='ferm'?12:7)||dy>lim)continue;const c=dx*2+dy;if(c<bd){bd=c;b=e}}if(b&&s.p>.45){const k={accent:'accent',marc:'marcato',ten:'tenuto',ferm:'fermata',trill:'trill',stacc:'stacc'}[s.k];b.ar=b.ar||[];if(!b.ar.includes(k))b.ar.push(k)}}
  return{E,acc,clefs:clefs.sort((a,b)=>a.x-b.x),ts,tup,rep,dyn,arcs:findArcs(q),bars:findBars(q,r),oct:findOct(r)}}

const clefOf=s=>s.k==='gClef'?'G':s.k==='gClef8'?'G8':s.k==='fClef'?'F':['C1','C1','C2','C3','C4','C4'][clampN(Math.round(s.pos/2)+1,0,5)];
/** 調号：♯♭の並びから、いちばん合う数を選ぶ。{k, score} */
function keyFrom(L,clef){const b=CLEF[clef].b,sh=L.filter(a=>a.k==='sharp'),fl=L.filter(a=>a.k==='flat');if(!sh.length&&!fl.length)return{k:0,score:0};const T=sh.length>=fl.length?[sh,SHARPS,1]:[fl,FLATS,-1],M=T[0].sort((a,b)=>a.x-b.x);let best={k:0,score:0};

  for(let n=1;n<=7;n++){let sc=0;const used=new Set();for(let i=0;i<n;i++){let hit=0;M.forEach((a,j)=>{if(used.has(j)||hit)return;const want=T[1][i],p=a.pos-(a.k==='flat'?1.05:0);for(let q=Math.floor(p-.8);q<=Math.ceil(p+.8);q++)if(Math.abs(q-p)<=.95&&((q+b)%7+7)%7===want&&Math.abs(j-i)<=1){hit=1-Math.abs(q-p)*.35;used.add(j);break}});sc+=hit?hit:-.8}sc-=(M.length-used.size)*.8;if(sc>best.score)best={k:n*T[2],score:sc}}
  return best}
/** 拍子：上下に重なった数字、または C */
function timeFrom(L,xa,xb){const D=L.filter(s=>s.x>=xa&&s.x<=xb&&s.p>.35),c=D.filter(s=>(s.k==='common'||s.k==='cut')&&Math.abs(s.pos-4)<1.6).sort((a,b)=>b.p-a.p)[0];
  const num=D.filter(s=>/^t\d$/.test(s.k)&&Math.abs(s.pos-6)<1.3).sort((a,b)=>a.x-b.x),den=D.filter(s=>/^t\d$/.test(s.k)&&Math.abs(s.pos-2)<1.3).sort((a,b)=>a.x-b.x);
  for(const d of den){const n=num.filter(s=>Math.abs(s.x-d.x)<10);if(!n.length)continue;const dd=den.filter(s=>Math.abs(s.x-d.x)<10),N=+n.map(s=>s.k[1]).join(''),M=+dd.map(s=>s.k[1]).join('');if([1,2,4,8,16].includes(M)&&N>0&&N<=24){const g=n.find(s=>s.alt&&/^t[1-9]$/.test(s.alt[0])),al=g&&+n.map(s=>(s===g?s.alt[0]:s.k)[1]).join('');return{n:N,d:M,x:Math.max(...n.concat(dd).map(s=>s.x)),p:Math.min(...n.concat(dd).map(s=>s.p)),alt:al?[al,g.alt[1]]:null}}}
  return c?{n:c.k==='cut'?2:4,d:c.k==='cut'?2:4,sym:c.k,x:c.x,p:c.p}:null}

/** 1 ページぶんを組み立てる。Q は五線ごとの {q（decode）, r（帯）} */
function readPage(pg,Q){
  const G=groupStaves(pg),P=pg.staves.map((f,i)=>({f,...Q[i]})),K=pg.staves.length;
  const RR=P.map((p,i)=>readStaff(p.q,p.r,p.f,[P[i-1],P[i+1]].filter(Boolean).map(o=>o.f)));
  /* となりの五線と取り合いになった音符は、加線の確かなほう、近いほうに渡す */
  for(let i=0;i+1<K;i++){const A=RR[i],B=RR[i+1],pt=(j,s)=>toPage(P[j].f,P[j].r,s.x,s.y),s0=Math.max(P[i].f.s,P[i+1].f.s),far=p=>p>8?p-8:p<0?-p:0;
    const lose=[new Set(),new Set()];for(const a of A.E)for(const b of B.E){if(a.k!==b.k||lose[0].has(a)||lose[1].has(b))continue;const pa=a.k==='r'?[pt(i,a)]:a.h.map(h=>pt(i,h)),pb=b.k==='r'?[pt(i+1,b)]:b.h.map(h=>pt(i+1,h)),near=(u,v)=>Math.hypot(u[0]-v[0],u[1]-v[1])<s0*.65;if(!pa.some(u=>pb.some(v=>near(u,v))))continue;
        const sc=e=>e.k==='r'?-Math.abs(posOf(e.y)-4):-e.h.reduce((t,h)=>t+far(h.pr),0)/e.h.length+(e.h.reduce((t,h)=>t+(h.led??1),0)/e.h.length)*6+e.h.length*1.5,u=sc(a),v=sc(b);/* 五線と五線のまん中の休符は、どちらのものか、あとで拍から決める */if(a.k==='r'&&Math.abs(u-v)<4&&Math.min(-u,-v)>3){if(u>=v){a.amb=1;a.y2=b.y}else{b.amb=-1;b.y2=a.y}}
        /* 和音の一部だけが重なるときは、その符頭だけを外す */const cut=(e,P,Q,w)=>{const L=e.h.filter((_,k)=>!Q.some(v=>near(P[k],v)));if(e.k==='n'&&L.length&&L.length<e.h.length){e.h=L;return}lose[w].add(e)};if(u>=v)cut(b,pb,pa,1);else cut(a,pa,pb,0)}
    /* 五線のあいだの 8va は、近いほうの五線のもの */
    for(const a of[...A.oct])for(const b of[...B.oct]){const u=pt(i,{x:(a.x0+a.x1)/2,y:a.y}),v=pt(i+1,{x:(b.x0+b.x1)/2,y:b.y});if(Math.abs(u[1]-v[1])>s0)continue;if(a.d<0&&(b.d>0?a.y-LINE1>TOP-b.y:false))A.oct=A.oct.filter(o=>o!==a);else if(b.d>0)B.oct=B.oct.filter(o=>o!==b)}
    A.E=A.E.filter(e=>!lose[0].has(e));B.E=B.E.filter(e=>!lose[1].has(e))}
  /* 音部記号も音符も小節線もないものは、五線とみなさない */
  const real=RR.map((q,i)=>q.clefs.some(c=>c.p>.45)||q.E.filter(e=>e.p>.5).length>1||q.bars.length>2);
  const out=[];
  for(const g0 of G){const g=g0.filter(i=>real[i]);if(!g.length)continue;const st=g.map(i=>P[i]),R=g.map(i=>RR[i]);
    const px=(i,x)=>toPage(st[i].f,st[i].r,x,80)[0],s0=median(st.map(p=>p.f.s)),X=x=>x/s0;
    /* 小節線：段の中の五線で多数決 */
    const cand=[];R.forEach((q,i)=>q.bars.forEach(b=>cand.push({x:px(i,b.x),i,p:b.p,wd:b.wd*st[i].r.k})));cand.sort((a,b)=>a.x-b.x);
    const cl=[];for(const c of cand){const l=cl[cl.length-1];if(l&&c.x-l.x<s0*.45){l.L.push(c);l.x=l.L.reduce((t,o)=>t+o.x,0)/l.L.length}else cl.push({x:c.x,L:[c]})}
    const xl=Math.min(...st.map(p=>p.f.x0)),xr=Math.max(...st.map(p=>p.f.x1)),n=st.length;
    let bars=cl.map(c=>{const by=new Map();for(const o of c.L)by.set(o.i,Math.max(by.get(o.i)||0,o.p));return{x:c.x,v:by.size/n,p:[...by.values()].reduce((a,b)=>a+b,0)/n,wd:median(c.L.map(o=>o.wd))}}).filter(b=>n===1?b.p>.68:b.v>=.5&&b.p>.38);
    /* 音符の棒を小節線と間違えていないか */
    bars=bars.filter(b=>{let hit=0;R.forEach((q,i)=>{if(q.E.some(e=>e.stem&&e.len>6&&Math.abs(px(i,e.stem.x)-b.x)<s0*.35))hit++});return hit<Math.max(1,n*.5)});
    const B=[];for(const b of bars){const l=B[B.length-1];if(l&&b.x-l.x1<s0*1.15){l.x1=b.x;l.n++;l.wd=Math.max(l.wd,b.wd);l.w2=b.wd}else B.push({x0:b.x,x1:b.x,n:1,wd:b.wd,w1:b.wd,w2:b.wd,p:b.p})}
    for(const b of B){let L=0,Rr=0;R.forEach((q,i)=>{for(const s of q.rep){const d=(px(i,s.x)-b.x0)/s0,e=(px(i,s.x)-b.x1)/s0;if(d<-.2&&d>-2.2&&Math.abs(s.pos-4)<2.2)L++;if(e>.2&&e<2.2&&Math.abs(s.pos-4)<2.2)Rr++}});const thick=b.wd>s0*.33;b.t=(L>=n?'E':'')+(Rr>=n?'S':'')||(thick&&b.n>1?'final':b.n>1?'dbl':thick&&b.x1>xr-s0*2?'final':'');if((L>=n||Rr>=n)&&!thick&&b.n<2&&L<2*n&&Rr<2*n)b.t=''}
    const inner=B.filter(b=>b.x1>xl+s0*2.2||/S/.test(b.t));
    /* 音部記号・調号・拍子（段のはじめ） */
    const head=R.map((q,i)=>{const lim=st[i].r.k,cx=q.clefs.filter(c=>px(i,c.x)<st[i].f.x0+s0*6).sort((a,b)=>b.p-a.p)[0],firstN=q.E.find(e=>e.k==='n'&&(!cx||e.x>cx.x+8)),fx=firstN?Math.min(...firstN.h.map(h=>h.x)):1e9;return{clef:cx?clefOf(cx):null,cp:cx?cx.p:0,cx:cx?cx.x:(st[i].f.x0-st[i].r.x0)/lim+10,fx}});
    const sys={staves:g,x0:xl,x1:xr,s:s0,n,head:[],bars:B,ms:[],R,st:st.map(p=>({f:p.f,r:{x0:p.r.x0,k:p.r.k,W:p.r.W}}))};
    R.forEach((q,i)=>{const h=head[i],q2=[];let x=h.cx+8,barX=1e9;for(const b of inner){const bx=(b.x0-st[i].r.x0)/st[i].r.k;if(bx>h.cx+14){barX=bx;break}}
      const L=q.acc.filter(a=>a.x>h.cx+4&&a.x<Math.min(barX,h.cx+110)&&a.pos>-2&&a.pos<11).sort((a,b)=>a.x-b.x);for(const a of L){if(a.x-x>(q2.length?19:42))break;const t=a.to&&a.to.x-a.x<13&&Math.abs(a.to.pr-a.pos)<1.3&&L.filter(o=>o.k===a.k).indexOf(a)>=0;if(t&&a.x>h.fx-15&&(L.indexOf(a)===0?a.x-h.cx>19:1)&&q.ts.some(s=>s.x<a.x&&s.x>h.cx+6&&s.p>.5))break;q2.push(a);x=a.x}
      /* 最初の音符にぴったり付く臨時記号は、調号に入れない */
      while(q2.length){const a=q2[q2.length-1];if(a.to&&a.to.x-a.x<14&&a.to.x===h.fx){const k1=keyFrom(q2,h.clef||'G'),k0=keyFrom(q2.slice(0,-1),h.clef||'G');if(k0.score>=k1.score-.35||!q2.length)q2.pop();else break}else break}
      h.keyL=q2;h.kx=q2.length?q2[q2.length-1].x:h.cx+6;h.t=timeFrom(q.ts,h.cx+6,Math.min(h.kx+34,h.fx+2));h.ex=h.t?h.t.x+7:h.kx+4});
    sys.head=head;
    /* 小節に切る */
    let a=Math.max(...head.map((h,i)=>px(i,h.ex)));const starts=[a];let L0=null;const cut=[];
    for(const b of inner){if(b.x0<a&&!/S/.test(b.t)){continue}if(b.x0-a<s0*2.2&&/S/.test(b.t)&&!cut.length){L0=b;a=b.x1;continue}cut.push({x0:a,x1:b.x0,L:L0,R:b});L0=b;a=b.x1}
    /* 段のはじめの、音のない細い区切りは小節ではない（くり返し記号や拍子の前） */
    while(cut.length>1&&cut[0].x1-cut[0].x0<s0*7&&!R.some((q,i)=>q.E.some(e=>{const x=px(i,e.x);return x>cut[0].x0&&x<cut[0].x1}))){const z=cut.shift();if(z.L&&/S/.test(z.L.t)&&!cut[0].L)cut[0].L=z.L}
    if(xr-a>s0*4)cut.push({x0:a,x1:xr,L:L0,R:null});
    for(const m of cut){const M={x0:m.x0,x1:m.x1,bl:m.L&&/S/.test(m.L.t)?'S':'',br:m.R?(/E/.test(m.R.t)?'E':m.R.t==='S'?'':m.R.t==='ES'?'E':m.R.t):'',ev:[],keys:[],ts:null,clefs:[],tup:[]};
      const T=[];R.forEach((q,i)=>{const xa=(m.x0-st[i].r.x0)/st[i].r.k,xb=(m.x1-st[i].r.x0)/st[i].r.k,inn=x=>x>xa-1&&x<xb+1;
        const E=q.E.filter(e=>inn(e.x)&&(e.k==='r'||!(e.x<xa+1&&cut.indexOf(m)===0&&e.x<head[i].cx)));for(const e of E){const o=q.oct.find(o=>e.x>o.xs-3&&e.x<o.x1+5);M.ev.push({...e,st:i,lx:e.x,x:px(i,e.x),oc:o&&e.k==='n'?o.d:0})}
        for(const c of q.clefs)if(c.x>head[i].cx+20&&inn(c.x))M.clefs.push({st:i,lx:c.x,x:px(i,c.x),c:clefOf(c)});
        for(const t of q.tup)if(inn(t.x))M.tup.push({st:i,x:px(i,t.x),lx:t.x,y:t.y,k:t.k,p:t.p});
        const first=Math.min(...E.map(e=>e.h.length?Math.min(...e.h.map(h=>h.x)):e.x),xb+8);
        if(cut.indexOf(m)>0){const L=q.acc.filter(s=>s.x>xa-1&&s.x<first-3).sort((a,b)=>a.x-b.x),K=[];let x=xa+4;for(const s of L){if(s.x-x>(K.length?22:32))break;K.push(s);x=s.x}
          const free=K.filter(s=>!(s.to&&s.to.x-s.x<26&&Math.abs(s.to.x-first)<12&&s.cost<11));const t=timeFrom(q.ts,xa,Math.min(xb+4,first+2));if(t)T.push({...t,i});M.keys[i]=free.length&&free.length>=K.length*.5||(K.length&&t)?{L:K,nat:K.length&&K.every(s=>s.k==='nat')}:null}
        else if(head[i].t)T.push({...head[i].t,i})});
      if(T.length>=Math.max(1,n*.5)){/* 似た数字（9 と 3 など）は、2 番目の候補も合わせて多数決 */const c={};for(const t of T){const k=t.n+'/'+t.d;c[k]=(c[k]||0)+t.p;if(t.alt){const a=t.alt[0]+'/'+t.d;c[a]=(c[a]||0)+t.alt[1]}}const k=Object.keys(c).sort((a,b)=>c[b]-c[a])[0],[N,Dn]=k.split('/').map(Number),t=T.find(t=>t.n===N&&t.d===Dn);if(n>1||T[0].p>.4)M.ts={n:N,d:Dn,...(t&&t.sym?{sym:t.sym}:{})}}
      sys.ms.push(M)}
    /* 小節線が、下の五線までつながっているか */
    sys.thru=st.slice(1).map((_,i)=>{const L=B.filter(b=>b.x0>xl+s0*4&&b.x1<xr-s0*2),U=L.length?L:B.slice(-1);return[U.filter(b=>gapInk(pg,st[i].f,st[i+1].f,(b.x0+b.x1)/2)>.85).length,U.length]});
    out.push(sys)}
  return out}
function gapInk(pg,a,b,x){let best=0;for(let d=-2;d<=2;d++){const X=Math.round(x+d);if(X<1||X>=pg.W-1)continue;const y0=Math.round(staffY(a,X)+2*a.s+2),y1=Math.round(staffY(b,X)-2*b.s-2);let c=0;for(let y=y0;y<=y1;y++)if(pg.ink[y*pg.W+X]>90||pg.ink[y*pg.W+X-1]>90||pg.ink[y*pg.W+X+1]>90)c++;best=Math.max(best,c/Math.max(1,y1-y0+1))}return best}
