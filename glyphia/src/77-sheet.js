/* 記入用紙を作る */
/* 紙面の文字を画像に描く。ppm は 1 mm の画素数 */
function sheetLayer(p,ppm,c=document.createElement('canvas')){
  c.width=Math.round(PAPER.w*ppm);c.height=Math.round(PAPER.h*ppm);const x=c.getContext('2d',{willReadFrequently:true}),F=getComputedStyle(document.documentElement).getPropertyValue('--font')||'sans-serif';x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.textBaseline='alphabetic';
  for(const t of sheetTexts(p)){x.font=`500 ${t.s*ppm}px ${t.mono?'Consolas,monospace':F}`;x.textAlign=t.a||'left';x.fillStyle=`rgb(${[0,0,0].fill(Math.round(255*(1-t.g)))})`;x.fillText(t.t,t.x*ppm,t.y*ppm)}return c;
}
function sheetPreview(p,c,w){const k=w/PAPER.w*2;sheetLayer(p,k,c);const x=c.getContext('2d'),{rects,dots}=sheetShapes(p);for(const[X,Y,W,H,g]of rects){x.fillStyle=`rgb(${[0,0,0].fill(Math.round(255*(1-g)))})`;x.fillRect(X*k,Y*k,Math.max(.5,W*k),Math.max(.5,H*k))}x.fillStyle='#000';for(const[X,Y,r]of dots){x.beginPath();x.arc(X*k,Y*k,r*k,0,7);x.fill()}}
/* 書体は、使う字の分だけ届く。描く前に読み込んでおく */
const sheetFont=async pages=>{try{await document.fonts.load('500 20px "Zen Kaku Gothic New"',[...new Set(pages.flatMap(p=>sheetTexts(p).map(t=>t.t)).join(''))].join(''))}catch(e){console.warn(e)}};
/** 選んだ範囲から、用紙の一覧を作る。mode = group・none・fix・sel・add。save が真なら、選んだ字の用紙を作品に残す */
function planSheets({mode,groups,kind},save){
  if(mode==='group')return GROUPS.flatMap((g,i)=>groups.includes(g.id)?pagesOf(groupSheet(i,kind),g.name):[]);
  const L=charsOf(A.doc.set),chars=mode==='sel'?picked():mode==='add'?L.filter(c=>A.doc.set.add.includes(c)):L.filter(c=>stateOf(G(c),c)===mode),cap=SHEETS[kind].cap*PAGES_MAX,out=[],list=[...A.doc.sheets];
  for(let i=0;i<chars.length;i+=cap){const part=chars.slice(i,i+cap);let s=list.find(s=>s.kind===kind&&s.chars.length===part.length&&s.chars.every((c,k)=>c===part[k]));if(!s){let id;do id=FREE_ID+Math.floor(Math.random()*(65536-FREE_ID));while(list.some(s=>s.id===id));s={id,kind,chars:part,made:Date.now()};list.push(s)}out.push(...pagesOf(s,'選んだ字'))}
  /* 印刷した紙は取り消せないので、用紙の記録は取り消しの対象にしない */
  if(save&&list.length!==A.doc.sheets.length){A.doc={...A.doc,sheets:list.slice(-LIM.sheets)};A.ver++;touch()}
  return out;
}
const phoneOnly=what=>{if(PHONE.matches&&matchMedia('(pointer:coarse)').matches){toast(`${what}は、パソコンかタブレットで使えます`);return true}return false};
function sheetDialog(){
  if(!A.doc||phoneOnly('用紙の作成'))return;const L=charsOf(A.doc.set),n=k=>L.filter(c=>stateOf(G(c),c)===k).length,sel=A.view==='list'?picked().length:0,cnt={group:GROUPS.length,none:n('none'),fix:n('fix'),sel,add:A.doc.set.add.length};
  const O={mode:sel>1?'sel':'group',groups:A.doc.set.groups.length?[...A.doc.set.groups]:GROUPS.map(g=>g.id),kind:mem.get('sheet',0)?1:0};
  const M=[['group','文字の組'],['none',`まだの字 ${cnt.none}`],['fix',`直す字 ${cnt.fix}`],['sel',`選んだ字 ${cnt.sel}`],['add',`足した字 ${cnt.add}`]];
  dialog({title:'記入用紙を作る',sub:'A4・PDF',cls:'wide',ok:'PDF を作る',body:`<div class="shd"><div><div class="sub">用紙にする字</div><div class="chips" id="sM">${M.map(([k,t])=>`<button class="chip" type="button" data-v="${k}" ${cnt[k]?'':'disabled'}>${t}</button>`).join('')}</div><div class="chips" id="sG">${GROUPS.map(g=>`<button class="chip" type="button" data-v="${g.id}">${g.name}</button>`).join('')}</div><div class="sub">枠の大きさ</div><div class="chips" id="sK">${SHEETS.map(s=>`<button class="chip" type="button" data-v="${s.k}">${s.name}（${s.box} mm）</button>`).join('')}</div><p class="hint" id="sN" aria-live="polite"></p><p class="hint">印刷の倍率は、100% でなくても読み取れます。</p><p class="hint">「が」や「っ」は、空けておいても、あとで元の字から作れます。</p></div><canvas id="sC" role="img" aria-label="用紙の見本"></canvas></div>`,
    setup:d=>{
      const up=()=>{$$('#sM .chip',d).forEach(b=>b.setAttribute('aria-pressed',b.dataset.v===O.mode));$$('#sG .chip',d).forEach(b=>b.setAttribute('aria-pressed',O.groups.includes(b.dataset.v)));$('#sG',d).hidden=O.mode!=='group';$$('#sK .chip',d).forEach(b=>b.setAttribute('aria-pressed',+b.dataset.v===O.kind));
        const P=planSheets(O);$('#sN',d).textContent=P.length?`${P.length} 枚、${P.reduce((s,p)=>s+p.chars.length,0)} 字。`:'字の組を選んでください。';$('button[type=submit]',d).disabled=!P.length;if(P[0]){sheetPreview(P[0],$('#sC',d),190);sheetFont([P[0]]).then(()=>dlg.open&&$('#sC')&&sheetPreview(P[0],$('#sC'),190))}};
      $('#sM',d).addEventListener('click',e=>{const b=e.target.closest('.chip');if(b){O.mode=b.dataset.v;up()}});$('#sG',d).addEventListener('click',e=>{const b=e.target.closest('.chip');if(b){const k=b.dataset.v;O.groups=O.groups.includes(k)?O.groups.filter(x=>x!==k):[...O.groups,k];up()}});$('#sK',d).addEventListener('click',e=>{const b=e.target.closest('.chip');if(b){O.kind=+b.dataset.v;mem.set('sheet',O.kind);up()}});up()},
    onOk:async()=>{
      const P=planSheets(O,true),say=t=>$('#dlgMsg').textContent=t,c=document.createElement('canvas'),out=[],ppm=300/25.4;await sheetFont(P);
      for(const[i,p]of P.entries()){say(`作っています… ${i+1} / ${P.length} 枚`);await new Promise(r=>setTimeout(r));sheetLayer(p,ppm,c);const w=c.width,h=c.height,g=new Uint8Array(w*h),x=c.getContext('2d');for(let y=0;y<h;y+=400){const n=Math.min(400,h-y),d=x.getImageData(0,y,w,n).data;for(let k=0,j=y*w;k<d.length;k+=4,j++)g[j]=d[k]}
        /* 画像はすぐに縮めて、大きなままためない */
        out.push({page:p,img:{w,h,z:await pressed(g)}})}
      const b=await makePDF(out,`${A.doc.info.family||A.doc.title} 記入用紙`);saveAs(new Blob([b],{type:'application/pdf'}),(A.doc.info.family||A.doc.title).replace(/[\\/:*?"<>|]/g,'_')+'-用紙.pdf');toast(`${P.length} 枚の用紙を作りました`)}});
}
$('#lSheet').addEventListener('click',sheetDialog);
