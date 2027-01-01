/* =========================================================
   Flat.io 式の入力：入力と選択の区別がなく、いつも 1 つの音符か休符にカーソルがある。
   カーソルは、選んでいるもの（E.sel）そのもの。まだ何もない声部では、場所だけを FL.at に持つ。
   動きは Flat.io のヘルプ（2026-12 の版）に合わせる。合わせた点と違う点は SPEC.md の 6.4
   ========================================================= */
/* mode: melody 置いたら進む、chord 進まずに重ねる、insert 後ろへずらして入れる。ins: 音価を変えたとき、後ろをずらすか。keep: 進んだ先の休符の長さを変えないか。
   at: 何もない声部でのカーソル、loc: 最後にいた場所、key: 前に見たカーソル、wrote: 直前に置いた音 {id, key 進んだ先} */
const FL={mode:"melody",ins:false,keep:false,at:null,loc:null,key:"",wrote:null,acc:null,near:null,show:null /* 休みの段を隠しているとき、カーソルのために出しているパート */};
const FMODES=[["melody","メロディ","音を置くと、次へ進みます"],["chord","和音","音を置いても進まず、同じ所に重ねます"],["insert","挿入","後ろの音を右へずらして入れます"]];
const isFlat=()=>KB.set==="flat",locOf=o=>({mi:o.mi,pi:o.pi,si:o.si,vi:o.vi,t:o.t});
/* カーソル：場所と、そこにあるもの o（なければ null）、和音の中の音 n。one は、選んでいるのが 1 つだけか */
function fCur(){const L=selObjs();if(L.length)return{...locOf(L[0]),o:L[0],n:E.sel.length===1?E.sel[0].n:null,one:L.length===1&&!E.bar};return FL.at?{...FL.at,o:null,n:null,one:true}:null}
const isCursor=()=>{if(!isFlat())return false;const c=fCur();return!!c&&c.one},curKey=()=>E.sel.length?E.sel.map(s=>s.id+"/"+(s.n??"")).join():FL.at?Object.values(FL.at).join("."):"";
/* 場所 c にかかっているものへカーソルを移す。声部 2〜4 で何もなければ、場所だけを覚える */
function fGo(c,{quiet}={}){const ix=E.ix,o=evAt(ix,c)||(c.vi&&c.mi<ix.at.length?null:evAt(ix,{...c,vi:0}));FL.at=o?null:{mi:c.mi,pi:c.pi,si:c.si,vi:c.vi,t:c.t};fShow(c);setSel(o?[{id:o.e.id}]:[]);if(o&&!quiet)hear(o.e,o.pi);reveal()}
/* 隠れた段へ移ったら、そのパートを出す。離れたら、また隠す */
function fShow(c){if(!E.S.layout.hide||FL.show===c.pi)return;const was=FL.show,s=E.L.sys.find(s=>c.mi>=s.a&&c.mi<=s.b),st=staffNo(c),hid=s&&s.ys[st]==null;FL.show=hid?c.pi:null;if(FL.show!==was)relayout()}
/* 画面を書き直すたびに、カーソルがどこかにあることを確かめ、道具の帯の音価をカーソルに合わせる */
function keepCursor(){
  if(!isFlat()||!E.S||!E.ix||!E.L||E.input)return;const was=curKey(),L0=selObjs();
  if(L0.length)FL.at=null;else{let c=FL.at||FL.loc||{mi:0,t:0,vi:0};const f=E.L.F.find(f=>!f.tab&&f.pi===c.pi&&f.si===c.si)||E.L.F.find(f=>!f.tab);c={vi:0,...c,pi:f.pi,si:f.si};if(c.mi>=E.ix.at.length)c={...c,mi:E.ix.at.length-1,t:0};if(c.t>=E.ix.at[c.mi].cap)c.t=0;const o=evAt(E.ix,c)||(FL.at&&c.vi?null:evAt(E.ix,{...c,vi:0}));E.bar=null;if(o){FL.at=null;E.sel=[{id:o.e.id}];E.anchor=o.e.id}else{FL.at=c;E.sel=[]}}
  const c=fCur();FL.loc={mi:c.mi,pi:c.pi,si:c.si,vi:c.vi,t:c.t};E.cur={...FL.loc};E.voice=c.vi;const k=curKey();if(k!==FL.key){FL.key=k;E.acc=null;FL.acc=null}
  if(c.one&&c.o&&!c.o.e.mr&&FL.mode!=="insert"){E.dur=c.o.e.d;E.dots=c.o.e.dots||0}if(k!==was)markSel()}

