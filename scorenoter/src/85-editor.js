/* =========================================================
   編集画面
   ========================================================= */
const E={S:null,id:null,sel:[],input:false,cur:{mi:0,pi:0,si:0,vi:0,t:0},dur:4,dots:0,rest:false,acc:null,voice:0,view:LS.get("view","page"),zoom:LS.get("zoom",1),concert:false,part:null,L:null,ix:null,hist:[],hp:0,clip:null,last:null,loop:false,sound:LS.get("sound",true),tab:"parts",bar:null,anchor:null,str:1,fret:0,typed:null};
const PL=new Player(),work=$("#work"),pagesEl=$("#pages"),MM=96/25.4,pxmm=()=>MM*E.zoom;
const fam=()=>E.S.layout.font;

/* ---------- 履歴：小節ごとの文字列で持ち、同じ小節は前の段と共有する ---------- */
function snap(label,prev){const{measures,nid,link,...head}=E.S,p=prev&&prev.ms;return{label,link,head:JSON.stringify(head),ms:measures.map((m,i)=>{const s=JSON.stringify(m);return p?(p[i]===s?p[i]:s):s}),sel:E.sel}}
const sameSnap=(a,b)=>a.head===b.head&&a.link===b.link&&a.ms.length===b.ms.length&&a.ms.every((s,i)=>s===b.ms[i]);
function commit(label){const s=snap(label,E.hist[E.hp]);if(sameSnap(s,E.hist[E.hp])){refresh();return false}E.hist.length=E.hp+1;E.hist.push(s);if(E.hist.length>201)E.hist.shift();E.hp=E.hist.length-1;relayout();refresh();saveSoon();return true}
/* 表示中のパートと入力の位置は、並びの番号で持っている。パートの追加・削除・並べ替えのあとも同じパートを指すように、ID で合わせ直す */
function keepParts(){const id=i=>i!=null&&E.S.parts[i]?E.S.parts[i].id:null,v=id(E.part),c=id(E.cur.pi);return()=>{const P=E.S.parts,at=k=>P.findIndex(p=>p.id===k),i=at(v),j=at(c);E.part=i<0?null:i;E.cur=j<0?{...E.cur,pi:0,si:0}:{...E.cur,pi:j,si:E.cur.si<P[j].staves?E.cur.si:0}}}
/* 楽譜を変える操作はすべてここを通す */
function edit(label,fn){if(PL.on)stopPlay();const fix=keepParts(),r=fn(E.S);fix();const ids=buildIndex(E.S).map;E.sel=E.sel.filter(s=>ids.has(s.id));commit(label);return r}
function travel(d){const n=E.hp+d;if(n<0||n>=E.hist.length)return;if(PL.on)stopPlay();const from=E.hist[E.hp],to=E.hist[n],mix=new Map(E.S.parts.map(p=>[p.id,p])),S=JSON.parse(to.head);S.measures=to.ms.map((s,i)=>s===from.ms[i]?E.S.measures[i]:JSON.parse(s));
  for(const p of S.parts){const o=mix.get(p.id);if(o){p.vol=o.vol;p.mute=o.mute;p.solo=o.solo;if(o.pan)p.pan=o.pan;else delete p.pan}}S.nid=E.S.nid;if(to.link)S.link=to.link;const fix=keepParts();E.S=S;E.hp=n;fix();const ids=buildIndex(S).map;E.sel=(d<0&&!isFlat()?from.sel:to.sel).filter(s=>ids.has(s.id));E.bar=null;FL.at=null;fixCur();relayout();refresh();saveSoon();toast((d<0?"取り消し：":"やり直し：")+(d<0?from.label:to.label))}
const undo=()=>travel(-1),redo=()=>travel(1);

/* ---------- 組版と描画 ---------- */
let pageEls=[],seen=new Set();
const io=new IntersectionObserver(es=>{for(const e of es){const i=pageEls.findIndex(p=>p.box===e.target);if(i<0)continue;if(e.isIntersecting){seen.add(i);paintPage(i)}else seen.delete(i)}},{root:work,rootMargin:"400px"});
function relayout(){
  E.ix=buildIndex(E.S);E.L=layoutScore(E.S,{parts:E.part==null?null:[E.part],scroll:E.view==="scroll",concert:E.concert,keep:E.input?E.cur.pi:isFlat()?FL.show:null});
  while(pageEls.length>E.L.pages.length){const p=pageEls.pop();io.unobserve(p.box);p.box.remove();seen.delete(pageEls.length)}
  E.L.pages.forEach((pg,i)=>{let p=pageEls[i];if(!p){const box=el("div",{class:"paper","data-page":i});box.innerHTML='<div class="pg" style="position:absolute;inset:0"></div><svg class="ov"></svg>';p={box,pg:$(".pg",box),ov:$(".ov",box),svg:""};pageEls.push(p);pagesEl.append(box);io.observe(box)}p.dirty=true;$(".ov",p.box).setAttribute("viewBox",`0 0 ${pg.w} ${pg.h}`)});
  sizePages();for(const i of seen)paintPage(i);if(!seen.size)for(let i=0;i<Math.min(2,pageEls.length);i++)paintPage(i);
}
function sizePages(){E.L.pages.forEach((pg,i)=>{const s=pageEls[i].box.style;s.width=pg.w*pxmm()+"px";s.height=pg.h*pxmm()+"px"});$("#zVal").textContent=Math.round(E.zoom*100)+"%"}
function paintPage(i){const p=pageEls[i];if(!p||!p.dirty)return;p.dirty=false;const s=pageSVG(E.L.pages[i],fam());if(s!==p.svg){p.svg=s;p.pg.innerHTML=s}markSel()}
function setZoom(z,cx,cy){
  z=clamp(z,.25,4);if(Math.abs(z-E.zoom)<1e-4)return;const r=work.getBoundingClientRect(),x=cx==null?r.width/2:cx-r.left,y=cy==null?r.height/2:cy-r.top,k=z/E.zoom,ax=pageEls[0].box.offsetLeft,ay=pageEls[0].box.offsetTop,sx=work.scrollLeft+x-ax,sy=work.scrollTop+y-ay;
  E.zoom=z;LS.set("zoom",z);sizePages();work.scrollLeft=sx*k+pageEls[0].box.offsetLeft-x;work.scrollTop=sy*k+pageEls[0].box.offsetTop-y;closeInline(true)}
const fitZoom=()=>setZoom(E.view==="scroll"?(work.clientHeight-48)/(E.L.pages[0].h*MM):(work.clientWidth-48)/(E.L.pages[0].w*MM));
function setView(o){Object.assign(E,o);if("view"in o)LS.set("view",E.view);E.bar=null;relayout();refresh();if(E.sel.length)reveal()}

/* ---------- 選択 ---------- */
function markSel(){const ids=new Map();for(const s of E.sel){if(!ids.has(s.id))ids.set(s.id,new Set());ids.get(s.id).add(s.n==null?"*":String(s.n))}
  for(const p of pageEls)for(const g of $$("g.sel",p.pg))g.classList.remove("sel");if(!ids.size)return drawOver();
  for(const[id,ns]of ids){const b=E.L.ev.get(id);if(!b)continue;const p=pageEls[b.page];if(p)for(const g of p.pg.querySelectorAll(`g[data-e="${id}"]`)){const n=g.dataset.n;if(ns.has("*")||n!=null&&ns.has(n))g.classList.add("sel")}}drawOver()}
