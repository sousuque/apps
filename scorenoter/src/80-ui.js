/* =========================================================
   画面の共通の部品（スタイルガイドの JS をもとにしたもの）
   ========================================================= */
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const isMac=/Mac|iP(hone|ad)/.test(navigator.platform||""),keyTxt=k=>isMac?k.replace(/Ctrl\+/g,"⌘").replace(/Shift\+/g,"⇧").replace(/Alt\+/g,"⌥"):k;
const LS={get(k,d){try{const v=localStorage.getItem("scorenoter."+k);return v==null?d:JSON.parse(v)}catch(e){return d}},set(k,v){try{localStorage.setItem("scorenoter."+k,JSON.stringify(v))}catch(e){}}};
/* 要素を作る。on* は関数、それ以外は属性 */
function el(tag,at,...ch){const e=document.createElement(tag);for(const k in at||{}){const v=at[k];if(v==null||v===false)continue;if(k.startsWith("on"))e.addEventListener(k.slice(2),v);else if(k==="html")e.innerHTML=v;else if(k==="value")e.value=v;else if(v===true)e.setAttribute(k,"");else e.setAttribute(k,v)}
  for(const c of ch.flat(9))if(c!=null&&c!==false)e.append(c);return e}
const ico=n=>el("span",{html:`<svg class="i" aria-hidden="true"><use href="#i-${n}"/></svg>`,style:"display:contents"});
/* 楽譜の記号のアイコン。parts = [[記号,x,y,倍率]]（sp 単位）、box = 見える範囲 */
const gsvg=(parts,box,ex="")=>`<svg class="g" viewBox="${box.join(" ")}" aria-hidden="true">${ex}${parts.map(([g,x,y,k=1])=>`<use href="#g-${g}" transform="translate(${x} ${y}) scale(${k/250})"/>`).join("")}</svg>`;
/* 記号 1 つを枠の中央に置く */
function gico(g,size=5.2,k=1){const G=GLYPHS[g],w=(G[3]-G[1])/250*k,h=(G[4]-G[2])/250*k;return gsvg([[g,-G[1]/250*k-w/2,-G[2]/250*k-h/2,k]],[-size/2,-size/2,size,size])}

/* ---------- テーマ ---------- */
const THEMES=["auto","light","dark"],TNAME={auto:"自動",light:"ライト",dark:"ダーク"};let theme=LS.get("theme","auto");
function applyTheme(t){if(t){theme=t;LS.set("theme",t)}if(theme==="auto")document.documentElement.removeAttribute("data-theme");else document.documentElement.setAttribute("data-theme",theme);
  $$("[data-theme-toggle]").forEach(b=>b.textContent="テーマ："+TNAME[theme]);$("meta[name=theme-color]").content=getComputedStyle(document.documentElement).getPropertyValue("--bg").trim()}
$$("[data-theme-toggle]").forEach(b=>b.addEventListener("click",()=>applyTheme(THEMES[(THEMES.indexOf(theme)+1)%3])));matchMedia("(prefers-color-scheme: dark)").addEventListener("change",()=>applyTheme());applyTheme();

/* ---------- お知らせ ---------- */
function toast(msg,err){const t=el("div",{class:"toast"+(err?" err":"")},msg);$("#toasts").append(t);setTimeout(()=>t.remove(),err?6000:2600)}

