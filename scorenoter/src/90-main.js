/* =========================================================
   道具の帯・パネル・メニュー・キー・起動画面・保存
   ========================================================= */
$("#glyphDefs").innerHTML=glyphDefs(Object.keys(GLYPHS));
const DUR_NAME={1:"全音符",2:"2 分音符",4:"4 分音符",8:"8 分音符",16:"16 分音符",32:"32 分音符"};
const ART_NAME={stacc:["スタッカート","","staccA"],tenuto:["テヌート","","tenutoA"],accent:["アクセント","","accentA"],marcato:["マルカート","","marcA"],stiss:["スタッカーティッシモ","","stissA"],fermata:["フェルマータ","","fermataA"],trill:["トリル","","trill"],turn:["ターン","","turn"],prall:["プラルトリラー","","prall"],mordent:["モルデント","","mordent"],upbow:["アップボウ","","upBow"],downbow:["ダウンボウ","","downBow"],arpeggio:["アルペジオ","","arpeggio"],breath:["ブレス","","breath"]};
const ACC_NAME=[[-2,"ダブルフラット","","dflat"],[-1,"フラット","flat","flat"],[0,"ナチュラル","natural","natural"],[1,"シャープ","sharp","sharp"],[2,"ダブルシャープ","","dsharp"]];
const ttl=(n,c)=>{const k=kbd(c).replace(/（.*）/,"");return k?`${n}（${k}）`:n};
const artIcon=a=>["stacc","tenuto","accent","marcato","stiss"].includes(a)?gsvg([["head4",-.59,1.1,1],[ART_NAME[a][2],-GW(ART_NAME[a][2])/2,-.4,1]],[-2.2,-2.4,4.4,4.8]):a==="arpeggio"?`<svg class="g" viewBox="-2.4 -2.4 4.8 4.8" aria-hidden="true"><use href="#g-arpeggio" transform="translate(.25 2) rotate(-90) scale(.004)"/><use href="#g-arpeggio" transform="translate(.25 1) rotate(-90) scale(.004)"/><use href="#g-arpeggio" transform="translate(.25 0) rotate(-90) scale(.004)"/><use href="#g-arpeggio" transform="translate(.25 -1) rotate(-90) scale(.004)"/></svg>`:gico(ART_NAME[a][2],a==="fermata"||a==="turn"||a==="prall"||a==="mordent"?3.8:3.4);
const tool=(id,label,key,html,fn,at={})=>el("button",{class:"tool",type:"button",id,"aria-label":label,title:ttl(label,key),"data-cmd":key||null,"data-label":key?label:null,html,onclick:fn,"aria-pressed":"false",...at});

/* ---------- 道具の帯 ---------- */
(function(){
  const T=$("#tbar"),vs=()=>el("div",{class:"vs"}),svg=n=>`<svg class="i" aria-hidden="true"><use href="#i-${n}"/></svg>`;
  T.append(tool("tIn","入力","input",svg("pen"),()=>setInput(!E.input)),vs());
  for(const d of DURS)T.append(tool("tD"+d,DUR_NAME[d],"dur"+d,gsvg([["met"+d,-.75,1.35,.95]],[-2.1,-2.6,4.4,4.8]),()=>setDur(d)));
  T.append(tool("tDot","付点","dot",gsvg([["head4",-1,0,1],["metDot",.7,0,1.3]],[-2.1,-2.3,4.4,4.6]),()=>toggleDot()),tool("tRest","休符","rest",gico("rest4",4.4),()=>{if(E.input){E.rest=!E.rest;refreshBar();drawOver()}else doRest()}),
    tool("tTie","タイ","tie",gsvg([["head4",-2.3,.6,1],["head4",1.1,.6,1]],[-2.8,-2.8,5.6,5.6],'<path d="M-1.6 -.4C-.8 -1.6 .9 -1.6 1.7 -.4C.9 -1.2 -.8 -1.2 -1.6 -.4Z"/>'),doTie));
  const tu=tool("tTu","連符","",gsvg([["tu3",-.6,.8,1.2]],[-2.3,-2.3,4.6,4.6],'<path d="M-2 -.6V-1.3H2V-.6" fill="none" stroke="currentColor" stroke-width=".18" transform="translate(0 -.4)"/>'),null,{"aria-haspopup":"true"});tu.removeAttribute("aria-pressed");T.append(tu,vs());menuButton(tu,tupletMenu);
  for(const[a,n,k,g]of ACC_NAME)T.append(tool("tA"+a,n,k,gico(g,3.9),()=>doAcc(a)));T.append(vs());
  for(const a of["stacc","tenuto","accent","marcato","fermata"])T.append(tool("tR"+a,ART_NAME[a][0],"art:"+a,artIcon(a),()=>doArt(a)));T.append(vs());
  for(const v of[0,1])T.append(tool("tV"+v,"声部 "+(v+1),"voice"+v,"",()=>doVoice(v),{class:"tool t2"}));$("#tV0").textContent="声部 1";$("#tV1").textContent="2";
  const ib=(id,label,key,n,fn,cls="ib",tg)=>el("button",{class:cls,type:"button",id,"aria-label":label,title:ttl(label,key),"data-cmd":key||null,"data-label":key?label:null,html:svg(n),onclick:fn,"aria-pressed":tg?"false":null});
  T.append(el("div",{class:"tr"},el("span",{class:"tm mono",id:"tm"},"0:00"),ib("tStart","先頭へ","playStart","stepb",()=>toStart()),ib("tPlay","再生","play","play",()=>play()),ib("tLoop","くり返し","loop","loop",()=>toggleLoop(),"ib",true),
    el("button",{class:"ib",type:"button",id:"tMet","aria-label":"メトロノーム",title:"メトロノーム","aria-pressed":"false",html:'<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6l4 18H5zM6.500 16h11M12 16l5-10"/></svg>',onclick:()=>{PL.metro=!PL.metro;refreshBar()}}),el("button",{class:"tool t2",type:"button",id:"tRate",title:"再生の速さ","aria-haspopup":"true"},"100%")));
  menuButton($("#tRate"),()=>[...[50,60,70,80,90,100,110,125,150].map(r=>[r+"%","",()=>{PL.rate=r/100;if(PL.on){stopPlay();const s=E.sel;E.sel=[];play();E.sel=s}refreshBar()},{on:Math.round(PL.rate*100)===r}]),"-",["1 小節の予備拍","",()=>{PL.count=!PL.count},{on:PL.count}]]);
})();
const toStart=()=>{const on=PL.on;stopPlay(true);if(!on&&!E.input)setSel([]);if(on){E.sel=[];play()}work.scrollTop=0;work.scrollLeft=0;refresh();markSel()},toggleLoop=()=>{E.loop=!E.loop;if(PL.on){stopPlay();play()}refreshBar()};
function tupletMenu(){const o=!E.input&&selObjs()[0];return[...[3,2,4,5,6,7,9].map(n=>[n+" 連符","tu"+n,()=>doTuplet(n)]),"-",["連符をやめる","",()=>{let id;edit("連符をやめる",S=>{id=breakTuplet(S,o.e.id)});if(id)setSel([{id}])},{off:!(o&&o.e.tu)}]]}
const press=(id,v)=>{const b=$("#"+id);if(b)b.setAttribute("aria-pressed",String(!!v))};
function refreshBar(){
  if(!E.S)return;const L=selObjs(),e=E.input?null:L.length?L[0].e:null,d=e?(e.mr?0:e.d):E.dur,dt=e?e.dots||0:E.dots;press("tIn",E.input);for(const x of DURS)press("tD"+x,x===d);press("tDot",dt);press("tRest",E.input?E.rest:e&&e.r);press("tTie",e&&e.n&&e.n.some(n=>n.t));
  let al=null;if(E.input)al=E.acc;else if(L.length===1&&e.n&&(e.n.length===1||E.sel[0].n!=null)){const n=headOf(e,E.sel[0].n??0);if(n)al=toDisp(n,trAt(L[0].pi,L[0].mi)).a}for(const[a]of ACC_NAME)press("tA"+a,a===al);
  const ar=(L[0]&&L[0].e.ar)||[];for(const a of["stacc","tenuto","accent","marcato","fermata"])press("tR"+a,ar.includes(a));const v=E.input?E.cur.vi:L.length?L[0].vi:E.voice;press("tV0",v===0);press("tV1",v===1);
  press("tLoop",E.loop);press("tMet",PL.metro);const p=$("#tPlay"),on=PL.on;p.innerHTML=`<svg class="i" aria-hidden="true"><use href="#i-${on?"pause":"play"}"/></svg>`;p.setAttribute("aria-label",on?"停止":"再生");p.dataset.label=on?"停止":"再生";p.title=ttl(p.dataset.label,"play");$("#tRate").textContent=Math.round(PL.rate*100)+"%";
  if(!on){const s=E.resume||0;$("#tm").textContent=s?clock(perform(E.S),s):"0:00"}
}

/* ---------- 状態の帯 ---------- */
const noteName=(n,o)=>isDrum(E.S.parts[o.pi])?drumInfo(n)[1]:pitchName(toDisp(n,trAt(o.pi,o.mi)));
function refreshStatus(){
  const L=selObjs(),at=E.ix.at;let p="",s="";if(E.input){const c=E.cur,a=at[Math.min(c.mi,at.length-1)],beat=WHOLE/a.ts.d;p=`${c.mi<at.length?a.num:a.num+1} 小節 ${+(c.t/beat+1).toFixed(2)} 拍`;s=`入力　${E.S.parts[c.pi].name}　声部 ${c.vi+1}`}
  else if(L.length){const o=L[0],a=at[o.mi],b=barsOf();p=b[0]===b[1]?`${a.num} 小節`+(L.length===1&&!o.e.mr?` ${+(o.t/(WHOLE/a.ts.d)+1).toFixed(2)} 拍`:""):`${a.num}〜${at[b[1]].num} 小節`;const nn=L.reduce((t,o)=>t+(o.e.n?o.e.n.length:0),0);s=L.length===1?(o.e.n?(E.sel[0].n!=null&&headOf(o.e,E.sel[0].n)?[headOf(o.e,E.sel[0].n)]:o.e.n).map(n=>noteName(n,o)).join(" ")+(E.sel[0].n<0?"（前打音）":""):"休符"):nn?`${nn} 個の音符`:"休符"}
  else p=`${E.S.measures.length} 小節`;$("#sPos").textContent=p;$("#sSel").textContent=s;$("#sView").textContent=(E.part==null?"総譜":E.S.parts[E.part].name)+(E.S.parts.some(p=>INST[p.inst].tr[1]%12)?"　"+(E.concert?"実音":"移調譜"):"")+(KB.mode==="modeNote"?"":"　数字キー："+MODE_NAME[KB.mode][0]);
}