/* ---------- 音を置く ---------- */
/* 記譜音 ws → 音。範囲の外は除く */
function fNotes(ws,c){const T=trAt(c.pi,c.mi),dr=isDrum(E.S.parts[c.pi]);return ws.map(w=>dr?{p:nearDrum(w.p),a:w.a>0&&DRUM[nearDrum(w.p)][1]?1:0}:fromDisp(w,T)).filter(n=>{const m=midiOf(n);return m>=12&&m<=119})}
/* 1 つ前の音符。和音に足す音（Shift+A〜G、左の列のクリック）や、休符の上で押した ↑↓・♯♭ は、ここに効く。置いたばかりの音、カーソルの音、その左の音の順に探す */
function fPrev(c){if(!c)return null;const q=E.ix.seq[c.pi+"."+c.si+"."+c.vi]||[],abs=c.o?c.o.abs:c.mi<E.ix.at.length?E.ix.at[c.mi].abs+c.t:total(E.ix.at),L=q.filter(o=>o.abs<abs-1),o=L[L.length-1];return o&&o.e.n&&Math.abs(o.abs+o.dur-abs)<1?o:null}
function fBack(c=fCur()){if(!c)return null;const w=FL.wrote&&FL.wrote.key===curKey()&&E.ix.map.get(FL.wrote.id);if(w&&w.e.n)return w;return c.o&&c.o.e.n?c.o:fPrev(c)}
/* 高さや記号を変える相手。カーソルが休符にあるときは、1 つ前の音符 */
function fSel(){if(!isCursor())return E.sel;const c=fCur();if(c.o&&c.o.e.n)return E.sel;const o=fBack(c);return o?[{id:o.e.id}]:E.sel}
/* カーソルの所に音（空なら休符）を置く */
function fPut(ws,{chord=false,tie=false}={}){
  const c=fCur();if(!c)return;const ns=fNotes(ws,c);if(ws.length&&!ns.length)return;
  if(c.n<0&&ns.length===1&&!chord){edit("前打音の高さ",S=>{const g=headOf(buildIndex(S).map.get(c.o.e.id).e,c.n);if(g){g.p=ns[0].p;g.a=ns[0].a;delete g.ac}});return hear({n:ns},c.pi)}
  const to=ns.length?(chord?fBack(c):FL.mode==="chord"&&c.o&&c.o.e.n?c.o:null):null;
  if(to){const same=n=>to.e.n.some(x=>x.p===n.p&&x.a===n.a);if(ns.every(same))return;const w=FL.wrote,sel=E.sel,at=FL.at;edit("和音に足す",S=>{const e=buildIndex(S).map.get(to.e.id).e;e.n.push(...ns.filter(n=>!same(n)));sortNotes(e);E.sel=sel.map(s=>s.id===e.id?{id:s.id}:s)});FL.at=at;FL.wrote=w;E.acc=null;hear(E.ix.map.get(to.e.id).e,to.pi);return refresh()}
  const len=durTicks(E.dur,E.dots),ins=FL.mode==="insert"||!ns.length&&!!(c.o&&c.o.e.n);if(ins&&!fRoom(c,len))return;
  const d=E.dur,dots=okDots(E.dur,E.dots),prev=tie?fBack(c):null;let id=null,go=null;
  edit(ns.length?"音を入力":"休符を入力",S=>{
    if(ins)shiftTail(S,c.pi,c.si,c.vi,S_abs(S,c),len);if(prev){const o=buildIndex(S).map.get(prev.e.id);o.e.n.forEach(n=>{if(ns.some(x=>midiOf(x)===midiOf(n)))n.t=1})}
    const at=buildIndex(S).map.get(c.o&&c.o.e.id);let end;
    /* 同じ長さの音符か休符の上なら、歌詞や強弱・スラーを残して、高さだけを替える */
    if(!ins&&at&&ns.length&&!at.e.mr&&at.e.d===d&&(at.e.dots||0)===dots&&!at.e.hid){const e=at.e;for(const k of["r","q","gr","gs","tp"])delete e[k];e.n=ns;id=e.id;end=at.t+at.dur>=buildIndex(S).at[at.mi].cap-1e-3?{mi:at.mi+1,t:0}:{mi:at.mi,t:tk(at.t+at.dur)};prune(S)}
    else{const r=putEvent(S,c,{d,dots,...(ns.length?{n:ns}:{r:1,q:1})});if(!r){toast("連符の中に入りません（短い音価を選んでください）");return}id=r.id;end=r.end;prune(S)}
    if(end.mi>=S.measures.length)addMeasure(S);go={...c,...end};if(!FL.keep&&!ins)fitRest(S,go,d,dots);if(FL.mode==="chord"&&ns.length)go=null;
    const ix=buildIndex(S),o=go&&evAt(ix,go),two=ix.map.has(id);if(!two)id=null;E.bar=null;E.sel=go?(o?[{id:o.e.id}]:[]):id?[{id}]:[];FL.at=go&&!o?{mi:go.mi,pi:go.pi,si:go.si,vi:go.vi,t:go.t}:null;E.anchor=o?o.e.id:null});
  if(!id)return;FL.wrote={id,key:curKey()};const e=E.ix.map.get(id);if(ns.length)hear(e?e.e:{n:ns},c.pi);E.acc=null;markSel();refresh();reveal()}
