/* 起動：ファイルの受け取り、主ボタン、メニュー、キー */
import {S,on,emit,commit,undo,redo,canUndo,canRedo,status,resultOf,selected,saveLayout,change,target} from "./store.js";
import {$,$$,el,applyTheme,toast,menuBar,openMenu,closeMenu,dialog,typing,keyName,splitter,MAC} from "./ui.js";
import {detect,extOf,merge,DEF,ACCEPT,OUT,baseName,uniqueNames,bytes,percent,clamp,clock} from "./formats.js";
import {caps,estimates,convertAll,stopAll,abort} from "./engine.js";
import {actions,pick,step,remove,expected} from "./queue.js";
import {isImage,isMedia,zoomBy,fitView,actual,moveCut,setSpace,play} from "./preview.js";
import "./settings.js";
import {ROUTES} from "./routes.js";

/* ---------- 画面の切り替え ---------- */
const home=$("#home"),app=$("#app"),NAME="QuickShift",title0=document.title;
function show(edit){home.hidden=edit;app.hidden=!edit;if(edit){document.title=NAME;emit()}else{document.title=title0;scrollTo(0,0)}}
const editing=()=>!app.hidden;

/* ---------- 読み込む ---------- */
let seq=0;
export async function add(files){
  files=[...files].filter(f=>f&&f.size>=0);if(!files.length)return;
  const found=await Promise.all(files.map(f=>detect(f).catch(()=>null))),ok=[],bad=[];
  files.forEach((f,i)=>{const d=found[i];if(!d){bad.push(f);return}ok.push({id:++seq,file:f,name:f.name||"貼り付けた画像.png",size:f.size,...d,first:d.type==="gif"&&d.kind==="video",own:null,info:null,est:null,results:new Map,run:null,error:null})});
  if(ok.length){commit(()=>{S.items=[...S.items,...ok]});if(!S.sel.size)pick(ok[0].id);if(!editing())show(true)}
  if(bad.length){const e=[...new Set(bad.map(f=>extOf(f.name)?"."+extOf(f.name):"拡張子なし"))].slice(0,4).join("・");toast(`${bad.length} 件は読み込めない形式です（${e}）`,true)}
}
const input=$("#file");input.accept=ACCEPT;input.addEventListener("change",()=>{add(input.files);input.value=""});
const choose=()=>input.click();$$("[data-open]").forEach(b=>b.addEventListener("click",choose));

/* 引いてきたら全体で受け取る。フォルダーは中まで見る */
const over=$("#dropov");let hide=0;const hasFiles=e=>e.dataTransfer&&[...e.dataTransfer.types].includes("Files");
addEventListener("dragover",e=>{if(!hasFiles(e))return;e.preventDefault();e.dataTransfer.dropEffect="copy";if(editing())over.hidden=false;else $("#drop").classList.add("over");clearTimeout(hide);hide=setTimeout(leave,160)});
function leave(){over.hidden=true;$("#drop").classList.remove("over")}
addEventListener("drop",async e=>{if(!hasFiles(e))return;e.preventDefault();clearTimeout(hide);leave();
  const en=[...e.dataTransfer.items].map(i=>i.webkitGetAsEntry&&i.webkitGetAsEntry()),plain=[...e.dataTransfer.files];
  if(!en.some(x=>x&&x.isDirectory)){add(plain);return}
  const out=[],walk=async x=>{if(x.isFile)out.push(await new Promise((a,b)=>x.file(a,b)));else{const r=x.createReader();for(;;){const l=await new Promise((a,b)=>r.readEntries(a,b));if(!l.length)break;for(const y of l)if(!y.name.startsWith("."))await walk(y)}}};
  try{for(const x of en)if(x)await walk(x)}catch{toast("フォルダーを読み込めませんでした",true)}
  if(out.length)add(out);else toast("フォルダーにファイルがありません")});