/* ---------- 左のパネル ---------- */
let leftKey="";
const MODE_NAME={modeNote:["音価"],modeArt:["奏法","p-art"],modeOrn:["装飾","p-art"],modeDyn:["強弱","p-dyn"]};
function refreshLeft(force){
  const S=E.S,key=E.tab+JSON.stringify(S.parts.map(p=>[p.id,p.inst,p.name,p.mute,p.solo]))+E.part+(E.tab==="parts"?selObjs()[0]?selObjs()[0].pi:"":isDrum(S.parts[curStaff().pi])?"d":"");if(key===leftKey&&!force)return;leftKey=key;$$("#lTabs .tab").forEach(b=>b.setAttribute("aria-selected",String(b.dataset.t===E.tab)));const B=$("#lBody"),st=B.scrollTop;B.replaceChildren(E.tab==="parts"?partsPanel():marksPanel());B.scrollTop=st;
  $("#lTools").replaceChildren(E.tab==="parts"?el("button",{class:"ib sm",type:"button","aria-label":"パートを追加",title:"パートを追加",html:'<svg class="i" aria-hidden="true"><use href="#i-plus"/></svg>',onclick:addPartDlg}):"");
}
$$("#lTabs .tab").forEach(b=>b.addEventListener("click",()=>{E.tab=b.dataset.t;refreshLeft()}));
const mixChange=()=>{PL.setMix(E.S.parts);saveSoon();refreshLeft()};
function partsPanel(){const S=E.S,cur=selObjs()[0];return el("div",null,S.parts.map((p,i)=>{
  const nm=el("button",{class:"nm",type:"button",title:"選ぶ（ダブルクリックで名前を変える）",onclick:()=>{const j=E.L.F.findIndex(f=>f.pi===i);if(j<0)return;selectBars(0,S.measures.length-1,j,j+p.staves-1)},ondblclick:()=>renamePart(i,nm)},p.name||"名前なし");
  const more=el("button",{class:"ib sm",type:"button","aria-label":p.name+"の操作",title:"操作",html:'<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h.01M12 12h.01M18 12h.01" stroke-width="2.500"/></svg>'});menuButton(more,()=>partMenu(i,nm));const ms=(t,k,l)=>el("button",{class:"ib sm ms",type:"button","aria-pressed":String(!!p[k]),"aria-label":p.name+"を"+l,title:l,onclick:()=>{p[k]=!p[k];mixChange()}},t);
  return el("div",{class:"part"+(cur&&cur.pi===i?" on":"")+(p.mute?" off":"")},el("div",{class:"h"},nm,ms("M","mute","ミュート"),ms("S","solo","ソロ"),more),slider("音量",Math.round(p.vol*100),{def:80,fn:v=>{p.vol=v/100;PL.setMix(S.parts);saveSoon()}}))}),el("p",{class:"hint",style:"font-size:12px"},"名前を押すと、そのパートを選びます。"))}
function renamePart(i,nm){const p=E.S.parts[i],t=tf(p.name,()=>{},{"aria-label":"パートの名前"});t.addEventListener("blur",()=>{const v=t.value.trim();if(v&&v!==p.name)edit("パートの名前",S=>{S.parts[i].name=v});leftKey="";refreshLeft()});nm.replaceWith(t);t.focus();t.select()}
function partMenu(i,nm){const S=E.S,n=S.parts.length;return[["楽器を変更…","",()=>changeInstDlg(i)],["名前を変更","",()=>renamePart(i,nm)],["略称を変更…","",async()=>{const x=inp(S.parts[i].abbr,{"data-focus":true});if(await dialog({title:"略称を変更",body:field("2 段目から出す名前",x),okText:"変更する",cls:"confirm"}))edit("略称",S=>{S.parts[i].abbr=x.value.trim()})}],"-",["上へ","",()=>movePart(i,-1),{off:i===0}],["下へ","",()=>movePart(i,1),{off:i===n-1}],"-",...(TABS[S.parts[i].inst]?[["TAB 譜を付ける","",()=>edit("TAB 譜",S=>{const p=S.parts[i];if(p.tab)delete p.tab;else p.tab=1}),{on:!!S.parts[i].tab}]]:[]),["このパートだけ表示","",()=>setView({part:E.part===i?null:i,sel:[]}),{on:E.part===i}],"-",["削除","",()=>{edit("パートを削除",S=>removePart(S,i));},{off:n<2}]]}
const movePart=(i,d)=>edit("パートの並べ替え",S=>{const[p]=S.parts.splice(i,1);S.parts.splice(i+d,0,p)});
const instOpts=()=>INST_GROUPS.map(([g,en,o])=>({group:g,list:Object.keys(o).map(k=>[k,o[k][0]])}));
async function addPartDlg(){const s=sel(instOpts(),"flute",null,"in");if(await dialog({title:"パートを追加",body:field("楽器",s),okText:"追加する",cls:"confirm"})){E.part=null;edit("パートを追加",S=>addPart(S,s.value))}}
async function changeInstDlg(i){const s=sel(instOpts(),E.S.parts[i].inst,null,"in"),h=el("p",{class:"hint"},"鳴る高さは変わりません。移調楽器にすると、譜面の音と調号が変わります。");await dialog({title:"楽器を変更",body:[field("楽器",s),h],okText:"変更する",cls:"confirm",ok:()=>{let r=true;if(s.value!==E.S.parts[i].inst)edit("楽器の変更",S=>{r=changeInst(S,i,s.value)});if(!r)h.textContent="下の段に音が残っているため、1 段の楽器に変えられません。先に下の段の音を削除してください。";return r}})}

function marksPanel(){
  const pal=(...b)=>el("div",{class:"pal"},b),t=(label,html,fn)=>{const b=tool(null,label,"",html,fn);b.removeAttribute("aria-pressed");return b},ch=(l,fn,title)=>el("button",{class:"chip",type:"button",title:title||null,onclick:fn},l);
  const lines=(d,g=[])=>gsvg(g,[-2.6,-.6,5.2,5.2],`<g stroke="currentColor" stroke-width=".13" opacity=".5"><path d="M-2.400 0h4.800M-2.400 1h4.800M-2.400 2h4.800M-2.400 3h4.800M-2.400 4h4.800"/></g>${d}`),bar=(k,b)=>{const o=[];const v=(x,w)=>o.push(`<path d="M${x} 0V4" stroke="currentColor" stroke-width="${w}"/>`),dt=x=>o.push(`<circle cx="${x}" cy="1.5" r=".22"/><circle cx="${x}" cy="2.5" r=".22"/>`);b(v,dt);return lines(o.join(""))};
  const bl=(k,l,b)=>t(l,bar(k,b),()=>barEdit("小節線",(S,a,z)=>{k==="single"?delete S.measures[z].bl:S.measures[z].bl=k;delete S.measures[z].re}));
  const drum=isDrum(E.S.parts[curStaff().pi]);
  return el("div",{class:"accs"},
    drum?section("p-drum","打楽器","Drums",[el("div",{class:"chips"},DRUM_POS.slice().reverse().flatMap(p=>DRUM[p].map((d,a)=>ch(d[1],()=>doDrum(p,a))))),el("p",{class:"hint",style:"font-size:12px"},"入力中は押したものを置き、選んでいるときは替えます。")]):null,
    drum?null:section("p-clef","音部記号","Clef",pal(Object.entries(CLEFS).filter(([k])=>k!=="P").map(([k,c])=>t(c.name,gsvg([[c.g,-1.35,c.y-2,1]],[-3.6,-3.9,7.2,7.8]),()=>setClef(k))))),
    section("p-key","調号","Key",el("div",{class:"chips"},[0,1,2,3,4,5,6,7,-1,-2,-3,-4,-5,-6,-7].map(k=>ch(KEY_NAMES[k][0],()=>setKey(k),`${k?(k>0?"♯":"♭")+" "+Math.abs(k)+" つ":"調号なし"}（${KEY_NAMES[k].join(" ／ ")}）`))),{open:false}),
    section("p-ts","拍子","Time",el("div",{class:"chips"},[[4,4],[3,4],[2,4],[2,2],[6,8],[3,8],[9,8],[12,8],[5,4],[7,8]].map(([n,d])=>ch(n+"/"+d,()=>setTS({n,d}))),ch("C",()=>setTS({n:4,d:4,sym:"c"}),"4/4 を C で書く"),ch("¢",()=>setTS({n:2,d:2,sym:"cut"}),"2/2 を ¢ で書く"),ch("その他…",tsDialog)),{open:false}),
    section("p-bar","小節線と反復","Barline",[pal(bl("single","普通の小節線",v=>v(0,.16)),bl("double","複縦線",v=>{v(-.3,.16);v(.3,.16)}),bl("final","終止線",v=>{v(-.4,.16);v(.3,.5)}),t(ttl("反復開始","rs"),bar(0,(v,d)=>{v(-.8,.5);v(-.1,.16);d(.5)}),()=>doRepeat(false)),t(ttl("反復終了","re"),bar(0,(v,d)=>{d(-.5);v(.1,.16);v(.8,.5)}),()=>doRepeat(true)),t("セーニョ",gico("segno",4.6),()=>setMark("segno")),t("コーダ",gico("coda",5.2),()=>setMark("coda"))),
      el("div",{class:"chips",style:"margin-top:8px"},ch("1.",()=>setVolta([1]),"1 番かっこ"),ch("2.",()=>setVolta([2]),"2 番かっこ"),ch("To Coda",()=>setMark("tocoda")),ch("Fine",()=>setMark("fine")),Object.entries({dc:"D.C.",dcfine:"D.C. al Fine",dccoda:"D.C. al Coda",ds:"D.S.",dsfine:"D.S. al Fine",dscoda:"D.S. al Coda"}).map(([k,l])=>ch(l,()=>barEdit("ジャンプ",(S,a,b)=>{const m=S.measures[b];m.jump=m.jump===k?undefined:k}))))]),
    section("p-dyn","強弱","Dynamics",[pal(["ppp","pp","p","mp","mf","f","ff","fff","fp","sf","sfz","rfz"].map(d=>{let x=0;const g=[...d].map(c=>{const r=[DYN_G[c],x,0,1];x+=GW(DYN_G[c]);return r}),s=Math.max(3.6,x+.6);return t(d,gsvg(g.map(q=>[q[0],q[1]-x/2,.5,1]),[-s/2,-s/2,s,s]),()=>setDyn(d))}))]),
    section("p-line","線","Lines",pal(t(ttl("スラー","slur"),'<svg class="g" viewBox="-2.6 -2.6 5.2 5.2" aria-hidden="true"><path d="M-2 .8C-1 -1 1 -1 2 .8C1 -.6 -1 -.6 -2 .8Z"/></svg>',()=>doSpan("slur","スラー")),t(ttl("クレッシェンド","cresc"),'<svg class="g" viewBox="-2.6 -2.6 5.2 5.2" aria-hidden="true"><path d="M2-.9L-2 0L2 .9" fill="none" stroke="currentColor" stroke-width=".16"/></svg>',()=>doSpan("cresc","クレッシェンド")),t(ttl("デクレッシェンド","dim"),'<svg class="g" viewBox="-2.6 -2.6 5.2 5.2" aria-hidden="true"><path d="M-2-.9L2 0L-2 .9" fill="none" stroke="currentColor" stroke-width=".16"/></svg>',()=>doSpan("dim","デクレッシェンド"))),
      el("div",{class:"chips",style:"margin-top:8px"},ch("8va",()=>doSpan("8va","8va"),ttl("1 オクターブ低く書く（鳴る高さは変わらない）","ottava")),ch("8vb",()=>doSpan("8vb","8vb"),ttl("1 オクターブ高く書く（鳴る高さは変わらない）","ottavb")),ch("15ma",()=>doSpan("15ma","15ma"),"2 オクターブ低く書く（鳴る高さは変わらない）"),ch("Ped.",()=>doSpan("ped","ペダル"),ttl("ペダル","pedal")),ch("rit.",()=>doSpan("rit","rit."),"だんだん遅く"),ch("accel.",()=>doSpan("accel","accel."),"だんだん速く"))),
    section("p-art","奏法と装飾","Articulations",[pal(Object.keys(ART_NAME).map(a=>t(ttl(ART_NAME[a][0],"art:"+a),artIcon(a),()=>doArt(a)))),sub("前打音"),el("div",{class:"chips"},ch("短前打音",()=>doGrace(true),ttl("斜線付き。もう一度押すと外す","grace")),ch("長前打音",()=>doGrace(false),"斜線なし。音符の長さの半分をもらう")),sub("運指"),el("div",{class:"chips"},["1","2","3","4","5"].map(f=>ch(f,()=>doFinger(f))),ch("消す",()=>doFinger(null)))]),
    section("p-txt","文字","Text",el("div",{class:"acts-l",style:"margin-top:0"},link("歌詞",()=>startText("ly"),"",ttl("歌詞","ly")),link("歌詞をまとめて流し込む",pourDialog),link("コードネーム",()=>startText("ch"),"",ttl("コードネーム","ch")),link("文字",()=>startText("tx"),"",ttl("文字","tx")))));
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
  const hd=L.length===1&&e.n&&k!=null?headOf(e,k):null,nt=(l,f)=>edit(l,S=>f(headOf(buildIndex(S).map.get(e.id).e,k)));
  if(hd&&isDrum(S.parts[o.pi]))body.push(fl("打楽器",sel(DRUM_POS.slice().reverse().flatMap(p=>DRUM[p].map((d,a)=>[p+"."+a,d[1]])),nearDrum(hd.p)+"."+(hd.a>0&&DRUM[nearDrum(hd.p)][1]?1:0),v=>{const[p,a]=v.split(".").map(Number);nt("打楽器",n=>{n.p=p;n.a=a});hear({n:[{p,a}]},o.pi)})));
  else if(hd){const T=trAt(o.pi,o.mi),w=toDisp(hd,T),put=(l,f)=>edit(l,S=>{const x=buildIndex(S).map.get(e.id).e,n=headOf(x,k),q=fromDisp(f(toDisp(n,T)),T);n.p=q.p;n.a=q.a;delete n.s;if(k<0)return;sortNotes(x);const i=x.n.indexOf(n);E.sel=[x.n.length>1?{id:e.id,n:Math.max(0,i)}:{id:e.id}]});
    const I=INST[S.parts[o.pi].inst],m=midiOf(hd);body.push(el("div",{class:"g2"},fl("音名",sel([..."CDEFGAB"].map((c,i)=>[i,c]),mod(w.p,7),v=>put("音の高さ",w=>({p:Math.floor(w.p/7)*7+ +v,a:w.a})))),nf("オクターブ",Math.floor(w.p/7),{min:0,max:9,fn:v=>put("音の高さ",w=>({p:v*7+mod(w.p,7),a:w.a}))})),sub("臨時記号"),chips(ACC_NAME.map(([a,n])=>[a,["♭♭","♭","♮","♯","𝄪"][a+2],n]),w.a,v=>put("臨時記号",w=>({p:w.p,a:v}))),...(k<0?[el("p",{class:"hint"},"前打音です。Delete で消せます。")]:[sub("臨時記号の表示"),chips([["","必要なとき"],["show","出す"],["paren","括弧付き"]],hd.ac||"",v=>nt("臨時記号の表示",n=>{if(v)n.ac=v;else delete n.ac})),sub("運指"),chips([["","なし"],...["1","2","3","4","5"].map(v=>[v,v])],hd.fg||"",v=>nt("運指",n=>{if(v)n.fg=v;else delete n.fg}))]));
    if(S.parts[o.pi].tab&&TABS[S.parts[o.pi].inst]){const N=TABS[S.parts[o.pi].inst],q=tabPos(S,E.ix,o.pi).get(hd);body.push(fl("弦（TAB）",sel([["",q?"自動"+(hd.s?"":`（${q[0]+1} 弦 ${q[1]} フレット）`):"弾ける弦がありません"],...N.map((t,i)=>[i+1,t,m-t]).filter(x=>x[2]>=0&&x[2]<=FRETS).map(x=>[x[0],`${x[0]} 弦 ${x[2]} フレット`])],hd.s||"",v=>nt("弦",n=>{if(v)n.s=+v;else delete n.s}))))}
    if(m<I.lo||m>I.hi)body.push(el("p",{class:"hint"},`${plainName(I.name)}の音域の外です。`));if(I.tr[1]&&!E.concert)body.push(el("p",{class:"hint"},`実音は ${pitchName(hd)} です。`))}
  else body.push(el("dl",{class:"kv"},el("dt",null,"選択"),el("dd",null,noted.length?`${noted.length} 個の音符`:"休符"),e.n&&L.length===1?[el("dt",null,"音"),el("dd",null,e.n.map(n=>noteName(n,o)).join(" "))]:null,L.length===1?[el("dt",null,"長さ"),el("dd",null,e.mr?"小節全体":DUR_NAME[e.d].replace("音符",e.r?"休符":"音符")+["","（付点）","（複付点）"][e.dots||0]+(e.tu?`、${e.tu.n} 連符`:""))]:null));
  const A=[];if(noted.length)A.push(link("オクターブ上げる",()=>doMove("oct",1),"",ttl("1 オクターブ上げる","octUp")),link("下げる",()=>doMove("oct",-1),"",ttl("1 オクターブ下げる","octDown")),link("異名同音",doRespell,"",ttl("異名同音に替える","respell")),link("移調…",transposeDlg));if(L.length===1&&!e.mr)A.push(link("複付点",()=>toggleDot(2)));if(L.length===1&&e.r&&!e.mr)A.push(tgl("休符を隠す",e.hid,v=>edit("休符の表示",S=>{const x=buildIndex(S).map.get(e.id).e;if(v)x.hid=1;else delete x.hid})));
  if(A.length)body.push(el("div",{class:"acts-l"},A));return section("i-note","音","Note",body);
}
function markSec(L){const e=L[0].e;return section("i-mark","演奏記号","Marks",[el("div",{class:"mini"},Object.keys(ART_NAME).map(a=>tool(null,ART_NAME[a][0],"art:"+a,artIcon(a),()=>doArt(a),{"aria-pressed":String(L.some(o=>(o.e.ar||[]).includes(a)))}))),
  sub("強弱"),sel([["","なし"],...DYN_ALL.map(d=>[d,d])],e.dy||"",v=>setDyn(v||null)),sub("線"),el("div",{class:"acts-l",style:"margin-top:4px"},link("スラー",()=>doSpan("slur","スラー")),link("クレッシェンド",()=>doSpan("cresc","クレッシェンド")),link("デクレッシェンド",()=>doSpan("dim","デクレッシェンド")),link("8va",()=>doSpan("8va","8va"),"",ttl("1 オクターブ低く書く","ottava")),link("ペダル",()=>doSpan("ped","ペダル"),"",ttl("ペダル","pedal")),link("rit.",()=>doSpan("rit","rit."),"","だんだん遅く"),link("accel.",()=>doSpan("accel","accel."),"","だんだん速く")),...wideRows(L)],{mod:!!(e.dy||e.ar)})}