const S_abs=(S,c)=>attrs(S)[c.mi].abs+c.t;
/* 後ろへずらせるか。連符の途中と、ずらすと連符が小節線をまたぐ所では入れられない */
function fRoom(c,delta,abs=S_abs(E.S,c)){
  const o=c.o,u=o&&tuRoot(o.e.tu),p=u&&E.ix.seq[o.k][o.i-1];if(u&&p&&tuRoot(p.e.tu)&&tuRoot(p.e.tu).i===u.i)return toast("連符の途中には挿入できません"),false;
  if(!shiftTail(clone(E.S),c.pi,c.si,c.vi,abs,delta))return toast("後ろの連符が小節線をまたぐため、ずらせません"),false;return true}
/* 音名 s（0 = C）を、前の音にいちばん近い高さに置く。和音なら、いちばん上の音の上 */
function fStep(s,chord){
  const c=fCur();if(!c)return;const T=trAt(c.pi,c.mi),b=chord?fBack(c):null;if(chord&&!b)return toast("先に音を置いてください");let ref=null;
  if(b){ref=toDisp(b.e.n[b.e.n.length-1],T).p;let p=ref+mod(s-mod(ref,7),7);if(p===ref)p+=7;return fPut([{p,a:keyAlter(p,T.key)}],{chord:true})}
  const abs=S_abs(E.S,c);for(const o of E.ix.seq[c.pi+"."+c.si+"."+c.vi]||[])if(o.e.n&&o.abs<abs-1)ref=toDisp(o.e.n[o.e.n.length-1],T).p;if(FL.mode==="chord"&&c.o&&c.o.e.n)ref=toDisp(c.o.e.n[c.o.e.n.length-1],T).p;
  if(ref==null)ref=CLEFS[clefAt(E.S,E.S.parts[c.pi],c.si,c.mi)].top-5;const p=ref+mod(s-mod(ref,7)+3,7)-3;fPut([{p,a:E.acc!=null?E.acc:keyAlter(p,T.key)}])}

