/* 設定パネル。形（どの部品があるか）が変わったときだけ作り直し、値だけなら入れ替える */
import {S,on,commit,live,change,read,write,target,setScope,presetsOf,presetSettings,currentPreset,savePresets,saveLayout,emit,resultOf} from "./store.js";
import {$,el,icon,slider,number,select,chips,toggle,dialog} from "./ui.js";
import {DEF,KINDS,OUT,IMAGE_OUT,VIDEO_OUT,AUDIO_OUT,LOSSLESS_AUDIO,CONTAINER,CODEC,bytes,clock,videoPlan} from "./formats.js";

const fmt=l=>l.map(f=>[f,OUT[f].label]);
const RATES=[320,256,192,160,128,96,64].map(v=>[v,v+" kbps"]),HZ=[[0,"そのまま"],[48000,"48000 Hz"],[44100,"44100 Hz"],[22050,"22050 Hz"]],CH=[[0,"そのまま"],[2,"ステレオ"],[1,"モノラル"]];
/* それぞれの部品：t 種類、k 設定の道筋 */
function audioRows(s,f,p){
  const r=[];
  if(!LOSSLESS_AUDIO.includes(f))r.push({t:"select",k:p+"bitrate",label:"ビットレート",opts:RATES});else r.push({t:"hint",text:"可逆なので、音は変わりません。"});
  if(f!=="ogg")r.push({t:"select",k:p+"rate",label:"サンプリング周波数",opts:HZ});
  r.push({t:"sub",text:"チャンネル"},{t:"chips",k:p+"ch",label:"チャンネル",opts:CH});return r;
}
function sections(t){
  const{kind,s}=t,f=s.format;
  if(kind==="image"){
    const q=[];
    if(f==="webp")q.push({t:"toggle",k:"lossless",opts:["可逆","画質を落とさずに圧縮する"]});
    if(f in s.q&&!(f==="webp"&&s.lossless))q.push({t:"slider",k:"q."+f,label:"品質",min:1,max:100});
    if(f==="png")q.push({t:"select",k:"pngColors",label:"色数",opts:[[0,"減らさない（可逆）"],[256,"256 色"],[128,"128 色"],[64,"64 色"],[32,"32 色"]]});
    if(f==="gif")q.push({t:"slider",k:"gifColors",label:"色数",min:2,max:256});
    if(f==="jpeg"||f==="bmp")q.push({t:"sub",text:"透明なところの色"},{t:"chips",k:"bg",label:"透明なところの色",opts:[["#ffffff","白"],["#000000","黒"]]});
    if(f==="tiff"||f==="bmp")q.push({t:"hint",text:"画質は変わりません。"});
    const z=[{t:"chips",k:"size",label:"大きさ",opts:[["keep","そのまま"],["scale","割合"],["long","長辺"],["box","幅と高さ"]]}];
    if(s.size==="scale")z.push({t:"slider",k:"scale",label:"割合（%）",min:1,max:200});
    if(s.size==="long")z.push({t:"num",items:[{k:"long",label:"長辺",unit:"px"}]});
    if(s.size==="box"){z.push({t:"num",items:[{k:"w",label:"幅",unit:"px",empty:true,ph:"自動"},{k:"h",label:"高さ",unit:"px",empty:true,ph:"自動"}]});if(s.w&&s.h)z.push({t:"chips",k:"fit",label:"合わせ方",opts:[["contain","収める"],["cover","埋める"],["fill","引き伸ばす"]]})}
    if(s.size==="long"||s.size==="box")z.push({t:"toggle",k:"noUp",opts:["元より拡大しない","小さい画像はそのままの大きさにする"]});
    return[["format","形式","Format",[{t:"chips",k:"format",label:"形式",opts:fmt(IMAGE_OUT)}],true],["quality","画質","Quality",q,true],["size","大きさ","Size",z,true]];
  }
  if(kind==="audio")return[["format","形式","Format",[{t:"chips",k:"format",label:"形式",opts:fmt(AUDIO_OUT)}],true],["quality","音質","Quality",audioRows(s,f,""),true]];
  const list=t.items.length?t.items:S.items.filter(i=>i.kind==="video"),silent=list.length>0&&list.every(i=>i.info&&i.info.duration&&!i.info.acodec),gifIn=list.length>0&&list.every(i=>i.type==="gif");
  const form=[{t:"chips",k:"format",label:"形式",opts:fmt(VIDEO_OUT)},{t:"sub",text:"音声だけを取り出す"},{t:"chips",k:"format",label:"音声だけを取り出す",opts:AUDIO_OUT.map(a=>[a,OUT[a].label,{off:silent,title:silent?"音声が入っていません":null}])}];
  if(AUDIO_OUT.includes(f))return[["format","形式","Format",form,true],["quality","音質","Quality",audioRows(s.a,f,"a."),true]];
  if(f==="gif")return[["format","形式","Format",form,true],["size","GIF の設定","GIF",[{t:"num",items:[{k:"gif.w",label:"幅",unit:"px",min:16,max:1920},{k:"gif.fps",label:"FPS",min:1,max:50}]},{t:"slider",k:"gif.colors",label:"色数",min:4,max:256},{t:"toggle",k:"gif.loop",opts:["くり返す","終わったら最初から再生する"]}],true]];
  const cv=S.caps&&S.caps.video,codecs=CONTAINER[f].map(c=>{const no=cv&&!cv[c];return[c,CODEC[c]+(no?c==="av1"?"（このブラウザでは使えません）":"（時間がかかります）":""),{off:no&&c==="av1"}]});
  form.push({t:"select",k:"codec."+f,label:"コーデック",opts:codecs});
  const q=[{t:"chips",k:"quality",label:"画質",opts:[["keep","そのまま",{title:"できるかぎり再圧縮しない"}],["high","高"],["std","標準"],["low","低"],["custom","指定"]]}];
  if(s.quality==="custom")q.push({t:"num",items:[{k:"vbr",label:"映像",unit:"kbps",min:50,max:200000}]});if(s.quality==="keep")q.push({t:"hint",text:"入れ物だけを替えます。替えられないときは、高い画質で変換します。"});
  const out=[["format","形式","Format",form,true],["quality","画質","Quality",q,true],["size","大きさと FPS","Size",[{t:"grid",rows:[{t:"select",k:"res",label:"解像度（短辺）",opts:[[0,"そのまま"],...[2160,1440,1080,720,480,360,240].map(v=>[v,v+"p"])]},{t:"select",k:"fps",label:"FPS",opts:[[0,"そのまま"],...[60,30,24,15,10].map(v=>[v,""+v])]}]}],false]];
  if(!gifIn){const a=[{t:"toggle",k:"mute",opts:["ミュート","音声を入れない"]}];if(!s.mute&&s.quality!=="keep")a.push({t:"select",k:"abr",label:"ビットレート",opts:RATES});out.push(["audio","音声","Audio",a,false])}
  return out;
}
function info(t){
  if(t.items.length!==1)return null;const it=t.items[0],i=it.info||{},r=resultOf(it),kv=[["ファイル名",it.name],["形式",it.label],["サイズ",bytes(it.size)]];
  if(i.w)kv.push(["大きさ",`${i.w} × ${i.h} px`]);if(i.duration)kv.push(["長さ",clock(i.duration),1]);
  if(i.vcodec)kv.push(["映像",i.vcodec==="gif"?`GIF・${i.frames} コマ`:`${CODEC[i.vcodec]||i.vcodec}・${Math.round(i.fps*100)/100} fps`]);
  if(i.acodec)kv.push(["音声",`${i.acodec.toUpperCase()}・${i.rate} Hz・${i.ch} ch`]);
  if(r)kv.push(["変換後",bytes(r.blob.size)+(r.w?`・${r.w} × ${r.h} px`:"")]);
  else if(it.kind==="video"&&i.w&&!AUDIO_OUT.includes(t.s.format)&&t.s.format!=="gif"&&it.info.fps){const p=videoPlan({...t.s,codec:t.s.codec[t.s.format]},i);kv.push(["変換後",`${p.w} × ${p.h} px`+(p.copy?"・再圧縮なし":"")])}
  return{kv,gif:it.type==="gif"&&it.first?it:null};
}

