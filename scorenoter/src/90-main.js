/* =========================================================
   道具の帯・パネル・メニュー・キー・起動画面・保存
   ========================================================= */
$("#glyphDefs").innerHTML=glyphDefs(Object.keys(GLYPHS));
const DUR_NAME={1:"全音符",2:"2 分音符",4:"4 分音符",8:"8 分音符",16:"16 分音符",32:"32 分音符"},DUR_KEY={1:7,2:6,4:5,8:4,16:3,32:2};
const ART_NAME={stacc:["スタッカート","Shift+S","staccA"],tenuto:["テヌート","Shift+N","tenutoA"],accent:["アクセント","Shift+V","accentA"],marcato:["マルカート","Shift+O","marcA"],stiss:["スタッカーティッシモ","","stissA"],fermata:["フェルマータ","","fermataA"],trill:["トリル","","trill"],turn:["ターン","","turn"],prall:["プラルトリラー","","prall"],mordent:["モルデント","","mordent"],upbow:["アップボウ","","upBow"],downbow:["ダウンボウ","","downBow"],arpeggio:["アルペジオ","","arpeggio"],breath:["ブレス","","breath"]};
const ACC_NAME=[[-2,"ダブルフラット","","dflat"],[-1,"フラット","-","flat"],[0,"ナチュラル","=","natural"],[1,"シャープ","+","sharp"],[2,"ダブルシャープ","","dsharp"]];
const ttl=(n,k)=>k?`${n}（${keyTxt(k)}）`:n;
const artIcon=a=>["stacc","tenuto","accent","marcato","stiss"].includes(a)?gsvg([["head4",-.59,1.1,1],[ART_NAME[a][2],-GW(ART_NAME[a][2])/2,-.4,1]],[-2.2,-2.4,4.4,4.8]):a==="arpeggio"?`<svg class="g" viewBox="-2.4 -2.4 4.8 4.8" aria-hidden="true"><use href="#g-arpeggio" transform="translate(.25 2) rotate(-90) scale(.004)"/><use href="#g-arpeggio" transform="translate(.25 1) rotate(-90) scale(.004)"/><use href="#g-arpeggio" transform="translate(.25 0) rotate(-90) scale(.004)"/><use href="#g-arpeggio" transform="translate(.25 -1) rotate(-90) scale(.004)"/></svg>`:gico(ART_NAME[a][2],a==="fermata"||a==="turn"||a==="prall"||a==="mordent"?3.8:3.4);
const tool=(id,label,key,html,fn,at={})=>el("button",{class:"tool",type:"button",id,"aria-label":label,title:ttl(label,key),html,onclick:fn,"aria-pressed":"false",...at});

/* ---------- 道具の帯 ---------- */
(function(){
  const T=$("#tbar"),vs=()=>el("div",{class:"vs"}),svg=n=>`<svg class="i" aria-hidden="true"><use href="#i-${n}"/></svg>`;
  T.append(tool("tIn","入力","N",svg("pen"),()=>setInput(!E.input)),vs());
  for(const d of DURS)T.append(tool("tD"+d,DUR_NAME[d],String(DUR_KEY[d]),gsvg([["met"+d,-.75,1.35,.95]],[-2.1,-2.6,4.4,4.8]),()=>setDur(d)));
  T.append(tool("tDot","付点",".",gsvg([["head4",-1,0,1],["metDot",.7,0,1.3]],[-2.1,-2.3,4.4,4.6]),()=>toggleDot()),tool("tRest","休符","0",gico("rest4",4.4),()=>{if(E.input){E.rest=!E.rest;refreshBar();drawOver()}else doRest()}),
    tool("tTie","タイ","T",gsvg([["head4",-2.3,.6,1],["head4",1.1,.6,1]],[-2.8,-2.8,5.6,5.6],'<path d="M-1.6 -.4C-.8 -1.6 .9 -1.6 1.7 -.4C.9 -1.2 -.8 -1.2 -1.6 -.4Z"/>'),doTie));
  const tu=tool("tTu","連符","",gsvg([["tu3",-.6,.8,1.2]],[-2.3,-2.3,4.6,4.6],'<path d="M-2 -.6V-1.3H2V-.6" fill="none" stroke="currentColor" stroke-width=".18" transform="translate(0 -.4)"/>'),null,{"aria-haspopup":"true"});tu.removeAttribute("aria-pressed");T.append(tu,vs());menuButton(tu,tupletMenu);
  for(const[a,n,k,g]of ACC_NAME)T.append(tool("tA"+a,n,k,gico(g,3.9),()=>doAcc(a)));T.append(vs());
  for(const a of["stacc","tenuto","accent","marcato","fermata"])T.append(tool("tR"+a,ART_NAME[a][0],ART_NAME[a][1],artIcon(a),()=>doArt(a)));T.append(vs());
  for(const v of[0,1])T.append(tool("tV"+v,"声部 "+(v+1),"Ctrl+Alt+"+(v+1),"",()=>doVoice(v),{class:"tool t2"}));$("#tV0").textContent="声部 1";$("#tV1").textContent="2";
  const ib=(id,label,key,n,fn,cls="ib",tg)=>el("button",{class:cls,type:"button",id,"aria-label":label,title:ttl(label,key),html:svg(n),onclick:fn,"aria-pressed":tg?"false":null});
  T.append(el("div",{class:"tr"},el("span",{class:"tm mono",id:"tm"},"0:00"),ib("tStart","先頭へ","","stepb",()=>{const on=PL.on;stopPlay(true);if(!on&&!E.input)setSel([]);if(on){E.sel=[];play()}work.scrollTop=0;work.scrollLeft=0;refresh();markSel()}),ib("tPlay","再生","Space","play",()=>play()),ib("tLoop","くり返し","","loop",()=>{E.loop=!E.loop;if(PL.on){stopPlay();play()}refreshBar()},"ib",true),
    el("button",{class:"ib",type:"button",id:"tMet","aria-label":"メトロノーム",title:"メトロノーム","aria-pressed":"false",html:'<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6l4 18H5zM6.500 16h11M12 16l5-10"/></svg>',onclick:()=>{PL.metro=!PL.metro;refreshBar()}}),el("button",{class:"tool t2",type:"button",id:"tRate",title:"再生の速さ","aria-haspopup":"true"},"100%")));
  menuButton($("#tRate"),()=>[...[50,60,70,80,90,100,110,125,150].map(r=>[r+"%","",()=>{PL.rate=r/100;if(PL.on){stopPlay();const s=E.sel;E.sel=[];play();E.sel=s}refreshBar()},{on:Math.round(PL.rate*100)===r}]),"-",["1 小節の予備拍","",()=>{PL.count=!PL.count},{on:PL.count}]]);
})();
function tupletMenu(){const o=!E.input&&selObjs()[0];return[...[3,2,4,5,6,7].map(n=>[n+" 連符","Ctrl+"+n,()=>doTuplet(n)]),"-",["連符をやめる","",()=>{let id;edit("連符をやめる",S=>{id=breakTuplet(S,o.e.id)});if(id)setSel([{id}])},{off:!(o&&o.e.tu)}]]}
const press=(id,v)=>{const b=$("#"+id);if(b)b.setAttribute("aria-pressed",String(!!v))};
function refreshBar(){
  if(!E.S)return;const L=selObjs(),e=E.input?null:L.length?L[0].e:null,d=e?(e.mr?0:e.d):E.dur,dt=e?e.dots||0:E.dots;press("tIn",E.input);for(const x of DURS)press("tD"+x,x===d);press("tDot",dt);press("tRest",E.input?E.rest:e&&e.r);press("tTie",e&&e.n&&e.n.some(n=>n.t));
  let al=null;if(E.input)al=E.acc;else if(L.length===1&&e.n&&(e.n.length===1||E.sel[0].n!=null)){const n=e.n[E.sel[0].n||0];if(n)al=toDisp(n,trAt(L[0].pi,L[0].mi)).a}for(const[a]of ACC_NAME)press("tA"+a,a===al);
  const ar=(L[0]&&L[0].e.ar)||[];for(const a of["stacc","tenuto","accent","marcato","fermata"])press("tR"+a,ar.includes(a));const v=E.input?E.cur.vi:L.length?L[0].vi:E.voice;press("tV0",v===0);press("tV1",v===1);
  press("tLoop",E.loop);press("tMet",PL.metro);const p=$("#tPlay"),on=PL.on;p.innerHTML=`<svg class="i" aria-hidden="true"><use href="#i-${on?"pause":"play"}"/></svg>`;p.setAttribute("aria-label",on?"停止":"再生");p.title=ttl(on?"停止":"再生","Space");$("#tRate").textContent=Math.round(PL.rate*100)+"%";
  if(!on){const s=E.resume||0;$("#tm").textContent=s?clock(perform(E.S),s):"0:00"}
}

