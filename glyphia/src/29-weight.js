/* 太さ違い：同じ字から、細い版と太い版を作る（仕様書の 14.8） */
/* l = 細い、b = 太い。cls はフォントに入れる太さの数、min・max・def は、ふつうを 100 としたときの太さ */
const WEIGHTS={l:{name:'細い',en:'Light',cls:300,min:50,max:90,def:70},b:{name:'太い',en:'Bold',cls:700,min:115,max:170,def:145}},wtOf=doc=>({l:doc.wt?.l??WEIGHTS.l.def,b:doc.wt?.b??WEIGHTS.b.def});
/** 輪郭 cs（重なりをまとめたもの）の線の太さを k 倍にする。点の数は変えない。
    ふちの点ごとに、そこの線の太さを測り、太さに比べて同じ割合だけ、ふちを外か内へ動かす。細い所が消えたり、太い所だけが膨らんだりしない */
function weighC(cs,k){
  if(k===1||!cs.length)return cs;
  const E=[];for(const c of cs){const P=flatten(c,.5);for(let i=0;i<P.length;i++){const a=P[i],b=P[(i+1)%P.length];E.push(a.x,a.y,b.x-a.x,b.y-a.y)}}
  const cap=strokeW(cs)*1.2,far=(x,y,dx,dy)=>{let m=1/0;for(let i=0;i<E.length;i+=4){const ex=E[i+2],ey=E[i+3],D=dx*ey-dy*ex;if(!D)continue;const ax=E[i]-x,ay=E[i+1]-y,t=(ax*ey-ay*ex)/D;if(t<=.01||t>=m)continue;const s=(ax*dy-ay*dx)/D;if(s>=0&&s<=1)m=t}return m};
  return cs.map(c=>{
    const n=c.length;if(n<2)return c;const S=segsOf(c),dir=(a,b)=>{const d=vsub(b,a);return Math.hypot(d.x,d.y)>1e-6?vunit(d):null};
    const Q=c.map((p,j)=>{
      const[a0,a1,a2,a3]=S[(j-1+n)%n],[b0,b1,b2,b3]=S[j],u=(a1&&(dir(a2,a3)||dir(a1,a3)))||dir(a0,a3),v=(b1&&(dir(b0,b1)||dir(b0,b2)))||dir(b0,b3)||u;if(!u||!v)return p;
      /* 塗りを左に見て進むので、右が外側。角では、両側の辺が同じだけ動く向きと長さにする */
      let m=v2(u.y+v.y,-u.x-v.x),L=Math.hypot(m.x,m.y),q=2/L;if(L<.5){m=v2(u.x-v.x,u.y-v.y);L=Math.hypot(m.x,m.y);q=1}m=v2(m.x/L,m.y/L);
      const t=Math.min(cap,far(p.x-m.x*.3,p.y-m.y*.3,-m.x,-m.y)+.3);let r=t*(k-1)/2;
      if(k>1)r=Math.min(r,far(p.x+m.x*.3,p.y+m.y*.3,m.x,m.y)*.3); // 向かいのふちとの間は、4 割以上残す
      r*=Math.min(1.6,q);return{x:p.x+m.x*r,y:p.y+m.y*r};
    });
    const T=c.map((p,j)=>{const q=c[(j+1)%n],d=dist(p,q);return d>1?clamp(dist(Q[j],Q[(j+1)%n])/d,.3,3):1});
    return c.map((p,j)=>{const h=(v,f)=>v&&vecOf(v[0]*f,v[1]*f);return withH({x:Math.round(Q[j].x),y:Math.round(Q[j].y),s:p.s},h(p.i,T[(j-1+n)%n]),h(p.o,T[j]))});
  });
}
