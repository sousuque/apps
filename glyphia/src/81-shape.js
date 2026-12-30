/* 輪郭の編集：選ぶ（V）・点（A）・点を足す（P）。計算は 14-edit.js */
const ES={pts:new Set(),cons:new Set()},SHAPE=t=>t==='sel'||t==='node'||t==='add',shapeTool=()=>SHAPE(A.tool)&&!hold;
const contours=()=>live||(hasShape(G(A.cur))?G(A.cur).c:[]);
/* 形が変わって、なくなった番号を外す */
function pruneSel(){const c=contours();for(const k of ES.pts){const[i,j]=ptAt(k);if(!c[i]||!c[i][j])ES.pts.delete(k)}for(const i of ES.cons)if(!c[i])ES.cons.delete(i)}
const clearSel=()=>{ES.pts.clear();ES.cons.clear()};
/** 手で直した形を入れる。書いた線の太さなどは、このあと変えられなくなる。元の画像は残す */
function setC(label,c,o){
  const g=G(A.cur);if(!g)return false;const{ok,cut,open,made,src,...rest}=g;live=null;c=c.filter(k=>k.length>1);
  return commit(`${label}：${chr(A.cur)}`,{glyphs:{[hex(A.cur)]:c.length?{...rest,c,src:{kind:'hand',...(imOf(g)?{im:imOf(g)}:{})}}:null}},o);
}
const toView=(x,y)=>[V.x+x*V.z,V.y-y*V.z],near2=(a,b,r)=>Math.hypot(a[0]-b[0],a[1]-b[1])<=r;
/* 選んだ輪郭。何も選んでいなければ全部 */
const chosen=()=>ES.cons.size?ES.cons:null,chosenBox=()=>{const c=contours(),L=ES.cons.size?c.filter((_,i)=>ES.cons.has(i)):c;return L.length?boundsOf(L):null};
/* 外側の輪郭と、その中の穴は、まとめて選ぶ */
function familyOf(i){const F=contours().map(k=>flatten(k,2)),s=new Set([i]);if(polyArea(F[i])<0)return s;F.forEach((P,j)=>{if(j!==i&&polyArea(P)<0&&windAt(F[i],P[0].x,P[0].y)){/* いちばん内側の外輪がこの輪郭のときだけ */const own=F.map((Q,k)=>k).filter(k=>polyArea(F[k])>0&&windAt(F[k],P[0].x,P[0].y)).sort((p,q)=>polyArea(F[p])-polyArea(F[q]))[0];if(own===i)s.add(j)}});return s}
function contourAt(x,y,r){
  const c=contours(),n=nearestSeg(c,x,y);if(n&&n.d<=r)return familyOf(n.c);
  const F=c.map(k=>flatten(k,2));if(F.reduce((s,P)=>s+windAt(P,x,y),0)===0)return null;const i=F.map((_,k)=>k).filter(k=>windAt(F[k],x,y)&&polyArea(F[k])>0).sort((p,q)=>polyArea(F[p])-polyArea(F[q]))[0];return i==null?null:familyOf(i);
}
/* 選んだ点と、その前後の点だけ、取っ手を見せる */
function shownHandles(){
  const c=contours(),out=[];for(const k of ES.pts){const[i,j]=ptAt(k),K=c[i];if(!K)continue;const n=K.length;for(const[m,s]of[[j,'i'],[j,'o'],[(j-1+n)%n,'o'],[(j+1)%n,'i']]){const p=K[m],h=p&&p[s];if(h&&!out.some(q=>q.c===i&&q.p===m&&q.s===s))out.push({c:i,p:m,s,x:p.x+h[0],y:p.y+h[1],ax:p.x,ay:p.y})}}return out;
}
/* 枠の取っ手 8 つと、回転の丸（画面の座標） */
function boxGrips(){const b=chosenBox();if(!b||!ES.cons.size)return null;const[x0,y1]=toView(b[0],b[1]),[x1,y0]=toView(b[2],b[3]),mx=(x0+x1)/2,my=(y0+y1)/2;return{b,G:{nw:[x0,y0],n:[mx,y0],ne:[x1,y0],e:[x1,my],se:[x1,y1],s:[mx,y1],sw:[x0,y1],w:[x0,my],rot:[mx,y0-26]}}}

