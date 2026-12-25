/* 見本の楽譜を紙に描いて、スキャンした画像のように少し傾けて汚す */
function demoPage(){
  const W=1500,H=1500,s=15,bars=['fs4 fs4 g4 a4;d1+a1','a4 g4 fs4 e4;a1+c1','d4 d4 e4 fs4;b1+f1','fs4. e8 e2;a2 a2','fs4 fs4 g4 a4;d1+a1','a4 g4 fs4 e4;a1+c1','d4 d4 e4 fs4;b2 g2','e4. d8 d2;a2 d2','e4 e4 fs4 d4;a1','e4 fs8 g8 fs4 d4;a2 d2','e4 fs8 g8 fs4 e4;a2 b2','d4 e4 a2;g2 a2','fs4 fs4 g4 a4;d1+a1','a4 g4 fs4 e4;a1+c1','d4 d4 e4 fs4;b2 g2','e4. d8 d2;a2 d2'];
  const doc={rows:2,parts:[{name:'ピアノ',rows:[0,1],prog:0}],sys:[],ms:[],slurs:[],tempo:100},ST='cdefgab';
  const f=y=>({xs:[110,1390],ys:[y,y],ss:[s,s],s,x0:110,x1:1390});
  for(let k=0;k<4;k++){const y=290+k*290;doc.sys.push({pg:0,x0:110,x1:1390,s,rows:[{f:f(y),clef:'G',key:2},{f:f(y+130),clef:'F',key:2}]});
    for(let b=0;b<4;b++){const hd=k?130:165,w=(1280-hd)/4,x0=110+hd+b*w,m={sys:k,x0,x1:x0+w,ev:[],clefs:[],bl:'',br:k===3&&b===3?'final':'',ts:!k&&!b?{n:4,d:4}:null,key:null,len:TQ*4,cap:TQ*4};
      /* 音の始まりごとに、長さに応じたすき間をあける */
      const T=new Set([0]);bars[k*4+b].split(';').forEach(t=>{let on=0;for(const q of t.split(' ')){const r=/(\d)(\.?)$/.exec(q);on+=baseDur(+r[1],r[2]?1:0);T.add(on)}});const O=[...T].sort((a,b)=>a-b),X=[0];for(let i=1;i<O.length;i++)X.push(X[i-1]+((O[i]-O[i-1])/TQ)**.55);const at=on=>X[O.indexOf(on)]/X[X.length-1];
      bars[k*4+b].split(';').forEach((t,row)=>{let on=0,g=0;const L=t.split(' ');for(const q of L){let d,dots=0;const h=[];for(const n of q.split('+')){const r=/^([a-g])s?(\d)(\.?)$/.exec(n);d=+r[2];dots=r[3]?1:0;const st=ST.indexOf(r[1])+(row?(r[1]==='c'?28:21):(r[1]<'c'?28:28))+(row&&'ab'.includes(r[1])?-7:0);h.push({p:st-CLEF[row?'F':'G'].b,a:null,t:0})}
          m.ev.push({id:newId(),row,x:x0+26+(w-38)*at(on),k:'n',d,dots,h,sd:0,bm:0,on,v:0});const e=m.ev[m.ev.length-1];if(d===8&&!/\./.test(L[L.indexOf(q)-1]||'')&&row===0){e.bm=1+g}on+=baseDur(d,dots)}
        const B=m.ev.filter(e=>e.bm&&e.row===row);if(B.length<2)for(const e of B)e.bm=0});doc.ms.push(m)}}
  const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d',{willReadFrequently:true});x.fillStyle='#f3efe6';x.fillRect(0,0,W,H);x.translate(W/2,H/2);x.rotate(.012);x.translate(-W/2,-H/2);x.fillStyle='#1c1a18';x.textAlign='center';x.font='44px "Times New Roman",serif';x.fillText('Ode to Joy',W/2,120);x.font='22px "Times New Roman",serif';x.textAlign='right';x.fillText('L. v. Beethoven',1390,175);
  doc.sys.forEach((_,i)=>drawFrame(x,doc,i,'#1c1a18'));doc.ms.forEach((_,i)=>drawBar(x,doc,i,()=>'#1c1a18'));
  const d=x.getImageData(0,0,W,H),g=toGray(d.data);let r=7;for(let i=0;i<g.length;i++){r=(r*1103515245+12345)&0x7fffffff;g[i]=clamp(g[i]+((r>>16)%17)-8-((i/W|0)/H*14),0,255)}
  return{g,W,H}}