/* ---------- カーソルの音を変える ---------- */
/* 音価と付点。休符を短くすると、同じ長さの休符に分ける */
function fDur(d,dots=0){
  const c=fCur();dots=okDots(d,dots);if(c&&c.o&&c.one&&FL.mode!=="insert"){const o=c.o,id=o.e.id;let ok=true;
    if(o.e.d!==d||(o.e.dots||0)!==dots||o.e.mr){const now=o.dur,len=durTicks(d,dots),tu=o.e.tu,ins=FL.ins&&!tu&&!(o.e.r&&bare(o.e)),abs=o.abs+now;if(ins&&!fRoom({...c,o:null},len-now,abs))return;
      edit("音価の変更",S=>{if(o.e.r&&!tu){ok=splitRest(S,id,d,dots);return}if(ins&&len>now)shiftTail(S,c.pi,c.si,c.vi,abs,len-now);ok=setDuration(S,id,d,dots)!=null;if(ins&&len<now)shiftTail(S,c.pi,c.si,c.vi,abs,len-now)});if(!ok)return toast("ここには、その長さは入りません")}}
  E.dur=d;E.dots=dots;refresh();drawOver()}
/* 付点：押すたびに 1 つ、2 つ、なし */
function fDot(n){const c=fCur(),d=c&&c.o&&!c.o.e.mr&&FL.mode!=="insert"?c.o.e.d:E.dur,k=c&&c.o&&!c.o.e.mr&&FL.mode!=="insert"?c.o.e.dots||0:E.dots,to=n===2?(k===2?0:2):(k+1)%3;fDur(d,okDots(d,to)<to?(okDots(d,to)===k?0:okDots(d,to)):to)}
/* 臨時記号：休符の上では次に置く音に付ける。音符の上では、押すたびに ♯ → 𝄪 → なし → 念のための表示 と変わる */
function fAcc(a){
  const c=fCur();if(!c)return;if(!c.o||!c.o.e.n||FL.mode==="insert"){E.acc=E.acc===a?null:a;return refresh()}
  const sel=E.sel,o=c.o,drum=isDrum(E.S.parts[o.pi]),T=trAt(o.pi,o.mi),n=headOf(o.e,c.n??0),w=toDisp(n,T),key=keyAlter(w.p,T.key);if(drum){edit("臨時記号",S=>setAlter(S,sel,a,E.concert));return hear(o.e,o.pi)}
  let k=FL.acc&&FL.acc.a===a?(FL.acc.k+1)%5:w.a===key&&!n.ac?0:w.a===a?1:w.a===2*a&&a?2:0,to,ac=null;
  if(a===0){to=w.a!==key?key:key?0:0;if(w.a===key&&!key)ac=n.ac?null:"show"}else{to=[a,2*a,key,key,key][k];if(k===0&&key===a){to=2*a;k=1}if(k===3)ac="show"}
  edit("臨時記号",S=>{setAlter(S,sel,to,E.concert);eachNote(S,sel,x=>{if(ac)x.ac=ac;else delete x.ac})});FL.acc={a,k};const z=selObjs()[0];if(z)hear(z.e,z.pi);refreshBar()}
/* 連符：カーソルの音価を 1 つぶんとして作る（8 分音符に 3 連符なら、4 分音符の長さに 3 つ）。同じ連符の中でもう一度押すと、やめる */
const TU_IN={2:3,3:2,4:3,5:4,6:4,7:4,9:8};
function fTuplet(n){
  const c=fCur(),o=c.o;if(o&&o.e.tu&&o.e.tu.n===n){let id;edit("連符をやめる",S=>{id=breakTuplet(S,o.e.id)});if(id)setSel([{id}]);return}
  const len=durTicks(E.dur,0)*TU_IN[n],s=SHAPES.find(x=>Math.abs(x.t-len)<1),cap=E.ix.at[c.mi].cap;if(!s||!(o&&o.e.tu)&&c.t+len>cap+1)return toast(`${n} 連符が小節に入りません（短い音価を選んでください）`);let id=null;
  edit(n+" 連符",S=>{S.busy=1;try{const has=o&&o.e.n;let k=o&&o.e.id;if(has){if(setDuration(S,k,s.d,s.dots)==null)return}else{const r=putEvent(S,c,{d:s.d,dots:s.dots,r:1});if(!r)return;k=r.id}id=makeTuplet(S,k,n)}finally{delete S.busy;if(!id)tidy(S,c.mi)}if(id)E.sel=[{id}]});
  if(!id)return toast(`ここには ${n} 連符を入れられません`);FL.at=null;setSel([{id}])}
