/* 読み取った段をつないで、1 つの楽譜（doc）にする */
const DOC_V=1;
/** 段ごとの五線の数がちがうとき、どの行にあたるかを音部記号の並びから決める */
function mapRows(n,clefs,rows,typ){if(n===rows)return clefs.map((_,i)=>i);if(n>rows)return clefs.map((_,i)=>Math.min(i,rows-1));
  const D=Array.from({length:n+1},()=>new Array(rows+1).fill(-1e9)),B=[];for(let j=0;j<=rows;j++)D[0][j]=0;for(let i=1;i<=n;i++){B[i]=[];for(let j=1;j<=rows;j++){const m=D[i-1][j-1]+(clefs[i-1]===typ[j-1]?2:clefs[i-1]?0:1);if(m>=D[i][j-1]){D[i][j]=m;B[i][j]=1}else{D[i][j]=D[i][j-1];B[i][j]=0}}}
  const R=[];let i=n,j=rows;while(i>0){if(B[i][j]){R[--i]=j-1;j--}else j--}return R}

const evOut=(e,row)=>({id:newId(),row,x:e.x,k:e.k,d:e.d,dots:e.dots||0,h:e.h.map(h=>({p:h.pr,a:null,t:0,q:+h.p.toFixed(2),o:h})),sd:e.sd,...(e.k==='r'?{y0:Math.round(posOf(e.y)+(e.d===1?.5:e.d===2?-.5:0))}:{}),bm:e.bm||0,g:e.g?1:0,oc:e.oc||0,ar:e.ar||null,p:e.p,dp:e.dp,lone:e.lone||0,fp:e.fl?+e.fl.p.toFixed(2):null,src:e});

