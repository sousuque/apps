/* 写真からの取り込み：1 写真を選ぶ → 2 用紙を確かめる → 3 文字を確かめる。「取り込む」を押すまで、作品は変わらない */
let IM=null; // { step, files, cur, view, items, sel, d, sm, filter, keep, gen }
const imBox=$('#im'),PHOTOS=20;
const WHY={marks:'四隅の印が見つかりません。「写真と四隅」で、4 つの丸を印の中心に合わせてください。',code:'用紙の番号を読めません。右の欄で、用紙と向きを選んでください。',unknown:'この作品で作った用紙ではありません。右の欄で、用紙を選んでください。',coarse:'写真が粗すぎます。もっと近づいて、紙が大きく写るように撮り直してください。'};
function openImport(files){
  if(!A.doc||phoneOnly('写真の取り込み'))return;if(IM){if(files)addPhotos(files);return}
  endDraw();IM={step:1,files:[],cur:0,view:'flat',items:[],sel:null,d:0,sm:50,filter:'all',keep:false,gen:0,busy:false};imBox.hidden=false;$('#ed').inert=true;imStep(1);$('#imO').focus();if(files)addPhotos(files);
}
function closeImport(){if(!IM)return;stopJobs();IM=null;imBox.hidden=true;$('#ed').inert=false;for(const s of['#imL','#imP','#imG','#imQ'])$(s).innerHTML='';$('#lScan').focus()}
$('#lScan').addEventListener('click',()=>openImport());$('#imO').addEventListener('click',()=>$('#fPhoto').click());$('#fPhoto').addEventListener('change',e=>{const L=[...e.target.files];e.target.value='';if(L.length)openImport(L)});
$('#imX').addEventListener('click',()=>{if(!IM.items.length&&!IM.files.length)return closeImport();dialog({title:'取り込みをやめる',confirm:true,body:'<p>確かめた内容は残りません。作品は変わっていません。写真のファイルは消えません。</p>',cancel:'続ける',ok:'やめる',onOk:()=>closeImport()})});
$('#imB').addEventListener('click',()=>{if(IM.busy)return;imStep(IM.step-1)});$('#imN').addEventListener('click',()=>{if(IM.busy)return;IM.step===3?commitImport():imStep(IM.step+1)});
function imStep(n){
  if(n===3)makeItems();IM.step=n;for(const k of[1,2,3])$('#im'+k).hidden=k!==n;$$('#imS li').forEach((e,i)=>i+1===n?e.setAttribute('aria-current','step'):e.removeAttribute('aria-current'));$('#imB').hidden=n===1;$('#imN').hidden=n===1&&!IM.files.length;
  if(n===2)drawPhotos();if(n===3)drawItems();imNext();
}
/** 右上のボタンの文と、押せるかどうか */
function imNext(){
  const b=$('#imN');if(!IM)return;if(IM.step===1){b.textContent='次へ';b.disabled=false}
  if(IM.step===2){const n=IM.files.reduce((s,f)=>s+(f.st==='ok'?f.cells.filter(c=>c.c.length).length:0),0),wait=IM.files.some(f=>f.st==='wait'||f.st==='read');b.textContent=wait?'読み取っています…':`次へ（${n} 字）`;b.disabled=wait||!n}
  if(IM.step===3){const n=IM.items.filter(t=>t.on&&t.c.length).length;b.textContent=IM.busy?'取り込んでいます…':`${n} 字を取り込む`;b.disabled=IM.busy||!n}
}

