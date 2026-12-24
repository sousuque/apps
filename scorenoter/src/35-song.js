/* =========================================================
   Melodix との受け渡し（画面に依存しない）
   楽譜 → 曲の音符、曲の音符 → 楽譜、直して戻ってきたときの「変わったところだけ」の反映。
   曲の音符の形は ../applink.js の score()。位置と長さは 4 分音符 = 480
   ========================================================= */
const TK=PPQ/480,MX_SIGS=[[4,4],[3,4],[2,4],[5,4],[6,8],[7,8],[9,8],[12,8]];
/* Melodix にある拍子。なければ、小節の長さが合うものにする */
function nearSig(ts){const c=s=>s[0]/s[1],w=ts.n/ts.d,by=f=>MX_SIGS.find(s=>s[1]===ts.d&&f(s))||MX_SIGS.find(f);return by(s=>s[0]===ts.n&&s[1]===ts.d)||by(s=>c(s)===w)||by(s=>Number.isInteger(c(s)/w))||by(s=>Number.isInteger(w/c(s)))||[4,4]}
/* 楽譜 → 曲の音符。反復・強弱・奏法・タイは展開し、移調楽器は実音にする。
   途中のテンポは、tempo が "map" なら Melodix のテンポも変え、"beat" なら入れずに拍の位置だけを保つ。"keep" は前の版で送った曲のためのもので、鳴る時刻を音の位置で表す */
function scoreToSong(S,{tempo="keep"}={}){
  const P=perform(S),A=attrs(S)[0],q=A.tempo.bpm*durTicks(A.tempo.d,A.tempo.dots)/PPQ,bpm=clamp(+q.toFixed(2),20,300),slow=Math.abs(q-bpm)>.01,spt=60/(q*PPQ);
  const sig=nearSig(A.ts),bar=WHOLE*A.ts.n/A.ts.d,lead=A.cap<bar?bar-A.cap:0,vary=slow||P.segs.some(s=>Math.abs(s.spt/spt-1)>1e-6),keep=vary&&tempo==="keep",k=(slow?bpm:q)*8;
  const at=t=>Math.round(lead/TK+(keep?tickToSec(P,t)*k:t/TK));
  const map=vary&&tempo==="map",tempos=map?tempoList(P,lead):[],S2=tempo==="keep"?{L:[],lost:P.bars.some(b=>WHOLE*b.ts.n/b.ts.d!==bar||b.cap===bar&&(lead+b.t)%bar!==0)}:sigList(P,sig,lead);
  /* 元の印：音符の番号と、反復の何回目か。直したあとも同じ音を見つけるため */
  const n={},nth=new Map();for(const b of P.bars){n[b.mi]=(n[b.mi]||0)+1;nth.set(b,n[b.mi])}
  const parts=S.parts.map((p,pi)=>({id:p.id,name:p.name,prog:INST[p.inst].prog,vol:clamp(p.vol,0,1),...(isDrum(p)?{drum:1}:{}),notes:P.notes.filter(x=>x.pi===pi&&x.m>=0&&x.m<128).map(x=>{const t=at(x.t);return[x.id+"."+nth.get(barAt(P,x.t)),t,Math.max(1,at(x.t+x.dur)-t),x.m,clamp(Math.round(x.v*112)+8,1,127)]})}));
  return{v:1,name:S.title||"無題",bpm:map?clamp(+(60/(P.segs[0].spt*PPQ)).toFixed(2),20,300):bpm,sig,...(tempos.length?{tempos}:{}),...(S2.L.length?{sigs:S2.L}:{}),key:A.key,len:Math.max(480,at(P.ticks)),parts,
    info:{tempo:vary?map?"map":keep?"keep":"beat":"",sig:S2.lost,was:A.ts.n+"/"+A.ts.d===sig.join("/")?"":A.ts.n+"/"+A.ts.d}};
}

/* 途中のテンポを、Melodix の形 [{ t, bpm, ramp? }] にする。だんだん変わるところ（同じ間隔で、同じだけ変わる並び）は 1 本の ramp にまとめる */
function tempoList(P,lead){
  const G=P.segs.map(s=>({t:s.tick,b:60/(s.spt*PPQ)})),end=i=>i<G.length?G[i].t:P.ticks,out=[],at=t=>Math.round((lead+t)/TK),put=(t,b,ramp)=>{b=clamp(+b.toFixed(2),20,300);if(t<=0)return;const l=out[out.length-1];if(l&&l.t>=t)out.pop();out.push({t,bpm:b,...(ramp?{ramp:true}:{})})};
  for(let i=0;i<G.length;){let j=i;const step=end(i+1)-G[i].t,d=G[i+1]?G[i+1].b-G[i].b:0;while(j+1<G.length&&Math.abs(d)>1e-6&&Math.abs(end(j+1)-G[j].t-step)<1&&Math.abs(end(j+2)-G[j+1].t-step)<1&&Math.abs(G[j+1].b-G[j].b-d)<1e-3)j++;
    if(j-i>=2){put(at(G[i].t),G[i].b-d/2);const e=at(end(j+1));put(j+1<G.length?e-1:e,G[j].b+d/2,true);i=j+1}else{put(at(G[i].t),G[i].b);i++}}
  return out}
