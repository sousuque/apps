/* 開いている作品と、変更・取り消し・保存 */
const A={id:null,doc:null,view:'list',cur:null,sel:new Set(),anchor:null,undo:[],redo:[],filter:'all',cell:mem.get('cell',72),tool:'pen',todo:false,ver:0};
if(![56,72,104].includes(A.cell))A.cell=72;
const pen=Object.assign({w:50,sm:30,pr:true,ew:100},mem.get('pen',{}));
const G=cp=>A.doc.glyphs[hex(cp)]||null,Keep=window.AppKeep?.ok?window.AppKeep:null,HMAX=100;

/* 変更 p = { glyphs: { 文字コード: 字か null }, set, def, info, kern, title }。前と後を履歴に残す。
   o.merge が同じ変更が続いたら（2 秒以内）、1 手にまとめる */
const FIELDS=['set','def','info','kern','title','scans','wt'];
function commit(label,p,o={}){
  const b={},a={};
  for(const k of FIELDS)if(k in p&&JSON.stringify(p[k])!==JSON.stringify(A.doc[k])){b[k]=A.doc[k];a[k]=p[k]}
  for(const k in p.glyphs||{}){const g=p.glyphs[k],was=A.doc.glyphs[k]||null;if(g===was)continue;(b.glyphs??={})[k]=was;(a.glyphs??={})[k]=g}
  if(!Object.keys(a).length)return false;
  const l=A.undo[A.undo.length-1],now=Date.now();
  if(o.merge&&l&&l.merge===o.merge&&now-l.t<2000&&!A.redo.length){for(const k in a)if(k==='glyphs'){l.b.glyphs={...b.glyphs,...l.b.glyphs};l.a.glyphs={...l.a.glyphs,...a.glyphs}}else{if(!(k in l.b))l.b[k]=b[k];l.a[k]=a[k]}l.t=now}
  else{A.undo.push({label,t:now,b,a,...(o.merge?{merge:o.merge}:{})});if(A.undo.length>HMAX)A.undo.shift()}
  A.redo=[];apply(a,o);return true;
}
function apply(p,o={}){
  const d={...A.doc};for(const k of FIELDS)if(k in p)d[k]=p[k];
  if(p.glyphs){d.glyphs={...d.glyphs};for(const k in p.glyphs)if(p.glyphs[k])d.glyphs[k]=p.glyphs[k];else delete d.glyphs[k]}
  A.doc=d;A.ver++;changed(p,o);touch();
}
function travel(from,to,key){
  const h=from.pop();if(!h)return;to.push(h);const p=h[key],ks=Object.keys(p.glyphs||{});
  /* 見えていない字が変わるときは、その字に移る */
  if(A.view==='edit'&&ks.length===1&&cpOf(ks[0])!==A.cur){A.cur=cpOf(ks[0]);clearSel()}
  apply(p);toast(`${key==='b'?'取り消し':'やり直し'}：${h.label}`);
}
const undo=()=>{if(!drawing()&&!act)travel(A.undo,A.redo,'b')},redo=()=>{if(!drawing()&&!act)travel(A.redo,A.undo,'a')};
/* 変わった所だけを描き直す */
function changed(p,o={}){
  const set=A.doc.set;if(A.cur!=null&&!inRange(set,A.cur))A.cur=charsOf(set)[0]??null;for(const c of A.sel)if(!inRange(set,c))A.sel.delete(c);
  fontDirty=true;if('title' in p)titleBar();
  const ks=Object.keys(p.glyphs||{});if('set' in p||ks.length>MANY)renderList();else for(const k of ks)updateCell(cpOf(k));
  counts();undoBtns();
  if(A.view==='edit'){pruneSel();shapeBar();strip();paint()}else if(A.view==='test')refreshTest();
  if(!o.noPanel)panel();
}
function undoBtns(){$('#bUndo').disabled=!A.undo.length;$('#bRedo').disabled=!A.redo.length}
function titleBar(){if(document.activeElement!==$('#eName'))$('#eName').value=A.doc.title;document.title=A.doc.title+' — Glyphia'}