addEventListener("paste",e=>{if(typing(e.target)||document.querySelector("dialog[open]"))return;const f=[...e.clipboardData.files];if(f.length){e.preventDefault();add(f.map((x,i)=>x.name&&x.name!=="image.png"?x:new File([x],`貼り付けた画像${f.length>1?" "+(i+1):""}.png`,{type:x.type})))}});

/* ---------- 変換する・止める・書き出す ---------- */
const waiting=()=>S.items.filter(i=>["wait","queued","running"].includes(status(i))||status(i)==="error"&&i.error.key!=="*"),done=()=>S.items.filter(resultOf),running=()=>!!S.batch;
async function run(items){
  if(!items.length){toast("先にファイルを読み込んでください");return}
  const r=await convertAll(items);if(!r)return;
  if(r.failed)toast(`${r.done} 件を変換しました（${r.failed} 件は失敗）`,!r.done);else if(r.done)toast(`${r.done} 件を変換しました`);
}
const stamp=()=>{const d=new Date,p=v=>String(v).padStart(2,"0");return`${d.getFullYear()}${p(d.getMonth()+1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}`};
function download(blob,name){const u=URL.createObjectURL(blob),a=el("a",{href:u,download:name});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000)}
async function saveOut(items){
  const list=items.map(i=>[i,resultOf(i)]).filter(x=>x[1]);if(!list.length){toast("先にファイルを変換してください");return}
  const names=uniqueNames(list.map(([i,r])=>baseName(i.name)+"."+OUT[r.format].ext));
  try{
    if(list.length===1)download(list[0][1].blob,names[0]);
    else{const{downloadZip}=await import("../vendor/zip.js");download(await downloadZip(list.map(([i,r],n)=>({name:names[n],input:r.blob,lastModified:new Date}))).blob(),`QuickShift_${stamp()}.zip`)}
    list.forEach(x=>x[1].saved=true);emit();
  }catch(e){console.warn(e);toast("書き出せませんでした（メモリが足りない可能性があります）",true)}
}
Object.assign(actions,{save:saveOut,convert:run,abort,menu:(x,y)=>{const s=selected(),any=s.some(resultOf),own=s.some(i=>i.own);openMenu([
  ["変換する","",()=>run(s),{off:!s.some(i=>status(i)!=="done")}],["書き出す","",()=>saveOut(s),{off:!any}],"-",
  [s.length>1?`選んだ ${s.length} 件だけの設定`:"このファイルだけの設定","",()=>commit(()=>{for(const i of s)i.own=own?null:structuredClone(i.own||S.settings[i.kind])}),{on:own}],"-",["外す","Delete",()=>remove(s)]],x,y)}});
$("#convert").addEventListener("click",()=>run(waiting()));$("#stop").addEventListener("click",()=>stopAll());$("#export").addEventListener("click",()=>saveOut(S.items));$("#removeAll").addEventListener("click",()=>remove([...S.items]));

on(()=>{
  if(!editing())return;
  const w=waiting().length,d=done().length,r=running(),c=$("#convert"),x=$("#export");
  c.hidden=r||(!w&&d>0);c.disabled=!w;$("#stop").hidden=!r;x.disabled=!d;x.classList.toggle("pri",!r&&!w&&d>0);
  let a=0,b=0,all=true,ex=true;for(const i of S.items){const q=resultOf(i),v=q?q.blob.size:expected(i);if(!q)ex=false;if(v==null){if(status(i)!=="error")all=false}else{a+=i.size;b+=v}}
  $("#count").textContent=S.items.length?`${S.items.length} 件`+(S.sel.size>1?`（${S.sel.size} 件を選択）`:""):"";$("#sum").textContent=a?`${bytes(a)} → ${ex?"":"約 "}${bytes(b)}（${percent(a,b)}）`+(all?"":" ほか計算中"):"";
  let t="";if(r){const l=[...S.batch.items].filter(i=>S.items.includes(i)),p=l.reduce((n,i)=>n+(i.run&&!i.run.preview?i.run.p:1),0)/(l.length||1),s=(performance.now()-S.batch.t0)/1000;t=`変換中 ${Math.floor(p*100)}%`+(s>4&&p>.03?`・残り 約 ${clock(s/p-s+1)}`:"");$("#total i").style.width=p*100+"%"}
  $("#prog").textContent=t;$("#total").hidden=!r;
  app.classList.toggle("no-panel",!S.layout.showPanel);app.classList.toggle("no-queue",!S.layout.showQueue);$("#back").hidden=!S.items.length;
  estimates();
});
$("#back").addEventListener("click",()=>show(true));$("#brand").addEventListener("click",()=>show(false));