/* 休符（8）：カーソルに休符を入れて進む。音符の上なら、後ろの音を右へずらす */
const fRest=()=>fPut([]);
function fTie(){const c=fCur();if(c.o&&c.o.e.n){let n=0;edit("タイ",S=>{n=toggleTie(S,E.sel)});if(!n)toast("すぐ後ろに同じ高さの音がありません");return}const o=fBack(c);if(!o)return toast("先に音を置いてください");const T=trAt(c.pi,c.mi);fPut(o.e.n.map(n=>toDisp(n,T)),{tie:true})}
/* 声部を替えても、同じ位置にいる */
function fVoice(v){const c=fCur();fGo({...c,vi:v,t:c.t},{quiet:true})}
/* 消す：同じ長さの休符にして、カーソルは動かさない。挿入モードでは、取り除いて後ろを詰める */
function fDel(){
  const c=fCur(),o=c.o,s=E.sel;if(!o)return false;if(FL.mode==="insert"&&!(c.n!=null&&o.e.n&&(c.n<0||o.e.n.length>1))&&!o.e.mr){if(!fRoom(c,-o.dur,o.abs+o.dur))return true;edit("削除",S=>{const abs=o.abs+o.dur;deleteSel(S,[{id:o.e.id}]);if(!shiftTail(S,c.pi,c.si,c.vi,abs,-o.dur))throw new Error("shift")});fGo(c,{quiet:true});return true}
  if(o.e.r&&bare(o.e)&&!o.e.tu)return false;edit("削除",S=>deleteSel(S,s,true));if(s.some(x=>x.n!=null))fGo(c,{quiet:true});return true}
function fBackspace(){const c=fCur(),head=c.n!=null&&c.o&&c.o.e.n&&c.o.e.n.length>1;fDel();if(!head)fMove(-1,{quiet:true})}

/* ---------- カーソルを動かす ---------- */
function fMove(d,{bar,quiet}={}){
  const c=fCur(),at=E.ix.at;if(!c)return;if(bar){const mi=clamp(d>0?c.mi+1:c.t>0?c.mi:c.mi-1,0,at.length-1);return fGo({...c,mi,t:0},{quiet})}
  const q=E.ix.seq[c.pi+"."+c.si+"."+c.vi]||[];if(c.o){const n=q[c.o.i+d],end=c.o.abs+c.o.dur;if(n&&(d>0?Math.abs(n.abs-end)<1:Math.abs(n.abs+n.dur-c.o.abs)<1))return fGo(locOf(n),{quiet});
    if(d>0&&end>=total(at)-1){/* 終わりの音符から進むと、小節を足す */if(!c.o.e.n)return;edit("小節を追加",S=>addMeasure(S));return fGo({...c,mi:at.length,t:0},{quiet})}if(d<0&&c.o.abs<1)return;if(d>0){const mi=measureAt(at,end+.5);return fGo({...c,mi,t:end-at[mi].abs},{quiet})}}
  const z=nextStop({...c},d);if(z)fGo({...c,...z},{quiet})}
/* 上下の段へ。同じ位置にかかっている音へ移る */
function fStaff(d){const c=fCur(),f=nextStaff(staffNo(c),d);if(f)fGo({mi:c.mi,pi:f.pi,si:f.si,vi:0,t:c.t})}
function fMode(m){const i=FMODES.findIndex(x=>x[0]===(m||FL.mode)),x=FMODES[m?i:(i+1)%3];FL.mode=x[0];refresh();drawOver();toast(`${x[1]}：${x[2]}`)}
/* カーソルの列の左のメニュー（声部と、編集のしかた） */
const fMenu=()=>{const v=fCur().vi;return[...[0,1,2,3].map(i=>[`声部 ${i+1}`,i===0?"voiceT":i===1?"voice1":"",()=>fVoice(i),{on:v===i}]),"-",...FMODES.map(([k,n])=>[n+"モード","editMode",()=>fMode(k),{on:FL.mode===k}]),"-",["音価を変えたら、後ろをずらす","",()=>{FL.ins=!FL.ins},{on:FL.ins}],["次の休符を、置いた音の長さに合わせる","",()=>{FL.keep=!FL.keep},{on:!FL.keep}]]};

