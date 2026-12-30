/* 濁点・半濁点・小書きの字を、元の字から作る（仕様書の 10.4）
   字の部品 = { ops: 書いた線の並び, base: 輪郭の並び }。画面に書いた字は線のまま扱い、あとから太さを変えられるようにする */
const KNAME={dk:'濁点',hk:'半濁点',sm:'小書き'},MARKCH={dk:0x309b,hk:0x309c};
const SMALL=new Map([...cpsOf('ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮ').map(c=>[c,c+1]),[0x30f5,0x30ab],[0x30f6,0x30b1],[0x3095,0x304b],[0x3096,0x3051]]);
/** 作れる字なら { kind: dk・hk・sm, base: 元の字 }、作れなければ null */
function originOf(cp){
  const b=SMALL.get(cp);if(b)return{kind:'sm',base:b};if(cp<0x3041||cp>0x30ff)return null;
  const[x,m,z]=cpsOf(chr(cp).normalize('NFD'));return z||m!==0x3099&&m!==0x309a?null:{kind:m===0x3099?'dk':'hk',base:x};
}
/* 元の字の形と余白（あれば縦書きのずらしも）の印。直したかどうかを見分ける。保存して開き直しても変わらないように、値の並び順をここで決める */
const PRINT=new WeakMap(),printOf=g=>{let p=PRINT.get(g);if(!p){const m=g.m||{};PRINT.set(g,p=digest(JSON.stringify([g.c.map(c=>c.map(q=>[q.x,q.y,q.i||0,q.o||0,q.s&&(q.i||q.o)?1:0])),['l','r','w','x'].map(k=>m[k]??null),...(g.v?[[g.v.x,g.v.y]]:[])])))}return p};
/* 手を加えた字から、「元の字から作った」印を外す */
const ownG=({made,...g})=>g;
/** 範囲の字のうち、作れるものの一覧 [{ cp, kind, base, st }]。st = none（まだ）・old（元の字を直した）・made（前に作った）・own（自分で書いた）・lack（元の字がない） */
function kanaList(doc){
  const out=[];for(const cp of charsOf(doc.set)){const o=originOf(cp);if(!o)continue;const g=doc.glyphs[hex(cp)],b=doc.glyphs[hex(o.base)];
    out.push({cp,...o,st:!hasShape(b)?(hasShape(g)?'own':'lack'):!hasShape(g)?'none':!g.made?'own':g.made===printOf(b)?'made':'old'})}
  return out;
}