function buildDoc(pages){
  const all=[];pages.forEach((p,pi)=>p.systems.forEach(s=>all.push({pi,s})));
  const doc={v:DOC_V,title:'',composer:'',tempo:100,rows:0,parts:[],sys:[],ms:[]};if(!all.length)return doc;
  const cnt={};for(const{s}of all)cnt[s.n]=(cnt[s.n]||0)+1;const rows=Math.max(...all.map(a=>a.s.n));doc.rows=rows;
  const typ=Array.from({length:rows},(_,r)=>{const c={};for(const{s}of all)if(s.n===rows&&s.head[r].clef)c[s.head[r].clef]=(c[s.head[r].clef]||0)+1;return Object.keys(c).sort((a,b)=>c[b]-c[a])[0]||(rows===2&&r===1?'F':'G')});
  /* ト音記号の下の小さな 8 は見落としやすいので、同じ行の 3 割以上で見えたら、その行はすべて 8 付きとみなす */
  {const M=all.map(({s})=>mapRows(s.n,s.head.map(h=>h.clef),rows,typ));for(let r=0;r<rows;r++){const L=[];all.forEach(({s},k)=>s.head.forEach((h,i)=>{if(M[k][i]===r&&(h.clef==='G'||h.clef==='G8'))L.push(h)}));const n=L.filter(h=>h.clef==='G8').length;if(n)for(const h of L)h.clef=n>=L.length*.3?'G8':'G'}}
  /* 調号は、段ごとの読みと、段から段への続き具合を合わせて決める */
  let prevClef=typ.slice();const raw=[],maps=all.map(({s})=>mapRows(s.n,s.head.map(h=>h.clef),rows,typ)),score=all.map(({s},k)=>{const T={};s.head.forEach((h,i)=>{const c=h.clef||prevClef[maps[k][i]]||typ[maps[k][i]];h.c=c;const r=keyFrom(h.keyL,c);h.k=r;T[r.k]=(T[r.k]||0)+Math.max(.8,r.score);prevClef[maps[k][i]]=c});return T}),keys=[];
  {const K=[...Array(15)].map((_,i)=>i-7),B=[];let P=K.map(k=>score[0][k]||0);for(let i=1;i<all.length;i++){const ends=new Set();const L=all[i-1].s.ms;L.forEach(m=>m.keys.forEach((q,j)=>{if(q)ends.add(q.nat?0:keyFrom(q.L.filter(a=>a.k!=='nat'),all[i-1].s.head[j].c).k)}));const b=[],N=K.map((k,x)=>{let m=-1e9,at=0;P.forEach((v,y)=>{const c=v-(x===y?0:ends.has(k)?.3:2.6);if(c>m){m=c;at=y}});b.push(at);return m+(score[i][k]||0)});B.push(b);P=N}
    let x=P.indexOf(Math.max(...P));for(let i=all.length-1;i>=0;i--){keys[i]=K[x];if(i)x=B[i-1][x]}}
  prevClef=typ.slice();
  for(const{pi,s}of all){const map=maps[raw.length];
    const S={pg:pi,x0:s.x0,x1:s.x1,s:s.s,rows:Array(rows).fill(null),bars:s.bars.map(b=>b.x0)};
    const key=keys[raw.length];
    s.head.forEach((h,i)=>{const f=s.st[i].f;S.rows[map[i]]={f:{xs:f.xs.map(Math.round),ys:f.ys.map(v=>+v.toFixed(1)),ss:f.ss.map(v=>+v.toFixed(2)),s:+f.s.toFixed(2),x0:f.x0,x1:f.x1},clef:h.c,key,own:h.k,seen:h.clef?1:0};prevClef[map[i]]=h.c});
    const si=doc.sys.push(S)-1;let curKey=key;raw.push({s,map});
    s.ms.forEach((m,k)=>{const M={sys:si,x0:m.x0,x1:m.x1,bl:m.bl,br:m.br,ts:m.ts,key:null,clefs:m.clefs.map(c=>({row:map[c.st],x:c.x,c:c.c})),ev:[],tup:m.tup.map(t=>({row:map[t.st],x:t.x,k:t.k,p:t.p}))};
      const kt={};let kn=0;m.keys.forEach((K,i)=>{if(!K)return;kn++;const c=[...m.clefs.filter(c=>c.st===i)].map(c=>c.c)[0]||s.head[i].c;const r=K.nat?{k:0,score:K.L.length*.8}:keyFrom(K.L.filter(a=>a.k!=='nat'),c);kt[r.k]=(kt[r.k]||0)+r.score});
      if(kn>=Math.max(1,s.n*.5)&&k>0){const b=+Object.keys(kt).sort((a,b)=>kt[b]-kt[a])[0];if(b!==curKey&&(kt[b]>1.4||m.keys.some(K=>K&&K.L.length>1&&kt[b]>.8))){M.key=b;curKey=b}}
      for(const e of m.ev){const q=evOut(e,map[e.st]);q.st=e.st;if(e.amb&&map[e.st+e.amb]!=null){q.row2=map[e.st+e.amb];q.y2=Math.round(posOf(e.y2))}M.ev.push(q)}
      /* 音のない最後の小節（次の段への予告の調号・拍子だけ）は入れない */
      if(!M.ev.length&&k===s.ms.length-1&&(M.key!=null||M.ts||M.x1-M.x0<s.s*7)){M.drop=1;if(M.key!=null)curKey=M.key}
      if(!M.drop)doc.ms.push(M)});
    /* 臨時記号を、音符に渡す */
    s.R.forEach((q,i)=>{const hs=new Map();for(const m of doc.ms)if(m.sys===si)for(const e of m.ev)if(e.st===i)for(const h of e.h)hs.set(h.o,h);
      /* 調号として数えなかった分は、音符の臨時記号 */
      const kl=[...s.head[i].keyL].sort((a,b)=>a.x-b.x),nk=kl.length&&(key>0?kl[0].k==='sharp':key<0?kl[0].k==='flat':0)?Math.abs(key):0,ks=new Set(kl.slice(0,nk));
      for(const a of q.acc){if(!a.to||ks.has(a))continue;if(a.p<.34)continue;const h=hs.get(a.to);if(h&&(!h.a||a.p>h.ap)){h.a=a.k;h.ap=a.p}}});
  }
  linkArcs(doc,raw);
  /* パート：小節線が 2 段だけつながっていれば、ピアノの大譜表とみなす */
  const thru=Array(rows).fill(0),tn=Array(rows).fill(0);raw.forEach(({s,map})=>s.thru.forEach(([a,b],i)=>{if(map[i+1]!==map[i]+1)return;thru[map[i]]+=a;tn[map[i]]+=b}));
  const con=thru.map((v,i)=>tn[i]>0&&v/tn[i]>.6);for(let r=0;r<rows;){let e=r;while(e+1<rows&&con[e])e++;if(e===r+1)doc.parts.push({name:'ピアノ',rows:[r,e],prog:0});else for(let k=r;k<=e;k++)doc.parts.push({name:'',rows:[k],prog:0});r=e+1}
  if(rows===2&&doc.parts.length===2&&typ[0]!=='F'&&typ[1]==='F'&&con[0])doc.parts=[{name:'ピアノ',rows:[0,1],prog:0}];
  let n=0;for(const p of doc.parts)if(!p.name)p.name=doc.parts.length===1?'パート':'パート '+(++n);
  for(const m of doc.ms)for(const e of m.ev){delete e.src;delete e.st;for(const h of e.h){delete h.o;delete h.ap}}
  solveAll(doc);return doc}

