/* SVG の図形を輪郭にする（仕様書の 16.1）。要素を選り分けるのは画面側（79-load.js）。座標は SVG のまま（下が Y の正）で返す */
const mul=(m,n)=>[m[0]*n[0]+m[2]*n[1],m[1]*n[0]+m[3]*n[1],m[0]*n[2]+m[2]*n[3],m[1]*n[2]+m[3]*n[3],m[0]*n[4]+m[2]*n[5]+m[4],m[1]*n[4]+m[3]*n[5]+m[5]];
const numsOf=s=>(String(s).match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi)||[]).map(Number);
/** transform の文 → 行列。読めない書き方なら null */
function parseTransform(s){
  let m=[1,0,0,1,0,0];const rest=String(s||'').replace(/([a-zA-Z]+)\s*\(([^)]*)\)/g,(_,k,a)=>{const v=numsOf(a),r=(v[0]||0)*D2R,c=Math.cos(r),n=Math.sin(r);let q=null;
    if(k==='matrix'&&v.length===6)q=v;else if(k==='translate')q=[1,0,0,1,v[0]||0,v[1]||0];else if(k==='scale')q=[v[0]??1,0,0,v[1]??v[0]??1,0,0];else if(k==='rotate')q=v.length>2?mul(mul([1,0,0,1,v[1],v[2]],[c,n,-n,c,0,0]),[1,0,0,1,-v[1],-v[2]]):[c,n,-n,c,0,0];else if(k==='skewX')q=[1,0,Math.tan(r),1,0,0];else if(k==='skewY')q=[1,Math.tan(r),0,1,0,0];
    if(q&&m)m=mul(m,q);else m=null;return''});
  return m&&!rest.replace(/[\s,]/g,'')&&m.every(Number.isFinite)?m:null;
}
/* 弧 → 3 次曲線の並び（SVG の仕様の付録 B.2.4） */
function arcTo(x1,y1,rx,ry,phi,fa,fs,x2,y2){
  rx=Math.abs(rx);ry=Math.abs(ry);if(!rx||!ry)return[[x1,y1,x2,y2,x2,y2]];const c=Math.cos(phi*D2R),s=Math.sin(phi*D2R),dx=(x1-x2)/2,dy=(y1-y2)/2,X=c*dx+s*dy,Y=-s*dx+c*dy,L=X*X/(rx*rx)+Y*Y/(ry*ry);if(L>1){rx*=Math.sqrt(L);ry*=Math.sqrt(L)}
  const q=rx*rx*Y*Y+ry*ry*X*X,k=(fa!==fs?1:-1)*Math.sqrt(Math.max(0,(rx*rx*ry*ry-q)/(q||1))),cX=k*rx*Y/ry,cY=-k*ry*X/rx,cx=c*cX-s*cY+(x1+x2)/2,cy=s*cX+c*cY+(y1+y2)/2,a=Math.atan2((Y-cY)/ry,(X-cX)/rx);let d=Math.atan2((-Y-cY)/ry,(-X-cX)/rx)-a;if(fs&&d<0)d+=Math.PI*2;if(!fs&&d>0)d-=Math.PI*2;
  const n=Math.max(1,Math.ceil(Math.abs(d)/(Math.PI/2)-1e-9)),t=4/3*Math.tan(d/n/4),P=(e,u,v)=>{const p=Math.cos(e),w=Math.sin(e),x=rx*(p-u*w),y=ry*(w+u*p);return[c*x-s*y+cx,s*x+c*y+cy]},out=[];
  for(let i=0;i<n;i++){const e=a+d*i/n,f=a+d*(i+1)/n;out.push([...P(e,t),...P(f,-t),...(i===n-1?[x2,y2]:P(f,0))])}return out;
}
/** path の d → [[[x,y], [h1x,h1y,h2x,h2y,x,y] か [x,y], …], …]。読めない所があれば、そこまでを返す。開いた線は open に数える */
function parsePath(d){
  const T=String(d).match(/[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi)||[],subs=[];let i=0,cmd='',x=0,y=0,sx=0,sy=0,cur=null,pc=null,pq=null,open=0;const isN=()=>i<T.length&&!/^[a-zA-Z]$/.test(T[i]),N=()=>isN()?+T[i++]:NaN;
  /* 弧の印は「0 1」を「01」と詰めて書けるので、1 文字ずつ読む */
  const flag=()=>{const t=T[i];if(t==null)return NaN;const f=t[0];if(f!=='0'&&f!=='1')return NaN;if(t.length>1)T[i]=t.slice(1);else i++;return+f};
  const close=o=>{if(cur&&cur.length>1){if(o&&(Math.abs(cur[0][0]-x)>.001||Math.abs(cur[0][1]-y)>.001))open=Math.max(open,Math.hypot(cur[0][0]-x,cur[0][1]-y));subs.push(cur)}cur=null},go=(...p)=>{if(!cur)cur=[[x,y]];cur.push(p);x=p[p.length-2];y=p[p.length-1]};
  while(i<T.length){
    if(!isN())cmd=T[i++];else if(!cmd||/z/i.test(cmd))break;const r=cmd===cmd.toLowerCase(),C=cmd.toUpperCase(),ox=r?x:0,oy=r?y:0;let bad=false;const A=k=>{const v=Array.from({length:k},N);if(v.some(Number.isNaN))bad=true;return v};
    if(C==='Z'){if(cur){close(false);x=sx;y=sy}pc=pq=null;continue}
    if(C==='M'){const[a,b]=A(2);if(bad)break;close(true);x=sx=a+ox;y=sy=b+oy;cur=[[x,y]];cmd=r?'l':'L';pc=pq=null;continue}
    if(C==='L'){const[a,b]=A(2);if(bad)break;go(a+ox,b+oy);pc=pq=null}else if(C==='H'){const[a]=A(1);if(bad)break;go(a+ox,y);pc=pq=null}else if(C==='V'){const[a]=A(1);if(bad)break;go(x,a+oy);pc=pq=null}
    else if(C==='C'){const v=A(6);if(bad)break;const q=v.map((n,k)=>n+(k&1?oy:ox));pc=[q[2],q[3]];go(...q);pq=null}
    else if(C==='S'){const v=A(4);if(bad)break;const q=v.map((n,k)=>n+(k&1?oy:ox)),h=pc?[2*x-pc[0],2*y-pc[1]]:[x,y];pc=[q[0],q[1]];go(...h,...q);pq=null}
    else if(C==='Q'||C==='T'){let c,e;if(C==='Q'){const v=A(4);if(bad)break;const q=v.map((n,k)=>n+(k&1?oy:ox));c=[q[0],q[1]];e=[q[2],q[3]]}else{const[a,b]=A(2);if(bad)break;c=pq?[2*x-pq[0],2*y-pq[1]]:[x,y];e=[a+ox,b+oy]}pq=c;go(x+(c[0]-x)*2/3,y+(c[1]-y)*2/3,e[0]+(c[0]-e[0])*2/3,e[1]+(c[1]-e[1])*2/3,...e);pc=null}
    else if(C==='A'){const[a,b,f]=A(3),fa=flag(),fs=flag(),[ex,ey]=A(2);if(bad||Number.isNaN(fa+fs))break;for(const q of arcTo(x,y,a,b,f,fa,fs,ex+ox,ey+oy))go(...q);pc=pq=null}
    else break;
  }
  close(true);return{subs,open};
}
/** 基本の図形 → path の d。a(名前) は属性の数 */
function shapeD(tag,a,pts){
  if(tag==='rect'){const x=a('x'),y=a('y'),w=a('width'),h=a('height');if(!(w>0&&h>0))return'';let rx=a('rx',NaN),ry=a('ry',NaN);if(Number.isNaN(rx))rx=ry;if(Number.isNaN(ry))ry=rx;rx=Math.min(rx||0,w/2);ry=Math.min(ry||0,h/2);return rx>0&&ry>0?`M${x+rx} ${y}H${x+w-rx}A${rx} ${ry} 0 0 1 ${x+w} ${y+ry}V${y+h-ry}A${rx} ${ry} 0 0 1 ${x+w-rx} ${y+h}H${x+rx}A${rx} ${ry} 0 0 1 ${x} ${y+h-ry}V${y+ry}A${rx} ${ry} 0 0 1 ${x+rx} ${y}Z`:`M${x} ${y}H${x+w}V${y+h}H${x}Z`}
  if(tag==='circle'||tag==='ellipse'){const x=a('cx'),y=a('cy'),rx=tag==='circle'?a('r'):a('rx'),ry=tag==='circle'?a('r'):a('ry');return rx>0&&ry>0?`M${x-rx} ${y}A${rx} ${ry} 0 0 1 ${x+rx} ${y}A${rx} ${ry} 0 0 1 ${x-rx} ${y}Z`:''}
  if(tag==='polygon'||tag==='polyline'){const p=numsOf(pts);return p.length>=6?'M'+p.slice(0,p.length&~1).join(' ')+'Z':''}return'';
}
/** parsePath の結果を行列 m で動かし、輪郭（整数・上が正）にする */
function subsToC(subs,m){
  const T=(x,y)=>v2(m[0]*x+m[2]*y+m[4],m[1]*x+m[3]*y+m[5]);
  return subs.map(s=>{const bez=[];let p=T(...s[0]);const first=p;for(const q of s.slice(1)){const e=T(q[q.length-2],q[q.length-1]);if(q.length===6)bez.push([p,T(q[0],q[1]),T(q[2],q[3]),e]);else if(dist(p,e)>1e-6)bez.push([p,p,e,e]);p=e}if(dist(p,first)>.01)bez.push([p,p,first,first]);return bez.length>1?bezToContour(splitExtrema(bez)):null}).filter(Boolean);
}
/** 1 つの図形の塗り方の決まり（nonzero・evenodd）を、「外は反時計回り・穴は時計回り」に直す */
function ruled(cs,even){
  if(!even)return cleanUp(cs).c;const F=cs.map(c=>flatten(c,.3));
  if(crossed(F).hit.size)return boolLoops(boolPieces([{sets:[mkSet(F,'evenodd')]}]),v=>v[0]).filter(l=>Math.abs(polyArea(l))>=CRUMB).map(l=>fitLoop(l,1)).filter(Boolean);
  return cs.map((c,k)=>{const p=F[k][0],q=F[k][1],x=(p.x+q.x)/2,y=(p.y+q.y)/2+1e-6;let n=0;F.forEach((P,j)=>{if(j!==k&&windAt(P,x,y)%2!==0)n++});return(polyArea(F[k])>0)===(n%2===0)?c:reverseC(c)});
}
/** 重ねた順の図形 [{ c, light }] → 1 つの字の輪郭。明るい図形は、下の暗い図形を削る */
function layerC(L){
  if(!L.some(s=>s.light))return cleanUp(L.flatMap(s=>s.c)).c;const i=L.findIndex(s=>!s.light);if(i<0)return[];
  return cleanOf(shapeOf(L.slice(i).map(s=>({loops:s.c.map(c=>flatten(c,.2)),e:s.light})),1)).c;
}
/** 形の大きさを、字の大きさに合わせる。英数字は大文字の高さ、ほかは字面の目安の内側 */
function fitToCell(cs,cp){const b=cs.length?boundsOf(cs):null;if(!b)return cs;const w=b[2]-b[0]||1,h=b[3]-b[1]||1,s=isProp(cp)?Math.min(EM.cap/h,900/w):Math.min(900/w,900/h),cx=500,cy=isProp(cp)?h*s/2:380;return transformC(cs,null,[s,0,0,s,cx-(b[0]+b[2])/2*s,cy-(b[1]+b[3])/2*s])}