/* 選んだ所にかかっている 8va・ペダル・速さの変化 */
function wideRows(L){const NM={"8va":"8va","8vb":"8vb","15ma":"15ma",ped:"ペダル",rit:"だんだん遅く",accel:"だんだん速く"},t0=Math.min(...L.map(o=>o.abs)),t1=Math.max(...L.map(o=>o.abs+o.dur)),out=[];
  for(const s of E.S.spans){if(!NM[s.type])continue;const a=E.ix.map.get(s.a),b=E.ix.map.get(s.b);if(!a||!b||a.abs>=t1-1||b.abs+b.dur<=t0+1)continue;const f=SPAN_FAM[s.type];if(f!=="tempo"&&!L.some(o=>o.pi===a.pi&&(f==="ped"||o.si===a.si)))continue;const up=(l,fn)=>edit(l,S=>{const x=S.spans.find(x=>x.id===s.id);if(x)fn(x)});
    out.push(sub(NM[s.type],link("外す",()=>edit(NM[s.type]+"を外す",S=>{S.spans=S.spans.filter(x=>x.id!==s.id)}))));if(f==="tempo")out.push(slider("終わりの速さ",Math.round(s.to*100),{min:s.type==="rit"?30:100,max:s.type==="rit"?100:250,def:s.type==="rit"?70:135,fmt:v=>v+"%",fn:(v,done)=>{if(done)up("終わりの速さ",x=>{x.to=v/100})}}),fl("書き方",sel((s.type==="rit"?["rit.","rall.","riten.","allarg."]:["accel.","string."]).map(v=>[v,v]),s.txt||(s.type==="rit"?"rit.":"accel."),v=>up("書き方",x=>{x.txt=v}))))}
  return out}
function textSec(L){if(L.length!==1)return section("i-text","歌詞とコード","Text",el("div",{class:"acts-l",style:"margin-top:0"},link("歌詞をまとめて流し込む",pourDialog)),{open:false});
  const o=L[0],e=o.e,T=trAt(o.pi,o.mi),up=(l,f)=>edit(l,S=>f(buildIndex(S).map.get(e.id).e));return section("i-text","歌詞とコード","Text",[el("div",{class:"g2"},fl("コードネーム",tf(transposeChord(e.ch||"",T.d,T.c),v=>up("コードネーム",x=>{if(v.trim())x.ch=transposeChord(v.trim(),-T.d,-T.c);else delete x.ch}),{"aria-label":"コードネーム"})),fl("文字",tf(e.tx,v=>up("文字",x=>{if(v.trim())x.tx=v.trim();else delete x.tx}),{"aria-label":"文字"}))),
    e.n?[0,1,2].map(i=>fl(`歌詞 ${i+1} 番`,tf(((e.ly||[])[i]||{}).t,v=>up("歌詞",x=>{const h=/-$/.test(v)||((x.ly||[])[i]||{}).h;setLyric(x,i,{t:v.replace(/-$/,"").trim(),...(h?{h:1}:{})})}),{"aria-label":`歌詞 ${i+1} 番`}))):null,el("div",{class:"acts-l"},e.n?link("譜面の上で打つ",()=>startText("ly"),"",ttl("歌詞","ly")):null,e.n?link("まとめて流し込む",pourDialog):null)],{open:false,mod:!!(e.ch||e.tx||e.ly)})}