/* ---------- 状態の帯 ---------- */
function refreshStatus(){
  const L=selObjs(),at=E.ix.at;let p="",s="";if(E.input){const c=E.cur,a=at[Math.min(c.mi,at.length-1)],beat=WHOLE/a.ts.d;p=`${c.mi<at.length?a.num:a.num+1} 小節 ${+(c.t/beat+1).toFixed(2)} 拍`;s=`入力　${E.S.parts[c.pi].name}　声部 ${c.vi+1}`}
  else if(L.length){const o=L[0],a=at[o.mi],b=barsOf();p=b[0]===b[1]?`${a.num} 小節`+(L.length===1&&!o.e.mr?` ${+(o.t/(WHOLE/a.ts.d)+1).toFixed(2)} 拍`:""):`${a.num}〜${at[b[1]].num} 小節`;const nn=L.reduce((t,o)=>t+(o.e.n?o.e.n.length:0),0);s=L.length===1?(o.e.n?(E.sel[0].n!=null&&o.e.n[E.sel[0].n]?[o.e.n[E.sel[0].n]]:o.e.n).map(n=>pitchName(toDisp(n,trAt(o.pi,o.mi)))).join(" "):"休符"):nn?`${nn} 個の音符`:"休符"}
  else p=`${E.S.measures.length} 小節`;$("#sPos").textContent=p;$("#sSel").textContent=s;$("#sView").textContent=(E.part==null?"総譜":E.S.parts[E.part].name)+(E.S.parts.some(p=>INST[p.inst].tr[1]%12)?"　"+(E.concert?"実音":"移調譜"):"");
}

/* ---------- 左のパネル ---------- */
let leftKey="";
function refreshLeft(force){
  const S=E.S,key=E.tab+JSON.stringify(S.parts.map(p=>[p.id,p.inst,p.name,p.mute,p.solo]))+E.part+(E.tab==="parts"&&selObjs()[0]?selObjs()[0].pi:"");if(key===leftKey&&!force)return;leftKey=key;$$("#lTabs .tab").forEach(b=>b.setAttribute("aria-selected",String(b.dataset.t===E.tab)));const B=$("#lBody"),st=B.scrollTop;B.replaceChildren(E.tab==="parts"?partsPanel():marksPanel());B.scrollTop=st;
  $("#lTools").replaceChildren(E.tab==="parts"?el("button",{class:"ib sm",type:"button","aria-label":"パートを追加",title:"パートを追加",html:'<svg class="i" aria-hidden="true"><use href="#i-plus"/></svg>',onclick:addPartDlg}):"");
}
$$("#lTabs .tab").forEach(b=>b.addEventListener("click",()=>{E.tab=b.dataset.t;refreshLeft()}));
const mixChange=()=>{PL.setMix(E.S.parts);saveSoon();refreshLeft()};
function partsPanel(){const S=E.S,cur=selObjs()[0];return el("div",null,S.parts.map((p,i)=>{
  const nm=el("button",{class:"nm",type:"button",title:"選ぶ（ダブルクリックで名前を変える）",onclick:()=>{const j=E.L.F.findIndex(f=>f.pi===i);if(j<0)return;selectBars(0,S.measures.length-1,j,j+p.staves-1)},ondblclick:()=>renamePart(i,nm)},p.name||"名前なし");
  const more=el("button",{class:"ib sm",type:"button","aria-label":p.name+"の操作",title:"操作",html:'<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h.01M12 12h.01M18 12h.01" stroke-width="2.500"/></svg>'});menuButton(more,()=>partMenu(i,nm));const ms=(t,k,l)=>el("button",{class:"ib sm ms",type:"button","aria-pressed":String(!!p[k]),"aria-label":p.name+"を"+l,title:l,onclick:()=>{p[k]=!p[k];mixChange()}},t);
  return el("div",{class:"part"+(cur&&cur.pi===i?" on":"")+(p.mute?" off":"")},el("div",{class:"h"},nm,ms("M","mute","ミュート"),ms("S","solo","ソロ"),more),slider("音量",Math.round(p.vol*100),{def:80,fn:v=>{p.vol=v/100;PL.setMix(S.parts);saveSoon()}}))}),el("p",{class:"hint",style:"font-size:12px"},"名前を押すと、そのパートを選びます。"))}
function renamePart(i,nm){const p=E.S.parts[i],t=tf(p.name,()=>{},{"aria-label":"パートの名前"});t.addEventListener("blur",()=>{const v=t.value.trim();if(v&&v!==p.name)edit("パートの名前",S=>{S.parts[i].name=v});leftKey="";refreshLeft()});nm.replaceWith(t);t.focus();t.select()}
function partMenu(i,nm){const S=E.S,n=S.parts.length;return[["楽器を変更…","",()=>changeInstDlg(i)],["名前を変更","",()=>renamePart(i,nm)],["略称を変更…","",async()=>{const x=inp(S.parts[i].abbr,{"data-focus":true});if(await dialog({title:"略称を変更",body:field("2 段目から出す名前",x),okText:"変更する",cls:"confirm"}))edit("略称",S=>{S.parts[i].abbr=x.value.trim()})}],"-",["上へ","",()=>movePart(i,-1),{off:i===0}],["下へ","",()=>movePart(i,1),{off:i===n-1}],"-",["このパートだけ表示","",()=>setView({part:E.part===i?null:i,sel:[]}),{on:E.part===i}],"-",["削除","",()=>{edit("パートを削除",S=>removePart(S,i));},{off:n<2}]]}
function movePart(i,d){const f=E.part!=null?E.S.parts[E.part].id:null;edit("パートの並べ替え",S=>{const[p]=S.parts.splice(i,1);S.parts.splice(i+d,0,p)});if(f!=null){E.part=E.S.parts.findIndex(p=>p.id===f);relayout();refresh()}}
const instOpts=()=>INST_GROUPS.map(([g,en,o])=>({group:g,list:Object.keys(o).map(k=>[k,o[k][0]])}));
async function addPartDlg(){const s=sel(instOpts(),"flute",null,"in");if(await dialog({title:"パートを追加",body:field("楽器",s),okText:"追加する",cls:"confirm"})){E.part=null;edit("パートを追加",S=>addPart(S,s.value))}}
async function changeInstDlg(i){const s=sel(instOpts(),E.S.parts[i].inst,null,"in"),h=el("p",{class:"hint"},"鳴る高さは変わりません。移調楽器にすると、譜面の音と調号が変わります。");await dialog({title:"楽器を変更",body:[field("楽器",s),h],okText:"変更する",cls:"confirm",ok:()=>{let r=true;if(s.value!==E.S.parts[i].inst)edit("楽器の変更",S=>{r=changeInst(S,i,s.value)});if(!r)h.textContent="下の段に音が残っているため、1 段の楽器に変えられません。先に下の段の音を削除してください。";return r}})}

