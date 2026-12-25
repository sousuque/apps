import {parseSVG,parsePath} from './svg.mjs';import {openTTF} from './ttf.mjs';import {Ras} from './ras.mjs';
export const H=160,PX=8,PAD=64; // 1 間 = 8px。五線の上に 8 間、下に 8 間
export const CLS='hb hh hw grace sharp flat nat dsharp dflat gClef gClef8 fClef cClef restW restH rest4 rest8 rest16 rest32 dot stacc repdot t0 t1 t2 t3 t4 t5 t6 t7 t8 t9 common cut f8u f8d f16u f16d f32u f32d tup3 tupN accent marc ten ferm trill dynp dynf dynm dyns'.split(' ');
const C=Object.fromEntries(CLS.map((k,i)=>[k,i]));
const CP={E0A4:'hb',E0A3:'hh',E0A2:'hw',E262:'sharp',E260:'flat',E261:'nat',E263:'dsharp',E264:'dflat',E050:'gClef',E052:'gClef8',E062:'fClef',E05C:'cClef',E07A:'gClef',E07B:'cClef',E07C:'fClef',E4E3:'restW',E4E4:'restH',E4E5:'rest4',E4E6:'rest8',E4E7:'rest16',E4E8:'rest32',E08A:'common',E08B:'cut',E240:'f8u',E241:'f8d',E242:'f16u',E243:'f16d',E244:'f32u',E245:'f32d',E4A0:'accent',E4A1:'accent',E4A2:'stacc',E4A3:'stacc',E4A4:'ten',E4A5:'ten',E4AC:'marc',E4AD:'marc',E4C0:'ferm',E4C1:'ferm',E566:'trill',E520:'dynp',E521:'dynm',E522:'dynf',E524:'dyns',E525:'dyns',E883:'tup3'};
for(let i=0;i<10;i++)CP['E08'+i]='t'+i;for(const i of[0,1,2,4,5,6,7,8,9])CP['E88'+i]='tupN';
const SEGOE={E262:0x266f,E260:0x266d,E261:0x266e,E050:0x1d11e,E062:0x1d122,E05C:0x1d121,E4E5:0x1d13d,E4E6:0x1d13e,E4E7:0x1d13f,E4E8:0x1d140,E08A:0x1d134,E08B:0x1d135,E520:0x1d18f,E521:0x1d190,E522:0x1d191,E4C0:0x1d110,E4C1:0x1d111,E566:0x1d196,E263:0x1d12a};
const F='C:/Windows/Fonts/',seg=openTTF(F+'seguisym.ttf');const DIG=['times.ttf','timesi.ttf','timesbi.ttf','timesbd.ttf','georgia.ttf','georgiai.ttf','pala.ttf','bookos.ttf'].map(f=>openTTF(F+f));const JP=['NotoSerifJP-VF.ttf','NotoSansJP-VF.ttf','yumin.ttf'].map(f=>openTTF(F+f));
const KANA='あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをんがぎぐげごだでどばびぶべぼーっゃゅょさくらはるのうみそらゆめこころ花春夢空海歌心山川月光風速く静かに強弱';
const bb=cs=>{let a=1e9,b=1e9,c=-1e9,d=-1e9;for(const p of cs)for(const[x,y]of p){if(x<a)a=x;if(y<b)b=y;if(x>c)c=x;if(y>d)d=y}return[a,b,c,d]};
const ell=(cx,cy,a,b,th,n=22)=>Array.from({length:n},(_,i)=>{const t=i/n*Math.PI*2,x=a*Math.cos(t),y=b*Math.sin(t);return[cx+x*Math.cos(th)+y*Math.sin(th),cy-x*Math.sin(th)+y*Math.cos(th)]});
/** 1 ページの SVG から、五線ごとの帯を作る */
export function makeStrips(svg,r,{maxW=880,raw=false}={}){
  const{defs,out}=parseSVG(svg);
  // 五線：staff の中で、横線が 5 本並ぶもの
  const rows=new Map();let U=90;
  for(const o of out)if(o.k==='p'&&o.st[o.st.length-1]==='staff'){const v=o.d.match(/-?[\d.]+/g).map(Number);if(v.length===4&&v[1]===v[3]){const y=v[1]+o.oy;o.staffLine=1;const q=rows.get(y)||[1e9,-1e9];q[0]=Math.min(q[0],v[0]+o.ox);q[1]=Math.max(q[1],v[2]+o.ox);rows.set(y,q)}}
  const ys=[...rows.keys()].sort((a,b)=>a-b),staves=[];if(ys.length>1)U=(ys[4]-ys[0])/4;for(let i=0;i+4<ys.length;i+=5)staves.push({y:ys[i],x0:rows.get(ys[i])[0],x1:rows.get(ys[i])[1]});
  // このページだけの、記号の形のくせ
  const useSeg=r.p(.33)?r.u(.35,1):0,oval=r.p(.45),gx={},wobX=r.u(.92,1.1),wobY=r.u(.95,1.06),dig=r.c(DIG),digTup=r.p(.6);
  const oA=r.u(.58,.68),oB=r.u(.4,.49),oT=r.u(.25,.65),hB=r.u(.15,.26),hA=r.u(.5,.58),hT=r.u(.4,.7);
  const glyph=id=>{if(gx[id])return gx[id];const cp=id.split('-')[0];if(cp==='text')return gx[id]={cs:defs[id]?parsePath(defs[id]).map(c=>c.map(([x,y])=>[x,-y])):[],text:1};
    let cs=defs[id]?parsePath(defs[id]).map(c=>c.map(([x,y])=>[x,-y])):[];if(!cs.length)return gx[id]={cs,cp};const b=bb(cs);
    const fit=(q,keepW)=>{const c=bb(q),sy=(b[3]-b[1])/(c[3]-c[1]),sx=keepW?(b[2]-b[0])/(c[2]-c[0]):sy,mx=(b[0]+b[2])/2,nx=(c[0]+c[2])/2;return q.map(p=>p.map(([x,y])=>[(x-nx)*sx+mx,(y-c[1])*sy+b[1]]))};
    if(oval&&(cp==='E0A4'||cp==='E0A3'||cp==='E0A2')){const cx=(b[0]+b[2])/2;if(cp==='E0A4')cs=[ell(cx,0,oA*250,oB*250,oT)];else if(cp==='E0A3')cs=[ell(cx,0,oA*250,oB*250,oT),ell(cx,0,hA*250,hB*250,hT).reverse()];else cs=[ell(cx,0,.84*250,oB*1.06*250,0),ell(cx,0,.44*250,.27*250,-r.u(.6,1.2)).reverse()];if(cp!=='E0A2'){const q=bb(cs),w=(b[2]-b[0])/(q[2]-q[0]);cs=cs.map(p=>p.map(([x,y])=>[(x-cx)*w+cx,y]))}}
    else if(useSeg&&SEGOE[cp]&&r.p(useSeg))cs=fit(seg.glyph(SEGOE[cp]).c);
    else if(digTup&&/^E88\d$/.test(cp))cs=fit(dig.glyph(48+ +cp[3]).c);
    const sx=wobX*r.u(.95,1.05),sy=wobY*r.u(.97,1.03),sh=/^E0A/.test(cp)?0:r.u(-.06,.06),mx=(b[0]+b[2])/2,flag=/^E24/.test(cp),my=(b[1]+b[3])/2;
    if(flag)cs=cs.map(p=>p.map(([x,y])=>[x*sx,y*sy]));else cs=cs.map(p=>p.map(([x,y])=>[(x-mx)*sx+(y-my)*sh+mx,(y-my)*sy+my]));
    return gx[id]={cs,cp}};
  // 図形を、ページ座標の多角形に直す
  const P=[],cent=[];const quad=(a,b,w)=>{const dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy)||1,nx=-dy/l*w/2,ny=dx/l*w/2;const n=Math.max(1,Math.ceil(l/(U*4))),u=[],v=[];for(let i=0;i<=n;i++){const t=i/n,x=a[0]+dx*t,y=a[1]+dy*t;u.push([x+nx,y+ny]);v.push([x-nx,y-ny])}return u.concat(v.reverse())};
  const slw=r.u(.75,1.5);
  for(const o of out){const st=o.st,last=st[st.length-1]||'',has=c=>st.includes(c);if(st.some(c=>c.includes('placeholder')))continue;
    if(o.k==='g'){const g=glyph(o.id);const cs=g.cs.map(c=>c.map(([x,y])=>[o.x+x*o.s,o.y+y*o.s]));if(!cs.length)continue;P.push({cs});if(g.cp){let k=has('barLine')?(g.cp==='E044'?'repdot':null):CP[g.cp];if(k){const b=bb(cs),std=o.s/.72*(U/180);
        if(/^h[bhw]$/.test(k)&&o.s<.72*U/180*.86)k='grace';else if(/^f(8|16|32)[ud]$/.test(k)&&o.s<.72*U/180*.86)k=null;else if(k==='stacc'&&!has('artic'))k='dot';
        if(k)cent.push([C[k],(b[0]+b[2])/2,(b[1]+b[3])/2])}}continue}
    if(o.k==='e'){const f=r.u(.92,1.12);P.push({cs:[ell(o.x,o.y,o.r*f,o.r*f,0,12)]});if(has('barLine'))cent.push([C.repdot,o.x,o.y]);else if(last==='dots')cent.push([C.dot,o.x,o.y]);continue}
    if(o.k==='poly'){P.push({cs:[o.q],seg:st.some(c=>c==='beam'||c==='fTrem'||c==='bTrem')&&!has('graceGrp')?1:-1});continue}
    if(o.k==='line'){for(let i=0;i+1<o.q.length;i++)P.push({cs:[quad(o.q[i],o.q[i+1],o.sw*slw)]});continue}
    if(o.k==='p'){const v=parsePath(o.d).map(c=>c.map(([x,y])=>[x+o.ox,y+o.oy]));if(o.staffLine){P.push({cs:[quad(v[0][0],v[0][1],o.sw)]});continue}
      if(/^(slur|tie)\b/.test(last)){P.push({cs:v,seg:3});const c=v[0];for(let i=0;i+1<c.length;i++)P.push({cs:[quad(c[i],c[i+1],o.sw*1.2)],seg:3});continue}
      if(last==='grpSym'&&v[0].length>4){P.push({cs:v});continue}
      const sg=last==='stem'?0:last==='barLine'?2:-1;
      for(const c of v)for(let i=0;i+1<c.length;i++){if(o.dash){const[a,b]=[c[i],c[i+1]],L=Math.hypot(b[0]-a[0],b[1]-a[1]),dl=+o.dash.split(/[ ,]/)[0]||60;for(let t=0;t<L;t+=dl*2){const u=t/L,w=Math.min(1,(t+dl)/L);P.push({cs:[quad([a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u],[a[0]+(b[0]-a[0])*w,a[1]+(b[1]-a[1])*w],o.sw)],seg:sg})}}else P.push({cs:[quad(c[i],c[i+1],o.sw)],seg:sg})}}}
  for(const p of P)p.b=bb(p.cs);
  if(raw)return{P,cent,staves,U};
  // 日本語の歌詞など、記号でない文字を足す
  const jp=r.p(.4)?r.c(JP):null;
  return staves.map(S=>{
    const k=PX/U*r.u(.965,1.035),kx=k*r.u(.94,1.06),y0=S.y+r.u(-.12,.12)*U,x0=S.x0-r.u(.5,4)*U,W=Math.min(maxW,Math.ceil((S.x1-x0)*kx+r.u(4,24)))&~7;
    const am=[r.u(0,.12),r.u(0,.08)],fr=[r.u(.004,.012),r.u(.015,.035)],ph=[r.u(0,7),r.u(0,7)],tilt=r.u(-.0025,.0025);
    const f=([x,y])=>{const X=(x-x0)*kx;return[X,(y-y0)*k+PAD+PX*(am[0]*Math.sin(X*fr[0]+ph[0])+am[1]*Math.sin(X*fr[1]+ph[1]))+tilt*(X-W/2)]};
    const R=new Ras(W,H),w2=W>>1,h2=H>>1,sg=new Float32Array(4*w2*h2);const xa=x0-U,xb=x0+W/kx+U,ya=y0-PAD/k-U,yb=y0+(H-PAD)/k+U;
    for(const p of P){const b=p.b;if(b[2]<xa||b[0]>xb||b[3]<ya||b[1]>yb)continue;const s=p.seg>=0?{add:(m,v)=>{sg[p.seg*w2*h2+m]+=v/4}}:null;R.fill(p.cs.map(c=>c.map(f)),s,{})}
    if(jp){const z=r.u(1.7,2.7)*PX,row=r.c([H-14,H-22,20]);let x=r.u(20,60);while(x<W-30){const g=jp.glyph(KANA.codePointAt(r.i(0,KANA.length-1)));R.fill(g.c.map(c=>c.map(([a,b])=>[x+a*z,row+b*z])));x+=z*(r.p(.3)?r.u(1.5,4):1.02)}}
    const C2=[];for(const[c,x,y]of cent){const[X,Y]=f([x,y]);if(X>=1&&X<W-1&&Y>=1&&Y<H-1)C2.push([c,X,Y])}
    const img=new Uint8Array(W*H);for(let i=0;i<img.length;i++)img[i]=Math.round(Math.min(1,R.o[i])*255);
    const m=new Uint8Array(w2*h2);for(let i=0;i<m.length;i++)for(let q=0;q<4;q++)if(sg[q*w2*h2+i]>(q===1?.45:.16))m[i]|=1<<q;
    return{W,img,seg:m,cent:C2}})}
