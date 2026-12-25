/* =========================================================
   演奏 → 楽譜（画面に依存しない）
   MIDI キーボードで録った音を、選んだ細かさにそろえて、1 つの声部に置く
   ========================================================= */
const TAKE0={grid:16,tri:true,len:"close",split:true,count:1,click:true,back:true};
/* 設定を、決まった値だけにする */
const takeOpts=(o={})=>({grid:[4,8,16,32].includes(o.grid)?o.grid:TAKE0.grid,tri:o.tri!==false,len:["play","close","full"].includes(o.len)?o.len:TAKE0.len,split:o.split!==false,count:[0,1,2].includes(o.count)?o.count:TAKE0.count,click:o.click!==false,back:o.back!==false});
/* 録音のあいだ鳴らす楽譜：反復とジャンプを外して、小節の番号と時刻がまっすぐ対応するようにし、後ろに空の小節を足す。
   from から後ろの、録音先の声部は鳴らさない。back が false なら、ほかのパートも鳴らさない */
function takeBacking(S,{pi,staves,vi,from,back=true,extra=200}){
  const T=clone(S);for(const m of T.measures)for(const k of["rs","re","vo","jump","mark"])delete m[k];T.spans=T.spans.filter(s=>SPAN_FAM[s.type]==="tempo"||back);
  T.measures.forEach((m,mi)=>T.parts.forEach((p,i)=>m.st[p.id].forEach((c,si)=>c.v.forEach((L,v)=>{if(!L||back&&!(i===pi&&staves.includes(si)&&v===vi&&mi>=from))return;for(const e of L)if(e.n){delete e.n;delete e.gr;delete e.tr;delete e.tp;delete e.xs;e.r=1}}))));
  for(let i=0;i<extra;i++)T.measures.push(emptyMeasure(T));prune(T);return T}
/* 小節の中の t から長さ len を、拍に沿った書ける長さに分ける。2 つ以上なら、タイでつなぐ */
function beatSplit(t,len,ts){
  const out=[],comp=isCompound(ts),B=comp?WHOLE/ts.d*3:0;while(len>=GRID-1e-6){const room=B?t%B:0;let s=SHAPES.find(x=>{if(x.t>len+1e-6||x.dots>1)return false;const u=WHOLE/x.d;if(B)return room===0?x.t%B===0||x.t<B:x.t<=B-room+1e-6&&t%Math.min(u,PPQ/2)===0;return t%(x.dots?u*2:u)===0||x.d===2&&!x.dots&&ts.n===3&&t%PPQ===0||x.d===4&&!x.dots&&t%PPQ===PPQ/2&&t%(PPQ*2)===PPQ/2});if(!s)s=SHAPES.find(x=>!x.dots&&x.t<=len+1e-6);if(!s)break;out.push(s);t+=s.t;len-=s.t}return out}
/* notes = [{ m 高さ, s 始まり, e 終わり（どちらも楽譜の位置）, v }]。o は takeOpts。
   戻り値：それぞれの段の、そろえたあとの並び [{ a, b, notes: [{m, more 次へ続く}] }] と、拍ごとの 3 連符の種類 tri（拍の位置 → 0・3・6） */
