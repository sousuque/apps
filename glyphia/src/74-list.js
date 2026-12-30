/* 一覧 */
const grid=$('#grid'),CELLS=new Map(),cellAt=cp=>CELLS.get(cp)||null,MANY=400;
/* 字が MANY より多いときは、枠を数行ずつのかたまり（.part）に分ける。見えていないかたまりは、ブラウザが配置も描画も省き（app.css の content-visibility）、
   形も、近くまで送られてきたときに入れる。どのかたまりも行の終わりで切るので、横に並ぶ数が変わったら作り直す */
const LAZY=new IntersectionObserver(L=>{for(const q of L){if(!q.isIntersecting)continue;LAZY.unobserve(q.target);if(A.doc)for(const p of $$('.cell>svg.g>path:not([d])',q.target)){const g=G(cpOf(p.closest('.cell').dataset.k));if(hasShape(g))p.setAttribute('d',pathD(g.c))}}},{root:$('#vList'),rootMargin:'600px 0px'});
let gridCols=0;const colsNow=()=>{const W=(grid.getBoundingClientRect().width||1000)-1;return[Math.max(1,Math.floor(W/A.cell+1e-3)),W]};
new ResizeObserver(()=>{if(A.doc&&grid.clientWidth&&$('.part',grid)&&colsNow()[0]!==gridCols){renderList();counts()}}).observe(grid);
const shown=()=>charsOf(A.doc.set).filter(c=>A.filter==='all'||stateOf(G(c),c)===A.filter);
function cellHTML(cp,lazy){const g=G(cp),s=stateOf(g,cp),why=s==='fix'?(g.flag?['「直す」の印']:[]).concat(issuesOf(g,cp).map(k=>ISSUE[k])).join('／'):'';
  return`<button class="cell ${s}" type="button" role="option" tabindex="-1" data-k="${hex(cp)}" aria-selected="${A.sel.has(cp)}" aria-label="${esc(nameOf(cp))} ${SNAME[s]}" title="${esc(nameOf(cp))}　${SNAME[s]}${why?'：'+esc(why):''}"><span class="cl">${cp===0x5c?'<span class="bs">\\</span>':esc(chr(cp))}${HINT.has(cp)?` ${HINT.get(cp)}`:''}</span>${lazy&&hasShape(g)?`<svg class="g" viewBox="${vbOf(cp)}" aria-hidden="true"><path/></svg>`:faceOf(cp,g)}${s==='done'?'<i class="mk">✓</i>':s==='fix'?'<i class="mk">!</i>':''}</button>`}