let mq=null,ghost=null;
function drawOver(){
  const out=E.L.pages.map(()=>"");const done=new Set();
  if(!E.input&&!isCursor())for(const s of E.sel){const b=E.L.ev.get(s.id);if(!b)continue;const h=s.n!=null&&b.heads?b.heads.find(q=>q.n===s.n):null,k=s.id+"/"+(h?s.n:"");if(done.has(k))continue;done.add(k);const[x0,y0,x1,y1]=h?h.box:b.box;out[b.page]+=`<rect class="sb" x="${x0-.4}" y="${y0-.4}" width="${x1-x0+.8}" height="${y1-y0+.8}"/>`}
  /* 休みの段を隠した組段：隠れたパートの数を、左に出す（紙と書き出しには出ない） */for(const s of E.L.sys)if(s.hid)out[s.page]+=`<g class="hid"><title>${esc("隠れている段："+s.hid.join("、"))}</title><rect x="${Math.max(1,s.x0-15)}" y="${s.y0-6.6}" width="13" height="4.6" rx="2.3"/><text x="${Math.max(1,s.x0-15)+6.5}" y="${s.y0-3.3}" font-size="3" text-anchor="middle">＋${s.hidN} 段</text></g>`;
  if(isFlat()&&!REC){fDraw(out);fBars(out)}
  if(E.input){const c=caretPos();if(c)out[c.page]+=`<rect class="caret" x="${c.x-.6}" y="${c.y0}" width="${Math.max(3,GW("head4")*E.L.sp+1.2)}" height="${c.y1-c.y0}"/><path class="cl" d="M${c.x-.6} ${c.y0}V${c.y1}"/>`;
    if(c&&c.sy!=null)out[c.page]+=`<rect class="sb" x="${c.x-.6}" y="${c.sy-.75*E.L.sp}" width="${Math.max(3,GW("head4")*E.L.sp+1.2)}" height="${1.5*E.L.sp}" style="opacity:.45"/>`}
  if(E.input||ghost&&isFlat()){if(ghost&&ghost.str){const g=ghost,sp=E.L.sp;out[g.page]+=`<g class="ghost" fill="currentColor"><circle cx="${g.x+.6*sp}" cy="${g.y0+(g.str-1)*TG*sp}" r="${.55*sp}"/></g>`}
    else if(ghost){const g=ghost,sp=E.L.sp;let leg="";for(let s=-2;s>=g.step;s-=2)leg+=`<path d="M-.35 ${s/2}h1.9" stroke="currentColor" stroke-width=".16"/>`;for(let s=10;s<=g.step;s+=2)leg+=`<path d="M-.35 ${s/2}h1.9" stroke="currentColor" stroke-width=".16"/>`;
      out[g.page]+=`<g class="ghost" fill="currentColor" transform="translate(${g.x} ${g.y0}) scale(${sp})">${E.input&&E.rest?`<use href="#g-rest${E.dur}" transform="translate(0 ${E.dur===1?1:2}) scale(.004)"/>`:leg+`<use href="#g-${headG(E.dur)}" transform="translate(0 ${g.step/2}) scale(.004)"/>`}</g>`}}
  if(mq)out[mq.page]+=`<rect class="mq" x="${Math.min(mq.x0,mq.x1)}" y="${Math.min(mq.y0,mq.y1)}" width="${Math.abs(mq.x1-mq.x0)}" height="${Math.abs(mq.y1-mq.y0)}"/>`;
  out.forEach((s,i)=>{const o=pageEls[i].ov;if(o.innerHTML!==s)o.innerHTML=s});
}
function caretPos(){const c=E.cur,at=E.ix.at;let mi=c.mi,t=c.t;if(mi>=E.S.measures.length){mi=E.S.measures.length-1;t=at[mi].cap}const p=xAt(E.L,mi,t),st=E.L.F.findIndex(f=>f.pi===c.pi&&f.si===c.si);if(!p||st<0||p.sys.ys[st]==null)return null;const y=p.sys.ys[st],sp=E.L.sp,F=E.L.F[st];return{page:p.page,x:p.x,y0:y-2*sp,y1:y+(staffH(F)+2)*sp,sy:F.str?y+(clamp(E.str,1,F.str.length)-1)*TG*sp:null}}
const selIds=()=>uniq(E.sel.map(s=>s.id)),selObjs=()=>selIds().map(i=>E.ix.map.get(i)).filter(Boolean).sort((a,b)=>a.abs-b.abs||a.pi-b.pi||a.si-b.si);
function setSel(list,{bar=null,keep=false}={}){E.sel=list;E.bar=bar;if(!keep)E.anchor=list.length?list[0].id:null;markSel();refresh()}
const barsOf=()=>{const L=selObjs();if(!L.length)return E.input||FL.at&&isFlat()?[Math.min(E.cur.mi,E.S.measures.length-1),Math.min(E.cur.mi,E.S.measures.length-1)]:null;return[Math.min(...L.map(o=>o.mi)),Math.max(...L.map(o=>{let m=o.mi,e=o.abs+o.dur;while(m+1<E.ix.at.length&&E.ix.at[m+1].abs<e-1)m++;return m}))]};
const curStaff=()=>{const L=selObjs();return L.length?{pi:L[0].pi,si:L[0].si}:{pi:E.cur.pi,si:E.cur.si}};
function eventsIn(m0,m1,s0,s1,t0=0,t1=Infinity){const out=[];for(let i=s0;i<=s1;i++){const f=E.L.F[i];if(!f||f.tab)continue;for(let vi=0;vi<VOICES;vi++)for(const o of E.ix.seq[f.pi+"."+f.si+"."+vi]||[])if(o.mi>=m0&&o.mi<=m1&&o.abs>=t0-1&&o.abs<t1-1)out.push({id:o.e.id})}return out}
function selectBars(m0,m1,s0,s1){setSel(eventsIn(m0,m1,s0,s1),{bar:{m0,m1,s0,s1}})}
const staffNo=o=>E.L.F.findIndex(f=>f.pi===o.pi&&f.si===o.si);
function extendTo(id){const a=E.ix.map.get(E.anchor),b=E.ix.map.get(id);if(!a||!b)return setSel([{id}]);const s=[staffNo(a),staffNo(b)].sort((x,y)=>x-y),t0=Math.min(a.abs,b.abs),t1=Math.max(a.abs+a.dur,b.abs+b.dur);setSel(eventsIn(0,1e9,s[0],s[1],t0,t1),{keep:true})}
function reveal(box){
  if(!box){const id=E.input?null:E.sel.length&&E.sel[E.sel.length-1].id;const b=id&&E.L.ev.get(id);if(b)box={page:b.page,x0:b.box[0],x1:b.box[2],y0:b.box[1],y1:b.box[3]};else{const c=E.input&&caretPos();if(!c)return;box={page:c.page,x0:c.x,x1:c.x+4,y0:c.y0,y1:c.y1}}}
  const p=pageEls[box.page].box,k=pxmm(),x0=p.offsetLeft+box.x0*k,x1=p.offsetLeft+box.x1*k,y0=p.offsetTop+box.y0*k,y1=p.offsetTop+box.y1*k,m=40,W=work.clientWidth,H=work.clientHeight;
  if(x0<work.scrollLeft+m)work.scrollLeft=x0-W*.2;else if(x1>work.scrollLeft+W-m)work.scrollLeft=x1-W*(E.view==="scroll"?.3:.7);if(y0<work.scrollTop+m)work.scrollTop=y0-H*.2;else if(y1>work.scrollTop+H-m)work.scrollTop=y1-H*.7}
function step(d,o={}){
  if(E.input)return moveCaret(d,o);if(isCursor()&&!o.extend)return fMove(d,o);const L=selObjs();if(!L.length){const f=E.L.F[0],q=E.ix.seq[f.pi+"."+f.si+".0"];if(q)setSel([{id:q[0].e.id}]);return reveal()}
  let c=d>0?L[L.length-1]:L[0];if(o.extend){const an=E.ix.map.get(E.anchor)||c;c=L[0]!==an&&L[0].abs<an.abs?L[0]:L[L.length-1];const q=E.ix.seq[c.k],n=q[c.i+d];if(n)extendTo(n.e.id);return reveal()}
  const q=E.ix.seq[c.k];let n;if(o.bar){const mi=clamp(d>0?c.mi+1:c.t>0?c.mi:c.mi-1,0,E.S.measures.length-1);n=q.find(x=>x.mi===mi)||E.ix.seq[c.pi+"."+c.si+".0"].find(x=>x.mi===mi)}else n=q[c.i+d];if(n){setSel([{id:n.e.id}]);hear(n.e,n.pi);reveal()}
}
const nextStaff=(i,d)=>{do i+=d;while(E.L.F[i]&&E.L.F[i].tab);return E.L.F[i]};
function stepStaff(d){if(isFlat())return fStaff(d);if(E.input){const f=nextStaff(staffNo(E.cur),d);if(f){E.cur={...E.cur,pi:f.pi,si:f.si};if(E.S.layout.hide)relayout();refresh();drawOver();reveal()}return}const o=selObjs()[0];if(!o)return;const f=nextStaff(staffNo(o),d);if(!f)return;const q=E.ix.seq[f.pi+"."+f.si+".0"];let n=q[0];for(const x of q)if(x.abs<=o.abs+1)n=x;setSel([{id:n.e.id}]);hear(n.e,n.pi);reveal()}
/* カーソル c の前後の、止まれる所。なければ null */
function nextStop(c,d,bar){const at=E.ix.at,k=c.pi+"."+c.si+"."+c.vi,q=(E.ix.seq[k]||[]).concat(c.vi?E.ix.seq[c.pi+"."+c.si+".0"]:[]);let mi=c.mi,t=c.t;
  if(bar){if(d>0)mi=Math.min(mi+1,E.S.measures.length-1);else if(t<1)mi=Math.max(0,mi-1);t=0}else{const abs=mi<at.length?at[mi].abs+t:total(at);const B=q.flatMap(o=>o.e.mr?Array.from({length:Math.ceil(o.dur/(WHOLE/at[o.mi].ts.d))},(_,i)=>o.abs+i*WHOLE/at[o.mi].ts.d):[o.abs]);B.push(total(at));B.sort((a,b)=>a-b);const n=d>0?B.find(v=>v>abs+1):B.filter(v=>v<abs-1).pop();if(n==null)return null;if(n>=total(at)-1){mi=at.length;t=0}else{mi=measureAt(at,n);t=n-at[mi].abs}}
  return{mi,t}}
