/* =========================================================
   ScanScore からの受け取り（画面に依存しない）
   読み取った楽譜は、声部やスラーまで残る MusicXML で届く。直して戻ってきたときは、変わったところだけを替える。
   S.link = { key, app, doc, docName, sub, opts, scan: 1, base（最後に届いた楽譜の要点。scanMark） }
   ========================================================= */
/* 届いた MusicXML を楽譜にする。parts は ../applink.js の score() のパート（同じ順）。戻り値：{ S, skipped } */
function scanToScore(xml,parts){const r=readMusicXML(xml);r.S.parts.forEach((p,i)=>p.src=parts[i]?parts[i].id:"r"+i);r.S.measures.forEach((m,i)=>m.src=i);return r}

/* 声部の中身を 1 行の文字にする。音のある所だけを位置と一緒に並べ、休符の書き方の違いは見ない */
function voiceMark(v,cap){let t=0;const o=[],nt=n=>n.p+"a"+(n.a||0)+(n.t?"~":"");for(const e of v||[]){if(e.n)o.push([Math.round(t),e.d+".".repeat(e.dots||0),e.tu?e.tu.n+"/"+e.tu.m:"",e.n.map(nt).join("+"),(e.ar||[]).slice().sort().join("+"),(e.gr||[]).map(nt).join("+")].join(":"));t+=evTicks(e,cap)}return o.join(" ")}
const SCAN_BAR={ts:"拍子",len:"小節の長さ",key:"調号",rs:"反復",re:"反復",vo:"かっこ",bl:"小節線"},scanBar=m=>{const o={};for(const k in SCAN_BAR)if(m[k]!==undefined)o[k]=clone(m[k]);return o},scanTempo=x=>[x.bpm,x.d,x.dots||0];
/* 楽譜の要点。届いたときのものを残しておき、次に届いたもの・今の楽譜と比べる */
function scanMark(S){
  const ix=buildIndex(S),pos=id=>{const o=ix.map.get(id);return[o.mi,o.pi,o.si,o.vi,Math.round(o.t)]};
  return{title:S.title,composer:S.composer,tempo:scanTempo(S.measures[0].tempo),parts:S.parts.map(p=>({id:p.src,name:p.name,inst:p.inst,staves:p.staves})),
    bars:S.measures.map((m,i)=>({cap:ix.at[i].cap,at:scanBar(m),st:S.parts.map(p=>m.st[p.id].map(c=>({c:c.clef||"",v:Array.from({length:VOICES},(_,k)=>voiceMark(c.v[k],ix.at[i].cap))})))})),
    spans:S.spans.filter(s=>ix.map.has(s.a)&&ix.map.has(s.b)).map(s=>[s.type,...pos(s.a),...pos(s.b)])}}

/* 新しい声部 nu を、今の声部 cur の番号と、ここで足した歌詞・強弱・コードなどを引き継いで作る。mine は、ここでも音を直していたか */
function carryScan(S,cur,nu,cap0,cap,mine,R){
  const at=new Map(),tu=new Map(),used=new Set(),own=["ch","dy","tx","rn","fb","ly"];let t=0;for(const e of cur){at.set(Math.round(t),e);t+=evTicks(e,cap0)}t=0;
  const out=nu.map(x=>{const e=clone(x),o=at.get(Math.round(t));t+=evTicks(x,cap);e.id=o?o.id:nid(S);for(let u=e.tu;u;u=u.up){if(!tu.has(u.i))tu.set(u.i,nid(S));u.i=tu.get(u.i)}if(!o)return e;used.add(o);
    for(const k of["ch","dy","tx","rn","fb"])if(o[k])e[k]=clone(o[k]);if(!e.r!==!o.r){if(o.ly)R.lost++;return e}
    for(const k of["ly","stem","bm","hid","tr","tp","xs","adj",...(mine?["ar","gr","gs"]:[])])if(o[k]&&!e[k])e[k]=clone(o[k]);
    if(e.n)for(const n of e.n){const h=o.n.find(q=>midiOf(q)===midiOf(n));if(h)for(const k of["ac","fg","s","bd","x","hm"])if(h[k])n[k]=clone(h[k])}return e});
  for(const e of cur)if(!used.has(e)&&own.some(k=>e[k]))R.lost++;return out}