/* ---------- マウスと指 ---------- */
/* 点が、音を書ける所（カーソルの列か、その左の音符の列）にあるか。それ以外のクリックは、カーソルを移すだけ */
function fTarget(p){
  const c=fCur();if(!c||!c.one||c.n<0)return null;const q=locate(E.L,p.page,p.x,p.y);if(!q||q.f.tab||q.f.pi!==c.pi||q.f.si!==c.si||Math.abs(q.step-4)>(q.str?9:14))return null;
  const sp=E.L.sp,col=(mi,t)=>{const x=xAt(E.L,mi,t);return x&&x.sys===q.sys?x.x:null},near=x=>x!=null&&Math.abs(p.x-x-.6*sp)<1.25*sp,x=col(c.mi,c.t);if(near(x)||c.o&&c.o.e.mr&&q.mi===c.mi&&x!=null)return{...q,x,kind:"write"};
  if(q.str)return null;const o=fPrev(c),y=o&&col(o.mi,o.t);return o&&near(y)?{...q,x:y,kind:"chord",o}:null}
/* 点にいちばん近い、その段の音符か休符 */
function fNear(p){const q=locate(E.L,p.page,p.x,p.y);if(!q)return null;let f=q.f;if(f.tab){let i=q.st;while(i>0&&E.L.F[i].tab)i--;f=E.L.F[i]}else if(q.step<-8||q.step>(q.str?staffH(q.f)*2+8:16))return null;
  const c=fCur(),L=vi=>(E.ix.seq[f.pi+"."+f.si+"."+vi]||[]).filter(o=>o.mi===q.mi),v=c&&L(c.vi).length?c.vi:0;let best=null,bd=1e9;for(const o of L(v)){const x=xAt(E.L,o.mi,o.t).x,d=Math.abs(p.x-x-.6*E.L.sp);if(d<bd){bd=d;best=o}}return best&&{o:best,q}}
/* now は、押した時刻（イベントの時計）。描き直しに時間がかかっても、続けて 2 回押したかを正しく見分ける */
function fClick(p,now){
  const t=fTarget(p),was=FL.near;FL.near=null;
  if(t&&!(was&&now-was.at<500&&Math.hypot(p.x-was.x,p.y-was.y)<1.5)){if(t.str){E.str=t.str;E.typed=null;return drawOver()}const oc=octOf(E.ix,t.f.pi,t.f.si,E.ix.at[t.mi].abs+(t.o?t.o.t:fCur().t)),w={p:t.w.p+oc,a:E.acc!=null?E.acc:t.w.a};
    if(t.kind==="chord"){FL.wrote={id:t.o.e.id,key:curKey()};return fPut([w],{chord:true})}return fPut([w])}
  const n=fNear(p);if(!n){if(E.sel.length>1)fGo(FL.loc,{quiet:true});return}
  /* 続けて 2 回押すと、その小節を選ぶ */if(was&&now-was.at<500&&Math.hypot(p.x-was.x,p.y-was.y)<1.5){const s=staffNo(n.o);return selectBars(n.q.mi,n.q.mi,s,s)}
  FL.near={at:now,x:p.x,y:p.y};if(n.q.str){E.str=n.q.str;E.typed=null}fGo(locOf(n.o))}