function marksPanel(){
  const pal=(...b)=>el("div",{class:"pal"},b),t=(label,html,fn)=>{const b=tool(null,label,"",html,fn);b.removeAttribute("aria-pressed");return b},ch=(l,fn,title)=>el("button",{class:"chip",type:"button",title:title||null,onclick:fn},l);
  const lines=(d,g=[])=>gsvg(g,[-2.6,-.6,5.2,5.2],`<g stroke="currentColor" stroke-width=".13" opacity=".5"><path d="M-2.400 0h4.800M-2.400 1h4.800M-2.400 2h4.800M-2.400 3h4.800M-2.400 4h4.800"/></g>${d}`),bar=(k,b)=>{const o=[];const v=(x,w)=>o.push(`<path d="M${x} 0V4" stroke="currentColor" stroke-width="${w}"/>`),dt=x=>o.push(`<circle cx="${x}" cy="1.5" r=".22"/><circle cx="${x}" cy="2.5" r=".22"/>`);b(v,dt);return lines(o.join(""))};
  const bl=(k,l,b)=>t(l,bar(k,b),()=>barEdit("小節線",(S,a,z)=>{k==="single"?delete S.measures[z].bl:S.measures[z].bl=k;delete S.measures[z].re}));
  return el("div",{class:"accs"},
    section("p-clef","音部記号","Clef",pal(Object.entries(CLEFS).map(([k,c])=>t(c.name,gsvg([[c.g,-1.35,c.y-2,1]],[-3.6,-3.9,7.2,7.8]),()=>setClef(k))))),
    section("p-key","調号","Key",el("div",{class:"chips"},[0,1,2,3,4,5,6,7,-1,-2,-3,-4,-5,-6,-7].map(k=>ch(KEY_NAMES[k][0],()=>setKey(k),`${k?(k>0?"♯":"♭")+" "+Math.abs(k)+" つ":"調号なし"}（${KEY_NAMES[k].join(" ／ ")}）`))),{open:false}),
    section("p-ts","拍子","Time",el("div",{class:"chips"},[[4,4],[3,4],[2,4],[2,2],[6,8],[3,8],[9,8],[12,8],[5,4],[7,8]].map(([n,d])=>ch(n+"/"+d,()=>setTS({n,d}))),ch("C",()=>setTS({n:4,d:4,sym:"c"}),"4/4 を C で書く"),ch("¢",()=>setTS({n:2,d:2,sym:"cut"}),"2/2 を ¢ で書く"),ch("その他…",tsDialog)),{open:false}),
    section("p-bar","小節線と反復","Barline",[pal(bl("single","普通の小節線",v=>v(0,.16)),bl("double","複縦線",v=>{v(-.3,.16);v(.3,.16)}),bl("final","終止線",v=>{v(-.4,.16);v(.3,.5)}),t("反復開始",bar(0,(v,d)=>{v(-.8,.5);v(-.1,.16);d(.5)}),()=>barEdit("反復開始",(S,a)=>{S.measures[a].rs=!S.measures[a].rs||undefined})),t("反復終了",bar(0,(v,d)=>{d(-.5);v(.1,.16);v(.8,.5)}),()=>barEdit("反復終了",(S,a,b)=>{const m=S.measures[b];m.re=m.re?undefined:2;delete m.bl})),t("セーニョ",gico("segno",4.6),()=>setMark("segno")),t("コーダ",gico("coda",5.2),()=>setMark("coda"))),
      el("div",{class:"chips",style:"margin-top:8px"},ch("1.",()=>setVolta([1]),"1 番かっこ"),ch("2.",()=>setVolta([2]),"2 番かっこ"),ch("To Coda",()=>setMark("tocoda")),ch("Fine",()=>setMark("fine")),Object.entries({dc:"D.C.",dcfine:"D.C. al Fine",dccoda:"D.C. al Coda",ds:"D.S.",dsfine:"D.S. al Fine",dscoda:"D.S. al Coda"}).map(([k,l])=>ch(l,()=>barEdit("ジャンプ",(S,a,b)=>{const m=S.measures[b];m.jump=m.jump===k?undefined:k}))))]),
    section("p-dyn","強弱","Dynamics",[pal(["ppp","pp","p","mp","mf","f","ff","fff","fp","sf","sfz","rfz"].map(d=>{let x=0;const g=[...d].map(c=>{const r=[DYN_G[c],x,0,1];x+=GW(DYN_G[c]);return r}),s=Math.max(3.6,x+.6);return t(d,gsvg(g.map(q=>[q[0],q[1]-x/2,.5,1]),[-s/2,-s/2,s,s]),()=>setDyn(d))}))]),
    section("p-line","線","Lines",pal(t(ttl("スラー","S"),'<svg class="g" viewBox="-2.6 -2.6 5.2 5.2" aria-hidden="true"><path d="M-2 .8C-1 -1 1 -1 2 .8C1 -.6 -1 -.6 -2 .8Z"/></svg>',()=>doSpan("slur","スラー")),t(ttl("クレッシェンド","<"),'<svg class="g" viewBox="-2.6 -2.6 5.2 5.2" aria-hidden="true"><path d="M2-.9L-2 0L2 .9" fill="none" stroke="currentColor" stroke-width=".16"/></svg>',()=>doSpan("cresc","クレッシェンド")),t(ttl("デクレッシェンド",">"),'<svg class="g" viewBox="-2.6 -2.6 5.2 5.2" aria-hidden="true"><path d="M-2-.9L2 0L-2 .9" fill="none" stroke="currentColor" stroke-width=".16"/></svg>',()=>doSpan("dim","デクレッシェンド")))),
    section("p-art","奏法と装飾","Articulations",pal(Object.keys(ART_NAME).map(a=>t(ttl(ART_NAME[a][0],ART_NAME[a][1]),artIcon(a),()=>doArt(a))))),
    section("p-txt","文字","Text",el("div",{class:"acts-l",style:"margin-top:0"},link("歌詞",()=>startText("ly"),"",ttl("歌詞","Ctrl+L")),link("歌詞をまとめて流し込む",pourDialog),link("コードネーム",()=>startText("ch"),"",ttl("コードネーム","Ctrl+K")),link("文字",()=>startText("tx")))));
}
const setMark=k=>barEdit("記号",(S,a,b)=>{const m=S.measures[k==="fine"||k==="tocoda"?b:a];m.mark=m.mark===k?undefined:k}),setVolta=v=>barEdit("かっこ",(S,a,b)=>{const on=JSON.stringify(S.measures[a].vo)!==JSON.stringify(v);for(let i=a;i<=b;i++)S.measures[i].vo=on?v:undefined;if(v[0]===1&&on&&!S.measures[b].re){S.measures[b].re=2;delete S.measures[b].bl}});
async function tsDialog(){const a=E.ix.at[(barsOf()||[0])[0]].ts,n=inp(a.n,{type:"number",min:1,max:16,"data-focus":true}),d=chips([2,4,8,16].map(v=>[v,"/ "+v]),a.d);if(await dialog({title:"拍子",body:[field("拍の数",n),field("1 拍の音符",d)],okText:"変更する",cls:"confirm"}))setTS({n:clamp(Math.round(+n.value)||4,1,16),d:d.value})}

/* ---------- 右のパネル ---------- */
function refreshRight(){
  const B=$("#rBody"),A=document.activeElement,lab=A&&B.contains(A)&&A.getAttribute("aria-label"),st=B.scrollTop,L=selObjs(),b=barsOf();
  B.replaceChildren(el("div",{class:"accs"},L.length||E.input?[L.length?noteSec(L):null,L.length?markSec(L):null,L.length?textSec(L):null,barSec(b,false),L.length?layoutSec(L):null]:[songSec(),barSec([0,0],true),pageSec()]));B.scrollTop=st;
  if(lab){const n=$(`[aria-label="${CSS.escape(lab)}"]`,B);if(n)n.focus()}
}
const one=(L,f)=>{const v=L.map(f);return v.every(x=>x===v[0])?v[0]:undefined};
function noteSec(L){
  const o=L[0],e=o.e,S=E.S,body=[];const noted=L.filter(o=>o.e.n),k=E.sel.length===1?(E.sel[0].n??(e.n&&e.n.length===1?0:null)):null;
  if(L.length===1&&e.n&&k!=null&&e.n[k]){const T=trAt(o.pi,o.mi),w=toDisp(e.n[k],T),put=(l,f)=>edit(l,S=>{const x=buildIndex(S).map.get(e.id).e,n=x.n[k],q=fromDisp(f(toDisp(n,T)),T);n.p=q.p;n.a=q.a;sortNotes(x);const i=x.n.indexOf(n);E.sel=[x.n.length>1?{id:e.id,n:Math.max(0,i)}:{id:e.id}]});
    const I=INST[S.parts[o.pi].inst],m=midiOf(e.n[k]);body.push(el("div",{class:"g2"},fl("音名",sel([..."CDEFGAB"].map((c,i)=>[i,c]),mod(w.p,7),v=>put("音の高さ",w=>({p:Math.floor(w.p/7)*7+ +v,a:w.a})))),nf("オクターブ",Math.floor(w.p/7),{min:0,max:9,fn:v=>put("音の高さ",w=>({p:v*7+mod(w.p,7),a:w.a}))})),sub("臨時記号"),chips(ACC_NAME.map(([a,n])=>[a,["♭♭","♭","♮","♯","𝄪"][a+2],n]),w.a,v=>put("臨時記号",w=>({p:w.p,a:v}))),sub("臨時記号の表示"),chips([["","必要なとき"],["show","出す"],["paren","括弧付き"]],e.n[k].ac||"",v=>edit("臨時記号の表示",S=>{const n=buildIndex(S).map.get(e.id).e.n[k];if(v)n.ac=v;else delete n.ac})));
    if(m<I.lo||m>I.hi)body.push(el("p",{class:"hint"},`${plainName(I.name)}の音域の外です。`));if(I.tr[1]&&!E.concert)body.push(el("p",{class:"hint"},`実音は ${pitchName(e.n[k])} です。`))}
  else body.push(el("dl",{class:"kv"},el("dt",null,"選択"),el("dd",null,noted.length?`${noted.length} 個の音符`:"休符"),e.n&&L.length===1?[el("dt",null,"音"),el("dd",null,e.n.map(n=>pitchName(toDisp(n,trAt(o.pi,o.mi)))).join(" "))]:null,L.length===1?[el("dt",null,"長さ"),el("dd",null,e.mr?"小節全体":DUR_NAME[e.d].replace("音符",e.r?"休符":"音符")+["","（付点）","（複付点）"][e.dots||0]+(e.tu?`、${e.tu.n} 連符`:""))]:null));
  const A=[];if(noted.length)A.push(link("オクターブ上げる",()=>doMove("oct",1),"",ttl("1 オクターブ上げる","Shift+↑")),link("下げる",()=>doMove("oct",-1),"",ttl("1 オクターブ下げる","Shift+↓")),link("異名同音",doRespell,"",ttl("異名同音に替える","J")),link("移調…",transposeDlg));if(L.length===1&&!e.mr)A.push(link("複付点",()=>toggleDot(2)));if(L.length===1&&e.r&&!e.mr)A.push(tgl("休符を隠す",e.hid,v=>edit("休符の表示",S=>{const x=buildIndex(S).map.get(e.id).e;if(v)x.hid=1;else delete x.hid})));
  if(A.length)body.push(el("div",{class:"acts-l"},A));return section("i-note","音","Note",body);
}
function markSec(L){const e=L[0].e;return section("i-mark","演奏記号","Marks",[el("div",{class:"mini"},Object.keys(ART_NAME).map(a=>tool(null,ART_NAME[a][0],ART_NAME[a][1],artIcon(a),()=>doArt(a),{"aria-pressed":String(L.some(o=>(o.e.ar||[]).includes(a)))}))),
  sub("強弱"),sel([["","なし"],...DYN_ALL.map(d=>[d,d])],e.dy||"",v=>setDyn(v||null)),sub("線"),el("div",{class:"acts-l",style:"margin-top:4px"},link("スラー",()=>doSpan("slur","スラー")),link("クレッシェンド",()=>doSpan("cresc","クレッシェンド")),link("デクレッシェンド",()=>doSpan("dim","デクレッシェンド")))],{mod:!!(e.dy||e.ar)})}