/* ---------- メニュー。項目 = [名前, キー, 関数, {off, on, sub}] か "-" ---------- */
let OPEN=null,subT=0;
function fadeOut(m){m.classList.add("out");m.inert=true;setTimeout(()=>m.remove(),180)}
function closeSub(){if(!OPEN||!OPEN.sub)return;fadeOut(OPEN.sub);OPEN.parent.setAttribute("aria-expanded","false");OPEN.sub=OPEN.parent=null}
function closeMenu(){if(!OPEN)return;clearTimeout(subT);closeSub();const{m,btn}=OPEN;OPEN=null;if(btn)btn.setAttribute("aria-expanded","false");fadeOut(m)}
function buildMenu(items){
  const m=el("div",{class:"menu ed",role:"menu"});
  for(const it of items){if(!it)continue;if(it==="-"){m.append(el("div",{class:"msep"}));continue}const[l,k,fn,o={}]=it,b=el("button",{type:"button",class:"mi",role:"on"in o?"menuitemcheckbox":"menuitem","aria-checked":"on"in o?String(!!o.on):null},el("span",null,l));b.disabled=!!o.off;
    if(o.sub){b.subItems=o.sub;b.setAttribute("aria-haspopup","true");b.setAttribute("aria-expanded","false");b.append(el("i",{class:"ar","aria-hidden":"true"}));b.addEventListener("pointerenter",()=>{clearTimeout(subT);subT=setTimeout(()=>openSub(b),80)});b.addEventListener("click",()=>{clearTimeout(subT);openSub(b)})}
    else{if(k)b.append(el("kbd",null,keyTxt(k)));b.addEventListener("click",()=>{closeMenu();fn&&fn()})}m.append(b)}
  return m;
}
function openMenu(items,x,y,btn){closeMenu();const m=buildMenu(items);document.body.append(m);m.style.left=clamp(x,4,innerWidth-m.offsetWidth-4)+"px";m.style.top=clamp(y,4,Math.max(4,innerHeight-m.offsetHeight-4))+"px";
  m.addEventListener("pointerover",e=>{const b=e.target.closest(".mi");if(!b||b.subItems||!OPEN||!OPEN.sub)return;clearTimeout(subT);subT=setTimeout(closeSub,200)});OPEN={m,btn,sub:null,parent:null};if(btn)btn.setAttribute("aria-expanded","true")}
function openSub(b){if(!OPEN||!OPEN.m.contains(b)||OPEN.parent===b)return;closeSub();const s=buildMenu(b.subItems);s.classList.add("submenu");s.addEventListener("pointerenter",()=>clearTimeout(subT));document.body.append(s);
  const r=b.getBoundingClientRect(),p=OPEN.m.getBoundingClientRect(),right=p.right-1+s.offsetWidth<=innerWidth-4;s.classList.toggle("left",!right);s.style.left=Math.max(4,right?p.right-1:p.left-s.offsetWidth+1)+"px";s.style.top=clamp(r.top-7,4,Math.max(4,innerHeight-s.offsetHeight-4))+"px";OPEN.sub=s;OPEN.parent=b;b.setAttribute("aria-expanded","true")}
function menuButton(b,items){const op=()=>{const r=b.getBoundingClientRect();openMenu(items(),r.left,r.bottom+2,b)};b.addEventListener("click",()=>OPEN&&OPEN.btn===b?closeMenu():op());if(b.classList.contains("mb"))b.addEventListener("pointerenter",()=>{if(OPEN&&OPEN.btn&&OPEN.btn!==b&&OPEN.btn.classList.contains("mb"))op()})}
document.addEventListener("pointerdown",e=>{if(OPEN&&!OPEN.m.contains(e.target)&&!(OPEN.sub&&OPEN.sub.contains(e.target))&&!(OPEN.btn&&OPEN.btn.contains(e.target)))closeMenu()},true);
addEventListener("resize",closeMenu);
document.addEventListener("keydown",e=>{if(!OPEN||e.isComposing)return;const A=document.activeElement,inSub=!!(OPEN.sub&&OPEN.sub.contains(A)),L=$$(".mi:not(:disabled)",inSub?OPEN.sub:OPEN.m),i=L.indexOf(A);let hit=true;
  if((e.key==="ArrowRight"||e.key==="Enter"||e.key===" ")&&A&&A.subItems){openSub(A);$(".mi:not(:disabled)",OPEN.sub).focus()}else if((e.key==="ArrowLeft"||e.key==="Escape")&&inSub){const q=OPEN.parent;closeSub();q.focus()}
  else if(e.key==="ArrowDown")(L[i+1]||L[0]).focus();else if(e.key==="ArrowUp")(L[i-1]||L[L.length-1]).focus();else if(e.key==="Escape"){const b=OPEN.btn;closeMenu();if(b)b.focus()}
  else if((e.key==="ArrowRight"||e.key==="ArrowLeft")&&OPEN.btn&&OPEN.btn.classList.contains("mb")){const B=$$(".mb"),j=B.indexOf(OPEN.btn),n=B[mod(j+(e.key==="ArrowRight"?1:-1),B.length)];n.click();const f=$(".mi:not(:disabled)",OPEN.m);f&&f.focus()}
  else if(e.key==="Enter"||e.key===" "){e.stopImmediatePropagation();return}else if(e.key.length>1)hit=false;if(hit){e.preventDefault();e.stopImmediatePropagation()}},true);