function barSec(b,top){
  const S=E.S,[a,z]=b,m=S.measures[a],n=S.measures[z],A=E.ix.at[a],f=curStaff(),P=S.parts[f.pi],up=(l,fn)=>edit(l,S=>fn(S.measures[a],S.measures[z],S)),tv=A.ts.n+"/"+A.ts.d+(A.ts.sym||""),TL=[["4/4",{n:4,d:4}],["3/4",{n:3,d:4}],["2/4",{n:2,d:4}],["2/2",{n:2,d:2}],["6/8",{n:6,d:8}],["9/8",{n:9,d:8}],["12/8",{n:12,d:8}],["3/8",{n:3,d:8}],["5/8",{n:5,d:8}],["7/8",{n:7,d:8}],["5/4",{n:5,d:4}],["6/4",{n:6,d:4}],["4/4c",{n:4,d:4,sym:"c"}],["2/2cut",{n:2,d:2,sym:"cut"}]],tl=TL.map(([k])=>[k,k==="4/4c"?"C（4/4）":k==="2/2cut"?"¢（2/2）":k]);if(!TL.some(x=>x[0]===tv))tl.unshift([tv,`${A.ts.n}/${A.ts.d}`]);tl.push(["x","その他…"]);
  const cap=WHOLE*A.ts.n/A.ts.d,body=[el("div",{class:"g2",style:"gap:14px 16px"},fl("拍子",sel(tl,tv,v=>{if(v==="x"){refreshRight();return tsDialog()}const t=TL.find(x=>x[0]===v);if(t){if(top)E.sel=[];setTS(t[1])}})),fl("調号（実音）",sel([-7,-6,-5,-4,-3,-2,-1,0,1,2,3,4,5,6,7].map(k=>[k,`${KEY_NAMES[k][0]} ／ ${KEY_NAMES[k][1]}`]),A.key,v=>edit("調号",S=>setBarAttr(S,a,"key",+v)))),
      top?null:isDrum(P)?null:fl("音部記号",sel(Object.entries(CLEFS).filter(([k])=>k!=="P").map(([k,c])=>[k,c.name]),clefAt(S,P,f.si,a),setClef)),top?null:fl("練習番号",tf(m.reh,v=>up("練習番号",m=>{m.reh=v.trim()||undefined}),{"aria-label":"練習番号"}))),
    sub("テンポ",m.tempo&&a>0?link("外す",()=>up("テンポ",m=>{delete m.tempo})):null)];
  const T=A.tempo,st=o=>up("テンポ",m=>{m.tempo={...{bpm:T.bpm,d:T.d,dots:T.dots||0,txt:m.tempo?m.tempo.txt||"":""},...o}});body.push(el("div",{class:"g2",style:"gap:6px 16px"},sel([[2,0],[2,1],[4,0],[4,1],[8,0]].map(([d,t])=>[d+"."+t,(t?"付点 ":"")+DUR_NAME[d]]),T.d+"."+(T.dots||0),v=>{const[d,t]=v.split(".");st({d:+d,dots:+t})}),nf("＝",T.bpm,{min:10,max:400,fn:v=>st({bpm:v})})),fl("速度のことば",tf(m.tempo&&m.tempo.txt,v=>st({txt:v.trim()}),{"aria-label":"速度のことば",placeholder:"Allegro"})));
  if(top||a===z)body.push(sub("この小節の長さ"),chips([["","拍子のとおり"],...(A.ts.d<=8?Array.from({length:Math.min(4,A.ts.n-1)},(_,i)=>[(i+1)+"",`${i+1} 拍`]):[])],m.len?String(m.len.n*A.ts.d/m.len.d):"",v=>edit("小節の長さ",S=>{const lost=setTimeSig(S,a,A.ts,v?{n:+v,d:A.ts.d}:null);if(lost)toast(`小節線をまたぐ連符 ${lost} 個を休符にしました`)})));
  if(!top)body.push(sub("小節線と反復"),el("div",{class:"g2",style:"gap:14px 16px"},fl("右の小節線",sel([["","普通"],["double","複縦線"],["final","終止線"],["dashed","破線"],["none","なし"]],n.bl||"",v=>up("小節線",(m,n)=>{n.bl=v||undefined;if(v)n.re=undefined}))),fl("反復の回数",sel([["","なし"],...[2,3,4,5,6,7,8,9].map(k=>[k,k+" 回"])],n.re||"",v=>up("反復",(m,n)=>{n.re=+v||undefined;if(v)n.bl=undefined}))),
      fl("かっこの番号",tf(m.vo?m.vo.join(", "):"",v=>{const q=(v.replace(/[０-９]/g,c=>String.fromCharCode(c.charCodeAt(0)-0xfee0)).match(/\d/g)||[]).map(Number).filter(Boolean);edit("かっこ",S=>{for(let i=a;i<=z;i++)S.measures[i].vo=q.length?uniq(q):undefined})},{"aria-label":"かっこの番号",placeholder:"1, 2"})),fl("記号",sel([["","なし"],["segno","Segno"],["coda","Coda"],["tocoda","To Coda"],["fine","Fine"]],m.mark||"",v=>up("記号",m=>{m.mark=v||undefined}))),fl("ジャンプ",sel([["","なし"],["dc","D.C."],["dcfine","D.C. al Fine"],["dccoda","D.C. al Coda"],["ds","D.S."],["dsfine","D.S. al Fine"],["dscoda","D.S. al Coda"]],n.jump||"",v=>up("ジャンプ",(m,n)=>{n.jump=v||undefined}))),el("div",{style:"align-self:end"},tgl("反復開始",m.rs,v=>up("反復開始",m=>{m.rs=v||undefined})))),
    sub("この小節の後ろで"),chips([["","自動"],["line","改行"],["page","改ページ"]],n.brk||"",v=>up("改行",(m,n)=>{n.brk=v||undefined})),el("div",{class:"acts-l"},link("前に挿入",()=>insertBars("before")),link("後ろに挿入",()=>insertBars("after"),"",ttl("小節を後ろに足す","addBar")),link("空にする",clearBars),link("小節を削除",removeBars,"del")));
  return section(top?"i-top":"i-bar",top?"曲の頭":a===z?`小節 ${A.num}`:`小節 ${A.num}〜${E.ix.at[z].num}`,"Measure",body,{open:top||L0()});
}
const L0=()=>!!E.bar||E.input;
function layoutSec(L){const ids=L.map(o=>o.e.id),set=(l,k,v)=>edit(l,S=>eachEvent(S,ids,e=>{if(!e.n)return;if(v)e[k]=v;else delete e[k]}));return section("i-lay","レイアウト","Layout",[sub("棒の向き"),chips([["","自動"],["up","上"],["down","下"]],one(L,o=>o.e.stem||""),v=>set("棒の向き","stem",v)),sub("連桁"),chips([["","自動"],["break","前と切る"],["join","前とつなぐ"]],one(L,o=>o.e.bm||""),v=>set("連桁","bm",v))],{open:false,mod:L.some(o=>o.e.stem||o.e.bm)})}
function songSec(){const S=E.S,f=(k,l,ph)=>fl(l,tf(S[k],v=>edit(l,S=>{S[k]=v.trim()}),{"aria-label":l,placeholder:ph||null}));return section("i-song","曲","Song",[f("title","曲名","無題"),f("subtitle","副題"),f("composer","作曲者"),f("lyricist","作詞者"),linkName()?[el("p",{class:"hint",style:"margin-top:12px"},`${linkName()}「${S.link.docName||"無題"}」から作った楽譜です。`),el("div",{class:"acts-l"},link(`${linkName()} で直す`,editSource))]:null])}
function pageSec(){const O=E.S.layout,D=LAYOUT0,set=(l,k,v)=>edit(l,S=>{S.layout[k]=v}),mod=Object.keys(D).some(k=>O[k]!==D[k]),sl=(l,k,o)=>slider(l,O[k],{...o,def:D[k],fn:(v,f)=>{E.S.layout[k]=v;f?commit(l):relayout()}});
  return section("i-page","ページ","Page",[el("div",{class:"g2",style:"gap:14px 16px"},fl("用紙",sel(Object.keys(PAGES).map(k=>[k,k]),O.page,v=>set("用紙","page",v))),fl("書体",sel([["mincho","明朝"],["gothic","ゴシック"]],O.font,v=>set("書体","font",v)))),el("div",{style:"margin-top:12px"},chips([[0,"縦"],[1,"横"]],O.land?1:0,v=>set("用紙の向き","land",v))),
    el("div",{style:"margin-top:10px"},sl("五線の高さ","staff",{min:4,max:12,step:.5,fmt:v=>v+" mm"}),sl("余白","margin",{min:5,max:35,fmt:v=>v+" mm"}),sl("音符の間隔","density",{min:.7,max:1.8,step:.05,fmt:v=>Math.round(v*100)+"%"}),sl("組段の間隔","sysGap",{min:6,max:24,step:.5}),sl("段の間隔","staffGap",{min:4,max:16,step:.5})),
    fl("1 段に入れる小節",sel([[0,"自動"],...[1,2,3,4,5,6,7,8,10,12].map(n=>[n,n+" 小節"])],O.perSys,v=>set("1 段の小節数","perSys",+v))),el("div",{style:"margin-top:14px"},fl("続く休みの小節",sel([[0,"まとめない"],[1,"パート譜でまとめる"],[2,"いつもまとめる"]],O.mrest,v=>set("続く休みの小節","mrest",+v)))),el("div",{class:"chips",style:"margin-top:14px"},tgl("小節番号",O.nums,v=>set("小節番号","nums",v?1:0)),tgl("パート名",O.names,v=>set("パート名","names",v?1:0))),mod?el("div",{class:"acts-l"},link("ページをリセット",()=>edit("ページをリセット",S=>{S.layout={...LAYOUT0}}),"del")):null],{mod});}
function refresh(){if(!E.S)return;refreshBar();refreshStatus();refreshLeft();refreshRight();const d=$("#dname");if(document.activeElement!==d)d.value=E.S.title;document.title=(E.S.title||"無題")+" — ScoreNoter"}