/* ---------- 吸い付き ---------- */
let snapLines=[];
function snapTo(xs,ys,free){
  snapLines=[];if(free)return[0,0];const t=6/V.z,B=cellOf(A.cur),GX=[B.x0,500,B.x1,...edges()],GY=isProp(A.cur)?[0,EM.xh,EM.cap,EM.low]:[0,380,B.y0,B.y1];
  /* 動かしていない点にもそろえる */
  if(act?.others)for(const p of act.others){GX.push(p.x);GY.push(p.y)}
  const best=(v,g)=>{let d=t,r=0,at=null;for(const a of v)for(const b of g)if(Math.abs(b-a)<d){d=Math.abs(b-a);r=b-a;at=b}return[r,at]},[dx,ax]=best(xs,GX),[dy,ay]=best(ys,GY);if(ax!=null)snapLines.push(['x',ax]);if(ay!=null)snapLines.push(['y',ay]);return[dx,dy];
}

/* ---------- 操作 ---------- */
/** 押したとき。使ったら真 */
function shapeDown(e){
  const[x,y]=at(e),r=cv.getBoundingClientRect(),S=[e.clientX-r.left,e.clientY-r.top],R=e.pointerType==='touch'?20:8,c=contours(),base={k:'shape',id:e.pointerId,x,y,S,c,moved:false};
  const start=o=>{act={...base,...o};return true};
  if(A.tool==='node'){
    const h=shownHandles().find(q=>near2(toView(q.x,q.y),S,R));if(h)return start({m:'handle',h,others:c.flat().filter(p=>p!==c[h.c][h.p])});
    let hit=null;c.forEach((K,i)=>K.forEach((p,j)=>{const d=Math.hypot(...toView(p.x,p.y).map((v,k)=>v-S[k]));if(d<=R&&(!hit||d<hit.d))hit={d,k:ptKey(i,j)}}));
    /* 選んである点を Shift で押したときは、動かさずに離したら選択から外す（Shift は、まっすぐ動かすのにも使うため） */
    if(hit){const had=ES.pts.has(hit.k);if(!had){if(!e.shiftKey)ES.pts.clear();ES.pts.add(hit.k)}selChanged();const[i,j]=ptAt(hit.k);return start({m:'pts',off:had&&e.shiftKey,lead:c[i][j],only:hit.k,others:c.flatMap((K,a)=>K.filter((_,b)=>!ES.pts.has(ptKey(a,b))))})}
    const n=nearestSeg(c,x,y);if(n&&n.d*V.z<=R)return start({m:'bend',n});
  }
  if(A.tool==='add'){const n=nearestSeg(c,x,y);if(n&&n.d*V.z<=R*2){const q=insertPt(c,n.c,n.p,clamp(n.t,.02,.98));if(setC('点を足す',q)){ES.pts=new Set([ptKey(n.c,n.p+1)]);selChanged()}return true}if(c.length)toast('線の上を押すと、点を足せます');return true}
  if(A.tool==='sel'){const g=boxGrips();if(g)for(const k in g.G)if(near2(g.G[k],S,R+2))return start({m:k==='rot'?'rotate':'scale',grip:k,box:g.b});
    const f=contourAt(x,y,R/V.z);if(f){const has=[...f].every(i=>ES.cons.has(i));if(!has){if(!e.shiftKey)ES.cons.clear();for(const i of f)ES.cons.add(i)}selChanged();return start({m:'move',off:has&&e.shiftKey&&f,box:chosenBox(),others:c.filter((_,i)=>!ES.cons.has(i)).flat()})}}
  /* 字幅の線 */
  if(hasShape(G(A.cur))){const[xl,xr]=edges(),near=v=>Math.abs(toView(v,0)[0]-S[0])<=R;if(near(xl)||near(xr))return start({m:'side',side:near(xl)&&!(near(xr)&&S[0]>toView((xl+xr)/2,0)[0])?'l':'r',xl,xr})}
  return start({m:'band',add:e.shiftKey});
}
function shapeMove(e){
  const[x,y]=at(e),r=cv.getBoundingClientRect(),S=[e.clientX-r.left,e.clientY-r.top],a=act;if(!a.moved&&!near2(S,a.S,3))a.moved=true;if(!a.moved)return;const free=e.ctrlKey||e.metaKey;let dx=x-a.x,dy=y-a.y;snapLines=[];
  const straight=()=>{if(e.shiftKey)Math.abs(dx)>Math.abs(dy)?dy=0:dx=0};
  if(a.m==='pts'){straight();const[sx,sy]=snapTo([a.lead.x+dx],[a.lead.y+dy],free);live=movePts(a.c,ES.pts,dx+(e.shiftKey&&!dx?0:sx),dy+(e.shiftKey&&!dy?0:sy))}
  else if(a.m==='handle'){let X=a.h.x+dx,Y=a.h.y+dy;const p=a.c[a.h.c][a.h.p];if(e.shiftKey){const l=Math.hypot(X-p.x,Y-p.y),t=Math.round(Math.atan2(Y-p.y,X-p.x)/(Math.PI/4))*Math.PI/4;X=p.x+Math.cos(t)*l;Y=p.y+Math.sin(t)*l}else if(!free){if(Math.abs(Y-p.y)*V.z<5)Y=p.y;if(Math.abs(X-p.x)*V.z<5)X=p.x}live=moveHandle(a.c,a.h.c,a.h.p,a.h.s,X,Y,e.altKey)}
  else if(a.m==='bend')live=bendSeg(a.c,a.n.c,a.n.p,a.n.t,dx,dy);
  else if(a.m==='move'){straight();const b=a.box,[sx,sy]=snapTo([b[0]+dx,(b[0]+b[2])/2+dx,b[2]+dx],[b[1]+dy,b[3]+dy],free);live=transformC(a.c,ES.cons,[1,0,0,1,dx+(e.shiftKey&&!dx?0:sx),dy+(e.shiftKey&&!dy?0:sy)])}
  else if(a.m==='scale'){
    const b=a.box,g=a.grip,W=b[2]-b[0]||1,H=b[3]-b[1]||1,ox=e.altKey?(b[0]+b[2])/2:g.includes('w')?b[2]:b[0],oy=e.altKey?(b[1]+b[3])/2:g.includes('s')?b[3]:b[1],hx=g.includes('w')?b[0]:b[2],hy=g.includes('s')?b[1]:b[3];
    let fx=/[we]/.test(g)?(hx+dx-ox)/((hx-ox)||1):1,fy=/[ns]/.test(g)?(hy+dy-oy)/((hy-oy)||1):1;if(!free){const[sx,sy]=snapTo(/[we]/.test(g)?[hx+dx]:[],/[ns]/.test(g)?[hy+dy]:[],false);if(sx)fx=(hx+dx+sx-ox)/((hx-ox)||1);if(sy)fy=(hy+dy+sy-oy)/((hy-oy)||1)}
    if(e.shiftKey){const f=/^[we]$/.test(g)?fx:/^[ns]$/.test(g)?fy:Math.abs(fx)>Math.abs(fy)?fx:fy;fx=fy=f}const lim=(f,L)=>Math.abs(f*L)<2?(f<0?-2:2)/L:clamp(f,-30,30);live=transformC(a.c,ES.cons,about(ox,oy,lim(fx,W),0,0,lim(fy,H)));a.tag=`${Math.round(Math.abs(fx)*100)}% × ${Math.round(Math.abs(fy)*100)}%`}
  else if(a.m==='rotate'){const b=a.box,X=(b[0]+b[2])/2,Y=(b[1]+b[3])/2;let t=Math.atan2(y-Y,x-X)-Math.atan2(a.y-Y,a.x-X);if(e.shiftKey)t=Math.round(t/(15*D2R))*15*D2R;live=transformC(a.c,ES.cons,about(X,Y,Math.cos(t),Math.sin(t),-Math.sin(t),Math.cos(t)));a.tag=`${Math.round(-t/D2R)}°`}
  else if(a.m==='side'){const v=Math.round(clamp((a.side==='l'?a.xl:a.xr)+dx,-3000,4000));a.v=free||isProp(A.cur)||Math.abs((a.side==='l'?a.xr-v:v-a.xl)-1000)*V.z>6?v:a.side==='l'?a.xr-1000:a.xl+1000}
  else if(a.m==='band')a.to=S;
  paint();
}
/* 指を離したとき。e が null なら、やめて元に戻す */
function shapeUp(e){
  const a=act;act=null;snapLines=[];const c=live;live=null;if(!e){paint();return}
  if(!a.moved){
    if(a.m==='band'&&!a.add){clearSel();selChanged()}else if(a.off){if(a.m==='pts')ES.pts.delete(a.only);else for(const i of a.off)ES.cons.delete(i);selChanged()}else if(a.m==='pts'&&!e.shiftKey&&ES.pts.size>1){ES.pts=new Set([a.only]);selChanged()}
    else if(a.m==='bend'){const n=a.c[a.n.c].length,k=[ptKey(a.n.c,a.n.p),ptKey(a.n.c,(a.n.p+1)%n)];ES.pts=new Set(e.shiftKey?[...ES.pts,...k]:k);selChanged()}
    paint();return}
  if(a.m==='band'){const[x0,y0]=[(a.S[0]-V.x)/V.z,(V.y-a.S[1])/V.z],[x1,y1]=[(a.to[0]-V.x)/V.z,(V.y-a.to[1])/V.z],X=[Math.min(x0,x1),Math.max(x0,x1)],Y=[Math.min(y0,y1),Math.max(y0,y1)],inn=p=>p.x>=X[0]&&p.x<=X[1]&&p.y>=Y[0]&&p.y<=Y[1];if(!a.add)clearSel();
    if(A.tool==='sel')contours().forEach((K,i)=>{if(K.some(inn))for(const j of familyOf(i))ES.cons.add(j)});else contours().forEach((K,i)=>K.forEach((p,j)=>{if(inn(p))ES.pts.add(ptKey(i,j))}));selChanged();paint();return}
  if(a.m==='side'){const m=metrics(A.cur,G(A.cur),A.doc.def),v=a.v;if(v==null)return paint();if(isProp(A.cur))putM(a.side==='l'?{l:clamp(Math.round(m.b[0]-v),-500,2000),r:m.r}:{l:m.l,r:clamp(Math.round(v-m.b[2]),-500,2000)});else putM(a.side==='l'?{x:clamp(-v,-2000,2000),w:clamp(a.xr-v,0,3000)}:{w:clamp(v-a.xl,0,3000)});return}
  if(c&&c!==a.c)setC({pts:'点を動かす',handle:'曲線を直す',bend:'曲線を直す',move:'輪郭を動かす',scale:'拡大・縮小',rotate:'回転'}[a.m],c);paint();
}
const putM=q=>{const cp=A.cur,g=G(cp);if(g)commit(`字幅：${chr(cp)}`,{glyphs:{[hex(cp)]:{...ownG(g),m:{...(g.m||{}),...q}}}},{merge:'m'+cp})};
cv.addEventListener('dblclick',e=>{if(A.tool!=='node'||hold)return;const[x,y]=at(e),S=toView(x,y);let k=null;contours().forEach((K,i)=>K.forEach((p,j)=>{if(near2(toView(p.x,p.y),S,8))k=ptKey(i,j)}));if(k){ES.pts=new Set([k]);toggleSmooth()}});