/* ---------- 1・2 写真と用紙 ---------- */
function addPhotos(files){
  const L=files.filter(f=>f.type.startsWith('image/')||/\.(jpe?g|png|webp|avif|bmp|gif|hei[cf])$/i.test(f.name)),pdf=files.some(f=>/\.pdf$/i.test(f.name));
  if(pdf)toast('PDF は読めません。画像（JPEG・PNG）で保存し直してください',true);else if(!L.length)toast('写真か画像のファイルを選んでください');
  const room=PHOTOS-IM.files.length;if(L.length>room)toast(`一度に取り込める写真は ${PHOTOS} 枚までです`);
  for(const f of L.slice(0,room))IM.files.push({id:rid(),name:f.name,file:f,st:'wait'});if(!IM.files.length)return;
  if(IM.step!==2)imStep(2);else drawPhotos();pump();
}
/* 1 枚ずつ読む。元の大きさの画像は、読み終えたら手放す */
let pumping=false;
async function pump(){
  if(pumping)return;pumping=true;
  try{for(;;){const me=IM,f=IM&&IM.files.find(f=>f.st==='wait');if(!f)break;f.st='read';f.p=0;f.err='';drawPhotos();
    try{
      const P=await openPhoto(f.file);if(IM!==me)break;f.view=P.view;f.vf=P.vf;f.W=P.W;f.H=P.H;
      const r=await job('read',{g:P.g,W:P.W,H:P.H,corners:f.corners,turn:f.turnSet,page:f.pageSet,sheets:A.doc.sheets,d:me.d,sm:me.sm},{move:[P.g.buffer],tick:t=>{f.p=t;if(IM===me)drawPhotos(true)}});
      if(IM!==me)break;if(!me.files.includes(f)||f.st!=='read')continue;
      Object.assign(f,{st:r.ok?'ok':'bad',why:r.why,quad:r.quad||f.quad||null,turn:r.turn,code:r.code,page:r.page||f.pageSet||null,dots:r.dots,bent:r.bent,bend:r.bend,res:r.res,th:r.th,blur:r.blur,cells:r.cells||[],flatG:r.flat,flat:r.flat&&halfPage(r.flat)});
      if(!f.quad)f.quad=[[.12,.1],[.88,.1],[.88,.9],[.12,.9]].map(([x,y])=>({x:x*f.W,y:y*f.H}));
    }catch(e){if(IM!==me)break;if(!(e instanceof Say))console.warn(e);f.st='err';f.err=e instanceof Say?e.message:'読み取れませんでした'}
    if(IM.files[IM.cur]===f&&f.why==='marks')IM.view='photo';drawPhotos();
  }}finally{pumping=false;if(IM&&IM.files.some(f=>f.st==='wait'))pump()}
}
/* まっすぐに直した用紙は、明るさだけの形で持ち、画面には半分の大きさの絵を使う（枚数が多いと、メモリが足りなくなるため） */
function halfPage(g){const c=grayCanvas(g,PAPER.w*PAGE_PPM,PAPER.h*PAGE_PPM),h=document.createElement('canvas');h.width=c.width/2;h.height=c.height/2;const x=h.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(c,0,0,h.width,h.height);c.width=0;return h}
/** 四隅・向き・用紙を直したあと、もう一度読む */
function reread(f,p){Object.assign(f,p,{st:'wait'});drawPhotos();pump()}
const pageName=p=>`${p.name}${p.pages>1?` ${p.page+1}/${p.pages}`:''}（${SHEETS[p.kind].name}）`;
const PST={wait:'待っています',read:'読み取っています',ok:'',bad:'確かめてください',err:'開けません'};
function drawPhotos(light){
  if(!IM||IM.step!==2)return;IM.cur=clamp(IM.cur,0,IM.files.length-1);
  $('#imL').innerHTML=IM.files.map((f,i)=>{const n=f.cells?f.cells.filter(c=>c.c.length).length:0,t=f.st==='ok'?`${pageName(f.page)}　${n} 字`:f.st==='read'?`${PST.read} ${Math.round((f.p||0)*100)}%`:PST[f.st];return`<button class="ph ${f.st}" type="button" role="option" aria-selected="${i===IM.cur}" data-i="${i}"><b>${esc(f.name)}</b><small>${esc(t)}</small>${f.st==='bad'||f.st==='err'?'<i class="mk">!</i>':f.st==='ok'?'<i class="mk">✓</i>':''}</button>`}).join('')+'<button class="btn sm" type="button" id="imAdd">写真を足す</button>';
  $('#imAdd').addEventListener('click',()=>$('#fPhoto').click());imNext();if(light)return;
  const f=IM.files[IM.cur],P=$('#imP');$$('#imM .chip').forEach(b=>{b.setAttribute('aria-pressed',b.dataset.v===IM.view);b.disabled=b.dataset.v==='flat'?!f?.flat:!f?.view});drawPhoto();if(!f){P.innerHTML='';return}
  const sel=f.page||f.pageSet,kind=sel?.kind??f.kindSet??0,opts=[...GROUPS.map((g,i)=>[groupSheet(i,kind),g.name]),...A.doc.sheets.filter(s=>s.kind===kind).map(s=>[s,`選んだ字 ${s.chars.slice(0,6).map(chr).join('')}…（${s.chars.length} 字）`])].flatMap(([s,n])=>pagesOf(s,n)),cur=sel&&opts.findIndex(p=>p.id===sel.id&&p.page===sel.page);
  const note=[f.st==='bad'?WHY[f.why]:'',f.st==='err'?f.err:'',f.st==='ok'&&!f.bent?'紙が曲がっているか、黒い点が隠れているかもしれません。文字の位置を確かめてください。':'',f.st==='ok'&&f.res<8?'写真が少し粗いため、細い線がかすれることがあります。':''].filter(Boolean);
  P.innerHTML=`<div class="inner"><b class="fn">${esc(f.name)}</b>${note.map(t=>`<p class="hint${f.st==='err'?' err-t':''}">${esc(t)}</p>`).join('')}${f.view&&f.st!=='err'?`<div class="sub">枠の大きさ</div><div class="chips" id="uK">${SHEETS.map(s=>`<button class="chip" type="button" data-v="${s.k}" aria-pressed="${s.k===kind}">${s.name}</button>`).join('')}</div><label class="fl" style="margin-top:12px"><span>用紙</span><select class="sel" id="uS"><option value="">選んでください</option>${opts.map((p,i)=>`<option value="${i}" ${i===cur?'selected':''}>${esc(p.name)}${p.pages>1?` ${p.page+1}/${p.pages}`:''}</option>`).join('')}</select></label><div class="row"><button class="btn sm" type="button" id="uT">90° 回す</button><button class="btn sm" type="button" id="uA">自動で読み直す</button></div>`:''}${f.dots&&f.st==='ok'?`<dl class="kv" style="margin-top:18px"><dt>細かさ</dt><dd>1 mm = ${f.res.toFixed(1)} 画素</dd><dt>ゆがみの点</dt><dd>${f.dots[0]} / ${f.dots[1]}</dd><dt>書いた字</dt><dd>${f.cells.filter(c=>c.c.length).length} / ${f.cells.length}</dd></dl>`:''}<div class="links"><button class="link del" type="button" id="uD">この写真を外す</button></div></div>`;
  const busy=f.st==='wait'||f.st==='read';for(const s of['#uK','#uS','#uT','#uA'])$$(s==='#uK'?'#uK .chip':s,P).forEach(b=>b.disabled=busy);
  $('#uD').addEventListener('click',()=>{IM.files.splice(IM.files.indexOf(f),1);if(f.st==='read')stopJobs();if(!IM.files.length)return imStep(1);drawPhotos()});
  $('#uK')?.addEventListener('click',e=>{const b=e.target.closest('.chip');if(!b||+b.dataset.v===kind)return;const k=+b.dataset.v,s=sel&&sel.id<GROUPS.length?pagesOf(groupSheet(sel.id,k),GROUPS[sel.id].name)[0]:null;if(s)reread(f,{pageSet:s,turnSet:f.turn,corners:f.quad});else{f.kindSet=k;f.page=null;drawPhotos()}});
  $('#uS')?.addEventListener('change',e=>{const p=opts[+e.target.value];if(e.target.value!==''&&p)reread(f,{pageSet:p,turnSet:f.turn,corners:f.quad})});
  $('#uT')?.addEventListener('click',()=>reread(f,{turnSet:((f.turn||0)+3)%4,corners:f.quad,pageSet:f.pageSet||f.page||undefined}));
  $('#uA')?.addEventListener('click',()=>reread(f,{corners:undefined,turnSet:undefined,pageSet:undefined,quad:null}));
}
$('#imL').addEventListener('click',e=>{const b=e.target.closest('.ph');if(!b)return;IM.cur=+b.dataset.i;const f=IM.files[IM.cur];IM.view=f.why==='marks'||!f.flat?'photo':'flat';drawPhotos()});
pick($('#imM'),v=>{IM.view=v;drawPhoto()});
/* 用紙の絵。四隅は引いて直せる */
const imC=$('#imC');let imV=null,imDrag=null;
function drawPhoto(){
  if(!IM||IM.step!==2)return;const f=IM.files[IM.cur],r=imC.parentElement.getBoundingClientRect(),dp=devicePixelRatio||1,W=r.width,H=r.height;if(!W)return;imC.width=W*dp;imC.height=H*dp;const x=imC.getContext('2d');x.setTransform(dp,0,0,dp,0,0);x.fillStyle=COL.ph;x.fillRect(0,0,W,H);
  const photo=IM.view==='photo',src=f&&(photo?f.view:f.flat||f.view);if(!src){x.fillStyle=COL.ink;x.globalAlpha=.6;x.font=`300 14px ${getComputedStyle(document.body).fontFamily}`;x.textAlign='center';x.fillText(f?(f.st==='err'?'':'読み込み中…'):'',W/2,H/2);x.globalAlpha=1;imV=null;return}
  const top=56,k=Math.min((W-48)/src.width,(H-top-24)/src.height),ox=(W-src.width*k)/2,oy=top+(H-top-24-src.height*k)/2;x.imageSmoothingQuality='high';x.drawImage(src,ox,oy,src.width*k,src.height*k);imV={ox,oy,k:k*(photo?f.vf:1),photo};
  if(photo&&f.quad){const P=f.quad.map(q=>[ox+q.x*imV.k,oy+q.y*imV.k]);x.beginPath();P.forEach((p,i)=>i?x.lineTo(...p):x.moveTo(...p));x.closePath();x.lineWidth=3;x.strokeStyle=COL.bg;x.stroke();x.lineWidth=1;x.strokeStyle=COL.acc;x.stroke();P.forEach(p=>{x.beginPath();x.arc(p[0],p[1],9,0,7);x.lineWidth=4;x.strokeStyle=COL.bg;x.stroke();x.lineWidth=2;x.strokeStyle=COL.acc;x.stroke()})}
  else if(!photo&&f.st==='ok'&&f.page){const S=SHEETS[f.page.kind],u=src.width/PAPER.w*k;x.strokeStyle=COL.acc;x.lineWidth=1;f.cells.forEach(c=>{if(!c.c.length)return;const b=boxAt(S,c.i);x.strokeRect(ox+b.x*u,oy+b.y*u,S.box*u,S.box*u)})}
}
imC.addEventListener('pointerdown',e=>{const f=IM?.files[IM.cur];if(!imV?.photo||!f?.quad||f.st==='read'||f.st==='wait')return;const r=imC.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top,D=f.quad.map(q=>Math.hypot(imV.ox+q.x*imV.k-x,imV.oy+q.y*imV.k-y)),i=D.indexOf(Math.min(...D));if(D[i]>(e.pointerType==='touch'?36:22))return;imC.setPointerCapture(e.pointerId);f.quad=f.quad.map(q=>({x:q.x,y:q.y}));imDrag={f,i,dx:x-(imV.ox+f.quad[i].x*imV.k),dy:y-(imV.oy+f.quad[i].y*imV.k)}});
imC.addEventListener('pointermove',e=>{if(!imDrag)return;const r=imC.getBoundingClientRect(),{f,i,dx,dy}=imDrag;f.quad[i]={x:clamp((e.clientX-r.left-dx-imV.ox)/imV.k,0,f.W-1),y:clamp((e.clientY-r.top-dy-imV.oy)/imV.k,0,f.H-1)};drawPhoto()});
/* 四隅は、並びを時計回りにそろえてから読み直す。向きと用紙は、番号が読めればそれに従う */
for(const t of['pointerup','pointercancel'])imC.addEventListener(t,()=>{if(!imDrag)return;const{f}=imDrag;imDrag=null;if(!IM)return;const cx=f.quad.reduce((s,q)=>s+q.x,0)/4,cy=f.quad.reduce((s,q)=>s+q.y,0)/4,Q=[...f.quad].sort((p,q)=>Math.atan2(p.y-cy,p.x-cx)-Math.atan2(q.y-cy,q.x-cx));reread(f,{corners:Q,quad:Q,turnSet:undefined,pageSet:f.pageSet})});
new ResizeObserver(()=>drawPhoto()).observe(imC.parentElement);

