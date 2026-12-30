/* 画面の部品：お知らせ・メニュー・ダイアログ・テーマ（スタイルガイドの動きに合わせる） */
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)],esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const ico=n=>`<svg class="i" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const mem={get(k,d){try{const v=localStorage.getItem('glyphia.'+k);return v==null?d:JSON.parse(v)}catch(e){return d}},set(k,v){try{localStorage.setItem('glyphia.'+k,JSON.stringify(v))}catch(e){}}};
const MAC=/Mac|iPhone|iPad/.test(navigator.platform||''),keyTxt=k=>MAC?k.replace(/Ctrl\+/g,'⌘').replace(/Shift\+/g,'⇧').replace(/Alt\+/g,'⌥'):k;
const THEMES=['auto','light','dark'],TNAME={auto:'自動',light:'ライト',dark:'ダーク'};let theme=mem.get('theme','auto'),COL={};
function applyTheme(){if(!THEMES.includes(theme))theme='auto';if(theme==='auto')document.documentElement.removeAttribute('data-theme');else document.documentElement.setAttribute('data-theme',theme);$$('[data-theme-toggle]').forEach(b=>b.textContent='テーマ：'+TNAME[theme]);const c=getComputedStyle(document.documentElement);for(const k of['bg','ink','mute','line','acc','ph','warn'])COL[k]=c.getPropertyValue('--'+k).trim();$('meta[name=theme-color]').content=COL.bg;if(typeof paint==='function')paint()}
$$('[data-theme-toggle]').forEach(b=>b.addEventListener('click',()=>{theme=THEMES[(THEMES.indexOf(theme)+1)%3];mem.set('theme',theme);applyTheme()}));matchMedia('(prefers-color-scheme: dark)').addEventListener('change',()=>applyTheme());
function toast(msg,err){const t=document.createElement('div');t.className='toast'+(err?' err':'');t.textContent=msg;$('#toasts').append(t);setTimeout(()=>t.remove(),err?6000:2600)}

/* メニュー。項目は [名前, キー, 動作, {on, off, sub}] か '-' */
let OPEN=null,subT=0;
function fadeOut(m){m.classList.add('out');m.inert=true;setTimeout(()=>m.remove(),180)}
function closeSub(){if(!OPEN||!OPEN.sub)return;fadeOut(OPEN.sub);OPEN.parent.setAttribute('aria-expanded','false');OPEN.sub=OPEN.parent=null}
function closeMenu(){if(!OPEN)return;clearTimeout(subT);closeSub();const{m,btn}=OPEN;OPEN=null;if(btn)btn.setAttribute('aria-expanded','false');fadeOut(m)}
function buildMenu(items){const m=document.createElement('div');m.className='menu';m.setAttribute('role','menu');for(const it of items){if(it==='-'){m.insertAdjacentHTML('beforeend','<div class="msep"></div>');continue}const[l,k,fn,o={}]=it,b=document.createElement('button');b.type='button';b.className='mi';b.setAttribute('role','on'in o?'menuitemcheckbox':'menuitem');if('on'in o)b.setAttribute('aria-checked',!!o.on);b.disabled=!!o.off;
    if(o.sub){b.subItems=o.sub;b.setAttribute('aria-haspopup','true');b.setAttribute('aria-expanded','false');b.innerHTML=`<span>${esc(l)}</span><i class="ar" aria-hidden="true"></i>`;b.addEventListener('pointerenter',()=>{clearTimeout(subT);subT=setTimeout(()=>openSub(b),80)});b.addEventListener('click',()=>{clearTimeout(subT);openSub(b)})}
    else{b.innerHTML=`<span>${esc(l)}</span>${k?`<kbd>${esc(keyTxt(k))}</kbd>`:''}`;b.addEventListener('click',()=>{closeMenu();fn&&fn()})}m.append(b)}return m}
function openMenu(items,x,y,btn){closeMenu();const m=buildMenu(items);document.body.append(m);m.style.left=clamp(x,4,innerWidth-m.offsetWidth-4)+'px';m.style.top=clamp(y,4,Math.max(4,innerHeight-m.offsetHeight-4))+'px';m.addEventListener('pointerover',e=>{const b=e.target.closest('.mi');if(!b||b.subItems||!OPEN||!OPEN.sub)return;clearTimeout(subT);subT=setTimeout(closeSub,200)});OPEN={m,btn,sub:null,parent:null};if(btn)btn.setAttribute('aria-expanded','true')}
function openSub(b){if(!OPEN||!OPEN.m.contains(b)||OPEN.parent===b)return;closeSub();const s=buildMenu(b.subItems);s.classList.add('submenu');s.addEventListener('pointerenter',()=>clearTimeout(subT));document.body.append(s);const r=b.getBoundingClientRect(),p=OPEN.m.getBoundingClientRect(),right=p.right-1+s.offsetWidth<=innerWidth-4;s.classList.toggle('left',!right);s.style.left=Math.max(4,right?p.right-1:p.left-s.offsetWidth+1)+'px';s.style.top=clamp(r.top-7,4,Math.max(4,innerHeight-s.offsetHeight-4))+'px';OPEN.sub=s;OPEN.parent=b;b.setAttribute('aria-expanded','true')}
$$('[data-menu]').forEach(b=>{const op=()=>{const r=b.getBoundingClientRect();openMenu(MENUS[b.dataset.menu](),r.left,r.bottom+2,b)};b.addEventListener('click',()=>OPEN&&OPEN.btn===b?closeMenu():op());b.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'&&OPEN&&OPEN.btn&&OPEN.btn!==b)op()})});
document.addEventListener('pointerdown',e=>{if(OPEN&&!OPEN.m.contains(e.target)&&!(OPEN.sub&&OPEN.sub.contains(e.target))&&!(OPEN.btn&&OPEN.btn.contains(e.target)))closeMenu()},true);
addEventListener('resize',closeMenu);
document.addEventListener('keydown',e=>{if(!OPEN||e.isComposing)return;const A=document.activeElement,inSub=!!(OPEN.sub&&OPEN.sub.contains(A)),L=$$('.mi:not(:disabled)',inSub?OPEN.sub:OPEN.m),i=L.indexOf(A),stop=()=>{e.preventDefault();e.stopImmediatePropagation()};
  if((e.key==='ArrowRight'||e.key==='Enter'||e.key===' ')&&A&&A.subItems){stop();openSub(A);$('.mi:not(:disabled)',OPEN.sub)?.focus();return}
  if((e.key==='ArrowLeft'||e.key==='Escape')&&inSub){stop();const q=OPEN.parent;closeSub();q.focus();return}
  if((e.key==='ArrowLeft'||e.key==='ArrowRight')&&OPEN.btn){stop();const B=$$('[data-menu]'),k=B.indexOf(OPEN.btn),n=B[(k+(e.key==='ArrowRight'?1:B.length-1))%B.length];n.click();n.focus();return}
  if(e.key==='ArrowDown'){stop();(L[i+1]||L[0])?.focus()}else if(e.key==='ArrowUp'){stop();(L[i-1]||L[L.length-1])?.focus()}else if(e.key==='Escape'){stop();const b=OPEN.btn;closeMenu();if(b)b.focus()}else if(e.key==='Enter'||e.key===' '){if(i>=0){stop();L[i].click()}}},true);

/* ダイアログ。中身と、決めたときの動きを渡す。返り値が false なら閉じない */
let dlgBusy=false;const dlg=$('#dlg');
function dialog({title,sub='',body='',ok='OK',warn=false,cancel='キャンセル',confirm=false,cls='',onOk,setup}){dlg.className=confirm?'confirm':cls;dlg.innerHTML=`<form method="dialog"><h2><span id="dlgT">${esc(title)}</span>${sub?`<small>${esc(sub)}</small>`:''}</h2>${body}<p class="hint" id="dlgMsg" role="status"></p><div class="acts">${cancel?`<button class="btn" type="button" data-x ${confirm?'autofocus':''}>${cancel}</button>`:''}${ok?`<button class="btn ${warn?'warn':'pri'}" type="submit">${ok}</button>`:''}</div></form>`;
  $('[data-x]',dlg)?.addEventListener('click',()=>{if(!dlgBusy)dlg.close()});$('form',dlg).addEventListener('submit',async e=>{e.preventDefault();if(dlgBusy)return;dlgBusy=true;const b=$('button[type=submit]',dlg),t=b?.textContent;if(b){b.disabled=true}let r;try{r=onOk?await onOk(dlg):true}catch(x){console.warn(x);r=false;$('#dlgMsg').textContent='処理できませんでした（もう一度試してください）'}dlgBusy=false;if(b){b.disabled=false;b.textContent=t}if(r!==false)dlg.close()});
  if(dlg.open)dlg.close();dlg.showModal();setup&&setup(dlg);const f=$('[autofocus]',dlg)||$('input,select,textarea',dlg);f&&f.focus();if(f&&f.select)f.select();dlg.scrollTop=0} // 長い案内で、下のボタンに合わせて送られたまま開かないように
dlg.addEventListener('pointerdown',e=>{if(e.target!==dlg||dlgBusy)return;const r=dlg.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dlg.close()});dlg.addEventListener('cancel',e=>{if(dlgBusy)e.preventDefault()});
const pick=(box,on)=>box.addEventListener('click',e=>{const b=e.target.closest('.chip');if(!b||b.disabled)return;$$('.chip',box).forEach(x=>x.setAttribute('aria-pressed',x===b));on&&on(b.dataset.v)});

/* 数値の欄：見出しを左右にドラッグ、↑↓、四則計算 */
function calc(s){s=s.replace(/[０-９．＋－＊／（）]/g,c=>String.fromCharCode(c.charCodeAt(0)-0xfee0)).replace(/[,\s]/g,'');let i=0;const num=()=>{if(s[i]==='('){i++;const v=sum();if(s[i++]!==')')throw 0;return v}if(s[i]==='-'){i++;return-num()}const m=/^\d*\.?\d+|^\d+\.?/.exec(s.slice(i));if(!m)throw 0;i+=m[0].length;return+m[0]},mul=()=>{let v=num();while(s[i]==='*'||s[i]==='/'){const o=s[i++],w=num();v=o==='*'?v*w:v/w}return v},sum=()=>{let v=mul();while(s[i]==='+'||s[i]==='-'){const o=s[i++],w=mul();v=o==='+'?v+w:v-w}return v};try{const v=sum();return i===s.length&&isFinite(v)?v:null}catch(e){return null}}
const numField=(id,label,v,unit='')=>`<div class="nf" id="${id}"><label>${label}</label><input value="${v}" aria-label="${label}" inputmode="decimal">${unit?`<span class="u">${unit}</span>`:''}</div>`;
function wireNum(f,min,max,done){const inp=$('input',f),lab=$('label',f);let cur=parseFloat(inp.value)||0;const set=v=>{cur=clamp(Math.round(v),min,max);inp.value=cur},fin=()=>done(cur);inp.addEventListener('focus',()=>inp.select());inp.addEventListener('change',()=>{const v=calc(inp.value);if(v!=null){set(v);fin()}else inp.value=inp.defaultValue===''?'':cur});
  inp.addEventListener('keydown',e=>{if(e.isComposing)return;if(e.key==='Enter')inp.blur();if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();set((calc(inp.value)??cur)+(e.key==='ArrowUp'?1:-1)*(e.shiftKey?10:1));inp.select();fin()}});
  lab.addEventListener('pointerdown',e=>{e.preventDefault();lab.setPointerCapture(e.pointerId);const x0=e.clientX,v0=cur;let mv=0;const m=ev=>{const d=ev.clientX-x0;if(Math.abs(d)>2)mv=1;if(mv)set(v0+Math.round(d/2)*(ev.shiftKey?10:1))},u=()=>{lab.removeEventListener('pointermove',m);lab.removeEventListener('pointerup',u);lab.removeEventListener('pointercancel',u);if(mv)fin();else inp.focus()};lab.addEventListener('pointermove',m);lab.addEventListener('pointerup',u);lab.addEventListener('pointercancel',u)})}

/* スライダー：線の色は、初期値から今の値まで。動かしている間は on、離したときに done */
const sliderHTML=(id,label,min,max,v,def,unit='')=>`<div class="sl${v===def?'':' mod'}" id="${id}" data-def="${def}"><label title="ダブルクリックで初期値">${label}</label><input type="range" min="${min}" max="${max}" step="1" value="${v}" aria-label="${label}"><input class="num" value="${v}" inputmode="numeric" aria-label="${label}の値${unit?`（${unit}）`:''}"></div>`;
function wireSlider(f,on,done){
  const r=$('input[type=range]',f),n=$('.num',f),lab=$('label',f),min=+r.min,max=+r.max,def=+f.dataset.def,pc=v=>(v-min)/(max-min)*100;
  const show=v=>{r.value=v;if(document.activeElement!==n)n.value=v;f.classList.toggle('mod',v!==def);const a=pc(clamp(def,min,max)),b=pc(v);r.style.setProperty('--a',Math.min(a,b)+'%');r.style.setProperty('--b',Math.max(a,b)+'%')};
  r.addEventListener('input',()=>{show(+r.value);on&&on(+r.value)});r.addEventListener('change',()=>done&&done(+r.value));
  n.addEventListener('focus',()=>n.select());n.addEventListener('change',()=>{const v=calc(n.value);const w=v==null?+r.value:clamp(Math.round(v),min,max);n.value=w;show(w);if(v!=null){on&&on(w);done&&done(w)}});n.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing)n.blur()});
  const back=()=>{show(def);on&&on(def);done&&done(def)};lab.addEventListener('dblclick',back);r.addEventListener('dblclick',back);
  show(+r.value);f.show=show;return f;
}
/* 開閉する区切り。開け閉めは端末に覚える */
const accHTML=(id,name,en,inner,open=true)=>{const o=mem.get('acc.'+id,open);return`<div class="acc${o?' open':''}" data-acc="${id}"><h3><button class="grp" type="button" aria-expanded="${o}"><span>${name}</span><small>${en}</small><i class="ic" aria-hidden="true"></i></button></h3><div class="pn"><div><div class="inner">${inner}</div></div></div></div>`};
document.addEventListener('click',e=>{const b=e.target.closest('.grp');if(!b)return;const a=b.closest('.acc'),o=!a.classList.contains('open');a.classList.toggle('open',o);b.setAttribute('aria-expanded',o);if(a.dataset.acc)mem.set('acc.'+a.dataset.acc,o)});
function saveAs(blob,name){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)}
const PHONE=matchMedia('(max-width:720px)');