/* ---------- メニュー ---------- */
const Link=window.AppLink?.ok?window.AppLink:null,linkName=()=>{const L=E.S&&E.S.link;return Link&&L&&Link.isApp(L.app)?Link.NAMES[L.app]:""};
const MENUS=[["ファイル",()=>[["新しい楽譜…","",()=>newDialog()],["開く…","open",openFile],"-",["保存","save",saveFile],...(window.AppKeep?.ok?[["版の履歴…","",()=>Keep.show()]]:[]),["書き出し…","export",exportDialog],...(Link?[["moviedit に送る…","",()=>Link.send()],["Moxion に送る…","",()=>Link.send("moxion")],["Melodix に送る…","",()=>Link.send("melodix")],...(linkName()?[[`元の曲を ${linkName()} で直す`,"",editSource]]:[])]:[]),["印刷…","print",printScore],"-",["起動画面に戻る","",goHome]]],
["編集",()=>[["取り消し"+(E.hp?"："+E.hist[E.hp].label:""),"undo",undo,{off:!E.hp}],["やり直し"+(E.hist[E.hp+1]?"："+E.hist[E.hp+1].label:""),"redo",redo,{off:!E.hist[E.hp+1]}],"-",...clipItems(),"-",["すべてを選択","selAll",selAll],["移調…","transpose",transposeDlg,{off:!E.sel.length}],["連符","",null,{sub:tupletMenu()}]]],
["追加",()=>{const o={off:!E.sel.length};return[["入力","input",()=>setInput(!E.input),{on:E.input}],"-",["スラー","slur",()=>doSpan("slur","スラー"),o],["クレッシェンド","cresc",()=>doSpan("cresc","クレッシェンド"),o],["デクレッシェンド","dim",()=>doSpan("dim","デクレッシェンド"),o],["タイ","tie",doTie,o],["短前打音","grace",()=>doGrace(true),o],["長前打音","",()=>doGrace(false),o],["8va・ペダル・速さの変化","",null,{...o,sub:[["8va（1 オクターブ低く書く）","ottava",()=>doSpan("8va","8va")],["8vb（1 オクターブ高く書く）","ottavb",()=>doSpan("8vb","8vb")],["15ma（2 オクターブ低く書く）","",()=>doSpan("15ma","15ma")],["ペダル","pedal",()=>doSpan("ped","ペダル")],"-",["rit.（だんだん遅く）","",()=>doSpan("rit","rit.")],["accel.（だんだん速く）","",()=>doSpan("accel","accel.")]]}],["運指","",null,{...o,sub:[...["1","2","3","4","5"].map(f=>[f,"",()=>doFinger(f)]),"-",["消す","",()=>doFinger(null)]]}],"-",["歌詞","ly",()=>startText("ly"),o],["歌詞をまとめて流し込む…","",pourDialog,o],["コードネーム","ch",()=>startText("ch"),o],["文字","tx",()=>startText("tx"),o],"-",["小節","",null,{sub:barItems()}],["パート…","addPart",addPartDlg]]}],
["表示",()=>[["ページ","",()=>setView({view:"page"}),{on:E.view==="page"}],["横に流す","scrollView",()=>setView({view:"scroll"}),{on:E.view==="scroll"}],"-",["実音で表示","",()=>setView({concert:!E.concert}),{on:E.concert}],["表示するパート","",null,{sub:[["総譜","",()=>setView({part:null}),{on:E.part==null}],"-",...E.S.parts.map((p,i)=>[p.name,"",()=>setView({part:i,sel:[]}),{on:E.part===i}])]}],"-",["拡大","zoomIn",()=>setZoom(E.zoom*1.2)],["縮小","zoomOut",()=>setZoom(E.zoom/1.2)],["幅に合わせる","fit",fitZoom],["100%","zoom100",()=>setZoom(1)],"-",["パネルを隠す","panels",togglePanels,{on:$("#ed").classList.contains("bare")}],["入力した音を鳴らす","",()=>{E.sound=!E.sound;LS.set("sound",E.sound)},{on:E.sound}],["MIDI キーボードを使う","",toggleMidi,{on:!!midi}]]],
["ヘルプ",()=>[["はじめてのガイド（別のタブ）","",()=>window.open("guide.html","_blank","noopener")],"-",["ショートカット一覧","help",showKeys],["キーの割り当て","",null,{sub:KEYSETS.map(([k,l])=>[l,"",()=>setKeys(k),{on:KB.set===k}])}],["使い方の案内","",tour]]]];
for(const[l,f]of MENUS){const b=el("button",{class:"mb",type:"button","aria-haspopup":"true","aria-expanded":"false"},l);menuButton(b,f);$("#menus").append(b)}
const clipItems=()=>{const o={off:!E.sel.length};return[["切り取り","cut",()=>copy(true),o],["コピー","copy",()=>copy(),o],["貼り付け","paste",paste,{off:!E.clip}],["後ろにくり返す","repeat",repeatSel,o],["削除","del",del,o]]};
const barItems=()=>{const o={off:!barsOf()};return[["前に挿入","",()=>insertBars("before"),o],["後ろに挿入","addBar",()=>insertBars("after"),o],["末尾に追加…","addBars",appendBars],"-",["空にする","",clearBars,o],["小節を削除","delBars",removeBars,o]]};
const ctxMenu=()=>[...clipItems(),"-",["スラー","slur",()=>doSpan("slur","スラー")],["タイ","tie",doTie],["連符","",null,{sub:tupletMenu()}],["歌詞","ly",()=>startText("ly")],["コードネーム","ch",()=>startText("ch")],"-",["小節","",null,{sub:barItems()}],["ここから再生",KB.set==="sibelius"?"playFrom":"play",()=>play()]];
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
async function gotoBar(){const n=inp(E.ix.at[(barsOf()||[0])[0]].num||1,{type:"number",min:0,"data-focus":true});if(await dialog({title:"小節番号へ移る",body:field("小節番号",n),okText:"移る",cls:"confirm"})){const at=E.ix.at;let mi=at.findIndex(a=>a.num===+n.value);if(mi<0)mi=+n.value<1?0:at.length-1;if(E.input){E.cur={...E.cur,mi,t:0};drawOver();refresh();reveal();return}const f=Math.max(0,staffNo(curStaff()));selectBars(mi,mi,f,f);reveal()}}
async function newDialog(tpl=0){
  const list=[...TEMPLATES[tpl][1]],t=inp("",{placeholder:"無題","data-focus":true}),c=inp(""),pl=el("div",{class:"plist"}),add=sel([["","楽器を足す…"],...instOpts()],"",v=>{if(v){list.push(v);add.value="";draw()}},"in sm"),draw=()=>pl.replaceChildren(...list.map((k,i)=>el("button",{class:"chip",type:"button",title:"押すと外す","aria-label":INST[k].name+"を外す",onclick:()=>{list.splice(i,1);draw()}},INST[k].name+" ×")));draw();
  const tp=sel(TEMPLATES.map((x,i)=>[i,x[0]]),tpl,v=>{list.splice(0,list.length,...TEMPLATES[v][1]);draw()},"in sm"),key=sel([0,1,2,3,4,5,6,7,-1,-2,-3,-4,-5,-6,-7].map(k=>[k,`${KEY_NAMES[k][0]} メジャー ／ ${KEY_NAMES[k][1].replace("m"," マイナー")}`]),0,null,"in sm"),ts=sel(["4/4","3/4","2/4","2/2","6/8","9/8","12/8","5/4","7/8"].map(x=>[x,x]),"4/4",null,"in sm"),bpm=inp(100,{type:"number",min:20,max:300,class:"in sm"}),bars=inp(32,{type:"number",min:1,max:500,class:"in sm"}),pk=sel([["","なし"],["1","1 拍"],["2","2 拍"],["3","3 拍"]],"",null,"in sm"),er=el("p",{class:"hint"});
  if(await dialog({title:"新しい楽譜",cls:"wide",body:[el("div",{class:"cols"},field("曲名",t),field("作曲者",c)),el("div",{class:"cols"},field("ひな形",tp),field("楽器",add)),el("div",{class:"field"},pl),el("div",{class:"cols"},field("調",key),field("拍子",ts),field("テンポ（1 分間の拍数）",bpm),field("小節の数",bars),field("弱起",pk)),er],okText:"作る",ok:()=>{if(!list.length){er.textContent="楽器を 1 つ以上足してください。";return false}return true}})){
    const[n,d]=ts.value.split("/").map(Number),p=+pk.value;openScore(newScore({title:t.value.trim(),composer:c.value.trim(),insts:list,key:+key.value,ts:{n,d},bpm:clamp(+bpm.value||100,20,300),bars:clamp(Math.round(+bars.value)||32,1,500),pickup:p&&p<n?{n:p,d}:null}))}
}
async function exportDialog(){
  if(PL.on)stopPlay();closeInline(true);const S=E.S,o=LS.get("export",{fmt:"pdf",dpi:300,clear:false}),multi=S.parts.length>1,name=inp(fileName(S.title)),hint=el("p",{class:"hint"}),opt=el("div");let scope=E.part==null?"score":String(E.part),ac=null;
  const X={pdf:"PDF",png:"PNG",svg:"SVG",wav:"WAV",mp3:"MP3",mid:"MIDI",musicxml:"MusicXML"},snd=()=>o.fmt==="wav"||o.fmt==="mp3",pg=()=>["pdf","png","svg"].includes(o.fmt),sc=sel([["score","総譜"],["all","すべてのパート譜"],...S.parts.map((p,i)=>[i,p.name+" のパート譜"])],scope,v=>{scope=v;draw()},"in");
  const layouts=()=>(scope==="all"?S.parts.map((_,i)=>[i]):[scope==="score"?null:[+scope]]).map(parts=>layoutScore(S,{parts,concert:E.concert}));
  const draw=()=>{opt.replaceChildren(...(pg()&&multi?[field("内容",sc)]:[]),...(o.fmt==="png"?[field("細かさ",chips([[150,"150 dpi"],[300,"300 dpi"],[600,"600 dpi"]],o.dpi,v=>{o.dpi=v;draw()})),field("地",chips([[false,"白"],[true,"透明"]],o.clear,v=>o.clear=v))]:[]),...(o.fmt==="mp3"?[field("音質",chips([128,192,256].map(v=>[v,v+" kbps"]),o.kbps||192,v=>{o.kbps=v;draw()}))]:[]));
    if(snd()){const P=perform(S),t=P.secs+1.2,sb=o.fmt==="wav"?t*88200:t*(o.kbps||192)*125,mix=S.parts.some(p=>p.mute||p.solo);hint.textContent=P.notes.length?`再生と同じ音で書き出します。${Math.floor(t/60)}:${String(Math.floor(t%60)).padStart(2,"0")}　約 ${(sb/1e6).toFixed(1)} MB`+(mix?"　ミュートとソロの設定に従います。":"")+(o.fmt==="mp3"?"　はじめに変換の部品を読み込むため、インターネット接続が必要です。":""):"先に音符を入れてください。";return}
    if(!pg()){hint.textContent=o.fmt==="mid"?"反復を展開した、演奏の順で書き出します。移調楽器は実際に鳴る高さです。":"ほかの楽譜ソフトで開ける形式です。";return}const L=layouts(),n=L.reduce((a,l)=>a+l.pages.length,0),p=L[0].pages[0];hint.textContent=`${n} ページ　${p.w} × ${p.h} mm`+(o.fmt==="png"?`　${Math.round(p.w/25.4*o.dpi)} × ${Math.round(p.h/25.4*o.dpi)} px`:"")+(o.fmt!=="pdf"&&n>1?"　1 ページずつ保存します。":"")};draw();
  const done=await dialog({title:"書き出し",body:[field("ファイル名",name),field("形式",chips(Object.entries(X),o.fmt,v=>{o.fmt=v;draw()})),opt,hint],okText:"書き出す",ok:async({text})=>{text("処理中…");await new Promise(r=>setTimeout(r,30));LS.set("export",o);const nm=fileName(name.value);
    if(snd()){const P=perform(S);if(!P.notes.length)return false;ac=new AbortController();const sg=ac.signal,pc=v=>text(`${Math.round(v*100)}%`),mp=o.fmt==="mp3";try{const sr=44100,d=await renderSong(S,P,{sr,signal:sg,tick:v=>pc(v*(mp?.7:1))}),b=mp?await encodeMp3(d,sr,o.kbps||192,{signal:sg,tick:v=>pc(.7+v*.3)}):new Blob([wavOf(d,sr)],{type:"audio/wav"});if(sg.aborted)return false;download(b,nm+"."+o.fmt);return true}
      catch(e){if(sg.aborted)return false;console.error(e);hint.textContent=mp&&(e.message==="lame"||e instanceof TypeError)?"書き出せませんでした（MP3 の変換にはインターネット接続が必要です。WAV ならそのまま書き出せます）。":"書き出せませんでした（曲を短くするか、もう一度お試しください）。";return false}}
    try{if(o.fmt==="mid")download(new Blob([writeMidi(S)],{type:"audio/midi"}),nm+".mid");else if(o.fmt==="musicxml")download(new Blob([writeMusicXML(S)],{type:"application/vnd.recordare.musicxml+xml"}),nm+".musicxml");
      else{const pages=layouts().flatMap(l=>l.pages.map(pg=>({pg,fam:fam()})));if(o.fmt==="pdf")download(await writePDF(pages,S.title||"無題"),nm+".pdf");else for(let i=0;i<pages.length;i++){const{pg}=pages[i],b=o.fmt==="svg"?new Blob([fileSVG(pg,fam(),S.title||"無題",false)],{type:"image/svg+xml"}):await pagePNG(pg,fam(),o.dpi,!o.clear);download(b,nm+(pages.length>1?"-"+String(i+1).padStart(2,"0"):"")+"."+o.fmt);if(pages.length>1){text(`${i+1} / ${pages.length}`);await new Promise(r=>setTimeout(r,250))}}}return true}
    catch(e){console.error(e);hint.textContent="書き出せませんでした（"+(e.message==="canvas"?"画像が大きすぎます。細かさを下げてください":"ページを開き直して、もう一度お試しください")+"）。";return false}},/* 途中で「キャンセル」を押したら止める */onOpen:d=>d.addEventListener("close",()=>ac&&ac.abort())});
  if(done)toast(`${X[o.fmt]} を書き出しました`);
}
function printScore(){if(PL.on)stopPlay();const L=layoutScore(E.S,{parts:E.part==null?null:[E.part],concert:E.concert}),p=L.pages[0];$("#print").innerHTML=L.pages.map(g=>pageSVG(g,fam()).replace("<svg ",`<svg width="${g.w}mm" height="${g.h-.1}mm" `)).join("");let s=$("#printCss");if(!s){s=el("style",{id:"printCss"});document.head.append(s)}s.textContent=`@page{size:${p.w}mm ${p.h}mm;margin:0}`;setTimeout(()=>window.print(),50)}
addEventListener("afterprint",()=>$("#print").replaceChildren());