/** 弧を、タイとスラーに分けて音符に付ける */
function linkArcs(doc,raw){let pend=[];doc.slurs=[];
  raw.forEach(({s,map},si)=>{const next=[];s.R.forEach((q,i)=>{const E=[];doc.ms.forEach(m=>{if(m.sys===si)for(const e of m.ev)if(e.st===i&&e.k==='n')E.push(e)});E.sort((a,b)=>a.src.x-b.src.x);const N=E.filter(e=>!e.g);
      const xe=(s.st[i].f.x1-s.st[i].r.x0)/s.st[i].r.k,edge=(x,y,side)=>{let b=null,bd=1e9;for(const e of N)for(const h of e.h){const dx=side>0?x-h.o.x:h.o.x-x,dy=Math.abs(y-h.o.y);if(dx<-5||dx>(side>0?17+(e.dots||0)*7:17)||dy>13)continue;const c=Math.abs(dx-3)*.8+dy;if(c<bd){bd=c;b=[e,h]}}return b};
      for(const a of q.arcs){const flat=Math.abs(a.y0-a.y1)<6.5,L=edge(a.x0,a.y0,1),Rr=edge(a.x1,a.y1,-1);
        if(L&&flat){/* 同じ高さの次の音があれば、タイ */
          const want=[...L[0].h].sort((u,v)=>Math.abs(u.o.y-a.y0)-Math.abs(v.o.y-a.y0));let done=0;for(const h of want){if(Math.abs(h.o.y-a.y0)>13||h.t)continue;const nx=N.filter(e=>e.src.x>L[0].src.x+8&&e.h.some(k=>k.p===h.p))[0];if(!nx)continue;const k=nx.h.find(k=>k.p===h.p);if(Math.abs(k.o.x-a.x1)<17&&a.x1<k.o.x+5&&!N.some(e=>e!==nx&&e!==L[0]&&e.src.x>L[0].src.x+8&&e.src.x<nx.src.x-8&&(e.sd===L[0].sd||!e.sd)&&e.sd===nx.sd)){h.t=1;done=1;break}}if(done)continue}
        if(L&&!Rr&&a.x1>xe-14){next.push({row:map[i],e:L[0],h:L[1],y:a.y1});continue}
        if(!L&&Rr&&a.x0<(s.head[i].fx||0)&&flat){const p=pend.find(p=>p.row===map[i]&&Rr[0].h.some(h=>h.p===p.h.p));if(p&&N.indexOf(Rr[0])<2){p.h.t=1;pend=pend.filter(o=>o!==p);continue}}
        if(L&&Rr&&L[0]!==Rr[0]&&Rr[0].src.x>L[0].src.x)doc.slurs.push([L[0].id,Rr[0].id])}});
    pend=next})}