function textSec(L){if(L.length!==1)return section("i-text","歌詞とコード","Text",el("div",{class:"acts-l",style:"margin-top:0"},link("歌詞をまとめて流し込む",pourDialog)),{open:false});
  const o=L[0],e=o.e,T=trAt(o.pi,o.mi),up=(l,f)=>edit(l,S=>f(buildIndex(S).map.get(e.id).e));return section("i-text","歌詞とコード","Text",[el("div",{class:"g2"},fl("コードネーム",tf(transposeChord(e.ch||"",T.d,T.c),v=>up("コードネーム",x=>{if(v.trim())x.ch=transposeChord(v.trim(),-T.d,-T.c);else delete x.ch}),{"aria-label":"コードネーム"})),fl("文字",tf(e.tx,v=>up("文字",x=>{if(v.trim())x.tx=v.trim();else delete x.tx}),{"aria-label":"文字"}))),
    e.n?[0,1,2].map(i=>fl(`歌詞 ${i+1} 番`,tf(((e.ly||[])[i]||{}).t,v=>up("歌詞",x=>{const h=/-$/.test(v)||((x.ly||[])[i]||{}).h;setLyric(x,i,{t:v.replace(/-$/,"").trim(),...(h?{h:1}:{})})}),{"aria-label":`歌詞 ${i+1} 番`}))):null,el("div",{class:"acts-l"},e.n?link("譜面の上で打つ",()=>startText("ly"),"",ttl("歌詞","Ctrl+L")):null,e.n?link("まとめて流し込む",pourDialog):null)],{open:false,mod:!!(e.ch||e.tx||e.ly)})}
function barSec(b,top){
  const S=E.S,[a,z]=b,m=S.measures[a],n=S.measures[z],A=E.ix.at[a],f=curStaff(),P=S.parts[f.pi],up=(l,fn)=>edit(l,S=>fn(S.measures[a],S.measures[z],S)),tv=A.ts.n+"/"+A.ts.d+(A.ts.sym||""),TL=[["4/4",{n:4,d:4}],["3/4",{n:3,d:4}],["2/4",{n:2,d:4}],["2/2",{n:2,d:2}],["6/8",{n:6,d:8}],["9/8",{n:9,d:8}],["12/8",{n:12,d:8}],["3/8",{n:3,d:8}],["5/8",{n:5,d:8}],["7/8",{n:7,d:8}],["5/4",{n:5,d:4}],["6/4",{n:6,d:4}],["4/4c",{n:4,d:4,sym:"c"}],["2/2cut",{n:2,d:2,sym:"cut"}]],tl=TL.map(([k])=>[k,k==="4/4c"?"C（4/4）":k==="2/2cut"?"¢（2/2）":k]);if(!TL.some(x=>x[0]===tv))tl.unshift([tv,`${A.ts.n}/${A.ts.d}`]);tl.push(["x","その他…"]);
  const cap=WHOLE*A.ts.n/A.ts.d,body=[el("div",{class:"g2",style:"gap:14px 16px"},fl("拍子",sel(tl,tv,v=>{if(v==="x"){refreshRight();return tsDialog()}const t=TL.find(x=>x[0]===v);if(t){if(top)E.sel=[];setTS(t[1])}})),fl("調号（実音）",sel([-7,-6,-5,-4,-3,-2,-1,0,1,2,3,4,5,6,7].map(k=>[k,`${KEY_NAMES[k][0]} ／ ${KEY_NAMES[k][1]}`]),A.key,v=>edit("調号",S=>setBarAttr(S,a,"key",+v)))),
      top?null:fl("音部記号",sel(Object.entries(CLEFS).map(([k,c])=>[k,c.name]),clefAt(S,P,f.si,a),setClef)),top?null:fl("練習番号",tf(m.reh,v=>up("練習番号",m=>{m.reh=v.trim()||undefined}),{"aria-label":"練習番号"}))),
    sub("テンポ",m.tempo&&a>0?link("外す",()=>up("テンポ",m=>{delete m.tempo})):null)];
  const T=A.tempo,st=o=>up("テンポ",m=>{m.tempo={...{bpm:T.bpm,d:T.d,dots:T.dots||0,txt:m.tempo?m.tempo.txt||"":""},...o}});body.push(el("div",{class:"g2",style:"gap:6px 16px"},sel([[2,0],[2,1],[4,0],[4,1],[8,0]].map(([d,t])=>[d+"."+t,(t?"付点 ":"")+DUR_NAME[d]]),T.d+"."+(T.dots||0),v=>{const[d,t]=v.split(".");st({d:+d,dots:+t})}),nf("＝",T.bpm,{min:10,max:400,fn:v=>st({bpm:v})})),fl("速度のことば",tf(m.tempo&&m.tempo.txt,v=>st({txt:v.trim()}),{"aria-label":"速度のことば",placeholder:"Allegro"})));
  if(top||a===z)body.push(sub("この小節の長さ"),chips([["","拍子のとおり"],...(A.ts.d<=8?Array.from({length:Math.min(4,A.ts.n-1)},(_,i)=>[(i+1)+"",`${i+1} 拍`]):[])],m.len?String(m.len.n*A.ts.d/m.len.d):"",v=>edit("小節の長さ",S=>{const lost=setTimeSig(S,a,A.ts,v?{n:+v,d:A.ts.d}:null);if(lost)toast(`小節線をまたぐ連符 ${lost} 個を休符にしました`)})));
  if(!top)body.push(sub("小節線と反復"),el("div",{class:"g2",style:"gap:14px 16px"},fl("右の小節線",sel([["","普通"],["double","複縦線"],["final","終止線"],["dashed","破線"],["none","なし"]],n.bl||"",v=>up("小節線",(m,n)=>{n.bl=v||undefined;if(v)n.re=undefined}))),fl("反復の回数",sel([["","なし"],...[2,3,4,5,6,7,8,9].map(k=>[k,k+" 回"])],n.re||"",v=>up("反復",(m,n)=>{n.re=+v||undefined;if(v)n.bl=undefined}))),
      fl("かっこの番号",tf(m.vo?m.vo.join(", "):"",v=>{const q=(v.replace(/[０-９]/g,c=>String.fromCharCode(c.charCodeAt(0)-0xfee0)).match(/\d/g)||[]).map(Number).filter(Boolean);edit("かっこ",S=>{for(let i=a;i<=z;i++)S.measures[i].vo=q.length?uniq(q):undefined})},{"aria-label":"かっこの番号",placeholder:"1, 2"})),fl("記号",sel([["","なし"],["segno","Segno"],["coda","Coda"],["tocoda","To Coda"],["fine","Fine"]],m.mark||"",v=>up("記号",m=>{m.mark=v||undefined}))),fl("ジャンプ",sel([["","なし"],["dc","D.C."],["dcfine","D.C. al Fine"],["dccoda","D.C. al Coda"],["ds","D.S."],["dsfine","D.S. al Fine"],["dscoda","D.S. al Coda"]],n.jump||"",v=>up("ジャンプ",(m,n)=>{n.jump=v||undefined}))),el("div",{style:"align-self:end"},tgl("反復開始",m.rs,v=>up("反復開始",m=>{m.rs=v||undefined})))),
    sub("この小節の後ろで"),chips([["","自動"],["line","改行"],["page","改ページ"]],n.brk||"",v=>up("改行",(m,n)=>{n.brk=v||undefined})),el("div",{class:"acts-l"},link("前に挿入",()=>insertBars("before")),link("後ろに挿入",()=>insertBars("after"),"",ttl("小節を後ろに足す","Ctrl+B")),link("空にする",clearBars),link("小節を削除",removeBars,"del")));
  return section(top?"i-top":"i-bar",top?"曲の頭":a===z?`小節 ${A.num}`:`小節 ${A.num}〜${E.ix.at[z].num}`,"Measure",body,{open:top||L0()});
}
const L0=()=>!!E.bar||E.input;
function layoutSec(L){const ids=L.map(o=>o.e.id),set=(l,k,v)=>edit(l,S=>eachEvent(S,ids,e=>{if(!e.n)return;if(v)e[k]=v;else delete e[k]}));return section("i-lay","レイアウト","Layout",[sub("棒の向き"),chips([["","自動"],["up","上"],["down","下"]],one(L,o=>o.e.stem||""),v=>set("棒の向き","stem",v)),sub("連桁"),chips([["","自動"],["break","前と切る"],["join","前とつなぐ"]],one(L,o=>o.e.bm||""),v=>set("連桁","bm",v))],{open:false,mod:L.some(o=>o.e.stem||o.e.bm)})}
function songSec(){const S=E.S,f=(k,l,ph)=>fl(l,tf(S[k],v=>edit(l,S=>{S[k]=v.trim()}),{"aria-label":l,placeholder:ph||null}));return section("i-song","曲","Song",[f("title","曲名","無題"),f("subtitle","副題"),f("composer","作曲者"),f("lyricist","作詞者")])}
function pageSec(){const O=E.S.layout,D=LAYOUT0,set=(l,k,v)=>edit(l,S=>{S.layout[k]=v}),mod=Object.keys(D).some(k=>O[k]!==D[k]),sl=(l,k,o)=>slider(l,O[k],{...o,def:D[k],fn:(v,f)=>{E.S.layout[k]=v;f?commit(l):relayout()}});
  return section("i-page","ページ","Page",[el("div",{class:"g2",style:"gap:14px 16px"},fl("用紙",sel(Object.keys(PAGES).map(k=>[k,k]),O.page,v=>set("用紙","page",v))),fl("書体",sel([["mincho","明朝"],["gothic","ゴシック"]],O.font,v=>set("書体","font",v)))),el("div",{style:"margin-top:12px"},chips([[0,"縦"],[1,"横"]],O.land?1:0,v=>set("用紙の向き","land",v))),
    el("div",{style:"margin-top:10px"},sl("五線の高さ","staff",{min:4,max:12,step:.5,fmt:v=>v+" mm"}),sl("余白","margin",{min:5,max:35,fmt:v=>v+" mm"}),sl("音符の間隔","density",{min:.7,max:1.8,step:.05,fmt:v=>Math.round(v*100)+"%"}),sl("組段の間隔","sysGap",{min:6,max:24,step:.5}),sl("段の間隔","staffGap",{min:4,max:16,step:.5})),
    fl("1 段に入れる小節",sel([[0,"自動"],...[1,2,3,4,5,6,7,8,10,12].map(n=>[n,n+" 小節"])],O.perSys,v=>set("1 段の小節数","perSys",+v))),el("div",{class:"chips",style:"margin-top:14px"},tgl("小節番号",O.nums,v=>set("小節番号","nums",v?1:0)),tgl("パート名",O.names,v=>set("パート名","names",v?1:0))),mod?el("div",{class:"acts-l"},link("ページをリセット",()=>edit("ページをリセット",S=>{S.layout={...LAYOUT0}}),"del")):null],{mod});}