function moveCaret(d,{bar}={}){const z=nextStop(E.cur,d,bar);if(!z)return;E.cur={...E.cur,...z};drawOver();refresh();reveal()}
function fixCur(){const c=E.cur,at=E.ix?attrs(E.S):[];if(c.pi>=E.S.parts.length||c.si>=E.S.parts[c.pi].staves)Object.assign(c,{pi:0,si:0});if(c.mi>=E.S.measures.length||at[c.mi]&&c.t>=at[c.mi].cap)Object.assign(c,{mi:Math.min(c.mi,E.S.measures.length-1),t:0})}

/* ---------- 入力 ---------- */
function setInput(on){if(on&&isFlat())return;E.input=on;ghost=null;E.acc=null;E.rest=false;$("#ed").classList.toggle("input",on);
  if(on){const o=selObjs()[0];if(o)E.cur={mi:o.mi,pi:o.pi,si:o.si,vi:o.vi,t:o.t};else{const f=E.L.F.some(f=>f.pi===E.cur.pi&&f.si===E.cur.si)?E.cur:E.L.F[0];E.cur={...E.cur,pi:f.pi,si:f.si}}E.voice=E.cur.vi;fixCur();if(o&&!o.e.mr){E.dur=o.e.d;E.dots=o.e.dots||0}E.sel=[]}/* 休みの段を隠しているとき、入力するパートは出す */if(E.S.layout.hide)relayout();if(on)reveal();markSel();refresh();work.focus({preventScroll:true})}
function hear(e,pi,force){if(!E.sound&&!force||PL.on||!e||!e.n)return;PL.preview(e.n.filter(Boolean).map(n=>noteMidi(E.S.parts[pi],n)),E.S.parts[pi].inst)}
const trAt=(pi,mi)=>dispTr(E.S.parts[pi],E.ix.at[Math.min(mi,E.ix.at.length-1)].key,E.concert);
/* カーソルの所に、記譜音 ws（空なら休符）を置いて進む */
function putAt(ws,{chord=false,tie=false}={}){
  const c=E.cur,T=trAt(c.pi,c.mi),dr=isDrum(E.S.parts[c.pi]),ns=ws.map(w=>dr?{p:nearDrum(w.p),a:w.a>0&&DRUM[nearDrum(w.p)][1]?1:0}:fromDisp(w,T)).filter(n=>{const m=midiOf(n);return m>=12&&m<=119});if(ws.length&&!ns.length)return;
  let id=null;edit(chord?"和音に足す":ws.length?"音を入力":"休符を入力",S=>{
    if(chord&&E.last){const o=buildIndex(S).map.get(E.last);if(o&&o.e.n){o.e.n.push(...ns);sortNotes(o.e);id=E.last;hear(o.e,o.pi);return}}
    if(c.mi>=S.measures.length)addMeasure(S);
    if(tie&&E.last){const o=buildIndex(S).map.get(E.last);if(o&&o.e.n)o.e.n.forEach(n=>n.t=1)}
    const ev={d:E.dur,dots:E.dots};if(ns.length)ev.n=ns;else ev.r=1;const r=putEvent(S,c,ev);if(!r){toast("連符の中に入りません（短い音価を選んでください）");return}id=r.id;E.cur={...c,mi:r.end.mi,t:r.end.t};prune(S);hear(ev,c.pi)});
  if(!id)return;E.acc=null;E.last=id;E.sel=E.ix.map.has(id)?[{id}]:[];markSel();refresh();reveal();
}
/* 直前の音にいちばん近い高さで、音名 s を置く */
function putStep(s,chord){
  const c=E.cur,T=trAt(c.pi,c.mi);let ref=null;const l=E.last&&E.ix.map.get(E.last);if(l&&l.e.n&&l.pi===c.pi&&l.si===c.si)ref=toDisp(l.e.n[l.e.n.length-1],T).p;else{const q=E.ix.seq[c.pi+"."+c.si+"."+c.vi]||[];for(const o of q)if(o.e.n&&(o.mi<c.mi||o.mi===c.mi&&o.t<c.t))ref=toDisp(o.e.n[o.e.n.length-1],T).p}
  if(ref==null)ref=CLEFS[clefAt(E.S,E.S.parts[c.pi],c.si,Math.min(c.mi,E.S.measures.length-1))].top-5;let p=ref+mod(s-mod(ref,7)+3,7)-3;if(chord&&l&&l.e.n){p=ref+mod(s-mod(ref,7),7);if(p===ref)p+=7}putAt([{p,a:E.acc!=null?E.acc:keyAlter(p,T.key)}],{chord})}
function setDur(d){if(isCursor())return fDur(d);E.dur=d;E.dots=0;E.rest=false;if(!E.input&&E.sel.length)edit("音価の変更",S=>selObjs().forEach(o=>{const t=buildIndex(S).map.get(o.e.id);if(t&&setDuration(S,o.e.id,d,0)==null)toast("連符の中に入りません")}));else refresh();drawOver()}
function toggleDot(n=1){if(isCursor())return fDot(n);if(!E.input&&E.sel.length){edit("付点",S=>{const L=selObjs(),on=L.some(o=>(o.e.dots||0)!==n);for(const o of L){const t=buildIndex(S).map.get(o.e.id);if(t&&!t.e.mr&&setDuration(S,o.e.id,t.e.d,on?okDots(t.e.d,n):0)==null)toast("連符の中に入りません")}})}else{E.dots=E.dots===n?0:okDots(E.dur,n);refresh()}}
function doRest(){if(isCursor())return fRest();if(E.input)putAt([]);else if(E.sel.length)del();else toast("先に音符か小節を選んでください")}
function doAcc(a){if(isCursor())return fAcc(a);if(E.input){E.acc=E.acc===a?null:a;refresh();return}if(!needSel())return;edit("臨時記号",S=>setAlter(S,E.sel,a,E.concert));const o=selObjs()[0];o&&hear(o.e,o.pi)}
function doTie(){if(isCursor())return fTie();if(E.input){const o=E.last&&E.ix.map.get(E.last);if(!o||!o.e.n)return toast("先に音を置いてください");const T=trAt(E.cur.pi,E.cur.mi);putAt(o.e.n.map(n=>toDisp(n,T)),{tie:true});return}if(!needSel())return;let n=0;edit("タイ",S=>{n=toggleTie(S,E.sel)});if(!n)toast("すぐ後ろに同じ高さの音がありません")}
const needSel=()=>E.sel.length?true:(toast("先に音符か小節を選んでください"),false);
function doArt(a){if(!needSel())return;const s=a==="fermata"?selIds():uniq(fSel().map(s=>s.id));let r;edit("奏法",S=>{r=toggleArt(S,s,a)});if(!r)toast("先に音符を選んでください")}
function doMove(kind,k){if(!needSel())return;const s=fSel();edit("音の高さ",S=>movePitch(S,s,kind,k,E.concert));const o=s.map(s=>E.ix.map.get(s.id)).find(o=>o&&o.e.n);if(o)hear(s.length===1&&s[0].n!=null?{n:[headOf(o.e,s[0].n)||o.e.n[0]]}:o.e,o.pi);reveal()}
function doRespell(){if(!needSel())return;const s=fSel();edit("異名同音",S=>eachNote(S,s,(n,o,ix)=>{if(isDrum(S.parts[o.pi]))return;const T=dispTr(S.parts[o.pi],ix.at[o.mi].key,E.concert),c=fromDisp(respell(toDisp(n,T)),T);n.p=c.p;n.a=c.a}))}
function doTuplet(n,nest){
  if(isCursor()&&!(nest&&selObjs()[0]?.e.tu))return fTuplet(n);
  if(E.input){const c=E.cur;let id=null;edit(n+" 連符",S=>{if(c.mi>=S.measures.length)addMeasure(S);/* 空の声部 2〜4 でも、これから音を入れる連符が片づけられないようにする */S.busy=1;try{const r=putEvent(S,c,{d:E.dur,dots:E.dots,r:1,hid:1});if(!r)return;const o=buildIndex(S).map.get(r.id);delete o.e.hid;id=makeTuplet(S,r.id,n);if(!id)putEvent(S,c,{d:E.dur,dots:E.dots,r:1});prune(S)}finally{delete S.busy;if(!id)tidy(S,c.mi)}});if(id){const e=E.ix.map.get(id).e;E.dur=e.d;E.dots=0;E.cur={...c};refresh();drawOver()}else toast("この長さは "+n+" 連符にできません");return}
  if(!needSel())return;const o=selObjs()[0];let id=null;edit(n+" 連符",S=>{id=makeTuplet(S,o.e.id,n)});if(!id)toast(o.e.mr?"先に音価を決めた音符か休符を選んでください":"この音符は "+n+" 連符にできません");else setSel([{id}])}