/** すべての小節の拍を決める。拍子が読めなかったときは、小節の長さの多数決で決める */
function solveAll(doc,only){
  const trip=doc.ms.some(m=>m.tup.some(t=>t.k==='tup3'&&t.p>.5));doc.trip=trip?1:0;let ts=null;const guess=()=>{const c={};doc.ms.forEach(m=>{if(m.sys==null||!m.ev.some(e=>e.k==='n'))return;const r=solveBar(m.ev.map(e=>({...e})),0,doc.sys[m.sys].s,m.tup,{trip,beam:24});if(r.cost<1.2&&r.len>=TQ){const k=r.len;c[k]=(c[k]||0)+1}});return c};
  if(!only){const first=doc.ms.find(m=>m.ts);const c=guess(),best=+Object.keys(c).sort((a,b)=>c[b]-c[a])[0]||WHOLE,tot=Object.values(c).reduce((a,b)=>a+b,0);
    const mk=len=>{const q=len/TQ;if(q===3){let t3=0,t2=0;for(const m of doc.ms){const g={};for(const e of m.ev)if(e.bm&&e.d===8)g[e.row+'.'+e.bm]=(g[e.row+'.'+e.bm]||0)+1;for(const v of Object.values(g)){if(v===3)t3++;if(v===2||v===4||v===6)t2++}}return t3>t2?{n:6,d:8}:{n:3,d:4}}if(Number.isInteger(q))return{n:q,d:4};if(Number.isInteger(q*2))return{n:q*2,d:8};return{n:4,d:4}};
    if(!doc.ms.length)return;
    if(!first||doc.ms.indexOf(first)>0&&!doc.ms[0].ts){doc.ms[0].ts=mk(best);doc.ms[0].tsGuess=1}
    else if(!doc.ms.slice(1).some(m=>m.ts)&&tot>=5&&c[best]>tot*.6&&capOf(first.ts)!==best&&(c[capOf(first.ts)]||0)<tot*.12){doc.ms[0].ts=mk(best);doc.ms[0].tsGuess=1}}
  doc.ms.forEach((m,i)=>{if(m.ts&&ts&&m.ts.n===ts.n&&m.ts.d===ts.d&&!m.ts.sym===!ts.sym)m.ts=null;if(m.ts)ts=m.ts;m.cap=capOf(ts);if(only&&!only.has(i))return;/* 4 拍に満たない小節の全音符は、装飾記号などの見間違い */if(!only&&m.cap<WHOLE)m.ev=m.ev.filter(e=>!(e.k==='n'&&e.d===1&&e.p<.78&&!e.fix&&m.ev.some(o=>o!==e&&o.row===e.row&&o.k==='n')));solveOne(doc,i)})}
function solveOne(doc,i){const m=doc.ms[i],s=m.sys!=null&&doc.sys[m.sys]?doc.sys[m.sys].s:10,ts=tsAt(doc,i);if(!m.ev.some(e=>e.fix))for(const e of m.ev)if(e.o){[e.d,e.dots]=e.o;delete e.o}m.cap=capOf(ts);
  const op={trip:doc.trip,compound:ts.d>=8&&ts.n%3===0,first:i===0||i===doc.ms.length-1||m.br==='E'||i>0&&doc.ms[i-1].br==='E'};/* 弱起と、その分だけ短い小節 */
  /* 五線のあいだの休符は、上下どちらの段に入れると拍が合うかで決める */
  const am=m.ev.filter(e=>e.row2!=null&&!e.fix);if(am.length){const f=e=>{[e.row,e.row2]=[e.row2,e.row];[e.y0,e.y2]=[e.y2,e.y0]},t=()=>solveBar(m.ev.map(e=>({...e})),m.cap,s,m.tup||[],op).cost,a=t();am.forEach(f);if(t()>=a-.01)am.forEach(f)}
  const r=solveBar(m.ev,m.cap,s,m.tup||[],op);m.ev=m.ev.filter(e=>!e.gone);
  m.len=op.first&&r.len&&r.len<m.cap&&!(r.why||[]).includes('len')?r.len:Math.max(m.cap,r.len);m.cost=+r.cost.toFixed(2);m.why=r.why||[];m.warn=m.why.length?1:0}
