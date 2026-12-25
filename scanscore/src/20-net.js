/* 記号を見つける小さなニューラルネット。帯の画像から、記号の中心の地図（1 マス = 2px）と、棒・けた・小節線・弧の地図を作る。
   重みは tools/train/ で、自動で作った楽譜から学習したもの（21-weights.js） */
const CLS='hb hh hw grace sharp flat nat dsharp dflat gClef gClef8 fClef cClef restW restH rest4 rest8 rest16 rest32 dot stacc repdot t0 t1 t2 t3 t4 t5 t6 t7 t8 t9 common cut f8u f8d f16u f16d f32u f32d tup3 tupN accent marc ten ferm trill dynp dynf dynm dyns'.split(' ');
const NK=CLS.length,NO=56,SEG_STEM=0,SEG_BEAM=1,SEG_BAR=2,SEG_ARC=3;
const b64bytes=s=>{const b=atob(s),o=new Uint8Array(b.length);for(let i=0;i<b.length;i++)o[i]=b.charCodeAt(i);return o};
let NET=null;
/** 重みを半精度から戻して、計算の準備をする */
function initNet(){
  if(NET)return NET;
  const h=new Uint16Array(b64bytes(NET_WEIGHTS).buffer),w=new Float32Array(h.length);
  for(let i=0;i<h.length;i++){const v=h[i],e=(v>>10)&31,m=v&1023,s=v&32768?-1:1;w[i]=e?s*2**(e-15)*(1+m/1024):s*2**-14*m/1024}
  let ex=null;try{ex=new WebAssembly.Instance(new WebAssembly.Module(b64bytes(NET_WASM))).exports}catch(e){}
  NET={w,ex:ex||slowOps(),base:0,top:0,f:null};const need=w.length*4+16;grow(need);NET.f.set(w,4);NET.base=16;NET.start=(need+15)&~15;return NET}
function grow(bytes){const m=NET.ex.m,n=Math.ceil(bytes/65536)-m.buffer.byteLength/65536;if(n>0)m.grow(n+16);NET.f=new Float32Array(m.buffer)}
/** SIMD の使えない環境のための、同じ計算（遅い） */
function slowOps(){const m=new WebAssembly.Memory({initial:1}),F=()=>new Float32Array(m.buffer);return{m,
  pw(i,o,W,b,n,ci,co){const f=F();i>>=2;o>>=2;W>>=2;b>>=2;for(;n--;i+=ci,o+=co){for(let c=0;c<co;c++)f[o+c]=f[b+c];for(let k=0;k<ci;k++){const x=f[i+k];if(x)for(let c=0,q=W+k*co;c<co;c++)f[o+c]+=x*f[q+c]}}},
  dw(i,o,W,n,cb,row,px,st){const f=F(),C=cb>>2;i>>=2;o>>=2;W>>=2;row>>=2;px>>=2;st>>=2;for(;n--;i+=st,o+=C)for(let c=0;c<C;c++){let s=0;for(let j=0;j<3;j++)for(let k=0;k<3;k++)s+=f[i+j*row+k*px+c]*f[W+(j*3+k)*C+c];f[o+c]=s}},
  fin(o,r,n){const f=F();o>>=2;r>>=2;n>>=2;for(let k=0;k<n;k++){const v=f[o+k]+(r?f[r+k]:0);f[o+k]=v>0?v:0}}}}