/* ---------- ダイアログ。ok が false を返したら閉じない。戻り値は決定したか ---------- */
function dialog({title,small,body,okText="決定",cancel="キャンセル",ok,cls="",danger,onOpen}){
  return new Promise(res=>{const id="dt"+Math.random().toString(36).slice(2),okB=okText?el("button",{class:"btn "+(danger?"warn":"pri"),type:"submit"},okText):null,cB=el("button",{class:"btn",type:"button",onclick:()=>d.close()},cancel);let done=false,busy=false;
    const f=el("form",{method:"dialog",onsubmit:async e=>{e.preventDefault();if(busy||!okB)return;busy=true;okB.disabled=true;const t=okB.textContent;let r;try{r=ok?await ok({text:s=>okB.textContent=s}):true}finally{busy=false;okB.disabled=false;okB.textContent=t}if(r===false)return;done=true;d.close()}},el("h2",{id},title,small?el("small",null,small):null),body,el("div",{class:"acts"},cB,okB));
    const d=el("dialog",{class:cls,"aria-labelledby":id},f);document.body.append(d);d.addEventListener("pointerdown",e=>{d.down=e.target===d});d.addEventListener("click",e=>{if(e.target===d&&d.down&&!busy)d.close()});d.addEventListener("cancel",e=>{if(busy)e.preventDefault()});d.addEventListener("close",()=>{d.remove();res(done)});
    d.addEventListener("keydown",e=>e.stopPropagation());d.showModal();if(danger)cB.focus();else{const i=$("[data-focus]",d);if(i){i.focus();i.select&&i.select()}}onOpen&&onOpen(d)});
}
const confirmDlg=(title,text,okText)=>dialog({title,body:el("p",null,text),okText,danger:true,cls:"confirm"});
const field=(label,...c)=>el("div",{class:"field"},el("span",null,label),c);
const inp=(v,at={})=>el("input",{class:"in",value:v==null?"":v,spellcheck:"false",autocomplete:"off",...at});

/* ---------- 設定の部品 ---------- */
/* どれか 1 つを選ぶチップ。list = [[値, 名前]] */
function chips(list,cur,fn,cls=""){const box=el("div",{class:"chips "+cls});for(const[v,l,t]of list)box.append(el("button",{class:"chip",type:"button","aria-pressed":String(v===cur),title:t||null,onclick:e=>{$$(".chip",box).forEach(b=>b.setAttribute("aria-pressed",String(b===e.currentTarget)));box.value=v;fn&&fn(v)}},l));box.value=cur;return box}
const tgl=(label,on,fn,title)=>el("button",{class:"chip",type:"button","aria-pressed":String(!!on),title:title||null,onclick:e=>{const v=e.currentTarget.getAttribute("aria-pressed")!=="true";e.currentTarget.setAttribute("aria-pressed",String(v));fn(v)}},label);
const sel=(list,cur,fn,cls="sel")=>{const s=el("select",{class:cls,onchange:e=>fn&&fn(e.target.value)});for(const g of list){if(g.group){const o=el("optgroup",{label:g.group});for(const[v,l]of g.list)o.append(el("option",{value:v},l));s.append(o)}else s.append(el("option",{value:g[0]},g[1]))}s.value=String(cur);return s};
const fl=(label,c)=>el("label",{class:"fl"},el("span",null,label),c);
const tf=(v,fn,at={})=>el("input",{class:"tf",value:v||"",spellcheck:"false",autocomplete:"off",onchange:e=>fn(e.target.value),onkeydown:e=>{if(e.isComposing)return;if(e.key==="Enter")e.target.blur();if(e.key==="Escape"){e.target.value=v||"";e.target.blur()}},...at});
function calc(s){s=s.replace(/[０-９．＋－＊／（）]/g,c=>String.fromCharCode(c.charCodeAt(0)-0xfee0)).replace(/[,\s]/g,"");let i=0;
  const num=()=>{if(s[i]==="("){i++;const v=sum();if(s[i++]!==")")throw 0;return v}if(s[i]==="-"){i++;return-num()}const m=/^\d*\.?\d+|^\d+\.?/.exec(s.slice(i));if(!m)throw 0;i+=m[0].length;return+m[0]},mul=()=>{let v=num();while(s[i]==="*"||s[i]==="/"){const o=s[i++],w=num();v=o==="*"?v*w:v/w}return v},sum=()=>{let v=mul();while(s[i]==="+"||s[i]==="-"){const o=s[i++],w=mul();v=o==="+"?v+w:v-w}return v};
  try{const v=sum();return i===s.length&&isFinite(v)?v:null}catch(e){return null}}
