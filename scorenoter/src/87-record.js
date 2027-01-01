/* =========================================================
   MIDI キーボードのリアルタイム入力：楽譜を鳴らしながら録り、止めたら譜面にする（そろえ方は 37-take.js）
   ========================================================= */
let REC=null;   /* 録音中だけ：{ loc 置く所, P 伴奏の演奏データ, notes 録れた音, held 押している鍵, o 設定, metro 元のメトロノーム, box 上の帯 } */
const toggleRecord=()=>REC?stopRecord(true):startRecord();
/* 録り始める所：カーソル、選んだ音符、なければ曲の頭 */
function recordLoc(){const o=E.input?E.cur:selObjs()[0]||{mi:0,pi:E.L.F[0].pi,si:E.L.F[0].si,vi:E.voice};return{mi:Math.min(o.mi,E.S.measures.length-1),pi:o.pi,si:o.si,vi:E.input?E.cur.vi:selObjs().length?o.vi:E.voice}}/* 伴奏の楽器の録音を、先に用意しておく */
async function startRecord(){
  if(REC)return;if(PL.on)stopPlay();closeInline(true);if(!midi)await toggleMidi(true);if(!midi)return;if(!midi.inputs.size)return toast("MIDI キーボードが見つかりません。つないでから、もう一度押してください",true);
  if(!LS.get("record",null)&&!await recordDlg(true))return;if(!E.S||REC)return;
  const o=takeOpts(LS.get("record",{})),loc=recordLoc(),part=E.S.parts[loc.pi],staves=part.staves===2&&o.split?[0,1]:[loc.si],T=takeBacking(E.S,{...loc,staves,from:loc.mi,back:o.back}),P=perform(T),from=P.bars[loc.mi].t;
  if(!PL.ready(P,T)){toast("楽器の音を読み込んでいます…");await Promise.race([PL.prepare(P,T),new Promise(r=>setTimeout(r,20000))]);if(!E.S||REC)return}
  E.take=null;REC={loc,P,o,from,notes:[],held:new Map(),metro:PL.metro};PL.metro=o.click;
  try{PL.play(P,T,{from,count:o.count})}catch(e){PL.metro=REC.metro;REC=null;return toast("音を出せませんでした（このブラウザは Web Audio に対応していません）",true)}
  REC.tm=el("span",{class:"mono"},"");REC.n=el("span",{class:"mono"},"0 音");REC.box=el("div",{class:"recbar",role:"status"},el("i",{class:"rdot","aria-hidden":"true"}),el("b",null,"録音中"),el("span",null,`${part.name}　声部 ${loc.vi+1}`),REC.tm,REC.n,el("span",{class:"sp"}),el("button",{class:"btn sm pri",type:"button",onclick:()=>stopRecord(true)},"止めて譜面にする"),el("button",{class:"btn sm",type:"button",onclick:()=>stopRecord(false)},"捨てる"));
  $("#ed").append(REC.box);head=el("div",{class:"phead"});raf=requestAnimationFrame(follow);REC.timer=setInterval(()=>{if(!REC)return;const t=PL.pos();if(t==null)return;const r=PL.runs[0],wait=r.t0-PL.cx.currentTime,b=barAt(REC.P,t);REC.tm.textContent=wait>0?"予備拍":`${b.num||0} 小節 ${Math.floor((t-b.t)/(WHOLE/b.ts.d))+1} 拍`},80);refreshBar()}
/* 届いた時刻（performance.now と同じ時計）→ 伴奏の位置。聞こえている音の時刻に合わせるので、出力の遅れのぶんはずれない */
function recTick(ts){
  const cx=PL.cx,now=performance.now(),o=cx.getOutputTimestamp&&cx.getOutputTimestamp(),at=o&&o.performanceTime>0&&Math.abs(o.performanceTime-now)<1000?o.contextTime+(ts-o.performanceTime)/1000:cx.currentTime-(cx.outputLatency||0)+(ts-now)/1000,r=PL.runs[0],s=r.s0+(at-r.t0)*PL.rate;
  return{t:secToTick(REC.P,Math.max(r.s0,s)),early:(r.s0-s)/(segFind(REC.P.segs,"sec",r.s0).spt*PPQ)}}