/** img は 160×W。返すのは {h,w,out（h×w×56）} */
function runNet(img,W){
  const N=initNet(),ex=N.ex;let p=N.base,top=N.start;const W2=W>>1,H2=STRIP_H>>1;
  grow(N.start+W2*H2*4*(25+24*3+32*14+40+NO)+(1<<22));
  const alloc=n=>{const a=top;top=(top+n*4+15)&~15;if(top>N.f.length*4)grow(top+(1<<22));return a},take=n=>{const a=p;p+=n*4;return a};
  const DS=(t,b,st=1,d=1)=>{const a=t.c,w=t.w>>(st-1),h=t.h>>(st-1),out=alloc(w*h*b),keep=top,P=t.w+2*d,pad=alloc(P*(t.h+2*d)*a),tmp=alloc(w*a),W1=take(9*a),W2_=take(a*b),B=take(b);
    N.f.fill(0,pad>>2,(pad>>2)+P*(t.h+2*d)*a);for(let y=0;y<t.h;y++)N.f.copyWithin((pad>>2)+((y+d)*P+d)*a,(t.p>>2)+y*t.w*a,(t.p>>2)+(y+1)*t.w*a);
    for(let y=0;y<h;y++){ex.dw(pad+(st===2?y*2*P:y*P)*a*4,tmp,W1,w,a*4,d*P*a*4,d*a*4,st*a*4);ex.pw(tmp,out+y*w*b*4,W2_,B,w,a,b)}
    ex.fin(out,a===b&&st===1?t.p:0,w*h*b*4);top=keep;return{p:out,w,h,c:b}};
  /* はじめの 5×5（1 つおき） */
  const c0=24,col=alloc(W2*25),x0={p:alloc(W2*H2*c0),w:W2,h:H2,c:c0},w0=take(25*c0),b0=take(c0);
  for(let y=0;y<H2;y++){const f=N.f;let q=col>>2;for(let x=0;x<W2;x++)for(let j=-2;j<3;j++){const v=2*y+j,r=v*W;if(v<0||v>=STRIP_H){for(let i=0;i<5;i++)f[q++]=0;continue}for(let i=-2;i<3;i++){const u=2*x+i;f[q++]=u<0||u>=W?0:img[r+u]}}ex.pw(col,x0.p+y*W2*c0*4,w0,b0,W2,25,c0)}
  ex.fin(x0.p,0,W2*H2*c0*4);
  const A=DS(x0,32);let B=DS(A,64,2);B=DS(B,64);B=DS(B,64);let h=DS(B,112,2);for(const d of[1,2,3,2,4,1])h=DS(h,112,1,d);
  const up=(t,s)=>{const w1=take(t.c*s.c),z=alloc(s.c),q=alloc(t.w*s.c),o={p:alloc(s.w*s.h*s.c),w:s.w,h:s.h,c:s.c};N.f.fill(0,z>>2,(z>>2)+s.c);
    for(let y=0;y<t.h;y++){ex.pw(t.p+y*t.w*t.c*4,q,w1,z,t.w,t.c,s.c);const f=N.f,C=s.c;for(let v=2*y;v<2*y+2&&v<s.h;v++){let a=(o.p>>2)+v*s.w*C,b=(s.p>>2)+v*s.w*C;for(let x=0;x<s.w;x++){const k=(q>>2)+(x>>1)*C;for(let c=0;c<C;c++)f[a++]=f[k+c]+f[b++]}}}return o};
  h=up(h,B);h=DS(DS(h,64),64);h=up(h,A);h=DS(DS(h,32),40);
  const wo=take(40*NO),bo=take(NO),o=alloc(W2*H2*NO);for(let y=0;y<H2;y++)ex.pw(h.p+y*W2*160,o+y*W2*NO*4,wo,bo,W2,40,NO);
  return{w:W2,h:H2,out:N.f.subarray(o>>2,(o>>2)+W2*H2*NO)}}

const sig=v=>1/(1+Math.exp(-v)),GROUP=(()=>{const g={};['hb hh hw grace','sharp flat nat dsharp dflat','gClef gClef8 fClef cClef','restW restH','rest4 rest8 rest16 rest32','dot stacc repdot','t0 t1 t2 t3 t4 t5 t6 t7 t8 t9 common cut tup3 tupN','f8u f16u f32u','f8d f16d f32d','accent marc ten ferm trill','dynp dynf dynm dyns'].forEach((s,i)=>s.split(' ').forEach(k=>g[CLS.indexOf(k)]=i));return g})();
/** 地図の山を拾って、記号の一覧にする */
function decode(r,W,th=.3){
  const{w,h,out}=r,lt=Math.log(th/(1-th)),L=[],seg=new Uint8Array(4*w*h);
  for(let i=0,n=w*h;i<n;i++)for(let k=0;k<4;k++){const v=out[i*NO+NK+k];seg[k*n+i]=v<-6?0:v>6?255:sig(v)*255}
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const o=(y*w+x)*NO;for(let k=0;k<NK;k++){const v=out[o+k];if(v<(GROUP[k]===2?-1.7:GROUP[k]===4?-1.15:lt))continue;/* 途中の小さな音部記号は、薄くても拾っておき、あとで高さから確かめる */let top=1;for(let j=-1;j<2&&top;j++)for(let i=-1;i<2;i++){if(!i&&!j||x+i<0||y+j<0||x+i>=w||y+j>=h)continue;const u=out[o+(j*w+i)*NO+k];if(u>v||(u===v&&(j<0||j===0&&i<0))){top=0;break}}if(!top)continue;
    const P=(i,j)=>x+i<0||y+j<0||x+i>=w||y+j>=h?0:sig(out[o+(j*w+i)*NO+k]);const c=sig(v),a=P(-1,0),b=P(1,0),e=P(0,-1),f=P(0,1),q=(m,n)=>m+n>0?clampN((n-m)/(m+n+c*.6),-.5,.5):0;L.push({k:CLS[k],g:GROUP[k],p:c,x:(x+.5+q(a,b))*2,y:(y+.5+q(e,f))*2})}}
  /* 同じ仲間が同じ場所にあれば、確かなほうだけ残す。次の候補は alt に覚える */
  L.sort((a,b)=>b.p-a.p);const O=[];for(const s of L){const R=s.g===0?[4.2,2.6]:s.g===5?[3,3]:s.g===2?[12,16]:s.g===3?[7,5]:s.g===4||s.g===7||s.g===8?[6,9]:s.g===1?[4.5,6]:[5,6];const d=O.find(o=>o.g===s.g&&Math.abs(o.x-s.x)<R[0]&&Math.abs(o.y-s.y)<R[1]);if(d){if(!d.alt&&d.k!==s.k)d.alt=[s.k,s.p]}else O.push(s)}
  return{syms:O,seg,w,h}}