/* 自動保存。変えてから 0.8 秒後と、画面を隠したとき */
let saveT=0,saving=Promise.resolve(true),savedVer=0,persisted=false,BASE=null; // BASE は、端末に置いてある内容の覚え（putWork）
const state=(t,err)=>{const e=$('#eState');e.textContent=t;e.classList.toggle('err',!!err)};
function touch(){if(!A.id)return;state('保存中…');clearTimeout(saveT);saveT=setTimeout(save,800)}
function save(){
  clearTimeout(saveT);if(!A.id||Keep?.away)return Promise.resolve(false);
  const id=A.id,run=async()=>{
    if(A.id!==id||Keep?.away)return false;const ver=A.ver;if(ver===savedVer)return true;
    A.doc={...A.doc,at:Date.now()};const args=[id,A.doc,{undo:A.undo,redo:A.redo},BASE];let base;
    try{try{base=await putWork(...args)}catch(e){if(e?.name!=='QuotaExceededError'||!await Keep?.shrink())throw e;base=await putWork(...args)}}
    catch(e){console.warn(e);if(A.id===id){state('保存されません',true);toast('保存できませんでした。ブラウザの保存領域が足りない可能性があります。「作品ファイルに保存」で残してから、使わない作品を消してください',true)}return false}
    if(A.id!==id)return true;BASE=base;savedVer=ver;if(A.ver===ver)state('保存済み');
    if(!persisted){persisted=true;navigator.storage?.persist?.().catch(()=>{})}
    Keep?.saved();return true;
  };
  return saving=saving.then(run,run);
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)save()});addEventListener('pagehide',()=>save());