function quantTake(notes,at,o){
  const G=WHOLE/o.grid,end=total(at),tri=new Map(),N=notes.map(n=>({...n,s:Math.max(0,n.s)})).filter(n=>n.s<end),near=(v,g)=>Math.abs(v-Math.round(v/g)*g),beatOf=t=>Math.floor(t/PPQ+1e-6),
    canTri=b=>{const p=b*PPQ,mi=measureAt(at,p+1),t=p-at[mi].abs;return t>=0&&t%PPQ===0&&t+PPQ<=at[mi].cap+1e-6&&!isCompound(at[mi].ts)};
  /* 拍ごとに、まっすぐか 3 連符かを決める。拍の終わりぎわの音は次の拍に入れる */
  if(o.tri){const by=new Map();for(const n of N){const b=beatOf(n.s+Math.min(G,PPQ/6)/2),x=n.s-b*PPQ;if(!by.has(b))by.set(b,[]);by.get(b).push(x)}
    for(const[b,X]of by){if(!canTri(b))continue;const off=X.filter(x=>x>PPQ/12&&x<PPQ*11/12);if(!off.length)continue;const err=g=>X.reduce((a,x)=>a+near(x,g),0)/X.length,g=G<=PPQ?Math.min(G,PPQ/2):PPQ,s=err(g),t3=err(PPQ/3),t6=o.grid>=16?err(PPQ/6):Infinity;
      /* 3 連符とみなすのは、まっすぐに寄せるより、ずれがはっきり小さいときだけ */if(t3<s*.55&&s>PPQ*.03)tri.set(b,3);else if(t6<s*.5&&s>PPQ*.02&&off.length>=2)tri.set(b,6)}}
  const step=b=>tri.get(b)?PPQ/tri.get(b):G,snap=t=>{const b=beatOf(t+1),g=step(b);if(g===G&&G>PPQ)return Math.round(t/G)*G;const x=b*PPQ+Math.round((t-b*PPQ)/g)*g;return tk(Math.min(x,g===G?Infinity:(b+1)*PPQ))};
  /* そろえる。長さは、少なくとも 1 目盛り */
  const Q=N.map(n=>{const a=snap(n.s);let b=snap(n.e);if(b<=a+1)b=tk(a+step(beatOf(a+1)));return{m:n.m,v:n.v,a,b,raw:n.e-n.s}}).filter(n=>n.a<end-1).sort((x,y)=>x.a-y.a||x.m-y.m),on=[...new Set(Q.map(n=>n.a))];
  for(const n of Q){const next=on.find(a=>a>n.a+1)??Infinity,g=Math.max(G,PPQ/2);
    if(o.len==="full")n.b=next===Infinity?n.b:next;else if(o.len==="close"){/* 指の離れぎわの重なりと、短いすき間をならす */if(n.b>next&&n.b-next<=Math.min(g,n.raw*.35))n.b=next;else if(n.b<next&&next-n.b<=g&&next-n.b<=(n.b-n.a)*1.01)n.b=next}
    else if(n.b>next&&n.b-next<=G&&n.b-next<=n.raw*.2)n.b=next}
  /* 長さ「次の音まで」と「すき間を詰める」の最後の音は、拍の終わりまで伸ばす */if(o.len!=="play"&&on.length)for(const n of Q)if(n.a===on[on.length-1]){const e=Math.ceil(n.b/PPQ-1e-6)*PPQ;if(e-n.b<=n.b-n.a)n.b=e}
  /* 同じ高さが重なったら、前の音を切る */const last=new Map();for(const n of Q){const p=last.get(n.m);if(p&&p.b>n.a){if(p.a===n.a){p.b=Math.max(p.b,n.b);n.dead=1;continue}p.b=n.a}last.set(n.m,n)}
  const L=Q.filter(n=>!n.dead).map(n=>({...n,b:Math.min(n.b,end)})),cut=[...new Set(L.flatMap(n=>[n.a,n.b]))].sort((x,y)=>x-y),segs=[];
  for(let i=0;i+1<cut.length;i++){const a=cut[i],b=cut[i+1];if(b-a<1)continue;const S=L.filter(n=>n.a<=a+.5&&n.b>=b-.5);if(S.length)segs.push({a,b,notes:S.map(n=>({m:n.m,more:n.b>b+.5}))})}
  return{segs,tri}}
