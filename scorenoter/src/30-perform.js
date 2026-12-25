/* =========================================================
   演奏データ：反復の展開、音の長さと強さ、MIDI の読み書き
   ========================================================= */
/* 反復・かっこ・ジャンプを展開した小節の順 */
function unroll(S){
  const M=S.measures,out=[],LIM=5000;let i=0,start=0,pass=1,after=null,jumped=false;
  while(i<M.length&&out.length<LIM){
    const m=M[i];if(m.rs&&start!==i){start=i;pass=1}
    const lastPass=after!=null;
    if(m.vo&&m.vo.length&&!(lastPass?isLastEnding(M,i):m.vo.includes(pass))){i++;continue}
    out.push(i);
    if(after==="fine"&&m.mark==="fine")break;
    if(after==="coda"&&m.mark==="tocoda"){const c=M.findIndex(x=>x.mark==="coda");if(c>=0){i=c;after="end";continue}}
    if(m.re&&!lastPass&&pass<m.re){pass++;i=start;continue}
    if(m.jump&&!jumped){jumped=true;const seg=m.jump.startsWith("ds")?Math.max(0,M.findIndex(x=>x.mark==="segno")):0;after=m.jump.endsWith("fine")?"fine":m.jump.endsWith("coda")?"coda":"end";i=seg;start=seg;pass=1;continue}
    const nx=M[i+1];if((m.re||m.vo)&&!(nx&&nx.vo)){start=i+1;pass=1}
    i++;
  }
  return out;
}
/* その小節の後ろに、別のかっこが続いていなければ最後のかっこ */
function isLastEnding(M,i){const k=JSON.stringify(M[i].vo);let j=i;while(M[j]&&M[j].vo&&JSON.stringify(M[j].vo)===k)j++;return!(M[j]&&M[j].vo)}

const DYN_LV={ppp:.2,pp:.3,p:.42,mp:.54,mf:.66,f:.8,ff:.92,fff:1};
/* パートごとの強さの折れ線（楽譜の位置 → 0〜1） */
function dynCurve(S,ix,pi){
  const pts=[];for(const k in ix.seq)if(+k.split(".")[0]===pi)for(const o of ix.seq[k])if(o.e.dy){const d=o.e.dy;pts.push({abs:o.abs,lv:d==="fp"?DYN_LV.p:DYN_LV[d],hit:d==="fp"||!DYN_LV[d]})}
  pts.sort((a,b)=>a.abs-b.abs);const base=pts.filter(p=>p.lv),ramps=[];
  const flat=abs=>{let v=.66;for(const p of base){if(p.abs>abs+1)break;v=p.lv}return v};
  for(const s of S.spans){if(!isHair(s))continue;const a=ix.map.get(s.a),b=ix.map.get(s.b);if(!a||!b||a.pi!==pi)continue;const end=b.abs+b.dur,from=flat(a.abs),nx=base.find(p=>p.abs>a.abs+1&&p.abs<=end+PPQ);
    ramps.push({a:a.abs,b:end,from,to:nx?nx.lv:clamp(from+(s.type==="cresc"?.2:-.2),.15,1),stop:nx?nx.abs:Infinity})}
  ramps.sort((x,y)=>x.a-y.a);
  return{at:abs=>{let v=flat(abs);for(const r of ramps){if(abs<r.a)break;if(abs<=r.b)v=r.from+(r.to-r.from)*(abs-r.a)/(r.b-r.a);else if(abs<r.stop&&!base.some(p=>p.abs>r.a+1&&p.abs<=abs+1))v=r.to}return v},hits:new Set(pts.filter(p=>p.hit).map(p=>p.abs))};
}
/* ---------- 音のふくらみ（チョーキング・スライド・ビブラート） ----------
   b = [[音の頭からの位置, 半音の数], …]。あいだはまっすぐ動く */