/* ---------- キー（割り当ては 75-keys.js） ---------- */
const lastSel=()=>E.input?(E.last&&E.ix.map.has(E.last)?[{id:E.last}]:[]):E.sel;
/* 音を足す。k は度数の差か、記譜音から差を決める関数 */
function doInterval(k){const s=lastSel();if(!s.length)return toast(E.input?"先に音を置いてください":"先に音符を選んでください");let n;edit("和音に足す",S=>{n=addInterval(S,s,k,E.concert)});if(!n)return toast("先に音符を選んでください");E.low=k<0?s[0].id:null;setSel(uniq(s.map(x=>x.id)).map(id=>({id})),{keep:true});const o=selObjs()[0];o&&hear(o.e,o.pi)}
function doAccLast(a){const s=lastSel();if(!s.length)return toast(E.input?"先に音を置いてください":"先に音符か小節を選んでください");if(E.input){const e=E.ix.map.get(E.last).e;if(e.n)s[0].n=E.low===E.last?0:e.n.length-1}edit("臨時記号",S=>setAlter(S,s,a,E.concert));const o=E.ix.map.get(s[0].id);o&&hear(o.e,o.pi)}
function doNote(s){
  if(E.input)return putStep(s,false);const o=selObjs();if(o.length!==1||!o[0].e.n){if(!o.length)return toast(`音を置くには、${kbd("input")} を押して入力を始めてください`);setInput(true);return putStep(s,false)}
  edit("音の高さ",S=>eachNote(S,E.sel,(n,x,ix)=>{if(isDrum(S.parts[x.pi])){n.p=nearDrum(n.p+mod(s-mod(n.p,7)+3,7)-3);n.a=0;return}const T=dispTr(S.parts[x.pi],ix.at[x.mi].key,E.concert),w=toDisp(n,T),p=w.p+mod(s-mod(w.p,7)+3,7)-3,q=fromDisp({p,a:keyAlter(p,T.key)},T);n.p=q.p;n.a=q.a}));const y=selObjs()[0];y&&hear(y.e,y.pi)}
const doChord=s=>E.input?putStep(s,true):doInterval(w=>mod(s-mod(w.p,7),7)||7);
function stepDur(d){const o=!E.input&&selObjs().find(o=>!o.e.mr),i=DURS.indexOf(o?o.e.d:E.dur)+d;if(DURS[i])setDur(DURS[i])}
function flipStem(){const L=selObjs().filter(o=>o.e.n);if(!L.length)return toast("先に音符を選んでください");const b=E.L.ev.get(L[0].e.id),v=(L[0].e.stem?L[0].e.stem==="up":b&&b.up)?"down":"up";edit("棒の向き",S=>eachEvent(S,L.map(o=>o.e.id),e=>{e.stem=v}))}
function doRepeat(end){barEdit(end?"反復終了":"反復開始",(S,a,b)=>{if(!end){S.measures[a].rs=!S.measures[a].rs||undefined;return}const m=S.measures[b];m.re=m.re?undefined:2;delete m.bl})}
const doBreak=k=>barEdit(k==="page"?"改ページ":"改行",(S,a,b)=>{const m=S.measures[b];m.brk=m.brk===k?undefined:k});
/* 和音の中の音を、上下に選び替える */
function stepHead(d){const o=selObjs()[0];if(!o||!o.e.n)return toast("先に音符を選んでください");const s=E.sel.find(s=>s.id===o.e.id),n=s.n==null?(d>0?0:o.e.n.length-1):clamp(s.n+d,-(o.e.gr||[]).length,o.e.n.length-1);setSel([{id:o.e.id,n}]);hear({n:[headOf(o.e,n)]},o.pi)}
function stepEdge(d){if(E.input){const mi=d<0?0:E.S.measures.length-1;E.cur={...E.cur,mi,t:0};if(d>0)moveCaret(1,{bar:true});drawOver();refresh();return reveal()}const f=curStaff(),q=E.ix.seq[f.pi+"."+f.si+".0"],o=q[d<0?0:q.length-1];setSel([{id:o.e.id}]);reveal()}
/* 選択を、基準の音から見て反対の端の側で、上下の段に広げる */
function extendStaff(d){const L=selObjs();if(E.input||!L.length)return;const N=L.map(staffNo),s0=Math.min(...N),s1=Math.max(...N),an=E.ix.map.get(E.anchor),a=an?staffNo(an):s0,z=clamp((s0<a?s0:s1)+d,0,E.L.F.length-1),x=Math.min(a,z),y=Math.max(a,z),B=E.bar,W=L.filter(o=>staffNo(o)===a);
  if(B)return setSel(eventsIn(B.m0,B.m1,x,y),{bar:{...B,s0:x,s1:y},keep:true});setSel(eventsIn(0,1e9,x,y,Math.min(...W.map(o=>o.abs)),Math.max(...W.map(o=>o.abs+o.dur))),{keep:true})}
function extendBar(d){const L=selObjs();if(E.input||!L.length)return;const an=E.ix.map.get(E.anchor)||L[0],c=L[0].abs<an.abs?L[0]:L[L.length-1],q=E.ix.seq[c.k],n=q[c.i+d];if(!n)return;const B=q.filter(o=>o.mi===n.mi);extendTo((d>0?B[B.length-1]:B[0]).e.id);reveal()}
const selPart=()=>{const pi=curStaff().pi,j=E.L.F.findIndex(f=>f.pi===pi);selectBars(0,E.S.measures.length-1,Math.max(0,j),Math.max(0,j)+E.S.parts[E.L.F[Math.max(0,j)].pi].staves-1)};
/* 左のパネルを開いて、見出し id の所を見せる */
function openPal(id,focus=true){$("#ed").classList.remove("bare");E.tab=id?"marks":"parts";if(id){secOpen[id]=true;LS.set("sections",secOpen)}refreshLeft(true);if(!$("#pLeft").offsetWidth)$("#pLeft").classList.add("show");const p=id&&$("#pn-"+id),b=$(".tool,.chip",p||$("#lBody"))||$("button",$("#lBody"));if(p)p.parentNode.scrollIntoView({block:"nearest"});if(focus&&b)b.focus()}
function setMode(m){KB.mode=m;const[n,p]=MODE_NAME[m];if(p)openPal(p,false);refreshStatus();toast("数字キー："+n)}
function focusTempo(){if(!E.input&&!E.sel.length)selectBars(0,0,0,0);$("#ed").classList.remove("bare");secOpen["i-bar"]=true;refreshRight();if(!$("#pRight").offsetWidth)$("#pRight").classList.add("show");const i=$('[aria-label="速度のことば"]',$("#rBody"));if(i){i.scrollIntoView({block:"nearest"});i.focus();i.select()}}
const fullScreen=()=>{const p=document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen&&document.documentElement.requestFullscreen();p&&p.catch(()=>{})};
function escKey(e){if(PL.on)stopPlay();else if(drag){endDrag(e,true);mq=null;drawOver()}else if(E.input){setInput(false);if(E.last&&E.ix.map.has(E.last))setSel([{id:E.last}])}else setSel([])}
function backKey(){if(!E.input){del();if(KB.set==="flat"&&E.sel.length===1)step(-1);return}moveCaret(-1);const o=E.ix.seq[E.cur.pi+"."+E.cur.si+"."+E.cur.vi]?.find(o=>o.mi===E.cur.mi&&Math.abs(o.t-E.cur.t)<1);if(o&&!o.e.mr){edit("削除",S=>deleteSel(S,[{id:o.e.id}]));drawOver()}}
let ACTS=null;
function makeActs(){const ACTS={input:()=>setInput(!E.input),slur:()=>doSpan("slur","スラー"),cresc:()=>doSpan("cresc","クレッシェンド"),dim:()=>doSpan("dim","デクレッシェンド"),grace:()=>doGrace(true),ottava:()=>doSpan("8va","8va"),ottavb:()=>doSpan("8vb","8vb"),pedal:()=>doSpan("ped","ペダル"),repeat:repeatSel,esc:escKey,del,backDel:backKey,
  play:()=>play({bar:KB.set==="flat"}),playFrom:()=>play(),resume:()=>play({resume:true}),replay:()=>play({replay:true}),playStart:toStart,loop:toggleLoop,
  prev:()=>step(-1),next:()=>step(1),prevBar:()=>step(-1,{bar:true}),nextBar:()=>step(1,{bar:true}),extPrev:()=>step(-1,{extend:true}),extNext:()=>step(1,{extend:true}),extPrevBar:()=>extendBar(-1),extNextBar:()=>extendBar(1),extUp:()=>extendStaff(-1),extDown:()=>extendStaff(1),
  staffUp:()=>stepStaff(-1),staffDown:()=>stepStaff(1),headUp:()=>stepHead(1),headDown:()=>stepHead(-1),first:()=>stepEdge(-1),last:()=>stepEdge(1),goBar:gotoBar,selPart,selAll,
  diaUp:()=>doMove("dia",1),diaDown:()=>doMove("dia",-1),octUp:()=>doMove("oct",1),octDown:()=>doMove("oct",-1),semiUp:()=>doMove("semi",1),semiDown:()=>doMove("semi",-1),
  respell:()=>KB.set==="sibelius"&&E.bar&&!E.input?doBreak("line"):doRespell(),flip:flipStem,transpose:transposeDlg,
  undo,redo,copy:()=>copy(),cut:()=>copy(true),paste,delBars:removeBars,addBar:()=>insertBars("after"),endBar:()=>insertBars("end"),addBars:appendBars,brkLine:()=>doBreak("line"),brkPage:()=>doBreak("page"),rs:()=>doRepeat(false),re:()=>doRepeat(true),
  ly:()=>startText("ly"),ch:()=>startText("ch"),tx:()=>startText("tx"),clef:()=>openPal("p-clef"),key:()=>openPal("p-key"),ts:tsDialog,lines:()=>openPal("p-line"),symbols:()=>openPal("p-art"),reh:()=>barEdit("練習番号",(S,a)=>toggleReh(S,a)),tempo:focusTempo,addPart:addPartDlg,mixer:()=>openPal(null),
  partView:()=>setView({part:E.part==null?curStaff().pi:null,sel:[]}),scrollView:()=>setView({view:E.view==="scroll"?"page":"scroll"}),
  open:openFile,save:saveFile,export:exportDialog,print:printScore,zoomIn:()=>setZoom(E.zoom*1.2),zoomOut:()=>setZoom(E.zoom/1.2),zoom100:()=>setZoom(1),fit:fitZoom,full:fullScreen,panels:togglePanels,help:showKeys,
  rest:doRest,dot:()=>toggleDot(),tie:doTie,durUp:()=>stepDur(-1),durDown:()=>stepDur(1),sharp:()=>doAcc(1),flat:()=>doAcc(-1),natural:()=>doAcc(0),sharpLast:()=>doAccLast(1),flatLast:()=>doAccLast(-1),naturalLast:()=>doAccLast(0),
  voice0:()=>doVoice(0),voice1:()=>doVoice(1),voiceT:()=>doVoice((E.input?E.cur.vi:E.voice)?0:1),portato:()=>{if(!needSel())return;let r;edit("奏法",S=>{const on=!selIds().every(i=>{const a=(buildIndex(S).map.get(i).e.ar||[]);return a.includes("stacc")&&a.includes("tenuto")});eachEvent(S,selIds(),e=>{if(!e.n)return;r=1;e.ar=(e.ar||[]).filter(x=>x!=="stacc"&&x!=="tenuto");if(on)e.ar.push("stacc","tenuto");if(!e.ar.length)delete e.ar})});if(!r)toast("先に音符を選んでください")}};
for(const m in MODE_NAME)ACTS[m]=()=>setMode(m);for(const d of DURS)ACTS["dur"+d]=()=>setDur(d);for(let n=2;n<=9;n++){ACTS["tu"+n]=()=>doTuplet(n);ACTS["up"+n]=()=>doInterval(n-1);ACTS["dn"+n]=()=>doInterval(1-n)}return ACTS}
function runCmd(c,e){const[h,v]=c.split(/:(.*)/);if(h==="note")return doNote(STEP.indexOf(v));if(h==="chord")return doChord(STEP.indexOf(v));if(h==="art")return doArt(v);if(h==="dyn")return setDyn(v);if(h==="na")return toast(`${v}は、まだ使えません`);(ACTS=ACTS||makeActs())[c](e)}
document.addEventListener("keydown",e=>{
  if($("#ed").hidden||e.isComposing||e.defaultPrevented||$("dialog[open]"))return;const T=e.target,typing=/^(INPUT|TEXTAREA|SELECT)$/.test(T.tagName)&&T.type!=="range",c=keyCmd(e,KB.set,KB.mode);
  if(!c||typing&&!["open","save","export","print"].includes(c))return;const B=T.closest&&T.closest("button,[role=tab]");
  if(B&&(e.key===" "||e.key==="Enter")&&!e.ctrlKey&&!e.metaKey&&!e.altKey)return;if(B&&c==="esc"&&B.closest(".panel")){e.preventDefault();work.focus({preventScroll:true});return}
  e.preventDefault();runCmd(c,e);
});