function doVoice(v){if(isCursor())return fVoice(v);E.voice=v;if(E.input){E.cur={...E.cur,vi:v};drawOver()}refresh()}
/* トレモロ。k は線の数、pair なら隣の音符と交互に鳴らす */
function doTrem(k,pair){const s=E.input&&E.last?[E.last]:uniq(fSel().map(s=>s.id));if(!s.length)return needSel();let n=0;edit("トレモロ",S=>{n=setTrem(S,s,k,pair)});if(!n)toast(pair?"同じ長さで隣り合う、2 つの音符を選んでください（同じ小節の中）":"先に音符を選んでください")}
/* 段をまたぐ：選んだ音符を、もう一方の段に書く。to は 0 上の段、1 下の段、null 元の段 */
function doCross(to){if(!needSel())return;let n=0;edit("段をまたぐ",S=>{n=setCross(S,selIds(),to)});if(!n)toast(selObjs().some(o=>o.e.n)?"2 段の楽器（ピアノなど）の音符で使えます":"先に音符を選んでください")}
/* 音 1 つずつの印（鳴らさない音・ハーモニクス・チョーキング）。全部がもうその値なら外す */
function doHead(label,k,v){const s=E.input&&E.last?[{id:E.last}]:E.sel;if(!s.length)return needSel();let n=0;edit(label,S=>{const L=[];eachNote(S,s,(x,o)=>{if(o.e.n.includes(x)&&!isDrum(S.parts[o.pi]))L.push(x)});const off=v==null||L.every(x=>JSON.stringify(x[k])===JSON.stringify(v));for(const x of L){if(off)delete x[k];else{x[k]=clone(v);if(k==="x")delete x.hm;if(k==="hm")delete x.x}}n=L.length});if(!n)toast("先に音符を選んでください（ドラム譜では使えません）")}
/* 位置の手直しを戻す。何も選んでいなければ曲全体 */
function doResetPos(){let n=0;const s=E.sel.length&&!(isCursor()&&!selObjs()[0].e.adj)?selIds():null;edit("位置を戻す",S=>{n=clearAdj(S,s)});toast(n?`${n} か所の位置を戻しました`:s?"選んだ所に、手直しした位置はありません":"手直しした位置はありません")}
const toggleHide=()=>{const on=!E.S.layout.hide;edit("休みの段",S=>{S.layout.hide=on?1:0});if(on){const n=E.L.sys.reduce((a,s)=>a+(s.hid?s.hid.length:0),0);toast(E.view==="scroll"?"休みの段は「ページ」の表示で隠れます":n?"休みの段を隠しました（組段の左に、隠れた数が出ます）":"隠せる段はありません（最初の組段はすべて出します）")}};
/* ---------- TAB だけの段 ---------- */
const strOn=pi=>{const p=E.S&&E.S.parts[pi];return!!p&&p.tab===2&&!!TABS[p.inst]},onTab=()=>!!E.S&&(E.input||FL.at&&isFlat()?strOn(E.cur.pi):!!E.sel.length&&selObjs().length>0&&strOn(selObjs()[0].pi));
/* フレットを打つ。続けて 2 つ打つと 2 桁になる。入力中は、カーソルの弦に置く。選んでいるときは、その音の弦のまま替える */
function doFret(d){
  if(isCursor())return fFret(d);
  const now=performance.now(),q=E.typed,two=q&&now-q.at<900&&q.f>0&&q.f*10+d<=FRETS?q.f*10+d:null;
  if(E.input&&!strOn(E.cur.pi))return;if(E.input){const P=E.S.parts[E.cur.pi],T=strOf(P),s=clamp(E.str,1,T.length),max=fretMax(P);
    if(two!=null&&E.last===q.id&&two<=max){E.typed=null;E.fret=two;let k=null;edit("フレット",S=>{const o=buildIndex(S).map.get(q.id),n=o&&o.e.n.find(x=>x.s===s);if(n&&setFret(S,o,n,s,two)){sortNotes(o.e);k=o.e}});if(k)hear(k,E.cur.pi);drawOver();return}
    if(d>max)return toast(`${max} フレットまでです`);putFret(s,d);E.typed={f:d,at:now,id:E.last};return}
  const o=selObjs().find(o=>o.e.n&&strOn(o.pi));if(!o)return toast("先に、TAB の段の音符を選んでください");const k=E.sel.find(s=>s.id===o.e.id),pos=tabPos(E.S,E.ix,o.pi),n0=headOf(o.e,k.n??0),P=E.S.parts[o.pi],p=pos.get(n0),s=p?p[0]+1:1,f=two!=null&&q.id===o.e.id?two:d;if(f>fretMax(P))return toast(`${fretMax(P)} フレットまでです`);E.typed={f,at:now,id:o.e.id};
  edit("フレット",S=>{const x=buildIndex(S).map.get(o.e.id),n=headOf(x.e,k.n??0);setFret(S,x,n,s,f)});hear({n:[headOf(E.ix.map.get(o.e.id).e,k.n??0)]},o.pi)}
/* 弦 s のフレット f の音を、カーソルの所に置いて進む。そこにもう音符があれば、その弦の音だけを足すか替えて、進まない（和音になる） */
function putFret(s,f){
  const c=E.cur,P=E.S.parts[c.pi];if(isDrum(P))return;let id=null;const at=(E.ix.seq[c.pi+"."+c.si+"."+c.vi]||[]).find(o=>o.mi===c.mi&&Math.abs(o.t-c.t)<1&&o.e.n);
  if(at){edit("和音に足す",S=>{const o=buildIndex(S).map.get(at.e.id),pos=tabPos(S,buildIndex(S),o.pi);for(const n of o.e.n)if(pos.has(n))n.s=pos.get(n)[0]+1;o.e.n=o.e.n.filter(n=>n.s!==s);const n={p:0,a:0};if(setFret(S,o,n,s,f)){o.e.n.push(n);sortNotes(o.e)}id=o.e.id;hear({n:[n]},c.pi)});E.last=id;E.fret=f;markSel();drawOver();refresh();return}
  edit("音を入力",S=>{if(c.mi>=S.measures.length)addMeasure(S);const n={p:0,a:0};if(!setFret(S,{pi:c.pi,mi:c.mi},n,s,f))return;const r=putEvent(S,c,{d:E.dur,dots:E.dots,n:[n]});if(!r){toast("連符の中に入りません（短い音価を選んでください）");return}id=r.id;E.cur={...c,mi:r.end.mi,t:r.end.t};prune(S);hear({n:[n]},c.pi)});if(!id)return;E.fret=f;E.last=id;E.sel=[{id}];markSel();refresh();reveal()}