/* ---------- TAB だけの段 ---------- 数字はカーソルの弦に置き、カーソルは動かさない（続けて別の弦に置くと和音になる） */
function fFret(d){
  const c=fCur();if(!c||!strOn(c.pi))return;const P=E.S.parts[c.pi],T=strOf(P),max=fretMax(P),now=performance.now(),q=E.typed;let s=clamp(E.str,1,T.length);
  if(c.n!=null&&c.o&&c.o.e.n){const p=tabPos(E.S,E.ix,c.pi).get(headOf(c.o.e,c.n));if(p)s=E.str=p[0]+1}
  const two=q&&now-q.at<900&&q.f>0&&q.s===s&&c.o&&q.id===c.o.e.id&&q.f*10+d<=max?q.f*10+d:null,f=two??d;if(f>max)return toast(`${max} フレットまでです`);let id=null;
  edit("フレット",S=>{const ix=buildIndex(S),o=c.o&&ix.map.get(c.o.e.id);if(o&&o.e.n){const pos=tabPos(S,ix,o.pi);for(const n of o.e.n)if(pos.has(n))n.s=pos.get(n)[0]+1;const old=o.e.n.find(n=>n.s===s),n=old||{p:0,a:0};if(setFret(S,o,n,s,f)){if(!old)o.e.n.push(n);sortNotes(o.e);id=o.e.id;hear({n:[n]},c.pi)}return}
    const n={p:0,a:0};if(!setFret(S,{pi:c.pi,mi:c.mi},n,s,f))return;const r=putEvent(S,c,{d:E.dur,dots:E.dots,n:[n]});if(!r){toast("連符の中に入りません（短い音価を選んでください）");return}id=r.id;if(r.end.mi<S.measures.length&&!FL.keep)fitRest(S,{...c,...r.end},E.dur,E.dots);prune(S);E.sel=[{id}];FL.at=null;hear({n:[n]},c.pi)});
  if(!id)return;E.fret=f;E.typed={f,at:now,id,s};setSel([{id}])}

/* ---------- 描く ---------- */
/* カーソル：青い音符か休符の下に、しずくの形の印。何もない声部では、次に入る休符を薄く出す */
function fDraw(out){
  const c=fCur();if(!c||!c.one)return;const sp=E.L.sp,st=staffNo(c),p=xAt(E.L,c.mi,c.t);if(st<0||!p||p.sys.ys[st]==null)return;const y=p.sys.ys[st],F=E.L.F[st],b=c.o&&E.L.ev.get(c.o.e.id);let x=p.x+.6*sp,low=y+staffH(F)*sp,pg=p.page;
  if(b){const q=b.heads?b.heads[0].box:b.box;x=(q[0]+q[2])/2;low=Math.max(low,b.box[3]);if(c.o.e.dy)low+=2.6*sp;/* 強弱記号に重ねない */pg=b.page}else out[pg]+=`<g class="ghost" fill="currentColor" transform="translate(${p.x} ${y}) scale(${sp})"><use href="#g-rest${E.dur}" transform="translate(0 ${E.dur===1?1:2}) scale(.004)"/></g>`;
  if(F.str&&c.o)out[pg]+=`<rect class="sb" x="${x-.9*sp}" y="${y+(clamp(E.str,1,F.str.length)-1)*TG*sp-.75*sp}" width="${1.8*sp}" height="${1.5*sp}"/>`;
  out[pg]+=`<path class="fcur" d="M0 0C.35 .75 .85 1.1 .85 1.75A.85 .85 0 0 1 -.85 1.75C-.85 1.1 -.35 .75 0 0Z" transform="translate(${x} ${low+.7*sp}) scale(${sp})"/>`}
/* 最後の小節の右に出す ＋ と − */
function fBars(out){const s=E.L.sys[E.L.sys.length-1],w=E.L.pages[s.page].w,x=Math.min(s.x1+2,w-7),y=(s.y0+s.y1)/2,b=(k,dy,l,d)=>`<g class="barb" data-bar="${k}"><title>${l}</title><rect x="${x}" y="${y+dy}" width="5.4" height="5.4" rx="1"/><path d="${d}" transform="translate(${x+2.7} ${y+dy+2.7})"/></g>`;out[s.page]+=b(1,-6,"小節を末尾に足す","M-1.500 0H1.500M0 -1.500V1.500")+(E.S.measures.length>1?b(-1,.6,"最後の小節を削除","M-1.500 0H1.500"):"")}
function fBarBtn(k){const n=E.S.measures.length;if(k>0)edit("小節を追加",S=>{addMeasure(S)});else if(n>1)edit("小節を削除",S=>deleteMeasures(S,n-1,n-1))}

