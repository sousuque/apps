// 畳み込みの内側だけを WebAssembly（SIMD）で書いたもの。機械語のバイト列を組み立てる
const leb=n=>{const o=[];do{let b=n&127;n>>>=7;if(n)b|=128;o.push(b)}while(n);return o},sleb=n=>{const o=[];for(;;){const b=n&127;n>>=7;if((n===0&&!(b&64))||(n===-1&&(b&64))){o.push(b);return o}o.push(b|128)}};
const flat=a=>a.flat(Infinity),str=s=>[...leb(s.length),...Buffer.from(s)],vec=a=>[...leb(a.length),...flat(a)],sec=(id,b)=>{b=flat(b);return[id,...leb(b.length),...b]};
const g=i=>[0x20,...leb(i)],set=i=>[0x21,...leb(i)],tee=i=>[0x22,...leb(i)],I=n=>[0x41,...sleb(n)],add=(a,b)=>[a,b,0x6a],mul=(a,b)=>[a,b,0x6c],shl=(a,n)=>[a,I(n),0x74],ltu=(a,b)=>[a,b,0x49],loop=b=>[0x03,0x40,b,0x0b],iff=(c,b)=>[c,0x04,0x40,b,0x0b],brif=(c,d=0)=>[c,0x0d,d];
const V=op=>[0xfd,...leb(op)],load=(p,o=0)=>[p,V(0),2,...leb(o)],store=(p,v,o=0)=>[p,v,V(11),2,...leb(o)],spl=p=>[p,V(9),2,0],fadd=(a,b)=>[a,b,V(228)],fmul=(a,b)=>[a,b,V(230)],fmax=(a,b)=>[a,b,V(233)],zero=[V(12),Array(16).fill(0)];
const inc=(i,v)=>[add(g(i),v),set(i)];
const fn=(nI,nV,b)=>{const L=[];if(nI)L.push([...leb(nI),0x7f]);if(nV)L.push([...leb(nV),0x7b]);const c=flat([vec(L),b,0x0b]);return[...leb(c.length),...c]};
/* pw(in,out,W,b,n,ci,co)：1×1 の畳み込み。W は [ci][co]、co は 8 の倍数 */
const pw=(()=>{const[IN,OUT,W,B,N,CI,CO,c,pI,pW,pE,st]=Array.from({length:12},(_,i)=>i),A=12,X=16;
  const block=k=>[/* k 本のベクトルを同時に */Array.from({length:k},(_,i)=>[load(add(g(B),g(c)),i*16),set(A+i)]),g(IN),set(pI),add(g(W),g(c)),set(pW),
    loop([spl(g(pI)),set(X),Array.from({length:k},(_,i)=>[fadd(g(A+i),fmul(g(X),load(g(pW),i*16))),set(A+i)]),inc(pW,g(st)),inc(pI,I(4)),brif(ltu(g(pI),g(pE)))]),
    Array.from({length:k},(_,i)=>store(add(g(OUT),g(c)),g(A+i),i*16)),inc(c,I(k*16))];
  return fn(5,5,[shl(g(CO),2),set(st),loop([add(g(IN),shl(g(CI),2)),set(pE),I(0),set(c),
    iff(ltu(add(g(c),I(63)),g(st)),loop([block(4),brif(ltu(add(g(c),I(63)),g(st)))])),iff(ltu(g(c),g(st)),loop([block(2),brif(ltu(g(c),g(st)))])),
    g(pE),set(IN),inc(OUT,g(st)),g(N),I(1),0x6b,tee(N),0x0d,0])])})();
/* dw(in,out,W,n,cb,row,px,step)：3×3 を 1 行ぶん。cb は 1 画素のバイト数、row は上下の 1 段、px は左右の 1 画素、step は 1 つ進む量 */
const dw=(()=>{const[IN,OUT,W,N,CB,ROW,PX,STEP,c,a0,a1,a2]=Array.from({length:12},(_,i)=>i),S=12,w=k=>load(add(add(g(W),mul(g(CB),I(k))),g(c)));
  return fn(4,1,[loop([I(0),set(c),loop([add(g(IN),g(c)),set(a0),add(g(a0),g(ROW)),set(a1),add(g(a1),g(ROW)),set(a2),zero,set(S),
    [a0,a1,a2].map((a,j)=>[0,1,2].map(i=>[fadd(g(S),fmul(load(i?add(g(a),i===2?shl(g(PX),1):g(PX)):g(a)),w(j*3+i))),set(S)])),
    store(add(g(OUT),g(c)),g(S)),inc(c,I(16)),brif(ltu(g(c),g(CB)))]),inc(IN,g(STEP)),inc(OUT,g(CB)),g(N),I(1),0x6b,tee(N),0x0d,0])])})();
/* fin(out,res,bytes)：res を足して、負を 0 にする（res が 0 なら足さない） */
const fin=fn(1,0,[iff(g(1),loop([store(add(g(0),g(3)),fmax(zero,fadd(load(add(g(0),g(3))),load(add(g(1),g(3))))),0),inc(3,I(16)),brif(ltu(g(3),g(2)))])),iff([g(1),0x45],loop([store(add(g(0),g(3)),fmax(zero,load(add(g(0),g(3)))),0),inc(3,I(16)),brif(ltu(g(3),g(2)))]))]);
const ty=n=>[0x60,...leb(n),...Array(n).fill(0x7f),0];
export const wasm=Buffer.from(flat([0,0x61,0x73,0x6d,1,0,0,0,sec(1,vec([ty(7),ty(8),ty(3)])),sec(3,vec([[0],[1],[2]])),sec(5,[1,0,1]),sec(7,vec([[...str('m'),2,0],[...str('pw'),0,0],[...str('dw'),0,1],[...str('fin'),0,2]])),sec(10,vec([pw,dw,fin]))]));