/* ---------- 部品 ---------- */
/** 線の太さの見当。面積の 2 倍を、ふちの長さで割る */
function strokeW(cs){let a=0,p=0;for(const c of cs){const P=flatten(c,1);a+=polyArea(P);for(let i=0;i<P.length;i++)p+=dist(P[i],P[(i+1)%P.length])}return p?2*Math.abs(a)/p:0}
/** ふちを r 単位だけ外へ広げる（r が負なら狭める）。点の数は変えない。小さな r のためのもの */
function fatten(cs,r){
  if(Math.abs(r)<.4)return cs;
  return cs.map(c=>{
    const n=c.length;if(n<3)return c;const S=segsOf(c),dir=(a,b)=>{const d=vsub(b,a);return Math.hypot(d.x,d.y)>1e-6?vunit(d):null};
    const Q=c.map((p,j)=>{const[a0,a1,a2,a3]=S[(j-1+n)%n],[b0,b1,b2,b3]=S[j],u=(a1&&(dir(a2,a3)||dir(a1,a3)))||dir(a0,a3),v=(b1&&(dir(b0,b1)||dir(b0,b2)))||dir(b0,b3)||u;if(!u||!v)return{x:p.x,y:p.y};
      /* 輪郭は塗りを左に見て進むので、右が外側 */
      const m=v2(u.y+v.y,-u.x-v.x),L=Math.hypot(m.x,m.y);if(L<.5)return{x:p.x+(u.x-v.x)*r/2,y:p.y+(u.y-v.y)*r/2};const k=Math.min(2,2/L)*r;return{x:p.x+m.x/L*k,y:p.y+m.y/L*k}});
    const T=c.map((p,j)=>{const q=c[(j+1)%n],d=dist(p,q);return d>1?clamp(dist(Q[j],Q[(j+1)%n])/d,.3,3):1});
    return c.map((p,j)=>{const h=(v,k)=>v&&vecOf(v[0]*k,v[1]*k);return withH({x:Math.round(Q[j].x),y:Math.round(Q[j].y),s:p.s},h(p.i,T[(j-1+n)%n]),h(p.o,T[j]))});
  });
}
const partOf=g=>g.src&&g.src.kind==='pen'?{ops:g.src.ops,base:g.src.base||[]}:{ops:[],base:cleanOf(g.c).c};
const partC=p=>p.ops.length?inkShape(p.ops,p.base):p.base;
/** 部品を s 倍し、(e, f) だけ動かす。線の太さは wk 倍 */
function scalePart(p,s,e,f,wk=s){
  const r1=v=>Math.round(v*10)/10;return{
    ops:p.ops.map(o=>({...o,w:clamp(Math.round(o.w*(o.e?s:wk)),...PEN.w),p:o.p.map((v,i)=>i%3===2?v:r1(v*s+(i%3?f:e)))})),
    base:p.base.length?fatten(transformC(p.base,null,[s,0,0,s,e,f]),strokeW(p.base)*(wk-s)/2):p.base};
}
/** 部品 a に b を重ねる。a の消した線が b を削らないようにする。a が輪郭だけなら、曲線が変わらないように b も輪郭で足す */
function joinPart(a,b){if(a.ops.some(o=>o.e))a={ops:[],base:partC(a)};if(!a.ops.length)b={ops:[],base:partC(b)};return{ops:[...a.ops,...b.ops],base:[...a.base,...b.base]}}
function glyphOf(p){return p.ops.length?{c:inkShape(p.ops,p.base),src:{kind:'pen',ops:p.ops,...(p.base.length?{base:p.base}:{})}}:{c:p.base,src:{kind:'hand'}}}
/* 真ん中を (0, 0) に置く。大きすぎるもの（「゛」を枠いっぱいに書いたときなど）は縮める */
function centred(p,max){const b=boundsOf(partC(p));if(!b)return null;const L=Math.max(b[2]-b[0],b[3]-b[1]),s=L>max?max*.8/L:1;return scalePart(p,s,-(b[0]+b[2])/2*s,-(b[1]+b[3])/2*s,s<1?Math.max(s,.8):1)}