/* 数値の欄：項目名を左右にドラッグ、↑↓、四則計算。離したときに 1 回だけ fn を呼ぶ */
function nf(label,val,{min=-1e6,max=1e6,step=1,unit,ph,fn}){
  let cur=val==null?null:+val;const i=el("input",{value:cur==null?"":cur,placeholder:ph||null,"aria-label":label,inputmode:"decimal"}),l=el("label",null,label),box=el("div",{class:"nf"},l,i,unit?el("span",{class:"u"},unit):null);
  const rnd=v=>clamp(Math.round(v/step)*step,min,max),show=v=>i.value=+v.toFixed(3),set=v=>{v=rnd(v);show(v);if(v!==cur){cur=v;fn(+v.toFixed(3))}};
  i.addEventListener("focus",()=>i.select());i.addEventListener("change",()=>{const v=calc(i.value);if(v!=null)set(v);else i.value=cur==null?"":cur});
  i.addEventListener("keydown",e=>{if(e.key==="Enter")i.blur();if(e.key==="ArrowUp"||e.key==="ArrowDown"){e.preventDefault();e.stopPropagation();set((calc(i.value)??cur??0)+(e.key==="ArrowUp"?1:-1)*step*(e.shiftKey?10:1))}});
  l.addEventListener("pointerdown",e=>{e.preventDefault();l.setPointerCapture(e.pointerId);const x0=e.clientX,v0=cur||0;let v=v0,mv=false;const m=ev=>{const d=ev.clientX-x0;if(Math.abs(d)>2)mv=true;if(mv){v=rnd(v0+Math.round(d/3)*step*(ev.shiftKey?10:1));show(v)}},up=()=>{l.removeEventListener("pointermove",m);l.removeEventListener("pointerup",up);l.removeEventListener("pointercancel",up);mv?set(v):i.focus()};l.addEventListener("pointermove",m);l.addEventListener("pointerup",up);l.addEventListener("pointercancel",up)});return box}
/* スライダー：初期値から今の値までに色。fn(値, 離したか) */
function slider(label,val,{min=0,max=100,step=1,def=0,fmt=v=>String(v),title,fn}){
  const r=el("input",{type:"range",min,max,step,value:val,"aria-label":label}),n=el("input",{class:"num","aria-label":label+"の値",inputmode:"decimal"}),l=el("label",{title:title||"ダブルクリックで初期値に戻す"},label),box=el("div",{class:"sl"},l,r,n),p=x=>(x-min)/(max-min)*100;
  const show=()=>{const v=+r.value,a=p(def),b=p(v);r.style.setProperty("--a",Math.min(a,b)+"%");r.style.setProperty("--b",Math.max(a,b)+"%");if(document.activeElement!==n)n.value=fmt(v);box.classList.toggle("mod",v!==def)},go=f=>{show();fn(+r.value,f)},reset=()=>{r.value=def;go(true)};
  r.addEventListener("input",()=>go(false));r.addEventListener("change",()=>go(true));r.addEventListener("dblclick",reset);l.addEventListener("dblclick",reset);n.addEventListener("focus",()=>n.select());n.addEventListener("change",()=>{const v=parseFloat(n.value);if(isFinite(v))r.value=v;n.blur();go(true)});n.addEventListener("keydown",e=>{if(e.key==="Enter")n.blur()});n.addEventListener("blur",show);show();return box}
