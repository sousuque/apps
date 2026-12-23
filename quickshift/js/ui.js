/* 共通の部品：メニュー、お知らせ、ダイアログ、テーマ、数値欄、スライダー */
import {load,save} from "./store.js";
import {clamp} from "./formats.js";
export const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
export const MAC=/Mac|iPhone|iPad/.test(navigator.platform||navigator.userAgent);
export const icon=n=>`<svg class="i" aria-hidden="true"><use href="#i-${n}"/></svg>`;
export function el(tag,props={},...kids){const e=document.createElement(tag);for(const k in props){const v=props[k];if(v==null||v===false)continue;if(k==="class")e.className=v;else if(k==="html")e.innerHTML=v;else if(k.startsWith("on"))e.addEventListener(k.slice(2),v);else e.setAttribute(k,v===true?"":v)}e.append(...kids.filter(k=>k!=null&&k!==false));return e}
/* キーの書き方。Mac では記号にする */
export const keyName=k=>MAC?k.replace(/Ctrl\+/g,"⌘").replace(/Shift\+/g,"⇧").replace("Enter","↩"):k;
export const typing=t=>!!(t&&t.closest&&t.closest("input:not([type=range]):not([type=checkbox]),textarea,select,[contenteditable]"));

/* ---------- テーマ ---------- */
const THEMES=["auto","light","dark"],TNAME={auto:"自動",light:"ライト",dark:"ダーク"};let theme=load("theme","auto");if(!THEMES.includes(theme))theme="auto";
export function applyTheme(){
  if(theme==="auto")document.documentElement.removeAttribute("data-theme");else document.documentElement.setAttribute("data-theme",theme);
  $$("[data-theme-toggle]").forEach(b=>b.textContent="テーマ："+TNAME[theme]);
  $("meta[name=theme-color]").content=getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();dispatchEvent(new Event("themechange"));
}
$$("[data-theme-toggle]").forEach(b=>b.addEventListener("click",()=>{theme=THEMES[(THEMES.indexOf(theme)+1)%3];save("theme",theme);applyTheme()}));
matchMedia("(prefers-color-scheme: dark)").addEventListener("change",applyTheme);

/* ---------- お知らせ ---------- */
export function toast(msg,err){const t=el("div",{class:"toast"+(err?" err":"")});t.textContent=msg;$("#toasts").append(t);setTimeout(()=>t.remove(),err?6000:2600)}

/* ---------- メニュー ---------- */
let OPEN=null;
const fade=m=>{m.classList.add("out");m.inert=true;setTimeout(()=>m.remove(),180)};
export function closeMenu(){if(!OPEN)return false;const{m,btn}=OPEN;OPEN=null;if(btn)btn.setAttribute("aria-expanded","false");fade(m);return true}
/* 項目：[名前, キー, 動作, {on, off}]。"-" は区切り */
export function openMenu(items,x,y,btn){
  closeMenu();const m=el("div",{class:"menu",role:"menu"});
  for(const it of items){if(it==="-"){m.append(el("div",{class:"msep"}));continue}
    const[l,k,fn,o={}]=it,b=el("button",{type:"button",class:"mi",role:"on"in o?"menuitemcheckbox":"menuitem"});if("on"in o)b.setAttribute("aria-checked",!!o.on);b.disabled=!!o.off;
    b.append(el("span",{},l));if(k)b.append(el("kbd",{},keyName(k)));b.addEventListener("click",()=>{closeMenu();if(btn)btn.focus();fn()});m.append(b)}
  document.body.append(m);m.style.left=clamp(x,4,Math.max(4,innerWidth-m.offsetWidth-4))+"px";m.style.top=clamp(y,4,Math.max(4,innerHeight-m.offsetHeight-4))+"px";
  OPEN={m,btn};if(btn)btn.setAttribute("aria-expanded","true");
}
export function menuBar(defs){$$("[data-menu]").forEach(b=>{const op=()=>{const r=b.getBoundingClientRect();openMenu(defs[b.dataset.menu](),r.left,r.bottom+2,b)};
  b.addEventListener("click",()=>OPEN&&OPEN.btn===b?closeMenu():op());b.addEventListener("pointerenter",e=>{if(e.pointerType==="mouse"&&OPEN&&OPEN.btn&&OPEN.btn!==b)op()})})}