/* ---------- 3 文字 ---------- */
/* 用紙が変わっていなければ、直した割り当てを残す */
function makeItems(){
  const old=new Map(IM.items.map(t=>[t.key,t])),L=[];
  for(const f of IM.files)if(f.st==='ok')for(const c of f.cells){const key=f.id+':'+c.i,o=old.get(key);L.push(o&&o.crop===c.crop?o:{key,f,i:c.i,cp:c.cp,crop:c.crop,c:c.c,cut:c.cut,on:c.c.length>0})}
  IM.items=L;const last=new Map();for(const t of L)if(t.on){if(!old.has(t.key)&&last.has(t.cp))last.get(t.cp).on=false;last.set(t.cp,t)}
  if(IM.keep)for(const t of L)if(!old.has(t.key)&&hasShape(G(t.cp)))t.on=false;if(!L.includes(IM.sel))IM.sel=L.find(t=>t.on)||null;
}
const same=t=>IM.items.filter(o=>o!==t&&o.cp===t.cp&&o.c.length);
/** 入れる・入れない。同じ字は 1 つだけ入れられる */
function setOn(t,on){t.on=on&&t.c.length>0;if(t.on)for(const o of same(t))if(o.on){o.on=false;cardUp(o)}cardUp(t);imNext()}
const visible=t=>IM.filter==='all'?t.c.length>0:IM.filter==='check'?t.c.length>0&&(t.cut||same(t).length>0||!t.on):!t.c.length;
function cardHTML(t){const has=t.c.length>0,re=has&&hasShape(G(t.cp));return`<div class="it ${has?t.on?'on':'off':'none'}" data-k="${t.key}" role="option" tabindex="-1" draggable="${has}" aria-selected="${t===IM.sel}" aria-label="${esc(nameOf(t.cp))}${has?t.on?'　入れる':'　入れない':'　空欄'}"><span class="cl">${t.cp===0x5c?'<span class="bs">\\</span>':esc(chr(t.cp))}${HINT.has(t.cp)?` ${HINT.get(t.cp)}`:''}</span>${has?`<svg class="g" viewBox="${vbOf(t.cp)}" aria-hidden="true"><path d="${pathD(t.c)}"/></svg><input type="checkbox" tabindex="-1" ${t.on?'checked':''} aria-label="入れる" title="入れる・入れない">`:smpHTML(t.cp)}${t.cut?'<i class="mk" title="枠からはみ出しています">!</i>':re&&t.on?'<i class="re" title="今の字と置きかえる">替</i>':''}</div>`}
const cardOf=t=>$(`#imG [data-k="${t.key}"]`);
function cardUp(t){const e=cardOf(t);if(e)e.outerHTML=cardHTML(t)}
function drawItems(){
  if(!IM||IM.step!==3)return;const n=k=>IM.items.filter(t=>{const f=IM.filter;IM.filter=k;const v=visible(t);IM.filter=f;return v}).length,ex=IM.items.filter(t=>t.c.length&&hasShape(G(t.cp))).length;
  $('#im3o').innerHTML=`<div class="chips" id="vF">${[['all','書いた字'],['check','確かめる字'],['none','空欄']].map(([k,t])=>`<button class="chip" type="button" data-v="${k}" aria-pressed="${IM.filter===k}">${t} ${n(k)}</button>`).join('')}</div><i class="vs"></i><div id="vA">${sliderHTML('vD','濃さ',-50,50,IM.d,0)+sliderHTML('vS','なめらかさ',0,100,IM.sm,50)}</div>${ex?`<i class="vs"></i><div class="chips" id="vK" role="group" aria-label="すでに形のある字"><button class="chip" type="button" data-v="0" aria-pressed="${!IM.keep}">今の字と置きかえる ${ex}</button><button class="chip" type="button" data-v="1" aria-pressed="${IM.keep}">今の字を残す</button></div>`:''}<span class="sp"></span><span class="tip" id="vT"></span>`;
  pick($('#vF'),v=>{IM.filter=v;drawItems()});wireSlider($('#vD'),null,v=>{IM.d=v;retrace()});wireSlider($('#vS'),null,v=>{IM.sm=v;retrace()});
  if(ex)pick($('#vK'),v=>{IM.keep=v==='1';const last=new Map();for(const t of IM.items)if(t.c.length&&hasShape(G(t.cp))){t.on=!IM.keep;if(t.on){if(last.has(t.cp))last.get(t.cp).on=false;last.set(t.cp,t)}}drawItems()});
  $('#imG').innerHTML=IM.files.filter(f=>f.st==='ok').map(f=>{const L=IM.items.filter(t=>t.f===f&&visible(t));return L.length?`<section class="gsec"><h3>${esc(pageName(f.page))}<small>${esc(f.name)}</small></h3><div class="cells">${L.map(cardHTML).join('')}</div></section>`:''}).join('')||`<p class="empty">${IM.filter==='check'?'確かめる字はありません。':IM.filter==='none'?'空欄はありません。':'書いた字が見つかりません。'}</p>`;
  itemPanel();imNext();
}
function pickItem(t,focus){const o=IM.sel;IM.sel=t;if(o&&o!==t)cardUp(o);if(t)cardUp(t);itemPanel();const e=t&&cardOf(t);if(e){e.tabIndex=0;if(focus){e.focus();e.scrollIntoView({block:'nearest'})}}}
const itemAt=e=>{const c=e.target.closest('.it');return c&&IM.items.find(t=>t.key===c.dataset.k)};
$('#imG').addEventListener('click',e=>{const t=itemAt(e);if(!t)return;if(e.target.matches('input'))setOn(t,!t.on);pickItem(t,true)});
$('#imG').addEventListener('dblclick',e=>{const t=itemAt(e);if(t&&!e.target.matches('input'))setOn(t,!t.on)});
$('#imG').addEventListener('keydown',e=>{const t=itemAt(e);if(!t||e.ctrlKey||e.metaKey||e.altKey)return;const L=$$('.it',$('#imG')),i=L.findIndex(x=>x.dataset.k===t.key);let n=null;
  if(e.key==='ArrowRight')n=L[i+1];else if(e.key==='ArrowLeft')n=L[i-1];else if(e.key==='ArrowDown'||e.key==='ArrowUp'){const w=Math.max(1,Math.round(L[0].parentElement.clientWidth/L[0].offsetWidth));n=L[i+(e.key==='ArrowDown'?w:-w)]}else if(e.key===' '){e.preventDefault();setOn(t,!t.on);cardOf(t)?.focus();itemPanel();return}else if(e.key==='Enter'){e.preventDefault();$('#qC')?.focus();return}else return;
  e.preventDefault();if(n)pickItem(IM.items.find(x=>x.key===n.dataset.k),true)});