/* ---------- 選んだものへの操作 ---------- */
function toggleSmooth(on){const c=contours(),L=[...ES.pts].map(ptAt);if(!L.length){toast('点（A）で、点を選んでください');return}on??=!L.every(([i,j])=>c[i][j].s);let q=c;for(const[i,j]of L)q=setSmooth(q,i,j,on);setC(on?'なめらかにする':'角にする',q)}
function insertAfter(){const L=[...ES.pts];if(!L.length){toast('点（A）で、点を選んでください');return}const[i,j]=ptAt(L[L.length-1]),q=insertPt(contours(),i,j,.5);if(setC('点を足す',q)){ES.pts=new Set([ptKey(i,j+1)]);selChanged()}}
function deleteSel(){const c=contours();if(A.tool==='node'&&ES.pts.size){const s=new Set(ES.pts);ES.pts.clear();setC(s.size>1?`${s.size} 個の点を消す`:'点を消す',removePts(c,s))}else if(A.tool==='sel'&&ES.cons.size){const s=new Set(ES.cons);ES.cons.clear();setC('輪郭を消す',c.filter((_,i)=>!s.has(i)))}else if(SHAPE(A.tool))toast(A.tool==='sel'?'消す輪郭を選んでください':'消す点を選んでください');else eraseGlyphs()}
function nudge(dx,dy){const c=contours();if(!c.length)return;const m='nudge'+A.cur;if(A.tool==='node'){if(!ES.pts.size)return;setC('点を動かす',movePts(c,ES.pts,dx,dy),{merge:m})}else setC('輪郭を動かす',transformC(c,chosen(),[1,0,0,1,dx,dy]),{merge:m})}
function cycleSel(d,add){const c=contours();if(!c.length)return;if(A.tool==='sel'){const i=ES.cons.size?Math.max(...ES.cons):d>0?-1:0,n=(i+d+c.length)%c.length;ES.cons=new Set(add?[...ES.cons,n]:[n])}else{const L=c.flatMap((K,i)=>K.map((_,j)=>ptKey(i,j))),l=[...ES.pts],i=l.length?L.indexOf(l[l.length-1]):d>0?-1:0,n=L[(i+d+L.length)%L.length];if(add)ES.pts.delete(n);ES.pts=new Set(add?[...l.filter(k=>k!==n),n]:[n])}selChanged()}
function selectShape(){const c=contours();if(A.tool==='node'||A.tool==='add'){setTool('node');ES.pts=new Set(c.flatMap((K,i)=>K.map((_,j)=>ptKey(i,j))))}else{setTool('sel');ES.cons=new Set(c.map((_,i)=>i))}selChanged()}
function selChanged(){shapeBar();panel();paint()}
/* 輪郭ごとの操作。f(輪郭の並び, 選んだ番号か null) → 新しい並び */
const onShape=(label,f)=>{const c=contours();if(!c.length)return;const q=f(c,chosen());if(!setC(label,q))toast('変わる所はありませんでした')};
const mirror=(sx,sy)=>onShape(sx<0?'左右を反転':'上下を反転',(c,s)=>{const b=chosenBox();return transformC(c,s,about((b[0]+b[2])/2,(b[1]+b[3])/2,sx,0,0,sy))});
function duplicate(){const c=contours();if(!c.length)return;const L=c.map((_,i)=>i).filter(i=>!ES.cons.size||ES.cons.has(i)),add=transformC(L.map(i=>c[i]),null,[1,0,0,1,30,-30]);if(setC('輪郭を複製',[...c,...add])){setTool('sel');ES.cons=new Set(add.map((_,i)=>c.length+i));selChanged()}}
function mergeAll(){const r=cleanUp(contours());if(!r.fixes.length){toast('重なりや、向きの違う輪郭はありません');return}clearSel();setC('重なりをまとめる',r.c)}
function thinPts(){const c=contours(),s=chosen(),q=simplifyC(s?c.filter((_,i)=>s.has(i)):c);let k=0;const out=s?c.map((K,i)=>s.has(i)?q[k++]:K):q,n=countPts(c)-countPts(out);if(!n){toast('これ以上は、形を変えずに減らせません');return}ES.pts.clear();setC('点を減らす',out);toast(`点を ${n} 個減らしました`)}
function copyDialog(){dialog({title:'ほかの字の形を写す',body:`<label class="field"><span>写す字</span><input class="in" id="cF" maxlength="4" autocomplete="off"></label>${hasShape(G(A.cur))?'<div class="chips" id="cM"><button class="chip" type="button" data-v="1" aria-pressed="true">今の形と置きかえる</button><button class="chip" type="button" data-v="" aria-pressed="false">今の形に足す</button></div>':''}`,ok:'写す',setup:d=>{const m=$('#cM',d);if(m)pick(m)},
  onOk:d=>{const c=[...$('#cF',d).value.trim()][0],g=c&&G(c.codePointAt(0));if(!hasShape(g)){$('#dlgMsg').textContent=c?`「${c}」は、まだ形がありません。`:'字を 1 つ入れてください。';return false}
    const cur=G(A.cur),add=$('#cM [aria-pressed=true]',d)?.dataset.v==='';clearSel();commit(`「${c}」の形を写す：${chr(A.cur)}`,{glyphs:{[hex(A.cur)]:{...(cur?.m?{m:cur.m}:{}),...(cur?.flag?{flag:1}:{}),c:add&&hasShape(cur)?[...cur.c,...g.c]:g.c,src:{kind:'hand'}}}});V.fit&&fitView()}})}