function refresh(){if(!E.S)return;refreshBar();refreshStatus();refreshLeft();refreshRight();const d=$("#dname");if(document.activeElement!==d)d.value=E.S.title;document.title=(E.S.title||"無題")+" — ScoreNoter"}

/* ---------- メニュー ---------- */
const MENUS=[["ファイル",()=>[["新しい楽譜…","",()=>newDialog()],["開く…","Ctrl+O",openFile],"-",["保存","Ctrl+S",saveFile],["書き出し…","Ctrl+E",exportDialog],["印刷…","Ctrl+P",printScore],"-",["起動画面に戻る","",goHome]]],
["編集",()=>[["取り消し"+(E.hp?"："+E.hist[E.hp].label:""),"Ctrl+Z",undo,{off:!E.hp}],["やり直し"+(E.hist[E.hp+1]?"："+E.hist[E.hp+1].label:""),"Ctrl+Shift+Z",redo,{off:!E.hist[E.hp+1]}],"-",...clipItems(),"-",["すべてを選択","Ctrl+A",selAll],["移調…","",transposeDlg,{off:!E.sel.length}],["連符","",null,{sub:tupletMenu()}]]],
["追加",()=>{const o={off:!E.sel.length};return[["入力","N",()=>setInput(!E.input),{on:E.input}],"-",["スラー","S",()=>doSpan("slur","スラー"),o],["クレッシェンド","<",()=>doSpan("cresc","クレッシェンド"),o],["デクレッシェンド",">",()=>doSpan("dim","デクレッシェンド"),o],["タイ","T",doTie,o],"-",["歌詞","Ctrl+L",()=>startText("ly"),o],["歌詞をまとめて流し込む…","",pourDialog,o],["コードネーム","Ctrl+K",()=>startText("ch"),o],["文字","",()=>startText("tx"),o],"-",["小節","",null,{sub:barItems()}],["パート…","",addPartDlg]]}],
["表示",()=>[["ページ","",()=>setView({view:"page"}),{on:E.view==="page"}],["横に流す","",()=>setView({view:"scroll"}),{on:E.view==="scroll"}],"-",["実音で表示","",()=>setView({concert:!E.concert}),{on:E.concert}],["表示するパート","",null,{sub:[["総譜","",()=>setView({part:null}),{on:E.part==null}],"-",...E.S.parts.map((p,i)=>[p.name,"",()=>setView({part:i,sel:[]}),{on:E.part===i}])]}],"-",["拡大","Ctrl++",()=>setZoom(E.zoom*1.2)],["縮小","Ctrl+-",()=>setZoom(E.zoom/1.2)],["幅に合わせる","Ctrl+0",fitZoom],["100%","Ctrl+1",()=>setZoom(1)],"-",["パネルを隠す","Ctrl+\\",togglePanels,{on:$("#ed").classList.contains("bare")}],["入力した音を鳴らす","",()=>{E.sound=!E.sound;LS.set("sound",E.sound)},{on:E.sound}],["MIDI キーボードを使う","",toggleMidi,{on:!!midi}]]],
["ヘルプ",()=>[["ショートカット一覧","?",showKeys],["使い方の案内","",tour]]]];
for(const[l,f]of MENUS){const b=el("button",{class:"mb",type:"button","aria-haspopup":"true","aria-expanded":"false"},l);menuButton(b,f);$("#menus").append(b)}
const clipItems=()=>{const o={off:!E.sel.length};return[["切り取り","Ctrl+X",()=>copy(true),o],["コピー","Ctrl+C",()=>copy(),o],["貼り付け","Ctrl+V",paste,{off:!E.clip}],["後ろにくり返す","R",repeatSel,o],["削除","Delete",del,o]]};
const barItems=()=>{const o={off:!barsOf()};return[["前に挿入","",()=>insertBars("before"),o],["後ろに挿入","Ctrl+B",()=>insertBars("after"),o],["末尾に追加…","",appendBars],"-",["空にする","",clearBars,o],["小節を削除","",removeBars,o]]};
const ctxMenu=()=>[...clipItems(),"-",["スラー","S",()=>doSpan("slur","スラー")],["タイ","T",doTie],["連符","",null,{sub:tupletMenu()}],["歌詞","Ctrl+L",()=>startText("ly")],["コードネーム","Ctrl+K",()=>startText("ch")],"-",["小節","",null,{sub:barItems()}],["ここから再生","Space",()=>play()]];
const togglePanels=()=>$("#ed").classList.toggle("bare");
$("#bLeft").addEventListener("click",()=>{$("#pRight").classList.remove("show");$("#pLeft").classList.toggle("show")});$("#bRight").addEventListener("click",()=>{$("#pLeft").classList.remove("show");$("#pRight").classList.toggle("show")});work.addEventListener("pointerdown",()=>$$(".panel.show").forEach(p=>p.classList.remove("show")));
$("#zIn").addEventListener("click",()=>setZoom(E.zoom*1.2));$("#zOut").addEventListener("click",()=>setZoom(E.zoom/1.2));$("#zVal").addEventListener("click",()=>setZoom(1));$("#brand").addEventListener("click",()=>goHome());$("#bExport").addEventListener("click",()=>exportDialog());
$("#dname").addEventListener("change",e=>edit("曲名",S=>{S.title=e.target.value.trim()}));$("#dname").addEventListener("keydown",e=>{if(e.isComposing)return;if(e.key==="Enter")e.target.blur();if(e.key==="Escape"){e.target.value=E.S.title;e.target.blur()}});
splitter($("#sLeft"),"--lw",1,260);splitter($("#sRight"),"--rw",-1,300);
/* 押したボタンにフォーカスを残さない（Space の二度押しを防ぐ） */
$("#ed").addEventListener("click",e=>{const b=e.target.closest("button");if(b&&e.detail>0&&!OPEN&&!$("dialog[open]")&&document.activeElement===b)work.focus({preventScroll:true})});