/* 開く・閉じる */
function show(id,doc,hist,fresh,base=null){
  A.id=id;A.doc=doc;BASE=base;A.undo=Array.isArray(hist?.undo)?hist.undo:[];A.redo=Array.isArray(hist?.redo)?hist.redo:[];A.sel=new Set();A.anchor=null;A.ver=1;savedVer=fresh?0:1;fontDirty=true;
  const L=charsOf(doc.set);A.cur=L.find(c=>!hasShape(doc.glyphs[hex(c)]))??L[0]??null;V.fit=true;
  $('#home').hidden=true;$('#ed').hidden=false;state('保存済み');titleBar();undoBtns();renderList();counts();setView('list');history.replaceState(null,'','#'+id);warm();
}
/* 輪郭の整え直し（cleanOf）は、字ごとに、はじめの 1 回だけ時間がかかる。開いたあと、手の空いたときに少しずつ済ませ、試し書きや書き出しで待たせないようにする */
function warm(){const id=A.id,L=Object.values(A.doc.glyphs);let i=0;const idle=window.requestIdleCallback?f=>requestIdleCallback(f):f=>setTimeout(()=>{const t=performance.now()+8;f({timeRemaining:()=>t-performance.now()})},50),go=d=>{if(A.id!==id)return;while(i<L.length&&d.timeRemaining()>3){const g=L[i++];if(hasShape(g))cleanOf(g.c)}if(i<L.length)idle(go)};if(L.length)idle(go)}
async function openWork(id){
  let r;const wait=setTimeout(()=>toast('開いています…'),500);try{r=await readWork(id)}catch(e){console.warn(e)}finally{clearTimeout(wait)}const c=r&&checkDoc(r.doc); // 字が多いと、読むのに 2 秒ほどかかる
  if(!c){toast('作品を開けませんでした',true);return false}
  show(id,c.doc,r.hist,false,baseOf(id,r,c.doc,c.skip));Keep?.enter(id);if(c.skip)toast(`読めない字が ${c.skip} 個あったため、除いて開きました`,true);return true;
}
async function createWork(title,groups){const id=rid(),d=newDoc(title,groups);show(id,d,null,true);Keep?.enter(id,{fresh:true});await save()}
async function goHome(){
  if(A.id){endDraw();if(!Keep?.away&&A.ver!==savedVer&&!await save())return;Keep?.leave()}
  endTour();closeImport();A.id=null;A.doc=null;BASE=null;$('#ed').hidden=true;$('#ed').classList.remove('pn-open');$('#home').hidden=false;document.title='Glyphia';history.replaceState(null,'',location.pathname+location.search);await recent();scrollTo(0,0);
}
async function recent(){
  const box=$('#hRecent');let L=[];try{L=await listWorks()}catch(e){console.warn(e);box.innerHTML='<p class="hint err-t">このブラウザでは作品を保存できません（プライベートモードなど）。</p>';return}
  if(!L.length){box.innerHTML='<p class="hint">作ったフォントは、この端末の中に自動で保存され、ここに並びます。</p>';return}
  box.innerHTML='<div class="rcs">'+L.map(w=>`<div class="rc" data-id="${esc(w.id)}"><span class="th" aria-hidden="true">${thumbSVG(w.thumb)}</span><div><button class="nm" type="button" data-do="open">${esc(w.title)}</button><small>${w.n} / ${w.all} 字　${when(w.at)}</small></div><div class="acts"><button class="link" type="button" data-do="name">名前の変更</button><button class="link" type="button" data-do="copy">複製</button><button class="link" type="button" data-do="file">ファイルに保存</button><button class="link del" type="button" data-do="del">削除</button></div></div>`).join('')+'</div>';
}
$('#hRecent').addEventListener('click',async e=>{
  const b=e.target.closest('[data-do]');if(!b)return;const id=b.closest('.rc').dataset.id,name=$('.nm',b.closest('.rc')).textContent,k=b.dataset.do;
  if(k==='open')return openWork(id);if(k==='file')return saveFile(id);
  if(k!=='copy'&&await Keep?.busy(id)){toast('別のタブで編集しています。そのタブで操作してください',true);return}
  const load=async()=>{const r=await readWork(id),c=checkDoc(r.doc);if(!c)throw new Error('読めない作品');return{doc:c.doc,hist:r.hist,base:baseOf(id,r,c.doc,c.skip)}};
  if(k==='copy'){try{const{doc}=await load();await putWork(rid(),{...doc,title:(doc.title+' のコピー').slice(0,LIM.title),at:Date.now()},{undo:[],redo:[]});await recent()}catch(x){console.warn(x);toast('複製できませんでした',true)}}
  if(k==='name')dialog({title:'名前の変更',body:`<label class="field"><span>作品名</span><input class="in" id="dN" maxlength="${LIM.title}" value="${esc(name)}"></label>`,ok:'変更する',onOk:async()=>{const v=$('#dN').value.trim();if(!v)return false;const{doc,hist,base}=await load();await putWork(id,{...doc,title:v},{undo:hist?.undo||[],redo:hist?.redo||[]},base);await recent()}});
  if(k==='del')dialog({title:'作品を削除',confirm:true,body:`<p>「${esc(name)}」を削除します。書いた文字と版の履歴も消え、元に戻せません。書き出したフォントのファイルは消えません。</p>`,ok:'削除する',warn:true,onOk:async()=>{await dropWork(id);await Keep?.drop(id);await recent();sweepImgs()}});
});
$('#hNew').addEventListener('click',()=>dialog({title:'新しいフォント',body:`<label class="field"><span>名前（あとで変えられます）</span><input class="in" id="dN" maxlength="${LIM.title}" value="無題のフォント"></label><div class="field"><span>作る文字</span><div class="chips" id="nG" style="margin-top:8px">${GROUPS.map(g=>`<button class="chip" type="button" aria-pressed="true" data-v="${g.id}">${g.name} ${g.cps.length.toLocaleString()}</button>`).join('')}</div></div><p class="hint" id="nN" aria-live="polite"></p><p class="hint">あとから増やしたり、減らしたりできます。漢字は、組を外して、使う字だけ足すこともできます。全部の字がそろわなくても書き出せます。</p>`,ok:'作る',
  setup:d=>{const up=()=>$('#nN',d).textContent=`全部で ${GROUPS.filter(g=>$(`#nG [data-v=${g.id}]`,d).getAttribute('aria-pressed')==='true').reduce((n,g)=>n+g.cps.length,0).toLocaleString()} 字。`;up();$('#nG',d).addEventListener('click',e=>{const b=e.target.closest('.chip');if(b){b.setAttribute('aria-pressed',b.getAttribute('aria-pressed')!=='true');up()}})},
  onOk:async d=>{const gs=$$('#nG .chip[aria-pressed=true]',d).map(b=>b.dataset.v);await createWork($('#dN',d).value.trim()||'無題のフォント',gs);if(!mem.get('tour',false))setTimeout(startTour,350)}}));
$('#eHome').addEventListener('click',goHome);
{const n=$('#eName');n.addEventListener('change',()=>{const v=n.value.trim();if(v)commit('名前の変更',{title:v.slice(0,LIM.title)});n.value=A.doc.title;document.title=A.doc.title+' — Glyphia'});n.addEventListener('keydown',e=>{if(e.isComposing)return;if(e.key==='Enter')n.blur();if(e.key==='Escape'){n.value=A.doc.title;n.blur()}})}

/* 画面の切り替え */
function setView(v){
  if(v==='edit'&&A.cur==null){toast('先に、作る文字を選んでください');v='list'}
  endDraw();A.view=v;for(const[k,a,b]of[['list','#vList','#oList'],['edit','#vEdit','#oEdit'],['test','#vTest','#oTest']]){$(a).hidden=k!==v;$(b).hidden=k!==v}
  $('#strip').hidden=v!=='edit';$$('#views .chip').forEach(b=>b.setAttribute('aria-pressed',b.dataset.view===v));$$('#vtabs button').forEach(b=>b.dataset.view===v?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));$('#ed').classList.remove('pn-open');
  panel();if(v==='edit'){strip();if(V.fit)fitView();paint();cv.focus({preventScroll:true})}if(v==='test')openTest();if(v==='list'&&A.cur!=null)cellAt(A.cur)?.scrollIntoView({block:'nearest'});
}
for(const s of['#views','#vtabs'])$(s).addEventListener('click',e=>{const b=e.target.closest('[data-view]');if(b)setView(b.dataset.view)});