/* ---------- 濁点と半濁点の形 ---------- */
/* つながった形ごとに分ける。穴は、それを囲む一番小さな形に付ける */
function pieces(cs){
  const F=cs.map(c=>({c,P:flatten(c,1)})).map(q=>({...q,a:polyArea(q.P)})),O=F.filter(q=>q.a>0).map(q=>({...q,cs:[q.c]}));
  for(const h of F.filter(q=>q.a<0)){const o=O.filter(q=>q.a>-h.a&&windAt(q.P,h.P[0].x,h.P[0].y)).sort((a,b)=>a.a-b.a)[0];if(o)o.cs.push(h.c)}return O;
}
/** 自分で書いた濁点付きの字から、濁点だけを取り出す。はっきり分けられなければ null */
function markFrom(cp,g){
  const o=originOf(cp);if(!o||o.kind==='sm'||!hasShape(g)||g.made)return null;
  const n=o.kind==='dk'?2:1,B=bboxOf(g.c),W=B[2]-B[0],H=B[3]-B[1],s=g.src;
  const ok=c=>{const b=boundsOf(c);return!!b&&b[2]-b[0]<=360&&b[3]-b[1]<=360&&b[2]-b[0]>=30&&(b[0]+b[2])/2>B[0]+W*.52&&(b[1]+b[3])/2>B[1]+H*.5};
  if(s&&s.kind==='pen'&&!s.base&&s.ops.length>n&&!s.ops.some(q=>q.e)){const p={ops:s.ops.slice(-n),base:[]};return ok(partC(p))?centred(p,360):null}
  const O=pieces(cleanOf(g.c).c).sort((a,b)=>a.a-b.a);if(O.length!==n+1)return null;
  const c=O.slice(0,n).flatMap(q=>q.cs);return ok(c)&&O[n].a>O[n-1].a*1.5?centred({ops:[],base:c},360):null;
}
/* 用意した形。w は線の太さ */
function plainMark(kind,w){
  w=clamp(Math.round(w)||50,20,130);
  if(kind==='dk'){const k=Math.max(1,(w+42)/103),L=(a,b,c,d)=>({w,sm:0,p:[a*k,b*k,.5,(a+c)/2*k,(b+d)/2*k,.5,c*k,d*k,.5].map(v=>Math.round(v*10)/10)});return{ops:[L(-72,42,-30,-50),L(26,68,68,-22)],base:[]}}
  const t=Math.round(w*.8),r=Math.max(62,t/2+38),p=[];for(let i=0;i<=24;i++){const a=(100-i*15)*D2R;p.push(Math.round(Math.cos(a)*r*10)/10,Math.round(Math.sin(a)*r*10)/10,.5)}return{ops:[{w:clamp(t,...PEN.w),sm:0,p}],base:[]};
}
/* 写す字の候補の順。本体が 1 つにつながり、濁点が離れて付く字から */
const DK_ORDER=cpsOf('でべぐじずぞぜどごげだびがぎざづぢばぶぼブベドズゴグゼゲダヂザデガギジゾヅバビボヴ'),HK_ORDER=cpsOf('ぺぴぽぱぷペプピポパ');
/** 使える形の一覧 [{ id: 文字コードか 0, name, part }]。はじめのものが、おすすめ */
function markList(doc,kind){
  const out=[],w=doc.glyphs[hex(MARKCH[kind])];if(hasShape(w)){const p=centred(partOf(w),300);if(p)out.push({id:MARKCH[kind],name:`自分で書いた「${chr(MARKCH[kind])}」`,part:p})}
  for(const cp of kind==='dk'?DK_ORDER:HK_ORDER){if(out.length>=9)break;const p=markFrom(cp,doc.glyphs[hex(cp)]);if(p)out.push({id:cp,name:`「${chr(cp)}」から写す`,part:p})}
  const W=[];for(const cp of charsOf(doc.set)){const o=originOf(cp),b=o&&doc.glyphs[hex(o.base)];if(hasShape(b))W.push(strokeW(cleanOf(b.c).c))}W.sort((a,b)=>a-b);
  out.push({id:0,name:'用意した形',part:plainMark(kind,W[W.length>>1]||50)});return out;
}