/* 途中の拍子を [{ bar, sig }] にする。Melodix にない長さの小節で合わなくなったら、そこでやめて lost にする */
function sigList(P,sig,lead){
  const L=[],len=q=>WHOLE*q[0]/q[1],edge=new Set(P.bars.map(b=>Math.round(b.t)));edge.add(Math.round(P.ticks));let bar=0,pos=-lead,cur=sig;
  while(pos<P.ticks-1){const b=barAt(P,Math.max(0,pos)),full=pos<0||b.cap===WHOLE*b.ts.n/b.ts.d,ok=q=>pos+len(q)>=P.ticks-1||edge.has(Math.round(pos+len(q)));let q=full?nearSig(b.ts):null;if(!q||!ok(q))q=MX_SIGS.find(x=>len(x)===b.cap&&x[1]===b.ts.d)||MX_SIGS.find(x=>len(x)===b.cap);if(!q)return{L,lost:true};
    if(q[0]!==cur[0]||q[1]!==cur[1]){if(bar===0)return{L:[],lost:true};L.push({bar,sig:q.slice()});cur=q}pos+=len(q);bar++}
  return{L,lost:false}}

/* ---------- 曲の音符 → 楽譜 ---------- */
/* 音色の番号から楽器を決める。音域の広いパートは大譜表にする */
function instOfPart(p){const L=p.notes.map(n=>n[3]),wide=L.length&&Math.min(...L)<53&&Math.max(...L)>67,g=p.prog;
  if(g===14)return"vibes";if(g===45)return"harp";if(g>=48&&g<56)return wide?"organ":g<52?"violin":"voice";if(g>=80&&g<88)return wide?"piano":"flute";return instOfProg(g)}
/* insts：パートの番号 → 楽器（分かっているとき）、k：調号（null なら音から決める） */
function songToScore(song,{k=song.key,insts={}}={}){
  const P=song.parts.map(p=>{const inst=insts[p.id]||instOfPart(p),L=p.notes.map(n=>({m:n[3],t:n[1]*TK,e:(n[1]+n[2])*TK,v:n[4]})).sort((a,b)=>a.t-b.t);
    return{inst,name:p.name,staves:INST[inst].clefs.length===2?[L.filter(n=>n.m>=60),L.filter(n=>n.m<60)]:[L]}});
  const S=notesToScore({tempo:[{t:0,bpm:song.bpm}],ts:[{t:0,n:song.sig[0],d:song.sig[1]}],key:k==null?[]:[{t:0,k}]},P,song.name,song.len*TK);
  S.parts.forEach((p,i)=>{const q=song.parts[i],L=q.notes;p.src=q.id;p.vol=clamp(q.vol,0,1);
    if(p.staves===1&&INST[p.inst].clefs[0]==="G"&&L.length&&L.reduce((a,n)=>a+n[3],0)/L.length<55-INST[p.inst].tr[1])S.measures[0].st[p.id][0].clef="F"});
  S.measures.forEach((m,i)=>{m.src=i});return S;
}