const bendAt=(b,t)=>{if(!b)return 0;let i=0;while(i<b.length&&b[i][0]<=t)i++;if(!i)return b[0][1];if(i>=b.length)return b[b.length-1][1];const[x,u]=b[i-1],[y,v]=b[i];return u+(v-u)*(t-x)/(y-x||1)};
/* トレモロの 1 打の長さ。d は書いてある音価、k は線の数 */
const FLAGS=d=>d>4?Math.log2(d)-2:0,tremStep=(d,k)=>WHOLE/Math.min(256,4*2**(FLAGS(d)+k));
/* グリッサンドの鳴らし方：run は間の音を順に（鍵盤は白鍵、ハープは調の音、ほかは半音ずつ）、それ以外はなめらかに */
function glissRun(I,key,a,b){const g=I.group;if((g==="弦"||g==="声"||I.id==="trombone"||I.id==="timpani"||TABS[I.id])&&Math.abs(b-a)<=12)return null;const white=g==="鍵盤"||g==="音高のある打楽器"&&I.id!=="timpani",k=white?0:key,in7=m=>[0,1,2,3,4,5,6].some(s=>mod(SEMI[s]+keyAlter(s,k)-m,12)===0),L=[];for(let m=a+Math.sign(b-a);m!==b&&a!==b;m+=Math.sign(b-a))if(!(white||I.id==="harp")||in7(m))L.push(m);return L}
/* 演奏データ。notes の t・dur は展開後の位置（PPQ）。bars は展開後の小節 */
function perform(S){
  const ix=buildIndex(S),at=ix.at,order=unroll(S),notes=[],bars=[],segs=[];let T=0,sec=0;
  const slur=new Set();for(const s of S.spans)if(s.type==="slur"){const a=ix.map.get(s.a),b=ix.map.get(s.b);/* 読み込んだ楽譜では、別の声部で終わるスラーもある */if(a&&b)for(let i=a.i,q=ix.seq[a.k];i<q.length&&q[i].abs<b.abs-1;i++)slur.add(q[i].e.id)}
  /* 隣の音符へつなぐ線（グリッサンドなど）と、パームミュート・レットリングの範囲 */
  const join=new Map(),hopTo=new Map(),zones=[];for(const s of S.spans){const f=SPAN_FAM[s.type],a=ix.map.get(s.a),b=ix.map.get(s.b);if(!a||!b)continue;if(f==="join"){join.set(s.a,{type:s.type,b:b.e});if(s.type!=="gliss")hopTo.set(s.b,s.type)}else if(f==="pm"||f==="ring")zones.push({f,pi:a.pi,si:a.si,a:a.abs,b:b.abs+b.dur})}
  const zone=(f,pi,si,abs)=>zones.length?zones.find(z=>z.f===f&&z.pi===pi&&z.si===si&&abs>=z.a-1&&abs<z.b-1):null;
  const curves=S.parts.map((_,pi)=>dynCurve(S,ix,pi)),open={};
  /* 時間：小節のテンポと、フェルマータの伸び */
  const ferm=S.measures.map(()=>[]);for(const o of ix.map.values())if(o.e.ar&&o.e.ar.includes("fermata")){const L=ferm[o.mi];if(!L.some(f=>o.t<f.t+f.dur&&f.t<o.t+o.dur))L.push({t:o.t,dur:o.dur})}
  ferm.forEach(L=>L.sort((a,b)=>a.t-b.t));
  /* だんだん遅く・速く：範囲の終わりで to 倍の速さになり、過ぎると元に戻る */
  const ramps=S.spans.filter(s=>SPAN_FAM[s.type]==="tempo").map(s=>{const a=ix.map.get(s.a),b=ix.map.get(s.b);return a&&b&&{a:a.abs,b:b.abs+b.dur,to:s.to||1}}).filter(Boolean),RS=PPQ/4;
  const seg=(tick,spt)=>{const p=segs[segs.length-1];if(p){sec=p.sec+(tick-p.tick)*p.spt;if(p.tick===tick){p.spt=spt;return}if(Math.abs(p.spt-spt)<1e-12)return}segs.push({tick,sec:p?sec:0,spt})};
  order.forEach((mi,k)=>{
    const A=at[mi],tps=S.measures[mi].tps||[],spOf=x=>60/x.bpm/durTicks(x.d,x.dots),spt0=spOf(A.tempo),sptAt=t=>{let r=spt0;for(const x of tps)if(x.t<=t+1e-6)r=spOf(x);return r};bars.push({mi,t:T,cap:A.cap,ts:A.ts,key:A.key,num:A.num});
    const cut=new Set([0]);for(const x of tps)cut.add(x.t);for(const f of ferm[mi]){cut.add(f.t);cut.add(f.t+f.dur)}for(const r of ramps){const a=Math.max(0,r.a-A.abs),b=Math.min(A.cap,r.b-A.abs);if(b<=a)continue;for(let t=a;t<b-1;t+=RS)cut.add(t);cut.add(b)}
    for(const t of[...cut].filter(t=>t<A.cap-1e-6).sort((a,b)=>a-b)){let k=ferm[mi].some(f=>t>=f.t-1e-6&&t<f.t+f.dur-1e-6)?1.8:1;for(const r of ramps){const q=A.abs+t;if(q>=r.a-1e-6&&q<r.b-1)k/=1+(r.to-1)*clamp((q+RS/2-r.a)/(r.b-r.a),0,1)}seg(T+t,sptAt(t)*k)}
    S.parts.forEach((p,pi)=>S.measures[mi].st[p.id].forEach((c,si)=>c.v.forEach((L,vi)=>{
      if(!L)return;let t=0;const key=pi+"."+si+"."+vi;
      for(let ei=0;ei<L.length;ei++){const e=L[ei],dur=evTicks(e,A.cap),was=open[key]||new Map(),now=new Map();
        if(e.tp&&trPair(L,ei)){/* 2 つの音符を交互に鳴らすトレモロ */const z=L[ei+1],C=curves[pi],step=tremStep(e.d/2,e.tr)*evTicks(e,A.cap)/nomTicks(e),n=Math.max(2,Math.round(dur*2/step)),u=dur*2/n;
          for(let i=0;i<n;i++){const x=i%2?z:e,v=clamp(C.at(A.abs+t+i*u)*(i?.92:1),.08,1);for(const q of x.n)notes.push({pi,si,vi,m:noteMidi(p,q),t:T+t+i*u,raw:u,gate:.98,v,ids:[x.id]})}
          open[key]=now;t+=dur*2;ei++;continue}
        if(e.n){const ar=e.ar||[],C=curves[pi],abs=A.abs+t;let v=C.at(abs)+(ar.includes("accent")?.12:0)+(ar.includes("marcato")?.16:0)+(C.hits.has(abs)?.2:0);
          const gate=ar.includes("stiss")?.3:ar.includes("stacc")?.5:ar.includes("tenuto")||slur.has(e.id)?1:ar.includes("marcato")?.8:.94;
          /* 前打音：短いものは拍の頭に素早く、長いもの（斜線なしの 1 音）は半分の長さをもらう */
          const G=e.gr&&!e.n.some(n=>was.has(noteMidi(p,n)))?e.gr:[],u=G.length?!e.gs&&G.length===1?dur/2:Math.min(PPQ/8,dur*.5/G.length):0,gd=u*G.length;G.forEach((g,i)=>notes.push({pi,si,vi,m:noteMidi(p,g),t:T+t+i*u,raw:u,gate:1,v:clamp(v*.92,.08,1),ids:[e.id]}));
          e.n.forEach((n,ni)=>{const m=noteMidi(p,n),o=was.get(m);let q=o;if(o){o.raw+=dur;o.gate=gate;o.ids.push(e.id)}else{q={pi,si,vi,m,t:T+t+gd+(ar.includes("arpeggio")?ni*PPQ/16:0),raw:dur-gd,gate,v:clamp(v,.08,1),ids:[e.id]};const orn=ar.find(a=>["trill","prall","mordent","turn","iturn"].includes(a));if(e.tr)q.trem=tremStep(e.d,e.tr)*(e.tu?dur/nomTicks(e):1);else if(orn&&!isDrum(p))q.orn={k:orn,up:midiOf({p:n.p+1,a:keyAlter(n.p+1,A.key)}),dn:midiOf({p:n.p-1,a:keyAlter(n.p-1,A.key)})};notes.push(q)}
            if(!isDrum(p)){if(n.bd)q.bd=n.bd;if(ar.includes("vib"))q.vib=1;if(n.x&&!o)q.dead=1;const J=join.get(e.id);if(J&&!n.t){const to=J.b.n[Math.min(ni,J.b.n.length-1)],end=noteMidi(p,to);if(J.type==="hop")q.gate=1;else if(end!==m)q.gl={to:end,slide:J.type==="slide",run:J.type==="slide"?null:glissRun(INST[p.inst],A.key,m,end)}}
              if(!o&&hopTo.has(e.id))q.v*=.78;if(!o&&zone("pm",pi,si,abs)){q.gate=Math.min(q.gate,.4);q.v*=.9}const Z=zone("ring",pi,si,abs);if(Z)q.ring=T+Z.b-A.abs}
            if(n.t)now.set(m,q)})}
        open[key]=now;t+=dur}
    })));T+=A.cap});
  const out=[];for(const q of notes){const dur=Math.max(60,q.raw*q.gate),b={pi:q.pi,v:q.v,ids:q.ids,id:q.ids[0]};if(q.ring)b.ring=q.ring;
    if(q.trem){const n=Math.max(1,Math.round(q.raw/q.trem)),w=q.raw/n;for(let i=0;i<n;i++)out.push({...b,m:q.m,t:q.t+i*w,dur:Math.max(30,w*Math.min(.95,q.gate)),v:i?q.v*.92:q.v});continue}
    if(q.dead){out.push({...b,m:q.m,t:q.t,dur:Math.min(dur,PPQ/8),v:q.v*.8,x:1});continue}
    if(q.gl&&q.gl.run){const R=q.gl.run,u=Math.min(PPQ/8,q.raw*.6/Math.max(1,R.length)),head=q.raw-u*R.length;out.push({...b,m:q.m,t:q.t,dur:head*.98});R.forEach((m,i)=>out.push({...b,m,t:q.t+head+i*u,dur:u*.98,v:q.v*.85}));continue}
    if(q.gl||q.bd||q.vib){const B=[],full=q.gl?q.raw:dur;if(q.bd){const{a,r,p}=q.bd,up=Math.min(q.raw*.3,PPQ/2);B.push([0,p?a:0]);if(!p)B.push([up*.25,0],[up,a]);if(r)B.push([q.raw*.55,a],[q.raw*.75,0])}
      if(q.vib){/* 1 秒に 5.5 回、上下 0.3 半音 */const spt=segFind(segs,"tick",q.t).spt,w=1/5.5/4/spt,z=B.length?B[B.length-1]:null,base=z?z[1]:0;let t=Math.max(z?z[0]:0,q.raw*.2);if(!z)B.push([0,0]);B.push([t,base]);for(let i=1;t+w<full&&i<400;i++){t+=w;B.push([t,base+[0,.3,0,-.3][i%4]])}}
      if(q.gl){const z=B.length?B[B.length-1][1]:0,t=Math.max(B.length?B[B.length-1][0]:0,q.raw*(q.gl.slide?.65:.35));if(!B.length)B.push([0,0]);B.push([t,z],[q.raw,q.gl.to-q.m])}
      out.push({...b,m:q.m,t:q.t,dur:full,b:B});continue}
    if(!q.orn){out.push({...b,m:q.m,t:q.t,dur});continue}
    const u=PPQ/8,{k,up,dn}=q.orn;let L=k==="trill"?Array.from({length:Math.max(2,Math.floor(q.raw/u))},(_,i)=>i%2?up:q.m):k==="prall"?[q.m,up,q.m]:k==="mordent"?[q.m,dn,q.m]:k==="iturn"?[dn,q.m,up,q.m]:[up,q.m,dn,q.m];
    const w=Math.min(u,q.raw/(L.length+1));L.forEach((m,i)=>{const last=i===L.length-1;out.push({...b,m,t:q.t+i*w,dur:last?Math.max(w,dur-i*w):w*.98,v:i?q.v*.85:q.v})})}
  out.sort((a,b)=>a.t-b.t);
  /* ペダル：踏んでいる間に離した音は、離すまで（同じ高さがもう一度鳴るまで）響かせる */
  const peds=[];for(const s of S.spans)if(s.type==="ped"){const a=ix.map.get(s.a),b=ix.map.get(s.b);if(!a||!b)continue;let cur=null;for(const r of bars){const u=Math.max(0,a.abs-at[r.mi].abs),v=Math.min(r.cap,b.abs+b.dur-at[r.mi].abs);if(v<=u){cur=null;continue}if(cur&&u===0&&Math.abs(cur.b-r.t)<1&&at[r.mi].abs>a.abs)cur.b=r.t+v;else peds.push(cur={pi:a.pi,a:r.t+u,b:r.t+v})}}
  if(peds.length||zones.length){const nx=new Map();for(let i=out.length-1;i>=0;i--){const n=out[i],k=n.pi+"/"+n.m,z=nx.get(k)??Infinity;if(n.ring){const e=Math.min(n.ring,z);if(e>n.t+n.dur)n.dur=e-n.t;delete n.ring}const q=peds.find(q=>q.pi===n.pi&&n.t+n.dur>q.a&&n.t+n.dur<q.b&&n.t<q.b);if(q){const e=Math.min(q.b,z);if(e>n.t+n.dur)n.sus=e}nx.set(k,n.t)}}
  const last=segs[segs.length-1]||{tick:0,sec:0,spt:1};
  return{notes:out,bars,segs,peds,ticks:T,secs:last.sec+(T-last.tick)*last.spt};
}
const segFind=(L,k,v)=>{let a=0,b=L.length-1;while(a<b){const m=(a+b+1)>>1;if(L[m][k]<=v+1e-9)a=m;else b=m-1}return L[a]};
const tickToSec=(P,t)=>{const s=segFind(P.segs,"tick",t);return s.sec+(t-s.tick)*s.spt},secToTick=(P,x)=>{const s=segFind(P.segs,"sec",x);return s.tick+(x-s.sec)/s.spt};
/* 音が止まる位置（ペダルの響きを含む） */
const noteEnd=n=>Math.max(n.t+n.dur,n.sus||0);
/* 展開後の位置 → 楽譜の位置 */
const barAt=(P,t)=>segFind(P.bars,"t",t);

