/* 変換キュー */
import {S,on,emit,commit,jobFor,status,resultOf,selected} from "./store.js";
import {$,$$,el,icon} from "./ui.js";
import {OUT,KIND_ICON,bytes,percent,estimate} from "./formats.js";
const list=$("#rows"),dom=new Map;
export const actions={}; /* main.js が入れる：save(items), menu(x,y) */

export function expected(it){if(it.kind==="image")return it.est&&it.est.key===jobFor(it).key?it.est.size:null;return it.info?estimate(jobFor(it).job,it.info,it.size):null}
function make(it){
  const q=s=>r.querySelector(s),r=el("div",{class:"lr qr",role:"option",id:"q"+it.id});
  r.innerHTML=`<span class="ki"></span><span class="nm"><span></span><i class="dot" title="このファイルだけの設定"></i></span><span class="from"></span><span class="to"><span></span><small></small></span><span class="st"></span><span class="ops"><button class="ib" type="button" data-a="save" aria-label="書き出す" title="書き出す">${icon("download")}</button><button class="ib del" type="button" data-a="remove" aria-label="外す" title="外す">${icon("minus")}</button></span><i class="pr"></i>`;
  const o={r,ki:q(".ki"),nm:q(".nm>span"),dot:q(".dot"),from:q(".from"),to:q(".to>span"),pc:q(".to>small"),st:q(".st"),save:q("[data-a=save]"),pr:q(".pr"),kind:""};
  o.nm.textContent=it.name;o.nm.title=it.name;o.from.textContent=`${it.label} ${bytes(it.size)}`;dom.set(it.id,o);return o;
}
const put=(e,t)=>{if(e.textContent!==t)e.textContent=t};
const WORD={wait:"待機中",queued:"順番待ち",done:"変換ずみ"};
function render(){
  const ids=new Set(S.items.map(i=>i.id));for(const[id,o]of dom)if(!ids.has(id)){o.r.remove();dom.delete(id)}
  S.items.forEach((it,i)=>{
    const o=dom.get(it.id)||make(it),{job}=jobFor(it),st=status(it),res=resultOf(it),size=res?res.blob.size:expected(it);
    if(list.children[i]!==o.r)list.insertBefore(o.r,list.children[i]||null);
    if(o.kind!==it.kind){o.kind=it.kind;o.ki.innerHTML=icon(KIND_ICON[it.kind])}
    o.r.setAttribute("aria-selected",S.sel.has(it.id));o.dot.style.opacity=it.own?1:0;
    put(o.to,OUT[job.format].label+(size!=null?` ${res?"":"約 "}${bytes(size)}`:""));put(o.pc,size!=null?percent(it.size,size):"");
    const run=it.run,t=st==="error"?it.error.msg:st==="running"?run.note||Math.floor(run.p*100)+"%":WORD[st];
    put(o.st,it.kind==="image"&&st==="running"?"変換中…":t);o.st.title=st==="error"?t:"";o.st.classList.toggle("err",st==="error");
    o.pr.style.width=st==="running"&&it.kind!=="image"?run.p*100+"%":"0";o.save.disabled=!res;
  });
  $("#qEmpty").hidden=S.items.length>0;$("#qHead").hidden=!S.items.length;$("#removeAll").disabled=!S.items.length;
}
on(render);

/* ---------- 選ぶ ---------- */
export function pick(id,{shift,ctrl}={}){
  const at=S.items.findIndex(i=>i.id===id);if(at<0)return;
  if(shift&&S.anchor!=null){const a=S.items.findIndex(i=>i.id===S.anchor),[x,y]=a<at?[a,at]:[at,a];S.sel=new Set(S.items.slice(Math.max(0,x),y+1).map(i=>i.id))}
  else if(ctrl){S.sel.has(id)?S.sel.delete(id):S.sel.add(id);S.anchor=id}else{S.sel=new Set([id]);S.anchor=id}
  S.last=id;S.tab=S.items[at].kind;emit();const o=dom.get(id);if(o)o.r.scrollIntoView({block:"nearest"});
}
export function step(d,shift){if(!S.items.length)return;const i=S.items.findIndex(x=>x.id===S.last&&S.sel.has(x.id)),n=S.items[Math.min(S.items.length-1,Math.max(0,i<0?0:i+d))];pick(n.id,{shift})}
export function remove(items){
  if(!items.length)return;const i=S.items.indexOf(items[0]),gone=new Set(items);
  commit(()=>{S.items=S.items.filter(x=>!gone.has(x))});
  items.forEach(x=>actions.abort(x));
  if(!S.sel.size&&S.items.length)pick(S.items[Math.min(i,S.items.length-1)].id);
}
list.addEventListener("click",e=>{const r=e.target.closest(".qr");if(!r)return;const id=+r.id.slice(1),it=S.items.find(i=>i.id===id),b=e.target.closest("[data-a]");
  if(b){if(b.dataset.a==="save")actions.save([it]);else remove([it]);return}
  pick(id,{shift:e.shiftKey,ctrl:e.ctrlKey||e.metaKey});list.focus({preventScroll:true})});
list.addEventListener("contextmenu",e=>{const r=e.target.closest(".qr");if(!r)return;e.preventDefault();const id=+r.id.slice(1);if(!S.sel.has(id))pick(id);actions.menu(e.clientX,e.clientY)});
list.addEventListener("dblclick",e=>{if(e.target.closest("[data-a]"))return;const r=e.target.closest(".qr");if(r)actions.convert([S.items.find(i=>i.id===+r.id.slice(1))])});
export const current=()=>{const s=selected();return s.find(i=>i.id===S.last)||s[0]||null};