/* ---------- 直して戻ってきた曲を、今の楽譜に反映する ---------- */
const voiceSig=L=>L.map(e=>e.d+"."+(e.dots||0)+(e.tu?"t"+[e.tu.n,e.tu.m,e.tu.d]:"")+(e.r?"r":e.n.map(n=>midiOf(n)+(n.t?"~":"")).sort().join("+"))).join(" ");
/* 小節の並び a → b の対応。同じ中身の小節を手がかりにし、あいだは前から順に当てる。戻り値：a の番号 → b の番号（なくなったら -1） */
function alignBars(a,b){
  const to=Array(a.length).fill(-1);let s=0,x=a.length,y=b.length;while(s<x&&s<y&&a[s]===b[s]){to[s]=s;s++}while(x>s&&y>s&&a[x-1]===b[y-1]){x--;y--;to[x]=y}
  const n=x-s,m=y-s,gap=(i,i1,j,j1)=>{while(i<i1&&j<j1)to[i++]=j++};if(n===m||!n||!m||n*m>4e6){gap(s,x,s,y);return to}
  const W=m+1,D=new Uint16Array((n+1)*W);for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--)D[i*W+j]=a[s+i]===b[s+j]?D[(i+1)*W+j+1]+1:Math.max(D[(i+1)*W+j],D[i*W+j+1]);
  let i=0,j=0,pi=0,pj=0;while(i<n&&j<m){if(a[s+i]===b[s+j]){gap(s+pi,s+i,s+pj,s+j);to[s+i]=s+j;pi=++i;pj=++j}else if(D[(i+1)*W+j]>=D[i*W+j+1])i++;else j++}
  gap(s+pi,x,s+pj,y);return to;
}
/* 新しい声部 nu を、今の声部 cur の番号・歌詞・記号・音名の書き方を引き継いで作る。外れた記号の数は R.lost に足す */
function carryVoice(S,cur,nu,cap,key,R){
  const at=new Map(),tu=new Map(),used=new Set();let t=0;for(const e of cur){at.set(Math.round(t),e);t+=evTicks(e,cap)}t=0;
  const out=nu.map(x=>{const e=clone(x),o=at.get(Math.round(t));t+=evTicks(x,cap);e.id=o?o.id:nid(S);if(e.tu){if(!tu.has(e.tu.i))tu.set(e.tu.i,nid(S));e.tu.i=tu.get(e.tu.i)}
    if(e.n){e.n=e.n.map(n=>{const m=midiOf(n),h=o&&o.n&&o.n.find(q=>midiOf(q)===m),r=h?{p:h.p,a:h.a}:spell(m,key);if(h&&h.ac)r.ac=h.ac;if(n.t)r.t=1;return r});sortNotes(e)}
    if(o){used.add(o);for(const k of["ch","dy","tx"])if(o[k])e[k]=o[k];if(!e.r===!o.r){for(const k of["ar","ly","stem","bm","hid"])if(o[k])e[k]=clone(o[k])}else if(o.ly||o.ar)R.lost++}return e});
  for(const e of cur)if(!used.has(e)&&(e.ch||e.dy||e.tx||e.ly||e.ar))R.lost++;return out;
}
/* S.link = { key, app, doc, docName, sub, opts, k（調号）, base（前に届いた曲）}。前に届いた曲と今度の曲を同じ決まりで楽譜にして比べ、違う小節だけを替える。
   戻り値：{ ch 変えた小節, add, del, over（ここで直した音も替わった小節）, miss（反映できなかった小節）, lost（外れた記号）, partAdd, partDel, set（替えた項目）, kept（ここで変えていたので残した項目）}。拍子が変わって当てはめられないときは null */