/* ---------- 並び ---------- */
const lay=()=>{app.style.setProperty("--panel-w",S.layout.panel+"px");app.style.setProperty("--queue-h",S.layout.queue+"px")};lay();
splitter($("#splitX"),"x",()=>S.layout.panel,v=>{S.layout.panel=clamp(v,240,520);lay()},saveLayout);
splitter($("#splitY"),"y",()=>$("#queue").offsetHeight,v=>{S.layout.queue=clamp(v,140,Math.round(innerHeight*.6));lay()},saveLayout);
const narrow=matchMedia("(max-width:1023px)"),drawer=v=>{app.classList.toggle("drawer",v);$("#panelBtn").setAttribute("aria-expanded",v)};
$("#panelBtn").addEventListener("click",()=>drawer(!app.classList.contains("drawer")));$("#scrim").addEventListener("click",()=>drawer(false));narrow.addEventListener("change",()=>drawer(false));
const flip=k=>{S.layout[k]=!S.layout[k];saveLayout();emit()};
$("#zoomOut").addEventListener("click",()=>zoomBy(1/1.25));$("#zoomIn").addEventListener("click",()=>zoomBy(1.25));

/* ---------- メニュー ---------- */
const KEYS=[["読み込む","Ctrl+O"],["貼り付け（画像）","Ctrl+V"],["変換する","Ctrl+Enter"],["書き出す","Ctrl+E"],["取り消し／やり直し","Ctrl+Z ／ Ctrl+Shift+Z"],["すべてを選択","Ctrl+A"],["選んだものを外す","Delete"],["前後のファイル","↑↓"],["比較の境目を動かす","←→ ／ Shift+←→"],["全体を表示／100%","Ctrl+0 ／ Ctrl+1"],["拡大・縮小","Ctrl+ホイール ／ つまむ"],["表示を動かす","Space+ドラッグ"],["再生と停止（動画・音声）","Space"],["やめる・閉じる","Esc"],["ショートカット一覧","?"]];
const keyRows=()=>el("tbody",{},...KEYS.map(([a,b])=>el("tr",{},el("td",{},a),el("td",{},keyName(b)))));$("#keys").append(keyRows());
const help=()=>dialog({title:"ショートカット一覧",body:el("table",{class:"kt"},keyRows()),cancel:"閉じる"});
menuBar({
  file:()=>[["読み込む…","Ctrl+O",choose],"-",["変換する","Ctrl+Enter",()=>run(waiting()),{off:running()||!waiting().length}],["選んだものだけ変換する","",()=>run(selected()),{off:!selected().some(i=>status(i)!=="done")}],["止める","",stopAll,{off:!running()}],"-",["書き出す","Ctrl+E",()=>saveOut(S.items),{off:!done().length}],["選んだものだけ書き出す","",()=>saveOut(selected()),{off:!selected().some(resultOf)}],"-",["起動画面に戻る","",()=>show(false)]],
  edit:()=>[["取り消し","Ctrl+Z",undo,{off:!canUndo()}],["やり直し","Ctrl+Shift+Z",redo,{off:!canRedo()}],"-",["すべてを選択","Ctrl+A",all,{off:!S.items.length}],["外す","Delete",()=>remove(selected()),{off:!S.sel.size}],["すべて外す","",()=>remove([...S.items]),{off:!S.items.length}],"-",["設定をリセット","",()=>commit(()=>change(()=>structuredClone(DEF[target().kind])))]],
  view:()=>[["全体を表示","Ctrl+0",fitView,{off:!isImage()}],["100%","Ctrl+1",actual,{off:!isImage()}],"-",["設定パネル","",()=>narrow.matches?drawer(!app.classList.contains("drawer")):flip("showPanel"),{on:narrow.matches?app.classList.contains("drawer"):S.layout.showPanel}],["変換キュー","",()=>flip("showQueue"),{on:S.layout.showQueue}]],
  help:()=>[["ショートカット一覧","?",help]]
});
const all=()=>{S.sel=new Set(S.items.map(i=>i.id));emit()};

