/* Brotli（RFC 7932）の圧縮。WOFF2 で書き出すため（仕様書の 14.7）。ブラウザの CompressionStream には Brotli がないので、自前で持つ。
   くり返しを探して前の場所を指し（LZ77）、残りを、直前の 2 文字で分けた符号（ハフマン）で書く。書きかたは、符号の長さを見積もって、合計が一番短くなるように選ぶ */
const BR={
  ins:[[0,0],[1,0],[2,0],[3,0],[4,0],[5,0],[6,1],[8,1],[10,2],[14,2],[18,3],[26,3],[34,4],[50,4],[66,5],[98,5],[130,6],[194,7],[322,8],[578,9],[1090,10],[2114,12],[6210,14],[22594,24]],
  cpy:[[2,0],[3,0],[4,0],[5,0],[6,0],[7,0],[8,0],[9,0],[10,1],[12,1],[14,2],[18,2],[22,3],[30,3],[38,4],[54,4],[70,5],[102,5],[134,6],[198,7],[326,8],[582,9],[1094,10],[2118,24]],
  cell:[[128,192,384],[256,320,512],[448,576,640]],order:[1,2,3,4,0,5,17,6,16,7,8,9,10,11,12,13,14,15],
  wbits:22,win:(1<<22)-16,near:[[0,0],[1,0],[2,0],[3,0],[0,-1],[0,1],[0,-2],[0,2],[0,-3],[0,3],[1,-1],[1,1],[1,-2],[1,2],[1,-3],[1,3]],
};
/* 長さ → 符号の番号 */
const brCode=(T,n)=>{let a=0,b=T.length-1;while(a<b){const m=a+b+1>>1;if(T[m][0]<=n)a=m;else b=m-1}return a};
const BR_IC=Uint8Array.from({length:2200},(_,n)=>brCode(BR.ins,n)),BR_CC=Uint8Array.from({length:2200},(_,n)=>n<2?0:brCode(BR.cpy,n)),insOf=n=>n<2200?BR_IC[n]:brCode(BR.ins,n),cpyOf=n=>n<2200?BR_CC[n]:brCode(BR.cpy,n);
const cmdOf=(i,c)=>BR.cell[i>>3][c>>3]+((i&7)<<3)+(c&7);
/* 距離 → [符号の番号, 追加の桁数, 追加の値] */
const farOf=d=>{const x=d+3,n=30-Math.clz32(x),h=x>>n&1;return[16+2*(n-1)+h,n,x-((2+h)<<n)]};
class Bits{
  constructor(n){this.b=new Uint8Array(n+64);this.n=0}
  /* 下の桁から詰める */
  put(v,k){while(k>0){const i=this.n>>3,o=this.n&7,t=Math.min(8-o,k);if(i>=this.b.length){const b=new Uint8Array(this.b.length*2);b.set(this.b);this.b=b}this.b[i]|=(v&(1<<t)-1)<<o;v=Math.floor(v/(1<<t));this.n+=t;k-=t}}
  get out(){return this.b.slice(0,this.n+7>>3)}
}
/* ---------- ハフマン符号 ---------- */
/* 出てくる回数 → 符号の長さ（max 桁まで）。1 種類だけなら、長さ 0 */
function huffLens(H,max){
  const S=[];for(let i=0;i<H.length;i++)if(H[i])S.push(i);const out=new Uint8Array(H.length);if(S.length<2)return out;
  /* 長すぎる符号ができたら、少ない回数を底上げしてやり直す */
  for(let lo=1;;lo*=2){
    const Q=S.map(s=>({w:Math.max(H[s],lo),s})).sort((a,b)=>a.w-b.w||a.s-b.s),I=[];let a=0,b=0;const take=()=>b>=I.length||a<Q.length&&Q[a].w<=I[b].w?Q[a++]:I[b++];
    for(let k=1;k<S.length;k++){const x=take(),y=take();I.push({w:x.w+y.w,x,y})}
    let deep=0;const st=[[I[I.length-1],0]];while(st.length){const[n,d]=st.pop();if(n.x){st.push([n.x,d+1],[n.y,d+1])}else{out[n.s]=d;if(d>deep)deep=d}}
    if(deep<=max)return out;
  }
}
/* 符号の長さ → 符号（下の桁から書けるように、桁を逆にしたもの） */
function huffCodes(L){
  const n=new Uint16Array(17),next=new Uint16Array(17),C=new Uint16Array(L.length);for(const l of L)if(l)n[l]++;for(let i=1,c=0;i<=16;i++){c=c+n[i-1]<<1;next[i]=c}
  for(let i=0;i<L.length;i++)if(L[i]){let c=next[L[i]]++,r=0;for(let k=0;k<L[i];k++){r=r<<1|c&1;c>>=1}C[i]=r}return C;
}
/* 符号の表を書き、{ L: 長さ, C: 符号 } を返す */
function putHuff(W,H){
  const S=[];for(let i=0;i<H.length;i++)if(H[i])S.push(i);const bits=32-Math.clz32(H.length-1);
  if(S.length<=4){ // 4 種類までは、そのまま並べる
    const L=new Uint8Array(H.length);if(!S.length)S.push(0);W.put(1,2);W.put(S.length-1,2);S.sort((a,b)=>H[b]-H[a]||a-b);
    const deep=S.length===4&&H[S[0]]>H[S[2]]+H[S[3]],len=[[0],[1,1],[1,2,2],deep?[1,2,3,3]:[2,2,2,2]][S.length-1];S.forEach((s,i)=>L[s]=len[i]);S.sort((a,b)=>L[a]-L[b]||a-b);for(const s of S)W.put(s,bits);if(S.length===4)W.put(deep?1:0,1);
    return{L,C:huffCodes(L)};
  }
  const L=huffLens(H,15),seq=[];let end=L.length;while(!L[end-1])end--;
  /* 長さの並びを、くり返しの印（16 は前の長さ、17 は 0）で縮める */
  for(let i=0,was=8;i<end;){
    let j=i;while(j<end&&L[j]===L[i])j++;let r=j-i;const v=L[i];i=j;
    if(v===0){if(r===11){seq.push([0]);r--}if(r<3)while(r-->0)seq.push([0]);else{const t=[];r-=3;for(;;){t.push([17,r&7]);r>>=3;if(!r)break;r--}seq.push(...t.reverse())}}
    else{if(v!==was){seq.push([v]);r--;was=v}if(r===7){seq.push([v]);r--}if(r<3)while(r-->0)seq.push([v]);else{const t=[];r-=3;for(;;){t.push([16,r&3]);r>>=2;if(!r)break;r--}seq.push(...t.reverse())}}
  }
  const h=new Uint32Array(18);for(const[s]of seq)h[s]++;const l=huffLens(h,5),only=l.every(x=>!x);if(only)l[seq[0][0]]=3; // 1 種類だけのときは、長さがあれば何でもよく、符号は 0 桁になる
  let last=18;if(!only)while(!l[BR.order[last-1]])last--;const o=BR.order,skip=l[o[0]]||l[o[1]]?0:l[o[2]]?2:3;W.put(skip,2);for(let i=skip;i<last;i++){const x=l[o[i]];W.put([0,7,3,2,1,15][x],[2,4,3,2,2,4][x])}
  const c=huffCodes(l);for(const[s,x]of seq){if(!only)W.put(c[s],l[s]);if(s===16)W.put(x,2);if(s===17)W.put(x,3)}
  return{L,C:huffCodes(L)};
}
/* その回数の並びを符号にしたときの、おおよその桁数（表の分も含む） */
function histBits(H){let n=0,s=0,k=0;for(const v of H)if(v){n+=v;s-=v*Math.log2(v);k++}return n?s+n*Math.log2(n)+(k<5?6+k*8:30+k*4.2):0}
/* 似た並びをまとめる → { map: もとの番号 → まとめた番号, H: まとめた並び } */
function clusterHists(all,max=64){
  const C=all.map((H,i)=>({H,ids:[i]})).filter(c=>c.H.some(v=>v)).map(c=>({...c,b:histBits(c.H)}));const sum=(a,b)=>{const o=a.slice();for(let i=0;i<o.length;i++)o[i]+=b[i];return o},gain=(a,b)=>a.b+b.b-histBits(sum(a.H,b.H));
  if(!C.length)return{map:new Uint8Array(all.length),H:[all[0]]};const G=C.map((a,i)=>C.map((b,j)=>j>i?gain(a,b):-1/0));
  while(C.length>1){let g=C.length>max?-1/0:0,p=-1,q=-1;for(let i=0;i<C.length;i++)for(let j=i+1;j<C.length;j++)if(G[i][j]>g){g=G[i][j];p=i;q=j}if(p<0)break;
    const H=sum(C[p].H,C[q].H);C[p]={H,ids:[...C[p].ids,...C[q].ids],b:histBits(H)};C.splice(q,1);G.splice(q,1);for(const r of G)r.splice(q,1);for(let k=0;k<C.length;k++)if(k!==p)G[Math.min(k,p)][Math.max(k,p)]=gain(C[k],C[p])}
  const map=new Uint8Array(all.length);C.forEach((c,i)=>c.ids.forEach(k=>map[k]=i));return{map,H:C.map(c=>c.H),b:C.reduce((s,c)=>s+c.b,0)};
}
/* 直前の 2 文字 → 64 通りの分け。0 = 下の 6 桁、1 = 上の 6 桁、3 = 数の大きさ */
const BR_SZ=Uint8Array.from({length:256},(_,v)=>v===0?0:v<16?1:v<64?2:v<128?3:v<192?4:v<240?5:v<255?6:7),ctxOf=(m,p,q)=>m===0?p&63:m===1?p>>2:BR_SZ[p]<<3|BR_SZ[q];
/* ---------- くり返しを探す ---------- */
/* 場所ごとに、前にある同じ並びを [距離, 長さ] で並べる。近い順で、長さが伸びるものだけ */
function matches(src,deep){
  const n=src.length,head=new Int32Array(1<<16).fill(-1),prev=new Int32Array(n),at=new Int32Array(n+1);let L=new Int32Array(n*2+64),k=0;
  for(let i=0;i<n;i++){
    at[i]=k;if(i+3>n)continue;const h=(src[i]|src[i+1]<<8|src[i+2]<<16)*0x9e3779b1>>>16,lim=Math.min(n-i,4096);let best=2;
    for(let j=head[h],c=deep;j>=0&&c-->0&&i-j<=BR.win;j=prev[j]){if(src[j+best]!==src[i+best]||src[j]!==src[i])continue;let l=0;while(l<lim&&src[j+l]===src[i+l])l++;if(l>best){best=l;if(k+2>L.length){const x=new Int32Array(L.length*2);x.set(L);L=x}L[k++]=i-j;L[k++]=l;if(l>=lim)break}}
    prev[i]=head[h];head[h]=i;
  }
  at[n]=k;return{at,L};
}
/* 出てくる回数 → 1 つあたりの桁数。出ていないものは高めにする */
const costOf=H=>{let n=0;for(const v of H)n+=v;const z=Math.log2(n+1)+2;return Float64Array.from(H,v=>v?Math.max(.3,Math.log2(n/v)):z)};
/* a〜b を [{ ins, len, d, k: 近い距離の番号か −1 }] に分ける。len = 0 は、終わりの文字だけのもの */
function parseBr(src,M,a,b,ring,mo){
  const N=b-a,cost=new Float64Array(N+1).fill(1/0),pI=new Int32Array(N+1),pL=new Int32Array(N+1),pD=new Int32Array(N+1),pK=new Int8Array(N+1),R=new Int32Array((N+1)*4),S=new Float64Array(N+1);
  for(let i=0;i<N;i++)S[i+1]=S[i]+mo.lit[mo.map[ctxOf(mo.mode,a+i>0?src[a+i-1]:0,a+i>1?src[a+i-2]:0)]][src[a+i]];cost[0]=0;R.set(ring,0);const Q=[];
  const step=(s,i,c0,ic,d,k,l,dc)=>{const cc=cpyOf(l),free=k===0&&ic<8&&cc<16,c=c0+(free?mo.cmd[(ic<<3&56)+(cc&7)+(cc>>3<<6)]:mo.cmd[cmdOf(ic,cc)]+dc[l<5?l-2:3])+BR.cpy[cc][1],e=i+l;
    if(c<cost[e]-1e-9){cost[e]=c;pI[e]=i-s;pL[e]=l;pD[e]=d;pK[e]=k;const p=e*4,q=s*4;if(k===0)for(let z=0;z<4;z++)R[p+z]=R[q+z];else{R[p+3]=R[q+2];R[p+2]=R[q+1];R[p+1]=R[q];R[p]=d}}};
  const dcs=Array.from({length:64},(_,s)=>Float64Array.from({length:4},(_,c)=>mo.dist[mo.dmap[c]][s]+(s<16?0:1+(s-16>>1)))); // 追加の桁も含めた値段
  for(let i=0;i<N;i++){
    if(cost[i]<1/0){const v=cost[i]-S[i];let z=Q.length;while(z&&Q[z-1][1]>v)z--;Q.splice(z,0,[i,v]);if(Q.length>5)Q.pop()}
    const pos=a+i,room=N-i;if(room<2)continue;
    /* とても長い一致は、そのまま使って先へ飛ぶ（同じ値が続くときに、1 か所ずつ調べて遅くならないように） */
    const w=M.at[pos+1]-2,far=w>=M.at[pos]?Math.min(M.L[w+1],room):0;if(far>=300){const d=M.L[w],s=Q[0][0],ic=insOf(i-s),k=R[s*4]===d?0:-1;step(s,i,cost[s]+S[i]-S[s]+BR.ins[ic][1],ic,d,k,far,dcs[k===0?0:farOf(d)[0]]);i+=far-1;continue}
    for(let z=0;z<Q.length;z++){
      const s=Q[z][0],ic=insOf(i-s),c0=cost[s]+S[i]-S[s]+BR.ins[ic][1];let top=1;
      for(let k=0;k<16;k++){const[w,o]=BR.near[k],d=R[s*4+w]+o;if(d<1||d>pos||d>BR.win||src[pos-d]!==src[pos]||src[pos-d+1]!==src[pos+1])continue;if(k>3&&top>=room)break;let l=2;const lim=Math.min(room,4096);while(l<lim&&src[pos-d+l]===src[pos+l])l++;const dc=dcs[k];for(let x=k<4?2:Math.min(l,top+1);x<=l;x++){if(x>48&&x<l)x=l;step(s,i,c0,ic,d,k,x,dc)}if(l>top)top=l}
      if(z>1)continue;let lo=3;for(let m=M.at[pos];m<M.at[pos+1];m+=2){const d=M.L[m],l=Math.min(M.L[m+1],room),dc=dcs[farOf(d)[0]];for(let x=lo;x<=l;x++){if(x>48&&x<l)x=l;step(s,i,c0,ic,d,-1,x,dc)}lo=l+1}
    }
  }
  let e=0,bc=1/0;for(let s=0;s<=N;s++)if(cost[s]<1/0){const c=cost[s]+S[N]-S[s]+(s<N?8:0);if(c<bc){bc=c;e=s}}
  const out=e<N?[{ins:N-e,len:0,d:0,k:-1}]:[],end=[...R.subarray(e*4,e*4+4)];while(e>0){out.push({ins:pI[e],len:pL[e],d:pD[e],k:pK[e]});e-=pI[e]+pL[e]}return{cmds:out.reverse(),ring:end};
}
/* 分けたものから、符号ごとの回数を数え、次の見積もりを作る */
function modelBr(src,a,cmds){
  const lits=[0,1,3].map(()=>Array.from({length:64},()=>new Uint32Array(256))),cmd=new Uint32Array(704),dist=Array.from({length:4},()=>new Uint32Array(64));let p=a;
  for(const c of cmds){
    for(let e=p+c.ins;p<e;p++){const x=p>0?src[p-1]:0,y=p>1?src[p-2]:0;lits[0][x&63][src[p]]++;lits[1][x>>2][src[p]]++;lits[2][BR_SZ[x]<<3|BR_SZ[y]][src[p]]++}
    const ic=insOf(c.ins),cc=c.len?cpyOf(c.len):0;c.s=c.len&&c.k===0&&ic<8&&cc<16?(ic<<3&56)+(cc&7)+(cc>>3<<6):cmdOf(ic,cc);cmd[c.s]++;c.far=null;if(c.len&&c.s>=128){c.x=c.len<5?c.len-2:3;c.far=c.k>=0?[c.k,0,0]:farOf(c.d);dist[c.x][c.far[0]]++}p+=c.len;
  }
  const L=lits.map(h=>clusterHists(h,48)),w=L.reduce((m,l,i)=>l.b<L[m].b?i:m,0),D=clusterHists(dist,4);
  return{mode:[0,1,3][w],map:L[w].map,litH:L[w].H,lit:L[w].H.map(costOf),cmdH:cmd,cmd:costOf(cmd),dmap:D.map,distH:D.H,dist:D.H.map(costOf)};
}
/* はじめの見積もり。文字は出てくる回数から、ほかは長さと距離から */
function firstBr(src,a,b){const h=new Uint32Array(256);for(let i=a;i<b;i++)h[src[i]]++;return{mode:0,map:new Uint8Array(64),lit:[costOf(h)],cmd:Float64Array.from({length:704},(_,s)=>s<128?5:7.5),dmap:new Uint8Array(4),dist:[Float64Array.from({length:64},(_,s)=>s<4?4:s<16?6:5)]}}
function putMap(W,map,n){const v=n-1;if(!v){W.put(0,1);return}const k=31-Math.clz32(v);W.put(1,1);W.put(k,3);W.put(v-(1<<k),k);W.put(0,1);const H=new Uint32Array(n);for(const m of map)H[m]++;const c=putHuff(W,H);for(const m of map)W.put(c.C[m],c.L[m]);W.put(0,1)}
/** src を縮める。cuts は、中身の種類が変わる場所（そこで符号を作り直す） */
/* tick には、進んだ割合（0〜1）が届く */
function brotli(src,cuts=[],tick=()=>{}){
  const n=src.length,W=new Bits(n);W.put(11,4);if(!n){W.put(3,2);return W.out} // 11 は、さかのぼれる範囲が 2^22 の印
  const P=[0,...[...new Set(cuts)].filter(c=>c>0&&c<n).sort((a,b)=>a-b),n],M=matches(src,n>6e5?48:160),rounds=n>6e5?2:3;let ring=[4,11,15,16],did=0;tick(.2);
  for(let z=0;z+1<P.length;z++){
    const a=P[z],b=P[z+1];let mo=firstBr(src,a,b),r;for(let t=0;t<rounds;t++){r=parseBr(src,M,a,b,ring,mo);mo=modelBr(src,a,r.cmds);did+=(b-a)/rounds;tick(.2+.8*did/n)}ring=r.ring;
    const last=b===n,len=b-a-1,nb=len<65536?4:len<1048576?5:6;W.put(last?1:0,1);if(last)W.put(0,1);W.put(nb-4,2);W.put(len,nb*4);if(!last)W.put(0,1);
    W.put(0,3);W.put(0,6);W.put(mo.mode,2);putMap(W,mo.map,mo.litH.length);putMap(W,mo.dmap,mo.distH.length);const lc=mo.litH.map(h=>putHuff(W,h)),cc=putHuff(W,mo.cmdH),dc=mo.distH.map(h=>putHuff(W,h));let p=a;
    for(const c of r.cmds){
      W.put(cc.C[c.s],cc.L[c.s]);const i=BR.ins[insOf(c.ins)];W.put(c.ins-i[0],i[1]);if(c.len){const y=BR.cpy[cpyOf(c.len)];W.put(c.len-y[0],y[1])}
      for(let e=p+c.ins;p<e;p++){const h=lc[mo.map[ctxOf(mo.mode,p>0?src[p-1]:0,p>1?src[p-2]:0)]];W.put(h.C[src[p]],h.L[src[p]])}
      if(c.far){const h=dc[mo.dmap[c.x]],[s,k,x]=c.far;W.put(h.C[s],h.L[s]);W.put(x,k)}p+=c.len;
    }
  }
  return W.out;
}