/* 録った音を楽譜に置く。loc = { pi, si, vi, mi（録り始めの小節）}。戻り値：{ ids 置いた音符, bars 小節の数, end 最後の小節 }（音がなければ null） */
function putTake(S,loc,notes,opts){
  const o=takeOpts(opts),part=S.parts[loc.pi],drum=isDrum(part),two=part.staves===2&&o.split,at0=attrs(S),from=at0[Math.min(loc.mi,at0.length-1)].abs;let L=notes.filter(n=>n.e>from&&n.m>=12&&n.m<=119).map(n=>({...n,s:Math.max(from,n.s)}));
  if(drum)L=L.map(n=>({...n,d:drumFromMidi(n.m)})).filter(n=>n.d).map(n=>({...n,m:noteMidi(part,n.d),e:Math.min(n.e,n.s+PPQ/2)}));if(!L.length)return null;
  const last=Math.max(...L.map(n=>n.s))+1;while(total(attrs(S))<=last)addMeasure(S);const at1=attrs(S),room=at1[measureAt(at1,last)];while(total(attrs(S))<Math.max(...L.map(n=>n.e))-PPQ/4&&total(attrs(S))<room.abs+room.cap*9)addMeasure(S);
  const at=attrs(S),ids=[],hands=two?[[0,L.filter(n=>n.m>=60)],[1,L.filter(n=>n.m<60)]]:[[loc.si,L]],R=hands.map(([si,ns])=>({si,...quantTake(ns,at,o)})),stop=Math.max(...R.flatMap(r=>r.segs.map(s=>s.b))),end=at[measureAt(at,stop-1)],to=end.abs+end.cap;
  for(const{si,segs,tri}of R){
    clearRange(S,loc.pi,si,loc.vi,from,to-from);
    const chord=s=>({n:s.notes.map(n=>{const p=drum?drumFromMidi(n.m):spell(n.m,at[measureAt(at,s.a+1)].key);return n.more?{...p,t:1}:{...p}}).sort((a,b)=>a.p-b.p||a.a-b.a)}),part_=(s,a,b)=>({...s,a,b,notes:b<s.b-.5?s.notes.map(n=>({...n,more:true})):s.notes});
    /* 3 連符の拍は、その拍だけを 1 つの連符にする */
    for(const[b,k]of tri){const p=b*PPQ,W=segs.filter(s=>s.a<p+PPQ-1&&s.b>p+1);if(!W.length||W.some(s=>s.a<=p+1&&s.b>=p+PPQ-1))continue;const u=PPQ/k,d=k===3?8:16,tu={i:0,n:k,m:k===3?2:4,d},ev=[];let c=0;const add=(x,n)=>{let r=n;while(r>0){const q=SHAPES.find(z=>z.dots<2&&z.t<=r*WHOLE/d);const e={d:q.d,tu,...(q.dots?{dots:q.dots}:{}),...(x?clone(x):{r:1})};r-=q.t/(WHOLE/d);if(x&&r>0)e.n.forEach(z=>z.t=1);ev.push(e)}};
      for(const s of W){const a=Math.max(0,Math.round((s.a-p)/u)),z=Math.min(k,Math.round((s.b-p)/u));if(z<=a)continue;if(a>c)add(null,a-c);add(chord(part_(s,s.a,Math.min(s.b,p+PPQ))),z-a);c=z}if(c<k)add(null,k-c);const map=new Map();ev.forEach((e,i)=>e.id="t"+i);if(putTuplet(S,loc.pi,si,loc.vi,p,ev,false,map))for(const e of ev)if(e.n)ids.push(map.get(e.id))}
    const inTri=t=>{const b=Math.floor(t/PPQ+1e-3),W=tri.has(b)&&segs.filter(s=>s.a<(b+1)*PPQ-1&&s.b>b*PPQ+1);return W&&W.length&&!W.some(s=>s.a<=b*PPQ+1&&s.b>=(b+1)*PPQ-1)?(b+1)*PPQ:0};
    for(const s of segs){let p=s.a;while(p<s.b-1){const z=inTri(p+1);if(z){p=z;continue}const mm=measureAt(at,p+.5);let e=Math.min(s.b,at[mm].abs+at[mm].cap);for(let b=Math.floor(p/PPQ+1e-3)+1;b*PPQ<e-1;b++)if(inTri(b*PPQ+1)){e=b*PPQ;break}
        let q=p;const c=chord(part_(s,p,e)),sh=beatSplit(p-at[mm].abs,e-p,at[mm].ts);sh.forEach((x,i)=>{const ev=clone(c);if(i<sh.length-1)ev.n.forEach(n=>n.t=1);ev.d=x.d;if(x.dots)ev.dots=x.dots;const r=putEvent(S,{mi:mm,pi:loc.pi,si,vi:loc.vi,t:q-at[mm].abs},ev,{flat:true,grow:false});if(r)ids.push(r.id);q+=x.t});p=e}}}
  prune(S);return{ids,bars:measureAt(at,stop-1)-loc.mi+1,end:measureAt(at,stop-1)}}