/* ---------- 保存（IndexedDB） ---------- */
const DB=(()=>{let p=null;const open=()=>p=p||new Promise((res,rej)=>{let r;try{r=indexedDB.open("scorenoter",1)}catch(e){return rej(e)}r.onupgradeneeded=()=>{r.result.createObjectStore("scores",{keyPath:"id"});r.result.createObjectStore("data",{keyPath:"id"})};r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);r.onblocked=()=>rej(new Error("blocked"))}),
  tx=async(m,fn)=>{const d=await open();return new Promise((res,rej)=>{const t=d.transaction(["scores","data"],m),out=fn(t.objectStore("scores"),t.objectStore("data"));t.oncomplete=()=>res(out&&out.result);t.onerror=t.onabort=()=>rej(t.error)})};
  return{list:()=>tx("readonly",s=>s.getAll()),get:id=>tx("readonly",(s,d)=>d.get(id)),meta:id=>tx("readonly",s=>s.get(id)),put:(m,S)=>tx("readwrite",(s,d)=>{s.put(m);if(S)d.put({id:m.id,S})}),del:id=>tx("readwrite",(s,d)=>{s.delete(id);d.delete(id)})}})();
const Keep=window.AppKeep?.ok?window.AppKeep:null;
let saveT=0,dirty=false,saving=null;const setState=(t,err)=>{const s=$("#sstate");s.textContent=t;s.classList.toggle("err",!!err)};
function saveSoon(){dirty=true;setState("保存中…");clearTimeout(saveT);saveT=setTimeout(()=>drag?saveSoon():saveNow(),1500)}
async function thumb(S){try{const L=layoutScore(S,{concert:false});return await pagePNG(L.pages[0],S.layout.font,62,true)}catch(e){return null}}
/* 楽譜を先に書き、見本の画像は後から足す。前の保存が終わるまで次は待つ（順番が入れ替わらないように） */
let saveNo=0,stored=Promise.resolve(true);   /* stored：楽譜そのものを書き終えたか（見本の画像は待たない）。書けなければ false */
const storeNow=()=>{dirty=true;saveNow();return stored};
function saveNow(){
  if(!dirty||!E.S||Keep?.away)return saving;clearTimeout(saveT);dirty=false;let wrote;stored=new Promise(r=>wrote=r);const no=++saveNo,data=JSON.parse(JSON.stringify(E.S)),meta={id:E.id,name:data.title,at:Date.now(),parts:data.parts.length,bars:data.measures.length};
  return saving=(saving||Promise.resolve()).then(async()=>{try{const old=await DB.meta(meta.id);meta.thumb=old&&old.thumb||null;await DB.put(meta,data);wrote(true);Keep?.saved();if(!dirty&&no===saveNo)setState("保存済み");if(no===saveNo){meta.thumb=await thumb(data);if(no===saveNo||!E.S)await DB.put(meta)}}
    catch(e){wrote(false);console.error(e);if(!saveNow.told){saveNow.told=true;toast("自動保存に失敗しました（ファイル > 保存 で、ファイルに残してください）",true)}setState("保存されません",true)}});
}
document.addEventListener("visibilitychange",()=>{if(document.hidden&&dirty)saveNow()});addEventListener("pagehide",()=>{if(dirty)saveNow()});
function saveFile(){closeInline(true);download(new Blob([JSON.stringify({app:"scorenoter",...E.S})],{type:"application/json"}),fileName(E.S.title)+".scorenoter");toast("ファイルに保存しました")}

/* ---------- 編集するタブを 1 つにする・版の履歴（../keep.js） ---------- */
const heldElsewhere=async id=>{const b=!!await Keep?.busy(id);if(b)toast("別のタブで編集しています。先にそのタブで閉じてください",true);return b};
Keep?.init({app:"scorenoter",toast,words:[["作品","楽譜"]],
  current:()=>E.S?{doc:E.id,name:E.S.title||"無題"}:null,home:()=>goHome(),
  stop(){stopPlay(true);closeInline(true)},
  async save(){if(!E.S)return;if(!dirty){await saving;if(await DB.meta(E.id))return}return await storeNow()},
  async snap(id,live){const m=live?{at:Date.now()}:await DB.meta(id),S=live?E.id===id&&E.S:(await DB.get(id))?.S;return m&&S?{at:m.at,title:S.title||"無題",info:`${S.parts.length} パート · ${S.measures.length} 小節`,thumb:m.thumb||null,data:JSON.stringify(S)}:null},
  async reload(id){const d=await DB.get(id);if(!d)return false;openScore(checkScore(d.S),id)},
  async restore({doc,title,data},copy){const S=checkScore(JSON.parse(data));if(copy)S.title=title+" のコピー";if(E.S){if(dirty)await saveNow();await saving}openScore(S,copy?undefined:doc);if(!await storeNow())throw new Error("保存できませんでした")},
  taken(){Link?.drain()}});

/* ---------- 開く ---------- */
function openScore(S,id){
  stopPlay(true);E.S=S;E.id=id||"s"+Date.now().toString(36)+Math.random().toString(36).slice(2,6);Object.assign(E,{sel:[],input:false,part:null,concert:false,bar:null,last:null,resume:0,cur:{mi:0,pi:0,si:0,vi:0,t:0},voice:0,anchor:null});$("#ed").classList.remove("input");E.ix=buildIndex(S);E.hist=[snap("開いたとき")];E.hp=0;leftKey="";Keep?.enter(E.id,{fresh:!id});
  $("#home").hidden=true;$("#ed").hidden=false;scrollTo(0,0);for(const p of pageEls){io.unobserve(p.box);p.box.remove()}pageEls=[];seen=new Set();relayout();refresh();work.scrollTop=0;work.scrollLeft=0;if(work.clientWidth<700)fitZoom();if(id)setState("保存済み");else saveSoon();work.focus({preventScroll:true});if(!LS.get("toured",false)&&innerWidth>1023)setTimeout(tour,400);Link?.drain();
}
async function goHome(){closeInline(true);stopPlay(true);if(dirty)await saveNow();await saving;Keep?.leave();E.S=null;$("#ed").hidden=true;$("#home").hidden=false;document.title="ScoreNoter";scrollTo(0,0);drawRecent()}
const openFile=()=>{$("#fileIn").value="";$("#fileIn").click()};$("#fileIn").addEventListener("change",e=>{const f=e.target.files[0];if(f)loadFile(f)});
async function loadFile(f){
  const ext=(/\.(\w+)$/.exec(f.name)||["",""])[1].toLowerCase(),base=f.name.replace(/\.\w+$/,"");let S,skipped=0,what="";
  try{const buf=await f.arrayBuffer();if(ext==="scorenoter"||ext==="json"){const o=JSON.parse(new TextDecoder().decode(buf));delete o.app;S=checkScore(o)}else if(ext==="mid"||ext==="midi"){({S,skipped}=midiToScore(buf,base));what="打楽器"}else if(ext==="mxl"||ext==="musicxml"||ext==="xml"){({S,skipped}=readMusicXML(ext==="mxl"?await readMXL(buf):decodeXML(buf)));what="記号"}else return toast("開けない形式です（.scorenoter・.musicxml・.mxl・.mid を選んでください）",true)}
  catch(e){console.error(e);return toast(`「${f.name}」を開けませんでした（${e.message==="timewise"?"timewise 形式には対応していません":e.message==="empty"?"音が入っていません":"ファイルが壊れているか、対応していない形式です"}）`,true)}
  if(!S.title&&ext!=="scorenoter")S.title=base;if(E.S)await goHome();openScore(S);toast(skipped?`読み込みました（対応していない${what} ${skipped} 個を除きました）`:`${S.measures.length} 小節を読み込みました`)}
let dragN=0;const hasFile=e=>e.dataTransfer&&[...e.dataTransfer.types].includes("Files");
addEventListener("dragenter",e=>{if(!hasFile(e))return;dragN++;if(E.S)$("#dropov").hidden=false;else $("#hDrop").classList.add("over")});addEventListener("dragleave",e=>{if(hasFile(e)&&--dragN<=0){dragN=0;$("#dropov").hidden=true;$("#hDrop").classList.remove("over")}});addEventListener("dragover",e=>{if(hasFile(e))e.preventDefault()});
addEventListener("drop",e=>{if(!hasFile(e))return;e.preventDefault();dragN=0;$("#dropov").hidden=true;$("#hDrop").classList.remove("over");if(e.dataTransfer.files[0])loadFile(e.dataTransfer.files[0])});