/* ---------- ダイアログ ---------- */
async function transposeDlg(){if(!needSel())return;const n=inp(2,{type:"number",min:-24,max:24,"data-focus":true}),q=chips([[1,"半音上"],[2,"全音上"],[3,"短 3 度上"],[5,"完全 4 度上"],[-1,"半音下"],[-2,"全音下"],[-3,"短 3 度下"],[-5,"完全 4 度下"]],2,v=>n.value=v);if(await dialog({title:"移調",body:[field("よく使う幅",q),field("半音の数（下げるときは − ）",n),el("p",{class:"hint"},"選んだ範囲の音とコードネームを動かします。調号は変わりません。")],okText:"移調する"})){const k=clamp(Math.round(+n.value)||0,-24,24);if(k)edit("移調",S=>transposeSel(S,E.sel,k))}}
const showKeys=()=>dialog({title:"ショートカット",body:keyTable(),okText:"",cancel:"閉じる",cls:"wide"});
async function newDialog(tpl=0){
  const list=[...TEMPLATES[tpl][1]],t=inp("",{placeholder:"無題","data-focus":true}),c=inp(""),pl=el("div",{class:"plist"}),add=sel([["","楽器を足す…"],...instOpts()],"",v=>{if(v){list.push(v);add.value="";draw()}},"in sm"),draw=()=>pl.replaceChildren(...list.map((k,i)=>el("button",{class:"chip",type:"button",title:"押すと外す","aria-label":INST[k].name+"を外す",onclick:()=>{list.splice(i,1);draw()}},INST[k].name+" ×")));draw();
  const tp=sel(TEMPLATES.map((x,i)=>[i,x[0]]),tpl,v=>{list.splice(0,list.length,...TEMPLATES[v][1]);draw()},"in sm"),key=sel([0,1,2,3,4,5,6,7,-1,-2,-3,-4,-5,-6,-7].map(k=>[k,`${KEY_NAMES[k][0]} メジャー ／ ${KEY_NAMES[k][1].replace("m"," マイナー")}`]),0,null,"in sm"),ts=sel(["4/4","3/4","2/4","2/2","6/8","9/8","12/8","5/4","7/8"].map(x=>[x,x]),"4/4",null,"in sm"),bpm=inp(100,{type:"number",min:20,max:300,class:"in sm"}),bars=inp(32,{type:"number",min:1,max:500,class:"in sm"}),pk=sel([["","なし"],["1","1 拍"],["2","2 拍"],["3","3 拍"]],"",null,"in sm"),er=el("p",{class:"hint"});
  if(await dialog({title:"新しい楽譜",cls:"wide",body:[el("div",{class:"cols"},field("曲名",t),field("作曲者",c)),el("div",{class:"cols"},field("ひな形",tp),field("楽器",add)),el("div",{class:"field"},pl),el("div",{class:"cols"},field("調",key),field("拍子",ts),field("テンポ（1 分間の拍数）",bpm),field("小節の数",bars),field("弱起",pk)),er],okText:"作る",ok:()=>{if(!list.length){er.textContent="楽器を 1 つ以上足してください。";return false}return true}})){
    const[n,d]=ts.value.split("/").map(Number),p=+pk.value;openScore(newScore({title:t.value.trim(),composer:c.value.trim(),insts:list,key:+key.value,ts:{n,d},bpm:clamp(+bpm.value||100,20,300),bars:clamp(Math.round(+bars.value)||32,1,500),pickup:p&&p<n?{n:p,d}:null}))}
}
async function exportDialog(){
  if(PL.on)stopPlay();closeInline(true);const S=E.S,o=LS.get("export",{fmt:"pdf",dpi:300,clear:false}),multi=S.parts.length>1,name=inp(fileName(S.title)),hint=el("p",{class:"hint"}),opt=el("div");let scope=E.part==null?"score":String(E.part);
  const X={pdf:"PDF",png:"PNG",svg:"SVG",mid:"MIDI",musicxml:"MusicXML"},pg=()=>["pdf","png","svg"].includes(o.fmt),sc=sel([["score","総譜"],["all","すべてのパート譜"],...S.parts.map((p,i)=>[i,p.name+" のパート譜"])],scope,v=>{scope=v;draw()},"in");
  const layouts=()=>(scope==="all"?S.parts.map((_,i)=>[i]):[scope==="score"?null:[+scope]]).map(parts=>layoutScore(S,{parts,concert:E.concert}));
  const draw=()=>{opt.replaceChildren(...(pg()&&multi?[field("内容",sc)]:[]),...(o.fmt==="png"?[field("細かさ",chips([[150,"150 dpi"],[300,"300 dpi"],[600,"600 dpi"]],o.dpi,v=>{o.dpi=v;draw()})),field("地",chips([[false,"白"],[true,"透明"]],o.clear,v=>o.clear=v))]:[]));
    if(!pg()){hint.textContent=o.fmt==="mid"?"反復を展開した、演奏の順で書き出します。移調楽器は実際に鳴る高さです。":"ほかの楽譜ソフトで開ける形式です。";return}const L=layouts(),n=L.reduce((a,l)=>a+l.pages.length,0),p=L[0].pages[0];hint.textContent=`${n} ページ　${p.w} × ${p.h} mm`+(o.fmt==="png"?`　${Math.round(p.w/25.4*o.dpi)} × ${Math.round(p.h/25.4*o.dpi)} px`:"")+(o.fmt!=="pdf"&&n>1?"　1 ページずつ保存します。":"")};draw();
  const done=await dialog({title:"書き出し",body:[field("ファイル名",name),field("形式",chips(Object.entries(X),o.fmt,v=>{o.fmt=v;draw()})),opt,hint],okText:"書き出す",ok:async({text})=>{text("処理中…");await new Promise(r=>setTimeout(r,30));LS.set("export",o);const nm=fileName(name.value);
    try{if(o.fmt==="mid")download(new Blob([writeMidi(S)],{type:"audio/midi"}),nm+".mid");else if(o.fmt==="musicxml")download(new Blob([writeMusicXML(S)],{type:"application/vnd.recordare.musicxml+xml"}),nm+".musicxml");
      else{const pages=layouts().flatMap(l=>l.pages.map(pg=>({pg,fam:fam()})));if(o.fmt==="pdf")download(await writePDF(pages,S.title||"無題"),nm+".pdf");else for(let i=0;i<pages.length;i++){const{pg}=pages[i],b=o.fmt==="svg"?new Blob([fileSVG(pg,fam(),S.title||"無題",false)],{type:"image/svg+xml"}):await pagePNG(pg,fam(),o.dpi,!o.clear);download(b,nm+(pages.length>1?"-"+String(i+1).padStart(2,"0"):"")+"."+o.fmt);if(pages.length>1){text(`${i+1} / ${pages.length}`);await new Promise(r=>setTimeout(r,250))}}}return true}
    catch(e){console.error(e);hint.textContent="書き出せませんでした（"+(e.message==="canvas"?"画像が大きすぎます。細かさを下げてください":"ページを開き直して、もう一度お試しください")+"）。";return false}}});
  if(done)toast(`${X[o.fmt]} を書き出しました`);
}
function printScore(){if(PL.on)stopPlay();const L=layoutScore(E.S,{parts:E.part==null?null:[E.part],concert:E.concert}),p=L.pages[0];$("#print").innerHTML=L.pages.map(g=>pageSVG(g,fam()).replace("<svg ",`<svg width="${g.w}mm" height="${g.h-.1}mm" `)).join("");let s=$("#printCss");if(!s){s=el("style",{id:"printCss"});document.head.append(s)}s.textContent=`@page{size:${p.w}mm ${p.h}mm;margin:0}`;setTimeout(()=>window.print(),50)}
addEventListener("afterprint",()=>$("#print").replaceChildren());

