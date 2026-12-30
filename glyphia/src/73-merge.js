/* ほかの作品の字を、開いている作品にまとめる画面（仕様書の 15.4） */
/** 相手の作品を選ぶ */
async function mergeFrom(){
  if(!A.id||IM)return;endDraw();let L=[];try{L=(await listWorks()).filter(w=>w.id!==A.id&&w.n)}catch(e){console.warn(e)}if(!A.id)return;
  dialog({title:'ほかの作品の字を取り込む',ok:'',body:`<p class="hint">選んだ作品の字を、開いている「${esc(A.doc.title)}」に足します。選んだ作品は変わりません。</p>${L.length?`<div class="wks" id="wL">${L.map(w=>`<button type="button" data-id="${esc(w.id)}"><span class="th" aria-hidden="true">${thumbSVG(w.thumb)}</span><span><b>${esc(w.title)}</b><small>${w.n} / ${w.all} 字　${when(w.at)}</small></span></button>`).join('')}</div>`:'<p class="hint">この端末には、字のあるほかの作品がありません。</p>'}<div class="links"><button class="link" type="button" id="wF">作品ファイル（.glyp）から選ぶ…</button></div>`,
    setup:d=>{
      $('#wL',d)?.addEventListener('click',async e=>{const b=e.target.closest('[data-id]');if(!b)return;let c=null;try{c=checkDoc((await readWork(b.dataset.id)).doc)}catch(x){console.warn(x)}if(!c){$('#dlgMsg').textContent='この作品は読めませんでした。';return}if(dlg.open&&A.id)mergeDialog(c.doc)});
      $('#wF',d).addEventListener('click',()=>$('#fMerge').click());
    }});
}
async function mergeFile(file){
  const id=A.id;let w;try{if(file.size>ZMAX)throw new Error('大きすぎる');w=await unpackWork(new Uint8Array(await file.arrayBuffer()))}catch(e){console.warn(e);toast(`「${file.name}」を開けませんでした（Glyphia の作品ファイルではないか、壊れています）`,true);return}
  if(id&&A.id===id)mergeDialog(w.doc,w.imgs);
}
/** 字を見比べて選び、まとめる。imgs は、作品ファイルに入っていた画像 */
function mergeDialog(src,imgs){
  const id=A.id,doc=A.doc,ver=A.ver,L=mergeList(doc,src),of=s=>L.filter(q=>q.st===s),add=of('add'),diff=of('diff'),same=of('same').length;
  if(!add.length&&!diff.length){if(dlg.open)dlg.close();toast(same?'どの字も同じなので、取り込む字はありません':'取り込む作品に、形のある字がありません');return}
  const use=new Set(L.filter(q=>q.use).map(q=>q.cp)),T=esc(src.title),hasKern=src.kern.some(k=>k[2]);let kern=true;
  const only=q=>{const a=doc.glyphs[hex(q.cp)],b=src.glyphs[hex(q.cp)];return printOf({c:a.c})===printOf({c:b.c})},pic=(cp,g)=>glyphSVG(cp,g);
  const half=(q,v,g,t)=>`<button type="button" data-k="${hex(q.cp)}" data-v="${v}" aria-label="${esc(nameOf(q.cp))} ${t}" title="${esc(nameOf(q.cp))}　${t}">${pic(q.cp,g)}</button>`;
  const show=()=>{
    $$('#wA button').forEach(b=>b.setAttribute('aria-pressed',use.has(cpOf(b.dataset.k))));$$('#wD button').forEach(b=>b.setAttribute('aria-pressed',use.has(cpOf(b.dataset.k))===(b.dataset.v==='b')));
    const a=add.filter(q=>use.has(q.cp)).length,r=diff.filter(q=>use.has(q.cp)).length,m=mergeOf(doc,src,use,{kern});if($('#wK'))$('#wK').textContent=`字間も取り込む${kern&&m?`（${m.n} 組）`:''}`;
    $('#wN').textContent=!m?`文字は ${MAX_CHARS.toLocaleString()} 字までです。取り込む字を減らしてください。`:a||r?[a&&`${a} 字を足し`,r&&`${r} 字を置きかえ`].filter(Boolean).join('、')+'ます。':'取り込む字を選んでください。';$('#dlg button[type=submit]').disabled=!m||!(a||r);
  };
  const setAll=(Q,on)=>{for(const q of Q)on?use.add(q.cp):use.delete(q.cp);show()},two=(k,x,y)=>`<div class="links"><button class="link" type="button" data-all="${k}1">${x}</button><button class="link" type="button" data-all="${k}0">${y}</button></div>`;
  dialog({title:'字をまとめる',sub:`「${src.title}」から`,cls:'wide',ok:'取り込む',body:`${add.length?`<div class="sub">今の作品にない字 ${add.length}</div><div class="kn" id="wA" role="group" aria-label="今の作品にない字">${add.map(q=>`<button type="button" data-k="${hex(q.cp)}" aria-label="${esc(nameOf(q.cp))}" title="${esc(nameOf(q.cp))}">${pic(q.cp,src.glyphs[hex(q.cp)])}</button>`).join('')}</div>${two('a','すべて足す','すべて外す')}`:''}
      ${diff.length?`<div class="sub" style="margin-top:20px">両方にあって、形の違う字 ${diff.length}</div><p class="hint">左が今の字、右が「${T}」の字です。使うほうを押してください。</p><div class="kp" id="wD">${diff.map(q=>`<div role="group" aria-label="${esc(nameOf(q.cp))}">${half(q,'a',doc.glyphs[hex(q.cp)],'今の字')+half(q,'b',src.glyphs[hex(q.cp)],'取り込む字')}<i>${esc(nameOf(q.cp))}${only(q)?'　余白だけ違う':''}</i></div>`).join('')}</div>${two('d','すべて取り込む字','すべて今の字')}`:''}
      ${same?`<p class="hint" style="margin-top:16px">同じ字が ${same} 字あります。そのまま使います。</p>`:''}${hasKern?'<div class="chips" style="margin-top:16px"><button class="chip" type="button" id="wK" aria-pressed="true"></button></div>':''}<p style="margin-top:18px" id="wN" aria-live="polite"></p>`,
    setup:d=>{
      $('#wA',d)?.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const cp=cpOf(b.dataset.k);use.has(cp)?use.delete(cp):use.add(cp);show()});$('#wD',d)?.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const cp=cpOf(b.dataset.k);b.dataset.v==='b'?use.add(cp):use.delete(cp);show()});
      $$('[data-all]',d).forEach(b=>b.addEventListener('click',()=>setAll(b.dataset.all[0]==='a'?add:diff,b.dataset.all[1]==='1')));$('#wK',d)?.addEventListener('click',e=>{kern=!kern;e.currentTarget.setAttribute('aria-pressed',kern);show()});show();$('button[type=submit]',d).focus();
    },
    onOk:async()=>{
      const m=mergeOf(doc,src,use,{kern});if(!m||!use.size)return false;
      if(imgs)for(const k of new Set(imgsOf({glyphs:m.glyphs}))){const v=imgs.get(k);if(v)await putImg(new Blob([v.data],{type:v.type}))}
      if(Keep)await Keep.put(id,await snapOf(id,true),{why:'字を取り込む前の内容'}).catch(e=>console.warn(e));
      if(A.id!==id||A.ver!==ver||Keep?.away){$('#dlgMsg').textContent='作品が変わったため、取り込めませんでした。もう一度選んでください。';return false}
      const sh=sheetsWith(doc,src);if(sh!==doc.sheets)A.doc={...A.doc,sheets:sh}; // 印刷した用紙の記録は、取り消しても残す
      clearSel();commit(`「${src.title}」の字を取り込む`,{glyphs:m.glyphs,set:m.set,kern:m.kern});A.filter='all';select(null);setView('list');renderList();counts();toast(`${use.size} 字を取り込みました`);
    }});
}
if(coarse())$('#fMerge').removeAttribute('accept');
$('#fMerge').addEventListener('change',e=>{const f=e.target.files[0];e.target.value='';if(f)mergeFile(f)});
