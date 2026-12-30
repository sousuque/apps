/* 作品ファイル（.glyp）の保存と読み込み */
const safeName=s=>s.replace(/[\\/:*?"<>|\u0000-\u001f]/g,'_').trim()||'作品',coarse=()=>matchMedia('(pointer:coarse)').matches;
async function workBytes(id,doc){const imgs=new Map();for(const k of new Set(imgsOf(doc))){const b=await getImg(k);if(b)imgs.set(k,new Uint8Array(await b.arrayBuffer()))}return packWork(id,doc,imgs)}
let filing=false;
/** 作品をファイルにする。id を渡せば、開いていない作品も保存できる */
async function saveFile(id=A.id){
  if(!id||filing)return;filing=true;
  try{
    let doc;if(id===A.id){endDraw();save();doc=A.doc}else doc=checkDoc((await readWork(id)).doc)?.doc;if(!doc)throw new Error('読めない作品');
    const f=new File([await workBytes(id,doc)],safeName(doc.title)+'.glyp',{type:'application/octet-stream'});
    /* スマホとタブレットでは、使えれば「共有」を開く。そのままほかの端末やアプリに渡せる */
    if(coarse()&&navigator.canShare?.({files:[f]})){try{await navigator.share({files:[f],title:doc.title});return}catch(e){if(e?.name==='AbortError')return}}
    saveAs(f,f.name);toast(`「${f.name}」に保存しました`);
  }catch(e){console.warn(e);toast('作品をファイルに保存できませんでした',true)}finally{filing=false}
}
/** ファイルを開く。同じ作品があれば、置きかえるか、別の作品にするかを尋ねる */
async function openFile(file){
  if(IM)return;let w;
  try{if(file.size>ZMAX)throw new Error('大きすぎる');w=await unpackWork(new Uint8Array(await file.arrayBuffer()))}catch(e){console.warn(e);toast(`「${file.name}」を開けませんでした（Glyphia の作品ファイルではないか、壊れています）`,true);return}
  const old=w.id&&(await listWorks()).find(x=>x.id===w.id),put=async(id,doc)=>{
    if(A.id){await goHome();if(A.id)return false}
    for(const[k,v]of w.imgs){const h=await putImg(new Blob([v.data],{type:v.type}));if(h!==k)console.warn('画像の名前が合わない',k)}
    await putWork(id,{...doc,at:Date.now()},{undo:[],redo:[]});if(!await openWork(id))return false;toast(w.skip?`読めない字を ${w.skip} 個除いて開きました`:`「${doc.title}」を開きました`,!!w.skip);return true;
  };
  const go=async(id,doc)=>{try{return await put(id,doc)}catch(e){console.warn(e);toast('開けませんでした（ブラウザの保存領域が足りない可能性があります）',true);return false}};
  if(!old)return go(w.id||rid(),w.doc);
  dialog({title:'同じ作品があります',body:`<p>「${esc(old.title)}」は、この端末にもあります。</p><div class="chips" id="fM" style="margin-top:14px"><button class="chip" type="button" data-v="new" aria-pressed="true">別の作品として開く</button><button class="chip" type="button" data-v="merge" aria-pressed="false">字をまとめる</button><button class="chip" type="button" data-v="over" aria-pressed="false">置きかえる</button></div><dl class="kv" style="margin-top:16px"><dt>この端末</dt><dd>${old.n} 字　${when(old.at)}</dd><dt>ファイル</dt><dd>${charsOf(w.doc.set).filter(c=>hasShape(w.doc.glyphs[hex(c)])).length} 字　${when(w.doc.at)}</dd></dl><p class="hint">まとめるときは、両方にある字のどちらを使うか、1 字ずつ選べます。まとめても置きかえても、今の内容は「版の履歴」に残ります。</p>`,ok:'開く',setup:d=>pick($('#fM',d),v=>{$('button[type=submit]',d).textContent=v==='merge'?'字を選ぶ':'開く'}),
    onOk:async d=>{
      const how=$('#fM [aria-pressed=true]',d).dataset.v;if(how==='new'){const t=new Set((await listWorks()).map(x=>x.title));let name=w.doc.title;for(let i=2;t.has(name);i++)name=`${w.doc.title.slice(0,LIM.title-5)}（${i}）`;setTimeout(()=>go(rid(),{...w.doc,title:name}));return}
      if(A.id!==w.id&&await Keep?.busy(w.id)){$('#dlgMsg').textContent='別のタブで編集しています。そのタブを閉じてから、もう一度開いてください。';return false}
      if(how==='merge'){setTimeout(async()=>{if(A.id!==w.id){if(A.id){await goHome();if(A.id)return}if(!await openWork(w.id))return}mergeDialog(w.doc,w.imgs)});return}
      if(A.id===w.id)await save();if(Keep)await Keep.put(w.id,await snapOf(w.id,false),{why:'ファイルに替える前の内容'}).catch(e=>console.warn(e));setTimeout(()=>go(w.id,w.doc));
    }});
}
/* スマホでは、知らない拡張子で絞り込むと選べなくなることがあるので、絞り込まない。中身は開くときに確かめる */
if(coarse())$('#fWork').removeAttribute('accept');
$('#hFile').addEventListener('click',()=>$('#fWork').click());$('#fWork').addEventListener('change',e=>{const f=e.target.files[0];e.target.value='';if(f)openFile(f)});
