/* 書いた線を、太さのある形にする（仕様書の 9 章）。
   線 = { w: 太さ, sm: 手ぶれ補正 0〜100, pr: 筆圧を使うなら 1, e: 削る線なら 1, p: [x, y, 筆圧, …] } */
const PEN={w:[10,200],sm:[0,100]},INK_ERR=1.5;
/* 通った点を、なめらかな中心線 [{ x, y, r }] にする */
function centre(op){
  const raw=[];for(let i=0;i+2<op.p.length;i+=3){const q={x:op.p[i],y:op.p[i+1],p:op.p[i+2]},l=raw[raw.length-1];if(!l||dist(l,q)>=1)raw.push(q)}
  const R=p=>Math.max(1,op.w/2*(op.pr?.5+p:1));
  if(!raw.length)return[];
  if(raw.length===1)return[{x:raw[0].x,y:raw[0].y,r:R(raw[0].p)}];
  const bend=(a,b,c)=>{const u=vsub(b,a),v=vsub(c,b),L=Math.hypot(u.x,u.y)*Math.hypot(v.x,v.y);return L<1e-9?0:Math.acos(clamp(vdot(u,v)/L,-1,1))};
  /* 点の間を曲線（Catmull-Rom）でつなぎ、3 単位ごとに取り直す。速く動かすと、点の間が空くため。鋭く曲がる点では丸めない */
  const ST=3,S=[{...raw[0]}];let left=ST;
  for(let i=0;i+1<raw.length;i++){
    const a=raw[Math.max(0,i-1)],b=raw[i],c=raw[i+1],d=raw[Math.min(raw.length-1,i+2)],L=dist(b,c),n=Math.max(1,Math.ceil(L));
    const k1=bend(a,b,c)>70*D2R?0:Math.min(1,L/(dist(a,b)||L)),k2=bend(b,c,d)>70*D2R?0:Math.min(1,L/(dist(c,d)||L)),t1=v2((c.x-a.x)/2*k1,(c.y-a.y)/2*k1),t2=v2((d.x-b.x)/2*k2,(d.y-b.y)/2*k2);
    let px=b.x,py=b.y;
    for(let j=1;j<=n;j++){
      const t=j/n,t_2=t*t,t_3=t_2*t,h1=2*t_3-3*t_2+1,h2=t_3-2*t_2+t,h3=-2*t_3+3*t_2,h4=t_3-t_2,x=h1*b.x+h2*t1.x+h3*c.x+h4*t2.x,y=h1*b.y+h2*t1.y+h3*c.y+h4*t2.y,s=Math.hypot(x-px,y-py);
      if(s>=left){const f=left/s;S.push({x:px+(x-px)*f,y:py+(y-py)*f,p:b.p+(c.p-b.p)*t});left=ST-(s-left)}else left-=s;
      px=x;py=y;
    }
  }
  const end=raw[raw.length-1];if(dist(S[S.length-1],end)<1&&S.length>1)S.pop();S.push({...end});
  /* はっきり曲がる所（24 単位の前後で 60° 以上）は、丸めずに残す */
  const n=S.length,K=8,turn=i=>bend(S[Math.max(0,i-K)],S[i],S[Math.min(n-1,i+K)]);
  const T=S.map((_,i)=>i<2||i>n-3?0:turn(i)),cut=[0];
  for(let i=2;i<n-2;i++){if(T[i]<60*D2R)continue;let top=true;for(let j=Math.max(0,i-K);j<=Math.min(n-1,i+K);j++)if(T[j]>T[i]||(T[j]===T[i]&&j<i)){top=false;break}if(top)cut.push(i)}
  cut.push(n-1);
  const sg=(3+op.sm*.35)/ST,out=new Array(n);
  for(let k=0;k+1<cut.length;k++)for(let i=cut[k],a=cut[k],b=cut[k+1];i<=b;i++){
    const m=Math.min(Math.ceil(sg*2.5),i-a,b-i);let x=0,y=0,W=0;
    for(let j=-m;j<=m;j++){const g=Math.exp(-j*j/(2*sg*sg));x+=S[i+j].x*g;y+=S[i+j].y*g;W+=g}
    out[i]={x:x/W,y:y/W};
  }
  if(op.pr)for(let i=0;i<n;i++){let p=0,W=0;for(let j=Math.max(0,i-12);j<=Math.min(n-1,i+12);j++){const g=Math.exp(-((i-j)**2)/72);p+=S[j].p*g;W+=g}out[i].p=p/W}
  const C=[];for(const q of out){const l=C[C.length-1];if(!l||dist(l,q)>.2)C.push({x:q.x,y:q.y,r:R(op.pr?q.p:0)})}
  /* 急に曲がる所に点が集まると、重なりの計算が膨らむ。太さに対して細かすぎる点は間引く（ずれは 1 単位以内） */
  const D=thinOut(C,.12),keep=[D[0]];for(let i=1;i<D.length-1;i++)if(dist(keep[keep.length-1],D[i])>=D[i].r*.25)keep.push(D[i]);
  if(D.length>1){const e=D[D.length-1];while(keep.length>1&&dist(keep[keep.length-1],e)<e.r*.25)keep.pop();keep.push(e)}
  return keep;
}
/* なくても形と太さの変わらない点を省く（ダグラス・ポイカー法） */
function thinOut(C,tol){
  if(C.length<3)return C;const keep=new Uint8Array(C.length);keep[0]=keep[C.length-1]=1;const Q=[[0,C.length-1]];
  while(Q.length){
    const[a,b]=Q.pop(),A=C[a],B=C[b],dx=B.x-A.x,dy=B.y-A.y,dr=B.r-A.r,L=dx*dx+dy*dy;let m=0,k=-1;
    for(let i=a+1;i<b;i++){const p=C[i],t=L<1e-9?0:clamp(((p.x-A.x)*dx+(p.y-A.y)*dy)/L,0,1),d=Math.hypot(p.x-A.x-dx*t,p.y-A.y-dy*t,p.r-A.r-dr*t);if(d>m){m=d;k=i}}
    if(m>tol){keep[k]=1;Q.push([a,k],[k,b])}
  }
  return C.filter((_,i)=>keep[i]);
}
/* 中心線 → 太さのある形の、1 周の折れ線（反時計回り。重なりはあとで合成して消す） */
function strokeLoop(C){
  const out=[];if(!C.length)return out;
  const arc=(p,a,da)=>{const st=Math.min(10*D2R,2*Math.acos(clamp(1-.15/p.r,-1,1))),n=Math.max(1,Math.ceil(da/st));for(let i=0;i<=n;i++){const t=a+da*i/n;out.push({x:p.x+Math.cos(t)*p.r,y:p.y+Math.sin(t)*p.r})}};
  if(C.length===1){arc(C[0],0,Math.PI*2);out.pop();return out}
  const N=[];for(let i=0;i+1<C.length;i++){const u=vunit(vsub(C[i+1],C[i]));N.push({x:-u.y,y:u.x})}
  /* ゆるく曲がる所は、前後の向きの真ん中へ 1 点だけ出す。鋭い所は、外側を丸め、内側は中心を通す（巻き数が負にならない） */
  const len=C.slice(1).map((p,i)=>dist(C[i],p)),J=C.map((p,i)=>{if(!i||i===C.length-1)return null;const t=Math.atan2(N[i-1].x*N[i].y-N[i-1].y*N[i].x,vdot(N[i-1],N[i]));if(Math.abs(t)>12*D2R||Math.abs(t)*p.r>.8*Math.min(len[i-1],len[i]))return{t};const m=vunit(v2(N[i-1].x+N[i].x,N[i-1].y+N[i].y));return{t,m}});
  const ang=(n,s)=>Math.atan2(n.y*s,n.x*s),put=(p,n,s)=>out.push({x:p.x+n.x*p.r*s,y:p.y+n.y*p.r*s}),last=C.length-1;
  /* 右側を行き、終わりを丸め、左側を戻り、始まりを丸める */
  put(C[0],N[0],-1);
  for(let i=1;i<last;i++){const{t,m}=J[i];if(m)put(C[i],m,-1);else if(t>0||t<=-Math.PI+1e-9)arc(C[i],ang(N[i-1],-1),Math.abs(t));else{put(C[i],N[i-1],-1);out.push({x:C[i].x,y:C[i].y});put(C[i],N[i],-1)}}
  arc(C[last],ang(N[last-1],-1),Math.PI);
  for(let i=last-1;i>0;i--){const{t,m}=J[i];if(m)put(C[i],m,1);else if(t<0&&t>-Math.PI+1e-9)arc(C[i],ang(N[i],1),-t);else{put(C[i],N[i],1);out.push({x:C[i].x,y:C[i].y});put(C[i],N[i-1],1)}}
  arc(C[0],ang(N[0],1),Math.PI);
  return out;
}
const inkLoop=op=>strokeLoop(centre(op));
/* 書いた線と消した線から輪郭を作る。base は、線を書き足す前からあった輪郭 */
function inkShape(ops,base){
  const list=base&&base.length?[{loops:base.map(c=>flatten(c))}]:[];
  for(const op of ops)list.push({loops:[inkLoop(op)],e:!!op.e});
  return list.length?cleanOf(shapeOf(list,INK_ERR)).c:[]; // 座標の丸めで残った、わずかな交わりも整えておく
}