/* 直して戻ってきた楽譜 N（scanToScore の S）を、今の楽譜 S0 に反映する。小節・声部ごとに、前に届いたもの・今のもの・届いたものを比べ、
   ScanScore で変わったところだけを替える。両方で変えた音は、ScanScore に合わせて over に数える。小節の印は、ここで変えたものを残す。
   戻り値は mergeSong と同じ形。パートの分け方が変わったときと、小節の長さが合わなくなるときは、何も変えずに null */
function mergeScan(S0,N){
  const W=S0.link.base,Z=scanMark(N),R={ch:0,add:0,del:0,over:0,miss:0,lost:0,partAdd:0,partDel:0,set:[],kept:[],old:0},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),tell=(k,s)=>{if(!R[k].includes(s))R[k].push(s)},shape=X=>X.parts.map(p=>[p.id,p.staves]);
  if(!Array.isArray(W.bars)||!Array.isArray(W.parts)||!Array.isArray(W.spans)||!same(shape(W),shape(Z)))return null;
  const S=clone(S0),three=(w,z,c,name,put)=>{if(same(w,z)||same(z,c))return;if(same(w,c)){put();tell("set",name)}else tell("kept",name)},PS=Z.parts.map(z=>S.parts.find(p=>p.src===z.id)),f=S.measures[0];
  three(W.title,Z.title,S.title,"曲名",()=>S.title=N.title);three(W.composer,Z.composer,S.composer,"作曲者",()=>S.composer=N.composer);three(W.tempo,Z.tempo,scanTempo(f.tempo),"テンポ",()=>f.tempo={...clone(N.measures[0].tempo),txt:f.tempo.txt||""});
  PS.forEach((p,i)=>{if(!p)return;const w=W.parts[i],z=Z.parts[i];three(w.name,z.name,p.name,"パート名",()=>p.name=z.name);three(w.inst,z.inst,p.inst,"楽器",()=>{p.inst=z.inst;p.abbr=N.parts[i].abbr;if(!TABS[p.inst]||p.staves>1){delete p.tab;delete p.tun;delete p.capo}})});
  const sum=b=>b.cap+"|"+JSON.stringify(b.st.map(x=>x.map(c=>c.v))),ws=W.bars.map(sum),zs=Z.bars.map(sum),to=alignBars(ws,zs,true),taken=new Set(to),at0=attrs(S),old=new Map();S.measures.forEach((m,i)=>{if(m.src!=null)old.set(m.src,{m,cap:at0[i].cap})});
  /* 小節の印は、小節を足し引きしたあとでまとめて付け直す。ここで変えたものは、今の値のまま残す */
  const had=new Map(S.measures.map(m=>[m,{at:scanBar(m),w:m.src!=null&&W.bars[m.src]?W.bars[m.src].at:null}])),tempo=f.tempo;
  const cells=(m,pi)=>PS[pi]?m.st[PS[pi].id]:[],put=(c,vi,v)=>{while(c.v.length<vi)c.v.push(null);c.v[vi]=v},len=(v,cap)=>v.reduce((a,e)=>a+evTicks(e,cap),0);
  to.forEach((j,i)=>{const q=old.get(i);if(!q||j>=0&&q.cap!==W.bars[i].cap){if(j<0||ws[i]!==zs[j])R.miss++;return}if(j<0)return;const{m,cap}=q,w=W.bars[i],z=Z.bars[j];let ch=false,over=false;
    N.parts.forEach((np,pi)=>cells(m,pi).forEach((c,si)=>{const nc=N.measures[j].st[np.id][si],wc=w.st[pi][si],zc=z.st[pi][si];if(!nc||!wc)return;
      three(wc.c,zc.c,c.clef||"","音部記号",()=>{if(zc.c)c.clef=zc.c;else delete c.clef;ch=true});
      for(let vi=0;vi<VOICES;vi++){const v=c.v[vi],now=voiceMark(v,cap),fits=!v||Math.abs(len(v,z.cap)-z.cap)<1;if((wc.v[vi]===zc.v[vi]||now===zc.v[vi])&&fits)continue;const mine=now!==wc.v[vi];
        put(c,vi,nc.v[vi]?carryScan(S,v||[],nc.v[vi],cap,z.cap,mine,R):vi?null:[restBar(S)]);ch=true;if(mine&&now!==zc.v[vi])over=true}}));
    if(ch)R.ch++;if(over)R.over++});
  const gone=[];S.measures.forEach((m,i)=>{if(m.src==null)return;const j=to[m.src]??-1;if(j<0)gone.push(i);else m.src=j});
  for(const i of gone.reverse()){R.del++;if(S.measures.length===1){delete S.measures[0].src;had.delete(S.measures[0])}deleteMeasures(S,i,i)}
  Z.bars.forEach((z,j)=>{if(taken.has(j))return;let at=0;for(let k=j-1;k>=0&&!at;k--)at=S.measures.findIndex(m=>m.src===k)+1;insertMeasures(S,at,1);const m=S.measures[at];m.src=j;R.add++;
    N.parts.forEach((np,pi)=>cells(m,pi).forEach((c,si)=>{const nc=N.measures[j].st[np.id][si];if(!nc)return;if(nc.clef)c.clef=nc.clef;else delete c.clef;nc.v.forEach((v,vi)=>{if(v)put(c,vi,carryScan(S,[],v,z.cap,z.cap,false,R))})}))});
  for(const m of S.measures){const h=had.get(m),z=m.src!=null&&Z.bars[m.src]?Z.bars[m.src].at:null;for(const k in SCAN_BAR){let v;if(!h)v=z&&z[k];else if(!z||!h.w)v=h.at[k];else{v=h.at[k];three(h.w[k],z[k],h.at[k],SCAN_BAR[k],()=>v=z[k])}if(v===undefined)delete m[k];else m[k]=clone(v)}}
  const g=S.measures[0],a0=attrs(N)[0];g.ts=g.ts||clone(a0.ts);if(g.key==null)g.key=a0.key;g.tempo=g.tempo||tempo;
  const at=attrs(S);if(!S.measures.every((m,i)=>S.parts.every(p=>m.st[p.id].every(c=>c.v.every(v=>!v||Math.abs(len(v,at[i].cap)-at[i].cap)<1)))))return null;
  S.measures.forEach((_,i)=>tidy(S,i));prune(S);
  /* スラーと 8va：届いたものどうしを比べ、増えた線を足して、なくなった線を外す */
  {const ix=buildIndex(S),mi=new Map(S.measures.map((m,i)=>[m.src,i])),find=(m,pi,si,vi,t)=>PS[pi]&&(ix.seq[S.parts.indexOf(PS[pi])+"."+si+"."+vi]||[]).find(o=>o.mi===mi.get(m)&&Math.abs(o.t-t)<1),ends=s=>[find(...s.slice(1,6)),find(...s.slice(6))].map(o=>o&&o.e.id),has=(s,[a,b])=>x=>x.type===s[0]&&x.a===a&&x.b===b;
    const was=new Map(W.spans.map(s=>{const q=s.slice();q[1]=to[s[1]];q[6]=to[s[6]];return[q.join(),q]})),now=new Set(Z.spans.map(s=>s.join()));
    for(const[k,s]of was)if(!now.has(k)){const e=ends(s),n=S.spans.length;if(e[0]&&e[1])S.spans=S.spans.filter(x=>!has(s,e)(x));if(S.spans.length<n)tell("set","スラーなどの線")}
    for(const s of Z.spans)if(!was.has(s.join())){const e=ends(s);if(e[0]&&e[1]&&!S.spans.some(has(s,e))){S.spans.push({id:nid(S),type:s[0],a:e[0],b:e[1]});tell("set","スラーなどの線")}}
    prune(S)}
  for(const k of Object.keys(S0))delete S0[k];Object.assign(S0,S,{link:{...S.link,base:Z}});return R}