document.addEventListener("pointerdown",e=>{if(OPEN&&!OPEN.m.contains(e.target)&&!(OPEN.btn&&OPEN.btn.contains(e.target)))closeMenu()},true);
addEventListener("resize",closeMenu);
document.addEventListener("keydown",e=>{if(!OPEN||e.isComposing)return;const L=$$(".mi:not(:disabled)",OPEN.m),i=L.indexOf(document.activeElement);
  if(e.key==="ArrowDown")(L[i+1]||L[0]).focus();else if(e.key==="ArrowUp")(L[i-1]||L[L.length-1]).focus();
  else if((e.key==="ArrowRight"||e.key==="ArrowLeft")&&OPEN.btn){const B=$$("[data-menu]"),n=B[(B.indexOf(OPEN.btn)+(e.key==="ArrowRight"?1:-1)+B.length)%B.length];closeMenu();n.click();$(".mi:not(:disabled)",OPEN.m).focus()}
  else if(e.key==="Escape"){const b=OPEN.btn;closeMenu();if(b)b.focus()}else return;e.preventDefault();e.stopImmediatePropagation()},true);

/* ---------- ダイアログ。外側を押すか Esc はキャンセルと同じ ---------- */
export function dialog({title,body,ok,cancel="キャンセル",danger,focus}){
  return new Promise(done=>{
    const d=el("dialog",{class:danger?"confirm":"","aria-label":title}),f=el("form",{method:"dialog"},el("h2",{},title));f.append(...[].concat(body));
    const no=el("button",{class:"btn",type:"button"},cancel),yes=ok&&el("button",{class:"btn "+(danger?"warn":"pri"),type:"submit"},ok);
    no.addEventListener("click",()=>d.close(""));f.append(el("div",{class:"acts"},...(yes?[no,yes]:[no])));f.addEventListener("submit",e=>{e.preventDefault();d.close("ok")});
    d.append(f);d.addEventListener("click",e=>{if(e.target===d)d.close("")});d.addEventListener("close",()=>{d.remove();done(d.returnValue==="ok")});document.body.append(d);d.showModal();(focus||(danger?no:yes)||no).focus();if(focus&&focus.select)focus.select();
  });
}

/* ---------- 四則計算と全角の数字 ---------- */
export function calc(s){s=s.replace(/[０-９．＋－＊／（）]/g,c=>String.fromCharCode(c.charCodeAt(0)-0xfee0)).replace(/[,\s]/g,"");let i=0;
  const num=()=>{if(s[i]==="("){i++;const v=sum();if(s[i++]!==")")throw 0;return v}if(s[i]==="-"){i++;return-num()}const m=/^\d*\.?\d+|^\d+\.?/.exec(s.slice(i));if(!m)throw 0;i+=m[0].length;return+m[0]};
  const mul=()=>{let v=num();while(s[i]==="*"||s[i]==="/"){const o=s[i++],w=num();v=o==="*"?v*w:v/w}return v};
  const sum=()=>{let v=mul();while(s[i]==="+"||s[i]==="-"){const o=s[i++],w=mul();v=o==="+"?v+w:v-w}return v};
  try{const v=sum();return i===s.length&&isFinite(v)?v:null}catch{return null}}