function tsAt(doc,i){for(let k=i;k>=0;k--)if(doc.ms[k].ts)return doc.ms[k].ts;return{n:4,d:4}}

/** 小節ごとの、行ごとの音部記号と調 */
function stateAt(doc,i){const m=doc.ms[i];let clef,key;const S=doc.sys[m.sys];clef=S.rows.map((r,k)=>r?r.clef:null);key=S.rows.map(r=>r?r.key:0);
  for(let k=i-1;k>=0&&doc.ms[k].sys===m.sys;k--);for(let k=0;k<i;k++)if(doc.ms[k].sys===m.sys){for(const c of doc.ms[k].clefs)clef[c.row]=c.c;if(doc.ms[k].key!=null)key=key.map(()=>doc.ms[k].key)}
  if(m.key!=null)key=key.map(()=>m.key);return{clef,key}}
const keyAlter=(key,step)=>{const s=((step%7)+7)%7;if(key>0)return SHARPS.indexOf(s)<key?1:0;if(key<0)return FLATS.indexOf(s)<-key?-1:0;return 0};
const ALT={sharp:1,flat:-1,nat:0,dsharp:2,dflat:-2},SEMI=[0,2,4,5,7,9,11];
const midiOf=(step,alter)=>12*(Math.floor(step/7)+1)+SEMI[((step%7)+7)%7]+alter;
/** 音の高さを決める。各符頭に step（C4=28）・al（変化）を書き、順に並べた音の一覧を返す */
function resolve(doc){let at=0;const notes=[];const tie=new Map();
  doc.ms.forEach((m,i)=>{m.at=at;const{clef,key}=stateAt(doc,i),mem=new Map(),E=[...m.ev].sort((a,b)=>(a.g||b.g?a.x-b.x:a.on-b.on)||a.x-b.x);
    for(const e of E){if(e.k!=='n')continue;let c=clef[e.row];for(const q of m.clefs)if(q.row===e.row&&q.x<e.x)c=q.c;c=c||'G';
      for(const h of e.h){h.step=h.p+CLEF[c].b+7*(e.oc||0);const k=e.row+'.'+h.step;let al;const from=tie.get(k);if(h.a)al=ALT[h.a];else if(from&&!mem.has(k)&&from.m<i)al=from.al;else al=mem.has(k)?mem.get(k):keyAlter(key[e.row],h.step);if(h.a||!(from&&from.m<i))if(h.a)mem.set(k,al);h.al=al;h.midi=midiOf(h.step,al);
        if(e.g)continue;const s=at+e.on,d=evDur(e);let n=from&&from.midi===h.midi&&Math.abs(from.end-s)<TQ/8?from.n:null;if(from)tie.delete(k);if(n){n.dur+=d;h.ti=1}else{h.ti=0;n={row:e.row,v:e.v||0,on:s,dur:d,midi:h.midi,m:i,e,h};notes.push(n)}if(h.t)tie.set(k,{n,end:s+d,midi:h.midi,al,m:i})}}
    at+=m.len||m.cap||WHOLE});doc.total=at;return notes.sort((a,b)=>a.on-b.on||a.midi-b.midi)}
