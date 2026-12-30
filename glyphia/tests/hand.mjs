// 手で書いたような線を作る（テスト用）。乱数は種を決めて、毎回同じにする
export function hand(E,cp,{w=50,seed=1}={}){
  let s=(cp*7919+seed*104729)%2147483646+1;const rnd=()=>(s=s*16807%2147483647)/2147483647,b=E.cellOf(cp),ops=[];
  const n=2+Math.floor(rnd()*3),P=()=>[b.x0+140+rnd()*720,b.y0+170+rnd()*640];
  for(let k=0;k<n;k++){
    const a=P(),c=P(),q=P(),r=P(),p=[];
    for(let i=0;i<=26;i++){const t=i/26,u=1-t;p.push(+(u*u*u*a[0]+3*u*u*t*c[0]+3*u*t*t*q[0]+t*t*t*r[0]+(rnd()-.5)*3).toFixed(1),+(u*u*u*a[1]+3*u*u*t*c[1]+3*u*t*t*q[1]+t*t*t*r[1]+(rnd()-.5)*3).toFixed(1),.5)}
    ops.push({w,sm:30,p});
  }
  return{c:E.inkShape(ops),src:{kind:'pen',ops}};
}
/** かな・英数字・記号の 295 字。字を 1 つずつ作る確かめは、漢字を入れると長くかかるので、これで行う */
export const base=E=>E.GROUPS.slice(0,4).flatMap(g=>g.cps),BASE=['latin','hira','kata','sym'];
/** 字を書き込んだ作品 */
export function handDoc(E,cps,o={}){const d=E.newDoc(o.title||'Tegaki Test',o.groups||BASE,Date.UTC(2026,11,26));for(const cp of cps)d.glyphs[E.hex(cp)]=hand(E,cp,o);return d}