function renderList(){
  const had=grid.contains(document.activeElement),R=rangeOf(A.doc.set),many=charsOf(A.doc.set).length>MANY,[cols,W]=colsNow(),per=many?cols*Math.ceil(60/cols):1/0,order=[];gridCols=cols;LAZY.disconnect();CELLS.clear();
  grid.style.setProperty('--cs',A.cell+'px');const S=A.filter==='all'?null:new Set(shown());
  const cells=L=>{let h='';for(let i=0;i<L.length;i+=per){const P=L.slice(i,i+per);h+=`<div class="cells${many?` part" style="contain-intrinsic-block-size:auto ${(Math.ceil(P.length/cols)*W/cols+(i?0:1)).toFixed(1)}px`:''}">${P.map(c=>{order.push(c);return cellHTML(c,many)}).join('')}</div>`}return h};
  grid.innerHTML=R.map(g=>{const L=S?g.cps.filter(c=>S.has(c)):g.cps;return L.length?`<section class="gsec${many?" gsec-l":""}" data-g="${g.id}"><h3>${g.name}<small></small></h3>${cells(L)}</section>`:''}).join('')||`<p class="empty">${charsOf(A.doc.set).length?'当てはまる字はありません。':'作る文字がありません。<br>右の設定で、文字の組を選ぶか、使う字を足してください。'}</p>`;
  $$('#lFilter .chip').forEach(b=>b.setAttribute('aria-pressed',b.dataset.v===A.filter));$$('#lSize .chip').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.v===A.cell));
  $$('.cell',grid).forEach((e,i)=>CELLS.set(order[i],e));if(many)for(const e of $$('.part',grid))LAZY.observe(e);roving();if(had&&A.cur!=null)cellAt(A.cur)?.focus({preventScroll:true});
}
function updateCell(cp){const e=cellAt(cp);if(e){const had=e===document.activeElement,t=e.tabIndex,b=document.createElement('template');b.innerHTML=cellHTML(cp);const n=b.content.firstChild;e.replaceWith(n);CELLS.set(cp,n);n.tabIndex=t;if(had)n.focus({preventScroll:true})}}
/* Tab で入れるのは 1 つだけにし、中は矢印で動く */
function roving(){const c=(A.cur!=null&&cellAt(A.cur))||$('.cell',grid);$$('.cell[tabindex="0"]',grid).forEach(b=>b.tabIndex=-1);if(c)c.tabIndex=0}
function counts(){
  const n={none:0,fix:0,done:0};let tot=0;for(const g of rangeOf(A.doc.set)){let k=0;for(const c of g.cps){const s=stateOf(G(c),c);n[s]++;tot++;if(s!=='none')k++}const e=$(`[data-g="${g.id}"] h3 small`,grid);if(e)e.textContent=`${k} / ${g.cps.length}`}
  $('#lCount').innerHTML=`<strong>${n.done}</strong> / ${tot} できた${n.fix?`　直す <strong>${n.fix}</strong>`:''}`;A.n=n;
}
function select(cp,how){
  const L=shown();
  if(how==='range'&&A.anchor!=null&&L.includes(A.anchor)){const a=L.indexOf(A.anchor),b=L.indexOf(cp);A.sel=new Set(L.slice(Math.min(a,b),Math.max(a,b)+1))}
  else if(how==='add'){A.sel.has(cp)?A.sel.delete(cp):A.sel.add(cp);A.anchor=cp}
  else{A.sel=new Set(cp==null?[]:[cp]);A.anchor=cp}
  if(cp!=null)A.cur=cp;$$('.cell',grid).forEach(e=>e.setAttribute('aria-selected',A.sel.has(cpOf(e.dataset.k))));roving();panel();
}
function edit(cp){if(!inRange(A.doc.set,cp))return;if(A.cur!==cp){V.fit=true;clearSel()}A.cur=cp;setView('edit')}
grid.addEventListener('click',e=>{const c=e.target.closest('.cell');if(!c)return;const cp=cpOf(c.dataset.k);if(e.pointerType==='touch'&&A.sel.size<2)return edit(cp);select(cp,e.shiftKey?'range':e.ctrlKey||e.metaKey?'add':'')});
grid.addEventListener('dblclick',e=>{const c=e.target.closest('.cell');if(c&&!e.shiftKey&&!e.ctrlKey&&!e.metaKey)edit(cpOf(c.dataset.k))});
$('#vList').addEventListener('click',e=>{if(!e.target.closest('.cell'))select(null)});
grid.addEventListener('keydown',e=>{
  const c=e.target.closest('.cell');if(!c||e.ctrlKey||e.metaKey||e.altKey)return;const L=$$('.cell',grid),i=L.indexOf(c);let n=null;
  if(e.key==='ArrowRight')n=L[i+1];else if(e.key==='ArrowLeft')n=L[i-1];
  else if(e.key==='ArrowDown'||e.key==='ArrowUp'){const r=c.getBoundingClientRect(),d=e.key==='ArrowDown'?1:-1;let row=null;for(let j=i+d;L[j];j+=d){const q=L[j].getBoundingClientRect();if(Math.abs(q.top-r.top)<4)continue;if(row==null)row=q.top;if(Math.abs(q.top-row)>4)break;if(!n||Math.abs(q.left-r.left)<Math.abs(n.getBoundingClientRect().left-r.left))n=L[j]}}
  else if(e.key==='Home')n=L[0];else if(e.key==='End')n=L[L.length-1];
  else if(e.key==='Enter'){e.preventDefault();edit(cpOf(c.dataset.k));return}
  else if(e.key===' '){e.preventDefault();select(cpOf(c.dataset.k),e.shiftKey?'range':'add');return}
  else return;
  e.preventDefault();if(n){select(cpOf(n.dataset.k),e.shiftKey?'range':'');n.focus();n.scrollIntoView({block:'nearest'})}
});
pick($('#lFilter'),v=>{A.filter=v;renderList();counts()});pick($('#lSize'),v=>{A.cell=+v;mem.set('cell',A.cell);renderList();counts()});
/* 選んだ字への操作 */
const picked=()=>A.view==='edit'?(A.cur==null?[]:[A.cur]):charsOf(A.doc.set).filter(c=>A.sel.has(c));
function eraseGlyphs(){const L=picked().filter(c=>hasShape(G(c)));if(!L.length)return;commit(L.length>1?`${L.length} 字を消す`:`「${chr(L[0])}」を消す`,{glyphs:Object.fromEntries(L.map(c=>[hex(c),null]))})}
function setFlag(on){const L=picked().filter(c=>hasShape(G(c)));if(!L.length){toast('形のある字を選んでください');return}commit(on?'「直す」の印を付ける':'「直す」の印を外す',{glyphs:Object.fromEntries(L.map(c=>{const{flag,...g}=G(c);return[hex(c),on?{...g,flag:1}:g]}))})}
function dropChars(){const L=new Set(picked()),s=A.doc.set;if(!L.size)return;commit(`${L.size} 字を範囲から外す`,{set:{...s,add:s.add.filter(c=>!L.has(c)),off:[...s.off,...[...L].filter(c=>s.groups.includes(GROUP_OF.get(c)))]}})}
const tooMany=()=>toast(`文字は ${MAX_CHARS.toLocaleString()} 字までです`,true);
function toggleGroup(id){const s=A.doc.set,on=s.groups.includes(id),g=GROUPS.find(x=>x.id===id),set={...s,groups:GROUPS.map(x=>x.id).filter(x=>x===id?!on:s.groups.includes(x))};if(!on&&charsOf(set).length>MAX_CHARS)return tooMany();commit(`${g.name}を${on?'外す':'加える'}`,{set})}
/** 字を足した範囲を返す（変えるだけで、まだ入れない）。多すぎれば null */
const withChars=cps=>rangeWith(A.doc.set,cps);
function addChars(cps){const n=charsOf(A.doc.set).length,set=withChars(cps);if(!set){tooMany();return 0}const k=charsOf(set).length-n;if(k)commit(`${k} 字を足す`,{set});return k}
function addDialog(){dialog({title:'使う字を足す',sub:'漢字など',body:`<label class="fl"><span>文章か文字</span><textarea class="tf" id="dT" placeholder="例：手書きの文字で本を作る"></textarea></label><p class="hint" id="dC">まだ範囲にない字だけを拾います。</p>`,ok:'足す',setup:d=>{const t=$('#dT',d);t.addEventListener('input',()=>{const have=new Set(charsOf(A.doc.set)),N=[...new Set(cpsOf(t.value))].filter(c=>!have.has(c)&&canAdd(c)),B=N.filter(c=>have.has(MAIN.get(c)));$('#dC',d).textContent=N.length?`${N.length} 字を足します：${N.slice(0,40).map(chr).join('')}${N.length>40?'…':''}${B.length?`。「${B.map(chr).join('')}」は、足さなくても「${B.map(c=>chr(MAIN.get(c))).join('')}」の形で出ます`:''}`:'まだ範囲にない字だけを拾います。'})},onOk:d=>{const n=addChars(cpsOf($('#dT',d).value));if(!n){$('#dlgMsg').textContent='足せる字がありません。';return false}toast(`${n} 字を足しました`)}})}