/* 弦を選ぶ（入力中）か、和音の中の音を選ぶ */
function stepStr(d){if(!E.input&&!isCursor())return stepHead(-d);if(!strOn(E.cur.pi))return;E.typed=null;if(E.sel.length===1&&E.sel[0].n!=null)E.sel=[{id:E.sel[0].id}];const n=strOf(E.S.parts[E.cur.pi]).length;E.str=clamp(E.str+d,1,n);drawOver();refreshStatus()}
/* 同じ高さのまま、隣の弦へ移す */
function moveStr(d){const s=E.input&&E.last?[{id:E.last}]:E.sel;if(!s.length)return needSel();let n=0;edit("弦",S=>{const ix=buildIndex(S),P=new Map();eachNote(S,s,(x,o)=>{const part=S.parts[o.pi],T=strOf(part);if(!T)return;if(!P.has(o.pi))P.set(o.pi,tabPos(S,ix,o.pi));const p=P.get(o.pi).get(x);if(!p)return;const t=p[0]+d;if(t<0||t>=T.length||fretOn(x,T[t],fretMax(part))<0)return;x.s=t+1;n++})});if(!n)toast("隣の弦では弾けない高さです")}
/* 前打音。付けたあとは前打音を選んだ状態にし、↑↓ で高さを変えられるようにする */
function doGrace(slash){const s=E.input&&E.last?[{id:E.last}]:fSel();if(!s.length)return needSel();let r=null;edit("前打音",S=>{r=addGrace(S,s,slash)});if(!r)return toast("先に音符を選んでください");if(E.input)return;setSel([r]);const o=E.ix.map.get(r.id),h=r.n!=null&&headOf(o.e,r.n);if(h)hear({n:[h]},o.pi)}
function doFinger(f){if(!needSel())return;let n=0;edit("運指",S=>{const L=[];eachNote(S,E.sel,(x,o)=>{if(o.e.n.includes(x))L.push(x)});const off=!f||L.every(x=>x.fg===f);for(const x of L){if(off)delete x.fg;else x.fg=f}n=L.length});if(!n)toast("先に音符を選んでください")}
/* 打楽器を選ぶ：入力中は置き、選択中は替える */
function doDrum(p,a){const w={p,a};if(isCursor()&&isDrum(E.S.parts[fCur().pi]))return fPut([w]);if(E.input){if(!isDrum(E.S.parts[E.cur.pi]))return toast("ドラムのパートで入力を始めてください");putAt([w]);return}if(!needSel())return;let n=0;edit("打楽器",S=>eachNote(S,E.sel,(x,o)=>{if(isDrum(S.parts[o.pi])){x.p=p;x.a=a;n++}}));if(!n)return toast("ドラムのパートの音符を選んでください");const o=selObjs().find(o=>o.e.n);if(o)hear({n:[w]},o.pi)}
function doSpan(type,name){if(!needSel())return;let ids=uniq(fSel().map(s=>s.id)),n;/* カーソルだけのときは、次の音符までかける */if(ids.length===1&&isCursor()&&["slur","cresc","dim"].includes(type)){const o=E.ix.map.get(ids[0]),x=o.e.n&&nextNote(E.ix,o);if(x)ids=[ids[0],x.e.id]}edit(name,S=>{n=addSpan(S,type,ids)});if(!n)toast("先に音符を 2 つ以上選んでください")}
function setDyn(d){if(!needSel())return;edit("強弱",S=>{const L=selObjs(),o=L.find(x=>x.e.n)||L[0],e=buildIndex(S).map.get(o.e.id).e;if(e.dy===d||!d)delete e.dy;else e.dy=d})}
function del(){if(isCursor()){fDel();return}if(!needSel())return;const s=E.sel;edit("削除",S=>deleteSel(S,s));if(s.some(x=>x.n!=null))setSel(uniq(s.map(x=>x.id)).filter(i=>E.ix.map.has(i)).map(id=>({id})))}
function copy(cut){if(!needSel())return;E.clip=copySel(E.S,selIds());if(cut)edit("切り取り",S=>deleteSel(S,selIds().map(id=>({id}))));else toast("コピーしました")}
function paste(){if(!E.clip)return toast("先に音符をコピーしてください");const o=selObjs()[0]||(E.input?{pi:E.cur.pi,si:E.cur.si,abs:E.cur.mi<E.ix.at.length?E.ix.at[E.cur.mi].abs+E.cur.t:total(E.ix.at)}:null);if(!o)return toast("先に貼り付ける位置を選んでください");let r;edit("貼り付け",S=>{r=pasteAt(S,E.clip,o.pi,o.si,o.abs)});after(r)}
function after(r){if(r.lost)toast(`${r.lost} 個は置けませんでした（段か小節に収まりません）`);setSel(r.ids.filter(i=>E.ix.map.has(i)).map(id=>({id})));reveal()}
function repeatSel(){if(!needSel())return;const c=copySel(E.S,selIds()),L=selObjs(),f=E.L.F[Math.min(...L.map(staffNo))],end=Math.min(...L.map(o=>o.abs))+c.len;let r;edit("くり返す",S=>{r=pasteAt(S,c,f.pi,f.si,end)});after(r)}
const selAll=()=>selectBars(0,E.S.measures.length-1,0,E.L.F.length-1);
const barEdit=(label,fn)=>{const b=barsOf();if(!b)return toast("先に音符か小節を選んでください");edit(label,S=>fn(S,b[0],b[1]));};
function setClef(c){const f=curStaff();if(isDrum(E.S.parts[f.pi]))return toast("ドラム譜の音部記号は変えられません");if(strOn(f.pi))return toast("TAB だけの段に、音部記号はありません");barEdit("音部記号",(S,a)=>{const p=S.parts[f.pi],cell=S.measures[a].st[p.id][f.si];cell.clef=c;if(a>0&&clefAt(S,p,f.si,a-1)===c)delete cell.clef;else if(a===0&&INST[p.inst].clefs[f.si]===c)delete cell.clef})}
function setKey(k){const b=barsOf()||[0,0];edit("調号",S=>setBarAttr(S,b[0],"key",k))}
function setTS(ts,len){const b=barsOf()||[0,0];let lost;edit("拍子",S=>{lost=setTimeSig(S,b[0],ts,len)});if(lost)toast(`小節線をまたぐ連符 ${lost} 個を休符にしました`)}
function setTempo(t){const b=barsOf()||[0,0];edit("テンポ",S=>setBarAttr(S,b[0],"tempo",t))}
function insertBars(where){const one=isCursor(),b=barsOf(),n=E.S.measures.length,at=where==="end"?n:!b?n:where==="before"?b[0]:b[1]+1;edit("小節を挿入",S=>insertMeasures(S,at,1));if(one)return fGo({...fCur(),mi:at,t:0},{quiet:true});if(!E.input){const s=curStaff(),i=E.L.F.findIndex(f=>f.pi===s.pi&&f.si===s.si);selectBars(at,at,Math.max(0,i),Math.max(0,i));reveal()}}
async function appendBars(){const i=inp(8,{type:"number",min:1,max:500,"data-focus":true});if(await dialog({title:"小節を末尾に追加",body:field("小節の数",i),okText:"追加する",cls:"confirm"})){const n=clamp(Math.round(+i.value)||1,1,500);edit("小節を追加",S=>insertMeasures(S,S.measures.length,n))}}
function removeBars(){barEdit("小節を削除",(S,a,b)=>deleteMeasures(S,a,b));fixCur();E.bar=null;refresh();drawOver()}
function clearBars(){const b=barsOf();if(!b)return needSel();edit("中身を空にする",S=>deleteSel(S,eventsIn(b[0],b[1],0,E.L.F.length-1)))}

