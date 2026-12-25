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
/* 途中で変わるテンポを、小節に付く形にする。at は attrs()。marks[小節] = その小節の頭の、四分音符の BPM、mids = 小節の途中のもの [{ i 小節, t 小節の頭からの位置, q }]、ramps = だんだん変わる所 [{ a, b（位置）, from, to }]。
   old は、途中のテンポを近い小節の頭へ動かしていた前の決まり（link.tp のない楽譜を読み替えるときだけ使う） */
function songTempo(song,at,old){
  const n=at.length,end=at[n-1].abs+at[n-1].cap,marks=[],mids=[],ramps=[];let b=song.bpm,p=0;
  const put=(T,q)=>{const i=measureAt(at,T),t=T-at[i].abs,j=t<=at[i].cap-t?i:i+1,to=j<n?at[j].abs:end;if(!old&&Math.abs(to-T)>2*TK)mids.push({i,t,q});else if(j<n)marks[j]=q};
  const L=song.tempos||[];for(let i=0;i<L.length&&p<end-1;i++){const x=L[i],T=x.t*TK;
    if(x.ramp){const e=Math.min(T,end),q=b+(x.bpm-b)*(e-p)/(T-p);if(e-p>2*TK&&Math.abs(q-b)>.01)ramps.push({a:p,b:e,from:b,to:q});/* 変わり切った所のすぐ後ろに、次のテンポがあることが多い */const nx=L[i+1];if(T<end-1&&!(nx&&!nx.ramp&&nx.t-x.t<=2))put(T,x.bpm)}else if(T<end-1)put(T,x.bpm);
    b=x.bpm;p=T}
  return{marks,mids,ramps}}
const sameTempo=(a,b)=>!a&&!b||!!a&&!!b&&a.bpm===b.bpm&&a.d===b.d&&(a.dots||0)===(b.dots||0);
/* 書き方（四分音符か付点か）が違っても、同じ速さか。小数を丸めた分だけは見逃す */
const likeTempo=(a,b)=>sameTempo(a,b)||!!a&&!!b&&Math.abs(a.bpm*durTicks(a.d,a.dots)-b.bpm*durTicks(b.d,b.dots))/PPQ<=.02;
/* 小節の途中のテンポの並びが同じか */
const sameTps=(a,b,like=sameTempo)=>(a||[]).length===(b||[]).length&&(a||[]).every((x,i)=>Math.abs(x.t-b[i].t)<1&&like(x,b[i]));
/* だんだん変わる所を、いちばん端の合う段の音符か休符に付ける rit.・accel. にする。src は、どの変わり目から作ったか */
function rampEnds(S,r){
  const ix=buildIndex(S);let best=null;for(const k in ix.seq){if(!k.endsWith(".0"))continue;let a=null,b=null;for(const o of ix.seq[k]){const x=Math.abs(o.abs-r.a),y=Math.abs(o.abs+o.dur-r.b);if(!a||x<a.d-1)a={d:x,o};if(!b||y<=b.d+1)b={d:y,o}}if(a&&b&&a.o.abs<=b.o.abs){const w=a.d+b.d;if(!best||w<best.w-1)best={w,a:a.o,b:b.o}}}
  return best&&{a:best.a.e.id,b:best.b.e.id}}