/* ---------- 起動画面 ---------- */
const dt=t=>{const d=new Date(t),z=n=>String(n).padStart(2,"0");return`${d.getFullYear()}.${z(d.getMonth()+1)}.${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}`};let urls=[];
async function drawRecent(){
  drawInbox();const R=$("#hRecent");let L;try{L=(await DB.list()).sort((a,b)=>b.at-a.at)}catch(e){R.replaceChildren(el("p",{class:"note",style:"margin:0"},"この環境では楽譜を端末に保存できません。ファイルに保存してください。"));return}urls.forEach(u=>URL.revokeObjectURL(u));urls=[];
  if(!L.length){R.replaceChildren(el("p",{class:"note",style:"margin:0"},"まだ楽譜はありません。作った楽譜は自動で保存され、ここに並びます。"));$("#hUsage").textContent="";return}
  const open=async id=>{try{const d=await DB.get(id);openScore(checkScore(d.S),id)}catch(e){console.error(e);toast("この楽譜を開けませんでした（保存されたデータを読めません）",true)}},copyS=async m=>{try{const d=await DB.get(m.id);const n={...m,id:"s"+Date.now().toString(36),name:(m.name||"無題")+" のコピー",at:Date.now()};d.S.title=n.name;await DB.put(n,d.S);drawRecent()}catch(e){toast("複製できませんでした（保存領域を確認してください）",true)}};
  R.replaceChildren(el("div",{class:"rcs"},L.map(m=>{const u=m.thumb?URL.createObjectURL(m.thumb):null;u&&urls.push(u);const nm=m.name||"無題";return el("div",{class:"rc"},u?el("img",{class:"th",src:u,alt:"",onclick:()=>open(m.id)}):el("span",{class:"th"}),el("div",null,el("button",{class:"nm",type:"button",onclick:()=>open(m.id)},nm),el("small",null,`${m.parts} パート · ${m.bars} 小節 · ${dt(m.at)}`)),el("div",{class:"acts"},link("複製",()=>copyS(m)),
    link("名前を変更",async()=>{if(await heldElsewhere(m.id))return;const i=inp(m.name,{"data-focus":true});if(await dialog({title:"名前を変更",body:field("曲名",i),okText:"変更する",cls:"confirm"})){const d=await DB.get(m.id);d.S.title=i.value.trim();await DB.put({...m,name:d.S.title,thumb:await thumb(checkScore(clone(d.S)))},d.S);drawRecent()}}),Keep?link("版の履歴",()=>Keep.show(m.id)):null,link("削除",async()=>{if(await heldElsewhere(m.id))return;if(await confirmDlg("楽譜を削除",`「${nm}」を削除します。版の履歴も一緒に消え、この操作は元に戻せません。書き出したファイルは消えません。`,"削除する")){await DB.del(m.id);Keep?.drop(m.id).catch(e=>console.warn(e));drawRecent()}},"del")))})));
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
/* ---------- ほかのアプリとの受け渡し（../applink.js） ---------- */
/* 元の曲を、作ったアプリで開いて直す */
async function editSource(){if(PL.on)stopPlay();closeInline(true);const{app,doc,sub,opts,key}=E.S.link,n=linkName();await storeNow();const r=await Link.edit({app,doc,sub,opts,back:{app:"scorenoter",project:E.id,name:E.S.title||"無題",media:key}});
  if(r==="tab")toast(`${n} でこの曲を開いているタブがあります。そのタブに切り替えて直してください`);else if(r==="blocked")toast("新しいタブを開けませんでした。ブラウザのポップアップの設定を確認してください",true);else if(r==="bad")toast("元のアプリが分からないため開けません",true)}
/* Melodix の曲を受け取る。新しく届いたものは新しい楽譜にし、直して戻ってきたものは変わった小節だけを替える */
async function receiveSong(it){
  const now=Link.score(it.score),n=Link.NAMES[it.from.app]||"",nm=it.from.docName;if(!now){toast(`${n}「${nm}」を読み込めませんでした`,true);return true}
  const I=now.info,out=[I.drum&&"ドラム",I.audio&&"オーディオ"].filter(Boolean).join("と"),L={key:String(it.media||it.id),app:it.from.app,doc:it.from.doc,docName:nm,sub:it.from.sub,opts:it.from.opts,base:now};
  if(it.kind!=="update"){const S=songToScore(now),off=songTempo(now,attrs(S)).off;S.link={...L,k:S.measures[0].key};if(E.S)await goHome();openScore(S);const ok=await storeNow();toast(`${n}「${nm}」を ${S.parts.length} パート・${S.measures.length} 小節の楽譜にしました${out?`。${out}のトラックは入っていません`:""}${mapNote(n,now,off)}`);return ok}
  if(!E.S||E.id!==it.project)return false;if(!E.S.link||E.S.link.key!==it.media){toast(`${n}「${nm}」を反映する相手が、この楽譜にありません`,true);return true}
  closeInline(true);let r=null;const was=Link.score(E.S.link.base);if(was)edit(`${n} の変更を反映`,S=>{const k0=S.link,view=E.part!=null&&S.parts[E.part].id;S.link={...k0,base:was};r=mergeSong(S,now);S.link=r?{...S.link,...L,k:S.link.k,base:S.link.base}:k0;if(view){const i=S.parts.findIndex(p=>p.id===view);E.part=i<0?null:i}fixCur()});
  if(!r){toast(`${n} で拍子が変わりましたが、この楽譜は、そこから後ろの小節を増やしたり減らしたりしているため、反映できませんでした。${n} から新しい楽譜として送り直してください`,true);return true}
  const T=[r.ch&&`変更 ${r.ch} 小節`,r.add&&`追加 ${r.add} 小節`,r.del&&`削除 ${r.del} 小節`,r.partAdd&&`パートの追加 ${r.partAdd}`,r.partDel&&`パートの削除 ${r.partDel}`,...r.set].filter(Boolean).join("・");
  toast(`${n}「${nm}」の変更を反映しました（${T||"違いなし"}）`+(r.over?`。${r.over} 小節は、ここで直した音も ${n} の内容になりました`:"")+(r.miss?`。${r.miss} 小節は、ここで消したか拍子を変えたため、そのままにしました`:"")+(r.lost?`。歌詞や記号 ${r.lost} 個は、付ける音がなくなったため外れました`:"")+(r.kept.length?`。ここで変えた${r.kept.join("と")}は、そのままにしました`:"")+(r.old?`。途中のテンポと拍子も入れるには、${n} から新しい楽譜として送ってください`:mapNote(n,now,r.off)));
  return storeNow()}
/* 途中のテンポと拍子で、そのままにはできなかったこと */
function mapNote(n,now,off){return(off?`。小節の途中で変わるテンポ ${off} 個は、近い小節の頭に置きました`:"")+(now.info.sig?"。範囲が小節の途中から始まるため、途中の拍子の変更は入っていません":"")}
/* 起動画面に、まだ受け取っていないものを出す */
async function drawInbox(){const B=$("#hInbox"),L=Link?await Link.inbox().catch(()=>[]):[],N=new Map(L.length?(await DB.list().catch(()=>[])).map(r=>[r.id,r.name||"無題"]):[]);B.hidden=!L.length;
  B.replaceChildren(...(L.length?[el("p",null,`ほかのアプリから届いた曲が ${L.length} 件あります。`),...L.map(x=>{const up=x.kind==="update",has=N.has(x.project);return el("p",{style:"display:flex;gap:6px 20px;flex-wrap:wrap;align-items:baseline;margin:0;padding:8px 0;border-bottom:1px solid var(--line)"},el("span",{style:"margin-right:auto"},`${Link.NAMES[x.from.app]||""}「${x.from.docName}」${up?has?`：「${N.get(x.project)}」を開くと、変更が反映されます`:"（反映先の楽譜がありません）":""}`),
    up?null:link("楽譜にする",()=>Link.take(x.id)),link("受け取らない",async()=>{await Link.discard(x.id);drawInbox()},"del"))})]:[]))}
relabel();drawRecent();
/* Melodix に渡すと失われるものを、送る前に知らせる */
function songNote(){const o=scoreToSong(E.S),I=o.info;return["強弱と奏法は音の強さと長さに、反復は演奏の順に展開して渡します。歌詞・コードネーム・記号は渡りません。"+(E.S.parts.some(isDrum)?"ドラム譜は、ドラムのトラックになります。":""),
  I.tempo?"途中の速さの変化とフェルマータは、「楽譜どおりの速さ」では Melodix のテンポの変化として渡します。「一定の速さ」では、曲の頭の速さのままにします。":"",
  I.was?`Melodix の拍子は選べる種類が決まっているため、${o.sig.join("/")} にします。`:"",scoreToSong(E.S,{tempo:"map"}).info.sig?"途中に Melodix で表せない拍子があるため、そこから後ろは小節の区切りがずれます。":""].filter(Boolean)}
const linkPages=(part,concert=E.concert)=>layoutScore(E.S,{parts:part==null?null:[part],concert}).pages;
/* 楽譜動画の選び方（55-film.js の filmOpts と合わせる）。when は、出すとき */
function filmFields(last,to,when){const ly=lyricPart(E.S)>=0,no=ly?"":"歌詞がありません",f=(k,label,list,v)=>({k,label,list,v:last[k]??v,when});
  return[f("what","内容",[["both","譜面と歌詞",no],["score","譜面"],["lyric","歌詞",no]],"both"),f("size","画面",[["wide","横 16:9"],["tall","縦 9:16"],["square","正方形"]],"wide"),{...f("big","譜面の大きさ",[["s","小さい"],["m","標準"],["l","大きい"]],"m"),when:o=>when(o)&&o.what!=="lyric"},
    f("look","色",[["paper","白地に黒"],["dark","黒地に白"],...(to==="moviedit"?[["clear","透明に黒"],["light","透明に白"]]:[])],"paper"),f("sound","演奏の音",[[true,"入れる"],[false,"入れない"]],true)]}
const isFilm=o=>o.make==="film",noNotes=()=>perform(E.S).notes.length?"":"先に音符を入れてください";
Link?.init({app:"scorenoter",slot:"#bExport",toast,
  current:()=>E.S?{doc:E.id,name:E.S.title||"無題",solo:true}:null,
  canTake:it=>!!E.S&&!!it.score&&it.kind==="update"&&it.project===E.id&&!drag&&!$("dialog[open]"),
  receive:receiveSong,changed(){if(!E.S)drawInbox()},
  score:to=>to==="melodix",scene:to=>to==="moxion",
  note:(to,o)=>to==="melodix"?songNote():to==="moxion"?["譜面は画面ごとの画像、今の音の位置を示す線と歌詞の各行は、時刻の付いたレイヤーになります。直して戻すと、変わったところだけを反映します。"]:o&&isFilm(o)?["譜面を画面の大きさに組み直し、今の音の位置に線を出します。曲の長さの動画を作るので、時間がかかります。"]:[],
  check(to){if(PL.on)stopPlay();closeInline(true);return to==="melodix"||to==="moxion"?noNotes():""},
  save:storeNow,
  async open(it){if(E.S&&E.id===it.doc)return true;const d=await DB.get(it.doc);if(!d)return false;if(E.S)await goHome();openScore(checkScore(d.S),it.doc);return true},
  options(last,to){if(to==="melodix")return scoreToSong(E.S).info.tempo?[{k:"tempo",label:"途中のテンポ",v:last.tempo==="beat"?"beat":"map",list:[["map","楽譜どおりの速さ"],["beat","一定の速さ"]]}]:[];
    const part=E.S.parts.length>1?[{k:"part",label:"パート",v:E.part,when:o=>to!=="moxion"&&!isFilm(o)||o.what!=="lyric",list:[[null,"総譜"],...E.S.parts.map((p,i)=>[i,p.name])]}]:[];if(to==="moxion"){const F=filmFields(last,to,()=>true);return[F[0],...part,...F.slice(1)]}
    const n=linkPages(E.part).length,page=o=>!isFilm(o);return[{k:"make",label:"渡すもの",v:last.make||"page",list:[["page","ページの画像"],["film","楽譜動画",noNotes()]]},...(n>1?[{k:"page",label:"ページ",v:0,when:page,list:Array.from({length:n},(_,i)=>[i,`${i+1} ページ`])}]:[]),...part,{k:"clear",label:"地",v:last.clear??false,when:page,list:[[false,"白"],[true,"透明"]]},...filmFields(last,to,isFilm)]},
  async render(q,job){if(q.to==="melodix"){job.tick(.5);const score=scoreToSong(E.S,{tempo:q.opts.tempo||"map"});if(!score.parts.some(p=>p.notes.length))throw Link.fail("音符がありません");return{score}}
    /* 直して戻すときも同じ譜面になるように、実音か移調譜かと、パートの ID を覚えておく */q.opts.concert??=E.concert;const part=partOf(E.S,q.opts),{page=0,clear}=q.opts;if(part!=null)q.opts.pid=E.S.parts[part].id;
    if(q.to==="moxion"||isFilm(q.opts)){if(noNotes())throw Link.fail("音符がありません");job.tick(.02);await new Promise(r=>setTimeout(r,30));return(q.to==="moxion"?filmScene:filmVideo)(E.S,q.opts,q.to==="moxion"?E.S.title||"無題":fileName(E.S.title),job)}
    job.tick(.2);await new Promise(r=>setTimeout(r,30));const L=linkPages(part,!!q.opts.concert),i=clamp(Math.round(+page)||0,0,L.length-1),blob=await pagePNG(L[i],fam(),300,clear!==true);return{blob,name:fileName(E.S.title)+(L.length>1?"-"+String(i+1).padStart(2,"0"):"")+".png"}}});
if(Link){/* 書き込み中などで受け取れなかったものは、この画面に戻ったときに受け取る */addEventListener("focus",()=>Link.drain());
  const u=new URL(location.href),id=u.searchParams.get("project");if(id){u.searchParams.delete("project");history.replaceState(history.state,"",u);DB.get(id).then(d=>{if(d&&!E.S)openScore(checkScore(d.S),id)}).catch(e=>console.error(e))}}