/* ---------- 譜面の上での文字の入力（歌詞・コードネーム・文字） ---------- */
let IN=null;
function closeInline(save){if(!IN)return;const q=IN;IN=null;if(save)q.save();q.box.remove()}
const TXT_NAME={ly:"歌詞",ch:"コードネーム",tx:"文字",rn:"和音記号",fb:"数字付き低音"},TXT_HINT={rn:"V65/V",fb:"6 4, 5 3"};
function openInline(kind,id,verse=0){
  closeInline(true);const o=E.ix.map.get(id),b=E.L.ev.get(id);if(!o||!b)return;const p=pageEls[b.page],s=E.L.sys[b.sys],k=pxmm(),sp=E.L.sp,z=clamp(2.1*sp*k,13,40),old=kind==="ly"?((o.e.ly||[])[verse]||{}).t||"":kind==="ch"?transposeChord(o.e.ch||"",trAt(o.pi,o.mi).d,trAt(o.pi,o.mi).c):o.e[kind]||"",low=kind==="rn"||kind==="fb";
  const y=kind==="ly"?Math.max(b.box[3]+1.5*sp,s.ys[b.st]+5.6*sp)+verse*2.5*sp:low?Math.max(b.box[3]+1.5*sp,s.ys[b.st]+(staffH(E.L.F[b.st])+2.2)*sp):Math.min(b.box[1]-3*sp,s.ys[b.st]-4*sp),i=el("input",{class:"inl",value:old,placeholder:TXT_HINT[kind]||null,"aria-label":kind==="ly"?"歌詞 "+(verse+1)+" 番":TXT_NAME[kind],autocomplete:"off",spellcheck:"false",style:`left:${b.box[0]*k-4}px;top:${y*k}px;font-size:${z}px;width:${kind==="ly"?4:7}em`});
  const next=d=>{const q=E.ix.seq[o.k];for(let j=o.i+d;j>=0&&j<q.length;j+=d){const e=q[j].e;if(kind==="ly"&&(!e.n||tiedFrom(q[j-1]&&q[j-1].e,e)))continue;return e.id}return null};let hy=false;
  IN={box:i,save(){const v=i.value.trim(),h=kind==="ly"&&(hy||(v===old&&((o.e.ly||[])[verse]||{}).h));if(v===old&&!hy)return;edit(TXT_NAME[kind],S=>{const x=buildIndex(S).map.get(id);if(!x)return;const e=x.e;if(kind==="ly")setLyric(e,verse,{t:v,...(h?{h:1}:{})});else if(kind==="ch"){const T=trAt(x.pi,x.mi);if(v)e.ch=transposeChord(v,-T.d,-T.c);else delete e.ch}else if(v)e[kind]=v.slice(0,60);else delete e[kind];prune(S)})}};
  const go=d=>{const n=next(d);closeInline(true);if(n){setSel([{id:n}]);reveal();openInline(kind,n,verse)}else work.focus()};
  i.addEventListener("keydown",e=>{e.stopPropagation();if(e.isComposing||e.keyCode===229)return;if(e.key==="Escape"||e.key==="Enter"){e.preventDefault();closeInline(true);work.focus()}else if(e.key==="Tab"||e.key===" "&&kind!=="tx"&&kind!=="fb"){e.preventDefault();go(e.shiftKey?-1:1)}else if(e.key==="-"&&kind==="ly"&&i.value){e.preventDefault();hy=true;go(1)}else if(kind==="ly"&&(e.key==="ArrowDown"||e.key==="ArrowUp")){const v=verse+(e.key==="ArrowDown"?1:-1);if(v>=0&&v<3){e.preventDefault();closeInline(true);openInline(kind,id,v)}}});
  i.addEventListener("blur",()=>{if(IN&&IN.box===i)closeInline(true)});i.addEventListener("pointerdown",e=>e.stopPropagation());p.box.append(i);i.focus({preventScroll:true});i.select()}
function startText(kind){if(E.input)setInput(false);const o=selObjs().find(o=>kind!=="ly"||o.e.n)||(isCursor()?fBack():null);if(!o)return toast(kind==="ly"?"先に歌詞を付ける音符を選んでください":"先に音符を選んでください");setSel([{id:o.e.id}]);reveal();openInline(kind,o.e.id)}
async function pourDialog(){const o=selObjs().find(o=>o.e.n);if(!o)return toast("先に歌い出しの音符を選んでください");const ta=el("textarea",{class:"in","data-focus":true,placeholder:"さいた さいた チューリップの はなが"}),v=chips([[0,"1 番"],[1,"2 番"],[2,"3 番"]],0),h=el("p",{class:"hint"},"日本語は 1 文字ずつ、小さい字は前の字と一緒に割り当てます。英語は単語ごとで、- で音節に分けます。タイの続きの音符は飛ばします。");
  if(await dialog({title:"歌詞をまとめて流し込む",body:[field("番",v),field("歌詞",ta),h],okText:"流し込む",ok:()=>ta.value.trim()?true:(ta.focus(),false)})){const s=splitLyrics(ta.value);let k=0;edit("歌詞を流し込む",S=>{k=pourLyrics(S,o.e.id,v.value,s)});toast(k<s.length?`${k} 個の音節を割り当てました（音符が足りず、${s.length-k} 個が残りました）`:`${k} 個の音節を割り当てました`)}}

/* ---------- マウスと指 ---------- */
const pt=e=>{const b=e.target.closest&&e.target.closest(".paper")||pageEls.map(p=>p.box).find(b=>{const r=b.getBoundingClientRect();return e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom});if(!b)return null;const r=b.getBoundingClientRect(),k=pxmm();return{page:+b.dataset.page,x:(e.clientX-r.left)/k,y:(e.clientY-r.top)/k}};
function hitAt(p,tol=0){let best=null,bs=1e9;for(const[id,b]of E.L.ev){if(b.page!==p.page)continue;const inb=q=>p.x>=q[0]-tol&&p.x<=q[2]+tol&&p.y>=q[1]-tol&&p.y<=q[3]+tol;if(b.heads)for(const h of b.heads)if(inb(h.box))return{id,n:h.n,head:true};if(inb(b.box)){const a=(b.box[2]-b.box[0])*(b.box[3]-b.box[1]);if(a<bs){bs=a;best={id}}}}return best}
/* 入力中：点に近い、置ける位置 */
function snapAt(p){const q=locate(E.L,p.page,p.x,p.y);if(!q||q.f.tab)return null;const vi=E.voice,seq=(E.ix.seq[q.f.pi+"."+q.f.si+"."+vi]||[]).filter(o=>o.mi===q.mi),base=seq.length?seq:[{t:0,dur:q.bar.cap,e:{r:1,mr:1}}],g=Math.min(PPQ,durTicks(E.dur,0)),c=[];for(const o of base){c.push(o.t);if(o.e.r&&!o.e.tu)for(let t=Math.ceil((o.t+1)/g)*g;t<o.t+o.dur-1;t+=g)c.push(t)}
  let best=null,bd=1e9;for(const t of c){const x=xAt(E.L,q.mi,t).x,d=Math.abs(p.x-x-.6*E.L.sp);if(d<bd){bd=d;best={t,x}}}return{...q,...best,at:base.find(o=>Math.abs(o.t-best.t)<1)}}
let drag=null;
/* Alt を押しながら引くと、印や線の位置を手で直せる。カーソルに描かれた形がいちばん近いものを選ぶ */
function markAt(p,e){const box=pageEls[p.page];let best=null;for(const r of[0,2,4,6]){for(let i=0;i<(r?12:1)&&!best;i++){const a=i*Math.PI/6;for(const q of document.elementsFromPoint(e.clientX+Math.cos(a)*r,e.clientY+Math.sin(a)*r)){const g=q.closest&&q.closest("g[data-e],g[data-sl]");if(g&&box.pg.contains(g)){best=g;break}}}if(best)break}if(!best)return null;
  if(best.dataset.sl){const s=E.S.spans.find(s=>String(s.id)===best.dataset.sl);return s&&{sl:s.id,els:[...box.pg.querySelectorAll(`g[data-sl="${best.dataset.sl}"]`)],was:s.adj||[0,0]}}
  const id=+best.dataset.e,o=E.ix.map.get(id);if(!o)return null;const k=best.dataset.k||"n";return{id,k,els:k==="n"?[...box.pg.querySelectorAll(`g[data-e="${id}"]:not([data-k]),g[data-e="${id}"][data-k="n"]`)]:[best],was:adjOf(o.e,k),onlyX:k==="n"&&!!o.e.n}}
function moveMark(d,e,done){const k=E.L.sp*pxmm(),dx=(e.clientX-d.x)/k,dy=d.m.onlyX?0:(e.clientY-d.y)/k;if(!done){for(const g of d.m.els){if(g._t==null)g._t=g.getAttribute("transform");const s=/^translate\(([-\d.]+) ([-\d.]+)\)(.*)$/.exec(g._t);if(s)g.setAttribute("transform",`translate(${+s[1]+dx*E.L.sp} ${+s[2]+dy*E.L.sp})${s[3]}`)}return}
  const m=d.m,x=m.was[0]+dx,y=m.was[1]+dy;edit("位置の手直し",S=>{if(m.sl!=null){const s=S.spans.find(s=>s.id===m.sl);if(s)setSpanAdj(s,x,y)}else{const o=buildIndex(S).map.get(m.id);if(o)setAdj(o.e,m.k,x,y)}});if(m.id!=null)setSel([{id:m.id}])}