function addRamp(S,r,src){const q=rampEnds(S,r);if(q)S.spans.push({id:nid(S),type:r.to<r.from?"rit":"accel",...q,to:rampTo(r),src})}
const rampTo=r=>+clamp(r.to/r.from,.2,4).toFixed(3);
/* 変わり目の名前。小節の番号と、小節の頭からの位置で決める。map は小節の番号の読み替え */
const rampKey=(r,at,map)=>{const i=measureAt(at,r.a),j=measureAt(at,r.b-1);return[map?map[i]:i,Math.round(r.a-at[i].abs),map?map[j]:j,Math.round(r.b-at[j].abs),r.from.toFixed(1),r.to.toFixed(1)].join(":")};
/* insts：パートの番号 → 楽器（分かっているとき）、k：調号（null なら音から決める）、lines：rit. と accel. も付けるか、old：テンポを整数に丸め、小節の頭だけに置く前の決まり */
function songToScore(song,{k=song.key,insts={},lines=true,old=false}={}){
  const P=song.parts.map(p=>{const inst=insts[p.id]||instOfPart(p),L=p.notes.map(n=>({m:n[3],t:n[1]*TK,e:(n[1]+n[2])*TK,v:n[4]})).sort((a,b)=>a.t-b.t);
    return{inst,name:p.name,staves:INST[inst].clefs.length===2?[L.filter(n=>n.m>=60),L.filter(n=>n.m<60)]:[L]}});
  const ts=[{t:0,n:song.sig[0],d:song.sig[1]}];{let bar=0,t=0,q=song.sig;for(const x of song.sigs||[]){t+=(x.bar-bar)*WHOLE*q[0]/q[1];bar=x.bar;q=x.sig;ts.push({t,n:q[0],d:q[1]})}}
  const S=notesToScore({tempo:[{t:0,bpm:song.bpm}],ts,key:k==null?[]:[{t:0,k}]},P,song.name,song.len*TK);
  S.parts.forEach((p,i)=>{const q=song.parts[i],L=q.notes;p.src=q.id;p.vol=clamp(q.vol,0,1);
    if(p.staves===1&&INST[p.inst].clefs[0]==="G"&&L.length&&L.reduce((a,n)=>a+n[3],0)/L.length<55-INST[p.inst].tr[1])S.measures[0].st[p.id][0].clef="F"});
  const at=attrs(S),T=songTempo(song,at,old);if(old)S.measures[0].tempo=tempoOf(song.bpm,at[0].ts,true);let run=S.measures[0].tempo;S.measures.forEach((m,i)=>{m.src=i;if(T.marks[i]!=null){const q=tempoOf(T.marks[i],at[i].ts,old);if(!i||!sameTempo(q,run)){m.tempo=q;run=q}}for(const x of T.mids)if(x.i===i){const q=tempoOf(x.q,at[i].ts);if(!sameTempo(q,run)){setTempoAt(S,i,x.t,q);run=q}}});
  if(lines)for(const r of T.ramps)addRamp(S,r,rampKey(r,at));return S;
}

/* ---------- 直して戻ってきた曲を、今の楽譜に反映する ---------- */
const voiceSig=L=>L.map(e=>e.d+"."+(e.dots||0)+(e.tu?"t"+[e.tu.n,e.tu.m,e.tu.d]:"")+(e.r?"r":e.n.map(n=>midiOf(n)+(n.t?"~":"")).sort().join("+"))).join(" ");
/* 鳴る音だけの並び。タイでつないだ音は 1 つに数える（同じ長さの、書き方の違いを見ない） */
const soundSig=(L,cap)=>{const out=[],held=new Map();let t=0;for(const e of L){const d=evTicks(e,cap),now=new Map();for(const n of e.n||[]){const m=midiOf(n),q=held.get(m)||[Math.round(t),0,m];if(!held.has(m))out.push(q);q[1]+=Math.round(d);if(n.t)now.set(m,q)}held.clear();now.forEach((q,m)=>held.set(m,q));t+=d}return out.map(q=>q.join(".")).sort().join()};
/* 小節の並び a → b の対応。同じ中身の小節を手がかりにし、あいだは前から順に当てる。戻り値：a の番号 → b の番号（なくなったら -1）。
   数が同じなら 1 つずつ当てる。move なら、足した所と消した所が別にあって、間がまとめてずれていないかも見る */