/* 版にする内容。live が真なら画面にあるもの、偽なら保存してあるもの */
async function snapOf(id,live){const d=live&&A.id===id?A.doc:checkDoc((await readWork(id)).doc)?.doc;if(!d)return null;const{at,...rest}=d,m=metaOf(id,d);return{at,title:d.title,info:`${m.n} / ${m.all} 字`,thumb:m.thumb,data:JSON.stringify(rest),refs:[...new Set(imgsOf(d))]}}
/* 編集できるタブを 1 つにし、版の履歴を残す（../keep.js） */
Keep?.init({
  app:'glyphia',toast,current:()=>A.id?{doc:A.id,name:A.doc.title}:null,save,
  snap:snapOf,
  reload:id=>openWork(id),home:goHome,pic:t=>{const s=document.createElement('span');s.innerHTML=thumbSVG(t);return s.firstElementChild},stop:()=>endDraw(),
  restore:async({doc:id,title,data},copy)=>{const c=checkDoc({...JSON.parse(data),at:Date.now()});if(!c)return false;const nid=copy?rid():id,d=copy?{...c.doc,title:(title+' の版').slice(0,LIM.title)}:c.doc;await putWork(nid,d,{undo:[],redo:[]});if(copy)await goHome();return openWork(nid)},
});