/* ---------- キー ---------- */
document.addEventListener("keydown",e=>{
  if($("#ed").hidden||e.isComposing||e.defaultPrevented||$("dialog[open]"))return;const T=e.target,typing=/^(INPUT|TEXTAREA|SELECT)$/.test(T.tagName)&&T.type!=="range",ctrl=e.ctrlKey||e.metaKey,k=e.key.length===1?e.key.toLowerCase():e.key,act=fn=>{e.preventDefault();fn()};
  if(ctrl){
    if(k==="s")return act(saveFile);if(k==="o")return act(openFile);if(k==="e")return act(exportDialog);if(k==="p")return act(printScore);if(e.altKey&&(e.code==="Digit1"||e.code==="Digit2"))return act(()=>doVoice(+e.code.slice(5)-1));if(typing)return;
    if(k==="z")return act(e.shiftKey?redo:undo);if(k==="y")return act(redo);if(k==="a")return act(selAll);if(k==="c")return act(()=>copy());if(k==="x")return act(()=>copy(true));if(k==="v")return act(paste);if(k==="l")return act(()=>startText("ly"));if(k==="k")return act(()=>startText("ch"));if(k==="b")return act(()=>insertBars("after"));if(k==="\\"||k==="¥")return act(togglePanels);
    if(k==="0")return act(fitZoom);if(k==="1")return act(()=>setZoom(1));if(/^[2-7]$/.test(k))return act(()=>doTuplet(+k));if(k==="+"||k===";"||k==="=")return act(()=>setZoom(E.zoom*1.2));if(k==="-")return act(()=>setZoom(E.zoom/1.2));
    if(k==="ArrowRight"||k==="ArrowLeft")return act(()=>step(k==="ArrowRight"?1:-1,{bar:true}));if(k==="ArrowUp"||k==="ArrowDown")return act(()=>doMove("oct",k==="ArrowUp"?1:-1));return}
  if(typing)return;const B=T.closest&&T.closest("button,[role=tab]");if(B&&(k===" "||k==="Enter"))return;
  if(k==="Escape")return act(()=>{if(PL.on)stopPlay();else if(drag){endDrag(e,true);mq=null;drawOver()}else if(E.input){setInput(false);if(E.last&&E.ix.map.has(E.last))setSel([{id:E.last}])}else setSel([])});
  if(k===" ")return act(play);if(k==="?")return act(showKeys);if(k==="Delete"||k==="Backspace")return act(()=>{if(E.input&&k==="Backspace"){moveCaret(-1);const o=E.ix.seq[E.cur.pi+"."+E.cur.si+"."+E.cur.vi]?.find(o=>o.mi===E.cur.mi&&Math.abs(o.t-E.cur.t)<1);if(o&&!o.e.mr){edit("削除",S=>deleteSel(S,[{id:o.e.id}]));drawOver()}}else del()});
  if(k==="ArrowRight"||k==="ArrowLeft"){const d=k==="ArrowRight"?1:-1;return act(()=>e.altKey?stepStaff(d):step(d,{extend:e.shiftKey}))}if(k==="ArrowUp"||k==="ArrowDown"){const d=k==="ArrowUp"?1:-1;return act(()=>doMove(e.altKey?"dia":e.shiftKey?"oct":"semi",d))}
  if(e.altKey)return;if(k==="n"&&!e.shiftKey)return act(()=>setInput(!E.input));if(k==="+")return act(()=>doAcc(1));if(k==="-")return act(()=>doAcc(-1));if(k==="=")return act(()=>doAcc(0));if(k==="<")return act(()=>doSpan("cresc","クレッシェンド"));if(k===">")return act(()=>doSpan("dim","デクレッシェンド"));
  if(e.shiftKey){const a={s:"stacc",n:"tenuto",v:"accent",o:"marcato"}[k];if(a)return act(()=>doArt(a))}
  if(/^[a-g]$/.test(k)&&(E.input||e.shiftKey===false))return act(()=>{const s=STEP.indexOf(k.toUpperCase());if(E.input)return putStep(s,e.shiftKey);const o=selObjs();if(o.length!==1||!o[0].e.n){if(!o.length)return toast("音を置くには、N を押して入力を始めてください");setInput(true);return putStep(s,false)}edit("音の高さ",S=>eachNote(S,E.sel,(n,x,ix)=>{const T=dispTr(S.parts[x.pi],ix.at[x.mi].key,E.concert),w=toDisp(n,T),p=w.p+mod(s-mod(w.p,7)+3,7)-3,q=fromDisp({p,a:keyAlter(p,T.key)},T);n.p=q.p;n.a=q.a}));const y=selObjs()[0];y&&hear(y.e,y.pi)});
  if(/^[2-7]$/.test(k))return act(()=>setDur({2:32,3:16,4:8,5:4,6:2,7:1}[k]));if(k==="0")return act(doRest);if(k===".")return act(()=>toggleDot());if(k==="t")return act(doTie);if(k==="s")return act(()=>doSpan("slur","スラー"));if(k==="j")return act(doRespell);if(k==="r")return act(repeatSel);
});

/* ---------- 保存（IndexedDB） ---------- */
const DB=(()=>{let p=null;const open=()=>p=p||new Promise((res,rej)=>{let r;try{r=indexedDB.open("scorenoter",1)}catch(e){return rej(e)}r.onupgradeneeded=()=>{r.result.createObjectStore("scores",{keyPath:"id"});r.result.createObjectStore("data",{keyPath:"id"})};r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);r.onblocked=()=>rej(new Error("blocked"))}),
  tx=async(m,fn)=>{const d=await open();return new Promise((res,rej)=>{const t=d.transaction(["scores","data"],m),out=fn(t.objectStore("scores"),t.objectStore("data"));t.oncomplete=()=>res(out&&out.result);t.onerror=t.onabort=()=>rej(t.error)})};
  return{list:()=>tx("readonly",s=>s.getAll()),get:id=>tx("readonly",(s,d)=>d.get(id)),meta:id=>tx("readonly",s=>s.get(id)),put:(m,S)=>tx("readwrite",(s,d)=>{s.put(m);if(S)d.put({id:m.id,S})}),del:id=>tx("readwrite",(s,d)=>{s.delete(id);d.delete(id)})}})();
let saveT=0,dirty=false,saving=null;const setState=(t,err)=>{const s=$("#sstate");s.textContent=t;s.classList.toggle("err",!!err)};
function saveSoon(){dirty=true;setState("保存中…");clearTimeout(saveT);saveT=setTimeout(()=>drag?saveSoon():saveNow(),1500)}
async function thumb(S){try{const L=layoutScore(S,{concert:false});return await pagePNG(L.pages[0],S.layout.font,62,true)}catch(e){return null}}
/* 楽譜を先に書き、見本の画像は後から足す。前の保存が終わるまで次は待つ（順番が入れ替わらないように） */
let saveNo=0;
function saveNow(){
  if(!dirty||!E.S)return saving;clearTimeout(saveT);dirty=false;const no=++saveNo,data=JSON.parse(JSON.stringify(E.S)),meta={id:E.id,name:data.title,at:Date.now(),parts:data.parts.length,bars:data.measures.length};
  return saving=(saving||Promise.resolve()).then(async()=>{try{const old=await DB.meta(meta.id);meta.thumb=old&&old.thumb||null;await DB.put(meta,data);if(!dirty&&no===saveNo)setState("保存済み");if(no===saveNo){meta.thumb=await thumb(data);if(no===saveNo||!E.S)await DB.put(meta)}}
    catch(e){console.error(e);if(!saveNow.told){saveNow.told=true;toast("自動保存に失敗しました（ファイル > 保存 で、ファイルに残してください）",true)}setState("保存されません",true)}});
}
document.addEventListener("visibilitychange",()=>{if(document.hidden&&dirty)saveNow()});addEventListener("pagehide",()=>{if(dirty)saveNow()});
function saveFile(){closeInline(true);download(new Blob([JSON.stringify({app:"scorenoter",...E.S})],{type:"application/json"}),fileName(E.S.title)+".scorenoter");toast("ファイルに保存しました")}

