/* 音符の長さから、拍の位置と声部を決める。4 分音符 = 5040（2〜10 連符で割り切れる） */
const TQ=5040,WHOLE=TQ*4;
const baseDur=(d,dots)=>{const v=WHOLE/d;return dots===2?v*1.75:dots===1?v*1.5:v},evDur=e=>{const v=baseDur(e.d,e.dots||0);return e.tu?Math.round(v*e.tu[1]/e.tu[0]):v};
const capOf=ts=>ts?WHOLE*ts.n/ts.d:0;
let uid=1;const newId=()=>'e'+(uid++).toString(36);

/** 連符のまとまりの候補。{ev:[番号], r:[3,2], cost} */
function tupletGroups(ev,hints,s,opt){
  const G=[],rows=new Map(),used=new Set();ev.forEach((e,i)=>{if(!e.g&&!e.mr){if(!rows.has(e.row))rows.set(e.row,[]);rows.get(e.row).push(i)}});
  for(const e of ev)if(e.tuFix!==undefined&&!e.g){/* 利用者が決めたもの */const k=e.tuFix&&e.tuFix.id;if(!k)continue;let g=G.find(g=>g.id===k);if(!g)G.push(g={id:k,ev:[],r:e.tuFix.r,cost:-9,fix:1});g.ev.push(ev.indexOf(e));used.add(ev.indexOf(e))}
  const fit=(L,n)=>{const t=L.reduce((a,i)=>a+baseDur(ev[i].d,ev[i].dots||0),0),m=Math.min(...L.map(i=>baseDur(ev[i].d,0)));for(const u of[m,m*2,m/2])if(Math.abs(t/u-n)<1e-6)return u;return 0};
  const ok=i=>ev[i].tuFix===undefined&&!used.has(i);
  for(const h of[...hints].sort((a,b)=>b.p-a.p)){const L=(rows.get(h.row)||[]).filter(ok);let best=null;const ns=h.k==='tup3'?[3]:[5,6,7,9];
    for(let a=0;a<L.length;a++)for(let b=a+1;b<Math.min(L.length,a+9);b++){const w=L.slice(a,b+1);for(const n of ns){const u=fit(w,n);if(!u)continue;const c=(ev[w[0]].x+ev[w[w.length-1]].x)/2,dx=Math.abs(c-h.x)/s;if(dx>1.7)continue;const bm=w.every(i=>ev[i].bm&&ev[i].bm===ev[w[0]].bm),part=ev.some((e,i)=>e.bm&&!w.includes(i)&&w.some(j=>ev[j].bm===e.bm));const sc=dx+(bm?0:.5)+(part?.7:0)+(w.length===n?0:.25);if(!best||sc<best.sc)best={sc,w,n}}}
    if(best){best.w.forEach(i=>used.add(i));G.push({ev:best.w,r:[best.n,best.n===3?2:4],cost:-.4,no:1.3*h.p,hint:1})}}
  {const by=new Map();let first=1;ev.forEach((e,i)=>{if(e.bm&&!e.g&&ok(i)){const k=e.row+'.'+e.bm;if(!by.has(k))by.set(k,[]);by.get(k).push(i)}});for(const L of by.values())if((L.length===3||L.length===6)&&!(opt.compound&&ev[L[0]].d===8)&&L.every(i=>ev[i].d===ev[L[0]].d&&!ev[i].dots)){for(let k=0;k<L.length;k+=3){G.push({ev:L.slice(k,k+3),r:[3,2],cost:first?(opt.trip?1.1:2.3):.4,no:0});first=0}}}
  return G}