/* ほかの枠へ引くと、文字を入れ替える */
let dragT=null;$('#imG').addEventListener('dragstart',e=>{dragT=itemAt(e);if(dragT){e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',chr(dragT.cp))}});
$('#imG').addEventListener('dragover',e=>{const c=e.target.closest('.it');if(dragT&&c){e.preventDefault();$$('.it.into',$('#imG')).forEach(x=>x.classList.remove('into'));c.classList.add('into')}});
$('#imG').addEventListener('dragend',()=>{dragT=null;$$('.it.into',$('#imG')).forEach(x=>x.classList.remove('into'))});$('#imG').addEventListener('drop',e=>{const t=itemAt(e);if(!dragT||!t)return;e.preventDefault();const a=dragT;dragT=null;if(a!==t){swapChars(a,t);pickItem(a)}});
/** 枠の中身はそのままで、割り当てる文字を入れ替える。輪郭は、枠の高さの違う字（英数字とかな）のときだけ作り直す */
async function swapChars(a,b){const x=a.cp,y=b.cp;await assign(a,y,true);await assign(b,x,true);for(const t of[a,b])if(t.on)setOn(t,true);drawItems()}
async function assign(t,cp,quiet){
  const move=isProp(t.cp)!==isProp(cp);t.cp=cp;if(move&&t.crop){const[r]=await job('trace',{list:[{crop:t.crop,cp,th:t.f.th,blur:t.f.blur}],d:IM.d,sm:IM.sm});if(!IM)return;t.c=r.c;t.cut=r.cut}
  if(!quiet){setOn(t,true);drawItems()}
}
function itemPanel(){
  const t=IM.sel,Q=$('#imQ');if(!t){Q.innerHTML='<div class="inner"><p class="hint">字を選ぶと、元の画像と割り当てを確かめられます。</p></div>';return}
  const S=same(t),g=G(t.cp),has=t.c.length>0;
  Q.innerHTML=`<div class="inner"><canvas class="crop" id="qP" role="img" aria-label="元の画像と輪郭"></canvas>${has?`<div class="g2" style="margin-top:12px"><label class="fl"><span>この字を</span><input class="tf" id="qC" value="${esc(chr(t.cp))}" maxlength="8" spellcheck="false" autocomplete="off" aria-label="割り当てる文字"></label><span class="nm2">${esc(HINT.get(t.cp)||'')}<br>U+${hex(t.cp)}</span></div><div class="row"><button class="btn sm" type="button" id="qO">${t.on?'入れない':'入れる'}</button></div>`:'<p class="hint">空欄です。書いてあるのに空欄になるときは、「濃さ」を上げてください。</p>'}${t.cut?'<p class="hint">枠からはみ出しています。切れていないか確かめてください。</p>':''}${S.length?`<div class="sub">同じ字がほかに ${S.length} つ（入れる 1 つを選ぶ）</div><div class="cmp">${[t,...S].map(o=>`<button type="button" data-s="${o.key}" aria-pressed="${o.on}"><svg class="g" viewBox="${vbOf(o.cp)}"><path d="${pathD(o.c)}"/></svg></button>`).join('')}</div>`:''}${has&&hasShape(g)?`<div class="sub">今の字</div><div class="cmp"><span>${glyphSVG(t.cp,g)}</span></div>`:''}</div>`;
  const c=$('#qP'),N=TR+mgOf(SHEETS[t.f.page.kind])*2,k=2;c.width=c.height=N;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,N,N);if(t.crop)x.drawImage(grayCanvas(t.crop.ink.map(v=>255-v),t.crop.w,t.crop.h),t.crop.x,t.crop.y);
  {const mg=(N-TR)/2,u=TR/1000;x.strokeStyle='#c5c9cf';x.lineWidth=1;x.strokeRect(mg+.5,mg+.5,TR-1,TR-1);if(has){x.save();x.translate(mg,mg+cellOf(t.cp).y1*u);x.scale(u,-u);x.lineWidth=k/u;x.strokeStyle='#0a7f9e';x.stroke(path2(t.c));x.restore()}}
  $('#qO')?.addEventListener('click',()=>{setOn(t,!t.on);itemPanel()});$$('[data-s]',Q).forEach(b=>b.addEventListener('click',()=>{setOn(IM.items.find(o=>o.key===b.dataset.s),true);itemPanel()}));
  $('#qC')?.addEventListener('change',e=>{const s=[...e.target.value.trim()],cp=s[s.length-1]?.codePointAt(0);if(!cp||cp===t.cp){e.target.value=chr(t.cp);return}if(!GROUP_OF.has(cp)&&!canAdd(cp)){toast('この文字には割り当てられません');e.target.value=chr(t.cp);return}assign(t,cp)});
}
/* 濃さか、なめらかさを変えたら、裏で順に作り直す。選んでいる字を先にする */
async function retrace(){
  const me=IM,gen=++me.gen,L=me.items.filter(t=>t.crop).sort((a,b)=>(b===me.sel)-(a===me.sel)),tip=t=>{const e=$('#vT');if(e)e.textContent=t};
  for(let i=0;i<L.length;){const part=L.slice(i,i+(i?8:1));i+=part.length;let R;try{R=await job('trace',{list:part.map(t=>({crop:t.crop,cp:t.cp,th:t.f.th,blur:t.f.blur})),d:me.d,sm:me.sm})}catch{return}
    if(IM!==me||me.gen!==gen)return;part.forEach((t,k)=>{const was=t.c.length;t.c=R[k].c;t.cut=R[k].cut;if(!t.c.length)t.on=false;else if(!was&&!same(t).some(o=>o.on))t.on=true;cardUp(t);if(t===me.sel)itemPanel()});tip(`形を作り直しています ${Math.round(i/L.length*100)}%`)}
  tip('');drawItems();
}
/* 作品に入れる。画像を先に端末へ置き、字は 1 回の変更でまとめて入れる */
async function commitImport(){
  const me=IM,L=me.items.filter(t=>t.on&&t.c.length),b=$('#imN');if(!L.length||me.busy)return;me.busy=true;imNext();for(const s of['#imX','#imB'])$(s).disabled=true;$('#im3').inert=true;
  try{
    const glyphs={},scans=[...A.doc.scans];
    for(const[i,t]of L.entries()){const img=await putImg(await cropBlob(t.crop)),im={img,x:t.crop.x,y:t.crop.y,mg:t.crop.mg,th:+t.f.th.toFixed(4),blur:+t.f.blur.toFixed(3),d:me.d,sm:me.sm};glyphs[hex(t.cp)]={c:t.c,src:{kind:'sheet',im},...(t.cut?{cut:1}:{})};if(i%10===9)b.textContent=`取り込んでいます… ${Math.round(i/L.length*100)}%`}
    for(const f of new Set(L.map(t=>t.f))){const img=await putImg(await toBlob(grayCanvas(f.flatG,PAPER.w*PAGE_PPM,PAPER.h*PAGE_PPM),'image/jpeg',.82));if(!scans.some(s=>s.img===img))scans.push({img,name:pageName(f.page),at:Date.now()})}
    const set=withChars(L.map(t=>t.cp));if(!set)throw new Say(`文字は ${MAX_CHARS.toLocaleString()} 字までです`);
    commit(`${L.length} 字を取り込む`,{glyphs,scans:scans.slice(-LIM.scans),set});A.filter='all';closeImport();setView('list');renderList();counts();toast(`${L.length} 字を取り込みました`);
  }catch(e){if(!(e instanceof Say))console.warn(e);toast(e instanceof Say?e.message:'取り込めませんでした（ブラウザの保存領域が足りない可能性があります）',true)}
  finally{for(const s of['#imX','#imB'])$(s).disabled=false;$('#im3').inert=false;if(IM){IM.busy=false;imNext()}}
}

/* 取り込んだ用紙を見る。もう一度取り込むこともできる */
async function scansDialog(){
  const L=[...A.doc.scans].reverse(),urls=[];dialog({title:'取り込んだ用紙',sub:`${L.length} 枚`,cls:'wide',cancel:'',ok:'閉じる',body:L.length?`<div class="scans">${L.map((s,i)=>`<figure><img alt="${esc(s.name)}" data-i="${i}"><figcaption>${esc(s.name)}<small>${when(s.at)}</small><button class="link" type="button" data-r="${i}">もう一度取り込む</button></figcaption></figure>`).join('')}</div>`:'<p>まだ、用紙を取り込んでいません。</p>'});
  for(const[i,s]of L.entries()){const b=await getImg(s.img).catch(()=>null),e=$(`.scans img[data-i="${i}"]`,dlg);if(!e)break;if(b){const u=URL.createObjectURL(b);urls.push(u);e.src=u}else e.replaceWith('画像がありません')}
  dlg.addEventListener('close',()=>urls.forEach(u=>URL.revokeObjectURL(u)),{once:true});
  $$('[data-r]',dlg).forEach(b=>b.addEventListener('click',async()=>{const s=L[+b.dataset.r],f=await getImg(s.img);if(!f)return;dlg.close();openImport([new File([f],s.name+'.jpg',{type:'image/jpeg'})])}));
}
/* 画面のどこに落としても受け取る */
{let n=0;const has=e=>A.id&&!dlg.open&&[...(e.dataTransfer?.types||[])].includes('Files'),off=()=>{n=0;$('#dropov').hidden=true};
  addEventListener('dragenter',e=>{if(!has(e))return;e.preventDefault();n++;$('#dropov').hidden=false});addEventListener('dragover',e=>{if(has(e))e.preventDefault()});addEventListener('dragleave',e=>{if(has(e)&&--n<=0)off()});
  addEventListener('drop',e=>{if(!e.dataTransfer?.files.length)return;e.preventDefault();off();if(A.id&&!dlg.open)openImport([...e.dataTransfer.files])})}