/* ---------- MIDI ファイル ---------- */
function writeMidi(S){
  const P=perform(S),K=PPQ/480,enc=new TextEncoder(),tracks=[];
  const vlq=n=>{const b=[n&127];while(n>>=7)b.unshift(n&127|128);return b},meta=(t,d)=>[255,t,...vlq(d.length),...d];
  const track=evs=>{evs.sort((a,b)=>a.t-b.t||a.o-b.o);const b=[];let p=0;for(const e of evs){const t=Math.round(e.t/K);b.push(...vlq(Math.max(0,t-p)),...e.d);p=Math.max(p,t)}b.push(0,255,47,0);tracks.push(b)};
  const c=[{t:0,o:0,d:meta(3,enc.encode(S.title||"ScoreNoter"))}];let ts="",key=null;
  for(const b of P.bars){const k=b.ts.n+"/"+b.ts.d+"/"+b.cap;if(k!==ts){ts=k;const n=b.cap/(WHOLE/b.ts.d);c.push({t:b.t,o:1,d:meta(88,[Number.isInteger(n)?n:b.ts.n,Math.log2(b.ts.d),24,8])})}if(b.key!==key){key=b.key;c.push({t:b.t,o:2,d:meta(89,[key&255,0])})}}
  for(const s of P.segs){const u=Math.min(16777215,Math.round(s.spt*PPQ*1e6));c.push({t:s.tick,o:3,d:meta(81,[u>>16&255,u>>8&255,u&255])})}
  track(c);
  S.parts.forEach((p,pi)=>{const ch=isDrum(p)?9:pi%15<9?pi%15:pi%15+1,e=[{t:0,o:0,d:meta(3,enc.encode(p.name))},{t:0,o:1,d:[192|ch,INST[p.inst].prog]},{t:0,o:1,d:[176|ch,7,Math.round(clamp(p.vol,0,1)*127)]},...(p.pan?[{t:0,o:1,d:[176|ch,10,clamp(Math.round(64+p.pan*63),0,127)]}]:[])];
    for(const q of P.peds)if(q.pi===pi)e.push({t:q.a,o:2,d:[176|ch,64,127]},{t:q.b,o:1,d:[176|ch,64,0]});
    /* 音の高さを動かす奏法は、ピッチベンド（幅は上下 12 半音）で書く。チャンネル全体にかかるので、一緒に鳴る音も動く */
    const N=P.notes.filter(n=>n.pi===pi&&n.m>=0&&n.m<128),pb=v=>{const x=clamp(Math.round(8192+v/12*8192),0,16383);return[224|ch,x&127,x>>7]};if(N.some(n=>n.b)){for(const[c,v]of[[101,0],[100,0],[6,12],[38,0]])e.push({t:0,o:1,d:[176|ch,c,v]});let off=true;
      for(const n of N){if(!n.b){if(!off)e.push({t:n.t,o:2.5,d:pb(0)});off=true;continue}let last=null;const put=(t,v)=>{const d=pb(v),k=d.join();if(k!==last){last=k;e.push({t:n.t+t,o:2.5,d})}};put(0,bendAt(n.b,0));for(let i=1;i<n.b.length;i++){const[x,u]=n.b[i-1],[y,v]=n.b[i],c=u===v?1:Math.max(1,Math.min(Math.ceil(Math.abs(v-u)/.1),Math.ceil((y-x)/(K*5))));for(let j=1;j<=c;j++)put(x+(y-x)*j/c,u+(v-u)*j/c)}off=bendAt(n.b,Infinity)===0}}
    for(const n of N){e.push({t:n.t,o:3,d:[144|ch,n.m,clamp(Math.round(n.v*112)+8,1,127)]});e.push({t:n.t+n.dur,o:2,d:[128|ch,n.m,0]})}track(e)});
  const u32=n=>[n>>>24,n>>16&255,n>>8&255,n&255],out=[77,84,104,100,0,0,0,6,0,1,0,tracks.length,1,224];for(const t of tracks){out.push(77,84,114,107,...u32(t.length));for(const x of t)out.push(x)}
  return new Uint8Array(out);
}
function parseMidi(buf){
  const d=new Uint8Array(buf),dv=new DataView(d.buffer,d.byteOffset,d.byteLength),bad=()=>{throw new Error("midi")};if(d.length<14||dv.getUint32(0)!==0x4d546864)bad();
  const nt=dv.getUint16(10),div=dv.getUint16(12);if(div&0x8000||!div)bad();let p=8+dv.getUint32(4);const k=PPQ/div,R={tempo:[],ts:[],key:[],tracks:[]};
  const dec=b=>{try{return new TextDecoder("utf-8",{fatal:true}).decode(b)}catch(e){try{return new TextDecoder("shift_jis").decode(b)}catch(x){return""}}};
  for(let i=0;i<nt&&p+8<=d.length;i++){const len=dv.getUint32(p+4),end=Math.min(d.length,p+8+len),isT=dv.getUint32(p)===0x4d54726b;p+=8;if(!isT){p=end;i--;continue}
    let t=0,st=0;const T={name:"",ch:{}},on={},prog={},vl=()=>{let v=0,b;do{b=d[p++];v=v*128+(b&127)}while(b&128&&p<end);return v};
    while(p<end){t+=vl();let s=d[p];if(s&128){p++;if(s<240)st=s}else s=st;
      if(s===255){const ty=d[p++],l=vl(),b=d.subarray(p,p+l);p+=l;const x=t*k;if(ty===3&&!T.name)T.name=dec(b).replace(/\0/g,"").trim();else if(ty===81&&l>=3)R.tempo.push({t:x,bpm:6e7/((b[0]<<16)+(b[1]<<8)+b[2])});else if(ty===88&&l>=2)R.ts.push({t:x,n:b[0],d:2**b[1]});else if(ty===89&&l>=1)R.key.push({t:x,k:b[0]<<24>>24});continue}
      if(s===240||s===247){p+=vl();continue}
      const h=s>>4,c=s&15;if(h<8){p=end;break}const a=d[p++],v=h===12||h===13?0:d[p++];
      if(h===12)prog[c]=a;else if(h===9&&v){(on[c+"."+a]=on[c+"."+a]||[]).push({t:t*k,v})}else if(h===8||h===9){const q=on[c+"."+a];if(q&&q.length){const o=q.shift();(T.ch[c]=T.ch[c]||[]).push({m:a,t:o.t,e:t*k,v:o.v})}}}
    for(const c in T.ch)R.tracks.push({name:T.name,ch:+c,prog:prog[c]||0,notes:T.ch[c].sort((a,b)=>a.t-b.t)});p=end}
  for(const x of["tempo","ts","key"])R[x].sort((a,b)=>a.t-b.t);return R;
}
function instOfProg(p){
  const e=Object.values(INST).find(i=>i.prog===p&&!["celesta"].includes(i.id));if(e)return e.id;
  return p<4?"piano":p<6?"epiano":p<8?"harpsi":p<9?"celesta":p<16?"glock":p<21?"organ":p<24?"accordion":p<26?"guitar":p<32?"eguitar":p<40?"ebass":p<46?"violin":p<52?"violin":p<56?"voice":p<64?"trumpet":p<72?"asax":p<80?"flute":"piano";
}
function guessKey(ns){const h=Array(12).fill(0);for(const n of ns)h[n.m%12]+=n.e-n.t;let best=0,bs=-1;for(const k of[0,1,-1,2,-2,3,-3,4,-4,5,-5,6]){let s=0;for(let i=0;i<7;i++)s+=h[mod(SEMI[i]+keyAlter(i,k),12)];if(s>bs*1.0001){bs=s;best=k}}return best}
/* 端数のない長さ len の音を、書ける長さに分けて置く。絶対位置 */
function putLong(S,at,pi,si,vi,abs,len,ev){
  const sh=[];let L=len,mm=measureAt(at,abs),p=abs;
  while(L>0&&mm<at.length){const room=Math.min(L,at[mm].abs+at[mm].cap-p),q=splitLen(room);if(!q.length)break;const t0=p-at[mm].abs;(t0%PPQ&&q.length>1?q.reverse():q).forEach(s=>{sh.push({mi:mm,t:p-at[mm].abs,s});p+=s.t});L-=room;mm++}
  let id=null;sh.forEach((x,i)=>{const e=i?{n:clone(ev.n)}:clone(ev);if(e.n)e.n.forEach(n=>{if(i<sh.length-1)n.t=1});else e.r=1;e.d=x.s.d;if(x.s.dots)e.dots=x.s.dots;const r=putEvent(S,{mi:x.mi,pi,si,vi,t:x.t},e,{flat:true,grow:false});id=id||r.id});return id;
}
/* MIDI → 楽譜。戻り値：{S, skipped（読まなかった打楽器の音の数）} */
function midiToScore(buf,name){
  const R=parseMidi(buf);let skipped=0;const dr=[];let trk=R.tracks.filter(t=>{if(t.ch===9){/* 打楽器は 1 つのドラム譜にまとめる。長さは 1 拍までにし、次の音で切る */for(const n of t.notes)if(drumFromMidi(n.m))dr.push({...n,e:n.t+PPQ});else skipped++;return false}return t.notes.length});if(!trk.length&&!dr.length)throw new Error("empty");
  /* 同じピアノの右手と左手を 1 つの大譜表にする */
  const avg=t=>t.notes.reduce((a,n)=>a+n.m,0)/t.notes.length,keys=t=>INST[instOfProg(t.prog)].clefs.length===2,P=[];
  for(let i=0;i<trk.length;i++){const a=trk[i],b=trk[i+1];if(b&&keys(a)&&instOfProg(a.prog)===instOfProg(b.prog)&&avg(a)>avg(b)+5){P.push({...a,staves:[a.notes,b.notes]});i++}
    else if(keys(a))P.push({...a,staves:[a.notes.filter(n=>n.m>=60),a.notes.filter(n=>n.m<60)]});else P.push({...a,staves:[a.notes]})}
  if(dr.length)P.push({drum:1,name:"",staves:[dr.sort((a,b)=>a.t-b.t)]});
  return{S:notesToScore(R,P.map(p=>({inst:p.drum?"drums":instOfProg(p.prog),name:p.name.length<24&&trk.length>1?p.name:"",staves:p.staves})),name),skipped};
}
/* 四分音符の BPM を、拍子に合う書き方にする。old は、整数に丸めていた前の決まり */
const tempoOf=(q,ts,old)=>{const c=isCompound(ts)&&ts.d===8,v=c?q*2/3:q;return{bpm:clamp(old?Math.round(v):+v.toFixed(3),10,400),d:4,dots:c?1:0,txt:""}};
/* 音の並び → 楽譜。拍ごとに 16 分か 3 連符の 8 分に寄せ、1 段を 1 声部にまとめる。P = [{inst, name, staves:[音の並び]}]、len は曲の長さ（音の終わりより長いとき） */
function notesToScore(R,P,name,len=0){
  const all=P.flatMap(p=>p.staves.flat()),end=all.reduce((a,n)=>Math.max(a,n.e),len),tsAt=t=>{let r={n:4,d:4};for(const x of R.ts)if(x.t<=t+1&&DURS.includes(x.d)&&x.d>1&&x.n>0&&x.n<17)r={n:x.n,d:x.d};return r};
  const keyAt=t=>{let r=null;for(const x of R.key)if(x.t<=t+1&&Math.abs(x.k)<8)r=x.k;return r==null?gk:r},gk=guessKey(P.filter(p=>p.inst!=="drums").flatMap(p=>p.staves.flat()));
  const S=newScore({insts:P.map(p=>p.inst),bars:1});S.title=name||"";S.measures=[];
  P.forEach((p,i)=>{if(p.name)S.parts[i].name=p.name});
  let T=0,pt="",pk=null,pb=0;while(T<end-1||!S.measures.length){const ts=tsAt(T),cap=WHOLE*ts.n/ts.d,m=emptyMeasure(S);if(ts.n+"/"+ts.d!==pt){pt=ts.n+"/"+ts.d;m.ts=ts}const k=keyAt(T);if(k!==pk){pk=k;m.key=k}
    let b=null;for(const x of R.tempo)if(x.t<=T+1)b=x;if(!b)b=R.tempo.find(x=>x.t<T+cap);let q=+(b?b.bpm:120).toFixed(2);if(S.measures.length===0||Math.abs(q-pb)>=3){pb=q;m.tempo=tempoOf(q,ts)}
    /* 小節の途中のテンポ。1 小節に 2 つまでなら、その位置に付ける（それより細かいものは、だんだん変わる演奏とみなして小節の頭だけにする） */
    const mid=R.tempo.filter(x=>x.t>T+GRID/2&&x.t<T+cap-GRID/2);if(mid.length<3)for(const x of mid){q=+x.bpm.toFixed(2);if(Math.abs(q-pb)<3)continue;pb=q;(m.tps=(m.tps||[]).filter(z=>z.t!==Math.round((x.t-T)/GRID)*GRID)).push({t:Math.round((x.t-T)/GRID)*GRID,...tempoOf(q,ts)})}
    S.measures.push(m);T+=cap;if(S.measures.length>2000)break}
  S.measures[S.measures.length-1].bl="final";const at=attrs(S),lim=total(at),G=WHOLE/16,TR=PPQ/3;
  P.forEach((p,pi)=>p.staves.forEach((ns,si)=>{
    if(!ns.length)return;
    /* 拍ごとに、16 分と 3 連符のどちらに近いかを決める */
    const beats=new Map();for(const n of ns){const b=Math.floor((n.t+G/2)/PPQ),o=beats.get(b)||{a:0,b:0};const x=n.t-b*PPQ,near=(v,g)=>Math.abs(v-Math.round(v/g)*g);o.a+=near(x,G);o.b+=near(x,TR);beats.set(b,o)}
    const tri=b=>{const o=beats.get(b);if(!o||o.b>=o.a*.6||o.a<60)return false;const mm=measureAt(at,b*PPQ),t=b*PPQ-at[mm].abs;return t>=0&&t%PPQ===0&&t+PPQ<=at[mm].cap&&!isCompound(at[mm].ts)};
    const by=new Map();for(const n of ns){const b=Math.floor((n.t+G/2)/PPQ),q=tri(b)?b*PPQ+Math.min(2,Math.round((n.t-b*PPQ)/TR))*TR:Math.round(n.t/G)*G;if(q>=lim)continue;const L=by.get(q)||[];if(!L.some(x=>x.m===n.m))L.push(n);by.set(q,L)}
    const on=[...by.keys()].sort((a,b)=>a-b),done=new Set();
    const chord=(L,q)=>p.inst==="drums"?{n:L.map(n=>drumFromMidi(n.m)).filter(Boolean).sort((a,b)=>a.p-b.p||a.a-b.a).filter((n,i,A)=>!i||n.p!==A[i-1].p||n.a!==A[i-1].a)}:({n:L.map(n=>spell(n.m,at[measureAt(at,q)].key)).sort((a,b)=>a.p-b.p||a.a-b.a)});
    on.forEach((q,i)=>{const b=Math.floor(q/PPQ+1e-6);if(tri(b)){if(done.has(b))return;done.add(b);const tu={i:0,n:3,m:2,d:8},ev=[0,1,2].map(k=>{const L=by.get(b*PPQ+k*TR);return L?{d:8,tu,...chord(L,q)}:{d:8,tu,r:1}});putTuplet(S,pi,si,0,b*PPQ,ev);return}
      const L=by.get(q),len=Math.max(...L.map(n=>n.e-n.t));let stop=on[i+1]!=null?on[i+1]:lim;const nb=Math.floor(stop/PPQ+1e-6);if(stop<lim&&tri(nb))stop=nb*PPQ;stop=Math.floor(stop/G)*G;
      let e=q+Math.max(G,Math.ceil(len/G-.35)*G);const up=Math.ceil((q+len)/PPQ-1e-6)*PPQ;if(len/(up-q)>.88)e=up;if(stop-e<=G&&stop>q)e=stop;e=Math.min(e,stop);if(e>q)putLong(S,at,pi,si,0,q,e-q,chord(L,q))})}));
  S.nid+=1;return S;
}