/* ---------- 開く ---------- */
function openScore(S,id){
  stopPlay(true);E.S=S;E.id=id||"s"+Date.now().toString(36)+Math.random().toString(36).slice(2,6);Object.assign(E,{sel:[],input:false,part:null,concert:false,bar:null,last:null,resume:0,cur:{mi:0,pi:0,si:0,vi:0,t:0},voice:0,anchor:null});$("#ed").classList.remove("input");E.ix=buildIndex(S);E.hist=[snap("開いたとき")];E.hp=0;leftKey="";
  $("#home").hidden=true;$("#ed").hidden=false;scrollTo(0,0);for(const p of pageEls){io.unobserve(p.box);p.box.remove()}pageEls=[];seen=new Set();relayout();refresh();work.scrollTop=0;work.scrollLeft=0;if(work.clientWidth<700)fitZoom();if(id)setState("保存済み");else saveSoon();work.focus({preventScroll:true});if(!LS.get("toured",false)&&innerWidth>1023)setTimeout(tour,400);
}
async function goHome(){closeInline(true);stopPlay(true);if(dirty)await saveNow();await saving;E.S=null;$("#ed").hidden=true;$("#home").hidden=false;document.title="ScoreNoter";scrollTo(0,0);drawRecent()}
const openFile=()=>{$("#fileIn").value="";$("#fileIn").click()};$("#fileIn").addEventListener("change",e=>{const f=e.target.files[0];if(f)loadFile(f)});
async function loadFile(f){
  const ext=(/\.(\w+)$/.exec(f.name)||["",""])[1].toLowerCase(),base=f.name.replace(/\.\w+$/,"");let S,skipped=0,what="";
  try{const buf=await f.arrayBuffer();if(ext==="scorenoter"||ext==="json"){const o=JSON.parse(new TextDecoder().decode(buf));delete o.app;S=checkScore(o)}else if(ext==="mid"||ext==="midi"){({S,skipped}=midiToScore(buf,base));what="打楽器の音"}else if(ext==="mxl"||ext==="musicxml"||ext==="xml"){({S,skipped}=readMusicXML(ext==="mxl"?await readMXL(buf):decodeXML(buf)));what="記号"}else return toast("開けない形式です（.scorenoter・.musicxml・.mxl・.mid を選んでください）",true)}
  catch(e){console.error(e);return toast(`「${f.name}」を開けませんでした（${e.message==="timewise"?"timewise 形式には対応していません":e.message==="empty"?"音が入っていません":"ファイルが壊れているか、対応していない形式です"}）`,true)}
  if(!S.title&&ext!=="scorenoter")S.title=base;if(E.S)await goHome();openScore(S);toast(skipped?`読み込みました（対応していない${what} ${skipped} 個を除きました）`:`${S.measures.length} 小節を読み込みました`)}
let dragN=0;const hasFile=e=>e.dataTransfer&&[...e.dataTransfer.types].includes("Files");
addEventListener("dragenter",e=>{if(!hasFile(e))return;dragN++;if(E.S)$("#dropov").hidden=false;else $("#hDrop").classList.add("over")});addEventListener("dragleave",e=>{if(hasFile(e)&&--dragN<=0){dragN=0;$("#dropov").hidden=true;$("#hDrop").classList.remove("over")}});addEventListener("dragover",e=>{if(hasFile(e))e.preventDefault()});
addEventListener("drop",e=>{if(!hasFile(e))return;e.preventDefault();dragN=0;$("#dropov").hidden=true;$("#hDrop").classList.remove("over");if(e.dataTransfer.files[0])loadFile(e.dataTransfer.files[0])});

/* ---------- 起動画面 ---------- */
const dt=t=>{const d=new Date(t),z=n=>String(n).padStart(2,"0");return`${d.getFullYear()}.${z(d.getMonth()+1)}.${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}`};let urls=[];
async function drawRecent(){
  const R=$("#hRecent");let L;try{L=(await DB.list()).sort((a,b)=>b.at-a.at)}catch(e){R.replaceChildren(el("p",{class:"note",style:"margin:0"},"この環境では楽譜を端末に保存できません。ファイルに保存してください。"));return}urls.forEach(u=>URL.revokeObjectURL(u));urls=[];
  if(!L.length){R.replaceChildren(el("p",{class:"note",style:"margin:0"},"まだ楽譜はありません。作った楽譜は自動で保存され、ここに並びます。"));$("#hUsage").textContent="";return}
  const open=async id=>{try{const d=await DB.get(id);openScore(checkScore(d.S),id)}catch(e){console.error(e);toast("この楽譜を開けませんでした（保存されたデータを読めません）",true)}},copyS=async m=>{try{const d=await DB.get(m.id);const n={...m,id:"s"+Date.now().toString(36),name:(m.name||"無題")+" のコピー",at:Date.now()};d.S.title=n.name;await DB.put(n,d.S);drawRecent()}catch(e){toast("複製できませんでした（保存領域を確認してください）",true)}};
  R.replaceChildren(el("div",{class:"rcs"},L.map(m=>{const u=m.thumb?URL.createObjectURL(m.thumb):null;u&&urls.push(u);const nm=m.name||"無題";return el("div",{class:"rc"},u?el("img",{class:"th",src:u,alt:"",onclick:()=>open(m.id)}):el("span",{class:"th"}),el("div",null,el("button",{class:"nm",type:"button",onclick:()=>open(m.id)},nm),el("small",null,`${m.parts} パート · ${m.bars} 小節 · ${dt(m.at)}`)),el("div",{class:"acts"},link("複製",()=>copyS(m)),
    link("名前を変更",async()=>{const i=inp(m.name,{"data-focus":true});if(await dialog({title:"名前を変更",body:field("曲名",i),okText:"変更する",cls:"confirm"})){const d=await DB.get(m.id);d.S.title=i.value.trim();await DB.put({...m,name:d.S.title,thumb:await thumb(checkScore(clone(d.S)))},d.S);drawRecent()}}),link("削除",async()=>{if(await confirmDlg("楽譜を削除",`「${nm}」を削除します。この操作は元に戻せません。書き出したファイルは消えません。`,"削除する")){await DB.del(m.id);drawRecent()}},"del")))})));
  try{const q=await navigator.storage.estimate();$("#hUsage").textContent=`この端末の保存領域：${(q.usage/1048576).toFixed(1)} MB を使用`}catch(e){}
}
$("#hNew").addEventListener("click",()=>newDialog());$("#hOpen").addEventListener("click",openFile);$("#hDemo").addEventListener("click",()=>openScore(demoScore()));TEMPLATES.forEach(([n],i)=>$("#hTpl").append(el("button",{class:"chip",type:"button",onclick:()=>newDialog(i)},n)));$("#hKeys").append(keyTable());

/* ---------- 使い方の案内 ---------- */
function tour(){
  LS.set("toured",true);const St=[["#tbar","道具","音価や記号を選びます。N を押すと入力が始まり、A〜G のキーか譜面のクリックで音を置けます。"],["#pLeft","パートと記号","楽器の追加・音量・ミュートはパート、音部記号や強弱などは記号のタブにあります。"],["#work","楽譜","クリックで選び、上下に引くと高さが変わります。右クリックで使える操作が出ます。"],["#pRight","設定","選んだ音符や小節の設定です。何も選んでいないときは、曲名やページの設定になります。"]].filter(s=>$(s[0]).offsetWidth>40);let i=0;
  const ring=el("div",{class:"gring"}),box=el("div",{class:"gbox",role:"dialog","aria-label":"使い方の案内"}),end=()=>{ring.remove();box.remove();removeEventListener("resize",show);document.removeEventListener("keydown",key,true)},key=e=>{if(e.key==="Escape"){e.stopPropagation();e.preventDefault();end()}};
  function show(){if($("#ed").hidden)return end();const[q,h,t]=St[i],r=$(q).getBoundingClientRect();ring.style.cssText=`left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px`;box.replaceChildren(el("h3",null,h),el("p",null,t),el("div",{class:"acts"},el("span",{class:"n"},`${i+1} / ${St.length}`),i<St.length-1?link("スキップ",end):null,el("button",{class:"btn sm pri",type:"button",onclick:()=>{if(++i>=St.length)end();else show()}},i<St.length-1?"次へ":"始める")));
    const w=box.offsetWidth,bh=box.offsetHeight,x=r.right+14+w<innerWidth?r.right+14:r.left-14-w>0?r.left-14-w:clamp(r.left+24,12,innerWidth-w-12),y=r.height<80?r.bottom+14:r.top+24;box.style.left=x+"px";box.style.top=clamp(y,12,innerHeight-bh-12)+"px"}
  document.body.append(ring,box);addEventListener("resize",show);document.addEventListener("keydown",key,true);show();$(".btn",box).focus()}
addEventListener("resize",()=>{if(E.S&&IN)closeInline(true)});
/* 書体が届いたら、文字の幅を測り直す */
if(document.fonts)document.fonts.ready.then(()=>{if(E.S&&E.S.layout.font==="gothic")relayout()});
drawRecent();