function alignBars(a,b,move){
  const to=Array(a.length).fill(-1);let s=0,x=a.length,y=b.length;while(s<x&&s<y&&a[s]===b[s]){to[s]=s;s++}while(x>s&&y>s&&a[x-1]===b[y-1]){x--;y--;to[x]=y}
  const n=x-s,m=y-s,gap=(i,i1,j,j1)=>{while(i<i1&&j<j1)to[i++]=j++};if(n===m&&!move||!n||!m||n*m>4e6){gap(s,x,s,y);return to}
  const W=m+1,D=new Uint16Array((n+1)*W);for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--)D[i*W+j]=a[s+i]===b[s+j]?D[(i+1)*W+j+1]+1:Math.max(D[(i+1)*W+j],D[i*W+j+1]);
  if(n===m){let k=0;for(let i=0;i<n;i++)if(a[s+i]===b[s+i])k++;if(D[0]-k<=2){gap(s,x,s,y);return to}}
  let i=0,j=0,pi=0,pj=0;while(i<n&&j<m){if(a[s+i]===b[s+j]){gap(s+pi,s+i,s+pj,s+j);to[s+i]=s+j;pi=++i;pj=++j}else if(D[(i+1)*W+j]>=D[i*W+j+1])i++;else j++}
  gap(s+pi,x,s+pj,y);return to;
}
/* 新しい声部 nu を、今の声部 cur の番号・歌詞・記号・音名の書き方を引き継いで作る。外れた記号の数は R.lost に足す */
function carryVoice(S,cur,nu,cap,key,R){
  const at=new Map(),tu=new Map(),used=new Set();let t=0;for(const e of cur){at.set(Math.round(t),e);t+=evTicks(e,cap)}t=0;
  const out=nu.map(x=>{const e=clone(x),o=at.get(Math.round(t));t+=evTicks(x,cap);e.id=o?o.id:nid(S);for(let u=e.tu;u;u=u.up){if(!tu.has(u.i))tu.set(u.i,nid(S));u.i=tu.get(u.i)}
    if(e.n){e.n=e.n.map(n=>{const m=midiOf(n),h=o&&o.n&&o.n.find(q=>midiOf(q)===m),r=h?{p:h.p,a:h.a}:spell(m,key);if(h)for(const k of["ac","fg","s","bd","x","hm"])if(h[k])r[k]=clone(h[k]);if(n.t)r.t=1;return r});sortNotes(e)}
    if(o){used.add(o);for(const k of["ch","dy","tx","rn","fb","adj"])if(o[k])e[k]=clone(o[k]);if(!e.r===!o.r){for(const k of["ar","ly","stem","bm","hid","gr","gs","tr","tp","xs"])if(o[k])e[k]=clone(o[k])}else if(o.ly||o.ar||o.gr)R.lost++}return e});
  for(const e of cur)if(!used.has(e)&&(e.ch||e.dy||e.tx||e.ly||e.ar||e.rn||e.fb||e.gr))R.lost++;return out;
}
/* 小節 a から b の手前までを、bars = [{ ts, cap }] の区切りで組み直す。音の位置は変えない。戻り値：小節線をまたぐため休符にした連符の数 */
function relayBars(S,a,b,bars){
  const at=attrs(S),old=S.measures.slice(a,b),tempos=takeTempos(S,at,a,b),T0=at[a].abs,span=at[b-1].abs+at[b-1].cap-T0,src=[],L=bars.slice();
  old.forEach((m,k)=>S.parts.forEach((p,pi)=>m.st[p.id].forEach((c,si)=>c.v.forEach((v,vi)=>{if(!v)return;let t=at[a+k].abs-T0;for(const it of toItems(v,at[a+k].cap)){src.push({pi,si,vi,t,dur:it.dur,tu:!!it.tu,evs:it.evs});t+=it.dur}}))));
  const need=L.length;let sum=L.reduce((s,x)=>s+x.cap,0);while(sum<span-1e-6){L.push({...L[L.length-1]});sum+=L[L.length-1].cap}
  const from=[];L.reduce((s,x,i)=>(from[i]=s,s+x.cap),0);const fresh=L.map(()=>emptyMeasure(S)),where=t=>{let i=L.length-1;while(i&&from[i]>t+1e-6)i--;return fresh[i]};
  /* 小節に付いた印は、その小節の頭（終わりの線と反復の終わりは、終わり）が入る新しい小節へ移す */
  const END=["bl","re","jump","brk"],SKIP=["st","len","ts","src","tps"];old.forEach((o,k)=>{const s=at[a+k].abs-T0,m=where(s),z=where(s+at[a+k].cap-1);for(const q in o)if(!SKIP.includes(q)){if(END.includes(q))z[q]=o[q];else if(m[q]===undefined)m[q]=o[q]}for(const p of S.parts)o.st[p.id].forEach((c,si)=>{if(c.clef&&!m.st[p.id][si].clef)m.st[p.id][si].clef=c.clef})});
  let run=a?at[a-1].ts:null;fresh.forEach((m,i)=>{if(!run||run.n!==L[i].ts.n||run.d!==L[i].ts.d){m.ts={...L[i].ts};run=m.ts}});const next=S.measures[b];if(next&&!next.ts)next.ts=at[b].ts;S.measures.splice(a,b-a,...fresh);
  const al=attrs(S),lim=T0+sum;let lost=0;for(const it of src){const T=T0+it.t;if(it.tu){if(T>=lim-1e-6||!putTuplet(S,it.pi,it.si,it.vi,T,it.evs,true))lost++;continue}const e=it.evs[0];if(bare(e)||T>=lim-1e-6)continue;const mm=measureAt(al,T);putEvent(S,{mi:mm,pi:it.pi,si:it.si,vi:it.vi,t:T-al[mm].abs},e,{grow:false,flat:true})}
  putTempos(S,tempos);
  /* 前の区切りが長かったために余った小節は、中身も印もなければ消す */
  for(let i=a+L.length-1;i>=a+need;i--){const m=S.measures[i];if(Object.keys(m).some(k=>k!=="st"&&k!=="bl"&&k!=="ts")||Object.values(m.st).some(c=>c.some(x=>x.clef||x.v.some(v=>v&&v.some(e=>!e.mr)))))break;const nx=S.measures[i+1];if(nx&&m.ts&&!nx.ts)nx.ts=m.ts;if(m.bl&&!S.measures[i-1].bl)S.measures[i-1].bl=m.bl;S.measures.splice(i,1)}
  return lost}