work.addEventListener("pointerdown",e=>{
  const bb=e.target.closest("[data-bar]");if(bb&&!e.button&&!REC){e.preventDefault();return fBarBtn(+bb.dataset.bar)}if(e.button===1||e.target.closest(".inl")||REC)return;closeInline(true);work.focus({preventScroll:true});const p=pt(e);if(e.button===2)return;if(!p){if(!E.input&&!isCursor())setSel([]);return}
  if(e.altKey&&e.pointerType!=="touch"){const m=markAt(p,e);if(m){if(E.input)setInput(false);drag={m,x:e.clientX,y:e.clientY,pid:e.pointerId};work.setPointerCapture(e.pointerId);return}}
  if(E.input){if(e.pointerType==="touch")return;placeAt(p);return}
  const h=hitAt(p,e.pointerType==="touch"?1:0);if(e.pointerType==="touch"){drag={touch:true,ts:e.timeStamp,x:e.clientX,y:e.clientY,p,h};return}
  const fh=isFlat()&&!h?.head,ft=fh&&!e.shiftKey?fTarget(p):null;if(isFlat()&&e.shiftKey&&E.anchor&&!E.bar&&!h){const n=fNear(p);if(n)extendTo(n.o.e.id);return}
  if(h&&!ft){if(e.shiftKey&&E.anchor){extendTo(h.id);return}const o=E.ix.map.get(h.id),multi=h.head&&(h.n<0||o.e.n.length>1),mine=E.sel.some(s=>s.id===h.id&&(s.n==null||s.n===h.n));if(!mine||E.sel.length===1&&multi){setSel([multi?{id:h.id,n:h.n}:{id:h.id}])}hear(multi?{n:[headOf(o.e,h.n)]}:o.e,o.pi);if(h.head){drag={k:0,y:e.clientY,orig:snap("",E.hist[E.hp]),pid:e.pointerId};work.setPointerCapture(e.pointerId)}return}
  ghost=null;drag={mq:p,ts:e.timeStamp,x:e.clientX,y:e.clientY,shift:e.shiftKey,pid:e.pointerId};work.setPointerCapture(e.pointerId);
});
function placeAt(p){const q=snapAt(p);if(!q||!q.inStaff&&Math.abs(q.step-4)>14)return;E.cur={mi:q.mi,pi:q.f.pi,si:q.f.si,vi:E.voice,t:q.t};if(E.rest){putAt([]);return}
  if(q.str){/* TAB だけの段：押した弦に置く。フレットは、数字キーで続けて打てる */E.str=q.str;putFret(q.str,0);E.typed=null;return}const oc=octOf(E.ix,q.f.pi,q.f.si,E.ix.at[q.mi].abs+q.t),w={p:q.w.p+oc,a:E.acc!=null?E.acc:q.w.a},o=q.at&&q.at.e;
  if(o&&o.n&&o.d===E.dur&&(o.dots||0)===E.dots){E.last=o.id;const c={...E.cur};putAt([w],{chord:true});E.cur=c;moveCaret(1);return}putAt([w])}
work.addEventListener("pointermove",e=>{
  if(!drag){if(isFlat()&&e.pointerType!=="touch"&&!REC&&!PL.on){const p=pt(e),h=p&&hitAt(p),t=p&&!(h&&h.head)&&!e.altKey&&!e.shiftKey?fTarget(p):null,g=t&&{page:p.page,x:t.x,y0:t.sys.ys[t.st],step:t.step,str:t.str||0},k=g?JSON.stringify(g):"";if(k!==(ghost?JSON.stringify(ghost):"")){ghost=g;work.style.cursor="";drawOver()}return}if(E.input&&e.pointerType!=="touch"){const p=pt(e),q=p&&snapAt(p);ghost=q&&Math.abs(q.step-4)<=14?{page:p.page,x:q.x,y0:q.sys.ys[q.st],step:q.step,str:q.str||0}:null;drawOver()}return}
  if(drag.touch)return;if(drag.m)return moveMark(drag,e,false);
  if(drag.mq){if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<5&&!mq)return;const r=pageEls[drag.mq.page].box.getBoundingClientRect(),k=pxmm();mq={page:drag.mq.page,x0:drag.mq.x,y0:drag.mq.y,x1:(e.clientX-r.left)/k,y1:(e.clientY-r.top)/k};drawOver();return}
  const k=-Math.round((e.clientY-drag.y)/(E.L.sp*pxmm()/2));if(k===drag.k)return;restore(drag.orig);drag.k=k;if(k)movePitch(E.S,E.sel,"dia",k,E.concert);relayout();markSel();const o=selObjs().find(o=>o.e.n);if(o){const h=E.sel[0].n!=null&&headOf(o.e,E.sel[0].n);hear(h?{n:[h]}:o.e,o.pi)}});
/* ドラッグの途中で、始めの状態に戻す */
function restore(s){const h=JSON.parse(s.head);E.S.spans=h.spans;E.S.measures=s.ms.map((m,i)=>JSON.stringify(E.S.measures[i])===m?E.S.measures[i]:JSON.parse(m));E.ix=buildIndex(E.S)}
function endDrag(e,cancel){const d=drag;drag=null;if(!d)return;
  if(d.m){for(const g of d.m.els)if(g._t!=null){g.setAttribute("transform",g._t);g._t=null}if(!cancel&&Math.hypot(e.clientX-d.x,e.clientY-d.y)>1.5)moveMark(d,e,true);else if(!cancel&&d.m.id!=null)setSel([{id:d.m.id}]);return}
  if(d.touch){if(!cancel&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<10){if(d.h&&!(isFlat()&&!d.h.head&&fTarget(d.p))){const o=E.ix.map.get(d.h.id);setSel([d.h.head&&(d.h.n<0||o.e.n.length>1)?{id:d.h.id,n:d.h.n}:{id:d.h.id}]);hear(o.e,o.pi)}else if(isFlat())fClick(d.p,d.ts);else clickEmpty(d.p,false)}return}
  if(d.mq){if(mq){const x0=Math.min(mq.x0,mq.x1),x1=Math.max(mq.x0,mq.x1),y0=Math.min(mq.y0,mq.y1),y1=Math.max(mq.y0,mq.y1),pg=mq.page;mq=null;const L=[];if(!cancel)for(const[id,b]of E.L.ev)if(b.page===pg){const c=b.heads?b.heads[0].box:b.box,x=(c[0]+c[2])/2,y=(c[1]+c[3])/2;if(x>=x0&&x<=x1&&y>=y0&&y<=y1)L.push({id})}setSel(L)}else if(!cancel){if(isFlat()&&!d.shift)fClick(d.mq,d.ts);else clickEmpty(d.mq,d.shift)}return}
  if(cancel&&d.k){restore(d.orig);relayout();markSel()}else if(d.k)commit("音の高さ")}
function clickEmpty(p,shift){const q=locate(E.L,p.page,p.x,p.y);if(!q||q.step<-4||q.step>(E.L.F[q.st].str?staffH(E.L.F[q.st])*2+4:12))return setSel([]);while(q.st>0&&E.L.F[q.st].tab)q.st--;const b=E.bar;if(shift&&b)selectBars(Math.min(b.m0,q.mi),Math.max(b.m1,q.mi),Math.min(b.s0,q.st),Math.max(b.s1,q.st));else selectBars(q.mi,q.mi,q.st,q.st)}
work.addEventListener("pointerup",e=>{if(E.input&&e.pointerType==="touch"&&!drag){const p=pt(e);if(p)placeAt(p);return}endDrag(e,false)});work.addEventListener("pointercancel",e=>endDrag(e,true));
work.addEventListener("pointerleave",()=>{if(ghost){ghost=null;drawOver()}});
work.addEventListener("dblclick",e=>{const p=pt(e),h=p&&!E.input&&hitAt(p);if(h)setSel([{id:h.id}])});
work.addEventListener("contextmenu",e=>{const p=pt(e);if(!p)return;e.preventDefault();if(E.input){setInput(false)}const h=hitAt(p);if(h&&!E.sel.some(s=>s.id===h.id))setSel([{id:h.id}]);else if(!h){const q=locate(E.L,p.page,p.x,p.y);if(isFlat()){const n=E.sel.length>1||E.bar?null:fNear(p);if(n)fGo(locOf(n.o),{quiet:true})}else if(q&&q.step>=-4&&q.step<=12&&!(E.bar&&q.mi>=E.bar.m0&&q.mi<=E.bar.m1))selectBars(q.mi,q.mi,q.st,q.st)}openMenu(ctxMenu(),e.clientX,e.clientY)});
work.addEventListener("wheel",e=>{if(e.ctrlKey||e.metaKey){e.preventDefault();setZoom(E.zoom*Math.exp(-e.deltaY*(e.deltaMode?.05:.0018)),e.clientX,e.clientY)}else if(E.view==="scroll"&&!e.shiftKey&&!e.deltaX&&work.scrollHeight<=work.clientHeight+1){e.preventDefault();work.scrollLeft+=e.deltaY}},{passive:false});
let pinch=null;work.addEventListener("touchstart",e=>{if(e.touches.length===2){const[a,b]=e.touches;pinch={d:Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY),z:E.zoom};drag=null}},{passive:true});
work.addEventListener("touchmove",e=>{if(pinch&&e.touches.length===2){e.preventDefault();const[a,b]=e.touches;setZoom(pinch.z*Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)/pinch.d,(a.clientX+b.clientX)/2,(a.clientY+b.clientY)/2)}},{passive:false});work.addEventListener("touchend",e=>{if(e.touches.length<2)pinch=null});