function mergeSong(S,now){
  const L=S.link,was=L.base,R={ch:0,add:0,del:0,over:0,miss:0,lost:0,partAdd:0,partDel:0,set:[],kept:[]},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),O=new Map(was.parts.map(p=>[p.id,p])),Q=new Map(now.parts.map(p=>[p.id,p]));let base=was;
  if(!same(was.sig,now.sig)){const n=Math.max(1,Math.ceil((was.len*TK-1)/(WHOLE*was.sig[0]/was.sig[1])));if(!S.measures.every((m,i)=>(m.src===i||m.src==null&&i>=n)&&!m.len&&(!i||!m.ts)))return null;
    R.set.push("拍子");base={...was,sig:now.sig};setTimeSig(S,0,{n:now.sig[0],d:now.sig[1]});const k=Math.ceil((was.len*TK-1)/(WHOLE*now.sig[0]/now.sig[1]));S.measures.forEach((m,i)=>{if(i<k)m.src=i;else delete m.src})}
  /* パート：足す・消す・楽器・名前・音量 */
  const fresh=new Set();
  now.parts.forEach((n,i)=>{if(O.has(n.id))return;let at=0;for(let j=i-1;j>=0&&!at;j--)at=S.parts.findIndex(p=>p.src===now.parts[j].id)+1;const p=addPart(S,instOfPart(n),at);p.src=n.id;if(n.name)p.name=n.name;p.vol=n.vol;fresh.add(n.id);R.partAdd++});
  for(const o of was.parts)if(!Q.has(o.id)){const i=S.parts.findIndex(p=>p.src===o.id);if(i>=0&&S.parts.length>1){removePart(S,i);R.partDel++}}
  for(const p of S.parts){const o=O.get(p.src),n=Q.get(p.src);if(!o||!n)continue;
    if(o.prog!==n.prog){const a=instOfPart(o),b=instOfPart(n),nm=p.name;if(a!==b){if(p.inst===a&&changeInst(S,S.parts.indexOf(p),b))p.name=nm;else R.kept.push(`「${nm}」の楽器`)}}
    if(o.name!==n.name&&n.name&&p.name===o.name)p.name=n.name;if(o.vol!==n.vol)p.vol=clamp(o.vol?p.vol*n.vol/o.vol:n.vol,0,1)}
  const insts={};for(const p of S.parts)if(p.src)insts[p.src]=p.inst;
  const B=songToScore(base,{k:L.k,insts}),N=songToScore(now,{k:now.key??L.k,insts}),ids=S.parts.filter(p=>p.src&&O.has(p.src)&&Q.has(p.src)).map(p=>p.src),part=(X,id)=>X.parts.find(p=>p.src===id),cells=(X,m,id)=>X===S?m.st[part(S,id).id]:X.measures[m]?.st[part(X,id).id];
  /* 曲名・調号・テンポ：ここで変えていなければ替える */
  if(was.name!==now.name){if(S.title===was.name){S.title=now.name;R.set.push("曲名")}else if(S.title!==now.name)R.kept.push("曲名")}
  if(now.key!=null&&now.key!==was.key){if(S.measures[0].key===L.k){R.set.push("調号");setBarAttr(S,0,"key",now.key);const at=attrs(S);S.measures.every((m,i)=>i&&m.key!=null?false:(Object.values(m.st).forEach(c=>c.forEach(x=>x.v.forEach(v=>v&&v.forEach(e=>{if(e.n){e.n.forEach(n=>Object.assign(n,spell(midiOf(n),at[i].key)));sortNotes(e)}})))),true))}else R.kept.push("調号")}
  {const a=B.measures[0].tempo,b=N.measures[0].tempo,c=S.measures[0].tempo,f=x=>[x.bpm,x.d,x.dots||0];if(was.bpm!==now.bpm||!same(f(a),f(b))){if(same(f(a),f(c))){S.measures[0].tempo={...b,txt:c.txt||""};if(was.bpm!==now.bpm)R.set.push("テンポ")}else if(!same(f(b),f(c)))R.kept.push("テンポ")}}
  /* 小節 */
  const sum=(X,i)=>ids.map(id=>cells(X,i,id).map(c=>voiceSig(c.v[0])).join("/")).join("|"),bs=B.measures.map((_,i)=>sum(B,i)),ns=N.measures.map((_,i)=>sum(N,i)),to=alignBars(bs,ns),old=new Map(S.measures.filter(m=>m.src!=null).map(m=>[m.src,m])),cap=attrs(N)[0].cap,taken=new Set(to);
  to.forEach((j,i)=>{const m=old.get(i);if(!m||j<0)return;if(bs[i]===ns[j])return;let ch=false,over=false;const key=attrs(S)[S.measures.indexOf(m)].key;
    for(const id of ids)cells(S,m,id).forEach((c,si)=>{const a=cells(B,i,id)[si],b=cells(N,j,id)[si],x=a?voiceSig(a.v[0]):"",y=b?voiceSig(b.v[0]):"";if(!b||x===y)return;const z=voiceSig(c.v[0]);if(z===y)return;ch=true;if(z!==x)over=true;c.v[0]=carryVoice(S,c.v[0],b.v[0],cap,key,R)});if(ch)R.ch++;if(over)R.over++});
  to.forEach((j,i)=>{if(!old.has(i)&&(j<0||bs[i]!==ns[j]))R.miss++});
  const gone=[];S.measures.forEach((m,i)=>{if(m.src==null)return;const j=to[m.src]??-1;if(j<0){gone.push(i);return}m.src=j});
  for(const i of gone.reverse()){R.del++;if(S.measures.length===1)delete S.measures[0].src;deleteMeasures(S,i,i)}
  const fill=(m,j,id,key)=>cells(S,m,id).forEach((c,si)=>{const b=cells(N,j,id)[si];if(b)c.v[0]=carryVoice(S,[],b.v[0],cap,key,R)});
  N.measures.forEach((_,j)=>{if(taken.has(j))return;let at=0;for(let k=j-1;k>=0&&!at;k--)at=S.measures.findIndex(m=>m.src===k)+1;const A=attrs(S)[Math.max(0,at-1)];if(WHOLE*A.ts.n/A.ts.d!==cap){R.miss++;return}
    insertMeasures(S,at,1);const m=S.measures[at];m.src=j;for(const id of ids)fill(m,j,id,A.key);R.add++});
  if(fresh.size){const at=attrs(S);S.measures.forEach((m,i)=>{if(m.src==null)return;for(const id of fresh)fill(m,m.src,id,at[i].key)})}
  prune(S);S.link={...L,k:now.key??L.k,base:now};return R;
}
