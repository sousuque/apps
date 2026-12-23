/* 状態：キュー、設定、取り消し、端末に覚えるもの */
import {DEF,BUILTIN,merge,jobOf} from "./formats.js";
export const load=(k,d)=>{try{const v=localStorage.getItem("quickshift."+k);return v==null?d:JSON.parse(v)}catch{return d}};
export const save=(k,v)=>{try{localStorage.setItem("quickshift."+k,JSON.stringify(v))}catch{}};

const kept=load("settings",{})||{};
export const S={
  items:[],sel:new Set,anchor:null,tab:"image",
  settings:Object.fromEntries(Object.keys(DEF).map(k=>[k,merge(DEF[k],kept[k])])),
  presets:(p=>Array.isArray(p)?p.filter(x=>x&&x.id&&DEF[x.kind]&&typeof x.name==="string"):[])(load("presets",[])),
  layout:{panel:300,queue:280,open:{},showPanel:true,showQueue:true,...load("layout",{})},
  session:false, /* 単機能ページ：設定を端末に覚えない */
  caps:null,batch:null
};

/* 描き直しは 1 コマに 1 回 */
const subs=[];let raf=0;
export const on=f=>subs.push(f);
export function emit(){if(raf)return;let done=false;const go=()=>{if(done)return;done=true;raf=0;subs.forEach(f=>f())};raf=1;requestAnimationFrame(go);setTimeout(go,120)}

/* ---------- 指示と状態 ---------- */
const cache=new WeakMap; /* 設定は書き換えずに差し替えるので、参照で覚えられる */
export const settingsOf=it=>it.own||S.settings[it.kind];
export function jobFor(it){const s=settingsOf(it);let c=cache.get(s);if(!c||c.kind!==it.kind){const job=jobOf(it.kind,s);c={kind:it.kind,job,key:JSON.stringify(job)};cache.set(s,c)}return c}
export function status(it){
  const{key}=jobFor(it);
  if(it.results.has(key))return"done";
  if(it.run&&it.run.key===key)return it.run.state;
  if(it.run&&!it.run.preview)return it.run.state;
  if(it.error&&(it.error.key===key||it.error.key==="*"))return"error";
  return"wait";
}
export const resultOf=it=>it.results.get(jobFor(it).key)||null;
export const selected=()=>S.items.filter(i=>S.sel.has(i.id));

/* ---------- 取り消し ---------- */
const past=[],future=[];let pend=null;
const snap=()=>({settings:S.settings,items:S.items.map(it=>({it,kind:it.kind,own:it.own}))});
const same=(a,b)=>JSON.stringify(a.settings)===JSON.stringify(b.settings)&&a.items.length===b.items.length&&a.items.every((x,i)=>x.it===b.items[i].it&&x.kind===b.items[i].kind&&JSON.stringify(x.own)===JSON.stringify(b.items[i].own));
function restore(s){S.settings=s.settings;S.items=s.items.map(x=>{x.it.kind=x.kind;x.it.own=x.own;return x.it});prune();persist();emit()}
function prune(){const ids=new Set(S.items.map(i=>i.id));for(const id of S.sel)if(!ids.has(id))S.sel.delete(id)}
/* 引いている間（履歴に残さない） */
export function live(fn){pend??=snap();fn();emit()}
/* 決まったとき（履歴を 1 つ残す） */
export function commit(fn){const b=pend??snap();pend=null;if(fn)fn();prune();if(!same(b,snap())){past.push(b);if(past.length>100)past.shift();future.length=0;persist()}emit()}
export const canUndo=()=>past.length>0,canRedo=()=>future.length>0;
export function undo(){commit();const s=past.pop();if(s){future.push(snap());restore(s)}}
export function redo(){commit();const s=future.pop();if(s){past.push(snap());restore(s)}}
function persist(){if(!S.session)save("settings",S.settings)}
export const saveLayout=()=>save("layout",S.layout);

/* ---------- 設定を変える。道筋は "q.webp" のように点でつなぐ ---------- */
export const read=(o,p)=>p.split(".").reduce((x,k)=>x?.[k],o);
export function write(o,p,v){const[k,...r]=p.split(".");return{...o,[k]:r.length?write(o[k],r.join("."),v):v}}
/* いまパネルが見せている相手：種類と、選んだファイルだけか全体か */
export function target(){
  const items=selected().filter(i=>i.kind===S.tab),own=items.filter(i=>i.own);
  return{kind:S.tab,items,scope:own.length?"own":"all",s:own.length?own[0].own:S.settings[S.tab]};
}
export function change(fn){const t=target();if(t.scope==="own")for(const i of t.items)i.own=fn(i.own||S.settings[i.kind]);else S.settings={...S.settings,[t.kind]:fn(t.s)}}
export function setScope(own){commit(()=>{for(const i of target().items)i.own=own?structuredClone(settingsOf(i)):null})}

/* ---------- プリセット ---------- */
export const presetsOf=k=>[...BUILTIN.filter(p=>p.kind===k),...S.presets.filter(p=>p.kind===k)];
export const presetSettings=p=>merge(DEF[p.kind],p.s);
export function currentPreset(t){const j=JSON.stringify(jobOf(t.kind,t.s));return presetsOf(t.kind).find(p=>JSON.stringify(jobOf(t.kind,presetSettings(p)))===j)||null}
export const savePresets=()=>save("presets",S.presets);