let sig="",syncs=[];
const set=(k,v)=>commit(()=>change(s=>write(s,k,v))),slide=(k,v)=>live(()=>change(s=>write(s,k,v)));
function row(r,def){
  const bind=c=>{syncs.push(s=>c.sync(read(s,r.k)));return c.el};
  if(r.t==="chips")return bind(chips(r,v=>set(r.k,v)));if(r.t==="toggle")return bind(toggle(r,v=>set(r.k,v)));if(r.t==="select")return bind(select(r,v=>set(r.k,v)));
  if(r.t==="slider")return bind(slider({...r,def:read(def,r.k)},v=>slide(r.k,v),v=>set(r.k,v)));
  if(r.t==="num")return el("div",{class:"g2"},...r.items.map(i=>{const c=number(i,v=>slide(i.k,v),v=>set(i.k,v));syncs.push(s=>c.sync(read(s,i.k)));return c.el}));
  if(r.t==="grid")return el("div",{class:"g2"},...r.rows.map(x=>row(x,def)));
  if(r.t==="sub")return el("p",{class:"sub"},r.text);return el("p",{class:"hint"},r.text);
}
const keysOf=rows=>rows.flatMap(r=>r.k?[r.k]:r.items?r.items.map(i=>i.k):r.rows?keysOf(r.rows):[]);
function section([id,ja,en,rows,open],def,kind){
  const key=kind+"."+id,o=S.layout.open[key]??open,b=el("button",{class:"grp",type:"button","aria-expanded":String(o),"aria-controls":"pn-"+id,"data-k":"grp-"+id},el("span",{},ja),el("i",{class:"dot","aria-hidden":"true"}),el("small",{},en),el("i",{class:"ic","aria-hidden":"true"})),
    a=el("div",{class:"acc"+(o?" open":"")},el("h3",{},b),el("div",{class:"pn",id:"pn-"+id},el("div",{},el("div",{class:"inner"},...rows))));
  b.addEventListener("click",()=>{const v=b.getAttribute("aria-expanded")!=="true";b.setAttribute("aria-expanded",v);a.classList.toggle("open",v);S.layout.open={...S.layout.open,[key]:v};saveLayout()});return a;
}
async function register(t){
  const i=el("input",{class:"in",maxlength:40,spellcheck:"false",value:OUT[t.s.format].label+" の設定"});
  if(!await dialog({title:"プリセットに登録",body:el("label",{class:"field"},el("span",{},"名前"),i),ok:"登録する",focus:i}))return;
  const name=i.value.trim()||"名前なし";S.presets=[...S.presets,{id:"u"+Date.now().toString(36),kind:t.kind,name,s:structuredClone(t.s)}];savePresets();sig="";emit();
}
async function forget(p){
  if(!await dialog({title:"プリセットを削除",danger:true,ok:"削除する",body:el("p",{},`「${p.name}」を削除します。この操作は元に戻せません。今の設定とファイルは変わりません。`)}))return;
  S.presets=S.presets.filter(x=>x!==p);savePresets();sig="";emit();
}
function render(){
  const body=$("#setBody"),t=target(),def=DEF[t.kind],secs=sections(t),inf=info(t),cur=currentPreset(t),mine=cur&&S.presets.includes(cur),n=t.items.length;
  for(const k of Object.keys(KINDS)){const b=$(`#setTabs [data-tab=${k}]`);b.setAttribute("aria-selected",k===t.kind)}
  const now=JSON.stringify([t.kind,secs,inf&&inf.kv,inf&&inf.gif&&inf.gif.id,n,cur&&cur.id,S.presets.length]);
  if(now!==sig){
    const f=document.activeElement&&body.contains(document.activeElement)?document.activeElement.dataset.k:null,top=body.scrollTop;sig=now;syncs=[];body.textContent="";
    const head=el("div",{class:"sethead"});
    if(n){const c=chips({k:"scope",label:"適用先",opts:[[false,`すべての${KINDS[t.kind]}`],[true,n>1?`選んだ ${n} 件だけ`:"選んだファイルだけ"]]},v=>{if(v!==(target().scope==="own"))setScope(v)});syncs.push(()=>c.sync(target().scope==="own"));head.append(el("p",{class:"sub"},"適用先"),c.el)}
    const p=select({k:"preset",label:"プリセット",opts:[...(cur?[]:[["","（選んでいません）"]]),...presetsOf(t.kind).map(x=>[x.id,x.name])]},id=>{const x=presetsOf(t.kind).find(q=>q.id===id);if(x)commit(()=>change(()=>presetSettings(x)))});p.sync(cur?cur.id:"");
    const add=el("button",{class:"link",type:"button","data-k":"padd",disabled:!!cur},"登録…"),rm=mine&&el("button",{class:"link del",type:"button","data-k":"prm"},"削除");add.addEventListener("click",()=>register(target()));if(rm)rm.addEventListener("click",()=>forget(cur));
    const back=el("button",{class:"link",type:"button","data-k":"reset"},"リセット");back.addEventListener("click",()=>commit(()=>change(()=>structuredClone(DEF[target().kind]))));syncs.push(s=>{back.disabled=JSON.stringify(s)===JSON.stringify(def)});
    head.append(p.el,el("div",{class:"setlinks"},add,rm,back));
    const accs=el("div",{class:"accs"});
    for(const x of secs){const rows=x[3].map(r=>row(r,def)),a=section([x[0],x[1],x[2],rows,x[4]],def,t.kind),ks=keysOf(x[3]);syncs.push(s=>a.classList.toggle("mod",ks.some(k=>read(s,k)!==read(def,k))));accs.append(a)}
    if(inf){const dl=el("dl",{class:"kv"});for(const[k,v,m]of inf.kv)dl.append(el("dt",{},k),el("dd",{class:m?"mono":null},v));const rows=[dl];
      if(inf.gif){const still=inf.gif.kind==="image",b=el("button",{class:"link",type:"button","data-k":"still"},still?"動画として変換":"1 枚目だけを画像として変換");
        b.addEventListener("click",()=>{const it=inf.gif;commit(()=>{it.kind=still?"video":"image";it.own=null;S.tab=it.kind});it.info=null;emit()});rows.push(el("div",{class:"setlinks"},b))}
      accs.append(section(["info","ファイルの情報","File",rows,false],def,t.kind))}
    body.append(head,accs);
    if(f){const e=body.querySelector(`[data-k="${CSS.escape(f)}"]`);if(e)e.focus({preventScroll:true})}
  }
  syncs.forEach(x=>x(t.s));if(body.dataset.kind!==t.kind){body.dataset.kind=t.kind;body.scrollTop=0}
}
$("#setTabs").addEventListener("click",e=>{const b=e.target.closest("[data-tab]");if(b){S.tab=b.dataset.tab;emit()}});
on(render);