/* ---------- 画面の鍵盤 ---------- 押した音をカーソルに置く。2 本目の指で和音になる */
const KBD={on:LS.get("piano",matchMedia("(pointer:coarse)").matches),down:new Map(),key:""};
function buildPiano(){const B=$("#piano");if(!B)return;const W=30,bk=[1,3,6,8,10];let x=0;const ws=[],bs=[];for(let m=21;m<=108;m++){const k=mod(m,12);if(bk.includes(k))bs.push(el("button",{class:"pk b",type:"button",tabindex:-1,"data-m":m,"aria-label":pitchName(spell(m,0)),style:`left:${x-9}px`}));else{ws.push(el("button",{class:"pk",type:"button",tabindex:-1,"data-m":m,"aria-label":pitchName(spell(m,0)),style:`left:${x}px`},el("span",null,"CDEFGAB"[[0,2,4,5,7,9,11].indexOf(k)]+(Math.floor(m/12)-1))));x+=W}}
  const I=el("div",{class:"pin",style:`width:${x}px`},ws,bs);B.replaceChildren(I);
  I.addEventListener("pointerdown",e=>{const k=e.target.closest(".pk");if(!k||e.button)return;e.preventDefault();const chord=KBD.down.size>0;KBD.down.set(e.pointerId,k);k.classList.add("dn");keyIn(+k.dataset.m,{chord})});
  const up=e=>{const k=KBD.down.get(e.pointerId);if(k){k.classList.remove("dn");KBD.down.delete(e.pointerId)}};addEventListener("pointerup",up);addEventListener("pointercancel",up);B.addEventListener("wheel",e=>{if(!e.deltaX){e.preventDefault();B.scrollLeft+=e.deltaY}},{passive:false})}
/* 鍵盤（画面・MIDI）の音 m を書く */
function keyIn(m,{chord=false,v=.66}={}){
  const pi=E.input?E.cur.pi:curStaff().pi,P=E.S.parts[pi];if(!isFlat()&&!E.input)return PL.preview([isDrum(P)?(drumFromMidi(m)?drumInfo(drumFromMidi(m))[0]:0):m].filter(Boolean),P.inst,v);
  const put=E.input?putAt:fPut;if(isDrum(P)){const d=drumFromMidi(m);if(d)put([d],{chord});return}const T=trAt(pi,E.input?E.cur.mi:fCur().mi);put([spell(m+T.c,T.key)],{chord})}
function showPiano(v){KBD.on=v;LS.set("piano",v);$("#ed").classList.toggle("keys",v);KBD.key="";refreshPiano();refreshBar()}
function refreshPiano(){if(!KBD.on||!E.S)return;const B=$("#piano"),o=selObjs()[0],c=o||(E.input?E.cur:FL.at||{pi:0,mi:0,si:0}),P=E.S.parts[c.pi],M=o&&o.e.n&&!isDrum(P)?(E.sel.length===1&&E.sel[0].n!=null?[headOf(o.e,E.sel[0].n)]:o.e.n).filter(Boolean).map(midiOf):[],key=c.pi+"."+c.si+"/"+M;if(key===KBD.key)return;const staff=KBD.key.split("/")[0]!==key.split("/")[0];KBD.key=key;
  for(const k of $$(".pk",B))k.classList.toggle("on",M.includes(+k.dataset.m));const mid=M[0]??(staff?midiOf({p:CLEFS[clefAt(E.S,P,c.si,Math.min(c.mi,E.S.measures.length-1))].top-4,a:0}):null),k=mid!=null&&$(`.pk[data-m="${clamp(mid,21,108)}"]`,B);if(k&&(staff||k.offsetLeft<B.scrollLeft+20||k.offsetLeft>B.scrollLeft+B.clientWidth-50))B.scrollLeft=k.offsetLeft-B.clientWidth/2}