let uid=0;
/* 値の部品はどれも {el, sync(値)} を返す。onLive は引いている間、onSet は決まったとき */
export function slider({k,label,min,max,def},onLive,onSet){
  const id="s"+ ++uid,r=el("input",{type:"range",id,min,max,step:1,"data-k":k}),n=el("input",{class:"num","aria-label":label+"の値",inputmode:"decimal","data-k":k+"#n"}),lab=el("label",{for:id,title:"ダブルクリックで初期値に戻す"},label),box=el("div",{class:"sl"},lab,r,n);let cur=def;
  const show=v=>{cur=v;r.value=v;const p=x=>(x-min)/(max-min)*100;r.style.setProperty("--a",Math.min(p(def),p(v))+"%");r.style.setProperty("--b",Math.max(p(def),p(v))+"%");if(document.activeElement!==n)n.value=v;box.classList.toggle("mod",v!==def)};
  r.addEventListener("input",()=>{show(+r.value);onLive(+r.value)});r.addEventListener("change",()=>onSet(+r.value));
  const reset=()=>{show(def);onSet(def)};r.addEventListener("dblclick",reset);lab.addEventListener("dblclick",reset);
  n.addEventListener("focus",()=>n.select());n.addEventListener("keydown",e=>{if(e.key==="Enter")n.blur();else if(e.key==="Escape"){n.value=cur;n.blur()}});
  n.addEventListener("blur",()=>{const v=calc(n.value);if(v!=null&&clamp(Math.round(v),min,max)!==cur){show(clamp(Math.round(v),min,max));onSet(cur)}n.value=cur});
  return{el:box,sync:show};
}
export function number({k,label,unit,min=1,max=16384,ph="",empty=false},onLive,onSet){
  const inp=el("input",{"aria-label":label,inputmode:"decimal",placeholder:ph,"data-k":k}),lab=el("label",{},label),box=el("div",{class:"nf"},lab,inp,unit&&el("span",{class:"u"},unit));let cur=null;
  const show=v=>{cur=v;if(document.activeElement!==inp||calc(inp.value)!==v)inp.value=v??""},fix=v=>clamp(Math.round(v),min,max);
  inp.addEventListener("focus",()=>inp.select());
  const done=()=>{if(!inp.value.trim()&&empty){if(cur!=null){cur=null;onSet(null)}return}const v=calc(inp.value);if(v==null){inp.value=cur??"";return}const f=fix(v);inp.value=f;if(f!==cur){cur=f;onSet(f)}};
  inp.addEventListener("blur",done);
  inp.addEventListener("keydown",e=>{if(e.key==="Enter")inp.blur();else if(e.key==="Escape"){inp.value=cur??"";inp.blur()}else if(e.key==="ArrowUp"||e.key==="ArrowDown"){e.preventDefault();cur=fix((calc(inp.value)??cur??0)+(e.key==="ArrowUp"?1:-1)*(e.shiftKey?10:1));inp.value=cur;onSet(cur)}});
  lab.addEventListener("pointerdown",e=>{e.preventDefault();lab.setPointerCapture(e.pointerId);const x0=e.clientX,v0=cur??0;let moved=false;
    const mv=ev=>{const d=ev.clientX-x0;if(Math.abs(d)>2)moved=true;if(moved){cur=fix(v0+Math.round(d/2)*(ev.shiftKey?10:1));inp.value=cur;onLive(cur)}},up=()=>{lab.removeEventListener("pointermove",mv);lab.removeEventListener("pointerup",up);lab.removeEventListener("pointercancel",up);if(moved)onSet(cur);else inp.focus()};
    lab.addEventListener("pointermove",mv);lab.addEventListener("pointerup",up);lab.addEventListener("pointercancel",up)});
  return{el:box,sync:show};
}
export function select({k,label,opts},onSet){
  const s=el("select",{class:"sel","data-k":k},...opts.map(([v,t,o={}])=>el("option",{value:String(v),disabled:o.off},t)));s.addEventListener("change",()=>onSet(opts.find(o=>String(o[0])===s.value)[0]));
  return{el:el("label",{class:"fl"},el("span",{},label),s),sync:v=>{s.value=String(v)}};
}
export function chips({k,label,opts},onSet){
  const b=opts.map(([v,t,o={}])=>{const c=el("button",{class:"chip",type:"button",disabled:o.off,title:o.title,"data-k":k+"="+v},t);c.addEventListener("click",()=>onSet(v));return c});
  return{el:el("div",{class:"chips",role:"group","aria-label":label},...b),sync:v=>b.forEach((c,i)=>c.setAttribute("aria-pressed",opts[i][0]===v))};
}
export function toggle({k,opts:[text,title]},onSet){let cur;const c=el("button",{class:"chip",type:"button",title,"data-k":k},text);c.addEventListener("click",()=>onSet(!cur));return{el:el("div",{class:"chips"},c),sync:v=>{cur=!!v;c.setAttribute("aria-pressed",cur)}}}

/* パネルの境目。mode は x（右の幅）か y（下の高さ） */
export function splitter(s,mode,get,set,end){s.addEventListener("pointerdown",e=>{if(e.button)return;const v0=get(),p0=mode==="x"?e.clientX:e.clientY;s.setPointerCapture(e.pointerId);s.classList.add("drag");
  const mv=ev=>set(v0-((mode==="x"?ev.clientX:ev.clientY)-p0)),up=()=>{s.classList.remove("drag");s.removeEventListener("pointermove",mv);s.removeEventListener("pointerup",up);s.removeEventListener("pointercancel",up);end()};
  s.addEventListener("pointermove",mv);s.addEventListener("pointerup",up);s.addEventListener("pointercancel",up)})}
