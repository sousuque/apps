/* メニュー・キー・はじまり */
const KEYS=[
  ['すべての画面',[['取り消し','Ctrl+Z'],['やり直し','Ctrl+Shift+Z、Ctrl+Y'],['作品ファイルに保存','Ctrl+S'],['書き出す','Ctrl+E'],['一覧・編集・試し書き','1・2・3'],['キーの一覧','?']]],
  ['一覧',[['編集を開く','Enter、ダブルクリック'],['続けて選ぶ・1 字ずつ加える','Shift+クリック・Ctrl+クリック'],['すべて選ぶ','Ctrl+A'],['書いた形を消す','Delete']]],
  ['編集',[['選ぶ・点・点を足す','V・A・P'],['書く・消す・手のひら','B・E・H'],['動かす・大きく動かす','矢印・Shift+矢印'],['次の点（輪郭）・前の点','.・,'],['なめらかと角の切り替え','T'],['次の点との間に足す','Insert'],['すべて選ぶ・選ぶのをやめる','Ctrl+A・Esc'],['SVG・画像を貼って入れる','Ctrl+V'],['輪郭を複製','Ctrl+D'],['吸い付きを止める','Ctrl+ドラッグ'],['線の太さ','[・]'],['次のまだの字','Enter'],['前の字・次の字','PageUp・PageDown'],['表示を動かす','Space+ドラッグ、ホイール'],['拡大・縮小・全体を表示','Ctrl++・Ctrl+-・Ctrl+0'],['選んだ点・輪郭か、この字を消す','Delete']]],
  ['試し書き',[['カーソルの前後の字間','Alt+←・Alt+→（Shift で 1 ずつ）']]],
];
const keysHTML=()=>`<table class="kt"><tbody>${KEYS.map(([h,L])=>`<tr><th colspan="2">${h}</th></tr>`+L.map(([n,k])=>`<tr><td>${n}</td><td>${esc(keyTxt(k))}</td></tr>`).join('')).join('')}</tbody></table>`;
const keysDialog=()=>dialog({title:'キーの一覧',body:keysHTML(),cancel:'',ok:'閉じる',cls:'wide'});
const MENUS={
  file:()=>[['新しいフォント…','',async()=>{await goHome();if(!A.id)$('#hNew').click()}],['起動画面に戻る','',goHome],'-',['記入用紙を作る…','',sheetDialog],['用紙の写真を取り込む…','',()=>openImport()],['取り込んだ用紙…','',scansDialog,{off:!A.doc.scans.length}],['SVG・画像をこの字に入れる…','',chooseShape,{off:A.view!=='edit'}],'-',['作品ファイルに保存','Ctrl+S',()=>saveFile()],['作品ファイルを開く…','',()=>$('#fWork').click()],['ほかの作品の字を取り込む…','',mergeFrom],'-',['書き出す…','Ctrl+E',exportDialog],...linkMenu(),'-',['版の履歴…','',()=>Keep?.show(),{off:!Keep}]],
  edit:()=>{const L=picked(),n=L.filter(c=>hasShape(G(c))).length,fl=L.some(c=>G(c)?.flag);return[['取り消し'+(A.undo.length?`：${A.undo[A.undo.length-1].label}`:''),'Ctrl+Z',undo,{off:!A.undo.length}],['やり直し'+(A.redo.length?`：${A.redo[A.redo.length-1].label}`:''),'Ctrl+Shift+Z',redo,{off:!A.redo.length}],'-',['すべて選ぶ','Ctrl+A',()=>A.view==='edit'?selectShape():selectAll(),{off:A.view==='test'}],['輪郭','',null,{off:A.view!=='edit'||!hasShape(G(A.cur))||PHONE.matches,sub:[['複製','Ctrl+D',duplicate],['左右を反転','',()=>mirror(-1,1)],['上下を反転','',()=>mirror(1,-1)],'-',['重なりをまとめる','',mergeAll],['点を減らす','',thinPts],['ほかの字の形を写す…','',copyDialog]]}],['使う字を足す…','',addDialog],['濁点・小書きを作る…','',kanaDialog],['選んだ字を範囲から外す','',dropChars,{off:!L.length||A.view==='test'}],'-',[fl?'「直す」の印を外す':'「直す」の印を付ける','',()=>setFlag(!fl),{off:!n||A.view==='test'}],['書いた形を消す',A.view==='edit'&&SHAPE(A.tool)?'':'Delete',eraseGlyphs,{off:!n||A.view==='test'}]]},
  view:()=>[['一覧','1',()=>setView('list'),{on:A.view==='list'}],['編集','2',()=>setView('edit'),{on:A.view==='edit'}],['試し書き','3',()=>setView('test'),{on:A.view==='test'}],'-',['設定を表示','',()=>{const b=$('#ed').classList.toggle('bare');mem.set('bare',b);paint()},{on:!$('#ed').classList.contains('bare'),off:innerWidth<1024}],['まだと直すの字だけを送る','',()=>{A.todo=!A.todo;strip()},{on:A.todo,off:A.view!=='edit'}],'-',['拡大','Ctrl++',()=>zoom(1.25),{off:A.view!=='edit'}],['縮小','Ctrl+-',()=>zoom(.8),{off:A.view!=='edit'}],['全体を表示','Ctrl+0',fitView,{off:A.view!=='edit'}]],
  phone:()=>{const e=A.view==='edit',s=hasShape(G(A.cur));return[['起動画面に戻る','',goHome],['使う字を足す…','',addDialog],['濁点・小書きを作る…','',kanaDialog],['「直す」の印','',()=>setFlag(!G(A.cur)?.flag),{on:!!G(A.cur)?.flag,off:!e||!s}],['この字を消す','',eraseGlyphs,{off:!e||!s}],'-',['作品ファイルに保存','',()=>saveFile()],['作品ファイルを開く…','',()=>$('#fWork').click()],['ほかの作品の字を取り込む…','',mergeFrom],['版の履歴…','',()=>Keep?.show(),{off:!Keep}],['書き出す…','',exportDialog],'-',['画面の案内','',startTour],['はじめての手書きフォントガイド','',()=>window.open('guide.html','_blank','noopener')],['テーマ：'+TNAME[theme],'',()=>$('[data-theme-toggle]').click()]]},
  help:()=>[['画面の案内','',startTour],['はじめての手書きフォントガイド（別のタブ）','',()=>window.open('guide.html','_blank','noopener')],['キーの一覧','?',keysDialog],['フォントの入れかた','',()=>howDialog()]],
};
const selectAll=()=>{if(A.view!=='list')return;A.sel=new Set(shown());$$('.cell',grid).forEach(e=>e.setAttribute('aria-selected',true));panel()};
addEventListener('keydown',e=>{
  if(!A.id||IM||TOUR||e.isComposing||dlg.open||OPEN||document.querySelector('dialog[open]'))return;const T=e.target,typing=T.matches?.('textarea,select,input:not([type=range]):not([type=checkbox])'),c=e.ctrlKey||e.metaKey,k=e.key.length===1?e.key.toLowerCase():e.key,go=f=>{e.preventDefault();f()};
  if(c&&!e.altKey){
    if(k==='s')return go(()=>saveFile());
    if(k==='e')return go(exportDialog);
    if(typing)return;
    if(k==='z')return go(e.shiftKey?redo:undo);if(k==='y')return go(redo);if(k==='a'&&A.view==='list')return go(selectAll);if(A.view==='edit'&&!PHONE.matches){if(k==='a')return go(selectShape);if(k==='d')return go(duplicate)}
    if(A.view==='edit'){if(k==='+'||k==='='||k===';')return go(()=>zoom(1.25));if(k==='-')return go(()=>zoom(.8));if(k==='0')return go(fitView)}
    return;
  }
  if(e.altKey&&A.view==='test'&&T.id==='tText'&&(k==='ArrowLeft'||k==='ArrowRight'))return go(()=>bumpKern((k==='ArrowLeft'?-1:1)*(e.shiftKey?1:10)));
  if(typing||e.altKey)return;
  if(k==='1')return go(()=>setView('list'));if(k==='2')return go(()=>setView('edit'));if(k==='3')return go(()=>setView('test'));if(k==='?')return go(keysDialog);
  if(k==='Delete'||(k==='Backspace'&&MAC)){if(A.view!=='test')go(A.view==='edit'?deleteSel:eraseGlyphs);return}
  if(k==='Escape'&&$('#ed').classList.contains('pn-open'))return go(()=>$('#ed').classList.remove('pn-open'));
  if(A.view==='edit'){
    if(k===' '&&!T.closest('button')){e.preventDefault();if(!hold){hold=true;curCursor();paint()}return}
    if(k==='b')return go(()=>setTool('pen'));if(k==='e')return go(()=>setTool('erase'));if(k==='h')return go(()=>setTool('hand'));if(k==='[')return go(()=>penStep(-1));if(k===']')return go(()=>penStep(1));
    if(k==='PageUp')return go(()=>step(-1));if(k==='PageDown')return go(()=>step(1));if(k==='Enter'&&!T.closest('button'))return go(nextTodo);
    if(k==='Escape'&&(op||act))return go(endDraw);
    if(k==='v')return go(()=>setTool('sel'));if(k==='a')return go(()=>setTool('node'));if(k==='p')return go(()=>setTool('add'));
    if(SHAPE(A.tool)){
      const onStage=T===cv||T===document.body;if(k==='Escape')return go(()=>{clearSel();selChanged()});if(k==='t')return go(()=>toggleSmooth());if(k==='Insert')return go(insertAfter);if(k==='.'||k==='>')return go(()=>cycleSel(1,e.shiftKey));if(k===','||k==='<')return go(()=>cycleSel(-1,e.shiftKey));
      const D={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,1],ArrowDown:[0,-1]}[k];if(D&&onStage){const m=e.shiftKey?10:1;return go(()=>nudge(D[0]*m,D[1]*m))}
    }
  }
});
addEventListener('keyup',e=>{if(e.key===' '&&hold){hold=false;curCursor(act?.k==='pan');paint()}});addEventListener('blur',()=>{if(hold){hold=false;curCursor();paint()}});
addEventListener('resize',()=>{if(A.view==='edit'&&A.doc)strip()});
$('#hKeys').innerHTML=keysHTML();if(mem.get('bare',false))$('#ed').classList.add('bare');
applyTheme();setTool('pen');
/* 読み込み直したときは、開いていた作品に戻る */
{const id=location.hash.slice(1);(async()=>{if(/^[a-z0-9]{8,30}$/.test(id)&&(await listWorks().catch(()=>[])).some(w=>w.id===id)&&await openWork(id))return;history.replaceState(null,'',location.pathname+location.search);recent()})()}
document.fonts?.ready.then(()=>paint());setTimeout(sweepImgs,8000);