function recMidi(e){
  const[s,m,v]=e.data,c=s&240,on=c===144&&v>0;if(!on&&c!==128&&c!==144)return;const{t,early}=recTick(e.timeStamp||performance.now()),h=REC.held.get(m);
  if(h){REC.held.delete(m);REC.notes.push({m,s:h.s,e:Math.max(t,h.s+1),v:h.v})}if(!on)return;
  const part=E.S.parts[REC.loc.pi];PL.preview([isDrum(part)?(drumFromMidi(m)?noteMidi(part,drumFromMidi(m)):0):m].filter(Boolean),part.inst,v/127);
  /* 予備拍の間の音は使わない。始まりより半拍以内なら、頭の音とみなす */if(early>.5)return;REC.held.set(m,{s:t,v});REC.n.textContent=REC.notes.length+REC.held.size+" 音"}
/* 止める。keep なら譜面にし、そうでなければ捨てる */
function stopRecord(keep){
  const R=REC;if(!R)return;if(PL.on){const t=recTick(performance.now()).t;for(const[m,h]of R.held)R.notes.push({m,s:h.s,e:Math.max(t,h.s+1),v:h.v})}
  REC=null;clearInterval(R.timer);R.box.remove();stopPlay(true);PL.metro=R.metro;refreshBar();if(!keep)return toast("録音を捨てました");if(!R.notes.length)return toast("音が届いていません。鍵盤のつながりを確かめてください",true);
  putRecord({notes:R.notes,loc:R.loc},R.o)}
function putRecord(take,o){
  let r=null;edit("録音",S=>{r=putTake(S,take.loc,take.notes,o)});if(!r)return toast("この楽器で書ける音がありませんでした",true);E.take={...take,hp:E.hp};const ids=r.ids.filter(i=>E.ix.map.has(i));if(E.input){const at=E.ix.at,n=r.end+1;E.cur={...E.cur,mi:n<=at.length?n:at.length,t:0};E.last=ids[ids.length-1]||null}setSel(ids.map(id=>({id})));reveal();
  toast(`${take.notes.length} 個の音を ${r.bars} 小節に書きました。そろえ方は「録音の設定」で変えられます`)}
/* 直前の録音を、違うそろえ方で書き直せるか（そのあと何も変えていないときだけ） */
const canRetake=()=>!!E.take&&E.take.hp===E.hp&&E.hist[E.hp].label==="録音";
async function recordDlg(first){
  if(REC)return false;const o=takeOpts(LS.get("record",{})),p=E.S.parts[recordLoc().pi],set=k=>v=>{o[k]=v},again=!first&&canRetake(),two=(...c)=>el("div",{class:"cols ctop"},c),d=[two(field("そろえる細かさ",chips([[4,"4 分"],[8,"8 分"],[16,"16 分"],[32,"32 分"]],o.grid,set("grid"))),field("3 連符",chips([[true,"見分ける"],[false,"使わない"]],o.tri,set("tri")))),
    field("音の長さ",chips([["close","すき間を詰める","短いすき間と、指の離れぎわの重なりをならす"],["play","弾いたとおり"],["full","次の音まで"]],o.len,set("len"))),p.staves===2?field("段",chips([[true,"真ん中のドで分ける"],[false,"選んだ段だけ"]],o.split,set("split"))):null,
    two(field("予備拍",chips([[1,"1 小節"],[2,"2 小節"],[0,"なし"]],o.count,set("count"))),field("メトロノーム",chips([[true,"鳴らす"],[false,"鳴らさない"]],o.click,set("click")))),field("伴奏",chips([[true,"楽譜を鳴らす"],[false,"鳴らさない"]],o.back,set("back"))),
    el("p",{class:"hint"},`選んだ小節（入力中はカーソルの小節）の頭から録り、最後に弾いた小節までを、選んだ声部に書きます。そこにあった音は置き換わります。速さは再生の速さ（今は ${Math.round(PL.rate*100)}%）に従います。`+(again?"「決定」を押すと、直前の録音を、この設定でそろえ直します。":""))];
  if(!await dialog({title:"録音の設定",cls:"wide",body:d,okText:first?"録音を始める":"決定"}))return false;LS.set("record",o);if(again){const t=E.take;travel(-1);putRecord(t,o)}return true}
/* 録音中のキー：Space か録音のキーで止める。Esc で捨てる。ほかは効かない */
const recKey=e=>{const c=keyCmd(e,KB.set,"modeNote",false);return e.key===" "||c==="record"?"record":e.key==="Escape"?"esc":null};