/* ---------- 置き場所 ---------- */
/* 形 cs から、まわりの各ます（10 単位）までの距離。中は 0 */
const KG={x0:-200,y0:-300,s:10,w:180,h:150};
function farFrom(cs){
  const{x0,y0,s,w,h}=KG,D=new Float32Array(w*h).fill(1e6),F=cs.map(c=>flatten(c,1));
  for(let j=0;j<h;j++){const y=y0+(j+.5)*s+.01,X=[];for(const P of F)for(let i=0,n=P.length;i<n;i++){const a=P[i],b=P[(i+1)%n];if((a.y<=y)!==(b.y<=y))X.push([a.x+(b.x-a.x)*(y-a.y)/(b.y-a.y),b.y>a.y?1:-1])}
    X.sort((a,b)=>a[0]-b[0]);let k=0;for(let i=0;i+1<X.length;i++){k+=X[i][1];if(k)for(let c=Math.max(0,Math.floor((X[i][0]-x0)/s)),e=Math.min(w-1,Math.floor((X[i+1][0]-x0)/s));c<=e;c++)D[j*w+c]=0}}
  const a=s,b=s*Math.SQRT2,up=(i,v)=>{if(v<D[i])D[i]=v};
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x;if(x)up(i,D[i-1]+a);if(y){up(i,D[i-w]+a);if(x)up(i,D[i-w-1]+b);if(x<w-1)up(i,D[i-w+1]+b)}}
  for(let y=h-1;y>=0;y--)for(let x=w-1;x>=0;x--){const i=y*w+x;if(x<w-1)up(i,D[i+1]+a);if(y<h-1){up(i,D[i+w]+a);if(x<w-1)up(i,D[i+w+1]+b);if(x)up(i,D[i+w-1]+b)}}
  return D;
}
const samples=cs=>cs.flatMap(c=>{const P=flatten(c,2),o=[];P.forEach((a,i)=>{const b=P[(i+1)%P.length],n=Math.max(1,Math.ceil(dist(a,b)/14));for(let k=0;k<n;k++)o.push([a.x+(b.x-a.x)*k/n,a.y+(b.y-a.y)*k/n])});return o});
/* 濁点（真ん中が原点）の置き場所。{ x, y, cost, d: 元の字とのすき間 }。すき間が gap 以上の所がなければ、一番あく所を返す */
function spotFor(K,S,mb,gap,right){
  const b=boundsOf(K),D=farFrom(K),{x0,y0,s,w,h}=KG,W=b[2]-b[0],H=b[3]-b[1],mw=mb[2]-mb[0],mh=mb[3]-mb[1],R=right-mb[2],T=866-mb[3];
  const ix=Math.min(R,b[2]+mw*.2),iy=Math.min(T,b[3]+mh*.1),L=Math.min(R,b[0]+W*.5),B=Math.min(T,b[1]+H*.45);let best=null,far=null;
  for(let x=R;x>=L-1e-6;x-=10)for(let y=T;y>=B-1e-6;y-=10){
    let d=1e6;for(const[p,q]of S){const i=Math.floor((x+p-x0)/s),j=Math.floor((y+q-y0)/s);if(i<0||j<0||i>=w||j>=h)continue;const v=D[j*w+i];if(v<d){d=v;if(!d)break}}
    const over=Math.max(0,d-gap),cost=Math.hypot(x-ix,y-iy)**2+.55*over*over;
    if(d>=gap){if(!best||cost<best.cost)best={x,y,cost,d}}else if(!far||d>far.d||d===far.d&&cost<far.cost)far={x,y,cost,d};
  }
  return best||{...far,cost:1e9};
}

/* ---------- 作る ---------- */
/** 1 字を作る → { c, src, m, tight }。g = 元の字、part = 濁点の部品、o = { ms: 濁点の倍率, ss: 小書きの倍率 } */
function makeKana(kind,g,part,o={}){
  const m=g.m||{},adv=m.w??1000,dx=m.x??0,P=partOf(g);
  if(kind==='sm'){const s=o.ss??.75,q=scalePart(P,s,adv*.47+s*(dx-adv/2),-60+60*s,s+(1-s)*.6);return{...glyphOf(q),...(m.w!=null?{m:{w:m.w}}:{})}}
  const ms=o.ms??1,M=ms===1?part:scalePart(part,ms,0,0,ms>1?1+(ms-1)*.4:ms+(1-ms)*.7),mc=partC(M),mb=boundsOf(mc),S=samples(mc),K=partC(P),b=boundsOf(K),w=strokeW(cleanOf(K).c),gap=clamp(.75*w+14,34,70),right=Math.max(adv-dx-25,b[2]+(mb[2]-mb[0])*.5);
  /* 広いほうから順に試し、よい場所が見つかった所で止める */
  let pick=null;for(const[i,s]of[1,.95,.9,.86].entries()){
    const sh=i?Math.min(30,Math.max(0,b[0]-60)):0,Q=s===1?P:scalePart(P,s,b[0]*(1-s)-sh,b[1]*(1-s),1),k=s===1?K:partC(Q),at=spotFor(k,S,mb,gap,right),cost=at.cost+i*2500;
    if(!pick||cost<pick.cost)pick={Q,at,cost};if(at.cost<4900)break}
  const{Q,at}=pick,x1=at.x+mb[2]+dx+25,r=glyphOf(joinPart(Q,scalePart(M,1,Math.round(at.x),Math.round(at.y),1))),nm=x1>adv+1?{...m,w:Math.round(x1)}:m;
  return{...r,...(Object.keys(nm).length?{m:nm}:{}),...(at.d<gap*.6?{tight:1}:{})};
}
