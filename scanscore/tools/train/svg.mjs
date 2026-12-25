// Verovio の SVG を、図形の一覧にする
export function parsePath(d){const T=d.match(/[MLHVCSQTAZmlhvcsqtaz]|-?\d*\.?\d+(?:e-?\d+)?/g)||[],cs=[];let i=0,c=null,x=0,y=0,px=0,py=0,cmd='';const n=()=>+T[i++];
  while(i<T.length){if(/[A-Za-z]/.test(T[i]))cmd=T[i++];switch(cmd){case'M':x=n();y=n();c=[[x,y]];cs.push(c);cmd='L';break;case'L':x=n();y=n();c.push([x,y]);break;case'H':x=n();c.push([x,y]);break;case'V':y=n();c.push([x,y]);break;
    case'C':case'S':{let a,b;if(cmd==='C'){a=n();b=n()}else{a=2*x-px;b=2*y-py}const e=n(),f=n(),X=n(),Y=n();const L=Math.hypot(X-x,Y-y)+Math.hypot(a-x,b-y);const N=c.big?12:L>900?16:5;for(let t=1;t<=N;t++){const z=t/N,q=1-z;c.push([q*q*q*x+3*q*q*z*a+3*q*z*z*e+z*z*z*X,q*q*q*y+3*q*q*z*b+3*q*z*z*f+z*z*z*Y])}px=e;py=f;x=X;y=Y;break}
    case'Q':case'T':{let a,b;if(cmd==='Q'){a=n();b=n()}else{a=2*x-px;b=2*y-py}const X=n(),Y=n();for(let t=1;t<=4;t++){const z=t/4,q=1-z;c.push([q*q*x+2*q*z*a+z*z*X,q*q*y+2*q*z*b+z*z*Y])}px=a;py=b;x=X;y=Y;break}
    case'Z':case'z':x=c[0][0];y=c[0][1];break;default:throw new Error('path '+cmd+d.slice(0,80))}if(!'CSQT'.includes(cmd)){px=x;py=y}}return cs}
export function parseSVG(s){const defs={},out=[],st=[];let ox=0,oy=0;const re=/<(\/?)([a-z]+)((?:\s+[\w:-]+="[^"]*")*)\s*(\/?)>/g;const di=s.indexOf('</defs>');let m;
  const at=(a,k)=>{const i=a.indexOf(' '+k+'="');if(i<0)return null;const j=i+k.length+3;return a.slice(j,a.indexOf('"',j))};
  while(m=re.exec(s)){const[,cl,tag,a,sc]=m;if(m.index<di){if(tag==='path')defs[at(a,'id')]=at(a,'d');continue}
    if(cl){if(tag==='g'||tag==='svg')st.pop();continue}
    if(tag==='g'||tag==='svg'){const c=at(a,'class')||'';if(c==='page-margin'){const t=at(a,'transform')?.match(/-?[\d.]+/g);if(t){ox=+t[0];oy=+t[1]}}if(!sc)st.push(c);continue}
    if(tag==='use'){const id=at(a,'xlink:href').slice(1),t=at(a,'transform').match(/-?[\d.]+/g).map(Number);out.push({k:'g',id,x:t[0]+ox,y:t[1]+oy,s:t[2],st:st.slice()});continue}
    if(tag==='path'){out.push({k:'p',d:at(a,'d'),sw:+(at(a,'stroke-width')||0),dash:at(a,'stroke-dasharray'),ox,oy,st:st.slice()});continue}
    if(tag==='polygon'||tag==='polyline'){const q=at(a,'points').trim().split(/\s+/).map(p=>{const[x,y]=p.split(',');return[+x+ox,+y+oy]});out.push({k:tag==='polygon'?'poly':'line',q,sw:+(at(a,'stroke-width')||0),st:st.slice()});continue}
    if(tag==='rect'){const x=+at(a,'x')+ox,y=+at(a,'y')+oy,w=+at(a,'width'),h=+at(a,'height');out.push({k:'poly',q:[[x,y],[x+w,y],[x+w,y+h],[x,y+h]],st:st.slice()});continue}
    if(tag==='ellipse')out.push({k:'e',x:+at(a,'cx')+ox,y:+at(a,'cy')+oy,r:+at(a,'rx'),st:st.slice()})}
  return{defs,out}}