/** 1 小節を解く。ev には row・x・d・dots・sd・bm が入っている。結果は on（始まり）・v（声部）・tu・（直したときは）d・dots */
function solveBar(ev,cap,s,hints=[],opt={}){
  /* まず狭く探し、きれいに解けなければ広く探す */
  if(!opt.beam){const r=solveBar(ev,cap,s,hints,{...opt,beam:14,plain:1});if(!r.why.some(w=>w!=='faint'))return r;for(const e of ev)if(e.o&&!e.fix&&e.on!==undefined){[e.d,e.dots]=e.o;delete e.o}opt={...opt,beam:36}}
  const real=ev.filter(e=>!e.g);for(const e of ev){e.mr=0;e.on=0;delete e.gone}
  let rows=[...new Set(real.map(e=>e.row))];
  /* 小節に 1 つだけの全休符は、1 小節の休み */
  for(const r of rows){const L=real.filter(e=>e.row===r);if(L.length===1&&L[0].k==='r'&&L[0].d===1&&!L[0].dots)L[0].mr=1;
    /* ほかの声部といっしょの全休符も、その声部の 1 小節の休み */
    else for(const e of L)if(e.k==='r'&&e.d===1&&!e.dots&&!e.fix&&cap&&(cap!==WHOLE||e.x-Math.min(...L.map(q=>q.x))>s*1.2))e.mr=2}
  const L=real.filter(e=>!e.mr).sort((a,b)=>a.x-b.x);if(!L.length)return{cost:0,len:cap||0,cap,why:[]};rows=rows.filter(r=>L.some(e=>e.row===r));
  const ix=new Map(L.map((e,i)=>[e,i])),G=tupletGroups(L,hints,s,opt),gOf=new Map();G.forEach((g,k)=>g.ev.forEach(i=>gOf.set(i,k)));
  /* 同じ時刻に鳴るものを、縦の列にまとめる */
  const cols=[];for(const e of L){const c=cols[cols.length-1],w=opt.tight?.6:1;if(c&&(e.x-c[0].x<s*.7*w||c.every(o=>e.x-o.x<s*(o.row===e.row?.98:.7)*w)))c.push(e);else cols.push([e])}
  /* 利用者が長さを決めた小節では、勝手に直さない */
  const strict=L.some(e=>e.fix),alts=L.map((e,i)=>{const b=baseDur(e.d,e.dots||0),A=[[b,0,null]];if(e.fix)return A;const q=(d,t,c,soft)=>{if(d>=1&&d<=64)A.push([baseDur(d,t),c,[d,t,soft?.5:1]])};
    if(e.dots)q(e.d,0,1.2+(e.dp||.7)*1.2,e.dp<.6);else q(e.d,1,2.2);
    if(e.k==='r'){if(e.d===1)q(2,0,1.4);if(e.d===2)q(1,0,1.6);if(e.d>=8){q(e.d*2,0,2.5);q(e.d/2,0,2.5)}}else if(e.d>=8){const w=e.lone?1.4:e.fp!=null&&e.d===8?1+1.7*e.fp:2.4;q(e.d/2,e.dots||0,w);q(e.d*2,e.dots||0,2.6)}else if(e.d===4){q(8,0,3.1);q(2,0,2.9)}else if(e.d===2){q(4,0,2.8);q(1,0,3)}else q(2,0,2.6);
    return A});
  const M=opt.beam;let S=[{T:-1,V:rows.map(()=>[]),c:0,tu:{},p:null}];const rIx=new Map(rows.map((r,i)=>[r,i]));
  for(const col of cols){const N=new Map();
    for(const st of S){const Ts=new Set();if(st.T<0)Ts.add(0);else for(let r=0;r<rows.length;r++){if(!st.V[r].length&&col.some(e=>rIx.get(e.row)===r)&&0>st.T)Ts.add(0);for(const v of st.V[r])if(v.e>st.T)Ts.add(v.e)}
      let cand=[...Ts].sort((a,b)=>a-b).slice(0,5).map(T=>[T,0]);if(st.T>=0){const pc=cols[cols.indexOf(col)-1],far=pc&&col[0].x-pc[0].x>s*1.35;cand.push([st.T,far?3.6:2.6]);/* 休符の見落としで、どの声部の終わりとも合わないとき */if(!opt.plain&&far)for(const g of[TQ/4,TQ/2])if(!Ts.has(st.T+g))cand.push([st.T+g,1.5])}
      for(const[T,tc]of cand){if(cap&&T>=cap)continue;
        let part=[{V:st.V,c:st.c+tc,tu:st.tu,as:null}];
        for(const e of col){const i=ix.get(e),r=rIx.get(e.row),g=gOf.get(i),nx=[];
          for(const q of part){const vs=q.V[r],opts=[];const taken=new Set();for(let a=q.as;a;a=a.n)if(a.r===r)taken.add(a.v);
            vs.forEach((v,k)=>{if(taken.has(k))return;let c=0;if(v.e>T)return;if(v.e<T)c+=1.7+(T-v.e)/TQ*.35;if(e.sd&&v.sd&&e.sd!==v.sd)c+=vs.length>1?.9:.06;if(e.bm&&v.bm!==e.bm&&vs.some(o=>o!==v&&o.bm===e.bm))c+=4;if(e.vd&&v.f)c+=e.vd===v.f?0:15;opts.push([k,c])});
            if(vs.length<(opt.voices||3)){let c=vs.length?(vs.length===1?1.0:2.4):0;if(T>0)c+=.8+T/TQ*.2;if(vs.length&&e.sd&&vs.every(v=>v.sd===e.sd))c+=1;if(e.vd&&vs.some(v=>v.f===e.vd&&v.e<=T))c+=15;if(e.vd&&vs.length&&!vs.some(v=>v.f===e.vd))c=Math.min(c,.2);if(e.bm&&vs.some(o=>o.bm===e.bm))c+=4;opts.push([vs.length,c])}
            /* 自信の低い記号は、ないものとしてみる */
            if(!strict&&!opt.plain&&!e.bm&&e.p<.62&&e.src!==0)nx.push({V:q.V,c:q.c+(e.k==='r'?.9:1.5)+2.2*e.p,tu:q.tu,as:{r,v:-1,i,T,t:-1,n:q.as}});
            const tus=g===undefined?[[0,0]]:q.tu[g]!==undefined?[[q.tu[g],0]]:[[1,G[g].cost],[0,G[g].fix?50:G[g].no]];
            for(const[k,vc]of opts)for(const[t,uc]of tus)for(const[du,ac,set]of(t?alts[i].slice(0,1):alts[i])){let dd=t?Math.round(du*G[g].r[1]/G[g].r[0]):du,c=q.c+vc+uc+ac;const E=T+dd;if(cap&&E>cap+1)c+=3+(E-cap)/TQ*.4;if(c>st.c+14)continue;
              const V=q.V.slice();V[r]=vs.slice();V[r][k]={e:E,sd:e.sd||(V[r][k]?V[r][k].sd:0),bm:e.bm||0,f:e.vd||(V[r][k]?V[r][k].f:0)||0,s:V[r][k]?V[r][k].s:T};nx.push({V,c,tu:g===undefined||q.tu[g]!==undefined?q.tu:{...q.tu,[g]:t},as:{r,v:k,i,T,t:t?g:-1,set,n:q.as}})}}
          nx.sort((a,b)=>a.c-b.c);part=nx.slice(0,opt.plain?8:16)}
        for(const q of part){let key=T+'|';for(const v of q.V){for(const o of v)key+=o.e+':'+o.sd+o.f+',';key+='/'}for(const g in q.tu)key+=g+q.tu[g];const o=N.get(key);if(!o||o.c>q.c)N.set(key,{T,V:q.V,c:q.c,tu:q.tu,p:{as:q.as,p:st.p}})}}}
    S=[...N.values()].sort((a,b)=>a.c-b.c).slice(0,M);if(S.length){const lim=S[0].c+8;while(S.length>1&&S[S.length-1].c>lim)S.pop()}if(!S.length)break}
  if(!S.length&&opt.last){/* どうしても解けないときは、左から順に並べる */let t=0;for(const c of cols){for(const e of c){e.on=t;e.v=0;e.tu=null;e.tid=null}const vs=new Map();for(const e of c){e.v=vs.get(e.row)||0;vs.set(e.row,e.v+1)}t+=Math.min(...c.map(evDur))}return{cost:99,len:t,why:['order']}}
  if(!S.length)return solveBar(ev,cap,s,hints,{...opt,tight:1,last:1,voices:4});
  let best=null;for(const q of S){let c=q.c,ends=q.V.filter(v=>v.length).map(v=>Math.max(...v.map(o=>o.e))),mx=Math.max(...ends);const tg=cap||mx;if(cap&&mx<cap&&ends.every(e=>e===mx))c+=opt.first?.3:3.2;else for(const e of ends)if(e!==tg)c+=2.2+Math.min(2,Math.abs(e-tg)/TQ*.4);q.V.forEach(v=>{if(v.length>1)for(const o of v){const m=Math.max(...v.map(o=>o.e));if(o.e!==m)c+=.9}});if(!best||c<best.c)best={c,q,mx}}
  /* 書き戻す */
  const R=[];for(let p=best.q.p;p;p=p.p)for(let a=p.as;a;a=a.n)R.push(a);let changed=0;
  for(const a of R){const e=L[a.i];if(a.v<0){e.gone=1;e.on=a.T;e.v=0;changed+=e.p<.5?.5:1;continue}e.on=a.T;e.v=a.v;e.tu=null;e.tid=null;if(a.t>=0){e.tu=G[a.t].r;e.tid=G[a.t].id||'t'+a.t+'.'+e.row}if(a.set){if(!e.o)e.o=[e.d,e.dots||0];e.d=a.set[0];e.dots=a.set[1];changed+=a.set[2]}}
  /* 声部の番号は、上の声部を 0 にする */
  for(const r of rows){const E=L.filter(e=>e.row===r&&!e.gone),vs=[...new Set(E.map(e=>e.v))];if(vs.length<2)continue;const sc=v=>{const q=E.filter(e=>e.v===v);return q.reduce((t,e)=>t+(e.sd||0)*6+(e.vd||0)*50+(e.h.length?e.h.reduce((a,h)=>a+h.p,0)/e.h.length:4),0)/q.length};const o=vs.map(v=>[v,sc(v)]).sort((a,b)=>b[1]-a[1]).map(x=>x[0]);for(const e of E)e.v=o.indexOf(e.v)}
  for(const e of real)if(e.mr===2){const V=L.filter(q=>q.row===e.row).map(q=>q.v);e.v=V.length?Math.max(...V)+1:0;e.mr=1}
  /* 確かめてほしい理由：長さを直した、すき間がある、小節の長さと合わない、連符を推し量った、自信のない符頭 */
  const why=[];if(changed>=1)why.push('dur');if(opt.last)why.push('order');best.q.V.forEach((v,r)=>{if(!v.length)return;const e=Math.max(...v.map(o=>o.e));if(cap?(Math.abs(e-cap)>1&&!(opt.first&&e===best.mx&&best.q.V.every(u=>Math.max(...u.map(o=>o.e))===e))):e!==best.mx)why.push('len')});
  for(const g of new Set(R.filter(a=>a.t>=0).map(a=>a.t)))if(!G[g].hint&&!G[g].fix)why.push('tup');
  for(const r of rows){const E=L.filter(e=>e.row===r&&!e.gone),by={};for(const e of E)(by[e.v]=by[e.v]||[]).push(e);const vs=Object.values(by);vs.forEach(q=>{q.sort((a,b)=>a.on-b.on);let t=vs.length>1?q[0].on:0;for(const e of q){if(e.on>t+1)why.push('gap');t=e.on+evDur(e)}})}
  for(const e of L)if(e.k==='n'&&!e.gone&&!e.fix&&e.h.some(h=>h.q!=null&&h.q<.5))why.push('faint');
  return{cost:best.c,len:best.mx,changed,why:[...new Set(why)]}}