/* ---------- 再生 ---------- */
let head=null,raf=0,nowIds=new Set();
function loopRange(P){const b=barsOf();if(!E.loop)return null;if(!b||E.input||!E.sel.length||isCursor())return[0,P.ticks];const k=P.bars.findIndex(x=>x.mi===b[0]);if(k<0)return[0,P.ticks];let j=k;while(j+1<P.bars.length&&P.bars[j].mi!==b[1]&&P.bars[j+1].mi===P.bars[j].mi+1)j++;return[P.bars[k].t,P.bars[j].t+P.bars[j].cap]}
/* bar：小節の頭から、resume：選択によらず止めた所から、replay：前に始めた所から */
/* 録音した音源がまだ届いていなければ、読み込んでから始める（WAIT が、そのあいだの印。もう一度押すとやめる）。20 秒待っても届かなければ、計算した音で鳴らす */
let WAIT=null;const noWait=()=>{if(!WAIT)return false;WAIT=null;$("#tPlay").classList.remove("wait");return true};
function play({bar=false,resume=false,replay=false,go=false}={}){
  if(PL.on)return stopPlay();if(noWait())return;closeInline(true);const P=perform(E.S);if(!go&&P.notes.length&&!PL.ready(P,E.S)){try{PL.init()}catch(e){}const w=WAIT={};$("#tPlay").classList.add("wait");const slow=setTimeout(()=>WAIT===w&&toast("楽器の音を読み込んでいます…"),700);
    Promise.race([PL.prepare(P,E.S),new Promise(r=>setTimeout(r,20000))]).then(ok=>{clearTimeout(slow);if(WAIT!==w||!E.S)return;noWait();if(!ok)toast("楽器の録音を読み込めませんでした。計算で作った音で鳴らします（つながったら、もう一度再生してください）",true);play({bar,resume,replay,go:true})});return}
  if(!P.notes.length&&!PL.metro)return toast("先に音を入力してください");let from=0;const o=!E.input&&!resume&&!replay&&selObjs()[0],b=o&&P.bars.find(b=>b.mi===o.mi);if(replay)from=Math.min(E.from||0,P.ticks-1);else if(b)from=b.t+(bar?0:o.t);else if(!o&&E.resume)from=Math.min(E.resume,P.ticks-1);
  E.from=from;try{PL.play(P,E.S,{from,loop:loopRange(P)})}catch(err){return toast("音を出せませんでした（このブラウザは Web Audio に対応していません）",true)}
  head=el("div",{class:"phead"});raf=requestAnimationFrame(follow);refreshBar()}
function stopPlay(rewind){noWait();/* 録音中に止めたら、録れたところまでを譜面にする */if(REC)return stopRecord(true);if(PL.on){const t=PL.pos();E.resume=rewind?0:t||0;PL.stop()}else if(rewind)E.resume=0;cancelAnimationFrame(raf);if(head){head.remove();head=null}markNow(new Set());refreshBar()}
PL.onEnd=()=>{E.resume=0;stopPlay(true)};
function markNow(ids){for(const id of nowIds)if(!ids.has(id))$$(`g[data-e="${id}"].now`,pagesEl).forEach(g=>g.classList.remove("now"));for(const id of ids)if(!nowIds.has(id))$$(`g[data-e="${id}"]`,pagesEl).forEach(g=>g.classList.add("now"));nowIds=ids}
const clock=(P,t)=>{const s=tickToSec(P,t),b=barAt(P,t);return`${b.num||0} 小節　${Math.floor(s/60)}:${String(Math.floor(s%60)).padStart(2,"0")}`};
function follow(){
  if(!PL.on)return;raf=requestAnimationFrame(follow);const P=PL.P,t=PL.pos(),b=barAt(P,t),p=xAt(E.L,b.mi,t-b.t);$("#tm").textContent=clock(P,t);if(!p||!head)return;const s=p.sys,k=pxmm(),box=pageEls[p.page].box,sp=E.L.sp;if(head.parentNode!==box)box.append(head);head.style.height=(s.y1-s.y0+3*sp)*k+"px";head.style.transform=`translate(${p.x*k}px,${(s.y0-1.5*sp)*k}px)`;
  const key=p.page+"/"+s.i;if(E.view==="scroll"){const x=box.offsetLeft+p.x*k;if(x>work.scrollLeft+work.clientWidth*.8||x<work.scrollLeft)work.scrollLeft=x-work.clientWidth*.2}else if(follow.key!==key||follow.t>t){follow.key=key;const y0=box.offsetTop+(s.top-4)*k,y1=box.offsetTop+(s.bot+4)*k;if(y0<work.scrollTop||y1>work.scrollTop+work.clientHeight)work.scrollTop=y0-20;const x=box.offsetLeft+p.x*k;if(x<work.scrollLeft||x>work.scrollLeft+work.clientWidth)work.scrollLeft=x-80}follow.t=t;
  const ids=new Set(),N=P.notes;let lo=0,hi=N.length;while(lo<hi){const m=(lo+hi)>>1;if(N[m].t<=t)lo=m+1;else hi=m}const at=b.t+0;for(let i=lo-1;i>=0&&i>lo-160;i--){const n=N[i];if(n.t+n.dur>t){for(const id of n.ids){const o=E.ix.map.get(id);if(o&&o.mi===b.mi&&at+o.t<=t+1&&at+o.t+o.dur>t)ids.add(id)}}}markNow(ids)}

/* ---------- MIDI キーボード ---------- */
let midi=null;const held=new Set();
async function toggleMidi(quiet){if(midi){if(REC)stopRecord(true);for(const i of midi.inputs.values())i.onmidimessage=null;midi=null;return toast("MIDI キーボード：オフ")}if(!navigator.requestMIDIAccess)return toast("このブラウザは MIDI キーボードに対応していません（Chrome か Edge で使えます）",true);
  try{midi=await navigator.requestMIDIAccess()}catch(e){midi=null;return toast(e&&(e.name==="NotAllowedError"||e.name==="SecurityError")?"MIDI キーボードの使用が許可されていません。アドレスバーの左のアイコンから許可してください":"MIDI キーボードを使えませんでした（つなぎ直すか、ブラウザを開き直してください）",true)}const bind=()=>{for(const i of midi.inputs.values())i.onmidimessage=onMidi};bind();midi.onstatechange=()=>{if(!midi)return;bind();if(REC&&![...midi.inputs.values()].some(i=>i.state!=="disconnected")){toast("MIDI キーボードが外れたため、録音を止めました",true);stopRecord(true)}};if(quiet!==true)toast(midi.inputs.size?"MIDI キーボード：オン":"MIDI キーボードが見つかりません（つなぐと使えます）")}
function onMidi(e){if(REC)return recMidi(e);const[s,m,v]=e.data,c=s&240;if(c===128||c===144&&!v){held.delete(m);return}if(c!==144||E.S==null||$("#ed").hidden)return;const chord=held.size>0;held.add(m);if(isFlat())return keyIn(m,{chord,v:v/127});const dp=E.S.parts[E.input?E.cur.pi:curStaff().pi];if(isDrum(dp)){const d=drumFromMidi(m);if(!d)return;if(!E.input)PL.preview([drumInfo(d)[0]],dp.inst,v/127);else putAt([d],{chord});return}if(!E.input){PL.preview([m],E.S.parts[curStaff().pi].inst,v/127);return}const cu=E.cur,T=trAt(cu.pi,cu.mi);putAt([spell(m+T.c,T.key)],{chord})}