/* ---------- キー ---------- */
addEventListener("keydown",e=>{
  if(e.isComposing||e.defaultPrevented||document.querySelector("dialog[open]"))return;const c=MAC?e.metaKey:e.ctrlKey,k=e.key.toLowerCase(),stop=f=>{e.preventDefault();f()};
  if(c&&k==="o")return stop(choose);
  if(!editing()){if(e.key==="?"&&!typing(e.target))stop(help);return}
  if(c&&k==="enter"){if(document.activeElement&&typing(document.activeElement))document.activeElement.blur();return stop(()=>{if(!running())run(waiting())})}
  if(c&&k==="e")return stop(()=>saveOut(S.items));
  if(c&&k==="0")return stop(fitView);if(c&&k==="1")return stop(actual);
  if(typing(e.target))return;
  if(c&&(k==="z"&&e.shiftKey||k==="y"))return stop(redo);if(c&&k==="z")return stop(undo);if(c&&k==="a")return stop(all);if(c||e.altKey)return;
  if(e.key==="Escape"){if(app.classList.contains("drawer"))drawer(false);return}
  if(e.key==="?")return stop(help);
  const range=e.target.matches&&e.target.matches("input[type=range]");
  if(e.key===" "){if(e.target.closest&&e.target.closest("button,input[type=checkbox]")&&!e.target.closest("#transport"))return;return stop(()=>isMedia()?e.repeat||play():setSpace(true))}
  if(range)return;
  if(e.key==="ArrowDown"||e.key==="ArrowUp")return stop(()=>step(e.key==="ArrowDown"?1:-1,e.shiftKey));
  if((e.key==="ArrowLeft"||e.key==="ArrowRight")&&isImage())return stop(()=>moveCut((e.key==="ArrowLeft"?-1:1)*(e.shiftKey?.1:.02)));
  if(e.key==="Delete"||e.key==="Backspace")return stop(()=>remove(selected()));
});
addEventListener("keyup",e=>{if(e.key===" ")setSpace(false)});addEventListener("blur",()=>setSpace(false));
/* マウスで押したボタンにフォーカスを残さない（Space で二度押しにならないように） */
app.addEventListener("click",e=>{const b=e.target.closest("button");if(b&&e.detail>0&&!b.matches(".mb,.grp")&&document.activeElement===b)b.blur()});
addEventListener("beforeunload",e=>{if(running()||S.items.some(i=>{const r=resultOf(i);return r&&!r.saved}))e.preventDefault()});

/* ---------- 単機能ページ ---------- */
const route=ROUTES[document.documentElement.dataset.route];
if(route){S.session=true;S.settings={...S.settings,[route.kind]:merge(DEF[route.kind],route.set)};S.tab=route.kind}
applyTheme();show(false);
/* 起動の表示を先に終わらせてから、使えるコーデックを調べる */
(window.requestIdleCallback||setTimeout)(()=>caps());
/* 検証用。ふだんの操作では使わない */
window.quickshift={S,add,run,status,resultOf,undo,redo,commit,change,target,pick,saveOut,stopAll,emit};