/* S.link = { key, app, doc, docName, sub, opts, k（調号）, base（前に届いた曲）}。前に届いた曲と今度の曲を同じ決まりで楽譜にして比べ、違う小節だけを替える。
   戻り値：{ ch 変えた小節, add, del, over（ここで直した音も替わった小節）, miss（反映できなかった小節）, lost（外れた記号）, partAdd, partDel, set（替えた項目）, kept（ここで変えていたので残した項目）, old（途中のテンポと拍子を渡さない版から続けているか）}。拍子が変わって当てはめられないときは null */
function mergeSong(S,now){
  const L=S.link,was=L.base,R={ch:0,add:0,del:0,over:0,miss:0,lost:0,partAdd:0,partDel:0,set:[],kept:[],old:0},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),tell=(k,s)=>{if(!R[k].includes(s))R[k].push(s)};
  /* 前の版の Melodix から届いた曲は、途中のテンポと拍子を知らないまま楽譜にしてある。急に区切りが変わらないよう、前と同じく初めのものだけを使う */
  if(!was.info?.map&&now.info?.map){if(now.tempos||now.sigs)R.old=1;const{tempos,sigs,info:{map,...info},...x}=now;now={...x,info}}
  /* 途中のテンポを小節の頭へ動かし、整数に丸めていたころの楽譜（link.tp がない）は、ここで変えていない印を、正しい位置と小数に入れ替えてから比べる */
  if(!L.tp){const m={};for(const p of S.parts)if(p.src)m[p.src]=p.inst;const o={k:L.k,insts:m,lines:false},a=songToScore(was,{...o,old:true}),b=songToScore(was,o);for(const m of S.measures){const x=a.measures[m.src],y=b.measures[m.src];if(m.src==null||!x||!y||m.tps||!sameTempo(x.tempo,m.tempo))continue;if(y.tempo)m.tempo={...y.tempo,txt:m.tempo&&m.tempo.txt||""};else if(m!==S.measures[0])delete m.tempo;if(y.tps)m.tps=clone(y.tps)}}
  const O=new Map(was.parts.map(p=>[p.id,p])),Q=new Map(now.parts.map(p=>[p.id,p])),capsOf=X=>attrs(X).map(a=>a.cap),instMap=()=>{const m={};for(const p of S.parts)if(p.src)m[p.src]=p.inst;return m};let base=was,from=Infinity;/* from は、組み直した最初の小節 */
  /* 小節の対応。区切りの長さが違う小節どうしは結び付けない（to は -1、clash は数） */
  const pair=(B,N,ids)=>{const cells=(X,m,id)=>X.measures[m].st[X.parts.find(p=>p.src===id).id],cb=capsOf(B),cn=capsOf(N),sum=(X,i,c)=>c[i]+"="+ids.map(id=>cells(X,i,id).map(c=>voiceSig(c.v[0])).join("/")).join("|"),bs=B.measures.map((_,i)=>sum(B,i,cb)),ns=N.measures.map((_,i)=>sum(N,i,cn)),to=alignBars(bs,ns);let clash=0;to.forEach((j,i)=>{if(j>=0&&cb[i]!==cn[j]){to[i]=-1;clash++}});return{bs,ns,to,cb,cn,clash}};
  const both=was.parts.filter(p=>Q.has(p.id)&&S.parts.some(x=>x.src===p.id)).map(p=>p.id),opt={k:L.k,insts:instMap(),lines:false},B0=songToScore(was,opt),pre=pair(B0,songToScore(now,{...opt,k:now.key??L.k}),both),spans0=new Map(S.spans.filter(s=>s.src).map(s=>[s.src,s]));
  /* 区切りが、小節を足したり消したりしただけでは説明できないときは、楽譜を新しい区切りに組み直してから比べる。変わり目より後ろの小節が、届いたときの並びのままのときだけできる */
  if(pre.clash){const next={...was,sig:now.sig,sigs:now.sigs},B2=songToScore(next,opt),c2=capsOf(B2),n=pre.cb.length;let k=0;while(k<n&&pre.cb[k]===c2[k])k++;
    if(k<n){const p=S.measures.findIndex(m=>m.src===k);if(p<0||!Array.from({length:n-k},(_,i)=>S.measures[p+i]).every((m,i)=>m&&m.src===k+i&&!m.len)||S.measures.some((m,i)=>m.src!=null&&m.src>=k&&(i<p||i>=p+n-k)))return null;
      const at2=attrs(B2),count=c2.length,atS=attrs(S),gone=[];
      /* テンポの印は、ここで変えていないものを外しておき、新しい区切りでの位置に付け直す */for(let i=k;i<n;i++){const m=S.measures[p+i-k],a=B0.measures[i].tempo,z=atS[p+i-k].abs;if(a&&!m.tempo)gone.push(z);else if(likeTempo(a,m.tempo))delete m.tempo;for(const x of B0.measures[i].tps||[]){const y=tempoAt(S,p+i-k,x.t);if(!y)gone.push(z+x.t);else if(likeTempo(x,y))setTempoAt(S,p+i-k,x.t,null)}}
      R.lost+=relayBars(S,p,p+n-k,at2.slice(Math.min(k,count-1)).map(a=>({ts:a.ts,cap:a.cap})));for(let i=p;i<S.measures.length&&i-p<count-k;i++){const m=S.measures[i],q=B2.measures[k+i-p].tempo;m.src=k+i-p;if(q&&!m.tempo)m.tempo={...q};for(const{t,...x}of B2.measures[k+i-p].tps||[])if(!tempoAt(S,i,t))setTempoAt(S,i,t,x)}
      {const al=attrs(S);for(const t of gone){const i=measureAt(al,t+.5);setTempoAt(S,i,tk(t-al[i].abs),null)}}base=next;from=k;tell("set","拍子")}}
  /* パート：足す・消す・楽器・名前・音量 */
  const fresh=new Set();
  now.parts.forEach((n,i)=>{if(O.has(n.id))return;let at=0;for(let j=i-1;j>=0&&!at;j--)at=S.parts.findIndex(p=>p.src===now.parts[j].id)+1;const p=addPart(S,instOfPart(n),at);p.src=n.id;if(n.name)p.name=n.name;p.vol=n.vol;fresh.add(n.id);R.partAdd++});
  for(const o of was.parts)if(!Q.has(o.id)){const i=S.parts.findIndex(p=>p.src===o.id);if(i>=0&&S.parts.length>1){removePart(S,i);R.partDel++}}
  for(const p of S.parts){const o=O.get(p.src),n=Q.get(p.src);if(!o||!n)continue;
    if(o.prog!==n.prog){const a=instOfPart(o),b=instOfPart(n),nm=p.name;if(a!==b){if(p.inst===a&&changeInst(S,S.parts.indexOf(p),b))p.name=nm;else R.kept.push(`「${nm}」の楽器`)}}
    if(o.name!==n.name&&n.name&&p.name===o.name)p.name=n.name;if(o.vol!==n.vol)p.vol=clamp(o.vol?p.vol*n.vol/o.vol:n.vol,0,1)}
  const insts=instMap(),B=songToScore(base,{k:L.k,insts,lines:false}),N=songToScore(now,{k:now.key??L.k,insts,lines:false}),ids=S.parts.filter(p=>p.src&&O.has(p.src)&&Q.has(p.src)).map(p=>p.src),part=(X,id)=>X.parts.find(p=>p.src===id),cells=(X,m,id)=>X===S?m.st[part(S,id).id]:X.measures[m]?.st[part(X,id).id];
  /* 曲名・調号・テンポ：ここで変えていなければ替える */
  if(was.name!==now.name){if(S.title===was.name){S.title=now.name;R.set.push("曲名")}else if(S.title!==now.name)R.kept.push("曲名")}
  if(now.key!=null&&now.key!==was.key){if(S.measures[0].key===L.k){R.set.push("調号");setBarAttr(S,0,"key",now.key);const at=attrs(S);S.measures.every((m,i)=>i&&m.key!=null?false:(Object.values(m.st).forEach(c=>c.forEach(x=>x.v.forEach(v=>v&&v.forEach(e=>{if(e.n){e.n.forEach(n=>Object.assign(n,spell(midiOf(n),at[i].key)));sortNotes(e)}})))),true))}else R.kept.push("調号")}
  {const a=B.measures[0].tempo,b=N.measures[0].tempo,c=S.measures[0].tempo,f=x=>[x.bpm,x.d,x.dots||0];if(was.bpm!==now.bpm||!same(f(a),f(b))||base!==was){if(base===was?same(f(a),f(c)):likeTempo(a,c)){S.measures[0].tempo={...b,txt:c.txt||""};if(was.bpm!==now.bpm)R.set.push("テンポ")}else if(!same(f(b),f(c)))R.kept.push("テンポ")}}
  /* 小節 */
  const{bs,ns,to,cn}=pair(B,N,ids),old=new Map(S.measures.filter(m=>m.src!=null).map(m=>[m.src,m])),taken=new Set(to),atB=attrs(B),atN=attrs(N),had=new Map(attrs(S).map((a,i)=>[S.measures[i],{src:S.measures[i].src,ts:a.ts,tempo:S.measures[i].tempo,tps:S.measures[i].tps}]));
  to.forEach((j,i)=>{const m=old.get(i);if(!m||j<0)return;if(bs[i]===ns[j])return;let ch=false,over=false;const key=attrs(S)[S.measures.indexOf(m)].key;
    for(const id of ids)cells(S,m,id).forEach((c,si)=>{const a=cells(B,i,id)[si],b=cells(N,j,id)[si],x=a?voiceSig(a.v[0]):"",y=b?voiceSig(b.v[0]):"";if(!b||x===y)return;const z=voiceSig(c.v[0]);if(z===y)return;ch=true;if(z!==x&&(!a||soundSig(c.v[0],cn[j])!==soundSig(a.v[0],cn[j])))over=true;c.v[0]=carryVoice(S,c.v[0],b.v[0],cn[j],key,R)});if(ch)R.ch++;if(over)R.over++});
  to.forEach((j,i)=>{if(!old.has(i)&&(j<0||bs[i]!==ns[j]))R.miss++});
  const gone=[];S.measures.forEach((m,i)=>{if(m.src==null)return;const j=to[m.src]??-1;if(j<0){gone.push(i);return}m.src=j});
  for(const i of gone.reverse()){R.del++;if(S.measures.length===1)delete S.measures[0].src;deleteMeasures(S,i,i)}
  const fill=(m,j,id,key)=>cells(S,m,id).forEach((c,si)=>{const b=cells(N,j,id)[si];if(b)c.v[0]=carryVoice(S,[],b.v[0],cn[j],key,R)});
  N.measures.forEach((_,j)=>{if(taken.has(j))return;let at=0;for(let k=j-1;k>=0&&!at;k--)at=S.measures.findIndex(m=>m.src===k)+1;const A=attrs(S)[Math.max(0,at-1)];if(!at&&S.measures[0].src==null&&WHOLE*A.ts.n/A.ts.d!==cn[j]){R.miss++;return}
    insertMeasures(S,at,1);const m=S.measures[at];m.src=j;for(const id of ids)fill(m,j,id,A.key);R.add++});
  /* 拍子の印：足した小節は曲のもの、届いた小節はここで変えていなければ曲のもの、ほかは今までのもの。前と同じところの印は消す */
  const at0=attrs(B0),eqTs=(a,b)=>a.n===b.n&&a.d===b.d,wasTs=i=>(i<from?at0:atB)[i].ts,moved=to.some((j,i)=>j>=0&&!eqTs(wasTs(i),atN[j].ts));
  if(R.add||R.del||moved){let run=null;for(const m of S.measures){const o=had.get(m),j=m.src;let w;if(!o)w=atN[j].ts;else if(o.src==null||j==null)w=o.ts;else{const a=wasTs(o.src),b=atN[j].ts;if(eqTs(a,b)||eqTs(b,o.ts))w=o.ts;else if(eqTs(a,o.ts)){w=b;tell("set","拍子")}else{w=o.ts;tell("kept","拍子")}}if(run&&same(run,w))delete m.ts;else m.ts=w;run=w}}
  /* 途中のテンポ：小節ごとに、ここで変えていなければ替える（1 小節目は、上で済んでいる） */
  S.measures.forEach(m=>{const o=had.get(m),j=m.src;if(o&&(o.src==null||j==null))return;const b=N.measures[j].tps,a=o&&B.measures[o.src].tps,c=o&&o.tps,put=L=>{if(L&&L.length)m.tps=L;else delete m.tps};
    if(!o)put(clone(b));else if(sameTps(a,c,base===was?sameTempo:likeTempo)){if(sameTps(b,c))put(c);else{put((b||[]).map(x=>({...x,txt:(c||[]).find(y=>Math.abs(y.t-x.t)<1)?.txt||""})));if(!sameTps(a,b,likeTempo))tell("set","途中のテンポ")}}else{put(c);if(!sameTps(a,b)&&!sameTps(b,c))tell("kept","途中のテンポ")}});
  S.measures.forEach((m,i)=>{if(!i)return;const o=had.get(m),j=m.src;if(o&&(o.src==null||j==null))return;const b=N.measures[j].tempo,a=o&&B.measures[o.src].tempo,c=o&&o.tempo;let w=c;if(!o)w=b&&{...b};else if(base===was?sameTempo(a,c):likeTempo(a,c)){if(!sameTempo(b,c)){w=b&&{...b,txt:c?.txt||""};if(o.src&&!likeTempo(a,b))tell("set","途中のテンポ")}}else if(!sameTempo(a,b)&&!sameTempo(b,c))tell("kept","途中のテンポ");if(w)m.tempo=w;else delete m.tempo});
  if(fresh.size){const at=attrs(S);S.measures.forEach((m,i)=>{if(m.src==null)return;for(const id of fresh)fill(m,m.src,id,at[i].key)})}
  prune(S);
  /* rit. と accel.：なくなったものを外し、新しいものを足す。変わっていないものは、ここで直した形のまま残す（付いていた音が入れ替わって外れたときだけ付け直す） */
  {const r0=songTempo(was,attrs(B0)).ramps,r1=songTempo(base,atB).ramps,T=songTempo(now,atN),key0=r0.map(r=>rampKey(r,attrs(B0))),key1=r1.map(r=>rampKey(r,atB,to)),keyN=T.ramps.map(r=>rampKey(r,atN));
    key0.forEach((k,i)=>{const s=spans0.get(k);if(!s||!S.spans.includes(s))return;const w=keyN.indexOf(key1[i]);if(w>=0){s.src=key1[i];/* 付いていた音符が替わったので、端を取り直す */Object.assign(s,rampEnds(S,T.ramps[w]))}else if(s.to===rampTo(r0[i])){S.spans=S.spans.filter(x=>x!==s);tell("set","途中のテンポ")}else{delete s.src;tell("kept","rit. と accel.")}});
    keyN.forEach((k,i)=>{const w=key1.indexOf(k);if(S.spans.some(s=>s.src===k)||w>=0&&!spans0.has(key0[w]))return;addRamp(S,T.ramps[i],k);if(w<0)tell("set","途中のテンポ")})}
  S.link={...L,tp:1,k:now.key??L.k,base:now};return R;
}