/* ---------- 描く ---------- */
function drawShape(c,dp){
  const K=contours(),bg=COL.bg,ac=COL.acc;c.setTransform(dp,0,0,dp,0,0);c.lineJoin='round';
  const two=(f,w=1)=>{c.lineWidth=w+2;c.strokeStyle=bg;c.beginPath();f();c.stroke();c.lineWidth=w;c.strokeStyle=ac;c.beginPath();f();c.stroke()},pt=(x,y,r,round,on)=>{c.beginPath();round?c.arc(x,y,r,0,7):c.rect(x-r,y-r,r*2,r*2);c.fillStyle=on?ac:bg;c.fill();c.lineWidth=1.2;c.strokeStyle=on?bg:ac;c.stroke()};
  const trace=k=>{const[x,y]=toView(k[0].x,k[0].y);c.moveTo(x,y);for(const[,p,q,b]of segsOf(k)){const e=toView(b.x,b.y);if(p)c.bezierCurveTo(...toView(p.x,p.y),...toView(q.x,q.y),...e);else c.lineTo(...e)}c.closePath()};
  for(const[k,v]of snapLines){c.lineWidth=1;c.strokeStyle=ac;c.beginPath();if(k==='x'){const x=toView(v,0)[0];c.moveTo(x,0);c.lineTo(x,1e4)}else{const y=toView(0,v)[1];c.moveTo(0,y);c.lineTo(1e4,y)}c.stroke()}
  if(A.tool==='sel'){
    K.forEach((k,i)=>{if(ES.cons.has(i))two(()=>trace(k))});const g=act&&act.m!=='band'&&act.moved?null:boxGrips();if(g){const q=g.G;two(()=>c.rect(q.nw[0],q.nw[1],q.se[0]-q.nw[0],q.se[1]-q.nw[1]));two(()=>{c.moveTo(...q.n);c.lineTo(...q.rot)});for(const k in q)pt(...q[k],k==='rot'?4.5:4,k==='rot')}
  }else{
    K.forEach(k=>two(()=>trace(k)));
    if(A.tool==='node'){for(const h of shownHandles()){const a=toView(h.ax,h.ay),b=toView(h.x,h.y);two(()=>{c.moveTo(...a);c.lineTo(...b)});pt(...b,3.5,true,act?.m==='handle'&&act.h.c===h.c&&act.h.p===h.p&&act.h.s===h.s)}}
    K.forEach((k,i)=>k.forEach((p,j)=>{const on=ES.pts.has(ptKey(i,j));pt(...toView(p.x,p.y),on?4.5:3.5,!!p.s,on)}));
    if(A.tool==='add'&&hover){const n=nearestSeg(K,(hover[0]-V.x)/V.z,(V.y-hover[1])/V.z);if(n&&n.d*V.z<=16)pt(...toView(n.x,n.y),4.5,true,true)}
  }
  if(act?.m==='band'&&act.to){const[x0,y0]=act.S,[x1,y1]=act.to;c.globalAlpha=.1;c.fillStyle=ac;c.fillRect(x0,y0,x1-x0,y1-y0);c.globalAlpha=1;c.lineWidth=1;c.strokeStyle=ac;c.strokeRect(x0,y0,x1-x0,y1-y0)}
  if(act?.m==='side'&&act.v!=null){const x=toView(act.v,0)[0];two(()=>{c.moveTo(x,0);c.lineTo(x,1e4)});act.tag=`字幅 ${Math.round(act.side==='l'?act.xr-act.v:act.v-act.xl)}`}
  if(act?.tag&&hover){c.font=`300 11px ${getComputedStyle(document.body).fontFamily}`;const w=c.measureText(act.tag).width+18,[x,y]=[hover[0]+16,hover[1]+16];c.beginPath();c.roundRect(x,y,w,22,11);c.fillStyle=bg;c.fill();c.lineWidth=1;c.strokeStyle=ac;c.stroke();c.fillStyle=COL.ink;c.textBaseline='middle';c.fillText(act.tag,x+9,y+11)}
}
/* 道具の設定の帯 */
function shapeBar(){
  if(!SHAPE(A.tool))return;const box=$('#penSet'),c=contours(),L=[...ES.pts].map(ptAt).filter(([i,j])=>c[i]?.[j]),n=L.length;
  if(A.tool==='node'){box.innerHTML=`<div class="chips"><button class="chip" type="button" id="tM" aria-pressed="${n>0&&L.every(([i,j])=>c[i][j].s)}" ${n?'':'disabled'} title="なめらかな点と角を切り替える（T）">なめらか</button></div><button class="btn sm" type="button" id="tI" ${n?'':'disabled'} title="選んだ点と次の点の間に足す（Insert）">次との間に足す</button><button class="btn sm del" type="button" id="tD" ${n?'':'disabled'} title="点を消す（Delete）">点を消す</button>`;
    $('#tM').addEventListener('click',()=>toggleSmooth());$('#tI').addEventListener('click',insertAfter);$('#tD').addEventListener('click',deleteSel)}
  else box.innerHTML='';
}
/* 右の設定：輪郭 */
function shapeHTML(g){
  const b=chosenBox(),n=ES.cons.size,c=contours(),L=[...ES.pts].map(ptAt).filter(([i,j])=>c[i]?.[j]),one=A.tool==='node'&&L.length===1?c[L[0][0]][L[0][1]]:null,fx=cleanOf(g.c).fixes;
  return(one?`<div class="sub">選んだ点</div><div class="g2">${numField('zX','X',one.x)}${numField('zY','Y',one.y)}${one.i?numField('zIX','入る側 X',one.i[0])+numField('zIY','Y',one.i[1]):''}${one.o?numField('zOX','出る側 X',one.o[0])+numField('zOY','Y',one.o[1]):''}</div>`:'')
    +`<div class="sub">${n?`選んだ輪郭 ${n}`:'字全体'}</div><div class="g2">${numField('oX','X',Math.round(b[0]))}${numField('oY','Y',Math.round(b[1]))}${numField('oW','幅',Math.round(b[2]-b[0]))}${numField('oH','高さ',Math.round(b[3]-b[1]))}${numField('oR','回転',0,'°')}<label class="chk"><input type="checkbox" id="oK" ${mem.get('ratio',true)?'checked':''}>比率を保つ</label></div>
    <div class="links"><button class="link" type="button" data-z="fx">左右を反転</button><button class="link" type="button" data-z="fy">上下を反転</button><button class="link" type="button" data-z="dup">複製</button><button class="link" type="button" data-z="rev">向きを反転</button><button class="link" type="button" data-z="merge">重なりをまとめる</button><button class="link" type="button" data-z="thin">点を減らす</button><button class="link" type="button" data-z="copy">ほかの字の形を写す…</button>${n?'<button class="link del" type="button" data-z="del">輪郭を消す</button>':''}</div>
    <p class="hint">輪郭 ${c.length}・点 ${countPts(c)}${fx.length?`<br>書き出すときに自動で直します：${fx.map(k=>FIXES[k]).join('、')}`:''}</p>`;
}
function wireShape(){
  const Z={fx:()=>mirror(-1,1),fy:()=>mirror(1,-1),dup:duplicate,rev:()=>onShape('向きを反転',(c,s)=>c.map((k,i)=>s&&!s.has(i)?k:reverseC(k))),merge:mergeAll,thin:thinPts,copy:copyDialog,del:deleteSel};$$('#pB [data-z]').forEach(b=>b.addEventListener('click',Z[b.dataset.z]));
  const c=contours(),b=chosenBox(),W=b[2]-b[0]||1,H=b[3]-b[1]||1,keep=()=>$('#oK').checked,put=(l,m)=>setC(l,transformC(contours(),chosen(),m),{merge:'box'+l+A.cur});$('#oK').addEventListener('change',e=>mem.set('ratio',e.target.checked));
  wireNum($('#oX'),-2000,3000,v=>put('輪郭を動かす',[1,0,0,1,v-Math.round(b[0]),0]));wireNum($('#oY'),-2000,3000,v=>put('輪郭を動かす',[1,0,0,1,0,v-Math.round(b[1])]));
  wireNum($('#oW'),1,4000,v=>put('拡大・縮小',about(b[0],b[1],v/W,0,0,keep()?v/W:1)));wireNum($('#oH'),1,4000,v=>put('拡大・縮小',about(b[0],b[1],keep()?v/H:1,0,0,v/H)));
  wireNum($('#oR'),-360,360,v=>{if(!v)return;const t=-v*D2R;setC('回転',transformC(contours(),chosen(),about((b[0]+b[2])/2,(b[1]+b[3])/2,Math.cos(t),Math.sin(t),-Math.sin(t),Math.cos(t))))});
  const L=[...ES.pts].map(ptAt).filter(([i,j])=>c[i]?.[j]);if($('#zX')&&L.length===1){const[i,j]=L[0],p=c[i][j],m={merge:'pt'+A.cur};wireNum($('#zX'),-2000,3000,v=>setC('点を動かす',movePts(contours(),ES.pts,v-p.x,0),m));wireNum($('#zY'),-2000,3000,v=>setC('点を動かす',movePts(contours(),ES.pts,0,v-p.y),m));
    for(const[k,s]of[['I','i'],['O','o']])if(p[s]){wireNum($(`#z${k}X`),-3000,3000,v=>setC('曲線を直す',moveHandle(contours(),i,j,s,p.x+v,p.y+p[s][1]),m));wireNum($(`#z${k}Y`),-3000,3000,v=>setC('曲線を直す',moveHandle(contours(),i,j,s,p.x+p[s][0],p.y+v),m))}}
}