/* 開閉する区切り。開閉は端末に覚える */
const secOpen=LS.get("sections",{});
function section(id,ja,en,body,{open=true,mod=false}={}){const o=id in secOpen?secOpen[id]:open,b=el("button",{class:"grp",type:"button","aria-expanded":String(o),"aria-controls":"pn-"+id,onclick:()=>{const v=b.getAttribute("aria-expanded")!=="true";b.setAttribute("aria-expanded",String(v));a.classList.toggle("open",v);secOpen[id]=v;LS.set("sections",secOpen)}},el("span",null,ja),el("i",{class:"dot","aria-hidden":"true"}),el("small",null,en),el("i",{class:"ic","aria-hidden":"true"}));
  const a=el("div",{class:"acc"+(o?" open":"")+(mod?" mod":"")},el("h3",null,b),el("div",{class:"pn",id:"pn-"+id},el("div",null,el("div",{class:"inner"},body))));return a}
const sub=(t,act)=>el("p",{class:"sub"},el("span",null,t),act||null),link=(t,fn,cls="",title)=>el("button",{class:"link "+cls,type:"button",title:title||null,onclick:fn},t);
/* パネルの境目 */
function splitter(s,name,dir,def){const root=$("#ed"),set=v=>root.style.setProperty(name,v+"px"),k="panel"+name;let w=clamp(LS.get(k,def),240,520);set(w);s.addEventListener("dblclick",()=>{set(w=def);LS.set(k,w)});
  s.addEventListener("pointerdown",e=>{const v0=w,x0=e.clientX;s.setPointerCapture(e.pointerId);s.classList.add("drag");const mv=ev=>set(w=clamp(v0+dir*(ev.clientX-x0),240,520)),up=()=>{s.classList.remove("drag");s.removeEventListener("pointermove",mv);s.removeEventListener("pointerup",up);s.removeEventListener("pointercancel",up);LS.set(k,w)};s.addEventListener("pointermove",mv);s.addEventListener("pointerup",up);s.addEventListener("pointercancel",up)})}
function download(blob,name){const a=el("a",{href:URL.createObjectURL(blob),download:name});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000)}
const fileName=s=>(s||"無題").replace(/[\\/:*?"<>|\x00-\x1f]/g,"_").trim().slice(0,80)||"無題";

/* ---------- キーの一覧 ---------- */
const KEYS=[["入力",[["入力の入り切り","N"],["音を置く ／ 和音に足す","A〜G ／ Shift+A〜G"],["音価（32 分・16 分・8 分・4 分・2 分・全）","2・3・4・5・6・7"],["付点","."],["休符","0"],["次の音の ♯・♭・♮（選択中は変える）","+・-・="],["直前の音とタイでつなぐ","T"],["連符","Ctrl+2〜7"],["声部 1・2","Ctrl+Alt+1・2"]]],
["編集",[["半音上げる・下げる","↑・↓"],["1 オクターブ上げる・下げる","Shift+↑・↓"],["調に沿って上げる・下げる","Alt+↑・↓"],["異名同音に替える","J"],["前後の音 ／ 小節へ","←・→ ／ Ctrl+←・→"],["選択を広げる","Shift+←・→"],["上下の段へ","Alt+←・→"],["取り消し ／ やり直し","Ctrl+Z ／ Ctrl+Shift+Z"],["コピー・切り取り・貼り付け","Ctrl+C・X・V"],["選んだ範囲を後ろにくり返す","R"],["すべてを選択","Ctrl+A"],["選んだものを削除","Delete"]]],
["記号",[["スラー","S"],["クレッシェンド ／ デクレッシェンド","< ／ >"],["スタッカート・テヌート・アクセント・マルカート","Shift+S・N・V・O"],["歌詞 ／ コードネーム","Ctrl+L ／ Ctrl+K"],["小節を後ろに足す","Ctrl+B"]]],
["再生とファイル",[["再生・停止","Space"],["開く ／ 保存","Ctrl+O ／ Ctrl+S"],["書き出し ／ 印刷","Ctrl+E ／ Ctrl+P"],["拡大・縮小","Ctrl+ホイール ／ つまむ"],["幅に合わせる ／ 100%","Ctrl+0 ／ Ctrl+1"],["パネルを隠す","Ctrl+\\"],["やめる・閉じる","Esc"],["ショートカット一覧","?"]]]];
const keyTable=()=>el("table",{class:"kt"},el("tbody",null,KEYS.map(([h,L])=>[el("tr",null,el("th",{colspan:2},h)),L.map(([a,b])=>el("tr",null,el("td",null,a),el("td",null,keyTxt(b))))])));
